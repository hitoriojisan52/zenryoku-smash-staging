/**
 * Native D1 deletion candidate. No external Drive calls. Requires explicitly
 * installed archive guards and a separately enabled authenticated BFF route.
 * Snapshot + exact recheck + archive + related deletes + ledger changes + audit
 * are one batch. Read-only preview never mutates. No automatic write retry.
 */
import {ScheduleWriteError,appNativeCurrentAdmin as requireAdmin,
 appNativeHashRequest as hmac,appNativeLookupOperation as lookupAudit} from './schedule-add.mjs';
import {parkingArchiveWitness} from './parking-audit-witness.mjs';
import {verifyReceiptCustody,receiptCustodySql} from './receipt.mjs';
import {practiceRewardEventStatements} from './my-smash-rewards.mjs';
import {ledgerEpoch,epochFence,beginLedgerMutation,certifyLedger,ledgerRange,ledgerRangeProof,ledgerChunks} from './ledger-integrity.mjs';
const deny=(c,detail)=>{throw new ScheduleWriteError(c,detail);};
const validId=v=>typeof v==='string'&&/^PR-[A-Za-z0-9_-]{8,96}$/.test(v);
const validOp=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{12,80}$/.test(v);
const validVersion=v=>Number.isSafeInteger(v)&&v>=1&&v<Number.MAX_SAFE_INTEGER;
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const bytes=s=>new TextEncoder().encode(s).length;
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
const MAX_BYTES=512000,CHUNK=12000;
const GUARDS=['tr_app_native_delete_archive_no_update','tr_app_native_delete_archive_no_delete',
 'tr_app_native_delete_audit_no_update','tr_app_native_delete_audit_no_delete',
 'tr_app_native_delete_no_reinsert','tr_app_native_delete_archive_insert'];
const GUARD_SCHEMA="(SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name IN ("+
 GUARDS.map(x=>"'"+x+"'").join(',')+"))="+GUARDS.length;
const AUTH_GUARD="EXISTS(SELECT 1 FROM members WHERE member_id=? AND line_user_id=? AND active=1 AND is_admin=1) AND EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2) AND "+GUARD_SCHEMA;
const NO_ARCHIVE="NOT EXISTS(SELECT 1 FROM practice_delete_archive_chunks WHERE practice_id=?) AND NOT EXISTS(SELECT 1 FROM participant_action_archive WHERE practice_id=? AND status<>'completed') AND NOT EXISTS(SELECT 1 FROM visitor_decision_archive WHERE practice_id=? AND status<>'completed')";
const guardSql=condition=>"SELECT CASE WHEN "+condition+" THEN 1 ELSE json_extract('SCHEDULE_DELETE_GUARD_FAILED','$.ok') END AS checked";
// Fixed schema columns, sorted PKs; exact JSON in the transaction also fences
// inserts/deletes, not merely a count or the practice's own version.
const table=(name,cols,order,label,all=false)=>({name,cols:cols.split(' '),order,label,all});
const specs=[
 table('practices','practice_id practice_date place start_time end_time hours enabled remark version confirm_operation_id','practice_id',null),
 table('ledger_rows','row_id ledger_date label income_yen expense_yen balance_yen confirmed_by kind practice_id status version adjustment_yen item payee receipt_file_id created_by_member_id publish_operation_id',"ledger_date, CASE kind WHEN 'opening' THEN 0 WHEN 'practice' THEN 1 WHEN 'reimbursement' THEN 2 WHEN 'other' THEN 3 ELSE 5 END, row_id",'全体収支管理表',true),
 table('attendances','practice_id participant_id display_name name_kana category attending remark version registered_by_member_id','participant_id','出欠回答'),
 table('payments','practice_id participant_id completed version updated_by_member_id updated_at_raw','participant_id','集金記録'),
 table('cash_audits','practice_id audit_date counts_json cash_total_yen book_balance_yen difference_yen version updated_by_member_id updated_at_raw','audit_date','現金確認記録'),
 table('match_sessions','practice_id active_revision_id session_version settings_version updated_at_raw','practice_id','試合セッション'),
 table('match_revision_chunks','revision_id practice_id stage state_json_chunk sha256 operation_id created_at_raw chunk_index chunk_total','revision_id,chunk_index','試合版管理'),
 table('match_operation_audit','operation_id practice_id actor_member_id action session_version created_at_raw details','operation_id','試合操作履歴'),
 table('guest_links','token_hash practice_id expires_at_raw revoked_at_raw issued_by_member_id created_at_raw','token_hash','閲覧リンク'),
 table('visitor_requests','request_id practice_id participant_id name name_kana memo requested_by_member_id status version requested_at_raw reviewed_at_raw reviewed_by_member_id last_operation_id','request_id','ビジター申請')
];
const sqlFor=(t,scoped=false)=>"SELECT json_group_array(json_object("+t.cols.map(c=>"'"+c+"',"+c).join(',')+
 ")) AS payload FROM (SELECT "+t.cols.join(',')+" FROM "+t.name+(t.all?(scoped?" WHERE practice_id=? OR row_id='P-'||?":''):' WHERE practice_id=?')+" ORDER BY "+t.order+")";
const paramsFor=(t,id,scoped=false)=>t.all?(scoped?[id,id]:[]):[id];
function input(b,mode){
 const expected=mode==='preview'?['practiceId','expectedVersion']:mode==='lookup'?['practiceId','expectedVersion','operationId']:['practiceId','expectedVersion','operationId','previewToken'];
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==expected.length||
    expected.some(k=>!Object.hasOwn(b,k))||!validId(b.practiceId)||!validVersion(b.expectedVersion)||
    (mode!=='preview'&&!validOp(b.operationId))||(mode==='execute'&&!hex(b.previewToken)))deny('invalid_input');
 return b;
}
function validData(v){
 if(v===null||typeof v==='string')return true;
 if(typeof v==='number')return Number.isSafeInteger(v);
 if(Array.isArray(v))return v.every(validData);
 return !!v&&typeof v==='object'&&Object.values(v).every(validData);
}
const dateOk=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
function balances(rows,removed,range=null){
 if(!range&&(!rows.length||rows.length>5000||rows.filter(x=>x.kind==='opening').length!==1))deny('conflict');
 let old=range?.predecessor?BigInt(range.predecessor.balance_yen):null,next=old;const updates=[];
 for(const l of rows){
  if(!dateOk(l.ledger_date)||!Number.isSafeInteger(l.version)||l.version<0||
     !Number.isSafeInteger(l.balance_yen)||!Number.isSafeInteger(l.income_yen)||!Number.isSafeInteger(l.expense_yen)||
     (l.kind!=='practice'&&l.income_yen<0)||l.expense_yen<0||!['opening','practice','reimbursement','other'].includes(l.kind)||
     !['open','confirmed'].includes(l.status))deny('conflict');
  if(l.kind==='opening'){
   if(old!==null||l.status!=='confirmed'||l.balance_yen<0||l.income_yen!==0||l.expense_yen!==0||removed.has(l.row_id))deny('conflict');
   old=next=BigInt(l.balance_yen);continue;
  }
  if(old===null)deny('conflict');
  const delta=BigInt(l.income_yen)-BigInt(l.expense_yen);old+=delta;
  if(old!==BigInt(l.balance_yen))deny('conflict');
  if(removed.has(l.row_id))continue;
  next+=delta;
  const balance=Number(next);
  if(!Number.isSafeInteger(balance)||BigInt(balance)!==next)deny('conflict');
  if(balance!==l.balance_yen){
   if(l.status==='confirmed'||l.version===Number.MAX_SAFE_INTEGER)deny('conflict');
   updates.push({rowId:l.row_id,balance,version:l.version,beforeBalance:l.balance_yen});
  }
 }
 return updates;
}
async function validateMatch(rows){
 const sessions=rows.match_sessions,chunks=rows.match_revision_chunks,history=rows.match_operation_audit;
 if(!sessions.length){if(chunks.length||history.length)deny('conflict');return;}
 if(sessions.length!==1||!sessions[0].active_revision_id)deny('conflict');
 const revisions=new Map();
 for(const c of chunks){
  if(c.stage!=='ready'||!hex(c.sha256)||!Number.isSafeInteger(c.chunk_total)||c.chunk_total<1||
     !Number.isSafeInteger(c.chunk_index)||typeof c.state_json_chunk!=='string')deny('conflict');
  const a=revisions.get(c.revision_id)||[];a.push(c);revisions.set(c.revision_id,a);
 }
 if(!revisions.has(sessions[0].active_revision_id))deny('conflict');
 for(const a of revisions.values()){
  if(a.length!==a[0].chunk_total||a.some((x,i)=>x.chunk_index!==i+1||x.chunk_total!==a.length||
     x.sha256!==a[0].sha256||x.operation_id!==a[0].operation_id))deny('conflict');
  if(await digest(a.map(x=>x.state_json_chunk).join(''))!==a[0].sha256)deny('conflict');
 }
}
// The previous archive shape and replay are preserved. The optional
// overlay read is a bounded, exact snapshot only for parking-enabled history.
// Read metadata before SQL referencing the optional schema.
const parkingRowsSql="SELECT json_group_array(json_array(person,decision,qualified)) AS payload FROM (SELECT r.participant_id AS person,r.decision,CASE WHEN m.active=1 AND a.attending=1 AND a.category<>'visitor' THEN 1 ELSE 0 END AS qualified FROM practice_parking_requests r LEFT JOIN members m ON m.member_id=r.participant_id LEFT JOIN attendances a ON a.practice_id=r.practice_id AND a.participant_id=r.participant_id WHERE r.practice_id=? ORDER BY r.participant_id LIMIT 71)";
async function parkingDeleteSnapshot(db,id){
 const metadata=await db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name='practice_parking_requests'").bind().first();
 if(!metadata||![0,1].includes(metadata.n))deny('unavailable');
 if(!metadata.n)return null;
 const p=await db.prepare('SELECT * FROM practices WHERE practice_id=?').bind(id).first();
 if(!p||![p.parking_enabled,p.parking_open,p.parking_confirmed,p.participation_locked??0].every(x=>[0,1].includes(x))||
    !Number.isSafeInteger(p.parking_revision)||p.parking_revision<0)deny('unavailable');
 const state=[p.parking_enabled,p.parking_open,p.parking_confirmed,p.parking_revision,p.participation_locked??0];
 if(!state.slice(0,4).some(Boolean))return null;
 const raw=(await db.prepare(parkingRowsSql).bind(id).first())?.payload;
 let rows;try{rows=JSON.parse(raw);}catch{deny('unavailable');}
 if(!Array.isArray(rows)||rows.length>70)deny('conflict');
 return {state,raw,rows,hasLock:Object.hasOwn(p,'participation_locked')};
}
async function snapshot(db,actor,sub,b,key,store){
 const epoch=await ledgerEpoch(db),scoped=epoch!==null,fence=epochFence(db,epoch);let results;
 try{results=await db.batch([
  db.prepare(guardSql(AUTH_GUARD+' AND '+NO_ARCHIVE)).bind(actor,sub,b.practiceId,b.practiceId,b.practiceId),
  ...specs.map(t=>db.prepare(sqlFor(t,scoped)).bind(...paramsFor(t,b.practiceId,scoped))),...fence
 ]);}catch{deny('unavailable');}
 if(!Array.isArray(results)||results.length!==specs.length+1+fence.length||results.some(x=>x?.success!==true)||results[0]?.results?.[0]?.checked!==1)deny('unavailable');
 const raw={},rows={};let size=0;
 for(let i=0;i<specs.length;i++){
  const t=specs[i],s=results[i+1]?.results?.[0]?.payload;
  if(typeof s!=='string'||(size+=bytes(s))>MAX_BYTES)deny('conflict');
  raw[t.name]=s;
  try{rows[t.name]=JSON.parse(s);}catch{deny('unavailable');}
  if(!Array.isArray(rows[t.name])||!validData(rows[t.name]))deny('conflict');
 }
 const p=rows.practices[0],id=b.practiceId;
 if(rows.practices.length!==1||p?.practice_id!==id||p.version!==b.expectedVersion)deny('conflict','VERSION_CHANGED');
 if(!dateOk(p.practice_date)||![0,1].includes(p.enabled))deny('conflict');
 const removed=rows.ledger_rows.filter(l=>l.practice_id===id||l.row_id==='P-'+id);
 let range=null;
 if(scoped){
  range=await ledgerRange(db,epoch,p.practice_date);
  const found=range.rows.filter(l=>l.practice_id===id||l.row_id==='P-'+id);
  if(JSON.stringify(found)!==JSON.stringify(removed))deny('conflict');
  // Only the practice rows are in raw.ledger_rows. The whole affected suffix
  // is fenced by the certified revision, and exact result proof in the batch.
  raw.ledger_epoch=epoch;raw.ledger_start=range.start;raw.ledger_count=range.rows.length;
 }
 if(removed.some(l=>l.kind==='opening'||l.status==='confirmed'))deny('conflict','SCHEDULE_DELETE_LOCKED');
 const receiptChecks=[];
 for(const l of removed){const c=await verifyReceiptCustody(db,l,{store,auditHmacKey:key,external:true});receiptChecks.push({rowId:l.row_id,...c});}
 const receiptManifest=receiptChecks.filter(x=>x.files.length).map(({rowId,files})=>({rowId,files}));
 const practiceLedger=removed.filter(l=>l.kind==='practice'||l.row_id==='P-'+id);
 if(p.enabled===1&&(practiceLedger.length!==1||practiceLedger[0].row_id!=='P-'+id||
    practiceLedger[0].practice_id!==id||practiceLedger[0].ledger_date!==p.practice_date||
    practiceLedger[0].publish_operation_id!==p.confirm_operation_id||!p.confirm_operation_id))deny('conflict');
 if(p.enabled===0&&(practiceLedger.length||p.confirm_operation_id!==null))deny('conflict');
 // External receipt custody and incomplete match upload are not yet connected.
 // Never lose a file reference or partial revision by guessing their state.
 await validateMatch(rows);
 const updates=balances(range?range.rows:rows.ledger_rows,new Set(removed.map(l=>l.row_id)),range);
 const counts=Object.fromEntries(specs.filter(t=>t.label).map(t=>[t.label,t.all?removed.length:rows[t.name].length]));
 const preimage=JSON.stringify({schema:1,practiceId:id,version:p.version,practice:p,
  ledgerRemoved:removed,ledgerChanged:updates.map(x=>({rowId:x.rowId,beforeBalance:x.beforeBalance,beforeVersion:x.version,afterBalance:x.balance,afterVersion:x.version+1})),
  related:Object.fromEntries(specs.slice(2).map(t=>[t.name,rows[t.name]])),...(receiptManifest.length?{receiptManifest}:{})});
 if(bytes(preimage)>MAX_BYTES)deny('conflict');
 const parking=await parkingDeleteSnapshot(db,id);
 const previewToken=await hmac(key,['schedule.delete.preview',sub,id,b.expectedVersion,await digest(JSON.stringify({raw,receiptChecks,...(parking?{parking:{state:parking.state,rows:parking.raw}}:{})}))]);
 return {raw,rows,counts,updates,preimage,previewToken,receiptChecks,parking,epoch,range};
}
export async function previewAppNativeScheduleDelete({db,verifiedLineSubject,body,auditHmacKey,store}={}){
 const b=input(body,'preview'),actor=await requireAdmin(db,verifiedLineSubject);
 const plan=await snapshot(db,actor,verifiedLineSubject,b,auditHmacKey,store);
 return {ok:true,data:{practiceId:b.practiceId,version:b.expectedVersion,counts:plan.counts,canDelete:true,previewToken:plan.previewToken}};
}
function auditResult(a,b,actor){
 if(!a||a.operation!=='schedule.delete'||a.actor_member_id!==actor||a.target_id!==b.practiceId)return null;
 try{
  const v=JSON.parse(a.result_json),res=v.response;
  if(!hex(v.requestHash)||!hex(v.archiveSha256)||v.expectedVersion!==b.expectedVersion||
   res?.practiceId!==b.practiceId||res.action!=='delete'||res.version!==b.expectedVersion+1||
   res.archived!==true||!res.removed||!specs.filter(t=>t.label).every(t=>Number.isSafeInteger(res.removed[t.label])&&res.removed[t.label]>=0))return null;
  return v;
 }catch{return null;}
}
async function readArchive(db,op,id,actor,v,expectedAt=null){
 const result=await db.prepare("SELECT practice_id,archived_by_member_id,archived_at_raw,chunk_index,chunk_count,snapshot_chunk,status FROM practice_delete_archive_chunks WHERE operation_id=? ORDER BY chunk_index").bind(op).all();
 const rows=result?.results;
 if(result?.success!==true||!Array.isArray(rows)||!rows.length||rows.length>100||
    rows.some((x,i)=>x.practice_id!==id||x.archived_by_member_id!==actor||x.chunk_index!==i+1||
     x.chunk_count!==rows.length||x.status!=='completed'||typeof x.snapshot_chunk!=='string'||(expectedAt!==null&&x.archived_at_raw!==expectedAt)))return null;
 const raw=rows.map(x=>x.snapshot_chunk).join('');
 if(bytes(raw)>MAX_BYTES||await digest(raw)!==v.archiveSha256)return null;
 try{const p=JSON.parse(raw);return p.schema===1&&p.practiceId===id&&p.version===v.expectedVersion&&p.practice?.practice_id===id&&p.practice.version===v.expectedVersion?p:null;}catch{return null;}
}
async function witness(db,b,actor,a){
 const v=auditResult(a,b,actor);if(!v)return null;
 try{
  const p=await readArchive(db,b.operationId,b.practiceId,actor,v);
  const remains=await db.prepare("SELECT (SELECT COUNT(*) FROM practices WHERE practice_id=?)+(SELECT COUNT(*) FROM ledger_rows WHERE practice_id=? OR row_id=?) AS n").bind(b.practiceId,b.practiceId,'P-'+b.practiceId).first();
  return p&&remains?.n===0?v:null;
 }catch{deny('unavailable');}
}
export async function lookupAppNativeScheduleDelete({db,verifiedLineSubject,body}={}){
 const b=input(body,'lookup'),actor=await requireAdmin(db,verifiedLineSubject);
 const v=await witness(db,b,actor,await lookupAudit(db,b.operationId));
 return {ok:true,data:v?{status:'committed',result:v.response}:{status:'unknown'}};
}
export async function deleteAppNativeSchedule({db,verifiedLineSubject,body,auditHmacKey,store,now=new Date(),mySmashMutationsEnabled=false}={}){
 const b=input(body,'execute'),actor=await requireAdmin(db,verifiedLineSubject);
 const requestHash=await hmac(auditHmacKey,['schedule.delete',verifiedLineSubject,b.practiceId,b.expectedVersion,b.previewToken]);
 const a=await lookupAudit(db,b.operationId);
 if(a){const v=await witness(db,b,actor,a);if(!v||v.requestHash!==requestHash)deny('conflict');return {ok:true,data:v.response,replayed:true};}
 const p=await snapshot(db,actor,verifiedLineSubject,b,auditHmacKey,store);
 if(p.previewToken!==b.previewToken)deny('conflict','VERSION_CHANGED');
 const response={practiceId:b.practiceId,action:'delete',version:b.expectedVersion+1,removed:p.counts,archived:true};
 const archiveSha256=await digest(p.preimage),chars=Array.from(p.preimage),chunks=[];
 for(let i=0;i<chars.length;i+=CHUNK)chunks.push(chars.slice(i,i+CHUNK).join(''));
 const parkingWitness=p.parking?await parkingArchiveWitness(auditHmacKey,{practiceId:b.practiceId,operationId:b.operationId,actor,at:now.toISOString(),requestHash,archiveSha256,state:p.parking.state,rows:p.parking.rows}):null;
 const record=JSON.stringify({requestHash,expectedVersion:b.expectedVersion,archiveSha256,response,...(parkingWitness?{parkingArchiveWitness:parkingWitness}:{})});
 const work=[db.prepare(guardSql(AUTH_GUARD+' AND '+NO_ARCHIVE)).bind(actor,verifiedLineSubject,b.practiceId,b.practiceId,b.practiceId),
  ...(p.range?beginLedgerMutation(db,p.epoch):epochFence(db,p.epoch)),...specs.map(t=>db.prepare(guardSql('('+sqlFor(t,p.epoch!==null)+')=?')).bind(...paramsFor(t,b.practiceId,p.epoch!==null),p.raw[t.name])),
  ...p.receiptChecks.map(c=>db.prepare(guardSql('('+receiptCustodySql.replace(' AS payload','')+')=?')).bind(c.rowId,c.raw))];
 if(p.parking){
  const [enabled,open,confirmed,revision,locked]=p.parking.state;
  work.push(db.prepare(guardSql('EXISTS(SELECT 1 FROM practices WHERE practice_id=? AND parking_enabled=? AND parking_open=? AND parking_confirmed=? AND parking_revision=?'+(p.parking.hasLock?' AND participation_locked=?':'')+') AND ('+parkingRowsSql.replace(' AS payload','')+')=?')).bind(b.practiceId,enabled,open,confirmed,revision,...(p.parking.hasLock?[locked]:[]),b.practiceId,p.parking.raw));
 }
 const write=(sql,args,n)=>{
  work.push(db.prepare(sql).bind(...args));
  // An unexpected zero/partial mutation must abort *inside* the transaction.
  work.push(db.prepare(guardSql('changes()=?')).bind(n));
 };
 write("INSERT INTO practice_delete_archive_chunks(operation_id,practice_id,archived_at_raw,archived_by_member_id,chunk_index,chunk_count,snapshot_chunk,status) SELECT ?,?,?,?,CAST(key AS INTEGER)+1,?,value,'completed' FROM json_each(?)",
  [b.operationId,b.practiceId,now.toISOString(),actor,chunks.length,JSON.stringify(chunks)],chunks.length);
 for(const name of ['payments','attendances','cash_audits','match_revision_chunks','match_operation_audit','guest_links','match_sessions','visitor_requests'])
  write('DELETE FROM '+name+' WHERE practice_id=?',[b.practiceId],p.rows[name].length);
 write("DELETE FROM ledger_rows WHERE practice_id=? OR row_id=?",[b.practiceId,'P-'+b.practiceId],p.counts['全体収支管理表']);
 if(p.updates.length){
  for(const part of p.range?ledgerChunks(p.updates):[p.updates]){const data=JSON.stringify(part.map(x=>({rowId:x.rowId,balance:x.balance,version:x.version})));
  if(p.range)write("WITH changeset AS MATERIALIZED (SELECT "+['rowId','version','balance'].map(k=>"json_extract(value,'$."+k+"') AS "+k).join(',')+" FROM json_each(?)) UPDATE ledger_rows SET balance_yen=c.balance,version=ledger_rows.version+1 FROM changeset c WHERE ledger_rows.status='open' AND ledger_rows.row_id=c.rowId AND ledger_rows.version=c.version",[data],part.length);
  else write("UPDATE ledger_rows SET balance_yen=(SELECT json_extract(value,'$.balance') FROM json_each(?) WHERE json_extract(value,'$.rowId')=ledger_rows.row_id),version=version+1 WHERE status='open' AND EXISTS(SELECT 1 FROM json_each(?) WHERE json_extract(value,'$.rowId')=ledger_rows.row_id AND json_extract(value,'$.version')=ledger_rows.version)",[data,data],part.length);}
 }
 write("DELETE FROM practices WHERE practice_id=? AND version=?",[b.practiceId,b.expectedVersion],1);
 if(p.parking)work.push(db.prepare(guardSql('NOT EXISTS(SELECT 1 FROM practice_parking_requests WHERE practice_id=?)')).bind(b.practiceId));
 write("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'schedule.delete',?,?,?,?)",[b.operationId,actor,now.toISOString(),b.practiceId,record],1);
 if(mySmashMutationsEnabled)work.push(...practiceRewardEventStatements(db,{practiceId:b.practiceId,at:now.toISOString(),operationId:b.operationId,mode:'delete'}));
 if(p.range){const removed=new Set(p.rows.ledger_rows.map(x=>x.row_id)),updates=new Map(p.updates.map(x=>[x.rowId,x]));const after=p.range.rows.filter(x=>!removed.has(x.row_id)).map(x=>updates.has(x.row_id)?{...x,balance_yen:updates.get(x.row_id).balance,version:x.version+1}:x);work.push(...ledgerRangeProof(db,p.range,after),...certifyLedger(db,p.epoch,removed.size+p.updates.length));}
 let result;try{result=await db.batch(work);}catch{deny('result_unknown');}
 if(!Array.isArray(result)||result.length!==work.length||result.some(x=>x?.success!==true))deny('result_unknown');
 return {ok:true,data:response};
}
// A deleted schedule's original confirmation may still have a pending client
// receipt. Only a complete, immutable archive + matching audit can prove it.
export async function archivedScheduleConfirmWitness(db,b,actor){
 const a=await db.prepare("SELECT operation_id,operation,actor_member_id,target_id,result_json FROM operation_audit WHERE operation='schedule.delete' AND target_id=? LIMIT 2").bind(b.practiceId).all();
 if(a?.success!==true||a.results?.length!==1)return false;
 const row=a.results[0];let rec;try{rec=JSON.parse(row.result_json);}catch{return false;}
 if(!Number.isSafeInteger(rec.expectedVersion)||rec.expectedVersion<b.expectedVersion+1)return false;
 const v=auditResult(row,{practiceId:b.practiceId,expectedVersion:rec.expectedVersion},row.actor_member_id);
 if(!v)return false;
 const archived=await readArchive(db,row.operation_id,b.practiceId,row.actor_member_id,v);
 const p=archived?.practice,ledger=archived?.ledgerRemoved?.filter(x=>x.row_id==='P-'+b.practiceId);
 return !!p&&p.enabled===1&&p.version===b.expectedVersion+1&&p.confirm_operation_id===b.operationId&&
  ledger?.length===1&&ledger[0].practice_id===b.practiceId&&ledger[0].ledger_date===p.practice_date&&
  ledger[0].kind==='practice'&&ledger[0].status==='open'&&ledger[0].publish_operation_id===b.operationId&&ledger[0].created_by_member_id===actor;
}

 // Admin review is strictly read-only. Return only verified date/place and
 // aggregate counts; no LINE IDs, names, file IDs, tokens or raw snapshots.
 const archiveTimeOk=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
 export async function readAppNativeDeletedPracticeList({db,verifiedLineSubject:sub,body:b}={}){
  if(!b||Array.isArray(b)||Object.keys(b).length!==1||!Object.hasOwn(b,'before'))deny('invalid_input');
  const cur=b.before;
  if(cur!==null&&(!cur||Array.isArray(cur)||Object.keys(cur).length!==2||!archiveTimeOk(cur.at)||!validOp(cur.operationId)))deny('invalid_input');
  const actor=await requireAdmin(db,sub);
  const a=await db.batch([db.prepare(guardSql(AUTH_GUARD)).bind(actor,sub),
   db.prepare("SELECT a.operation_id,a.practice_id,a.archived_at_raw,a.archived_by_member_id,o.operation,o.actor_member_id,o.target_id,o.timestamp_raw,o.result_json FROM practice_delete_archive_chunks a LEFT JOIN operation_audit o ON o.operation_id=a.operation_id WHERE a.chunk_index=1 AND (?='' OR a.archived_at_raw<? OR (a.archived_at_raw=? AND a.operation_id<?)) ORDER BY a.archived_at_raw DESC,a.operation_id DESC LIMIT 6").bind(cur?.at||'',cur?.at||'',cur?.at||'',cur?.operationId||'')]);
  if(!Array.isArray(a)||a.length!==2||a.some(x=>x?.success!==true)||a[0]?.results?.[0]?.checked!==1||!Array.isArray(a[1]?.results))deny('unavailable');
  const page=a[1].results.slice(0,5),records=[];
  for(const row of page){
   if(!validOp(row.operation_id)||!validId(row.practice_id)||!archiveTimeOk(row.archived_at_raw)||row.timestamp_raw!==row.archived_at_raw||row.actor_member_id!==row.archived_by_member_id)deny('conflict');
   let rec;try{rec=JSON.parse(row.result_json);}catch{deny('conflict');}
   const v=auditResult(row,{practiceId:row.practice_id,expectedVersion:rec?.expectedVersion},row.actor_member_id);
   if(!v||!validVersion(v.expectedVersion))deny('conflict');
   const p=await readArchive(db,row.operation_id,row.practice_id,row.actor_member_id,v,row.archived_at_raw);
   if(!p||!dateOk(p.practice?.practice_date)||typeof p.practice.place!=='string'||!Array.isArray(p.ledgerRemoved)||!p.related||typeof p.related!=='object')deny('conflict');
   const counts=Object.fromEntries(specs.filter(x=>x.label).map(x=>{
    const rows=x.all?p.ledgerRemoved:p.related[x.name];
    if(!Array.isArray(rows)||rows.length!==v.response.removed[x.label])deny('conflict');
    return [x.label,rows.length];
   }));
   const remains=await db.prepare("SELECT (SELECT COUNT(*) FROM practices WHERE practice_id=?)+(SELECT COUNT(*) FROM ledger_rows WHERE practice_id=? OR row_id=?) AS n").bind(row.practice_id,row.practice_id,'P-'+row.practice_id).first();
   if(remains?.n!==0)deny('conflict');
   records.push({date:p.practice.practice_date,place:p.practice.place,deletedAt:row.archived_at_raw,counts,receiptCount:p.ledgerRemoved.filter(x=>!!x.receipt_file_id).length,verified:true});
  }
  const guard=await db.batch([db.prepare(guardSql(AUTH_GUARD)).bind(actor,sub)]);
  if(guard?.length!==1||guard[0]?.success!==true||guard[0]?.results?.[0]?.checked!==1)deny('forbidden');
  const last=page.at(-1);
  return {ok:true,data:{records,next:a[1].results.length>5?{at:last.archived_at_raw,operationId:last.operation_id}:null,readOnly:true}};
 }
