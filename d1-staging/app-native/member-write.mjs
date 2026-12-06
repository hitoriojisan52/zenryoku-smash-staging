import {autoMemberCards} from './my-smash-member-init.mjs';
import {pauseMySmashIfPoolInvalid} from './my-smash-store.mjs';
import {effectiveDutySqlForDb,sharedAuthorityReadySql,protectedRoleSqlForDb,developerSubjectSqlForDb} from './effective-role.mjs';
import {revokeAdminNotices} from './admin-notice-role.mjs';
/** Dedicated app-native membership lifecycle. Default-off until schema/activation approval.
 * All writes use the server-verified subject and the session-fenced D1 batch.
 * No LINE subject in receipts/history; no historical attendance/finance/match mutations. */
import {ScheduleWriteError,appNativeCurrentAdmin,appNativeHashRequest,appNativeLookupOperation} from './schedule-add.mjs';
const fail=(code,detail)=>{throw new ScheduleWriteError(code,detail);};
const subOk=s=>typeof s==='string'&&/^U[0-9a-f]{32}$/i.test(s);
const idOk=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{3,100}$/.test(s);
const opOk=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{12,80}$/.test(s);
const exact=(b,keys)=>{if(!b||Array.isArray(b)||Object.keys(b).length!==keys.length||keys.some(k=>!Object.hasOwn(b,k)))fail('invalid_input');};
const norm=s=>typeof s==='string'?s.normalize('NFKC').replace(/[\s\u00a0\u3000]+/g,''):'';
function nameFields(b,allowBlank=false){
 const name=norm(b.displayName),kana=norm(b.nameKana);
 if(!name||name.length>30||/[<>\u0000-\u001f\u007f]/.test(name))fail('invalid_input','MEMBER_NAME');
 if(typeof b.nameKana!=='string'||(!kana&&!allowBlank)||kana.length>60||(kana&&!/^[ァ-ヶー・]+$/.test(kana)))fail('invalid_input',allowBlank?'MEMBER_KANA_OPTIONAL':'MEMBER_KANA');
 return {name,kana};
}
const roleSql=db=>"CASE WHEN m.is_admin=1 THEN 'admin' WHEN "+effectiveDutySqlForDb(db)+" THEN 'duty' ELSE 'member' END";
const ready="EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2)";
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const guard=(db,s,...v)=>q(db,"SELECT CASE WHEN ("+s+") THEN 1 ELSE json_extract('MEMBER_GUARD_FAILED','$.ok') END AS authorized",...v);
const changed=db=>guard(db,'changes()=1');
const member=(db,subject)=>q(db,'SELECT * FROM members WHERE line_user_id=?',subject).first();
const stamp=now=>{if(!(now instanceof Date)||!Number.isFinite(now.getTime()))fail('unavailable');return now.toISOString();};
async function batch(db,list){
 let a;try{a=await db.batch(list);}catch{fail('result_unknown');}
 if(!Array.isArray(a)||a.length!==list.length||a.some(x=>x?.success!==true||Array.isArray(x.results)&&x.results.some(y=>Object.hasOwn(y,'authorized')&&y.authorized!==1)))fail('result_unknown');
}
const done=data=>({ok:true,data});
async function ownStatus(db,sub){
 if(!subOk(sub))fail('forbidden');
 const m=await member(db,sub);
 if(m){
  const h=await q(db,'SELECT state FROM withdrawal_history WHERE member_id=?',m.member_id).first();
  return h?'withdrawal_processing':m.active===1?'approved':'inactive';
 }
 const p=await q(db,"SELECT status FROM registration_requests WHERE line_user_id=? ORDER BY CASE WHEN status='pending' THEN 0 ELSE 1 END,requested_at_raw DESC,request_id DESC LIMIT 1",sub).first();
 if(!p)return 'not_requested';
 if(!['pending','rejected'].includes(p.status))fail('conflict');
 return p.status;
}
export async function readMemberStatus({db,verifiedLineSubject:sub,body}={}){
 exact(body,[]);return done({status:await ownStatus(db,sub)});
}
export async function applyMember({db,verifiedLineSubject:sub,body,auditHmacKey,now,onMemberCommitted}={}){
 exact(body,['displayName','nameKana']);
 const status=await ownStatus(db,sub);
 if(['approved','pending'].includes(status))return done({status});
 if(!['not_requested','rejected'].includes(status))fail('conflict');
 const {name,kana}=nameFields(body),at=stamp(now),id='REQ-'+crypto.randomUUID(),op=crypto.randomUUID();
 const hash=await appNativeHashRequest(auditHmacKey,['member.apply',sub,name,kana,id]);
 const record=JSON.stringify({requestHash:hash,response:{requestId:id,status:'pending'}});
 await batch(db,[
  guard(db,ready+" AND NOT EXISTS(SELECT 1 FROM members WHERE line_user_id=?) AND NOT EXISTS(SELECT 1 FROM registration_requests WHERE line_user_id=? AND status IN ('pending','approved'))",sub,sub),
  q(db,"INSERT INTO registration_requests(request_id,line_user_id,display_name,status,requested_at_raw,name_kana) VALUES(?,?,?,'pending',?,?)",id,sub,name,at,kana),changed(db),
  q(db,"INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'member.apply',NULL,?,?,?)",op,at,id,record),changed(db)]);
 if(typeof onMemberCommitted==='function')try{await onMemberCommitted({requestId:id,operationId:op,name,kana,at});}catch{}
 return done({status:'pending'});
}
const actions={
 decide:['requestId','approve','operationId'],
 edit:['memberId','displayName','expectedName','nameKana','expectedKana','operationId'],
 role:['memberId','role','expectedRole','operationId'],
 withdraw:['memberId','confirmMemberId','operationId']
};
function targetFor(action,b){return action==='decide'?b.requestId:b.memberId;}
function parseAudit(a,op,actor,target){
 if(!a||a.operation!==op||a.actor_member_id!==actor||a.target_id!==target)return null;
 let v;try{v=JSON.parse(a.result_json);}catch{return null;}
 if(!/^[a-f0-9]{64}$/.test(v?.requestHash||'')||v.response?.operationId===undefined||v.response?.action!==op||v.response?.targetId!==target)return null;
 return v;
}
export async function lookupMemberChange({db,verifiedLineSubject:sub,body}={}){
 exact(body,['action','targetId','operationId']);
 if(!Object.hasOwn(actions,body.action)||!idOk(body.targetId)||!opOk(body.operationId))fail('invalid_input');
 const actor=await appNativeCurrentAdmin(db,sub),op='member.manage.'+body.action;
 const a=parseAudit(await appNativeLookupOperation(db,body.operationId),op,actor,body.targetId);
 return done(a&&a.response.operationId===body.operationId?{status:'committed',result:a.response}:{status:'unknown'});
}
export const memberChange=action=>async({db,verifiedLineSubject:sub,body:b,auditHmacKey,now,developerEnabled=false,notificationEnabled=false,mySmashAutoInitEnabled=false,mySmashSamplesEnabled=false}={})=>{
 exact(b,actions[action]);
 const target=targetFor(action,b),opId=b.operationId,op='member.manage.'+action;
 if(!idOk(target)||!opOk(opId))fail('invalid_input');
 if(action==='decide'&&typeof b.approve!=='boolean'||action==='withdraw'&&b.confirmMemberId!==target||action==='role'&&(!['member','duty','admin'].includes(b.role)||!['member','duty','admin'].includes(b.expectedRole)||b.role===b.expectedRole))fail('invalid_input');
 const names=action==='edit'?nameFields(b,true):null;
 if(action==='edit'&&(typeof b.expectedName!=='string'||typeof b.expectedKana!=='string'||b.expectedName.length>30||b.expectedKana.length>60))fail('invalid_input');
 const actor=await appNativeCurrentAdmin(db,sub),at=stamp(now);
 const hash=await appNativeHashRequest(auditHmacKey,[op,actor,target,...actions[action].filter(k=>k!=='operationId').map(k=>b[k])]);
 const prior=await appNativeLookupOperation(db,opId);
 if(prior){const v=parseAudit(prior,op,actor,target);if(!v||v.requestHash!==hash||v.response.operationId!==opId)fail('conflict');return done(v.response);}
 const statements=[guard(db,ready+" AND EXISTS(SELECT 1 FROM members WHERE member_id=? AND line_user_id=? AND active=1 AND is_admin=1) AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?)",actor,sub,opId)];
 const add=(sql,...args)=>statements.push(q(db,sql,...args));
 const check=(sql,...args)=>statements.push(guard(db,sql,...args));
 const one=()=>statements.push(changed(db));
 const response={operationId:opId,action:op,targetId:target};
 if(action==='decide'){
  const p=await q(db,'SELECT * FROM registration_requests WHERE request_id=?',target).first();
  if(!p||p.status!=='pending'||!subOk(p.line_user_id))fail('conflict','MEMBER_REQUEST_STATE');
  nameFields({displayName:p.display_name,nameKana:p.name_kana});
  check("EXISTS(SELECT 1 FROM registration_requests WHERE request_id=? AND status='pending' AND line_user_id=? AND display_name=? AND name_kana=? AND member_id IS NULL AND decided_by_member_id IS NULL AND decided_at_raw IS NULL) AND NOT EXISTS(SELECT 1 FROM members WHERE line_user_id=?)",target,p.line_user_id,p.display_name,p.name_kana,p.line_user_id);
  const mid=b.approve?'M-'+crypto.randomUUID():null;
  if(mid){
   check('NOT EXISTS(SELECT 1 FROM withdrawal_history WHERE member_id=?)',mid);
   add('INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES(?,?,?,1,0,?)',mid,p.display_name,p.line_user_id,p.name_kana);one();
   if(mySmashAutoInitEnabled)statements.push(...await autoMemberCards(db,{memberId:mid,actor,at,auditHmacKey,samples:mySmashSamplesEnabled}));
  }
  add("UPDATE registration_requests SET status=?,decided_by_member_id=?,decided_at_raw=?,member_id=? WHERE request_id=? AND status='pending'",b.approve?'approved':'rejected',actor,at,mid,target);one();
  response.requestId=target;response.status=b.approve?'approved':'rejected';
 }else{
  const t=await q(db,'SELECT m.*,'+roleSql(db)+' AS role FROM members m WHERE member_id=?',target).first();
  if(!t||t.active!==1||!subOk(t.line_user_id))fail('not_found');
  check("EXISTS(SELECT 1 FROM members m WHERE m.member_id=? AND m.line_user_id=? AND m.active=1 AND "+roleSql(db)+"=?) AND NOT EXISTS(SELECT 1 FROM withdrawal_history WHERE member_id=?)",target,t.line_user_id,t.role,target);
  if(developerEnabled&&['role','withdraw'].includes(action)){
   if(db.sharedAuthorityEnabled===true){
    const p=await q(db,'SELECT '+sharedAuthorityReadySql+' AS ready,EXISTS(SELECT 1 FROM members m WHERE m.member_id=? AND '+protectedRoleSqlForDb(db)+') AS protected',target).first();
    if(p?.ready!==1||p.protected!==0)fail('forbidden','MEMBER_DEVELOPER_PROTECTED');
    check(sharedAuthorityReadySql+' AND NOT EXISTS(SELECT 1 FROM members m WHERE m.member_id=? AND '+protectedRoleSqlForDb(db)+')',target);
   }else{
    if(await q(db,'SELECT member_id FROM app_developer_accounts WHERE member_id=?',target).first())fail('forbidden','MEMBER_DEVELOPER_PROTECTED');
    check('NOT EXISTS(SELECT 1 FROM app_developer_accounts WHERE member_id=?)',target);
   }
  }
  if(action==='edit'){
   if(t.display_name!==b.expectedName||t.name_kana!==b.expectedKana)fail('conflict','VERSION_CHANGED');
   check('EXISTS(SELECT 1 FROM members WHERE member_id=? AND display_name=? AND name_kana=?)',target,b.expectedName,b.expectedKana);
   const linked=await q(db,'SELECT * FROM registration_requests WHERE member_id=?',target).all();
   if(linked?.success!==true||!Array.isArray(linked.results)||linked.results.length>1)fail('conflict');
   const p=linked.results[0];
   if(p&&(p.status!=='approved'||p.line_user_id!==t.line_user_id||p.display_name!==b.expectedName||p.name_kana!==b.expectedKana))fail('conflict');
   check('(SELECT COUNT(*) FROM registration_requests WHERE member_id=?)=?',target,p?1:0);
   if(p){
    add("UPDATE registration_requests SET display_name=?,name_kana=? WHERE request_id=? AND member_id=? AND status='approved' AND line_user_id=? AND display_name=? AND name_kana=?",names.name,names.kana,p.request_id,target,t.line_user_id,b.expectedName,b.expectedKana);one();
   }
   add('UPDATE members SET display_name=?,name_kana=? WHERE member_id=? AND display_name=? AND name_kana=?',names.name,names.kana,target,b.expectedName,b.expectedKana);one();
   // Audit response deliberately contains no applicant names or LINE IDs.
   response.memberId=target;response.registrationUpdated=!!p;
  }else if(action==='role'){
   if(target===actor)fail('forbidden','MEMBER_SELF_ROLE');
   if(t.role!==b.expectedRole)fail('conflict','VERSION_CHANGED');
   if(t.role==='admin'&&b.role!=='admin')check('EXISTS(SELECT 1 FROM members WHERE member_id<>? AND active=1 AND is_admin=1)',target);
   if(b.role==='member')add('UPDATE team_memberships SET active=0 WHERE member_id=? AND active=1',target);
   if(b.role==='duty'){
    add("INSERT INTO duty_teams(team_id,team_name,active) SELECT 'T-ROLE-DUTY','権限管理用・当番担当',1 WHERE NOT EXISTS(SELECT 1 FROM duty_teams WHERE team_id='T-ROLE-DUTY') AND NOT EXISTS(SELECT 1 FROM team_memberships tm JOIN duty_teams t ON t.team_id=tm.team_id WHERE tm.member_id=? AND tm.active=1 AND t.active=1)",target);
    add("INSERT INTO team_memberships(team_id,member_id,active) SELECT 'T-ROLE-DUTY',?,1 WHERE EXISTS(SELECT 1 FROM duty_teams WHERE team_id='T-ROLE-DUTY' AND active=1) AND NOT EXISTS(SELECT 1 FROM team_memberships tm JOIN duty_teams t ON t.team_id=tm.team_id WHERE tm.member_id=? AND tm.active=1 AND t.active=1) ON CONFLICT(team_id,member_id) DO UPDATE SET active=1",target,target);
   }
   // A formal appointment clears an existing temporary override and advances
   // its version. Never create a temporary-role record for an ordinary member.
   if(db.sharedAuthorityEnabled===true){
    check(sharedAuthorityReadySql+' AND NOT EXISTS(SELECT 1 FROM members m WHERE m.member_id=? AND '+protectedRoleSqlForDb(db)+')',target);
    add('UPDATE app_shared_role_state SET formal_admin=?,duty_override=NULL,role_version=role_version+1 WHERE member_id=? AND elevated=0',b.role==='admin'?1:0,target);
   }
   add('UPDATE members SET is_admin=? WHERE member_id=? AND active=1',b.role==='admin'?1:0,target);one();
   check('EXISTS(SELECT 1 FROM members m WHERE m.member_id=? AND m.active=1 AND '+roleSql(db)+'=?)',target,b.role);
   if(mySmashAutoInitEnabled){if(b.role==='admin')statements.push(...await autoMemberCards(db,{memberId:target,actor,at,auditHmacKey,admin:true,samples:mySmashSamplesEnabled}));statements.push(pauseMySmashIfPoolInvalid(db));}
   if(notificationEnabled&&t.is_admin===1&&b.role!=='admin')statements.push(...revokeAdminNotices(db,{actor,memberId:target,at,roleOperationId:opId,requestHash:hash}));
   response.memberId=target;response.role=b.role;
  }else{
   if(target===actor||t.is_admin!==0)fail('forbidden','MEMBER_WITHDRAW_PROTECTED');
   check('EXISTS(SELECT 1 FROM members WHERE member_id=? AND active=1 AND is_admin=0 AND display_name=?)',target,t.display_name);
   add("INSERT INTO withdrawal_history(member_id,display_name,withdrawn_at_raw,withdrawn_by_member_id,state,operation_id) VALUES(?,?,?,?,'processing',?)",target,t.display_name,at,actor,opId);one();
   add('UPDATE members SET active=0 WHERE member_id=? AND active=1 AND is_admin=0',target);one();
   if(mySmashAutoInitEnabled)statements.push(pauseMySmashIfPoolInvalid(db));
   add('DELETE FROM team_memberships WHERE member_id=?',target);
   add('DELETE FROM registration_requests WHERE line_user_id=?',t.line_user_id);
   add('UPDATE guest_links SET revoked_at_raw=? WHERE issued_by_member_id=? AND revoked_at_raw IS NULL',at,target);
   // Binding is to memberId, not subject: revoke all previously issued sessions
   // for this member, without storing or decrypting other subjects.
   add("UPDATE app_auth_sessions SET revoked_at=? WHERE member_binding=? AND revoked_at IS NULL",Math.floor(now.getTime()/1000),target);
   add("UPDATE app_liff_sessions SET revoked_at=? WHERE member_binding=? AND revoked_at IS NULL",Math.floor(now.getTime()/1000),target);
   check("NOT EXISTS(SELECT 1 FROM team_memberships WHERE member_id=?) AND NOT EXISTS(SELECT 1 FROM registration_requests WHERE line_user_id=?) AND NOT EXISTS(SELECT 1 FROM guest_links WHERE issued_by_member_id=? AND revoked_at_raw IS NULL)",target,t.line_user_id,target);
   add("UPDATE withdrawal_history SET state='completed' WHERE operation_id=? AND state='processing'",opId);one();
   add('DELETE FROM members WHERE member_id=? AND active=0 AND is_admin=0',target);one();
   response.memberId=target;response.state='completed';
  }
 }
 const record=JSON.stringify({requestHash:hash,response});
 add('INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)',opId,op,actor,at,target,record);one();
 await batch(db,statements);
 return done(response);
};

/* Explicit single-member registration by the currently elevated developer.
 * No application/approval record, LINE send, external lookup or bulk import. */
const manualOperation='member.manage.manual_register';
function manualReceipt(a,actor,operationId){
 if(!a||a.operation!==manualOperation||a.actor_member_id!==actor)return null;
 let v;try{v=JSON.parse(a.result_json);}catch{return null;}
 const x=v?.response;
 return /^[a-f0-9]{64}$/.test(v?.requestHash||'')&&x?.operationId===operationId&&x.action===manualOperation&&x.memberId===a.target_id&&idOk(x.memberId)&&x.status==='approved'&&x.role==='member'?v:null;
}
export async function manualRegisterMember({db,session:s,body:b,auditHmacKey,now,mySmashAutoInitEnabled=false,mySmashSamplesEnabled=false}={}){
 exact(b,['operationId','lineUserId','displayName','nameKana','identityConfirmed']);
 if(!opOk(b.operationId))fail('invalid_input');
 if(typeof b.lineUserId!=='string'||!/^U[0-9a-f]{32}$/.test(b.lineUserId))fail('invalid_input','MANUAL_LINE_ID');
 if(b.identityConfirmed!==true)fail('invalid_input','MANUAL_IDENTITY');
 if(s?.source!=='liff'||!s.memberBinding)fail('forbidden');
 const actor=s.memberBinding,sub=b.lineUserId,{name,kana}=nameFields(b,true),at=stamp(now),op=b.operationId;
 const hash=await appNativeHashRequest(auditHmacKey,[manualOperation,actor,sub,name,kana]);
 const prior=await appNativeLookupOperation(db,op);
 if(prior){const v=manualReceipt(prior,actor,op);if(!v||v.requestHash!==hash)fail('conflict','OPERATION_MISMATCH');return done(v.response);}
 // A prior request is not silently converted, nor an existing member overwritten.
 if(await member(db,sub))fail('conflict','MANUAL_MEMBER_EXISTS');
 if(await q(db,'SELECT request_id FROM registration_requests WHERE line_user_id=? LIMIT 1',sub).first())fail('conflict','MANUAL_REQUEST_EXISTS');
 const mid='M-'+crypto.randomUUID(),response={operationId:op,action:manualOperation,memberId:mid,status:'approved',role:'member'};
 await batch(db,[
  guard(db,ready+" AND "+developerSubjectSqlForDb(db,"EXISTS(SELECT 1 FROM members m JOIN app_developer_accounts d ON d.member_id=m.member_id WHERE m.member_id=? AND m.line_user_id=? AND m.active=1 AND m.is_admin=1 AND d.elevated=1)")+" AND NOT EXISTS(SELECT 1 FROM members WHERE line_user_id=?) AND NOT EXISTS(SELECT 1 FROM registration_requests WHERE line_user_id=?) AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?)",actor,s.sub,sub,sub,op),
  q(db,'INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES(?,?,?,1,0,?)',mid,name,sub,kana),changed(db),
  ...(mySmashAutoInitEnabled?await autoMemberCards(db,{memberId:mid,actor,at,auditHmacKey,samples:mySmashSamplesEnabled}):[]),
  q(db,'INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)',op,manualOperation,actor,at,mid,JSON.stringify({requestHash:hash,response})),changed(db)
 ]);
 return done(response);
}
export async function lookupManualRegistration({db,session:s,body:b}={}){
 exact(b,['operationId']);if(!opOk(b.operationId))fail('invalid_input');
 if(s?.source!=='liff'||!s.memberBinding)fail('forbidden');
 const v=manualReceipt(await appNativeLookupOperation(db,b.operationId),s.memberBinding,b.operationId);
 return done(v?{status:'committed',result:v.response}:{status:'unknown'});
}
