'use strict';
// Offline-testable event and existing run proof. No dispatch or credential
// acquisition entry point. Must be bound to a protected first-use job.
const {PINNED_BUNDLE,CANDIDATE,REPO,REPO_ID,OWNER,ISSUE,ACCOUNT,NAME,DBNAME,WORKFLOW}=require('./t01-transfer-cold-provider.cjs');
const fifth=require('../t01-transfer-sixth-smoke/fifth-stop-proof.cjs'),prior=require('./seventh-stop-proof.cjs'),first=require('../t01-transfer-retained/old-stop-proof.cjs');
const OLD=prior.SEVEN,FIRST=first.OLD,DIAG=fifth.DIAG;
// Pin after the new application CI completes; empty deliberately fails closed.
const CI=Object.freeze({"422941697":52851094169,"425242742":52851094167,"426138355":52851094217,"426237963":52851094171,"428600337":52851094414,"442066211":52851094153,"473290311":52851094146,"474259135":52851094142});
const APP_BRANCH='q29-t01-tournament-document-capacity',APP_PR=1282,gb='https://api.github.com/repos/'+REPO+'/',sha=x=>/^[a-f0-9]{40}$/.test(x??''),secret=x=>typeof x==='string'&&/^\S{20,500}$/.test(x),fail=x=>{throw Error('T01_SMOKE_GATE_'+x)};
const command=m=>'Q29-T01-BUSINESS-DIAGNOSTIC-V1 main='+m+' candidate='+CANDIDATE+' stopped-run='+OLD.run+' worker='+NAME+' db='+DBNAME+' fixture-revision='+FIRST.candidate+' previous-version='+OLD.version+' delegate=dot isolated-fixture-seed=4 diagnostic-only=confirmed free-plan=confirmed';
const title=id=>'T01 business diagnostic '+id;
function authorize(e,event,now=Date.now()){
 const m=e.GITHUB_SHA,c=event?.comment,i=event?.issue,at=Date.parse(c?.created_at);
 if(!/^[a-f0-9]{64}$/.test(PINNED_BUNDLE??'')||now<OLD.end||e.GITHUB_ACTIONS!=='true'||e.RUNNER_ENVIRONMENT!=='github-hosted'||e.GITHUB_REPOSITORY!==REPO||e.GITHUB_REPOSITORY_ID!==String(REPO_ID)||e.GITHUB_ACTOR_ID!==String(OWNER)||e.GITHUB_EVENT_NAME!=='issue_comment'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_RUN_ATTEMPT!=='1'||e.GITHUB_JOB!=='execute'||e.GITHUB_WORKFLOW_REF!==REPO+'/'+WORKFLOW+'@refs/heads/main'||e.GITHUB_WORKFLOW_SHA!==m||!sha(m)||!/^\d+$/.test(e.GITHUB_RUN_ID??'')||Number(e.GITHUB_RUN_ID)<=OLD.run||e.ZS_ISOLATED_ACCOUNT_ID!==ACCOUNT||e.CLOUDFLARE_ACCOUNT_ID!==ACCOUNT||e.CLOUDFLARE_API_TOKEN!==e.ZS_ISOLATED_PROVISION_TOKEN||![e.GH_TOKEN,e.ZS_ISOLATED_PROVISION_TOKEN,e.ZS_ISOLATED_ANALYTICS_TOKEN].every(secret)||e.ZS_ISOLATED_PROVISION_TOKEN===e.ZS_ISOLATED_ANALYTICS_TOKEN)fail('ENV');
 if(event?.action!=='created'||event.repository?.id!==REPO_ID||event.repository?.full_name!==REPO||event.sender?.id!==OWNER||i?.number!==ISSUE||i.state!=='open'||i.pull_request!=null||c?.user?.id!==OWNER||c.author_association!=='OWNER'||c.body!==command(m)||!Number.isSafeInteger(c.id)||c.id<=OLD.permit||at<OLD.end||c.created_at!==c.updated_at||!Number.isFinite(at)||at>now||now-at>1800000)fail('PERMIT');
 return Object.freeze({mode:'actual',bundle:PINNED_BUNDLE,main:m,runId:e.GITHUB_RUN_ID,permit:String(c.id),created:c.created_at,gh:e.GH_TOKEN,cf:e.ZS_ISOLATED_PROVISION_TOKEN,ro:e.ZS_ISOLATED_ANALYTICS_TOKEN});
}
function appProof(pr,ci){
 if(pr?.number!==APP_PR||pr.state!=='open'||pr.draft!==true||pr.merged!==false||pr.head?.sha!==CANDIDATE||pr.head.ref!==APP_BRANCH||pr.head.repo?.id!==REPO_ID||pr.base?.ref!=='main'||pr.base.repo?.id!==REPO_ID)fail('APP_PR_MOVED');
 const rs=ci?.workflow_runs;if(Object.keys(CI).length!==8||!Array.isArray(rs)||ci.total_count!==rs.length||rs.length!==Object.keys(CI).length||new Set(rs.map(r=>r.workflow_id)).size!==rs.length||rs.some(r=>CI[r.workflow_id]!==r.id||r.head_sha!==CANDIDATE||r.head_branch!==APP_BRANCH||r.repository?.id!==REPO_ID||r.head_repository?.id!==REPO_ID||r.event!=='pull_request'||r.run_attempt!==1||r.status!=='completed'||r.conclusion!=='success'))fail('APP_CI');
 return true;
}
const verifyPriorLog=prior.verifyLog;
function verifyGate(c,{main,current,workflow,runs,comment,previous,jobs,diag,diagJobs,app,ci},now){
 const runMatch=(r,id,m,w,wid)=>r?.id===Number(id)&&(wid===undefined||r.workflow_id===wid)&&r.head_sha===m&&r.repository?.id===REPO_ID&&r.head_repository?.id===REPO_ID&&r.head_branch==='main'&&r.event==='issue_comment'&&r.run_attempt===1&&r.actor?.id===OWNER&&r.triggering_actor?.id===OWNER&&[w,w+'@main',w+'@refs/heads/main'].includes(r.path);
 if(main?.object?.sha!==c.main||workflow?.path!==WORKFLOW||workflow.state!=='active'||!runMatch(current,c.runId,c.main,WORKFLOW,workflow.id)||current.display_title!==title(c.permit)||current.status!=='in_progress'||current.conclusion!==null||!runMatch(previous,OLD.run,OLD.main,'.github/workflows/t01-transfer-seventh-smoke.yml',OLD.workflow)||previous.display_title!=='T01 transfer seventh PDF smoke '+OLD.permit||previous.status!=='completed'||previous.conclusion!=='failure'||jobs?.total_count!==2||jobs.jobs?.length!==2||jobs.jobs.some(j=>j.run_id!==OLD.run||j.status!=='completed')||!jobs.jobs.some(j=>j.id===OLD.offline&&j.name==='offline'&&j.conclusion==='success')||!jobs.jobs.some(j=>j.id===OLD.job&&j.name==='execute'&&j.conclusion==='failure'))fail('RUN_PROOF');
 if(!runMatch(diag,DIAG.run,DIAG.main,'.github/workflows/t01-transfer-fifth-diagnose.yml',DIAG.workflow)||diag.display_title!=='T01 fifth read only '+DIAG.permit||diag.status!=='completed'||diag.conclusion!=='success'||diagJobs?.total_count!==2||diagJobs.jobs?.length!==2||diagJobs.jobs.some(j=>j.run_id!==DIAG.run||j.status!=='completed'||j.conclusion!=='success')||!diagJobs.jobs.some(j=>j.id===DIAG.offline&&j.name==='offline')||!diagJobs.jobs.some(j=>j.id===DIAG.job&&j.name==='execute'))fail('DIAG_PROOF');
 if(comment?.id!==Number(c.permit)||comment.user?.id!==OWNER||comment.author_association!=='OWNER'||comment.issue_url!==gb+'issues/'+ISSUE||comment.body!==command(c.main)||comment.created_at!==c.created||comment.updated_at!==c.created||comment.minimized===true||now<Date.parse(c.created)||now-Date.parse(c.created)>1800000||!Array.isArray(runs?.workflow_runs)||runs.total_count!==runs.workflow_runs.length||runs.total_count>100||new Set(runs.workflow_runs.map(x=>x.id)).size!==runs.workflow_runs.length||runs.workflow_runs.some(x=>x.event!=='issue_comment'||x.workflow_id!==workflow.id||!sha(x.head_sha))||runs.workflow_runs.filter(x=>typeof x.display_title==='string'&&/^T01 business diagnostic [1-9][0-9]*$/.test(x.display_title)).length!==1||!runs.workflow_runs.some(x=>x.id===Number(c.runId)&&x.display_title===title(c.permit)))fail('SINGLE_USE');
 return appProof(app,ci);
}
function proofReader(c,loadOldJob){
 let old=false;
 return async({gh,now})=>{
  const read=async p=>gh(p);
  const proof={main:await read('git/ref/heads/main'),current:await read('actions/runs/'+c.runId),workflow:await read('actions/workflows/'+WORKFLOW.split('/').at(-1)),runs:await read('actions/workflows/'+WORKFLOW.split('/').at(-1)+'/runs?event=issue_comment&per_page=100'),comment:await read('issues/comments/'+c.permit),previous:await read('actions/runs/'+OLD.run),jobs:await read('actions/runs/'+OLD.run+'/jobs?filter=latest&per_page=100'),diag:await read('actions/runs/'+DIAG.run),diagJobs:await read('actions/runs/'+DIAG.run+'/jobs?filter=latest&per_page=100'),app:await read('pulls/'+APP_PR),ci:await read('actions/runs?event=pull_request&head_sha='+CANDIDATE+'&per_page=100')};
  verifyGate(c,proof,now);
  if(!old){const r=await loadOldJob(OLD.job);if(r?.requestedJobId!==OLD.job||!verifyPriorLog(r.content))fail('OLD_LOG');const d=await loadOldJob(DIAG.job);if(d?.requestedJobId!==DIAG.job||!fifth.diagLog(d.content))fail('DIAG_LOG');old=true;}
  return true;
 };
}
module.exports={OLD,DIAG,CI,command,title,authorize,appProof,verifyPriorLog,verifyGate,proofReader};
