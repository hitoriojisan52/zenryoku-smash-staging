'use strict';
// Fixed recovery eligibility review. No Cloudflare, no Secrets or dispatch in the live entry.
// The dispatch adapter is separately tested; enabling a write job requires verified full forecast input.
const {recoveryReview}=require('./shared-quota-report.cjs');
const {verifyObservationBundle}=require('./shared-quota-evidence.cjs');
const {reconcileReservations}=require('./shared-quota-reservations.cjs');
const {planQuota}=require('./shared-quota-continuity.cjs');
const {createMainProof}=require('./ai-approved-actions.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',repoId=1459765623,owner='hitoriojisan52',ownerId=357278270;
const workflow='.github/workflows/ai-stage-recovery-review.yml',stage='.github/workflows/app-native-business-stage.yml';
const api='https://api.github.com/repos/'+repo;
const id=x=>Number.isSafeInteger(x)&&x>0,sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const count=x=>Number.isSafeInteger(x)&&x>=0;
const failure=code=>{throw Error('ZS_STAGE_RECOVERY_REVIEW_'+code)};
const slot=t=>new Date(Math.floor(t/1800000)*1800000).toISOString().slice(0,16)+'Z';
const bodyPattern=/^ZS_STAGE_RECOVERY_REVIEW_V1 ([a-f0-9]{40}) ([1-9]\d{0,14}) (\d{4}-\d\d-\d\dT\d\d:(?:00|30)Z)$/;
const command=(revision,source,at)=>'ZS_STAGE_RECOVERY_REVIEW_V1 '+revision+' '+source+' '+slot(at);
function validateEvent(env,event,now){
 const c=event?.comment,i=event?.issue,m=bodyPattern.exec(c?.body||''),at=Date.parse(c?.created_at),runId=Number(env?.GITHUB_RUN_ID);
 if(!count(now)||!sha(env?.GITHUB_SHA)||!id(runId)||String(runId)!==env.GITHUB_RUN_ID||env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repoId)||env.GITHUB_ACTOR!==owner||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_EVENT_NAME!=='issue_comment'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='review'||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==env.GITHUB_SHA)failure('EXECUTION');
 if(!m||!id(Number(m[2]))||m[1]!==env.GITHUB_SHA||!Number.isFinite(at)||at>now||now-at>600000||slot(at)!==m[3]||new Date(at).toISOString().slice(0,10)!==new Date(now).toISOString().slice(0,10)||event.action!=='created'||event.repository?.id!==repoId||event.repository?.full_name!==repo||event.sender?.id!==ownerId||event.sender?.login!==owner||i?.number!==745||i.state!=='open'||i.pull_request!=null||!id(c.id)||c.user?.id!==ownerId||c.user?.login!==owner||c.author_association!=='OWNER'||c.created_at!==c.updated_at)failure('EVENT');
 return {revision:m[1],sourceId:Number(m[2]),runId,requestId:c.id,body:c.body,created:c.created_at,day:m[3].slice(0,10),slot:m[3]};
}
const result=(state,extra={})=>({state,remoteAuthorized:false,dispatchAllowed:false,...extra});
function inventory(b){
 if(!Array.isArray(b?.workflow_runs)||b.total_count!==b.workflow_runs.length||b.workflow_runs.length>100||b.workflow_runs.some(x=>!id(x?.id))||new Set(b.workflow_runs.map(x=>x.id)).size!==b.workflow_runs.length)failure('INVENTORY');
 return b.workflow_runs;
}
function sameStage(r){
 return r?.repository?.id===repoId&&r.repository.full_name===repo&&r.head_repository?.id===repoId&&r.path===stage&&r.head_branch==='main'&&sha(r.head_sha)&&id(r.id)&&id(r.run_number)&&id(r.workflow_id)&&r.run_attempt===1&&['push','workflow_dispatch'].includes(r.event);
}
function preActionStop(r,b){
 if(!sameStage(r)||r.status!=='completed'||r.conclusion!=='failure'||r.event!=='push'||!/^Merge (?:PR|pull request) #[1-9]\d*(?:[: \n]|$)/.test(r.head_commit?.message||''))return false;
 const names=['offline-safety','quota-preflight','receipt-discovery-key','receipt-discovery','manual-new-business-stage-only'];
 if(!Array.isArray(b?.jobs)||b.total_count!==b.jobs.length||b.jobs.length!==names.length||new Set(b.jobs.map(x=>x.name)).size!==names.length||b.jobs.some(x=>!names.includes(x.name)||x.run_id!==r.id||x.head_sha!==r.head_sha||x.status!=='completed'))return false;
 const j=b.jobs.find(x=>x.name==='manual-new-business-stage-only');
 if(j.conclusion!=='failure'||b.jobs.some(x=>x!==j&&x.conclusion!==(x.name==='offline-safety'?'success':'skipped'))||!Array.isArray(j.steps))return false;
 const expected=[['Verify current main before any remote action','success'],['Verify prior stopped ordinary deployments','skipped'],['Verify current D1 daily reserve before ordinary stage update','failure'],['Dedicated approved stage action','skipped']];
 let last=0;
 for(const [name,conclusion] of expected){const a=j.steps.filter(s=>s.name===name);if(a.length!==1||a[0].status!=='completed'||a[0].conclusion!==conclusion||!id(a[0].number)||a[0].number<=last)return false;last=a[0].number;}
 return true;
}
function verifyRequestInventory(req,comments,runs){
 if(!Array.isArray(comments)||comments.length>100||comments.some(x=>!id(x?.id))||new Set(comments.map(x=>x.id)).size!==comments.length)failure('COMMENTS');
 const c=comments.find(x=>x.id===req.requestId);
 if(!c||c.issue_url!==api+'/issues/745'||c.user?.id!==ownerId||c.author_association!=='OWNER'||c.body!==req.body||c.created_at!==req.created||c.updated_at!==req.created)failure('REQUEST_CHANGED');
 const a=inventory(runs),r=a.find(x=>x.id===req.runId);
 if(!r||r.display_title!=='ZS stage recovery review '+req.requestId||r.head_sha!==req.revision||r.event!=='issue_comment'||r.head_branch!=='main'||r.run_attempt!==1||r.status!=='in_progress'||r.conclusion!==null||r.actor?.id!==ownerId||r.repository?.id!==repoId||r.head_repository?.id!==repoId||![workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path))failure('RUN_PROOF');
 if(comments.some(x=>x.id<req.requestId&&x.user?.id===ownerId&&bodyPattern.test(x.body||'')&&x.body.endsWith(' '+req.slot)))failure('REPEAT_SLOT');
 // A deleted earlier comment is still represented by its prior run. Limit one review per 30m slot.
 const from=Date.parse(req.slot);
 if(a.some(x=>x.id!==req.runId&&x.id<req.runId&&/^ZS stage recovery review [1-9]\d*$/.test(x.display_title||'')&&(!Number.isFinite(Date.parse(x.created_at))||Date.parse(x.created_at)>=from)))failure('REPEAT_RUN');
}
async function review({env,event,proveMain,fetcher=fetch,clock=Date.now}={}){
 const req=validateEvent(env,event,clock());
 if(typeof env.GITHUB_TOKEN!=='string'||!/^\S{20,500}$/.test(env.GITHUB_TOKEN)||typeof proveMain!=='function'||await proveMain(req.revision)!==true)failure('MAIN');
 const get=async path=>{
  try{const r=await fetcher(api+path,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'},signal:AbortSignal.timeout(15000)});if(r?.ok!==true||r.redirected!==false||r.headers.get('link'))failure('READ');return await r.json()}catch{failure('READ')}
 };
 const comments=await get('/issues/745/comments?since='+encodeURIComponent(req.day+'T00:00:00Z')+'&per_page=100&page=1');
 const reviews=await get('/actions/workflows/ai-stage-recovery-review.yml/runs?event=issue_comment&actor='+owner+'&created='+req.day+'&per_page=100&page=1');
 verifyRequestInventory(req,comments,reviews);
 const src=await get('/actions/runs/'+req.sourceId);
 if(!sameStage(src)||src.id!==req.sourceId||!Number.isFinite(Date.parse(src.created_at)))return result('SOURCE_UNPROVEN');
 const latest=inventory(await get('/actions/workflows/'+src.workflow_id+'/runs?branch=main&created='+encodeURIComponent('>='+src.created_at)+'&per_page=100'));
 if(latest.length!==1||!sameStage(latest[0])||latest[0].id!==src.id||latest[0].head_sha!==src.head_sha||latest[0].status!==src.status||latest[0].conclusion!==src.conclusion)return result('SUPERSEDED_OR_INVENTORY_UNKNOWN');
 if(await proveMain(req.revision)!==true)failure('MAIN_CHANGED');
 validateEvent(env,event,clock());
 if(src.status==='completed'&&src.conclusion==='success')return result('NO_RECOVERY_REQUIRED',{sourceRunId:String(src.id),revision:req.revision});
 if(src.head_sha!==req.revision)return result('ANCESTOR_PROOF_REQUIRED',{sourceRunId:String(src.id)});
 if(src.status!=='completed'||src.conclusion!=='failure')return result('SOURCE_NOT_FAILED');
 const prior=inventory(await get('/actions/runs?branch=main&head_sha='+req.revision+'&per_page=100')).filter(x=>x.path===stage);
 if(prior.length!==1||prior[0].id!==src.id)return result('PRIOR_ATTEMPT_OR_INVENTORY_UNKNOWN');
 const jobs=await get('/actions/runs/'+src.id+'/attempts/1/jobs?per_page=100');
 if(!preActionStop(src,jobs))return result('PRE_ACTION_STOP_NOT_PROVEN');
 if(await proveMain(req.revision)!==true)failure('MAIN_CHANGED');
 validateEvent(env,event,clock());
 return result('PRE_ACTION_STOP_PROVEN',{sourceRunId:String(src.id),revision:req.revision,next:'VERIFY_CAUSE_AND_FRESH_FULL_FORECAST'});
}
// Offline eligibility for a future, separately scoped write job. No unverified
// reservation amounts are accepted here as full-account authority.
// The caller must supply actual trusted API metadata/logs and a verified reservation
// provider; the current live review does not implement that provider or call this.
function prepareDispatch({failed,latestStageRun,observation,currentMain,now,verifiedForecast}={}){
 if(!preActionStop(failed?.run,failed?.jobs))return result('NOT_PROVEN_ORDINARY_STOP');
 const review=recoveryReview({failed,latestStageRun,observation,currentMain,now});
 if(review.state!=='OBSERVATION_RECOVERED')return result(review.state);
 const b=verifyObservationBundle(observation);
 if(!b||b.queue?.state!=='OBSERVED'||b.queue.pendingCount!==0)return result('QUEUE_UNKNOWN_OR_BUSY');
 // Never turn the present advisory-only records into dispatch authorization.
 // Full forecast evidence is currently absent; live activation is blocked.
 if(typeof verifiedForecast!=='function')return result('FORECAST_UNKNOWN');
 const plan=verifiedForecast({observation:b,now,currentMain});
 if(!plan||plan.remoteAuthorized!==false||plan.complete!==true||plan.scope!=='stage'||plan.accountKey!==b.observation.accountKey||plan.day!==b.observation.day||plan.runId!==b.observation.runId||plan.head!==currentMain||!count(plan.observedAt)||plan.observedAt<b.observation.observedAt||plan.observedAt>now||now-plan.observedAt>300000)return result('FORECAST_UNKNOWN');
 const required=['d1RowsRead','d1RowsWritten'];
 for(const metric of required){
  const x=metric==='d1RowsRead'?b.observation:b.write;
  const m=plan[metric];if(!m||!count(m.operationEstimate))return result('FORECAST_UNKNOWN');
  const reservation=reconcileReservations({observation:x,queue:b.queue,estimates:m.estimates,unreflected:m.unreflected,normalReserve:m.normalReserve,now,accountKey:x.accountKey,metric});
  const q=planQuota({operation:'remote',scope:'stage',metric,now,evidence:x,reservation,operationEstimate:m.operationEstimate,policy:'ordinary-stage',essential:true});
  if(!['HEADROOM_WARNING','HEADROOM_ESTIMATE'].includes(q.state))return result(q.state);
 }
 return result('DISPATCH_CANDIDATE',{sourceRunId:review.sourceRunId,revision:currentMain,observationRunId:review.observationRunId});
}
// Pure request construction only. No token, POST or CLI invocation; the real
// workflow_dispatch entry must be used by a separately approved runner job.
function fixedDispatchSpec(candidate){
 if(candidate?.state!=='DISPATCH_CANDIDATE'||candidate.remoteAuthorized!==false||candidate.dispatchAllowed!==false||!sha(candidate.revision)||typeof candidate.sourceRunId!=='string'||!/^[1-9]\d{0,14}$/.test(candidate.sourceRunId))return null;
 return {method:'POST',url:api+'/actions/workflows/app-native-business-stage.yml/dispatches',body:{ref:'main',inputs:{mode:'update-schedule',recovery_run_id:candidate.sourceRunId}},expectedHead:candidate.revision,remoteAuthorized:false};
}
// Transport candidate, not connected to a live job. A future isolated caller
// must atomically claim a durable attempt by stopped source run across retries,
// and reread the real inventory under the shared lock. No default claim or fetch.
async function sendFixedDispatch({evidence,claimAttempt,recheck,fetcher,token}={}){
 const candidate=prepareDispatch(evidence);
 if(candidate.state!=='DISPATCH_CANDIDATE')return result(candidate.state);
 const spec=fixedDispatchSpec(candidate);
 if(!spec||typeof claimAttempt!=='function'||typeof recheck!=='function'||typeof fetcher!=='function'||typeof token!=='string'||!/^\S{20,500}$/.test(token))return result('TRANSPORT_NOT_CONFIGURED');
 const key='stage-ordinary-recovery:'+candidate.sourceRunId;
 let claim;
 try{claim=await claimAttempt({key,sourceRunId:candidate.sourceRunId,revision:candidate.revision,observationRunId:candidate.observationRunId});}catch{return result('CLAIM_UNKNOWN_NO_SEND')}
 if(!claim||claim.key!==key||claim.revision!==candidate.revision||claim.state!=='CLAIMED'||claim.durable!==true||claim.atomic!==true)return result('CLAIM_NOT_PROVEN_NO_SEND');
 let latest;
 try{latest=await recheck(candidate);}catch{return result('RECHECK_UNKNOWN_NO_SEND')}
 const confirmed=prepareDispatch(latest);
 if(confirmed.state!=='DISPATCH_CANDIDATE'||confirmed.revision!==candidate.revision||confirmed.sourceRunId!==candidate.sourceRunId||confirmed.observationRunId!==candidate.observationRunId)return result('RECHECK_FAILED_NO_SEND');
 // The claim is consumed even if the response is lost or the request fails.
 // A later caller must reconcile the actual run; never release/retry here.
 try{
  const r=await fetcher(spec.url,{method:spec.method,redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json','content-type':'application/json','x-github-api-version':'2022-11-28'},body:JSON.stringify(spec.body),signal:AbortSignal.timeout(15000)});
  if(r?.status===204&&r.redirected===false)return result('DISPATCH_ACCEPTED_VERIFY_ACTUAL_RUN',{sourceRunId:candidate.sourceRunId,revision:candidate.revision,attemptKey:key});
 }catch{}
 return result('DISPATCH_RESULT_UNKNOWN_NO_RESEND',{sourceRunId:candidate.sourceRunId,revision:candidate.revision,attemptKey:key});
}

async function main(){
 const fs=require('node:fs'),{execFileSync}=require('node:child_process'),env=process.env,p=env.GITHUB_EVENT_PATH;
 if(!p||fs.statSync(p).size>1024*1024)failure('EVENT');
 const event=JSON.parse(fs.readFileSync(p,'utf8')),q=await review({env,event,proveMain:createMainProof(execFileSync)});
 console.log('ZS_STAGE_RECOVERY_REVIEW_RESULT '+JSON.stringify(q));
 if(!['NO_RECOVERY_REQUIRED','PRE_ACTION_STOP_PROVEN'].includes(q.state))process.exitCode=1;
}
if(require.main===module)main().catch(e=>{console.error(/^ZS_STAGE_RECOVERY_REVIEW_[A-Z_]+$/.test(e?.message||'')?e.message:'ZS_STAGE_RECOVERY_REVIEW_UNKNOWN');process.exitCode=1});
module.exports={command,validateEvent,verifyRequestInventory,preActionStop,review,prepareDispatch,fixedDispatchSpec,sendFixedDispatch};
