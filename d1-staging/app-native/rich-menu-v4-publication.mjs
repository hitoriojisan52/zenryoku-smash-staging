// Offline candidate for readiness/selection; not imported by the application.
// All facts must be obtained from the existing authenticated account and server-side gates.
import {v4Catalog,v4AliasesMatch,v4Selection} from './rich-menu-v4.mjs';
const fail=()=>{throw Error('V4_READINESS_NO_GO')};
const validId=x=>typeof x==='string'&&/^richmenu-[0-9a-f]{32}$/i.test(x);
const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
const same=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
export function inspectV4({environment,full,profilePublic,gachaPublic,menus,aliases}){
 if(!Array.isArray(menus)||menus.length>1000||!Array.isArray(aliases)||aliases.length>1000)fail();
 const allIds=new Set(),allAliases=new Set(),catalogs=[];
 for(const m of menus){if(!validId(m?.richMenuId)||allIds.has(m.richMenuId))fail();allIds.add(m.richMenuId);}
 for(const a of aliases){if(typeof a?.richMenuAliasId!=='string'||!validId(a.richMenuId)||allAliases.has(a.richMenuAliasId))fail();allAliases.add(a.richMenuAliasId);}
 // Match exact immutable definitions for each legitimate variant, not merely names.
 // Existing prior menu discovery and existing image checks remain required.
 const expected=new Map(),expectedAliases=new Map(),known=new Map();
 const prefix=environment==='production'?'ZS-D1-PRD-v':'ZS-D1-STAGE-v';
 const aliasPrefix=environment==='production'?'zs-prd-v':'zs-v';
 for(const [p,g] of [[false,false],[true,false],[true,true]])for(const tournament of [false,true]){
  const def=v4Catalog({environment,full,tournament,profilePublic:p,gachaPublic:g});
  const c={def,ids:{},selected:p===profilePublic&&g===gachaPublic,tournament};
  catalogs.push(c);
  for(const [k,d] of Object.entries(def.definitions)){if(expected.has(d.name))fail();expected.set(d.name,{c,k,d});expectedAliases.set(def.aliases[k],{c,k});}
 }
 // Validate requested gates even when no registrations exist.
 v4Catalog({environment,full,tournament:false,profilePublic,gachaPublic});
 for(const m of menus){
  const e=expected.get(m.name);
  if(!e){if(m.name?.startsWith(prefix+'16-')||m.name?.startsWith(prefix+'17-'))fail();continue;}
  const {richMenuId,...body}=m;
  if(!same(body,e.d)||Object.hasOwn(e.c.ids,e.k))fail();
  e.c.ids[e.k]=richMenuId;known.set(richMenuId,e.k);
 }
 for(const a of aliases){
  const e=expectedAliases.get(a.richMenuAliasId);
  if(e&&e.c.ids[e.k]!==a.richMenuId)fail();
  if(!e&&(a.richMenuAliasId.startsWith(aliasPrefix+'16-')||a.richMenuAliasId.startsWith(aliasPrefix+'17-')||known.has(a.richMenuId)))fail();
 }
 for(const c of catalogs)c.ready=v4AliasesMatch(c.def,c.ids,aliases);
 const selected=catalogs.filter(c=>c.selected);
 return {pairReady:selected.length===2&&selected.every(c=>c.ready),selected,known,catalogs};
}
export function selectV4(result,{enabled,tournament,role,hidden,current,priorIds}){
 if(typeof enabled!=='boolean'||typeof tournament!=='boolean'||typeof hidden!=='boolean'||!Array.isArray(priorIds))fail();
 if(current===null||(!priorIds.includes(current)&&!result.known.has(current)))return {action:'preserve'};
 // Registration path stays with existing behavior even on V4.
 if(role==='registration')return {action:'existing_registration'};
 if(!['member','manager','admin'].includes(role))fail();
 if(!enabled||!result.pairReady)return {action:'existing_verified_catalog',previous:result.known.get(current)};
 const c=result.selected.find(c=>c.tournament===tournament);
 const key=v4Selection(c.def,{role,hidden,previous:result.known.get(current)});
 const wanted=c.ids[key];
 if(!validId(wanted))fail();
 // Caller must verify image, re-check role, gates, tournament, observed current and lease,
 // and independently authorize any external write; this result is not permission.
 return {action:'candidate',wanted,key};
}

// Single registration batch, generated from exact existing V4 source. No
// remote call, account identity, deployment or publication authorization.
export function planV4Registration({environment,full,profilePublic,gachaPublic,tournament,menus,aliases,defaultId}){
 if(defaultId!==null&&!validId(defaultId))fail();
 const result=inspectV4({environment,full,profilePublic,gachaPublic,menus,aliases});
 if(result.known.has(defaultId)||result.catalogs.some(c=>Object.keys(c.ids).length>0&&!c.ready))fail();
 const c=result.selected.find(c=>c.tournament===tournament);
 if(!c||typeof tournament!=='boolean')fail();
 // Reject all partial registered V4 sets, even in a different variant. A
 // complete sibling is permitted, but it must be exactly recognized.
 const requestedPresent=Object.keys(c.ids).length;
 if(requestedPresent&&!c.ready)fail();
 if(!requestedPresent&&(menus.length+24>1000||aliases.length+24>1000))fail();
 const entries=Object.entries(c.def.definitions).map(([key,definition])=>({key,definition,alias:c.def.aliases[key],tiles:c.def.tiles[key],existingId:c.ids[key]??null}));
 return {version:c.def.version,mode:requestedPresent?'verify_existing':'prepare_new',entries,limits:{calls:120,posts:72,creates:24},publicationAllowed:false};
}

// Connection candidate, no application caller yet. Existing caller's verified
// catalog, user-specific lease, authorization, and image check are mandatory.
// When disabled or incomplete, delegate to existing verified sync, never
// directly pick a menu based on client-side role/tab data.
export async function reconcileV4({enabled,environment,full,priorIds,inspect,readState,readLink,verifyImage,assertLease,link}){
 if(enabled!==true)return {action:'existing_verified_catalog'};
 if(![inspect,readState,readLink,verifyImage,assertLease,link].every(f=>typeof f==='function'))fail();
 if(await assertLease()!==true)fail();
 const state=await readState(),current=await readLink();
 if(!state||typeof state.tournament!=='boolean'||typeof state.hidden!=='boolean')fail();
 const facts=await inspect();
 const catalog=inspectV4({environment,full,profilePublic:state.profilePublic,gachaPublic:state.gachaPublic,menus:facts.menus,aliases:facts.aliases});
 const selection=selectV4(catalog,{enabled,tournament:state.tournament,role:state.role,hidden:state.hidden,current,priorIds});
 if(selection.action!=='candidate')return selection;
 if(await verifyImage(selection.wanted)!==true)fail();
 const stable=async()=>same(await readState(),state)&&await assertLease()===true;
 if(!await stable()||await readLink()!==current)return {action:'changed_during_sync'};
 if(current===selection.wanted)return {action:'unchanged'};
 // A rejected/ambiguous operation propagates; once only, no automatic retry.
 if(await link(selection.wanted)!==true)fail();
 if(await readLink()!==selection.wanted)fail();
 return {action:await stable()?'linked':'changed_during_sync'};
}
