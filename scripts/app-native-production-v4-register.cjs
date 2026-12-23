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
const {exactPixels}=require('./app-native-stage-v4-strict-pixels.cjs');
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
 let snap=structuredClone(approvedSnapshot),posts=0,calls=0,terminal=false;const results=[];
 const bounded=async(u,o)=>{
  if(terminal||await assertScope()!==true||++calls>240||o.method==='POST'&&++posts>144)fail();
  try{return await fetcher(u,o)}catch{terminal=true;fail()}
 };
 for(const tournament of [false,true]){
  if(!await sameFlags()||await assertScope()!==true)fail();
  const res=await prepareOfflineV4Registration({environment:'production',full:target.fullLiffId,tournament,profilePublic:flags.profilePublic,gachaPublic:flags.gachaPublic,token,fetcher:bounded,assertScope,approvedSnapshot:snap,renderMenu:renderCache,strictPixels:true,reportPhase:report,acceptVerifiedSnapshot:s=>{snap=s;}});
  if(res.created!==24||res.reused!==0||res.aliasesCreated!==24||res.posts!==72||res.linked!==0||res.publicationAllowed!==false)fail();
  results.push(res);
 }
 if(await assertScope()!==true||!await sameFlags()||posts!==144)fail();
 return {versions:results.map(r=>r.version),created:48,aliasesCreated:48,posts,calls,linked:0,defaultChanged:false,publicationAllowed:false,retryAllowed:false};
}
module.exports={prepareProductionV4Pair};
