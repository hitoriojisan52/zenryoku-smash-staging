'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const VERSION='6.5.438',PREFIX='receipt-pdf-'+VERSION+'/';
function loadPdfAssets(root=process.env.ZS_RECEIPT_PDF_DIST){
 if(!root||!fs.statSync(root).isDirectory())throw Error('PDF_DIST_MISSING');
 const entries={};
 function add(rel){
  const p=path.join(root,rel);if(!fs.statSync(p).isFile())throw Error('PDF_ASSET_MISSING');
  const bytes=fs.readFileSync(p),ext=path.extname(rel);
  if(ext==='.mjs'||ext==='.js'||/LICENSE/.test(rel))entries[PREFIX+rel]=bytes.toString('utf8');
  else{const type=ext==='.wasm'?'application/wasm':ext==='.ttf'?'font/ttf':ext==='.otf'?'font/otf':'application/octet-stream';entries[PREFIX+rel]={type,base64:bytes.toString('base64')};}
 }
 for(const f of ['build/pdf.mjs','build/pdf.worker.mjs','build/pdf.renderer.mjs','LICENSE'])add(f);
 if(!entries[PREFIX+'build/pdf.mjs'].includes(VERSION)||!entries[PREFIX+'build/pdf.worker.mjs'].includes(VERSION))throw Error('PDF_RELEASE_VERSION');
 for(const dir of ['cmaps','standard_fonts','wasm','iccs']){
  const dirPath='web/'+dir,names=fs.readdirSync(path.join(root,dirPath));
  for(const name of names)if(/^[A-Za-z0-9_.-]+$/.test(name)&&(/\.(bcmap|pfb|ttf|otf|wasm|icc|icm|mjs|js)$/.test(name)||name.startsWith('LICENSE')))add(dirPath+'/'+name);
 }
 if(Object.keys(entries).length<100)throw Error('PDF_SUPPORT_ASSETS_MISSING');
 const size=Object.values(entries).reduce((n,v)=>n+(typeof v==='string'?Buffer.byteLength(v):Buffer.from(v.base64,'base64').length),0);
 if(size>20*1024*1024||Object.keys(entries).length>1000)throw Error('PDF_STATIC_ASSET_BUDGET');
 return entries;
}
// The only public static paths are verified upstream library files. No
// business routes, HTML, receipt documents, member data or credentials.
const typeFor=(name,v)=>typeof v==='object'?v.type:/LICENSE/.test(name)?'text/plain':'text/javascript';
const assetConfig={
 html_handling:'none',not_found_handling:'none',run_worker_first:false,
 _headers:'/d1-app/'+PREFIX+'*\n  Cache-Control: public, max-age=31536000, immutable\n  X-Content-Type-Options: nosniff\n  Cross-Origin-Resource-Policy: same-origin\n  Referrer-Policy: no-referrer\n  Content-Security-Policy: default-src \'none\'; script-src \'self\' \'wasm-unsafe-eval\'; connect-src \'self\'; worker-src \'self\'\n'
};
async function stagePdfAssets(c,workerName,fetcher=fetch,assets=loadPdfAssets()){
 const stop=()=>{throw Error('ZS_APP_STAGE_NO_GO_PDF_STATIC_ASSET_UPLOAD');};
 if(workerName!=='zenryoku-smash-app-native-business-stage'||!/^[a-f0-9]{32}$/i.test(c.account)||!c.workerToken)stop();
 const manifest={},byHash=new Map(),base='https://api.cloudflare.com/client/v4/accounts/'+c.account;
 for(const [name,v] of Object.entries(assets)){
  if(!name.startsWith(PREFIX)||!(/^(build\/pdf(?:\.worker|\.renderer)?\.mjs|LICENSE|web\/(?:cmaps|standard_fonts|wasm|iccs)\/[A-Za-z0-9_.-]+)$/.test(name.slice(PREFIX.length))))stop();
  const bytes=typeof v==='string'?Buffer.from(v,'utf8'):Buffer.from(v.base64,'base64'),type=typeFor(name,v),data=bytes.toString('base64');
  const hash=crypto.createHash('sha256').update(data+path.extname(name).slice(1)).digest('hex').slice(0,32);
  if(bytes.length>20*1024*1024||bytes.length===0)stop();
  if(byHash.has(hash)&&(byHash.get(hash).data!==data||byHash.get(hash).type!==type))stop();
  byHash.set(hash,{data,type});
  manifest['/d1-app/'+name]={hash,size:bytes.length};
 }
 if(!Object.keys(manifest).length||Object.keys(manifest).length>1000)stop();
 async function post(endpoint,token,body,json=false){
  let res,v;try{res=await fetcher(base+endpoint,{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,...(json?{'content-type':'application/json'}:{})},body,signal:AbortSignal.timeout(60000)});v=await res.json();}catch{stop();}
  if(!res.ok||res.redirected||v?.success!==true)stop();return {status:res.status,result:v.result};
 }
 const tokenOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(x)&&x.length<10000;
 const {result:session}=await post('/workers/scripts/'+workerName+'/assets-upload-session',c.workerToken,JSON.stringify({manifest}),true);
 if(!tokenOk(session?.jwt)||!Array.isArray(session.buckets))stop();
 let jwt=session.jwt;const seen=new Set();
 for(let i=0;i<session.buckets.length;i++){
  const bucket=session.buckets[i];if(!Array.isArray(bucket)||!bucket.length)stop();
  const form=new FormData();
  for(const hash of bucket){const x=byHash.get(hash);if(!x||seen.has(hash))stop();seen.add(hash);form.append(hash,new Blob([x.data],{type:x.type}),hash);}
  const v=await post('/workers/assets/upload?base64=true',session.jwt,form);
  if(i===session.buckets.length-1){if(v.status!==201||!tokenOk(v.result?.jwt))stop();jwt=v.result.jwt;}else if(v.status===201)stop();
 }
 return {jwt,config:assetConfig};
}
async function inspectPdfAssets(origin,fetcher=fetch,assets=loadPdfAssets()){
 // Check actual versioned public bytes and security headers, not a status
 // alone. Only static library assets are downloaded here.
 try{
  const names=['build/pdf.mjs','build/pdf.worker.mjs'];
  const sample=Object.keys(assets).find(n=>n.endsWith('.bcmap'));if(sample)names.push(sample.slice(PREFIX.length));
  for(const rel of names){
   const v=assets[PREFIX+rel];if(!v)return false;
   const res=await fetcher(origin+'/d1-app/'+PREFIX+rel,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(30000)});
   if(res.status!==200||res.redirected||!res.headers.get('cache-control')?.includes('immutable')||res.headers.get('x-content-type-options')!=='nosniff'||!res.headers.get('content-security-policy')?.includes("connect-src 'self'"))return false;
   const actual=Buffer.from(await res.arrayBuffer()),expected=typeof v==='string'?Buffer.from(v):Buffer.from(v.base64,'base64');
   if(actual.length!==expected.length||!crypto.timingSafeEqual(crypto.createHash('sha256').update(actual).digest(),crypto.createHash('sha256').update(expected).digest()))return false;
  }
  return true;
 }catch{return false;}
}
module.exports={loadPdfAssets,VERSION,PREFIX,stagePdfAssets,inspectPdfAssets,assetConfig};

