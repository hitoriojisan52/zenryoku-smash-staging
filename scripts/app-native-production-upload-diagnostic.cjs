'use strict';
// GEN116: Management-only reconciliation of failed run 11. No mutation, no SQL, no Worker
// invocation, no reconstructed successful deployment witness.
const {createClient,targetHash,pins,validateVersion,versionHash}=require('./app-native-production-version-reset.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {verifyRetainedStandardInventory,verifyStandardDeploymentList}=require('./app-native-production-initialization-transport.cjs');
const {spec}=require('./app-native-production-target.cjs');
const {createMainProof}=require('./app-native-production-initialization-inspect.cjs');
const {deploymentCommitment}=require('./app-native-production-initialization-package.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',workflow='.github/workflows/app-native-production-upload-diagnostic.yml',owner=repo.split('/')[0],ownerId=357278270,repositoryId=1459765623;
const priorRun=47499890319,priorRevision='fc2fcf30f975fcdf0f931dd1a6de402f671b79f7',approvalRecord=7435542734;
const fail=c=>{throw Error('PRODUCTION_UPLOAD_DIAGNOSTIC_NO_GO_'+c)};
const pos=n=>Number.isSafeInteger(n)&&n>0;
const hex32=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s);
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s);
const empty=a=>Array.isArray(a)&&a.length===0;
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
function complete(b,n){
 const i=b?.result_info;
 if(b?.success!==true||!Array.isArray(b.result)||b.result.length!==n||i?.page!==1||i.count!==n||i.total_count!==n||i.total_pages!==undefined&&!(n?[1]:[0,1]).includes(i.total_pages))fail('INVENTORY');
 return b.result;
}
function createReadFence({account,fetcher=fetch,report=()=>{}}={}){
 if(!hex32(account)||account==='5817f07a73dbb56011012074ce1b11c5')fail('TARGET');
 const root='https://api.cloudflare.com/client/v4/',prefix=root+'accounts/'+account+'/',zone=root+'zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal';
 let calls=0;
 return async(url,o)=>{
  if(o?.method!=='GET'||o.redirect!=='manual'||o.body!==undefined||typeof url!=='string'||!(url.startsWith(prefix)||url===zone)||/\/(?:query|raw)(?:[/?]|$)/.test(url)||calls>=20)fail('READ_SCOPE');
  const n=++calls;report('GET_REQUEST',{call:n});
  let r;try{r=await fetcher(url,o)}catch{report('GET_TRANSPORT_FAILURE',{call:n});fail('READ_TRANSPORT')}
  if(Number.isInteger(r?.status)&&r.status>=100&&r.status<=599)report('GET_HTTP',{call:n,status:r.status});
  return r;
 };
}
function classifyInventory(inventory,deployments,deployed,retainedHash){
 const n=inventory?.result?.length;
 if(![1,2].includes(n)||typeof deployed!=='boolean')fail('VERSION_INVENTORY');
 const ids=verifyRetainedStandardInventory(inventory,retainedHash,n===2);
 if(deployed&&!ids.fresh)fail('DEPLOYMENT_MISMATCH');
 const deployment=verifyStandardDeploymentList(deployments,deployed?ids.fresh:null);
 return {ids,deployment,n,state:deployed?'closed-version-3-deployed':ids.fresh?'closed-version-3-present-undeployed':'retained-version-2-only'};
}
async function inspectOnly({account,token,zoneToken,authorize,fetcher=fetch,clock=Date.now,report=()=>{}}={}){
 if(typeof authorize!=='function'||await authorize()!==true)fail('AUTHORIZATION');
 const request=createClient({account,token,zoneToken,clock,fetcher:createReadFence({account,fetcher,report}),report:name=>{if(/^REST_[A-Z0-9_]+$/.test(name))report(name,{})}});
 const get=(path,zone=false)=>request({method:'GET',path,zone});
 const w=complete(await get('workers/workers?page=1&per_page=100'),1)[0],d=complete(await get('d1/database?page=1&per_page=100'),1)[0];
 if(w?.name!==spec.worker||!hex32(w.id)||d?.name!==spec.database||!uuid(d.uuid)||targetCommitment({accountId:account,workerId:w.id,databaseId:d.uuid})!==targetHash)fail('TARGET');
 const wp='workers/workers/'+w.id,sp='workers/scripts/'+spec.worker;
 const worker=(await get(wp)).result,db=(await get('d1/database/'+d.uuid)).result,brand=(await get('workers/subdomain')).result;
 if(worker?.id!==w.id||worker.name!==spec.worker||db?.uuid!==d.uuid||db.name!==spec.database||db.num_tables!==59||brand?.subdomain!==spec.subdomain||typeof worker.subdomain?.enabled!=='boolean'||typeof worker.subdomain?.previews_enabled!=='boolean')fail('TARGET');
 const deployed=worker.deployed_on!==null;
 if(deployed&&(typeof worker.deployed_on!=='string'||!Number.isFinite(Date.parse(worker.deployed_on))))fail('DEPLOYMENT_METADATA');
 report('TARGET_SURFACE',{publicEnabled:worker.subdomain.enabled,previewEnabled:worker.subdomain.previews_enabled,deployed});
 if(worker.subdomain.enabled||worker.subdomain.previews_enabled||worker.observability?.enabled!==false||worker.logpush!==false)fail('CLOSURE_UNCONFIRMED');
 if(!empty((await get('workers/domains?service='+encodeURIComponent(spec.worker))).result)||!empty((await get(sp+'/schedules')).result?.schedules))fail('ROUTES');
 const scripts=(await get('workers/scripts')).result;
 if(!Array.isArray(scripts)||scripts.length>1||deployed&&scripts.length!==1||scripts.some(s=>s.id!==spec.worker||s.routes!=null&&!empty(s.routes)))fail('LEGACY');
 complete(await get('zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal',true),0);
 complete(await get('pages/projects?page=1&per_page=10'),0);
 const inventory=await get(wp+'/versions?page=1&per_page=100');
 const deployments=await get(sp+'/deployments?page=1&per_page=100');
 const {ids,deployment,n,state}=classifyInventory(inventory,deployments,deployed,pins[1].hash);
 report('INVENTORY_VERIFIED',{state,versions:n,deployments:deployed?1:0,retainedContentVerified:false});
 validateVersion((await get(wp+'/versions/'+ids.retained+'?include=modules')).result,ids.retained,pins[1],d.uuid,clock());
 let freshVersionHash=null,freshCreatedOn=null;
 if(ids.fresh){
  const v=(await get(wp+'/versions/'+ids.fresh+'?include=modules')).result;
  const at=Date.parse(v?.created_on);
  if(v?.id!==ids.fresh||v.number!==3||!empty(v.urls)||!Number.isFinite(at)||at<Date.parse('2026-12-05T07:53:00Z')||at>clock())fail('FRESH_VERSION');
  freshVersionHash=versionHash(ids.fresh);freshCreatedOn=new Date(at).toISOString();
  if(deployed&&(Date.parse(deployment.created_on)<at||Date.parse(deployment.created_on)>clock()))fail('DEPLOYMENT_TIME');
 }
 if(await authorize()!==true)fail('AUTHORIZATION');
 return {state,targetHash,priorRun,versions:n,deployments:deployed?1:0,retainedVersionHash:pins[1].hash,freshVersionHash,freshCreatedOn,deploymentHash:deployment?deploymentCommitment(deployment.id):null,publicEnabled:false,previewEnabled:false,rowsRead:0,rowsWritten:0,publicationAllowed:false,deploymentAllowed:false,witnessVerified:false};
}
async function authorization({env,event,proveMain,fetcher=fetch,clock=Date.now}={}){
 const revision=env.GITHUB_SHA,id=Number(event?.inputs?.permit_record),runId=Number(env.GITHUB_RUN_ID),runNumber=Number(env.GITHUB_RUN_NUMBER);
 if(env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repositoryId)||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='diagnose'||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_ACTOR!==owner||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==revision||!/^[a-f0-9]{40}$/.test(revision||'')||event?.repository?.id!==repositoryId||event.sender?.id!==ownerId||event.sender.login!==owner||event.inputs.expected_sha!==revision||!['main','refs/heads/main'].includes(event.ref)||!pos(id)||!pos(runId)||!pos(runNumber)||env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true'||env.ZS_APP_PROD_ZONE_SCOPE_CONFIRMED!=='true'||!/^\S{20,500}$/.test(env.GITHUB_TOKEN||''))fail('AUTHORIZATION');
 let original;
 const get=async path=>{const r=await fetcher('https://api.github.com/repos/'+repo+path,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});if(r?.ok!==true||r.redirected!==false)fail('GITHUB_READ');return r.json()};
 return async()=>{
  if(await proveMain(revision)!==true)fail('MAIN_CHANGED');
  const c=await get('/issues/comments/'+id),r=await get('/actions/runs/'+runId),p=await get('/actions/runs/'+priorRun);
  if(p?.id!==priorRun||p.workflow_id!==439260421||p.run_number!==11||p.run_attempt!==1||p.head_sha!==priorRevision||p.head_branch!=='main'||p.event!=='workflow_dispatch'||p.status!=='completed'||p.conclusion!=='failure'||p.actor?.id!==ownerId||p.repository?.id!==repositoryId)fail('PRIOR_RUN');
  if(r?.id!==runId||r.workflow_id!==441800248||r.run_number!==runNumber||r.run_attempt!==1||r.head_sha!==revision||r.head_branch!=='main'||r.event!=='workflow_dispatch'||![workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path)||r.status!=='in_progress'||r.conclusion!==null||r.actor?.id!==ownerId||r.repository?.id!==repositoryId||r.head_repository?.id!==repositoryId)fail('RUN');
  if(c?.id!==id||c.issue_url!=='https://api.github.com/repos/'+repo+'/issues/517'||c.author_association!=='OWNER'||c.user?.id!==ownerId||c.user.login!==owner||c.user.type!=='User'||c.created_at!==c.updated_at||c.minimized===true||typeof c.body!=='string'||c.body.length>2048)fail('PERMIT');
  let permit;try{permit=JSON.parse(c.body)}catch{fail('PERMIT')}
  const expected={kind:'zs-prod-upload-diagnostic-permit-v1',approvalRecord,priorRun,revision,workflowId:r.workflow_id,runNumber,targetHash,validUntil:permit?.validUntil};
  const until=Date.parse(permit?.validUntil),created=Date.parse(c.created_at),now=clock();
  if(!exact(permit,Object.keys(expected))||Object.keys(expected).some(k=>permit[k]!==expected[k])||!Number.isFinite(until)||new Date(until).toISOString()!==permit.validUntil||!Number.isFinite(created)||created<Date.parse(p.updated_at)||created>now||until<=now||until-created>86400000)fail('PERMIT');
  if(original!==undefined&&original!==c.body)fail('PERMIT_CHANGED');original=c.body;
  if(await proveMain(revision)!==true||clock()>=until)fail('MAIN_CHANGED');
  return true;
 };
}
async function main(){
 const fs=require('node:fs'),{execFileSync}=require('node:child_process'),env=process.env;
 if(!env.GITHUB_EVENT_PATH||fs.statSync(env.GITHUB_EVENT_PATH).size>1024*1024)fail('EVENT');
 const event=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8'));
 const authorize=await authorization({env,event,proveMain:createMainProof(execFileSync)});
 const result=await inspectOnly({account:env.ZS_APP_PROD_ACCOUNT_ID,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken:env.ZS_APP_PROD_ZONE_READ_TOKEN,authorize,report:(name,data)=>console.log('PRODUCTION_UPLOAD_DIAGNOSTIC_PHASE '+name+' '+JSON.stringify(data))});
 console.log('PRODUCTION_UPLOAD_DIAGNOSTIC_RESULT '+JSON.stringify(result));
}
if(require.main===module)main().catch(e=>{console.error(/^PRODUCTION_[A-Z_]+_NO_GO_[A-Z_]+$/.test(e?.message||'')?e.message:'PRODUCTION_UPLOAD_DIAGNOSTIC_NO_GO_UNKNOWN');process.exitCode=1});
module.exports={createReadFence,inspectOnly,authorization,complete,classifyInventory};
