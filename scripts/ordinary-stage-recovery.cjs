'use strict';
// Recovery is a fresh ordinary dispatch, not a rerun of a one-time activation.
const repo='hitoriojisan52/zenryoku-smash-staging',path='.github/workflows/app-native-business-stage.yml';
const fail=()=>{throw Error('ZS_APP_STAGE_RECOVERY_NOT_PROVEN')};
const id=v=>typeof v==='string'&&/^[1-9][0-9]{0,14}$/.test(v);
const sha=v=>typeof v==='string'&&/^[0-9a-f]{40}$/.test(v);
const allowed=new Set(['ACCOUNT_ID','DB_ID','ORIGIN','LINE_CHANNEL_ID','READY','WORKER_TOKEN','D1_TOKEN','LINE_SECRET','KEY_SEED','SETUP_APPROVAL','SETUP_ACTIVATION','MESSAGING_CHANNEL_ID','MESSAGING_SECRET','MODE','ORDINARY_RECOVERY_PROOF'].map(x=>'ZS_APP_STAGE_'+x));
function ordinaryScopeCommon(env){
 return env.GITHUB_REPOSITORY===repo&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW_REF===`${repo}/${path}@refs/heads/main`&&id(env.GITHUB_RUN_ID)&&sha(env.GITHUB_SHA)&&env.ZS_APP_STAGE_MODE==='update-schedule'&&env.ZS_APP_STAGE_SETUP_ACTIVATION==='20261124-schedule-test-approved'&&!Object.entries(env).some(([k,v])=>k.startsWith('ZS_APP_STAGE_')&&v&&!allowed.has(k));
}
function recoveryScopeAllowed(env,proofRequired=true){
 return ordinaryScopeCommon(env)&&env.GITHUB_EVENT_NAME==='workflow_dispatch'&&(!proofRequired||env.ZS_APP_STAGE_ORDINARY_RECOVERY_PROOF===env.GITHUB_SHA);
}
// A normal code-only push or already-proven recovery, never a special activation.
// The quota-check step alone receives the Analytics token; it does not change scope.
function ordinaryUpdateScopeAllowed(env,mode=env.ZS_APP_STAGE_MODE){
 const scope={...env};delete scope.ZS_APP_STAGE_ANALYTICS_TOKEN;
 if(mode!=='update-schedule'||!ordinaryScopeCommon(scope))return false;
 return scope.GITHUB_EVENT_NAME==='push'?!scope.ZS_APP_STAGE_ORDINARY_RECOVERY_PROOF:recoveryScopeAllowed(scope);
}
async function verifyStoppedRuns(env,{fetcher=fetch,token=env.GH_TOKEN,sourceId=env.ZS_RECOVERY_RUN_ID}={}){
 if(!recoveryScopeAllowed(env,false)||env.ZS_APP_STAGE_ORDINARY_RECOVERY_PROOF||!id(sourceId)||sourceId===env.GITHUB_RUN_ID||typeof token!=='string'||!/^\S{20,500}$/.test(token))fail();
 const base=`https://api.github.com/repos/${repo}/actions/runs`;
 async function get(url){
  let r,b;try{r=await fetcher(url,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'},signal:AbortSignal.timeout(15000)});if(r?.ok!==true||r.redirected!==false)fail();b=await r.json();}catch{fail()}return b;
 }
 const list=await get(base+'?branch=main&head_sha='+env.GITHUB_SHA+'&per_page=100');
 if(!Array.isArray(list?.workflow_runs)||list.total_count!==list.workflow_runs.length)fail();
 const runs=list.workflow_runs.filter(r=>r?.path===path&&['push','workflow_dispatch'].includes(r.event));
 const same=r=>r?.repository?.full_name===repo&&r.head_sha===env.GITHUB_SHA&&r.head_branch==='main'&&r.run_attempt===1&&Number.isSafeInteger(r.id)&&Number.isSafeInteger(r.run_number)&&Number.isSafeInteger(r.workflow_id);
 if(!runs.length||runs.some(r=>!same(r))||new Set(runs.map(r=>r.id)).size!==runs.length)fail();
 const current=runs.find(r=>String(r.id)===env.GITHUB_RUN_ID),prior=runs.filter(r=>r!==current).sort((a,b)=>b.run_number-a.run_number);
 if(!current||current.event!=='workflow_dispatch'||current.status!=='in_progress'||!prior.length||String(prior[0].id)!==sourceId||prior.some(r=>r.workflow_id!==current.workflow_id||r.run_number>=current.run_number||r.status!=='completed'||r.conclusion!=='failure'))fail();
 const expectedJobs=new Set(['offline-safety','quota-preflight','receipt-discovery-key','receipt-discovery','manual-new-business-stage-only']);
 for(const r of prior){
  const b=await get(base+'/'+r.id+'/jobs?filter=latest&per_page=100');
  if(!Array.isArray(b?.jobs)||b.total_count!==b.jobs.length||b.jobs.length!==expectedJobs.size||new Set(b.jobs.map(j=>j?.name)).size!==expectedJobs.size||b.jobs.some(j=>!expectedJobs.has(j?.name)||j.run_id!==r.id||j.status!=='completed'))fail();
  const ordinary=b.jobs.find(j=>j.name==='manual-new-business-stage-only'),offline=b.jobs.find(j=>j.name==='offline-safety');
  if(offline.conclusion!=='success'||ordinary.conclusion!=='failure'||b.jobs.some(j=>j!==ordinary&&j!==offline&&j.conclusion!=='skipped')||!Array.isArray(ordinary.steps))fail();
  const gate=ordinary.steps.filter(s=>s.name==='Verify current D1 daily reserve before ordinary stage update'),action=ordinary.steps.filter(s=>s.name==='Dedicated approved stage action');
  if(gate.length!==1||action.length!==1||gate[0].status!=='completed'||gate[0].conclusion!=='failure'||action[0].status!=='completed'||action[0].conclusion!=='skipped'||!(gate[0].number<action[0].number))fail();
 }
 return env.GITHUB_SHA;
}
if(require.main===module){
 (async()=>{const proof=await verifyStoppedRuns(process.env);const file=process.env.GITHUB_ENV;if(typeof file!=='string'||!file)fail();require('node:fs').appendFileSync(file,'ZS_APP_STAGE_ORDINARY_RECOVERY_PROOF='+proof+'\n');console.log('ZS_APP_STAGE_RECOVERY_PROVEN');})().catch(()=>{console.error('ZS_APP_STAGE_RECOVERY_NOT_PROVEN');process.exitCode=1});
}
module.exports={ordinaryUpdateScopeAllowed,recoveryScopeAllowed,verifyStoppedRuns};
