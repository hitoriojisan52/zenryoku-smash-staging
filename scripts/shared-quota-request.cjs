'use strict';
// Fixed stage D1 or Worker Analytics observation only. One explicit operation per request.
// Worker adaptive counts are advisory, never exact billing or deployment permission.
const {createHash}=require('node:crypto');
const {checkQuota,ordinaryQuotaFailureCode}=require('./d1-quota-preflight.cjs');
const {createMainProof}=require('./ai-approved-actions.cjs');
const {checkWorkerAnalytics}=require('./shared-worker-analytics.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',repoId=1459765623,owner='hitoriojisan52',ownerId=357278270,issue=745;
const workflow='.github/workflows/ai-approved-actions.yml';
const prefix='ZS_STAGE_D1_QUOTA_V1',workerPrefix='ZS_STAGE_WORKER_USAGE_V1';
const fail=code=>{throw Error('ZS_STAGE_QUOTA_REQUEST_'+code)};
const sha=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
const id=v=>Number.isSafeInteger(v)&&v>0;
const integer=v=>typeof v==='string'&&/^[1-9][0-9]*$/.test(v)&&id(Number(v))?Number(v):null;
const slot=at=>new Date(Math.floor(at/1800000)*1800000).toISOString().slice(0,16)+'Z';
const command=(revision,at,kind='d1')=>{if(!['d1','worker'].includes(kind))fail('KIND');return (kind==='d1'?prefix:workerPrefix)+' '+revision+' '+slot(at);};
const title=(requestId,body)=>'ZS stage quota request '+requestId+' '+body;
const cmdPattern=/^(?:ZS_STAGE_D1_QUOTA_V1|ZS_STAGE_WORKER_USAGE_V1) [a-f0-9]{40} \d{4}-\d\d-\d\dT\d\d:(?:00|30)Z$/;
const runPattern=/^ZS stage quota request [1-9][0-9]* (?:ZS_STAGE_D1_QUOTA_V1|ZS_STAGE_WORKER_USAGE_V1) [a-f0-9]{40} \d{4}-\d\d-\d\dT\d\d:(?:00|30)Z$/;
function validateEvent(env,event,now=Date.now()){
 const rev=env?.GITHUB_SHA,run=integer(env?.GITHUB_RUN_ID),c=event?.comment,i=event?.issue;
 if(!sha(rev)||!run||env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repoId)||env.GITHUB_ACTOR!==owner||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_EVENT_NAME!=='issue_comment'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='quota'||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==rev)fail('EXECUTION');
 const at=Date.parse(c?.created_at),kind=typeof c?.body==='string'&&c.body.startsWith(workerPrefix+' ')?'worker':'d1';
 if(event?.action!=='created'||event.repository?.id!==repoId||event.repository?.full_name!==repo||event.sender?.id!==ownerId||event.sender?.login!==owner||i?.number!==issue||i.state!=='open'||i.pull_request!=null||!id(c?.id)||c.user?.id!==ownerId||c.user?.login!==owner||c.author_association!=='OWNER'||!Number.isFinite(at)||!Number.isFinite(now)||at>now||now-at>600000||new Date(at).toISOString().slice(0,10)!==new Date(now).toISOString().slice(0,10)||c.created_at!==c.updated_at||c.body!==command(rev,at,kind))fail('EVENT');
 return Object.freeze({kind,revision:rev,runId:run,requestId:c.id,body:c.body,created:c.created_at,at,day:new Date(at).toISOString().slice(0,10),slot:slot(at)});
}
const commentsPath=req=>'/issues/745/comments?since='+encodeURIComponent(req.day+'T00:00:00Z')+'&per_page=100&page=1';
const runPageSize=100,runPageLimit=3,runInventoryLimit=runPageSize*runPageLimit;
const runsPath=(req,page=1)=>'/actions/workflows/ai-approved-actions.yml/runs?event=issue_comment&actor='+owner+'&created='+req.day+'&per_page='+runPageSize+'&page='+page;
function createReader(token,req,fetcher=fetch){
 if(typeof token!=='string'||!/^\S{20,500}$/.test(token))fail('TOKEN');
 const readPage=async(path,scope)=>{
  const unavailable=reason=>fail('READ_UNAVAILABLE_'+scope+'_'+reason);
  let r;
  try{
   r=await fetcher('https://api.github.com/repos/'+repo+path,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'},signal:AbortSignal.timeout(15000)});
  }catch(e){unavailable(e?.name==='TimeoutError'||e?.name==='AbortError'?'TIMEOUT':'TRANSPORT')}
  if(!r||typeof r.headers?.get!=='function'||typeof r.json!=='function')unavailable('INVALID_RESPONSE');
  if(r.redirected!==false||(r.status>=300&&r.status<400))unavailable('REDIRECT');
  if(r.ok!==true){
   const status=r.status;
   if(status===429||(status===403&&(r.headers.get('x-ratelimit-remaining')==='0'||r.headers.has('retry-after'))))unavailable('RATE_LIMIT');
   if(status===401)unavailable('UNAUTHORIZED');
   if(status===403)unavailable('FORBIDDEN');
   if(status===404)unavailable('NOT_FOUND');
   if(status>=500&&status<600)unavailable('SERVER_ERROR');
   unavailable('HTTP_ERROR');
  }
  const link=r.headers.get('link');
  // Comments retain their existing single-page boundary.
  if(scope==='COMMENTS'&&link)unavailable('PAGINATION');
  let data;
  try{data=await r.json()}catch{unavailable('INVALID_JSON')}
  return {data,link};
 };
 // Never follow a response-provided URL. The link is only a completeness hint;
 // all actual requests use the fixed repository/workflow/day/actor/event path.
 const links=header=>{
  const result=new Set();
  if(!header)return result;
  for(const part of header.split(',')){
   const m=part.trim().match(/^<https:\/\/api\.github\.com\/[^>]+>;\s*rel="(next|prev|first|last)"$/);
   if(!m||result.has(m[1]))fail('READ_UNAVAILABLE_RUNS_PAGINATION');
   result.add(m[1]);
  }
  return result;
 };
 return async path=>{
  if(path===commentsPath(req))return (await readPage(path,'COMMENTS')).data;
  if(path!==runsPath(req))fail('API_SCOPE');
  const first=await readPage(path,'RUNS'),firstLinks=links(first.link);
  const total=first.data?.total_count;
  if(!Number.isSafeInteger(total)||total<1||total>runInventoryLimit)fail('RUN_INVENTORY');
  const pages=Math.ceil(total/runPageSize),runs=[];
  for(let page=1;page<=pages;page++){
   const p=page===1?first:await readPage(runsPath(req,page),'RUNS');
   const rel=page===1?firstLinks:links(p.link);
   const expected=Math.min(runPageSize,total-(page-1)*runPageSize);
   if(rel.has('next')!==(page<pages)||(page===1&&pages===1&&rel.size))fail('READ_UNAVAILABLE_RUNS_PAGINATION');
   if(p.data?.total_count!==total||!Array.isArray(p.data?.workflow_runs)||p.data.workflow_runs.length!==expected)fail('RUN_INVENTORY');
   runs.push(...p.data.workflow_runs);
  }
  // verifyRuns checks the complete combined inventory, unique IDs, request proof,
  // and every earlier matching request (including those on later pages).
  return {total_count:total,workflow_runs:runs};
 };
}
// Explicitly approved, one known pre-Analytics failure (job 144133435347).
// Expires with the original UTC slot; no general retry or deployment permission.
const knownPreAnalyticsFailure=Object.freeze({
 requestId:7373070970,runId:47071978893,revision:'01079caee764b9283c03bdd2fefa765b287e5365',
 created:'2026-12-03T09:01:40Z',runCreated:'2026-12-03T09:01:43Z',
 slot:'2026-12-03T09:00Z',failedAt:Date.parse('2026-12-03T09:01:55Z')
});
function knownRecoveryWindow(req){
 const f=knownPreAnalyticsFailure;
 return req.kind==='d1'&&req.slot===f.slot&&req.revision!==f.revision&&req.requestId>f.requestId&&req.runId>f.runId&&req.at>=f.failedAt;
}
function knownFailedComment(x,req){
 const f=knownPreAnalyticsFailure;
 return knownRecoveryWindow(req)&&x.id===f.requestId&&x.user?.id===ownerId&&x.user?.login===owner&&x.author_association==='OWNER'&&x.issue_url==='https://api.github.com/repos/'+repo+'/issues/'+issue&&x.body===command(f.revision,Date.parse(f.created))&&x.created_at===f.created&&x.updated_at===f.created&&x.minimized!==true;
}
function knownFailedRun(x,req){
 const f=knownPreAnalyticsFailure;
 return knownRecoveryWindow(req)&&x.id===f.runId&&x.head_sha===f.revision&&x.display_title===title(f.requestId,command(f.revision,Date.parse(f.created)))&&x.created_at===f.runCreated&&x.event==='issue_comment'&&x.head_branch==='main'&&x.run_attempt===1&&x.status==='completed'&&x.conclusion==='failure'&&x.actor?.id===ownerId&&x.repository?.id===repoId&&x.head_repository?.id===repoId&&[workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(x.path);
}
function verifyRequests(comments,req){
 if(!Array.isArray(comments)||comments.length>100||comments.some(x=>!id(x?.id))||new Set(comments.map(x=>x.id)).size!==comments.length)fail('REQUEST_INVENTORY');
 const c=comments.find(x=>x.id===req.requestId);
 if(!c||c.issue_url!=='https://api.github.com/repos/'+repo+'/issues/'+issue||c.user?.id!==ownerId||c.user?.login!==owner||c.author_association!=='OWNER'||c.body!==req.body||c.created_at!==req.created||c.updated_at!==req.created||c.minimized===true)fail('REQUEST_CHANGED');
 if(knownRecoveryWindow(req)&&!comments.some(x=>knownFailedComment(x,req)))fail('REQUEST_INVENTORY');
 for(const x of comments){
  if(knownFailedComment(x,req))continue;
  if(x.id>=req.requestId||x.user?.id!==ownerId||!cmdPattern.test(x.body||''))continue;
  const at=Date.parse(x.created_at);
  if(!Number.isFinite(at)||x.body.endsWith(' '+req.slot)||req.at-at<900000)fail('REQUEST_REPEAT');
 }
 return true;
}
function verifyRuns(b,req){
 const runs=b?.workflow_runs;
 if(!Array.isArray(runs)||b.total_count!==runs.length||runs.length<1||runs.length>runInventoryLimit||runs.some(x=>!id(x?.id))||new Set(runs.map(x=>x.id)).size!==runs.length)fail('RUN_INVENTORY');
 const r=runs.find(x=>x.id===req.runId);
 if(!r||r.display_title!==title(req.requestId,req.body)||r.head_sha!==req.revision||r.event!=='issue_comment'||r.head_branch!=='main'||r.run_attempt!==1||r.status!=='in_progress'||r.conclusion!==null||r.actor?.id!==ownerId||r.repository?.id!==repoId||r.head_repository?.id!==repoId||![workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path))fail('RUN_PROOF');
 if(knownRecoveryWindow(req)&&!runs.some(x=>knownFailedRun(x,req)))fail('RUN_INVENTORY');
 for(const x of runs){
  if(knownFailedRun(x,req))continue;
  if(x.id>=req.runId||!runPattern.test(x.display_title||''))continue;
  const at=Date.parse(x.created_at);
  if(x.status!=='completed'||!Number.isFinite(at)||x.display_title.endsWith(' '+req.slot)||req.at-at<900000)fail('RUN_REPEAT');
 }
 return true;
}
async function authorize({env,event,proveMain,fetcher=fetch,clock=Date.now}={}){
 const req=validateEvent(env,event,clock());
 if(typeof proveMain!=='function'||await proveMain(req.revision)!==true)fail('MAIN_CHANGED');
 const read=createReader(env.GITHUB_TOKEN,req,fetcher);
 verifyRequests(await read(commentsPath(req)),req);
 verifyRuns(await read(runsPath(req)),req);
 if(await proveMain(req.revision)!==true)fail('MAIN_CHANGED');
 validateEvent(env,event,clock());
 return req;
}

const queuePath='/actions/concurrency_groups/app-native-business-stage';
function classifyQueue(b,req,at){
 const base={scope:'stage',group:'app-native-business-stage',runId:req.runId,observedAt:new Date(at).toISOString(),remoteAuthorized:false};
 const unknown=()=>({...base,state:'UNKNOWN_INVENTORY',forecast:'UNKNOWN'});
 if(!b||b.group_name!==base.group||b.group_url!=='https://api.github.com/repos/'+repo+queuePath||!Array.isArray(b.group_members)||!Number.isSafeInteger(b.total_count)||b.total_count!==b.group_members.length||b.total_count<1||b.total_count>101)return unknown();
 const m=b.group_members;
 if(m.some(x=>!id(x?.run_id)||(x.job_id!=null&&!id(x.job_id))||!['in_progress','pending'].includes(x.status))||new Set(m.map(x=>x.run_id+':'+(x.job_id??'run'))).size!==m.length)return unknown();
 const active=m.filter(x=>x.status==='in_progress');
 if(active.length!==1||active[0].run_id!==req.runId||!id(active[0].job_id)||active[0].job_name!=='quota')return unknown();
 const pending=m.filter(x=>x.status==='pending').map(x=>({runId:x.run_id,...(x.job_id!=null?{jobId:x.job_id}:{})}));
 return {...base,state:'OBSERVED',activeRunId:req.runId,pendingCount:pending.length,pending,forecast:'UNKNOWN'};
}
async function readQueueSnapshot({token,req,at,fetcher=fetch}){
 const base={scope:'stage',group:'app-native-business-stage',runId:req.runId,observedAt:new Date(at).toISOString(),remoteAuthorized:false};
 try{
  const r=await fetcher('https://api.github.com/repos/'+repo+queuePath,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json','x-github-api-version':'2026-03-10'},signal:AbortSignal.timeout(15000)});
  if(r?.ok!==true||r.redirected!==false||r.headers.get('link'))return {...base,state:'UNAVAILABLE',forecast:'UNKNOWN'};
  return classifyQueue(await r.json(),req,at);
 }catch{return {...base,state:'UNAVAILABLE',forecast:'UNKNOWN'}}
}

async function observe({env,event,proveMain,fetcher=fetch,analyticsFetcher=fetch,clock=Date.now,emitQueue=()=>{}}={}){
 const req=await authorize({env,event,proveMain,fetcher,clock});
 const account=env.ZS_APP_STAGE_ACCOUNT_ID,token=env.ZS_APP_STAGE_ANALYTICS_TOKEN;
 if(typeof account!=='string'||!/^[a-f0-9]{32}$/i.test(account)||typeof token!=='string'||!/^\S{20,500}$/.test(token))fail('ANALYTICS_CONFIG');
 const queue=await readQueueSnapshot({token:env.GITHUB_TOKEN,req,at:clock(),fetcher});
 emitQueue(queue);
 if(await proveMain(req.revision)!==true)fail('MAIN_CHANGED');
 const at=clock();
 validateEvent(env,event,at);
 const identity={scope:'stage',accountKey:createHash('sha256').update('ZS-stage-quota-v1:'+account.toLowerCase()).digest('hex'),day:req.day,observedAt:new Date(at).toISOString(),revision:req.revision,requestId:req.requestId,runId:req.runId,remoteAuthorized:false};
 if(req.kind==='worker')return {...identity,...await checkWorkerAnalytics({account,token,fetcher:analyticsFetcher,now:at})};
 try{
  const q=await checkQuota({account,token,fetcher:analyticsFetcher,now:at});
  return {...identity,state:'MEASURED',rowsRead:q.rowsRead,rowsWritten:q.rowsWritten};
 }catch(e){return {...identity,state:ordinaryQuotaFailureCode(e).replace('ZS_APP_STAGE_QUOTA_PREFLIGHT_','')};}
}
async function main(){
 const fs=require('node:fs'),{execFileSync}=require('node:child_process'),env=process.env;
 const p=env.GITHUB_EVENT_PATH;
 if(!p||fs.statSync(p).size>1024*1024)fail('EVENT');
 let event;try{event=JSON.parse(fs.readFileSync(p,'utf8'))}catch{fail('EVENT')}
 const kind=validateEvent(env,event).kind,marker=kind==='d1'?'ZS_STAGE_D1_QUOTA':'ZS_STAGE_WORKER_USAGE';
 const q=await observe({env,event,proveMain:createMainProof(execFileSync),emitQueue:q=>console.log(marker+'_QUEUE '+JSON.stringify(q))});
 console.log(marker+'_OBSERVATION '+JSON.stringify(q));
 if(q.state!==(kind==='d1'?'MEASURED':'MEASURED_ESTIMATE'))process.exitCode=1;
}
if(require.main===module)main().catch(e=>{console.error(/^ZS_STAGE_QUOTA_REQUEST_[A-Z_]+$/.test(e?.message||'')?e.message:'ZS_STAGE_QUOTA_REQUEST_UNKNOWN');process.exitCode=1});
module.exports={validateEvent,verifyRequests,verifyRuns,authorize,observe,command,title,commentsPath,runsPath,classifyQueue,readQueueSnapshot};
