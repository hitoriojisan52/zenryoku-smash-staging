/** Single explicitly approved validation group. No discovery, raw event storage,
 * group chat transcript, public identifiers, or manual notification send.
 * A signed fresh group message from the elevated administrator is required.
 * Persist the binding with the ordinary versioned setting receipt atomically.
 */
import {appNativeHashRequest,ScheduleWriteError} from './schedule-add.mjs';
import {developerSubjectSqlForDb,sharedDeveloperSql} from './effective-role.mjs';
const fail=(code,detail)=>{throw new ScheduleWriteError(code,detail);};
const validName=x=>typeof x==='string'&&x.length>=1&&x.length<=100&&x===x.trim()&&!/[\u0000-\u001f\u007f\u2028\u2029]/.test(x);
const validOp=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{12,80}$/.test(x);
export const GROUP_REGISTER_COMMAND='受付開始通知登録';
const gid=x=>typeof x==='string'&&/^C[0-9a-f]{32}$/i.test(x);
const subject=x=>typeof x==='string'&&/^U[0-9a-f]{32}$/i.test(x);
const setup="EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2)";
const admin="EXISTS(SELECT 1 FROM members m JOIN app_developer_accounts d USING(member_id) WHERE m.member_id=? AND m.line_user_id=? AND m.active=1 AND m.is_admin=1 AND d.elevated=1 AND d.phrase_hash IS NOT NULL)";
const bindingRows="SELECT operation_id,actor_member_id,result_json FROM operation_audit WHERE operation='notification.setting' AND target_id='notifications' AND json_type(result_json,'$.groupBinding') IS NOT NULL";
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);
const guard=(db,sql,...args)=>q(db,"SELECT CASE WHEN "+sql+" THEN 1 ELSE json_extract('GROUP_REGISTRATION_GUARD','$.ok') END AS authorized",...args);
export function approvedGroupScope(env){
 return env.APP_NATIVE_NOTIFICATION_ENABLED==='true'&&env.APP_NATIVE_NOTIFICATION_FOLLOW_SEND_ENABLED==='true'&&env.APP_NATIVE_NOTIFICATION_SEND_ENABLED===undefined&&env.APP_NATIVE_NOTIFICATION_VALIDATION_DAY===undefined&&env.APP_NATIVE_NOTIFICATION_GROUP_ID===undefined&&env.ZS_APP_STAGE_MEMBER_ENABLED==='true'&&env.ZS_APP_STAGE_CRON_ENABLED==='true'&&env.ZS_APP_STAGE_SETUP_ONLY==='true'&&(env.ZS_APP_STAGE_AUTH_ONLY==='true'&&env.APP_NATIVE_BUSINESS_ENABLED==='false'||env.ZS_APP_STAGE_AUTOMATED_PROVISION==='true'&&env.ZS_APP_STAGE_SCHEDULE_UI==='true'&&env.APP_NATIVE_BUSINESS_ENABLED==='true')&&env.LINE_LOGIN_CHANNEL_ID==='2012771887'&&env.APP_NATIVE_MESSAGING_CHANNEL_ID==='2012782629'&&env.APP_NATIVE_LIFF_ID==='2012771887-50YzlwL5'&&typeof env.APP_NATIVE_AUDIT_HMAC_KEY==='string'&&env.APP_NATIVE_AUDIT_HMAC_KEY.length>=32;
}
const configRows="SELECT operation_id,actor_member_id,result_json FROM operation_audit WHERE operation='notification.setting' AND target_id='notifications' AND json_type(result_json,'$.groupConfig') IS NOT NULL";
const configHash=(actor,op,name,version)=>['notification.group.name',actor,op,name,version];
const hashValues=(actor,op,groupId,name,configVersion,version)=>['notification.group.register',actor,op,groupId,name,configVersion,version];
async function readConfig(db,env){
 const row=await q(db,configRows+' ORDER BY rowid DESC LIMIT 1').first();
 if(!row)return null;
 const v=JSON.parse(row.result_json),r=v.response,name=v.groupConfig?.name;
 if(!validName(name)||r?.operationId!==row.operation_id||r.kind!=='group'||r.enabled!==false||r.memberId!==null||!Number.isSafeInteger(r.version)||r.version<1||v.requestHash!==await appNativeHashRequest(env.APP_NATIVE_AUDIT_HMAC_KEY,configHash(row.actor_member_id,row.operation_id,name,r.version)))fail('unavailable');
 return {name,version:r.version,operationId:row.operation_id};
}
async function bindingFor(db,env,c){
 if(!c)return null;
 const result=await q(db,bindingRows+" AND json_extract(result_json,'$.groupBinding.configVersion')=? LIMIT 2",c.version).all();
 if(result?.success!==true||!Array.isArray(result.results)||result.results.length>1)fail('unavailable');
 if(!result.results.length)return null;
 const row=result.results[0],v=JSON.parse(row.result_json),g=v.groupBinding,r=v.response;
 if(!gid(g?.groupId)||g.name!==c.name||g.configVersion!==c.version||r?.operationId!==row.operation_id||r.kind!=='group'||r.memberId!==null||r.enabled!==true||!Number.isSafeInteger(r.version)||r.version<=c.version||v.requestHash!==await appNativeHashRequest(env.APP_NATIVE_AUDIT_HMAC_KEY,hashValues(row.actor_member_id,row.operation_id,g.groupId,c.name,c.version,r.version)))fail('unavailable');
 return g.groupId;
}
export async function registeredGroup(db,env){
 if(!approvedGroupScope(env))return null;
 return bindingFor(db,env,await readConfig(db,env));
}
export async function registeredGroupName(db,env){return approvedGroupScope(env)?(await readConfig(db,env))?.name??null:null;}
export async function readGroupConfig(db,env){
 if(!approvedGroupScope(env))fail('not_found');
 const state=()=>q(db,"SELECT group_enabled,version FROM app_notification_settings WHERE singleton_key='notifications'").first();
 const before=await state(),c=await readConfig(db,env),bound=!!await bindingFor(db,env,c),current=await state();
 if(before?.version!==current?.version||before?.group_enabled!==current?.group_enabled)fail('unavailable');
 if(![0,1].includes(current?.group_enabled)||!Number.isSafeInteger(current.version)||current.version<0||c&&c.version>current.version||current.group_enabled===1&&!bound)fail('unavailable');
 return {name:c?.name??'',version:current.version,registered:bound,enabled:current.group_enabled===1};
}
export async function changeGroupConfig({db,env,subject:sub,actor,body:b,now}){
 if(!approvedGroupScope(env))fail('not_found');
 if(!b||Object.keys(b).length!==3||!validOp(b.operationId)||!Number.isSafeInteger(b.expectedVersion)||b.expectedVersion<0)fail('invalid_input');
 if(!validName(b.name))fail('invalid_input','NOTICE_GROUP_NAME');
 const currentAuthority=developerSubjectSqlForDb(db,admin);
 if(db.sharedAuthorityEnabled===true&&(await q(db,'SELECT '+currentAuthority+' AS authorized',actor,sub).first())?.authorized!==1)fail('forbidden');
 const version=b.expectedVersion+1,requestHash=await appNativeHashRequest(env.APP_NATIVE_AUDIT_HMAC_KEY,configHash(actor,b.operationId,b.name,version));
 const prior=await q(db,"SELECT operation,actor_member_id,target_id,result_json FROM operation_audit WHERE operation_id=?",b.operationId).first();
 if(prior){const v=JSON.parse(prior.result_json);if(prior.operation!=='notification.setting'||prior.actor_member_id!==actor||prior.target_id!=='notifications'||v.requestHash!==requestHash||v.groupConfig?.name!==b.name)fail('conflict');return readGroupConfig(db,env);}
 const current=await readGroupConfig(db,env);
 if(current.version!==b.expectedVersion)fail('conflict','VERSION_CHANGED');
 if(current.name===b.name)return current;
 const receipt={requestHash,response:{operationId:b.operationId,kind:'group',memberId:null,enabled:false,version},groupConfig:{name:b.name}};
 try{
 const result=await db.batch([guard(db,setup+' AND '+developerSubjectSqlForDb(db,admin),actor,sub),guard(db,"NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?) AND EXISTS(SELECT 1 FROM app_notification_settings WHERE singleton_key='notifications' AND version=?)",b.operationId,b.expectedVersion),q(db,"UPDATE app_notification_settings SET group_enabled=0,version=version+1 WHERE singleton_key='notifications' AND version=?",b.expectedVersion),guard(db,'changes()=1'),q(db,"INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'notification.setting',?,?,'notifications',?)",b.operationId,actor,now.toISOString(),JSON.stringify(receipt))]);
 if(!Array.isArray(result)||result.length!==5||result.some(x=>x?.success!==true))fail('result_unknown');
 }catch{const saved=await q(db,"SELECT result_json FROM operation_audit WHERE operation_id=? AND actor_member_id=? AND operation='notification.setting'",b.operationId,actor).first();if(!saved||saved.result_json!==JSON.stringify(receipt))fail('result_unknown');}
 return readGroupConfig(db,env);
}
// The caller verifies LINE webhook HMAC and destination before invoking this.
export async function registerApprovedGroupEvent(env,event,now,{getToken,fetchImpl}){
 if(!approvedGroupScope(env)||event?.type!=='message'||event.mode!=='active'||event.source?.type!=='group'||!gid(event.source.groupId)||!subject(event.source.userId)||event.message?.type!=='text'||event.message.text!==GROUP_REGISTER_COMMAND||event.deliveryContext?.isRedelivery!==false||!Number.isSafeInteger(event.timestamp)||Math.abs(now.getTime()-event.timestamp)>120000)return false;
 const db=env.APP_NATIVE_BFF_DB,groupId=event.source.groupId,sub=event.source.userId;
 const config=await readConfig(db,env);if(!config||await bindingFor(db,env,config))return false; // no automatic replacement/re-enable
 const member=await q(db,db.sharedAuthorityEnabled===true?"SELECT m.member_id FROM members m WHERE m.line_user_id=? AND "+sharedDeveloperSql(db):"SELECT m.member_id FROM members m JOIN app_developer_accounts d USING(member_id) WHERE m.line_user_id=? AND m.active=1 AND m.is_admin=1 AND d.elevated=1 AND d.phrase_hash IS NOT NULL",sub).first();
 if(!member?.member_id)return false;
 const token=await getToken();
 const get=async suffix=>{const res=await fetchImpl('https://api.line.me/v2/bot/group/'+groupId+'/'+suffix,{method:'GET',redirect:'manual',cache:'no-store',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(8000)});if(res.redirected||res.status!==200)throw Error('group_unavailable');return res.json();};
 const summary=await get('summary');
 if(summary?.groupId!==groupId||summary.groupName!==config.name)return false;
 const count=await get('members/count');if(!Number.isSafeInteger(count?.count)||count.count<1)return false;
 const current=await q(db,"SELECT group_enabled,version FROM app_notification_settings WHERE singleton_key='notifications'").first();
 if(current?.group_enabled!==0||!Number.isSafeInteger(current.version)||current.version<0)return false;
 const operationId=crypto.randomUUID(),version=current.version+1,actor=member.member_id,requestHash=await appNativeHashRequest(env.APP_NATIVE_AUDIT_HMAC_KEY,hashValues(actor,operationId,groupId,config.name,config.version,version));
 const receipt={requestHash,response:{operationId,kind:'group',memberId:null,enabled:true,version},groupBinding:{groupId,name:config.name,configVersion:config.version}};
 try{
  const result=await db.batch([
   guard(db,setup+' AND '+developerSubjectSqlForDb(db,admin),actor,sub),
   guard(db,"NOT EXISTS("+bindingRows+" AND json_extract(result_json,'$.groupBinding.configVersion')=?) AND ("+configRows.replace('SELECT operation_id,actor_member_id,result_json','SELECT operation_id')+" ORDER BY rowid DESC LIMIT 1)=? AND EXISTS(SELECT 1 FROM app_notification_settings WHERE singleton_key='notifications' AND group_enabled=0 AND version=?)",config.version,config.operationId,current.version),
   q(db,"UPDATE app_notification_settings SET group_enabled=1,version=version+1 WHERE singleton_key='notifications' AND group_enabled=0 AND version=?",current.version),
   guard(db,'changes()=1'),
   q(db,"INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'notification.setting',?,?,'notifications',?)",operationId,actor,now.toISOString(),JSON.stringify(receipt))
  ]);
  if(!Array.isArray(result)||result.length!==5||result.some(x=>x?.success!==true))throw Error('group_unavailable');
 }catch{ // unknown commit: read only, no automatic retry
  if(await registeredGroup(db,env)!==groupId)return false;
 }
 return true;
}
