'use strict';
// #1221 V16/V17 production-only candidate. No executable remote entrypoint.
// Keep the established production generator and closed default. A later,
// separately approved deployment must explicitly select activate or rollback.
const {preparePublicSources}=require('./app-native-miniapp-public-auth-offline.cjs');
const {activeMarker,legacyMarker}=require('./app-native-production-menu-v4-release-policy.cjs');
const fail=()=>{throw Error('PRODUCTION_V4_SYNC_NO_GO_SOURCE')};
const once=(s,a,b)=>{if(typeof s!=='string'||s.split(a).length!==2)fail();return s.replace(a,b)};
function prepareProductionV4Sources(input,read,activationAt,active){
 if(typeof active!=='boolean'||input?.origin!=='https://zenryoku-smash-app-prd.zensuma.workers.dev'||input.loginChannelId!=='2012934945'||input.fullLiffId!=='2012934945-MPGHJQwN'||input.messagingChannelId!=='2012596717')fail();
 const g=preparePublicSources(input,read,activationAt);
 if(g.releaseAllowed!==false||g.deploymentAllowed!==false)fail();
 let menus=g.menus;
 menus=once(menus,"import {mayDiscoverMySmash} from './my-smash-read.mjs';",[
 "import {mayDiscoverMySmash,mySmashMemberPublicEnabled} from './my-smash-read.mjs';",
 "import {inspectV4} from './rich-menu-v4-publication.mjs';",
 "import {v4Selection} from './rich-menu-v4.mjs';",
 "import {PRODUCTION_NORMAL_RUNTIME} from './runtime-identity.mjs';"
 ].join('\n'));
 menus=once(menus,"const subjectOk=s=>typeof s==='string'&&/^U[0-9a-f]{32}$/i.test(s);",[
 "const subjectOk=s=>typeof s==='string'&&/^U[0-9a-f]{32}$/i.test(s);",
 "const PRODUCTION_V4_ACTIVE="+String(active)+";",
 "export const productionV4Enabled=env=>PRODUCTION_NORMAL_RUNTIME&&menuReady(env)&&env.ZS_APP_PRODUCTION_RELEASE_ENABLED==='true'&&env.ZS_APP_PRODUCTION_CRON_ENABLED==='true'&&env.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED==='true'&&env.APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED==='true'&&env.APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED==='true';",
 "export const productionV4CatalogActive=env=>PRODUCTION_V4_ACTIVE&&productionV4Enabled(env)&&env.ZS_APP_PRODUCTION_MINIAPP_LINK_ENABLED==='true'&&mySmashMemberPublicEnabled(env);",
 "export const productionV4Postback=data=>/^zs-prd-v(?:16|17):(?:idle|(?:member|manager|admin)-[hn]-(?:member-[0-4]|manager|admin))$/.test(data||'');"
 ].join('\n'));
 // Reuse exact legacy discovery with the already read provider snapshots.
 // Partial, extra, malformed, or incorrect environment catalogs fail closed.
 menus=once(menus,"async function imageReady(",[
 "async function discoverV4Pair(token,fetcher){",
 " const menus=(await menuApi(token,'/richmenu/list',{fetcher}))?.richmenus,aliases=(await menuApi(token,'/richmenu/alias/list',{fetcher}))?.aliases;",
 " if(!Array.isArray(menus)||!Array.isArray(aliases))fail();",
 " const pair=inspectV4({environment:'production',full:TARGET.full,profilePublic:true,gachaPublic:true,menus,aliases});",
 " if(!pair.pairReady||pair.known.size!==48||aliases.filter(a=>/^zs-prd-v(?:16|17)-/.test(a.richMenuAliasId)).length!==48)throw Error("+JSON.stringify(active?activeMarker:legacyMarker)+");",
 " const oldMenus=menus.filter(x=>!pair.known.has(x.richMenuId)),oldAliases=aliases.filter(x=>!pair.known.has(x.richMenuId));",
 " const cached=async(u,o)=>{if(o?.method!=='GET')fail();if(u==='https://api.line.me/v2/bot/richmenu/list')return Response.json({richmenus:oldMenus});if(u==='https://api.line.me/v2/bot/richmenu/alias/list')return Response.json({aliases:oldAliases});fail();};",
 " const legacy=await discoverProductionCatalog(token,cached,{rev4:true});",
 " if(legacy.ids.length!==73||legacy.ids.length!==oldMenus.length||oldAliases.length!==73)fail();",
 " return {...legacy,pair};",
 "}",
 "async function imageReady("
 ].join('\n'));
 const start="export async function syncMenu(";
 if(menus.split(start).length!==2||!menus.endsWith('}\n'))fail();
 menus=menus.slice(0,menus.indexOf(start))+[
 "export async function syncMenu(token,db,sub,fetcher=fetch,known=null,pinAuthorityEnabled=false,tallId=null,{smashEnabled=false,smashMemberPublic=false,preserveTab=false,entryMenuState=null,linkedOnly=false,requireEntryReady=false,requireRev4Ready=false,v4Active=false}={}){",
 " if(!subjectOk(sub)||known!==null||tallId!==null||typeof requireRev4Ready!=='boolean'||typeof requireEntryReady!=='boolean'||typeof v4Active!=='boolean'||v4Active&&(!PRODUCTION_V4_ACTIVE||!requireRev4Ready||!smashEnabled||!smashMemberPublic)||(requireRev4Ready?typeof entryMenuState!=='function':entryMenuState!==null||requireEntryReady))fail();",
 " const rev4=requireRev4Ready,catalog=rev4?await discoverV4Pair(token,fetcher):await discoverProductionCatalog(token,fetcher,{rev4}),current=await linkedMenu(token,sub,fetcher);",
 " if(current!==null&&!catalog.ids.includes(current)&&!catalog.pair?.known.has(current)){if(linkedOnly)return 'preserved_unknown';fail();}",
 " if(linkedOnly&&current===null)return 'unlinked';",
 " const mode=rev4?await entryMenuState():null;if(rev4&&typeof mode!=='boolean')fail();",
 " const selected=rev4?catalog.catalogs[mode?15:14]:catalog.tabs;",
 " const role=await desiredMenu(db,sub,pinAuthorityEnabled),hidden=!!(role!=='registration'&&smashEnabled&&await mayDiscoverMySmash(db,sub,smashMemberPublic));",
 " const currentKey=catalog.pair?.known.get(current)??Object.values(catalog.catalogs).flatMap(d=>Object.entries(d)).find(([,id])=>id===current)?.[0];",
 " const candidate=v4Active&&current!==null?catalog.pair.selected.find(c=>c.tournament===mode):null;",
 " if(v4Active&&current!==null&&!candidate?.ready)fail();",
 " const wanted=role==='registration'?catalog.registration:candidate?candidate.ids[v4Selection(candidate.def,{role,hidden,previous:preserveTab?currentKey:undefined})]:selected[preserveTab&&tabbedAllowed(currentKey,role,hidden)?currentKey:tabKey(role,hidden)];",
 " if(!idOk(wanted))fail();await imageReady(token,wanted,fetcher);",
 " const stable=async()=> (!rev4||await entryMenuState()===mode)&&await desiredMenu(db,sub,pinAuthorityEnabled)===role&&(!smashEnabled||role==='registration'||await mayDiscoverMySmash(db,sub,smashMemberPublic)===hidden);",
 " if(!await stable()||rev4&&await linkedMenu(token,sub,fetcher)!==current)return 'changed_during_sync';if(current===wanted)return 'unchanged';",
 " await menuApi(token,'/user/'+sub+'/richmenu/'+wanted,{method:'POST',fetcher});",
 " if(await linkedMenu(token,sub,fetcher)!==wanted)fail();",
 " return await stable()?'linked':'changed_during_sync';",
 "}"
 ].join('\n')+'\n';
 let messaging=g.messaging;
 messaging=once(messaging,"import {stageV4Enabled,stageV4CatalogActive,stageA48CatalogActive,stageCatalogEpoch,stageV4Postback,syncStageV4Menu} from './stage-rich-menu-v4-sync.mjs';","import {productionV4Enabled,productionV4CatalogActive,productionV4Postback} from './production-rich-menu.generated.mjs';");
 messaging=once(messaging,"  const v4=stageV4Enabled(env,entryMenuValidation);\n","");
 messaging=once(messaging,"  if(v4)await syncStageV4Menu(token,db,sub,provider,developerPinEnabled(env),participantTallId(env),menuOptions);\n  else await syncMenu","  await syncMenu");
 messaging=once(messaging,"return v4?syncStageV4Menu(token,db,sub,fetcher,developerPinEnabled(env),participantTallId(env),menuOptions):syncMenu","return syncMenu");
 // Drop stage-only A48 options from production; keep V16/V17 epoch exactly.
 messaging=once(messaging,',a48Active:stageA48CatalogActive(env,entryMenuValidation)','');
 messaging=once(messaging,',a48Active:stageA48CatalogActive(env)','');
 messaging=once(messaging,'stageCatalogEpoch:v4?stageCatalogEpoch(env):null','stageCatalogEpoch:v4?Number(stageV4CatalogActive(env)):null');
 messaging=messaging.replaceAll('stageV4Enabled','productionV4Enabled').replaceAll('stageV4CatalogActive','productionV4CatalogActive').replaceAll('stageV4Postback','productionV4Postback');
 if(messaging.includes('syncStageV4Menu')||messaging.includes('stage-rich-menu-v4-sync.mjs')||messaging.includes('stageA48CatalogActive')||messaging.includes('a48Active:')||!messaging.includes('stageCatalogEpoch:v4?Number(productionV4CatalogActive(env)):null'))fail();
 return Object.freeze({...g,menus,messaging,v4Active:active,releaseAllowed:false,deploymentAllowed:false,publicationAllowed:false});
}
module.exports={prepareProductionV4Sources};
