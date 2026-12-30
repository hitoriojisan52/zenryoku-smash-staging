'use strict';
// Fixed new generation after a proven expired, empty, invocation-free first
// attempt. No resource creation, DB initialization/cleanup, or old replay.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const p=require('./t01-provider-execution.cjs'),i=require('./t01-existing-inspect.cjs'),cont=require('./t01-provider-continuation.cjs'),d=require('./t01-provider-diagnose-once.cjs'),{instrumentRunner}=require('./t01-runner-observation.cjs');
const WORKFLOW='.github/workflows/t01-provider-new-generation.yml',INSPECT_MAIN='9f0ecf04eb30fa5c0765f4e07fcbde8015e8d0fe',INSPECT_RUN=52793067093,INSPECT_JOB=163411421952,INSPECT_PERMIT=8227562009,INSPECT_WID=474603260;
const gb='https://api.github.com/repos/'+p.REPO+'/',cb='https://api.cloudflare.com/client/v4/accounts/'+p.ACCOUNT,wu='/workers/workers/'+i.W,du='/d1/database/'+i.DB;
const command=m=>'Q29-T01-NEW-GENERATION-V1 main='+m+' inspection='+INSPECT_RUN+' worker='+i.W+' db='+i.DB;
const title=id=>'T01 new isolated generation '+id,fail=x=>{throw Error('T01_RESUME_'+x)};
const sha=x=>/^[a-f0-9]{40}$/.test(x??''),uuid=x=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x??''),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const jobPath=id=>'actions/runs/'+id+'/jobs?filter=latest&per_page=100',runsPath='actions/workflows/'+path.basename(WORKFLOW)+'/runs?event=issue_comment&per_page=100',workflowPath='actions/workflows/'+path.basename(WORKFLOW);
function authorize(e,event,now=Date.now()){
 const m=e.GITHUB_SHA,c=event?.comment,is=event?.issue;
 if(e.GITHUB_ACTIONS!=='true'||e.RUNNER_ENVIRONMENT!=='github-hosted'||e.GITHUB_REPOSITORY!==p.REPO||e.GITHUB_REPOSITORY_ID!==String(p.REPO_ID)||e.GITHUB_ACTOR_ID!==String(p.OWNER)||e.GITHUB_EVENT_NAME!=='issue_comment'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_RUN_ATTEMPT!=='1'||e.GITHUB_JOB!=='execute'||e.GITHUB_WORKFLOW_REF!==p.REPO+'/'+WORKFLOW+'@refs/heads/main'||e.GITHUB_WORKFLOW_SHA!==m||!sha(m)||!/^\d+$/.test(e.GITHUB_RUN_ID)||Number(e.GITHUB_RUN_ID)<=INSPECT_RUN||e.ZS_ISOLATED_ACCOUNT_ID!==p.ACCOUNT||e.CLOUDFLARE_ACCOUNT_ID!==p.ACCOUNT||e.CLOUDFLARE_API_TOKEN!==e.ZS_ISOLATED_PROVISION_TOKEN||![e.GH_TOKEN,e.ZS_ISOLATED_PROVISION_TOKEN,e.ZS_ISOLATED_ANALYTICS_TOKEN].every(x=>/^\S{20,500}$/.test(x??''))||e.ZS_ISOLATED_PROVISION_TOKEN===e.ZS_ISOLATED_ANALYTICS_TOKEN)fail('ENV');
 const at=Date.parse(c?.created_at);
 if(event?.action!=='created'||event.repository?.id!==p.REPO_ID||event.repository?.full_name!==p.REPO||event.sender?.id!==p.OWNER||is?.number!==p.ISSUE||is.state!=='open'||is.pull_request!=null||c?.user?.id!==p.OWNER||c.author_association!=='OWNER'||c.body!==command(m)||!Number.isSafeInteger(c.id)||c.id<=INSPECT_PERMIT||c.created_at!==c.updated_at||!Number.isFinite(at)||at>now||now-at>1800000)fail('PERMIT');
 return Object.freeze({mode:'actual',main:m,runId:e.GITHUB_RUN_ID,permit:String(c.id),created:c.created_at,gh:e.GH_TOKEN,cf:e.ZS_ISOLATED_PROVISION_TOKEN,ro:e.ZS_ISOLATED_ANALYTICS_TOKEN});
}
function verifyInspection(log){
 const m=log.split(/\r?\n/).map(x=>x.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z /,'')).filter(x=>x.startsWith('T01_INSPECT ')).map(x=>JSON.parse(x.slice(12)));
 const phases=['OLD_STOP_PROVEN','QUOTA_PASS','EXPIRED_PRIVATE_VERSION_PROVEN','QUOTA_PASS','OLD_INVOCATION_COUNT','QUOTA_PASS','PRISTINE_AGGREGATE','INSPECTION_COMPLETE'];
 if(!same(m.map(x=>x.phase),phases)||!same(m[0],{phase:'OLD_STOP_PROVEN'})||!same(m[2],{phase:'EXPIRED_PRIVATE_VERSION_PROVEN',worker:i.W,db:i.DB,version:i.V,deployment:i.DEP,bundle:i.BUNDLE})||!same(m[4],{phase:'OLD_INVOCATION_COUNT',count:0})||!same(m[6],{phase:'PRISTINE_AGGREGATE',marker:1,emptyTables:19,rowsRead:20,rowsWritten:0})||!same(m[7],{phase:'INSPECTION_COMPLETE',oldInvocations:0,newGenerationEligible:true,readOnly:true,retryAllowed:false}))fail('INSPECTION_EVIDENCE');
 for(const x of [m[1],m[3],m[5]])if(x.freePlan!==true||!Number.isSafeInteger(x.d1Read)||x.d1Read<0||x.d1Read+10000>=3500000||!Number.isSafeInteger(x.d1Write)||x.d1Write<0||x.d1Write>=70000||!Number.isSafeInteger(x.workerRequests)||x.workerRequests<0||x.workerRequests>=70000)fail('INSPECTION_QUOTA');
}
function verifyGate(c,{main,current,workflow,runs,comment,inspection,jobs},now){
 const runMatch=(r,id,m,w,wid)=>r?.id===Number(id)&&r.workflow_id===wid&&r.head_sha===m&&r.repository?.id===p.REPO_ID&&r.head_repository?.id===p.REPO_ID&&r.head_branch==='main'&&r.event==='issue_comment'&&r.run_attempt===1&&r.actor?.id===p.OWNER&&r.triggering_actor?.id===p.OWNER&&[w,w+'@main',w+'@refs/heads/main'].includes(r.path);
 if(main.object?.sha!==c.main||workflow.path!==WORKFLOW||workflow.state!=='active'||!runMatch(current,c.runId,c.main,WORKFLOW,workflow.id)||current.display_title!==title(c.permit)||current.status!=='in_progress'||current.conclusion!==null||!runMatch(inspection,INSPECT_RUN,INSPECT_MAIN,i.WORKFLOW,INSPECT_WID)||inspection.status!=='completed'||inspection.conclusion!=='success'||inspection.display_title!==i.title(INSPECT_PERMIT)||!Array.isArray(jobs.jobs)||jobs.total_count!==2||jobs.jobs.length!==2||jobs.jobs.some(j=>j.run_id!==INSPECT_RUN||j.status!=='completed'||j.conclusion!=='success')||jobs.jobs.find(j=>j.name==='execute')?.id!==INSPECT_JOB||!jobs.jobs.some(j=>j.name==='offline'))fail('RUN_PROOF');
 if(comment.id!==Number(c.permit)||comment.user?.id!==p.OWNER||comment.author_association!=='OWNER'||comment.issue_url!==gb+'issues/'+p.ISSUE||comment.body!==command(c.main)||comment.created_at!==c.created||comment.updated_at!==c.created||comment.minimized===true||now<Date.parse(c.created)||now-Date.parse(c.created)>1800000||!Array.isArray(runs.workflow_runs)||runs.total_count!==runs.workflow_runs.length||runs.total_count>100||new Set(runs.workflow_runs.map(x=>x.id)).size!==runs.workflow_runs.length||runs.workflow_runs.some(x=>x.event!=='issue_comment'||x.workflow_id!==workflow.id||!sha(x.head_sha))||runs.workflow_runs.filter(x=>x.display_title?.startsWith('T01 new isolated generation ')).length!==1||!runs.workflow_runs.some(x=>x.id===Number(c.runId)&&x.display_title===title(c.permit)))fail('SINGLE_USE');
}
function transport(c,artifact,runner,fetcher=fetch,clock=Date.now,post,versionSkew=false){
 const third=post!==undefined,firstPost=third?require('./t01-post403-proof.cjs'):null;
 const retainedAuth=third&&post===require('./t01-retained-auth-baseline.cjs');
 const thirdProfile=third&&post!==firstPost,guard=thirdProfile&&!versionSkew,prior=retainedAuth?post:thirdProfile?require('./t01-third-guard-proof.cjs'):third?firstPost:i;
 if(retainedAuth&&(!versionSkew||artifact?.revision!==prior.NEW_CANDIDATE||artifact?.fixtureRevision!==p.CANDIDATE||artifact.bundleDigest!==hash(artifact.source??'')||artifact.bundleDigest===i.BUNDLE))fail('RETAINED_ARTIFACT');
 if(versionSkew&&!thirdProfile)fail('TRANSPORT_PROFILE');
 if(third&&post!==prior)fail('TRANSPORT_PROFILE');
 const guardDigest='8d6c3a226c00a46b6bbaa6108e723b1a1b6d9398356cdcf4dd31c4a8dc5295e4';
 const obs=cont.observationRouter(c,fetcher,clock),ro=d.readTransport(c,fetcher,clock),gpaths=new Set(['git/ref/heads/main','actions/runs/'+c.runId,'actions/runs/'+INSPECT_RUN,workflowPath,runsPath,'issues/comments/'+c.permit,jobPath(INSPECT_RUN)]);
 const reads=new Set([cb+'/workers/workers?page=1&per_page=100',cb+'/d1/database?page=1&per_page=100',cb+wu,cb+du,cb+wu+'/versions/'+i.V+'?include=modules',cb+wu+'/versions?page=1&per_page=100',cb+'/workers/scripts/'+p.NAME+'/deployments',cb+'/workers/scripts/'+p.NAME+'/schedules',cb+'/workers/domains?service='+p.NAME,cb+'/workers/scripts/'+p.NAME+'/subdomain']);
 if(third){
  gpaths.add('actions/runs/'+prior.RUN);gpaths.add(jobPath(prior.RUN));
  gpaths.add('actions/workflows/t01-provider-post403.yml');gpaths.add('actions/workflows/t01-provider-post403.yml/runs?event=issue_comment&per_page=100');
  reads.add(cb+wu+'/versions/'+prior.V+'?include=modules');
  if(versionSkew){gpaths.add('actions/workflows/t01-provider-version-skew.yml');gpaths.add('actions/workflows/t01-provider-version-skew.yml/runs?event=issue_comment&per_page=100');gpaths.add('actions/runs/52800507124');gpaths.add(jobPath(52800507124));}
  if(guard){gpaths.add('actions/workflows/t01-provider-guard-diagnostic.yml');gpaths.add('actions/workflows/t01-provider-guard-diagnostic.yml/runs?event=issue_comment&per_page=100');}
  if(retainedAuth){gpaths.add('actions/workflows/t01-provider-retained-auth.yml');gpaths.add('actions/workflows/t01-provider-retained-auth.yml/runs?event=issue_comment&per_page=100');gpaths.add('pulls/1282');gpaths.add('actions/runs?event=pull_request&head_sha='+prior.NEW_CANDIDATE+'&per_page=100');}
 }
 let uploads=0,newVersion=null,readCalls=0,oldReads=0,guardReads=0,retainedFinalReads=0,retainedRaceReads=0;
 const planKey=x=>JSON.stringify(x.map(v=>({sql:v.sql,params:v.params.map(String)})));
 const fixed=[i.plan,[{sql:"SELECT type,name,tbl_name,sql FROM sqlite_master WHERE substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV' AND sql IS NOT NULL ORDER BY type,name",params:[]},{sql:"SELECT (SELECT COUNT(*) FROM members) members,(SELECT COUNT(*) FROM app_entry_tournaments) tournaments,(SELECT COUNT(*) FROM ledger_rows) ledger,(SELECT COUNT(*) FROM operation_audit) audit",params:[]},{sql:"SELECT fixture_id,revision FROM t01_isolated_fixture WHERE singleton=1",params:[]}],runner.snapshotPlan(p.fixtureId),[...runner.snapshotPlan(p.fixtureId),runner.racePartPlan(p.fixtureId)]].map(planKey);
 if(retainedAuth)fixed.push(planKey(prior.plan),planKey(prior.rowsPlan));
 const api=async(url,opt)=>{
  if(opt.redirect!=='manual')fail('TRANSPORT');
  if(url.startsWith(gb)){if(!gpaths.has(url.slice(gb.length))||opt.method!=='GET'||opt.body!==undefined||opt.headers?.authorization!=='Bearer '+c.gh)fail('GH_SCOPE');const r=await fetcher(url,opt);if(r?.ok===true&&r.headers?.get('link'))fail('GH_PAGINATION');return r;}
  if(url==='https://api.cloudflare.com/client/v4/graphql'){if(opt.headers?.authorization!=='Bearer '+c.ro)fail('GRAPH_SCOPE');return ro(url,opt);}
  if(opt.headers?.authorization!=='Bearer '+c.cf)fail('CF_SCOPE');
  if(third&&url===cb+'/workers/observability/telemetry/query'&&opt.method==='POST'&&opt.body===JSON.stringify(prior.window)){
   if(++oldReads!==1||clock()<prior.window.timeframe.to)fail('OLD_TELEMETRY_SCOPE');
   return fetcher(url,{...opt,headers:{...opt.headers,authorization:'Bearer '+c.ro}});
  }
  if(guard&&newVersion&&url===cb+'/workers/observability/telemetry/query'&&opt.method==='POST'){
   let q;try{q=JSON.parse(opt.body)}catch{fail('GUARD_LOG_SCOPE');}
   if(q?.parameters?.filters?.length===1){
    const a=q.timeframe?.from,b=q.timeframe?.to,expected=p.telemetryQuery(a,b);
    expected.parameters.filters=expected.parameters.filters.filter(x=>x.key!=='$metadata.type');
    if(++guardReads>4||b>clock()+1000||b<clock()-30000||b-a>900000||!same(q,expected))fail('GUARD_LOG_SCOPE');
    return fetcher(url,{...opt,headers:{...opt.headers,authorization:'Bearer '+c.ro}});
   }
  }
  if(obs.scope(url))return obs.read(url,opt);
  if(opt.method==='GET'&&opt.body===undefined&&(reads.has(url)||(newVersion&&url===cb+wu+'/versions/'+newVersion+'?include=modules')))return fetcher(url,opt);
  if(opt.method!=='POST'||typeof opt.body!=='string')fail('MUTATION_REFUSED');
  let b;try{b=JSON.parse(opt.body);}catch{fail('BODY');}
  if(url===cb+du+'/query'){
   if(++readCalls>(guard?3:100)||!Array.isArray(b.batch)||Object.keys(b).join()!=='batch'||b.batch.some(x=>!/^SELECT /.test(x.sql)||!Array.isArray(x.params)||x.params.some(v=>typeof v!=='string')||Object.keys(x).sort().join()!=='params,sql')||!(guard?planKey(b.batch)===fixed[[0,1,0][readCalls-1]]:fixed.includes(planKey(b.batch))))fail('SQL_SCOPE');
   if(retainedAuth){
    const key=planKey(b.batch);
    if(!newVersion){if(uploads!==0||!((readCalls===1&&key===planKey(prior.plan))||(readCalls===2&&key===fixed[1])))fail('RETAINED_READ_ORDER');}
    else {if(retainedFinalReads!==0||readCalls<=2)fail('RETAINED_READ_ORDER');
     if(key===planKey(prior.rowsPlan)){if(retainedRaceReads!==1||++retainedFinalReads!==1)fail('RETAINED_FINAL_READ');}
     else if(key===fixed[3]){if(++retainedRaceReads!==1)fail('RETAINED_RACE_READ');}
     else if(key!==fixed[2]||retainedRaceReads!==0)fail('RETAINED_SNAPSHOT_READ');
    }
   }
   return fetcher(url,opt);
  }
  if(url!==cb+wu+'/versions?deploy=true'||uploads++!==0||retainedAuth&&readCalls!==2)fail('MUTATION_REFUSED');
  const exp=b.bindings?.find(x=>x.name==='T01_EXPIRES')?.text;
  if(b.main_module!=='worker.mjs'||b.compatibility_date!=='2026-11-24'||!Array.isArray(b.modules)||b.modules.length!==1||b.modules[0]?.name!=='worker.mjs'||b.modules[0]?.content_type!=='application/javascript+module'||hash(Buffer.from(b.modules[0]?.content_base64??'','base64'))!==(retainedAuth?artifact.bundleDigest:guard?guardDigest:i.BUNDLE)||(!retainedAuth&&artifact.bundleDigest!==i.BUNDLE)||!/^\d{13}$/.test(exp??'')||Number(exp)<clock()+800000||Number(exp)>clock()+900000||!Array.isArray(b.bindings)||b.bindings.length!==7||Object.keys(b).sort().join()!=='annotations,bindings,compatibility_date,main_module,modules')fail('UPLOAD_SCOPE');
  const keyNames=['T01_GATE','T01_AUTH','T01_AUDIT'],secrets=Object.fromEntries(keyNames.map(k=>[k,b.bindings.find(x=>x.name===k)?.text]));
  if(Object.values(secrets).some(x=>! /^[a-f0-9]{64}$/.test(x??''))||new Set(Object.values(secrets)).size!==3||!same(b.bindings,p.bindings(i.DB,secrets,Number(exp))))fail('UPLOAD_BINDINGS');
  if(!same(b.annotations,{'workers/tag':'zs-t01-capacity-isolated-v1','workers/message':guard?'T01 diagnostic-only guard classification':'T01 fictional capacity validation '+(retainedAuth?prior.NEW_CANDIDATE:p.CANDIDATE)}))fail('UPLOAD_TAG');
  const r=await fetcher(url,opt);
  if(r?.ok===true&&r.redirected===false){const j=await r.clone().json();if(j.success===true&&uuid(j.result?.id)&&j.result.id!==i.V&&j.result.id!==prior.V&&(!retainedAuth||!prior.history.some(h=>h.version===j.result.id)))newVersion=j.result.id;}
  return r;
 };
 return api;
}
async function execute({c,artifact,root,runtime,fetcher=fetch,clock=Date.now,proveCurrent,quota,workerQuota,proxyFactory,runner,emit=()=>{},loadLog}){
 if(artifact?.bundleDigest!==i.BUNDLE||hash(artifact?.source??'')!==i.BUNDLE)fail('BUNDLE');
 const api=transport(c,artifact,runner,fetcher,clock);
 let logged=false;
 const gate=async({gh})=>{
  const proof={main:await gh('git/ref/heads/main'),current:await gh('actions/runs/'+c.runId),workflow:await gh(workflowPath),runs:await gh(runsPath),comment:await gh('issues/comments/'+c.permit),inspection:await gh('actions/runs/'+INSPECT_RUN),jobs:await gh(jobPath(INSPECT_RUN))};
  verifyGate(c,proof,clock());
  if(!logged){verifyInspection(await loadLog(c,fetcher,INSPECT_JOB));emit({phase:'INSPECTION_PROVEN',run:INSPECT_RUN,previousGeneration:false});logged=true;}
 };
 const wrap=h=>opts=>h({...opts,account:p.ACCOUNT,token:c.ro,fetcher:api});
 return p.runProvider({c,artifact,root,runtime,fetcher:api,clock,proveCurrent,quota:wrap(quota),workerQuota:wrap(workerQuota),proxyFactory,runner:instrumentRunner(runner,emit),emit,recoveryPermit:gate,resumeExisting:{workerId:i.W,databaseId:i.DB,version:i.V,deployment:i.DEP,bundleDigest:i.BUNDLE}});
}
module.exports={authorize,verifyInspection,verifyGate,transport,execute,command,title,WORKFLOW,INSPECT_RUN,INSPECT_JOB};
if(require.main===module){
 let stage='OWNER_ENV';
 (async()=>{
  const [root,runtime,artifactPath]=process.argv.slice(2).map(s=>path.resolve(s)),e=process.env,c=authorize(e,JSON.parse(fs.readFileSync(e.GITHUB_EVENT_PATH,'utf8'))),current=(dir,rev)=>cp.execFileSync('git',['-C',dir,'rev-parse','HEAD'],{encoding:'utf8',timeout:15000,maxBuffer:4096}).trim()===rev;
  if(!current(root,p.CANDIDATE)||!current(process.cwd(),c.main))fail('CHECKOUT');
  const raw=fs.readFileSync(artifactPath,'utf8');if(hash(raw)!==e.T01_ARTIFACT_DIGEST)fail('ARTIFACT_DIGEST');
  const loadLog=async(c,f,id)=>{const r=await require('./app-native-production-normal-execution.cjs').readPublicPushStageLog({fetcher:f,token:c.gh,jobId:id});if(r.requestedJobId!==id)fail('LOG_JOB');return r.content;};
  await execute({c,artifact:JSON.parse(raw),root,runtime,proveCurrent:async rev=>current(process.cwd(),rev),quota:require(path.join(root,'scripts/d1-quota-preflight.cjs')).checkQuota,workerQuota:require(path.join(root,'scripts/shared-worker-analytics.cjs')).checkWorkerAnalytics,proxyFactory:require(require.resolve('wrangler',{paths:[runtime]})).getPlatformProxy,runner:require(path.join(root,'scripts/t01-isolated-runner.cjs')),loadLog,emit:x=>{stage=x.phase==='DIAGNOSTIC_STEP'?x.name:x.phase;console.log('T01_RESUME '+JSON.stringify(x));}});
 })().catch(e=>{console.error('T01_RESUME '+JSON.stringify({phase:'STOP_NO_RETRY',stage,code:/^(?:T01_RESUME_|T01_PROVIDER_|T01_ISOLATED_|T01_CONTINUATION_|T01_DIAG_|T01_INSPECT_|ZS_APP_STAGE_QUOTA_PREFLIGHT_)[A-Z_]+$/.test(e?.message??'')?e.message:'T01_RESUME_UNKNOWN',retryAllowed:false}));process.exitCode=1;});
}
