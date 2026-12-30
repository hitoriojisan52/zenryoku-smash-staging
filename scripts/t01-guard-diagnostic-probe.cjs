'use strict';
const p=require('./t01-provider-execution.cjs'),relay=require('./t01-private-local-relay.cjs'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const codes=['ENV_COUNT','ENV_KEYSET','SECRET_FORMAT','SECRET_DISTINCT','FIXTURE_ID','EXPIRY_FORMAT','EXPIRED','EXPIRY_FUTURE','REVISION_FORMAT','URL_ORIGIN','URL_QUERY','ROUTE_METHOD','AUTH_MISSING','AUTH_FORMAT','AUTH_MISMATCH','TRACE_MISSING','TRACE_FORMAT','MARKER_MISSING','MARKER_MISMATCH','BODY_SCOPE','EXCEPTION','PASS'];
const route='/__t01_guard_diagnostic_v1',fail=x=>{throw Error('T01_GUARD_DIAG_'+x)};
function extract(t,{pins,trace,status}){
 if(t?.run?.accountId!==p.ACCOUNT||t.run.dry!==true||t.run.status!=='COMPLETED'||t.statistics?.abr_level!==undefined&&t.statistics.abr_level!==1||!Array.isArray(t.events?.events)||t.events.count!==t.events.events.length||t.events.events.length>2)fail('LOG_SCOPE');
 const rows=t.events.events;
 if(rows.some(x=>x.dataset!=='cloudflare-workers'||x.$metadata?.service!==p.NAME||x.$workers?.scriptName!==p.NAME||x.$workers?.scriptVersion?.id!==undefined&&x.$workers.scriptVersion.id!==pins.version||x.$workers?.truncated===true||x.$workers?.preview))fail('LOG_TARGET');
 const ev=rows.filter(x=>x.$metadata?.type==='cf-worker-event');if(ev.length>1)fail('DUPLICATE');
 if(!ev.length||rows.length!==2)return null;
 const e=ev[0],w=e.$workers,other=rows.find(x=>x!==e);
 if(!['cf-worker','cf-worker-log'].includes(other.$metadata?.type)||w.scriptVersion?.id!==pins.version||w.eventType!=='fetch'||w.outcome!=='ok'||w.event?.request?.url!==p.ORIGIN+route||w.event.request.method!=='POST'||w.event.request.headers?.['x-zs-t01-trace']!==trace||w.event.response?.status!==status||!e.$metadata?.requestId||other.$metadata?.requestId!==e.$metadata.requestId)fail('INVOCATION_MISMATCH');
 // Structured JSON custom log, or an exact JSON message with one key only.
 let v=other.t01GuardDiagnostic;
 for(const raw of [other.message,other.$metadata?.message]){
  if(v!==undefined)continue;
  if(raw&&typeof raw==='object'&&!Array.isArray(raw)&&Object.keys(raw).length===1){v=raw.t01GuardDiagnostic;continue;}
  if(typeof raw!=='string'||raw.length>100)continue;
  try{const j=JSON.parse(raw);if(j&&typeof j==='object'&&!Array.isArray(j)&&Object.keys(j).length===1)v=j.t01GuardDiagnostic;}catch{}
 }
 if(!codes.includes(v)||((v==='PASS')!==(status===204)))fail('CODE_SCOPE');
 return v;
}
async function bounded(f,ms){let timer;try{return await Promise.race([Promise.resolve().then(f),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('T01_GUARD_DIAG_TIMEOUT_NO_RETRY')),ms)})]);}finally{clearTimeout(timer);}}
async function probe({pins,gate,proxyFactory,proveTarget,diagnosticLogs,wait,emit=()=>{}}){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'t01-guard-probe-')),trace=crypto.randomBytes(8).toString('hex');
 let proxy,dispatched=0;
 try{
  const f=path.join(dir,'wrangler.json');fs.writeFileSync(f,JSON.stringify(relay.expectedConfig),{mode:0o600,flag:'wx'});
  await proveTarget();proxy=await proxyFactory({configPath:f,persist:false,remoteBindings:true});await proveTarget();
  if(typeof proxy?.env?.T01_TARGET?.fetch!=='function')fail('PROXY');
  emit({phase:'GUARD_PROBE_INTENT',attempt:1});dispatched++;
  const r=await bounded(()=>proxy.env.T01_TARGET.fetch(p.ORIGIN+route,{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+gate,origin:p.ORIGIN,'sec-fetch-site':'same-origin','x-zs-request':'1','content-type':'application/json','x-zs-t01-trace':trace},body:'{}'}),15000);
  if(![403,204].includes(r?.status))fail('PROBE_RESPONSE');
  emit({phase:'GUARD_PROBE_ACK',status:r.status,dispatched});
  // Do not read response body; classify solely from guarded diagnostic logs.
  for(const delay of [0,15000,20000,30000]){
   if(delay)await wait(delay);
   const code=extract(await diagnosticLogs(),{pins,trace,status:r.status});
   if(code)return {code,dispatched,noBusinessCall:true};
  }
  fail('LOG_UNPROVEN');
 }finally{try{if(proxy)await bounded(()=>proxy.dispose(),10000);}finally{fs.rmSync(dir,{recursive:true,force:true});}}
}
module.exports={extract,probe,codes,route};
