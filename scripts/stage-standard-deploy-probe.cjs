'use strict';
// Isolated vendor compatibility check. No application code, credentials,
// D1, LINE, publication, deletion, or production operation is performed.
const {collectQuota,verifyCombinedQuota}=require('./app-native-production-initialization-preflight.cjs');
const {verifyContent}=require('./app-native-production-initialization-transport.cjs');
const NAME='zenryoku-smash-standard-deploy-probe-20261205';
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5';
const MODULE='compatibility-probe.mjs';
const stop=c=>{throw Error('STANDARD_DEPLOY_PROBE_'+c)};
const requireTrue=(b,c)=>{if(b!==true)stop(c)};
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const empty=x=>Array.isArray(x)&&x.length===0;
const workers='/workers/workers', script='/workers/scripts/'+NAME;
const page='?page=1&per_page=100';
function pack(label){
 if(label!=='seed'&&label!=='standard')stop('PACKAGE');
 const code='// isolated compatibility '+label+'\nexport default {fetch(){return new Response("closed",{status:503,headers:{"cache-control":"no-store"}})},scheduled(){throw Error("closed")}};\n';
 return {main:MODULE,modules:{[MODULE]:code},metadata:{main_module:MODULE,compatibility_date:'2026-11-24',observability:{enabled:false},bindings:[]}};
}
// Cloudflare's pagination fields are optional. Accept only positive evidence
// that this first page is complete, never contradictory or wholly missing metadata.
function completePage(i,n){
 if(!i||typeof i!=='object'||Array.isArray(i))return false;
 const checks={page:v=>v===1,count:v=>v===n,total_count:v=>v===n,total_pages:v=>v===1||n===0&&v===0,per_page:v=>Number.isSafeInteger(v)&&v>=Math.max(1,n)&&v<=100};
 return Object.entries(checks).every(([k,ok])=>!Object.hasOwn(i,k)||ok(i[k]))&&(i.total_count===n||i.page===1&&i.count===n&&(i.total_pages===1||n===0&&i.total_pages===0));
}
function complete(b){
 const a=b?.result;
 requireTrue(Array.isArray(a)&&completePage(b.result_info,a.length),'INVENTORY');
 return a;
}
function checkWorker(w,id,deployed){
 requireTrue(w?.name===NAME&&/^[a-f0-9]{32}$/.test(id||'')&&w.id===id&&w.subdomain?.enabled===false&&w.subdomain?.previews_enabled===false&&w.observability?.enabled===false&&w.logpush===false,'CLOSED_WORKER');
 requireTrue(deployed?typeof w.deployed_on==='string'&&Number.isFinite(Date.parse(w.deployed_on)):w.deployed_on===null,'DEPLOYMENT_STATE');
}
function seedBody(p){
 return {main_module:p.main,compatibility_date:p.metadata.compatibility_date,bindings:[],cache_options:{enabled:false},modules:[{name:p.main,content_type:'application/javascript+module',content_base64:Buffer.from(p.modules[p.main]).toString('base64')}]};
}
function checkVersion(v,id,p){
 const expected=seedBody(p);
 requireTrue(uuid(id)&&v?.id===id&&empty(v.urls)&&empty(v.bindings)&&v.main_module===p.main&&v.compatibility_date===p.metadata.compatibility_date&&Array.isArray(v.modules)&&v.modules.length===1&&Object.entries(expected.modules[0]).every(([k,value])=>v.modules[0]?.[k]===value),'VERSION_READBACK');
}
function standardForm(p){
 const f=new FormData();f.append('metadata',new Blob([JSON.stringify(p.metadata)],{type:'application/json'}),'metadata.json');f.append(p.main,new Blob([p.modules[p.main]],{type:'application/javascript+module'}),p.main);return f;
}
function deployments(b){
 const a=b?.result?.deployments,i=b?.result_info;
 requireTrue(Array.isArray(a)&&(i===undefined||completePage(i,a.length)),'DEPLOYMENT_INVENTORY');
 return a;
}
// The test procedure has only three fixed mutations. No arbitrary target input.
// The CLI below is the sole real invocation; offline tests use a local fixture.
async function probe({json,content,beforeWrite,report=()=>{}}){
 let attempted=false;
 const mutate=async(method,path,data,form=false)=>{
  requireTrue(await beforeWrite()===true,'PREWRITE');
  report(method==='PUT'?'STANDARD_UPLOAD_INTENT':path===workers?'CREATE_FIXTURE_INTENT':'SEED_VERSION_INTENT');
  return json(method,path,data,form);
 };
 const list=async()=>{
  const a=complete(await json('GET',workers+page));
  requireTrue(a.every(w=>typeof w?.name==='string'&&w.name.length>0&&/^[a-f0-9]{32}$/.test(w.id||''))&&new Set(a.map(w=>w.id)).size===a.length&&new Set(a.map(w=>w.name)).size===a.length,'WORKER_INVENTORY');
  return a;
 };
 const before=await list();
 requireTrue(!before.some(w=>w?.name===NAME),'FIXTURE_EXISTS_NO_RETRY');
 const original=JSON.stringify(before.map(w=>[w.id,w.name]).sort());
 const created=(await mutate('POST',workers,{name:NAME,subdomain:{enabled:false,previews_enabled:false},observability:{enabled:false},logpush:false})).result;
 const id=created?.id;checkWorker(created,id,false);
 const surface=async deployed=>{
  const w=(await json('GET',workers+'/'+id)).result;checkWorker(w,id,deployed);
  requireTrue(empty((await json('GET','/workers/domains?service='+NAME)).result),'CUSTOM_DOMAINS');
  requireTrue(empty((await json('GET',script+'/schedules')).result?.schedules),'CRON');
  const all=(await json('GET','/workers/scripts')).result;
  requireTrue(Array.isArray(all),'SCRIPT_INVENTORY');
  const matches=all.filter(s=>s?.id===NAME);
  // A missing routes field for a listed script is unknown, not empty.
  requireTrue(matches.length===0&&!deployed||matches.length===1&&empty(matches[0].routes),'ROUTES_UNVERIFIED');
 };
 await surface(false);
 const versions=workers+'/'+id+'/versions';
 requireTrue(empty(complete(await json('GET',versions+page))),'NOT_EMPTY');
 const seed=pack('seed');
 const first=(await mutate('POST',versions+'?deploy=false',seedBody(seed))).result;
 requireTrue(uuid(first?.id),'SEED_RESULT_UNKNOWN');
 const firstId=first.id;
 await surface(false);
 const initial=complete(await json('GET',versions+page));
 requireTrue(initial.length===1&&initial[0]?.id===firstId,'SEED_INVENTORY');
 checkVersion((await json('GET',versions+'/'+firstId+'?include=modules')).result,firstId,seed);
 requireTrue(empty(deployments(await json('GET',script+'/deployments'+page))),'NOT_UNDEPLOYED');
 report('UNDEPLOYED_SEED_VERIFIED');
 const standard=pack('standard');
 requireTrue(!attempted,'REPEAT');attempted=true;
 // Standard Script Upload API, no follow-up activation request.
 await mutate('PUT',script,standardForm(standard),true);
 await surface(true);
 const after=complete(await json('GET',versions+page));
 requireTrue(after.length===2&&after.some(v=>v?.id===firstId)&&new Set(after.map(v=>v?.id)).size===2,'VERSION_RETENTION');
 const secondId=after.find(v=>v.id!==firstId)?.id;
 const ds=deployments(await json('GET',script+'/deployments'+page));
 requireTrue(uuid(secondId)&&ds.length===1&&Array.isArray(ds[0]?.versions)&&ds[0].versions.length===1&&ds[0].versions[0].version_id===secondId&&ds[0].versions[0].percentage===100,'STANDARD_DEPLOYMENT');
 checkVersion((await json('GET',versions+'/'+secondId+'?include=modules')).result,secondId,standard);
 checkVersion((await json('GET',versions+'/'+firstId+'?include=modules')).result,firstId,seed);
 const settings=(await json('GET',script+'/settings')).result;
 requireTrue(empty(settings?.bindings)&&settings.compatibility_date===standard.metadata.compatibility_date&&empty((await json('GET',script+'/secrets')).result),'BINDINGS');
 const sub=(await json('GET',script+'/subdomain')).result;
 requireTrue(sub?.enabled===false&&sub.previews_enabled===false,'SUBDOMAIN');
 await verifyContent(await content(script+'/content/v2'),standard);
 const end=await list();
 requireTrue(end.filter(w=>w.name===NAME).length===1&&end.find(w=>w.name===NAME)?.id===id&&JSON.stringify(end.filter(w=>w.name!==NAME).map(w=>[w.id,w.name]).sort())===original,'OTHER_WORKER_INVENTORY');
 report('STANDARD_DEPLOYMENT_VERIFIED');
 return {seedRetained:true,closed:true,bindings:0,deployments:1,workerRequestsSent:0,d1SqlSent:0};
}
async function main(){
 const e=process.env;
 const {execFileSync}=require('node:child_process');
 const validSha=/^[a-f0-9]{40}$/;
 const proveMain=()=>{try{return execFileSync('git',['ls-remote','origin','refs/heads/main'],{encoding:'utf8',timeout:10000,stdio:['ignore','pipe','ignore']}).trim()===e.GITHUB_SHA+'\trefs/heads/main'}catch{return false}};
 requireTrue(e.GITHUB_REPOSITORY==='hitoriojisan52/zenryoku-smash-staging'&&e.GITHUB_REF==='refs/heads/main'&&e.GITHUB_EVENT_NAME==='workflow_dispatch'&&e.GITHUB_RUN_ATTEMPT==='1'&&e.GITHUB_ACTOR_ID==='357278270'&&validSha.test(e.GITHUB_SHA||'')&&e.ZS_STANDARD_EXPECTED_SHA===e.GITHUB_SHA&&e.ZS_STANDARD_FREE_CONFIRMED==='true'&&e.ZS_APP_STAGE_ACCOUNT_ID===ACCOUNT&&/^\S{20,500}$/.test(e.ZS_STAGE_STANDARD_DEPLOY_PROBE_TOKEN||'')&&/^\S{20,500}$/.test(e.ZS_APP_STAGE_ANALYTICS_TOKEN||''),'CONFIG');
 requireTrue(proveMain(),'MAIN_CHANGED');
 const q=await collectQuota({account:ACCOUNT,token:e.ZS_APP_STAGE_ANALYTICS_TOKEN});
 let calls=0;
 const request=async(method,path,body,form=false)=>{
  // Methods/paths are fixed by probe(), not supplied by workflow inputs.
  if(++calls>32)stop('MANAGEMENT_BUDGET');
  let res;try{res=await fetch('https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+path,{method,redirect:'manual',headers:{authorization:'Bearer '+e.ZS_STAGE_STANDARD_DEPLOY_PROBE_TOKEN,...(body&&!form?{'content-type':'application/json'}:{})},...(body?{body:form?body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)})}catch{stop(method==='GET'?'READ_FAILED':'RESULT_UNKNOWN_NO_RETRY')}
  if(res.status===429)stop('RATE_LIMIT_NO_RETRY');
  if(!res.ok||res.redirected!==false)stop(method==='GET'?'READ_FAILED':'RESULT_UNKNOWN_NO_RETRY');
  const remaining=res.headers.get('ratelimit')?.match(/(?:^|;)\s*r=(\d+)/);
  if(remaining&&Number(remaining[1])<10)stop('MANAGEMENT_RESERVE');
  return res;
 };
 const json=async(method,path,body,form)=>{const res=await request(method,path,body,form);let b;try{b=await res.json()}catch{stop(method==='GET'?'READ_FAILED':'RESULT_UNKNOWN_NO_RETRY')}requireTrue(b?.success===true&&Object.hasOwn(b,'result'),'API_RESULT_UNKNOWN');return b};
 const result=await probe({json,content:path=>request('GET',path),beforeWrite:()=>{requireTrue(proveMain(),'MAIN_CHANGED');verifyCombinedQuota(q);return true},report:s=>console.log('STANDARD_DEPLOY_PROBE_'+s)});
 console.log('STANDARD_DEPLOY_PROBE_PASS '+JSON.stringify({...result,managementCalls:calls}));
}
module.exports={probe,pack,NAME,checkWorker,checkVersion,complete};
if(require.main===module)main().catch(e=>{const m=e?.message||'';console.error(/^(?:STANDARD_DEPLOY_PROBE|ZS_APP_STAGE_QUOTA_PREFLIGHT|PRODUCTION_INIT_PREFLIGHT_NO_GO|PRODUCTION_INIT_PACKAGE_NO_GO|PRODUCTION_INIT_TRANSPORT_NO_GO)_[A-Z_]+$/.test(m)?m:'STANDARD_DEPLOY_PROBE_STOP');process.exitCode=1});
