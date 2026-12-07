'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{pathToFileURL}=require('node:url'),{createHash}=require('node:crypto'),{DatabaseSync}=require('node:sqlite');
const {spec,initialDeveloperPlan}=require('../scripts/app-native-production-target.cjs');
const {prepareDeveloperSources}=require('../scripts/app-native-production-developer.cjs');
const {buildPlan}=require('../scripts/app-native-production-schema.cjs');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const input={revision:'a'.repeat(40),accountId:'b'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',origin:spec.origin,loginChannelId:'9000000001',messagingChannelId:'9000000002',fullLiffId:'9000000001-AbCd1234',receiptDeploymentId:'fixture-production-gas-deployment',receiptFolderId:'fixture-production-folder',protected:{accountIds:['c'.repeat(32)],databaseIds:['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],origins:['https://zenryoku-smash-app-native-business-stage.fictional.workers.dev'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:['2012771887-50YzlwL5'],receiptDeploymentIds:['fixture-protected-gas-deployment'],receiptFolderIds:['fixture-protected-folder']}};
(async()=>{
 const g=prepareDeveloperSources(input,read),dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-dev-enrollment-')),db=new DatabaseSync(':memory:');
 const oldFetch=global.fetch;global.fetch=async()=>{throw Error('EXTERNAL_FETCH_FORBIDDEN')};
 try{
  for(const x of buildPlan().batch)db.prepare(x.sql).all(...x.params);
  fs.cpSync(path.join(root,'d1-staging'),path.join(dir,'d1-staging'),{recursive:true});
  const base=path.join(dir,'d1-staging/app-native');
  assert.match(g.runtimeIdentity,/const NORMAL_TARGET=Object\.freeze\(/);
  fs.writeFileSync(path.join(base,'production-developer-auth.generated.mjs'),g.auth);
  fs.writeFileSync(path.join(base,'production-developer-entry.generated.mjs'),g.worker);
  for(const [p,s] of Object.entries({'production-rich-menu-tabs.generated.mjs':g.tabs,'production-rich-menu.generated.mjs':g.menus,'production-line-messaging.generated.mjs':g.messaging,'member-last-access.mjs':g.lastAccess,'runtime-identity.mjs':g.runtimeIdentity}))fs.writeFileSync(path.join(base,p),s);
  const mod=await import(pathToFileURL(path.join(base,'production-developer-entry.generated.mjs')).href);
  const normal=await import(pathToFileURL(path.join(base,'production-developer-bootstrap.mjs')).href);
  const subject='U'+'a'.repeat(32),other='U'+'b'.repeat(32),ownerHash=createHash('sha256').update(subject).digest('hex'),id='M-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const proofSql=initialDeveloperPlan({subject,ownerHash,memberId:id,sessionHash:'a'.repeat(64),browserHash:'b'.repeat(64),now:1000});
  assert.equal(normal.reservationSql,proofSql[0].sql);
  const now=Math.floor(Date.now()/1000)*1000;let ms=now,reads=0,writes=0,network=0,rate=true,failAudit=false;
  const clock=()=>new Date(ms),at=Math.floor(now/1000);
  db.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES(?,?,?,1,1,?)").run(id,'架空',subject,'カクウ');
  db.prepare("INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready',?,1,?,?)").run(id,'ADMIN-TEST','2026-12-05T10:00:00Z');
  db.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES('OPEN-TEST','2026-12-05','初期残高',0,0,0,'opening','confirmed',1,?)").run(id);
  db.prepare("UPDATE app_setup_state SET state='ready',opening_row_id='OPEN-TEST',generation=2,operation_id='OPEN-OP',updated_at='2026-12-05T10:01:00Z' WHERE singleton_key='app'").run();
  const adapter={prepare(sql){const make=args=>({bind:(...a)=>make(a),async first(){reads++;return db.prepare(sql).get(...args)??null},async run(){return exec(sql,args)},sql,args});return make([])},async batch(ss){db.exec('BEGIN');try{const out=ss.map(s=>exec(s.sql,s.args));db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e}}};
  function exec(sql,args){
   if(/^\s*SELECT\b/i.test(sql)){reads++;return {success:true,results:db.prepare(sql).all(...args),meta:{changes:0}}}
   writes++;if(failAudit&&sql.includes("INSERT INTO operation_audit"))throw Error('injected audit failure');
   const r=db.prepare(sql).run(...args);return {success:true,results:[],meta:{changes:Number(r.changes)}};
  }
  const env={APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'true',APP_NATIVE_SETUP_ENABLED:'false',APP_NATIVE_BFF_ORIGIN:input.origin,ZS_APP_PRODUCTION_REVISION:input.revision,APP_NATIVE_BFF_DB:adapter,LINE_LOGIN_CHANNEL_ID:input.loginChannelId,APP_NATIVE_LINE_CHANNEL_SECRET:'l'.repeat(32),APP_NATIVE_AUTH_KEY_HEX:'a'.repeat(64),APP_NATIVE_AUDIT_HMAC_KEY:'b'.repeat(64),APP_NATIVE_LIFF_ENABLED:'true',APP_NATIVE_LIFF_ID:input.fullLiffId,APP_NATIVE_DEVELOPER_ENABLED:'true',APP_NATIVE_DEVELOPER_PIN_ENABLED:'true',APP_NATIVE_DEVELOPER_MASTER_ENABLED:'true',APP_NATIVE_LONG_SESSION_ENABLED:'true',ZS_APP_PRODUCTION_RELEASE_ENABLED:'false',ZS_APP_PROD_DEV_ENROLLMENT_ENABLED:'true',ZS_APP_PROD_DEV_FROM:new Date(now-60000).toISOString(),ZS_APP_PROD_DEV_UNTIL:new Date(now+600000).toISOString(),PHASE39_BOOTSTRAP_SUB_SHA256:ownerHash,ZS_APP_PROD_DEV_RATE:{limit:async()=>({success:rate})}};
  let lineSubject=subject;
  const fetchImpl=async(url,o)=>{network++;assert.ok(String(url).startsWith('https://api.line.me/'));assert.equal(o.redirect,'manual');const payload=String(url).endsWith('/profile')?{userId:lineSubject}:o.method==='POST'?{iss:'https://access.line.me',aud:input.loginChannelId,sub:lineSubject,iat:at-1,exp:at+900}:{client_id:input.loginChannelId,expires_in:900,scope:'profile'};return new Response(JSON.stringify(payload),{status:200})};
  const opts={clock,fetchImpl},prefix=normal.enrollmentPrefix;
  let cookies={},csrf='';
  const call=async(route,body={},patch={},e=env,method='POST')=>{
   const p=route.startsWith('/')?route:prefix+route;
   const headers={origin:input.origin,'x-zs-request':'1','content-type':'application/json','sec-fetch-site':'same-origin',cookie:Object.entries(cookies).map(([k,v])=>k+'='+v).join('; '),...(csrf?{'x-csrf-token':csrf}:{}),...patch};
   const req=new Request(input.origin+p,{method,headers,...(method==='POST'?{body:JSON.stringify(body)}:{})});
   const res=await mod.handleProductionDeveloperEnrollment(req,e,opts);
   for(const c of res.headers.getSetCookie()){const [k,v]=c.split(';')[0].split('=');if(v)cookies[k]=v;else delete cookies[k]}
   return res;
  };
  const noTouch=[reads,writes,network];
  for(const route of ['/d1-app/','/d1-app/v1/setup/admin','/d1-app/v1/auth/liff/exchange','/d1-app/v1/line/webhook','/d1-app/v1/ledger/change','/d1-app/v1/developer/enroll','/d1-app/liff/live.html','/d1-app/v1/developer/bootstrap/reserve?x=1'])assert.ok((await call(route)).status>=400);
  for(const e of [{...env,ZS_APP_PRODUCTION_RELEASE_ENABLED:'true'},{...env,ZS_APP_PROD_DEV_ENROLLMENT_ENABLED:'false'},{...env,ZS_APP_PROD_DEV_UNTIL:new Date(now+3600000).toISOString()},{...env,ZS_APP_STAGE_MESSAGING_ENABLED:'true'},{...env,PHASE39_BOOTSTRAP_SUB_SHA256:undefined},{...env,ZS_APP_PROD_DEV_RATE:undefined}])assert.equal((await call('challenge',{}, {},e)).status,503);
  assert.equal((await call('challenge',{}, {origin:'https://example.com'})).status,403);assert.deepEqual([reads,writes,network],noTouch);
  const page=await call('/d1-app/liff/',{}, {},env,'GET');assert.equal(page.status,200);const html=await page.text();assert.match(html,/初期開発者登録/);assert.ok(!html.includes(ownerHash));assert.doesNotMatch(html,/live\.html|setup\/admin/);
  rate=false;assert.equal((await call('challenge')).status,429);rate=true;assert.deepEqual([reads,writes,network],noTouch);
  const tokens={idToken:'aaa.bbb.ccc',accessToken:'fictional-access-token-123'};
  lineSubject=other;assert.equal((await call('challenge',tokens)).status,403);assert.equal(writes,0);assert.equal(reads,0);
  lineSubject=subject;
  db.exec('CREATE TABLE zs_app_native_integration_guard (marker TEXT)');assert.equal((await call('challenge',tokens)).status,503);assert.equal(writes,0);db.exec('DROP TABLE zs_app_native_integration_guard');
  const ch=await call('challenge',tokens);assert.equal(ch.status,200);const challenge=(await ch.json()).data.challenge;
  assert.ok(cookies.__Host_zs_dev_enroll_browser===undefined);assert.ok(cookies['__Host-zs_dev_enroll_browser']);assert.ok(!cookies['__Host-zs_app_browser']);
  const beforeBad=writes;lineSubject=other;assert.equal((await call('exchange',{challenge,...tokens})).status,403);assert.equal(writes,beforeBad);
  lineSubject=subject;const ex=await call('exchange',{challenge,...tokens});assert.equal(ex.status,200);assert.ok(cookies['__Host-zs_dev_enroll_session']);assert.ok(!cookies['__Host-zs_app_session']);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM app_session_windows').get().n,0);
  const status=await call('status');assert.equal(status.status,200);const st=(await status.json()).data;assert.equal(st.state,'ready');csrf=st.csrfToken;
  assert.equal((await call('reserve',{}, {'x-csrf-token':'wrong'})).status,403);
  failAudit=true;assert.equal((await call('reserve')).status,503);failAudit=false;assert.equal(db.prepare('SELECT COUNT(*) AS n FROM app_developer_accounts').get().n,0);
  assert.equal((await call('status')).status,200);
  assert.equal((await call('reserve')).status,200);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM app_developer_accounts').get().n,1);assert.equal(db.prepare('SELECT elevated FROM app_developer_accounts').get().elevated,0);assert.equal((await call('reserve')).status,409);
  assert.equal((await call('enroll',{phrase:'wrong'})).status,400);
  const phrase='1'.repeat(32);assert.equal((await call('enroll',{phrase})).status,200);assert.equal(db.prepare('SELECT elevated FROM app_developer_accounts').get().elevated,1);
  assert.equal((await (await call('status')).json()).data.state,'enrolled');
  assert.equal((await call('enroll',{phrase})).status,409);const after=writes;assert.equal((await call('challenge',tokens)).status,409);assert.equal(writes,after);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM operation_audit WHERE operation='developer.enroll'").get().n,2);assert.ok(!JSON.stringify(db.prepare('SELECT result_json FROM operation_audit').all()).includes(phrase));
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM members').get().n,1);assert.equal(db.prepare('SELECT balance_yen FROM ledger_rows').get().balance_yen,0);
  ms=now+600000;assert.equal((await call('status')).status,503);assert.equal(writes,after);
  assert.equal(g.releaseAllowed,false);assert.equal(g.deploymentAllowed,false);
  assert.throws(()=>mod.default.scheduled(),/PRODUCTION_NOT_APPROVED/);
  console.log('GEN137 owner-only limited enrollment candidate: real fictional SQLite, existing LIFF verifier, short session, CSRF, rollback, duplicate, expiry PASS');
 }finally{global.fetch=oldFetch;db.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
