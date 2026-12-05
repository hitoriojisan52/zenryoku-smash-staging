'use strict';
// Read-only classification of the already-created, isolated, fixed seed.
// No Worker execution, upload, activation, D1, LINE, deletion or raw API output.
const {pack,NAME,complete,checkWorker,checkVersion}=require('./stage-standard-deploy-probe.cjs');
const {ACCOUNT,SEED}=require('./stage-standard-retained-gen93.cjs');
const W='/workers/workers',S='/workers/scripts/'+NAME,P='?page=1&per_page=100';
const need=(b,c)=>{if(!b)throw Error('STANDARD_VERSION_DIAG_'+c)};
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const hex=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
const uniq=(a,k)=>new Set(a.map(x=>x[k])).size===a.length;
function field(o,k,valid,equal){
 if(!object(o))return 'invalid_parent';
 if(!Object.hasOwn(o,k))return 'absent';
 const v=o[k];
 if(v===null)return 'null';
 return !valid(v)?'invalid_type':equal(v)?'match':'mismatch';
}
const str=x=>typeof x==='string', arr=Array.isArray, num=x=>Number.isSafeInteger(x);
function classify(v){
 const p=pack('seed'),source=p.modules[p.main],m=Array.isArray(v?.modules)&&v.modules.length===1?v.modules[0]:undefined;
 const f=(k,t,e)=>field(v,k,t,e),mf=(k,t,e)=>field(m,k,t,e);
 let strict=false;try{checkVersion(v,SEED,p);strict=true}catch{}
 return {strict,
  id:f('id',str,x=>x===SEED),urls:f('urls',arr,x=>x.length===0),bindings:f('bindings',arr,x=>x.length===0),
  main_module:f('main_module',str,x=>x===p.main),compatibility_date:f('compatibility_date',str,x=>x===p.metadata.compatibility_date),
  number:f('number',num,x=>x===1),
  created_on:f('created_on',str,x=>Number.isFinite(Date.parse(x))),
  cache_enabled:field(v?.cache_options,'enabled',x=>typeof x==='boolean',x=>x===false),
  modules:f('modules',arr,x=>x.length===1),module_name:mf('name',str,x=>x===p.main),
  module_content_type:mf('content_type',str,x=>x==='application/javascript+module'),
  module_content_base64:mf('content_base64',str,x=>x===Buffer.from(source).toString('base64')),
  module_decoded_bytes:mf('content_base64',str,x=>{if(x.length>16384)return false;const b=Buffer.from(x,'base64');return b.toString('base64')===x&&b.equals(Buffer.from(source))}),
  module_content_text:mf('content',str,x=>x===source)};
}
async function diagnose({read,report=()=>{}}){
 const a=complete(await read(W+P,'worker-list'));
 need(a.every(w=>hex(w?.id)&&typeof w.name==='string')&&uniq(a,'id')&&uniq(a,'name'),'WORKER_INVENTORY');
 const target=a.find(w=>w.name===NAME);
 need(!!target,'FIXTURE_MISSING');const id=target.id,V=W+'/'+id+'/versions';
 checkWorker((await read(W+'/'+id,'worker-detail')).result,id,false);
 const versions=complete(await read(V+P,'version-list'));
 need(versions.length===1&&versions[0]?.id===SEED,'SEED_INVENTORY');
 report('TARGET_VERIFIED',{closed:true,seedInventory:true});
 const version=(await read(V+'/'+SEED+'?include=modules','version-detail')).result;
 const state=classify(version);report('VERSION_FIELDS',state);
 // Further read-only evidence; not deployment authorization.
 const dep=await read(S+'/deployments'+P,'deployments');
 const list=dep.result?.deployments;
 let deployments='invalid_type';
 if(Array.isArray(list)){
  try{if(dep.result_info!==undefined)complete({result:list,result_info:dep.result_info});deployments=list.length===0?'empty':'nonempty'}catch{deployments='inventory_incomplete'}
 }
 report('DEPLOYMENTS',{state:deployments});
 const secrets=(await read(S+'/secrets','secrets')).result;
 report('SECRETS',{state:Array.isArray(secrets)?secrets.length===0?'empty':'nonempty':'invalid_type'});
 return state;
}
async function main(){
 const e=process.env,repo='hitoriojisan52/zenryoku-smash-staging',sha=e.GITHUB_SHA,runId=Number(e.GITHUB_RUN_ID);
 const valid=x=>/^\S{20,500}$/.test(x||'');
 need(e.GITHUB_ACTIONS==='true'&&e.GITHUB_REPOSITORY===repo&&e.GITHUB_REF==='refs/heads/main'&&e.GITHUB_EVENT_NAME==='workflow_dispatch'&&e.GITHUB_ACTOR_ID==='357278270'&&e.GITHUB_RUN_ATTEMPT==='1'&&/^[a-f0-9]{40}$/.test(sha||'')&&e.ZS_STANDARD_EXPECTED_SHA===sha&&e.ZS_STANDARD_FREE_CONFIRMED==='true'&&e.ZS_APP_STAGE_ACCOUNT_ID===ACCOUNT&&Number.isSafeInteger(runId)&&runId>0,'AUTHORIZATION');
 const meta=e.ZS_STAGE_STANDARD_METADATA_TOKEN,editor=e.ZS_STAGE_STANDARD_EDITOR_TOKEN;
 need([meta,editor,e.GITHUB_TOKEN].every(valid)&&meta!==editor,'CONFIG');
 const {execFileSync}=require('node:child_process');
 const proveMain=()=>{try{return execFileSync('git',['ls-remote','origin','refs/heads/main'],{encoding:'utf8',timeout:10000,stdio:['ignore','pipe','ignore']}).trim()===sha+'\trefs/heads/main'}catch{return false}};
 const gh=async path=>{const r=await fetch('https://api.github.com/repos/'+repo+path,{headers:{authorization:'Bearer '+e.GITHUB_TOKEN,accept:'application/vnd.github+json'},redirect:'error',signal:AbortSignal.timeout(15000)});need(r.ok,'GITHUB_READ');return r.json()};
 need(proveMain(),'MAIN_CHANGED');
 const prev=await gh('/actions/runs/47468446882');
 need(prev.id===47468446882&&prev.head_sha==='4b992e5e5b3aa04447ef3f5e16eaad64721e1514'&&prev.event==='workflow_dispatch'&&prev.run_attempt===1&&prev.conclusion==='failure','PRIOR_RUN');
 const jobs=await gh('/actions/runs/47468446882/jobs');
 need(jobs.total_count===2&&jobs.jobs?.length===2&&jobs.jobs.some(j=>j.id===145510929333&&j.conclusion==='success')&&jobs.jobs.some(j=>j.id===145510972025&&j.conclusion==='failure'),'PRIOR_JOBS');
 const hist=await gh('/actions/workflows/stage-standard-version-read-gen94.yml/runs?event=workflow_dispatch&per_page=100');
 need(hist.total_count===1&&hist.workflow_runs?.length===1&&hist.workflow_runs[0].id===runId&&hist.workflow_runs[0].head_sha===sha&&hist.workflow_runs[0].run_attempt===1,'RUN_HISTORY');
 let calls=0;
 const read=async(path,label)=>{
  need(++calls<=6&&proveMain(),'READ_BUDGET_OR_MAIN');
  const allowed=path===W+P||path===S+'/deployments'+P||path===S+'/secrets'||/^\/workers\/workers\/[a-f0-9]{32}(?:\/versions\?page=1&per_page=100|\/versions\/e35dc951-f3bf-4a14-bb03-4e653471ce4f\?include=modules)?$/.test(path);
  need(allowed,'READ_SCOPE');
  console.log('STANDARD_VERSION_DIAG_GET '+label);
  const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+path,{method:'GET',headers:{authorization:'Bearer '+(path===W+P?meta:editor),accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(15000)});
  console.log('STANDARD_VERSION_DIAG_HTTP '+label+' '+r.status);
  need(r.ok&&r.redirected===false,'READ_FAILED');
  const remaining=r.headers.get('ratelimit')?.match(/(?:^|;)\s*r=(\d+)/);
  if(remaining)need(Number(remaining[1])>=10,'MANAGEMENT_RESERVE');
  const b=await r.json();need(b?.success===true&&Object.hasOwn(b,'result'),'API_RESULT');return b;
 };
 await diagnose({read,report:(label,value)=>console.log('STANDARD_VERSION_DIAG_'+label+' '+JSON.stringify(value))});
 need(calls===6&&proveMain(),'FINAL_PROOF');
 console.log('STANDARD_VERSION_DIAG_COMPLETE '+JSON.stringify({managementGets:calls,mutations:0,workerRequests:0,d1Sql:0}));
}
module.exports={classify,diagnose};
if(require.main===module)main().catch(e=>{console.error(/^(?:STANDARD_VERSION_DIAG|STANDARD_DEPLOY_PROBE)_[A-Z_]+$/.test(e?.message||'')?e.message:'STANDARD_VERSION_DIAG_STOP');process.exitCode=1});
