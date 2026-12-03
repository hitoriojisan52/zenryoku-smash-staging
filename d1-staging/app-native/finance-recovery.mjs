// Stage candidate, not mounted until exact immutable guards and rollout are proven.
// A closure is an administrator's replay fence, not evidence of an original actor
// or proof of nonpayment outside the atomic D1 transaction.
import {ScheduleWriteError,appNativeHashRequest} from './schedule-add.mjs';
const fail=code=>{throw new ScheduleWriteError(code);};
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);
const check=(db,sql,...args)=>q(db,"SELECT CASE WHEN ("+sql+") THEN 1 ELSE json_extract('FINANCE_RECOVERY_GUARD','$.x') END AS authorized",...args);
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const op=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{12,80}$/.test(x);
const row=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{3,110}$/.test(x);
const practice=x=>typeof x==='string'&&/^PR-[A-Za-z0-9_-]{8,96}$/.test(x);
const paths=['ledger/change','payment','category','adjustment','expense','cash/save'];
const actions=['add','edit','delete','confirm','unlock'];
export function normalizeFinanceRecovery(p){
 if(!p||Array.isArray(p)||!paths.includes(p.path)||!op(p.operationId))fail('invalid_input');
 const ledger=p.path==='ledger/change',person=['payment','category'].includes(p.path);
 const keys=['path','operationId',...(ledger?['rowId','action']:['practiceId',...(person?['participantId']:[])])];
 if(Object.keys(p).length!==keys.length||keys.some(k=>!Object.hasOwn(p,k))||(ledger?(!row(p.rowId)||!actions.includes(p.action)):(!practice(p.practiceId)||person&&(!row(p.participantId)||p.participantId.length>100))))fail('invalid_input');
 return {operationId:p.operationId,mode:ledger?'ledger.change':p.path==='cash/save'?'cash.save':p.path,target:ledger?p.rowId:p.practiceId+(person?'|'+p.participantId:''),action:ledger?p.action:null};
}
export const financeRecoveryDefinitions=Object.freeze([
 {name:'tr_native_finance_close_insert',sql:"CREATE TRIGGER tr_native_finance_close_insert BEFORE INSERT ON operation_audit WHEN NEW.operation='finance.close' OR EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=NEW.operation_id AND operation='finance.close') BEGIN SELECT CASE WHEN EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=NEW.operation_id AND operation='finance.close') OR NEW.operation<>'finance.close' OR NOT EXISTS(SELECT 1 FROM members m WHERE m.member_id=NEW.actor_member_id AND m.active=1 AND m.is_admin=1) OR NOT EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2) OR json_valid(NEW.result_json)<>1 OR json_extract(NEW.result_json,'$.status') IS NOT 'closed_unknown' OR json_extract(NEW.result_json,'$.protocol') IS NOT 1 OR json_extract(NEW.result_json,'$.originalActor') IS NOT NULL OR json_extract(NEW.result_json,'$.operationId') IS NOT NEW.operation_id OR json_extract(NEW.result_json,'$.target') IS NOT NEW.target_id OR COALESCE(json_extract(NEW.result_json,'$.mode'),'') NOT IN ('ledger.change','payment','category','adjustment','expense','cash.save') OR length(COALESCE(json_extract(NEW.result_json,'$.resultHash'),''))<>64 THEN RAISE(ABORT,'FINANCE_CLOSE_INVALID') END; END"},
 {name:'tr_native_finance_close_update',sql:"CREATE TRIGGER tr_native_finance_close_update BEFORE UPDATE ON operation_audit WHEN OLD.operation='finance.close' OR NEW.operation='finance.close' OR EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=NEW.operation_id AND operation='finance.close') BEGIN SELECT RAISE(ABORT,'FINANCE_CLOSE_IMMUTABLE'); END"},
 {name:'tr_native_finance_close_delete',sql:"CREATE TRIGGER tr_native_finance_close_delete BEFORE DELETE ON operation_audit WHEN OLD.operation='finance.close' BEGIN SELECT RAISE(ABORT,'FINANCE_CLOSE_IMMUTABLE'); END"}
].map(Object.freeze));
const norm=s=>String(s).trim().replace(/;$/,'').replace(/\s+/g,' ');
export function financeRecoverySchemaMatches(rows){
 return Array.isArray(rows)&&rows.length===financeRecoveryDefinitions.length&&financeRecoveryDefinitions.every(d=>rows.filter(x=>x.name===d.name&&norm(x.sql)===norm(d.sql)).length===1);
}
const schemaSql="SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_finance_close_%'";
async function schema(db){const r=await q(db,schemaSql).all();if(r?.success!==true||!financeRecoverySchemaMatches(r.results))fail('unavailable');}
async function admin(db,sub){if(typeof sub!=='string'||!/^U[0-9a-f]{32}$/i.test(sub))fail('forbidden');const m=await q(db,'SELECT member_id FROM members WHERE line_user_id=? AND active=1 AND is_admin=1',sub).first();if(!m?.member_id)fail('forbidden');return m.member_id;}
const auth=(db,sub,m)=>check(db,"EXISTS(SELECT 1 FROM members WHERE member_id=? AND line_user_id=? AND active=1 AND is_admin=1) AND EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2)",m,sub);
const audit=(db,id)=>q(db,'SELECT operation_id,operation,actor_member_id,target_id,timestamp_raw,result_json FROM operation_audit WHERE operation_id=?',id);
async function batch(db,stmts,write=false){let v;try{v=await db.batch(stmts);}catch{fail(write?'result_unknown':'unavailable');}if(!Array.isArray(v)||v.length!==stmts.length||v.some(x=>x?.success!==true||x.results?.some(y=>Object.hasOwn(y,'authorized')&&y.authorized!==1)))fail(write?'result_unknown':'unavailable');return v;}
const digest=(key,m,n,at)=>appNativeHashRequest(key,['finance.close.v1',m,n.operationId,n.mode,n.target,n.action,at]);
const proof=(key,m,n,at)=>appNativeHashRequest(key,['finance.close.inspect.v1',m,n.operationId,n.mode,n.target,n.action,at]);
const done=data=>({ok:true,data});
async function classify(key,m,n,a){
 if(!a)return 'no_matching_record';
 let v;try{v=JSON.parse(a.result_json);}catch{return 'unverifiable';}
 if(a.operation==='finance.close'){
  if(a.actor_member_id!==m||a.operation_id!==n.operationId||a.target_id!==n.target||Object.keys(v||{}).length!==8||!Number.isFinite(Date.parse(a.timestamp_raw))||v?.protocol!==1||v.status!=='closed_unknown'||v.originalActor!==null||v.operationId!==n.operationId||v.target!==n.target||v.mode!==n.mode||v.action!==n.action||!hex(v.resultHash)||v.resultHash!==await digest(key,m,n,a.timestamp_raw))return 'unverifiable';
  return 'closed_unknown';
 }
 if(a.operation!==n.mode||a.actor_member_id!==m||a.target_id!==n.target||!hex(v?.requestHash)||v.response?.operationId!==n.operationId)return 'unverifiable';
 const x=v.response;
 if(n.mode==='ledger.change')return x.rowId===n.target&&x.action===n.action&&Number.isSafeInteger(x.version)&&x.version>=1?'committed':'unverifiable';
 const [p,person]=n.target.split('|');
 return x.practiceId===p&&(!person||x.participantId===person)?'committed':'unverifiable';
}
export async function verifyFinanceClosureEvidence(a,key){
 try{
  const v=JSON.parse(a.result_json),mode=v?.mode;
  const [practiceId,participantId]=String(a.target_id||'').split('|');
  const p=mode==='ledger.change'?{path:'ledger/change',operationId:a.operation_id,rowId:a.target_id,action:v.action}:{path:mode==='cash.save'?'cash/save':mode,operationId:a.operation_id,practiceId,...(['payment','category'].includes(mode)?{participantId}:{})};
  const n=normalizeFinanceRecovery(p);
  return typeof a.actor_member_id==='string'&&row(a.actor_member_id)&&await classify(key,a.actor_member_id,n,a)==='closed_unknown';
 }catch{return false;}
}
function exact(b,keys){if(!b||Array.isArray(b)||Object.keys(b).length!==keys.length||keys.some(k=>!Object.hasOwn(b,k)))fail('invalid_input');}
export async function inspectFinanceRecovery({db,verifiedLineSubject:sub,body,now,auditHmacKey:key,financeRecoveryEnabled=false}={}){
 if(!financeRecoveryEnabled)fail('forbidden');exact(body,['journal']);const n=normalizeFinanceRecovery(body.journal),m=await admin(db,sub);await schema(db);
 const [,a]=await batch(db,[auth(db,sub,m),audit(db,n.operationId)]);if(!Array.isArray(a.results)||a.results.length>1)fail('unavailable');
 const status=await classify(key,m,n,a.results[0]);
 const at=now.toISOString();
 return done({status,...n,...(status==='no_matching_record'?{observedAt:at,proof:await proof(key,m,n,at)}:{})});
}
export async function closeFinanceRecovery({db,verifiedLineSubject:sub,body,now,auditHmacKey:key,financeRecoveryEnabled=false}={}){
 if(!financeRecoveryEnabled)fail('forbidden');exact(body,['journal','observedAt','proof','confirm']);const n=normalizeFinanceRecovery(body.journal),m=await admin(db,sub);await schema(db);
 const observed=Date.parse(body.observedAt);
 if(body.confirm!=='close_finance_unknown'||!Number.isFinite(observed)||observed>now.getTime()||now.getTime()-observed>300000||!hex(body.proof)||body.proof!==await proof(key,m,n,body.observedAt))fail('invalid_input');
 const prior=await audit(db,n.operationId).first(),status=await classify(key,m,n,prior);
 if(prior){await batch(db,[auth(db,sub,m)]);if(!['committed','closed_unknown'].includes(status))fail('conflict');return done({status,...n});}
 const at=now.toISOString(),v={protocol:1,status:'closed_unknown',originalActor:null,operationId:n.operationId,target:n.target,mode:n.mode,action:n.action,resultHash:await digest(key,m,n,at)};
 // Existing business writers require the same operation ID absent inside their
 // transaction; the primary key arbitrates even when a delayed write races us.
 // Never update/delete prior audit or any finance row.
 await batch(db,[auth(db,sub,m),check(db,'NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?)',n.operationId),q(db,"INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'finance.close',?,?,?,?)",n.operationId,m,at,n.target,JSON.stringify(v)),check(db,'changes()=1')],true);
 return done({status:'closed_unknown',...n});
}
