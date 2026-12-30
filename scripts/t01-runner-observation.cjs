'use strict';
// Adapter only: does not modify the candidate implementation or request
// sequence. Emit bounded, non-secret stage markers before any dispatch and
// preserve original failures even if disposal also fails.
const safeCode=e=>/^T01_(?:ISOLATED|PROVIDER|CONTINUATION|RESUME)_[A-Z_]+$/.test(e?.message??'')?e.message:'T01_RUNNER_UNCLASSIFIED';
const fail=x=>{throw Error('T01_RESUME_'+x)};
function instrumentRunner(runner,emit){
 if(typeof runner?.runIsolated!=='function'||typeof emit!=='function')fail('RUNNER');
 return {...runner,async runIsolated(opts){
  let snapshots=0,dispatches=0,cleanupFailure=false,stage='ENTER';
  const mark=(name,fields={})=>{stage=name;emit({phase:'RUNNER_STAGE',name,...fields});};
  const wrapped={...opts,
   proveTarget:async pins=>{mark('TARGET_BEGIN');const p=await opts.proveTarget(pins);mark('TARGET_ACK');return p;},
   readFixed:async(plan,scope)=>{mark('SNAPSHOT_BEGIN',{number:++snapshots,statements:plan.length});const s=await opts.readFixed(plan,scope);mark('SNAPSHOT_ACK',{number:snapshots});return s;},
   getPlatformProxy:async options=>{
    mark('PROXY_BEGIN');const proxy=await opts.getPlatformProxy(options);mark('PROXY_ACK');
    return {env:{T01_TARGET:{fetch:async(...args)=>{
     const id=++dispatches;
     // Never emit URL, body, raw response, cookies, trace secret or headers.
     mark('APP_DISPATCH_INTENT',{number:id});
     try{const r=await proxy.env.T01_TARGET.fetch(...args);mark('APP_RESPONSE',{number:id,status:Number.isInteger(r?.status)?r.status:0,tracePresent:!!r?.headers?.get('x-zs-t01-trace')});return r;}
     catch(e){emit({phase:'APP_RESPONSE_UNKNOWN',number:id,code:safeCode(e),retryAllowed:false});throw e;}
    }}},dispose:async()=>{emit({phase:'RUNNER_CLEANUP_BEGIN'});let timer;try{await Promise.race([Promise.resolve().then(()=>proxy.dispose()),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('T01_RESUME_CLEANUP_TIMEOUT')),8000)})]);emit({phase:'RUNNER_CLEANUP_ACK'});}catch(e){cleanupFailure=true;emit({phase:'RUNNER_CLEANUP_FAILED',code:safeCode(e),retryAllowed:false});}finally{clearTimeout(timer);}}};
   },
   traceOf:async trace=>{mark('TRACE_BEGIN');const t=await opts.traceOf(trace);mark('TRACE_ACK');return t;}
  };
  try{const result=await runner.runIsolated(wrapped);if(cleanupFailure)fail('CLEANUP');return result;}
  catch(e){emit({phase:'RUNNER_STOP',stage,code:safeCode(e),dispatches,snapshots,cleanupFailure,retryAllowed:false});throw e;}
 }};
}
module.exports={instrumentRunner,safeCode};
