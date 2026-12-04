'use strict';
// GEN71 read-only reconciliation after partial deletion. The delete workflow is spent.
// No authorization to invoke createReset, no mutation, no quota exception
// beyond the approved management-only reading, no secret values in output.
const {createClient,snapshot,targetHash,pins,remaining}=require('./app-native-production-version-reset.cjs');
const {createMainProof}=require('./app-native-production-initialization-inspect.cjs');
const fail=c=>{throw Error('PRODUCTION_VERSION_DIAGNOSTIC_NO_GO_'+c)};
const labels=Object.freeze(['worker-list','d1-list-quota-before','d1-list','d1-list-quota-after','worker-detail','d1-detail-quota-before','d1-detail','d1-detail-quota-after','account-subdomain','domains','schedules','legacy-scripts','zones','pages','version-inventory','deployments','retained-version-detail']);
const repo='hitoriojisan52/zenryoku-smash-staging',workflow='.github/workflows/app-native-production-version-reset-diagnostic.yml';
function classifyEnvelope(b){
 if(!b||typeof b!=='object'||Array.isArray(b))return {success:'invalid',errors:'invalid'};
 return {success:b.success===true?'true':b.success===false?'false':'other',errors:!Object.hasOwn(b,'errors')?'absent':b.errors===null?'null':Array.isArray(b.errors)?b.errors.length?'nonempty':'empty':'invalid',resultPresent:Object.hasOwn(b,'result')};
}
// Diagnostic only: output numeric policy attributes and name-match status,
// never raw header strings, policy names, credentials or response bodies.
function summarizeLimits(headers){
 const parse=(raw,fields)=>{
  if(raw==null)return {state:'missing',items:[]};
  if(typeof raw!=='string'||raw.length>4096)return {state:'invalid',items:[]};
  const items=[],seen=new Set();
  for(const part of raw.split(',')){
   const m=/^\s*"([^"\\]+)"\s*;(.*)$/.exec(part.trim());
   if(!m||seen.has(m[1]))return {state:'invalid',items:[]};
   seen.add(m[1]);const values={};
   for(const param of m[2].split(';')){
    const a=/^\s*([a-z])\s*=\s*(\d+)\s*$/.exec(param);
    if(!a||!fields.includes(a[1])||Object.hasOwn(values,a[1])||!Number.isSafeInteger(Number(a[2])))return {state:'invalid',items:[]};
    values[a[1]]=Number(a[2]);
   }
   if(fields.some(k=>!Object.hasOwn(values,k)))return {state:'invalid',items:[]};
   items.push({name:m[1],values});
  }
  return {state:'parseable',items};
 };
 const rate=parse(headers?.get('ratelimit'),['r','t']),policy=parse(headers?.get('ratelimit-policy'),['q','w']);
 const namesMatch=rate.state==='parseable'&&policy.state==='parseable'&&rate.items.length===policy.items.length&&rate.items.every(r=>policy.items.some(p=>p.name===r.name));
 const globalSingle=namesMatch&&rate.items.length===1&&policy.items[0].values.q===1200&&policy.items[0].values.w===300&&rate.items[0].values.r<=1200&&rate.items[0].values.t<=300;
 return {rateState:rate.state,policyState:policy.state,rate:rate.items.map(x=>x.values),policy:policy.items.map(x=>x.values),namesMatch,globalSingle};
}
function createReadObserver({fetcher=fetch,report=()=>{}}={}){
 let calls=0;
 return async(url,o)=>{
  // Separate transport guard: even a regression in the shared reader cannot
  // send a write, invoke a Worker, issue SQL or follow a redirect.
  if(o?.method!=='GET'||o.redirect!=='manual'||o.body!==undefined||typeof url!=='string'||!url.startsWith('https://api.cloudflare.com/client/v4/')||/\/query(?:\?|$)|\/raw(?:\?|$)/.test(url)||calls>=labels.length)fail('READ_SCOPE');
  const phase=labels[calls++];report('REQUEST',{phase});
  let r;try{r=await fetcher(url,o)}catch{report('TRANSPORT_FAILURE',{phase});throw Error('read transport failure')}
  const status=Number.isInteger(r?.status)&&r.status>=100&&r.status<=599?r.status:null;
  let quota='missing';
  try{if(r?.headers?.get('ratelimit')!=null){remaining(r.headers.get('ratelimit'));quota='parseable'}}catch{quota='invalid'}
  report('HTTP',{phase,status,redirected:r?.redirected===true,quota});
  report('RATE_POLICY',{phase,...summarizeLimits(r?.headers)});
  if(!r)return r;
  return {status:r.status,ok:r.ok,redirected:r.redirected,headers:r.headers,json:async()=>{
   let b;try{b=await r.json()}catch{report('JSON_FAILURE',{phase});throw Error('read JSON failure')}
   report('ENVELOPE',{phase,...classifyEnvelope(b)});return b;
  }};
 };
}
async function inspectOnly({account,token,zoneToken,fetcher=fetch,report=()=>{},clock=Date.now,authorize}={}){
 if(typeof authorize!=='function'||await authorize()!==true)fail('AUTHORIZATION');
 const observed=createReadObserver({fetcher,report});
 const request=createClient({account,token,zoneToken,fetcher:observed,clock,report:n=>report('BUDGET',{phase:n})});
 const read=async p=>{if(p?.method!==undefined&&p.method!=='GET')fail('READ_SCOPE');return request({...p,method:'GET'})};
 const result=await snapshot({account,request:read,expected:pins.slice(1),expectedTarget:targetHash,clock});
 if(await authorize()!==true)fail('AUTHORIZATION');
 if(result.ids.length!==1)fail('INVENTORY');
 return {state:'retained-expired-version-read-only-verified',versions:1,versionHash:pins[1].hash,targetHash,priorDeleteRun:47390321741,legacyListed:result.legacyListed,deployments:0,publicEnabled:false,previewEnabled:false,deploymentAllowed:false,deleteAllowed:false};
}
async function authorization({env,event,proveMain,fetcher=fetch}){
 const rev=env.GITHUB_SHA,id=Number(env.GITHUB_RUN_ID);
 if(env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!=='1459765623'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_NUMBER!=='3'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='diagnose'||env.GITHUB_ACTOR_ID!=='357278270'||env.GITHUB_ACTOR!=='hitoriojisan52'||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==rev||!/^[a-f0-9]{40}$/.test(rev||'')||event?.repository?.id!==1459765623||event.sender?.id!==357278270||event.sender.login!=='hitoriojisan52'||event.inputs?.expected_sha!==rev||!['main','refs/heads/main'].includes(event.ref)||!Number.isSafeInteger(id)||id<1||env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true'||env.ZS_APP_PROD_ZONE_SCOPE_CONFIRMED!=='true'||!/^\S{20,500}$/.test(env.GITHUB_TOKEN||''))fail('AUTHORIZATION');
 const read=async n=>{
  const r=await fetcher('https://api.github.com/repos/'+repo+'/actions/runs/'+n,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});
  if(r?.ok!==true||r.redirected!==false)fail('GITHUB_READ');return r.json();
 };
 return async()=>{
  if(!await proveMain(rev))fail('MAIN_CHANGED');
  const prior=await read(47383151026);
  if(prior?.id!==47383151026||prior.workflow_id!==441160028||prior.run_number!==1||prior.run_attempt!==1||prior.head_sha!=='b7807a81d73b5e0f84fd19f2998c14a961515222'||prior.event!=='workflow_dispatch'||prior.status!=='completed'||prior.conclusion!=='failure'||prior.actor?.id!==357278270||prior.repository?.id!==1459765623)fail('PRIOR_RUN');
  const latest=await read(47387437471);
  if(latest?.id!==47387437471||latest.workflow_id!==441160028||latest.run_number!==3||latest.run_attempt!==1||latest.head_sha!=='91fd77c0cb70e9cd8160ccdce122fa8191017d65'||latest.event!=='workflow_dispatch'||latest.status!=='completed'||latest.conclusion!=='failure'||latest.actor?.id!==357278270||latest.repository?.id!==1459765623)fail('PRIOR_RUN');
  const partial=await read(47390321741);
  if(partial?.id!==47390321741||partial.workflow_id!==441160028||partial.run_number!==4||partial.run_attempt!==1||partial.head_sha!=='8764cb8f27c9f86c6de55b589b5155f35c996989'||partial.event!=='workflow_dispatch'||partial.status!=='completed'||partial.conclusion!=='failure'||partial.actor?.id!==357278270||partial.repository?.id!==1459765623)fail('PRIOR_RUN');
  const current=await read(id);
  if(current?.id!==id||current.workflow_id!==441169206||current.run_number!==3||current.run_attempt!==1||current.head_sha!==rev||current.head_branch!=='main'||current.event!=='workflow_dispatch'||! [workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(current.path)||current.status!=='in_progress'||current.conclusion!==null||current.actor?.id!==357278270||current.repository?.id!==1459765623||current.head_repository?.id!==1459765623||!await proveMain(rev))fail('RUN');
  return true;
 };
}
async function main(){
 const fs=require('node:fs'),{execFileSync}=require('node:child_process'),env=process.env;
 if(!env.GITHUB_EVENT_PATH||fs.statSync(env.GITHUB_EVENT_PATH).size>1024*1024)fail('EVENT');
 const event=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8'));
 const authorize=await authorization({env,event,proveMain:createMainProof(execFileSync)});
 const result=await inspectOnly({account:env.ZS_APP_PROD_ACCOUNT_ID,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken:env.ZS_APP_PROD_ZONE_READ_TOKEN,authorize,report:(name,data)=>console.log('PRODUCTION_VERSION_DIAGNOSTIC '+name+' '+JSON.stringify(data))});
 console.log('PRODUCTION_VERSION_DIAGNOSTIC_RESULT '+JSON.stringify(result));
}
if(require.main===module)main().catch(e=>{console.error(/^PRODUCTION_[A-Z_]+_NO_GO_[A-Z_]+$/.test(e?.message||'')?e.message:'PRODUCTION_VERSION_DIAGNOSTIC_NO_GO_UNKNOWN');process.exitCode=1});
module.exports={createReadObserver,classifyEnvelope,inspectOnly,authorization,summarizeLimits};
