'use strict';
// Dedicated validation data only. No LINE identity, member, approval or finance
// is fabricated. The normal Cron publishes the pending practice; the human
// administrator approves the four prepared visitor requests through normal UI.
const crypto=require('node:crypto');
const ID='PR-SYN-match-20261125-v1',OP='SYN-MATCH-FIXTURE-20261125-V1',TYPE='stage.fixture.match.v1';
const PLACE='【架空検証】対戦表・集金テスト',MEMO='開発側生成の架空検証データ';
const PEOPLE=Object.freeze([1,2,3,4].map(n=>Object.freeze({
 requestId:'VR-SYN-match-20261125-'+n,participantId:'PV-SYN-match-20261125-'+n,
 name:'架空参加者'+n,nameKana:'カクウサンカシャ'+n,memo:MEMO
})));
const noGo=code=>{throw Error('ZS_MATCH_FIXTURE_NO_GO_'+code);};
const lit=x=>"'"+x.replace(/'/g,"''")+"'";
const dateOk=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
function record(seed,date){
 if(!dateOk(date)||typeof seed!=='string'||seed.length<43)noGo('INPUT');
 const response={practiceId:ID,date,place:PLACE,remark:MEMO,visitors:PEOPLE};
 const requestHash=crypto.createHmac('sha256',seed).update(JSON.stringify([TYPE,OP,response])).digest('hex');
 return {schema:1,source:'development-stage-fixture',requestHash,response};
}
function markerSql(){
 return "(SELECT COUNT(*) FROM operation_audit f WHERE f.operation_id="+lit(OP)+" AND f.operation="+lit(TYPE)+" AND f.actor_member_id IS NULL AND f.target_id="+lit(ID)+" AND json_extract(f.result_json,'$.schema')=1 AND json_extract(f.result_json,'$.source')='development-stage-fixture' AND json_extract(f.result_json,'$.response.practiceId')="+lit(ID)+" AND length(json_extract(f.result_json,'$.requestHash'))=64)=1";
}
function visitorScope(v){
 return "("+v+".practice_id="+lit(ID)+" AND "+v+".requested_by_member_id IS NULL AND ("+PEOPLE.map(p=>"("+v+".request_id="+lit(p.requestId)+" AND "+v+".participant_id="+lit(p.participantId)+")").join(' OR ')+") AND "+markerSql()+")";
}
function initialFields(v){
 return "("+v+".status='pending' AND "+v+".version=0 AND "+v+".last_operation_id="+lit(OP)+" AND "+v+".reviewed_at_raw IS NULL AND "+v+".reviewed_by_member_id IS NULL AND ("+PEOPLE.map(p=>"("+v+".request_id="+lit(p.requestId)+" AND "+v+".name="+lit(p.name)+" AND "+v+".name_kana="+lit(p.nameKana)+" AND "+v+".memo="+lit(p.memo)+")").join(' OR ')+"))";
}
function initialVisitor(v){return "("+visitorScope(v)+" AND "+initialFields(v)+")";}
// Factor the same fixed scope and marker into a single materialized CTE.
// D1 rejected the expanded 34,415-byte safety witness. All checks remain
// in the same SELECT snapshot; this is not a relaxation of eligibility.
function witnessCte(){
 return "zs_fixture_visitors AS MATERIALIZED (SELECT v.practice_id,v.request_id,v.participant_id,v.status,CASE WHEN "+initialFields('v')+" THEN 1 ELSE 0 END AS is_initial FROM visitor_requests v WHERE "+visitorScope('v')+")";
}
function compactVisitor(v,initial=false){
 return "EXISTS(SELECT 1 FROM zs_fixture_visitors zf WHERE zf.request_id="+v+".request_id AND zf.practice_id="+v+".practice_id AND zf.participant_id="+v+".participant_id"+(initial?" AND zf.is_initial=1":"")+")";
}
const compactWitness={
 visitorScope:v=>compactVisitor(v),initialVisitor:v=>compactVisitor(v,true),
 attendanceScope:a=>"("+a+".practice_id="+lit(ID)+" AND "+a+".category='visitor' AND "+a+".registered_by_member_id IS NULL AND EXISTS(SELECT 1 FROM zs_fixture_visitors zf WHERE zf.practice_id="+a+".practice_id AND zf.participant_id="+a+".participant_id AND zf.status='approved'))"
};
function attendanceScope(a){
 return "("+a+".practice_id="+lit(ID)+" AND "+a+".category='visitor' AND "+a+".registered_by_member_id IS NULL AND EXISTS(SELECT 1 FROM visitor_requests fv WHERE fv.practice_id="+a+".practice_id AND fv.participant_id="+a+".participant_id AND fv.status='approved' AND "+visitorScope('fv')+"))";
}
function inventorySql(){
 const vr=PEOPLE.map(p=>lit(p.requestId)).join(','),pv=PEOPLE.map(p=>lit(p.participantId)).join(',');
 return "SELECT (SELECT COUNT(*) FROM operation_audit WHERE operation_id="+lit(OP)+" OR operation="+lit(TYPE)+") AS markers,"
 +"(SELECT COUNT(*) FROM practices WHERE practice_id="+lit(ID)+") AS practice,"
 +"(SELECT COUNT(*) FROM practice_delete_archive_chunks WHERE practice_id="+lit(ID)+" AND status='completed' AND chunk_index=1) AS archived,"
 +"(SELECT COUNT(*) FROM visitor_requests WHERE practice_id="+lit(ID)+" AND "+visitorScope('visitor_requests')+") AS visitors,"
 +"(SELECT COUNT(*) FROM visitor_requests WHERE (request_id IN ("+vr+") OR participant_id IN ("+pv+")) AND NOT "+visitorScope('visitor_requests')+") AS foreign_visitors,"
 +"(SELECT COUNT(*) FROM attendances WHERE participant_id IN ("+pv+") AND NOT "+attendanceScope('attendances')+") AS foreign_attendance,"
 +"(SELECT COUNT(*) FROM payments WHERE participant_id IN ("+pv+") AND practice_id<>"+lit(ID)+") AS foreign_payments,"
 +"(SELECT COUNT(*) FROM ledger_rows WHERE row_id="+lit('P-'+ID)+" OR practice_id="+lit(ID)+") AS ledgers";
}
function inspect(read,seed){
 const rows=read(inventorySql());
 if(rows.length!==1||Object.values(rows[0]).some(x=>!Number.isSafeInteger(x)||x<0))noGo('INVENTORY');
 const x=rows[0];if(x.foreign_visitors||x.foreign_attendance||x.foreign_payments)noGo('FOREIGN_SCOPE');
 if(x.markers===0){if(x.practice||x.archived||x.visitors||x.ledgers)noGo('ORPHAN');return 'absent';}
 if(x.markers!==1)noGo('MARKER_COUNT');
 const a=read("SELECT operation_id,operation,actor_member_id,target_id,result_json FROM operation_audit WHERE operation_id="+lit(OP));
 if(a.length!==1||a[0].operation!==TYPE||a[0].actor_member_id!==null||a[0].target_id!==ID)noGo('MARKER');
 let actual;try{actual=JSON.parse(a[0].result_json);}catch{noGo('MARKER_JSON');}
 if(JSON.stringify(actual)!==JSON.stringify(record(seed,actual?.response?.date)))noGo('MARKER_HMAC');
 if(x.practice===1&&x.archived===0&&x.visitors===4&&x.ledgers<=1)return 'present';
 if(x.practice===0&&x.archived===1&&x.visitors===0&&x.ledgers===0)return 'archived';
 noGo('PARTIAL_STATE');
}
function plan(seed,date,now){
 const rec=record(seed,date),at=now.toISOString();
 const vr=PEOPLE.map(p=>lit(p.requestId)).join(','),pv=PEOPLE.map(p=>lit(p.participantId)).join(',');
 const guard=s=>({sql:"SELECT CASE WHEN ("+s+") THEN 1 ELSE json_extract('MATCH_FIXTURE_GUARD_FAILED','$.ok') END AS authorized",params:[]});
 const one=()=>guard('changes()=1');
 const q=(sql,...params)=>({sql,params});
 return [
 guard("EXISTS(SELECT 1 FROM zs_app_business_stage_guard WHERE marker='ZS_APP_NATIVE_BUSINESS_STAGE_20261124' AND auth_only=1) AND EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2) AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id="+lit(OP)+" OR operation="+lit(TYPE)+" OR target_id="+lit(ID)+") AND NOT EXISTS(SELECT 1 FROM practices WHERE practice_id="+lit(ID)+" OR practice_date="+lit(date)+") AND NOT EXISTS(SELECT 1 FROM practice_delete_archive_chunks WHERE practice_id="+lit(ID)+") AND NOT EXISTS(SELECT 1 FROM ledger_rows WHERE row_id="+lit('P-'+ID)+" OR practice_id="+lit(ID)+" OR kind='practice' AND ledger_date="+lit(date)+" OR kind<>'opening' AND status='confirmed' AND ledger_date>"+lit(date)+") AND NOT EXISTS(SELECT 1 FROM visitor_requests WHERE request_id IN ("+vr+") OR participant_id IN ("+pv+")) AND NOT EXISTS(SELECT 1 FROM attendances WHERE participant_id IN ("+pv+")) AND NOT EXISTS(SELECT 1 FROM payments WHERE participant_id IN ("+pv+"))"),
 q("INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,enabled,remark,version) VALUES(?,?,?,'13:00','16:00',3,0,?,1)",ID,date,PLACE,MEMO),one(),
 ...PEOPLE.flatMap(p=>[q("INSERT INTO visitor_requests(request_id,practice_id,participant_id,name,name_kana,memo,requested_by_member_id,status,version,requested_at_raw,last_operation_id) VALUES(?,?,?,?,?,?,NULL,'pending',0,?,?)",p.requestId,ID,p.participantId,p.name,p.nameKana,p.memo,at,OP),one()]),
 q("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,NULL,?,?,?)",OP,TYPE,at,ID,JSON.stringify(rec)),one()
 ];
}
async function provision(c,read,{fetcher=fetch,now=new Date()}={}){
 if(!/^https:\/\/zenryoku-smash-app-native-business-stage\.[a-z0-9.-]+\.workers\.dev$/.test(c.origin)||!/^\w{32}$/.test(c.account)||!/^[-a-f0-9]{36}$/i.test(c.id))noGo('TARGET');
 if(inspect(read,c.seed)!=='absent')noGo('ALREADY_PROVISIONED_NO_RETRY');
 const {scheduleAutoWindow}=await import('../d1-staging/app-native/schedule-auto.mjs');
 const w=scheduleAutoWindow(now),date=w.end;
 if(date<=w.start)noGo('WINDOW_TOO_SHORT');
 const batch=plan(c.seed,date,now);
 // Exactly one fixed-target SQL batch; no retry on error or lost response.
 let ack=false;
 try{
  const res=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+c.account+'/d1/database/'+c.id+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+c.d1Token,'content-type':'application/json'},body:JSON.stringify({batch}),signal:AbortSignal.timeout(30000)});
  const data=await res.json();
  ack=res.ok&&!res.redirected&&data?.success===true&&Array.isArray(data.result)&&data.result.length===batch.length&&data.result.every(v=>v.success===true);
  if(!ack){
   const codes=(Array.isArray(data?.errors)?data.errors:[]).map(e=>e?.code).filter(Number.isSafeInteger).slice(0,5);
   console.error('ZS_MATCH_FIXTURE_BATCH_DIAGNOSTIC: http='+res.status+' codes='+codes.join(','));
  }
 }catch{console.error('ZS_MATCH_FIXTURE_BATCH_DIAGNOSTIC: transport-or-response-unknown');}
 let state;try{state=inspect(read,c.seed);}catch{noGo('RESULT_UNKNOWN');}
 if(!ack||state!=='present'){
  console.error('ZS_MATCH_FIXTURE_RECONCILIATION: '+state+'; no retry');
  noGo('RESULT_UNKNOWN');
 }
 return {date,visitors:4};
}
module.exports={ID,OP,TYPE,PLACE,MEMO,PEOPLE,record,visitorScope,initialVisitor,attendanceScope,witnessCte,compactWitness,inspect,plan,provision,inventorySql};
