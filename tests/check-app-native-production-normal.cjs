'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{pathToFileURL}=require('node:url');
const {DatabaseSync}=require('node:sqlite');
const {spec}=require('../scripts/app-native-production-target.cjs');
const {prepareNormalSources,prepareSharedNormalSources,prepareNormalAssets,convertNormalAssets,base}=require('../scripts/app-native-production-normal.cjs');
const {buildPlan}=require('../scripts/app-native-production-schema.cjs');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const input={revision:'a'.repeat(40),accountId:'b'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',origin:spec.origin,loginChannelId:'9000000001',messagingChannelId:'9000000002',fullLiffId:'9000000001-AbCd1234',receiptDeploymentId:'fixture-production-gas-deployment',receiptFolderId:'fixture-production-folder',protected:{accountIds:['c'.repeat(32)],databaseIds:['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],origins:['https://zenryoku-smash-app-native-business-stage.fictional.workers.dev'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:['2012771887-50YzlwL5'],receiptDeploymentIds:['fixture-protected-gas-deployment'],receiptFolderIds:['fixture-protected-folder']}};
(async()=>{
 const g=prepareNormalSources(input,read),dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-normal-')),db=new DatabaseSync(':memory:');
 const oldFetch=global.fetch;global.fetch=async()=>{throw Error('EXTERNAL_FETCH_FORBIDDEN')};
 try{
  for(const x of buildPlan().batch)db.prepare(x.sql).all(...x.params);
  fs.cpSync(path.join(root,'d1-staging'),path.join(dir,'d1-staging'),{recursive:true});
  const generated={'production-normal.generated.mjs':g.worker,'production-auth.generated.mjs':g.auth,'production-rich-menu-tabs.generated.mjs':g.tabs,'production-rich-menu.generated.mjs':g.menus,'production-line-messaging.generated.mjs':g.messaging,'runtime-identity.mjs':g.runtimeIdentity};
  for(const [p,s] of Object.entries(generated))fs.writeFileSync(path.join(dir,base,p),s);
  const mod=await import(pathToFileURL(path.join(dir,base,'production-normal.generated.mjs')).href);
  const stage=await import(pathToFileURL(path.join(root,base,'business-stage-worker.mjs')).href);
  const stageIdentity=await import(pathToFileURL(path.join(root,base,'runtime-identity.mjs')).href);
  const prodIdentity=await import(pathToFileURL(path.join(dir,base,'runtime-identity.mjs')).href);
  assert.equal(stageIdentity.PRODUCTION_NORMAL_RUNTIME,false);
  assert.equal(prodIdentity.PRODUCTION_NORMAL_RUNTIME,true);
  assert.equal(g.lastAccess,read(base+'member-last-access.mjs'));
  let reads=0,writes=0;
  const d1={prepare(q){if(!/^SELECT\b/.test(q))throw Error('TEST_WRITE_FORBIDDEN');let args=[];return {bind(...a){args=a;return this},async first(){reads++;return db.prepare(q).get(...args)??null}}},batch(){writes++;throw Error('TEST_WRITE_FORBIDDEN')}};
  const env={APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'true',APP_NATIVE_SETUP_ENABLED:'false',APP_NATIVE_BFF_ORIGIN:input.origin,ZS_APP_PRODUCTION_REVISION:input.revision,APP_NATIVE_BFF_DB:d1,LINE_LOGIN_CHANNEL_ID:input.loginChannelId,APP_NATIVE_LINE_CHANNEL_SECRET:'l'.repeat(32),APP_NATIVE_AUTH_KEY_HEX:'a'.repeat(64),APP_NATIVE_AUDIT_HMAC_KEY:'b'.repeat(64),APP_NATIVE_LIFF_ENABLED:'true',APP_NATIVE_LIFF_ID:input.fullLiffId,ZS_APP_STAGE_MEMBER_ENABLED:'true',ZS_APP_STAGE_DELETE_ENABLED:'true',ZS_APP_STAGE_RECEIPT_ENABLED:'true',APP_NATIVE_LONG_SESSION_ENABLED:'true',APP_NATIVE_DEVELOPER_ENABLED:'true',APP_NATIVE_DEVELOPER_PIN_ENABLED:'true',APP_NATIVE_DEVELOPER_MASTER_ENABLED:'true',APP_NATIVE_LAST_ACCESS_ENABLED:'false'};
  const req=(p,m='GET')=>new Request(input.origin+p,{method:m});
  const call=(p,e=env,m='GET')=>mod.handleProductionBusiness(req(p,m),e);
  assert.equal((await mod.default.fetch(req('/d1-app/'),env)).status,503);
  // Neither a binding nor a mismatched origin/revision can select the other runtime.
  const stageOrigin='https://zenryoku-smash-app-native-business-stage.fictional.workers.dev';
  assert.equal((await stage.handleBusinessStage(new Request(stageOrigin+'/d1-app/v1/health'),{...env,APP_NATIVE_BFF_ORIGIN:stageOrigin,PRODUCTION_NORMAL_RUNTIME:'true'})).status,503);
  assert.equal(reads,0);
  assert.equal(stageIdentity.runtimeIdentityMatches('2012771887',stageOrigin),true);
  assert.equal(stageIdentity.runtimeIdentityMatches(input.loginChannelId,input.origin),false);
  assert.equal(prodIdentity.runtimeIdentityMatches(input.loginChannelId,input.origin),true);
  assert.equal(prodIdentity.runtimeIdentityMatches('2012771887',stageOrigin),false);
  for(const wrong of [stageOrigin,input.origin+'/',input.origin+'.evil.invalid','https://example.invalid'])assert.equal(prodIdentity.runtimeIdentityMatches(input.loginChannelId,wrong),false);
  assert.equal(stageIdentity.runtimeRevisionMatches(undefined),true);
  assert.equal(prodIdentity.runtimeRevisionMatches(input.revision),true);
  assert.equal(prodIdentity.runtimeRevisionMatches('b'.repeat(40)),false);
  assert.equal(prodIdentity.runtimeRevisionMatches(undefined),false);
  assert.equal((await call('/d1-app/v1/health',{...env,ZS_APP_PRODUCTION_REVISION:'b'.repeat(40)})).status,503);
  assert.equal(reads,0);
  assert.throws(()=>mod.default.scheduled(),/PRODUCTION_NOT_APPROVED/);
  assert.equal((await call('/d1-app/v1/health')).status,503);
  db.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES(?,?,?,1,1,?)").run('M-TEST','架空','U'+'a'.repeat(32),'カクウ');
  db.prepare("INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready',?,1,?,?)").run('M-TEST','ADMIN-TEST','2026-12-05T10:00:00Z');
  assert.equal((await call('/d1-app/v1/health')).status,503);
  db.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES('OPEN-TEST','2026-12-05','初期残高',0,0,0,'opening','confirmed',1,'M-TEST')").run();
  db.prepare("UPDATE app_setup_state SET state='ready',opening_row_id='OPEN-TEST',generation=2,operation_id='OPEN-OP',updated_at='2026-12-05T10:01:00Z' WHERE singleton_key='app'").run();
  const health=await call('/d1-app/v1/health');assert.equal(health.status,200);const h=await health.json();assert.equal(h.service,'production-normal-candidate');assert.equal(h.businessEnabled,true);assert.equal(h.scheduleEnabled,true);assert.equal(h.developerEnabled,true);assert.equal(h.developerMasterEnabled,true);assert.equal(h.lastAccessEnabled,undefined);
  assert.equal(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='app_member_last_access'").get(),undefined);
  // The historical 59-table schema must not enable the new access flag.
  // Exercise the optional feature only after an explicit fictional DDL step.
  db.exec(read(base+'member-last-access-candidate.sql'));
  const accessHealth=await call('/d1-app/v1/health',{...env,APP_NATIVE_LAST_ACCESS_ENABLED:'true'});assert.equal((await accessHealth.json()).lastAccessEnabled,true);
  for(const k of ['APP_NATIVE_DEVELOPER_ENABLED','APP_NATIVE_DEVELOPER_PIN_ENABLED','APP_NATIVE_DEVELOPER_MASTER_ENABLED']){const bad={...env};delete bad[k];assert.equal((await call('/d1-app/v1/health',bad)).status,503)}
  const authority=await import(pathToFileURL(path.join(dir,base,'developer-authority.mjs')).href);
  const subject='U'+'a'.repeat(32);
  assert.equal(await authority.developerAuthorized(d1,subject,'M-TEST'),false);
  assert.equal(await authority.developerEnrollmentPending(d1,subject,'M-TEST'),false);
  // The reserved initial developer is an independent, explicitly approved
  // future DB write. Exercise only fictional rows in this regression.
  db.prepare("INSERT INTO app_developer_accounts(member_id,elevated,role_version,phrase_hash) VALUES('M-TEST',0,0,NULL)").run();
  assert.equal(await authority.developerAuthorized(d1,subject,'M-TEST'),false);
  assert.equal(await authority.developerEnrollmentPending(d1,subject,'M-TEST'),true);
  assert.equal(await authority.developerEnrollmentPending(d1,'U'+'b'.repeat(32),'M-TEST'),false);
  const access=await import(pathToFileURL(path.join(dir,base,'member-last-access.mjs')).href);
  const effective={...env,ZS_APP_STAGE_SCHEDULE_UI:'true',APP_NATIVE_MEMBER_ENABLED:'true',APP_NATIVE_LAST_ACCESS_ENABLED:'true'};
  assert.equal(access.lastAccessEnabled(effective),true);
  assert.equal(access.lastAccessEnabled({...effective,LINE_LOGIN_CHANNEL_ID:'wrong'}),false);
  assert.equal(access.lastAccessEnabled({...effective,APP_NATIVE_BFF_ORIGIN:stageOrigin}),false);
  assert.equal(access.lastAccessEnabled({...effective,ZS_APP_PRODUCTION_REVISION:'b'.repeat(40)}),false);
  assert.equal(access.lineLastAccessEnabled(effective),false);
  assert.equal(access.lineLastAccessEnabled({...effective,ZS_APP_STAGE_AUTH_ONLY:'true',ZS_APP_STAGE_SETUP_ONLY:'true',APP_NATIVE_BUSINESS_ENABLED:'false'}),false);
  const stageAccess=await import(pathToFileURL(path.join(root,base,'member-last-access.mjs')).href);
  const stageEffective={...effective,LINE_LOGIN_CHANNEL_ID:'2012771887',APP_NATIVE_BFF_ORIGIN:stageOrigin};
  assert.equal(stageAccess.lastAccessEnabled(stageEffective),true);
  assert.equal(stageAccess.lastAccessEnabled(effective),false);
  assert.equal(stageAccess.lineLastAccessEnabled({...stageEffective,ZS_APP_STAGE_AUTH_ONLY:'true',ZS_APP_STAGE_SETUP_ONLY:'true',APP_NATIVE_BUSINESS_ENABLED:'false'}),true);
  const prodAuth=await import(pathToFileURL(path.join(dir,base,'production-auth.generated.mjs')).href);
  const stageAuth=await import(pathToFileURL(path.join(root,base,'auth-bff.mjs')).href);
  const receiptFlags={ZS_APP_STAGE_RECEIPT_ENABLED:'true',APP_NATIVE_RECEIPT_RECOVERY_V2:'true',APP_NATIVE_RECEIPT_MANAGEMENT_ENABLED:'true',APP_NATIVE_RECEIPT_LEGACY_CLOSE_ENABLED:'true'};
  const prodReceipt={receiptEnabled:true,clientId:input.loginChannelId,origin:input.origin},stageReceipt={receiptEnabled:true,clientId:'2012771887',origin:stageOrigin};
  assert.equal(prodAuth.receiptLegacyCloseStage(receiptFlags,prodReceipt),true);
  assert.equal(prodAuth.receiptLegacyCloseStage(receiptFlags,stageReceipt),false);
  assert.equal(stageAuth.receiptLegacyCloseStage(receiptFlags,stageReceipt),true);
  assert.equal(stageAuth.receiptLegacyCloseStage(receiptFlags,prodReceipt),false);
  const liff=await call('/d1-app/liff/');assert.equal(liff.status,200);assert.match(await liff.text(),/LINE本人認証/);
  const landing=await call('/d1-app/');assert.equal(landing.status,200);assert.doesNotMatch(await landing.text(),/bootstrapIdentity|初期設定許可コード|setupLink|copyFingerprint/);
  const before=reads;for(const p of ['/d1-app/setup/','/d1-app/v1/setup/admin','/d1-app/v1/setup/opening','/d1-app/v1/setup/lookup','/d1-app/v1/setup/status','/d1-app/v1/line/webhook'])assert.equal((await call(p,env,'POST')).status,404);
  assert.equal(reads,before);
  for(const patch of [{APP_NATIVE_SETUP_ENABLED:'true'},{ZS_APP_STAGE_SETUP_ONLY:'true'},{ZS_APP_PRODUCTION_SETUP_MODE:'active'},{ZS_APP_PROD_INIT_FROM:'123'},{ZS_APP_STAGE_CRON_ENABLED:'true'},{ZS_APP_PRODUCTION_MESSAGING_ENABLED:'true'},{APP_NATIVE_NOTIFICATION_SEND_ENABLED:'true'},{APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'true'}])assert.equal((await call('/d1-app/v1/health',{...env,...patch})).status,503);
  const beforeDenied=reads;
  for(const patch of [{ZS_APP_STAGE_AUTH_ONLY:'false'},{ZS_APP_STAGE_AUTOMATED_PROVISION:'false'},{ZS_APP_PRODUCTION_INITIALIZATION_ENABLED:'false'},{ZS_APP_PROD_INIT_UNTIL:'0'},{APP_NATIVE_BUSINESS_ENABLED:'false'}])assert.equal((await call('/d1-app/v1/health',{...env,...patch})).status,503);
  assert.equal(reads,beforeDenied);
  assert.equal((await call('/d1-app/v1/health',{...env,PHASE39_BOOTSTRAP_KEY:'retained-but-unused',PHASE39_BOOTSTRAP_SUB_SHA256:'f'.repeat(64)})).status,200);
  // Rehearse the same business sources with the new authority in production
  // identity, without enabling the existing production package or any sends.
  const shared=prepareSharedNormalSources(input,read),sharedDir=path.join(dir,'shared');
  assert.equal(shared.releaseAllowed,false);assert.equal(shared.deploymentAllowed,false);
  fs.cpSync(path.join(root,'d1-staging'),path.join(sharedDir,'d1-staging'),{recursive:true});
  for(const [p,s] of Object.entries({...generated,'production-normal.generated.mjs':shared.worker,'production-auth.generated.mjs':shared.auth}))fs.writeFileSync(path.join(sharedDir,base,p),s);
  const sm=await import(pathToFileURL(path.join(sharedDir,base,'production-normal.generated.mjs')).href);
  const sharedEnv={...env,APP_NATIVE_SHARED_ROLE_ENABLED:'true',SHARED_CREDENTIAL_SCOPE:'zs-fictional-prod',SHARED_ROLE_SERVICE_KEY:'c'.repeat(64),SHARED_CREDENTIAL_OBJECT:{idFromName(){throw Error('NO_DO_INVOCATION')},get(){throw Error('NO_DO_INVOCATION')}}};
  for(const k of ['APP_NATIVE_DEVELOPER_ENABLED','APP_NATIVE_DEVELOPER_PIN_ENABLED','APP_NATIVE_DEVELOPER_MASTER_ENABLED'])delete sharedEnv[k];
  const sc=(p,e=sharedEnv,m='GET')=>sm.handleProductionBusiness(req(p,m),e);
  assert.equal((await call('/d1-app/v1/health',sharedEnv)).status,503);
  assert.equal((await sm.default.fetch(req('/d1-app/'),sharedEnv)).status,503);
  assert.throws(()=>sm.default.scheduled(),/PRODUCTION_NOT_APPROVED/);
  assert.equal((await sc('/d1-app/v1/health',env)).status,503);
  assert.equal((await sc('/d1-app/v1/health')).status,503); // no shared schema yet
  const migration=require('../scripts/shared-role-stage-package.cjs').migrationPlan(db,root);
  db.exec('BEGIN');try{for(const b of migration.batch)db.prepare(b.sql).all(...b.params);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
  const sh=await sc('/d1-app/v1/health',{...sharedEnv,APP_NATIVE_LAST_ACCESS_ENABLED:'true'});
  assert.equal(sh.status,200);const sj=await sh.json();assert.equal(sj.sharedRoleEnabled,true);assert.equal(sj.lastAccessEnabled,true);
  assert.equal(sj.developerMasterEnabled,undefined);
  assert.equal((await sc('/d1-app/liff/')).status,200);
  assert.equal((await sc('/d1-app/v1/shared-role/status',sharedEnv,'POST')).status,403);
  assert.equal((await sc('/d1-app/v1/developer/enroll',sharedEnv,'POST')).status,404);
  assert.equal((await sc('/d1-app/liff/live.html')).status,503); // setup still required
  for(const patch of [{APP_NATIVE_DEVELOPER_ENABLED:'true'},{APP_NATIVE_DEVELOPER_PIN_ENABLED:'true'},{APP_NATIVE_DEVELOPER_MASTER_ENABLED:'true'},{SHARED_CREDENTIAL_OBJECT:null},{SHARED_ROLE_SERVICE_KEY:env.APP_NATIVE_AUTH_KEY_HEX},{ZS_APP_PRODUCTION_MESSAGING_ENABLED:'true'},{ZS_APP_STAGE_CRON_ENABLED:'true'},{APP_NATIVE_NOTIFICATION_SEND_ENABLED:'true'},{APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'true'},{ZS_APP_PRODUCTION_REVISION:'b'.repeat(40)}])assert.equal((await sc('/d1-app/v1/health',{...sharedEnv,...patch})).status,503);
  assert.equal(writes,0);
  const assets=require('../scripts/app-native-legacy-assets.cjs').legacyAssets(root),converted=prepareNormalAssets(input,read,assets);
  for(const k of ['d1-live-transport.js','d1-registration-transport.js']){assert.ok(converted[k].includes('location.origin!=='+JSON.stringify(input.origin)));assert.ok(!converted[k].includes(spec.stageWorker));}
  assert.equal(Object.keys(converted).length,Object.keys(assets).length);
  assert.deepEqual(convertNormalAssets(g,assets),converted);
  const {gzipSync}=require('node:zlib'),raw=Buffer.from(JSON.stringify(converted));console.log('GEN129 normal candidate fictional SQLite ready gates + closed entry + full asset conversion PASS; assets='+Object.keys(converted).length+' raw='+raw.length+' gzip='+gzipSync(raw).length);
 }finally{global.fetch=oldFetch;db.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
