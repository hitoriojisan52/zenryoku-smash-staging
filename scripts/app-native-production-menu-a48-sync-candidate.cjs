'use strict';
// #1249 Offline production A48 connection candidate. This entrypoint has
// no remote execution caller; retain-v4 and its legacy mode remain unchanged.
const {prepareProductionV4Sources}=require('./app-native-production-menu-v4-sync-candidate.cjs');
const fail=()=>{throw Error('PRODUCTION_A48_SYNC_NO_GO_SOURCE')};
const once=(s,a,b)=>{if(typeof s!=='string'||s.split(a).length!==2)fail();return s.replace(a,b)};
const activeMarker='ZS_PROD_A48_CATALOG_ACTIVE_20261224';
const rollbackMarker='ZS_PROD_A48_CATALOG_ROLLBACK_V4_20261224';
function prepareProductionA48Sources(input,read,activationAt,active){
 if(typeof active!=='boolean')fail();
 const g=prepareProductionV4Sources(input,read,activationAt,true);
 const marker=active?activeMarker:rollbackMarker;
 let menus=g.menus;
 menus=once(menus,"import {v4Selection} from './rich-menu-v4.mjs';","import {v4Selection} from './rich-menu-v4.mjs';\nimport {inspectA48} from './rich-menu-a48-publication.mjs';\nimport {a48Selection} from './rich-menu-a48.mjs';");
 menus=once(menus,'export const productionV4Postback=data=>','export const productionA48CatalogActive=env=>'+String(active)+'&&productionV4CatalogActive(env);\nexport const productionCatalogEpoch=env=>productionA48CatalogActive(env)?2:Number(productionV4CatalogActive(env));\nexport const productionV4Postback=data=>');
 menus=once(menus,"$/.test(data||'');","$/.test(data||'')||/^zs-prd-v(?:18|19):(?:idle|(?:member|manager|admin)-[hn]-(?:member-0|manager|admin))$/.test(data||'');");
 menus=once(menus,' const oldMenus=menus.filter(x=>!pair.known.has(x.richMenuId)),oldAliases=aliases.filter(x=>!pair.known.has(x.richMenuId));',[
  " const a48=inspectA48({environment:'production',full:TARGET.full,profilePublic:true,gachaPublic:true,menus,aliases});",
  " if(!a48.pairReady||a48.known.size!==24||aliases.filter(a=>/^zs-prd-v(?:18|19)-/.test(a.richMenuAliasId)).length!==24||menus.length!==145||aliases.length!==145)throw Error("+JSON.stringify(marker)+");",
  " const oldMenus=menus.filter(x=>!pair.known.has(x.richMenuId)&&!a48.known.has(x.richMenuId)),oldAliases=aliases.filter(x=>!pair.known.has(x.richMenuId)&&!a48.known.has(x.richMenuId));"
 ].join('\n'));
 menus=once(menus,' return {...legacy,pair};',' return {...legacy,pair,a48};');
 menus=once(menus,'requireRev4Ready=false,v4Active=false','requireRev4Ready=false,v4Active=false,a48Active=false');
 menus=once(menus,"typeof v4Active!=='boolean'||v4Active","typeof v4Active!=='boolean'||typeof a48Active!=='boolean'||a48Active&&(!"+String(active)+"||!v4Active)||v4Active");
 menus=once(menus,'&&!catalog.pair?.known.has(current))','&&!catalog.pair?.known.has(current)&&!catalog.a48?.known.has(current))');
 menus=once(menus,'const currentKey=catalog.pair?.known.get(current)','const currentKey=catalog.a48?.known.get(current)??catalog.pair?.known.get(current)');
 menus=once(menus," const wanted=role==='registration'?catalog.registration:candidate?",[
  " const a48Candidate=a48Active&&current!==null?catalog.a48?.selected.find(c=>c.tournament===mode):null;",
  " if(a48Active&&current!==null&&!a48Candidate?.ready)fail();",
  " const wanted=role==='registration'?catalog.registration:a48Candidate?a48Candidate.ids[a48Selection(a48Candidate.def,{role,hidden,previous:preserveTab?currentKey:undefined})]:candidate?"
 ].join('\n'));
 let messaging=g.messaging;
 messaging=once(messaging,'productionV4Enabled,productionV4CatalogActive,productionV4Postback','productionV4Enabled,productionV4CatalogActive,productionA48CatalogActive,productionCatalogEpoch,productionV4Postback');
 messaging=once(messaging,'v4Active:productionV4CatalogActive(env,entryMenuValidation)','v4Active:productionV4CatalogActive(env,entryMenuValidation),a48Active:productionA48CatalogActive(env)');
 messaging=once(messaging,'v4Active:productionV4CatalogActive(env),','v4Active:productionV4CatalogActive(env),a48Active:productionA48CatalogActive(env),');
 messaging=once(messaging,'stageCatalogEpoch:v4?Number(productionV4CatalogActive(env)):null','stageCatalogEpoch:v4?productionCatalogEpoch(env):null');
 // Explicit opt-in to the already tested three-epoch generation family in
 // this candidate only. The original production two-parity source remains
 // untouched. A V4 rollback in this family schedules a fresh bounded pass.
 const epoch=prepareA48EpochSource(read('d1-staging/app-native/tournament-entry-menu-sync.mjs'));
 return Object.freeze({...g,menus,messaging,a48EpochSource:epoch,a48Active:active,releaseAllowed:false,deploymentAllowed:false,publicationAllowed:false});
}
function prepareA48EpochSource(source){
 return once(source,"import {PRODUCTION_NORMAL_RUNTIME} from './runtime-identity.mjs';","const LEGACY_TWO_EPOCH_GENERATION=false; // A48 candidate generation family only").replaceAll("PRODUCTION_NORMAL_RUNTIME","LEGACY_TWO_EPOCH_GENERATION");
}
module.exports={prepareProductionA48Sources,prepareA48EpochSource,activeMarker,rollbackMarker};
