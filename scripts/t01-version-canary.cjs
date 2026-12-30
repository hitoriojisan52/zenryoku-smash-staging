'use strict';
// Non-business path absent from all three existing Worker versions and the
// identical candidate. A valid invocation returns 403 before D1 access.
// Only a proven stale-version canary may be followed by a new canary; a
// missing/unknown response or telemetry aborts without any application call.
const p=require('./t01-provider-execution.cjs'),relay=require('./t01-private-local-relay.cjs'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const ROUTE='/d1-app/v1/__t01_version_canary',fail=x=>{throw Error('T01_SKEW_'+x)};
const uuid=x=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x??'');
function observe(t,{pins,trace,oldVersions}){
 if(t?.run?.accountId!==p.ACCOUNT||t.run.dry!==true||t.run.status!=='COMPLETED'||t.statistics?.abr_level!==undefined&&t.statistics.abr_level!==1||!Array.isArray(t.events?.events)||t.events.count!==t.events.events.length||t.events.events.length>1)fail('CANARY_LOG_SCOPE');
 if(!t.events.events.length)return null;
 const x=t.events.events[0],w=x.$workers,version=w?.scriptVersion?.id,q=w?.event?.request;
 if(x.dataset!=='cloudflare-workers'||x.$metadata?.service!==p.NAME||x.$metadata?.type!=='cf-worker-event'||w?.scriptName!==p.NAME||![pins.version,...oldVersions].includes(version)||w.eventType!=='fetch'||w.outcome!=='ok'||w.truncated===true||w.preview||q?.url!==p.ORIGIN+ROUTE||q.method!=='GET'||q.headers?.['x-zs-t01-trace']!==trace||w.event.response?.status!==403)fail('CANARY_LOG_MISMATCH');
 return version;
}
async function bounded(f,ms){let timer;try{return await Promise.race([Promise.resolve().then(f),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('T01_SKEW_TIMEOUT_NO_RETRY')),ms)})]);}finally{clearTimeout(timer);}}
async function open({pins,oldVersions,proxyFactory,proveTarget,canaryLogs,clock=Date.now,expires,wait,emit=()=>{},retainedAuth=false}){
 if(!uuid(pins?.version)||!Array.isArray(oldVersions)||oldVersions.length!==(retainedAuth?4:3)||retainedAuth&&JSON.stringify(oldVersions)!==JSON.stringify(require('./t01-retained-auth-baseline.cjs').history.map(h=>h.version))||oldVersions.some(x=>!uuid(x)||x===pins.version)||new Set(oldVersions).size!==oldVersions.length||!Number.isSafeInteger(expires))fail('SCOPE');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'t01-version-canary-')),f=path.join(dir,'wrangler.json');
 fs.writeFileSync(f,JSON.stringify(relay.expectedConfig),{mode:0o600,flag:'wx'});
 let proxy=null,retained=false;
 const dispose=async()=>{if(proxy){const x=proxy;proxy=null;await bounded(()=>x.dispose(),10000);}};
 try{
  // Give the edge initial propagation time, then check the actual version.
  // Delays are only for distinct known non-business canaries.
  for(const [index,delay] of [30000,45000,60000,90000].entries()){
   if(clock()+delay+90000>=expires)fail('WINDOW');
   await wait(delay);await proveTarget();
   let late=false;const pending=Promise.resolve().then(()=>proxyFactory({configPath:f,persist:false,remoteBindings:true,versionPin:pins.version}));
   pending.then(x=>{if(late)Promise.resolve(x?.dispose?.()).catch(()=>{});},()=>{});
   try{proxy=await bounded(()=>pending,30000);}catch(e){late=true;throw e;}
   if(typeof proxy?.env?.T01_TARGET?.fetch!=='function'||typeof proxy?.dispose!=='function')fail('PROXY');
   await proveTarget();
   const trace=crypto.randomBytes(8).toString('hex'),dummy=crypto.randomBytes(32).toString('hex'),start=clock()-100;
   emit({phase:'VERSION_CANARY_INTENT',number:index+1,appDispatches:0});
   const response=await bounded(()=>proxy.env.T01_TARGET.fetch(p.ORIGIN+ROUTE,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+dummy,origin:p.ORIGIN,'sec-fetch-site':'same-origin','x-zs-request':'1','content-type':'application/json','x-zs-t01-trace':trace}}),15000);
   if(response?.status!==403)fail('CANARY_RESPONSE');
   // Do not consume or log raw response body.
   emit({phase:'VERSION_CANARY_ACK',number:index+1,status:403});
   let actual=null;
   for(const lag of [0,10000,15000,20000]){
    if(lag)await wait(lag);
    actual=observe(await canaryLogs(start),{pins,trace,oldVersions});
    if(actual)break;
   }
   if(!actual)fail('CANARY_LOG_MISSING_NO_RETRY');
   emit({phase:'VERSION_CANARY_OBSERVED',number:index+1,actualVersion:actual,expectedVersion:pins.version,stale:actual!==pins.version,appDispatches:0});
   if(actual===pins.version){if(expires-clock()<360000)fail('APP_WINDOW');retained=true;const x=proxy;return {env:x.env,dispose:async()=>{try{await x.dispose();}finally{fs.rmSync(dir,{recursive:true,force:true});}}};}
   await dispose();
   // Only the known stale, non-mutating, fully acknowledged canary allows
   // proceeding to the next distinct probe; never repeat an app request.
  }
  fail('VERSION_NOT_PROPAGATED');
 }finally{if(!retained){try{await dispose();}finally{fs.rmSync(dir,{recursive:true,force:true});}}}
}
module.exports={open,observe,ROUTE};
