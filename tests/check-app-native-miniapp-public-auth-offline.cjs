'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const {pathToFileURL}=require('node:url'), {DatabaseSync}=require('node:sqlite');
const {authCandidate,preparePublicSources}=require('../scripts/app-native-miniapp-public-auth-offline.cjs');
const {spec}=require('../scripts/app-native-production-target.cjs');
const {assembleFromPreparedAssets}=require('../scripts/app-native-miniapp-public-package-offline.cjs');
const {publicBindingPlan,initialReleaseConnectionPlan,offlineEntryReleaseConnectionPlan}=require('../scripts/app-native-production-normal-package.cjs');
const {proposedBindings}=require('../scripts/app-native-production-1121.cjs');
const root=path.resolve(__dirname,'..'), base=path.join(root,'d1-staging/app-native');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-miniapp-public-test-'));let sql;
 try{
  const dest=path.join(dir,'d1-staging');fs.cpSync(path.join(root,'d1-staging'),dest,{recursive:true});
  const a=path.join(dest,'app-native'), read=f=>fs.readFileSync(path.join(base,f),'utf8'), put=(f,s)=>fs.writeFileSync(path.join(a,f),s);
  const revision='f'.repeat(40), origin='https://zenryoku-smash-app-prd.zensuma.workers.dev', login='9000000001', mini='2013279512', fullLiffId=login+'-AbCd1234';
  const synthetic={revision,accountId:'b'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',origin:spec.origin,loginChannelId:'9000000001',messagingChannelId:'9000000002',fullLiffId:'9000000001-AbCd1234',receiptDeploymentId:'fixture-production-gas-deployment',receiptFolderId:'fixture-production-folder',protected:{accountIds:['c'.repeat(32)],databaseIds:['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],origins:['https://zenryoku-smash-app-native-business-stage.fictional.workers.dev'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:['2012771887-50YzlwL5'],receiptDeploymentIds:['fixture-protected-gas-deployment'],receiptFolderIds:['fixture-protected-folder']}};
  const activationAt='2026-12-16T15:00:00.000Z';
  const built=preparePublicSources(synthetic,f=>fs.readFileSync(path.join(root,f),'utf8'),activationAt);
  assert.equal(built.releaseAllowed,false);
  assert.equal(built.deploymentAllowed,false);
  const builtAuth=built.auth,builtWorker=built.worker;
  assert.ok(builtAuth.includes('publicMenuActiveMember')&&builtWorker.includes('const publicMenuRoute='));
  assert.match(builtWorker,/fetch:\(\)=>reply\(503/);
  assert.match(builtWorker,/throw Error\('PRODUCTION_NOT_APPROVED'\)/);
  const assembled=assembleFromPreparedAssets({root,input:synthetic,activationAt,builtAt:'2026-12-22T00:00:00.000Z'},{assets:require('../scripts/app-native-legacy-assets.cjs').legacyAssets(root),initialOverrides:{}});
  assert.equal(assembled.deploymentAllowed,false);assert.equal(assembled.releaseAllowed,false);
  assert.doesNotMatch(assembled.modules[assembled.moduleName],/^export default/m);
  for(const [name,source] of Object.entries(assembled.modules))put(name,source);
  const auth=read('auth-bff.mjs');
  assert.throws(()=>authCandidate(auth.replace("const MENU_ROOT=","const OTHER_ROOT=")),/SOURCE_DRIFT/);
  for(const [file,source] of Object.entries({'production-auth.generated.mjs':builtAuth,'production-normal.generated.mjs':builtWorker,'production-rich-menu.generated.mjs':built.menus,'production-rich-menu-tabs.generated.mjs':built.tabs,'production-line-messaging.generated.mjs':built.messaging,'line-messaging.mjs':built.messagingAlias,'runtime-identity.mjs':built.runtimeIdentity,'line-friendship.mjs':built.friendship,'tournament-entry-navigation.mjs':built.navigation,'tournament-entry-native.mjs':built.entryNative}))put(file,source);
  put('miniapp-public-surface.generated.mjs',fs.readFileSync(path.join(root,'scripts/app-native-miniapp-public-surface.mjs'),'utf8'));
  const imp=f=>import(pathToFileURL(path.join(a,f)).href);
  const [{handleAppNativeBff:handle,handleAppNativeWorker:worker},menu]=await Promise.all([imp('production-auth.generated.mjs'),imp('miniapp-menu.mjs'),imp('production-normal.generated.mjs')]);
  sql=new DatabaseSync(':memory:');sql.exec("PRAGMA foreign_keys=ON;CREATE TABLE members(member_id TEXT PRIMARY KEY,display_name TEXT,line_user_id TEXT UNIQUE,active INTEGER,is_admin INTEGER); CREATE TABLE app_auth_browsers(browser_hash TEXT PRIMARY KEY, expires_at INTEGER, revoked_at INTEGER);CREATE TABLE app_auth_sessions(session_hash TEXT PRIMARY KEY,browser_hash TEXT,subject_ciphertext TEXT,csrf_hash TEXT,expires_at INTEGER,revoked_at INTEGER,member_binding TEXT);CREATE TABLE duty_teams(team_id TEXT PRIMARY KEY,active INTEGER);CREATE TABLE team_memberships(team_id TEXT,member_id TEXT,active INTEGER);CREATE TABLE app_developer_pin_state(member_id TEXT PRIMARY KEY,duty_override INTEGER);");
  sql.exec(read('liff-auth-schema-candidate.sql'));sql.exec("ALTER TABLE app_liff_sessions ADD COLUMN member_binding TEXT;");sql.exec(read('long-session-candidate.sql'));
  sql.exec("CREATE TABLE zs_app_business_production_guard(marker TEXT,auth_only INTEGER);CREATE TABLE app_setup_state(singleton_key TEXT,state TEXT,generation INTEGER);INSERT INTO app_setup_state VALUES('app','ready',2);");
  sql.prepare('INSERT INTO zs_app_business_production_guard VALUES(?,1)').run(spec.marker);
  const known='U'+'a'.repeat(32),unknown='U'+'b'.repeat(32);
  sql.prepare('INSERT INTO members VALUES(?,?,?,?,?)').run('M-TEST','架空',known,1,0);
  let disableOnCommit=false,provider=0,subject=known,audience=mini,externalChannel=mini,serial=0;
  const db={prepare(q){
   const bind=(...v)=>({isRead:/^SELECT /.test(q),async first(){return sql.prepare(q).get(...v)||null;},async all(){return {success:true,results:sql.prepare(q).all(...v)}},async run(){return {success:true,meta:{changes:Number(sql.prepare(q).run(...v).changes)}}}});
   return {...bind(),bind};
  },async batch(s){
   if(disableOnCommit&&s[0].isRead){disableOnCommit=false;sql.exec('UPDATE members SET active=0');}
   sql.exec('BEGIN IMMEDIATE');try{const out=[];for(const x of s)out.push(x.isRead?await x.all():await x.run());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}
  }};
  const env={ZS_APP_PRODUCTION_REVISION:revision,APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'true',APP_NATIVE_BFF_DB:db,APP_NATIVE_BFF_ORIGIN:origin,LINE_LOGIN_CHANNEL_ID:login,APP_NATIVE_LINE_CHANNEL_SECRET:'only-synthetic-fixture-value',APP_NATIVE_AUTH_KEY_HEX:'a'.repeat(64),APP_NATIVE_AUDIT_HMAC_KEY:'b'.repeat(64),APP_NATIVE_LIFF_ENABLED:'true',APP_NATIVE_LIFF_ID:fullLiffId,ZS_APP_STAGE_SCHEDULE_UI:'true',ZS_APP_STAGE_MEMBER_ENABLED:'true',APP_NATIVE_MEMBER_ENABLED:'true',APP_NATIVE_PARTICIPATION_ENABLED:'true',APP_NATIVE_DEVELOPER_ENABLED:'true',APP_NATIVE_DEVELOPER_PIN_ENABLED:'true',APP_NATIVE_DEVELOPER_MASTER_ENABLED:'true',ZS_APP_PRODUCTION_MINIAPP_LINK_ENABLED:'true'};
  const {fixtureOptions,fixtureFetch}=await imp(assembled.moduleName);
  const bot='U'+'f'.repeat(32), botInputs={messagingBotId:bot,linkedBotId:bot};
  const liveEnv={...Object.fromEntries(publicBindingPlan(synthetic).bindings.filter(x=>x.type==='plain_text').map(x=>[x.name,x.text])),...env,...initialReleaseConnectionPlan(synthetic,botInputs).desiredPlain,...offlineEntryReleaseConnectionPlan(synthetic,botInputs).entryFlags,...proposedBindings(activationAt),ZS_APP_PRODUCTION_RELEASE_ENABLED:'true',APP_NATIVE_MESSAGING_SECRET:'c'.repeat(32)};
  const testPage=new Request(origin+'/d1-app/miniapp-menu');
  const off={...liveEnv,ZS_APP_PRODUCTION_MINIAPP_LINK_ENABLED:undefined};
  const standard=fixtureOptions(testPage,off), withMenu=fixtureOptions(testPage,liveEnv);
  assert.ok(standard&&withMenu,'ordinary production identity and existing release gates required');
  assert.equal(standard.miniMenu,undefined);assert.equal(withMenu.miniMenu.MENU_CHANNEL,mini);
  assert.equal(withMenu.legacyAssets['d1-live-transport.js'],standard.legacyAssets['d1-live-transport.js']);
  assert.doesNotMatch(standard.legacyAssets['d1-attendance.js'],/SMMiniMenuReturn/);
  assert.match(withMenu.legacyAssets['d1-attendance.js'],/SMMiniMenuReturn/);
  assert.equal(fixtureOptions(testPage,{...liveEnv,ZS_APP_PRODUCTION_REVISION:'1'.repeat(40)}),null);
  assert.equal((await fixtureFetch(testPage,off)).status,404);
  assert.equal((await fixtureFetch(testPage,liveEnv)).status,200);
  assert.equal((await fixtureFetch(new Request(origin+'/d1-app/liff/'),off)).status,200);
  // Execute the exact entry source used by the normal bundler before Wrangler.
  const {renderWorkerEntry}=require('../scripts/app-native-production-normal-package.cjs');
  const pdfPath='/d1-app/receipt-pdf-6.5.438/build/pdf.mjs';
  const childOverrides=Object.fromEntries(Object.entries(withMenu.legacyAssets).filter(([k,v])=>standard.legacyAssets[k]!==v));
  const entrySource=renderWorkerEntry({initialRelease:true,miniappConnection:true,menuAssets:withMenu.miniMenu.assets,childOverrides,
   assets:standard.legacyAssets,initialOverrides:standard.nrInitialAssetOverrides,tags:standard.nrImageEtags,t:built.target,
   builtAt:'2026-12-22T00:00:00.000Z',pdf:{manifest:{[pdfPath]:{}}}});
  const entryPath=path.join(dir,'entry.mjs');fs.writeFileSync(entryPath,entrySource);
  const {default:entry}=await import(pathToFileURL(entryPath).href);
  const ctx={waitUntil(){}};
  assert.equal((await entry.fetch(testPage,{...liveEnv,ZS_APP_PRODUCTION_RELEASE_ENABLED:'false'},ctx)).status,503);
  assert.equal((await entry.fetch(testPage,{...liveEnv,ZS_APP_PRODUCTION_REVISION:'x'},ctx)).status,503);
  for(const flag of [undefined,'false','TRUE',true])assert.equal((await entry.fetch(testPage,{...liveEnv,ZS_APP_PRODUCTION_MINIAPP_LINK_ENABLED:flag},ctx)).status,404);
  assert.equal((await entry.fetch(testPage,liveEnv,ctx)).status,200);
  for(const pathName of ['/d1-app/liff/','/d1-app/liff/d1-live-transport.js']){
   const request=new Request(origin+pathName),prior=await fixtureFetch(request,off);
   assert.equal(prior.status,200);
   const normalizeNonce=html=>html.replace(/nonce="[A-Za-z0-9_-]+"/g,'nonce="TEST_NONCE"');
   const priorBody=normalizeNonce(await prior.text());
   for(const bindings of [off,liveEnv]){
    const current=await entry.fetch(request,bindings,ctx);
    assert.equal(current.status,prior.status);
    assert.equal(current.headers.get('referrer-policy'),prior.headers.get('referrer-policy'));
    assert.equal(normalizeNonce(await current.text()),priorBody);
   }
  }
  const pdfRequest=new Request(origin+pdfPath);let pdfCalls=0;
  const pdfEnv={...liveEnv,APP_NATIVE_PDF_ASSETS:{fetch:async()=>{pdfCalls++;return new Response('synthetic-pdf');}}};
  assert.equal(await (await entry.fetch(pdfRequest,pdfEnv,ctx)).text(),'synthetic-pdf');
  assert.equal((await entry.fetch(new Request(origin+pdfPath+'?extra=1'),pdfEnv,ctx)).status,503);
  assert.equal(pdfCalls,1);

  const when=new Date('2026-12-22T00:00:00Z'), now=when.getTime()/1000;
  const fetchImpl=async(url,opts)=>{
   provider++;const u=new URL(url); assert.equal(u.origin,'https://api.line.me');
   if(u.pathname==='/oauth2/v2.1/verify'&&opts.method==='POST'){
    assert.equal(opts.body.get('client_id'),audience);return Response.json({iss:'https://access.line.me',aud:audience,sub:subject,iat:now-1,exp:now+600});
   }
   if(u.pathname==='/oauth2/v2.1/verify')return Response.json({client_id:externalChannel,expires_in:500,scope:'openid profile'});
   assert.equal(u.pathname,'/v2/profile');return Response.json({userId:subject});
  };
  const cfg={miniMenu:{...menu,MENU_CHANNEL:mini,publicReleaseReady:true,assets:{'miniapp-menu.html':'<!doctype html><title>fixture</title>'}},clock:()=>when,fetchImpl};
  const p='/d1-app/v1/', m='miniapp-menu/', l='auth/liff/';
  const api=(k,body,cookie='',e=env,opt=cfg)=>handle(new Request(origin+p+k,{method:body===undefined?'GET':'POST',headers:{origin,'x-zs-request':'1','content-type':'application/json',cookie},...(body===undefined?{}:{body:JSON.stringify(body)})}),e,opt);
  const cookie=(r,name)=>r.headers.getSetCookie().find(s=>s.startsWith(name+'='))?.split(';')[0];
  const begin=async(k=m)=>{const r=await api(k+'challenge',{});assert.equal(r.status,200);return {b:cookie(r,'__Host-zs_app_browser'),challenge:(await r.json()).data.challenge};};
  const exchange=(k,x)=>api(k+'exchange',{challenge:x.challenge,idToken:'synthetic.payload.signature',accessToken:'only-synthetic-access-'+(++serial)},x.b);
  const n=()=>sql.prepare('SELECT COUNT(*) AS n FROM app_liff_sessions').get().n;
  const page=()=>new Request(origin+'/d1-app/miniapp-menu');
  assert.equal((await worker(page(),env,cfg)).status,200);
  assert.equal((await worker(page(),{...env,ZS_APP_PRODUCTION_MINIAPP_LINK_ENABLED:undefined},cfg)).status,404);
  assert.equal((await api(m+'challenge',{},'',env,{...cfg,miniMenu:{...cfg.miniMenu,publicReleaseReady:false}})).status,404);
  assert.equal((await api(m+'challenge',{},'',env,{...cfg,miniMenu:{...cfg.miniMenu,MENU_CHANNEL:'2013279510'}})).status,404);
  const cross=await begin(l);
  assert.equal((await exchange(m,cross)).status,401);assert.equal(provider,0);
  const converse=await begin(m);
  assert.equal((await exchange(l,converse)).status,401);assert.equal(provider,0);
  const incorrect=await begin();externalChannel=login;
  const bad=await exchange(m,incorrect);assert.equal(bad.status,401);assert.equal((await bad.json()).detail,undefined);assert.equal(n(),0);
  externalChannel=mini;subject=unknown;
  assert.equal((await exchange(m,await begin())).status,403);assert.equal(n(),0);
  subject=known;disableOnCommit=true;
  assert.equal((await exchange(m,await begin())).status,401);assert.equal(n(),0);
  sql.exec('UPDATE members SET active=1');
  const start=await begin(),ok=await exchange(m,start);
  assert.equal(ok.status,200);assert.equal(n(),1);
  const creds=start.b+'; '+cookie(ok,'__Host-zs_app_session');
  const context=await api(m+'context',undefined,creds);
  assert.equal(context.status,200);assert.equal((await context.json()).data.role,'member');
  assert.equal((await api(m+'launch',{entry:'access'},creds)).status,403);
  assert.equal((await api(m+'launch',{entry:'attendance'},creds)).status,200);
  // The ordinary fixture above uses short sessions, whereas the actual
  // production binding plan enables a long session. Issue a separate valid
  // long session through the same real generated auth path and fake LINE.
  assert.equal(liveEnv.APP_NATIVE_LONG_SESSION_ENABLED,'true');
  const startLong=await api(m+'challenge',{},'',liveEnv);assert.equal(startLong.status,200);
  const longBrowser=cookie(startLong,'__Host-zs_app_browser'),longChallenge=(await startLong.json()).data.challenge;
  const longLogin=await api(m+'exchange',{challenge:longChallenge,idToken:'synthetic.payload.signature',accessToken:'only-synthetic-access-'+(++serial)},longBrowser,liveEnv);assert.equal(longLogin.status,200);
  const longCreds=longBrowser+'; '+cookie(longLogin,'__Host-zs_app_session');assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM app_session_windows').get().n,1);
  const child='/d1-app/liff/attendance.html',focus='PR-SYN-FOCUS0001',focusQuery='practiceId='+focus;
  const childCfg={...cfg,legacyAssets:{'attendance.html':'<body data-liff-id="">fixture attendance</body>'}};
  const childReq=(suffix,e=liveEnv,o=childCfg,c='')=>worker(new Request(origin+child+suffix,{headers:{cookie:c}}),e,o);
  for(const suffix of ['?'+focusQuery+'&liff.hback=2','?liff.hback=2&'+focusQuery]){
   const anonymous=await childReq(suffix);assert.equal(anonymous.status,303);assert.equal(anonymous.headers.get('location'),'/d1-app/liff/?entry=attendance&'+focusQuery);
   for(const [bindings,sessionCookie] of [[env,creds],[liveEnv,longCreds]]){const logged=await childReq(suffix,bindings,childCfg,sessionCookie);assert.equal(logged.status,200);assert.match(await logged.text(),/fixture attendance/);}
   assert.equal((await childReq(suffix,{...liveEnv,ZS_APP_PRODUCTION_MINIAPP_LINK_ENABLED:undefined})).status,404);
  }
  for(const suffix of ['?'+focusQuery+'&liff.hback=2&extra=1','?'+focusQuery+'&'+focusQuery+'&liff.hback=2','?practiceId=bad&liff.hback=2','?'+focusQuery+'&liff.hback=2&liff.hback=3'])assert.equal((await childReq(suffix,liveEnv,childCfg,longCreds)).status,404);
  console.log('PASS production generated route: first LINE history marker plus practice focus, active/anonymous auth and strict malformed-query refusal');

  sql.exec('UPDATE members SET active=0');
  assert.equal((await api(m+'context',undefined,creds)).status,403);
  sql.exec('UPDATE members SET active=1');
  audience=login;externalChannel=login;
  assert.equal((await exchange(l,await begin(l))).status,200);
  console.log('PASS: generated BFF, synthetic SQLite + fake LINE: published/regular isolation, fail-closed gate, active membership/atomic race, role routes, regular login');
 }finally{sql?.close();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
