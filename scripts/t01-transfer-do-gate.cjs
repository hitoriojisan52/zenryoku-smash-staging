'use strict';
// Gate only this isolated provider test; no application main or production.
const p=require('./t01-transfer-do-plan.cjs');
const {appProof}=require('./t01-transfer-business-eleventh/migration-gate.cjs');
const REPO='hitoriojisan52/zenryoku-smash-staging',RID=1459765623,OWNER=357278270,ISSUE=731,WORKFLOW='.github/workflows/t01-transfer-do-offline.yml',APP_PR=1311,APPROVAL=8242820587,RECOVERY_BRANCH='task/731-do-final-resume',PRIOR_RUN=52908629270,PRIOR_JOB=163800815016,PRIOR_OFFLINE=163800424556,PRIOR_PERMIT=8245283375,PRIOR_MAIN='b3b6565c3263d82ac0b268fab12a7582d0e4d482';
const fail=x=>{throw Error('T01_DO_GATE_'+x+'_NO_RETRY')},sha=x=>/^[a-f0-9]{40}$/.test(x??''),token=x=>typeof x==='string'&&/^\S{20,500}$/.test(x);
const prefix=m=>'Q29-T01-DO-ISOLATED-V7 retained-run=52908629270 main='+m+' candidate='+p.CANDIDATE+' previous-version=87157a9e-6e7a-41e5-8288-de1c74d3008a delegate=dot fixture-only=confirmed free-plan=confirmed';
const command=(m,planAt=Date.parse('2026-12-31T06:30:00Z'),requests=421,duration=28)=>prefix(m)+' observedAt='+planAt+' doRequests='+requests+' doDurationCeil='+duration;
function planEvidence(body,m,at,now){
 const x=/ observedAt=(\d{13}) doRequests=(\d{1,3}) doDurationCeil=(\d{1,4})$/.exec(body??'');
 if(!x)fail('PLAN_EVIDENCE');const [planAt,doRequests,doDuration]=x.slice(1).map(Number);
 if(body!==command(m,planAt,doRequests,doDuration)||!Number.isSafeInteger(at)||!Number.isSafeInteger(now)||planAt>at||at-planAt>300000||now-planAt>3600000||new Date(planAt).toISOString().slice(0,10)!==new Date(now).toISOString().slice(0,10)||doRequests<415||doRequests>470||doDuration<21||doDuration>1000)fail('PLAN_EVIDENCE');
 return {planAt,doRequests,doDuration};
}
function refreshCommand(c,at,requests,duration){
 return 'T01-DO-PLAN-REFRESH run='+c.runId+' main='+c.main+' delegate=dot free-plan=confirmed observedAt='+at+' doRequests='+requests+' doDurationCeil='+duration;
}
function verifyRefresh(c,comments,prior,now){
 if(!Array.isArray(comments)||comments.length>=100)fail('PLAN_REFRESH_LIST');
 const chosen=comments.filter(x=>typeof x.body==='string'&&x.body.startsWith('T01-DO-PLAN-REFRESH run='+c.runId+' main='+c.main+' '));
 if(chosen.length===0)return prior;
 if(chosen.length!==1)fail('PLAN_REFRESH_DUPLICATE');
 const x=chosen[0],m=/ observedAt=(\d{13}) doRequests=(\d{1,3}) doDurationCeil=(\d{1,4})$/.exec(x.body),created=Date.parse(x.created_at);
 if(!m||x.user?.id!==OWNER||x.author_association!=='OWNER'||x.created_at!==x.updated_at||!Number.isSafeInteger(created)||created>now)fail('PLAN_REFRESH');
 const [at,requests,duration]=m.slice(1).map(Number);
 if(x.body!==refreshCommand(c,at,requests,duration)||at<c.planAt||created<at||created-at>300000||now-at>3600000||new Date(at).toISOString().slice(0,10)!==new Date(now).toISOString().slice(0,10)||requests<c.doRequests||requests>500||duration<c.doDuration||duration>1000)fail('PLAN_REFRESH_EVIDENCE');
 return {at,requests,duration};
}
const title=id=>'T01 DO final resume isolated '+id;
function authorize(e,v,now=Date.now()){
 const m=e.GITHUB_SHA,c=v?.comment,i=v?.issue,at=Date.parse(c?.created_at);
 if(e.GITHUB_ACTIONS!=='true'||e.RUNNER_ENVIRONMENT!=='github-hosted'||e.GITHUB_REPOSITORY!==REPO||e.GITHUB_REPOSITORY_ID!==String(RID)||e.GITHUB_ACTOR_ID!==String(OWNER)||e.GITHUB_EVENT_NAME!=='issue_comment'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_RUN_ATTEMPT!=='1'||e.GITHUB_JOB!=='execute'||e.GITHUB_WORKFLOW_REF!==REPO+'/'+WORKFLOW+'@refs/heads/main'||e.GITHUB_WORKFLOW_SHA!==m||!sha(m)||!/^\d+$/.test(e.GITHUB_RUN_ID??'')||e.ZS_ISOLATED_ACCOUNT_ID!==p.ACCOUNT||e.CLOUDFLARE_ACCOUNT_ID!==p.ACCOUNT||e.CLOUDFLARE_API_TOKEN!==e.ZS_ISOLATED_PROVISION_TOKEN||![e.GH_TOKEN,e.ZS_ISOLATED_PROVISION_TOKEN,e.ZS_ISOLATED_ANALYTICS_TOKEN].every(token)||e.ZS_ISOLATED_PROVISION_TOKEN===e.ZS_ISOLATED_ANALYTICS_TOKEN)fail('ENV');
 if(v.action!=='created'||v.repository?.id!==RID||v.repository?.full_name!==REPO||v.sender?.id!==OWNER||i?.number!==ISSUE||i.state!=='open'||i.pull_request!=null||c?.user?.id!==OWNER||c.author_association!=='OWNER'||!Number.isSafeInteger(c.id)||c.id<=PRIOR_PERMIT||c.created_at!==c.updated_at||!Number.isFinite(at)||at>now||now-at>1800000)fail('EVENT');
 const evidence=planEvidence(c.body,m,at,now);
 return Object.freeze({...evidence,main:m,runId:Number(e.GITHUB_RUN_ID),permit:c.id,created:c.created_at,gh:e.GH_TOKEN,cf:e.ZS_ISOLATED_PROVISION_TOKEN,ro:e.ZS_ISOLATED_ANALYTICS_TOKEN});
}
async function verifyGate(c,gh,now,verifiedAt=null){
 const get=x=>gh(x),current=await get('git/ref/heads/main'),run=await get('actions/runs/'+c.runId),wf=await get('actions/workflows/'+WORKFLOW.split('/').at(-1)),jobs=await get('actions/runs/'+c.runId+'/jobs?filter=latest&per_page=100'),comment=await get('issues/comments/'+c.permit),approval=await get('issues/comments/'+APPROVAL),prList=await get('pulls?state=closed&head=hitoriojisan52:'+RECOVERY_BRANCH+'&base=main&per_page=100'),runs=await get('actions/workflows/'+WORKFLOW.split('/').at(-1)+'/runs?event=issue_comment&per_page=100');
 if(!Array.isArray(prList)||prList.length!==1||!Number.isSafeInteger(prList[0]?.number))fail('PROVIDER_PR');
 const pr=await get('pulls/'+prList[0].number),previous=await get('actions/runs/'+PRIOR_RUN),previousJobs=await get('actions/runs/'+PRIOR_RUN+'/jobs?filter=latest&per_page=100');
 if(previous?.id!==PRIOR_RUN||previous.head_sha!==PRIOR_MAIN||previous.workflow_id!==wf?.id||previous.display_title!=='T01 DO remaining isolated '+PRIOR_PERMIT||previous.status!=='completed'||previous.conclusion!=='failure'||previous.event!=='issue_comment'||previous.run_attempt!==1||previousJobs?.total_count!==2||previousJobs.jobs?.length!==2||!previousJobs.jobs.some(j=>j.id===PRIOR_OFFLINE&&j.name==='offline'&&j.status==='completed'&&j.conclusion==='success')||!previousJobs.jobs.some(j=>j.id===PRIOR_JOB&&j.name==='execute'&&j.status==='completed'&&j.conclusion==='failure'))fail('PRIOR_PREFLIGHT_PROOF');
 const okRun=run?.id===c.runId&&run.head_sha===c.main&&run.head_branch==='main'&&run.repository?.id===RID&&run.head_repository?.id===RID&&run.event==='issue_comment'&&run.actor?.id===OWNER&&run.triggering_actor?.id===OWNER&&run.run_attempt===1&&run.status==='in_progress'&&run.conclusion===null&&run.display_title===title(c.permit)&&run.workflow_id===wf?.id;
 if(current?.object?.sha!==c.main||!okRun||wf.path!==WORKFLOW||wf.state!=='active'||jobs?.total_count!==2||jobs.jobs?.length!==2||!jobs.jobs.some(j=>j.name==='offline'&&j.status==='completed'&&j.conclusion==='success'&&j.run_id===c.runId)||!jobs.jobs.some(j=>j.name==='execute'&&j.status==='in_progress'&&j.run_id===c.runId)||
 comment?.id!==c.permit||comment.user?.id!==OWNER||comment.author_association!=='OWNER'||comment.body!==command(c.main,c.planAt,c.doRequests,c.doDuration)||comment.created_at!==c.created||comment.updated_at!==c.created||comment.minimized===true||now< Date.parse(c.created)||(verifiedAt===null?now-Date.parse(c.created)>1800000:!Number.isSafeInteger(verifiedAt)||verifiedAt<Date.parse(c.created)||verifiedAt-Date.parse(c.created)>1800000||now<verifiedAt||now-verifiedAt>5400000)||
 approval?.id!==APPROVAL||approval.user?.id!==OWNER||approval.author_association!=='OWNER'||approval.created_at!=='2026-12-31T03:17:58Z'||approval.updated_at!==approval.created_at||!approval.issue_url?.endsWith('/issues/1309')||!approval.body?.includes('Sentinel_13556907216c81918b9ac62af82efde5')||!approval.body?.includes('無料DO方式への変更・検証を承認する')||pr?.number!==prList[0].number||pr.head?.ref!==RECOVERY_BRANCH||pr.merged!==true||pr.merge_commit_sha!==c.main||pr.base?.ref!=='main'||pr.head?.repo?.id!==RID||!sha(pr.head.sha)||
 !Array.isArray(runs?.workflow_runs)||runs.total_count!==runs.workflow_runs.length||runs.total_count>100||runs.workflow_runs.filter(x=>typeof x.display_title==='string'&&/^T01 DO (?:corrected |existing-metrics |retained |propagated |remaining |final resume )?isolated [1-9][0-9]*$/.test(x.display_title)).length!==7||!runs.workflow_runs.some(x=>x.id===52897774533&&x.display_title==='T01 DO isolated 8243610663'&&x.status==='completed'&&x.conclusion==='failure')||!runs.workflow_runs.some(x=>x.id===52899932864&&x.display_title==='T01 DO corrected isolated 8243941025'&&x.status==='completed'&&x.conclusion==='failure')||!runs.workflow_runs.some(x=>x.id===52901456098&&x.display_title==='T01 DO existing-metrics isolated 8244173421'&&x.status==='completed'&&x.conclusion==='failure')||!runs.workflow_runs.some(x=>x.id===52903582375&&x.display_title==='T01 DO retained isolated 8244500262'&&x.status==='completed'&&x.conclusion==='failure')||!runs.workflow_runs.some(x=>x.id===52905920303&&x.display_title==='T01 DO propagated isolated 8244868569'&&x.status==='completed'&&x.conclusion==='success')||!runs.workflow_runs.some(x=>x.id===PRIOR_RUN&&x.display_title==='T01 DO remaining isolated '+PRIOR_PERMIT&&x.status==='completed'&&x.conclusion==='failure')||!runs.workflow_runs.some(x=>x.id===c.runId&&x.display_title===title(c.permit)))fail('PROOF');
 const ci=await get('actions/runs?event=pull_request&head_sha='+pr.head.sha+'&per_page=100'),rs=ci?.workflow_runs;
 if(!Array.isArray(rs)||ci.total_count!==rs.length||rs.length<3||new Set(rs.map(x=>x.workflow_id)).size!==rs.length||rs.some(r=>r.head_sha!==pr.head.sha||r.event!=='pull_request'||r.repository?.id!==RID||r.head_repository?.id!==RID||r.status!=='completed'||r.conclusion!=='success')||!rs.some(x=>x.workflow_id===wf.id))fail('PROVIDER_CI');
 const reviewBody='T01_DO_FINAL_INDEPENDENT_OK head='+pr.head.sha+' ci='+rs.map(x=>x.id).sort((a,b)=>a-b).join(',')+' P0=0 P1=0 P2=0 delegate=dot provider-only=true';
 const reviews=await get('issues/'+pr.number+'/comments?per_page=100');
 if(!Array.isArray(reviews)||reviews.length>=100||reviews.filter(x=>x.body===reviewBody&&x.user?.id===OWNER&&x.author_association==='OWNER'&&x.created_at===x.updated_at&&Date.parse(x.created_at)<=now).length!==1)fail('REVIEW_RECEIPT');
 return appProof(await get('pulls/'+APP_PR),await get('actions/runs?event=pull_request&head_sha='+p.CANDIDATE+'&per_page=100'));
}
module.exports={REPO,RID,OWNER,ISSUE,WORKFLOW,RECOVERY_BRANCH,PRIOR_RUN,PRIOR_PERMIT,planEvidence,refreshCommand,verifyRefresh,command,title,authorize,verifyGate};
