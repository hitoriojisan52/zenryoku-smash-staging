'use strict';
// Only the witnessed pre-DDL stop of #842 can authorize this fresh deployment.
const repo='hitoriojisan52/zenryoku-smash-staging',path='.github/workflows/app-native-business-stage.yml';
const source={run:47009166072,job:143922905300,head:'1aec7dad4aef2584cf31b232dec6009e0a2bfdeb',workflow:428600337};
const flag='20261203-receipt-recovery-v2-approved';
const fail=()=>{throw Error('ZS_APP_STAGE_RECEIPT_RESUME_NOT_PROVEN');};
const id=x=>typeof x==='string'&&/^[1-9][0-9]{0,14}$/.test(x);
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const proofValue=env=>env.GITHUB_SHA+':'+env.GITHUB_RUN_ID;
function scopeAllowed(env){
 return env.GITHUB_REPOSITORY===repo&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW_REF===repo+'/'+path+'@refs/heads/main'&&id(env.GITHUB_RUN_ID)&&env.GITHUB_RUN_ID!==String(source.run)&&sha(env.GITHUB_SHA)&&env.GITHUB_SHA!==source.head&&env.ZS_APP_STAGE_MODE==='update-schedule'&&env.ZS_APP_STAGE_RECEIPT_RECOVERY_V2===flag;
}
function verifiedStop(run,jobs,log){
 if(!run||run.id!==source.run||run.head_sha!==source.head||run.workflow_id!==source.workflow||run.path!==path||run.repository?.full_name!==repo||run.head_branch!=='main'||run.event!=='push'||run.run_attempt!==1||run.status!=='completed'||run.conclusion!=='failure')fail();
 const expected={'offline-safety':'success','quota-preflight':'skipped','receipt-discovery-key':'skipped','receipt-discovery':'skipped','manual-new-business-stage-only':'failure'};
 if(!Array.isArray(jobs?.jobs)||jobs.total_count!==5||jobs.jobs.length!==5||new Set(jobs.jobs.map(j=>j?.name)).size!==5||jobs.jobs.some(j=>!j||!Object.hasOwn(expected,j.name)||j.run_id!==source.run||j.status!=='completed'||j.conclusion!==expected[j.name]))fail();
 const job=jobs.jobs.find(j=>j.name==='manual-new-business-stage-only');
 if(job.id!==source.job||!Array.isArray(job.steps))fail();
 const step=(name,result)=>{const s=job.steps.filter(x=>x.name===name);if(s.length!==1||s[0].status!=='completed'||s[0].conclusion!==result||!Number.isSafeInteger(s[0].number))fail();return s[0].number;};
 if(step('Verify current D1 daily reserve before ordinary stage update','success')>=step('Dedicated approved stage action','failure'))fail();
 if(typeof log!=='string'||log.length>2000000)fail();
 const messages=log.split(/\r?\n/).map(x=>x.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z /,''));
 const stop='ZS_APP_STAGE_NO_GO_RECEIPT_RECOVERY_MAIN_CHANGED';
 const marks=messages.filter(x=>x.startsWith('ZS_APP_STAGE_NO_GO_'));
 const quota=messages.filter(x=>x.startsWith('ZS_APP_STAGE_RECEIPT_RECOVERY_QUOTA: '));
 if(marks.length!==1||marks[0]!==stop||quota.length!==1||messages.indexOf(quota[0])>=messages.indexOf(stop)||messages.some(x=>/^ZS_APP_STAGE_(?:RECEIPT_RECOVERY_PREFLIGHT:|RECEIPT_RECOVERY_SCHEMA_READY:|NO_GO_RECEIPT_MANAGEMENT_DDL_RESULT_UNKNOWN|SCHEDULE_READY:)/.test(x)))fail();
 let q;try{q=JSON.parse(quota[0].slice('ZS_APP_STAGE_RECEIPT_RECOVERY_QUOTA: '.length));}catch{fail();}
 if(q?.withinReserve!==true||!Number.isSafeInteger(q.rowsRead)||q.rowsRead<0||!Number.isSafeInteger(q.rowsWritten)||q.rowsWritten<0)fail();
 return true;
}
async function verifyResume(env,{fetcher=fetch,token=env.GH_TOKEN}={}){
 if(!scopeAllowed(env)||env.ZS_APP_STAGE_RECEIPT_RESUME_PROOF||typeof token!=='string'||!(/^\S{20,500}$/).test(token))fail();
 const base='https://api.github.com/repos/'+repo+'/';
 async function get(url,log=false){
  let res;try{res=await fetcher(base+url,{method:'GET',redirect:log?'follow':'error',headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'},signal:AbortSignal.timeout(15000)});if(!res?.ok||(!log&&res.redirected))fail();if(log){if(!res.url||new URL(res.url).protocol!=='https:'||Number(res.headers?.get('content-length')||0)>2000000)fail();return await res.text();}return await res.json();}catch{fail();}
 }
 // Tie this exception to the single authorized merge, not merely a reusable
 // commit-message prefix. A duplicate push or missing history fails closed.
 const pr=await get('pulls/845');
 if(pr?.number!==845||pr.merged!==true||pr.state!=='closed'||pr.merge_commit_sha!==env.GITHUB_SHA||pr.base?.ref!=='main'||pr.base?.repo?.full_name!==repo||pr.head?.ref!=='fix/receipt-v2-activation-resume-20261203'||pr.head?.repo?.full_name!==repo)fail();
 const list=await get('actions/runs?branch=main&head_sha='+env.GITHUB_SHA+'&per_page=100');
 if(!Array.isArray(list?.workflow_runs)||list.total_count!==list.workflow_runs.length)fail();
 const same=list.workflow_runs.filter(x=>x?.path===path&&x.event==='push');
 if(same.length!==1||String(same[0].id)!==env.GITHUB_RUN_ID||same[0].workflow_id!==source.workflow||same[0].run_attempt!==1||same[0].head_sha!==env.GITHUB_SHA||same[0].repository?.full_name!==repo||same[0].head_branch!=='main'||same[0].status!=='in_progress')fail();
 const run=await get('actions/runs/'+source.run),jobs=await get('actions/runs/'+source.run+'/jobs?filter=latest&per_page=100'),log=await get('actions/jobs/'+source.job+'/logs',true);
 verifiedStop(run,jobs,log);
 return proofValue(env);
}
function hasResumeProof(env){return scopeAllowed(env)&&env.ZS_APP_STAGE_RECEIPT_RESUME_PROOF===proofValue(env);}
if(require.main===module)(async()=>{const proof=await verifyResume(process.env);const file=process.env.GITHUB_ENV;if(typeof file!=='string'||!file)fail();require('node:fs').appendFileSync(file,'ZS_APP_STAGE_RECEIPT_RESUME_PROOF='+proof+'\n');console.log('ZS_APP_STAGE_RECEIPT_RESUME_PROVEN: prior main change before DDL; fresh exact-schema and quota gates still required');})().catch(()=>{console.error('ZS_APP_STAGE_RECEIPT_RESUME_NOT_PROVEN');process.exitCode=1;});
module.exports={verifiedStop,verifyResume,hasResumeProof};
