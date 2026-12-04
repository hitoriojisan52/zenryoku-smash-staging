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
// #745: admission is distinct from observed usage. Never manufacture zero usage.
// First supported lane: ordinary validation code-only recovery, no activation flags.
// A human's decision is recorded as a single exact issue comment, not a reusable switch.
const MISSING_APPROVAL_PREFIX='ZS_STAGE_D1_MISSING_APPROVAL_V1';
const missingRepo='hitoriojisan52/zenryoku-smash-staging',missingOwnerId=357278270;
const missingId=x=>typeof x==='string'&&/^[1-9][0-9]{0,14}$/.test(x);
const missingSha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const missingFail=()=>{throw Error('ZS_APP_STAGE_MISSING_APPROVAL_NOT_PROVEN');};
const utcDay=now=>new Date(now).toISOString().slice(0,10);
function missingProfile(env){
 if(require('./ordinary-stage-recovery.cjs').ordinaryUpdateScopeAllowed(env))return 'ordinary-code';
 if(env.ZS_APP_STAGE_ATTENDANCE_MENU_V12&&require('./app-native-rich-menu-deploy.cjs').attendanceQuotaScope(env))return 'attendance-v12';
 return null;
}
function missingScope(env){
 return !!missingProfile(env)&&(env.GITHUB_EVENT_NAME==='workflow_dispatch'||require('./ordinary-stage-recovery.cjs').commentScope(env))&&env.GITHUB_ACTOR_ID===String(missingOwnerId)&&env.GITHUB_REPOSITORY===missingRepo&&missingSha(env.GITHUB_SHA)&&missingId(env.GITHUB_RUN_ID)&&missingId(env.ZS_RECOVERY_RUN_ID)&&env.ZS_RECOVERY_RUN_ID!==env.GITHUB_RUN_ID&&missingId(env.ZS_QUOTA_APPROVAL_ID);
}
function missingApprovalBody(env,day){return [MISSING_APPROVAL_PREFIX,env.GITHUB_SHA,env.ZS_RECOVERY_RUN_ID,day].join(' ');}
function verifyMissingComment(c,source,env,now){
 if(!missingScope(env)||!Number.isFinite(now))missingFail();
 const day=utcDay(now),at=Date.parse(c?.created_at),finished=Date.parse(source?.updated_at);
 if(String(c?.id)!==env.ZS_QUOTA_APPROVAL_ID||c.issue_url!=='https://api.github.com/repos/'+missingRepo+'/issues/745'||c.user?.id!==missingOwnerId||c.author_association!=='OWNER'||c.minimized===true||c.created_at!==c.updated_at||c.body!==missingApprovalBody(env,day)||!Number.isFinite(at)||at>now||now-at>1800000||utcDay(at)!==day)missingFail();
 if(String(source?.id)!==env.ZS_RECOVERY_RUN_ID||source.head_sha!==env.GITHUB_SHA||source.repository?.full_name!==missingRepo||source.path!=='.github/workflows/app-native-business-stage.yml'||source.head_branch!=='main'||source.status!=='completed'||source.conclusion!=='failure'||source.run_attempt!==1||!Number.isFinite(finished)||finished>at)missingFail();
 return {state:'NO_DATA',scope:missingProfile(env),day,approvedAt:c.created_at,approvalId:env.ZS_QUOTA_APPROVAL_ID,sourceId:env.ZS_RECOVERY_RUN_ID,sha:env.GITHUB_SHA,runId:env.GITHUB_RUN_ID};
}
function verifyMissingSourceLog(log,source,env,now){
 if(typeof log!=='string'||Buffer.byteLength(log)>2000000)missingFail();
 const day=utcDay(now),lines=log.split(/\r?\n/).map(x=>x.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z /,''));
 const prefix='ZS_APP_STAGE_QUOTA_USER_REQUIRED: ',missingPrefix='ZS_APP_STAGE_ORDINARY_QUOTA_MISSING: ';
 const records=lines.filter(x=>x.startsWith(prefix)),missing=lines.filter(x=>x.startsWith(missingPrefix));
 if(records.length!==1||missing.length!==1||lines.some(x=>x.startsWith('ZS_APP_STAGE_ORDINARY_QUOTA: ')||x.startsWith('ZS_APP_STAGE_QUOTA_USER_APPROVED: ')||x==='ZS_APP_STAGE_QUOTA_PREFLIGHT_RESERVE')||!lines.includes('ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA'))missingFail();
 let req,obs;try{req=JSON.parse(records[0].slice(prefix.length));obs=JSON.parse(missing[0].slice(missingPrefix.length));}catch{missingFail();}
 const at=Date.parse(obs.observedAt);
 if(req.state!=='NO_DATA'||req.day!==day||req.sha!==env.GITHUB_SHA||req.runId!==String(source.id)||req.scope!==missingProfile(env)||obs.state!=='NO_DATA'||obs.day!==day||!Number.isFinite(at)||utcDay(at)!==day||at>now||at>Date.parse(source.updated_at))missingFail();
 return true;
}
async function readMissingApproval(env,{now=Date.now(),fetcher=fetch,token=env.GH_TOKEN}={}){
 if(!missingScope(env)||typeof token!=='string'||!/^\S{20,500}$/.test(token))missingFail();
 const base='https://api.github.com/repos/'+missingRepo+'/';
 const headers={authorization:'Bearer '+token,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'};
 async function get(path,log=false){
  try{
   const r=await fetcher(base+path,{method:'GET',redirect:log?'follow':'error',headers,signal:AbortSignal.timeout(15000)});
   if(!r?.ok||(!log&&r.redirected)||r.headers?.get('link'))missingFail();
   if(log){if(!r.url||new URL(r.url).protocol!=='https:'||Number(r.headers?.get('content-length')||0)>2000000)missingFail();return await r.text();}
   return await r.json();
  }catch{missingFail();}
 }
 const source=await get('actions/runs/'+env.ZS_RECOVERY_RUN_ID);
 const c=await get('issues/comments/'+env.ZS_QUOTA_APPROVAL_ID);
 const approval=verifyMissingComment(c,source,env,now);
 // A preceding measured reserve failure cannot become an approved NO_DATA
 // simply because Analytics stops returning results later.
 const jobs=await get('actions/runs/'+source.id+'/jobs?filter=latest&per_page=100');
 const stage=jobs?.jobs?.filter(j=>j.name==='manual-new-business-stage-only');
 if(!Array.isArray(jobs?.jobs)||jobs.total_count!==jobs.jobs.length||stage.length!==1||stage[0].run_id!==source.id||stage[0].status!=='completed'||stage[0].conclusion!=='failure'||!missingId(String(stage[0].id)))missingFail();
 verifyMissingSourceLog(await get('actions/jobs/'+stage[0].id+'/logs',true),source,env,now);
 return approval;
}
// Call only after the existing stopped-run proof and fresh quota attempt. The
// earlier observation is never treated as a measurement or a current balance.
async function stageQuotaAdmission(options,log=console.log,approvalReader=readMissingApproval){
 const env=options.env||{},now=options.now===undefined?Date.now():options.now;
 try{return {state:'MEASURED',quota:await requireOrdinaryQuota(options,log)};}
 catch(e){
  if(ordinaryQuotaFailureCode(e)!=='ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA')throw e;
  if(!env.ZS_QUOTA_APPROVAL_ID){log('ZS_APP_STAGE_QUOTA_USER_REQUIRED: '+JSON.stringify({state:'NO_DATA',day:utcDay(now),sha:env.GITHUB_SHA,runId:env.GITHUB_RUN_ID,scope:missingProfile(env)||'special-not-admitted'}));throw e;}
  if(!missingScope(env))missingFail();
  const approval=await approvalReader(env,{now});
  if(!validMissingAdmission(approval,env,now))missingFail();
  log('ZS_APP_STAGE_QUOTA_USER_APPROVED: '+JSON.stringify({state:'NO_DATA',day:approval.day,approvalId:approval.approvalId,sourceId:approval.sourceId,sha:approval.sha,runId:approval.runId,readBudget:200000,queryMargin:30000,writes:0}));
  return approval;
 }
}
function validMissingAdmission(p,env,now=Date.now()){
 if(!p||!missingScope(env)||!Number.isFinite(now))return false;
 const at=Date.parse(p.approvedAt);
 return p.state==='NO_DATA'&&p.scope===missingProfile(env)&&p.day===utcDay(now)&&p.approvalId===env.ZS_QUOTA_APPROVAL_ID&&p.sourceId===env.ZS_RECOVERY_RUN_ID&&p.sha===env.GITHUB_SHA&&p.runId===env.GITHUB_RUN_ID&&Number.isFinite(at)&&at<=now&&now-at<=1800000&&utcDay(at)===p.day;
}
function missingAdmissionFromEnv(env,now=Date.now()){
 if(!env.ZS_QUOTA_UNKNOWN_ADMISSION)return null;
 let p;try{p=JSON.parse(env.ZS_QUOTA_UNKNOWN_ADMISSION);}catch{missingFail();}
 if(!validMissingAdmission(p,env,now))missingFail();
 return p;
}
// This limits observed read consumption and reserves a margin before SELECT.
// It does not claim a hard upper bound on a single SQLite scan or account usage.
// A missing/failed result, unexpected write or budget breach closes the lane.
function createMissingReadBudget(admission,env,clock=Date.now){
 if(!validMissingAdmission(admission,env,clock()))missingFail();
 let used=0,queries=0,closed=false;
 const deny=code=>{closed=true;entryFail(code);};
 const assertOpen=()=>{if(closed||!validMissingAdmission(admission,env,clock())||used>=200000||queries>300)deny('RESERVE');};
 const assertReadOnly=args=>{
  assertOpen();
  if(used+30000>=200000||queries>=300)deny('RESERVE');
  const i=args.indexOf('--command');
  if(args[0]!=='d1'||args[1]!=='execute'||args.includes('--file')||i<0||typeof args[i+1]!=='string'||!args[i+1].startsWith('SELECT ')||args[i+1].includes(';')||!args.includes('--json'))deny('WRITE_FORBIDDEN');
  queries++;
 };
 const note=m=>{if(!Number.isSafeInteger(m?.rowsRead)||m.rowsRead<0||!Number.isSafeInteger(used+m.rowsRead)||!Number.isSafeInteger(m?.rowsWritten)||m.rowsWritten<0)deny('METADATA_UNKNOWN');if(m.rowsWritten!==0)deny('UNEXPECTED_WRITE');used+=m.rowsRead;assertOpen();};
 return {assertOpen,assertReadOnly,note,rowsRead:()=>used};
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
module.exports={checkQuota,requireOrdinaryQuota,ordinaryQuotaFailureCode,stageQuotaAdmission,missingApprovalBody,verifyMissingComment,verifyMissingSourceLog,validMissingAdmission,missingAdmissionFromEnv,createMissingReadBudget,ordinaryHeadroomRequested,createOrdinaryHeadroomBudget,postUploadRecoveryRequested,createPostUploadRecoveryBudget,POST_UPLOAD_RECOVERY_MARKER,repairDeployRequested,createRepairDeployBudget,REPAIR_DEPLOY_MARKER};
