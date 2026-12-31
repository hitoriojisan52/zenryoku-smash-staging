import {readGroupConfig,changeGroupConfig} from './notification-group-binding.mjs';
import {readSystemStatus} from './developer-system-status.mjs';
import {readAuditMembers,readAuditHistory} from './developer-audit.mjs';
import {lastAccessEnabled,queueLastAccess} from './member-last-access.mjs';
import {PRODUCTION_NORMAL_RUNTIME,runtimeIdentityMatches} from './runtime-identity.mjs';
import {notificationEnabled,notificationSendEnabled,applicationNotificationSendEnabled,changeNotificationSetting,readNotificationHistory,readNotificationFollowPlan,notificationFollowSendEnabled,notificationGroupTarget,sendMemberApplicationNotification,sendCommittedBusinessNotice} from './notifications.mjs';
import {effectiveDutySql} from './effective-role.mjs';
import {readMatchPractices,readMatch,createMatch,updateMatch,deleteMatch,lookupMatch,issueMatchGuest,revokeMatchGuest,readMatchGuest,listDeletedMatchArchives,previewMatchRestore,restoreMatch,matchErrorDetails} from './match-native.mjs';
import {readLedger,changeLedger,lookupLedger,ledgerErrorDetails} from './ledger.mjs';
import {preflightReceipt,uploadReceipt,stageOptionalReceipt,attachOptionalReceipt,readReceipt,lookupReceipt,listReceiptReview,inspectReceiptReview,closeLegacyReceipt,listReceiptManagement,previewSupersededReceipt,trashSupersededReceipt,reconcileReceiptTrash} from './receipt.mjs';
import {createReceiptGasStore} from './receipt-gas-store.mjs';
import {inspectFinanceRecovery,closeFinanceRecovery} from './finance-recovery.mjs';
import {changeTournament,lookupTournament,readTournaments,tournamentErrorDetails} from './tournament-native.mjs';
import {entryRoutes,entryEnabled,entryRole,prepareEntryRole,entryRoleBoundDb,entryRecheck,entryErrorDetails,entryAssociationErrorDetail} from './tournament-entry-routes.mjs';
import {observeEntryLiff,sendFreeEntryNotice} from './tournament-entry-line.mjs';
import {friendshipObservationEnabled,friendshipLinkState} from './line-friendship.mjs';
const memberFriendshipEnabled=(env,c)=>friendshipObservationEnabled(env)&&c.membersEnabled===true&&c.participationEnabled===true;
async function queueMemberFriendship(env,c,subject,accessToken,fetchImpl,clock,waitUntil){
 if(!memberFriendshipEnabled(env,c))return;
 const task=observeEntryLiff(env,subject,accessToken,{fetchImpl,clock,refresh:true}).catch(()=>false);
 try{if(typeof waitUntil==='function')waitUntil(task);else await task;}catch{/* never fail application authentication */}
}
import {entryLaunchTarget,entryPageSelection,entryRegistrationSelection,entryPageHtml,entryRegistrationHtml,entryManagementHtml} from './tournament-entry-navigation.mjs';
import {mySmashRead,assertMySmashAccess,mySmashMemberPublicEnabled} from './my-smash-read.mjs';
import {readMySmashTitles} from './my-smash-titles.mjs';
import {readMySmashWallet,mySmashViewerKey} from './my-smash-wallet.mjs';
import {readManagedCard,saveManagedCard,readManagedCardImage,lookupManagedCardOperation} from './my-smash-managed-card.mjs';
import {readSampleImage} from './my-smash-samples.mjs';
import {readMySmashImage} from './my-smash-image-read.mjs';
import {changeMySmashMark} from './my-smash-marks.mjs';
import {saveMySmashProfile,drawMySmash,exchangeMySmash,lookupMySmashOperation,cancelMySmashOperation} from './my-smash-store.mjs';
import {settleMySmashRewards} from './my-smash-rewards.mjs';
import {readMySmashAdmin,readMySmashAdminInventory,changeMySmashAdmin,lookupMySmashAdmin} from './my-smash-admin.mjs';
import {readCollection,setPayment,setCategory,setAdjustment,setExpense,readCash,saveCash,lookupCollection,collectionErrorDetails} from './collection.mjs';
/**
 * App-native same-origin LINE login and schedule BFF. Candidate, NOT deployed.
 * Separate APP_NATIVE_BFF_DB and origin; never mount in the 47 GAS_ONLY Worker
 * or the completed synthetic integration Worker. No bootstrap self-promotion.
 */
import {readAppNativeScheduleList,readAppNativeAttendanceCalendar} from './schedule-read.mjs';
import {readAppNativeScheduleInquiry} from './schedule-inquiry.mjs';
import {readAppNativeMemberManagement} from './member-read.mjs';
import {developerEnabled,developerAuthorized,developerFence,developerCapabilities,developerEnrollmentPending,enrollDeveloper,developerPinEnabled,rotateDeveloperPin,developerMasterEnabled,readDeveloperPassphrase,changeDeveloperPassphrase,developerScreenRole,roleScreenLiffId} from './developer-authority.mjs';
import {renderDeveloperRoleScreen,renderDeveloperRoleClose} from './developer-role-screen.mjs';
import {readMemberStatus,applyMember,memberChange,lookupMemberChange,manualRegisterMember,lookupManualRegistration} from './member-write.mjs';
import {readProxyAttendanceCandidates,addProxyAttendance,lookupProxyAttendance,readAttendanceMine,submitAttendance,lookupAttendance,readParticipantList,readParticipantView,changeParticipant,lookupParticipantChange,readVisitorPractices,readVisitorMine,readVisitorAdmin,requestVisitor,adminAddVisitor,decideVisitor,modifyVisitor,lookupVisitorChange} from './participation.mjs';
import {addAppNativeSchedule,lookupAppNativeScheduleAdd} from './schedule-add.mjs';
import {confirmAppNativeSchedule,lookupAppNativeScheduleConfirm} from './schedule-confirm.mjs';
import {editAppNativeSchedule,lookupAppNativeScheduleEdit} from './schedule-edit.mjs';
import {readScheduleParking,changeScheduleParking,lookupScheduleParking} from './schedule-parking.mjs';
import {setScheduleParticipationLock,lookupScheduleParticipationLock} from './schedule-participation-lock.mjs';
import {previewAppNativeScheduleDelete,deleteAppNativeSchedule,lookupAppNativeScheduleDelete,readAppNativeDeletedPracticeList} from './schedule-delete.mjs';
import {queueRichMenu,queueEntryMenuSync,sendVisitorNotification,messagingReady,readMessageQuota,issueMessagingToken} from './line-messaging.mjs';
import {menuReady,participantTallId} from './rich-menu.mjs';
import {directMenuScreens} from './rich-menu-tabs.mjs';
const MENU_ROOT='/d1-app/miniapp-menu';

import {setupEnabled,readSetupStatus,writeSetup,lookupSetup} from './setup-session.mjs';
import {renderSetupPage} from './setup-screen.mjs';
import {renderSchedulePage} from './schedule-screen.mjs';
import {verifyLiffIdentity} from './liff-identity.mjs';
import {planLongIssue,commitLongIssue,longSessionFence,touchLongSession,readTouchedLongSession,entrySessionFingerprint,prepareEntrySessionTouch,verifyEntrySessionPost,MAX,IDLE} from './long-session.mjs';

const P='/d1-app/v1/', CB=P+'auth/callback';
const B='__Host-zs_app_browser', S='__Host-zs_app_session';
const TOKEN=/^[A-Za-z0-9_-]{43}$/, SUB=/^U[a-f0-9]{32}$/i;
const TE=new TextEncoder(), TD=new TextDecoder();
const safe={'cache-control':'no-store','referrer-policy':'no-referrer',
 'x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin',
 'content-security-policy':"default-src 'none'; frame-ancestors 'none'"};
const deny=(status,code)=>{throw Object.assign(Error(code),{status,code});};
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{...safe,'content-type':'application/json; charset=utf-8'}});
const redirect=(url,cookies=[])=>{
 const h=new Headers({...safe,location:url});
 for(const c of cookies)h.append('set-cookie',c);
 return new Response(null,{status:303,headers:h});
};
const cookie=(name,value,age)=>name+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;
const clear=name=>cookie(name,'',0);
const b64=b=>btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
const bytes=async s=>new Uint8Array(await crypto.subtle.digest('SHA-256',TE.encode(s)));
const digestHexLookup=Array.from({length:256},(_,i)=>i.toString(16).padStart(2,'0'));
const digest=async s=>Array.from(await bytes(s),x=>digestHexLookup[x]).join('');
const csrfFor=async session=>b64(await bytes('zs-app-csrf-v1:'+session));
const eq=(a,b)=>{
 if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;
 let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0;
};
const time=clock=>{const d=clock();if(!(d instanceof Date)||!Number.isFinite(d.getTime()))deny(503,'unavailable');return Math.floor(d.getTime()/1000);};
function getCookie(req,name){
 const raw=req.headers.get('cookie')||'';
 if(raw.length>4096)deny(400,'invalid_input');
 const found=raw.split(';').map(s=>s.trim()).filter(s=>s.startsWith(name+'='));
 const value=found.length===1?found[0].slice(name.length+1):'';
 if(!TOKEN.test(value))deny(401,'unauthorized');
 return value;
}
function config(env,request){
 if(env?.APP_NATIVE_BFF_ENABLED!=='true'||
    env.ZS_APP_NATIVE_SYNTHETIC_ONLY==='true'||
    !env.APP_NATIVE_BFF_DB||env.APP_NATIVE_BFF_DB===env.APP_NATIVE_DB||
    typeof env.APP_NATIVE_BFF_DB.prepare!=='function'||
    typeof env.APP_NATIVE_BFF_DB.batch!=='function'||
    !/^\d{5,20}$/.test(env.LINE_LOGIN_CHANNEL_ID||'')||
    typeof env.APP_NATIVE_LINE_CHANNEL_SECRET!=='string'||
    env.APP_NATIVE_LINE_CHANNEL_SECRET.length<16||
    !/^[a-f0-9]{64}$/i.test(env.APP_NATIVE_AUTH_KEY_HEX||'')||
    typeof env.APP_NATIVE_AUDIT_HMAC_KEY!=='string'||
    env.APP_NATIVE_AUDIT_HMAC_KEY.length<32)
  deny(503,'unavailable');
 let o,u;try{o=new URL(env.APP_NATIVE_BFF_ORIGIN);u=new URL(request.url);}catch{deny(503,'unavailable');}
 if(o.protocol!=='https:'||o.origin!==env.APP_NATIVE_BFF_ORIGIN||
    o.username||o.password||o.port||u.origin!==o.origin||u.hash)
  deny(403,'forbidden_origin');
 if(env.APP_NATIVE_LONG_SESSION_ENABLED==='true'&&(env.APP_NATIVE_MEMBER_ENABLED!=='true'||env.APP_NATIVE_LIFF_ENABLED!=='true'))deny(503,'unavailable');
 if(PRODUCTION_NORMAL_RUNTIME?(!developerEnabled(env)||env.APP_NATIVE_MEMBER_ENABLED!=='true'||env.APP_NATIVE_LIFF_ENABLED!=='true'||env.APP_NATIVE_DEVELOPER_PIN_ENABLED!=='true'||env.APP_NATIVE_DEVELOPER_MASTER_ENABLED!=='true'):(developerEnabled(env)&&(env.APP_NATIVE_MEMBER_ENABLED!=='true'||env.APP_NATIVE_LIFF_ENABLED!=='true'||env.ZS_APP_STAGE_MESSAGING_ENABLED!=='true')))deny(503,'unavailable');
 return {developerEnabled:developerEnabled(env),requestCrypto:{},ledgerIntegrityV1:env.APP_NATIVE_LEDGER_INTEGRITY_V1==='true',pinAuthorityEnabled:developerPinEnabled(env),longSessionEnabled:env.APP_NATIVE_LONG_SESSION_ENABLED==='true',db:env.APP_NATIVE_BFF_DB,origin:o.origin,redirectUri:o.origin+CB,clientId:env.LINE_LOGIN_CHANNEL_ID,
  clientSecret:env.APP_NATIVE_LINE_CHANNEL_SECRET,keyHex:env.APP_NATIVE_AUTH_KEY_HEX,
  auditKey:env.APP_NATIVE_AUDIT_HMAC_KEY,url:u,membersEnabled:env.APP_NATIVE_MEMBER_ENABLED==='true',participationEnabled:env.APP_NATIVE_MEMBER_ENABLED==='true'&&env.APP_NATIVE_PARTICIPATION_ENABLED==='true',collectionEnabled:env.APP_NATIVE_MEMBER_ENABLED==='true'&&env.APP_NATIVE_PARTICIPATION_ENABLED==='true'&&env.APP_NATIVE_COLLECTION_ENABLED==='true',ledgerEnabled:env.APP_NATIVE_MEMBER_ENABLED==='true'&&env.APP_NATIVE_PARTICIPATION_ENABLED==='true'&&env.APP_NATIVE_COLLECTION_ENABLED==='true'&&env.APP_NATIVE_LEDGER_ENABLED==='true',matchEnabled:env.APP_NATIVE_MEMBER_ENABLED==='true'&&env.APP_NATIVE_PARTICIPATION_ENABLED==='true'&&env.APP_NATIVE_MATCH_ENABLED==='true',
  receiptEnabled:env.APP_NATIVE_MEMBER_ENABLED==='true'&&env.APP_NATIVE_PARTICIPATION_ENABLED==='true'&&env.APP_NATIVE_COLLECTION_ENABLED==='true'&&env.APP_NATIVE_LEDGER_ENABLED==='true'&&env.APP_NATIVE_RECEIPT_ENABLED==='true',
  guestShareEnabled:env.APP_NATIVE_MEMBER_ENABLED==='true'&&env.APP_NATIVE_PARTICIPATION_ENABLED==='true'&&env.APP_NATIVE_MATCH_ENABLED==='true'&&env.APP_NATIVE_GUEST_ENABLED==='true',
  liffId:env.APP_NATIVE_LIFF_ENABLED==='true'&&typeof env.APP_NATIVE_LIFF_ID==='string'&&/^\d{5,20}-[A-Za-z0-9]{6,40}$/.test(env.APP_NATIVE_LIFF_ID)&&env.APP_NATIVE_LIFF_ID.startsWith(env.LINE_LOGIN_CHANNEL_ID+'-')?env.APP_NATIVE_LIFF_ID:null};
}
async function key(c){
 // Only config()'s per-request object is reused; no cross-request cache.
 const make=()=>crypto.subtle.importKey('raw',Uint8Array.from(c.keyHex.match(/../g),s=>parseInt(s,16)),
  'AES-GCM',false,['encrypt','decrypt']);
 const memo=c.requestCrypto;
 if(!memo)return make();
 if(!memo.aes||memo.aes.keyHex!==c.keyHex)memo.aes={keyHex:c.keyHex,value:make()};
 return memo.aes.value;
}
async function encrypt(c,plaintext,aad){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const enc=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:TE.encode(aad)},await key(c),TE.encode(plaintext));
 return {iv:b64(iv),ciphertext:b64(new Uint8Array(enc))};
}
async function decrypt(c,iv,ciphertext,aad){
 try{return TD.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(iv),additionalData:TE.encode(aad)},await key(c),unb64(ciphertext)));}
 catch{deny(401,'unauthorized');}
}
const stmt=(c,q,...v)=>c.db.prepare(q).bind(...v);
const one=async(c,q,...v)=>stmt(c,q,...v).first();
const run=async(c,q,...v)=>stmt(c,q,...v).run();
const changes=r=>r?.success===true&&r.meta?.changes===1;
async function batch(c,statements){
 const result=await c.db.batch(statements);
 if(!Array.isArray(result)||result.length!==statements.length||!result.every(changes))deny(409,'authentication_state_changed');
}
function requireApi(req,c,write=false){
 if(c.url.search||req.headers.get('x-zs-request')!=='1')deny(403,'forbidden_origin');
 const site=req.headers.get('sec-fetch-site'),origin=req.headers.get('origin');
 if((site&&site!=='same-origin')||(origin&&origin!==c.origin)||
    (write&&origin!==c.origin))deny(403,'forbidden_origin');
}
async function readBody(req,limit=4096){
 if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers.get('content-type')||''))deny(415,'json_required');
 const declared=req.headers.get('content-length');if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>limit))deny(400,'invalid_input');
 const reader=req.body?.getReader();if(!reader)deny(400,'invalid_input');
 let size=0,raw='';const decoder=new TextDecoder('utf-8',{fatal:true});
 try{while(true){const v=await reader.read();if(v.done)break;size+=v.value.byteLength;if(size>limit){await reader.cancel();deny(400,'invalid_input');}raw+=decoder.decode(v.value,{stream:true});}raw+=decoder.decode();}
 catch{deny(400,'invalid_input');}finally{reader.releaseLock();}
 let b;try{b=JSON.parse(raw);}catch{deny(400,'invalid_input');}
 if(!b||typeof b!=='object'||Array.isArray(b))deny(400,'invalid_input');return b;
}
async function provider(fetchImpl,path,params){
 let res;
 try{res=await fetchImpl('https://api.line.me/oauth2/v2.1/'+path,{
  method:'POST',redirect:'manual',cache:'no-store',
  headers:{'content-type':'application/x-www-form-urlencoded'},
  body:new URLSearchParams(params),signal:AbortSignal.timeout(8000)});
  if(res.status!==200||res.redirected)deny(401,'unauthorized');
  return await res.json();
 }catch{deny(401,'unauthorized');}
}
async function start(req,c,clock){
 if(req.method!=='GET'||(c.url.search&&c.url.search!=='?mode=browser'))deny(404,'not_found');
 const site=req.headers.get('sec-fetch-site');
 if(site&&!['none','same-origin'].includes(site))deny(403,'forbidden_origin');
 const now=time(clock),browser=random(),nonce=random(),verifier=random();
 // LINE documents state as alphanumeric; retain 43-char format and random entropy.
 let state;do{state=random();}while(!/^[A-Za-z0-9]{43}$/.test(state));
 const bh=await digest(browser),sh=await digest(state),nh=await digest(nonce);
 const enc=await encrypt(c,JSON.stringify({verifier,nonce}),'attempt:'+sh+':'+bh);
 await batch(c,[
  stmt(c,'INSERT INTO app_auth_browsers(browser_hash,expires_at) VALUES(?,?)',bh,now+1800),
  stmt(c,'INSERT INTO app_auth_attempts(state_hash,browser_hash,nonce_hash,verifier_ciphertext,verifier_iv,expires_at) VALUES(?,?,?,?,?,?)',
   sh,bh,nh,enc.ciphertext,enc.iv,now+300)]);
 const url=new URL('https://access.line.me/oauth2/v2.1/authorize');
 for(const [k,v] of Object.entries({response_type:'code',client_id:c.clientId,redirect_uri:c.redirectUri,
  state,nonce,scope:'openid',response_mode:'query',code_challenge:b64(await bytes(verifier)),code_challenge_method:'S256'}))
  url.searchParams.set(k,v);
 if(c.url.search==='?mode=browser')url.searchParams.set('disable_auto_login','true');
 return redirect(url.toString(),[cookie(B,browser,1800),clear(S)]);
}
async function callback(req,c,clock,fetchImpl){
 if(req.method!=='GET'||c.url.search.length>16384)deny(400,'callback_format');
 const p=c.url.searchParams;
 // OAuth response extensions are ignored, never used as authority. Reject
 // duplicate security fields and ambiguous success/error combinations.
 for(const k of ['state','code','error','error_description','friendship_status_changed'])
  if(p.getAll(k).length>1)deny(400,'callback_format');
 const state=p.get('state'),code=p.get('code'),error=p.get('error');
 if(!state||!TOKEN.test(state))deny(400,'callback_state');
 if(p.has('error')?(p.has('code')||!error||error.length>128):
    (!code||!/^[\x20-\x7e]{1,4096}$/.test(code)))deny(400,'callback_format');
 // An authorization code is opaque (RFC6749 A.11), passed unchanged only
 // to the fixed provider token endpoint after the original state is claimed.
 const bh=await digest(getCookie(req,B)),sh=await digest(state),now=time(clock),claim=random();
 // Claim before the provider call. A failed or unknown exchange never releases the state.
 await batch(c,[
  stmt(c,"UPDATE app_auth_attempts SET phase='claimed',claim_id=?,claim_at=? WHERE state_hash=? AND browser_hash=? AND expires_at>? AND phase='pending' AND EXISTS(SELECT 1 FROM app_auth_browsers WHERE browser_hash=? AND expires_at>? AND revoked_at IS NULL)",claim,now,sh,bh,now,bh,now),
  stmt(c,"INSERT INTO app_auth_audit(event_id,state_hash,event,created_at) SELECT ?,state_hash,'claimed',? FROM app_auth_attempts WHERE state_hash=? AND claim_id=? AND phase='claimed'",'claim-'+claim,now,sh,claim)]);
 const attempt=await one(c,"SELECT verifier_ciphertext,verifier_iv,nonce_hash,expires_at FROM app_auth_attempts WHERE state_hash=? AND browser_hash=? AND claim_id=? AND phase='claimed'",sh,bh,claim);
 if(!attempt)deny(401,'unauthorized');
 if(error){
  // State/browser/expiry verified and claimed exactly once, no token call.
  const e=error.toUpperCase();
  deny(401,e==='ACCESS_DENIED'?'line_access_denied':
   e==='LOGIN_REQUIRED'||e==='INTERACTION_REQUIRED'?'line_login_required':'line_authorization_failed');
 }
 const saved=JSON.parse(await decrypt(c,attempt.verifier_iv,attempt.verifier_ciphertext,'attempt:'+sh+':'+bh));
 if(!TOKEN.test(saved.verifier)||!TOKEN.test(saved.nonce)||!eq(await digest(saved.nonce),attempt.nonce_hash))deny(401,'unauthorized');
 let tokens;try{tokens=await provider(fetchImpl,'token',{grant_type:'authorization_code',code,redirect_uri:c.redirectUri,
  client_id:c.clientId,client_secret:c.clientSecret,code_verifier:saved.verifier});}catch{deny(401,'line_token_failed');}
 if(typeof tokens.id_token!=='string'||tokens.id_token.length<20||tokens.id_token.length>12000)deny(401,'unauthorized');
 let claims;try{claims=await provider(fetchImpl,'verify',{id_token:tokens.id_token,client_id:c.clientId,nonce:saved.nonce});}catch{deny(401,'line_identity_failed');}
 const at=time(clock);
 if(claims.iss!=='https://access.line.me'||claims.aud!==c.clientId||!SUB.test(claims.sub||'')||
    !Number.isSafeInteger(claims.iat)||!Number.isSafeInteger(claims.exp)||
    claims.iat>at+60||claims.exp<=at||claims.exp<=claims.iat||
    !TOKEN.test(claims.nonce||'')||!eq(await digest(claims.nonce),attempt.nonce_hash))
  deny(401,'unauthorized');
 const browser=await one(c,'SELECT expires_at FROM app_auth_browsers WHERE browser_hash=? AND expires_at>? AND revoked_at IS NULL',bh,at);
 if(!browser)deny(401,'unauthorized');
 const session=random(),sessionHash=await digest(session),csrf=await csrfFor(session);
 const subject=await encrypt(c,claims.sub,'session:'+sessionHash+':'+bh);
 const plan=c.longSessionEnabled?await planLongIssue(c,{bh,sh:sessionHash,sub:claims.sub,source:'oidc',at}):null;
 // Keep the legacy row short-lived even in long mode: an old/rolled-back
 // Worker cannot accidentally accept a long cookie under its short policy.
 const expiry=Math.min(at+900,claims.exp,browser.expires_at),complete=random();
 if(expiry<=at)deny(401,'unauthorized');
 const core=[
  stmt(c,"UPDATE app_auth_attempts SET phase='completed',completion_id=?,completed_at=? WHERE state_hash=? AND claim_id=? AND phase='claimed' AND expires_at>? AND EXISTS(SELECT 1 FROM app_auth_browsers WHERE browser_hash=? AND expires_at>? AND revoked_at IS NULL)",complete,at,sh,claim,at,bh,at),
  c.membersEnabled?stmt(c,"INSERT INTO app_auth_sessions(session_hash,state_hash,browser_hash,subject_ciphertext,csrf_hash,expires_at,member_binding) SELECT ?,state_hash,browser_hash,?,?,?,COALESCE((SELECT member_id FROM members WHERE line_user_id=?),'') FROM app_auth_attempts WHERE state_hash=? AND completion_id=? AND phase='completed'",sessionHash,subject.iv+'.'+subject.ciphertext,await digest(csrf),expiry,claims.sub,sh,complete):stmt(c,"INSERT INTO app_auth_sessions(session_hash,state_hash,browser_hash,subject_ciphertext,csrf_hash,expires_at) SELECT ?,state_hash,browser_hash,?,?,? FROM app_auth_attempts WHERE state_hash=? AND completion_id=? AND phase='completed'",sessionHash,subject.iv+'.'+subject.ciphertext,await digest(csrf),expiry,sh,complete),
  stmt(c,"INSERT INTO app_auth_audit(event_id,state_hash,event,created_at) SELECT ?,state_hash,'completed',? FROM app_auth_attempts WHERE state_hash=? AND completion_id=? AND phase='completed'",'complete-'+complete,at,sh,complete)];
 if(plan){const claimed=stmt(c,"SELECT CASE WHEN EXISTS(SELECT 1 FROM app_auth_attempts a JOIN app_auth_browsers b ON b.browser_hash=a.browser_hash WHERE a.state_hash=? AND a.claim_id=? AND a.phase='claimed' AND a.expires_at>? AND b.browser_hash=? AND b.expires_at>? AND b.revoked_at IS NULL) THEN 1 ELSE json_extract('OIDC_CLAIM_CHANGED','$.ok') END AS authorized",sh,claim,at,bh,at);await commitLongIssue(c,plan,[claimed,...core]);}
 else await batch(c,core);
 return redirect(c.origin+'/d1-app/',[...(plan?[cookie(B,getCookie(req,B),plan.browserExpiry-at)]:[]),cookie(S,session,(plan?plan.expiry:expiry)-at)]);
}
// LIFF uses a separate proof/session family. No OIDC attempt/audit is fabricated.
async function startLiff(req,c,clock,mini=false,isolatedBody){
 requireApi(req,c,true);
 const body=isolatedBody??await readBody(req);if(Object.keys(body).length)deny(400,'invalid_input');
 const now=time(clock),challenge=random(),ch=await digest(mini?'miniapp:'+challenge:challenge);
 let browser,bh,row;
 if(req.headers.has('cookie'))({browser,bh,row}=await existingLiffBrowser(req,c,now));
 if(!row){browser=random();bh=await digest(browser);row={expires_at:now+3600};
  await batch(c,[stmt(c,'INSERT INTO app_auth_browsers(browser_hash,expires_at) VALUES(?,?)',bh,row.expires_at),
   stmt(c,'INSERT INTO app_liff_challenges(challenge_hash,browser_hash,expires_at) VALUES(?,?,?)',ch,bh,now+300)]);
 }else{
  if(!changes(await run(c,'INSERT INTO app_liff_challenges(challenge_hash,browser_hash,expires_at) SELECT ?,browser_hash,? FROM app_auth_browsers WHERE browser_hash=? AND expires_at>? AND revoked_at IS NULL',ch,Math.min(now+300,row.expires_at),bh,now)))deny(401,'unauthorized');
 }
 const h=new Headers({...safe,'content-type':'application/json; charset=utf-8'});
 h.append('set-cookie',cookie(B,browser,row.expires_at-now));h.append('set-cookie',clear(S));
 return new Response(JSON.stringify({ok:true,data:{challenge}}),{status:200,headers:h});
}
async function existingLiffBrowser(req,c,now){
 let browser,bh,row;
 try{if(req.headers.has('cookie')){browser=getCookie(req,B);bh=await digest(browser);}}
 catch(e){if(e?.status!==401)throw e;}
 if(bh)row=await one(c,'SELECT expires_at FROM app_auth_browsers WHERE browser_hash=? AND expires_at>? AND revoked_at IS NULL',bh,now);
 return {browser,bh,row};
}
async function exchangeLiff(req,c,clock,fetchImpl,env,waitUntil,miniChannel=null,markProofCheck,isolatedBody){
 const mini=miniChannel!==null;
 if(mini)c={...c,clientId:miniChannel};
 requireApi(req,c,true);
 const b=isolatedBody??await readBody(req,20000);
 if(Object.keys(b).length!==3||!TOKEN.test(b.challenge||'')||typeof b.idToken!=='string'||typeof b.accessToken!=='string')deny(400,'invalid_input');
 const bh=await digest(getCookie(req,B)),ch=await digest(mini?'miniapp:'+b.challenge:b.challenge),now=time(clock);
 const claim=await run(c,"UPDATE app_liff_challenges SET claimed_at=? WHERE challenge_hash=? AND browser_hash=? AND claimed_at IS NULL AND expires_at>? AND EXISTS(SELECT 1 FROM app_auth_browsers WHERE browser_hash=? AND expires_at>? AND revoked_at IS NULL)",now,ch,bh,now,bh,now);
 if(!changes(claim))deny(401,'unauthorized');
 markProofCheck?.(true);
 const proof=await verifyLiffIdentity({idToken:b.idToken,accessToken:b.accessToken,channelId:c.clientId,fetchImpl,clock});
 markProofCheck?.(false);
 const at=time(clock);
 // One indexed read observes browser expiry and the previous window together.
 // The original window/claim CAS guards still execute in the issuance batch.
 const browser=await one(c,c.longSessionEnabled?
  'SELECT b.expires_at,w.browser_hash AS window_browser,w.session_hash,w.source,w.subject_fingerprint,w.started_at,w.last_used_at FROM app_auth_browsers b LEFT JOIN app_session_windows w ON w.browser_hash=b.browser_hash WHERE b.browser_hash=? AND b.expires_at>? AND b.revoked_at IS NULL':
  'SELECT expires_at FROM app_auth_browsers WHERE browser_hash=? AND expires_at>? AND revoked_at IS NULL',bh,at);
 if(!browser)deny(401,'unauthorized');
 const accessKey=await crypto.subtle.importKey('raw',TE.encode(c.auditKey),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const accessHash=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',accessKey,TE.encode('zs-liff-access-v1:'+b.accessToken))),x=>digestHexLookup[x]).join('');
 const sessionRaw=random(),sh=await digest(sessionRaw),csrf=await csrfFor(sessionRaw);
 if(c.longSessionEnabled&&browser.window_browser!==null&&browser.window_browser!==bh)deny(503,'unavailable');
 const previousWindow=browser.window_browser===null?null:{session_hash:browser.session_hash,source:browser.source,subject_fingerprint:browser.subject_fingerprint,started_at:browser.started_at,last_used_at:browser.last_used_at};
 const enc=await encrypt(c,proof.subject,'session:'+sh+':'+bh);
 const plan=c.longSessionEnabled?await planLongIssue(c,{bh,sh,sub:proof.subject,source:'liff',at,previousWindow,accessKey}):null;
 const csrfHash=await digest(csrf);
 const expiry=Math.min(at+900,proof.expiry,browser.expires_at);
 if(expiry<=at)deny(401,'unauthorized');
 // Claim/browser/expiry and token-to-browser ownership are checked inside the
 // atomic transaction. A token already used by another browser is never rebound.
 const guard="SELECT CASE WHEN EXISTS(SELECT 1 FROM app_liff_challenges c JOIN app_auth_browsers b ON b.browser_hash=c.browser_hash WHERE c.challenge_hash=? AND c.browser_hash=? AND c.claimed_at IS NOT NULL AND c.completed_at IS NULL AND c.expires_at>? AND b.expires_at>? AND b.revoked_at IS NULL) AND NOT EXISTS(SELECT 1 FROM app_liff_sessions WHERE access_hash=? AND (browser_hash<>? OR revoked_at IS NOT NULL)) THEN 1 ELSE json_extract('LIFF_EXCHANGE_DENIED','$.ok') END AS authorized";
 const core=[
  stmt(c,guard,ch,bh,at,at,accessHash,bh),
  c.membersEnabled?stmt(c,"INSERT INTO app_liff_sessions(session_hash,challenge_hash,browser_hash,access_hash,subject_ciphertext,csrf_hash,expires_at,member_binding) VALUES(?,?,?,?,?,?,?,COALESCE((SELECT member_id FROM members WHERE line_user_id=?),'')) ON CONFLICT(access_hash) DO UPDATE SET session_hash=excluded.session_hash,challenge_hash=excluded.challenge_hash,subject_ciphertext=excluded.subject_ciphertext,csrf_hash=excluded.csrf_hash,expires_at=excluded.expires_at,member_binding=excluded.member_binding WHERE browser_hash=excluded.browser_hash AND revoked_at IS NULL",sh,ch,bh,accessHash,enc.iv+'.'+enc.ciphertext,csrfHash,expiry,proof.subject):stmt(c,'INSERT INTO app_liff_sessions(session_hash,challenge_hash,browser_hash,access_hash,subject_ciphertext,csrf_hash,expires_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(access_hash) DO UPDATE SET session_hash=excluded.session_hash,challenge_hash=excluded.challenge_hash,subject_ciphertext=excluded.subject_ciphertext,csrf_hash=excluded.csrf_hash,expires_at=excluded.expires_at WHERE browser_hash=excluded.browser_hash AND revoked_at IS NULL',sh,ch,bh,accessHash,enc.iv+'.'+enc.ciphertext,csrfHash,expiry),
  stmt(c,'UPDATE app_liff_challenges SET completed_at=? WHERE challenge_hash=? AND browser_hash=? AND completed_at IS NULL',at,ch,bh)];
 if(plan)await commitLongIssue(c,plan,core);
 else{let out;try{out=await c.db.batch(core);}catch{deny(401,'unauthorized');}
 if(!Array.isArray(out)||out.length!==3||out[0]?.success!==true||out[0]?.results?.[0]?.authorized!==1||!out.slice(1).every(changes))deny(401,'unauthorized');}
 const h=new Headers({...safe,'content-type':'application/json; charset=utf-8'});
 if(plan)h.append('set-cookie',cookie(B,getCookie(req,B),plan.browserExpiry-at));
 h.append('set-cookie',cookie(S,sessionRaw,(plan?plan.expiry:expiry)-at));
 // The access token and subject have already been verified and session committed.
 // Never accept a client-supplied friend flag; notification observation cannot fail login.
 if(!mini){
 await queueMemberFriendship(env,c,proof.subject,b.accessToken,fetchImpl,clock,waitUntil);
 }
 return new Response(JSON.stringify({ok:true}),{status:200,headers:h});
}
// Hash only immutable request cookies. Entry dispatch keeps this object
// local to that single request, never trusts an external or shared cache.
async function entryRequestProof(req){
 const raw=getCookie(req,S),bh=await digest(getCookie(req,B)),sh=await digest(raw),csrf=await csrfFor(raw);
 return {bh,sh,csrf,csrfHash:await digest(csrf)};
}
async function session(req,c,clock,requireCsrf,allowApprovedStatus=false,requestProof,deferEntryTouch=false){
 // The database and current time are checked on EVERY call (including
 // post-operation checks). Reuse only results of identical pure crypto inputs.
 const raw=getCookie(req,S),browser=getCookie(req,B),memo=c.requestCrypto;
 let proof=memo?.cookie;
 if(!proof||proof.raw!==raw||proof.browser!==browser){
  const [bh,sh]=requestProof?[requestProof.bh,requestProof.sh]:await Promise.all([digest(browser),digest(raw)]);
  proof={raw,browser,bh,sh};
  if(memo)memo.cookie=proof;
 }
 const {bh,sh}=proof,now=time(clock);
 const observed=proof.checked;
 if(!requestProof&&c.longSessionEnabled&&c.membersEnabled&&observed?.now===now&&
    observed.keyHex===c.keyHex&&observed.auditKey===c.auditKey&&observed.liffId===c.liffId&&
    observed.allowApprovedStatus===allowApprovedStatus&&(!requireCsrf||eq(req.headers.get('x-csrf-token'),proof.csrf))){
  if(await readTouchedLongSession(c,observed.result,now,allowApprovedStatus,observed.ciphertext,proof.csrfHash,observed.absoluteExpiry))return {...observed.result};
 }
 const query=table=>{
  const long=c.longSessionEnabled,source=table==='app_liff_sessions'?'liff':'oidc';
  return 'SELECT s.subject_ciphertext,s.csrf_hash,'+(long?'w.started_at+2592000 AS expires_at':'s.expires_at')+(c.membersEnabled?',s.member_binding':'')+(deferEntryTouch?',m.line_user_id AS current_subject,m.member_id AS current_member,m.active AS current_active,m.is_admin AS current_role,w.started_at AS window_start,w.last_used_at AS window_idle':'')+' FROM '+table+' s JOIN app_auth_browsers b ON b.browser_hash=s.browser_hash'+
   (long?" JOIN app_session_windows w ON w.browser_hash=s.browser_hash AND w.session_hash=s.session_hash AND w.source='"+source+"'":"")+(deferEntryTouch?' LEFT JOIN members m ON m.member_id=s.member_binding':'')+
   ' WHERE s.session_hash=? AND s.browser_hash=? AND '+(long?'w.started_at+2592000':'s.expires_at')+'>? AND s.revoked_at IS NULL AND b.expires_at>? AND b.revoked_at IS NULL';
 };
 // Preserve OIDC precedence, including refusal of an invalid OIDC row.
 // For LIFF-enabled deployments both indexed lookups share one D1 round trip.
 const row=c.liffId?await one(c,"SELECT 0 AS source_order,a.* FROM ("+query('app_auth_sessions')+") a UNION ALL SELECT 1 AS source_order,l.* FROM ("+query('app_liff_sessions')+") l ORDER BY source_order LIMIT 1",sh,bh,now,now,sh,bh,now,now):await one(c,query('app_auth_sessions'),sh,bh,now,now);
 if(!row)deny(401,'unauthorized');
 const source=row.source_order===1?'liff':'oidc';
 const csrf=proof.csrf??(proof.csrf=requestProof?.csrf??await csrfFor(raw));
 const csrfHash=proof.csrfHash??(proof.csrfHash=requestProof?.csrfHash??await digest(csrf));
 if(!eq(csrfHash,row.csrf_hash))deny(401,'unauthorized');
 if(requireCsrf&&!eq(req.headers.get('x-csrf-token'),csrf))deny(403,'forbidden_csrf');
 const parts=row.subject_ciphertext.split('.');
 if(parts.length!==2)deny(401,'unauthorized');
 // Changed ciphertext or key must be decrypted again; no cached validation
 // of a DB row, membership, expiry, revocation or authorization.
 let decrypted=proof.decrypted;
 if(!decrypted||decrypted.ciphertext!==row.subject_ciphertext||decrypted.keyHex!==c.keyHex){
  const value=await decrypt(c,parts[0],parts[1],'session:'+sh+':'+bh);
  decrypted={ciphertext:row.subject_ciphertext,keyHex:c.keyHex,value};
  proof.decrypted=decrypted;
 }
 const sub=decrypted.value;
 if(!SUB.test(sub))deny(401,'unauthorized');
 if(c.membersEnabled){
  if(typeof row.member_binding!=='string'||row.member_binding==='!legacy')deny(401,'unauthorized');
  // The long-session UPDATE checks the exact same current member binding
  // inside the atomic refresh, against the currently live session/browser.
  // A short session has no such refresh and retains its separate SELECT.
  if(!c.longSessionEnabled){const current=await one(c,'SELECT member_id FROM members WHERE line_user_id=?',sub);if(row.member_binding!==(current?.member_id||'')&&!(allowApprovedStatus&&row.member_binding===''))deny(401,'unauthorized');}
 }
 const result={sub,sh,bh,csrf,expiresAt:row.expires_at,source,memberBinding:row.member_binding};
 if(deferEntryTouch){
  if(!c.longSessionEnabled||!c.membersEnabled||!requestProof||allowApprovedStatus||!row.member_binding||row.current_member!==row.member_binding||row.current_subject!==sub||!Number.isSafeInteger(row.window_start)||!Number.isSafeInteger(row.window_idle)||row.window_start>now||row.window_idle>now||row.window_idle+IDLE<=now||row.window_start+MAX<=now)deny(401,'unauthorized');
  result.entryRoleObservation=row.current_active===1?{is_admin:row.current_role}:null;
  result.entryPostProof={ciphertext:row.subject_ciphertext,absoluteExpiry:row.expires_at,fingerprint:await entrySessionFingerprint(c,sub),checkedAt:now};
  result.expiresAt=Math.min(row.expires_at,now+IDLE);
  return result;
 }
 if(c.longSessionEnabled){
  if(requestProof&&c.membersEnabled&&result.memberBinding){
   const observed=await touchLongSession(c,result,now,allowApprovedStatus,prepareEntryRole(c.db,result));
   result.expiresAt=observed.expiry;result.entryRoleObservation=observed.roleRow;
  }else{
   result.expiresAt=await touchLongSession(c,result,now,allowApprovedStatus);
   if(memo)proof.checked={now,keyHex:c.keyHex,auditKey:c.auditKey,liffId:c.liffId,allowApprovedStatus,ciphertext:row.subject_ciphertext,absoluteExpiry:row.expires_at,result:{...result}};
  }
 }
 return result;
}
// The approved single-D1 authority boundary requires the session to still be
// live in the same transaction as a business write. A malformed JSON call is
// deliberately evaluated only on a failed guard; SQLite aborts that batch.
// No extra persisted gate row or audit event is created.
const LIVE_SESSION_FENCE="SELECT CASE WHEN EXISTS(SELECT 1 FROM app_auth_sessions s JOIN app_auth_browsers b ON b.browser_hash=s.browser_hash WHERE s.session_hash=? AND s.browser_hash=? AND s.expires_at>? AND s.revoked_at IS NULL AND b.expires_at>? AND b.revoked_at IS NULL) THEN 1 ELSE json_extract('SESSION_REVOKED','$.ok') END AS authorized";
function sessionBoundDb(c,s,clock,allowApprovedStatus=false,developerOnly=false){
 return {
  pinAuthorityEnabled:c.pinAuthorityEnabled===true,
  ledgerIntegrityV1:c.ledgerIntegrityV1===true,
  prepare:sql=>c.db.prepare(sql),
  async batch(statements){
   const now=time(clock);
   const table=s.source==='liff'?'app_liff_sessions':'app_auth_sessions';
   const sql=LIVE_SESSION_FENCE.replace('app_auth_sessions',table);
   const fence=[c.longSessionEnabled?stmt(c,sql.replace('s.expires_at>? AND ',''),s.sh,s.bh,now):stmt(c,sql,s.sh,s.bh,now,now)];
   if(c.longSessionEnabled)fence.push(longSessionFence(c,s,now));
   if(c.membersEnabled)fence.push(stmt(c,"SELECT CASE WHEN EXISTS(SELECT 1 FROM "+table+" WHERE session_hash=? AND member_binding=? AND member_binding<>'!legacy') AND (COALESCE((SELECT member_id FROM members WHERE line_user_id=?),'')=? OR (?=1 AND ?='')) THEN 1 ELSE json_extract('MEMBER_BINDING_CHANGED','$.ok') END AS authorized",s.sh,s.memberBinding,s.sub,s.memberBinding,allowApprovedStatus?1:0,s.memberBinding));
   if(developerOnly)fence.push(developerFence(c.db,s.sub,s.memberBinding));
   const res=await c.db.batch([...fence,...statements]);
   if(!Array.isArray(res)||res.length!==statements.length+fence.length||
      res.slice(0,fence.length).some(x=>x?.success!==true||x?.results?.[0]?.authorized!==1))deny(503,'result_unknown');
   return res.slice(fence.length);
  }
 };
}
const memberRoutes=new Map([[P+'member/status',readMemberStatus],[P+'member/apply',applyMember],[P+'member/manage/lookup',lookupMemberChange],...['decide','edit','role','withdraw'].map(a=>[P+'member/manage/'+a,memberChange(a)])]);
const memberWrites=new Set([P+'member/apply',...['decide','edit','role','withdraw'].map(a=>P+'member/manage/'+a)]);
const matchRoutes=new Map([[P+'match/practices',readMatchPractices],[P+'match/get',readMatch],[P+'match/create',createMatch],[P+'match/change',updateMatch],[P+'match/delete',deleteMatch],[P+'match/operation',lookupMatch],[P+'match/archive-list',listDeletedMatchArchives],[P+'match/restore-preview',previewMatchRestore],[P+'match/restore',restoreMatch],[P+'match/share',issueMatchGuest],[P+'match/share/revoke',revokeMatchGuest]]);
const guestPaths=new Set([P+'match/share',P+'match/share/revoke',P+'match/guest']);
const matchWrites=new Set(['match/create','match/change','match/delete','match/restore','match/share','match/share/revoke'].map(x=>P+x));
const developerPaths=new Set(['developer/audit-members','developer/audit-history','schedule/archive-list','match/archive-list','match/restore-preview','match/restore','receipt/review-list','receipt/review-inspect','receipt/review-close','finance/recovery-inspect','finance/recovery-close'].map(x=>P+x));
const receiptManagementRoutes=new Map([[P+'receipt/manage-list',listReceiptManagement],[P+'receipt/manage-preview',previewSupersededReceipt],[P+'receipt/manage-trash',trashSupersededReceipt],[P+'receipt/manage-reconcile',reconcileReceiptTrash]]);
const receiptManagementWrites=new Set([P+'receipt/manage-trash',P+'receipt/manage-reconcile']);
const receiptRecoveryStage=(env,c)=>env.ZS_APP_STAGE_RECEIPT_ENABLED==='true'&&runtimeIdentityMatches(c.clientId,c.origin);
// Candidate: the legacy closure remains disabled unless every stage-only gate is explicitly enabled.
export function receiptLegacyCloseStage(env,c){return c.receiptEnabled===true&&receiptRecoveryStage(env,c)&&env.APP_NATIVE_RECEIPT_RECOVERY_V2==='true'&&env.APP_NATIVE_RECEIPT_MANAGEMENT_ENABLED==='true'&&env.APP_NATIVE_RECEIPT_LEGACY_CLOSE_ENABLED==='true';}
export function receiptOptionalStage(env,c){return receiptLegacyCloseStage(env,c)&&env.APP_NATIVE_RECEIPT_OPTIONAL_ENABLED==='true';}
const optionalReceiptPaths=new Set([P+'receipt/optional-stage',P+'receipt/optional-attach']);
const receiptRoutes=new Map([[P+'receipt/optional-stage',stageOptionalReceipt],[P+'receipt/optional-attach',attachOptionalReceipt],[P+'receipt/preflight',preflightReceipt],[P+'receipt/upload',uploadReceipt],[P+'receipt/get',readReceipt],[P+'receipt/lookup',lookupReceipt],[P+'receipt/review-list',listReceiptReview],[P+'receipt/review-inspect',inspectReceiptReview],[P+'receipt/review-close',closeLegacyReceipt],...receiptManagementRoutes]);
export function financeRecoveryStage(env,c){return receiptLegacyCloseStage(env,c)&&env.APP_NATIVE_FINANCE_RECOVERY_ENABLED==='true';}
const financeRecoveryPaths=new Set([P+'finance/recovery-inspect',P+'finance/recovery-close']);
const ledgerRoutes=new Map([[P+'ledger',readLedger],[P+'ledger/change',changeLedger],[P+'ledger/lookup',lookupLedger],[P+'finance/recovery-inspect',inspectFinanceRecovery],[P+'finance/recovery-close',closeFinanceRecovery]]);
const mySmashEnabled=(env,c)=>env.APP_NATIVE_MY_SMASH_ENABLED==='true'&&c.membersEnabled===true&&c.participationEnabled===true&&c.matchEnabled===true&&c.developerEnabled===true;
const mySmashAutoInitEnabled=(env,c)=>mySmashEnabled(env,c)&&mySmashMemberPublicEnabled(env);
const mySmashSamplesEnabled=env=>env.APP_NATIVE_MY_SMASH_SAMPLES_ENABLED==='true'&&env.APP_NATIVE_MY_SMASH_MANAGED_ENABLED==='true'&&env.APP_NATIVE_MY_SMASH_IMAGE_ENABLED==='true'&&env.APP_NATIVE_MY_SMASH_STORE_ENABLED==='true';
const mySmashRoutes=new Map([[P+'my-smash/activity',mySmashRead('activity')],[P+'my-smash/matches',mySmashRead('matches')],[P+'my-smash/titles',readMySmashTitles]]);
const mySmashStoreRoutes=new Map(Object.entries({wallet:readMySmashWallet,'image/read':readMySmashImage,mark:changeMySmashMark,profile:saveMySmashProfile,draw:drawMySmash,exchange:exchangeMySmash,lookup:lookupMySmashOperation,cancel:cancelMySmashOperation,settle:settleMySmashRewards,'admin/read':readMySmashAdmin,'admin/inventory':readMySmashAdminInventory,'admin/change':changeMySmashAdmin,'admin/lookup':lookupMySmashAdmin,'managed/read':readManagedCard,'managed/save':saveManagedCard,'managed/image':readManagedCardImage,'managed/lookup':lookupManagedCardOperation}).map(([p,f])=>[P+'my-smash/'+p,async args=>{if(p!=='wallet'){const {viewerKey,...body}=args.body;if(typeof viewerKey!=='string'||viewerKey!==await mySmashViewerKey(args.auditHmacKey,args.session.memberBinding))deny(403,'forbidden');args={...args,body};}return {ok:true,data:await f(args)};}]));
const mySmashWrites=new Set(['profile','draw','exchange','cancel','settle','admin/change','admin/lookup','managed/save','managed/lookup','mark'].map(p=>P+'my-smash/'+p));
const mySmashAdminPaths=new Set(['admin/read','admin/inventory','admin/change','admin/lookup'].map(p=>P+'my-smash/'+p));
const tournamentEnabled=(env,c)=>env.APP_NATIVE_TOURNAMENT_ENABLED==='true'&&c.membersEnabled===true&&c.participationEnabled===true;
const entryDutyIntegrated=(env,c)=>entryEnabled(env,c)&&tournamentEnabled(env,c);
const tournamentEntryRoutes=entryRoutes(P);
const tournamentRoutes=new Map([[P+'tournament/list',readTournaments],[P+'tournament/change',changeTournament],[P+'tournament/lookup',lookupTournament]].map(([p,f])=>[p,async args=>({ok:true,data:await f(args)})]));
const collectionRoutes=new Map([[P+'overview',readCollection],[P+'payment',setPayment],[P+'category',setCategory],[P+'adjustment',setAdjustment],[P+'expense',setExpense],[P+'cash/get',readCash],[P+'cash/save',saveCash],[P+'collection/lookup',lookupCollection]]);
const collectionWrites=new Set(['payment','category','adjustment','expense','cash/save'].map(x=>P+x));
const participationRoutes=new Map([[P+'parking/list',readScheduleParking],[P+'parking/change',changeScheduleParking],[P+'parking/lookup',lookupScheduleParking],[P+'developer/audit-members',readAuditMembers],[P+'developer/audit-history',readAuditHistory],[P+'attendance/mine',readAttendanceMine],[P+'attendance/schedule',readAppNativeAttendanceCalendar],[P+'attendance/submit',submitAttendance],[P+'attendance/lookup',lookupAttendance],[P+'participant/list',readParticipantList],[P+'participant/view',readParticipantView],[P+'participant/change',changeParticipant],[P+'participant/lookup',lookupParticipantChange],[P+'visitor/practices',readVisitorPractices],[P+'visitor/mine',readVisitorMine],[P+'visitor/admin-list',readVisitorAdmin],[P+'visitor/request',requestVisitor],[P+'visitor/admin-add',adminAddVisitor],[P+'visitor/decide',decideVisitor],[P+'visitor/modify',modifyVisitor],[P+'visitor/lookup',lookupVisitorChange]]);
const participationWrites=new Set(['parking/change','attendance/submit','participant/change','visitor/request','visitor/admin-add','visitor/decide','visitor/modify'].map(x=>P+x));
const routes=new Map([
 [P+'schedule/list',readAppNativeScheduleList],
 [P+'schedule/inquiry',readAppNativeScheduleInquiry],
 [P+'member/manage/list',readAppNativeMemberManagement],
 [P+'schedule/add',addAppNativeSchedule],
 [P+'schedule/confirm',confirmAppNativeSchedule],
 [P+'schedule/lookup-add',lookupAppNativeScheduleAdd],
 [P+'schedule/lookup-confirm',lookupAppNativeScheduleConfirm],
 [P+'schedule/edit',editAppNativeSchedule],
 [P+'schedule/lookup-edit',lookupAppNativeScheduleEdit],
 [P+'schedule/participation-lock',setScheduleParticipationLock],
 [P+'schedule/lookup-participation-lock',lookupScheduleParticipationLock],
 [P+'schedule/delete-preview',previewAppNativeScheduleDelete],
 [P+'schedule/delete',deleteAppNativeSchedule],
 [P+'schedule/lookup-delete',lookupAppNativeScheduleDelete],
 [P+'schedule/archive-list',readAppNativeDeletedPracticeList]
]);
/** Default-off candidate. Only actual provider responses and D1 session rows can authorize business operations. */

/** Deployment-authorized, dedicated test provisioning. Historical OIDC evidence
 * identifies the previously approved subject; it is NOT a live user session.
 * The independent server-side deployment MAC is the authority. No caller-supplied
 * identity, role, name, amount, SQL, or user session is accepted. */
export async function provisionApprovedStage(req,env,{clock=()=>new Date()}={}){
 try{
  const c=config(env,req),now=time(clock);
  if(env.ZS_APP_STAGE_SETUP_ONLY!=='true'||env.APP_NATIVE_BUSINESS_ENABLED!=='false'||!setupEnabled(env)||
    c.url.pathname!==P+'internal/provision-test'||c.url.search||req.method!=='POST'||req.headers.has('cookie')||req.headers.has('origin'))deny(404,'not_found');
  const ts=req.headers.get('x-zs-provision-time')||'',sig=req.headers.get('x-zs-provision-proof')||'';
  if(!/^\d{10}$/.test(ts)||Math.abs(now-Number(ts))>90||!/^[a-f0-9]{64}$/.test(sig))deny(403,'forbidden');
  const k=await crypto.subtle.importKey('raw',TE.encode(c.auditKey),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const expected=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',k,TE.encode('zs-stage-provision-test-v1:'+c.origin+':'+ts))),x=>x.toString(16).padStart(2,'0')).join('');
  if(!eq(expected,sig)||await req.text()!=='')deny(403,'forbidden');
  if(await one(c,"SELECT singleton_key FROM app_setup_state WHERE singleton_key='app'"))deny(409,'conflict');
  const q=await stmt(c,"SELECT s.session_hash,s.browser_hash,s.subject_ciphertext FROM app_auth_sessions s JOIN app_auth_attempts a ON a.state_hash=s.state_hash AND a.browser_hash=s.browser_hash JOIN app_auth_audit v ON v.state_hash=a.state_hash AND v.event='completed' WHERE a.phase='completed' AND a.completed_at=v.created_at AND a.completed_at BETWEEN ? AND ? ORDER BY a.completed_at DESC LIMIT 100",now-86400,now).all();
  if(q?.success!==true||!Array.isArray(q.results))deny(503,'unavailable');
  let sub=null;
  for(const row of q.results){
   const parts=row.subject_ciphertext.split('.');if(parts.length!==2)deny(503,'unavailable');
   const v=await decrypt(c,parts[0],parts[1],'session:'+row.session_hash+':'+row.browser_hash);
   if(!SUB.test(v))deny(503,'unavailable');
   if(eq(await digest(v),env.PHASE39_BOOTSTRAP_SUB_SHA256)){sub=v;break;}
  }
  if(!sub)deny(403,'forbidden');
  // Existing first-admin/ledger guards and operation audit are reused.
  const authorized=new Request(c.origin,{headers:{'x-setup-authorization':env.PHASE39_BOOTSTRAP_KEY}});
  const args={db:c.db,env,request:authorized,subject:sub};
  const admin=await writeSetup({...args,action:'admin',body:{operationId:'STAGE-PROVISION-ADMIN-V1',expectedGeneration:0,displayName:'検証管理者',nameKana:'ケンショウカンリシャ'}});
  if(admin.status!==201)deny(503,'result_unknown');
  const date=new Date(clock().getTime()+9*3600000).toISOString().slice(0,10);
  const opening=await writeSetup({...args,action:'opening',body:{operationId:'STAGE-PROVISION-OPENING-V1',expectedGeneration:1,openingDate:date,amountYen:1000}});
  if(opening.status!==201)deny(503,'result_unknown');
  return json(201,{ok:true,state:'ready'});
 }catch(e){return json([403,404,409].includes(e?.status)?e.status:503,{ok:false,error:[403,404,409].includes(e?.status)?e.code:'result_unknown'});}
}

async function miniMenuActor(req,c,env,clock,miniMenu){
 requireApi(req,c);
 const actor=await session(req,c,clock,false,true);
 if(actor.source!=='liff')deny(401,'unauthorized');
 const m=await one(c,'SELECT m.member_id,m.display_name,m.active,m.is_admin,CASE WHEN '+effectiveDutySql(c.pinAuthorityEnabled===true)+' THEN 1 ELSE 0 END AS duty FROM members m WHERE m.line_user_id=?',actor.sub);
 if(!m){
  const r=await readMemberStatus({db:sessionBoundDb(c,actor,clock),verifiedLineSubject:actor.sub,body:{}});
  const status=r?.data?.status;
  if(status==='pending')return {actor,state:'pending',entries:['registration']};
  if(status==='not_requested'||status==='rejected')return {actor,state:'new',entries:['registration']};
  return {actor,state:'denied',entries:[]};
 }
 if(m.active!==1||m.member_id!==actor.memberBinding)return {actor,state:'denied',entries:[]};
 const role=m.is_admin===1?'admin':m.duty===1?'duty':'member';
 const developer=role==='admin'&&c.developerEnabled&&await developerAuthorized(c.db,actor.sub,actor.memberBinding);
 const memberPublic=mySmashMemberPublicEnabled(env),developerOnly=env.APP_NATIVE_MY_SMASH_VALIDATION_ONLY==='true'&&!memberPublic;
 let smash=false;
 if(mySmashEnabled(env,c)&&(!developerOnly||developer)){
  try{await assertMySmashAccess(sessionBoundDb(c,actor,clock,false,developerOnly),{...actor,mySmashMemberPublic:memberPublic});smash=true;}
  catch(e){if(e?.code!=='forbidden'&&e?.status!==403)throw e;}
 }
 const entries=miniMenu.menuEntries(role,{participation:c.participationEnabled,match:c.matchEnabled,
  collection:c.collectionEnabled,ledger:c.ledgerEnabled,members:c.membersEnabled,schedule:c.membersEnabled,
  roleSwitch:roleScreenLiffId(env)===c.liffId,tournament:entryEnabled(env,c),tournamentVisible:entryEnabled(env,c),smash,gacha:smash&&env.APP_NATIVE_MY_SMASH_STORE_ENABLED==='true'});
 return {actor,role,developer,entries,state:'active',displayName:m.display_name};
}
export async function handleAppNativeBff(req,env,{fetchImpl=fetch,receiptFetchImpl=fetch,clock=()=>new Date(),waitUntil,legacyAssets,nrInitialAssetOverrides,buildInfo,miniMenu,isolatedBodyScope,isolatedFixture}={}){
 try{
  const c=config(env,req),path=c.url.pathname;
  // The private T01 harness already validates its fixture scope before any
  // authentication/business write. Use this exact BFF parser once instead of
  // decoding and parsing megabytes twice. Production and ordinary staging
  // never receive this option; reject any attempt outside the fictional origin.
  const integrationGuardSQL="SELECT name FROM pragma_table_list('zs_app_native_integration_guard') WHERE schema='main' AND name='zs_app_native_integration_guard' COLLATE BINARY AND type IN ('table','virtual','shadow')";
  let fixtureGuardVerified=false;
  // Dedicated transfer harness only. Check the fixture marker and the exact
  // existing integration protection in one read before any body/auth/business
  // work. A missing or wrong marker, or forbidden integration DB, still fails
  // closed. Ordinary/production callers retain the existing guard unchanged.
  if(isolatedFixture!==undefined){
   if(PRODUCTION_NORMAL_RUNTIME||c.origin!=='https://t01-capacity-isolated.invalid'||c.clientId!=='1234567890'||!isolatedFixture||Object.keys(isolatedFixture).sort().join()!=='id,revision'||!/^t01-fiction-[a-z0-9]{12}$/.test(isolatedFixture.id)||!/^[a-f0-9]{40}$/.test(isolatedFixture.revision)||!(req.method==='POST'&&typeof isolatedBodyScope==='function'||req.method==='GET'&&path===P+'auth/session'&&isolatedBodyScope===undefined))deny(403,'forbidden');
   const proof=await one(c,"SELECT 1 AS authorized WHERE EXISTS(SELECT 1 FROM main.t01_isolated_fixture WHERE singleton=1 AND fixture_id=? COLLATE BINARY AND revision=? COLLATE BINARY) AND NOT EXISTS("+integrationGuardSQL+")",isolatedFixture.id,isolatedFixture.revision);
   if(proof?.authorized!==1)deny(503,'unavailable');
   fixtureGuardVerified=true;
  }
  let isolatedBody;
  if(isolatedBodyScope!==undefined){
   if(PRODUCTION_NORMAL_RUNTIME||c.origin!=='https://t01-capacity-isolated.invalid'||c.clientId!=='1234567890'||req.method!=='POST'||typeof isolatedBodyScope!=='function')deny(403,'forbidden');
   const entry=tournamentEntryRoutes.get(path);
   const limit=path===P+'auth/liff/challenge'?4096:path===P+'auth/liff/exchange'?20000:entry&&['tournament','document-save','document-read','list','application','export','upload-begin','upload-chunk','upload-verify','upload-seal','upload-status','document-manifest','document-chunk'].includes(entry.name)?entry.bodyLimit:null;
   if(!Number.isSafeInteger(limit))deny(403,'forbidden');
   requireApi(req,c,true);
   isolatedBody=await readBody(req,limit);
   if(isolatedBodyScope(isolatedBody)!==true)deny(403,'forbidden');
  }
  // Do not open the completed synthetic database even if accidentally rebound.
  // Named schema metadata lookup avoids scanning all sqlite_master records.
  // Match main-table, exact-case semantics (including virtual/shadow tables);
  // lookup errors still fail closed through the existing outer catch.
  // The isolated fixture proof applies only to its fixed routes. Preserve
  // the ordinary OIDC/guard block exactly for the frozen source generator.
  if(!fixtureGuardVerified){
  if(await one(c,"SELECT name FROM pragma_table_list('zs_app_native_integration_guard') WHERE schema='main' AND name='zs_app_native_integration_guard' COLLATE BINARY AND type IN ('table','virtual','shadow')"))
   deny(503,'unavailable');
  if(path===P+'auth/start')return await start(req,c,clock);
  if(path===CB)return await callback(req,c,clock,fetchImpl);
  }
  if([P+'auth/liff/challenge',P+'auth/liff/exchange'].includes(path)){
   if(!c.liffId||env.APP_NATIVE_BUSINESS_ENABLED!=='true'||env.ZS_APP_STAGE_SCHEDULE_UI!=='true')deny(404,'not_found');
   if(req.method!=='POST')deny(405,'method_not_allowed');
   return await (path.endsWith('/challenge')?startLiff(req,c,clock,false,isolatedBody):exchangeLiff(req,c,clock,fetchImpl,env,waitUntil,null,undefined,isolatedBody));
  }
  if(path===P+'auth/session'&&req.method==='GET')return await authSessionResponse(req,env,c,clock,waitUntil);
  // Entry route keys use the disjoint tournament-entry/ namespace. Both
  // ordinary and entry routes preserve identical authorization and fenced writes.
  const entryRoute=disjointEntryRoute(path);
  if(entryRoute)return await dispatchEntryBff(req,env,c,entryRoute,isolatedBody,{fetchImpl,clock,waitUntil});
  if(tournamentEntryRoutes.has(path))return await dispatchBusinessBff(req,env,c,path,isolatedBody,{fetchImpl,receiptFetchImpl,clock,waitUntil,legacyAssets,nrInitialAssetOverrides,buildInfo,miniMenu});
  return await dispatchOtherBff(req,env,c,path,isolatedBody,{fetchImpl,receiptFetchImpl,clock,waitUntil,legacyAssets,nrInitialAssetOverrides,buildInfo,miniMenu});
 }catch(e){return bffError(req,e);}
}

async function authSessionResponse(req,env,c,clock,waitUntil){
   requireApi(req,c);
   const s=await session(req,c,clock,false,c.membersEnabled);
   const m=await one(c,"SELECT m.member_id,m.active,m.is_admin,CASE WHEN "+effectiveDutySql(c.pinAuthorityEnabled===true)+" THEN 1 ELSE 0 END AS duty FROM members m WHERE m.line_user_id=?",s.sub);
   const bound=!c.membersEnabled||s.memberBinding===m?.member_id;
   const capabilities=c.developerEnabled&&bound&&m?.active===1&&m?.is_admin===1?await developerCapabilities(c.db,s.sub,s.memberBinding):null;
   const developerAvailable=capabilities?.authorized===true;
   const developerEnrollmentAvailable=s.source==='liff'&&capabilities?.enrollmentPending===true;
   if(req.headers.get('x-zs-foreground')==='1'&&bound&&m?.active===1&&s.memberBinding===m.member_id)queueLastAccess(env,{db:sessionBoundDb(c,s,clock),subject:s.sub,memberBinding:s.memberBinding,now:clock(),waitUntil});
   return json(200,{ok:true,data:{...(c.developerEnabled?{developerFeaturesEnabled:true,developerAvailable:!!developerAvailable,developerEnrollmentAvailable:!!developerEnrollmentAvailable,developerPinAvailable:developerPinEnabled(env)&&!!developerAvailable,developerMasterAvailable:developerMasterEnabled(env)&&!!developerAvailable}:{}),...(notificationEnabled(env)?{notificationAvailable:bound&&m?.active===1&&m?.is_admin===1}:{}),...(entryEnabled(env,c)?{tournamentEntryAvailable:bound&&m?.active===1}:{}),...(tournamentEnabled(env,c)?{tournamentAvailable:bound&&m?.active===1&&m?.is_admin===1&&!entryDutyIntegrated(env,c)}:{}),authenticated:true,active:bound&&m?.active===1,...(lastAccessEnabled(env)&&bound&&m?.active===1?{lastAccessAvailable:true}:{}),admin:bound&&m?.active===1&&m?.is_admin===1,csrfToken:s.csrf,expiresAt:s.expiresAt,...(c.membersEnabled?{memberManagementAvailable:bound&&m?.active===1&&m?.is_admin===1}:{}),
    ...(c.collectionEnabled&&bound&&m?.active===1&&(m.is_admin===1||m.duty===1)?{collectionAvailable:true,ledgerAvailable:c.ledgerEnabled,receiptAvailable:c.receiptEnabled,...(c.receiptEnabled&&receiptRecoveryStage(env,c)?{receiptPreflightAvailable:true}:{}),...(receiptOptionalStage(env,c)?{receiptOptionalAvailable:true}:{}),...(c.receiptEnabled&&m.is_admin===1&&env.APP_NATIVE_RECEIPT_MANAGEMENT_ENABLED==='true'?{receiptManagementAvailable:true}:{}),...(m.is_admin===1&&receiptLegacyCloseStage(env,c)&&(!c.developerEnabled||developerAvailable)?{receiptLegacyCloseAvailable:true}:{}) ,...(m.is_admin===1&&financeRecoveryStage(env,c)&&(!c.developerEnabled||developerAvailable)?{financeRecoveryAvailable:true}:{})}:{}),
    ...(c.participationEnabled&&bound&&m?.active===1?{participationAvailable:true,matchAvailable:c.matchEnabled,guestShareAvailable:c.guestShareEnabled,memberId:m.member_id,role:m.is_admin===1?'admin':m.duty===1?'duty':'member'}:{}),
    ...(env.ZS_APP_STAGE_SCHEDULE_UI==='true'&&env.APP_NATIVE_BUSINESS_ENABLED==='true'?{scheduleAvailable:bound&&m?.active===1&&m?.is_admin===1,scheduleDeleteAvailable:bound&&env.APP_NATIVE_SCHEDULE_DELETE_ENABLED==='true'&&m?.active===1&&m?.is_admin===1}:{}),
    ...(env.ZS_APP_STAGE_AUTH_ONLY==='true'&&m==null?{bootstrapFingerprint:await digest(s.sub)}:{}),
    ...(env.ZS_APP_STAGE_SETUP_ONLY==='true'&&env.ZS_APP_STAGE_AUTOMATED_PROVISION!=='true'&&setupEnabled(env)?{setupAvailable:(m?.active===1&&m?.is_admin===1)||(m==null&&eq(await digest(s.sub),env.PHASE39_BOOTSTRAP_SUB_SHA256))}:{})}});
}

function bffError(req,e){
  const mapping={invalid_input:400,forbidden:403,gacha_stopped:409,insufficient_tickets:409,schedule_read_forbidden:403,
   schedule_read_unauthenticated:401,setup_incomplete:409,conflict:409,not_found:404,pin_locked:429,result_unknown:503};
  const known=new Set(['invalid_input','unauthorized','forbidden_origin','forbidden_csrf','forbidden','not_found',
   'json_required','method_not_allowed','authentication_state_changed','setup_incomplete','conflict','pin_locked','result_unknown','gacha_stopped','insufficient_tickets',
   'callback_format','callback_state','line_access_denied','line_login_required','line_authorization_failed','line_token_failed','line_identity_failed']);
  const status=Number.isInteger(e?.status)&&[400,401,403,404,405,409,415,429,503].includes(e.status)?e.status:(mapping[e?.code]||503);
  const code=e?.code==='schedule_read_forbidden'?'forbidden':e?.code==='schedule_read_unauthenticated'?'unauthorized':
   known.has(e?.code)?e.code:'unavailable';
  // Only fixed diagnostic enums; never serialize exception text or input values.
  const errorPath=new URL(req.url).pathname;
  const reasonByGroup={
   attendance:['PARTICIPATION_LOCKED','FINANCE_CONFIRMED','FINANCE_STATE','ARCHIVE_IN_PROGRESS','VERSION_CHANGED','OPERATION_MISMATCH','UNDECIDED_TODAY','PARTICIPANT_STATE','PAID_CATEGORY','DUTY_CATEGORY'],
   participant:['FINANCE_CONFIRMED','FINANCE_STATE','ARCHIVE_IN_PROGRESS','VERSION_CHANGED','OPERATION_MISMATCH','VISITOR_DELETE_ROUTE','PARTICIPANT_PAID_DELETE','PARTICIPANT_STATE'],
   visitor:['FINANCE_CONFIRMED','FINANCE_STATE','ARCHIVE_IN_PROGRESS','VERSION_CHANGED','OPERATION_MISMATCH','VISITOR_STATE','PARTICIPANT_STATE','PAST_PRACTICE','VISITOR_NAME','VISITOR_KANA','PARTICIPATION_MEMO','VISITOR_CONTACT'],
   schedule:['OPERATION_MISMATCH','SCHEDULE_DUPLICATE','SCHEDULE_DATE','SCHEDULE_TEXT','SCHEDULE_TIME','SCHEDULE_ALREADY_PUBLISHED','VERSION_CHANGED','SCHEDULE_EDIT_CONDITIONS','SCHEDULE_DELETE_LOCKED'],
   member:['MEMBER_NAME','MEMBER_KANA','MEMBER_KANA_OPTIONAL','MEMBER_REQUEST_STATE','MEMBER_DEVELOPER_PROTECTED','MEMBER_SELF_ROLE','MEMBER_WITHDRAW_PROTECTED','VERSION_CHANGED'],
   receipt:['RECEIPT_ROW','FINANCE_CONFIRMED','VERSION_CHANGED'],
   notification:['NOTICE_GROUP_MISSING','VERSION_CHANGED'],
   developer:['MANUAL_LINE_ID','MANUAL_IDENTITY','MANUAL_MEMBER_EXISTS','MANUAL_REQUEST_EXISTS','MEMBER_NAME','MEMBER_KANA_OPTIONAL','OPERATION_MISMATCH','NOTICE_GROUP_NAME','VERSION_CHANGED'],
   'my-smash':['SMASH_REWARDS_PENDING','SMASH_STATE_CHANGED','SMASH_PROGRAM_STATE','SMASH_REFRESH_CONDITIONS','SMASH_CARD_CHANGED','VERSION_CHANGED']
  };
  const group=errorPath.startsWith(P)?errorPath.slice(P.length).split('/')[0]:'';
  const newReason=['invalid_input','conflict','forbidden'].includes(code)&&Object.hasOwn(reasonByGroup,group)&&reasonByGroup[group].includes(e?.detail);
  const receiptStorageReason=group==='receipt'&&(['result_unknown','unavailable'].includes(code)&&['RECEIPT_SHARING','RECEIPT_TARGET','RECEIPT_PERMISSION','RECEIPT_CHECK'].includes(e?.detail)||code==='conflict'&&e?.detail==='RECEIPT_PENDING');
  const auditReason=errorPath===P+'developer/audit-history'&&code==='unavailable'&&['AUDIT_SCHEMA_READ','AUDIT_SCHEMA_STATE','AUDIT_HISTORY_READ','AUDIT_ROW_SHAPE','AUDIT_ROW_PROJECTION'].includes(e?.detail);
  const detail=entryAssociationErrorDetail(tournamentEntryRoutes.get(errorPath),code,e?.detail)??(auditReason||receiptStorageReason||newReason||['invalid_input','conflict'].includes(code)&&((errorPath.startsWith(P+'ledger')&&ledgerErrorDetails.includes(e?.detail))||(collectionRoutes.has(errorPath)&&collectionErrorDetails.includes(e?.detail))||(matchRoutes.has(errorPath)&&matchErrorDetails.includes(e?.detail))||(tournamentRoutes.has(errorPath)&&tournamentErrorDetails.includes(e?.detail))||(tournamentEntryRoutes.has(errorPath)&&entryErrorDetails.includes(e?.detail)))?e.detail:null);
  return json(status,{ok:false,error:code,...(detail?{detail}:{})});
}

async function dispatchOtherBff(req,env,c,path,isolatedBody,{fetchImpl,receiptFetchImpl,clock,waitUntil,legacyAssets,nrInitialAssetOverrides,buildInfo,miniMenu}){
  if(path.startsWith(P+'miniapp-menu/')){
   if(PRODUCTION_NORMAL_RUNTIME||!miniMenu?.menuEnabled(env,c.origin)||!c.liffId||!c.membersEnabled||c.url.search)deny(404,'not_found');
   const kind=path.slice((P+'miniapp-menu/').length);
   if(kind==='challenge'||kind==='exchange'){
    if(req.method!=='POST')deny(405,'method_not_allowed');
    if(kind==='challenge')return await startLiff(req,c,clock,true);
    // Staging only, after the existing Mini App gate. Keep 401 fail-closed;
    // only distinguish LINE proof from local session, never echo requests or errors.
    let checkingLine=false;
    try{return await exchangeLiff(req,c,clock,fetchImpl,env,waitUntil,miniMenu.MENU_CHANNEL,value=>{checkingLine=value;});}
    catch(e){
     if(e?.status===401&&e?.code==='unauthorized')return json(401,{ok:false,error:'unauthorized',detail:checkingLine?'LINE_PROOF':'LOCAL_SESSION'});
     throw e;
    }
   }
   if(kind!=='launch'&&req.method!=='GET')deny(405,'method_not_allowed');
   if(!['context','summary','launch'].includes(kind))deny(404,'not_found');
   if(kind==='launch'){
    // Request body chooses a fixed key, never a return URL. Origin is verified.
    if(req.method!=='POST')deny(405,'method_not_allowed');
    requireApi(req,c,true);const b=await readBody(req,1024);
    if(Object.keys(b).length!==1||typeof b.entry!=='string')deny(400,'invalid_input');
    const {entries,actor}=await miniMenuActor(req,c,env,clock,miniMenu);
    const target=miniMenu.menuTarget(entries,b.entry);if(!target)deny(403,'forbidden');
    if(b.entry==='tournamentEntry'&&!await miniMenu.menuTournament(sessionBoundDb(c,actor,clock),clock()))deny(403,'forbidden');
    return json(200,{ok:true,data:{target}});
   }
   const {actor,...context}=await miniMenuActor(req,c,env,clock,miniMenu);
   if(kind==='context')return json(200,{ok:true,data:context});
   if(context.state!=='active'||!c.participationEnabled)deny(403,'forbidden');
   const boundDb=sessionBoundDb(c,actor,clock),now=clock();
   const [mine,tournament]=await Promise.all([
    readAttendanceMine({db:boundDb,verifiedLineSubject:actor.sub,body:{},now}).catch(()=>null),
    context.entries.includes('tournamentEntry')?miniMenu.menuTournament(boundDb,now).catch(()=>null):null
   ]);
   const after=await session(req,c,clock,false);
   if(after.sh!==actor.sh||after.bh!==actor.bh||after.sub!==actor.sub||after.memberBinding!==actor.memberBinding)deny(403,'forbidden');
   return json(200,{ok:true,data:{...miniMenu.nextPractice(mine?.data??mine,now),tournament}});
  }
  // Only the Tall roster can reuse a recent verified LIFF access-token binding.
  // Cookie possession alone is insufficient: match the current SDK token and
  // verify that LINE still accepts it. Never mint or expand a session here.
  if(path===P+'participant/view-fast'){
   if(!participantTallId(env)||!c.participationEnabled||!c.liffId||!c.longSessionEnabled||env.APP_NATIVE_BUSINESS_ENABLED!=='true')deny(404,'not_found');
   if(req.method!=='POST')deny(405,'method_not_allowed');requireApi(req,c,true);
   const b=await readBody(req,8192);
   if(Object.keys(b).length!==2||typeof b.practiceId!=='string'||typeof b.accessToken!=='string'||b.accessToken.length<16||b.accessToken.length>4096||!/^[\x21-\x7e]+$/.test(b.accessToken))deny(400,'invalid_input');
   const sh=await digest(getCookie(req,S)),bh=await digest(getCookie(req,B));
   const k=await crypto.subtle.importKey('raw',TE.encode(c.auditKey),{name:'HMAC',hash:'SHA-256'},false,['sign']);
   const ah=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',k,TE.encode('zs-liff-access-v1:'+b.accessToken))),x=>x.toString(16).padStart(2,'0')).join('');
   const bound=()=>one(c,'SELECT access_hash FROM app_liff_sessions WHERE session_hash=? AND browser_hash=? AND access_hash=? AND expires_at>? AND revoked_at IS NULL',sh,bh,ah,time(clock));
   if(!await bound())deny(401,'unauthorized');
   // The original exchange bound this exact token to the verified subject and
   // its short provider expiry. Check live revocation/channel/scope as well.
   let q;try{q=await fetchImpl('https://api.line.me/oauth2/v2.1/verify?'+new URLSearchParams({access_token:b.accessToken}),{method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(8000)});}catch{deny(503,'unavailable');}
   if(q.redirected)deny(503,'unavailable');if(q.status===400||q.status===401)deny(401,'unauthorized');if(q.status!==200)deny(503,'unavailable');let v;try{v=await q.json();}catch{deny(503,'unavailable');}
   if(v?.client_id!==c.clientId||!Number.isSafeInteger(v.expires_in)||v.expires_in<=0||typeof v.scope!=='string'||!v.scope.split(/\s+/).includes('profile'))deny(401,'unauthorized');
   const a=await session(req,c,clock,false);
   if(a.source!=='liff'||a.sh!==sh||a.bh!==bh||!await bound())deny(401,'unauthorized');
   const value=await readParticipantView({db:sessionBoundDb(c,a,clock),verifiedLineSubject:a.sub,body:{practiceId:b.practiceId},participationEnabled:true,now:clock()});
   const after=await session(req,c,clock,false);
   if(after.source!=='liff'||after.sub!==a.sub||after.sh!==a.sh||!await bound()||!await one(c,'SELECT member_id FROM members WHERE line_user_id=? AND member_id=? AND active=1',a.sub,a.memberBinding))deny(403,'forbidden');
   await queueMemberFriendship(env,c,a.sub,b.accessToken,fetchImpl,clock,waitUntil);
   if(req.headers.get('x-zs-foreground')==='1'&&value?.ok===true)queueLastAccess(env,{db:sessionBoundDb(c,after,clock),subject:after.sub,memberBinding:after.memberBinding,now:clock(),waitUntil});
   return json(200,value);
  }
  if([P+'notification/settings',P+'notification/history',P+'notification/follow-plan'].includes(path)){
   if(!notificationEnabled(env)||!c.membersEnabled||env.APP_NATIVE_BUSINESS_ENABLED!=='true')deny(404,'not_found');
   if(req.method!=='POST')deny(405,'method_not_allowed');requireApi(req,c,true);
   const s=await session(req,c,clock,true),body=await readBody(req,2048),writing=path.endsWith('/settings');
   if(!await one(c,'SELECT member_id FROM members WHERE member_id=? AND line_user_id=? AND active=1 AND is_admin=1',s.memberBinding,s.sub))deny(403,'forbidden');
   const history=path.endsWith('/history'),plan=path.endsWith('/follow-plan');if(plan&&!c.participationEnabled)deny(404,'not_found');
   if(history&&(!c.developerEnabled||!await developerAuthorized(c.db,s.sub,s.memberBinding)))deny(403,'forbidden');
   const v=await (writing?changeNotificationSetting:plan?readNotificationFollowPlan:readNotificationHistory)({db:sessionBoundDb(c,s,clock,undefined,history),verifiedLineSubject:s.sub,body,auditHmacKey:c.auditKey,now:clock(),env});
   try{const after=await session(req,c,clock,true);if(after.memberBinding!==s.memberBinding||!await one(c,'SELECT member_id FROM members WHERE member_id=? AND line_user_id=? AND active=1 AND is_admin=1',s.memberBinding,s.sub)||history&&!await developerAuthorized(c.db,s.sub,s.memberBinding))deny(403,'forbidden');}catch{deny(writing?503:403,writing?'result_unknown':'forbidden');}
   return json(200,v);
  }
  const managedProxy=[P+'participant/add-candidates',P+'participant/add',P+'participant/add-lookup'].includes(path);
  if(managedProxy){
   if(!c.membersEnabled||!c.participationEnabled||env.APP_NATIVE_BUSINESS_ENABLED!=='true')deny(404,'not_found');
   if(req.method!=='POST')deny(405,'method_not_allowed');requireApi(req,c,true);
   const s=await session(req,c,clock,true),writing=path.endsWith('/add');
   const allowed=async x=>{
    if(x.source!=='liff')return false;
    const row=await one(c,"SELECT m.member_id FROM members m WHERE m.line_user_id=? AND m.active=1 AND (m.is_admin=1 OR "+effectiveDutySql(c.pinAuthorityEnabled===true)+")",x.sub);
    return !!row&&row.member_id===x.memberBinding;
   };
   if(!await allowed(s))deny(403,'forbidden');
   const body=await readBody(req,2048),db=sessionBoundDb(c,s,clock);
   const action=writing?addProxyAttendance:path.endsWith('-lookup')?lookupProxyAttendance:readProxyAttendanceCandidates;
   const value=await action({db,verifiedLineSubject:s.sub,body,developerEnabled:c.developerEnabled,auditHmacKey:c.auditKey,now:clock()},true);
   try{const after=await session(req,c,clock,true);if(after.sh!==s.sh||after.sub!==s.sub||after.memberBinding!==s.memberBinding||!await allowed(after))deny(403,'forbidden');}catch{deny(writing?503:403,writing?'result_unknown':'forbidden');}
   return json(200,value);
  }
  if([P+'developer/manual-member-register',P+'developer/manual-member-lookup'].includes(path)){
   if(!c.developerEnabled||!c.membersEnabled||env.APP_NATIVE_BUSINESS_ENABLED!=='true')deny(404,'not_found');
   if(req.method!=='POST')deny(405,'method_not_allowed');requireApi(req,c,true);
   const s=await session(req,c,clock,true),writing=path.endsWith('-register');
   if(s.source!=='liff'||!await developerAuthorized(c.db,s.sub,s.memberBinding))deny(403,'forbidden');
   const body=await readBody(req,1024),db=sessionBoundDb(c,s,clock,false,true);
   const result=await (writing?manualRegisterMember:lookupManualRegistration)({db,session:s,body,auditHmacKey:c.auditKey,now:clock(),mySmashAutoInitEnabled:mySmashAutoInitEnabled(env,c),mySmashSamplesEnabled:mySmashSamplesEnabled(env)});
   try{const after=await session(req,c,clock,true);if(after.sh!==s.sh||after.sub!==s.sub||after.memberBinding!==s.memberBinding||!await developerAuthorized(c.db,after.sub,after.memberBinding))deny(403,'forbidden');}catch{deny(writing?503:403,writing?'result_unknown':'forbidden');}
   return json(200,result);
  }
  if([P+'developer/group-config',P+'developer/group-config-save'].includes(path)){
   if(!c.developerEnabled||!notificationEnabled(env)||env.APP_NATIVE_BUSINESS_ENABLED!=='true')deny(404,'not_found');
   if(req.method!=='POST')deny(405,'method_not_allowed');requireApi(req,c,true);
   const s=await session(req,c,clock,true),body=await readBody(req,1024),writing=path.endsWith('-save');
   if(!await developerAuthorized(c.db,s.sub,s.memberBinding))deny(403,'forbidden');
   const db=sessionBoundDb(c,s,clock,false,true);
   if(!writing&&Object.keys(body).length)deny(400,'invalid_input');
   const data=writing?await changeGroupConfig({db,env,subject:s.sub,actor:s.memberBinding,body,now:clock()}):await readGroupConfig(db,env);
   try{const after=await session(req,c,clock,true);if(after.sub!==s.sub||after.sh!==s.sh||after.memberBinding!==s.memberBinding||!await developerAuthorized(c.db,after.sub,after.memberBinding))deny(403,'forbidden');}catch{deny(writing?503:403,writing?'result_unknown':'forbidden');}
   return json(200,{ok:true,data});
  }
  if(path===P+'developer/system-status'){
   if(!c.developerEnabled||env.APP_NATIVE_BUSINESS_ENABLED!=='true')deny(404,'not_found');
   if(req.method!=='POST')deny(405,'method_not_allowed');requireApi(req,c,true);
   const s=await session(req,c,clock,true),body=await readBody(req,512);
   if(Object.keys(body).length)deny(400,'invalid_input');
   if(!await developerAuthorized(c.db,s.sub,s.memberBinding))deny(403,'forbidden');
   const data=await readSystemStatus({db:sessionBoundDb(c,s,clock,false,true),env,now:clock(),buildInfo,features:{schedule:env.APP_NATIVE_SCHEDULE_UI==='true'||env.ZS_APP_STAGE_SCHEDULE_UI==='true',members:c.membersEnabled,participation:c.participationEnabled,collection:c.collectionEnabled,ledger:c.ledgerEnabled,receipt:c.receiptEnabled,match:c.matchEnabled,guest:c.guestShareEnabled,tournament:tournamentEnabled(env,c),smash:mySmashEnabled(env,c),smashPublic:mySmashMemberPublicEnabled(env),smashStore:env.APP_NATIVE_MY_SMASH_STORE_ENABLED==='true',smashWrites:env.APP_NATIVE_MY_SMASH_MUTATIONS_ENABLED==='true',smashManaged:env.APP_NATIVE_MY_SMASH_MANAGED_ENABLED==='true'&&env.APP_NATIVE_MY_SMASH_IMAGE_ENABLED==='true',smashSamples:mySmashSamplesEnabled(env)}});
   const after=await session(req,c,clock,true);
   if(after.sub!==s.sub||after.sh!==s.sh||after.memberBinding!==s.memberBinding||!await developerAuthorized(c.db,after.sub,after.memberBinding))deny(403,'forbidden');
   return json(200,{ok:true,data});
  }
  if(path===P+'developer/line-quota'){
   if(!c.developerEnabled||!messagingReady(env)||env.APP_NATIVE_BUSINESS_ENABLED!=='true')deny(404,'not_found');
   if(req.method!=='POST')deny(405,'method_not_allowed');requireApi(req,c,true);
   const s=await session(req,c,clock,true),body=await readBody(req,512);
   if(Object.keys(body).length)deny(400,'invalid_input');
   if(!await developerAuthorized(c.db,s.sub,s.memberBinding))deny(403,'forbidden');
   const data=await readMessageQuota(env,{fetchImpl,clock});
   const after=await session(req,c,clock,true);
   if(after.sub!==s.sub||after.sh!==s.sh||after.memberBinding!==s.memberBinding||!await developerAuthorized(c.db,after.sub,after.memberBinding))deny(403,'forbidden');
   return json(200,{ok:true,data});
  }
  // Authenticated screen; the outer Worker additionally fences the fixed environment.
  if(path===P+'developer/role-switch'){
   if(!developerPinEnabled(env)||env.APP_NATIVE_BUSINESS_ENABLED!=='true')deny(404,'not_found');
   if(req.method!=='POST')deny(405,'method_not_allowed');requireApi(req,c,true);
   const s=await session(req,c,clock,true),body=await readBody(req,512);
   const v=await developerScreenRole({db:sessionBoundDb(c,s,clock),session:s,body,now:clock(),key:c.auditKey,env});
   if(v?.changed)queueRichMenu(env,s.sub,{fetchImpl,waitUntil});
   if(v?.code==='result_unknown')deny(503,'result_unknown');
   try{const after=await session(req,c,clock,true);if(after.sh!==s.sh||after.memberBinding!==s.memberBinding||after.sub!==s.sub)deny(403,'forbidden');}catch{deny(body.action==='status'?403:503,body.action==='status'?'forbidden':'result_unknown');}
   return json(200,{ok:true,data:v});
  }
  if(path===P+'developer/passphrase-status'||path===P+'developer/passphrase-change'){
   if(!developerMasterEnabled(env)||env.APP_NATIVE_BUSINESS_ENABLED!=='true')deny(404,'not_found');
   if(req.method!=='POST')deny(405,'method_not_allowed');requireApi(req,c,true);
   const s=await session(req,c,clock,true),body=await readBody(req,512),reading=path.endsWith('-status');
   if(!await developerAuthorized(c.db,s.sub,s.memberBinding))deny(403,'forbidden');
   if(reading&&Object.keys(body).length)deny(400,'invalid_input');
   const args={db:sessionBoundDb(c,s,clock,false,true),session:s,body,now:clock(),key:c.auditKey,seal:(v,aad)=>encrypt(c,v,aad),unseal:(iv,value,aad)=>decrypt(c,iv,value,aad)};
   const v=await (reading?readDeveloperPassphrase(args):changeDeveloperPassphrase(args));
   try{await session(req,c,clock,true);if(!await developerAuthorized(c.db,s.sub,s.memberBinding))deny(403,'forbidden');}catch{deny(reading?403:503,reading?'forbidden':'result_unknown');}
   return json(200,{ok:true,data:v});
  }
  if(path===P+'developer/pin-change'){
   if(!developerPinEnabled(env)||developerMasterEnabled(env)||env.APP_NATIVE_BUSINESS_ENABLED!=='true')deny(404,'not_found');
   if(req.method!=='POST')deny(405,'method_not_allowed');requireApi(req,c,true);
   const s=await session(req,c,clock,true),body=await readBody(req,256);
   if(!await developerAuthorized(c.db,s.sub,s.memberBinding))deny(403,'forbidden');
   const v=await rotateDeveloperPin({db:sessionBoundDb(c,s,clock,false,true),session:s,body,now:clock(),key:c.auditKey});
   try{await session(req,c,clock,true);if(!await developerAuthorized(c.db,s.sub,s.memberBinding))deny(503,'result_unknown');}catch{deny(503,'result_unknown');}
   return json(200,{ok:true,data:v});
  }
  if(path===P+'developer/enroll'){
   if(!c.developerEnabled||env.APP_NATIVE_BUSINESS_ENABLED!=='true')deny(404,'not_found');
   if(req.method!=='POST')deny(405,'method_not_allowed');
   requireApi(req,c,true);
   const s=await session(req,c,clock,true),body=await readBody(req,256);
   const v=await enrollDeveloper({db:sessionBoundDb(c,s,clock),session:s,body,now:clock(),key:c.auditKey});
   try{await session(req,c,clock,true);if(!await developerAuthorized(c.db,s.sub,s.memberBinding))deny(503,'result_unknown');}catch{deny(503,'result_unknown');}
   return json(200,{ok:true,data:v});
  }
  if(path===P+'auth/logout'&&req.method==='POST'){
   requireApi(req,c,true);
   const s=await session(req,c,clock,true),now=time(clock);
   await batch(c,[
    stmt(c,'UPDATE '+(s.source==='liff'?'app_liff_sessions':'app_auth_sessions')+' SET revoked_at=? WHERE session_hash=? AND browser_hash=? AND revoked_at IS NULL',now,s.sh,s.bh),
    stmt(c,'UPDATE app_auth_browsers SET revoked_at=? WHERE browser_hash=? AND revoked_at IS NULL',now,s.bh)]);
   const h=new Headers({...safe,'content-type':'application/json; charset=utf-8'});
   h.append('set-cookie',clear(S));h.append('set-cookie',clear(B));
   return new Response(JSON.stringify({ok:true}),{status:200,headers:h});
  }
  if([P+'setup/status',P+'setup/admin',P+'setup/opening',P+'setup/lookup'].includes(path)){
   if(!setupEnabled(env)||env.ZS_APP_STAGE_AUTH_ONLY==='true')deny(404,'not_found');
   const reading=path===P+'setup/status';
   if(req.method!==(reading?'GET':'POST'))deny(405,'method_not_allowed');
   requireApi(req,c,!reading);
   const s=await session(req,c,clock,true);
   if(s.source==='liff')deny(403,'forbidden'); // no LIFF bootstrap or OIDC impersonation
   const args={db:sessionBoundDb(c,s,clock),env,request:req,subject:s.sub};
   if(reading){
    const first=await readSetupStatus(args);await session(req,c,clock,true);
    const second=await readSetupStatus(args);
    if(first.state!==second.state||first.generation!==second.generation)deny(409,'conflict');
    return json(200,{ok:true,data:second});
   }
   const body=await readBody(req);
   if(path===P+'setup/lookup'){
    const first=await lookupSetup({...args,body});await session(req,c,clock,true);
    const second=await lookupSetup({...args,body});
    if(JSON.stringify(first)!==JSON.stringify(second))deny(409,'conflict');
    return json(200,{ok:true,data:second});
   }
   const result=await writeSetup({...args,body,action:path.endsWith('/admin')?'admin':'opening'});
   try{await session(req,c,clock,true);}catch{deny(503,'result_unknown');}
   return json(result.status,{ok:true,data:result.body});
  }
  if([P+'schedule/delete-preview',P+'schedule/delete',P+'schedule/lookup-delete',P+'schedule/archive-list'].includes(path)&&env.APP_NATIVE_SCHEDULE_DELETE_ENABLED!=='true')deny(404,'not_found');
  return await dispatchBusinessBff(req,env,c,path,isolatedBody,{fetchImpl,receiptFetchImpl,clock,waitUntil,legacyAssets,nrInitialAssetOverrides,buildInfo,miniMenu});
}

// Specialize only the disjoint tournament-entry route family. The ordinary
// dispatcher remains the fallback if another route map ever overlaps.
function disjointEntryRoute(path){
 if(!path.startsWith(`${P}tournament-entry/`))return null;
 const entry=tournamentEntryRoutes.get(path);
 if(!entry||[routes,memberRoutes,participationRoutes,collectionRoutes,ledgerRoutes,matchRoutes,receiptRoutes,tournamentRoutes,mySmashRoutes,mySmashStoreRoutes].some(r=>r.has(path))||[developerPaths,receiptManagementRoutes,mySmashAdminPaths,optionalReceiptPaths,financeRecoveryPaths,guestPaths].some(r=>r.has(path)))return null;
 return entry;
}
// Keep all production generator anchors in shared policy helpers so both
// dispatchers apply the same closed/core/full release transformations.
function entryRouteGate(env,c,entryRoute){
 if(entryRoute&&!entryEnabled(env,c))deny(404,'not_found');
}
async function entryLookupGate(c,s,entryRoute,body,developerOnly){
 if(entryRoute?.name==='lookup'&&['profile','rank'].includes(body.kind)){if(!c.developerEnabled||!await developerAuthorized(c.db,s.sub,s.memberBinding))deny(403,'forbidden');developerOnly=true;}
 return developerOnly;
}
const entryTitleOptions=(env,c)=>({entryTitlesEnabled:entryEnabled(env,c)});
function entryUploadBeginDb(c,s,role,clock,requestProof){return entryExactSessionDb(c,s,role,clock,requestProof,false);}
function entryExactSessionDb(c,s,role,clock,requestProof,pdfRead){
 let first=true;
 if(!requestProof||!s.entryPostProof||!c.longSessionEnabled||!c.membersEnabled||!(pdfRead?[0,1].includes(role):role===1)||typeof s.memberBinding!=='string'||!s.memberBinding||s.memberBinding==='!legacy')deny(403,'forbidden');
 const table=s.source==='liff'?'app_liff_sessions':s.source==='oidc'?'app_auth_sessions':deny(503,'unavailable');
 const query="SELECT CASE WHEN EXISTS(SELECT 1 FROM "+table+" a JOIN app_auth_browsers b ON b.browser_hash=a.browser_hash JOIN members m ON m.member_id=a.member_binding JOIN app_session_windows w ON w.browser_hash=a.browser_hash AND w.session_hash=a.session_hash WHERE a.session_hash=? AND a.browser_hash=? AND a.revoked_at IS NULL AND b.expires_at>? AND b.revoked_at IS NULL AND a.member_binding=? AND a.member_binding<>'!legacy' AND m.line_user_id=? AND m.active=1 AND m.is_admin=? AND w.source=? AND w.started_at<=? AND w.last_used_at<=? AND w.started_at+2592000>? AND w.last_used_at+604800>? AND a.subject_ciphertext=? AND a.csrf_hash=? AND w.subject_fingerprint=? AND w.started_at+2592000=?) THEN 1 ELSE json_extract('ENTRY_AUTH_CHANGED','$.ok') END AS authorized";
 return {prepare:sql=>c.db.prepare(sql),async batch(statements){
  const now=time(clock),pre=first;
  // Until D1 acknowledges the exact transaction, never re-dispatch a touch.
  first=false;
  const fence=pre?[prepareEntrySessionTouch(c,s,requestProof,role,now),stmt(c,"SELECT CASE WHEN changes()=1 THEN 1 ELSE json_extract('ENTRY_INITIAL_TOUCH','$.ok') END AS authorized")]:
    [stmt(c,query,s.sh,s.bh,now,s.memberBinding,s.sub,role,s.source,now,now,now,now,s.entryPostProof.ciphertext,requestProof.csrfHash,s.entryPostProof.fingerprint,s.entryPostProof.absoluteExpiry)];
  const out=await c.db.batch([...fence,...statements]);
  if(!Array.isArray(out)||out.length!==statements.length+fence.length||(pre?(out[0]?.success!==true||out[0]?.meta?.changes!==1||out[1]?.success!==true||out[1]?.results?.[0]?.authorized!==1):(out[0]?.success!==true||out[0]?.results?.[0]?.authorized!==1)))deny(503,'result_unknown');
  return out.slice(fence.length);
 }};
}
// Private, bounded envelope: four-byte big-endian metadata length, UTF-8
// JSON metadata (same existing actor/immutable version/hash/size), then PDF.
// This is never navigated or cached and contains no member identifier in HTTP headers.
const ENTRY_PDF_MEDIA='application/vnd.zs.entry-pdf';
function entryPdfBinaryResponse(value,s,entry,body){
 const d=value?.data,bytes=d?.fileBytes,member=entry.name==='list';
 if(value?.ok!==true||!(bytes instanceof Uint8Array)||d.version!==body.version||!Number.isSafeInteger(d.version)||d.version<1||!Number.isSafeInteger(d.sizeBytes)||d.sizeBytes!==bytes.byteLength||d.sizeBytes<1||d.sizeBytes>2097152||!(/^[a-f0-9]{64}$/.test(d.contentHash??''))||d.splitCount!=null||member&&d.actorMemberId!==s.memberBinding)deny(503,'unavailable');
 const meta=TE.encode(JSON.stringify({version:d.version,sizeBytes:d.sizeBytes,contentHash:d.contentHash,...(member?{actorMemberId:d.actorMemberId}:{})}));
 if(meta.length<1||meta.length>1024)deny(503,'unavailable');
 const header=new Uint8Array(4);new DataView(header.buffer).setUint32(0,meta.length);
 return new Response(new Blob([header,meta,bytes]),{status:200,headers:{...safe,'content-type':ENTRY_PDF_MEDIA,'vary':'Accept'}});
}
async function dispatchEntryBff(req,env,c,entry,isolatedBody,{fetchImpl,clock,waitUntil}){
 entryRouteGate(env,c,entry);
 if(env.APP_NATIVE_BUSINESS_ENABLED!=='true')deny(503,'unavailable');
 if(req.method!=='POST')deny(405,'method_not_allowed');
 requireApi(req,c,true);
 // Inspect only the two read-only routes to select the exact PDF optimization.
 // The original body limit, origin/CSRF, role, session, schema and file guards
 // still apply. Non-PDF list/document reads keep the ordinary auth path.
 const preRead=entry.name==='list'||entry.name==='document-read';
 let readBodyFirst,readBodyError;
 if(preRead)try{readBodyFirst=isolatedBody??await readBody(req,entry.bodyLimit);}catch(e){readBodyError=e;}
 const pdfRead=preRead&&!readBodyError&&((entry.name==='list'&&readBodyFirst?.mode==='public-document'&&readBodyFirst.kind==='guidance')||(entry.name==='document-read'&&readBodyFirst?.mode==='guidance-original')),
  requestProof=entry.developer?undefined:await entryRequestProof(req),deferTouch=(pdfRead||entry.name==='upload-begin'&&entry.admin)&&!entry.developer&&c.longSessionEnabled&&c.membersEnabled,
  s=await session(req,c,clock,true,false,requestProof,deferTouch);
 let developerOnly=false;
 if(entry.developer){if(!c.developerEnabled||!await developerAuthorized(c.db,s.sub,s.memberBinding))deny(403,'forbidden');developerOnly=true;}
 const role=await entryRole(c.db,s,entry,s.entryRoleObservation);
 if(readBodyError)throw readBodyError;
 const body=preRead?readBodyFirst:isolatedBody??await readBody(req,entry.bodyLimit);
 const entryPdfBinary=pdfRead&&req.headers.get('accept')===ENTRY_PDF_MEDIA;
 developerOnly=await entryLookupGate(c,s,entry,body,developerOnly);
 const value=await entry.run({
  entryPersonalAuthorized:developerOnly,entryPdfBinary,...entryTitleOptions(env,c),
  entryDutyEnabled:entryDutyIntegrated(env,c),retireLegacyTournamentWrites:entryDutyIntegrated(env,c),
  session:s,db:deferTouch&&!developerOnly?(pdfRead?entryExactSessionDb(c,s,role,clock,requestProof,true):entryUploadBeginDb(c,s,role,clock,requestProof)):entryRoleBoundDb(sessionBoundDb(c,s,clock,false,developerOnly),s,role),
  developerEnabled:c.developerEnabled,verifiedLineSubject:s.sub,body,auditHmacKey:c.auditKey,now:clock(),
  origin:c.origin,associationFetcher:fetchImpl,membersEnabled:c.membersEnabled,participationEnabled:c.participationEnabled,ledgerEnabled:c.ledgerEnabled,
  onEntryTournamentCommitted:entry.name==='tournament'?event=>{queueEntryMenuSync(env,{fetchImpl,clock,waitUntil});if(event?.affectedCount>0&&env.APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED==='true'){const task=sendFreeEntryNotice(env,event,{messagingReady,readQuota:readMessageQuota,issueToken:issueMessagingToken,fetchImpl,clock});if(typeof waitUntil==='function'){waitUntil(task);return;}return task;}}:undefined,
  onEntryCommitted:entry.name==='application'&&env.APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED==='true'?event=>{const task=sendFreeEntryNotice(env,event,{messagingReady,readQuota:readMessageQuota,issueToken:issueMessagingToken,fetchImpl,clock});if(typeof waitUntil==='function'){waitUntil(task);return;}return task;}:undefined
 });
 try{if(!deferTouch||developerOnly||!await verifyEntrySessionPost(c,s,requestProof,role,time(clock))){const after=await session(req,c,clock,true,false,requestProof);await entryRecheck(c.db,s,after,entry,role);if(developerOnly&&!await developerAuthorized(c.db,s.sub,s.memberBinding))deny(403,'forbidden');}}
 catch(e){if(entry.write)deny(503,'result_unknown');throw e;}
 return entryPdfBinary?entryPdfBinaryResponse(value,s,entry,body):json(200,value);
}

async function dispatchBusinessBff(req,env,c,path,isolatedBody,{fetchImpl,receiptFetchImpl,clock,waitUntil,legacyAssets,nrInitialAssetOverrides,buildInfo,miniMenu}){
  if(memberRoutes.has(path)&&!c.membersEnabled)deny(404,'not_found');
  if(participationRoutes.has(path)&&!c.participationEnabled)deny(404,'not_found');
  if([P+'developer/audit-members',P+'developer/audit-history'].includes(path)&&!c.developerEnabled)deny(404,'not_found');
  if(mySmashRoutes.has(path)&&!mySmashEnabled(env,c))deny(404,'not_found');
   if(mySmashStoreRoutes.has(path)&&(!mySmashEnabled(env,c)||env.APP_NATIVE_MY_SMASH_STORE_ENABLED!=='true'))deny(404,'not_found');
   if(path===P+'my-smash/image/read'&&env.APP_NATIVE_MY_SMASH_IMAGE_ENABLED!=='true')deny(404,'not_found');
   if(path===P+'my-smash/mark'&&env.APP_NATIVE_MY_SMASH_MARKS_ENABLED!=='true')deny(404,'not_found');
   if(path.startsWith(P+'my-smash/managed/')&&(env.APP_NATIVE_MY_SMASH_MANAGED_ENABLED!=='true'||env.APP_NATIVE_MY_SMASH_IMAGE_ENABLED!=='true'))deny(404,'not_found');
   if(mySmashWrites.has(path)&&env.APP_NATIVE_MY_SMASH_MUTATIONS_ENABLED!=='true')deny(404,'not_found');
   if(tournamentRoutes.has(path)&&!tournamentEnabled(env,c))deny(404,'not_found');
   const entryRoute=tournamentEntryRoutes.get(path);
   entryRouteGate(env,c,entryRoute);
  if(collectionRoutes.has(path)&&!c.collectionEnabled)deny(404,'not_found');
  if(ledgerRoutes.has(path)&&!c.ledgerEnabled)deny(404,'not_found');
  if(receiptRoutes.has(path)&&!c.receiptEnabled)deny(404,'not_found');
  if(path===P+'receipt/preflight'&&!receiptRecoveryStage(env,c))deny(404,'not_found');
  if(optionalReceiptPaths.has(path)&&!receiptOptionalStage(env,c)||path===P+'receipt/upload'&&receiptOptionalStage(env,c))deny(404,'not_found');
  if(path===P+'receipt/review-close'&&!receiptLegacyCloseStage(env,c))deny(404,'not_found');
  if(financeRecoveryPaths.has(path)&&!financeRecoveryStage(env,c))deny(404,'not_found');
  if(receiptManagementRoutes.has(path)&&env.APP_NATIVE_RECEIPT_MANAGEMENT_ENABLED!=='true')deny(404,'not_found');
  if(guestPaths.has(path)&&!c.guestShareEnabled)deny(404,'not_found');
  // Anonymous access exists only on the separately enabled, read-only token route.
  // A valid bearer link is required; no cookie, session, write or CORS grant.
  if(path===P+'match/guest'){
   if(env.APP_NATIVE_BUSINESS_ENABLED!=='true')deny(503,'unavailable');
   if(req.method!=='POST')deny(405,'method_not_allowed');
   requireApi(req,c,true);
   const body=await readBody(req,128);
   return json(200,await readMatchGuest({db:c.db,body,now:clock()}));
  }
  if(matchRoutes.has(path)&&!c.matchEnabled)deny(404,'not_found');
  const action=routes.get(path)||memberRoutes.get(path)||participationRoutes.get(path)||collectionRoutes.get(path)||ledgerRoutes.get(path)||matchRoutes.get(path)||receiptRoutes.get(path)||tournamentRoutes.get(path)||entryRoute?.run||mySmashRoutes.get(path)||mySmashStoreRoutes.get(path);
  if(!action)deny(404,'not_found');
  if(env.APP_NATIVE_BUSINESS_ENABLED!=='true')deny(503,'unavailable');
  if(req.method!=='POST')deny(405,'method_not_allowed');
  requireApi(req,c,true);
  const allowStatus=c.membersEnabled&&path===P+'member/status';
  const s=await session(req,c,clock,true,allowStatus);
  // NEW retired: preserve anonymous-auth behavior and legacy stored marks without accepting further writes.
  if(path===P+'my-smash/mark')deny(404,'not_found');
  const smashRoute=mySmashRoutes.has(path)||mySmashStoreRoutes.has(path),memberPublic=smashRoute&&mySmashMemberPublicEnabled(env);
  let developerOnly=c.developerEnabled&&(developerPaths.has(path)||receiptManagementRoutes.has(path)||mySmashAdminPaths.has(path)||env.APP_NATIVE_MY_SMASH_VALIDATION_ONLY==='true'&&!memberPublic&&smashRoute);
  if((path===P+'participant/view'||path===P+'attendance/schedule'||mySmashRoutes.has(path)||mySmashStoreRoutes.has(path))&&s.source!=='liff')deny(403,'forbidden');
  if(developerOnly&&!await developerAuthorized(c.db,s.sub,s.memberBinding))deny(403,'forbidden');
  if(financeRecoveryPaths.has(path)&&!await one(c,'SELECT member_id FROM members WHERE member_id=? AND line_user_id=? AND active=1 AND is_admin=1',s.memberBinding,s.sub))deny(403,'forbidden');
  // Authenticate and check the current role before accepting a large receipt.
  if(receiptRoutes.has(path)){
   const roleSql=path===P+'receipt/review-close'?'m.is_admin=1':"(m.is_admin=1 OR "+effectiveDutySql(c.pinAuthorityEnabled===true)+")";
   const m=await one(c,"SELECT m.member_id FROM members m WHERE m.line_user_id=? AND m.active=1 AND "+roleSql,s.sub);
   if(!m||m.member_id!==s.memberBinding)deny(403,'forbidden');
  }
  if(tournamentRoutes.has(path)&&!await one(c,'SELECT member_id FROM members WHERE member_id=? AND line_user_id=? AND active=1 AND is_admin=1',s.memberBinding,s.sub))deny(403,'forbidden');
  if(entryRoute?.developer){if(!c.developerEnabled||!await developerAuthorized(c.db,s.sub,s.memberBinding))deny(403,'forbidden');developerOnly=true;}
  const entryActorRole=entryRoute?await entryRole(c.db,s,entryRoute):null;
  const body=isolatedBody??await readBody(req,entryRoute?entryRoute.bodyLimit:[P+'receipt/upload',P+'receipt/optional-stage'].includes(path)?2050000:path===P+'tournament/change'?15000:path===P+'my-smash/titles'?16384:[P+'my-smash/profile',P+'my-smash/admin/change',P+'my-smash/managed/save'].includes(path)&&env.APP_NATIVE_MY_SMASH_IMAGE_ENABLED==='true'?225000:4096);
  if(entryRoute)developerOnly=await entryLookupGate(c,s,entryRoute,body,developerOnly);
  if(path===P+'visitor/modify'&&body.action==='adminDelete'){if(!c.developerEnabled||!await developerAuthorized(c.db,s.sub,s.memberBinding))deny(403,'forbidden');developerOnly=true;}
  if(path===P+'schedule/list'&&Object.keys(body).some(k=>k!=='month'))deny(400,'invalid_input');
  let store;
  if(c.receiptEnabled&&(receiptRoutes.has(path)||[P+'ledger/change',P+'schedule/delete-preview',P+'schedule/delete'].includes(path))){
   store=createReceiptGasStore({url:env.APP_NATIVE_RECEIPT_GAS_URL,key:env.APP_NATIVE_RECEIPT_GAS_KEY,fetcher:receiptFetchImpl,clock:()=>clock().getTime()});
  }
  // Retain the target subject only in memory before a withdrawal deletes it.
  // No external update until the authenticated, fenced business action succeeds.
  let menuSubject=null;
  if(menuReady(env)&&typeof waitUntil==='function'){
   try{
    if(path===P+'member/status'||path===P+'member/apply')menuSubject=s.sub;
    else if([P+'member/manage/decide',P+'member/manage/role',P+'member/manage/withdraw'].includes(path)){
     const admin=await one(c,'SELECT member_id FROM members WHERE line_user_id=? AND active=1 AND is_admin=1',s.sub);
     if(admin&&admin.member_id===s.memberBinding){
      const deciding=path.endsWith('/decide'),id=deciding?body.requestId:body.memberId;
      if(typeof id==='string'&&/^[A-Za-z0-9_-]{3,100}$/.test(id))menuSubject=(await one(c,deciding?'SELECT line_user_id FROM registration_requests WHERE request_id=?':'SELECT line_user_id FROM members WHERE member_id=?',id))?.line_user_id||null;
     }
    }
   }catch{}
  }
  // The existing native adapters recheck live D1 membership, and writes include
  // current admin + setup state in their transaction SQL. No client role/subject.
  const groupTarget=path===P+'member/manage/list'&&notificationEnabled(env)?await notificationGroupTarget(env,c.db):null;
  const value=await action({entryPersonalAuthorized:developerOnly,...entryTitleOptions(env,c),entryDutyEnabled:entryDutyIntegrated(env,c),retireLegacyTournamentWrites:entryDutyIntegrated(env,c),mySmashAutoInitEnabled:mySmashAutoInitEnabled(env,c),session:smashRoute?{...s,mySmashMemberPublic:memberPublic}:s,mySmashStoreEnabled:env.APP_NATIVE_MY_SMASH_STORE_ENABLED==='true',mySmashMutationsEnabled:mySmashEnabled(env,c)&&env.APP_NATIVE_MY_SMASH_STORE_ENABLED==='true'&&env.APP_NATIVE_MY_SMASH_MUTATIONS_ENABLED==='true',mySmashImageEnabled:env.APP_NATIVE_MY_SMASH_IMAGE_ENABLED==='true',mySmashManagedEnabled:env.APP_NATIVE_MY_SMASH_MANAGED_ENABLED==='true'&&env.APP_NATIVE_MY_SMASH_IMAGE_ENABLED==='true',mySmashNrRefreshAssets:(path===P+'my-smash/admin/read'||path===P+'my-smash/admin/change'&&body?.action==='nrCatalogRefresh')&&c.developerEnabled&&memberPublic&&env.APP_NATIVE_MY_SMASH_NR_REFRESH_ENABLED==='true'?(nrInitialAssetOverrides&&Object.keys(nrInitialAssetOverrides).length?{...legacyAssets,...nrInitialAssetOverrides}:legacyAssets):null,mySmashMarksEnabled:false,mySmashSamplesEnabled:mySmashSamplesEnabled(env),mySmashValidationOnly:env.APP_NATIVE_MY_SMASH_VALIDATION_ONLY==='true',db:entryRoute?entryRoleBoundDb(sessionBoundDb(c,s,clock,allowStatus,developerOnly),s,entryActorRole):sessionBoundDb(c,s,clock,allowStatus,developerOnly),developerEnabled:c.developerEnabled,lastAccessEnabled:path===P+'developer/audit-members'&&lastAccessEnabled(env),notificationEnabled:notificationEnabled(env),notificationGroupConfigured:!!groupTarget,notificationSendEnabled:notificationSendEnabled(env)||!!groupTarget&&notificationFollowSendEnabled(env),applicationNotificationSendEnabled:applicationNotificationSendEnabled(env),entryProfilesEnabled:path===P+'member/manage/list'&&entryEnabled(env,c),lineFriendshipScope:path===P+'member/manage/list'&&memberFriendshipEnabled(env,c)?{key:c.auditKey,bot:env.APP_NATIVE_MESSAGING_BOT_ID,linkState:friendshipLinkState(env)}:null,verifiedLineSubject:s.sub,body:path===P+'receipt/lookup'&&receiptOptionalStage(env,c)?{...body,readOnly:true}:body,auditHmacKey:c.auditKey,now:clock(),...(optionalReceiptPaths.has(path)?{receiptOptionalEnabled:true,clock:()=>clock().getTime()}:{}),origin:c.origin,associationFetcher:fetchImpl,membersEnabled:c.membersEnabled,participationEnabled:c.participationEnabled,ledgerEnabled:c.ledgerEnabled,store,receiptRecoveryDiagnostics:receiptRecoveryStage(env,c),receiptLegacyCloseEnabled:receiptLegacyCloseStage(env,c),financeRecoveryEnabled:financeRecoveryStage(env,c),receiptRecoveryV2:receiptRecoveryStage(env,c)&&env.APP_NATIVE_RECEIPT_RECOVERY_V2==='true',onEntryTournamentCommitted:entryRoute?.name==='tournament'?event=>{queueEntryMenuSync(env,{fetchImpl,clock,waitUntil});if(event?.affectedCount>0&&env.APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED==='true'){const task=sendFreeEntryNotice(env,event,{messagingReady,readQuota:readMessageQuota,issueToken:issueMessagingToken,fetchImpl,clock});if(typeof waitUntil==='function'){waitUntil(task);return;}return task;}}:undefined,onEntryCommitted:entryRoute?.name==='application'&&env.APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED==='true'?event=>{const task=sendFreeEntryNotice(env,event,{messagingReady,readQuota:readMessageQuota,issueToken:issueMessagingToken,fetchImpl,clock});if(typeof waitUntil==='function'){waitUntil(task);return;}return task;}:undefined,onMemberCommitted:path===P+'member/apply'&&notificationEnabled(env)?notice=>{const task=sendMemberApplicationNotification(env,notice,{fetchImpl,clock});if(typeof waitUntil==='function'){waitUntil(task);return;}return task;}:undefined,onVisitorCommitted:[P+'visitor/request',P+'visitor/decide'].includes(path)?notice=>sendVisitorNotification(env,notice,{fetchImpl,deliver:notificationEnabled(env)?delivery=>sendCommittedBusinessNotice(env,{...notice,kind:notice.kind==='request'?'visitor':'decision'},delivery,{fetchImpl,clock}):undefined}):undefined});
  if(menuSubject&&value?.ok===true)queueRichMenu(env,menuSubject,{fetchImpl,waitUntil});
  // Recheck session before returning reads and receipts, including replay results.
  try{const after=await session(req,c,clock,true,allowStatus);if(entryRoute)await entryRecheck(c.db,s,after,entryRoute,entryActorRole);if(path===P+'member/manage/list'&&(entryEnabled(env,c)||memberFriendshipEnabled(env,c)))await entryRole(c.db,after,{admin:true});if(developerOnly&&!await developerAuthorized(c.db,s.sub,s.memberBinding))deny(403,'forbidden');if((tournamentRoutes.has(path)||path===P+'receipt/review-close'||path===P+'parking/list'||path===P+'parking/lookup'||path===P+'parking/change'||financeRecoveryPaths.has(path))&&!await one(c,'SELECT member_id FROM members WHERE member_id=? AND line_user_id=? AND active=1 AND is_admin=1',s.memberBinding,s.sub))deny(403,'forbidden');}catch(e){
   // A business write might already be committed; never signal a safe resend.
   if(entryRoute?.write||mySmashWrites.has(path)||(path===P+'tournament/change'||path===P+'tournament/lookup'&&body.cancel===true)||memberWrites.has(path)||participationWrites.has(path)||collectionWrites.has(path)||path===P+'ledger/change'||path===P+'receipt/upload'||optionalReceiptPaths.has(path)||path===P+'receipt/review-close'||path===P+'finance/recovery-close'||path===P+'receipt/lookup'&&receiptRecoveryStage(env,c)&&env.APP_NATIVE_RECEIPT_RECOVERY_V2==='true'||receiptManagementWrites.has(path)||matchWrites.has(path)||[P+'schedule/add',P+'schedule/confirm',P+'schedule/edit',P+'schedule/delete',P+'schedule/participation-lock'].includes(path))deny(503,'result_unknown');
   throw e;
  }
  return json(200,value);
}

/** Minimal login/status shell, not the operational UI. No membership or amount
 * registration is possible here. The API can run with business routes OFF.
 */
export async function handleAppNativeWorker(req,env,options={}){
 const url=new URL(req.url);
 // Keep the original request for authentication; normalize only page routing.
 if(!PRODUCTION_NORMAL_RUNTIME&&req.method==='GET'&&url.search&&options.miniMenu?.menuEnabled(env,url.origin)){
  const search=options.miniMenu.menuHistorySearch?.(url);
  if(typeof search==='string')url.search=search;
 }

 if(url.pathname===MENU_ROOT||url.pathname.startsWith(MENU_ROOT+'/')){
  const miniMenu=options.miniMenu;
  try{
   const c=config(env,req),clock=options.clock||(()=>new Date());
   if(PRODUCTION_NORMAL_RUNTIME||!miniMenu?.menuEnabled(env,c.origin)||!c.liffId||!c.membersEnabled||req.method!=='GET')deny(404,'not_found');
   const asset={
    [MENU_ROOT]:['miniapp-menu.html','text/html'],
    [MENU_ROOT+'/menu.css']:['miniapp-menu.css','text/css'],
    [MENU_ROOT+'/menu.js']:['miniapp-menu.js','text/javascript'],
    [MENU_ROOT+'/logo.webp']:['miniapp-menu-logo.webp','image/webp'],
    [MENU_ROOT+'/reward-profile.svg']:['miniapp-reward-profile.svg','image/svg+xml'],
    [MENU_ROOT+'/reward-gacha.svg']:['miniapp-reward-gacha.svg','image/svg+xml']
   }[url.pathname];
   if(!asset||url.search&&url.pathname!==MENU_ROOT||!miniMenu.assets?.[asset[0]])deny(404,'not_found');
   const data=miniMenu.assets[asset[0]];
   const headers={...safe,'content-type':asset[1]+(asset[1]==='image/webp'?'':'; charset=utf-8'),'x-robots-tag':'noindex, nofollow','content-security-policy':"default-src 'none'; script-src 'self' https://static.line-scdn.net; style-src 'self'; connect-src 'self' https://api.line.me https://access.line.me https://liff.line.me https://miniapp.line.me; img-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"};
   return new Response(asset[1]==='image/webp'?Uint8Array.from(atob(data),c=>c.charCodeAt(0)):data,{headers:{...headers,...(url.pathname===MENU_ROOT?{'referrer-policy':'same-origin'}:{})}});
  }catch(e){return json(e?.status===401?401:e?.status===403?403:404,{ok:false,error:e?.status===401?'unauthorized':e?.status===403?'forbidden':'not_found'});}
 }
 if(url.pathname===CB){
  const result=await handleAppNativeBff(req,env,options);
  if(result.status===303)return result;
  // Never reflect callback query, provider descriptions, tokens or subjects.
  let code;try{code=(await result.json()).error;}catch{}
  const messages={
   callback_format:'認証結果の形式を確認できませんでした。',
   callback_state:'認証の開始情報を確認できませんでした。',
   authentication_state_changed:'認証の有効期限が切れたか、既に処理されています。',
   unauthorized:'認証情報を確認できませんでした。',
   line_access_denied:'LINEの認証・同意が取り消されました。',
   line_login_required:'LINEの自動ログインが完了しませんでした。',
   line_authorization_failed:'LINEが認証要求を受け付けませんでした。',
   line_token_failed:'LINEの認可コードを確認できませんでした。',
   line_identity_failed:'LINEの本人情報を確認できませんでした。'
  };
  const safeCode=Object.hasOwn(messages,code)?code:'unavailable';
  const message=messages[safeCode]||'認証処理を完了できませんでした。';
  const html='<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LINE本人認証エラー</title><body><main><h1>全力☆スマッシュ</h1><p role="alert">'+message+'</p><p>確認コード：'+safeCode+'</p><p>前のURLは再利用せず、認証画面から新しくログインしてください。</p><p><a href="/d1-app/">認証画面へ戻る</a></p></main></body></html>';
  return new Response(html,{status:result.status,headers:{...safe,'content-type':'text/html; charset=utf-8'}});
 }
 if(url.pathname==='/d1-app/liff/'){
  try{
   const c=config(env,req);
   if(!c.liffId||env.ZS_APP_STAGE_SCHEDULE_UI!=='true'||env.APP_NATIVE_BUSINESS_ENABLED!=='true'||req.method!=='GET'||url.search.length>16384)deny(404,'not_found');
   const n=random();
   // Only a fixed destination may be selected, after the existing LIFF exchange.
   // No caller-supplied URL, identity, role or permission is ever accepted.
   const entries={management:'/d1-app/liff/live.html',...(roleScreenLiffId(env)?{roleSwitch:'/d1-app/liff/role-switch.html'}:{}),...(c.participationEnabled?Object.fromEntries(Object.keys(directMenuScreens).map(k=>[k,'/d1-app/liff/live.html?screen='+k])):{}),...(c.membersEnabled?{registration:'/d1-app/liff/registration.html',access:'/d1-app/liff/access.html',scheduleMaster:'/d1-app/liff/schedule-master.html'}:{}),...(c.participationEnabled?{attendance:'/d1-app/liff/attendance.html',visitor:'/d1-app/liff/visitor.html',visitorAdmin:'/d1-app/liff/visitor-admin.html',participants:'/d1-app/liff/participants.html'}:{}),...(c.matchEnabled?{match:'/d1-app/liff/match-view.html',matchManage:'/d1-app/liff/match.html?from=line',matchManageMenu:'/d1-app/liff/match.html'}:{}),...(mySmashEnabled(env,c)?{mySmash:'/d1-app/liff/my-smash.html',...(env.APP_NATIVE_MY_SMASH_STORE_ENABLED==='true'?{mySmashGacha:'/d1-app/liff/my-smash-gacha.html'}:{})}: {})};
   // No URL rewriting before liff.init; no raw tokens in HTML, storage or logs.
   const html='<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>全力☆スマッシュ アプリケーション</title><style nonce="'+n+'">body{font-family:system-ui,sans-serif;margin:16px;color:#182334}#status{padding:12px;background:#eef4ff;border:1px solid #9dbdf0;border-radius:6px}#status.error{background:#feecec;border-color:#dc8686}.spin{display:inline-block;width:12px;height:12px;border:2px solid #a8c4ec;border-top-color:#1767c4;border-radius:50%;animation:spin 1s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}</style><main><h1>全力☆スマッシュ</h1><p id="status" role="status"><span class="spin"></span> LINE本人認証を確認しています…</p></main><script src="https://static.line-scdn.net/liff/edge/2/sdk.js"></script><script nonce="'+n+'">(async()=>{const status=document.getElementById("status");const post=async(p,body)=>{const r=await fetch("/d1-app/v1/auth/liff/"+p,{method:"POST",credentials:"same-origin",cache:"no-store",redirect:"error",headers:{"x-zs-request":"1","content-type":"application/json"},signal:AbortSignal.timeout(15000),body:JSON.stringify(body)});if(!r.ok)throw Error();const j=await r.json();if(j.ok!==true)throw Error();return j.data;};try{if(!window.liff)throw Error();let timer;try{await Promise.race([liff.init({liffId:'+JSON.stringify(c.liffId)+',withLoginOnExternalBrowser:true}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error()),15000);})]);}finally{clearTimeout(timer);}if(!liff.isLoggedIn())throw Error();const idToken=liff.getIDToken(),accessToken=liff.getAccessToken();if(!idToken||!accessToken)throw Error();const c=await post("challenge",{});await post("exchange",{challenge:c.challenge,idToken,accessToken});const entryTarget=('+entryLaunchTarget.toString()+')(location.search,'+JSON.stringify(entryEnabled(env,c))+');if(entryTarget){location.replace(entryTarget);return;}const q=new URLSearchParams(location.search),values=q.getAll("entry"),states=q.getAll("liff.state"),routes='+JSON.stringify(entries)+';let entry="",practice="";if(values.length===1&&states.length===0){entry=values[0];if(q.getAll("practiceId").length===1)practice=q.get("practiceId");}else if(values.length===0&&states.length===1){const state=states[0];if(state.startsWith("?")||state.startsWith("/?")){const p=new URLSearchParams(state.slice(state.indexOf("?")+1));if(p.getAll("entry").length===1&&[...p.keys()].every(k=>k==="entry"||k==="practiceId")&&p.getAll("practiceId").length<=1){entry=p.get("entry");practice=p.get("practiceId")||"";if(practice&&entry!=="visitorAdmin"&&entry!=="attendance")entry="";}}}const target=Object.hasOwn(routes,entry)?routes[entry]:routes.management;location.replace(target+((entry==="visitorAdmin"&&/^[A-Za-z0-9_-]{3,100}$/.test(practice)||entry==="attendance"&&/^PR-[A-Za-z0-9_-]{8,96}$/.test(practice))&&Object.hasOwn(routes,entry)?"?practiceId="+encodeURIComponent(practice):""));}catch{status.className="error";status.textContent="❌ LINE本人認証を確認できませんでした。LINEから開き直してください。";}})();</script></html>';
   return new Response(html,{headers:{...safe,'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'none'; script-src 'nonce-"+n+"' https://static.line-scdn.net; style-src 'nonce-"+n+"'; connect-src 'self' https://api.line.me https://access.line.me https://liff.line.me https://static.line-scdn.net; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}});
  }catch{return json(404,{ok:false,error:'not_found'});}
 }
 if(['/d1-app/liff/role-switch.html','/d1-app/liff/role-switch-close.html'].includes(url.pathname)){
  const closing=url.pathname.endsWith('-close.html');
  try{
   const c=config(env,req),id=roleScreenLiffId(env),clock=options.clock||(()=>new Date());
   if(!id||id!==c.liffId||env.APP_NATIVE_BUSINESS_ENABLED!=='true'||req.method!=='GET'||url.search)deny(404,'not_found');
   if(!closing){const s=await session(req,c,clock,false);if(s.source!=='liff'||!s.memberBinding)deny(401,'unauthorized');}
   const n=random(),html=closing?renderDeveloperRoleClose(n,id):renderDeveloperRoleScreen(n,!PRODUCTION_NORMAL_RUNTIME&&options.miniMenu?.menuEnabled(env,c.origin)===true);
   return new Response(html,{headers:{...safe,'content-type':'text/html; charset=utf-8','x-robots-tag':'noindex, nofollow','content-security-policy':"default-src 'none'; script-src 'self' 'nonce-"+n+"'"+(closing?" https://static.line-scdn.net":"")+"; style-src 'self'; connect-src 'self'"+(closing?" https://api.line.me https://access.line.me https://liff.line.me https://static.line-scdn.net":"")+"; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
  }catch(e){if(!closing&&e?.status===401)return redirect('/d1-app/liff/?entry=roleSwitch');return json(e?.status===403?403:404,{ok:false,error:e?.status===403?'forbidden':'not_found'});}
 }
 if(['/d1-app/live.html','/d1-app/liff/live.html','/d1-app/liff/access.html'].includes(url.pathname)){
  const noticeAccess=url.pathname==='/d1-app/liff/access.html',liffPage=noticeAccess||url.pathname==='/d1-app/liff/live.html';
  const screen=url.pathname==='/d1-app/liff/live.html'&&url.searchParams.getAll('screen').length===1&&[...url.searchParams.keys()].length===1&&Object.hasOwn(directMenuScreens,url.searchParams.get('screen'))?url.searchParams.get('screen'):null;
  try{
   const c=config(env,req);
   if((liffPage&&!c.liffId)||env.ZS_APP_STAGE_SCHEDULE_UI!=='true'||env.APP_NATIVE_BUSINESS_ENABLED!=='true'||req.method!=='GET'||url.search&&!screen||!options.legacyAssets?.['live.html'])deny(404,'not_found');
   const s=await session(req,c,options.clock||(()=>new Date()),false);
   if(liffPage&&s.source!=='liff')deny(401,'unauthorized');
   const m=await one(c,'SELECT active,is_admin FROM members WHERE line_user_id=?',s.sub);
   if(noticeAccess&&(!c.membersEnabled||m?.active!==1||m.is_admin!==1))deny(403,'forbidden');
   if(m?.active!==1||(!c.participationEnabled&&m?.is_admin!==1)){if(c.membersEnabled&&liffPage)return redirect('/d1-app/liff/registration.html');deny(403,'forbidden');}
   if(screen){const role=await one(c,'SELECT m.member_id,m.active,m.is_admin,CASE WHEN '+effectiveDutySql(c.pinAuthorityEnabled===true)+' THEN 1 ELSE 0 END AS duty FROM members m WHERE m.line_user_id=?',s.sub);if(!c.participationEnabled||role?.active!==1||role.member_id!==s.memberBinding||!(role.is_admin===1||role.duty===1)||['tournament','adminManagement'].includes(screen)&&role.is_admin!==1||screen==='tournament'&&!tournamentEnabled(env,c)||['cash','ledger','reimbursement'].includes(screen)&&!c.collectionEnabled||['ledger','reimbursement'].includes(screen)&&!c.ledgerEnabled)deny(403,'forbidden');}
   if(screen==='tournament'&&entryDutyIntegrated(env,c))return redirect('/d1-app/liff/tournament-entry.html?view=manage&returnTo=management');
   const shareLiff=liffPage&&s.source==='liff'&&m?.is_admin===1&&c.liffId;
   let html=liffPage?options.legacyAssets['live.html'].replaceAll('href="/d1-app/"','href="/d1-app/liff/"').replace('<body','<body data-liff-id="'+(shareLiff?c.liffId:'')+'"'):options.legacyAssets['live.html'];
   if(liffPage&&m.is_admin===1&&entryEnabled(env,c))html=entryManagementHtml(html);
   return new Response(noticeAccess?html.replace('<body','<body data-notice-access="true"'):screen?html.replace('<body','<body data-native-menu-screen="'+screen+'"'):html,{headers:{...safe,'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'none'; script-src 'self'"+(shareLiff?" https://static.line-scdn.net":"")+"; style-src 'self' 'unsafe-inline'; connect-src 'self'"+(shareLiff?" https://api.line.me https://access.line.me https://liff.line.me https://static.line-scdn.net":"")+"; img-src 'self' data: blob:; worker-src 'self'; font-src 'self' blob: data:; frame-src blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}});
  }catch(e){if(e?.status===401)return redirect(noticeAccess?'/d1-app/liff/?entry=access':screen?'/d1-app/liff/?entry='+screen:liffPage?'/d1-app/liff/':'/d1-app/');return json(e?.status===403?403:404,{ok:false,error:e?.status===403?'forbidden':'not_found'});}
 }
 if(url.pathname==='/d1-app/guest.html'){
  try{
   const c=config(env,req);
   if(!c.guestShareEnabled||env.APP_NATIVE_BUSINESS_ENABLED!=='true'||req.method!=='GET'||url.search||!options.legacyAssets?.['guest.html'])deny(404,'not_found');
   return new Response(options.legacyAssets['guest.html'],{headers:{...safe,'content-type':'text/html; charset=utf-8','x-robots-tag':'noindex, nofollow','content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
  }catch{return json(404,{ok:false,error:'not_found'});}
 }
 if(url.pathname==='/d1-app/liff/participants-tall.html'){
  try{
   const c=config(env,req),id=participantTallId(env);
   if(!id||!c.liffId||!c.participationEnabled||!c.longSessionEnabled||env.APP_NATIVE_BUSINESS_ENABLED!=='true'||req.method!=='GET'||url.search.length>16384||!options.legacyAssets?.['participants-tall.html'])deny(404,'not_found');
   // The public shell contains no participant information. Preserve the LINE
   // redirect parameters until SDK init. The only data route is authenticated.
   return new Response(options.legacyAssets['participants-tall.html'].replace('data-liff-id=""','data-liff-id="'+id+'"'),{headers:{...safe,'content-type':'text/html; charset=utf-8','x-robots-tag':'noindex, nofollow','content-security-policy':"default-src 'none'; script-src 'self' https://static.line-scdn.net; style-src 'self'; connect-src 'self' https://api.line.me https://access.line.me https://liff.line.me https://static.line-scdn.net; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
  }catch{return json(404,{ok:false,error:'not_found'});}
 }
 if(url.pathname==='/d1-app/liff/participants.html'){
  try{
   const c=config(env,req);
   if(!c.participationEnabled||!c.liffId||env.APP_NATIVE_BUSINESS_ENABLED!=='true'||req.method!=='GET'||url.search||!options.legacyAssets?.['participants.html'])deny(404,'not_found');
   const s=await session(req,c,options.clock||(()=>new Date()),false);
   if(s.source!=='liff')deny(401,'unauthorized');
   const m=await one(c,'SELECT active FROM members WHERE line_user_id=?',s.sub);
   if(m?.active!==1)deny(403,'forbidden');
   return new Response(options.legacyAssets['participants.html'].replace('data-liff-id=""','data-liff-id="'+c.liffId+'"'),{headers:{...safe,'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'none'; script-src 'self' https://static.line-scdn.net; style-src 'self'; connect-src 'self' https://api.line.me https://access.line.me https://liff.line.me https://static.line-scdn.net; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}});
  }catch(e){if(e?.status===401)return redirect('/d1-app/liff/?entry=participants');return json(e?.status===403?403:404,{ok:false,error:e?.status===403?'forbidden':'not_found'});}
 }
 const sampleAsset=/^\/d1-app\/liff\/smash-sample-managed-(S-[a-f0-9]{16})\.jpg$/.exec(url.pathname);
 if(sampleAsset){try{const c=config(env,req),clock=options.clock||(()=>new Date());if(req.method!=='GET'||url.search||!c.liffId||!mySmashEnabled(env,c)||!mySmashSamplesEnabled(env))deny(404,'not_found');const s=await session(req,c,clock,false);if(s.source!=='liff')deny(403,'forbidden');const memberPublic=mySmashMemberPublicEnabled(env),developerOnly=env.APP_NATIVE_MY_SMASH_VALIDATION_ONLY==='true'&&!memberPublic;if(developerOnly&&!await developerAuthorized(c.db,s.sub,s.memberBinding))deny(403,'forbidden');const bytes=await readSampleImage(sessionBoundDb(c,s,clock,false,developerOnly),{...s,mySmashMemberPublic:memberPublic},sampleAsset[1]);return new Response(bytes,{headers:{'content-type':'image/jpeg','cache-control':'private, no-store','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin','referrer-policy':'no-referrer'}});}catch(e){const status=e?.status===401?401:e?.status===403||e?.code==='forbidden'?403:404;return json(status,{ok:false,error:status===401?'unauthorized':status===403?'forbidden':'not_found'});}}
 if(['/d1-app/liff/my-smash.html','/d1-app/liff/my-smash-gacha.html'].includes(url.pathname)){
  const gacha=url.pathname==='/d1-app/liff/my-smash-gacha.html',asset=gacha?'my-smash-gacha.html':'my-smash.html';
  try{
   const c=config(env,req),clock=options.clock||(()=>new Date());
   if(!mySmashEnabled(env,c)||!c.liffId||env.APP_NATIVE_BUSINESS_ENABLED!=='true'||req.method!=='GET'||url.search||gacha&&env.APP_NATIVE_MY_SMASH_STORE_ENABLED!=='true'||!options.legacyAssets?.[asset])deny(404,'not_found');
   const s=await session(req,c,clock,false);
   if(s.source!=='liff')deny(401,'unauthorized');
   // Reset a completed or stale five-tap entry even when publication was revoked.
   if(!gacha&&menuReady(env))queueRichMenu(env,s.sub,{fetchImpl:options.fetchImpl||fetch,waitUntil:options.waitUntil});
   const memberPublic=mySmashMemberPublicEnabled(env),developerOnly=env.APP_NATIVE_MY_SMASH_VALIDATION_ONLY==='true'&&!memberPublic;
   if(developerOnly&&!await developerAuthorized(c.db,s.sub,s.memberBinding))deny(403,'forbidden');
   await assertMySmashAccess(sessionBoundDb(c,s,clock,false,developerOnly),{...s,mySmashMemberPublic:memberPublic});
   const storeEnabled=env.APP_NATIVE_MY_SMASH_STORE_ENABLED==='true',adminEnabled=gacha&&storeEnabled&&await developerAuthorized(c.db,s.sub,s.memberBinding),managedEnabled=gacha&&storeEnabled&&env.APP_NATIVE_MY_SMASH_MANAGED_ENABLED==='true'&&env.APP_NATIVE_MY_SMASH_IMAGE_ENABLED==='true',urEnabled=managedEnabled&&!!await one(c,'SELECT member_id FROM members WHERE member_id=? AND line_user_id=? AND active=1 AND is_admin=1',s.memberBinding,s.sub);
   let smashHtml=options.legacyAssets[asset];
   // These two scripts already return immediately without the server-projected developer flag. Omit their requests, not the authorization checks or UR editor.
   if(gacha&&!adminEnabled)smashHtml=smashHtml.replace(/<script src="d1-my-smash-(?:admin-inventory|admin)\.js(?:\?v=[^"<>]*)?" defer><\/script>/g,'');
   if(!gacha)smashHtml=smashHtml.replace('data-liff-id=""','data-liff-id="'+c.liffId+'"');
   return new Response((!gacha&&storeEnabled?smashHtml.replace('id="smashMenu" class="smash-card" hidden','id="smashMenu" class="smash-card"'):smashHtml).replace('data-smash-auto-init="false"','data-smash-auto-init="'+(gacha&&mySmashAutoInitEnabled(env,c)?'true':'false')+'"').replace('data-smash-store="false"','data-smash-store="'+(storeEnabled?'true':'false')+'"').replace('data-smash-admin="false"','data-smash-admin="'+(adminEnabled?'true':'false')+'"').replace('data-smash-managed="false"','data-smash-managed="'+(managedEnabled?'true':'false')+'"') .replace('data-smash-samples="false"','data-smash-samples="'+(gacha&&mySmashSamplesEnabled(env)?'true':'false')+'"').replace('data-smash-ur="false"','data-smash-ur="'+(urEnabled?'true':'false')+'"').replace('data-smash-write="false"','data-smash-write="'+(storeEnabled&&env.APP_NATIVE_MY_SMASH_MUTATIONS_ENABLED==='true'?'true':'false')+'"').replace('data-smash-image="false"','data-smash-image="'+(gacha&&storeEnabled&&env.APP_NATIVE_MY_SMASH_IMAGE_ENABLED==='true'?'true':'false')+'"') .replace('data-smash-validation="false"','data-smash-validation="'+(env.APP_NATIVE_MY_SMASH_VALIDATION_ONLY==='true'?'true':'false')+'"').replace('data-smash-marks="false"','data-smash-marks="'+(gacha&&storeEnabled&&env.APP_NATIVE_MY_SMASH_MARKS_ENABLED==='true'?'true':'false')+'"'),{headers:{...safe,'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'none'; script-src 'self' https://static.line-scdn.net; style-src 'self'; connect-src 'self' https://api.line.me https://access.line.me https://liff.line.me https://static.line-scdn.net; img-src 'self' data:; "+(gacha?"media-src data:; ":"")+"frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
  }catch(e){if(e?.status===401)return redirect('/d1-app/liff/?entry='+(gacha?'mySmashGacha':'mySmash'));const denied=e?.status===403||e?.code==='forbidden';return json(denied?403:404,{ok:false,error:denied?'forbidden':'not_found'});}
 }
 if(url.pathname==='/d1-app/liff/attendance.html'){
  const focus=url.searchParams.get('practiceId')||'',validFocus=/^PR-[A-Za-z0-9_-]{8,96}$/.test(focus)&&url.searchParams.getAll('practiceId').length===1&&[...url.searchParams.keys()].length===1;
  try{
   const c=config(env,req);
   if(!c.participationEnabled||!c.liffId||env.APP_NATIVE_BUSINESS_ENABLED!=='true'||req.method!=='GET'||url.search&&!validFocus||!options.legacyAssets?.['attendance.html'])deny(404,'not_found');
   const s=await session(req,c,options.clock||(()=>new Date()),false);
   if(s.source!=='liff')deny(401,'unauthorized');
   const m=await one(c,'SELECT active FROM members WHERE line_user_id=?',s.sub);
   if(m?.active!==1){if(c.membersEnabled)return redirect('/d1-app/liff/registration.html');deny(403,'forbidden');}
   return new Response(options.legacyAssets['attendance.html'].replace('data-liff-id=""','data-liff-id="'+c.liffId+'"'),{headers:{...safe,'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'none'; script-src 'self' https://static.line-scdn.net; style-src 'self'; connect-src 'self' https://api.line.me https://access.line.me https://liff.line.me https://static.line-scdn.net; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}});
  }catch(e){if(e?.status===401)return redirect('/d1-app/liff/?entry=attendance'+(validFocus?'&practiceId='+encodeURIComponent(focus):''));return json(e?.status===403?403:404,{ok:false,error:e?.status===403?'forbidden':'not_found'});}
 }
 if(url.pathname==='/d1-app/liff/visitor.html'){
  try{
   const c=config(env,req);
   if(!c.participationEnabled||!c.liffId||env.APP_NATIVE_BUSINESS_ENABLED!=='true'||req.method!=='GET'||url.search||!options.legacyAssets?.['visitor.html'])deny(404,'not_found');
   const s=await session(req,c,options.clock||(()=>new Date()),false);
   if(s.source!=='liff')deny(401,'unauthorized');
   const m=await one(c,'SELECT active FROM members WHERE line_user_id=?',s.sub);
   if(m?.active!==1)deny(403,'forbidden');
   return new Response(options.legacyAssets['visitor.html'].replace('data-liff-id=""','data-liff-id="'+c.liffId+'"'),{headers:{...safe,'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'none'; script-src 'self' https://static.line-scdn.net; style-src 'self'; connect-src 'self' https://api.line.me https://access.line.me https://liff.line.me https://static.line-scdn.net; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}});
  }catch(e){if(e?.status===401)return redirect('/d1-app/liff/?entry=visitor');return json(e?.status===403?403:404,{ok:false,error:e?.status===403?'forbidden':'not_found'});}
 }
 if(url.pathname==='/d1-app/liff/visitor-admin.html'){
  try{
   const c=config(env,req);
   const practice=url.searchParams.get('practiceId')||'';
   if(!c.participationEnabled||!c.liffId||env.APP_NATIVE_BUSINESS_ENABLED!=='true'||req.method!=='GET'||(url.search&&(!/^[A-Za-z0-9_-]{3,100}$/.test(practice)||url.searchParams.getAll('practiceId').length!==1||[...url.searchParams.keys()].length!==1))||!options.legacyAssets?.['visitor-admin.html'])deny(404,'not_found');
   const s=await session(req,c,options.clock||(()=>new Date()),false);
   if(s.source!=='liff')deny(401,'unauthorized');
   const m=await one(c,'SELECT active,is_admin,member_id FROM members WHERE line_user_id=?',s.sub);
   if(m?.active!==1||m.is_admin!==1||m.member_id!==s.memberBinding)deny(403,'forbidden');
   return new Response(options.legacyAssets['visitor-admin.html'].replace('data-liff-id=""','data-liff-id="'+c.liffId+'" data-notice-practice="'+practice+'"'),{headers:{...safe,'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'none'; script-src 'self' https://static.line-scdn.net; style-src 'self'; connect-src 'self' https://api.line.me https://access.line.me https://liff.line.me https://static.line-scdn.net; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}});
  }catch(e){if(e?.status===401)return redirect('/d1-app/liff/?entry=visitorAdmin'+(/^[A-Za-z0-9_-]{3,100}$/.test(url.searchParams.get('practiceId')||'')&&url.searchParams.getAll('practiceId').length===1&&[...url.searchParams.keys()].length===1?'&practiceId='+encodeURIComponent(url.searchParams.get('practiceId')):''));return json(e?.status===403?403:404,{ok:false,error:e?.status===403?'forbidden':'not_found'});}
 }
 if(url.pathname==='/d1-app/liff/schedule-master.html'){
  try{
   const c=config(env,req);
   if(!c.membersEnabled||!c.liffId||env.APP_NATIVE_BUSINESS_ENABLED!=='true'||req.method!=='GET'||url.search||!options.legacyAssets?.['schedule-master.html'])deny(404,'not_found');
   const s=await session(req,c,options.clock||(()=>new Date()),false);
   if(s.source!=='liff')deny(401,'unauthorized');
   const m=await one(c,'SELECT active,is_admin,member_id FROM members WHERE line_user_id=?',s.sub);
   if(m?.active!==1||m.is_admin!==1||m.member_id!==s.memberBinding)deny(403,'forbidden');
   return new Response(options.legacyAssets['schedule-master.html'].replace('data-liff-id=""','data-liff-id="'+c.liffId+'"'),{headers:{...safe,'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'none'; script-src 'self' https://static.line-scdn.net; style-src 'self'; connect-src 'self' https://api.line.me https://access.line.me https://liff.line.me https://static.line-scdn.net; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}});
  }catch(e){if(e?.status===401)return redirect('/d1-app/liff/?entry=scheduleMaster');return json(e?.status===403?403:404,{ok:false,error:e?.status===403?'forbidden':'not_found'});}
 }
 if(['/d1-app/liff/match.html','/d1-app/liff/match-view.html'].includes(url.pathname)){
  const viewOnly=url.pathname.endsWith('/match-view.html'),asset=viewOnly?'match-view.html':'match.html';
  try{
   const c=config(env,req);
   if(!c.matchEnabled||!c.liffId||env.APP_NATIVE_BUSINESS_ENABLED!=='true'||req.method!=='GET'||(url.search&&(viewOnly||url.search!=='?from=line'))||!options.legacyAssets?.[asset])deny(404,'not_found');
   const s=await session(req,c,options.clock||(()=>new Date()),false);
   if(s.source!=='liff')deny(401,'unauthorized');
   const m=await one(c,'SELECT active FROM members WHERE line_user_id=?',s.sub);if(m?.active!==1)deny(403,'forbidden');
   if(!viewOnly){const manager=await one(c,"SELECT m.member_id FROM members m WHERE m.line_user_id=? AND m.active=1 AND (m.is_admin=1 OR "+effectiveDutySql(c.pinAuthorityEnabled===true)+")",s.sub);if(!manager||manager.member_id!==s.memberBinding)return redirect('/d1-app/liff/match-view.html');}
   return new Response(options.legacyAssets[asset],{headers:{...safe,'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'none'; script-src 'self' https://static.line-scdn.net; style-src 'self' 'unsafe-inline'; connect-src 'self' https://api.line.me https://access.line.me https://liff.line.me https://static.line-scdn.net; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}});
  }catch(e){if(e?.status===401)return redirect(viewOnly?'/d1-app/liff/?entry=match':url.search==='?from=line'?'/d1-app/liff/?entry=matchManage':'/d1-app/liff/?entry=matchManageMenu');return json(e?.status===403?403:404,{ok:false,error:e?.status===403?'forbidden':'not_found'});}
 }
 if(url.pathname==='/d1-app/liff/tournament-entry.html'){
  const selection=entryPageSelection(url.search);
  try{
   const c=config(env,req);
   if(!selection||!entryEnabled(env,c)||!c.liffId||env.APP_NATIVE_BUSINESS_ENABLED!=='true'||req.method!=='GET'||!options.legacyAssets?.['tournament-entry.html'])deny(404,'not_found');
   const s=await session(req,c,options.clock||(()=>new Date()),false);
   if(s.source!=='liff')deny(401,'unauthorized');
   const m=await one(c,'SELECT active,is_admin,member_id FROM members WHERE line_user_id=?',s.sub);
   if(m?.active!==1)return redirect(selection.registration);
   if(m.member_id!==s.memberBinding)deny(401,'unauthorized');
   if(selection.management&&m.is_admin!==1)deny(403,'forbidden');
   if(selection.profiles){if(m.is_admin!==1)deny(403,'forbidden');return redirect('/d1-app/liff/access.html');}
   const nonce=random();
   return new Response(entryPageHtml(options.legacyAssets['tournament-entry.html'],nonce,c.liffId),{headers:{...safe,'content-type':'text/html; charset=utf-8','x-robots-tag':'noindex, nofollow','content-security-policy':"default-src 'none'; script-src 'self' 'nonce-"+nonce+"' https://static.line-scdn.net; style-src 'self' 'nonce-"+nonce+"'; connect-src 'self' https://api.line.me https://access.line.me https://liff.line.me https://static.line-scdn.net; worker-src 'self'; font-src 'self' blob: data:; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
  }catch(e){if(e?.status===401&&selection)return redirect(selection.launch);return json(e?.status===403?403:404,{ok:false,error:e?.status===403?'forbidden':'not_found'});}
 }
 if(url.pathname==='/d1-app/liff/registration.html'){
  const entryReturn=entryRegistrationSelection(url.search);
  try{
   const c=config(env,req);
   if(!c.membersEnabled||!c.liffId||env.APP_NATIVE_BUSINESS_ENABLED!=='true'||req.method!=='GET'||(url.search&&(!entryReturn||!entryEnabled(env,c)))||!options.legacyAssets?.['registration.html'])deny(404,'not_found');
   const s=await session(req,c,options.clock||(()=>new Date()),false,true);
   if(s.source!=='liff')deny(401,'unauthorized');
   if(entryReturn){const m=await one(c,'SELECT member_id,active FROM members WHERE line_user_id=?',s.sub);if(m?.active===1)return redirect(m.member_id===s.memberBinding?entryReturn.path:entryReturn.launch);}
   return new Response(entryReturn?entryRegistrationHtml(options.legacyAssets['registration.html'],entryReturn):options.legacyAssets['registration.html'],{headers:{...safe,'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'none'; script-src 'self' https://static.line-scdn.net; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}});
  }catch(e){if(e?.status===401)return redirect(entryReturn?entryReturn.launch:'/d1-app/liff/');return json(404,{ok:false,error:'not_found'});}
 }
 if(url.pathname==='/d1-app/schedule/'){
  if(options.legacyAssets&&req.method==='GET'&&!url.search)return redirect('/d1-app/live.html');
  try{
   const c=config(env,req);
   if(env.ZS_APP_STAGE_SCHEDULE_UI!=='true'||env.APP_NATIVE_BUSINESS_ENABLED!=='true'||req.method!=='GET'||url.search)deny(404,'not_found');
   const s=await session(req,c,options.clock||(()=>new Date()),false);
   const m=await one(c,'SELECT active,is_admin FROM members WHERE line_user_id=?',s.sub);
   if(m?.active!==1||m?.is_admin!==1)deny(403,'forbidden');
   const nonce=random();return new Response(renderSchedulePage(nonce),{headers:{...safe,'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}});
  }catch(e){if(e?.status===401)return redirect('/d1-app/');return json(e?.status===403?403:404,{ok:false,error:e?.status===403?'forbidden':'not_found'});}
 }
 if(url.pathname==='/d1-app/setup/'){
  try{
   config(env,req);
   if(!setupEnabled(env)||env.ZS_APP_STAGE_AUTH_ONLY==='true'||req.method!=='GET'||url.search)deny(404,'not_found');
   const nonce=random();
   return new Response(renderSetupPage(nonce),{headers:{...safe,'content-type':'text/html; charset=utf-8',
    'content-security-policy':"default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}});
  }catch{return json(404,{ok:false,error:'not_found'});}
 }
 if(url.pathname!=='/d1-app/')return handleAppNativeBff(req,env,options);
 try{
  config(env,req);
  if(req.method!=='GET'||url.search)deny(404,'not_found');
  const nonce=random();
  const html='<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="zs-auth-revision" content="callback-v2"><meta name="zs-setup-preparation" content="identity-v1"><meta name="zs-setup-approval" content="approval-v1"><meta name="zs-stage-provision" content="deployment-v1"><meta name="zs-stage-schedule" content="master-v1"><title>全力☆スマッシュ LINE認証確認</title><style nonce="'+nonce+'">body{font-family:system-ui,sans-serif;margin:0;background:#f5f7fb;color:#182334}main{max-width:480px;margin:24px auto;padding:18px;background:white;border-radius:12px}h1{font-size:20px}p{line-height:1.6}a,button{margin-top:8px;display:block;width:100%;box-sizing:border-box;padding:12px;border:0;border-radius:6px;background:#1767c4;color:white;text-align:center;text-decoration:none;font-size:16px}[hidden]{display:none!important}#fingerprint,#approval{width:100%;box-sizing:border-box;padding:8px;font-size:14px}#status{padding:12px;border-radius:6px;background:#eef4ff;border:1px solid #9dbdf0}#status.ok{background:#e8f7eb;border-color:#8ac698}#status.error{background:#feecec;border-color:#dc8686}#status.warning{background:#fff4d7;border-color:#e4bf67}.spinner{display:inline-block;width:12px;height:12px;border:2px solid #a8c4ec;border-top-color:#1767c4;border-radius:50%;animation:spin 1s linear infinite;margin-right:6px}@keyframes spin{to{transform:rotate(360deg)}}</style></head><body><main><h1>全力☆スマッシュ</h1><p>LINE本人認証の確認</p><p id="status" role="status"><span class="spinner"></span>認証状態を確認しています…</p><a id="login" href="/d1-app/v1/auth/start" hidden>LINEでログイン</a><a id="browserLogin" href="/d1-app/v1/auth/start?mode=browser" hidden>自動ログインできない場合（ブラウザ認証）</a><section id="bootstrapIdentity" hidden><p>初期管理者登録準備用の本人識別コード（LINE IDそのものではありません）。登録を行う場合のみ、指定のGitHub Secretに設定してください。</p><input id="fingerprint" readonly aria-label="初期設定用本人識別コード"><button id="copyFingerprint">識別コードをコピー</button><p>初期設定の承認を受けた場合のみ、下のボタンで一度限りの許可コードを生成してください。端末内で生成し、サーバーへ送信しません。GitHubの専用Secretと初期設定画面で同じ値を使います。チャットに貼り付けないでください。</p><button id="generateApproval">初期設定許可コードを生成</button><section id="approvalSection" hidden><input id="approval" type="password" readonly autocomplete="off" aria-label="初期設定許可コード"><button id="copyApproval">許可コードをコピー</button><p>安全な場所に控え、このタブを閉じる前に設定してください。</p></section></section><a id="setupLink" href="/d1-app/setup/" hidden>初期設定画面へ</a><a id="scheduleLink" href="/d1-app/schedule/" hidden>⚙ 運用管理（D1移行版）</a><button id="logout" hidden>ログアウト</button><p>この画面では管理者登録・残高登録・既存システムの変更は行いません。</p></main><script nonce="'+nonce+'">const statusBox=document.getElementById("status"),login=document.getElementById("login"),browserLogin=document.getElementById("browserLogin"),logout=document.getElementById("logout");let csrf="";function show(t,m){statusBox.className=t;statusBox.textContent=m;}async function check(){try{const r=await fetch("/d1-app/v1/auth/session",{headers:{"x-zs-request":"1"},credentials:"same-origin",cache:"no-store",signal:AbortSignal.timeout(15000)});if(r.status===401){show("warning","LINEでログインしてください。");login.hidden=false;browserLogin.hidden=false;return;}if(!r.ok)throw Error();const j=await r.json();if(!j.ok||!j.data.authenticated)throw Error();csrf=j.data.csrfToken;show("ok",j.data.active?"LINE本人認証・会員確認が完了しました。":"LINE本人認証が完了しました。会員登録は行っていません。");logout.hidden=false;document.getElementById("setupLink").hidden=j.data.setupAvailable!==true;document.getElementById("scheduleLink").hidden=j.data.scheduleAvailable!==true;if(/^[a-f0-9]{64}$/.test(j.data.bootstrapFingerprint||"")){document.getElementById("fingerprint").value=j.data.bootstrapFingerprint;document.getElementById("bootstrapIdentity").hidden=false;}}catch{show("error","認証状態を確認できませんでした。画面を再読込してください。");}}document.getElementById("copyFingerprint").addEventListener("click",async()=>{const f=document.getElementById("fingerprint");try{await navigator.clipboard.writeText(f.value);}catch{f.focus();f.select();}});document.getElementById("generateApproval").addEventListener("click",()=>{const f=document.getElementById("fingerprint").value;if(!/^[a-f0-9]{64}$/.test(f))return;const p=document.getElementById("approval");if(p.value)return;p.value=f+":"+Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");document.getElementById("approvalSection").hidden=false;document.getElementById("generateApproval").disabled=true;});document.getElementById("copyApproval").addEventListener("click",async()=>{const p=document.getElementById("approval");if(!p.value)return;try{await navigator.clipboard.writeText(p.value);}catch{p.type="text";p.focus();p.select();}});logout.addEventListener("click",async()=>{logout.disabled=true;try{const r=await fetch("/d1-app/v1/auth/logout",{method:"POST",credentials:"same-origin",headers:{"x-zs-request":"1","x-csrf-token":csrf},signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error();csrf="";location.reload();}catch{show("error","ログアウト結果を確認できません。画面を再読込してください。");logout.disabled=false;}});check();</script></body></html>';
  return new Response(html,{headers:{...safe,'content-type':'text/html; charset=utf-8',
   'content-security-policy':"default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}});
 }catch{return json(503,{ok:false,error:'unavailable'});}
}
export default {fetch:(request,env)=>handleAppNativeWorker(request,env)};
