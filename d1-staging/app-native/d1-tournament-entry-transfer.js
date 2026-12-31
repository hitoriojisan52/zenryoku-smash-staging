/* T01 bounded transport. No credentials, URLs, persistent data or network policy here. */
((root)=>{
'use strict';
const CHUNK=87381, PDF=2097152, ZIP=1048576, TOTAL=3145728, MAX=6;
const PDF_MEDIA='application/vnd.zs.entry-pdf', PDF_META_MAX=1024;
const purposeKinds={tournament:['guidance','original','copy'],'document-original':['original'],'document-guidance':['guidance'],'document-copy':['copy'],'document-layout':['original']};
const hex=/^[0-9a-f]{64}$/;
const kinds=['guidance','original','copy'];
const readModes=[...kinds,'public-guidance'];
function sameManifest(x,y){
 if(!x||typeof x!=='object'||Object.keys(x).length!==5||
  !['uploadId','tournamentId','expectedVersion','purpose'].every(k=>Object.hasOwn(x,k)&&x[k]===y[k])||
  !Array.isArray(x.files)||x.files.length!==y.files.length)return false;
 return y.files.every((f,i)=>x.files[i]&&Object.keys(x.files[i]).length===Object.keys(f).length&&Object.entries(f).every(([k,v])=>Object.hasOwn(x.files[i],k)&&x.files[i][k]===v));
}
const count=n=>Math.ceil(n/CHUNK);
const sizeAt=(size,i)=>Math.min(CHUNK,size-i*CHUNK);
const int=(x,min=0)=>Number.isSafeInteger(x)&&x>=min;
function error(code,cause){const e=new Error(code,{cause});e.code=code;return e}
function check(ok,code='TRANSFER_PROTOCOL'){if(!ok)throw error(code)}
const present=s=>typeof s==='string'&&s.length>0&&s.length<=256;
const cancel=s=>{if(s?.aborted)throw error('TRANSFER_CANCELLED')};
function cap(kind){return kind==='guidance'||kind==='public-guidance'?PDF:ZIP;}
async function digest(bytes){return Array.from(new Uint8Array(await root.crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');}
function encode(v){let s='';for(let i=0;i<v.length;i+=8192)s+=String.fromCharCode(...v.subarray(i,i+8192));return root.btoa(s);}
function decode(s,n){
 check(typeof s==='string'&&s.length===4*Math.ceil(n/3)&&/^[A-Za-z0-9+/]+={0,2}$/.test(s));
 if(typeof Uint8Array.fromBase64==='function'){let bytes;try{bytes=Uint8Array.fromBase64(s,{lastChunkHandling:'strict'})}catch{throw error('TRANSFER_PROTOCOL')}check(bytes.length===n);return bytes;}
 let raw;try{raw=root.atob(s)}catch{throw error('TRANSFER_PROTOCOL')}
 check(raw.length===n);
 const b=Uint8Array.from(raw,c=>c.charCodeAt(0));check(encode(b)===s);return b;
}
// Consume at most the established PDF size plus bounded metadata; do not
// trust content-length or hand partial/unverified bytes to the renderer.
async function readPdfEnvelope(response){
 check(response?.ok===true&&response.status===200&&!response.redirected&&response.headers.get('content-type')===PDF_MEDIA&&response.body,'TRANSFER_PROTOCOL');
 const max=PDF+PDF_META_MAX+4,declared=response.headers.get('content-length'),expected=declared!==null&&!response.headers.get('content-encoding')?Number(declared):null;
 if(!(expected===null||(/^\d+$/.test(declared)&&int(expected,5)&&expected<=max))){try{await response.body.cancel()}catch{}throw error('TRANSFER_PROTOCOL');}
 const all=new Uint8Array(expected??max),reader=response.body.getReader();let length=0,complete=false;
 try{for(;;){const x=await reader.read();if(x.done){complete=true;break;}check(x.value instanceof Uint8Array&&length+x.value.length<=all.length,'TRANSFER_PROTOCOL');all.set(x.value,length);length+=x.value.length;}}finally{if(!complete)try{await reader.cancel()}catch{}reader.releaseLock();}
 check(length>4&&(expected===null||length===expected),'TRANSFER_PROTOCOL');
 const n=new DataView(all.buffer).getUint32(0);check(n>0&&n<=PDF_META_MAX&&4+n<length,'TRANSFER_PROTOCOL');
 let meta;try{meta=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(all.subarray(4,4+n)))}catch{throw error('TRANSFER_PROTOCOL')}
 check(meta&&typeof meta==='object'&&!Array.isArray(meta)&&Object.keys(meta).every(k=>['version','sizeBytes','contentHash','actorMemberId'].includes(k))&&int(meta.version,1)&&int(meta.sizeBytes,1)&&meta.sizeBytes<=PDF&&meta.sizeBytes===length-4-n&&typeof meta.contentHash==='string'&&hex.test(meta.contentHash)&&(!Object.hasOwn(meta,'actorMemberId')||present(meta.actorMemberId)),'TRANSFER_PROTOCOL');
 return {...meta,fileBytes:all.subarray(4+n,length)};
}
function notify(o,value){try{o?.(Object.freeze(value));}catch{/* observers cannot change transfer */}}
async function prepareUpload({uploadId,tournamentId,expectedVersion,purpose,files},options={}){
 const signal=options.signal;
 check(present(uploadId)&&present(tournamentId)&&int(expectedVersion)&&Object.hasOwn(purposeKinds,purpose)&&Array.isArray(files)&&files.length>=1&&files.length<=MAX,'TRANSFER_INPUT');
 const meta=[],source=[],receipts=[],checked=[],sealed=new Set();let bytes=0,manifestHash=null,expiresAt=null,started=false,busy=false,uncertain=null,finished=false;
 for(let i=0;i<files.length;i++){
  cancel(signal);const f=files[i],blob=f?.blob;
  check(purposeKinds[purpose].includes(f?.kind)&&(f.name==null||present(f.name)&&f.name.length<=120&&(!f.name.includes('/')&&!f.name.includes('\\')))&&
   (f.replaceVersion==null||int(f.replaceVersion))&&(f.splitCount==null||int(f.splitCount,1))&&
   int(blob?.size,1)&&blob.size<=cap(f.kind)&&typeof blob.slice==='function'&&typeof blob.arrayBuffer==='function','TRANSFER_INPUT');
  bytes+=blob.size;check(bytes<=TOTAL,'TRANSFER_INPUT');
  const contentHash=await digest(await blob.arrayBuffer());cancel(signal);
  source.push(blob);receipts.push(new Map());checked.push(new Set());meta.push(Object.freeze({fileNo:i,kind:f.kind,name:f.name??null,replaceVersion:f.replaceVersion??null,sizeBytes:blob.size,contentHash,splitCount:f.splitCount??null}));
 }
 const manifest=Object.freeze({uploadId,tournamentId,expectedVersion,purpose,files:Object.freeze(meta)});
 const refs=Object.freeze(meta.map(({fileNo,contentHash})=>Object.freeze({uploadId,fileNo,contentHash})));
 const progress=(o,phase='upload')=>notify(o,{phase,uploadId,uploadedChunks:receipts.reduce((n,r)=>n+r.size,0),verifiedChunks:checked.reduce((n,r)=>n+r.size,0),totalChunks:meta.reduce((n,f)=>n+count(f.sizeBytes),0),sealedFiles:sealed.size,totalFiles:meta.length});
 const chunk=async(f,i)=>new Uint8Array(await source[f.fileNo].slice(i*CHUNK,(i+1)*CHUNK).arrayBuffer());
 function acceptBegin(x){
  check(x?.uploadId===uploadId&&hex.test(x.manifestHash)&&int(x.expiresAt,1)&&Array.isArray(x.files)&&x.files.length===meta.length&&
   x.files.every((f,i)=>f?.fileNo===i&&f.chunkBytes===CHUNK&&f.chunkCount===count(meta[i].sizeBytes)));
  manifestHash=x.manifestHash;expiresAt=x.expiresAt;started=true;
 }
 function fresh(){if(expiresAt!==null&&Math.floor(Date.now()/1000)>=expiresAt)throw error('TRANSFER_EXPIRED');}
 async function mutate(call,phase,route,body,accept){
  uncertain=phase;
  try{const r=await call(route,body);accept(r);uncertain=null;return r;}
  catch(e){
   // The exact initial invalid-input response is before any new set write.
   // Other replies (including auth loss after commit) remain uncertain.
   if(phase==='begin'&&e?.httpStatus===400&&e.code==='invalid_input'){uncertain=null;finished=true;throw error('TRANSFER_BEGIN_REJECTED',e);}
   throw error('TRANSFER_STATUS_REQUIRED',e);
  }
 }
 async function lock(fn){check(!busy,'TRANSFER_BUSY');busy=true;try{return await fn();}finally{busy=false}}
 async function upload(call,{signal,onProgress}={}){
  return lock(async()=>{
   check(!finished&&!uncertain,'TRANSFER_STATUS_REQUIRED');check(typeof call==='function','TRANSFER_INPUT');cancel(signal);
   if(!started)await mutate(call,'begin','upload-begin',manifest,acceptBegin);
   progress(onProgress);
   for(const f of meta){
    const i=f.fileNo;if(sealed.has(i))continue;
    for(let j=0;j<count(f.sizeBytes);j++){
     if(receipts[i].has(j))continue;
     cancel(signal);fresh();const b=await chunk(f,j),hash=await digest(b);cancel(signal);
     await mutate(call,`chunk:${i}:${j}`,'upload-chunk',{uploadId,fileNo:i,chunkNo:j,data:encode(b)},x=>{
      check(x?.uploadId===uploadId&&x.fileNo===i&&x.chunkNo===j&&x.digest===hash&&typeof x.existing==='boolean');receipts[i].set(j,hash);
     });
     progress(onProgress);
    }
    for(let j=0;j<count(f.sizeBytes);j++){
     if(checked[i].has(j))continue;
     cancel(signal);fresh();progress(onProgress,'verify');
     await mutate(call,`verify:${i}:${j}`,'upload-verify',{uploadId,fileNo:i,chunkNo:j},x=>{
      check(x?.uploadId===uploadId&&x.fileNo===i&&x.chunkNo===j&&x.digest===receipts[i].get(j)&&x.verified===true&&typeof x.existing==='boolean');checked[i].add(j);
     });
     progress(onProgress,'verify');
    }
    cancel(signal);fresh();progress(onProgress,'seal');
    await mutate(call,`seal:${i}`,'upload-seal',{uploadId,fileNo:i},x=>{
     check(x?.uploadId===uploadId&&x.fileNo===i&&x.sealed===true&&x.sizeBytes===f.sizeBytes&&x.contentHash===f.contentHash);sealed.add(i);
    });
    progress(onProgress,'seal');
   }
   return refs;
  });
 }
 async function finalize(send,{signal}={}){
  return lock(async()=>{
   check(!finished&&!uncertain&&sealed.size===meta.length,'TRANSFER_STATUS_REQUIRED');check(typeof send==='function','TRANSFER_INPUT');
   cancel(signal);fresh();uncertain='final';
   try{const result=await send({uploadId,refs});finished=true;uncertain=null;return result;}
   catch(e){throw error('TRANSFER_STATUS_REQUIRED',e)}
  });
 }
 async function reconcile(call,{signal}={}){
  return lock(async()=>{
   check(typeof call==='function','TRANSFER_INPUT');cancel(signal);
   const x=await call('upload-status',{uploadId});cancel(signal);
   check(x?.uploadId===uploadId);
   if(x.state==='expired'||x.state==='cancelled')throw error('TRANSFER_EXPIRED');
   // Absence alone is not sufficient proof that an interrupted begin will not commit.
   if(!['pending','sealed','committed'].includes(x.state))throw error('TRANSFER_STATUS_REQUIRED');
   check(hex.test(x.manifestHash)&&(manifestHash===null?sameManifest(x.manifest,manifest):x.manifestHash===manifestHash)&&
    int(x.expiresAt,1)&&(expiresAt===null||x.expiresAt===expiresAt)&&Array.isArray(x.files)&&x.files.length===meta.length);
   const verified=[],nextChecked=[],nextSealed=new Set();
   for(let i=0;i<meta.length;i++){
    const f=meta[i],got=x.files[i],seen=new Map(),seenChecked=new Set(),old=receipts[i];
    check(got?.fileNo===i&&got.sizeBytes===f.sizeBytes&&got.contentHash===f.contentHash&&typeof got.sealed==='boolean'&&Array.isArray(got.chunks)&&got.chunks.length<=count(f.sizeBytes));
    for(const row of got.chunks){
     cancel(signal);const j=row?.chunkNo;
     check(int(j)&&j<count(f.sizeBytes)&&!seen.has(j)&&hex.test(row.digest)&&typeof row.verified==='boolean');
     check(row.digest===(old.get(j)??await digest(await chunk(f,j))));seen.set(j,row.digest);if(row.verified)seenChecked.add(j);
    }
    if(x.state!=='committed'){for(const [j,hash] of old)check(seen.get(j)===hash);for(const j of checked[i])check(seenChecked.has(j));}
    for(let j=0;j<seenChecked.size;j++)check(seenChecked.has(j));
    if(seenChecked.size)check(seen.size===count(f.sizeBytes));
    check(!sealed.has(i)||got.sealed);if(got.sealed){check(x.state==='committed'&&seen.size===0||seen.size===count(f.sizeBytes)&&seenChecked.size===count(f.sizeBytes));nextSealed.add(i);}
    verified.push(seen);nextChecked.push(seenChecked);
   }
   if(x.state!=='pending')check(nextSealed.size===meta.length);
   if(x.state==='committed')check(x.receipt?.operationId===uploadId);
   cancel(signal);manifestHash=x.manifestHash;expiresAt=x.expiresAt;started=true;
   for(let i=0;i<verified.length;i++){receipts[i]=verified[i];checked[i]=nextChecked[i];}for(const i of nextSealed)sealed.add(i);
   if(x.state==='committed'){finished=true;uncertain=null;return {state:x.state,receipt:x.receipt};}
   fresh();
   // Missing receipt for the exact interrupted mutation may still be in flight.
   let known=!uncertain||uncertain==='begin';
   if(uncertain?.startsWith('chunk:')){const [,i,j]=uncertain.split(':');known=receipts[+i].has(+j);}
   if(uncertain?.startsWith('verify:')){const [,i,j]=uncertain.split(':');known=checked[+i].has(+j);}
   if(uncertain?.startsWith('seal:'))known=sealed.has(+uncertain.split(':')[1]);
   if(!known)throw error('TRANSFER_STATUS_REQUIRED');uncertain=null;return {state:x.state,refs:sealed.size===meta.length?refs:null};
  });
 }
 return Object.freeze({manifest,upload,finalize,reconcile});
}
async function download(call,{mode,tournamentId,version},{signal,onProgress,mime='application/octet-stream',expectedHash=null,expectedSize=null,expectedSplitCount=undefined}={}){
 check(typeof call==='function'&&readModes.includes(mode)&&present(tournamentId)&&int(version),'TRANSFER_INPUT');cancel(signal);
 const key={mode,tournamentId,version};
 // PDF viewers use the existing authenticated full reader, which now binds
 // the selected immutable row version to its server-verified hash and size.
 // No extra round trip is needed on the current server. Old-server success
 // without a version still uses the original authenticated manifest witness;
 // explicit invalid version or failed/unknown read never gets retried.
 if(mode==='guidance'||mode==='public-guidance'){
  const publicGuidance=mode==='public-guidance',route=publicGuidance?'list':'document-read';
  const body=publicGuidance?{mode:'public-document',tournamentId,kind:'guidance',version}:{mode:'guidance-original',tournamentId,version};
  const r=await call(route,body,{pdfBinary:true});cancel(signal);
  check(r&&hex.test(r.contentHash)&&int(r.sizeBytes,1)&&r.sizeBytes<=cap(mode)&&(r.splitCount??null)===null,'TRANSFER_INTEGRITY');
  check((expectedHash==null||expectedHash===r.contentHash)&&(expectedSize==null||expectedSize===r.sizeBytes)&&(expectedSplitCount===undefined||expectedSplitCount===null),'TRANSFER_INTEGRITY');
  if(Object.hasOwn(r,'fileBytes'))check(r.version===version&&r.fileBytes instanceof Uint8Array&&r.fileBytes.byteLength===r.sizeBytes&&!Object.hasOwn(r,'fileBase64'),'TRANSFER_INTEGRITY');
  if(!Object.hasOwn(r,'version')){
   const m=await call('document-manifest',key);cancel(signal);
   check(m?.version===version&&m.contentHash===r.contentHash&&m.sizeBytes===r.sizeBytes&&m.chunkBytes===CHUNK&&m.chunkCount===count(r.sizeBytes)&&(m.splitCount??null)===null,'TRANSFER_INTEGRITY');
  }else check(r.version===version,'TRANSFER_INTEGRITY');
  const bytes=Object.hasOwn(r,'fileBytes')?r.fileBytes:decode(r.fileBase64,r.sizeBytes);check(await digest(bytes)===r.contentHash,'TRANSFER_INTEGRITY');cancel(signal);
  const totalChunks=count(r.sizeBytes);notify(onProgress,{phase:'download',loadedChunks:totalChunks,totalChunks});return new root.Blob([bytes],{type:mime});
 }
 const m=await call('document-manifest',key);cancel(signal);
 check(m?.version===version&&hex.test(m.contentHash)&&int(m.sizeBytes,1)&&m.sizeBytes<=cap(mode)&&m.chunkBytes===CHUNK&&m.chunkCount===count(m.sizeBytes));
 check((expectedHash==null||expectedHash===m.contentHash)&&(expectedSize==null||expectedSize===m.sizeBytes)&&(expectedSplitCount===undefined||expectedSplitCount===(m.splitCount??null)),'TRANSFER_INTEGRITY');
 // DO-enabled capacity mode already routes both of these existing
 // authenticated document readers through the internal compute binding.
 // Keep the manifest as the immutable version/size/hash witness; retrieve
 // the bounded complete document in ONE existing call instead of 25
 // sequential chunk calls. No public URL or new DB access path.
 const publicGuidance=mode==='public-guidance';
 const route=publicGuidance?'list':'document-read';
 const body=publicGuidance?{mode:'public-document',tournamentId,kind:'guidance',version}:{mode:mode==='guidance'?'guidance-original':mode,tournamentId,version};
 cancel(signal);const r=await call(route,body);cancel(signal);
 check(r?.contentHash===m.contentHash&&r.sizeBytes===m.sizeBytes&&(r.splitCount??null)===(m.splitCount??null),'TRANSFER_INTEGRITY');
 const bytes=decode(r.fileBase64,m.sizeBytes);
 check(await digest(bytes)===m.contentHash,'TRANSFER_INTEGRITY');cancel(signal);
 notify(onProgress,{phase:'download',loadedChunks:m.chunkCount,totalChunks:m.chunkCount});
 return new root.Blob([bytes],{type:mime});
}

// Only explicit local Blob fields are transformed. No binary data in final JSON.
async function prepareMutation(route,body,operationId,enabled){
 const fields=[],files=[],add=(kind,blob,name=null,replaceVersion=null,splitCount=null,set)=>{
  files.push({kind,blob,name,replaceVersion,splitCount});fields.push(set);
 };
 const clean={...body,operationId};
 if(route==='tournament'){
  if(body.originalBlobs){delete clean.originalBlobs;clean.originals={};for(const [k,blob] of Object.entries(body.originalBlobs))add(k==='template'?'original':k,blob,null,null,null,v=>clean.originals[k]=v);}
  if(body.attachments?.some(a=>a.blob)){clean.attachments=body.attachments.map(a=>{const {blob,...meta}=a;const out={...meta};add(a.kind==='template'?'original':a.kind,blob,a.name,a.replaceVersion,null,v=>out[enabled?'fileRef':'fileBase64']=v);return out;});}
  if(body.registration?.templateBlob){const {templateBlob,...rest}=body.registration;clean.registration=rest;add('original',templateBlob,null,null,null,v=>clean.registration[enabled?'templateRef':'templateBase64']=v);}
 }else if(route==='document-save'&&(body.fileBlob||body.templateBlob)){
  const {fileBlob,templateBlob,...rest}=body;Object.assign(clean,rest);delete clean.fileBlob;delete clean.templateBlob;
  const kind=body.mode==='guidance-original'?'guidance':body.mode==='copy'?'copy':'original';
  add(kind,fileBlob??templateBlob,null,null,body.splitCount??null,v=>clean[templateBlob?(enabled?'templateRef':'templateBase64'):(enabled?'fileRef':'fileBase64')]=v);
 }
 if(!files.length)return {body:clean,plan:null};
 const purpose=route==='tournament'?'tournament':({'guidance-original':'document-guidance',original:'document-original',copy:'document-copy','registration-layout':'document-layout'})[body.mode];
 check(purpose,'TRANSFER_INPUT');
 if(!enabled){
  let total=0;for(let i=0;i<files.length;i++){const f=files[i];check(f.blob?.size>0&&f.blob.size<=cap(f.kind)/2&&(total+=f.blob.size)<=TOTAL/2,'TRANSFER_INPUT');fields[i](encode(new Uint8Array(await f.blob.arrayBuffer())));}
  return {body:clean,plan:null};
 }
 const plan=await prepareUpload({uploadId:operationId,tournamentId:body.tournamentId,expectedVersion:body.expectedVersion,purpose,files});
 clean.uploadId=operationId;
 return {body:clean,plan,bind(refs){check(refs.length===fields.length);for(let i=0;i<refs.length;i++)fields[i](refs[i]);}};
}
root.SMD1TournamentEntryTransfer=Object.freeze({prepareUpload,prepareMutation,download,CHUNK,PDF_MEDIA,readPdfEnvelope});

})(globalThis);
