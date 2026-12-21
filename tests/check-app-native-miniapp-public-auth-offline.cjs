'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const {pathToFileURL}=require('node:url'), {DatabaseSync}=require('node:sqlite');
const {authCandidate,preparePublicSources}=require('../scripts/app-native-miniapp-public-auth-offline.cjs');
const {spec}=require('../scripts/app-native-production-target.cjs');
const root=path.resolve(__dirname,'..'), base=path.join(root,'d1-staging/app-native');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-miniapp-public-test-'));let sql;
 try{
  const dest=path.join(dir,'d1-staging');fs.cpSync(path.join(root,'d1-staging'),dest,{recursive:true});
  const a=path.join(dest,'app-native'), read=f=>fs.readFileSync(path.join(base,f),'utf8'), put=(f,s)=>fs.writeFileSync(path.join(a,f),s);
  const revision='f'.repeat(40), origin='https://zenryoku-smash-app-prd.zensuma.workers.dev', login='9000000001', mini='2013279512', fullLiffId=login+'-AbCd1234';
  const synthetic={revision,accountId:'b'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',origin:spec.origin,loginChannelId:'9000000001',messagingChannelId:'9000000002',fullLiffId:'9000000001-AbCd1234',receiptDeploymentId:'fixture-production-gas-deployment',receiptFolderId:'fixture-production-folder',protected:{accountIds:['c'.repeat(32)],databaseIds:['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],origins:['https://zenryoku-smash-app-native-business-stage.fictional.workers.dev'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:['2012771887-50YzlwL5'],receiptDeploymentIds:['fixture-protected-gas-deployment'],receiptFolderIds:['fixture-protected-folder']}};
  const built=preparePublicSources(synthetic,f=>fs.readFileSync(path.join(root,f),'utf8'),'2026-12-16T15:00:00.000Z');
  assert.equal(built.releaseAllowed,false);
  assert.equal(built.deploymentAllowed,false);
  const builtAuth=built.auth,builtWorker=built.worker;
  assert.ok(builtAuth.includes('publicMenuActiveMember')&&builtWorker.includes('const publicMenuRoute='));
  assert.match(builtWorker,/fetch:\(\)=>reply\(503/);
  assert.match(builtWorker,/throw Error\('PRODUCTION_NOT_APPROVED'\)/);
  const auth=read('auth-bff.mjs');
  assert.throws(()=>authCandidate(auth.replace("const MENU_ROOT=","const OTHER_ROOT=")),/SOURCE_DRIFT/);
  for(const [file,source] of Object.entries({'production-auth.generated.mjs':builtAuth,'production-normal.generated.mjs':builtWorker,'production-rich-menu.generated.mjs':built.menus,'production-rich-menu-tabs.generated.mjs':built.tabs,'production-line-messaging.generated.mjs':built.messaging,'line-messaging.mjs':built.messagingAlias,'runtime-identity.mjs':built.runtimeIdentity,'line-friendship.mjs':built.friendship,'tournament-entry-navigation.mjs':built.navigation,'tournament-entry-native.mjs':built.entryNative}))put(file,source);
  put('miniapp-public-surface.generated.mjs',fs.readFileSync(path.join(root,'scripts/app-native-miniapp-public-surface.mjs'),'utf8'));
  const imp=f=>import(pathToFileURL(path.join(a,f)).href);
  const [{handleAppNativeBff:handle,handleAppNativeWorker:worker},menu]=await Promise.all([imp('production-auth.generated.mjs'),imp('miniapp-menu.mjs'),imp('production-normal.generated.mjs')]);
  sql=new DatabaseSync(':memory:');sql.exec("PRAGMA foreign_keys=ON;CREATE TABLE members(member_id TEXT PRIMARY KEY,display_name TEXT,line_user_id TEXT UNIQUE,active INTEGER,is_admin INTEGER); CREATE TABLE app_auth_browsers(browser_hash TEXT PRIMARY KEY, expires_at INTEGER, revoked_at INTEGER);CREATE TABLE app_auth_sessions(session_hash TEXT PRIMARY KEY,browser_hash TEXT,subject_ciphertext TEXT,csrf_hash TEXT,expires_at INTEGER,revoked_at INTEGER,member_binding TEXT);CREATE TABLE duty_teams(team_id TEXT PRIMARY KEY,active INTEGER);CREATE TABLE team_memberships(team_id TEXT,member_id TEXT,active INTEGER);CREATE TABLE app_developer_pin_state(member_id TEXT PRIMARY KEY,duty_override INTEGER);");
  sql.exec(read('liff-auth-schema-candidate.sql'));sql.exec("ALTER TABLE app_liff_sessions ADD COLUMN member_binding TEXT;");
  const known='U'+'a'.repeat(32),unknown='U'+'b'.repeat(32);
  sql.prepare('INSERT INTO members VALUES(?,?,?,?,?)').run('M-TEST','架空',known,1,0);
  let disableOnCommit=false,provider=0,subject=known,audience=mini,externalChannel=mini,serial=0;
  const db={prepare(q){
   const bind=(...v)=>({isRead:/^SELECT /.test(q),async first(){return sql.prepare(q).get(...v)||null;},async all(){return {success:true,results:sql.prepare(q).all(...v)}},async run(){return {success:true,meta:{changes:Number(sql.prepare(q).run(...v).changes)}}}});
   return {bind};
  },async batch(s){
   if(disableOnCommit&&s[0].isRead){disableOnCommit=false;sql.exec('UPDATE members SET active=0');}
   sql.exec('BEGIN IMMEDIATE');try{const out=[];for(const x of s)out.push(x.isRead?await x.all():await x.run());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}
  }};
  const env={ZS_APP_PRODUCTION_REVISION:revision,APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'true',APP_NATIVE_BFF_DB:db,APP_NATIVE_BFF_ORIGIN:origin,LINE_LOGIN_CHANNEL_ID:login,APP_NATIVE_LINE_CHANNEL_SECRET:'only-synthetic-fixture-value',APP_NATIVE_AUTH_KEY_HEX:'a'.repeat(64),APP_NATIVE_AUDIT_HMAC_KEY:'b'.repeat(64),APP_NATIVE_LIFF_ENABLED:'true',APP_NATIVE_LIFF_ID:fullLiffId,ZS_APP_STAGE_SCHEDULE_UI:'true',ZS_APP_STAGE_MEMBER_ENABLED:'true',APP_NATIVE_MEMBER_ENABLED:'true',APP_NATIVE_PARTICIPATION_ENABLED:'true',APP_NATIVE_DEVELOPER_ENABLED:'true',APP_NATIVE_DEVELOPER_PIN_ENABLED:'true',APP_NATIVE_DEVELOPER_MASTER_ENABLED:'true',ZS_APP_PRODUCTION_MINIAPP_LINK_ENABLED:'true'};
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
  sql.exec('UPDATE members SET active=0');
  assert.equal((await api(m+'context',undefined,creds)).status,403);
  sql.exec('UPDATE members SET active=1');
  audience=login;externalChannel=login;
  assert.equal((await exchange(l,await begin(l))).status,200);
  console.log('PASS: generated BFF, synthetic SQLite + fake LINE: published/regular isolation, fail-closed gate, active membership/atomic race, role routes, regular login');
 }finally{sql?.close();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
