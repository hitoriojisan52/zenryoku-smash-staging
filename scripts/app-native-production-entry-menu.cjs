'use strict';
// #731 offline REV4 menu runtime candidate. Never selected by a live package.
// Reuse V12 production generation, the canonical V14/V15 tab layouts, and
// the existing shared bounded sync/lease. No registration or live transport.
const {prepareOfflineEntryCoreSources}=require('./app-native-production-entry-core.cjs');
const {base}=require('./app-native-production-normal.cjs');
const fail=()=>{throw Error('PRODUCTION_ENTRY_MENU_NO_GO_SOURCE_DRIFT')};
function replace(s,a,b){if(typeof s!=='string'||s.split(a).length!==2)fail();return s.replace(a,b)}
function cut(s,a,b,next){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);if(i<0||j<=i||s.split(a).length!==2||s.split(b).length!==2)fail();return s.slice(0,i)+next+s.slice(j)}
function prepareEntryCatalogSources(g,raw){
 // Preserve V12 byte-for-byte definitions; reinsert only the exact REV4
 // layout from stage and keep the already deployed production Full LIFF.
 const start='  // V13 is the new open catalog candidate.',end='  out[key]=[...header,...body];';
 const i=raw.indexOf(start),j=raw.indexOf(end);
 if(i<0||j<=i||raw.split(start).length!==2||raw.split(end).length!==2)fail();
 let tabs=replace(g.tabs,'if(version!==12||tall!==null||full!==','if(![12,14,15].includes(version)||tall!==null||full!==');
 tabs=replace(tabs,end,raw.slice(i,j)+end);
 let menus=g.menus;
 menus=replace(menus,'export function productionMenuDefinitions(){','export function productionMenuDefinitions(version=12){');
 menus=replace(menus,'tabbedDefinitions(TARGET.full,null,12)','tabbedDefinitions(TARGET.full,null,version)');
 // Share exact V12/V14/V15 discovery with the recovery/registration runner.
 const discovery=[
  "export async function discoverProductionCatalog(token,fetcher=fetch,{rev4=false}={}){",
  " if(typeof rev4!=='boolean')fail();const versions=rev4?[12,14,15]:[12],defs=productionMenuDefinitions(12);",
  " const expected=new Map([[defs.registration.name,{key:'registration',version:0,d:defs.registration}]]);",
  " for(const version of versions)for(const [key,d] of Object.entries(productionMenuDefinitions(version).tabs)){if(expected.has(d.name))fail();expected.set(d.name,{key,version,d});}",
  " const v=await menuApi(token,'/richmenu/list',{fetcher});if(!Array.isArray(v?.richmenus)||v.richmenus.length>1000)fail();",
  " const catalogs=Object.fromEntries(versions.map(x=>[x,{}])),ids=new Set();let registration=null;",
  " for(const record of v.richmenus){const e=expected.get(record?.name);if(!e)continue;const {richMenuId,...body}=record;if(!idOk(richMenuId)||ids.has(richMenuId)||!same(body,e.d))fail();if(e.version===0){if(registration)fail();registration=richMenuId;}else{if(Object.hasOwn(catalogs[e.version],e.key))fail();catalogs[e.version][e.key]=richMenuId;}ids.add(richMenuId);}",
  " if(ids.size!==expected.size||!registration)fail();",
  " const aliases=(await menuApi(token,'/richmenu/alias/list',{fetcher}))?.aliases;",
  " if(!versions.every(version=>tabbedAliasMatches(catalogs[version],aliases,version))||!aliases.some(a=>a.richMenuAliasId===registrationAlias&&a.richMenuId===registration))fail();",
  " return {registration,tabs:catalogs[12],catalogs,ids:[...ids]};",
  "}"
 ].join('\n')+'\n';
 menus=cut(menus,'export async function discoverProductionCatalog(','async function imageReady(',discovery);
 return Object.freeze({tabs,menus});
}
function prepareOfflineEntryMenuSources(input,read){
 const g=prepareOfflineEntryCoreSources(input,read);
 const flags=['APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED','APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED'];
 const pair="const productionEntryMenuPair=env=>"+JSON.stringify(flags)+".every(k=>env?.[k]==='true')&&env.ZS_APP_PRODUCTION_MENU_ENABLED==='true'&&env.ZS_APP_PRODUCTION_CRON_ENABLED==='true';\n";
 let runtimeIdentity=replace(g.runtimeIdentity,"||k==='APP_NATIVE_TOURNAMENT_ENTRY_ENABLED'||env[k]===undefined||env[k]==='false');","||k==='APP_NATIVE_TOURNAMENT_ENTRY_ENABLED'||productionEntryMenuPair(env)&&"+JSON.stringify(flags)+".includes(k)||env[k]===undefined||env[k]==='false');");
 runtimeIdentity+='\n'+pair+"export const productionEntryMenuReady=env=>productionEntryCoreReady(env)&&productionEntryMenuPair(env);\n";
 let {tabs,menus}=prepareEntryCatalogSources(g,read(base+'rich-menu-tabs.mjs'));
 menus=replace(menus,'import {productionEntryCoreReady} from','import {productionEntryCoreReady,productionEntryMenuReady} from');
 menus=replace(menus,"&&env.APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED!=='true'&&","&&(env.APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED!=='true'||productionEntryMenuReady(env))&&");
 const syncStart='export async function syncMenu(';
 if(menus.split(syncStart).length!==2||!menus.endsWith('}\n'))fail();
 const sync=[
  "export async function syncMenu(token,db,sub,fetcher=fetch,known=null,pinAuthorityEnabled=false,tallId=null,{smashEnabled=false,smashMemberPublic=false,preserveTab=false,entryMenuState=null,linkedOnly=false,requireEntryReady=false,requireRev4Ready=false}={}){",
  " if(!subjectOk(sub)||known!==null||tallId!==null||typeof requireRev4Ready!=='boolean'||typeof requireEntryReady!=='boolean'||(requireRev4Ready?typeof entryMenuState!=='function':entryMenuState!==null||requireEntryReady))fail();",
  " const rev4=requireRev4Ready,catalog=await discoverProductionCatalog(token,fetcher,{rev4}),current=await linkedMenu(token,sub,fetcher);",
  " if(current!==null&&!catalog.ids.includes(current)){if(linkedOnly)return 'preserved_unknown';fail();}",
  " if(linkedOnly&&current===null)return 'unlinked';",
  " const mode=rev4?await entryMenuState():null;if(rev4&&typeof mode!=='boolean')fail();",
  " const selected=rev4?catalog.catalogs[mode?15:14]:catalog.tabs;",
  " const role=await desiredMenu(db,sub,pinAuthorityEnabled),hidden=!!(role!=='registration'&&smashEnabled&&await mayDiscoverMySmash(db,sub,smashMemberPublic));",
  " const currentKey=Object.values(catalog.catalogs).flatMap(d=>Object.entries(d)).find(([,id])=>id===current)?.[0];",
  " const wanted=role==='registration'?catalog.registration:selected[preserveTab&&tabbedAllowed(currentKey,role,hidden)?currentKey:tabKey(role,hidden)];",
  " if(!idOk(wanted))fail();await imageReady(token,wanted,fetcher);",
  " const stable=async()=> (!rev4||await entryMenuState()===mode)&&await desiredMenu(db,sub,pinAuthorityEnabled)===role&&(!smashEnabled||role==='registration'||await mayDiscoverMySmash(db,sub,smashMemberPublic)===hidden);",
  " if(!await stable())return 'changed_during_sync';if(current===wanted)return 'unchanged';",
  " if(rev4&&await linkedMenu(token,sub,fetcher)!==current)return 'changed_during_sync';",
  " await menuApi(token,'/user/'+sub+'/richmenu/'+wanted,{method:'POST',fetcher});",
  " if(await linkedMenu(token,sub,fetcher)!==wanted)fail();",
  " return await stable()?'linked':'changed_during_sync';",
  "}"
 ].join('\n')+'\n';
 menus=menus.slice(0,menus.indexOf(syncStart))+sync;
 const messaging=replace(g.messaging,'^zs-prd-v12:','^zs-prd-v(?:12|14|15):');
 let worker=replace(g.worker,'runtimeProductionFollowScope,productionEntryCoreReady} from','runtimeProductionFollowScope,productionEntryCoreReady,productionEntryMenuReady} from');
 worker=replace(worker,'const stageMenu=false;\n if(stageMenu)options=','const stageMenu=controller?.cron===ENTRY_MENU_CRON&&productionEntryMenuReady(env);\n if(stageMenu)options=');
 worker=replace(worker,'![BUSINESS_STAGE_CRON,BUSINESS_STAGE_NOTIFICATION_CRON].includes(controller?.cron)','![BUSINESS_STAGE_CRON,BUSINESS_STAGE_NOTIFICATION_CRON,...(productionEntryMenuReady(env)?[ENTRY_MENU_CRON]:[])].includes(controller?.cron)');
 worker=replace(worker,"if(controller.cron===BUSINESS_STAGE_NOTIFICATION_CRON&&!runtimeProductionFollowScope(env))return {ok:true,skipped:true};\n env=entryReleaseEnvironment(env);","if(controller.cron===BUSINESS_STAGE_NOTIFICATION_CRON&&!runtimeProductionFollowScope(env))return {ok:true,skipped:true};\n if(!stageMenu)env={...entryReleaseEnvironment(env),APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED:'false',APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED:'false'};");
 worker=replace(worker,"if(controller.cron===ENTRY_MENU_CRON){if(!stageMenu&&entryReleasePaused(env,options)||env.ZS_APP_STAGE_MEMBER_ENABLED!=='true'||!messagingReady(env)||!entryMenuSyncEnabled(env))noGo();return runEntryMenuSync(env,{clock,fetchImpl,probeOnly:options.entryMenuIdleProbe===true});}","if(controller.cron===ENTRY_MENU_CRON){if(!stageMenu||!productionEntryMenuReady(env)||!messagingReady(env)||!entryMenuSyncEnabled(env))noGo();return runEntryMenuSync({...env,APP_NATIVE_MEMBER_ENABLED:'true'},{clock,fetchImpl,probeOnly:options.entryMenuIdleProbe===true});}");
 if(!worker.includes("fetch:()=>reply(503")||!worker.includes("scheduled:()=>{throw Error('PRODUCTION_NOT_APPROVED')"))fail();
 return Object.freeze({...g,worker,runtimeIdentity,tabs,menus,messaging,releaseAllowed:false,deploymentAllowed:false});
}
module.exports={prepareOfflineEntryMenuSources,prepareEntryCatalogSources};
