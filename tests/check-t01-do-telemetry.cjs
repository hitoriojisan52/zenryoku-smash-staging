'use strict';
const assert=require('node:assert/strict'),{pairedTelemetry}=require('../scripts/t01-transfer-do-telemetry.cjs');
const worker='zenryoku-smash-t01-transfer-isolated',origin='https://t01-capacity-isolated.invalid',pins={worker,origin,version:'11111111-1111-1111-1111-111111111111',objectId:'2'.repeat(64)};
const traceId='3'.repeat(16),path='/d1-app/v1/tournament-entry/upload-begin',x={traceId,path,status:200,method:'POST',endToEndMs:120};
const record=(model,id,cpu)=>({dataset:'cloudflare-workers',$metadata:{id,service:worker,type:'cf-worker-event'},$workers:{scriptName:worker,scriptVersion:{id:pins.version},eventType:'fetch',executionModel:model, ...(model==='durableObject'?{entrypoint:'T01TransferCompute',durableObjectId:pins.objectId}:{}),outcome:'ok',cpuTimeMs:cpu,wallTimeMs:100,event:{request:{url:origin+path,method:x.method,headers:{'x-zs-t01-trace':traceId}},response:{status:200}}}});
const result=events=>({run:{accountId:'5817f07a73dbb56011012074ce1b11c5',dry:true,status:'COMPLETED'},statistics:{abr_level:1},events:{count:events.length,events}});
const pair=()=>[record('stateless','a',3),record('durableObject','b',21)];
const check=(events,expected=[x],p=pins)=>pairedTelemetry(result(events),p,expected);
assert.equal(check(pair()).front.length,1);assert.equal(check(pair()).proof[0].doCpuMs,21);assert.equal(check(pair().slice(0,1)).front.length,0);assert.equal(check(pair().slice(1)).front.length,0);assert.equal(check(pair().reverse()).front.length,1);
for(const [name,mutate] of [
 ['worker-cpu',a=>a[0].$workers.cpuTimeMs=8],['do-cpu',a=>a[1].$workers.cpuTimeMs=1000],['wall',a=>a[0].$workers.wallTimeMs=15001],['do-wall',a=>a[1].$workers.wallTimeMs=15001],['version',a=>a[1].$workers.scriptVersion.id='bad'],['model',a=>a[1].$workers.executionModel='stateless'],['namespace-object',a=>a[1].$workers.durableObjectId='f'.repeat(64)],['entrypoint',a=>a[1].$workers.entrypoint='Other'],['duplicate-id',a=>a[1].$metadata.id='a'],['duplicate-model',a=>a.push(record('durableObject','c',2))],['unknown-trace',a=>a[1].$workers.event.request.headers['x-zs-t01-trace']='f'.repeat(16)],['status',a=>a[1].$workers.event.response.status=503],['outcome',a=>a[1].$workers.outcome='exception'],['route',a=>a[0].$workers.event.request.url=origin+'/wrong'],['truncated',a=>a[1].$workers.truncated=true],['preview',a=>a[0].$workers.preview=true],['unknown-cpu',a=>a[1].$workers.cpuTimeMs=undefined]]){const a=pair();mutate(a);assert.throws(()=>check(a),/NO_RETRY/,name);}
assert.throws(()=>check(pair(),[{...x,endToEndMs:15001}]),/END_TO_END/);
const sampled=result(pair());sampled.statistics.abr_level=2;assert.throws(()=>pairedTelemetry(sampled,pins,[x]),/NO_RETRY/);
const incomplete=result(pair());incomplete.events.count=3;assert.throws(()=>pairedTelemetry(incomplete,pins,[x]),/NO_RETRY/);
const observed=new Map(),partA=pair()[0],partB=pair()[1];
assert.equal(pairedTelemetry(result([partA]),pins,[x],new Map(),observed).front.length,0);
assert.equal(pairedTelemetry(result([partA]),pins,[x],new Map(),observed).front.length,0);
assert.equal(pairedTelemetry(result([partB]),pins,[x],new Map(),observed).front.length,1);
assert.throws(()=>pairedTelemetry(result([record('stateless','another',3)]),pins,[x],new Map(),observed),/DUPLICATE_INVOCATION/);
assert.throws(()=>pairedTelemetry(result([record('stateless','a',4)]),pins,[x],new Map(),observed),/DUPLICATE_INVOCATION/);
assert.throws(()=>pairedTelemetry(result([]),pins,[{...x,status:409}],new Map(),observed),/OBSERVATION_IDENTITY/);
assert.throws(()=>pairedTelemetry(result([]),{...pins,objectId:'9'.repeat(64)},[x],new Map(),observed),/OBSERVATION_IDENTITY/);
console.log('PASS paired Worker/DO identity, 8ms/1s/15s thresholds, missing/unmatched/duplicate/sampled and no fabricated CPU');
