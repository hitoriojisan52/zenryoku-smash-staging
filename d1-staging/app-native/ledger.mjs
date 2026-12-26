import {effectiveDutySql} from './effective-role.mjs';
/** Native ledger. Current identity and D1 preimage guard are mandatory.
 * Reuses the existing schema; no Drive or schema changes. */
import {ScheduleWriteError,appNativeNowJst,appNativeHashRequest,appNativeLookupOperation} from './schedule-add.mjs';
import {ledgerColumns,ledgerSnapshotSql,unpaidPracticeSql} from './participation-ledger.mjs';
import {verifyReceiptCustody,receiptCustodySql} from './receipt.mjs';
import {receiptRecoveryTerminalSql} from './receipt-recovery-policy.mjs';
import {practiceRewardEventStatements} from './my-smash-rewards.mjs';
export const ledgerErrorDetails=Object.freeze(['LEDGER_FIELDS','LEDGER_DATE_FORMAT','LEDGER_DATE_FUTURE','LEDGER_LABEL','LEDGER_AMOUNT','LEDGER_KIND','LEDGER_ID','LEDGER_VERSION','LEDGER_OPENING_DATE','LEDGER_CONFIRMED_BALANCE','LEDGER_CONFIRM_ORDER','LEDGER_UNLOCK_ORDER','LEDGER_LOCKED','LEDGER_STATE','LEDGER_RECEIPT_PENDING']);
const fail=(c,detail)=>{const e=new ScheduleWriteError(c);if(ledgerErrorDetails.includes(detail))e.detail=detail;throw e;};
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const guard=(db,s,...v)=>q(db,"SELECT CASE WHEN ("+s+") THEN 1 ELSE json_extract('LEDGER_GUARD_FAILED','$.ok') END AS authorized",...v);
const roles=db=>"(m.is_admin=1 OR "+effectiveDutySql(db.pinAuthorityEnabled===true)+")";
const ver=x=>Number.isSafeInteger(x)&&x>=0&&x<Number.MAX_SAFE_INTEGER;
const opOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{12,80}$/.test(x);
const rowOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{3,110}$/.test(x);
const dateOk=x=>{if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x))return false;const n=new Date(x+'T00:00:00Z');return Number.isFinite(n.getTime())&&n.toISOString().slice(0,10)===x;};
const weights={opening:0,practice:1,reimbursement:2,other:3};
const cmp=(a,b)=>a.ledger_date<b.ledger_date?-1:a.ledger_date>b.ledger_date?1:weights[a.kind]-weights[b.kind]||(a.row_id<b.row_id?-1:a.row_id>b.row_id?1:0);
const exact=(b,keys)=>{if(!b||Array.isArray(b)||Object.keys(b).length!==keys.length||keys.some(k=>!Object.hasOwn(b,k)))fail('invalid_input','LEDGER_FIELDS');};
async function actor(db,sub,admin=false){
 if(typeof sub!=='string'||!/^U[0-9a-f]{32}$/i.test(sub))fail('forbidden');
 const m=await q(db,"SELECT m.member_id,m.display_name,m.is_admin FROM members m WHERE m.line_user_id=? AND m.active=1 AND "+roles(db),sub).first();
 if(!m?.member_id||admin&&m.is_admin!==1)fail('forbidden');return m;
}
const auth=(db,sub,m,admin=false)=>guard(db,"EXISTS(SELECT 1 FROM members m WHERE m.member_id=? AND m.line_user_id=? AND m.active=1 AND m.display_name=? AND "+(admin?"m.is_admin=1":roles(db))+") AND EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2)",m.member_id,sub,m.display_name);
async function batch(db,stmts,write=false){let a;try{a=await db.batch(stmts);}catch{fail(write?'result_unknown':'unavailable');}if(!Array.isArray(a)||a.length!==stmts.length||a.some(x=>x?.success!==true||x.results?.some(y=>Object.hasOwn(y,'authorized')&&y.authorized!==1)))fail(write?'result_unknown':'unavailable');return a.map(x=>x.results);}
const done=data=>({ok:true,data});
function validate(rows){
 if(!Array.isArray(rows)||rows.length===0||rows.length>5000||rows[0].kind!=='opening'||rows.filter(x=>x.kind==='opening').length!==1)fail('conflict','LEDGER_STATE');
 const ids=new Set();let balance=0n;
 for(const x of rows){
  if(!rowOk(x.row_id)||ids.has(x.row_id)||!dateOk(x.ledger_date)||!Object.hasOwn(weights,x.kind)||!['open','confirmed'].includes(x.status)||![x.income_yen,x.expense_yen,x.balance_yen,x.adjustment_yen,x.version].every(Number.isSafeInteger)||(x.kind!=='practice'&&x.income_yen<0)||x.expense_yen<0||!ver(x.version))fail('conflict','LEDGER_STATE');
  ids.add(x.row_id);
  if(x.kind==='opening'){if(x.status!=='confirmed'||x.income_yen!==0||x.expense_yen!==0||x.balance_yen<0||x.adjustment_yen!==0)fail('conflict','LEDGER_STATE');balance=BigInt(x.balance_yen);}
  else{balance+=BigInt(x.income_yen)-BigInt(x.expense_yen);if(balance!==BigInt(x.balance_yen))fail('conflict','LEDGER_STATE');}
 }
}
function parseSnapshot(s){if(typeof s!=='string'||new TextEncoder().encode(s).length>512000)fail('conflict','LEDGER_STATE');let rows;try{rows=JSON.parse(s);}catch{fail('conflict','LEDGER_STATE');}validate(rows);return rows;}
function annotated(rows,today,admin){
 let pending=false;const last=rows.findLast(x=>x.kind!=='opening'&&x.status==='confirmed')?.row_id;
 return rows.map(x=>{const canConfirm=x.kind!=='opening'&&x.status==='open'&&x.ledger_date<=today&&!pending;if(x.kind!=='opening'&&x.status==='open')pending=true;
 return {rowId:x.row_id,date:x.ledger_date,label:x.label,income:x.income_yen,expense:x.expense_yen,balance:x.balance_yen,confirmedBy:x.confirmed_by,kind:x.kind,practiceId:x.practice_id||'',status:x.status,version:x.version,adjustment:x.adjustment_yen,item:x.item,payee:x.payee,receiptFileId:x.receipt_file_id?'attached':'',createdBy:x.created_by_member_id||'',canConfirm,canUnlock:admin&&x.row_id===last&&x.ledger_date<=today};});
}
export async function readLedger({db,verifiedLineSubject:sub,body:b,now}={}){
 exact(b,['month']);if(typeof b.month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(b.month))fail('invalid_input');
 const m=await actor(db,sub),today=appNativeNowJst(now),[_,a,practices]=await batch(db,[auth(db,sub,m),q(db,ledgerSnapshotSql),q(db,"SELECT p.practice_id,p.practice_date,p.place,p.start_time,p.end_time,p.hours FROM practices p JOIN ledger_rows l ON l.practice_id=p.practice_id AND l.kind='practice' WHERE substr(l.ledger_date,1,7)=?",b.month)]);
 const rows=annotated(parseSnapshot(a[0]?.payload),today,m.is_admin===1),maxMonth=rows.reduce((v,x)=>x.date.slice(0,7)>v?x.date.slice(0,7):v,today.slice(0,7));
 if(b.month>maxMonth)fail('invalid_input');
 const carried=rows.filter(x=>x.date<b.month+'-01').at(-1)?.balance??0,within=rows.filter(x=>x.date.slice(0,7)===b.month);
 // Display metadata only. Read it in the same batch as the ledger snapshot;
 // never modify the stored label, receipt, balances or confirmation rules.
 const byPractice=new Map(practices.map(p=>[p.practice_id,p]));
 if(byPractice.size!==practices.length)fail('conflict','LEDGER_STATE');
 for(const row of within.filter(r=>r.kind==='practice')){
  const p=byPractice.get(row.practiceId);
  if(!p||p.practice_date!==row.date||typeof p.place!=='string'||!p.place.trim()||!/^\d{2}:\d{2}$/.test(p.start_time)||!/^\d{2}:\d{2}$/.test(p.end_time)||![2,3,4].includes(p.hours))fail('conflict','LEDGER_STATE');
  row.practice={date:p.practice_date,place:p.place,startTime:p.start_time,endTime:p.end_time,hours:p.hours};
 }
 const availableMonths=[...new Set(rows.filter(x=>x.kind!=='opening').map(x=>x.date.slice(0,7)))].sort();
 return done({month:b.month,carried,rows:within,maxMonth,availableMonths,closingBalance:within.at(-1)?.balance??carried,deletedPracticeIds:[],role:m.is_admin===1?'admin':'duty'});
}
function cleanText(x,max,normalize=false){if(typeof x!=='string')fail('invalid_input','LEDGER_LABEL');x=normalize?x.normalize('NFKC').replace(/[\s\u00a0\u3000]+/g,''):x.trim();if(!x||x.length>max||/[\u0000-\u001f]/.test(x))fail('invalid_input','LEDGER_LABEL');return x;}
function fields(b,today){
 if(!dateOk(b.date))fail('invalid_input','LEDGER_DATE_FORMAT');if(b.date>today)fail('invalid_input','LEDGER_DATE_FUTURE');
 if(b.kind==='reimbursement'){const item=cleanText(b.item,80),payee=cleanText(b.payee,60,true);if(!Number.isSafeInteger(b.amount)||b.amount<=0)fail('invalid_input','LEDGER_AMOUNT');return {ledger_date:b.date,label:'立替精算：'+item+'（'+payee+'）',income_yen:0,expense_yen:b.amount,item,payee};}
 if(b.kind!=='other')fail('invalid_input','LEDGER_KIND');if(![b.income,b.expense].every(Number.isSafeInteger)||b.income<0||b.expense<0||!b.income&&!b.expense)fail('invalid_input','LEDGER_AMOUNT');
 return {ledger_date:b.date,label:cleanText(b.label,100),income_yen:b.income,expense_yen:b.expense,item:'',payee:''};
}
function receipt(a,m,b){if(!a||a.operation!=='ledger.change'||a.actor_member_id!==m.member_id||a.target_id!==b.rowId)return null;let v;try{v=JSON.parse(a.result_json);}catch{return null;}return /^[a-f0-9]{64}$/.test(v?.requestHash||'')&&v.response?.operationId===b.operationId&&v.response?.rowId===b.rowId?v:null;}
export async function lookupLedger({db,verifiedLineSubject:sub,body:b}={}){
 exact(b,['operationId','rowId']);if(!opOk(b.operationId)||!rowOk(b.rowId))fail('invalid_input');const m=await actor(db,sub),a=receipt(await appNativeLookupOperation(db,b.operationId),m,b);
 return done(a?{status:'committed',result:a.response}:{status:'unknown'});
}
export async function changeLedger({db,verifiedLineSubject:sub,body:b,now,auditHmacKey,store,mySmashMutationsEnabled=false,receiptRecoveryV2=false}={}){
 if(!b||!['add','edit','delete','confirm','unlock'].includes(b.action))fail('invalid_input');
 const adding=b.action==='add',editing=b.action==='edit',fieldsNeeded=adding||editing,unpaidProvided=b.action==='confirm'&&Object.hasOwn(b,'unpaid');
 exact(b,['operationId','action','rowId',...(!adding?['expectedVersion']:[]),...(unpaidProvided?['unpaid']:[]),...(fieldsNeeded?['kind','date',...(b.kind==='reimbursement'?['item','payee','amount']:['label','income','expense'])]:[])]);
 if(!opOk(b.operationId)||!rowOk(b.rowId))fail('invalid_input','LEDGER_ID');if(!adding&&!ver(b.expectedVersion))fail('invalid_input','LEDGER_VERSION');
 if(unpaidProvided){exact(b.unpaid,['count','amount']);if(![b.unpaid.count,b.unpaid.amount].every(x=>Number.isSafeInteger(x)&&x>=0))fail('invalid_input','LEDGER_FIELDS');}
 const m=await actor(db,sub,b.action==='unlock'),today=appNativeNowJst(now),at=now.toISOString(),f=fieldsNeeded?fields(b,today):null;
 const hash=await appNativeHashRequest(auditHmacKey,['ledger.change',m.member_id,b.action,b.rowId,b.expectedVersion??null,b.kind??null,f,...(unpaidProvided?[b.unpaid.count,b.unpaid.amount]:[])]);
 const prior=await appNativeLookupOperation(db,b.operationId);
 if(prior){const a=receipt(prior,m,b);if(!a||a.requestHash!==hash)fail('conflict','LEDGER_STATE');return done(a.response);}
 const raw=(await q(db,ledgerSnapshotSql).first())?.payload,old=parseSnapshot(raw),original=old.find(x=>x.row_id===b.rowId),rows=old.map(x=>({...x}));
 // Classify known refusal before writing. Existing triggers and CAS remain.
 const checkPending=async ids=>{
  if(!receiptRecoveryV2||!ids.length)return;
  const x=await q(db,"SELECT c.target_id FROM operation_audit c WHERE c.operation='receipt.claim' AND c.target_id IN (SELECT value FROM json_each(?)) AND NOT EXISTS(SELECT 1 FROM operation_audit a WHERE "+receiptRecoveryTerminalSql+") LIMIT 1",JSON.stringify(ids)).first();
  if(x)fail('conflict','LEDGER_RECEIPT_PENDING');
 };
 let custody=null;
 if(adding){
  if(original||!new RegExp('^'+(b.kind==='reimbursement'?'R':'O')+'-[A-Za-z0-9_-]{8,96}$').test(b.rowId))fail('conflict','LEDGER_STATE');
  if(await q(db,"SELECT operation_id FROM operation_audit WHERE operation='ledger.change' AND target_id=? LIMIT 1",b.rowId).first())fail('conflict','LEDGER_STATE');
  if(b.kind==='reimbursement'&&old.some(x=>x.kind!=='opening'&&x.status==='confirmed'&&x.ledger_date>b.date))fail('conflict','LEDGER_CONFIRMED_BALANCE');
  rows.push({row_id:b.rowId,...f,balance_yen:0,confirmed_by:'',kind:b.kind,practice_id:null,status:'open',version:1,adjustment_yen:0,receipt_file_id:'',created_by_member_id:m.member_id,publish_operation_id:null});
 }else{
  if(!original)fail('not_found');
  if(original.kind==='opening')fail('conflict','LEDGER_LOCKED');if(original.version!==b.expectedVersion)fail('conflict','LEDGER_VERSION');if(original.ledger_date>today)fail('conflict','LEDGER_DATE_FUTURE');
  await checkPending([b.rowId]);
  if(b.action==='delete'||original.receipt_file_id)custody=await verifyReceiptCustody(db,original,{store,auditHmacKey,external:b.action==='delete'});
  const x=rows.find(x=>x.row_id===b.rowId);
  if(b.action==='unlock'){if(x.status!=='confirmed'||old.some(y=>y.status==='confirmed'&&cmp(y,x)>0))fail('conflict','LEDGER_UNLOCK_ORDER');x.status='open';x.confirmed_by='';x.version++;}
  else{
   if(x.status!=='open')fail('conflict','LEDGER_LOCKED');
   if(b.action==='confirm'){if(old.some(y=>y.kind!=='opening'&&y.status==='open'&&cmp(y,x)<0))fail('conflict','LEDGER_CONFIRM_ORDER');x.status='confirmed';x.confirmed_by=m.display_name;x.version++;}
   else{
    if(!['reimbursement','other'].includes(x.kind))fail('forbidden');
    if(editing){if(b.kind!==x.kind)fail('invalid_input');Object.assign(x,f);x.version++;}
    else rows.splice(rows.indexOf(x),1);
   }
  }
 }
 rows.sort(cmp);let balance=null;
 for(const x of rows){
  if(x.kind==='opening'){if(balance!==null)fail('conflict','LEDGER_STATE');balance=BigInt(x.balance_yen);continue;}
  if(balance===null)fail('conflict','LEDGER_OPENING_DATE');
  balance+=BigInt(x.income_yen)-BigInt(x.expense_yen);const n=Number(balance);if(!Number.isSafeInteger(n)||BigInt(n)!==balance)fail('conflict','LEDGER_STATE');
  const was=old.find(y=>y.row_id===x.row_id);
  if(was?.status==='confirmed'&&x.status==='confirmed'&&was.balance_yen!==n)fail('conflict','LEDGER_CONFIRMED_BALANCE');
  if(x.balance_yen!==n){x.balance_yen=n;if(was&&x.version===was.version)x.version++;}
 }
 validate(rows);
 const target=rows.find(x=>x.row_id===b.rowId),changed=rows.filter(x=>{const y=old.find(z=>z.row_id===x.row_id);return y&&JSON.stringify(y)!==JSON.stringify(x);});
 await checkPending(changed.map(x=>x.row_id).filter(x=>x!==b.rowId));
 const stmts=[auth(db,sub,m,b.action==='unlock'),guard(db,"("+ledgerSnapshotSql.replace(" AS payload","")+")=? AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?)",raw,b.operationId)];
 if(unpaidProvided){
  if(original?.kind!=='practice'||!original.practice_id)fail('invalid_input','LEDGER_FIELDS');
  const fixedSql="SELECT json_object('count',count,'amount',amount,'invalid',invalid) FROM ("+unpaidPracticeSql("p.practice_id","p.hours")+")";
  // A correlated subquery uses the fixed target practice; mismatch rolls back.
  const aggregate="SELECT ("+fixedSql+") AS payload FROM practices p WHERE p.practice_id=? AND p.enabled=1 AND p.confirm_operation_id=?";
  const expected=JSON.stringify({count:b.unpaid.count,amount:b.unpaid.amount,invalid:0});
  const current=await q(db,aggregate,original.practice_id,original.publish_operation_id).first();
  if(current?.payload!==expected)fail('conflict','LEDGER_STATE');
  stmts.push(guard(db,"("+aggregate.replace(" AS payload","")+")=?",original.practice_id,original.publish_operation_id,expected));
 }
 if(custody)stmts.push(guard(db,'('+receiptCustodySql.replace(' AS payload','')+')=?',b.rowId,custody.raw));
 const one=()=>stmts.push(guard(db,'changes()=1'));
 if(adding){stmts.push(guard(db,"NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation='ledger.change' AND target_id=?)",b.rowId),q(db,"INSERT INTO ledger_rows("+ledgerColumns.join(',')+") VALUES("+ledgerColumns.map(()=>'?').join(',')+")",...ledgerColumns.map(k=>target[k])));one();}
 if(b.action==='delete'){stmts.push(q(db,"DELETE FROM ledger_rows WHERE row_id=? AND version=? AND status='open' AND receipt_file_id=? AND kind IN ('reimbursement','other')",b.rowId,original.version,original.receipt_file_id));one();}
 if(changed.length){
  const columns=['ledger_date','label','income_yen','expense_yen','balance_yen','confirmed_by','status','version','item','payee'],plan=JSON.stringify(changed.map(x=>({...Object.fromEntries(columns.map(k=>[k,x[k]])),row_id:x.row_id,before:old.find(y=>y.row_id===x.row_id).version})));
  if(new TextEncoder().encode(plan).length>512000)fail('conflict','LEDGER_STATE');
  stmts.push(q(db,"WITH changeset AS (SELECT value FROM json_each(?)) UPDATE ledger_rows SET "+columns.map(k=>k+"=(SELECT json_extract(value,'$."+k+"') FROM changeset WHERE json_extract(value,'$.row_id')=ledger_rows.row_id)").join(',')+" WHERE EXISTS(SELECT 1 FROM changeset WHERE json_extract(value,'$.row_id')=ledger_rows.row_id AND json_extract(value,'$.before')=ledger_rows.version)",plan),guard(db,'changes()=?',changed.length));
 }
 const response={operationId:b.operationId,rowId:b.rowId,action:b.action,version:target?.version??original.version+1};
 stmts.push(q(db,"INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'ledger.change',?,?,?,?)",b.operationId,m.member_id,at,b.rowId,JSON.stringify({requestHash:hash,before:original||null,after:target||null,response,...(b.action==='delete'&&custody?.files.length?{receiptManifest:custody.files}:{})})));one();
 if(mySmashMutationsEnabled&&b.action==='confirm'&&target?.kind==='practice')stmts.push(...practiceRewardEventStatements(db,{practiceId:target.practice_id,at,operationId:b.operationId,mode:'confirm'}));
 await batch(db,stmts,true);return done(response);
}
