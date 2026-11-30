'use strict';
// Dedicated validation-stage entry upgrade. Existing main-only deployment
// workflow holds the shared deployment lock. No automatic retry.
const {entryUpgradeBatchPlan,createEntryUpgradeTransport}=require('./tournament-entry-upgrade-batch.cjs');
const {entryCoreFromSurface,entrySchemaState}=require('./tournament-entry-deployment-witness.cjs');
const MARKER='20261130-entry-upgrade-approved';
const REPO='hitoriojisan52/zenryoku-smash-staging';
const fail=code=>{throw Error('ZS_APP_STAGE_NO_GO_ENTRY_UPGRADE_'+code);};
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
function requested(env,mode){
 if(!env.ZS_APP_STAGE_ENTRY_UPGRADE)return false;
 if(env.ZS_APP_STAGE_ENTRY_UPGRADE!==MARKER||env.GITHUB_REPOSITORY!==REPO||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_RUN_ATTEMPT!=='1'||mode!=='update-schedule'||!/^[0-9a-f]{40}$/.test(env.GITHUB_SHA||'')||!/^\d+$/.test(env.GITHUB_RUN_ID||''))fail('APPROVAL_SCOPE');
 // All stage approval switches are mutually exclusive with this upgrade.
 // SETUP_ACTIVATION is the existing update-schedule workflow constant, not
 // an entry schema approval. Other configured identity/secret inputs are not switches.
 const config=new Set(['ZS_APP_STAGE_ENTRY_UPGRADE','ZS_APP_STAGE_MODE','ZS_APP_STAGE_ACCOUNT_ID','ZS_APP_STAGE_DB_ID','ZS_APP_STAGE_ORIGIN','ZS_APP_STAGE_LINE_CHANNEL_ID','ZS_APP_STAGE_READY','ZS_APP_STAGE_WORKER_TOKEN','ZS_APP_STAGE_D1_TOKEN','ZS_APP_STAGE_ANALYTICS_TOKEN','ZS_APP_STAGE_LINE_SECRET','ZS_APP_STAGE_KEY_SEED','ZS_APP_STAGE_SETUP_APPROVAL','ZS_APP_STAGE_MESSAGING_CHANNEL_ID','ZS_APP_STAGE_MESSAGING_SECRET']);
 for(const [k,v] of Object.entries(env))if(k.startsWith('ZS_APP_STAGE_')&&v&&!config.has(k)&&!(k==='ZS_APP_STAGE_SETUP_ACTIVATION'&&v==='20261124-schedule-test-approved'))fail('COMBINED_ACTIVATION');
 return true;
}
// Account-wide UTC-day aggregate. Use the separate account Analytics Read
// credential only; never fall back to the D1 mutation credential. Adaptive
// totals can lag or be estimated, so retain a reserve. No D1 SQL here.
const ANALYTICS=`query EntryQuota($accountTag: string!, $day: Date!) { viewer { accounts(filter:{accountTag:$accountTag}) { d1AnalyticsAdaptiveGroups(limit:1,filter:{date_geq:$day,date_leq:$day},orderBy:[date_DESC]) { dimensions { date } sum { rowsRead rowsWritten } } } } }`;
async function readDailyQuota(c,fetcher,now=Date.now()){
 if(!/^[a-f0-9]{32}$/i.test(c?.account||'')||typeof fetcher!=='function'||!Number.isFinite(now))fail('QUOTA_SCOPE');
 if(typeof c.analyticsToken!=='string'||!/^\S{20,500}$/.test(c.analyticsToken)||c.analyticsToken===c.d1Token||c.analyticsToken===c.workerToken)fail('QUOTA_CREDENTIAL');
 const day=new Date(now).toISOString().slice(0,10);let r,b;
 try{r=await fetcher('https://api.cloudflare.com/client/v4/graphql',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+c.analyticsToken,'content-type':'application/json'},body:JSON.stringify({query:ANALYTICS,variables:{accountTag:c.account,day}}),signal:AbortSignal.timeout(15000)});b=await r.json();}catch{fail('QUOTA_UNKNOWN');}
 const accounts=b?.data?.viewer?.accounts,groups=accounts?.[0]?.d1AnalyticsAdaptiveGroups,g=groups?.[0];
 if(r?.ok!==true||r.redirected!==false||(b?.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))||!Array.isArray(accounts)||accounts.length!==1||!Array.isArray(groups)||groups.length!==1||g?.dimensions?.date!==day)fail('QUOTA_UNKNOWN');
 const rowsRead=g.sum?.rowsRead,rowsWritten=g.sum?.rowsWritten;
 if(![rowsRead,rowsWritten].every(v=>Number.isSafeInteger(v)&&v>=0))fail('QUOTA_UNKNOWN');
 return {day,rowsRead,rowsWritten,observedAt:new Date(now).toISOString()};
}
// #745 proposed 3.5M reads as the nonessential-work stop threshold.
// Apply the same 70% reserve principle to the 100k write allowance. These
// are conservative operating thresholds, not a guaranteed reservation of
// account capacity or a substitute for live usage measurements.
function requireQuota(q,now=Date.now()){
 if(!q||q.day!==new Date(now).toISOString().slice(0,10)||!Number.isFinite(Date.parse(q.observedAt))||Date.parse(q.observedAt)>now||now-Date.parse(q.observedAt)>5*60*1000||![q.rowsRead,q.rowsWritten].every(v=>Number.isSafeInteger(v)&&v>=0))fail('QUOTA_UNKNOWN');
 if(q.rowsRead>=3500000||q.rowsWritten>=70000)fail('QUOTA_RESERVE');
 return true;
}
// Alternative to Analytics: an operator records a fresh account-wide UTC-day
// dashboard reading in the explicitly approved main commit. Never infer zero,
// accept a warning status alone, or silently fall back from a failed API.
function parseQuotaWitness(message){
 if(typeof message!=='string')fail('QUOTA_WITNESS');
 const lines=message.split(/\r?\n/).filter(x=>x.startsWith('entry-quota-witness:'));
 if(!lines.length)return null;
 if(lines.length!==1)fail('QUOTA_WITNESS');
 const m=/^entry-quota-witness: (\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z) read=(0|[1-9]\d*) written=(0|[1-9]\d*)$/.exec(lines[0]);
 if(!m||!Number.isFinite(Date.parse(m[1]))||new Date(m[1]).toISOString()!==m[1])fail('QUOTA_WITNESS');
 const q={day:m[1].slice(0,10),observedAt:m[1],rowsRead:Number(m[2]),rowsWritten:Number(m[3]),source:'operator-dashboard'};
 if(![q.rowsRead,q.rowsWritten].every(v=>Number.isSafeInteger(v)&&v>=0))fail('QUOTA_WITNESS');
 return Object.freeze(q);
}
async function quotaForUpgrade(c,fetcher,witness=null,now=Date.now()){
 const q=witness===null?await readDailyQuota(c,fetcher,now):witness;
 requireQuota(q,now);return q;
}
// Count the existing Wrangler query metadata as it arrives. It is not a
// second query. Once the cap is reached or metadata is missing, do not start
// another D1 query. After confirmed DDL, Worker upload must not be skipped
// solely because telemetry is missing; only further SQL inspection stops.
function createReadBudget(quota,now=Date.now()){
 requireQuota(quota,now);let read=quota.rowsRead,written=quota.rowsWritten,unknown=false;
 const assertOpen=()=>{if(unknown)fail('QUOTA_METADATA_UNKNOWN');if(read>=3500000||written>=70000)fail('QUOTA_RESERVE');};
 const note=metrics=>{if(![metrics?.rowsRead,metrics?.rowsWritten].every(v=>Number.isSafeInteger(v)&&v>=0)||!Number.isSafeInteger(read+metrics.rowsRead)||!Number.isSafeInteger(written+metrics.rowsWritten)){unknown=true;return;}read+=metrics.rowsRead;written+=metrics.rowsWritten;};
 return {assertOpen,note,assertWriteReserve:n=>{assertOpen();if(!Number.isSafeInteger(n)||n<0||written+n>=70000)fail('QUOTA_RESERVE');},summary:()=>({rowsRead:unknown?null:read,rowsWritten:unknown?null:written})};
}
function activeVersion(value){
 const d=value?.deployments?.[0];
 if(!Array.isArray(value?.deployments)||!uuid(d?.id)||!Array.isArray(d.versions)||d.versions.length!==1||d.versions[0].percentage!==100||!uuid(d.versions[0].version_id))fail('WORKER_VERSION_UNKNOWN');
 return {deployment:d.id,version:d.versions[0].version_id};
}
// Count only tables touched by the migration, bounded so a large data set
// cannot silently turn a validation migration into an unbounded rebuild.
// Reject over-size rather than modifying real data to make it fit.
const countSql='SELECT '+['tournaments','applications','players','player_claims','operations'].map(t=>`(SELECT COUNT(*) FROM (SELECT 1 FROM app_entry_${t} LIMIT 1001)) AS ${t}`).join(',');
function boundedSize(rows){
 const r=rows?.[0],keys=['tournaments','applications','players','player_claims','operations'];
 if(!Array.isArray(rows)||rows.length!==1||!keys.every(k=>Number.isSafeInteger(r?.[k])&&r[k]>=0&&r[k]<=1000))fail('MIGRATION_SIZE');
 // Budgeting estimate only: copy/rebuild writes and index work. Preserve
 // ample write reserve even if the provider charges additional index work.
 const estimatedWrites=6*r.player_claims+2*r.applications+r.operations+2*r.tournaments;
 if(estimatedWrites>10000)fail('MIGRATION_SIZE');
 return {estimatedWrites};
}
function recoveryPoint(result){
 const value=result?.bookmark;
 if(typeof value!=='string'||!/^[a-zA-Z0-9-]{10,160}$/.test(value))fail('RECOVERY_POINT_UNKNOWN');
 return value;
}
// No default HTTP, no standalone CLI. Caller is the existing guarded stage
// action after full legacy-schema/target checks, before the Worker upload.
// No automatic database restore (would erase unrelated subsequent writes).
async function runUpgrade({c,env,mode,surface,read,get,fetcher,assertMain,record,expectedVersion,budget,quotaWitness=null,now=Date.now}){
 if(!requested(env,mode)||!entryCoreFromSurface(surface)||typeof read!=='function'||typeof get!=='function'||typeof assertMain!=='function'||typeof record!=='function')fail('CUTOVER_SCOPE');
 if(quotaWitness!==null)requireQuota(quotaWitness,now());
 if(entrySchemaState(read)!=='legacy')fail('SCHEMA_NOT_LEGACY_NO_RETRY');
 const size=boundedSize(read(countSql));
 if(budget)budget.assertWriteReserve(size.estimatedWrites);
 const quota=await quotaForUpgrade(c,fetcher,quotaWitness,now());
 if(quota.rowsWritten+size.estimatedWrites>=70000)fail('QUOTA_RESERVE');
 const before=activeVersion(await get('deployment'));
 if(!expectedVersion||before.deployment!==expectedVersion.deployment||before.version!==expectedVersion.version)fail('DEPLOYMENT_CHANGED');
 const bookmark=recoveryPoint(await get('bookmark'));
 await assertMain();
 const after=activeVersion(await get('deployment'));
 if(before.deployment!==after.deployment||before.version!==after.version)fail('DEPLOYMENT_CHANGED');
 if(quotaWitness!==null)requireQuota(quotaWitness,now());
 if(budget)budget.assertWriteReserve(size.estimatedWrites);
 const plan=entryUpgradeBatchPlan();
 // Record the exact revision, recovery bookmark and active Worker version
 // before any mutation. Only identifiers/aggregate values; no secrets.
 record({phase:'preflight',revision:env.GITHUB_SHA,runId:env.GITHUB_RUN_ID,plan:plan.sha256,bookmark,...before,...quota,estimatedWrites:size.estimatedWrites});
 const send=createEntryUpgradeTransport(c,fetcher);
 let result;try{result=await send(plan);}catch{fail('DDL_RESULT_UNKNOWN_NO_RETRY');}
 if(budget)budget.note(result);
 record({phase:'ddl_confirmed',revision:env.GITHUB_SHA,...result});
 return result;
}
module.exports={requested,readDailyQuota,requireQuota,parseQuotaWitness,quotaForUpgrade,createReadBudget,activeVersion,countSql,boundedSize,recoveryPoint,runUpgrade};
