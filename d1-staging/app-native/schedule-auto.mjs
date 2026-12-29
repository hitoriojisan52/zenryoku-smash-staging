/**
 * Automatic schedule acceptance for a dedicated new app-native D1 service.
 * Not imported by the existing 47-route Worker. The only permitted caller is
 * a trusted Cloudflare monthly scheduled() event on JST day 25. No public auto route.
 *
 * Each schedule uses the same ledger-chain and later-confirmation checks as
 * manual schedule.confirm. Practice + zero-yen ledger + audit must commit in
 * one D1.batch(). One failed practice must not stop the remaining candidates.
 */
import {CONFIRM_LEDGER_SQL, CONFIRM_PRACTICE_SQL,certifiedPublicationSql,publicationPostFence} from './schedule-confirm.mjs';
import {ledgerEpoch,epochFence,beginLedgerMutation,certifyLedger} from './ledger-integrity.mjs';
import {appNativeHashRequest} from './schedule-add.mjs';
const deny = code => { throw new Error('schedule_auto_'+code); };
const validDate = v => typeof v==='string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(v+'T00:00:00Z')) &&
  new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const validPractice = v => typeof v==='string' &&
  /^PR-[A-Za-z0-9_-]{8,96}$/.test(v);
function replaceOnce(source, from, to) {
  if(source.split(from).length!==2)throw Error('schedule_auto_sql_contract_changed');
  return source.replace(from,to);
}
/* Preserve all the manual finance protections, but remove the human-admin
 * JOIN: cron is a system actor with a NULL audit actor, not an impersonated
 * LINE member. The cron's authority comes from scheduled(), not HTTP.
 */
export const AUTO_LEDGER_SQL = replaceOnce(replaceOnce(replaceOnce(
  CONFIRM_LEDGER_SQL,
  "'practice',p.practice_id,'open',1,?,?",
  "'practice',p.practice_id,'open',1,NULL,?"),
  "JOIN members m ON m.member_id=? AND m.line_user_id=? AND m.active=1 AND m.is_admin=1\n",
  ""),
  "AND p.confirm_operation_id IS NULL AND p.practice_date>=?",
  "AND p.confirm_operation_id IS NULL AND p.practice_date>=? AND p.practice_date<=?");
export const AUTO_PRACTICE_SQL = replaceOnce(CONFIRM_PRACTICE_SQL,
  "AND EXISTS(SELECT 1 FROM members WHERE member_id=? AND line_user_id=?\n AND active=1 AND is_admin=1)\n",
  "");
export const AUTO_AUDIT_SQL = "INSERT INTO operation_audit(operation_id,operation,"+
  "actor_member_id,timestamp_raw,target_id,result_json) "+
  "VALUES(?,'schedule.auto',NULL,?,?,?)";
const CANDIDATE_SQL = "SELECT practice_id,practice_date,version "+
 "FROM practices WHERE enabled=0 AND confirm_operation_id IS NULL "+
 "AND practice_date>=? AND practice_date<=? "+
 "AND NOT EXISTS(SELECT 1 FROM operation_audit a WHERE a.target_id=practices.practice_id "+
 "AND a.operation IN ('schedule.add','schedule.edit') AND a.timestamp_raw>?) "+
 "ORDER BY practice_date,practice_id LIMIT ?";
const READY_SQL = "SELECT generation FROM app_setup_state "+
  "WHERE singleton_key='app' AND state='ready' AND generation>=2";
const AUDIT_SQL = "SELECT operation,actor_member_id,target_id,result_json "+
  "FROM operation_audit WHERE operation_id=?";
const WITNESS_SQL = "SELECT p.practice_date,p.enabled,p.version,p.confirm_operation_id,"+
 " l.publish_operation_id,l.ledger_date,l.kind,l.status,l.created_by_member_id "+
 "FROM practices p JOIN ledger_rows l ON l.row_id='P-'||p.practice_id "+
 "AND l.practice_id=p.practice_id WHERE p.practice_id=?";
const hex = bytes => Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
export function scheduleAutoWindow(now=new Date()) {
  if(!(now instanceof Date)||!Number.isFinite(now.getTime()))deny('invalid_clock');
  const start = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',
    year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  if(!validDate(start))deny('invalid_clock');
  const y=Number(start.slice(0,4)),m=Number(start.slice(5,7));
  const end=new Date(Date.UTC(y,m+(Number(start.slice(8))>=25?1:0),0))
    .toISOString().slice(0,10);
  if(!validDate(end)||end<start)deny('invalid_clock');
  return {start,end};
}
async function operationId(practiceId,version) {
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(
    'schedule.auto|'+practiceId+'|'+version));
  return 'AUTO-'+hex(new Uint8Array(bytes));
}
/* A read-only witness is the sole evidence of commit after lost responses.
 * Absence of this witness means UNKNOWN, not permission to auto-retry NOW.
 */
async function lookupWitness(db,opId,candidate,hash) {
  const a=await db.prepare(AUDIT_SQL).bind(opId).first();
  if(!a||a.operation!=='schedule.auto'||a.actor_member_id!==null||
    a.target_id!==candidate.practice_id)return false;
  let rec;
  try{rec=JSON.parse(a.result_json);}catch{return false;}
  if(!rec||rec.requestHash!==hash||
    rec.expectedVersion!==candidate.version||
    rec.response?.action!=='auto_confirm'||
    rec.response?.practiceId!==candidate.practice_id||
    rec.response?.version!==candidate.version+1||
    rec.response?.ledgerCreated!==true)return false;
  const w=await db.prepare(WITNESS_SQL).bind(candidate.practice_id).first();
  return !!w && w.enabled===1 && w.version===candidate.version+1 &&
    w.confirm_operation_id===opId && w.publish_operation_id===opId &&
    w.practice_date===candidate.practice_date &&
    w.ledger_date===candidate.practice_date &&
    w.kind==='practice' && w.status==='open' &&
    w.created_by_member_id===null;
}
async function commitOne(db,candidate,key,now,window) {
  const id=candidate.practice_id,ver=candidate.version;
  const opId=await operationId(id,ver);
  const requestHash=await appNativeHashRequest(key,['schedule.auto',id,ver]);
  if(await db.prepare(AUDIT_SQL).bind(opId).first()){
    return await lookupWitness(db,opId,candidate,requestHash)?'already':'unknown';
  }
  const response={practiceId:id,action:'auto_confirm',
    version:ver+1,ledgerCreated:true};
  const record=JSON.stringify({requestHash,expectedVersion:ver,
    windowStart:window.start,windowEnd:window.end,response});
  try {
    const epoch=await ledgerEpoch(db),before=beginLedgerMutation(db,epoch),after=epoch===null?[]:[publicationPostFence(db,id,opId,null),...certifyLedger(db,epoch,1)];
    const batch=await db.batch([...before,
      db.prepare(epoch===null?AUTO_LEDGER_SQL:certifiedPublicationSql(AUTO_LEDGER_SQL)).bind(opId,id,ver,window.start,window.end),
      db.prepare(AUTO_PRACTICE_SQL).bind(opId,id,ver,opId),
      db.prepare(AUTO_AUDIT_SQL).bind(opId,now.toISOString(),id,record),...after
    ]);
    if(Array.isArray(batch)&&batch.length===before.length+3+after.length &&
      batch.every(x=>x?.success===true)&&batch.slice(before.length,before.length+3).every(x=>x.meta?.changes===1))
      return 'committed';
  } catch {/* Includes CAS race, audit abort and lost ACK. */}
  // Read ONLY. A missing witness is always unknown; never write a second time.
  try {
    return await lookupWitness(db,opId,candidate,requestHash)?'committed':'unknown';
  } catch {return 'unknown';}
}
/**
 * Return only limited classifications, never expose them on a public route.
 * No daily catch-up: unresolved entries remain pending for explicit manual confirmation or the next monthly event.
 */
export async function runAppNativeScheduleAuto({db,auditHmacKey,
  now=new Date(),limit=200}={}) {
  if(!db||typeof db.prepare!=='function'||typeof db.batch!=='function'||
     typeof auditHmacKey!=='string'||auditHmacKey.length<32||
     !Number.isSafeInteger(limit)||limit<1||limit>200)deny('unavailable');
  const window=scheduleAutoWindow(now);
  if(!window.start.endsWith('-25'))return {ok:true,window,checked:0,committed:0,already:0,unknown:0,monthlySkipped:true};
  // The scheduled midnight snapshot excludes additions/edits after the monthly
  // slot, even if a provider repeats or delays that same event during day 25.
  const cutoff=new Date(Date.parse(window.start+'T00:00:00+09:00')).toISOString();
  let ready,rows;
  try {
    ready=await db.prepare(READY_SQL).first();
    if(!ready)return {ok:true,window,setupReady:false,
      checked:0,committed:0,already:0,unknown:0};
    const result=await db.prepare(CANDIDATE_SQL)
      .bind(window.start,window.end,cutoff,limit).all();
    if(!result||result.success!==true||!Array.isArray(result.results)||
       result.results.length>limit)deny('unavailable');
    rows=result.results;
  }catch{deny('unavailable');}
  const seen=new Set();
  for(const row of rows){
    if(!row||!validPractice(row.practice_id)||!validDate(row.practice_date)||
       row.practice_date<window.start||row.practice_date>window.end||
       !Number.isSafeInteger(row.version)||row.version<1||
       seen.has(row.practice_id))deny('invalid_data');
    seen.add(row.practice_id);
  }
  const result={ok:true,window,setupReady:true,
    checked:rows.length,committed:0,already:0,unknown:0};
  for(const row of rows){
    let state='unknown';
    try{state=await commitOne(db,row,auditHmacKey,now,window);}catch{}
    result[state]++;
  }
  return result;
}

