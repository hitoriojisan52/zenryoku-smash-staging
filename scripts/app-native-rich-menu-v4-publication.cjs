'use strict';
// #1221 connection candidate only. No CLI, secrets, default fetch, workflow
// entry, or activation. Callers require separate target/approval/lease proof.
const {createOfflineV4MenuTransport,createStageV4RecoveryTransport}=require('./app-native-production-line-menu-transport.cjs');
const {checkPng,renderV4Menu}=require('./app-native-rich-menu-deploy.cjs');
const sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const fail=()=>{throw Error('V4_REGISTRATION_NO_GO')};
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const ordered=(a,k)=>a.slice().sort((x,y)=>x[k].localeCompare(y[k]));
const id=x=>typeof x==='string'&&/^richmenu-[a-f0-9]{32}$/.test(x);
async function prepareOfflineV4Registration({environment,full,tournament,profilePublic,gachaPublic,token,fetcher,assertScope,approvedSnapshot,renderMenu=renderV4Menu,acceptVerifiedSnapshot=()=>{},reportPhase=()=>{},recoverOne=false,imageDiagnostic=undefined,strictPixels=false}={}){
 const {planV4Registration,inspectV4}=await import('../d1-staging/app-native/rich-menu-v4-publication.mjs');
 const {v4Catalog}=await import('../d1-staging/app-native/rich-menu-v4.mjs');
 const m=await import('../d1-staging/app-native/rich-menu.mjs');
 if(strictPixels===true){
  const stage=environment==='stage'&&full==='2012771887-50YzlwL5'&&profilePublic===true&&gachaPublic===true;
  const production=environment==='production'&&full==='2012934945-MPGHJQwN'&&recoverOne===false&&imageDiagnostic===undefined;
  if(!stage&&!production)fail();
 }
 const pixel=require('./app-native-stage-v4-strict-pixels.cjs');
 if(imageDiagnostic!==undefined&&(!recoverOne||typeof imageDiagnostic!=='function'))fail();
 if(typeof fetcher!=='function'||typeof assertScope!=='function'||typeof renderMenu!=='function'||typeof acceptVerifiedSnapshot!=='function'||typeof reportPhase!=='function'||!approvedSnapshot)fail();
 const c=v4Catalog({environment,full,tournament,profilePublic,gachaPublic});
 const entries=Object.entries(c.tiles);
 // Render all immutable target art before opening the bounded transport.
 reportPhase('RENDER_BEFORE_MUTATION');
 const images=new Map();
 for(const [key,tiles] of entries){const b=Buffer.from(await renderMenu(tiles));checkPng(b);images.set(key,b);}
 reportPhase('RENDER_VERIFIED');
 let recovery=null;
 if(recoverOne){
  if(environment!=='stage'||full!=='2012771887-50YzlwL5'||tournament!==false||profilePublic!==true||gachaPublic!==true)fail();
  const r=inspectV4({environment,full,profilePublic,gachaPublic,...approvedSnapshot});
  const c0=r.selected.find(x=>!x.tournament),key=Object.keys(c.definitions)[0];
  if(r.known.size!==1||Object.keys(c0.ids).length!==1||!id(c0.ids[key])||approvedSnapshot.aliases.some(a=>/^zs-v(?:16|17)-/.test(a.richMenuAliasId)||a.richMenuId===c0.ids[key])||approvedSnapshot.defaultId!==null||approvedSnapshot.menus.length+47>1000||approvedSnapshot.aliases.length+48>1000)fail();
  recovery={id:c0.ids[key],name:c.definitions[key].name,key,digest:sha(images.get(key)),...(imageDiagnostic?{diagnostic:imageDiagnostic,reference:images.get(key)}:{}),...(strictPixels?{strictPixels:true,reference:images.get(key)}:{})};
 }
 const transport=recovery?await createStageV4RecoveryTransport({full,profilePublic,gachaPublic,fetcher,token,recovery}):await createOfflineV4MenuTransport({environment,full,tournament,profilePublic,gachaPublic,fetcher,token});
 let calls=0,posts=0;
 const scopedTransport=async(url,o)=>{
  const r=await transport(url,o);
  if(strictPixels&&o.method==='GET'&&url.endsWith('/content')&&r.status===200){
   const b=await pixel.boundedPng(r);
   return new Response(b,{status:200,headers:{'content-type':'image/png'}});
  }
  return r;
 };
 const api=async(path,o={})=>{
  if(await assertScope()!==true||++calls>120||(o.method==='POST'&&++posts>72))fail();
  return m.menuApi(token,path,{...o,fetcher:strictPixels?scopedTransport:transport});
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
 const plan=recovery?{version:c.version,mode:"recover_one",entries:Object.entries(c.definitions).map(([key,definition])=>({key,definition,alias:c.aliases[key],existingId:key===recovery.key?recovery.id:null}))}:planV4Registration({environment,full,tournament,profilePublic,gachaPublic,...prior});
 const matches=(key,b)=>{
  if(!strictPixels)return sha(b)===sha(images.get(key));
  const ref=images.get(key),byteMatch=sha(b)===sha(ref);
  const pixelMatch=byteMatch?'EXACT_BYTES':pixel.exactPixels(ref,b);
  if(!byteMatch)reportPhase('STRICT_PIXEL_READBACK_'+pixelMatch);
  return byteMatch||pixelMatch==='MATCH';
 };
 const imageMatches=async(key,menuId)=>{const b=await api('/richmenu/'+menuId+'/content');return matches(key,b);};
 if(plan.mode==='verify_existing'){
  for(const e of plan.entries)if(!await imageMatches(e.key,e.existingId))fail();
  if(!same(prior,await snapshot()))fail();
  acceptVerifiedSnapshot(structuredClone(prior));
  return {version:plan.version,created:0,reused:24,aliasesCreated:0,calls,posts,linked:0,publicationAllowed:false};
 }
 reportPhase('CREATE_INTENT');
 const created=new Map();let recoveredImageUploaded=0;
 if(recovery){
  reportPhase('RECOVERY_IMAGE_READ');
  const p='/richmenu/'+recovery.id+'/content',b=await api(p,{missing:true});
  if(b===null){
   reportPhase('RECOVERY_IMAGE_MISSING');
   // A 404 can mean missing menu or missing content; re-prove exact
   // inventory including the known ID before any upload. No retry.
   if(!same(prior,await snapshot()))fail();
   reportPhase('RECOVERY_IMAGE_ATTACH_INTENT');
   await api(p,{method:'POST',bytes:images.get(recovery.key)});
   if(!await imageMatches(recovery.key,recovery.id))fail();
   recoveredImageUploaded=1;
  }else if(!matches(recovery.key,b))fail();
  created.set(recovery.key,recovery.id);
  reportPhase('RECOVERY_IMAGE_VERIFIED');
 }
 for(const e of plan.entries){
  if(e.existingId)continue;
  reportPhase('CREATE_MENU_'+e.key);
  const v=await api('/richmenu',{method:'POST',body:e.definition}),menuId=v?.richMenuId;
  if(!id(menuId)||prior.menus.some(r=>r.richMenuId===menuId)||[...created.values()].includes(menuId))fail();
  created.set(e.key,menuId);
  reportPhase('UPLOAD_IMAGE_'+e.key);
  await api('/richmenu/'+menuId+'/content',{method:'POST',bytes:images.get(e.key)});
  reportPhase('READBACK_IMAGE_'+e.key);
  if(!await imageMatches(e.key,menuId))fail();
 }
 const newMenus=plan.entries.filter(e=>!e.existingId).map(e=>({...e.definition,richMenuId:created.get(e.key)}));
 const withMenus={...prior,menus:ordered([...prior.menus,...newMenus],'richMenuId')};
 if(!same(withMenus,await snapshot()))fail();
 reportPhase('ALIAS_INTENT');
 const newAliases=plan.entries.map(e=>({richMenuAliasId:e.alias,richMenuId:created.get(e.key)}));
 for(const body of newAliases)await api('/richmenu/alias',{method:'POST',body});
 const final=await snapshot();
 if(!same({...withMenus,aliases:ordered([...prior.aliases,...newAliases],'richMenuAliasId')},final))fail();
 acceptVerifiedSnapshot(structuredClone(final));
 reportPhase('BATCH_VERIFIED');
 if(posts!==(recovery?70+recoveredImageUploaded:72))fail();
 return {version:plan.version,created:recovery?23:24,reused:recovery?1:0,recoveredImageUploaded,aliasesCreated:24,calls,posts,linked:0,publicationAllowed:false};
}
module.exports={prepareOfflineV4Registration};
