/** Dedicated new business validation Worker. Auth-only until separate approval. */
import {handleAppNativeWorker,receiptLegacyCloseStage,financeRecoveryStage,receiptOptionalStage} from './auth-bff.mjs';
import {roleScreenLiffId,developerPinEnabled} from './developer-authority.mjs';
import {lineLastAccessEnabled} from './member-last-access.mjs';
import releasePolicy from './tournament-entry-release-policy.cjs';
import {entryLaunchTarget,entryPageSelection,entryRegistrationSelection} from './tournament-entry-navigation.mjs';
const {entryStageValidationAllowed,entryStageMenuValidationAllowed,entryStageBenefitsValidationAllowed,entryReleasePaused,entryReleaseEnvironment,ENTRY_PAUSED_HTML}=releasePolicy;
import {settleEntryRewards} from './tournament-entry-rewards.mjs';
import {cleanupExpiredUploadSets} from './tournament-entry-upload.mjs';
import {setupEnabled} from './setup-session.mjs';
import {runAppNativeScheduleAuto,scheduleAutoWindow} from './schedule-auto.mjs';
import {runAttendanceAutoAbsent} from './attendance-auto-absent.mjs';
import {handleLineWebhook,messagingReady,LINE_WEBHOOK_PATH,runEntryMenuSync} from './line-messaging.mjs';
import {ENTRY_MENU_CRON,entryMenuSyncEnabled} from './tournament-entry-menu-sync.mjs';
import {menuReady,participantTallId} from './rich-menu.mjs';
import {stageA48BridgeReady,stageA48CatalogActive} from './stage-rich-menu-v4-sync.mjs';
import {notificationEnabled,runNotifications,NOTIFICATION_CRON} from './notifications.mjs';
const NAME='zenryoku-smash-app-native-business-stage';
const MARK='ZS_APP_NATIVE_BUSINESS_STAGE_20261124';
import {PRODUCTION_NORMAL_RUNTIME} from './runtime-identity.mjs';
const P='/d1-app/v1/';
const UI='/d1-app/live.html';
// The private PDF response path needs the identical marker and ready checks.
// Read both from one SQLite snapshot, only when the existing ready query
// would run anyway. No cached state and no change to the later BFF fences.
const entryPdfReadyRead=(req,u,env)=>req.method==='POST'&&!u.search&&req.headers.get('accept')==='application/vnd.zs.entry-pdf'&&[P+'tournament-entry/list',P+'tournament-entry/document-read'].includes(u.pathname)&&(PRODUCTION_NORMAL_RUNTIME||env.ZS_APP_STAGE_SETUP_ONLY==='true'&&setupEnabled(env));
const stageMarkerSql='SELECT marker FROM zs_app_business_stage_guard WHERE marker=? AND auth_only=1';
const entryReadySql="SELECT generation FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2";
const entryPdfMarkerSql=stageMarkerSql.replace('SELECT marker FROM','SELECT marker,('+entryReadySql+') AS entry_pdf_ready FROM');
const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{
 'content-type':'application/json; charset=utf-8','cache-control':'no-store',
 'x-content-type-options':'nosniff','referrer-policy':'no-referrer'}});
export async function handleBusinessStage(req,env,options={}){
 try{
  const u=new URL(req.url);
  if(u.protocol!=='https:'||!u.hostname.startsWith(NAME+'.')||
     !u.hostname.endsWith('.workers.dev')||u.origin!==env.APP_NATIVE_BFF_ORIGIN||
     env.APP_NATIVE_BFF_ENABLED!=='true'||env.APP_NATIVE_BUSINESS_ENABLED!==(PRODUCTION_NORMAL_RUNTIME?'true':'false')||
     env.ZS_APP_NATIVE_SYNTHETIC_ONLY==='true'||!env.APP_NATIVE_BFF_DB||
     env.APP_NATIVE_DB||(PRODUCTION_NORMAL_RUNTIME?
       env.ZS_APP_STAGE_AUTH_ONLY!==undefined||env.ZS_APP_STAGE_SETUP_ONLY!==undefined||env.ZS_APP_STAGE_AUTOMATED_PROVISION!==undefined||env.APP_NATIVE_SETUP_ENABLED!=='false'||env.ZS_APP_PRODUCTION_INITIALIZATION_ENABLED!==undefined||env.ZS_APP_PRODUCTION_SETUP_MODE!==undefined||env.ZS_APP_PROD_INIT_FROM!==undefined||env.ZS_APP_PROD_INIT_UNTIL!==undefined:
       env.ZS_APP_STAGE_AUTH_ONLY!=='true'))
   return reply(503,{ok:false,error:'unavailable'});
  if(PRODUCTION_NORMAL_RUNTIME){
   // The existing closed production candidate must never mount initialization or external sends.
   if(Object.keys(env).some(k=>/^(?:ZS_APP_STAGE_CRON_ENABLED|ZS_APP_PRODUCTION_(?:MESSAGING|MENU)_ENABLED|ZS_APP_STAGE_MESSAGING_ENABLED|APP_NATIVE_NOTIFICATION_.*SEND_ENABLED|APP_NATIVE_TOURNAMENT_ENTRY.*ENABLED)$/.test(k)&&env[k]!==undefined&&env[k]!=='false'))return reply(503,{ok:false,error:'production_not_approved'});
   if(u.pathname==='/d1-app/setup/'||u.pathname.startsWith(P+'setup/')||u.pathname===LINE_WEBHOOK_PATH)return reply(404,{ok:false,error:'not_found'});
  }
  const marker=await env.APP_NATIVE_BFF_DB.prepare(
   entryPdfReadyRead(req,u,env)?entryPdfMarkerSql:stageMarkerSql).bind(MARK).first();
  if(marker?.marker!==MARK)return reply(503,{ok:false,error:'unavailable'});
  let setupOnly=false,scheduleOnly=false;
  if(PRODUCTION_NORMAL_RUNTIME){
   const ready=entryPdfReadyRead(req,u,env)?{generation:marker.entry_pdf_ready}:await env.APP_NATIVE_BFF_DB.prepare(entryReadySql).first();
   if(ready?.generation!==2)return reply(503,{ok:false,error:'unavailable'});
   scheduleOnly=true;
  }else{
   setupOnly=env.ZS_APP_STAGE_SETUP_ONLY==='true';
   if(setupOnly&&!setupEnabled(env))return reply(503,{ok:false,error:'unavailable'});
   if(!setupOnly&&env.ZS_APP_STAGE_SETUP_ONLY!==undefined)return reply(503,{ok:false,error:'unavailable'});
   scheduleOnly=setupOnly&&(entryPdfReadyRead(req,u,env)?marker.entry_pdf_ready===2:!!(await env.APP_NATIVE_BFF_DB.prepare(entryReadySql).first()));
  }
  const devEnabled=env.APP_NATIVE_DEVELOPER_ENABLED==='true';
  const longEnabled=env.APP_NATIVE_LONG_SESSION_ENABLED==='true',pinEnabled=env.APP_NATIVE_DEVELOPER_PIN_ENABLED==='true',masterEnabled=env.APP_NATIVE_DEVELOPER_MASTER_ENABLED==='true';
  if(env.APP_NATIVE_DEVELOPER_MASTER_ENABLED!==undefined&&(!masterEnabled||!pinEnabled||!devEnabled))return reply(503,{ok:false,error:'unavailable'});
  if(pinEnabled&&!masterEnabled){const k=await env.APP_NATIVE_BFF_DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='app_developer_master_credentials'").first();if(k?.name==='app_developer_master_credentials')return reply(503,{ok:false,error:'unavailable'});}
  if(env.APP_NATIVE_DEVELOPER_PIN_ENABLED!==undefined&&(!pinEnabled||!devEnabled))return reply(503,{ok:false,error:'unavailable'});
  // A missing binding after the upgrade must not silently reinterpret a
  // protected member's real team as application duty permission.
  if(devEnabled&&!pinEnabled){const p=await env.APP_NATIVE_BFF_DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='app_developer_pin_state'").first();if(p?.name==='app_developer_pin_state')return reply(503,{ok:false,error:'unavailable'});}
  if(PRODUCTION_NORMAL_RUNTIME?(!devEnabled||!pinEnabled||!masterEnabled||!longEnabled||!scheduleOnly):(env.APP_NATIVE_DEVELOPER_ENABLED!==undefined&&(!devEnabled||!longEnabled||!scheduleOnly||!messagingReady(env))))return reply(503,{ok:false,error:'unavailable'});
  if(env.APP_NATIVE_LONG_SESSION_ENABLED!==undefined&&(!longEnabled||!scheduleOnly||env.APP_NATIVE_LIFF_ENABLED!=='true'||env.ZS_APP_STAGE_MEMBER_ENABLED!=='true'||env.ZS_APP_STAGE_RECEIPT_ENABLED!=='true'))return reply(503,{ok:false,error:'unavailable'});
  // Only the dedicated stage entry imports and provides the optional dev handler.
  if(!PRODUCTION_NORMAL_RUNTIME&&scheduleOnly&&typeof options.miniAppProof==='function'){
   const proof=await options.miniAppProof(req,env,{pinAuthority:developerPinEnabled(env),theme:options.legacyAssets?.['d1-sky-premium.css']});
   if(proof)return proof;
  }
  if(u.pathname===P+'health'&&req.method==='GET'&&!u.search){
   if(longEnabled){const table=await env.APP_NATIVE_BFF_DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='app_session_windows'").first();if(table?.name!=='app_session_windows')return reply(503,{ok:false,error:'unavailable'});}
   if(devEnabled){const tables=await env.APP_NATIVE_BFF_DB.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('app_developer_accounts','app_developer_switches')").first();if(tables?.n!==2)return reply(503,{ok:false,error:'unavailable'});}
   if(pinEnabled){const t=await env.APP_NATIVE_BFF_DB.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('app_developer_pin_state','app_developer_pin_events')").first();if(t?.n!==2)return reply(503,{ok:false,error:'unavailable'});}
   if(masterEnabled){const k=await env.APP_NATIVE_BFF_DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='app_developer_master_credentials'").first();if(k?.name!=='app_developer_master_credentials')return reply(503,{ok:false,error:'unavailable'});}
   const lastAccess=!!(scheduleOnly&&(PRODUCTION_NORMAL_RUNTIME?devEnabled&&env.APP_NATIVE_LAST_ACCESS_ENABLED==='true':lineLastAccessEnabled(env))&&(await env.APP_NATIVE_BFF_DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='app_member_last_access'").first())?.name==='app_member_last_access');
   return reply(200,{ok:true,...(!PRODUCTION_NORMAL_RUNTIME&&scheduleOnly?(stageA48CatalogActive(env)?{stageA48Bridge:'active'}:stageA48BridgeReady(env)?{stageA48Bridge:'inactive'}:{}):{}),...(lastAccess?{lastAccessEnabled:true}:{}),service:PRODUCTION_NORMAL_RUNTIME?'production-normal-candidate':scheduleOnly?'business-stage-schedule':setupOnly?'business-stage-setup-only':'business-stage-auth-only',d1:true,businessEnabled:PRODUCTION_NORMAL_RUNTIME,setupEnabled:false,scheduleEnabled:scheduleOnly,...(longEnabled?{longSessionEnabled:true}:{}),...(devEnabled?{developerEnabled:true}:{}),...(pinEnabled?{developerPinEnabled:true}:{}),...(masterEnabled?{developerMasterEnabled:true}:{})});
  }
  // Initial provisioning is retired. No HTTP path to it is mounted.
  // Strip exactly the known ChatGPT attribution, only on the public GET entry.
  // Never normalize callbacks, credentials, unknown queries or business routes.
  if(req.method==='GET'&&(u.pathname==='/d1-app/'||(scheduleOnly&&u.pathname==='/d1-app/schedule/'))&&u.search==='?utm_source=chatgpt.com')
   return new Response(null,{status:303,headers:{location:u.pathname,'cache-control':'no-store','referrer-policy':'no-referrer'}});
  const liffOnly=scheduleOnly&&env.APP_NATIVE_LIFF_ENABLED==='true'&&typeof env.APP_NATIVE_LIFF_ID==='string'&&/^\d{5,20}-[A-Za-z0-9]{6,40}$/.test(env.APP_NATIVE_LIFF_ID)&&env.APP_NATIVE_LIFF_ID.startsWith(env.LINE_LOGIN_CHANNEL_ID+'-');
  // Check the publication fence before exposing entry assets/routes or LINE hooks.
  // An existing, authenticated operation receipt remains read-only and available.
  // The stage build alone can opt in; no request parameter/header or scheduled
  // event can select this exception. The outer identity and ready guards remain.
  const stageMenu=liffOnly&&entryStageMenuValidationAllowed(env,options,PRODUCTION_NORMAL_RUNTIME)&&menuReady(env)&&!!participantTallId(env);
  if(liffOnly&&(entryStageValidationAllowed(env,options,PRODUCTION_NORMAL_RUNTIME,u.pathname===LINE_WEBHOOK_PATH)||stageMenu&&u.pathname!==LINE_WEBHOOK_PATH))options={...options,entryReleasePaused:false};
  if(liffOnly&&u.pathname!==LINE_WEBHOOK_PATH&&entryStageBenefitsValidationAllowed(env,options,PRODUCTION_NORMAL_RUNTIME)&&(env.APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED!=='true'||stageMenu))options={...options,entryReleasePaused:false};
  if(entryReleasePaused(env,options)){
   if(liffOnly&&env.ZS_APP_STAGE_MEMBER_ENABLED==='true'&&req.method==='GET'&&(
      u.pathname==='/d1-app/liff/'&&entryLaunchTarget(u.search,true)||
      u.pathname==='/d1-app/liff/tournament-entry.html'&&entryPageSelection(u.search)||
      u.pathname==='/d1-app/liff/registration.html'&&entryRegistrationSelection(u.search))){
    return new Response(ENTRY_PAUSED_HTML,{status:200,headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-robots-tag':'noindex, nofollow','content-security-policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
   }
   if(!(req.method==='POST'&&u.pathname===P+'tournament-entry/lookup'&&!u.search))env=entryReleaseEnvironment(env,true);
  }
  if(u.pathname===LINE_WEBHOOK_PATH){
   if(!liffOnly||env.ZS_APP_STAGE_MEMBER_ENABLED!=='true'||!messagingReady(env))return reply(404,{ok:false,error:'not_found'});
   options={...options,entryMenuValidation:stageMenu};
   return await handleLineWebhook(req,env,options);
  }
  const guestEnabled=liffOnly&&env.ZS_APP_STAGE_MEMBER_ENABLED==='true'&&env.ZS_APP_STAGE_GUEST_ENABLED==='true';
  if(scheduleOnly&&options.legacyAssets&&req.method==='GET'&&u.pathname.startsWith('/d1-app/')){
   const prefix=liffOnly&&u.pathname.startsWith('/d1-app/liff/')?'/d1-app/liff/':'/d1-app/';
   const name=u.pathname.slice(prefix.length),assets=options.legacyAssets;
   if(Object.hasOwn(assets,name)&&!name.endsWith('.html')&&(!u.search||/^\?v=[A-Za-z0-9_-]{1,200}$/.test(u.search))){
    // A single public, non-personal, hash-verified design sprite. Existing route
    // restrictions and CSP are unchanged; do not broaden other binary routes.
    if(name==='sky-premium-icons.webp')return new Response(Uint8Array.from(atob(assets[name]),c=>c.charCodeAt(0)),{headers:{'content-type':'image/webp','cache-control':'no-store','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin'}});
    if(/^smash-sample-v1-S(?:0[1-9]|1[0-9]|2[0-4])\.webp$/.test(name)){if(!liffOnly||env.APP_NATIVE_MY_SMASH_STORE_ENABLED!=='true')return reply(404,{ok:false,error:'not_found'});return new Response(Uint8Array.from(atob(assets[name]),c=>c.charCodeAt(0)),{headers:{'content-type':'image/webp','cache-control':'public, max-age=31536000, immutable','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin'}});}
    if(/^smash-nr-v2-(?:N-(?:0[1-9]|[1-4][0-9]|50)|R-(?:0[1-9]|[12][0-9]|30))\.webp$/.test(name)){
     if(prefix!=='/d1-app/liff/'||!liffOnly||env.APP_NATIVE_MY_SMASH_STORE_ENABLED!=='true'||env.APP_NATIVE_MY_SMASH_ENABLED!=='true'||env.ZS_APP_STAGE_MEMBER_ENABLED!=='true'||u.search)return reply(404,{ok:false,error:'not_found'});
     const headers={'content-type':'image/webp','cache-control':'public, max-age=0, must-revalidate','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin'};
     const tag=options.nrImageEtags?.[name];
     if(typeof tag==='string'&&/^"[a-f0-9]{64}"$/.test(tag)){
      headers.etag=tag;
      const given=req.headers.get('if-none-match');
      if(given&&(given.trim()==='*'||given.split(',').some(x=>{const v=x.trim();return v===tag||v==='W/'+tag;})))return new Response(null,{status:304,headers});
     }
     return new Response(Uint8Array.from(atob(assets[name]),x=>x.charCodeAt(0)),{headers});
    }
    if(['d1-tournament-entry-export.js','d1-tournament-entry-documents.js','d1-tournament-entry-transfer.js'].includes(name)&&(!liffOnly||prefix!=='/d1-app/liff/'||env.ZS_APP_STAGE_MEMBER_ENABLED!=='true'||env.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED!=='true'))return reply(404,{ok:false,error:'not_found'});
    const type=name.endsWith('.css')?'text/css':'text/javascript';
    const movieImmutable=name==='d1-my-smash-movie-data.js'&&u.search==='?v=ea0ae220901da8829e15b36a14ba76a0bc060cbd';
    return new Response(assets[name],{headers:{'content-type':type+'; charset=utf-8','cache-control':movieImmutable?'public, max-age=31536000, immutable':'no-store','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin'}});
   }
  }
  const auth=['/d1-app/',P+'auth/start',P+'auth/callback',P+'auth/session',P+'auth/logout'];
  const schedule=['/d1-app/schedule/',UI,P+'schedule/list',P+'schedule/inquiry',P+'member/manage/list',P+'schedule/add',P+'schedule/confirm',P+'schedule/lookup-add',P+'schedule/lookup-confirm',P+'schedule/edit',P+'schedule/lookup-edit',P+'schedule/participation-lock',P+'schedule/lookup-participation-lock',...(env.ZS_APP_STAGE_DELETE_ENABLED==='true'?[P+'schedule/delete-preview',P+'schedule/delete',P+'schedule/lookup-delete',P+'schedule/archive-list']:[])];
  const participationRoutes=['parking/list','parking/change','parking/lookup','attendance/mine','attendance/schedule','attendance/submit','attendance/lookup','developer/audit-members','developer/audit-history','developer/line-quota','developer/system-status','developer/group-config','developer/group-config-save',...(notificationEnabled(env)?['notification/settings','notification/history','notification/follow-plan']:[]),'participant/list','participant/view','participant/view-fast','participant/change','participant/lookup','participant/add-candidates','participant/add','participant/add-lookup','visitor/practices','visitor/mine','visitor/admin-list','visitor/request','visitor/decide','visitor/modify','visitor/lookup'].map(x=>P+x);
  const liffRoutes=['/d1-app/liff/','/d1-app/liff/live.html',P+'auth/liff/challenge',P+'auth/liff/exchange',...(roleScreenLiffId(env)?['/d1-app/liff/role-switch.html','/d1-app/liff/role-switch-close.html',P+'developer/role-switch']:[]),...(env.ZS_APP_STAGE_MEMBER_ENABLED==='true'?['/d1-app/liff/registration.html','/d1-app/liff/access.html','/d1-app/liff/match.html','/d1-app/liff/match-view.html','/d1-app/liff/attendance.html','/d1-app/liff/participants.html','/d1-app/liff/participants-tall.html','/d1-app/liff/visitor.html','/d1-app/liff/visitor-admin.html','/d1-app/liff/schedule-master.html',P+'member/status',P+'member/apply',...(devEnabled?[P+'developer/enroll',P+'developer/manual-member-register',P+'developer/manual-member-lookup',...(env.APP_NATIVE_DEVELOPER_PIN_ENABLED==='true'?(masterEnabled?[P+'developer/passphrase-status',P+'developer/passphrase-change']:[P+'developer/pin-change']):[])]:[]),...['lookup','decide','edit','role','withdraw'].map(a=>P+'member/manage/'+a),...participationRoutes,...(env.APP_NATIVE_MY_SMASH_ENABLED==='true'?['/d1-app/liff/my-smash.html',P+'my-smash/activity',P+'my-smash/matches',P+'my-smash/titles',...(env.APP_NATIVE_MY_SMASH_STORE_ENABLED==='true'?['/d1-app/liff/my-smash-gacha.html',...(env.APP_NATIVE_MY_SMASH_IMAGE_ENABLED==='true'?[P+'my-smash/image/read']:[]),...(env.APP_NATIVE_MY_SMASH_MARKS_ENABLED==='true'?[P+'my-smash/mark']:[]),...['wallet','profile','draw','exchange','lookup','cancel','settle','admin/read','admin/inventory','admin/change','admin/lookup',...(env.APP_NATIVE_MY_SMASH_MANAGED_ENABLED==='true'&&env.APP_NATIVE_MY_SMASH_IMAGE_ENABLED==='true'?['managed/read','managed/save','managed/image','managed/lookup']:[])].map(p=>P+'my-smash/'+p)]:[])]:[]),...(env.APP_NATIVE_TOURNAMENT_ENABLED==='true'?['tournament/list','tournament/change','tournament/lookup'].map(x=>P+x):[]),...(env.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED==='true'?['/d1-app/liff/tournament-entry.html',...['list','profiles','profile','rank','notice','tournament','duty','application','lookup','export','history','document-read','document-save','document-manifest','document-chunk','upload-begin','upload-chunk','upload-verify','upload-seal','upload-status','upload-cancel','association-list','association-detail'].map(x=>P+'tournament-entry/'+x)]:[]),...['overview','payment','category','adjustment','expense','cash/get','cash/save','collection/lookup','ledger','ledger/change','ledger/lookup','match/practices','match/get','match/create','match/change','match/delete','match/operation','match/archive-list','match/restore-preview','match/restore'].map(x=>P+x)]:[])];
  const receiptEnabled=liffOnly&&env.ZS_APP_STAGE_MEMBER_ENABLED==='true'&&env.ZS_APP_STAGE_RECEIPT_ENABLED==='true';
  const optionalReceipt=receiptOptionalStage(env,{receiptEnabled,clientId:env.LINE_LOGIN_CHANNEL_ID,origin:u.origin});
  const receiptRoutes=[P+'receipt/preflight',...(optionalReceipt?[P+'receipt/optional-stage',P+'receipt/optional-attach']:[P+'receipt/upload']),P+'receipt/get',P+'receipt/lookup',P+'receipt/review-list',P+'receipt/review-inspect',...(receiptLegacyCloseStage(env,{receiptEnabled,clientId:env.LINE_LOGIN_CHANNEL_ID,origin:u.origin})?[P+'receipt/review-close']:[]),...(financeRecoveryStage(env,{receiptEnabled,clientId:env.LINE_LOGIN_CHANNEL_ID,origin:u.origin})?[P+'finance/recovery-inspect',P+'finance/recovery-close']:[]),P+'receipt/manage-list',P+'receipt/manage-preview',P+'receipt/manage-trash',P+'receipt/manage-reconcile'];
  const guestRoutes=['/d1-app/guest.html',P+'match/share',P+'match/share/revoke',P+'match/guest'];
  const sampleRoute=liffOnly&&env.ZS_APP_STAGE_MEMBER_ENABLED==='true'&&env.APP_NATIVE_MY_SMASH_ENABLED==='true'&&env.APP_NATIVE_MY_SMASH_SAMPLES_ENABLED==='true'&&/^\/d1-app\/liff\/smash-sample-managed-S-[a-f0-9]{16}\.jpg$/.test(u.pathname);
  const menuRoute=!PRODUCTION_NORMAL_RUNTIME&&liffOnly&&env.ZS_APP_STAGE_MEMBER_ENABLED==='true'&&typeof options.miniMenu?.menuEnabled==='function'&&(
   u.pathname===options.miniMenu.MENU_ROOT||u.pathname.startsWith(options.miniMenu.MENU_ROOT+'/')||
   [P+'miniapp-menu/challenge',P+'miniapp-menu/exchange',P+'miniapp-menu/context',P+'miniapp-menu/summary',P+'miniapp-menu/launch'].includes(u.pathname));
  if(!auth.includes(u.pathname)&&!menuRoute&&!sampleRoute&&!(scheduleOnly&&schedule.includes(u.pathname))&&!(liffOnly&&liffRoutes.includes(u.pathname))&&!(guestEnabled&&guestRoutes.includes(u.pathname))&&!(receiptEnabled&&receiptRoutes.includes(u.pathname)))return reply(404,{ok:false,error:'not_found'});
  return await handleAppNativeWorker(req,(PRODUCTION_NORMAL_RUNTIME||setupOnly)?{...env,ZS_APP_STAGE_AUTH_ONLY:'false',...(!PRODUCTION_NORMAL_RUNTIME?{ZS_APP_STAGE_AUTOMATED_PROVISION:'true'}:{}),...(scheduleOnly?{APP_NATIVE_BUSINESS_ENABLED:'true',ZS_APP_STAGE_SCHEDULE_UI:'true',APP_NATIVE_SCHEDULE_DELETE_ENABLED:env.ZS_APP_STAGE_DELETE_ENABLED==='true'?'true':'false',APP_NATIVE_MEMBER_ENABLED:liffOnly&&env.ZS_APP_STAGE_MEMBER_ENABLED==='true'?'true':'false',APP_NATIVE_PARTICIPATION_ENABLED:liffOnly&&env.ZS_APP_STAGE_MEMBER_ENABLED==='true'?'true':'false',APP_NATIVE_COLLECTION_ENABLED:liffOnly&&env.ZS_APP_STAGE_MEMBER_ENABLED==='true'?'true':'false',APP_NATIVE_LEDGER_ENABLED:liffOnly&&env.ZS_APP_STAGE_MEMBER_ENABLED==='true'?'true':'false',APP_NATIVE_MATCH_ENABLED:liffOnly&&env.ZS_APP_STAGE_MEMBER_ENABLED==='true'?'true':'false',APP_NATIVE_GUEST_ENABLED:guestEnabled?'true':'false',APP_NATIVE_RECEIPT_ENABLED:receiptEnabled?'true':'false'}:{})}:env,options);
 }catch{return reply(503,{ok:false,error:'unavailable'});}
}
// Candidate only: existing deployment has no Cron trigger or enabling binding.
// An exact separately approved scheduled event is the only automatic writer.
export const BUSINESS_STAGE_CRON='0 15 * * *';
export const BUSINESS_STAGE_LEGACY_CRON='*/15 * * * *';
export const BUSINESS_STAGE_NOTIFICATION_CRON=NOTIFICATION_CRON;
export async function handleBusinessStageScheduled(controller,env,options={}){
 const {clock=()=>new Date(),fetchImpl=fetch}=options;
 // Only the exact menu tick may retain the core flags. All other scheduled
 // events continue through the original publication fence.
 const stageMenu=controller?.cron===ENTRY_MENU_CRON&&entryStageMenuValidationAllowed(env,options,PRODUCTION_NORMAL_RUNTIME)&&menuReady(env)&&!!participantTallId(env);
 if(stageMenu)options={...options,entryReleasePaused:false};
 if(controller?.cron===BUSINESS_STAGE_CRON&&entryStageBenefitsValidationAllowed(env,options,PRODUCTION_NORMAL_RUNTIME))options={...options,entryReleasePaused:false};
 if(entryReleasePaused(env,options))env=entryReleaseEnvironment(env);
 if(env?.ZS_APP_STAGE_CRON_ENABLED!=='true')return {ok:true,skipped:true};
 const noGo=()=>{throw Error('ZS_APP_STAGE_CRON_NO_GO');};
 let u;try{u=new URL(env.APP_NATIVE_BFF_ORIGIN);}catch{noGo();}
 if(![BUSINESS_STAGE_CRON,BUSINESS_STAGE_LEGACY_CRON,...(notificationEnabled(env)?[BUSINESS_STAGE_NOTIFICATION_CRON]:[]),...(entryMenuSyncEnabled(env)?[ENTRY_MENU_CRON]:[])].includes(controller?.cron)||u.protocol!=='https:'||u.origin!==env.APP_NATIVE_BFF_ORIGIN||
    !u.hostname.startsWith(NAME+'.')||!u.hostname.endsWith('.workers.dev')||
    env.APP_NATIVE_BFF_ENABLED!=='true'||env.APP_NATIVE_BUSINESS_ENABLED!=='false'||
    env.ZS_APP_STAGE_AUTH_ONLY!=='true'||env.ZS_APP_STAGE_SETUP_ONLY!=='true'||
    env.ZS_APP_NATIVE_SYNTHETIC_ONLY==='true'||env.APP_NATIVE_DB||!env.APP_NATIVE_BFF_DB||!setupEnabled(env))noGo();
 const db=env.APP_NATIVE_BFF_DB;
 const marker=await db.prepare('SELECT marker FROM zs_app_business_stage_guard WHERE marker=? AND auth_only=1').bind(MARK).first();
 if(marker?.marker!==MARK)noGo();
 const ready=await db.prepare("SELECT generation FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2").first();
 if(ready?.generation!==2)noGo();
 if(controller.cron===ENTRY_MENU_CRON){if(!stageMenu&&entryReleasePaused(env,options)||env.ZS_APP_STAGE_MEMBER_ENABLED!=='true'||!messagingReady(env)||!entryMenuSyncEnabled(env))noGo();return runEntryMenuSync(env,{clock,fetchImpl,probeOnly:options.entryMenuIdleProbe===true});}
 if(controller.cron===BUSINESS_STAGE_NOTIFICATION_CRON){if(env.ZS_APP_STAGE_MEMBER_ENABLED!=='true'||!messagingReady(env))noGo();return runNotifications(controller,env,{clock,fetchImpl});}
 // Use actual JST execution day; a delayed event must not publish past dates.
 const now=clock(),auditHmacKey=env.APP_NATIVE_AUDIT_HMAC_KEY;
 // Old-format events may already be queued during the configuration update.
 // Both handlers use the same idempotent receipts; no alternate HTTP writer.
 let schedule=null,absence=null,failed=false;
 try{
  const window=scheduleAutoWindow(now),slot=Date.parse(window.start+'T00:00:00+09:00');
  // Only the daily trigger for JST 25th 00:00 may execute monthly publication.
  // A delayed prior-day event or obsolete 15-minute event must not publish.
  // Accept the scheduled midnight minute, not only its first millisecond.
  schedule=controller.cron===BUSINESS_STAGE_CRON&&Number.isSafeInteger(controller.scheduledTime)&&controller.scheduledTime>=slot&&controller.scheduledTime<slot+60000&&now.getTime()>=controller.scheduledTime&&window.start.endsWith('-25')
   ?await runAppNativeScheduleAuto({db:env.APP_NATIVE_LEDGER_INTEGRITY_V1==='true'?{ledgerIntegrityV1:true,prepare:s=>db.prepare(s),batch:s=>db.batch(s)}:db,auditHmacKey,now})
   :{ok:true,window,checked:0,committed:0,already:0,unknown:0,monthlySkipped:true};
 }catch{failed=true;}
 if(env.ZS_APP_STAGE_MEMBER_ENABLED==='true'){try{absence=await runAttendanceAutoAbsent({db,auditHmacKey,now});}catch{failed=true;}}
 let entryRewards=null;
 if(controller.cron===BUSINESS_STAGE_CRON&&env.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED==='true'&&env.APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_ENABLED==='true'&&env.ZS_APP_STAGE_MEMBER_ENABLED==='true'&&env.APP_NATIVE_MY_SMASH_ENABLED==='true'&&env.APP_NATIVE_MY_SMASH_STORE_ENABLED==='true'){try{entryRewards=await settleEntryRewards(db,now,env.APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_FROM);}catch{failed=true;}}
 let uploadCleanup=null;
 if(controller.cron===BUSINESS_STAGE_CRON&&env.ZS_APP_STAGE_MEMBER_ENABLED==='true'){
  // Existing daily scheduled execution, same environment/setup marker gate.
  // Never add a cron, access a different database or resend business writes.
  try{uploadCleanup=await cleanupExpiredUploadSets({db,now});if(uploadCleanup.skipped)uploadCleanup=null;}catch{failed=true;}
 }
 if(failed||schedule?.unknown||absence?.unknown)throw Error('ZS_APP_STAGE_CRON_RESULT_UNKNOWN');
 return {...schedule,...(absence?{attendanceAutoAbsent:absence}:{}),...(entryRewards?{entryRewards}:{}),...(uploadCleanup?{entryUploadCleanup:uploadCleanup}:{})};
}
export default {fetch:(req,env)=>handleBusinessStage(req,env),
 scheduled:async(controller,env)=>{await handleBusinessStageScheduled(controller,env);}};

