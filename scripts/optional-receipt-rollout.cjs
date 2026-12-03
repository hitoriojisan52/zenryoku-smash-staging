'use strict';
// Read-only predecessor proof for the separate, first-time activation PR.
// Immutable source: actual successful #874 flag-off Worker run 47082973543.
// Never use env/user input as the pin. The separate first-time activation
// still requires exact current merge/run, quota and all live witnesses.
const pinnedSource=Object.freeze({id:47082973543,sha:'d22be35f283c759b06881958e7d28643ed53c428'});
const repo='hitoriojisan52/zenryoku-smash-staging';
const path='.github/workflows/app-native-business-stage.yml';
const workflowId=428600337;
const sourceBranch='feat/optional-receipt-20261203';
const activationBranch='fix/optional-receipt-activation-20261203';
const flag='20261203-optional-receipt-approved';
const fail=()=>{throw Error('ZS_APP_STAGE_OPTIONAL_RECEIPT_ROLLOUT_NOT_PROVEN');};
const id=x=>typeof x==='string'&&/^[1-9][0-9]{0,14}$/.test(x);
const sha=x=>typeof x==='string'&&/^[0-9a-f]{40}$/.test(x);
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(x)&&Number.isFinite(Date.parse(x));
const jobsExpected={'offline-safety':'success','quota-preflight':'skipped','receipt-discovery-key':'skipped','receipt-discovery':'skipped','manual-new-business-stage-only':'success'};
const stepsExpected=['Verify current main before any remote action','Verify current D1 daily reserve before ordinary stage update','Dedicated approved stage action'];
const matchingRun=(v,runId,revision)=>v?.id===runId&&v.head_sha===revision&&v.workflow_id===workflowId&&v.path===path&&v.repository?.full_name===repo&&v.head_branch==='main'&&v.event==='push'&&v.run_attempt===1;
const merged=(p,branch,revision)=>p?.state==='closed'&&date(p.merged_at)&&p.merge_commit_sha===revision&&p.base?.ref==='main'&&p.base?.repo?.full_name===repo&&p.head?.ref===branch&&p.head?.repo?.full_name===repo;
async function verifyOptionalRolloutAgainstPin(env,pin,{fetcher=fetch,token=env?.GH_TOKEN}={}){
 if(!pin||!Number.isSafeInteger(pin.id)||!id(String(pin.id))||!sha(pin.sha)||env?.GITHUB_REPOSITORY!==repo||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_WORKFLOW_REF!==repo+'/'+path+'@refs/heads/main'||!id(env.GITHUB_RUN_ID)||env.GITHUB_RUN_ID===String(pin.id)||!sha(env.GITHUB_SHA)||env.GITHUB_SHA===pin.sha||env.ZS_APP_STAGE_OPTIONAL_RECEIPT!==flag||env.ZS_RECEIPT_RECOVERY_DIAGNOSE||typeof token!=='string'||!/^\S{20,500}$/.test(token))fail();
 const scope={...env};delete scope.ZS_APP_STAGE_OPTIONAL_RECEIPT;
 if(!require('./ordinary-stage-recovery.cjs').ordinaryUpdateScopeAllowed(scope,'update-schedule'))fail();
 const root='https://api.github.com/repos/'+repo+'/';
 const get=async p=>{
  try{
   const r=await fetcher(root+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'},signal:AbortSignal.timeout(15000)});
   if(r?.ok!==true||r.redirected!==false||r.headers?.get('link'))fail();
   return await r.json();
  }catch{fail();}
 };
 const sourcePr=await get('pulls/874');
 if(sourcePr?.number!==874||!merged(sourcePr,sourceBranch,pin.sha))fail();
 const prs=await get('pulls?state=closed&head=hitoriojisan52:'+activationBranch+'&base=main&per_page=10');
 if(!Array.isArray(prs)||prs.length!==1||!Number.isSafeInteger(prs[0]?.number)||prs[0].number<=874||!merged(prs[0],activationBranch,env.GITHUB_SHA)||Date.parse(prs[0].merged_at)<=Date.parse(sourcePr.merged_at))fail();
 const prior=await get('actions/runs/'+pin.id);
 const validPrior=v=>matchingRun(v,pin.id,pin.sha)&&v.status==='completed'&&v.conclusion==='success'&&date(v.created_at)&&Date.parse(v.created_at)>=Date.parse(sourcePr.merged_at)&&typeof v.head_commit?.message==='string'&&/^Merge (?:PR|pull request) #874(?:[: \n]|$)/.test(v.head_commit.message);
 if(!validPrior(prior))fail();
 const j=await get('actions/runs/'+pin.id+'/jobs?filter=latest&per_page=100');
 if(!Array.isArray(j?.jobs)||j.total_count!==j.jobs.length||j.jobs.length!==Object.keys(jobsExpected).length||new Set(j.jobs.map(x=>x?.name)).size!==j.jobs.length||j.jobs.some(x=>!Object.hasOwn(jobsExpected,x?.name)||x.run_id!==pin.id||x.status!=='completed'||x.conclusion!==jobsExpected[x.name]))fail();
 const steps=j.jobs.find(x=>x.name==='manual-new-business-stage-only').steps;
 if(!Array.isArray(steps))fail();
 const ns=stepsExpected.map(name=>{const s=steps.filter(x=>x.name===name);if(s.length!==1||s[0].status!=='completed'||s[0].conclusion!=='success'||!Number.isSafeInteger(s[0].number)||s[0].number<1)fail();return s[0].number;});
 if(ns.some((n,i)=>i>0&&n<=ns[i-1]))fail();
 const d=await get('compare/'+pin.sha+'...'+env.GITHUB_SHA);
 if(d?.status!=='ahead'||d.base_commit?.sha!==pin.sha||d.merge_base_commit?.sha!==pin.sha||d.behind_by!==0||!Number.isSafeInteger(d.ahead_by)||d.ahead_by<1||d.ahead_by>50||d.total_commits!==d.ahead_by||!Array.isArray(d.commits)||d.commits.length!==d.ahead_by||d.commits.some(x=>!sha(x?.sha)||x.sha===pin.sha)||new Set(d.commits.map(x=>x.sha)).size!==d.commits.length||d.commits.at(-1)?.sha!==env.GITHUB_SHA)fail();
 const interval=await get('actions/workflows/'+workflowId+'/runs?branch=main&created='+encodeURIComponent('>='+prior.created_at)+'&per_page=100');
 if(interval?.total_count!==2||!Array.isArray(interval.workflow_runs)||interval.workflow_runs.length!==2||!interval.workflow_runs.some(v=>validPrior(v)&&v.created_at===prior.created_at))fail();
 const current=interval.workflow_runs.find(v=>String(v?.id)===env.GITHUB_RUN_ID);
 if(!matchingRun(current,Number(env.GITHUB_RUN_ID),env.GITHUB_SHA)||current.status!=='in_progress'||current.conclusion!==null||!date(current.created_at)||Date.parse(current.created_at)<Date.parse(prs[0].merged_at)||typeof current.head_commit?.message!=='string'||!current.head_commit.message.startsWith('approved-optional-receipt-20261203:'))fail();
 return env.GITHUB_SHA+':'+env.GITHUB_RUN_ID;
}
function verifyOptionalRollout(env,options){return verifyOptionalRolloutAgainstPin(env,pinnedSource,options);}
module.exports={verifyOptionalRollout,verifyOptionalRolloutAgainstPin};
