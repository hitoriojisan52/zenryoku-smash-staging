'use strict';
// GEN129: offline normal-business candidate. Existing verified stage modules
// are reused. This generator has NO deploy method or live default entry.
const {prepareProductionSources,spec}=require('./app-native-production-target.cjs');
const fail=c=>{throw Error('PRODUCTION_NORMAL_NO_GO_'+c)};
function replace(s,a,b){if(typeof s!=='string'||s.split(a).length!==2)fail('SOURCE_DRIFT');return s.replace(a,b)}
function cut(s,a,b,replacement){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);if(i<0||j<=i||s.split(a).length!==2||s.split(b).length!==2)fail('SOURCE_DRIFT');return s.slice(0,i)+replacement+s.slice(j)}
const paths={worker:'business-stage-worker.mjs',auth:'auth-bff.mjs',live:'d1-live-transport.js',registration:'d1-registration-transport.js',marker:'business-stage-marker.sql',tabs:'rich-menu-tabs.mjs',messaging:'line-messaging.mjs'};
const base='d1-staging/app-native/';
function prepareNormalSources(input,read){
 const src=Object.fromEntries(Object.entries(paths).map(([k,p])=>[k,read(base+p)]));
 const g=prepareProductionSources(input,src),target=g.target;
 let worker=g.worker,auth=g.auth;
 worker=replace(worker,'async function handleBusinessStage(req,env,options={}){','export async function handleProductionBusiness(req,env,options={}){');
 // One fixed normal-runtime identity for the Worker, BFF, receipt and access observation.
 // Initial setup uses its independent existing generator and never receives this mode.
 const runtimeIdentity=replace(read(base+'runtime-identity.mjs'),'const NORMAL_TARGET=null;','const NORMAL_TARGET=Object.freeze('+JSON.stringify({origin:target.origin,revision:target.revision,loginChannelId:target.loginChannelId,fullLiffId:target.fullLiffId,messagingChannelId:target.messagingChannelId})+');');
 // The shared outer runtime keeps initialization disabled in production.
 // The retired setup implementation is also removed from auth independently.
 auth=cut(auth,"  if([P+'setup/status',P+'setup/admin',P+'setup/opening',P+'setup/lookup'].includes(path)){","  if([P+'schedule/delete-preview',","  if(path.startsWith(P+'setup/'))deny(404,'not_found');\n");
 auth=cut(auth," if(url.pathname==='/d1-app/setup/'){"," if(url.pathname!=='/d1-app/')"," if(url.pathname==='/d1-app/setup/')return json(404,{ok:false,error:'not_found'});\n");
 auth=replace(auth,"...(env.ZS_APP_STAGE_AUTH_ONLY==='true'&&m==null?{bootstrapFingerprint:await digest(s.sub)}:{}),","...");
 // Remove the two stage setup-only response fields as a unit, without
 // changing session binding, membership, or CSRF fields.
 auth=replace(auth,"...\n    ...(env.ZS_APP_STAGE_SETUP_ONLY==='true'&&env.ZS_APP_STAGE_AUTOMATED_PROVISION!=='true'&&setupEnabled(env)?{setupAvailable:(m?.active===1&&m?.is_admin===1)||(m==null&&eq(await digest(s.sub),env.PHASE39_BOOTSTRAP_SUB_SHA256))}:{})","...{}");
 // The BFF and last-access checks now use the same build identity. Keep the source export for existing offline callers.
 const lastAccess=read(base+'member-last-access.mjs');
 // Keep the existing OIDC callback flow, but remove bootstrap UI from its
 // landing page. Both direct setup paths are denied above.
 const start='<section id="bootstrapIdentity" hidden>',end='<a id="scheduleLink"';
 auth=cut(auth,start,end,'');
 auth=replace(auth,'document.getElementById("setupLink").hidden=j.data.setupAvailable!==true;','');
 const bootIf='if(/^[a-f0-9]{64}$/.test(j.data.bootstrapFingerprint||"")){document.getElementById("fingerprint").value=j.data.bootstrapFingerprint;document.getElementById("bootstrapIdentity").hidden=false;}';
 auth=replace(auth,bootIf,'');
 auth=cut(auth,'document.getElementById("copyFingerprint").addEventListener','logout.addEventListener','');
 if(!worker.includes("fetch:()=>reply(503")||!worker.includes("scheduled:()=>{throw Error('PRODUCTION_NOT_APPROVED')")||auth.includes('id="bootstrapIdentity"')||auth.includes('bootstrapFingerprint:'))fail('CLOSED_CANDIDATE');
 // All common modules importing the original path must use the SAME generated
 // production module instance as the Worker and BFF. No stage source rewrite.
 const messagingAlias="export * from './production-line-messaging.generated.mjs';\n";
 return Object.freeze({...g,worker,auth,lastAccess,runtimeIdentity,messagingAlias,releaseAllowed:false,deploymentAllowed:false});
}
function convertNormalAssets(g,assets){
 const out={...assets};
 for(const [key,source] of [['d1-live-transport.js','live'],['d1-registration-transport.js','registration']]){
  // legacyAssets adds the access signal and entry transport to these files.
  // Preserve those transformations; replace only the exact origin guard.
  const old="!location.hostname.startsWith('"+spec.stageWorker+".')||!location.hostname.endsWith('.workers.dev')";
  const next="location.origin!=="+JSON.stringify(g.target.origin);
  if(!g[source].includes(next)||g[source].includes(old))fail('SOURCE_DRIFT');
  out[key]=replace(out[key],old,next);
 }
 return out;
}
function prepareNormalAssets(input,read,assets){return convertNormalAssets(prepareNormalSources(input,read),assets)}
// Offline only: reuse exactly the existing friendship schema; never import the
// tournament entry business tables, seeds or migration runner for initial release.
function prepareInitialFriendshipSchema(){
 const {expectedEntrySchema}=require('./tournament-entry-deployment-witness.cjs');
 const table='app_entry_friendship';
 const names=[table,table+'_identity_change',table+'_withdraw'];
 const select=version=>expectedEntrySchema(version).filter(x=>names.includes(x[1]));
 const objects=select('current');
 if(objects.length!==3||JSON.stringify(objects)!==JSON.stringify(select('legacy'))||
    objects.some(x=>x[2]!== (x[0]==='table'?table:'members')||x[0]!== (x[1]===table?'table':'trigger'))||
    new Set(objects.map(x=>x[1])).size!==3)fail('FRIENDSHIP_SCHEMA_DRIFT');
 return {objects,sql:objects.map(x=>x[3]+';'),deploymentAllowed:false};
}
// Future initial release: named handlers for offline regression only. The
// existing closed package/transport does not call this generator. Its default
// fetch and scheduled exports remain closed even with fictional release flags.
function prepareInitialReleaseSources(input,read){
 const g=prepareNormalSources(input,read);
 const menu=require('./app-native-production-full-menu.cjs').prepareFullMenu(g.target,read(base+paths.tabs),read(base+paths.messaging),12);
 let worker=g.worker;
 worker=replace(worker,"import {PRODUCTION_NORMAL_RUNTIME} from './runtime-identity.mjs';",[
  "import {PRODUCTION_NORMAL_RUNTIME,runtimeIdentityMatches,runtimeRevisionMatches,runtimeProductionLineIdentityMatches,runtimeProductionNotificationIdentityMatches,runtimeProductionFollowScope} from './runtime-identity.mjs';",
  "import {friendshipObservationEnabled} from './line-friendship.mjs';",
  "export const initialReleaseReady=env=>{",
  " if(!PRODUCTION_NORMAL_RUNTIME||env?.ZS_APP_PRODUCTION_RELEASE_ENABLED!=='true'||!runtimeIdentityMatches(env.LINE_LOGIN_CHANNEL_ID,env.APP_NATIVE_BFF_ORIGIN)||!runtimeRevisionMatches(env.ZS_APP_PRODUCTION_REVISION)||env.APP_NATIVE_LIFF_ID!=="+JSON.stringify(g.target.fullLiffId)+"||env.APP_NATIVE_BFF_ENABLED!=='true'||env.APP_NATIVE_BUSINESS_ENABLED!=='true'||env.APP_NATIVE_LIFF_ENABLED!=='true'||env.ZS_APP_STAGE_MEMBER_ENABLED!=='true'||env.APP_NATIVE_SETUP_ENABLED!=='false'||env.ZS_APP_NATIVE_SYNTHETIC_ONLY==='true'||env.APP_NATIVE_DB||!env.APP_NATIVE_BFF_DB)return false;",
  " if(['ZS_APP_STAGE_AUTH_ONLY','ZS_APP_STAGE_SETUP_ONLY','ZS_APP_STAGE_AUTOMATED_PROVISION','ZS_APP_STAGE_CRON_ENABLED','ZS_APP_STAGE_MESSAGING_ENABLED','ZS_APP_PRODUCTION_INITIALIZATION_ENABLED','ZS_APP_PRODUCTION_SETUP_MODE','ZS_APP_PROD_INIT_FROM','ZS_APP_PROD_INIT_UNTIL','APP_NATIVE_PARTICIPANT_TALL_LIFF_ID','APP_NATIVE_NOTIFICATION_SEND_ENABLED','APP_NATIVE_NOTIFICATION_VALIDATION_DAY','APP_NATIVE_NOTIFICATION_GROUP_ID','APP_NATIVE_TOURNAMENT_ENTRY_FRIENDSHIP_BOT_ID'].some(k=>env[k]!==undefined))return false;",
  " if(Object.keys(env).some(k=>/^APP_NATIVE_TOURNAMENT_ENTRY.*ENABLED$/.test(k)&&env[k]!==undefined&&env[k]!=='false')||env.APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED!==undefined&&env.APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED!=='true')return false;",
  " if(['ZS_APP_PRODUCTION_MESSAGING_ENABLED','ZS_APP_PRODUCTION_MENU_ENABLED','ZS_APP_PRODUCTION_CRON_ENABLED','APP_NATIVE_NOTIFICATION_FOLLOW_SEND_ENABLED','APP_NATIVE_NOTIFICATION_APPLICATION_SEND_ENABLED','APP_NATIVE_LINE_FRIENDSHIP_OBSERVATION_ENABLED'].some(k=>env[k]!==undefined&&!['true','false'].includes(env[k])))return false;",
  " const line=env.ZS_APP_PRODUCTION_MESSAGING_ENABLED==='true';",
  " if(line&&(!runtimeProductionLineIdentityMatches(env)||!messagingReady(env)))return false;",
  " if(env.ZS_APP_PRODUCTION_MENU_ENABLED==='true'&&!line||env.APP_NATIVE_NOTIFICATION_APPLICATION_SEND_ENABLED==='true'&&!runtimeProductionNotificationIdentityMatches(env)||env.APP_NATIVE_NOTIFICATION_FOLLOW_SEND_ENABLED==='true'&&!runtimeProductionFollowScope(env))return false;",
  " if(env.APP_NATIVE_LINE_FRIENDSHIP_OBSERVATION_ENABLED==='true'&&!friendshipObservationEnabled({...env,APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED:'true'}))return false;",
  " return true;",
  "};"
 ].join("\n"));
 // Keep the existing ready/marker and auth guards. Replace only the old
 // closed-only capability rejection in this offline candidate, not in g.
 worker=cut(worker,"   // The existing closed production candidate must never mount initialization or external sends.","  const marker=await env.APP_NATIVE_BFF_DB.prepare(",[
  "   if(!initialReleaseReady(env))return reply(503,{ok:false,error:'production_not_approved'});",
  "   if(u.pathname==='/d1-app/setup/'||u.pathname.startsWith(P+'setup/'))return reply(404,{ok:false,error:'not_found'});",
  "  }",
  ""
 ].join("\n"));
 worker=replace(worker,"env=entryReleaseEnvironment(env);\n  }\n  if(u.pathname===LINE_WEBHOOK_PATH)","env={...entryReleaseEnvironment(env),APP_NATIVE_LINE_FRIENDSHIP_OBSERVATION_ENABLED:env.APP_NATIVE_LINE_FRIENDSHIP_OBSERVATION_ENABLED==='true'?'true':'false'};\n  }\n  if(u.pathname===LINE_WEBHOOK_PATH)");
 worker=replace(worker,"return await handleLineWebhook(req,env,options);","return await handleLineWebhook(req,{...env,APP_NATIVE_MEMBER_ENABLED:'true'},options);");
 worker=replace(worker,"{...env,ZS_APP_STAGE_AUTH_ONLY:'false',...(!PRODUCTION_NORMAL_RUNTIME?{ZS_APP_STAGE_AUTOMATED_PROVISION:'true'}:{}),","{...env,...(!PRODUCTION_NORMAL_RUNTIME?{ZS_APP_STAGE_AUTH_ONLY:'false',ZS_APP_STAGE_AUTOMATED_PROVISION:'true'}:{}),");
 worker=replace(worker,"  if(u.pathname===P+'health'&&req.method==='GET'&&!u.search){","  if(u.pathname===P+'health'&&req.method==='GET'&&!u.search){\n   if(env.APP_NATIVE_LINE_FRIENDSHIP_OBSERVATION_ENABLED==='true'){const f=await env.APP_NATIVE_BFF_DB.prepare(\"SELECT COUNT(*) AS n FROM sqlite_master WHERE name IN ('app_entry_friendship','app_entry_friendship_withdraw','app_entry_friendship_identity_change')\").first();if(f?.n!==3)return reply(503,{ok:false,error:'unavailable'});}");
 worker=replace(worker,"async function handleBusinessStageScheduled(controller,env,options={}){","export async function handleProductionScheduledCandidate(controller,env,options={}){");
 worker=cut(worker," env=entryReleaseEnvironment(env);\n if(env?.ZS_APP_STAGE_CRON_ENABLED"," const db=env.APP_NATIVE_BFF_DB;",[
  " if(env?.ZS_APP_PRODUCTION_CRON_ENABLED!=='true')return {ok:true,skipped:true};",
  " const noGo=()=>{throw Error('PRODUCTION_CRON_NO_GO');};",
  " if(!initialReleaseReady(env)||![BUSINESS_STAGE_CRON,BUSINESS_STAGE_NOTIFICATION_CRON].includes(controller?.cron))noGo();",
  " if(controller.cron===BUSINESS_STAGE_NOTIFICATION_CRON&&!runtimeProductionFollowScope(env))return {ok:true,skipped:true};",
  " env=entryReleaseEnvironment(env);",
  ""
 ].join("\n"));
 if(!worker.includes("fetch:()=>reply(503")||!worker.includes("scheduled:()=>{throw Error('PRODUCTION_NOT_APPROVED')"))fail('CLOSED_CANDIDATE');
 return Object.freeze({...g,...menu,worker,releaseAllowed:false,deploymentAllowed:false});
}
module.exports={prepareNormalSources,prepareNormalAssets,convertNormalAssets,prepareInitialFriendshipSchema,prepareInitialReleaseSources,paths,base};
