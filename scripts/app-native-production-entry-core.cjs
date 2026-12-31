'use strict';
// #731 REV4 production core, offline named-source candidate only.
// This is NOT selected by the existing package builder or a live runner.
// Preserve the existing closed and ordinary production source generators.
const {prepareInitialReleaseSources,base}=require('./app-native-production-normal.cjs');
const fail=()=>{throw Error('PRODUCTION_ENTRY_CORE_NO_GO_SOURCE_DRIFT')};
function replace(s,a,b){if(typeof s!=='string'||s.split(a).length!==2)fail();return s.replace(a,b)}
function prepareOfflineEntryCoreSources(input,read){
 const g=prepareInitialReleaseSources(input,read);
 // The only candidate opt-in is an exact build identity + core flag pair.
 // No stage exception, menu, sends or rewards can enter this intermediate mode.
 const corePredicate=[
  'export function productionEntryCoreReady(env){',
  " return runtimeProductionLineIdentityMatches(env)&&env.ZS_APP_STAGE_MEMBER_ENABLED==='true'&&env.APP_NATIVE_SETUP_ENABLED==='false'&&env.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED==='true'&&env.APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED==='false'&&",
  " !['ZS_APP_STAGE_AUTH_ONLY','ZS_APP_STAGE_SETUP_ONLY','ZS_APP_STAGE_AUTOMATED_PROVISION','ZS_APP_STAGE_CRON_ENABLED','ZS_APP_STAGE_MESSAGING_ENABLED','ZS_APP_PRODUCTION_INITIALIZATION_ENABLED','ZS_APP_PRODUCTION_SETUP_MODE','ZS_APP_PROD_INIT_FROM','ZS_APP_PROD_INIT_UNTIL','APP_NATIVE_TOURNAMENT_ENTRY_FRIENDSHIP_BOT_ID'].some(k=>env[k]!==undefined)&&env.ZS_APP_NATIVE_SYNTHETIC_ONLY!=='true'&&!env.APP_NATIVE_DB&&!!env.APP_NATIVE_BFF_DB&&",
  " Object.keys(env).every(k=>!/^APP_NATIVE_TOURNAMENT_ENTRY.*ENABLED$/.test(k)||k==='APP_NATIVE_TOURNAMENT_ENTRY_ENABLED'||env[k]===undefined||env[k]==='false');",
  '}'
 ].join('\n');
 let runtimeIdentity=replace(g.runtimeIdentity,"&&env.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED!=='true'&&","&&(env.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED!=='true'||productionEntryCoreReady(env))&&")+'\n'+corePredicate+'\n';
 let worker=replace(g.worker,'runtimeProductionFollowScope} from','runtimeProductionFollowScope,productionEntryCoreReady} from');
 const oldFence="if(Object.keys(env).some(k=>/^APP_NATIVE_TOURNAMENT_ENTRY.*ENABLED$/.test(k)&&env[k]!==undefined&&env[k]!=='false')||env.APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED!==undefined&&env.APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED!=='true')return false;";
 worker=replace(worker,oldFence,"if(!productionEntryCoreReady(env)&&(Object.keys(env).some(k=>/^APP_NATIVE_TOURNAMENT_ENTRY.*ENABLED$/.test(k)&&env[k]!==undefined&&env[k]!=='false')||env.APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED!==undefined&&env.APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED!=='true'))return false;");
 worker=replace(worker,"friendshipObservationEnabled({...env,APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED:'true'})","friendshipObservationEnabled(productionEntryCoreReady(env)?env:{...env,APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED:'true'})");
 worker=replace(worker,"\n  {\n   if(liffOnly&&env.ZS_APP_STAGE_MEMBER_ENABLED","\n  if(!productionEntryCoreReady(env)){\n   if(liffOnly&&env.ZS_APP_STAGE_MEMBER_ENABLED");
 worker=replace(worker,"['list','profiles','profile','rank','notice','tournament','duty','application','lookup','export','history','document-read','document-save','document-manifest','document-chunk','upload-begin','upload-chunk','upload-verify','upload-seal','upload-status','upload-cancel','association-list','association-detail']","['list','profiles','profile','rank','tournament','application','lookup','export','document-read','document-save','association-list','association-detail']");
 // Keep the existing ordinary LINE/notification/friendship paths working
 // under the exact core mode, while new menu and notification flags are off.
 let menus="import {productionEntryCoreReady} from './runtime-identity.mjs';\n"+replace(g.menus,"env.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED!=='true'&&env.APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED!=='true'","(env.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED!=='true'||productionEntryCoreReady(env))&&env.APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED!=='true'");
 let friendship=replace(read(base+'line-friendship.mjs'),"PRODUCTION_NORMAL_RUNTIME,runtimeProductionLineIdentityMatches}","PRODUCTION_NORMAL_RUNTIME,runtimeProductionLineIdentityMatches,productionEntryCoreReady}");
 friendship=replace(friendship,"runtimeProductionLineIdentityMatches(env)&&!enabled(env)&&env.APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED==='true'","runtimeProductionLineIdentityMatches(env)&&((!enabled(env)&&env.APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED==='true')||productionEntryCoreReady(env))");
 // Explicit endpoint allowlist at both outer and authenticated BFF boundaries.
 // Keep the original route objects, roles, session fences and receipt lookup.
 let auth=replace(g.auth,"PRODUCTION_NORMAL_RUNTIME,runtimeIdentityMatches}","PRODUCTION_NORMAL_RUNTIME,runtimeIdentityMatches,productionEntryCoreReady}");
 auth=replace(auth,"import {entryRoutes,entryEnabled,entryRole,","import {entryRoutes,entryEnabled as rawEntryEnabled,entryRole,");
 auth=replace(auth,"import {observeEntryLiff,sendFreeEntryNotice}","const entryEnabled=(env,c)=>productionEntryCoreReady(env)&&rawEntryEnabled(env,c);\nimport {observeEntryLiff,sendFreeEntryNotice}");
 auth=replace(auth,"if(entryRoute&&!entryEnabled(env,c))deny(404,'not_found');","if(entryRoute&&(!entryEnabled(env,c)||!['list','profiles','profile','rank','tournament','application','lookup','export','document-read','document-save','association-list','association-detail'].includes(entryRoute.name)))deny(404,'not_found');");
 auth=replace(auth,"if(entryRoute?.name==='lookup'&&['profile','rank'].includes(body.kind))","if(entryRoute?.name==='lookup'&&!['profile','tournament','application','rank','document'].includes(body.kind))deny(body.kind==='notice'?404:400,body.kind==='notice'?'not_found':'invalid_input');\n  if(entryRoute?.name==='lookup'&&['profile','rank'].includes(body.kind))");
 auth=replace(auth,"entryTitlesEnabled:entryEnabled(env,c)","entryTitlesEnabled:false");
 auth=replace(auth,"const entryDutyIntegrated=(env,c)=>entryEnabled(env,c)&&tournamentEnabled(env,c);","const entryDutyIntegrated=()=>false;");
 // Old authenticated history URLs remain usable as navigation, not history
 // access. Canonicalize only the previously valid history selector, preserving
 // returnTo=smash and the existing session/active-member checks.
 let navigation=replace(read(base+'tournament-entry-navigation.mjs'),"if(views.length)args.set('view',views[0]);","if(views.length&&views[0]!=='history')args.set('view',views[0]);");
 auth=replace(auth,"if(selection.management&&m.is_admin!==1)deny(403,'forbidden');","if(new URLSearchParams(url.search).get('view')==='history')return redirect(selection.path);\n   if(selection.management&&m.is_admin!==1)deny(403,'forbidden');");
 // Do not change stored categories or audit data. Disable the automatic event
 // rank basis in BOTH read and manual-rank transaction guards; manual ranks
 // retain their original version/basis semantics. Do not expose notice settings.
 let entryNative=replace(read(base+'tournament-entry-native.mjs'),"const rankWhere="+String.fromCharCode(96)+"a.status='approved'","const rankWhere="+String.fromCharCode(96)+"0 AND a.status='approved'");
 entryNative=replace(entryNative,"SELECT target,enabled,version FROM app_entry_notice_settings WHERE target='global' OR EXISTS(SELECT 1 FROM members m WHERE m.active=1 AND m.is_admin=1 AND target='admin:'||m.member_id) LIMIT 1002","SELECT NULL AS target,0 AS enabled,0 AS version WHERE 0");
 entryNative=replace(entryNative," const notices=new Map(noticeSettings.map(r=>[r.target,{enabled:r.enabled===1,version:r.version}]));\n","");
 entryNative=replace(entryNative,"return {entryNotice:notices.get('global')??{enabled:true,version:0},members:members.map(m=>({...(m.is_admin===1?{entryNotice:notices.get('admin:'+m.member_id)??{enabled:false,version:0}}:{}),","return {members:members.map(m=>({");
 if(!worker.includes("fetch:()=>reply(503")||!worker.includes("scheduled:()=>{throw Error('PRODUCTION_NOT_APPROVED')"))fail();
 return Object.freeze({...g,worker,auth,menus,runtimeIdentity,friendship,navigation,entryNative,releaseAllowed:false,deploymentAllowed:false});
}
module.exports={prepareOfflineEntryCoreSources};

