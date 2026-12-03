'use strict';
// Receipt closure: only the designated one-time stage activation may follow
// the witnessed flag-off GAS and Worker rollouts. GitHub metadata is read-only;
// the existing signed GAS probe, exact D1 inventory, budget and live target
// gates remain mandatory. Never execute a receipt operation here.
const repo='hitoriojisan52/zenryoku-smash-staging';
const path='.github/workflows/app-native-business-stage.yml';
const branch='fix/receipt-legacy-close-activation-20261203';
const flag='20261203-receipt-legacy-close-approved';
const gas={id:47037902148,sha:'626e227f68ae1a1cdc2f8a7702f57670230c9e7a',workflow:429095272,path:'.github/workflows/native-receipt-helper.yml',jobs:{check:'success',commitment:'success','provision-or-update':'success'},action:'provision-or-update',steps:['Create only the approved standalone receipt helper']};
const worker={id:47041979657,sha:'fddfbfbecba519544498da022c77b60d458e2d9e',workflow:428600337,path,jobs:{'offline-safety':'success','quota-preflight':'skipped','receipt-discovery-key':'skipped','receipt-discovery':'skipped','manual-new-business-stage-only':'success'},action:'manual-new-business-stage-only',steps:['Verify current main before any remote action','Verify current D1 daily reserve before ordinary stage update','Dedicated approved stage action']};
const fail=()=>{throw Error('ZS_APP_STAGE_RECEIPT_CLOSE_ROLLOUT_NOT_PROVEN');};
const id=x=>typeof x==='string'&&/^[1-9][0-9]{0,14}$/.test(x);
const sha=x=>typeof x==='string'&&/^[0-9a-f]{40}$/.test(x);
const proofValue=env=>env.GITHUB_SHA+':'+env.GITHUB_RUN_ID;
function scopeAllowed(env){
 return env.GITHUB_REPOSITORY===repo&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW_REF===repo+'/'+path+'@refs/heads/main'&&id(env.GITHUB_RUN_ID)&&env.GITHUB_RUN_ID!==String(worker.id)&&sha(env.GITHUB_SHA)&&env.GITHUB_SHA!==worker.sha&&env.ZS_APP_STAGE_MODE==='update-schedule'&&env.ZS_APP_STAGE_RECEIPT_LEGACY_CLOSE===flag;
}
function sourceMatches(run,source){
 return run?.id===source.id&&run.head_sha===source.sha&&run.workflow_id===source.workflow&&run.path===source.path&&run.repository?.full_name===repo&&run.head_branch==='main'&&run.event==='push'&&run.run_attempt===1&&run.status==='completed'&&run.conclusion==='success';
}
function verifiedSource(run,jobs,source){
 if(!sourceMatches(run,source)||!Array.isArray(jobs?.jobs)||jobs.total_count!==jobs.jobs.length||jobs.jobs.length!==Object.keys(source.jobs).length||new Set(jobs.jobs.map(x=>x?.name)).size!==jobs.jobs.length||jobs.jobs.some(x=>!Object.hasOwn(source.jobs,x?.name)||x.run_id!==source.id||x.status!=='completed'||x.conclusion!==source.jobs[x.name]))fail();
 const action=jobs.jobs.find(x=>x.name===source.action);
 if(!Array.isArray(action?.steps))fail();
 const numbers=source.steps.map(name=>{const s=action.steps.filter(x=>x.name===name);if(s.length!==1||s[0].status!=='completed'||s[0].conclusion!=='success'||!Number.isSafeInteger(s[0].number))fail();return s[0].number;});
 if(numbers.some((n,i)=>i>0&&n<=numbers[i-1]))fail();
 return true;
}
async function verifyCloseRollout(env,{fetcher=fetch,token=env.GH_TOKEN}={}){
 if(!scopeAllowed(env)||env.ZS_APP_STAGE_RECEIPT_CLOSE_ROLLOUT_PROOF||typeof token!=='string'||!/^[^\s]{20,500}$/.test(token))fail();
 const root='https://api.github.com/repos/'+repo+'/';
 async function get(p){let r;try{r=await fetcher(root+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'},signal:AbortSignal.timeout(15000)});if(r?.ok!==true||r.redirected!==false||r.headers?.get('link'))fail();return await r.json();}catch{fail();}}
 const prs=await get('pulls?state=closed&head=hitoriojisan52:'+branch+'&base=main&per_page=10');
 if(!Array.isArray(prs)||prs.length!==1)fail();
 const pr=prs[0];if(pr?.state!=='closed'||typeof pr.merged_at!=='string'||!Number.isFinite(Date.parse(pr.merged_at))||pr.merge_commit_sha!==env.GITHUB_SHA||pr.base?.ref!=='main'||pr.base?.repo?.full_name!==repo||pr.head?.ref!==branch||pr.head?.repo?.full_name!==repo)fail();
 const priorGas=await get('actions/runs/'+gas.id);
 verifiedSource(priorGas,await get('actions/runs/'+gas.id+'/jobs?filter=latest&per_page=100'),gas);
 const priorWorker=await get('actions/runs/'+worker.id);
 verifiedSource(priorWorker,await get('actions/runs/'+worker.id+'/jobs?filter=latest&per_page=100'),worker);
 if(typeof priorWorker.created_at!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(priorWorker.created_at)||!Number.isFinite(Date.parse(priorWorker.created_at)))fail();
 const diff=await get('compare/'+worker.sha+'...'+env.GITHUB_SHA);
 if(diff?.status!=='ahead'||diff.base_commit?.sha!==worker.sha||diff.merge_base_commit?.sha!==worker.sha||diff.behind_by!==0||!Number.isSafeInteger(diff.ahead_by)||diff.ahead_by<1||diff.ahead_by>50||diff.total_commits!==diff.ahead_by||!Array.isArray(diff.commits)||diff.commits.length!==diff.ahead_by||diff.commits.at(-1)?.sha!==env.GITHUB_SHA)fail();
 // No intervening stage deployment attempt, no repeat push or rerun.
 const interval=await get('actions/workflows/'+worker.workflow+'/runs?branch=main&created='+encodeURIComponent('>='+priorWorker.created_at)+'&per_page=100');
 if(interval?.total_count!==2||!Array.isArray(interval.workflow_runs)||interval.workflow_runs.length!==2||!interval.workflow_runs.some(r=>sourceMatches(r,worker)))fail();
 const current=interval.workflow_runs.find(r=>String(r?.id)===env.GITHUB_RUN_ID);
 if(!current||current.id===worker.id||current.workflow_id!==worker.workflow||current.path!==path||current.repository?.full_name!==repo||current.head_sha!==env.GITHUB_SHA||current.head_branch!=='main'||current.event!=='push'||current.run_attempt!==1||current.status!=='in_progress'||current.conclusion!==null)fail();
 return proofValue(env);
}
function hasCloseRolloutProof(env){return scopeAllowed(env)&&env.ZS_APP_STAGE_RECEIPT_CLOSE_ROLLOUT_PROOF===proofValue(env);}
if(require.main===module)(async()=>{const proof=await verifyCloseRollout(process.env);const file=process.env.GITHUB_ENV;if(typeof file!=='string'||!file)fail();require('node:fs').appendFileSync(file,'ZS_APP_STAGE_RECEIPT_CLOSE_ROLLOUT_PROOF='+proof+'\n');console.log('ZS_APP_STAGE_RECEIPT_CLOSE_ROLLOUT_PROVEN: exact prior GAS/Worker deploy jobs succeeded; live signed probe and schema/quota gates still mandatory');})().catch(()=>{console.error('ZS_APP_STAGE_RECEIPT_CLOSE_ROLLOUT_NOT_PROVEN');process.exitCode=1;});
module.exports={verifyCloseRollout,hasCloseRolloutProof};
