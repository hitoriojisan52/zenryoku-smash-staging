/** Single explicitly approved validation group. No discovery, raw event storage,
 * group chat transcript, public identifiers, or manual notification send.
 * A signed fresh group message from the elevated administrator is required.
 * Persist the binding with the ordinary versioned setting receipt atomically.
 */
import {appNativeHashRequest} from './schedule-add.mjs';
export const APPROVED_GROUP_NAME='全力☆スマッシュ運用管理ツール管理者';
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
const hashValues=(actor,operationId,groupId,version)=>['notification.group.register',actor,operationId,groupId,APPROVED_GROUP_NAME,version];
export async function registeredGroup(db,env){
 if(!approvedGroupScope(env))return null;
 const result=await db.prepare(bindingRows+' LIMIT 2').all();
 if(result?.success!==true||!Array.isArray(result.results)||result.results.length>1)throw Error('group_unavailable');
 if(!result.results.length)return null;
 const row=result.results[0],v=JSON.parse(row.result_json),g=v.groupBinding,r=v.response;
 if(!gid(g?.groupId)||g.name!==APPROVED_GROUP_NAME||r?.operationId!==row.operation_id||r.kind!=='group'||r.memberId!==null||r.enabled!==true||!Number.isSafeInteger(r.version)||r.version<1||v.requestHash!==await appNativeHashRequest(env.APP_NATIVE_AUDIT_HMAC_KEY,hashValues(row.actor_member_id,row.operation_id,g.groupId,r.version)))throw Error('group_unavailable');
 return g.groupId;
}
// The caller verifies LINE webhook HMAC and destination before invoking this.
export async function registerApprovedGroupEvent(env,event,now,{getToken,fetchImpl}){
 if(!approvedGroupScope(env)||event?.type!=='message'||event.mode!=='active'||event.source?.type!=='group'||!gid(event.source.groupId)||!subject(event.source.userId)||event.message?.type!=='text'||event.message.text!==GROUP_REGISTER_COMMAND||event.deliveryContext?.isRedelivery!==false||!Number.isSafeInteger(event.timestamp)||Math.abs(now.getTime()-event.timestamp)>120000)return false;
 const db=env.APP_NATIVE_BFF_DB,groupId=event.source.groupId,sub=event.source.userId;
 if(await registeredGroup(db,env))return false; // no automatic replacement/re-enable
 const member=await q(db,"SELECT m.member_id FROM members m JOIN app_developer_accounts d USING(member_id) WHERE m.line_user_id=? AND m.active=1 AND m.is_admin=1 AND d.elevated=1 AND d.phrase_hash IS NOT NULL",sub).first();
 if(!member?.member_id)return false;
 const token=await getToken();
 const get=async suffix=>{const res=await fetchImpl('https://api.line.me/v2/bot/group/'+groupId+'/'+suffix,{method:'GET',redirect:'manual',cache:'no-store',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(8000)});if(res.redirected||res.status!==200)throw Error('group_unavailable');return res.json();};
 const summary=await get('summary');
 if(summary?.groupId!==groupId||summary.groupName!==APPROVED_GROUP_NAME)return false;
 const count=await get('members/count');if(!Number.isSafeInteger(count?.count)||count.count<1)return false;
 const current=await db.prepare("SELECT group_enabled,version FROM app_notification_settings WHERE singleton_key='notifications'").first();
 if(current?.group_enabled!==0||!Number.isSafeInteger(current.version)||current.version<0)return false;
 const operationId=crypto.randomUUID(),version=current.version+1,actor=member.member_id,requestHash=await appNativeHashRequest(env.APP_NATIVE_AUDIT_HMAC_KEY,hashValues(actor,operationId,groupId,version));
 const receipt={requestHash,response:{operationId,kind:'group',memberId:null,enabled:true,version},groupBinding:{groupId,name:APPROVED_GROUP_NAME}};
 try{
  const result=await db.batch([
   guard(db,setup+' AND '+admin,actor,sub),
   guard(db,"NOT EXISTS("+bindingRows+") AND EXISTS(SELECT 1 FROM app_notification_settings WHERE singleton_key='notifications' AND group_enabled=0 AND version=?)",current.version),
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
