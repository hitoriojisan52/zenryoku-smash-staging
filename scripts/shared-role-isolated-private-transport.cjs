'use strict';
// GEN186 candidate. No executable live entry point; the reviewed caller must
// establish immutable target/active version, fresh quota, and owner-only lock.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const TARGET = 'zenryoku-smash-shared-role-isolated';
const ACCOUNT = '5817f07a73dbb56011012074ce1b11c5';
const ORIGIN = 'https://shared-role-isolated.invalid';
const BINDING = 'ISOLATED_TARGET';
const MAX_CALLS = 40;
const MAX_RESPONSE_BYTES=16384,MAX_HEADERS_BYTES=8192;
const START_MS=30000,CALL_MS=15000,STOP_MS=10000,SESSION_MS=120000;
const ROUTES = new Map([
  ['auth/liff/challenge','POST'], ['auth/liff/exchange','POST'],
  ['auth/session','GET'], ['auth/logout','POST'],
  ['shared-role/status','POST'], ['shared-role/setup','POST'],
  ['shared-role/begin','POST'], ['shared-role/confirm','POST'],
  ['shared-role/pin-status','POST'], ['shared-role/pin-change','POST']
]);
const fail = code => { throw Error('ISOLATED_PRIVATE_' + code); };
// Bound both headers and body; a response that never finishes must not
// permit subsequent mutations. No response contents are emitted to logs.
async function bounded(work,ms,onLate){
  if(!Number.isFinite(ms)||ms<=0)fail('DEADLINE');
  let timer,timedOut=false;
  const pending=Promise.resolve().then(work);
  pending.then(v=>{if(timedOut&&onLate)Promise.resolve().then(()=>onLate(v)).catch(()=>{});},()=>{});
  try{return await Promise.race([pending,new Promise((_,reject)=>{timer=setTimeout(()=>{timedOut=true;reject(Error('ISOLATED_PRIVATE_DEADLINE'));},ms);})]);}
  finally{clearTimeout(timer);}
}
async function captureResponse(res){
  if(!res||!Number.isInteger(res.status)||res.status<200||res.status>=500||res.status>=300&&res.status<400||typeof res.headers?.get!=='function'||typeof res.headers?.[Symbol.iterator]!=='function'||typeof res.headers?.getSetCookie!=='function')fail('RECONCILE');
  let headerBytes=0;
  for(const [k,v] of res.headers){headerBytes+=Buffer.byteLength(k)+Buffer.byteLength(v);if(headerBytes>MAX_HEADERS_BYTES)fail('RESPONSE_HEADERS');}
  const declared=res.headers.get('content-length');
  if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>MAX_RESPONSE_BYTES))fail('RESPONSE_SIZE');
  let bytes=0,chunks=[];
  if(res.body){
    const reader=res.body.getReader();
    try{
      for(;;){const {value,done}=await reader.read();if(done)break;
        if(!ArrayBuffer.isView(value)||Object.prototype.toString.call(value)!=='[object Uint8Array]'||!Number.isSafeInteger(bytes+value.byteLength)||bytes+value.byteLength>MAX_RESPONSE_BYTES)fail('RESPONSE_SIZE');
        bytes+=value.byteLength;chunks.push(Buffer.from(value));
      }
    }catch(e){void reader.cancel().catch(()=>{});throw e;}finally{reader.releaseLock();}
  }
  // Preserve multiple Set-Cookie headers for the fictional session only.
  const headers=new Headers();
  for(const k of ['content-type','cache-control'])if(res.headers.has(k))headers.set(k,res.headers.get(k));
  for(const v of res.headers.getSetCookie())headers.append('set-cookie',v);
  return new Response([204,205,304].includes(res.status)?null:Buffer.concat(chunks),{status:res.status,headers});
}
function config() {
  return {name:'zs-shared-role-local-proxy',account_id:ACCOUNT,compatibility_date:'2026-11-24',
    workers_dev:false,preview_urls:false,
    services:[{binding:BINDING,service:TARGET,remote:true}]};
}
async function withPrivateTransport({getPlatformProxy,gate,proveTarget,scenario}) {
  if (typeof getPlatformProxy!=='function'||typeof proveTarget!=='function'||
      typeof scenario!=='function'||typeof gate!=='string'||!/^[a-f0-9]{64}$/.test(gate)) fail('SCOPE');
  const started=performance.now();
  const left=()=>SESSION_MS-(performance.now()-started);
  const proof=()=>bounded(proveTarget,Math.min(30000,left()));
  if (await proof()!==true) fail('TARGET');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-isolated-proxy-'));
  let proxy, count=0, stopped=false, result, failed=false, busy=false;
  try {
    const configPath=path.join(dir,'wrangler.json');
    fs.writeFileSync(configPath,JSON.stringify(config()),{mode:0o600,flag:'wx'});
    // Wrangler's authenticated remote binding proxy only; no public URL,
    // no deployment, no D1 binding directly, and no secret in the config.
    // A late successful startup is disposed best-effort, but a timeout is
    // still an indeterminate remote session: never retry or claim remote cleanup.
    proxy=await bounded(()=>getPlatformProxy({configPath,persist:false,remoteBindings:true}),Math.min(START_MS,left()),p=>p?.dispose?.());
    const target=proxy?.env?.[BINDING];
    if(typeof target?.fetch!=='function'||typeof proxy?.dispose!=='function') fail('BINDING');
    const call=async(route,{body,headers={},wrongGate=false}={})=>{
      if(stopped||busy||!ROUTES.has(route)||count>=MAX_CALLS||left()<=0) fail('REQUEST_SCOPE');
      const method=ROUTES.get(route);
      if(method==='GET'&&body!==undefined) fail('METHOD');
      const h=new Headers(headers);
      if([...h.keys()].some(k=>!['cookie','x-csrf-token'].includes(k))||[...h.values()].some(v=>Buffer.byteLength(v)>2048)) fail('HEADER_SCOPE');
      h.set('authorization','Bearer '+(wrongGate?(gate[0]==='0'?'1':'0')+gate.slice(1):gate));
      h.set('origin',ORIGIN);h.set('sec-fetch-site','same-origin');h.set('x-zs-request','1');
      let encoded;
      if(method==='POST'){
        encoded=JSON.stringify(body??{});
        if(typeof encoded!=='string'||Buffer.byteLength(encoded)>8192) fail('BODY_SCOPE');
        h.set('content-type','application/json');
      }
      count++;busy=true;
      try {
        return await bounded(async()=>captureResponse(await target.fetch(ORIGIN+'/d1-app/v1/'+route,{method,headers:h,redirect:'manual',...(method==='POST'?{body:encoded}:{})})),Math.min(CALL_MS,left()));
      } catch { stopped=true;failed=true;fail('RECONCILE'); } finally { busy=false; }
    };
    if(await proof()!==true) fail('TARGET');
    await bounded(()=>scenario(call),left());
    stopped=true;
    if(failed||busy||count<1||await proof()!==true) fail('TARGET');
    result={calls:count,scenarioCompleted:true};
  } catch {failed=true;} finally {
    stopped=true;
    // dispose proves local cleanup only; actual remote preview lifetime remains
    // a separate release gate and is never inferred from this return value.
    try{if(proxy) await bounded(()=>proxy.dispose(),STOP_MS);}catch{failed=true;}
    try{fs.rmSync(dir,{recursive:true,force:true});}catch{failed=true;}
  }
  if(failed) fail('RECONCILE');
  return {...result,proxyDisposed:true};
}
// Reuse the bounded response and exact scenario. No default network client,
// live entry point, resource mutation, retry, or permit issuance here.
const limitedProviderStop=e=>['ISOLATED_INIT_HTTPS_RATE_LIMIT','ISOLATED_INIT_HTTPS_ACCESS_DENIED','ISOLATED_PRIVATE_HTTPS_ROUTE_IDENTITY'].includes(e?.message);
async function withIsolatedHttpsTransport({fetcher,gate,origin,audience,revision,clientId,clientSecret,proveTarget,window,mode,clock=Date.now}={}){
 const {fixedScenario}=require('./shared-role-isolated-scenario-core.cjs');
 if(typeof fetcher!=='function'||typeof proveTarget!=='function'||!/^https:\/\/zenryoku-smash-shared-role-isolated\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.workers\.dev$/.test(origin||'')||!/^[a-f0-9]{40}$/.test(revision||'')||!/^[a-f0-9]{64}$/.test(gate||''))fail(mode==='access'?'ACCESS_SCOPE':'HTTPS_SCOPE');
 const access=mode==='access';
 if(access?(!/^[a-f0-9]{64}$/.test(audience||'')||!/^[A-Za-z0-9._-]{10,200}$/.test(clientId||'')||!(/^(?:[a-f0-9]{64}|cfast_[A-Za-z0-9]{48})$/).test(clientSecret||'')||clientSecret===gate||window!==undefined):(mode!=='limited'||audience!==undefined||clientId!==undefined||clientSecret!==undefined||typeof window!=='string'||!/^\d{13}:\d{13}$/.test(window)))fail(access?'ACCESS_SCOPE':'HTTPS_SCOPE');
 const [start,end]=access?[0,0]:window.split(':').map(Number);
 if(!access&&(typeof clock!=='function'||end-start!==SESSION_MS||clock()<start||clock()>=end))fail('HTTPS_WINDOW');
 const started=performance.now(),left=()=>Math.min(SESSION_MS-(performance.now()-started),access?SESSION_MS:end-clock());
 const proof=()=>bounded(()=>proveTarget(access?{origin,audience,revision}:{origin,revision,window}),Math.min(START_MS,left()));
 let calls=0,stopped=false,busy=false;
 if(await proof()!==true)fail('TARGET');
 const call=async(route,{body,headers={},wrongGate=false}={})=>{
  if(stopped||busy||!ROUTES.has(route)||calls>=MAX_CALLS||left()<=0)fail('REQUEST_SCOPE');
  const method=ROUTES.get(route),h=new Headers(headers);
  if(method==='GET'&&body!==undefined||[...h.keys()].some(k=>!['cookie','x-csrf-token'].includes(k))||[...h.values()].some(v=>Buffer.byteLength(v)>2048))fail('REQUEST_SCOPE');
  h.set('authorization','Bearer '+(wrongGate?(gate[0]==='0'?'1':'0')+gate.slice(1):gate));
  if(access){h.set('CF-Access-Client-Id',clientId);h.set('CF-Access-Client-Secret',clientSecret);}
  h.set('origin',origin);h.set('sec-fetch-site','same-origin');h.set('x-zs-request','1');
  let encoded;
  if(method==='POST'){encoded=JSON.stringify(body??{});if(typeof encoded!=='string'||Buffer.byteLength(encoded)>8192)fail('BODY_SCOPE');h.set('content-type','application/json');}
  calls++;busy=true;
  try{
   return await bounded(async()=>{
    const r=await fetcher(origin+'/d1-app/v1/'+route,{method,headers:h,redirect:'manual',signal:AbortSignal.timeout(Math.max(1,Math.floor(Math.min(CALL_MS,left())))),...(method==='POST'?{body:encoded}:{})});
    if(r?.redirected!==false||r.headers?.get(access?'x-zs-isolated-access':'x-zs-isolated-https')!==revision)fail('ACCESS_RESPONSE');
    return captureResponse(r);
   },Math.min(CALL_MS,left()));
  }catch{stopped=true;fail('RECONCILE');}finally{busy=false;}
 };
 try{
  const result=await bounded(()=>fixedScenario(call),left());
  stopped=true;
  if(busy||calls!==34||await proof()!==true)fail('TARGET');
  return {calls,scenarioCompleted:true,checks:result.checks,counters:result.counters};
 }catch(e){stopped=true;if(!access&&limitedProviderStop(e))throw e;fail('RECONCILE');}
}
const withAccessTransport=options=>withIsolatedHttpsTransport({...options,mode:'access'});
const withLimitedHttpsTransport=options=>withIsolatedHttpsTransport({...options,mode:'limited'});
// Only the immutable pre-created isolated Worker, not a name-addressed write.
// Provider request/active-version proof and the approved first-use permit
// belong to the existing live executor. This module is deliberately not a CLI.
const HTTPS_WORKER_ID='5d5a776ed15e45bdbff8d7c4ad6d5ca7';
const HTTPS_WORKER_URL='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/workers/workers/'+HTTPS_WORKER_ID;
function createLimitedHttpsRoute({request,proveActive,emit=()=>{},clock=Date.now}={}){
 if(typeof request!=='function'||typeof proveActive!=='function'||typeof emit!=='function'||typeof clock!=='function')fail('HTTPS_ROUTE_SCOPE');
 let used=false;
 const blocked=limitedProviderStop;
 const foreign=w=>w&&(typeof w.id==='string'&&w.id!==HTTPS_WORKER_ID||typeof w.name==='string'&&w.name!==TARGET);
 const read=async()=>{
  const w=await request('GET',HTTPS_WORKER_URL,null);
  const refs=w?.references;
  if(w?.id!==HTTPS_WORKER_ID||w.name!==TARGET)fail('HTTPS_ROUTE_IDENTITY');
  if(!Number.isFinite(Date.parse(w.deployed_on))||w.logpush!==false||w.observability?.enabled!==false||w.observability?.logs?.enabled!==false||w.observability?.traces?.enabled!==false||JSON.stringify(w.tags)!==JSON.stringify(['zs-shared-role-isolated-20261206'])||!Array.isArray(w.tail_consumers)||w.tail_consumers.length||!refs||Object.keys(refs).sort().join(',')!=='dispatch_namespace_outbounds,domains,durable_objects,queues,workers'||Object.values(refs).some(v=>!Array.isArray(v)||v.length)||typeof w.subdomain?.enabled!=='boolean'||w.subdomain?.previews_enabled!==false)fail('HTTPS_ROUTE_TARGET');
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
module.exports={config,withPrivateTransport,withAccessTransport,withLimitedHttpsTransport,createLimitedHttpsRoute,TARGET,ORIGIN,MAX_CALLS};
// Offline-only mock, never loads Wrangler or makes a network request.
if(require.main===module){(async()=>{
  const assert=require('node:assert/strict');
  const gate='a'.repeat(64);let calls=0,disposed=0,opened=0;
  const getPlatformProxy=async options=>{
    opened++;assert.equal(options.persist,false);assert.equal(options.remoteBindings,true);
    const c=JSON.parse(fs.readFileSync(options.configPath,'utf8'));
    assert.deepEqual(c,config());assert.equal(c.account_id,ACCOUNT);assert.equal(JSON.stringify(c).includes(gate),false);
    return {env:{[BINDING]:{fetch:async(url,o)=>{
      calls++;assert.ok(url.startsWith(ORIGIN+'/d1-app/v1/'));
      assert.equal(o.redirect,'manual');assert.equal(o.headers.get('origin'),ORIGIN);
      if(o.headers.get('authorization')==='Bearer '+'0'+gate.slice(1))return new Response(null,{status:404});
      assert.equal(o.headers.get('authorization'),'Bearer '+gate);
      if(url.endsWith('/auth/logout'))throw Error('lost response');
      return new Response('{}',{status:200,headers:{'content-type':'application/json'}});
    }}},dispose:async()=>{disposed++;}};
  };
  const options={getPlatformProxy,gate,proveTarget:async()=>true};
  const ok=await withPrivateTransport({...options,scenario:async call=>{
    assert.equal((await call('auth/liff/challenge',{wrongGate:true})).status,404);
    assert.equal((await call('auth/session',{headers:{cookie:'fixture'}})).status,200);
    await assert.rejects(call('line/webhook'),/REQUEST_SCOPE/);
    await assert.rejects(call('auth/session',{headers:{authorization:'Bearer wrong'}}),/HEADER_SCOPE/);
  }});
  assert.deepEqual(ok,{calls:2,scenarioCompleted:true,proxyDisposed:true});
  assert.equal(calls,2);assert.equal(disposed,1);
  await assert.rejects(withPrivateTransport({...options,proveTarget:async()=>false,scenario:async()=>{}}),/TARGET/);
  assert.equal(opened,1);
  await assert.rejects(withPrivateTransport({...options,scenario:async call=>{
    await assert.rejects(call('auth/logout'),/RECONCILE/);
    await assert.rejects(call('auth/logout'),/REQUEST_SCOPE/);
  }}),/RECONCILE/);
  assert.equal(calls,3);assert.equal(disposed,2);
  await assert.rejects(withPrivateTransport({...options,scenario:async call=>{
    for(let i=0;i<MAX_CALLS;i++)await call('auth/session');
    await call('auth/session');
  }}),/RECONCILE/);
  assert.equal(calls,3+MAX_CALLS);assert.equal(disposed,3);
  const huge=new Response(new Uint8Array(MAX_RESPONSE_BYTES+1));
  await assert.rejects(captureResponse(huge),/RESPONSE_SIZE/);
  await assert.rejects(captureResponse(new Response('x',{headers:{'content-length':String(MAX_RESPONSE_BYTES+1)}})),/RESPONSE_SIZE/);
  await assert.rejects(captureResponse(new Response('x',{headers:{'x-large':'a'.repeat(MAX_HEADERS_BYTES)}})),/RESPONSE_HEADERS/);
  const cookies=new Headers({'content-type':'application/json','x-not-forwarded':'x'});
  cookies.append('set-cookie','a=b');cookies.append('set-cookie','c=d');
  const captured=await captureResponse(new Response('{}',{headers:cookies}));
  assert.deepEqual(captured.headers.getSetCookie(),['a=b','c=d']);assert.equal(captured.headers.has('x-not-forwarded'),false);
  await assert.rejects(bounded(()=>new Promise(()=>{}),5),/DEADLINE/);
  let late=0;await assert.rejects(bounded(()=>new Promise(resolve=>setTimeout(()=>resolve(1),20)),5,v=>{late=v}),/DEADLINE/);
  await new Promise(resolve=>setTimeout(resolve,40));assert.equal(late,1);
  let oversizedCalls=0,oversizedDispose=0;
  await assert.rejects(withPrivateTransport({...options,getPlatformProxy:async()=>({env:{[BINDING]:{fetch:async()=>{oversizedCalls++;return new Response(new Uint8Array(MAX_RESPONSE_BYTES+1));}}},dispose:async()=>{oversizedDispose++;}}),scenario:async call=>{
    await assert.rejects(call('auth/session'),/RECONCILE/);
    await assert.rejects(call('auth/session'),/REQUEST_SCOPE/);
  }}),/RECONCILE/);
  assert.equal(oversizedCalls,1);assert.equal(oversizedDispose,1);
  const t=Date.now(),window=t+':'+(t+120000);
  for(const mode of ['ok','lostOpen','lostOpenRead','lostClose','lostCloseRead','testError','wrongTarget','alreadyOpen','expired','proofRejected','identityDrift','rateLimited','denied','openIdentityMismatch','closeIdentityMismatch']){
   let enabled=mode==='alreadyOpen',opens=0,closes=0,runs=0,readsAfterClose=0;
   const w=()=>({id:mode==='wrongTarget'?'other':HTTPS_WORKER_ID,name:TARGET,deployed_on:new Date(t).toISOString(),logpush:false,observability:{enabled:false,logs:{enabled:false},traces:{enabled:false}},tags:['zs-shared-role-isolated-20261206'],tail_consumers:[],references:{dispatch_namespace_outbounds:[],domains:[],durable_objects:[],queues:[],workers:[]},subdomain:{enabled,previews_enabled:false}});
   const driver=createLimitedHttpsRoute({clock:()=>mode==='expired'?t+120000:t,proveActive:async()=>mode!=='proofRejected',request:async(method,url,body)=>{
    assert.equal(url,HTTPS_WORKER_URL);
    if(method==='GET'){assert.equal(body,null);if(closes>0)readsAfterClose++;if((mode==='lostOpenRead'&&opens>0&&closes===0)||(mode==='lostCloseRead'&&closes>0))throw Error('lost read');if(mode==='identityDrift'&&opens>0)return {...w(),id:'other'};return w();}
    assert.equal(method,'PATCH');assert.deepEqual(Object.keys(body),['subdomain']);assert.equal(body.subdomain.previews_enabled,false);
    enabled=body.subdomain.enabled;
    if(enabled){opens++;if(['lostOpen','lostOpenRead'].includes(mode))throw Error('lost');if(mode==='rateLimited'||mode==='denied'){enabled=false;throw Error(mode==='rateLimited'?'ISOLATED_INIT_HTTPS_RATE_LIMIT':'ISOLATED_INIT_HTTPS_ACCESS_DENIED');}}
    else{closes++;if(mode==='lostClose')throw Error('lost');}
    if(mode==='openIdentityMismatch'&&enabled||mode==='closeIdentityMismatch'&&!enabled)return {...w(),id:'other'};
    return w();
   }});
   const execute=()=>driver({window,run:async()=>{runs++;if(mode==='testError')throw Error('lost test');return {calls:34,scenarioCompleted:true};}});
   if(['ok','lostClose'].includes(mode)){assert.equal((await execute()).routeClosedVerified,true);assert.deepEqual([opens,closes,runs,enabled],[1,1,1,false]);}
   else{
    await assert.rejects(execute,/ISOLATED_(?:PRIVATE|INIT)_HTTPS/);
    if(['wrongTarget','alreadyOpen','expired','proofRejected'].includes(mode))assert.deepEqual([opens,closes,runs],[0,0,0]);
    else if(['rateLimited','denied'].includes(mode))assert.deepEqual([opens,closes,runs,enabled],[1,0,0,false]);
    else if(['identityDrift','openIdentityMismatch'].includes(mode))assert.deepEqual([opens,closes,runs,enabled],[1,0,0,true]);
    else if(mode==='closeIdentityMismatch'){assert.deepEqual([opens,closes,runs,enabled],[1,1,1,false]);assert.equal(readsAfterClose,0);}
    else assert.deepEqual([opens,closes,runs,enabled],[1,1,['lostOpen','lostOpenRead'].includes(mode)?0:1,false]);
   }
   await assert.rejects(execute,/HTTPS_ROUTE_REUSE/);
  }
  console.log('GEN9 immutable ID route: single open/close, precondition denial, lost acknowledgment reconciliation, no resend PASS (mock provider)');
  console.log('GEN194 bounded transport: startup/call/body/dispose, no resend, cookie preservation PASS (no remote calls)');
})().catch(()=>{console.error('GEN186 private transport mock FAIL');process.exitCode=1;});}
