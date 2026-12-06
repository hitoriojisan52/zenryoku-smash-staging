'use strict';
// Read-only preflight for the existing serialized validation-stage runner.
// Never expose the observed SQL definitions, credentials or member identifiers.
// This observation is NOT permission to retire or mutate the old Worker.
const path=require('node:path'),cp=require('node:child_process');
const stage=require('./app-native-business-stage.cjs');
const {stageMigrationPlan,inventorySql}=require('./shared-role-stage-package.cjs');
const {checkQuota}=require('./d1-quota-preflight.cjs');
const {requireQuota,createReadBudget,activeVersion}=require('./tournament-entry-stage-upgrade.cjs');
const {assertTarget}=require('./member-last-access-deployment.cjs');
const ROOT=path.resolve(__dirname,'..'),MODE='inspect-shared-role';
const stop=code=>{throw Error('ZS_APP_STAGE_NO_GO_SHARED_INSPECT_'+code)};
const readySql="SELECT EXISTS(SELECT 1 FROM zs_app_business_stage_guard WHERE marker='ZS_APP_NATIVE_BUSINESS_STAGE_20261124' AND auth_only=1) AS stage, EXISTS(SELECT 1 FROM app_setup_state z JOIN members m ON m.member_id=z.bootstrap_admin_member_id WHERE z.singleton_key='app' AND z.state='ready' AND z.generation=2 AND m.active=1 AND m.is_admin=1) AS ready, (SELECT COUNT(*) FROM (SELECT 1 FROM app_developer_accounts LIMIT 1001)) AS legacy, EXISTS(SELECT 1 FROM app_developer_switches WHERE state='processing' OR (state='pending' AND expires_at>unixepoch())) AS pending, EXISTS(SELECT 1 FROM app_developer_pin_state WHERE locked_until>unixepoch() OR (failures>0 AND locked_until=0)) AS locked";
function requestScope(env,mode){
 if(mode!==MODE||env.ZS_APP_STAGE_MODE!==MODE||env.GITHUB_REPOSITORY!=='hitoriojisan52/zenryoku-smash-staging'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||!/^[a-f0-9]{40}$/.test(env.GITHUB_SHA||'')||!/^\d+$/.test(env.GITHUB_RUN_ID||''))stop('SCOPE');
 const allowed=new Set(['ZS_APP_STAGE_MODE','ZS_APP_STAGE_ACCOUNT_ID','ZS_APP_STAGE_DB_ID','ZS_APP_STAGE_ORIGIN','ZS_APP_STAGE_LINE_CHANNEL_ID','ZS_APP_STAGE_READY','ZS_APP_STAGE_WORKER_TOKEN','ZS_APP_STAGE_D1_TOKEN','ZS_APP_STAGE_ANALYTICS_TOKEN','ZS_APP_STAGE_LINE_SECRET','ZS_APP_STAGE_KEY_SEED','ZS_APP_STAGE_SETUP_APPROVAL','ZS_APP_STAGE_MESSAGING_CHANNEL_ID','ZS_APP_STAGE_MESSAGING_SECRET']);
 for(const [k,v] of Object.entries(env))if(k.startsWith('ZS_APP_STAGE_')&&v&&!allowed.has(k)&&!(k==='ZS_APP_STAGE_SETUP_ACTIVATION'&&v==='20261124-schedule-test-approved'))stop('COMBINED');
 if(env.ZS_RECEIPT_RECOVERY_DIAGNOSE||env.ZS_RECOVERY_RUN_ID)stop('COMBINED');
}
function strictMain(env){
 const run=args=>cp.execFileSync('git',args,{cwd:ROOT,encoding:'utf8',timeout:15000,maxBuffer:65536}).trim();
 if(run(['rev-parse','HEAD'])!==env.GITHUB_SHA||run(['ls-remote','origin','refs/heads/main'])!==env.GITHUB_SHA+'\trefs/heads/main')stop('MAIN_CHANGED');
}
// Exact two SELECT statements; no generic query interface or external input.
async function fixedInventory(c,fetcher,budget){
 budget.assertOpen();
 let response,body;
 try{
  response=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+c.account+'/d1/database/'+c.id+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+c.d1Token,'content-type':'application/json'},body:JSON.stringify({batch:[{sql:inventorySql,params:[]},{sql:readySql,params:[]}]}),signal:AbortSignal.timeout(30000)});
  body=await response.json();
 }catch{stop('READ_UNKNOWN_NO_RETRY')}
 if(response?.ok!==true||response.redirected!==false||body?.success!==true||!Array.isArray(body.result)||body.result.length!==2||body.result.some(x=>x?.success!==true||!Array.isArray(x.results)))stop('READ_UNKNOWN_NO_RETRY');
 const metrics=stage.d1ReadMetrics(body.result);
 if(!Number.isSafeInteger(metrics.rowsRead)||metrics.rowsRead<0||metrics.rowsWritten!==0)stop('READ_METRICS');
 budget.note(metrics);budget.assertOpen();
 const [inventory,summary]=body.result.map(x=>x.results),v=summary[0];
 if(summary.length!==1||!v||Object.keys(v).sort().join(',')!=='legacy,locked,pending,ready,stage'||v.stage!==1||v.ready!==1||!Number.isSafeInteger(v.legacy)||v.legacy<0||v.legacy>1000||![0,1].includes(v.pending)||![0,1].includes(v.locked))stop('TARGET_STATE');
 return {inventory,legacyAccounts:v.legacy,blocked:v.pending===1||v.locked===1,pending:v.pending===1,locked:v.locked===1,metrics};
}
async function getActive(c,fetcher){
 let r,b;
 try{r=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+c.account+'/workers/scripts/'+stage.NAME+'/deployments',{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+c.workerToken,accept:'application/json'},signal:AbortSignal.timeout(15000)});b=await r.json();}catch{stop('VERSION_UNKNOWN')}
 if(r?.ok!==true||r.redirected!==false||b?.success!==true)stop('VERSION_UNKNOWN');
 return activeVersion(b.result);
}
async function runInspect(env,mode,{fetcher=fetch,clock=Date.now,assertMain=()=>strictMain(env),log=console.log}={}){
 requestScope(env,mode);await assertMain();
 const c=stage.readConfig(env);assertTarget(c);
 const token=env.ZS_APP_STAGE_ANALYTICS_TOKEN;
 if(!token||[c.d1Token,c.workerToken,c.seed,c.lineSecret].includes(token))stop('ANALYTICS_CREDENTIAL');
 // DDL migration is special scope: retain the existing 70% reserve, not ordinary code-only 90%.
 const q=await checkQuota({account:c.account,token,fetcher,now:clock()});requireQuota(q,clock());
 const budget=createReadBudget(q,clock());
 await stage.proveDb(c,fetcher);
 const surface=await stage.proveWorker(c,{fresh:false,allowCron:true,fetcher});
 const liff=stage.liffIdFromSurface(c,surface),receipt=stage.receiptFromSurface(surface);
 if(liff!=='2012771887-50YzlwL5'||!receipt||!stage.masterFromSurface(surface)||!stage.longFromSurface(surface)||!stage.completeFromSurface(surface)||!stage.memberFromSurface(surface)||!stage.guestFromSurface(surface)||stage.notificationValidationFromSurface(surface))stop('LEGACY_SURFACE');
 stage.assertBindings(c,surface,stage.parseSetupApproval(env.ZS_APP_STAGE_SETUP_APPROVAL),liff,true,true,true,receipt,true,true,true,true);
 const before=await getActive(c,fetcher);
 const observed=await fixedInventory(c,fetcher,budget);
 const plan=await stageMigrationPlan(ROOT,observed.inventory);
 await assertMain();
 const after=await getActive(c,fetcher);
 if(before.version!==after.version||before.deployment!==after.deployment)stop('VERSION_CHANGED');
 requireQuota(q,clock());budget.assertOpen();
 const result={revision:env.GITHUB_SHA,runId:env.GITHUB_RUN_ID,observedAt:new Date(clock()).toISOString(),schemaDigest:plan.beforeDigest,plannedSchemaDigest:plan.afterDigest,planDigest:plan.digest,schemaObjects:observed.inventory.length,batchStatements:plan.batch.length,entry:plan.entry,legacyAccounts:observed.legacyAccounts,legacyPending:observed.pending,legacyLocked:observed.locked,quota:q,readMetrics:observed.metrics,active:after,closureVerified:false,deploymentAllowed:false};
 log('ZS_APP_STAGE_SHARED_ROLE_INSPECT: '+JSON.stringify(result));
 return result;
}
module.exports={MODE,readySql,requestScope,runInspect};
