// #1221 V16/V17 are already registered and all 48 images were verified by
// #1242. This adapter is for the existing, separately approved validation bot
// only; it cannot enable production or change membership/authentication.
import {PRODUCTION_NORMAL_RUNTIME,runtimeIdentityMatches} from './runtime-identity.mjs';
import {menuReady,STAGE_LIFF,menuApi,discoverCatalog,syncMenu,linkedMenu,desiredMenu,tabbedAliasMatches,registrationSkyAlias} from './rich-menu.mjs';
import {inspectV4} from './rich-menu-v4-publication.mjs';
import {v4Selection} from './rich-menu-v4.mjs';
import {inspectA48,selectA48} from './rich-menu-a48-publication.mjs';
import {tabbedAllowed,tabKey} from './rich-menu-tabs.mjs';
import {mayDiscoverMySmash,mySmashMemberPublicEnabled} from './my-smash-read.mjs';
const fail=()=>{throw Error('STAGE_V4_MENU_NO_GO');};
const idOk=x=>typeof x==='string'&&/^richmenu-[0-9a-f]{32}$/i.test(x);
// Explicit stage identity, existing program/publication and synchronization
// gates. The build's PRODUCTION_NORMAL_RUNTIME cannot be set by a request.
export function stageV4Enabled(env,stageMenuValidation=false){
 return !PRODUCTION_NORMAL_RUNTIME&&runtimeIdentityMatches(env?.LINE_LOGIN_CHANNEL_ID,env?.APP_NATIVE_BFF_ORIGIN)&&menuReady(env)&&env.ZS_APP_STAGE_AUTH_ONLY==='true'&&env.ZS_APP_STAGE_SETUP_ONLY==='true'&&env.APP_NATIVE_BUSINESS_ENABLED==='false'&&env.APP_NATIVE_BFF_ENABLED==='true'&&env.ZS_APP_STAGE_CRON_ENABLED==='true'&&env.ZS_APP_PRODUCTION_RELEASE_ENABLED===undefined&&env.APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED==='true'&&env.APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED==='true'&&(env.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED==='true'||stageMenuValidation===true);
}
// To roll back the validation catalog without changing feature access, set this
// build-only selection to false in a separately reviewed stage release. The
// adapter still recognizes V4 links and the existing epoch pass restores V14/15.
const STAGE_V4_CATALOG_ENABLED=true;
export const stageV4CatalogActive=(env,stageMenuValidation=false)=>STAGE_V4_CATALOG_ENABLED&&stageV4Enabled(env,stageMenuValidation)&&env.APP_NATIVE_MY_SMASH_ENABLED==='true'&&mySmashMemberPublicEnabled(env);
// #1249 activation candidate, following verified stage-only registration run
// 51548903159/job159315794398 (all 24 images and aliases exact).
// Set false in a separately reviewed rollback; never activate production.
const STAGE_A48_CATALOG_ENABLED=true;
export const stageA48CatalogActive=(env,validation=false)=>STAGE_A48_CATALOG_ENABLED&&stageV4CatalogActive(env,validation);
// Public health witness contains no member, token, database identifier or revision.
export const stageA48BridgeReady=env=>!STAGE_A48_CATALOG_ENABLED&&stageV4CatalogActive(env);
export const stageCatalogEpoch=env=>stageA48CatalogActive(env)?2:Number(stageV4CatalogActive(env));
export const stageV4Postback=data=>/^zs-v(?:16|17):(?:idle|(?:member|manager|admin)-[hn]-(?:member-[0-4]|manager|admin))$/.test(data||'')||/^zs-v(?:18|19):(?:idle|(?:member|manager|admin)-[hn]-(?:member-0|manager|admin))$/.test(data||'');
// Reuse the existing PNG availability and dimension witness. Full canonical
// pixel equivalence of both immutable V4 catalogs was already proven at
// initial registration. No image upload or replacement is performed here.
async function imageReady(token,id,fetcher){
 const b=await menuApi(token,'/richmenu/'+id+'/content',{fetcher,missing:true});
 if(!b||b.length<100||[137,80,78,71,13,10,26,10].some((v,i)=>b[i]!==v))fail();
 const p=new DataView(b.buffer,b.byteOffset,b.byteLength);if(p.getUint32(16)!==1200||p.getUint32(20)!==810)fail();
}
export async function syncStageV4Menu(token,db,sub,fetcher,pinAuthorityEnabled,tallId,{smashEnabled,smashMemberPublic,v4Active=false,a48Active=false,preserveTab=false,entryMenuState,linkedOnly=false}={}){
 if(!/^U[0-9a-f]{32}$/i.test(sub||'')||typeof entryMenuState!=='function'||typeof smashEnabled!=='boolean'||typeof smashMemberPublic!=='boolean'||typeof v4Active!=='boolean'||typeof a48Active!=='boolean'||a48Active&&!v4Active||typeof preserveTab!=='boolean'||typeof linkedOnly!=='boolean')fail();
 const menus=(await menuApi(token,'/richmenu/list',{fetcher}))?.richmenus,aliases=(await menuApi(token,'/richmenu/alias/list',{fetcher}))?.aliases;
 if(!Array.isArray(menus)||!Array.isArray(aliases))fail();
 const pair=inspectV4({environment:'stage',full:STAGE_LIFF,profilePublic:true,gachaPublic:true,menus,aliases});
 const newAliases=aliases.filter(a=>/^zs-v(?:16|17)-/.test(a.richMenuAliasId));
 const a48=inspectA48({environment:'stage',full:STAGE_LIFF,profilePublic:true,gachaPublic:true,menus,aliases});
 const a48Aliases=aliases.filter(a=>/^zs-v(?:18|19)-/.test(a.richMenuAliasId));
 const a48Count=a48.selected.reduce((n,c)=>n+Object.keys(c.ids).length,0);
 if(a48.known.size!==a48Count||a48Active&&(!a48.pairReady||a48Count!==24||a48Aliases.length!==24))fail();
 // Only a completely absent V4 catalog uses the original verified REV4 path.
 // A partial/corrupt catalog must never be interpreted as absence. Reuse the
 // inventory already retrieved; do not spend two additional provider reads.
 if(pair.known.size===0&&newAliases.length===0){
  if(a48.known.size||a48Aliases.length||a48Active)fail();
  const cached=async(u,o)=>o?.method==='GET'&&u==='https://api.line.me/v2/bot/richmenu/list'?Response.json({richmenus:menus}):o?.method==='GET'&&u==='https://api.line.me/v2/bot/richmenu/alias/list'?Response.json({aliases}):fetcher(u,o);
  return syncMenu(token,db,sub,cached,null,pinAuthorityEnabled,tallId,{smashEnabled,smashMemberPublic,preserveTab,entryMenuState,linkedOnly,requireEntryReady:linkedOnly,requireRev4Ready:true});
 }
 if(!pair.pairReady||pair.known.size!==48||newAliases.length!==48)fail();
 const legacy=await discoverCatalog(token,async()=>Response.json({richmenus:menus.filter(x=>!pair.known.has(x.richMenuId)&&!a48.known.has(x.richMenuId))}),{exclusive:true,tallId});
 if(legacy.ids.length+pair.known.size+a48.known.size!==menus.length||!legacy.registrationSky||!aliases.some(a=>a.richMenuAliasId===registrationSkyAlias&&a.richMenuId===legacy.registrationSky)||![10,11,12,14,15].every(v=>Object.keys(legacy['tabbedV'+v]).length===24&&tabbedAliasMatches(legacy['tabbedV'+v],aliases,v)))fail();
 const current=await linkedMenu(token,sub,fetcher);
 if(current!==null&&!legacy.ids.includes(current)&&!pair.known.has(current)&&!a48.known.has(current)){if(linkedOnly)return 'preserved_unknown';fail();}
 if(linkedOnly&&current===null)return 'unlinked';
 const mode=await entryMenuState();if(typeof mode!=='boolean')fail();
 const role=await desiredMenu(db,sub,pinAuthorityEnabled),hidden=!!(role!=='registration'&&smashEnabled&&await mayDiscoverMySmash(db,sub,smashMemberPublic));
 const c=pair.selected.find(x=>x.tournament===mode);if(!c?.ready)fail();
 const previous=a48.known.get(current)??pair.known.get(current)??[legacy.tabbedV15,legacy.tabbedV14,legacy.tabbedV12,legacy.tabbedV11,legacy.tabbedV10].flatMap(Object.entries).find(([,v])=>v===current)?.[0];
 const useV4=v4Active&&smashEnabled&&smashMemberPublic,old=mode?legacy.tabbedV15:legacy.tabbedV14;
 const a48Choice=a48Active&&useV4&&role!=='registration'&&current!==null?selectA48(preserveTab?a48:{...a48,known:new Map()}, {enabled:true,tournament:mode,role,hidden,current,priorIds:[...legacy.ids,...pair.known.keys(),...a48.known.keys()],previous:preserveTab?previous:undefined}):null;
 const wanted=role==='registration'?legacy.registrationSky:a48Choice?.action==='candidate'?a48Choice.wanted:a48Active&&useV4&&current===null?a48.selected.find(x=>x.tournament===mode)?.ids[tabKey(role,hidden)]:useV4?c.ids[v4Selection(c.def,{role,hidden,previous:preserveTab?previous:undefined})]:old[preserveTab&&tabbedAllowed(previous,role,hidden)?previous:tabKey(role,hidden)];
 if(!idOk(wanted))fail();await imageReady(token,wanted,fetcher);
 const stable=async()=>await entryMenuState()===mode&&await desiredMenu(db,sub,pinAuthorityEnabled)===role&&(role==='registration'||!smashEnabled||await mayDiscoverMySmash(db,sub,smashMemberPublic)===hidden);
 if(!await stable()||await linkedMenu(token,sub,fetcher)!==current)return 'changed_during_sync';
 if(current===wanted)return 'unchanged';
 await menuApi(token,'/user/'+sub+'/richmenu/'+wanted,{method:'POST',fetcher});if(await linkedMenu(token,sub,fetcher)!==wanted)fail();
 return await stable()?'linked':'changed_during_sync';
}
