'use strict';
const {prepareFullMenu}=require('./app-native-production-full-menu.cjs');
// Offline only. No I/O, credentials, deployment or production activation.
const spec=Object.freeze({
  "worker": "zenryoku-smash-app-prd",
  "subdomain": "zensuma",
  "origin": "https://zenryoku-smash-app-prd.zensuma.workers.dev",
  "database": "zenryoku-smash-app-native-production-d1",
  "marker": "ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1",
  "markerTable": "zs_app_business_production_guard",
  "environment": "app-native-business-production",
  "stageWorker": "zenryoku-smash-app-native-business-stage",
  "stageMarker": "ZS_APP_NATIVE_BUSINESS_STAGE_20261124",
  "stageTable": "zs_app_business_stage_guard"
});
// CP115: exact non-secret identifiers confirmed in the owner's console.
// No old webhook URL, credentials, or individual LINE identifier is stored.
const confirmedLegacy=Object.freeze({messagingChannelId:'2012596717',providerId:'2005805063',botBasicId:'@983lkprz'});
function fail(code){throw new Error("PRODUCTION_PREPARATION_NO_GO_"+code)}

function exact(x,keys){return x!==null&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k))}

function validateProductionTarget(input){
 const keys=["revision","accountId","databaseId","origin","loginChannelId","messagingChannelId","fullLiffId","receiptDeploymentId","receiptFolderId","protected"];
 const reuse=Object.hasOwn(input||{},'legacyLine');
 if(!exact(input,reuse?[...keys,'legacyLine']:keys))fail("FIELDS");
 const legacy=input.legacyLine;
 if(reuse&&(!exact(legacy,['messagingChannelId','providerId','botBasicId','source','approval'])||
   legacy.messagingChannelId!==input.messagingChannelId||Object.entries(confirmedLegacy).some(([k,v])=>legacy[k]!==v)||!/^\d{5,20}$/.test(legacy.providerId||'')||
   typeof legacy.botBasicId!=='string'||!/^@[A-Za-z0-9._-]{1,80}$/.test(legacy.botBasicId)||
   legacy.source!=='confirmed-old-gas-official-account'||legacy.approval!=='20261202-legacy-official-account-only'))fail('LEGACY_LINE');
 const patterns={revision:/^[0-9a-f]{40}$/,accountId:/^[0-9a-f]{32}$/,databaseId:/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/,origin:/^https:\/\/zenryoku-smash-app-prd\.zensuma\.workers\.dev$/,loginChannelId:/^\d{5,20}$/,messagingChannelId:/^\d{5,20}$/,fullLiffId:/^\d{5,20}-[A-Za-z0-9]{6,40}$/,receiptDeploymentId:/^[A-Za-z0-9_-]{20,200}$/,receiptFolderId:/^[A-Za-z0-9_-]{10,200}$/};
 for(const [k,re] of Object.entries(patterns))if(typeof input[k]!=="string"||!re.test(input[k]))fail("FORMAT_"+k);
 if(input.loginChannelId===input.messagingChannelId||!input.fullLiffId.startsWith(input.loginChannelId+"-"))fail("LINE_BINDING");
 if(input.protected?.kind==='zs-protected-sha256-v1'){
  require('./app-native-production-protected.cjs').assertNoProtectedReuse(input,reuse?legacy:null);
 }else{
 const categories={accountIds:["accountId"],databaseIds:["databaseId"],origins:["origin"],channelIds:["loginChannelId","messagingChannelId"],liffIds:["fullLiffId"],receiptDeploymentIds:["receiptDeploymentId"],receiptFolderIds:["receiptFolderId"]};
 if(!exact(input.protected,Object.keys(categories)))fail("PROTECTED_INVENTORY");
 for(const [k,fields] of Object.entries(categories)){
  const a=input.protected[k];
  if(!Array.isArray(a)||a.length<1||a.length>100||a.some(v=>typeof v!=="string"||!v||v!==v.trim())||new Set(a).size!==a.length)fail("PROTECTED_"+k);
  for(const f of fields)if(a.some(v=>v.toLowerCase()===input[f].toLowerCase())&&!(reuse&&k==='channelIds'&&f==='messagingChannelId'&&legacy.messagingChannelId===input[f]))fail("REUSED_"+f);
  if(reuse&&k==='channelIds'&&!a.includes(legacy.messagingChannelId))fail('LEGACY_NOT_IN_INVENTORY');
 }
 }
 const protectedLine=["2012602642","2012771887","2012782629",confirmedLegacy.messagingChannelId];
 if((input.protected?.kind!=='zs-protected-sha256-v1'&&!protectedLine.every(id=>input.protected.channelIds.includes(id)))||protectedLine.includes(input.loginChannelId)||
   protectedLine.includes(input.messagingChannelId)&&!(reuse&&input.messagingChannelId===confirmedLegacy.messagingChannelId))fail("KNOWN_LINE");
 const {protected:inventory,...ids}=input;
 return Object.freeze({...ids,...(reuse?{legacyLine:Object.freeze({...legacy})}:{}),workerName:spec.worker,databaseName:spec.database,marker:spec.marker,markerTable:spec.markerTable,environment:spec.environment,callback:input.origin+"/d1-app/v1/auth/callback",fullEndpoint:input.origin+"/d1-app/liff/",receiptUrl:"https://script.google.com/macros/s/"+input.receiptDeploymentId+"/exec",openingYen:0,initialAdminCount:1,copyExistingData:false,entryEnabled:false,cronEnabled:false,notificationSendEnabled:false,releaseAllowed:false});
}

function replaceExact(s,old,next,expected=1){if(typeof s!=="string"||s.split(old).length!==expected+1)fail("SOURCE_DRIFT");return s.split(old).join(next)}

function prepareProductionSources(input,sources){
 const target=validateProductionTarget(input);
 if(!exact(sources,["worker","auth","live","registration","marker","tabs","messaging"])||Object.values(sources).some(s=>typeof s!=="string"||s.length<20))fail("SOURCE_FIELDS");
 let worker=replaceExact(sources.worker,"const NAME='"+spec.stageWorker+"';","const PRODUCTION_ORIGIN="+JSON.stringify(target.origin)+";\nconst PRODUCTION_REVISION="+JSON.stringify(target.revision)+";");
 worker=replaceExact(worker,"const MARK='"+spec.stageMarker+"';","const MARK='"+spec.marker+"';");
 worker=replaceExact(worker,"!u.hostname.startsWith(NAME+'.')||","u.origin!==PRODUCTION_ORIGIN||env.ZS_APP_PRODUCTION_REVISION!==PRODUCTION_REVISION||",2);
 worker=replaceExact(worker,spec.stageTable,spec.markerTable,2);
 // No live production entry point exists in this preparation artifact. Retain
 // shared candidate behavior for offline review, but never expose it as fetch/Cron.
 const tail="export default {fetch:(req,env)=>handleBusinessStage(req,env),\n scheduled:async(controller,env)=>{await handleBusinessStageScheduled(controller,env);}};";
 worker=replaceExact(worker,tail,"export default {fetch:()=>reply(503,{ok:false,error:'production_not_approved'}),scheduled:()=>{throw Error('PRODUCTION_NOT_APPROVED');}};");
 // Production candidate must keep entry disabled even if a wrong flag is supplied.
 // Stage-only menu exceptions must be compiled out, not merely disabled by
 // a caller option. Retain the original closed production publication fence.
 worker=replaceExact(worker,"import {menuReady,participantTallId} from './rich-menu.mjs';","");
 worker=replaceExact(worker,"const stageMenu=liffOnly&&entryStageMenuValidationAllowed(env,options,PRODUCTION_NORMAL_RUNTIME)&&menuReady(env)&&!!participantTallId(env);","const stageMenu=false;");
 worker=replaceExact(worker,"const stageMenu=controller?.cron===ENTRY_MENU_CRON&&entryStageMenuValidationAllowed(env,options,PRODUCTION_NORMAL_RUNTIME)&&menuReady(env)&&!!participantTallId(env);","const stageMenu=false;");
 worker=replaceExact(worker,"  if(liffOnly&&u.pathname!==LINE_WEBHOOK_PATH&&entryStageBenefitsValidationAllowed(env,options,PRODUCTION_NORMAL_RUNTIME)&&messagingReady(env)&&(env.APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED!=='true'||stageMenu))options={...options,entryReleasePaused:false};","");
 worker=replaceExact(worker," if(controller?.cron===BUSINESS_STAGE_CRON&&entryStageBenefitsValidationAllowed(env,options,PRODUCTION_NORMAL_RUNTIME))options={...options,entryReleasePaused:false};","");
 worker=replaceExact(worker,"if(entryReleasePaused(env,options)){","{");
 worker=replaceExact(worker,"if(!(req.method==='POST'&&u.pathname===P+'tournament-entry/lookup'&&!u.search))env=entryReleaseEnvironment(env,true);","env=entryReleaseEnvironment(env);");
 worker=replaceExact(worker,"export async function handleBusinessStage(","async function handleBusinessStage(");
 worker=replaceExact(worker,"export async function handleBusinessStageScheduled(","async function handleBusinessStageScheduled(");
 worker=replaceExact(worker,"if(entryReleasePaused(env,options))env=entryReleaseEnvironment(env);","env=entryReleaseEnvironment(env);");
 const start="export async function provisionApprovedStage(req,env,{clock=()=>new Date()}={}){",end="\nexport async function handleAppNativeBff(";
 const a=sources.auth.indexOf(start),b=sources.auth.indexOf(end,a);
 if(a<0||b<=a||sources.auth.split(start).length!==2||sources.auth.split(end).length!==2||!sources.auth.slice(a,b).includes("amountYen:1000"))fail("BOOTSTRAP_SOURCE_DRIFT");
 let auth=sources.auth.slice(0,a)+"export async function provisionApprovedStage(){return json(404,{ok:false,error:'not_found'});}\n"+sources.auth.slice(b);
 // Bind the candidate BFF to the same exact origin, revision and new LINE
 // login channel, not just the outer Worker. Initial setup remains opt-in.
 auth=replaceExact(auth,"function config(env,request){","function config(env,request){\n if(env?.APP_NATIVE_BFF_ORIGIN!=="+JSON.stringify(target.origin)+"||env.ZS_APP_PRODUCTION_REVISION!=="+JSON.stringify(target.revision)+"||env.LINE_LOGIN_CHANNEL_ID!=="+JSON.stringify(target.loginChannelId)+")deny(503,'unavailable');");
 const setupAnchor="  if([P+'setup/status',P+'setup/admin',P+'setup/opening',P+'setup/lookup'].includes(path)){";
 auth=replaceExact(auth,setupAnchor,setupAnchor+"\n   const setupWrite=path===P+'setup/admin'||path===P+'setup/opening';\n   if(!['active','recovery'].includes(env.ZS_APP_PRODUCTION_SETUP_MODE)||setupWrite&&env.ZS_APP_PRODUCTION_SETUP_MODE!=='active')deny(404,'not_found');");
 auth=replaceExact(auth,"if(s.source==='liff')deny(403,'forbidden'); // no LIFF bootstrap or OIDC impersonation","if(s.source!=='oidc'||!eq(await digest(s.sub),env.PHASE39_BOOTSTRAP_SUB_SHA256))deny(403,'forbidden'); // production initial subject only");
 auth=replaceExact(auth,"   const result=await writeSetup({...args,body,action:path.endsWith('/admin')?'admin':'opening'});","   if(path===P+'setup/opening'&&body?.amountYen!==0)deny(400,'invalid_input');\n   const result=await writeSetup({...args,body,action:path.endsWith('/admin')?'admin':'opening'});");
 const old="!location.hostname.startsWith('"+spec.stageWorker+".')||!location.hostname.endsWith('.workers.dev')";
 const replacement="location.origin!=="+JSON.stringify(target.origin);
 const live=replaceExact(sources.live,old,replacement),registration=replaceExact(sources.registration,old,replacement);
 const marker=prepareProductionMarker(sources.marker);
 const menu=prepareFullMenu(target,sources.tabs,sources.messaging);
 worker=replaceExact(worker,"from './auth-bff.mjs'","from './production-auth.generated.mjs'");
 worker=replaceExact(worker,"from './line-messaging.mjs'","from './production-line-messaging.generated.mjs'");
 auth=replaceExact(auth,"from './line-messaging.mjs'","from './production-line-messaging.generated.mjs'");
 auth=replaceExact(auth,"from './rich-menu.mjs'","from './production-rich-menu.generated.mjs'");
 auth=replaceExact(auth,"from './rich-menu-tabs.mjs'","from './production-rich-menu-tabs.generated.mjs'");
 auth=replaceExact(auth,"function config(env,request){","function config(env,request){\n if(env?.APP_NATIVE_PARTICIPANT_TALL_LIFF_ID!==undefined||env?.APP_NATIVE_LIFF_ID!==undefined&&env.APP_NATIVE_LIFF_ID!=="+JSON.stringify(target.fullLiffId)+"||env?.APP_NATIVE_LIFF_ENABLED==='true'&&env.APP_NATIVE_LIFF_ID!=="+JSON.stringify(target.fullLiffId)+")deny(503,'unavailable');");
 if([worker,live,registration,marker].some(s=>s.includes(spec.stageWorker)||s.includes(spec.stageMarker)||s.includes(spec.stageTable))||auth.includes("STAGE-PROVISION-OPENING-V1"))fail("STAGE_RESIDUE");
 return Object.freeze({worker,auth,live,registration,marker,...menu,target});
}


/** Only operator-confirmed LINE Developers metadata and private input; no live
 * LINE/API calls. Return only the two runtime fingerprints, never raw identity.
 * Metadata provenance and actual environment are separately checked at deploy.
 */
function prepareInitialIdentity(input,line,secret){
 const target=validateProductionTarget(input);
 if(!exact(line,['loginChannelId','messagingChannelId','loginProviderId','messagingProviderId','loginAppType','callback','ownerIdSource','protectedProviderIds']))fail('LINE_METADATA');
 if(line.loginChannelId!==target.loginChannelId||line.messagingChannelId!==target.messagingChannelId||
    typeof line.loginProviderId!=='string'||!/^\d{5,20}$/.test(line.loginProviderId)||line.loginProviderId!==line.messagingProviderId||
    !Array.isArray(line.protectedProviderIds)||line.protectedProviderIds.length<1||line.protectedProviderIds.length>100||
    line.protectedProviderIds.some(v=>typeof v!=='string'||!/^\d{5,20}$/.test(v))||
    new Set(line.protectedProviderIds).size!==line.protectedProviderIds.length||!line.protectedProviderIds.includes(confirmedLegacy.providerId)||
    (target.legacyLine?line.loginProviderId!==target.legacyLine.providerId||!line.protectedProviderIds.includes(target.legacyLine.providerId):line.protectedProviderIds.includes(line.loginProviderId))||
    line.loginAppType!=='web' ||line.callback!==target.callback||line.ownerIdSource!=='production-login-channel-basic-settings')fail('LINE_TARGET');
 if(!exact(secret,['ownerLineUserId'])||typeof secret.ownerLineUserId!=='string'||!/^U[0-9a-f]{32}$/i.test(secret.ownerLineUserId))fail('PRIVATE_IDENTITY');
 const hash=v=>require('node:crypto').createHash('sha256').update(v,'utf8').digest('hex');
 return Object.freeze({PHASE39_BOOTSTRAP_SUB_SHA256:hash(secret.ownerLineUserId)});
}

/** Separate OFFLINE initial-setup candidate; never change the closed default
 * production worker. Real identity enrollment, access perimeter, deployment
 * and exposure are separately approved and not implemented by this builder.
 */
function prepareProductionInitializationSources(input,sources,screenSource){
 const c=prepareProductionSources(input,sources),target=c.target;
 let auth=replaceExact(c.auth,"function config(env,request){","function config(env,request){\n if(!/^[a-f0-9]{64}$/.test(env?.PHASE39_BOOTSTRAP_SUB_SHA256||''))deny(503,'unavailable');");
 auth=replaceExact(auth,"return {developerEnabled:developerEnabled(env),","return {productionOwnerHash:env.PHASE39_BOOTSTRAP_SUB_SHA256,productionRevision:env.ZS_APP_PRODUCTION_REVISION,productionFrom:env.ZS_APP_PROD_INIT_FROM,productionUntil:env.ZS_APP_PROD_INIT_UNTIL,developerEnabled:developerEnabled(env),");
 const issue=" const session=random(),sessionHash=await digest(session),csrf=await csrfFor(session);";
 auth=replaceExact(auth,issue," if(!eq(await digest(claims.sub),c.productionOwnerHash))deny(403,'forbidden');\n"+issue);
 auth=replaceExact(auth," if(!SUB.test(sub))deny(401,'unauthorized');"," if(!SUB.test(sub))deny(401,'unauthorized');\n if(source!=='oidc'||!eq(await digest(sub),c.productionOwnerHash))deny(403,'forbidden');");
 // Only after the existing OIDC owner session and CSRF checks, pass the
 // server-only bootstrap credential to the existing setup helper.
 auth=replaceExact(auth,"   const args={db:sessionBoundDb(c,s,clock),env,request:req,subject:s.sub};","   if(req.headers.has('x-setup-authorization'))deny(403,'forbidden');\n   const authorized=new Request(c.origin,{headers:{'x-setup-authorization':env.PHASE39_BOOTSTRAP_KEY}});\n   const args={db:sessionBoundDb(c,s,clock),env,request:authorized,subject:s.sub};");
 auth=require('./app-native-production-init-oidc-source.cjs').prepareOwnerOidc(auth,target,replaceExact);
 let screen=replaceExact(screenSource,"export function renderSetupPage(nonce){","export function renderSetupPage(nonce,mode,budgetDay){\n if(!['active','recovery'].includes(mode)||!/^\\d{4}-\\d{2}-\\d{2}$/.test(budgetDay||''))throw Error('INITIALIZATION_MODE');");
 screen=replaceExact(screen,"<body><main><h1>全力☆スマッシュ 初期設定</h1>","<body data-recovery=\"'+(mode==='recovery'?'true':'false')+'\" data-budget-day=\"'+budgetDay+'\"><main><h1>全力☆スマッシュ 初期設定</h1>");
 screen=replaceExact(screen,"const editing=!!state","const editing=document.body.dataset.recovery!=='true'&&!!state");
 screen=replaceExact(screen,"検証専用です。実際のサークル残高は入力しないでください。","本番の初期設定専用です。承認済みの管理者本人のみ操作できます。");
 screen=replaceExact(screen,"認証画面に戻り、VivaldiでLINE本人認証を行ってください。","認証画面に戻り、LINE本人認証を行ってください。");
 screen=replaceExact(screen,"開始日・金額は自動設定しません。0円も明示入力してください。","開始日は自動設定しません。初期残高は0円のみ、明示入力してください。");
 screen=replaceExact(screen,"!/^(0|[1-9][0-9]*)$/.test(a)||!Number.isSafeInteger(n)","a!=='0'||n!==0");
 screen=replaceExact(screen,"開始日と0以上の整数円を明示入力してください。","開始日と0円を明示入力してください。");
 screen=replaceExact(screen,"Number.isSafeInteger(v.amountYen)&&v.amountYen>=0","v.amountYen===0");
 screen=replaceExact(screen,'<input id="amountYen" inputmode="numeric" autocomplete="off">','<input id="amountYen" inputmode="numeric" pattern="0" autocomplete="off">');
 // Preserve the setup workflow, without a user-entered key.
 screen=replaceExact(screen,",key=by('key')","");
 screen=replaceExact(screen,"fields.disabled=!editing;key.disabled=busy||!!intent||review||!!acknowledged||ticket?.operation==='setup.opening';","fields.disabled=!editing;");
 screen=replaceExact(screen,"async function api(path,body,secret=''){",require("./app-native-production-init-budget.cjs").browserReadJournalSource()+"\n async function api(path,body){\n  await reserveProductionRead(path);");
 screen=replaceExact(screen,"  if(secret)headers['x-setup-authorization']=secret;\n","");
 screen=replaceExact(screen,",key.value","",3);
 screen=replaceExact(screen,"}catch(e){message('error','状態を確認できません。保存せず、認証画面または状態確認へ戻ってください。');}","}catch(e){message('error',e?.message==='production_budget'?'初期設定の安全な確認回数の上限または記録機能に達しました。再試行せず担当者に連絡してください。':'状態を確認できません。保存せず、認証画面または状態確認へ戻ってください。');}");
 screen=replaceExact(screen,"}catch{message('error','照合できません。再登録せず、同じ操作を照合するか管理者に確認してください。');}","}catch(e){message('error',e?.message==='production_budget'?'確認予算を超えたか記録を保持できません。再登録せず担当者に連絡してください。':'照合できません。再登録せず、同じ操作を照合するか管理者に確認してください。');}");
 screen=replaceExact(screen,"初期設定の許可を確認できません。登録済みの初期設定許可コードを貼り付けて「状態確認」を押してください。","初期設定の許可を確認できません。LINE本人認証と設定状態を確認してください。");
 screen=replaceExact(screen,"state=v;key.hidden=v.state!=='uninitialized';by('keyLabel').hidden=key.hidden;\n   if(key.hidden)key.value='';","state=v;");
 screen=replaceExact(screen,"ticket=null;intent=null;key.value='';","ticket=null;intent=null;");
 screen=replaceExact(screen,'<label id="keyLabel">初期設定許可コード（一時セットアップ鍵）<input id="key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="256"></label>',"");
 if(/keyLabel|key\.value|x-setup-authorization|初期設定許可コード/.test(screen))fail("SETUP_UI_SECRET_RESIDUE");
 // A separate candidate module with a positive path/method list, no asset,
 // webhook, schedule or business handler. Do not deploy this offline artifact.
 const constants=JSON.stringify({origin:target.origin,revision:target.revision,loginChannelId:target.loginChannelId,marker:target.marker,markerTable:target.markerTable});
 const worker="import {handleAppNativeWorker} from './production-initialization-auth.generated.mjs';\nimport {renderSetupPage} from './production-initialization-screen.generated.mjs';\nconst TARGET=Object.freeze("+constants+");\n"+[
 "const P='/d1-app/v1/';",
 "const safe={'cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff','x-frame-options':'DENY'};",
 "const reply=(status,error)=>new Response(JSON.stringify({ok:false,error}),{status,headers:{...safe,'content-type':'application/json; charset=utf-8'}});",
 "const allowed=new Map([['/d1-app/','GET'],['/d1-app/setup/','GET'],[P+'auth/start','GET'],[P+'auth/callback','GET'],[P+'auth/session','GET'],[P+'auth/logout','POST'],[P+'setup/status','GET'],[P+'setup/admin','POST'],[P+'setup/opening','POST'],[P+'setup/lookup','POST']]);",
 "const keys=['APP_NATIVE_BFF_ENABLED','APP_NATIVE_BUSINESS_ENABLED','APP_NATIVE_SETUP_ENABLED','APP_NATIVE_BFF_DB','APP_NATIVE_BFF_ORIGIN','LINE_LOGIN_CHANNEL_ID','APP_NATIVE_LINE_CHANNEL_SECRET','APP_NATIVE_AUTH_KEY_HEX','APP_NATIVE_AUDIT_HMAC_KEY','PHASE39_BOOTSTRAP_KEY','PHASE39_BOOTSTRAP_SUB_SHA256','ZS_APP_PRODUCTION_REVISION','ZS_APP_PRODUCTION_SETUP_MODE','ZS_APP_PROD_INIT_FROM','ZS_APP_PROD_INIT_UNTIL'];",
 "const html=(body,nonce)=>new Response(body,{headers:{...safe,'content-type':'text/html; charset=utf-8','content-security-policy':\"default-src 'none'; script-src 'nonce-\"+nonce+\"'; style-src 'nonce-\"+nonce+\"'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'\"}});",
 "export async function handleProductionInitialization(req,env,options={}){",
 " try{",
 "  const u=new URL(req.url),mode=env?.ZS_APP_PRODUCTION_SETUP_MODE;",
 "  if(env?.ZS_APP_PRODUCTION_INITIALIZATION_ENABLED!=='true'||!['active','recovery'].includes(mode)||u.origin!==TARGET.origin||u.username||u.password||u.hash||env.APP_NATIVE_BFF_ORIGIN!==TARGET.origin||env.ZS_APP_PRODUCTION_REVISION!==TARGET.revision||env.LINE_LOGIN_CHANNEL_ID!==TARGET.loginChannelId||env.APP_NATIVE_BFF_ENABLED!=='true'||env.APP_NATIVE_BUSINESS_ENABLED!=='false'||env.APP_NATIVE_SETUP_ENABLED!=='true'||env.APP_NATIVE_DB!==undefined||env.ZS_APP_NATIVE_SYNTHETIC_ONLY!==undefined)return reply(503,'production_not_approved');",
 "  if(Object.keys(env).some(k=>k.startsWith('ZS_APP_STAGE_')||k.startsWith('APP_NATIVE_')&&!keys.includes(k)))return reply(503,'unavailable');",
 "  if(!/^[a-f0-9]{64}$/.test(env.PHASE39_BOOTSTRAP_SUB_SHA256||'')||typeof env.PHASE39_BOOTSTRAP_KEY!=='string'||env.PHASE39_BOOTSTRAP_KEY.length<32||env.PHASE39_BOOTSTRAP_KEY.length>256||typeof env.APP_NATIVE_LINE_CHANNEL_SECRET!=='string'||env.APP_NATIVE_LINE_CHANNEL_SECRET.length<16||!/^[a-f0-9]{64}$/i.test(env.APP_NATIVE_AUTH_KEY_HEX||'')||typeof env.APP_NATIVE_AUDIT_HMAC_KEY!=='string'||env.APP_NATIVE_AUDIT_HMAC_KEY.length<32)return reply(503,'unavailable');",
 "  if(allowed.get(u.pathname)!==req.method||u.search&&u.pathname!==P+'auth/callback'&&!(u.pathname===P+'auth/start'&&u.search==='?mode=browser'))return reply(404,'not_found');",
 "  if(mode==='recovery'&&(u.pathname===P+'setup/admin'||u.pathname===P+'setup/opening'))return reply(404,'not_found');",
 "  // No extra user authentication: short approved window and mandatory rate limit before D1/LINE.",
 "  const now=Math.floor((options.clock?options.clock():new Date()).getTime()/1000);",
 "  const from=env.ZS_APP_PROD_INIT_FROM,until=env.ZS_APP_PROD_INIT_UNTIL;",
 "  if(!/^\\d{10}$/.test(from||'')||!/^\\d{10}$/.test(until||'')||!Number.isSafeInteger(now)||Number(until)<=Number(from)||Number(until)-Number(from)>1800||now<Number(from)||now>=Number(until))return reply(503,'production_not_approved');",
 "  if(typeof env.ZS_APP_PROD_INIT_RATE?.limit!=='function')return reply(503,'unavailable');",
 "  if(req.headers.has('x-setup-authorization'))return reply(403,'forbidden');",
 "  // Rate Limiting binding is a local/per-location throttle, not a global quota guarantee.",
 "  let rate;try{rate=await env.ZS_APP_PROD_INIT_RATE.limit({key:'production-initialization'})}catch{return reply(503,'unavailable')}",
 "  if(rate?.success===false)return reply(429,'rate_limited');if(rate?.success!==true)return reply(503,'unavailable');",
 "  const db=env.APP_NATIVE_BFF_DB;",
 "  if(!db||typeof db.prepare!=='function'||typeof db.batch!=='function')return reply(503,'unavailable');",
 "  // Anonymous HTML and OIDC start/callback do not query D1. The generated BFF checks the marker after owner verification.",
 "  const clean=Object.freeze(Object.fromEntries(keys.map(k=>[k,env[k]])));",
 "  const nonce=crypto.randomUUID();",
 "  if(u.pathname==='/d1-app/')return html('<!doctype html><html lang=\"ja\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>全力☆スマッシュ 初期設定</title><main><h1>全力☆スマッシュ 初期設定</h1><p>承認済み管理者本人専用。通常機能は利用できません。</p><p><a href=\"/d1-app/v1/auth/start?mode=browser\">LINE本人認証</a></p><p><a href=\"/d1-app/setup/\">初期設定・結果照合</a></p></main></html>',nonce);",
 "  if(u.pathname==='/d1-app/setup/')return html(renderSetupPage(nonce,mode,new Date(Number(from)*1000).toISOString().slice(0,10)),nonce);",
 "  return await handleAppNativeWorker(req,clean,{fetchImpl:options.fetchImpl,clock:options.clock});",
 " }catch{return reply(503,'unavailable');}",
 "}",
 "export default {fetch:(req,env)=>handleProductionInitialization(req,env),scheduled:()=>{throw Error('PRODUCTION_INITIALIZATION_NO_CRON');}};"
 ].join('\n')+'\n';
 return Object.freeze({worker,auth,screen,tabs:c.tabs,menus:c.menus,messaging:c.messaging,target});
}


// Offline cutover preflight. Observations must be independently acquired
// under a future authorized executor; this function never contacts LINE.
function assessLegacyCutover(input,observed){
 const target=validateProductionTarget(input),legacy=target.legacyLine;
 if(!legacy||!exact(observed,['messagingChannelId','providerId','botBasicId','oldWebhook','currentWebhook','nextWebhook','oldMenuId','newMenuId','oldSendersStopped','newSendersStopped','oldWritesStopped','newWritesStopped','officialAutoReplyStopped','rollbackSnapshotVerified','freeQuotaVerified','approval']))fail('CUTOVER_FIELDS');
 if(observed.messagingChannelId!==legacy.messagingChannelId||observed.providerId!==legacy.providerId||observed.botBasicId!==legacy.botBasicId||
   typeof observed.oldWebhook!=='string'||!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/.test(observed.oldWebhook)||
   observed.currentWebhook!==observed.oldWebhook||observed.nextWebhook!==target.origin+'/d1-app/v1/line/webhook'||
   ![observed.oldMenuId,observed.newMenuId].every(v=>typeof v==='string'&&/^richmenu-[a-f0-9]{32}$/.test(v))||observed.oldMenuId===observed.newMenuId)fail('CUTOVER_TARGET');
 if(!['oldSendersStopped','newSendersStopped','oldWritesStopped','newWritesStopped','officialAutoReplyStopped','rollbackSnapshotVerified','freeQuotaVerified'].every(k=>observed[k]===true)||observed.approval!=='20261202-cutover-exact-target')fail('CUTOVER_GATE');
 return Object.freeze({state:'offline_preflight_only',executeAllowed:false,steps:Object.freeze(['verify_latest_revision_and_exclusive_lease','switch_webhook_once','readback_webhook','switch_menu_once','readback_menu','verify_signed_event_and_old_sender_fence','separate_release_approval']),rollback:Object.freeze(['close_new_writes_and_senders','restore_old_menu_and_verify','restore_old_webhook_and_verify','reconcile_any_new_commits_before_old_writes','restore_old_auto_reply_setting_and_verify','resume_old_only_after_verification']),automaticRollback:false});
}
// Parameterized, offline plan for reserving the single developer account.
// The subject and session come only from a verified LIFF session at runtime;
// the future executor must validate target, approval, quota and batch result.
function initialDeveloperPlan({subject,ownerHash,memberId,sessionHash,browserHash,now}){
 if(typeof subject!=='string'||!/^U[0-9a-f]{32}$/i.test(subject)||typeof ownerHash!=='string'||!/^[a-f0-9]{64}$/.test(ownerHash)||
  require('node:crypto').createHash('sha256').update(subject,'utf8').digest('hex')!==ownerHash||
  typeof memberId!=='string'||!/^M-[a-f0-9-]{36}$/i.test(memberId)||
  ![sessionHash,browserHash].every(v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v))||
  !Number.isSafeInteger(now)||now<=300)fail('DEVELOPER_IDENTITY');
 const sql="INSERT INTO app_developer_accounts(member_id,phrase_hash,elevated,role_version) SELECT m.member_id,NULL,0,0 FROM members m JOIN app_setup_state z ON z.bootstrap_admin_member_id=m.member_id WHERE z.singleton_key='app' AND z.state='ready' AND z.generation=2 AND m.member_id=? AND m.line_user_id=? AND m.active=1 AND m.is_admin=1 AND (SELECT COUNT(*) FROM members WHERE active=1 AND is_admin=1)=1 AND NOT EXISTS(SELECT 1 FROM app_developer_accounts) AND NOT EXISTS(SELECT 1 FROM withdrawal_history w WHERE w.member_id=m.member_id) AND EXISTS(SELECT 1 FROM app_liff_sessions s JOIN app_liff_challenges h ON h.challenge_hash=s.challenge_hash AND h.browser_hash=s.browser_hash JOIN app_auth_browsers b ON b.browser_hash=s.browser_hash WHERE s.member_binding=m.member_id AND s.session_hash=? AND s.browser_hash=? AND s.revoked_at IS NULL AND b.revoked_at IS NULL AND s.expires_at>? AND b.expires_at>? AND h.completed_at BETWEEN ? AND ?)";
 return Object.freeze([{sql,params:[memberId,subject,sessionHash,browserHash,now,now,now-300,now]},{sql:"SELECT CASE WHEN changes()=1 THEN 1 ELSE json_extract('DEVELOPER_RESERVATION_DENIED','$.ok') END AS authorized",params:[]}]);
}

// Ordered, empty database rehearsal only. Reuse the real schema files; no
// fixture, historical business data, or optional tournament-entry schema.
const productionBaseSchemas=Object.freeze([
  "d1-staging/migrations/0002_business_skeleton.sql",
  "d1-staging/phase38/app-native-candidate.sql",
  "d1-staging/phase39/initialization-guards-candidate.sql",
  "d1-staging/app-native/schedule-confirm-guards-candidate.sql",
  "d1-staging/app-native/schedule-auto-guards-candidate.sql",
  "d1-staging/app-native/auth-schema-candidate.sql"
]);
const productionAdditionalSchemas=Object.freeze([
  "d1-staging/app-native/liff-auth-schema-candidate.sql",
  "d1-staging/app-native/schedule-delete-guards-candidate.sql",
  "d1-staging/app-native/member-guards-candidate.sql",
  "d1-staging/app-native/receipt-guards-candidate.sql",
  "d1-staging/app-native/long-session-candidate.sql",
  "d1-staging/app-native/developer-candidate.sql",
  "d1-staging/app-native/developer-pin-candidate.sql",
  "d1-staging/app-native/developer-master-candidate.sql",
  "d1-staging/app-native/notification-candidate.sql",
  "d1-staging/app-native/my-smash-candidate.sql",
  "d1-staging/app-native/my-smash-publication-candidate.sql",
  "d1-staging/app-native/my-smash-store-candidate.sql",
  "d1-staging/app-native/my-smash-image-candidate.sql",
  "d1-staging/app-native/my-smash-marks-candidate.sql",
  "d1-staging/app-native/my-smash-managed-card-candidate.sql",
  "d1-staging/app-native/my-smash-sample-candidate.sql",
  "d1-staging/app-native/receipt-trash-guards-candidate.sql"
]);
function prepareProductionMarker(sql){return replaceExact(replaceExact(sql,spec.stageTable,spec.markerTable,2),spec.stageMarker,spec.marker,2)}
function productionSchemaParts(marker,readSource){
 if(marker!==prepareProductionMarker(readSource("d1-staging/app-native/business-stage-marker.sql")))fail("MARKER_SOURCE");
 const read=p=>{const sql=readSource(p);if(typeof sql!=="string"||!sql.trim()||sql.includes(spec.stageMarker))fail("SCHEMA_SOURCE");return sql;};
 return Object.freeze([...productionBaseSchemas.map(read),marker,...productionAdditionalSchemas.map(read)]);
}
function prepareProductionSchema(input,sources,readSource){const c=prepareProductionSources(input,sources);return productionSchemaParts(c.marker,readSource)}
module.exports={spec,validateProductionTarget,prepareProductionSources,prepareInitialIdentity,prepareProductionInitializationSources,assessLegacyCutover,initialDeveloperPlan,prepareProductionSchema,prepareProductionMarker,productionSchemaParts,productionBaseSchemas,productionAdditionalSchemas};
