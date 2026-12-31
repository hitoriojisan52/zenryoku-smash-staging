'use strict';
// Only unrecognized GET path, dummy auth, no D1 access in any old/new wrapper.
// Distinct known-stale canaries may be followed by another, never unknown.
const crypto=require('node:crypto'),p=require('../t01-transfer-begin-smoke/t01-transfer-cold-provider.cjs');
const fail=x=>{throw Error('T01_READINESS_'+x)},ROUTE='/d1-app/v1/__t01_version_canary',known=new Set();
function observe(t,{version,trace,oldVersions}){
 if(t?.run?.accountId!==p.ACCOUNT||t.run.dry!==true||t.run.status!=='COMPLETED'||t.statistics?.abr_level!==undefined&&t.statistics.abr_level!==1||!Array.isArray(t.events?.events)||t.events.count!==t.events.events.length||t.events.count>1)fail('LOG_SCOPE');
 if(!t.events.count)return null;
 const x=t.events.events[0],w=x.$workers,q=w?.event?.request;
 if(x.dataset!=='cloudflare-workers'||x.$metadata?.service!==p.NAME||x.$metadata?.type!=='cf-worker-event'||w.scriptName!==p.NAME||![version,...oldVersions].includes(w.scriptVersion?.id)||w.eventType!=='fetch'||w.outcome!=='ok'||w.truncated===true||w.preview||q?.url!==p.ORIGIN+ROUTE||q.method!=='GET'||q.headers?.['x-zs-t01-trace']!==trace||w.event.response?.status!==403||!Number.isFinite(w.cpuTimeMs)||w.cpuTimeMs<0||w.cpuTimeMs>=8||!Number.isFinite(w.wallTimeMs)||w.wallTimeMs<0||w.wallTimeMs>15000)fail('LOG_EVENT');
 return {version:w.scriptVersion.id,cpuMs:w.cpuTimeMs,wallMs:w.wallTimeMs};
}
async function bounded(f,ms){let t;try{return await Promise.race([Promise.resolve().then(f),new Promise((_,reject)=>{t=setTimeout(()=>reject(Error('T01_READINESS_TIMEOUT_NO_RETRY')),ms);})]);}finally{clearTimeout(t);}}
async function open({factory,configPath,version,oldVersions,prove,log,clock=Date.now,expires,wait,emit=()=>{}}){
 if(!Array.isArray(oldVersions)||![9,10,11].includes(oldVersions.length)||new Set(oldVersions).size!==oldVersions.length||oldVersions.includes(version))fail('VERSIONS');
 let proxy,keep=false,count=0,queries=0,bytes=0;
 try{
 for(const delay of [30000,45000,60000,90000]){
  if(clock()+delay+360000>=expires)fail('WINDOW');
  await wait(delay);await prove();let late=false;
  const pending=Promise.resolve().then(()=>factory({configPath,persist:false,remoteBindings:true},{versionPin:version}));
  pending.then(x=>{if(late)Promise.resolve(x?.dispose?.()).catch(()=>{});},()=>{});
  try{proxy=await bounded(()=>pending,30000);}catch(e){late=true;throw e;}
  if(typeof proxy?.env?.T01_TARGET?.fetch!=='function'||typeof proxy?.dispose!=='function')fail('PROXY');
  await prove();const trace=crypto.randomBytes(8).toString('hex'),start=clock()-100,dummy=crypto.randomBytes(32).toString('hex');if(known.has(trace))fail('TRACE_DUP');known.add(trace);count++;
  emit({phase:'READINESS_CANARY_INTENT',number:count,correlation:trace,applicationRequests:0});
  const r=await bounded(()=>proxy.env.T01_TARGET.fetch(p.ORIGIN+ROUTE,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+dummy,origin:p.ORIGIN,'sec-fetch-site':'same-origin','x-zs-request':'1','content-type':'application/json','x-zs-t01-trace':trace}}),15000);
  if(r?.status!==403||r.redirected!==false)fail('CANARY_RESPONSE_NO_RETRY');
  // Read no response body; the fixed archive event provides the proof.
  let event=null;
  for(const lag of [0,10000,15000,20000]){
   if(lag)await wait(lag);
   if(clock()+360000>=expires||++queries>16)fail('WINDOW');
   const v=await log(start);bytes+=v.bytes;event=observe(v.result,{version,trace,oldVersions});if(event)break;
  }
  if(!event)fail('CANARY_UNKNOWN_NO_RETRY');
  emit({phase:'READINESS_CANARY_PROVEN',number:count,...event,expected:event.version===version,coldFirstAppProof:false});
  if(event.version===version){await wait(1500);await prove();keep=true;return {proxy,count,queries,bytes,verifiedVersion:version,proof:{trace,from:start,...event},coldFirstAppProof:false};}
  const x=proxy;proxy=null;await bounded(()=>x.dispose(),10000);
 }
 fail('NOT_PROPAGATED');
 }finally{if(proxy&&!keep)await bounded(()=>proxy.dispose(),10000);}
}
module.exports={ROUTE,observe,open};
