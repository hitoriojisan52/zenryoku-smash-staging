#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process'),crypto=require('node:crypto');
const {practiceBonusEverySql}=require('../d1-staging/app-native/my-smash-bonus-rule.mjs');
const NAME='zenryoku-smash-app-native-business-stage',DBNAME=NAME+'-d1',MARK='ZS_APP_NATIVE_BUSINESS_STAGE_20261124';
const ROOT=path.resolve(__dirname,'..'),WRANGLER='wrangler@4.166.0';
const LIFF_SCHEMA='d1-staging/app-native/liff-auth-schema-candidate.sql';
const DELETE_SCHEMA='d1-staging/app-native/schedule-delete-guards-candidate.sql',CRON='0 15 * * *',LEGACY_CRON='*/15 * * * *';
const MEMBER_SCHEMA='d1-staging/app-native/member-guards-candidate.sql';
const RECEIPT_SCHEMA='d1-staging/app-native/receipt-guards-candidate.sql';
const LONG_SCHEMA='d1-staging/app-native/long-session-candidate.sql';
const DEVELOPER_SCHEMA='d1-staging/app-native/developer-candidate.sql';
const PIN_SCHEMA='d1-staging/app-native/developer-pin-candidate.sql';
const MASTER_SCHEMA='d1-staging/app-native/developer-master-candidate.sql';
const NOTIFICATION_SCHEMA='d1-staging/app-native/notification-candidate.sql';
const NOTIFICATION_VALIDATION_DAY='2026-11-28',NOTIFICATION_VALIDATION_DATE='2026-12-01',NOTIFICATION_VALIDATION_CRON='0-9 3 * * *',NOTIFICATION_VALIDATION_MARKER='20261128-private-follow-approved';
const NOTIFICATION_VALIDATION_PRACTICE='PR-SYN-notify-20261128-v1',NOTIFICATION_VALIDATION_OP='SYN-NOTIFY-20261128-V1',NOTIFICATION_VALIDATION_TYPE='stage.fixture.notification.v1',NOTIFICATION_VALIDATION_PLACE='【架空検証】LINE個別フォロー';
// Explicit user approval #517 comment 7205187555. No general send binding.
function notificationValidationRequest(marker,event,attempt){
 if(marker===undefined||marker==='')return false;
 if(marker!==NOTIFICATION_VALIDATION_MARKER||event!=='push'||attempt!=='1')stop('NOTIFICATION_VALIDATION_APPROVAL_REQUIRED');
 return true;
}
function notificationValidationBindings(){return [{name:'APP_NATIVE_NOTIFICATION_SEND_ENABLED',type:'plain_text',text:'true'},{name:'APP_NATIVE_NOTIFICATION_VALIDATION_DAY',type:'plain_text',text:NOTIFICATION_VALIDATION_DAY}];}
function notificationApplicationRequest(value,event,attempt){if(value===undefined||value==='')return false;if(value!=='20261128-application-send-approved'||event!=='push'||attempt!=='1')stop('APPLICATION_NOTICE_APPROVAL_REQUIRED');return true;}
function notificationApplicationBindings(){return [{name:'APP_NATIVE_NOTIFICATION_APPLICATION_SEND_ENABLED',type:'plain_text',text:'true'}];}
function notificationApplicationFromSurface(surface){const b=surface?.settings?.bindings;if(!Array.isArray(b))stop('NOTIFICATION_SURFACE_INVALID');const f=b.filter(x=>x.name==='APP_NATIVE_NOTIFICATION_APPLICATION_SEND_ENABLED');if(!f.length)return false;if(f.length!==1||f[0].type!=='plain_text'||f[0].text!=='true'||!b.some(x=>x.name==='APP_NATIVE_NOTIFICATION_ENABLED'&&x.type==='plain_text'&&x.text==='true')||b.some(x=>['APP_NATIVE_NOTIFICATION_SEND_ENABLED','APP_NATIVE_NOTIFICATION_VALIDATION_DAY','APP_NATIVE_NOTIFICATION_GROUP_ID'].includes(x.name)))stop('APPLICATION_NOTICE_SURFACE_INVALID');return true;}
const NOTIFICATION_FOLLOW_BINDING='APP_NATIVE_NOTIFICATION_FOLLOW_SEND_ENABLED';
function notificationFollowRequest(marker,event,attempt){if(!marker)return false;if(marker!=='20261128-independent-follow-approved'||event!=='push'||attempt!=='1')stop('NOTIFICATION_FOLLOW_APPROVAL_REQUIRED');return true;}
function notificationFollowBindings(){return [{name:NOTIFICATION_FOLLOW_BINDING,type:'plain_text',text:'true'}];}
function notificationFollowFromSurface(surface){
 const b=surface?.settings?.bindings;if(!Array.isArray(b))stop('NOTIFICATION_SURFACE_INVALID');
 const f=b.filter(x=>x.name===NOTIFICATION_FOLLOW_BINDING);if(!f.length)return false;
 if(f.length!==1||f[0].type!=='plain_text'||f[0].text!=='true'||!notificationApplicationFromSurface(surface)||b.some(x=>['APP_NATIVE_NOTIFICATION_SEND_ENABLED','APP_NATIVE_NOTIFICATION_VALIDATION_DAY','APP_NATIVE_NOTIFICATION_GROUP_ID'].includes(x.name)))stop('NOTIFICATION_FOLLOW_SURFACE_INVALID');
 return true;
}
function notificationValidationFromSurface(surface){
 const b=surface?.settings?.bindings;if(!Array.isArray(b))stop('NOTIFICATION_SURFACE_INVALID');
 const f=b.filter(x=>typeof x.name==='string'&&x.name.startsWith('APP_NATIVE_NOTIFICATION_')&&x.name!=='APP_NATIVE_NOTIFICATION_ENABLED'&&x.name!=='APP_NATIVE_NOTIFICATION_APPLICATION_SEND_ENABLED'&&x.name!==NOTIFICATION_FOLLOW_BINDING);
 if(!f.length)return false;
 if(f.length!==2||!notificationValidationBindings().every(y=>f.some(x=>x.name===y.name&&x.type===y.type&&x.text===y.text))||!b.some(x=>x.name==='APP_NATIVE_NOTIFICATION_ENABLED'&&x.type==='plain_text'&&x.text==='true'))stop('NOTIFICATION_SURFACE_INVALID');
 return true;
}
function notificationCronPair(cron){return Array.isArray(cron)&&cron.length===2&&cron.includes(CRON)&&cron.includes(NOTIFICATION_VALIDATION_CRON);}
const ENTRY_STAGE_MENU_CRON='*/5 * * * *';
function entryMenuCronTriple(cron){return Array.isArray(cron)&&cron.length===3&&new Set(cron).size===3&&cron.includes(ENTRY_STAGE_MENU_CRON)&&notificationCronPair(cron.filter(x=>x!==ENTRY_STAGE_MENU_CRON));}
// Ordinary stage deployments accept only the exact established menu surface.
function stageNotificationCronSurface(surface){
 return notificationCronPair(surface.cron)&&(notificationValidationFromSurface(surface)||notificationFollowFromSurface(surface))||
  entryMenuCronTriple(surface.cron)&&entryDeployment.entryStageMenuFromSurface(surface)&&notificationFollowFromSurface(surface);
}
function entryMenuSteadyState(surface){
 const enabled=entryDeployment.entryStageMenuFromSurface(surface),cron=surface.cron;
 if(!Array.isArray(cron)||enabled!==entryMenuCronTriple(cron)||cron.includes(ENTRY_STAGE_MENU_CRON)&&!enabled)stop('ENTRY_MENU_SURFACE_PARTIAL_NO_RETRY');
 if(enabled&&!notificationFollowFromSurface(surface))stop('ENTRY_MENU_SURFACE_PARTIAL_NO_RETRY');
 return enabled;
}

const TOURNAMENT_SCHEMA='d1-staging/app-native/my-smash-candidate.sql';
const ENTRY_SCHEMA='d1-staging/app-native/tournament-entry-schema-candidate.sql';
const entryDeployment=require('./tournament-entry-deployment-witness.cjs');
const {ENTRY_RELEASE_PAUSED,ENTRY_STAGE_VALIDATION,ENTRY_PAUSED_HTML}=require('../d1-staging/app-native/tournament-entry-release-policy.cjs');
const entryStageUpgrade=require('./tournament-entry-stage-upgrade.cjs');
const SMASH_READ_SCHEMA='d1-staging/app-native/my-smash-publication-candidate.sql';
const SMASH_STORE_SCHEMA='d1-staging/app-native/my-smash-store-candidate.sql';
const SMASH_MANAGED_SCHEMA='d1-staging/app-native/my-smash-managed-card-candidate.sql';
const SMASH_SAMPLE_SCHEMA='d1-staging/app-native/my-smash-sample-candidate.sql';
const SMASH_EXTRA_SCHEMAS=['d1-staging/app-native/my-smash-image-candidate.sql','d1-staging/app-native/my-smash-marks-candidate.sql'];
const SMASH_CATALOG_SEED='d1-staging/app-native/my-smash-catalog-candidate.sql';
const {open:openReceiptCapsule,receiptKey,validUrl}=require('./native-receipt-deployment-capsule.cjs');
const {verifyReceiptWitness,diagnosePendingReceipt}=require('./app-native-receipt-witness.cjs');
const {receiptSchemaState,requireReceiptManagementReady,receiptManagementFromSurface,activationRequest,activationPlan,executeActivation,receiptRecoveryFromSurface,recoveryActivationRequest,requireRecoveryReady,recoveryActivationPlan,receiptCloseFromSurface,closeActivationRequest,requireCloseReady,closeActivationPlan}=require('./receipt-management-deployment.cjs');
const financeDeployment=require('./finance-recovery-deployment.cjs');
const optionalDeployment=require('./optional-receipt-deployment.cjs');
const {verifyOptionalRollout}=require('./optional-receipt-rollout.cjs');
const receiptGuardState=(c,conf)=>receiptSchemaState(query(c,conf,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_receipt_%'"));
const {ensureLiff,idOk,ensureTallLiff}=require('./app-native-liff-provision.cjs');
const matchFixture=require('./app-native-match-fixture.cjs');
const messaging=require('./app-native-messaging-deploy.cjs');
const memberFriendshipDeploy=require('./member-friendship-deploy.cjs');
const lastAccessDeploy=require('./member-last-access-deployment.cjs');
const richMenu=require('./app-native-rich-menu-deploy.cjs');
const SCHEMA=[
 'd1-staging/migrations/0002_business_skeleton.sql',
 'd1-staging/phase38/app-native-candidate.sql',
 'd1-staging/phase39/initialization-guards-candidate.sql',
 'd1-staging/app-native/schedule-confirm-guards-candidate.sql',
 'd1-staging/app-native/schedule-auto-guards-candidate.sql',
 'd1-staging/app-native/auth-schema-candidate.sql',
 'd1-staging/app-native/business-stage-marker.sql'
];
const stop=code=>{throw Error('ZS_APP_STAGE_NO_GO_'+code);};
// Deployment-only diagnostics: never print raw error messages, URLs, headers or stacks.
let stagePostUploadPhase=null,stageUploadAcknowledged=false;
const stageTransientWitnessCodes=new Set(['UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT','UND_ERR_SOCKET','ECONNRESET','ETIMEDOUT','EAI_AGAIN']);
function stageWitnessErrorKind(error){
 if(error?.name==='TimeoutError')return 'TIMEOUT';
 if(error?.name==='AbortError')return 'ABORTED';
 const code=error?.cause?.code;
 if(stageTransientWitnessCodes.has(code))return code;
 if(error instanceof TypeError)return 'TYPE_ERROR';
 if(error instanceof ReferenceError)return 'REFERENCE_ERROR';
 if(error instanceof SyntaxError)return 'SYNTAX_ERROR';
 return 'UNCLASSIFIED';
}
// Ordinary code-only updates: let provider metadata settle before the first
// post-ACK read, without retrying or accepting any mismatched result.
async function settleOrdinaryStageUpload(wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),report=console.log){
 report('ZS_APP_STAGE_ORDINARY_POST_ACK_SETTLE: 10000ms; no retry');
 await wait(10000);
}
function stageWitnessPhase(phase){
 stagePostUploadPhase=phase;
 console.log('ZS_APP_STAGE_WORKER_WITNESS_PHASE: '+phase);
}
// Scope: fixed public static GETs only, at most one extra attempt across this witness group.
// Never retry upload, D1, an anonymous POST, an HTTP mismatch or an unknown exception.
function createStagePublicWitnessFetch(origin,fetcher,report=console.log,wait=()=>new Promise(resolve=>setTimeout(resolve,500))){
 let retryAvailable=true;
 return async function witnessFetch(url,options){
  try{return await fetcher(url,options);}catch(error){
   const kind=stageWitnessErrorKind(error);
   let u;try{u=new URL(url);}catch{throw error;}
   const safe=options?.method==='GET'&&options?.cache==='no-store'&&options?.redirect==='manual'&&options?.body===undefined&&u.origin===origin&&!u.username&&!u.password&&/^\/d1-app\/liff\/[a-z0-9-]+\.(?:js|css|webp)$/i.test(u.pathname)&&(!options.headers||(Object.getPrototypeOf(options.headers)===Object.prototype&&Object.keys(options.headers).every(key=>key==='if-none-match')));
   if(!retryAvailable||!safe||!(kind==='TIMEOUT'||stageTransientWitnessCodes.has(kind)))throw error;
   retryAvailable=false;
   report('ZS_APP_STAGE_PUBLIC_WITNESS_STATIC_RETRY: '+kind);
   await wait();
   return fetcher(url,{...options,signal:AbortSignal.timeout(10000)});
  }
 };
}
function need(env,n,re){const v=env[n]||'';if(!re.test(v))stop('CONFIG_'+n);return v;}
function readConfig(env){
 const account=need(env,'ZS_APP_STAGE_ACCOUNT_ID',/^[a-f0-9]{32}$/i);
 const id=need(env,'ZS_APP_STAGE_DB_ID',/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i);
 const origin=need(env,'ZS_APP_STAGE_ORIGIN',/^https:\/\/[a-z0-9.-]+\.workers\.dev$/);
 const u=new URL(origin);
 if(!u.hostname.startsWith(NAME+'.')||u.origin!==origin)stop('ORIGIN_MISMATCH');
 const channel=need(env,'ZS_APP_STAGE_LINE_CHANNEL_ID',/^\d{5,20}$/);
 if(channel==='2012602642')stop('EXISTING_LINE_CHANNEL_FORBIDDEN');
 const workerToken=need(env,'ZS_APP_STAGE_WORKER_TOKEN',/^[^\s]{20,500}$/);
 const d1Token=need(env,'ZS_APP_STAGE_D1_TOKEN',/^[^\s]{20,500}$/);
 const lineSecret=need(env,'ZS_APP_STAGE_LINE_SECRET',/^[a-f0-9]{32}$/i);
 const seed=need(env,'ZS_APP_STAGE_KEY_SEED',/^[A-Za-z0-9_-]{43,128}$/);
 if(workerToken===d1Token||seed===workerToken||seed===d1Token||env.ZS_APP_STAGE_DO_METADATA_TOKEN&&[workerToken,d1Token,lineSecret,seed,env.ZS_APP_STAGE_ANALYTICS_TOKEN,env.GH_TOKEN].includes(env.ZS_APP_STAGE_DO_METADATA_TOKEN))stop('SECRETS_NOT_SEPARATE');
 if(env.ZS_APP_STAGE_READY!=='true')stop('USER_NEW_RESOURCES_NOT_ATTESTED');
 return {account,id,origin,channel,workerToken,d1Token,lineSecret,seed,doMetadataToken:env.ZS_APP_STAGE_DO_METADATA_TOKEN,messaging:messaging.config(env,channel,lineSecret)};
}
function manual(env,mode){
 if(env.GITHUB_REPOSITORY!=='hitoriojisan52/zenryoku-smash-staging'||
    env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_RUN_ATTEMPT!=='1'||
    !((env.GITHUB_EVENT_NAME==='workflow_dispatch'&&(['update-auth','inspect','enable-setup'].includes(mode)||(mode==='update-schedule'&&require('./ordinary-stage-recovery.cjs').recoveryScopeAllowed(env))))||
      (env.GITHUB_EVENT_NAME==='push'&&(mode==='update-auth'||(mode==='advance-setup'&&env.ZS_APP_STAGE_SETUP_ACTIVATION==='20261124-approved')||(mode==='provision-test'&&env.ZS_APP_STAGE_SETUP_ACTIVATION==='20261124-test-auto-approved')||(mode==='update-schedule'&&env.ZS_APP_STAGE_SETUP_ACTIVATION==='20261124-schedule-test-approved')||(mode==='enable-liff'&&env.ZS_APP_STAGE_LIFF_ACTIVATION==='20261124-liff-test-approved')||(mode==='enable-schedule-complete'&&env.ZS_APP_STAGE_SCHEDULE_ACTIVATION==='20261124-delete-cron-test-approved')||mode==='inspect-schedule-acceptance'||(mode==='inspect-match-fixture'&&env.ZS_APP_STAGE_MATCH_FIXTURE_INSPECTION==='20261125-match-fixture-inspect')||(mode==='provision-match-fixture'&&env.ZS_APP_STAGE_MATCH_FIXTURE_ACTIVATION==='20261125-match-fixture-approved')||(mode==='enable-members'&&env.ZS_APP_STAGE_MEMBER_ACTIVATION==='20261124-members-test-approved')||(mode==='enable-guest'&&env.ZS_APP_STAGE_GUEST_ACTIVATION==='20261124-guest-test-approved')||(mode==='enable-receipt'&&env.ZS_APP_STAGE_RECEIPT_ACTIVATION==='20261124-receipt-test-approved')||(mode==='enable-messaging'&&env.ZS_APP_STAGE_MESSAGING_ACTIVATION==='20261125-messaging-test-approved')||(mode==='enable-rich-menu'&&env.ZS_APP_STAGE_RICH_MENU_ACTIVATION==='20261125-rich-menu-approved')||(mode==='upgrade-rich-menu'&&env.ZS_APP_STAGE_RICH_MENU_UPGRADE==='20261125-v2-approved')||(mode==='upgrade-rich-menu-v3'&&env.ZS_APP_STAGE_RICH_MENU_V3==='20261125-v3-approved')||(mode==='upgrade-rich-menu-v4'&&env.ZS_APP_STAGE_RICH_MENU_V4==='20261126-v4-approved')||(mode==='upgrade-participant-tall'&&env.ZS_APP_STAGE_PARTICIPANT_TALL==='20261126-tall-approved')||(mode==='enable-long-session'&&env.ZS_APP_STAGE_LONG_SESSION_ACTIVATION==='20261125-long-session-approved')||(mode==='enable-developer'&&env.ZS_APP_STAGE_DEVELOPER_ACTIVATION==='20261126-developer-approved')||(mode==='recover-developer'&&env.ZS_APP_STAGE_DEVELOPER_RECOVERY==='20261126-developer-recovery-approved')||(mode==='enable-developer-pin'&&env.ZS_APP_STAGE_DEVELOPER_PIN_ACTIVATION==='20261126-pin-approved')||(mode==='recover-developer-pin'&&env.ZS_APP_STAGE_DEVELOPER_PIN_RECOVERY==='20261126-pin-recovery-approved')||(mode==='enable-developer-master'&&env.ZS_APP_STAGE_DEVELOPER_MASTER_ACTIVATION==='20261126-master-approved')||(mode==='enable-notification-settings'&&env.ZS_APP_STAGE_NOTIFICATION_ACTIVATION==='20261126-settings-only-approved')))))stop('MANUAL_MAIN_ONLY');
}
const prefix='/workers/scripts/'+NAME;
const root=c=>'https://api.cloudflare.com/client/v4/accounts/'+c.account;
async function cf(c,token,endpoint,fetcher=fetch){
 let res,body;
 try{
  res=await fetcher(root(c)+endpoint,{method:'GET',headers:{authorization:'Bearer '+token,accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(15000)});
  body=await res.json();
 }catch{stop('METADATA_READ_FAILED');}
 if(!res.ok||res.redirected||body?.success!==true)stop('METADATA_READ_FAILED');
 return body.result;
}
// #899: prove bytes of the actual active 100% version, not latest draft content.
// Retain an immutable digest of the actual uploaded bytes; a rebuilt bundle is
// not equivalent evidence (revision, build time and potentially toolchain vary).
function workerBundleDigest(bundle){
 if(typeof bundle!=='string'||!bundle.trim())stop('BUNDLE_EMPTY');
 return crypto.createHash('sha256').update(bundle,'utf8').digest('hex');
}
// Fixed classifications only: no upstream response, module content or secrets.
function verifyVersionModuleDigest(result,version,expectedDigest,{earliest,latest}){
 if(result?.id!==version)stop('POST_UPLOAD_VERSION_NOT_PROVEN_ID');
 const at=Date.parse(result?.created_on);
 if(!Number.isFinite(at)||!Number.isFinite(earliest)||!Number.isFinite(latest)||at<earliest||at>latest)stop('POST_UPLOAD_VERSION_NOT_PROVEN_TIME');
 if(result.main_module!=='worker.mjs')stop('POST_UPLOAD_VERSION_NOT_PROVEN_MAIN');
 if(!Array.isArray(result.modules)||result.modules.length!==1)stop('POST_UPLOAD_VERSION_NOT_PROVEN_MODULE_COUNT');
 const m=result.modules[0];
 if(m?.name!=='worker.mjs'||m.content_type!=='application/javascript+module')stop('POST_UPLOAD_VERSION_NOT_PROVEN_MODULE_METADATA');
 if(typeof m.content_base64!=='string'||!m.content_base64||m.content_base64.length>Math.ceil(64*1024*1024/3)*4)stop('POST_UPLOAD_VERSION_NOT_PROVEN_CONTENT');
 const bytes=Buffer.from(m.content_base64,'base64');
 if(bytes.toString('base64')!==m.content_base64)stop('POST_UPLOAD_VERSION_NOT_PROVEN_ENCODING');
 if(typeof expectedDigest!=='string'||!/^[a-f0-9]{64}$/.test(expectedDigest)||crypto.createHash('sha256').update(bytes).digest('hex')!==expectedDigest)stop('POST_UPLOAD_VERSION_NOT_PROVEN_DIGEST');
}
// Historical single-use #899 recovery remains fail-closed and expired.
// A future recovery should use the original upload ACK digest, never a guessed
// build timestamp or a comparison with a newly generated bundle.
async function provePostUploadRecoveryVersion(c,bundle,fetcher=fetch){
 const before=entryStageUpgrade.activeVersion(await cf(c,c.workerToken,prefix+'/deployments',fetcher));
 const result=await cf(c,c.workerToken,'/workers/workers/'+encodeURIComponent(NAME)+'/versions/'+before.version+'?include=modules',fetcher);
 verifyVersionModuleDigest(result,before.version,workerBundleDigest(bundle),{earliest:Date.parse('2026-12-03T17:31:14Z'),latest:Date.parse('2026-12-03T17:32:46.999Z')});
 await assertPostUploadRecoveryVersion(c,before,fetcher);
 return before;
}
// #1066: compare the original acknowledged module, never a rebuilt timestamp/SHA.
async function proveV9ReadbackVersion(c,fetcher=fetch){
 const before=entryStageUpgrade.activeVersion(await cf(c,c.workerToken,prefix+'/deployments',fetcher));
 const result=await cf(c,c.workerToken,'/workers/workers/'+encodeURIComponent(NAME)+'/versions/'+before.version+'?include=modules',fetcher);
 verifyVersionModuleDigest(result,before.version,'228f810db3e7a184e7aa7afd750772d497842141b3597cf0dda9c9dac1080fcd',{earliest:Date.parse('2026-12-09T15:15:14Z'),latest:Date.parse('2026-12-09T15:15:16.999Z')});
 await assertPostUploadRecoveryVersion(c,before,fetcher);
 return before;
}
async function assertPostUploadRecoveryVersion(c,expected,fetcher=fetch){
 const actual=entryStageUpgrade.activeVersion(await cf(c,c.workerToken,prefix+'/deployments',fetcher));
 if(actual.deployment!==expected?.deployment||actual.version!==expected?.version)stop('POST_UPLOAD_VERSION_CHANGED');
}
async function proveDb(c,fetcher=fetch){
 const db=await cf(c,c.d1Token,'/d1/database/'+c.id,fetcher);
 if(db?.name!==DBNAME||db.uuid!==c.id)stop('DB_NAME_UUID_MISMATCH');
}
async function proveWorker(c,{fresh,fetcher=fetch,allowCron=false}={}){
 const s=await cf(c,c.workerToken,prefix+'/settings',fetcher);
 const sec=await cf(c,c.workerToken,prefix+'/secrets',fetcher);
 const cron=await cf(c,c.workerToken,prefix+'/schedules',fetcher);
 const sub=await cf(c,c.workerToken,prefix+'/subdomain',fetcher);
 if(!Array.isArray(s?.bindings)||!Array.isArray(sec)||!Array.isArray(cron?.schedules)||!(cron.schedules.length===0||(allowCron&&(cron.schedules.length===1&&[CRON,LEGACY_CRON].includes(cron.schedules[0].cron)||stageNotificationCronSurface({settings:s,cron:cron.schedules.map(x=>x.cron)})))))
  {if(c.postUploadRecovery||stagePostUploadPhase)console.log('ZS_APP_STAGE_WORKER_SURFACE_SHAPE: '+JSON.stringify({bindingsArray:Array.isArray(s?.bindings),secretsArray:Array.isArray(sec),schedulesArray:Array.isArray(cron?.schedules),cronCount:Array.isArray(cron?.schedules)?cron.schedules.length:null,allowCron,knownCron:Array.isArray(cron?.schedules)&&cron.schedules.every(x=>[CRON,LEGACY_CRON,NOTIFICATION_VALIDATION_CRON,ENTRY_STAGE_MENU_CRON].includes(x?.cron)),expectedPair:Array.isArray(cron?.schedules)&&notificationCronPair(cron.schedules.map(x=>x?.cron)),notificationValidationBindingPresent:Array.isArray(s?.bindings)&&s.bindings.some(x=>x?.name==='APP_NATIVE_NOTIFICATION_SEND_ENABLED'),notificationFollowBindingPresent:Array.isArray(s?.bindings)&&s.bindings.some(x=>x?.name===NOTIFICATION_FOLLOW_BINDING)}));stop('WORKER_SURFACE_NOT_VERIFIED');}
 if(sub?.enabled!==true)stop('WORKERS_DEV_DISABLED');
 if(fresh&&(s.bindings.length!==0||sec.length!==0))stop('WORKER_NOT_FRESH');
 // Scoped tokens may not list account-wide routes/domains. Manual attestation
 // required, but a known nonempty API response is never overridden.
 let domains,scripts;
 try{domains=await cf(c,c.workerToken,'/workers/domains?service='+encodeURIComponent(NAME),fetcher);}catch{}
 if(domains!==undefined&&(!Array.isArray(domains)||domains.length!==0))stop('CUSTOM_DOMAINS_NOT_EMPTY');
 try{scripts=await cf(c,c.workerToken,'/workers/scripts',fetcher);}catch{}
 if(scripts!==undefined){
  if(!Array.isArray(scripts))stop('ROUTES_UNKNOWN');
  const own=scripts.filter(x=>x?.id===NAME);
  if(own.length!==1)stop('WORKER_IDENTITY_UNKNOWN');
  if(Array.isArray(own[0].routes)&&own[0].routes.length!==0)stop('ROUTES_NOT_EMPTY');
 }
 return {settings:s,secrets:sec,cron:cron.schedules.map(x=>x.cron).sort((a,b)=>a===CRON?-1:b===CRON?1:a.localeCompare(b))};
}
function schemaText(){return SCHEMA.map(p=>fs.readFileSync(path.join(ROOT,p),'utf8')).join('\n');}
function expectedSchema(liff=false,deletion=false,memberState=false,receiptState=false,longState=false,developerState=false,pinState=false,masterState=false,notificationState=false,tournamentState=false,smashReadState=false,smashStoreState=false,smashExtraState=false,smashManagedState=false,smashSamplesState=false,entryState=false,entryVersion='current'){
 if(entryState&&!smashSamplesState)stop('ENTRY_SCHEMA_SCOPE');
 if(smashSamplesState&&!smashManagedState)stop('SMASH_SAMPLE_SCHEMA_SCOPE');
 if(smashManagedState&&!smashExtraState)stop('SMASH_MANAGED_SCHEMA_SCOPE');
 if(smashExtraState&&!smashStoreState)stop('SMASH_EXTRA_SCHEMA_SCOPE');
 if(smashStoreState&&!smashReadState)stop('SMASH_STORE_SCHEMA_SCOPE');
 if(smashReadState&&!tournamentState)stop('SMASH_READ_SCHEMA_SCOPE');
 if(tournamentState&&!notificationState)stop('TOURNAMENT_SCHEMA_SCOPE');
 if(notificationState&&!masterState)stop('NOTIFICATION_SCHEMA_SCOPE');
 if(masterState&&!pinState)stop('DEVELOPER_MASTER_SCHEMA_SCOPE');
 if(pinState&&!developerState)stop('DEVELOPER_PIN_SCHEMA_SCOPE');
 if(developerState&&!longState)stop('DEVELOPER_SCHEMA_SCOPE');
 if(longState&&!receiptState)stop('LONG_SCHEMA_SCOPE');
 if(receiptState&&!memberState)stop('RECEIPT_SCHEMA_SCOPE');
 if(memberState&&(!liff||!deletion))stop('MEMBER_SCHEMA_SCOPE');
 const sql=schemaText()+(liff?'\n'+fs.readFileSync(path.join(ROOT,LIFF_SCHEMA),'utf8'):'')+(deletion?'\n'+fs.readFileSync(path.join(ROOT,DELETE_SCHEMA),'utf8'):'')+(memberState?'\n'+fs.readFileSync(path.join(ROOT,MEMBER_SCHEMA),'utf8'):'')+(receiptState?'\n'+fs.readFileSync(path.join(ROOT,RECEIPT_SCHEMA),'utf8'):'')+(longState?'\n'+fs.readFileSync(path.join(ROOT,LONG_SCHEMA),'utf8'):'')+(developerState?'\n'+fs.readFileSync(path.join(ROOT,DEVELOPER_SCHEMA),'utf8'):'')+(pinState?'\n'+fs.readFileSync(path.join(ROOT,PIN_SCHEMA),'utf8'):'')+(masterState?'\n'+fs.readFileSync(path.join(ROOT,MASTER_SCHEMA),'utf8'):'')+(notificationState?'\n'+fs.readFileSync(path.join(ROOT,NOTIFICATION_SCHEMA),'utf8'):'')+(tournamentState?'\n'+fs.readFileSync(path.join(ROOT,TOURNAMENT_SCHEMA),'utf8'):'')+(smashReadState?'\n'+fs.readFileSync(path.join(ROOT,SMASH_READ_SCHEMA),'utf8'):'')+(smashStoreState?'\n'+fs.readFileSync(path.join(ROOT,SMASH_STORE_SCHEMA),'utf8'):'')+(smashExtraState?'\n'+smashExtraSql():'')+(smashManagedState?'\n'+smashManagedSql():'')+(smashSamplesState?'\n'+smashSampleSql():'');
 const names=(type)=>[...sql.matchAll(new RegExp('\\bCREATE\\s+'+type+'\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?([a-zA-Z_][a-zA-Z0-9_]*)','gi'))].map(m=>m[1]);
 const entry=entryState?entryDeployment.expectedEntrySchema(entryVersion):[];
 return {tables:[...new Set([...names('TABLE'),...entry.filter(x=>x[0]==='table').map(x=>x[1])])].sort(),triggers:[...new Set([...names('TRIGGER'),...entry.filter(x=>x[0]==='trigger').map(x=>x[1])])].filter(n=>!pinState||n!=='tr_p39_last_admin_update').filter(n=>!masterState||n!=='tr_developer_pin_last_admin_update').sort()};
}
function config(c,dir,assets,initialOverrides){
 const p=path.join(dir,'wrangler.json');
 const worker=path.join(ROOT,'d1-staging/app-native/business-stage-worker.mjs'),entry=path.join(dir,'entry.mjs');
 const miniAppWorker=path.join(ROOT,'d1-staging/app-native/miniapp-proof-stage.mjs');
 const miniMenuWorker=path.join(ROOT,'d1-staging/app-native/miniapp-menu.mjs');
 const rewardSchedule=path.join(ROOT,'d1-staging/app-native/stage-practice-reward-schedule.mjs');
 const ledgerRollout=path.join(ROOT,'d1-staging/app-native/stage-ledger-rollout.mjs');
 const entryCompute=path.join(ROOT,'d1-staging/app-native/stage-entry-transfer-compute.mjs');
 const miniMenuStage=require('./app-native-miniapp-menu-stage.cjs');
 const miniMenuAssets=miniMenuStage.stageLinkOnlyMenuAssets(ROOT);
 const nrImageEtags=require('./my-smash-nr-delivery.cjs').nrDeliveryEtags(assets);
 const revision=/^[a-f0-9]{40}$/.test(process.env.GITHUB_SHA||'')?process.env.GITHUB_SHA:null;
 const buildInfo=revision?{revision,builtAt:new Date().toISOString()}:null;
 fs.writeFileSync(entry,'import {DurableObject} from \"cloudflare:workers\";\nimport {dispatchStageTransfer,handleStageTransferCompute} from '+JSON.stringify(entryCompute)+';\nimport {handleBusinessStage,handleBusinessStageScheduled} from '+JSON.stringify(worker)+';\nimport {probeStageRequest} from '+JSON.stringify(miniAppWorker)+';\nimport * as stageMiniMenu from '+JSON.stringify(miniMenuWorker)+';\nimport {runStagePracticeRewardTick} from '+JSON.stringify(rewardSchedule)+';\nimport {stageLedgerFetch,stageLedgerScheduled} from '+JSON.stringify(ledgerRollout)+';\n'+require('./app-native-build-assets.cjs').buildAssetDeclarations(assets,initialOverrides,nrImageEtags,buildInfo)+'const miniMenuAssets='+JSON.stringify(miniMenuAssets)+';\nconst stageFetch=(req,env,ctx)=>stageLedgerFetch(req,env,(req,e)=>handleBusinessStage(req,e,{miniAppProof:probeStageRequest,miniMenu:{...stageMiniMenu,assets:miniMenuAssets},legacyAssets,nrInitialAssetOverrides,nrImageEtags,buildInfo,entryStageValidation:'+ENTRY_STAGE_VALIDATION+',entryStageMenuValidation:true,entryStageBenefitsValidation:true,waitUntil:ctx.waitUntil.bind(ctx)}),buildInfo,legacyAssets,miniMenuAssets);\nexport class EntryTransferCompute extends DurableObject {fetch(req){return handleStageTransferCompute(req,this.env,this.ctx,stageFetch);}}\nexport default {fetch:(req,env,ctx)=>dispatchStageTransfer(req,env,ctx,stageFetch),scheduled:async(controller,env)=>stageLedgerScheduled(controller,env,async(controller,e)=>{try{await handleBusinessStageScheduled(controller,e,{entryStageValidation:'+ENTRY_STAGE_VALIDATION+',entryStageMenuValidation:true,entryStageBenefitsValidation:true});}finally{await runStagePracticeRewardTick(controller,e);}},(controller,e,o)=>handleBusinessStageScheduled(controller,e,{...o,entryStageValidation:'+ENTRY_STAGE_VALIDATION+',entryStageMenuValidation:true,entryStageBenefitsValidation:true}))};\n');
 fs.writeFileSync(p,JSON.stringify({name:NAME,main:entry,
  compatibility_date:'2026-11-24',workers_dev:true,d1_databases:[{binding:'APP_NATIVE_BFF_DB',database_name:DBNAME,database_id:c.id}]}));
 return p;
}
function cli(c,token,args){
 if((c.postUploadRecovery||c.repairDeploy)&&args[0]!=='d1'&&!(args[0]==='deploy'&&args[1]==='--dry-run'))stop('POST_UPLOAD_WRITE_FORBIDDEN');
 if(c.entryOrdinaryHeadroomBudget&&args[0]==='d1')c.entryOrdinaryHeadroomBudget.assertReadOnly(args);
 // Only the relevant Cloudflare credential is supplied to the child process.
 const env={PATH:process.env.PATH,HOME:process.env.HOME,
  CLOUDFLARE_API_TOKEN:token,CLOUDFLARE_ACCOUNT_ID:c.account,WRANGLER_SEND_METRICS:'false',CI:'true'};
 const p=cp.spawnSync('npx',['--yes',WRANGLER,...args],{cwd:ROOT,env,encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
 if(p.error||p.status!==0){
  if(args[0]==='d1'){
   const msg=String(p.stderr||'')+' '+String(p.stdout||'');
   const reason=/too large|too long|too big|size limit|SQLITE_TOOBIG|statement length/i.test(msg)?'SIZE_LIMIT':/too many SQL variables|too many parameters/i.test(msg)?'PARAMETER_LIMIT':/expression tree|too many terms|parser stack/i.test(msg)?'EXPRESSION_LIMIT':/SQLITE_ERROR|syntax error|no such (column|table)/i.test(msg)?'SQL_ERROR':/unauthorized|authentication|permission|forbidden/i.test(msg)?'AUTH':/timeout|timed out|ETIMEDOUT/i.test(msg)||p.error?.code==='ETIMEDOUT'?'TIMEOUT':'UNCLASSIFIED';
   const i=args.indexOf('--command');
   console.error('ZS_APP_STAGE_D1_DIAGNOSTIC: '+reason+' commandBytes='+(i>=0?Buffer.byteLength(args[i+1]||''):0));
  }
  stop('CLI_'+args[0].toUpperCase()+'_FAILED_OR_UNKNOWN');
 }
 return p.stdout;
}
// Read usage already returned by Wrangler. Missing or malformed metadata is unknown, not zero.
function d1ReadMetrics(items){
 const sum=key=>{
  if(!Array.isArray(items)||!items.length)return null;
  let total=0;
  for(const item of items){
   const value=(item?.meta??item?.result?.meta)?.[key];
   if(!Number.isSafeInteger(value)||value<0||!Number.isSafeInteger(total+value))return null;
   total+=value;
  }
  return total;
 };
 return {rowsRead:sum('rows_read'),rowsWritten:sum('rows_written')};
}
function query(c,conf,sql){
 if(!sql.startsWith('SELECT ')||sql.includes(';'))stop('NOT_READ_ONLY');
 if(c.entryUpgradeBudget)c.entryUpgradeBudget.assertOpen();
 const raw=cli(c,c.d1Token,['d1','execute','APP_NATIVE_BFF_DB','--remote','--config',conf,'--command',sql,'--json']);
 try{
  const data=JSON.parse(raw),items=Array.isArray(data)?data:[data];
  if(items.some(x=>x?.success===false))stop('SQL_READ_FAILED');
  const rows=items.flatMap(x=>x?.results||x?.result?.results||[]);
  if(!Array.isArray(rows))stop('SQL_READ_SHAPE');
  // No SQL text, parameters, identifiers or result contents in diagnostics.
  const metrics=d1ReadMetrics(items);
  console.log('ZS_APP_STAGE_D1_READ_METRICS: '+JSON.stringify({commandBytes:Buffer.byteLength(sql),returned:rows.length,...metrics}));
  if(c.entryUpgradeBudget)c.entryUpgradeBudget.note(metrics);
  if(c.entryOrdinaryHeadroomBudget)c.entryOrdinaryHeadroomBudget.note(metrics);
  return rows;
 }catch(e){if(c.entryOrdinaryHeadroomBudget&&/^ZS_APP_STAGE_NO_GO_ORDINARY_QUOTA_[A-Z_]+$/.test(e?.message||''))throw e;stop('SQL_READ_FAILED');}
}
// Verify the replacement guard against both a known present and an absent main table before uploading code.
function verifyGuardMetadata(read){
 const names=read("SELECT name FROM pragma_table_list('zs_app_business_stage_guard') WHERE schema='main' AND name='zs_app_business_stage_guard' COLLATE BINARY AND type IN ('table','virtual','shadow') UNION ALL SELECT name FROM pragma_table_list('zs_app_native_integration_guard') WHERE schema='main' AND name='zs_app_native_integration_guard' COLLATE BINARY AND type IN ('table','virtual','shadow')");
 if(!Array.isArray(names)||names.length!==1||names[0]?.name!=='zs_app_business_stage_guard')stop('GUARD_METADATA_MISMATCH');
}
const objects=(c,conf,type)=>query(c,conf,"SELECT name FROM sqlite_master WHERE type='"+type+"' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name").map(x=>x.name);
function verifySchema(c,conf,{initial=false,setupState=false,scheduleState=false,liff=false,deletion=false,memberState=false,guestState=false,receiptState=false,longState=false,developerState=false,pinState=false,masterState=false,notificationState=false,tournamentState=false,smashReadState=false,smashStoreState=false,smashExtraState=false,smashMutationState=false,notificationValidationState=false,notificationFollowState=false,smashManagedState=false,smashSamplesState=false,entryState=false,entryVersion='current',lastAccessState=false}={}){
 if(lastAccessState&&(!memberState||!developerState))stop('LAST_ACCESS_SCHEMA_SCOPE');
 if(entryState&&!smashMutationState)stop('ENTRY_SCHEMA_SCOPE');
 if(smashSamplesState&&!smashManagedState)stop('SMASH_SAMPLE_SCHEMA_SCOPE');
 if(smashManagedState&&!smashMutationState)stop('SMASH_MANAGED_SCHEMA_SCOPE');
 if(smashMutationState&&!smashExtraState)stop('SMASH_MUTATION_SCHEMA_SCOPE');
 if(receiptState&&!guestState)stop('RECEIPT_SCHEMA_SCOPE');
 if(guestState&&!memberState)stop('GUEST_SCHEMA_SCOPE');
 const schema=expectedSchema(liff,deletion,memberState,receiptState,longState,developerState,pinState,masterState,notificationState,tournamentState,smashReadState,smashStoreState,smashExtraState,smashManagedState,smashSamplesState,entryState,entryVersion);
 if(lastAccessState){if(!lastAccessDeploy.schemaState(query(c,conf,lastAccessDeploy.namespaceSql)))stop('LAST_ACCESS_SCHEMA_MISSING');schema.tables.push(lastAccessDeploy.table);schema.tables.sort();}
 const receiptOverlay=receiptState?receiptGuardState(c,conf):{installed:false,extraNames:[]};
 const actualTriggers=objects(c,conf,'trigger');
 const {inspectLedgerOverlay,ledgerNamespaceSql}=require('../d1-staging/app-native/stage-ledger-rollout.mjs');
 const ledgerOverlay=inspectLedgerOverlay(query(c,conf,ledgerNamespaceSql));
 const ledgerDefs=ledgerOverlay?require('../d1-staging/app-native/ledger-integrity.mjs').ledgerIntegrityDefinitions:[];
 if(ledgerOverlay){
  if(initial||!scheduleState||!memberState)stop('LEDGER_OVERLAY_SCOPE');
  const certified=query(c,conf,"SELECT revision,certified_revision,write_open FROM app_native_ledger_integrity WHERE singleton=1");
  if(certified.length!==1||!Number.isSafeInteger(certified[0].revision)||certified[0].revision<0||certified[0].revision!==certified[0].certified_revision||certified[0].write_open!==0)stop('LEDGER_OVERLAY_UNCERTIFIED');
 }

 const parkingOverlay=require('./stage-parking-schema-shape.cjs');
 const parking=parkingOverlay.inspectParkingSchema(query(c,conf,parkingOverlay.namespaceSql));
 if(parking.present&&(!scheduleState||!memberState))stop('PARKING_SCHEMA_SCOPE');
 schema.tables.push(...parking.tables);schema.tables.sort();
 const optionalOverlay=optionalDeployment.optionalOverlayState(receiptOverlay.closeInstalled===true,actualTriggers.some(x=>x.startsWith('tr_native_optional_receipt_'))?query(c,conf,optionalDeployment.optionalInventorySql):[]);
 const financeOverlay=financeDeployment.financeSchemaState(actualTriggers.some(x=>x.startsWith('tr_native_finance_close_'))?query(c,conf,financeDeployment.namespaceSql):[]);
 if(financeOverlay.installed&&(!receiptOverlay.closeInstalled||!memberState||!developerState))stop('FINANCE_RECOVERY_SCHEMA_SCOPE');
 if(optionalOverlay.installed&&!financeOverlay.installed)stop('OPTIONAL_RECEIPT_SCHEMA_SCOPE');
 for(const type of ['table','trigger']){
  const actual=type==='trigger'?actualTriggers:objects(c,conf,type),expected=type==='table'?schema.tables.concat(ledgerDefs.filter(x=>x[0]==='app_native_ledger_integrity').map(x=>x[0])).sort():schema.triggers.concat(receiptOverlay.extraNames,financeOverlay.extraNames,optionalOverlay.extraNames,parking.triggers,ledgerDefs.filter(x=>x[0].startsWith('tr_')).map(x=>x[0])).sort();
  if(JSON.stringify(actual)!==JSON.stringify(expected))stop('SCHEMA_'+type.toUpperCase()+'_MISMATCH');
 }
 if(tournamentState)entryDeployment.inspectEntryDeployment(sql=>query(c,conf,sql),{expect:entryState?'ready':'absent',version:entryVersion});
 else if(query(c,conf,entryDeployment.namespaceSql).length)stop('ENTRY_SCHEMA_WITHOUT_TOURNAMENT');
 if(tournamentState){
  const tournament=fs.readFileSync(path.join(ROOT,TOURNAMENT_SCHEMA),'utf8').match(/CREATE (?:TABLE|(?:UNIQUE )?INDEX) app_(?:smash|tournament)_[\s\S]*?;/g)||[];
  const read=smashReadState?(fs.readFileSync(path.join(ROOT,SMASH_READ_SCHEMA),'utf8').match(/CREATE TABLE app_smash_publication[\s\S]*?;/g)||[]):[];
  const store=smashStoreState?smashStoreDefinitions():[];
  const expected=tournament.concat(read,store,smashExtraState?smashExtraDefinitions():[],smashManagedState?[smashManagedDefinition()]:[],smashSamplesState?smashSampleDefinitions():[]),actual=query(c,conf,"SELECT type,name,tbl_name,sql FROM sqlite_master WHERE (type IN ('table','index') AND (name LIKE 'app_smash_%' OR name LIKE 'app_tournament_%')) OR (type='trigger' AND name LIKE 'tr_smash_%') OR name='app_liff_sessions_live_browser' ORDER BY name");
  const readIndexes=require('./q29-read-index-catalog.cjs'),indexOverlay=readIndexes.inspectOverlay(actual.filter(r=>readIndexes.definitions.some(d=>d.name===r.name)));
  if(indexOverlay==='installed'){
   if(!liff||!smashStoreState||!ledgerOverlay)stop('Q29_READ_INDEX_SCOPE');
   expected.push(...readIndexes.definitions.map(d=>d.sql));
  }
  const norm=x=>x.replace(/\s+/g,'').replace(/;$/,'');
  if(tournament.length!==10||smashReadState&&read.length!==2||actual.length!==expected.length||JSON.stringify(expected.map(norm).sort())!==JSON.stringify(actual.map(x=>norm(x.sql)).sort()))stop('SMASH_NAMESPACE_SCHEMA_DEFINITION_MISMATCH');
  const w=query(c,conf,tournamentWitnessSql());if(w.length!==1||w[0].settings!==1||w[0].bad!==0)stop('TOURNAMENT_WITNESS_MISMATCH');
 }
 if(!tournamentState){const readIndexes=require('./q29-read-index-catalog.cjs');if(readIndexes.inspectOverlay(query(c,conf,readIndexes.inventorySql))!=='absent')stop('Q29_READ_INDEX_SCOPE');}
 if(smashReadState&&!smashMutationState){
  const w=query(c,conf,smashReadWitnessSql());if(w.length!==1||w[0].settings!==1||w[0].members!==0||w[0].inactive!==1)stop('SMASH_READ_WITNESS_MISMATCH');
 }
 if(smashExtraState&&!smashMutationState){const w=query(c,conf,smashExtraEmptySql());if(w.length!==1||w[0].n!==0)stop('SMASH_EXTRA_NOT_EMPTY');}
 if(smashStoreState&&!smashMutationState){
  const w=query(c,conf,smashStorePreviewWitnessSql());
  if(w.length!==1||w[0].epoch!==1||w[0].paused!==1||w[0].control!==1||w[0].n!==0)stop('SMASH_STORE_PREVIEW_WITNESS_MISMATCH');
  const rows=query(c,conf,smashCatalogWitnessSql());
  if(JSON.stringify(rows.map(x=>[x.card_id,x.rarity,x.owner_member_id,x.enabled,x.display_name,x.art_key]))!==JSON.stringify(smashCatalogExpected()))stop('SMASH_CATALOG_WITNESS_MISMATCH');
 }
 if(smashMutationState){
  const scope=query(c,conf,"SELECT (SELECT COUNT(*) FROM app_smash_publication WHERE singleton_key='smash' AND scope='developer' AND version=1) AS settings,(SELECT COUNT(*) FROM app_smash_publication_members) AS members");if(scope.length!==1||scope[0].settings!==1||scope[0].members!==0)stop('SMASH_VALIDATION_SCOPE_CHANGED');
  const w=query(c,conf,smashLiveWitnessSql(smashManagedState));if(w.length!==1||w[0].bad!==0)stop('SMASH_LIVE_WITNESS_MISMATCH');
  if(smashManagedState){const x=query(c,conf,smashManagedWitnessSql());if(x.length!==1||x[0].bad!==0)stop('SMASH_MANAGED_WITNESS_MISMATCH');}
  if(smashSamplesState){const x=query(c,conf,smashSampleWitnessSql());if(x.length!==1||x[0].bad!==0)stop('SMASH_SAMPLE_WITNESS_MISMATCH');}
  const rows=query(c,conf,smashCatalogWitnessSql().replace(' ORDER BY',' WHERE c.rarity IN (\'N\',\'R\') ORDER BY'));
  const edits=query(c,conf,smashFixedCatalogEditSql());
  if(!smashFixedCatalogMatches(rows,edits))stop('SMASH_LIVE_FIXED_CATALOG_MISMATCH');
 }
 if(notificationState){
  const expected=fs.readFileSync(path.join(ROOT,NOTIFICATION_SCHEMA),'utf8').match(/CREATE TABLE app_notification_[\s\S]*?;/g)||[];
  const actual=query(c,conf,"SELECT sql FROM sqlite_master WHERE type='table' AND name LIKE 'app_notification_%'");
  const norm=x=>x.replace(/\s+/g,'').replace(/;$/,'');
  if(expected.length!==3||actual.length!==3||JSON.stringify(expected.map(norm).sort())!==JSON.stringify(actual.map(x=>norm(x.sql)).sort()))stop('NOTIFICATION_SCHEMA_DEFINITION_MISMATCH');
  const w=query(c,conf,notificationWitnessSql(notificationValidationState,notificationFollowState));if(w.length!==1||w[0].settings!==1||w[0].bad!==0)stop('NOTIFICATION_WITNESS_MISMATCH');if(notificationValidationState){const n=query(c,conf,notificationValidationRunSql());if(n.length!==1||n[0].bad!==0)stop('NOTIFICATION_VALIDATION_RUN_MISMATCH');}if(notificationFollowState){const n=query(c,conf,notificationFollowRunSql());if(n.length!==1||n[0].bad!==0)stop('NOTIFICATION_FOLLOW_RUN_MISMATCH');}
 }
 if(longState){
  const expected=fs.readFileSync(path.join(ROOT,LONG_SCHEMA),'utf8').match(/CREATE TABLE app_session_windows[\s\S]*?;/)?.[0];
  const actual=query(c,conf,"SELECT sql FROM sqlite_master WHERE type='table' AND name='app_session_windows'");
  const norm=x=>x.replace(/\s+/g,'').replace(/;$/,'');
  if(!expected||actual.length!==1||typeof actual[0].sql!=='string'||norm(actual[0].sql)!==norm(expected))stop('LONG_SCHEMA_DEFINITION_MISMATCH');
  const bad=query(c,conf,"SELECT COUNT(*) AS n FROM app_session_windows w LEFT JOIN app_auth_browsers b ON b.browser_hash=w.browser_hash WHERE b.browser_hash IS NULL OR NOT (w.source='liff' AND EXISTS(SELECT 1 FROM app_liff_sessions s WHERE s.session_hash=w.session_hash AND s.browser_hash=w.browser_hash) OR w.source='oidc' AND EXISTS(SELECT 1 FROM app_auth_sessions s WHERE s.session_hash=w.session_hash AND s.browser_hash=w.browser_hash))");
  if(bad.length!==1||bad[0].n!==0)stop('LONG_SCHEMA_WINDOW_WITNESS');
 }
 if(developerState){
  const source=fs.readFileSync(path.join(ROOT,DEVELOPER_SCHEMA),'utf8')+(pinState?'\n'+fs.readFileSync(path.join(ROOT,PIN_SCHEMA),'utf8'):'')+(masterState?'\n'+fs.readFileSync(path.join(ROOT,MASTER_SCHEMA),'utf8'):'');
  const tables=source.match(/CREATE TABLE app_developer_[\s\S]*?;/g)||[],triggers=(source.match(/CREATE TRIGGER tr_developer_[\s\S]*?END;/g)||[]).filter(x=>!masterState||!x.startsWith('CREATE TRIGGER tr_developer_pin_last_admin_update\n'));
  const actual=query(c,conf,"SELECT sql FROM sqlite_master WHERE (type='table' AND name LIKE 'app_developer_%') OR (type='trigger' AND name LIKE 'tr_developer_%')");
  const norm=x=>x.replace(/\s+/g,'').replace(/;$/,'');
  if(tables.length!==(masterState?5:pinState?4:2)||triggers.length!==(masterState?13:pinState?9:5)||actual.length!==tables.length+triggers.length||JSON.stringify(actual.map(x=>norm(x.sql)).sort())!==JSON.stringify(tables.concat(triggers).map(norm).sort()))stop('DEVELOPER_SCHEMA_DEFINITION_MISMATCH');
  const rows=query(c,conf,developerWitnessSql());
  if(rows.length!==1||rows[0].accounts!==1||rows[0].bad!==0||rows[0].auditBad!==0)stop('DEVELOPER_WITNESS_MISMATCH');
  if(pinState){const p=query(c,conf,developerPinWitnessSql(masterState));if(p.length!==1||![0,1].includes(p[0].configured)||p[0].bad!==0)stop('DEVELOPER_PIN_WITNESS_MISMATCH');}
  if(masterState){const k=query(c,conf,developerMasterWitnessSql());if(k.length!==1||![0,1].includes(k[0].configured)||k[0].bad!==0)stop('DEVELOPER_MASTER_WITNESS_MISMATCH');}
 }
 if(memberState){
  const witness=query(c,conf,"SELECT (SELECT COUNT(*) FROM pragma_table_info('app_auth_sessions') WHERE name='member_binding' AND type='TEXT' AND \"notnull\"=1 AND dflt_value='''!legacy''')+(SELECT COUNT(*) FROM pragma_table_info('app_liff_sessions') WHERE name='member_binding' AND type='TEXT' AND \"notnull\"=1 AND dflt_value='''!legacy''') AS columns,(SELECT COUNT(*) FROM pragma_index_list('registration_requests') WHERE name='ux_native_member_pending' AND \"unique\"=1 AND partial=1)+(SELECT COUNT(*) FROM pragma_index_list('withdrawal_history') WHERE name='ux_native_member_withdrawal' AND \"unique\"=1 AND partial=0) AS indexes");
  if(witness.length!==1||witness[0].columns!==2||witness[0].indexes!==2)stop('MEMBER_SCHEMA_MISMATCH');
 }
 const marker=query(c,conf,"SELECT COUNT(*) AS n FROM zs_app_business_stage_guard WHERE marker='"+MARK+"' AND auth_only=1");
 if(marker.length!==1||marker[0].n!==1)stop('GUARD_MISMATCH');
 const tables=schema.tables.filter(n=>n!=='zs_app_business_stage_guard'&&(initial||(!n.startsWith('app_auth_')&&!n.startsWith('app_liff_')&&n!=='app_session_windows'&&!n.startsWith('app_developer_')&&!n.startsWith('app_notification_')&&!n.startsWith('app_smash_')&&!n.startsWith('app_tournament_')&&!n.startsWith('app_entry_'))));
 if(setupState||scheduleState){const parkingCheck=verifyStageParkingForSetup(sql=>query(c,conf,sql),tables,parking,
  !initial&&scheduleState&&memberState?crypto.createHmac('sha256',c.seed).update('zs-app-stage-audit-v1').digest('hex'):null,!initial&&scheduleState&&memberState?c.seed:null,deletion);
 const rows=query(c,conf,setupWitnessSql(parkingCheck.tables,scheduleState,deletion,memberState,guestState,receiptState,developerState,pinState,masterState,notificationState,receiptOverlay.installed,receiptOverlay.recoveryInstalled===true,receiptOverlay.closeInstalled===true,financeOverlay.installed,optionalOverlay.installed,lastAccessState,parkingCheck.configureThrough,parkingCheck.archivedProofs));const state=memberState?verifyMemberSetupWitness(rows,developerState,developerState?query(c,conf,developerRegistrationWitnessSql()):null):classifySetupWitness(rows);if(memberState){verifyManagedProxyProofs(sql=>query(c,conf,sql),crypto.createHmac('sha256',c.seed).update('zs-app-stage-audit-v1').digest('hex'));const locks=query(c,conf,scheduleParticipationLockWitnessSql());if(locks.length!==1||locks[0].bad!==0)stop('SCHEDULE_PARTICIPATION_LOCK_AUDIT_WITNESS');const auto=query(c,conf,attendanceAutoWitnessSql());if(auto.length!==1||auto[0].n!==0)stop('ATTENDANCE_AUTO_AUDIT_WITNESS');matchFixture.inspect(sql=>query(c,conf,sql),c.seed);}return state;}
 const rows=query(c,conf,'SELECT ('+tables.map(n=>'(SELECT COUNT(*) FROM '+n+')').join('+')+') AS n');
 if(rows.length!==1||rows[0].n!==0)stop('BUSINESS_OR_INITIAL_ROWS_NOT_EMPTY');
}

 // One read-only snapshot; never return names, LINE IDs, amounts, dates or IDs.
// Participation is now a legitimate native business state. Permit only
// records linked to the immutable operation receipts and approved member
// identities. Collection creation remains disconnected: payments must be
// empty in the dedicated stage until the collection feature is connected.
function attendanceAutoWitnessSql(){return "SELECT (SELECT COUNT(*) FROM operation_audit a LEFT JOIN operation_audit o ON o.operation_id=json_extract(a.result_json,'$.sourceOperationId') WHERE a.operation='attendance.auto_absent' AND (a.actor_member_id IS NOT NULL OR substr(a.operation_id,1,4)<>'ABS-' OR length(a.operation_id)<>68 OR length(COALESCE(json_extract(a.result_json,'$.requestHash'),''))<>64 OR COALESCE(o.operation,'') NOT IN ('attendance.submit','attendance.proxy','participant.change') OR o.target_id IS NOT a.target_id OR json_extract(o.result_json,'$.response.attendanceStatus') IS NOT 'undecided' OR json_extract(a.result_json,'$.response.attendanceStatus') IS NOT 'absent' OR json_extract(a.result_json,'$.response.operationId') IS NOT a.operation_id OR json_extract(a.result_json,'$.response.sourceVersion') IS NOT json_extract(o.result_json,'$.response.version') OR json_extract(a.result_json,'$.response.practiceId') IS NOT json_extract(o.result_json,'$.response.practiceId') OR json_extract(a.result_json,'$.response.participantId') IS NOT json_extract(o.result_json,'$.response.participantId') OR (o.operation='attendance.submit' AND json_extract(o.result_json,'$.response.participantId') IS NOT o.actor_member_id) OR (o.operation='attendance.proxy' AND (json_extract(o.result_json,'$.response.action') IS NOT 'create' OR json_extract(o.result_json,'$.response.actorMemberId') IS NOT o.actor_member_id OR json_extract(o.result_json,'$.response.version') IS NOT 0)) OR (o.operation='participant.change' AND json_extract(o.result_json,'$.response.action') IS NOT 'edit') OR json_extract(a.result_json,'$.response.effectiveAt') IS NOT strftime('%Y-%m-%dT%H:%M:%fZ',json_extract(o.result_json,'$.response.autoAbsentOn')||' 00:00:00','-9 hours') OR a.timestamp_raw<json_extract(a.result_json,'$.response.effectiveAt') OR (SELECT COUNT(*) FROM operation_audit z WHERE z.operation='attendance.auto_absent' AND json_extract(z.result_json,'$.sourceOperationId')=o.operation_id)<>1)) AS n";}
// Use SQLite scalar JSON extraction (->>) to keep this combined witness under D1's 32 KiB statement cap; parenthesize concatenated scalars.
function participationWitnessClauses(fixture=matchFixture,developerState=false){
 const knownMember=x=>"(EXISTS(SELECT 1 FROM members m WHERE m.member_id="+x+") OR EXISTS(SELECT 1 FROM withdrawal_history h WHERE h.member_id="+x+" AND h.state='completed'))";
 return [
  "(SELECT COUNT(*) FROM attendances a WHERE a.category NOT IN ('member','student','visitor','duty','shuttle') OR a.attending NOT IN (0,1) OR a.version<0 OR NOT EXISTS(SELECT 1 FROM practices p WHERE p.practice_id=a.practice_id AND p.enabled=1) OR (NOT "+knownMember('a.registered_by_member_id')+" AND NOT "+fixture.attendanceScope('a')+") OR (a.category<>'visitor' AND (a.registered_by_member_id IS NOT a.participant_id OR NOT COALESCE((a.participant_id,a.practice_id||'|'||a.participant_id) IN(SELECT actor_member_id,target_id FROM operation_audit WHERE operation='attendance.submit' AND actor_member_id IS NOT NULL AND target_id IS NOT NULL),0))"+(developerState?" AND NOT COALESCE((a.registered_by_member_id,a.practice_id||'|'||a.participant_id) IN(SELECT actor_member_id,target_id FROM operation_audit WHERE operation='attendance.proxy'),0)":"")+") OR (a.category='visitor' AND (SELECT COUNT(*) FROM visitor_requests v WHERE v.practice_id=a.practice_id AND v.participant_id=a.participant_id AND v.status='approved' AND v.requested_by_member_id IS a.registered_by_member_id AND v.name=a.display_name AND v.name_kana=a.name_kana AND v.memo=a.remark)<>1))",
  "(SELECT COUNT(*) FROM visitor_requests v WHERE v.status NOT IN ('pending','approved','rejected','withdrawn') OR v.version<0 OR (NOT "+knownMember('v.requested_by_member_id')+" AND NOT "+fixture.visitorScope('v')+") OR (NOT EXISTS(SELECT 1 FROM practices p WHERE p.practice_id=v.practice_id AND p.enabled=1) AND NOT ("+fixture.initialVisitor('v')+" AND EXISTS(SELECT 1 FROM practices p WHERE p.practice_id=v.practice_id AND p.enabled=0))) OR v.participant_id IN(SELECT participant_id FROM visitor_requests GROUP BY participant_id HAVING COUNT(*)<>1) OR (NOT "+fixture.visitorScope('v')+" AND NOT EXISTS(SELECT 1 FROM operation_audit o WHERE (o.operation='visitor.request' OR (o.operation='visitor.admin-add' AND o.result_json->>'$.response.status'='approved' AND o.result_json->>'$.response.version'=1)) AND o.actor_member_id=v.requested_by_member_id AND o.target_id=v.request_id AND o.result_json->>'$.response.participantId'=v.participant_id AND o.result_json->>'$.response.practiceId'=v.practice_id)) OR (v.status='approved' AND NOT EXISTS(SELECT 1 FROM attendances a WHERE a.practice_id=v.practice_id AND a.participant_id=v.participant_id AND a.category='visitor' AND a.registered_by_member_id IS v.requested_by_member_id)) OR (v.status<>'approved' AND EXISTS(SELECT 1 FROM attendances a WHERE a.participant_id=v.participant_id)) OR (NOT "+fixture.initialVisitor('v')+" AND NOT EXISTS(SELECT 1 FROM operation_audit o WHERE o.operation_id=v.last_operation_id AND ((o.operation IN ('visitor.request','visitor.admin-add','visitor.decide','visitor.modify') AND o.target_id=v.request_id AND o.result_json->>'$.response.status'=v.status AND o.result_json->>'$.response.version'=v.version) OR (o.operation='participant.change' AND v.status='approved' AND o.target_id=v.practice_id||'|'||v.participant_id AND EXISTS(SELECT 1 FROM visitor_decision_archive x WHERE x.operation_id=o.operation_id AND x.request_id=v.request_id AND x.action='participant.edit' AND x.before_json->>'$.version'=v.version-1))))))",
  "(SELECT COUNT(*) FROM participant_action_archive x LEFT JOIN operation_audit o ON o.operation_id=x.operation_id AND o.actor_member_id=x.actor_member_id WHERE x.status<>'completed' OR x.action NOT IN ('edit','delete') OR o.operation_id IS NULL OR o.operation NOT IN ('attendance.submit','participant.change','visitor.modify','visitor.decide') OR x.before_json->>'$.attendance.practice_id' IS NOT x.practice_id OR x.before_json->>'$.attendance.participant_id' IS NOT x.participant_id OR o.result_json->>'$.response.practiceId' IS NOT x.practice_id OR o.result_json->>'$.response.participantId' IS NOT x.participant_id)",
  "(SELECT COUNT(*) FROM visitor_decision_archive x LEFT JOIN operation_audit o ON o.operation_id=x.operation_id AND o.actor_member_id=x.actor_member_id WHERE x.status<>'completed' OR o.operation_id IS NULL OR o.operation NOT IN ('visitor.decide','visitor.modify','participant.change') OR COALESCE(x.before_json->>'$.request.request_id',x.before_json->>'$.request_id') IS NOT x.request_id OR o.result_json->>'$.response.practiceId' IS NOT x.practice_id OR (o.operation<>'participant.change' AND o.target_id IS NOT x.request_id))",
  "(SELECT COUNT(*) FROM operation_audit o WHERE o.operation IN ('attendance.submit','participant.change','visitor.request','visitor.admin-add','visitor.decide','visitor.modify') AND (o.actor_member_id IS NULL OR NOT "+knownMember('o.actor_member_id')+" OR o.result_json->>'$.response.operationId' IS NOT o.operation_id OR length(COALESCE(o.result_json->>'$.requestHash',''))<>64 OR (o.operation IN ('attendance.submit','participant.change') AND o.target_id IS NOT ((o.result_json->>'$.response.practiceId')||'|'||(o.result_json->>'$.response.participantId'))) OR (o.operation LIKE 'visitor.%' AND o.target_id IS NOT o.result_json->>'$.response.requestId')))"
 ];
}
function collectionWitnessClauses(){
 const known=x=>"(EXISTS(SELECT 1 FROM members m WHERE m.member_id="+x+") OR EXISTS(SELECT 1 FROM withdrawal_history h WHERE h.member_id="+x+" AND h.state='completed'))";
 const fee="((CASE a.category WHEN 'member' THEN 800 WHEN 'student' THEN 400 WHEN 'visitor' THEN 1000 WHEN 'duty' THEN 400 WHEN 'shuttle' THEN 400 END)*(CASE p.hours WHEN 2 THEN 6 WHEN 3 THEN 7 WHEN 4 THEN 8 END)+799)/800*100";
 const den=[10000,5000,1000,500,100,50,10,5,1],cashTotal=den.map(n=>"("+n+"*json_extract(c.counts_json,'$.\""+n+"\"'))").join('+');
 return [
 "(SELECT COUNT(*) FROM payments y LEFT JOIN attendances a ON a.practice_id=y.practice_id AND a.participant_id=y.participant_id WHERE a.participant_id IS NULL OR a.attending<>1 OR y.version<1 OR NOT "+known('y.updated_by_member_id')+" OR NOT EXISTS(SELECT 1 FROM operation_audit o WHERE o.operation='payment' AND o.actor_member_id=y.updated_by_member_id AND o.target_id=y.practice_id||'|'||y.participant_id AND o.timestamp_raw=y.updated_at_raw AND json_extract(o.result_json,'$.response.version')=y.version AND json_extract(o.result_json,'$.response.completed')=y.completed))",
 "(SELECT COUNT(*) FROM practices p JOIN ledger_rows l ON l.row_id='P-'||p.practice_id WHERE p.enabled=1 AND (l.income_yen<>l.adjustment_yen+COALESCE((SELECT SUM("+fee+") FROM attendances a JOIN payments y ON y.practice_id=a.practice_id AND y.participant_id=a.participant_id AND y.completed=1 WHERE a.practice_id=p.practice_id AND a.attending=1),0) OR l.expense_yen<0))",
 "(SELECT COUNT(*) FROM cash_audits c WHERE c.version<1 OR NOT "+known('c.updated_by_member_id')+" OR NOT EXISTS(SELECT 1 FROM practices p WHERE p.practice_id=c.practice_id AND p.practice_date=c.audit_date AND p.enabled=1) OR json_valid(c.counts_json)<>1 OR (SELECT COUNT(*) FROM json_each(c.counts_json))<>9 OR "+den.map(n=>"(json_type(c.counts_json,'$.\""+n+"\"') IS NOT 'integer' OR json_extract(c.counts_json,'$.\""+n+"\"') NOT BETWEEN 0 AND 9999)").join(" OR ")+" OR c.cash_total_yen<>("+cashTotal+") OR c.difference_yen<>c.cash_total_yen-c.book_balance_yen OR NOT EXISTS(SELECT 1 FROM operation_audit o WHERE o.operation='cash.save' AND o.target_id=c.practice_id AND o.actor_member_id=c.updated_by_member_id AND o.timestamp_raw=c.updated_at_raw AND json_extract(o.result_json,'$.response.version')=c.version AND json_extract(o.result_json,'$.response.actual')=c.cash_total_yen AND json_extract(o.result_json,'$.response.bookBalance')=c.book_balance_yen AND json_extract(o.result_json,'$.response.difference')=c.difference_yen AND json(json_extract(o.result_json,'$.response.counts'))=json(c.counts_json)))",
 "(SELECT COUNT(*) FROM operation_audit o WHERE o.operation IN ('payment','category','adjustment','expense','cash.save') AND (NOT "+known('o.actor_member_id')+" OR length(COALESCE(json_extract(o.result_json,'$.requestHash'),''))<>64 OR json_extract(o.result_json,'$.response.operationId') IS NOT o.operation_id OR o.target_id IS NOT CASE WHEN o.operation IN ('payment','category') THEN json_extract(o.result_json,'$.response.practiceId')||'|'||json_extract(o.result_json,'$.response.participantId') ELSE json_extract(o.result_json,'$.response.practiceId') END))"
 ];
}
function ledgerWitnessClauses(receiptState=false){
 const known=x=>"(EXISTS(SELECT 1 FROM members m WHERE m.member_id="+x+") OR EXISTS(SELECT 1 FROM withdrawal_history h WHERE h.member_id="+x+" AND h.state='completed'))";
 return [
  "(SELECT COUNT(*) FROM (SELECT balance_yen, SUM(income_yen-expense_yen+CASE WHEN kind='opening' THEN balance_yen ELSE 0 END) OVER (ORDER BY ledger_date,CASE kind WHEN 'opening' THEN 0 WHEN 'practice' THEN 1 WHEN 'reimbursement' THEN 2 ELSE 3 END,row_id) AS calculated FROM ledger_rows) WHERE balance_yen<>calculated)",
  "(SELECT COUNT(*) FROM ledger_rows l WHERE "+(receiptState?"(l.receipt_file_id<>'' AND l.kind NOT IN ('practice','reimbursement'))":"l.receipt_file_id<>''")+" OR (l.kind<>'practice' AND l.income_yen<0) OR (l.kind IN ('reimbursement','other') AND (l.practice_id IS NOT NULL OR l.publish_operation_id IS NOT NULL OR l.adjustment_yen<>0 OR NOT "+known('l.created_by_member_id')+" OR (l.kind='reimbursement' AND (l.income_yen<>0 OR l.expense_yen<=0 OR l.item='' OR l.payee='')) OR (l.kind='other' AND l.income_yen=0 AND l.expense_yen=0) OR (SELECT COUNT(*) FROM operation_audit o WHERE o.operation='ledger.change' AND o.target_id=l.row_id AND json_extract(o.result_json,'$.response.action')='add' AND o.actor_member_id=l.created_by_member_id)<>1)))",
  "(SELECT COUNT(*) FROM operation_audit o WHERE o.operation='ledger.change' AND (NOT "+known('o.actor_member_id')+" OR length(COALESCE(json_extract(o.result_json,'$.requestHash'),''))<>64 OR json_extract(o.result_json,'$.response.operationId') IS NOT o.operation_id OR json_extract(o.result_json,'$.response.rowId') IS NOT o.target_id OR COALESCE(json_extract(o.result_json,'$.response.action'),'') NOT IN ('add','edit','delete','confirm','unlock') OR (json_extract(o.result_json,'$.response.action')='add' AND (json_type(o.result_json,'$.before') IS NOT 'null' OR json_extract(o.result_json,'$.after.row_id') IS NOT o.target_id)) OR (json_extract(o.result_json,'$.response.action')='delete' AND (json_extract(o.result_json,'$.before.row_id') IS NOT o.target_id OR json_type(o.result_json,'$.after') IS NOT 'null' OR EXISTS(SELECT 1 FROM ledger_rows l WHERE l.row_id=o.target_id))) OR (json_extract(o.result_json,'$.response.action') IN ('edit','confirm','unlock') AND (json_extract(o.result_json,'$.before.row_id') IS NOT o.target_id OR json_extract(o.result_json,'$.after.row_id') IS NOT o.target_id))))"
 ];
}
function matchWitnessClauses(){
 const known=x=>"(EXISTS(SELECT 1 FROM members m WHERE m.member_id="+x+") OR EXISTS(SELECT 1 FROM withdrawal_history h WHERE h.member_id="+x+" AND h.state='completed'))";
 return [
 "(SELECT COUNT(*) FROM operation_audit o WHERE o.operation='match.change' AND json_extract(o.result_json,'$.response.action')='restore' AND NOT EXISTS(SELECT 1 FROM operation_audit d JOIN match_delete_archive_chunks c ON c.operation_id=d.operation_id AND c.practice_id=d.target_id WHERE d.operation_id=json_extract(o.result_json,'$.response.sourceDeleteOperationId') AND d.operation='match.change' AND d.target_id=o.target_id AND d.rowid<o.rowid AND json_extract(d.result_json,'$.response.action')='delete' AND json_extract(d.result_json,'$.response.archiveSha')=json_extract(o.result_json,'$.response.sourceArchiveSha') AND c.status='completed'))",
 "(SELECT COUNT(*) FROM (SELECT target_id,json_extract(result_json,'$.response.sourceDeleteOperationId') AS source,COUNT(*) AS n FROM operation_audit WHERE operation='match.change' AND json_extract(result_json,'$.response.action')='restore' GROUP BY target_id,source HAVING n<>1))",
 "(SELECT COUNT(*) FROM match_sessions s WHERE NOT EXISTS(SELECT 1 FROM practices p WHERE p.practice_id=s.practice_id AND p.enabled=1) OR NOT EXISTS(SELECT 1 FROM match_revision_chunks c JOIN match_operation_audit a ON a.operation_id=c.operation_id AND a.practice_id=c.practice_id WHERE c.practice_id=s.practice_id AND c.revision_id=s.active_revision_id AND c.stage='ready' AND a.session_version=s.session_version AND json_extract(a.details,'$.settingsVersion')=s.settings_version))",
 "(SELECT COUNT(*) FROM (SELECT practice_id,revision_id,COUNT(*) n,MIN(chunk_index) lo,MAX(chunk_index) hi,MIN(chunk_total) mn,MAX(chunk_total) mx,COUNT(DISTINCT sha256) sh,COUNT(DISTINCT operation_id) ops FROM match_revision_chunks GROUP BY practice_id,revision_id) WHERE lo<>1 OR hi<>n OR mn<>n OR mx<>n OR sh<>1 OR ops<>1)",
 "(SELECT COUNT(*) FROM match_revision_chunks c WHERE c.stage<>'ready' OR length(c.sha256)<>64 OR NOT EXISTS(SELECT 1 FROM match_sessions s WHERE s.practice_id=c.practice_id) OR NOT EXISTS(SELECT 1 FROM match_operation_audit a WHERE a.operation_id=c.operation_id AND a.practice_id=c.practice_id AND json_extract(a.details,'$.revisionId')=c.revision_id AND json_extract(a.details,'$.sha256')=c.sha256))",
 "(SELECT COUNT(*) FROM match_operation_audit a WHERE NOT "+known('a.actor_member_id')+" OR NOT EXISTS(SELECT 1 FROM operation_audit o WHERE o.operation_id=a.operation_id AND o.operation='match.change' AND o.target_id=a.practice_id AND o.actor_member_id=a.actor_member_id AND json_extract(o.result_json,'$.response.action')=a.action AND json_extract(o.result_json,'$.response.revisionId')=json_extract(a.details,'$.revisionId')) OR NOT EXISTS(SELECT 1 FROM match_revision_chunks c WHERE c.operation_id=a.operation_id AND c.practice_id=a.practice_id))",
 "(SELECT COUNT(*) FROM match_delete_archive_chunks x WHERE x.status<>'completed' OR NOT EXISTS(SELECT 1 FROM operation_audit o WHERE o.operation_id=x.operation_id AND o.operation='match.change' AND o.target_id=x.practice_id AND o.actor_member_id=x.archived_by_member_id AND json_extract(o.result_json,'$.response.action')='delete' AND length(json_extract(o.result_json,'$.response.archiveSha'))=64))",
 "(SELECT COUNT(*) FROM (SELECT operation_id,practice_id,COUNT(*) n,MIN(chunk_index) lo,MAX(chunk_index) hi,MIN(chunk_count) mn,MAX(chunk_count) mx FROM match_delete_archive_chunks GROUP BY operation_id,practice_id) WHERE lo<>1 OR hi<>n OR mn<>n OR mx<>n)",
 "(SELECT COUNT(*) FROM operation_audit o WHERE o.operation='match.change' AND (NOT "+known('o.actor_member_id')+" OR length(COALESCE(json_extract(o.result_json,'$.requestHash'),''))<>64 OR json_extract(o.result_json,'$.response.operationId') IS NOT o.operation_id OR json_extract(o.result_json,'$.response.practiceId') IS NOT o.target_id OR (json_extract(o.result_json,'$.response.action')='delete' AND NOT EXISTS(SELECT 1 FROM match_delete_archive_chunks x WHERE x.operation_id=o.operation_id AND x.practice_id=o.target_id))))"
 ];
}
function guestWitnessClauses(){
 const known=id=>" (EXISTS(SELECT 1 FROM members m WHERE m.member_id="+id+") OR EXISTS(SELECT 1 FROM withdrawal_history h WHERE h.member_id="+id+" AND h.state='completed'))";
 // A schedule delete atomically moves the links into the immutable, chunked
 // schedule archive. A match-only delete merely revokes the live links.
 // Join both forms of custody to the same immutable issue receipts.
 // The archive SHA/chunk integrity is also checked by verifyScheduleArchive.
 const archiveCte="WITH archives AS (SELECT operation_id,practice_id,group_concat(snapshot_chunk,'') AS snapshot FROM (SELECT operation_id,practice_id,snapshot_chunk FROM practice_delete_archive_chunks ORDER BY operation_id,chunk_index) GROUP BY operation_id,practice_id),"+
 " archived AS (SELECT a.practice_id AS archived_practice_id, a.operation_id AS delete_operation_id, json_extract(j.value,'$.token_hash') AS token_hash,json_extract(j.value,'$.practice_id') AS practice_id,json_extract(j.value,'$.expires_at_raw') AS expires_at_raw,json_extract(j.value,'$.revoked_at_raw') AS revoked_at_raw,json_extract(j.value,'$.issued_by_member_id') AS issued_by_member_id,json_extract(j.value,'$.created_at_raw') AS created_at_raw FROM archives a,json_each(a.snapshot,'$.related.guest_links') j),"+
 " custody AS (SELECT token_hash,practice_id,expires_at_raw,revoked_at_raw,issued_by_member_id,created_at_raw,0 AS archived FROM guest_links UNION ALL SELECT token_hash,practice_id,expires_at_raw,revoked_at_raw,issued_by_member_id,created_at_raw,1 FROM archived) ";
 const linkInvalid="g.token_hash IS NULL OR length(g.token_hash)<>64 OR g.token_hash GLOB '*[^0-9a-f]*' OR g.issued_by_member_id IS NULL OR NOT "+known('g.issued_by_member_id')+" OR strftime('%Y-%m-%dT%H:%M:%fZ',g.created_at_raw) IS NOT g.created_at_raw OR g.created_at_raw IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ',g.created_at_raw,'+8 hours') IS NOT g.expires_at_raw OR (g.revoked_at_raw IS NOT NULL AND (strftime('%Y-%m-%dT%H:%M:%fZ',g.revoked_at_raw) IS NOT g.revoked_at_raw OR g.revoked_at_raw<g.created_at_raw))";
 const receiptMatch="o.operation='match.share.issue' AND o.target_id=g.practice_id AND o.actor_member_id=g.issued_by_member_id AND o.timestamp_raw=g.created_at_raw AND json_extract(o.result_json,'$.response.tokenHash')=g.token_hash AND json_extract(o.result_json,'$.response.expiresAt')=g.expires_at_raw";
 return [
  "("+archiveCte+"SELECT (SELECT COUNT(*) FROM archives a LEFT JOIN operation_audit o ON o.operation_id=a.operation_id AND o.operation='schedule.delete' AND o.target_id=a.practice_id WHERE o.operation_id IS NULL OR json_type(a.snapshot,'$.related.guest_links') IS NOT 'array' OR json_extract(a.snapshot,'$.practiceId') IS NOT a.practice_id OR json_array_length(a.snapshot,'$.related.guest_links') IS NOT json_extract(o.result_json,'$.response.removed.閲覧リンク') OR (json_array_length(a.snapshot,'$.related.guest_links')>0 AND json_extract(a.snapshot,'$.practice.enabled') IS NOT 1))"+
  "+(SELECT COUNT(*) FROM archived g JOIN operation_audit o ON o.operation_id=g.delete_operation_id WHERE g.practice_id IS NOT g.archived_practice_id OR g.created_at_raw>o.timestamp_raw OR g.revoked_at_raw>o.timestamp_raw OR EXISTS(SELECT 1 FROM practices p WHERE p.practice_id=g.practice_id))"+
  "+(SELECT COUNT(*) FROM custody g WHERE "+linkInvalid+" OR (g.archived=0 AND (NOT EXISTS(SELECT 1 FROM practices p WHERE p.practice_id=g.practice_id AND p.enabled=1) OR (g.revoked_at_raw IS NULL AND NOT EXISTS(SELECT 1 FROM members m WHERE m.member_id=g.issued_by_member_id AND m.active=1)))) OR (SELECT COUNT(*) FROM operation_audit o WHERE "+receiptMatch+")<>1)"+
  "+(SELECT COUNT(*) FROM (SELECT token_hash FROM custody GROUP BY token_hash HAVING COUNT(*)<>1))"+
  "+(SELECT COUNT(*) FROM operation_audit o WHERE o.operation IN ('match.share.issue','match.share.revoke') AND (o.actor_member_id IS NULL OR NOT "+known('o.actor_member_id')+" OR length(COALESCE(json_extract(o.result_json,'$.requestHash'),''))<>64 OR json_extract(o.result_json,'$.response.operationId') IS NOT o.operation_id OR json_extract(o.result_json,'$.response.practiceId') IS NOT o.target_id OR (o.operation='match.share.issue' AND (SELECT COUNT(*) FROM custody g WHERE "+receiptMatch+")<>1) OR (o.operation='match.share.revoke' AND (json_type(o.result_json,'$.response.revoked') IS NOT 'integer' OR json_extract(o.result_json,'$.response.revoked')<0)))))"
 ];
}
// Candidate for the future pin-enabled deploy gate; strict zero-admin witness.
function developerZeroAdminProofSql(masterState=false){
 return "EXISTS(SELECT 1 FROM app_developer_accounts d JOIN members m ON m.member_id=d.member_id JOIN app_developer_pin_state p ON p.member_id=d.member_id JOIN operation_audit a ON a.actor_member_id=d.member_id AND a.target_id=d.member_id AND a.operation='developer.self_role' JOIN app_developer_switches x ON a.operation_id='DEV-'||x.request_event AND x.member_id=d.member_id JOIN app_developer_pin_events e ON e.event_hash=x.confirmation_event AND e.member_id=d.member_id WHERE m.active=1 AND m.is_admin=0 AND d.elevated=0 AND d.phrase_hash IS NOT NULL AND length(d.phrase_hash)=64 AND d.role_version=x.expected_version+1 AND x.state='completed' AND x.to_role IN ('member','duty') AND p.duty_override=CASE WHEN x.to_role='duty' THEN 1 ELSE 0 END AND json_extract(a.result_json,'$.response.version')=d.role_version AND json_extract(a.result_json,'$.response.to')=x.to_role AND e.kind='verified' AND (SELECT COUNT(*) FROM operation_audit pa WHERE pa.operation='developer.pin_change' AND pa.actor_member_id=d.member_id AND pa.target_id=d.member_id)=p.pin_version AND (SELECT COUNT(*) FROM app_developer_accounts)=1"+(masterState?" AND p.recovery_hash IS NULL AND EXISTS(SELECT 1 FROM app_developer_master_credentials k WHERE k.member_id=p.member_id AND k.pin_version=p.pin_version)":"")+")";
}
// The ordinary setup query is near D1's SQL length limit. Keep it byte-for-byte
// unchanged and verify the already-validated parking overlay in one short read.
function verifyInactiveParkingForSetup(read,tables,parking){
 if(!parking.present)return tables;
 const name='practice_parking_requests';
 if(parking.tables.length!==1||parking.tables[0]!==name||tables.filter(n=>n===name).length!==1)stop('PARKING_SETUP_INVENTORY_MISMATCH');
 const rows=read("SELECT (SELECT COUNT(*) FROM practice_parking_requests) AS pending_rows,(SELECT COUNT(*) FROM practices WHERE parking_enabled IS NOT 0 OR parking_open IS NOT 0 OR parking_confirmed IS NOT 0 OR parking_revision IS NOT 0) AS modified_rows");
 if(rows.length!==1||rows[0]?.pending_rows!==0||rows[0]?.modified_rows!==0)stop('PARKING_SETUP_NOT_INACTIVE');
 return tables.filter(n=>n!==name);
}
function verifyStageParkingForSetup(read,tables,parking,key,stageSeed,deletion=false){
 const witness=require('./stage-parking-history-witness.cjs');
 const archivedProofs=parking.present&&deletion&&key?witness.verifyAllArchivedParking(read(witness.archivedParkingSql),key,verifyScheduleArchiveRows,()=>read(witness.extendedArchivedSql)):[];
 const withArchive=proof=>archivedProofs.length?{...proof,archivedProofs}:proof;
 try{return withArchive({tables:verifyInactiveParkingForSetup(read,tables,parking),configureThrough:0});}
 catch(error){
  if(!key||error?.message!=='ZS_APP_STAGE_NO_GO_PARKING_SETUP_NOT_INACTIVE')throw error;
 }
 const snapshot=read(witness.rehearsalSql);
 // Fixed refusal reasons distinguish unsupported record shapes without exposing any row values.
 let proof;
 try{proof=witness.verifyRehearsalSnapshot(snapshot,key,stageSeed,archivedProofs.length);}
 catch(original){
  // Original conditions stay first. Only an independently replayed signed
  // extended history and an identical immediate readback can add evidence.
  // Do not turn an arbitrary read failure into a new acceptance path.
  if(!/^ZS_APP_STAGE_NO_GO_PARKING_HISTORY_UNVERIFIED_(REQUESTS_OR_SNAPSHOT|PARKING_STATUS|STATE_MISMATCH|EXACT_SCHEDULE_HISTORY|RECEIPT|RECEPTION_PROOF|AUDIT_COVERAGE)$/.test(original?.message||''))throw original;
  let extended;
  try{extended=read(witness.extendedRehearsalSql);}catch{throw original;}
  // The first snapshot and extended read must refer to the same audit cursor
  // and global totals. Require all contemporaneous state, not merely counts.
  const prior=snapshot[0],next=extended[0];
  if(!prior||!next||['requests','parking_operations','audit_cursor','modified'].some(k=>prior[k]!==next[k]))throw original;
  // A bounded projection of the same schedule and legacy audit set must
  // equal the first read, not only the aggregate counts.
  try{
   const projection=JSON.parse(next.states).map(p=>{
    const {requests,...base}=p;
    return {...base,ops:p.ops.filter(a=>!['attendance.submit','attendance.proxy','participant.change','member.manage.withdraw'].includes(a.op)).map(a=>{
     const {target,...old}=a;return old;
    })};
   });
   if(JSON.stringify(projection)!==JSON.stringify(JSON.parse(prior.states)))throw original;
   proof=witness.verifyExtendedRehearsalSnapshot(extended,key,stageSeed,archivedProofs.length);
  }catch{throw original;}
  const repeat=read(witness.extendedRehearsalSql);
  if(JSON.stringify(extended)!==JSON.stringify(repeat))stop('PARKING_HISTORY_CONCURRENT_CHANGE');
 }
 console.log('ZS_APP_STAGE_PARKING_HISTORY_VERIFIED: '+JSON.stringify({practices:proof.verified,deletedOperations:archivedProofs.length}));
 return withArchive({tables:tables.filter(n=>n!=='practice_parking_requests'),configureThrough:proof.configureThrough});
}
function parkingArchiveAuditCondition(proofs){
 if(!Array.isArray(proofs)||proofs.length>20||new Set(proofs.map(p=>p?.rowid)).size!==proofs.length)stop('PARKING_ARCHIVE_PROOF_SCOPE');
 const text=x=>"'"+x.replaceAll("'","''")+"'";
 return proofs.map(p=>{
  if(!Number.isSafeInteger(p.rowid)||p.rowid<1||!(/^[A-Za-z0-9_-]{12,80}$/.test(p.id||''))||
   !(/^[A-Za-z0-9_-]{3,100}$/.test(p.actor||''))||!(/^PR-[A-Za-z0-9_-]{8,96}$/.test(p.target||''))||
   !['parking.configure','parking.set-open','parking.confirm'].includes(p.op)||!(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(p.at||''))||
   typeof p.receipt!=='string'||p.receipt.length>4096||p.receipt.includes(';'))stop('PARKING_ARCHIVE_PROOF_SCOPE');
  return "(rowid="+p.rowid+" AND operation_id="+text(p.id)+" AND operation="+text(p.op)+" AND actor_member_id="+text(p.actor)+" AND target_id="+text(p.target)+" AND timestamp_raw="+text(p.at)+" AND result_json="+text(p.receipt)+" AND NOT EXISTS(SELECT 1 FROM practices p WHERE p.practice_id=operation_audit.target_id) AND EXISTS(SELECT 1 FROM practice_delete_archive_chunks ar WHERE ar.practice_id=operation_audit.target_id AND ar.status='completed'))";
 }).join(" OR ");
}
function setupWitnessSql(tables,allowSchedule=false,deletion=false,memberState=false,guestState=false,receiptState=false,developerState=false,pinState=false,masterState=false,notificationState=false,receiptTrashState=false,receiptRecoveryState=false,receiptCloseState=false,financeRecoveryState=false,optionalReceiptState=false,lastAccessState=false,parkingConfigureThrough=0,parkingArchivedProofs=[]){
 const archiveCondition=parkingArchiveAuditCondition(parkingArchivedProofs);
 if(archiveCondition&&(!allowSchedule||!memberState||!deletion))stop('PARKING_ARCHIVE_PROOF_SCOPE');
 if(!Number.isSafeInteger(parkingConfigureThrough)||parkingConfigureThrough<0||parkingConfigureThrough&&(!allowSchedule||!memberState))stop('PARKING_HISTORY_SCOPE');
 if(lastAccessState&&(!allowSchedule||!deletion||!memberState||!guestState||!receiptState||!developerState))stop('LAST_ACCESS_WITNESS_SCOPE');
 if(optionalReceiptState&&(!receiptCloseState||!financeRecoveryState))stop('OPTIONAL_RECEIPT_WITNESS_SCOPE');
 if(financeRecoveryState&&(!receiptCloseState||!memberState||!developerState))stop('FINANCE_RECOVERY_WITNESS_SCOPE');
 if(receiptCloseState&&!receiptRecoveryState)stop('RECEIPT_CLOSE_WITNESS_SCOPE');
 if(receiptRecoveryState&&!receiptTrashState)stop('RECEIPT_RECOVERY_WITNESS_SCOPE');
 if(receiptTrashState&&!receiptState)stop('RECEIPT_TRASH_WITNESS_SCOPE');
 if(notificationState&&!masterState)stop('NOTIFICATION_WITNESS_SCOPE');
 if(masterState&&!pinState)stop('DEVELOPER_MASTER_WITNESS_SCOPE');
 if(pinState&&!developerState)stop('DEVELOPER_PIN_WITNESS_SCOPE');
 if(developerState&&!receiptState)stop('DEVELOPER_WITNESS_SCOPE');
 if(receiptState&&!guestState)stop('RECEIPT_WITNESS_SCOPE');
 if(deletion&&!allowSchedule||memberState&&!deletion||guestState&&!memberState)stop('SCHEMA_WITNESS_INVALID');
 const rest=tables.filter(n=>!['members','app_setup_state','ledger_rows','operation_audit',...(allowSchedule?['practices']:[]),...(deletion?['practice_delete_archive_chunks']:[]),...(memberState?['registration_requests','withdrawal_history','duty_teams','team_memberships','attendances','visitor_requests','participant_action_archive','visitor_decision_archive','payments','cash_audits','match_sessions','match_revision_chunks','match_operation_audit','match_delete_archive_chunks']:[]),...(guestState?['guest_links']:[]),...(lastAccessState?[lastAccessDeploy.table]:[])].includes(n));
 // When every business table has a specific witness (guest enabled), no
 // generic empty-table witness remains. Require the exact known inventory
 // instead of rejecting a legitimate zero-length remainder.
 if(guestState){
  const inventory=expectedSchema(true,true,true).tables.filter(n=>n!=='zs_app_business_stage_guard'&&!n.startsWith('app_auth_')&&!n.startsWith('app_liff_'));
  if(lastAccessState){inventory.push(lastAccessDeploy.table);inventory.sort();}
  if(JSON.stringify([...tables].sort())!==JSON.stringify(inventory))stop('SCHEMA_WITNESS_INVALID');
 }
 if((!rest.length&&!guestState)||rest.some(n=>!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(n)))stop('SCHEMA_WITNESS_INVALID');
 const ledger=allowSchedule?" WHERE kind='opening'":"",audits=allowSchedule?" WHERE operation IN ('setup.admin','setup.opening')":"";
 const other=rest.map(n=>"(SELECT COUNT(*) FROM "+n+")");
 // This table is deliberately non-empty after real foreground access. Keep
 // its exact DDL check and validate the row shape instead of demanding zero rows.
 if(lastAccessState)other.push("(SELECT COUNT(*) FROM app_member_last_access WHERE typeof(member_id)<>'text' OR length(member_id) NOT BETWEEN 3 AND 100 OR member_id GLOB '*[^A-Za-z0-9_-]*' OR typeof(last_access_at)<>'integer' OR last_access_at<=0 OR last_access_at>8640000000000)");
 // The same snapshot can count both distinct audit-invalid predicates in a single scan.
 // Preserve the sum (a row that violates both must still count twice) and archive exceptions.
 const unknownAudit="operation NOT IN ('setup.admin','setup.opening','schedule.add','schedule.confirm','schedule.edit'"+(memberState?",'schedule.participation-lock'":"")+(deletion?",'schedule.delete','schedule.auto'":"")+(memberState?",'member.apply','member.manage.decide','member.manage.edit','member.manage.role','member.manage.withdraw','attendance.submit','attendance.auto_absent','participant.change','visitor.request','visitor.decide','visitor.modify','payment','category','adjustment','expense','cash.save','ledger.change','match.change','stage.fixture.match.v1'":"")+(guestState?",'match.share.issue','match.share.revoke'":"")+(receiptState?",'receipt.claim','receipt.attach'":"")+(receiptTrashState?",'receipt.trash.claim','receipt.trash.done'":"")+(receiptRecoveryState?",'receipt.abort'":"")+(receiptCloseState?",'receipt.close'":"")+(financeRecoveryState?",'finance.close'":"")+(optionalReceiptState?",'receipt.optional.stage','receipt.optional.ready'":"")+(developerState?",'developer.enroll','developer.self_role','member.manage.manual_register','attendance.proxy'":"")+(pinState?",'developer.pin_change'":"")+(notificationState?",'notification.setting','notification.business.claim','notification.business.result','stage.fixture.notification.v1'":"")+")"+(parkingConfigureThrough?" AND NOT (operation IN ('parking.configure','parking.set-open') AND rowid<="+parkingConfigureThrough+" AND EXISTS(SELECT 1 FROM practices p WHERE p.practice_id=operation_audit.target_id))":"")+(archiveCondition?" AND NOT ("+archiveCondition+")":"");
 const malformedMemberAudit="(operation='member.apply' AND actor_member_id IS NOT NULL) OR(operation LIKE 'member.manage.%'"+(developerState?" AND operation<>'member.manage.manual_register'":"")+" AND(actor_member_id IS NULL OR json_extract(result_json,'$.response.operationId') IS NOT operation_id OR json_extract(result_json,'$.response.action') IS NOT operation OR json_extract(result_json,'$.response.targetId') IS NOT target_id))";
 if(allowSchedule)other.push(memberState?"(SELECT COUNT(*) FROM ledger_rows WHERE kind NOT IN ('opening','practice','reimbursement','other'))":"(SELECT COUNT(*) FROM ledger_rows WHERE kind NOT IN ('opening','practice'))",(memberState?"(SELECT COUNT(*) FILTER(WHERE "+unknownAudit+")+COUNT(*) FILTER(WHERE "+malformedMemberAudit+") FROM operation_audit)":"(SELECT COUNT(*) FROM operation_audit WHERE "+unknownAudit+")"),"(SELECT COUNT(*) FROM practices p WHERE(p.enabled=0 AND EXISTS(SELECT 1 FROM ledger_rows l WHERE l.practice_id=p.practice_id)) OR(p.enabled=1 AND NOT EXISTS(SELECT 1 FROM ledger_rows l WHERE l.practice_id=p.practice_id AND l.row_id='P-'||p.practice_id AND l.kind='practice' AND l.ledger_date=p.practice_date AND l.publish_operation_id=p.confirm_operation_id)))","(SELECT COUNT(*) FROM ledger_rows l WHERE l.kind='practice' AND NOT EXISTS(SELECT 1 FROM practices p WHERE p.practice_id=l.practice_id AND p.enabled=1 AND l.row_id='P-'||p.practice_id AND l.ledger_date=p.practice_date AND l.publish_operation_id=p.confirm_operation_id))");
 if(archiveCondition)other.push("(SELECT CASE WHEN COUNT(*)="+parkingArchivedProofs.length+" THEN 0 ELSE 1 END FROM operation_audit WHERE "+archiveCondition+")");
 if(deletion)other.push(
  "(SELECT COUNT(*) FROM practice_delete_archive_chunks a LEFT JOIN operation_audit o ON o.operation_id=a.operation_id AND o.operation='schedule.delete' AND o.target_id=a.practice_id AND o.actor_member_id=a.archived_by_member_id WHERE o.operation_id IS NULL OR a.status<>'completed' OR EXISTS(SELECT 1 FROM practices p WHERE p.practice_id=a.practice_id))",
  "(SELECT COUNT(*) FROM(SELECT operation_id,practice_id,COUNT(*) n,MIN(chunk_index) lo,MAX(chunk_index) hi,MIN(chunk_count) mn,MAX(chunk_count) mx FROM practice_delete_archive_chunks GROUP BY operation_id,practice_id) WHERE lo<>1 OR hi<>n OR mn<>n OR mx<>n)",
  "(SELECT COUNT(*) FROM operation_audit o WHERE o.operation='schedule.delete' AND NOT EXISTS(SELECT 1 FROM practice_delete_archive_chunks a WHERE a.operation_id=o.operation_id AND a.practice_id=o.target_id))",
  "(SELECT COUNT(*) FROM operation_audit o WHERE o.operation='schedule.auto' AND(o.actor_member_id IS NOT NULL OR NOT EXISTS(SELECT 1 FROM practices p JOIN ledger_rows l ON l.practice_id=p.practice_id WHERE p.practice_id=o.target_id AND p.confirm_operation_id=o.operation_id AND l.publish_operation_id=o.operation_id AND l.created_by_member_id IS NULL) AND NOT EXISTS(SELECT 1 FROM practice_delete_archive_chunks a WHERE a.practice_id=o.target_id)))");
 if(memberState)other.push(...participationWitnessClauses(matchFixture.compactWitness,developerState),...collectionWitnessClauses(),...ledgerWitnessClauses(receiptState),...matchWitnessClauses());
 if(financeRecoveryState)other.push("(SELECT COUNT(*) FROM operation_audit a WHERE a.operation='finance.close' AND(json_valid(a.result_json)<>1 OR json_extract(a.result_json,'$.status') IS NOT 'closed_unknown' OR json_extract(a.result_json,'$.protocol') IS NOT 1 OR json_type(a.result_json,'$.originalActor') IS NOT 'null' OR json_extract(a.result_json,'$.operationId') IS NOT a.operation_id OR json_extract(a.result_json,'$.target') IS NOT a.target_id OR length(COALESCE(json_extract(a.result_json,'$.resultHash'),''))<>64 OR a.actor_member_id IS NULL OR(NOT EXISTS(SELECT 1 FROM members m WHERE m.member_id=a.actor_member_id) AND NOT EXISTS(SELECT 1 FROM withdrawal_history h WHERE h.member_id=a.actor_member_id AND h.state='completed'))))");
 if(guestState)other.push(...guestWitnessClauses());
 if(memberState)other.push(
  "(SELECT COUNT(*) FROM registration_requests r WHERE r.status NOT IN ('pending','approved','rejected') OR(r.status='pending' AND(r.member_id IS NOT NULL OR r.decided_by_member_id IS NOT NULL OR r.decided_at_raw IS NOT NULL OR EXISTS(SELECT 1 FROM members m WHERE m.line_user_id=r.line_user_id))) OR(r.status='rejected' AND(r.member_id IS NOT NULL OR r.decided_by_member_id IS NULL OR r.decided_at_raw IS NULL)) OR(r.status='approved' AND(r.member_id IS NULL OR r.decided_by_member_id IS NULL OR r.decided_at_raw IS NULL OR NOT EXISTS(SELECT 1 FROM members m WHERE m.member_id=r.member_id AND m.line_user_id=r.line_user_id AND m.display_name=r.display_name AND m.name_kana=r.name_kana))))",
  "(SELECT COUNT(*) FROM members m WHERE m.member_id<>(SELECT bootstrap_admin_member_id FROM app_setup_state WHERE singleton_key='app') AND((SELECT COUNT(*) FROM registration_requests r WHERE r.member_id=m.member_id AND r.status='approved' AND r.line_user_id=m.line_user_id)"+(developerState?"+(SELECT COUNT(*) FROM operation_audit a WHERE a.operation='member.manage.manual_register' AND a.target_id=m.member_id)":"")+")<>1)",
  "(SELECT COUNT(*) FROM withdrawal_history h LEFT JOIN operation_audit a ON a.operation_id=h.operation_id AND a.operation='member.manage.withdraw' AND a.target_id=h.member_id AND a.actor_member_id=h.withdrawn_by_member_id WHERE h.state<>'completed' OR a.operation_id IS NULL OR EXISTS(SELECT 1 FROM members m WHERE m.member_id=h.member_id) OR EXISTS(SELECT 1 FROM team_memberships t WHERE t.member_id=h.member_id) OR EXISTS(SELECT 1 FROM guest_links g WHERE g.issued_by_member_id=h.member_id AND g.revoked_at_raw IS NULL) OR EXISTS(SELECT 1 FROM app_auth_sessions s WHERE s.member_binding=h.member_id AND s.revoked_at IS NULL) OR EXISTS(SELECT 1 FROM app_liff_sessions s WHERE s.member_binding=h.member_id AND s.revoked_at IS NULL))",
  "(SELECT COUNT(*) FROM registration_requests r WHERE r.request_id NOT IN(SELECT target_id FROM operation_audit WHERE operation='member.apply' AND actor_member_id IS NULL AND target_id IS NOT NULL) OR(r.status IN ('approved','rejected') AND(SELECT COUNT(*) FROM operation_audit a WHERE a.operation='member.manage.decide' AND a.target_id=r.request_id AND a.actor_member_id=r.decided_by_member_id AND json_extract(a.result_json,'$.response.status')=r.status)<>1))",

  "(SELECT COUNT(*) FROM operation_audit a WHERE a.operation='member.manage.withdraw' AND NOT EXISTS(SELECT 1 FROM withdrawal_history h WHERE h.operation_id=a.operation_id AND h.member_id=a.target_id))");
 return (memberState?"SELECT * FROM(WITH "+matchFixture.witnessCte()+" ":"")+"SELECT(SELECT COUNT(*) FROM members) members,(SELECT COUNT(*) FROM app_setup_state) states,"+
  "(SELECT COUNT(*) FROM ledger_rows"+ledger+") ledger,(SELECT COUNT(*) FROM operation_audit"+audits+") audits,"+
  "("+other.join("+")+") other,"+
  (memberState?"(SELECT COUNT(*) FROM app_setup_state s WHERE s.singleton_key='app' AND s.state='ready' AND s.generation=2 AND s.opening_row_id IS NOT NULL AND(EXISTS(SELECT 1 FROM members WHERE active=1 AND is_admin=1)"+(pinState?" OR "+developerZeroAdminProofSql(masterState):"")+") AND(EXISTS(SELECT 1 FROM members WHERE member_id=s.bootstrap_admin_member_id) OR EXISTS(SELECT 1 FROM withdrawal_history WHERE member_id=s.bootstrap_admin_member_id AND state='completed'))) admin_state,":"(SELECT COUNT(*) FROM app_setup_state s JOIN members m ON m.member_id=s.bootstrap_admin_member_id WHERE s.singleton_key='app' AND m.active=1 AND m.is_admin=1 AND((s.state='admin_ready' AND s.generation=1 AND s.opening_row_id IS NULL) OR(s.state='ready' AND s.generation=2 AND s.opening_row_id IS NOT NULL))) admin_state,")+
  "(SELECT COUNT(*) FROM operation_audit a JOIN app_setup_state s ON a.actor_member_id=s.bootstrap_admin_member_id WHERE a.operation='setup.admin' AND a.target_id='app' AND json_valid(a.result_json) AND json_extract(a.result_json,'$.response.operationId')=a.operation_id AND json_extract(a.result_json,'$.response.memberId')=s.bootstrap_admin_member_id AND json_extract(a.result_json,'$.response.state')='admin_ready' AND json_extract(a.result_json,'$.response.generation')=1 AND(s.generation=2 OR s.operation_id=a.operation_id)) admin_audit,"+
  "(SELECT COUNT(*) FROM app_setup_state s JOIN ledger_rows l ON l.row_id=s.opening_row_id JOIN operation_audit a ON a.operation_id=s.operation_id AND a.target_id=l.row_id AND a.actor_member_id=s.bootstrap_admin_member_id WHERE s.state='ready' AND s.generation=2 AND l.kind='opening' AND l.status='confirmed' AND l.version=1 AND l.income_yen=0 AND l.expense_yen=0 AND l.balance_yen>=0 AND l.created_by_member_id=s.bootstrap_admin_member_id AND a.operation='setup.opening' AND json_valid(a.result_json) AND json_extract(a.result_json,'$.response.operationId')=a.operation_id AND json_extract(a.result_json,'$.response.openingRowId')=l.row_id AND json_extract(a.result_json,'$.response.openingDate')=l.ledger_date AND json_extract(a.result_json,'$.response.amountYen')=l.balance_yen AND json_extract(a.result_json,'$.response.state')='ready' AND json_extract(a.result_json,'$.response.generation')=2) opening_audit"+(memberState?")":"");
}
// A separate read-only check keeps the composite SQL below D1's 32 KiB limit.
// Only the protected developer's immutable direct-registration receipts qualify.
function manualMemberWitnessSql(){return "SELECT COUNT(*) AS bad FROM operation_audit a WHERE a.operation='member.manage.manual_register' AND (a.actor_member_id IS NULL OR a.target_id IS NULL OR a.actor_member_id=a.target_id OR NOT EXISTS(SELECT 1 FROM app_developer_accounts d WHERE d.member_id=a.actor_member_id AND d.phrase_hash IS NOT NULL) OR a.target_id=(SELECT bootstrap_admin_member_id FROM app_setup_state WHERE singleton_key='app') OR length(a.target_id) NOT BETWEEN 3 AND 100 OR a.target_id GLOB '*[^A-Za-z0-9_-]*' OR length(a.operation_id) NOT BETWEEN 12 AND 80 OR a.operation_id GLOB '*[^A-Za-z0-9_-]*' OR json_valid(a.result_json)<>1 OR length(COALESCE(json_extract(a.result_json,'$.requestHash'),''))<>64 OR COALESCE(json_extract(a.result_json,'$.requestHash'),'') GLOB '*[^a-f0-9]*' OR json_extract(a.result_json,'$.response.operationId') IS NOT a.operation_id OR json_extract(a.result_json,'$.response.action') IS NOT a.operation OR json_extract(a.result_json,'$.response.memberId') IS NOT a.target_id OR json_extract(a.result_json,'$.response.status') IS NOT 'approved' OR json_extract(a.result_json,'$.response.role') IS NOT 'member' OR (SELECT COUNT(*) FROM operation_audit z WHERE z.operation=a.operation AND z.target_id=a.target_id)<>1 OR NOT (EXISTS(SELECT 1 FROM members m WHERE m.member_id=a.target_id) OR EXISTS(SELECT 1 FROM withdrawal_history h WHERE h.member_id=a.target_id AND h.state='completed')) OR EXISTS(SELECT 1 FROM members m JOIN registration_requests r ON r.line_user_id=m.line_user_id WHERE m.member_id=a.target_id))";}
// Proxy receipts are allowed only in the developer-enabled witness. The
// immutable enrollment/role history proves authority at registration time,
// not the operator's current role (which may legitimately have changed).
// Validate the stored HMAC format, not its cryptographic value: the deployment
// witness does not hold the request preimage. No identity or payload is logged.
function proxyAttendanceWitnessSql(){
 const x=k=>"json_extract(o.result_json,'$.response."+k+"')";
 const known=v=>"(EXISTS(SELECT 1 FROM members m WHERE m.member_id="+v+") OR EXISTS(SELECT 1 FROM withdrawal_history h WHERE h.member_id="+v+" AND h.state='completed'))";
 const hash=v=>"length(COALESCE(json_extract("+v+".result_json,'$.requestHash'),''))=64 AND COALESCE(json_extract("+v+".result_json,'$.requestHash'),'') NOT GLOB '*[^a-f0-9]*'";
 const practice=x('practiceId'),person=x('participantId'),status=x('attendanceStatus'),cat=x('category'),due=x('autoAbsentOn');
 const authorized="EXISTS(SELECT 1 FROM app_developer_accounts d WHERE d.member_id=o.actor_member_id AND d.phrase_hash IS NOT NULL) AND EXISTS(SELECT 1 FROM operation_audit e WHERE e.operation='developer.enroll' AND e.actor_member_id=o.actor_member_id AND e.target_id=o.actor_member_id AND e.rowid<o.rowid AND e.timestamp_raw<=o.timestamp_raw AND "+hash('e')+" AND json_extract(e.result_json,'$.response.enrolled')=1 AND json_extract(e.result_json,'$.response.version')=1) AND COALESCE((SELECT json_extract(z.result_json,'$.response.to') FROM operation_audit z WHERE z.operation='developer.self_role' AND z.actor_member_id=o.actor_member_id AND z.target_id=o.actor_member_id AND z.rowid<o.rowid ORDER BY z.rowid DESC LIMIT 1),'developer')='developer'";
 const mode="json_type(o.result_json,'$.authority')";
 const managed="json_extract(o.result_json,'$.authority')='participant-management-v1' AND length(COALESCE(json_extract(o.result_json,'$.authorityMac'),''))=64 AND json_extract(o.result_json,'$.authorityMac') NOT GLOB '*[^a-f0-9]*'";
 const valid=["o.actor_member_id IS NOT NULL",known('o.actor_member_id'),known(person),"(("+mode+" IS NULL AND "+authorized+") OR ("+managed+"))",
 "length(o.operation_id) BETWEEN 12 AND 80","o.operation_id NOT GLOB '*[^A-Za-z0-9_-]*'",hash('o'),
 x('operationId')+"=o.operation_id",x('actorMemberId')+"=o.actor_member_id",x('action')+"='create'", "json_type(o.result_json,'$.response.version')='integer'",x('version')+'=0',
 "length("+practice+") BETWEEN 11 AND 99","substr("+practice+",1,3)='PR-'",
 practice+" NOT GLOB '*[^A-Za-z0-9_-]*'","length("+person+") BETWEEN 3 AND 100",person+" NOT GLOB '*[^A-Za-z0-9_-]*'",
 "o.target_id="+practice+"||'|'||"+person,
 "("+status+"='attend' AND json_type(o.result_json,'$.response.attending')='true' AND "+cat+" IN ('member','student','duty','shuttle') OR "+status+" IN ('undecided','absent') AND json_type(o.result_json,'$.response.attending')='false' AND "+cat+"='member')",
 x('reportedAt')+"=o.timestamp_raw","strftime('%Y-%m-%dT%H:%M:%fZ',o.timestamp_raw)=o.timestamp_raw",
 "(("+status+"='undecided' AND date("+due+")="+due+" AND "+due+">date(o.timestamp_raw,'+9 hours')) OR ("+status+"<>'undecided' AND json_type(o.result_json,'$.response.autoAbsentOn') IS NULL))"];
 // Keep the aggregate setup SQL under D1's 32 KiB cap: the compact
 // membership test there is only a candidate exception. This companion
 // query is mandatory in the same developer-enabled preflight.
 const invalidReceipt="(SELECT COUNT(*) FROM operation_audit o WHERE o.operation='attendance.proxy' AND NOT COALESCE((CASE WHEN json_valid(o.result_json)=1 THEN ("+valid.join(' AND ')+") ELSE 0 END),0))";
 const staleOrigin="(SELECT COUNT(*) FROM attendances a WHERE a.category<>'visitor' AND (a.registered_by_member_id IS NOT a.participant_id OR NOT COALESCE((a.participant_id,a.practice_id||'|'||a.participant_id) IN(SELECT actor_member_id,target_id FROM operation_audit WHERE operation='attendance.submit' AND actor_member_id IS NOT NULL AND target_id IS NOT NULL),0)) AND NOT COALESCE((a.registered_by_member_id,a.practice_id||'|'||a.participant_id) IN(SELECT o.actor_member_id,o.target_id FROM operation_audit o WHERE o.operation='attendance.proxy' AND NOT EXISTS(SELECT 1 FROM operation_audit z WHERE z.target_id=o.target_id AND z.rowid>o.rowid AND (z.operation='participant.change' AND json_extract(z.result_json,'$.response.action')='delete' OR z.operation IN ('attendance.submit','attendance.proxy') AND json_extract(z.result_json,'$.response.version')=0))),0))";
 return "SELECT "+invalidReceipt+"+"+staleOrigin+" AS proxyBad";
}

/** Read-only count of malformed lock receipts; keep the composite setup SQL bounded.
 * The write route checks admin status. A later demotion or completed withdrawal
 * must not invalidate a historical receipt. */
function scheduleParticipationLockWitnessSql(){
 return `SELECT COUNT(*) AS bad FROM operation_audit a
 WHERE a.operation='schedule.participation-lock' AND NOT COALESCE(CASE WHEN json_valid(a.result_json)=1 THEN (
  typeof(a.operation_id)='text' AND length(a.operation_id) BETWEEN 12 AND 80 AND a.operation_id NOT GLOB '*[^A-Za-z0-9_-]*'
  AND substr(a.target_id,1,3)='PR-' AND length(a.target_id) BETWEEN 11 AND 99 AND substr(a.target_id,4) NOT GLOB '*[^A-Za-z0-9_-]*'
  AND strftime('%Y-%m-%dT%H:%M:%fZ',a.timestamp_raw)=a.timestamp_raw
  AND (EXISTS(SELECT 1 FROM members m WHERE m.member_id=a.actor_member_id)
    OR EXISTS(SELECT 1 FROM withdrawal_history h WHERE h.member_id=a.actor_member_id AND h.state='completed'))
  AND json_type(a.result_json,'$.requestHash')='text' AND length(json_extract(a.result_json,'$.requestHash'))=64
  AND json_extract(a.result_json,'$.requestHash') NOT GLOB '*[^a-f0-9]*'
  AND json_type(a.result_json,'$.expectedVersion')='integer' AND json_extract(a.result_json,'$.expectedVersion') BETWEEN 1 AND 9007199254740990
  AND json_type(a.result_json,'$.response.version')='integer'
  AND json_extract(a.result_json,'$.response.version')=json_extract(a.result_json,'$.expectedVersion')+1
  AND json_extract(a.result_json,'$.response.action')='participation-lock'
  AND json_extract(a.result_json,'$.response.practiceId')=a.target_id
  AND json_type(a.result_json,'$.response.participationLocked') IN ('true','false')
  AND (EXISTS(SELECT 1 FROM practices p WHERE p.practice_id=a.target_id AND p.version>=json_extract(a.result_json,'$.response.version'))
    OR (NOT EXISTS(SELECT 1 FROM practices p WHERE p.practice_id=a.target_id)
      AND EXISTS(SELECT 1 FROM practice_delete_archive_chunks d WHERE d.practice_id=a.target_id AND d.status='completed')))
 ) ELSE 0 END,0)`;
}

// Verify the manager witness with the existing audit key. Rows never leave
// this local check or enter diagnostics. The legacy developer proof stays SQL-only.
function verifyManagedProxyProofs(read,auditKey){
 let cursor=0;
 for(;;){
  const rows=read("SELECT rowid,operation_id,actor_member_id,target_id,timestamp_raw,json_extract(result_json,'$.response.attendanceStatus') AS status,json_extract(result_json,'$.response.category') AS category,json_extract(result_json,'$.requestHash') AS request_hash,json_extract(result_json,'$.response.autoAbsentOn') AS due,json_extract(result_json,'$.authority') AS authority,json_extract(result_json,'$.authorityMac') AS authority_mac FROM operation_audit WHERE rowid>"+cursor+" AND operation='attendance.proxy' AND CASE WHEN json_valid(result_json) THEN json_type(result_json,'$.authority') IS NOT NULL ELSE 0 END ORDER BY rowid LIMIT 250");
  if(!Array.isArray(rows)||rows.length>250)stop('MANAGED_PROXY_AUTHORITY_WITNESS');
  for(const r of rows){
   if(r.authority!=='participant-management-v1'||!Number.isSafeInteger(r.rowid)||r.rowid<=cursor||![r.operation_id,r.actor_member_id,r.target_id,r.timestamp_raw,r.status,r.category,r.request_hash,r.authority_mac].every(x=>typeof x==='string')||!/^[a-f0-9]{64}$/.test(r.authority_mac))stop('MANAGED_PROXY_AUTHORITY_WITNESS');
   const expected=crypto.createHmac('sha256',auditKey).update(JSON.stringify(['participant-management-v1',r.operation_id,r.actor_member_id,r.target_id,r.timestamp_raw,r.status,r.category,r.due??null,r.request_hash])).digest();
   if(!crypto.timingSafeEqual(expected,Buffer.from(r.authority_mac,'hex')))stop('MANAGED_PROXY_AUTHORITY_WITNESS');
   cursor=r.rowid;
  }
  if(rows.length<250)return;
 }
}
function developerRegistrationWitnessSql(){return "SELECT m.bad,p.proxyBad FROM ("+manualMemberWitnessSql()+") m CROSS JOIN ("+proxyAttendanceWitnessSql()+") p";}

function verifyMemberSetupWitness(rows,developerState=false,manualRows=null){
 const validManual=Array.isArray(manualRows)&&manualRows.length===1&&manualRows[0].bad===0;
 if(developerState&&!validManual)stop('MANUAL_MEMBER_WITNESS_MISMATCH');
 if(developerState&&manualRows[0].proxyBad!==0)stop('PROXY_ATTENDANCE_WITNESS_MISMATCH');
 try{return classifySetupWitness(rows,true);}catch(e){
  const x=rows?.[0];
  // Counts only; no identifiers, names, amounts, dates or audit payloads.
  if(x&&['members','states','ledger','audits','other','admin_state','admin_audit','opening_audit'].every(k=>Number.isSafeInteger(x[k])&&x[k]>=0))console.log('ZS_APP_STAGE_MEMBER_WITNESS_DIAG: '+JSON.stringify({hasMembers:x.members>=1,setupCountOk:x.states===1,openingCountOk:x.ledger===1,setupAuditCountOk:x.audits===2,otherViolations:x.other,adminOk:x.admin_state===1,adminAuditOk:x.admin_audit===1,openingAuditOk:x.opening_audit===1,manualReceiptsOk:developerState?validManual:null}));
  throw e;
 }
}
function classifySetupWitness(rows,memberState=false){
 if(!Array.isArray(rows)||rows.length!==1)stop('SETUP_WITNESS_INVALID');
 const x=rows[0];
 const keys=['members','states','ledger','audits','other','admin_state','admin_audit','opening_audit'];
 if(keys.some(k=>!Number.isSafeInteger(x[k])||x[k]<0))stop('SETUP_WITNESS_INVALID');
 if(memberState){if(x.members>=1&&x.states===1&&x.ledger===1&&x.audits===2&&x.other===0&&x.admin_state===1&&x.admin_audit===1&&x.opening_audit===1)return 'ready';stop('MEMBER_STATE_INCONSISTENT');}
 const v=keys.map(k=>x[k]).join(',');
 const state={'0,0,0,0,0,0,0,0':'uninitialized','1,1,0,1,0,1,1,0':'admin_ready','1,1,1,2,0,1,1,1':'ready'}[v];
 if(!state)stop('SETUP_STATE_INCONSISTENT');
 return state;
}
function metadata(c){
 const derive=label=>crypto.createHmac('sha256',c.seed).update(label).digest('hex');
 return {main_module:'worker.mjs',compatibility_date:'2026-11-24',observability:{enabled:false},
  bindings:[
   {name:'APP_NATIVE_BFF_DB',type:'d1',id:c.id},
   ...Object.entries({APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'false',
    ZS_APP_STAGE_AUTH_ONLY:'true',APP_NATIVE_BFF_ORIGIN:c.origin,LINE_LOGIN_CHANNEL_ID:c.channel})
    .map(([name,text])=>({name,type:'plain_text',text})),
   ...Object.entries({APP_NATIVE_LINE_CHANNEL_SECRET:c.lineSecret,
    APP_NATIVE_AUTH_KEY_HEX:derive('zs-app-stage-auth-encryption-v1'),
    APP_NATIVE_AUDIT_HMAC_KEY:derive('zs-app-stage-audit-v1')})
    .map(([name,text])=>({name,type:'secret_text',text}))
  ]};
}
function parseSetupApproval(value){
 if(typeof value!=='string'||!/^([a-f0-9]{64}):([a-f0-9]{64})$/.test(value))stop('SETUP_APPROVAL_MISSING_OR_INVALID');
 const [subjectHash,key]=value.split(':');if(subjectHash===key||/^([a-f0-9])\1{63}$/.test(key))stop('SETUP_APPROVAL_MISSING_OR_INVALID');
 return {subjectHash,authorization:value};
}
function setupBindings(approval){return [
 {name:'ZS_APP_STAGE_SETUP_ONLY',type:'plain_text',text:'true'},
 {name:'APP_NATIVE_SETUP_ENABLED',type:'plain_text',text:'true'},
 {name:'PHASE39_BOOTSTRAP_SUB_SHA256',type:'secret_text',text:approval.subjectHash},
 {name:'PHASE39_BOOTSTRAP_KEY',type:'secret_text',text:approval.authorization}];}
function liffBindings(c,id){if(!idOk(c,id))stop('LIFF_ID_INVALID');return [{name:'APP_NATIVE_LIFF_ENABLED',type:'plain_text',text:'true'},{name:'APP_NATIVE_LIFF_ID',type:'plain_text',text:id}];}
function liffIdFromSurface(c,surface){
 const b=surface?.settings?.bindings;if(!Array.isArray(b))stop('BINDINGS_MISMATCH');
 const relevant=b.filter(x=>['APP_NATIVE_LIFF_ENABLED','APP_NATIVE_LIFF_ID'].includes(x.name));
 if(relevant.length===0)return null;
 if(relevant.length!==2||!relevant.some(x=>x.name==='APP_NATIVE_LIFF_ENABLED'&&x.type==='plain_text'&&x.text==='true'))stop('LIFF_BINDINGS_MISMATCH');
 const x=relevant.find(x=>x.name==='APP_NATIVE_LIFF_ID'&&x.type==='plain_text');if(!idOk(c,x?.text))stop('LIFF_BINDINGS_MISMATCH');return x.text;
}
function scheduleBindings(){return ['ZS_APP_STAGE_DELETE_ENABLED','ZS_APP_STAGE_CRON_ENABLED'].map(name=>({name,type:'plain_text',text:'true'}));}
function completeFromSurface(surface){
 const b=surface?.settings?.bindings;if(!Array.isArray(b)||!Array.isArray(surface.cron))stop('SCHEDULE_SURFACE_INVALID');
 const flags=b.filter(x=>scheduleBindings().some(y=>y.name===x.name));
 if(flags.length===0&&surface.cron.length===0)return false;
 if(flags.length!==2||!scheduleBindings().every(y=>flags.some(x=>x.name===y.name&&x.type===y.type&&x.text===y.text))||!(surface.cron.length===1&&[CRON,LEGACY_CRON].includes(surface.cron[0])||stageNotificationCronSurface(surface)))stop('SCHEDULE_SURFACE_PARTIAL_OR_UNKNOWN');
 return true;
}
function memberBindings(){return [{name:'ZS_APP_STAGE_MEMBER_ENABLED',type:'plain_text',text:'true'}];}
function memberFromSurface(surface){
 const b=surface?.settings?.bindings;if(!Array.isArray(b))stop('MEMBER_SURFACE_INVALID');
 const f=b.filter(x=>x.name==='ZS_APP_STAGE_MEMBER_ENABLED');
 if(!f.length)return false;
 if(f.length!==1||f[0].type!=='plain_text'||f[0].text!=='true'||!completeFromSurface(surface))stop('MEMBER_SURFACE_INVALID');
 return true;
}
function guestBindings(){return [{name:'ZS_APP_STAGE_GUEST_ENABLED',type:'plain_text',text:'true'}];}
function guestFromSurface(surface){
 const b=surface?.settings?.bindings;if(!Array.isArray(b))stop('GUEST_SURFACE_INVALID');
 const f=b.filter(x=>x.name==='ZS_APP_STAGE_GUEST_ENABLED');
 if(!f.length)return false;
 if(f.length!==1||f[0].type!=='plain_text'||f[0].text!=='true'||!memberFromSurface(surface))stop('GUEST_SURFACE_INVALID');
 return true;
}
function receiptBindings(c,url){
 if(!validUrl(url))stop('RECEIPT_URL_INVALID');
 return [{name:'ZS_APP_STAGE_RECEIPT_ENABLED',type:'plain_text',text:'true'},{name:'APP_NATIVE_RECEIPT_GAS_URL',type:'plain_text',text:url},{name:'APP_NATIVE_RECEIPT_GAS_KEY',type:'secret_text',text:receiptKey(c.seed)}];
}
function receiptFromSurface(surface){
 const b=surface?.settings?.bindings;if(!Array.isArray(b))stop('RECEIPT_SURFACE_INVALID');
 const f=b.filter(x=>['ZS_APP_STAGE_RECEIPT_ENABLED','APP_NATIVE_RECEIPT_GAS_URL','APP_NATIVE_RECEIPT_GAS_KEY'].includes(x.name));
 if(!f.length)return null;
 const flag=f.find(x=>x.name==='ZS_APP_STAGE_RECEIPT_ENABLED'),url=f.find(x=>x.name==='APP_NATIVE_RECEIPT_GAS_URL'),key=f.find(x=>x.name==='APP_NATIVE_RECEIPT_GAS_KEY');
 if(f.length!==3||flag?.type!=='plain_text'||flag.text!=='true'||url?.type!=='plain_text'||!validUrl(url.text)||key?.type!=='secret_text'||!guestFromSurface(surface))stop('RECEIPT_SURFACE_INVALID');
 return url.text;
}
function developerCandidateSql(){
 return "SELECT m.member_id FROM members m WHERE m.active=1 AND m.is_admin=1 AND (SELECT COUNT(*) FROM members WHERE active=1 AND is_admin=1)=1 AND EXISTS(SELECT 1 FROM app_liff_sessions s JOIN app_liff_challenges h ON h.challenge_hash=s.challenge_hash AND h.browser_hash=s.browser_hash WHERE s.member_binding=m.member_id AND h.completed_at IS NOT NULL) AND NOT EXISTS(SELECT 1 FROM withdrawal_history w WHERE w.member_id=m.member_id)";
}
function developerEnrollmentSql(id){
 if(typeof id!=='string'||!/^[A-Za-z0-9_-]{3,100}$/.test(id))stop('DEVELOPER_CANDIDATE_ID');
 return "INSERT INTO app_developer_accounts(member_id,phrase_hash,elevated) SELECT member_id,NULL,0 FROM ("+developerCandidateSql()+") WHERE member_id='"+id+"' AND NOT EXISTS(SELECT 1 FROM app_developer_accounts);";
}
function developerWitnessSql(){
 return "SELECT (SELECT COUNT(*) FROM app_developer_accounts) AS accounts,(SELECT COUNT(*) FROM app_developer_accounts d LEFT JOIN members m ON m.member_id=d.member_id WHERE m.member_id IS NULL OR m.active<>1 OR d.elevated=1 AND m.is_admin<>1 OR d.phrase_hash IS NULL AND (d.elevated<>0 OR d.role_version<>0 OR m.is_admin<>1) OR d.phrase_hash IS NOT NULL AND (length(d.phrase_hash)<>64 OR d.role_version<1 OR (SELECT COUNT(*) FROM operation_audit a WHERE a.operation='developer.enroll' AND a.target_id=d.member_id AND a.actor_member_id=d.member_id)<>1 OR d.role_version<>1+(SELECT COUNT(*) FROM operation_audit a WHERE a.operation='developer.self_role' AND a.target_id=d.member_id AND a.actor_member_id=d.member_id)))+(SELECT COUNT(*) FROM app_developer_switches x WHERE x.state='processing' OR x.state='completed' AND NOT EXISTS(SELECT 1 FROM operation_audit a WHERE a.operation_id='DEV-'||x.request_event AND a.operation='developer.self_role' AND a.actor_member_id=x.member_id AND a.target_id=x.member_id AND json_extract(a.result_json,'$.response.from')=x.from_role AND json_extract(a.result_json,'$.response.to')=x.to_role AND json_extract(a.result_json,'$.response.version')=x.expected_version+1)) AS bad,(SELECT COUNT(*) FROM operation_audit a WHERE a.operation IN ('developer.enroll','developer.self_role') AND (a.target_id IS NOT a.actor_member_id OR NOT EXISTS(SELECT 1 FROM app_developer_accounts d WHERE d.member_id=a.actor_member_id AND d.phrase_hash IS NOT NULL) OR length(COALESCE(json_extract(a.result_json,'$.requestHash'),''))<>64)) AS auditBad";
}
function developerPinWitnessSql(masterState=false){
 const sql="SELECT (SELECT COUNT(*) FROM app_developer_pin_state) AS configured,(SELECT COUNT(*) FROM app_developer_pin_state p LEFT JOIN app_developer_accounts d ON d.member_id=p.member_id LEFT JOIN members m ON m.member_id=p.member_id WHERE d.member_id IS NULL OR d.phrase_hash IS NULL OR m.active<>1 OR p.pin_version<>(SELECT COUNT(*) FROM operation_audit a WHERE a.operation='developer.pin_change' AND a.actor_member_id=p.member_id AND a.target_id=p.member_id) OR NOT EXISTS(SELECT 1 FROM operation_audit a WHERE a.operation='developer.pin_change' AND a.target_id=p.member_id AND json_extract(a.result_json,'$.response.pinVersion')=p.pin_version AND ((p.recovery_hash IS NULL AND json_extract(a.result_json,'$.response.recovered')=1) OR (p.recovery_hash IS NOT NULL AND COALESCE(json_extract(a.result_json,'$.response.recovered'),0)=0))) OR (p.pending_event IS NOT NULL AND NOT EXISTS(SELECT 1 FROM app_developer_switches x WHERE x.request_event=p.pending_event AND x.member_id=p.member_id AND x.state='pending' AND x.expected_version=d.role_version)))+(SELECT COUNT(*) FROM operation_audit a WHERE a.operation='developer.pin_change' AND (a.actor_member_id IS NOT a.target_id OR length(COALESCE(json_extract(a.result_json,'$.requestHash'),''))<>64 OR NOT EXISTS(SELECT 1 FROM app_developer_pin_state p WHERE p.member_id=a.target_id AND json_extract(a.result_json,'$.response.pinVersion') BETWEEN 1 AND p.pin_version) OR (SELECT COUNT(*) FROM operation_audit b WHERE b.operation=a.operation AND b.target_id=a.target_id AND json_extract(b.result_json,'$.response.pinVersion')=json_extract(a.result_json,'$.response.pinVersion'))<>1))+(SELECT COUNT(*) FROM app_developer_pin_events e WHERE e.kind='verified' AND NOT EXISTS(SELECT 1 FROM app_developer_switches x WHERE x.confirmation_event=e.event_hash AND x.member_id=e.member_id AND x.state='completed') OR e.kind='recovery' AND NOT EXISTS(SELECT 1 FROM operation_audit a WHERE a.operation_id='DEV-RECOVERY-'||e.event_hash AND a.operation='developer.pin_change' AND a.actor_member_id=e.member_id AND a.target_id=e.member_id AND json_extract(a.result_json,'$.response.recovered')=1)) AS bad";
 return masterState?sql.replace("(p.recovery_hash IS NULL AND json_extract(a.result_json,'$.response.recovered')=1)","(p.recovery_hash IS NULL AND (json_extract(a.result_json,'$.response.recovered')=1 OR json_extract(a.result_json,'$.response.masterConfigured')=1 AND EXISTS(SELECT 1 FROM app_developer_master_credentials k WHERE k.member_id=p.member_id AND k.pin_version=p.pin_version)))"):sql;
}
function developerMasterWitnessSql(){
 return "SELECT (SELECT COUNT(*) FROM app_developer_master_credentials) AS configured,(SELECT COUNT(*) FROM app_developer_master_credentials k LEFT JOIN app_developer_pin_state p ON p.member_id=k.member_id LEFT JOIN app_developer_accounts d ON d.member_id=k.member_id WHERE p.member_id IS NULL OR d.phrase_hash IS NULL OR p.pin_version<>k.pin_version OR p.recovery_hash IS NOT NULL OR length(k.master_hash)<>64 OR length(k.pin_iv)<>16 OR length(k.pin_ciphertext)<>32 OR NOT EXISTS(SELECT 1 FROM operation_audit a WHERE a.operation='developer.pin_change' AND a.target_id=k.member_id AND a.actor_member_id=k.member_id AND json_extract(a.result_json,'$.response.pinVersion')=k.pin_version AND json_extract(a.result_json,'$.response.masterConfigured')=1))+(SELECT COUNT(*) FROM operation_audit a WHERE a.operation='developer.pin_change' AND json_extract(a.result_json,'$.response.masterConfigured')=1 AND NOT EXISTS(SELECT 1 FROM app_developer_master_credentials k WHERE k.member_id=a.target_id AND k.pin_version>=json_extract(a.result_json,'$.response.pinVersion'))) AS bad";
}
// Explicit user approval 2026/11/27: dedicated validation only, existing developer, no general release.
// Issue #663 comment 7204538893. Activation still needs a first approved main push.
const SMASH_MUTATION_APPROVAL='20261127-smash-validation-approved';
const SMASH_VALIDATION_MARKER='20261127-smash-validation-approved';
function smashMutationRequest(marker,event,attempt,approved=SMASH_MUTATION_APPROVAL){
 if(marker===undefined||marker==='')return false;
 if(approved!==SMASH_VALIDATION_MARKER||marker!==approved||event!=='push'||attempt!=='1')stop('SMASH_MUTATION_APPROVAL_REQUIRED');
 return true;
}
function smashMutationBindings(){return ['APP_NATIVE_MY_SMASH_MUTATIONS_ENABLED','APP_NATIVE_MY_SMASH_VALIDATION_ONLY'].map(name=>({name,type:'plain_text',text:'true'}));}
function smashReadBindings(){return [{name:'APP_NATIVE_MY_SMASH_ENABLED',type:'plain_text',text:'true'}];}
function smashStoreBindings(){return [{name:'APP_NATIVE_MY_SMASH_STORE_ENABLED',type:'plain_text',text:'true'}];}
function smashExtraBindings(){return ['APP_NATIVE_MY_SMASH_IMAGE_ENABLED','APP_NATIVE_MY_SMASH_MARKS_ENABLED'].map(name=>({name,type:'plain_text',text:'true'}));}
function smashExtraSql(){return SMASH_EXTRA_SCHEMAS.map(p=>fs.readFileSync(path.join(ROOT,p),'utf8')).join('\n');}
function smashExtraDefinitions(){const defs=smashExtraSql().match(/CREATE TABLE app_smash_[\s\S]*?;/g)||[];if(defs.length!==2)stop('SMASH_EXTRA_DEFINITIONS_INVALID');return defs;}
function smashExtraEmptySql(){return 'SELECT (SELECT COUNT(*) FROM app_smash_profile_images)+(SELECT COUNT(*) FROM app_smash_card_marks) AS n';}
const SMASH_MANAGED_MARKER='20261127-smash-managed-approved';
function smashManagedRequest(marker,event,attempt){if(!marker)return false;if(marker!==SMASH_MANAGED_MARKER||event!=='push'||attempt!=='1')stop('SMASH_MANAGED_APPROVAL_REQUIRED');return true;}
function smashManagedBindings(){return [{name:'APP_NATIVE_MY_SMASH_MANAGED_ENABLED',type:'plain_text',text:'true'}];}
const SMASH_MEMBER_PUBLIC_MARKER='20261127-smash-members-approved';
function smashMemberPublicRequest(marker,event,attempt){if(!marker)return false;if(marker!==SMASH_MEMBER_PUBLIC_MARKER||event!=='push'||attempt!=='1')stop('SMASH_MEMBER_PUBLIC_APPROVAL_REQUIRED');return true;}
function smashMemberPublicBindings(){return [{name:'APP_NATIVE_MY_SMASH_MEMBER_PUBLIC_ENABLED',type:'plain_text',text:'true'}];}
const SMASH_SAMPLES_MARKER='20261127-smash-samples-approved';
function smashSamplesRequest(marker,event,attempt){if(!marker)return false;if(marker!==SMASH_SAMPLES_MARKER||event!=='push'||attempt!=='1')stop('SMASH_SAMPLES_APPROVAL_REQUIRED');return true;}
function smashSamplesBindings(){return [{name:'APP_NATIVE_MY_SMASH_SAMPLES_ENABLED',type:'plain_text',text:'true'}];}
const SMASH_NR_REFRESH_MARKER='20261128-smash-nr-refresh-approved';
const SMASH_NR_REFRESH_BINDING='APP_NATIVE_MY_SMASH_NR_REFRESH_ENABLED';
function smashNrRefreshRequest(marker,event,attempt){if(!marker)return false;if(marker!==SMASH_NR_REFRESH_MARKER||event!=='push'||attempt!=='1')stop('SMASH_NR_REFRESH_APPROVAL_REQUIRED');return true;}
function smashNrRefreshBindings(){return [{name:SMASH_NR_REFRESH_BINDING,type:'plain_text',text:'true'}];}
// Require the full verified build and the already delivered exact public bytes.
// No partial release, no D1 write, and no unverified retry.
async function verifyNrRefreshDelivery(origin,assets,fetcher=fetch){
 if(Object.keys(assets||{}).filter(k=>k.startsWith('smash-nr-v2-')).length!==80)stop('SMASH_NR_REFRESH_ASSETS_REQUIRED');
 try{if(await require('./my-smash-nr-art.cjs').verifyNrDelivery(origin,assets,fetcher)!==80)throw Error('incomplete');}catch{stop('SMASH_NR_REFRESH_DELIVERY_MISMATCH');}
 return true;
}
function smashSampleSql(){return fs.readFileSync(path.join(ROOT,SMASH_SAMPLE_SCHEMA),'utf8');}
function smashSampleDefinitions(){const sql=smashSampleSql(),defs=(sql.match(/CREATE TABLE app_smash_[\s\S]*?;/g)||[]).concat(sql.match(/CREATE TRIGGER tr_smash_[\s\S]*?END;/g)||[]);if(defs.length!==3)stop('SMASH_SAMPLE_DEFINITION_INVALID');return defs;}
function smashManagedSql(){return fs.readFileSync(path.join(ROOT,SMASH_MANAGED_SCHEMA),'utf8');}
function smashManagedDefinition(){const defs=smashManagedSql().match(/CREATE TABLE app_smash_[\s\S]*?;/g)||[];if(defs.length!==1||!defs[0].startsWith('CREATE TABLE app_smash_managed_card_content '))stop('SMASH_MANAGED_DEFINITION_INVALID');return defs[0];}
function smashReadFromSurface(surface,allowMutations=SMASH_MUTATION_APPROVAL===SMASH_VALIDATION_MARKER){
 const b=surface?.settings?.bindings;if(!Array.isArray(b))stop('SMASH_READ_SURFACE_INVALID');
 const all=b.filter(x=>typeof x.name==='string'&&x.name.startsWith('APP_NATIVE_MY_SMASH_')),managed=all.filter(x=>x.name==='APP_NATIVE_MY_SMASH_MANAGED_ENABLED'),memberPublic=all.filter(x=>x.name==='APP_NATIVE_MY_SMASH_MEMBER_PUBLIC_ENABLED'),samples=all.filter(x=>x.name==='APP_NATIVE_MY_SMASH_SAMPLES_ENABLED'),nr=all.filter(x=>x.name===SMASH_NR_REFRESH_BINDING),f=all.filter(x=>!['APP_NATIVE_MY_SMASH_MANAGED_ENABLED','APP_NATIVE_MY_SMASH_MEMBER_PUBLIC_ENABLED','APP_NATIVE_MY_SMASH_SAMPLES_ENABLED',SMASH_NR_REFRESH_BINDING].includes(x.name));
 if(nr.length&&(nr.length!==1||nr[0].type!=='plain_text'||nr[0].text!=='true'||samples.length!==1||memberPublic.length!==1||managed.length!==1||f.length!==6||!allowMutations))stop('SMASH_NR_REFRESH_SURFACE_INVALID');
 if(samples.length&&(samples.length!==1||samples[0].type!=='plain_text'||samples[0].text!=='true'||memberPublic.length!==1||managed.length!==1||f.length!==6||!allowMutations))stop('SMASH_SAMPLES_SURFACE_INVALID');
 if(memberPublic.length&&(memberPublic.length!==1||memberPublic[0].type!=='plain_text'||memberPublic[0].text!=='true'||managed.length!==1||f.length!==6||!allowMutations))stop('SMASH_MEMBER_PUBLIC_SURFACE_INVALID');
 if(managed.length&&(managed.length!==1||managed[0].type!=='plain_text'||managed[0].text!=='true'||f.length!==6||!allowMutations))stop('SMASH_MANAGED_SURFACE_INVALID');
 if(!f.length)return false;
 const names=f.map(x=>x.name).sort(),expected=f.length===1?['APP_NATIVE_MY_SMASH_ENABLED']:f.length===2?['APP_NATIVE_MY_SMASH_ENABLED','APP_NATIVE_MY_SMASH_STORE_ENABLED']:['APP_NATIVE_MY_SMASH_ENABLED','APP_NATIVE_MY_SMASH_IMAGE_ENABLED','APP_NATIVE_MY_SMASH_MARKS_ENABLED',...(f.length===6&&allowMutations?['APP_NATIVE_MY_SMASH_MUTATIONS_ENABLED']:[]),'APP_NATIVE_MY_SMASH_STORE_ENABLED',...(f.length===6&&allowMutations?['APP_NATIVE_MY_SMASH_VALIDATION_ONLY']:[])];
 // An unapproved mutation flag is still a hard stop.
 if(JSON.stringify(names)!==JSON.stringify(expected)||f.some(x=>x.type!=='plain_text'||x.text!=='true')||!tournamentFromSurface(surface))stop('SMASH_READ_SURFACE_INVALID');return true;
}
function smashStoreFromSurface(surface){return smashReadFromSurface(surface)&&surface.settings.bindings.some(x=>x.name==='APP_NATIVE_MY_SMASH_STORE_ENABLED');}
function smashExtraFromSurface(surface){return smashStoreFromSurface(surface)&&smashExtraBindings().every(e=>surface.settings.bindings.some(x=>x.name===e.name));}
function smashMutationFromSurface(surface,allowMutations=SMASH_MUTATION_APPROVAL===SMASH_VALIDATION_MARKER){return smashReadFromSurface(surface,allowMutations)&&surface.settings.bindings.some(x=>x.name==='APP_NATIVE_MY_SMASH_MUTATIONS_ENABLED');}
function smashManagedFromSurface(surface){return smashMutationFromSurface(surface)&&surface.settings.bindings.some(x=>x.name==='APP_NATIVE_MY_SMASH_MANAGED_ENABLED');}
function smashMemberPublicFromSurface(surface){return smashManagedFromSurface(surface)&&surface.settings.bindings.some(x=>x.name==='APP_NATIVE_MY_SMASH_MEMBER_PUBLIC_ENABLED');}
function smashSamplesFromSurface(surface){return smashMemberPublicFromSurface(surface)&&surface.settings.bindings.some(x=>x.name==='APP_NATIVE_MY_SMASH_SAMPLES_ENABLED');}
function smashNrRefreshFromSurface(surface){return smashSamplesFromSurface(surface)&&surface.settings.bindings.some(x=>x.name===SMASH_NR_REFRESH_BINDING);}
function smashStoreDefinitions(){
 const sql=fs.readFileSync(path.join(ROOT,SMASH_STORE_SCHEMA),'utf8'),defs=(sql.match(/CREATE (?:TABLE|(?:UNIQUE )?INDEX) app_smash_[\s\S]*?;/g)||[]).concat(sql.match(/CREATE TRIGGER tr_smash_[\s\S]*?END;/g)||[]);
 if(!defs.length||new Set(defs.map(x=>x.match(/^CREATE (?:TABLE|(?:UNIQUE )?INDEX|TRIGGER) (\w+)/)?.[1])).size!==defs.length)stop('SMASH_STORE_DEFINITION_INVALID');return defs;
}
function smashCatalogExpected(){
 const seed=fs.readFileSync(path.join(ROOT,SMASH_CATALOG_SEED),'utf8'),rows=[...seed.matchAll(/INSERT INTO app_smash_cards VALUES\('([A-Z0-9-]+)','(N|R|LR)',NULL,1\);\s*INSERT INTO app_smash_card_content VALUES\('\1','([^']+)','([A-Z0-9-]+)'\);/g)].map(m=>[m[1],m[2],null,1,m[3],m[4]]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
 if(rows.length!==37||new Set(rows.map(x=>x[0])).size!==37||rows.filter(x=>x[1]==='N').length!==24||rows.filter(x=>x[1]==='R').length!==12||rows.filter(x=>x[1]==='LR').length!==1)stop('SMASH_CATALOG_SEED_INVALID');return rows;
}
function smashCatalogWitnessSql(){return "SELECT c.card_id,c.rarity,c.owner_member_id,c.enabled,f.display_name,f.art_key FROM app_smash_cards c LEFT JOIN app_smash_card_content f USING(card_id) ORDER BY c.card_id";}
// Replay only successful fixed-card edits from the immutable developer receipts.
// Fixed identifiers, rarity, ownership and enabled state remain exact.
function smashFixedCatalogEditSql(){return "SELECT operation_id,kind,before_json,after_json,response_json FROM app_smash_admin_operations WHERE kind IN ('editCard','nrCatalogRefresh') AND COALESCE(json_extract(response_json,'$.cancelled'),0)=0 ORDER BY json_extract(response_json,'$.version') LIMIT 10001";}
function smashFixedCatalogMatches(rows,edits){
 if(!Array.isArray(rows)||!Array.isArray(edits)||edits.length>10000)return false;
 if(edits.some(x=>x.kind==='nrCatalogRefresh')){try{return require('./my-smash-nr-witness.cjs').refreshedCatalogMatches(rows,edits,smashFixedCatalogMatches,require('../d1-staging/app-native/my-smash-nr-catalog-v2.mjs').NR_CATALOG,require('./my-smash-nr-art.cjs').loadNrArt(ROOT));}catch{return false;}}
 const expected=smashCatalogExpected().filter(x=>x[1]!=='LR'),byId=new Map(expected.map(x=>[x[0],x]));let version=0;
 try{for(const e of edits){
  const before=JSON.parse(e.before_json),detail=JSON.parse(e.after_json).detail,result=JSON.parse(e.response_json),req=before.request;
  if(!detail||!req||result.action!=='editCard'||req.action!=='editCard'||req.operationId!==e.operation_id||result.operationId!==e.operation_id||!Number.isSafeInteger(result.version)||result.version<=version||result.version!==req.expectedVersion+1||before.state.version!==req.expectedVersion||req.cardId!==detail.cardId||req.name!==detail.name||req.artKey!==detail.artKey)return false;
  version=result.version;
  if(typeof detail.name!=='string'||!detail.name.trim()||detail.name.trim()!==detail.name||detail.name.length>40||/[\u0000-\u001f\u007f]/.test(detail.name))return false;
  if(detail.rarity==='LR'){if(!(detail.artKey==='LR-ART-INITIAL'||/^S(?:0[1-9]|1[0-9]|2[0-4])$/.test(detail.artKey))||!/^LR-/.test(detail.cardId))return false;continue;}
  const item=byId.get(detail.cardId);if(!item||item[1]!==detail.rarity||item[4]!==detail.previousName||item[5]!==detail.previousArtKey||!expected.some(x=>x[1]===item[1]&&x[0]===detail.artKey))return false;
  item[4]=detail.name;item[5]=detail.artKey;
 }}catch{return false;}
 return JSON.stringify(rows.map(x=>[x.card_id,x.rarity,x.owner_member_id,x.enabled,x.display_name,x.art_key]))===JSON.stringify(expected);
}
function smashStorePreviewWitnessSql(){return "SELECT (SELECT COUNT(*) FROM app_smash_program_epoch WHERE singleton_key='smash' AND activated_at IS NULL) AS epoch,(SELECT COUNT(*) FROM app_smash_draw_control WHERE singleton_key='smash' AND state='paused' AND reason='initial' AND version=1) AS paused,(SELECT COUNT(*) FROM app_smash_admin_control WHERE singleton_key='smash' AND version=1) AS control,(SELECT COUNT(*) FROM app_smash_profiles)+(SELECT COUNT(*) FROM app_smash_inventory)+(SELECT COUNT(*) FROM app_smash_formal_developer_admin)+(SELECT COUNT(*) FROM app_smash_operations)+(SELECT COUNT(*) FROM app_smash_admin_operations)+(SELECT COUNT(*) FROM app_smash_ticket_journal)+(SELECT COUNT(*) FROM app_smash_eligibility_events)+(SELECT COUNT(*) FROM app_smash_card_content f WHERE NOT EXISTS(SELECT 1 FROM app_smash_cards c WHERE c.card_id=f.card_id)) AS n";}
// Aggregate-only live witnesses. No private names, images, balances or raw IDs
// leave D1. A live mode is accepted only after separately recorded approval.
function smashLiveWitnessSql(managed=false){
 // Use both columns of the existing operation PK for reverse journal lookup; retain the exact prefixed-ID comparison.
 // Materialize the immutable LR weights and grouped journal totals only within this read-only statement.
 const checks=[
 "(SELECT COUNT(*) FROM app_smash_ticket_program t JOIN app_smash_program_epoch e USING(singleton_key) JOIN app_smash_draw_control d USING(singleton_key) WHERE t.singleton_key='smash' AND ((t.state='inactive' AND e.activated_at IS NULL AND d.state='paused') OR (t.state IN ('active','retired') AND length(e.activated_at)=24 AND strftime('%Y-%m-%dT%H:%M:%fZ',e.activated_at)=e.activated_at AND (t.state='active' OR d.state='paused'))))<>1",
 "(SELECT COUNT(*) FROM app_smash_publication p WHERE p.singleton_key='smash' AND p.version=1+(SELECT COUNT(*) FROM app_smash_admin_operations a WHERE a.kind='publication' AND COALESCE(json_extract(a.response_json,'$.cancelled'),0)=0) AND ((p.scope='limited')=(EXISTS(SELECT 1 FROM app_smash_publication_members))))<>1",
 "(SELECT COUNT(*) FROM app_smash_admin_control a WHERE a.singleton_key='smash' AND a.version=1+(SELECT COUNT(*) FROM app_smash_admin_operations o WHERE COALESCE(json_extract(o.response_json,'$.cancelled'),0)=0))<>1",
 "(SELECT COUNT(*) FROM app_smash_admin_operations o WHERE json_extract(o.response_json,'$.operationId') IS NOT o.operation_id OR (COALESCE(json_extract(o.response_json,'$.cancelled'),0)=0 AND (json_extract(o.response_json,'$.action') IS NOT o.kind OR json_type(o.response_json,'$.version') IS NOT 'integer')))",
 "(WITH zs_lr_snapshot AS MATERIALIZED (SELECT (SELECT json_extract(o.after_json,'$.detail.weights') FROM app_smash_admin_operations o WHERE o.kind='lrConfigure' AND COALESCE(json_extract(o.response_json,'$.cancelled'),0)=0 ORDER BY json_extract(o.response_json,'$.version') DESC LIMIT 1) AS weights) SELECT CASE WHEN weights IS NULL THEN (SELECT COUNT(*) FROM app_smash_cards WHERE rarity='LR' AND enabled=1)<>1 ELSE json_type(weights) IS NOT 'array' OR json_array_length(weights) NOT BETWEEN 1 AND 100 OR (SELECT COALESCE(SUM(json_extract(value,'$.weight')),0) FROM json_each(weights))<>100 OR (SELECT COUNT(*) FROM app_smash_cards WHERE rarity='LR' AND enabled=1)<>json_array_length(weights) OR EXISTS(SELECT 1 FROM json_each(weights) w WHERE json_type(w.value,'$.weight') IS NOT 'integer' OR json_extract(w.value,'$.weight') NOT BETWEEN 1 AND 100 OR NOT EXISTS(SELECT 1 FROM app_smash_cards c WHERE c.card_id=json_extract(w.value,'$.cardId') AND c.rarity='LR' AND c.enabled=1)) OR (SELECT COUNT(DISTINCT json_extract(value,'$.cardId')) FROM json_each(weights))<>json_array_length(weights) END FROM zs_lr_snapshot)",
 "(SELECT COUNT(*) FROM app_smash_cards c LEFT JOIN app_smash_card_content f USING(card_id) WHERE (c.rarity IN ('N','R','LR') AND f.card_id IS NULL) OR (c.rarity IN ('SR','UR') AND (f.card_id IS NOT NULL OR NOT EXISTS(SELECT 1 FROM app_smash_profiles p WHERE p.member_id=c.owner_member_id))))",
 "(SELECT COUNT(*) FROM app_smash_card_content f WHERE NOT EXISTS(SELECT 1 FROM app_smash_cards c WHERE c.card_id=f.card_id))",
 "(SELECT COUNT(*) FROM app_smash_profiles p JOIN members m USING(member_id) WHERE m.active=1 AND COALESCE((SELECT eligible FROM app_smash_eligibility_events h WHERE h.member_id=p.member_id ORDER BY revision DESC LIMIT 1),-1)<>(p.consent='accepted' AND p.owner_enabled=1 AND p.developer_stopped=0))",
 "(SELECT COUNT(*) FROM app_smash_profile_images i WHERE NOT EXISTS(SELECT 1 FROM app_smash_profiles p WHERE p.member_id=i.member_id) OR length(i.jpeg_base64)<>4*((i.bytes+2)/3) OR i.sha256 GLOB '*[^0-9a-f]*' OR substr(i.jpeg_base64,1,3)<>'/9j')",
 "(SELECT COUNT(*) FROM app_smash_card_marks m WHERE NOT EXISTS(SELECT 1 FROM app_smash_inventory i WHERE i.member_id=m.member_id AND i.card_id=m.card_id))",
 "(SELECT COUNT(*) FROM app_smash_operations o WHERE json_extract(o.response_json,'$.operationId') IS NOT o.operation_id OR (o.kind='draw' AND COALESCE(json_extract(o.response_json,'$.cancelled'),0)=0 AND COALESCE(json_extract(o.response_json,'$.stopped'),0)=0 AND NOT EXISTS(SELECT 1 FROM app_smash_ticket_journal j WHERE j.member_id=o.member_id AND j.operation_id='SMASH-'||o.operation_id AND j.kind='draw' AND j.delta=-1 AND j.source_id=json_extract(o.response_json,'$.cardId'))) OR (o.kind='exchange' AND COALESCE(json_extract(o.response_json,'$.cancelled'),0)=0 AND NOT EXISTS(SELECT 1 FROM app_smash_ticket_journal j WHERE j.member_id=o.member_id AND j.operation_id='SMASH-'||o.operation_id AND j.kind='exchange' AND j.delta=1 AND j.source_id=o.operation_id AND json_extract(o.response_json,'$.exchanged') IN (3,5))) OR (o.kind='profile' AND json_extract(o.response_json,'$.awarded')=5 AND NOT EXISTS(SELECT 1 FROM app_smash_ticket_journal j WHERE j.member_id=o.member_id AND j.operation_id='SMASH-'||o.operation_id AND j.kind='first_card' AND j.delta=5)))",
 "(SELECT COUNT(*) FROM app_smash_ticket_journal j WHERE j.kind NOT IN ('first_card','practice','duty','shuttle','practice_bonus','visitor','tournament','manual','draw','exchange','practice_adjust','duty_adjust','shuttle_adjust','visitor_adjust','practice_bonus_adjust') OR (j.kind IN ('draw','exchange','first_card') AND NOT EXISTS(SELECT 1 FROM app_smash_operations o WHERE o.member_id=j.member_id AND o.operation_id=CAST(substr(CAST(j.operation_id AS BLOB),7) AS TEXT) AND 'SMASH-'||o.operation_id=j.operation_id AND COALESCE(json_extract(o.response_json,'$.cancelled'),0)=0 AND ((j.kind='draw' AND o.kind='draw' AND j.delta=-1 AND json_extract(o.response_json,'$.cardId')=j.source_id AND EXISTS(SELECT 1 FROM app_smash_cards c WHERE c.card_id=j.source_id AND c.rarity=json_extract(o.response_json,'$.rarity'))) OR (j.kind='exchange' AND o.kind='exchange' AND j.delta=1 AND j.source_id=o.operation_id AND json_extract(o.response_json,'$.exchanged') IN (3,5)) OR (j.kind='first_card' AND o.kind='profile' AND j.delta=5 AND j.source_id=o.member_id AND json_extract(o.response_json,'$.awarded')=5)))) OR (j.kind='manual' AND NOT EXISTS(SELECT 1 FROM app_smash_admin_operations a WHERE a.operation_id=j.source_id AND a.kind='grant' AND j.operation_id='SMASH-ADMIN-'||a.operation_id AND json_extract(a.after_json,'$.detail.memberId')=j.member_id AND json_extract(a.after_json,'$.detail.amount')=j.delta AND j.delta BETWEEN 1 AND 1000)))",
 "(SELECT COUNT(*) FROM app_smash_admin_operations a WHERE a.kind='grant' AND COALESCE(json_extract(a.response_json,'$.cancelled'),0)=0 AND (SELECT COUNT(*) FROM app_smash_ticket_journal j WHERE j.kind='manual' AND j.operation_id='SMASH-ADMIN-'||a.operation_id AND j.source_id=a.operation_id AND j.member_id=json_extract(a.after_json,'$.detail.memberId') AND j.delta=json_extract(a.after_json,'$.detail.amount'))<>1)",
 " (SELECT COUNT(*) FROM app_smash_admin_operations a WHERE a.kind='grantAll' AND (json_type(a.after_json,'$.detail.memberIds') IS NOT 'array' OR json_array_length(a.after_json,'$.detail.memberIds') NOT BETWEEN 1 AND 100 OR json_array_length(a.after_json,'$.detail.memberIds') IS NOT json_extract(a.after_json,'$.detail.count') OR json_array_length(a.after_json,'$.detail.memberIds')<>(SELECT COUNT(DISTINCT value) FROM json_each(a.after_json,'$.detail.memberIds')) OR json_extract(a.after_json,'$.detail.total') IS NOT json_extract(a.after_json,'$.detail.count')*json_extract(a.after_json,'$.detail.amount') OR EXISTS(SELECT 1 FROM json_each(a.after_json,'$.detail.memberIds') m WHERE NOT EXISTS(SELECT 1 FROM app_smash_admin_operations c WHERE c.operation_id=a.operation_id||':'||m.value AND c.kind='grant' AND c.actor_member_id=a.actor_member_id AND c.request_hash=a.request_hash AND c.at_raw=a.at_raw AND json_extract(c.after_json,'$.detail.groupOperationId')=a.operation_id AND json_extract(c.after_json,'$.detail.memberId')=m.value AND json_extract(c.after_json,'$.detail.amount')=json_extract(a.after_json,'$.detail.amount') AND json_extract(c.after_json,'$.detail.reason')=json_extract(a.after_json,'$.detail.reason'))) OR (SELECT COUNT(*) FROM app_smash_admin_operations c WHERE c.kind='grant' AND json_extract(c.after_json,'$.detail.groupOperationId')=a.operation_id)<>json_array_length(a.after_json,'$.detail.memberIds')))",
 " (SELECT COUNT(*) FROM app_smash_admin_operations c WHERE c.kind='grant' AND json_extract(c.after_json,'$.detail.groupOperationId') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM app_smash_admin_operations a WHERE a.kind='grantAll' AND a.operation_id=json_extract(c.after_json,'$.detail.groupOperationId') AND EXISTS(SELECT 1 FROM json_each(a.after_json,'$.detail.memberIds') m WHERE c.operation_id=a.operation_id||':'||m.value)))",
 "(SELECT COUNT(*) FROM app_smash_operations o JOIN app_smash_ticket_journal j ON j.member_id=o.member_id AND j.operation_id='SMASH-'||o.operation_id WHERE (COALESCE(json_extract(o.response_json,'$.cancelled'),0)=1 OR COALESCE(json_extract(o.response_json,'$.stopped'),0)=1))",
 "(SELECT COUNT(*) FROM (SELECT member_id,source_id,CASE WHEN kind LIKE '%_adjust' THEN substr(kind,1,length(kind)-7) ELSE kind END AS k,SUM(delta) AS net FROM app_smash_ticket_journal WHERE kind IN ('practice','practice_adjust','duty','duty_adjust','shuttle','shuttle_adjust','visitor','visitor_adjust') GROUP BY member_id,source_id,k) WHERE net NOT IN (0,CASE WHEN k IN ('duty','shuttle') THEN 2 ELSE 3 END))",
 "(SELECT COUNT(*) FROM (SELECT member_id,SUM(CASE WHEN kind IN ('practice_bonus','practice_bonus_adjust') THEN delta ELSE 0 END) AS bonus,SUM(CASE WHEN kind IN ('practice','practice_adjust') THEN delta ELSE 0 END) AS practice,SUM(kind IN ('practice','practice_adjust','practice_bonus','practice_bonus_adjust')) AS n FROM app_smash_ticket_journal GROUP BY member_id) x WHERE bonus<0 OR bonus%3<>0 OR practice<0 OR practice%3<>0 OR bonus>(practice/(3*"+practiceBonusEverySql('x.member_id')+"))*3 OR (EXISTS(SELECT 1 FROM app_smash_ticket_program WHERE state='active') AND EXISTS(SELECT 1 FROM members m WHERE m.member_id=x.member_id AND m.active=1) AND bonus<>(practice/(3*"+practiceBonusEverySql('x.member_id')+"))*3 AND NOT EXISTS(SELECT 1 FROM app_smash_admin_operations a CROSS JOIN json_each(a.after_json,'$.detail.excludedResiduals') e WHERE a.operation_id='SMASH-PRACTICE-BONUS-V3' AND a.kind='practiceBonusV3' AND json_extract(e.value,'$[0]')=x.member_id AND json_extract(e.value,'$[1]')=practice AND json_extract(e.value,'$[2]')=bonus AND json_extract(e.value,'$[3]')=n)))",
 " (SELECT COUNT(*) FROM app_smash_admin_operations a WHERE a.kind='practiceBonusV3Member' AND (a.operation_id IS NOT 'SMASH-PRACTICE-BONUS-V3:'||json_extract(a.after_json,'$.detail.memberId') OR json_extract(a.response_json,'$.bonusEvery') IS NOT 3 OR json_type(a.after_json,'$.detail.amount') IS NOT 'integer' OR json_extract(a.after_json,'$.detail.amount')<=0 OR json_extract(a.after_json,'$.detail.amount')%3<>0 OR json_extract(a.after_json,'$.detail.amount') IS NOT (json_extract(a.before_json,'$.practiceNet')/9)*3-json_extract(a.before_json,'$.bonusNet') OR NOT EXISTS(SELECT 1 FROM app_smash_ticket_journal j WHERE j.operation_id=a.operation_id AND j.member_id=json_extract(a.after_json,'$.detail.memberId') AND j.kind='practice_bonus_adjust' AND j.source_id='SMASH-PRACTICE-BONUS' AND j.delta=json_extract(a.after_json,'$.detail.amount') AND j.at_raw=a.at_raw)))",
 " (SELECT COUNT(*) FROM app_smash_ticket_journal j WHERE j.operation_id LIKE 'SMASH-PRACTICE-BONUS-V3:%' AND NOT EXISTS(SELECT 1 FROM app_smash_admin_operations a WHERE a.operation_id=j.operation_id AND a.kind='practiceBonusV3Member' AND j.member_id=json_extract(a.after_json,'$.detail.memberId') AND j.delta=json_extract(a.after_json,'$.detail.amount') AND j.kind='practice_bonus_adjust' AND j.source_id='SMASH-PRACTICE-BONUS' AND j.at_raw=a.at_raw))",
 " (SELECT COUNT(*) FROM app_smash_admin_operations a WHERE (a.kind='practiceBonusV3' OR a.operation_id='SMASH-PRACTICE-BONUS-V3') AND (a.kind<>'practiceBonusV3' OR a.operation_id<>'SMASH-PRACTICE-BONUS-V3' OR json_extract(a.response_json,'$.bonusEvery') IS NOT 3 OR json_type(a.after_json,'$.detail.excludedResiduals') IS NOT 'array' OR EXISTS(SELECT 1 FROM json_each(a.after_json,'$.detail.excludedResiduals') e WHERE CASE WHEN e.type<>'array' THEN 1 ELSE json_array_length(e.value)<>4 OR json_type(e.value,'$[0]') IS NOT 'text' OR length(json_extract(e.value,'$[0]')) NOT BETWEEN 3 AND 100 OR json_type(e.value,'$[1]') IS NOT 'integer' OR json_extract(e.value,'$[1]')<=0 OR json_extract(e.value,'$[1]')%3<>0 OR json_type(e.value,'$[2]') IS NOT 'integer' OR json_extract(e.value,'$[2]')<>(json_extract(e.value,'$[1]')/15)*3 OR json_extract(e.value,'$[2]')>=(json_extract(e.value,'$[1]')/9)*3 OR json_type(e.value,'$[3]') IS NOT 'integer' OR json_extract(e.value,'$[3]')<=0 END) OR json_array_length(a.after_json,'$.detail.excludedResiduals')<>(SELECT COUNT(DISTINCT json_extract(e.value,'$[0]')) FROM json_each(a.after_json,'$.detail.excludedResiduals') e WHERE e.type='array')))",
 // Validate immutable exchange details before reconstructing card quantities.
 "(SELECT COUNT(*) FROM app_smash_operations o WHERE o.kind='exchange' AND COALESCE(json_extract(o.response_json,'$.cancelled'),0)=0 AND (json_type(o.response_json,'$.exchangedCards') IS NOT 'array' OR json_array_length(o.response_json,'$.exchangedCards') NOT BETWEEN 1 AND 5 OR (SELECT COALESCE(SUM(CASE WHEN e.type='object' THEN json_extract(e.value,'$.quantity') ELSE 0 END),0) FROM json_each(o.response_json,'$.exchangedCards') e)<>json_extract(o.response_json,'$.exchanged') OR EXISTS(SELECT 1 FROM json_each(o.response_json,'$.exchangedCards') e WHERE CASE WHEN e.type<>'object' THEN 1 ELSE json_type(e.value,'$.cardId') IS NOT 'text' OR json_type(e.value,'$.quantity') IS NOT 'integer' OR json_extract(e.value,'$.quantity') NOT BETWEEN 1 AND 5 OR NOT EXISTS(SELECT 1 FROM app_smash_cards c WHERE c.card_id=json_extract(e.value,'$.cardId')) END) OR (SELECT COUNT(*) FROM json_each(o.response_json,'$.exchangedCards'))<>(SELECT COUNT(DISTINCT CASE WHEN e.type='object' THEN json_extract(e.value,'$.cardId') END) FROM json_each(o.response_json,'$.exchangedCards') e)))",
 "(WITH zs_draw_counts AS MATERIALIZED (SELECT member_id,source_id AS card_id,COUNT(*) AS n FROM app_smash_ticket_journal WHERE kind='draw' GROUP BY member_id,source_id), zs_exchange_counts AS MATERIALIZED (SELECT i.member_id,i.card_id,SUM(CASE WHEN e.type='object' THEN json_extract(e.value,'$.quantity') ELSE 0 END) AS n FROM app_smash_operations o CROSS JOIN json_each(o.response_json,'$.exchangedCards') e CROSS JOIN app_smash_inventory i WHERE o.kind='exchange' AND COALESCE(json_extract(o.response_json,'$.cancelled'),0)=0 AND i.member_id=o.member_id AND i.card_id=CASE WHEN e.type='object' THEN json_extract(e.value,'$.cardId') ELSE NULL END GROUP BY i.member_id,i.card_id) SELECT COUNT(*) FROM app_smash_inventory i LEFT JOIN zs_draw_counts d ON d.member_id=i.member_id AND d.card_id=i.card_id LEFT JOIN zs_exchange_counts x ON x.member_id=i.member_id AND x.card_id=i.card_id WHERE i.quantity<1 OR i.quantity<>COALESCE(d.n,0)-COALESCE(x.n,0))",
 "(SELECT COUNT(*) FROM (SELECT DISTINCT member_id,source_id FROM app_smash_ticket_journal WHERE kind='draw') j WHERE NOT EXISTS(SELECT 1 FROM app_smash_inventory i WHERE i.member_id=j.member_id AND i.card_id=j.source_id))",
 "(SELECT COUNT(*) FROM app_smash_operations o JOIN json_each(o.response_json,'$.exchangedCards') e WHERE o.kind='exchange' AND COALESCE(json_extract(o.response_json,'$.cancelled'),0)=0 AND CASE WHEN e.type='object' THEN NOT EXISTS(SELECT 1 FROM app_smash_inventory i WHERE i.member_id=o.member_id AND i.card_id=json_extract(e.value,'$.cardId')) ELSE 1 END)",
 "(SELECT COUNT(*) FROM (SELECT member_id FROM app_smash_inventory UNION SELECT member_id FROM app_smash_ticket_journal WHERE kind IN ('draw','exchange')) m WHERE COALESCE((SELECT SUM(quantity) FROM app_smash_inventory i WHERE i.member_id=m.member_id),0)<>(SELECT COALESCE(SUM(CASE WHEN kind='draw' THEN 1 WHEN kind='exchange' THEN -(SELECT json_extract(o.response_json,'$.exchanged') FROM app_smash_operations o WHERE o.member_id=j.member_id AND o.operation_id=CAST(substr(CAST(j.operation_id AS BLOB),7) AS TEXT) AND 'SMASH-'||o.operation_id=j.operation_id) ELSE 0 END),0) FROM app_smash_ticket_journal j WHERE j.member_id=m.member_id))"
 ];
 if(managed){const i=checks.findIndex(x=>x.includes("c.rarity IN ('SR','UR') AND (f.card_id IS NOT NULL"));if(i<0)stop('SMASH_MANAGED_WITNESS_RULE_MISSING');checks[i]=checks[i].replace("NOT EXISTS(SELECT 1 FROM app_smash_profiles p WHERE p.member_id=c.owner_member_id)","(NOT EXISTS(SELECT 1 FROM app_smash_profiles p WHERE p.member_id=c.owner_member_id) AND NOT (c.rarity='UR' AND EXISTS(SELECT 1 FROM app_smash_managed_card_content a WHERE a.card_id=c.card_id)))");}
 return 'SELECT ('+checks.map(x=>'('+x+')').join('+')+') AS bad';
}
function smashManagedWitnessSql(){return `SELECT (SELECT COUNT(*) FROM app_smash_managed_card_content a LEFT JOIN app_smash_cards c USING(card_id) WHERE c.card_id IS NULL OR c.rarity NOT IN ('N','R','UR','LR') OR (c.rarity='UR' AND c.owner_member_id IS NULL) OR (a.jpeg_base64 IS NOT NULL AND (length(a.jpeg_base64)<>4*((a.bytes+2)/3) OR a.sha256 GLOB '*[^0-9a-f]*' OR substr(a.jpeg_base64,1,3)<>'/9j')) OR a.version<>(SELECT COUNT(*) FROM app_smash_admin_operations o WHERE ((o.kind=CASE WHEN c.rarity='UR' THEN 'managedUr' ELSE 'managedFixed' END OR (o.kind='managedUrAuto' AND c.rarity='UR' AND json_extract(o.after_json,'$.detail.ownerMemberId')=c.owner_member_id AND json_extract(o.after_json,'$.detail.source')='memberLifecycle' AND json_extract(o.response_json,'$.cardVersion')=1) OR (o.kind='managedUrAll' AND c.rarity='UR' AND json_extract(o.after_json,'$.detail.editorRole')='developer' AND json_extract(o.after_json,'$.detail.ownerMemberId')=c.owner_member_id AND json_type(o.after_json,'$.detail.previousEnabled') IN ('true','false'))) OR (o.kind='lrConfigure' AND c.rarity='LR' AND json_extract(o.after_json,'$.detail.mode')='add' AND json_extract(o.response_json,'$.cardVersion')=1 AND json_extract(o.after_json,'$.detail.cardVersion')=1)) AND json_extract(o.response_json,'$.cardId')=a.card_id AND COALESCE(json_extract(o.response_json,'$.cancelled'),0)=0) OR NOT EXISTS(SELECT 1 FROM app_smash_admin_operations o WHERE ((o.kind=CASE WHEN c.rarity='UR' THEN 'managedUr' ELSE 'managedFixed' END OR (o.kind='managedUrAuto' AND c.rarity='UR' AND json_extract(o.after_json,'$.detail.ownerMemberId')=c.owner_member_id AND json_extract(o.after_json,'$.detail.source')='memberLifecycle' AND json_extract(o.response_json,'$.cardVersion')=1) OR (o.kind='managedUrAll' AND c.rarity='UR' AND json_extract(o.after_json,'$.detail.editorRole')='developer' AND json_extract(o.after_json,'$.detail.ownerMemberId')=c.owner_member_id AND json_type(o.after_json,'$.detail.previousEnabled') IN ('true','false'))) OR (o.kind='lrConfigure' AND c.rarity='LR' AND json_extract(o.after_json,'$.detail.mode')='add' AND json_extract(o.response_json,'$.cardVersion')=1 AND json_extract(o.after_json,'$.detail.cardVersion')=1)) AND COALESCE(json_extract(o.response_json,'$.cancelled'),0)=0 AND json_extract(o.response_json,'$.cardId')=a.card_id AND json_extract(o.response_json,'$.cardVersion')=a.version AND json_extract(o.after_json,'$.detail.cardVersion')=a.version AND json_extract(o.after_json,'$.detail.cardId')=a.card_id AND json_extract(o.after_json,'$.detail.name')=a.display_name AND json_extract(o.after_json,'$.detail.artKey')=a.art_key AND json_extract(o.after_json,'$.detail.effect')=a.effect AND json_extract(o.after_json,'$.detail.imageHash') IS a.sha256 AND (c.rarity<>'UR' OR o.kind IN ('managedUrAll','managedUrAuto') OR o.actor_member_id=c.owner_member_id)))+(SELECT COUNT(*) FROM app_smash_admin_operations o WHERE (o.kind IN ('managedUr','managedFixed','managedUrAll','managedUrAuto') OR (o.kind='lrConfigure' AND json_type(o.response_json,'$.cardVersion') IS NOT NULL)) AND (COALESCE(json_extract(o.response_json,'$.cancelled'),0)<>0 OR json_type(o.response_json,'$.cardVersion') IS NOT 'integer' OR NOT EXISTS(SELECT 1 FROM app_smash_managed_card_content a JOIN app_smash_cards c USING(card_id) WHERE a.card_id=json_extract(o.response_json,'$.cardId') AND json_extract(o.response_json,'$.cardVersion') BETWEEN 1 AND a.version AND ((o.kind=CASE WHEN c.rarity='UR' THEN 'managedUr' ELSE 'managedFixed' END OR (o.kind='managedUrAuto' AND c.rarity='UR' AND json_extract(o.after_json,'$.detail.ownerMemberId')=c.owner_member_id AND json_extract(o.after_json,'$.detail.source')='memberLifecycle' AND json_extract(o.response_json,'$.cardVersion')=1) OR (o.kind='managedUrAll' AND c.rarity='UR' AND json_extract(o.after_json,'$.detail.editorRole')='developer' AND json_extract(o.after_json,'$.detail.ownerMemberId')=c.owner_member_id AND json_type(o.after_json,'$.detail.previousEnabled') IN ('true','false'))) OR (o.kind='lrConfigure' AND c.rarity='LR' AND json_extract(o.after_json,'$.detail.mode')='add' AND json_extract(o.response_json,'$.cardVersion')=1 AND json_extract(o.after_json,'$.detail.cardVersion')=1)) AND (c.rarity<>'UR' OR o.kind IN ('managedUrAll','managedUrAuto') OR o.actor_member_id=c.owner_member_id))))+(SELECT COUNT(*) FROM (SELECT json_extract(response_json,'$.cardId'),json_extract(response_json,'$.cardVersion') FROM app_smash_admin_operations WHERE kind IN ('managedUr','managedFixed','managedUrAll','managedUrAuto') OR (kind='lrConfigure' AND json_type(response_json,'$.cardVersion') IS NOT NULL) GROUP BY 1,2 HAVING COUNT(*)<>1))+(SELECT COUNT(*) FROM app_smash_admin_operations o WHERE o.kind='managedSr' AND (COALESCE(json_extract(o.response_json,'$.cancelled'),0)<>0 OR json_extract(o.response_json,'$.action') IS NOT 'managedSr' OR json_type(o.response_json,'$.cardVersion') IS NOT 'integer' OR json_extract(o.response_json,'$.cardVersion') IS NOT json_extract(o.after_json,'$.detail.profileVersion') OR json_extract(o.response_json,'$.cardId') IS NOT json_extract(o.after_json,'$.detail.cardId') OR json_extract(o.after_json,'$.detail.profileVersion') IS NOT json_extract(o.before_json,'$.profileVersion')+1 OR COALESCE(json_extract(o.after_json,'$.detail.effect'),'') NOT IN ('none','glow','sparkle','warm','mono','cool','vivid','soft','sepia','neon','gold','hologram') OR NOT EXISTS(SELECT 1 FROM app_smash_cards c JOIN app_smash_profiles p ON p.member_id=c.owner_member_id WHERE c.card_id=json_extract(o.response_json,'$.cardId') AND c.rarity='SR' AND c.owner_member_id=json_extract(o.after_json,'$.detail.memberId') AND json_extract(o.response_json,'$.cardVersion') BETWEEN 1 AND p.version)))+(SELECT COUNT(*) FROM (SELECT json_extract(after_json,'$.detail.memberId'),json_extract(after_json,'$.detail.profileVersion') FROM app_smash_admin_operations WHERE kind='managedSr' GROUP BY 1,2 HAVING COUNT(*)<>1)) AS bad`;}
function smashSampleWitnessSql(){
 const legacy="a.sample_id GLOB 'S[0-9][0-9]' AND CAST(substr(a.sample_id,2) AS INTEGER) BETWEEN 1 AND 24",custom="length(a.sample_id)=18 AND substr(a.sample_id,1,2)='S-' AND substr(a.sample_id,3) NOT GLOB '*[^0-9a-f]*'",success="o.kind='sampleManage' AND COALESCE(json_extract(o.response_json,'$.cancelled'),0)=0",row="json_extract(o.after_json,'$.detail.sampleId')=a.sample_id AND json_extract(o.after_json,'$.detail.slotId')=a.slot_id";
 const checks=[
  "(SELECT COUNT(*) FROM app_smash_sample_catalog a WHERE "+legacy+" AND a.sample_id=a.slot_id AND a.sha256 IS NULL)<>24",
  "(SELECT COUNT(*) FROM app_smash_sample_catalog a WHERE NOT (("+legacy+") OR ("+custom+")) OR (a.sha256 IS NULL AND NOT ("+legacy+")) OR (a.sha256 IS NOT NULL AND (NOT ("+custom+") OR length(a.jpeg_base64)<>4*((a.bytes+2)/3) OR a.sha256 GLOB '*[^0-9a-f]*' OR substr(a.jpeg_base64,1,3)<>'/9j' OR NOT EXISTS(SELECT 1 FROM app_smash_admin_operations o WHERE "+success+" AND "+row+" AND json_extract(o.after_json,'$.detail.imageAction')='upload' AND json_extract(o.after_json,'$.detail.imageHash')=a.sha256))))",
  "(SELECT COUNT(*) FROM app_smash_sample_catalog a WHERE (a.version=1 AND a.sha256 IS NULL AND (a.display_name<>'サンプル '||CAST(substr(a.sample_id,2) AS INTEGER) OR a.selectable<>1)) OR ((a.version<>1 OR a.sha256 IS NOT NULL) AND NOT EXISTS(SELECT 1 FROM app_smash_admin_operations o WHERE "+success+" AND "+row+" AND json_extract(o.after_json,'$.detail.sampleVersion')=a.version AND json_extract(o.after_json,'$.detail.name')=a.display_name AND json_extract(o.after_json,'$.detail.selectable')=a.selectable)))",
  "(SELECT COUNT(*) FROM app_smash_admin_operations o WHERE "+success+" AND (json_type(o.after_json,'$.detail.sampleVersion') IS NOT 'integer' OR json_extract(o.after_json,'$.detail.previousVersion')<>json_extract(o.after_json,'$.detail.sampleVersion')-1 OR NOT EXISTS(SELECT 1 FROM app_smash_sample_catalog a WHERE "+row+" AND a.version>=json_extract(o.after_json,'$.detail.sampleVersion'))))",
  "(SELECT COUNT(*) FROM (SELECT json_extract(after_json,'$.detail.slotId'),json_extract(after_json,'$.detail.sampleVersion') FROM app_smash_admin_operations WHERE kind='sampleManage' GROUP BY 1,2 HAVING COUNT(*)<>1))",
  "(SELECT COUNT(*) FROM (SELECT slot_id,MAX(version) AS v FROM app_smash_sample_catalog GROUP BY slot_id) a WHERE a.v<>(CASE WHEN length(a.slot_id)=3 THEN 1 ELSE 0 END)+(SELECT COUNT(*) FROM app_smash_admin_operations o WHERE "+success+" AND json_extract(o.after_json,'$.detail.slotId')=a.slot_id))",
  "(SELECT COUNT(*) FROM app_smash_sample_catalog a WHERE a.selectable=1 AND NOT EXISTS(SELECT 1 FROM app_smash_sample_catalog n WHERE n.slot_id=a.slot_id AND n.version>a.version)) NOT BETWEEN 1 AND 100",
  "(SELECT COUNT(*) FROM app_smash_profiles p WHERE NOT EXISTS(SELECT 1 FROM app_smash_sample_catalog a WHERE a.sample_id=p.sample_id))",
  "(SELECT COUNT(*) FROM app_smash_managed_card_content c WHERE (c.art_key GLOB 'S[0-9][0-9]' OR c.art_key GLOB 'S-*') AND NOT EXISTS(SELECT 1 FROM app_smash_sample_catalog a WHERE a.sample_id=c.art_key))",
  "(SELECT COUNT(*) FROM app_smash_card_content c WHERE (c.art_key GLOB 'S[0-9][0-9]' OR c.art_key GLOB 'S-*') AND NOT EXISTS(SELECT 1 FROM app_smash_sample_catalog a WHERE a.sample_id=c.art_key))"
 ];return 'SELECT ('+checks.map(x=>'('+x+')').join('+')+') AS bad';
}
function smashReadWitnessSql(){return "SELECT (SELECT COUNT(*) FROM app_smash_publication WHERE singleton_key='smash' AND scope='developer' AND version=1) AS settings,(SELECT COUNT(*) FROM app_smash_publication_members) AS members,(SELECT COUNT(*) FROM app_smash_ticket_program WHERE singleton_key='smash' AND state='inactive') AS inactive";}
function tournamentBindings(){return [{name:'APP_NATIVE_TOURNAMENT_ENABLED',type:'plain_text',text:'true'}];}
function tournamentFromSurface(surface){
 const b=surface?.settings?.bindings;if(!Array.isArray(b))stop('TOURNAMENT_SURFACE_INVALID');
 const f=b.filter(x=>typeof x.name==='string'&&x.name.startsWith('APP_NATIVE_TOURNAMENT_')&&!x.name.startsWith('APP_NATIVE_TOURNAMENT_ENTRY_'));
 if(!f.length)return false;
 if(f.length!==1||f[0].name!=='APP_NATIVE_TOURNAMENT_ENABLED'||f[0].type!=='plain_text'||f[0].text!=='true'||!notificationFromSurface(surface))stop('TOURNAMENT_SURFACE_INVALID');
 return true;
}
function tournamentWitnessSql(){
 return "SELECT (SELECT COUNT(*) FROM app_smash_ticket_program WHERE singleton_key='smash' AND state IN ('inactive','active','retired')) AS settings,"+
 "(SELECT COUNT(*) FROM app_tournament_assignments a LEFT JOIN app_tournament_events e ON e.event_id=a.event_id WHERE e.event_id IS NULL OR e.deleted=1 OR a.credited<>COALESCE((SELECT SUM(j.delta) FROM app_smash_ticket_journal j WHERE j.kind='tournament' AND j.source_id=a.event_id AND j.member_id=a.member_id),0))+"+
 "(SELECT COUNT(*) FROM (SELECT source_id,member_id,SUM(delta) AS net FROM app_smash_ticket_journal WHERE kind='tournament' GROUP BY source_id,member_id) j LEFT JOIN app_tournament_assignments a ON a.event_id=j.source_id AND a.member_id=j.member_id WHERE j.net<>COALESCE(a.credited,0))+"+
 "(SELECT COUNT(*) FROM app_smash_ticket_journal j LEFT JOIN app_tournament_operations o ON o.operation_id=j.operation_id AND o.event_id=j.source_id WHERE j.kind='tournament' AND (o.operation_id IS NULL OR json_extract(o.response_json,'$.cancelled')=1 OR j.delta NOT IN (-2,2)))+"+
 "(SELECT COUNT(*) FROM app_tournament_events e WHERE e.version<>(SELECT COUNT(*) FROM app_tournament_operations o WHERE o.event_id=e.event_id AND COALESCE(json_extract(o.response_json,'$.cancelled'),0)=0) OR NOT EXISTS(SELECT 1 FROM app_tournament_operations o WHERE o.event_id=e.event_id AND COALESCE(json_extract(o.response_json,'$.cancelled'),0)=0 AND json_extract(o.response_json,'$.version')=e.version AND json_extract(o.response_json,'$.deleted')=e.deleted))+"+
 "(SELECT COUNT(*) FROM app_tournament_operations o LEFT JOIN app_tournament_events e ON e.event_id=o.event_id WHERE length(o.request_hash)<>64 OR json_extract(o.response_json,'$.eventId') IS NOT o.event_id OR json_extract(o.response_json,'$.operationId') IS NOT o.operation_id OR (COALESCE(json_extract(o.response_json,'$.cancelled'),0)=0 AND e.event_id IS NULL) OR (json_extract(o.response_json,'$.cancelled')=1 AND (o.before_json<>'null' OR o.after_json<>'null' OR json_type(o.response_json,'$.version') IS NOT 'integer' OR json_extract(o.response_json,'$.version')<1 OR COALESCE(json_type(o.response_json,'$.deleted'),'') NOT IN ('true','false')))) AS bad";
}
function tournamentEmptySql(){
 return "SELECT (SELECT COUNT(*) FROM app_smash_ticket_program WHERE singleton_key='smash' AND state='inactive') AS settings,(SELECT COUNT(*) FROM app_smash_ticket_journal)+(SELECT COUNT(*) FROM app_smash_eligibility_events)+(SELECT COUNT(*) FROM app_tournament_events)+(SELECT COUNT(*) FROM app_tournament_assignments)+(SELECT COUNT(*) FROM app_tournament_operations) AS n";
}
function notificationBindings(){return [{name:'APP_NATIVE_NOTIFICATION_ENABLED',type:'plain_text',text:'true'}];}
function notificationFromSurface(surface){
 const b=surface?.settings?.bindings;if(!Array.isArray(b))stop('NOTIFICATION_SURFACE_INVALID');
 const f=b.filter(x=>typeof x.name==='string'&&x.name.startsWith('APP_NATIVE_NOTIFICATION_'));
 if(!f.length)return false;
 const validating=notificationValidationFromSurface(surface),application=notificationApplicationFromSurface(surface),follow=notificationFollowFromSurface(surface);if(f.length!==1+(validating?2:0)+(application?1:0)+(follow?1:0)||!f.some(x=>x.name==='APP_NATIVE_NOTIFICATION_ENABLED'&&x.type==='plain_text'&&x.text==='true')||!masterFromSurface(surface))stop('NOTIFICATION_SURFACE_INVALID');
 return true;
}
function notificationValidationRunSql(){
 return "SELECT (SELECT COUNT(*) FROM app_notification_runs WHERE run_date<>'"+NOTIFICATION_VALIDATION_DAY+"' OR substr(started_at,1,10)<>'"+NOTIFICATION_VALIDATION_DAY+"' OR json_array_length(entries_json)>1 OR (state='done' AND EXISTS(SELECT 1 FROM json_each(entries_json) e WHERE json_extract(e.value,'$.status') IN ('queued','processing'))))+(SELECT COUNT(*) FROM app_notification_runs r,json_each(r.entries_json) e WHERE json_extract(e.value,'$.kind') IS NOT 'follow' OR COALESCE(json_extract(e.value,'$.status'),'') NOT IN ('queued','processing','accepted','failed','unknown','skipped') OR COALESCE(json_extract(e.value,'$.count'),-1) NOT IN (0,1) OR COALESCE(json_extract(e.value,'$.estimated'),-1) NOT IN (0,1) OR json_type(e.value,'$.names') IS NOT 'array' OR json_array_length(json_extract(e.value,'$.names'))>1 OR json_type(e.value,'$.dates') IS NOT 'array' OR json_array_length(json_extract(e.value,'$.dates'))>1 OR json_extract(e.value,'$.dates[0]') IS NOT NULL AND json_extract(e.value,'$.dates[0]')<>'12/1(火)13:00～16:00@【架空検証】LINE個別フォロー' OR json_extract(e.value,'$.status')='queued' AND (json_extract(e.value,'$.practiceIds[0]') IS NOT '"+NOTIFICATION_VALIDATION_PRACTICE+"' OR json_array_length(json_extract(e.value,'$.practiceIds'))<>1 OR json_extract(e.value,'$.memberId') IS NOT (SELECT json_extract(result_json,'$.response.memberId') FROM operation_audit WHERE operation_id='"+NOTIFICATION_VALIDATION_OP+"')) OR json_extract(e.value,'$.status')<>'queued' AND (json_type(e.value,'$.memberId') IS NOT NULL OR json_type(e.value,'$.practiceIds') IS NOT NULL)) AS bad";
}
const notificationFixtureRecord=(seed,memberId)=>{const response={practiceId:NOTIFICATION_VALIDATION_PRACTICE,date:NOTIFICATION_VALIDATION_DATE,memberId};return {schema:1,source:'development-stage-fixture',requestHash:crypto.createHmac('sha256',seed).update(JSON.stringify([NOTIFICATION_VALIDATION_TYPE,NOTIFICATION_VALIDATION_OP,response])).digest('hex'),response};};
function notificationFixtureInspect(read,seed){
 const q=read("SELECT operation_id,operation,actor_member_id,target_id,result_json FROM operation_audit WHERE operation_id='"+NOTIFICATION_VALIDATION_OP+"' OR operation='"+NOTIFICATION_VALIDATION_TYPE+"'");
 const p=read("SELECT practice_date,place,start_time,end_time,hours,enabled,version,confirm_operation_id FROM practices WHERE practice_id='"+NOTIFICATION_VALIDATION_PRACTICE+"'");
 if(!q.length&&!p.length)return 'absent';
 if(q.length!==1||q[0].operation_id!==NOTIFICATION_VALIDATION_OP||q[0].operation!==NOTIFICATION_VALIDATION_TYPE||q[0].actor_member_id!==null||q[0].target_id!==NOTIFICATION_VALIDATION_PRACTICE||p.length!==1)stop('NOTIFICATION_FIXTURE_PARTIAL');
 const rec=JSON.parse(q[0].result_json),id=rec?.response?.memberId;
 if(typeof id!=='string'||!/^[A-Za-z0-9_-]{3,100}$/.test(id)||JSON.stringify(rec)!==JSON.stringify(notificationFixtureRecord(seed,id)))stop('NOTIFICATION_FIXTURE_MARKER');
 const x=p[0];if(x.practice_date!==NOTIFICATION_VALIDATION_DATE||x.place!==NOTIFICATION_VALIDATION_PLACE||x.start_time!=='13:00'||x.end_time!=='16:00'||x.hours!==3||![0,1].includes(x.enabled))stop('NOTIFICATION_FIXTURE_CHANGED');
 return x.enabled===0?'pending':'published';
}
function notificationFixturePlan(seed,memberId,now){
 if(typeof memberId!=='string'||!/^[A-Za-z0-9_-]{3,100}$/.test(memberId))stop('NOTIFICATION_FIXTURE_SUBJECT');
 const q=(sql,...params)=>({sql,params}),guard=(condition,...params)=>q("SELECT CASE WHEN ("+condition+") THEN 1 ELSE json_extract('NOTIFICATION_FIXTURE_GUARD','$.ok') END AS authorized",...params);
 return [guard("EXISTS(SELECT 1 FROM zs_app_business_stage_guard WHERE marker='ZS_APP_NATIVE_BUSINESS_STAGE_20261124' AND auth_only=1) AND EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2) AND (SELECT COUNT(*) FROM members WHERE active=1)=1 AND EXISTS(SELECT 1 FROM members m JOIN app_developer_accounts d USING(member_id) WHERE m.member_id=? AND m.active=1 AND m.is_admin=1 AND d.elevated=1 AND d.phrase_hash IS NOT NULL) AND EXISTS(SELECT 1 FROM app_notification_settings WHERE singleton_key='notifications' AND group_enabled=0) AND NOT EXISTS(SELECT 1 FROM app_notification_preferences WHERE member_id=? AND follow_enabled=0) AND NOT EXISTS(SELECT 1 FROM app_notification_runs) AND NOT EXISTS(SELECT 1 FROM practices WHERE practice_id=? OR practice_date=?) AND NOT EXISTS(SELECT 1 FROM practice_delete_archive_chunks WHERE practice_id=?) AND NOT EXISTS(SELECT 1 FROM ledger_rows WHERE row_id=? OR practice_id=? OR kind<>'opening' AND status='confirmed' AND ledger_date>?) AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=? OR operation=? OR target_id=?)",memberId,memberId,NOTIFICATION_VALIDATION_PRACTICE,NOTIFICATION_VALIDATION_DATE,NOTIFICATION_VALIDATION_PRACTICE,'P-'+NOTIFICATION_VALIDATION_PRACTICE,NOTIFICATION_VALIDATION_PRACTICE,NOTIFICATION_VALIDATION_DATE,NOTIFICATION_VALIDATION_OP,NOTIFICATION_VALIDATION_TYPE,NOTIFICATION_VALIDATION_PRACTICE),
 q("INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,enabled,remark,version) VALUES(?,?,?,'13:00','16:00',3,0,'LINE個別フォロー検証用の架空日程',1)",NOTIFICATION_VALIDATION_PRACTICE,NOTIFICATION_VALIDATION_DATE,NOTIFICATION_VALIDATION_PLACE),guard('changes()=1'),
 q("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,NULL,?,?,?)",NOTIFICATION_VALIDATION_OP,NOTIFICATION_VALIDATION_TYPE,now.toISOString(),NOTIFICATION_VALIDATION_PRACTICE,JSON.stringify(notificationFixtureRecord(seed,memberId))),guard('changes()=1')];
}
async function provisionNotificationFixture(c,read,{fetcher=fetch,now=new Date()}={}){
 if(c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'||now>=new Date('2026-11-27T15:00:00Z')||notificationFixtureInspect(read,c.seed)!=='absent')stop('NOTIFICATION_FIXTURE_SCOPE');
 const people=read("SELECT m.member_id FROM members m JOIN app_developer_accounts d USING(member_id) WHERE m.active=1 AND m.is_admin=1 AND d.elevated=1 AND d.phrase_hash IS NOT NULL AND (SELECT COUNT(*) FROM members WHERE active=1)=1 AND NOT EXISTS(SELECT 1 FROM app_notification_preferences f WHERE f.member_id=m.member_id AND f.follow_enabled=0)");
 if(people.length!==1)stop('NOTIFICATION_FIXTURE_SUBJECT');
 const batch=notificationFixturePlan(c.seed,people[0].member_id,now);let ack=false;
 try{const res=await fetcher(root(c)+'/d1/database/'+c.id+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+c.d1Token,'content-type':'application/json'},body:JSON.stringify({batch}),signal:AbortSignal.timeout(30000)});const data=await res.json();ack=res.ok&&!res.redirected&&data?.success===true&&Array.isArray(data.result)&&data.result.length===batch.length&&data.result.every(v=>v.success===true);}catch{}
 const state=notificationFixtureInspect(read,c.seed);
 if(!ack||state!=='pending')stop('NOTIFICATION_FIXTURE_RESULT_UNKNOWN');
}
// Add exactly the third schedule, before installing the enabling bindings.
// An unknown or partial response is never followed by a Worker write or retry.
async function registerEntryMenuCron(c,fetcher=fetch){
 if(!c.entryRev4Sync||c.entryRev4CronAttempted||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'||typeof c.assertEntryRev4SyncMain!=='function')stop('ENTRY_REV4_CRON_SCOPE');
 const endpoint=prefix+'/schedules',prior=await cf(c,c.workerToken,endpoint,fetcher);
 if(!notificationCronPair(prior?.schedules?.map(x=>x.cron)))stop('ENTRY_REV4_CRON_SCOPE');
 await c.assertEntryRev4SyncMain();c.entryRev4CronAttempted=true;
 let res,body;try{res=await fetcher(root(c)+endpoint,{method:'PUT',redirect:'manual',headers:{authorization:'Bearer '+c.workerToken,'content-type':'application/json'},body:JSON.stringify([{cron:CRON},{cron:NOTIFICATION_VALIDATION_CRON},{cron:ENTRY_STAGE_MENU_CRON}]),signal:AbortSignal.timeout(20000)});body=await res.json();}catch{stop('ENTRY_REV4_CRON_RESULT_UNKNOWN');}
 if(!res.ok||res.redirected||body?.success!==true)stop('ENTRY_REV4_CRON_RESULT_UNKNOWN');
 const after=await cf(c,c.workerToken,endpoint,fetcher);
 if(!entryMenuCronTriple(after?.schedules?.map(x=>x.cron)))stop('ENTRY_REV4_CRON_WITNESS');
 c.entryRev4CronConfirmed=true;
 return true;
}
async function registerNotificationValidationCron(c,fetcher=fetch){
 const endpoint=prefix+'/schedules',prior=await cf(c,c.workerToken,endpoint,fetcher);
 if(prior?.schedules?.length!==1||prior.schedules[0].cron!==CRON)stop('NOTIFICATION_CRON_SCOPE');
 let res,body;try{res=await fetcher(root(c)+endpoint,{method:'PUT',redirect:'manual',headers:{authorization:'Bearer '+c.workerToken,'content-type':'application/json'},body:JSON.stringify([{cron:CRON},{cron:NOTIFICATION_VALIDATION_CRON}]),signal:AbortSignal.timeout(20000)});body=await res.json();}catch{stop('NOTIFICATION_CRON_RESULT_UNKNOWN');}
 if(!res.ok||res.redirected||body?.success!==true)stop('NOTIFICATION_CRON_RESULT_UNKNOWN');
 const after=await cf(c,c.workerToken,endpoint,fetcher);if(!notificationCronPair(after?.schedules?.map(x=>x.cron)))stop('NOTIFICATION_CRON_WITNESS');
}
// Independent follow histories contain only private follow entries. An interrupted
// claim is retained as unknown; no requirement to delete historical records.
const notificationGroupBindingCountSql="(SELECT COUNT(*) FROM operation_audit g WHERE g.operation='notification.setting' AND g.target_id='notifications' AND json_type(g.result_json,'$.groupBinding') IS NOT NULL)";
const notificationGroupBindingValidSql="(NOT EXISTS(SELECT 1 FROM operation_audit g WHERE g.operation='notification.setting' AND g.target_id='notifications' AND json_type(g.result_json,'$.groupBinding') IS NOT NULL AND (json_type(g.result_json,'$.groupBinding') IS NOT 'object' OR json_type(g.result_json,'$.groupBinding.groupId') IS NOT 'text' OR length(json_extract(g.result_json,'$.groupBinding.groupId'))<>33 OR substr(json_extract(g.result_json,'$.groupBinding.groupId'),1,1)<>'C' OR lower(substr(json_extract(g.result_json,'$.groupBinding.groupId'),2)) GLOB '*[^0-9a-f]*' OR json_extract(g.result_json,'$.response.kind') IS NOT 'group' OR json_type(g.result_json,'$.response.enabled') IS NOT 'true' OR json_extract(g.result_json,'$.response.version') IS NOT (SELECT COUNT(*) FROM operation_audit a WHERE a.operation='notification.setting' AND a.target_id='notifications' AND a.rowid<=g.rowid) OR NOT EXISTS(SELECT 1 FROM operation_audit c WHERE c.operation='notification.setting' AND c.target_id='notifications' AND c.rowid<g.rowid AND json_type(c.result_json,'$.groupConfig')='object' AND json_extract(c.result_json,'$.response.version')=json_extract(g.result_json,'$.groupBinding.configVersion') AND json_extract(c.result_json,'$.groupConfig.name')=json_extract(g.result_json,'$.groupBinding.name') AND NOT EXISTS(SELECT 1 FROM operation_audit z WHERE z.operation='notification.setting' AND z.target_id='notifications' AND z.rowid>c.rowid AND z.rowid<g.rowid AND json_type(z.result_json,'$.groupConfig') IS NOT NULL)) OR (SELECT COUNT(*) FROM operation_audit k WHERE k.operation='notification.setting' AND k.target_id='notifications' AND json_extract(k.result_json,'$.groupBinding.configVersion')=json_extract(g.result_json,'$.groupBinding.configVersion'))<>1)) AND NOT EXISTS(SELECT 1 FROM operation_audit c WHERE c.operation='notification.setting' AND c.target_id='notifications' AND json_type(c.result_json,'$.groupConfig') IS NOT NULL AND (json_type(c.result_json,'$.groupConfig') IS NOT 'object' OR json_type(c.result_json,'$.groupConfig.name') IS NOT 'text' OR length(json_extract(c.result_json,'$.groupConfig.name')) NOT BETWEEN 1 AND 100 OR trim(json_extract(c.result_json,'$.groupConfig.name'))<>json_extract(c.result_json,'$.groupConfig.name') OR json_extract(c.result_json,'$.response.kind') IS NOT 'group' OR json_type(c.result_json,'$.response.enabled') IS NOT 'false' OR json_type(c.result_json,'$.response.memberId') IS NOT 'null' OR json_extract(c.result_json,'$.response.version') IS NOT (SELECT COUNT(*) FROM operation_audit a WHERE a.operation='notification.setting' AND a.target_id='notifications' AND a.rowid<=c.rowid))))";
const notificationGroupCurrentSql="((SELECT COUNT(*) FROM operation_audit g WHERE g.operation='notification.setting' AND g.target_id='notifications' AND json_extract(g.result_json,'$.groupBinding.configVersion')=(SELECT MAX(json_extract(c.result_json,'$.response.version')) FROM operation_audit c WHERE c.operation='notification.setting' AND c.target_id='notifications' AND json_type(c.result_json,'$.groupConfig') IS NOT NULL))=1)";
const notificationGroupConfigCountSql="(SELECT COUNT(*) FROM operation_audit c WHERE c.operation='notification.setting' AND c.target_id='notifications' AND json_type(c.result_json,'$.groupConfig') IS NOT NULL)";
function notificationFollowRunSql(){
 return "SELECT (SELECT COUNT(*) FROM app_notification_runs WHERE date(run_date) IS NOT run_date OR strftime('%Y-%m-%d',started_at,'+9 hours') IS NOT run_date OR json_array_length(entries_json)>501 OR (state='done' AND EXISTS(SELECT 1 FROM json_each(entries_json) e WHERE json_extract(e.value,'$.status') IN ('queued','processing'))))+(SELECT COUNT(*) FROM app_notification_runs r,json_each(r.entries_json) e WHERE CASE WHEN json_extract(e.value,'$.kind')='group' THEN NOT "+notificationGroupBindingValidSql+" OR "+notificationGroupBindingCountSql+"=0 OR substr(r.run_date,9,2)<>'25' OR COALESCE(json_extract(e.value,'$.status'),'') NOT IN ('processing','accepted','failed','unknown','skipped') OR COALESCE(json_extract(e.value,'$.count'),-1)<0 OR COALESCE(json_extract(e.value,'$.estimated'),-1) NOT BETWEEN 0 AND json_extract(e.value,'$.count') OR json_type(e.value,'$.names') IS NOT 'array' OR json_array_length(json_extract(e.value,'$.names'))>1 OR EXISTS(SELECT 1 FROM json_each(json_extract(e.value,'$.names')) z WHERE NOT EXISTS(SELECT 1 FROM operation_audit g WHERE g.operation='notification.setting' AND g.target_id='notifications' AND json_extract(g.result_json,'$.groupBinding.name')=z.value AND g.timestamp_raw<=r.started_at)) OR json_type(e.value,'$.dates') IS NOT 'array' OR json_array_length(json_extract(e.value,'$.dates'))>120 OR json_type(e.value,'$.memberId') IS NOT NULL OR json_type(e.value,'$.practiceIds') IS NOT NULL ELSE json_extract(e.value,'$.kind') IS NOT 'follow' OR COALESCE(json_extract(e.value,'$.status'),'') NOT IN ('queued','processing','accepted','failed','unknown','skipped') OR COALESCE(json_extract(e.value,'$.count'),-1) NOT IN (0,1) OR COALESCE(json_extract(e.value,'$.estimated'),-1) NOT IN (0,1) OR json_type(e.value,'$.names') IS NOT 'array' OR json_array_length(json_extract(e.value,'$.names')) IS NOT json_extract(e.value,'$.count') OR json_type(e.value,'$.dates') IS NOT 'array' OR json_array_length(json_extract(e.value,'$.dates'))>120 OR json_extract(e.value,'$.status')='queued' AND (json_type(e.value,'$.memberId') IS NOT 'text' OR json_type(e.value,'$.practiceIds') IS NOT 'array' OR json_array_length(json_extract(e.value,'$.practiceIds')) NOT BETWEEN 1 AND 120) OR json_extract(e.value,'$.status')<>'queued' AND (json_type(e.value,'$.memberId') IS NOT NULL OR json_type(e.value,'$.practiceIds') IS NOT NULL) END) AS bad";
}
function notificationWitnessSql(validation=false,follow=false){
 return "SELECT (SELECT COUNT(*) FROM app_notification_settings WHERE singleton_key='notifications') AS settings,(SELECT COUNT(*) FROM app_notification_settings s WHERE "+(follow?"(s.group_enabled<>0 AND NOT "+notificationGroupCurrentSql+") OR NOT "+notificationGroupBindingValidSql+"":"s.group_enabled<>0 OR "+notificationGroupBindingCountSql+"<>0 OR "+notificationGroupConfigCountSql+"<>0")+" OR s.version<>(SELECT COUNT(*) FROM operation_audit a WHERE a.operation='notification.setting' AND a.target_id='notifications'))+(SELECT COUNT(*) FROM app_notification_preferences f WHERE NOT EXISTS(SELECT 1 FROM members m WHERE m.member_id=f.member_id) OR f.version<>(SELECT COUNT(*) FROM operation_audit a WHERE a.operation='notification.setting' AND a.target_id=f.member_id))+(SELECT COUNT(*) FROM operation_audit a WHERE a.operation='notification.setting' AND (a.actor_member_id IS NULL OR NOT (EXISTS(SELECT 1 FROM members m WHERE m.member_id=a.actor_member_id) OR EXISTS(SELECT 1 FROM withdrawal_history h WHERE h.member_id=a.actor_member_id AND h.state='completed')) OR length(COALESCE(json_extract(a.result_json,'$.requestHash'),''))<>64 OR json_extract(a.result_json,'$.response.operationId') IS NOT a.operation_id OR (json_extract(a.result_json,'$.response.kind') NOT IN ('follow','group','application','visitor','admin','adminApplication','adminVisitor') OR json_extract(a.result_json,'$.response.kind')='application' AND a.target_id IS NOT 'notifications:application' OR json_extract(a.result_json,'$.response.kind')='visitor' AND a.target_id IS NOT 'notifications:visitor' OR json_extract(a.result_json,'$.response.kind') IN ('admin','adminApplication','adminVisitor') AND (json_type(a.result_json,'$.response.memberId') IS NOT 'text' OR a.target_id IS NOT 'notifications:admin:'||CASE json_extract(a.result_json,'$.response.kind') WHEN 'adminApplication' THEN 'application:' WHEN 'adminVisitor' THEN 'visitor:' ELSE '' END||json_extract(a.result_json,'$.response.memberId') OR json_extract(a.result_json,'$.response.version') IS NOT (SELECT COUNT(*) FROM operation_audit b WHERE b.operation=a.operation AND b.target_id=a.target_id AND b.rowid<=a.rowid))) OR json_type(a.result_json,'$.response.enabled') NOT IN ('true','false'))) +(SELECT COUNT(*) FROM operation_audit a WHERE a.operation='notification.setting' AND a.target_id IN ('notifications:application','notifications:visitor') AND (json_extract(a.result_json,'$.response.version') IS NOT (SELECT COUNT(*) FROM operation_audit b WHERE b.operation=a.operation AND b.target_id=a.target_id AND b.rowid<=a.rowid) OR json_type(a.result_json,'$.response.memberId') IS NOT 'null'))+(SELECT COUNT(*) FROM app_notification_runs"+(follow?" WHERE 0":validation?" WHERE run_date<>'"+NOTIFICATION_VALIDATION_DAY+"'":"")+")+(SELECT COUNT(*) FROM operation_audit a LEFT JOIN operation_audit s ON s.operation_id=a.target_id WHERE a.operation='notification.business.claim' AND (a.operation_id IS NOT 'NCLAIM-'||a.target_id OR a.actor_member_id IS NOT NULL OR s.operation IS NOT CASE json_extract(a.result_json,'$.entry.kind') WHEN 'application' THEN 'member.apply' WHEN 'visitor' THEN 'visitor.request' WHEN 'decision' THEN 'visitor.decide' ELSE 'invalid' END OR json_extract(a.result_json,'$.entry.status') NOT IN ('processing','skipped') OR json_type(a.result_json,'$.entry.names') IS NOT 'array' OR json_extract(a.result_json,'$.entry.count') IS NOT json_array_length(json_extract(a.result_json,'$.entry.names'))))+(SELECT COUNT(*) FROM operation_audit a LEFT JOIN operation_audit c ON c.operation_id='NCLAIM-'||a.target_id AND c.operation='notification.business.claim' WHERE a.operation='notification.business.result' AND (a.operation_id IS NOT 'NRESULT-'||a.target_id OR a.actor_member_id IS NOT NULL OR c.operation_id IS NULL OR json_extract(c.result_json,'$.entry.status') IS NOT 'processing' OR json_extract(a.result_json,'$.entry.kind') IS NOT json_extract(c.result_json,'$.entry.kind') OR json_extract(a.result_json,'$.entry.names') IS NOT json_extract(c.result_json,'$.entry.names') OR json_extract(a.result_json,'$.entry.status') NOT IN ('accepted','failed','unknown'))) AS bad";
}
function masterBindings(){return [{name:'APP_NATIVE_DEVELOPER_MASTER_ENABLED',type:'plain_text',text:'true'}];}
function masterFromSurface(surface){const b=surface?.settings?.bindings;if(!Array.isArray(b))stop('MASTER_SURFACE_INVALID');const f=b.filter(x=>x.name==='APP_NATIVE_DEVELOPER_MASTER_ENABLED');if(!f.length)return false;if(f.length!==1||f[0].type!=='plain_text'||f[0].text!=='true'||!pinFromSurface(surface))stop('MASTER_SURFACE_INVALID');return true;}
async function inspectDeveloperMaster(c,fetcher=fetch){try{const r=await fetcher(c.origin+'/d1-app/v1/health',{method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)});const b=await r.json();if(r.status!==200||r.redirected||b.developerMasterEnabled!==true||b.developerPinEnabled!==true)return false;for(const [path,expected] of [['passphrase-status',401],['passphrase-change',401],['pin-change',404]]){const v=await fetcher(c.origin+'/d1-app/v1/developer/'+path,{method:'POST',redirect:'manual',headers:{'content-type':'application/json','x-zs-request':'1',origin:c.origin,'sec-fetch-site':'same-origin'},body:'{}',signal:AbortSignal.timeout(10000)});if(v.status!==expected||v.redirected)return false;}return true;}catch{return false;}}
function pinBindings(){return [{name:'APP_NATIVE_DEVELOPER_PIN_ENABLED',type:'plain_text',text:'true'}];}
function pinFromSurface(surface){const b=surface?.settings?.bindings;if(!Array.isArray(b))stop('PIN_SURFACE_INVALID');const f=b.filter(x=>x.name==='APP_NATIVE_DEVELOPER_PIN_ENABLED');if(!f.length)return false;if(f.length!==1||f[0].type!=='plain_text'||f[0].text!=='true'||!developerFromSurface(surface))stop('PIN_SURFACE_INVALID');return true;}
async function inspectDeveloperPin(c,fetcher=fetch){try{const res=await fetcher(c.origin+'/d1-app/v1/health',{method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)});const b=await res.json();if(res.status!==200||res.redirected||b.developerPinEnabled!==true)return false;const refused=await fetcher(c.origin+'/d1-app/v1/developer/pin-change',{method:'POST',redirect:'manual',headers:{'content-type':'application/json','x-zs-request':'1',origin:c.origin,'sec-fetch-site':'same-origin'},body:'{}',signal:AbortSignal.timeout(10000)});return refused.status===401&&!refused.redirected;}catch{return false;}}
function developerBindings(){return [{name:'APP_NATIVE_DEVELOPER_ENABLED',type:'plain_text',text:'true'}];}
function developerFromSurface(surface){
 const b=surface?.settings?.bindings;if(!Array.isArray(b))stop('DEVELOPER_SURFACE_INVALID');
 const f=b.filter(x=>x.name==='APP_NATIVE_DEVELOPER_ENABLED');
 if(!f.length)return false;
 if(f.length!==1||f[0].type!=='plain_text'||f[0].text!=='true'||!longFromSurface(surface))stop('DEVELOPER_SURFACE_INVALID');
 return true;
}
async function inspectDeveloper(c,fetcher=fetch){
 try{
  const res=await fetcher(c.origin+'/d1-app/v1/health',{method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)});
  const b=await res.json();if(res.status!==200||res.redirected||b.developerEnabled!==true||b.longSessionEnabled!==true)return false;
  const refused=await fetcher(c.origin+'/d1-app/v1/developer/enroll',{method:'POST',redirect:'manual',headers:{'content-type':'application/json','x-zs-request':'1',origin:c.origin,'sec-fetch-site':'same-origin'},body:'{}',signal:AbortSignal.timeout(10000)});
  return refused.status===401&&!refused.redirected;
 }catch{return false;}
}
function longBindings(){return [{name:'APP_NATIVE_LONG_SESSION_ENABLED',type:'plain_text',text:'true'}];}
function longFromSurface(surface){
 const b=surface?.settings?.bindings;if(!Array.isArray(b))stop('LONG_SURFACE_INVALID');
 const f=b.filter(x=>x.name==='APP_NATIVE_LONG_SESSION_ENABLED');
 if(!f.length)return false;
 if(f.length!==1||f[0].type!=='plain_text'||f[0].text!=='true'||!receiptFromSurface(surface))stop('LONG_SURFACE_INVALID');
 return true;
}
function tallFromSurface(c,{settings},full){
 const entries=settings?.bindings?.filter(x=>x.name==='APP_NATIVE_PARTICIPANT_TALL_LIFF_ID')||[];
 if(!entries.length)return null;
 if(entries.length!==1||entries[0].type!=='plain_text'||c.channel!=='2012771887'||full!=='2012771887-50YzlwL5'||!idOk(c,entries[0].text)||entries[0].text===full)stop('TALL_BINDINGS_MISMATCH');
 return entries[0].text;
}
function assertBindings(c,{settings,secrets,cron},approval=null,liffId=null,complete=false,memberState=false,guestState=false,receiptUrl=null,longState=false,developerState=false,pinState=false,masterState=false){
 if(receiptUrl&&!guestState)stop('RECEIPT_BINDINGS_SCOPE');
 if(guestState&&!memberState)stop('GUEST_BINDINGS_SCOPE');
 const expected=metadata(c).bindings.concat(approval?setupBindings(approval):[],liffId?liffBindings(c,liffId):[],complete?scheduleBindings():[],memberState?memberBindings():[],guestState?guestBindings():[],receiptUrl?receiptBindings(c,receiptUrl):[]),b=settings?.bindings;
 if(longState){if(!receiptUrl||!liffId)stop('LONG_BINDINGS_SCOPE');expected.push(...longBindings());}
 if(developerState){if(!longState||!messaging.fromSurface(c,{settings}))stop('DEVELOPER_BINDINGS_SCOPE');expected.push(...developerBindings());}
 if(pinState){if(!developerState)stop('PIN_BINDINGS_SCOPE');expected.push(...pinBindings());}
 if(masterState){if(!pinState)stop('MASTER_BINDINGS_SCOPE');expected.push(...masterBindings());} // Exact binding list below; surface state is checked separately with Cron present.
 const bot=messaging.fromSurface(c,{settings});if(bot){if(!receiptUrl)stop('MESSAGING_BINDINGS_SCOPE');expected.push(...messaging.bindings(c,bot));}
 if(notificationFromSurface({settings,cron})){if(!masterState||!bot||!complete||!memberState||!receiptUrl||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629')stop('NOTIFICATION_BINDINGS_SCOPE');expected.push(...notificationBindings(),...(notificationValidationFromSurface({settings,cron})?notificationValidationBindings():[]),...(notificationApplicationFromSurface({settings,cron})?notificationApplicationBindings():[]),...(notificationFollowFromSurface({settings,cron})?notificationFollowBindings():[]));}
 if(tournamentFromSurface({settings,cron})){if(!masterState||!bot||!complete||!memberState||!receiptUrl||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629')stop('TOURNAMENT_BINDINGS_SCOPE');expected.push(...tournamentBindings());}
 if(smashReadFromSurface({settings,cron})){if(!masterState||!bot||!complete||!memberState||!receiptUrl||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629')stop('SMASH_READ_BINDINGS_SCOPE');expected.push(...smashReadBindings());}
 if(smashStoreFromSurface({settings,cron}))expected.push(...smashStoreBindings());
 if(smashExtraFromSurface({settings,cron}))expected.push(...smashExtraBindings());
 if(smashMutationFromSurface({settings,cron}))expected.push(...smashMutationBindings());
 if(smashManagedFromSurface({settings,cron}))expected.push(...smashManagedBindings());
 if(smashMemberPublicFromSurface({settings,cron}))expected.push(...smashMemberPublicBindings());
 if(smashSamplesFromSurface({settings,cron}))expected.push(...smashSamplesBindings());
 if(smashNrRefreshFromSurface({settings,cron}))expected.push(...smashNrRefreshBindings());
 if(entryDeployment.entryStageCoreFromSurface({settings})){if(!smashSamplesFromSurface({settings,cron})||!masterState||!bot||!complete||!memberState||!receiptUrl||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629')stop('ENTRY_BINDINGS_SCOPE');expected.push(...entryDeployment.entryCoreBindings());if(entryDeployment.entryStageMenuFromSurface({settings}))expected.push(...entryDeployment.entryStageMenuBindings());}
 const benefitState=entryDeployment.entryStageBenefitsStateFromSurface({settings});if(benefitState){if(!entryDeployment.entryStageMenuFromSurface({settings})||!entryMenuCronTriple(cron)||!notificationFollowFromSurface({settings})||!smashSamplesFromSurface({settings,cron})||!bot||!complete||!memberState||!masterState||!receiptUrl||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629')stop('ENTRY_BENEFITS_BINDINGS_SCOPE');expected.push(...entryDeployment.entryStageBenefitsBindings(benefitState.from,benefitState.send,benefitState.rewards));}
 if(memberFriendshipDeploy.fromSurface(c,{settings},bot)){if(!entryDeployment.entryStageCoreFromSurface({settings})||!memberState||!guestState||!liffId||!masterState)stop('MEMBER_FRIENDSHIP_BINDINGS_SCOPE');expected.push(...memberFriendshipDeploy.bindings(c,bot));}
 const tall=tallFromSurface(c,{settings},liffId);if(tall){if(!masterState||!bot||!complete||!memberState||!receiptUrl)stop('TALL_BINDINGS_SCOPE');expected.push({name:'APP_NATIVE_PARTICIPANT_TALL_LIFF_ID',type:'plain_text',text:tall});}
 const receiptManagement=Array.isArray(b)?b.filter(x=>x.name==='APP_NATIVE_RECEIPT_MANAGEMENT_ENABLED'):[];
 if(receiptManagement.length){if(receiptManagement.length!==1||receiptManagement[0].type!=='plain_text'||receiptManagement[0].text!=='true'||!receiptUrl||!masterState||!complete||!memberState||!guestState)stop('RECEIPT_MANAGEMENT_BINDINGS_SCOPE');expected.push({name:'APP_NATIVE_RECEIPT_MANAGEMENT_ENABLED',type:'plain_text',text:'true'});}
 if(receiptRecoveryFromSurface({settings})){if(!receiptUrl||!masterState||!complete||!memberState||!guestState||c.channel!=='2012771887')stop('RECEIPT_RECOVERY_BINDINGS_SCOPE');expected.push({name:'APP_NATIVE_RECEIPT_RECOVERY_V2',type:'plain_text',text:'true'});}
 if(receiptCloseFromSurface({settings})){if(!receiptUrl||!masterState||!complete||!memberState||!guestState||c.channel!=='2012771887')stop('RECEIPT_CLOSE_BINDINGS_SCOPE');expected.push({name:'APP_NATIVE_RECEIPT_LEGACY_CLOSE_ENABLED',type:'plain_text',text:'true'});}
 if(financeDeployment.financeRecoveryFromSurface({settings})){if(!receiptUrl||!masterState||!complete||!memberState||!guestState||c.channel!=='2012771887')stop('FINANCE_RECOVERY_BINDINGS_SCOPE');expected.push({name:financeDeployment.flag,type:'plain_text',text:'true'});}
 if(optionalDeployment.optionalFromSurface({settings})){if(!receiptUrl||!masterState||!complete||!memberState||!guestState||c.channel!=='2012771887'||!financeDeployment.financeRecoveryFromSurface({settings}))stop('OPTIONAL_RECEIPT_BINDINGS_SCOPE');expected.push({name:optionalDeployment.flag,type:'plain_text',text:'true'});}
 if(lastAccessDeploy.fromSurface({settings})){lastAccessDeploy.assertTarget(c);if(!masterState||!complete||!memberState||!guestState||!bot||!liffId)stop('LAST_ACCESS_BINDINGS_SCOPE');expected.push(lastAccessDeploy.binding);}
 // This optional secret may only exist on the exact validation deployment.
 // The Worker enforces one subject, the short lifetime and read-only lookup.
 const miniAppTester=Array.isArray(b)?b.filter(x=>x.name==='ZS_APP_MINIAPP_PROOF_TESTER_SHA256'):[];
 if(miniAppTester.length){
  if(miniAppTester.length!==1||miniAppTester[0].type!=='secret_text'||!memberState||
     c.origin!=='https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev')stop('MINIAPP_TESTER_SCOPE');
  expected.push({name:'ZS_APP_MINIAPP_PROOF_TESTER_SHA256',type:'secret_text'});
 }
 const compute=require('./stage-entry-transfer-do-deployment.cjs');if(compute.bindingState({settings})){if(c.origin!==compute.ORIGIN||!entryDeployment.entryStageCoreFromSurface({settings}))stop('ENTRY_TRANSFER_DO_BINDINGS_SCOPE');expected.push(compute.binding);}
 if(!Array.isArray(b)||b.length!==expected.length)stop('BINDINGS_MISMATCH');
 for(const e of expected){
  const match=b.filter(x=>x.name===e.name&&x.type===e.type);
  if(match.length!==1||(e.type==='d1'&&match[0].id!==e.id&&match[0].database_id!==e.id)||
     (e.type==='plain_text'&&match[0].text!==e.text))stop('BINDINGS_MISMATCH');
 }
 const names=expected.filter(x=>x.type==='secret_text').map(x=>x.name).sort();
 if(!Array.isArray(secrets)||JSON.stringify(secrets.map(x=>x.name).sort())!==JSON.stringify(names))stop('SECRETS_MISMATCH');
}
function updateMetadata(){return {main_module:'worker.mjs',compatibility_date:'2026-11-24',observability:{enabled:false},keep_bindings:['d1','plain_text','secret_text','durable_object_namespace']};}
// Cloudflare Workers: since 2026-09-04 the limit is 64 MiB uncompressed, on both plans.
// https://developers.cloudflare.com/changelog/post/2026-09-04-increased-worker-size-limit/
function workerBundleSize(bundle){
 if(typeof bundle!=='string'||!bundle.trim())stop('BUNDLE_EMPTY');
 const bytes=Buffer.byteLength(bundle,'utf8');
 if(bytes>64*1024*1024)stop('WORKER_UNCOMPRESSED_SIZE_LIMIT');
 return {bytes,gzipBytes:require('node:zlib').gzipSync(bundle).length};
}
async function upload(c,bundle,fetcher=fetch,{preserve=false,approval=null,liffId=null,complete=false,enableMembers=false,enableGuest=false,receiptUrl=null,pdfAssets=null,messagingBot=null,enableLong=false,enableDeveloper=false,enablePin=false,enableMaster=false,tallLiffId=null,enableNotifications=false,enableTournament=false,enableSmashRead=false,enableSmashStore=false,enableSmashExtra=false,enableSmashMutation=false,enableNotificationValidation=false,enableSmashManaged=false,enableSmashMemberPublic=false,enableSmashSamples=false,enableApplicationNotice=false,enableNotificationFollow=false,enableNrRefresh=false,enableEntryCore=false,enableReceiptManagement=false,enableReceiptRecovery=false,enableReceiptClose=false,enableFinanceRecovery=false,enableOptionalReceipt=false,enableFriendshipBot=null,enableLastAccess=false,enableEntryMenuSync=false,enableEntryBenefits=null}={}){
 if(c.postUploadRecovery)stop('POST_UPLOAD_WRITE_FORBIDDEN');
 if(enableEntryBenefits){
  if(c.entryBenefitsPlan!==enableEntryBenefits||c.entryBenefitsUploadAttempted||!preserve||!pdfAssets||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'||Object.entries(arguments[3]||{}).some(([k,v])=>v&&!['preserve','pdfAssets','enableEntryBenefits'].includes(k))||typeof c.assertEntryBenefitsMain!=='function'||typeof c.assertEntryBenefitsWindow!=='function')stop('ENTRY_BENEFITS_UPLOAD_SCOPE');
  await c.assertEntryBenefitsMain();c.assertEntryBenefitsWindow();
  c.entryBenefitsUploadAttempted=true;
 }
 if(enableEntryMenuSync){
  if(!c.entryRev4Sync||!c.entryRev4CronConfirmed||c.entryRev4UploadAttempted||!preserve||!pdfAssets||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'||Object.entries(arguments[3]||{}).some(([k,v])=>v&&!['preserve','pdfAssets','enableEntryMenuSync'].includes(k))||typeof c.assertEntryRev4SyncMain!=='function')stop('ENTRY_REV4_SYNC_UPLOAD_SCOPE');
  await c.assertEntryRev4SyncMain();c.entryRev4UploadAttempted=true;
 }
 if(enableLastAccess){lastAccessDeploy.assertTarget(c);if(!preserve||!pdfAssets||Object.entries(arguments[3]||{}).some(([k,v])=>v&&!['preserve','pdfAssets','enableLastAccess'].includes(k)))stop('LAST_ACCESS_UPLOAD_SCOPE');}
 if(enableFriendshipBot){if(!preserve||!pdfAssets||Object.entries(arguments[3]||{}).some(([k,v])=>v&&!['preserve','pdfAssets','enableFriendshipBot'].includes(k)))stop('MEMBER_FRIENDSHIP_UPLOAD_SCOPE');memberFriendshipDeploy.bindings(c,enableFriendshipBot);}
 if(c.repairDeploy){
  if(c.repairUploadAttempted||!preserve||!pdfAssets||Object.entries(arguments[3]||{}).some(([k,v])=>v&&!['preserve','pdfAssets'].includes(k)))stop('REPAIR_DEPLOY_UPLOAD_SCOPE');
  c.entryOrdinaryHeadroomBudget.assertOpen();
  await c.assertRepairMain();
  c.repairUploadAttempted=true;
 }
 if(enableFinanceRecovery&&(!preserve||!pdfAssets||approval||liffId||complete||enableMembers||enableGuest||receiptUrl||messagingBot||enableLong||enableDeveloper||enablePin||enableMaster||tallLiffId||enableNotifications||enableTournament||enableSmashRead||enableSmashStore||enableSmashExtra||enableSmashMutation||enableNotificationValidation||enableSmashManaged||enableSmashMemberPublic||enableSmashSamples||enableApplicationNotice||enableNotificationFollow||enableNrRefresh||enableEntryCore||enableReceiptManagement||enableReceiptRecovery||enableReceiptClose||enableOptionalReceipt||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'))stop('FINANCE_RECOVERY_UPLOAD_SCOPE');
 if(enableOptionalReceipt&&(!preserve||!pdfAssets||Object.entries(arguments[3]||{}).some(([k,v])=>v&&!['preserve','pdfAssets','enableOptionalReceipt'].includes(k))||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'))stop('OPTIONAL_RECEIPT_UPLOAD_SCOPE');
 if(enableReceiptClose&&(!preserve||!pdfAssets||approval||liffId||complete||enableMembers||enableGuest||receiptUrl||messagingBot||enableLong||enableDeveloper||enablePin||enableMaster||tallLiffId||enableNotifications||enableTournament||enableSmashRead||enableSmashStore||enableSmashExtra||enableSmashMutation||enableNotificationValidation||enableSmashManaged||enableSmashMemberPublic||enableSmashSamples||enableApplicationNotice||enableNotificationFollow||enableNrRefresh||enableEntryCore||enableReceiptManagement||enableReceiptRecovery||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'))stop('RECEIPT_CLOSE_UPLOAD_SCOPE');
 if(enableReceiptRecovery&&(!preserve||!pdfAssets||approval||liffId||complete||enableMembers||enableGuest||receiptUrl||messagingBot||enableLong||enableDeveloper||enablePin||enableMaster||tallLiffId||enableNotifications||enableTournament||enableSmashRead||enableSmashStore||enableSmashExtra||enableSmashMutation||enableNotificationValidation||enableSmashManaged||enableSmashMemberPublic||enableSmashSamples||enableApplicationNotice||enableNotificationFollow||enableNrRefresh||enableEntryCore||enableReceiptManagement||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'))stop('RECEIPT_RECOVERY_UPLOAD_SCOPE');
 if(enableReceiptManagement&&(!preserve||!pdfAssets||approval||liffId||complete||enableMembers||enableGuest||receiptUrl||messagingBot||enableLong||enableDeveloper||enablePin||enableMaster||tallLiffId||enableNotifications||enableTournament||enableSmashRead||enableSmashStore||enableSmashExtra||enableSmashMutation||enableNotificationValidation||enableSmashManaged||enableSmashMemberPublic||enableSmashSamples||enableApplicationNotice||enableNotificationFollow||enableNrRefresh||enableEntryCore||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'))stop('RECEIPT_MANAGEMENT_UPLOAD_SCOPE');
 if(enableEntryCore&&(!preserve||!pdfAssets||approval||liffId||complete||enableMembers||enableGuest||receiptUrl||messagingBot||enableLong||enableDeveloper||enablePin||enableMaster||tallLiffId||enableNotifications||enableTournament||enableSmashRead||enableSmashStore||enableSmashExtra||enableSmashMutation||enableNotificationValidation||enableSmashManaged||enableSmashMemberPublic||enableSmashSamples||enableApplicationNotice||enableNotificationFollow||enableNrRefresh||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'))stop('ENTRY_UPLOAD_SCOPE');
 if(enableNrRefresh&&(!preserve||!pdfAssets||approval||liffId||complete||enableMembers||enableGuest||receiptUrl||messagingBot||enableLong||enableDeveloper||enablePin||enableMaster||tallLiffId||enableNotifications||enableTournament||enableSmashRead||enableSmashStore||enableSmashExtra||enableSmashMutation||enableNotificationValidation||enableSmashManaged||enableSmashMemberPublic||enableSmashSamples||enableApplicationNotice||enableNotificationFollow||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'))stop('SMASH_NR_REFRESH_UPLOAD_SCOPE');
 if(enableNotificationFollow&&(!preserve||!pdfAssets||approval||liffId||complete||enableMembers||enableGuest||receiptUrl||messagingBot||enableLong||enableDeveloper||enablePin||enableMaster||tallLiffId||enableNotifications||enableTournament||enableSmashRead||enableSmashStore||enableSmashExtra||enableSmashMutation||enableNotificationValidation||enableSmashManaged||enableSmashMemberPublic||enableSmashSamples||enableApplicationNotice||enableNrRefresh||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'))stop('NOTIFICATION_FOLLOW_UPLOAD_SCOPE');
 if(enableApplicationNotice&&(!preserve||!pdfAssets||approval||liffId||complete||enableMembers||enableGuest||receiptUrl||messagingBot||enableLong||enableDeveloper||enablePin||enableMaster||tallLiffId||enableNotifications||enableTournament||enableSmashRead||enableSmashStore||enableSmashExtra||enableSmashMutation||enableNotificationValidation||enableSmashManaged||enableSmashMemberPublic||enableSmashSamples||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'))stop('APPLICATION_NOTICE_UPLOAD_SCOPE');
 if(enableSmashSamples&&(!preserve||!pdfAssets||approval||liffId||complete||enableMembers||enableGuest||receiptUrl||messagingBot||enableLong||enableDeveloper||enablePin||enableMaster||tallLiffId||enableNotifications||enableTournament||enableSmashRead||enableSmashStore||enableSmashExtra||enableSmashMutation||enableNotificationValidation||enableSmashManaged||enableSmashMemberPublic||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'))stop('SMASH_SAMPLES_UPLOAD_SCOPE');
 if(enableSmashMemberPublic&&(!preserve||!pdfAssets||approval||liffId||complete||enableMembers||enableGuest||receiptUrl||messagingBot||enableLong||enableDeveloper||enablePin||enableMaster||tallLiffId||enableNotifications||enableTournament||enableSmashRead||enableSmashStore||enableSmashExtra||enableSmashMutation||enableNotificationValidation||enableSmashManaged||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'))stop('SMASH_MEMBER_PUBLIC_UPLOAD_SCOPE');
 if(enableSmashManaged&&(!preserve||!pdfAssets||approval||liffId||complete||enableMembers||enableGuest||receiptUrl||messagingBot||enableLong||enableDeveloper||enablePin||enableMaster||tallLiffId||enableNotifications||enableTournament||enableSmashRead||enableSmashStore||enableSmashExtra||enableSmashMutation||enableNotificationValidation||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'))stop('SMASH_MANAGED_UPLOAD_SCOPE');
 if(enableNotificationValidation&&(!preserve||!pdfAssets||approval||liffId||complete||enableMembers||enableGuest||receiptUrl||messagingBot||enableLong||enableDeveloper||enablePin||enableMaster||tallLiffId||enableNotifications||enableTournament||enableSmashRead||enableSmashStore||enableSmashExtra||enableSmashMutation||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'))stop('NOTIFICATION_VALIDATION_UPLOAD_SCOPE');
 if(enableSmashMutation&&(SMASH_MUTATION_APPROVAL!==SMASH_VALIDATION_MARKER||!preserve||!pdfAssets||approval||liffId||complete||enableMembers||enableGuest||receiptUrl||messagingBot||enableLong||enableDeveloper||enablePin||enableMaster||tallLiffId||enableNotifications||enableTournament||enableSmashRead||enableSmashStore||enableSmashExtra||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'))stop('SMASH_MUTATION_UPLOAD_SCOPE');
 if(enableSmashExtra&&(!preserve||!pdfAssets||approval||liffId||complete||enableMembers||enableGuest||receiptUrl||messagingBot||enableLong||enableDeveloper||enablePin||enableMaster||tallLiffId||enableNotifications||enableTournament||enableSmashRead||enableSmashStore||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'))stop('SMASH_EXTRA_UPLOAD_SCOPE');
 if(enableSmashStore&&(!preserve||!pdfAssets||approval||liffId||complete||enableMembers||enableGuest||receiptUrl||messagingBot||enableLong||enableDeveloper||enablePin||enableMaster||tallLiffId||enableNotifications||enableTournament||enableSmashRead||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'))stop('SMASH_STORE_UPLOAD_SCOPE');
 if(enableSmashRead&&(!preserve||!pdfAssets||approval||liffId||complete||enableMembers||enableGuest||receiptUrl||messagingBot||enableLong||enableDeveloper||enablePin||enableMaster||tallLiffId||enableNotifications||enableTournament||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'))stop('SMASH_READ_UPLOAD_SCOPE');
 if(enableTournament&&(!preserve||!pdfAssets||approval||liffId||complete||enableMembers||enableGuest||receiptUrl||messagingBot||enableLong||enableDeveloper||enablePin||enableMaster||tallLiffId||enableNotifications||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'))stop('TOURNAMENT_UPLOAD_SCOPE');
 if(enableNotifications&&(!preserve||!pdfAssets||approval||liffId||complete||enableMembers||enableGuest||receiptUrl||messagingBot||enableLong||enableDeveloper||enablePin||enableMaster||tallLiffId||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'))stop('NOTIFICATION_UPLOAD_SCOPE');
 if(tallLiffId&&(!preserve||!pdfAssets||approval||liffId||complete||enableMembers||enableGuest||receiptUrl||messagingBot||enableLong||enableDeveloper||enablePin||enableMaster||c.channel!=='2012771887'||!idOk(c,tallLiffId)||tallLiffId==='2012771887-50YzlwL5'))stop('TALL_UPLOAD_SCOPE');
 if(enableMaster&&(!preserve||!pdfAssets||approval||liffId||complete||enableMembers||enableGuest||receiptUrl||messagingBot||enableLong||enableDeveloper||enablePin))stop('MASTER_UPLOAD_SCOPE');
 if(enablePin&&(!preserve||!pdfAssets||approval||liffId||complete||enableMembers||enableGuest||receiptUrl||messagingBot||enableLong||enableDeveloper))stop('PIN_UPLOAD_SCOPE');
 if(enableDeveloper&&(!preserve||!pdfAssets||approval||liffId||complete||enableMembers||enableGuest||receiptUrl||messagingBot||enableLong))stop('DEVELOPER_UPLOAD_SCOPE');
 if(enableLong&&(!preserve||!pdfAssets||approval||liffId||complete||enableMembers||enableGuest||receiptUrl||messagingBot))stop('LONG_UPLOAD_SCOPE');
 if(messagingBot&&(!preserve||!pdfAssets||approval||liffId||complete||enableMembers||enableGuest||receiptUrl))stop('MESSAGING_UPLOAD_SCOPE');
 if(pdfAssets&&(!preserve||approval||liffId||complete||enableMembers||enableGuest||!pdfAssets.jwt||!pdfAssets.config))stop('PDF_UPLOAD_SCOPE');
 if(receiptUrl&&(!preserve||approval||liffId||complete||enableMembers||enableGuest))stop('RECEIPT_UPLOAD_SCOPE');
 const size=workerBundleSize(bundle),bundleDigest=workerBundleDigest(bundle);
 console.log('ZS_APP_STAGE_WORKER_BUNDLE_SIZE: '+JSON.stringify({...size,limitBytes:64*1024*1024}));
 console.log('ZS_APP_STAGE_WORKER_UPLOAD_DIGEST_REQUEST: '+bundleDigest);
 const form=new FormData();
 if(liffId&&(!preserve||approval||complete||enableMembers||enableGuest))stop('LIFF_UPLOAD_SCOPE');
 if(complete&&(!preserve||approval||liffId||enableMembers||enableGuest))stop('SCHEDULE_UPLOAD_SCOPE');
 if(enableMembers&&(!preserve||approval||liffId||complete||enableGuest))stop('MEMBER_UPLOAD_SCOPE');
 if(enableGuest&&(!preserve||approval||liffId||complete||enableMembers))stop('GUEST_UPLOAD_SCOPE');
 let meta=receiptUrl?{...updateMetadata(),bindings:receiptBindings(c,receiptUrl)}:enableGuest?{...updateMetadata(),bindings:guestBindings()}:enableMembers?{...updateMetadata(),bindings:memberBindings()}:complete?{...updateMetadata(),bindings:scheduleBindings()}:liffId?{...updateMetadata(),bindings:liffBindings(c,liffId)}:approval?{...updateMetadata(),bindings:setupBindings(approval)}:preserve?updateMetadata():metadata(c);
 if(pdfAssets)meta.assets=pdfAssets;
 if(messagingBot)meta.bindings=messaging.bindings(c,messagingBot);
 if(enableLong)meta.bindings=longBindings();
 if(enableDeveloper)meta.bindings=developerBindings();
 if(enablePin)meta.bindings=pinBindings();
 if(enableMaster)meta.bindings=masterBindings();
 if(enableNotifications)meta.bindings=notificationBindings();
 if(enableTournament)meta.bindings=tournamentBindings();
 if(enableSmashRead)meta.bindings=smashReadBindings();
 if(enableSmashStore)meta.bindings=smashStoreBindings();
 if(enableSmashExtra)meta.bindings=smashExtraBindings();
 if(enableSmashMutation)meta.bindings=smashMutationBindings();
 if(enableSmashManaged)meta.bindings=smashManagedBindings();
 if(enableSmashMemberPublic)meta.bindings=smashMemberPublicBindings();
 if(enableSmashSamples)meta.bindings=smashSamplesBindings();
 if(enableNotificationValidation)meta.bindings=notificationValidationBindings();
 if(enableApplicationNotice)meta.bindings=notificationApplicationBindings();
 if(enableNotificationFollow)meta.bindings=notificationFollowBindings();
 if(enableNrRefresh)meta.bindings=smashNrRefreshBindings();
 if(enableEntryCore)meta.bindings=entryDeployment.entryCoreBindings();
 if(enableEntryMenuSync)meta.bindings=entryDeployment.entryStageMenuBindings();
 if(enableEntryBenefits)meta.bindings=enableEntryBenefits.bindings;
 if(enableFriendshipBot)meta.bindings=memberFriendshipDeploy.bindings(c,enableFriendshipBot);
 if(enableLastAccess)meta.bindings=[lastAccessDeploy.binding];
 if(enableReceiptManagement)meta.bindings=[{name:'APP_NATIVE_RECEIPT_MANAGEMENT_ENABLED',type:'plain_text',text:'true'}];
 if(enableReceiptRecovery)meta.bindings=[{name:'APP_NATIVE_RECEIPT_RECOVERY_V2',type:'plain_text',text:'true'}];
 if(enableReceiptClose)meta.bindings=[{name:'APP_NATIVE_RECEIPT_LEGACY_CLOSE_ENABLED',type:'plain_text',text:'true'}];
 if(enableFinanceRecovery)meta.bindings=[{name:financeDeployment.flag,type:'plain_text',text:'true'}];
 if(enableOptionalReceipt)meta.bindings=[{name:optionalDeployment.flag,type:'plain_text',text:'true'}];
 if(tallLiffId)meta.bindings=[{name:'APP_NATIVE_PARTICIPANT_TALL_LIFF_ID',type:'plain_text',text:tallLiffId}];
 if(c.entryTransferComputePlan){if(!preserve||!pdfAssets||meta.bindings!==undefined||c.entryTransferComputeUploadAttempted)stop('ENTRY_TRANSFER_DO_UPLOAD_SCOPE');meta=require('./stage-entry-transfer-do-deployment.cjs').addMetadata(meta,c.entryTransferComputePlan);c.entryTransferComputeUploadAttempted=true;}
 form.append('metadata',new Blob([JSON.stringify(meta)],{type:'application/json'}),'metadata.json');
 form.append('worker.mjs',new Blob([bundle],{type:'application/javascript+module'}),'worker.mjs');
 let response,body;
 try{response=await fetcher(root(c)+prefix,{method:'PUT',headers:{authorization:'Bearer '+c.workerToken,accept:'application/json'},
  body:form,redirect:'manual',signal:AbortSignal.timeout(60000)});body=await response.json();}
 catch{stop('UPLOAD_RESULT_UNKNOWN');}
 if(!response.ok||response.redirected||body?.success!==true){
  console.error('ZS_APP_STAGE_UPLOAD_HTTP='+response.status);
  stop('UPLOAD_REJECTED_OR_UNKNOWN');
 }
 // This is transport acknowledgment, not public readiness or a deployment proof.
 console.log('ZS_APP_STAGE_WORKER_UPLOAD_DIGEST_ACK: '+bundleDigest);
}
async function health(c,fetcher=fetch,setup=false){
 let res,body;
 try{
  res=await fetcher(c.origin+'/d1-app/v1/health',{method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(res.status===200&&!res.redirected)body=await res.json();
 }catch{return false;}
 return body?.ok===true&&body.service===(setup?'business-stage-setup-only':'business-stage-auth-only')&&body.d1===true&&body.businessEnabled===false&&(!setup||body.setupEnabled===true);
}

// Read-only public witness: never follow redirects or call auth/start, which
// creates a browser/attempt. No cookie, credential, raw HTML or body logging.
async function inspectPublicAuth(c,fetcher=fetch,setupMode=false){
 const get=async(path,headers={})=>{
  try{
   const r=await fetcher(c.origin+path,{method:'GET',headers,redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)});
   const type=r.headers.get('content-type')||'';
   return {http:r.status,redirected:r.redirected,type,location:r.headers.get('location'),body:r.status===200||type.includes('application/json')?await r.text():''};
  }catch{return {http:0,redirected:false,type:'',body:''};}
 };
 const page=await get('/d1-app/');
 const tracked=await get('/d1-app/?utm_source=chatgpt.com');
 const trackingRedirect=tracked.http===303&&!tracked.redirected&&tracked.location==='/d1-app/';
 const session=await get('/d1-app/v1/auth/session',{'x-zs-request':'1','sec-fetch-site':'same-origin'});
 const blocked=await get('/d1-app/v1/schedule/list');
 const setup=await get('/d1-app/setup/');
 const setupStatus=await get('/d1-app/v1/setup/status',{'x-zs-request':'1','sec-fetch-site':'same-origin'});
 const setupAdmin=await get('/d1-app/v1/setup/admin');
 const opening=await get('/d1-app/v1/setup/opening');
 const classify=(x)=>{
  if(x.redirected)return 'REDIRECT';
  if(x.type.includes('application/json')){
   try{const j=JSON.parse(x.body);if(j.ok===false&&['unavailable','unauthorized','forbidden_origin','not_found','method_not_allowed'].includes(j.error))return j.error;}catch{}
  }
  return 'OTHER';
 };
 const fallbackPresent=page.body.includes('/d1-app/v1/auth/start?mode=browser');
 const pageOk=page.http===200&&!page.redirected&&page.type.includes('text/html')&&page.body.includes('LINEでログイン')&&page.body.includes('/d1-app/v1/auth/session');
 const sessionOk=session.http===401&&!session.redirected&&classify(session)==='unauthorized';
 const blockedOk=blocked.http===404&&!blocked.redirected&&classify(blocked)==='not_found';
 const setupClosed=[setup,setupStatus,setupAdmin,opening].every(x=>x.http===404&&!x.redirected&&classify(x)==='not_found');
 const callbackRevision=page.body.includes('name="zs-auth-revision" content="callback-v2"');
 const identityPreparation=page.body.includes('name="zs-setup-preparation" content="identity-v1"');
 const setupReady=setup.http===200&&!setup.redirected&&setup.type.includes('text/html')&&setup.body.includes('初期管理者登録')&&setupStatus.http===401&&classify(setupStatus)==='unauthorized'&&[setupAdmin,opening].every(x=>x.http===405&&classify(x)==='method_not_allowed');
 const provisioningRevision=page.body.includes('name="zs-stage-provision" content="deployment-v1"');
 const approvalPreparation=page.body.includes('name="zs-setup-approval" content="approval-v1"');
 const result={fallbackPresent,callbackRevision,identityPreparation,approvalPreparation,provisioningRevision,trackingRedirect,setupClosed,setupReady,pageHttp:page.http,pageState:pageOk?'HTML_OK':classify(page),sessionHttp:session.http,sessionState:classify(session),blockedHttp:blocked.http,blockedState:classify(blocked),ok:pageOk&&sessionOk&&blockedOk&&(setupMode?setupReady:setupClosed)};
 return result;
}


async function provisionTest(c,fetcher=fetch){
 const ts=String(Math.floor(Date.now()/1000)),key=crypto.createHmac('sha256',c.seed).update('zs-app-stage-audit-v1').digest('hex');
 const proof=crypto.createHmac('sha256',key).update('zs-stage-provision-test-v1:'+c.origin+':'+ts).digest('hex');
 let res,body;
 try{res=await fetcher(c.origin+'/d1-app/v1/internal/provision-test',{method:'POST',redirect:'manual',cache:'no-store',headers:{'x-zs-provision-time':ts,'x-zs-provision-proof':proof},signal:AbortSignal.timeout(30000)});body=await res.json();}catch{stop('PROVISION_RESULT_UNKNOWN');}
 if(res.status!==201||res.redirected||body?.ok!==true||body.state!=='ready')stop('PROVISION_REJECTED_OR_UNKNOWN');
}


async function inspectSchedule(c,fetcher=fetch,complete=false){
 try{
 const get=async(path,opts={})=>fetcher(c.origin+path,{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000),...opts});
 const page=await get('/d1-app/'),html=await page.text();
 const screen=await get('/d1-app/schedule/');
 const standard=await get('/d1-app/live.html');
 const adapter=await get('/d1-app/d1-live-transport.js');
 const api=await get('/d1-app/v1/schedule/list',{method:'POST',headers:{origin:c.origin,'sec-fetch-site':'same-origin','x-zs-request':'1','content-type':'application/json'},body:'{}'});
 const setup=await get('/d1-app/setup/'),extra=await get('/d1-app/v1/schedule/delete');
 const denied=complete?await Promise.all(['delete-preview','delete','lookup-delete','archive-list'].map(x=>get('/d1-app/v1/schedule/'+x,{method:'POST',headers:{origin:c.origin,'sec-fetch-site':'same-origin','x-zs-request':'1','content-type':'application/json'},body:'{}'}))):[];
 return page.status===200&&html.includes('name="zs-stage-schedule" content="master-v1"')&&html.includes('/d1-app/schedule/')&&screen.status===303&&screen.headers.get('location')==='/d1-app/live.html'&&standard.status===303&&standard.headers.get('location')==='/d1-app/'&&adapter.status===200&&(await adapter.text()).includes('SMD1Transport')&&api.status===401&&setup.status===404&&extra.status===(complete?405:404)&&denied.every(x=>x.status===401&&!x.redirected)&&[page,screen,api,setup,extra].every(x=>!x.redirected);
 }catch{return false;}
}

async function inspectLiff(c,id,fetcher=fetch){
 try{
  const get=path=>fetcher(c.origin+path,{method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)});
  const [page,home,asset,exchange]=await Promise.all([get('/d1-app/liff/'),get('/d1-app/liff/live.html'),get('/d1-app/liff/d1-live-transport.js'),get('/d1-app/v1/auth/liff/exchange')]);
  return [page,home,asset,exchange].every(x=>!x.redirected)&&page.status===200&&(await page.text()).includes('liffId:'+JSON.stringify(id))&&home.status===303&&home.headers.get('location')==='/d1-app/liff/'&&asset.status===200&&(await asset.text()).includes('SMD1Transport')&&exchange.status===405;
 }catch{return false;}
}
async function inspectMatchManagementEntry(c,fetcher=fetch){
 try{
  const [menu,line,entry]=await Promise.all(['/d1-app/liff/match.html','/d1-app/liff/match.html?from=line','/d1-app/liff/?entry=matchManage'].map(p=>fetcher(c.origin+p,{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)})));
  if(menu.status!==303||menu.headers.get('location')!=='/d1-app/liff/?entry=matchManageMenu'||line.status!==303||line.headers.get('location')!=='/d1-app/liff/?entry=matchManage'||entry.status!==200||entry.redirected)return false;
  const html=await entry.text();
  return html.includes('"matchManage":"/d1-app/liff/match.html?from=line"')&&html.includes('"matchManageMenu":"/d1-app/liff/match.html"');
 }catch{return false;}
}
async function inspectMembers(c,fetcher=fetch){
 try{
  const get=p=>fetcher(c.origin+p,{method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)});
  const post=p=>fetcher(c.origin+'/d1-app/v1/member/'+p,{method:'POST',redirect:'manual',cache:'no-store',headers:{origin:c.origin,'sec-fetch-site':'same-origin','x-zs-request':'1','content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(10000)});
  const [page,asset,...denied]=await Promise.all([get('/d1-app/liff/registration.html'),get('/d1-app/liff/d1-registration-transport.js'),...['status','apply','manage/list','manage/lookup','manage/decide','manage/edit','manage/role','manage/withdraw'].map(post)]);
  return page.status===303&&page.headers.get('location')==='/d1-app/liff/'&&asset.status===200&&(await asset.text()).includes('SMD1Registration')&&denied.every(x=>x.status===401&&!x.redirected);
 }catch{return false;}
}
async function inspectParticipation(c,fetcher=fetch){
 try{
  const paths=['attendance/mine','attendance/submit','attendance/lookup','participant/list','participant/change','participant/lookup','visitor/practices','visitor/mine','visitor/admin-list','visitor/request','visitor/decide','visitor/modify','visitor/lookup','overview','payment','category','adjustment','expense','cash/get','cash/save','collection/lookup','ledger','ledger/change','ledger/lookup','match/practices','match/get','match/create','match/change','match/delete','match/operation','match/archive-list','match/restore-preview','match/restore'];
  const get=p=>fetcher(c.origin+p,{method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)});
  const [page,script,entry,visitor,visitorJs,visitorEntry,...responses]=await Promise.all([get('/d1-app/liff/attendance.html'),get('/d1-app/liff/d1-attendance.js'),get('/d1-app/liff/?entry=attendance'),get('/d1-app/liff/visitor.html'),get('/d1-app/liff/d1-visitor.js'),get('/d1-app/liff/?entry=visitor'),...paths.map(p=>fetcher(c.origin+'/d1-app/v1/'+p,{method:'POST',redirect:'manual',cache:'no-store',headers:{origin:c.origin,'sec-fetch-site':'same-origin','x-zs-request':'1','content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(10000)}))]);
  return page.status===303&&page.headers.get('location')==='/d1-app/liff/?entry=attendance'&&script.status===200&&(await script.text()).includes('SMD1Transport')&&entry.status===200&&(await entry.text()).includes('"attendance":"/d1-app/liff/attendance.html"')&&visitor.status===303&&visitor.headers.get('location')==='/d1-app/liff/?entry=visitor'&&visitorJs.status===200&&(await visitorJs.text()).includes('function registerVisitor_')&&visitorEntry.status===200&&(await visitorEntry.text()).includes('"visitor":"/d1-app/liff/visitor.html"')&&responses.every(x=>x.status===401&&!x.redirected);
 }catch{return false;}
}
async function inspectGuest(c,fetcher=fetch,enabled=false){
 try{
  const get=p=>fetcher(c.origin+p,{method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)});
  const post=(p,body,origin=c.origin)=>fetcher(c.origin+'/d1-app/v1/match/'+p,{method:'POST',redirect:'manual',cache:'no-store',headers:{origin,'sec-fetch-site':'same-origin','x-zs-request':'1','content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
  const [page,bad,foreign,issue,revoke]=await Promise.all([get('/d1-app/guest.html'),post('guest',{token:'0'.repeat(64)}),post('guest',{token:'0'.repeat(64)},'https://invalid.example'),post('share',{}),post('share/revoke',{})]);
  if([page,bad,foreign,issue,revoke].some(x=>x.redirected))return false;
  if(!enabled)return [page,bad,foreign,issue,revoke].every(x=>x.status===404);
  return page.status===200&&(await page.text()).includes('guestRounds')&&page.headers.get('cache-control')==='no-store'&&page.headers.get('x-robots-tag')==='noindex, nofollow'&&bad.status===403&&foreign.status===403&&issue.status===401&&revoke.status===401;
 }catch{return false;}
}
async function inspectReceipt(c,fetcher=fetch,enabled=false,management=false,closure=false,optional=false){
 try{
  const post=(p,origin=c.origin)=>fetcher(c.origin+'/d1-app/v1/receipt/'+p,{method:'POST',redirect:'manual',cache:'no-store',headers:{origin,'sec-fetch-site':'same-origin','x-zs-request':'1','content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(10000)});
  if(optional&&(!enabled||!management||!closure))return false;
  const reads=await Promise.all(['preflight',...(optional?['optional-stage','optional-attach']:['upload']),'get','lookup','review-list','review-inspect'].map(p=>post(p))),e=await post(optional?'optional-stage':'upload','https://invalid.example');
  if(optional){const old=await post('upload');if(old.redirected||old.status!==404)return false;}
  const managed=await Promise.all(['manage-list','manage-preview','manage-trash','manage-reconcile'].map(p=>post(p)));
  const close=await post('review-close');
  return !close.redirected&&close.status===(enabled&&management&&closure?401:404)&&[...reads,e,...managed].every(x=>!x.redirected)&&(!enabled?[...reads,e].every(x=>x.status===404):reads.every(x=>x.status===401)&&e.status===403)&&managed.every(x=>x.status===(enabled&&management?401:404));
 }catch{return false;}
}
async function receiptStore(c,url){
 const {createReceiptGasStore}=await import('../d1-staging/app-native/receipt-gas-store.mjs');
 return createReceiptGasStore({url,key:receiptKey(c.seed)});
}
async function verifyReceiptState(c,conf,diagnosticStore=null){
 const ledgers=query(c,conf,"SELECT row_id,kind,status,version,receipt_file_id FROM ledger_rows ORDER BY row_id");
 const audits=query(c,conf,"SELECT operation_id,operation,actor_member_id,target_id,result_json,timestamp_raw FROM operation_audit WHERE operation IN ('receipt.claim','receipt.attach','receipt.abort','receipt.close','receipt.trash.claim','receipt.trash.done','ledger.change','finance.close','receipt.optional.stage','receipt.optional.ready') ORDER BY operation_id");
 const archives=query(c,conf,"SELECT a.*,o.actor_member_id,o.target_id,o.result_json,u.operation_id AS auto_operation_id,u.actor_member_id AS auto_actor,u.result_json AS auto_result_json,(SELECT COUNT(*) FROM practices p WHERE p.practice_id=a.practice_id)+(SELECT COUNT(*) FROM ledger_rows l WHERE l.practice_id=a.practice_id OR l.row_id='P-'||a.practice_id) AS remains FROM practice_delete_archive_chunks a JOIN operation_audit o ON o.operation_id=a.operation_id AND o.operation='schedule.delete' LEFT JOIN operation_audit u ON u.target_id=a.practice_id AND u.operation='schedule.auto' ORDER BY a.operation_id,a.chunk_index");
 if(archives.length)verifyScheduleArchiveRows(archives);
 const known=query(c,conf,"SELECT member_id FROM members UNION SELECT member_id FROM withdrawal_history WHERE state='completed'").map(x=>x.member_id);
 const inventory=query(c,conf,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND (name LIKE 'tr_native_receipt_%' OR name LIKE 'tr_native_optional_receipt_%')");
 const {installed:trashGuardsInstalled,closeInstalled:closeGuardsInstalled}=receiptSchemaState(inventory.filter(x=>x.name.startsWith('tr_native_receipt_')));
 const optionalGuardsInstalled=optionalDeployment.optionalOverlayState(closeGuardsInstalled===true,inventory.filter(x=>x.name.startsWith('tr_native_optional_receipt_'))).installed;
 const financeAudits=audits.filter(a=>a.operation==='finance.close'),receiptAudits=audits.filter(a=>a.operation!=='finance.close'),auditKey=crypto.createHmac('sha256',c.seed).update('zs-app-stage-audit-v1').digest('hex');
 if(financeAudits.length){const state=financeDeployment.financeSchemaState(query(c,conf,financeDeployment.namespaceSql));if(!state.installed||!closeGuardsInstalled||financeAudits.length>5000)stop('FINANCE_RECOVERY_AUDIT_SCOPE');const {verifyFinanceClosureEvidence}=await import('../d1-staging/app-native/finance-recovery.mjs');for(const a of financeAudits)if(!known.includes(a.actor_member_id)||!await verifyFinanceClosureEvidence(a,auditKey))stop('FINANCE_RECOVERY_AUDIT_WITNESS');}
 const v=await verifyReceiptWitness({ledgers,audits:receiptAudits,archives,known,trashGuardsInstalled,closeGuardsInstalled,optionalGuardsInstalled,auditKey});
 console.log('ZS_APP_STAGE_RECEIPT_CUSTODY: live='+v.live+' archived='+v.archived+' files='+v.files+' pending='+v.pending+' trashed='+v.trashed+' trashPending='+v.trashPending);
 if(optionalGuardsInstalled)console.log('ZS_APP_STAGE_OPTIONAL_RECEIPT_CUSTODY: '+JSON.stringify({stages:v.optionalStages,storageUnverified:v.optionalStorageUnverified,unattached:v.optionalUnattached,attached:v.optionalAttached}));
 if(diagnosticStore)console.log('ZS_APP_STAGE_RECEIPT_RECOVERY_OBSERVATION: '+JSON.stringify(await diagnosePendingReceipt({audits:receiptAudits,counts:v,store:diagnosticStore})));
 return v;
}
// Bridge the isolated activation sequencer to the existing stage-only
// adapters. Deliberately not dispatched by main until the actual preceding
// flag-off run is proven and the shared quota admission is available.
// No generic CLI, no alternate secrets or workflow, no automatic retry.
function optionalSurfaceDigest(surface){
 const bindings=surface?.settings?.bindings,secrets=surface?.secrets,cron=surface?.cron;
 if(!Array.isArray(bindings)||!Array.isArray(secrets)||!Array.isArray(cron))stop('OPTIONAL_RECEIPT_SURFACE_UNKNOWN');
 const stable=x=>x.map(v=>Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)))).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
 return crypto.createHash('sha256').update(JSON.stringify([stable(bindings.filter(v=>v.name!==optionalDeployment.flag)),stable(secrets),cron])).digest('hex');
}
async function runOptionalReceiptStage({c,conf,bundle,pdfAssets,prior,bindingArgs,schemaMode,assets,verifyQuota,env=process.env,fetcher=fetch}={}){
 // Only called from the existing serialized approved stage activation job.
 // The real predecessor is verified here from its immutable pin, never
 // accepted from the caller. The serialized job supplies the existing fresh
 // special-stage quota check at each sequencer checkpoint.
 if(typeof verifyQuota!=='function'||!Array.isArray(bindingArgs)||bindingArgs.length!==11||!schemaMode||typeof assets?.['live.js']!=='string'||typeof assets?.['d1-live-transport.js']!=='string')stop('OPTIONAL_RECEIPT_BRIDGE_SCOPE');
 const [approval,liffId,complete,memberState,guestState,receiptUrl,longState,developerState,pinState,masterState,expectedBot]=bindingArgs;
 if(!complete||!memberState||!guestState||!receiptUrl||!longState||!developerState||!pinState||!masterState||!expectedBot||liffId!=='2012771887-50YzlwL5'||!financeDeployment.financeRecoveryFromSurface(prior)||optionalDeployment.optionalFromSurface(prior))stop('OPTIONAL_RECEIPT_BRIDGE_SCOPE');
 const surfaceHash=optionalSurfaceDigest(prior);
 const snapshot=()=>{
  const tables=receiptManagementSnapshotTables(true);
  const columns=query(c,conf,"SELECT m.name AS table_name,p.name FROM sqlite_master m JOIN pragma_table_info(m.name) p WHERE m.type='table' AND m.name NOT LIKE 'sqlite_%' AND m.name NOT LIKE '_cf_%' ORDER BY m.name,p.cid");
  return longBusinessSnapshotDigest(columns,tables,sql=>query(c,conf,sql));
 };
 const observe=async()=>{
  await proveDb(c,fetcher);
  const surface=await proveWorker(c,{fresh:false,allowCron:complete,fetcher});
  assertBindings(c,surface,approval,liffId,complete,memberState,guestState,receiptUrl,longState,developerState,pinState,masterState);
  if(optionalSurfaceDigest(surface)!==surfaceHash||messaging.fromSurface(c,surface)!==expectedBot||receiptFromSurface(surface)!==receiptUrl||!financeDeployment.financeRecoveryFromSurface(surface))stop('OPTIONAL_RECEIPT_SURFACE_CHANGED');
  const version=entryStageUpgrade.activeVersion(await cf(c,c.workerToken,prefix+'/deployments',fetcher)).version;
  return {surface,targetVerified:true,bindingsVerified:true,schema:verifySchema(c,conf,schemaMode),version,snapshot:snapshot(),receipt:query(c,conf,optionalDeployment.receiptInventorySql),finance:query(c,conf,financeDeployment.namespaceSql),optional:query(c,conf,optionalDeployment.optionalInventorySql),custody:await verifyReceiptState(c,conf)};
 };
 const assertMain=()=>{
  const latest=cp.execFileSync('git',['ls-remote','origin','refs/heads/main'],{cwd:ROOT,encoding:'utf8',timeout:15000}).trim().split(/\s+/);
  if(latest.length!==2||latest[0]!==env.GITHUB_SHA||latest[1]!=='refs/heads/main')stop('OPTIONAL_RECEIPT_MAIN_CHANGED');
 };
 const gate=async()=>{
  if(!await inspectReceipt(c,fetcher,true,true,true,true)||!await financeDeployment.inspectFinanceRecoveryGate(c,fetcher,true))return false;
  for(const name of ['live.js','d1-live-transport.js']){
   const expected=assets[name],hash=crypto.createHash('sha256').update(expected).digest('hex');
   const r=await fetcher(c.origin+'/d1-app/liff/'+name+'?v='+hash,{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)});
   if(r.status!==200||r.redirected||await r.text()!==expected)return false;
  }
  return true;
 };
 return optionalDeployment.runOptionalActivation({c,env,verifyRollout:()=>verifyOptionalRollout(env,{fetcher}),verifyQuota,assertMain,observe,
  bookmark:()=>cf(c,c.d1Token,'/d1/database/'+c.id+'/time_travel/bookmark',fetcher),
  probe:async()=>{const store=await receiptStore(c,receiptUrl);return {v2:await store.probeV2(),close:await store.probeClose()};},
  enableFlag:async()=>upload(c,bundle,fetcher,{preserve:true,pdfAssets:pdfAssets||await require('./native-receipt-pdf-assets.cjs').stagePdfAssets(c,NAME,fetcher),enableOptionalReceipt:true}),
  verifyGate:gate,record:phase=>console.log('ZS_APP_STAGE_OPTIONAL_RECEIPT_ACTIVATION: '+phase),fetcher});
}
async function inspectReceiptSample(c,conf,url){
 // Only the user's explicitly identified fictional test reimbursement.
 const rows=query(c,conf,"SELECT row_id,version,receipt_file_id FROM ledger_rows WHERE kind='reimbursement' AND item='領収書検証' AND payee='架空テスト' AND expense_yen=100 AND income_yen=0");
 if(rows.length!==1||!/^[A-Za-z0-9_-]{3,110}$/.test(rows[0].row_id))stop('RECEIPT_TEST_ROW_NOT_UNIQUE');
 const r=rows[0],a=query(c,conf,"SELECT t.result_json,c.result_json AS claim FROM operation_audit t JOIN operation_audit c ON c.operation_id=json_extract(t.result_json,'$.claimId') AND c.operation='receipt.claim' AND c.target_id=t.target_id WHERE t.operation='receipt.attach' AND t.target_id='"+r.row_id+"' ORDER BY t.timestamp_raw,t.operation_id");
 if(a.length!==2)stop('RECEIPT_TEST_CHAIN_NOT_TWO');
 const pairs=a.map(x=>({t:JSON.parse(x.result_json),c:JSON.parse(x.claim)}));
 const current=pairs.find(x=>x.t.fileId===r.receipt_file_id),prior=pairs.find(x=>x.t.fileId===current?.t.oldFileId);
 if(!current||!prior||prior.t.oldFileId!==''||current.c.meta.mimeType!=='application/pdf'||prior.c.meta.mimeType!=='image/png')stop('RECEIPT_TEST_CHAIN_MISMATCH');
 const store=await receiptStore(c,url);let rev=false;
 // GAS and Worker update workflows may overlap. Read-only probes only.
 for(let i=0;i<6;i++){if(i)await new Promise(resolve=>setTimeout(resolve,5000));try{if(['receipt-parallel-v2','receipt-management-v3'].includes((await store.probe()).revision)){rev=true;break;}}catch{}}
 if(!rev)stop('RECEIPT_HELPER_REVISION_NOT_VISIBLE');
 const {normalizeReceipt}=await import('../d1-staging/app-native/receipt.mjs');
 await verifyReceiptState(c,conf);
 const disposed=query(c,conf,"SELECT result_json FROM operation_audit WHERE operation='receipt.trash.done' AND target_id='"+r.row_id+"'").some(x=>JSON.parse(x.result_json).fileId===prior.t.fileId);
 const durations=[];
 for(const x of disposed?[current]:[prior,current]){
  const start=performance.now(),f=await store.read({marker:x.c.marker,fileId:x.t.fileId}),m=await normalizeReceipt(f);
  if(f.fileId!==x.t.fileId||f.marker!==x.c.marker||f.folderVerified!==true||JSON.stringify(m)!==JSON.stringify(x.c.meta))stop('RECEIPT_TEST_FILE_MISMATCH');
  durations.push(Math.round(performance.now()-start));
 }
 console.log('ZS_APP_STAGE_RECEIPT_TEST_FILES: current PDF verified SHA256, old PNG '+(disposed?'audited disposal':'verified SHA256')+', no writes; backend_read_png_ms='+(disposed?'not_applicable':durations[0])+' backend_read_pdf_ms='+durations.at(-1));
}
async function registerCron(c,fetcher=fetch,{upgrade=false}={}){
 const path=prefix+'/schedules',before=await cf(c,c.workerToken,path,fetcher);
 if(upgrade){if(!Array.isArray(before?.schedules)||before.schedules.length!==1||before.schedules[0].cron!==LEGACY_CRON)stop('CRON_UPGRADE_SCOPE');}
 else if(!Array.isArray(before?.schedules)||before.schedules.length!==0)stop('CRON_NOT_EMPTY');
 let response,body;
 try{response=await fetcher(root(c)+path,{method:'PUT',headers:{authorization:'Bearer '+c.workerToken,'content-type':'application/json'},body:JSON.stringify([{cron:CRON}]),redirect:'manual',signal:AbortSignal.timeout(20000)});body=await response.json();}
 catch{stop('CRON_WRITE_RESULT_UNKNOWN');}
 if(!response.ok||response.redirected||body?.success!==true)stop('CRON_WRITE_REJECTED_OR_UNKNOWN');
 const after=await cf(c,c.workerToken,path,fetcher);
 if(!Array.isArray(after?.schedules)||after.schedules.length!==1||after.schedules[0].cron!==CRON)stop('CRON_WITNESS_FAILED');
}
// Exact private comparison for the authorized additive migration only.
// One SELECT snapshot across all known non-auth tables, no row data in logs.
// Keep each read well below the D1 expression-tree/compound-select limit.
const LONG_SNAPSHOT_BATCH=4;
function longBusinessSnapshotSql(columns,tables){
 const quote=n=>{if(!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(n))stop('LONG_SNAPSHOT_IDENTIFIER');return '"'+n+'"';};
 if(!Array.isArray(columns)||!Array.isArray(tables)||!tables.length||tables.length>LONG_SNAPSHOT_BATCH||new Set(tables).size!==tables.length)stop('LONG_SNAPSHOT_INVENTORY');
 return tables.map(n=>{
  const cols=columns.filter(x=>x.table_name===n).map(x=>quote(x.name));
  if(!cols.length||new Set(cols).size!==cols.length)stop('LONG_SNAPSHOT_COLUMNS');
  const row='json_array('+cols.join(',')+')';
  return "SELECT '"+n+"' AS name,COALESCE(json_group_array(json(payload)),'[]') AS rows FROM (SELECT "+row+" AS payload FROM "+quote(n)+" ORDER BY payload)";
 }).join(' UNION ALL ')+' ORDER BY name';
}
function longBusinessSnapshot(c,conf,includeDeveloper=false,includePin=false){
 const tables=(includeDeveloper?expectedSchema(true,true,true,true,true,true,includePin):expectedSchema(true,true,true,true)).tables.filter(n=>!n.startsWith('app_auth_')&&!n.startsWith('app_liff_')&&n!=='app_session_windows');
 const columns=query(c,conf,"SELECT m.name AS table_name,p.name FROM sqlite_master m JOIN pragma_table_info(m.name) p WHERE m.type='table' AND m.name NOT LIKE 'sqlite_%' AND m.name NOT LIKE '_cf_%' ORDER BY m.name,p.cid");
 return longBusinessSnapshotDigest(columns,tables,sql=>query(c,conf,sql));
}
function receiptManagementSnapshotTables(withCash=false){
 return ['attendances',...(withCash?['cash_audits']:[]),'ledger_rows','members','operation_audit','payments','practice_delete_archive_chunks','practices','withdrawal_history'];
}
function longBusinessSnapshotDigest(columns,tables,read){
 if(!Array.isArray(tables)||!tables.length||new Set(tables).size!==tables.length||tables.some((n,i)=>i>0&&tables[i-1]>=n))stop('LONG_SNAPSHOT_INVENTORY');
 const rows=[];
 for(let i=0;i<tables.length;i+=LONG_SNAPSHOT_BATCH){
  const group=tables.slice(i,i+LONG_SNAPSHOT_BATCH),part=read(longBusinessSnapshotSql(columns,group));
  if(!Array.isArray(part)||part.length!==group.length||part.some((x,j)=>x.name!==group[j]||typeof x.rows!=='string'))stop('LONG_SNAPSHOT_RESULT');
  rows.push(...part);
 }
 return crypto.createHash('sha256').update(JSON.stringify(rows)).digest('hex');
}
async function inspectLong(c,enabled,fetcher=fetch){
 try{
  const res=await fetcher(c.origin+'/d1-app/v1/health',{method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)});
  const b=await res.json();return res.status===200&&!res.redirected&&b.service==='business-stage-schedule'&&(enabled?b.longSessionEnabled===true:b.longSessionEnabled!==true);
 }catch{return false;}
}
function businessSnapshot(c,conf){
 // Private runner-only comparison. No row values are printed or persisted.
 return JSON.stringify(query(c,conf,"SELECT (SELECT json_group_array(json_object('id',practice_id,'date',practice_date,'place',place,'start',start_time,'end',end_time,'hours',hours,'enabled',enabled,'remark',remark,'version',version,'op',confirm_operation_id)) FROM (SELECT * FROM practices ORDER BY practice_id)) AS practices,(SELECT json_group_array(json_object('id',row_id,'date',ledger_date,'kind',kind,'status',status,'income',income_yen,'expense',expense_yen,'balance',balance_yen,'version',version,'op',publish_operation_id)) FROM (SELECT * FROM ledger_rows ORDER BY row_id)) AS ledger,(SELECT COUNT(*) FROM operation_audit) AS audits"));
}
// Verify the actual archive and the associated auto-publication receipt, without
// exporting names, raw identifiers, snapshots or amounts to logs.
function verifyScheduleArchiveRows(rows){
 if(!Array.isArray(rows)||!rows.length)stop('SCHEDULE_ARCHIVE_NOT_FOUND');
 const groups=new Map();
 for(const row of rows){if(!groups.has(row.operation_id))groups.set(row.operation_id,[]);groups.get(row.operation_id).push(row);}
 let count=0,auto=0;
 for(const g of groups.values()){
  const x=g[0];if(!g.length||g.some((v,i)=>v.chunk_index!==i+1||v.chunk_count!==g.length||v.practice_id!==x.practice_id||v.status!=='completed'||v.actor_member_id!==v.archived_by_member_id||v.target_id!==v.practice_id||v.result_json!==x.result_json||v.remains!==0))stop('SCHEDULE_ARCHIVE_INCONSISTENT');
  let audit,p;const raw=g.map(v=>v.snapshot_chunk).join('');
  try{audit=JSON.parse(x.result_json);p=JSON.parse(raw);}catch{stop('SCHEDULE_ARCHIVE_INVALID_JSON');}
  if(crypto.createHash('sha256').update(raw).digest('hex')!==audit.archiveSha256||p.schema!==1||p.practiceId!==x.practice_id||p.practice?.practice_id!==x.practice_id||p.version!==audit.expectedVersion||p.practice.version!==p.version||audit.response?.practiceId!==p.practiceId||audit.response?.action!=='delete'||audit.response?.version!==p.version+1||audit.response?.archived!==true||audit.response?.removed?.['全体収支管理表']!==p.ledgerRemoved?.length)stop('SCHEDULE_ARCHIVE_HASH_OR_RECEIPT');
  count++;
  if(p.practice.enabled===1&&x.auto_operation_id&&p.practice.confirm_operation_id===x.auto_operation_id){
   let a;try{a=JSON.parse(x.auto_result_json);}catch{stop('SCHEDULE_AUTO_AUDIT_INVALID');}
   const ledger=p.ledgerRemoved.filter(l=>l.row_id==='P-'+p.practiceId);
   if(x.auto_actor!==null||a.response?.action!=='auto_confirm'||a.response?.practiceId!==p.practiceId||a.response?.version!==p.version||a.expectedVersion!==p.version-1||a.response?.ledgerCreated!==true||ledger.length!==1||ledger[0].publish_operation_id!==x.auto_operation_id||ledger[0].created_by_member_id!==null||ledger[0].practice_id!==p.practiceId||ledger[0].ledger_date!==p.practice.practice_date||!Number.isSafeInteger(ledger[0].income_yen)||!Number.isSafeInteger(ledger[0].expense_yen)||ledger[0].expense_yen<0)stop('SCHEDULE_AUTO_ARCHIVE_MISMATCH');
   auto++;
  }
 }
 return {count,auto};
}
// A manual publication receipt is immutable. A later signed parking setup,
// lock, or confirmed edit advances the practice version before standard deletion.
// Prove the entire version chain; the archived practice does not store parking
// or lock values, so do not attempt to reconstruct those as archived state.
function archivedManualVersionChain(p,published,receipt,audit,key){
 const reject=()=>false, id=p.practiceId, final=p.version, initial=receipt.response?.version;
 const validId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{12,80}$/.test(x);
 const actor=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{3,100}$/.test(x);
 const subject=x=>typeof x==='string'&&/^U[0-9a-f]{32}$/i.test(x);
 const validTime=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const signed=(parts,h)=>typeof h==='string'&&/^[a-f0-9]{64}$/.test(h)&&crypto.timingSafeEqual(crypto.createHmac('sha256',key).update(JSON.stringify(parts)).digest(),Buffer.from(h,'hex'));
 if(p.practice.practice_date!=='2026-12-26'||!/^PR-[A-Za-z0-9_-]{8,96}$/.test(id)||!(/^[a-f0-9]{64}$/.test(key||''))||
    !Number.isSafeInteger(initial)||initial<2||receipt.expectedVersion!==initial-1||!Number.isSafeInteger(final)||final-initial<1||final-initial>20||
    !Number.isSafeInteger(published.audit_rowid)||published.audit_rowid<1||!validTime(published.timestamp_raw)||!validId(published.operation_id)||
    !actor(published.actor_member_id)||!subject(published.subject)||!signed(['schedule.confirm',published.subject,id,initial-1],receipt.requestHash))return reject();
 const history=audit.filter(x=>x.target_id===id).sort((a,b)=>a.audit_rowid-b.audit_rowid);
 const tail=history.filter(x=>x.audit_rowid>published.audit_rowid);
 if(tail.length<2||tail.length>23||tail[tail.length-1]?.operation!=='schedule.delete'||history.filter(x=>x.operation==='schedule.delete').length!==1)return reject();
 const del=tail.pop();let deletion;
 try{deletion=JSON.parse(del.result_json);}catch{return reject();}
 if(!validId(del.operation_id)||!actor(del.actor_member_id)||!Number.isSafeInteger(del.audit_rowid)||!validTime(del.timestamp_raw)||
    deletion.expectedVersion!==final||deletion.response?.practiceId!==id||deletion.response?.action!=='delete'||deletion.response?.version!==final+1||
    deletion.response?.archived!==true||crypto.createHash('sha256').update(JSON.stringify(p)).digest('hex')!==deletion.archiveSha256)return reject();
 const attrs=x=>[x.date,x.place,x.startTime,x.endTime,x.hours,x.remark];
 const current=[p.practice.practice_date,p.practice.place,p.practice.start_time,p.practice.end_time,p.practice.hours,p.practice.remark];
 let version=initial,previousRow=published.audit_rowid,previousAt=published.timestamp_raw,previousAttrs=null,parkingEnabled=null,lastParkingRevision=-1;
 const ids=new Set([published.operation_id,del.operation_id]);
 for(const row of tail){
  if(!Number.isSafeInteger(row.audit_rowid)||row.audit_rowid<=previousRow||row.audit_rowid>=del.audit_rowid||
     !validTime(row.timestamp_raw)||row.timestamp_raw<previousAt||row.timestamp_raw>del.timestamp_raw||
     !validId(row.operation_id)||ids.has(row.operation_id)||!actor(row.actor_member_id))return reject();
  ids.add(row.operation_id);previousRow=row.audit_rowid;previousAt=row.timestamp_raw;
  let r;try{r=JSON.parse(row.result_json);}catch{return reject();}
  const out=r?.response;
  if(out?.practiceId!==id)return reject();
  if(row.operation==='parking.configure'){
   if(out.action!=='configure'||out.operationId!==row.operation_id||typeof out.enabled!=='boolean'||!signed([row.operation,row.actor_member_id,id,version,out.enabled],r.requestHash))return reject();
   parkingEnabled=out.enabled;version++;continue;
  }
  // Independently authenticate non-version parking receipts too; this gate
  // can be invoked from inspection before the separate parking witness.
  if(row.operation==='parking.confirm'||row.operation==='parking.set-open'){
   const newProof=row.operation==='parking.confirm'&&Object.hasOwn(r,'parkingWitness');
   let provedVersion=null;
   if(out.operationId!==row.operation_id||out.action!==row.operation.slice(8)||
      Object.keys(out).length!==3||Object.keys(r).length!==(newProof?3:2))return reject();
   const matches=[];
   if(row.operation==='parking.set-open'){
    for(let v=0;v<=64;v++)for(const flag of [true,false])if(signed([row.operation,row.actor_member_id,id,v,flag],r.requestHash))matches.push(v);
   }else{
    if(!Array.isArray(p.related?.attendances))return reject();
    const ids=p.related.attendances.filter(x=>x.attending===1&&x.category!=='visitor').map(x=>x.participant_id);
    if(ids.length>70||new Set(ids).size!==ids.length||ids.some(x=>!actor(x)))return reject();
    if(newProof){
     const sign=parts=>crypto.createHmac('sha256',key).update(JSON.stringify(parts)).digest('hex');
     try{provedVersion=require('./stage-parking-history-witness.cjs').verifyScopedConfirmWitness({
      id:row.operation_id,op:row.operation,target:id,actor:row.actor_member_id,at:row.timestamp_raw
     },r,ids,sign,()=>{throw Error('PARKING_WITNESS');});}catch{return reject();}
    }
    for(let v=0;v<=64;v++)for(const person of ids){
     const token=crypto.createHmac('sha256',key).update(JSON.stringify(['parking.eligible-set.v1',row.actor_member_id,id,v,[person]])).digest('hex');
     if(signed([row.operation,row.actor_member_id,id,v,[],token],r.requestHash))matches.push(v);
    }
   }
   if(matches.length!==1||matches[0]<=lastParkingRevision||newProof&&matches[0]!==provedVersion)return reject();
   lastParkingRevision=matches[0];
   continue;
  }
  if(!subject(row.subject)||r.expectedVersion!==version||out.version!==version+1)return reject();
  if(row.operation==='schedule.participation-lock'){
   if(out.action!=='participation-lock'||typeof out.participationLocked!=='boolean'||!signed([row.operation,row.subject,id,version,out.participationLocked],r.requestHash))return reject();
  }else if(row.operation==='schedule.edit'){
   const w=r.editWitness, before=w?.before,after=w?.after;
   const valid=x=>x&&typeof x.parkingEnabled==='boolean'&&x.date===current[0]&&typeof x.place==='string'&&typeof x.remark==='string'&&/^\d\d:\d\d$/.test(x.startTime)&&/^\d\d:\d\d$/.test(x.endTime)&&x.startTime<x.endTime&&[2,3,4].includes(x.hours);
   if(out.action!=='edit'||!valid(before)||!valid(after)||w.confirmedOperationId!==published.operation_id||Object.hasOwn(w,'kind')||
      (previousAttrs&&!same(previousAttrs,attrs(before)))||(parkingEnabled!==null&&before.parkingEnabled!==parkingEnabled))return reject();
   const evidence=['schedule.edit.confirmed.v1',row.subject,id,version,published.operation_id,...attrs(before),before.parkingEnabled,...attrs(after),after.parkingEnabled];
   const request=['schedule.edit',row.subject,id,version,...attrs(after)];
   if(!signed(evidence,w.hash)||(!signed([...request,{parkingEnabled:after.parkingEnabled}],r.requestHash)&&
      (before.parkingEnabled!==after.parkingEnabled||!signed(request,r.requestHash))))return reject();
   previousAttrs=attrs(after);parkingEnabled=after.parkingEnabled;
  }else return reject();
  version++;
 }
 return version===final&&previousAt<=del.timestamp_raw&&(!previousAttrs||(same(previousAttrs,current)&&p.ledgerRemoved.find(l=>l.row_id==='P-'+id)?.label===p.practice.place));
}
function classifyArchivedPublication(p,audit,key,verifiedParkingArchives=new Set()){
 const ledger=p.ledgerRemoved?.filter(l=>l.row_id==='P-'+p.practiceId);
 if(!Array.isArray(ledger)||!p.practice||p.practice.practice_id!==p.practiceId)stop('SCHEDULE_ARCHIVE_PUBLICATION_INVALID');
 if(p.practice.enabled===0){
  if(ledger.length||p.practice.confirm_operation_id!==null)stop('SCHEDULE_ARCHIVE_PUBLICATION_INVALID');
  return 'pending';
 }
 if(p.practice.enabled!==1||!p.practice.confirm_operation_id||ledger.length!==1)stop('SCHEDULE_ARCHIVE_PUBLICATION_INVALID');
 const match=audit.filter(x=>x.operation_id===p.practice.confirm_operation_id);
 if(match.length!==1)stop('SCHEDULE_ARCHIVE_PUBLICATION_INVALID');
 const a=match[0],l=ledger[0];let result;
 try{result=JSON.parse(a.result_json);}catch{stop('SCHEDULE_ARCHIVE_PUBLICATION_INVALID');}
 const auto=a.operation==='schedule.auto',manual=a.operation==='schedule.confirm';
 if((!auto&&!manual)||a.target_id!==p.practiceId||l.practice_id!==p.practiceId||l.ledger_date!==p.practice.practice_date||
   l.publish_operation_id!==a.operation_id||l.kind!=='practice'||l.status!=='open'||
   (auto?(a.actor_member_id!==null||l.created_by_member_id!==null):(!a.actor_member_id||a.actor_member_id!==l.created_by_member_id))||
   result.response?.practiceId!==p.practiceId||result.response?.action!==(auto?'auto_confirm':'confirm')||result.response?.ledgerCreated!==true)stop('SCHEDULE_ARCHIVE_PUBLICATION_INVALID');
 if(result.expectedVersion!==p.version-1||result.response?.version!==p.version){
  if(!manual||(!verifiedParkingArchives.has(p.practiceId)&&!archivedManualVersionChain(p,a,result,audit,key)))stop('SCHEDULE_ARCHIVE_PUBLICATION_VERSION_UNPROVEN');
 }
 return auto?'auto':'manual';
}
function verifyScheduleArchive(c,conf){
 // The two real operations were proven on different practices. Require both
 // independent witnesses and validate ALL archived publication references.
 // A same-practice auto/delete is covered by the native transaction test,
 // never claimed as a real-device result when the audit does not show it.
 const v=inspectScheduleAcceptance(c,conf);
 if(v.archives<1||v.archiveEnabled<1||v.archiveOtherOrMissingRef!==0||
    v.archiveManualRef+v.archiveAutoRef!==v.archiveEnabled||v.archiveAutoRef!==v.archiveAutoMatched||
    v.currentAutoInvalid!==0||v.archiveAutoMatched+v.currentAutoMatched<1)
  stop('SCHEDULE_ACCEPTANCE_INDEPENDENT_WITNESS_FAILED');
 console.log('ZS_APP_STAGE_SCHEDULE_ACCEPTANCE: verified independent real auto-publication and deletion/archive witnesses, exact publication receipts, retained opening/practice and ledger chain; archived auto='+v.archiveAutoMatched+', current auto='+v.currentAutoMatched+', archived manual='+v.archiveManualRef);
}
// Read-only investigation of the already reported user test, with aggregate
// classifications only. No direct data correction or retry of mutations.
// Preserve exact auto-publication receipts. Later participation locks advance
// practice.version but do not rewrite the publication receipt or ledger link.
// Only a complete, signed, ordered lock chain can explain a later version.
function verifyCurrentAutoPublication(x,readLocks,auditKey){
 let a;try{a=JSON.parse(x.result_json);}catch{return false;}
 const r=a?.response;
 if(!(x.enabled===1&&x.actor_member_id===null&&x.created_by_member_id===null&&x.publish_operation_id===x.operation_id&&x.ledger_date===x.practice_date&&x.kind==='practice'&&r?.action==='auto_confirm'&&r.practiceId===x.practice_id&&r.ledgerCreated===true))return false;
 if(!Number.isSafeInteger(x.version)||!Number.isSafeInteger(r.version)||r.version<2||a.expectedVersion!==r.version-1)return false;
 if(r.version===x.version)return true; // original unchanged-receipt path
 const gap=x.version-r.version;
 if(gap<1||gap>20||!/^PR-[A-Za-z0-9_-]{8,96}$/.test(x.practice_id)||!Number.isSafeInteger(x.audit_rowid)||x.audit_rowid<1||![0,1].includes(x.participation_locked)||!(/^[a-f0-9]{64}$/.test(auditKey||'')))return false;
 const validTime=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
 const signed=(parts,digest)=>typeof digest==='string'&&/^[a-f0-9]{64}$/.test(digest)&&crypto.timingSafeEqual(crypto.createHmac('sha256',auditKey).update(JSON.stringify(parts)).digest(),Buffer.from(digest,'hex'));
 const expectedId='AUTO-'+crypto.createHash('sha256').update('schedule.auto|'+x.practice_id+'|'+a.expectedVersion).digest('hex');
 if(x.operation_id!==expectedId||!validTime(x.timestamp_raw)||!signed(['schedule.auto',x.practice_id,a.expectedVersion],a.requestHash))return false;
 const rows=readLocks(x.practice_id,x.audit_rowid);
 if(!Array.isArray(rows)||rows.length!==gap)return false;
 let version=r.version,previousRow=x.audit_rowid,previousAt=x.timestamp_raw,locked=null;
 const seen=new Set([x.operation_id]);
 for(const row of rows){
  if(row?.operation!=='schedule.participation-lock'||row.target_id!==x.practice_id||!Number.isSafeInteger(row.audit_rowid)||row.audit_rowid<=previousRow||!validTime(row.timestamp_raw)||row.timestamp_raw<previousAt||!(/^[A-Za-z0-9_-]{12,80}$/.test(row.operation_id||''))||seen.has(row.operation_id)||!(/^[A-Za-z0-9_-]{3,100}$/.test(row.actor_member_id||''))||!(/^U[0-9a-f]{32}$/i.test(row.subject||'')))return false;
  let receipt;try{receipt=JSON.parse(row.result_json);}catch{return false;}
  const out=receipt?.response;
  if(receipt?.expectedVersion!==version||out?.version!==version+1||out.action!=='participation-lock'||out.practiceId!==x.practice_id||typeof out.participationLocked!=='boolean'||!signed([row.operation,row.subject,x.practice_id,version,out.participationLocked],receipt.requestHash))return false;
  seen.add(row.operation_id);version++;previousRow=row.audit_rowid;previousAt=row.timestamp_raw;locked=Number(out.participationLocked);
 }
 return version===x.version&&locked===x.participation_locked;
}
function inspectScheduleAcceptance(c,conf){
 const rows=query(c,conf,"SELECT a.*,o.actor_member_id,o.target_id,o.result_json,u.operation_id AS auto_operation_id,u.actor_member_id AS auto_actor,u.result_json AS auto_result_json,(SELECT COUNT(*) FROM practices p WHERE p.practice_id=a.practice_id)+(SELECT COUNT(*) FROM ledger_rows l WHERE l.practice_id=a.practice_id OR l.row_id='P-'||a.practice_id) AS remains FROM practice_delete_archive_chunks a JOIN operation_audit o ON o.operation_id=a.operation_id AND o.operation='schedule.delete' LEFT JOIN operation_audit u ON u.target_id=a.practice_id AND u.operation='schedule.auto' ORDER BY a.operation_id,a.chunk_index");
 const v=verifyScheduleArchiveRows(rows);
 const archiveGroups=new Map();
 for(const x of rows){if(!archiveGroups.has(x.operation_id))archiveGroups.set(x.operation_id,[]);archiveGroups.get(x.operation_id).push(x);}
 const archives=[...archiveGroups.values()].map(g=>JSON.parse(g.map(x=>x.snapshot_chunk).join('')));
 const auditKey=crypto.createHmac('sha256',c.seed).update('zs-app-stage-audit-v1').digest('hex');
 const audit=query(c,conf,"SELECT a.operation_id,a.operation,a.target_id,a.actor_member_id,a.result_json,a.rowid AS audit_rowid,a.timestamp_raw,m.line_user_id AS subject FROM operation_audit a LEFT JOIN members m ON m.member_id=a.actor_member_id WHERE a.operation IN ('schedule.auto','schedule.confirm','schedule.add','schedule.edit') OR ((a.operation LIKE 'schedule.%' OR a.operation LIKE 'parking.%') AND EXISTS(SELECT 1 FROM practice_delete_archive_chunks d WHERE d.practice_id=a.target_id)) ORDER BY a.rowid");
 // A new signed terminal archive can prove the complete manual version chain
 // outside the old dated exception. Independently replay it here as well;
 // no exception is made solely because the receipt has a marker.
 const parkingHistory=require('./stage-parking-history-witness.cjs');
 const newParking=rows.some(x=>{try{return Boolean(JSON.parse(x.result_json).parkingArchiveWitness);}catch{return false;}});
 let verifiedParkingArchives=new Set();
 if(newParking){
  const ex=query(c,conf,parkingHistory.extendedArchivedSql);
  const proved=parkingHistory.verifyExtendedArchivedParking(ex,auditKey,verifyScheduleArchiveRows);
  if(JSON.stringify(ex)!==JSON.stringify(query(c,conf,parkingHistory.extendedArchivedSql)))stop('PARKING_HISTORY_CONCURRENT_CHANGE');
  verifiedParkingArchives=new Set(proved.targets);
 }
 const diag={archives:v.count,archiveAutoMatched:v.auto,archiveEnabled:0,archiveDisabled:0,archiveManualRef:0,archiveAutoRef:0,archiveOtherOrMissingRef:0,archiveAutoTarget:0,archiveTestRemark:0,archiveTestDate:0,autoAudits:audit.filter(x=>x.operation==='schedule.auto').length,manualAudits:audit.filter(x=>x.operation==='schedule.confirm').length};
 for(const a of archives){
  const p=a.practice;
  if(p.remark==='自動受付・削除検証用')diag.archiveTestRemark++;
  if(['2026-11-29','2026-11-30'].includes(p.practice_date))diag.archiveTestDate++;
  const publication=classifyArchivedPublication(a,audit,auditKey,verifiedParkingArchives);
  if(publication==='pending')diag.archiveDisabled++;
  else{diag.archiveEnabled++;if(publication==='manual')diag.archiveManualRef++;else if(publication==='auto')diag.archiveAutoRef++;else diag.archiveOtherOrMissingRef++;}
  if(audit.some(x=>x.operation==='schedule.auto'&&x.target_id===p.practice_id))diag.archiveAutoTarget++;
 }
 const current=query(c,conf,"SELECT p.practice_id,p.practice_date,p.version,p.confirm_operation_id,p.enabled,p.participation_locked,l.row_id,l.publish_operation_id,l.created_by_member_id,l.ledger_date,l.income_yen,l.expense_yen,l.kind,l.status,a.operation_id,a.actor_member_id,a.result_json,a.rowid AS audit_rowid,a.timestamp_raw FROM practices p JOIN ledger_rows l ON l.practice_id=p.practice_id AND l.row_id='P-'||p.practice_id JOIN operation_audit a ON a.operation_id=p.confirm_operation_id AND a.operation='schedule.auto' AND a.target_id=p.practice_id ORDER BY p.practice_id");
 diag.currentAutoMatched=0;diag.currentAutoInvalid=0;
 const readLocks=(practiceId,after)=>query(c,conf,"SELECT a.rowid AS audit_rowid,a.operation_id,a.operation,a.actor_member_id,a.target_id,a.timestamp_raw,a.result_json,m.line_user_id AS subject FROM operation_audit a LEFT JOIN members m ON m.member_id=a.actor_member_id WHERE a.target_id='"+practiceId+"' AND a.rowid>"+after+" AND (a.operation LIKE 'schedule.%' OR a.operation LIKE 'parking.%') ORDER BY a.rowid LIMIT 21");
 for(const x of current){if(verifyCurrentAutoPublication(x,readLocks,auditKey))diag.currentAutoMatched++;else diag.currentAutoInvalid++;}
 const ledger=query(c,conf,"SELECT (SELECT COUNT(*) FROM practices WHERE practice_date='2026-11-28' AND enabled=1) AS retained,(SELECT COUNT(*) FROM ledger_rows WHERE kind='opening' AND balance_yen=1000 AND status='confirmed') AS opening,(SELECT COUNT(*) FROM (SELECT balance_yen, SUM(income_yen-expense_yen+CASE WHEN kind='opening' THEN balance_yen ELSE 0 END) OVER (ORDER BY ledger_date,CASE kind WHEN 'opening' THEN 0 WHEN 'practice' THEN 1 WHEN 'reimbursement' THEN 2 ELSE 3 END,row_id) AS calculated FROM ledger_rows) WHERE balance_yen<>calculated) AS mismatch");
 if(ledger.length!==1||ledger[0].retained!==1||ledger[0].opening!==1||ledger[0].mismatch!==0)stop('SCHEDULE_LEDGER_WITNESS_FAILED');
 console.log('ZS_APP_STAGE_SCHEDULE_ACCEPTANCE_DIAG: '+JSON.stringify(diag));
 // 11/28 collection incident: aggregate, read-only classifications; no names, IDs or monetary values in logs.
 const collectionDiag=query(c,conf,"SELECT COUNT(*) AS targetRows,COALESCE(SUM(CASE WHEN l.status='open' THEN 1 ELSE 0 END),0) AS openRows,COALESCE(SUM(CASE WHEN l.adjustment_yen<0 THEN 1 ELSE 0 END),0) AS negativeAdjustmentRows,COALESCE(SUM(CASE WHEN EXISTS(SELECT 1 FROM ledger_rows z WHERE z.kind<>'opening' AND z.status='confirmed' AND (z.ledger_date>l.ledger_date OR (z.ledger_date=l.ledger_date AND (z.kind IN ('reimbursement','other') OR (z.kind='practice' AND z.row_id>l.row_id))))) THEN 1 ELSE 0 END),0) AS laterConfirmedRows,COALESCE(SUM(CASE WHEN EXISTS(SELECT 1 FROM practices p2 JOIN ledger_rows l2 ON l2.practice_id=p2.practice_id AND l2.kind='practice' WHERE p2.practice_id=(SELECT p3.practice_id FROM practices p3 WHERE p3.enabled=1 AND p3.practice_date<p.practice_date ORDER BY p3.practice_date DESC,p3.practice_id DESC LIMIT 1) AND l2.status<>'confirmed') THEN 1 ELSE 0 END),0) AS priorUnconfirmedRows,COALESCE(SUM((SELECT COUNT(*) FROM attendances a WHERE a.practice_id=p.practice_id AND a.attending=1)),0) AS attending,COALESCE(SUM((SELECT COUNT(*) FROM payments y WHERE y.practice_id=p.practice_id AND y.completed=1)),0) AS completed FROM practices p JOIN ledger_rows l ON l.row_id='P-'||p.practice_id AND l.practice_id=p.practice_id AND l.kind='practice' WHERE p.enabled=1 AND p.practice_date='2026-11-28'");
 console.log('ZS_APP_STAGE_COLLECTION_DIAG: '+JSON.stringify(collectionDiag[0]));
 console.log('ZS_APP_STAGE_READ_ONLY_INSPECTION: archive SHA/delete receipt and live ledger verified; inspection performed no writes');
 return diag;
}
function developerRecoveryMode(flag,actual,old,full){
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 if(flag===false&&same(actual,old))return 'enable-developer';
 if(flag===true&&same(actual,full))return 'inspect-developer';
 stop('DEVELOPER_RECOVERY_PARTIAL_OR_UNKNOWN');
}
async function main(){
 let mode=process.argv[2];manual(process.env,mode);const receiptManagementRequested=activationRequest(process.env,mode),receiptRecoveryRequested=recoveryActivationRequest(process.env,mode),receiptCloseRequested=closeActivationRequest(process.env,mode),financeRecoveryRequested=financeDeployment.financeActivationRequest(process.env,mode),optionalReceiptRequested=optionalDeployment.optionalActivationRequest(process.env,mode);const c=readConfig(process.env);
 const lastAccessRequested=lastAccessDeploy.activationRequested(process.env,mode,cp.execFileSync('git',['cat-file','-p','HEAD'],{cwd:ROOT,encoding:'utf8',timeout:15000,maxBuffer:65536}));
 const assertLastAccessMain=()=>{const latest=cp.execFileSync('git',['ls-remote','origin','refs/heads/main'],{cwd:ROOT,encoding:'utf8',timeout:15000,maxBuffer:65536}).trim().split(/\s+/);if(latest.length!==2||latest[0]!==process.env.GITHUB_SHA||latest[1]!=='refs/heads/main')stop('LAST_ACCESS_MAIN_CHANGED');};
 if(lastAccessRequested){assertLastAccessMain();await lastAccessDeploy.requireQuota(c,process.env.ZS_APP_STAGE_ANALYTICS_TOKEN);}
 const menuRename=richMenu.renameRequest(process.env,mode);
 const attendanceRename=richMenu.attendanceRenameRequest(process.env,mode,process.env.ZS_APP_STAGE_ATTENDANCE_MENU_V12?cp.execFileSync('git',['cat-file','-p',process.env.GITHUB_SHA],{cwd:ROOT,encoding:'utf8',timeout:15000,maxBuffer:65536}):'');
 const entryRev4Menu=richMenu.entryRev4MenuRequest(process.env,mode,process.env.ZS_APP_STAGE_ENTRY_REV4_MENU?cp.execFileSync('git',['cat-file','-p',process.env.GITHUB_SHA],{cwd:ROOT,encoding:'utf8',timeout:15000,maxBuffer:65536}):'');
 const assertRev4MenuMain=()=>{const latest=cp.execFileSync('git',['ls-remote','origin','refs/heads/main'],{cwd:ROOT,encoding:'utf8',timeout:15000,maxBuffer:65536}).trim().split(/\s+/);if(latest.length!==2||latest[0]!==process.env.GITHUB_SHA||latest[1]!=='refs/heads/main')stop('ENTRY_REV4_MENU_MAIN_CHANGED');};
 const entryRev4Sync=richMenu.entryRev4SyncRequest(process.env,mode,process.env.ZS_APP_STAGE_ENTRY_REV4_SYNC?cp.execFileSync('git',['cat-file','-p',process.env.GITHUB_SHA],{cwd:ROOT,encoding:'utf8',timeout:15000,maxBuffer:65536}):'');
 if(entryRev4Menu||entryRev4Sync)assertRev4MenuMain();
 if(entryRev4Sync){await richMenu.verifyRev4PreparationRun(process.env.GH_TOKEN);c.entryRev4Sync=true;c.assertEntryRev4SyncMain=assertRev4MenuMain;}
 const entryBenefitsApproval=entryDeployment.entryBenefitsInitialRequest(process.env,mode,process.env.ZS_APP_STAGE_ENTRY_BENEFITS_INITIAL?cp.execFileSync('git',['cat-file','-p',process.env.GITHUB_SHA],{cwd:ROOT,encoding:'utf8',timeout:15000,maxBuffer:65536}):'');
 if(entryBenefitsApproval){
  c.assertEntryBenefitsMain=assertRev4MenuMain;
  c.assertEntryBenefitsWindow=()=>{const at=new Date().toISOString();if(at<entryBenefitsApproval.notBefore||at>=entryBenefitsApproval.expires||at>=entryBenefitsApproval.from)stop('ENTRY_BENEFITS_WINDOW');};
  c.assertEntryBenefitsMain();c.assertEntryBenefitsWindow();
 }
 const entryUpgradeRequested=entryStageUpgrade.requested(process.env,mode);
 const quotaPolicy=require('./d1-quota-preflight.cjs');
 const v9Readback=process.env.ZS_APP_STAGE_ENTRY_HEADROOM===quotaPolicy.V9_READBACK_MARKER&&quotaPolicy.v9ReadbackRequested(process.env,mode,cp.execFileSync('git',['cat-file','-p',process.env.GITHUB_SHA],{cwd:ROOT,encoding:'utf8',timeout:15000,maxBuffer:65536}));
 const postRecovery=v9Readback||process.env.ZS_APP_STAGE_ENTRY_HEADROOM===quotaPolicy.POST_UPLOAD_RECOVERY_MARKER&&quotaPolicy.postUploadRecoveryRequested(process.env,mode,cp.execFileSync('git',['cat-file','-p',process.env.GITHUB_SHA],{cwd:ROOT,encoding:'utf8',timeout:15000,maxBuffer:65536}));
 const repairDeploy=process.env.ZS_APP_STAGE_ENTRY_HEADROOM===quotaPolicy.REPAIR_DEPLOY_MARKER&&quotaPolicy.repairDeployRequested(process.env,mode,cp.execFileSync('git',['cat-file','-p',process.env.GITHUB_SHA],{cwd:ROOT,encoding:'utf8',timeout:15000,maxBuffer:65536}));
 if(repairDeploy){
  if(entryUpgradeRequested||receiptManagementRequested||receiptRecoveryRequested||receiptCloseRequested||financeRecoveryRequested||optionalReceiptRequested||menuRename||attendanceRename||entryRev4Menu||entryRev4Sync)stop('REPAIR_DEPLOY_SCOPE');
  c.repairDeploy=true;
  c.assertRepairMain=async()=>{const latest=cp.execFileSync('git',['ls-remote','origin','refs/heads/main'],{cwd:ROOT,encoding:'utf8',timeout:15000,maxBuffer:65536}).trim().split(/\s+/);if(latest.length!==2||latest[0]!==process.env.GITHUB_SHA||latest[1]!=='refs/heads/main')stop('REPAIR_DEPLOY_MAIN_CHANGED');};
 }
 if(postRecovery){if(entryUpgradeRequested||receiptManagementRequested||receiptRecoveryRequested||receiptCloseRequested||financeRecoveryRequested||optionalReceiptRequested||menuRename||attendanceRename||entryRev4Menu||entryRev4Sync)stop('POST_UPLOAD_RECOVERY_SCOPE');c.postUploadRecovery=true;}
 if(postRecovery||repairDeploy||quotaPolicy.ordinaryHeadroomRequested(process.env,mode,entryUpgradeRequested)){
  let quota;try{quota=await quotaPolicy.checkQuota({account:c.account,token:process.env.ZS_APP_STAGE_ANALYTICS_TOKEN});}catch{stop('ORDINARY_QUOTA_UNKNOWN');}
  c.entryOrdinaryHeadroomBudget=repairDeploy?quotaPolicy.createRepairDeployBudget(quota):v9Readback?quotaPolicy.createV9ReadbackBudget(quota):postRecovery?quotaPolicy.createPostUploadRecoveryBudget(quota):quotaPolicy.createOrdinaryHeadroomBudget(quota);
  console.log((repairDeploy?'ZS_APP_STAGE_REPAIR_DEPLOY_QUOTA: ':postRecovery?'ZS_APP_STAGE_POST_UPLOAD_RECOVERY_QUOTA: ':'ZS_APP_STAGE_ENTRY_ORDINARY_QUOTA: ')+JSON.stringify(quota));
 }
 const entryQuotaWitness=entryUpgradeRequested?entryStageUpgrade.parseQuotaWitness(cp.execFileSync('git',['show','-s','--format=%B',process.env.GITHUB_SHA],{cwd:ROOT,encoding:'utf8',timeout:15000,maxBuffer:65536})):null;
 if(entryUpgradeRequested){
  c.analyticsToken=process.env.ZS_APP_STAGE_ANALYTICS_TOKEN;
  const quota=await entryStageUpgrade.quotaForUpgrade(c,fetch,entryQuotaWitness);
  c.entryUpgradeBudget=entryStageUpgrade.createReadBudget(quota);
  console.log('ZS_APP_STAGE_ENTRY_UPGRADE_QUOTA: '+JSON.stringify(quota));
 }
 const approval=['enable-setup','advance-setup','provision-test','update-schedule','enable-liff','enable-schedule-complete','inspect-schedule-acceptance','enable-members','enable-guest','enable-receipt','enable-messaging','enable-rich-menu','upgrade-rich-menu','upgrade-rich-menu-v3','upgrade-rich-menu-v4','upgrade-participant-tall','enable-long-session','enable-developer','recover-developer','enable-developer-pin','recover-developer-pin','enable-developer-master','enable-notification-settings','provision-match-fixture','inspect-match-fixture'].includes(mode)?parseSetupApproval(process.env.ZS_APP_STAGE_SETUP_APPROVAL):null;
 await proveDb(c);
 const surface=await proveWorker(c,{fresh:mode==='deploy',allowCron:['update-schedule','inspect-schedule-acceptance','enable-members','enable-guest','enable-receipt','enable-messaging','enable-rich-menu','upgrade-rich-menu','upgrade-rich-menu-v3','upgrade-rich-menu-v4','upgrade-participant-tall','enable-long-session','enable-developer','recover-developer','enable-developer-pin','recover-developer-pin','enable-developer-master','enable-notification-settings','provision-match-fixture','inspect-match-fixture'].includes(mode)});
 const ordinaryCodeUpdate=!postRecovery&&!repairDeploy&&require('./ordinary-stage-recovery.cjs').ordinaryUpdateScopeAllowed(process.env,mode);
 // Fail closed on the DO target and complete namespace inventory before the
 // expensive ordinary DB witnesses. Reprove the same target before upload.
 let earlyEntryCompute=null;
 if(ordinaryCodeUpdate&&entryDeployment.entryStageCoreFromSurface(surface)){
  earlyEntryCompute=await require('./stage-entry-transfer-do-deployment.cjs').prepare(c,surface);
  console.log('ZS_APP_STAGE_ENTRY_TRANSFER_DO_PREFLIGHT: '+earlyEntryCompute.mode);
 }
 const entryUpgradePriorVersion=entryUpgradeRequested?entryStageUpgrade.activeVersion(await cf(c,c.workerToken,prefix+'/deployments')):null;
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-app-business-'));
 try{
  // One immutable generated snapshot for bundling and exact public-byte witnesses.
  // This is scoped to the current checked-out commit and deployment invocation.
  const nrDelivery=require('./app-native-build-assets.cjs').prepareBuildAssets(ROOT);
  const deploymentAssets=Object.freeze(require('./app-native-miniapp-menu-stage.cjs').stageMenuLegacy(nrDelivery.assets));
  if(nrDelivery.optimized)console.log('ZS_APP_STAGE_NR_DELIVERY_OPTIMIZED: '+JSON.stringify({count:80,width:240,height:240,beforeBytes:nrDelivery.beforeBytes,afterBytes:nrDelivery.afterBytes}));
  const conf=config(c,dir,deploymentAssets,nrDelivery.initialOverrides);
  if(mode!=='deploy')verifyGuardMetadata(sql=>query(c,conf,sql));
  if(mode==='recover-developer'){
   const liffId=liffIdFromSurface(c,surface),receiptUrl=receiptFromSurface(surface),flag=developerFromSurface(surface);
   if(liffId!=='2012771887-50YzlwL5'||c.messaging?.channel!=='2012782629'||!completeFromSurface(surface)||!memberFromSurface(surface)||!guestFromSurface(surface)||!receiptUrl||!longFromSurface(surface)||surface.cron.length!==1||surface.cron[0]!==CRON||!messaging.fromSurface(c,surface))stop('DEVELOPER_RECOVERY_SCOPE');
   assertBindings(c,surface,approval,liffId,true,true,true,receiptUrl,true,flag);
   const old=expectedSchema(true,true,true,true,true,false),full=expectedSchema(true,true,true,true,true,true);
   mode=developerRecoveryMode(flag,[objects(c,conf,'table'),objects(c,conf,'trigger')],[old.tables,old.triggers],[full.tables,full.triggers]);
   const schemaMode={scheduleState:true,liff:true,deletion:true,memberState:true,guestState:true,receiptState:true,longState:true,developerState:flag};
   if(verifySchema(c,conf,schemaMode)!=='ready')stop('DEVELOPER_RECOVERY_SETUP');
   verifyScheduleArchive(c,conf);await verifyReceiptState(c,conf);
   if(mode==='inspect-developer'){
    if(!await inspectDeveloper(c)||!await inspectLong(c,true)||!await inspectSchedule(c,fetch,true)||!await inspectLiff(c,liffId)||!await inspectMembers(c)||!await inspectParticipation(c)||!await inspectGuest(c,fetch,true)||!await inspectReceipt(c,fetch,true)||!await messaging.inspectGate(c,true))stop('DEVELOPER_RECOVERY_PUBLIC_WITNESS');
    const generated=deploymentAssets;
    for(const file of ['live.js','d1-live-transport.js','d1-developer-enroll.js','match.js']){
     const source=generated[file];if(typeof source!=='string')stop('DEVELOPER_RECOVERY_ASSET');const hash=crypto.createHash('sha256').update(source).digest('hex');
     const res=await fetch(c.origin+'/d1-app/liff/'+file+'?v='+hash,{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)});
     if(res.status!==200||res.redirected||await res.text()!==source)stop('DEVELOPER_RECOVERY_ASSET');
    }
    const pending=query(c,conf,"SELECT COUNT(*) AS n FROM app_developer_accounts WHERE phrase_hash IS NULL AND elevated=0 AND role_version=0");
    if(pending.length!==1||pending[0].n!==1)stop('DEVELOPER_RECOVERY_ENROLLMENT_NOT_PENDING');
    await proveDb(c);const current=await proveWorker(c,{fresh:false,allowCron:true});assertBindings(c,current,approval,liffId,true,true,true,receiptUrl,true,true);
    if(current.cron.length!==1||current.cron[0]!==CRON||verifySchema(c,conf,schemaMode)!=='ready')stop('DEVELOPER_RECOVERY_CHANGED');
    console.log('ZS_APP_STAGE_DEVELOPER_READY: existing exact schema, flag, pending enrollment and assets verified read-only; no repeat DDL or upload');return;
   }
   console.log('ZS_APP_STAGE_DEVELOPER_RECOVERY_ABSENT: exact old schema and absent flag; original activation preflight follows');
  }
  if(mode==='inspect-match-fixture'||mode==='provision-match-fixture'){
   const liffId=liffIdFromSurface(c,surface),receiptUrl=receiptFromSurface(surface);
   if(!liffId||!completeFromSurface(surface)||!memberFromSurface(surface)||!guestFromSurface(surface)||!receiptUrl)stop('MATCH_FIXTURE_SCOPE');
   const schemaMode={scheduleState:true,liff:true,deletion:true,memberState:true,guestState:true,receiptState:true};
   assertBindings(c,surface,approval,liffId,true,true,true,receiptUrl);
   if(mode==='inspect-match-fixture'){
    const state=matchFixture.inspect(sql=>query(c,conf,sql),c.seed);
    console.log('ZS_APP_STAGE_MATCH_FIXTURE_READ_ONLY: '+state+'; no mutation');
    console.log('ZS_APP_STAGE_MATCH_FIXTURE_SCHEMA_CHECK');
    if(verifySchema(c,conf,schemaMode)!=='ready')stop('MATCH_FIXTURE_SETUP');
    console.log('ZS_APP_STAGE_MATCH_FIXTURE_ARCHIVE_CHECK');
    verifyScheduleArchive(c,conf);await verifyReceiptState(c,conf);
    console.log('ZS_APP_STAGE_MATCH_FIXTURE_INSPECT_PASS');return;
   }
   console.log('ZS_APP_STAGE_MATCH_FIXTURE_PREFLIGHT');
   if(verifySchema(c,conf,schemaMode)!=='ready')stop('MATCH_FIXTURE_SETUP');
   verifyScheduleArchive(c,conf);await verifyReceiptState(c,conf);
   console.log('ZS_APP_STAGE_MATCH_FIXTURE_BATCH_BEGIN');
   const result=await matchFixture.provision(c,sql=>query(c,conf,sql));
   console.log('ZS_APP_STAGE_MATCH_FIXTURE_BATCH_ACK');
   if(verifySchema(c,conf,schemaMode)!=='ready')stop('MATCH_FIXTURE_POSTCHECK');
   verifyScheduleArchive(c,conf);await verifyReceiptState(c,conf);
   console.log('ZS_APP_STAGE_MATCH_FIXTURE_PENDING: '+JSON.stringify(result)+'; no LINE impersonation, no member or balance changes; standard Cron publication and admin approvals required');
   return;
  }
  if(mode==='inspect-schedule-acceptance'){
   const liffId=liffIdFromSurface(c,surface);
   if(!liffId||!completeFromSurface(surface))stop('SCHEDULE_ACTIVATION_SCOPE');
   assertBindings(c,surface,approval,liffId,true);
   if(verifySchema(c,conf,{scheduleState:true,liff:true,deletion:true})!=='ready')stop('SCHEDULE_SETUP_NOT_READY');
   inspectScheduleAcceptance(c,conf);
   return;
  }
  if(mode==='deploy'){
   if(objects(c,conf,'table').length!==0||objects(c,conf,'trigger').length!==0)stop('D1_NOT_FRESH');
   // Local bundle before the first remote mutation.
   const out=path.join(dir,'bundle');
   cli(c,c.workerToken,['deploy','--dry-run','--config',conf,'--outdir',out]);
   const modules=fs.readdirSync(out,{withFileTypes:true}).filter(x=>/\.(m?js)$/.test(x.name));
   if(modules.length!==1||!modules[0].isFile())stop('BUNDLE_NOT_SINGLE_MODULE');
   const bundle=fs.readFileSync(path.join(out,modules[0].name),'utf8');
   await proveDb(c);await proveWorker(c,{fresh:true});
   if(objects(c,conf,'table').length!==0||objects(c,conf,'trigger').length!==0)stop('D1_NOT_FRESH');
   console.log('ZS_APP_STAGE_PREFLIGHT_PASS: exact new resources, empty D1, local bundle');
   const file=path.join(dir,'schema.sql');fs.writeFileSync(file,schemaText());
   cli(c,c.d1Token,['d1','execute','APP_NATIVE_BFF_DB','--remote','--config',conf,'--file',file,'--yes']);
   verifySchema(c,conf,{initial:true});
   verifyGuardMetadata(sql=>query(c,conf,sql));
   console.log('ZS_APP_STAGE_SCHEMA_PASS: all expected schema, no business or auth rows');
   await proveWorker(c,{fresh:true});
   await upload(c,bundle);
   console.log('ZS_APP_STAGE_UPLOAD_ACK: dedicated Worker only');
  }
  if(mode==='enable-liff'){
   if(liffIdFromSurface(c,surface)!==null)stop('LIFF_ALREADY_ENABLED_READ_ONLY_REVIEW');
   assertBindings(c,surface,approval);
   if(verifySchema(c,conf,{scheduleState:true})!=='ready')stop('LIFF_SETUP_NOT_READY');
   const out=path.join(dir,'bundle');cli(c,c.workerToken,['deploy','--dry-run','--config',conf,'--outdir',out]);
   const modules=fs.readdirSync(out,{withFileTypes:true}).filter(x=>/\.(m?js)$/.test(x.name));if(modules.length!==1||!modules[0].isFile())stop('BUNDLE_NOT_SINGLE_MODULE');
   const bundle=fs.readFileSync(path.join(out,modules[0].name),'utf8');
   await proveDb(c);assertBindings(c,await proveWorker(c,{fresh:false}),approval);
   if(verifySchema(c,conf,{scheduleState:true})!=='ready')stop('LIFF_SETUP_CHANGED');
   const id=await ensureLiff(c);
   console.log('ZS_APP_STAGE_LIFF_INVENTORY_OK');
   await proveDb(c);assertBindings(c,await proveWorker(c,{fresh:false}),approval);
   if(verifySchema(c,conf,{scheduleState:true})!=='ready')stop('LIFF_SETUP_CHANGED');
   cli(c,c.d1Token,['d1','execute','APP_NATIVE_BFF_DB','--remote','--config',conf,'--file',path.join(ROOT,LIFF_SCHEMA),'--yes']);
   if(verifySchema(c,conf,{scheduleState:true,liff:true})!=='ready')stop('LIFF_SCHEMA_CHANGED');
   const empty=query(c,conf,'SELECT (SELECT COUNT(*) FROM app_liff_challenges)+(SELECT COUNT(*) FROM app_liff_sessions) AS n');
   if(empty.length!==1||empty[0].n!==0)stop('LIFF_AUTH_NOT_EMPTY');
   console.log('ZS_APP_STAGE_LIFF_SCHEMA_OK: two empty auth tables');
   assertBindings(c,await proveWorker(c,{fresh:false}),approval);
   await upload(c,bundle,fetch,{preserve:true,liffId:id});
   assertBindings(c,await proveWorker(c,{fresh:false}),approval,id);
   if(verifySchema(c,conf,{scheduleState:true,liff:true})!=='ready')stop('LIFF_SETUP_CHANGED');
   for(let i=0;i<6;i++){if(i)await new Promise(resolve=>setTimeout(resolve,5000));if(await inspectSchedule(c)&&await inspectLiff(c,id)){console.log('ZS_APP_STAGE_LIFF_READY: dedicated LIFF, two auth tables, existing business preserved, unauthenticated home refused; LINE device login not tested');console.log('ZS_APP_STAGE_LIFF_URL=https://liff.line.me/'+id);return;}}
   stop('LIFF_PUBLIC_WITNESS_FAILED');
  }
  if(mode==='enable-schedule-complete'){
   const liffId=liffIdFromSurface(c,surface);
   if(!liffId||completeFromSurface(surface))stop('SCHEDULE_ACTIVATION_SCOPE');
   assertBindings(c,surface,approval,liffId);
   const beforeMode={scheduleState:true,liff:true},afterMode={...beforeMode,deletion:true};
   if(verifySchema(c,conf,beforeMode)!=='ready')stop('SCHEDULE_SETUP_NOT_READY');
   const before=businessSnapshot(c,conf);
   const out=path.join(dir,'bundle');cli(c,c.workerToken,['deploy','--dry-run','--config',conf,'--outdir',out]);
   const modules=fs.readdirSync(out,{withFileTypes:true}).filter(x=>/\.(m?js)$/.test(x.name));if(modules.length!==1||!modules[0].isFile())stop('BUNDLE_NOT_SINGLE_MODULE');
   await proveDb(c);assertBindings(c,await proveWorker(c,{fresh:false}),approval,liffId);
   if(verifySchema(c,conf,beforeMode)!=='ready'||businessSnapshot(c,conf)!==before)stop('SCHEDULE_SETUP_CHANGED');
   cli(c,c.d1Token,['d1','execute','APP_NATIVE_BFF_DB','--remote','--config',conf,'--file',path.join(ROOT,DELETE_SCHEMA),'--yes']);
   if(verifySchema(c,conf,afterMode)!=='ready'||businessSnapshot(c,conf)!==before)stop('SCHEDULE_DELETE_SCHEMA_UNKNOWN');
   console.log('ZS_APP_STAGE_DELETE_SCHEMA_READY: six triggers, business snapshot unchanged');
   assertBindings(c,await proveWorker(c,{fresh:false}),approval,liffId);
   await upload(c,fs.readFileSync(path.join(out,modules[0].name),'utf8'),fetch,{preserve:true,complete:true});
   assertBindings(c,await proveWorker(c,{fresh:false}),approval,liffId,true);
   if(verifySchema(c,conf,afterMode)!=='ready'||businessSnapshot(c,conf)!==before)stop('SCHEDULE_SETUP_CHANGED');
   let ready=false;for(let i=0;i<6;i++){if(i)await new Promise(resolve=>setTimeout(resolve,5000));if(await inspectSchedule(c,fetch,true)&&await inspectLiff(c,liffId)){ready=true;break;}}
   if(!ready)stop('SCHEDULE_DELETE_PUBLIC_WITNESS_FAILED');
   console.log('ZS_APP_STAGE_DELETE_READY: authenticated route only; LIFF and business state preserved, no deletion performed');
   await registerCron(c);
   const after=await proveWorker(c,{fresh:false,allowCron:true});
   if(!completeFromSurface(after))stop('CRON_WITNESS_FAILED');
   assertBindings(c,after,approval,liffId,true);
   if(verifySchema(c,conf,afterMode)!=='ready')stop('SCHEDULE_SETUP_CHANGED');
   console.log('ZS_APP_STAGE_CRON_READY: exact daily 00:00 JST schedule registered; actual tick and authenticated deletion not yet witnessed');
   return;
  }
  if(mode==='enable-members'){
   const liffId=liffIdFromSurface(c,surface);
   if(!liffId||!completeFromSurface(surface)||memberFromSurface(surface))stop('MEMBER_ACTIVATION_SCOPE');
   assertBindings(c,surface,approval,liffId,true);
   const beforeMode={scheduleState:true,liff:true,deletion:true},afterMode={...beforeMode,memberState:true};
   if(verifySchema(c,conf,beforeMode)!=='ready')stop('MEMBER_SETUP_NOT_READY');
   verifyScheduleArchive(c,conf);
   const snapshot=()=>JSON.stringify([businessSnapshot(c,conf),query(c,conf,"SELECT member_id,display_name,name_kana,line_user_id,active,is_admin FROM members ORDER BY member_id")]);
   const before=snapshot(),out=path.join(dir,'bundle');cli(c,c.workerToken,['deploy','--dry-run','--config',conf,'--outdir',out]);
   const modules=fs.readdirSync(out,{withFileTypes:true}).filter(x=>/\.(m?js)$/.test(x.name));if(modules.length!==1||!modules[0].isFile())stop('BUNDLE_NOT_SINGLE_MODULE');
   await proveDb(c);const prior=await proveWorker(c,{fresh:false,allowCron:true});
   if(!completeFromSurface(prior)||memberFromSurface(prior))stop('MEMBER_SURFACE_CHANGED');assertBindings(c,prior,approval,liffId,true);
   if(verifySchema(c,conf,beforeMode)!=='ready'||snapshot()!==before)stop('MEMBER_SETUP_CHANGED');
   cli(c,c.d1Token,['d1','execute','APP_NATIVE_BFF_DB','--remote','--config',conf,'--file',path.join(ROOT,MEMBER_SCHEMA),'--yes']);
   if(verifySchema(c,conf,afterMode)!=='ready'||snapshot()!==before)stop('MEMBER_SCHEMA_OR_BUSINESS_UNKNOWN');
   console.log('ZS_APP_STAGE_MEMBER_SCHEMA_READY: two session columns, two indexes, seven triggers; existing business unchanged');
   const preUpload=await proveWorker(c,{fresh:false,allowCron:true});
   if(!completeFromSurface(preUpload)||memberFromSurface(preUpload))stop('MEMBER_SURFACE_CHANGED');assertBindings(c,preUpload,approval,liffId,true);
   await upload(c,fs.readFileSync(path.join(out,modules[0].name),'utf8'),fetch,{preserve:true,enableMembers:true});
   const after=await proveWorker(c,{fresh:false,allowCron:true});
   if(!memberFromSurface(after))stop('MEMBER_SURFACE_CHANGED');assertBindings(c,after,approval,liffId,true,true);
   if(verifySchema(c,conf,afterMode)!=='ready'||snapshot()!==before)stop('MEMBER_SETUP_CHANGED');
   for(let i=0;i<6;i++){if(i)await new Promise(resolve=>setTimeout(resolve,5000));if(await inspectSchedule(c,fetch,true)&&await inspectLiff(c,liffId)&&await inspectMembers(c)){console.log('ZS_APP_STAGE_MEMBER_READY: registration and member APIs deny unauthenticated access; existing data unchanged; actual LINE member lifecycle not tested');return;}}
   stop('MEMBER_PUBLIC_WITNESS_FAILED');
  }
  if(mode==='enable-guest'){
   const liffId=liffIdFromSurface(c,surface);
   if(!liffId||!memberFromSurface(surface)||guestFromSurface(surface))stop('GUEST_ACTIVATION_SCOPE');
   assertBindings(c,surface,approval,liffId,true,true,false);
   const beforeMode={scheduleState:true,liff:true,deletion:true,memberState:true,guestState:false},afterMode={...beforeMode,guestState:true};
   if(verifySchema(c,conf,beforeMode)!=='ready')stop('GUEST_SETUP_NOT_READY');
   verifyScheduleArchive(c,conf);
   const before=businessSnapshot(c,conf);
   const out=path.join(dir,'bundle');cli(c,c.workerToken,['deploy','--dry-run','--config',conf,'--outdir',out]);
   const modules=fs.readdirSync(out,{withFileTypes:true}).filter(x=>/\.(m?js)$/.test(x.name));if(modules.length!==1||!modules[0].isFile())stop('BUNDLE_NOT_SINGLE_MODULE');
   await proveDb(c);const prior=await proveWorker(c,{fresh:false,allowCron:true});
   if(!memberFromSurface(prior)||guestFromSurface(prior))stop('GUEST_SURFACE_CHANGED');
   assertBindings(c,prior,approval,liffId,true,true,false);
   if(verifySchema(c,conf,beforeMode)!=='ready'||businessSnapshot(c,conf)!==before)stop('GUEST_SETUP_CHANGED');
   // Existing guest_links schema. No DDL, DML, LIFF, secret or Cron changes.
   await upload(c,fs.readFileSync(path.join(out,modules[0].name),'utf8'),fetch,{preserve:true,enableGuest:true});
   const after=await proveWorker(c,{fresh:false,allowCron:true});
   if(!guestFromSurface(after))stop('GUEST_SURFACE_CHANGED');
   assertBindings(c,after,approval,liffId,true,true,true);
   if(verifySchema(c,conf,afterMode)!=='ready'||businessSnapshot(c,conf)!==before)stop('GUEST_SETUP_CHANGED');
   for(let i=0;i<6;i++){if(i)await new Promise(resolve=>setTimeout(resolve,5000));if(await inspectSchedule(c,fetch,true)&&await inspectLiff(c,liffId)&&await inspectMembers(c)&&await inspectParticipation(c)&&await inspectGuest(c,fetch,true)){console.log('ZS_APP_STAGE_GUEST_READY: public guest shell, invalid token and unauthenticated mutation refused; no valid link issued and no business rows changed');return;}}
   stop('GUEST_PUBLIC_WITNESS_FAILED');
  }
  if(mode==='enable-receipt'){
   const liffId=liffIdFromSurface(c,surface);
   if(!liffId||!completeFromSurface(surface)||!memberFromSurface(surface)||!guestFromSurface(surface)||receiptFromSurface(surface))stop('RECEIPT_ACTIVATION_SCOPE');
   assertBindings(c,surface,approval,liffId,true,true,true);
   const beforeMode={scheduleState:true,liff:true,deletion:true,memberState:true,guestState:true},afterMode={...beforeMode,receiptState:true};
   if(verifySchema(c,conf,beforeMode)!=='ready')stop('RECEIPT_SETUP_NOT_READY');
   verifyScheduleArchive(c,conf);
   const before=businessSnapshot(c,conf),url=openReceiptCapsule(c.seed,process.env.ZS_APP_STAGE_RECEIPT_CAPSULE);
   const store=await receiptStore(c,url);
   // First inspect the owner-authorized helper. The initialization is
   // idempotent for this exact committed key; no file writes are allowed here.
   let ready=false;try{ready=(await store.probe()).ready===true;}catch{}
   if(!ready){try{if((await store.bootstrap()).ready!==true)stop('RECEIPT_BOOTSTRAP_REJECTED');}catch{stop('RECEIPT_BOOTSTRAP_UNKNOWN_OR_DENIED');}}
   try{if((await store.probe()).ready!==true)stop('RECEIPT_PROBE_FAILED');}catch{stop('RECEIPT_PROBE_FAILED');}
   console.log('ZS_APP_STAGE_RECEIPT_STORE_READY: authenticated dedicated GAS, fixed folder/ACL verified; no file written');
   const out=path.join(dir,'bundle');cli(c,c.workerToken,['deploy','--dry-run','--config',conf,'--outdir',out]);
   const modules=fs.readdirSync(out,{withFileTypes:true}).filter(x=>/\.(m?js)$/.test(x.name));if(modules.length!==1||!modules[0].isFile())stop('BUNDLE_NOT_SINGLE_MODULE');
   await proveDb(c);const prior=await proveWorker(c,{fresh:false,allowCron:true});
   assertBindings(c,prior,approval,liffId,true,true,true);
   if(verifySchema(c,conf,beforeMode)!=='ready'||businessSnapshot(c,conf)!==before)stop('RECEIPT_SETUP_CHANGED');
   cli(c,c.d1Token,['d1','execute','APP_NATIVE_BFF_DB','--remote','--config',conf,'--file',path.join(ROOT,RECEIPT_SCHEMA),'--yes']);
   if(verifySchema(c,conf,afterMode)!=='ready'||businessSnapshot(c,conf)!==before)stop('RECEIPT_SCHEMA_OR_BUSINESS_UNKNOWN');
   await verifyReceiptState(c,conf);
   console.log('ZS_APP_STAGE_RECEIPT_SCHEMA_READY: six exact triggers, existing business snapshot unchanged');
   assertBindings(c,await proveWorker(c,{fresh:false,allowCron:true}),approval,liffId,true,true,true);
   await upload(c,fs.readFileSync(path.join(out,modules[0].name),'utf8'),fetch,{preserve:true,receiptUrl:url});
   const after=await proveWorker(c,{fresh:false,allowCron:true});
   if(receiptFromSurface(after)!==url)stop('RECEIPT_SURFACE_CHANGED');
   assertBindings(c,after,approval,liffId,true,true,true,url);
   if(verifySchema(c,conf,afterMode)!=='ready'||businessSnapshot(c,conf)!==before)stop('RECEIPT_SETUP_CHANGED');
   await verifyReceiptState(c,conf);
   for(let i=0;i<6;i++){if(i)await new Promise(resolve=>setTimeout(resolve,5000));if(await inspectSchedule(c,fetch,true)&&await inspectLiff(c,liffId)&&await inspectMembers(c)&&await inspectParticipation(c)&&await inspectGuest(c,fetch,true)&&await inspectReceipt(c,fetch,true)){console.log('ZS_APP_STAGE_RECEIPT_READY: authenticated routes only; actual user upload/read not yet tested');return;}}
   stop('RECEIPT_PUBLIC_WITNESS_FAILED');
  }
  if(mode==='update-schedule'||mode==='enable-messaging'||mode==='enable-rich-menu'||mode==='upgrade-rich-menu'||mode==='upgrade-rich-menu-v3'||mode==='upgrade-rich-menu-v4'||mode==='upgrade-participant-tall'||mode==='enable-long-session'||mode==='enable-developer'||mode==='enable-developer-pin'||mode==='recover-developer-pin'||mode==='enable-developer-master'||mode==='enable-notification-settings'){
   const liffId=liffIdFromSurface(c,surface),complete=completeFromSurface(surface),memberState=memberFromSurface(surface),guestState=guestFromSurface(surface),receiptUrl=receiptFromSurface(surface),longState=longFromSurface(surface),longActivating=mode==='enable-long-session',developerState=developerFromSurface(surface),developerActivating=mode==='enable-developer',pinState=pinFromSurface(surface),pinActivating=mode==='enable-developer-pin',pinRecovering=mode==='recover-developer-pin',pinInspecting=pinRecovering&&pinState,pinResuming=pinRecovering&&!pinState,masterState=masterFromSurface(surface),masterActivating=mode==='enable-developer-master',notificationState=notificationFromSurface(surface),notificationActivating=mode==='enable-notification-settings',tournamentState=tournamentFromSurface(surface),tournamentRequested=process.env.ZS_APP_STAGE_TOURNAMENT_ACTIVATION==='20261126-tournament-approved',tournamentActivating=tournamentRequested&&!tournamentState,schemaMode={scheduleState:true,liff:!!liffId,deletion:complete,memberState,guestState,receiptState:!!receiptUrl,longState,developerState,pinState:pinState||pinRecovering,masterState,notificationState,tournamentState,smashReadState:smashReadFromSurface(surface),smashStoreState:smashStoreFromSurface(surface),smashExtraState:smashExtraFromSurface(surface),smashMutationState:smashMutationFromSurface(surface),smashManagedState:smashManagedFromSurface(surface),smashSamplesState:smashSamplesFromSurface(surface),notificationValidationState:notificationValidationFromSurface(surface),notificationFollowState:notificationFollowFromSurface(surface)};
   const entryBenefitState=JSON.stringify(entryDeployment.entryStageBenefitsStateFromSurface(surface)),entryState=entryDeployment.entryStageCoreFromSurface(surface),entryRequested=entryDeployment.entryCoreRequest(process.env.ZS_APP_STAGE_ENTRY_CORE,process.env.GITHUB_EVENT_NAME,process.env.GITHUB_RUN_ATTEMPT,process.env.GITHUB_REF,mode);
   schemaMode.entryState=entryState;
   const entryMenuState=entryMenuSteadyState(surface);
   const lastAccessState=lastAccessDeploy.fromSurface(surface);schemaMode.lastAccessState=lastAccessState;
   if(lastAccessRequested&&(lastAccessState||!complete||!memberState||!guestState||!receiptUrl||!longState||!developerState||!masterState||!entryState||!notificationCronPair(surface.cron)||liffId!=='2012771887-50YzlwL5'||!ENTRY_RELEASE_PAUSED))stop('LAST_ACCESS_ACTIVATION_SCOPE');
   if(entryUpgradeRequested){if(!entryState)stop('ENTRY_UPGRADE_NOT_INSTALLED');schemaMode.entryVersion='legacy';}
   else if(entryState){const observed=entryDeployment.entrySchemaState(sql=>query(c,conf,sql));if(!['current','capacity','capacity-upload'].includes(observed))stop('ENTRY_SCHEMA_UNEXPECTED');schemaMode.entryVersion=observed;}
    // The former first-install approval does not authorize the four new migrations.
    if(entryRequested)stop('ENTRY_UPGRADE_REQUIRES_SEPARATE_APPROVAL');
   const applicationNoticeState=notificationApplicationFromSurface(surface),applicationNoticeRequested=notificationApplicationRequest(process.env.ZS_APP_STAGE_APPLICATION_NOTICE,process.env.GITHUB_EVENT_NAME,process.env.GITHUB_RUN_ATTEMPT);
   if(applicationNoticeRequested&&(mode!=='update-schedule'||applicationNoticeState||schemaMode.notificationValidationState||!notificationState||!complete||!memberState||!guestState||!receiptUrl||!masterState||liffId!=='2012771887-50YzlwL5'||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'||surface.cron.length!==1||surface.cron[0]!==CRON||!messaging.fromSurface(c,surface)))stop('APPLICATION_NOTICE_ACTIVATION_SCOPE');
   const notificationFollowState=schemaMode.notificationFollowState,notificationFollowRequested=notificationFollowRequest(process.env.ZS_APP_STAGE_NOTIFICATION_FOLLOW,process.env.GITHUB_EVENT_NAME,process.env.GITHUB_RUN_ATTEMPT);
   if(notificationFollowState&&!stageNotificationCronSurface(surface))stop('NOTIFICATION_FOLLOW_PARTIAL_NO_RETRY');
   const notificationRequested=notificationValidationRequest(process.env.ZS_APP_STAGE_NOTIFICATION_VALIDATION,process.env.GITHUB_EVENT_NAME,process.env.GITHUB_RUN_ATTEMPT);
   if(notificationRequested&&(applicationNoticeRequested||applicationNoticeState||mode!=='update-schedule'||schemaMode.notificationValidationState||!schemaMode.smashMutationState||!notificationState||!complete||!memberState||!guestState||!receiptUrl||!masterState||liffId!=='2012771887-50YzlwL5'||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'||surface.cron.length!==1||surface.cron[0]!==CRON||Date.now()>=Date.parse('2026-11-27T14:30:00Z')))stop('NOTIFICATION_VALIDATION_ACTIVATION_SCOPE');
   if(schemaMode.notificationValidationState&&(!notificationCronPair(surface.cron)||notificationFixtureInspect(sql=>query(c,conf,sql),c.seed)==='absent'))stop('NOTIFICATION_VALIDATION_PARTIAL_NO_RETRY');
   const smashReadState=schemaMode.smashReadState,smashReadRequested=process.env.ZS_APP_STAGE_SMASH_READ_ACTIVATION==='20261126-smash-read-approved',smashReadActivating=smashReadRequested&&!smashReadState;
   if(smashReadRequested&&(mode!=='update-schedule'||process.env.GITHUB_EVENT_NAME!=='push'||tournamentActivating||!tournamentState||!notificationState||!masterState||!pinState||!longState||!complete||!memberState||!guestState||!receiptUrl||surface.cron.length!==1||surface.cron[0]!==CRON||liffId!=='2012771887-50YzlwL5'||c.messaging?.channel!=='2012782629'||!messaging.fromSurface(c,surface)))stop('SMASH_READ_ACTIVATION_SCOPE');
   const smashStoreState=schemaMode.smashStoreState,smashStoreRequested=process.env.ZS_APP_STAGE_SMASH_STORE_PREVIEW==='20261126-smash-preview-approved',smashStoreActivating=smashStoreRequested&&!smashStoreState;
   if(smashStoreRequested&&(mode!=='update-schedule'||process.env.GITHUB_EVENT_NAME!=='push'||!smashReadState||smashReadActivating||tournamentActivating||!tournamentState||!notificationState||!masterState||!pinState||!longState||!complete||!memberState||!guestState||!receiptUrl||surface.cron.length!==1||surface.cron[0]!==CRON||liffId!=='2012771887-50YzlwL5'||c.messaging?.channel!=='2012782629'||!messaging.fromSurface(c,surface)))stop('SMASH_STORE_ACTIVATION_SCOPE');
   const smashExtraState=schemaMode.smashExtraState,smashExtraRequested=process.env.ZS_APP_STAGE_SMASH_EXTRA_PREVIEW==='20261126-smash-extra-approved',smashExtraActivating=smashExtraRequested&&!smashExtraState;
   if(smashExtraRequested&&(mode!=='update-schedule'||process.env.GITHUB_EVENT_NAME!=='push'||!smashStoreState||smashStoreRequested||smashReadRequested||tournamentRequested||!tournamentState||!notificationState||!masterState||!pinState||!longState||!complete||!memberState||!guestState||!receiptUrl||surface.cron.length!==1||surface.cron[0]!==CRON||liffId!=='2012771887-50YzlwL5'||c.messaging?.channel!=='2012782629'||!messaging.fromSurface(c,surface)))stop('SMASH_EXTRA_ACTIVATION_SCOPE');
   const smashMutationRequested=smashMutationRequest(process.env.ZS_APP_STAGE_SMASH_VALIDATION,process.env.GITHUB_EVENT_NAME,process.env.GITHUB_RUN_ATTEMPT);
   if(smashMutationRequested&&(notificationRequested||mode!=='update-schedule'||schemaMode.smashMutationState||!smashExtraState||!smashStoreState||!smashReadState||smashExtraRequested||smashStoreRequested||smashReadRequested||tournamentRequested||!tournamentState||!notificationState||!masterState||!pinState||!longState||!complete||!memberState||!guestState||!receiptUrl||surface.cron.length!==1||surface.cron[0]!==CRON||liffId!=='2012771887-50YzlwL5'||c.messaging?.channel!=='2012782629'||!messaging.fromSurface(c,surface)))stop('SMASH_MUTATION_ACTIVATION_SCOPE');
   const smashManagedState=schemaMode.smashManagedState,smashManagedRequested=smashManagedRequest(process.env.ZS_APP_STAGE_SMASH_MANAGED,process.env.GITHUB_EVENT_NAME,process.env.GITHUB_RUN_ATTEMPT);
   if(smashManagedRequested&&(mode!=='update-schedule'||smashManagedState||!schemaMode.smashMutationState||!smashExtraState||notificationRequested||smashMutationRequested||smashExtraRequested||smashStoreRequested||smashReadRequested||tournamentRequested||!complete||!memberState||!guestState||!receiptUrl||!masterState||!pinState||!longState||!notificationState||!tournamentState||surface.cron.length!==1||surface.cron[0]!==CRON||liffId!=='2012771887-50YzlwL5'||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'||!messaging.fromSurface(c,surface)))stop('SMASH_MANAGED_ACTIVATION_SCOPE');
   const smashMemberPublicState=smashMemberPublicFromSurface(surface),smashMemberPublicRequested=smashMemberPublicRequest(process.env.ZS_APP_STAGE_SMASH_MEMBER_PUBLIC,process.env.GITHUB_EVENT_NAME,process.env.GITHUB_RUN_ATTEMPT);
   if(smashMemberPublicRequested&&(mode!=='update-schedule'||smashMemberPublicState||!smashManagedState||notificationRequested||smashManagedRequested||smashMutationRequested||smashExtraRequested||smashStoreRequested||smashReadRequested||tournamentRequested||!complete||!memberState||!guestState||!receiptUrl||!masterState||!pinState||!longState||!notificationState||!tournamentState||surface.cron.length!==1||surface.cron[0]!==CRON||liffId!=='2012771887-50YzlwL5'||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'||!messaging.fromSurface(c,surface)))stop('SMASH_MEMBER_PUBLIC_ACTIVATION_SCOPE');
   const smashMemberPublicAfter=smashMemberPublicState||smashMemberPublicRequested;
   const smashSamplesState=schemaMode.smashSamplesState,smashSamplesRequested=smashSamplesRequest(process.env.ZS_APP_STAGE_SMASH_SAMPLES,process.env.GITHUB_EVENT_NAME,process.env.GITHUB_RUN_ATTEMPT);
   if(smashSamplesRequested&&(mode!=='update-schedule'||smashSamplesState||!smashMemberPublicState||!smashManagedState||smashMemberPublicRequested||notificationRequested||smashManagedRequested||smashMutationRequested||smashExtraRequested||smashStoreRequested||smashReadRequested||tournamentRequested||!complete||!memberState||!guestState||!receiptUrl||!masterState||!pinState||!longState||!notificationState||!tournamentState||surface.cron.length!==1||surface.cron[0]!==CRON||liffId!=='2012771887-50YzlwL5'||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'||!messaging.fromSurface(c,surface)))stop('SMASH_SAMPLES_ACTIVATION_SCOPE');
   let smashSamplesRecovering=false;if(smashSamplesRequested&&objects(c,conf,'table').includes('app_smash_sample_catalog')){schemaMode.smashSamplesState=true;smashSamplesRecovering=true;}
   let smashManagedRecovering=false;
   if(smashManagedRequested&&objects(c,conf,'table').includes('app_smash_managed_card_content')){schemaMode.smashManagedState=true;smashManagedRecovering=true;const x=query(c,conf,'SELECT COUNT(*) AS n FROM app_smash_managed_card_content');if(x.length!==1||x[0].n!==0)stop('SMASH_MANAGED_RECOVERY_NOT_EMPTY');}
   let smashExtraRecovering=false;
   if(smashExtraActivating){const names=smashExtraDefinitions().map(x=>x.match(/^CREATE TABLE (\w+)/)[1]).sort(),actual=objects(c,conf,'table').filter(n=>names.includes(n));if(actual.length){if(JSON.stringify(actual)!==JSON.stringify(names))stop('SMASH_EXTRA_PARTIAL_SCHEMA');schemaMode.smashExtraState=true;smashExtraRecovering=true;}}
   let smashStoreRecovering=false;
   if(smashStoreActivating){const names=smashStoreDefinitions().filter(x=>x.startsWith('CREATE TABLE ')).map(x=>x.match(/^CREATE TABLE (\w+)/)[1]).sort(),actual=objects(c,conf,'table').filter(n=>names.includes(n));if(actual.length){if(JSON.stringify(actual)!==JSON.stringify(names))stop('SMASH_STORE_PARTIAL_SCHEMA');schemaMode.smashStoreState=true;smashStoreRecovering=true;}}
   let smashReadRecovering=false;
   if(smashReadActivating){const names=objects(c,conf,'table').filter(n=>n.startsWith('app_smash_publication'));if(names.length){if(JSON.stringify(names)!==JSON.stringify(['app_smash_publication','app_smash_publication_members']))stop('SMASH_READ_PARTIAL_SCHEMA');schemaMode.smashReadState=true;smashReadRecovering=true;}}
   if(tournamentRequested&&(mode!=='update-schedule'||process.env.GITHUB_EVENT_NAME!=='push'||!notificationState||!masterState||!pinState||!longState||!complete||!memberState||!guestState||!receiptUrl||surface.cron.length!==1||surface.cron[0]!==CRON||liffId!=='2012771887-50YzlwL5'||c.messaging?.channel!=='2012782629'||!messaging.fromSurface(c,surface)))stop('TOURNAMENT_ACTIVATION_SCOPE');
   // Exact empty already-applied schema can resume without another DDL write.
   let tournamentRecovering=false;
   if(tournamentActivating){const names=objects(c,conf,'table').filter(n=>n.startsWith('app_smash_')||n.startsWith('app_tournament_'));if(names.length){if(names.length!==6)stop('TOURNAMENT_PARTIAL_SCHEMA');schemaMode.tournamentState=true;tournamentRecovering=true;const empty=query(c,conf,tournamentEmptySql());if(empty.length!==1||empty[0].settings!==1||empty[0].n!==0)stop('TOURNAMENT_RECOVERY_NOT_EMPTY');}}
   if(notificationActivating&&(notificationState||!masterState||!pinState||!longState||!complete||!memberState||!guestState||!receiptUrl||surface.cron.length!==1||surface.cron[0]!==CRON||liffId!=='2012771887-50YzlwL5'||c.messaging?.channel!=='2012782629'||!messaging.fromSurface(c,surface)))stop('NOTIFICATION_ACTIVATION_SCOPE');
   if(masterActivating&&(masterState||!pinState||!developerState||!longState||!complete||!memberState||!guestState||!receiptUrl||surface.cron.length!==1||surface.cron[0]!==CRON||liffId!=='2012771887-50YzlwL5'||c.messaging?.channel!=='2012782629'||!messaging.fromSurface(c,surface)))stop('MASTER_ACTIVATION_SCOPE');
   if((pinActivating||pinRecovering)&&((pinActivating&&pinState)||!developerState||!longState||!complete||!memberState||!guestState||!receiptUrl||surface.cron.length!==1||surface.cron[0]!==CRON||liffId!=='2012771887-50YzlwL5'||c.messaging?.channel!=='2012782629'||!messaging.fromSurface(c,surface)))stop('PIN_ACTIVATION_SCOPE');
   if(complete&&!liffId||memberState&&!complete)stop('SCHEDULE_ACTIVATION_SCOPE');
   if(longActivating&&(longState||!liffId||!complete||!memberState||!guestState||!receiptUrl||surface.cron[0]!==CRON||liffId!=='2012771887-50YzlwL5'||c.messaging?.channel!=='2012782629'||!messaging.fromSurface(c,surface)))stop('LONG_ACTIVATION_SCOPE');
   if(developerActivating&&(developerState||!longState||!liffId||!complete||!memberState||!guestState||!receiptUrl||surface.cron[0]!==CRON||liffId!=='2012771887-50YzlwL5'||c.messaging?.channel!=='2012782629'||!messaging.fromSurface(c,surface)))stop('DEVELOPER_ACTIVATION_SCOPE');
   const dailyUpgrade=process.env.ZS_APP_STAGE_DAILY_CRON_UPGRADE==='20261125-daily-approved';
   if(dailyUpgrade&&(mode!=='update-schedule'||!complete||!memberState||surface.cron[0]!==LEGACY_CRON))stop('CRON_UPGRADE_SCOPE');
   const oldBot=messaging.fromSurface(c,surface),activating=mode==='enable-messaging';
   const friendshipState=memberFriendshipDeploy.fromSurface(c,surface,oldBot);
   const friendshipRequested=memberFriendshipDeploy.activationRequested(process.env,mode,cp.execFileSync('git',['cat-file','-p','HEAD'],{cwd:ROOT,encoding:'utf8',timeout:15000}));
   if(friendshipRequested&&(friendshipState||!oldBot||!entryState||!complete||!memberState||!guestState||!receiptUrl||!masterState||!longState||!pinState||liffId!=='2012771887-50YzlwL5'||!notificationFollowState||!notificationCronPair(surface.cron)||postRecovery||repairDeploy||!ENTRY_RELEASE_PAUSED))stop('MEMBER_FRIENDSHIP_ACTIVATION_SCOPE');
   if(activating&&(!receiptUrl||oldBot||!c.messaging))stop('MESSAGING_ACTIVATION_SCOPE');
   const messagingProof=activating?await messaging.preflight(c):null;
   const richTall=mode==='upgrade-participant-tall',priorTall=tallFromSurface(c,surface,liffId);let tallId=priorTall;
   const richReg=process.env.ZS_APP_STAGE_REGISTRATION_SKY==='20261128-registration-sky-approved';
   if((menuRename||attendanceRename||entryRev4Menu||entryRev4Sync)&&(!entryState||!priorTall||!oldBot||!complete||!memberState||!guestState||!receiptUrl||!masterState||!pinState||!longState||!notificationFollowState||!notificationCronPair(surface.cron)||!smashSamplesState||!smashMemberPublicState||liffId!=='2012771887-50YzlwL5'||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'))stop('RICH_MENU_RENAME_SCOPE');
   const richV9=process.env.ZS_APP_STAGE_RICH_MENU_V9==='20261127-sky-approved';
   if(richV9&&(process.env.GITHUB_RUN_ATTEMPT!=='1'||notificationRequested||tournamentRequested||smashReadRequested||smashStoreRequested||smashExtraRequested||smashMutationRequested||dailyUpgrade||notificationActivating))stop('RICH_MENU_SKY_COMBINED_OR_RETRY');
   const richV8=process.env.ZS_APP_STAGE_RICH_MENU_V8==='20261127-v8-approved';
   const richV7=process.env.ZS_APP_STAGE_RICH_MENU_V7==='20261127-v7-approved';
   if(entryBenefitsApproval&&(!entryState||!entryMenuState||entryBenefitState!=='null'||!ENTRY_RELEASE_PAUSED||!complete||!memberState||!guestState||!receiptUrl||!oldBot||!masterState||!notificationFollowState||!applicationNoticeState||!smashSamplesState||!smashStoreState||!entryMenuCronTriple(surface.cron)||liffId!=='2012771887-50YzlwL5'||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'||entryUpgradeRequested||postRecovery||repairDeploy))stop('ENTRY_BENEFITS_ACTIVATION_SCOPE');
   if(entryRev4Sync&&(entryMenuState||!ENTRY_RELEASE_PAUSED||mode!=='update-schedule'||entryRequested||entryUpgradeRequested||postRecovery||repairDeploy||!notificationCronPair(surface.cron)))stop('ENTRY_REV4_SYNC_SCOPE');
   if(entryRev4Menu&&(!ENTRY_RELEASE_PAUSED||mode!=='update-schedule'||!entryState||entryRequested||entryUpgradeRequested||postRecovery||repairDeploy))stop('ENTRY_REV4_MENU_SCOPE');
   if((richV7||richV8||richV9)&&(mode!=='update-schedule'||process.env.GITHUB_EVENT_NAME!=='push'||!priorTall||!oldBot||!smashReadState||!smashStoreState||!notificationState||!tournamentState||!masterState||!pinState||!longState||!complete||!memberState||!guestState||!receiptUrl||surface.cron.length!==1||surface.cron[0]!==CRON||liffId!=='2012771887-50YzlwL5'||c.messaging?.channel!=='2012782629'))stop('RICH_MENU_V7_SCOPE');
   const richV6=process.env.ZS_APP_STAGE_RICH_MENU_V6==='20261126-v6-approved';
   if([richV6,richV7,richV8,richV9].filter(Boolean).length>1)stop('RICH_MENU_MULTIPLE_UPGRADES');
   if(richV6&&(mode!=='update-schedule'||process.env.GITHUB_EVENT_NAME!=='push'||!priorTall||!oldBot||!notificationState||!tournamentState||!masterState||!pinState||!longState||!complete||!memberState||!guestState||!receiptUrl||surface.cron.length!==1||surface.cron[0]!==CRON||liffId!=='2012771887-50YzlwL5'||c.messaging?.channel!=='2012782629'))stop('RICH_MENU_V6_SCOPE');
   if(richTall&&(priorTall||!masterState||!longState||surface.cron.length!==1||surface.cron[0]!==CRON))stop('TALL_ACTIVATION_SCOPE');
   const richV4=mode==='upgrade-rich-menu-v4',richV3=mode==='upgrade-rich-menu-v3',richUpgrading=mode==='upgrade-rich-menu',richActivating=mode==='enable-rich-menu'||richUpgrading||richV3||richV4||richTall;
   if(richActivating&&(!oldBot||!receiptUrl||!complete||!memberState||!guestState||liffId!=='2012771887-50YzlwL5'||c.messaging?.channel!=='2012782629'))stop('RICH_MENU_ACTIVATION_SCOPE');
   if(smashManagedRequested&&(richActivating||richV6||richV7||richV8||richV9||activating||dailyUpgrade||notificationActivating||masterActivating||pinActivating||pinRecovering||developerActivating||longActivating))stop('SMASH_MANAGED_COMBINED_ACTIVATION');
   if(smashMemberPublicRequested&&(richActivating||richV6||richV7||richV8||richV9||activating||dailyUpgrade||notificationActivating||masterActivating||pinActivating||pinRecovering||developerActivating||longActivating))stop('SMASH_MEMBER_PUBLIC_COMBINED_ACTIVATION');
   if(smashSamplesRequested&&(richActivating||richV6||richV7||richV8||richV9||activating||dailyUpgrade||notificationActivating||masterActivating||pinActivating||pinRecovering||developerActivating||longActivating))stop('SMASH_SAMPLES_COMBINED_ACTIVATION');
   if(notificationFollowRequested&&(mode!=='update-schedule'||notificationFollowState||schemaMode.notificationValidationState||!applicationNoticeState||!notificationState||!complete||!memberState||!guestState||!receiptUrl||!masterState||!pinState||!longState||!oldBot||!priorTall||!smashSamplesState||liffId!=='2012771887-50YzlwL5'||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'||surface.cron.length!==1||surface.cron[0]!==CRON||notificationRequested||applicationNoticeRequested||tournamentRequested||smashReadRequested||smashStoreRequested||smashExtraRequested||smashMutationRequested||smashManagedRequested||smashMemberPublicRequested||smashSamplesRequested||richActivating||richV6||richV7||richV8||richV9||dailyUpgrade||process.env.ZS_APP_STAGE_SIGNED_COLLECTION||process.env.ZS_APP_STAGE_SMASH_NR_REFRESH||[2,3].includes(new Date().getUTCHours())))stop('NOTIFICATION_FOLLOW_ACTIVATION_SCOPE');
   const nrRefreshState=smashNrRefreshFromSurface(surface),nrRefreshRequested=smashNrRefreshRequest(process.env.ZS_APP_STAGE_SMASH_NR_REFRESH,process.env.GITHUB_EVENT_NAME,process.env.GITHUB_RUN_ATTEMPT);
   if(nrRefreshRequested&&(mode!=='update-schedule'||nrRefreshState||!smashSamplesState||!smashMemberPublicState||!smashManagedState||!schemaMode.smashMutationState||!notificationState||!complete||!memberState||!guestState||!receiptUrl||!masterState||!pinState||!longState||!oldBot||!priorTall||liffId!=='2012771887-50YzlwL5'||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'||!(notificationFollowState?notificationCronPair(surface.cron):surface.cron.length===1&&surface.cron[0]===CRON)||notificationRequested||notificationFollowRequested||schemaMode.notificationValidationState||applicationNoticeRequested||tournamentRequested||smashReadRequested||smashStoreRequested||smashExtraRequested||smashMutationRequested||smashManagedRequested||smashMemberPublicRequested||smashSamplesRequested||richActivating||richV6||richV7||richV8||richV9||dailyUpgrade||process.env.ZS_APP_STAGE_SIGNED_COLLECTION))stop('SMASH_NR_REFRESH_ACTIVATION_SCOPE');
   const receiptManagementOn=receiptManagementFromSurface(surface),receiptRecoveryOn=receiptRecoveryFromSurface(surface),receiptCloseOn=receiptCloseFromSurface(surface),financeRecoveryOn=financeDeployment.financeRecoveryFromSurface(surface),optionalReceiptOn=optionalDeployment.optionalFromSurface(surface);
   if(financeRecoveryRequested&&(financeRecoveryOn||!receiptCloseOn||!receiptRecoveryOn||!receiptManagementOn||!complete||!memberState||!guestState||!receiptUrl||!masterState||!pinState||!developerState||!longState||!notificationState||!oldBot||!priorTall||liffId!=='2012771887-50YzlwL5'||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'||!(notificationFollowState?notificationCronPair(surface.cron):surface.cron.length===1&&surface.cron[0]===CRON)))stop('FINANCE_RECOVERY_ACTIVATION_SCOPE');
   if(receiptCloseRequested&&(receiptCloseOn||!receiptRecoveryOn||!receiptManagementOn||!complete||!memberState||!guestState||!receiptUrl||!masterState||!pinState||!developerState||!longState||!notificationState||!oldBot||!priorTall||liffId!=='2012771887-50YzlwL5'||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'||!(notificationFollowState?notificationCronPair(surface.cron):surface.cron.length===1&&surface.cron[0]===CRON)))stop('RECEIPT_CLOSE_ACTIVATION_SCOPE');
   if(receiptRecoveryRequested&&(receiptRecoveryOn||!receiptManagementOn||!complete||!memberState||!guestState||!receiptUrl||!masterState||!pinState||!developerState||!longState||!notificationState||!oldBot||!priorTall||liffId!=='2012771887-50YzlwL5'||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'||!(notificationFollowState?notificationCronPair(surface.cron):surface.cron.length===1&&surface.cron[0]===CRON)))stop('RECEIPT_RECOVERY_ACTIVATION_SCOPE');
   if(receiptManagementRequested&&(receiptManagementOn||!complete||!memberState||!guestState||!receiptUrl||!masterState||!pinState||!developerState||!longState||!notificationState||!oldBot||!priorTall||liffId!=='2012771887-50YzlwL5'||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'||!(notificationFollowState?notificationCronPair(surface.cron):surface.cron.length===1&&surface.cron[0]===CRON)||schemaMode.notificationValidationState||notificationRequested||notificationFollowRequested||applicationNoticeRequested||tournamentRequested||smashReadRequested||smashStoreRequested||smashExtraRequested||smashMutationRequested||smashManagedRequested||smashMemberPublicRequested||smashSamplesRequested||nrRefreshRequested||richActivating||richV6||richV7||richV8||richV9||richReg||activating||dailyUpgrade||notificationActivating||masterActivating||pinActivating||pinRecovering||developerActivating||longActivating||process.env.ZS_APP_STAGE_ENTRY_CORE||process.env.ZS_APP_STAGE_SIGNED_COLLECTION||process.env.ZS_APP_STAGE_RECEIPT_PERF_CHECK))stop('RECEIPT_MANAGEMENT_ACTIVATION_SCOPE');
   if(richReg&&(process.env.GITHUB_EVENT_NAME!=='push'||process.env.GITHUB_RUN_ATTEMPT!=='1'||mode!=='update-schedule'||!priorTall||!oldBot||!complete||!memberState||!guestState||!receiptUrl||!masterState||!pinState||!longState||!notificationState||!smashSamplesState||liffId!=='2012771887-50YzlwL5'||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'||!(notificationFollowState?notificationCronPair(surface.cron):surface.cron.length===1&&surface.cron[0]===CRON)||richActivating||richV6||richV7||richV8||richV9||dailyUpgrade||notificationRequested||notificationFollowRequested||applicationNoticeRequested||tournamentRequested||smashReadRequested||smashStoreRequested||smashExtraRequested||smashMutationRequested||smashManagedRequested||smashMemberPublicRequested||smashSamplesRequested||nrRefreshRequested||process.env.ZS_APP_STAGE_SIGNED_COLLECTION))stop('REGISTRATION_SKY_SCOPE');
   // Core entry validation intentionally keeps sending, rewards and menu changes OFF.
   if(entryRequested&&(entryState||!complete||!memberState||!guestState||!receiptUrl||!oldBot||!masterState||!priorTall||!smashSamplesState||!smashMemberPublicState||!nrRefreshState||!notificationFollowState||!notificationCronPair(surface.cron)||liffId!=='2012771887-50YzlwL5'||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'||notificationRequested||notificationFollowRequested||applicationNoticeRequested||tournamentRequested||smashReadRequested||smashStoreRequested||smashExtraRequested||smashMutationRequested||smashManagedRequested||smashMemberPublicRequested||smashSamplesRequested||nrRefreshRequested||richActivating||richV6||richV7||richV8||richV9||richReg||dailyUpgrade||process.env.ZS_APP_STAGE_SIGNED_COLLECTION||process.env.ZS_APP_STAGE_RECEIPT_PERF_CHECK))stop('ENTRY_ACTIVATION_SCOPE');
   // Artwork replacements are only permitted after the original refresh receipt exists.
   // verifySchema continues to match that receipt against the immutable initial bytes.
   const updatedArt=require('./my-smash-nr-art.cjs').loadNrArtworkUpdates(ROOT);
   if(Object.keys(updatedArt.initialOverrides).length){
    if(!nrRefreshState||nrRefreshRequested)stop('SMASH_NR_ART_UPDATE_BEFORE_REFRESH');
    const q=query(c,conf,"SELECT (SELECT COUNT(*) FROM app_smash_cards WHERE rarity='N') AS N,(SELECT COUNT(*) FROM app_smash_cards WHERE rarity='R') AS R,(SELECT COUNT(*) FROM app_smash_admin_operations WHERE kind='nrCatalogRefresh' AND COALESCE(json_extract(response_json,'$.cancelled'),0)=0) AS applied");
    if(q.length!==1||q[0].N!==50||q[0].R!==30||q[0].applied!==1)stop('SMASH_NR_ART_UPDATE_BEFORE_REFRESH');
   }
   // Future ordinary uploads must retain all 80 verified assets once enabled.
   if(nrRefreshRequested||nrRefreshState){const assets=require('./my-smash-nr-art.cjs').loadNrArt(ROOT);if(Object.keys(assets).length!==80)stop('SMASH_NR_REFRESH_ASSETS_REQUIRED');}
   const richProof=richActivating?await messaging.preflight(c,oldBot):null;
   if(richProof&&richProof.prior?.active!==true)stop('RICH_MENU_WEBHOOK_NOT_ACTIVE');
   if(messagingProof)console.log('ZS_APP_STAGE_MESSAGING_PREFLIGHT: dedicated bot name/identity and endpoint verified; channel='+c.messaging.channel+'; basicId='+(messagingProof.basicId||'unavailable')+'; chatMode='+messagingProof.chatMode);
   assertBindings(c,surface,approval,liffId,complete,memberState,guestState,receiptUrl,longState,developerState,pinState,masterState);
   // For ordinary code-only updates, the unchanged full check after the local
   // dry-run is the pre-upload witness. No remote mutation occurs in between.
   if(postRecovery||repairDeploy||require('./ordinary-stage-recovery.cjs').ordinaryUpdateScopeAllowed(process.env,mode))console.log('ZS_APP_STAGE_ORDINARY_PREFLIGHT_DEFERRED: full pre-upload and post-upload witnesses retained');
   else if(verifySchema(c,conf,schemaMode)!=='ready')stop('SCHEDULE_SETUP_NOT_READY');
   // Recovery is permitted only from the complete new schema. The failed
   // activation already proved DDL success. Never run it a second time.
   if(pinRecovering){const p=query(c,conf,"SELECT (SELECT COUNT(*) FROM app_developer_pin_state)+(SELECT COUNT(*) FROM app_developer_pin_events) AS n");if(p.length!==1||p[0].n!==0)stop('PIN_RECOVERY_ALREADY_CONFIGURED');console.log('ZS_APP_STAGE_PIN_RECOVERY_MODE: '+(pinInspecting?'complete schema and flag, read-only verification':'complete schema and absent flag, upload only'));}
   const out=path.join(dir,'bundle');cli(c,c.workerToken,['deploy','--dry-run','--config',conf,'--outdir',out]);
   const modules=fs.readdirSync(out,{withFileTypes:true}).filter(x=>/\.(m?js)$/.test(x.name));if(modules.length!==1||!modules[0].isFile())stop('BUNDLE_NOT_SINGLE_MODULE');
   const postVersion=v9Readback?await proveV9ReadbackVersion(c):postRecovery?await provePostUploadRecoveryVersion(c,fs.readFileSync(path.join(out,modules[0].name),'utf8')):null;
   if(postRecovery)console.log('ZS_APP_STAGE_POST_UPLOAD_VERSION_EXACT: active deployment and complete code bytes match prior build; upload forbidden');
   await proveDb(c);const prior=await proveWorker(c,{fresh:false,allowCron:complete});if(JSON.stringify(prior.cron)!==JSON.stringify(surface.cron)||completeFromSurface(prior)!==complete||memberFromSurface(prior)!==memberState||guestFromSurface(prior)!==guestState||receiptFromSurface(prior)!==receiptUrl||receiptManagementFromSurface(prior)!==receiptManagementOn||receiptRecoveryFromSurface(prior)!==receiptRecoveryOn||receiptCloseFromSurface(prior)!==receiptCloseOn||financeDeployment.financeRecoveryFromSurface(prior)!==financeRecoveryOn||optionalDeployment.optionalFromSurface(prior)!==optionalReceiptOn||longFromSurface(prior)!==longState||developerFromSurface(prior)!==developerState||pinFromSurface(prior)!==pinState||masterFromSurface(prior)!==masterState||notificationFromSurface(prior)!==notificationState||tournamentFromSurface(prior)!==tournamentState||smashReadFromSurface(prior)!==smashReadState||smashStoreFromSurface(prior)!==smashStoreState||smashExtraFromSurface(prior)!==smashExtraState||smashMutationFromSurface(prior)!==schemaMode.smashMutationState||smashManagedFromSurface(prior)!==smashManagedState||smashMemberPublicFromSurface(prior)!==smashMemberPublicState||smashSamplesFromSurface(prior)!==smashSamplesState||notificationFollowFromSurface(prior)!==notificationFollowState||smashNrRefreshFromSurface(prior)!==nrRefreshState)stop('SCHEDULE_SURFACE_CHANGED');assertBindings(c,prior,approval,liffId,complete,memberState,guestState,receiptUrl,longState,developerState,pinState,masterState);if(verifySchema(c,conf,schemaMode)!=='ready')stop('SCHEDULE_SETUP_CHANGED');
   if(memberFriendshipDeploy.fromSurface(c,prior,oldBot)!==friendshipState)stop('MEMBER_FRIENDSHIP_SURFACE_CHANGED');
   if(lastAccessDeploy.fromSurface(prior)!==lastAccessState)stop('LAST_ACCESS_SURFACE_CHANGED');
   if(complete)verifyScheduleArchive(c,conf);
   if(optionalReceiptRequested){
    // Exclusive, first-time receipt activation: do not enter any other
    // DDL/upload paths. Asset staging is deferred until verified admission.
    if(!receiptManagementOn||!receiptRecoveryOn||!receiptCloseOn||!financeRecoveryOn||optionalReceiptOn||!notificationState||!oldBot||!priorTall||!(notificationFollowState?notificationCronPair(prior.cron):prior.cron.length===1&&prior.cron[0]===CRON))stop('OPTIONAL_RECEIPT_ACTIVATION_SCOPE');
    const result=await runOptionalReceiptStage({c,conf,bundle:fs.readFileSync(path.join(out,modules[0].name),'utf8'),prior,bindingArgs:[approval,liffId,complete,memberState,guestState,receiptUrl,longState,developerState,pinState,masterState,oldBot],schemaMode,assets:deploymentAssets,verifyQuota:()=>optionalDeployment.requireOptionalQuota({account:c.account,token:process.env.ZS_APP_STAGE_ANALYTICS_TOKEN})});
    if(result?.ready!==true||!await require('./native-receipt-pdf-assets.cjs').inspectPdfAssets(c.origin))stop('OPTIONAL_RECEIPT_FINAL_WITNESS_UNKNOWN');
    console.log('ZS_APP_STAGE_OPTIONAL_RECEIPT_READY: exact 16 receipt + 3 finance + 3 optional guards, unchanged business snapshot, isolated flag and public asset/anonymous witness');
    return;
   }
   // Signed practice income is a separately reviewed schema change. Until the
   // exact schema is installed, do not upload code which can write negatives.
   if(complete&&memberState){
    const signed=require('./native-signed-collection.cjs'),requested=signed.request(process.env),rows=query(c,conf,signed.schemaSql),state=signed.schemaState(rows);
    if(requested){
     if(state!=='legacy'||mode!=='update-schedule'||!receiptUrl||!longState||!developerState||!pinState||!masterState||!notificationState||!smashSamplesState||!oldBot||!priorTall||surface.cron.length!==1||surface.cron[0]!==CRON||liffId!=='2012771887-50YzlwL5'||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629'||notificationRequested||applicationNoticeRequested||tournamentRequested||smashReadRequested||smashStoreRequested||smashExtraRequested||smashMutationRequested||smashManagedRequested||smashMemberPublicRequested||smashSamplesRequested||richV6||richV7||richV8||richV9||dailyUpgrade)stop('SIGNED_COLLECTION_ACTIVATION_SCOPE');
     await verifyReceiptState(c,conf);
     const triggers=query(c,conf,signed.triggerSql);if(triggers.length!==4)stop('SIGNED_COLLECTION_TRIGGER_SCOPE');
     const readSnapshot=()=>{const a=query(c,conf,signed.snapshotSql);if(a.length!==1||typeof a[0].payload!=='string')stop('SIGNED_COLLECTION_SNAPSHOT_UNKNOWN');return a[0].payload;};
     const before=readSnapshot(),batch=signed.plan(rows,triggers,before);
     const recoveryTime=new Date().toISOString();
     const bookmark=await cf(c,c.d1Token,'/d1/database/'+c.id+'/time_travel/bookmark');
     if(typeof bookmark?.bookmark!=='string'||bookmark.bookmark.length<10)stop('SIGNED_COLLECTION_RECOVERY_POINT_UNKNOWN');
     if(readSnapshot()!==before)stop('SIGNED_COLLECTION_SNAPSHOT_CHANGED');
     console.log('ZS_APP_STAGE_SIGNED_COLLECTION_PREFLIGHT: dedicated DB, exact legacy constraint and four triggers, Time Travel point verified at '+recoveryTime+'; no business values logged');
     await signed.execute(c,batch);
     if(signed.schemaState(query(c,conf,signed.schemaSql))!=='signed'||readSnapshot()!==before||JSON.stringify(query(c,conf,signed.triggerSql))!==JSON.stringify(triggers)||verifySchema(c,conf,schemaMode)!=='ready')stop('SIGNED_COLLECTION_POSTCHECK_UNKNOWN');
     verifyScheduleArchive(c,conf);
     console.log('ZS_APP_STAGE_SIGNED_COLLECTION_READY: practice-only signed constraint, exact ledger data and trigger preservation, existing setup and audit witnesses passed');
    }else if(state!=='signed')stop('SIGNED_COLLECTION_SCHEMA_REQUIRED');
   }
   let pdfAssets=null;
   if(receiptUrl){
    const recoveryDiagnostic=process.env.ZS_RECEIPT_RECOVERY_DIAGNOSE;
    if(recoveryDiagnostic&&(recoveryDiagnostic!=='receipt-safe-recovery-20261203'||mode!=='update-schedule'||process.env.GITHUB_REPOSITORY!=='hitoriojisan52/zenryoku-smash-staging'||process.env.GITHUB_REF!=='refs/heads/main'||process.env.GITHUB_EVENT_NAME!=='push'||process.env.GITHUB_RUN_ATTEMPT!=='1'||c.channel!=='2012771887'||!receiptManagementOn))stop('RECEIPT_RECOVERY_DIAGNOSTIC_SCOPE');
    const receiptAdapter=await receiptStore(c,receiptUrl);
    const custody=await verifyReceiptState(c,conf,recoveryDiagnostic?receiptAdapter:null);
    optionalDeployment.requireOptionalReady(optionalReceiptOn,Object.hasOwn(custody,'optionalStages'));
    const receiptSchema=receiptGuardState(c,conf);
    requireReceiptManagementReady({enabled:receiptManagementOn,installed:receiptSchema.installed,probe:await receiptAdapter.probe()});
    if(receiptRecoveryOn)requireRecoveryReady({enabled:true,state:receiptSchema,probe:await receiptAdapter.probeV2()});
    if(receiptCloseOn)requireCloseReady({enabled:true,state:receiptSchema,probe:await receiptAdapter.probeClose()});
    if(financeRecoveryOn!==financeDeployment.financeSchemaState(query(c,conf,financeDeployment.namespaceSql)).installed)stop('FINANCE_RECOVERY_PARTIAL_STATE_NO_REPLAY');
    if(!pinInspecting&&!postRecovery){if(repairDeploy){c.entryOrdinaryHeadroomBudget.assertOpen();await c.assertRepairMain();}pdfAssets=await require('./native-receipt-pdf-assets.cjs').stagePdfAssets(c,NAME);
    console.log('ZS_APP_STAGE_PDF_STATIC_READY: only verified public PDF.js library files; no receipt data');}
   }
   if(messaging.fromSurface(c,prior)!==oldBot||tallFromSurface(c,prior,liffId)!==priorTall)stop('MESSAGING_SURFACE_CHANGED');
   if(richTall){tallId=await ensureTallLiff(c,liffId);console.log('ZS_APP_STAGE_TALL_LIFF_READY: exact existing Full and new Tall application verified');}
   // Provision all complete menus before installing the new auto-sync worker.
   // This prevents a concurrent signed event from linking a partly uploaded menu.
    const {effectiveDutySql}=await import('../d1-staging/app-native/effective-role.mjs');
    const readMenuRows=()=>query(c,conf,"SELECT m.line_user_id AS sub, CASE WHEN m.is_admin=1 "+((richV3||richV4||richTall||richV6)?"THEN 'admin' WHEN":"OR") +" "+effectiveDutySql(pinState)+" THEN 'manager' ELSE 'member' END AS role FROM members m WHERE m.active=1 ORDER BY m.member_id");
    let preparedMenus=null;
    if(richProof&&richV3){
     const current=await messaging.preflight(c,oldBot);
     preparedMenus=await richMenu.prepareV3(c,current,liffId,readMenuRows());
     console.log('ZS_APP_STAGE_RICH_MENU_V3_PREPARED: one exact image verified; v1/v2 retained');
    }else if(richProof&&richUpgrading){
     const current=await messaging.preflight(c,oldBot);
     preparedMenus=await richMenu.prepareV2(c,current,liffId,readMenuRows());
     console.log('ZS_APP_STAGE_RICH_MENU_V2_PREPARED: two exact images verified; old menus retained');
    }else if(richProof&&!richV4&&!richTall){
     const rows=query(c,conf,"SELECT line_user_id FROM members WHERE active=1 AND is_admin=1 AND (SELECT COUNT(*) FROM members)=1 AND (SELECT COUNT(*) FROM registration_requests)=0");
     if(rows.length!==1||!/^U[0-9a-f]{32}$/i.test(rows[0].line_user_id||''))stop('RICH_MENU_INITIAL_SCOPE');
     const current=await messaging.preflight(c,oldBot);
     if(current.prior?.active!==true)stop('RICH_MENU_WEBHOOK_NOT_ACTIVE');
     const result=await richMenu.provision(c,current,liffId,rows[0].line_user_id);
     console.log('ZS_APP_STAGE_RICH_MENU_READY: '+JSON.stringify(result));
    }
   let longBefore=null;
   if(longActivating){
    // Only the explicitly approved, previously absent table. No replay or
    // DROP on failure. Normal updates reject an unexpected partial schema.
    await proveDb(c);const current=await proveWorker(c,{fresh:false,allowCron:true});
    assertBindings(c,current,approval,liffId,complete,memberState,guestState,receiptUrl,false);
    if(current.cron[0]!==CRON||messaging.fromSurface(c,current)!==oldBot||verifySchema(c,conf,schemaMode)!=='ready')stop('LONG_PREFLIGHT_CHANGED');
    longBefore=longBusinessSnapshot(c,conf);
    // A stable second read excludes a concurrent change during the bounded
    // multi-query snapshot; the full post-DDL and post-upload comparison stays.
    if(longBusinessSnapshot(c,conf)!==longBefore)stop('LONG_BUSINESS_SNAPSHOT_UNSTABLE');
    if(verifySchema(c,conf,schemaMode)!=='ready')stop('LONG_PREFLIGHT_CHANGED');
    console.log('ZS_APP_STAGE_LONG_PREFLIGHT_READY: exact original schema, stable private business snapshot; table absent');
    cli(c,c.d1Token,['d1','execute','APP_NATIVE_BFF_DB','--remote','--config',conf,'--file',path.join(ROOT,LONG_SCHEMA),'--yes']);
    schemaMode.longState=true;
    if(verifySchema(c,conf,schemaMode)!=='ready'||longBusinessSnapshot(c,conf)!==longBefore)stop('LONG_SCHEMA_OR_BUSINESS_UNKNOWN');
    const rows=query(c,conf,'SELECT COUNT(*) AS n FROM app_session_windows');
    if(rows.length!==1||rows[0].n!==0)stop('LONG_TABLE_NOT_EMPTY');
    console.log('ZS_APP_STAGE_LONG_SCHEMA_READY: one exact empty table, all business rows unchanged');
    assertBindings(c,await proveWorker(c,{fresh:false,allowCron:true}),approval,liffId,complete,memberState,guestState,receiptUrl,false);
   }
   let developerBefore=null;
   if(developerActivating){
    await proveDb(c);const current=await proveWorker(c,{fresh:false,allowCron:true});
    assertBindings(c,current,approval,liffId,complete,memberState,guestState,receiptUrl,true,false);
    if(current.cron[0]!==CRON||messaging.fromSurface(c,current)!==oldBot||verifySchema(c,conf,schemaMode)!=='ready')stop('DEVELOPER_PREFLIGHT_CHANGED');
    const candidates=query(c,conf,developerCandidateSql());
    if(candidates.length!==1)stop('DEVELOPER_CANDIDATE_NOT_UNIQUE');
    const id=candidates[0].member_id,insert=developerEnrollmentSql(id);
    developerBefore=longBusinessSnapshot(c,conf);
    if(longBusinessSnapshot(c,conf)!==developerBefore||verifySchema(c,conf,schemaMode)!=='ready'||JSON.stringify(query(c,conf,developerCandidateSql()))!==JSON.stringify(candidates))stop('DEVELOPER_PREFLIGHT_CHANGED');
    const migration=path.join(dir,'developer-approved.sql');
    fs.writeFileSync(migration,fs.readFileSync(path.join(ROOT,DEVELOPER_SCHEMA),'utf8')+'\n'+insert+'\n',{mode:0o600});
    console.log('ZS_APP_STAGE_DEVELOPER_PREFLIGHT_READY: unique verified administrator, original schema, stable business snapshot');
    cli(c,c.d1Token,['d1','execute','APP_NATIVE_BFF_DB','--remote','--config',conf,'--file',migration,'--yes']);
    schemaMode.developerState=true;
    if(verifySchema(c,conf,schemaMode)!=='ready'||longBusinessSnapshot(c,conf)!==developerBefore)stop('DEVELOPER_SCHEMA_OR_BUSINESS_UNKNOWN');
    const pending=query(c,conf,"SELECT member_id FROM app_developer_accounts WHERE phrase_hash IS NULL AND elevated=0 AND role_version=0");
    if(pending.length!==1||pending[0].member_id!==id)stop('DEVELOPER_PENDING_WITNESS');
    console.log('ZS_APP_STAGE_DEVELOPER_SCHEMA_READY: two exact tables, five guards, one authorized enrollment pending, existing business unchanged');
    assertBindings(c,await proveWorker(c,{fresh:false,allowCron:true}),approval,liffId,complete,memberState,guestState,receiptUrl,true,false);
   }

   let pinBefore=null;
   if(pinRecovering){await proveDb(c);const current=await proveWorker(c,{fresh:false,allowCron:true});assertBindings(c,current,approval,liffId,complete,memberState,guestState,receiptUrl,true,true,pinState);if(pinFromSurface(current)!==pinState||current.cron.length!==1||current.cron[0]!==CRON||messaging.fromSurface(c,current)!==oldBot||verifySchema(c,conf,schemaMode)!=='ready')stop('PIN_RECOVERY_CHANGED');const enrolled=query(c,conf,"SELECT COUNT(*) AS n FROM app_developer_accounts d JOIN members m ON m.member_id=d.member_id WHERE m.active=1 AND m.is_admin=1 AND d.elevated=1 AND d.phrase_hash IS NOT NULL");const p=query(c,conf,"SELECT (SELECT COUNT(*) FROM app_developer_pin_state)+(SELECT COUNT(*) FROM app_developer_pin_events) AS n");if(enrolled.length!==1||enrolled[0].n!==1||p.length!==1||p[0].n!==0)stop('PIN_RECOVERY_NOT_PRISTINE');pinBefore=longBusinessSnapshot(c,conf,true);if(longBusinessSnapshot(c,conf,true)!==pinBefore)stop('PIN_RECOVERY_CHANGED');}
   if(pinActivating){
    // One approved upgrade, exact old guard checked, replacement installed
    // before old guard removal. No enrollment, PIN, or membership changes.
    await proveDb(c);const current=await proveWorker(c,{fresh:false,allowCron:true});
    assertBindings(c,current,approval,liffId,complete,memberState,guestState,receiptUrl,true,true,false);
    if(pinFromSurface(current)||current.cron.length!==1||current.cron[0]!==CRON||messaging.fromSurface(c,current)!==oldBot||verifySchema(c,conf,schemaMode)!=='ready')stop('PIN_PREFLIGHT_CHANGED');
    const oldGuard=fs.readFileSync(path.join(ROOT,'d1-staging/phase39/initialization-guards-candidate.sql'),'utf8').match(/CREATE TRIGGER tr_p39_last_admin_update[\s\S]*?END;/)?.[0];
    const actual=query(c,conf,"SELECT sql FROM sqlite_master WHERE type='trigger' AND name='tr_p39_last_admin_update'");
    const norm=x=>x.replace(/\s+/g,'').replace(/;$/,'');
    if(!oldGuard||actual.length!==1||norm(oldGuard)!==norm(actual[0].sql))stop('PIN_OLD_GUARD_MISMATCH');
    const enrolled=query(c,conf,"SELECT COUNT(*) AS n FROM app_developer_accounts d JOIN members m ON m.member_id=d.member_id WHERE m.active=1 AND m.is_admin=1 AND d.elevated=1 AND d.phrase_hash IS NOT NULL");
    if(enrolled.length!==1||enrolled[0].n!==1)stop('PIN_ENROLLED_DEVELOPER_REQUIRED');
    pinBefore=longBusinessSnapshot(c,conf,true);
    if(longBusinessSnapshot(c,conf,true)!==pinBefore||verifySchema(c,conf,schemaMode)!=='ready')stop('PIN_PREFLIGHT_CHANGED');
    console.log('ZS_APP_STAGE_PIN_PREFLIGHT_READY: exact enrolled developer, original guard, stable private business snapshot');
    cli(c,c.d1Token,['d1','execute','APP_NATIVE_BFF_DB','--remote','--config',conf,'--file',path.join(ROOT,PIN_SCHEMA),'--yes']);
    schemaMode.pinState=true;
    const state=query(c,conf,developerPinWitnessSql());
    if(state.length!==1||state[0].configured!==0||state[0].bad!==0||verifySchema(c,conf,schemaMode)!=='ready'||longBusinessSnapshot(c,conf,true)!==pinBefore)stop('PIN_SCHEMA_OR_BUSINESS_UNKNOWN');
    assertBindings(c,await proveWorker(c,{fresh:false,allowCron:true}),approval,liffId,complete,memberState,guestState,receiptUrl,true,true,false);
    console.log('ZS_APP_STAGE_PIN_SCHEMA_READY: two empty tables, replacement installed before old update guard removed; existing business and developer state unchanged');
   }

   let masterBefore=null;
   if(masterActivating){
    await proveDb(c);const current=await proveWorker(c,{fresh:false,allowCron:true});
    assertBindings(c,current,approval,liffId,complete,memberState,guestState,receiptUrl,true,true,true,false);
    if(masterFromSurface(current)||current.cron.length!==1||current.cron[0]!==CRON||messaging.fromSurface(c,current)!==oldBot||verifySchema(c,conf,schemaMode)!=='ready')stop('MASTER_PREFLIGHT_CHANGED');
    const enrolled=query(c,conf,"SELECT COUNT(*) AS n FROM app_developer_accounts d JOIN members m ON m.member_id=d.member_id LEFT JOIN app_developer_pin_state p ON p.member_id=d.member_id WHERE m.active=1 AND m.is_admin=1 AND d.elevated=1 AND d.phrase_hash IS NOT NULL AND (p.locked_until IS NULL OR p.locked_until<=unixepoch())");
    if(enrolled.length!==1||enrolled[0].n!==1)stop('MASTER_ACTIVE_DEVELOPER_REQUIRED');
    masterBefore=longBusinessSnapshot(c,conf,true,true);
    if(longBusinessSnapshot(c,conf,true,true)!==masterBefore||verifySchema(c,conf,schemaMode)!=='ready')stop('MASTER_PREFLIGHT_CHANGED');
    console.log('ZS_APP_STAGE_MASTER_PREFLIGHT_READY: exact prior PIN schema, elevated developer, stable private business and credential snapshot');
    cli(c,c.d1Token,['d1','execute','APP_NATIVE_BFF_DB','--remote','--config',conf,'--file',path.join(ROOT,MASTER_SCHEMA),'--yes']);
    schemaMode.masterState=true;
    const state=query(c,conf,developerMasterWitnessSql());
    if(state.length!==1||state[0].configured!==0||state[0].bad!==0||verifySchema(c,conf,schemaMode)!=='ready'||longBusinessSnapshot(c,conf,true,true)!==masterBefore)stop('MASTER_SCHEMA_OR_BUSINESS_UNKNOWN');
    assertBindings(c,await proveWorker(c,{fresh:false,allowCron:true}),approval,liffId,complete,memberState,guestState,receiptUrl,true,true,true,false);
    console.log('ZS_APP_STAGE_MASTER_SCHEMA_READY: empty credential table, exact replacement guard, old business and credentials unchanged');
   }
   let notificationBefore=null;
   const notificationSnapshot=()=>{const tables=expectedSchema(true,true,true,true,true,true,true,true).tables.filter(n=>!n.startsWith('app_auth_')&&!n.startsWith('app_liff_')&&n!=='app_session_windows');const columns=query(c,conf,"SELECT m.name AS table_name,p.name FROM sqlite_master m JOIN pragma_table_info(m.name) p WHERE m.type='table' AND m.name NOT LIKE 'sqlite_%' AND m.name NOT LIKE '_cf_%' ORDER BY m.name,p.cid");return longBusinessSnapshotDigest(columns,tables,sql=>query(c,conf,sql));};
   if(notificationActivating){
    await proveDb(c);const current=await proveWorker(c,{fresh:false,allowCron:true});
    assertBindings(c,current,approval,liffId,complete,memberState,guestState,receiptUrl,true,true,true,true);
    if(notificationFromSurface(current)||current.cron.length!==1||current.cron[0]!==CRON||messaging.fromSurface(c,current)!==oldBot||verifySchema(c,conf,schemaMode)!=='ready')stop('NOTIFICATION_PREFLIGHT_CHANGED');
    notificationBefore=notificationSnapshot();if(notificationSnapshot()!==notificationBefore)stop('NOTIFICATION_PREFLIGHT_CHANGED');
    cli(c,c.d1Token,['d1','execute','APP_NATIVE_BFF_DB','--remote','--config',conf,'--file',path.join(ROOT,NOTIFICATION_SCHEMA),'--yes']);
    schemaMode.notificationState=true;
    if(verifySchema(c,conf,schemaMode)!=='ready'||notificationSnapshot()!==notificationBefore)stop('NOTIFICATION_SCHEMA_OR_BUSINESS_UNKNOWN');
    console.log('ZS_APP_STAGE_NOTIFICATION_SCHEMA_READY: exact additive tables, group off, no sends, existing business unchanged');
   }
   let tournamentBefore=null;
   const tournamentSnapshot=()=>{const tables=expectedSchema(true,true,true,true,true,true,true,true,true).tables.filter(n=>!n.startsWith('app_auth_')&&!n.startsWith('app_liff_')&&n!=='app_session_windows');const columns=query(c,conf,"SELECT m.name AS table_name,p.name FROM sqlite_master m JOIN pragma_table_info(m.name) p WHERE m.type='table' AND m.name NOT LIKE 'sqlite_%' AND m.name NOT LIKE '_cf_%' ORDER BY m.name,p.cid");return longBusinessSnapshotDigest(columns,tables,sql=>query(c,conf,sql));};
   if(tournamentActivating){
    await proveDb(c);const current=await proveWorker(c,{fresh:false,allowCron:true});
    assertBindings(c,current,approval,liffId,complete,memberState,guestState,receiptUrl,true,true,true,true);
    if(tournamentFromSurface(current)||!notificationFromSurface(current)||current.cron.length!==1||current.cron[0]!==CRON||messaging.fromSurface(c,current)!==oldBot||verifySchema(c,conf,schemaMode)!=='ready')stop('TOURNAMENT_PREFLIGHT_CHANGED');
    tournamentBefore=tournamentSnapshot();if(tournamentSnapshot()!==tournamentBefore)stop('TOURNAMENT_PREFLIGHT_CHANGED');
    if(!tournamentRecovering)cli(c,c.d1Token,['d1','execute','APP_NATIVE_BFF_DB','--remote','--config',conf,'--file',path.join(ROOT,TOURNAMENT_SCHEMA),'--yes']);
    schemaMode.tournamentState=true;
    const w=query(c,conf,tournamentEmptySql());
    if(w.length!==1||w[0].settings!==1||w[0].n!==0||verifySchema(c,conf,schemaMode)!=='ready'||tournamentSnapshot()!==tournamentBefore)stop('TOURNAMENT_SCHEMA_OR_BUSINESS_UNKNOWN');
    console.log('ZS_APP_STAGE_TOURNAMENT_SCHEMA_READY: exact additive schema, ticket program inactive, existing business unchanged');
   }
   let smashReadBefore=null;
   const smashReadSnapshot=()=>{const tables=expectedSchema(true,true,true,true,true,true,true,true,true,true).tables.filter(n=>!n.startsWith('app_auth_')&&!n.startsWith('app_liff_')&&n!=='app_session_windows');const columns=query(c,conf,"SELECT m.name AS table_name,p.name FROM sqlite_master m JOIN pragma_table_info(m.name) p WHERE m.type='table' AND m.name NOT LIKE 'sqlite_%' AND m.name NOT LIKE '_cf_%' ORDER BY m.name,p.cid");return longBusinessSnapshotDigest(columns,tables,sql=>query(c,conf,sql));};
   if(smashReadActivating){
    await proveDb(c);const current=await proveWorker(c,{fresh:false,allowCron:true});assertBindings(c,current,approval,liffId,complete,memberState,guestState,receiptUrl,true,true,true,true);
    if(smashReadFromSurface(current)||!tournamentFromSurface(current)||current.cron.length!==1||current.cron[0]!==CRON||messaging.fromSurface(c,current)!==oldBot||verifySchema(c,conf,schemaMode)!=='ready')stop('SMASH_READ_PREFLIGHT_CHANGED');
    const inactive=query(c,conf,"SELECT COUNT(*) AS n FROM app_smash_ticket_program WHERE singleton_key='smash' AND state='inactive'");if(inactive.length!==1||inactive[0].n!==1)stop('SMASH_READ_PROGRAM_NOT_INACTIVE');
    smashReadBefore=smashReadSnapshot();if(smashReadSnapshot()!==smashReadBefore)stop('SMASH_READ_PREFLIGHT_CHANGED');
    if(!smashReadRecovering)cli(c,c.d1Token,['d1','execute','APP_NATIVE_BFF_DB','--remote','--config',conf,'--file',path.join(ROOT,SMASH_READ_SCHEMA),'--yes']);
    schemaMode.smashReadState=true;
    if(verifySchema(c,conf,schemaMode)!=='ready'||smashReadSnapshot()!==smashReadBefore)stop('SMASH_READ_SCHEMA_OR_BUSINESS_UNKNOWN');
    console.log('ZS_APP_STAGE_SMASH_READ_SCHEMA_READY: developer-only publication, existing business unchanged, ticket program inactive');
   }
   let smashStoreBefore=null;
   const smashStoreSnapshot=()=>{const tables=expectedSchema(true,true,true,true,true,true,true,true,true,true,true).tables.filter(n=>!n.startsWith('app_auth_')&&!n.startsWith('app_liff_')&&n!=='app_session_windows');const columns=query(c,conf,"SELECT m.name AS table_name,p.name FROM sqlite_master m JOIN pragma_table_info(m.name) p WHERE m.type='table' AND m.name NOT LIKE 'sqlite_%' AND m.name NOT LIKE '_cf_%' ORDER BY m.name,p.cid");return longBusinessSnapshotDigest(columns,tables,sql=>query(c,conf,sql));};
   if(smashStoreActivating){
    await proveDb(c);const current=await proveWorker(c,{fresh:false,allowCron:true});assertBindings(c,current,approval,liffId,complete,memberState,guestState,receiptUrl,true,true,true,true);
    if(smashStoreFromSurface(current)||!smashReadFromSurface(current)||current.cron.length!==1||current.cron[0]!==CRON||messaging.fromSurface(c,current)!==oldBot||verifySchema(c,conf,schemaMode)!=='ready')stop('SMASH_STORE_PREFLIGHT_CHANGED');
    const empty=query(c,conf,"SELECT (SELECT COUNT(*) FROM app_smash_ticket_journal)+(SELECT COUNT(*) FROM app_smash_eligibility_events) AS n");if(empty.length!==1||empty[0].n!==0)stop('SMASH_STORE_PREEXISTING_TICKETS');
    smashStoreBefore=smashStoreSnapshot();if(smashStoreSnapshot()!==smashStoreBefore)stop('SMASH_STORE_PREFLIGHT_CHANGED');
    if(!smashStoreRecovering){const p=path.join(dir,'smash-preview.sql');fs.writeFileSync(p,fs.readFileSync(path.join(ROOT,SMASH_STORE_SCHEMA),'utf8')+'\n'+fs.readFileSync(path.join(ROOT,SMASH_CATALOG_SEED),'utf8'));cli(c,c.d1Token,['d1','execute','APP_NATIVE_BFF_DB','--remote','--config',conf,'--file',p,'--yes']);}
    schemaMode.smashStoreState=true;
    if(verifySchema(c,conf,schemaMode)!=='ready'||smashStoreSnapshot()!==smashStoreBefore)stop('SMASH_STORE_SCHEMA_OR_BUSINESS_UNKNOWN');
    console.log('ZS_APP_STAGE_SMASH_STORE_PREVIEW_SCHEMA_READY: exact schema and static catalog, no personal records, ticket program inactive');
   }
   let smashExtraBefore=null;
   const smashExtraSnapshot=()=>{const tables=expectedSchema(true,true,true,true,true,true,true,true,true,true,true,true).tables.filter(n=>!n.startsWith('app_auth_')&&!n.startsWith('app_liff_')&&n!=='app_session_windows');const columns=query(c,conf,"SELECT m.name AS table_name,p.name FROM sqlite_master m JOIN pragma_table_info(m.name) p WHERE m.type='table' AND m.name NOT LIKE 'sqlite_%' AND m.name NOT LIKE '_cf_%' ORDER BY m.name,p.cid");return longBusinessSnapshotDigest(columns,tables,sql=>query(c,conf,sql));};
   if(smashExtraActivating){
    await proveDb(c);const current=await proveWorker(c,{fresh:false,allowCron:true});assertBindings(c,current,approval,liffId,complete,memberState,guestState,receiptUrl,true,true,true,true);
    if(smashExtraFromSurface(current)||!smashStoreFromSurface(current)||current.cron.length!==1||current.cron[0]!==CRON||messaging.fromSurface(c,current)!==oldBot||verifySchema(c,conf,schemaMode)!=='ready')stop('SMASH_EXTRA_PREFLIGHT_CHANGED');
    smashExtraBefore=smashExtraSnapshot();if(smashExtraSnapshot()!==smashExtraBefore)stop('SMASH_EXTRA_PREFLIGHT_CHANGED');
    if(!smashExtraRecovering){const p=path.join(dir,'smash-extra-preview.sql');fs.writeFileSync(p,smashExtraSql());cli(c,c.d1Token,['d1','execute','APP_NATIVE_BFF_DB','--remote','--config',conf,'--file',p,'--yes']);}
    schemaMode.smashExtraState=true;
    if(verifySchema(c,conf,schemaMode)!=='ready'||smashExtraSnapshot()!==smashExtraBefore)stop('SMASH_EXTRA_SCHEMA_OR_BUSINESS_UNKNOWN');
    console.log('ZS_APP_STAGE_SMASH_EXTRA_SCHEMA_READY: two exact empty tables; existing business and inactive program unchanged');
   }
   const validationSnapshot=()=>{const tables=expectedSchema(...Array(13).fill(true)).tables.filter(n=>!n.startsWith('app_auth_')&&!n.startsWith('app_liff_')&&n!=='app_session_windows');const columns=query(c,conf,"SELECT m.name AS table_name,p.name FROM sqlite_master m JOIN pragma_table_info(m.name) p WHERE m.type='table' AND m.name NOT LIKE 'sqlite_%' AND m.name NOT LIKE '_cf_%' ORDER BY m.name,p.cid");return longBusinessSnapshotDigest(columns,tables,sql=>query(c,conf,sql));};
   let managedBefore=null;
   if(smashManagedRequested){
    await proveDb(c);const current=await proveWorker(c,{fresh:false,allowCron:true});assertBindings(c,current,approval,liffId,complete,memberState,guestState,receiptUrl,true,true,true,true);
    if(smashManagedFromSurface(current)||!smashMutationFromSurface(current)||current.cron.length!==1||current.cron[0]!==CRON||messaging.fromSurface(c,current)!==oldBot||verifySchema(c,conf,schemaMode)!=='ready')stop('SMASH_MANAGED_PREFLIGHT_CHANGED');
    managedBefore=validationSnapshot();if(validationSnapshot()!==managedBefore)stop('SMASH_MANAGED_PREFLIGHT_CHANGED');
    if(!smashManagedRecovering)cli(c,c.d1Token,['d1','execute','APP_NATIVE_BFF_DB','--remote','--config',conf,'--file',path.join(ROOT,SMASH_MANAGED_SCHEMA),'--yes']);
    schemaMode.smashManagedState=true;const empty=query(c,conf,'SELECT COUNT(*) AS n FROM app_smash_managed_card_content');
    if(empty.length!==1||empty[0].n!==0||verifySchema(c,conf,schemaMode)!=='ready'||validationSnapshot()!==managedBefore)stop('SMASH_MANAGED_SCHEMA_OR_BUSINESS_UNKNOWN');
    console.log('ZS_APP_STAGE_SMASH_MANAGED_SCHEMA_READY: one exact empty table; existing business, cards and receipts unchanged');
   }
   let validationBefore=null;
   if(smashMutationRequested){
    await proveDb(c);const current=await proveWorker(c,{fresh:false,allowCron:true});assertBindings(c,current,approval,liffId,complete,memberState,guestState,receiptUrl,true,true,true,true);
    if(smashMutationFromSurface(current)||!smashExtraFromSurface(current)||current.cron.length!==1||current.cron[0]!==CRON||messaging.fromSurface(c,current)!==oldBot||verifySchema(c,conf,schemaMode)!=='ready')stop('SMASH_VALIDATION_PREFLIGHT_CHANGED');
    const subjects=query(c,conf,"SELECT (SELECT COUNT(*) FROM members WHERE active=1) AS active,(SELECT COUNT(*) FROM app_developer_accounts d JOIN members m USING(member_id) WHERE m.active=1 AND m.is_admin=1 AND d.elevated=1 AND d.phrase_hash IS NOT NULL) AS developer"),w=query(c,conf,smashLiveWitnessSql());
    if(subjects.length!==1||subjects[0].active!==1||subjects[0].developer!==1||w.length!==1||w[0].bad!==0)stop('SMASH_VALIDATION_NOT_PRISTINE');
    validationBefore=validationSnapshot();if(validationSnapshot()!==validationBefore||verifySchema(c,conf,schemaMode)!=='ready')stop('SMASH_VALIDATION_PREFLIGHT_CHANGED');
    schemaMode.smashMutationState=true;
   }
   // Read-only diagnosis after the 45908940182 pre-upload No-Go; no activation
   // marker, no fixture write, no new Cron. Aggregate counts only.
   if(mode==='update-schedule'&&notificationState&&!schemaMode.notificationValidationState&&!notificationFollowState){
    const diag=query(c,conf,"SELECT (SELECT COUNT(*) FROM practices WHERE practice_date='"+NOTIFICATION_VALIDATION_DATE+"') AS dates,(SELECT COUNT(*) FROM members WHERE active=1) AS active,(SELECT COUNT(*) FROM members m JOIN app_developer_accounts d USING(member_id) WHERE m.active=1 AND m.is_admin=1 AND d.elevated=1 AND d.phrase_hash IS NOT NULL) AS developer,(SELECT COUNT(*) FROM members m JOIN app_developer_accounts d USING(member_id) WHERE m.active=1 AND m.is_admin=1 AND d.elevated=1 AND d.phrase_hash IS NOT NULL AND NOT EXISTS(SELECT 1 FROM app_notification_preferences f WHERE f.member_id=m.member_id AND f.follow_enabled=0)) AS target,(SELECT COUNT(*) FROM app_notification_runs) AS runs,(SELECT COUNT(*) FROM ledger_rows WHERE kind<>'opening' AND status='confirmed' AND ledger_date>'"+NOTIFICATION_VALIDATION_DATE+"') AS locked");
    if(diag.length!==1||Object.values(diag[0]).some(v=>!Number.isSafeInteger(v)||v<0))stop('NOTIFICATION_VALIDATION_DIAGNOSTIC_UNKNOWN');
    const fixture=notificationFixtureInspect(sql=>query(c,conf,sql),c.seed);console.log('ZS_APP_STAGE_NOTIFICATION_PRIVATE_DIAG: '+JSON.stringify({...diag[0],fixture,notificationCron:notificationCronPair(surface.cron),sendEnabled:false}));
   }
   // Aggregate readiness for existing practice dates; no synthetic fixture or provider call.
   if(mode==='update-schedule'&&notificationState&&!schemaMode.notificationValidationState){
    const {notificationFollowReadinessSql,validNotificationFollowReadiness}=await import('../d1-staging/app-native/notifications.mjs'),{appNativeNowJst}=await import('../d1-staging/app-native/schedule-add.mjs');
    try{
     const readyRows=query(c,conf,notificationFollowReadinessSql(appNativeNowJst(new Date())));
     if(!validNotificationFollowReadiness(readyRows))stop('NOTIFICATION_FOLLOW_READINESS_UNKNOWN');
     console.log('ZS_APP_STAGE_NOTIFICATION_FOLLOW_READINESS: '+JSON.stringify(readyRows));
    }catch(e){if(notificationFollowRequested)throw e;console.log('ZS_APP_STAGE_NOTIFICATION_FOLLOW_READINESS_UNKNOWN: read-only diagnostic unavailable');}
   }
   // Read-only diagnosis of the reported 22:25 JST application, no names/IDs.
   if(mode==='update-schedule'&&notificationState){
    const audit=query(c,conf,"SELECT substr(datetime(timestamp_raw,'+9 hours'),1,16) AS minute,CASE WHEN operation='member.apply' THEN 'application_saved' WHEN operation='notification.setting' THEN CASE WHEN json_extract(result_json,'$.roleOperationId') IS NOT NULL THEN 'role_off' WHEN json_extract(result_json,'$.response.enabled')=0 THEN 'manual_off' ELSE 'manual_on' END ELSE 'delivery' END AS action,CASE WHEN operation='notification.setting' THEN json_extract(result_json,'$.response.kind') WHEN operation='member.apply' THEN 'application' ELSE CASE WHEN json_extract(result_json,'$.entry.reason') IN ('自動配信停止中','設定OFF','対象者なし・申請状態変更','API受付成功','API受付失敗','送信結果不明・自動再送なし','無料枠不足・上限未確認','LINE通知設定未確認') THEN json_extract(result_json,'$.entry.reason') ELSE 'other' END END AS detail,COUNT(*) AS n FROM operation_audit WHERE datetime(timestamp_raw,'+9 hours') BETWEEN '2026-11-27 22:00:00' AND '2026-11-28 23:59:59' AND (operation='notification.setting' OR operation='member.apply' OR operation IN ('notification.business.claim','notification.business.result') AND json_extract(result_json,'$.entry.kind')='application') GROUP BY minute,action,detail ORDER BY minute,action,detail LIMIT 100");
    console.log('ZS_APP_STAGE_NOTICE_ACCEPTANCE_DIAG: '+JSON.stringify(audit.map(x=>({minute:x.minute,action:x.action,detail:x.detail,n:x.n}))));
   }
   if(notificationRequested){if(tournamentRequested||smashReadRequested||smashStoreRequested||smashExtraRequested||smashMutationRequested||richV6||richV7||richV8||richV9||dailyUpgrade||notificationActivating||!oldBot||!priorTall||notificationFixtureInspect(sql=>query(c,conf,sql),c.seed)!=='absent')stop('NOTIFICATION_VALIDATION_COMBINED_OR_USED');const preflight=query(c,conf,"SELECT (SELECT COUNT(*) FROM practices WHERE practice_date='"+NOTIFICATION_VALIDATION_DATE+"') AS dates,(SELECT COUNT(*) FROM members WHERE active=1) AS active,(SELECT COUNT(*) FROM members m JOIN app_developer_accounts d USING(member_id) WHERE m.active=1 AND m.is_admin=1 AND d.elevated=1 AND d.phrase_hash IS NOT NULL AND NOT EXISTS(SELECT 1 FROM app_notification_preferences f WHERE f.member_id=m.member_id AND f.follow_enabled=0)) AS target,(SELECT COUNT(*) FROM app_notification_runs) AS runs,(SELECT COUNT(*) FROM ledger_rows WHERE kind<>'opening' AND status='confirmed' AND ledger_date>'"+NOTIFICATION_VALIDATION_DATE+"') AS locked");if(preflight.length!==1||preflight[0].dates!==0||preflight[0].active!==1||preflight[0].target!==1||preflight[0].runs!==0||preflight[0].locked!==0)stop('NOTIFICATION_VALIDATION_PREREQUISITE');schemaMode.notificationValidationState=true;}
   let memberPublicBefore=null;const memberPublicSnapshot=()=>{const tables=expectedSchema(...Array(14).fill(true)).tables.filter(n=>!n.startsWith('app_auth_')&&!n.startsWith('app_liff_')&&n!=='app_session_windows');const columns=query(c,conf,"SELECT m.name AS table_name,p.name FROM sqlite_master m JOIN pragma_table_info(m.name) p WHERE m.type='table' AND m.name NOT LIKE 'sqlite_%' AND m.name NOT LIKE '_cf_%' ORDER BY m.name,p.cid");return longBusinessSnapshotDigest(columns,tables,sql=>query(c,conf,sql));};
   if(smashMemberPublicRequested){await proveDb(c);const current=await proveWorker(c,{fresh:false,allowCron:true});assertBindings(c,current,approval,liffId,complete,memberState,guestState,receiptUrl,true,true,true,true);if(smashMemberPublicFromSurface(current)||!smashManagedFromSurface(current)||current.cron.length!==1||current.cron[0]!==CRON||messaging.fromSurface(c,current)!==oldBot||verifySchema(c,conf,schemaMode)!=='ready')stop('SMASH_MEMBER_PUBLIC_PREFLIGHT_CHANGED');memberPublicBefore=memberPublicSnapshot();}
   let sampleBefore=null;
   if(smashSamplesRequested){await proveDb(c);const current=await proveWorker(c,{fresh:false,allowCron:true});assertBindings(c,current,approval,liffId,complete,memberState,guestState,receiptUrl,true,true,true,true);if(smashSamplesFromSurface(current)||!smashMemberPublicFromSurface(current)||current.cron.length!==1||current.cron[0]!==CRON||messaging.fromSurface(c,current)!==oldBot||verifySchema(c,conf,schemaMode)!=='ready')stop('SMASH_SAMPLES_PREFLIGHT_CHANGED');sampleBefore=memberPublicSnapshot();if(!smashSamplesRecovering)cli(c,c.d1Token,['d1','execute','APP_NATIVE_BFF_DB','--remote','--config',conf,'--file',path.join(ROOT,SMASH_SAMPLE_SCHEMA),'--yes']);schemaMode.smashSamplesState=true;const seed=query(c,conf,"SELECT (SELECT COUNT(*) FROM app_smash_sample_catalog) AS n,(SELECT COUNT(*) FROM app_smash_admin_operations WHERE kind='sampleManage') AS edits");if(seed.length!==1||seed[0].n!==24||seed[0].edits!==0||verifySchema(c,conf,schemaMode)!=='ready'||memberPublicSnapshot()!==sampleBefore)stop('SMASH_SAMPLES_SCHEMA_OR_BUSINESS_UNKNOWN');console.log('ZS_APP_STAGE_SMASH_SAMPLES_SCHEMA_READY: exact 24 legacy images, existing cards and receipts unchanged');}
   if(nrRefreshRequested){
    // Enable only after a previous ordinary deployment delivered all assets.
    // No change to any catalog, inventory, ticket or draw-control row here.
    await verifyNrRefreshDelivery(c.origin,require('./my-smash-nr-art.cjs').loadNrArt(ROOT));
    await proveDb(c);const current=await proveWorker(c,{fresh:false,allowCron:true});assertBindings(c,current,approval,liffId,complete,memberState,guestState,receiptUrl,longState,developerState,pinState,masterState);
    if(smashNrRefreshFromSurface(current)||!smashSamplesFromSurface(current)||JSON.stringify(current.cron)!==JSON.stringify(prior.cron)||notificationFollowFromSurface(current)!==notificationFollowState||messaging.fromSurface(c,current)!==oldBot||verifySchema(c,conf,schemaMode)!=='ready')stop('SMASH_NR_REFRESH_PREFLIGHT_CHANGED');
    const nr=query(c,conf,"SELECT (SELECT COUNT(*) FROM app_smash_cards WHERE rarity='N') AS N,(SELECT COUNT(*) FROM app_smash_cards WHERE rarity='R') AS R,(SELECT COUNT(*) FROM app_smash_managed_card_content a JOIN app_smash_cards c USING(card_id) WHERE c.rarity IN ('N','R')) AS overrides,(SELECT COUNT(*) FROM app_smash_admin_operations WHERE kind='nrCatalogRefresh' AND COALESCE(json_extract(response_json,'$.cancelled'),0)=0) AS applied,(SELECT state FROM app_smash_ticket_program WHERE singleton_key='smash') AS program");
    if(nr.length!==1||nr[0].N!==24||nr[0].R!==12||nr[0].overrides!==0||nr[0].applied!==0||!['inactive','active'].includes(nr[0].program))stop('SMASH_NR_REFRESH_CATALOG_CONFLICT');
    console.log('ZS_APP_STAGE_SMASH_NR_REFRESH_PREFLIGHT: exact legacy 36, no override, all 80 verified delivered bytes; read only');
   }
   if(notificationFollowRequested){
    await proveDb(c);const current=await proveWorker(c,{fresh:false,allowCron:true});assertBindings(c,current,approval,liffId,complete,memberState,guestState,receiptUrl,longState,developerState,pinState,masterState);
    if(notificationFollowFromSurface(current)||!notificationApplicationFromSurface(current)||current.cron.length!==1||current.cron[0]!==CRON||messaging.fromSurface(c,current)!==oldBot||verifySchema(c,conf,schemaMode)!=='ready'||notificationFixtureInspect(sql=>query(c,conf,sql),c.seed)!=='absent')stop('NOTIFICATION_FOLLOW_PREFLIGHT_CHANGED');
    // First activation is intentionally scoped to the previously verified sole
    // active developer. Future recurring delivery requires explicit approval of
    // all eligible members, not just the first test recipient.
    const q=query(c,conf,"SELECT (SELECT COUNT(*) FROM members WHERE active=1) AS active,(SELECT COUNT(*) FROM members m JOIN app_developer_accounts d USING(member_id) WHERE m.active=1 AND m.is_admin=1 AND d.elevated=1 AND d.phrase_hash IS NOT NULL AND NOT EXISTS(SELECT 1 FROM app_notification_preferences f WHERE f.member_id=m.member_id AND f.follow_enabled=0)) AS target,(SELECT COUNT(*) FROM app_notification_runs) AS runs,(SELECT group_enabled FROM app_notification_settings WHERE singleton_key='notifications') AS groupEnabled");
    if(q.length!==1||q[0].active!==1||q[0].target!==1||q[0].runs!==0||q[0].groupEnabled!==0)stop('NOTIFICATION_FOLLOW_RECIPIENT_SCOPE');
    schemaMode.notificationFollowState=true;
    console.log('ZS_APP_STAGE_NOTIFICATION_FOLLOW_PREFLIGHT: sole existing developer with follow ON, group OFF, no previous runs or fictional fixture; no row changes');
   }
   if(entryDeployment.entryStageCoreFromSurface(prior)!==entryState||entryMenuSteadyState(prior)!==entryMenuState||JSON.stringify(entryDeployment.entryStageBenefitsStateFromSurface(prior))!==entryBenefitState)stop('ENTRY_SURFACE_CHANGED');
   if(notificationApplicationFromSurface(prior)!==applicationNoticeState)stop('APPLICATION_NOTICE_SURFACE_CHANGED');
   if(applicationNoticeRequested){
    // The first activation is limited to one already registered active administrator,
    // who is the existing elevated development account. No settings or rows are written.
    const current=await proveWorker(c,{fresh:false,allowCron:true});assertBindings(c,current,approval,liffId,complete,memberState,guestState,receiptUrl,longState,developerState,pinState,masterState);
    if(notificationApplicationFromSurface(current)||notificationValidationFromSurface(current)||current.cron.length!==1||current.cron[0]!==CRON||messaging.fromSurface(c,current)!==oldBot||verifySchema(c,conf,schemaMode)!=='ready'||notificationActivating||tournamentRequested||smashReadRequested||smashStoreRequested||smashExtraRequested||smashMutationRequested||smashManagedRequested||smashMemberPublicRequested||smashSamplesRequested||richV6||richV7||richV8||richV9||dailyUpgrade)stop('APPLICATION_NOTICE_PREFLIGHT_CHANGED');
    const recipients=query(c,conf,"SELECT (SELECT COUNT(*) FROM members WHERE active=1 AND is_admin=1) AS admins,(SELECT COUNT(*) FROM members m JOIN app_developer_accounts d USING(member_id) WHERE m.active=1 AND m.is_admin=1 AND d.elevated=1 AND d.phrase_hash IS NOT NULL) AS developer,(SELECT COUNT(*) FROM members m WHERE m.active=1 AND m.is_admin=1 AND COALESCE((SELECT json_extract(a.result_json,'$.response.enabled') FROM operation_audit a WHERE a.operation='notification.setting' AND a.target_id='notifications:admin:application:'||m.member_id ORDER BY a.rowid DESC LIMIT 1),(SELECT json_extract(a.result_json,'$.response.enabled') FROM operation_audit a WHERE a.operation='notification.setting' AND a.target_id='notifications:admin:'||m.member_id ORDER BY a.rowid DESC LIMIT 1),1)=1) AS recipients,COALESCE((SELECT json_extract(result_json,'$.response.enabled') FROM operation_audit WHERE operation='notification.setting' AND target_id='notifications:application' ORDER BY rowid DESC LIMIT 1),1) AS sharedOn");
    if(recipients.length!==1||recipients[0].admins!==1||recipients[0].developer!==1||![0,1].includes(recipients[0].recipients)||![0,1].includes(recipients[0].sharedOn))stop('APPLICATION_NOTICE_RECIPIENT_SCOPE');
    console.log('ZS_APP_STAGE_APPLICATION_NOTICE_PREFLIGHT: '+JSON.stringify(recipients[0]));
   }
   let entryBefore=null;
   const entrySnapshot=()=>{const tables=objects(c,conf,'table').filter(n=>!n.startsWith('app_entry_')&&!n.startsWith('app_auth_')&&!n.startsWith('app_liff_')&&n!=='app_session_windows');const columns=query(c,conf,"SELECT m.name AS table_name,p.name FROM sqlite_master m JOIN pragma_table_info(m.name) p WHERE m.type='table' AND m.name NOT LIKE 'sqlite_%' AND m.name NOT LIKE '_cf_%' ORDER BY m.name,p.cid");return longBusinessSnapshotDigest(columns,tables,sql=>query(c,conf,sql));};
   if(entryRequested){
    await proveDb(c);const current=await proveWorker(c,{fresh:false,allowCron:true});
    assertBindings(c,current,approval,liffId,complete,memberState,guestState,receiptUrl,longState,developerState,pinState,masterState);
    if(entryDeployment.entryStageCoreFromSurface(current)||JSON.stringify(current.cron)!==JSON.stringify(prior.cron)||messaging.fromSurface(c,current)!==oldBot||verifySchema(c,conf,schemaMode)!=='ready')stop('ENTRY_PREFLIGHT_CHANGED');
    entryBefore=entrySnapshot();if(entrySnapshot()!==entryBefore)stop('ENTRY_BUSINESS_CHANGED_BEFORE');
    // No automatic recovery of partial or ambiguous DDL; exact absent witness above.
    cli(c,c.d1Token,['d1','execute','APP_NATIVE_BFF_DB','--remote','--config',conf,'--file',path.join(ROOT,ENTRY_SCHEMA),'--yes']);
    schemaMode.entryState=true;
    entryDeployment.inspectEntryDeployment(sql=>query(c,conf,sql),{expect:'fresh'});
    if(verifySchema(c,conf,schemaMode)!=='ready'||entrySnapshot()!==entryBefore)stop('ENTRY_SCHEMA_OR_BUSINESS_UNKNOWN');
    console.log('ZS_APP_STAGE_ENTRY_SCHEMA_READY: exact additive schema and prior business snapshot; no real notification, reward, or menu binding');
   }
   if(entryUpgradeRequested){
    if(!entryState||!complete||!memberState||!guestState||!receiptUrl||!oldBot||!masterState||!priorTall||!smashSamplesState||!smashMemberPublicState||!nrRefreshState||!notificationFollowState||!notificationCronPair(surface.cron)||liffId!=='2012771887-50YzlwL5'||c.channel!=='2012771887'||c.messaging?.channel!=='2012782629')stop('ENTRY_UPGRADE_SCOPE');
    await entryStageUpgrade.runUpgrade({c,env:process.env,mode,surface:prior,read:sql=>query(c,conf,sql),get:kind=>kind==='deployment'?cf(c,c.workerToken,prefix+'/deployments'):cf(c,c.d1Token,'/d1/database/'+c.id+'/time_travel/bookmark'),fetcher:fetch,expectedVersion:entryUpgradePriorVersion,budget:c.entryUpgradeBudget,quotaWitness:entryQuotaWitness,assertMain:()=>{const remote=cp.execFileSync('git',['ls-remote','origin','refs/heads/main'],{cwd:ROOT,encoding:'utf8',timeout:15000}).trim().split(/\s+/);if(remote.length!==2||remote[0]!==process.env.GITHUB_SHA||remote[1]!=='refs/heads/main')stop('ENTRY_UPGRADE_MAIN_CHANGED');},record:value=>console.log('ZS_APP_STAGE_ENTRY_UPGRADE: '+JSON.stringify(value))});
    // The successful batch has already checked the entire current entry namespace
    // and claims/schedules/rewards within the transaction. Upload the Worker now;
    // do not delay it with a duplicate full snapshot or automatic rollback.
    schemaMode.entryVersion='current';
   }
   let receiptManagementBefore=null;
   const receiptManagementSnapshot=(withCash=false)=>{
    const tables=receiptManagementSnapshotTables(withCash);
    const columns=query(c,conf,"SELECT m.name AS table_name,p.name FROM sqlite_master m JOIN pragma_table_info(m.name) p WHERE m.type='table' AND m.name NOT LIKE 'sqlite_%' AND m.name NOT LIKE '_cf_%' ORDER BY m.name,p.cid");
    return longBusinessSnapshotDigest(columns,tables,sql=>query(c,conf,sql));
   };
   if(receiptManagementRequested){
    await proveDb(c);const current=await proveWorker(c,{fresh:false,allowCron:complete});
    assertBindings(c,current,approval,liffId,complete,memberState,guestState,receiptUrl,longState,developerState,pinState,masterState);
    if(receiptManagementFromSurface(current)||receiptFromSurface(current)!==receiptUrl||JSON.stringify(current.cron)!==JSON.stringify(prior.cron)||messaging.fromSurface(c,current)!==oldBot||verifySchema(c,conf,schemaMode)!=='ready')stop('RECEIPT_MANAGEMENT_PREFLIGHT_CHANGED');
    const inventory=query(c,conf,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_receipt_%'");
    const store=await receiptStore(c,receiptUrl),probe=await store.probe(),plan=activationPlan(inventory,probe);
    await verifyReceiptState(c,conf);
    receiptManagementBefore=receiptManagementSnapshot();
    const bookmark=await cf(c,c.d1Token,'/d1/database/'+c.id+'/time_travel/bookmark');
    if(typeof bookmark?.bookmark!=='string'||bookmark.bookmark.length<10)stop('RECEIPT_MANAGEMENT_RECOVERY_POINT_UNKNOWN');
    if(receiptManagementSnapshot()!==receiptManagementBefore)stop('RECEIPT_MANAGEMENT_BUSINESS_CHANGED_BEFORE');
    console.log('ZS_APP_STAGE_RECEIPT_MANAGEMENT_PREFLIGHT: exact dedicated stage, six original guards, signed v3 adapter, Time Travel point verified; no receipt files or business rows written');
    await executeActivation(c,plan);
    if(!receiptGuardState(c,conf).installed||verifySchema(c,conf,schemaMode)!=='ready'||receiptManagementSnapshot()!==receiptManagementBefore)stop('RECEIPT_MANAGEMENT_DDL_OR_BUSINESS_UNKNOWN');
    await verifyReceiptState(c,conf);
    requireReceiptManagementReady({enabled:true,installed:true,probe:await store.probe()});
    console.log('ZS_APP_STAGE_RECEIPT_MANAGEMENT_SCHEMA_READY: exact ten guards, business snapshot unchanged, signed v3 adapter verified');
   }
   let recoveryBefore=null;
   if(receiptRecoveryRequested){
    // This is an explicit one-time stage-only schema activation, not a data
    // repair. Existing normal/strict quota gate has already run; recheck fresh
    // Analytics and current main immediately before the atomic DDL.
    await proveDb(c);const current=await proveWorker(c,{fresh:false,allowCron:complete});
    assertBindings(c,current,approval,liffId,complete,memberState,guestState,receiptUrl,longState,developerState,pinState,masterState);
    if(receiptRecoveryFromSurface(current)||!receiptManagementFromSurface(current)||receiptFromSurface(current)!==receiptUrl||JSON.stringify(current.cron)!==JSON.stringify(prior.cron)||messaging.fromSurface(c,current)!==oldBot||verifySchema(c,conf,schemaMode)!=='ready')stop('RECEIPT_RECOVERY_PREFLIGHT_CHANGED');
    const inventory=query(c,conf,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_receipt_%'");
    const store=await receiptStore(c,receiptUrl),probe=await store.probeV2(),plan=recoveryActivationPlan(inventory,probe);
    await verifyReceiptState(c,conf);
    recoveryBefore=receiptManagementSnapshot();
    const bookmark=await cf(c,c.d1Token,'/d1/database/'+c.id+'/time_travel/bookmark');
    if(typeof bookmark?.bookmark!=='string'||bookmark.bookmark.length<10)stop('RECEIPT_RECOVERY_POINT_UNKNOWN');
    if(receiptManagementSnapshot()!==recoveryBefore)stop('RECEIPT_RECOVERY_BUSINESS_CHANGED_BEFORE');
    const quota=await quotaPolicy.checkQuota({account:c.account,token:process.env.ZS_APP_STAGE_ANALYTICS_TOKEN});
    if(!quota.withinReserve||quota.rowsRead+300000>=3500000||quota.rowsWritten+1000>=70000)stop('RECEIPT_RECOVERY_QUOTA_RESERVE');
    console.log('ZS_APP_STAGE_RECEIPT_RECOVERY_QUOTA: '+JSON.stringify(quota));
    const latest=cp.execFileSync('git',['ls-remote','origin','refs/heads/main'],{cwd:ROOT,encoding:'utf8',timeout:15000}).trim().split(/\s+/);
    if(latest.length!==2||latest[0]!==process.env.GITHUB_SHA||latest[1]!=='refs/heads/main')stop('RECEIPT_RECOVERY_MAIN_CHANGED');
    console.log('ZS_APP_STAGE_RECEIPT_RECOVERY_PREFLIGHT: exact 10 triggers, signed v2, scoped stage, recovery point; no business row changes');
    await executeActivation(c,plan);
    if(!receiptGuardState(c,conf).recoveryInstalled||verifySchema(c,conf,schemaMode)!=='ready'||receiptManagementSnapshot()!==recoveryBefore)stop('RECEIPT_RECOVERY_DDL_OR_BUSINESS_UNKNOWN');
    await verifyReceiptState(c,conf);
    requireRecoveryReady({enabled:true,state:receiptGuardState(c,conf),probe:await store.probeV2()});
    console.log('ZS_APP_STAGE_RECEIPT_RECOVERY_SCHEMA_READY: exact 13 guards and business snapshot unchanged');
   }
   let closeBefore=null;
   if(receiptCloseRequested){
    // A separate, schema-only activation. Never close an actual claim here.
    // The workflow is main-only, first attempt, shared serialized deployment.
    await proveDb(c);const current=await proveWorker(c,{fresh:false,allowCron:complete});
    assertBindings(c,current,approval,liffId,complete,memberState,guestState,receiptUrl,longState,developerState,pinState,masterState);
    if(receiptCloseFromSurface(current)||!receiptRecoveryFromSurface(current)||!receiptManagementFromSurface(current)||receiptFromSurface(current)!==receiptUrl||JSON.stringify(current.cron)!==JSON.stringify(prior.cron)||messaging.fromSurface(c,current)!==oldBot||verifySchema(c,conf,schemaMode)!=='ready')stop('RECEIPT_CLOSE_PREFLIGHT_CHANGED');
    const inventory=query(c,conf,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_receipt_%'");
    const store=await receiptStore(c,receiptUrl),probe=await store.probeClose(),plan=closeActivationPlan(inventory,probe);
    await verifyReceiptState(c,conf);
    closeBefore=receiptManagementSnapshot();
    const bookmark=await cf(c,c.d1Token,'/d1/database/'+c.id+'/time_travel/bookmark');
    if(typeof bookmark?.bookmark!=='string'||bookmark.bookmark.length<10)stop('RECEIPT_CLOSE_RECOVERY_POINT_UNKNOWN');
    if(receiptManagementSnapshot()!==closeBefore)stop('RECEIPT_CLOSE_BUSINESS_CHANGED_BEFORE');
    const quota=await quotaPolicy.checkQuota({account:c.account,token:process.env.ZS_APP_STAGE_ANALYTICS_TOKEN});
    if(!quota.withinReserve||quota.rowsRead+300000>=3500000||quota.rowsWritten+1000>=70000)stop('RECEIPT_CLOSE_QUOTA_RESERVE');
    console.log('ZS_APP_STAGE_RECEIPT_CLOSE_QUOTA: '+JSON.stringify(quota));
    const latest=cp.execFileSync('git',['ls-remote','origin','refs/heads/main'],{cwd:ROOT,encoding:'utf8',timeout:15000}).trim().split(/\s+/);
    if(latest.length!==2||latest[0]!==process.env.GITHUB_SHA||latest[1]!=='refs/heads/main')stop('RECEIPT_CLOSE_MAIN_CHANGED');
    console.log('ZS_APP_STAGE_RECEIPT_CLOSE_PREFLIGHT: exact 13 triggers, signed permanent fence capability, recovery point, no business changes');
    await executeActivation(c,plan);
    if(!receiptGuardState(c,conf).closeInstalled||verifySchema(c,conf,schemaMode)!=='ready'||receiptManagementSnapshot()!==closeBefore)stop('RECEIPT_CLOSE_DDL_OR_BUSINESS_UNKNOWN');
    await verifyReceiptState(c,conf);
    requireCloseReady({enabled:true,state:receiptGuardState(c,conf),probe:await store.probeClose()});
    console.log('ZS_APP_STAGE_RECEIPT_CLOSE_SCHEMA_READY: exact 16 guards and business snapshot unchanged');
   }
   let financeBefore=null;
   if(financeRecoveryRequested){
    // Schema-only activation of three independent immutable audit guards.
    // Do not close any real operation or touch cash, ledger or receipt rows.
    await proveDb(c);const current=await proveWorker(c,{fresh:false,allowCron:complete});
    assertBindings(c,current,approval,liffId,complete,memberState,guestState,receiptUrl,longState,developerState,pinState,masterState);
    if(financeDeployment.financeRecoveryFromSurface(current)||!receiptCloseFromSurface(current)||receiptFromSurface(current)!==receiptUrl||JSON.stringify(current.cron)!==JSON.stringify(prior.cron)||messaging.fromSurface(c,current)!==oldBot||verifySchema(c,conf,schemaMode)!=='ready'||!receiptGuardState(c,conf).closeInstalled)stop('FINANCE_RECOVERY_PREFLIGHT_CHANGED');
    if(!await financeDeployment.inspectFinanceRecoveryGate(c,fetch,false))stop('FINANCE_RECOVERY_FLAG_OFF_WITNESS');
    const inventory=query(c,conf,financeDeployment.namespaceSql),plan=financeDeployment.financeActivationPlan(inventory);
    await verifyReceiptState(c,conf);
    financeBefore=receiptManagementSnapshot(true);
    const bookmark=await cf(c,c.d1Token,'/d1/database/'+c.id+'/time_travel/bookmark');
    if(typeof bookmark?.bookmark!=='string'||bookmark.bookmark.length<10)stop('FINANCE_RECOVERY_POINT_UNKNOWN');
    if(receiptManagementSnapshot(true)!==financeBefore)stop('FINANCE_RECOVERY_BUSINESS_CHANGED_BEFORE');
    const quota=await quotaPolicy.checkQuota({account:c.account,token:process.env.ZS_APP_STAGE_ANALYTICS_TOKEN});
    if(!quota.withinReserve||quota.rowsRead+500000>=3500000||quota.rowsWritten+1000>=70000)stop('FINANCE_RECOVERY_QUOTA_RESERVE');
    console.log('ZS_APP_STAGE_FINANCE_RECOVERY_QUOTA: '+JSON.stringify(quota));
    const latest=cp.execFileSync('git',['ls-remote','origin','refs/heads/main'],{cwd:ROOT,encoding:'utf8',timeout:15000}).trim().split(/\s+/);
    if(latest.length!==2||latest[0]!==process.env.GITHUB_SHA||latest[1]!=='refs/heads/main')stop('FINANCE_RECOVERY_MAIN_CHANGED');
    console.log('ZS_APP_STAGE_FINANCE_RECOVERY_PREFLIGHT: exact empty finance namespace, 16 receipt guards, recovery point, business snapshot unchanged');
    await executeActivation(c,plan);
    if(!financeDeployment.financeSchemaState(query(c,conf,financeDeployment.namespaceSql)).installed||!receiptGuardState(c,conf).closeInstalled||verifySchema(c,conf,schemaMode)!=='ready'||receiptManagementSnapshot(true)!==financeBefore)stop('FINANCE_RECOVERY_DDL_OR_BUSINESS_UNKNOWN');
    await verifyReceiptState(c,conf);
    console.log('ZS_APP_STAGE_FINANCE_RECOVERY_SCHEMA_READY: exact 3 additional guards, 16 receipt guards retained, no business changes');
   }
   // Actual all-user SELECT before ordinary stage upload; aggregate only.
   if((postRecovery||repairDeploy||require('./ordinary-stage-recovery.cjs').ordinaryUpdateScopeAllowed(process.env,mode))&&developerState&&smashStoreState&&tournamentState&&notificationState){
    const audit=await import('../d1-staging/app-native/developer-audit.mjs');
    const entry=audit.auditEntrySchemaState(query(c,conf,audit.auditEntrySchemaQuery()));
    const witnesses=audit.auditReadWitnessSql(new Date(),entry,{store:smashStoreState,managed:smashManagedState});
    if(witnesses.length<1||witnesses.length>16)stop('AUDIT_HISTORY_WITNESS_PLAN');
    for(const w of witnesses){
     // Fixed internal namespace only. No identifiers, SQL or raw row data.
     console.log('ZS_APP_STAGE_AUDIT_HISTORY_SOURCE: '+w.source);
     const rows=query(c,conf,w.sql);
     if(rows.length!==1||!Number.isSafeInteger(rows[0].n)||rows[0].n<0||rows[0].n>51||rows[0].n!==rows[0].unique_n||rows[0].invalid_n!==0||!Number.isSafeInteger(rows[0].projection_shape))stop('AUDIT_HISTORY_READ_WITNESS_FAILED');
    }
    console.log('ZS_APP_STAGE_AUDIT_HISTORY_READ_READY: '+witnesses.length+' source statements; all-user and automatic; aggregate only, no writes');
    const latest=audit.auditLastOperationWitnessSql(entry);
    if(latest.length<1||latest.length>10)stop('AUDIT_LAST_OPERATION_WITNESS_PLAN');
    for(const w of latest){
     const rows=query(c,conf,w.sql);
     if(rows.length!==1||!Number.isSafeInteger(rows[0].n)||rows[0].n<0||rows[0].n>1000||rows[0].n!==rows[0].unique_n||rows[0].invalid_n!==0)stop('AUDIT_LAST_OPERATION_WITNESS_FAILED');
    }
    console.log('ZS_APP_STAGE_AUDIT_LAST_OPERATION_READY: '+latest.length+' source aggregates; no identities or raw histories, no writes');
   }
   // The old Worker has no access binding and cannot write the new table.
   // Complete all prior business witnesses before the additive DDL. A lost
   // response is a hard stop; the schema/flag mismatch cannot auto-replay.
   if(lastAccessRequested){
    if(!pdfAssets||friendshipRequested||postRecovery||repairDeploy||optionalReceiptRequested)stop('LAST_ACCESS_COMBINED');
    lastAccessDeploy.assertTarget(c);
    const before=lastAccessDeploy.activationPlan(query(c,conf,lastAccessDeploy.namespaceSql));
    const bookmark=await cf(c,c.d1Token,'/d1/database/'+c.id+'/time_travel/bookmark');
    if(typeof bookmark?.bookmark!=='string'||bookmark.bookmark.length<10)stop('LAST_ACCESS_BOOKMARK_UNKNOWN');
    await proveDb(c);
    const current=await proveWorker(c,{fresh:false,allowCron:complete});
    assertBindings(c,current,approval,liffId,complete,memberState,guestState,receiptUrl,longState,developerState,pinState,masterState);
    if(lastAccessDeploy.fromSurface(current)||optionalSurfaceDigest(current)!==optionalSurfaceDigest(prior)||optionalDeployment.optionalFromSurface(current)!==optionalReceiptOn)stop('LAST_ACCESS_SURFACE_CHANGED');
    assertLastAccessMain();await lastAccessDeploy.requireQuota(c,process.env.ZS_APP_STAGE_ANALYTICS_TOKEN);assertLastAccessMain();
    console.log('ZS_APP_STAGE_LAST_ACCESS_DDL_DISPATCH');
    await require('./receipt-management-deployment.cjs').executeActivation(c,before);
    if(!lastAccessDeploy.schemaState(query(c,conf,lastAccessDeploy.namespaceSql)))stop('LAST_ACCESS_SCHEMA_UNKNOWN');
    const rows=query(c,conf,'SELECT COUNT(*) AS n FROM app_member_last_access');if(rows.length!==1||rows[0].n!==0)stop('LAST_ACCESS_SCHEMA_UNKNOWN');
    schemaMode.lastAccessState=true;
    console.log('ZS_APP_STAGE_LAST_ACCESS_SCHEMA_READY: exact empty additive table; no member data imported');
    await lastAccessDeploy.requireQuota(c,process.env.ZS_APP_STAGE_ANALYTICS_TOKEN);assertLastAccessMain();
   }
   let friendshipBot=null;
    if(friendshipRequested){
     friendshipBot=memberFriendshipDeploy.verifyProof(c,oldBot,await messaging.preflight(c,oldBot));
     const latest=cp.execFileSync('git',['ls-remote','origin','refs/heads/main'],{cwd:ROOT,encoding:'utf8',timeout:15000}).trim().split(/\s+/);
     if(latest.length!==2||latest[0]!==process.env.GITHUB_SHA||latest[1]!=='refs/heads/main')stop('MEMBER_FRIENDSHIP_MAIN_CHANGED');
     console.log('ZS_APP_STAGE_MEMBER_FRIENDSHIP_LINK_PROVEN: validation linked basic ID and existing bot/endpoint match; no LINE message');
    }
    let entryMenuPriorVersion=null;
    if(entryRev4Sync){
     assertRev4MenuMain();
     const proof=await messaging.preflight(c,oldBot),catalog=await richMenu.verifyEntryRev4Prepared(c,proof,liffId,tallId,{assertMain:assertRev4MenuMain});
     console.log('ZS_APP_STAGE_ENTRY_REV4_SYNC_CATALOG: '+JSON.stringify(catalog));
     const fresh=await proveWorker(c,{fresh:false,allowCron:true});
     assertBindings(c,fresh,approval,liffId,complete,memberState,guestState,receiptUrl,longState,developerState,pinState,masterState);
     if(entryMenuSteadyState(fresh)||!entryDeployment.entryStageCoreFromSurface(fresh)||!notificationCronPair(fresh.cron)||messaging.fromSurface(c,fresh)!==oldBot||tallFromSurface(c,fresh,liffId)!==tallId)stop('ENTRY_REV4_SYNC_SURFACE_CHANGED');
     entryMenuPriorVersion=entryStageUpgrade.activeVersion(await cf(c,c.workerToken,prefix+'/deployments'));
     const counts=query(c,conf,'SELECT (SELECT COUNT(*) FROM members WHERE active=1) AS active,(SELECT COUNT(*) FROM app_entry_schedule_options) AS scheduleOptions');
     if(counts.length!==1||!['active','scheduleOptions'].every(k=>Number.isSafeInteger(counts[0][k])&&counts[0][k]>=0))stop('ENTRY_REV4_SYNC_COUNTS_UNKNOWN');
     console.log('ZS_APP_STAGE_ENTRY_REV4_SYNC_RECOVERY: '+JSON.stringify({prior:entryMenuPriorVersion,cron:fresh.cron,active:counts[0].active,scheduleOptions:counts[0].scheduleOptions,newTicksPerDay:288}));
     await quotaPolicy.requireOrdinaryQuota({account:c.account,token:process.env.ZS_APP_STAGE_ANALYTICS_TOKEN,env:process.env});
     await registerEntryMenuCron(c);
     console.log('ZS_APP_STAGE_ENTRY_REV4_SYNC_CRON_ACK: exact existing two plus five-minute schedule; no enabling bindings yet');
    }
    let entryBenefitsPlan=null;
    if(entryBenefitsApproval){
     if(!pdfAssets||postRecovery||repairDeploy)stop('ENTRY_BENEFITS_ACTIVATION_SCOPE');
     c.assertEntryBenefitsMain();c.assertEntryBenefitsWindow();
     entryBenefitsPlan=entryDeployment.entryStageBenefitsInitialPlan(prior,entryBenefitsApproval.from,new Date());
     entryDeployment.verifyEntryBenefitsRecipientScope(query(c,conf,entryDeployment.entryBenefitsRecipientsSql),entryBenefitsApproval.counts);
     await quotaPolicy.requireOrdinaryQuota({account:c.account,token:process.env.ZS_APP_STAGE_ANALYTICS_TOKEN,env:process.env});
     c.assertEntryBenefitsMain();c.assertEntryBenefitsWindow();
     c.entryBenefitsPlan=entryBenefitsPlan;
     console.log('ZS_APP_STAGE_ENTRY_BENEFITS_PREFLIGHT: exact approved anonymous counts, fixed future boundary, no historical replay');
    }
    // #1121: one aggregate read within an already-needed ordinary stage rollout,
    // only while benefits are absent. It is diagnostic, not permission to enable.
    // Do not block unrelated ordinary updates if the diagnostic is unavailable.
    if(ordinaryCodeUpdate&&entryState&&entryMenuState&&entryBenefitState==='null'&&entryMenuCronTriple(prior.cron)&&liffId==='2012771887-50YzlwL5'&&c.channel==='2012771887'&&c.messaging?.channel==='2012782629'){
     try{
      const counts=entryDeployment.inspectEntryBenefitsRecipientScope(query(c,conf,entryDeployment.entryBenefitsRecipientsSql));
      console.log('ZS_APP_STAGE_ENTRY_BENEFITS_SCOPE_OBSERVED: '+JSON.stringify(counts));
     }catch{console.log('ZS_APP_STAGE_ENTRY_BENEFITS_SCOPE_UNKNOWN');}
    }
   if(!pinInspecting&&!postRecovery){if(entryRev4Menu||entryRev4Sync)assertRev4MenuMain();if(ordinaryCodeUpdate){const current=cp.execFileSync('git',['ls-remote','origin','refs/heads/main'],{cwd:ROOT,encoding:'utf8',timeout:15000}).trim().split(/\s+/);if(current.length!==2||current[0]!==process.env.GITHUB_SHA||current[1]!=='refs/heads/main')stop('ORDINARY_MAIN_CHANGED');}require('./stage-entry-transfer-do-deployment.cjs').requireUploadPlan(schemaMode.entryState,prior,earlyEntryCompute);if(ordinaryCodeUpdate&&Boolean(earlyEntryCompute)!==Boolean(schemaMode.entryState))stop('ENTRY_TRANSFER_DO_PREIMAGE_CHANGED');if(ordinaryCodeUpdate&&schemaMode.entryState){const compute=require('./stage-entry-transfer-do-deployment.cjs');const freshDoSurface=await proveWorker(c,{fresh:false,allowCron:complete});const surfaceKey=x=>JSON.stringify([x.settings.bindings.slice().sort((a,b)=>a.name.localeCompare(b.name)),x.secrets.slice().sort((a,b)=>a.name.localeCompare(b.name)),x.cron]);if(surfaceKey(freshDoSurface)!==surfaceKey(prior))stop('ENTRY_TRANSFER_DO_PREIMAGE_CHANGED');c.entryTransferComputePlan=await compute.prepare(c,freshDoSurface);if(!earlyEntryCompute||JSON.stringify(c.entryTransferComputePlan)!==JSON.stringify(earlyEntryCompute))stop('ENTRY_TRANSFER_DO_PREIMAGE_CHANGED');const latest=cp.execFileSync('git',['ls-remote','origin','refs/heads/main'],{cwd:ROOT,encoding:'utf8',timeout:15000}).trim().split(/\s+/);if(latest.length!==2||latest[0]!==process.env.GITHUB_SHA||latest[1]!=='refs/heads/main')stop('ORDINARY_MAIN_CHANGED');}stageWitnessPhase('UPLOAD_REQUESTED');await upload(c,fs.readFileSync(path.join(out,modules[0].name),'utf8'),fetch,{preserve:true,pdfAssets,enableLastAccess:lastAccessRequested,enableFriendshipBot:friendshipBot,messagingBot:messagingProof?.bot||null,enableLong:longActivating,enableDeveloper:developerActivating,enablePin:pinActivating||pinResuming,enableMaster:masterActivating,tallLiffId:richTall?tallId:null,enableNotifications:notificationActivating,enableTournament:tournamentActivating,enableSmashRead:smashReadActivating,enableSmashStore:smashStoreActivating,enableSmashExtra:smashExtraActivating,enableSmashMutation:smashMutationRequested,enableSmashManaged:smashManagedRequested,enableSmashMemberPublic:smashMemberPublicRequested,enableSmashSamples:smashSamplesRequested,enableNotificationValidation:notificationRequested,enableApplicationNotice:applicationNoticeRequested,enableNotificationFollow:notificationFollowRequested,enableNrRefresh:nrRefreshRequested,enableEntryCore:entryRequested,enableReceiptManagement:receiptManagementRequested,enableReceiptRecovery:receiptRecoveryRequested,enableReceiptClose:receiptCloseRequested,enableFinanceRecovery:financeRecoveryRequested,enableEntryMenuSync:entryRev4Sync,enableEntryBenefits:entryBenefitsPlan});stageUploadAcknowledged=true;console.log('ZS_APP_STAGE_WORKER_UPLOAD_ACK');if(ordinaryCodeUpdate||entryBenefitsPlan)await settleOrdinaryStageUpload();}
   stageWitnessPhase('POST_UPLOAD_SURFACE_AND_SCHEMA');
   const after=await proveWorker(c,{fresh:false,allowCron:complete});if(c.entryTransferComputePlan){const namespace=await require('./stage-entry-transfer-do-deployment.cjs').verify(c,after,c.entryTransferComputePlan);const deployment=entryStageUpgrade.activeVersion(await cf(c,c.workerToken,prefix+'/deployments'));console.log('ZS_ENTRY_TRANSFER_DO_STAGE_READY: '+JSON.stringify({...deployment,namespace,revision:process.env.GITHUB_SHA,health:'active'}));}if(lastAccessDeploy.fromSurface(after)!==schemaMode.lastAccessState)stop('LAST_ACCESS_ACTIVATION_WITNESS');if(memberFriendshipDeploy.fromSurface(c,after,oldBot)!==(friendshipState||friendshipRequested))stop('MEMBER_FRIENDSHIP_ACTIVATION_WITNESS');if(friendshipRequested)console.log('ZS_APP_STAGE_MEMBER_FRIENDSHIP_BINDING_READY: exact independent binding readback; authenticated real API result requires device');if(entryUpgradeRequested){const deployed=entryStageUpgrade.activeVersion(await cf(c,c.workerToken,prefix+'/deployments'));if(deployed.version===entryUpgradePriorVersion.version||deployed.deployment===entryUpgradePriorVersion.deployment)stop('ENTRY_UPGRADE_WORKER_VERSION_UNCONFIRMED');console.log('ZS_APP_STAGE_ENTRY_UPGRADE_WORKER: '+JSON.stringify(deployed));}if(receiptManagementFromSurface(after)!==(receiptManagementOn||receiptManagementRequested))stop('RECEIPT_MANAGEMENT_ACTIVATION_WITNESS');if(receiptRecoveryFromSurface(after)!==(receiptRecoveryOn||receiptRecoveryRequested))stop('RECEIPT_RECOVERY_ACTIVATION_WITNESS');if(receiptCloseFromSurface(after)!==(receiptCloseOn||receiptCloseRequested))stop('RECEIPT_CLOSE_ACTIVATION_WITNESS');if(financeDeployment.financeRecoveryFromSurface(after)!==(financeRecoveryOn||financeRecoveryRequested))stop('FINANCE_RECOVERY_SURFACE_CHANGED');if(optionalDeployment.optionalFromSurface(after)!==optionalReceiptOn)stop('OPTIONAL_RECEIPT_SURFACE_CHANGED');if(entryDeployment.entryStageCoreFromSurface(after)!==schemaMode.entryState||entryMenuSteadyState(after)!==(entryMenuState||entryRev4Sync)||JSON.stringify(entryDeployment.entryStageBenefitsStateFromSurface(after))!==(entryBenefitsPlan?JSON.stringify(entryBenefitsPlan.state):entryBenefitState))stop('ENTRY_ACTIVATION_WITNESS');if(entryBenefitsPlan){entryDeployment.verifyEntryStageBenefitsInitialReadback(prior,after,entryBenefitsPlan);console.log('ZS_APP_STAGE_ENTRY_BENEFITS_BINDINGS_READY: exact three bindings, preserved others and Cron; actual notification and reward unverified');}if(notificationApplicationFromSurface(after)!==(applicationNoticeState||applicationNoticeRequested))stop('APPLICATION_NOTICE_ACTIVATION_WITNESS');if(notificationFollowFromSurface(after)!==(notificationFollowState||notificationFollowRequested))stop('NOTIFICATION_FOLLOW_ACTIVATION_WITNESS');if(smashNrRefreshFromSurface(after)!==(nrRefreshState||nrRefreshRequested))stop('SMASH_NR_REFRESH_ACTIVATION_WITNESS');if((entryRev4Sync?!entryMenuCronTriple(after.cron):JSON.stringify(after.cron)!==JSON.stringify(prior.cron))||completeFromSurface(after)!==complete||memberFromSurface(after)!==memberState||guestFromSurface(after)!==guestState||receiptFromSurface(after)!==receiptUrl||longFromSurface(after)!==schemaMode.longState||developerFromSurface(after)!==schemaMode.developerState||pinFromSurface(after)!==schemaMode.pinState||masterFromSurface(after)!==schemaMode.masterState||notificationFromSurface(after)!==schemaMode.notificationState||tournamentFromSurface(after)!==schemaMode.tournamentState||smashReadFromSurface(after)!==schemaMode.smashReadState||smashStoreFromSurface(after)!==schemaMode.smashStoreState||smashExtraFromSurface(after)!==schemaMode.smashExtraState||smashMutationFromSurface(after)!==schemaMode.smashMutationState||smashManagedFromSurface(after)!==schemaMode.smashManagedState||smashMemberPublicFromSurface(after)!==smashMemberPublicAfter||smashSamplesFromSurface(after)!==schemaMode.smashSamplesState||notificationValidationFromSurface(after)!==schemaMode.notificationValidationState)stop('SCHEDULE_SURFACE_CHANGED');assertBindings(c,after,approval,liffId,complete,memberState,guestState,receiptUrl,schemaMode.longState,schemaMode.developerState,schemaMode.pinState,schemaMode.masterState);if(messaging.fromSurface(c,after)!==(messagingProof?.bot||oldBot)||tallFromSurface(c,after,liffId)!==tallId)stop('MESSAGING_SURFACE_CHANGED');if(verifySchema(c,conf,schemaMode)!=='ready')stop('SCHEDULE_SETUP_CHANGED');
   if(longActivating&&longBusinessSnapshot(c,conf)!==longBefore)stop('LONG_BUSINESS_CHANGED');
   if(developerActivating&&longBusinessSnapshot(c,conf)!==developerBefore)stop('DEVELOPER_BUSINESS_CHANGED');
   if((pinActivating||pinRecovering)&&longBusinessSnapshot(c,conf,true)!==pinBefore)stop('PIN_BUSINESS_CHANGED');
   if(masterActivating&&longBusinessSnapshot(c,conf,true,true)!==masterBefore)stop('MASTER_BUSINESS_CHANGED');
   if(notificationActivating&&notificationSnapshot()!==notificationBefore)stop('NOTIFICATION_BUSINESS_CHANGED');
   if(entryRequested&&entrySnapshot()!==entryBefore)stop('ENTRY_BUSINESS_CHANGED_AFTER');
   if(tournamentActivating&&tournamentSnapshot()!==tournamentBefore)stop('TOURNAMENT_BUSINESS_CHANGED');
   if(smashReadActivating&&smashReadSnapshot()!==smashReadBefore)stop('SMASH_READ_BUSINESS_CHANGED');
   if(smashStoreActivating&&smashStoreSnapshot()!==smashStoreBefore)stop('SMASH_STORE_BUSINESS_CHANGED');
   if(smashManagedRequested&&validationSnapshot()!==managedBefore)stop('SMASH_MANAGED_BUSINESS_CHANGED');
   if(smashMemberPublicRequested&&memberPublicSnapshot()!==memberPublicBefore)stop('SMASH_MEMBER_PUBLIC_BUSINESS_CHANGED');
   if(smashSamplesRequested&&memberPublicSnapshot()!==sampleBefore)stop('SMASH_SAMPLES_BUSINESS_CHANGED');
   if(smashExtraActivating&&smashExtraSnapshot()!==smashExtraBefore)stop('SMASH_EXTRA_BUSINESS_CHANGED');
   if(smashMutationRequested&&(verifySchema(c,conf,{...schemaMode,smashMutationState:false})!=='ready'||validationSnapshot()!==validationBefore))stop('SMASH_VALIDATION_BUSINESS_CHANGED');
   if(receiptManagementRequested&&receiptManagementSnapshot()!==receiptManagementBefore)stop('RECEIPT_MANAGEMENT_BUSINESS_CHANGED_AFTER');
   if(receiptRecoveryRequested&&receiptManagementSnapshot()!==recoveryBefore)stop('RECEIPT_RECOVERY_BUSINESS_CHANGED_AFTER');
   if(receiptCloseRequested&&receiptManagementSnapshot()!==closeBefore)stop('RECEIPT_CLOSE_BUSINESS_CHANGED_AFTER');
   stageWitnessPhase('POST_UPLOAD_RECEIPT');
   if(receiptUrl){await verifyReceiptState(c,conf);let visible=false;for(let i=0;i<6;i++){if(i)await new Promise(resolve=>setTimeout(resolve,5000));if(await require('./native-receipt-pdf-assets.cjs').inspectPdfAssets(c.origin)){visible=true;break;}}if(!visible)stop('PDF_STATIC_PUBLIC_WITNESS_FAILED');console.log('ZS_APP_STAGE_PDF_STATIC_PUBLIC_READY: exact same-origin bytes and security headers');if(process.env.ZS_APP_STAGE_RECEIPT_PERF_CHECK==='20261124-receipt-perf')await inspectReceiptSample(c,conf,receiptUrl);}
   if(financeRecoveryRequested&&receiptManagementSnapshot(true)!==financeBefore)stop('FINANCE_RECOVERY_BUSINESS_CHANGED_AFTER');
   stageWitnessPhase('POST_UPLOAD_PUBLIC_BASE');
   for(let i=0;i<6;i++){if(i)await new Promise(resolve=>setTimeout(resolve,5000));if(await inspectSchedule(c,fetch,complete)&&(!liffId||await inspectLiff(c,liffId))&&(!memberState||(await inspectMembers(c)&&await inspectParticipation(c)&&await inspectGuest(c,fetch,guestState)&&(!receiptUrl||await inspectReceipt(c,fetch,true,receiptManagementOn||receiptManagementRequested,receiptCloseOn||receiptCloseRequested,optionalReceiptOn)&&await financeDeployment.inspectFinanceRecoveryGate(c,fetch,financeRecoveryOn||financeRecoveryRequested))))){if(memberState){const m=query(c,conf,"SELECT COUNT(*) AS eligible FROM practices p WHERE p.enabled=1 AND (SELECT COUNT(*) FROM attendances a WHERE a.practice_id=p.practice_id AND a.attending=1)>=4");if(m.length!==1||!Number.isSafeInteger(m[0].eligible))stop('MATCH_TEST_READINESS_UNKNOWN');console.log('ZS_APP_STAGE_MATCH_TEST_READINESS: enabled_practices_with_4_attendees='+m[0].eligible);}
    let messagingVisible=false;for(let k=0;k<6;k++){if(k)await new Promise(resolve=>setTimeout(resolve,5000));if(await messaging.inspectGate(c,!!(messagingProof||oldBot))){messagingVisible=true;break;}}if(!messagingVisible)stop('MESSAGING_PUBLIC_GATE');
    if(messagingProof){const state=await messaging.configure(c,messagingProof);console.log('ZS_APP_STAGE_MESSAGING_READY: signed LINE empty-event test and exact endpoint verified; active='+state.active+'; no member reply sent');}else console.log('ZS_APP_STAGE_MESSAGING_GATE: '+(oldBot?'unsigned request rejected':'closed'));
    // Confirm exact delivered JS bytes under the content-addressed URL; this is
    // a read-only public asset probe, not an authenticated business operation.
    const expected=deploymentAssets['live.js'];
    const revision=require('node:crypto').createHash('sha256').update(expected).digest('hex');
    let current=false;for(let n=0;n<6;n++){if(n)await new Promise(resolve=>setTimeout(resolve,5000));try{const res=await fetch(c.origin+'/d1-app/liff/live.js?v='+revision,{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)});if(res.status===200&&!res.redirected&&(await res.text())===expected){current=true;break;}}catch{}}
    if(!current)stop('NATIVE_LIVE_SCRIPT_WITNESS_FAILED');console.log('ZS_APP_STAGE_LIVE_SCRIPT_READY: '+revision);
    if(preparedMenus&&!richV3){const current=await messaging.preflight(c,oldBot);if(current.prior?.active!==true||current.prior.endpoint!==c.origin+'/d1-app/v1/line/webhook')stop('RICH_MENU_WEBHOOK_NOT_ACTIVE');const result=await richMenu.linkV2(current,preparedMenus,readMenuRows);console.log('ZS_APP_STAGE_RICH_MENU_V2_READY: '+JSON.stringify(result));}
    if(memberState){
     const generated=deploymentAssets,source=generated['match.js'],hash=require('node:crypto').createHash('sha256').update(source).digest('hex');
     const [view,entry,script]=await Promise.all(['/d1-app/liff/match-view.html','/d1-app/liff/?entry=match','/d1-app/liff/match.js?v='+hash].map(path=>fetch(c.origin+path,{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)})));
     if(view.status!==303||view.headers.get('location')!=='/d1-app/liff/?entry=match'||entry.status!==200||!(await entry.text()).includes('"match":"/d1-app/liff/match-view.html"')||script.status!==200||await script.text()!==source)stop('MATCH_VIEW_PUBLIC_WITNESS_FAILED');
     if(!await inspectMatchManagementEntry(c))stop('MATCH_MANAGE_PUBLIC_WITNESS_FAILED');
     console.log('ZS_APP_STAGE_MATCH_MANAGE_READY: direct authenticated management entry');
     console.log('ZS_APP_STAGE_MATCH_VIEW_READY: read-only entry redirect and exact generated match script verified');
    }
    // The standalone route may be served while its transport silently
    // refuses to initialize. Verify actual published transport bytes AND
    // startup under every native client pathname, without invoking any API.
    if(memberState){
     const source=deploymentAssets['d1-live-transport.js'],hash=require('node:crypto').createHash('sha256').update(source).digest('hex');
     const res=await fetch(c.origin+'/d1-app/liff/d1-live-transport.js?v='+hash,{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)});
     if(res.status!==200||res.redirected)stop('NATIVE_TRANSPORT_WITNESS_FAILED');
     const delivered=await res.text();if(delivered!==source)stop('NATIVE_TRANSPORT_WITNESS_FAILED');
     for(const p of ['/d1-app/live.html','/d1-app/liff/live.html','/d1-app/liff/access.html','/d1-app/liff/match.html','/d1-app/liff/match-view.html','/d1-app/liff/attendance.html','/d1-app/liff/participants.html','/d1-app/liff/visitor.html','/d1-app/liff/visitor-admin.html','/d1-app/liff/schedule-master.html']){
      const window={};require('node:vm').runInNewContext(delivered,{window,location:new URL(c.origin+p)});
      if(typeof window.SMD1Transport?.call!=='function')stop('NATIVE_TRANSPORT_INIT_FAILED');
     }
     const [adminPage,adminEntry]=await Promise.all(['/d1-app/liff/visitor-admin.html','/d1-app/liff/?entry=visitorAdmin'].map(p=>fetch(c.origin+p,{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)})));
     if(adminPage.status!==303||adminPage.headers.get('location')!=='/d1-app/liff/?entry=visitorAdmin'||adminEntry.status!==200||!(await adminEntry.text()).includes('"visitorAdmin":"/d1-app/liff/visitor-admin.html"'))stop('VISITOR_ADMIN_PUBLIC_WITNESS_FAILED');
     const [schedulePage,scheduleEntry]=await Promise.all(['/d1-app/liff/schedule-master.html','/d1-app/liff/?entry=scheduleMaster'].map(p=>fetch(c.origin+p,{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)})));
     if(schedulePage.status!==303||schedulePage.headers.get('location')!=='/d1-app/liff/?entry=scheduleMaster'||scheduleEntry.status!==200||!(await scheduleEntry.text()).includes('"scheduleMaster":"/d1-app/liff/schedule-master.html"'))stop('SCHEDULE_MASTER_PUBLIC_WITNESS_FAILED');
     if(preparedMenus&&richV3){const current=await messaging.preflight(c,oldBot);if(current.prior?.active!==true||current.prior.endpoint!==c.origin+'/d1-app/v1/line/webhook')stop('RICH_MENU_WEBHOOK_NOT_ACTIVE');const result=await richMenu.linkV3(current,preparedMenus,readMenuRows);console.log('ZS_APP_STAGE_RICH_MENU_V3_READY: '+JSON.stringify(result));}
     const [participantPage,participantEntry,participantScript]=await Promise.all(['/d1-app/liff/participants.html','/d1-app/liff/?entry=participants','/d1-app/liff/d1-participant-view.js'].map(p=>fetch(c.origin+p,{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)})));
     if(participantPage.status!==303||participantPage.headers.get('location')!=='/d1-app/liff/?entry=participants'||participantEntry.status!==200||!(await participantEntry.text()).includes('"participants":"/d1-app/liff/participants.html"')||participantScript.status!==200||await participantScript.text()!==deploymentAssets['d1-participant-view.js'])stop('PARTICIPANT_VIEW_PUBLIC_WITNESS_FAILED');
     if(tallId){
      const paths=['/d1-app/liff/participants-tall.html','/d1-app/liff/d1-participant-tall.js'];
      const [page,js,denied]=await Promise.all([...paths.map(p=>fetch(c.origin+p,{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)})),fetch(c.origin+'/d1-app/v1/participant/view-fast',{method:'POST',cache:'no-store',redirect:'manual',headers:{origin:c.origin,'x-zs-request':'1','content-type':'application/json'},body:JSON.stringify({practiceId:'',accessToken:'fictional-witness-token-1234'}),signal:AbortSignal.timeout(10000)})]);
      const generated=deploymentAssets;
      if(page.status!==200||page.headers.get('cache-control')!=='no-store'||await page.text()!==generated['participants-tall.html'].replace('data-liff-id=""','data-liff-id="'+tallId+'"')||js.status!==200||await js.text()!==generated['d1-participant-tall.js']||denied.status!==401)stop('TALL_PUBLIC_WITNESS_FAILED');
      console.log('ZS_APP_STAGE_TALL_PUBLIC_READY: fixed shell, exact script, no anonymous roster');
      if(richV6){const current=await messaging.preflight(c,oldBot);const prepared=await richMenu.prepareV6(c,current,liffId,tallId,readMenuRows());const result=await richMenu.linkV6(current,prepared,readMenuRows);console.log('ZS_APP_STAGE_RICH_MENU_V6_READY: '+JSON.stringify(result));}
      if(richTall){const current=await messaging.preflight(c,oldBot);const prepared=await richMenu.prepareV5(c,current,liffId,tallId,readMenuRows());const result=await richMenu.linkV5(current,prepared,readMenuRows);console.log('ZS_APP_STAGE_RICH_MENU_V5_READY: '+JSON.stringify(result));}
     }
     if(richV4){const current=await messaging.preflight(c,oldBot);const prepared=await richMenu.prepareV4(c,current,liffId,readMenuRows());const result=await richMenu.linkV4(current,prepared,readMenuRows);console.log('ZS_APP_STAGE_RICH_MENU_V4_READY: '+JSON.stringify(result));}
     if(schemaMode.developerState){
      const [script,denied]=await Promise.all([fetch(c.origin+'/d1-app/liff/d1-audit-ui.js',{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)}),fetch(c.origin+'/d1-app/v1/developer/line-quota',{method:'POST',cache:'no-store',redirect:'manual',headers:{origin:c.origin,'x-zs-request':'1','content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(10000)})]);
      if(script.status!==200||await script.text()!==deploymentAssets['d1-audit-ui.js']||denied.status!==401)stop('LINE_QUOTA_PUBLIC_WITNESS_FAILED');
      console.log('ZS_APP_STAGE_LINE_QUOTA_READY: exact read-only UI script and anonymous refusal; authenticated provider values require device');
      const statusDenied=await fetch(c.origin+'/d1-app/v1/developer/system-status',{method:'POST',cache:'no-store',redirect:'manual',headers:{origin:c.origin,'x-zs-request':'1','content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(10000)});
      if(statusDenied.status!==401)stop('SYSTEM_STATUS_PUBLIC_WITNESS_FAILED');
      console.log('ZS_APP_STAGE_SYSTEM_STATUS_READY: exact shared UI script and anonymous refusal; authenticated device verification pending');
      const auditDenied=await fetch(c.origin+'/d1-app/v1/developer/audit-history',{method:'POST',cache:'no-store',redirect:'manual',headers:{origin:c.origin,'x-zs-request':'1','content-type':'application/json'},body:JSON.stringify({version:2,scope:'all',memberId:null,period:'30',group:'all',before:null}),signal:AbortSignal.timeout(10000)});
      if(auditDenied.status!==401)stop('AUDIT_HISTORY_PUBLIC_WITNESS_FAILED');
      console.log('ZS_APP_STAGE_AUDIT_HISTORY_ANONYMOUS_DENIED: v2 route requires authenticated developer');
     }
     stageWitnessPhase('NOTIFICATION_PUBLIC');
     if(schemaMode.notificationState){
      const script=await fetch(c.origin+'/d1-app/liff/d1-notification-ui.js',{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)});
      if(script.status!==200||await script.text()!==deploymentAssets['d1-notification-ui.js'])stop('NOTIFICATION_SCRIPT_WITNESS_FAILED');
      for(const route of ['settings','history','follow-plan']){const denied=await fetch(c.origin+'/d1-app/v1/notification/'+route,{method:'POST',cache:'no-store',redirect:'manual',headers:{origin:c.origin,'x-zs-request':'1','content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(10000)});if(denied.status!==401)stop('NOTIFICATION_PUBLIC_WITNESS_FAILED');}
      if(schemaMode.notificationFollowState){
       for(const route of ['group-config','group-config-save']){const denied=await fetch(c.origin+'/d1-app/v1/developer/'+route,{method:'POST',cache:'no-store',redirect:'manual',headers:{origin:c.origin,'x-zs-request':'1','content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(10000)});if(denied.status!==401)stop('GROUP_CONFIG_PUBLIC_WITNESS_FAILED');}
       const g=query(c,conf,"SELECT group_enabled AS enabled,"+notificationGroupConfigCountSql+" AS configurations,CASE WHEN "+notificationGroupCurrentSql+" THEN 1 ELSE 0 END AS registered FROM app_notification_settings WHERE singleton_key='notifications'");
       if(g.length!==1||![0,1].includes(g[0].enabled)||![0,1].includes(g[0].registered)||!Number.isSafeInteger(g[0].configurations)||g[0].configurations<0||g[0].enabled===1&&g[0].registered!==1)stop('GROUP_CONFIG_WITNESS_FAILED');
       console.log('ZS_APP_STAGE_GROUP_CONFIG_READY: '+JSON.stringify(g[0]));
      }
      console.log(schemaMode.notificationValidationState?'ZS_APP_STAGE_NOTIFICATION_SETTINGS_READY: exact script and anonymous refusal; only fixed private validation day permitted':schemaMode.notificationFollowState?'ZS_APP_STAGE_NOTIFICATION_SETTINGS_READY: exact script and anonymous refusal; independent scheduled follow flag; approved group registration guarded by signed administrator event':'ZS_APP_STAGE_NOTIFICATION_SETTINGS_READY: exact script and anonymous refusal; scheduled send flag absent and Cron unchanged');
      if(notificationApplicationFromSurface(after))console.log('ZS_APP_STAGE_APPLICATION_NOTICE_READY: exact dedicated application send binding; scheduled/group send unchanged; authenticated delivery test pending');
     }
     const witnessFetch=createStagePublicWitnessFetch(c.origin,fetch);
     stageWitnessPhase('TOURNAMENT_PUBLIC');
     if(schemaMode.tournamentState){
      const script=await witnessFetch(c.origin+'/d1-app/liff/d1-tournament-ui.js',{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)});
      if(script.status!==200||await script.text()!==deploymentAssets['d1-tournament-ui.js'])stop('TOURNAMENT_SCRIPT_WITNESS_FAILED');
      for(const route of ['list','change','lookup']){const denied=await witnessFetch(c.origin+'/d1-app/v1/tournament/'+route,{method:'POST',cache:'no-store',redirect:'manual',headers:{origin:c.origin,'x-zs-request':'1','content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(10000)});if(denied.status!==401)stop('TOURNAMENT_PUBLIC_WITNESS_FAILED');}
      console.log('ZS_APP_STAGE_TOURNAMENT_READY: exact UI and anonymous refusal; actual authenticated operations require device');
     }
     stageWitnessPhase('ENTRY_PUBLIC');
     if(schemaMode.entryState&&ENTRY_RELEASE_PAUSED&&!ENTRY_STAGE_VALIDATION){
      for(const name of ['d1-tournament-entry-documents.js','d1-tournament-entry-export.js']){const res=await witnessFetch(c.origin+'/d1-app/liff/'+name,{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)});if(res.status!==404)stop('ENTRY_PAUSED_ASSET_WITNESS_FAILED');}
      for(const route of ['list','association-list','association-detail','tournament','application']){const denied=await witnessFetch(c.origin+'/d1-app/v1/tournament-entry/'+route,{method:'POST',cache:'no-store',redirect:'manual',headers:{origin:c.origin,'x-zs-request':'1','content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(10000)});if(denied.status!==404)stop('ENTRY_PAUSED_PUBLIC_WITNESS_FAILED');}
      const lookup=await witnessFetch(c.origin+'/d1-app/v1/tournament-entry/lookup',{method:'POST',cache:'no-store',redirect:'manual',headers:{origin:c.origin,'x-zs-request':'1','content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(10000)});if(lookup.status!==401)stop('ENTRY_PAUSED_LOOKUP_WITNESS_FAILED');
      for(const path of ['/d1-app/liff/tournament-entry.html','/d1-app/liff/?entry=tournamentEntry']){const page=await witnessFetch(c.origin+path,{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)});if(page.status!==200||page.redirected||await page.text()!==ENTRY_PAUSED_HTML)stop('ENTRY_PAUSED_PAGE_WITNESS_FAILED');}
      console.log('ZS_APP_STAGE_ENTRY_PAUSED_READY: exact disabled page, entry routes/assets blocked, authenticated receipt lookup retained');
     }else if(schemaMode.entryState){
      for(const name of ['d1-tournament-entry-documents.js','d1-tournament-entry-export.js']){const res=await witnessFetch(c.origin+'/d1-app/liff/'+name,{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)});if(res.status!==200||res.redirected||await res.text()!==deploymentAssets[name])stop('ENTRY_ASSET_WITNESS_FAILED');}
      for(const route of ['list','association-list','association-detail','tournament','application','lookup']){const denied=await witnessFetch(c.origin+'/d1-app/v1/tournament-entry/'+route,{method:'POST',cache:'no-store',redirect:'manual',headers:{origin:c.origin,'x-zs-request':'1','content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(10000)});if(denied.status!==401)stop('ENTRY_PUBLIC_WITNESS_FAILED');}
      const page=await witnessFetch(c.origin+'/d1-app/liff/tournament-entry.html',{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)});if(page.status!==303||page.headers.get('location')!=='/d1-app/liff/?entry=tournamentEntry')stop('ENTRY_PAGE_WITNESS_FAILED');
      console.log('ZS_APP_STAGE_ENTRY_CORE_READY: exact assets, anonymous API refusal and LINE login redirect; actual authenticated operations require device');
     }
     stageWitnessPhase('SMASH_READ_PUBLIC');
     if(schemaMode.smashReadState){
      const assets=deploymentAssets;
      for(const name of ['d1-my-smash.js','d1-my-smash.css','d1-my-smash-titles.js']){const res=await witnessFetch(c.origin+'/d1-app/liff/'+name,{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)});if(res.status!==200||await res.text()!==assets[name])stop('SMASH_READ_ASSET_WITNESS_FAILED');}
      for(const route of ['activity','matches','titles']){const denied=await witnessFetch(c.origin+'/d1-app/v1/my-smash/'+route,{method:'POST',cache:'no-store',redirect:'manual',headers:{origin:c.origin,'x-zs-request':'1','content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(10000)});if(denied.status!==401)stop('SMASH_READ_PUBLIC_WITNESS_FAILED');}
      const page=await witnessFetch(c.origin+'/d1-app/liff/my-smash.html',{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)});if(page.status!==303||page.headers.get('location')!=='/d1-app/liff/?entry=mySmash')stop('SMASH_READ_PAGE_WITNESS_FAILED');
      const entry=await witnessFetch(c.origin+'/d1-app/liff/?entry=mySmash',{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)});if(entry.status!==200||!(await entry.text()).includes('"mySmash":"/d1-app/liff/my-smash.html"'))stop('SMASH_READ_ENTRY_WITNESS_FAILED');
      console.log(schemaMode.smashMutationState?'ZS_APP_STAGE_SMASH_READ_READY: exact assets, anonymous refusal, authenticated publication scope':'ZS_APP_STAGE_SMASH_READ_READY: exact assets, anonymous refusal, developer-only activity, no gacha activation');
     }
     stageWitnessPhase('SMASH_STORE_PUBLIC');
     if(schemaMode.smashStoreState){
      const gachaPage=await witnessFetch(c.origin+'/d1-app/liff/my-smash-gacha.html',{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)});if(gachaPage.status!==303||gachaPage.headers.get('location')!=='/d1-app/liff/?entry=mySmashGacha')stop('SMASH_GACHA_PAGE_WITNESS_FAILED');
      const gachaEntry=await witnessFetch(c.origin+'/d1-app/liff/?entry=mySmashGacha',{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)});if(gachaEntry.status!==200||!(await gachaEntry.text()).includes('"mySmashGacha":"/d1-app/liff/my-smash-gacha.html"'))stop('SMASH_GACHA_ENTRY_WITNESS_FAILED');
      console.log('ZS_APP_STAGE_SMASH_GACHA_ENTRY_READY: separate fixed LIFF entry, authenticated page required');
      const assets=deploymentAssets;
      for(const name of ['d1-my-smash-gacha.js','d1-my-smash-admin.js','d1-my-smash-art.js','d1-my-smash-image.js','d1-my-smash-image-ui.js','d1-my-smash-admin-inventory.js','d1-my-smash-reveal.js','d1-my-smash-court.js','d1-my-smash-movie.js','d1-my-smash-movie-data.js','d1-my-smash-uniform-logo.js']){const res=await witnessFetch(c.origin+'/d1-app/liff/'+name,{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)});if(res.status!==200||await res.text()!==assets[name])stop('SMASH_STORE_ASSET_WITNESS_FAILED');}
      for(const id of ['S01','S24']){const name='smash-sample-v1-'+id+'.webp',res=await witnessFetch(c.origin+'/d1-app/liff/'+name,{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)});if(res.status!==200||res.headers.get('content-type')!=='image/webp'||Buffer.from(await res.arrayBuffer()).toString('base64')!==assets[name])stop('SMASH_SAMPLE_ASSET_WITNESS_FAILED');}
      for(const route of ['wallet','admin/read','admin/inventory','lookup','profile','draw','exchange','cancel','settle','admin/change','admin/lookup','image/read','mark']){const denied=await witnessFetch(c.origin+'/d1-app/v1/my-smash/'+route,{method:'POST',cache:'no-store',redirect:'manual',headers:{origin:c.origin,'x-zs-request':'1','content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(10000)});const expected=(schemaMode.smashMutationState||['wallet','admin/read','admin/inventory','lookup',...(schemaMode.smashExtraState?['image/read']:[])].includes(route))?401:404;if(denied.status!==expected)stop('SMASH_STORE_PUBLIC_WITNESS_FAILED');}
      for(const route of ['managed/read','managed/save','managed/image','managed/lookup']){const denied=await witnessFetch(c.origin+'/d1-app/v1/my-smash/'+route,{method:'POST',cache:'no-store',redirect:'manual',headers:{origin:c.origin,'x-zs-request':'1','content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(10000)});if(denied.status!==(schemaMode.smashManagedState?401:404))stop('SMASH_MANAGED_PUBLIC_WITNESS_FAILED');}
      if(schemaMode.smashManagedState)console.log('ZS_APP_STAGE_SMASH_MANAGED_READY: exact schema, immutable card receipt consistency, anonymous route denial; '+(smashMemberPublicAfter?'active member access':'developer validation only'));
      if(smashMemberPublicAfter)console.log('ZS_APP_STAGE_SMASH_MEMBER_PUBLIC_READY: dedicated validation stage, active member gate, frozen legacy publication witness, no anonymous access; authenticated device verification pending');
      try{const nrCount=await require('./my-smash-nr-art.cjs').verifyNrDelivery(c.origin,assets);if(nrCount===80){console.log('ZS_APP_STAGE_SMASH_NR_ART_READY: all 80 fixed WebP responses match verified build bytes');const name='smash-nr-v2-N-01.webp',tag=require('./my-smash-nr-delivery.cjs').nrDeliveryEtags(assets)[name],res=await witnessFetch(c.origin+'/d1-app/liff/'+name,{method:'GET',cache:'no-store',redirect:'manual',headers:{'if-none-match':tag},signal:AbortSignal.timeout(10000)});if(res.status!==304||res.redirected||res.headers.get('etag')!==tag||(await res.arrayBuffer()).byteLength!==0)stop('SMASH_NR_CACHE_WITNESS_FAILED');console.log('ZS_APP_STAGE_SMASH_NR_CACHE_READY: conditional GET 304, exact current delivery tag, zero body bytes');}if(nrRefreshState||nrRefreshRequested){if(nrCount!==80)stop('SMASH_NR_REFRESH_DELIVERY_MISMATCH');console.log('ZS_APP_STAGE_SMASH_NR_REFRESH_READY: dedicated feature binding and exact 80 bytes; developer-confirmed paused update only');}}catch{stop('SMASH_NR_ART_WITNESS_FAILED');}
      if(schemaMode.smashSamplesState){const denied=await witnessFetch(c.origin+'/d1-app/liff/smash-sample-managed-S-0000000000000000.jpg',{cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)});if(denied.status!==401)stop('SMASH_SAMPLES_ANONYMOUS_WITNESS_FAILED');console.log('ZS_APP_STAGE_SMASH_SAMPLES_READY: exact schema, immutable asset and selection receipt consistency, private image route; device pending');}
      if(schemaMode.smashMutationState){const {mySmashTitlePoolCountsSql}=await import('../d1-staging/app-native/my-smash-store.mjs');const poolCounts=query(c,conf,mySmashTitlePoolCountsSql);const pc=poolCounts[0];if(poolCounts.length!==1||!pc||['total','sr','ur','lr'].some(k=>!Number.isSafeInteger(pc[k])||pc[k]<0)||pc.total>1000||pc.sr+pc.ur+pc.lr>pc.total)stop('SMASH_TITLE_POOL_COUNTS_INVALID');console.log('ZS_APP_STAGE_SMASH_TITLE_POOL_COUNTS: '+JSON.stringify({SR:pc.sr,UR:pc.ur,LR:pc.lr}));console.log('ZS_APP_STAGE_SMASH_LIVE_READY: exact schema, fixed catalog, aggregate journal/inventory/receipt consistency, anonymous refusal; '+(smashMemberPublicAfter?'active member access':'developer validation only'));if(smashMutationRequested){if(verifySchema(c,conf,{...schemaMode,smashMutationState:false})!=='ready'||validationSnapshot()!==validationBefore)stop('SMASH_VALIDATION_BUSINESS_CHANGED');console.log('ZS_APP_STAGE_SMASH_VALIDATION_READY: write routes enabled, developer-only, program inactive, draw paused, business and personal rows unchanged');}}
      else{if(schemaMode.smashExtraState)console.log('ZS_APP_STAGE_SMASH_EXTRA_PREVIEW_READY: exact empty image/NEW schema, anonymous image refusal, all mutation routes disabled');console.log('ZS_APP_STAGE_SMASH_STORE_PREVIEW_READY: exact assets, anonymous refusal, mutation routes disabled, developer only, program inactive');}
     }
     stageWitnessPhase('ACCESS_PUBLIC');
     const [accessPage,accessEntry]=await Promise.all(['/d1-app/liff/access.html','/d1-app/liff/?entry=access'].map(p=>witnessFetch(c.origin+p,{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)})));
     if(accessPage.status!==303||accessPage.headers.get('location')!=='/d1-app/liff/?entry=access'||accessEntry.status!==200||!(await accessEntry.text()).includes('"access":"/d1-app/liff/access.html"'))stop('ACCESS_PUBLIC_WITNESS_FAILED');
     console.log('ZS_APP_STAGE_ACCESS_READY: fixed native transport entry and anonymous redirect; authenticated device required');
     console.log('ZS_APP_STAGE_NATIVE_TRANSPORT_READY: exact deployed bytes initialize all ten native routes; no business API calls');
     if(schemaMode.lastAccessState){
      const h=await witnessFetch(c.origin+'/d1-app/v1/health',{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)});
      const denied=await witnessFetch(c.origin+'/d1-app/v1/auth/session',{method:'GET',cache:'no-store',redirect:'manual',headers:{'x-zs-request':'1','x-zs-foreground':'1','sec-fetch-site':'same-origin'},signal:AbortSignal.timeout(10000)});
      if(h.status!==200||h.redirected||(await h.json()).lastAccessEnabled!==true||denied.status!==401||denied.redirected)stop('LAST_ACCESS_PUBLIC_WITNESS_FAILED');
      console.log('ZS_APP_STAGE_LAST_ACCESS_READY: schema and binding exact; anonymous foreground denied; device verification pending');
     }
    }
    stageWitnessPhase('FINAL_STATE_AND_APPROVED_ACTIONS');
    if(dailyUpgrade){
     // Only after the compatible Worker passed all existing safety witnesses.
     // No schedule change on a rerun, unrecognized inventory or old deployment.
     await proveDb(c);const cronBefore=await proveWorker(c,{fresh:false,allowCron:true});
     assertBindings(c,cronBefore,approval,liffId,complete,memberState,guestState,receiptUrl,schemaMode.longState,schemaMode.developerState,schemaMode.pinState,schemaMode.masterState);
     if(cronBefore.cron.length!==1||cronBefore.cron[0]!==LEGACY_CRON)stop('CRON_UPGRADE_SCOPE');
     await registerCron(c,fetch,{upgrade:true});
     const cronAfter=await proveWorker(c,{fresh:false,allowCron:true});
     assertBindings(c,cronAfter,approval,liffId,complete,memberState,guestState,receiptUrl,schemaMode.longState,schemaMode.developerState,schemaMode.pinState,schemaMode.masterState);
     if(cronAfter.cron.length!==1||cronAfter.cron[0]!==CRON)stop('CRON_WITNESS_FAILED');
     console.log('ZS_APP_STAGE_DAILY_CRON_READY: exactly 0 15 * * *; JST midnight, no manual tick');
    }
    if(schemaMode.longState){if(!await inspectLong(c,true))stop('LONG_PUBLIC_WITNESS_FAILED');if(longActivating&&longBusinessSnapshot(c,conf)!==longBefore)stop('LONG_BUSINESS_CHANGED');console.log('ZS_APP_STAGE_LONG_SESSION_READY: active binding, exact table, unauthenticated refusal, no business mutation; LINE device and performance unverified');}
    if(schemaMode.developerState){if(!await inspectDeveloper(c))stop('DEVELOPER_PUBLIC_WITNESS_FAILED');if(developerActivating&&longBusinessSnapshot(c,conf)!==developerBefore)stop('DEVELOPER_BUSINESS_CHANGED');console.log('ZS_APP_STAGE_DEVELOPER_READY: exact tables and guards, active binding, unauthenticated enrollment refusal; initial enrollment and LINE device unverified');}
    if(schemaMode.pinState&&!schemaMode.masterState){if(!await inspectDeveloperPin(c))stop('PIN_PUBLIC_WITNESS_FAILED');if((pinActivating||pinRecovering)&&longBusinessSnapshot(c,conf,true)!==pinBefore)stop('PIN_BUSINESS_CHANGED');console.log('ZS_APP_STAGE_PIN_READY: exact schema and enabled binding, unauthenticated PIN change refused; real PIN setup and LINE recovery unverified');if(pinRecovering)console.log('ZS_APP_STAGE_PIN_RECOVERY_READY: '+(pinInspecting?'read-only existing deployment verified':'flag and Worker upload completed without DDL'));}
    if(schemaMode.masterState){if(!await inspectDeveloperMaster(c))stop('MASTER_PUBLIC_WITNESS_FAILED');if(masterActivating&&longBusinessSnapshot(c,conf,true,true)!==masterBefore)stop('MASTER_BUSINESS_CHANGED');console.log('ZS_APP_STAGE_MASTER_READY: exact schema and binding; unauthenticated display/change refused; old PIN endpoint retired; actual master enrollment and device unverified');}
    if(notificationFollowRequested){
     await proveDb(c);const pre=await proveWorker(c,{fresh:false,allowCron:true});assertBindings(c,pre,approval,liffId,complete,memberState,guestState,receiptUrl,longState,developerState,pinState,masterState);
     if(!notificationFollowFromSurface(pre)||!notificationApplicationFromSurface(pre)||pre.cron.length!==1||pre.cron[0]!==CRON||verifySchema(c,conf,schemaMode)!=='ready'||[2,3].includes(new Date().getUTCHours()))stop('NOTIFICATION_FOLLOW_PREFLIGHT_CHANGED');
     await registerNotificationValidationCron(c);const post=await proveWorker(c,{fresh:false,allowCron:true});assertBindings(c,post,approval,liffId,complete,memberState,guestState,receiptUrl,longState,developerState,pinState,masterState);
     if(!notificationCronPair(post.cron)||!notificationFollowFromSurface(post)||!notificationApplicationFromSurface(post)||verifySchema(c,conf,schemaMode)!=='ready')stop('NOTIFICATION_FOLLOW_CRON_WITNESS');
     console.log('ZS_APP_STAGE_NOTIFICATION_FOLLOW_READY: independent private follow Cron and existing daily Cron, application retained, group disabled; actual delivery pending');
    }
    if(notificationRequested){
     await proveDb(c);const pre=await proveWorker(c,{fresh:false,allowCron:true});assertBindings(c,pre,approval,liffId,complete,memberState,guestState,receiptUrl,longState,developerState,pinState,masterState);
     if(!notificationValidationFromSurface(pre)||pre.cron.length!==1||pre.cron[0]!==CRON||verifySchema(c,conf,schemaMode)!=='ready')stop('NOTIFICATION_VALIDATION_PREFLIGHT_CHANGED');
     const tables=expectedSchema(...Array(13).fill(true)).tables.filter(n=>!n.startsWith('app_auth_')&&!n.startsWith('app_liff_')&&n!=='app_session_windows');const columns=query(c,conf,"SELECT m.name AS table_name,p.name FROM sqlite_master m JOIN pragma_table_info(m.name) p WHERE m.type='table' AND m.name NOT LIKE 'sqlite_%' AND m.name NOT LIKE '_cf_%' ORDER BY m.name,p.cid");
     const snapshot=()=>longBusinessSnapshotDigest(columns,tables,sql=>query(c,conf,sql.replace('FROM "practices" ORDER BY payload','FROM "practices" WHERE practice_id<>\''+NOTIFICATION_VALIDATION_PRACTICE+'\' ORDER BY payload').replace('FROM "operation_audit" ORDER BY payload','FROM "operation_audit" WHERE operation_id<>\''+NOTIFICATION_VALIDATION_OP+'\' ORDER BY payload')));
     const before=snapshot();await provisionNotificationFixture(c,sql=>query(c,conf,sql));if(snapshot()!==before||verifySchema(c,conf,schemaMode)!=='ready')stop('NOTIFICATION_FIXTURE_BUSINESS_CHANGED');
     await registerNotificationValidationCron(c);const post=await proveWorker(c,{fresh:false,allowCron:true});assertBindings(c,post,approval,liffId,complete,memberState,guestState,receiptUrl,longState,developerState,pinState,masterState);
     if(!notificationCronPair(post.cron)||!notificationValidationFromSurface(post)||notificationFixtureInspect(sql=>query(c,conf,sql),c.seed)!=='pending'||snapshot()!==before)stop('NOTIFICATION_VALIDATION_WITNESS');
     console.log('ZS_APP_STAGE_NOTIFICATION_PRIVATE_READY: dedicated developer only, 2026-11-28 JST noon, 2026-12-01 fictional pending practice, maximum one push, existing daily Cron retained, group/application disabled, existing rows unchanged');
    }
    if(richV7||richV8||richV9){
     // Only after all existing Worker, public route and state witnesses pass.
     const {directMenuScreens}=await import('../d1-staging/app-native/rich-menu-tabs.mjs');
     for(const key of Object.keys(directMenuScreens)){const [page,entry]=await Promise.all([fetch(c.origin+'/d1-app/liff/live.html?screen='+key,{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)}),fetch(c.origin+'/d1-app/liff/?entry='+key,{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)})]);if(page.status!==303||page.headers.get('location')!=='/d1-app/liff/?entry='+key||entry.status!==200||!(await entry.text()).includes(JSON.stringify(key)+':'+JSON.stringify('/d1-app/liff/live.html?screen='+key)))stop('RICH_MENU_V7_ENTRY_WITNESS_FAILED');}
     const {mySmashPublicationScopeSql,mySmashMemberScopeSql}=await import('../d1-staging/app-native/my-smash-read.mjs');
     const readV7Rows=()=>query(c,conf,"SELECT m.line_user_id AS sub,CASE WHEN m.is_admin=1 THEN 'admin' WHEN "+effectiveDutySql(pinState)+" THEN 'manager' ELSE 'member' END AS role,CASE WHEN EXISTS(SELECT 1 FROM app_smash_publication p WHERE p.singleton_key='smash' AND "+(smashMemberPublicAfter?mySmashMemberScopeSql:mySmashPublicationScopeSql)+") THEN 1 ELSE 0 END AS hidden FROM members m WHERE m.active=1 ORDER BY m.member_id").map(x=>({...x,hidden:x.hidden===1}));
     const current=await messaging.preflight(c,oldBot),prepared=await (richV9?richMenu.prepareV9:richV8?richMenu.prepareV8:richMenu.prepareV7)(c,current,liffId,tallId,readV7Rows());
     const result=await (richV9?richMenu.linkV9:richV8?richMenu.linkV8:richMenu.linkV7)(current,prepared,readV7Rows);console.log('ZS_APP_STAGE_RICH_MENU_'+(richV9?'V9':richV8?'V8':'V7')+'_READY: '+JSON.stringify(result));
    }
    if(entryRev4Sync){
     assertRev4MenuMain();
     const deployed=entryStageUpgrade.activeVersion(await cf(c,c.workerToken,prefix+'/deployments'));
     if(!entryMenuPriorVersion||deployed.version===entryMenuPriorVersion.version||deployed.deployment===entryMenuPriorVersion.deployment||!c.entryRev4CronConfirmed||!c.entryRev4UploadAttempted||!entryMenuSteadyState(after))stop('ENTRY_REV4_SYNC_ACTIVATION_WITNESS');
     console.log('ZS_APP_STAGE_ENTRY_REV4_SYNC_READY: '+JSON.stringify({version:deployed,cron:after.cron,menuEnabled:true,notificationEnabled:false,rewardsEnabled:false,actualScheduledInvocation:false}));
    }
    if(menuRename||attendanceRename||entryRev4Menu){
     // All preceding Worker witnesses passed. Existing shared lock and ordinary
     // quota gate apply; #898 never uses the retired November write marker.
     const current=await messaging.preflight(c,oldBot);
     if(entryRev4Menu){
      assertRev4MenuMain();
      const result=await richMenu.prepareEntryRev4Menus(c,current,liffId,tallId,{approved:true,assertMain:assertRev4MenuMain});
      console.log('ZS_APP_STAGE_ENTRY_REV4_MENU_PREPARED: '+JSON.stringify(result));
     }else if(attendanceRename){
      const assertMain=()=>{const latest=cp.execFileSync('git',['ls-remote','origin','refs/heads/main'],{cwd:ROOT,encoding:'utf8',timeout:15000,maxBuffer:65536}).trim().split(/\s+/);if(latest.length!==2||latest[0]!==process.env.GITHUB_SHA||latest[1]!=='refs/heads/main')stop('ATTENDANCE_MENU_MAIN_CHANGED');};
      const result=await richMenu.prepareAttendanceMenus(c,current,liffId,tallId,{approved:true,assertMain});
      console.log('ZS_APP_STAGE_ATTENDANCE_MENU_V12_READY: '+JSON.stringify(result));
     }else{
      const result=await richMenu.prepareEntryMenus(c,current,liffId,tallId,{approved:true});
      console.log('ZS_APP_STAGE_RICH_MENU_RENAME_READY: '+JSON.stringify(result));
     }
    }
    if(richReg){
     if(!await inspectMembers(c))stop('REGISTRATION_SKY_ENTRY_WITNESS');
     const current=await messaging.preflight(c,oldBot);
     const result=await richMenu.provisionRegistrationSky(c,current,liffId,tallId);
     console.log('ZS_APP_STAGE_REGISTRATION_SKY_READY: '+JSON.stringify(result));
    }
    console.log('ZS_APP_STAGE_SCHEDULE_READY: master menu, unauthenticated page/API refusal, setup closed, initial ledger and members unchanged; '+(notificationRequested?'only approved fictional notification practice added':'no schedule write performed'));if(postRecovery){c.entryOrdinaryHeadroomBudget.assertOpen();await assertPostUploadRecoveryVersion(c,postVersion);c.entryOrdinaryHeadroomBudget.assertOpen();console.log('ZS_APP_STAGE_POST_UPLOAD_RECOVERY_READY: '+JSON.stringify({upload:false,rowsRead:c.entryOrdinaryHeadroomBudget.rowsRead(),versionMatch:true}));}if(repairDeploy){c.entryOrdinaryHeadroomBudget.assertOpen();await c.assertRepairMain();if(!stageUploadAcknowledged||!c.repairUploadAttempted)stop('REPAIR_DEPLOY_ACK_UNKNOWN');console.log('ZS_APP_STAGE_REPAIR_DEPLOY_READY: '+JSON.stringify({rowsRead:c.entryOrdinaryHeadroomBudget.rowsRead(),rowsWritten:0}));}if(stageUploadAcknowledged)console.log('ZS_APP_STAGE_WORKER_WITNESS_COMPLETE');return;}}
   stop('SCHEDULE_PUBLIC_WITNESS_FAILED');
  }
  if(mode==='provision-test'){
   assertBindings(c,surface,approval);
   const before=verifySchema(c,conf,{setupState:true});
   console.log('ZS_APP_STAGE_PROVISION_BEFORE: '+before);
   if(before==='admin_ready')stop('PARTIAL_SETUP_READ_ONLY_REVIEW');
   if(before==='uninitialized'){
    const out=path.join(dir,'bundle');cli(c,c.workerToken,['deploy','--dry-run','--config',conf,'--outdir',out]);
    const modules=fs.readdirSync(out,{withFileTypes:true}).filter(x=>/\.(m?js)$/.test(x.name));
    if(modules.length!==1||!modules[0].isFile())stop('BUNDLE_NOT_SINGLE_MODULE');
    await proveDb(c);assertBindings(c,await proveWorker(c,{fresh:false}),approval);
    if(verifySchema(c,conf,{setupState:true})!=='uninitialized')stop('PROVISION_STATE_CHANGED');
    await upload(c,fs.readFileSync(path.join(out,modules[0].name),'utf8'),fetch,{preserve:true});
    let visible=false;
    for(let i=0;i<6;i++){if(i)await new Promise(resolve=>setTimeout(resolve,5000));const v=await inspectPublicAuth(c);if(v.ok&&v.provisioningRevision){visible=true;break;}}
    if(!visible)stop('PROVISION_CODE_NOT_VISIBLE');
    // One request, never retry after an ambiguous result.
    await provisionTest(c);
   }
   assertBindings(c,await proveWorker(c,{fresh:false}),approval);
   const after=verifySchema(c,conf,{setupState:true});
   if(after!=='ready')stop('PROVISION_NOT_READY');
   const witness=await inspectPublicAuth(c);if(!witness.ok||!witness.provisioningRevision)stop('PROVISION_PUBLIC_WITNESS_FAILED');
   const closed=await fetch(c.origin+'/d1-app/v1/internal/provision-test',{method:'GET',redirect:'manual',signal:AbortSignal.timeout(10000)});
   if(closed.status!==404||closed.redirected)stop('PROVISION_ROUTE_NOT_CLOSED');
   console.log('ZS_APP_STAGE_PROVISION_READY: one approved admin, one fictional opening, two matching audits, other business tables empty, manual setup closed');
   return;
  }
  // The automatic transition can upload only from the original empty auth-only stage.
  // If the setup binding already exists, only inspect; never retry a setup upload.
  const alreadySetup=mode==='advance-setup'&&surface.settings.bindings.some(x=>x.name==='ZS_APP_STAGE_SETUP_ONLY');
  if(alreadySetup){assertBindings(c,surface,approval);verifySchema(c,conf,{setupState:true});}
  if(mode==='update-auth'||mode==='enable-setup'||(mode==='advance-setup'&&!alreadySetup)){
   assertBindings(c,surface);verifySchema(c,conf);
   const out=path.join(dir,'bundle');
   cli(c,c.workerToken,['deploy','--dry-run','--config',conf,'--outdir',out]);
   const modules=fs.readdirSync(out,{withFileTypes:true}).filter(x=>/\.(m?js)$/.test(x.name));
   if(modules.length!==1||!modules[0].isFile())stop('BUNDLE_NOT_SINGLE_MODULE');
   await proveDb(c);assertBindings(c,await proveWorker(c,{fresh:false}));verifySchema(c,conf);
   await upload(c,fs.readFileSync(path.join(out,modules[0].name),'utf8'),fetch,{preserve:true,approval});
   console.log(approval?'ZS_APP_STAGE_SETUP_CODE_UPLOAD_ACK: existing bindings retained, only approved setup bindings added, no SQL writes':'ZS_APP_STAGE_AUTH_CODE_UPLOAD_ACK: existing bindings retained, no SQL writes');
  }
  const current=mode==='inspect'?surface:await proveWorker(c,{fresh:false});
  assertBindings(c,current,approval);
  if(approval){const state=verifySchema(c,conf,{setupState:true});console.log('ZS_APP_STAGE_SETUP_STATE: '+state);}
  else verifySchema(c,conf);
  // Read-only retry for public propagation, never retry upload or SQL.
  for(let i=0;i<6;i++){
   if(i)await new Promise(resolve=>setTimeout(resolve,5000));
   if(await health(c,fetch,!!approval)){
    console.log(approval?'ZS_APP_STAGE_SETUP_ONLY_READY: exact bindings, verified setup state, native D1 health; workflow performed no registration':'ZS_APP_STAGE_AUTH_ONLY_READY: exact bindings, empty business tables, native D1 health; actual LINE login not tested');
    const witness=await inspectPublicAuth(c,fetch,!!approval);
    console.log('ZS_APP_STAGE_PUBLIC_AUTH_WITNESS: '+JSON.stringify(witness));
    if(!witness.ok)stop('PUBLIC_AUTH_PAGE_OR_SESSION_NOT_VERIFIED');
    if((mode==='update-auth'||mode==='enable-setup'||mode==='advance-setup')&&(!witness.fallbackPresent||!witness.callbackRevision||!witness.identityPreparation||!witness.approvalPreparation||!witness.trackingRedirect)){if(i<5)continue;stop('UPDATED_AUTH_PAGE_NOT_VERIFIED');}
    console.log('ZS_APP_STAGE_PUBLIC_AUTH_READY: HTML, unauthenticated session refusal and closed schedule route verified; no LINE login attempted');
    return;
   }
  }
  stop('PUBLIC_HEALTH_NOT_VERIFIED');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
if(require.main===module)main().catch(e=>{
 if(stagePostUploadPhase)console.error('ZS_APP_STAGE_WORKER_WITNESS_FAILURE: '+JSON.stringify({phase:stagePostUploadPhase,uploadAcknowledged:stageUploadAcknowledged,kind:stageWitnessErrorKind(e)}));
 console.error(typeof e?.message==='string'&&/^ZS_(?:APP_STAGE|MATCH_FIXTURE)_NO_GO_[A-Z0-9_]+$/.test(e.message)?e.message:'ZS_APP_STAGE_NO_GO_UNCLASSIFIED');
 process.exitCode=1;
});
module.exports={parkingArchiveAuditCondition,verifyCurrentAutoPublication,query,verifyInactiveParkingForSetup,verifyStageParkingForSetup,verifyManagedProxyProofs,scheduleParticipationLockWitnessSql,registerEntryMenuCron,ENTRY_STAGE_MENU_CRON,entryMenuCronTriple,stageNotificationCronSurface,entryMenuSteadyState,settleOrdinaryStageUpload,stageWitnessErrorKind,createStagePublicWitnessFetch,workerBundleDigest,verifyVersionModuleDigest,provePostUploadRecoveryVersion,proveV9ReadbackVersion,assertPostUploadRecoveryVersion,runOptionalReceiptStage,optionalSurfaceDigest,verifyGuardMetadata,d1ReadMetrics,manualMemberWitnessSql,proxyAttendanceWitnessSql,developerRegistrationWitnessSql,verifyMemberSetupWitness,workerBundleSize,smashNrRefreshRequest,smashNrRefreshBindings,smashNrRefreshFromSurface,verifyNrRefreshDelivery,notificationFollowRequest,notificationFollowBindings,notificationFollowFromSurface,notificationFollowRunSql,notificationApplicationRequest,notificationApplicationBindings,notificationApplicationFromSurface,smashSamplesRequest,smashSamplesBindings,smashSamplesFromSurface,smashSampleDefinitions,smashSampleWitnessSql,smashMemberPublicRequest,smashMemberPublicBindings,smashMemberPublicFromSurface,smashManagedRequest,smashManagedBindings,smashManagedFromSurface,smashManagedDefinition,smashManagedWitnessSql,notificationValidationRequest,notificationValidationBindings,notificationValidationFromSurface,notificationCronPair,notificationValidationRunSql,notificationFixturePlan,notificationFixtureInspect,registerNotificationValidationCron,NOTIFICATION_VALIDATION_CRON,smashMutationRequest,smashLiveWitnessSql,smashMutationBindings,smashMutationFromSurface,smashExtraBindings,smashExtraFromSurface,smashExtraSql,smashExtraDefinitions,smashExtraEmptySql,smashStoreBindings,smashStoreFromSurface,smashStoreDefinitions,smashStorePreviewWitnessSql,smashCatalogExpected,smashCatalogWitnessSql,smashFixedCatalogEditSql,smashFixedCatalogMatches,smashReadBindings,smashReadFromSurface,smashReadWitnessSql,tournamentBindings,tournamentFromSurface,tournamentWitnessSql,tournamentEmptySql,notificationBindings,notificationFromSurface,notificationWitnessSql,developerMasterWitnessSql,masterBindings,masterFromSurface,inspectDeveloperMaster,developerPinWitnessSql,pinBindings,pinFromSurface,inspectDeveloperPin,developerZeroAdminProofSql,developerRecoveryMode,developerCandidateSql,developerEnrollmentSql,developerWitnessSql,developerBindings,developerFromSurface,inspectDeveloper,longBindings,longFromSurface,longBusinessSnapshotSql,longBusinessSnapshotDigest,receiptManagementSnapshotTables,inspectLong,attendanceAutoWitnessSql,receiptBindings,receiptFromSurface,inspectReceipt,guestWitnessClauses,guestBindings,guestFromSurface,inspectGuest,matchWitnessClauses,ledgerWitnessClauses,collectionWitnessClauses,participationWitnessClauses,memberBindings,memberFromSurface,inspectMembers,inspectMatchManagementEntry,classifyArchivedPublication,verifyScheduleArchiveRows,registerCron,scheduleBindings,completeFromSurface,CRON,LEGACY_CRON,liffBindings,liffIdFromSurface,inspectLiff,readConfig,manual,expectedSchema,schemaText,metadata,provisionTest,inspectSchedule,setupWitnessSql,classifySetupWitness,parseSetupApproval,setupBindings,assertBindings,proveDb,proveWorker,upload,health,inspectPublicAuth,updateMetadata,NAME,DBNAME};

