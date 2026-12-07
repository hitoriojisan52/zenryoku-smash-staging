/* Optional foreground access observation. Not an authentication or business audit
 * source. No token, subject, screen name or request data is stored. */
import {PRODUCTION_NORMAL_RUNTIME,runtimeIdentityMatches,runtimeRevisionMatches} from './runtime-identity.mjs';
export const ACCESS_INTERVAL_SECONDS=300;
import {sharedRuntimeBindingValid} from './effective-role.mjs';
// A valid shared authority configuration replaces the retired developer flags only in staging.
// Actual observation still comes from the ready, session-fenced BFF or signed LINE path.
const authorityGate=env=>env?.APP_NATIVE_SHARED_ROLE_ENABLED==='true'?(!PRODUCTION_NORMAL_RUNTIME&&sharedRuntimeBindingValid(env)):env?.APP_NATIVE_DEVELOPER_ENABLED==='true';
const stageGate=env=>env?.APP_NATIVE_LAST_ACCESS_ENABLED==='true'&&env.APP_NATIVE_BFF_ENABLED==='true'&&authorityGate(env)&&runtimeIdentityMatches(env.LINE_LOGIN_CHANNEL_ID,env.APP_NATIVE_BFF_ORIGIN)&&runtimeRevisionMatches(env.ZS_APP_PRODUCTION_REVISION);
export const lastAccessEnabled=env=>stageGate(env)&&env.ZS_APP_STAGE_SCHEDULE_UI==='true'&&env.APP_NATIVE_MEMBER_ENABLED==='true'&&env.APP_NATIVE_BUSINESS_ENABLED==='true';
// The webhook enters BEFORE the stage BFF derives effective business flags.
export const lineLastAccessEnabled=env=>!PRODUCTION_NORMAL_RUNTIME&&stageGate(env)&&env.ZS_APP_STAGE_AUTH_ONLY==='true'&&env.ZS_APP_STAGE_SETUP_ONLY==='true'&&env.ZS_APP_STAGE_MEMBER_ENABLED==='true'&&env.APP_NATIVE_LIFF_ENABLED==='true'&&env.APP_NATIVE_BUSINESS_ENABLED==='false';
export const lastAccessSql="INSERT INTO app_member_last_access(member_id,last_access_at) SELECT member_id,? FROM members WHERE line_user_id=? AND active=1 AND (? IS NULL OR member_id=?) ON CONFLICT(member_id) DO UPDATE SET last_access_at=excluded.last_access_at WHERE excluded.last_access_at>=app_member_last_access.last_access_at+300";
export function accessStatement(db,subject,memberBinding,now){
 if(typeof subject!=='string'||!/^U[0-9a-f]{32}$/.test(subject)||memberBinding!==null&&(typeof memberBinding!=='string'||!/^[A-Za-z0-9_-]{3,100}$/.test(memberBinding))||!(now instanceof Date)||!Number.isSafeInteger(Math.floor(now.getTime()/1000))||now.getTime()<=0)return null;
 return db.prepare(lastAccessSql).bind(Math.floor(now.getTime()/1000),subject,memberBinding,memberBinding);
}
// BFF supplies its existing session-fenced DB; the LINE caller supplies a
// verified, fresh signed user event and the DB. Failure must not affect reply.
export function queueLastAccess(env,{db,subject,memberBinding,now,waitUntil,line=false}){
 if(!(line===true?lineLastAccessEnabled(env)&&memberBinding===null:lastAccessEnabled(env)&&typeof memberBinding==='string')||typeof waitUntil!=='function'||env.APP_NATIVE_SHARED_ROLE_ENABLED==='true'&&db?.sharedAuthorityEnabled!==true)return;
 try{const q=accessStatement(db,subject,memberBinding,now);if(q)waitUntil(Promise.resolve().then(()=>db.batch([q])).catch(()=>null));}catch{}
}
export function combineLastAccess(operation,accessSeconds){
 if(accessSeconds===null||accessSeconds===undefined)return {lastAccessAt:operation||null,lastAccessSource:operation?'operation':null};
 if(!Number.isSafeInteger(accessSeconds)||accessSeconds<=0||!Number.isFinite(new Date(accessSeconds*1000).getTime()))throw Error('invalid access timestamp');
 const access=new Date(accessSeconds*1000).toISOString();
 return operation&&Date.parse(operation)>Date.parse(access)?{lastAccessAt:operation,lastAccessSource:'operation'}:{lastAccessAt:access,lastAccessSource:'access'};
}
