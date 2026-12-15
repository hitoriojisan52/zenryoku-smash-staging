'use strict';
// #1121 #60 only. No SQL, LINE, deployment, or retry route.
const {spec}=require('./app-native-production-target.cjs');
const {pins:apac}=require('./app-native-production-release-surface.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {versionHash,targetHash,createClient,createBoundedReadRate}=require('./app-native-production-version-reset.cjs');
const {complete}=require('./app-native-production-upload-diagnostic.cjs');
const {verifyDatabases}=require('./app-native-production-apac-migration.cjs');
const {collectQuota,verifyCombinedQuota}=require('./app-native-production-measured-quota.cjs');
const {rateSample,requireFresh}=require('./app-native-production-registration-evidence.cjs');
const {verify1121Readback}=require('./app-native-production-normal-deployment.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',owner=repo.split('/')[0],ownerId=357278270,repositoryId=1459765623;
const workflow='.github/workflows/app-native-production-normal-readback.yml',workflowId=442284342,sourceWorkflow='.github/workflows/app-native-production-normal-closed.yml';
const approvalRecord=7745270586,sourceApprovalId=7745051678,sourcePermitId=7745053241,sourceRunId=49612317696,sourceJobId=152786136675;
const scope=Object.freeze({revision:'bf8127973df9a6eb23d5e7baa8ab8703348f6b8e',workflowId:442113753,runNumber:60,targetHash,applicationRevision:'8ba56194bc7d87e05bd2fb8e836c44bb78d9de25',activationAt:'2026-12-16T15:00:00.000Z',priorVersionHash:'25e4635b053f15a5b3f9eccf5c67c7b05ac066037530080007fbfbdc8186afc6',priorDeploymentHash:'7e0353d1641e57c563295e426563aa7b3c0ebfb8e56dec64f2a4384c099bb4f5',priorRevision:'b6ea18d1559bbc2f4342a0fa9e686947072fbb7c',priorPackageDigest:'38b8a9e886a86126585a0b75162f5bf52425d716c15bc76c8fb9622ae8a0061a',assetDigest:'4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99',activeNumber:15,versionCount:14,deploymentCount:13,priorTagPrefix:'zs-entry-offline-',previousProductionRevision:'ff560791bba6e1bfb81ba0072b078c9dd2845b39'});
const pins=Object.freeze({...scope,createdVersionHash:'337cf94367cbcbff115785ac0ea0f94d4a4014b5648803c555cf7c491a1b3d72',packageDigest:'b5e3f337ffbb63bfa1e919a83effd02cc4a842b356e2dd14bbe65da0d1aeaa55',packageBytes:7853343,uploadIntentAt:1797358649843,deployIntentAt:1797358669444});
const approvalText='本番書込・再配備・LINE通信・切戻しは禁止として、後続を自律継続してください。';
const fail=c=>{throw Error('PRODUCTION_1121_READBACK_NO_GO_'+c)},need=(v,c)=>{if(!v)fail(c)};
const pos=n=>Number.isSafeInteger(n)&&n>0,sha=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
const exact=(a,b)=>a&&b&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(b).every(k=>Object.hasOwn(a,k)&&a[k]===b[k]);
const guards=new WeakMap();
function selected(event){
 const x=event?.inputs||{},flags=['v16_result_readback','entry_menu_inspect','ordinary_readback','initial_release_readback'];
 need(flags.every(k=>x[k]===undefined||['true','false'].includes(x[k])),'MODE');
 if(x.v16_result_readback!=='true')return false;
 need(flags.slice(1).every(k=>x[k]!=='true')&&Object.keys(x).every(k=>['expected_sha','permit_record',...flags].includes(k)),'MODE');return true;
}
function permitExpected(revision,runNumber,validUntil){return {kind:'zs-prod-1121-result-readback-permit-v1',approvalRecord,revision,workflowId,runNumber,sourceRunId,sourceJobId,sourceApprovalId,sourcePermitId,targetHash,createdVersionHash:pins.createdVersionHash,validUntil};}
function verifySourceLog(log){
 const lines=log.split(/\r?\n/).map(l=>l.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,''));
 const one=(name,expected)=>{const prefix='PRODUCTION_NORMAL_EXECUTION_PHASE '+name+' ',a=lines.filter(l=>l.startsWith(prefix));need(a.length===1,'SOURCE_LOG');let v;try{const s=a[0].slice(prefix.length);v=JSON.parse(s.startsWith('***')&&s.endsWith('***')?'{'+s.slice(3,-3)+'}':s)}catch{fail('SOURCE_LOG')}need(exact(v,expected),'SOURCE_LOG');return lines.indexOf(a[0])};
 const base={sourceVersionHash:pins.priorVersionHash,sourceDeploymentHash:pins.priorDeploymentHash,packageDigest:pins.packageDigest,assetDigest:pins.assetDigest,activationAt:pins.activationAt};
 const a=one('PUBLIC_UPLOAD_INTENT',{...base,intentAt:pins.uploadIntentAt}),b=one('PUBLIC_UPLOAD_ACK_NOT_FINAL',{digest:pins.createdVersionHash}),c=one('PUBLIC_DEPLOY_INTENT',{...base,intentAt:pins.deployIntentAt}),d=one('V16_MATCH_DEPLOY_AUTHORIZED',{...base,runId:sourceRunId,executionRevision:scope.revision,applicationRevision:scope.applicationRevision,createdVersionHash:pins.createdVersionHash,intentAt:pins.deployIntentAt}),e=one('PUBLIC_STOP_NO_RETRY',{phase:'DEPLOY',mutationAttempts:2,retryAllowed:false});
 need(a<b&&b<c&&c<d&&d<e&&lines.filter(x=>x==='PRODUCTION_NORMAL_EXECUTION_NO_GO_PUBLIC_DEPLOY_RESULT_UNKNOWN_NO_RETRY').length===1&&!lines.some(x=>x.startsWith('PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_DEPLOY_ACK_NOT_FINAL ')||x.startsWith('PRODUCTION_1121_V16_RESULT ')),'SOURCE_LOG');return true;
}
async function authorization({env,event,proveMain,fetcher=fetch,clock=Date.now}){
 const revision=env.GITHUB_SHA,runId=Number(env.GITHUB_RUN_ID),runNumber=Number(env.GITHUB_RUN_NUMBER),id=Number(event?.inputs?.permit_record);
 need(selected(event)&&env.GITHUB_ACTIONS==='true'&&env.RUNNER_ENVIRONMENT==='github-hosted'&&env.GITHUB_REPOSITORY===repo&&env.GITHUB_REPOSITORY_ID===String(repositoryId)&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='workflow_dispatch'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_JOB==='diagnose'&&env.GITHUB_ACTOR_ID===String(ownerId)&&env.GITHUB_ACTOR===owner&&env.GITHUB_WORKFLOW_REF===repo+'/'+workflow+'@refs/heads/main'&&env.GITHUB_WORKFLOW_SHA===revision&&sha(revision)&&env.ZS_APP_PROD_EXPECTED_SHA===revision&&event.repository?.id===repositoryId&&event.sender?.id===ownerId&&event.sender.login===owner&&event.inputs.expected_sha===revision&&['main','refs/heads/main'].includes(event.ref)&&pos(id)&&![approvalRecord,sourceApprovalId,sourcePermitId].includes(id)&&pos(runId)&&pos(runNumber)&&['ZS_APP_PROD_FREE_CONFIRMED','ZS_APP_PROD_SCOPE_CONFIRMED','ZS_APP_PROD_ZONE_SCOPE_CONFIRMED'].every(k=>env[k]==='true')&&/^\S{20,500}$/.test(env.GITHUB_TOKEN||'')&&typeof proveMain==='function','AUTH');
 const get=async p=>{let r;try{r=await fetcher('https://api.github.com/repos/'+repo+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)})}catch{fail('GITHUB_READ')}need(r?.ok===true&&r.redirected===false&&r.headers?.get('retry-after')==null&&r.headers?.get('x-ratelimit-remaining')!=='0','GITHUB_READ');return r.json()};
 const comment=(c,n,issue)=>c?.id===n&&c.issue_url==='https://api.github.com/repos/'+repo+'/issues/'+issue&&c.author_association==='OWNER'&&c.user?.id===ownerId&&c.user.login===owner&&c.user.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&typeof c.body==='string'&&c.body.length<4096;
 const parse=c=>{try{return JSON.parse(c.body)}catch{fail('PERMIT')}};
 let saved=null,claimed=false,failed=false,busy=false,deadline=0;
 const auth=async()=>{need(!failed&&!busy,'AUTH_TERMINAL');busy=true;try{
  need(await proveMain(revision)===true,'MAIN');
  const a=await get('/issues/comments/'+approvalRecord),p=await get('/issues/comments/'+id);
  need(comment(a,approvalRecord,1121)&&a.body.includes(approvalText)&&comment(p,id,517),'APPROVAL');
  const permit=parse(p),now=clock(),until=Date.parse(permit.validUntil),created=Date.parse(p.created_at);
  need(exact(permit,permitExpected(revision,runNumber,permit.validUntil))&&[now,until,created,Date.parse(a.created_at)].every(Number.isFinite)&&Date.parse(a.created_at)<=created&&created<=now&&now<until&&until-created<=3600000&&new Date(until).toISOString()===permit.validUntil,'PERMIT');
  const runIdentity=(r,id,w,rev,file)=>r?.id===id&&r.workflow_id===w&&r.run_attempt===1&&r.head_sha===rev&&r.head_branch==='main'&&r.event==='workflow_dispatch'&&[file,file+'@main',file+'@refs/heads/main'].includes(r.path)&&r.actor?.id===ownerId&&r.triggering_actor?.id===ownerId&&r.repository?.id===repositoryId&&r.head_repository?.id===repositoryId;
  if(saved===null){
   const r=await get('/actions/runs/'+runId);
   need(runIdentity(r,runId,workflowId,revision,workflow)&&r.run_number===runNumber&&r.status==='in_progress'&&r.conclusion===null&&Date.parse(r.created_at)>=created&&Date.parse(r.created_at)<=now,'RUN');
   const s=await get('/actions/runs/'+sourceRunId),j=await get('/actions/jobs/'+sourceJobId);
   need(runIdentity(s,sourceRunId,scope.workflowId,scope.revision,sourceWorkflow)&&s.run_number===60&&s.status==='completed'&&s.conclusion==='failure'&&Date.parse(s.updated_at)<=Date.parse(a.created_at)&&j.id===sourceJobId&&j.run_id===sourceRunId&&j.run_attempt===1&&j.head_sha===scope.revision&&j.name==='deploy_closed'&&j.status==='completed'&&j.conclusion==='failure'&&Date.parse(j.started_at)<=pins.uploadIntentAt&&Date.parse(j.completed_at)>=pins.deployIntentAt,'SOURCE');
   const sa=await get('/issues/comments/'+sourceApprovalId),sp=await get('/issues/comments/'+sourcePermitId);
   need(comment(sa,sourceApprovalId,517)&&comment(sp,sourcePermitId,517)&&exact(parse(sa),{kind:'zs-prod-1121-v16-update-approval-v1',...scope})&&exact(parse(sp),{kind:'zs-prod-1121-v16-update-permit-v1',approvalRecord:sourceApprovalId,...scope,validUntil:'2026-12-15T19:00:00.000Z'})&&Date.parse(sa.created_at)<=Date.parse(sp.created_at)&&Date.parse(sp.created_at)<=Date.parse(s.created_at),'SOURCE_PERMIT');
   const log=await require('./app-native-production-normal-execution.cjs').readPublicPushStageLog({fetcher,token:env.GITHUB_TOKEN,jobId:sourceJobId});
   need(log.requestedJobId===sourceJobId&&verifySourceLog(log.content),'SOURCE_LOG');
   const prod=await get('/branches/production');need(prod.protected===true&&prod.commit?.sha===scope.previousProductionRevision,'PRODUCTION');
   const name='app-native-business-production',e=await get('/environments/'+name),br=await get('/environments/'+name+'/deployment-branch-policies'),reviews=await get('/actions/runs/'+runId+'/approvals'),jobs=await get('/actions/runs/'+runId+'/jobs?per_page=100');
   const rules=e.protection_rules,gate=rules?.find(r=>r.type==='required_reviewers'),reviewer=gate?.reviewers?.[0];
   need(e.name===name&&pos(e.id)&&e.can_admins_bypass===false&&e.deployment_branch_policy?.protected_branches===false&&e.deployment_branch_policy?.custom_branch_policies===true&&rules?.length===2&&rules.filter(x=>x.type==='branch_policy').length===1&&gate?.prevent_self_review===false&&gate.reviewers?.length===1&&reviewer?.type==='User'&&reviewer.reviewer?.id===ownerId&&reviewer.reviewer.login===owner&&br.total_count===2&&br.branch_policies?.length===2&&br.branch_policies.every(x=>x.type==='branch')&&JSON.stringify(br.branch_policies.map(x=>x.name).sort())==='["main","production"]'&&reviews?.length===1&&reviews[0].state==='approved'&&reviews[0].user?.id===ownerId&&reviews[0].user.login===owner&&reviews[0].environments?.length===1&&reviews[0].environments[0].id===e.id&&reviews[0].environments[0].name===name,'ENVIRONMENT');
   need(jobs.total_count===2&&jobs.jobs?.length===2&&new Set(jobs.jobs.map(x=>x.name)).size===2&&jobs.jobs.every(x=>x.run_id===runId&&x.run_attempt===1&&x.head_sha===revision&&(x.name==='offline'?x.status==='completed'&&x.conclusion==='success':x.name==='diagnose'&&x.status==='in_progress'&&x.conclusion===null)),'EXCLUSIVE');
   saved=p.body;
  }
  need(saved===p.body&&await proveMain(revision)===true&&clock()<until,'MAIN');deadline=until;return true;
 }catch(e){failed=true;throw e}finally{busy=false}};
 guards.set(auth,{claim:()=>{need(!claimed&&!failed&&deadline>clock(),'REUSE');claimed=true},window:()=>need(!failed&&clock()<deadline,'WINDOW')});return auth;
}
async function run({env,authorize,fetcher=fetch,clock=Date.now,report=()=>{}}){
 const checkpoint=stage=>report('CHECKPOINT',{stage});
 checkpoint('AUTHORIZATION');
 const guard=guards.get(authorize);need(guard&&await authorize()===true,'AUTH');guard.claim();
 const account=env.ZS_APP_PROD_ACCOUNT_ID,token=env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken=env.ZS_APP_PROD_ZONE_READ_TOKEN,analytics=env.ZS_APP_PROD_ANALYTICS_TOKEN;
 need(/^[a-f0-9]{32}$/.test(account||'')&&account!=='5817f07a73dbb56011012074ce1b11c5'&&[token,zoneToken,analytics].every(v=>/^\S{20,500}$/.test(v||'')),'CONFIG');
 const api='https://api.cloudflare.com/client/v4/',prefix=api+'accounts/'+account+'/',wl='workers/workers?page=1&per_page=100',sp='workers/scripts/'+spec.worker,zone='zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal',rate=createBoundedReadRate({report}),started=clock(),day=new Date(started).toISOString().slice(0,10);
 let calls=0,workerId=null,priorId=null,nextId=null,quotaCalls=0;
 const window=()=>{guard.window();const n=clock();need(n>=started&&n-started<=240000&&new Date(n).toISOString().slice(0,10)===day,'WINDOW');return n};
 const transport=async(url,o)=>{window();need(++calls<=26&&o?.redirect==='manual','HTTP_SCOPE');
  const allowed=[wl,'d1/database?page=1&per_page=100',sp+'/deployments?page=1&per_page=100',sp+'/settings',sp+'/schedules',sp+'/secrets',sp+'/subdomain','workers/domains?service='+encodeURIComponent(spec.worker),'workers/scripts','pages/projects?page=1&per_page=10',...(workerId?['workers/workers/'+workerId+'/versions?page=1&per_page=100']:[]),...([priorId,nextId].filter(Boolean).flatMap(id=>[sp+'/versions/'+id,'workers/workers/'+workerId+'/versions/'+id+'?include=modules']))];
  if(o.method==='GET')need(o.body===undefined&&(allowed.some(p=>url===prefix+p)&&o.headers?.authorization==='Bearer '+token||url===api+zone&&o.headers?.authorization==='Bearer '+zoneToken),'HTTP_SCOPE');
  else if(o.method==='POST'&&url===api+'graphql'){let x;try{x=JSON.parse(o.body)}catch{fail('QUOTA_SCOPE')}need(++quotaCalls<=2&&o.headers?.authorization==='Bearer '+analytics&&x.variables?.accountTag===account&&typeof x.query==='string'&&(/^query EntryQuota\(/.test(x.query)||/^query ProductionWorkerQuota\(/.test(x.query)),'QUOTA_SCOPE');}
  else fail('HTTP_SCOPE');
  let r;try{r=await fetcher(url,o)}catch{fail('HTTP_UNKNOWN_NO_RETRY')}need(r?.ok===true&&r.redirected===false&&r.headers?.get('retry-after')==null,'HTTP');return r;
 };
 const client=createClient({account,token,zoneToken,closureReadOnly:true,boundedReadRate:rate,clock,fetcher:transport});
 const read=async path=>(await client({path})).result;
 checkpoint('WORKER_IDENTITY');
 const worker=complete(await client({path:wl}),1)[0];workerId=worker.id;
 need(worker.name===spec.worker&&targetCommitment({accountId:account,workerId,databaseId:apac.sourceDb})===targetHash&&worker.subdomain?.enabled===true&&worker.subdomain?.previews_enabled===false,'TARGET');
 checkpoint('DATABASE_METADATA');
 verifyDatabases(await client({path:'d1/database?page=1&per_page=100'}));
 checkpoint('QUOTA');
 const quota=await collectQuota({account,token:analytics,clock,report,fetcher:async(u,o)=>{rate.before();const r=await transport(u,o);rate.after({headers:r.headers,credential:'analytics',status:r.status});return r}});
 checkpoint('REAUTHORIZE_AFTER_QUOTA');
 need(await authorize()===true,'AUTH');verifyCombinedQuota(quota,window());
 const fresh=async()=>{rate.before();const r=await transport(prefix+wl,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)});rate.after({headers:r.headers,credential:'bootstrap',status:r.status});const w=complete(await r.json(),1)[0];need(w.id===workerId&&w.name===spec.worker,'TARGET');return rateSample(r.headers,window())};
 checkpoint('REST_PREFLIGHT');
 const pre=await fresh();requireFresh(pre,window());
 const wp='workers/workers/'+workerId,vpath=wp+'/versions?page=1&per_page=100',dpath=sp+'/deployments?page=1&per_page=100';
 checkpoint('VERSION_INVENTORY');
 const versions=await client({path:vpath}),list=complete(versions,16-1);
 checkpoint('DEPLOYMENT_INVENTORY');
 const deployments=await client({path:dpath});
 priorId=list.find(x=>x.number===15)?.id;nextId=list.find(x=>x.number===16)?.id;
 need(versionHash(priorId)===pins.priorVersionHash&&versionHash(nextId)===pins.createdVersionHash,'VERSION');
 checkpoint('PRIOR_MODULE');
 const priorVersion=await read(wp+'/versions/'+priorId+'?include=modules');
 checkpoint('PRIOR_BINDINGS');
 const priorView=await read(sp+'/versions/'+priorId);
 checkpoint('CANDIDATE_MODULE');
 const candidateVersion=await read(wp+'/versions/'+nextId+'?include=modules');
 checkpoint('CANDIDATE_BINDINGS');
 const candidateView=await read(sp+'/versions/'+nextId);
 checkpoint('SETTINGS');
 const settings=await read(sp+'/settings');
 checkpoint('SECRET_METADATA');
 const secrets=await read(sp+'/secrets');
 checkpoint('SUBDOMAIN');
 const subdomain=await read(sp+'/subdomain');
 checkpoint('SCHEDULES');
 const schedules=(await read(sp+'/schedules'))?.schedules;
 checkpoint('DOMAINS');
 const domains=await read('workers/domains?service='+encodeURIComponent(spec.worker));
 checkpoint('SCRIPTS');
 const scripts=await read('workers/scripts');
 checkpoint('ZONES');
 const zones=complete(await client({path:zone,zone:true}),0);
 checkpoint('PAGES');
 const pages=complete(await client({path:'pages/projects?page=1&per_page=10'}),0);
 checkpoint('VERIFY_OBSERVATION');
 const result=verify1121Readback({versions,deployments,priorVersion,priorView,candidateVersion,candidateView,settings,secrets,worker,subdomain,schedules,domains,zones,pages,scripts,databaseId:apac.database,now:window(),pins},report);
 checkpoint('RECHECK_INVENTORY');
 const v2=await client({path:vpath}),d2=await client({path:dpath});
 need(JSON.stringify(v2.result)===JSON.stringify(versions.result)&&JSON.stringify(d2.result)===JSON.stringify(deployments.result),'OBSERVATION_CHANGED');
 checkpoint('REST_POSTFLIGHT');
 const post=await fresh();requireFresh(post,window());need(pre.name===post.name,'REST_BRACKET');
 checkpoint('FINAL_AUTHORIZATION');
 need(await authorize()===true,'AUTH');verifyCombinedQuota(quota,window());
 return {...result,sourceRunId,sourceJobId,apiCalls:calls,sqlCalls:0,rowsWritten:0,lineCalls:0,deploymentPosts:0,configurationWrites:0};
}
module.exports={selected,permitExpected,verifySourceLog,authorization,run,pins};
