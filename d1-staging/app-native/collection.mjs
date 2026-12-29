import {ledgerReadFence} from './ledger-integrity.mjs';
import {effectiveDutySql} from './effective-role.mjs';
import {receiptRecoveryPendingFree} from './receipt-recovery-policy.mjs';
/** Native collection and cash reconciliation. Candidate: routes not yet mounted.
 * Existing D1 schema, server-verified identity and session-fenced batch. */
import {ScheduleWriteError,appNativeNowJst,appNativeHashRequest,appNativeLookupOperation} from './schedule-add.mjs';
import {nativeFee,planLedgerDelta,compareNativeParticipant} from './participation-ledger.mjs';
export const collectionErrorDetails=Object.freeze(['COLLECTION_FUTURE','COLLECTION_PRIOR','COLLECTION_CONFIRMED','COLLECTION_VERSION','COLLECTION_LEDGER','COLLECTION_OPERATION','COLLECTION_ROSTER']);
const fail=(c,detail)=>{const e=new ScheduleWriteError(c);if(collectionErrorDetails.includes(detail))e.detail=detail;throw e;};
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const guard=(db,s,...v)=>q(db,"SELECT CASE WHEN ("+s+") THEN 1 ELSE json_extract('COLLECTION_GUARD_FAILED','$.ok') END AS authorized",...v);
const idOk=x=>typeof x==='string'&&/^PR-[A-Za-z0-9_-]{8,96}$/.test(x);
const opOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{12,80}$/.test(x);
const ver=x=>Number.isSafeInteger(x)&&x>=0&&x<Number.MAX_SAFE_INTEGER;
const exact=(b,keys)=>{if(!b||Array.isArray(b)||Object.keys(b).length!==keys.length||keys.some(k=>!Object.hasOwn(b,k)))fail('invalid_input');};
const duty=db=>"(m.is_admin=1 OR "+effectiveDutySql(db.pinAuthorityEnabled===true)+")";
async function actor(db,sub){
 if(typeof sub!=='string'||!/^U[0-9a-f]{32}$/i.test(sub))fail('forbidden');
 const m=await q(db,"SELECT m.member_id,m.display_name,m.is_admin FROM members m WHERE m.line_user_id=? AND m.active=1 AND "+duty(db),sub).first();
 if(!m?.member_id)fail('forbidden');return m;
}
const authority=(db,sub,id)=>guard(db,"EXISTS(SELECT 1 FROM members m WHERE m.member_id=? AND m.line_user_id=? AND m.active=1 AND "+duty(db)+") AND EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2)",id,sub);
async function batch(db,stmts,write=false){let a;try{a=await db.batch(stmts);}catch{fail(write?'result_unknown':'unavailable');}if(!Array.isArray(a)||a.length!==stmts.length||a.some(x=>x?.success!==true||x.results?.some(y=>Object.hasOwn(y,'authorized')&&y.authorized!==1)))fail(write?'result_unknown':'unavailable');return a.map(x=>x.results);}
const done=data=>({ok:true,data});
const validLedger="l.row_id='P-'||p.practice_id AND l.practice_id=p.practice_id AND l.kind='practice' AND l.ledger_date=p.practice_date AND l.publish_operation_id=p.confirm_operation_id";
const priorId="(SELECT z.practice_id FROM practices z WHERE z.enabled=1 AND z.practice_date<p.practice_date ORDER BY z.practice_date DESC,z.practice_id DESC LIMIT 1)";
const priorOk="("+priorId+" IS NULL OR EXISTS(SELECT 1 FROM ledger_rows r JOIN practices z ON r.practice_id=z.practice_id WHERE z.practice_id="+priorId+" AND r.row_id='P-'||z.practice_id AND r.kind='practice' AND r.ledger_date=z.practice_date AND r.publish_operation_id=z.confirm_operation_id AND r.status='confirmed'))";
const canCollect="p.enabled=1 AND p.practice_date<=? AND l.status='open' AND "+priorOk;
const practiceFields="SELECT p.*,l.row_id,l.status AS ledger_status,l.version AS ledger_version,l.income_yen,l.expense_yen,l.adjustment_yen,l.balance_yen";
const practiceFrom=" FROM practices p JOIN ledger_rows l ON "+validLedger+" WHERE p.enabled=1";
const practiceListSql=practiceFields+practiceFrom;
// Keep the full prior-day gate for all mutation and cash paths.
const practiceSql=practiceFields+","+priorId+" AS previous_id,CASE WHEN "+priorOk+" THEN 1 ELSE 0 END AS prior_ok"+practiceFrom;
const rosterSql="SELECT a.*,COALESCE(NULLIF(m.display_name,''),a.display_name) AS current_name,COALESCE(NULLIF(m.name_kana,''),a.name_kana) AS current_kana,y.completed,y.version AS payment_version,y.updated_by_member_id AS payment_actor,y.updated_at_raw AS payment_at FROM attendances a LEFT JOIN members m ON a.category<>'visitor' AND m.member_id=a.participant_id AND m.active=1 LEFT JOIN payments y ON y.practice_id=a.practice_id AND y.participant_id=a.participant_id WHERE a.practice_id=? ORDER BY a.participant_id";
const publicPractice=p=>({practiceId:p.practice_id,date:p.practice_date,place:p.place,startTime:p.start_time,endTime:p.end_time,hours:p.hours,enabled:true,version:p.version});
function checkedRoster(rows,p){
 if(!Array.isArray(rows))fail('unavailable');
 return rows.map(a=>{if(![0,1].includes(a.attending)||!ver(a.version)||a.completed!==null&&(![0,1].includes(a.completed)||!ver(a.payment_version))||a.attending===0&&a.completed===1)fail('conflict','COLLECTION_ROSTER');return {...a,fee:nativeFee(a.category,p.hours)};});
}
const rosterSnapshot=rows=>JSON.stringify(rows.map(a=>[a.participant_id,a.category,a.attending,a.version,a.completed,a.payment_version,a.payment_actor,a.payment_at]));
const rosterFence=(db,id,rows)=>guard(db,"(SELECT json_group_array(json_array(participant_id,category,attending,version,completed,payment_version,payment_actor,payment_at)) FROM ("+rosterSql+"))=?",id,rosterSnapshot(rows));
const collected=rows=>rows.reduce((n,a)=>n+(a.completed===1?a.fee:0),0);
function validateMoney(p,rows){if(![p.income_yen,p.expense_yen,p.adjustment_yen,p.balance_yen,p.ledger_version].every(Number.isSafeInteger)||p.expense_yen<0||p.income_yen!==collected(rows)+p.adjustment_yen)fail('conflict','COLLECTION_LEDGER');}
const receipt=(a,op,id,target,operationId)=>{if(!a||a.operation!==op||a.actor_member_id!==id||a.target_id!==target)return null;let v;try{v=JSON.parse(a.result_json);}catch{return null;}return /^[a-f0-9]{64}$/.test(v?.requestHash||'')&&v.response?.operationId===operationId?v:null;};
export async function lookupCollection({db,verifiedLineSubject:sub,body:b}={}){
 exact(b,['operationId','mode','targetId']);if(!opOk(b.operationId)||!['payment','category','adjustment','expense','cash.save'].includes(b.mode)||typeof b.targetId!=='string'||b.targetId.length>210)fail('invalid_input');
 const m=await actor(db,sub),a=receipt(await appNativeLookupOperation(db,b.operationId),b.mode,m.member_id,b.targetId,b.operationId);
 return done(a?{status:'committed',result:a.response}:{status:'unknown'});
}
// Receipt audit rows are append-only on normal business paths. The signed cursor
// binds the high-water row to the authorized member and selected practice, without
// exposing another operation's ID. A lost/reused anchor forces a fresh snapshot.
const todoCursorPattern=/^([1-9][0-9]{0,15}):([a-f0-9]{64})$/;
const todoReceiptSeal=(key,member,practice,rowid,anchor)=>appNativeHashRequest(key,['collection.receipt.cursor.v1',member,practice,rowid,anchor]);
export async function readCollection({db,verifiedLineSubject:sub,body:b,now,ledgerEnabled=false,auditHmacKey}={}){
 if(!b||Object.keys(b).some(k=>!['practiceId','selectEligible','todoKnownVersion','todoReceiptCursor','todoDeferEvidence'].includes(k))||b.practiceId!==undefined&&b.practiceId!==''&&!idOk(b.practiceId)||b.selectEligible!==undefined&&typeof b.selectEligible!=='boolean'||b.todoKnownVersion!==undefined&&(!ver(b.todoKnownVersion)||!idOk(b.practiceId)))fail('invalid_input');
 if(b.todoDeferEvidence!==undefined&&typeof b.todoDeferEvidence!=='boolean')fail('invalid_input');
 const parsedCursor=typeof b.todoReceiptCursor==='string'?b.todoReceiptCursor.match(todoCursorPattern):null;
 if(b.todoReceiptCursor!==undefined&&(!parsedCursor||!ver(Number(parsedCursor[1]))||!idOk(b.practiceId)))fail('invalid_input');
 const canSeal=typeof auditHmacKey==='string'&&auditHmacKey.length>=32;
 const cursor=parsedCursor&&canSeal?Number(parsedCursor[1]):-1;
 const m=await actor(db,sub),today=appNativeNowJst(now),selected=b.practiceId||'';
 // Only the selected row needs the correlated previous-practice gate.
 const pick=b.selectEligible===true?"COALESCE((SELECT practice_id FROM ("+practiceListSql+") WHERE practice_id=? AND (ledger_status<>'confirmed' OR practice_date=?)),(SELECT practice_id FROM ("+practiceListSql+") WHERE practice_date>=? AND (ledger_status<>'confirmed' OR practice_date=?) ORDER BY practice_date,start_time,practice_id LIMIT 1),'')":"COALESCE(NULLIF(?,''),(SELECT practice_id FROM ("+practiceListSql+") ORDER BY practice_date DESC,start_time DESC,practice_id DESC LIMIT 1),'')";
 const args=b.selectEligible===true?[selected,today,today,today]:[selected];
 // Required collection data must not depend on optional TODO audit evidence.
 const [_,checked,ps,rs,ls]=await batch(db,[authority(db,sub,m.member_id),guard(db,'(SELECT COUNT(*) FROM practices WHERE enabled=1)=(SELECT COUNT(*) FROM ('+practiceListSql+'))'),q(db,practiceListSql+' ORDER BY p.practice_date,p.start_time,p.practice_id'),q(db,rosterSql.replace('a.practice_id=?','a.practice_id='+pick),...args),q(db,"SELECT l.row_id,l.ledger_date,l.label,l.kind,l.practice_id,l.status,l.version,l.income_yen,l.expense_yen,l.adjustment_yen,l.balance_yen,l.confirmed_by,l.receipt_file_id,CASE WHEN NOT EXISTS(SELECT 1 FROM ledger_rows r WHERE r.kind<>'opening' AND r.status<>'confirmed' AND (r.ledger_date<l.ledger_date OR (r.ledger_date=l.ledger_date AND r.kind='practice' AND r.row_id<l.row_id))) THEN 1 ELSE 0 END AS prefix_confirmed,"+priorId+" AS previous_id,CASE WHEN "+priorOk+" THEN 1 ELSE 0 END AS prior_ok FROM ledger_rows l JOIN practices p ON "+validLedger+" WHERE p.enabled=1 AND l.row_id='P-'||("+pick+")",...args),...await ledgerReadFence(db)]);
 const eligible=ps.filter(p=>p.ledger_status!=='confirmed'||p.practice_date===today);
 const p=b.selectEligible===true?(eligible.find(p=>p.practice_id===selected)||eligible.find(p=>p.practice_date>=today)):(selected?ps.find(p=>p.practice_id===selected):ps.at(-1));
 if(selected&&!p&&!b.selectEligible)fail('not_found');
 const result={role:m.is_admin===1?'admin':'duty',actorName:m.display_name,practices:ps.map(publicPractice),confirmedPracticeIds:ps.filter(x=>x.ledger_status==='confirmed').map(x=>x.practice_id),practice:null,participants:[],ledger:null,collectionAccess:{canCollect:false,reason:'本日以降の未確定練習日がありません'},expected:0,completedFee:0,completedCount:0,attendingCount:0};
 if(!p)return done(result);
 const roster=checkedRoster(rs,p);validateMoney(p,roster);
 if(ls.length!==1||ls[0].row_id!==p.row_id||![0,1].includes(ls[0].prefix_confirmed)||![0,1].includes(ls[0].prior_ok))fail('unavailable');
 const l=ls[0],future=p.practice_date>today,previousUnconfirmed=l.prior_ok!==1,confirmed=p.ledger_status==='confirmed',reasons=[];
 if(future)reasons.push('開催日前');if(previousUnconfirmed)reasons.push('前日程の収支未確定');if(confirmed)reasons.push('この日程の収支確定済み');
 // The core response is already authenticated, fenced and money-validated.
 // Supplemental read has its own authority/session fence and must match that
 // exact ledger snapshot. Its failure cannot erase the valid core snapshot.
 // Expense TODO depends only on the verified amount. Keep the old response
 // field for cached clients, but it is no longer derived from an audit scan.
 let evidence={receiptCheckPending:null,receiptCursor:null,todoEvidenceUnavailable:true,todoEvidenceDiagnostic:'deferred'};
 if(!b.todoDeferEvidence||selected!==p.practice_id){
  // Read the existing receipt guard directly, not as a correlated expression
  // over the ledger/expense query. The cursor is only a read optimization.
  // Both batches are session/authority fenced and match the core snapshot.
  const snapshot=()=>q(db,"SELECT l.row_id FROM ledger_rows l JOIN practices p ON "+validLedger+" WHERE p.enabled=1 AND p.practice_id=? AND l.version=? AND l.status=? AND l.expense_yen=? AND l.receipt_file_id=?",p.practice_id,l.version,l.status,l.expense_yen,l.receipt_file_id);
  let diagnostic='anchor_prepare',head=null,canReuse=false,anchorIssue=null;
  const scalarRowid=x=>typeof x==='string'&&/^(0|[1-9][0-9]{0,15})$/.test(x)?Number(x):x;
  try{
   const h=q(db,"SELECT rowid AS receipt_cursor_rowid,operation_id AS receipt_cursor_anchor FROM operation_audit ORDER BY rowid DESC LIMIT 1");
   const hint=cursor>0&&selected===p.practice_id;
   const stmts=[authority(db,sub,m.member_id),snapshot(),h];
   if(hint)stmts.push(q(db,"SELECT operation_id AS receipt_hint_anchor FROM operation_audit WHERE rowid=?",cursor),q(db,"SELECT rowid AS receipt_tail_rowid FROM operation_audit WHERE rowid>? AND target_id=? AND operation IN ('receipt.claim','receipt.attach','receipt.abort','receipt.close') LIMIT 1",cursor,l.row_id));
   diagnostic='anchor_read';
   const rows=await batch(db,stmts);
   diagnostic='snapshot_changed';
   if(rows[1]?.length!==1||rows[1][0].row_id!==l.row_id)fail('unavailable');
   diagnostic='anchor_shape';
   if(!Array.isArray(rows[2])||rows[2].length>1||hint&&(!Array.isArray(rows[3])||rows[3].length>1||!Array.isArray(rows[4])||rows[4].length>1))fail('unavailable');
   if(rows[2].length){
    const h=rows[2][0],n=scalarRowid(h.receipt_cursor_rowid);
    if(!ver(n)||n===0||typeof h.receipt_cursor_anchor!=='string'||!h.receipt_cursor_anchor)fail('unavailable');
    head={rowid:n,anchor:h.receipt_cursor_anchor};
   }
   if(hint&&head&&head.rowid>=cursor&&rows[3].length===1&&typeof rows[3][0].receipt_hint_anchor==='string'&&!rows[4].length){
    diagnostic='cursor_verify';
    canReuse=parsedCursor[2]===await todoReceiptSeal(auditHmacKey,m.member_id,p.practice_id,cursor,rows[3][0].receipt_hint_anchor);
   }
  }catch{anchorIssue=diagnostic;head=null;canReuse=false;}
  // A validated current receipt state does not depend on generating a cursor.
  // If the optimization fails, a single direct guard check is still useful.
  try{
   let pending=null;
   if(!canReuse){
    diagnostic='receipt_prepare';
    const check=q(db,"SELECT CASE WHEN ("+receiptRecoveryPendingFree+") THEN 0 ELSE 1 END AS receipt_check_pending",l.row_id);
    const stmts=[authority(db,sub,m.member_id),snapshot(),check];
    diagnostic='receipt_read';
    const rows=await batch(db,stmts);
    diagnostic='snapshot_changed';
    if(rows[1]?.length!==1||rows[1][0].row_id!==l.row_id)fail('unavailable');
    diagnostic='receipt_shape';
    if(rows[2]?.length!==1)fail('unavailable');
    const flag=rows[2][0].receipt_check_pending;
    // Accept only exact representations of SQLite's binary CASE result.
    if(![0,1,'0','1'].includes(flag))fail('unavailable');
    pending=flag===1||flag==='1';
   }
   let receiptCursor=null;
   if(head&&canSeal){
    try{
     receiptCursor=canReuse&&head.rowid===cursor?b.todoReceiptCursor:head.rowid+':'+await todoReceiptSeal(auditHmacKey,m.member_id,p.practice_id,head.rowid,head.anchor);
    }catch{anchorIssue='cursor_sign';}
   }else if(head&&!canSeal)anchorIssue='cursor_unavailable';
   // Never return a cache-only answer without a signed cursor for the next
   // read. If signing failed, force the caller to treat the evidence as unknown.
   if(canReuse&&!receiptCursor)fail('unavailable');
   evidence={receiptCheckPending:pending,receiptCursor,todoEvidenceUnavailable:false,todoEvidenceDiagnostic:anchorIssue||'ok'};
  }catch{evidence.todoEvidenceDiagnostic=diagnostic;}
 }
 const participants=roster.filter(a=>a.attending===1).map(a=>({participantId:a.participant_id,name:a.current_name,nameKana:a.current_kana,category:a.category,fee:a.fee,attending:true,memo:a.remark,collectionCompleted:a.completed===1,paymentVersion:a.payment_version??0,categoryVersion:a.version}));
 participants.sort(compareNativeParticipant);
 participants.forEach((a,i)=>a.number=i+1);
 return done({...result,practice:publicPractice(p),participants,ledger:{rowId:l.row_id,date:l.ledger_date,label:l.label,kind:l.kind,practiceId:l.practice_id,status:l.status,version:l.version,income:l.income_yen,expense:l.expense_yen,adjustment:l.adjustment_yen,balance:l.balance_yen,confirmedBy:l.confirmed_by,receiptFileId:l.receipt_file_id?'attached':'',expenseRecorded:l.expense_yen>0,...evidence,canConfirm:ledgerEnabled&&!future&&!confirmed&&l.prefix_confirmed===1,confirmationAvailable:ledgerEnabled,unpaid:{count:participants.filter(a=>!a.collectionCompleted).length,amount:participants.filter(a=>!a.collectionCompleted).reduce((n,a)=>n+a.fee,0)}},collectionAccess:{canCollect:!future&&!previousUnconfirmed&&!confirmed,canStart:!future&&!previousUnconfirmed&&!confirmed,future,previousUnconfirmed,confirmed,previousPracticeId:l.previous_id||'',reason:reasons.join('／')+(reasons.length?'のため集金できません':'')},expected:participants.reduce((n,a)=>n+a.fee,0),completedFee:collected(roster),completedCount:participants.filter(a=>a.collectionCompleted).length,attendingCount:participants.length});
}
export async function changeCollection({db,verifiedLineSubject:sub,body:b,now,auditHmacKey}={},mode){
 const payment=mode==='payment';if(!payment&&!['adjustment','expense'].includes(mode))fail('invalid_input');
 exact(b,payment?['operationId','practiceId','participantId','completed','expectedVersion']:['operationId','practiceId','value','expectedVersion']);
 if(!opOk(b.operationId)||!idOk(b.practiceId)||!ver(b.expectedVersion)||payment&&(typeof b.participantId!=='string'||!/^[A-Za-z0-9_-]{3,100}$/.test(b.participantId)||typeof b.completed!=='boolean')||!payment&&(!Number.isSafeInteger(b.value)||mode==='expense'&&b.value<0))fail('invalid_input');
 const m=await actor(db,sub),id=b.practiceId,target=payment?id+'|'+b.participantId:id,today=appNativeNowJst(now),at=now.toISOString();
 const hash=await appNativeHashRequest(auditHmacKey,[mode,m.member_id,target,b.expectedVersion,payment?b.completed:b.value]);
 const prior=await appNativeLookupOperation(db,b.operationId);
 if(prior){const v=receipt(prior,mode,m.member_id,target,b.operationId);if(!v||v.requestHash!==hash)fail('conflict','COLLECTION_OPERATION');return done(v.response);}
 const p=await q(db,practiceSql+' AND p.practice_id=?',id).first();if(!p)fail('not_found');if(p.practice_date>today)fail('conflict','COLLECTION_FUTURE');if(p.prior_ok!==1)fail('conflict','COLLECTION_PRIOR');if(p.ledger_status!=='open')fail('conflict','COLLECTION_CONFIRMED');
 const roster=checkedRoster((await q(db,rosterSql,id).all()).results,p);validateMoney(p,roster);
 const a=payment?roster.find(x=>x.participant_id===b.participantId&&x.attending===1):null;
 if(payment&&!a)fail('not_found');
 if((payment?(a.payment_version??0):p.ledger_version)!==b.expectedVersion)fail('conflict','COLLECTION_VERSION');
 const delta=payment?((b.completed?1:0)-(a.completed===1?1:0))*a.fee:mode==='adjustment'?b.value-p.adjustment_yen:0;
 let plan;try{plan=await planLedgerDelta(db,p,delta,{force:true,expectedVersion:p.ledger_version,...(mode==='expense'?{expense:b.value}:mode==='adjustment'?{adjustment:b.value}:{})});}catch(e){if(e?.code==='conflict')fail('conflict','COLLECTION_LEDGER');throw e;}
 const next=plan.changes.find(x=>x.rowId===p.row_id);if(!next)fail('conflict','COLLECTION_LEDGER');
 const stmts=[authority(db,sub,m.member_id),guard(db,"EXISTS(SELECT 1 FROM practices p JOIN ledger_rows l ON "+validLedger+" WHERE p.practice_id=? AND p.version=? AND "+canCollect+") AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?) AND NOT EXISTS(SELECT 1 FROM participant_action_archive WHERE practice_id=? AND status<>'completed') AND NOT EXISTS(SELECT 1 FROM visitor_decision_archive WHERE practice_id=? AND status<>'completed')",id,p.version,today,b.operationId,id,id),rosterFence(db,id,roster)];
 const response={operationId:b.operationId,practiceId:id,ledgerVersion:next.version+1,income:next.income,expense:next.expense,adjustment:next.adjustment,balance:next.balance};
 if(payment){stmts.push(q(db,"INSERT INTO payments(practice_id,participant_id,completed,version,updated_by_member_id,updated_at_raw) VALUES(?,?,?,?,?,?) ON CONFLICT(practice_id,participant_id) DO UPDATE SET completed=excluded.completed,version=excluded.version,updated_by_member_id=excluded.updated_by_member_id,updated_at_raw=excluded.updated_at_raw",id,b.participantId,b.completed?1:0,b.expectedVersion+1,m.member_id,at),guard(db,'changes()=1'));Object.assign(response,{participantId:b.participantId,completed:b.completed,version:b.expectedVersion+1});}
 stmts.push(...plan.statements,q(db,"INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)",b.operationId,mode,m.member_id,at,target,JSON.stringify({requestHash:hash,response})),guard(db,'changes()=1'));
 await batch(db,stmts,true);return done(response);
}
export const setPayment=x=>changeCollection(x,'payment');
export const setAdjustment=x=>changeCollection(x,'adjustment');
export const setExpense=x=>changeCollection(x,'expense');
const denominations=[10000,5000,1000,500,100,50,10,5,1];
function counts(raw){exact(raw,denominations.map(String));const clean={};let total=0;for(const n of denominations){const c=raw[n];if(!Number.isSafeInteger(c)||c<0||c>9999)fail('invalid_input');clean[n]=c;total+=n*c;}return {counts:clean,total};}
export async function readCash({db,verifiedLineSubject:sub,body:b}={}){
 exact(b,['practiceId']);if(!idOk(b.practiceId))fail('invalid_input');
 const m=await actor(db,sub),[_,ps,rs]=await batch(db,[authority(db,sub,m.member_id),q(db,practiceSql+' AND p.practice_id=?',b.practiceId),q(db,'SELECT * FROM cash_audits WHERE practice_id=?',b.practiceId),...await ledgerReadFence(db)]);
 if(ps.length!==1)fail('not_found');const p=ps[0],a=rs[0];
 if(rs.length>1||a&&(a.audit_date!==p.practice_date||!ver(a.version)))fail('conflict','COLLECTION_LEDGER');
 let values=Object.fromEntries(denominations.map(n=>[n,0]));
 if(a){try{values=counts(JSON.parse(a.counts_json)).counts;}catch{fail('conflict','COLLECTION_LEDGER');}}
 return done({practiceId:b.practiceId,auditDate:p.practice_date,found:true,bookBalance:p.balance_yen,counts:values,version:a?.version??0,savedBookBalance:a?.book_balance_yen??null,updatedBy:a?.updated_by_member_id||'',updatedAt:a?.updated_at_raw||''});
}
export async function saveCash({db,verifiedLineSubject:sub,body:b,now,auditHmacKey}={}){
 exact(b,['operationId','practiceId','counts','expectedVersion']);if(!opOk(b.operationId)||!idOk(b.practiceId)||!ver(b.expectedVersion))fail('invalid_input');
 const m=await actor(db,sub),c=counts(b.counts),id=b.practiceId,at=now.toISOString();
 const hash=await appNativeHashRequest(auditHmacKey,['cash.save',m.member_id,id,b.expectedVersion,c.counts]);
 const prior=await appNativeLookupOperation(db,b.operationId);if(prior){const v=receipt(prior,'cash.save',m.member_id,id,b.operationId);if(!v||v.requestHash!==hash)fail('conflict');return done(v.response);}
 // Existing recorded requests keep their legacy normalization and exact replay.
 if(Object.values(c.counts).some(n=>n>99))fail('invalid_input');
 const p=await q(db,practiceSql+' AND p.practice_id=?',id).first();if(!p)fail('not_found');
 const a=(await q(db,'SELECT * FROM cash_audits WHERE practice_id=?',id).all()).results;
 if(a.length>1||a[0]&&a[0].audit_date!==p.practice_date||!Number.isSafeInteger(p.balance_yen)||!Number.isSafeInteger(c.total-p.balance_yen))fail('conflict','COLLECTION_LEDGER');
 if((a[0]?.version??0)!==b.expectedVersion)fail('conflict','COLLECTION_VERSION');
 const response={operationId:b.operationId,practiceId:id,auditDate:p.practice_date,found:true,counts:c.counts,bookBalance:p.balance_yen,actual:c.total,difference:c.total-p.balance_yen,version:b.expectedVersion+1,updatedBy:m.member_id,updatedAt:at};
 await batch(db,[authority(db,sub,m.member_id),...await ledgerReadFence(db),guard(db,"EXISTS(SELECT 1 FROM practices p JOIN ledger_rows l ON "+validLedger+" WHERE p.practice_id=? AND p.enabled=1 AND p.practice_date=? AND l.version=? AND l.balance_yen=?) AND (SELECT COUNT(*) FROM cash_audits WHERE practice_id=?)=? AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?)",id,p.practice_date,p.ledger_version,p.balance_yen,id,a.length,b.operationId),...(a.length?[guard(db,'EXISTS(SELECT 1 FROM cash_audits WHERE practice_id=? AND audit_date=? AND version=?)',id,p.practice_date,b.expectedVersion)]:[]),q(db,"INSERT INTO cash_audits(practice_id,audit_date,counts_json,cash_total_yen,book_balance_yen,difference_yen,version,updated_by_member_id,updated_at_raw) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(practice_id,audit_date) DO UPDATE SET counts_json=excluded.counts_json,cash_total_yen=excluded.cash_total_yen,book_balance_yen=excluded.book_balance_yen,difference_yen=excluded.difference_yen,version=excluded.version,updated_by_member_id=excluded.updated_by_member_id,updated_at_raw=excluded.updated_at_raw",id,p.practice_date,JSON.stringify(c.counts),c.total,p.balance_yen,response.difference,response.version,m.member_id,at),guard(db,'changes()=1'),q(db,"INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'cash.save',?,?,?,?)",b.operationId,m.member_id,at,id,JSON.stringify({requestHash:hash,response})),guard(db,'changes()=1')],true);
 return done(response);
}

export async function setCategory({db,verifiedLineSubject:sub,body:b,now,auditHmacKey}={}){
 exact(b,['operationId','practiceId','participantId','category','expectedVersion']);
 if(!opOk(b.operationId)||!idOk(b.practiceId)||typeof b.participantId!=='string'||!/^[A-Za-z0-9_-]{3,100}$/.test(b.participantId)||!ver(b.expectedVersion)||!['member','student','visitor','duty','shuttle'].includes(b.category))fail('invalid_input');
 const m=await actor(db,sub),id=b.practiceId,target=id+'|'+b.participantId,at=now.toISOString();
 const hash=await appNativeHashRequest(auditHmacKey,['category',m.member_id,target,b.expectedVersion,b.category]);
 const prior=await appNativeLookupOperation(db,b.operationId);if(prior){const v=receipt(prior,'category',m.member_id,target,b.operationId);if(!v||v.requestHash!==hash)fail('conflict');return done(v.response);}
 const p=await q(db,practiceSql+' AND p.practice_id=?',id).first();if(!p)fail('not_found');if(p.ledger_status!=='open')fail('conflict',p.ledger_status==='confirmed'?'COLLECTION_CONFIRMED':'COLLECTION_LEDGER');
 const roster=checkedRoster((await q(db,rosterSql,id).all()).results,p);validateMoney(p,roster);
 const a=roster.find(x=>x.participant_id===b.participantId&&x.attending===1);
 if(!a)fail('not_found');
 if(a.version!==b.expectedVersion)fail('conflict','COLLECTION_VERSION');
 if((a.category==='visitor')!==(b.category==='visitor')||b.participantId.startsWith('PV-')&&b.category!=='visitor')fail('conflict','COLLECTION_ROSTER');
 const fee=nativeFee(b.category,p.hours),paid=a.completed===1;
 const plan=paid?await planLedgerDelta(db,p,fee-a.fee,{force:true,expectedVersion:p.ledger_version}):{statements:await ledgerReadFence(db),changes:[]};
 const next=plan.changes.find(x=>x.rowId===p.row_id);
 const response={operationId:b.operationId,practiceId:id,participantId:b.participantId,category:b.category,fee,categoryVersion:a.version+1,ledgerVersion:next?next.version+1:p.ledger_version,balance:next?next.balance:p.balance_yen};
 await batch(db,[authority(db,sub,m.member_id),guard(db,"EXISTS(SELECT 1 FROM practices p JOIN ledger_rows l ON "+validLedger+" WHERE p.practice_id=? AND p.enabled=1 AND p.version=? AND l.status='open' AND l.version=? AND l.balance_yen=?) AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?) AND NOT EXISTS(SELECT 1 FROM participant_action_archive WHERE participant_id=? AND status<>'completed')",id,p.version,p.ledger_version,p.balance_yen,b.operationId,b.participantId),rosterFence(db,id,roster),q(db,"UPDATE attendances SET category=?,version=version+1 WHERE practice_id=? AND participant_id=? AND version=?",b.category,id,b.participantId,a.version),guard(db,'changes()=1'),...plan.statements,q(db,"INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'category',?,?,?,?)",b.operationId,m.member_id,at,target,JSON.stringify({requestHash:hash,response})),guard(db,'changes()=1')],true);
 return done(response);
}
