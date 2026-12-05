'use strict';
// Bounded aggregate-only read, using the original catalog/initial registration
// contract. Neither LINE IDs nor phrase hashes are returned or logged.
const {makePlan}=require('./app-native-production-last-access-schema.cjs');
const {sql:oldSql}=require('./app-native-production-registration-evidence.cjs');
const fail=c=>{throw Error('PRODUCTION_DEVELOPER_REGISTRATION_NO_GO_'+c)};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const replace=(s,a,b)=>{if(s.split(a).length!==2)fail('SOURCE');return s.replace(a,b)};
function registrationBatch(subject){
 const plan=makePlan(subject);
 if(plan.digest!=='cb472a252a1b758f071ff0d49c6f414688f3d9fdcab9a1c8c026e4c49bad47d7')fail('SOURCE');
 let sql=replace(oldSql,'SELECT operation_id,operation,actor_member_id,target_id FROM operation_audit LIMIT 3','SELECT operation_id,operation,actor_member_id,target_id,result_json FROM operation_audit LIMIT 5');
 sql=replace(sql,'LIMIT 5) SELECT ','LIMIT 5), d AS (SELECT member_id,phrase_hash,elevated,role_version FROM app_developer_accounts LIMIT 2) SELECT ');
 sql+=",(SELECT COUNT(*) FROM d) AS developerCount,EXISTS(SELECT 1 FROM d JOIN s ON s.bootstrap_admin_member_id=d.member_id WHERE d.phrase_hash IS NULL AND d.elevated=0 AND d.role_version=0) AS pending,EXISTS(SELECT 1 FROM d JOIN s ON s.bootstrap_admin_member_id=d.member_id WHERE length(d.phrase_hash)=64 AND d.phrase_hash NOT GLOB '*[^0-9a-f]*' AND d.elevated=1 AND d.role_version=1) AS enrolled,(SELECT COUNT(*) FROM a JOIN s ON s.bootstrap_admin_member_id=a.actor_member_id AND s.bootstrap_admin_member_id=a.target_id WHERE a.operation='developer.enroll' AND a.operation_id='DEV-INITIAL-RESERVE-V1' AND json_extract(a.result_json,'$.response.reserved')=1 AND json_extract(a.result_json,'$.response.enrolled')=0 AND json_extract(a.result_json,'$.response.version')=0) AS reservationAudit,(SELECT COUNT(*) FROM a JOIN s ON s.bootstrap_admin_member_id=a.actor_member_id AND s.bootstrap_admin_member_id=a.target_id WHERE a.operation='developer.enroll' AND a.operation_id LIKE 'DEV-ENROLL-%' AND json_extract(a.result_json,'$.response.enrolled')=1 AND json_extract(a.result_json,'$.response.version')=1) AS enrollmentAudit,(SELECT COUNT(*) FROM withdrawal_history LIMIT 1) AS withdrawals";
 return {plan,batch:[plan.batches[2][0],{sql,params:[subject]},plan.batches[2][2]]};
}
const keys=['setupCount','memberCount','ledgerCount','auditCount','setupReady','ownerAdmin','openingVerified','auditVerified','developerCount','pending','enrolled','reservationAudit','enrollmentAudit','withdrawals'];
function verifyRegistrationBatch({plan},body){
 const a=body?.result;
 if(body?.success!==true||body.errors!=null&&(!Array.isArray(body.errors)||body.errors.length)||!Array.isArray(a)||a.length!==3||a.some(r=>r?.success!==true||!Array.isArray(r.results)||!Number.isSafeInteger(r.meta?.rows_read)||r.meta.rows_read<0||r.meta?.rows_written!==0))fail('SQL_RESULT');
 const reads=a.reduce((s,r)=>s+r.meta.rows_read,0);
 const catalog=rows=>rows.map(r=>[r.type,r.name,r.tbl_name,r.sql]);
 if(reads>2048||a[0].results.some(r=>Object.keys(r).length!==4)||!same(catalog(a[0].results),catalog(plan.after))||!same(a[2].results,[{count:0}]))fail('CATALOG');
 const r=a[1].results[0];
 if(a[1].results.length!==1||!r||Object.keys(r).length!==keys.length||keys.some(k=>!Number.isSafeInteger(r[k])||r[k]<0)||r.setupCount!==1||r.memberCount!==1||r.ledgerCount!==1||r.setupReady!==1||r.ownerAdmin!==1||r.openingVerified!==1||r.auditVerified!==1||r.withdrawals!==0)fail('REGISTRATION');
 const values=['developerCount','pending','enrolled','reservationAudit','enrollmentAudit','auditCount'].map(k=>r[k]);
 const state=same(values,[0,0,0,0,0,2])?'ready':same(values,[1,1,0,1,0,3])?'pending':same(values,[1,0,1,1,1,4])?'enrolled':null;
 if(!state)fail('DEVELOPER_STATE');
 return {state,registrationPreserved:true,rowsRead:reads,rowsWritten:0};
}
module.exports={registrationBatch,verifyRegistrationBatch};
