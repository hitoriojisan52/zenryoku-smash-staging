// Environment identity is fixed by the build, never selected by a request or binding.
// The existing stage gate is retained for stage and the separate initialization artifact.
const NORMAL_TARGET=null;
export const PRODUCTION_NORMAL_RUNTIME=NORMAL_TARGET!==null;
export function runtimeOriginMatches(origin){
 return typeof origin==='string'&&(PRODUCTION_NORMAL_RUNTIME?
  origin===NORMAL_TARGET.origin:
  /^https:\/\/zenryoku-smash-app-native-business-stage\.[a-z0-9-]+\.workers\.dev$/.test(origin));
}
export function runtimeIdentityMatches(clientId,origin){
 return clientId===(PRODUCTION_NORMAL_RUNTIME?NORMAL_TARGET.loginChannelId:'2012771887')&&runtimeOriginMatches(origin);
}
export function runtimeRevisionMatches(revision){
 return !PRODUCTION_NORMAL_RUNTIME||revision===NORMAL_TARGET.revision;
}

// The My Smash publication contract keeps the original stage identity exactly.
// A production build may only match its own pinned release and LINE channels;
// this predicate does not enable a release or replace the member/DB checks.
export function runtimeMySmashIdentityMatches(env){
 if(!PRODUCTION_NORMAL_RUNTIME)return env?.APP_NATIVE_LIFF_ID==='2012771887-50YzlwL5'&&env?.APP_NATIVE_MESSAGING_CHANNEL_ID==='2012782629';
 return runtimeProductionLineIdentityMatches(env);
}
// Shared fixed identity for future production LINE features, not activation.
export function runtimeProductionLineIdentityMatches(env){
 return PRODUCTION_NORMAL_RUNTIME&&env?.ZS_APP_PRODUCTION_RELEASE_ENABLED==='true'&&env.ZS_APP_PRODUCTION_MESSAGING_ENABLED==='true'&&env.APP_NATIVE_LIFF_ENABLED==='true'&&env.APP_NATIVE_BFF_ENABLED==='true'&&env.APP_NATIVE_BUSINESS_ENABLED==='true'&&runtimeIdentityMatches(env.LINE_LOGIN_CHANNEL_ID,env.APP_NATIVE_BFF_ORIGIN)&&runtimeRevisionMatches(env.ZS_APP_PRODUCTION_REVISION)&&env.APP_NATIVE_LIFF_ID===NORMAL_TARGET.fullLiffId&&env.APP_NATIVE_MESSAGING_CHANNEL_ID===NORMAL_TARGET.messagingChannelId&&env.APP_NATIVE_PARTICIPANT_TALL_LIFF_ID===undefined;
}

// Future ordinary production notification scope. Keep dated validation and
// unverified direct group destinations outside it; no flag is provisioned here.
export function runtimeProductionNotificationIdentityMatches(env){
 return runtimeProductionLineIdentityMatches(env)&&env.ZS_APP_STAGE_MEMBER_ENABLED==='true'&&env.APP_NATIVE_SETUP_ENABLED==='false'&&env.ZS_APP_STAGE_AUTH_ONLY===undefined&&env.ZS_APP_STAGE_SETUP_ONLY===undefined&&env.ZS_APP_STAGE_AUTOMATED_PROVISION===undefined&&env.APP_NATIVE_NOTIFICATION_ENABLED==='true'&&env.APP_NATIVE_NOTIFICATION_SEND_ENABLED===undefined&&env.APP_NATIVE_NOTIFICATION_VALIDATION_DAY===undefined&&env.APP_NATIVE_NOTIFICATION_GROUP_ID===undefined&&env.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED!=='true'&&/^U[0-9a-f]{32}$/i.test(env.APP_NATIVE_MESSAGING_BOT_ID||'')&&/^[a-f0-9]{32}$/i.test(env.APP_NATIVE_MESSAGING_SECRET||'')&&env.APP_NATIVE_MESSAGING_SECRET!==env.APP_NATIVE_LINE_CHANNEL_SECRET;
}
export function runtimeProductionFollowScope(env){
 return runtimeProductionNotificationIdentityMatches(env)&&env.ZS_APP_PRODUCTION_CRON_ENABLED==='true'&&env.APP_NATIVE_NOTIFICATION_FOLLOW_SEND_ENABLED==='true';
}

// Read-only dashboard projection. Identity is fixed by the built module, not a
// caller-supplied environment label. A mismatched production binding stays unknown.
export function runtimeStatusEnvironment(env){
 if(PRODUCTION_NORMAL_RUNTIME){
  return env?.ZS_APP_PRODUCTION_RELEASE_ENABLED==='true'&&runtimeIdentityMatches(env.LINE_LOGIN_CHANNEL_ID,env.APP_NATIVE_BFF_ORIGIN)&&runtimeRevisionMatches(env.ZS_APP_PRODUCTION_REVISION)&&env.APP_NATIVE_LIFF_ID===NORMAL_TARGET.fullLiffId&&env.APP_NATIVE_SETUP_ENABLED==='false'&&env.ZS_APP_STAGE_SETUP_ONLY===undefined&&env.ZS_APP_STAGE_AUTOMATED_PROVISION===undefined?'production':'unknown';
 }
 return env?.ZS_APP_STAGE_AUTOMATED_PROVISION==='true'&&env.ZS_APP_STAGE_SETUP_ONLY==='true'&&runtimeIdentityMatches(env.LINE_LOGIN_CHANNEL_ID,env.APP_NATIVE_BFF_ORIGIN)&&env.ZS_APP_PRODUCTION_RELEASE_ENABLED===undefined?'stage':'unknown';
}
export function runtimeStatusCronEnabled(env){
 return PRODUCTION_NORMAL_RUNTIME?runtimeStatusEnvironment(env)==='production'&&env.ZS_APP_PRODUCTION_CRON_ENABLED==='true':env?.ZS_APP_STAGE_CRON_ENABLED==='true'&&env.ZS_APP_PRODUCTION_RELEASE_ENABLED===undefined;
}
