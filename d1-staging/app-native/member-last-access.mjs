/* Optional foreground access observation. Not an authentication or business audit
 * source. No token, subject, screen name or request data is stored. */
export const ACCESS_INTERVAL_SECONDS=300;
export const lastAccessEnabled=env=>env?.APP_NATIVE_LAST_ACCESS_ENABLED==='true'&&env.ZS_APP_STAGE_SCHEDULE_UI==='true'&&env.APP_NATIVE_MEMBER_ENABLED==='true'&&env.APP_NATIVE_BUSINESS_ENABLED==='true'&&/^https:\/\/zenryoku-smash-app-native-business-stage\.[a-z0-9-]+\.workers\.dev$/.test(env.APP_NATIVE_BFF_ORIGIN||'');
export const lastAccessSql="INSERT INTO app_member_last_access(member_id,last_access_at) SELECT member_id,? FROM members WHERE line_user_id=? AND active=1 AND (? IS NULL OR member_id=?) ON CONFLICT(member_id) DO UPDATE SET last_access_at=excluded.last_access_at WHERE excluded.last_access_at>=app_member_last_access.last_access_at+300";
export function accessStatement(db,subject,memberBinding,now){
 if(typeof subject!=='string'||!/^U[0-9a-f]{32}$/.test(subject)||memberBinding!==null&&(typeof memberBinding!=='string'||!/^[A-Za-z0-9_-]{3,100}$/.test(memberBinding))||!(now instanceof Date)||!Number.isSafeInteger(Math.floor(now.getTime()/1000))||now.getTime()<=0)return null;
 return db.prepare(lastAccessSql).bind(Math.floor(now.getTime()/1000),subject,memberBinding,memberBinding);
}
// BFF supplies its existing session-fenced DB; the LINE caller supplies a
// verified, fresh signed user event and the DB. Failure must not affect reply.
export function queueLastAccess(env,{db,subject,memberBinding,now,waitUntil}){
 if(!lastAccessEnabled(env)||typeof waitUntil!=='function')return;
 try{const q=accessStatement(db,subject,memberBinding,now);if(q)waitUntil(Promise.resolve().then(()=>db.batch([q])).catch(()=>null));}catch{}
}
export function combineLastAccess(operation,accessSeconds){
 if(accessSeconds===null||accessSeconds===undefined)return {lastAccessAt:operation||null,lastAccessSource:operation?'operation':null};
 if(!Number.isSafeInteger(accessSeconds)||accessSeconds<=0||!Number.isFinite(new Date(accessSeconds*1000).getTime()))throw Error('invalid access timestamp');
 const access=new Date(accessSeconds*1000).toISOString();
 return operation&&Date.parse(operation)>Date.parse(access)?{lastAccessAt:operation,lastAccessSource:'operation'}:{lastAccessAt:access,lastAccessSource:'access'};
}
