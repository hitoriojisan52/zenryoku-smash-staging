'use strict';
// Existing isolated fixture only; no create, seed, delete, route or application operation.
const {pack,NAME,complete,checkWorker,checkVersion}=require('./stage-standard-deploy-probe.cjs');
const {verifyContent}=require('./app-native-production-initialization-transport.cjs');
const {collectQuota,verifyCombinedQuota}=require('./app-native-production-initialization-preflight.cjs');
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5';
const SEED='e35dc951-f3bf-4a14-bb03-4e653471ce4f';
const W='/workers/workers', S='/workers/scripts/'+NAME, P='?page=1&per_page=100';
const Z='/zones?account.id='+ACCOUNT+'&page=1&per_page=50&type=full,partial,secondary,internal';
const stop=c=>{throw Error('STANDARD_RETAINED_'+c)};
const need=(ok,c)=>{if(!ok)stop(c)};
const hex=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const empty=x=>Array.isArray(x)&&x.length===0;
const unique=(a,key)=>new Set(a.map(x=>x[key])).size===a.length;
const sorted=a=>JSON.stringify(a.map(x=>[x.id,x.name]).sort());
async function routeProof(zones, routes){
 need(Array.isArray(zones)&&zones.length<=50&&zones.every(z=>hex(z?.id)&&z.account?.id===ACCOUNT)&&unique(zones,'id'),'ZONE_INVENTORY');
 return (async()=>{
  for(const z of zones){
   const b=await routes('/zones/'+z.id+'/workers/routes');
   const a=b?.result;
   // Dedicated route API is documented as a single page. If metadata is supplied,
   // require it to establish completeness. An absent script is a documented bypass route.
   need(Array.isArray(a)&&a.every(r=>hex(r?.id)&&typeof r.pattern==='string'&&r.pattern.length>0&&(r.script==null||typeof r.script==='string'&&r.script.length>0))&&unique(a,'id'),'ROUTE_SHAPE');
   if(b.result_info!==undefined)complete(b);
   need(a.every(r=>r.script!==NAME),'ROUTE_PRESENT');
  }
  return zones.map(z=>z.id).sort().join(',');
 })();
}
function deploymentList(b){
 const a=b?.result?.deployments;need(Array.isArray(a),'DEPLOYMENTS');
 if(b.result_info!==undefined)complete({result:a,result_info:b.result_info});
 return a;
}
function form(p){const f=new FormData();f.append('metadata',new Blob([JSON.stringify(p.metadata)],{type:'application/json'}),'metadata.json');f.append(p.main,new Blob([p.modules[p.main]],{type:'application/javascript+module'}),p.main);return f;}

// A missing binding property is not an empty binding list. Require positive
// evidence for the exact immutable version from a second documented endpoint.
async function verifyVersion({read,version,id,expected,report=()=>{}}){
 const p=pack(expected);
 need(version&&version.id===id&&version.number===(expected==='seed'?1:2),'VERSION_ID_NUMBER');
 if(Object.hasOwn(version,'bindings')){
  checkVersion(version,id,p);
  report('VERSION_BINDINGS_PRIMARY');
  return;
 }
 // Prove every other existing predicate first; the temporary empty field is
 // solely for this check, not an authorization or proof of absence.
 checkVersion({...version,bindings:[]},id,p);
 const alternative=(await read(S+'/versions/'+id)).result;
 const a=alternative?.resources?.bindings;
 need(alternative?.id===id&&alternative.number===version.number&&Array.isArray(a)&&a.length===0,'VERSION_BINDINGS_UNVERIFIED');
 checkVersion({...version,bindings:a},id,p);
 report('VERSION_BINDINGS_ALTERNATE');
}

async function retained({read,zoneRead,upload,content,authorize,report=()=>{}}){
 const list=async()=>{
  const a=complete(await read(W+P));
  need(a.every(w=>hex(w?.id)&&typeof w.name==='string'&&w.name.length>0)&&unique(a,'id')&&unique(a,'name'),'WORKER_INVENTORY');
  return a;
 };
 const initial=await list(), target=initial.find(w=>w.name===NAME);
 need(!!target,'FIXTURE_MISSING');const id=target.id,V=W+'/'+id+'/versions';
 const surface=async(deployed)=>{
  checkWorker((await read(W+'/'+id)).result,id,deployed);
  need(empty((await read('/workers/domains?service='+NAME)).result),'DOMAINS');
  need(empty((await read(S+'/schedules')).result?.schedules),'CRON');
  const sub=(await read(S+'/subdomain')).result;
  need(sub?.enabled===false&&sub.previews_enabled===false,'SUBDOMAIN');
  const zones=complete(await zoneRead(Z));
  return routeProof(zones,zoneRead);
 };
 const zonesBefore=await surface(false);
 const old=complete(await read(V+P));
 need(old.length===1&&old[0]?.id===SEED,'SEED_INVENTORY');
 await verifyVersion({read,version:(await read(V+'/'+SEED+'?include=modules')).result,id:SEED,expected:'seed',report});
 need(empty(deploymentList(await read(S+'/deployments'+P))),'ACTIVE_DEPLOYMENT');
 need(empty((await read(S+'/secrets')).result),'SECRET_PRESENT');
 report('PRECONDITIONS_VERIFIED');
 // Fresh quota, latest main, prior run and explicit permission checked by caller.
 // Reserve the remaining management calls before the only possible write.
 await authorize();
 report('STANDARD_UPLOAD_INTENT');
 await upload(S,form(pack('standard')));
 need(await surface(true)===zonesBefore,'ZONE_CHANGED');
 const after=complete(await read(V+P));
 need(after.length===2&&unique(after,'id')&&after.some(v=>v.id===SEED),'VERSION_INVENTORY');
 const fresh=after.find(v=>v.id!==SEED)?.id;need(uuid(fresh),'VERSION_ID');
 const ds=deploymentList(await read(S+'/deployments'+P));
 need(ds.length===1&&ds[0]?.versions?.length===1&&ds[0].versions[0].version_id===fresh&&ds[0].versions[0].percentage===100,'DEPLOYMENT');
 await verifyVersion({read,version:(await read(V+'/'+SEED+'?include=modules')).result,id:SEED,expected:'seed',report});
 await verifyVersion({read,version:(await read(V+'/'+fresh+'?include=modules')).result,id:fresh,expected:'standard',report});
 const settings=(await read(S+'/settings')).result;
 need(empty(settings?.bindings)&&settings.compatibility_date===pack('standard').metadata.compatibility_date&&empty((await read(S+'/secrets')).result),'BINDINGS');
 await verifyContent(await content(S+'/content/v2'),pack('standard'));
 need(sorted(await list())===sorted(initial),'WORKER_INVENTORY_CHANGED');
 report('PASS');
 return {closed:true,seedRetained:true,deployments:1,workerRequests:0,d1Sql:0};
}
async function main(){
 const e=process.env, repo='hitoriojisan52/zenryoku-smash-staging', sha=e.GITHUB_SHA;
 const validToken=x=>/^\S{20,500}$/.test(x||'');
 need(e.GITHUB_ACTIONS==='true'&&e.GITHUB_REPOSITORY===repo&&e.GITHUB_REF==='refs/heads/main'&&e.GITHUB_EVENT_NAME==='workflow_dispatch'&&e.GITHUB_ACTOR_ID==='357278270'&&e.GITHUB_RUN_ATTEMPT==='1'&&/^[a-f0-9]{40}$/.test(sha||'')&&e.ZS_STANDARD_EXPECTED_SHA===sha&&e.ZS_STANDARD_FREE_CONFIRMED==='true'&&e.ZS_STANDARD_SCOPE_CONFIRMED==='true'&&e.ZS_APP_STAGE_ACCOUNT_ID===ACCOUNT,'AUTHORIZATION');
 const meta=e.ZS_STAGE_STANDARD_METADATA_TOKEN, editor=e.ZS_STAGE_STANDARD_EDITOR_TOKEN, zone=e.ZS_STAGE_STANDARD_ZONE_TOKEN;
 need([meta,editor,zone,e.ZS_APP_STAGE_ANALYTICS_TOKEN,e.GITHUB_TOKEN].every(validToken)&&editor!==meta&&editor!==zone,'CONFIG');
 const {execFileSync}=require('node:child_process');
 const proveMain=()=>{try{return execFileSync('git',['ls-remote','origin','refs/heads/main'],{encoding:'utf8',timeout:10000,stdio:['ignore','pipe','ignore']}).trim()===sha+'\trefs/heads/main'}catch{return false}};
 need(proveMain(),'MAIN_CHANGED');
 const prior=await fetch('https://api.github.com/repos/'+repo+'/actions/runs/47468446882/jobs',{headers:{authorization:'Bearer '+e.GITHUB_TOKEN,accept:'application/vnd.github+json'},redirect:'error',signal:AbortSignal.timeout(15000)});
 need(prior.ok,'PRIOR_RUN');
 const jobs=await prior.json();
 need(jobs.total_count===2&&jobs.jobs?.length===2&&jobs.jobs.some(j=>j.id===145510929333&&j.conclusion==='success')&&jobs.jobs.some(j=>j.id===145510972025&&j.conclusion==='failure'),'PRIOR_RUN');
 const diagnosis=await fetch('https://api.github.com/repos/'+repo+'/actions/runs/47469607662/jobs',{headers:{authorization:'Bearer '+e.GITHUB_TOKEN,accept:'application/vnd.github+json'},redirect:'error',signal:AbortSignal.timeout(15000)});
 need(diagnosis.ok,'DIAGNOSTIC_RUN');
 const dj=await diagnosis.json();
 need(dj.total_count===2&&dj.jobs?.length===2&&dj.jobs.some(j=>j.id===145514727336&&j.conclusion==='success')&&dj.jobs.some(j=>j.id===145514777807&&j.conclusion==='success'),'DIAGNOSTIC_RUN');
 const runId=Number(e.GITHUB_RUN_ID);
 need(Number.isSafeInteger(runId)&&runId>0,'RUN_ID');
 const oneManual=async()=>{
  const r=await fetch('https://api.github.com/repos/'+repo+'/actions/workflows/stage-standard-binding-proof-gen95.yml/runs?event=workflow_dispatch&per_page=100',{headers:{authorization:'Bearer '+e.GITHUB_TOKEN,accept:'application/vnd.github+json'},redirect:'error',signal:AbortSignal.timeout(15000)});
  need(r.ok,'RUN_HISTORY');const b=await r.json();
  need(b.total_count===1&&b.workflow_runs?.length===1&&b.workflow_runs[0].id===runId&&b.workflow_runs[0].head_sha===sha&&b.workflow_runs[0].run_attempt===1&&b.workflow_runs[0].head_branch==='main'&&b.workflow_runs[0].event==='workflow_dispatch','RUN_HISTORY');
 };
 await oneManual();
 let calls=0, attempted=false, zonesCount=0;
 const request=async(method,path,token,body)=>{
  need(++calls<=32,'MANAGEMENT_BUDGET');
  const base='https://api.cloudflare.com/client/v4';
  let r;try{r=await fetch(base+(path.startsWith('/zones')?'':'/accounts/'+ACCOUNT)+path,{method,headers:{authorization:'Bearer '+token},...(body?{body}:{}),redirect:'manual',signal:AbortSignal.timeout(15000)})}catch{stop(method==='PUT'?'RESULT_UNKNOWN_NO_RETRY':'READ_FAILED')}
  need(r.ok&&r.redirected===false,method==='PUT'?'RESULT_UNKNOWN_NO_RETRY':'READ_FAILED');
  const remaining=r.headers.get('ratelimit')?.match(/(?:^|;)\s*r=(\d+)/);
  if(remaining&&Number(remaining[1])<10)stop('MANAGEMENT_RESERVE');
  return r;
 };
 const json=async(method,path,token,body)=>{
  const r=await request(method,path,token,body);let b;try{b=await r.json()}catch{stop(method==='PUT'?'RESULT_UNKNOWN_NO_RETRY':'READ_FAILED')}
  need(b?.success===true&&Object.hasOwn(b,'result'),'API_RESULT');return b;
 };
 const read=path=>json('GET',path,path===W+P||path==='/workers/domains?service='+NAME?meta:editor);
 const zoneRead=async path=>{const b=await json('GET',path,zone);if(path===Z)zonesCount=b.result?.length??99;return b};
 const result=await retained({read,zoneRead,
  authorize:async()=>{need(!attempted&&proveMain(),'MAIN_CHANGED');await oneManual();const q=await collectQuota({account:ACCOUNT,token:e.ZS_APP_STAGE_ANALYTICS_TOKEN});verifyCombinedQuota(q);need(calls+16+zonesCount<=32&&proveMain(),'MANAGEMENT_BUDGET_OR_MAIN');},
  upload:async(path,body)=>{need(!attempted&&path===S&&proveMain(),'UPLOAD_SCOPE');attempted=true;return json('PUT',S,editor,body)},
  content:path=>request('GET',path,editor),
  report:s=>console.log('STANDARD_RETAINED_'+s)});
 console.log('STANDARD_RETAINED_RESULT '+JSON.stringify({...result,managementCalls:calls}));
}
module.exports={retained,routeProof,verifyVersion,ACCOUNT,SEED,Z};
if(require.main===module)main().catch(e=>{console.error(/^(?:STANDARD_RETAINED|STANDARD_DEPLOY_PROBE|ZS_APP_STAGE_QUOTA_PREFLIGHT|PRODUCTION_INIT_PREFLIGHT_NO_GO|PRODUCTION_INIT_PACKAGE_NO_GO|PRODUCTION_INIT_TRANSPORT_NO_GO)_[A-Z_]+$/.test(e?.message||'')?e.message:'STANDARD_RETAINED_STOP');process.exitCode=1});
