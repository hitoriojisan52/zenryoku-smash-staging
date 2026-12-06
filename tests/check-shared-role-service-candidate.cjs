'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite'),{pathToFileURL}=require('node:url');
const {buildPlan}=require('../scripts/app-native-production-schema.cjs');
const load=n=>import(pathToFileURL(path.resolve(__dirname,'../d1-staging/app-native',n)).href);
(async()=>{
 const {createSharedRoleServiceCandidate}=await load('shared-role-service-candidate.mjs'),{createCredential,verifyCredential}=await load('shared-role-credential-candidate.mjs');
 const db=new DatabaseSync(':memory:'),now=Math.floor(Date.now()/1000),scope='fictional-stage',key='c'.repeat(64),pepper='b'.repeat(64),pin='01020304',master='fictional-master-only';
 let ms=now*1000,failAudit=false,rpcCalls=0,afterVerify=null,forcedVerify=null;
 const nonceSeen=new Set(),clock=()=>ms;
 const oldFetch=global.fetch;global.fetch=async()=>{throw Error('OFFLINE_NETWORK_FORBIDDEN')};
 try{
  db.exec('PRAGMA foreign_keys=ON');for(const x of buildPlan().batch)db.prepare(x.sql).all(...x.params);
  for(const f of ['shared-role-state-candidate.sql','shared-role-config-candidate.sql','shared-role-last-admin-candidate.sql','shared-role-legacy-retirement-candidate.sql'])db.exec(fs.readFileSync(path.resolve(__dirname,'../d1-staging/app-native',f),'utf8'));
  function member(c,admin=0,active=1){const id='M-'+c,sub='U'+c.repeat(32);db.prepare('INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES(?,?,?,?,?,?)').run(id,'架空',sub,active,admin,'カクウ');return {source:'liff',memberBinding:id,sub,sh:c.repeat(64),bh:('1'+c).repeat(32)}}
  const owner=member('a',1);
  const at=new Date(now*1000).toISOString();
  db.prepare("INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready',?,1,'ADMIN-TEST',?)").run(owner.memberBinding,at);
  db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('ADMIN-TEST','setup.admin',?,?,'app','{}')").run(owner.memberBinding,at);
  db.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES('OPEN-TEST','2026-12-05','初期残高',0,0,0,'opening','confirmed',1,?)").run(owner.memberBinding);
  db.prepare("UPDATE app_setup_state SET state='ready',opening_row_id='OPEN-TEST',generation=2,operation_id='OPEN-OP',updated_at=? WHERE singleton_key='app'").run(at);
  db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('OPEN-OP','setup.opening',?,?,'OPEN-TEST','{}')").run(owner.memberBinding,at);
  const other=member('b'),third=member('c'),inactive=member('d',0,0),admin=member('e',1);
  for(const s of [owner,other,third,inactive,admin]){
   const ch='2'+s.sh.slice(1),access='3'+s.sh.slice(1);
   db.prepare('INSERT INTO app_auth_browsers(browser_hash,expires_at) VALUES(?,?)').run(s.bh,now+3600);
   db.prepare('INSERT INTO app_liff_challenges(challenge_hash,browser_hash,expires_at,claimed_at,completed_at) VALUES(?,?,?,?,?)').run(ch,s.bh,now+300,now-2,now-1);
   db.prepare('INSERT INTO app_liff_sessions(session_hash,challenge_hash,browser_hash,access_hash,subject_ciphertext,csrf_hash,expires_at,member_binding) VALUES(?,?,?,?,?,?,?,?)').run(s.sh,ch,s.bh,access,'fictional-cipher','f'.repeat(64),now+3600,s.memberBinding);
  }
  const dbAdapter={prepare(sql){const make=args=>({sql,args,bind:(...a)=>make(a),first:async()=>db.prepare(sql).get(...args)??null,all:async()=>({success:true,results:db.prepare(sql).all(...args)})});return make([])},async batch(ss){db.exec('BEGIN');try{const out=ss.map(({sql,args})=>{if(failAudit&&sql.includes('INSERT INTO operation_audit'))throw Error('fixture audit failure');const st=db.prepare(sql);return {success:true,results:st.columns().length?st.all(...args):(st.run(...args),[])}});db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e}}};
  const verifier={async derive(v){rpcCalls++;const {actor,nonce,expiresAt,...args}=v;if(nonceSeen.has(nonce))return {state:'duplicate'};nonceSeen.add(nonce);return {state:'derived',record:await createCredential({...args,scope,pepper})}},async verify(v){rpcCalls++;if(forcedVerify){const f=forcedVerify;forcedVerify=null;return {state:f}}const {actor,nonce,expiresAt,...args}=v;if(nonceSeen.has(nonce))return {state:'duplicate'};nonceSeen.add(nonce);const ok=await verifyCredential({...args,scope,pepper});if(afterVerify){const fn=afterVerify;afterVerify=null;await fn()}return ok?{state:'verified',version:v.version}:{state:'rejected'}}};
  // Actual AES-GCM with fictional fixture key; equivalent to the BFF format.
  const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true}),aes=await crypto.subtle.importKey('raw',Buffer.from('de'.repeat(32),'hex'),'AES-GCM',false,['encrypt','decrypt']);
  const seal=async(v,aad)=>{const iv=crypto.getRandomValues(new Uint8Array(12)),ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(aad)},aes,enc.encode(v));return {iv:Buffer.from(iv).toString('base64url'),ciphertext:Buffer.from(ciphertext).toString('base64url')}};
  const unseal=async(iv,c,aad)=>dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:Buffer.from(iv,'base64url'),additionalData:enc.encode(aad)},aes,Buffer.from(c,'base64url')));
  const authority=await load('developer-authority.mjs'),role=await load('effective-role.mjs');
  const sharedDb={...dbAdapter,sharedAuthorityEnabled:true};
  const hasDeveloper=s=>authority.developerAuthorized(sharedDb,s.sub,s.memberBinding);
  const hasDuty=s=>db.prepare('SELECT '+role.effectiveDutySqlForDb(sharedDb)+' AS ok FROM members m WHERE m.member_id=?').get(s.memberBinding).ok===1;
  // Isolate the shared-mode readiness predicate from existing fixture rows:
  // a valid team membership is not a fallback authority in a mixed or
  // unconfigured shared mode. Legacy mode remains unchanged.
  const dutyDb=new DatabaseSync(':memory:');
  try{
   dutyDb.exec("CREATE TABLE members(member_id TEXT); INSERT INTO members VALUES('M-fixture'); CREATE TABLE team_memberships(member_id TEXT,team_id TEXT,active INTEGER); INSERT INTO team_memberships VALUES('M-fixture','T-fixture',1); CREATE TABLE duty_teams(team_id TEXT,active INTEGER); INSERT INTO duty_teams VALUES('T-fixture',1); CREATE TABLE app_shared_role_state(member_id TEXT,duty_override INTEGER,role_version INTEGER DEFAULT 1); CREATE TABLE app_shared_role_config(singleton_key TEXT); CREATE TABLE app_developer_accounts(member_id TEXT,role_version INTEGER DEFAULT 0); CREATE TABLE app_shared_role_demotion_witness(member_id TEXT); CREATE TABLE app_shared_role_legacy_witness(member_id TEXT); CREATE TABLE app_shared_role_legacy_retirement(singleton_key TEXT,account_count INTEGER);");
   const duty=mode=>dutyDb.prepare('SELECT '+role.effectiveDutySql(mode)+' AS ok FROM members m').get().ok;
   assert.equal(duty(false),1);assert.equal(duty('shared'),0);
   dutyDb.exec("INSERT INTO app_shared_role_config VALUES('shared-role')");
   assert.equal(duty('shared'),1);
   dutyDb.exec("INSERT INTO app_shared_role_state(member_id,duty_override) VALUES('M-fixture',0)");
   assert.equal(duty('shared'),0);
   dutyDb.exec("UPDATE app_shared_role_state SET duty_override=1; INSERT INTO app_developer_accounts(member_id) VALUES('M-fixture')");
   assert.equal(duty('shared'),0);assert.equal(duty(false),1);
   dutyDb.exec("DELETE FROM app_developer_accounts; INSERT INTO app_shared_role_demotion_witness VALUES('M-fixture')");
   assert.equal(duty('shared'),0);
   dutyDb.exec("DELETE FROM app_shared_role_demotion_witness");
   assert.equal(duty('shared'),1);
  }finally{dutyDb.close()}
  const svc=s=>createSharedRoleServiceCandidate({db:dbAdapter,session:s,clock,key,scope,verifier,seal,unseal,notificationEnabled:true});
  const reject=(f,code)=>assert.rejects(f,e=>e.code===code);
  const setup={pin,confirm:pin,master};
  assert.deepEqual(await svc(owner).status(),{configured:false,role:'admin',setupAvailable:true,proofExpiresAt:now+300,pinChangeState:'idle'});
  await reject(()=>svc(other).setup(setup),'forbidden');await reject(()=>svc(admin).setup(setup),'forbidden');
  await reject(()=>svc(inactive).status(),'forbidden');await reject(()=>svc({...other,source:'oidc'}).status(),'forbidden');await reject(()=>svc({...other,sub:third.sub}).status(),'forbidden');
  await reject(()=>svc(other).begin({to:'developer'}),'forbidden');assert.equal(rpcCalls,0);
  assert.equal(await hasDeveloper(owner),false);assert.equal(await hasDeveloper(other),false);
  failAudit=true;await reject(()=>svc(owner).setup(setup),'result_unknown');failAudit=false;assert.equal(db.prepare('SELECT COUNT(*) AS n FROM app_shared_role_config').get().n,0);
  assert.deepEqual(await svc(owner).setup(setup),{configured:true});await reject(()=>svc(owner).setup(setup),'forbidden');
  assert.equal((await svc(owner).status()).role,'admin');
  // Exercise actual existing BFF cookie, CSRF, origin, encrypted subject
  // and transaction-fence primitives over the same fictional SQLite DB.
  // The candidate endpoint is not mounted in the ordinary router.
  const {handleSharedRoleBffCandidate,handleAppNativeBff}=await load('auth-bff.mjs');
  const rawToken=()=>Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
  const digest=async v=>Buffer.from(await crypto.subtle.digest('SHA-256',enc.encode(v))).toString('hex');
  const rawS=rawToken(),rawB=rawToken(),httpSh=await digest(rawS),httpBh=await digest(rawB),httpCh=await digest(rawToken()),httpAccess=await digest(rawToken());
  const csrf=Buffer.from(await crypto.subtle.digest('SHA-256',enc.encode('zs-app-csrf-v1:'+rawS))).toString('base64url');
  const subject=await seal(other.sub,'session:'+httpSh+':'+httpBh);
  db.prepare('INSERT INTO app_auth_browsers(browser_hash,expires_at) VALUES(?,?)').run(httpBh,now+3600);
  db.prepare('INSERT INTO app_liff_challenges(challenge_hash,browser_hash,expires_at,claimed_at,completed_at) VALUES(?,?,?,?,?)').run(httpCh,httpBh,now+300,now-2,now-1);
  db.prepare('INSERT INTO app_liff_sessions(session_hash,challenge_hash,browser_hash,access_hash,subject_ciphertext,csrf_hash,expires_at,member_binding) VALUES(?,?,?,?,?,?,?,?)').run(httpSh,httpCh,httpBh,httpAccess,subject.iv+'.'+subject.ciphertext,await digest(csrf),now+3600,other.memberBinding);
  const httpOrigin='https://fictional.example',httpEnv={APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BFF_DB:dbAdapter,APP_NATIVE_BFF_ORIGIN:httpOrigin,LINE_LOGIN_CHANNEL_ID:'1234567890',APP_NATIVE_LINE_CHANNEL_SECRET:'fictional-secret-only',APP_NATIVE_AUTH_KEY_HEX:'de'.repeat(32),APP_NATIVE_AUDIT_HMAC_KEY:key,APP_NATIVE_MEMBER_ENABLED:'true',APP_NATIVE_LIFF_ENABLED:'true',APP_NATIVE_LIFF_ID:'1234567890-Fictional',APP_NATIVE_BUSINESS_ENABLED:'true',APP_NATIVE_SHARED_ROLE_ENABLED:'true',SHARED_CREDENTIAL_SCOPE:scope,SHARED_ROLE_SERVICE_KEY:key,SHARED_CREDENTIAL_OBJECT:{idFromName(name){assert.equal(name,'shared-credential-v1:'+scope);return name},get(name){assert.equal(name,'shared-credential-v1:'+scope);return verifier}}};
  const httpHeaders={'origin':httpOrigin,'sec-fetch-site':'same-origin','x-zs-request':'1','x-csrf-token':csrf,'content-type':'application/json','cookie':'__Host-zs_app_browser='+rawB+'; __Host-zs_app_session='+rawS};
  const makeRequest=(route,body={},headers={},method='POST')=>new Request(httpOrigin+'/d1-app/v1/shared-role/'+route,{method,headers:{...httpHeaders,...headers},...(method==='POST'?{body:JSON.stringify(body)}:{})});
  const http=(route,body={},headers={},env=httpEnv,method='POST')=>handleSharedRoleBffCandidate(makeRequest(route,body,headers,method),env,{clock:()=>new Date(ms)});
  const error=async(p,status,code)=>{const r=await p;assert.equal(r.status,status);assert.equal((await r.json()).error,code);assert.equal(r.headers.get('cache-control'),'no-store')};
  const good=async p=>{const r=await p;assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');return (await r.json()).data};
  const beforeHttpRpc=rpcCalls;
  await error(http('status',{}, {},{...httpEnv,APP_NATIVE_SHARED_ROLE_ENABLED:'false'}),404,'not_found');
  await error(http('status',{}, {},{...httpEnv,APP_NATIVE_DEVELOPER_ENABLED:'true'}),503,'unavailable');
  await error(http('status',{}, {},httpEnv,'GET'),405,'method_not_allowed');
  await error(http('begin',{to:'developer'},{origin:'https://cross.example'}),403,'forbidden_origin');
  await error(http('begin',{to:'developer'},{'x-csrf-token':'invalid'}),403,'forbidden_csrf');
  await error(http('begin',{to:'developer'},{cookie:''}),401,'unauthorized');
  await error(http('begin',{to:'developer',memberId:owner.memberBinding}),400,'invalid_input');
  await error(http('setup',setup),403,'forbidden');
  await error(http('pin-status'),403,'forbidden');
  assert.equal(rpcCalls,beforeHttpRpc);
  assert.deepEqual(await good(handleAppNativeBff(makeRequest('status'),httpEnv,{clock:()=>new Date(ms)})),{configured:true,role:'member',setupAvailable:false,proofExpiresAt:now+300,pinChangeState:'idle'});
  assert.deepEqual(await good(http('status')),{configured:true,role:'member',setupAvailable:false,proofExpiresAt:now+300,pinChangeState:'idle'});
  const ordinaryReq=(route,method='GET',body)=>new Request(httpOrigin+'/d1-app/v1/'+route,{method,headers:httpHeaders,...(body===undefined?{}:{body:JSON.stringify(body)})});
  const ordinary=(route,env=httpEnv,method='GET',body)=>handleAppNativeBff(ordinaryReq(route,method,body),env,{clock:()=>new Date(ms)});
  const activeEnv={...httpEnv,APP_NATIVE_PARTICIPATION_ENABLED:'true',APP_NATIVE_COLLECTION_ENABLED:'true'};
  let normal=await good(ordinary('auth/session',activeEnv));assert.equal(normal.role,'member');assert.equal(normal.sharedRoleAvailable,true);assert.equal(normal.sharedRoleConfigured,true);assert.equal(normal.developerAvailable,false);assert.equal(normal.collectionAvailable,undefined);
  for(const oldPath of ['developer/enroll','developer/pin-change','developer/passphrase-status','developer/passphrase-change'])await error(ordinary(oldPath,httpEnv,'POST',{}),404,'not_found');
  await error(ordinary('auth/session',{...httpEnv,APP_NATIVE_DEVELOPER_ENABLED:'true'}),503,'unavailable');
  await error(ordinary('auth/session',{...httpEnv,SHARED_CREDENTIAL_OBJECT:undefined}),503,'unavailable');
  const rawCfg=db.prepare('SELECT * FROM app_shared_role_config').get();
  // Simulate an unconfigured environment without altering actual config data
  // or dropping immutable guards. Intercept only readiness lookup.
  const unconfiguredAdapter={...dbAdapter,prepare(sql){if(sql.startsWith('SELECT EXISTS(SELECT 1 FROM app_shared_role_config')&&sql.endsWith(' AS ok'))return {bind:()=>({first:async()=>({ok:0})})};return dbAdapter.prepare(sql)}};
  const unconfigured={...activeEnv,APP_NATIVE_BFF_DB:unconfiguredAdapter};
  const pendingSession=await good(ordinary('auth/session',unconfigured));assert.equal(pendingSession.sharedRoleConfigured,false);assert.equal(pendingSession.sharedRoleAvailable,true);assert.equal(pendingSession.admin,false);assert.equal(pendingSession.role,undefined);assert.equal(pendingSession.developerAvailable,undefined);assert.equal(pendingSession.collectionAvailable,undefined);
  await error(ordinary('member/manage/list',unconfigured,'POST',{}),503,'unavailable');
  const {handleAppNativeWorker}=await load('auth-bff.mjs');
  await error(handleAppNativeWorker(new Request(httpOrigin+'/d1-app/liff/live.html',{headers:httpHeaders}),unconfigured,{clock:()=>new Date(ms)}),503,'unavailable');
  assert.deepEqual(db.prepare('SELECT * FROM app_shared_role_config').get(),rawCfg);
  const page=await handleAppNativeWorker(new Request(httpOrigin+'/d1-app/liff/shared-role.html',{headers:httpHeaders}),activeEnv,{clock:()=>new Date(ms)});
  assert.equal(page.status,200);assert.match(page.headers.get('content-security-policy'),/form-action 'none'/);assert.equal(page.headers.get('cache-control'),'no-store');assert.match(await page.text(),/id="target"/);
  const preparedPage=await handleAppNativeWorker(new Request(httpOrigin+'/d1-app/liff/shared-role.html',{headers:httpHeaders}),unconfigured,{clock:()=>new Date(ms)});assert.equal(preparedPage.status,200);
  const off=await handleAppNativeWorker(new Request(httpOrigin+'/d1-app/liff/shared-role.html',{headers:httpHeaders}),{...activeEnv,APP_NATIVE_SHARED_ROLE_ENABLED:'false'},{clock:()=>new Date(ms)});assert.equal(off.status,404);
  const unauthenticatedPage=await handleAppNativeWorker(new Request(httpOrigin+'/d1-app/liff/shared-role.html'),activeEnv,{clock:()=>new Date(ms)});assert.equal(unauthenticatedPage.status,303);assert.equal(unauthenticatedPage.headers.get('location'),'/d1-app/liff/?entry=sharedRole');
  const closePage=await handleAppNativeWorker(new Request(httpOrigin+'/d1-app/liff/?entry=sharedRoleClose'),{...unconfigured,ZS_APP_STAGE_SCHEDULE_UI:'true'},{clock:()=>new Date(ms)});assert.equal(closePage.status,200);assert.match(await closePage.text(),/liff\.closeWindow/);
  const setupLaunch=await handleAppNativeWorker(new Request(httpOrigin+'/d1-app/liff/?entry=tournamentEntry'),{...unconfigured,ZS_APP_STAGE_SCHEDULE_UI:'true'},{clock:()=>new Date(ms)});assert.equal(setupLaunch.status,200);assert.match(await setupLaunch.text(),/if\(true\)\{location\.replace\("\/d1-app\/liff\/shared-role\.html"\)/);
  const invalidQuery=await handleAppNativeWorker(new Request(httpOrigin+'/d1-app/liff/shared-role.html?secret=fictional',{headers:httpHeaders}),activeEnv,{clock:()=>new Date(ms)});assert.equal(invalidQuery.status,404);


  db.prepare('UPDATE app_auth_browsers SET expires_at=? WHERE browser_hash=?').run(now+120,httpBh);
  assert.equal((await good(http('status'))).proofExpiresAt,now+120);
  db.prepare('UPDATE app_auth_browsers SET expires_at=? WHERE browser_hash=?').run(now+3600,httpBh);
  ms+=299000;assert.equal((await good(http('status'))).proofExpiresAt,now+300);ms+=1000;assert.equal((await good(ordinary('auth/session',activeEnv))).authenticated,true);await error(http('status'),403,'shared_role_reauth_required');await error(http('begin',{to:'developer'}),403,'shared_role_reauth_required');ms=now*1000;
  const httpDuty=await good(http('begin',{to:'duty'}));
  assert.deepEqual(await good(http('confirm',{...httpDuty,secret:pin})),{changed:true,role:'duty'});
  normal=await good(ordinary('auth/session',activeEnv));assert.equal(normal.role,'duty');assert.equal(normal.collectionAvailable,true);assert.equal(normal.developerAvailable,false);
  await error(http('confirm',{...httpDuty,secret:pin}),409,'conflict');
  assert.deepEqual(await good(http('confirm',{...await good(http('begin',{to:'member'})),secret:pin})),{changed:true,role:'member'});
  assert.equal(await hasDeveloper(other),false);assert.equal(hasDuty(other),false);
  normal=await good(ordinary('auth/session',activeEnv));assert.equal(normal.role,'member');assert.equal(normal.collectionAvailable,undefined);
  // Exercise a post-verification revoked session. No role change may commit.
  const httpRevoked=await good(http('begin',{to:'developer'}));
  afterVerify=()=>db.prepare('UPDATE app_liff_sessions SET revoked_at=? WHERE session_hash=?').run(now,httpSh);
  await error(http('confirm',{...httpRevoked,secret:pin}),503,'result_unknown');
  assert.equal(await hasDeveloper(other),false);
  db.prepare('UPDATE app_liff_sessions SET revoked_at=NULL WHERE session_hash=?').run(httpSh);
  console.log('GEN150 isolated HTTP candidate: cookie/CSRF/origin/LIFF freshness/fixed binding/transaction fence/route isolation PASS');
  const start=async(s,to,secret=pin)=>({...await svc(s).begin({to}),secret});
  const denials=()=>db.prepare("SELECT operation_id,actor_member_id,result_json FROM operation_audit WHERE operation='developer.shared_denied' ORDER BY rowid").all();
  let p=await start(other,'developer');
  await reject(()=>svc(third).confirm(p),'conflict');await reject(()=>svc(other).confirm({...p,request:{...p.request,to:'admin'}}),'conflict');assert.equal(denials().length,0);
  for(const [state,code] of [['person_locked','pin_locked'],['global_limited','pin_locked'],['invalid','forbidden'],['duplicate','conflict'],['expired','conflict'],['unavailable','result_unknown']]){forcedVerify=state;await reject(()=>svc(other).confirm(p),code);assert.equal(denials().length,0)}
  await reject(()=>svc(other).confirm({...p,secret:'01020305'}),'credential_mismatch');assert.equal(denials().length,1);assert.equal(denials()[0].actor_member_id,other.memberBinding);assert.deepEqual(JSON.parse(denials()[0].result_json).response,{action:'role',from:'member',to:'developer',version:2,reason:'credential'});assert.ok(!denials()[0].operation_id.includes(p.request.nonce));await reject(()=>svc(other).confirm(p),'conflict');assert.equal(denials().length,1);
  p=await start(other,'developer');failAudit=true;await reject(()=>svc(other).confirm({...p,secret:'01020305'}),'unavailable');failAudit=false;assert.equal(denials().length,1);assert.equal((await svc(other).status()).role,'member');
  p=await start(other,'developer');failAudit=true;await reject(()=>svc(other).confirm(p),'result_unknown');failAudit=false;assert.equal((await svc(other).status()).role,'member');
  assert.deepEqual(await svc(other).confirm(await start(other,'developer')),{changed:true,role:'developer'});
  assert.equal(await hasDeveloper(other),true);assert.equal(await authority.developerAuthorized(dbAdapter,other.sub,other.memberBinding),false);
  assert.equal(await authority.developerEnrollmentPending(sharedDb,other.sub,other.memberBinding),false);
  assert.equal(await authority.developerAuthorized(sharedDb,third.sub,other.memberBinding),false);
  assert.deepEqual(await authority.developerCapabilities(sharedDb,other.sub,other.memberBinding),{authorized:true,enrollmentPending:false});
  await sharedDb.batch([authority.developerFence(sharedDb,other.sub,other.memberBinding)]);
  await assert.rejects(()=>sharedDb.batch([authority.developerFence(sharedDb,third.sub,other.memberBinding)]));
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM app_developer_accounts').get().n,0);assert.equal(db.prepare('SELECT formal_admin FROM app_shared_role_state WHERE member_id=?').get(other.memberBinding).formal_admin,0);assert.equal(await svc(other).readPin().then(x=>x.current),pin);await reject(()=>svc(third).readPin(),'forbidden');
  const stale=await start(third,'developer',master);
  await reject(()=>svc(third).rotatePin({prepare:true}),'forbidden');
  await reject(()=>svc(other).rotatePin({next:'12345678',confirm:'12345678'}),'invalid_input');
  const badPrep=await svc(other).rotatePin({prepare:true});await reject(()=>svc(other).rotatePin({next:'12345678',confirm:'12345678',master:'incorrect-master',operationId:badPrep.operationId}),'credential_mismatch');assert.equal((await svc(other).status()).pinChangeState,'cancelled');assert.equal(denials().length,2);assert.equal(JSON.parse(denials()[1].result_json).response.action,'pin_change');
  const cancelledPrep=await svc(other).rotatePin({prepare:true}),pinPendingStatus=await good(http('status'));
  assert.equal(pinPendingStatus.pinChangeState,'pending');assert.equal((await svc(third).status()).pinChangeState,'idle');
  await reject(()=>svc(other).rotatePin({prepare:true}),'conflict');
  const beforeCancel=rpcCalls;
  const internalPin=JSON.parse(db.prepare("SELECT result_json FROM operation_audit WHERE actor_member_id=? AND operation='developer.shared_pin_prepare' ORDER BY rowid DESC LIMIT 1").get(other.memberBinding).result_json).response.operation;
  assert.match(internalPin,/^ZS-SRP-T-[a-f0-9]{64}$/);assert.match(pinPendingStatus.pinRecoveryId,/^SR-REC-[a-f0-9]{64}$/);assert.notEqual(pinPendingStatus.pinRecoveryId,internalPin);await reject(()=>svc(other).rotatePin({reconcile:internalPin}),'invalid_input');
  const inject=(id,kind,actorId=other.memberBinding,target=other.memberBinding)=>db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,'{}')").run(id,kind,actorId,at,target);
  assert.throws(()=>inject(internalPin,'member.manage.edit'),/SHARED_ROLE_PIN_AUDIT_NAMESPACE/);assert.throws(()=>inject('FICTIONAL-FAKE','developer.shared_pin_cancel'),/SHARED_ROLE_PIN_AUDIT_NAMESPACE/);assert.throws(()=>inject('ZS-SRP-T-'+'z'.repeat(64),'developer.shared_pin_cancel'),/SHARED_ROLE_PIN_AUDIT_NAMESPACE/);assert.throws(()=>inject('ZS-SRP-T-'+'a'.repeat(64),'developer.shared_pin_cancel',other.memberBinding,third.memberBinding),/SHARED_ROLE_PIN_AUDIT_NAMESPACE/);assert.throws(()=>db.prepare("UPDATE operation_audit SET operation_id=? WHERE operation_id='ADMIN-TEST'").run(internalPin),/SHARED_ROLE_PIN_AUDIT_NAMESPACE/);
  console.log('GEN207 recovery HMAC separated from protected internal audit namespace PASS');
  assert.equal((await svc(other).rotatePin({reconcile:pinPendingStatus.pinRecoveryId})).pinChangeState,'cancelled');
  await reject(()=>svc(other).rotatePin({next:'12345678',confirm:'12345678',master,operationId:cancelledPrep.operationId}),'conflict');assert.equal(rpcCalls,beforeCancel);
  const racing=await svc(other).rotatePin({prepare:true}),raceBody={next:'12345678',confirm:'12345678',master,operationId:racing.operationId};
  const racePending=await good(http('status'));
  assert.equal(racePending.pinChangeState,'pending');assert.equal((await svc(third).status()).pinChangeState,'idle');
  afterVerify=async()=>{
   const calls=rpcCalls;await reject(()=>svc(other).rotatePin(raceBody),'result_unknown');assert.equal(rpcCalls,calls);
   assert.equal((await good(http('pin-change',{reconcile:racePending.pinRecoveryId}))).pinChangeState,'cancelled');
  };
  await reject(()=>svc(other).rotatePin(raceBody),'result_unknown');
  assert.equal((await good(http('status'))).pinChangeState,'cancelled');assert.equal((await svc(other).readPin()).current,pin);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM operation_audit WHERE operation='developer.shared_pin_change'").get().n,0);
  console.log('GEN206 actual SQLite: new verified session, durable preparation, duplicate claim before verifier, atomic cancel beats late commit PASS');
  const prepared=await svc(other).rotatePin({prepare:true}),pinBody={next:'12345678',confirm:'12345678',master,operationId:prepared.operationId};
  assert.equal((await svc(other).status()).pinChangeState,'pending');
  assert.equal((await svc(other).rotatePin(pinBody)).version,2);
  const pinReceipt=await good(http('status'));assert.equal(pinReceipt.pinChangeState,'committed');assert.equal(pinReceipt.pinChangeVersion,2);assert.equal((await svc(third).status()).pinChangeState,'idle');
  const beforeDuplicate=rpcCalls;await reject(()=>svc(other).rotatePin(pinBody),'conflict');assert.equal(rpcCalls,beforeDuplicate);
  assert.ok(!JSON.stringify(pinReceipt).includes('12345678'));await reject(()=>svc(third).confirm(stale),'conflict');
  await reject(async()=>svc(third).confirm(await start(third,'developer',pin)),'credential_mismatch');
  assert.equal((await svc(third).confirm(await start(third,'developer',master))).role,'developer');
  const prior=await start(other,'duty','12345678');
  assert.equal((await svc(other).confirm(prior)).role,'duty');await reject(()=>svc(other).confirm(prior),'conflict');
  assert.equal(await hasDeveloper(other),false);assert.equal(hasDuty(other),true);await assert.rejects(()=>sharedDb.batch([authority.developerFence(sharedDb,other.sub,other.memberBinding)]));
  assert.equal((await svc(other).confirm(await start(other,'member',master))).role,'member');assert.equal(hasDuty(other),false);
  assert.equal((await svc(other).confirm(await start(other,'admin',master))).role,'admin');
  const expired=await start(other,'developer',master);ms+=180001;await reject(()=>svc(other).confirm(expired),'conflict');ms=now*1000;
  const revoke=await start(other,'developer',master);afterVerify=()=>db.prepare('UPDATE app_liff_sessions SET revoked_at=? WHERE session_hash=?').run(now,other.sh);
  await reject(()=>svc(other).confirm(revoke),'result_unknown');assert.equal(db.prepare('SELECT is_admin FROM members WHERE member_id=?').get(other.memberBinding).is_admin,1);db.prepare('UPDATE app_liff_sessions SET revoked_at=NULL WHERE session_hash=?').run(other.sh);
  // Ordinary admin demotions work. Last-admin exception is limited to
  // master-authenticated self-change, rollback and recovery are tested.
  for(const s of [third,other,admin])assert.equal((await svc(s).confirm(await start(s,'member',master))).role,'member');
  const countAdmins=()=>db.prepare('SELECT COUNT(*) AS n FROM members WHERE active=1 AND is_admin=1').get().n;
  const witnesses=()=>db.prepare('SELECT COUNT(*) AS n FROM app_shared_role_demotion_witness').get().n;
  assert.equal(countAdmins(),1);assert.equal(witnesses(),0);
  assert.throws(()=>db.prepare('UPDATE members SET is_admin=0 WHERE member_id=?').run(owner.memberBinding),/P39_LAST_ADMIN_PROTECTED/);
  assert.throws(()=>db.prepare('UPDATE members SET active=0 WHERE member_id=?').run(owner.memberBinding),/P39_LAST_ADMIN_PROTECTED/);
  assert.throws(()=>db.prepare('DELETE FROM members WHERE member_id=?').run(owner.memberBinding),/P39_LAST_ADMIN_PROTECTED|MEMBER_DELETE_GUARD/);
  await reject(async()=>svc(owner).confirm(await start(owner,'member','12345678')),'last_admin');assert.equal(JSON.parse(denials().at(-1).result_json).response.reason,'last_admin');
  await reject(async()=>svc(owner).confirm(await start(owner,'member','incorrect-master')),'credential_mismatch');
  const drop=await start(owner,'member',master);
  failAudit=true;await reject(()=>svc(owner).confirm(drop),'result_unknown');failAudit=false;
  assert.equal(countAdmins(),1);assert.equal(witnesses(),0);assert.equal((await svc(owner).status()).role,'admin');
  const success=await start(owner,'member',master);
  assert.equal((await svc(owner).confirm(success)).role,'member');
  assert.equal(countAdmins(),0);assert.equal(witnesses(),0);
  await reject(()=>svc(owner).confirm(success),'conflict');
  await reject(()=>svc(owner).rotatePin({prepare:true}),'forbidden');
  // The same active member can recover through the ordinary authorized path,
  // without any developer reservation or external operation.
  assert.equal((await svc(owner).confirm(await start(owner,'developer',master))).role,'developer');
  assert.equal(countAdmins(),1);
  assert.equal((await svc(owner).confirm(await start(owner,'duty',master))).role,'duty');assert.equal(countAdmins(),0);assert.equal(witnesses(),0);
  assert.equal((await svc(owner).confirm(await start(owner,'admin',master))).role,'admin');assert.equal(countAdmins(),1);
  assert.throws(()=>db.prepare('UPDATE members SET is_admin=0 WHERE member_id=?').run(owner.memberBinding),/P39_LAST_ADMIN_PROTECTED/);
  // Real shared-mode MySmash pool and formal member management paths.
  const formal=id=>db.prepare('SELECT COALESCE(r.formal_admin,m.is_admin) AS formal FROM members m LEFT JOIN app_shared_role_state r ON r.member_id=m.member_id WHERE m.member_id=?').get(id).formal;
  assert.equal(formal(owner.memberBinding),1);assert.equal(formal(admin.memberBinding),1);assert.equal(formal(other.memberBinding),0);assert.equal(formal(third.memberBinding),0);
  const store=await load('my-smash-store.mjs'),mw=await load('member-write.mjs'),auditApi=await load('developer-audit.mjs');
  const formalCount=()=>db.prepare('SELECT '+store.mySmashRoleQueries(sharedDb).formalCount+' AS n').get().n;
  const urPool=()=>db.prepare('SELECT card_id FROM ('+store.mySmashRoleQueries(sharedDb).poolQuery+") WHERE rarity='UR' ORDER BY card_id").all().map(x=>x.card_id);
  for(const s of [owner,admin,other,third]){db.prepare("INSERT INTO app_smash_profiles VALUES(?,'accepted',1,0,'架空','sample-01',1)").run(s.memberBinding);db.prepare("INSERT INTO app_smash_cards(card_id,rarity,owner_member_id,enabled) VALUES(?,'UR',?,1)").run('UR-'+s.memberBinding,s.memberBinding);}
  assert.equal(formalCount(),2);assert.deepEqual(urPool(),['UR-M-a','UR-M-e']);
  const appointment=async (target,from,to,op)=>mw.memberChange('role')({db:sharedDb,verifiedLineSubject:owner.sub,body:{memberId:target.memberBinding,expectedRole:from,role:to,operationId:op},auditHmacKey:key,now:new Date(ms),developerEnabled:true});
  await appointment(other,'member','admin','FICTIONAL-APPOINT-1');assert.equal(formal(other.memberBinding),1);assert.deepEqual(urPool(),['UR-M-a','UR-M-b','UR-M-e']);
  await appointment(other,'admin','duty','FICTIONAL-APPOINT-2');assert.equal(formal(other.memberBinding),0);assert.equal(hasDuty(other),true);assert.deepEqual(urPool(),['UR-M-a','UR-M-e']);
  assert.equal((await svc(third).confirm(await start(third,'developer',master))).role,'developer');assert.equal(formalCount(),2);assert.deepEqual(urPool(),['UR-M-a','UR-M-e']);
  // Verify actual admin read path and managed-card access, not just the SQL fragments.
  const smashAdmin=await load('my-smash-admin.mjs'),managed=await load('my-smash-managed-card.mjs'),init=await load('my-smash-member-init.mjs');
  const adminView=await smashAdmin.readMySmashAdmin({db:sharedDb,session:third,body:{},mySmashManagedEnabled:true});
  assert.equal(adminView.members.find(x=>x.memberId===third.memberBinding).developer,true);
  assert.equal(adminView.members.find(x=>x.memberId===third.memberBinding).formal,false);
  assert.equal(adminView.members.find(x=>x.memberId===owner.memberBinding).formal,true);
  await assert.rejects(()=>smashAdmin.readMySmashAdmin({db:sharedDb,session:other,body:{}}));
  const pending=db.prepare(init.autoMemberPendingSqlForDb(sharedDb)).all(new Date(ms).toISOString());
  assert.equal(pending.find(x=>x.member_id===third.memberBinding).ur,0);
  assert.equal(pending.find(x=>x.member_id===owner.memberBinding).ur,1);
  const cards=await managed.readManagedCard({db:sharedDb,session:third,body:{mode:'all'},auditHmacKey:key});assert.ok(Array.isArray(cards.cards));
  await assert.rejects(()=>managed.readManagedCard({db:sharedDb,session:third,body:{mode:'ur'},auditHmacKey:key}),e=>e.code==='forbidden');
  await assert.rejects(()=>managed.readManagedCard({db:sharedDb,session:other,body:{mode:'all'},auditHmacKey:key}));
  // Existing menu discovery and group-setting authorization in an entirely
  // fictional database. No LINE calls, group registration or message sends.
  const menus=await load('rich-menu.mjs'),smashRead=await load('my-smash-read.mjs'),notice=await load('notification-group-binding.mjs');
  assert.equal(await menus.desiredMenu(sharedDb,third.sub),'admin');
  assert.equal(await menus.desiredMenu(sharedDb,other.sub),'manager');
  assert.equal(await menus.desiredMenu(sharedDb,inactive.sub),'registration');
  assert.equal(await menus.desiredMenu(sharedDb,'U'+'9'.repeat(32)),'registration');
  assert.equal(await smashRead.mayDiscoverMySmash(sharedDb,third.sub),true);
  assert.equal(await smashRead.mayDiscoverMySmash(sharedDb,other.sub),false);
  assert.equal(await smashRead.mayDiscoverMySmash(dbAdapter,third.sub),false);
  // Exercise the actual fixed N/R catalog planner's read-only authority
  // statement. Do not apply any catalog writes.
  const nr=await load('my-smash-nr-catalog-v2.mjs'),refresh=await load('my-smash-nr-catalog-refresh-candidate.mjs');
  const nrRows=nr.NR_CATALOG.filter(x=>x.legacyCardId).map(x=>({cardId:x.cardId,rarity:x.rarity,name:'fictional '+x.cardId,artKey:'old-'+x.cardId,enabled:true}));
  const assets=nr.NR_CATALOG.map((x,i)=>({artKey:x.artKey,sha256:(i+1).toString(16).padStart(64,'0'),bytes:100,width:320,height:320}));
  const authorityPlan=s=>refresh.buildNrCatalogRefreshStatements({rows:nrRows,verifiedAssets:assets,adminVersion:1,drawVersion:1,operationId:'fictional-nr-refresh',actorMemberId:s.memberBinding,requestHash:key,at:new Date(ms).toISOString(),authorityDb:sharedDb}).statements[1];
  const pAllowed=authorityPlan(third),pDenied=authorityPlan(other);
  assert.equal(db.prepare(pAllowed.sql).get(...pAllowed.params).authorized,1);
  assert.throws(()=>db.prepare(pDenied.sql).get(...pDenied.params));
  // Group setting guard in the existing approved scope, without invoking
  // any external provider. No actual group ID, token, message or secret.
  const groupEnv={APP_NATIVE_NOTIFICATION_ENABLED:'true',APP_NATIVE_NOTIFICATION_FOLLOW_SEND_ENABLED:'true',ZS_APP_STAGE_MEMBER_ENABLED:'true',ZS_APP_STAGE_CRON_ENABLED:'true',ZS_APP_STAGE_SETUP_ONLY:'true',ZS_APP_STAGE_AUTH_ONLY:'true',APP_NATIVE_BUSINESS_ENABLED:'false',LINE_LOGIN_CHANNEL_ID:'2012771887',APP_NATIVE_MESSAGING_CHANNEL_ID:'2012782629',APP_NATIVE_LIFF_ID:'2012771887-50YzlwL5',APP_NATIVE_AUDIT_HMAC_KEY:key};
  const groupBefore=await notice.readGroupConfig(sharedDb,groupEnv);
  const body={name:'架空グループ',operationId:'FICTIONAL-GROUP-NAME',expectedVersion:groupBefore.version};
  await assert.rejects(()=>notice.changeGroupConfig({db:sharedDb,env:groupEnv,subject:other.sub,actor:other.memberBinding,body,now:new Date(ms)}),e=>e.code==='forbidden');
  const groupAfter=await notice.changeGroupConfig({db:sharedDb,env:groupEnv,subject:third.sub,actor:third.memberBinding,body,now:new Date(ms)});
  assert.equal(groupAfter.name,body.name);assert.equal(groupAfter.enabled,false);assert.equal(groupAfter.registered,false);
  await assert.rejects(()=>notice.changeGroupConfig({db:sharedDb,env:groupEnv,subject:other.sub,actor:third.memberBinding,body,now:new Date(ms)}),e=>e.code==='forbidden');
  const sharedOps=db.prepare("SELECT operation,COUNT(*) AS n FROM operation_audit WHERE operation IN ('developer.shared_setup','developer.shared_role','developer.shared_pin_change') GROUP BY operation ORDER BY operation").all();
  assert.deepEqual(sharedOps.map(x=>x.operation),['developer.shared_pin_change','developer.shared_role','developer.shared_setup']);
  assert.equal(sharedOps[0].n,1);assert.ok(sharedOps[1].n>=2);assert.equal(sharedOps[2].n,1);
  const history=await auditApi.readAuditHistory({db:sharedDb,verifiedLineSubject:third.sub,body:{memberId:owner.memberBinding,period:'all',group:'developer',before:null},developerEnabled:true,now:new Date(ms)});
  assert.ok(history.data.entries.some(x=>x.label==='共通パスフレーズ初回設定'));assert.ok(history.data.entries.some(x=>x.label==='自身の権限切替'&&x.details.some(v=>v.includes(' → '))));
  assert.ok(history.data.entries.some(x=>x.label==='共通権限操作の拒否'&&x.details.includes('最後の管理者保護')));assert.ok(!JSON.stringify(history).includes(master));
  assert.throws(()=>db.prepare("UPDATE operation_audit SET result_json='{}' WHERE operation='developer.shared_denied'").run(),/SHARED_ROLE_AUDIT_IMMUTABLE/);
  assert.throws(()=>db.prepare("DELETE FROM operation_audit WHERE operation='developer.shared_denied'").run(),/SHARED_ROLE_AUDIT_IMMUTABLE/);
  assert.throws(()=>db.prepare("DELETE FROM operation_audit WHERE operation='developer.shared_role'").run(),/SHARED_ROLE_AUDIT_IMMUTABLE/);
  assert.throws(()=>db.prepare("UPDATE app_shared_role_config SET master_record='{}',pin_version=3").run(),/SHARED_ROLE_CONFIG_IMMUTABLE|CHECK/);
  assert.throws(()=>db.prepare("DELETE FROM operation_audit WHERE operation='developer.shared_pin_prepare'").run(),/SHARED_ROLE_AUDIT_IMMUTABLE/);const audit=JSON.stringify(db.prepare('SELECT result_json FROM operation_audit').all());for(const secret of [pin,master,'12345678',pepper,'01020305','incorrect-master'])assert.ok(!audit.includes(secret));
  db.prepare('INSERT INTO app_developer_accounts(member_id,phrase_hash,elevated,role_version) VALUES(?,?,1,1)').run(owner.memberBinding,'f'.repeat(64));await reject(()=>svc(owner).status(),'forbidden');assert.equal(await hasDeveloper(owner),false);
  assert.equal(db.prepare('SELECT balance_yen FROM ledger_rows').get().balance_yen,0);
  console.log('GEN145 offline SQLite: GEN144 cases + real AES-GCM, master-only final-admin self-demotion/zero-admin recovery, direct demotion/withdrawal refusal, witness consumption/rollback, master-required rotation PASS');
 }finally{global.fetch=oldFetch;db.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
