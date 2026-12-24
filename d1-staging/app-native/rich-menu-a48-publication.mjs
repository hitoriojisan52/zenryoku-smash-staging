// #1249 offline inventory and selection for immutable V18/V19; no provider calls.
import {a48Catalog,a48AliasesMatch,a48Selection} from './rich-menu-a48.mjs';
const fail=()=>{throw Error('A48_READINESS_NO_GO')};
const validId=x=>typeof x==='string'&&/^richmenu-[a-f0-9]{32}$/i.test(x);
const ordered=x=>Array.isArray(x)?x.map(ordered):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,ordered(x[k])])):x;
const same=(a,b)=>JSON.stringify(ordered(a))===JSON.stringify(ordered(b));
export function inspectA48({environment,full,profilePublic,gachaPublic,menus,aliases}){
 if(!Array.isArray(menus)||menus.length>1000||!Array.isArray(aliases)||aliases.length>1000)fail();
 a48Catalog({environment,full,tournament:false,profilePublic,gachaPublic});
 const catalogs=[],expected=new Map(),expectedAliases=new Map(),known=new Map(),allIds=new Set(),allAliases=new Set();
 const prefix=environment==='production'?'ZS-D1-PRD-v':'ZS-D1-STAGE-v',aliasPrefix=environment==='production'?'zs-prd-v':'zs-v';
 for(const [p,g] of [[false,false],[true,false],[true,true]])for(const tournament of [false,true]){
  const def=a48Catalog({environment,full,tournament,profilePublic:p,gachaPublic:g});
  const c={def,ids:{},selected:p===profilePublic&&g===gachaPublic,tournament};
  catalogs.push(c);
  for(const [k,d] of Object.entries(def.definitions)){if(expected.has(d.name)||expectedAliases.has(def.aliases[k]))fail();expected.set(d.name,{c,k,d});expectedAliases.set(def.aliases[k],{c,k});}
 }
 for(const m of menus){
  if(!validId(m?.richMenuId)||allIds.has(m.richMenuId)||typeof m.name!=='string')fail();allIds.add(m.richMenuId);
  const e=expected.get(m.name);
  if(!e){if([18,19].some(v=>m.name.startsWith(prefix+v+'-')))fail();continue;}
  const {richMenuId,...body}=m;
  if(!same(body,e.d)||Object.hasOwn(e.c.ids,e.k))fail();
  e.c.ids[e.k]=richMenuId;known.set(richMenuId,e.k);
 }
 for(const a of aliases){
  if(typeof a?.richMenuAliasId!=='string'||!validId(a.richMenuId)||allAliases.has(a.richMenuAliasId))fail();allAliases.add(a.richMenuAliasId);
  const e=expectedAliases.get(a.richMenuAliasId);
  if(e&&e.c.ids[e.k]!==a.richMenuId||!e&&([18,19].some(v=>a.richMenuAliasId.startsWith(aliasPrefix+v+'-'))||known.has(a.richMenuId)))fail();
 }
 for(const c of catalogs)c.ready=a48AliasesMatch(c.def,c.ids,aliases);
 const selected=catalogs.filter(c=>c.selected);
 return {pairReady:selected.length===2&&selected.every(c=>c.ready),selected,known,catalogs};
}
// Pure, bounded, append-only plan. No default/member assignment or auth changes.
export function planA48Registration(args){
 const {menus,aliases,defaultId,tournament}=args;
 if(defaultId!==null&&!validId(defaultId)||typeof tournament!=='boolean')fail();
 const r=inspectA48(args);
 if(r.known.has(defaultId)||r.catalogs.some(c=>Object.keys(c.ids).length>0&&!c.ready))fail();
 const c=r.selected.find(x=>x.tournament===tournament);if(!c)fail();
 const present=Object.keys(c.ids).length;
 if(!present&&(menus.length+12>1000||aliases.length+12>1000))fail();
 return {version:c.def.version,mode:present?'verify_existing':'prepare_new',entries:Object.entries(c.def.definitions).map(([key,definition])=>({key,definition,alias:c.def.aliases[key],tiles:c.def.tiles[key],existingId:c.ids[key]??null})),limits:{creates:12,posts:36,calls:72},publicationAllowed:false};
}
export function selectA48(result,{enabled,tournament,role,hidden,current,priorIds,previous}){
 if(typeof enabled!=='boolean'||typeof tournament!=='boolean'||typeof hidden!=='boolean'||!Array.isArray(priorIds))fail();
 if(current===null||!priorIds.includes(current)&&!result.known.has(current))return {action:'preserve'};
 if(role==='registration')return {action:'existing_registration'};
 if(!['member','manager','admin'].includes(role))fail();
 if(!enabled)return {action:'existing_verified_catalog'};
 if(!result.pairReady)fail();
 const c=result.selected.find(v=>v.tournament===tournament),key=a48Selection(c.def,{role,hidden,previous:result.known.get(current)??previous});
 const wanted=c.ids[key];if(!validId(wanted))fail();
 return {action:'candidate',wanted,key};
}
