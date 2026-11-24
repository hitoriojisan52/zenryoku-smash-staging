/**
 * App-native same-origin LINE login and schedule BFF. Candidate, NOT deployed.
 * Separate APP_NATIVE_BFF_DB and origin; never mount in the 47 GAS_ONLY Worker
 * or the completed synthetic integration Worker. No bootstrap self-promotion.
 */
import {readAppNativeScheduleList} from './schedule-read.mjs';
import {addAppNativeSchedule,lookupAppNativeScheduleAdd} from './schedule-add.mjs';
import {confirmAppNativeSchedule,lookupAppNativeScheduleConfirm} from './schedule-confirm.mjs';
import {editAppNativeSchedule,lookupAppNativeScheduleEdit} from './schedule-edit.mjs';
import {previewAppNativeScheduleDelete,deleteAppNativeSchedule,lookupAppNativeScheduleDelete} from './schedule-delete.mjs';

import {setupEnabled,readSetupStatus,writeSetup,lookupSetup} from './setup-session.mjs';
import {renderSetupPage} from './setup-screen.mjs';
import {renderSchedulePage} from './schedule-screen.mjs';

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
const digest=async s=>Array.from(await bytes(s),x=>x.toString(16).padStart(2,'0')).join('');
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
 return {db:env.APP_NATIVE_BFF_DB,origin:o.origin,redirectUri:o.origin+CB,clientId:env.LINE_LOGIN_CHANNEL_ID,
  clientSecret:env.APP_NATIVE_LINE_CHANNEL_SECRET,keyHex:env.APP_NATIVE_AUTH_KEY_HEX,
  auditKey:env.APP_NATIVE_AUDIT_HMAC_KEY,url:u};
}
async function key(c){
 return crypto.subtle.importKey('raw',Uint8Array.from(c.keyHex.match(/../g),s=>parseInt(s,16)),
  'AES-GCM',false,['encrypt','decrypt']);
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
async function readBody(req){
 if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers.get('content-type')||''))deny(415,'json_required');
 const raw=await req.text();if(raw.length>4096)deny(400,'invalid_input');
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
 const expiry=Math.min(at+900,claims.exp,browser.expires_at),complete=random();
 if(expiry<=at)deny(401,'unauthorized');
 await batch(c,[
  stmt(c,"UPDATE app_auth_attempts SET phase='completed',completion_id=?,completed_at=? WHERE state_hash=? AND claim_id=? AND phase='claimed' AND expires_at>? AND EXISTS(SELECT 1 FROM app_auth_browsers WHERE browser_hash=? AND expires_at>? AND revoked_at IS NULL)",complete,at,sh,claim,at,bh,at),
  stmt(c,"INSERT INTO app_auth_sessions(session_hash,state_hash,browser_hash,subject_ciphertext,csrf_hash,expires_at) SELECT ?,state_hash,browser_hash,?,?,? FROM app_auth_attempts WHERE state_hash=? AND completion_id=? AND phase='completed'",sessionHash,subject.iv+'.'+subject.ciphertext,await digest(csrf),expiry,sh,complete),
  stmt(c,"INSERT INTO app_auth_audit(event_id,state_hash,event,created_at) SELECT ?,state_hash,'completed',? FROM app_auth_attempts WHERE state_hash=? AND completion_id=? AND phase='completed'",'complete-'+complete,at,sh,complete)]);
 return redirect(c.origin+'/d1-app/',[cookie(S,session,expiry-at)]);
}
async function session(req,c,clock,requireCsrf){
 const raw=getCookie(req,S),bh=await digest(getCookie(req,B)),sh=await digest(raw),now=time(clock);
 const row=await one(c,'SELECT s.subject_ciphertext,s.csrf_hash,s.expires_at FROM app_auth_sessions s JOIN app_auth_browsers b ON b.browser_hash=s.browser_hash WHERE s.session_hash=? AND s.browser_hash=? AND s.expires_at>? AND s.revoked_at IS NULL AND b.expires_at>? AND b.revoked_at IS NULL',sh,bh,now,now);
 if(!row)deny(401,'unauthorized');
 const csrf=await csrfFor(raw);
 if(!eq(await digest(csrf),row.csrf_hash))deny(401,'unauthorized');
 if(requireCsrf&&!eq(req.headers.get('x-csrf-token'),csrf))deny(403,'forbidden_csrf');
 const parts=row.subject_ciphertext.split('.');
 if(parts.length!==2)deny(401,'unauthorized');
 const sub=await decrypt(c,parts[0],parts[1],'session:'+sh+':'+bh);
 if(!SUB.test(sub))deny(401,'unauthorized');
 return {sub,sh,bh,csrf,expiresAt:row.expires_at};
}
// The approved single-D1 authority boundary requires the session to still be
// live in the same transaction as a business write. A malformed JSON call is
// deliberately evaluated only on a failed guard; SQLite aborts that batch.
// No extra persisted gate row or audit event is created.
const LIVE_SESSION_FENCE="SELECT CASE WHEN EXISTS(SELECT 1 FROM app_auth_sessions s JOIN app_auth_browsers b ON b.browser_hash=s.browser_hash WHERE s.session_hash=? AND s.browser_hash=? AND s.expires_at>? AND s.revoked_at IS NULL AND b.expires_at>? AND b.revoked_at IS NULL) THEN 1 ELSE json_extract('SESSION_REVOKED','$.ok') END AS authorized";
function sessionBoundDb(c,s,clock){
 return {
  prepare:sql=>c.db.prepare(sql),
  async batch(statements){
   const now=time(clock);
   const res=await c.db.batch([stmt(c,LIVE_SESSION_FENCE,s.sh,s.bh,now,now),...statements]);
   if(!Array.isArray(res)||res.length!==statements.length+1||
      res[0]?.success!==true||res[0]?.results?.[0]?.authorized!==1)deny(503,'result_unknown');
   return res.slice(1);
  }
 };
}
const routes=new Map([
 [P+'schedule/list',readAppNativeScheduleList],
 [P+'schedule/add',addAppNativeSchedule],
 [P+'schedule/confirm',confirmAppNativeSchedule],
 [P+'schedule/lookup-add',lookupAppNativeScheduleAdd],
 [P+'schedule/lookup-confirm',lookupAppNativeScheduleConfirm],
 [P+'schedule/edit',editAppNativeSchedule],
 [P+'schedule/lookup-edit',lookupAppNativeScheduleEdit],
 [P+'schedule/delete-preview',previewAppNativeScheduleDelete],
 [P+'schedule/delete',deleteAppNativeSchedule],
 [P+'schedule/lookup-delete',lookupAppNativeScheduleDelete]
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

export async function handleAppNativeBff(req,env,{fetchImpl=fetch,clock=()=>new Date()}={}){
 try{
  const c=config(env,req),path=c.url.pathname;
  // Do not open the completed synthetic database even if accidentally rebound.
  if(await one(c,"SELECT name FROM sqlite_master WHERE type='table' AND name='zs_app_native_integration_guard'"))
   deny(503,'unavailable');
  if(path===P+'auth/start')return await start(req,c,clock);
  if(path===CB)return await callback(req,c,clock,fetchImpl);
  if(path===P+'auth/session'&&req.method==='GET'){
   requireApi(req,c);
   const s=await session(req,c,clock,false);
   const m=await one(c,'SELECT active,is_admin FROM members WHERE line_user_id=?',s.sub);
   return json(200,{ok:true,data:{authenticated:true,active:m?.active===1,admin:m?.active===1&&m?.is_admin===1,csrfToken:s.csrf,expiresAt:s.expiresAt,
    ...(env.ZS_APP_STAGE_SCHEDULE_UI==='true'&&env.APP_NATIVE_BUSINESS_ENABLED==='true'?{scheduleAvailable:m?.active===1&&m?.is_admin===1,scheduleDeleteAvailable:env.APP_NATIVE_SCHEDULE_DELETE_ENABLED==='true'&&m?.active===1&&m?.is_admin===1}:{}),
    ...(env.ZS_APP_STAGE_AUTH_ONLY==='true'&&m==null?{bootstrapFingerprint:await digest(s.sub)}:{}),
    ...(env.ZS_APP_STAGE_SETUP_ONLY==='true'&&env.ZS_APP_STAGE_AUTOMATED_PROVISION!=='true'&&setupEnabled(env)?{setupAvailable:(m?.active===1&&m?.is_admin===1)||(m==null&&eq(await digest(s.sub),env.PHASE39_BOOTSTRAP_SUB_SHA256))}:{})}});
  }
  if(path===P+'auth/logout'&&req.method==='POST'){
   requireApi(req,c,true);
   const s=await session(req,c,clock,true),now=time(clock);
   await batch(c,[
    stmt(c,'UPDATE app_auth_sessions SET revoked_at=? WHERE session_hash=? AND browser_hash=? AND revoked_at IS NULL',now,s.sh,s.bh),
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
  if([P+'schedule/delete-preview',P+'schedule/delete',P+'schedule/lookup-delete'].includes(path)&&env.APP_NATIVE_SCHEDULE_DELETE_ENABLED!=='true')deny(404,'not_found');
  const action=routes.get(path);
  if(!action)deny(404,'not_found');
  if(env.APP_NATIVE_BUSINESS_ENABLED!=='true')deny(503,'unavailable');
  if(req.method!=='POST')deny(405,'method_not_allowed');
  requireApi(req,c,true);
  const body=await readBody(req);
  if(path===P+'schedule/list'&&Object.keys(body).length!==0)deny(400,'invalid_input');
  const s=await session(req,c,clock,true);
  // The existing native adapters recheck live D1 membership, and writes include
  // current admin + setup state in their transaction SQL. No client role/subject.
  const value=await action({db:sessionBoundDb(c,s,clock),verifiedLineSubject:s.sub,body,auditHmacKey:c.auditKey,now:clock()});
  // Recheck session before returning reads and receipts, including replay results.
  try{await session(req,c,clock,true);}catch(e){
   // A business write might already be committed; never signal a safe resend.
   if([P+'schedule/add',P+'schedule/confirm',P+'schedule/edit',P+'schedule/delete'].includes(path))deny(503,'result_unknown');
   throw e;
  }
  return json(200,value);
 }catch(e){
  const mapping={invalid_input:400,forbidden:403,schedule_read_forbidden:403,
   schedule_read_unauthenticated:401,setup_incomplete:409,conflict:409,not_found:404,result_unknown:503};
  const known=new Set(['invalid_input','unauthorized','forbidden_origin','forbidden_csrf','forbidden','not_found',
   'json_required','method_not_allowed','authentication_state_changed','setup_incomplete','conflict','result_unknown',
   'callback_format','callback_state','line_access_denied','line_login_required','line_authorization_failed','line_token_failed','line_identity_failed']);
  const status=Number.isInteger(e?.status)&&[400,401,403,404,405,409,415,503].includes(e.status)?e.status:(mapping[e?.code]||503);
  const code=e?.code==='schedule_read_forbidden'?'forbidden':e?.code==='schedule_read_unauthenticated'?'unauthorized':
   known.has(e?.code)?e.code:'unavailable';
  return json(status,{ok:false,error:code});
 }
}

/** Minimal login/status shell, not the operational UI. No membership or amount
 * registration is possible here. The API can run with business routes OFF.
 */
export async function handleAppNativeWorker(req,env,options={}){
 const url=new URL(req.url);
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
 if(url.pathname==='/d1-app/live.html'){
  try{
   const c=config(env,req);
   if(env.ZS_APP_STAGE_SCHEDULE_UI!=='true'||env.APP_NATIVE_BUSINESS_ENABLED!=='true'||req.method!=='GET'||url.search||!options.legacyAssets?.['live.html'])deny(404,'not_found');
   const s=await session(req,c,options.clock||(()=>new Date()),false);
   const m=await one(c,'SELECT active,is_admin FROM members WHERE line_user_id=?',s.sub);
   if(m?.active!==1||m?.is_admin!==1)deny(403,'forbidden');
   return new Response(options.legacyAssets['live.html'],{headers:{...safe,'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}});
  }catch(e){if(e?.status===401)return redirect('/d1-app/');return json(e?.status===403?403:404,{ok:false,error:e?.status===403?'forbidden':'not_found'});}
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
