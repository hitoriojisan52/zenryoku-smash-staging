'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
(async()=>{
 const {handleAppNativeBff:handle,handleAppNativeWorker:worker}=await import('../d1-staging/app-native/auth-bff.mjs');
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
 const root=path.resolve(__dirname,'..');
 for(const p of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql',
  'd1-staging/phase39/initialization-guards-candidate.sql','d1-staging/app-native/schedule-confirm-guards-candidate.sql',
  'd1-staging/app-native/auth-schema-candidate.sql'])sql.exec(fs.readFileSync(path.join(root,p),'utf8'));
 const sub='U'+'a'.repeat(32),ordinary='U'+'b'.repeat(32);
 let revokeBeforeBusinessBatch=false,revokeAfterBusinessBatch=false;
 const db={
  prepare(q){const bound=(...v)=>({
   isRead:/^SELECT /i.test(q),
   async first(){return sql.prepare(q).get(...v)||null;},
   async all(){return {success:true,results:sql.prepare(q).all(...v)};},
   async run(){return {success:true,meta:{changes:Number(sql.prepare(q).run(...v).changes)}};}
  });return {...bound(),bind:bound};},
  async batch(s){
   if(revokeBeforeBusinessBatch){revokeBeforeBusinessBatch=false;sql.exec('UPDATE app_auth_sessions SET revoked_at=1 WHERE revoked_at IS NULL');}
   sql.exec('BEGIN IMMEDIATE');try{const out=[];for(const x of s)out.push(x.isRead?await x.all():await x.run());sql.exec('COMMIT');if(revokeAfterBusinessBatch){revokeAfterBusinessBatch=false;sql.exec('UPDATE app_auth_sessions SET revoked_at=1 WHERE revoked_at IS NULL');}return out;}catch(e){sql.exec('ROLLBACK');throw e;}}
 };
 // Seed an independently prepared fictional admin/opening using existing guards.
 sql.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES('M-SYN','架空',?,1,1)").run(sub);
 sql.exec("INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready','M-SYN',1,'OP-SYN-admin','2026-11-24T00:00:00Z'); INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('OP-SYN-admin','setup.admin','M-SYN','2026-11-24T00:00:00Z','app','{}'); INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES('OPENING-SYN','2026-11-24','架空初期残高',0,0,1000,'opening','confirmed',1,'M-SYN'); UPDATE app_setup_state SET state='ready',opening_row_id='OPENING-SYN',generation=2,operation_id='OP-SYN-opening' WHERE singleton_key='app'; INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('OP-SYN-opening','setup.opening','M-SYN','2026-11-24T00:00:00Z','OPENING-SYN','{}');");
 sql.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES('M-MEMBER','架空一般',?,1,0)").run(ordinary);
 const origin='https://app.example.invalid',P='/d1-app/v1/';
 const env={APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'true',APP_NATIVE_BFF_DB:db,APP_NATIVE_BFF_ORIGIN:origin,
  LINE_LOGIN_CHANNEL_ID:'1234567890',APP_NATIVE_LINE_CHANNEL_SECRET:'fictional-secret-123456',
  APP_NATIVE_AUTH_KEY_HEX:'a'.repeat(64),APP_NATIVE_AUDIT_HMAC_KEY:'b'.repeat(64)};
 let now=new Date('2026-11-24T00:00:00Z'),calls=0,nonce,challenge,subject=sub,badNonce=false,expectedCode='fictional-code-123456',rejectToken=false;
 const fetchImpl=async(url,opts)=>{
  calls++;const p=new URLSearchParams(opts.body);
  assert.equal(opts.method,'POST');assert.equal(opts.redirect,'manual');
  if(url.endsWith('/token')){
   assert.equal(p.get('code'),expectedCode);
   if(rejectToken)return Response.json({error:'invalid_grant'},{status:400});
   assert.equal(p.get('client_secret'),env.APP_NATIVE_LINE_CHANNEL_SECRET);
   assert.equal(p.get('redirect_uri'),origin+P+'auth/callback');
   const c=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(p.get('code_verifier')))).toString('base64url');
   assert.equal(c,challenge);
   return Response.json({id_token:'fictional.provider.id_token.123456'});
  }
  assert.equal(url,'https://api.line.me/oauth2/v2.1/verify');
  assert.equal(p.get('nonce'),nonce);assert.equal(p.get('client_id'),env.LINE_LOGIN_CHANNEL_ID);
  return Response.json({iss:'https://access.line.me',aud:env.LINE_LOGIN_CHANNEL_ID,sub:subject,
   iat:Math.floor(now.getTime()/1000)-1,exp:Math.floor(now.getTime()/1000)+600,
   nonce:badNonce?'x'.repeat(43):nonce});
 };
 const req=(p,method='GET',headers={},body)=>new Request(origin+P+p,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})});
 const call=(request,e=env)=>handle(request,e,{fetchImpl,clock:()=>now});
 const cookie=(r,name)=>r.headers.getSetCookie().find(x=>x.startsWith(name+'=')).split(';')[0];
 const begin=async(browserMode=false)=>{
  const res=await call(req('auth/start'+(browserMode?'?mode=browser':'')));assert.equal(res.status,303);
  const u=new URL(res.headers.get('location'));assert.equal(u.origin,'https://access.line.me');
  assert.equal(u.searchParams.get('disable_auto_login'),browserMode?'true':null);
  assert.match(u.searchParams.get('state'),/^[A-Za-z0-9]{43}$/);
  assert.equal(u.searchParams.get('response_mode'),'query');assert.equal(u.searchParams.get('scope'),'openid');assert.equal(u.searchParams.get('code_challenge_method'),'S256');
  nonce=u.searchParams.get('nonce');challenge=u.searchParams.get('code_challenge');
  const state=u.searchParams.get('state'),browser=cookie(res,'__Host-zs_app_browser');
  assert.match(res.headers.getSetCookie()[0],/Secure; HttpOnly; SameSite=Lax/);
  const stored=sql.prepare('SELECT verifier_ciphertext,nonce_hash FROM app_auth_attempts WHERE phase=?').all('pending').at(-1);
  assert.ok(!stored.verifier_ciphertext.includes(nonce));assert.notEqual(stored.nonce_hash,nonce);
  return {browser,cb:'auth/callback?code=fictional-code-123456&state='+state};
 };
 const login=async()=>{
  const x=await begin();
  const response=await call(req(x.cb,'GET',{cookie:x.browser}));
  assert.equal(response.status,303);assert.equal(response.headers.get('location'),origin+'/d1-app/');
  return {...x,session:cookie(response,'__Host-zs_app_session')};
 };
 const headers=(x,csrf)=>({cookie:x.browser+'; '+x.session,'x-zs-request':'1',
  'sec-fetch-site':'same-origin',origin,'content-type':'application/json',...(csrf?{'x-csrf-token':csrf}:{})});
 const session=async x=>{
  const res=await call(req('auth/session','GET',headers(x)));
  assert.equal(res.status,200);const j=await res.json();
  assert.ok(!JSON.stringify(j).includes(subject));return j.data;
 };
 assert.equal((await call(req('auth/start'),{...env,APP_NATIVE_BFF_ENABLED:'false'})).status,503);
 assert.equal((await call(req('auth/start'),{...env,ZS_APP_NATIVE_SYNTHETIC_ONLY:'true'})).status,503);
 const shell=await worker(new Request(origin+'/d1-app/'),env);
 assert.equal(shell.status,200);const html=await shell.text();assert.match(html,/LINEでログイン/);assert.match(html,/auth\/start\?mode=browser/);
 assert.equal((await call(req('auth/start?mode=unknown'))).status,404);
 const fallback=await begin(true);assert.ok(fallback.browser);
 assert.match(shell.headers.get('content-security-policy'),/script-src 'nonce-/);
 let admin=await login();let info=await session(admin);assert.equal(info.admin,true);
 const stored=sql.prepare('SELECT subject_ciphertext FROM app_auth_sessions').get();
 assert.ok(!stored.subject_ciphertext.includes(sub));assert.equal(calls,2);
 // Same callback cannot perform a second provider exchange or issue another session.
 assert.equal((await call(req(admin.cb,'GET',{cookie:admin.browser}))).status,409);assert.equal(calls,2);
 let h=headers(admin,info.csrfToken);
 assert.equal((await call(req('schedule/list','POST',h,{}),{...env,APP_NATIVE_BUSINESS_ENABLED:'false'})).status,503);
 assert.equal((await call(req('schedule/list','POST',{...h,origin:'https://foreign.invalid'},{}))).status,403);
 assert.equal((await call(req('schedule/list','POST',headers(admin),{}))).status,403);
 assert.equal((await call(req('schedule/list','POST',h,{subject:sub}))).status,400);
 assert.equal((await call(req('schedule/list','POST',{...h,cookie:admin.session},{}))).status,401);
 const add={operationId:'OP-SYN-ADD-0001',practiceId:'PR-SYN-00000001',date:'2026-11-25',
  place:'架空体育館',startTime:'09:00',endTime:'12:00',hours:3,remark:''};
 // Session revoked after HTTP auth but before native transaction must not write.
 revokeBeforeBusinessBatch=true;
 const denied=await call(req('schedule/add','POST',h,add));assert.equal(denied.status,503);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM practices').get().n,0);
 assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM operation_audit WHERE operation='schedule.add'").get().n,0);
 admin=await login();info=await session(admin);h=headers(admin,info.csrfToken);
 const write=await call(req('schedule/add','POST',h,add));assert.equal(write.status,200);
 assert.equal((await write.json()).data.practiceId,add.practiceId);
 const pending=await (await call(req('schedule/list','POST',h,{}))).json();
 assert.equal(pending.data.schedules[0].enabled,false);
 const confirm={practiceId:add.practiceId,operationId:'OP-SYN-CFM-0001',expectedVersion:1};
 const confirmed=await call(req('schedule/confirm','POST',h,confirm));assert.equal(confirmed.status,200);
 assert.equal((await confirmed.json()).data.ledgerCreated,true);
 assert.equal(sql.prepare("SELECT balance_yen FROM ledger_rows WHERE practice_id=?").get(add.practiceId).balance_yen,1000);
 assert.equal((await (await call(req('schedule/lookup-confirm','POST',h,confirm))).json()).data.status,'committed');
 // Revocation immediately after a committed write is an unknown result, not a safe retry.
 const second={...add,operationId:'OP-SYN-ADD-0002',practiceId:'PR-SYN-00000003',date:'2026-11-26'};
 revokeAfterBusinessBatch=true;
 const lost=await call(req('schedule/add','POST',h,second));assert.equal(lost.status,503);
 assert.equal((await lost.json()).error,'result_unknown');
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM practices WHERE practice_id=?').get(second.practiceId).n,1);
 admin=await login();info=await session(admin);h=headers(admin,info.csrfToken);
 assert.equal((await (await call(req('schedule/lookup-add','POST',h,{practiceId:second.practiceId,operationId:second.operationId}))).json()).data.status,'committed');
 // Existing member is read-authorized but cannot add; live revocation stops reads.
 subject=ordinary;const member=await login(),mi=await session(member);
 assert.equal(mi.active,true);assert.equal(mi.admin,false);
 const mh=headers(member,mi.csrfToken);
 assert.equal((await call(req('schedule/list','POST',mh,{}))).status,200);
 assert.equal((await call(req('schedule/add','POST',mh,{...add,practiceId:'PR-SYN-00000002'}))).status,403);
 sql.exec("UPDATE members SET active=0 WHERE member_id='M-MEMBER'");
 assert.equal((await call(req('schedule/list','POST',mh,{}))).status,403);
 // Wrong browser, nonce, expiry and logout all fail closed.
 const x=await begin();assert.equal((await call(req(x.cb,'GET',{cookie:admin.browser}))).status,409);
 badNonce=true;assert.equal((await call(req(x.cb,'GET',{cookie:x.browser}))).status,401);
 badNonce=false;assert.equal((await call(req(x.cb,'GET',{cookie:x.browser}))).status,409);
 assert.equal((await call(req('auth/logout','POST',h,{}))).status,200);
 assert.equal((await call(req('schedule/list','POST',h,{}))).status,401);
 now=new Date(now.getTime()+601000);
 assert.equal((await call(req('auth/session','GET',headers(member)))).status,401);
 // LINE/OAuth callback extensions, opaque code, duplicate and mixed responses.
 now=new Date('2026-11-24T01:00:00Z');subject=sub;
 const ext=await begin(true);
 expectedCode='fictional+/=opaque:code';
 const extPath=ext.cb.replace('fictional-code-123456',encodeURIComponent(expectedCode))+'&friendship_status_changed=false&future_extension=ignored';
 const extRes=await call(req(extPath,'GET',{cookie:ext.browser}));
 assert.equal(extRes.status,303);
 assert.ok(cookie(extRes,'__Host-zs_app_session'));
 expectedCode='fictional-code-123456';
 const canceled=await begin(),before=calls;
 const state=canceled.cb.split('state=')[1];
 const denial='auth/callback?state='+state+'&error=ACCESS_DENIED&error_description='+encodeURIComponent('<script>secret fictional</script>');
 assert.equal((await call(req(canceled.cb+'&code=duplicate','GET',{cookie:canceled.browser}))).status,400);
 assert.equal((await call(req(canceled.cb+'&error=ACCESS_DENIED','GET',{cookie:canceled.browser}))).status,400);
 assert.equal((await call(req(canceled.cb+'&state='+state,'GET',{cookie:canceled.browser}))).status,400);
 assert.equal((await call(req(canceled.cb.replace('fictional-code-123456','bad%0Acode'),'GET',{cookie:canceled.browser}))).status,400);
 assert.equal(calls,before);
 const denialRes=await worker(req(denial,'GET',{cookie:canceled.browser}),env,{fetchImpl,clock:()=>now});
 assert.equal(denialRes.status,401);
 const denialHtml=await denialRes.text();
 assert.match(denialHtml,/line_access_denied/);
 assert.ok(!denialHtml.includes('secret fictional')&&!denialHtml.includes(state));
 assert.equal(calls,before);
 assert.equal((await call(req(canceled.cb,'GET',{cookie:canceled.browser}))).status,409);
 const invalid=await begin();rejectToken=true;
 const invalidRes=await call(req(invalid.cb,'GET',{cookie:invalid.browser}));
 assert.equal(invalidRes.status,401);assert.equal((await invalidRes.json()).error,'line_token_failed');
 rejectToken=false;
 const missing=await worker(req('auth/callback?error=INVALID_REQUEST'),env,{fetchImpl,clock:()=>now});
 assert.equal(missing.status,400);assert.match(await missing.text(),/callback_state/);
 sql.close();
 console.log('App-native real HTTP boundary: official LINE request contract (mock provider), native SQL session CAS and schedule add/confirm/read/revoke PASS (SQLite only)');
})().catch(e=>{console.error(e);process.exitCode=1;});
