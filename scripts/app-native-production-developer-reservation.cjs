'use strict';
// Fixed, one-shot initial-developer *reservation*, never a role elevation.
// The normal V9 LIFF exchange remains the only source of identity evidence.
// Do not print session rows, subjects, audit values, secrets, SQL or upstream errors.
const {createHash,createHmac,createDecipheriv}=require('node:crypto');
const {initialDeveloperPlan,spec}=require('./app-native-production-target.cjs');
const fail=c=>{throw Error('PROD_DEV_RESERVE_'+c)},need=(v,c)=>{if(!v)fail(c)};
const hex=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const subjectOk=s=>typeof s==='string'&&/^U[0-9a-f]{32}$/.test(s);
const memberOk=s=>typeof s==='string'&&/^M-[a-f0-9-]{36}$/i.test(s);
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const q=(sql,...params)=>({sql,params});
const reserveOp='DEV-INITIAL-RESERVE-V1';
const proofJoin=" FROM app_liff_sessions s JOIN app_liff_challenges h ON h.challenge_hash=s.challenge_hash AND h.browser_hash=s.browser_hash JOIN app_auth_browsers b ON b.browser_hash=s.browser_hash JOIN members m ON m.member_id=s.member_binding JOIN app_setup_state z ON z.bootstrap_admin_member_id=m.member_id WHERE z.singleton_key='app' AND z.state='ready' AND z.generation=2 AND m.line_user_id=? AND m.active=1 AND m.is_admin=1 AND (SELECT COUNT(*) FROM members WHERE active=1 AND is_admin=1)=1 AND NOT EXISTS(SELECT 1 FROM withdrawal_history w WHERE w.member_id=m.member_id) AND s.revoked_at IS NULL AND b.revoked_at IS NULL AND s.expires_at>unixepoch('now') AND b.expires_at>unixepoch('now') AND h.completed_at BETWEEN unixepoch('now')-300 AND unixepoch('now')";
const proofSql='SELECT m.member_id,s.session_hash,s.browser_hash,s.subject_ciphertext,h.completed_at'+proofJoin+' ORDER BY h.completed_at DESC LIMIT 2';
const guard=(condition,...params)=>q("SELECT CASE WHEN ("+condition+") THEN 1 ELSE json_extract('DEVELOPER_RESERVATION_DENIED','$.ok') END AS authorized",...params);
const derive=(seed,domain)=>createHmac('sha256',seed).update('zs-app-production-'+domain+'-v1').digest('hex');
function proofRead(subject){
 need(subjectOk(subject),'IDENTITY');
 return q(proofSql,subject);
}
function reservationBatch({subject,seed,proof,now}){
 need(subjectOk(subject)&&typeof seed==='string'&&/^[A-Za-z0-9_-]{43,128}$/.test(seed)&&Number.isSafeInteger(now)&&now>300,'CONFIG');
 need(proof&&memberOk(proof.member_id)&&hex(proof.session_hash)&&hex(proof.browser_hash)&&Number.isSafeInteger(proof.completed_at)&&proof.completed_at>=now-300&&proof.completed_at<=now,'FRESH_LIFF');
 let plain;
 try{
  const [iv,ct,...extra]=String(proof.subject_ciphertext||'').split('.');
  need(extra.length===0&&/^[A-Za-z0-9_-]{16}$/.test(iv)&&/^[A-Za-z0-9_-]{40,160}$/.test(ct),'CIPHERTEXT');
  const raw=Buffer.from(ct,'base64url'),nonce=Buffer.from(iv,'base64url');
  need(nonce.length===12&&raw.length===49&&nonce.toString('base64url')===iv&&raw.toString('base64url')===ct,'CIPHERTEXT');
  const decipher=createDecipheriv('aes-256-gcm',Buffer.from(derive(seed,'auth-encryption'),'hex'),nonce);
  decipher.setAAD(Buffer.from('session:'+proof.session_hash+':'+proof.browser_hash));
  decipher.setAuthTag(raw.subarray(raw.length-16));
  plain=Buffer.concat([decipher.update(raw.subarray(0,-16)),decipher.final()]).toString('utf8');
 }catch{fail('LIFF_IDENTITY')}
 need(plain===subject,'LIFF_IDENTITY');
 const memberId=proof.member_id,ownerHash=createHash('sha256').update(subject).digest('hex');
 const existing=initialDeveloperPlan({subject,ownerHash,memberId,sessionHash:proof.session_hash,browserHash:proof.browser_hash,now});
 const at=new Date(now*1000).toISOString();
 // Byte-compatible with appNativeHashRequest in schedule-add.mjs.
 const requestHash=createHmac('sha256',derive(seed,'audit')).update(JSON.stringify(['developer.enroll','initial-reserve',memberId])).digest('hex');
 const result=JSON.stringify({requestHash,response:{reserved:true,enrolled:false,version:0}});
 const target="EXISTS(SELECT 1 FROM zs_app_business_production_guard WHERE marker=? AND auth_only=1) AND NOT EXISTS(SELECT 1 FROM sqlite_master WHERE name IN ('zs_app_native_integration_guard','zs_app_business_stage_guard'))";
 const pending="(SELECT COUNT(*) FROM app_developer_accounts)=1 AND EXISTS(SELECT 1 FROM app_developer_accounts WHERE member_id=? AND phrase_hash IS NULL AND elevated=0 AND role_version=0) AND EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=? AND operation='developer.enroll' AND actor_member_id=? AND target_id=? AND timestamp_raw=? AND result_json=?)";
 const postParams=[memberId,reserveOp,memberId,memberId,at,result];
 const before=guard(target+" AND unixepoch('now') BETWEEN ? AND ? AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?) AND EXISTS(SELECT 1"+proofJoin+" AND m.member_id=? AND s.session_hash=? AND s.browser_hash=? AND s.subject_ciphertext=? AND h.completed_at=?)",spec.marker,now-5,now+30,reserveOp,subject,memberId,proof.session_hash,proof.browser_hash,proof.subject_ciphertext,proof.completed_at);
 const batch=[before,...existing,q("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'developer.enroll',?,?,?,?)",reserveOp,memberId,at,memberId,result),guard('changes()=1'),guard(pending,...postParams)];
 return {batch,readback:q('SELECT CASE WHEN ('+pending+') THEN 1 ELSE 0 END AS authorized',...postParams)};
}
function verifyDelta(before,after){
 need(before instanceof Map&&after instanceof Map&&before.size===61&&after.size===61,'SNAPSHOT');
 for(const [name,rows] of before){
  const next=after.get(name);need(Array.isArray(rows)&&Array.isArray(next),'SNAPSHOT');
  if(name==='app_developer_accounts'){need(rows.length===0&&next.length===1,'RESERVATION_DELTA');continue}
  if(name==='operation_audit'){
   need(next.length===rows.length+1,'AUDIT_DELTA');
   const bag=next.map(v=>JSON.stringify(v));
   for(const row of rows){const i=bag.indexOf(JSON.stringify(row));need(i>=0,'AUDIT_DELTA');bag.splice(i,1)}
   need(bag.length===1,'AUDIT_DELTA');continue;
  }
  need(eq(rows,next),'UNRELATED_DATA_CHANGED');
 }
 return true;
}
module.exports={proofRead,reservationBatch,verifyDelta};
