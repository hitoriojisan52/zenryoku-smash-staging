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
const ROUTES = new Map([
  ['auth/liff/challenge','POST'], ['auth/liff/exchange','POST'],
  ['auth/session','GET'], ['auth/logout','POST'],
  ['shared-role/status','POST'], ['shared-role/setup','POST'],
  ['shared-role/begin','POST'], ['shared-role/confirm','POST'],
  ['shared-role/pin-status','POST'], ['shared-role/pin-change','POST']
]);
const fail = code => { throw Error('ISOLATED_PRIVATE_' + code); };
function config() {
  return {name:'zs-shared-role-local-proxy',account_id:ACCOUNT,compatibility_date:'2026-11-24',
    workers_dev:false,preview_urls:false,
    services:[{binding:BINDING,service:TARGET,remote:true}]};
}
async function withPrivateTransport({getPlatformProxy,gate,proveTarget,scenario}) {
  if (typeof getPlatformProxy!=='function'||typeof proveTarget!=='function'||
      typeof scenario!=='function'||typeof gate!=='string'||!/^[a-f0-9]{64}$/.test(gate)) fail('SCOPE');
  if (await proveTarget()!==true) fail('TARGET');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-isolated-proxy-'));
  let proxy, count=0, stopped=false, result, failed=false, busy=false;
  try {
    const configPath=path.join(dir,'wrangler.json');
    fs.writeFileSync(configPath,JSON.stringify(config()),{mode:0o600,flag:'wx'});
    // Wrangler's authenticated remote binding proxy only; no public URL,
    // no deployment, no D1 binding directly, and no secret in the config.
    proxy=await getPlatformProxy({configPath,persist:false,remoteBindings:true});
    const target=proxy?.env?.[BINDING];
    if(typeof target?.fetch!=='function'||typeof proxy?.dispose!=='function') fail('BINDING');
    const call=async(route,{body,headers={},wrongGate=false}={})=>{
      if(stopped||busy||!ROUTES.has(route)||count>=MAX_CALLS) fail('REQUEST_SCOPE');
      const method=ROUTES.get(route);
      if(method==='GET'&&body!==undefined) fail('METHOD');
      const h=new Headers(headers);
      if([...h.keys()].some(k=>!['cookie','x-csrf-token'].includes(k))) fail('HEADER_SCOPE');
      h.set('authorization','Bearer '+(wrongGate?(gate[0]==='0'?'1':'0')+gate.slice(1):gate));
      h.set('origin',ORIGIN);h.set('sec-fetch-site','same-origin');h.set('x-zs-request','1');
      let encoded;
      if(method==='POST'){
        encoded=JSON.stringify(body??{});
        if(typeof encoded!=='string'||Buffer.byteLength(encoded)>8192) fail('BODY_SCOPE');
        h.set('content-type','application/json');
      }
      count++;busy=true;
      let timer;
      try {
        const res=await Promise.race([target.fetch(ORIGIN+'/d1-app/v1/'+route,{method,headers:h,redirect:'manual',...(method==='POST'?{body:encoded}:{})}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('deadline')),15000);})]);
        if(!res||!Number.isInteger(res.status)||res.status<200||res.status>=500||res.status>=300&&res.status<400){stopped=true;fail('RECONCILE');}
        return res;
      } catch { stopped=true;failed=true;fail('RECONCILE'); } finally { clearTimeout(timer);busy=false; }
    };
    if(await proveTarget()!==true) fail('TARGET');
    await scenario(call);
    stopped=true;
    if(failed||busy||count<1||await proveTarget()!==true) fail('TARGET');
    result={calls:count,scenarioCompleted:true};
  } catch {failed=true;} finally {
    stopped=true;
    try{if(proxy) await proxy.dispose();}catch{failed=true;}
    try{fs.rmSync(dir,{recursive:true,force:true});}catch{failed=true;}
  }
  if(failed) fail('RECONCILE');
  return {...result,proxyDisposed:true};
}
module.exports={config,withPrivateTransport,TARGET,ORIGIN,MAX_CALLS};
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
      if(o.headers.get('authorization')==='Bearer '+'0'+gate.slice(1))return {status:404};
      assert.equal(o.headers.get('authorization'),'Bearer '+gate);
      if(url.endsWith('/auth/logout'))throw Error('lost response');
      return {status:200};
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
  console.log('GEN186 private service-binding transport mock PASS (no remote calls)');
})().catch(()=>{console.error('GEN186 private transport mock FAIL');process.exitCode=1;});}
