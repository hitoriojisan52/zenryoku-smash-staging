'use strict';
// #1249 production-only additive A48 pair. No remote authority or CLI here.
const {createOfflineProductionA48Transport}=require('./app-native-production-line-menu-transport.cjs');
const {renderA48Menu}=require('./app-native-rich-menu-deploy.cjs');
const {exactPixels,exactImage,boundedPng}=require('./app-native-stage-v4-strict-pixels.cjs');
const fail=()=>{throw Error('PRODUCTION_A48_REGISTRATION_NO_GO')};
const {productionLineMenuTarget:target}=require('./app-native-production-full-menu.cjs');
const {classifyA48}=require('./app-native-production-v4-inspect.cjs');
const full=target.fullLiffId;
const id=x=>typeof x==='string'&&/^richmenu-[a-f0-9]{32}$/.test(x);
const order=(rows,key)=>rows.slice().sort((a,b)=>a[key].localeCompare(b[key]));
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
async function registerProductionA48Pair({approvedSnapshot,approvedDigest,generated,expectedBot,fetcher,token,assertScope,proveRuntime,render=renderA48Menu,reportPhase=()=>{}}={}){
 if(!approvedSnapshot||! /^[a-f0-9]{64}$/.test(approvedDigest||'')||!/^U[a-f0-9]{32}$/i.test(expectedBot||'')||![fetcher,assertScope,proveRuntime,render,reportPhase].every(f=>typeof f==='function'))fail();
 const initial=await classifyA48(approvedSnapshot,generated);
 if(initial.state!=='A48_EMPTY_VERIFIED'||initial.snapshotDigest!==approvedDigest)fail();
 const {a48Catalog}=await import('../d1-staging/app-native/rich-menu-a48.mjs');
 const {inspectA48,planA48Registration}=await import('../d1-staging/app-native/rich-menu-a48-publication.mjs');
 const {inspectV4}=await import('../d1-staging/app-native/rich-menu-v4-publication.mjs');
 const m=await import('../d1-staging/app-native/rich-menu.mjs');
 const cfg={environment:'production',full,profilePublic:true,gachaPublic:true};
 const inspectPrior=async(s,expectedCount)=>{
  if(s?.bot?.userId!==expectedBot||s.bot.basicId!==target.legacyLine.botBasicId||s.webhook?.active!==true||s.webhook.endpoint!==target.origin+'/d1-app/v1/line/webhook'||!id(s.defaultId)||s.defaultId!==approvedSnapshot.defaultId||!Array.isArray(s.menus)||!Array.isArray(s.aliases)||s.menus.length!==121+expectedCount||s.aliases.length!==121+expectedCount)fail();
  const v4=inspectV4({...cfg,...s}),a48=inspectA48({...cfg,...s});
  if(!v4.pairReady||v4.known.size!==48||a48.known.size!==expectedCount||a48.catalogs.some(c=>Object.keys(c.ids).length&&!c.ready))fail();
  const old={...s,menus:s.menus.filter(x=>!a48.known.has(x.richMenuId)),aliases:s.aliases.filter(x=>!a48.known.has(x.richMenuId))};
  if(!same(old,approvedSnapshot))fail();
  const proof=await classifyA48(old,generated);
  if(proof.state!=='A48_EMPTY_VERIFIED'||proof.snapshotDigest!==approvedDigest)fail();
 };
 const guard=async()=>{if(await assertScope()!==true)fail();};
 const bridge=async()=>{await guard();if(await proveRuntime()!==true)fail();};
 // No resumption from uncertain or partially registered inventory.
 let prior=structuredClone(approvedSnapshot);await inspectPrior(prior,0);
 const images=new Map(),verified=new Set();
 for(const tournament of [false,true]){
  const c=a48Catalog({...cfg,tournament});
  for(const [key,tiles] of Object.entries(c.tiles)){
   const bytes=Buffer.from(await render(tiles)),hash=require('node:crypto').createHash('sha256').update(bytes).digest('hex');
   if(!verified.has(hash)){if(exactPixels(bytes,bytes)!=='MATCH')fail();verified.add(hash);}
   images.set(c.version+':'+key,bytes);
  }
 }
 if(images.size!==24)fail();reportPhase('PAIR_RENDER_VERIFIED');
 const results=[];
 for(const tournament of [false,true]){
  await bridge();
  const plan=planA48Registration({...cfg,...prior,tournament});
  if(plan.mode!=='prepare_new'||plan.entries.length!==12)fail();
  const transport=await createOfflineProductionA48Transport({full,tournament,fetcher,token});
  const bounded=async(u,o)=>{const r=await transport(u,o);return o.method==='GET'&&u.endsWith('/content')?new Response(await boundedPng(r),{status:200,headers:{'content-type':'image/png'}}):r;};
  let calls=0,posts=0;
  const api=async(p,o={})=>{await guard();if(++calls>72||o.method==='POST'&&++posts>36)fail();return m.menuApi(token,p,{...o,fetcher:bounded});};
  const snapshot=async()=>{
   const bot=await api('/info'),webhook=await api('/channel/webhook/endpoint'),menus=(await api('/richmenu/list'))?.richmenus,aliases=(await api('/richmenu/alias/list'))?.aliases,def=await api('/user/all/richmenu',{missing:true});
   if(!Array.isArray(menus)||!Array.isArray(aliases)||!id(def?.richMenuId))fail();
   return {bot:{userId:bot?.userId,basicId:bot?.basicId},webhook,menus:order(menus,'richMenuId'),aliases:order(aliases,'richMenuAliasId'),defaultId:def.richMenuId};
  };
  if(!same(prior,await snapshot()))fail();
  reportPhase('V'+plan.version+'_CREATE_INTENT');
  const created=new Map();
  for(const e of plan.entries){
   const menuId=(await api('/richmenu',{method:'POST',body:e.definition}))?.richMenuId;
   if(!id(menuId)||prior.menus.some(x=>x.richMenuId===menuId)||[...created.values()].includes(menuId))fail();
   created.set(e.key,menuId);
   const bytes=images.get(plan.version+':'+e.key);
   await api('/richmenu/'+menuId+'/content',{method:'POST',bytes});
   if(!exactImage(bytes,await api('/richmenu/'+menuId+'/content')))fail();
   reportPhase('PRODUCTION_A48_STRICT_PIXEL_READBACK_MATCH');
  }
  const withMenus={...prior,menus:order([...prior.menus,...plan.entries.map(e=>({...e.definition,richMenuId:created.get(e.key)}))],'richMenuId')};
  if(!same(withMenus,await snapshot()))fail();
  for(const e of plan.entries)await api('/richmenu/alias',{method:'POST',body:{richMenuAliasId:e.alias,richMenuId:created.get(e.key)}});
  const final=await snapshot(),expected={...withMenus,aliases:order([...prior.aliases,...plan.entries.map(e=>({richMenuAliasId:e.alias,richMenuId:created.get(e.key)}))],'richMenuAliasId')};
  if(posts!==36||!same(expected,final))fail();await inspectPrior(final,tournament?24:12);
  prior=final;results.push({version:plan.version,created:12,aliasesCreated:12,imagesVerified:12,calls,posts});reportPhase('V'+plan.version+'_VERIFIED');
 }
 await bridge();
 return {results,versions:results.map(r=>r.version),created:24,aliasesCreated:24,imagesVerified:24,posts:results.reduce((a,r)=>a+r.posts,0),calls:results.reduce((a,r)=>a+r.calls,0),linked:0,defaultChanged:false,webhookChanged:false,publicationAllowed:false};
}
module.exports={registerProductionA48Pair};
