'use strict';
// Source transformation for the isolated production initialization gateway ONLY.
// Normal BFF remains unchanged. No live operation or quota exemption here.
function prepareOwnerOidc(auth,target,replaceExact){
 const start='async function start(req,c,clock){',end='\nasync function startLiff(';
 const a=auth.indexOf(start),b=auth.indexOf(end,a);
 if(a<0||b<=a||auth.split(start).length!==2||auth.split(end).length!==2||!auth.slice(a,b).includes("const attempt=await one(c,")||!auth.slice(a,b).includes("const plan=c.longSessionEnabled?"))throw Error('PRODUCTION_TARGET_NO_GO_OIDC_SOURCE_DRIFT');
 const source=String.raw`
const PROD_ATTEMPT='__Host-zs_prod_oidc_attempt';
const PROD_D1_BUDGET=Object.freeze(PRODUCTION_D1_BUDGET);
const PROD_D1_ROUTES=Object.freeze(PRODUCTION_D1_ROUTES);
function productionWindow(c,clock){
 const now=time(clock),from=Number(c.productionFrom),until=Number(c.productionUntil);
 if(!/^\d{10}$/.test(c.productionFrom||'')||!/^\d{10}$/.test(c.productionUntil||'')||until<=from||until-from>1800||now<from||now>=until)deny(503,'unavailable');
 return {now,until};
}
const productionAad=(c,bh,sh)=>'zs-prod-oidc-attempt-v1:'+c.productionRevision+':'+c.productionFrom+':'+c.productionUntil+':'+bh+':'+sh;
async function productionSessionToken(c,browser){
 const material=await crypto.subtle.importKey('raw',Uint8Array.from(c.keyHex.match(/../g),s=>parseInt(s,16)),'HKDF',false,['deriveKey']);
 const k=await crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:TE.encode('zs-prod-init-v1'),info:TE.encode('session-admission')},material,{name:'HMAC',hash:'SHA-256',length:256},false,['sign']);
 return b64(new Uint8Array(await crypto.subtle.sign('HMAC',k,TE.encode('zs-prod-oidc-session-v1:'+c.productionRevision+':'+c.productionFrom+':'+c.productionUntil+':'+browser))));
}
function productionAttemptCookie(req){
 const raw=req.headers.get('cookie')||'';
 if(raw.length>4096)deny(400,'invalid_input');
 const found=raw.split(';').map(s=>s.trim()).filter(s=>s.startsWith(PROD_ATTEMPT+'='));
 const v=found.length===1?found[0].slice(PROD_ATTEMPT.length+1):'';
 if(!/^[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{40,1800}$/.test(v))deny(401,'callback_state');
 return v.split('.');
}
// Only the initialization gateway gets a request-local D1 circuit breaker.
// A successful statement may already have consumed rows before meta arrives.
// These counters are NOT account-day analytics and never substitute for them.
function productionBoundDb(c,clock,path){
 const db=c.db,owned=new WeakMap(),used=new WeakSet();
 let reads=0,writes=0,statements=0,stopped=false,queue=Promise.resolve();
 // Some reused setup reads use Promise.all. Serialize actual D1 operations
 // so a failed or unknown response fences subsequent queued operations.
 function serial(fn){const next=queue.then(fn);queue=next.catch(()=>{stopped=true});return next}
 const route=path.slice(P.length);
 const mayWrite=Object.hasOwn(PROD_D1_ROUTES,route)&&PROD_D1_ROUTES[route].mayWrite===true;
 const budget={reads:PROD_D1_BUDGET.reads,writes:mayWrite?PROD_D1_BUDGET.writes:0,statements:PROD_D1_BUDGET.statements};
 function before(n){
  productionWindow(c,clock);
  if(stopped||!Number.isSafeInteger(n)||n<1||statements+n>budget.statements||reads>=budget.reads||(mayWrite&&writes>=budget.writes))deny(503,'unavailable');
  statements+=n;
 }
 function record(result,reading){
  const m=result?.meta;
  if(result?.success!==true||!Array.isArray(result.results)||![m?.rows_read,m?.rows_written].every(n=>Number.isSafeInteger(n)&&n>=0)||reading&&m.rows_written!==0)throw Error('PRODUCTION_INIT_METRICS_UNKNOWN');
  reads+=m.rows_read;writes+=m.rows_written;
  if(!Number.isSafeInteger(reads)||!Number.isSafeInteger(writes)||reads>budget.reads||writes>budget.writes)throw Error('PRODUCTION_INIT_REQUEST_BUDGET');
 }
 function take(item){
  const v=owned.get(item);
  if(!v||used.has(item))deny(503,'unavailable');
  used.add(item);return v;
 }
 function prepare(sql){
  if(typeof sql!=='string'||!/^(SELECT|INSERT|UPDATE) /i.test(sql))deny(503,'unavailable');
  const reading=/^SELECT /i.test(sql);
  if(!reading&&!mayWrite)deny(503,'unavailable');
  function make(values){
   let item;
   function query(first){return serial(async()=>{
    before(1);const v=take(item);
    if(!v.reading)deny(503,'unavailable'); // writes only in an atomic batch
    try{const r=await db.prepare(v.sql).bind(...v.values).all();record(r,true);return first?r.results[0]??null:r}
    catch{stopped=true;deny(503,'unavailable')}
   })}
   item=Object.freeze({bind:(...v)=>make(v),first:()=>query(true),all:()=>query(false)});
   owned.set(item,{sql,values,reading});return item;
  }
  return make([]);
 }
 return Object.freeze({prepare,batch(items){return serial(async()=>{
  if(!Array.isArray(items)||new Set(items).size!==items.length)deny(503,'unavailable');
  before(items.length);const v=items.map(take),mutates=v.some(x=>!x.reading);
  try{
   const out=await db.batch(v.map(x=>db.prepare(x.sql).bind(...x.values)));
   if(!Array.isArray(out)||out.length!==v.length)throw Error('PRODUCTION_INIT_METRICS_UNKNOWN');
   for(let i=0;i<v.length;i++)record(out[i],v[i].reading);
   return out;
  }catch{stopped=true;deny(503,mutates?'result_unknown':'unavailable')}
 })}});
}
async function productionDb(c,clock){
 productionWindow(c,clock);
 if(await one(c,"SELECT name FROM pragma_table_list('zs_app_native_integration_guard') WHERE schema='main' AND name='zs_app_native_integration_guard' COLLATE BINARY AND type IN ('table','virtual','shadow')"))deny(503,'unavailable');
 const marker=await one(c,PRODUCTION_MARKER_QUERY,PRODUCTION_MARKER_VALUE);
 if(marker?.marker!==PRODUCTION_MARKER_VALUE)deny(503,'unavailable');
 productionWindow(c,clock);
}
async function productionSessionAdmission(req,c,clock){
 productionWindow(c,clock);
 let browser,session;
 try{browser=getCookie(req,B);session=getCookie(req,S)}catch{deny(403,'forbidden')}
 if(!eq(session,await productionSessionToken(c,browser)))deny(403,'forbidden');
 requireApi(req,c,req.method==='POST');
 await productionDb(c,clock);
}
async function start(req,c,clock){
 if(req.method!=='GET'||(c.url.search&&c.url.search!=='?mode=browser'))deny(404,'not_found');
 const site=req.headers.get('sec-fetch-site');
 if(site&&!['none','same-origin'].includes(site))deny(403,'forbidden_origin');
 const {now,until}=productionWindow(c,clock),browser=random(),nonce=random(),verifier=random();
 let state;do{state=random()}while(!/^[A-Za-z0-9]{43}$/.test(state));
 const bh=await digest(browser),sh=await digest(state),expires=Math.min(now+300,until);
 const enc=await encrypt(c,JSON.stringify({verifier,nonce,created:now,expires}),productionAad(c,bh,sh));
 const url=new URL('https://access.line.me/oauth2/v2.1/authorize');
 for(const [k,v] of Object.entries({response_type:'code',client_id:c.clientId,redirect_uri:c.redirectUri,state,nonce,scope:'openid',response_mode:'query',code_challenge:b64(await bytes(verifier)),code_challenge_method:'S256'}))url.searchParams.set(k,v);
 if(c.url.search==='?mode=browser')url.searchParams.set('disable_auto_login','true');
 return redirect(url.toString(),[cookie(B,browser,until-now),cookie(PROD_ATTEMPT,enc.iv+'.'+enc.ciphertext,expires-now),clear(S)]);
}
async function callback(req,c,clock,fetchImpl){
 if(req.method!=='GET'||c.url.search.length>16384)deny(400,'callback_format');
 const p=c.url.searchParams;
 for(const k of ['state','code','error','error_description','friendship_status_changed'])if(p.getAll(k).length>1)deny(400,'callback_format');
 const state=p.get('state'),code=p.get('code'),error=p.get('error');
 if(!state||!TOKEN.test(state))deny(400,'callback_state');
 if(p.has('error')?(p.has('code')||!error||error.length>128):(!code||!/^[\x20-\x7e]{1,4096}$/.test(code)))deny(400,'callback_format');
 const browser=getCookie(req,B),bh=await digest(browser),sh=await digest(state);
 const {now,until}=productionWindow(c,clock),[iv,cipher]=productionAttemptCookie(req);
 let saved;try{saved=JSON.parse(await decrypt(c,iv,cipher,productionAad(c,bh,sh)))}catch{deny(401,'callback_state')}
 if(!TOKEN.test(saved?.nonce||'')||!TOKEN.test(saved?.verifier||'')||!Number.isSafeInteger(saved.created)||!Number.isSafeInteger(saved.expires)||saved.created<Number(c.productionFrom)||saved.created>now||saved.expires!==Math.min(saved.created+300,until)||now>=saved.expires)deny(401,'callback_state');
 if(error){const e=error.toUpperCase();deny(401,e==='ACCESS_DENIED'?'line_access_denied':e==='LOGIN_REQUIRED'||e==='INTERACTION_REQUIRED'?'line_login_required':'line_authorization_failed')}
 // The provider's authorization code is single-use and PKCE-bound. No retry.
 // Persist the unique state and both audit events in the same atomic batch
 // only after verified owner identity; no anonymous D1 claim or session rows.
 let tokens;try{tokens=await provider(fetchImpl,'token',{grant_type:'authorization_code',code,redirect_uri:c.redirectUri,client_id:c.clientId,client_secret:c.clientSecret,code_verifier:saved.verifier})}catch{deny(401,'line_token_failed')}
 if(typeof tokens.id_token!=='string'||tokens.id_token.length<20||tokens.id_token.length>12000)deny(401,'unauthorized');
 let claims;try{claims=await provider(fetchImpl,'verify',{id_token:tokens.id_token,client_id:c.clientId,nonce:saved.nonce})}catch{deny(401,'line_identity_failed')}
 const {now:at}=productionWindow(c,clock);
 if(at>=saved.expires||claims.iss!=='https://access.line.me'||claims.aud!==c.clientId||!SUB.test(claims.sub||'')||!Number.isSafeInteger(claims.iat)||!Number.isSafeInteger(claims.exp)||claims.iat>at+60||claims.exp<=at||claims.exp<=claims.iat||!TOKEN.test(claims.nonce||'')||!eq(claims.nonce,saved.nonce))deny(401,'unauthorized');
 if(!eq(await digest(claims.sub),c.productionOwnerHash))deny(403,'forbidden');
 await productionDb(c,clock);
 const session=await productionSessionToken(c,browser),sessionHash=await digest(session),csrf=await csrfFor(session),nh=await digest(saved.nonce);
 const enc=await encrypt(c,JSON.stringify({verifier:saved.verifier,nonce:saved.nonce}),'attempt:'+sh+':'+bh);
 const subject=await encrypt(c,claims.sub,'session:'+sessionHash+':'+bh);
 const claim=random(),complete=random(),expiry=Math.min(at+900,claims.exp,until);
 if(expiry<=at)deny(401,'unauthorized');
 productionWindow(c,clock);
 // Unique browser/state/session and transaction rollback prevent duplicate
 // persistence even if a provider test double returns the same code twice.
 // Keep the existing schema and server-side session/CSRF/revocation checks.
 try{const result=await c.db.batch([
  stmt(c,"SELECT CASE WHEN (SELECT COUNT(*) FROM app_auth_sessions)<8 AND (SELECT COUNT(*) FROM app_auth_browsers)<8 AND (SELECT COUNT(*) FROM app_auth_attempts)<8 AND (SELECT COUNT(*) FROM app_auth_audit)<16 THEN 1 ELSE json_extract('PROD_AUTH_BUDGET_EXHAUSTED','$.ok') END AS authorized"),
  stmt(c,'INSERT INTO app_auth_browsers(browser_hash,expires_at) VALUES(?,?)',bh,until),
  stmt(c,"INSERT INTO app_auth_attempts(state_hash,browser_hash,nonce_hash,verifier_ciphertext,verifier_iv,expires_at,phase,claim_id,claim_at,completion_id,completed_at) VALUES(?,?,?,?,?,?,'completed',?,?,?,?)",sh,bh,nh,enc.ciphertext,enc.iv,saved.expires,claim,at,complete,at),
  stmt(c,"INSERT INTO app_auth_sessions(session_hash,state_hash,browser_hash,subject_ciphertext,csrf_hash,expires_at) VALUES(?,?,?,?,?,?)",sessionHash,sh,bh,subject.iv+'.'+subject.ciphertext,await digest(csrf),expiry),
  stmt(c,"INSERT INTO app_auth_audit(event_id,state_hash,event,created_at) VALUES(?,?,'claimed',?)",'claim-'+claim,sh,at),
  stmt(c,"INSERT INTO app_auth_audit(event_id,state_hash,event,created_at) VALUES(?,?,'completed',?)",'complete-'+complete,sh,at)
 ]);if(result[0]?.results?.[0]?.authorized!==1||result.length!==6||!result.slice(1).every(changes))deny(503,'result_unknown')}catch{deny(503,'result_unknown')}
 return redirect(c.origin+'/d1-app/',[cookie(S,session,expiry-at),clear(PROD_ATTEMPT)]);
}
`;
 const {perRequest,routePlan}=require('./app-native-production-init-budget.cjs');
 const generated=source.replace('PRODUCTION_D1_BUDGET',JSON.stringify(perRequest)).replace('PRODUCTION_D1_ROUTES',JSON.stringify(routePlan)).replaceAll('PRODUCTION_MARKER_QUERY',JSON.stringify('SELECT marker FROM '+target.markerTable+' WHERE marker=? AND auth_only=1')).replaceAll('PRODUCTION_MARKER_VALUE',JSON.stringify(target.marker));
 auth=auth.slice(0,a)+generated+auth.slice(b);
 // Exact match: remove the candidate shared dispatcher from the closed owner-only initialization package.
 const guard="  if(await one(c,\"SELECT name FROM pragma_table_list('zs_app_native_integration_guard') WHERE schema='main' AND name='zs_app_native_integration_guard' COLLATE BINARY AND type IN ('table','virtual','shadow')\"))\n   deny(503,'unavailable');\n  if(c.sharedAuthorityEnabled){\n   if(oldDeveloperAuthPaths.has(path))deny(404,'not_found');\n   if(sharedRoleActions.has(path))return await handleSharedRoleBffCandidate(req,env,{clock,fetchImpl,waitUntil});\n   if(![P+'auth/start',CB,P+'auth/liff/challenge',P+'auth/liff/exchange',P+'auth/session',P+'auth/logout'].includes(path))await requireSharedReady(c);\n  }\n  if(path===P+'auth/start')return await start(req,c,clock);\n  if(path===CB)return await callback(req,c,clock,fetchImpl);";
 auth=replaceExact(auth,"  const c=config(env,req),path=c.url.pathname;","  const c=config(env,req),path=c.url.pathname;\n  c.db=productionBoundDb(c,clock,path);");
 return replaceExact(auth,guard,"  if(path===P+'auth/start')return await start(req,c,clock);\n  if(path===CB)return await callback(req,c,clock,fetchImpl);\n  await productionSessionAdmission(req,c,clock);");
}
module.exports={prepareOwnerOidc};
