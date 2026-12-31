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
 const read=(b,mode='guidance',change=(_r,x)=>x)=>T.download(async (r,k)=>{
  const h=sha(b);
  if(r==='document-manifest')return change(r,{version:4,contentHash:h,sizeBytes:b.length,chunkCount:Math.ceil(b.length/C),chunkBytes:C});
  const part=b.subarray(k.chunkNo*C,(k.chunkNo+1)*C);
  return change(r,{version:4,chunkNo:k.chunkNo,data:part.toString('base64'),sizeBytes:part.length,contentHash:h});
 },{mode,tournamentId:'fictional',version:4});
 for(const [b,mode] of [[PDF,'public-guidance'],[ZIP,'original']])assert.equal(sha(Buffer.from(await (await read(b,mode)).arrayBuffer())),sha(b));
 const change=(r,x)=>r==='document-chunk'&&x.chunkNo===0;
 await assert.rejects(read(PDF,'guidance',(r,x)=>change(r,x)?{...x,data:'!'+x.data.slice(1)}:x),{code:'TRANSFER_PROTOCOL'});
 await assert.rejects(read(PDF,'guidance',(r,x)=>change(r,x)?{...x,data:'A'+x.data.slice(1)}:x),{code:'TRANSFER_INTEGRITY'});
 await assert.rejects(read(PDF,'guidance',(r,x)=>change(r,x)?{...x,version:5}:x),{code:'TRANSFER_PROTOCOL'});
 await assert.rejects(read(Buffer.from([0]),'guidance',(r,x)=>r==='document-chunk'?{...x,data:'AB=='}:x),{code:'TRANSFER_PROTOCOL'});
 let groupedCalls=0;
 const groupedRead=(b,change=(_r,x)=>x)=>T.download(async(r,k)=>{
  const h=sha(b);
  if(r==='document-manifest')return {version:4,contentHash:h,sizeBytes:b.length,chunkCount:Math.ceil(b.length/C),chunkBytes:C,readGroupChunks:3};
  groupedCalls++;assert(k.chunkCount>=1&&k.chunkCount<=3);assert(k.chunkNo%3===0);
  const part=b.subarray(k.chunkNo*C,(k.chunkNo+k.chunkCount)*C);
  return change(r,{version:4,chunkNo:k.chunkNo,chunkCount:k.chunkCount,data:part.toString('base64'),sizeBytes:part.length,contentHash:h});
 },{mode:'guidance',tournamentId:'fictional',version:4});
 assert.equal(sha(Buffer.from(await (await groupedRead(PDF)).arrayBuffer())),sha(PDF));assert.equal(groupedCalls,9);
 await assert.rejects(groupedRead(PDF,(_r,x)=>({...x,chunkCount:1})),{code:'TRANSFER_PROTOCOL'});
 await assert.rejects(groupedRead(PDF,(_r,x)=>({...x,data:'!'+x.data.slice(1)})),{code:'TRANSFER_PROTOCOL'});
 console.log('Grouped reads: 2MiB PDF 25→9 chunk calls; exact hash and corrupt/incorrect group rejection PASS');
 console.log('Synthetic bounded upload/download: exact caps, six files, no-resend reconciliation, cancellation and integrity passed');
})().catch(e=>{console.error(e);process.exitCode=1});
