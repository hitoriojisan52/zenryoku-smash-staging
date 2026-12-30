'use strict';
// T01 bounded continuation after an independently proven pre-mutation stop.
// The dedicated read-only preflight and the first actual attempt are distinct
// issue-comment events; unknown results and duplicate actual attempts fail closed.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const p=require('./t01-provider-execution.cjs'),d=require('./t01-provider-diagnose-once.cjs');
const WORKFLOW='.github/workflows/t01-provider-continuation.yml',OWNER_LOGIN='hitoriojisan52';
const STOP_MAIN='bf3999c092b76b248bdc04f107de9f5de6dba3a4',STOP_RUN=52786778640,STOP_JOB=163389762819,STOP_PERMIT=8226607367,STOP_AT='2026-12-30T16:02:17Z',STOP_WORKFLOW=474371255,PROBE_RUN=52786652968;
const fail=x=>{throw Error('T01_CONTINUATION_'+x)},sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x),num=x=>/^[1-9][0-9]{0,14}$/.test(String(x)),token=x=>typeof x==='string'&&/^\S{20,500}$/.test(x);
const title=(mode,id)=>'T01 '+(mode==='preflight'?'full read-only preflight ':'first-use continuation ')+id;
const command=(mode,main)=>'Q29-T01-'+(mode==='preflight'?'FULL-PREFLIGHT-V2':'ISOLATED-CONTINUATION-V2')+' main='+main+' candidate='+p.CANDIDATE+' stopped-run='+STOP_RUN+' target='+p.NAME+' free-invocation-logs=confirmed';
const ghBase='https://api.github.com/repos/'+p.REPO+'/',cfOrigin='https://api.cloudflare.com',cfBase=cfOrigin+'/client/v4/accounts/'+p.ACCOUNT;
const runs='actions/workflows/'+path.basename(WORKFLOW)+'/runs?event=issue_comment&per_page=100';
const oldRuns='actions/workflows/'+path.basename(p.WORKFLOW)+'/runs?event=issue_comment&per_page=100';
const jobs=id=>'actions/runs/'+id+'/jobs?filter=latest&per_page=100';
const same=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
const inv=b=>Array.isArray(b?.workflow_runs)&&Number.isSafeInteger(b.total_count)&&b.total_count===b.workflow_runs.length&&b.total_count<=100&&b.workflow_runs.every(x=>num(x?.id))&&new Set(b.workflow_runs.map(x=>x.id)).size===b.workflow_runs.length;
const runMatches=(r,w,main,id,wid)=>r?.id===Number(id)&&r.workflow_id===wid&&[w,w+'@main',w+'@refs/heads/main'].includes(r.path)&&r.head_sha===main&&r.head_branch==='main'&&r.event==='issue_comment'&&r.run_attempt===1&&r.repository?.id===p.REPO_ID&&r.head_repository?.id===p.REPO_ID&&r.repository?.full_name===p.REPO&&r.actor?.id===p.OWNER&&r.triggering_actor?.id===p.OWNER;
function authorize(e,event,now=Date.now()){
 const main=e.GITHUB_SHA,x=event?.comment,i=event?.issue,mode=x?.body===command('preflight',main)?'preflight':x?.body===command('actual',main)?'actual':null,created=Date.parse(x?.created_at);
 if(!mode||e.GITHUB_ACTIONS!=='true'||e.RUNNER_ENVIRONMENT!=='github-hosted'||e.GITHUB_REPOSITORY!==p.REPO||e.GITHUB_REPOSITORY_ID!==String(p.REPO_ID)||e.GITHUB_ACTOR_ID!==String(p.OWNER)||e.GITHUB_ACTOR!==OWNER_LOGIN||e.GITHUB_EVENT_NAME!=='issue_comment'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_RUN_ATTEMPT!=='1'||e.GITHUB_JOB!=='execute'||e.GITHUB_WORKFLOW_REF!==p.REPO+'/'+WORKFLOW+'@refs/heads/main'||e.GITHUB_WORKFLOW_SHA!==main||!sha(main)||main===STOP_MAIN||!num(e.GITHUB_RUN_ID)||Number(e.GITHUB_RUN_ID)<=STOP_RUN||!token(e.GH_TOKEN)||e.ZS_ISOLATED_ACCOUNT_ID!==p.ACCOUNT||e.CLOUDFLARE_ACCOUNT_ID!==p.ACCOUNT||!token(e.ZS_ISOLATED_PROVISION_TOKEN)||e.CLOUDFLARE_API_TOKEN!==e.ZS_ISOLATED_PROVISION_TOKEN||!token(e.ZS_ISOLATED_ANALYTICS_TOKEN)||e.ZS_ISOLATED_ANALYTICS_TOKEN===e.ZS_ISOLATED_PROVISION_TOKEN)fail('OWNER_SCOPE');
 if(event?.action!=='created'||event?.sender?.id!==p.OWNER||event?.sender?.login!==OWNER_LOGIN||event?.repository?.id!==p.REPO_ID||event?.repository?.full_name!==p.REPO||i?.number!==p.ISSUE||i?.state!=='open'||i.pull_request!=null||!num(x?.id)||x.id<=STOP_PERMIT||x?.user?.id!==p.OWNER||x?.user?.login!==OWNER_LOGIN||x.author_association!=='OWNER'||x.created_at!==x.updated_at||!Number.isFinite(created)||!Number.isFinite(now)||created>now||now-created>1800000)fail('PERMIT');
 return Object.freeze({mode,main,permit:String(x.id),created:x.created_at,runId:e.GITHUB_RUN_ID,cf:e.ZS_ISOLATED_PROVISION_TOKEN,ro:e.ZS_ISOLATED_ANALYTICS_TOKEN,gh:e.GH_TOKEN});
}
function marks(log){
 if(typeof log!=='string'||!log)fail('LOG_PROOF');
 return log.split(/\r?\n/).map(x=>x.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z /,'').replace(/\x1b\[[0-9;]*m/g,'')).filter(x=>x.startsWith('T01_RECOVERY ')||x.startsWith('T01_CONTINUATION ')).map(x=>{try{return JSON.parse(x.slice(x.indexOf(' ')+1))}catch{fail('LOG_PROOF')}});
}
function verifyStopLog(log){
 const m=marks(log);
 const expected=[{phase:'ANALYTICS_CREDENTIAL_PRESENT',source:'ISOLATED_ANALYTICS'},...['FIXED_INPUT','FIXTURE','OWNER_PERMIT'].map(name=>({phase:'DIAGNOSTIC_STEP',name})),{phase:'PREVIOUS_STOP_PROVEN',oldRun:52769333064,diagnosisRun:52774402434,credentialCheckRun:PROBE_RUN},{phase:'DIAGNOSTIC_STEP',name:'D1_QUOTA'},{phase:'DIAGNOSTIC_STEP',name:'WORKER_QUOTA'},{phase:'WORKER_QUOTA_STATE',state:'MEASURED_ESTIMATE'},{phase:'DIAGNOSTIC_STEP',name:'FREE_LOG_PLAN'},{phase:'STOP_NO_RETRY',stage:'FREE_LOG_PLAN',code:'T01_PROVIDER_ACCESS',retryAllowed:false}];
 if(!same(m,expected))fail('STOP_NOT_PROVEN');
}
function verifyPreflightLog(log,main){
 const m=marks(log),sequence=['PREFLIGHT_BEGIN','FIXED_INPUT','FIXTURE','OWNER_PERMIT','D1_QUOTA','WORKER_QUOTA','WORKER_QUOTA_STATE','FREE_LOG_PLAN','QUOTA_PLAN_CONTRACT','QUOTA_CONTRACT','LOG_USAGE','QUOTA','WORKER_INVENTORY','D1_INVENTORY','DEDICATED_ABSENCE','INVENTORY_CONTRACT','DEDICATED_ABSENT','TELEMETRY_DRY','OWNER_RECHECK','ZONE_ROUTE_PROOF','PREFLIGHT_READ_ONLY_PASS','PREFLIGHT_COMPLETE'];
 if(!same(m.map(x=>x.phase==='DIAGNOSTIC_STEP'?x.name:x.phase),sequence)||m.some(x=>x.phase==='DIAGNOSTIC_STEP'&&Object.keys(x).length!==2))fail('PREFLIGHT_NOT_PROVEN');
 const start=m[0],worker=m[6],contract=m[9],quota=m[11],inventory=m[15],absent=m[16],pass=m[20],end=m[21];
 const integer=x=>Number.isSafeInteger(x)&&x>=0;
 if(!same(start,{phase:'PREFLIGHT_BEGIN',main,candidate:p.CANDIDATE,readOnly:true})||!same(end,{phase:'PREFLIGHT_COMPLETE',main,candidate:p.CANDIDATE,readOnly:true,createAllowed:false,retryAllowed:false})||
 !same(worker,{phase:'WORKER_QUOTA_STATE',state:'MEASURED_ESTIMATE'})||!same(contract,{phase:'QUOTA_CONTRACT',d1Ok:true,workerOk:true,logPlanOk:true})||!same(pass,{phase:'PREFLIGHT_READ_ONLY_PASS',createAllowed:false,retryAllowed:false})||
 quota.phase!=='QUOTA'||quota.freePlan!==true||!integer(quota.d1Read)||quota.d1Read+p.maxBudget.reads>=3500000||!integer(quota.d1Write)||quota.d1Write+p.maxBudget.writes>=70000||!integer(quota.workerRequests)||quota.workerRequests+p.maxBudget.worker>=70000||!['bytes','events'].includes(quota.logUnit)||!integer(quota.logUsageUpper)||!integer(quota.logLimit)||quota.logLimit<(quota.logUnit==='bytes'?p.maxBudget.logBytes:100)||(quota.logUnit==='events'&&quota.logLimit>200000)||quota.logUsageUpper+(quota.logUnit==='bytes'?p.maxBudget.logBytes:100)>=quota.logLimit*0.7||Object.keys(quota).length!==8||
 inventory.phase!=='INVENTORY_CONTRACT'||inventory.workerExists!==false||inventory.dbExists!==false||!integer(inventory.workerCount)||inventory.workerCount>=100||!integer(inventory.databaseCount)||inventory.databaseCount>=10||Object.keys(inventory).length!==5||
 !same(absent,{phase:'DEDICATED_ABSENT',workerCount:inventory.workerCount,databaseCount:inventory.databaseCount}))fail('PREFLIGHT_NOT_PROVEN');
}
function verifyJobs(run,bag,which){
 if(!Array.isArray(bag?.jobs)||bag.total_count!==bag.jobs.length||bag.jobs.length!== (which==='stop'?3:2)||new Set(bag.jobs.map(x=>x.name)).size!==bag.jobs.length||bag.jobs.some(x=>x.run_id!==run.id||x.status!=='completed'))fail('JOB_PROOF');
 const offline=bag.jobs.find(x=>x.name==='offline'),execute=bag.jobs.find(x=>x.name==='execute'),credential=bag.jobs.find(x=>x.name==='credential_check');
 if(offline?.conclusion!=='success'||execute?.conclusion!==(which==='stop'?'failure':'success')||!num(execute?.id)||which==='stop'&&(execute.id!==STOP_JOB||credential?.conclusion!=='skipped')||which!=='stop'&&credential)fail('JOB_PROOF');
 return execute.id;
}
async function readLog(c,fetcher,id){
 const {readPublicPushStageLog}=require('./app-native-production-normal-execution.cjs'),r=await readPublicPushStageLog({fetcher,token:c.gh,jobId:id});
 if(r.requestedJobId!==id)fail('LOG_PROOF');return r.content;
}
function checkEventProof(c,{main,current,workflow,old,oldInventory,inventory,comment},now){
 if(main?.object?.sha!==c.main||workflow?.path!==WORKFLOW||workflow?.state!=='active'||!num(workflow.id)||!runMatches(current,WORKFLOW,c.main,c.runId,workflow.id)||current.status!=='in_progress'||current.conclusion!==null||current.display_title!==title(c.mode,c.permit)||!runMatches(old,p.WORKFLOW,STOP_MAIN,STOP_RUN,STOP_WORKFLOW)||old.status!=='completed'||old.conclusion!=='failure'||old.updated_at!==STOP_AT||old.display_title!=='T01 isolated recovery '+STOP_PERMIT)fail('RUN_PROOF');
 if(!inv(oldInventory)||oldInventory.workflow_runs.filter(x=>String(x.display_title).startsWith('T01 isolated recovery ')).length!==1||!oldInventory.workflow_runs.some(x=>x.id===STOP_RUN&&x.display_title===old.display_title))fail('PRIOR_ATTEMPT_UNKNOWN');
 if(!inv(inventory)||inventory.workflow_runs.some(x=>x.event!=='issue_comment'||x.workflow_id!==workflow.id||!sha(x.head_sha)))fail('RUN_INVENTORY');
 const pre=inventory.workflow_runs.filter(x=>String(x.display_title).startsWith('T01 full read-only preflight ')),actual=inventory.workflow_runs.filter(x=>String(x.display_title).startsWith('T01 first-use continuation '));
 if(pre.length!==1||actual.length!==(c.mode==='actual'?1:0)||(c.mode==='actual'?actual[0]:pre[0])?.id!==current.id)fail('ATTEMPT_UNKNOWN');
 if(comment?.id!==Number(c.permit)||comment.user?.id!==p.OWNER||comment.user?.login!==OWNER_LOGIN||comment.author_association!=='OWNER'||comment.issue_url!==ghBase+'issues/'+p.ISSUE||comment.body!==command(c.mode,c.main)||comment.created_at!==c.created||comment.updated_at!==c.created||comment.minimized===true||!Number.isFinite(Date.parse(c.created))||now<Date.parse(c.created)||now-Date.parse(c.created)>1800000)fail('PERMIT');
 if(c.mode==='preflight')return null;
 const prior=pre[0],priorPermit=prior.display_title.slice('T01 full read-only preflight '.length),at=Date.parse(prior.updated_at);
 if(!runMatches(prior,WORKFLOW,c.main,prior.id,workflow.id)||prior.status!=='completed'||prior.conclusion!=='success'||prior.id>=current.id||!num(priorPermit)||Number(priorPermit)>=Number(c.permit)||!Number.isFinite(at)||at>Date.parse(c.created)||Date.parse(c.created)-at>1800000)fail('PREFLIGHT_NOT_PROVEN');
 return prior;
}
// Only the exact observation API calls may use the read-only token. The
// telemetry POST is a canonical dry query with the fixed fictional Worker
// name; the account's other logs are neither queried individually nor printed.
function observationRouter(c,fetcher=fetch,clock=Date.now){
 const zones=new Set();
 const eqParams=(u,pairs)=>u.searchParams.size===pairs.length&&pairs.every(([k,v])=>u.searchParams.getAll(k).length===1&&u.searchParams.get(k)===v);
 const scope=url=>{const u=new URL(url);return u.origin===cfOrigin&&([cfBase+'/observability/usage/limit',cfBase+'/workers/observability/usage',cfBase+'/workers/observability/telemetry/query'].includes(u.origin+u.pathname)||u.pathname==='/client/v4/zones'||/^\/client\/v4\/zones\/[0-9a-f]{32}\/workers\/routes$/.test(u.pathname));};
 const read=async(url,opt)=>{
  const u=new URL(url),now=clock(),day=new Date(now).toISOString().slice(0,10);
  if(!scope(url)||u.username||u.password||u.hash||opt.redirect!=='manual'||opt.headers?.authorization!=='Bearer '+c.cf)fail('READ_SCOPE');
  let ok=false;
  if(opt.method==='GET'&&opt.body===undefined){
   if(url===cfBase+'/observability/usage/limit')ok=true;
   if(u.origin+u.pathname===cfBase+'/workers/observability/usage'){
    const from=String(Date.parse(day+'T00:00:00.000Z')),to=u.searchParams.get('to');
    ok=typeof to==='string'&&/^\d{13}$/.test(to)&&eqParams(u,[['from',from],['to',to]])&&Number(to)>=Number(from)&&Number(to)<=now+1000;
   }
   if(u.pathname==='/client/v4/zones')ok=eqParams(u,[['account.id',p.ACCOUNT],['page','1'],['per_page','50'],['type','full,partial,secondary,internal']]);
   if(/^\/client\/v4\/zones\/[0-9a-f]{32}\/workers\/routes$/.test(u.pathname))ok=!u.search&&zones.has(u.pathname.split('/')[4]);
  }
  if(url===cfBase+'/workers/observability/telemetry/query'&&opt.method==='POST'&&typeof opt.body==='string'){
   let q;try{q=JSON.parse(opt.body)}catch{fail('READ_SCOPE')}
   const a=q?.timeframe?.from,b=q?.timeframe?.to;
   ok=Number.isSafeInteger(a)&&Number.isSafeInteger(b)&&b>a&&b-a<=(c.mode==='preflight'?60000:900000)&&b<=now+1000&&b>=now-30000&&same(q,p.telemetryQuery(a,b));
  }
  if(!ok)fail('READ_SCOPE');
  const r=await fetcher(url,{...opt,headers:{...opt.headers,authorization:'Bearer '+c.ro}});
  if(u.pathname==='/client/v4/zones'&&r?.ok===true&&r.redirected===false){
   const raw=await r.clone().text();if(Buffer.byteLength(raw)>4*1024*1024)fail('READ_SCOPE');
   const x=JSON.parse(raw),i=x.result_info;
   zones.clear();
   if(x.success===true&&Array.isArray(x.result)&&i?.page===1&&i?.per_page===50&&i?.count===x.result.length&&i?.total_count===x.result.length&&x.result.length<=50&&x.result.every(z=>/^[0-9a-f]{32}$/.test(z?.id)&&z.account?.id===p.ACCOUNT))for(const z of x.result)zones.add(z.id);
  }
  return r;
 };
 return {scope,read};
}
async function execute({c,artifact,root,runtime,fetcher=fetch,clock=Date.now,proveCurrent,quota,workerQuota,proxyFactory,runner,emit=()=>{},loadLog=readLog}){
 const priorPath='actions/runs/'+STOP_RUN,curPath='actions/runs/'+c.runId,wfPath='actions/workflows/'+path.basename(WORKFLOW),commentPath='issues/comments/'+c.permit;
 const allow=new Set(['git/ref/heads/main',priorPath,curPath,wfPath,oldRuns,runs,commentPath,jobs(STOP_RUN)]);
 const readOnly=d.readTransport(c,fetcher,clock),obs=observationRouter(c,fetcher,clock);
 const api=async(url,opt)=>{
  if(url.startsWith(ghBase)){if(!allow.has(url.slice(ghBase.length))||opt.method!=='GET'||opt.body!==undefined||opt.redirect!=='manual'||opt.headers?.authorization!=='Bearer '+c.gh)fail('GH_SCOPE');const r=await fetcher(url,opt);if(r?.ok===true&&r.headers?.get('link'))fail('GH_PAGINATION');return r;}
  if(!url.startsWith(cfOrigin+'/client/v4/')||opt.headers?.authorization!=='Bearer '+c.cf)fail('PROVIDER_SCOPE');
  if(obs.scope(url))return obs.read(url,opt);
  if(c.mode==='preflight')return readOnly(url,opt);
  return fetcher(url,opt);
 };
 const gql=async(url,opt)=>{if(url!==cfOrigin+'/client/v4/graphql'||opt.headers?.authorization!=='Bearer '+c.ro)fail('READ_SCOPE');return readOnly(url,opt)};
 const wrap=h=>opts=>h({...opts,account:p.ACCOUNT,token:c.ro,fetcher:gql});
 let logged=false;
 const gate=async({gh})=>{
  const main=await gh('git/ref/heads/main'),current=await gh(curPath),workflow=await gh(wfPath),old=await gh(priorPath),oldInventory=await gh(oldRuns),inventory=await gh(runs),comment=await gh(commentPath);
  const prior=checkEventProof(c,{main,current,workflow,old,oldInventory,inventory,comment},clock());
  if(!logged){
   const oldJob=verifyJobs(old,await gh(jobs(STOP_RUN)),'stop');verifyStopLog(await loadLog(c,fetcher,oldJob));
   if(prior){allow.add(jobs(prior.id));const job=verifyJobs(prior,await gh(jobs(prior.id)),'preflight');verifyPreflightLog(await loadLog(c,fetcher,job),c.main);}
   logged=true;
  }
 };
 const blocked=()=>fail('MUTATION_REFUSED');
 if(c.mode==='preflight')emit({phase:'PREFLIGHT_BEGIN',main:c.main,candidate:p.CANDIDATE,readOnly:true});
 const res=await p.runProvider({c,artifact,root,runtime,fetcher:api,clock,proveCurrent,quota:wrap(quota),workerQuota:wrap(workerQuota),proxyFactory:c.mode==='preflight'?blocked:proxyFactory,runner:c.mode==='preflight'?{runIsolated:blocked}:runner,emit,...(c.mode==='preflight'?{diagnosticPermit:gate}:{recoveryPermit:gate})});
 if(c.mode==='preflight'){
  if(res?.preflightPass!==true||res.readOnly!==true)fail('PREFLIGHT_NOT_PROVEN');
  emit({phase:'PREFLIGHT_COMPLETE',main:c.main,candidate:p.CANDIDATE,readOnly:true,createAllowed:false,retryAllowed:false});
 }
 return res;
}
module.exports={WORKFLOW,STOP_MAIN,STOP_RUN,STOP_JOB,STOP_PERMIT,STOP_AT,STOP_WORKFLOW,PROBE_RUN,title,command,authorize,verifyStopLog,verifyPreflightLog,verifyJobs,checkEventProof,observationRouter,execute};
if(require.main===module){
 let stage='OWNER_ENV';
 (async()=>{
  const [root,runtime,artifactPath]=process.argv.slice(2).map(s=>path.resolve(s)),e=process.env,c=authorize(e,JSON.parse(fs.readFileSync(e.GITHUB_EVENT_PATH,'utf8')));
  stage='CANDIDATE_CHECKOUT';const current=(dir,rev)=>cp.execFileSync('git',['-C',dir,'rev-parse','HEAD'],{encoding:'utf8',timeout:15000,maxBuffer:4096}).trim()===rev;
  if(!current(root,p.CANDIDATE)||!current(process.cwd(),c.main))fail('SOURCE');
  stage='ARTIFACT_DIGEST';const raw=fs.readFileSync(artifactPath,'utf8');if(crypto.createHash('sha256').update(raw).digest('hex')!==e.T01_ARTIFACT_DIGEST)fail('ARTIFACT_DIGEST');
  stage='RUNTIME_IMPORT';const proxy=c.mode==='actual'?require(require.resolve('wrangler',{paths:[runtime]})).getPlatformProxy:undefined;
  await execute({c,artifact:JSON.parse(raw),root,runtime,proveCurrent:async rev=>current(process.cwd(),rev),quota:require(path.join(root,'scripts/d1-quota-preflight.cjs')).checkQuota,workerQuota:require(path.join(root,'scripts/shared-worker-analytics.cjs')).checkWorkerAnalytics,proxyFactory:proxy,runner:c.mode==='actual'?require(path.join(root,'scripts/t01-isolated-runner.cjs')):undefined,emit:x=>{stage=x.phase==='DIAGNOSTIC_STEP'?x.name:x.phase;console.log('T01_CONTINUATION '+JSON.stringify(x));}});
 })().catch(e=>{const code=/^(?:T01_CONTINUATION_|T01_PROVIDER_|T01_DIAG_|ZS_APP_STAGE_QUOTA_PREFLIGHT_)[A-Z_]+$/.test(e?.message??'')?e.message:'T01_CONTINUATION_STOP_NO_RETRY';console.error('T01_CONTINUATION '+JSON.stringify({phase:'STOP_NO_RETRY',stage,code,retryAllowed:false}));process.exitCode=1;});
}
