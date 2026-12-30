'use strict';
// One separately authorized READ-ONLY reconciliation of failed run 52769333064.
// Reuse the original exact pre-create checks; never call the private Worker,
// SQL, create, update, deployment or cleanup endpoints, even on a logic error.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const p=require('./t01-provider-execution.cjs');
const WORKFLOW='.github/workflows/t01-provider-diagnose-once.yml',OLD_SHA='a94617c39bcf8119a43ae9c93cbe6441f87d485a',OLD_RUN=52769333064,OLD_PERMIT=8223742703,MANUAL_SHA='ba06d774394cb15b49d43baf0170c05c9157d8e2',MANUAL_PERMIT=8224450724,DIAG_WORKFLOW_ID=474458705,OWNER_LOGIN='hitoriojisan52';
const fail=code=>{throw Error('T01_DIAG_'+code)};
const sha=x=>typeof x==='string'&&/^[0-9a-f]{40}$/.test(x),num=x=>typeof x==='string'&&/^[1-9][0-9]{0,14}$/.test(x),token=x=>typeof x==='string'&&/^\S{20,500}$/.test(x);
const permitText=main=>'Q29-T01-READONLY-DIAG-AUTO-V1 main='+main+' candidate='+p.CANDIDATE+' previous-run='+OLD_RUN+' target='+p.NAME;
const title=permit=>'T01 automatic read-only diagnosis '+permit;
// Include every revision of this fixed diagnosis workflow, not only current main.
const runsPath=event=>'actions/workflows/'+WORKFLOW.split('/').at(-1)+'/runs?event='+event+'&per_page=100';
const commentsPath=c=>'issues/'+p.ISSUE+'/comments?since='+encodeURIComponent(new Date(Date.parse(c.created)-30*60000).toISOString())+'&per_page=100&page=1';
function authorize(e,event,now=Date.now()){
 const rev=e.GITHUB_SHA,i=event?.issue,c=event?.comment,at=Date.parse(c?.created_at);
 // Real issue_comment event, never synthesized workflow_dispatch. The
 // authenticated owner's explicit ChatGPT approval is recorded separately.
 if(e.GITHUB_ACTIONS!=='true'||e.RUNNER_ENVIRONMENT!=='github-hosted'||e.GITHUB_REPOSITORY!==p.REPO||e.GITHUB_REPOSITORY_ID!==String(p.REPO_ID)||e.GITHUB_ACTOR!==OWNER_LOGIN||e.GITHUB_ACTOR_ID!==String(p.OWNER)||e.GITHUB_EVENT_NAME!=='issue_comment'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_RUN_ATTEMPT!=='1'||e.GITHUB_JOB!=='diagnose'||e.GITHUB_WORKFLOW_REF!==p.REPO+'/'+WORKFLOW+'@refs/heads/main'||e.GITHUB_WORKFLOW_SHA!==rev||!sha(rev)||[OLD_SHA,MANUAL_SHA].includes(rev)||!num(e.GITHUB_RUN_ID)||Number(e.GITHUB_RUN_ID)===OLD_RUN||e.ZS_ISOLATED_ACCOUNT_ID!==p.ACCOUNT||!token(e.ZS_ISOLATED_PROVISION_TOKEN)||!token(e.GH_TOKEN))fail('OWNER_SCOPE');
 if(event?.action!=='created'||event.sender?.id!==p.OWNER||event.sender?.login!==OWNER_LOGIN||event.repository?.id!==p.REPO_ID||event.repository?.full_name!==p.REPO||i?.number!==p.ISSUE||i.state!=='open'||i.pull_request!=null||!num(String(c?.id))||[OLD_PERMIT,MANUAL_PERMIT].includes(c.id)||c.user?.id!==p.OWNER||c.user?.login!==OWNER_LOGIN||c.author_association!=='OWNER'||c.body!==permitText(rev)||!Number.isFinite(at)||!Number.isFinite(now)||at>now||now-at>30*60000||c.created_at!==c.updated_at)fail('EVENT');
 return Object.freeze({main:rev,permit:String(c.id),runId:e.GITHUB_RUN_ID,created:c.created_at,cf:e.ZS_ISOLATED_PROVISION_TOKEN,gh:e.GH_TOKEN});
}
const pathMatches=(actual,expected)=>[expected,expected+'@main',expected+'@refs/heads/main'].includes(actual);
const repoRun=(r,workflow,main,id,event)=>r?.id===Number(id)&&pathMatches(r.path,workflow)&&r.head_sha===main&&r.repository?.id===p.REPO_ID&&r.repository?.full_name===p.REPO&&r.head_branch==='main'&&r.event===event&&r.run_attempt===1&&r.actor?.id===p.OWNER&&r.triggering_actor?.id===p.OWNER;
const inventory=b=>Array.isArray(b?.workflow_runs)&&Number.isSafeInteger(b.total_count)&&b.total_count===b.workflow_runs.length&&b.total_count<=100&&b.workflow_runs.every(x=>num(String(x?.id)))&&new Set(b.workflow_runs.map(x=>x.id)).size===b.workflow_runs.length;
function verifyPermit(c,comment,run,prior,old,manual,comments,now){
 const at=Date.parse(comment?.created_at);
 if(!repoRun(old,p.WORKFLOW,OLD_SHA,OLD_RUN,'workflow_dispatch')||old.conclusion!=='failure'||old.status!=='completed'||old.workflow_id!==474371255||old.display_title!=='T01 isolated one-time '+OLD_PERMIT)fail('PREVIOUS_RUN');
 // This diagnosis is single-use across all main revisions and both trigger modes.
 // The earlier manually issued permit is no longer usable.
 if(!inventory(manual)||manual.total_count!==0)fail('MANUAL_ATTEMPT');
 if(!repoRun(run,WORKFLOW,c.main,c.runId,'issue_comment')||run.workflow_id!==DIAG_WORKFLOW_ID||run.head_repository?.id!==p.REPO_ID||run.display_title!==title(c.permit)||run.status!=='in_progress'||run.conclusion!==null)fail('RUN_PROOF');
 if(!inventory(prior)||prior.total_count<1||prior.workflow_runs.some(x=>x.event!=='issue_comment'||!sha(x.head_sha)||x.workflow_id!==DIAG_WORKFLOW_ID))fail('RUN_INVENTORY');
 const eligible=prior.workflow_runs.filter(x=>typeof x.display_title==='string'&&x.display_title.startsWith('T01 automatic read-only diagnosis '));
 if(eligible.length!==1||eligible[0].id!==run.id||eligible[0].display_title!==title(c.permit))fail('RUN_REPEAT');
 const match=x=>x?.id===Number(c.permit)&&x.user?.id===p.OWNER&&x.user?.login===OWNER_LOGIN&&x.author_association==='OWNER'&&x.issue_url==='https://api.github.com/repos/'+p.REPO+'/issues/'+p.ISSUE&&x.body===permitText(c.main)&&x.created_at===c.created&&x.updated_at===c.created&&x.minimized!==true;
 if(!match(comment)||!Number.isFinite(at)||!Number.isFinite(now)||now<at||now-at>30*60000)fail('PERMIT');
 if(!Array.isArray(comments)||comments.length>100||comments.some(x=>!num(String(x?.id)))||new Set(comments.map(x=>x.id)).size!==comments.length||!match(comments.find(x=>x.id===Number(c.permit))))fail('COMMENT_INVENTORY');
 if(comments.some(x=>x.id!==Number(c.permit)&&x.user?.id===p.OWNER&&x.body===permitText(c.main)))fail('COMMENT_REPEAT');
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const iso=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x)&&Number.isFinite(Date.parse(x));
const params=(u,entries)=>same([...u.searchParams.entries()],entries);
const D1_QUERY='query EntryQuota($accountTag: string!, $day: Date!) { viewer { accounts(filter:{accountTag:$accountTag}) { d1AnalyticsAdaptiveGroups(limit:1,filter:{date_geq:$day,date_leq:$day},orderBy:[date_DESC]) { dimensions { date } sum { rowsRead rowsWritten } } } } }';
const WORKER_QUERY='query StageWorkerUsage($accountTag: string!, $start: Time!, $end: Time!) { viewer { accounts(filter:{accountTag:$accountTag}) { workersInvocationsAdaptive(limit:1,filter:{datetime_geq:$start,datetime_lt:$end}) { sum { requests } } } } }';
// Transport allowlist: only resolved exact GETs and two read-only GraphQL
// documents or the exact target dry telemetry query (POST syntax, no mutation).
function readTransport(c,fetcher=fetch,clock=Date.now){
 let calls=0,cfCalls=0;const zones=new Set();
 const ghPrefix='https://api.github.com/repos/'+p.REPO+'/',cfPrefix='https://api.cloudflare.com/client/v4/accounts/'+p.ACCOUNT;
 const ghPaths=['git/ref/heads/main','actions/runs/'+c.runId,'actions/runs/'+OLD_RUN,'issues/comments/'+c.permit,commentsPath(c),runsPath('issue_comment'),runsPath('workflow_dispatch')];
 return async (url,opt={})=>{
  if(typeof url!=='string'||opt.redirect!=='manual'||++calls>80)fail('TRANSPORT_SCOPE');
  const u=new URL(url),m=opt.method;
  if(u.username||u.password||u.hash)fail('TRANSPORT_SCOPE');
  if(url.startsWith(ghPrefix)){
   if(m!=='GET'||opt.body!==undefined||!ghPaths.includes(url.slice(ghPrefix.length)))fail('TRANSPORT_SCOPE');
   const r=await fetcher(url,opt);
   if(url===ghPrefix+commentsPath(c)&&r?.ok===true&&r.headers?.get('link'))throw Error('T01_PROVIDER_PAGINATION');
   return r;
  }
  if(u.origin!=='https://api.cloudflare.com'||++cfCalls>58)fail('TRANSPORT_SCOPE');
  const now=clock(),day=new Date(now).toISOString().slice(0,10);
  let allowed=false;
  if(m==='GET'&&opt.body===undefined){
   if(url===cfPrefix+'/observability/usage/limit')allowed=true;
   if([cfPrefix+'/workers/workers',cfPrefix+'/d1/database'].includes(u.origin+u.pathname)&&params(u,[['page','1'],['per_page','100']]))allowed=true;
   if(u.origin+u.pathname===cfPrefix+'/workers/observability/usage'){
    const from=u.searchParams.get('from'),to=u.searchParams.get('to');
    allowed=params(u,[['from',from],['to',to]])&&from===String(Date.parse(day+'T00:00:00.000Z'))&&typeof to==='string'&&/^\d{13}$/.test(to)&&Number(to)<=now+1000&&Number(to)>=Number(from);
   }
   if(u.pathname==='/client/v4/zones'&&params(u,[['account.id',p.ACCOUNT],['page','1'],['per_page','50'],['type','full,partial,secondary,internal']]))allowed=true;
   // Only zone IDs proven by the scoped account list may be inspected.
   if(/^\/client\/v4\/zones\/[0-9a-f]{32}\/workers\/routes$/.test(u.pathname)&&!u.search&&zones.has(u.pathname.split('/')[4]))allowed=true;
  }else if(m==='POST'&&typeof opt.body==='string'){
   let b;try{b=JSON.parse(opt.body)}catch{fail('TRANSPORT_SCOPE')}
   if(url==='https://api.cloudflare.com/client/v4/graphql'){
    const v=b?.variables;
    if(b?.query===D1_QUERY&&same(Object.keys(b).sort(),['query','variables'])&&same(v,{accountTag:p.ACCOUNT,day}))allowed=true;
    if(b?.query===WORKER_QUERY&&same(Object.keys(b).sort(),['query','variables'])&&v?.accountTag===p.ACCOUNT&&v.start===day+'T00:00:00.000Z'&&iso(v.end)&&Date.parse(v.end)<=now+1000&&Date.parse(v.end)>Date.parse(v.start)&&same(Object.keys(v).sort(),['accountTag','end','start']))allowed=true;
   }
   if(url===cfPrefix+'/workers/observability/telemetry/query'&&b?.timeframe?.to-b?.timeframe?.from===60000&&b.timeframe.to<=now+1000&&b.timeframe.to>=now-30000&&same(b,p.telemetryQuery(b.timeframe.from,b.timeframe.to)))allowed=true;
  }
  if(!allowed)fail('TRANSPORT_SCOPE');
  const r=await fetcher(url,opt);
  if(u.pathname==='/client/v4/zones'&&r?.ok===true&&r.redirected===false){
   // clone: the original runner still performs its exact shape/completeness
   // validation; the transport adds a second per-zone scope restriction.
   const raw=await r.clone().text();if(Buffer.byteLength(raw)>4*1024*1024)fail('TRANSPORT_SCOPE');
   const z=JSON.parse(raw);
   if(z?.success===true&&Array.isArray(z.result)&&z.result.length<=50)for(const a of z.result)if(a?.account?.id===p.ACCOUNT&&/^[0-9a-f]{32}$/.test(a.id))zones.add(a.id);
  }
  return r;
 };
}
const QUOTA_CODES=['CONFIG','UNAVAILABLE','ACCESS_DENIED','RATE_LIMIT','HTTP_ERROR','INVALID_RESPONSE','GRAPHQL_ERROR','NO_DATA','UNKNOWN','RESERVE'].map(x=>'ZS_APP_STAGE_QUOTA_PREFLIGHT_'+x);
const PROVIDER_CODES=['SCOPE','SQL_SPLIT','FIXTURE','ARTIFACT','RATE_LIMIT','ACCESS','HTTP_NO_RETRY','RESPONSE_LIMIT','RESULT_UNKNOWN_NO_RETRY','PROVIDER_ACK_NO_RETRY','ZONE_READ','ZONE_INVENTORY','ROUTE_PRESENT_OR_UNKNOWN','MAIN_MOVED','PAGINATION','INVENTORY','WORKER_QUOTA_UNPROVEN','QUOTA_OR_PLAN','LOG_QUOTA','LOG_RESERVE','RESOURCE_EXISTS_OR_CAP','TRACE_WINDOW','TELEMETRY_PREFLIGHT'].map(x=>'T01_PROVIDER_'+x);
const DIAG_CODES=['OWNER_SCOPE','EVENT','PREVIOUS_RUN','MANUAL_ATTEMPT','RUN_PROOF','RUN_INVENTORY','RUN_REPEAT','COMMENT_INVENTORY','COMMENT_REPEAT','PERMIT','TRANSPORT_SCOPE','ARTIFACT_DIGEST','SOURCE','MUTATION_REFUSED','RESULT'].map(x=>'T01_DIAG_'+x);
function classify(err){return [...QUOTA_CODES,...PROVIDER_CODES,...DIAG_CODES].includes(err?.message)?err.message:'T01_DIAG_UNCLASSIFIED';}
async function diagnose({c,artifact,root,runtime,fetcher=fetch,clock=Date.now,proveCurrent,quota,workerQuota,emit=()=>{}}){
 const forbidden=()=>fail('MUTATION_REFUSED');
 const result=await p.runProvider({c,artifact,root,runtime,fetcher:readTransport(c,fetcher,clock),clock,proveCurrent,quota,workerQuota,proxyFactory:forbidden,runner:{runIsolated:forbidden},emit,diagnosticPermit:async({gh})=>{
  const run=await gh('actions/runs/'+c.runId),prior=await gh(runsPath('issue_comment'));
  const old=await gh('actions/runs/'+OLD_RUN),manual=await gh(runsPath('workflow_dispatch'));
  verifyPermit(c,await gh('issues/comments/'+c.permit),run,prior,old,manual,await gh(commentsPath(c)),clock());
 }});
 if(result?.readOnly!==true||result.preflightPass!==true)fail('RESULT');
 return result;
}
module.exports={WORKFLOW,OLD_SHA,OLD_RUN,OLD_PERMIT,MANUAL_SHA,MANUAL_PERMIT,DIAG_WORKFLOW_ID,title,runsPath,commentsPath,permitText,authorize,verifyPermit,readTransport,classify,diagnose,D1_QUERY,WORKER_QUERY};
if(require.main===module){
 let step='BOOT';
 const write=x=>{if(x.phase==='DIAGNOSTIC_STEP')step=x.name;console.log('T01_DIAG '+JSON.stringify(x));};
 (async()=>{
  const [root,runtime,artifactPath]=process.argv.slice(2).map(s=>path.resolve(s));
  step='OWNER_ENV';const e=process.env,c=authorize(e,JSON.parse(fs.readFileSync(e.GITHUB_EVENT_PATH,'utf8')));
  const current=(dir,expected)=>cp.execFileSync('git',['-C',dir,'rev-parse','HEAD'],{encoding:'utf8',timeout:15000,maxBuffer:4096}).trim()===expected;
  step='CANDIDATE_CHECKOUT';if(!current(root,p.CANDIDATE))fail('SOURCE');
  step='ARTIFACT_DIGEST';const raw=fs.readFileSync(artifactPath,'utf8');if(crypto.createHash('sha256').update(raw).digest('hex')!==e.T01_ARTIFACT_DIGEST)fail('ARTIFACT_DIGEST');
  step='HELPER_IMPORT';const quota=require(path.join(root,'scripts/d1-quota-preflight.cjs')).checkQuota,workerQuota=require(path.join(root,'scripts/shared-worker-analytics.cjs')).checkWorkerAnalytics;
  await diagnose({c,artifact:JSON.parse(raw),root,runtime,proveCurrent:async expected=>current(process.cwd(),expected),quota,workerQuota,emit:write});
 })().catch(e=>{console.error('T01_DIAG '+JSON.stringify({phase:'STOP_READ_ONLY',step,code:classify(e),retryAllowed:false,createAllowed:false}));process.exitCode=1;});
}

