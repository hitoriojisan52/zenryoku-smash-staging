'use strict';
// Offline production registration preparation only. No executable entry,
// credential acquisition, live authority or default/user assignment.
// Future reviewed caller must prove current published feature flags, scope,
// snapshot commitment, and single-run production authorization.
const crypto=require('node:crypto');
const {productionLineMenuTarget:target}=require('./app-native-production-full-menu.cjs');
const {classify}=require('./app-native-production-v4-inspect.cjs');
const {prepareOfflineV4Registration}=require('./app-native-rich-menu-v4-publication.cjs');
const {renderV4Menu,checkPng}=require('./app-native-rich-menu-deploy.cjs');
const {renderV4}=require('./app-native-rich-menu-v4.cjs');
const {exactPixels,boundedPng}=require('./app-native-stage-v4-strict-pixels.cjs');
const fail=()=>{throw Error('PRODUCTION_V4_REGISTRATION_NO_GO')};
async function prepareProductionV4Pair({approvedSnapshot,approvedDigest,generated,readFlags,assertScope,token,fetcher,render=renderV4Menu,report=()=>{}}={}){
 if(typeof readFlags!=='function'||typeof assertScope!=='function'||typeof fetcher!=='function'||typeof render!=='function'||!approvedSnapshot||! /^[a-f0-9]{64}$/.test(approvedDigest||''))fail();
 if(await assertScope()!==true)fail();
 const prior=await classify(approvedSnapshot,generated);
 if(prior.state!=='EMPTY_VERIFIED'||prior.snapshotDigest!==approvedDigest)fail();
 const read=async()=>{
  const v=await readFlags();
  if(!v||Object.keys(v).sort().join(',')!=='gachaPublic,memberPublic,profilePublic'||
     !Object.values(v).every(x=>typeof x==='boolean')||v.gachaPublic&&!v.profilePublic||v.memberPublic&&(!v.profilePublic||!v.gachaPublic))fail();
  return {...v};
 };
 const flags=await read();
 const sameFlags=async()=>JSON.stringify(await read())===JSON.stringify(flags);
 const {v4Catalog}=await import('../d1-staging/app-native/rich-menu-v4.mjs');
 const cache=new Map(),sha=b=>crypto.createHash('sha256').update(b).digest('hex'),verified=new Set();
 const renderCache=async tiles=>{
  const key=renderV4(tiles);
  if(!cache.has(key)){
   const b=Buffer.from(await render(tiles));checkPng(b);const digest=sha(b);
   if(!verified.has(digest)&&exactPixels(b,b)!=='MATCH')fail();
   verified.add(digest);cache.set(key,b);
  }
  return cache.get(key);
 };
 for(const tournament of [false,true])for(const tiles of Object.values(v4Catalog({environment:'production',full:target.fullLiffId,tournament,profilePublic:flags.profilePublic,gachaPublic:flags.gachaPublic}).tiles))await renderCache(tiles);
 if(await assertScope()!==true||!await sameFlags())fail();
 let snap=structuredClone(approvedSnapshot),posts=0,calls=0,terminal=false;const results=[],uploaded=new Map(),readBack=new Set();
 // Production-only canonicalization for the shared byte-comparison runner.
 // The provider may re-encode PNGs. Capture exactly the bytes sent for each
 // new menu; only a fresh successful provider response with identical bytes
 // or exact RGBA can be normalized back to those bytes. No other response
 // or existing menu is substituted. Every mismatch poisons this run.
 const bounded=async(u,o)=>{
  try{
   if(terminal||await assertScope()!==true||++calls>240||o.method==='POST'&&++posts>144)fail();
   const image=/^https:\/\/api-data\.line\.me\/v2\/bot\/richmenu\/(richmenu-[a-f0-9]{32})\/content$/.exec(u)?.[1];
   if(image&&o.method==='POST'&&(!(o.body instanceof Uint8Array)||uploaded.has(image)||!verified.has(sha(o.body))))fail();
   if(image&&o.method==='GET'&&(!uploaded.has(image)||readBack.has(image)))fail();
   const r=await fetcher(u,o);
   if(image){
    if(r?.status!==200||r.ok!==true||r.redirected!==false||r.headers?.get('retry-after')!==null)fail();
    if(o.method==='POST'){uploaded.set(image,Buffer.from(o.body));return r;}
    if(o.method!=='GET')fail();
    const original=uploaded.get(image),actual=await boundedPng(r);
    const exact=sha(original)===sha(actual);
    if(!exact&&exactPixels(original,actual)!=='MATCH')fail();
    readBack.add(image);
    if(!exact)report('PRODUCTION_STRICT_PIXEL_READBACK_MATCH');
    return new Response(original,{status:200,headers:{'content-type':'image/png'}});
   }
   return r;
  }catch{terminal=true;fail()}
 };
 for(const tournament of [false,true]){
  if(!await sameFlags()||await assertScope()!==true)fail();
  const res=await prepareOfflineV4Registration({environment:'production',full:target.fullLiffId,tournament,profilePublic:flags.profilePublic,gachaPublic:flags.gachaPublic,token,fetcher:bounded,assertScope,approvedSnapshot:snap,renderMenu:renderCache,reportPhase:report,acceptVerifiedSnapshot:s=>{snap=s;}});
  if(res.created!==24||res.reused!==0||res.aliasesCreated!==24||res.posts!==72||res.linked!==0||res.publicationAllowed!==false)fail();
  results.push(res);
 }
 if(await assertScope()!==true||!await sameFlags()||posts!==144||uploaded.size!==48||readBack.size!==48)fail();
 return {versions:results.map(r=>r.version),created:48,aliasesCreated:48,posts,calls,linked:0,defaultChanged:false,publicationAllowed:false,retryAllowed:false};
}
module.exports={prepareProductionV4Pair};
