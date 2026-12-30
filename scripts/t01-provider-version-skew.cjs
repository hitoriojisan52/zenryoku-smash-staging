'use strict';
// Post-403 new isolated test generation. The fixed original Worker bundle and
// Cloudflare guards remain unchanged; only local transport is corrected.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const p=require('./t01-provider-execution.cjs'),i=require('./t01-third-guard-proof.cjs'),prev=require('./t01-provider-new-generation.cjs'),post=require('./t01-provider-post403.cjs'),canary=require('./t01-version-canary.cjs'),guardPrevious=require('./t01-provider-guard-diagnostic.cjs'),{instrumentRunner}=require('./t01-runner-observation.cjs'),relay=require('./t01-private-local-relay.cjs');
const WORKFLOW='.github/workflows/t01-provider-version-skew.yml',INSPECT_MAIN=i.MAIN,INSPECT_RUN=i.RUN,INSPECT_JOB=i.JOB,INSPECT_PERMIT=i.PERMIT,INSPECT_WID=474626627,GUARD_RUN=52800507124,GUARD_JOB=163436817530,GUARD_MAIN='732b4b8a116d7ce7b33a9d6d0be12db4f567fe55',GUARD_PERMIT=8228692483,GUARD_WID=474649314;
const gb='https://api.github.com/repos/'+p.REPO+'/',command=m=>'Q29-T01-VERSION-CANARY-V1 main='+m+' stopped-run='+INSPECT_RUN+' worker='+i.W+' db='+i.DB;
const title=id=>'T01 version canary then measurement '+id,fail=x=>{throw Error('T01_SKEW_'+x)};
const sha=x=>/^[a-f0-9]{40}$/.test(x??''),hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const jobPath=id=>'actions/runs/'+id+'/jobs?filter=latest&per_page=100',runsPath='actions/workflows/'+path.basename(WORKFLOW)+'/runs?event=issue_comment&per_page=100',workflowPath='actions/workflows/'+path.basename(WORKFLOW);
function authorize(e,event,now=Date.now()){
 const m=e.GITHUB_SHA,c=event?.comment,is=event?.issue;
 if(e.GITHUB_ACTIONS!=='true'||e.RUNNER_ENVIRONMENT!=='github-hosted'||e.GITHUB_REPOSITORY!==p.REPO||e.GITHUB_REPOSITORY_ID!==String(p.REPO_ID)||e.GITHUB_ACTOR_ID!==String(p.OWNER)||e.GITHUB_EVENT_NAME!=='issue_comment'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_RUN_ATTEMPT!=='1'||e.GITHUB_JOB!=='execute'||e.GITHUB_WORKFLOW_REF!==p.REPO+'/'+WORKFLOW+'@refs/heads/main'||e.GITHUB_WORKFLOW_SHA!==m||!sha(m)||!/^\d+$/.test(e.GITHUB_RUN_ID)||Number(e.GITHUB_RUN_ID)<=INSPECT_RUN||e.ZS_ISOLATED_ACCOUNT_ID!==p.ACCOUNT||e.CLOUDFLARE_ACCOUNT_ID!==p.ACCOUNT||e.CLOUDFLARE_API_TOKEN!==e.ZS_ISOLATED_PROVISION_TOKEN||![e.GH_TOKEN,e.ZS_ISOLATED_PROVISION_TOKEN,e.ZS_ISOLATED_ANALYTICS_TOKEN].every(x=>/^\S{20,500}$/.test(x??''))||e.ZS_ISOLATED_PROVISION_TOKEN===e.ZS_ISOLATED_ANALYTICS_TOKEN)fail('ENV');
 const at=Date.parse(c?.created_at);
 if(now<i.window.timeframe.to)fail('GATE_WINDOW');
 if(Number(e.GITHUB_RUN_ID)<=GUARD_RUN)fail('RUN_ORDER');
 if(event?.action!=='created'||event.repository?.id!==p.REPO_ID||event.repository?.full_name!==p.REPO||event.sender?.id!==p.OWNER||is?.number!==p.ISSUE||is.state!=='open'||is.pull_request!=null||c?.user?.id!==p.OWNER||c.author_association!=='OWNER'||c.body!==command(m)||!Number.isSafeInteger(c.id)||c.id<=GUARD_PERMIT||c.created_at!==c.updated_at||!Number.isFinite(at)||at>now||now-at>1800000)fail('PERMIT');
 return Object.freeze({mode:'actual',main:m,runId:e.GITHUB_RUN_ID,permit:String(c.id),created:c.created_at,gh:e.GH_TOKEN,cf:e.ZS_ISOLATED_PROVISION_TOKEN,ro:e.ZS_ISOLATED_ANALYTICS_TOKEN});
}
function verifyGate(c,{main,current,workflow,runs,comment,inspection,jobs,guardRun,guardJobs},now){
 const runMatch=(r,id,m,w,wid)=>r?.id===Number(id)&&r.workflow_id===wid&&r.head_sha===m&&r.repository?.id===p.REPO_ID&&r.head_repository?.id===p.REPO_ID&&r.head_branch==='main'&&r.event==='issue_comment'&&r.run_attempt===1&&r.actor?.id===p.OWNER&&r.triggering_actor?.id===p.OWNER&&[w,w+'@main',w+'@refs/heads/main'].includes(r.path);
 if(main.object?.sha!==c.main||workflow.path!==WORKFLOW||workflow.state!=='active'||!runMatch(current,c.runId,c.main,WORKFLOW,workflow.id)||current.display_title!==title(c.permit)||current.status!=='in_progress'||current.conclusion!==null||!runMatch(inspection,INSPECT_RUN,INSPECT_MAIN,post.WORKFLOW,INSPECT_WID)||inspection.status!=='completed'||inspection.conclusion!=='failure'||inspection.display_title!==post.title(INSPECT_PERMIT)||!Array.isArray(jobs.jobs)||jobs.total_count!==2||jobs.jobs.length!==2||jobs.jobs.some(j=>j.run_id!==INSPECT_RUN||j.status!=='completed')||jobs.jobs.find(j=>j.name==='execute')?.id!==INSPECT_JOB||!jobs.jobs.some(j=>j.name==='execute'&&j.conclusion==='failure')||!jobs.jobs.some(j=>j.name==='offline'&&j.conclusion==='success'))fail('RUN_PROOF');
 if(!runMatch(guardRun,GUARD_RUN,GUARD_MAIN,guardPrevious.WORKFLOW,GUARD_WID)||guardRun.status!=='completed'||guardRun.conclusion!=='failure'||guardRun.display_title!==guardPrevious.title(GUARD_PERMIT)||!Array.isArray(guardJobs.jobs)||guardJobs.total_count!==2||guardJobs.jobs.length!==2||guardJobs.jobs.some(j=>j.run_id!==GUARD_RUN||j.status!=='completed')||guardJobs.jobs.find(j=>j.name==='execute'&&j.conclusion==='failure')?.id!==GUARD_JOB||!guardJobs.jobs.some(j=>j.name==='offline'&&j.conclusion==='success'))fail('GUARD_STOP_RUN');
 if(comment.id!==Number(c.permit)||comment.user?.id!==p.OWNER||comment.author_association!=='OWNER'||comment.issue_url!==gb+'issues/'+p.ISSUE||comment.body!==command(c.main)||comment.created_at!==c.created||comment.updated_at!==c.created||comment.minimized===true||now<Date.parse(c.created)||now-Date.parse(c.created)>1800000||!Array.isArray(runs.workflow_runs)||runs.total_count!==runs.workflow_runs.length||runs.total_count>100||new Set(runs.workflow_runs.map(x=>x.id)).size!==runs.workflow_runs.length||runs.workflow_runs.some(x=>x.event!=='issue_comment'||x.workflow_id!==workflow.id||!sha(x.head_sha))||runs.workflow_runs.filter(x=>x.display_title?.startsWith('T01 version canary then measurement ')).length!==1||!runs.workflow_runs.some(x=>x.id===Number(c.runId)&&x.display_title===title(c.permit)))fail('SINGLE_USE');
}
function verifyGuardStop(log){
 const m=log.split(/\r?\n/).map(x=>x.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z /,'')).filter(x=>x.startsWith('T01_GUARD_DIAG ')).map(x=>JSON.parse(x.slice(15)));
 const old=m.filter(x=>x.phase==='OLD_VERSION_REPROVEN'),stop=m.filter(x=>x.phase==='STOP_NO_RETRY');
 if(old.length!==1||old[0].version!==i.V||old[0].deployment!==i.DEP||old[0].workerId!==i.W||old[0].databaseId!==i.DB||old[0].bundleDigest!==i.BUNDLE||stop.length!==1||stop[0].code!=='T01_GUARD_DIAG_INVOCATION_NOT_PROVEN'||stop[0].retryAllowed!==false||m.at(-1)!==stop[0]||m.some(x=>['VERSION_UPLOAD','VERSION_ACK','GUARD_DIAGNOSTIC_ONLY','GUARD_PROBE_INTENT','EXISTING_PRISTINE','CREATE_WORKER','CREATE_D1','INITIALIZE','SINGLE_RUN'].includes(x.phase)))fail('GUARD_STOP_LOG');
}
async function execute({c,artifact,root,runtime,fetcher=fetch,clock=Date.now,proveCurrent,quota,workerQuota,proxyFactory,runner,emit=()=>{},loadLog,wait}){
 if(artifact?.bundleDigest!==i.BUNDLE||hash(artifact?.source??'')!==i.BUNDLE)fail('BUNDLE');
 if(clock()<i.window.timeframe.to)fail('GATE_WINDOW');
 const api=prev.transport(c,artifact,runner,fetcher,clock,i,true);
 let logged=false;
 const gate=async({gh})=>{
  const proof={main:await gh('git/ref/heads/main'),current:await gh('actions/runs/'+c.runId),workflow:await gh(workflowPath),runs:await gh(runsPath),comment:await gh('issues/comments/'+c.permit),inspection:await gh('actions/runs/'+INSPECT_RUN),jobs:await gh(jobPath(INSPECT_RUN)),guardRun:await gh('actions/runs/'+GUARD_RUN),guardJobs:await gh(jobPath(GUARD_RUN))};
  verifyGate(c,proof,clock());
  if(!logged){i.verifyStoppedLog(await loadLog(c,fetcher,INSPECT_JOB));verifyGuardStop(await loadLog(c,fetcher,GUARD_JOB));emit({phase:'THIRD_STOP_PROVEN',run:INSPECT_RUN,previousRequestResend:false});logged=true;}
 };
 const wrap=h=>opts=>h({...opts,account:p.ACCOUNT,token:c.ro,fetcher:api});
 return p.runProvider({c,artifact,root,runtime,fetcher:api,clock,wait,proveCurrent,quota:wrap(quota),workerQuota:wrap(workerQuota),proxyFactory,runner:instrumentRunner(runner,emit),emit,recoveryPermit:gate,versionCanary:{open:canary.open},resumeExisting:{workerId:i.W,databaseId:i.DB,version:i.V,deployment:i.DEP,bundleDigest:i.BUNDLE}});
}
module.exports={authorize,verifyGate,verifyGuardStop,execute,command,title,WORKFLOW,GUARD_RUN,GUARD_JOB};
if(require.main===module){
 let stage='OWNER_ENV';
 (async()=>{
  const [root,runtime,artifactPath]=process.argv.slice(2).map(s=>path.resolve(s)),e=process.env,c=authorize(e,JSON.parse(fs.readFileSync(e.GITHUB_EVENT_PATH,'utf8'))),current=(dir,rev)=>cp.execFileSync('git',['-C',dir,'rev-parse','HEAD'],{encoding:'utf8',timeout:15000,maxBuffer:4096}).trim()===rev;
  if(!current(root,p.CANDIDATE)||!current(process.cwd(),c.main))fail('CHECKOUT');
  const raw=fs.readFileSync(artifactPath,'utf8');if(hash(raw)!==e.T01_ARTIFACT_DIGEST)fail('ARTIFACT_DIGEST');
  const loadLog=async(c,f,id)=>{const r=await require('./app-native-production-normal-execution.cjs').readPublicPushStageLog({fetcher:f,token:c.gh,jobId:id});if(r.requestedJobId!==id)fail('LOG_JOB');return r.content;};
  await execute({c,artifact:JSON.parse(raw),root,runtime,proveCurrent:async rev=>current(process.cwd(),rev),quota:require(path.join(root,'scripts/d1-quota-preflight.cjs')).checkQuota,workerQuota:require(path.join(root,'scripts/shared-worker-analytics.cjs')).checkWorkerAnalytics,proxyFactory:opts=>relay.makeProxy(opts,{wrangler:require(require.resolve('wrangler',{paths:[runtime]})),miniflare:require(require.resolve('miniflare',{paths:[runtime]})),token:c.cf,versionPin:opts.versionPin}),runner:require(path.join(root,'scripts/t01-isolated-runner.cjs')),loadLog,emit:x=>{stage=x.phase==='DIAGNOSTIC_STEP'?x.name:x.phase;console.log('T01_SKEW '+JSON.stringify(x));}});
 })().catch(e=>{console.error('T01_SKEW '+JSON.stringify({phase:'STOP_NO_RETRY',stage,code:/^(?:T01_SKEW_|T01_RELAY_|T01_RESUME_|T01_PROVIDER_|T01_ISOLATED_|T01_CONTINUATION_|T01_DIAG_|T01_INSPECT_|ZS_APP_STAGE_QUOTA_PREFLIGHT_)[A-Z_]+$/.test(e?.message??'')?e.message:'T01_RESUME_UNKNOWN',retryAllowed:false}));process.exitCode=1;});
}
