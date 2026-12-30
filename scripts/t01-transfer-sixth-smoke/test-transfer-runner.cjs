'use strict';
const assert=require('node:assert/strict'),{runTransfer,snapshotPlan,WORKER,ORIGIN}=require('./t01-transfer-runner.cjs'),{fixture}=require('../../candidate/scripts/t01-stage-load-evidence.cjs'),{createHash}=require('node:crypto');
const id='t01-fiction-abcdefghijkl',pins={origin:ORIGIN,worker:WORKER,database:'11111111-1111-1111-1111-111111111111',version:'22222222-2222-2222-2222-222222222222',deployment:'33333333-3333-3333-3333-333333333333',revision:'a'.repeat(40)},scope={fixtureId:id,year:2027,isolated:true,noOutboundLine:true},fx=fixture(),hash=b=>createHash('sha256').update(b).digest('hex');
function fake(kind='pass',options={}){
 const pin=options.pins??pins,sc=options.scope??scope,id=sc.fixtureId;
 let n=0,now=options.now??1800000000000,commits=0,measured=0,state=null;const traces=new Map(),rows=Object.fromEntries(snapshotPlan(id).map(x=>[x.name,[]]));rows.marker=[{fixture_id:id,revision:sc.fixtureRevision??pin.revision}];
 const request=async a=>{
  n++;now+=100;
  const route=a.path.split('/').at(-1),b=a.body,traceId=a.traceId;let data={},cookies=[];
  if(kind==='unknown'&&route==='upload-verify')throw Error('unknown');
  if(kind==='ttl'&&route==='upload-chunk')now+=899000;
  if(route==='challenge'){data.challenge='fictional-challenge';cookies=['__Host-zs_app_browser=fake; Secure'];}
  else if(route==='exchange'){cookies=['__Host-zs_app_session=fake; Secure'];}
  else if(route==='session')data={active:true,admin:true,tournamentEntryAvailable:true,csrfToken:'fictional-csrf'};
  else if(route==='upload-begin'){state={upload_id:b.uploadId,target_id:b.tournamentId,manifest_hash:'b'.repeat(64),state:'open'};rows.uploads=[state];data={uploadId:b.uploadId,manifestHash:state.manifest_hash,expiresAt:Math.floor(now/1000)+900,files:b.files.map(f=>({fileNo:f.fileNo,chunkCount:Math.ceil(f.sizeBytes/87381),chunkBytes:87381}))};}
  else if(route==='upload-chunk'||route==='upload-verify'){const bytes=fx.pdfMax.subarray(b.chunkNo*87381,(b.chunkNo+1)*87381);data={uploadId:b.uploadId,fileNo:b.fileNo,chunkNo:b.chunkNo,digest:hash(bytes),existing:false,...(route==='upload-verify'?{verified:true}:{})};}
  else if(route==='upload-seal')data={uploadId:b.uploadId,fileNo:b.fileNo,contentHash:fx.manifest.pdfMax,sizeBytes:fx.pdfMax.length,sealed:true};
  else if(route==='tournament'){commits++;state.state='committed';data={operationId:b.operationId,tournamentId:b.tournamentId,version:1,publicDocuments:[{contentHash:fx.manifest.pdfMax,sizeBytes:fx.pdfMax.length,version:1,name:'max.pdf'}]};rows.operations=[{operation_id:b.operationId,tournament_id:id,response_json:JSON.stringify({...data,_entryWriteVersion:2})}];rows.versions=[{kind:'guidance',tournament_id:id,content_hash:fx.manifest.pdfMax,size_bytes:fx.pdfMax.length,version:1,operation_id:b.operationId}];rows.tournaments=[{tournament_id:id,version:1}];}
  else if(route==='document-manifest')data={contentHash:fx.manifest.pdfMax,version:1,sizeBytes:fx.pdfMax.length,chunkCount:25,chunkBytes:87381};
  else if(route==='document-chunk'){const bytes=fx.pdfMax.subarray(b.chunkNo*87381,(b.chunkNo+1)*87381);data={contentHash:fx.manifest.pdfMax,version:1,sizeBytes:bytes.length,chunkNo:b.chunkNo,data:bytes.toString('base64')};if(kind==='hash')data.data='AAAA';}
  else throw Error(route);
  if(kind==='badAck'&&route==='upload-verify')data.digest='c'.repeat(64);
  traces.set(traceId,{scriptName:WORKER,scriptVersion:{id:pin.version},outcome:'ok',cpuTimeMs:kind==='cpu'&&route==='upload-seal'?8:4,wallTimeMs:100,event:{request:{url:ORIGIN+a.path,method:a.method,headers:{'x-zs-t01-trace':traceId}},response:{status:200}}});
  return {status:200,data,cookies,traceId};
 };
 const measureGroup=async group=>{measured++;assert.ok(group.length<=16);now+=100;const a=group.map(x=>traces.get(x.traceId));if(kind==='missing'&&group.some(x=>x.path.endsWith('upload-verify')))a.pop();return a;};
 const checkBoundary=async()=>({verified:true,account:'5817f07a73dbb56011012074ce1b11c5',worker:WORKER,databaseId:pin.database,revision:pin.revision,version:pin.version,deployment:pin.deployment,workersDev:false,previewUrls:false,routes:0,crons:0,outboundBindings:0,exclusive:true,quota:true,sampled:false,observationBudgetPass:true,firstUse:true,noProduction:true,preservation:true,validUntil:now+60000});
 return {opts:{pins:pin,scope:sc,request,measureGroup,readFixed:async()=>structuredClone(rows),checkBoundary,fixtures:fx,clock:()=>now,mode:'pdf-smoke'},stats:()=>({n,commits,measured}),traces,advance:ms=>{now+=ms;}};
}
module.exports={fake,scope,pins,fx};
if(require.main===module)(async()=>{let x=fake();const r=await runTransfer(x.opts);assert.equal(r.calls,82);assert.equal(r.evidence.length,82);assert.equal(r.full21CasePassed,false);assert.match(r.businessWitnessSha256,/^[a-f0-9]{64}$/);assert.equal(x.stats().commits,1);const repeat=fake(),r2=await runTransfer(repeat.opts);assert.equal(r2.businessWitnessSha256,r.businessWitnessSha256);
for(const kind of ['cpu','unknown','ttl','missing','badAck','hash']){x=fake(kind);await assert.rejects(()=>runTransfer(x.opts),/NO_RETRY/);assert.equal(x.stats().commits,kind==='hash'?1:0,kind);}
console.log('PASS: fixed PDF smoke 82 calls, strict canary/group/log receipts and full SHA; synthetic CPU/unknown/TTL/trace/ACK/hash failures stop no retry.');
})().catch(e=>{console.error(e);process.exitCode=1;});
