'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{performance}=require('node:perf_hooks'),{createHash}=require('node:crypto');
const [candidateArg,runtimeArg,artifactArg]=process.argv.slice(2),candidate=path.resolve(candidateArg),runtime=path.resolve(runtimeArg),artifact=path.resolve(artifactArg);
const {Miniflare,convertV4MiniflareOptions}=require(require.resolve('miniflare',{paths:[runtime]})),provider=require('./t01-transfer-do-provider.cjs');
const fixture=require('./t01-transfer-business-tenth/t01-transfer-cold-provider.cjs').compileFixture(require(path.join(candidate,'scripts/t01-transfer-isolated-fixture.cjs'))),source=fs.readFileSync(artifact,'utf8');
assert.equal(createHash('sha256').update(source).digest('hex'),provider.BUNDLE);
const rev='e8e419abfb54be42266e30ce125ed74f5e2da5ee',id='t01-fiction-'+createHash('sha256').update(rev).digest('hex').slice(0,12),ORIGIN='https://t01-capacity-isolated.invalid',NAME='zenryoku-smash-t01-transfer-isolated',now=Date.now();let sec={T01_GATE:'a'.repeat(64),T01_AUTH:'b'.repeat(64),T01_AUDIT:'c'.repeat(64)},expiry=String(now+890000);
const pins={origin:ORIGIN,worker:NAME,database:'11111111-1111-1111-1111-111111111111',deployment:'22222222-2222-2222-2222-222222222222',version:'33333333-3333-3333-3333-333333333333',revision:rev};
(async()=>{
 const tmp=fs.mkdtempSync('/tmp/t01-do-seg-'); const options=()=>convertV4MiniflareOptions({host:'127.0.0.1',port:0,workers:[{name:'t01-do-local',modules:true,script:source,compatibilityDate:'2026-11-24',d1Databases:{T01_DB:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'},d1Persist:tmp,durableObjects:{T01_COMPUTE:{className:'T01TransferCompute',useSQLite:true}},bindings:{...sec,T01_FIXTURE:id,T01_REVISION:rev,T01_EXPIRES:expiry}}]}); const mf=new Miniflare(options());
 try{
 const readiness=async(over={})=>mf.dispatchFetch(ORIGIN+'/d1-app/v1/t01-compute/readiness',{method:'GET',headers:{authorization:'Bearer '+sec.T01_GATE,'x-zs-t01-trace':'1'.repeat(16),...over}});
 const no=await readiness({authorization:'Bearer '+'0'.repeat(64)});assert.equal(no.status,403);
 const yes=await readiness();assert.equal(yes.status,200);assert.match(yes.headers.get('x-zs-t01-compute-id'),/^[a-f0-9]{64}$/);assert.equal(yes.headers.get('x-zs-t01-trace'),'1'.repeat(16));
 const noTrace=await readiness({'x-zs-t01-trace':'wrong'});assert.equal(noTrace.status,403);
 let db=await mf.getD1Database('T01_DB','t01-do-local');const q=fixture.batch;for(let i=0;i<q.length;i+=25)await db.batch(q.slice(i,i+25).map(x=>db.prepare(x.sql).bind(...x.params)));
const execute=require('./t01-transfer-do-execute.cjs'),plan=require('./t01-transfer-do-plan.cjs');
 const pp={...pins,revision:plan.CANDIDATE};let pending=[],objectId=null,n=0,inject=false,segmentCalls=0;
 const proxy={env:{T01_TARGET:{fetch:async(url,opts)=>{
  const res=await mf.dispatchFetch(url,opts),headers=new Headers(opts.headers),trace=headers.get('x-zs-t01-trace');
  if(new URL(url).pathname.endsWith('/t01-compute/readiness'))objectId=res.headers.get('x-zs-t01-compute-id');else segmentCalls++;
  if(!objectId)throw Error('object not available');
  for(const model of ['stateless','durableObject'])pending.push({dataset:'cloudflare-workers',$metadata:{id:String(++n),service:NAME,type:'cf-worker-event'},$workers:{scriptName:NAME,scriptVersion:{id:pp.version},eventType:'fetch',executionModel:model,...(model==='durableObject'?{entrypoint:'T01TransferCompute',durableObjectId:objectId}:{}),outcome:inject&&segmentCalls===59&&model==='stateless'?'canceled':'ok',cpuTimeMs:model==='stateless'?2:25,wallTimeMs:50,event:{request:{url,method:opts.method,headers:{'x-zs-t01-trace':trace}},response:{status:res.status}}}});
  return res;
 }}}};
 const observe=async()=>{const events=pending;pending=[];return {bytes:Buffer.byteLength(JSON.stringify(events))||1,result:{run:{accountId:plan.ACCOUNT,dry:true,status:'COMPLETED'},statistics:{abr_level:1},events:{count:events.length,events}}};};
 const createReady=()=>execute.verifyReadiness({proxy,pins:pp,gate:sec.T01_GATE,expires:Number(expiry),observe,check:async()=>true});
 const readSnapshot=async plan=>{const out=await db.batch(plan.map(x=>db.prepare(x.sql).bind(...x.params)));return Object.fromEntries(plan.map((x,i)=>[x.name,out[i].results]));};
 const proveBoundary=async()=>provider.boundaryReceipt({database:pp.database,version:pp.version,deployment:pp.deployment,validUntil:Date.now()+90000});
 let prev=null,completed=[],total=0;
 for(let index=0;index<5;index++){
 if(index){const rand=require('node:crypto').randomBytes;sec=Object.fromEntries(['T01_GATE','T01_AUTH','T01_AUDIT'].map(k=>[k,rand(32).toString('hex')]));expiry=String(Date.now()+890000);await mf.setOptions(options());db=await mf.getD1Database('T01_DB','t01-do-local');}
 let ready=await createReady();segmentCalls=0;
 if(index===4){
  inject=true;await assert.rejects(()=>execute.executeSegment({proxy,ready,gate:sec.T01_GATE,expires:Number(expiry),observe,proveBoundary,readSnapshot,index,priorSnapshotSha256:prev,completed}),/ADAPTER_OR_WITNESS_NO_RETRY/);assert.equal(segmentCalls,61);
  const resume=require('./t01-transfer-do-resume.cjs'),snapshot=await readSnapshot(require('./t01-transfer-do-segment-runner.cjs').snapshotPlan(id)),archive=(await db.prepare(resume.archivePlan.sql).bind(...resume.archivePlan.params).all()).results;
  const resumed=resume.proveResume(snapshot,prev,archive,{productionTimes:false});assert.throws(()=>resume.proveResume(snapshot,'0'.repeat(64),archive,{productionTimes:false}),/PREIMAGE/);const corrupt=structuredClone(archive);corrupt[0].data='AAAA';assert.throws(()=>resume.proveResume(snapshot,prev,corrupt,{productionTimes:false}),/ARCHIVE/);
  prev=resumed;inject=false;pending=[];const rand=require('node:crypto').randomBytes;sec=Object.fromEntries(['T01_GATE','T01_AUTH','T01_AUDIT'].map(k=>[k,rand(32).toString('hex')]));expiry=String(Date.now()+890000);await mf.setOptions(options());db=await mf.getD1Database('T01_DB','t01-do-local');ready=await createReady();segmentCalls=0;total+=47;
 }
 const result=await execute.executeSegment({proxy,ready,gate:sec.T01_GATE,expires:Number(expiry),observe,proveBoundary,readSnapshot,index,priorSnapshotSha256:prev,completed,resumeFinalRead:index===4});
 assert.equal(result.requests,index===4?28:execute.counts[index]);assert.equal(result.pairedTelemetryPassed,true);assert.equal(result.full21CasePassed,false);
 prev=result.businessWitnessSha256;const witnessRows=await db.batch(provider.retainedWitnessPlan().map(x=>db.prepare(x.sql).bind(...x.params)));assert.equal(provider.verifyWitness(witnessRows.map(x=>x.results),prev),true);assert.throws(()=>provider.verifyWitness(witnessRows.map(x=>x.results),'0'.repeat(64)),/WITNESS/);completed.push(execute.order[index]);total+=result.requests;console.log(JSON.stringify({localOnly:true,mockTelemetry:true,segment:result.segment,requests:result.requests,snapshots:result.snapshots,groups:result.groups,actualProvider:false}));
 }
 assert.equal(total,429);assert.equal((await db.prepare('PRAGMA foreign_key_check').all()).results.length,0);
 console.log('PASS local exact adapters four completed segments plus 47 paired prior XLSX requests and 28 resumed requests (429 verified including three fresh auth requests)');
 }finally{await mf.dispose();fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error('STOP',e.message,e.partial&&{calls:e.partial.calls,observed:e.partial.observed,last:e.partial.evidence?.at(-1)?.name});process.exitCode=1;});
