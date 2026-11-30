'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
module.exports=async function(){
 const {readSystemStatus}=await import('../d1-staging/app-native/developer-system-status.mjs');
 const sql=new DatabaseSync(':memory:');
 const root=path.resolve(__dirname,'..');
 try{
 for(const p of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/app-native/developer-candidate.sql','d1-staging/app-native/notification-candidate.sql','d1-staging/app-native/my-smash-candidate.sql','d1-staging/app-native/my-smash-publication-candidate.sql','d1-staging/app-native/my-smash-store-candidate.sql','d1-staging/app-native/my-smash-catalog-candidate.sql','d1-staging/app-native/my-smash-managed-card-candidate.sql'])sql.exec(fs.readFileSync(path.join(root,p),'utf8'));
 // Narrow projection fixture: confirmed columns of the current entry schema; no real user data.
 sql.exec(`CREATE TABLE app_entry_notice_settings(target TEXT PRIMARY KEY,enabled INTEGER NOT NULL);
 CREATE TABLE app_entry_notice_delivery(kind TEXT,status TEXT,at_raw TEXT);
 CREATE TABLE app_entry_menu_sync(singleton_key TEXT PRIMARY KEY,generation INTEGER,desired INTEGER,blocked_until_ms INTEGER);
 CREATE TABLE app_entry_menu_progress(member_id TEXT PRIMARY KEY,generation INTEGER,status TEXT);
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
 let s=await get(base);assert.equal(s.worker.state,'healthy');assert.equal(s.database.state,'healthy');assert.equal(s.version.state,'unknown');assert.equal(s.entry.state,'configured');assert.equal(s.entryApplication.state,'stopped');assert.equal(s.entryMenu.state,'stopped');assert.equal(s.entryRewards.state,'stopped');assert.equal(s.tickets.state,'stopped');assert.match(s.tickets.reason,/未開始/);assert.equal(s.pool.state,'warning');assert.equal(s.cardInit.state,'warning');assert.match(s.cardInit.reason,/SR 1、UR 1/);assert.match(s.scheduleAuto.reason,/2026\/12\/25.*0:00:00/);assert.match(s.absenceAuto.reason,/2026\/12\/1.*0:00:00/);assert.ok(!seen.some(x=>x.includes('app_entry_')));
 const beforeDue=await readSystemStatus({db,env,features,now:new Date('2026-11-30T03:09:59.999Z')}),afterDue=await readSystemStatus({db,env,features,now:new Date('2026-11-30T03:10:00Z')});
 assert.equal(beforeDue.items.find(x=>x.key==='noticeRun').state,'unknown');assert.equal(afterDue.items.find(x=>x.key==='noticeRun').state,'warning');assert.match(afterDue.items.find(x=>x.key==='noticeRun').reason,/本日の配信予定時間/);
 sql.exec("INSERT INTO app_entry_notice_settings VALUES('admin:M-TEST',1); INSERT INTO app_entry_menu_sync VALUES('entry',1,1,0); INSERT INTO app_entry_notice_delivery VALUES('decision','unknown','2026-11-29T12:00:00.000Z'); INSERT INTO app_entry_reward_receipts VALUES('2026-11-29T12:00:00.000Z'); UPDATE app_notification_settings SET group_enabled=1; INSERT INTO app_notification_runs VALUES('2026-11-29','2026-11-29T03:00:00.000Z','done','[]');");
 const full={...env,APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_ENABLED:'true'};
 s=await get(full);assert.equal(s.entryApplication.state,'configured');assert.match(s.entryApplication.reason,/個別ON 1名/);assert.equal(s.entryDecision.state,'warning');assert.equal(s.entryMenu.state,'warning');assert.match(s.entryMenu.reason,/1名/);assert.equal(s.entryRewards.state,'configured');assert.match(s.entryRewards.reason,/最終付与/);assert.equal(s.noticeRun.state,'healthy');assert.match(s.noticeRun.reason,/LINE到達は未確認/);assert.equal(s.group.state,'configured');assert.match(s.group.reason,/2026\/12\/25.*12:00:00/);
 sql.exec("UPDATE app_notification_runs SET entries_json='[{\"status\":\"unknown\",\"names\":[\"SECRET-TEST\"]}]'; UPDATE app_smash_ticket_program SET state='active'; UPDATE app_smash_draw_control SET reason='manual';");
 sql.exec("UPDATE app_notification_runs SET run_date='2026-11-28',entries_json='[]';");s=await get(full);assert.equal(s.noticeRun.state,'warning');assert.match(s.noticeRun.reason,/直近予定日/);
 sql.exec("UPDATE app_notification_runs SET run_date='2026-11-29',entries_json='[{\"status\":\"unknown\"}]';");
 s=await get(full);assert.equal(s.noticeRun.state,'warning');assert.equal(s.gacha.state,'stopped');assert.match(s.gacha.reason,/開発者/);assert.equal(s.pool.state,'warning');
 s=await get({...full,ZS_APP_STAGE_CRON_ENABLED:'false'});assert.equal(s.follow.state,'stopped');assert.equal(s.group.state,'stopped');assert.equal(s.entryMenu.state,'stopped');assert.equal(s.entryRewards.state,'stopped');
 dbFail=true;s=await get(base);assert.equal(s.database.state,'error');
 sql.exec('DROP TABLE app_entry_notice_delivery');s=await get(full);assert.equal(s.entryDecision.state,'unknown');assert.equal(s.entry.state,'configured');
 console.log('Developer dashboard: read-only SQL, flags, JST schedule, actual notice record, missing records, gacha aggregates, failures and privacy PASS');
 }finally{sql.close();}
};
if(require.main===module)module.exports().catch(e=>{console.error(e);process.exitCode=1;});
