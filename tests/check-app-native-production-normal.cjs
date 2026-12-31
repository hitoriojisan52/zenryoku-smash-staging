'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{pathToFileURL}=require('node:url');
const {DatabaseSync}=require('node:sqlite');
const {spec}=require('../scripts/app-native-production-target.cjs');
const {prepareNormalSources,prepareNormalAssets,convertNormalAssets,prepareInitialFriendshipSchema,prepareInitialReleaseSources,base}=require('../scripts/app-native-production-normal.cjs');
const {buildPlan}=require('../scripts/app-native-production-schema.cjs');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const input={revision:'a'.repeat(40),accountId:'b'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',origin:spec.origin,loginChannelId:'9000000001',messagingChannelId:'9000000002',fullLiffId:'9000000001-AbCd1234',receiptDeploymentId:'fixture-production-gas-deployment',receiptFolderId:'fixture-production-folder',protected:{accountIds:['c'.repeat(32)],databaseIds:['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],origins:['https://zenryoku-smash-app-native-business-stage.fictional.workers.dev'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:['2012771887-50YzlwL5'],receiptDeploymentIds:['fixture-protected-gas-deployment'],receiptFolderIds:['fixture-protected-folder']}};
(async()=>{
 // The existing workflow may build on production pushes, but must never
 // expose the historic credentialed job to them. Keep this explicit fence.
 const workflow=read('.github/workflows/app-native-production-normal-closed.yml');
 const [offlineYaml,restYaml]=workflow.split('\n  deploy_closed:\n');
 const [deployYaml,remainingYaml]=restYaml.split('\n  deploy_production_candidate:\n');
 const [observerYaml,migrationAndReservationYaml]=remainingYaml.split('\n  migrate_apac:\n');
 const [migrationYaml,reservationAndPublicationYaml]=migrationAndReservationYaml.split('\n  reserve_initial_developer:\n');
 const [reservationYaml,publicationYaml]=reservationAndPublicationYaml.split('\n  publish_initial_surface:\n');
 assert.ok(publicationYaml);
 assert.match(publicationYaml,/inputs\.initial_release_surface/);
 assert.match(publicationYaml,/node scripts\/app-native-production-release-execution\.cjs/);
 assert.match(publicationYaml,/environment: app-native-business-production/);
 assert.ok(deployYaml);
 assert.match(offlineYaml,/push:\s*\n\s*branches: \[production\]/);
 assert.match(offlineYaml,/github\.event\.after == github\.sha && github\.run_attempt == '1'/);
 assert.match(offlineYaml,/ref: \$\{\{ github\.sha \}\}/);
 assert.doesNotMatch(offlineYaml,/\bsecrets\.|\benvironment:|node\s+scripts\/app-native-production-normal-execution\.cjs\s*$/m);
 assert.match(deployYaml,/github\.event_name == 'workflow_dispatch'/);
 assert.match(deployYaml,/github\.ref == 'refs\/heads\/main'/);
 assert.match(deployYaml,/github\.actor_id == '357278270'/);
 assert.match(deployYaml,/inputs\.expected_sha == github\.sha/);
 assert.match(deployYaml,/environment: app-native-business-production/);
 assert.ok(observerYaml);
 assert.match(observerYaml,/github\.event_name == 'push'/);
 assert.match(observerYaml,/github\.ref == 'refs\/heads\/production'/);
 assert.match(observerYaml,/github\.actor_id == '357278270'/);
 assert.match(observerYaml,/!github\.event\.created && !github\.event\.deleted && !github\.event\.forced/);
 assert.match(observerYaml,/github\.run_attempt == '1'/);
 assert.match(observerYaml,/github\.event\.after == github\.sha && github\.event\.before != github\.sha/);
 assert.match(observerYaml,/environment: app-native-business-production/);
 const [routeYaml,initialYaml]=observerYaml.split('      - name: Prepare existing pinned build dependencies (no production credentials)');
 assert.ok(initialYaml);
 assert.match(routeYaml,/id: route/);
 assert.match(routeYaml,/--select-production-push/);
 assert.doesNotMatch(routeYaml,/\bsecrets\.|\bvars\.|ZS_APP_PROD_|\bwrite\b|wrangler|clasp/);
 assert.equal((routeYaml.match(/^\s+run:/gm)||[]).length,1);
 const [prepareYaml,executionsYaml]=initialYaml.split('      - name: Separately approved initial-release closed update (revalidate before execution)');
 assert.ok(executionsYaml);
 const [executeYaml,publicExecuteYaml]=executionsYaml.split('      - name: Separately approved public ordinary update (revalidate before execution)');
 assert.ok(publicExecuteYaml);
 assert.match(prepareYaml,/if: steps\.route\.outputs\.mode == 'initial-release' \|\| steps\.route\.outputs\.mode == 'public-ordinary'/);
 assert.doesNotMatch(prepareYaml,/\bsecrets\.|\bvars\.|ZS_APP_PROD_/);
 assert.match(executeYaml,/if: steps\.route\.outputs\.mode == 'initial-release'\s*\n/);
 assert.match(executeYaml,/--execute-initial-release-production-push/);
 assert.doesNotMatch(executeYaml,/--execute-public-production-push/);
 assert.match(publicExecuteYaml,/if: steps\.route\.outputs\.mode == 'public-ordinary'\s*\n/);
 assert.match(publicExecuteYaml,/--execute-public-production-push/);
 assert.doesNotMatch(publicExecuteYaml,/--execute-initial-release-production-push/);
 for(const step of [executeYaml,publicExecuteYaml]){
  assert.match(step,/ZS_APP_PROD_EXPECTED_SHA: \$\{\{ github\.sha \}\}/);
  assert.equal((step.match(/^\s+run:/gm)||[]).length,1);
 }
 assert.equal((initialYaml.match(/^\s+run:/gm)||[]).length,3);
 assert.doesNotMatch(observerYaml,/\bwrite\b|continue-on-error/);
 assert.match(observerYaml,/persist-credentials: false/);
 assert.ok(migrationYaml);
 const [deployJob,lineJob]=deployYaml.split('\n  prepare_line_menu:\n');
 for(const job of [deployJob,lineJob])assert.match(job,/!inputs\.apac_data_migration/);
 assert.match(migrationYaml,/github\.event_name == 'workflow_dispatch'/);
 assert.match(migrationYaml,/github\.ref == 'refs\/heads\/main'/);
 assert.match(migrationYaml,/github\.run_attempt == '1'/);
 assert.match(migrationYaml,/github\.actor_id == '357278270'/);
 assert.match(migrationYaml,/github\.event\.sender\.id == 357278270/);
 assert.match(migrationYaml,/inputs\.expected_sha == github\.sha/);
 assert.match(migrationYaml,/inputs\.apac_data_migration/);
 for(const mode of ['ordinary_closed_update','initial_release_version_upload','initial_release_existing_version_deploy','initial_release_line_menu_prepare','initial_release_line_menu_inspect'])assert.ok(migrationYaml.includes('!inputs.'+mode));
 assert.match(migrationYaml,/environment: app-native-business-production/);
 assert.match(migrationYaml,/persist-credentials: false/);
 assert.match(migrationYaml,/node scripts\/app-native-production-apac-version\.cjs/);
 assert.doesNotMatch(migrationYaml,/ZS_APP_PROD_(?:KEY_SEED|LINE_LOGIN_CHANNEL_SECRET|MESSAGING_SECRET)/);
 assert.match(migrationYaml,/ref: fdded946e2b460e18ccfc5411cbea626c7a66460/);
 assert.match(migrationYaml,/path: apac-approved-source/);
 assert.equal((migrationYaml.match(/^\s+run:/gm)||[]).length,2);
 assert.doesNotMatch(migrationYaml,/d1\s+(?:execute|export)|node scripts\/app-native-production-apac-migration\.cjs/i);
 assert.match(migrationYaml,/One fixed APAC Version 9 operation with existing secrets and assets/);
 for(const job of [deployJob,lineJob,migrationYaml])assert.match(job,/!inputs\.initial_developer_reserve/);
 assert.ok(reservationYaml);
 for(const mode of ['apac_data_migration','ordinary_closed_update','initial_release_version_upload','initial_release_existing_version_deploy','initial_release_line_menu_prepare','initial_release_line_menu_inspect'])assert.ok(reservationYaml.includes('!inputs.'+mode));
 assert.match(reservationYaml,/github\.event_name == 'workflow_dispatch'/);
 assert.match(reservationYaml,/github\.ref == 'refs\/heads\/main'/);
 assert.match(reservationYaml,/github\.actor_id == '357278270'/);
 assert.match(reservationYaml,/github\.event\.sender\.id == 357278270/);
 assert.match(reservationYaml,/github\.run_attempt == '1'/);
 assert.match(reservationYaml,/inputs\.expected_sha == github\.sha/);
 assert.match(reservationYaml,/inputs\.initial_developer_reserve/);
 assert.match(reservationYaml,/environment: app-native-business-production/);
 assert.match(reservationYaml,/persist-credentials: false/);
 assert.match(reservationYaml,/node scripts\/app-native-production-developer-reservation-execution\.cjs/);
 assert.equal((reservationYaml.match(/^\s+run:/gm)||[]).length,1);
 assert.match(reservationYaml,/ZS_APP_PROD_KEY_SEED: \$\{\{ secrets\.ZS_APP_PROD_KEY_SEED \}\}/);
 assert.doesNotMatch(reservationYaml,/ZS_APP_PROD_(?:LINE_LOGIN_CHANNEL_SECRET|MESSAGING_SECRET|GAS_CLASPRC_JSON)|wrangler|clasp|d1\s+(?:execute|export)/i);
 const g=prepareNormalSources(input,read),dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-normal-')),db=new DatabaseSync(':memory:');
 const oldFetch=global.fetch;global.fetch=async()=>{throw Error('EXTERNAL_FETCH_FORBIDDEN')};
 try{
  for(const x of buildPlan().batch)db.prepare(x.sql).all(...x.params);
  fs.cpSync(path.join(root,'d1-staging'),path.join(dir,'d1-staging'),{recursive:true});
  const generated={'production-normal.generated.mjs':g.worker,'production-auth.generated.mjs':g.auth,'production-rich-menu-tabs.generated.mjs':g.tabs,'production-rich-menu.generated.mjs':g.menus,'production-line-messaging.generated.mjs':g.messaging,'line-messaging.mjs':g.messagingAlias,'runtime-identity.mjs':g.runtimeIdentity};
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
  // A purely fictional future production publication contract. No remote calls,
  // binding activation or release authorization are performed by this test.
  const stageSmash=await import(pathToFileURL(path.join(root,base,'my-smash-read.mjs')).href);
  const prodSmash=await import(pathToFileURL(path.join(dir,base,'my-smash-read.mjs')).href);
  const smashFlags=Object.fromEntries(['MEMBER_PUBLIC_ENABLED','ENABLED','STORE_ENABLED','IMAGE_ENABLED','MANAGED_ENABLED','MUTATIONS_ENABLED','VALIDATION_ONLY'].map(k=>['APP_NATIVE_MY_SMASH_'+k,'true']));
  const stageSmashEnv={...smashFlags,APP_NATIVE_LIFF_ID:'2012771887-50YzlwL5',APP_NATIVE_MESSAGING_CHANNEL_ID:'2012782629'};
  const prodSmashEnv={...env,...smashFlags,ZS_APP_PRODUCTION_RELEASE_ENABLED:'true',ZS_APP_PRODUCTION_MESSAGING_ENABLED:'true',APP_NATIVE_MESSAGING_CHANNEL_ID:input.messagingChannelId};
  assert.equal(stageSmash.mySmashMemberPublicEnabled(stageSmashEnv),true);
  assert.equal(stageSmash.mySmashMemberPublicEnabled(prodSmashEnv),false);
  assert.equal(prodSmash.mySmashMemberPublicEnabled(stageSmashEnv),false);
  assert.equal(prodSmash.mySmashMemberPublicEnabled(prodSmashEnv),true);
  for(const key of [...Object.keys(smashFlags),'ZS_APP_PRODUCTION_RELEASE_ENABLED','ZS_APP_PRODUCTION_MESSAGING_ENABLED','APP_NATIVE_LIFF_ENABLED','APP_NATIVE_BFF_ENABLED','APP_NATIVE_BUSINESS_ENABLED','LINE_LOGIN_CHANNEL_ID','APP_NATIVE_BFF_ORIGIN','ZS_APP_PRODUCTION_REVISION','APP_NATIVE_LIFF_ID','APP_NATIVE_MESSAGING_CHANNEL_ID']){
   for(const value of [undefined,'false'])assert.equal(prodSmash.mySmashMemberPublicEnabled({...prodSmashEnv,[key]:value}),false,key);
  }
  assert.equal(prodSmash.mySmashMemberPublicEnabled({...prodSmashEnv,...stageSmashEnv}),false);
  assert.equal(prodSmash.mySmashMemberPublicEnabled({...prodSmashEnv,APP_NATIVE_PARTICIPANT_TALL_LIFF_ID:'9000000001-Tall1234'}),false);
  for(const key of Object.keys(stageSmashEnv))assert.equal(stageSmash.mySmashMemberPublicEnabled({...stageSmashEnv,[key]:'false'}),false,key);
  assert.equal(reads,0);assert.equal(writes,0);
  const stageFriend=await import(pathToFileURL(path.join(root,base,'line-friendship.mjs')).href);
  const prodFriend=await import(pathToFileURL(path.join(dir,base,'line-friendship.mjs')).href);
  const bot='U'+'c'.repeat(32);
  const friendEnv={...prodSmashEnv,APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED:'true',APP_NATIVE_LINE_FRIENDSHIP_OBSERVATION_ENABLED:'true',APP_NATIVE_MESSAGING_BOT_ID:bot,APP_NATIVE_LINE_FRIENDSHIP_BOT_ID:bot};
  assert.equal(stageFriend.friendshipObservationEnabled({APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'true'}),true);
  assert.equal(stageFriend.friendshipObservationEnabled({APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED:'true',APP_NATIVE_LINE_FRIENDSHIP_OBSERVATION_ENABLED:'true'}),true);
  assert.equal(prodFriend.friendshipObservationEnabled(friendEnv),true);
  for(const key of ['ZS_APP_PRODUCTION_RELEASE_ENABLED','ZS_APP_PRODUCTION_MESSAGING_ENABLED','APP_NATIVE_LIFF_ENABLED','APP_NATIVE_BFF_ENABLED','APP_NATIVE_BUSINESS_ENABLED','LINE_LOGIN_CHANNEL_ID','APP_NATIVE_BFF_ORIGIN','ZS_APP_PRODUCTION_REVISION','APP_NATIVE_LIFF_ID','APP_NATIVE_MESSAGING_CHANNEL_ID','APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED','APP_NATIVE_LINE_FRIENDSHIP_OBSERVATION_ENABLED','APP_NATIVE_MESSAGING_BOT_ID','APP_NATIVE_LINE_FRIENDSHIP_BOT_ID']){
   for(const value of [undefined,'false'])assert.equal(prodFriend.friendshipObservationEnabled({...friendEnv,[key]:value}),false,key);
  }
  assert.equal(prodFriend.friendshipObservationEnabled({...friendEnv,APP_NATIVE_LINE_FRIENDSHIP_BOT_ID:'U'+'d'.repeat(32)}),false);
  assert.equal(prodFriend.friendshipObservationEnabled({...friendEnv,APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'true'}),false);
  assert.equal(prodFriend.friendshipObservationEnabled({...friendEnv,APP_NATIVE_TOURNAMENT_ENTRY_FRIENDSHIP_BOT_ID:bot}),false);
  assert.equal(prodFriend.friendshipObservationEnabled({...friendEnv,...stageSmashEnv}),false);
  assert.equal(await prodFriend.entryFollowerConfirmed(friendEnv,'U'+'a'.repeat(32)),false);
  const prodLine=await import(pathToFileURL(path.join(dir,base,'production-line-messaging.generated.mjs')).href);
  const aliasLine=await import(pathToFileURL(path.join(dir,base,'line-messaging.mjs')).href);
  const stageLine=await import(pathToFileURL(path.join(root,base,'line-messaging.mjs')).href);
  assert.equal(aliasLine.messagingReady,prodLine.messagingReady);
  assert.equal(aliasLine.handleLineWebhook,prodLine.handleLineWebhook);
  assert.equal(aliasLine.issueMessagingToken,prodLine.issueMessagingToken);
  assert.notEqual(stageLine.messagingReady,prodLine.messagingReady);
  const prodNotice=await import(pathToFileURL(path.join(dir,base,'notifications.mjs')).href);
  const prodGroup=await import(pathToFileURL(path.join(dir,base,'notification-group-binding.mjs')).href);
  const noticeEnv={...friendEnv,APP_NATIVE_MESSAGING_SECRET:'c'.repeat(32),APP_NATIVE_NOTIFICATION_ENABLED:'true',APP_NATIVE_NOTIFICATION_FOLLOW_SEND_ENABLED:'true',APP_NATIVE_NOTIFICATION_APPLICATION_SEND_ENABLED:'true',ZS_APP_PRODUCTION_CRON_ENABLED:'true'};
  assert.equal(prodLine.messagingReady(noticeEnv),true);
  assert.equal(stageLine.messagingReady(noticeEnv),false);
  assert.equal(prodNotice.notificationSendEnabled(noticeEnv),false);
  assert.equal(prodNotice.notificationFollowSendEnabled(noticeEnv),true);
  assert.equal(prodNotice.applicationNotificationSendEnabled(noticeEnv),true);
  assert.equal(prodGroup.approvedGroupScope(noticeEnv),true);
  for(const key of ['ZS_APP_PRODUCTION_RELEASE_ENABLED','ZS_APP_PRODUCTION_MESSAGING_ENABLED','APP_NATIVE_LIFF_ENABLED','APP_NATIVE_BFF_ENABLED','APP_NATIVE_BUSINESS_ENABLED','LINE_LOGIN_CHANNEL_ID','APP_NATIVE_BFF_ORIGIN','ZS_APP_PRODUCTION_REVISION','APP_NATIVE_LIFF_ID','APP_NATIVE_MESSAGING_CHANNEL_ID','ZS_APP_STAGE_MEMBER_ENABLED','APP_NATIVE_SETUP_ENABLED','APP_NATIVE_NOTIFICATION_ENABLED','APP_NATIVE_MESSAGING_BOT_ID','APP_NATIVE_MESSAGING_SECRET']){
   assert.equal(prodNotice.notificationFollowSendEnabled({...noticeEnv,[key]:undefined}),false,key);
   assert.equal(prodNotice.applicationNotificationSendEnabled({...noticeEnv,[key]:undefined}),false,key);
   assert.equal(prodGroup.approvedGroupScope({...noticeEnv,[key]:undefined}),false,key);
  }
  for(const patch of [{APP_NATIVE_NOTIFICATION_VALIDATION_DAY:'2026-11-28'},{APP_NATIVE_NOTIFICATION_GROUP_ID:'C'+'a'.repeat(32)},{APP_NATIVE_NOTIFICATION_SEND_ENABLED:'true'},{ZS_APP_STAGE_SETUP_ONLY:'true'},{ZS_APP_STAGE_AUTH_ONLY:'true'},{ZS_APP_STAGE_AUTOMATED_PROVISION:'true'},{APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'true'},{APP_NATIVE_MESSAGING_SECRET:noticeEnv.APP_NATIVE_LINE_CHANNEL_SECRET}]){
   const wrong={...noticeEnv,...patch};
   assert.equal(prodNotice.notificationSendEnabled(wrong),false);
   assert.equal(prodNotice.notificationFollowSendEnabled(wrong),false);
   assert.equal(prodNotice.applicationNotificationSendEnabled(wrong),false);
   assert.equal(prodGroup.approvedGroupScope(wrong),false);
   assert.equal(await prodNotice.notificationGroupTarget(wrong,d1),null);
  }
  const noCron={...noticeEnv,ZS_APP_PRODUCTION_CRON_ENABLED:undefined};
  assert.equal(prodNotice.notificationFollowSendEnabled(noCron),false);
  assert.equal(prodGroup.approvedGroupScope(noCron),false);
  assert.equal(prodNotice.applicationNotificationSendEnabled(noCron),true);
  assert.equal(prodNotice.applicationNotificationSendEnabled({...noticeEnv,APP_NATIVE_NOTIFICATION_APPLICATION_SEND_ENABLED:undefined}),false);
  assert.equal(prodNotice.notificationFollowSendEnabled({...noticeEnv,APP_NATIVE_NOTIFICATION_FOLLOW_SEND_ENABLED:undefined}),false);
  assert.equal(reads,0);assert.equal(writes,0);
  assert.equal((await call('/d1-app/v1/health',{...env,ZS_APP_PRODUCTION_REVISION:'b'.repeat(40)})).status,503);
  assert.equal(reads,0);
  assert.throws(()=>mod.default.scheduled(),/PRODUCTION_NOT_APPROVED/);
  assert.equal((await call('/d1-app/v1/health')).status,503);
  db.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES(?,?,?,1,1,?)").run('M-TEST','架空','U'+'a'.repeat(32),'カクウ');
  db.prepare("INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready',?,1,?,?)").run('M-TEST','ADMIN-TEST','2026-12-05T10:00:00Z');
  assert.equal((await call('/d1-app/v1/health')).status,503);
  db.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES('OPEN-TEST','2026-12-05','初期残高',0,0,0,'opening','confirmed',1,'M-TEST')").run();
  db.prepare("UPDATE app_setup_state SET state='ready',opening_row_id='OPEN-TEST',generation=2,operation_id='OPEN-OP',updated_at='2026-12-05T10:01:00Z' WHERE singleton_key='app'").run();
  // #1140: execute the actual shared QR module with each build's identity.
  // Only fictional SQLite rows; rollback the whole scenario before other tests.
  const stageMatch=await import(pathToFileURL(path.join(root,base,'match-native.mjs')).href);
  const prodMatch=await import(pathToFileURL(path.join(dir,base,'match-native.mjs')).href);
  const qrDb={
   prepare(query){const bound=(...args)=>({
    isRead:/^SELECT /i.test(query),
    async first(){return db.prepare(query).get(...args)??null;},
    async all(){return {success:true,results:db.prepare(query).all(...args)};},
    async run(){return {success:true,meta:{changes:Number(db.prepare(query).run(...args).changes)}};}
   });return {...bound(),bind:bound};},
   async batch(stmts){db.exec('SAVEPOINT qr_batch');try{const out=[];for(const stmt of stmts)out.push(stmt.isRead?await stmt.all():await stmt.run());db.exec('RELEASE qr_batch');return out;}catch(e){db.exec('ROLLBACK TO qr_batch; RELEASE qr_batch');throw e;}}
  };
  db.exec('SAVEPOINT qr_origin_fixture');
  try{
   const practiceId='PR-SYN-QR-1140',subject='U'+'a'.repeat(32),now=new Date('2026-12-16T00:00:00Z');
   db.prepare("INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,enabled,remark,version) VALUES(?,'2099-01-01','架空体育館','09:00','12:00',3,0,'',1)").run(practiceId);
   const {confirmAppNativeSchedule}=await import(pathToFileURL(path.join(dir,base,'schedule-confirm.mjs')).href);
   const confirmation=await confirmAppNativeSchedule({db:qrDb,verifiedLineSubject:subject,body:{practiceId,operationId:'OP-SYN-QR-1140-CONFIRM',expectedVersion:1},auditHmacKey:'b'.repeat(64),now});
   assert.equal(confirmation.data.version,2);
   const ctx={db:qrDb,verifiedLineSubject:subject,body:{practiceId,operationId:'OP-SYN-QR-1140-01'},auditHmacKey:'b'.repeat(64),now};
   const links=()=>db.prepare('SELECT COUNT(*) AS n FROM guest_links WHERE practice_id=?').get(practiceId).n;
   const audit=()=>db.prepare("SELECT COUNT(*) AS n FROM operation_audit WHERE target_id=? AND operation='match.share.issue'").get(practiceId).n;
   for(const [module,accepted,opposite] of [[stageMatch,stageOrigin,input.origin],[prodMatch,input.origin,stageOrigin]]){
    for(const origin of [opposite,accepted+'/',accepted+':8443',accepted.replace('https:','http:'),accepted+'.evil.invalid','https://example.invalid',undefined]){
     await assert.rejects(()=>module.issueMatchGuest({...ctx,origin,db:{prepare(){throw Error('DB access before origin rejection');}}}),e=>e.code==='unavailable',String(origin));
    }
   }
   assert.equal(links(),0);assert.equal(audit(),0);
   const prod=(await prodMatch.issueMatchGuest({...ctx,origin:input.origin})).data;
   assert.equal(new URL(prod.url).origin,input.origin);
   assert.equal(new URL(prod.url).pathname,'/d1-app/guest.html');
   assert.match(new URL(prod.url).hash,/^#t=[0-9a-f]{64}$/);
   assert.equal(Date.parse(prod.expiresAt)-now.getTime(),8*3600000);
   assert.deepEqual((await prodMatch.issueMatchGuest({...ctx,origin:input.origin})).data,prod);
   assert.equal(links(),1);assert.equal(audit(),1);
   const token=new URL(prod.url).hash.slice(3);
   const guest=(await prodMatch.readMatchGuest({db:qrDb,body:{token},now})).data;
   assert.equal(guest.state,'not_created');assert.deepEqual(guest.rounds,[]);
   assert.deepEqual(Object.keys(guest).sort(),['currentRound','expiresAt','practice','rounds','state']);
   assert.ok(!JSON.stringify(db.prepare('SELECT * FROM guest_links WHERE practice_id=?').all(practiceId)).includes(token));
   assert.ok(!JSON.stringify(db.prepare('SELECT * FROM operation_audit WHERE target_id=?').all(practiceId)).includes(token));
   const stage=(await stageMatch.issueMatchGuest({...ctx,body:{...ctx.body,operationId:'OP-SYN-QR-1140-02'},origin:stageOrigin})).data;
   assert.equal(new URL(stage.url).origin,stageOrigin);
   assert.notEqual(stage.url,prod.url);assert.equal(links(),2);assert.equal(audit(),2);
   await assert.rejects(()=>prodMatch.readMatchGuest({db:qrDb,body:{token},now:new Date(prod.expiresAt)}),e=>e.code==='forbidden');
  }finally{db.exec('ROLLBACK TO qr_origin_fixture; RELEASE qr_origin_fixture');}
  console.log('#1140 generated production/stage QR origin, uncreated match, exact replay, expiry and token privacy PASS');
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
  // GEN19: the release uses the existing authority, not the deferred shared-role candidate.
  // Exercise the exact production-generated HTTP routes with no session, a
  // syntactically valid but unissued session, and a wrong Origin. A pending
  // legacy developer row must not turn any of these into an authorized call.
  const bogusCookie='__Host-zs_app_browser='+'A'.repeat(43)+'; __Host-zs_app_session='+'B'.repeat(43);
  const deniedRoutes=[['auth/session','GET'],['developer/enroll','POST'],['developer/system-status','POST'],['developer/manual-member-register','POST'],['developer/passphrase-change','POST']];
  for(const [endpoint,method] of deniedRoutes){
   for(const [cookie,origin,expected] of [['',input.origin,401],[bogusCookie,input.origin,401],[bogusCookie,'https://wrong.example.invalid',403]]){
    const headers={'x-zs-request':'1',origin,'sec-fetch-site':'same-origin',...(cookie?{cookie}:{}),...(method==='POST'?{'content-type':'application/json','x-csrf-token':'fictional'}:{})};
    const response=await mod.handleProductionBusiness(new Request(input.origin+'/d1-app/v1/'+endpoint,{method,headers,...(method==='POST'?{body:'{}'}:{})}),env);
    assert.equal(response.status,expected,endpoint+' '+method+' '+expected);
   }
  }
  assert.equal(await authority.developerAuthorized(d1,subject,'M-TEST'),false);
  assert.equal(await authority.developerEnrollmentPending(d1,subject,'M-TEST'),true);
  assert.equal(writes,0);
  const access=await import(pathToFileURL(path.join(dir,base,'member-last-access.mjs')).href);
  const effective={...env,ZS_APP_STAGE_SCHEDULE_UI:'true',APP_NATIVE_MEMBER_ENABLED:'true',APP_NATIVE_LAST_ACCESS_ENABLED:'true'};
  assert.equal(access.lastAccessEnabled(effective),true);
  assert.equal(access.lastAccessEnabled({...effective,LINE_LOGIN_CHANNEL_ID:'wrong'}),false);
  assert.equal(access.lastAccessEnabled({...effective,APP_NATIVE_BFF_ORIGIN:stageOrigin}),false);
  assert.equal(access.lastAccessEnabled({...effective,ZS_APP_PRODUCTION_REVISION:'b'.repeat(40)}),false);
  assert.equal(access.lineLastAccessEnabled(effective),false);
  const lineAccessEnv={...noticeEnv,APP_NATIVE_LAST_ACCESS_ENABLED:'true'};
  assert.equal(access.lineLastAccessEnabled(lineAccessEnv),true);
  for(const patch of [{ZS_APP_PRODUCTION_RELEASE_ENABLED:'false'},{ZS_APP_PRODUCTION_MESSAGING_ENABLED:'false'},{APP_NATIVE_LAST_ACCESS_ENABLED:'false'},{LINE_LOGIN_CHANNEL_ID:'wrong'},{APP_NATIVE_BFF_ORIGIN:stageOrigin},{ZS_APP_STAGE_SETUP_ONLY:'true'},{ZS_APP_STAGE_MEMBER_ENABLED:'false'}])assert.equal(access.lineLastAccessEnabled({...lineAccessEnv,...patch}),false);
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
  assert.equal(writes,0);
  // Exact three-object addition to the existing 60-table production fixture.
  const friendship=prepareInitialFriendshipSchema();
  assert.equal(friendship.deploymentAllowed,false);
  const catalog=()=>db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE substr(name,1,7)<>'sqlite_' AND sql IS NOT NULL ORDER BY type,name").all().map(x=>[x.type,x.name,x.tbl_name,x.sql]);
  const snapshot=catalog();
  assert.equal(snapshot.filter(x=>x[0]==='table').length,60);
  assert.equal(snapshot.some(x=>x[1].startsWith('app_entry_')),false);
  const initial=()=>['members','ledger_rows','app_setup_state','operation_audit'].map(t=>db.prepare('SELECT * FROM '+t+' ORDER BY rowid').all());
  const initialRows=initial();
  db.exec('SAVEPOINT friendship_candidate');
  try{
   for(const sql of friendship.sql)db.exec(sql);
   const after=catalog(),added=after.filter(x=>!snapshot.some(y=>y[1]===x[1]));
   assert.deepEqual(added,friendship.objects);
   assert.deepEqual(after.filter(x=>snapshot.some(y=>y[1]===x[1])),snapshot);
   assert.deepEqual(initial(),initialRows);
   assert.equal(db.prepare('SELECT COUNT(*) AS n FROM app_entry_friendship').get().n,0);
   const insertEvidence=()=>db.prepare("INSERT INTO app_entry_friendship VALUES('M-FO','"+"c".repeat(64)+"',1,1,'follow')").run();
   const countEvidence=()=>db.prepare('SELECT COUNT(*) AS n FROM app_entry_friendship').get().n;
   db.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES(?,?,?,1,0,?)").run('M-FO','架空','U'+'e'.repeat(32),'カクウ');
   insertEvidence();assert.equal(countEvidence(),1);
   // GEN68: logical restoration rehearsal only, on the exact 61-table local
   // production schema. No Cloudflare client, real SQL dump or credentials.
   // Reuse existing local fixtures; do not treat this as proof of D1 export format.
   db.exec('SAVEPOINT apac_restore_fixture');
   const restored=new DatabaseSync(':memory:');
   try{
    const a='a'.repeat(64),b='b'.repeat(64),c='c'.repeat(64),d='d'.repeat(64),e='e'.repeat(64);
    db.prepare('INSERT INTO app_auth_browsers(browser_hash,expires_at) VALUES(?,?)').run(a,1900000000000);
    db.prepare('INSERT INTO app_liff_challenges(challenge_hash,browser_hash,expires_at,claimed_at,completed_at) VALUES(?,?,?,?,?)').run(b,a,1900000000000,1800000000000,1800000000001);
    db.prepare('INSERT INTO app_liff_sessions(session_hash,challenge_hash,browser_hash,access_hash,subject_ciphertext,csrf_hash,expires_at) VALUES(?,?,?,?,?,?,?)').run(c,b,a,d,'fictional-ciphertext-not-a-session',e,1900000000000);
    db.prepare('INSERT INTO app_member_last_access VALUES(?,?)').run('M-TEST',1800000000000);
    const audit=db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'notification.setting','M-TEST',?,'notifications:admin:application:M-TEST',?)");
    // Deliberately use IDs that sort opposite to their insertion order.
    audit.run('TEST-Z','2026-12-05T10:02:00Z','{"response":{"enabled":true,"version":1}}');
    audit.run('TEST-A','2026-12-05T10:03:00Z','{"response":{"enabled":false,"version":2}}');
    const {initialFriendshipSchemaPlan}=require('../scripts/app-native-production-last-access-schema.cjs');
    const objects=initialFriendshipSchemaPlan().objects;
    const tables=objects.filter(o=>o.type==='table');
    assert.equal(tables.length,61);assert.equal(objects.length,166);
    assert.deepEqual(catalog(),objects.map(o=>[o.type,o.name,o.tbl_name,o.sql]));
    assert.ok(tables.every(o=>!/^CREATE VIRTUAL TABLE/i.test(o.sql)));
    const ident=n=>'"'+n.replaceAll('"','""')+'"';
    const rows=(conn,o)=>{
     // Application uses ORDER BY rowid for newest audit/config records.
     const stmt=conn.prepare('SELECT * FROM '+ident(o.name)+(/\bWITHOUT ROWID\b/i.test(o.sql)?'':' ORDER BY rowid'));
     stmt.setReadBigInts(true);
     return stmt.all();
    };
    restored.exec('PRAGMA foreign_keys=ON; BEGIN; PRAGMA defer_foreign_keys=ON');
    for(const o of tables)restored.exec(o.sql);
    for(const o of objects.filter(o=>o.type==='index'))restored.exec(o.sql);
    for(const o of tables){
     const cols=restored.prepare('PRAGMA table_xinfo('+ident(o.name)+')').all().filter(x=>x.hidden===0).map(x=>x.name);
     const insert=restored.prepare('INSERT INTO '+ident(o.name)+' ('+cols.map(ident).join(',')+') VALUES ('+cols.map(()=>'?').join(',')+')');
     for(const row of rows(db,o))insert.run(...cols.map(k=>row[k]));
    }
    for(const o of objects.filter(o=>o.type==='trigger'))restored.exec(o.sql);
    assert.deepEqual(restored.prepare('PRAGMA foreign_key_check').all(),[]);
    restored.exec('COMMIT');
    assert.equal(restored.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
    assert.deepEqual(restored.prepare("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE substr(name,1,7)<>'sqlite_' AND sql IS NOT NULL ORDER BY type,name").all().map(x=>[x.type,x.name,x.tbl_name,x.sql]),catalog());
    for(const o of tables)assert.deepEqual(rows(restored,o),rows(db,o),o.name);
    assert.equal(restored.prepare("SELECT operation_id FROM operation_audit WHERE operation='notification.setting' ORDER BY rowid DESC LIMIT 1").get().operation_id,'TEST-A');
    assert.throws(()=>restored.prepare("DELETE FROM members WHERE member_id='M-TEST'").run(),/P39_LAST_ADMIN_PROTECTED/);
    assert.throws(()=>restored.prepare("DELETE FROM members WHERE member_id='M-FO'").run(),/MEMBER_DELETE_GUARD/);
    const {publicBindingPlan}=require('../scripts/app-native-production-normal-package.cjs');
    const nextDb='dddddddd-dddd-dddd-dddd-dddddddddddd';
    const prior=publicBindingPlan(input,{lastAccessSchemaVerified:true}).bindings;
    const next=publicBindingPlan({...input,databaseId:nextDb},{lastAccessSchemaVerified:true}).bindings;
    assert.deepEqual(next,prior.map(x=>x.name==='APP_NATIVE_BFF_DB'?{...x,id:nextDb}:x));
    assert.throws(()=>publicBindingPlan({...input,databaseId:input.protected.databaseIds[0]},{lastAccessSchemaVerified:true}));
    console.log('GEN68 fictional production logical restore: 61 tables, 166 objects, typed rows/order, foreign keys, integrity, member guard and binding-only delta PASS');
   }finally{restored.close();db.exec('ROLLBACK TO apac_restore_fixture; RELEASE apac_restore_fixture');}

   db.prepare('UPDATE members SET line_user_id=? WHERE member_id=?').run('U'+'f'.repeat(32),'M-FO');assert.equal(countEvidence(),0);
   insertEvidence();db.prepare("UPDATE members SET active=0 WHERE member_id='M-FO'").run();assert.equal(countEvidence(),0);
   assert.throws(()=>db.prepare("DELETE FROM members WHERE member_id='M-FO'").run(),/MEMBER_DELETE_GUARD/);
   assert.throws(()=>db.exec(friendship.sql[0]));
  }finally{db.exec('ROLLBACK TO friendship_candidate; RELEASE friendship_candidate');}
  assert.deepEqual(catalog(),snapshot);assert.deepEqual(initial(),initialRows);
  const assets=require('../scripts/app-native-legacy-assets.cjs').legacyAssets(root),converted=prepareNormalAssets(input,read,assets);
  for(const k of ['d1-live-transport.js','d1-registration-transport.js']){assert.ok(converted[k].includes('location.origin!=='+JSON.stringify(input.origin)));assert.ok(!converted[k].includes(spec.stageWorker));}
  assert.equal(Object.keys(converted).length,Object.keys(assets).length);
  assert.deepEqual(convertNormalAssets(g,assets),converted);
  // Initial release candidate is NEVER selected by the closed package.
  const release=prepareInitialReleaseSources(input,read),releaseDir=path.join(dir,'release-fixture');
  assert.equal(release.releaseAllowed,false);assert.equal(release.deploymentAllowed,false);
  fs.cpSync(path.join(root,'d1-staging'),path.join(releaseDir,'d1-staging'),{recursive:true});
  const releaseFiles={'production-normal.generated.mjs':release.worker,'production-auth.generated.mjs':release.auth,'production-rich-menu-tabs.generated.mjs':release.tabs,'production-rich-menu.generated.mjs':release.menus,'production-line-messaging.generated.mjs':release.messaging,'line-messaging.mjs':release.messagingAlias,'runtime-identity.mjs':release.runtimeIdentity};
  for(const [p,src] of Object.entries(releaseFiles))fs.writeFileSync(path.join(releaseDir,base,p),src);
  const load=p=>import(pathToFileURL(path.join(releaseDir,base,p)).href);
  const live=await load('production-normal.generated.mjs'),menus=await load('production-rich-menu.generated.mjs'),tabs=await load('production-rich-menu-tabs.generated.mjs'),line=await load('production-line-messaging.generated.mjs');
  const stageTabs=await import(pathToFileURL(path.join(root,base,'rich-menu-tabs.mjs')).href);
  await require('./check-app-native-production-full-menu.cjs').verifyFullMenu(input,tabs,menus,line,stageTabs,12);
  // GEN49: real generated V12 catalog against an entirely local provider.
  // Preserve the legacy default, webhook, names and aliases, never link users.
  const {prepareProductionMenuCandidate}=require('../scripts/app-native-production-full-menu.cjs');
  const legacyInput={...input,messagingChannelId:'2012596717',legacyLine:{messagingChannelId:'2012596717',providerId:'2005805063',botBasicId:'@983lkprz',source:'confirmed-old-gas-official-account',approval:'20261202-legacy-official-account-only'}};
  const oldMenuId='richmenu-'+'f'.repeat(32),oldRecord={richMenuId:oldMenuId,name:'旧運用'};
  const oldAlias={richMenuAliasId:'legacy-menu',richMenuId:oldMenuId},oldWebhook={endpoint:'https://legacy.example.invalid/webhook',active:true};
  for(const mode of ['create','partial','wrong-bot','unknown-upload','old-drift','reuse','rate-limit','retry-after','redirect','bad-create-id','old-create-id']){
   const records=[oldRecord],aliases=[oldAlias],pngs=new Map(),methods=[];let renderCalls=0,mutations=0;
   const png=Buffer.alloc(128);png.set([137,80,78,71,13,10,26,10]);png.writeUInt32BE(1200,16);png.writeUInt32BE(810,20);
   const entries=[['registration',menus.productionMenuDefinitions().registration],...Object.entries(menus.productionMenuDefinitions().tabs)];
   if(mode==='partial')records.push({...entries[0][1],richMenuId:'richmenu-'+'a'.repeat(32)});
   if(mode==='reuse')for(const [i,[k,d]] of entries.entries()){const id='richmenu-'+(i+1).toString(16).padStart(32,'0');records.push({...d,richMenuId:id});aliases.push({richMenuAliasId:k==='registration'?menus.registrationAlias:tabs.tabAlias(k,12),richMenuId:id});pngs.set(id,png);}
   const fixture=async(u,o)=>{const p=new URL(u).pathname;methods.push(o.method+' '+p);
    if(o.method==='GET'){
     if(p==='/v2/bot/info')return Response.json({userId:mode==='wrong-bot'?'U'+'f'.repeat(32):bot,basicId:'@983lkprz'});
     if(p==='/v2/bot/channel/webhook/endpoint')return Response.json(oldWebhook);
     if(p==='/v2/bot/richmenu/list')return Response.json({richmenus:mode==='old-drift'&&mutations?records.map(r=>r.richMenuId===oldMenuId?{...r,name:'changed'}:r):records});
     if(p==='/v2/bot/richmenu/alias/list')return Response.json({aliases});
     if(p==='/v2/bot/user/all/richmenu')return Response.json({richMenuId:oldMenuId});
     if(p.endsWith('/content')){const id=p.split('/')[4];if(!pngs.has(id))return new Response(null,{status:404});return new Response(pngs.get(id));}
    }
    if(o.method==='POST'){mutations++;
     if(p==='/v2/bot/richmenu'){if(mode==='rate-limit')return new Response(null,{status:429});if(mode==='retry-after')return Response.json({},{headers:{'retry-after':'1'}});if(mode==='redirect')return new Response(null,{status:302,headers:{location:'https://example.invalid/'}});if(mode==='bad-create-id')return Response.json({richMenuId:'invalid'});if(mode==='old-create-id')return Response.json({richMenuId:oldMenuId});const id='richmenu-'+records.length.toString(16).padStart(32,'0');records.push({...JSON.parse(o.body),richMenuId:id});return Response.json({richMenuId:id});}
     if(p.endsWith('/content')){const id=p.split('/')[4];pngs.set(id,Buffer.from(o.body));if(mode==='unknown-upload')throw Error('unknown');return Response.json({});}
     if(p==='/v2/bot/richmenu/alias'){aliases.push(JSON.parse(o.body));return Response.json({});}
    }
    throw Error('unexpected '+p);
   };
   const execute=()=>prepareProductionMenuCandidate(legacyInput,{menus,tabs,token:'t'.repeat(60),linkedBotId:bot,fetcher:fixture,assertScope:async()=>true,renderMenu:()=>{renderCalls++;return png}});
   if(mode==='create'||mode==='reuse'){const r=await execute();assert.equal(r.created,mode==='create'?25:0);assert.equal(r.reused,mode==='reuse'?25:0);assert.equal(r.mutationCount,mode==='create'?75:0);assert.equal(r.images,7);assert.equal(r.linked,0);assert.equal(r.remoteAuthorized,false);assert.equal(r.publicationAllowed,false);assert.equal(records.length,26);assert.equal(aliases.length,26);}
   else{await assert.rejects(execute);assert.equal(mutations,mode==='unknown-upload'?2:mode==='old-drift'?50:['rate-limit','retry-after','redirect','bad-create-id','old-create-id'].includes(mode)?1:0);}
   assert.equal(renderCalls,7);assert.deepEqual(records[0],oldRecord);assert.deepEqual(aliases[0],oldAlias);assert.ok(!methods.some(x=>/^(?:POST|PUT|DELETE) \/v2\/bot\/(?:user|channel|message)/.test(x)));
  }
  await require('./check-app-native-production-line-menu-transport.cjs').verifyTransport();
  await require('./check-app-native-production-line-menu-execution.cjs').verifyLineMenuExecution(root);
  console.log('GEN49/54 production menu candidate: 25 additive or complete reuse, 7 render groups, legacy preserved, partial/wrong bot/unknown/drift denied PASS');
  const defs=menus.productionMenuDefinitions();assert.equal(Object.keys(defs.tabs).length,24);
  for(const d of Object.values(defs.tabs))assert.ok(d.areas.every(a=>!a.action.uri?.includes('tournamentEntry')));
  assert.equal((await live.default.fetch(req('/d1-app/'),noticeEnv)).status,503);
  assert.throws(()=>live.default.scheduled(),/PRODUCTION_NOT_APPROVED/);
  const {initialReleaseConnectionPlan,publicBindingPlan}=require('../scripts/app-native-production-normal-package.cjs');
  const connection=initialReleaseConnectionPlan(input,{messagingBotId:bot,linkedBotId:bot});
  assert.equal(connection.publicationAllowed,false);assert.equal(connection.deploymentAllowed,false);
  assert.equal(publicBindingPlan(input,{lastAccessSchemaVerified:true}).bindings.find(b=>b.name==='ZS_APP_PRODUCTION_RELEASE_ENABLED').text,'false');
  assert.ok(!Object.hasOwn(connection.desiredPlain,'ZS_APP_PRODUCTION_RELEASE_ENABLED'));
  assert.ok(!Object.hasOwn(connection.desiredPlain,'APP_NATIVE_MESSAGING_SECRET'));
  assert.throws(()=>initialReleaseConnectionPlan(input,{messagingBotId:bot,linkedBotId:'U'+'d'.repeat(32)}),/FRIENDSHIP_LINK/);
  assert.throws(()=>initialReleaseConnectionPlan(input,{messagingBotId:bot}),/FRIENDSHIP_LINK/);
  assert.equal(connection.fullEndpoint,input.origin+'/d1-app/liff/');
  assert.equal(connection.callback,input.origin+'/d1-app/v1/auth/callback');
  assert.deepEqual(connection.cron,['0 15 * * *','0-9 3 * * *']);
  const plannedEnv={...env,...connection.desiredPlain,ZS_APP_PRODUCTION_RELEASE_ENABLED:connection.releaseFlagRequired,APP_NATIVE_MESSAGING_SECRET:'c'.repeat(32),APP_NATIVE_NOTIFICATION_ENABLED:'true'};
  assert.equal(live.initialReleaseReady(plannedEnv),true);
  assert.equal(live.initialReleaseReady({...plannedEnv,APP_NATIVE_MESSAGING_SECRET:undefined}),false);
  assert.equal(live.initialReleaseReady({...plannedEnv,APP_NATIVE_LINE_FRIENDSHIP_BOT_ID:'U'+'d'.repeat(32)}),false);
  assert.equal(live.initialReleaseReady({...plannedEnv,ZS_APP_PRODUCTION_RELEASE_ENABLED:'false'}),false);
  const relEnv={...plannedEnv,APP_NATIVE_LINE_FRIENDSHIP_OBSERVATION_ENABLED:'false',APP_NATIVE_LAST_ACCESS_ENABLED:'true'};
  console.log('GEN44 connection plan: fixed production identity, explicit desired flags, no activation/secret values, mismatch denied PASS');
  const relCall=(p,e=relEnv,m='GET')=>live.handleProductionBusiness(req(p,m),e);
  const beforeRelease=reads;
  for(const patch of [{ZS_APP_PRODUCTION_RELEASE_ENABLED:'false'},{ZS_APP_PRODUCTION_REVISION:'b'.repeat(40)},{ZS_APP_STAGE_SETUP_ONLY:'true'},{APP_NATIVE_NOTIFICATION_SEND_ENABLED:'true'},{APP_NATIVE_NOTIFICATION_GROUP_ID:'C'+'a'.repeat(32)},{APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'true'},{APP_NATIVE_PARTICIPANT_TALL_LIFF_ID:'9000000001-Tall1234'}])assert.equal((await relCall('/d1-app/v1/health',{...relEnv,...patch})).status,503);
  assert.equal(reads,beforeRelease);
  assert.equal((await relCall('/d1-app/v1/health')).status,200);
  assert.equal((await relCall('/d1-app/setup/')).status,404);
  assert.equal((await relCall('/d1-app/v1/tournament-entry/list',relEnv,'POST')).status,404);
  assert.equal((await relCall('/d1-app/v1/health',{...relEnv,APP_NATIVE_LINE_FRIENDSHIP_OBSERVATION_ENABLED:'true'})).status,503);
  db.exec('SAVEPOINT release_friendship');
  try{for(const sql of friendship.sql)db.exec(sql);assert.equal((await relCall('/d1-app/v1/health',{...relEnv,APP_NATIVE_LINE_FRIENDSHIP_OBSERVATION_ENABLED:'true'})).status,200);}
  finally{db.exec('ROLLBACK TO release_friendship; RELEASE release_friendship');}
  // Use actual generated HTTP route, existing LINE signature/destination checks,
  // and a strictly local fake provider, never the real LINE service.
  const {createHmac}=require('node:crypto'),now=new Date('2026-12-07T06:00:00Z'),event={destination:bot,events:[{type:'message',mode:'active',source:{type:'user',userId:subject},timestamp:now.getTime(),replyToken:'r'.repeat(32),message:{type:'text',text:'参加者一覧'}}]};
  let calls=0;const fake=async(u,o)=>{calls++;const p=new URL(u).pathname;if(p==='/oauth2/v3/token')return Response.json({access_token:'t'.repeat(60),token_type:'Bearer',expires_in:600});if(p==='/v2/bot/message/reply'){assert.match(JSON.parse(o.body).messages[0].text,/参加者一覧/);return Response.json({});}throw Error('UNEXPECTED_PROVIDER');};
  const signed=(body,signature)=>new Request(input.origin+'/d1-app/v1/line/webhook',{method:'POST',headers:{'x-line-signature':signature??createHmac('sha256',relEnv.APP_NATIVE_MESSAGING_SECRET).update(body).digest('base64')},body});
  assert.equal((await live.handleProductionBusiness(signed(JSON.stringify(event),'invalid'),relEnv,{clock:()=>now,fetchImpl:fake})).status,401);
  assert.equal((await live.handleProductionBusiness(signed(JSON.stringify({...event,destination:'U'+'f'.repeat(32)})),relEnv,{clock:()=>now,fetchImpl:fake})).status,403);
  assert.equal(calls,0);
  assert.equal((await live.handleProductionBusiness(signed(JSON.stringify(event)),relEnv,{clock:()=>now,fetchImpl:fake})).status,200);
  assert.equal(calls,2);
  // Existing daily/25th and absence functions on the real fixture schema.
  // Empty practices/attendance must perform no mutations.
  let cronReads=0,cronWrites=0;
  const cronDb={prepare(sql){let args=[];return {bind(...a){args=a;return this},async first(){cronReads++;return db.prepare(sql).get(...args)??null},async all(){cronReads++;return {success:true,results:db.prepare(sql).all(...args)}},async run(){cronWrites++;throw Error('UNEXPECTED_WRITE')}}},async batch(){cronWrites++;throw Error('UNEXPECTED_WRITE')}};
  const cronEnv={...relEnv,APP_NATIVE_BFF_DB:cronDb};
  const daily={cron:live.BUSINESS_STAGE_CRON,scheduledTime:Date.parse('2026-12-24T15:00:00Z')},at=()=>new Date(daily.scheduledTime);
  assert.deepEqual(await live.handleProductionScheduledCandidate(daily,{...cronEnv,ZS_APP_PRODUCTION_CRON_ENABLED:undefined},{clock:at,fetchImpl:fake}),{ok:true,skipped:true});
  await assert.rejects(live.handleProductionScheduledCandidate({...daily,cron:live.BUSINESS_STAGE_LEGACY_CRON},cronEnv,{clock:at,fetchImpl:fake}),/PRODUCTION_CRON_NO_GO/);
  await assert.rejects(live.handleProductionScheduledCandidate(daily,{...cronEnv,ZS_APP_PRODUCTION_RELEASE_ENABLED:'false'},{clock:at,fetchImpl:fake}),/PRODUCTION_CRON_NO_GO/);
  assert.equal(cronReads,0);
  const dailyResult=await live.handleProductionScheduledCandidate(daily,cronEnv,{clock:at,fetchImpl:fake});
  assert.equal(dailyResult.checked,0);assert.equal(dailyResult.unknown,0);assert.ok(dailyResult.attendanceAutoAbsent);
  const notify={cron:live.BUSINESS_STAGE_NOTIFICATION_CRON,scheduledTime:daily.scheduledTime};
  assert.deepEqual(await live.handleProductionScheduledCandidate(notify,{...cronEnv,APP_NATIVE_NOTIFICATION_FOLLOW_SEND_ENABLED:undefined},{clock:at,fetchImpl:fake}),{ok:true,skipped:true});
  assert.equal(cronWrites,0);assert.equal(calls,2);assert.equal(writes,0);
  // #731 intermediate production-core source candidate only. The existing
  // package builder still uses the original V12/closed generators.
  const core=require('../scripts/app-native-production-entry-core.cjs').prepareOfflineEntryCoreSources(input,read);
  // Both authenticated entry dispatch paths MUST pass the same transformed
  // policy helper. Neither cold optimization nor an overlap fallback may
  // bypass the exact core route/lookup/title restrictions.
  assert.match(core.auth,/function entryRouteGate\(env,c,entryRoute\)\{\s*if\(entryRoute&&\(!entryEnabled\(env,c\)\|\|!/);
  assert.match(core.auth,/entryRouteGate\(env,c,entry\);/);
  assert.match(core.auth,/entryRouteGate\(env,c,entryRoute\);/);
  assert.match(core.auth,/async function entryLookupGate\(c,s,entryRoute,body,developerOnly\)\{\s*if\(entryRoute\?\.name==='lookup'&&!/);
  assert.match(core.auth,/developerOnly=await entryLookupGate\(c,s,entry,body,developerOnly\);/);
  assert.match(core.auth,/developerOnly=await entryLookupGate\(c,s,entryRoute,body,developerOnly\);/);
  assert.match(core.auth,/const entryTitleOptions=\(env,c\)=>\(\{entryTitlesEnabled:false\}\);/);
  assert.equal((core.auth.match(/\.\.\.entryTitleOptions\(env,c\)/g)||[]).length,2);

  const coreDir=path.join(dir,'entry-core-fixture');
  fs.cpSync(path.join(root,'d1-staging'),path.join(coreDir,'d1-staging'),{recursive:true});
  const coreFiles={'production-normal.generated.mjs':core.worker,'production-auth.generated.mjs':core.auth,'production-rich-menu-tabs.generated.mjs':core.tabs,'production-rich-menu.generated.mjs':core.menus,'production-line-messaging.generated.mjs':core.messaging,'line-messaging.mjs':core.messagingAlias,'runtime-identity.mjs':core.runtimeIdentity,'line-friendship.mjs':core.friendship,'tournament-entry-navigation.mjs':core.navigation,'tournament-entry-native.mjs':core.entryNative};
  for(const [p,src] of Object.entries(coreFiles))fs.writeFileSync(path.join(coreDir,base,p),src);
  const loadCore=p=>import(pathToFileURL(path.join(coreDir,base,p)).href);
  const coreWorker=await loadCore('production-normal.generated.mjs'),coreIdentity=await loadCore('runtime-identity.mjs'),coreLine=await loadCore('line-messaging.mjs'),coreNotice=await loadCore('notifications.mjs'),coreFriend=await loadCore('line-friendship.mjs'),coreNav=await loadCore('tournament-entry-navigation.mjs'),coreNative=await loadCore('tournament-entry-native.mjs');
  const coreEnv={...relEnv,APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED:'false'};
  assert.match(core.auth,/const entryDutyIntegrated=\(\)=>false;/);assert.match(core.auth,/tournamentAvailable:bound&&m\?\.active===1&&m\?\.is_admin===1&&!entryDutyIntegrated\(env,c\)/);
  assert.equal(core.releaseAllowed,false);assert.equal(core.deploymentAllowed,false);
  assert.equal(live.initialReleaseReady(coreEnv),false);
  assert.equal(coreWorker.initialReleaseReady(coreEnv),true);
  assert.equal(coreWorker.initialReleaseReady(relEnv),true);
  assert.equal(coreIdentity.productionEntryCoreReady(relEnv),false);
  assert.equal(coreIdentity.productionEntryCoreReady(coreEnv),true);
  assert.equal(coreLine.messagingReady(coreEnv),true);
  assert.equal(coreNotice.notificationFollowSendEnabled(coreEnv),true);
  assert.equal(coreNotice.applicationNotificationSendEnabled(coreEnv),true);
  assert.equal(coreNotice.notificationSendEnabled(coreEnv),false);
  const coreFriendEnv={...coreEnv,APP_NATIVE_LINE_FRIENDSHIP_OBSERVATION_ENABLED:'true'};
  assert.equal(coreWorker.initialReleaseReady(coreFriendEnv),true);
  assert.equal(coreFriend.friendshipObservationEnabled(coreFriendEnv),true);
  assert.equal(coreFriend.friendshipObservationEnabled({...coreFriendEnv,APP_NATIVE_LINE_FRIENDSHIP_BOT_ID:'U'+'d'.repeat(32)}),false);
  const coreReadStart=reads;
  for(const patch of [{APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED:'true'},{APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:undefined},{APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED:'true'},{APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED:'true'},{APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED:'true'},{APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_ENABLED:'true'},{APP_NATIVE_TOURNAMENT_ENTRY_UNKNOWN_ENABLED:'true'},{ZS_APP_PRODUCTION_REVISION:'b'.repeat(40)},{APP_NATIVE_LIFF_ID:'9000000001-Wrong123'},{ZS_APP_STAGE_AUTH_ONLY:'true'},{ZS_APP_STAGE_CRON_ENABLED:'true'},{APP_NATIVE_PARTICIPANT_TALL_LIFF_ID:'9000000001-Tall1234'},{ZS_APP_PRODUCTION_RELEASE_ENABLED:'false'}]){
   const wrong={...coreEnv,...patch};
   assert.equal(coreIdentity.productionEntryCoreReady(wrong),false);
   assert.equal(coreWorker.initialReleaseReady(wrong),false);
   assert.equal((await coreWorker.handleProductionBusiness(req('/d1-app/v1/health'),wrong)).status,503);
  }
  assert.equal(reads,coreReadStart);
  assert.equal((await coreWorker.default.fetch(req('/d1-app/'),coreEnv)).status,503);
  assert.throws(()=>coreWorker.default.scheduled(),/PRODUCTION_NOT_APPROVED/);
  assert.equal((await coreWorker.handleProductionBusiness(req('/d1-app/v1/health'),coreEnv)).status,200);
  assert.equal((await coreWorker.handleProductionBusiness(req('/d1-app/v1/tournament-entry/list','POST'),relEnv)).status,404);
  for(const endpoint of ['history','notice','duty','unknown']){
   const r=await coreWorker.handleProductionBusiness(req('/d1-app/v1/tournament-entry/'+endpoint,'POST'),coreEnv);
   assert.equal(r.status,404,endpoint);
  }
  const coreRequest=new Request(input.origin+'/d1-app/v1/tournament-entry/list',{method:'POST',headers:{'x-zs-request':'1',origin:input.origin,'sec-fetch-site':'same-origin','content-type':'application/json','x-csrf-token':'fictional'},body:'{}'});
  assert.equal((await coreWorker.handleProductionBusiness(coreRequest,coreEnv)).status,401);
  await assert.rejects(coreWorker.handleProductionScheduledCandidate({cron:'*/5 * * * *',scheduledTime:daily.scheduledTime},coreEnv,{clock:at,fetchImpl:fake}),/PRODUCTION_CRON_NO_GO/);
  const oldHistory='entry=tournamentEntry&view=history&returnTo=smash',entryPath='/d1-app/liff/tournament-entry.html?returnTo=smash';
  assert.equal(coreNav.entryLaunchTarget('?'+oldHistory,true),entryPath);
  assert.equal(coreNav.entryLaunchTarget('?liff.state='+encodeURIComponent('?'+oldHistory),true),entryPath);
  assert.equal(coreNav.entryPageSelection('?view=history&returnTo=smash').path,entryPath);
  assert.equal(coreNav.entryRegistrationSelection('?'+oldHistory).path,entryPath);
  assert.equal(coreNav.entryLaunchTarget('?entry=tournamentEntry&view=history&view=manage',true),null);
  assert.equal(coreNav.entryLaunchTarget('?entry=tournamentEntry&view=history&returnTo=management',true),null);
  assert.equal(coreNav.entryLaunchTarget('?entry=tournamentEntry&view=manage&returnTo=management',true),'/d1-app/liff/tournament-entry.html?view=manage&returnTo=management');
  assert.equal(coreNav.entryLaunchTarget('?'+oldHistory,false),null);
  // Actual generated profile SQL uses the canonical manual basis and an
  // empty event/notice projection; no tournament-derived rank is applied.
  const statements=coreNative.entryProfileStatements({prepare(sql){return {bind(...params){return {sql,params}}}}},now,true);
  assert.equal(statements.length,5);
  assert.match(statements[2].sql,/WHERE 0 AND a\.status='approved'/);
  assert.match(statements[3].sql,/app_entry_rank_operations/);
  assert.equal(statements[4].sql,'SELECT NULL AS target,0 AS enabled,0 AS version WHERE 0');
  const projected=coreNative.projectEntryProfiles([[{member_id:'M-TEST',display_name:'架空',name_kana:'カクウ',is_admin:1,version:1,gender:'male',birth_date:null}],[],[],[{member_id:'M-TEST',rank_kind:'singles',rank:'3部',version:1,manual_day:'2026-12-01',reason:'手動',at_raw:'2026-12-01T00:00:00Z',actor_member_id:'M-TEST'}],[]],now,true);
  assert.equal(projected.entryNotice,undefined);
  assert.equal(projected.members[0].entryNotice,undefined);
  assert.equal(projected.members[0].ranks.singles.rank,'3部');
  assert.deepEqual(projected.members[0].ranks.singles.basis,{manualVersion:1,event:null});
  assert.equal(projected.members[0].ranks.doubles.source,'unset');
  assert.equal(calls,2);assert.equal(writes,0);
  console.log('PRODUCTION_ENTRY_CORE_OFFLINE: exact identity, old closed build unchanged, allowed route auth, history/notice denial, old history navigation, manual rank and ordinary LINE preservation PASS');
  // #731 V14/V15 Full-only runtime, still separate from the real package.
  const rev4=require('../scripts/app-native-production-entry-menu.cjs').prepareOfflineEntryMenuSources(input,read),rev4Dir=path.join(dir,'entry-rev4-fixture');
  fs.cpSync(path.join(root,'d1-staging'),path.join(rev4Dir,'d1-staging'),{recursive:true});
  const rev4Files={...coreFiles,'production-normal.generated.mjs':rev4.worker,'production-rich-menu-tabs.generated.mjs':rev4.tabs,'production-rich-menu.generated.mjs':rev4.menus,'production-line-messaging.generated.mjs':rev4.messaging,'runtime-identity.mjs':rev4.runtimeIdentity};
  for(const [p,src] of Object.entries(rev4Files))fs.writeFileSync(path.join(rev4Dir,base,p),src);
  const loadRev4=p=>import(pathToFileURL(path.join(rev4Dir,base,p)).href);
  const rev4Worker=await loadRev4('production-normal.generated.mjs'),rev4Identity=await loadRev4('runtime-identity.mjs'),rev4Menus=await loadRev4('production-rich-menu.generated.mjs'),rev4Tabs=await loadRev4('production-rich-menu-tabs.generated.mjs');
  const rev4Env={...coreEnv,APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED:'true'};
  assert.equal(rev4.releaseAllowed,false);assert.equal(rev4.deploymentAllowed,false);
  assert.equal(coreWorker.initialReleaseReady(rev4Env),false);
  assert.equal(rev4Worker.initialReleaseReady(rev4Env),true);
  assert.equal(rev4Worker.initialReleaseReady(coreEnv),true);
  assert.equal(rev4Identity.productionEntryMenuReady(coreEnv),false);
  assert.equal(rev4Identity.productionEntryMenuReady(rev4Env),true);
  assert.equal(rev4Menus.productionMessagingReady(rev4Env),true);
  for(const patch of [{APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED:undefined},{APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED:'false'},{ZS_APP_PRODUCTION_MENU_ENABLED:'false'},{ZS_APP_PRODUCTION_CRON_ENABLED:'false'},{APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED:'true'},{APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_ENABLED:'true'}]){
   const wrong={...rev4Env,...patch};assert.equal(rev4Worker.initialReleaseReady(wrong),false);assert.equal(rev4Identity.productionEntryMenuReady(wrong),false);
  }
  assert.equal((await rev4Worker.default.fetch(req('/d1-app/'),rev4Env)).status,503);
  assert.throws(()=>rev4Worker.default.scheduled(),/PRODUCTION_NOT_APPROVED/);
  // #1121 isolated production generation candidate; legacy generator remains unchanged.
  const v16=require('../scripts/app-native-production-1121.cjs'),boundary='2030-01-01T15:00:00.000Z';
  const v16Src=v16.prepareOffline1121Sources(input,read,boundary),v16Dir=path.join(dir,'entry-1121-fixture');
  fs.cpSync(path.join(root,'d1-staging'),path.join(v16Dir,'d1-staging'),{recursive:true});
  const v16Files={...rev4Files,'production-normal.generated.mjs':v16Src.worker,'production-auth.generated.mjs':v16Src.auth,'runtime-identity.mjs':v16Src.runtimeIdentity,'tournament-entry-navigation.mjs':v16Src.navigation,'tournament-entry-native.mjs':v16Src.entryNative};
  for(const [p,src] of Object.entries(v16Files))fs.writeFileSync(path.join(v16Dir,base,p),src);
  const loadV16=p=>import(pathToFileURL(path.join(v16Dir,base,p)).href);
  const v16Worker=await loadV16('production-normal.generated.mjs'),v16Identity=await loadV16('runtime-identity.mjs');
  const v16Env={...rev4Env,...v16.proposedBindings(boundary),...Object.fromEntries(['ENABLED','STORE_ENABLED','MANAGED_ENABLED','IMAGE_ENABLED','MUTATIONS_ENABLED'].map(k=>['APP_NATIVE_MY_SMASH_'+k,'true']))};
  assert.equal(v16Worker.initialReleaseReady(v16Env),true);
  assert.equal(v16Identity.productionEntryMenuReady(v16Env),true);
  // #1140: the actual V16+ generated runtime must use the same QR origin.
  const v16Match=await loadV16('match-native.mjs');
  db.exec('SAVEPOINT qr_v16_fixture');
  try{
   const practiceId='PR-SYN-QR-V16',subject='U'+'a'.repeat(32),now=new Date('2026-12-16T00:00:00Z');
   db.prepare("INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,enabled,remark,version) VALUES(?,'2099-01-02','架空体育館','09:00','12:00',3,0,'',1)").run(practiceId);
   const {confirmAppNativeSchedule}=await loadV16('schedule-confirm.mjs');
   await confirmAppNativeSchedule({db:qrDb,verifiedLineSubject:subject,body:{practiceId,operationId:'OP-SYN-QR-V16-CONFIRM',expectedVersion:1},auditHmacKey:'b'.repeat(64),now});
   const ctx={db:qrDb,verifiedLineSubject:subject,body:{practiceId,operationId:'OP-SYN-QR-V16-ISSUE'},auditHmacKey:'b'.repeat(64),now};
   await assert.rejects(()=>v16Match.issueMatchGuest({...ctx,origin:stageOrigin}),e=>e.code==='unavailable');
   const issued=(await v16Match.issueMatchGuest({...ctx,origin:input.origin})).data;
   assert.equal(new URL(issued.url).origin,input.origin);
   assert.equal(Date.parse(issued.expiresAt)-now.getTime(),8*3600000);
   assert.deepEqual((await v16Match.issueMatchGuest({...ctx,origin:input.origin})).data,issued);
   const token=new URL(issued.url).hash.slice(3);
   assert.equal((await v16Match.readMatchGuest({db:qrDb,body:{token},now})).data.state,'not_created');
  }finally{db.exec('ROLLBACK TO qr_v16_fixture; RELEASE qr_v16_fixture');}
  console.log('#1140 V16+ generated production QR issue and readback PASS');

  assert.equal(v16Worker.initialReleaseReady(rev4Env),false);
  assert.equal(rev4Worker.initialReleaseReady(v16Env),false);
  for(const patch of [{APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED:undefined},{APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_ENABLED:'false'},{APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_FROM:'2030-01-02T15:00:00.000Z'},{APP_NATIVE_MY_SMASH_SAMPLES_ENABLED:'false'},{APP_NATIVE_MY_SMASH_MUTATIONS_ENABLED:'false'},{APP_NATIVE_TOURNAMENT_ENTRY_UNKNOWN_ENABLED:'true'},{ZS_APP_PRODUCTION_REVISION:'b'.repeat(40)},{ZS_APP_STAGE_CRON_ENABLED:'true'},{APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED:'false'}]){
   const wrong={...v16Env,...patch};assert.equal(v16Worker.initialReleaseReady(wrong),false);
  }
  assert.equal(v16Src.releaseAllowed,false);assert.equal(v16Src.deploymentAllowed,false);
  assert.equal((await v16Worker.default.fetch(req('/d1-app/'),v16Env)).status,503);
  assert.throws(()=>v16Worker.default.scheduled(),/PRODUCTION_NOT_APPROVED/);
  assert.match(v16Src.auth,/entryTitlesEnabled:entryEnabled\(env,c\)/);
  assert.equal(v16Src.navigation,read(base+'tournament-entry-navigation.mjs'));
  assert.equal(v16Src.entryNative,read(base+'tournament-entry-native.mjs'));
  for(const endpoint of ['upload-begin','upload-chunk','upload-verify','upload-seal','upload-status','upload-cancel','document-manifest','document-chunk']){
   const request=new Request(input.origin+'/d1-app/v1/tournament-entry/'+endpoint,{method:'POST',headers:{'x-zs-request':'1',origin:input.origin,'sec-fetch-site':'same-origin','content-type':'application/json','x-csrf-token':'fictional'},body:'{}'});
   assert.equal((await v16Worker.handleProductionBusiness(request,v16Env)).status,401,endpoint);
   const closedRequest=new Request(input.origin+'/d1-app/v1/tournament-entry/'+endpoint,{method:'POST',headers:{'x-zs-request':'1',origin:input.origin,'sec-fetch-site':'same-origin','content-type':'application/json','x-csrf-token':'fictional'},body:'{}'});
   assert.equal((await coreWorker.handleProductionBusiness(closedRequest,coreEnv)).status,404,endpoint);
  }

  const prior=[{name:'ZS_APP_PRODUCTION_REVISION',type:'plain_text',text:'a'.repeat(40)},{name:'KEEP',type:'secret_text'}];
  const delta=v16.proposeV16BindingDelta(prior,'a'.repeat(40),'b'.repeat(40),boundary);
  assert.deepEqual(delta.changes.map(x=>x.name),['ZS_APP_PRODUCTION_REVISION',...Object.keys(v16.proposedBindings(boundary))]);
  assert.equal(delta.deploymentAllowed,false);assert.equal(prior.length,2);
  assert.throws(()=>v16.proposeV16BindingDelta([...prior,{name:'APP_NATIVE_MY_SMASH_SAMPLES_ENABLED',type:'plain_text',text:'false'}],'a'.repeat(40),'b'.repeat(40),boundary));
  assert.throws(()=>v16.proposeV16BindingDelta(prior,'c'.repeat(40),'b'.repeat(40),boundary));
  assert.throws(()=>v16.proposedBindings('2030-01-01T00:00:00.000Z'));
  console.log('PRODUCTION_1121_OFFLINE: exact candidate binding group, closed default and old mode regression PASS');
  assert.deepEqual(rev4Menus.productionMenuDefinitions(12),menus.productionMenuDefinitions());
  assert.throws(()=>rev4Menus.productionMenuDefinitions(13),/RICH_MENU_NO_GO/);
  const rev4Definitions={};
  for(const v of [14,15]){
   const d=rev4Menus.productionMenuDefinitions(v),stage=stageTabs.tabbedTiles(input.fullLiffId,input.loginChannelId+'-Tall1234',v),actual=rev4Tabs.tabbedTiles(input.fullLiffId,null,v);
   assert.deepEqual(actual,JSON.parse(JSON.stringify(stage).replaceAll('zs-v','zs-prd-v')));
   assert.equal(Object.keys(d.tabs).length,24);
   assert.deepEqual(d.registration,defs.registration);
   assert.equal(new Set(Object.keys(d.tabs).map(k=>rev4Tabs.tabbedImageKey(k))).size,6);
   for(const [k,x] of Object.entries(actual)){
    assert.equal(x.filter(t=>t.action.uri?.includes('?entry=tournamentEntry')&&!t.action.uri?.includes('&view=manage')).length,v===15?1:0);
    assert.equal(x.filter(t=>t.action.uri?.endsWith('?entry=tournamentEntry&view=manage')).length,k.endsWith('-admin')?1:0);
    assert.ok(x.every(t=>!t.action.uri||t.action.uri.startsWith('https://liff.line.me/'+input.fullLiffId+'?entry=')));
   }
   rev4Definitions[v]=d;
  }
  // Both complete catalogs and old V12 must match the real generated
  // definitions/aliases. Mock only the provider, not the selection logic.
  const menuKey='admin-n-admin',regId='richmenu-'+'1'.repeat(32),unknownId='richmenu-'+'f'.repeat(32);
  const records4=[{...defs.registration,richMenuId:regId}],aliases4=[{richMenuAliasId:rev4Menus.registrationAlias,richMenuId:regId}],ids4={};
  for(const v of [12,14,15])for(const [k,d] of Object.entries(rev4Menus.productionMenuDefinitions(v).tabs)){
   const id='richmenu-'+(records4.length+1).toString(16).padStart(32,'0');records4.push({...d,richMenuId:id});aliases4.push({richMenuAliasId:rev4Tabs.tabAlias(k,v),richMenuId:id});ids4[v+'-'+k]=id;
  }
  assert.equal(records4.length,73);assert.equal(new Set(aliases4.map(a=>a.richMenuAliasId)).size,73);
  const png4=Buffer.alloc(128);png4.set([137,80,78,71,13,10,26,10]);png4.writeUInt32BE(1200,16);png4.writeUInt32BE(810,20);
  const roleDb={prepare(sql){assert.match(sql,/SELECT CASE WHEN m.active/);return {bind(){return {first:async()=>({role:'admin'})}}}}};
  for(const scenario of ['open','close','unchanged','unknown','unlinked','partial','alias','image','race','mode-change','unknown-write']){
   let current=scenario==='close'?ids4['15-'+menuKey]:scenario==='unchanged'?ids4['15-'+menuKey]:scenario==='unknown'?unknownId:scenario==='unlinked'?null:ids4['12-'+menuKey],posts=0,userReads=0,stateReads=0;
   const provider=async(u,o)=>{
    const p=new URL(u).pathname;
    if(o.method==='GET'){
     if(p==='/v2/bot/richmenu/list')return Response.json({richmenus:scenario==='partial'?records4.slice(0,-1):records4});
     if(p==='/v2/bot/richmenu/alias/list')return Response.json({aliases:scenario==='alias'?aliases4.slice(0,-1):aliases4});
     if(p.endsWith('/content'))return scenario==='image'?new Response(null,{status:404}):new Response(png4);
     if(p==='/v2/bot/user/'+subject+'/richmenu'){userReads++;if(scenario==='race'&&userReads===2)return Response.json({richMenuId:unknownId});return current?Response.json({richMenuId:current}):new Response(null,{status:404});}
    }
    if(o.method==='POST'&&p.startsWith('/v2/bot/user/'+subject+'/richmenu/')){posts++;if(scenario==='unknown-write')throw Error('UNKNOWN');current=p.split('/').at(-1);return Response.json({});}
    throw Error('UNEXPECTED_PROVIDER');
   };
   const op=()=>rev4Menus.syncMenu('fixture-token',roleDb,subject,provider,null,false,null,{preserveTab:true,linkedOnly:true,requireEntryReady:true,requireRev4Ready:true,entryMenuState:async()=>{stateReads++;return scenario==='mode-change'?stateReads===1:scenario!=='close'}});
   if(['partial','alias','image','unknown-write'].includes(scenario))await assert.rejects(op);
   else assert.equal(await op(),['open','close'].includes(scenario)?'linked':scenario==='unknown'?'preserved_unknown':scenario==='unlinked'?'unlinked':scenario==='unchanged'?'unchanged':'changed_during_sync',scenario);
   assert.equal(posts,['open','close','unknown-write'].includes(scenario)?1:0,scenario);
   if(scenario==='open'||scenario==='close')assert.equal(current,ids4[(scenario==='open'?15:14)+'-'+menuKey]);
  }
  // Reuse the actual canonical SQLite schema and existing scheduler entry.
  // An idle synchronized roster performs no write or provider request.
  db.exec('SAVEPOINT rev4_idle');
  try{
   db.exec(read(base+'tournament-entry-schema-candidate.sql'));
   db.exec(require('../scripts/tournament-entry-deployment-witness.cjs').migrationSql());
   db.exec("INSERT INTO app_entry_menu_progress(member_id,generation,attempts,status) SELECT member_id,1,1,'unchanged' FROM members WHERE active=1");
   const idleDb={prepare(sql){assert.match(sql,/^SELECT /);let args=[];return {bind(...a){args=a;return this},async first(){return db.prepare(sql).get(...args)??null},all(){return db.prepare(sql).all(...args)}}},async batch(ss){return ss.map(s=>({success:true,results:s.all()}))}};
   const result=await rev4Worker.handleProductionScheduledCandidate({cron:'*/5 * * * *',scheduledTime:daily.scheduledTime},{...rev4Env,APP_NATIVE_BFF_DB:idleDb},{clock:at,fetchImpl:async()=>{throw Error('UNEXPECTED_PROVIDER')}});
   assert.deepEqual(result,{ok:true,processed:0,failed:0,unlinked:0,changed:0});
  }finally{db.exec('ROLLBACK TO rev4_idle; RELEASE rev4_idle');}
  console.log('PRODUCTION_ENTRY_REV4_OFFLINE: V12 unchanged, 48 new definitions, 12 image groups, Full LIFF, both catalogs, bounded link readback and real idle Cron route PASS');
  // The REV4 registration candidate uses the existing bounded transport and
  // same immutable generated menus. Each invocation covers one catalog only.
  const {prepareOfflineEntryMenuRegistration}=require('../scripts/app-native-production-full-menu.cjs');
  const {createOfflineEntryMenuTransport,createLineMenuTransport}=require('../scripts/app-native-production-line-menu-transport.cjs');
  const menuInput={...input,messagingChannelId:'2012596717',legacyLine:{messagingChannelId:'2012596717',providerId:'2005805063',botBasicId:'@983lkprz',source:'confirmed-old-gas-official-account',approval:'20261202-legacy-official-account-only'}};
  const newScope=Object.entries(rev4Definitions[14].tabs).map(([k,definition])=>({definition,alias:rev4Tabs.tabAlias(k,14)}));
  const noProvider=async()=>{throw Error('UNEXPECTED_PROVIDER')},transportArgs={entries:newScope,token:'t'.repeat(60),fetcher:noProvider};
  assert.throws(()=>createLineMenuTransport(transportArgs));
  assert.throws(()=>createOfflineEntryMenuTransport(transportArgs,15));
  assert.throws(()=>createOfflineEntryMenuTransport({...transportArgs,allowDefaultUnobservable:true},14));
  assert.throws(()=>createOfflineEntryMenuTransport({...transportArgs,entries:newScope.slice(1)},14));
  assert.throws(()=>createOfflineEntryMenuTransport({...transportArgs,entries:newScope.map((x,i)=>i===0?{...x,alias:'zs-prd-v12-other'}:x)},14));
  const oldRecords=records4.filter(r=>!/^ZS-D1-PRD-v(?:14|15)-/.test(r.name)),oldLinks=aliases4.filter(a=>!/^zs-prd-v(?:14|15)-/.test(a.richMenuAliasId)),legacyId='richmenu-'+'e'.repeat(32);
  const legacy={richMenuId:legacyId,name:'旧運用'},legacyAlias={richMenuAliasId:'legacy-old',richMenuId:legacyId};
  const webhook={endpoint:input.origin+'/d1-app/v1/line/webhook',active:true};
  for(const scenario of ['both','partial','old-drift','foreign-alias','default-403','retry-after','unknown-upload','image-mismatch','scope-stop']){
   const rs=[legacy,...structuredClone(oldRecords)],ls=[legacyAlias,...structuredClone(oldLinks)],images=new Map(),calls4=[];
   let posts=0,rendered=0,version=14;
   if(scenario==='partial')rs.push({...rev4Definitions[15].tabs[menuKey],richMenuId:'richmenu-'+'d'.repeat(32)});
   if(scenario==='old-drift')rs[1].chatBarText='drift';
   if(scenario==='foreign-alias')ls.push({richMenuAliasId:'zs-prd-v99-unapproved',richMenuId:legacyId});
   const provider=async(u,o)=>{
    const p=new URL(u).pathname;calls4.push([p,o.method]);
    if(o.method==='GET'){
     if(p==='/v2/bot/info')return Response.json({userId:bot,basicId:'@983lkprz'});
     if(p==='/v2/bot/channel/webhook/endpoint')return Response.json(webhook);
     if(p==='/v2/bot/user/all/richmenu')return scenario==='default-403'?new Response(null,{status:403}):Response.json({richMenuId:legacyId});
     if(p==='/v2/bot/richmenu/list')return Response.json({richmenus:rs});
     if(p==='/v2/bot/richmenu/alias/list')return Response.json({aliases:ls});
     if(p.endsWith('/content')){const bytes=images.get(p.split('/')[4]);return bytes?new Response(scenario==='image-mismatch'?Buffer.alloc(128):bytes):new Response(null,{status:404});}
    }
    if(o.method==='POST'){
     posts++;
     if(p==='/v2/bot/richmenu'){
      if(scenario==='retry-after')return new Response(null,{status:429,headers:{'retry-after':'1'}});
      const d=JSON.parse(o.body),id='richmenu-'+(100+rs.length).toString(16).padStart(32,'0');
      assert.ok(d.name.startsWith('ZS-D1-PRD-v'+version+'-'));rs.push({...d,richMenuId:id});return Response.json({richMenuId:id});
     }
     if(p.endsWith('/content')){images.set(p.split('/')[4],Buffer.from(o.body));if(scenario==='unknown-upload')throw Error('UNKNOWN');return Response.json({});}
     if(p==='/v2/bot/richmenu/alias'){ls.push(JSON.parse(o.body));return Response.json({});}
    }
    throw Error('UNEXPECTED_PROVIDER');
   };
   const op=()=>prepareOfflineEntryMenuRegistration(menuInput,version,{menus:rev4Menus,tabs:rev4Tabs,token:'t'.repeat(60),linkedBotId:bot,fetcher:provider,assertScope:async()=>scenario!=='scope-stop'||posts===0,renderMenu:()=>{rendered++;return png4}});
   if(scenario==='both'){
    const first=await op();assert.equal(first.created,24);assert.equal(first.images,6);assert.equal(first.mutationCount,72);assert.equal(first.remoteAuthorized,false);assert.equal(first.publicationAllowed,false);
    const reuse=await op();assert.equal(reuse.created,0);assert.equal(reuse.reused,24);assert.equal(reuse.mutationCount,0);
    version=15;const second=await op();assert.equal(second.created,24);assert.equal(second.mutationCount,72);assert.equal(second.images,6);
    assert.equal(rs.length,74);assert.equal(ls.length,74);assert.equal(posts,144);assert.equal(rendered,18);
    assert.deepEqual(rs.slice(0,26),[legacy,...oldRecords]);assert.deepEqual(ls.slice(0,26),[legacyAlias,...oldLinks]);
    for(const v of [14,15])for(const [k,d] of Object.entries(rev4Definitions[v].tabs)){const rec=rs.find(x=>x.name===d.name);assert.ok(rec);assert.equal(ls.find(a=>a.richMenuAliasId===rev4Tabs.tabAlias(k,v)).richMenuId,rec.richMenuId);assert.deepEqual(images.get(rec.richMenuId),png4);}
   }else{
    await assert.rejects(op);
    assert.equal(posts,scenario==='retry-after'||scenario==='scope-stop'?1:['unknown-upload','image-mismatch'].includes(scenario)?2:0,scenario);
    assert.equal(rendered,6);
   }
   assert.ok(!calls4.some(([p,m])=>m==='POST'&&/\/v2\/bot\/(?:user|channel|message)\//.test(p)));
   assert.deepEqual(rs[0],legacy);assert.deepEqual(ls[0],legacyAlias);
  }
  console.log('PRODUCTION_ENTRY_REV4_REGISTRATION_OFFLINE: fixed 24/72 scope, legacy V12/registration/default/webhook, complete reuse, partial/403/rate limit/unknown/readback/scope refusal PASS');
  {
   // Recovery uses one explicit existing member binding and the complete
   // observed catalog. No default/bulk/unlink/webhook/D1 writes.
   const {entryRollbackCatalogDigest,createOfflineEntryMenuRollback}=require('../scripts/app-native-production-entry-menu-rollback.cjs');
   const catalogs=Object.fromEntries([12,14,15].map(v=>[v,Object.fromEntries(Object.keys(rev4Menus.productionMenuDefinitions(v).tabs).map(k=>[k,ids4[v+'-'+k]]))]));
   const pin={revision:menuInput.revision,activeVersionHash:'a'.repeat(64),catalogDigest:entryRollbackCatalogDigest({registration:regId,catalogs,ids:records4.map(r=>r.richMenuId)}),memberId:'fixture-member',subject,botId:bot,smashEnabled:false,smashMemberPublic:false,pinAuthorityEnabled:false};
   for(const scenario of ['restore14','restore15','role-change','withdrawn','prior','unknown','unlinked','stale-catalog','wrong-bot','wrong-hook','wrong-default','403','429','missing-member','scope-stop','role-race','link-race','bad-image','unknown-write','wrong-readback','invalid-ack']){
    let current=scenario==='restore15'?ids4['15-'+menuKey]:scenario==='prior'?ids4['12-'+menuKey]:scenario==='unknown'?unknownId:scenario==='unlinked'?null:ids4['14-'+menuKey];
    let posts=0,reads=0,roles=0;
    const requests=[],reports=[];
    const role=scenario==='role-change'?'member':scenario==='withdrawn'?'registration':'admin';
    const db={prepare(sql){
     return {bind(...args){return {async first(){
      if(sql==='SELECT 1 AS ok FROM members WHERE member_id=? AND line_user_id=?'){assert.deepEqual(args,[pin.memberId,subject]);return scenario==='missing-member'?null:{ok:1};}
      assert.match(sql,/SELECT CASE WHEN m.active/);assert.deepEqual(args,[subject]);
      roles++;return {role:scenario==='role-race'&&roles>1?'member':role};
     }}}}
    }};
    const provider=async(u,o)=>{
     const p=new URL(u).pathname;requests.push([p,o.method]);
     if(o.method==='GET'){
      if(p==='/v2/bot/info')return Response.json({userId:scenario==='wrong-bot'?'U'+'d'.repeat(32):bot,basicId:'@983lkprz'});
      if(p==='/v2/bot/channel/webhook/endpoint')return Response.json({endpoint:scenario==='wrong-hook'?'https://wrong.invalid':input.origin+'/d1-app/v1/line/webhook',active:true});
      if(p==='/v2/bot/richmenu/list')return Response.json({richmenus:records4});
      if(p==='/v2/bot/richmenu/alias/list')return Response.json({aliases:aliases4});
      if(p==='/v2/bot/user/all/richmenu')return scenario==='403'?new Response(null,{status:403}):Response.json({richMenuId:scenario==='wrong-default'?unknownId:regId});
      if(p.endsWith('/content'))return new Response(scenario==='bad-image'?Buffer.alloc(128):png4);
      if(p==='/v2/bot/user/'+subject+'/richmenu'){reads++;if(scenario==='429')return new Response(null,{status:429,headers:{'retry-after':'60'}});if(scenario==='link-race'&&reads===2)return Response.json({richMenuId:unknownId});return current?Response.json({richMenuId:current}):new Response(null,{status:404});}
     }
     if(o.method==='POST'&&p.startsWith('/v2/bot/user/'+subject+'/richmenu/')){
      posts++;if(scenario!=='wrong-readback')current=p.split('/').at(-1);
      if(scenario==='unknown-write')throw Error('UNKNOWN');
      return Response.json(scenario==='invalid-ack'?{unexpected:true}:{});
     }
     throw Error('UNEXPECTED_PROVIDER');
    };
    const run=createOfflineEntryMenuRollback({input:menuInput,menus:rev4Menus,tabs:rev4Tabs,db,token:'t'.repeat(60),scope:scenario==='stale-catalog'?{...pin,catalogDigest:'0'.repeat(64)}:pin,assertScope:async()=>scenario!=='scope-stop',fetcher:provider,report:x=>reports.push(x)});
    const expected={restore14:'restored',restore15:'restored','role-change':'restored',withdrawn:'restored',prior:'prior_link_preserved',unknown:'preserved_unknown',unlinked:'unlinked','role-race':'changed_during_sync','link-race':'changed_during_sync'}[scenario];
    if(expected){const result=await run();assert.equal(result.status,expected,scenario);assert.equal(result.retryAllowed,false);assert.equal(result.rosterVerified,false);assert.ok(result.lineCalls<=10);}
    else{await assert.rejects(run);assert.equal(reports.length,1);assert.equal(reports[0].retryAllowed,false);}
    const mutated=['restore14','restore15','role-change','withdrawn','unknown-write','wrong-readback','invalid-ack'].includes(scenario);
    assert.equal(posts,mutated?1:0,scenario);
    if(expected==='restored')assert.equal(current,scenario==='withdrawn'?regId:scenario==='role-change'?ids4['12-member-n-member-0']:ids4['12-'+menuKey]);
    const n=requests.length;await assert.rejects(run,/REPLAY/);assert.equal(requests.length,n);
   }
   console.log('PRODUCTION_ENTRY_ROLLBACK_OFFLINE: exact current link, current member role, one V12 write, unknown/default/webhook preserved, ambiguous/403/429/race stop PASS');
   {
    const {entryRollbackRosterDigest,createOfflineEntryRosterRollback,rosterSql}=require('../scripts/app-native-production-entry-menu-rollback.cjs');
    const people=Array.from({length:6},(_,i)=>({member_id:'M-'+i,line_user_id:'U'+(i+20).toString(16).padStart(32,'0')}));
    const t=1700000000000,rosterPin={...pin,activeDeploymentHash:'b'.repeat(64),rosterCount:people.length,rosterDigest:entryRollbackRosterDigest(people),quiescentSince:t-60001};
    assert.throws(()=>entryRollbackRosterDigest([...people,people[0]]),/ROSTER/);
    assert.throws(()=>entryRollbackRosterDigest(Array.from({length:101},(_,i)=>({member_id:'X'+i,line_user_id:'U'+i.toString(16).padStart(32,'0')}))),/ROSTER/);
    for(const scenario of ['success','empty','roster-before','roster-after','not-quiescent','authority-denied','unknown-write','late-rev4','late-other','provider-stop','catalog-drift','role-race']){
     const rows=scenario==='empty'?[]:people;
     const current=new Map(people.map((r,i)=>[r.line_user_id,[ids4['14-'+menuKey],ids4['15-'+menuKey],ids4['12-'+menuKey],unknownId,null,regId][i]]));
     let posts=0,calls=0,rosters=0,listReads=0,subjectReads=new Map(),roleReads=0;
     const reports=[],db={prepare(sql){return {bind(...args){return {
      async all(){assert.equal(sql,rosterSql);assert.equal(args.length,0);rosters++;return {success:true,results:scenario==='roster-before'||scenario==='roster-after'&&rosters===2?rows.slice(1):rows}},
      async first(){const index=people.findIndex(p=>p.line_user_id===args.at(-1));assert.ok(index>=0);if(sql==='SELECT 1 AS ok FROM members WHERE member_id=? AND line_user_id=?'){assert.deepEqual(args,[people[index].member_id,people[index].line_user_id]);return {ok:1};}
       assert.match(sql,/SELECT CASE WHEN m.active/);roleReads++;return {role:scenario==='role-race'&&roleReads>1?'member':index===1?'registration':'admin'};}
     }}}}};
     const provider=async(u,o)=>{
      calls++;const p=new URL(u).pathname;
      if(o.method==='GET'){
       if(p==='/v2/bot/info')return Response.json({userId:bot,basicId:'@983lkprz'});
       if(p==='/v2/bot/channel/webhook/endpoint')return Response.json({endpoint:input.origin+'/d1-app/v1/line/webhook',active:true});
       if(p==='/v2/bot/richmenu/list'){listReads++;return Response.json({richmenus:scenario==='catalog-drift'&&listReads>1?records4.slice(1):records4});}
       if(p==='/v2/bot/richmenu/alias/list')return Response.json({aliases:aliases4});
       if(p==='/v2/bot/user/all/richmenu')return Response.json({richMenuId:regId});
       if(p.endsWith('/content'))return new Response(png4);
       const m=/^\/v2\/bot\/user\/(U[a-f0-9]{32})\/richmenu$/.exec(p);
       if(m){const sub=m[1],n=(subjectReads.get(sub)||0)+1;subjectReads.set(sub,n);if(scenario==='provider-stop'&&sub===people[1].line_user_id)return new Response(null,{status:429,headers:{'retry-after':'60'}});
        if(scenario==='late-rev4'&&sub===people[2].line_user_id&&n>1)return Response.json({richMenuId:ids4['14-'+menuKey]});
        if(scenario==='late-other'&&sub===people[2].line_user_id&&n>1)return Response.json({richMenuId:unknownId});
        const value=current.get(sub);return value?Response.json({richMenuId:value}):new Response(null,{status:404});}
      }
      if(o.method==='POST'){
       const m=/^\/v2\/bot\/user\/(U[a-f0-9]{32})\/richmenu\/(richmenu-[a-f0-9]{32})$/.exec(p);assert.ok(m);assert.ok([people[0].line_user_id,people[1].line_user_id].includes(m[1]));posts++;current.set(m[1],m[2]);if(scenario==='unknown-write'&&posts===2)throw Error('fixture unknown');return Response.json({});
      }
      throw Error('UNEXPECTED_ROSTER_PROVIDER');
     };
     const run=createOfflineEntryRosterRollback({input:menuInput,menus:rev4Menus,tabs:rev4Tabs,db,token:'t'.repeat(60),scope:{...rosterPin,rosterCount:rows.length,rosterDigest:entryRollbackRosterDigest(rows),quiescentSince:scenario==='not-quiescent'?t:rosterPin.quiescentSince},clock:()=>t,assertScope:async()=>scenario!=='authority-denied',fetcher:provider,report:x=>reports.push(x)});
     if(['success','empty'].includes(scenario)){
      const result=await run();assert.equal(result.rosterVerified,true);assert.equal(result.unregisteredSubjectsVerified,false);assert.equal(result.providerQuiescenceVerified,false);assert.equal(result.rosterCount,rows.length);assert.equal(result.lineCalls,calls);assert.ok(calls<=10+6*rows.length);assert.equal(listReads,2);assert.equal(rosters,2);
      if(scenario==='success'){assert.deepEqual(result.counts,{restored:2,prior_link_preserved:2,unlinked:1,preserved_unknown:1});assert.equal(current.get(people[0].line_user_id),ids4['12-'+menuKey]);assert.equal(current.get(people[1].line_user_id),regId);assert.equal(current.get(people[3].line_user_id),unknownId);assert.equal(current.get(people[4].line_user_id),null);assert.equal(posts,2);}
      else assert.equal(posts,0);
     }else{await assert.rejects(run);assert.equal(reports.length,1);assert.equal(reports[0].retryAllowed,false);assert.equal(posts,['unknown-write','roster-after','late-rev4','late-other','catalog-drift'].includes(scenario)?2:scenario==='provider-stop'?1:0,scenario);}
     assert.ok(!JSON.stringify(reports).includes(people[0].line_user_id));const n=calls;await assert.rejects(run,/ROSTER_REPLAY/);assert.equal(calls,n);
    }
    console.log('PRODUCTION_ENTRY_ROSTER_ROLLBACK_OFFLINE: complete fixed roster including withdrawn, shared catalog, full final link scan, no blind retry, drift/partial/429/authority refusal PASS');
    {
     const {createEntryRollbackReadDb,createEntryRosterRecoveryWithReadDb}=require('../scripts/app-native-production-entry-menu-rollback.cjs');
     const people2=people.slice(0,2),{effectiveDutySql}=await import('../d1-staging/app-native/effective-role.mjs'),roleSql="SELECT CASE WHEN m.active<>1 THEN 'registration' WHEN m.is_admin=1 THEN 'admin' WHEN "+effectiveDutySql(false)+" THEN 'manager' ELSE 'member' END AS role FROM members m WHERE m.line_user_id=?";
     for(const fault of ['none','wrong-subject','write','row-limit','query-limit','sql','no-data','role-shape','scope','transport']){
      let calls=0,stop=false;
      const query=async({sql,params})=>{calls++;if(fault==='transport'&&calls>1)throw Error('fixture transport');const rows=sql===rosterSql?people2:[{role:fault==='role-shape'?'owner':'admin'}];return {success:true,errors:[],result:[{success:true,results:rows,meta:{...(fault==='no-data'&&calls>1?{}:{rows_read:fault==='row-limit'?2049:rows.length}),rows_written:fault==='write'?1:0}}]};};
      const a=await createEntryRollbackReadDb({query,assertScope:async()=>!stop,maxQueries:fault==='query-limit'?1:60});
      const read=()=>a.db.prepare(rosterSql).bind().all();
      if(['write','row-limit'].includes(fault)){await assert.rejects(read);assert.equal(a.stats().terminal,true);continue}
      await read();
      if(fault==='scope')stop=true;
      const r=()=>a.db.prepare(fault==='sql'?'DELETE FROM members':roleSql).bind(fault==='wrong-subject'?'U'+'f'.repeat(32):people2[0].line_user_id).first();
      if(fault==='none'){assert.deepEqual(await r(),{role:'admin'});assert.equal(a.stats().rowsWritten,0);}
      else{await assert.rejects(r);const n=calls;await assert.rejects(a.assertHealthy);await assert.rejects(r);assert.equal(calls,n);}
     }
     // Real roster executor + strict adapter, fixed provider only.
     const rows=people2,current=new Map(rows.map((r,i)=>[r.line_user_id,ids4[(i===0?'14-':'12-')+menuKey]]));let posts=0,queries=0;
     const query=async({sql,params})=>{queries++;let result;if(sql===rosterSql)result=rows;else if(sql==='SELECT 1 AS ok FROM members WHERE member_id=? AND line_user_id=?'){assert.equal(rows.find(r=>r.line_user_id===params[1])?.member_id,params[0]);result=[{ok:1}]}else{assert.equal(sql,roleSql);result=[{role:'admin'}]};return {success:true,errors:[],result:[{success:true,results:result,meta:{rows_read:result.length,rows_written:0}}]}};
     const provider=async(u,o)=>{const p=new URL(u).pathname;if(o.method==='GET'){
      if(p==='/v2/bot/info')return Response.json({userId:bot,basicId:'@983lkprz'});
      if(p==='/v2/bot/channel/webhook/endpoint')return Response.json({endpoint:input.origin+'/d1-app/v1/line/webhook',active:true});
      if(p==='/v2/bot/richmenu/list')return Response.json({richmenus:records4});
      if(p==='/v2/bot/richmenu/alias/list')return Response.json({aliases:aliases4});
      if(p==='/v2/bot/user/all/richmenu')return Response.json({richMenuId:regId});
      if(p.endsWith('/content'))return new Response(png4);
      const sub=p.split('/')[4];assert.ok(current.has(sub));return Response.json({richMenuId:current.get(sub)});
     }
     const sub=p.split('/')[4];assert.equal(sub,rows[0].line_user_id);posts++;current.set(sub,p.split('/').at(-1));return Response.json({})};
     const run=await createEntryRosterRecoveryWithReadDb({input:menuInput,menus:rev4Menus,tabs:rev4Tabs,token:'t'.repeat(60),scope:{...rosterPin,rosterCount:rows.length,rosterDigest:entryRollbackRosterDigest(rows)},clock:()=>t,assertScope:async()=>true,query,fetcher:provider});
     const v=await run();assert.equal(v.rosterVerified,true);assert.equal(v.rowsWritten,0);assert.equal(v.queryCalls,queries);assert.equal(posts,1);assert.equal(v.providerQuiescenceVerified,false);assert.equal(v.remoteAuthorized,false);
     console.log('PRODUCTION_ENTRY_ROSTER_D1_ADAPTER_OFFLINE: fixed SELECT only, exact response, terminal read failure and integrated roster restoration PASS');
     {
      const full=Array.from({length:50},(_,i)=>({member_id:'C-'+String(i).padStart(2,'0'),line_user_id:'U'+(100+i).toString(16).padStart(32,'0')})),links=new Map(full.map(row=>[row.line_user_id,ids4['14-'+menuKey]]));
      let totalPosts=0;
      for(const [start,count,remaining] of [[0,19,31],[19,19,12],[38,12,0]]){
       let dbCalls=0,posts=0;
       const query=async({sql,params})=>{dbCalls++;let result;
        if(sql===rosterSql){assert.deepEqual(params,[]);result=full}
        else{assert.match(sql,/ AS role, .* AS hidden FROM members m WHERE m.member_id=\? AND m.line_user_id=\?$/);assert.equal(full.find(r=>r.line_user_id===params[1])?.member_id,params[0]);result=[{role:'admin',hidden:0}]}
        return {success:true,errors:[],result:[{success:true,results:result,meta:{rows_read:result.length,rows_written:0}}]}};
       const provider=async(u,o)=>{const p=new URL(u).pathname;if(o.method==='GET'){
        if(p==='/v2/bot/info')return Response.json({userId:bot,basicId:'@983lkprz'});
        if(p==='/v2/bot/channel/webhook/endpoint')return Response.json({endpoint:input.origin+'/d1-app/v1/line/webhook',active:true});
        if(p==='/v2/bot/richmenu/list')return Response.json({richmenus:records4});
        if(p==='/v2/bot/richmenu/alias/list')return Response.json({aliases:aliases4});
        if(p==='/v2/bot/user/all/richmenu')return Response.json({richMenuId:regId});
        if(p.endsWith('/content'))return new Response(png4);
        const sub=p.split('/')[4];assert.ok(links.has(sub));return Response.json({richMenuId:links.get(sub)});
       }
       const sub=p.split('/')[4];assert.ok(full.slice(start,start+count).some(r=>r.line_user_id===sub));assert.equal(links.get(sub),ids4['14-'+menuKey]);posts++;links.set(sub,p.split('/').at(-1));return Response.json({})};
       const scope={...rosterPin,rosterCount:full.length,rosterDigest:entryRollbackRosterDigest(full),chunkStart:start,chunkCount:count};
       const opts={input:menuInput,menus:rev4Menus,tabs:rev4Tabs,token:'t'.repeat(60),scope,clock:()=>t,assertScope:async()=>true,query,fetcher:provider};
       await assert.rejects(()=>createEntryRosterRecoveryWithReadDb({...opts,scope:{...scope,chunkCount:20}}));
       const run=await createEntryRosterRecoveryWithReadDb(opts),v=await run();
       assert.equal(v.rosterVerified,remaining===0);assert.equal(v.remainingKnownLinks,remaining);assert.equal(v.newApprovalRequired,remaining!==0);assert.equal(v.queryCalls,2+3*count);assert.equal(dbCalls,v.queryCalls);assert.ok(v.queryCalls<=60);assert.equal(v.rowsWritten,0);assert.equal(posts,count);assert.equal(v.providerQuiescenceVerified,false);totalPosts+=posts;await assert.rejects(run,/ROSTER_REPLAY/);
      }
      assert.equal(totalPosts,50);assert.ok([...links.values()].every(v=>v===ids4['12-'+menuKey]));
      // An ACK lost after application must not cause a second POST.
      // A new fixture scope is supplied only after the external proof;
      // the prior invocation itself is terminal. A remaining REV4 link
      // after unknown completion is NOT evidence of no pending request.
      const pair=full.slice(0,2),liveLinks=new Map(pair.map(r=>[r.line_user_id,ids4['14-'+menuKey]])),postSubjects=[];
      let failAck=true,proof=false,requestCount=0;
      const query=async({sql,params})=>{const results=sql===rosterSql?pair:[{role:'admin',hidden:0}];return {success:true,errors:[],result:[{success:true,results,meta:{rows_read:results.length,rows_written:0}}]}};
      const provider=async(u,o)=>{requestCount++;const p=new URL(u).pathname;if(o.method==='GET'){
       if(p==='/v2/bot/info')return Response.json({userId:bot,basicId:'@983lkprz'});
       if(p==='/v2/bot/channel/webhook/endpoint')return Response.json({endpoint:input.origin+'/d1-app/v1/line/webhook',active:true});
       if(p==='/v2/bot/richmenu/list')return Response.json({richmenus:records4});
       if(p==='/v2/bot/richmenu/alias/list')return Response.json({aliases:aliases4});
       if(p==='/v2/bot/user/all/richmenu')return Response.json({richMenuId:regId});
       if(p.endsWith('/content'))return new Response(png4);
       const sub=p.split('/')[4];assert.ok(liveLinks.has(sub));return Response.json({richMenuId:liveLinks.get(sub)});
      }
      const sub=p.split('/')[4];assert.ok(liveLinks.has(sub));postSubjects.push(sub);liveLinks.set(sub,p.split('/').at(-1));if(failAck){failAck=false;throw Error('fixture lost ACK')}return Response.json({})};
      const opts={input:menuInput,menus:rev4Menus,tabs:rev4Tabs,token:'t'.repeat(60),scope:{...rosterPin,rosterCount:2,rosterDigest:entryRollbackRosterDigest(pair),chunkStart:0,chunkCount:2},clock:()=>t,query,fetcher:provider};
      const old=await createEntryRosterRecoveryWithReadDb({...opts,assertScope:async()=>true});await assert.rejects(old);assert.deepEqual(postSubjects,[pair[0].line_user_id]);
      const before=requestCount;await assert.rejects(old,/ROSTER_REPLAY/);assert.equal(requestCount,before);
      const denied=await createEntryRosterRecoveryWithReadDb({...opts,assertScope:async()=>proof});await assert.rejects(denied);assert.equal(requestCount,before);
      proof=true;const next=await createEntryRosterRecoveryWithReadDb({...opts,assertScope:async()=>proof}),v=await next();
      assert.equal(v.rosterVerified,true);assert.equal(v.postAttempts,1);assert.equal(v.counts.prior_link_preserved,1);assert.equal(v.providerQuiescenceVerified,false);assert.deepEqual(postSubjects,pair.map(r=>r.line_user_id));

      console.log('PRODUCTION_ENTRY_ROSTER_CHUNKS_OFFLINE: 50 all-REV4, three bounded slices, full final known-roster scan, no false completion PASS');
      // Use the exact production table definitions in an isolated SQLite
      // fixture. Compare the compact SELECT actually emitted by the
      // recovery adapter against the existing runtime role/discovery APIs.
      // No live D1 call or inference about provider-side rows_read.
      {
       const sqlDb=new DatabaseSync(':memory:');
       try{
        const tables=['members','duty_teams','team_memberships','app_developer_accounts','app_developer_switches','app_developer_pin_state','app_smash_publication','app_smash_publication_members'];
        const defs=db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name=?");
        for(const name of tables){const d=defs.get(name);assert.ok(d?.sql,name);sqlDb.exec(d.sql)}
        sqlDb.exec('PRAGMA foreign_keys=ON');
        const members=Array.from({length:8},(_,i)=>({member_id:'EQ-'+i,line_user_id:'U'+(400+i).toString(16).padStart(32,'0')}));
        const memberInsert=sqlDb.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES(?,?,?,?,?,?)");
        for(const [i,r] of members.entries())memberInsert.run(r.member_id,'架空'+i,r.line_user_id,i===7?0:1,[3,4,7].includes(i)?1:0,'カクウ');
        sqlDb.exec("INSERT INTO duty_teams(team_id,team_name,active) VALUES('ON','架空ON',1),('OFF','架空OFF',0)");
        for(const [team,i,active] of [['ON',1,1],['OFF',2,1],['ON',3,1],['ON',5,1],['ON',6,0]])sqlDb.prepare('INSERT INTO team_memberships(team_id,member_id,active) VALUES(?,?,?)').run(team,members[i].member_id,active);
        for(const i of [4,5,6])sqlDb.prepare('INSERT INTO app_developer_accounts(member_id,phrase_hash,elevated,role_version) VALUES(?,?,?,?)').run(members[i].member_id,'a'.repeat(64),i===4?1:0,1);
        for(const [i,duty] of [[5,0],[6,1]])sqlDb.prepare('INSERT INTO app_developer_pin_state(member_id,pin_version,revision,duty_override) VALUES(?,1,0,?)').run(members[i].member_id,duty);
        assert.deepEqual(sqlDb.prepare('PRAGMA foreign_key_check').all(),[]);
        const {desiredMenu}=await import('../d1-staging/app-native/rich-menu.mjs'),{mayDiscoverMySmash}=await import('../d1-staging/app-native/my-smash-read.mjs');
        const legacyDb={prepare(q){assert.match(q,/^SELECT /);return {bind(...params){return {async first(){return sqlDb.prepare(q).get(...params)??null}}}}}};
        let comparisons=0;
        for(const pub of ['absent','developer','limited','all','changed-version','listed-developer']){
         sqlDb.exec('DELETE FROM app_smash_publication_members; DELETE FROM app_smash_publication;');
         if(pub!=='absent'){
          const scope=pub==='changed-version'||pub==='listed-developer'?'developer':pub;
          sqlDb.prepare("INSERT INTO app_smash_publication(singleton_key,scope,version) VALUES('smash',?,?)").run(scope,pub==='changed-version'?2:1);
          if(pub==='limited'||pub==='listed-developer')sqlDb.prepare('INSERT INTO app_smash_publication_members(member_id) VALUES(?)').run(members[0].member_id);
         }
         for(const duty of [false,true])for(const smash of [false,true])for(const memberPublic of [false,true]){
          const current=new Map(members.map(r=>[r.line_user_id,ids4['14-'+menuKey]])),expected=new Map();
          for(const r of members){
           const role=await desiredMenu(legacyDb,r.line_user_id,duty),hidden=role!=='registration'&&smash&&await mayDiscoverMySmash(legacyDb,r.line_user_id,memberPublic);
           expected.set(r.line_user_id,{role,hidden:+!!hidden});
          }
          assert.equal(expected.get(members[0].line_user_id).role,'member');
          assert.equal(expected.get(members[1].line_user_id).role,'manager');
          assert.equal(expected.get(members[2].line_user_id).role,'member');
          assert.equal(expected.get(members[3].line_user_id).role,'admin');
          assert.equal(expected.get(members[4].line_user_id).role,'admin');
          assert.equal(expected.get(members[5].line_user_id).role,duty?'member':'manager');
          assert.equal(expected.get(members[6].line_user_id).role,duty?'manager':'member');
          assert.deepEqual(expected.get(members[7].line_user_id),{role:'registration',hidden:0});
          let posts=0;
          const query=async({sql,params})=>{
           assert.match(sql,/^SELECT /);
           const results=sqlDb.prepare(sql).all(...params).map(r=>({...r}));
           if(sql!==rosterSql){assert.equal(params.length,2);assert.deepEqual(results,[expected.get(params[1])]);comparisons++}
           return {success:true,errors:[],result:[{success:true,results,meta:{rows_read:results.length,rows_written:0}}]};
          };
          const provider=async(u,o)=>{const p=new URL(u).pathname;
           if(o.method==='GET'){
            if(p==='/v2/bot/info')return Response.json({userId:bot,basicId:'@983lkprz'});
            if(p==='/v2/bot/channel/webhook/endpoint')return Response.json({endpoint:input.origin+'/d1-app/v1/line/webhook',active:true});
            if(p==='/v2/bot/richmenu/list')return Response.json({richmenus:records4});
            if(p==='/v2/bot/richmenu/alias/list')return Response.json({aliases:aliases4});
            if(p==='/v2/bot/user/all/richmenu')return Response.json({richMenuId:regId});
            if(p.endsWith('/content'))return new Response(png4);
            const sub=p.split('/')[4];assert.ok(current.has(sub));return Response.json({richMenuId:current.get(sub)});
           }
           const sub=p.split('/')[4],state=expected.get(sub);assert.ok(state);assert.equal(current.get(sub),ids4['14-'+menuKey]);
           const wanted=state.role==='registration'?regId:ids4['12-'+(rev4Tabs.tabbedAllowed(menuKey,state.role,!!state.hidden)?menuKey:rev4Tabs.tabKey(state.role,!!state.hidden))];
           assert.equal(p.split('/').at(-1),wanted);current.set(sub,wanted);posts++;return Response.json({});
          };
          const run=await createEntryRosterRecoveryWithReadDb({input:menuInput,menus:rev4Menus,tabs:rev4Tabs,token:'t'.repeat(60),scope:{...rosterPin,rosterCount:members.length,rosterDigest:entryRollbackRosterDigest(members),chunkStart:0,chunkCount:members.length,pinAuthorityEnabled:duty,smashEnabled:smash,smashMemberPublic:memberPublic},clock:()=>t,assertScope:async()=>true,query,fetcher:provider});
          const v=await run();assert.equal(v.rosterVerified,true);assert.equal(v.rowsWritten,0);assert.equal(posts,members.length);assert.equal(v.queryCalls,2+3*members.length);
         }
        }
        assert.equal(comparisons,6*8*8*3);
        assert.deepEqual(sqlDb.prepare('PRAGMA foreign_key_check').all(),[]);
        console.log('PRODUCTION_ENTRY_ROSTER_SQL_EQUIVALENCE: '+comparisons+' actual SQLite compact role/discovery comparisons to existing runtime predicates PASS');
       }finally{sqlDb.close()}
      }

     }

    }

   }

  }




  const {gzipSync}=require('node:zlib'),raw=Buffer.from(JSON.stringify(converted));console.log('GEN129 normal candidate fictional SQLite ready gates + closed entry + full asset conversion PASS; assets='+Object.keys(converted).length+' raw='+raw.length+' gzip='+gzipSync(raw).length);
 }finally{global.fetch=oldFetch;db.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});

