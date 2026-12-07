'use strict';
// Reuse reviewed GEN9 candidate route driver (3403486d) with the sole
// post-deployment change: exact proven self DO namespace, no external refs.
const {summarize}=require('./shared-role-isolated-reference-audit.cjs');
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5',TARGET='zenryoku-smash-shared-role-isolated',SESSION_MS=120000;
const fail=code=>{throw Error('ISOLATED_PRIVATE_'+code)};
const limitedProviderStop=e=>['ISOLATED_INIT_HTTPS_RATE_LIMIT','ISOLATED_INIT_HTTPS_ACCESS_DENIED','ISOLATED_PRIVATE_HTTPS_ROUTE_IDENTITY'].includes(e?.message);
function referencesMatch(w,namespace){
 const r=w?.references;
 if(!r||Object.keys(r).sort().join(',')!=='dispatch_namespace_outbounds,domains,durable_objects,queues,workers'||Object.values(r).some(v=>!Array.isArray(v)))return false;
 if(r.durable_objects.length!==1||['dispatch_namespace_outbounds','domains','queues','workers'].some(k=>r[k].length))return false;
 const d=r.durable_objects[0];return d?.worker_id===HTTPS_WORKER_ID&&d.worker_name===TARGET&&d.namespace_id===namespace;
}
const HTTPS_WORKER_ID='5d5a776ed15e45bdbff8d7c4ad6d5ca7';
const HTTPS_WORKER_URL='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/workers/workers/'+HTTPS_WORKER_ID;
function createLimitedHttpsRoute({request,proveActive,namespace,emit=()=>{},clock=Date.now}={}){
 if(typeof request!=='function'||typeof proveActive!=='function'||typeof emit!=='function'||typeof clock!=='function'||typeof namespace!=='string'||!/^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.test(namespace))fail('HTTPS_ROUTE_SCOPE');
 let used=false;
 const blocked=limitedProviderStop;
 const foreign=w=>w&&(typeof w.id==='string'&&w.id!==HTTPS_WORKER_ID||typeof w.name==='string'&&w.name!==TARGET);
 const read=async()=>{
  const w=await request('GET',HTTPS_WORKER_URL,null);
  const refs=w?.references;
  if(w?.id!==HTTPS_WORKER_ID||w.name!==TARGET)fail('HTTPS_ROUTE_IDENTITY');
  if(!Number.isFinite(Date.parse(w.deployed_on))||w.logpush!==false||w.observability?.enabled!==false||w.observability?.logs?.enabled!==false||w.observability?.traces?.enabled!==false||JSON.stringify(w.tags)!==JSON.stringify(['zs-shared-role-isolated-20261206'])||!Array.isArray(w.tail_consumers)||w.tail_consumers.length||!referencesMatch(w,namespace)||typeof w.subdomain?.enabled!=='boolean'||w.subdomain?.previews_enabled!==false)fail('HTTPS_ROUTE_TARGET');
  return w.subdomain.enabled;
 };
 const set=async enabled=>{
  emit({kind:enabled?'HTTPS_OPEN_INTENT':'HTTPS_CLOSE_INTENT'});
  const w=await request('PATCH',HTTPS_WORKER_URL,{subdomain:{enabled,previews_enabled:false}});
  if(foreign(w))fail('HTTPS_ROUTE_IDENTITY');
  if(w?.id!==HTTPS_WORKER_ID||w.name!==TARGET||w.subdomain?.enabled!==enabled||w.subdomain?.previews_enabled!==false)fail('HTTPS_ROUTE_ACK');
  if(await read()!==enabled)fail('HTTPS_ROUTE_READBACK');
  emit({kind:enabled?'HTTPS_OPEN_VERIFIED':'HTTPS_CLOSE_VERIFIED'});
 };
 return async({window,run}={})=>{
  if(used)fail('HTTPS_ROUTE_REUSE');used=true;
  if(typeof run!=='function'||typeof window!=='string'||!/^\d{13}:\d{13}$/.test(window))fail('HTTPS_ROUTE_SCOPE');
  const [start,end]=window.split(':').map(Number),fresh=()=>end-start===SESSION_MS&&clock()>=start&&clock()<end;
  if(!fresh()||await read()!==false||await proveActive({window})!==true||!fresh())fail('HTTPS_ROUTE_PRECHECK');
  let result,failed=false,closeFailed=false,providerBlocked=null,closeError=null;
  try{
   await set(true);
   if(!fresh()||await proveActive({window})!==true||!fresh())fail('HTTPS_ROUTE_PRECHECK');
   result=await run();
   if(result?.calls!==34||result.scenarioCompleted!==true)fail('HTTPS_ROUTE_RESULT');
  }catch(e){failed=true;providerBlocked=blocked(e)?e:null;}
  // An uncertain open is reconciled by readback, never re-opened. Closing is
  // a distinct protective operation, not a retry of the open/test. A lost
  // close acknowledgment never triggers a second PATCH.
  try{
   if(providerBlocked)throw providerBlocked;
   let needsClose=true;
   try{needsClose=await read();}
   catch(e){
    // Prior fixed-ID proof succeeded and opening was attempted. If the state
    // read is unavailable, attempt exactly one protective close. Never write
    // if a returned record positively identifies a different resource.
    if(blocked(e))throw e;
    emit({kind:'HTTPS_OPEN_STATE_UNKNOWN_PROTECTIVE_CLOSE'});
   }
   if(needsClose){
    emit({kind:'HTTPS_CLOSE_INTENT'});
    let ack=false;
    try{
     const w=await request('PATCH',HTTPS_WORKER_URL,{subdomain:{enabled:false,previews_enabled:false}});
     if(foreign(w))fail('HTTPS_ROUTE_IDENTITY');
     ack=w?.id===HTTPS_WORKER_ID&&w.name===TARGET&&w.subdomain?.enabled===false&&w.subdomain?.previews_enabled===false;
    }catch(e){if(blocked(e))throw e;}
    // A lost close ACK is never retried; one independent read may reconcile.
    if(await read()!==false)fail('HTTPS_CLOSE_RECONCILE');
    emit({kind:ack?'HTTPS_CLOSE_VERIFIED':'HTTPS_CLOSE_ACK_UNKNOWN_READBACK_VERIFIED'});
   }else emit({kind:'HTTPS_ALREADY_CLOSED_VERIFIED'});
  }catch(e){closeFailed=true;closeError=e;}
  if(closeFailed){if(blocked(closeError))throw closeError;fail('HTTPS_CLOSE_RECONCILE');}
  if(failed)fail('HTTPS_ROUTE_RECONCILE');
  return {...result,routeClosedVerified:true};
 };
}
module.exports={createLimitedHttpsRoute,referencesMatch};
if(require.main===module)(async()=>{
 const assert=require('node:assert/strict'),n='a'.repeat(32),t=Date.now(),window=t+':'+(t+120000);
 for(const mode of ['ok','foreign','lostOpen','lostClose','rate','denied','failedTest','identityDrift','unknownClose']){
  let enabled=false,open=0,close=0,tests=0;
  const w=()=>({id:mode==='identityDrift'&&open?'foreign':HTTPS_WORKER_ID,name:TARGET,deployed_on:new Date(t).toISOString(),logpush:false,observability:{enabled:false,logs:{enabled:false},traces:{enabled:false}},tags:['zs-shared-role-isolated-20261206'],tail_consumers:[],references:{dispatch_namespace_outbounds:[],domains:[],durable_objects:[{worker_id:HTTPS_WORKER_ID,worker_name:TARGET,namespace_id:mode==='foreign'?'b'.repeat(32):n}],queues:[],workers:[]},subdomain:{enabled,previews_enabled:false}});
  const driver=createLimitedHttpsRoute({namespace:n,clock:()=>t,proveActive:async()=>true,request:async(method,url,body)=>{
   assert.equal(url,HTTPS_WORKER_URL);
   if(method==='GET'){if(mode==='unknownClose'&&close)throw Error('unknown');return w()}
   assert.equal(method,'PATCH');assert.equal(body.subdomain.previews_enabled,false);
   if(body.subdomain.enabled){open++;if(mode==='rate'||mode==='denied')throw Error(mode==='rate'?'ISOLATED_INIT_HTTPS_RATE_LIMIT':'ISOLATED_INIT_HTTPS_ACCESS_DENIED');enabled=true;if(mode==='lostOpen')throw Error('lost')}
   else{close++;enabled=false;if(mode==='lostClose')throw Error('lost')}
   return w();
  }});
  const run=()=>driver({window,run:async()=>{tests++;if(mode==='failedTest')throw Error('test');return {calls:34,scenarioCompleted:true}}});
  if(['ok','lostClose'].includes(mode)){assert.equal((await run()).routeClosedVerified,true);assert.deepEqual([open,close,tests,enabled],[1,1,1,false]);}
  else {await assert.rejects(run,/ISOLATED_/);if(mode==='foreign')assert.deepEqual([open,close,tests],[0,0,0]);else if(['rate','denied','identityDrift'].includes(mode))assert.deepEqual([open,close,tests],[1,0,0]);else assert.deepEqual([open,close,tests,enabled],[1,1,mode==='lostOpen'?0:1,false]);}
  await assert.rejects(run,/REUSE/);
 }
 console.log('GEN10 recovery route mock PASS');
})().catch(()=>{console.error('GEN10_RECOVERY_ROUTE_OFFLINE_FAIL');process.exitCode=1});
