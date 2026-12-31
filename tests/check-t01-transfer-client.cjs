'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
require('../d1-staging/app-native/d1-tournament-entry-transfer.js');
const T=globalThis.SMD1TournamentEntryTransfer,C=T.CHUNK;
const sha=b=>createHash('sha256').update(b).digest('hex');
const bytes=(n,magic)=>{const b=Buffer.alloc(n,12);b.write(magic);return b;};
const file=(b,kind='guidance')=>({kind,name:kind+(kind==='guidance'?'.pdf':'.zip'),blob:new Blob([b])});
const make=files=>T.prepareUpload({uploadId:'test-action',tournamentId:'fictional',expectedVersion:3,purpose:'tournament',files});
const PDF=bytes(2097152,'%PDF-1.7\n'),ZIP=bytes(1048576,'PK');
function mock({fault,mutate}={}){
 let manifest,rows=[],state='pending',lost=false;
 const calls=[],expiry=Math.floor(Date.now()/1000)+900,manifestHash='1'.repeat(64);
 const chunks=f=>Math.ceil(f.sizeBytes/C);
 async function call(route,body){
  calls.push(route);let out;
  if(fault?.before===route&&!lost){lost=true;throw Error('lost before commit')}
  switch(route){
   case 'upload-begin':
    manifest=JSON.parse(JSON.stringify(body));rows=manifest.files.map(f=>({...f,sealed:false,chunks:[]}));out={uploadId:body.uploadId,manifestHash,expiresAt:expiry,files:rows.map(f=>({fileNo:f.fileNo,chunkCount:chunks(f),chunkBytes:C}))};break;
   case 'upload-chunk':{
    const f=rows[body.fileNo],i=body.chunkNo,b=Buffer.from(body.data,'base64'),digest=sha(b);
    assert.equal(body.data,b.toString('base64'));assert.equal(Math.min(C,f.sizeBytes-i*C),b.length);assert.ok(!f.chunks.some(c=>c.chunkNo===i));
    f.chunks.push({chunkNo:i,digest,data:b,verified:false});
    out={uploadId:body.uploadId,fileNo:f.fileNo,chunkNo:i,digest,existing:false};break;
   }
   case 'upload-verify':{
    const f=rows[body.fileNo],i=body.chunkNo,c=f.chunks[i];assert.equal(f.chunks.length,chunks(f));assert.equal(i,f.chunks.filter(c=>c.verified).length);assert.equal(c.chunkNo,i);c.verified=true;out={uploadId:body.uploadId,fileNo:f.fileNo,chunkNo:i,digest:c.digest,verified:true,existing:false};break;
   }
   case 'upload-seal':{
    const f=rows[body.fileNo];assert.equal(f.chunks.length,chunks(f));assert.ok(f.chunks.every(c=>c.verified));
    assert.equal(sha(Buffer.concat(f.chunks.map(c=>c.data))),f.contentHash);f.sealed=true;if(rows.every(f=>f.sealed))state='sealed';
    out={uploadId:body.uploadId,fileNo:f.fileNo,contentHash:f.contentHash,sizeBytes:f.sizeBytes,sealed:true};break;
   }
   case 'upload-status':
    out={uploadId:body.uploadId,...(manifest?{manifest,state,manifestHash,expiresAt:expiry,files:rows.map(f=>({fileNo:f.fileNo,sealed:f.sealed,sizeBytes:f.sizeBytes,contentHash:f.contentHash,chunks:f.chunks.map(({chunkNo,digest,verified})=>({chunkNo,digest,verified}))})),...(state==='committed'?{receipt:{operationId:manifest.uploadId}}:{})}:{state:'unknown'})};break;
   default:throw Error(route);
  }
  if(fault?.after===route&&!lost){lost=true;throw Error('lost after commit')}
  return mutate?mutate(route,out):out;
 }
 const finish=async ({uploadId,refs})=>{calls.push('final');assert.equal(uploadId,manifest.uploadId);assert.deepEqual(refs.map(x=>x.contentHash),rows.map(x=>x.contentHash));state='committed';if(fault?.after==='final')throw Error();return {version:4}};
 return {call,finish,calls};
}
(async()=>{
 const p=await make([file(PDF),file(ZIP,'original')]),m=mock();
 const progress=[];assert.equal((await p.upload(m.call,{onProgress:v=>progress.push(v)})).length,2);
 assert.equal(m.calls.filter(x=>x==='upload-chunk').length,38);assert.equal(progress.at(-1).sealedFiles,2);assert.equal(progress.at(-1).verifiedChunks,38);assert.equal(m.calls.filter(x=>x==='upload-verify').length,38);
 assert.deepEqual(await p.finalize(m.finish),{version:4});
 const six=await make(Array.from({length:6},(_,i)=>file(bytes(524288,'%PDF-1.7\n')))),sm=mock();
 assert.equal((await six.upload(sm.call)).length,6);assert.equal(sm.calls.filter(x=>x==='upload-chunk').length,42);
 for(const route of ['upload-begin','upload-chunk','upload-verify','upload-seal']){
  const plan=await make([file(PDF)]),server=mock({fault:{after:route}});
  await assert.rejects(plan.upload(server.call),{code:'TRANSFER_STATUS_REQUIRED'});
  await assert.rejects(plan.upload(server.call),{code:'TRANSFER_STATUS_REQUIRED'});
  const before=server.calls.length;await plan.reconcile(server.call);assert.deepEqual(server.calls.slice(before),['upload-status']);
  await plan.upload(server.call);await plan.finalize(server.finish);
 }
 const rejected=await make([file(PDF)]);let rejectedCalls=0;
 const refusal=async()=>{rejectedCalls++;throw Object.assign(Error('invalid_input'),{code:'invalid_input',httpStatus:400});};
 await assert.rejects(rejected.upload(refusal),{code:'TRANSFER_BEGIN_REJECTED'});
 await assert.rejects(rejected.upload(refusal),{code:'TRANSFER_STATUS_REQUIRED'});assert.equal(rejectedCalls,1);
 const authLost=await make([file(PDF)]);await assert.rejects(authLost.upload(async()=>{throw Object.assign(Error('forbidden'),{code:'forbidden',httpStatus:403})}),{code:'TRANSFER_STATUS_REQUIRED'});
 const lost=await make([file(PDF)]),none=mock({fault:{before:'upload-chunk'}});
 await assert.rejects(lost.upload(none.call),{code:'TRANSFER_STATUS_REQUIRED'});
 await assert.rejects(lost.reconcile(none.call),{code:'TRANSFER_STATUS_REQUIRED'});
 assert.equal(none.calls.filter(x=>x==='upload-chunk').length,1);
 const noVerify=await make([file(PDF)]),nv=mock({fault:{before:'upload-verify'}});
 await assert.rejects(noVerify.upload(nv.call),{code:'TRANSFER_STATUS_REQUIRED'});
 await assert.rejects(noVerify.reconcile(nv.call),{code:'TRANSFER_STATUS_REQUIRED'});
 await assert.rejects(noVerify.upload(nv.call),{code:'TRANSFER_STATUS_REQUIRED'});assert.equal(nv.calls.filter(x=>x==='upload-verify').length,1);
 for(const tamper of [x=>{x.files[0].chunks[0].digest='0'.repeat(64)},x=>{x.files[0].chunks[0].verified=false;x.files[0].chunks[1].verified=true},x=>{delete x.files[0].chunks[0].verified}]){
  const q=await make([file(PDF)]),sv=mock({fault:{after:'upload-verify'},mutate:(r,v)=>{if(r==='upload-status')tamper(v);return v}});
  await assert.rejects(q.upload(sv.call),{code:'TRANSFER_STATUS_REQUIRED'});
  await assert.rejects(q.reconcile(sv.call),{code:'TRANSFER_PROTOCOL'});assert.equal(sv.calls.filter(x=>x==='upload-verify').length,1);
 }
 const final=await make([file(PDF)]),done=mock({fault:{after:'final'}});
 await final.upload(done.call);await assert.rejects(final.finalize(done.finish),{code:'TRANSFER_STATUS_REQUIRED'});
 assert.deepEqual(await final.reconcile(done.call),{state:'committed',receipt:{operationId:final.manifest.uploadId}});
 await assert.rejects(final.finalize(done.finish),{code:'TRANSFER_STATUS_REQUIRED'});assert.equal(done.calls.filter(x=>x==='final').length,1);
 const stale=await make([file(PDF)]),st=mock({fault:{after:'upload-chunk'},mutate:(r,v)=>{if(r==='upload-status')v.manifestHash='2'.repeat(64);return v}});
 await assert.rejects(stale.upload(st.call),{code:'TRANSFER_STATUS_REQUIRED'});await assert.rejects(stale.reconcile(st.call),{code:'TRANSFER_PROTOCOL'});
 const badReceipt=await make([file(PDF)]),bad=mock({mutate:(r,v)=>{if(r==='upload-chunk')v.digest='0'.repeat(64);return v}});
 await assert.rejects(badReceipt.upload(bad.call),{code:'TRANSFER_STATUS_REQUIRED'});assert.equal(bad.calls.includes('upload-seal'),false);
 const stop=await make([file(PDF)]),abort=new AbortController(),ab=mock();
 await assert.rejects(stop.upload(ab.call,{signal:abort.signal,onProgress:v=>{if(v.uploadedChunks===1)abort.abort()}}),{code:'TRANSFER_CANCELLED'});
 assert.equal(ab.calls.includes('final'),false);assert.equal(ab.calls.includes('upload-seal'),false);
 await assert.rejects(make([file(bytes(PDF.length+1,'%PDF'))]),{code:'TRANSFER_INPUT'});await assert.rejects(make([file(bytes(ZIP.length+1,'PK'),'original')]),{code:'TRANSFER_INPUT'});
 await assert.rejects(make([file(PDF),file(ZIP,'copy'),file(bytes(1,'P'))]),{code:'TRANSFER_INPUT'});
 let calls=[];
 const read=(b,mode='guidance',change=(_r,x)=>x,options={})=>T.download(async (r,k)=>{
  calls.push(r);const h=sha(b);
  if(r==='document-manifest')return change(r,{version:4,contentHash:h,sizeBytes:b.length,chunkCount:Math.ceil(b.length/C),chunkBytes:C,...(mode==='copy'?{splitCount:2}:{})});
  assert.equal(r,mode==='public-guidance'?'list':'document-read');
  assert.deepEqual(k,mode==='public-guidance'?{mode:'public-document',tournamentId:'fictional',kind:'guidance',version:4}:{mode:mode==='guidance'?'guidance-original':mode,tournamentId:'fictional',version:4});
  return change(r,{fileBase64:b.toString('base64'),sizeBytes:b.length,contentHash:h,...(mode.includes('guidance')?{version:4}:{}),...(mode==='copy'?{splitCount:2}:{})});
 },{mode,tournamentId:'fictional',version:4},options);
 for(const [b,mode] of [[PDF,'public-guidance'],[PDF,'guidance'],[ZIP,'original'],[ZIP,'copy']]){
  calls=[];assert.equal(sha(Buffer.from(await (await read(b,mode)).arrayBuffer())),sha(b));assert.equal(calls.length,mode.includes('guidance')?1:2);
 }
 // Raw binary has bounded metadata and verified complete bytes, no second request.
 const envelope=(meta,bytes=PDF)=>{const j=Buffer.from(JSON.stringify(meta)),h=Buffer.alloc(4);h.writeUInt32BE(j.length);return new Response(Buffer.concat([h,j,bytes]),{headers:{'content-type':T.PDF_MEDIA}})};
 const pdfMeta={version:4,sizeBytes:PDF.length,contentHash:sha(PDF),actorMemberId:'fixture'};
 const binary=await T.readPdfEnvelope(envelope(pdfMeta));assert.equal(binary.actorMemberId,'fixture');assert.deepEqual(Buffer.from(binary.fileBytes),PDF);
 calls=[];const binaryResult=await T.download(async(r,k,o)=>{calls.push(r);assert.equal(o.pdfBinary,true);return binary;},{mode:'public-guidance',tournamentId:'fictional',version:4});
 assert.deepEqual(Buffer.from(await binaryResult.arrayBuffer()),PDF);assert.deepEqual(calls,['list']);
 for(const bad of [envelope({...pdfMeta,sizeBytes:PDF.length-1}),envelope({...pdfMeta,version:0}),envelope({...pdfMeta,contentHash:'bad'}),envelope({...pdfMeta,extra:'no'}),envelope({...pdfMeta,actorMemberId:'x'.repeat(1200)}),envelope(pdfMeta,Buffer.alloc(PDF.length+1029)),new Response(new Uint8Array(2),{headers:{'content-type':T.PDF_MEDIA}}),new Response(new Uint8Array(2)),new Response(null,{status:403,headers:{'content-type':T.PDF_MEDIA}})])await assert.rejects(T.readPdfEnvelope(bad),{code:'TRANSFER_PROTOCOL'});
 let cancelled=false;
 const oversizedResponse=new Response(new ReadableStream({cancel(){cancelled=true}}),{headers:{'content-type':T.PDF_MEDIA,'content-length':String(PDF.length+1029)}});
 await assert.rejects(T.readPdfEnvelope(oversizedResponse),{code:'TRANSFER_PROTOCOL'});assert.equal(cancelled,true);
 const corrupt=Uint8Array.from(PDF);corrupt[0]^=1;const rejectedBytes=await T.readPdfEnvelope(envelope(pdfMeta,corrupt));
 calls=[];await assert.rejects(T.download(async r=>{calls.push(r);return rejectedBytes;},{mode:'guidance',tournamentId:'fictional',version:4}),{code:'TRANSFER_INTEGRITY'});assert.deepEqual(calls,['document-read']);
 calls=[];await assert.rejects(T.download(async r=>{calls.push(r);return {...binary,version:5};},{mode:'guidance',tournamentId:'fictional',version:4}),{code:'TRANSFER_INTEGRITY'});assert.deepEqual(calls,['document-read']);
 const change=(r,x)=>r!=='document-manifest';
 await assert.rejects(read(PDF,'guidance',(r,x)=>change(r,x)?{...x,fileBase64:'!'+x.fileBase64.slice(1)}:x),{code:'TRANSFER_PROTOCOL'});
 await assert.rejects(read(PDF,'guidance',(r,x)=>change(r,x)?{...x,fileBase64:'A'+x.fileBase64.slice(1)}:x),{code:'TRANSFER_INTEGRITY'});
 calls=[];await assert.rejects(read(PDF,'guidance',(r,x)=>({...x,version:5})),{code:'TRANSFER_INTEGRITY'});assert.deepEqual(calls,['document-read']);
 // A successful response from an older server, without the new version
 // evidence, must still match its authenticated manifest. No retries.
 const old=(r,x)=>{if(r!=='document-manifest')delete x.version;return x;};
 calls=[];assert.equal(sha(Buffer.from(await (await read(PDF,'guidance',old)).arrayBuffer())),sha(PDF));assert.deepEqual(calls,['document-read','document-manifest']);
 calls=[];await assert.rejects(read(PDF,'guidance',(r,x)=>r==='document-manifest'?{...x,version:5}:old(r,x)),{code:'TRANSFER_INTEGRITY'});assert.deepEqual(calls,['document-read','document-manifest']);
 calls=[];await assert.rejects(read(PDF,'guidance',()=>{throw Error('network failure')}),/network failure/);assert.deepEqual(calls,['document-read']);
 await assert.rejects(read(Buffer.from([0]),'guidance',(r,x)=>change(r,x)?{...x,fileBase64:'AB=='}:x),{code:'TRANSFER_PROTOCOL'});
 await assert.rejects(read(ZIP,'copy',(r,x)=>change(r,x)?{...x,splitCount:3}:x),{code:'TRANSFER_INTEGRITY'});
 await assert.rejects(read(PDF,'guidance',(_r,x)=>x,{expectedHash:'0'.repeat(64)}),{code:'TRANSFER_INTEGRITY'});
 const cancelRead=new AbortController();calls=[];await assert.rejects(read(PDF,'guidance',(r,x)=>{cancelRead.abort();return x},{signal:cancelRead.signal}),{code:'TRANSFER_CANCELLED'});assert.deepEqual(calls,['document-read']);
 console.log('Direct authenticated read: maximum PDF one call; XLSX/ZIP two calls and full SHA; stale version/corruption/split mismatch/cancellation rejected');
 console.log('Synthetic bounded upload/download: exact caps, six files, no-resend reconciliation, cancellation and integrity passed');
})().catch(e=>{console.error(e);process.exitCode=1});
