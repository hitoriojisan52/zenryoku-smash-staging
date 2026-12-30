'use strict';
// Offline-testable event and existing run proof. No dispatch or credential
// acquisition entry point. Must be bound to a protected first-use job.
const {CANDIDATE,REPO,REPO_ID,OWNER,ISSUE,ACCOUNT,NAME,DBNAME,WORKFLOW}=require('./t01-transfer-provider-first-use.cjs');
const OLD=Object.freeze({run:52810044389,job:163469479858,offline:163469145865,main:'80c4073311aeb61d55c4bcb1c0c8542056f4d9c9',workflow:'.github/workflows/t01-provider-retained-auth.yml',worker:'74e310512aef4b43bf81dfc7b33de646',db:'ab6aa637-0fe1-49c2-88d5-b4eedd632548',version:'138707c5-47ba-47a8-9445-30ba0e346e2b',deployment:'e5435c41-40b3-42f5-9332-d488fb7a4c72',notBefore:Date.parse('2026-12-30T18:27:00Z')});
const CI=Object.freeze({"422941697":52821828479,"425242742":52821828453,"426138355":52821828163,"426237963":52821828192,"428600337":52821828160,"442066211":52821828188,"473290311":52821828400,"474259135":52821828297});
const APP_BRANCH='q29-t01-tournament-document-capacity',APP_PR=1282,gb='https://api.github.com/repos/'+REPO+'/',sha=x=>/^[a-f0-9]{40}$/.test(x??''),secret=x=>typeof x==='string'&&/^\S{20,500}$/.test(x),fail=x=>{throw Error('T01_SMOKE_GATE_'+x)};
const command=m=>'Q29-T01-TRANSFER-PDF-SMOKE-V1 main='+m+' candidate='+CANDIDATE+' stopped-run='+OLD.run+' worker='+NAME+' db='+DBNAME+' delegate=dot free-plan=confirmed';
const title=id=>'T01 transfer PDF smoke '+id;
function authorize(e,event,now=Date.now()){
 const m=e.GITHUB_SHA,c=event?.comment,i=event?.issue,at=Date.parse(c?.created_at);
 if(now<OLD.notBefore||e.GITHUB_ACTIONS!=='true'||e.RUNNER_ENVIRONMENT!=='github-hosted'||e.GITHUB_REPOSITORY!==REPO||e.GITHUB_REPOSITORY_ID!==String(REPO_ID)||e.GITHUB_ACTOR_ID!==String(OWNER)||e.GITHUB_EVENT_NAME!=='issue_comment'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_RUN_ATTEMPT!=='1'||e.GITHUB_JOB!=='execute'||e.GITHUB_WORKFLOW_REF!==REPO+'/'+WORKFLOW+'@refs/heads/main'||e.GITHUB_WORKFLOW_SHA!==m||!sha(m)||!/^\d+$/.test(e.GITHUB_RUN_ID??'')||Number(e.GITHUB_RUN_ID)<=OLD.run||e.ZS_ISOLATED_ACCOUNT_ID!==ACCOUNT||e.CLOUDFLARE_ACCOUNT_ID!==ACCOUNT||e.CLOUDFLARE_API_TOKEN!==e.ZS_ISOLATED_PROVISION_TOKEN||![e.GH_TOKEN,e.ZS_ISOLATED_PROVISION_TOKEN,e.ZS_ISOLATED_ANALYTICS_TOKEN].every(secret)||e.ZS_ISOLATED_PROVISION_TOKEN===e.ZS_ISOLATED_ANALYTICS_TOKEN)fail('ENV');
 if(event?.action!=='created'||event.repository?.id!==REPO_ID||event.repository?.full_name!==REPO||event.sender?.id!==OWNER||i?.number!==ISSUE||i.state!=='open'||i.pull_request!=null||c?.user?.id!==OWNER||c.author_association!=='OWNER'||c.body!==command(m)||!Number.isSafeInteger(c.id)||c.id<=0||c.created_at!==c.updated_at||!Number.isFinite(at)||at>now||now-at>1800000)fail('PERMIT');
 return Object.freeze({mode:'actual',main:m,runId:e.GITHUB_RUN_ID,permit:String(c.id),created:c.created_at,gh:e.GH_TOKEN,cf:e.ZS_ISOLATED_PROVISION_TOKEN,ro:e.ZS_ISOLATED_ANALYTICS_TOKEN});
}
function appProof(pr,ci){
 if(pr?.number!==APP_PR||pr.state!=='open'||pr.draft!==true||pr.merged!==false||pr.head?.sha!==CANDIDATE||pr.head.ref!==APP_BRANCH||pr.head.repo?.id!==REPO_ID||pr.base?.ref!=='main'||pr.base.repo?.id!==REPO_ID)fail('APP_PR_MOVED');
 const rs=ci?.workflow_runs;if(!Array.isArray(rs)||ci.total_count!==rs.length||rs.length!==Object.keys(CI).length||new Set(rs.map(r=>r.workflow_id)).size!==rs.length||rs.some(r=>CI[r.workflow_id]!==r.id||r.head_sha!==CANDIDATE||r.head_branch!==APP_BRANCH||r.repository?.id!==REPO_ID||r.head_repository?.id!==REPO_ID||r.event!=='pull_request'||r.run_attempt!==1||r.status!=='completed'||r.conclusion!=='success'))fail('APP_CI');
 return true;
}
function verifyPriorLog(log){
 if(typeof log!=='string'||Buffer.byteLength(log)>2*1024*1024)fail('OLD_LOG_SIZE');
 const events=log.split(/\r?\n/).map(x=>x.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z /,'')).filter(x=>x.startsWith('T01_RETAINED ')).map(x=>JSON.parse(x.slice(13)));
 const phases=key=>events.filter(x=>x.phase===key),one=key=>{const x=phases(key);if(x.length!==1)fail('OLD_PHASE');return x[0];};
 const ready=one('READY_PRIVATE'),stop=one('RUNNER_STOP'),stop2=one('STOP_NO_RETRY'),trace=phases('TRACE'),dis=phases('RUNNER_STAGE').filter(x=>x.name==='APP_DISPATCH_INTENT'),res=phases('RUNNER_STAGE').filter(x=>x.name==='APP_RESPONSE');
 if(ready.workerId!==OLD.worker||ready.databaseId!==OLD.db||ready.version!==OLD.version||ready.deployment!==OLD.deployment||dis.length!==13||res.length!==13||dis.some((x,i)=>x.number!==i+1)||res.some((x,i)=>x.number!==i+1||x.status!==200||x.tracePresent!==true)||trace.length!==2||trace[0].path!=='/d1-app/v1/auth/liff/challenge'||trace[0].cpuMs!==7||trace[1].path!=='/d1-app/v1/tournament-entry/tournament'||trace[1].cpuMs!==75||trace.some(x=>x.version!==OLD.version||x.status!==200)||stop.dispatches!==13||stop.snapshots!==2||stop.retryAllowed!==false||stop2.retryAllowed!==false||events.at(-1)!==stop2)fail('OLD_STOP');
 return true;
}
function verifyGate(c,{main,current,workflow,runs,comment,previous,jobs,app,ci},now){
 const runMatch=(r,id,m,w,wid)=>r?.id===Number(id)&&(wid===undefined||r.workflow_id===wid)&&r.head_sha===m&&r.repository?.id===REPO_ID&&r.head_repository?.id===REPO_ID&&r.head_branch==='main'&&r.event==='issue_comment'&&r.run_attempt===1&&r.actor?.id===OWNER&&r.triggering_actor?.id===OWNER&&[w,w+'@main',w+'@refs/heads/main'].includes(r.path);
 if(main?.object?.sha!==c.main||workflow?.path!==WORKFLOW||workflow.state!=='active'||!runMatch(current,c.runId,c.main,WORKFLOW,workflow.id)||current.display_title!==title(c.permit)||current.status!=='in_progress'||current.conclusion!==null||!runMatch(previous,OLD.run,OLD.main,OLD.workflow)||previous.status!=='completed'||previous.conclusion!=='failure'||jobs?.total_count!==2||jobs.jobs?.length!==2||jobs.jobs.some(j=>j.run_id!==OLD.run||j.status!=='completed')||!jobs.jobs.some(j=>j.id===OLD.offline&&j.name==='offline'&&j.conclusion==='success')||!jobs.jobs.some(j=>j.id===OLD.job&&j.name==='execute'&&j.conclusion==='failure'))fail('RUN_PROOF');
 if(comment?.id!==Number(c.permit)||comment.user?.id!==OWNER||comment.author_association!=='OWNER'||comment.issue_url!==gb+'issues/'+ISSUE||comment.body!==command(c.main)||comment.created_at!==c.created||comment.updated_at!==c.created||comment.minimized===true||now<Date.parse(c.created)||now-Date.parse(c.created)>1800000||!Array.isArray(runs?.workflow_runs)||runs.total_count!==runs.workflow_runs.length||runs.total_count>100||new Set(runs.workflow_runs.map(x=>x.id)).size!==runs.workflow_runs.length||runs.workflow_runs.some(x=>x.event!=='issue_comment'||x.workflow_id!==workflow.id||!sha(x.head_sha))||runs.workflow_runs.filter(x=>x.display_title?.startsWith('T01 transfer PDF smoke ')).length!==1||!runs.workflow_runs.some(x=>x.id===Number(c.runId)&&x.display_title===title(c.permit)))fail('SINGLE_USE');
 return appProof(app,ci);
}
function proofReader(c,loadOldJob){
 let old=false;
 return async({gh,now})=>{
  const read=async p=>gh(p);
  const proof={main:await read('git/ref/heads/main'),current:await read('actions/runs/'+c.runId),workflow:await read('actions/workflows/'+WORKFLOW.split('/').at(-1)),runs:await read('actions/workflows/'+WORKFLOW.split('/').at(-1)+'/runs?event=issue_comment&per_page=100'),comment:await read('issues/comments/'+c.permit),previous:await read('actions/runs/'+OLD.run),jobs:await read('actions/runs/'+OLD.run+'/jobs?filter=latest&per_page=100'),app:await read('pulls/'+APP_PR),ci:await read('actions/runs?event=pull_request&head_sha='+CANDIDATE+'&per_page=100')};
  verifyGate(c,proof,now);
  if(!old){const r=await loadOldJob(OLD.job);if(r?.requestedJobId!==OLD.job||!verifyPriorLog(r.content))fail('OLD_LOG');old=true;}
  return true;
 };
}
module.exports={OLD,CI,command,title,authorize,appProof,verifyPriorLog,verifyGate,proofReader};
