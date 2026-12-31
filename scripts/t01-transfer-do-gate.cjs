'use strict';
// Gate only this isolated provider test; no application main or production.
const p=require('./t01-transfer-do-plan.cjs');
const {appProof}=require('./t01-transfer-business-eleventh/migration-gate.cjs');
const REPO='hitoriojisan52/zenryoku-smash-staging',RID=1459765623,OWNER=357278270,ISSUE=731,WORKFLOW='.github/workflows/t01-transfer-do-offline.yml',APP_PR=1311,PROVIDER_PR=1314,APPROVAL=8242820587;
const fail=x=>{throw Error('T01_DO_GATE_'+x+'_NO_RETRY')},sha=x=>/^[a-f0-9]{40}$/.test(x??''),token=x=>typeof x==='string'&&/^\S{20,500}$/.test(x);
const command=m=>'Q29-T01-DO-ISOLATED-V1 main='+m+' candidate='+p.CANDIDATE+' previous-version='+p.OLD_VERSION+' delegate=dot fixture-only=confirmed free-plan=confirmed';
const title=id=>'T01 DO isolated '+id;
function authorize(e,v,now=Date.now()){
 const m=e.GITHUB_SHA,c=v?.comment,i=v?.issue,at=Date.parse(c?.created_at);
 if(e.GITHUB_ACTIONS!=='true'||e.RUNNER_ENVIRONMENT!=='github-hosted'||e.GITHUB_REPOSITORY!==REPO||e.GITHUB_REPOSITORY_ID!==String(RID)||e.GITHUB_ACTOR_ID!==String(OWNER)||e.GITHUB_EVENT_NAME!=='issue_comment'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_RUN_ATTEMPT!=='1'||e.GITHUB_JOB!=='execute'||e.GITHUB_WORKFLOW_REF!==REPO+'/'+WORKFLOW+'@refs/heads/main'||e.GITHUB_WORKFLOW_SHA!==m||!sha(m)||!/^\d+$/.test(e.GITHUB_RUN_ID??'')||e.ZS_ISOLATED_ACCOUNT_ID!==p.ACCOUNT||e.CLOUDFLARE_ACCOUNT_ID!==p.ACCOUNT||e.CLOUDFLARE_API_TOKEN!==e.ZS_ISOLATED_PROVISION_TOKEN||![e.GH_TOKEN,e.ZS_ISOLATED_PROVISION_TOKEN,e.ZS_ISOLATED_ANALYTICS_TOKEN].every(token)||e.ZS_ISOLATED_PROVISION_TOKEN===e.ZS_ISOLATED_ANALYTICS_TOKEN)fail('ENV');
 if(v.action!=='created'||v.repository?.id!==RID||v.repository?.full_name!==REPO||v.sender?.id!==OWNER||i?.number!==ISSUE||i.state!=='open'||i.pull_request!=null||c?.user?.id!==OWNER||c.author_association!=='OWNER'||c.body!==command(m)||!Number.isSafeInteger(c.id)||c.id<=APPROVAL||c.created_at!==c.updated_at||!Number.isFinite(at)||at>now||now-at>1800000)fail('EVENT');
 return Object.freeze({main:m,runId:Number(e.GITHUB_RUN_ID),permit:c.id,created:c.created_at,gh:e.GH_TOKEN,cf:e.ZS_ISOLATED_PROVISION_TOKEN,ro:e.ZS_ISOLATED_ANALYTICS_TOKEN});
}
async function verifyGate(c,gh,now){
 const get=x=>gh(x),current=await get('git/ref/heads/main'),run=await get('actions/runs/'+c.runId),wf=await get('actions/workflows/'+WORKFLOW.split('/').at(-1)),jobs=await get('actions/runs/'+c.runId+'/jobs?filter=latest&per_page=100'),comment=await get('issues/comments/'+c.permit),approval=await get('issues/comments/'+APPROVAL),pr=await get('pulls/'+PROVIDER_PR),runs=await get('actions/workflows/'+WORKFLOW.split('/').at(-1)+'/runs?event=issue_comment&per_page=100');
 const okRun=run?.id===c.runId&&run.head_sha===c.main&&run.head_branch==='main'&&run.repository?.id===RID&&run.head_repository?.id===RID&&run.event==='issue_comment'&&run.actor?.id===OWNER&&run.triggering_actor?.id===OWNER&&run.run_attempt===1&&run.status==='in_progress'&&run.conclusion===null&&run.display_title===title(c.permit)&&run.workflow_id===wf?.id;
 if(current?.object?.sha!==c.main||!okRun||wf.path!==WORKFLOW||wf.state!=='active'||jobs?.total_count!==2||jobs.jobs?.length!==2||!jobs.jobs.some(j=>j.name==='offline'&&j.status==='completed'&&j.conclusion==='success'&&j.run_id===c.runId)||!jobs.jobs.some(j=>j.name==='execute'&&j.status==='in_progress'&&j.run_id===c.runId)||
 comment?.id!==c.permit||comment.user?.id!==OWNER||comment.author_association!=='OWNER'||comment.body!==command(c.main)||comment.created_at!==c.created||comment.updated_at!==c.created||comment.minimized===true||now< Date.parse(c.created)||now-Date.parse(c.created)>1800000||
 approval?.id!==APPROVAL||approval.user?.id!==OWNER||approval.author_association!=='OWNER'||approval.created_at!=='2026-12-31T03:17:58Z'||approval.updated_at!==approval.created_at||!approval.issue_url?.endsWith('/issues/1309')||!approval.body?.includes('Sentinel_13556907216c81918b9ac62af82efde5')||!approval.body?.includes('無料DO方式への変更・検証を承認する')||pr?.number!==PROVIDER_PR||pr.merged!==true||pr.merge_commit_sha!==c.main||pr.base?.ref!=='main'||pr.head?.repo?.id!==RID||!sha(pr.head.sha)||
 !Array.isArray(runs?.workflow_runs)||runs.total_count!==runs.workflow_runs.length||runs.total_count>100||runs.workflow_runs.filter(x=>typeof x.display_title==='string'&&/^T01 DO isolated [1-9][0-9]*$/.test(x.display_title)).length!==1||!runs.workflow_runs.some(x=>x.id===c.runId&&x.display_title===title(c.permit)))fail('PROOF');
 const ci=await get('actions/runs?event=pull_request&head_sha='+pr.head.sha+'&per_page=100'),rs=ci?.workflow_runs;
 if(!Array.isArray(rs)||ci.total_count!==rs.length||rs.length<3||new Set(rs.map(x=>x.workflow_id)).size!==rs.length||rs.some(r=>r.head_sha!==pr.head.sha||r.event!=='pull_request'||r.repository?.id!==RID||r.head_repository?.id!==RID||r.status!=='completed'||r.conclusion!=='success')||!rs.some(x=>x.workflow_id===wf.id))fail('PROVIDER_CI');
 const reviewBody='T01_DO_FINAL_INDEPENDENT_OK head='+pr.head.sha+' ci='+rs.map(x=>x.id).sort((a,b)=>a-b).join(',')+' P0=0 P1=0 P2=0 delegate=dot provider-only=true';
 const reviews=await get('issues/'+PROVIDER_PR+'/comments?per_page=100');
 if(!Array.isArray(reviews)||reviews.length>=100||reviews.filter(x=>x.body===reviewBody&&x.user?.id===OWNER&&x.author_association==='OWNER'&&x.created_at===x.updated_at&&Date.parse(x.created_at)<=now).length!==1)fail('REVIEW_RECEIPT');
 return appProof(await get('pulls/'+APP_PR),await get('actions/runs?event=pull_request&head_sha='+p.CANDIDATE+'&per_page=100'));
}
module.exports={REPO,RID,OWNER,ISSUE,WORKFLOW,command,title,authorize,verifyGate};
