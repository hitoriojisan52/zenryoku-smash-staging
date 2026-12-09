'use strict';
const fail=code=>{throw Error('ZS_APP_STAGE_QUOTA_PREFLIGHT_'+code)};
async function checkQuota({account,token,fetcher=fetch,now=Date.now()}){
 if(!/^[0-9a-f]{32}$/i.test(account||'')||typeof token!=='string'||!/^\S{20,500}$/.test(token)||!Number.isFinite(now))fail('CONFIG');
 const day=new Date(now).toISOString().slice(0,10);
 const query='query EntryQuota($accountTag: string!, $day: Date!) { viewer { accounts(filter:{accountTag:$accountTag}) { d1AnalyticsAdaptiveGroups(limit:1,filter:{date_geq:$day,date_leq:$day},orderBy:[date_DESC]) { dimensions { date } sum { rowsRead rowsWritten } } } } }';
 let r,b;
 try {r=await fetcher('https://api.cloudflare.com/client/v4/graphql',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({query,variables:{accountTag:account,day}}),signal:AbortSignal.timeout(15000)});} catch {fail('UNAVAILABLE');}
 if(r?.status===401||r?.status===403)fail('ACCESS_DENIED');
 if(r?.status===429)fail('RATE_LIMIT');
 if(r?.redirected!==false)fail('UNKNOWN');
 if(r?.ok!==true)fail('HTTP_ERROR');
 try {b=await r.json();} catch {fail('INVALID_RESPONSE');}
 if(b?.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))fail('GRAPHQL_ERROR');
 const accounts=b?.data?.viewer?.accounts, groups=accounts?.[0]?.d1AnalyticsAdaptiveGroups,g=groups?.[0];
 if(!Array.isArray(accounts)||accounts.length!==1||!Array.isArray(groups))fail('UNKNOWN');
 // An empty analytics group is NOT proof of zero usage.
 if(groups.length===0)fail('NO_DATA');
 if(groups.length!==1||g?.dimensions?.date!==day)fail('UNKNOWN');
 const rowsRead=g.sum?.rowsRead,rowsWritten=g.sum?.rowsWritten;
 if(![rowsRead,rowsWritten].every(v=>Number.isSafeInteger(v)&&v>=0))fail('UNKNOWN');
 return {day,observedAt:new Date(now).toISOString(),rowsRead,rowsWritten,withinReserve:rowsRead<3500000&&rowsWritten<70000};
}
// Emit only fixed diagnostic codes; never log upstream body, token, or account.
function ordinaryQuotaFailureCode(error){
 const code=error?.message;
 return ['CONFIG','UNAVAILABLE','ACCESS_DENIED','RATE_LIMIT','HTTP_ERROR','INVALID_RESPONSE','GRAPHQL_ERROR','NO_DATA','UNKNOWN','RESERVE'].map(x=>'ZS_APP_STAGE_QUOTA_PREFLIGHT_'+x).includes(code)?code:'ZS_APP_STAGE_QUOTA_PREFLIGHT_UNKNOWN';
}
async function requireOrdinaryQuota(options,log=console.log){
 // Keep the actual quota gate and one-request behavior unchanged. A missing group
 // is not zero, including immediately after UTC reset; emit context, not a cause.
 const now=options.now===undefined?Date.now():options.now;
 let result;
 try {result=await checkQuota({...options,now});}
 catch(error){
  if(ordinaryQuotaFailureCode(error)==='ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA'){
   const observedAt=new Date(now).toISOString(),day=observedAt.slice(0,10);
   const minutesSinceUtcReset=Math.floor((now-Date.parse(day+'T00:00:00Z'))/60000);
   log('ZS_APP_STAGE_ORDINARY_QUOTA_MISSING: '+JSON.stringify({day,observedAt,minutesSinceUtcReset,state:'NO_DATA',decision:'STOP_REMOTE_CONTINUE_INDEPENDENT'}));
  }
  throw error;
 }
 // 2026-12-01 approved: ordinary code-only updates reserve 500k reads / 10k writes.
 // Keep the old 70% policy for every special/unknown scope and checkQuota callers.
 const ordinary=require('./ordinary-stage-recovery.cjs').ordinaryUpdateScopeAllowed(options.env||{});
 if(ordinary)result.withinReserve=result.rowsRead<4500000&&result.rowsWritten<90000;
 log('ZS_APP_STAGE_ORDINARY_QUOTA: '+JSON.stringify({...result,policy:ordinary?'ordinary-code-90':'existing-70'}));
 if(!result.withinReserve)fail('RESERVE');
 return result;
}
// One user-approved ordinary My Smash repair deployment before the current UTC reset.
// Default preflight and the DDL-specific quota policy remain unchanged.
const ENTRY_HEADROOM_MARKER='approved-smash-pool-fix-deploy-20261201';
const ENTRY_HEADROOM_DAY='2026-11-30', ENTRY_READ_LIMIT=4900000, ENTRY_READ_RESERVE=300000;
const entryFail=code=>{throw Error('ZS_APP_STAGE_NO_GO_ORDINARY_QUOTA_'+code)};
function ordinaryHeadroomRequested(env,mode,entryUpgrade=false){
 const flag=env.ZS_APP_STAGE_ENTRY_HEADROOM;
 if(!flag)return false;
 if(flag!==ENTRY_HEADROOM_MARKER||env.GITHUB_REPOSITORY!=='hitoriojisan52/zenryoku-smash-staging'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_RUN_ATTEMPT!=='1'||mode!=='update-schedule'||entryUpgrade)entryFail('SCOPE');
 return true;
}
// #899: user-approved one-time >90% observation only. Same official ceiling,
// old activation and ordinary policy unchanged; no permit for Worker PUT.
const POST_UPLOAD_RECOVERY_MARKER='approved-post-upload-witness-recovery-20261204';
const POST_UPLOAD_RECOVERY_PARENT='91100d2ab8dc47d3511cac2c3c3c2a69b81df57c';
const POST_UPLOAD_RECOVERY_DAY='2026-12-03';
const POST_UPLOAD_RECOVERY_SUBJECT='approved-post-upload-witness-recovery-20261204: #899 read-only recovery';
function postUploadRecoveryRequested(env,mode,commitObject,now=Date.now()){
 if(env.ZS_APP_STAGE_ENTRY_HEADROOM!==POST_UPLOAD_RECOVERY_MARKER)return false;
 const clean={...env};delete clean.ZS_APP_STAGE_ENTRY_HEADROOM;delete clean.ZS_APP_STAGE_ANALYTICS_TOKEN;
 const [headers,body]=String(commitObject||'').split(/\n\n(?=[\s\S]*$)/,2);
 const parents=(headers||'').split('\n').filter(x=>x.startsWith('parent '));
 if(!require('./ordinary-stage-recovery.cjs').ordinaryUpdateScopeAllowed(clean,mode)||env.GITHUB_EVENT_NAME!=='push'||env.ZS_RECEIPT_RECOVERY_DIAGNOSE||parents.length!==1||parents[0]!=='parent '+POST_UPLOAD_RECOVERY_PARENT||body?.split('\n')[0]!==POST_UPLOAD_RECOVERY_SUBJECT||!Number.isFinite(now)||new Date(now).toISOString().slice(0,10)!==POST_UPLOAD_RECOVERY_DAY)entryFail('SCOPE');
 return true;
}
// #517/#1066: fixed ACK readback, ordinary 70% policy, no PUT/DDL/LINE mutation.
// Original source run 48333073017/job148407722947; prior #899 permit untouched.
const V9_READBACK_MARKER='approved-v9-stage-readback-20261210';
const V9_READBACK_PARENT='364a592bd033167071af9135845ceab915f30fc2';
const V9_READBACK_SUBJECT='approved-v9-stage-readback-20261210: #517 #1066 read-only recovery';
function v9ReadbackRequested(env,mode,commitObject,now=Date.now()){
 if(env.ZS_APP_STAGE_ENTRY_HEADROOM!==V9_READBACK_MARKER)return false;
 const clean={...env};delete clean.ZS_APP_STAGE_ENTRY_HEADROOM;delete clean.ZS_APP_STAGE_ANALYTICS_TOKEN;
 const [headers,body]=String(commitObject||'').split(/\n\n(?=[\s\S]*$)/,2);
 const parents=(headers||'').split('\n').filter(x=>x.startsWith('parent '));
 if(!require('./ordinary-stage-recovery.cjs').ordinaryUpdateScopeAllowed(clean,mode)||env.GITHUB_EVENT_NAME!=='push'||env.ZS_RECEIPT_RECOVERY_DIAGNOSE||parents.length!==1||parents[0]!=='parent '+V9_READBACK_PARENT||body?.split('\n')[0]!==V9_READBACK_SUBJECT||!Number.isFinite(now)||now<Date.parse('2026-12-09T15:15:22Z')||now>=Date.parse('2026-12-10T15:00:00Z'))entryFail('SCOPE');
 return true;
}
function createV9ReadbackBudget(q,clock=Date.now){
 // Reserve 200k reads within the stricter existing 70% gate (not a special allowance).
 if(!Number.isSafeInteger(q?.rowsRead)||!Number.isSafeInteger(q?.rowsWritten)||!Number.isFinite(clock()))entryFail('UNKNOWN');
 if(q.rowsRead+200000>=3500000||q.rowsWritten>=70000)entryFail('RESERVE');
 return createScopedReadBudget(q,clock,new Date(clock()).toISOString().slice(0,10),200000,30000);
}
// #899 GEN7: separately approved fresh code-only deployment, not a replay of GEN5.
const REPAIR_DEPLOY_MARKER='approved-899-repair-deploy-20261204';
const REPAIR_DEPLOY_PARENT='fb52c36172725d3a0318a0ec1d77b4df7af7b0be';
const REPAIR_DEPLOY_SUBJECT='approved-899-repair-deploy-20261204: #899 ordinary code-only repair';
function repairDeployRequested(env,mode,commitObject,now=Date.now()){
 if(env.ZS_APP_STAGE_ENTRY_HEADROOM!==REPAIR_DEPLOY_MARKER)return false;
 const clean={...env};delete clean.ZS_APP_STAGE_ENTRY_HEADROOM;delete clean.ZS_APP_STAGE_ANALYTICS_TOKEN;
 const [headers,body]=String(commitObject||'').split(/\n\n(?=[\s\S]*$)/,2);
 const parents=(headers||'').split('\n').filter(x=>x.startsWith('parent '));
 if(!require('./ordinary-stage-recovery.cjs').ordinaryUpdateScopeAllowed(clean,mode)||env.GITHUB_EVENT_NAME!=='push'||env.ZS_RECEIPT_RECOVERY_DIAGNOSE||parents.length!==1||parents[0]!=='parent '+REPAIR_DEPLOY_PARENT||body?.split('\n')[0]!==REPAIR_DEPLOY_SUBJECT||!Number.isFinite(now)||new Date(now).toISOString().slice(0,10)!==POST_UPLOAD_RECOVERY_DAY)entryFail('SCOPE');
 return true;
}
function createRepairDeployBudget(q,clock=Date.now){return createScopedReadBudget(q,clock,POST_UPLOAD_RECOVERY_DAY,200000,30000);}
function createOrdinaryHeadroomBudget(q,clock=Date.now){return createScopedReadBudget(q,clock,ENTRY_HEADROOM_DAY,ENTRY_READ_RESERVE,0);}
function createPostUploadRecoveryBudget(q,clock=Date.now){return createScopedReadBudget(q,clock,POST_UPLOAD_RECOVERY_DAY,200000,30000);}
function createScopedReadBudget(q,clock,day,readReserve,queryMargin){
 const now=clock(),observed=Date.parse(q?.observedAt);
 if(!Number.isFinite(now)||!Number.isFinite(observed)||observed>now||now-observed>300000||q?.day!==day||new Date(now).toISOString().slice(0,10)!==day||new Date(observed).toISOString().slice(0,10)!==day||![q?.rowsRead,q?.rowsWritten].every(v=>Number.isSafeInteger(v)&&v>=0))entryFail('UNKNOWN');
 // The previous ordinary deployment consumed 144251 reads and no writes.
 // Reserve 300000 reads, not a promise of the actual upper bound of any SELECT.
 if(q.rowsRead>=ENTRY_READ_LIMIT-readReserve||q.rowsWritten>=70000)entryFail('RESERVE');
 let used=0,closed=false;
 const assertOpen=()=>{if(closed||new Date(clock()).toISOString().slice(0,10)!==day||used>=readReserve||q.rowsRead+used>=ENTRY_READ_LIMIT){closed=true;entryFail('RESERVE');}};
 const note=metrics=>{
  if(![metrics?.rowsRead,metrics?.rowsWritten].every(v=>Number.isSafeInteger(v)&&v>=0)||!Number.isSafeInteger(used+metrics.rowsRead)){closed=true;entryFail('METADATA_UNKNOWN');}
  if(metrics.rowsWritten!==0){closed=true;entryFail('UNEXPECTED_WRITE');}
  used+=metrics.rowsRead;assertOpen();
 };
 const assertReadOnly=args=>{assertOpen();if(queryMargin&&used+queryMargin>=readReserve){closed=true;entryFail('RESERVE');}const i=args.indexOf('--command');if(args[0]!=='d1'||args[1]!=='execute'||args.includes('--file')||i<0||typeof args[i+1]!=='string'||!args[i+1].startsWith('SELECT ')||args[i+1].includes(';')||!args.includes('--json')){closed=true;entryFail('WRITE_FORBIDDEN');}};
 return {assertOpen,note,assertReadOnly,rowsRead:()=>used};
}
if(require.main===module){
 (async()=>{
  const env=process.env;
  if(env.GITHUB_REPOSITORY!=='hitoriojisan52/zenryoku-smash-staging'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_RUN_ATTEMPT!=='1'||env.ZS_QUOTA_PREFLIGHT!=='approved-d1-quota-preflight-20261130-analytics')fail('SCOPE');
  const result=await checkQuota({account:env.ZS_APP_STAGE_ACCOUNT_ID,token:env.ZS_APP_STAGE_ANALYTICS_TOKEN});
  console.log('ZS_APP_STAGE_QUOTA_PREFLIGHT_RESULT: '+JSON.stringify(result));
  if(!result.withinReserve)fail('RESERVE');
 })().catch(e=>{console.error(/^ZS_APP_STAGE_QUOTA_PREFLIGHT_[A-Z_]+$/.test(e?.message||'')?e.message:'ZS_APP_STAGE_QUOTA_PREFLIGHT_UNKNOWN');process.exitCode=1;});
}
module.exports={checkQuota,requireOrdinaryQuota,ordinaryQuotaFailureCode,ordinaryHeadroomRequested,createOrdinaryHeadroomBudget,postUploadRecoveryRequested,createPostUploadRecoveryBudget,POST_UPLOAD_RECOVERY_MARKER,v9ReadbackRequested,createV9ReadbackBudget,V9_READBACK_MARKER,repairDeployRequested,createRepairDeployBudget,REPAIR_DEPLOY_MARKER};
