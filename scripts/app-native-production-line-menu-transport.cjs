'use strict';
// GEN54: fixed LINE-only additive menu transport. No credential acquisition,
// provider default, Cloudflare/D1/GAS/Worker access or execution authority.
// Instantiate once per authorized candidate; an error permanently poisons it.
const MAX_CALLS=120,MAX_POSTS=75,MAX_MENUS=25;
const MENU_ID=/^richmenu-[a-f0-9]{32}$/;
const API='https://api.line.me/v2/bot',DATA='https://api-data.line.me/v2/bot';
const SNAPSHOTS=new Set(['/info','/channel/webhook/endpoint','/richmenu/list','/richmenu/alias/list','/user/all/richmenu']);
const MISSING=new Set(['/channel/webhook/endpoint','/user/all/richmenu']);
const fail=()=>{throw Error('PRODUCTION_MENU_TRANSPORT_NO_GO')};
const json=x=>JSON.stringify(x);
function createLineMenuTransport(options){return createLineMenuTransportFor(options,12)}
// Separate offline-only fixed scope; the original V12 API never accepts it.
function createOfflineEntryMenuTransport(options,version){if(![14,15].includes(version))fail();return createLineMenuTransportFor(options,version)}
// #1221 dormant registration adapter: callers cannot supply definitions or
// aliases. Both environments get an exact catalog and the existing 24/72/120
// boundary; no existing production/stage workflow calls this factory.
async function createOfflineV4MenuTransport({environment,full,profilePublic,gachaPublic,tournament,fetcher,token}={}){
 const {v4Catalog}=await import('../d1-staging/app-native/rich-menu-v4.mjs');
 const c=v4Catalog({environment,full,profilePublic,gachaPublic,tournament});
 const entries=Object.entries(c.definitions).map(([key,definition])=>({definition,alias:c.aliases[key]}));
 return createLineMenuTransportFor({fetcher,token,entries},c.version,true);
}
// Fixed prospective recovery scope: stage V16 only, exact first definition
// and immutable image digest. No existing-image mutation unless an authenticated
// list proved the ID, the image GET returned 404, and the caller rechecks inventory.
async function createStageV4RecoveryTransport({full,profilePublic,gachaPublic,fetcher,token,recovery}={}){
 const {v4Catalog}=await import('../d1-staging/app-native/rich-menu-v4.mjs');
 if(full!=='2012771887-50YzlwL5'||profilePublic!==true||gachaPublic!==true||!MENU_ID.test(recovery?.id||'')||! /^[a-f0-9]{64}$/.test(recovery?.digest||''))fail();
 const c=v4Catalog({environment:'stage',full,profilePublic,gachaPublic,tournament:false});
 const entries=Object.entries(c.definitions).map(([key,definition])=>({definition,alias:c.aliases[key]}));
 if(recovery.name!==entries[0].definition.name)fail();
 if(recovery.strictPixels===true&&(!Buffer.isBuffer(recovery.reference)||recovery.reference.length>1000000))fail();
 if(recovery.diagnostic!==undefined&&(typeof recovery.diagnostic!=='function'||!Buffer.isBuffer(recovery.reference)||recovery.reference.length>1000000||require('node:crypto').createHash('sha256').update(recovery.reference).digest('hex')!==recovery.digest))fail();
 return createLineMenuTransportFor({fetcher,token,entries,recovery:Object.freeze({...recovery})},16,true);
}
// #1249 stage-only offline transport. Catalog definitions are not caller input.
async function createOfflineStageA48Transport({full,tournament,fetcher,token}={}){
 if(full!=='2012771887-50YzlwL5'||typeof tournament!=='boolean')fail();
 const {a48Catalog}=await import('../d1-staging/app-native/rich-menu-a48.mjs');
 const c=a48Catalog({environment:'stage',full,tournament,profilePublic:true,gachaPublic:true});
 return createLineMenuTransportFor({fetcher,token,entries:Object.entries(c.definitions).map(([key,definition])=>({definition,alias:c.aliases[key]}))},c.version,true);
}
// #1249 production-only additive transport. It cannot accept stage URLs,
// caller-provided definitions, default/individual assignment, or recovery writes.
async function createOfflineProductionA48Transport({full,tournament,fetcher,token}={}){
 if(full!=='2012934945-MPGHJQwN'||typeof tournament!=='boolean')fail();
 const {a48Catalog}=await import('../d1-staging/app-native/rich-menu-a48.mjs');
 const c=a48Catalog({environment:'production',full,tournament,profilePublic:true,gachaPublic:true});
 return createLineMenuTransportFor({fetcher,token,entries:Object.entries(c.definitions).map(([key,definition])=>({definition,alias:c.aliases[key]}))},c.version,true,true);
}
function createLineMenuTransportFor({fetcher,token,entries,inspectOnly=false,allowDefaultUnobservable=false,recovery=null}={},version,v4=false,a48Production=false){
 const rev4=version!==12,a48=v4&&[18,19].includes(version),maxMenus=a48?12:rev4?24:MAX_MENUS,maxPosts=a48?36:rev4?72:MAX_POSTS,maxCalls=a48?72:MAX_CALLS;
 if(rev4&&(inspectOnly||allowDefaultUnobservable))fail();
 if(typeof inspectOnly!=='boolean'||typeof allowDefaultUnobservable!=='boolean'||inspectOnly&&allowDefaultUnobservable||typeof fetcher!=='function'||typeof token!=='string'||!/^\S{30,500}$/.test(token)||!Array.isArray(entries)||entries.length!==maxMenus)fail();
 const byName=new Map(),byAlias=new Map(),created=new Map(),prior=new Map(),readable=new Set(),sent=new Set();
 const keys=new Set();
 if(rev4&&!v4)for(const [role,available] of [['member',['member']],['manager',['member','manager']],['admin',['member','manager','admin']]])for(const h of ['h','n'])for(const tab of available)for(let step=0;step<(h==='h'&&tab==='member'?5:1);step++)keys.add(role+'-'+h+'-'+tab+(tab==='member'?'-'+step:''));
 if(rev4&&!v4&&keys.size!==maxMenus)fail();
 for(const e of entries){
  if(!e||typeof e.alias!=='string'||!(v4?(a48?(a48Production?/^zs-prd-v(?:18|19)-11-[a-z0-9_-]+$/:/^zs-v(?:18|19)-11-[a-z0-9_-]+$/).test(e.alias):/^zs-(?:prd-)?v(?:16|17)-(?:00|10|11)-[a-z0-9_-]+$/.test(e.alias))&&e.alias.length<=32:/^zs-prd-[a-z0-9_-]{1,25}$/.test(e.alias))||typeof e.definition?.name!=='string'||(!v4&&(rev4?!keys.has(e.definition.name.slice(('ZS-D1-PRD-v'+version+'-').length))||!e.definition.name.startsWith('ZS-D1-PRD-v'+version+'-')||e.alias!=='zs-prd-v'+version+'-'+e.definition.name.slice(('ZS-D1-PRD-v'+version+'-').length):!/^ZS-D1-PRD-(?:v12-.+|sky-registration)$/.test(e.definition.name)))||byName.has(e.definition.name)||byAlias.has(e.alias))fail();
  const v=Object.freeze({name:e.definition.name,alias:e.alias,body:json(e.definition)});
  byName.set(v.name,v);byAlias.set(v.alias,v);
 }
 let calls=0,posts=0,terminal=false,busy=false,inventory=false,recoveryMissing=false,recoveryVerified=false;
 return async (url,o={})=>{
  if(terminal||busy){terminal=true;fail()}
  busy=true;
  try{
   if(++calls>maxCalls||typeof url!=='string'||o.redirect!=='manual'||o.headers?.authorization!=='Bearer '+token||!['GET','POST'].includes(o.method))fail();
   const isGet=o.method==='GET',isData=url.startsWith(DATA+'/'),prefix=isData?DATA:API;
   if(!url.startsWith(prefix+'/'))fail();
   const p=url.slice(prefix.length),image=/^\/richmenu\/(richmenu-[a-f0-9]{32})\/content$/.exec(p);
   let intent=null,create=null;
   if(isGet){
    if(o.body!==undefined||!(isData?image&&inventory&&readable.has(image[1]):SNAPSHOTS.has(p)))fail();
   }else{
    if(inspectOnly||!inventory||++posts>maxPosts)fail();
    if(isData){
     if(!image||!(created.has(image[1])||recovery&&image[1]===recovery.id&&recoveryMissing&&!recoveryVerified)||o.headers['content-type']!=='image/png'||!(o.body instanceof Uint8Array)||o.body.byteLength<100||o.body.byteLength>1000000)fail();
     if(recovery&&image[1]===recovery.id&&require('node:crypto').createHash('sha256').update(o.body).digest('hex')!==recovery.digest)fail();
     intent='image:'+image[1];
    }else{
     if(o.headers['content-type']!=='application/json'||typeof o.body!=='string')fail();
     let b;try{b=JSON.parse(o.body)}catch{fail()}
     if(p==='/richmenu'){
      create=byName.get(b?.name);if(!create||create.body!==o.body||[...prior.values()].includes(create.name))fail();
      intent='create:'+create.name;
     }else if(p==='/richmenu/alias'){
      const e=byAlias.get(b?.richMenuAliasId);
      if(!e||Object.keys(b).length!==2||!(created.get(b.richMenuId)===e.name&&sent.has('image:'+b.richMenuId)||recovery&&b.richMenuId===recovery.id&&e.name===recovery.name&&recoveryVerified))fail();
      intent='alias:'+e.alias;
     }else fail();
    }
    if(sent.has(intent))fail();
    // Claim before any network activity; errors and ambiguous acknowledgements
    // never release a claim or permit retry.
    sent.add(intent);
   }
   const initialImageRead=recovery&&isGet&&isData&&image?.[1]===recovery.id&&!recoveryVerified&&!recoveryMissing&&!sent.has('image:'+recovery.id);
   const diagnostic=initialImageRead&&recovery.diagnostic;
   if(diagnostic)diagnostic({phase:'ALLOWED_REQUEST'});
   let r;
   try{r=await fetcher(url,o);}catch(e){if(diagnostic)diagnostic({phase:'FETCH_REJECTED',kind:e?.name==='TimeoutError'?'TIMEOUT':'OTHER'});throw e;}
   if(diagnostic)diagnostic({phase:'HTTP_RESPONSE',...require('./app-native-stage-v4-image-diagnostics.cjs').responseFacts(r)});
   if(terminal||!r||r.redirected!==false||typeof r.headers?.get!=='function'||r.headers.get('retry-after')!==null||r.status===429||!(r.ok===true&&r.status===200||isGet&&!isData&&MISSING.has(p)&&r.status===404||recovery&&isGet&&isData&&image?.[1]===recovery.id&&!recoveryVerified&&!recoveryMissing&&!sent.has('image:'+recovery.id)&&r.status===404||(inspectOnly||allowDefaultUnobservable)&&isGet&&!isData&&p==='/user/all/richmenu'&&r.status===403))fail();
   if(isGet&&!isData&&p==='/richmenu/list'&&!inventory){
    const v=await r.clone().json(),rows=v?.richmenus;
    if(!Array.isArray(rows)||rows.length>1000)fail();
    for(const row of rows){
     if(!MENU_ID.test(row?.richMenuId||'')||typeof row.name!=='string'||prior.has(row.richMenuId))fail();
     prior.set(row.richMenuId,row.name);
     if(byName.has(row.name))readable.add(row.richMenuId);
    }
    if(recovery&&prior.get(recovery.id)!==recovery.name)fail();
    inventory=true;
   }
   if(recovery&&isGet&&isData&&image?.[1]===recovery.id){
    if(r.status===404){recoveryMissing=true;if(diagnostic)diagnostic({phase:'IMAGE_NOT_FOUND'});}
    else {
     let b;
     try{
      if(recovery.strictPixels===true){b=await require('./app-native-stage-v4-strict-pixels.cjs').boundedPng(r.clone());}
      else if(diagnostic){
       // Bound diagnostic bytes before decoding; do not persist or emit them.
       const reader=r.clone().body?.getReader();if(!reader)throw Error('NO_BODY');
       let size=0;const chunks=[];
       try{while(true){const v=await reader.read();if(v.done)break;size+=v.value.length;if(size>1000000){diagnostic({phase:'BODY_LIMIT',bytesExceedLimit:true});void reader.cancel();throw Error('BODY_LIMIT');}chunks.push(Buffer.from(v.value));}}finally{reader.releaseLock();}
       b=Buffer.concat(chunks,size);
      }else b=Buffer.from(await r.clone().arrayBuffer());
     }catch(e){if(diagnostic)diagnostic({phase:'BODY_READ_REJECTED'});throw e;}
     const byteMatch=b.length<=1000000&&require('node:crypto').createHash('sha256').update(b).digest('hex')===recovery.digest;
     if(recovery.strictPixels===true){
      const pixelMatch=byteMatch?'EXACT_BYTES':require('./app-native-stage-v4-strict-pixels.cjs').exactPixels(recovery.reference,b);
      if(diagnostic)diagnostic({phase:'STRICT_BODY_FACTS',byteMatch,pixelMatch,referenceBytes:recovery.reference.length,observedBytes:b.length});
      if(!byteMatch&&pixelMatch!=='MATCH')fail();
     }else{
      if(diagnostic)diagnostic({phase:'BODY_FACTS',...require('./app-native-stage-v4-image-diagnostics.cjs').imageFacts(recovery.reference,b)});
      if(!byteMatch)fail();
     }
     recoveryVerified=true;
    }
   }
   if(create){
    const v=await r.clone().json(),id=v?.richMenuId;
    if(!MENU_ID.test(id||'')||prior.has(id)||created.has(id))fail();
    created.set(id,create.name);readable.add(id);
   }
   if(!isGet&&!create){
    // LINE's successful content/alias responses are empty or an empty JSON
    // object. An unexpected acknowledgement is a terminal unknown outcome.
    const ack=await r.clone().text();
    if(ack.length>1024||ack.trim()!==''&&ack.trim()!=='{}')fail();
   }
   if(terminal)fail();
   return r;
  }catch{terminal=true;fail()}finally{busy=false}
 };
}
module.exports={createLineMenuTransport,createOfflineEntryMenuTransport,createOfflineV4MenuTransport,createStageV4RecoveryTransport,createOfflineStageA48Transport,createOfflineProductionA48Transport,MAX_CALLS,MAX_POSTS};
