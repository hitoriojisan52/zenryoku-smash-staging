'use strict';
// T01 isolated first-use recovery. This is a new scoped authorization, not
// re-execution of the old failed run or the read-only diagnosis.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const p=require('./t01-provider-execution.cjs'),d=require('./t01-provider-diagnose-once.cjs');
const OLD_MAIN='a94617c39bcf8119a43ae9c93cbe6441f87d485a',OLD_RUN=52769333064,OLD_JOB=163330107763,OLD_PERMIT=8223742703;
const DIAG_MAIN='5092fed074dcdabcea90b5c38568bd314e5e2c74',DIAG_RUN=52774402434,DIAG_JOB=163347395580,DIAG_PERMIT=8224711155;
const NEGATIVE_MAIN='5d067c69522e0b3da66b144e1b0e3d128ee73ecc',NEGATIVE_RUN=52781236732,NEGATIVE_JOB=163370412490,NEGATIVE_PERMIT=8225763646,NEGATIVE_AT='2026-12-30T15:30:32Z';
const WORKFLOW_ID=474371255,DIAG_WORKFLOW_ID=474458705,OWNER_LOGIN='hitoriojisan52';
const fail=x=>{throw Error('T01_RECOVERY_'+x)},sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x),num=x=>typeof x==='string'&&/^[1-9][0-9]{0,14}$/.test(x),token=x=>typeof x==='string'&&/^\S{20,500}$/.test(x);
const title=id=>'T01 isolated recovery '+id;
const credentialTitle=id=>'T01 analytics credential check '+id;
const credentialCommand=main=>'Q29-T01-CREDENTIAL-CHECK-V1 main='+main+' target='+p.NAME;
const command=main=>'Q29-T01-ISOLATED-RECOVERY-V1 main='+main+' candidate='+p.CANDIDATE+' previous-run='+OLD_RUN+' diagnosis-run='+DIAG_RUN+' target='+p.NAME+' free-invocation-logs=confirmed';
const runs=(workflow,event)=>'actions/workflows/'+workflow.split('/').at(-1)+'/runs?event='+event+'&per_page=100';
const comments=c=>'issues/'+p.ISSUE+'/comments?since='+encodeURIComponent(new Date(Date.parse(c.created)-1800000).toISOString())+'&per_page=100&page=1';
function authorize(e,event,now=Date.now(),mode='recovery'){
 if(!['recovery','credential-check'].includes(mode))fail('OWNER_SCOPE');
 const probe=mode==='credential-check';
 const rev=e.GITHUB_SHA,c=event?.comment,i=event?.issue,at=Date.parse(c?.created_at);
 if(e.GITHUB_ACTIONS!=='true'||e.RUNNER_ENVIRONMENT!=='github-hosted'||e.GITHUB_REPOSITORY!==p.REPO||e.GITHUB_REPOSITORY_ID!==String(p.REPO_ID)||e.GITHUB_ACTOR!==OWNER_LOGIN||e.GITHUB_ACTOR_ID!==String(p.OWNER)||e.GITHUB_EVENT_NAME!=='issue_comment'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_RUN_ATTEMPT!=='1'||e.GITHUB_JOB!==(probe?'credential_check':'execute')||e.GITHUB_WORKFLOW_REF!==p.REPO+'/'+p.WORKFLOW+'@refs/heads/main'||e.GITHUB_WORKFLOW_SHA!==rev||!sha(rev)||[OLD_MAIN,DIAG_MAIN,d.MANUAL_SHA,NEGATIVE_MAIN].includes(rev)||!num(e.GITHUB_RUN_ID)||[OLD_RUN,DIAG_RUN,NEGATIVE_RUN].includes(Number(e.GITHUB_RUN_ID))||e.ZS_ISOLATED_ACCOUNT_ID!==p.ACCOUNT||!token(e.ZS_ISOLATED_PROVISION_TOKEN)||!token(e.GH_TOKEN)||!probe&&(e.CLOUDFLARE_ACCOUNT_ID!==p.ACCOUNT||e.CLOUDFLARE_API_TOKEN!==e.ZS_ISOLATED_PROVISION_TOKEN))fail('OWNER_SCOPE');
 if(event?.action!=='created'||event.sender?.id!==p.OWNER||event.sender?.login!==OWNER_LOGIN||event.repository?.id!==p.REPO_ID||event.repository?.full_name!==p.REPO||i?.number!==p.ISSUE||i.state!=='open'||i.pull_request!=null||!num(String(c?.id))||[OLD_PERMIT,DIAG_PERMIT,d.MANUAL_PERMIT,NEGATIVE_PERMIT].includes(c.id)||c.user?.id!==p.OWNER||c.user?.login!==OWNER_LOGIN||c.author_association!=='OWNER'||c.body!==(probe?credentialCommand(rev):command(rev))||!Number.isFinite(at)||!Number.isFinite(now)||at>now||now-at>30*60000||c.created_at!==c.updated_at)fail('EVENT');
 return Object.freeze({main:rev,permit:String(c.id),created:c.created_at,runId:e.GITHUB_RUN_ID,cf:e.ZS_ISOLATED_PROVISION_TOKEN,gh:e.GH_TOKEN});
}
// No transfer of a secret from a different Environment. Use an existing
// separate read-only secret if genuinely present in this selected Environment
// (or already available repo-level stage analytics, strict account match).
function selectAnalytics(env,c){
 if(token(env.ZS_ISOLATED_ANALYTICS_TOKEN)&&env.ZS_ISOLATED_ANALYTICS_TOKEN!==c.cf)return {value:env.ZS_ISOLATED_ANALYTICS_TOKEN,source:'ISOLATED_ANALYTICS'};
 if(env.ZS_APP_STAGE_ACCOUNT_ID===p.ACCOUNT&&token(env.ZS_APP_STAGE_ANALYTICS_TOKEN)&&env.ZS_APP_STAGE_ANALYTICS_TOKEN!==c.cf)return {value:env.ZS_APP_STAGE_ANALYTICS_TOKEN,source:'EXISTING_ACCOUNT_ANALYTICS'};
 fail('ANALYTICS_CREDENTIAL_UNAVAILABLE');
}
const pathMatches=(actual,expected)=>[expected,expected+'@main',expected+'@refs/heads/main'].includes(actual);
const matches=(r,w,main,id,event,workflowId)=>r?.id===Number(id)&&r.workflow_id===workflowId&&pathMatches(r.path,w)&&r.head_sha===main&&r.head_branch==='main'&&r.event===event&&r.run_attempt===1&&r.repository?.id===p.REPO_ID&&r.repository?.full_name===p.REPO&&r.actor?.id===p.OWNER&&r.triggering_actor?.id===p.OWNER;
const priorFailed=(r,title)=>r.status==='completed'&&r.conclusion==='failure'&&r.display_title===title;
const inv=b=>Array.isArray(b?.workflow_runs)&&Number.isSafeInteger(b.total_count)&&b.total_count===b.workflow_runs.length&&b.total_count<=100&&b.workflow_runs.every(x=>num(String(x?.id)))&&new Set(b.workflow_runs.map(x=>x.id)).size===b.workflow_runs.length;
// Only the proven metadata-only negative probe may precede one new check.
function verifyNegativeRun(r){
 if(!matches(r,p.WORKFLOW,NEGATIVE_MAIN,NEGATIVE_RUN,'issue_comment',WORKFLOW_ID)||r.head_repository?.id!==p.REPO_ID||r.display_title!==credentialTitle(NEGATIVE_PERMIT)||r.status!=='completed'||r.conclusion!=='success'||r.updated_at!==NEGATIVE_AT)fail('NEGATIVE_PROBE_NOT_PROVEN');
 return r;
}
function splitProbes(inventory){
 const probes=inventory.workflow_runs.filter(x=>String(x?.display_title??'').startsWith('T01 analytics credential check '));
 if(probes.length!==2)fail('CREDENTIAL_CHECK_NOT_PROVEN');
 const negative=verifyNegativeRun(probes.find(x=>x.id===NEGATIVE_RUN)),probe=probes.find(x=>x.id!==NEGATIVE_RUN);
 if(probe.id<=negative.id||probe.head_sha===NEGATIVE_MAIN)fail('CREDENTIAL_CHECK_NOT_PROVEN');
 return {negative,probe};
}
function verifyNegativeLog(log){
 if(typeof log!=='string'||!log)fail('NEGATIVE_PROBE_NOT_PROVEN');
 const marks=lines(log).filter(x=>x.startsWith('T01_RECOVERY '));
 let value;try{if(marks.length!==1)fail('NEGATIVE_PROBE_NOT_PROVEN');value=JSON.parse(marks[0].slice('T01_RECOVERY '.length));}catch{fail('NEGATIVE_PROBE_NOT_PROVEN');}
 if(value.phase!=='CREDENTIAL_METADATA_ONLY'||value.available!==false||value.providerCalls!==0||value.createAllowed!==false||Object.keys(value).length!==4)fail('NEGATIVE_PROBE_NOT_PROVEN');
}
async function verifyNegativeEvidence(c,fetcher,negative,jobs,reader){
 const id=verifyProbeJob(negative,jobs);
 if(id!==NEGATIVE_JOB)fail('NEGATIVE_PROBE_NOT_PROVEN');
 verifyNegativeLog(await reader(c,fetcher,id));
}
function verifyIdentity(c,{current,old,diag,manual,auto,comment,history},now){
 if(!matches(old,p.WORKFLOW,OLD_MAIN,OLD_RUN,'workflow_dispatch',WORKFLOW_ID)||!priorFailed(old,'T01 isolated one-time '+OLD_PERMIT)||!matches(diag,d.WORKFLOW,DIAG_MAIN,DIAG_RUN,'issue_comment',DIAG_WORKFLOW_ID)||!priorFailed(diag,d.title(DIAG_PERMIT)))fail('PRIOR_RUNS');
 if(!inv(manual)||manual.total_count!==1||manual.workflow_runs[0].id!==OLD_RUN)fail('MANUAL_ATTEMPTS');
 if(!matches(current,p.WORKFLOW,c.main,c.runId,'issue_comment',WORKFLOW_ID)||current.head_repository?.id!==p.REPO_ID||current.status!=='in_progress'||current.conclusion!==null||current.display_title!==title(c.permit))fail('CURRENT_RUN');
 if(!inv(auto)||auto.workflow_runs.some(x=>x.event!=='issue_comment'||x.workflow_id!==WORKFLOW_ID||!sha(x.head_sha)))fail('RUN_INVENTORY');
 const eligible=auto.workflow_runs.filter(x=>String(x?.display_title??'').startsWith('T01 isolated recovery '));
 if(eligible.length!==1||eligible[0].id!==current.id||eligible[0].display_title!==title(c.permit))fail('RUN_REPEAT');
 const {negative,probe}=splitProbes(auto),probePermit=probe?.display_title?.slice('T01 analytics credential check '.length);
 const probeAt=Date.parse(probe?.updated_at),currentAt=Date.parse(current.created_at);
 if(!num(probePermit)||Number(probePermit)<=NEGATIVE_PERMIT||Number(probePermit)>=Number(c.permit)||Date.parse(negative.updated_at)>probeAt||!matches(probe,p.WORKFLOW,c.main,probe?.id,'issue_comment',WORKFLOW_ID)||probe.head_repository?.id!==p.REPO_ID||probe.id>=current.id||probe.status!=='completed'||probe.conclusion!=='success'||!Number.isFinite(probeAt)||!Number.isFinite(currentAt)||probeAt>currentAt||probeAt>Date.parse(c.created)||currentAt-probeAt>30*60000)fail('CREDENTIAL_CHECK_NOT_PROVEN');
 const at=Date.parse(c.created);
 const match=x=>x?.id===Number(c.permit)&&x.user?.id===p.OWNER&&x.user?.login===OWNER_LOGIN&&x.author_association==='OWNER'&&x.issue_url==='https://api.github.com/repos/'+p.REPO+'/issues/'+p.ISSUE&&x.body===command(c.main)&&x.created_at===c.created&&x.updated_at===c.created&&x.minimized!==true;
 if(!match(comment)||!Number.isFinite(at)||!Number.isFinite(now)||at>now||now-at>30*60000)fail('PERMIT');
 if(!Array.isArray(history)||history.length>100||history.some(x=>!num(String(x?.id)))||new Set(history.map(x=>x.id)).size!==history.length||!match(history.find(x=>x.id===Number(c.permit)))||history.some(x=>x.id!==Number(c.permit)&&x.user?.id===p.OWNER&&x.body===command(c.main)))fail('COMMENT_REPEAT_OR_UNKNOWN');
 return probe;
}
async function credentialCheck({e,event,fetcher=fetch,clock=Date.now,readCredentialLog=readProbeLog}){
 const c=authorize(e,event,clock(),'credential-check'),base='https://api.github.com/repos/'+p.REPO+'/';
 const get=async endpoint=>{
  const res=await fetcher(base+endpoint,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+c.gh,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});
  if(res?.ok!==true||res.redirected!==false||res.headers?.get('link'))fail('CREDENTIAL_CHECK_PROOF');
  return res.json();
 };
 const main=await get('git/ref/heads/main'),current=await get('actions/runs/'+c.runId),prior=await get(runs(p.WORKFLOW,'issue_comment')),comment=await get('issues/comments/'+c.permit);
 if(!inv(prior)||!prior.workflow_runs.every(x=>x.event==='issue_comment'&&x.workflow_id===WORKFLOW_ID&&sha(x.head_sha))||prior.workflow_runs.some(x=>String(x?.display_title??'').startsWith('T01 isolated recovery ')))fail('CREDENTIAL_CHECK_PROOF');
 const {negative,probe}=splitProbes(prior);
 if(main?.object?.sha!==c.main||!matches(current,p.WORKFLOW,c.main,c.runId,'issue_comment',WORKFLOW_ID)||current.head_repository?.id!==p.REPO_ID||current.status!=='in_progress'||current.conclusion!==null||current.display_title!==credentialTitle(c.permit)||!matches(probe,p.WORKFLOW,c.main,c.runId,'issue_comment',WORKFLOW_ID)||probe.head_repository?.id!==p.REPO_ID||probe.display_title!==credentialTitle(c.permit)||Number(c.permit)<=NEGATIVE_PERMIT||Date.parse(negative.updated_at)>Date.parse(c.created)||comment?.id!==Number(c.permit)||comment.user?.id!==p.OWNER||comment.user?.login!==OWNER_LOGIN||comment.author_association!=='OWNER'||comment.issue_url!==base+'issues/'+p.ISSUE||comment.body!==credentialCommand(c.main)||comment.created_at!==c.created||comment.updated_at!==c.created||comment.minimized===true)fail('CREDENTIAL_CHECK_PROOF');
 await verifyNegativeEvidence(c,fetcher,negative,await get('actions/runs/'+NEGATIVE_RUN+'/jobs?filter=latest&per_page=100'),readCredentialLog);
 authorize(e,event,clock(),'credential-check');
 try{return {phase:'CREDENTIAL_METADATA_ONLY',available:true,source:selectAnalytics(e,c).source,providerCalls:0,createAllowed:false};}
 catch(err){if(err?.message!=='T01_RECOVERY_ANALYTICS_CREDENTIAL_UNAVAILABLE')throw err;return {phase:'CREDENTIAL_METADATA_ONLY',available:false,providerCalls:0,createAllowed:false};}
}
const lines=s=>s.split(/\r?\n/).map(x=>x.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z /,'').replace(/\x1b\[[0-9;]*m/g,''));
function verifyPriorLogs(oldLog,diagLog){
 if(typeof oldLog!=='string'||typeof diagLog!=='string'||!oldLog||!diagLog)fail('PRIOR_LOGS');
 const a=lines(oldLog),b=lines(diagLog);
 if(a.filter(x=>x==='T01_PROVIDER_STOP_RECONCILE_NO_RETRY').length!==1||a.some(x=>x.startsWith('T01_PROVIDER ')))fail('PRIOR_MUTATION_UNKNOWN');
 const marks=b.filter(x=>x.startsWith('T01_DIAG ')).map(x=>{try{return JSON.parse(x.slice(9))}catch{fail('PRIOR_LOGS')}});
 const expect=['FIXED_INPUT','FIXTURE','OWNER_PERMIT','D1_QUOTA'];
 if(marks.length!==5||expect.some((x,i)=>marks[i]?.phase!=='DIAGNOSTIC_STEP'||marks[i]?.name!==x)||marks[4]?.phase!=='STOP_READ_ONLY'||marks[4]?.step!=='D1_QUOTA'||marks[4]?.code!=='ZS_APP_STAGE_QUOTA_PREFLIGHT_ACCESS_DENIED'||marks[4]?.retryAllowed!==false||marks[4]?.createAllowed!==false)fail('PRIOR_LOGS');
}
function verifyProbeJob(probe,jobs){
 if(!Array.isArray(jobs?.jobs)||jobs.total_count!==jobs.jobs.length||jobs.jobs.length!==3||new Set(jobs.jobs.map(x=>x.name)).size!==3)fail('CREDENTIAL_CHECK_NOT_PROVEN');
 const job=jobs.jobs.find(x=>x.name==='credential_check');
 if(!job||!num(String(job.id))||job.run_id!==probe.id||job.status!=='completed'||job.conclusion!=='success'||jobs.jobs.some(x=>x!==job&&(x.run_id!==probe.id||!['offline','execute'].includes(x.name)||x.conclusion!=='skipped')))fail('CREDENTIAL_CHECK_NOT_PROVEN');
 return job.id;
}
function verifyProbeLog(log,source){
 if(typeof log!=='string'||!log)fail('CREDENTIAL_CHECK_NOT_PROVEN');
 const marks=lines(log).filter(x=>x.startsWith('T01_RECOVERY '));
 let v;try{if(marks.length!==1)fail('CREDENTIAL_CHECK_NOT_PROVEN');v=JSON.parse(marks[0].slice('T01_RECOVERY '.length));}catch{fail('CREDENTIAL_CHECK_NOT_PROVEN');}
 if(v.phase!=='CREDENTIAL_METADATA_ONLY'||v.available!==true||v.source!==source||v.providerCalls!==0||v.createAllowed!==false)fail('CREDENTIAL_CHECK_NOT_PROVEN');
}
async function readProbeLog(c,fetcher,jobId){
 const {readPublicPushStageLog}=require('./app-native-production-normal-execution.cjs'),r=await readPublicPushStageLog({fetcher,token:c.gh,jobId});
 if(r.requestedJobId!==jobId)fail('CREDENTIAL_CHECK_NOT_PROVEN');
 return r.content;
}
// Reuse existing production's bounded signed-log reader, which follows one
// GitHub-issued HTTPS download redirect *without* forwarding the GitHub token.
// Fixed job IDs only. No raw log text, signed URL, or token emitted.
async function priorLogs(c,fetcher){
 const {readPublicPushStageLog}=require('./app-native-production-normal-execution.cjs');
 const a=await readPublicPushStageLog({fetcher,token:c.gh,jobId:OLD_JOB}),b=await readPublicPushStageLog({fetcher,token:c.gh,jobId:DIAG_JOB});
 if(a.requestedJobId!==OLD_JOB||b.requestedJobId!==DIAG_JOB)fail('PRIOR_LOGS');
 verifyPriorLogs(a.content,b.content);
}
async function recover({c,analytics,artifact,root,runtime,fetcher=fetch,clock=Date.now,proveCurrent,quota,workerQuota,proxyFactory,runner,emit=()=>{},readPriorLogs=priorLogs,readCredentialLog=readProbeLog}){
 // Only this exact GitHub API read scope in the normal provider transport.
 const ghBase='https://api.github.com/repos/'+p.REPO+'/',ghSet=new Set(['git/ref/heads/main','actions/runs/'+c.runId,'actions/runs/'+OLD_RUN,'actions/runs/'+DIAG_RUN,runs(p.WORKFLOW,'workflow_dispatch'),runs(p.WORKFLOW,'issue_comment'),'issues/comments/'+c.permit,comments(c)]);
 const api=async(url,opt)=>{
  if(url.startsWith(ghBase)){
   if(!ghSet.has(url.slice(ghBase.length))||opt.method!=='GET'||opt.body!==undefined||opt.redirect!=='manual')fail('GH_SCOPE');
   const r=await fetcher(url,opt);if(url===ghBase+comments(c)&&r?.ok===true&&r.headers?.get('link'))throw Error('T01_PROVIDER_PAGINATION');return r;
  }
  // For the already reviewed, narrowly authorized provider creation sequence.
  // The *analytics credential* must never travel via this mutation transport.
  if(opt.headers?.authorization==='Bearer '+analytics.value)fail('ANALYTICS_SCOPE');
  return fetcher(url,opt);
 };
 const ro=d.readTransport(c,fetcher,clock),analyticsFetch=(url,opt)=>{
  if(url!=='https://api.cloudflare.com/client/v4/graphql'||opt.headers?.authorization!=='Bearer '+analytics.value)fail('ANALYTICS_SCOPE');
  return ro(url,opt);
 };
 let priorProven=false;
 const wrap=helper=>opts=>helper({...opts,account:p.ACCOUNT,token:analytics.value,fetcher:analyticsFetch});
 const result=await p.runProvider({c,artifact,root,runtime,fetcher:api,clock,proveCurrent,quota:wrap(quota),workerQuota:wrap(workerQuota),proxyFactory,runner,emit,recoveryPermit:async({gh})=>{
  const current=await gh('actions/runs/'+c.runId),old=await gh('actions/runs/'+OLD_RUN),diag=await gh('actions/runs/'+DIAG_RUN);
  const manual=await gh(runs(p.WORKFLOW,'workflow_dispatch')),auto=await gh(runs(p.WORKFLOW,'issue_comment')),comment=await gh('issues/comments/'+c.permit),history=await gh(comments(c));
  const probe=verifyIdentity(c,{current,old,diag,manual,auto,comment,history},clock());
  if(!priorProven){
   const negativePath='actions/runs/'+NEGATIVE_RUN+'/jobs?filter=latest&per_page=100';ghSet.add(negativePath);
   await verifyNegativeEvidence(c,fetcher,verifyNegativeRun(auto.workflow_runs.find(x=>x.id===NEGATIVE_RUN)),await gh(negativePath),readCredentialLog);
   const jobPath='actions/runs/'+probe.id+'/jobs?filter=latest&per_page=100';ghSet.add(jobPath);
   const probeJob=verifyProbeJob(probe,await gh(jobPath));
   verifyProbeLog(await readCredentialLog(c,fetcher,probeJob),analytics.source);
   await readPriorLogs(c,fetcher);priorProven=true;emit({phase:'PREVIOUS_STOP_PROVEN',oldRun:OLD_RUN,diagnosisRun:DIAG_RUN,credentialCheckRun:probe.id});
  }
 }});
 return result;
}
module.exports={command,title,credentialCommand,credentialTitle,credentialCheck,authorize,selectAnalytics,verifyIdentity,verifyPriorLogs,verifyProbeJob,verifyProbeLog,recover,OLD_MAIN,OLD_RUN,OLD_JOB,OLD_PERMIT,DIAG_MAIN,DIAG_RUN,DIAG_JOB,DIAG_PERMIT,WORKFLOW_ID,DIAG_WORKFLOW_ID,NEGATIVE_MAIN,NEGATIVE_RUN,NEGATIVE_JOB,NEGATIVE_PERMIT,NEGATIVE_AT,verifyNegativeRun,verifyNegativeLog};
if(require.main===module){
 let stage='OWNER_ENV';
 (async()=>{
  if(process.argv[2]==='credential-check'){stage='CREDENTIAL_METADATA_ONLY';const e=process.env,event=JSON.parse(fs.readFileSync(e.GITHUB_EVENT_PATH,'utf8'));console.log('T01_RECOVERY '+JSON.stringify(await credentialCheck({e,event})));return;}
  const [root,runtime,artifactPath]=process.argv.slice(2).map(s=>path.resolve(s)),e=process.env,c=authorize(e,JSON.parse(fs.readFileSync(e.GITHUB_EVENT_PATH,'utf8')));
  stage='ANALYTICS_CREDENTIAL';const analytics=selectAnalytics(e,c);console.log('T01_RECOVERY '+JSON.stringify({phase:'ANALYTICS_CREDENTIAL_PRESENT',source:analytics.source}));
  stage='CANDIDATE_CHECKOUT';const current=(dir,rev)=>cp.execFileSync('git',['-C',dir,'rev-parse','HEAD'],{encoding:'utf8',timeout:15000,maxBuffer:4096}).trim()===rev;if(!current(root,p.CANDIDATE))fail('SOURCE');
  stage='ARTIFACT_DIGEST';const raw=fs.readFileSync(artifactPath,'utf8');if(crypto.createHash('sha256').update(raw).digest('hex')!==e.T01_ARTIFACT_DIGEST)fail('ARTIFACT_DIGEST');
  stage='RUNTIME_IMPORT';const {getPlatformProxy}=require(require.resolve('wrangler',{paths:[runtime]}));
  await recover({c,analytics,artifact:JSON.parse(raw),root,runtime,proveCurrent:async rev=>current(process.cwd(),rev),quota:require(path.join(root,'scripts/d1-quota-preflight.cjs')).checkQuota,workerQuota:require(path.join(root,'scripts/shared-worker-analytics.cjs')).checkWorkerAnalytics,proxyFactory:getPlatformProxy,runner:require(path.join(root,'scripts/t01-isolated-runner.cjs')),emit:x=>{stage=x.phase==='DIAGNOSTIC_STEP'?x.name:x.phase;console.log('T01_RECOVERY '+JSON.stringify(x));}});
 })().catch(e=>{const code=/^(?:T01_RECOVERY_|T01_PROVIDER_|ZS_APP_STAGE_QUOTA_PREFLIGHT_)[A-Z_]+$/.test(e?.message??'')?e.message:'T01_RECOVERY_STOP_RECONCILE_NO_RETRY';console.error('T01_RECOVERY '+JSON.stringify({phase:'STOP_NO_RETRY',stage,code,retryAllowed:false}));process.exitCode=1;});
}

