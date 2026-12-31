'use strict';
// A pair of independently reported invocations is required for each fixed app
// request. Returning the front event to the existing runner preserves its <8ms
// gate; the DO proof supplements it rather than replacing the original gate.
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5',WORKER='zenryoku-smash-t01-transfer-isolated',ORIGIN='https://t01-capacity-isolated.invalid',CLASS='T01TransferCompute';
const fail=x=>{throw Error('T01_DO_'+x+'_NO_RETRY')};
const hex=(x,n)=>typeof x==='string'&&x.length===n&&/^[a-f0-9]+$/.test(x);
const finite=x=>Number.isFinite(x)&&x>=0;
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
function pairedTelemetry(result,pins,expected,known=new Map(),observed=new Map()){
 if(pins?.worker!==WORKER||pins.origin!==ORIGIN||!uuid(pins.version)||!hex(pins.objectId,64)||!Array.isArray(expected)||!expected.length||expected.length>16||new Set(expected.map(x=>x.traceId)).size!==expected.length||
 result?.run?.accountId!==ACCOUNT||result.run.dry!==true||result.run.status!=='COMPLETED'||result.statistics?.abr_level!==undefined&&result.statistics.abr_level!==1||!Array.isArray(result.events?.events)||result.events.count!==result.events.events.length||result.events.events.length>34)fail('TELEMETRY_SCOPE');
 if(!(observed instanceof Map)||observed.size>850)fail('OBSERVATION_SCOPE');
 const wanted=new Map(expected.map(x=>[x.traceId,x])),eventIds=new Set();
 for(const r of result.events.events){
  const w=r.$workers,req=w?.event?.request,res=w?.event?.response,trace=req?.headers?.['x-zs-t01-trace'],model=w?.executionModel,id=r.$metadata?.id;
  if(r.dataset!=='cloudflare-workers'||r.$metadata?.service!==WORKER||r.$metadata?.type!=='cf-worker-event'||w?.scriptName!==WORKER||w?.scriptVersion?.id!==pins.version||w?.eventType!=='fetch'||w?.truncated===true||w?.preview||!hex(trace,16)||!['stateless','durableObject'].includes(model)||typeof id!=='string'||!id||eventIds.has(id))fail('TRACE_SCOPE');
  eventIds.add(id);
  const x=wanted.get(trace)||known.get(trace);
  if(!x||req.url!==ORIGIN+x.path||req.method!==x.method||res?.status!==x.status||w.outcome!=='ok'||!finite(w.cpuTimeMs)||!finite(w.wallTimeMs)||w.wallTimeMs>15000||
    model==='durableObject'&&(w.entrypoint!==CLASS||w.durableObjectId!==pins.objectId||w.cpuTimeMs>=1000)||
    model==='stateless'&&(w.durableObjectId!==undefined&&w.durableObjectId!==null||w.cpuTimeMs>=8))fail('TRACE_LIMIT_OR_IDENTITY');
  const key=trace+':'+model,record={id,model,trace,objectId:model==='durableObject'?pins.objectId:null,event:{scriptName:WORKER,scriptVersion:{id:pins.version},outcome:w.outcome,cpuTimeMs:w.cpuTimeMs,wallTimeMs:w.wallTimeMs,event:{request:{url:req.url,method:req.method,headers:{'x-zs-t01-trace':trace}},response:{status:res.status}}}};
  const prior=observed.get(key);
  if(prior&&JSON.stringify(prior)!==JSON.stringify(record)||!prior&&[...observed.values()].some(z=>z.id===id))fail('DUPLICATE_INVOCATION');
  if(!prior){if(observed.size>=850)fail('OBSERVATION_LIMIT');observed.set(key,record);}

 }
 const front=[],proof=[];
 for(const x of expected){
  if(!hex(x.traceId,16)||!finite(x.endToEndMs)||x.endToEndMs>15000)fail('END_TO_END');
  const records=['stateless','durableObject'].map(model=>observed.get(x.traceId+':'+model));
  for(let i=0;i<records.length;i++){const z=records[i];if(!z)continue;const e=z.event;
   if(z.trace!==x.traceId||z.model!==['stateless','durableObject'][i]||z.objectId!==(i===1?pins.objectId:null)||e.scriptName!==WORKER||e.scriptVersion.id!==pins.version||e.event.request.url!==ORIGIN+x.path||e.event.request.method!==x.method||e.event.response.status!==x.status)fail('OBSERVATION_IDENTITY');
  }
  const r={stateless:records[0]?.event,durableObject:records[1]?.event};
  if(!r.stateless||!r.durableObject)continue; // Missing archival data may be polled; never resend the invocation.
  front.push(r.stateless);
  proof.push({traceId:x.traceId,path:x.path,status:x.status,workerCpuMs:r.stateless.cpuTimeMs,doCpuMs:r.durableObject.cpuTimeMs,workerWallMs:r.stateless.wallTimeMs,doWallMs:r.durableObject.wallTimeMs,endToEndMs:x.endToEndMs});
 }
 return {front,proof};
}
module.exports={pairedTelemetry};
