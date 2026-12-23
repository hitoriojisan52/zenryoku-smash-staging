'use strict';
// #1221 connection candidate only. No CLI, secrets, default fetch, workflow
// entry, or activation. Callers require separate target/approval/lease proof.
const {createOfflineV4MenuTransport}=require('./app-native-production-line-menu-transport.cjs');
const {checkPng,renderV4Menu}=require('./app-native-rich-menu-deploy.cjs');
const sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const fail=()=>{throw Error('V4_REGISTRATION_NO_GO')};
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const ordered=(a,k)=>a.slice().sort((x,y)=>x[k].localeCompare(y[k]));
const id=x=>typeof x==='string'&&/^richmenu-[a-f0-9]{32}$/.test(x);
async function prepareOfflineV4Registration({environment,full,tournament,profilePublic,gachaPublic,token,fetcher,assertScope,approvedSnapshot,renderMenu=renderV4Menu,acceptVerifiedSnapshot=()=>{},reportPhase=()=>{}}={}){
 const {planV4Registration}=await import('../d1-staging/app-native/rich-menu-v4-publication.mjs');
 const {v4Catalog}=await import('../d1-staging/app-native/rich-menu-v4.mjs');
 const m=await import('../d1-staging/app-native/rich-menu.mjs');
 if(typeof fetcher!=='function'||typeof assertScope!=='function'||typeof renderMenu!=='function'||typeof acceptVerifiedSnapshot!=='function'||typeof reportPhase!=='function'||!approvedSnapshot)fail();
 const c=v4Catalog({environment,full,tournament,profilePublic,gachaPublic});
 const entries=Object.entries(c.tiles);
 // Render all immutable target art before opening the bounded transport.
 reportPhase('RENDER_BEFORE_MUTATION');
 const images=new Map();
 for(const [key,tiles] of entries){const b=Buffer.from(await renderMenu(tiles));checkPng(b);images.set(key,b);}
 reportPhase('RENDER_VERIFIED');
 const transport=await createOfflineV4MenuTransport({environment,full,tournament,profilePublic,gachaPublic,fetcher,token});
 let calls=0,posts=0;
 const api=async(path,o={})=>{
  if(await assertScope()!==true||++calls>120||(o.method==='POST'&&++posts>72))fail();
  return m.menuApi(token,path,{...o,fetcher:transport});
 };
 const snapshot=async()=>{
  const bot=await api('/info'),webhook=await api('/channel/webhook/endpoint');
  const menus=(await api('/richmenu/list'))?.richmenus,aliases=(await api('/richmenu/alias/list'))?.aliases,defaultMenu=await api('/user/all/richmenu',{missing:true});
  if(!/^U[a-f0-9]{32}$/i.test(bot?.userId??'')||typeof bot.basicId!=='string'||webhook?.active!==true||typeof webhook.endpoint!=='string'||!Array.isArray(menus)||!Array.isArray(aliases)||defaultMenu!==null&&!id(defaultMenu?.richMenuId))fail();
  return {bot:{userId:bot.userId,basicId:bot.basicId},webhook,menus:ordered(menus,'richMenuId'),aliases:ordered(aliases,'richMenuAliasId'),defaultId:defaultMenu?.richMenuId??null};
 };
 reportPhase('SNAPSHOT_BEFORE_MUTATION');
 const prior=await snapshot();
 if(environment==='production'){
  if(prior.bot.basicId!=='@983lkprz'||prior.webhook.endpoint!=='https://zenryoku-smash-app-prd.zensuma.workers.dev/d1-app/v1/line/webhook'||prior.defaultId===null)fail();
 }else if(environment==='stage'){
  if(!/^https:\/\/zenryoku-smash-app-native-business-stage\.[a-z0-9.-]+\.workers\.dev\/d1-app\/v1\/line\/webhook$/.test(prior.webhook.endpoint)||prior.bot.basicId==='@983lkprz'||prior.defaultId!==null)fail();
 }else fail();
 // Approved read-only snapshot is supplied by a future separately authorized
 // entrypoint; no silent fallback, unknown default, or account drift.
 if(!same(prior,approvedSnapshot))fail();
 const plan=planV4Registration({environment,full,tournament,profilePublic,gachaPublic,...prior});
 const imageMatches=async(key,menuId)=>sha(await api('/richmenu/'+menuId+'/content'))===sha(images.get(key));
 if(plan.mode==='verify_existing'){
  for(const e of plan.entries)if(!await imageMatches(e.key,e.existingId))fail();
  if(!same(prior,await snapshot()))fail();
  acceptVerifiedSnapshot(structuredClone(prior));
  return {version:plan.version,created:0,reused:24,aliasesCreated:0,calls,posts,linked:0,publicationAllowed:false};
 }
 reportPhase('CREATE_INTENT');
 const created=new Map();
 for(const e of plan.entries){
  const v=await api('/richmenu',{method:'POST',body:e.definition}),menuId=v?.richMenuId;
  if(!id(menuId)||prior.menus.some(r=>r.richMenuId===menuId)||[...created.values()].includes(menuId))fail();
  created.set(e.key,menuId);
  await api('/richmenu/'+menuId+'/content',{method:'POST',bytes:images.get(e.key)});
  if(!await imageMatches(e.key,menuId))fail();
 }
 const newMenus=plan.entries.map(e=>({...e.definition,richMenuId:created.get(e.key)}));
 const withMenus={...prior,menus:ordered([...prior.menus,...newMenus],'richMenuId')};
 if(!same(withMenus,await snapshot()))fail();
 reportPhase('ALIAS_INTENT');
 const newAliases=plan.entries.map(e=>({richMenuAliasId:e.alias,richMenuId:created.get(e.key)}));
 for(const body of newAliases)await api('/richmenu/alias',{method:'POST',body});
 const final=await snapshot();
 if(!same({...withMenus,aliases:ordered([...prior.aliases,...newAliases],'richMenuAliasId')},final))fail();
 acceptVerifiedSnapshot(structuredClone(final));
 reportPhase('BATCH_VERIFIED');
 if(posts!==72)fail();
 return {version:plan.version,created:24,reused:0,aliasesCreated:24,calls,posts,linked:0,publicationAllowed:false};
}
module.exports={prepareOfflineV4Registration};
