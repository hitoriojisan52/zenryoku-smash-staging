/** Dedicated native notification candidate. No legacy API, HTTP send or public group discovery. */
import {appNativeNowJst,appNativeCurrentAdmin,appNativeHashRequest,appNativeLookupOperation,ScheduleWriteError} from './schedule-add.mjs';
import {messagingReady,issueMessagingToken,readMessageQuota} from './line-messaging.mjs';
import {registeredGroup,registeredGroupName} from './notification-group-binding.mjs';
import {PRODUCTION_NORMAL_RUNTIME,runtimeProductionNotificationIdentityMatches,runtimeProductionFollowScope} from './runtime-identity.mjs';
const fail=(code,detail)=>{throw new ScheduleWriteError(code,detail);};
const q=(db,s,...args)=>db.prepare(s).bind(...args);
const guard=(db,s,...args)=>q(db,"SELECT CASE WHEN "+s+" THEN 1 ELSE json_extract('NOTIFICATION_GUARD','$.ok') END AS authorized",...args);
const rows=r=>{if(r?.success!==true||!Array.isArray(r.results))fail('unavailable');return r.results;};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{3,100}$/.test(x);
const sub=x=>typeof x==='string'&&/^U[0-9a-f]{32}$/i.test(x);
const gid=x=>typeof x==='string'&&/^C[0-9a-f]{32}$/i.test(x);
const count=x=>Number.isSafeInteger(x)&&x>=0;
const clean=(x,max)=>typeof x==='string'&&x.length>0&&x.length<=max&&!/[\u0000-\u001f\u007f]/.test(x);
const ready="EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2)";
const adminGuard=(db,actor,subject)=>guard(db,ready+" AND EXISTS(SELECT 1 FROM members WHERE member_id=? AND line_user_id=? AND active=1 AND is_admin=1)",actor,subject);
export const notificationEnabled=env=>env.APP_NATIVE_NOTIFICATION_ENABLED==='true';
export const notificationSendEnabled=env=>!PRODUCTION_NORMAL_RUNTIME&&notificationEnabled(env)&&env.APP_NATIVE_NOTIFICATION_FOLLOW_SEND_ENABLED===undefined&&env.APP_NATIVE_NOTIFICATION_SEND_ENABLED==='true'&&messagingReady(env);
const VALIDATION_DAY='2026-11-28',VALIDATION_DATE='2026-12-01',VALIDATION_PRACTICE='PR-SYN-notify-20261128-v1',VALIDATION_OP='SYN-NOTIFY-20261128-V1';
const validationMode=env=>env.APP_NATIVE_NOTIFICATION_VALIDATION_DAY!==undefined;
// Independent private follow-up on the dedicated validation environment only.
// The existing dated fixture and general/group send flag cannot be combined.
// No deployment binding or Cron activation is authorized by this source change.
const privateFollowOnly=env=>env.APP_NATIVE_NOTIFICATION_FOLLOW_SEND_ENABLED==='true'&&env.APP_NATIVE_NOTIFICATION_SEND_ENABLED===undefined&&!validationMode(env)&&env.APP_NATIVE_NOTIFICATION_GROUP_ID===undefined&&env.ZS_APP_STAGE_MEMBER_ENABLED==='true'&&env.ZS_APP_STAGE_CRON_ENABLED==='true'&&env.ZS_APP_STAGE_SETUP_ONLY==='true'&&(env.ZS_APP_STAGE_AUTH_ONLY==='true'&&env.APP_NATIVE_BUSINESS_ENABLED==='false'||env.ZS_APP_STAGE_AUTOMATED_PROVISION==='true'&&env.ZS_APP_STAGE_SCHEDULE_UI==='true'&&env.APP_NATIVE_BUSINESS_ENABLED==='true')&&env.LINE_LOGIN_CHANNEL_ID==='2012771887'&&env.APP_NATIVE_MESSAGING_CHANNEL_ID==='2012782629'&&env.APP_NATIVE_LIFF_ID==='2012771887-50YzlwL5';
export const notificationFollowSendEnabled=env=>PRODUCTION_NORMAL_RUNTIME?runtimeProductionFollowScope(env)&&messagingReady(env):notificationSendEnabled(env)||notificationEnabled(env)&&messagingReady(env)&&privateFollowOnly(env);
// Dedicated approved stage only; no scheduled or group send is enabled by this binding.
export const applicationNotificationSendEnabled=env=>PRODUCTION_NORMAL_RUNTIME?runtimeProductionNotificationIdentityMatches(env)&&env.APP_NATIVE_NOTIFICATION_APPLICATION_SEND_ENABLED==='true'&&messagingReady(env):!validationMode(env)&&notificationEnabled(env)&&messagingReady(env)&&(notificationSendEnabled(env)||env.APP_NATIVE_NOTIFICATION_APPLICATION_SEND_ENABLED==='true'&&env.ZS_APP_STAGE_AUTOMATED_PROVISION==='true'&&env.ZS_APP_STAGE_SCHEDULE_UI==='true'&&env.LINE_LOGIN_CHANNEL_ID==='2012771887'&&env.APP_NATIVE_MESSAGING_CHANNEL_ID==='2012782629'&&env.APP_NATIVE_LIFF_ID==='2012771887-50YzlwL5'&&env.APP_NATIVE_NOTIFICATION_GROUP_ID===undefined);
const groupConfigured=env=>!PRODUCTION_NORMAL_RUNTIME&&!validationMode(env)&&env.APP_NATIVE_NOTIFICATION_FOLLOW_SEND_ENABLED===undefined&&gid(env.APP_NATIVE_NOTIFICATION_GROUP_ID);
export async function notificationGroupTarget(env,db){return groupConfigured(env)?env.APP_NATIVE_NOTIFICATION_GROUP_ID:await registeredGroup(db,env);}
// Dedicated, one-day private test only. No group, no application send, no
// newly registered recipient. This binding is not provisioned by this change.
async function validationSubject(db,env,day){
 if(!validationMode(env))return undefined;
 if(day!==VALIDATION_DAY||env.APP_NATIVE_NOTIFICATION_VALIDATION_DAY!==day||env.LINE_LOGIN_CHANNEL_ID!=='2012771887'||env.APP_NATIVE_MESSAGING_CHANNEL_ID!=='2012782629'||env.APP_NATIVE_LIFF_ID!=='2012771887-50YzlwL5'||env.APP_NATIVE_NOTIFICATION_GROUP_ID!==undefined)return null;
 const v=await q(db,"SELECT m.member_id FROM members m JOIN app_developer_accounts d USING(member_id) WHERE m.active=1 AND m.is_admin=1 AND d.elevated=1 AND d.phrase_hash IS NOT NULL AND (SELECT COUNT(*) FROM members WHERE active=1)=1 AND EXISTS(SELECT 1 FROM app_notification_settings WHERE singleton_key='notifications' AND group_enabled=0) AND EXISTS(SELECT 1 FROM operation_audit a WHERE a.operation_id=? AND a.operation='stage.fixture.notification.v1' AND a.actor_member_id IS NULL AND a.target_id=? AND json_extract(a.result_json,'$.response.memberId')=m.member_id AND json_extract(a.result_json,'$.response.date')=? AND json_extract(a.result_json,'$.response.practiceId')=?) LIMIT 2",VALIDATION_OP,VALIDATION_PRACTICE,VALIDATION_DATE,VALIDATION_PRACTICE).all();
 const ms=rows(v);return ms.length===1&&id(ms[0].member_id)?ms[0].member_id:null;
}
// Two independent shared settings, versioned by the existing append-only
// operation receipts. Per-admin recipient preferences use a separate audit target.
export const ADMIN_NOTICE_TARGETS=Object.freeze({application:'notifications:application',visitor:'notifications:visitor'});
const recipientKinds=Object.freeze({adminApplication:'application',adminVisitor:'visitor'});
const recipientKind=kind=>Object.hasOwn(recipientKinds,kind);
export const adminNoticeTarget=(kind,memberId=null)=>recipientKind(kind)&&id(memberId)?'notifications:admin:'+recipientKinds[kind]+':'+memberId:Object.hasOwn(ADMIN_NOTICE_TARGETS,kind)?ADMIN_NOTICE_TARGETS[kind]:null;
// Legacy common per-admin setting remains a fallback until each kind is set.
// Both the recipient query and the member list share this fixed SQL expression.
export function adminRecipientEnabledSql(kind){
 if(!Object.hasOwn(ADMIN_NOTICE_TARGETS,kind))fail('invalid_input');
 const latest=prefix=>"(SELECT json_extract(a.result_json,'$.response.enabled') FROM operation_audit a WHERE a.operation='notification.setting' AND a.target_id='"+prefix+"'||m.member_id ORDER BY a.rowid DESC LIMIT 1)";
 return 'COALESCE('+latest('notifications:admin:'+kind+':')+','+latest('notifications:admin:')+',1)';
}
// A developer is an elevated active administrator, not an alternate
// recipient bypass. Delivery and the status projection share this predicate.
export const adminRecipientEligibleSql=kind=>'m.active=1 AND m.is_admin=1 AND '+adminRecipientEnabledSql(kind)+'=1';
export function adminRecipientVersionSql(kind){
 if(!Object.hasOwn(ADMIN_NOTICE_TARGETS,kind))fail('invalid_input');
 return "(SELECT COUNT(*) FROM operation_audit a WHERE a.operation='notification.setting' AND a.target_id='notifications:admin:"+kind+":'||m.member_id)";
}
export async function readAdminNoticeSetting(db,kind,memberId=null){
 const target=adminNoticeTarget(kind,memberId);if(!target)fail('invalid_input');
 const row=await q(db,"SELECT COUNT(*) AS version,(SELECT result_json FROM operation_audit WHERE operation='notification.setting' AND target_id=? ORDER BY rowid DESC LIMIT 1) AS latest FROM operation_audit WHERE operation='notification.setting' AND target_id=?",target,target).first();
 if(!count(row?.version))fail('unavailable');if(!row.version){if(recipientKind(kind)){const prior=await q(db,'SELECT '+adminRecipientEnabledSql(recipientKinds[kind])+' AS enabled FROM members m WHERE m.member_id=?',memberId).first();if(![0,1].includes(prior?.enabled))fail('unavailable');return {enabled:prior.enabled===1,version:0};}return {enabled:true,version:0};}
 const v=JSON.parse(row.latest)?.response;if(v?.kind!==kind||v.memberId!==memberId||v.version!==row.version||typeof v.enabled!=='boolean')fail('unavailable');
 return {enabled:v.enabled,version:row.version};
}
export async function changeNotificationSetting({db,verifiedLineSubject:subject,body:b,auditHmacKey,now=new Date(),env}){
 if(!notificationEnabled(env))fail('not_found');
 if(!b||Object.keys(b).length!==5||!['group','follow','application','visitor','adminApplication','adminVisitor'].includes(b.kind)||typeof b.enabled!=='boolean'||!count(b.expectedVersion)||!id(b.operationId)||b.operationId.length<12||!(['follow','adminApplication','adminVisitor'].includes(b.kind)?id(b.memberId):b.memberId===null))fail('invalid_input');
 if(b.kind==='group'&&b.enabled&&!await notificationGroupTarget(env,db))fail('conflict','NOTICE_GROUP_MISSING');
 const actor=await appNativeCurrentAdmin(db,subject),target=b.kind==='group'?'notifications':adminNoticeTarget(b.kind,b.memberId)||b.memberId,op='notification.setting',hash=await appNativeHashRequest(auditHmacKey,[op,actor,b.kind,target,b.enabled,b.expectedVersion]);
 const prior=await appNativeLookupOperation(db,b.operationId);
 if(prior){let v;try{v=JSON.parse(prior.result_json);}catch{fail('conflict');}if(prior.operation!==op||prior.actor_member_id!==actor||prior.target_id!==target||v.requestHash!==hash)fail('conflict');return {ok:true,data:v.response};}
 // Distinguish an already-observed version conflict from an uncertain write.
 if(recipientKind(b.kind)&&!await q(db,'SELECT member_id FROM members WHERE member_id=? AND active=1 AND is_admin=1',b.memberId).first())fail('conflict');
 const current=adminNoticeTarget(b.kind,b.memberId)?await readAdminNoticeSetting(db,b.kind,b.memberId):b.kind==='group'?await q(db,"SELECT version FROM app_notification_settings WHERE singleton_key='notifications'").first():await q(db,"SELECT COALESCE((SELECT version FROM app_notification_preferences WHERE member_id=m.member_id),0) AS version FROM members m WHERE m.member_id=? AND m.active=1",target).first();
 if(current?.version!==b.expectedVersion)fail('conflict','VERSION_CHANGED');
 const statements=[adminGuard(db,actor,subject),guard(db,'NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?)',b.operationId)];
 if(adminNoticeTarget(b.kind,b.memberId)){
  if(recipientKind(b.kind))statements.push(guard(db,'EXISTS(SELECT 1 FROM members WHERE member_id=? AND active=1 AND is_admin=1)',b.memberId));
  statements.push(guard(db,"(SELECT COUNT(*) FROM operation_audit WHERE operation='notification.setting' AND target_id=?)=?",target,b.expectedVersion));
 }else if(b.kind==='group'){
  if(b.enabled&&env.APP_NATIVE_NOTIFICATION_FOLLOW_SEND_ENABLED==='true')statements.push(guard(db,"EXISTS(SELECT 1 FROM operation_audit g WHERE g.operation='notification.setting' AND g.target_id='notifications' AND json_extract(g.result_json,'$.groupBinding.configVersion')=(SELECT MAX(json_extract(c.result_json,'$.response.version')) FROM operation_audit c WHERE c.operation='notification.setting' AND c.target_id='notifications' AND json_type(c.result_json,'$.groupConfig') IS NOT NULL))"));
  statements.push(guard(db,"EXISTS(SELECT 1 FROM app_notification_settings WHERE singleton_key='notifications' AND version=?)",b.expectedVersion),q(db,"UPDATE app_notification_settings SET group_enabled=?,version=version+1 WHERE singleton_key='notifications' AND version=?",Number(b.enabled),b.expectedVersion));
 }else{
  statements.push(guard(db,"EXISTS(SELECT 1 FROM members WHERE member_id=? AND active=1) AND COALESCE((SELECT version FROM app_notification_preferences WHERE member_id=?),0)=?",target,target,b.expectedVersion),
   q(db,"INSERT INTO app_notification_preferences(member_id,follow_enabled,version) VALUES(?,?,1) ON CONFLICT(member_id) DO UPDATE SET follow_enabled=excluded.follow_enabled,version=app_notification_preferences.version+1",target,Number(b.enabled)));
 }
 const response={operationId:b.operationId,kind:b.kind,memberId:b.memberId,enabled:b.enabled,version:b.expectedVersion+1};
 if(!adminNoticeTarget(b.kind,b.memberId))statements.push(guard(db,'changes()=1'));
 statements.push(q(db,'INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)',b.operationId,op,actor,now.toISOString(),target,JSON.stringify({requestHash:hash,response})));
 try{const result=await db.batch(statements);if(!Array.isArray(result)||result.length!==statements.length||result.some(x=>x?.success!==true))fail('result_unknown');}
 catch{let saved;try{saved=await appNativeLookupOperation(db,b.operationId);}catch{fail('result_unknown');}if(!saved||saved.operation!==op||saved.actor_member_id!==actor||saved.target_id!==target)fail('result_unknown');let v;try{v=JSON.parse(saved.result_json);}catch{fail('result_unknown');}if(v.requestHash!==hash||JSON.stringify(v.response)!==JSON.stringify(response))fail('result_unknown');}
 return {ok:true,data:response};
}
export async function readNotificationHistory({db,verifiedLineSubject:subject,body:b,env,now=new Date()}){
 if(!notificationEnabled(env))fail('not_found');
 if(!b||Object.keys(b).length!==1||typeof b.month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(b.month))fail('invalid_input');
 const actor=await appNativeCurrentAdmin(db,subject);
 const result=await db.batch([adminGuard(db,actor,subject),q(db,"SELECT run_date,started_at,state,entries_json FROM app_notification_runs WHERE substr(run_date,1,7)=? ORDER BY run_date DESC",b.month),q(db,"SELECT a.timestamp_raw AS at,a.result_json AS claimed,r.result_json AS completed FROM operation_audit a LEFT JOIN operation_audit r ON r.operation_id='NRESULT-'||a.target_id AND r.operation='notification.business.result' WHERE a.operation='notification.business.claim' AND strftime('%Y-%m',a.timestamp_raw,'+9 hours')=? ORDER BY a.rowid DESC LIMIT 501",b.month)]);
 const entries=[];
 for(const r of rows(result[1])){
  const x=JSON.parse(r.entries_json);if(!Array.isArray(x))fail('unavailable');
  for(const e of x){
   if(!['group','follow'].includes(e?.kind)||!['queued','processing','accepted','failed','unknown','skipped'].includes(e.status)||!Array.isArray(e.dates)||e.dates.length>120||e.dates.some(v=>!clean(v,200))||!Array.isArray(e.names)||e.names.length>500||e.names.some(v=>!clean(v,200))||!count(e.count)||!count(e.estimated)||!clean(e.reason,100))fail('unavailable');
   const expired=now.getTime()>Date.parse(r.run_date+'T03:10:00Z');
   // Per-entry processing time; older rows retain their original run time.
   const at=e.at??(Number.isSafeInteger(e.claimedAt)&&Number.isFinite(new Date(e.claimedAt).getTime())?new Date(e.claimedAt).toISOString():r.started_at);
   if(typeof at!=='string'||!Number.isFinite(Date.parse(at))||appNativeNowJst(new Date(at))!==r.run_date)fail('unavailable');
   entries.push({kind:e.kind,dates:e.dates,names:e.names,count:e.count,estimated:e.estimated,at,status:e.status==='processing'?'unknown':e.status==='queued'&&expired?'skipped':e.status,reason:e.status==='processing'?'送信結果不明・自動再送なし':e.status==='queued'&&expired?'配信時間内に未処理':e.reason});
  }
  if(r.state==='running'&&!x.length)entries.push({kind:'run',at:r.started_at,status:'unknown',reason:'実行結果不明',dates:[],names:[],count:0,estimated:0});
 }
 const business=rows(result[2]);if(business.length>500)fail('unavailable');
 for(const r of business){
  const e=JSON.parse(r.completed||r.claimed)?.entry;
  if(!validBusinessEntry(e))fail('unavailable');
  entries.push({kind:e.kind,subjectName:e.subjectName,dates:e.dates,names:e.names,count:e.count,estimated:e.estimated,at:r.at,status:e.status==='processing'?'unknown':e.status,reason:e.status==='processing'?'送信結果不明・自動再送なし':e.reason});
 }
 entries.sort((a,b)=>b.at.localeCompare(a.at));
 return {ok:true,data:{entries}};
}
// Same open-ledger / archive lock conditions as participation.mjs. No attendance mutation.
const eligible="p.enabled=1 AND NOT EXISTS(SELECT 1 FROM match_delete_archive_chunks x WHERE x.practice_id=p.practice_id AND x.status<>'completed') AND (SELECT COUNT(*) FROM ledger_rows l WHERE l.practice_id=p.practice_id AND l.kind='practice')=1 AND EXISTS(SELECT 1 FROM ledger_rows l WHERE l.practice_id=p.practice_id AND l.row_id='P-'||p.practice_id AND l.kind='practice' AND l.status='open' AND l.ledger_date=p.practice_date AND l.publish_operation_id=p.confirm_operation_id)";
const practiceSql="SELECT p.practice_id,p.practice_date,p.place,p.start_time,p.end_time FROM practices p WHERE "+eligible;
export const NOTIFICATION_CRON='0-9 3 * * *';
export function notificationDay(controller,now){
 if(controller?.cron!==NOTIFICATION_CRON||!Number.isSafeInteger(controller.scheduledTime)||!(now instanceof Date)||!Number.isFinite(now.getTime()))return null;
 const t=new Date(controller.scheduledTime);
 // Cloudflare scheduledTime can include seconds within the configured minute.
 if(t.getUTCHours()!==3||t.getUTCMinutes()>9||now<t||now-Date.parse(t.toISOString().slice(0,10)+'T03:00:00Z')>600000||appNativeNowJst(t)!==appNativeNowJst(now))return null;
 return appNativeNowJst(t);
}
export function thirdDay(day){return new Date(Date.parse(day+'T00:00:00Z')+3*86400000).toISOString().slice(0,10);}
const weekdays=['日','月','火','水','木','金','土'];
function line(p){
 if(!clean(p.place,100)||!id(p.practice_id)||!/^\d{4}-\d\d-\d\d$/.test(p.practice_date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(p.start_time)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(p.end_time)||p.start_time>=p.end_time)fail('unavailable');
 const d=new Date(p.practice_date+'T00:00:00Z');return (d.getUTCMonth()+1)+'/'+d.getUTCDate()+'('+weekdays[d.getUTCDay()]+')'+p.start_time.replace(/^0/,'')+'～'+p.end_time.replace(/^0/,'')+'@'+p.place;
}
function list(ps){let last='',out=[];for(const p of ps){const m=p.practice_date.slice(0,7);if(last!==m){last=m;out.push('■'+m.replace('-','年')+'月');}out.push(line(p));}return out.join('\n');}
const attendanceLink=env=>{if(!/^\d{10}-[A-Za-z0-9]{8,20}$/.test(env.APP_NATIVE_LIFF_ID||''))fail('unavailable');return 'https://liff.line.me/'+env.APP_NATIVE_LIFF_ID+'?entry=attendance';};
const button=env=>({type:'template',altText:'参加連絡',template:{type:'buttons',text:'出欠登録はこちらから',actions:[{type:'uri',label:'参加連絡',uri:attendanceLink(env)}]}});
const brace=s=>s.replaceAll('{','{{').replaceAll('}','}}');
// Preserve the previous text validation and audience/claim limits. Only the
// monthly group's payload presentation changes; individual notices are untouched.
const groupText=(text,size,color,extra={})=>({type:'text',text,size,color,wrap:true,...extra});
function groupScheduleBubble(ps,uri){
 const contents=[groupText('練習参加受付開始','lg','#20374B',{weight:'bold'}),groupText('練習への参加予定をご回答ください。','sm','#526475')];
 let month='';
 for(const p of ps){
  const key=p.practice_date.slice(0,7),date=new Date(p.practice_date+'T00:00:00Z');
  if(key!==month){
   month=key;
   contents.push({type:'box',layout:'vertical',backgroundColor:'#E8F4FC',cornerRadius:'sm',paddingAll:'8px',contents:[groupText(key.slice(0,4)+'年'+Number(key.slice(5))+'月','sm','#102B49',{weight:'bold'})]});
  }else contents.push({type:'separator',color:'#E4EAF0'});
  const day=(date.getUTCMonth()+1)+'/'+date.getUTCDate()+'('+weekdays[date.getUTCDay()]+')';
  const time=p.start_time.replace(/^0/,'')+'～'+p.end_time.replace(/^0/,'');
  contents.push({type:'box',layout:'vertical',spacing:'xs',contents:[
   {type:'box',layout:'horizontal',spacing:'sm',contents:[groupText(day,'sm','#20374B',{weight:'bold',flex:0}),groupText(time,'sm','#20374B',{align:'end',flex:1})]},
   groupText('📍 '+p.place,'sm','#526475')
  ]});
 }
 return {type:'bubble',size:'mega',
  header:{type:'box',layout:'vertical',backgroundColor:'#102B49',paddingAll:'16px',contents:[groupText('ZENRYOKU SMASH','xs','#BCE7FF',{weight:'bold'}),groupText('🏸 全力☆スマッシュ','xl','#FFFFFF',{weight:'bold'})]},
  body:{type:'box',layout:'vertical',spacing:'md',contents},
  footer:{type:'box',layout:'vertical',spacing:'sm',contents:[{type:'button',style:'primary',color:'#087AB8',action:{type:'uri',label:'参加予定を回答する',uri}}]}};
}
export function groupMessages(ps,env){
 const previous='{all}\n'+brace('🏸 練習参加受付開始のお知らせ\n受付中の練習日程をお知らせします。\n\n'+list(ps));
 if(!ps.length||ps.length>120||previous.length>4800)fail('unavailable');
 const uri=attendanceLink(env),messages=[{type:'textV2',text:'{all}\n練習参加受付開始のお知らせ',substitution:{all:{type:'mention',mentionee:{type:'all'}}}}];
 // LINE allows at most five messages per push and 30 KB per bubble. Up to
 // four 30-row cards preserve all eligible dates in a single push.
 for(let i=0;i<ps.length;i+=30){
  const contents=groupScheduleBubble(ps.slice(i,i+30),uri);
  if(new TextEncoder().encode(JSON.stringify(contents)).length>30000)fail('unavailable');
  messages.push({type:'flex',altText:'全力☆スマッシュ 練習参加受付開始',contents});
 }
 return messages;
}
export function followMessages(ps,env,name){if(!clean(name,100))fail('unavailable');const text='🏸 出欠登録のお願い\n\n'+name+'さん\n\n開催3日前です。以下の練習日程は未回答です。\n\n'+list(ps)+'\n\n参加・未定・欠席のいずれかを登録してください。';if(text.length>4800)fail('unavailable');return [{type:'text',text},button(env)];}
const eligibleMemberRows="SELECT m.member_id,m.display_name,m.line_user_id FROM members m WHERE m.active=1 AND COALESCE((SELECT follow_enabled FROM app_notification_preferences f WHERE f.member_id=m.member_id),1)=1 AND NOT EXISTS(SELECT 1 FROM withdrawal_history w WHERE w.member_id=m.member_id) AND NOT EXISTS(SELECT 1 FROM participant_action_archive x WHERE x.participant_id=m.member_id AND x.status<>'completed') ORDER BY m.member_id LIMIT 501";
// Share the archive scan once for the whole roster. Keep the exact single-member probe below.
const eligibleMembers=eligibleMemberRows.replace("NOT EXISTS(SELECT 1 FROM participant_action_archive x WHERE x.participant_id=m.member_id AND x.status<>'completed')","(m.member_id IS NULL OR m.member_id NOT IN (SELECT x.participant_id FROM participant_action_archive x WHERE x.status<>'completed' AND x.participant_id IS NOT NULL))");
// Same selection SQL as the real scheduler. Aggregate counts only; no names or IDs.
export function notificationFollowReadinessSql(day){
 if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day+'T00:00:00Z'))||new Date(day+'T00:00:00Z').toISOString().slice(0,10)!==day)fail('invalid_input');
 return "SELECT * FROM (WITH eligiblePractices AS ("+practiceSql+" AND p.practice_date BETWEEN date('"+day+"','+3 days') AND date('"+day+"','+9 days')), recipients AS ("+eligibleMembers+") SELECT p.practice_date AS practiceDate,date(p.practice_date,'-3 days') AS sendDate,COUNT(*) AS practices,(SELECT COUNT(*) FROM recipients m WHERE EXISTS(SELECT 1 FROM eligiblePractices q WHERE q.practice_date=p.practice_date AND NOT EXISTS(SELECT 1 FROM attendances a WHERE a.practice_id=q.practice_id AND a.participant_id=m.member_id))) AS recipients,(SELECT COUNT(*) FROM recipients) AS eligibleRecipients FROM eligiblePractices p GROUP BY p.practice_date) ORDER BY practiceDate";
}
export function validNotificationFollowReadiness(items){
 return Array.isArray(items)&&items.length<=7&&items.every(x=>x&&/^\d{4}-\d{2}-\d{2}$/.test(x.practiceDate)&&/^\d{4}-\d{2}-\d{2}$/.test(x.sendDate)&&[x.practices,x.recipients,x.eligibleRecipients].every(v=>Number.isSafeInteger(v)&&v>=0)&&x.practices>0&&x.practices<=120&&x.eligibleRecipients<=500&&x.recipients<=x.eligibleRecipients&&thirdDay(x.sendDate)===x.practiceDate)&&new Set(items.map(x=>x.practiceDate)).size===items.length;
}
async function targetGroups(db,day,validationMember=undefined){
 const ps=rows(await (validationMember===undefined?q(db,practiceSql+' AND p.practice_date=? ORDER BY p.start_time,p.practice_id LIMIT 121',thirdDay(day)):q(db,practiceSql+" AND p.practice_date=? AND p.practice_id=? AND p.place='【架空検証】LINE個別フォロー' AND p.start_time='13:00' AND p.end_time='16:00' LIMIT 1",VALIDATION_DATE,VALIDATION_PRACTICE)).all());
 if(ps.length>120)fail('unavailable');if(!ps.length)return [];
 const ms=rows(await (validationMember===undefined?q(db,eligibleMembers):q(db,eligibleMemberRows.replace(' ORDER BY m.member_id',' AND m.member_id=? ORDER BY m.member_id'),validationMember)).all());if(ms.length>500||ms.some(m=>!id(m.member_id)||!sub(m.line_user_id)||!clean(m.display_name,100)))fail('unavailable');
 const answers=rows(await q(db,"SELECT a.participant_id,a.practice_id FROM attendances a JOIN practices p ON p.practice_id=a.practice_id WHERE p.practice_date=? AND p.enabled=1",thirdDay(day)).all());
 return missingGroups(ps,ms,answerKeys(answers));
}
function answerKeys(answers){return new Set(answers.map(a=>a.participant_id+'|'+a.practice_id));}
function missingGroups(ps,ms,keys){
 const groups=new Map();
 for(const m of ms){const missing=ps.filter(p=>!keys.has(m.member_id+'|'+p.practice_id));if(!missing.length)continue;const k=JSON.stringify(missing.map(p=>p.practice_id));if(!groups.has(k))groups.set(k,{ps:missing,ms:[]});groups.get(k).ms.push(m);}
 return [...groups.values()];
}
// Upcoming preview uses the scheduler's practice/member predicates and missing
// answer grouping. One fenced read snapshot; no provider, no claims or writes.
export async function readNotificationFollowPlan({db,verifiedLineSubject:subject,body:b,env,now=new Date()}){
 if(!notificationEnabled(env))fail('not_found');
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length)fail('invalid_input');
 const actor=await appNativeCurrentAdmin(db,subject),day=appNativeNowJst(now);
 // The scheduler accepts events through 12:10:00 JST, inclusive.
 const from=thirdDay(now.getTime()>Date.parse(day+'T03:10:00Z')?new Date(Date.parse(day+'T00:00:00Z')+86400000).toISOString().slice(0,10):day);
 const limited=validationMode(env),sendEnabled=notificationFollowSendEnabled(env)&&!limited;
 // A dated fixture is not a general schedule; never present it as one.
 if(limited)return {ok:true,data:{checkedAt:now.toISOString(),sendEnabled:false,limited:true,days:[]}};
 const result=await db.batch([adminGuard(db,actor,subject),
  q(db,practiceSql+' AND p.practice_date>=? ORDER BY p.practice_date,p.start_time,p.practice_id LIMIT 841',from),
  q(db,eligibleMembers),
  q(db,"SELECT a.participant_id,a.practice_id FROM attendances a JOIN practices p ON p.practice_id=a.practice_id WHERE p.practice_date>=? AND "+eligible,from)]);
 const ps=rows(result[1]),ms=rows(result[2]),answers=rows(result[3]);
 if(ps.length>840||ms.length>500||ms.some(m=>!id(m.member_id)||!sub(m.line_user_id)||!clean(m.display_name,100)))fail('unavailable');
 const dates=[...new Set(ps.map(p=>p.practice_date))],days=[],keys=answerKeys(answers);
 for(const date of dates){
  const practices=ps.filter(p=>p.practice_date===date);
  if(practices.length>120)fail('unavailable');
  const labels=practices.map(line),groups=missingGroups(practices,ms,keys);
  const names=groups.flatMap(g=>g.ms.map(m=>({name:m.display_name,missing:g.ps.map(p=>practices.indexOf(p))}))).sort((x,y)=>x.name.localeCompare(y.name,'ja'));
  days.push({sendDate:new Date(Date.parse(date+'T00:00:00Z')-3*86400000).toISOString().slice(0,10),practiceDate:date,practices:labels,recipients:names});
 }
 return {ok:true,data:{checkedAt:now.toISOString(),sendEnabled,limited:false,days}};
}
async function provider(token,fetchImpl,path,body,key){
 const resp=await fetchImpl('https://api.line.me'+path,{method:body?'POST':'GET',redirect:'manual',cache:'no-store',headers:{authorization:'Bearer '+token,...(body?{'content-type':'application/json','X-Line-Retry-Key':key}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(8000)});
 if(resp.redirected)throw Error('unavailable');if(!body){if(resp.status!==200)throw Error('unavailable');return resp.json();}
 return resp.status===200||resp.status===409&&resp.headers.get('x-line-accepted-request-id')?'accepted':resp.status>=400&&resp.status<500?'failed':'unknown';
}
// Event notification records reuse committed operation receipts; no new table,
// caller-supplied recipient or HTTP send endpoint. Claims and outcomes are
// distinct append-only rows. A missing outcome is unknown, never replayed.
const BUSINESS_OPERATIONS=Object.freeze({application:'member.apply',visitor:'visitor.request',decision:'visitor.decide'});
function validBusinessEntry(e){
 return !!e&&Object.hasOwn(BUSINESS_OPERATIONS,e.kind)&&clean(e.subjectName,100)&&Array.isArray(e.dates)&&e.dates.length<=1&&e.dates.every(v=>clean(v,200))&&Array.isArray(e.names)&&e.names.length<=100&&e.names.every(v=>clean(v,100))&&count(e.count)&&e.count===e.names.length&&count(e.estimated)&&e.estimated<=e.count&&['processing','accepted','failed','unknown','skipped'].includes(e.status)&&clean(e.reason,100);
}
function noticeButton(env,entry,label,description){
 if(!/^\d{10}-[A-Za-z0-9]{8,20}$/.test(env.APP_NATIVE_LIFF_ID||''))fail('unavailable');
 return {type:'template',altText:label,template:{type:'buttons',text:description,actions:[{type:'uri',label,uri:'https://liff.line.me/'+env.APP_NATIVE_LIFF_ID+'?entry='+entry}]}};
}
export async function sendMemberApplicationNotification(env,notice,options={}){
 try{
  if(!clean(notice.name,100)||!clean(notice.kana,100)||!Number.isFinite(Date.parse(notice.at)))return 'unconfirmed';
  const date=new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(notice.at));
  const text='📝 利用申請のお知らせ\n\n新しい利用申請がありました。\n\n氏名：'+notice.name+'\n氏名カナ：'+notice.kana+'\n申請日時：'+date+'\n\n申請内容を確認し、承認または却下を行ってください。';
  return await sendCommittedBusinessNotice(env,{...notice,kind:'application'},{messages:[{type:'text',text},noticeButton(env,'access','権限・通知設定','利用申請の確認はこちらから')]},options);
 }catch{return 'unconfirmed';}
}
export async function sendCommittedBusinessNotice(env,notice,delivery,{fetchImpl=fetch,clock=()=>new Date()}={}){
 if(!notificationEnabled(env)||!notice||!id(notice.operationId)||!id(notice.requestId)||!Object.hasOwn(BUSINESS_OPERATIONS,notice.kind)||!clean(notice.name,100))return 'unconfirmed';
 const db=env.APP_NATIVE_BFF_DB,kind=notice.kind,source=BUSINESS_OPERATIONS[kind],op=notice.operationId,claimId='NCLAIM-'+op,resultId='NRESULT-'+op;
 let claimed=false,entry={kind,subjectName:notice.name,dates:kind==='application'?[]:[notice.date.replace(/-/g,'/')+' '+notice.place],names:[],count:0,estimated:0,status:'processing',reason:'送信処理中'};
 const at=()=>clock().toISOString(),deadline=AbortSignal.timeout(6500),bounded=(u,o)=>fetchImpl(u,{...o,signal:deadline});
 async function claim(status,reason,people=[]){
  entry={...entry,status,reason,names:people.map(m=>m.display_name),count:people.length,estimated:status==='processing'?people.length:0};
  if(!validBusinessEntry(entry))return false;
  const c=await q(db,"INSERT OR IGNORE INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) SELECT ?,'notification.business.claim',NULL,?,?,? WHERE EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=? AND operation=? AND target_id=?)",claimId,at(),op,JSON.stringify({entry}),op,source,notice.requestId).run();
  claimed=c?.success===true&&c.meta?.changes===1;return claimed;
 }
 async function skip(reason){const saved=await claim('skipped',reason);return saved&&reason==='設定OFF'?'disabled':'unconfirmed';}
 async function current(){
  const audit=await q(db,"SELECT result_json FROM operation_audit WHERE operation_id=? AND operation=? AND target_id=?",op,source,notice.requestId).first();if(!audit)return [];
  const receipt=JSON.parse(audit.result_json)?.response;
  if(kind==='application'){
   if(!await q(db,"SELECT request_id FROM registration_requests WHERE request_id=? AND status='pending' AND display_name=? AND name_kana=?",notice.requestId,notice.name,notice.kana).first())return [];
  }else{
   const row=await q(db,"SELECT status,version,requested_by_member_id FROM visitor_requests WHERE request_id=?",notice.requestId).first();
   if(!row||row.status!==notice.status||row.version!==receipt?.version||row.requested_by_member_id!==notice.ownerMemberId)return [];
  }
  const people=kind==='decision'?rows(await q(db,"SELECT line_user_id,display_name FROM members WHERE member_id=? AND active=1",notice.ownerMemberId).all()):rows(await q(db,"SELECT m.line_user_id,m.display_name FROM members m WHERE "+adminRecipientEligibleSql(kind)+" ORDER BY m.member_id LIMIT 101").all());
  if(people.length>100||people.some(m=>!sub(m.line_user_id)||!clean(m.display_name,100))||new Set(people.map(m=>m.line_user_id)).size!==people.length)fail('unavailable');
  return people;
 }
 try{
  if(!messagingReady(env))return await skip('LINE通知設定未確認');
  // New application notifications are gated separately from the already-live
  // visitor flow. Disabling the visitor request does not disable decisions.
  if(kind==='application'&&!applicationNotificationSendEnabled(env))return await skip('自動配信停止中');
  if(kind!=='decision'&&!(await readAdminNoticeSetting(db,kind)).enabled)return await skip('設定OFF');
  if(!Array.isArray(delivery?.messages)||!delivery.messages.length)return await skip('配信内容未確認');
  let people=await current();if(!people.length)return await skip('対象者なし・申請状態変更');
  const quota=await readMessageQuota(env,{fetchImpl:bounded,clock});
  if(quota.limit===null||quota.limit-quota.used<people.length)return await skip('無料枠不足・上限未確認');
  const token=await issueMessagingToken(env.APP_NATIVE_MESSAGING_CHANNEL_ID,env.APP_NATIVE_MESSAGING_SECRET,bounded);
  if(kind!=='decision'&&!(await readAdminNoticeSetting(db,kind)).enabled)return await skip('設定OFF');
  people=await current();if(!people.length)return await skip('対象者なし・申請状態変更');
  if(quota.limit-quota.used<people.length)return await skip('無料枠不足');
  if(!await claim('processing','送信結果未確定',people))return 'unconfirmed';
  const ids=people.map(m=>m.line_user_id),endpoint=ids.length===1?'push':'multicast',to=ids.length===1?ids[0]:ids;
  let status;try{status=await provider(token,bounded,'/v2/bot/message/'+endpoint,{to,messages:delivery.messages},crypto.randomUUID());}catch{status='unknown';}
  entry={...entry,status,estimated:status==='failed'?0:entry.estimated,reason:status==='accepted'?'API受付成功':status==='failed'?'API受付失敗':'送信結果不明・自動再送なし'};
  const done=await q(db,"INSERT OR IGNORE INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) SELECT ?,'notification.business.result',NULL,?,?,? WHERE EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=? AND operation='notification.business.claim' AND target_id=?)",resultId,at(),op,JSON.stringify({entry}),claimId,op).run();
  return done?.success===true&&done.meta?.changes===1&&status==='accepted'?'accepted':'unconfirmed';
 }catch{if(!claimed)try{await skip('配信条件・利用枠を確認できません');}catch{}return 'unconfirmed';}
}
// Each day has one initial snapshot and at most one claim per minute slot.
// Only queued, never previously claimed, targets may be sent by a continuation.
// Claim ownership is the exact previous JSON value; lost/ambiguous sends remain
// unknown and are never requeued. Internal member/practice IDs are not returned
// by the history projection. LINE IDs, tokens and text are never persisted.
const FOLLOW_BATCH=35,CLAIM_STALE_MS=90000;
async function continueFollow(db,day,controller,env,{clock,fetchImpl,token=null,quotaBudget=null,validationMember=undefined}){
 const row=await q(db,"SELECT state,entries_json FROM app_notification_runs WHERE run_date=?",day).first();
 if(row?.state!=='running')return {ok:true,skipped:true};
 let raw=row.entries_json;const entries=JSON.parse(raw);
 if(!Array.isArray(entries)||entries.length>502)fail('unavailable');
 const slot=new Date(controller.scheduledTime).getUTCMinutes();
 const queued=entries.filter(x=>x.kind==='follow'&&x.status==='queued');
 if(!queued.length||entries.some(x=>x.kind==='follow'&&x.slot===slot))return {ok:true,skipped:true};
 if(entries.some(x=>x.status==='processing'&&(!Number.isSafeInteger(x.claimedAt)||clock().getTime()-x.claimedAt<CLAIM_STALE_MS)))return {ok:true,skipped:true};
 async function save(done=false){
  const next=JSON.stringify(entries),r=await q(db,"UPDATE app_notification_runs SET entries_json=?,state=? WHERE run_date=? AND state='running' AND entries_json=?",next,done?'done':'running',day,raw).run();
  if(r?.success!==true)fail('unavailable');if(r.meta?.changes!==1)return false;raw=next;return true;
 }
 // Recheck current eligible recipients and unanswered practices after quota
 // and token lookup. The initial snapshot is an upper bound, not permission.
 if(quotaBudget===null){const quota=await readMessageQuota(env,{fetchImpl,clock});quotaBudget=quota.limit===null?0:Math.max(0,quota.limit-quota.used-30);}
 token=token||await issueMessagingToken(env.APP_NATIVE_MESSAGING_CHANNEL_ID,env.APP_NATIVE_MESSAGING_SECRET,fetchImpl);
 const current=new Map();
 if(validationMember!==undefined&&await validationSubject(db,env,day)!==validationMember)return {ok:true,skipped:true};
 for(const g of await targetGroups(db,day,validationMember))for(const m of g.ms)current.set(m.member_id,{m,ps:g.ps});
 if(!notificationDay(controller,clock()))return {ok:true,skipped:true};
 for(const x of entries)if(x.status==='processing'){x.status='unknown';x.reason='送信結果不明・自動再送なし';}
 const pending=[];
 for(const x of queued.slice(0,FOLLOW_BATCH)){
  if(!id(x.memberId)||!Array.isArray(x.practiceIds)||!x.practiceIds.length||x.practiceIds.some(v=>!id(v)))fail('unavailable');
  const found=current.get(x.memberId),ps=found?.ps.filter(p=>x.practiceIds.includes(p.practice_id))||[];
  x.slot=slot;x.at=clock().toISOString();delete x.memberId;delete x.practiceIds;
  if(!ps.length){x.status='skipped';x.reason='回答済み・通知対象外';continue;}
  x.dates=ps.map(line);x.names=[found.m.display_name];
  if(quotaBudget<1){x.status='skipped';x.reason='無料枠不足';continue;}
  x.status='processing';x.reason='送信結果未確定';x.estimated=1;x.claimedAt=clock().getTime();quotaBudget--;
  pending.push({e:x,messages:followMessages(ps,env,found.m.display_name),to:found.m.line_user_id,key:crypto.randomUUID()});
 }
 if(!await save())return {ok:true,skipped:true};
 for(let i=0;i<pending.length;i+=5){
  if(!notificationDay(controller,clock())||validationMember!==undefined&&await validationSubject(db,env,day)!==validationMember){for(const x of pending.slice(i)){x.e.status='skipped';x.e.reason='配信時刻超過';x.e.estimated=0;}break;}
  await Promise.all(pending.slice(i,i+5).map(async x=>{try{x.e.status=await provider(token,fetchImpl,'/v2/bot/message/push',{to:x.to,messages:x.messages},x.key);x.e.reason=x.e.status==='accepted'?'API受付成功':x.e.status==='failed'?'API受付失敗':'送信結果不明・自動再送なし';if(x.e.status==='failed')x.e.estimated=0;}catch{x.e.status='unknown';x.e.reason='送信結果不明・自動再送なし';}}));
  if(!await save())return {ok:true,skipped:true};
 }
 const done=!entries.some(x=>x.status==='queued'||x.status==='processing');
 if(!await save(done))return {ok:true,skipped:true};
 return {ok:true,entries:entries.length,continued:!done};
}
/** One day claim for group delivery and initial eligible target snapshot. */
export async function runNotifications(controller,env,{clock=()=>new Date(),fetchImpl=fetch}={}){
 const now=clock(),day=notificationDay(controller,now);
 if(!day||!notificationFollowSendEnabled(env))return {ok:true,skipped:true};
 const db=env.APP_NATIVE_BFF_DB;
 const validationMember=await validationSubject(db,env,day);
 if(validationMember===null)return {ok:true,skipped:true};
 const claim=await q(db,"INSERT OR IGNORE INTO app_notification_runs(run_date,started_at,state,entries_json) SELECT ?,?,'running','[]' WHERE "+ready,day,now.toISOString()).run();
 if(claim?.success!==true)fail('unavailable');if(claim.meta?.changes!==1)return continueFollow(db,day,controller,env,{clock,fetchImpl,validationMember});
 const entries=[];
 async function save(done=false){const x=await q(db,"UPDATE app_notification_runs SET entries_json=?,state=? WHERE run_date=? AND state='running'",JSON.stringify(entries),done?'done':'running',day).run();if(x?.success!==true||x.meta?.changes!==1)fail('unavailable');}
 async function record(kind,ps,names,n,status,reason,estimated=0){const e={kind,dates:ps.map(line),names,count:n,status,reason,estimated,at:clock().toISOString()};entries.push(e);await save();return e;}
 let token,budget=null;
 async function available(){if(budget!==null)return budget;const quota=await readMessageQuota(env,{fetchImpl,clock});budget=quota.limit===null?0:Math.max(0,quota.limit-quota.used-30);return budget;}
 async function getToken(){return token||(token=await issueMessagingToken(env.APP_NATIVE_MESSAGING_CHANNEL_ID,env.APP_NATIVE_MESSAGING_SECRET,fetchImpl));}
 async function deliver(kind,ps,names,n,endpoint,body){
  if(await available()<n){await record(kind,ps,names,n,'skipped','無料枠不足');return;}
  if(!notificationDay(controller,clock())){await record(kind,ps,names,n,'skipped','配信時刻超過');return;}
  const auth=await getToken(),key=crypto.randomUUID(),e=await record(kind,ps,names,n,'processing','送信結果未確定',n);
  // Reserve even for ambiguous or rejected responses; do not spend it twice.
  budget-=n;try{e.status=await provider(auth,fetchImpl,endpoint,body,key);e.reason=e.status==='accepted'?'API受付成功':e.status==='failed'?'API受付失敗':'送信結果不明・自動再送なし';if(e.status==='failed')e.estimated=0;}catch{e.status='unknown';e.reason='送信結果不明・自動再送なし';}await save();
 }
 let target=null;
 if(day.endsWith('-25'))try{target=await notificationGroupTarget(env,db);}catch{}
 if(day.endsWith('-25')&&(notificationSendEnabled(env)||target!==null)){
  let ps=[];try{
   const state=await q(db,"SELECT group_enabled FROM app_notification_settings WHERE singleton_key='notifications'").first();
   ps=rows(await q(db,practiceSql+' AND p.practice_date>=? ORDER BY p.practice_date,p.start_time,p.practice_id LIMIT 121',day).all());
   if(ps.length>120||![0,1].includes(state?.group_enabled))fail('unavailable');
   if(!state.group_enabled)await record('group',[],[],0,'skipped','設定OFF');
   else if(!ps.length)await record('group',[],[],0,'skipped','受付中の日程なし');
   else if(!target)await record('group',ps,[],0,'skipped','配信先未登録');
   else{
    const to=target,auth=await getToken();
    const summary=await provider(auth,fetchImpl,'/v2/bot/group/'+to+'/summary'),size=await provider(auth,fetchImpl,'/v2/bot/group/'+to+'/members/count');
    if(summary?.groupId!==to||!clean(summary.groupName,200)||env.APP_NATIVE_NOTIFICATION_FOLLOW_SEND_ENABLED==='true'&&summary.groupName!==await registeredGroupName(db,env)||!count(size?.count)||size.count===0)fail('unavailable');
    await available();const current=await q(db,"SELECT group_enabled FROM app_notification_settings WHERE singleton_key='notifications'").first();
    ps=rows(await q(db,practiceSql+' AND p.practice_date>=? ORDER BY p.practice_date,p.start_time,p.practice_id LIMIT 121',day).all());
    if(current?.group_enabled!==1||await notificationGroupTarget(env,db)!==to)await record('group',ps,[],0,'skipped','設定OFF');
    else if(!ps.length||ps.length>120)await record('group',[],[],0,'skipped','受付中の日程なし・件数超過');
    else await deliver('group',ps,[summary.groupName],size.count,'/v2/bot/message/push',{to,messages:groupMessages(ps,env)});
   }
  }catch{await record('group',[],[],0,'skipped','日程・配信先・利用枠を確認できません');}
 }
 try{
  const groups=await targetGroups(db,day,validationMember);
  if(!groups.length){const p=await (validationMember===undefined?q(db,practiceSql+' AND p.practice_date=? LIMIT 1',thirdDay(day)):q(db,practiceSql+' AND p.practice_date=? AND p.practice_id=? LIMIT 1',VALIDATION_DATE,VALIDATION_PRACTICE)).first();if(p)await record('follow',[p],[],0,'skipped','対象者なし');}
  else{
   await available();await getToken();
   // Reserve all candidates against the original approximate remaining quota.
   // Later slots can only reduce this snapshot, never add more recipients.
   let remaining=await available();
   for(const g of await targetGroups(db,day,validationMember))for(const m of g.ms){
    const x={kind:'follow',dates:g.ps.map(line),names:[m.display_name],count:1,status:'skipped',reason:'無料枠不足',estimated:0};
    if(remaining>0&&notificationDay(controller,clock())){x.status='queued';x.reason='配信待機中';x.memberId=m.member_id;x.practiceIds=g.ps.map(p=>p.practice_id);remaining--;}
    entries.push(x);
   }
   if(entries.some(x=>x.status==='queued')){
    // Publishing the snapshot is the last write by the initializer. All
    // subsequent writes must use the CAS continuation ownership.
    await save();
    return continueFollow(db,day,controller,env,{clock,fetchImpl,token,quotaBudget:budget,validationMember});
   }
  }
 }catch{await record('follow',[],[],0,'skipped','対象者・利用枠を確認できません');}
 await save(true);return {ok:true,entries:entries.length};
}
