'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
module.exports=async function(){
 const {readSystemStatus}=await import('../d1-staging/app-native/developer-system-status.mjs');
 const identity=await import('../d1-staging/app-native/runtime-identity.mjs');
 const stageIdentity={LINE_LOGIN_CHANNEL_ID:'2012771887',APP_NATIVE_BFF_ORIGIN:'https://zenryoku-smash-app-native-business-stage.fixture.workers.dev',ZS_APP_STAGE_AUTOMATED_PROVISION:'true',ZS_APP_STAGE_SETUP_ONLY:'true',ZS_APP_STAGE_CRON_ENABLED:'true'};
 assert.equal(identity.runtimeStatusEnvironment(stageIdentity),'stage');
 assert.equal(identity.runtimeStatusEnvironment({...stageIdentity,APP_NATIVE_BFF_ORIGIN:'https://wrong.example'}),'unknown');
 assert.equal(identity.runtimeStatusEnvironment({...stageIdentity,ZS_APP_PRODUCTION_RELEASE_ENABLED:'true'}),'unknown');
 assert.equal(identity.runtimeStatusCronEnabled({...stageIdentity,ZS_APP_PRODUCTION_RELEASE_ENABLED:'true'}),false);
 const sql=new DatabaseSync(':memory:');
 const root=path.resolve(__dirname,'..');
 try{
 for(const p of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/app-native/developer-candidate.sql','d1-staging/app-native/notification-candidate.sql','d1-staging/app-native/my-smash-candidate.sql','d1-staging/app-native/my-smash-publication-candidate.sql','d1-staging/app-native/my-smash-store-candidate.sql','d1-staging/app-native/my-smash-catalog-candidate.sql','d1-staging/app-native/my-smash-managed-card-candidate.sql'])sql.exec(fs.readFileSync(path.join(root,p),'utf8'));
 // Narrow projection fixture: confirmed columns of the current entry schema; no real user data.
 sql.exec(`CREATE TABLE app_entry_notice_settings(target TEXT PRIMARY KEY,enabled INTEGER NOT NULL);
 CREATE TABLE app_entry_notice_delivery(kind TEXT,status TEXT,at_raw TEXT);
 CREATE TABLE app_entry_tournaments(tournament_id TEXT PRIMARY KEY,published INTEGER);
 CREATE TABLE app_entry_schedule_options(tournament_id TEXT,event_date TEXT);
 CREATE TABLE app_entry_menu_sync(singleton_key TEXT PRIMARY KEY,generation INTEGER,desired INTEGER,blocked_until_ms INTEGER);
 CREATE TABLE app_entry_menu_progress(member_id TEXT PRIMARY KEY,generation INTEGER,status TEXT,attempts INTEGER);
 CREATE TABLE app_entry_reward_receipts(awarded_at TEXT);`);
 sql.prepare("INSERT INTO members(member_id,display_name,name_kana,line_user_id,active,is_admin) VALUES('M-TEST','SECRET-TEST','SECRET-KANA',?,1,1)").run('U'+'1'.repeat(32));
 let dbFail=false;const seen=[];
 const db={prepare(s){assert.match(s,/^\s*SELECT\b/i);seen.push(s);const bind=(...v)=>({first:async()=>{if(dbFail&&s==='SELECT 1 AS ok')throw Error('simulated failure');return sql.prepare(s).get(...v)||null;}});return {...bind(),bind};}};
 const now=new Date('2026-11-29T18:00:00Z'),features={members:true,participation:true,schedule:true,smash:true,smashPublic:true,smashStore:true,smashWrites:true,smashManaged:true};
 const base={ZS_APP_STAGE_CRON_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'true'};
 const env={...base,ZS_APP_STAGE_MESSAGING_ENABLED:'true',APP_NATIVE_MESSAGING_BOT_ID:'U'+'a'.repeat(32),APP_NATIVE_MESSAGING_SECRET:'b'.repeat(32),APP_NATIVE_MESSAGING_CHANNEL_ID:'1234567890',LINE_LOGIN_CHANNEL_ID:'1234567891',APP_NATIVE_NOTIFICATION_ENABLED:'true',APP_NATIVE_NOTIFICATION_SEND_ENABLED:'true',APP_NATIVE_NOTIFICATION_GROUP_ID:'C'+'c'.repeat(32)};
 const get=async e=>{seen.length=0;const data=await readSystemStatus({db,env:e,features,now});assert.equal(new Set(data.items.map(x=>x.key)).size,data.items.length);assert.ok(!JSON.stringify(data).includes('SECRET-TEST'));assert.ok(!JSON.stringify(data).includes(env.APP_NATIVE_MESSAGING_SECRET));return Object.fromEntries(data.items.map(x=>[x.key,x]));};
 const built=await readSystemStatus({db,env:base,features,now,buildInfo:{revision:'a'.repeat(40),builtAt:'2026-11-29T10:00:00.000Z'}});
 assert.match(built.items.find(x=>x.key==='version').reason,/aaaaaaaaaaaa.*実際の配備完了時刻は未確認/);
 const invalid=await readSystemStatus({db,env:base,features,now,buildInfo:{revision:'SECRET-TEST',builtAt:'invalid'}});assert.equal(invalid.items.find(x=>x.key==='version').state,'unknown');assert.ok(!JSON.stringify(invalid).includes('SECRET-TEST'));
 const stageStatus=await get(stageIdentity);assert.equal(stageStatus.environment.state,'configured');assert.match(stageStatus.environment.reason,/検証環境/);
 // Exercise the actual production build-time identity substitution and the
 // dashboard projection, with all ordinary SQL executed against the same fixture.
 const nativeRoot=path.join(root,'d1-staging/app-native'),identitySource=fs.readFileSync(path.join(nativeRoot,'runtime-identity.mjs'),'utf8');
 const target={origin:'https://production.example.test',loginChannelId:'1234567891',revision:'a'.repeat(40),fullLiffId:'1234567891-fixture',messagingChannelId:'1234567890'};
 const productionSource=identitySource.replace('const NORMAL_TARGET=null;','const NORMAL_TARGET=Object.freeze('+JSON.stringify(target)+');');
 assert.notEqual(identitySource,productionSource);
 const moduleUrl=src=>'data:text/javascript;base64,'+Buffer.from(src).toString('base64');
 const productionUrl=moduleUrl(productionSource),prodIdentity=await import(productionUrl);
 const productionEnv={LINE_LOGIN_CHANNEL_ID:target.loginChannelId,APP_NATIVE_BFF_ORIGIN:target.origin,ZS_APP_PRODUCTION_REVISION:target.revision,APP_NATIVE_LIFF_ID:target.fullLiffId,APP_NATIVE_SETUP_ENABLED:'false',ZS_APP_PRODUCTION_RELEASE_ENABLED:'true',ZS_APP_PRODUCTION_CRON_ENABLED:'true'};
 assert.equal(prodIdentity.runtimeStatusEnvironment(productionEnv),'production');assert.equal(prodIdentity.runtimeStatusCronEnabled(productionEnv),true);
 for(const change of [{LINE_LOGIN_CHANNEL_ID:'wrong'},{APP_NATIVE_BFF_ORIGIN:'https://wrong.example'},{ZS_APP_PRODUCTION_REVISION:'b'.repeat(40)},{APP_NATIVE_LIFF_ID:'wrong'},{APP_NATIVE_SETUP_ENABLED:'true'},{ZS_APP_PRODUCTION_RELEASE_ENABLED:'false'},{ZS_APP_STAGE_SETUP_ONLY:'true'},{ZS_APP_STAGE_AUTOMATED_PROVISION:'true'}]){
  assert.equal(prodIdentity.runtimeStatusEnvironment({...productionEnv,...change}),'unknown');assert.equal(prodIdentity.runtimeStatusCronEnabled({...productionEnv,...change}),false);
 }
 const {pathToFileURL}=require('node:url');
 const projection=fs.readFileSync(path.join(nativeRoot,'developer-system-status.mjs'),'utf8').replace(/from '\.\/([^']+)'/g,(_,name)=>"from '"+(name==='runtime-identity.mjs'?productionUrl:pathToFileURL(path.join(nativeRoot,name)).href)+"'");
 const prodRead=(await import(moduleUrl(projection))).readSystemStatus;
 const prodGet=async e=>Object.fromEntries((await prodRead({db,env:e,features,now})).items.map(x=>[x.key,x]));
 let ps=await prodGet(productionEnv);assert.equal(ps.environment.state,'configured');assert.match(ps.environment.reason,/本番環境/);assert.equal(ps.scheduleAuto.state,'configured');assert.equal(ps.absenceAuto.state,'configured');assert.match(ps.scheduleAuto.reason,/トリガー登録は未確認/);
 ps=await prodGet({...productionEnv,ZS_APP_PRODUCTION_CRON_ENABLED:'false',ZS_APP_STAGE_CRON_ENABLED:'true'});assert.equal(ps.scheduleAuto.state,'stopped');assert.equal(ps.absenceAuto.state,'stopped');
 ps=await prodGet({...productionEnv,ZS_APP_PRODUCTION_REVISION:'wrong'});assert.equal(ps.environment.state,'unknown');assert.equal(ps.scheduleAuto.state,'stopped');
 let s=await get(base);assert.equal(s.worker.state,'healthy');assert.equal(s.database.state,'healthy');assert.equal(s.version.state,'unknown');assert.equal(s.entry.state,'configured');assert.equal(s.entryApplication.state,'stopped');assert.equal(s.entryMenu.state,'stopped');assert.equal(s.entryRewards.state,'stopped');assert.equal(s.tickets.state,'stopped');assert.match(s.tickets.reason,/未開始/);assert.equal(s.pool.state,'warning');assert.equal(s.cardInit.state,'warning');assert.match(s.cardInit.reason,/SR 1、UR 1/);assert.match(s.scheduleAuto.reason,/2026\/12\/25.*0:00:00/);assert.match(s.absenceAuto.reason,/2026\/12\/1.*0:00:00/);assert.ok(!seen.some(x=>x.includes('app_entry_')));
 const beforeDue=await readSystemStatus({db,env,features,now:new Date('2026-11-30T03:09:59.999Z')}),afterDue=await readSystemStatus({db,env,features,now:new Date('2026-11-30T03:10:00Z')});
 assert.equal(beforeDue.items.find(x=>x.key==='noticeRun').state,'unknown');assert.equal(afterDue.items.find(x=>x.key==='noticeRun').state,'warning');assert.match(afterDue.items.find(x=>x.key==='noticeRun').reason,/本日の配信予定時間/);
 sql.exec("INSERT INTO app_entry_notice_settings VALUES('admin:M-TEST',1); INSERT INTO app_entry_menu_sync VALUES('entry',1,1,0); INSERT INTO app_entry_tournaments VALUES('T-FIX',1); INSERT INTO app_entry_schedule_options VALUES('T-FIX','2026-12-01'); INSERT INTO app_entry_notice_delivery VALUES('decision','unknown','2026-11-29T12:00:00.000Z'); INSERT INTO app_entry_reward_receipts VALUES('2026-11-29T12:00:00.000Z'); UPDATE app_notification_settings SET group_enabled=1; INSERT INTO app_notification_runs VALUES('2026-11-29','2026-11-29T03:00:00.000Z','done','[]');");
 // Actual developer-only recipient: same predicate as sendCommittedBusinessNotice.
 const {adminRecipientEligibleSql}=await import('../d1-staging/app-native/notifications.mjs');
 const eligible=()=>sql.prepare('SELECT COUNT(*) n FROM members m WHERE '+adminRecipientEligibleSql('application')).get().n;
 // The fixture already has exactly one active admin. Elevation does not
 // create a recipient exemption or require a second admin.
 sql.prepare('INSERT INTO app_developer_accounts(member_id,phrase_hash,elevated,role_version) VALUES(?,?,1,1)').run('M-TEST','a'.repeat(64));
 assert.equal(eligible(),1);assert.equal((await get(env)).application.state,'configured');
 const pref=sql.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'notification.setting','M-TEST','2026-11-29T10:00:00.000Z','notifications:admin:application:M-TEST',?)");
 pref.run('OP-NOTICE-OFF',JSON.stringify({response:{kind:'adminApplication',memberId:'M-TEST',enabled:false,version:1}}));
 assert.equal(eligible(),0);assert.equal((await get(env)).application.state,'stopped');
 pref.run('OP-NOTICE-ON',JSON.stringify({response:{kind:'adminApplication',memberId:'M-TEST',enabled:true,version:2}}));
 assert.equal(eligible(),1);assert.equal((await get(env)).application.state,'configured');
 sql.exec("DELETE FROM operation_audit WHERE operation_id IN ('OP-NOTICE-OFF','OP-NOTICE-ON')");
 const full={...env,APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_FROM:'2026-11-29T15:00:00.000Z'};
 s=await get(full);assert.equal(s.entryApplication.state,'configured');assert.match(s.entryApplication.reason,/個別ON 1名/);assert.equal(s.entryDecision.state,'warning');assert.equal(s.entryMenu.state,'configured');assert.match(s.entryMenu.reason,/処理待ち 1名/);assert.match(s.entryMenu.reason,/期待：大会メニュー/);assert.match(s.entryMenu.reason,/記録上の同期先：大会メニュー。/);assert.equal(s.entryRewards.state,'configured');assert.match(s.entryRewards.reason,/最終付与/);assert.match(s.entryRewards.reason,/過去分遡及なし/);assert.equal(s.noticeRun.state,'healthy');assert.match(s.noticeRun.reason,/LINE到達は未確認/);assert.equal(s.group.state,'configured');assert.match(s.group.reason,/2026\/12\/25.*12:00:00/);
 sql.exec("UPDATE app_entry_schedule_options SET event_date='2026-11-30'");s=await get(full);assert.match(s.entryMenu.reason,/期待：通常メニュー/);assert.match(s.entryMenu.reason,/記録上の同期先：大会メニュー（切替待ち）/);sql.exec("UPDATE app_entry_schedule_options SET event_date='2026-12-01'");
 // Eight mutually exclusive states, stale generation and inactive roster.
 const menuMembers=sql.prepare("INSERT INTO members(member_id,display_name,name_kana,line_user_id,active,is_admin) VALUES(?,?, '',?,?,0)");
 for(const [i,status,attempts] of [[2,'linked',1],[3,'unknown',1],[4,'unlinked',1],[5,'preserved_unknown',1],[6,'invalid',0],[7,'unknown',2],[8,'broken',1],[9,'linked',1],[10,'linked',1]]){
  const id='M-FIX-'+i;menuMembers.run(id,'架空',i===6?'bad-id':'U'+i.toString(16).repeat(32),i===10?0:1);
  if(i!==6)sql.prepare('INSERT INTO app_entry_menu_progress VALUES(?,?,?,?)').run(id,i===9?0:1,status,attempts);
 }
 const menuBefore=sql.prepare('SELECT total_changes() n').get().n;s=await get(full);assert.equal(s.entryMenu.state,'warning');for(const expected of ['同期記録あり 1名','処理待ち 2名','再試行待ち 1名','未リンク 1名','保護による保留 1名','無効ID 1名','再試行上限 1名','状態不明 1名','実Cron起動・実LINE表示：未確認'])assert.ok(s.entryMenu.reason.includes(expected),expected);assert.equal(sql.prepare('SELECT total_changes() n').get().n,menuBefore);
 sql.exec("UPDATE app_entry_menu_sync SET generation=2,blocked_until_ms=9007199254740991");s=await get(full);assert.match(s.entryMenu.reason,/処理待ち 8名/);assert.match(s.entryMenu.reason,/制限による待機中/);
 sql.exec("DELETE FROM app_entry_menu_progress; DELETE FROM members WHERE member_id LIKE 'M-FIX-%'; UPDATE app_entry_menu_sync SET generation=1,blocked_until_ms=0");
 sql.exec("UPDATE app_notification_runs SET entries_json='[{\"status\":\"unknown\",\"names\":[\"SECRET-TEST\"]}]'; UPDATE app_smash_ticket_program SET state='active'; UPDATE app_smash_draw_control SET reason='manual';");
 sql.exec("UPDATE app_notification_runs SET run_date='2026-11-28',entries_json='[]';");s=await get(full);assert.equal(s.noticeRun.state,'warning');assert.match(s.noticeRun.reason,/直近予定日/);
 sql.exec("UPDATE app_notification_runs SET run_date='2026-11-29',entries_json='[{\"status\":\"unknown\"}]';");
 s=await get(full);assert.equal(s.noticeRun.state,'warning');assert.equal(s.gacha.state,'stopped');assert.match(s.gacha.reason,/開発者/);assert.equal(s.pool.state,'warning');
 for(const value of [undefined,'2026-02-30T00:00:00.000Z']){
  const missing=await get({...full,APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_FROM:value});assert.equal(missing.entryRewards.state,'warning');assert.match(missing.entryRewards.reason,/付与を停止/);
 }
 const future=await get({...full,APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_FROM:'2026-12-01T00:00:00.000Z'});assert.equal(future.entryRewards.state,'configured');assert.match(future.entryRewards.reason,/開始予定/);
 s=await get({...full,ZS_APP_STAGE_CRON_ENABLED:'false'});assert.equal(s.follow.state,'stopped');assert.equal(s.group.state,'stopped');assert.equal(s.entryMenu.state,'stopped');assert.equal(s.entryRewards.state,'stopped');
 dbFail=true;s=await get(base);assert.equal(s.database.state,'error');
 sql.exec('DROP TABLE app_entry_notice_delivery');s=await get(full);assert.equal(s.entryDecision.state,'unknown');assert.equal(s.entry.state,'configured');
 console.log('Developer dashboard: read-only SQL, flags, JST schedule, actual notice record, missing records, gacha aggregates, failures and privacy PASS');
 }finally{sql.close();}
};
if(require.main===module)module.exports().catch(e=>{console.error(e);process.exitCode=1;});
