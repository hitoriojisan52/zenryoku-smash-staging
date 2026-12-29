'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {DatabaseSync,backup}=require('node:sqlite');
const os=require('node:os');
(async()=>{
 await require('./check-my-smash-tournament.cjs')();
 await require('./check-my-smash-activity.cjs')();
 await require('./check-my-smash-matches.cjs')();
 await require('./check-my-smash-read.cjs')();
 await require('./check-my-smash-titles.cjs')();
 await require('./check-my-smash-gacha-policy.cjs')();
 await require('./check-my-smash-store.cjs')();
 await require('./check-my-smash-rewards.cjs')();
 await require('./check-my-smash-live-witness.cjs')();
 await require('./check-my-smash-admin.cjs')();
 await require('./check-1267-batch-enhancements.cjs')();
 await require('./check-q29-ledger-integrity.cjs')();
 await require('./check-q29-ledger-matrix.cjs')();
 await require('./check-my-smash-managed-card.cjs')();
 await require('./check-my-smash-member-init.cjs')();
 await require('./check-my-smash-image.cjs')();
 await require('./check-my-smash-image-client.cjs')();
 await require('./check-my-smash-marks.cjs')();
 const {handleAppNativeBff:handle,handleAppNativeWorker:worker,provisionApprovedStage,receiptLegacyCloseStage}=await import('../d1-staging/app-native/auth-bff.mjs');
 const {autoMemberPendingSql}=await import('../d1-staging/app-native/my-smash-member-init.mjs');
 let sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
 const root=path.resolve(__dirname,'..');
 const loadSchema=()=>{for(const p of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql',
  'd1-staging/phase39/initialization-guards-candidate.sql','d1-staging/app-native/schedule-confirm-guards-candidate.sql',
  'd1-staging/app-native/auth-schema-candidate.sql'])sql.exec(fs.readFileSync(path.join(root,p),'utf8'));};loadSchema();
 const sub='U'+'a'.repeat(32),ordinary='U'+'b'.repeat(32);
 let revokeBeforeBusinessBatch=false,revokeAfterBusinessBatch=false,revokeLiffBeforeBatch=false,revokeAfterDeleteWrite=false,rotateLongWindowBeforeBatch=false;
 let sessionLookupCount=0,developerLookupCount=0;
 const db={
  prepare(q){
   if(q.includes('SELECT s.subject_ciphertext,s.csrf_hash,'))sessionLookupCount++;
   if(q.includes('SELECT d.member_id,d.elevated,d.role_version,d.phrase_hash,m.is_admin,'))developerLookupCount++;
   const bound=(...v)=>({
   // Explicitly recognize the actual read-only initialization CTE; keep other writes classified as writes.
   isRead:/^SELECT /i.test(q)||q===autoMemberPendingSql,
   async first(){return sql.prepare(q).get(...v)||null;},
   async all(){return {success:true,results:sql.prepare(q).all(...v)};},
   async run(){return {success:true,meta:{changes:Number(sql.prepare(q).run(...v).changes)}};}
  });return {...bound(),bind:bound};},
  async batch(s){
   if(rotateLongWindowBeforeBatch){rotateLongWindowBeforeBatch=false;sql.exec("UPDATE app_session_windows SET session_hash='"+'f'.repeat(64)+"' WHERE source='liff'");}
   if(revokeLiffBeforeBatch){revokeLiffBeforeBatch=false;sql.exec('UPDATE app_liff_sessions SET revoked_at=1 WHERE revoked_at IS NULL');}
   if(revokeBeforeBusinessBatch){revokeBeforeBusinessBatch=false;sql.exec('UPDATE app_auth_sessions SET revoked_at=1 WHERE revoked_at IS NULL');}
   sql.exec('BEGIN IMMEDIATE');try{const out=[];for(const x of s)out.push(x.isRead?await x.all():await x.run());sql.exec('COMMIT');if(revokeAfterBusinessBatch||(revokeAfterDeleteWrite&&s.some(x=>!x.isRead))){revokeAfterBusinessBatch=false;revokeAfterDeleteWrite=false;sql.exec('UPDATE app_auth_sessions SET revoked_at=1 WHERE revoked_at IS NULL');}return out;}catch(e){sql.exec('ROLLBACK');throw e;}}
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
 const begin=async(browserMode=false,e=env)=>{
  const res=await call(req('auth/start'+(browserMode?'?mode=browser':'')),e);assert.equal(res.status,303);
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
 const login=async(e=env)=>{
  const x=await begin(false,e);
  const response=await call(req(x.cb,'GET',{cookie:x.browser}),e);
  assert.equal(response.status,303);assert.equal(response.headers.get('location'),origin+'/d1-app/');
  return {...x,session:cookie(response,'__Host-zs_app_session')};
 };
 const headers=(x,csrf)=>({cookie:x.browser+'; '+x.session,'x-zs-request':'1',
  'sec-fetch-site':'same-origin',origin,'content-type':'application/json',...(csrf?{'x-csrf-token':csrf}:{})});
 const session=async (x,e=env)=>{
  const before=sessionLookupCount,devBefore=developerLookupCount;
  const res=await call(req('auth/session','GET',headers(x)),e);
  assert.equal(res.status,200);const j=await res.json();
  assert.equal(sessionLookupCount-before,1,'one D1 session lookup for OIDC or LIFF');
  assert.equal(developerLookupCount-devBefore,j.data.developerFeaturesEnabled&&j.data.admin?1:0,'one fresh developer capability lookup for eligible admin');
  assert.ok(!JSON.stringify(j).includes(subject));return j.data;
 };
 assert.equal((await call(req('auth/start'),{...env,APP_NATIVE_BFF_ENABLED:'false'})).status,503);
 assert.equal((await call(req('auth/start'),{...env,ZS_APP_NATIVE_SYNTHETIC_ONLY:'true'})).status,503);
 // The named metadata lookup preserves the original exact main-table guard.
 const guardName='zs_app_native_integration_guard';
 const oldGuard="SELECT name FROM sqlite_master WHERE type='table' AND name='"+guardName+"'";
 const newGuard="SELECT name FROM pragma_table_list('"+guardName+"') WHERE schema='main' AND name='"+guardName+"' COLLATE BINARY AND type IN ('table','virtual','shadow')";
 const sameGuard=()=>assert.deepEqual(sql.prepare(newGuard).all(),sql.prepare(oldGuard).all());
 sameGuard();
 sql.exec('CREATE TABLE '+guardName+'(marker TEXT)');sameGuard();
 const beforeGuardCalls=calls, beforeGuardAttempts=sql.prepare('SELECT COUNT(*) AS n FROM app_auth_attempts').get().n;
 assert.equal((await call(req('auth/start'))).status,503);
 assert.equal(calls,beforeGuardCalls);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM app_auth_attempts').get().n,beforeGuardAttempts);
 sql.exec('DROP TABLE '+guardName+'; CREATE VIEW '+guardName+' AS SELECT 1');sameGuard();
 sql.exec('DROP VIEW '+guardName+'; CREATE TABLE '+guardName.toUpperCase()+'(marker TEXT)');sameGuard();
 sql.exec('DROP TABLE '+guardName.toUpperCase()+'; CREATE TEMP TABLE '+guardName+'(marker TEXT)');sameGuard();
 sql.exec('CREATE TABLE main.'+guardName+'(marker TEXT)');sameGuard();
 assert.equal((await call(req('auth/start'))).status,503);
 sql.exec('DROP TABLE main.'+guardName+'; DROP TABLE temp.'+guardName);sameGuard();
 const badMetadata={...db,prepare(q){if(q.includes('pragma_table_list'))throw Error('metadata unavailable');return db.prepare(q);}};
 assert.equal((await call(req('auth/start'),{...env,APP_NATIVE_BFF_DB:badMetadata})).status,503);
 assert.equal(calls,beforeGuardCalls);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM app_auth_attempts').get().n,beforeGuardAttempts);
 console.log('Native synthetic database guard: named metadata equivalence, fail closed and no auth attempt PASS');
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
 // Edit the existing pending practice with exact version; preserve published ledger.
 const edit={...second,operationId:'OP-SYN-EDIT-0001',expectedVersion:1,date:'2026-11-27',remark:'架空修正'};
 const beforeLedger=JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all());
 const editRow=()=>sql.prepare('SELECT practice_date,remark,version,enabled FROM practices WHERE practice_id=?').get(second.practiceId);
 assert.equal((await call(req('schedule/edit','POST',h,{...edit,date:add.date}))).status,409);
 assert.equal((await call(req('schedule/edit','POST',h,{...edit,practiceId:add.practiceId,expectedVersion:2}))).status,409);
 sql.prepare("INSERT INTO attendances(practice_id,participant_id,display_name,category,attending) VALUES(?,'P-SYN','架空','member',1)").run(second.practiceId);
 assert.equal((await call(req('schedule/edit','POST',h,edit))).status,409);
 sql.prepare('DELETE FROM attendances WHERE practice_id=?').run(second.practiceId);
 // An audit failure must undo the actual schedule UPDATE.
 sql.exec("CREATE TRIGGER test_edit_audit_fail BEFORE INSERT ON operation_audit WHEN NEW.operation='schedule.edit' BEGIN SELECT RAISE(ABORT,'TEST'); END");
 assert.equal((await call(req('schedule/edit','POST',h,edit))).status,503);
 assert.equal(editRow().version,1);assert.equal(editRow().practice_date,second.date);
 sql.exec('DROP TRIGGER test_edit_audit_fail');
 revokeBeforeBusinessBatch=true;
 assert.equal((await call(req('schedule/edit','POST',h,edit))).status,503);
 assert.equal(editRow().version,1);
 admin=await login();info=await session(admin);h=headers(admin,info.csrfToken);
 revokeAfterBusinessBatch=true;
 const editLost=await call(req('schedule/edit','POST',h,edit));assert.equal(editLost.status,503);assert.equal((await editLost.json()).error,'result_unknown');
 assert.equal(editRow().version,2);assert.equal(editRow().remark,edit.remark);assert.equal(editRow().practice_date,edit.date);assert.equal(editRow().enabled,0);
 admin=await login();info=await session(admin);h=headers(admin,info.csrfToken);
 const editLookup={practiceId:edit.practiceId,operationId:edit.operationId,expectedVersion:1};
 assert.deepEqual((await (await call(req('schedule/lookup-edit','POST',h,editLookup))).json()).data,{status:'committed',result:{practiceId:edit.practiceId,action:'edit',version:2}});
 assert.equal((await call(req('schedule/edit','POST',h,edit))).status,200);
 assert.equal((await call(req('schedule/edit','POST',h,{...edit,remark:'別内容'}))).status,409);
 assert.equal((await call(req('schedule/edit','POST',h,{...edit,operationId:'OP-SYN-EDIT-0002'}))).status,409);
 assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM operation_audit WHERE operation='schedule.edit'").get().n,1);
 assert.equal(JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all()),beforeLedger);
 // Actual native deletion route remains closed without a separate flag.
 const deletionEnv={...env,APP_NATIVE_SCHEDULE_DELETE_ENABLED:'true'};
 const dp={practiceId:add.practiceId,expectedVersion:2};
 assert.equal((await call(req('schedule/delete-preview','POST',h,dp))).status,404);
 // Even a mistaken flag cannot execute without the separately approved guards.
 assert.equal((await call(req('schedule/delete-preview','POST',h,dp),deletionEnv)).status,503);
 sql.exec(fs.readFileSync(path.join(root,'d1-staging/app-native/schedule-delete-guards-candidate.sql'),'utf8'));
 const preview=async()=>{const v=await call(req('schedule/delete-preview','POST',h,dp),deletionEnv);assert.equal(v.status,200);return (await v.json()).data;};
 // Confirmed ledger, receipt custody, and invalid/incomplete match revisions
 // are explicit refusal conditions, not a partial destructive operation.
 sql.prepare("UPDATE ledger_rows SET status='confirmed' WHERE practice_id=?").run(add.practiceId);
 assert.equal((await call(req('schedule/delete-preview','POST',h,dp),deletionEnv)).status,409);
 sql.prepare("UPDATE ledger_rows SET status='open',receipt_file_id='SYN-RECEIPT' WHERE practice_id=?").run(add.practiceId);
 assert.equal((await call(req('schedule/delete-preview','POST',h,dp),deletionEnv)).status,409);
 sql.prepare("UPDATE ledger_rows SET receipt_file_id='' WHERE practice_id=?").run(add.practiceId);
 sql.prepare("INSERT INTO match_sessions(practice_id,active_revision_id,session_version,settings_version) VALUES(?,'REV-SYN',1,1)").run(add.practiceId);
 const matchText='{"synthetic":"対戦表"}',matchSha=require('node:crypto').createHash('sha256').update(matchText).digest('hex');
 sql.prepare("INSERT INTO match_revision_chunks(revision_id,practice_id,stage,state_json_chunk,sha256,operation_id,chunk_index,chunk_total) VALUES('REV-SYN',?,'staging',?,?,'OP-SYN-MATCH',1,1)").run(add.practiceId,matchText,matchSha);
 assert.equal((await call(req('schedule/delete-preview','POST',h,dp),deletionEnv)).status,409);
 sql.exec("UPDATE match_revision_chunks SET stage='ready',sha256='"+'0'.repeat(64)+"'");
 assert.equal((await call(req('schedule/delete-preview','POST',h,dp),deletionEnv)).status,409);
 sql.prepare("UPDATE match_revision_chunks SET sha256=?").run(matchSha);
 sql.prepare("INSERT INTO match_operation_audit(operation_id,practice_id,actor_member_id,action,session_version,created_at_raw) VALUES('OP-SYN-MATCH',?,'M-SYN','create',1,'SYN')").run(add.practiceId);
 sql.prepare("INSERT INTO guest_links(token_hash,practice_id,expires_at_raw) VALUES('SYN-HASH',?,'SYN')").run(add.practiceId);
 sql.prepare("INSERT INTO cash_audits(practice_id,audit_date,counts_json,cash_total_yen,book_balance_yen,difference_yen,version) VALUES(?,'2026-11-25','{}',1000,1000,0,1)").run(add.practiceId);
 sql.prepare("INSERT INTO visitor_requests(request_id,practice_id,participant_id,name,status) VALUES('VR-SYN',?,'P-VIS','架空','pending')").run(add.practiceId);
 const initial=await preview();assert.equal(initial.counts['全体収支管理表'],1);assert.equal(initial.counts['試合版管理'],1);assert.equal(initial.counts['閲覧リンク'],1);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM practices').get().n,2);
 // Known duplicate add is rejected before a write (not an ambiguous operation).
 assert.equal((await call(req('schedule/add','POST',h,{...add,operationId:'OP-SYN-ADD-0009',practiceId:'PR-SYN-00000009'}))).status,409);
 const del={...dp,operationId:'OP-SYN-DELETE-0001',previewToken:initial.previewToken};
 // Changes after preview must invalidate the confirmation.
 sql.prepare("INSERT INTO attendances(practice_id,participant_id,display_name,category,attending) VALUES(?,'P-SYN','架空','member',1)").run(add.practiceId);
 assert.equal((await call(req('schedule/delete','POST',h,del),deletionEnv)).status,409);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM practices').get().n,2);
 // Include attendance/payment, and exercise the protected confirmed balance.
 sql.prepare("INSERT INTO payments(practice_id,participant_id,completed) VALUES(?,'P-SYN',1)").run(add.practiceId);
 sql.prepare("UPDATE ledger_rows SET income_yen=100,balance_yen=1100 WHERE practice_id=?").run(add.practiceId);
 sql.exec("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version) VALUES('OTHER-SYN','2026-11-28','架空',0,0,1100,'other','confirmed',1)");
 assert.equal((await call(req('schedule/delete-preview','POST',h,dp),deletionEnv)).status,409);
 sql.exec("UPDATE ledger_rows SET status='open' WHERE row_id='OTHER-SYN'");
 const p2=await preview();assert.equal(p2.counts['出欠回答'],1);assert.equal(p2.counts['集金記録'],1);
 del.previewToken=p2.previewToken;
 sql.exec("CREATE TRIGGER test_delete_audit_fail BEFORE INSERT ON operation_audit WHEN NEW.operation='schedule.delete' BEGIN SELECT RAISE(ABORT,'TEST'); END");
 assert.equal((await call(req('schedule/delete','POST',h,del),deletionEnv)).status,503);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM practice_delete_archive_chunks').get().n,0);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM payments').get().n,1);
 assert.equal(sql.prepare("SELECT balance_yen FROM ledger_rows WHERE row_id='OTHER-SYN'").get().balance_yen,1100);
 sql.exec('DROP TRIGGER test_delete_audit_fail');
 // The native write batch commits but its session is then revoked; client
 // must reconcile the old ID read-only rather than execute another delete.
 revokeAfterDeleteWrite=true;
 const committedDelete=await call(req('schedule/delete','POST',h,del),deletionEnv);assert.equal(committedDelete.status,503);
 assert.equal((await committedDelete.json()).error,'result_unknown');
 admin=await login();info=await session(admin);h=headers(admin,info.csrfToken);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM practices WHERE practice_id=?').get(add.practiceId).n,0);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM attendances WHERE practice_id=?').get(add.practiceId).n,0);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM payments WHERE practice_id=?').get(add.practiceId).n,0);
 for(const t of ['cash_audits','match_sessions','match_revision_chunks','match_operation_audit','guest_links','visitor_requests'])
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM '+t+' WHERE practice_id=?').get(add.practiceId).n,0);
 const archive=sql.prepare('SELECT snapshot_chunk FROM practice_delete_archive_chunks WHERE operation_id=? ORDER BY chunk_index').all(del.operationId).map(x=>x.snapshot_chunk).join('');
 const preimage=JSON.parse(archive);
 assert.equal(preimage.related.match_revision_chunks[0].state_json_chunk,matchText);
 assert.equal(preimage.related.guest_links[0].token_hash,'SYN-HASH');
 assert.equal(preimage.related.cash_audits.length,1);assert.equal(preimage.related.visitor_requests.length,1);
 assert.equal(preimage.ledgerRemoved[0].income_yen,100);
 assert.equal(preimage.ledgerChanged[0].beforeBalance,1100);assert.equal(preimage.ledgerChanged[0].afterBalance,1000);
 assert.equal(sql.prepare("SELECT balance_yen,version FROM ledger_rows WHERE row_id='OTHER-SYN'").get().balance_yen,1000);
 assert.equal(sql.prepare("SELECT version FROM ledger_rows WHERE row_id='OTHER-SYN'").get().version,2);
 const lookupDel={practiceId:del.practiceId,expectedVersion:del.expectedVersion,operationId:del.operationId};
 assert.equal((await (await call(req('schedule/lookup-delete','POST',h,lookupDel),deletionEnv)).json()).data.status,'committed');
 assert.equal((await call(req('schedule/delete','POST',h,del),deletionEnv)).status,200);
 assert.equal((await (await call(req('schedule/lookup-confirm','POST',h,confirm))).json()).data.status,'committed');
 assert.throws(()=>sql.exec("DELETE FROM practice_delete_archive_chunks"),/PRACTICE_ARCHIVE_IMMUTABLE/);
 assert.equal((await call(req('schedule/add','POST',h,{...add,operationId:'OP-SYN-ADD-0010',date:'2026-11-29'}))).status,409);
 // Actual native auto-confirm -> authenticated delete on the SAME practice.
 // Real stage evidence proved the operations separately; this regression
 // covers the combined path without modifying the user's retained schedules.
 sql.exec(fs.readFileSync(path.join(root,'d1-staging/app-native/schedule-auto-guards-candidate.sql'),'utf8'));
 const {runAppNativeScheduleAuto}=await import('../d1-staging/app-native/schedule-auto.mjs');
 // Monthly fixture: prior-day registration/edit, then the JST 25th midnight event.
 const autoResult=await runAppNativeScheduleAuto({db,auditHmacKey:env.APP_NATIVE_AUDIT_HMAC_KEY,now:new Date('2026-11-24T15:00:00Z')});
 assert.equal(autoResult.committed,1);assert.equal(autoResult.unknown,0);
 const autoRow=sql.prepare('SELECT enabled,version,confirm_operation_id FROM practices WHERE practice_id=?').get(second.practiceId);
 assert.equal(autoRow.enabled,1);assert.equal(autoRow.version,3);
 const autoAudit=sql.prepare('SELECT operation,actor_member_id,target_id FROM operation_audit WHERE operation_id=?').get(autoRow.confirm_operation_id);
 assert.equal(autoAudit.operation,'schedule.auto');assert.equal(autoAudit.actor_member_id,null);assert.equal(autoAudit.target_id,second.practiceId);
 const autoPreview=await (await call(req('schedule/delete-preview','POST',h,{practiceId:second.practiceId,expectedVersion:3}),deletionEnv)).json();
 assert.equal(autoPreview.data.counts['全体収支管理表'],1);
 const autoDelete={practiceId:second.practiceId,expectedVersion:3,operationId:'OP-SYN-DELETE-AUTO1',previewToken:autoPreview.data.previewToken};
 assert.equal((await call(req('schedule/delete','POST',h,autoDelete),deletionEnv)).status,200);
 const autoArchive=JSON.parse(sql.prepare('SELECT snapshot_chunk FROM practice_delete_archive_chunks WHERE operation_id=? ORDER BY chunk_index').all(autoDelete.operationId).map(x=>x.snapshot_chunk).join(''));
 assert.equal(autoArchive.practice.confirm_operation_id,autoRow.confirm_operation_id);
 assert.equal(autoArchive.ledgerRemoved[0].publish_operation_id,autoRow.confirm_operation_id);
 assert.equal(autoArchive.ledgerRemoved[0].created_by_member_id,null);
 assert.equal((await (await call(req('schedule/lookup-delete','POST',h,{practiceId:second.practiceId,expectedVersion:3,operationId:autoDelete.operationId}),deletionEnv)).json()).data.status,'committed');
 // Existing member is read-authorized but cannot add; live revocation stops reads.
 subject=ordinary;const member=await login(),mi=await session(member);
 assert.equal(mi.active,true);assert.equal(mi.admin,false);
 const mh=headers(member,mi.csrfToken);
 assert.equal((await call(req('schedule/list','POST',mh,{}))).status,200);
 assert.equal((await call(req('schedule/add','POST',mh,{...add,practiceId:'PR-SYN-00000002'}))).status,403);
 assert.equal((await call(req('schedule/edit','POST',mh,edit))).status,403);
 assert.equal((await call(req('schedule/lookup-edit','POST',mh,editLookup))).status,403);
 assert.equal((await call(req('schedule/delete-preview','POST',mh,dp),deletionEnv)).status,403);
 assert.equal((await call(req('member/manage/list','POST',mh,{}))).status,403);
 assert.equal((await call(req('schedule/inquiry','POST',mh,{}))).status,200);
 assert.equal((await call(req('schedule/lookup-delete','POST',mh,lookupDel),deletionEnv)).status,403);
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
 // Empty new D1: real HTTP auth session -> first admin -> opening -> ready.
 sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');loadSchema();
 now=new Date('2026-11-24T02:00:00Z');subject=sub;
 const key='k'.repeat(48),hash=require('node:crypto').createHash('sha256').update(sub).digest('hex');
 const setupEnv={...env,APP_NATIVE_SETUP_ENABLED:'true',PHASE39_BOOTSTRAP_KEY:key,PHASE39_BOOTSTRAP_SUB_SHA256:hash};
 const staged=await login(),si=await session(staged),sh=headers(staged,si.csrfToken),kh={...sh,'x-setup-authorization':key};
 assert.equal(si.bootstrapFingerprint,undefined);
 const own=await (await call(req('auth/session','GET',sh),{...env,ZS_APP_STAGE_AUTH_ONLY:'true'})).json();
 assert.equal(own.data.bootstrapFingerprint,hash);assert.ok(!JSON.stringify(own).includes(sub));
 const eligible=await (await call(req('auth/session','GET',sh),{...setupEnv,ZS_APP_STAGE_SETUP_ONLY:'true'})).json();assert.equal(eligible.data.setupAvailable,true);
 assert.equal((await call(req('setup/status','GET',kh),env)).status,404);
 assert.equal((await call(req('setup/status','GET',kh),{...setupEnv,ZS_APP_STAGE_AUTH_ONLY:'true'})).status,404);
 assert.equal((await call(req('setup/status','GET',sh),setupEnv)).status,403);
 assert.equal((await call(req('setup/status','GET',headers(staged)),setupEnv)).status,403);
 assert.deepEqual((await (await call(req('setup/status','GET',kh),setupEnv)).json()).data,{state:'uninitialized',generation:0});
 const newAdmin={operationId:'OP-SETUP-ADMIN-0001',expectedGeneration:0,displayName:'架空管理者',nameKana:'カクウ'};
 subject=ordinary;const stranger=await login(),strInfo=await session(stranger);
 const notEligible=await (await call(req('auth/session','GET',headers(stranger,strInfo.csrfToken)),{...setupEnv,ZS_APP_STAGE_SETUP_ONLY:'true'})).json();assert.equal(notEligible.data.setupAvailable,false);
 const strH={...headers(stranger,strInfo.csrfToken),'x-setup-authorization':key};
 assert.equal((await call(req('setup/admin','POST',strH,newAdmin),setupEnv)).status,403);
 assert.equal((await call(req('setup/admin','POST',kh,{...newAdmin,isAdmin:true}),setupEnv)).status,400);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM members').get().n,0);
 // An expiring/revoked session must not initialize the DB.
 revokeBeforeBusinessBatch=true;
 assert.equal((await call(req('setup/admin','POST',kh,newAdmin),setupEnv)).status,503);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM members').get().n,0);
 subject=sub;const realAdmin=await login(),ai=await session(realAdmin),ah=headers(realAdmin,ai.csrfToken),ak={...ah,'x-setup-authorization':key};
 assert.equal((await call(req('setup/admin','POST',ak,{...newAdmin,nameKana:'ひらがな'}),setupEnv)).status,400);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM members').get().n,0);
 const init=await call(req('setup/admin','POST',ak,newAdmin),setupEnv);
 assert.equal(init.status,201);const aReceipt=(await init.json()).data;assert.equal(aReceipt.state,'admin_ready');
 assert.equal((await call(req('setup/admin','POST',ak,newAdmin),setupEnv)).status,200);
 const lookupA=await call(req('setup/lookup','POST',ah,{operation:'setup.admin',operationId:newAdmin.operationId}),setupEnv);
 assert.equal((await lookupA.json()).data.response.memberId,aReceipt.memberId);
 assert.deepEqual((await (await call(req('setup/status','GET',ah),setupEnv)).json()).data,{state:'admin_ready',generation:1});
 const opening={operationId:'OP-SETUP-OPENING-0001',expectedGeneration:1,openingDate:'2026-11-24',amountYen:0};
 assert.equal((await call(req('setup/opening','POST',ah,{...opening,amountYen:null}),setupEnv)).status,400);
 // Post-commit lost session: read-only result recovery, never resend the write.
 revokeAfterBusinessBatch=true;
 const unknown=await call(req('setup/opening','POST',ah,opening),setupEnv);
 assert.equal(unknown.status,503);assert.equal((await unknown.json()).error,'result_unknown');
 assert.equal(sql.prepare('SELECT balance_yen FROM ledger_rows').get().balance_yen,0);
 const relogin=await login(),ri=await session(relogin),rh=headers(relogin,ri.csrfToken);
 const recovered=await call(req('setup/lookup','POST',rh,{operation:'setup.opening',operationId:opening.operationId}),setupEnv);
 const receipt=(await recovered.json()).data;assert.equal(receipt.status,'committed');assert.equal(receipt.response.amountYen,0);
 assert.deepEqual((await (await call(req('setup/status','GET',rh),setupEnv)).json()).data,{state:'ready',generation:2});
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM members').get().n,1);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM ledger_rows').get().n,1);
 assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM operation_audit WHERE operation IN ('setup.admin','setup.opening')").get().n,2);
 const scheduleEnv={...setupEnv,ZS_APP_STAGE_SCHEDULE_UI:'true'};
 const schedulePage=await worker(new Request(origin+'/d1-app/schedule/',{headers:rh}),scheduleEnv,{clock:()=>now});assert.equal(schedulePage.status,200);
 const scheduleHtml=await schedulePage.text();assert.match(scheduleHtml,/練習日程マスタ/);assert.match(scheduleHtml,/勤労福祉センター/);assert.match(scheduleHtml,/同じ操作を照合/);new (require('node:vm').Script)(scheduleHtml.match(/<script[^>]*>([\s\S]*?)<\/script>/)[1]);
 assert.equal((await worker(new Request(origin+'/d1-app/schedule/'),scheduleEnv,{clock:()=>now})).status,303);
 assert.equal((await worker(new Request(origin+'/d1-app/schedule/',{headers:rh}),setupEnv,{clock:()=>now})).status,404);
 const page=await worker(new Request(origin+'/d1-app/setup/'),setupEnv);
 assert.equal(page.status,200);const pageHtml=await page.text();
 assert.match(pageHtml,/初期残高登録/);assert.match(pageHtml,/同じ操作を照合/);assert.match(pageHtml,/type="date"/);
 assert.doesNotMatch(pageHtml,/id="amountYen"[^>]*value=/);
 // Exercise the actual inline client after browser reload; only operation
 // identity persists. The server receipt, not the local journal, unlocks it.
 const vm=require('node:vm'),journal='zs-app-initial-setup-pending-v1';
 const inline=pageHtml.match(/<script[^>]*>([\s\S]*?)<\/script>/)[1];
 function reloadClient(raw,reply){
  const nodes=new Map(),storage=new Map([[journal,raw]]),requests=[];
  const node=id=>{if(!nodes.has(id))nodes.set(id,{value:'',disabled:false,hidden:false,textContent:'',events:{},addEventListener(n,f){this.events[n]=f;},prepend(){},setAttribute(){}});return nodes.get(id);};
  vm.runInNewContext(inline,{document:{getElementById:node,createElement:()=>node('spinner')},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},AbortSignal,crypto:require('node:crypto').webcrypto,fetch:async(url,opts)=>{requests.push([url,opts]);return reply(url,opts);}});
  return {node,storage,requests,click:id=>node(id).events.click()};
 }
 const pendingJournal=JSON.stringify({operation:'setup.opening',operationId:opening.operationId});
 const restored=reloadClient(pendingJournal,(url,opts)=>{
  if(url.endsWith('/auth/session'))return Response.json({ok:true,data:{authenticated:true,csrfToken:'fresh-csrf'}});
  if(url.endsWith('/setup/lookup')){assert.equal(opts.headers['x-csrf-token'],'fresh-csrf');assert.deepEqual(JSON.parse(opts.body),JSON.parse(pendingJournal));return Response.json({ok:true,data:receipt});}
  if(url.endsWith('/setup/status'))return Response.json({ok:true,data:{state:'ready',generation:2}});
  throw Error('unexpected write');
 });
 assert.equal(restored.node('lookup').disabled,false);assert.equal(restored.node('commit').disabled,true);
 await restored.click('lookup');assert.match(restored.node('msg').textContent,/初期残高：0円/);assert.equal(restored.storage.get(journal),pendingJournal);assert.equal(restored.node('commit').disabled,true);
 await restored.click('refresh');assert.equal(restored.storage.has(journal),false);assert.equal(restored.node('commit').disabled,true);
 assert.ok(restored.requests.every(([url])=>!url.endsWith('/setup/admin')&&!url.endsWith('/setup/opening')));
 const unresolved=reloadClient(pendingJournal,(url)=>url.endsWith('/auth/session')?Response.json({ok:true,data:{authenticated:true,csrfToken:'fresh'}}):Response.json({ok:true,data:{status:'unknown'}}));
 await unresolved.click('lookup');assert.equal(unresolved.storage.get(journal),pendingJournal);assert.equal(unresolved.node('commit').disabled,true);assert.equal(unresolved.node('lookup').disabled,false);
 const corrupt=reloadClient('{bad',()=>{throw Error('no network');});assert.equal(corrupt.node('commit').disabled,true);assert.equal(corrupt.node('lookup').disabled,true);assert.equal(corrupt.requests.length,0);
 assert.equal((await worker(new Request(origin+'/d1-app/setup/'),{...setupEnv,ZS_APP_STAGE_AUTH_ONLY:'true'})).status,404);
 assert.equal((await worker(new Request(origin+'/d1-app/setup/'),env)).status,404);
 sql.close();
 sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');loadSchema();subject=sub;now=new Date('2026-11-24T03:00:00Z');await login();
 now=new Date(now.getTime()+901000); // no live browser session is used for deployment provisioning
 const pe={...setupEnv,ZS_APP_STAGE_SETUP_ONLY:'true',APP_NATIVE_BUSINESS_ENABLED:'false'};
 const ts=String(Math.floor(now.getTime()/1000)),sig=require('node:crypto').createHmac('sha256',env.APP_NATIVE_AUDIT_HMAC_KEY).update('zs-stage-provision-test-v1:'+origin+':'+ts).digest('hex');
 const preq=(proof=sig,body)=>new Request(origin+P+'internal/provision-test',{method:'POST',headers:{'x-zs-provision-time':ts,'x-zs-provision-proof':proof},...(body===undefined?{}:{body})});
 const provision=(request,e=pe)=>provisionApprovedStage(request,e,{clock:()=>now});
 assert.equal((await provision(preq('0'.repeat(64)))).status,403);
 assert.equal((await provision(preq(sig,'{}'))).status,403);
 assert.equal((await provision(preq(),{...pe,PHASE39_BOOTSTRAP_SUB_SHA256:'0'.repeat(64)})).status,403);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM members').get().n,0);
 const seeded=await provision(preq());assert.equal(seeded.status,201);assert.deepEqual(await seeded.json(),{ok:true,state:'ready'});
 assert.equal(sql.prepare('SELECT line_user_id FROM members').get().line_user_id,sub);
 assert.equal(sql.prepare('SELECT balance_yen FROM ledger_rows').get().balance_yen,1000);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM operation_audit').get().n,2);
 assert.equal((await provision(preq())).status,409);
 // LIFF SDK authentication is independently proved; no OIDC evidence created.
 sql.exec(fs.readFileSync(path.join(root,'d1-staging/app-native/liff-auth-schema-candidate.sql'),'utf8'));
 const le={...env,APP_NATIVE_LIFF_ENABLED:'true',APP_NATIVE_LIFF_ID:env.LINE_LOGIN_CHANNEL_ID+'-TestApp123',ZS_APP_STAGE_SCHEDULE_UI:'true'};
 const liffToken='fictional.payload.signature';let accessToken='fictional-access-token-12345',liffSubject=sub;
 const beforeAttempts=sql.prepare('SELECT COUNT(*) AS n FROM app_auth_attempts').get().n;
 let otherProfile=false,wrongChannel=false,providerCalls=0;
 const liffFetch=async(url,o)=>{
  providerCalls++;assert.equal(o.redirect,'manual');
  const u=new URL(url);
  if(u.pathname==='/oauth2/v2.1/verify'&&o.method==='POST'){
   assert.equal(o.body.get('id_token'),liffToken);assert.equal(o.body.has('nonce'),false);assert.equal(o.body.get('client_id'),env.LINE_LOGIN_CHANNEL_ID);
   return Response.json({iss:'https://access.line.me',aud:env.LINE_LOGIN_CHANNEL_ID,sub:liffSubject,iat:Math.floor(now.getTime()/1000)-1,exp:Math.floor(now.getTime()/1000)+600});
  }
  if(u.pathname==='/oauth2/v2.1/verify'){assert.equal(u.searchParams.get('access_token'),accessToken);return Response.json({client_id:wrongChannel?'9999999999':env.LINE_LOGIN_CHANNEL_ID,expires_in:500,scope:'openid profile'});}
  assert.equal(u.pathname,'/v2/profile');assert.equal(o.headers.authorization,'Bearer '+accessToken);return Response.json({userId:otherProfile?ordinary:liffSubject});
 };
 const lh={'x-zs-request':'1','sec-fetch-site':'same-origin',origin,'content-type':'application/json'};
 const lc=(p,h,body,e=le)=>handle(req(p,'POST',h,body),e,{fetchImpl:liffFetch,clock:()=>now});
 assert.equal((await lc('auth/liff/challenge',lh,{},env)).status,404);
 assert.equal((await lc('auth/liff/challenge',{...lh,origin:'https://foreign.invalid'},{})).status,403);
 const pageL=await worker(new Request(origin+'/d1-app/liff/?liff.state=%2F'),le);assert.equal(pageL.status,200);
 const lhtml=await pageL.text();assert.match(lhtml,/liff.init/);assert.match(lhtml,/getAccessToken/);assert.doesNotMatch(lhtml,/liff.state=%2F/);
 new (require('node:vm').Script)(lhtml.match(/<script nonce="[^"]+">([\s\S]*?)<\/script>/)[1]);
 // Execute the actual nonce-bearing LIFF page with fake SDK/fetch. Verify
 // fixed destinations only, after token exchange, without changing auth.
 const runEntry=async(env,query,secondary=query,failExchange=false)=>{
  const page=await worker(new Request(origin+'/d1-app/liff/'+query),env);
  assert.equal(page.status,200);const html=await page.text(),script=html.match(/<script nonce="[^"]+">([\s\S]*?)<\/script>/)[1];
  const order=[],status={};let target=null;
  const location={search:query,replace:p=>{order.push('navigate');target=p;}};
  const liff={init:async()=>{order.push('init');location.search=secondary;},isLoggedIn:()=>true,getIDToken:()=> 'fake-id-token',getAccessToken:()=> 'fake-access-token'};
  await require('node:vm').runInNewContext(script,{window:{liff},liff,location,document:{getElementById:()=>status},URLSearchParams,AbortSignal,setTimeout,clearTimeout,fetch:async(p,o)=>{
   const name=p.split('/').at(-1);order.push(name);assert.equal(o.credentials,'same-origin');
   if(name==='exchange'&&failExchange)return {ok:false};
   return {ok:true,json:async()=>({ok:true,data:{challenge:'fake-challenge'}})};
  }});
  assert.deepEqual(order,failExchange?['init','challenge','exchange']:['init','challenge','exchange','navigate']);
  return target;
 };
 assert.equal(await runEntry(le,'?entry=match'),'/d1-app/liff/live.html');
 assert.equal(await runEntry(le,'?entry=registration'),'/d1-app/liff/live.html');
 assert.equal(await runEntry(le,'?entry=management'),'/d1-app/liff/live.html');
 const newChallenge=async(browser,e=le)=>{
  const response=await lc('auth/liff/challenge',{...lh,...(browser?{cookie:browser}:{})},{},e);
  assert.equal(response.status,200);return {browser:cookie(response,'__Host-zs_app_browser'),challenge:(await response.json()).data.challenge};
 };
 const exchange=(x,h={},e=le)=>lc('auth/liff/exchange',{...lh,cookie:x.browser,...h},{challenge:x.challenge,idToken:liffToken,accessToken},e);
 // Stage diagnostics use the real handler and fixture database, never an upstream account.
 {
  const stage={...le,APP_NATIVE_MEMBER_ENABLED:'true'},miniMenu={menuEnabled:()=>true,MENU_CHANNEL:'1234567890'};
  let provider=0;
  const options={miniMenu,clock:()=>now,fetchImpl:async()=>{provider++;return Response.json({error:'fictional-private-detail'},{status:400});}};
  const request=(name,h=lh,body={})=>req('miniapp-menu/'+name,'POST',h,body);
  const started=await handle(request('challenge'),stage,options);assert.equal(started.status,200);
  const browser=cookie(started,'__Host-zs_app_browser'),{data:{challenge}}=await started.json();
  const body={challenge,idToken:liffToken,accessToken};
  const missing=await handle(request('exchange',lh,body),stage,options);assert.equal(missing.status,401);assert.equal(missing.headers.has('set-cookie'),false);
  assert.deepEqual(await missing.json(),{ok:false,error:'unauthorized',detail:'LOCAL_SESSION'});assert.equal(provider,0);
  const invalid=await handle(request('exchange',{...lh,cookie:browser},body),stage,options);assert.equal(invalid.status,401);assert.equal(invalid.headers.has('set-cookie'),false);
  assert.deepEqual(await invalid.json(),{ok:false,error:'unauthorized',detail:'LINE_PROOF'});assert.equal(provider,2);
  const disabled=await handle(request('exchange',{...lh,cookie:browser},body),stage,{...options,miniMenu:undefined});
  assert.equal(disabled.status,404);assert.deepEqual(await disabled.json(),{ok:false,error:'not_found'});assert.equal(provider,2);
 }
 const la=await newChallenge(),lb=await newChallenge();
 const regularDenial=await exchange(la,{cookie:lb.browser});assert.equal(regularDenial.status,401);assert.deepEqual(await regularDenial.json(),{ok:false,error:'unauthorized'});assert.equal(providerCalls,0);
 otherProfile=true;assert.equal((await exchange(la)).status,401);otherProfile=false;
 const count=providerCalls;assert.equal((await exchange(la)).status,401);assert.equal(providerCalls,count);
 wrongChannel=true;assert.equal((await exchange(lb)).status,401);wrongChannel=false;
 const good=await newChallenge(la.browser);
 const got=await exchange(good);assert.equal(got.status,200);
 const ls={browser:good.browser,session:cookie(got,'__Host-zs_app_session')};
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM app_auth_attempts').get().n,beforeAttempts);
 const r2=await exchange(await newChallenge(lb.browser));assert.equal(r2.status,401);
 const li=await (await handle(req('auth/session','GET',headers(ls)),le,{clock:()=>now})).json();assert.equal(li.data.admin,true);
 const lHead=headers(ls,li.data.csrfToken);
 const liffHome=await worker(new Request(origin+'/d1-app/liff/live.html',{headers:lHead}),le,{clock:()=>now,legacyAssets:{'live.html':'<a href="/d1-app/">標準ホーム</a>'}});
 assert.equal(liffHome.status,200);assert.match(await liffHome.text(),/href="\/d1-app\/liff\/"/);
 const rotated=await exchange(await newChallenge(good.browser));assert.equal(rotated.status,200);
 const ls2={browser:good.browser,session:cookie(rotated,'__Host-zs_app_session')};
 assert.equal((await handle(req('auth/session','GET',headers(ls)),le,{clock:()=>now})).status,401);
 const li2=await (await handle(req('auth/session','GET',headers(ls2)),le,{clock:()=>now})).json();assert.equal(li2.data.admin,true);
 const liveHead=headers(ls2,li2.data.csrfToken);
 const roster=await (await lc('member/manage/list',liveHead,{})).json();assert.equal(roster.data.readOnly,true);assert.equal(roster.data.members.length,1);assert.equal(roster.data.members[0].role,'admin');assert.equal(roster.data.withdrawEnabled,false);
 assert.equal((await lc('member/manage/list',liveHead,{role:'admin'})).status,400);
 assert.equal((await lc('member/manage/role',liveHead,{})).status,404);
 const lAdd={operationId:'OP-LIFF-ADD-00001',practiceId:'PR-LIFF-0000001',date:'2026-12-01',place:'架空会場',startTime:'09:00',endTime:'13:00',hours:4,remark:''};
 assert.equal((await lc('schedule/add',liveHead,lAdd)).status,200);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM practices').get().n,1);
 assert.equal((await lc('schedule/list',liveHead,{})).status,200);
 const inquiry=await (await lc('schedule/inquiry',liveHead,{})).json();assert.match(inquiry.data.text,/2026年12月/);assert.match(inquiry.data.text,/受付前/);assert.doesNotMatch(inquiry.data.text,/PR-LIFF|OP-LIFF/);
 const blockedAdd={...lAdd,operationId:'OP-LIFF-ADD-00002',practiceId:'PR-LIFF-0000002',date:'2026-12-02'};
 revokeLiffBeforeBatch=true;
 assert.equal((await lc('schedule/add',liveHead,blockedAdd)).status,503);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM practices').get().n,1);
 // Same token after server-side revoke is refused; never restore revoked authority.
 assert.equal((await exchange(await newChallenge(good.browser))).status,401);
 assert.equal((await handle(req('auth/session','GET',headers(ls)),le,{clock:()=>now})).status,401);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM app_auth_attempts').get().n,beforeAttempts);

 {
 // Dedicated member lifecycle with BOTH genuine session issuance paths and
 // the actual HTTP handlers. All data and provider responses are synthetic.
 sql.exec(fs.readFileSync(path.join(root,'d1-staging/app-native/member-guards-candidate.sql'),'utf8'));
 const me={...le,APP_NATIVE_MEMBER_ENABLED:'true',APP_NATIVE_PARTICIPATION_ENABLED:'true',APP_NATIVE_COLLECTION_ENABLED:'true',APP_NATIVE_LEDGER_ENABLED:'true',APP_NATIVE_MATCH_ENABLED:'true'};
 assert.equal(await runEntry(me,'?entry=registration'),'/d1-app/liff/registration.html');
 assert.equal(await runEntry(me,'?entry=match'),'/d1-app/liff/match-view.html');assert.equal(await runEntry(me,'?entry=matchManage'),'/d1-app/liff/match.html?from=line');assert.equal(await runEntry(me,'?liff.state='+encodeURIComponent('?entry=matchManage')),'/d1-app/liff/match.html?from=line');assert.equal(await runEntry(me,'?entry=matchManageMenu'),'/d1-app/liff/match.html');
 assert.equal(await runEntry(me,'?entry=attendance'),'/d1-app/liff/attendance.html');
 const focus='PR-LIFF-0000001',focused='/d1-app/liff/attendance.html?practiceId='+focus;
 assert.equal(await runEntry(me,'?entry=attendance&practiceId='+focus),focused);
 assert.equal(await runEntry(me,'?liff.state='+encodeURIComponent('?entry=attendance&practiceId='+focus)),focused);
 for(const q of ['?entry=attendance&practiceId=bad','?entry=attendance&practiceId='+focus+'&practiceId='+focus])assert.equal(await runEntry(me,q),'/d1-app/liff/attendance.html');
 assert.equal(await runEntry(le,'?entry=attendance&practiceId='+focus),'/d1-app/liff/live.html');

 for(const key of ['cash','ledger','participantManage','reimbursement','tournament','adminManagement','dutyManagement'])assert.equal(await runEntry(me,'?entry='+key),'/d1-app/liff/live.html?screen='+key);
 assert.equal(await runEntry(me,'?entry=visitor'),'/d1-app/liff/visitor.html');
 assert.equal(await runEntry(me,'?entry=visitorAdmin'),'/d1-app/liff/visitor-admin.html');
 assert.equal(await runEntry(me,'?entry=access'),'/d1-app/liff/access.html');
 assert.equal(await runEntry(me,'?entry=visitorAdmin&practiceId=PR-TEST'),'/d1-app/liff/visitor-admin.html?practiceId=PR-TEST');
 assert.equal(await runEntry(me,'?entry=visitorAdmin','?liff.state='+encodeURIComponent('?entry=visitorAdmin&practiceId=PR-TEST')),'/d1-app/liff/visitor-admin.html?practiceId=PR-TEST');
 assert.equal(await runEntry(me,'?entry=scheduleMaster'),'/d1-app/liff/schedule-master.html');
 assert.equal(await runEntry(le,'?entry=scheduleMaster'),'/d1-app/liff/live.html');
 assert.equal(await runEntry(le,'?entry=visitorAdmin'),'/d1-app/liff/live.html');
 assert.equal(await runEntry(le,'?entry=visitor'),'/d1-app/liff/live.html');
 assert.equal(await runEntry(le,'?entry=attendance'),'/d1-app/liff/live.html');
 assert.equal(await runEntry(me,'?entry=attendance','?entry=attendance',true),null);
 assert.equal(await runEntry(me,'?liff.state=%2F%3Fentry%3Dattendance','?entry=attendance'),'/d1-app/liff/attendance.html');
 assert.equal(await runEntry(me,'?liff.state=%2F%3Fentry%3Dattendance'),'/d1-app/liff/attendance.html');
 for(const q of ['?entry=https%3A%2F%2Fevil.invalid','?entry=match&entry=registration','?entry=match&liff.state=%3Fentry%3Dregistration','?liff.state=%2Fother%3Fentry%3Dmatch','?entry=__proto__','?entry=constructor'])assert.equal(await runEntry(me,q),'/d1-app/liff/live.html');
 assert.equal(await runEntry(me,'?entry=match','?entry=match',true),null);
 assert.equal((await handle(req('auth/session','GET',headers(ls2)),me,{clock:()=>now})).status,401);
 subject=sub;const adminM=await login(me),adminI=await session(adminM,me),ah=headers(adminM,adminI.csrfToken);
 assert.equal(adminI.memberManagementAvailable,true);
 assert.equal((await lc('my-smash/activity',ah,{year:2026,before:null},me)).status,404);
 assert.equal((await lc('my-smash/matches',ah,{year:2026,before:null},me)).status,404);
 const tourEnv={...me,APP_NATIVE_TOURNAMENT_ENABLED:'true'};
 const tourReq=(p,body,head=ah,e=tourEnv)=>lc('tournament/'+p,head,body,e);
 assert.equal((await tourReq('list',{year:null},ah,me)).status,404);
 assert.equal((await tourReq('list',{year:null},lh)).status,401);
 assert.equal((await tourReq('list',{year:null},{...ah,'x-csrf-token':'wrong'})).status,403);
 sql.exec(fs.readFileSync(path.join(root,'d1-staging/app-native/my-smash-candidate.sql'),'utf8'));
 assert.equal((await session(adminM,tourEnv)).tournamentAvailable,true);
 const tourBody={action:'save',operationId:'TOUR-HTTP-00000001',eventId:'TE-HTTP-00000001',expectedVersion:0,date:'2026-11-24',name:'架空市大会',memo:'',memberIds:[adminI.memberId]};
 const tourWrite=await tourReq('change',tourBody);assert.equal(tourWrite.status,200);assert.equal((await tourWrite.json()).data.version,1);
 const tourList=await tourReq('list',{year:2026});assert.equal(tourList.status,200);assert.equal((await tourList.json()).data.events[0].eventId,tourBody.eventId);
 const tourLookup=await tourReq('lookup',{operationId:tourBody.operationId});assert.equal((await tourLookup.json()).data.found,true);
 assert.equal((await tourReq('change',{...tourBody,memo:'変更'})).status,409);
 const tourDuplicate={...tourBody,operationId:'TOUR-HTTP-DUPLICATE',eventId:'TE-HTTP-DUPLICATE'};
 const tourDup=await tourReq('change',tourDuplicate);assert.equal(tourDup.status,409);assert.equal((await tourDup.json()).detail,'TOURNAMENT_DUPLICATE');
 const tourCancel={operationId:tourDuplicate.operationId,eventId:tourDuplicate.eventId,version:1,deleted:false,cancel:true};
 const tourCancelled=await tourReq('lookup',tourCancel);assert.equal(tourCancelled.status,200);assert.equal((await tourCancelled.json()).data.result.cancelled,true);
 const tourBlocked=await tourReq('change',tourDuplicate);assert.equal(tourBlocked.status,409);assert.equal((await tourBlocked.json()).detail,'TOURNAMENT_CANCELLED');
 const tourCommitted=await tourReq('lookup',{operationId:tourBody.operationId,eventId:tourBody.eventId,version:1,deleted:false,cancel:true});assert.equal((await tourCommitted.json()).data.result.cancelled,undefined);
 assert.equal((await tourReq('change',{action:'delete',operationId:'TOUR-HTTP-00000002',eventId:tourBody.eventId,expectedVersion:1})).status,200);
 assert.equal((await (await tourReq('list',{year:null})).json()).data.events.length,0);
 console.log('Tournament HTTP: default off, session/CSRF, admin registration/list/lookup/deletion PASS (SQLite only)');
 // Exercise actual authenticated membership HTTP handlers with the
 // dedicated rich-menu integration enabled and an isolated fake LINE API.
 const rm=await import('../d1-staging/app-native/rich-menu.mjs');
 const menuEnv={...me,LINE_LOGIN_CHANNEL_ID:rm.STAGE_LIFF.split('-')[0],APP_NATIVE_LIFF_ID:rm.STAGE_LIFF,ZS_APP_STAGE_MESSAGING_ENABLED:'true',ZS_APP_STAGE_MEMBER_ENABLED:'true',APP_NATIVE_MESSAGING_CHANNEL_ID:rm.STAGE_CHANNEL,APP_NATIVE_MESSAGING_BOT_ID:'U'+'f'.repeat(32),APP_NATIVE_MESSAGING_SECRET:'3'.repeat(32)};
 const menuRecords=Object.values(rm.menuDefinitions()).map((def,i)=>({richMenuId:'richmenu-'+String(i+1).padStart(32,'0'),...def})),menuLinks=new Map(),menuTasks=[],menuToken='T'.repeat(60),visitorNotices=[];let visitorNoticeFailure=false;
 const menuFetch=async(url,o)=>{
  if(url.endsWith('/oauth2/v3/token'))return Response.json({access_token:menuToken,token_type:'Bearer',expires_in:900});
  assert.equal(o.headers.authorization,'Bearer '+menuToken);
  if(url.endsWith('/message/push')||url.endsWith('/message/multicast')){assert.equal(o.method,'POST');assert.match(o.headers['X-Line-Retry-Key'],/^[a-f0-9-]{36}$/i);visitorNotices.push({url,body:JSON.parse(o.body)});if(visitorNoticeFailure)return Response.json({}, {status:429});return Response.json({});}
  if(url.endsWith('/richmenu/list'))return Response.json({richmenus:menuRecords});
  const a=/^\/v2\/bot\/user\/(U[0-9a-f]{32})\/richmenu(?:\/(richmenu-[0-9a-f]{32}))?$/.exec(new URL(url).pathname);assert.ok(a);
  if(o.method==='GET')return menuLinks.has(a[1])?Response.json({richMenuId:menuLinks.get(a[1])}):new Response(null,{status:404});
  assert.equal(o.method,'POST');menuLinks.set(a[1],a[2]);return Response.json({});
 };
 const doM=(p,head,body)=>handle(req(p,'POST',head,body),menuEnv,{clock:()=>now,fetchImpl:menuFetch,waitUntil:t=>menuTasks.push(t)});
 const mData=async(p,head,body,code=200)=>{const n=menuTasks.length,res=await doM(p,head,body);assert.equal(res.status,code,p);if(code!==200)assert.equal(menuTasks.length,n,'failed mutation must not enqueue menu sync');await Promise.all(menuTasks.slice(n));return (await res.json()).data;};
 const menuRole=subject=>menuRecords.find(x=>x.richMenuId===menuLinks.get(subject))?.name;
 const rosterM=await mData('member/manage/list',ah,{});assert.equal(rosterM.readOnly,false);assert.equal(rosterM.withdrawEnabled,true);
 const adminId=rosterM.actorMemberId;assert.ok(adminId);
 const newSub='U'+'c'.repeat(32);liffSubject=newSub;accessToken='fictional-new-applicant-access-12345';
 const applicantBrowser=await newChallenge(undefined,me);
 const applicantLogin=await exchange(applicantBrowser,{},me);assert.equal(applicantLogin.status,200);
 const applicant={browser:applicantBrowser.browser,session:cookie(applicantLogin,'__Host-zs_app_session')};
 const applicantInfo=await session(applicant,me);assert.equal(applicantInfo.active,false);
 const ph=headers(applicant,applicantInfo.csrfToken);
 const attendancePage='/d1-app/liff/attendance.html',attendanceAssets={'attendance.html':'<body data-liff-id="">standalone attendance</body>'};
 const attendancePageReq=(head={},query='')=>worker(new Request(origin+attendancePage+query,{headers:head}),me,{clock:()=>now,legacyAssets:attendanceAssets});
 assert.equal((await attendancePageReq()).headers.get('location'),'/d1-app/liff/?entry=attendance');
 assert.equal((await attendancePageReq({},'?practiceId='+focus)).headers.get('location'),'/d1-app/liff/?entry=attendance&practiceId='+focus);
 assert.equal((await attendancePageReq(ph,'?practiceId='+focus)).headers.get('location'),'/d1-app/liff/registration.html');
 assert.equal((await attendancePageReq({},'?practiceId=bad')).status,404);
 assert.equal((await attendancePageReq({},'?practiceId='+focus+'&extra=1')).status,404);

 assert.equal((await attendancePageReq(ph)).headers.get('location'),'/d1-app/liff/registration.html');
 const visitorPageReq=(head={})=>worker(new Request(origin+'/d1-app/liff/visitor.html',{headers:head}),me,{clock:()=>now,legacyAssets:{'visitor.html':'<body data-liff-id="">standalone visitor</body>'}});
 assert.equal((await visitorPageReq()).headers.get('location'),'/d1-app/liff/?entry=visitor');
 assert.equal((await visitorPageReq(ph)).status,403);
 assert.equal((await visitorPageReq(ah)).headers.get('location'),'/d1-app/liff/?entry=visitor');
 const visitorAdminPageReq=(head={},query='')=>worker(new Request(origin+'/d1-app/liff/visitor-admin.html'+query,{headers:head}),me,{clock:()=>now,legacyAssets:{'visitor-admin.html':'<body data-liff-id="">standalone admin visitor</body>'}});
 assert.equal((await visitorAdminPageReq()).headers.get('location'),'/d1-app/liff/?entry=visitorAdmin');
 assert.equal((await visitorAdminPageReq(ph)).status,403);assert.equal((await visitorAdminPageReq(ph,'?practiceId=PR-TEST')).status,403);assert.equal((await visitorAdminPageReq({},'?practiceId=PR-TEST')).headers.get('location'),'/d1-app/liff/?entry=visitorAdmin&practiceId=PR-TEST');
 const accessPageReq=(head={})=>worker(new Request(origin+'/d1-app/liff/access.html',{headers:head}),me,{clock:()=>now,legacyAssets:{'live.html':'<body>authority</body>'}});
 assert.equal((await accessPageReq(ph)).status,403);assert.equal((await accessPageReq()).headers.get('location'),'/d1-app/liff/?entry=access');
 assert.equal((await visitorAdminPageReq(ah)).headers.get('location'),'/d1-app/liff/?entry=visitorAdmin');
 assert.equal((await attendancePageReq(ah)).headers.get('location'),'/d1-app/liff/?entry=attendance');
 assert.equal((await worker(new Request(origin+'/d1-app/liff/live.html',{headers:ph}),me,{clock:()=>now,legacyAssets:{'live.html':'standard'}})).headers.get('location'),'/d1-app/liff/registration.html');
 const registrationPage=await worker(new Request(origin+'/d1-app/liff/registration.html',{headers:ph}),me,{clock:()=>now,legacyAssets:{'registration.html':'existing registration'}});
  assert.equal(registrationPage.status,200);
  assert.match(registrationPage.headers.get('content-security-policy'),/script-src 'self' https:\/\/static\.line-scdn\.net;/);
  assert.match(registrationPage.headers.get('content-security-policy'),/connect-src 'self';/);
 assert.equal((await mData('member/status',ph,{})).status,'not_requested');
 assert.equal(menuRole(newSub),'ZS-D1-STAGE-v1-registration');
 await mData('member/manage/list',ph,{},403);
 await mData('member/apply',ph,{displayName:'架空 花子',nameKana:'ひらがな'},400);
 await mData('member/apply',ph,{displayName:'架空 花子',nameKana:'ｶｸｳﾊﾅｺ',role:'admin'},400);
 revokeLiffBeforeBatch=true;
 await mData('member/apply',ph,{displayName:'架空 花子',nameKana:'ｶｸｳﾊﾅｺ'},503);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM registration_requests').get().n,0);
 // Revocation means fresh provider token required.
 accessToken='fictional-new-applicant-access-67890';
 const fresh=await exchange(await newChallenge(applicant.browser,me),{},me);assert.equal(fresh.status,200);
 const ap2={browser:applicant.browser,session:cookie(fresh,'__Host-zs_app_session')};
 const ap2i=await session(ap2,me),ph2=headers(ap2,ap2i.csrfToken);
 assert.equal((await mData('member/apply',ph2,{displayName:'架空 花子',nameKana:'ｶｸｳﾊﾅｺ'})).status,'pending');
 assert.equal((await mData('member/apply',ph2,{displayName:'別名',nameKana:'ベツメイ'})).status,'pending');
 let pendingM=(await mData('member/manage/list',ah,{})).pending;
 assert.equal(pendingM.length,1);assert.equal(pendingM[0].name,'架空花子');assert.equal(pendingM[0].nameKana,'カクウハナコ');
 const reqId=pendingM[0].requestId;
 const reject={requestId:reqId,approve:false,operationId:'OP-SYN-REJECT-0001'};
 await mData('member/manage/decide',ah,reject);
 assert.equal((await mData('member/status',ph2,{})).status,'rejected');
 assert.equal((await mData('member/apply',ph2,{displayName:'架空 花子',nameKana:'カクウハナコ'})).status,'pending');
 pendingM=(await mData('member/manage/list',ah,{})).pending;assert.equal(pendingM.length,1);
 const approve={requestId:pendingM[0].requestId,approve:true,operationId:'OP-SYN-APPROVE-0001'};
 sql.exec("CREATE TRIGGER test_member_audit_failure BEFORE INSERT ON operation_audit WHEN NEW.operation='member.manage.decide' BEGIN SELECT RAISE(ABORT,'TEST'); END");
 await mData('member/manage/decide',ah,approve,503);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM members').get().n,1);
 assert.equal((await mData('member/manage/list',ah,{})).pending.length,1);
 sql.exec('DROP TRIGGER test_member_audit_failure');
 assert.equal((await mData('member/manage/decide',ah,approve)).status,'approved');
 assert.equal(menuRole(newSub),'ZS-D1-STAGE-v2-member');
 assert.equal((await mData('member/manage/decide',ah,approve)).status,'approved');
 assert.equal((await mData('member/manage/lookup',ah,{action:'decide',targetId:approve.requestId,operationId:approve.operationId})).status,'committed');
 assert.equal((await mData('member/status',ph2,{})).status,'approved');
 await mData('schedule/list',ph2,{},401);
 assert.equal((await session(ap2,me)).active,false);
 const registeredMembers=(await mData('member/manage/list',ah,{})).members;
  const bootstrapMember=registeredMembers.find(x=>x.memberId===adminId);
  const bootstrapAudit=sql.prepare("SELECT timestamp_raw FROM operation_audit WHERE operation='setup.admin' AND actor_member_id=? AND target_id='app'").get(adminId);
  assert.ok(bootstrapAudit?.timestamp_raw);
  assert.equal(bootstrapMember.registeredAt,bootstrapAudit.timestamp_raw);
  const newMember=registeredMembers.find(x=>x.memberId!==adminId);
 assert.equal(newMember.role,'member');assert.ok(newMember.registeredAt);
 const editM={memberId:newMember.memberId,displayName:'架空 次郎',expectedName:newMember.name,nameKana:'カクウジロウ',expectedKana:newMember.nameKana,operationId:'OP-SYN-MEMBER-EDIT-1'};
 await mData('member/manage/edit',ah,{...editM,nameKana:'ひらがな'},400);
 await mData('member/manage/edit',ah,editM);
 assert.equal(sql.prepare('SELECT display_name FROM registration_requests WHERE member_id=?').get(newMember.memberId).display_name,'架空次郎');
 await mData('member/manage/edit',ah,{...editM,operationId:'OP-SYN-MEMBER-EDIT-2'},409);
 const role=(mid,from,to,op)=>({memberId:mid,expectedRole:from,role:to,operationId:op});
 await mData('member/manage/role',ah,role(adminId,'admin','member','OP-SYN-SELF-DEMOTE1'),403);
 await mData('member/manage/role',ah,role(newMember.memberId,'member','duty','OP-SYN-DUTY-ROLE1'));
 assert.equal(menuRole(newSub),'ZS-D1-STAGE-v2-manager');
 await mData('member/manage/role',ah,role(newMember.memberId,'member','admin','OP-SYN-STALE-ROLE1'),409);
 await mData('member/manage/role',ah,role(newMember.memberId,'duty','admin','OP-SYN-ADMIN-ROLE1'));
 const withdrawal={memberId:newMember.memberId,confirmMemberId:newMember.memberId,operationId:'OP-SYN-MEMBER-EXIT1'};
 await mData('member/manage/withdraw',ah,withdrawal,403);
 await mData('member/manage/role',ah,role(newMember.memberId,'admin','member','OP-SYN-MEMBER-ROLE1'));
 assert.equal(menuRole(newSub),'ZS-D1-STAGE-v2-member');
 const promotedLogin=await exchange(await newChallenge(ap2.browser,me),{},me);assert.equal(promotedLogin.status,200);
 const boundUser={browser:ap2.browser,session:cookie(promotedLogin,'__Host-zs_app_session')};
 const boundI=await session(boundUser,me),bh=headers(boundUser,boundI.csrfToken);assert.equal(boundI.active,true);assert.equal(boundI.admin,false);
 { // Actual existing authentication, session, member and entry HTTP handlers.
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'zs-entry-fixture-')),file=path.join(dir,'entry.sqlite'),original=sql;
  try{
   sql.prepare('VACUUM INTO ?').run(file);sql=new DatabaseSync(file);sql.exec('PRAGMA foreign_keys=ON');
   sql.exec(fs.readFileSync(path.join(root,'d1-staging/app-native/tournament-entry-schema-candidate.sql'),'utf8'));
   sql.exec('BEGIN IMMEDIATE');sql.exec(require('../scripts/tournament-entry-deployment-witness.cjs').migrationSql());sql.exec('COMMIT');
   // D1 includes results:[] for successful mutations; retain all existing fences.
   const entryDb={...db,batch:async ss=>(await db.batch(ss)).map(x=>({...x,results:x.results??[]}))};
   const ee={...me,APP_NATIVE_BFF_DB:entryDb,APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'true'};
   const reqEntry=(p,h,b,e=ee)=>lc('tournament-entry/'+p,h,b,e);
   const data=async(p,h,b,expected=200)=>{const r=await reqEntry(p,h,b),j=await r.json();assert.equal(r.status,expected,p+': '+JSON.stringify(j));return j.data;};
   assert.equal((await reqEntry('list',bh,{},me)).status,404);
   assert.equal((await reqEntry('list',{origin,'x-zs-request':'1','content-type':'application/json'},{})).status,401);
   assert.equal((await reqEntry('list',{...bh,'x-csrf-token':'wrong'},{})).status,403);
   assert.equal((await session(boundUser,ee)).tournamentEntryAvailable,true);
   assert.equal((await reqEntry('profiles',bh,{})).status,403);
   // Use the actual outer deployment Worker, not only the inner BFF. The
   // fixture's session is unchanged; only the synthetic origin/guard is set.
   const {handleBusinessStage}=await import('../d1-staging/app-native/business-stage-worker.mjs');
   const {entryRoutes}=await import('../d1-staging/app-native/tournament-entry-routes.mjs');
   const stageOrigin='https://zenryoku-smash-app-native-business-stage.fixture.workers.dev';
   sql.exec("CREATE TABLE IF NOT EXISTS zs_app_business_stage_guard(marker TEXT PRIMARY KEY,auth_only INTEGER NOT NULL); INSERT OR IGNORE INTO zs_app_business_stage_guard(marker,auth_only) VALUES('ZS_APP_NATIVE_BUSINESS_STAGE_20261124',1)");
   const stageEnv={...ee,APP_NATIVE_BFF_ORIGIN:stageOrigin,APP_NATIVE_BUSINESS_ENABLED:'false',ZS_APP_STAGE_AUTH_ONLY:'true',ZS_APP_STAGE_SETUP_ONLY:'true',APP_NATIVE_SETUP_ENABLED:'true',PHASE39_BOOTSTRAP_KEY:'a'.repeat(64),PHASE39_BOOTSTRAP_SUB_SHA256:'b'.repeat(64),ZS_APP_STAGE_MEMBER_ENABLED:'true'};
   const associationOrigin='https://ichikawabad.cloudfree.jp';let associationCalls=[];
   const stageEntry=(route,head,body,fetcher,env=stageEnv)=>handleBusinessStage(new Request(stageOrigin+P+'tournament-entry/'+route,{method:'POST',headers:{...head,origin:stageOrigin},body:JSON.stringify(body)}),env,{clock:()=>now,fetchImpl:fetcher,entryReleasePaused:false});
   const noUpstream=async()=>{throw Error('anonymous or forbidden request must never fetch upstream');};
   const anonymous={'x-zs-request':'1','content-type':'application/json','sec-fetch-site':'same-origin'};
   for(const route of entryRoutes(P).values())assert.equal((await stageEntry(route.name,anonymous,{},noUpstream)).status,401,'outer Worker must route '+route.name);
   for(const route of ['association-list','association-detail'])assert.equal((await stageEntry(route,anonymous,{},noUpstream,{...stageEnv,APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'false'})).status,404);
   assert.equal((await stageEntry('unknown',anonymous,{},noUpstream)).status,404);
   // Real release policy (no override): stale clients and ordinary users
   // cannot invoke entry business routes or upstream association requests.
   const pausedRequest=(url,method='GET',head={},body=null)=>handleBusinessStage(new Request(stageOrigin+url,{method,headers:{...head,origin:stageOrigin},...(body===null?{}:{body:JSON.stringify(body)})}),stageEnv,{clock:()=>now,fetchImpl:noUpstream,legacyAssets:{'d1-tournament-entry-documents.js':'fixture','d1-tournament-entry-export.js':'fixture'}});
   for(const route of entryRoutes(P).values()){
    const expected=route.name==='lookup'?401:404;
    assert.equal((await pausedRequest(P+'tournament-entry/'+route.name,'POST',anonymous,{})).status,expected,route.name);
    if(route.name!=='lookup')assert.equal((await pausedRequest(P+'tournament-entry/'+route.name,'POST',ah,{})).status,404,route.name);
   }
   for(const path of ['/d1-app/liff/tournament-entry.html','/d1-app/liff/tournament-entry.html?view=history&returnTo=smash','/d1-app/liff/tournament-entry.html?view=manage&returnTo=management','/d1-app/liff/?entry=tournamentEntry','/d1-app/liff/?liff.state='+encodeURIComponent('/?entry=tournamentEntry'),' /d1-app/liff/registration.html?entry=tournamentEntry'.trim()]){
    const response=await pausedRequest(path);assert.equal(response.status,200,path);assert.match(await response.text(),/大会エントリー機能は準備中です/);
   }
   for(const name of ['d1-tournament-entry-documents.js','d1-tournament-entry-export.js'])assert.equal((await pausedRequest('/d1-app/liff/'+name)).status,404);
   assert.equal((await pausedRequest(P+'tournament-entry/lookup','POST',ah,{operationId:'entry-pause-lookup-fixture',kind:'tournament'})).status,200);
   assert.equal(associationCalls.length,0);
   // Same outer Worker, now with the exact stage identity and generated HTTP opt-in.
   // The auth fixture's original tokens are not valid for this different identity.
   const validationEnv={...stageEnv,LINE_LOGIN_CHANNEL_ID:'2012771887',APP_NATIVE_LIFF_ID:'2012771887-50YzlwL5',APP_NATIVE_MESSAGING_CHANNEL_ID:'2012782629'};
   const validationRequest=(url,method='GET',head={},body=null,e=validationEnv)=>handleBusinessStage(new Request(stageOrigin+url,{method,headers:{...head,origin:stageOrigin},...(body===null?{}:{body:JSON.stringify(body)})}),e,{clock:()=>now,fetchImpl:noUpstream,entryStageValidation:true,legacyAssets:{'d1-tournament-entry-documents.js':'fixture','d1-tournament-entry-export.js':'fixture'}});
   for(const route of entryRoutes(P).values())assert.equal((await validationRequest(P+'tournament-entry/'+route.name,'POST',anonymous,{})).status,401,route.name);
   for(const name of ['d1-tournament-entry-documents.js','d1-tournament-entry-export.js']){const result=await validationRequest('/d1-app/liff/'+name);assert.equal(result.status,200);assert.equal(await result.text(),'fixture');}
   for(const flag of ['APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED','APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_ENABLED','APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED','APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED'])assert.equal((await validationRequest(P+'tournament-entry/list','POST',anonymous,{}, {...validationEnv,[flag]:'true'})).status,404,flag);
   const menuPair={...validationEnv,APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED:'true'};
   assert.equal((await validationRequest(P+'tournament-entry/list','POST',anonymous,{},menuPair)).status,404,'no separate build menu opt-in');
   // Actual outer Worker, exact menu-only exception and signed Webhook; synthetic LINE.
   const tallFixture='2012771887-TallTest',menuStage={...menuPair,ZS_APP_STAGE_MESSAGING_ENABLED:'true',ZS_APP_STAGE_CRON_ENABLED:'true',APP_NATIVE_MESSAGING_BOT_ID:menuEnv.APP_NATIVE_MESSAGING_BOT_ID,APP_NATIVE_MESSAGING_SECRET:menuEnv.APP_NATIVE_MESSAGING_SECRET,APP_NATIVE_PARTICIPANT_TALL_LIFF_ID:tallFixture};
   const optMenu={clock:()=>now,entryStageValidation:true,entryStageMenuValidation:true};
   const menuHttp=e=>handleBusinessStage(new Request(stageOrigin+P+'tournament-entry/list',{method:'POST',headers:{...anonymous,origin:stageOrigin},body:'{}'}),e,{...optMenu,fetchImpl:noUpstream});
   assert.equal((await menuHttp(menuStage)).status,401);
   for(const flag of ['APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED','APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_ENABLED'])assert.equal((await menuHttp({...menuStage,[flag]:'true'})).status,404);
   // #1121 exact staged benefits policy: real outer Worker, anonymous
   // requests and partial/invalid bindings cannot send or grant anything.
   const benefitEnv={...menuStage,APP_NATIVE_MY_SMASH_ENABLED:'true',APP_NATIVE_MY_SMASH_STORE_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_FROM:'2026-12-15T15:00:00.000Z'};
   const benefitHttp=e=>handleBusinessStage(new Request(stageOrigin+P+'tournament-entry/list',{method:'POST',headers:{...anonymous,origin:stageOrigin},body:'{}'}),e,{...optMenu,entryStageBenefitsValidation:true,fetchImpl:noUpstream});
   assert.equal((await menuHttp(benefitEnv)).status,404,'old build cannot activate new effects');
   assert.equal((await benefitHttp(benefitEnv)).status,401);
   for(const patch of [{APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_FROM:undefined},{APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_FROM:'invalid'},{APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED:undefined},{APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_ENABLED:'invalid'}])assert.equal((await benefitHttp({...benefitEnv,...patch})).status,404);
   for(const patch of [{APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED:'false'},{APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_ENABLED:'false'},{APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED:'false',APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_ENABLED:'false'}])assert.equal((await benefitHttp({...benefitEnv,...patch})).status,401);
   const rec=menuRecords.map(x=>({...x})),alias=[],byVersion={},linked=new Map(),tasks=[],png=new Uint8Array(128);png.set([137,80,78,71,13,10,26,10]);const pngView=new DataView(png.buffer);pngView.setUint32(16,1200);pngView.setUint32(20,810);
   let serial=100,menuWrites=0,providerCalls=0,messageCalls=0;
   for(const v of [10,11,12,14,15]){byVersion[v]={};for(const [k,d] of Object.entries(rm.tabbedDefinitions(rm.STAGE_LIFF,tallFixture,v))){const id='richmenu-'+(++serial).toString(16).padStart(32,'0');rec.push({...d,richMenuId:id});byVersion[v][k]=id;alias.push({richMenuAliasId:rm.tabAlias(k,v),richMenuId:id});}}
   linked.set(newSub,byVersion[12]['member-n-member-0']);
   const menuProvider=async(url,o)=>{providerCalls++;if(url.endsWith('/oauth2/v3/token'))return Response.json({access_token:menuToken,token_type:'Bearer',expires_in:900});const u=new URL(url);assert.equal(o.headers.authorization,'Bearer '+menuToken);if(u.pathname.includes('/message/')){messageCalls++;throw Error('message prohibited');}if(u.pathname.endsWith('/richmenu/list'))return Response.json({richmenus:rec});if(u.pathname.endsWith('/richmenu/alias/list'))return Response.json({aliases:alias});if(u.pathname.endsWith('/content'))return new Response(png);const a=/^\/v2\/bot\/user\/(U[0-9a-f]{32})\/richmenu(?:\/(richmenu-[0-9a-f]{32}))?$/.exec(u.pathname);assert.ok(a);if(o.method==='GET')return linked.has(a[1])?Response.json({richMenuId:linked.get(a[1])}):new Response(null,{status:404});assert.equal(o.method,'POST');menuWrites++;linked.set(a[1],a[2]);return Response.json({});};
   const {handleBusinessStageScheduled}=await import('../d1-staging/app-native/business-stage-worker.mjs');
   const tick={cron:'*/5 * * * *',scheduledTime:now.getTime()};
   await assert.rejects(handleBusinessStageScheduled(tick,menuStage,{clock:()=>now,fetchImpl:menuProvider}),/ZS_APP_STAGE_CRON_NO_GO/);assert.equal(providerCalls,0);
   await assert.rejects(handleBusinessStageScheduled(tick,{...menuStage,APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_ENABLED:'true'},{...optMenu,fetchImpl:menuProvider}),/ZS_APP_STAGE_CRON_NO_GO/);assert.equal(providerCalls,0);
   for(let i=0;i<3;i++)await handleBusinessStageScheduled(tick,menuStage,{...optMenu,fetchImpl:menuProvider});
   assert.equal(linked.get(newSub),byVersion[14]['member-n-member-0']);assert.equal(menuWrites,1);
   linked.set(newSub,byVersion[12]['member-n-member-0']);
   const webBody=JSON.stringify({destination:menuStage.APP_NATIVE_MESSAGING_BOT_ID,events:[{type:'postback',mode:'active',source:{type:'user',userId:newSub},timestamp:now.getTime(),postback:{data:'zs-v14:idle'}}]});
   const signed=reqSig=>new Request(stageOrigin+'/d1-app/v1/line/webhook',{method:'POST',headers:{'x-line-signature':reqSig},body:webBody});
   const signature=require('node:crypto').createHmac('sha256',menuStage.APP_NATIVE_MESSAGING_SECRET).update(webBody).digest('base64');
   const webOptions={...optMenu,fetchImpl:menuProvider,waitUntil:t=>tasks.push(t)};
   assert.equal((await handleBusinessStage(signed('invalid'),menuStage,webOptions)).status,401);assert.equal(tasks.length,0);
   assert.equal((await handleBusinessStage(signed(signature),menuStage,webOptions)).status,200);await Promise.all(tasks);assert.equal(linked.get(newSub),byVersion[14]['member-n-member-0']);assert.equal(menuWrites,2);assert.equal(messageCalls,0);
   console.log('PASS stage-only menu HTTP/cron/signed webhook: strict build pair, no reward/send, existing linked subject, no default/bulk or message');
   const associationHttp=(head,fetcher)=>stageEntry('association-list',head,{},fetcher);
   const refusal=async(url,opt)=>{associationCalls.push(url);assert.equal(opt.redirect,'manual');assert.equal(opt.credentials,'omit');return new Response(null,{status:429});};
   assert.equal((await associationHttp(bh,refusal)).status,403);assert.equal(associationCalls.length,0);
   const deniedAssociation=await associationHttp(ah,refusal);assert.equal(deniedAssociation.status,503);assert.deepEqual(await deniedAssociation.json(),{ok:false,error:'unavailable',detail:'ENTRY_ASSOCIATION_REFUSED'});assert.deepEqual(associationCalls,[associationOrigin+'/gyouji.html']);
   associationCalls=[];const listAssociation=await associationHttp(ah,async(url,opt)=>{associationCalls.push(url);assert.equal(opt.redirect,'manual');if(url===associationOrigin+'/index.html')return new Response('<a href="gyouji.html">行事予定</a>');if(url===associationOrigin+'/gyouji.html')return new Response('<h2>2026年度</h2><h3>大会予定等（成年中心）</h3><table><tr><th>日付</th><th>大会名</th><th>案内・申込</th></tr><tr><td>1月9日</td><td>架空大会<br>架空体育館</td><td><a href="fixture.pdf">要項</a></td></tr></table>');throw Error('unexpected fixture URL');});
   assert.equal(listAssociation.status,200);const listAssociationData=(await listAssociation.json()).data;assert.equal(listAssociationData.events[0].title,'架空大会');assert.equal(listAssociationData.events[0].dates[0],'2027-01-09');assert.match(listAssociationData.events[0].token,/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/);assert.deepEqual(associationCalls,[associationOrigin+'/gyouji.html']);
   const signedSelection={token:listAssociationData.events[0].token};associationCalls=[];
   const documentFetch=async(url,opt)=>{associationCalls.push(url);assert.equal(url,associationOrigin+'/fixture.pdf');assert.equal(opt.redirect,'manual');assert.equal(opt.credentials,'omit');return new Response('%PDF-1.4\nfixture',{headers:{'content-type':'application/pdf'}});};
   assert.equal((await stageEntry('association-detail',bh,signedSelection,documentFetch)).status,403);assert.equal(associationCalls.length,0);
   const detailResponse=await stageEntry('association-detail',ah,signedSelection,documentFetch);assert.equal(detailResponse.status,200);const detailData=(await detailResponse.json()).data;assert.equal(detailData.files.length,1);assert.equal(detailData.files[0].kind,'guidance');assert.equal(Buffer.from(detailData.files[0].base64,'base64').toString(),'%PDF-1.4\nfixture');assert.deepEqual(associationCalls,[associationOrigin+'/fixture.pdf']);
   const mid=boundI.memberId,day='2027-01-10';
   const profile={operationId:'entry-http-profile-1',memberId:mid,expectedVersion:0,gender:'female',birthDate:'1995-04-10',associationYears:[{year:2026,status:'registered'}]};
   await data('profile',ah,profile,403);await data('profiles',ah,{},403);
   sql.exec(fs.readFileSync(path.join(root,'d1-staging/app-native/developer-candidate.sql'),'utf8'));
   ee.APP_NATIVE_DEVELOPER_ENABLED='true';ee.ZS_APP_STAGE_MESSAGING_ENABLED='true'; // Required by the existing developer configuration guard; fixture only.
   await data('profile',ah,profile,403);await data('profiles',ah,{},403);
   const fixtureDeveloper=sql.prepare('SELECT member_id FROM members WHERE line_user_id=? AND active=1 AND is_admin=1').get(sub).member_id;
   sql.prepare('INSERT INTO app_developer_accounts(member_id,phrase_hash,elevated,role_version) VALUES(?,?,1,1)').run(fixtureDeveloper,'1'.repeat(64));
   await data('profile',ah,profile);assert.equal((await data('profiles',ah,{})).members.find(x=>x.memberId===mid).birthDate,'1995-04-10');
   await data('profiles',bh,{},403);
   sql.prepare('UPDATE app_developer_accounts SET elevated=0 WHERE member_id=?').run(fixtureDeveloper);
   await data('profile',ah,profile,403);await data('profiles',ah,{},403);await data('lookup',ah,{kind:'profile',operationId:profile.operationId},403);
   sql.prepare('UPDATE app_developer_accounts SET elevated=1 WHERE member_id=?').run(fixtureDeveloper);
   assert.equal((await data('lookup',ah,{kind:'profile',operationId:profile.operationId})).found,true);
   const legacy={operationId:'entry-http-cup-1',tournamentId:'entry-http-cup',expectedVersion:0,name:'架空大会',eventDate:day,venue:'架空会場',recruitmentOpen:true,recruitmentDeadline:null,associationDeadline:null,categories:[{id:'single',name:'シングルス',playerCount:1,genderRule:'any',ranks:['3部'],rankKind:'singles'}]};
   const oldRegistration=await reqEntry('tournament',ah,legacy);assert.equal(oldRegistration.status,400);assert.equal((await oldRegistration.json()).detail,'ENTRY_REGISTRATION_REVIEW');assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM app_entry_tournaments').get().n,0);
   const t={...legacy,recruitmentOpen:false,recruitmentDeadline:'2026-12-10T14:59:00.000Z',associationDeadline:'2026-12-15',associationDeadlineAt:'2026-12-15T14:59:00.000Z',multipleCategoriesAllowed:false,categories:[{id:'LS',name:'女子シングルス',playerCount:1,genderRule:'female',ranks:['1部','2部','3部'],rankKind:'singles'}],scheduleOverrides:[{categoryId:'LS',rankKey:'',eventDate:day,venue:'架空会場',recruitmentDeadline:null,associationDeadlineAt:null}],registration:{reviewed:true,layout:null,skipExcel:true,mode:'simple-v1'}};
   assert.equal((await data('tournament',ah,t)).version,1);assert.equal(sql.prepare('SELECT recruitment_open FROM app_entry_tournaments WHERE tournament_id=?').get(t.tournamentId).recruitment_open,0);assert.equal((await data('list',bh,{})).tournaments.length,0);
   const {registration:reviewedRegistration,...openBody}=t;assert.equal((await data('tournament',ah,{...openBody,operationId:'entry-http-cup-2',expectedVersion:1,recruitmentOpen:true})).version,2);assert.equal((await data('list',bh,{})).tournaments[0].name,'架空大会');
   const app={operationId:'entry-http-app-1',applicationId:'entry-http-application',tournamentId:t.tournamentId,expectedVersion:0,ownerMemberId:mid,categoryId:'LS',action:'submit',rank:'3部',players:[{memberId:mid}],reason:'',memo:'架空審査情報',ackExternalDuplicate:false};
   assert.equal((await data('application',bh,app)).status,'pending');
   assert.equal((await data('lookup',bh,{kind:'application',operationId:app.operationId})).found,true);
   const approve={...app,operationId:'entry-http-app-2',expectedVersion:1,action:'approve'};
   await data('application',bh,approve,403);assert.equal((await data('application',ah,approve)).status,'approved');
   assert.equal((await data('list',bh,{})).tournaments[0].approved.length,1);
   assert.equal((await reqEntry('export',bh,{tournamentId:t.tournamentId,associationYear:2026})).status,403);
   assert.equal((await data('export',ah,{tournamentId:t.tournamentId,associationYear:2026})).applications.length,1);
   const page=await worker(new Request(origin+'/d1-app/liff/tournament-entry.html?tournamentId='+t.tournamentId,{headers:bh}),ee,{clock:()=>now,legacyAssets:{'tournament-entry.html':fs.readFileSync(path.join(root,'d1-staging/app-native/tournament-entry-candidate.html'),'utf8')}});
   assert.equal(page.status,200);assert.match(page.headers.get('content-security-policy'),/script-src 'self' 'nonce-/);assert.match(page.headers.get('content-security-policy'),/style-src 'self' 'nonce-/);assert.match(page.headers.get('content-security-policy'),/worker-src 'self'; font-src 'self' blob: data:/);const entryHtml=await page.text();assert.match(entryHtml,/大会エントリー/);for(const name of ['style.css','stage-ui.css','d1-sky-premium.css'])assert.ok(entryHtml.includes('href="'+name+'"'));assert.match(entryHtml,/data-sky-theme="premium-sport"/);
   const managementPath='/d1-app/liff/tournament-entry.html?view=manage&returnTo=management';
   const managementRequest=h=>worker(new Request(origin+managementPath,{headers:h}),ee,{clock:()=>now,legacyAssets:{'tournament-entry.html':fs.readFileSync(path.join(root,'d1-staging/app-native/tournament-entry-candidate.html'),'utf8')}});
   assert.equal((await managementRequest(bh)).status,403);assert.equal((await managementRequest(ah)).status,303); // OIDC alone is not LIFF identity.
   const priorLiffSubject=liffSubject,priorAccessToken=accessToken;
   try{
    liffSubject=sub;accessToken='fictional-entry-management-admin-access';
    const adminBrowser=await newChallenge(undefined,ee),adminLogin=await exchange(adminBrowser,{},ee);assert.equal(adminLogin.status,200);
    const adminAuth={browser:adminBrowser.browser,session:cookie(adminLogin,'__Host-zs_app_session')},adminInfo=await session(adminAuth,ee);
    assert.equal(adminInfo.admin,true);assert.equal((await managementRequest(headers(adminAuth,adminInfo.csrfToken))).status,200);
   }finally{liffSubject=priorLiffSubject;accessToken=priorAccessToken;}
   assert.equal((await managementRequest({})).headers.get('location'),'/d1-app/liff/?entry=tournamentEntry&view=manage&returnTo=management');
   const roster=await lc('member/manage/list',ah,{},ee);assert.equal(roster.status,200);assert(!JSON.stringify(await roster.json()).includes('1995-04-10'));
   assert.equal((await lc('member/manage/list',bh,{},ee)).status,403);for(const [route,body] of [['list',{}],['history',{mode:'mine'}]]){const visible=JSON.stringify(await data(route,bh,body));assert(!/birthDate|birth_date|1995-04-10|生年月日/.test(visible));}
   // Actual member withdrawal in a cloned DB: the added privacy triggers must
   // not disturb the existing retirement workflow or historical finance rows.
   assert.equal((await lc('member/manage/withdraw',ah,{memberId:mid,confirmMemberId:mid,operationId:'entry-http-withdraw'},ee)).status,200);
   assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM app_entry_member_profiles WHERE member_id=?').get(mid).n,0);
   assert(!JSON.stringify(sql.prepare('SELECT * FROM app_entry_profile_operations WHERE member_id=?').get(mid)).includes('1995-04-10'));
   assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM app_entry_applications').get().n,1);
   assert.equal((await reqEntry('list',bh,{})).status,401);
   console.log('Entry HTTP: actual session, CSRF, role, profile, recruitment, submit/approve, export, page CSP, member roster, retirement PASS (SQLite only)');
  }finally{if(sql!==original)sql.close();sql=original;fs.rmSync(dir,{recursive:true,force:true});}
 }

 assert.equal((await visitorPageReq(bh)).status,200);
 assert.equal((await accessPageReq(bh)).status,403);
 const standalone=await attendancePageReq(bh);assert.equal(standalone.status,200);assert.match(await standalone.text(),/data-liff-id="[^"]+"/);
 const boundOidcSubject=subject;subject=newSub;
 const oldOidc=await login(me),oldOi=await session(oldOidc,me),oh=headers(oldOidc,oldOi.csrfToken);subject=boundOidcSubject;
 await mData('schedule/list',bh,{});
 // Previous attendance/payment and ledger rows must survive retirement.
 sql.prepare("INSERT INTO attendances(practice_id,participant_id,display_name,category,attending) VALUES(?,?,'歴史氏名','member',1)").run(lAdd.practiceId,newMember.memberId);
 sql.prepare("INSERT INTO payments(practice_id,participant_id,completed) VALUES(?,?,0)").run(lAdd.practiceId,newMember.memberId);
 const oldFinance=JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all());
 sql.exec("CREATE TRIGGER test_member_exit_fail BEFORE INSERT ON operation_audit WHEN NEW.operation='member.manage.withdraw' BEGIN SELECT RAISE(ABORT,'TEST'); END");
 await mData('member/manage/withdraw',ah,withdrawal,503);
 assert.equal(sql.prepare('SELECT active FROM members WHERE member_id=?').get(newMember.memberId).active,1);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM withdrawal_history').get().n,0);
 await mData('schedule/list',bh,{});
 sql.exec('DROP TRIGGER test_member_exit_fail');
 assert.equal((await mData('member/manage/withdraw',ah,withdrawal)).state,'completed');
 assert.equal(menuRole(newSub),'ZS-D1-STAGE-v1-registration');
 assert.equal((await mData('member/manage/lookup',ah,{action:'withdraw',targetId:newMember.memberId,operationId:withdrawal.operationId})).status,'committed');
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM members WHERE member_id=?').get(newMember.memberId).n,0);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM team_memberships WHERE member_id=?').get(newMember.memberId).n,0);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM registration_requests WHERE line_user_id=?').get(newSub).n,0);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM attendances WHERE participant_id=?').get(newMember.memberId).n,1);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM payments WHERE participant_id=?').get(newMember.memberId).n,1);
 assert.equal(JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all()),oldFinance);
 await mData('schedule/list',bh,{},401);await mData('schedule/list',oh,{},401);
 assert.equal((await attendancePageReq(bh)).headers.get('location'),'/d1-app/liff/?entry=attendance');
 assert.equal((await visitorPageReq(bh)).headers.get('location'),'/d1-app/liff/?entry=visitor');
 assert.equal((await exchange(await newChallenge(boundUser.browser,me),{},me)).status,401);
 accessToken='fictional-new-applicant-rejoin-12345';
 const rejoinLogin=await exchange(await newChallenge(boundUser.browser,me),{},me);assert.equal(rejoinLogin.status,200);
 const rejoinUser={browser:boundUser.browser,session:cookie(rejoinLogin,'__Host-zs_app_session')};
 const rejoinI=await session(rejoinUser,me),rh=headers(rejoinUser,rejoinI.csrfToken);
 assert.equal((await mData('member/status',rh,{})).status,'not_requested');
 await mData('member/apply',rh,{displayName:'架空次郎',nameKana:'カクウジロウ'});
 const again=(await mData('member/manage/list',ah,{})).pending[0];
 await mData('member/manage/decide',ah,{requestId:again.requestId,approve:true,operationId:'OP-SYN-REJOIN-APP1'});
 const endM=await mData('member/manage/list',ah,{}),rejoined=endM.members.find(x=>x.memberId!==adminId);
 assert.notEqual(rejoined.memberId,newMember.memberId);assert.equal(rejoined.role,'member');
 assert.equal(endM.withdrawn.length,1);assert.equal(endM.withdrawn[0].memberId,newMember.memberId);
 assert.ok(!JSON.stringify(endM.withdrawn).includes(newSub));
 await mData('schedule/list',bh,{},401);await mData('schedule/list',oh,{},401);
 assert.throws(()=>sql.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,'架空',?,1,0)").run(newMember.memberId,'U'+'d'.repeat(32)),/MEMBER_HISTORICAL_ID/);
 // Exercise actual authenticated BFF route and member-only page with a new session bound to the newly approved member.
 const rejoinedSession=await exchange(await newChallenge(rejoinUser.browser,me),{},me);assert.equal(rejoinedSession.status,200);
 const rejoinedAuth={browser:rejoinUser.browser,session:cookie(rejoinedSession,'__Host-zs_app_session')};
 const rejoinedInfo=await session(rejoinedAuth,me),jh=headers(rejoinedAuth,rejoinedInfo.csrfToken);
 assert.equal(rejoinedInfo.role,'member');assert.equal(rejoinedInfo.memberId,rejoined.memberId);
 assert.equal((await worker(new Request(origin+'/d1-app/liff/live.html',{headers:jh}),me,{clock:()=>now,legacyAssets:{'live.html':'standard'}})).status,200);
 const directScreen=(q,h)=>worker(new Request(origin+'/d1-app/liff/live.html'+q,{headers:h}),me,{clock:()=>now,legacyAssets:{'live.html':'<body>direct</body>'}});
 for(const key of ['cash','ledger','participantManage','reimbursement','tournament','adminManagement','dutyManagement']){assert.equal((await directScreen('?screen='+key,{})).headers.get('location'),'/d1-app/liff/?entry='+key);assert.equal((await directScreen('?screen='+key,jh)).status,403);}
 assert.equal((await directScreen('?screen=__proto__',{})).status,404);assert.equal((await directScreen('?screen=cash&screen=ledger',{})).status,404);

 assert.equal((await doM('attendance/mine',lh,{})).status,401);
 assert.equal((await mData('attendance/mine',jh,{})).memberName,'架空次郎');
 await mData('participant/list',jh,{practiceId:''},403);
 await mData('visitor/admin-list',jh,{},403);
 // Candidate uses actual D1 batch SQL against the same native schema.
 const {readAttendanceMine,readParticipantList,submitAttendance,lookupAttendance,changeParticipant,lookupParticipantChange,requestVisitor,decideVisitor,modifyVisitor,readVisitorMine,readVisitorAdmin,readVisitorPractices,lookupVisitorChange}=await import('../d1-staging/app-native/participation.mjs');
 const ctx={db,verifiedLineSubject:newSub,now,auditHmacKey:env.APP_NATIVE_AUDIT_HMAC_KEY};
 const adminCtx={...ctx,verifiedLineSubject:sub};
 // The currently retained LIFF practice is not yet published.
 const beforeList=(await readAttendanceMine({...ctx,body:{}})).data;
 assert.ok(!beforeList.practices.some(p=>p.practiceId===lAdd.practiceId));
 const attempt={operationId:'OP-SYN-ATTEND-0001',practiceId:lAdd.practiceId,attending:true,memo:'架空',expectedVersion:null};
 await assert.rejects(()=>submitAttendance({...ctx,body:attempt}),e=>e.code==='not_found');
 // Confirm using real app-native HTTP path, preserving ledger and audit.
 const monthRows=await mData('schedule/list',ah,{month:'2026-12'});assert.ok(monthRows.schedules.some(p=>p.practiceId===lAdd.practiceId));assert.ok(monthRows.schedules.every(p=>p.date.startsWith('2026-12-')));assert.deepEqual(monthRows.availableMonths,sql.prepare("SELECT DISTINCT substr(practice_date,1,7) month FROM practices ORDER BY month").all().map(x=>x.month));const emptyMonth=await mData('schedule/list',ah,{month:'2026-10'});assert.deepEqual(emptyMonth.schedules,[]);assert.deepEqual(emptyMonth.availableMonths,monthRows.availableMonths);
 await mData('schedule/list',jh,{month:'2026-12'},403);await mData('schedule/list',ah,{month:'2026-13'},400);
 const {readAppNativeScheduleList}=await import('../d1-staging/app-native/schedule-read.mjs');const historic=(await readAppNativeScheduleList({...adminCtx,now:new Date('2027-01-01T00:00:00Z'),body:{month:'2026-12'}})).data;assert.ok(historic.schedules.some(p=>p.practiceId===lAdd.practiceId));const future=(await readAppNativeScheduleList({...adminCtx,now:new Date('2027-01-01T00:00:00Z')})).data;assert.ok(!future.schedules.some(p=>p.practiceId===lAdd.practiceId));
 const confirmP=await mData('schedule/confirm',ah,{operationId:'OP-SYN-ATTEND-CONF1',practiceId:lAdd.practiceId,expectedVersion:1});
 assert.equal(confirmP.ledgerCreated,true);
 const originalLockFixture=sql,lockTemp=fs.mkdtempSync(path.join(os.tmpdir(),'zs-lock-')),lockFile=path.join(lockTemp,'fixture.sqlite');
 try{
 await backup(sql,lockFile);
 sql=new DatabaseSync(lockFile);sql.exec('PRAGMA foreign_keys=ON');
 sql.exec(fs.readFileSync(path.join(root,'d1-staging/app-native/schedule-participation-lock-migration-candidate.sql'),'utf8'));
 const lockId='PR-SYN-PARTICIPATION-LOCK';
 const lockDay='2027-09-19';
 await mData('schedule/add',ah,{operationId:'OP-SYN-LOCK-ADD-01',practiceId:lockId,date:lockDay,place:'架空体育館',startTime:'09:00',endTime:'13:00',hours:4,remark:''});
 await mData('schedule/confirm',ah,{operationId:'OP-SYN-LOCK-CONFIRM-01',practiceId:lockId,expectedVersion:1});
 const loadLockAnswer=async()=> (await mData('attendance/mine',jh,{})).answers.find(a=>a.practiceId===lockId);
 const setLock={operationId:'OP-SYN-LOCK-SET-ON',practiceId:lockId,expectedVersion:2,participationLocked:true};
 const self={operationId:'OP-SYN-LOCK-SELF-01',practiceId:lockId,attending:true,memo:'架空',expectedVersion:null};
 assert.equal((await loadLockAnswer()).participationLocked,false);
 await mData('schedule/participation-lock',jh,setLock,403);
 assert.equal((await mData('schedule/participation-lock',ah,setLock)).participationLocked,true);
 assert.equal((await loadLockAnswer()).locked,true);
 const lockedResponse=await doM('attendance/submit',jh,self);assert.equal(lockedResponse.status,409);
 assert.equal((await lockedResponse.json()).detail,'PARTICIPATION_LOCKED');
 assert.equal((await mData('attendance/mine',jh,{})).answers.find(a=>a.practiceId===lAdd.practiceId).participationLocked,false);
 await mData('schedule/participation-lock',ah,{...setLock,operationId:'OP-SYN-LOCK-STALE'},409);
 const {participationLocked:_,...lookupLock}=setLock;
 assert.equal((await mData('schedule/lookup-participation-lock',ah,lookupLock)).status,'committed');
 await mData('schedule/participation-lock',ah,{...setLock,operationId:'OP-SYN-LOCK-OFF',expectedVersion:3,participationLocked:false});
 assert.equal((await mData('attendance/submit',jh,self)).version,0);
 await mData('schedule/participation-lock',ah,{...setLock,operationId:'OP-SYN-LOCK-ON2',expectedVersion:4});
 const showing=await loadLockAnswer();assert.equal(showing.attending,true);assert.equal(showing.memo,'架空');
 await mData('attendance/submit',jh,{...self,operationId:'OP-SYN-LOCK-SELF-02',attending:false,expectedVersion:0},409);
 await mData('participant/change',ah,{operationId:'OP-SYN-LOCK-DUTY-01',practiceId:lockId,participantId:rejoined.memberId,
  action:'edit',expectedVersion:0,name:'架空次郎',nameKana:'カクウジロウ',category:'member',attending:false,memo:'当番入力'});
 assert.equal((await loadLockAnswer()).attending,false);
 assert.equal((await mData('schedule/list',ah,{month:'2027-09'})).schedules.find(p=>p.practiceId===lockId).participationLocked,true);
 }finally{
  if(sql!==originalLockFixture)sql.close();
  sql=originalLockFixture;fs.rmSync(lockTemp,{recursive:true,force:true});
 }
 console.log('Participation lock: existing default, admin-only, stale writes, new/change rejection, override and unlock PASS');
 const finance=JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all());
 assert.equal((await readAttendanceMine({...ctx,body:{}})).data.answers.find(a=>a.practiceId===lAdd.practiceId).version,null);
 const created=await mData('attendance/submit',jh,attempt);
 assert.equal(created.participantId,rejoined.memberId);assert.equal(created.version,0);
 assert.deepEqual((await submitAttendance({...ctx,body:attempt})).data,created);
 await assert.rejects(()=>submitAttendance({...ctx,body:{...attempt,memberId:adminId}}),e=>e.code==='invalid_input');
 await assert.rejects(()=>readParticipantList({...ctx,body:{practiceId:lAdd.practiceId}}),e=>e.code==='forbidden');
 const list=await readParticipantList({...adminCtx,body:{practiceId:lAdd.practiceId}});
 assert.equal(list.data.readOnly,true);assert.equal(list.data.participants.find(p=>p.participantId===rejoined.memberId).name,'架空次郎');
 const edit={...attempt,operationId:'OP-SYN-ATTEND-0002',attending:false,expectedVersion:0};
 sql.exec("CREATE TRIGGER test_attendance_fail BEFORE INSERT ON operation_audit WHEN NEW.operation='attendance.submit' BEGIN SELECT RAISE(ABORT,'TEST'); END");
 await assert.rejects(()=>submitAttendance({...ctx,body:edit}),e=>e.code==='result_unknown');
 assert.equal(sql.prepare('SELECT attending FROM attendances WHERE practice_id=? AND participant_id=?').get(lAdd.practiceId,rejoined.memberId).attending,1);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM participant_action_archive WHERE operation_id=?').get(edit.operationId).n,0);
 sql.exec('DROP TRIGGER test_attendance_fail');
 const updated=(await submitAttendance({...ctx,body:edit})).data;assert.equal(updated.version,1);
 assert.equal((await lookupAttendance({...ctx,body:{practiceId:lAdd.practiceId,operationId:edit.operationId}})).data.status,'committed');
 await assert.rejects(()=>submitAttendance({...ctx,body:{...edit,operationId:'OP-SYN-ATTEND-0003'}}),e=>e.code==='conflict');
 assert.equal(JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all()),finance);
 assert.equal((await readAttendanceMine({...ctx,body:{}})).data.answers.find(a=>a.practiceId===lAdd.practiceId).attending,false);
 // Paid edits on native ledger rows, with exact fee and balance adjustment.
 const practiceId=lAdd.practiceId,person=rejoined.memberId;
 const rowId='P-'+practiceId;
 await submitAttendance({...ctx,body:{...attempt,operationId:'OP-SYN-ATTEND-0004',expectedVersion:1}});
 sql.prepare("INSERT INTO payments(practice_id,participant_id,completed,version) VALUES(?,?,1,1)").run(practiceId,person);
 sql.prepare("UPDATE ledger_rows SET income_yen=800,balance_yen=balance_yen+800,version=version+1 WHERE row_id=?").run(rowId);
 const paidBefore=sql.prepare('SELECT * FROM ledger_rows WHERE row_id=?').get(rowId);
 await assert.rejects(()=>submitAttendance({...ctx,body:{...attempt,operationId:'OP-SYN-PAID-CATEGORY',expectedVersion:2,category:'student'}}),e=>e.code==='conflict');
 assert.equal((await readAttendanceMine({...ctx,body:{}})).data.answers.find(a=>a.practiceId===practiceId).categoryLocked,true);
 assert.deepEqual(sql.prepare('SELECT * FROM ledger_rows WHERE row_id=?').get(rowId),paidBefore);
 const paidDelete={operationId:'OP-SYN-PART-DEL-PAID',practiceId,participantId:person,action:'delete',expectedVersion:2};
 await assert.rejects(()=>changeParticipant({...adminCtx,body:paidDelete}),e=>e.code==='conflict'&&e.detail==='PARTICIPANT_PAID_DELETE');
 assert.deepEqual(sql.prepare('SELECT * FROM ledger_rows WHERE row_id=?').get(rowId),paidBefore);
 assert.equal(sql.prepare('SELECT completed FROM payments WHERE practice_id=? AND participant_id=?').get(practiceId,person).completed,1);
 assert.equal(sql.prepare('SELECT version FROM attendances WHERE practice_id=? AND participant_id=?').get(practiceId,person).version,2);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM participant_action_archive WHERE operation_id=?').get(paidDelete.operationId).n,0);
 const change={operationId:'OP-SYN-PART-EDIT-001',practiceId,participantId:person,action:'edit',expectedVersion:2,name:'架空次郎',nameKana:'カクウジロウ',category:'student',attending:true,memo:'区分変更'};
 await assert.rejects(()=>changeParticipant({...ctx,body:change}),e=>e.code==='forbidden');
 sql.exec("CREATE TRIGGER test_participant_fail BEFORE INSERT ON operation_audit WHEN NEW.operation='participant.change' BEGIN SELECT RAISE(ABORT,'TEST'); END");
 await assert.rejects(()=>changeParticipant({...adminCtx,body:change}),e=>e.code==='result_unknown');
 assert.deepEqual(sql.prepare('SELECT * FROM ledger_rows WHERE row_id=?').get(rowId),paidBefore);
 sql.exec('DROP TRIGGER test_participant_fail');
 const ch=await mData('participant/change',ah,change);
 assert.equal(ch.ledgerChanged,true);assert.equal(ch.version,3);
 assert.equal(sql.prepare('SELECT income_yen FROM ledger_rows WHERE row_id=?').get(rowId).income_yen,400);
 assert.equal((await lookupParticipantChange({...adminCtx,body:{practiceId,participantId:person,operationId:change.operationId}})).data.status,'committed');
 const absent=(await submitAttendance({...ctx,body:{...attempt,operationId:'OP-SYN-ATTEND-0005',attending:false,expectedVersion:3}})).data;
 assert.equal(absent.version,4);assert.equal(sql.prepare('SELECT income_yen FROM ledger_rows WHERE row_id=?').get(rowId).income_yen,0);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM payments WHERE practice_id=? AND participant_id=?').get(practiceId,person).n,0);
 const del={operationId:'OP-SYN-PART-DEL-0001',practiceId,participantId:person,action:'delete',expectedVersion:4};
 const racingDb={...db,async batch(stmts){
  sql.prepare("INSERT INTO payments(practice_id,participant_id,completed,version) VALUES(?,?,1,1)").run(practiceId,person);
  return db.batch(stmts);
 }};
 await assert.rejects(()=>changeParticipant({...adminCtx,db:racingDb,body:{...del,operationId:'OP-SYN-PART-DEL-RACE'}}));
 assert.equal(sql.prepare('SELECT version FROM attendances WHERE practice_id=? AND participant_id=?').get(practiceId,person).version,4);
 assert.equal(sql.prepare('SELECT completed FROM payments WHERE practice_id=? AND participant_id=?').get(practiceId,person).completed,1);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM participant_action_archive WHERE operation_id=?').get('OP-SYN-PART-DEL-RACE').n,0);
 sql.prepare('DELETE FROM payments WHERE practice_id=? AND participant_id=?').run(practiceId,person);
 assert.equal((await changeParticipant({...adminCtx,body:del})).data.archived,true);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM attendances WHERE practice_id=? AND participant_id=?').get(practiceId,person).n,0);
 assert.equal(sql.prepare('SELECT balance_yen FROM ledger_rows WHERE row_id=?').get(rowId).balance_yen,paidBefore.balance_yen-800);
 const recreatedAt=new Date(now.getTime()+4000);
 const recreated=(await submitAttendance({...ctx,now:recreatedAt,body:{...attempt,operationId:'OP-SYN-PART-RECREATE',expectedVersion:null,memo:'再登録'}})).data;
 assert.equal(recreated.version,0);
 const recreatedRow=(await readParticipantList({...adminCtx,body:{practiceId}})).data.participants.find(x=>x.participantId===person);
 assert.equal(recreatedRow.registeredAt,recreatedAt.toISOString());
 assert.equal(recreatedRow.registeredByName,'架空次郎');
 assert.equal(recreatedRow.updatedAt,null);
 assert.equal(recreatedRow.memo,'再登録');
 await assert.rejects(()=>changeParticipant({...adminCtx,body:{...del,operationId:'OP-SYN-PART-STALE-CYCLE',expectedVersion:0}}),e=>e.code==='conflict'&&e.detail==='VERSION_CHANGED');
 assert.equal((await changeParticipant({...adminCtx,body:{...del,operationId:'OP-SYN-PART-REMOVE-RECREATE',expectedVersion:0,registrationId:recreatedRow.registrationId}})).data.archived,true);

 const {nativeFee,planLedgerDelta}=await import('../d1-staging/app-native/participation-ledger.mjs');
 assert.deepEqual([2,3,4].map(h=>nativeFee('visitor',h)),[800,900,1000]);
 const pp=sql.prepare('SELECT * FROM practices WHERE practice_id=?').get(practiceId);
 sql.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version) VALUES('R-SYN-PROTECT','2026-12-31','架空',0,0,?,'other','confirmed',1)").run(paidBefore.balance_yen-800);
 await assert.rejects(()=>planLedgerDelta(db,pp,400),e=>e.code==='conflict');
 sql.exec("DELETE FROM ledger_rows WHERE row_id='R-SYN-PROTECT'");
 // Native visitor request -> approval -> paid owner absence -> rejection.
 const vr={operationId:'OP-SYN-VIS-REQUEST1',requestId:'VR-SYN-00000001',participantId:'PV-SYN-00000001',practiceId,name:'架空 ビジター',nameKana:'カクウ',memo:'申請',contactNote:'管理者への連絡\n初参加です。'};
 // Exercise the actual delivered transport under the exact standalone
 // browser pathname, using authenticated HTTP and the SQLite adapter.
 const visitorTransportSource=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-live-transport.js'),'utf8');
 const visitorOrigin='https://zenryoku-smash-app-native-business-stage.example.workers.dev';
 const visitorClients=[];
 function visitorBrowser(headers,pathname='/d1-app/liff/visitor.html'){
  const w={},store=new Map(),calls=[];
  require('node:vm').runInNewContext(visitorTransportSource,{window:w,location:new URL(visitorOrigin+pathname),AbortSignal,localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},fetch:async(p,o)=>{
   const endpoint=p.replace('/d1-app/v1/',''),body=o.body?JSON.parse(o.body):undefined;
   calls.push(endpoint);return handle(req(endpoint,o.method,{...headers,...o.headers,cookie:headers.cookie},body),menuEnv,{clock:()=>now,fetchImpl:menuFetch});
  }});
  const c={api:w.SMD1Transport,store,calls};visitorClients.push(c);return c;
 }
 const ownerVisitor=visitorBrowser(jh),adminVisitor=visitorBrowser(ah),directAdmin=visitorBrowser(ah,'/d1-app/liff/visitor-admin.html'),directMember=visitorBrowser(jh,'/d1-app/liff/visitor-admin.html');
 assert.equal((await directAdmin.api.call('/api/session')).role,'admin');
 assert.ok(Array.isArray((await directAdmin.api.call('/api/visitor/admin-list')).requests));
 await assert.rejects(()=>directMember.api.call('/api/visitor/admin-list'),e=>e.code==='forbidden');
 const directCalls=directAdmin.calls.length;
 for(const route of ['/api/overview','/api/visitor/mine','/api/visitor/request','/api/attendance/submit','/api/visitor/modify'])await assert.rejects(()=>directAdmin.api.call(route),e=>e.code==='D1_UNSUPPORTED');
 assert.equal(directAdmin.calls.length,directCalls);
 assert.equal(typeof ownerVisitor.api?.call,'function','standalone visitor transport must initialize');
 assert.equal(typeof adminVisitor.api?.call,'function');
 assert.equal(visitorBrowser(jh,'/d1-app/liff/unlisted.html').api,undefined);
 assert.equal((await ownerVisitor.api.call('/api/session')).role,'member');
 assert.equal((await adminVisitor.api.call('/api/session')).role,'admin');
 for(const client of [ownerVisitor,adminVisitor]){
  assert.ok((await client.api.call('/api/visitor/practices')).practices.some(p=>p.practiceId===practiceId));
  assert.ok(Array.isArray((await client.api.call('/api/visitor/mine')).requests));
  const n=client.calls.length;
  for(const route of ['/api/overview','/api/visitor/admin-list','/api/visitor/decide','/api/attendance/submit'])
   await assert.rejects(()=>client.api.call(route),e=>e.code==='D1_UNSUPPORTED');
  assert.equal(client.calls.length,n);
 }
 await assert.rejects(()=>requestVisitor({...ctx,body:{...vr,nameKana:'漢字'}}),e=>e.code==='invalid_input');
 await assert.rejects(()=>requestVisitor({...ctx,body:{...vr,contactNote:'あ'.repeat(501)}}),e=>e.code==='invalid_input');
 await assert.rejects(()=>requestVisitor({...ctx,body:{...vr,contactNote:'不正\u0000文字'}}),e=>e.code==='invalid_input');
 assert.equal(visitorNotices.length,0);assert.equal(sql.prepare('SELECT COUNT(*) n FROM visitor_requests WHERE request_id=?').get(vr.requestId).n,0);
 const v1=await ownerVisitor.api.call('/api/visitor/request',vr);assert.equal(v1.status,'pending');assert.equal(v1.notificationStatus,'accepted');
 assert.equal(visitorNotices.length,1);assert.equal(visitorNotices[0].body.to,sub);assert.match(visitorNotices[0].body.messages[0].text,/ビジター申請のお知らせ/);assert.match(visitorNotices[0].body.messages[0].text,/架空ビジター/);assert.match(visitorNotices[0].body.messages[0].text,/連絡事項：管理者への連絡\n初参加です。/);assert.equal(v1.requestContactNote,vr.contactNote);
 assert.equal((await ownerVisitor.api.call('/api/visitor/mine')).requests[0].requestContactNote,vr.contactNote);assert.equal((await readVisitorAdmin({...adminCtx,body:{}})).data.requests[0].requestContactNote,vr.contactNote);
 assert.equal((await adminVisitor.api.call('/api/visitor/mine')).requests.length,0);
 assert.equal(ownerVisitor.store.size,0);
 const {notificationStatus:acceptedNotice,...v1Receipt}=v1;assert.equal(acceptedNotice,'accepted');
 assert.deepEqual((await requestVisitor({...ctx,body:vr})).data,v1Receipt);
 assert.equal((await mData('visitor/request',jh,vr)).status,'pending');assert.equal(visitorNotices.length,1);await mData('visitor/request',jh,{...vr,contactNote:'別の内容'},409);assert.equal(visitorNotices.length,1);
 assert.equal((await readVisitorPractices({...ctx,body:{}})).data.practices.some(p=>p.practiceId===practiceId),true);
 assert.equal((await readVisitorMine({...ctx,body:{}})).data.requests.length,1);
 assert.equal((await readVisitorMine({...adminCtx,body:{}})).data.requests.length,0);
 await assert.rejects(()=>readVisitorAdmin({...ctx,body:{}}),e=>e.code==='forbidden');
 const pendingEdit={operationId:'OP-SYN-VIS-PENDING-EDIT',requestId:vr.requestId,action:'edit',expectedVersion:0,name:'架空修正前',nameKana:'ｶｸｳ',memo:'',category:'visitor',attending:true};
 await assert.rejects(()=>modifyVisitor({...adminCtx,body:pendingEdit}),e=>e.code==='forbidden');
 await assert.rejects(()=>modifyVisitor({...ctx,body:{...pendingEdit,nameKana:'ひらがな'}}),e=>e.code==='invalid_input');
 await assert.rejects(()=>modifyVisitor({...ctx,body:{...pendingEdit,attending:false}}),e=>e.code==='invalid_input');
 await assert.rejects(()=>modifyVisitor({...ctx,body:{...pendingEdit,practiceId}}),e=>e.code==='invalid_input');
 const pendingResult=await ownerVisitor.api.call('/api/visitor/modify',pendingEdit);assert.equal(pendingResult.status,'pending');assert.equal(pendingResult.version,1);
 await ownerVisitor.api.call('/api/visitor/mine');assert.equal(ownerVisitor.store.size,0);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM attendances WHERE participant_id=?').get(vr.participantId).n,0);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM payments WHERE participant_id=?').get(vr.participantId).n,0);
 assert.equal((await readVisitorMine({...ctx,body:{}})).data.requests[0].nameKana,'カクウ');
 assert.deepEqual((await modifyVisitor({...ctx,body:pendingEdit})).data,pendingResult);
 await assert.rejects(()=>modifyVisitor({...ctx,body:{...pendingEdit,operationId:'OP-SYN-VIS-STALE-EDIT'}}),e=>e.code==='conflict');
 const adminEdit={...pendingEdit,operationId:'OP-SYN-VIS-ADMIN-EDIT',action:'adminEdit',expectedVersion:1,name:'架空管理修正',nameKana:'カクウカンリ',memo:'管理者追記'};
 await assert.rejects(()=>modifyVisitor({...ctx,body:adminEdit}),e=>e.code==='forbidden');
 await assert.rejects(()=>adminVisitor.api.call('/api/visitor/modify',adminEdit),e=>e.code==='D1_UNSUPPORTED');
 assert.equal((await directAdmin.api.call('/api/visitor/modify',adminEdit)).version,2); await directAdmin.api.call('/api/visitor/admin-list');
 assert.equal((await readVisitorMine({...ctx,body:{}})).data.requests[0].name,'架空管理修正');
 assert.equal(visitorNotices.length,1,'edits do not send a new application');
 const approveV={operationId:'OP-SYN-VIS-APPROVE1',requestId:vr.requestId,practiceId,action:'approve',expectedVersion:2,contactNote:'当日は受付にお越しください。'};
 await assert.rejects(()=>decideVisitor({...adminCtx,body:{...approveV,expectedVersion:0}}),e=>e.code==='conflict');
 await assert.rejects(()=>decideVisitor({...ctx,body:approveV}),e=>e.code==='forbidden');
 const approved=await mData('visitor/decide',ah,approveV);assert.equal(approved.status,'approved');assert.equal(approved.notificationStatus,'accepted');
 assert.equal(visitorNotices.length,2);assert.equal(visitorNotices[1].body.to,newSub);assert.match(visitorNotices[1].body.messages[0].text,/結果：承認/);assert.match(visitorNotices[1].body.messages[0].text,/当日は受付にお越しください/);
 assert.equal((await readVisitorMine({...ctx,body:{}})).data.requests[0].contactNote,approveV.contactNote);
 assert.equal((await readVisitorAdmin({...adminCtx,body:{}})).data.requests[0].contactNote,approveV.contactNote);assert.equal((await readVisitorAdmin({...adminCtx,body:{}})).data.requests[0].requestContactNote,vr.contactNote);assert.equal((await readVisitorMine({...ctx,body:{}})).data.requests[0].requestContactNote,vr.contactNote);
 assert.equal((await mData('visitor/decide',ah,approveV)).status,'approved');assert.equal(visitorNotices.length,2);
 await mData('visitor/decide',ah,{...approveV,contactNote:'別の連絡事項'},409);
 assert.equal((await readVisitorAdmin({...adminCtx,body:{}})).data.requests[0].attending,true);
 await assert.rejects(()=>changeParticipant({...adminCtx,body:{operationId:'OP-SYN-VIS-DIRECTDEL',practiceId,participantId:vr.participantId,action:'delete',expectedVersion:0}}),e=>e.code==='forbidden');
 sql.prepare("INSERT INTO payments(practice_id,participant_id,completed,version) VALUES(?,?,1,1)").run(practiceId,vr.participantId);
 sql.prepare("UPDATE ledger_rows SET income_yen=1000,balance_yen=balance_yen+1000,version=version+1 WHERE row_id=?").run(rowId);
 const vm={operationId:'OP-SYN-VIS-EDIT001',requestId:vr.requestId,action:'edit',expectedVersion:3,name:'架空変更',nameKana:'カクウ',memo:'欠席',category:'visitor',attending:false};
 await assert.rejects(()=>modifyVisitor({...adminCtx,body:vm}),e=>e.code==='forbidden');
 await assert.rejects(()=>modifyVisitor({...ctx,body:{...vm,nameKana:'ABC123'}}),e=>e.code==='invalid_input');
 await assert.rejects(()=>changeParticipant({...adminCtx,body:{operationId:'OP-SYN-VIS-KANA-EDIT',practiceId,participantId:vr.participantId,action:'edit',expectedVersion:0,name:'架空変更',nameKana:'漢字',category:'visitor',attending:true,memo:''}}),e=>e.code==='invalid_input');
 assert.equal((await ownerVisitor.api.call('/api/visitor/modify',vm)).version,4);assert.equal(ownerVisitor.store.size,1);await ownerVisitor.api.call('/api/visitor/mine');assert.equal(ownerVisitor.store.size,0);
 assert.equal(sql.prepare('SELECT income_yen FROM ledger_rows WHERE row_id=?').get(rowId).income_yen,0);
 assert.equal((await readVisitorMine({...ctx,body:{}})).data.requests[0].attending,false);
 const rejectV={...approveV,operationId:'OP-SYN-VIS-REJECT1',action:'reject',expectedVersion:4,contactNote:'次回お申し込みください。'};
 sql.prepare("UPDATE ledger_rows SET status='confirmed' WHERE row_id=?").run(rowId);
 const approvedLocked=await doM('visitor/decide',ah,rejectV);assert.equal(approvedLocked.status,409);assert.equal((await approvedLocked.json()).detail,'FINANCE_CONFIRMED');
 assert.equal(sql.prepare('SELECT status FROM visitor_requests WHERE request_id=?').get(vr.requestId).status,'approved');
 sql.prepare("UPDATE ledger_rows SET status='open' WHERE row_id=?").run(rowId);
 assert.equal((await readVisitorMine({...ctx,body:{}})).data.requests[0].contactNote,approveV.contactNote);
 visitorNoticeFailure=true;const rejected=await mData('visitor/decide',ah,rejectV);visitorNoticeFailure=false;assert.equal(rejected.status,'rejected');assert.equal(rejected.notificationStatus,'unconfirmed');
 assert.equal(visitorNotices.length,3);assert.equal(visitorNotices[2].body.to,newSub);assert.match(visitorNotices[2].body.messages[0].text,/結果：却下/);
 assert.equal((await readVisitorMine({...ctx,body:{}})).data.requests[0].contactNote,rejectV.contactNote);
 assert.equal((await lookupVisitorChange({...adminCtx,body:{requestId:vr.requestId,operationId:rejectV.operationId,mode:'decide'}})).data.status,'committed');
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM attendances WHERE participant_id=?').get(vr.participantId).n,0);
 const {contactNote:ignoredRequestNote,...oldRequest}=vr;
 const v2={...oldRequest,operationId:'OP-SYN-VIS-REQUEST2',requestId:'VR-SYN-00000002',participantId:'PV-SYN-00000002'};
 await ownerVisitor.api.call('/api/visitor/request',v2);await ownerVisitor.api.call('/api/visitor/mine');
 assert.equal((await ownerVisitor.api.call('/api/visitor/modify',{operationId:'OP-SYN-VIS-CANCEL1',requestId:v2.requestId,action:'delete',expectedVersion:0})).status,'withdrawn');assert.equal(ownerVisitor.store.size,1);await ownerVisitor.api.call('/api/visitor/mine');assert.equal(ownerVisitor.store.size,0);
 console.log('Standalone visitor actual transport pathname -> authenticated HTTP -> SQLite owner/admin reads, request/edit/withdraw, denied routes PASS');
 await assert.rejects(()=>decideVisitor({...adminCtx,body:{...approveV,requestId:v2.requestId,operationId:'OP-SYN-VIS-APPROVE2',expectedVersion:1}}),e=>e.code==='conflict');
 assert.equal((await readVisitorMine({...ctx,body:{}})).data.requests.length,1);
 // A pending visitor has no attendance or payment. Finalized ledger and
 // all participant/payment/match data must be byte-for-byte unchanged.
 const v3={...oldRequest,operationId:'OP-SYN-VIS-REQUEST3',requestId:'VR-SYN-00000003',participantId:'PV-SYN-00000003'};
 await ownerVisitor.api.call('/api/visitor/request',v3);await ownerVisitor.api.call('/api/visitor/mine');
 sql.prepare("UPDATE ledger_rows SET status='confirmed' WHERE row_id=?").run(rowId);
 const protectedTables=['ledger_rows','attendances','payments','practices','match_sessions','cash_audits'];
 const frozen=()=>JSON.stringify(protectedTables.map(t=>sql.prepare('SELECT * FROM '+t+' ORDER BY rowid').all()));
 const beforeConfirmed=frozen(),pendingDecision={...approveV,requestId:v3.requestId,expectedVersion:0,operationId:'OP-SYN-VIS-CONFIRMED-REJECT'};
 await assert.rejects(()=>directAdmin.api.call('/api/visitor/decide',pendingDecision),e=>e.code==='conflict'&&e.detail==='FINANCE_CONFIRMED');
 assert.equal(directAdmin.store.size,0);
 await assert.rejects(()=>directAdmin.api.call('/api/visitor/decide',{...pendingDecision,action:'reject',expectedVersion:1}),e=>e.code==='conflict'&&e.detail==='VERSION_CHANGED');
 assert.equal((await doM('visitor/decide',jh,{...pendingDecision,action:'reject'})).status,403);
 assert.equal(frozen(),beforeConfirmed);
 const noticeBefore=visitorNotices.length;
 const decided=await directAdmin.api.call('/api/visitor/decide',{...pendingDecision,action:'reject'});
 assert.equal(decided.status,'rejected');assert.equal(frozen(),beforeConfirmed);
 await directAdmin.api.call('/api/visitor/admin-list');assert.equal(directAdmin.store.size,0);
 assert.equal((await mData('visitor/decide',ah,{...pendingDecision,action:'reject'})).status,'rejected');
 assert.equal(visitorNotices.length,noticeBefore+1);
 assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM visitor_decision_archive WHERE request_id=? AND action='reject'").get(v3.requestId).n,1);
 assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM operation_audit WHERE operation_id=? AND operation='visitor.decide'").get(pendingDecision.operationId).n,1);
 assert.equal(frozen(),beforeConfirmed);
 sql.prepare("UPDATE ledger_rows SET status='open' WHERE row_id=?").run(rowId);
 console.log('Pending visitor rejection after finance confirmation: real HTTP/transport/SQLite, protected rows unchanged, approval and approved rejection blocked, role/version/replay/notification PASS');
 // The earlier retirement regression seeded one historical attendance/payment
 // directly in its in-memory fixture. Remove ONLY those synthetic rows here
 // so the deployment witness is tested against genuine API-generated records.
 sql.prepare('DELETE FROM payments WHERE participant_id=?').run(newMember.memberId);
 sql.prepare('DELETE FROM attendances WHERE participant_id=?').run(newMember.memberId);
 const {participationWitnessClauses}=require('../scripts/app-native-business-stage.cjs');
 const witness=()=>sql.prepare('SELECT ('+participationWitnessClauses().join('+')+') AS n').get().n;
 assert.equal(witness(),0);
 sql.prepare("UPDATE visitor_requests SET last_operation_id='INVALID' WHERE request_id=?").run(vr.requestId);
 assert.ok(witness()>0);
 sql.prepare('UPDATE visitor_requests SET last_operation_id=? WHERE request_id=?').run(rejectV.operationId,vr.requestId);
 assert.equal(witness(),0);
 // #1267 direct add on the actual admin-only standalone transport.
 const directV={...oldRequest,operationId:'OP-SYN-VIS-DIRECT-1267',requestId:'VR-SYN-DIRECT1267',participantId:'PV-SYN-DIRECT1267',name:'架空直接'};
 const directBefore=visitorNotices.length,priorLedger=JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY rowid').all());
 await mData('visitor/admin-add',jh,directV,403);
 await assert.rejects(()=>ownerVisitor.api.call('/api/visitor/admin-add',directV),e=>e.code==='D1_UNSUPPORTED');
 await mData('visitor/admin-add',ah,{...directV,name:''},400);
 await mData('visitor/admin-add',ah,{...directV,nameKana:'ひらがな'},400);
 sql.prepare("UPDATE ledger_rows SET status='confirmed' WHERE row_id=?").run(rowId);
 await mData('visitor/admin-add',ah,directV,409);
 sql.prepare("UPDATE ledger_rows SET status='open' WHERE row_id=?").run(rowId);
 const directResult=await directAdmin.api.call('/api/visitor/admin-add',directV);
 assert.equal(directResult.status,'approved');assert.equal(directResult.version,1);assert.equal(directResult.notificationStatus,undefined);
 await directAdmin.api.call('/api/visitor/admin-list');assert.equal(directAdmin.store.size,0);
 assert.deepEqual(await mData('visitor/admin-add',ah,directV),directResult);
 await mData('visitor/admin-add',ah,{...directV,name:'相違'},409);
 const directRow=sql.prepare('SELECT * FROM visitor_requests WHERE request_id=?').get(directV.requestId);
 const directAttendance=sql.prepare('SELECT * FROM attendances WHERE participant_id=?').get(directV.participantId);
 assert.equal(directRow.requested_by_member_id,directRow.reviewed_by_member_id);assert.equal(directAttendance.registered_by_member_id,directRow.requested_by_member_id);assert.equal(directAttendance.attending,1);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM payments WHERE participant_id=?').get(directV.participantId).n,0);
 assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM operation_audit WHERE target_id=? AND operation='visitor.request'").get(directV.requestId).n,0);
 const directAudit=sql.prepare("SELECT operation,actor_member_id,target_id,result_json FROM operation_audit WHERE operation_id=?").get(directV.operationId);
 assert.equal(directAudit.operation,'visitor.admin-add');assert.equal(directAudit.actor_member_id,directRow.requested_by_member_id);assert.equal(directAudit.target_id,directV.requestId);assert.deepEqual(JSON.parse(directAudit.result_json).response,directResult);

 assert.equal((await lookupVisitorChange({...adminCtx,body:{requestId:directV.requestId,operationId:directV.operationId,mode:'admin-add'}})).data.status,'committed');
 assert.equal(visitorNotices.length,directBefore);assert.equal(JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY rowid').all()),priorLedger);assert.equal(witness(),0);
 // Reuse the normal rejection path without a provider, retaining audit.
 await decideVisitor({...adminCtx,body:{requestId:directV.requestId,practiceId,action:'reject',expectedVersion:1,operationId:'OP-SYN-DIRECT-REJECT1267'}});
 assert.equal(witness(),0);
 console.log('#1267 admin direct visitor HTTP/standalone, role/input/finance denial, replay, no notification/payment, compliance witness PASS');
 // Same-day other-income flow via the actual generated submitEditor,
 // native transport, authenticated HTTP, and real SQLite-backed D1 adapter.
 {
  const vm=require('node:vm'),assets=require('../scripts/app-native-legacy-assets.cjs').legacyAssets(root),browser={},storage=new Map(),requests=[];
  const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  const authCookie=ah.cookie;
  vm.runInNewContext(assets['d1-live-transport.js'],{window:browser,location:new URL('https://zenryoku-smash-app-native-business-stage.example.workers.dev/d1-app/liff/live.html'),AbortSignal,localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},fetch:async(p,o)=>{
   const endpoint=p.replace('/d1-app/v1/',''),body=o.body?JSON.parse(o.body):undefined;
   requests.push([endpoint,body]);
   return handle(req(endpoint,o.method,{...ah,...o.headers,cookie:authCookie},body),menuEnv,{clock:()=>now,fetchImpl:menuFetch});
  }});
  const values={ledgerKind:{value:'other'},ledgerEditDate:{value:date},ledgerEditLabel:{value:'【架空検証】収支テスト'},ledgerEditIncome:{value:'100',setCustomValidity(){}},ledgerEditExpense:{value:'',setCustomValidity(){}},ledgerEditForm:{reportValidity:()=>true}};
  const S={mode:'add',actor:{ledgerAvailable:true,receiptAvailable:true},ledgerRow:null};
  let seq=0;
  const ctx=vm.createContext({$:id=>values[id],S,uuid:()=> 'SYN-UI-LEDGER-'+String(++seq).padStart(8,'0'),guard:async f=>f(),gateEdit:()=>{},call:(p,b)=>browser.SMD1Transport.call(p,b),close:()=>{},attachAfterLedgerSave_:async()=>true,toast:()=>{},loadLedger:async()=>{},reload:async()=>{}});
  const src=assets['live.js'],start=src.indexOf('function updateLedgerAmountValidity_(){'),end=src.indexOf('function updateEditorKind()',start),submit=src.indexOf('async function submitEditor(event){'),stop=src.indexOf('async function submitReimbursement',submit);
  assert.ok(start>=0&&end>start&&submit>=0&&stop>submit);
  vm.runInContext(src.slice(start,end)+'\n'+src.slice(submit,stop),ctx);
  const before=(await browser.SMD1Transport.call('/api/ledger',{month:date.slice(0,7)})).closingBalance;
  await vm.runInContext('submitEditor({preventDefault(){}})',ctx);
  const added=requests.findLast(x=>x[0]==='ledger/change')[1];assert.equal(added.expense,0);assert.equal(added.income,100);assert.equal(added.date,date);
  let rows=(await browser.SMD1Transport.call('/api/ledger',{month:date.slice(0,7)}));assert.equal(rows.closingBalance,before+100);
  S.mode='edit';S.ledgerRow=rows.rows.find(x=>x.rowId===added.rowId);values.ledgerEditIncome.value='200';
  await vm.runInContext('submitEditor({preventDefault(){}})',ctx);
  rows=await browser.SMD1Transport.call('/api/ledger',{month:date.slice(0,7)});assert.equal(rows.closingBalance,before+200);
  await browser.SMD1Transport.call('/api/ledger/change',{operationId:'SYN-UI-LEDGER-DELETE',action:'delete',rowId:added.rowId,expectedVersion:rows.rows.find(x=>x.rowId===added.rowId).version});
  assert.equal((await browser.SMD1Transport.call('/api/ledger',{month:date.slice(0,7)})).closingBalance,before);
  assert.equal(storage.size,0);
  const future={...added,operationId:'SYN-UI-LEDGER-FUTURE',rowId:'O-SYN-UI-LEDGER-FUTURE',date:'2099-12-31'};
  await assert.rejects(()=>browser.SMD1Transport.call('/api/ledger/change',future),e=>e.code==='invalid_input'&&e.detail==='LEDGER_DATE_FUTURE'&&e.apiPath==='/api/ledger/change'&&e.apiAction==='add');
  assert.equal(storage.size,0);
  console.log('Generated other-income form -> native transport -> HTTP -> SQLite same-day add/edit/delete, blank expense zero, detailed rejection PASS');
 }
 // Collection and cash candidate on the existing native D1 schema.
 const {readCollection,setPayment,setCategory,setAdjustment,setExpense,readCash,saveCash,lookupCollection}=await import('../d1-staging/app-native/collection.mjs');
 const day={...adminCtx,now:new Date('2026-12-01T03:00:00Z')};
 assert.equal((await mData('overview',ah,{practiceId,selectEligible:true})).collectionAccess.canCollect,false);
 await mData('overview',jh,{practiceId},403);
 const bctx={...ctx,now:day.now};
 await submitAttendance({...ctx,body:{...attempt,operationId:'OP-SYN-COLL-ATTEND1',expectedVersion:null}});
 const pay={operationId:'OP-SYN-COLL-PAY001',practiceId,participantId:person,completed:true,expectedVersion:0};
 await assert.rejects(()=>setPayment({...adminCtx,body:pay}),e=>e.code==='conflict'&&e.detail==='COLLECTION_FUTURE');
 await assert.rejects(()=>setPayment({...bctx,body:pay}),e=>e.code==='forbidden');
 // Only synthetic earlier practices are finalized here to allow the target.
 sql.prepare("UPDATE ledger_rows SET status='confirmed' WHERE kind='practice' AND ledger_date<'2026-12-01'").run();
 const ov=(await readCollection({...day,body:{practiceId,selectEligible:true}})).data;
 assert.equal(ov.collectionAccess.canCollect,true);assert.equal(ov.participants.length,1);
 assert.equal(ov.ledger.expenseRecorded,false);assert.equal(ov.ledger.receiptCheckPending,false);
 assert.match(ov.ledger.receiptCursor,/^[1-9][0-9]*:[a-f0-9]{64}$/);
 {
 // Fault injection: a failed TODO-only SQL/guard must not fail a verified
 // core read, change balances, or authorize a caller who lacks core access.
 let evidenceReads=0;
 const brokenTodoDb={...db,prepare(q){if(q.includes(' AS receipt_check_pending')){evidenceReads++;throw Error('synthetic optional audit SQL failure');}return db.prepare(q);}};
 const partial=(await readCollection({...day,db:brokenTodoDb,body:{practiceId,selectEligible:true}})).data;
 assert.equal(partial.ledger.todoEvidenceUnavailable,true);assert.equal(partial.ledger.expenseRecorded,false);assert.equal(partial.ledger.todoEvidenceDiagnostic,'receipt_prepare');assert.equal(partial.ledger.receiptCheckPending,null);assert.equal(partial.ledger.receiptCursor,null);
 assert.deepEqual(partial.participants,ov.participants);assert.deepEqual(partial.collectionAccess,ov.collectionAccess);assert.equal(partial.ledger.balance,ov.ledger.balance);assert.equal(partial.ledger.version,ov.ledger.version);assert.equal(partial.ledger.income,ov.ledger.income);
 assert.equal(evidenceReads,1);
 const deferred=(await readCollection({...day,db:brokenTodoDb,body:{practiceId,todoDeferEvidence:true}})).data;
 assert.equal(deferred.ledger.todoEvidenceUnavailable,true);assert.deepEqual(deferred.participants,ov.participants);assert.equal(evidenceReads,1);
 await assert.rejects(()=>readCollection({...bctx,db:brokenTodoDb,body:{practiceId}}),e=>e.code==='forbidden');assert.equal(evidenceReads,1);
 assert.equal((await readCollection({...day,body:{practiceId}})).data.ledger.todoEvidenceUnavailable,false);
 // A cursor/anchor failure must not invalidate a successful independent receipt check.
 const brokenAnchorDb={...db,prepare(q){if(q.includes('AS receipt_cursor_rowid'))throw Error('synthetic cursor read failure');return db.prepare(q);}};
 const noAnchor=(await readCollection({...day,db:brokenAnchorDb,body:{practiceId}})).data.ledger;
 assert.equal(noAnchor.todoEvidenceUnavailable,false);assert.equal(noAnchor.receiptCheckPending,false);assert.equal(noAnchor.receiptCursor,null);assert.equal(noAnchor.todoEvidenceDiagnostic,'anchor_prepare');
 // Match D1's binary result without accepting arbitrary coercion.
 const binaryDb={...db,prepare(q){const stmt=db.prepare(q);if(!q.includes(' AS receipt_check_pending'))return stmt;return {...stmt,bind(...v){const x=stmt.bind(...v);return {...x,async all(){const a=await x.all();return {...a,results:a.results.map(r=>({...r,receipt_check_pending:String(r.receipt_check_pending)}))};}};}};}};
 assert.equal((await readCollection({...day,db:binaryDb,body:{practiceId}})).data.ledger.receiptCheckPending,false);
 // A formerly selected day can become ineligible, and selection may fall back.
 // Deferral must never transfer from the old practice to the new one.
 const missingId='PR-missing-fixture';
 const fallback=(await readCollection({...day,body:{practiceId:missingId,selectEligible:true,todoDeferEvidence:true}})).data;
 assert.ok(fallback.practice);assert.notEqual(fallback.practice.practiceId,missingId);
 assert.equal(fallback.ledger.todoEvidenceUnavailable,false);
 assert.equal(typeof fallback.ledger.receiptCheckPending,'boolean');
 const past=sql.prepare("SELECT p.practice_id FROM practices p JOIN ledger_rows l ON l.practice_id=p.practice_id AND l.kind='practice' WHERE p.enabled=1 AND p.practice_date<'2026-12-01' AND l.status='confirmed' LIMIT 1").get();
 if(past){const switched=(await readCollection({...day,body:{practiceId:past.practice_id,selectEligible:true,todoDeferEvidence:true}})).data;assert.ok(switched.practice);assert.notEqual(switched.practice.practiceId,past.practice_id);assert.equal(switched.ledger.todoEvidenceUnavailable,false);}

 console.log('Duty TODO isolation: optional SQL failure, core snapshot intact, defer, role denial and recovery PASS');
 }
 const cachedTodo=(await readCollection({...day,body:{practiceId,todoKnownVersion:ov.ledger.version,todoReceiptCursor:ov.ledger.receiptCursor}})).data;
 assert.equal(cachedTodo.ledger.expenseRecorded,false);assert.equal(cachedTodo.ledger.receiptCheckPending,null);
 assert.equal(cachedTodo.ledger.receiptCursor,ov.ledger.receiptCursor);
 // Receipt audit changes are independent of ledger version. A signed rowid
 // anchor must detect claim and terminal from another client, including abort/close.
 const todoDir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'zs-todo-cursor-')),todoDb=sql;
 try{
  const file=path.join(todoDir,'clone.sqlite');sql.prepare('VACUUM INTO ?').run(file);sql=new DatabaseSync(file);sql.exec('PRAGMA foreign_keys=ON');
  const hint=async cursor=>(await readCollection({...day,body:{practiceId,todoKnownVersion:ov.ledger.version,todoReceiptCursor:cursor}})).data.ledger;
  const first=(await readCollection({...day,body:{practiceId}})).data.ledger;
  const insert=sql.prepare('INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)');
  const stamp=day.now.toISOString(),hash='a'.repeat(64),proof='b'.repeat(64),resultHash='c'.repeat(64),mark='d'.repeat(64),claimId='OP-SYN-TODO-CLAIM',terminalId='RA-'+mark,marker='RV2-'+mark;
  const claim={protocol:2,requestHash:hash,terminalId,marker,version:ov.ledger.version,oldFileId:''};
  insert.run('OP-SYN-TODO-UNRELATED','todo.test','M-SYN',stamp,'unrelated','{}');
  const unrelated=await hint(first.receiptCursor);assert.equal(unrelated.receiptCheckPending,null);assert.notEqual(unrelated.receiptCursor,first.receiptCursor);
  insert.run(claimId,'receipt.claim','M-SYN',stamp,rowId,JSON.stringify(claim));
  const pending=await hint(unrelated.receiptCursor);assert.equal(pending.version,ov.ledger.version);assert.equal(pending.receiptCheckPending,true);
  assert.equal((await hint(pending.receiptCursor)).receiptCheckPending,null);
  insert.run(terminalId,'receipt.abort','M-SYN',stamp,rowId,JSON.stringify({protocol:2,status:'not_saved',claimId,requestHash:hash,marker,version:claim.version,oldFileId:'',reason:'RECEIPT_PERMISSION',proofMac:proof,resultHash}));
  const aborted=await hint(pending.receiptCursor);assert.equal(aborted.version,ov.ledger.version);assert.equal(aborted.receiptCheckPending,false);
  const legacyId='OP-SYN-TODO-LEGACY',legacyMarker='e'.repeat(64),legacyTerminal='RA-'+legacyMarker;
  insert.run(legacyId,'receipt.claim','M-SYN',stamp,rowId,JSON.stringify({requestHash:hash,terminalId:legacyTerminal,marker:legacyMarker,version:claim.version,oldFileId:''}));
  const legacyPending=await hint(aborted.receiptCursor);assert.equal(legacyPending.receiptCheckPending,true);
  insert.run(legacyTerminal,'receipt.close','M-SYN',stamp,rowId,JSON.stringify({protocol:1,status:'closed_unknown',originalActor:'M-SYN',claimId:legacyId,requestHash:hash,marker:legacyMarker,version:claim.version,oldFileId:'',reason:'ADMIN_CLOSE_NO_FILE_OBSERVED',proofMac:proof,resultHash}));
  const closed=await hint(legacyPending.receiptCursor);assert.equal(closed.version,ov.ledger.version);assert.equal(closed.receiptCheckPending,false);
  const forged=closed.receiptCursor.split(':')[0]+':'+ '0'.repeat(64);assert.equal((await hint(forged)).receiptCheckPending,false);
  const noHint=(await readCollection({...day,body:{practiceId,todoKnownVersion:ov.ledger.version}})).data.ledger;assert.equal(noHint.receiptCheckPending,false);
  // The normal refresh searches rowid ranges, not the entire audit history.
  const plan=sql.prepare("EXPLAIN QUERY PLAN SELECT 1 FROM operation_audit t WHERE t.rowid>? AND t.target_id=? AND t.operation IN ('receipt.claim','receipt.attach','receipt.abort','receipt.close')").all(Number(closed.receiptCursor.split(':')[0]),rowId);
  assert.ok(plan.some(x=>/SEARCH.*INTEGER PRIMARY KEY.*rowid>\?/.test(x.detail)),JSON.stringify(plan));
  console.log('Duty TODO receipt cursor: same-version claim/abort/close, unrelated audit, tampered cursor, indexed rowid tail PASS');
 }finally{if(sql!==todoDb)sql.close();sql=todoDb;fs.rmSync(todoDir,{recursive:true,force:true});}
 assert.equal((await readCollection({...day,body:{practiceId,todoKnownVersion:0}})).data.ledger.expenseRecorded,false);
 await assert.rejects(()=>readCollection({...day,body:{todoKnownVersion:1}}),e=>e.code==='invalid_input');
 // Match the old JS prefix calculation exactly, including other-income,
 // reimbursement and same-day ordering, while returning one ledger row.
 async function compactOverviewParity(){
  const rows=sql.prepare("SELECT * FROM ledger_rows ORDER BY ledger_date,CASE kind WHEN 'opening' THEN 0 WHEN 'practice' THEN 1 WHEN 'reimbursement' THEN 2 ELSE 3 END,row_id").all(),pos=rows.findIndex(x=>x.row_id===rowId);
  assert.ok(pos>=0);const expected=rows[pos].status==='open'&&rows[pos].ledger_date<='2026-12-01'&&rows.slice(0,pos).every(x=>x.kind==='opening'||x.status==='confirmed');
  const data=(await readCollection({...day,ledgerEnabled:true,body:{practiceId}})).data;
  assert.equal(data.ledger.canConfirm,expected);assert.equal(data.ledger.balance,rows[pos].balance_yen);assert.equal(data.ledger.rowId,rowId);return data;
 }
 await compactOverviewParity();
 // Verify the selected-day predecessor independently for every fixture day,
 // including explicit/default/fallback selection. No write paths changed.
 async function checkOverviewPredecessor(body,now=day.now){
  const data=(await readCollection({...day,now,body})).data;
  const today=new Date(now.getTime()+9*3600000).toISOString().slice(0,10);
  const all=sql.prepare("SELECT p.practice_id,p.practice_date,p.start_time,l.status FROM practices p JOIN ledger_rows l ON l.row_id='P-'||p.practice_id AND l.practice_id=p.practice_id AND l.kind='practice' AND l.ledger_date=p.practice_date AND l.publish_operation_id=p.confirm_operation_id WHERE p.enabled=1 ORDER BY p.practice_date,p.start_time,p.practice_id").all();
  const eligible=all.filter(p=>p.status!=='confirmed'||p.practice_date===today);
  const selected=body.selectEligible?(eligible.find(p=>p.practice_id===body.practiceId)||eligible.find(p=>p.practice_date>=today)):(body.practiceId?all.find(p=>p.practice_id===body.practiceId):all.at(-1));
  assert.equal(data.practice?.practiceId,selected?.practice_id);
  if(!selected)return;
  const prev=sql.prepare("SELECT practice_id,practice_date,confirm_operation_id FROM practices WHERE enabled=1 AND practice_date<? ORDER BY practice_date DESC,practice_id DESC LIMIT 1").get(selected.practice_date);
  const ok=!prev||!!sql.prepare("SELECT 1 FROM ledger_rows WHERE practice_id=? AND row_id=? AND kind='practice' AND ledger_date=? AND publish_operation_id=? AND status='confirmed'").get(prev.practice_id,'P-'+prev.practice_id,prev.practice_date,prev.confirm_operation_id);
  assert.equal(data.collectionAccess.previousPracticeId,prev?.practice_id||'');
  assert.equal(data.collectionAccess.previousUnconfirmed,!ok);
  assert.equal(data.collectionAccess.canCollect,selected.practice_date<=today&&selected.status==='open'&&ok);
 }
 for(const p of sql.prepare('SELECT practice_id FROM practices WHERE enabled=1').all()){
  await checkOverviewPredecessor({practiceId:p.practice_id});
  await checkOverviewPredecessor({practiceId:p.practice_id,selectEligible:true});
 }
 await checkOverviewPredecessor({});
 await checkOverviewPredecessor({practiceId:'PR-missing-fixture',selectEligible:true});
 await checkOverviewPredecessor({selectEligible:true},new Date('2099-12-31T00:00:00Z'));
 await assert.rejects(()=>readCollection({...day,body:{practiceId:'PR-missing-fixture'}}),e=>e.code==='not_found');
 // The SQLite-backed D1 adapter opens its own transaction per batch.
 try{
  const add=sql.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,kind,status,version,income_yen,expense_yen,balance_yen) VALUES(?,?,'架空','other','open',1,0,0,1000)");
  add.run('O-COMPACT-LATER','2026-12-01');await compactOverviewParity();
  add.run('O-COMPACT-EARLIER','2026-11-30');assert.equal((await compactOverviewParity()).ledger.canConfirm,false);
  sql.exec("UPDATE ledger_rows SET status='confirmed' WHERE row_id='O-COMPACT-EARLIER'");await compactOverviewParity();
 }finally{sql.exec("DELETE FROM ledger_rows WHERE row_id IN ('O-COMPACT-EARLIER','O-COMPACT-LATER')");}
 console.log('Collection overview: compact selected ledger row and exact prior-row confirmation parity PASS (SQLite only)');
 sql.exec("CREATE TRIGGER test_payment_audit_fail BEFORE INSERT ON operation_audit WHEN NEW.operation='payment' BEGIN SELECT RAISE(ABORT,'TEST'); END");
 await assert.rejects(()=>setPayment({...day,body:pay}),e=>e.code==='result_unknown');
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM payments').get().n,0);
 sql.exec('DROP TRIGGER test_payment_audit_fail');
 const paid=(await setPayment({...day,body:pay})).data;assert.equal(paid.income,800);assert.equal(paid.version,1);
 assert.deepEqual((await setPayment({...day,body:pay})).data,paid);
 assert.equal((await lookupCollection({...day,body:{operationId:pay.operationId,mode:'payment',targetId:practiceId+'|'+person}})).data.status,'committed');
 await assert.rejects(()=>setPayment({...day,body:{...pay,operationId:'OP-SYN-COLL-STALE1'}}),e=>e.code==='conflict'&&e.detail==='COLLECTION_VERSION');
 const adj=(await setAdjustment({...day,body:{operationId:'OP-SYN-COLL-ADJ001',practiceId,value:-100,expectedVersion:paid.ledgerVersion}})).data;
 assert.equal(adj.income,700);assert.equal(adj.adjustment,-100);
 let exp=(await setExpense({...day,body:{operationId:'OP-SYN-COLL-EXP001',practiceId,value:200,expectedVersion:adj.ledgerVersion}})).data;
 assert.equal(exp.expense,200);assert.equal(exp.balance,adj.balance-200);
 assert.equal((await readCollection({...day,body:{practiceId}})).data.ledger.expenseRecorded,true);
 const zeroExpense=(await setExpense({...day,body:{operationId:'OP-SYN-TODO-EXP-ZERO',practiceId,value:0,expectedVersion:exp.ledgerVersion}})).data;
 const zeroTodo=(await readCollection({...day,body:{practiceId}})).data;
 assert.equal(zeroTodo.ledger.expense,0);assert.equal(zeroTodo.ledger.expenseRecorded,false);
 exp=(await setExpense({...day,body:{operationId:'OP-SYN-TODO-EXP-RESTORE',practiceId,value:200,expectedVersion:zeroExpense.ledgerVersion}})).data;
 // Migrate the populated fixture with the same atomic plan intended for the
 // dedicated validation database. No original migration is edited.
 const signed=require('../scripts/native-signed-collection.cjs');
 const schemaRows=()=>sql.prepare(signed.schemaSql).all();
 const triggerRows=()=>sql.prepare(signed.triggerSql).all();
 const orderedColumns='row_id,ledger_date,label,income_yen,expense_yen,balance_yen,confirmed_by,kind,practice_id,status,version,adjustment_yen,item,payee,receipt_file_id,created_by_member_id,publish_operation_id';
 const oldRows=sql.prepare('SELECT '+orderedColumns+' FROM ledger_rows ORDER BY row_id').all();
 const oldSetup=sql.prepare('SELECT * FROM app_setup_state').all(),oldAudits=sql.prepare('SELECT * FROM operation_audit ORDER BY operation_id').all(),oldTriggers=triggerRows();
 assert.equal(signed.schemaState(schemaRows()),'legacy');
 const snapshot=()=>sql.prepare(signed.snapshotSql).get().payload;
 const migration=signed.plan(schemaRows(),oldTriggers,snapshot());
 const migrate=steps=>{sql.exec('BEGIN');try{for(const x of steps)sql.prepare(x.sql).all(...x.params);sql.exec('COMMIT');}catch(e){sql.exec('ROLLBACK');throw e;}};
 assert.throws(()=>migrate(signed.plan(schemaRows(),oldTriggers,'[]')));
 assert.throws(()=>migrate([...migration,{sql:"SELECT json_extract('MIGRATION_ROLLBACK_TEST','$.ok')",params:[]}]));
 assert.equal(signed.schemaState(schemaRows()),'legacy');assert.deepEqual(triggerRows(),oldTriggers);
 migrate(migration);assert.equal(signed.schemaState(schemaRows()),'signed');
 assert.deepEqual(sql.prepare('SELECT '+orderedColumns+' FROM ledger_rows ORDER BY row_id').all(),oldRows);
 assert.deepEqual(sql.prepare('SELECT * FROM app_setup_state').all(),oldSetup);
 assert.deepEqual(sql.prepare('SELECT * FROM operation_audit ORDER BY operation_id').all(),oldAudits);
 assert.deepEqual(triggerRows(),oldTriggers);
 assert.deepEqual(sql.prepare('PRAGMA foreign_key_check').all(),[]);
 assert.throws(()=>sql.prepare("UPDATE ledger_rows SET income_yen=-1 WHERE kind='opening'").run());
 assert.throws(()=>sql.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version) VALUES('O-NEGATIVE','2026-12-01','invalid',-1,0,0,'other','open',1)").run());
 assert.throws(()=>sql.prepare("UPDATE ledger_rows SET expense_yen=-1 WHERE row_id=?").run(rowId));
 const negative=(await setAdjustment({...day,body:{operationId:'OP-SYN-COLL-ADJ002',practiceId,value:-900,expectedVersion:exp.ledgerVersion}})).data;
 assert.equal(negative.income,-100);assert.equal(negative.balance,exp.balance-800);
 const cancelReq={...pay,operationId:'OP-SYN-COLL-NEGATIVE',expectedVersion:paid.version,completed:false};
 const canceled=(await setPayment({...day,body:cancelReq})).data;
 assert.equal(canceled.income,-900);assert.equal(canceled.balance,negative.balance-800);assert.equal(canceled.expense,200);
 assert.deepEqual((await setPayment({...day,body:cancelReq})).data,canceled);
 const negativeView=(await readCollection({...day,body:{practiceId}})).data;assert.equal(negativeView.ledger.income,-900);assert.equal(negativeView.completedCount,0);
 const {readLedger:readNegativeLedger}=await import('../d1-staging/app-native/ledger.mjs');
 assert.equal((await readNegativeLedger({...day,body:{month:'2026-12'}})).data.rows.find(x=>x.rowId===rowId).income,-900);
 assert.equal((await readCash({...day,body:{practiceId}})).data.bookBalance,canceled.balance);
 const restored=(await setPayment({...day,body:{...pay,operationId:'OP-SYN-COLL-RESTORE',expectedVersion:canceled.version}})).data;
 assert.equal(restored.income,-100);
 exp=(await setAdjustment({...day,body:{operationId:'OP-SYN-COLL-RESTADJ',practiceId,value:-100,expectedVersion:restored.ledgerVersion}})).data;
 assert.equal(exp.income,700);assert.equal(exp.expense,200);
 console.log('Signed practice income: populated schema migration rollback/preservation, negative adjustment and cancellation, replay, ledger/cash and restoration PASS (SQLite only)');
 const beforeCash=(await readCash({...day,body:{practiceId}})).data;
 const cash={operationId:'OP-SYN-COLL-CASH01',practiceId,counts:{...beforeCash.counts,1000:1,500:1},expectedVersion:0};
 const earlyCashLedgerDigest=JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all());
 await assert.rejects(()=>saveCash({...bctx,body:cash}),e=>e.code==='forbidden');
 const early=(await saveCash({...adminCtx,body:cash})).data;assert.equal(early.version,1);assert.equal(early.actual,1500);assert.equal(JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all()),earlyCashLedgerDigest);
 const reopenedEarlyCash=(await readCash({...day,body:{practiceId}})).data;assert.deepEqual(reopenedEarlyCash.counts,early.counts);assert.equal(reopenedEarlyCash.version,1);
 const laterCash={...cash,operationId:'OP-SYN-COLL-CASH02',expectedVersion:1};
 const savedCash=(await saveCash({...day,body:laterCash})).data;
 assert.equal(savedCash.actual,1500);assert.equal(savedCash.difference,1500-exp.balance);
 assert.deepEqual((await saveCash({...day,body:laterCash})).data,savedCash);assert.equal(savedCash.version,2);await assert.rejects(()=>saveCash({...day,body:{...cash,operationId:'OP-SYN-COLL-CASH03'}}),e=>e.code==='conflict');
 // #1262: 99 is a new-write limit, not a historical receipt limit.
 const legacyCash={...laterCash,operationId:'OP-SYN-COLL-CASH-LEGACY1262',expectedVersion:2,counts:{...laterCash.counts,100:100,50:9999}};
 const ledgerBeforeLegacy=JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all());
 await assert.rejects(()=>saveCash({...day,body:legacyCash}),e=>e.code==='invalid_input');
 const {appNativeHashRequest:cashHash}=await import('../d1-staging/app-native/schedule-add.mjs');
 const legacyHash=await cashHash(day.auditHmacKey,['cash.save',savedCash.updatedBy,practiceId,2,legacyCash.counts]);
 const legacyResponse={...savedCash,operationId:legacyCash.operationId,version:3,counts:legacyCash.counts};
 sql.prepare('INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)').run(legacyCash.operationId,'cash.save',savedCash.updatedBy,day.now.toISOString(),practiceId,JSON.stringify({requestHash:legacyHash,response:legacyResponse}));
 assert.deepEqual((await saveCash({...day,body:legacyCash})).data,legacyResponse);
 await assert.rejects(()=>saveCash({...day,body:{...legacyCash,counts:{...legacyCash.counts,100:99}}}),e=>e.code==='conflict');
 const oldRow=sql.prepare('SELECT * FROM cash_audits WHERE practice_id=?').get(practiceId);
 sql.prepare('UPDATE cash_audits SET counts_json=? WHERE practice_id=?').run(JSON.stringify(legacyCash.counts),practiceId);
 assert.deepEqual((await readCash({...day,body:{practiceId}})).data.counts,legacyCash.counts);
 sql.prepare('UPDATE cash_audits SET counts_json=? WHERE practice_id=?').run(oldRow.counts_json,practiceId);
 sql.prepare('DELETE FROM operation_audit WHERE operation_id=?').run(legacyCash.operationId);
 assert.equal(JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all()),ledgerBeforeLegacy);
 assert.equal((await readCash({...day,body:{practiceId}})).data.savedBookBalance,exp.balance);
 assert.equal(sql.prepare('SELECT balance_yen FROM ledger_rows WHERE row_id=?').get(rowId).balance_yen,exp.balance);
 const cat=(await setCategory({...day,body:{operationId:'OP-SYN-COLL-CAT001',practiceId,participantId:person,category:'student',expectedVersion:0}})).data;
 assert.equal(cat.fee,400);assert.equal(cat.balance,exp.balance-400);
 const {collectionWitnessClauses}=require('../scripts/app-native-business-stage.cjs');
 assert.equal(sql.prepare('SELECT ('+collectionWitnessClauses().join('+')+') AS n').get().n,0);
 {
 // Native ledger chronology and balance preservation, using the real
 // collection result and no additional synthetic deployment.
 const {readLedger,changeLedger,lookupLedger}=await import('../d1-staging/app-native/ledger.mjs');
 const ledgerCtx={...day,now:new Date('2026-12-02T03:00:00Z')};
 const firstLedger=(await readLedger({...ledgerCtx,body:{month:'2026-12'}})).data;
 const practiceRow=firstLedger.rows.find(x=>x.rowId===rowId);assert.ok(practiceRow?.practice);const master=sql.prepare('SELECT practice_date,place,start_time,end_time,hours FROM practices WHERE practice_id=?').get(practiceRow.practiceId);assert.deepEqual(practiceRow.practice,{date:master.practice_date,place:master.place,startTime:master.start_time,endTime:master.end_time,hours:master.hours});
 assert.equal((await mData('ledger',ah,{month:'2026-12'})).closingBalance,firstLedger.closingBalance);assert.deepEqual(firstLedger.availableMonths,sql.prepare("SELECT DISTINCT substr(ledger_date,1,7) month FROM ledger_rows WHERE kind<>'opening' ORDER BY month").all().map(x=>x.month));assert.ok(!firstLedger.availableMonths.includes('2026-11'),'opening-only month is excluded');const emptyLedger=(await readLedger({...ledgerCtx,body:{month:'2026-11'}})).data;assert.ok(emptyLedger.rows.every(x=>x.kind==='opening'));assert.deepEqual(emptyLedger.availableMonths,firstLedger.availableMonths);
 await mData('ledger',jh,{month:'2026-12'},403);
 const r1={operationId:'OP-SYN-LEDGER-ADD1',action:'add',kind:'reimbursement',rowId:'R-SYN-LEDGER-0001',date:'2026-12-01',item:'シャトル',payee:'架空 太郎',amount:100};
 const r2={operationId:'OP-SYN-LEDGER-ADD2',action:'add',kind:'other',rowId:'O-SYN-LEDGER-0002',date:'2026-12-01',label:'架空収入',income:250,expense:0};
 await changeLedger({...ledgerCtx,body:r1});await changeLedger({...ledgerCtx,body:r2});
 const displayRows=(await readLedger({...ledgerCtx,body:{month:'2026-12'}})).data.rows;
 assert.equal(displayRows.find(x=>x.rowId===r1.rowId).item,'シャトル');assert.equal(displayRows.find(x=>x.rowId===r1.rowId).label,'立替精算：シャトル（架空太郎）');assert.equal(displayRows.find(x=>x.rowId===r1.rowId).payee,'架空太郎');assert.equal(displayRows.find(x=>x.rowId===r2.rowId).label,'架空収入');
 assert.equal((await readLedger({...ledgerCtx,body:{month:'2026-12'}})).data.closingBalance,firstLedger.closingBalance+150);
 const conf={operationId:'OP-SYN-LEDGER-CON1',action:'confirm',rowId:r1.rowId,expectedVersion:1};
 await assert.rejects(()=>changeLedger({...ledgerCtx,body:conf}),e=>e.code==='conflict');
 const pRow=sql.prepare('SELECT * FROM ledger_rows WHERE row_id=?').get(rowId);
 const displayed=(await readLedger({...ledgerCtx,body:{month:'2026-12'}})).data.rows.find(x=>x.rowId===rowId);
 const collection=await mData('overview',ah,{practiceId,selectEligible:true});
 assert.ok(collection.ledger.unpaid&&Number.isSafeInteger(collection.ledger.unpaid.count)&&Number.isSafeInteger(collection.ledger.unpaid.amount));
 assert.equal(displayed.income-displayed.adjustment,collection.completedFee);
 const confirmPractice={operationId:'OP-SYN-LEDGER-CONP',action:'confirm',rowId,expectedVersion:pRow.version,unpaid:collection.ledger.unpaid};
 const stale={...confirmPractice,unpaid:{...collection.ledger.unpaid,count:collection.ledger.unpaid.count+1}};
 await assert.rejects(()=>changeLedger({...ledgerCtx,body:stale}),e=>e.code==='conflict');
 assert.equal(sql.prepare('SELECT version FROM ledger_rows WHERE row_id=?').get(rowId).version,pRow.version);
 const confirmedPractice=(await changeLedger({...ledgerCtx,body:confirmPractice})).data;
 assert.deepEqual((await changeLedger({...ledgerCtx,body:confirmPractice})).data,confirmedPractice);
 await assert.rejects(()=>changeLedger({...ledgerCtx,body:stale}),e=>e.code==='conflict');

 const c1=(await changeLedger({...ledgerCtx,body:conf})).data;assert.equal(c1.version,2);
 assert.deepEqual((await changeLedger({...ledgerCtx,body:conf})).data,c1);
 assert.equal((await lookupLedger({...ledgerCtx,body:{rowId:r1.rowId,operationId:conf.operationId}})).data.status,'committed');
 const c2={operationId:'OP-SYN-LEDGER-CON2',action:'confirm',rowId:r2.rowId,expectedVersion:1};
 await changeLedger({...ledgerCtx,body:c2});
 const unlock={operationId:'OP-SYN-LEDGER-UNL1',action:'unlock',rowId:r1.rowId,expectedVersion:2};
 await assert.rejects(()=>changeLedger({...ledgerCtx,body:unlock}),e=>e.code==='conflict');
 await assert.rejects(()=>changeLedger({...bctx,body:unlock}),e=>e.code==='forbidden');
 await changeLedger({...ledgerCtx,body:{...unlock,operationId:'OP-SYN-LEDGER-UNL2',rowId:r2.rowId}});
 await changeLedger({...ledgerCtx,body:unlock});
 const edit={...r1,operationId:'OP-SYN-LEDGER-EDIT',action:'edit',expectedVersion:3,amount:200};
 const beforeLedger=JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all());
 sql.exec("CREATE TRIGGER test_ledger_audit_fail BEFORE INSERT ON operation_audit WHEN NEW.operation='ledger.change' BEGIN SELECT RAISE(ABORT,'TEST'); END");
 await assert.rejects(()=>changeLedger({...ledgerCtx,body:edit}),e=>e.code==='result_unknown');
 assert.equal(JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all()),beforeLedger);
 sql.exec('DROP TRIGGER test_ledger_audit_fail');
 await changeLedger({...ledgerCtx,body:edit});
 const o=sql.prepare('SELECT version FROM ledger_rows WHERE row_id=?').get(r2.rowId);
 await changeLedger({...ledgerCtx,body:{operationId:'OP-SYN-LEDGER-DEL1',action:'delete',rowId:r2.rowId,expectedVersion:o.version}});
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM ledger_rows WHERE row_id=?').get(r2.rowId).n,0);
 await assert.rejects(()=>changeLedger({...ledgerCtx,body:{...r2,operationId:'OP-SYN-LEDGER-REUSE'}}),e=>e.code==='conflict');
 const {ledgerWitnessClauses}=require('../scripts/app-native-business-stage.cjs');
 assert.equal(sql.prepare('SELECT ('+ledgerWitnessClauses().join('+')+') AS n').get().n,0);
 assert.equal((await mData('ledger/lookup',ah,{rowId:r1.rowId,operationId:conf.operationId})).status,'committed');
 console.log('Native ledger month, add/edit/delete, confirmation order, reverse unlock and audit rollback PASS (SQLite only)');
 }
 {
 // Use the actual native schema and legacy generation engine (native lineup policy corrected), not the old
 // fixture-only match tables. Extra attendees are local SQLite test data only.
 const {createMatch,updateMatch,deleteMatch,readMatch,lookupMatch,issueMatchGuest,revokeMatchGuest,readMatchGuest}=await import('../d1-staging/app-native/match-native.mjs');
 const fixture=(await import('../d1-staging/app-native/match-engine.mjs')).default;
 await import('./check-match-singles-1078.mjs');
 const gas=require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../gas-staging/コード.gs'),'utf8'),sandbox={};
 require('node:vm').runInNewContext(gas.slice(0,gas.indexOf('// ==================== Code.gs')),sandbox);
 // #1078 permits a native singles extension but requires identical legacy seeded outputs.
 for(const n of [4,9,20,30]){const people=Array.from({length:n},(_,i)=>({participationId:'P'+i,name:'架空'+i,nameKana:'カクウ'+i,attending:true,category:'member',memo:''}));for(const seed of [17,37,101]){const input={practiceId:'PARITY',people,enabledCourts:[1,2,3,4],lookaheadCount:5,seed,candidateCount:120};assert.equal(JSON.stringify(fixture.create(input)),JSON.stringify(sandbox.SMMatchCore.create(input)),'legacy create output parity '+n+'/'+seed);}}
 // Native history-stat reuse must give identical seeded outputs to unchanged GAS.
 for(const n of [20,30]){const people=Array.from({length:n},(_,i)=>({participationId:'P'+i,name:'架空'+i,nameKana:'カクウ'+i,attending:true,category:'member',memo:''}));const settings={enabledCourts:[1,2,3,4],excludedIds:['P'+(n-1)],fixedGroups:[{groupId:'G1',participationIds:['P0','P1']}]},history=[];for(let k=1;k<=20;k++){const seed=17+k*7919,a=fixture.generateOne(people,settings,history,k,seed,120),b=sandbox.SMMatchCore.generateOne(people,settings,history,k,seed,120);assert.equal(JSON.stringify(a),JSON.stringify(b),'seeded GAS parity '+n+'/'+k);history.push(a);}}
 // A newly configured group containing an excluded person cannot implicitly
 // invalidate another member of a previously generated team.
 const storedRound={courts:[{courtNumber:1,teamA:['P1','P2'],teamB:['P3','P4']}]};
 const storedPeople=['P1','P2','P3','P4','P5'].map(x=>({participationId:x,name:x,attending:true}));
 const storedState={people:storedPeople,settings:{enabledCourts:[1],excludedIds:['P5'],fixedGroups:[{groupId:'G-NEW',participationIds:['P1','P5']}]}};
 assert.doesNotThrow(()=>fixture.checkLineup(storedState,storedRound));
 assert.throws(()=>fixture.checkLineup({...storedState,settings:{...storedState.settings,excludedIds:['P1']}},storedRound),e=>e.code==='INVALID_LINEUP'&&e.message.includes('除外・欠席中'));
 assert.throws(()=>fixture.checkLineup({...storedState,settings:{...storedState.settings,enabledCourts:[2]}},storedRound),e=>e.code==='INVALID_LINEUP'&&e.message.includes('使用停止中'));
 const mc={...day};
 assert.equal((await mData('match/practices',ah,{})).practices.some(p=>p.practiceId===practiceId),true);
 const matchAssets={'match.html':'management','match-view.html':'view'};
 const matchPage=(page,head)=>worker(new Request(origin+'/d1-app/liff/'+page,{headers:head}),me,{clock:()=>now,legacyAssets:matchAssets});
 assert.equal(await (await matchPage('match-view.html',jh)).text(),'view');
 const previousLiffSubject=liffSubject,previousAccessToken=accessToken;
 liffSubject=sub;accessToken='fictional-match-admin-access-12345';
 const matchAdminBrowser=await newChallenge(undefined,me),matchAdminLogin=await exchange(matchAdminBrowser,{},me);assert.equal(matchAdminLogin.status,200);
 const matchAdminAuth={browser:matchAdminBrowser.browser,session:cookie(matchAdminLogin,'__Host-zs_app_session')},matchAdminInfo=await session(matchAdminAuth,me),matchAdminHead=headers(matchAdminAuth,matchAdminInfo.csrfToken);
 assert.equal(matchAdminInfo.role,'admin');liffSubject=previousLiffSubject;accessToken=previousAccessToken;
 const schedulePageReq=(head={})=>worker(new Request(origin+'/d1-app/liff/schedule-master.html',{headers:head}),me,{clock:()=>now,legacyAssets:{'schedule-master.html':'<body data-liff-id="">standalone schedule</body>'}});
 assert.equal((await schedulePageReq()).headers.get('location'),'/d1-app/liff/?entry=scheduleMaster');
 assert.equal((await schedulePageReq(jh)).status,403);
 assert.equal((await schedulePageReq(ah)).headers.get('location'),'/d1-app/liff/?entry=scheduleMaster');
 assert.equal((await schedulePageReq(matchAdminHead)).status,200);
 const scheduleBrowser=visitorBrowser(matchAdminHead,'/d1-app/liff/schedule-master.html');
 assert.ok(Array.isArray((await scheduleBrowser.api.call('/api/schedule/list',{month:'2026-12'})).schedules));
 await assert.rejects(()=>scheduleBrowser.api.call('/api/overview'),e=>e.code==='D1_UNSUPPORTED');
 await assert.rejects(()=>visitorBrowser(jh,'/d1-app/liff/schedule-master.html').api.call('/api/schedule/list',{month:'2026-12'}),e=>e.code==='forbidden');
 assert.equal(await (await matchPage('match-view.html',matchAdminHead)).text(),'view');
 const ordinaryManager=await matchPage('match.html',jh);assert.equal(ordinaryManager.status,303);assert.equal(ordinaryManager.headers.get('location'),'/d1-app/liff/match-view.html');
 assert.equal(await (await matchPage('match.html',matchAdminHead)).text(),'management');assert.equal(await (await matchPage('match.html?from=line',matchAdminHead)).text(),'management');assert.equal((await matchPage('match.html?from=line',jh)).headers.get('location'),'/d1-app/liff/match-view.html');assert.equal((await matchPage('match.html?from=line',{})).headers.get('location'),'/d1-app/liff/?entry=matchManage');for(const bad of ['match.html?from=other','match.html?from=line&from=line','match-view.html?from=line'])assert.equal((await matchPage(bad,matchAdminHead)).status,404);
 const unauthManage=await matchPage('match.html',{});assert.equal(unauthManage.status,303);assert.equal(unauthManage.headers.get('location'),'/d1-app/liff/?entry=matchManageMenu');
 const unauthView=await matchPage('match-view.html',{});assert.equal(unauthView.status,303);assert.equal(unauthView.headers.get('location'),'/d1-app/liff/?entry=match');
 const create={operationId:'OP-SYN-MATCH-CREATE',practiceId,enabledCourts:[1,2],lookaheadCount:5,excludedIds:[],fixedGroups:[]};
 await assert.rejects(()=>createMatch({...mc,body:create}),e=>e.code==='conflict');
 for(let i=0;i<7;i++)sql.prepare("INSERT INTO attendances(practice_id,participant_id,display_name,name_kana,category,attending,remark,version,registered_by_member_id) VALUES(?,?,?,?,'member',1,'',0,?)").run(practiceId,'M-FIX-MATCH-'+i,'架空'+i,'カクウ'+i,adminCtx.verifiedLineSubject);
 await assert.rejects(()=>createMatch({...bctx,body:create}),e=>e.code==='forbidden');
 const v=await mData('match/create',ah,create);assert.equal(v.session.rounds.length,5);assert.equal(v.session.rounds[0].courts.length,2);
 // Live participant editing is allowed after creation, while the match keeps the original snapshot.
 const originalRoster=JSON.stringify(v.session.people),originalNumbers=JSON.stringify(v.numberMap);
 const changedParticipant={operationId:'OP-SYN-MATCH-ROSTER-EDIT1',practiceId,participantId:'M-FIX-MATCH-0',action:'edit',expectedVersion:0,name:'架空0',nameKana:'カクウ0',category:'member',attending:false,memo:'変更済'};
 // Finance protection must still reject edits on a confirmed practice.
 await mData('participant/change',ah,{...changedParticipant,operationId:'OP-SYN-MATCH-ROSTER-BLOCK'},409);
 const {changeLedger}=await import('../d1-staging/app-native/ledger.mjs');
 const rosterLedgerCtx={...day,now:new Date('2026-12-02T03:00:00Z')};
 const rosterLedgerVersion=()=>sql.prepare('SELECT version FROM ledger_rows WHERE row_id=?').get(rowId).version;
 await changeLedger({...rosterLedgerCtx,body:{operationId:'OP-SYN-MATCH-ROSTER-UNLOCK',action:'unlock',rowId,expectedVersion:rosterLedgerVersion()}});
 const changed=await mData('participant/change',ah,changedParticipant);assert.equal(changed.version,1);
 const liveList=await mData('participant/list',ah,{practiceId});assert.equal(liveList.matchLocked,false);assert.equal(liveList.participants.find(p=>p.participantId===changedParticipant.participantId).attending,false);
 const same=await mData('match/get',ah,{practiceId});assert.equal(JSON.stringify(same.session.people),originalRoster);assert.equal(JSON.stringify(same.numberMap),originalNumbers);
 sql.prepare("INSERT INTO attendances(practice_id,participant_id,display_name,name_kana,category,attending,remark,version,registered_by_member_id) VALUES(?,?,?,?,'member',1,'',0,?)").run(practiceId,'M-FIX-MATCH-LATE','後から参加','アト',adminCtx.verifiedLineSubject);
 assert.equal((await mData('match/get',ah,{practiceId})).numberMap['M-FIX-MATCH-LATE'],undefined);
 const start={operationId:'OP-SYN-MATCH-START1',practiceId,expectedSessionVersion:1,expectedSettingsVersion:1,action:'start'};
 sql.exec("CREATE TRIGGER test_match_audit_fail BEFORE INSERT ON match_operation_audit WHEN NEW.action='start' BEGIN SELECT RAISE(ABORT,'TEST'); END");
 await assert.rejects(()=>updateMatch({...mc,body:start}),e=>e.code==='result_unknown');
 assert.equal((await readMatch({...mc,body:{practiceId}})).data.session.sessionState,'ready');
 sql.exec('DROP TRIGGER test_match_audit_fail');
 const running=await mData('match/change',ah,start);assert.equal(running.session.sessionState,'running');assert.equal(JSON.stringify(running.session.people),originalRoster);assert.equal(JSON.stringify(running.numberMap),originalNumbers);
 assert.equal((await lookupMatch({...mc,body:{practiceId,operationId:start.operationId}})).data.applied,true);
 const next={...start,operationId:'OP-SYN-MATCH-ADVANCE',expectedSessionVersion:2,action:'advance'};
 const advanced=(await updateMatch({...mc,body:next})).data;assert.equal(advanced.session.currentRound,2);
 const undo={...next,operationId:'OP-SYN-MATCH-UNDO01',action:'undo',expectedSessionVersion:3,targetOperationId:next.operationId};
 const undone=(await updateMatch({...mc,body:undo})).data;assert.equal(undone.session.currentRound,1);
 assert.equal((await readMatch({...bctx,body:{practiceId}})).data.session.appliedOperations,undefined);
 // Candidate public HTTP remains unavailable without its dedicated flag.
 const guestPost=(env,token,headers={})=>worker(new Request(origin+P+'match/guest',{method:'POST',headers:{'content-type':'application/json','x-zs-request':'1',origin,...headers},body:JSON.stringify({token})}),env,{clock:()=>now});
 assert.equal((await guestPost(me,'0'.repeat(64))).status,404);
 assert.equal((await worker(new Request(origin+'/d1-app/guest.html'),me,{clock:()=>now,legacyAssets:{'guest.html':'guest'}})).status,404);
 const ge={...me,APP_NATIVE_GUEST_ENABLED:'true'};
 assert.equal((await worker(new Request(origin+'/d1-app/guest.html'),ge,{clock:()=>now,legacyAssets:{'guest.html':'guest'}})).status,200);
 assert.equal((await guestPost(ge,'0'.repeat(64))).status,403);
 assert.equal((await guestPost(ge,'0'.repeat(64),{origin:'https://other.invalid'})).status,403);
 const guestOrigin='https://zenryoku-smash-app-native-business-stage.example.workers.dev';
 // Share issuance, public HTTP and deletion must observe the same clock.
 const gc={...mc,now};
 const guestCtx={...gc,origin:guestOrigin};
 const issue={practiceId,operationId:'OP-SYN-GUEST-ISSUE1'};
 const g1=(await issueMatchGuest({...guestCtx,body:issue})).data;
 const token1=new URL(g1.url).hash.slice(3);
 assert.match(token1,/^[a-f0-9]{64}$/);
 assert.equal((await issueMatchGuest({...guestCtx,body:issue})).data.url,g1.url);
 assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM guest_links WHERE practice_id=?").get(practiceId).n,1);
 const gv=(await readMatchGuest({...gc,body:{token:token1}})).data;
 assert.deepEqual(Object.keys(gv).sort(),['currentRound','expiresAt','practice','rounds','state']);
 assert.equal(gv.currentRound,1);
 const publicView=await guestPost(ge,token1);assert.equal(publicView.status,200);assert.deepEqual((await publicView.json()).data,gv);
 assert.match(publicView.headers.get('cache-control'),/no-store/);
 assert.ok(gv.rounds.length>0);
 assert.ok(!JSON.stringify(gv).includes('M-FIX-MATCH-'));assert.ok(!JSON.stringify(gv).includes('後から参加'));
 // Restore live fixture membership for the existing restore preimage gate, without modifying match history.
 await mData('participant/change',ah,{...changedParticipant,operationId:'OP-SYN-MATCH-ROSTER-EDIT2',expectedVersion:1,attending:true,memo:''});
 sql.prepare('DELETE FROM attendances WHERE practice_id=? AND participant_id=?').run(practiceId,'M-FIX-MATCH-LATE');
 await changeLedger({...rosterLedgerCtx,body:{operationId:'OP-SYN-MATCH-ROSTER-CONFIRM',action:'confirm',rowId,expectedVersion:rosterLedgerVersion()}});
 assert.ok(!JSON.stringify(sql.prepare("SELECT * FROM operation_audit WHERE operation_id=?").get(issue.operationId)).includes(token1));
 await assert.rejects(()=>readMatchGuest({...gc,now:new Date(g1.expiresAt),body:{token:token1}}),e=>e.code==='forbidden');
 await assert.rejects(()=>readMatchGuest({...gc,body:{token:'0'.repeat(64)}}),e=>e.code==='forbidden');
 const revoke={practiceId,operationId:'OP-SYN-GUEST-REVOKE'};
 await assert.rejects(()=>revokeMatchGuest({...bctx,body:revoke}),e=>e.code==='forbidden');
 assert.equal((await revokeMatchGuest({...gc,body:revoke})).data.revoked,1);
 assert.equal((await revokeMatchGuest({...gc,body:revoke})).data.revoked,1);
 await assert.rejects(()=>readMatchGuest({...gc,body:{token:token1}}),e=>e.code==='forbidden');
 const g2=(await issueMatchGuest({...guestCtx,body:{...issue,operationId:'OP-SYN-GUEST-ISSUE2'}})).data;
 const token2=new URL(g2.url).hash.slice(3);
 sql.exec("CREATE TRIGGER test_guest_audit_fail BEFORE INSERT ON operation_audit WHEN NEW.operation='match.share.issue' BEGIN SELECT RAISE(ABORT,'TEST'); END");
 await assert.rejects(()=>issueMatchGuest({...guestCtx,body:{...issue,operationId:'OP-SYN-GUEST-FAIL01'}}),e=>e.code==='result_unknown');
 assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM guest_links WHERE practice_id=?").get(practiceId).n,2);
 sql.exec('DROP TRIGGER test_guest_audit_fail');
 for(let i=0;i<8;i++)await issueMatchGuest({...guestCtx,body:{...issue,operationId:'OP-SYN-GUEST-LIMIT-'+i}});
 await assert.rejects(()=>issueMatchGuest({...guestCtx,body:{...issue,operationId:'OP-SYN-GUEST-LIMIT-OVER'}}),e=>e.code==='conflict');
 const del={operationId:'OP-SYN-MATCH-DELETE',practiceId,expectedSessionVersion:undone.session.sessionVersion,expectedSettingsVersion:undone.session.settingsVersion};
 const ledgerBefore=JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all());
 const deleted=await mData('match/delete',ah,del);assert.equal(deleted.session,null);
 await assert.rejects(()=>readMatchGuest({...gc,body:{token:token2}}),e=>e.code==='forbidden');
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM match_sessions').get().n,0);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM match_revision_chunks').get().n,0);
 assert.ok(sql.prepare('SELECT COUNT(*) AS n FROM match_delete_archive_chunks').get().n>0);
 assert.equal(JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all()),ledgerBefore);
 assert.equal((await lookupMatch({...mc,body:{practiceId,operationId:del.operationId}})).data.applied,true);
 // Admin read-only archive projection via the actual BFF, including SHA
 // and all historical revision/operation receipts, no guest tokens or names.
 const matchReview=await mData('match/archive-list',ah,{after:null});
 assert.equal(matchReview.readOnly,true);assert.equal(matchReview.records.length,1);
 assert.equal(matchReview.records[0].verified,true);assert.equal(matchReview.records[0].availability,'review_only');
 assert.equal(matchReview.records[0].sessionVersion,undone.session.sessionVersion);
 assert.equal(matchReview.records[0].revisionCount,4);assert.equal(matchReview.records[0].linkCount,10);
 assert.ok(!JSON.stringify(matchReview).includes('M-FIX-MATCH-'));assert.ok(!JSON.stringify(matchReview).includes(token2));
 assert.equal((await handle(req('match/archive-list','POST',jh,{after:null}),me,{clock:()=>now})).status,403);
 const originalChunk=sql.prepare('SELECT snapshot_chunk FROM match_delete_archive_chunks WHERE operation_id=? AND chunk_index=1').get(del.operationId).snapshot_chunk;
 sql.prepare("UPDATE match_delete_archive_chunks SET snapshot_chunk=snapshot_chunk||' ' WHERE operation_id=? AND chunk_index=1").run(del.operationId);
 assert.equal((await handle(req('match/archive-list','POST',ah,{after:null}),me,{clock:()=>now})).status,409);
 sql.prepare('UPDATE match_delete_archive_chunks SET snapshot_chunk=? WHERE operation_id=? AND chunk_index=1').run(originalChunk,del.operationId);
 assert.equal(JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all()),ledgerBefore);
 // Restore the exact archived history, with a NEW active version and no
 // old guest link reactivation. Audit failure must roll everything back.
 const restoreInput={practiceId,deleteOperationId:del.operationId};
 await mData('match/restore-preview',jh,restoreInput,403);
 const plan=await mData('match/restore-preview',ah,restoreInput);
 const restore={...restoreInput,operationId:'OP-SYN-MATCH-RESTORE',previewToken:plan.previewToken};
 await mData('match/restore',jh,restore,403);
 const oldArchive=JSON.stringify(sql.prepare('SELECT * FROM match_delete_archive_chunks ORDER BY operation_id,chunk_index').all()),oldLinks=JSON.stringify(sql.prepare('SELECT * FROM guest_links ORDER BY token_hash').all());
 sql.exec("CREATE TRIGGER test_restore_audit_fail BEFORE INSERT ON operation_audit WHEN NEW.operation_id='OP-SYN-MATCH-RESTORE' BEGIN SELECT RAISE(ABORT,'TEST'); END");
 await mData('match/restore',ah,restore,503);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM match_sessions').get().n,0);assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM match_revision_chunks').get().n,0);assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM match_operation_audit').get().n,0);
 sql.exec('DROP TRIGGER test_restore_audit_fail');
 const stale={...restore,previewToken:'a'.repeat(64)};await mData('match/restore',ah,stale,409);
 const personId='M-FIX-MATCH-0';
 sql.prepare("UPDATE attendances SET remark='変更' WHERE practice_id=? AND participant_id=?").run(practiceId,personId);
 await mData('match/restore',ah,restore,409);
 sql.prepare("UPDATE attendances SET remark='' WHERE practice_id=? AND participant_id=?").run(practiceId,personId);
 const restored=await mData('match/restore',ah,restore);assert.equal(restored.restored,true);
 assert.deepEqual(await mData('match/restore',ah,restore),restored);
 const revived=(await mData('match/get',ah,{practiceId})).session;
 assert.deepEqual(revived.rounds,undone.session.rounds);assert.deepEqual(revived.undoHistory,undone.session.undoHistory);assert.ok(revived.sessionVersion>undone.session.sessionVersion);assert.ok(revived.settingsVersion>undone.session.settingsVersion);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM match_operation_audit').get().n,5);
 assert.equal(JSON.stringify(sql.prepare('SELECT * FROM match_delete_archive_chunks ORDER BY operation_id,chunk_index').all()),oldArchive);
 assert.equal(JSON.stringify(sql.prepare('SELECT * FROM guest_links ORDER BY token_hash').all()),oldLinks);
 await assert.rejects(()=>readMatchGuest({...gc,body:{token:token2}}),e=>e.code==='forbidden');
 assert.equal(JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all()),ledgerBefore);
 assert.equal((await mData('match/operation',ah,{practiceId,operationId:restore.operationId})).applied,true);
 await mData('match/restore-preview',ah,restoreInput,409);
 const afterRestore=await mData('match/archive-list',ah,{after:null});assert.equal(afterRestore.records[0].availability,'active_match_exists');
 // A second deletion and recreation must never reuse a past generation.
 const secondDelete={...del,operationId:'OP-SYN-MATCH-DELETE2',expectedSessionVersion:revived.sessionVersion,expectedSettingsVersion:revived.settingsVersion};
 await mData('match/delete',ah,secondDelete);
 const reviewAgain=await mData('match/archive-list',ah,{after:null});
 assert.equal(reviewAgain.records.find(x=>x.deleteOperationId===del.operationId).availability,'superseded');
 await mData('match/restore-preview',ah,restoreInput,409);
 const secondPlan=await mData('match/restore-preview',ah,{practiceId,deleteOperationId:secondDelete.operationId});
 const secondRestore={practiceId,deleteOperationId:secondDelete.operationId,operationId:'OP-SYN-MATCH-RESTORE2',previewToken:secondPlan.previewToken};
 await mData('match/restore',ah,secondRestore);
 const restoredAgain=(await mData('match/get',ah,{practiceId})).session;
 assert.ok(restoredAgain.sessionVersion>revived.sessionVersion);assert.ok(restoredAgain.settingsVersion>revived.settingsVersion);
 assert.deepEqual(restoredAgain.rounds,revived.rounds);
 await mData('match/delete',ah,{...del,operationId:'OP-SYN-MATCH-DELETE3',expectedSessionVersion:restoredAgain.sessionVersion,expectedSettingsVersion:restoredAgain.settingsVersion});
 const newMatch=await mData('match/create',ah,{...create,operationId:'OP-SYN-MATCH-CREATE2'});
 assert.ok(newMatch.session.sessionVersion>restoredAgain.sessionVersion);
 assert.ok(newMatch.session.settingsVersion>restoredAgain.settingsVersion);
 await mData('match/change',ah,{...start,operationId:'OP-SYN-STALE-ACTION',expectedSessionVersion:revived.sessionVersion,expectedSettingsVersion:revived.settingsVersion},409);
 const {matchWitnessClauses,guestWitnessClauses}=require('../scripts/app-native-business-stage.cjs');assert.equal(sql.prepare('SELECT ('+matchWitnessClauses().join('+')+') AS n').get().n,0);
 assert.equal(sql.prepare('SELECT ('+guestWitnessClauses().join('+')+') AS n').get().n,0);
 // A later schedule deletion moves the guest token hash and receipt custody
 // into the original schedule archive, not a new storage path.
 sql.exec(fs.readFileSync(path.join(root,'d1-staging/app-native/schedule-delete-guards-candidate.sql'),'utf8'));
 const gp={...lAdd,practiceId:'PR-SYN-GUEST-DEL01',operationId:'OP-SYN-GUEST-ADD01',date:'2026-12-03'};
 await mData('schedule/add',ah,gp);
 await mData('schedule/confirm',ah,{practiceId:gp.practiceId,operationId:'OP-SYN-GUEST-CON01',expectedVersion:1});
 const gi={practiceId:gp.practiceId,operationId:'OP-SYN-GUEST-ARCH1'};
 const ga=(await issueMatchGuest({...guestCtx,body:gi})).data,gt=new URL(ga.url).hash.slice(3);
 assert.equal((await readMatchGuest({...gc,body:{token:gt}})).data.state,'not_created');
 const {previewAppNativeScheduleDelete,deleteAppNativeSchedule}=await import('../d1-staging/app-native/schedule-delete.mjs');
 const dbody={practiceId:gp.practiceId,expectedVersion:2};
 const gpreview=(await previewAppNativeScheduleDelete({...gc,body:dbody})).data;
 assert.equal(gpreview.counts['閲覧リンク'],1);
 await deleteAppNativeSchedule({...gc,body:{...dbody,operationId:'OP-SYN-GUEST-DEL01',previewToken:gpreview.previewToken}});
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM guest_links WHERE practice_id=?').get(gp.practiceId).n,0);
 await assert.rejects(()=>readMatchGuest({...gc,body:{token:gt}}),e=>e.code==='forbidden');
 assert.equal(sql.prepare('SELECT ('+guestWitnessClauses().join('+')+') AS n').get().n,0);
 // An audit without either live or archived custody must still block deployment.
 sql.exec('SAVEPOINT fake_guest_audit');
 sql.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) SELECT 'OP-SYN-GUEST-ORPHAN','match.share.issue',actor_member_id,timestamp_raw,target_id,json_set(result_json,'$.response.operationId','OP-SYN-GUEST-ORPHAN','$.response.tokenHash',?) FROM operation_audit WHERE operation_id=?").run('0'.repeat(64),gi.operationId);
 assert.ok(sql.prepare('SELECT ('+guestWitnessClauses().join('+')+') AS n').get().n>0);
 sql.exec('ROLLBACK TO fake_guest_audit; RELEASE fake_guest_audit');
 assert.equal(sql.prepare('SELECT ('+guestWitnessClauses().join('+')+') AS n').get().n,0);
 console.log('Guest issue -> native schedule archive/delete -> public refusal and bidirectional receipt witness PASS (SQLite only)');
 const archiveEnv={...ge,APP_NATIVE_SCHEDULE_DELETE_ENABLED:'true'};
 const archiveCall=(head,body,e=archiveEnv)=>handle(req('schedule/archive-list','POST',head,body),e,{clock:()=>now});
 const archiveBefore=JSON.stringify(sql.prepare('SELECT * FROM operation_audit ORDER BY operation_id').all());
 assert.equal((await archiveCall(ah,{before:null},ge)).status,404);
 assert.equal((await archiveCall(jh,{before:null})).status,403);
 assert.equal((await archiveCall(ah,{before:{at:'bad',operationId:'OP-SYN-GUEST-DEL01'}})).status,400);
 const review=await archiveCall(ah,{before:null});assert.equal(review.status,200);
 const ar=(await review.json()).data;
 assert.equal(ar.readOnly,true);assert.equal(ar.records.length,1);assert.equal(ar.records[0].verified,true);assert.equal(ar.records[0].date,gp.date);assert.equal(ar.records[0].counts['閲覧リンク'],1);
 assert.ok(!JSON.stringify(ar).includes(gt));assert.ok(!JSON.stringify(ar).includes(gi.operationId));
 assert.equal(JSON.stringify(sql.prepare('SELECT * FROM operation_audit ORDER BY operation_id').all()),archiveBefore);
 // Browser transport must retain the flag and issue the same-origin QR.
 const vmTransport=require('node:vm'),source=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-live-transport.js'),'utf8');
 const browser={},store=new Map(),http=[],browserOrigin='https://zenryoku-smash-app-native-business-stage.example.workers.dev';
 vmTransport.runInNewContext(source,{window:browser,location:new URL(browserOrigin+'/d1-app/liff/match.html'),URL,AbortSignal,localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},fetch:async(p,o)=>{http.push([p,o]);if(p.endsWith('auth/session'))return Response.json({ok:true,data:{authenticated:true,active:true,admin:false,role:'member',memberId:'M-TEST',csrfToken:'mock-csrf',participationAvailable:true,matchAvailable:true,guestShareAvailable:true}});if(p.endsWith('match/share'))return Response.json({ok:true,data:{practiceId,url:browserOrigin+'/d1-app/guest.html#t='+'a'.repeat(64),expiresAt:new Date(now.getTime()+3600000).toISOString()}});throw Error('unexpected path');}});
 assert.equal((await browser.SMD1Transport.call('/api/session')).guestShareAvailable,true);
 const qr=await browser.SMD1Transport.call('/api/match/share',{practiceId,operationId:'OP-SYN-BROWSER-QR1'});
 assert.ok(qr.url.includes('#t='));
 assert.equal(store.size,0);assert.equal(http.at(-1)[0],'/d1-app/v1/match/share');
 assert.equal(http.at(-1)[1].headers['x-csrf-token'],'mock-csrf');
 const viewBrowser={},viewRequests=[];
 vmTransport.runInNewContext(source,{window:viewBrowser,location:new URL(browserOrigin+'/d1-app/liff/match-view.html'),URL,AbortSignal,localStorage:{getItem:()=>{throw Error('read only must not touch mutation journal');}},fetch:async(p,o)=>{viewRequests.push(p);if(p.endsWith('auth/session'))return Response.json({ok:true,data:{authenticated:true,active:true,admin:true,role:'admin',memberId:'M-TEST',csrfToken:'mock-csrf',participationAvailable:true,matchAvailable:true,guestShareAvailable:true}});if(p.endsWith('match/get'))return Response.json({ok:true,data:{practiceId,visibleRounds:[]}});throw Error('unexpected path');}});
 for(const path of ['create','change','delete','restore','archive-list','operation'])await assert.rejects(()=>viewBrowser.SMD1Transport.call('/api/match/'+path,{}),/閲覧専用画面/);
 assert.equal(viewRequests.length,0);assert.equal((await viewBrowser.SMD1Transport.call('/api/match/get',{practiceId})).practiceId,practiceId);
 console.log('Native LINE read-only match entry: admin/member routing, mutation transport denied, read without pending mutation journal PASS');
 console.log('Admin read-only archive review and browser guest share transport PASS (SQLite + mocked browser)');


 console.log('Native match legacy engine, full-court progression, atomic revision/audit, undo and physical archive deletion PASS (SQLite only)');
 }
 // Additional independent synthetic date after existing regression counts.
 const undecidedPractice={...lAdd,practiceId:'PR-SYN-MAYBE-20270109',operationId:'OP-SYN-MAYBE-ADD1',date:'2027-01-09'};
 await mData('schedule/add',ah,undecidedPractice);
 await mData('schedule/confirm',ah,{practiceId:undecidedPractice.practiceId,operationId:'OP-SYN-MAYBE-CON1',expectedVersion:1});
 const undecidedFinance=JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all());
 const undecidedInput={...attempt,practiceId:undecidedPractice.practiceId,operationId:'OP-SYN-ATTEND-MAYBE1',attending:false,attendanceStatus:'undecided',category:'student',memo:'予定確認中'};
 await mData('attendance/submit',jh,{...undecidedInput,category:'visitor'},400);
 await mData('attendance/submit',jh,{...undecidedInput,category:'duty'},409);
 const u=await mData('attendance/submit',jh,undecidedInput);assert.equal(u.attendanceStatus,'undecided');assert.equal(u.category,'student');assert.equal(u.autoAbsentOn,undecidedPractice.date);
 assert.deepEqual(await mData('attendance/submit',jh,undecidedInput),u);
 const uMine=await mData('attendance/mine',jh,{});assert.equal(uMine.answers.find(a=>a.practiceId===undecidedPractice.practiceId).attendanceStatus,'undecided');assert.equal(uMine.answers.find(a=>a.practiceId===undecidedPractice.practiceId).category,'student');assert.equal(uMine.answers.find(a=>a.practiceId===undecidedPractice.practiceId).categoryLocked,false);
 const maybeList=await mData('participant/list',ah,{practiceId:undecidedPractice.practiceId});assert.equal(maybeList.participants.find(a=>a.participantId===rejoined.memberId).attendanceStatus,'undecided');assert.equal(maybeList.participants.find(a=>a.participantId===rejoined.memberId).number,undefined);
 // Compare the optimized history projection with the original per-row audit
 // definitions, including self-report timestamps and latest admin receipt.
 async function assertAuditReadParity(){
  const id=undecidedPractice.practiceId,personId=rejoined.memberId;
  const target=id+'|'+personId;
  const stamps=sql.prepare("SELECT MIN(timestamp_raw) AS first_report,MAX(timestamp_raw) AS last_report FROM operation_audit WHERE operation='attendance.submit' AND target_id=? AND actor_member_id=?").get(target,personId);
  const latest=sql.prepare("SELECT result_json FROM operation_audit WHERE operation IN ('attendance.submit','participant.change') AND target_id=? ORDER BY rowid DESC LIMIT 1").get(target);
  const saved=sql.prepare("SELECT attending,category,version FROM attendances WHERE practice_id=? AND participant_id=?").get(id,personId);
  const r=latest?JSON.parse(latest.result_json).response:null;
  const expected=saved.attending===1?'attend':saved.category!=='visitor'&&r?.attendanceStatus==='undecided'&&r.version===saved.version&&r.autoAbsentOn===undecidedPractice.date?'undecided':'absent';
  const mine=(await mData('attendance/mine',jh,{})).answers.find(a=>a.practiceId===id);
  const list=(await mData('participant/list',ah,{practiceId:id})).participants.find(a=>a.participantId===personId);
  assert.equal(mine.reportedAt,stamps.first_report);assert.equal(mine.lastReportedAt,stamps.last_report);
  assert.equal(list.registeredAt,stamps.first_report);assert.equal(list.lastReportedAt,stamps.last_report);
  assert.equal(mine.attendanceStatus,expected);assert.equal(list.attendanceStatus,expected);
 }
 await assertAuditReadParity();
 const {compareNativeRoster,numberNativeParticipants}=await import('../d1-staging/app-native/participation-ledger.mjs');
 const rosterRows=[['U','undecided','member','ア'],['D','absent','duty','ア'],['V','attend','visitor','ア'],['S','attend','student','ア'],['M2','attend','member','イ'],['M1','attend','member','ア'],['A','absent','member','イ'],['H','attend','shuttle','ア']].map(([participantId,attendanceStatus,category,nameKana])=>({participantId,attendanceStatus,category,nameKana,attending:attendanceStatus==='attend'}));
 assert.deepEqual(rosterRows.slice().sort(compareNativeRoster).map(x=>x.participantId),['M1','M2','S','V','H','A','D','U']);assert.deepEqual(numberNativeParticipants(rosterRows).map(x=>[x.participantId,x.number]),[['M1',1],['M2',2],['S',3],['V',4],['H',5]]);
 const {readParticipantView}=await import('../d1-staging/app-native/participation.mjs');const safeView=(await readParticipantView({...ctx,body:{practiceId:undecidedPractice.practiceId}})).data;assert.equal(safeView.readOnly,true);assert.equal(safeView.participants[0].attendanceStatus,'undecided');assert.deepEqual(Object.keys(safeView.participants[0]).sort(),['attendanceStatus','attending','category','memo','name','nameKana']);assert.equal(safeView.participants[0].nameKana,maybeList.participants.find(a=>a.participantId===rejoined.memberId).nameKana);
 assert.equal(sql.prepare('SELECT attending FROM attendances WHERE practice_id=? AND participant_id=?').get(undecidedPractice.practiceId,rejoined.memberId).attending,0);
 const beforeMidnight=new Date(undecidedPractice.date+'T00:00:00+09:00');const midnightCtx={...ctx,now:beforeMidnight};
 const atMidnight=(await readAttendanceMine({...midnightCtx,body:{}})).data.answers.find(a=>a.practiceId===undecidedPractice.practiceId);assert.equal(atMidnight.attendanceStatus,'absent');assert.equal(atMidnight.canChooseUndecided,false);assert.equal(atMidnight.memo,'予定確認中');
 const atList=(await readParticipantList({...adminCtx,now:beforeMidnight,body:{practiceId:undecidedPractice.practiceId}})).data;assert.equal(atList.participants.find(a=>a.participantId===rejoined.memberId).attending,false);
 await assert.rejects(()=>submitAttendance({...midnightCtx,body:{...undecidedInput,operationId:'OP-SYN-ATTEND-MAYBE2',expectedVersion:0}}),e=>e.code==='invalid_input');
 const subjectRow=maybeList.participants.find(a=>a.participantId===rejoined.memberId);
 const editMaybe={operationId:'OP-SYN-ADMIN-MAYBE-EDIT',practiceId:undecidedPractice.practiceId,participantId:subjectRow.participantId,action:'edit',expectedVersion:0,name:subjectRow.name,nameKana:subjectRow.nameKana,category:subjectRow.category,attending:false,attendanceStatus:'undecided',memo:'管理者修正'};
 const adminEditMaybe=await mData('participant/change',ah,editMaybe);assert.equal(adminEditMaybe.attendanceStatus,'undecided');assert.equal(adminEditMaybe.version,1);assert.equal((await mData('attendance/mine',jh,{})).answers.find(a=>a.practiceId===undecidedPractice.practiceId).memo,'管理者修正');
 await assertAuditReadParity();
 await assert.rejects(()=>changeParticipant({...adminCtx,now:beforeMidnight,body:{...editMaybe,expectedVersion:1,operationId:'OP-SYN-MAYBE-DAY'}}),e=>e.code==='invalid_input');
 const u2=await mData('attendance/submit',jh,{...attempt,practiceId:undecidedPractice.practiceId,operationId:'OP-SYN-ATTEND-MAYBE3',attendanceStatus:'attend',expectedVersion:1});assert.equal(u2.attendanceStatus,'attend');
 await assertAuditReadParity();
 assert.equal((await mData('attendance/mine',jh,{})).answers.find(a=>a.practiceId===undecidedPractice.practiceId).attendanceStatus,'attend');
 assert.equal(JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all()),undecidedFinance);
 const {runAttendanceAutoAbsent}=await import('../d1-staging/app-native/attendance-auto-absent.mjs');
 // One pre-midnight cancellation above; the admin's separate undecided
 // decision is effective at midnight even if the admin re-answers before
 // the delayed Cron. Neither row nor ledger is changed by the audit.
 const adminMaybe={...undecidedInput,operationId:'OP-SYN-ADMIN-MAYBE1'};
 const secondManaged=await mData('participant/change',ah,{...editMaybe,operationId:'OP-SYN-MAYBE-MANAGED2',expectedVersion:2});assert.equal(secondManaged.attendanceStatus,'undecided');
 await submitAttendance({...adminCtx,body:adminMaybe});
 const autoArgs={db,auditHmacKey:ctx.auditHmacKey};
 assert.equal((await runAttendanceAutoAbsent({...autoArgs,now:new Date(beforeMidnight.getTime()-1)})).checked,0);
 const adminLate={...adminMaybe,operationId:'OP-SYN-ADMIN-MAYBE2',attendanceStatus:'attend',attending:true,expectedVersion:0};
 await submitAttendance({...adminCtx,now:new Date(beforeMidnight.getTime()+1000),body:adminLate});
 const beforeAuto=JSON.stringify(sql.prepare('SELECT * FROM attendances ORDER BY practice_id,participant_id').all());
 const auto=await runAttendanceAutoAbsent({...autoArgs,now:new Date(beforeMidnight.getTime()+2000)});assert.deepEqual(auto,{checked:2,committed:2,unknown:0});
 const arAuto=sql.prepare("SELECT * FROM operation_audit WHERE operation='attendance.auto_absent'").all();assert.equal(arAuto.length,2);assert.ok(arAuto.every(x=>x.actor_member_id===null&&JSON.parse(x.result_json).response.effectiveAt===beforeMidnight.toISOString()));assert.ok(arAuto.some(x=>JSON.parse(x.result_json).sourceOperationId===adminMaybe.operationId));assert.ok(arAuto.some(x=>JSON.parse(x.result_json).sourceOperationId==='OP-SYN-MAYBE-MANAGED2'&&JSON.parse(x.result_json).response.participantId===rejoined.memberId));
 const {attendanceAutoWitnessSql}=require('../scripts/app-native-business-stage.cjs');assert.equal(sql.prepare(attendanceAutoWitnessSql()).get().n,0);
 sql.exec('SAVEPOINT fake_absence');sql.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'attendance.auto_absent',NULL,?,?,?)").run('ABS-'+'f'.repeat(64),arAuto[0].timestamp_raw,arAuto[0].target_id,arAuto[0].result_json);assert.ok(sql.prepare(attendanceAutoWitnessSql()).get().n>0);sql.exec('ROLLBACK TO fake_absence; RELEASE fake_absence');
 assert.deepEqual(await runAttendanceAutoAbsent({...autoArgs,now:new Date(beforeMidnight.getTime()+3000)}),{checked:0,committed:0,unknown:0});
 assert.equal(JSON.stringify(sql.prepare('SELECT * FROM attendances ORDER BY practice_id,participant_id').all()),beforeAuto);
 assert.equal(JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all()),undecidedFinance);
 // Role-specific self-category changes, using an already isolated synthetic date.
 const rolePractice=undecidedPractice.practiceId;
 const memberCurrent=(await readAttendanceMine({...ctx,body:{}})).data.answers.find(a=>a.practiceId===rolePractice);
 const categoryReq={...attempt,practiceId:rolePractice,attending:true,attendanceStatus:'attend',expectedVersion:memberCurrent.version,operationId:'OP-SYN-CATEGORY-MEMBER',category:'shuttle'};
 const financialBefore=JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all());
 await mData('attendance/submit',jh,{...categoryReq,category:'duty'},409);
 const sh=await mData('attendance/submit',jh,categoryReq);assert.equal(sh.category,'shuttle');assert.equal((await readAttendanceMine({...ctx,body:{}})).data.answers.find(a=>a.practiceId===rolePractice).categoryLocked,false);
 const back=await mData('attendance/submit',jh,{...categoryReq,category:'student',expectedVersion:sh.version,operationId:'OP-SYN-CATEGORY-STUDENT'});assert.equal(back.category,'student');
 // Actual non-admin duty privilege and subsequent demotion: retain old duty
 // without allowing a former duty member to assign/change it.
 sql.prepare("INSERT INTO duty_teams(team_id,team_name,active) VALUES('T-ATTEND-ROLE-TEST','架空当番',1)").run();
 sql.prepare("INSERT INTO team_memberships(team_id,member_id,active) VALUES('T-ATTEND-ROLE-TEST',?,1)").run(rejoined.memberId);
 const assigned=(await submitAttendance({...ctx,body:{...categoryReq,category:'duty',expectedVersion:back.version,operationId:'OP-SYN-CATEGORY-DUTY'}})).data;assert.equal(assigned.category,'duty');
 assert.equal((await readAttendanceMine({...ctx,body:{}})).data.answers.find(a=>a.practiceId===rolePractice).categoryLocked,false);
 sql.prepare("UPDATE team_memberships SET active=0 WHERE team_id='T-ATTEND-ROLE-TEST'").run();
 assert.equal((await readAttendanceMine({...ctx,body:{}})).data.answers.find(a=>a.practiceId===rolePractice).categoryLocked,true);
 await assert.rejects(()=>submitAttendance({...ctx,body:{...categoryReq,category:'student',expectedVersion:assigned.version,operationId:'OP-SYN-CATEGORY-DEMOTED'}}),e=>e.code==='conflict');
 const retained=(await submitAttendance({...ctx,body:{...categoryReq,category:'duty',expectedVersion:assigned.version,operationId:'OP-SYN-CATEGORY-RETAIN'}})).data;assert.equal(retained.category,'duty');
 sql.prepare("UPDATE team_memberships SET active=1 WHERE team_id='T-ATTEND-ROLE-TEST'").run();
 await submitAttendance({...ctx,body:{...categoryReq,category:'student',expectedVersion:retained.version,operationId:'OP-SYN-CATEGORY-DUTY-BACK'}});
 sql.prepare("DELETE FROM team_memberships WHERE team_id='T-ATTEND-ROLE-TEST'").run();sql.prepare("DELETE FROM duty_teams WHERE team_id='T-ATTEND-ROLE-TEST'").run();
 const adminCurrent=(await readAttendanceMine({...adminCtx,body:{}})).data.answers.find(a=>a.practiceId===rolePractice);
 const adminDuty=(await submitAttendance({...adminCtx,body:{...categoryReq,expectedVersion:adminCurrent.version,category:'duty',operationId:'OP-SYN-CATEGORY-ADMIN'}})).data;assert.equal(adminDuty.category,'duty');
 assert.equal((await readAttendanceMine({...adminCtx,body:{}})).data.answers.find(a=>a.practiceId===rolePractice).categoryLocked,false);
 const adminShuttle=(await submitAttendance({...adminCtx,body:{...categoryReq,expectedVersion:adminDuty.version,category:'shuttle',operationId:'OP-SYN-CATEGORY-ADMIN-SH'}})).data;assert.equal(adminShuttle.category,'shuttle');
 assert.equal(JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all()),financialBefore);
 console.log('Native self attendance: member/shuttle/student, duty authorization, admin duty/shuttle, paid protection, no finance delta PASS');
 // Manual add/edit never publish, even on day 25 or with the retired flag.
 now=new Date('2026-12-25T00:00:00Z');subject=sub;
 const dailyEnv={...me,APP_NATIVE_AUTO_PUBLISH_ON_WRITE:'true'};
 const dailyLogin=await login(dailyEnv),dailySession=await session(dailyLogin,dailyEnv),dailyHead=headers(dailyLogin,dailySession.csrfToken);
 const autoAdd={...lAdd,practiceId:'PR-SYN-DAILY-20270110',operationId:'OP-SYN-DAILY-ADD1',date:'2027-01-10'};
 const autoCall=async b=>handle(req('schedule/add','POST',dailyHead,b),dailyEnv,{clock:()=>now});
 const pendingPracticeState=()=>sql.prepare('SELECT enabled,version FROM practices WHERE practice_id=?').get(autoAdd.practiceId);
 const ledgerCount=()=>sql.prepare('SELECT COUNT(*) n FROM ledger_rows WHERE practice_id=?').get(autoAdd.practiceId).n;
 const added=await autoCall(autoAdd);assert.equal(added.status,200);assert.equal((await added.json()).data.autoPublication,undefined);
 assert.equal(pendingPracticeState().enabled,0);assert.equal(pendingPracticeState().version,1);assert.equal(ledgerCount(),0);
 assert.equal((await autoCall(autoAdd)).status,200);assert.equal(pendingPracticeState().enabled,0);
 const editPending={...autoAdd,operationId:'OP-SYN-DAILY-EDIT1',expectedVersion:1,remark:'月次後の修正'};
 const pendingEditResponse=await handle(req('schedule/edit','POST',dailyHead,editPending),dailyEnv,{clock:()=>now});assert.equal(pendingEditResponse.status,200);assert.equal((await pendingEditResponse.json()).data.autoPublication,undefined);assert.equal(pendingPracticeState().enabled,0);assert.equal(pendingPracticeState().version,2);assert.equal(ledgerCount(),0);
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM operation_audit WHERE operation='schedule.auto' AND target_id=?").get(autoAdd.practiceId).n,0);
 const later={...autoAdd,practiceId:'PR-SYN-DAILY-20270201',operationId:'OP-SYN-DAILY-ADD2',date:'2027-02-01'};
 const deferred=await autoCall(later);assert.equal(deferred.status,200);assert.equal((await deferred.json()).data.autoPublication,undefined);assert.equal(sql.prepare('SELECT enabled FROM practices WHERE practice_id=?').get(later.practiceId).enabled,0);
 // Explicit manual confirmation still creates exactly one ledger row.
 const confirmedPending=await handle(req('schedule/confirm','POST',dailyHead,{practiceId:autoAdd.practiceId,expectedVersion:2,operationId:'OP-SYN-DAILY-CFM1'}),dailyEnv,{clock:()=>now});assert.equal(confirmedPending.status,200);assert.equal(pendingPracticeState().enabled,1);assert.equal(ledgerCount(),1);
 // Isolated four-person practice: use the explicitly published synthetic date.
 const groupPractice=autoAdd.practiceId;
 for(let i=1;i<=4;i++)sql.prepare("INSERT INTO attendances(practice_id,participant_id,display_name,name_kana,category,attending,remark,version,registered_by_member_id) VALUES(?,?,?,?,'member',1,'',0,?)").run(groupPractice,'M-GROUP-TEST-'+i,'架空組'+i,'カクウ',adminCtx.verifiedLineSubject);
 const matchPost=async(path,body)=>handle(req(path,'POST',dailyHead,body),dailyEnv,{clock:()=>now});
 const groupCreate={practiceId:groupPractice,operationId:'OP-SYN-GROUP-CREATE',enabledCourts:[1],lookaheadCount:5,excludedIds:[],fixedGroups:[]};
 const groupRes=await matchPost('match/create',groupCreate);assert.equal(groupRes.status,200);const groupView=(await groupRes.json()).data;
 const groupSnapshot=()=>JSON.stringify(['match_sessions','match_revision_chunks','match_operation_audit','operation_audit'].map(t=>sql.prepare('SELECT * FROM '+t+' ORDER BY rowid').all()));
 const baseGroup={practiceId:groupPractice,expectedSessionVersion:groupView.session.sessionVersion,expectedSettingsVersion:groupView.session.settingsVersion,action:'groups'};
 const beforeGroup=groupSnapshot();
 const badGroup=await matchPost('match/change',{...baseGroup,operationId:'OP-SYN-GROUP-TRIO1',fixedGroups:[{groupId:'G-TEST-TRIO',participationIds:['M-GROUP-TEST-1','M-GROUP-TEST-2','M-GROUP-TEST-3']}]});
 assert.equal(badGroup.status,400);assert.deepEqual(await badGroup.json(),{ok:false,error:'invalid_input',detail:'MATCH_GROUP_INFEASIBLE'});assert.equal(groupSnapshot(),beforeGroup);
 const duplicate=await matchPost('match/change',{...baseGroup,operationId:'OP-SYN-GROUP-DUP1',fixedGroups:[{groupId:'G-TEST-DUP',participationIds:['M-GROUP-TEST-1','M-GROUP-TEST-1']}]});
 assert.equal(duplicate.status,400);assert.equal((await duplicate.json()).detail,'MATCH_INVALID_GROUP');assert.equal(groupSnapshot(),beforeGroup);
 const court=groupView.session.rounds[0].courts[0],pair=[court.teamA[0],court.teamB[0]];
 const goodGroup=await matchPost('match/change',{...baseGroup,operationId:'OP-SYN-GROUP-PAIR1',fixedGroups:[{groupId:'G-TEST-PAIR',participationIds:pair}]});
 assert.equal(goodGroup.status,200);const paired=(await goodGroup.json()).data;assert.equal(paired.session.settings.fixedGroups.length,1);
 const changeGroupState=async(v,action,op,payload={})=>matchPost('match/change',{practiceId:groupPractice,expectedSessionVersion:v.session.sessionVersion,expectedSettingsVersion:v.session.settingsVersion,operationId:op,action,...payload});
 const lineup=v=>JSON.stringify(v.session.rounds.map(r=>[r.roundNumber,r.courts]));
 assert.equal(lineup(paired),lineup(groupView));
 const excludedRes=await changeGroupState(paired,'status','OP-SYN-GROUP-EXCLUDE1',{participationId:pair[0],status:'exclude'});assert.equal(excludedRes.status,200);const excluded=(await excludedRes.json()).data;
 const excludedSnap=groupSnapshot();const blocked=await changeGroupState(excluded,'start','OP-SYN-GROUP-BLOCK1');assert.equal(blocked.status,409);assert.equal((await blocked.json()).detail,'MATCH_LINEUP_PARTICIPANT');assert.equal(groupSnapshot(),excludedSnap);
 const includeRes=await changeGroupState(excluded,'status','OP-SYN-GROUP-INCLUDE1',{participationId:pair[0],status:'include'});assert.equal(includeRes.status,200);const included=(await includeRes.json()).data;
 const closedRes=await changeGroupState(included,'courts','OP-SYN-GROUP-COURT2',{enabledCourts:[2]});assert.equal(closedRes.status,200);const closed=(await closedRes.json()).data;
 const closedSnap=groupSnapshot();const blockedCourt=await changeGroupState(closed,'start','OP-SYN-GROUP-BLOCK2');assert.equal(blockedCourt.status,409);assert.equal((await blockedCourt.json()).detail,'MATCH_LINEUP_COURT');assert.equal(groupSnapshot(),closedSnap);
 const reopenedRes=await changeGroupState(closed,'courts','OP-SYN-GROUP-COURT1',{enabledCourts:[1]});assert.equal(reopenedRes.status,200);const reopened=(await reopenedRes.json()).data;
 assert.equal(lineup(reopened),lineup(groupView));
 const groupStarted=await changeGroupState(reopened,'start','OP-SYN-GROUP-START2');assert.equal(groupStarted.status,200);const started=(await groupStarted.json()).data;assert.equal(lineup(started),lineup(groupView));assert.equal(started.session.currentRound,1);
 const advancedRes=await changeGroupState(started,'advance','OP-SYN-GROUP-ADVANCE1');assert.equal(advancedRes.status,200);const advancedGroup=(await advancedRes.json()).data;assert.equal(advancedGroup.session.currentRound,2);
 assert.deepEqual(advancedGroup.session.rounds.slice(0,5).map(r=>r.courts),groupView.session.rounds.map(r=>r.courts));
 const containsPair=r=>r.courts.some(c=>[c.teamA,c.teamB].some(t=>pair.every(id=>t.includes(id))));
 assert.ok(containsPair(advancedGroup.session.rounds.at(-1)));
 const regenRes=await changeGroupState(advancedGroup,'regenerate','OP-SYN-GROUP-REGEN1');assert.equal(regenRes.status,200);const regenView=(await regenRes.json()).data;
 assert.deepEqual(regenView.session.rounds.slice(0,2),advancedGroup.session.rounds.slice(0,2));assert.ok(regenView.session.rounds.filter(r=>r.state==='planned').every(containsPair));
 console.log('Native match saved-round policy: infeasible trio rejected, actual exclusion/stopped court blocked atomically, fixed-group-only change advances unchanged rounds, new rounds and explicit regeneration use latest groups PASS (SQLite only)');
 // #1078: exercise real HTTP/BFF/SQLite settings, not just the pure engine.
 const beforeSingles=groupSnapshot();
 const conflictSingles=await changeGroupState(regenView,'singles','OP-SYN-SINGLES-CONFLICT',{singlesIds:pair});assert.equal(conflictSingles.status,400);assert.equal(groupSnapshot(),beforeSingles);
 const singlesRes=await changeGroupState(regenView,'singles','OP-SYN-SINGLES-CONFIRM',{singlesIds:pair,removeConflictingGroups:true});
 assert.equal(singlesRes.status,200);const singlesView=(await singlesRes.json()).data;assert.deepEqual(singlesView.session.settings.singlesIds,pair);assert.equal(singlesView.session.settings.fixedGroups.length,0);assert.equal(lineup(singlesView),lineup(regenView));
 const singlesSnap=groupSnapshot();const singlesReplay=await changeGroupState(regenView,'singles','OP-SYN-SINGLES-CONFIRM',{singlesIds:pair,removeConflictingGroups:true});assert.equal(singlesReplay.status,200);assert.equal(groupSnapshot(),singlesSnap);
 const staleSingles=await changeGroupState(regenView,'singles','OP-SYN-SINGLES-STALE',{singlesIds:[]});assert.equal(staleSingles.status,409);assert.equal(groupSnapshot(),singlesSnap);
 const mixedRes=await changeGroupState(singlesView,'regenerate','OP-SYN-SINGLES-REGEN');assert.equal(mixedRes.status,200);const mixedView=(await mixedRes.json()).data;assert.deepEqual(mixedView.session.rounds.slice(0,2),singlesView.session.rounds.slice(0,2));
 assert.ok(mixedView.session.rounds.filter(r=>r.state==='planned').every(r=>r.courts.every(c=>c.teamA.length===1&&c.teamB.length===1&&pair.includes(c.teamA[0])&&pair.includes(c.teamB[0]))));
 const undoMixedRes=await changeGroupState(mixedView,'undo','OP-SYN-SINGLES-UNDO1',{targetOperationId:'OP-SYN-SINGLES-REGEN'});assert.equal(undoMixedRes.status,200);const undoMixed=(await undoMixedRes.json()).data;assert.equal(lineup(undoMixed),lineup(singlesView));
 const undoConfigRes=await changeGroupState(undoMixed,'undo','OP-SYN-SINGLES-UNDO2',{targetOperationId:'OP-SYN-SINGLES-CONFIRM'});assert.equal(undoConfigRes.status,200);const undoConfig=(await undoConfigRes.json()).data;assert.equal(undoConfig.session.settings.fixedGroups.length,1);assert.deepEqual(undoConfig.session.settings.singlesIds,[]);
 console.log('Native mixed match: conflict, atomic setting, idempotency, stale version, preserved rounds, explicit regeneration and undo PASS (SQLite only)');
 console.log('Native daily attendance auto-absence audit, delayed re-answer, idempotency and manual pending add/edit and explicit confirmation PASS (SQLite only)');
 console.log('Native undecided attendance: atomic receipt/replay, managed and readonly roster, JST midnight, memo and explicit re-answer PASS (SQLite only)');
 console.log('Native collection, payment CAS/rollback, adjustment, expense, cash snapshot and category PASS (SQLite only)');
 console.log('Native visitor lifecycle, owner/admin separation, paid absence and terminal rejection PASS (SQLite only)');
 console.log('Native participant paid category delta, paid-to-absent, deletion, audit rollback and confirmed balance guard PASS (SQLite only)');
 console.log('Native participation candidate: published-only, owner identity, role reads, atomic attendance audit and replay PASS (SQLite only)');
 console.log('Native membership HTTP lifecycle, both session bindings, applicant status, atomic rollback, role, withdrawal, rejoin and historical preservation PASS (SQLite only)');
 // Candidate feature is deliberately off in real deployments. Exercise both
 // actual issuance paths, the existing provider proof and HTTP/SQLite boundary.
 {
 const originalNow=now,originalSubject=subject,originalLiffSubject=liffSubject,originalAccess=accessToken;
 const longEnv={...me,APP_NATIVE_LONG_SESSION_ENABLED:'true'},day=86400000;
 sql.exec(fs.readFileSync(path.join(root,'d1-staging/app-native/long-session-candidate.sql'),'utf8'));
 now=new Date('2026-11-26T00:00:00Z');const base=now.getTime();subject=sub;liffSubject=sub;
 const loginLong=await login(longEnv),start=await session(loginLong,longEnv);
 assert.equal(start.expiresAt,base/1000+7*86400);
 now=new Date(base+6*day);assert.equal((await session(loginLong,longEnv)).expiresAt,base/1000+13*86400);
 assert.equal((await call(req('auth/session','GET',headers(loginLong)),me)).status,401,'short-policy rollback must not accept a long cookie');
 now=new Date(base+13*day);assert.equal((await call(req('auth/session','GET',headers(loginLong)),longEnv)).status,401);
 // LIFF re-exchange preserves first login, even with new provider tokens.
 now=new Date(base);accessToken='fictional-long-liff-access-001';
 const newLong=async(browser)=>{const ch=await newChallenge(browser,longEnv),res=await exchange(ch,{},longEnv);assert.equal(res.status,200);return {browser:cookie(res,'__Host-zs_app_browser'),session:cookie(res,'__Host-zs_app_session')};};
 let lx=await newLong();assert.equal((await session(lx,longEnv)).expiresAt,base/1000+7*86400);
 const tallEnv={...longEnv,APP_NATIVE_PARTICIPANT_TALL_LIFF_ID:longEnv.LINE_LOGIN_CHANNEL_ID+'-TallTest123'};
 const fastBody={practiceId:'',accessToken},fastHead=headers(lx);
 const fast=(body=fastBody,h=fastHead,e=tallEnv)=>lc('participant/view-fast',h,body,e);
 const challengeBefore=sql.prepare('SELECT COUNT(*) AS n FROM app_liff_challenges').get().n,providerBefore=providerCalls;
 const roster=await fast();assert.equal(roster.status,200);assert.equal((await roster.json()).data.readOnly,true);assert.equal(providerCalls,providerBefore+1);assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM app_liff_challenges').get().n,challengeBefore);
 assert.equal((await fast({...fastBody,accessToken:'fictional-other-access-token-123'})).status,401);assert.equal(providerCalls,providerBefore+1);
 assert.equal((await fast(fastBody,lh)).status,401);assert.equal((await fast(fastBody,{...fastHead,origin:'https://foreign.invalid'})).status,403);
 assert.equal((await fast(fastBody,fastHead,longEnv)).status,404);
 wrongChannel=true;assert.equal((await fast()).status,401);wrongChannel=false;
 const unavailable=await handle(req('participant/view-fast','POST',fastHead,fastBody),tallEnv,{fetchImpl:async()=>{throw Error('provider unavailable');},clock:()=>now});assert.equal(unavailable.status,503);
 const withoutMember=await handle(req('participant/view-fast','POST',fastHead,fastBody),{...tallEnv,APP_NATIVE_MEMBER_ENABLED:'false',APP_NATIVE_LONG_SESSION_ENABLED:'false'},{fetchImpl:liffFetch,clock:()=>now});assert.equal(withoutMember.status,404);
 now=new Date(base+501000);assert.equal((await fast()).status,401);now=new Date(base);
 const shell=await worker(new Request(origin+'/d1-app/liff/participants-tall.html?liff.state=%2F'),tallEnv,{clock:()=>now,legacyAssets:{'participants-tall.html':'<body data-liff-id="">empty roster shell</body>'}});
 assert.equal(shell.status,200);assert.equal(shell.headers.get('cache-control'),'no-store');assert.match(await shell.text(),/TallTest123/);
 console.log('Tall roster: current bound LINE token plus live provider verification, current session and active-member fence, one warm request, stale/mismatched/anonymous refused PASS');
 now=new Date(base+6*day);assert.equal((await session(lx,longEnv)).expiresAt,base/1000+13*86400);
 assert.equal((await call(req('auth/session','GET',headers(lx)),me)).status,401,'old LIFF policy must not accept a long cookie');
 now=new Date(base+12*day);const oldLx=lx;accessToken='fictional-long-liff-access-002';lx=await newLong(lx.browser);
 assert.equal((await call(req('auth/session','GET',headers(oldLx)),longEnv)).status,401);
 assert.equal((await session(lx,longEnv)).expiresAt,base/1000+19*86400);
 for(const n of [18,24,29]){now=new Date(base+n*day);assert.equal((await session(lx,longEnv)).expiresAt,Math.min(base/1000+(n+7)*86400,base/1000+30*86400));}
 now=new Date(base+30*day);assert.equal((await call(req('auth/session','GET',headers(lx)),longEnv)).status,401);
 // The browser binding grace permits a new verified epoch, never a stale
 // session. A different LINE account rotates the active session immediately.
 const expired=lx;lx=await newLong(lx.browser);assert.equal((await session(lx,longEnv)).expiresAt,base/1000+37*86400);
 assert.equal((await call(req('auth/session','GET',headers(expired)),longEnv)).status,401);
 const prior=lx;liffSubject='U'+'9'.repeat(32);accessToken='fictional-long-other-account';lx=await newLong(lx.browser);
 assert.equal((await session(lx,longEnv)).active,false);
 assert.equal((await fast({practiceId:'',accessToken},headers(lx))).status,403);assert.equal((await fast(fastBody,headers(prior))).status,401);
 assert.equal((await call(req('auth/session','GET',headers(prior)),longEnv)).status,401);
 liffSubject=sub;accessToken='fictional-long-liff-access-002';
 assert.equal((await exchange(await newChallenge(lx.browser,longEnv),{},longEnv)).status,401);
 // New proof after the switch may authenticate admin, but changing the
 // window after HTTP authentication must abort the actual business batch.
 accessToken='fictional-long-liff-access-003';lx=await newLong(lx.browser);
 const li=await session(lx,longEnv);assert.equal(li.admin,true);
 const nBefore=sql.prepare('SELECT COUNT(*) AS n FROM practices').get().n;
 rotateLongWindowBeforeBatch=true;
 const addLong={operationId:'OP-LONG-WINDOW-RACE1',practiceId:'PR-LONG-WINDOW-RACE1',date:'2027-01-31',place:'架空会場',startTime:'09:00',endTime:'13:00',hours:4,remark:''};
 assert.equal((await lc('schedule/add',headers(lx,li.csrfToken),addLong,longEnv)).status,503);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM practices').get().n,nBefore);
 assert.equal((await call(req('auth/session','GET',headers(lx)),longEnv)).status,401);
 // Candidate developer authority on the same HTTP/SQLite and signed webhook boundary.
 const {developerPhraseHash}=await import('../d1-staging/app-native/developer-authority.mjs');
 const {handleLineWebhook,LINE_WEBHOOK_PATH}=await import('../d1-staging/app-native/line-messaging.mjs');
 const {createHmac}=require('node:crypto');
 sql.exec(fs.readFileSync(path.join(root,'d1-staging/app-native/developer-candidate.sql'),'utf8'));
 const dev=sql.prepare('SELECT member_id FROM members WHERE line_user_id=? AND active=1 AND is_admin=1').get(sub).member_id;
 const phrase='0123456789abcdef0123456789abcdef',devEnv={...longEnv,APP_NATIVE_DEVELOPER_ENABLED:'true',APP_NATIVE_SCHEDULE_DELETE_ENABLED:'true',ZS_APP_STAGE_MESSAGING_ENABLED:'true',APP_NATIVE_MESSAGING_BOT_ID:'U'+'7'.repeat(32),APP_NATIVE_MESSAGING_SECRET:'8'.repeat(32),APP_NATIVE_MESSAGING_CHANNEL_ID:'9999999999'};
 sql.prepare('INSERT INTO app_developer_accounts(member_id,phrase_hash,elevated) VALUES(?,NULL,0)').run(dev);
 now=new Date(base+30*day);subject=sub;
 const oidcDev=await login(devEnv),oidcInfo=await session(oidcDev,devEnv);assert.equal(oidcInfo.developerAvailable,false);assert.equal(oidcInfo.developerEnrollmentAvailable,false);
 assert.equal((await lc('developer/enroll',headers(oidcDev,oidcInfo.csrfToken),{phrase:'1'.repeat(32)},devEnv)).status,403);
 liffSubject=sub;accessToken='fictional-developer-enrollment-access';const devLogin=await newLong();const pendingDev=await session(devLogin,devEnv);assert.equal(pendingDev.developerEnrollmentAvailable,true);assert.equal(pendingDev.developerAvailable,false);
 const en=await lc('developer/enroll',headers(devLogin,pendingDev.csrfToken),{phrase},devEnv);assert.equal(en.status,200);assert.equal((await en.json()).data.enrolled,true);
 const devInfo=await session(devLogin,devEnv);assert.equal(devInfo.developerAvailable,true);assert.equal(devInfo.developerEnrollmentAvailable,false);assert.equal(devInfo.role,'admin');
 assert.equal((await lc('developer/enroll',headers(devLogin,devInfo.csrfToken),{phrase:'2'.repeat(32)},devEnv)).status,403);
 // Retired calendar probe is not a live route, even for a stage LIFF developer.
 {
  const probeOrigin='https://zenryoku-smash-app-native-business-stage.fictional.workers.dev';
  const probeEnv={...devEnv,APP_NATIVE_BFF_ORIGIN:probeOrigin,LINE_LOGIN_CHANNEL_ID:'2012771887',APP_NATIVE_LIFF_ID:'2012771887-TestApp123',ZS_APP_STAGE_AUTOMATED_PROVISION:'true',ZS_APP_STAGE_SETUP_ONLY:'true'};
  const head=headers(devLogin,devInfo.csrfToken);
  for(const headers of [{},head])assert.equal((await worker(new Request(probeOrigin+'/d1-app/liff/calendar-probe.html',{headers}),probeEnv,{clock:()=>now})).status,404);
  const menu=await worker(new Request(probeOrigin+'/d1-app/liff/live.html',{headers:head}),probeEnv,{clock:()=>now,legacyAssets:{'live.html':'<body><button id="d1PerfOpen">通信時間</button></body>'}});
  assert.equal(menu.status,200);assert.doesNotMatch(await menu.text(),/calendarProbeOpen|カレンダー直接起動テスト/);
 }
 // Receipt management stays closed until separately enabled, with real HTTP/session/CSRF fencing.
 {const receiptEnv={...devEnv,APP_NATIVE_RECEIPT_ENABLED:'true',APP_NATIVE_RECEIPT_GAS_URL:'https://script.google.com/macros/s/'+'a'.repeat(60)+'/exec',APP_NATIVE_RECEIPT_GAS_KEY:'c'.repeat(64)},on={...receiptEnv,APP_NATIVE_RECEIPT_MANAGEMENT_ENABLED:'true'},head=headers(devLogin,devInfo.csrfToken),routes=['manage-list','manage-preview','manage-trash','manage-reconcile'];
  const invoke=(route,h,e,b={after:null})=>lc('receipt/'+route,h,b,e);
  for(const route of routes){assert.equal((await invoke(route,head,receiptEnv)).status,404);assert.equal((await invoke(route,lh,on)).status,401);assert.equal((await invoke(route,{...head,origin:'https://foreign.invalid'},on)).status,403);assert.equal((await invoke(route,headers(devLogin),on)).status,403);}
  assert.equal((await session(devLogin,receiptEnv)).receiptManagementAvailable,undefined);
  assert.equal((await session(devLogin,on)).receiptManagementAvailable,true);
  // Even a mistaken enable flag must never expose the closure outside the exact staging context.
  const closeFlags={...on,ZS_APP_STAGE_RECEIPT_ENABLED:'true',APP_NATIVE_RECEIPT_RECOVERY_V2:'true',APP_NATIVE_RECEIPT_LEGACY_CLOSE_ENABLED:'true'};
  const closeBody={operationId:'OP-SYN-LEGACY-CLOSE',confirm:'close_legacy_unknown'};
  assert.equal((await invoke('review-close',head,on,closeBody)).status,404);
  assert.equal((await invoke('review-close',head,closeFlags,closeBody)).status,404);
  assert.equal((await invoke('review-close',lh,closeFlags,closeBody)).status,404);
  const stageContext={receiptEnabled:true,clientId:'2012771887',origin:'https://zenryoku-smash-app-native-business-stage.fictional.workers.dev'};
  assert.equal(receiptLegacyCloseStage(closeFlags,stageContext),true);
  for(const flag of ['ZS_APP_STAGE_RECEIPT_ENABLED','APP_NATIVE_RECEIPT_RECOVERY_V2','APP_NATIVE_RECEIPT_MANAGEMENT_ENABLED','APP_NATIVE_RECEIPT_LEGACY_CLOSE_ENABLED'])for(const value of [undefined,'false','TRUE'])assert.equal(receiptLegacyCloseStage({...closeFlags,[flag]:value},stageContext),false,flag);
  for(const candidate of [{...stageContext,receiptEnabled:false},{...stageContext,clientId:'2012934945'},{...stageContext,origin:origin},{...stageContext,origin:stageContext.origin+'.evil.invalid'}])assert.equal(receiptLegacyCloseStage(closeFlags,candidate),false);
  console.log('Legacy receipt closure BFF candidate: default off, wrong environment and incomplete gate refused PASS');
  // OIDC and LIFF sessions of the same enrolled member share live authority.
  assert.equal((await session(oidcDev,on)).developerAvailable,true);
  try{
   assert.notEqual((await invoke('manage-list',head,on)).status,200,'missing guards must fail closed');
   for(const p of ['receipt-guards-candidate.sql','receipt-trash-guards-candidate.sql'])sql.exec(fs.readFileSync(path.join(root,'d1-staging/app-native',p),'utf8'));
   const list=await invoke('manage-list',head,on);assert.equal(list.status,200);assert.deepEqual((await list.json()).data.records,[]);
   for(const route of routes.slice(1))assert.equal((await invoke(route,head,on,{rowId:'R-fictional',attachmentId:'RA-'+'f'.repeat(64)})).status,409);
   // Real HTTP handler, isolated SQLite clone, signed fictional GAS.
   // Keep the original shared fixture untouched, including sessions/audits.
   const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'zs-receipt-close-http-')),copy=path.join(tmp,'fixture.sqlite'),original=sql;
   original.prepare('VACUUM INTO ?').run(copy);
   sql=new DatabaseSync(copy);sql.exec('PRAGMA foreign_keys=ON');
   try{
    const {recoveryActivationPlan,closeActivationPlan}=require('../scripts/receipt-management-deployment.cjs');
    const inv=()=>sql.prepare("SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_receipt_%'").all();
    const activate=plan=>{sql.exec('BEGIN');try{for(const x of plan){const st=sql.prepare(x.sql);if(x.sql.startsWith('SELECT '))assert.equal(st.get(...x.params).authorized,1);else st.run(...x.params);}sql.exec('COMMIT');}catch(e){sql.exec('ROLLBACK');throw e;}};
    activate(recoveryActivationPlan(inv(),{ready:true,protocol:2}));
    const stageOrigin=stageContext.origin,stageHeaders={...head,origin:stageOrigin};
    let remoteCalls=0,revokeAfterClose=false,optionalFile=null,optionalCreates=0,optionalReads=0;
    const closeCount=()=>sql.prepare("SELECT COUNT(*) n FROM operation_audit WHERE operation='receipt.close'").get().n;
    const stageDb={...db,async batch(stmts){const before=closeCount(),result=await db.batch(stmts);if(revokeAfterClose&&closeCount()>before){revokeAfterClose=false;sql.exec('UPDATE app_liff_sessions SET revoked_at=1 WHERE revoked_at IS NULL');}return result;}};
    // Route through the actual outer Worker as well as the BFF. A missing outer
    // route must fail this test even if the inner handler is correct.
    const {handleBusinessStage}=await import('../d1-staging/app-native/business-stage-worker.mjs');
    sql.exec("CREATE TABLE IF NOT EXISTS zs_app_business_stage_guard(marker TEXT PRIMARY KEY,auth_only INTEGER NOT NULL); INSERT OR IGNORE INTO zs_app_business_stage_guard(marker,auth_only) VALUES('ZS_APP_NATIVE_BUSINESS_STAGE_20261124',1)");
    const stageEnv={...closeFlags,APP_NATIVE_BFF_DB:stageDb,APP_NATIVE_BFF_ORIGIN:stageOrigin,LINE_LOGIN_CHANNEL_ID:stageContext.clientId,APP_NATIVE_LIFF_ID:stageContext.clientId+'-TestApp123',APP_NATIVE_BUSINESS_ENABLED:'false',ZS_APP_STAGE_AUTH_ONLY:'true',ZS_APP_STAGE_SETUP_ONLY:'true',APP_NATIVE_SETUP_ENABLED:'true',PHASE39_BOOTSTRAP_KEY:'a'.repeat(64),PHASE39_BOOTSTRAP_SUB_SHA256:'b'.repeat(64),ZS_APP_STAGE_MEMBER_ENABLED:'true',ZS_APP_STAGE_DELETE_ENABLED:'true'};
    const sign=(domain,body)=>createHmac('sha256',stageEnv.APP_NATIVE_RECEIPT_GAS_KEY).update(domain+'\n'+body).digest('hex');
    const fakeReceipt=async(url,opts)=>{
     remoteCalls++;assert.equal(url,stageEnv.APP_NATIVE_RECEIPT_GAS_URL);assert.equal(opts.method,'POST');
     const e=JSON.parse(opts.body);assert.equal(e.mac,sign('zs-receipt-request-v1',e.body));const request=JSON.parse(e.body);
     const {marker,requestHash}=request.payload;let data;
     if(request.action==='find'){assert.equal(request.payload.diagnose,true);data={status:'unknown',diagnostic:{fence:'unknown',observation:'none'}};}
     else if(request.action==='close-legacy'){const reason='ADMIN_CLOSE_NO_FILE_OBSERVED';data={protocol:1,status:'closed_unknown',marker,requestHash,reason,proofMac:sign('zs-receipt-legacy-close-v1',JSON.stringify([1,marker,requestHash,reason]))};}
     else if(request.action==='probe-v2'){data={ready:true,protocol:2};}
     else if(request.action==='create-v2'){optionalCreates++;assert.equal(optionalCreates,1);const p=request.payload;optionalFile={fileId:'FICTIONAL-RECEIPT-0001',marker:p.marker,fileName:p.fileName,mimeType:p.mimeType,base64:p.base64,folderVerified:true};data={fileId:optionalFile.fileId,verifiedFile:optionalFile};}
     else if(request.action==='read'){optionalReads++;assert.equal(request.payload.fileId,optionalFile.fileId);assert.equal(marker,optionalFile.marker);data=optionalFile;}
     else throw Error('unexpected fictional GAS operation');
     const body=JSON.stringify({v:1,nonce:request.nonce,action:request.action,ok:true,data});return Response.json({body,mac:sign('zs-receipt-response-v1',body)});
    };
    const stageCall=(route,b,h=stageHeaders,e=stageEnv,method='POST')=>handleBusinessStage(new Request(stageOrigin+P+route,{method,headers:h,...(b===undefined?{}:{body:JSON.stringify(b)})}),e,{clock:()=>now,fetchImpl:async()=>{throw Error('external LINE request forbidden');},receiptFetchImpl:fakeReceipt});
    const finEnv={...stageEnv,APP_NATIVE_FINANCE_RECOVERY_ENABLED:'true'},fin={path:'ledger/change',operationId:'OP-SYN-HTTP-FINANCE-01',rowId:'R-SYN-HTTP-FINANCE',action:'edit'},finBody={journal:fin};
    assert.equal((await stageCall('finance/recovery-inspect',finBody)).status,404);
    assert.equal((await stageCall('finance/recovery-inspect',finBody,{...lh,origin:stageOrigin},finEnv)).status,401);
    assert.equal((await stageCall('finance/recovery-inspect',finBody,{...stageHeaders,'x-csrf-token':'wrong'},finEnv)).status,403);
    assert.equal((await stageCall('finance/recovery-inspect',finBody,stageHeaders,finEnv)).status,503);
    const {financeRecoveryDefinitions}=await import('../d1-staging/app-native/finance-recovery.mjs');for(const d of financeRecoveryDefinitions)sql.exec(d.sql);
    const finBefore=JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all());
    const f=await stageCall('finance/recovery-inspect',finBody,stageHeaders,finEnv);assert.equal(f.status,200);const inspectedFin=(await f.json()).data;assert.equal(inspectedFin.status,'no_matching_record');
    const finClose={journal:fin,observedAt:inspectedFin.observedAt,proof:inspectedFin.proof,confirm:'close_finance_unknown'};
    assert.equal((await stageCall('finance/recovery-close',{...finClose,confirm:'wrong'},stageHeaders,finEnv)).status,400);
    const closedFin=await stageCall('finance/recovery-close',finClose,stageHeaders,finEnv);assert.equal(closedFin.status,200);assert.equal((await closedFin.json()).data.status,'closed_unknown');
    assert.equal((await (await stageCall('finance/recovery-inspect',finBody,stageHeaders,finEnv)).json()).data.status,'closed_unknown');
    assert.equal(JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all()),finBefore);assert.equal(remoteCalls,0);
    const optionalEnv={...stageEnv,APP_NATIVE_RECEIPT_OPTIONAL_ENABLED:'true'},optionalBody={rowId:'R-SYN-OPTIONAL-HTTP',operationId:'OP-SYN-OPTIONAL-HTTP-01',expectedVersion:1,fileName:'fictional.pdf',mimeType:'application/pdf',base64:Buffer.from('%PDF-1.4\nfictional').toString('base64')};
    assert.equal((await stageCall('receipt/optional-stage',optionalBody)).status,404);
    assert.equal((await stageCall('receipt/optional-attach',{},stageHeaders,stageEnv)).status,404);
    assert.equal((await stageCall('receipt/optional-stage',optionalBody,{...lh,origin:stageOrigin},optionalEnv)).status,401);
    assert.equal((await stageCall('receipt/optional-stage',optionalBody,{...stageHeaders,'x-csrf-token':'wrong'},optionalEnv)).status,403);
    assert.equal((await stageCall('receipt/upload',optionalBody,stageHeaders,optionalEnv)).status,404);
    assert.equal((await stageCall('receipt/optional-stage',optionalBody,stageHeaders,optionalEnv)).status,503,'missing guards must not authorize new writes');
    assert.equal(remoteCalls,0);
    assert.equal((await (await stageCall('auth/session',undefined,stageHeaders,optionalEnv,'GET')).json()).data.receiptOptionalAvailable,true);
    const stageSession=await stageCall('auth/session',undefined,stageHeaders,stageEnv,'GET');assert.equal(stageSession.status,200);assert.equal((await stageSession.json()).data.receiptLegacyCloseAvailable,true);
    assert.equal((await stageCall('receipt/review-close',closeBody,{...lh,origin:stageOrigin})).status,401);
    for(const flag of ['APP_NATIVE_RECEIPT_LEGACY_CLOSE_ENABLED','APP_NATIVE_RECEIPT_MANAGEMENT_ENABLED','APP_NATIVE_RECEIPT_RECOVERY_V2'])assert.equal((await stageCall('receipt/review-close',closeBody,{...lh,origin:stageOrigin},{...stageEnv,[flag]:undefined})).status,404,'outer route must remain closed without '+flag);
    assert.equal((await stageCall('receipt/review-close',closeBody,{...lh,origin:stageOrigin},{...stageEnv,LINE_LOGIN_CHANNEL_ID:'2012934945',APP_NATIVE_LIFF_ID:'2012934945-TestApp123'})).status,404);
    assert.equal((await stageCall('receipt/unknown',closeBody,{...lh,origin:stageOrigin})).status,404);
    assert.equal((await stageCall('receipt/review-close',closeBody,{...stageHeaders,'x-csrf-token':'wrong'})).status,403);
    assert.equal((await stageCall('receipt/review-close',closeBody,{...stageHeaders,origin:'https://foreign.invalid'})).status,403);
    assert.equal((await stageCall('receipt/review-close',closeBody,stageHeaders,{...stageEnv,APP_NATIVE_RECEIPT_LEGACY_CLOSE_ENABLED:'false'})).status,404);
    assert.equal((await stageCall('receipt/review-close',closeBody)).status,503,'missing exact 16 triggers');
    assert.equal(remoteCalls,0);
    activate(closeActivationPlan(inv(),{ready:true,protocol:1,permanentFence:true}));assert.equal(inv().length,16);
    assert.equal((await stageCall('receipt/review-close',{...closeBody,confirm:'wrong'})).status,400);
    assert.equal((await stageCall('receipt/review-close',closeBody)).status,404);
    // Direct receipt tests cover wall-clock expiry. Here only SQLite's
    // now is pinned to the frozen authenticated session clock.
    const optionalCopy=path.join(tmp,'optional-only.sqlite'),legacyDb=sql;legacyDb.prepare('VACUUM INTO ?').run(optionalCopy);sql=new DatabaseSync(optionalCopy);sql.exec('PRAGMA foreign_keys=ON');
    try{
    const {optionalReceiptDefinitions}=await import('../d1-staging/app-native/receipt.mjs');
    for(const d of optionalReceiptDefinitions)sql.exec(d.sql);
    // The persisted trigger also calls julianday('now'). Freeze the
    // one-argument SQLite function on this isolated fixture connection
    // rather than changing the trigger SQL (which is hash/exact checked).
    // Keep every production deadline guard and test assertion intact.
    sql.function('julianday',value=>{const ms=value==='now'?now.getTime():Date.parse(value);return Number.isFinite(ms)?ms/86400000+2440587.5:null;});
    const optDb=stageDb;
    const optEnv={...optionalEnv,APP_NATIVE_BFF_DB:optDb};
    sql.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES(?,'2026-11-24','架空支出',0,100,900,'reimbursement','open',1,?)").run(optionalBody.rowId,dev);
    const beforeOptionalRemote=remoteCalls,stagedResponse=await stageCall('receipt/optional-stage',optionalBody,stageHeaders,optEnv);
    assert.equal(stagedResponse.status,200);const staged=(await stagedResponse.json()).data;
    assert.equal(staged.status,'ready',JSON.stringify(staged));assert.equal(optionalCreates,1);assert.equal(remoteCalls,beforeOptionalRemote+2);
    assert.equal(sql.prepare('SELECT receipt_file_id FROM ledger_rows WHERE row_id=?').get(optionalBody.rowId).receipt_file_id,'');
    const attachedResponse=await stageCall('receipt/optional-attach',{rowId:optionalBody.rowId,operationId:optionalBody.operationId,ticket:staged.ticket},stageHeaders,optEnv);
    assert.equal(attachedResponse.status,200);const attached=(await attachedResponse.json()).data;assert.equal(attached.status,'attached',JSON.stringify(attached));assert.equal(attached.receiptAttached,true);assert.equal(optionalReads,1);
    assert.equal(sql.prepare('SELECT receipt_file_id,version FROM ledger_rows WHERE row_id=?').get(optionalBody.rowId).receipt_file_id,optionalFile.fileId);
    assert.equal(sql.prepare('SELECT version FROM ledger_rows WHERE row_id=?').get(optionalBody.rowId).version,2);
    assert.equal(remoteCalls,beforeOptionalRemote+3);remoteCalls=beforeOptionalRemote;
    console.log('Optional receipt authenticated OUTER Worker HTTP: signed storage mock, exact guards, real session and SQLite atomic attachment PASS');
    }finally{sql.close();sql=legacyDb;}
    const {uploadReceipt}=await import('../d1-staging/app-native/receipt.mjs');
    const prepareLegacy=async suffix=>{
     const rowId='R-SYN-HTTP-LEGACY-'+suffix,operationId='OP-SYN-HTTP-LEGACY-'+suffix;
     sql.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES(?,'2026-11-24','架空支出',0,100,900,'reimbursement','open',1,?)").run(rowId,dev);
     await assert.rejects(()=>uploadReceipt({db,verifiedLineSubject:sub,now,auditHmacKey:stageEnv.APP_NATIVE_AUDIT_HMAC_KEY,store:{create:async()=>{throw Error('fictional unknown');},read:async()=>{throw Error('no file');}},body:{rowId,operationId,expectedVersion:1,fileName:'fictional.pdf',mimeType:'application/pdf',base64:Buffer.from('%PDF-1.4\nfictional').toString('base64')}}),e=>e.code==='result_unknown');
     assert.equal(sql.prepare("SELECT COUNT(*) n FROM operation_audit WHERE operation_id=? AND operation='receipt.claim'").get(operationId).n,1);
     return {rowId,operationId,expectedVersion:1};
    };
    const legacy=await prepareLegacy('01'),ledgerSnapshot=()=>JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all()),before=ledgerSnapshot();
    const inspected=await stageCall('receipt/review-inspect',{operationId:legacy.operationId});assert.equal(inspected.status,200);assert.equal((await inspected.json()).data.closeEligible,true);
    const body={operationId:legacy.operationId,confirm:'close_legacy_unknown'},closed=await stageCall('receipt/review-close',body);assert.equal(closed.status,200);assert.deepEqual((await closed.json()).data,{status:'closed_unknown',...legacy});
    assert.equal(ledgerSnapshot(),before);assert.equal(closeCount(),1);assert.equal(remoteCalls,2);
    const replay=await stageCall('receipt/review-close',body);assert.equal(replay.status,200);assert.deepEqual((await replay.json()).data,{status:'closed_unknown',...legacy});assert.equal(remoteCalls,2);
    const lookup=await stageCall('receipt/lookup',legacy);assert.equal(lookup.status,200);assert.deepEqual((await lookup.json()).data,{status:'closed_unknown',...legacy});
    const second=await prepareLegacy('02'),beforeSecond=ledgerSnapshot();revokeAfterClose=true;
    const unknown=await stageCall('receipt/review-close',{operationId:second.operationId,confirm:'close_legacy_unknown'});
    assert.equal(unknown.status,503);assert.equal((await unknown.json()).error,'result_unknown');assert.equal(closeCount(),2);assert.equal(ledgerSnapshot(),beforeSecond);assert.equal(remoteCalls,3);
    assert.equal((await stageCall('receipt/review-close',{operationId:second.operationId,confirm:'close_legacy_unknown'})).status,401);assert.equal(remoteCalls,3);
    console.log('Legacy receipt closure authenticated OUTER Worker HTTP: flag, session/CSRF/origin, exact schema, signed close, replay lookup, post-commit revocation and unchanged ledger PASS');
   }finally{sql.close();sql=original;fs.rmSync(tmp,{recursive:true,force:true});}
  }finally{for(const x of sql.prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_receipt_%'").all())sql.exec('DROP TRIGGER '+x.name);}
  console.log('Receipt management HTTP gate: disabled, anonymous, CSRF, developer, missing guards and authenticated list PASS');
 }

 sql.exec(fs.readFileSync(path.join(root,'d1-staging/app-native/my-smash-publication-candidate.sql'),'utf8'));
 {const e={...devEnv,APP_NATIVE_MY_SMASH_ENABLED:'true'},head=headers(devLogin,devInfo.csrfToken),body={year:2000,before:null};
  assert.equal((await lc('my-smash/activity',head,body,devEnv)).status,404);
  assert.equal((await lc('my-smash/wallet',head,{offset:0},e)).status,404);
  assert.equal((await lc('my-smash/draw',head,{operationId:'00000000-0000-4000-8000-000000000000'},e)).status,404);
  assert.equal((await lc('my-smash/activity',{...head,'x-csrf-token':'wrong'},body,e)).status,403);
  assert.equal((await lc('my-smash/activity',{origin,'x-zs-request':'1','content-type':'application/json'},body,e)).status,401);
  assert.equal((await lc('my-smash/activity',headers(oidcDev,oidcInfo.csrfToken),body,e)).status,403);
  const activity=await lc('my-smash/activity',head,body,e);assert.equal(activity.status,200);assert.equal((await activity.json()).data.totals.practices,0);
  const matches=await lc('my-smash/matches',head,body,e);assert.equal(matches.status,200);assert.equal((await matches.json()).data.matches,0);
  assert.equal((await lc('my-smash/activity',head,{...body,memberId:'M-other'},e)).status,400);
  const p=await worker(new Request(origin+'/d1-app/liff/my-smash.html',{headers:head}),e,{clock:()=>now,legacyAssets:{'my-smash.html':'<main>fictional shell</main>'}});assert.equal(p.status,200);assert.equal(p.headers.get('cache-control'),'no-store');
  assert.equal((await worker(new Request(origin+'/d1-app/liff/my-smash.html'),e,{clock:()=>now,legacyAssets:{'my-smash.html':'<main>fictional shell</main>'}})).status,303);
  // Separate store schema + feature flag in the isolated SQLite fixture only.
  sql.exec(fs.readFileSync(path.join(root,'d1-staging/app-native/my-smash-store-candidate.sql'),'utf8'));
  const se={...e,APP_NATIVE_MY_SMASH_STORE_ENABLED:'true'};
  const walletRes=await lc('my-smash/wallet',head,{offset:0},se);assert.equal(walletRes.status,200);
  const wallet=(await walletRes.json()).data;assert.equal((await lc('my-smash/image/read',head,{viewerKey:wallet.viewerKey,own:true},se)).status,404);assert.equal(wallet.program,'inactive');assert.match(wallet.viewerKey,/^[a-f0-9]{64}$/);
  const adminRead=await lc('my-smash/admin/read',head,{viewerKey:wallet.viewerKey},se);assert.equal(adminRead.status,200);assert.equal((await adminRead.json()).data.state.program,'inactive');
  const auditBody={viewerKey:wallet.viewerKey,mode:'member',target:'',offset:0};const inventory=await lc('my-smash/admin/inventory',head,auditBody,se);assert.equal(inventory.status,200);assert.equal((await inventory.json()).data.rows.length,0);
  assert.equal((await lc('my-smash/admin/inventory',head,{...auditBody,viewerKey:'f'.repeat(64)},se)).status,403);
  assert.equal((await lc('my-smash/admin/inventory',headers(oidcDev,oidcInfo.csrfToken),auditBody,se)).status,403);
  assert.equal((await lc('my-smash/admin/inventory',{...head,'x-csrf-token':'wrong'},auditBody,se)).status,403);
  assert.equal((await lc('my-smash/admin/read',head,{viewerKey:'f'.repeat(64)},se)).status,403);
  assert.equal((await lc('my-smash/admin/read',{...head,'x-csrf-token':'wrong'},{viewerKey:wallet.viewerKey},se)).status,403);
  assert.equal((await lc('my-smash/admin/read',headers(oidcDev,oidcInfo.csrfToken),{viewerKey:wallet.viewerKey},se)).status,403);
  const draft={operationId:require('node:crypto').randomUUID(),viewerKey:wallet.viewerKey,expectedVersion:0,consent:'accepted',ownerEnabled:true,displayName:'架空',sampleId:'S01'};
  assert.equal((await lc('my-smash/profile',head,draft,se)).status,404);
  assert.equal((await lc('my-smash/admin/change',head,{viewerKey:wallet.viewerKey},se)).status,404);
  assert.equal((await lc('my-smash/profile',head,draft,{...se,APP_NATIVE_MY_SMASH_MUTATIONS_ENABLED:'true'})).status,403);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM app_smash_profiles').get().n,0);
  const validation={...se,APP_NATIVE_MY_SMASH_MUTATIONS_ENABLED:'true',APP_NATIVE_MY_SMASH_VALIDATION_ONLY:'true'};assert.equal((await lc('my-smash/managed/read',head,{viewerKey:wallet.viewerKey,mode:'ur'},validation)).status,404);
  sql.exec(fs.readFileSync(path.join(root,'d1-staging/app-native/my-smash-managed-card-candidate.sql'),'utf8'));sql.exec(fs.readFileSync(path.join(root,'d1-staging/app-native/my-smash-image-candidate.sql'),'utf8'));const managed={...validation,APP_NATIVE_MY_SMASH_MANAGED_ENABLED:'true',APP_NATIVE_MY_SMASH_IMAGE_ENABLED:'true'};assert.equal((await lc('my-smash/managed/read',head,{viewerKey:'f'.repeat(64),mode:'ur'},managed)).status,403);assert.equal((await lc('my-smash/managed/read',head,{viewerKey:wallet.viewerKey,mode:'ur'},managed)).status,200);assert.equal((await lc('my-smash/managed/read',headers(oidcDev,oidcInfo.csrfToken),{viewerKey:wallet.viewerKey,mode:'ur'},managed)).status,403);assert.equal((await lc('my-smash/admin/change',head,{viewerKey:wallet.viewerKey,operationId:require('node:crypto').randomUUID(),expectedVersion:1,action:'publication',scope:'all',memberIds:[]},validation)).status,403);assert.equal(sql.prepare("SELECT scope FROM app_smash_publication WHERE singleton_key='smash'").get().scope,'developer');
  const smashAssets={'my-smash.html':'<body data-smash-store="false"><section id="smashMenu" class="smash-card" hidden></section></body>','my-smash-gacha.html':'<body data-smash-store="false" data-smash-admin="false" data-smash-write="false" data-smash-validation="false" data-smash-samples="false">gacha<script src="d1-my-smash-admin-inventory.js?v=fixture" defer></script><script src="d1-my-smash-admin.js" defer></script><script src="d1-my-smash-managed-ui.js" defer></script><script src="d1-my-smash-court.js" defer></script></body>'};
  const getSmash=(p,e,h=head)=>worker(new Request(origin+'/d1-app/liff/'+p,{headers:h}),e,{clock:()=>now,legacyAssets:smashAssets});
  const enabledPage=await getSmash('my-smash.html',se);assert.equal(enabledPage.status,200);assert.match(await enabledPage.text(),/id="smashMenu" class="smash-card"><\/section>/);
  assert.match(await (await getSmash('my-smash.html',e)).text(),/id="smashMenu" class="smash-card" hidden/);
  assert.equal((await getSmash('my-smash-gacha.html',e)).status,404);
  const gachaPage=await getSmash('my-smash-gacha.html',se);assert.equal(gachaPage.status,200);assert.equal(gachaPage.headers.get('cache-control'),'no-store');const gachaHtml=await gachaPage.text();assert.match(gachaHtml,/data-smash-store="true"/);assert.match(gachaHtml,/data-smash-admin="true"/);assert.match(gachaHtml,/data-smash-write="false"/);assert.match(gachaHtml,/d1-my-smash-admin-inventory\.js\?v=fixture/);assert.match(gachaHtml,/d1-my-smash-admin\.js/);
  assert.match(await (await getSmash('my-smash-gacha.html',validation)).text(),/data-smash-validation="true"/);
  const gachaAnon=await getSmash('my-smash-gacha.html',se,{});assert.equal(gachaAnon.status,303);assert.equal(gachaAnon.headers.get('location'),'/d1-app/liff/?entry=mySmashGacha');
  assert.equal((await getSmash('my-smash-gacha.html?next=https://example.com',se)).status,404);
  const gachaEntry=await getSmash('?entry=mySmashGacha',se,{});assert.equal(gachaEntry.status,200);assert.match(await gachaEntry.text(),/"mySmashGacha":"\/d1-app\/liff\/my-smash-gacha\.html"/);
  const noEntry=await getSmash('?entry=mySmashGacha',e,{});assert.equal(noEntry.status,200);assert.doesNotMatch(await noEntry.text(),/"mySmashGacha":/);
  const memberPublic={...managed,LINE_LOGIN_CHANNEL_ID:'2012771887',APP_NATIVE_LIFF_ID:'2012771887-50YzlwL5',APP_NATIVE_MESSAGING_CHANNEL_ID:'2012782629',APP_NATIVE_MY_SMASH_MEMBER_PUBLIC_ENABLED:'true'};
  // Same verified LIFF session, now exercising the non-developer authority path.
  sql.exec('UPDATE app_developer_accounts SET elevated=0');
  assert.equal((await lc('my-smash/activity',head,body,managed)).status,403);
  assert.equal((await lc('my-smash/activity',head,body,memberPublic)).status,200);
  assert.equal((await getSmash('my-smash.html',memberPublic)).status,200);
  const memberGacha=await getSmash('my-smash-gacha.html',memberPublic);assert.equal(memberGacha.status,200);const memberGachaHtml=await memberGacha.text();assert.match(memberGachaHtml,/data-smash-admin="false"/);assert.doesNotMatch(memberGachaHtml,/d1-my-smash-admin(?:-inventory)?\.js/);assert.match(memberGachaHtml,/d1-my-smash-managed-ui\.js/);assert.match(memberGachaHtml,/d1-my-smash-court\.js/);
  assert.equal((await lc('my-smash/wallet',head,{offset:0},memberPublic)).status,200);
  assert.equal((await lc('my-smash/admin/read',head,{viewerKey:wallet.viewerKey},memberPublic)).status,403);assert.equal((await lc('my-smash/managed/read',head,{viewerKey:wallet.viewerKey,mode:'urAll'},memberPublic)).status,403);assert.equal((await lc('my-smash/managed/read',head,{viewerKey:wallet.viewerKey,mode:'all'},memberPublic)).status,403);assert.equal((await lc('my-smash/managed/read',head,{viewerKey:wallet.viewerKey,mode:'sr',cardId:'SR-TEST'},memberPublic)).status,403);assert.equal((await lc('my-smash/managed/save',head,{viewerKey:wallet.viewerKey,mode:'urAll',cardId:'UR-TEST',operationId:require('node:crypto').randomUUID(),expectedVersion:1,cardVersion:0,name:'架空',artKey:'S01',effect:'none',imageAction:'sample'},memberPublic)).status,403);
  assert.equal((await lc('my-smash/activity',headers(oidcDev,oidcInfo.csrfToken),body,memberPublic)).status,403);
  assert.equal((await lc('my-smash/activity',{origin,'x-zs-request':'1','content-type':'application/json'},body,memberPublic)).status,401);
  sql.exec("UPDATE app_smash_publication SET version=2");assert.equal((await lc('my-smash/activity',head,body,memberPublic)).status,403);sql.exec("UPDATE app_smash_publication SET version=1; UPDATE app_developer_accounts SET elevated=1");
  sql.exec(fs.readFileSync(path.join(root,'d1-staging/app-native/my-smash-sample-candidate.sql'),'utf8'));const sampleEnv={...memberPublic,APP_NATIVE_MY_SMASH_SAMPLES_ENABLED:'true'};const urList=await lc('my-smash/managed/read',head,{viewerKey:wallet.viewerKey,mode:'urAll'},sampleEnv);assert.equal(urList.status,200);assert.deepEqual((await urList.json()).data.cards,[]);
  assert.match(await (await getSmash('my-smash-gacha.html',sampleEnv)).text(),/data-smash-samples="true"/);
  const fullAdminRead=await lc('my-smash/admin/read',head,{viewerKey:wallet.viewerKey},sampleEnv);assert.equal(fullAdminRead.status,200);const fullAdminData=(await fullAdminRead.json()).data;assert.equal(fullAdminData.state.program,'inactive');assert.equal(fullAdminData.samples.length,24);assert.ok(Array.isArray(fullAdminData.initialization.memberIds));
  const addSample={viewerKey:wallet.viewerKey,operationId:require('node:crypto').randomUUID(),expectedVersion:1,action:'sampleManage',mode:'add',slotId:'',sampleVersion:0,name:'架空画像',selectable:true,imageAction:'upload',jpegBase64:require('./check-my-smash-image.cjs').sample};assert.equal((await lc('my-smash/admin/change',head,addSample,sampleEnv)).status,200);
  const sampleId='S-'+addSample.operationId.replaceAll('-','').slice(0,16),samplePath='smash-sample-managed-'+sampleId+'.jpg';const pic=await getSmash(samplePath,sampleEnv);assert.equal(pic.status,200);assert.equal(pic.headers.get('content-type'),'image/jpeg');assert.match(pic.headers.get('cache-control'),/no-store/);assert.equal((await getSmash(samplePath,sampleEnv,{})).status,401);assert.equal((await getSmash(samplePath,memberPublic)).status,404);assert.equal((await getSmash(samplePath,sampleEnv,headers(oidcDev,oidcInfo.csrfToken))).status,403);
  assert.equal((await (await lc('my-smash/wallet',head,{offset:0},sampleEnv)).json()).data.samples.length,25);
  console.log('My Smash actual HTTP and HTML: developer LIFF, CSRF, OIDC/anonymous denial, own input, store flag, viewer fence, inactive program, no-store PASS');
 }
 assert.equal(sql.prepare('SELECT phrase_hash FROM app_developer_accounts').get().phrase_hash,await developerPhraseHash(devEnv.APP_NATIVE_AUDIT_HMAC_KEY,phrase));
 let n=0,reply='';
 const event=(text,who=sub,over={})=>({type:'message',mode:'active',source:{type:'user',userId:who},message:{type:'text',text},timestamp:now.getTime(),replyToken:'R'.repeat(32),deliveryContext:{isRedelivery:false},webhookEventId:'0'.repeat(24)+String(++n).padStart(2,'0'),...over});
 const send=async(e,signed=true)=>{reply='';const body=JSON.stringify({destination:devEnv.APP_NATIVE_MESSAGING_BOT_ID,events:[e]});const signature=signed?createHmac('sha256',devEnv.APP_NATIVE_MESSAGING_SECRET).update(body).digest('base64'):'invalid';
 return handleLineWebhook(new Request(origin+LINE_WEBHOOK_PATH,{method:'POST',headers:{'x-line-signature':signature},body}),devEnv,{clock:()=>now,fetchImpl:async(u,o)=>{if(u.endsWith('/oauth2/v3/token'))return Response.json({access_token:'T'.repeat(60),token_type:'Bearer',expires_in:900});reply=JSON.parse(o.body).messages[0].text;return Response.json({});}});};
 const devCount=()=>sql.prepare('SELECT COUNT(*) n FROM app_developer_switches').get().n;
 assert.equal((await send(event(phrase+' 管理者'),false)).status,401);
 await send(event(phrase+' 管理者',ordinary));assert.equal(reply,'');assert.equal(devCount(),0);
 await send(event(phrase+' 管理者',sub,{source:{type:'group',userId:sub}}));assert.equal(devCount(),0);
 await send(event('wrong-phrase-0000000000000000 管理者'));assert.equal(devCount(),0);
 const request=event(phrase+' 管理者');await send(request);assert.match(reply,/権限切替確認 /);const confirmation=reply.split('\n').at(-1);assert.equal(devCount(),1);
 await send(request);assert.equal(devCount(),1);
 await send(event(confirmation,ordinary));assert.equal(sql.prepare('SELECT elevated FROM app_developer_accounts').get().elevated,1);
 const confirmEvent=event(confirmation);await send(confirmEvent);assert.match(reply,/管理者に変更/);
 assert.equal((await session(devLogin,devEnv)).developerAvailable,false);
 const countAudit=()=>sql.prepare("SELECT COUNT(*) n FROM operation_audit WHERE operation='developer.self_role'").get().n;
 assert.equal(countAudit(),1);await send(confirmEvent);assert.equal(countAudit(),1);
 assert.equal((await lc('schedule/archive-list',headers(devLogin,devInfo.csrfToken),{before:null},devEnv)).status,403);
 assert.throws(()=>sql.prepare('UPDATE members SET is_admin=0 WHERE member_id=?').run(dev),/DEVELOPER_ROLE_PROTECTED/);
 assert.throws(()=>sql.prepare('DELETE FROM members WHERE member_id=?').run(dev),/DEVELOPER_IDENTITY_PROTECTED/);
 await send(event(phrase+' 開発者'));const elevate=reply.split('\n').at(-1);now=new Date(now.getTime()+180000);await send(event(elevate));assert.equal(countAudit(),1);
 await send(event(phrase+' 開発者'));await send(event(reply.split('\n').at(-1)));assert.equal(countAudit(),2);assert.equal((await session(devLogin,devEnv)).developerAvailable,true);
 const adminRows=sql.prepare("SELECT member_id FROM members WHERE active=1 AND is_admin=1 AND member_id<>?").all(dev);
 for(const a of adminRows)sql.prepare('UPDATE members SET is_admin=0 WHERE member_id=?').run(a.member_id);
 await send(event(phrase+' 一般'));assert.match(reply,/最後の管理者/);assert.equal(countAudit(),2);
 const second='U'+'6'.repeat(32);
 sql.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES('M-DEV-SECOND','架空第二管理者',?,1,1,'カクウ')").run(second);
 subject=second;const otherLogin=await login(devEnv),otherInfo=await session(otherLogin,devEnv),otherHead=headers(otherLogin,otherInfo.csrfToken);
 assert.equal(otherInfo.developerAvailable,false);
 assert.equal((await lc('receipt/manage-list',otherHead,{after:null},{...devEnv,APP_NATIVE_RECEIPT_ENABLED:'true',APP_NATIVE_RECEIPT_MANAGEMENT_ENABLED:'true'})).status,403);
 assert.equal((await lc('member/manage/role',otherHead,{memberId:dev,role:'member',expectedRole:'admin',operationId:'OP-DEV-BLOCK-ROLE1'},devEnv)).status,403);
 assert.equal((await lc('member/manage/withdraw',otherHead,{memberId:dev,confirmMemberId:dev,operationId:'OP-DEV-BLOCK-WITH1'},devEnv)).status,403);
 const list=await lc('member/manage/list',otherHead,{},devEnv);assert.equal(list.status,200);const protectedRow=(await list.json()).data.members.find(x=>x.memberId===dev);assert.equal(protectedRow.role,'admin');assert.equal(protectedRow.roleProtected,true);
 await send(event(phrase+' 一般'));assert.match(reply,/権限切替確認 /);await send(event(reply.split('\n').at(-1)));assert.equal((await session(devLogin,devEnv)).role,'member');
 assert.equal((await lc('member/manage/role',otherHead,{memberId:dev,role:'admin',expectedRole:'member',operationId:'OP-DEV-BLOCK-ROLE2'},devEnv)).status,403);
 assert.equal((await lc('member/manage/withdraw',otherHead,{memberId:dev,confirmMemberId:dev,operationId:'OP-DEV-BLOCK-WITH2'},devEnv)).status,403);
 await send(event(phrase+' 当番担当'));await send(event(reply.split('\n').at(-1)));assert.equal((await session(devLogin,devEnv)).role,'duty');
 await send(event(phrase+' 開発者'));await send(event(reply.split('\n').at(-1)));assert.equal((await session(devLogin,devEnv)).developerAvailable,true);assert.equal(countAudit(),5);
 assert.throws(()=>sql.exec("DELETE FROM operation_audit WHERE operation='developer.self_role'"),/DEVELOPER_AUDIT_IMMUTABLE/);
 console.log('Native developer candidate: signed LINE commands, bound identity, expiry/replay, last-admin protection, four roles and audit PASS (SQLite only)');
 // New protocol is dormant without the explicit schema/flag. Apply candidate only in SQLite.
 sql.exec(fs.readFileSync(path.join(root,'d1-staging/app-native/developer-pin-candidate.sql'),'utf8'));
 devEnv.APP_NATIVE_DEVELOPER_PIN_ENABLED='true';
 // The live account may still have only the legacy long-key hash. Exercise
 // that migration separately, preserving the original historical fixture.
 {const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'zs-master-fixture-')),file=path.join(dir,'clone.sqlite'),original=sql;try{sql.prepare('VACUUM INTO ?').run(file);sql=new DatabaseSync(file);sql.exec('PRAGMA foreign_keys=ON');sql.exec(fs.readFileSync(path.join(root,'d1-staging/app-native/developer-master-candidate.sql'),'utf8'));devEnv.APP_NATIVE_DEVELOPER_MASTER_ENABLED='true';const h=headers(devLogin,devInfo.csrfToken),sample={legacyProof:phrase,master:'fictional-first-master',next:'00001234',confirm:'00001234'};assert.deepEqual((await (await lc('developer/passphrase-status',h,{},devEnv)).json()).data,{configured:false,current:null});assert.equal((await lc('developer/passphrase-change',h,sample,devEnv)).status,200);assert.deepEqual((await (await lc('developer/passphrase-status',h,{},devEnv)).json()).data,{configured:true,current:'00001234'});assert.equal(sql.prepare('SELECT pin_version FROM app_developer_pin_state').get().pin_version,1);assert.deepEqual({...sql.prepare(require('../scripts/app-native-business-stage.cjs').developerMasterWitnessSql()).get()},{configured:1,bad:0});}finally{if(sql!==original)sql.close();sql=original;delete devEnv.APP_NATIVE_DEVELOPER_MASTER_ENABLED;fs.rmSync(dir,{recursive:true,force:true});}}
 const pin='01234567',nextPin='87654321',recovery='1a'.repeat(16),recovery2='2b'.repeat(16),recovery3='3c'.repeat(16),recoveredPin='13572468',pinBody={current:phrase,next:pin,confirm:pin,recovery};
 sql.prepare("INSERT INTO duty_teams(team_id,team_name,active) VALUES('T-REAL-DEV','架空実所属',1)").run();sql.prepare("INSERT INTO team_memberships(team_id,member_id,active) VALUES('T-REAL-DEV',?,1)").run(dev);
 const teamBefore=JSON.stringify(sql.prepare('SELECT * FROM team_memberships WHERE member_id=? ORDER BY team_id').all(dev));
 const {desiredMenu}=await import('../d1-staging/app-native/rich-menu.mjs');
 await send(event(phrase+' 管理者'));const oldConfirm=reply.split('\n').at(-1);
 assert.equal((await lc('developer/pin-change',otherHead,pinBody,devEnv)).status,403);
 assert.equal((await lc('developer/pin-change',headers(devLogin,devInfo.csrfToken),pinBody,devEnv)).status,200);
 assert.equal((await session(devLogin,devEnv)).developerPinAvailable,true);
 assert.equal(sql.prepare('SELECT pin_version FROM app_developer_pin_state').get().pin_version,1);
 await send(event(phrase+' 管理者'));assert.equal(reply,'');
 delete devEnv.APP_NATIVE_DEVELOPER_PIN_ENABLED;await send(event(oldConfirm));assert.equal((await session(devLogin,devEnv)).developerAvailable,true);devEnv.APP_NATIVE_DEVELOPER_PIN_ENABLED='true';
 sql.prepare('UPDATE members SET is_admin=0 WHERE member_id=?').run('M-DEV-SECOND');
 assert.throws(()=>sql.prepare('UPDATE members SET is_admin=0 WHERE member_id=?').run(dev),/DEVELOPER_ROLE_PROTECTED|P39_LAST_ADMIN_PROTECTED/);
 await send(event('権限切替 メンバー',ordinary));assert.match(reply,/利用できません/);
 await send(event('権限切替 メンバー'));assert.match(reply,/3分以内/);
 const bad=event('11111111');await send(bad);assert.match(reply,/残り試行回数：4回/);await send(bad);
 assert.equal(sql.prepare('SELECT failures FROM app_developer_pin_state').get().failures,1);
 await send(event('権限切替 当番担当'));await send(event('11111111'));await send(event('11111111'));await send(event('11111111'));await send(event('11111111'));assert.match(reply,/15分間/);
 const locked=sql.prepare('SELECT locked_until FROM app_developer_pin_state').get().locked_until;
 await send(event('権限切替 メンバー'));await send(event(pin));assert.equal(sql.prepare('SELECT locked_until FROM app_developer_pin_state').get().locked_until,locked);
 now=new Date(now.getTime()+900000);await send(event('権限切替 メンバー'));await send(event(pin));assert.match(reply,/メンバーに権限を変更/);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM members WHERE active=1 AND is_admin=1').get().n,0);
 assert.equal((await session(devLogin,devEnv)).role,'member');
 assert.equal(await desiredMenu(db,sub,true),'member');assert.equal(JSON.stringify(sql.prepare('SELECT * FROM team_memberships WHERE member_id=? ORDER BY team_id').all(dev)),teamBefore);
 assert.equal((await lc('overview',headers(devLogin,devInfo.csrfToken),{},devEnv)).status,403);
 const gate=require('../scripts/app-native-business-stage.cjs');assert.equal(sql.prepare('SELECT '+gate.developerZeroAdminProofSql()+' AS ok').get().ok,1);assert.deepEqual({...sql.prepare(gate.developerPinWitnessSql()).get()},{configured:1,bad:0});
 sql.prepare('UPDATE members SET is_admin=1 WHERE member_id=?').run('M-DEV-SECOND');assert.throws(()=>sql.prepare('UPDATE members SET is_admin=0 WHERE member_id=?').run('M-DEV-SECOND'),/P39_LAST_ADMIN_PROTECTED/);
 assert.equal((await lc('member/manage/list',headers(devLogin,devInfo.csrfToken),{},devEnv)).status,403);
 await send(event('権限切替 当番担当'));await send(event(pin));assert.equal((await session(devLogin,devEnv)).role,'duty');assert.equal(await desiredMenu(db,sub,true),'manager');assert.equal(JSON.stringify(sql.prepare('SELECT * FROM team_memberships WHERE member_id=? ORDER BY team_id').all(dev)),teamBefore);
 await send(event('権限切替 管理者'));await send(event(pin));assert.equal((await session(devLogin,devEnv)).role,'admin');sql.prepare('UPDATE members SET is_admin=0 WHERE member_id=?').run('M-DEV-SECOND');
 await send(event('権限切替 開発者'));await send(event(pin));assert.equal((await session(devLogin,devEnv)).developerAvailable,true);
 subject=sub;liffSubject=sub;accessToken='fictional-developer-pin-rotation-access';const fresh=await newLong(),freshInfo=await session(fresh,devEnv);
 await send(event('権限切替 管理者'));
 assert.equal((await lc('developer/pin-change',headers(fresh,freshInfo.csrfToken),{current:pin,next:nextPin,confirm:nextPin,recovery:recovery2},devEnv)).status,200);
 await send(event(pin));assert.equal((await session(fresh,devEnv)).developerAvailable,true);
 await send(event('権限切替 管理者'));await send(event(pin));assert.match(reply,/一致しません/);await send(event(nextPin));assert.equal((await session(fresh,devEnv)).developerAvailable,false);
 await send(event('権限切替 開発者'));await send(event(nextPin));assert.equal((await session(fresh,devEnv)).developerAvailable,true);
 await send(event('権限切替 メンバー'));await send(event(nextPin));assert.equal((await session(fresh,devEnv)).role,'member');
 await send(event('パスフレーズ復旧 '+recovery2+' '+recoveredPin,ordinary));assert.equal(reply,'');
 await send(event('パスフレーズ復旧 '+recovery+' '+recoveredPin));assert.match(reply,/確認できません/);
 await send(event('権限切替 開発者'));for(let i=0;i<5;i++)await send(event('11111111'));assert.match(reply,/15分間/);
 const recoveryEvent=event('パスフレーズ復旧 '+recovery2+' '+recoveredPin);await send(recoveryEvent);assert.match(reply,/再設定しました/);assert.equal((await session(fresh,devEnv)).role,'member');assert.equal(sql.prepare('SELECT recovery_hash FROM app_developer_pin_state').get().recovery_hash,null);assert.equal(sql.prepare('SELECT '+gate.developerZeroAdminProofSql()+' AS ok').get().ok,1);assert.deepEqual({...sql.prepare(gate.developerPinWitnessSql()).get()},{configured:1,bad:0});
 await send(recoveryEvent);assert.equal(reply,'');await send(event('パスフレーズ復旧 '+recovery2+' '+pin));assert.match(reply,/確認できません/);
 await send(event('権限切替 開発者'));await send(event(recoveredPin));assert.equal((await session(fresh,devEnv)).developerAvailable,true);
 await send(event('権限切替 メンバー'));assert.match(reply,/復旧コード/);
 accessToken='fictional-recovery-pin-new-access';const third=await newLong(),thirdInfo=await session(third,devEnv);
 assert.equal((await lc('developer/pin-change',headers(third,thirdInfo.csrfToken),{current:recoveredPin,next:recoveredPin,confirm:recoveredPin,recovery:recovery3},devEnv)).status,200);
 await send(event('権限切替 メンバー'));await send(event(recoveredPin));assert.equal((await session(third,devEnv)).role,'member');assert.equal(JSON.stringify(sql.prepare('SELECT * FROM team_memberships WHERE member_id=? ORDER BY team_id').all(dev)),teamBefore);
 await send(event('権限切替 開発者'));await send(event(recoveredPin));assert.equal((await session(third,devEnv)).developerAvailable,true);
 assert.throws(()=>sql.exec("DELETE FROM operation_audit WHERE operation='developer.pin_change'"),/DEVELOPER_PIN_AUDIT_IMMUTABLE/);
 assert.equal(sql.prepare('SELECT failures FROM app_developer_pin_state').get().failures,0);assert.deepEqual({...sql.prepare(gate.developerPinWitnessSql()).get()},{configured:1,bad:0});
 console.log('Native simple role switching candidate: PIN change, lock, replay, zero-admin recovery, one-use recovery code, independent duty and immutable audit PASS (SQLite only)');
 // Fictional credentials only; never use the actual master in Git.
 sql.exec(fs.readFileSync(path.join(root,'d1-staging/app-native/developer-master-candidate.sql'),'utf8'));
 devEnv.APP_NATIVE_DEVELOPER_MASTER_ENABLED='true';const master='fictional-master-128',ordinaryPin='02468135',replacementPin='24681357';
 const th=headers(third,thirdInfo.csrfToken),status=()=>lc('developer/passphrase-status',th,{},devEnv),change=b=>lc('developer/passphrase-change',th,b,devEnv);
 assert.equal((await lc('developer/passphrase-status',otherHead,{},devEnv)).status,403);
 const directAuthority=await worker(new Request(origin+'/d1-app/liff/access.html',{headers:th}),devEnv,{clock:()=>now,legacyAssets:{'live.html':'<body class="stage-ui">authority</body>'}});assert.equal(directAuthority.status,200);assert.match(await directAuthority.text(),/<body data-notice-access="true" data-liff-id="1234567890-TestApp123" class="stage-ui">/);assert.match(directAuthority.headers.get('content-security-policy'),/script-src 'self' https:\/\/static\.line-scdn\.net/);
 assert.deepEqual((await (await status()).json()).data,{configured:false,current:null});
 assert.equal((await lc('developer/pin-change',th,{current:recoveredPin,next:ordinaryPin,confirm:ordinaryPin,recovery:recovery3},devEnv)).status,404);
 await send(event('権限切替 メンバー'));assert.match(reply,/初回設定/);await send(event('パスフレーズ復旧 '+recovery3+' '+ordinaryPin));assert.equal(reply,'');
 assert.equal((await change({legacyProof:'00000000',master,next:ordinaryPin,confirm:ordinaryPin})).status,403);
 assert.equal((await change({legacyProof:recoveredPin,master,next:ordinaryPin,confirm:ordinaryPin})).status,200);
 assert.deepEqual((await (await status()).json()).data,{configured:true,current:ordinaryPin});
 const masterHash=sql.prepare('SELECT master_hash FROM app_developer_master_credentials').get().master_hash;
 assert.equal(masterHash.length,64);assert.notEqual(masterHash,master);assert.deepEqual({...sql.prepare(gate.developerMasterWitnessSql()).get()},{configured:1,bad:0});assert.deepEqual({...sql.prepare(gate.developerPinWitnessSql(true)).get()},{configured:1,bad:0});assert.equal(sql.prepare('SELECT recovery_hash FROM app_developer_pin_state').get().recovery_hash,null);
 assert.throws(()=>sql.exec("UPDATE app_developer_master_credentials SET master_hash='"+'a'.repeat(64)+"',pin_version=pin_version+1"),/DEVELOPER_MASTER_IMMUTABLE/);
 assert.throws(()=>sql.exec('DELETE FROM app_developer_master_credentials'),/DEVELOPER_MASTER_IMMUTABLE/);
 assert.equal((await change({master:'another-fictional-master',next:replacementPin,confirm:replacementPin})).status,400);
 assert.equal((await change({next:replacementPin,confirm:replacementPin})).status,200);assert.deepEqual((await (await status()).json()).data,{configured:true,current:replacementPin});
 assert.equal(sql.prepare('SELECT master_hash FROM app_developer_master_credentials').get().master_hash,masterHash);assert.notEqual(sql.prepare('SELECT pin_ciphertext FROM app_developer_master_credentials').get().pin_ciphertext,replacementPin);
 await send(event('権限切替 メンバー'));await send(event(master));assert.equal((await session(third,devEnv)).role,'member');assert.equal(sql.prepare('SELECT COUNT(*) n FROM members WHERE active=1 AND is_admin=1').get().n,0);
 assert.equal((await status()).status,403);assert.equal((await change({next:ordinaryPin,confirm:ordinaryPin})).status,403);assert.equal(sql.prepare('SELECT '+gate.developerZeroAdminProofSql(true)+' AS ok').get().ok,1);
 await send(event('権限切替 開発者'));await send(event(master,ordinary));assert.equal((await session(third,devEnv)).role,'member');
 await send(event(ordinaryPin));assert.match(reply,/一致しません/);await send(event(master));assert.equal((await session(third,devEnv)).developerAvailable,true);
 await send(event('権限切替 当番担当'));await send(event(replacementPin));assert.equal((await session(third,devEnv)).role,'duty');assert.equal(JSON.stringify(sql.prepare('SELECT * FROM team_memberships WHERE member_id=? ORDER BY team_id').all(dev)),teamBefore);
 await send(event('権限切替 開発者'));for(let i=0;i<5;i++)await send(event('wrong-fictional-master'));assert.match(reply,/15分間/);await send(event(master));assert.match(reply,/ロック中/);
 now=new Date(now.getTime()+900000);await send(event('権限切替 開発者'));await send(event(master));assert.equal((await session(third,devEnv)).developerAvailable,true);
 assert.equal((await status()).status,403); // fresh proof expires; no secret on stale session
 // Exact signed one-to-one command returns the same-environment link, not a role mutation.
 {const {handleDeveloperCommand,roleScreenLiffId}=await import('../d1-staging/app-native/developer-authority.mjs');const fixed={...devEnv,LINE_LOGIN_CHANNEL_ID:'2012771887',APP_NATIVE_LIFF_ID:'2012771887-50YzlwL5',APP_NATIVE_MESSAGING_CHANNEL_ID:'2012782629',APP_NATIVE_BFF_ORIGIN:'https://zenryoku-smash-app-native-business-stage.fictional.workers.dev',ZS_APP_STAGE_MEMBER_ENABLED:'true'};const before=devCount(),auditBefore=countAudit();assert.equal(roleScreenLiffId(fixed),'2012771887-50YzlwL5');const msg=await handleDeveloperCommand(fixed,event('権限切替'),now);assert.match(msg.text,/https:\/\/liff\.line\.me\/2012771887-50YzlwL5\?entry=roleSwitch$/);assert.equal(msg.changed,false);assert.equal(await handleDeveloperCommand({...fixed,APP_NATIVE_LIFF_ID:'2012771887-Foreign99'},event('権限切替'),now),null);assert.equal(await handleDeveloperCommand(fixed,event('権限切替',sub,{source:{type:'group',userId:sub}}),now),null);assert.equal(await handleDeveloperCommand(fixed,event('権限切替',sub,{deliveryContext:{isRedelivery:true}}),now),null);assert.equal(devCount(),before);assert.equal(countAudit(),auditBefore);}
 // Candidate screen shares the signed LINE PIN state; no credential is logged.
 {accessToken='fictional-role-screen-fresh';const screenLogin=await newLong(),screenInfo=await session(screenLogin,devEnv),screenHead=headers(screenLogin,screenInfo.csrfToken),requestId=()=>require('node:crypto').randomUUID();
  const screenCall=(body,h=screenHead)=>lc('developer/role-switch',h,body,devEnv),runScreen=async(body)=>{const result=await screenCall(body);assert.equal(result.status,200);return (await result.json()).data;};
  assert.equal((await screenCall({action:'status'},headers(oidcDev,oidcInfo.csrfToken))).status,403);
  assert.equal((await screenCall({action:'status'},th)).status,403);
  assert.equal((await screenCall({action:'status'},{...screenHead,'x-csrf-token':'invalid'})).status,403);
  assert.deepEqual(await runScreen({action:'status'}),{code:'ready',role:'developer',lockedUntil:0});
  const begin=()=>runScreen({action:'begin',target:'member',requestId:requestId()});
  const confirm=(ticket,secret,id=requestId())=>runScreen({action:'confirm',ticket,secret,requestId:id});
  let ticket=(await begin()).ticket;assert.match(ticket,/^[a-f0-9]{64}$/);
  await send(event(master));assert.equal((await session(screenLogin,devEnv)).developerAvailable,true);
  assert.equal((await confirm(ticket,'wrong-fictional-master')).code,'credential_mismatch');
  await send(event('権限切替 メンバー'));await send(event('wrong-fictional-master'));
  assert.equal((await confirm(ticket,master)).code,'expired');
  ticket=(await begin()).ticket;
  assert.equal((await confirm(ticket,'wrong-fictional-master')).remaining,2);
  assert.equal((await confirm(ticket,'wrong-fictional-master')).remaining,1);
  assert.equal((await confirm(ticket,'wrong-fictional-master')).code,'locked');
  await send(event('権限切替 メンバー'));assert.match(reply,/ロック中/);
  now=new Date(now.getTime()+900000);accessToken='fictional-role-screen-unlocked';const screenLogin2=await newLong(),screenInfo2=await session(screenLogin2,devEnv),h2=headers(screenLogin2,screenInfo2.csrfToken);
  const b=await screenCall({action:'begin',target:'member',requestId:requestId()},h2);assert.equal(b.status,200);const t=(await b.json()).data.ticket;
  const changed=await screenCall({action:'confirm',ticket:t,secret:master,requestId:requestId()},h2);assert.equal(changed.status,200);assert.equal((await changed.json()).data.role,'member');
  assert.equal((await session(screenLogin2,devEnv)).role,'member');assert.equal(JSON.stringify(sql.prepare('SELECT * FROM team_memberships WHERE member_id=? ORDER BY team_id').all(dev)),teamBefore);
  await send(event('権限切替 開発者'));await send(event(master));assert.equal((await session(screenLogin2,devEnv)).developerAvailable,true);
 }

 {let qCalls=[],qValue={type:'limited',value:200},qUsed={totalUsage:160},qStatus=200;
 const quotaFetch=async(url,opts)=>{qCalls.push(url);assert.equal(opts.redirect,'manual');assert.equal(opts.cache,'no-store');if(url.endsWith('/oauth2/v3/token')){assert.equal(opts.method,'POST');const p=new URLSearchParams(opts.body);assert.equal(p.get('client_id'),devEnv.APP_NATIVE_MESSAGING_CHANNEL_ID);return Response.json({access_token:'fictional-quota-token-'.repeat(3),token_type:'Bearer',expires_in:900});}assert.equal(opts.method,'GET');assert.match(opts.headers.authorization,/^Bearer fictional-quota-token/);assert.ok(['https://api.line.me/v2/bot/message/quota','https://api.line.me/v2/bot/message/quota/consumption'].includes(url));return Response.json(url.endsWith('/consumption')?qUsed:qValue,{status:qStatus});};
 const quota=(h=th,b={},e=devEnv)=>handle(req('developer/line-quota','POST',h,b),e,{fetchImpl:quotaFetch,clock:()=>now});
 assert.equal((await quota(otherHead)).status,403);assert.equal(qCalls.length,0);assert.equal((await quota({...th,'x-csrf-token':'bad'})).status,403);assert.equal((await quota(th,{channel:'wrong'})).status,400);assert.equal(qCalls.length,0);
 const before=JSON.stringify(sql.prepare('SELECT * FROM operation_audit ORDER BY rowid').all());const good=await quota();assert.equal(good.status,200);assert.equal(good.headers.get('cache-control'),'no-store');const data=(await good.json()).data;assert.deepEqual(data,{month:new Date(now.getTime()+9*3600000).toISOString().slice(0,7),limit:200,used:160,checkedAt:now.toISOString(),approximate:true});assert.equal(qCalls.length,3);assert.ok(!JSON.stringify(data).includes('token'));
 qValue={type:'none'};qUsed={totalUsage:0};assert.equal((await (await quota()).json()).data.limit,null);
 qValue={type:'limited',value:0};assert.equal((await (await quota()).json()).data.limit,0);
 qValue={type:'limited',value:200};qUsed={totalUsage:201};assert.equal((await (await quota()).json()).data.used,201);
 qUsed={totalUsage:-1};assert.equal((await quota()).status,503);qUsed={totalUsage:12};qStatus=429;assert.equal((await quota()).status,503);assert.equal(JSON.stringify(sql.prepare('SELECT * FROM operation_audit ORDER BY rowid').all()),before);
 console.log('Developer LINE quota: authorized, no provider calls on denied/CSRF/input, actual limit/none/zero/over, approximate count, outage and no business write PASS');}
 {
 sql.exec(fs.readFileSync(path.join(root,'d1-staging/app-native/notification-candidate.sql'),'utf8'));
 const ne={...devEnv,APP_NATIVE_NOTIFICATION_ENABLED:'true',APP_NATIVE_NOTIFICATION_GROUP_ID:'C'+'2'.repeat(32)};
 assert.equal((await session(third,ne)).notificationAvailable,true);
 const ncall=(p,b,h=th,e=ne)=>lc('notification/'+p,h,b,e);
 // Scope and developer gate precede access to configuration or writes.
 assert.equal((await lc('developer/group-config',otherHead,{},ne)).status,403);
 assert.equal((await lc('developer/group-config-save',otherHead,{name:'架空',expectedVersion:0,operationId:'OP-GROUP-TEST-0001'},ne)).status,403);
 assert.equal((await lc('developer/group-config',th,{unexpected:true},ne)).status,400);
 assert.equal((await lc('developer/group-config',th,{},ne)).status,404); // no approved independent stage flag

 assert.equal((await ncall('history',{month:'2026-11'},otherHead)).status,403);
 assert.equal((await ncall('history',{month:'2026-11'},th,devEnv)).status,404);
 assert.equal((await ncall('follow-plan',{},otherHead)).status,403);
 assert.equal((await ncall('follow-plan',{},th,devEnv)).status,404);
 assert.equal((await ncall('follow-plan',{send:true})).status,400);
 const planBefore=JSON.stringify(sql.prepare('SELECT * FROM operation_audit ORDER BY rowid').all());
 const planResponse=await ncall('follow-plan',{});assert.equal(planResponse.status,200);assert.equal(planResponse.headers.get('cache-control'),'no-store');
 const planData=(await planResponse.json()).data;assert.equal(planData.sendEnabled,false);assert.equal(planData.limited,false);assert.ok(Array.isArray(planData.days));assert.doesNotMatch(JSON.stringify(planData),/U[a-f0-9]{32}|memberId|line_user_id/);assert.equal(JSON.stringify(sql.prepare('SELECT * FROM operation_audit ORDER BY rowid').all()),planBefore);
 const list=async()=> (await (await lc('member/manage/list',th,{},ne)).json()).data;
 let n=await list();assert.equal(n.notification.groupEnabled,false);assert.equal(n.notification.sendEnabled,false);assert.equal(n.notification.applicationEnabled,true);assert.equal(n.notification.visitorEnabled,true);assert.equal(n.notification.applicationVersion,0);assert.equal(n.notification.visitorVersion,0);assert.ok(n.members.every(m=>m.followEnabled===true&&m.followVersion===0));
 const change={kind:'follow',memberId:dev,enabled:false,expectedVersion:0,operationId:'OP-NOTIFY-PREF-0001'};
 assert.equal((await ncall('settings',change,otherHead)).status,403);
 assert.equal((await ncall('settings',change)).status,200);assert.equal((await ncall('settings',change)).status,200);
 n=await list();assert.equal(n.members.find(m=>m.memberId===dev).followEnabled,false);
 assert.equal((await ncall('settings',{...change,enabled:true,operationId:'OP-NOTIFY-PREF-0002'})).status,409);
 assert.equal((await ncall('settings',{kind:'group',memberId:null,enabled:true,expectedVersion:0,operationId:'OP-NOTIFY-GROUP-0001'},th,{...ne,APP_NATIVE_NOTIFICATION_GROUP_ID:''})).status,409);
 assert.equal((await ncall('settings',{kind:'group',memberId:null,enabled:true,expectedVersion:0,operationId:'OP-NOTIFY-GROUP-0001'})).status,200);
 assert.equal((await list()).notification.groupEnabled,true);
 const adminPref={kind:'adminApplication',memberId:dev,enabled:false,expectedVersion:0,operationId:'OP-NOTIFY-ADMIN-0001'};
 assert.equal((await ncall('settings',adminPref,otherHead)).status,403);assert.equal((await ncall('settings',adminPref)).status,200);assert.equal((await ncall('settings',adminPref)).status,200);
 n=await list();assert.equal(n.members.find(m=>m.memberId===dev).adminApplicationEnabled,false);assert.equal(n.members.find(m=>m.memberId===dev).adminApplicationVersion,1);assert.equal(n.members.find(m=>m.memberId===dev).adminVisitorEnabled,true);assert.equal(n.members.find(m=>m.memberId===dev).adminVisitorVersion,0);assert.equal((await ncall('settings',{...adminPref,enabled:true,operationId:'OP-NOTIFY-ADMIN-0002'})).status,409);
 const adminVisitorPref={...adminPref,kind:'adminVisitor',operationId:'OP-NOTIFY-ADMIN-VISITOR-0001'};assert.equal((await ncall('settings',adminVisitorPref)).status,200);n=await list();assert.equal(n.members.find(m=>m.memberId===dev).adminVisitorEnabled,false);assert.equal(n.members.find(m=>m.memberId===dev).adminApplicationEnabled,false);assert.equal((await ncall('settings',{...adminVisitorPref,kind:'admin',operationId:'OP-NOTIFY-ADMIN-OLD-0001'})).status,400);
 // Permanent administrator role changes atomically revoke both independent notices.
 const noticeTarget='M-DEV-SECOND',noticeRole=(from,to,operationId)=>lc('member/manage/role',th,{memberId:noticeTarget,expectedRole:from,role:to,operationId},ne);
 assert.equal((await noticeRole('member','admin','OP-NOTIFY-ROLE-PROMOTE')).status,200);
 n=await list();let noticeMember=n.members.find(m=>m.memberId===noticeTarget);assert.equal(noticeMember.adminApplicationEnabled,true);assert.equal(noticeMember.adminVisitorEnabled,true);
 const demoteNoticeOp='OP-NOTIFY-ROLE-DEMOTE';
 sql.exec("CREATE TRIGGER test_notice_role_failure BEFORE INSERT ON operation_audit WHEN NEW.operation='notification.setting' AND NEW.target_id='notifications:admin:visitor:M-DEV-SECOND' BEGIN SELECT RAISE(ABORT,'TEST'); END");
 assert.equal((await noticeRole('admin','member',demoteNoticeOp)).status,503);
 n=await list();noticeMember=n.members.find(m=>m.memberId===noticeTarget);assert.equal(noticeMember.role,'admin');assert.equal(noticeMember.adminApplicationVersion,0);assert.equal(noticeMember.adminVisitorVersion,0);
 sql.exec('DROP TRIGGER test_notice_role_failure');
 assert.equal((await noticeRole('admin','member',demoteNoticeOp)).status,200);
 assert.equal((await noticeRole('admin','member',demoteNoticeOp)).status,200);
 n=await list();noticeMember=n.members.find(m=>m.memberId===noticeTarget);assert.equal(noticeMember.role,'member');assert.equal(noticeMember.adminApplicationEnabled,undefined);assert.equal(noticeMember.adminVisitorEnabled,undefined);
 assert.equal((await ncall('settings',{...adminPref,memberId:noticeTarget,enabled:true,operationId:'OP-NOTIFY-NONADMIN-0001'})).status,409);
 assert.equal((await noticeRole('member','admin','OP-NOTIFY-ROLE-REPROMOTE')).status,200);
 n=await list();noticeMember=n.members.find(m=>m.memberId===noticeTarget);assert.equal(noticeMember.adminApplicationEnabled,false);assert.equal(noticeMember.adminVisitorEnabled,false);assert.equal(noticeMember.adminApplicationVersion,1);assert.equal(noticeMember.adminVisitorVersion,1);assert.equal(noticeMember.followEnabled,true);
 assert.equal((await ncall('settings',{...adminPref,memberId:noticeTarget,enabled:true,operationId:'OP-NOTIFY-STALE-0001'})).status,409);
 assert.equal((await ncall('settings',{...adminPref,memberId:noticeTarget,enabled:true,expectedVersion:1,operationId:'OP-NOTIFY-NEW-0001'})).status,200);
 n=await list();noticeMember=n.members.find(m=>m.memberId===noticeTarget);assert.equal(noticeMember.adminApplicationEnabled,true);assert.equal(noticeMember.adminVisitorEnabled,false);
 assert.equal((await noticeRole('admin','member','OP-NOTIFY-ROLE-FINAL')).status,200);
 console.log('Administrator demotion: both preferences OFF atomically, rollback, replay, stale ON rejected, re-promotion remains OFF PASS');
 const shared={kind:'application',memberId:null,enabled:false,expectedVersion:0,operationId:'OP-NOTIFY-APPLY-0001'};
 assert.equal((await ncall('settings',shared,otherHead)).status,403);
 assert.equal((await ncall('settings',shared)).status,200);assert.equal((await ncall('settings',shared)).status,200);
 n=await list();assert.equal(n.notification.applicationEnabled,false);assert.equal(n.notification.visitorEnabled,true);assert.equal(n.notification.applicationVersion,1);
 assert.equal((await ncall('settings',{...shared,enabled:true,operationId:'OP-NOTIFY-APPLY-0002'})).status,409);
 const visitor={...shared,kind:'visitor',operationId:'OP-NOTIFY-VISITOR-0001'};
 assert.equal((await ncall('settings',visitor)).status,200);n=await list();assert.equal(n.notification.visitorEnabled,false);assert.equal(n.notification.applicationEnabled,false);
 assert.equal((await ncall('settings',{...visitor,memberId:dev,operationId:'OP-NOTIFY-VISITOR-0002'})).status,400);
 const sys=async(h=th,b={},e=ne)=>handle(req('developer/system-status','POST',h,b),e,{fetchImpl:()=>{throw Error('system status must not call provider')},clock:()=>now});
 assert.equal((await sys(otherHead)).status,403);assert.equal((await sys({...th,'x-csrf-token':'bad'})).status,403);assert.equal((await sys(th,{enable:true})).status,400);
 const statusBefore=JSON.stringify(sql.prepare('SELECT * FROM operation_audit ORDER BY rowid').all());
 const sysResult=await sys();assert.equal(sysResult.status,200);assert.equal(sysResult.headers.get('cache-control'),'no-store');
 const statusData=(await sysResult.json()).data,states=Object.fromEntries(statusData.items.map(x=>[x.key,x]));
 assert.equal(states.application.state,'stopped');assert.equal(states.visitor.state,'stopped');assert.match(states.visitor.reason,/共通設定/);assert.equal(states.follow.state,'stopped');assert.equal(states.group.state,'stopped');assert.equal(states.rejoin.state,'excluded');assert.equal(states.membership.state,'configured');assert.equal(JSON.stringify(sql.prepare('SELECT * FROM operation_audit ORDER BY rowid').all()),statusBefore);
 assert.ok(!JSON.stringify(statusData).includes(masterHash));assert.ok(!JSON.stringify(statusData).includes(replacementPin));
 const {readAdminNoticeSetting}=await import('../d1-staging/app-native/notifications.mjs');
 assert.deepEqual(await readAdminNoticeSetting(ne.APP_NATIVE_BFF_DB,'application'),{enabled:false,version:1});
 assert.deepEqual((await (await ncall('history',{month:'2026-11'})).json()).data.entries,[]);
 // Settings-only deployment witness permits member opt-out, not a live group
 // or scheduled runs. Do not query actual LINE or mutate actual configuration.
 sql.exec("UPDATE app_notification_settings SET group_enabled=0");
 const witness=require('../scripts/app-native-business-stage.cjs').notificationWitnessSql();
 assert.deepEqual({...sql.prepare(witness).get()},{settings:1,bad:0});
 sql.exec("UPDATE app_notification_settings SET group_enabled=1");
 assert.equal(sql.prepare(witness).get().bad,1);
 sql.exec("UPDATE app_notification_settings SET group_enabled=0");
 const {runNotifications,notificationDay,thirdDay,NOTIFICATION_CRON}=await import('../d1-staging/app-native/notifications.mjs');
 const scheduled=new Date('2026-11-25T03:00:00Z'),controller={cron:NOTIFICATION_CRON,scheduledTime:scheduled.getTime()};
 assert.equal(notificationDay(controller,scheduled),'2026-11-25');
  // All ten actual Cloudflare event offsets from 2026-11-30 must qualify.
  const noon=Date.parse('2026-11-30T03:00:00Z');
  for(let minute=0;minute<10;minute++){for(const offset of [0,20000,59999]){const t=noon+minute*60000+offset,e={cron:NOTIFICATION_CRON,scheduledTime:t};assert.equal(notificationDay(e,new Date(t)),'2026-11-30');assert.equal(notificationDay(e,new Date(t-1)),null);assert.equal(notificationDay(e,new Date(noon+600001)),null);}}
  for(const t of [noon-1,noon+600000,noon+3600000,NaN,Infinity,noon+0.5])assert.equal(notificationDay({cron:NOTIFICATION_CRON,scheduledTime:t},new Date(noon+600000)),null);
  assert.equal(notificationDay({cron:'wrong',scheduledTime:noon+20000},new Date(noon+20000)),null);
  assert.equal(notificationDay({cron:NOTIFICATION_CRON,scheduledTime:noon+20000},new Date(noon+600000)),'2026-11-30');assert.equal(notificationDay(controller,new Date(scheduled.getTime()+600001)),null);assert.equal(thirdDay('2026-12-30'),'2027-01-02');assert.equal(thirdDay('2028-02-27'),'2028-03-01');
 // Existing fully constrained fixture remains unchanged. Add only a separate
 // candidate run using an intentionally non-sending environment.
 assert.deepEqual(await runNotifications(controller,ne,{clock:()=>scheduled,fetchImpl:()=>{throw Error('must not call LINE')}}),{ok:true,skipped:true});
 const {sendMemberApplicationNotification,sendCommittedBusinessNotice,applicationNotificationSendEnabled,notificationSendEnabled}=await import('../d1-staging/app-native/notifications.mjs');
 const appEnv={...ne,APP_NATIVE_NOTIFICATION_APPLICATION_SEND_ENABLED:'true',APP_NATIVE_NOTIFICATION_GROUP_ID:undefined,ZS_APP_STAGE_AUTOMATED_PROVISION:'true',ZS_APP_STAGE_SCHEDULE_UI:'true',ZS_APP_STAGE_MESSAGING_ENABLED:'true',LINE_LOGIN_CHANNEL_ID:'2012771887',APP_NATIVE_MESSAGING_CHANNEL_ID:'2012782629',APP_NATIVE_LIFF_ID:'2012771887-50YzlwL5',APP_NATIVE_MESSAGING_BOT_ID:'U'+'a'.repeat(32),APP_NATIVE_MESSAGING_SECRET:'f'.repeat(32),APP_NATIVE_NOTIFICATION_SEND_ENABLED:undefined};
 assert.equal(applicationNotificationSendEnabled(appEnv),true);assert.equal(notificationSendEnabled(appEnv),false);assert.equal(applicationNotificationSendEnabled({...appEnv,LINE_LOGIN_CHANNEL_ID:'2012602642'}),false);assert.equal(applicationNotificationSendEnabled({...appEnv,APP_NATIVE_LIFF_ID:'wrong'}),false);assert.equal(applicationNotificationSendEnabled({...appEnv,APP_NATIVE_NOTIFICATION_VALIDATION_DAY:'2026-11-28'}),false);assert.equal(applicationNotificationSendEnabled({...appEnv,APP_NATIVE_NOTIFICATION_GROUP_ID:'C'+'f'.repeat(32)}),false);assert.equal(applicationNotificationSendEnabled({...appEnv,ZS_APP_STAGE_AUTOMATED_PROVISION:'false'}),false);assert.deepEqual(await runNotifications(controller,appEnv,{clock:()=>scheduled,fetchImpl:()=>{throw Error('scheduled provider forbidden')}}),{ok:true,skipped:true});
 const sourceApply=sql.prepare("SELECT operation_id,target_id FROM operation_audit WHERE operation='member.apply' LIMIT 1").get();
 const mockApply={operationId:sourceApply.operation_id,requestId:sourceApply.target_id,name:'架空申請',kana:'カクウシンセイ',at:scheduled.toISOString()};
 let calls=0;const noNetwork=()=>{calls++;throw Error('unexpected provider call');};
 assert.equal(await sendMemberApplicationNotification(ne,mockApply,{clock:()=>scheduled,fetchImpl:noNetwork}),'unconfirmed');
 await sendMemberApplicationNotification(ne,mockApply,{clock:()=>scheduled,fetchImpl:noNetwork});assert.equal(calls,0);
 const history=(await (await ncall('history',{month:'2026-11'})).json()).data.entries;
 assert.equal(history.filter(x=>x.kind==='application').length,1);assert.equal(history.find(x=>x.kind==='application').status,'skipped');
 assert.equal(history.find(x=>x.kind==='application').reason,'自動配信停止中');
 assert.deepEqual({...sql.prepare(witness).get()},{settings:1,bad:0});
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM app_notification_runs').get().n,0);
 // A newly committed synthetic application takes the exact dedicated send
 // path. Real provider access is replaced by a deterministic response.
 assert.equal((await ncall('settings',{...shared,enabled:true,expectedVersion:1,operationId:'OP-NOTIFY-APPLY-ENABLE-TEST'})).status,200);
 const personalVersion=(await list()).members.find(m=>m.memberId===dev).adminApplicationVersion;
 assert.equal((await ncall('settings',{...adminPref,enabled:true,expectedVersion:personalVersion,operationId:'OP-NOTIFY-ADMIN-ENABLE-TEST'})).status,200);
 let sentNotice=null,pushed=0;const deliverFetch=async(url,opts)=>{
  if(url.endsWith('/oauth2/v3/token'))return Response.json({access_token:'fictional-application-token-'.repeat(3),token_type:'Bearer',expires_in:900});
  if(url.endsWith('/message/quota'))return Response.json({type:'limited',value:200});
  if(url.endsWith('/message/quota/consumption'))return Response.json({totalUsage:100});
  assert.ok(url.endsWith('/message/push'));const data=JSON.parse(opts.body);assert.equal(data.to,sql.prepare('SELECT line_user_id FROM members WHERE member_id=?').get(dev).line_user_id);assert.match(data.messages[0].text,/架空通知申請/);assert.equal(data.messages[1].template.actions[0].uri,'https://liff.line.me/2012771887-50YzlwL5?entry=access');pushed++;return Response.json({});
 };
 const {applyMember:fictionalApply}=await import('../d1-staging/app-native/member-write.mjs');
 const result=await fictionalApply({db:ne.APP_NATIVE_BFF_DB,verifiedLineSubject:'U'+crypto.randomUUID().replaceAll('-',''),body:{displayName:'架空通知申請',nameKana:'カクウツウチシンセイ'},auditHmacKey:ne.APP_NATIVE_AUDIT_HMAC_KEY,now:scheduled,onMemberCommitted:async notice=>{sentNotice=notice;await sendMemberApplicationNotification(appEnv,notice,{clock:()=>scheduled,fetchImpl:deliverFetch});}});
 assert.equal(result.data.status,'pending');assert.ok(sentNotice);assert.equal(pushed,1);
 await sendMemberApplicationNotification(appEnv,sentNotice,{clock:()=>scheduled,fetchImpl:deliverFetch});assert.equal(pushed,1);
 const delivered=(await (await ncall('history',{month:'2026-11'})).json()).data.entries.find(x=>x.kind==='application'&&x.subjectName==='架空通知申請');
 assert.equal(delivered.status,'accepted');assert.equal(delivered.count,1);assert.deepEqual({...sql.prepare(witness).get()},{settings:1,bad:0});
 const {readSystemStatus}=await import('../d1-staging/app-native/developer-system-status.mjs');
 const statusWithApp=await readSystemStatus({db:ne.APP_NATIVE_BFF_DB,env:appEnv,features:{members:true,participation:true},now:scheduled});
 const item=Object.fromEntries(statusWithApp.items.map(x=>[x.key,x]));assert.equal(item.application.state,'configured');assert.match(item.application.reason,/1名/);assert.equal(item.follow.state,'stopped');assert.equal(item.group.state,'stopped');assert.equal(item.gacha.state,'stopped');
 assert.equal(item.visitorDecision.state,'configured');
 assert.equal(item.followPreview,undefined);
 const disabledNotice=Object.fromEntries((await readSystemStatus({db:ne.APP_NATIVE_BFF_DB,env:{...appEnv,APP_NATIVE_NOTIFICATION_ENABLED:'false'},features:{members:true,participation:true},now:scheduled})).items.map(x=>[x.key,x]));
 for(const key of ['application','visitor','visitorDecision','follow','group'])assert.equal(disabledNotice[key].state,'stopped');
 const disabledParticipation=Object.fromEntries((await readSystemStatus({db:ne.APP_NATIVE_BFF_DB,env:appEnv,features:{members:true,participation:false},now:scheduled})).items.map(x=>[x.key,x]));
 assert.equal(disabledParticipation.application.state,'configured');assert.equal(disabledParticipation.visitor.state,'stopped');assert.equal(disabledParticipation.visitorDecision.state,'stopped');
 console.log('Developer system status: real SQLite settings, authorization, read-only, independent send gate and no provider PASS');
 const versionResponse=await handle(req('developer/system-status','POST',th,{}),ne,{fetchImpl:()=>{throw Error('system status must not call provider')},clock:()=>now,buildInfo:{revision:'a'.repeat(40),builtAt:'2026-11-28T00:00:00.000Z'}});
 assert.equal(versionResponse.status,200);assert.match((await versionResponse.json()).data.items.find(x=>x.key==='version').reason,/aaaaaaaaaaaa/);
 await require('./check-developer-system-status.cjs')();
 console.log('Dedicated application notification: real committed SQLite request, mock LINE push one recipient, duplicate suppression, scheduled send disabled PASS');
 // Synthetic history only: a later continuation must display its own processing time.
 const noticeEntry={kind:'follow',dates:['架空日程'],names:['架空会員'],count:1,estimated:1,status:'accepted',reason:'API受付成功'};
 sql.prepare('INSERT INTO app_notification_runs(run_date,started_at,state,entries_json) VALUES(?,?,?,?)').run('2026-11-25',scheduled.toISOString(),'done',JSON.stringify([noticeEntry,{...noticeEntry,at:'2026-11-25T03:02:00.000Z'},{...noticeEntry,claimedAt:scheduled.getTime()+60000}]));
 const perSlot=(await (await ncall('history',{month:'2026-11'})).json()).data.entries.filter(x=>x.kind==='follow');
 assert.deepEqual(perSlot.map(x=>x.at),['2026-11-25T03:02:00.000Z','2026-11-25T03:01:00.000Z','2026-11-25T03:00:00.000Z']);
 sql.exec('DELETE FROM app_notification_runs');
 console.log('Notification settings HTTP: admin and flag gates, default ON/OFF, idempotent mutation, version conflict, group approval and empty history PASS');
 }
 const auditMembers=await lc('developer/audit-members',th,{},devEnv);assert.equal(auditMembers.status,200);const audUsers=(await auditMembers.json()).data.members;assert.ok(audUsers.some(x=>x.memberId===dev));assert.ok(audUsers.every(x=>!Object.hasOwn(x,'lineUserId')));
 const hist=await lc('developer/audit-history',th,{memberId:dev,period:'all',group:'developer',before:null},devEnv);assert.equal(hist.status,200);const history=(await hist.json()).data;assert.ok(history.entries.some(x=>x.label==='パスフレーズ変更'));assert.ok(history.entries.some(x=>x.label==='自身の権限切替'));assert.ok(!JSON.stringify(history).includes(masterHash));assert.ok(!JSON.stringify(history).includes(replacementPin));assert.equal((await lc('developer/audit-members',otherHead,{},devEnv)).status,403);
 // Manual migration registration: developer only, explicit identity check, no application or notification.
 {
 const target='U'+'d9'.repeat(16),op='OP-SYN-MANUAL-MEMBER-1',body={lineUserId:target,displayName:'架空 登録',nameKana:'ｶｸｳﾄｳﾛｸ',identityConfirmed:true,operationId:op};
 assert.equal((await lc('developer/manual-member-register',otherHead,body,devEnv)).status,403);
 {const refusal=await lc('developer/manual-member-register',th,{...body,identityConfirmed:false},devEnv);assert.equal(refusal.status,400);assert.equal((await refusal.json()).detail,'MANUAL_IDENTITY');}
 {const refusal=await lc('developer/manual-member-register',th,{...body,lineUserId:'friend-search-id'},devEnv);assert.equal(refusal.status,400);assert.equal((await refusal.json()).detail,'MANUAL_LINE_ID');}
 assert.equal((await lc('developer/manual-member-register',th,{...body,role:'admin'},devEnv)).status,400);
 const initial=sql.prepare('SELECT COUNT(*) AS n FROM registration_requests').get().n;
 const noticeEnv={...devEnv,APP_NATIVE_NOTIFICATION_ENABLED:'true',APP_NATIVE_NOTIFICATION_APPLICATION_SEND_ENABLED:'true'};
 let outbound=0,queued=0;
 const registered=await handle(req('developer/manual-member-register','POST',th,body),noticeEnv,{fetchImpl:async()=>{outbound++;throw Error('unexpected outbound request');},waitUntil:()=>{queued++;},clock:()=>now});
 assert.equal(registered.status,200);assert.equal(outbound,0);assert.equal(queued,0);
 const receipt=(await registered.json()).data;
 assert.equal(receipt.role,'member');assert.equal(receipt.status,'approved');
 assert.deepEqual({...sql.prepare('SELECT display_name,name_kana,active,is_admin FROM members WHERE line_user_id=?').get(target)},{display_name:'架空登録',name_kana:'カクウトウロク',active:1,is_admin:0});
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM registration_requests').get().n,initial);
 const pendingTarget='U'+'d7'.repeat(16);
 sql.prepare("INSERT INTO registration_requests(request_id,line_user_id,display_name,status,requested_at_raw,name_kana) VALUES(?,?,?,'pending',?,?)").run('REQ-SYN-MANUAL-PENDING',pendingTarget,'架空申請',now.toISOString(),'カクウシンセイ');
 {const refusal=await lc('developer/manual-member-register',th,{...body,lineUserId:pendingTarget,operationId:'OP-SYN-MANUAL-PENDING'},devEnv);assert.equal(refusal.status,409);assert.equal((await refusal.json()).detail,'MANUAL_REQUEST_EXISTS');}
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM members WHERE line_user_id=?').get(pendingTarget).n,0);
 const listed=(await (await lc('member/manage/list',th,{},devEnv)).json()).data.members.find(x=>x.memberId===receipt.memberId);
 assert.equal(listed.registeredAt,now.toISOString());assert.equal(listed.role,'member');
 const audit=sql.prepare('SELECT actor_member_id,target_id,result_json FROM operation_audit WHERE operation_id=?').get(op);assert.equal(audit.actor_member_id,dev);assert.equal(audit.target_id,receipt.memberId);assert.ok(!audit.result_json.includes(target)&&!audit.result_json.includes('架空登録'));
 assert.deepEqual((await (await lc('developer/manual-member-lookup',th,{operationId:op},devEnv)).json()).data,{status:'committed',result:receipt});
 assert.equal((await lc('developer/manual-member-lookup',otherHead,{operationId:op},devEnv)).status,403);
 {const refusal=await lc('developer/manual-member-register',th,{...body,operationId:'OP-SYN-MANUAL-DUPLICATE'},devEnv);assert.equal(refusal.status,409);assert.equal((await refusal.json()).detail,'MANUAL_MEMBER_EXISTS');}
 assert.deepEqual((await (await lc('developer/manual-member-register',th,body,devEnv)).json()).data,receipt);
 {const refusal=await lc('developer/manual-member-register',th,{...body,displayName:'別名'},devEnv);assert.equal(refusal.status,409);assert.equal((await refusal.json()).detail,'OPERATION_MISMATCH');}
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM members WHERE line_user_id=?').get(target).n,1);
 const failTarget='U'+'d8'.repeat(16);sql.exec("CREATE TRIGGER test_manual_audit_fail BEFORE INSERT ON operation_audit WHEN NEW.operation='member.manage.manual_register' BEGIN SELECT RAISE(ABORT,'TEST'); END");
 assert.equal((await lc('developer/manual-member-register',th,{...body,lineUserId:failTarget,operationId:'OP-SYN-MANUAL-ROLLBACK'},devEnv)).status,503);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM members WHERE line_user_id=?').get(failTarget).n,0);sql.exec('DROP TRIGGER test_manual_audit_fail');
 const noKanaTarget='U'+'d6'.repeat(16),noKana={...body,lineUserId:noKanaTarget,nameKana:'',operationId:'OP-SYN-MANUAL-NO-KANA'};
 assert.equal((await lc('developer/manual-member-register',th,{...noKana,nameKana:'ひらがな'},devEnv)).status,400);
 assert.equal((await lc('developer/manual-member-register',th,noKana,devEnv)).status,200);
 assert.deepEqual({...sql.prepare('SELECT name_kana,active,is_admin FROM members WHERE line_user_id=?').get(noKanaTarget)},{name_kana:'',active:1,is_admin:0});

 // Proxy registration: create-only, separate actor/target, guarded transaction and history.
 {
 const proxyId='PR-SYN-PROXY-ATTENDANCE',newOp='OP-SYN-PROXY-ATTEND-1';
 let date;for(let n=15;n<45;n++){const d=new Date(now.getTime()+n*86400000+9*3600000).toISOString().slice(0,10);if(!sql.prepare('SELECT 1 FROM practices WHERE practice_date=?').get(d)){date=d;break;}}
 assert.ok(date);
 const result=await lc('schedule/add',th,{operationId:'OP-SYN-PROXY-SCHEDULE',practiceId:proxyId,date,place:'架空代理回答会場',startTime:'09:00',endTime:'13:00',hours:4,remark:''},devEnv);assert.equal(result.status,200,await result.clone().text());
 assert.equal((await lc('schedule/confirm',th,{operationId:'OP-SYN-PROXY-CONFIRM',practiceId:proxyId,expectedVersion:1},devEnv)).status,200);
 const read=async(id='')=>{const res=await lc('participant/add-candidates',th,{practiceId:id},devEnv);assert.equal(res.status,200,await res.clone().text());return (await res.json()).data;};
 const initial=await read(),p=initial.practices.find(x=>x.practiceId===proxyId);assert.ok(p);assert.deepEqual(initial.members,[]);assert.equal(initial.practiceId,'');
 assert.equal((await lc('participant/add-candidates',otherHead,{practiceId:proxyId},devEnv)).status,403);
 assert.equal((await lc('developer/attendance-candidates',th,{practiceId:proxyId},devEnv)).status,404);
 const members=(await read(proxyId)).members;assert.ok(members.some(x=>x.memberId===receipt.memberId&&x.nameKana==='カクウトウロク'&&!x.canChooseDuty));assert.ok(members.every(x=>!Object.hasOwn(x,'lineUserId')));
 const member2=sql.prepare('SELECT member_id FROM members WHERE line_user_id=?').get(noKanaTarget).member_id;
 const registeredMode={...devEnv,APP_NATIVE_DEVELOPER_ENABLED:'false'};
 const normalCandidates=await lc('participant/add-candidates',th,{practiceId:proxyId},registeredMode);
 assert.equal(normalCandidates.status,200,await normalCandidates.clone().text());
 assert.ok((await normalCandidates.json()).data.members.some(x=>x.memberId===member2));
 assert.equal((await lc('participant/add-candidates',otherHead,{practiceId:proxyId},registeredMode)).status,403);
 const request={operationId:newOp,practiceId:proxyId,practiceVersion:p.version,participantId:receipt.memberId,attendanceStatus:'undecided',category:'member',memo:'架空備考'};
 const add=(x=request,h=th)=>lc('participant/add',h,x,devEnv);
 assert.equal((await add(request,otherHead)).status,403);
 assert.equal((await add({...request,actorMemberId:dev})).status,400);
 assert.equal((await add({...request,practiceVersion:p.version+1})).status,409);
 assert.equal((await add({...request,attendanceStatus:'attend',category:'duty'})).status,409);
 const beforeLedger=sql.prepare('SELECT * FROM ledger_rows WHERE practice_id=?').all(proxyId);
 assert.equal((await lc('participant/add',otherHead,request,registeredMode)).status,403);
 const created=await lc('participant/add',th,request,registeredMode);assert.equal(created.status,200,await created.clone().text());const proof=(await created.json()).data;
 assert.equal(proof.actorMemberId,dev);assert.equal(proof.participantId,receipt.memberId);assert.equal(proof.version,0);assert.equal(proof.autoAbsentOn,date);
 assert.deepEqual((await (await add()).json()).data,proof);
 assert.equal((await add({...request,memo:'違う内容'})).status,409);
 assert.equal((await add({...request,operationId:'OP-SYN-PROXY-DUPLICATE'})).status,409);
 assert.ok(!(await read(proxyId)).members.some(m=>m.memberId===receipt.memberId));
 assert.deepEqual({...sql.prepare('SELECT attending,category,version,registered_by_member_id FROM attendances WHERE practice_id=? AND participant_id=?').get(proxyId,receipt.memberId)},{attending:0,category:'member',version:0,registered_by_member_id:dev});
 assert.deepEqual(sql.prepare('SELECT * FROM ledger_rows WHERE practice_id=?').all(proxyId),beforeLedger);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM payments WHERE practice_id=?').get(proxyId).n,0);
 const stored=sql.prepare('SELECT operation,actor_member_id,target_id FROM operation_audit WHERE operation_id=?').get(newOp);assert.deepEqual({...stored},{operation:'attendance.proxy',actor_member_id:dev,target_id:proxyId+'|'+receipt.memberId});
 const lookup=await lc('participant/add-lookup',th,{operationId:newOp},devEnv);assert.equal(lookup.status,200);assert.deepEqual((await lookup.json()).data,{status:'committed',result:proof});assert.equal((await lc('participant/add-lookup',otherHead,{operationId:newOp},devEnv)).status,403);
 const {readAttendanceMine,submitAttendance,addProxyAttendance}=await import('../d1-staging/app-native/participation.mjs');
 const context={db:devEnv.APP_NATIVE_BFF_DB,verifiedLineSubject:target,body:{},now,auditHmacKey:devEnv.APP_NATIVE_AUDIT_HMAC_KEY};
 const answer=(await readAttendanceMine(context)).data.answers.find(a=>a.practiceId===proxyId);assert.equal(answer.attendanceStatus,'undecided');assert.equal(answer.reportedAt,proof.reportedAt);assert.equal(answer.version,0);assert.equal(answer.registered,true);
 const late={...context,verifiedLineSubject:sql.prepare('SELECT line_user_id FROM members WHERE member_id=?').get(dev).line_user_id,developerEnabled:true,now:new Date(date+'T00:00:00+09:00'),body:{...request,participantId:member2,operationId:'OP-SYN-PROXY-TODAY'}};
 await assert.rejects(()=>addProxyAttendance(late),e=>e.code==='invalid_input');
 const other={...request,participantId:member2,operationId:'OP-SYN-PROXY-ROLLBACK',attendanceStatus:'attend'};
 sql.exec("CREATE TRIGGER test_proxy_audit_fail BEFORE INSERT ON operation_audit WHEN NEW.operation='attendance.proxy' BEGIN SELECT RAISE(ABORT,'TEST'); END");
 try{assert.equal((await add(other)).status,503);assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM attendances WHERE practice_id=? AND participant_id=?').get(proxyId,member2).n,0);}finally{sql.exec('DROP TRIGGER test_proxy_audit_fail');}
 // A self answer and a new proxy answer contend for the same previously empty row.
 const race=await Promise.allSettled([add({...other,operationId:'OP-SYN-PROXY-RACE'}),submitAttendance({...context,verifiedLineSubject:noKanaTarget,body:{operationId:'OP-SYN-PROXY-SELF-RACE',practiceId:proxyId,attending:true,attendanceStatus:'attend',category:'student',memo:'本人回答',expectedVersion:null}})]);
 const successes=(race[0].status==='fulfilled'&&race[0].value.status===200?1:0)+(race[1].status==='fulfilled'&&race[1].value.ok===true?1:0);
 assert.equal(successes,1);assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM attendances WHERE practice_id=? AND participant_id=?').get(proxyId,member2).n,1);
 assert.deepEqual(sql.prepare('SELECT * FROM ledger_rows WHERE practice_id=?').all(proxyId),beforeLedger);
 const {runAttendanceAutoAbsent}=await import('../d1-staging/app-native/attendance-auto-absent.mjs');
 await runAttendanceAutoAbsent({db:devEnv.APP_NATIVE_BFF_DB,auditHmacKey:devEnv.APP_NATIVE_AUDIT_HMAC_KEY,now:new Date(date+'T00:00:01+09:00')});
 assert.ok(sql.prepare("SELECT 1 FROM operation_audit WHERE operation='attendance.auto_absent' AND json_extract(result_json,'$.sourceOperationId')=?").get(newOp));
 const onDate=(await readAttendanceMine({...context,now:new Date(date+'T00:00:01+09:00')})).data.answers.find(a=>a.practiceId===proxyId);assert.equal(onDate.attendanceStatus,'absent');
 const revised=await submitAttendance({...context,body:{operationId:'OP-SYN-PROXY-SELF-EDIT',practiceId:proxyId,attending:true,attendanceStatus:'attend',category:'member',memo:'本人修正',expectedVersion:0}});assert.equal(revised.data.version,1);
 console.log('Developer proxy attendance HTTP/SQLite: auth, eligible practice/kana, actor/target, create-only, replay, rollback/race, no finance mutation, undecided conversion and self edit PASS');
 }
 console.log('Developer manual member registration: role/identity/input, optional kana, no approval row, HMAC audit, duplicate/replay, rollback and lookup PASS');
 }
 const deniedVisitor=await lc('visitor/modify',otherHead,{operationId:'OP-SYN-DEV-DENIED',requestId:'VR-TEST-12345678',expectedVersion:0,action:'adminDelete'},devEnv);assert.equal(deniedVisitor.status,403);
 // Historical deletion receipts remain readable by the original authorized actor.
 {const body={operationId:'OP-SYN-DEV-RETIRED',requestId:'VR-TEST-12345678',expectedVersion:0,action:'adminDelete'};
  const retired=await lc('visitor/modify',th,body,devEnv);assert.equal(retired.status,403);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM operation_audit WHERE operation_id=?").get(body.operationId).n,0);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM visitor_decision_archive WHERE operation_id=?").get(body.operationId).n,0);
  const old={...body,operationId:'OP-SYN-DEV-HISTORICAL-DELETE'};
  const {appNativeHashRequest:hashRequest}=await import('../d1-staging/app-native/schedule-add.mjs');
  const hash=await hashRequest(devEnv.APP_NATIVE_AUDIT_HMAC_KEY,['visitor.modify',dev,old.requestId,undefined,undefined,old.action,old.expectedVersion,undefined,undefined,undefined,undefined,undefined]);
  const response={operationId:old.operationId,requestId:old.requestId,practiceId:'PR-HISTORICAL',participantId:'PV-HISTORICAL',status:'withdrawn',version:1};
  sql.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'visitor.modify',?,?,?,?)").run(old.operationId,dev,now.toISOString(),old.requestId,JSON.stringify({requestHash:hash,response}));
  const replay=await lc('visitor/modify',th,old,devEnv);assert.equal(replay.status,200,await replay.clone().text());assert.deepEqual((await replay.json()).data,response);
  assert.equal((await lc('visitor/modify',th,{...old,expectedVersion:1},devEnv)).status,409);
  assert.equal((await lc('visitor/modify',otherHead,old,devEnv)).status,403);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM operation_audit WHERE operation_id=?").get(old.operationId).n,1);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM visitor_decision_archive WHERE operation_id=?").get(old.operationId).n,0);
 }
 console.log('Native master passphrase candidate: fixed master, encrypted PIN reveal, fresh proof, no recovery reuse, shared lock and zero-admin recovery PASS (SQLite only)');
 now=originalNow;subject=originalSubject;liffSubject=originalLiffSubject;accessToken=originalAccess;
 console.log('Native long application session candidate: verified OIDC/LIFF, 7d idle, 30d absolute, re-exchange, account change/replay and transaction fence PASS (SQLite only)');
 }

 }

 sql.close();
 console.log('Native initial setup authenticated HTTP -> SQLite admin/opening + audit recovery, explicit zero, default-off and identity preparation PASS');
 console.log('App-native real HTTP boundary: official LINE request contract (mock provider), native SQL session CAS and schedule add/confirm/read/revoke PASS (SQLite only)');
})().catch(e=>{console.error(e);process.exitCode=1;});
