'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
module.exports=async function(){
 const {settleMySmashRewards,practiceRewardEventStatements,settleDeferredPracticeRewards,practiceRewardReadProbe,dailyPracticeRewardWindow}=await import('../d1-staging/app-native/my-smash-rewards.mjs');
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
 try{
 for(const p of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/app-native/schedule-confirm-guards-candidate.sql','d1-staging/app-native/my-smash-candidate.sql','d1-staging/app-native/developer-candidate.sql','d1-staging/app-native/my-smash-publication-candidate.sql','d1-staging/app-native/my-smash-store-candidate.sql'])sql.exec(fs.readFileSync(path.resolve(__dirname,'..',p),'utf8'));
 const sub='U'+'a'.repeat(32);
 sql.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES('M-A','架空',?,1,1)").run(sub);
 sql.exec("INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,status,version) VALUES('OPEN','2025-01-01','opening',0,'opening','confirmed',1); INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,opening_row_id,generation,operation_id,updated_at) VALUES('app','ready','M-A','OPEN',2,'OP-SYN-opening','2025-01-01T00:00:00Z'); UPDATE app_smash_publication SET scope='all'; UPDATE app_smash_ticket_program SET state='active'; INSERT INTO app_smash_eligibility_events VALUES('M-A',1,'2026-11-01T00:00:00.000Z',1),('M-A',2,'2026-11-06T00:00:00.000Z',0),('M-A',3,'2026-11-09T00:00:00.000Z',1),('M-A',4,'2026-11-25T00:00:00.000Z',0)");
 const make=(day,cat='member',paid=1,confirmed=true)=>{
  const date='2026-11-'+String(day).padStart(2,'0'),id='PR-'+day,op='OP-'+id;
  sql.prepare("INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,enabled,version) VALUES(?,?,'架空','09:00','11:00',2,0,0)").run(id,date);
  sql.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,practice_id,status,version,publish_operation_id) VALUES(?,?,?,0,'practice',?,'open',1,?)").run('P-'+id,date,'fixture',id,op);
  sql.prepare("UPDATE practices SET enabled=1,version=1,confirm_operation_id=? WHERE practice_id=?").run(op,id);
  if(confirmed)sql.prepare("UPDATE ledger_rows SET status='confirmed' WHERE practice_id=?").run(id);
  sql.prepare("INSERT INTO attendances(practice_id,participant_id,display_name,category,attending,registered_by_member_id) VALUES(?,'M-A','fixture',?,1,'M-A')").run(id,cat);
  sql.prepare("INSERT INTO payments(practice_id,participant_id,completed) VALUES(?,'M-A',?)").run(id,paid);
 };
 make(1);make(2,'duty');make(3,'shuttle');make(4);make(5);make(7);make(10);make(11,'member',0);make(12,'member',1,false);make(27);
 const visitor=(day,paid)=>{const id='PR-'+day;sql.prepare("INSERT INTO attendances(practice_id,participant_id,display_name,category,attending,registered_by_member_id) VALUES(?,'V-1','visitor','visitor',1,'M-A')").run(id);sql.prepare("INSERT INTO payments(practice_id,participant_id,completed) VALUES(?,'V-1',?)").run(id,paid);sql.prepare("INSERT INTO visitor_requests(request_id,practice_id,participant_id,name,status,requested_by_member_id) VALUES(?,?,'V-1','visitor','approved','M-A')").run('REQ-'+day,id);};
 visitor(2,1);visitor(3,1);visitor(7,1);visitor(10,0);
 let failure=false;
 const db={prepare(s){const bind=(...v)=>({s,v,first:async()=>sql.prepare(s).get(...v)||null,all:async()=>({success:true,results:sql.prepare(s).all(...v)})});return {...bind(),bind};},async batch(ss){sql.exec('BEGIN');try{const out=ss.map(({s,v})=>{if(failure&&s.startsWith('WITH params')&&s.includes('difference AS'))throw Error('fixture rollback');const st=sql.prepare(s);return {success:true,results:st.columns().length?st.all(...v):(st.run(...v),[])};});sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}};
 const ctx={db,session:{source:'liff',sub,memberBinding:'M-A'},body:{},now:new Date('2026-11-26T10:00:00Z')};
 assert.equal((await settleMySmashRewards(ctx)).balance,0);
 sql.exec("UPDATE app_smash_program_epoch SET activated_at='2026-11-02T00:00:00.000Z'");
 failure=true;await assert.rejects(settleMySmashRewards(ctx),/result_unknown/);failure=false;
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM app_smash_ticket_journal').get().n,0);
 const earned=await settleMySmashRewards(ctx);
 assert.equal(earned.eligiblePractices,5);assert.equal(earned.balance,28);
 assert.equal(earned.journalEntries,10);
 const replay=await settleMySmashRewards(ctx);assert.equal(replay.balance,28);assert.equal(replay.journalEntries,0);
 assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM app_smash_ticket_journal WHERE kind='practice_bonus'").get().n,1);
 assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM app_smash_ticket_journal WHERE source_id IN ('PR-1','PR-7','PR-11','PR-12','PR-27')").get().n,0);
 // Temporary account opening retains the credit, even when attendance changes.
 sql.exec("UPDATE ledger_rows SET status='open' WHERE practice_id='PR-2'; UPDATE attendances SET attending=0 WHERE practice_id='PR-2' AND participant_id='M-A'; UPDATE visitor_requests SET status='rejected' WHERE practice_id='PR-2'");
 assert.equal((await settleMySmashRewards(ctx)).balance,28);
 sql.exec("UPDATE ledger_rows SET status='confirmed' WHERE practice_id='PR-2'");
 let adjusted=await settleMySmashRewards(ctx);assert.equal(adjusted.eligiblePractices,4);assert.equal(adjusted.balance,17);assert.equal((await settleMySmashRewards(ctx)).journalEntries,0);
 assert.equal(sql.prepare("SELECT SUM(delta) n FROM app_smash_ticket_journal WHERE kind='practice_bonus_adjust'").get().n,-3);
 // Reconfirmed restoration re-awards only the difference, and a category change
 // moves the duty/shuttle component without issuing another participation.
 sql.exec("UPDATE ledger_rows SET status='open' WHERE practice_id='PR-2'; UPDATE attendances SET attending=1,category='shuttle' WHERE practice_id='PR-2' AND participant_id='M-A'; UPDATE visitor_requests SET status='approved' WHERE practice_id='PR-2'; UPDATE ledger_rows SET status='confirmed' WHERE practice_id='PR-2'");
 adjusted=await settleMySmashRewards(ctx);assert.equal(adjusted.eligiblePractices,5);assert.equal(adjusted.balance,28);assert.equal((await settleMySmashRewards(ctx)).journalEntries,0);
 // An audited deletion revokes the original participation; no double deduction.
 sql.exec("UPDATE ledger_rows SET status='open' WHERE practice_id='PR-4'; DELETE FROM payments WHERE practice_id='PR-4'; DELETE FROM attendances WHERE practice_id='PR-4'; DELETE FROM ledger_rows WHERE practice_id='PR-4'; DELETE FROM practices WHERE practice_id='PR-4'; INSERT INTO practice_delete_archive_chunks VALUES('OP-DELETE','PR-4','2026-11-26T10:00:00.000Z','M-A',1,1,'{}','completed'); INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('OP-DELETE','schedule.delete','M-A','2026-11-26T10:00:00.000Z','PR-4','{\"response\":{\"archived\":true}}')");
 adjusted=await settleMySmashRewards(ctx);assert.equal(adjusted.eligiblePractices,4);assert.equal(adjusted.balance,22);
 assert.equal((await settleMySmashRewards(ctx)).journalEntries,0);
 // Spending is not rolled back. Corrections can produce a negative balance.
 sql.exec("INSERT INTO app_smash_ticket_journal VALUES('OP-SPENT','M-A','draw','N-01',-25,'2026-11-26T10:00:00.000Z')");
 assert.equal((await settleMySmashRewards(ctx)).balance,-3);
 // New independent ended date: actual ledger API, not a direct SQL confirmation.
 const {changeLedger}=await import('../d1-staging/app-native/ledger.mjs');
 const {previewAppNativeScheduleDelete,deleteAppNativeSchedule}=await import('../d1-staging/app-native/schedule-delete.mjs');
 // All earlier open dates must be confirmed first; use the actual ledger order.
 sql.exec("UPDATE ledger_rows SET status='confirmed' WHERE status='open';");
 // Only dates up to Nov 26 are eligible. Use a fresh later date and time.
 const pid='PR-SYN-REWARD-28',op='OP-SYN-REWARD-PUBLISH';
 sql.prepare("INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,enabled,version) VALUES(?,'2026-11-28','架空','09:00','11:00',2,0,0)").run(pid);
 sql.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,practice_id,status,version,publish_operation_id) VALUES(?,'2026-11-28','fixture',0,'practice',?,'open',1,?)").run('P-'+pid,pid,op);
 sql.prepare("UPDATE practices SET enabled=1,version=1,confirm_operation_id=? WHERE practice_id=?").run(op,pid);
 sql.prepare("INSERT INTO attendances(practice_id,participant_id,display_name,category,attending,registered_by_member_id) VALUES(?,'M-A','fixture','duty',1,'M-A')").run(pid);
 sql.prepare("INSERT INTO payments(practice_id,participant_id,completed) VALUES(?,'M-A',1)").run(pid);
 // Qualification at the event end, even if owner is currently OFF.
 sql.exec("INSERT INTO app_smash_eligibility_events VALUES('M-A',5,'2026-11-28T00:00:00.000Z',1),('M-A',6,'2026-11-28T03:00:00.000Z',0)");
 const biz={db,verifiedLineSubject:sub,now:new Date('2026-11-28T10:00:00Z'),auditHmacKey:'a'.repeat(64),mySmashMutationsEnabled:true};
 const confirm={operationId:'OP-SYN-REWARD-CONFIRM',action:'confirm',rowId:'P-'+pid,expectedVersion:1};
 const net=()=>sql.prepare("SELECT COALESCE(SUM(delta),0) n FROM app_smash_ticket_journal WHERE source_id=?").get(pid).n;
 sql.exec("CREATE TRIGGER fixture_reward_fail BEFORE INSERT ON app_smash_ticket_journal WHEN NEW.source_id='PR-SYN-REWARD-28' BEGIN SELECT RAISE(ABORT,'fixture'); END");
 await assert.rejects(changeLedger({...biz,body:confirm}),/result_unknown/);assert.equal(net(),0);assert.equal(sql.prepare("SELECT status FROM ledger_rows WHERE row_id=?").get('P-'+pid).status,'open');
 sql.exec("DROP TRIGGER fixture_reward_fail");
 const result=await changeLedger({...biz,body:confirm});assert.equal(net(),5);assert.deepEqual(await changeLedger({...biz,body:confirm}),result);assert.equal(net(),5);
 const unlock={operationId:'OP-SYN-REWARD-UNLOCK',action:'unlock',rowId:'P-'+pid,expectedVersion:2};await changeLedger({...biz,body:unlock});assert.equal(net(),5);
 sql.prepare("UPDATE attendances SET category='member' WHERE practice_id=?").run(pid);
 await changeLedger({...biz,body:{...confirm,operationId:'OP-SYN-REWARD-RECONFIRM',expectedVersion:3}});assert.equal(net(),3);
 await changeLedger({...biz,body:{...unlock,operationId:'OP-SYN-REWARD-UNLOCK2',expectedVersion:4}});assert.equal(net(),3);
 sql.exec(fs.readFileSync(path.resolve(__dirname,'../d1-staging/app-native/schedule-delete-guards-candidate.sql'),'utf8'));
 const dp={practiceId:pid,expectedVersion:1};const preview=(await previewAppNativeScheduleDelete({...biz,body:dp})).data;
 const del={...dp,operationId:'OP-SYN-REWARD-DELETE',previewToken:preview.previewToken};
 await deleteAppNativeSchedule({...biz,body:del});assert.equal(net(),0);assert.equal(sql.prepare("SELECT COUNT(*) n FROM practices WHERE practice_id=?").get(pid).n,0);
 await deleteAppNativeSchedule({...biz,body:del});assert.equal(net(),0);
 // An early confirmation is followed by a separate bounded deferred tick.
 const early='PR-SYN-EARLY-29',earlyPublish='OP-SYN-EARLY-PUBLISH';
 sql.prepare("INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,enabled,version) VALUES(?,'2026-11-29','架空','09:00','11:00',2,0,0)").run(early);
 sql.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,practice_id,status,version,publish_operation_id) VALUES(?,'2026-11-29','fixture',0,'practice',?,'open',1,?)").run('P-'+early,early,earlyPublish);
 sql.prepare("UPDATE practices SET enabled=1,version=1,confirm_operation_id=? WHERE practice_id=?").run(earlyPublish,early);
 sql.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES('M-B','架空二',?,1,0)").run('U'+'b'.repeat(32));
 sql.exec("INSERT INTO app_smash_eligibility_events VALUES('M-A',7,'2026-11-29T00:00:00.000Z',1),('M-B',1,'2026-11-29T00:00:00.000Z',1)");
 for(const [m,c] of [['M-A','duty'],['M-B','shuttle']]){
  sql.prepare("INSERT INTO attendances(practice_id,participant_id,display_name,category,attending,registered_by_member_id) VALUES(?,?,'fixture',?,1,?)").run(early,m,c,m);
  sql.prepare("INSERT INTO payments(practice_id,participant_id,completed) VALUES(?,?,1)").run(early,m);
 }
 const confirmEarly=new Date('2026-11-29T01:45:00Z'),ends=new Date('2026-11-29T02:00:00Z');
 await changeLedger({...biz,now:confirmEarly,body:{...confirm,operationId:'OP-SYN-EARLY-CONFIRM',rowId:'P-'+early}});
 const countEarly=()=>sql.prepare("SELECT COUNT(*) n FROM app_smash_ticket_journal WHERE source_id=?").get(early).n;
 const tick=now=>settleDeferredPracticeRewards(db,{now,fromDate:'2026-11-29',throughDate:'2026-11-29'});
 assert.equal(countEarly(),0);assert.deepEqual(await tick(confirmEarly),{checked:0,settled:0,already:0,missingProof:0});
 assert.deepEqual(await settleDeferredPracticeRewards(db,{now:new Date(ends.getTime()+1000),fromDate:'2026-11-29',throughDate:'2026-11-29',notBefore:new Date(ends.getTime()+1).toISOString()}),{checked:0,settled:0,already:0,missingProof:0});
 assert.equal(countEarly(),0);
 // Diagnostic runs the actual SELECTs with anonymous output only, never a
 // journal write. Assert before/after even with a pending legitimate reward.
 sql.exec("CREATE TABLE zs_app_business_production_guard(marker TEXT,auth_only INTEGER); INSERT INTO zs_app_business_production_guard VALUES('ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1',1)");
 const midnight=Date.parse('2026-11-29T15:00:00Z');
 assert.deepEqual(dailyPracticeRewardWindow(midnight),{fromDate:'2026-11-28',throughDate:'2026-11-29'});
 assert.deepEqual(dailyPracticeRewardWindow(midnight+86400000),{fromDate:'2026-11-29',throughDate:'2026-11-30'}); // one missed daily tick
 assert.deepEqual(dailyPracticeRewardWindow(Date.parse('2026-12-31T15:00:00Z')),{fromDate:'2026-12-30',throughDate:'2026-12-31'});
 for(const invalid of [null,NaN,Infinity,midnight+1,midnight+300000,8640000000000001])assert.equal(dailyPracticeRewardWindow(invalid),null);
 const probe=practiceRewardReadProbe(new Date(midnight+1000)),beforeProbe=sql.prepare('SELECT COUNT(*) n FROM app_smash_ticket_journal').get().n;
 const output=probe.map(({sql:stmt,params})=>sql.prepare(stmt).all(...params).map(r=>({...r})));
 assert.deepEqual(output[0],[{matched:1}]);assert.deepEqual(output[1],[{matched:1}]);
 assert(output[2][0].candidates>=1);assert(output[2][0].proved>=1);assert.deepEqual(Object.keys(output[3][0]).sort(),['pending','sampled']);assert.equal(output[3][0].sampled,1);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM app_smash_ticket_journal').get().n,beforeProbe);
 const policy=require('../scripts/app-native-production-practice-reward-policy.cjs');
 const mock={success:true,result:output.map((results,i)=>({success:true,results,meta:{rows_read:i+1,rows_written:0,duration:1}}))};
 const scope={revision:'a'.repeat(40),priorRevision:'b'.repeat(40),priorVersionHash:'c'.repeat(64),priorDeploymentHash:'d'.repeat(64)};
 const receipt=policy.measureProbe(mock,{d1:{rowsRead:10000,rowsWritten:0},worker:{requests:10},revision:scope.revision,sourceRevision:scope.priorRevision,sourceVersionHash:scope.priorVersionHash,sourceDeploymentHash:scope.priorDeploymentHash});
 assert.equal(receipt.rowsWritten,0);assert.equal(receipt.cadence,'daily-jst-midnight-v1');assert.equal(receipt.estimatedDailyReadRows,6+16*4*4);
 if(receipt.decision==='PASS')assert.equal(policy.verifyProbeReceipt(receipt,{...scope,practiceRewardsProbeDigest:policy.digest(receipt)}),receipt);
 assert.throws(()=>policy.verifyProbeReceipt({...receipt,rowsWritten:1},{...scope,practiceRewardsProbeDigest:policy.digest(receipt)}));
 assert.throws(()=>policy.measureProbe({...mock,result:mock.result.map((x,i)=>i===3?{...x,meta:{...x.meta,rows_written:1}}:x)},{d1:{rowsRead:10000,rowsWritten:0},worker:{requests:10}}));
 console.log('#1262 exact anonymous read-only reward probe; SQL output/zero journal change/metadata checks PASS');

 sql.exec("CREATE TRIGGER fixture_deferred_failure BEFORE INSERT ON app_smash_ticket_journal WHEN NEW.member_id='M-B' BEGIN SELECT RAISE(ABORT,'fixture'); END");
 await assert.rejects(tick(ends),/result_unknown/);assert.equal(countEarly(),0);
 sql.exec("DROP TRIGGER fixture_deferred_failure");
 assert.deepEqual(await settleDeferredPracticeRewards(db,{now:ends,fromDate:'2026-11-29',throughDate:'2026-11-29',notBefore:ends.toISOString()}),{checked:1,settled:1,already:0,missingProof:0});
 assert.deepEqual(sql.prepare("SELECT member_id,kind,delta FROM app_smash_ticket_journal WHERE source_id=? ORDER BY member_id,kind").all(early).map(x=>[x.member_id,x.kind,x.delta]),[['M-A','duty',2],['M-A','practice',3],['M-B','practice',3],['M-B','shuttle',2]]);
 assert.deepEqual(await tick(ends),{checked:1,settled:0,already:1,missingProof:0});
 const dailyRetry=await settleDeferredPracticeRewards(db,{now:new Date(midnight+86400000+1000),...dailyPracticeRewardWindow(midnight+86400000),notBefore:ends.toISOString()});
 assert.deepEqual(dailyRetry,{checked:1,settled:0,already:1,missingProof:0});
 const beforePersonal=countEarly();await settleMySmashRewards({...ctx,now:ends});assert.equal(countEarly(),beforePersonal);
 await assert.rejects(settleDeferredPracticeRewards(db,{now:ends,fromDate:'2026-11-01',throughDate:'2026-11-29'}),/invalid_input/);
 console.log('#1172 deferred rewards: early close, two members, eligible components, atomic rollback, replay and personal settlement PASS');
 // 50 fictional active participants in a real SQL daily-window fixture.
 // The real schema makes practice_date unique; exercise the defensive
 // 16/17 response boundary separately without removing that constraint.
 const day='2026-12-01',boundary=Date.parse('2026-12-01T15:00:00Z');
 const makeDaily=i=>{
  const pid='PR-DAILY-'+i,pub='PUB-DAILY-'+i;
  sql.prepare("INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,enabled,version) VALUES(?,?,'架空','09:00','11:00',2,0,0)").run(pid,day);
  sql.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,practice_id,status,version,publish_operation_id) VALUES(?,?,?,0,'practice',?,'open',1,?)").run('P-'+pid,day,'fixture',pid,pub);
  sql.prepare("UPDATE practices SET enabled=1,version=1,confirm_operation_id=? WHERE practice_id=?").run(pub,pid);
  sql.prepare("UPDATE ledger_rows SET status='confirmed',version=2 WHERE practice_id=?").run(pid);
  sql.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'ledger.change','M-A',?,?,?)").run('CONF-DAILY-'+i,day+'T00:00:00.000Z','P-'+pid,JSON.stringify({response:{action:'confirm',version:2}}));
  return pid;
 };
 const bulk=makeDaily(0);
 for(let i=0;i<50;i++){
  const mid='M-FIX-'+i,sub='U'+i.toString(16).padStart(32,'0');
  sql.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,'架空',?,1,0)").run(mid,sub);
  sql.prepare("INSERT INTO app_smash_eligibility_events VALUES(?,1,'2026-11-01T00:00:00.000Z',1)").run(mid);
  sql.prepare("INSERT INTO attendances(practice_id,participant_id,display_name,category,attending,registered_by_member_id) VALUES(?,?,'fixture','member',1,?)").run(bulk,mid,mid);
  sql.prepare("INSERT INTO payments(practice_id,participant_id,completed) VALUES(?,?,1)").run(bulk,mid);
 }
 const bulkCount=()=>sql.prepare("SELECT COUNT(*) n,COALESCE(SUM(delta),0) net FROM app_smash_ticket_journal WHERE source_id=?").get(bulk);
 const dailyOpts={now:new Date(boundary+1000),...dailyPracticeRewardWindow(boundary),notBefore:'2026-12-01T00:00:00.000Z'};
 assert.deepEqual(await settleDeferredPracticeRewards(db,dailyOpts),{checked:1,settled:1,already:0,missingProof:0});
 assert.deepEqual({...bulkCount()},{n:50,net:150});
 // Duplicate midnight events never grant twice.
 assert.deepEqual(await settleDeferredPracticeRewards(db,dailyOpts),{checked:1,settled:0,already:1,missingProof:0});
 assert.deepEqual({...bulkCount()},{n:50,net:150});
 let guardBatchCalls=0;
 const boundedDb=n=>({prepare(stmt){return {bind(){return {all:async()=>({success:true,results:Array.from({length:n},(_,i)=>({practice_id:'SYN-'+i,operation_id:'SYN-OP-'+i}))}),first:async()=>({pending:0})}}}},batch(){guardBatchCalls++;throw Error('unexpected write')}});
 assert.deepEqual(await settleDeferredPracticeRewards(boundedDb(16),dailyOpts),{checked:16,settled:0,already:16,missingProof:0});
 await assert.rejects(settleDeferredPracticeRewards(boundedDb(17),dailyOpts),/unavailable/);
 assert.equal(guardBatchCalls,0);
 assert.deepEqual({...bulkCount()},{n:50,net:150});
 console.log('#1262 midnight SQL: 50 members, duplicate midnight no additional awards; defensive 16/17 response boundary PASS');
 // Real production routes remain disabled; this fixture is local only.
 sql.exec("UPDATE app_smash_ticket_program SET state='retired'");const retired=await settleMySmashRewards({...ctx,now:biz.now});assert.equal(retired.journalEntries,0);
 console.log('My Smash rewards: actual ledger confirm/unlock/reconfirm and schedule delete transaction, rollback and replay PASS (SQLite only)');
 console.log('My Smash rewards: launch/ended/confirmed/paid historical qualification, distinct visitor/date, fifth bonus, immutable correction, open retention, re-award, deletion, negative balance, rollback and replay PASS (SQLite only)');
 }finally{sql.close();}
};
