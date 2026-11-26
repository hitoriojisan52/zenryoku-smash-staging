'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
module.exports=async function(){
 const {settleMySmashRewards}=await import('../d1-staging/app-native/my-smash-rewards.mjs');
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
 const db={prepare(s){const bind=(...v)=>({s,v,first:async()=>sql.prepare(s).get(...v)||null});return {...bind(),bind};},async batch(ss){sql.exec('BEGIN');try{const out=ss.map(({s,v})=>{if(failure&&s.startsWith('WITH params')&&s.includes('difference AS'))throw Error('fixture rollback');const st=sql.prepare(s);return {success:true,results:st.columns().length?st.all(...v):(st.run(...v),[])};});sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}};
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
 sql.exec("UPDATE app_smash_ticket_program SET state='retired'");assert.equal((await settleMySmashRewards(ctx)).balance,-3);
 console.log('My Smash rewards: launch/ended/confirmed/paid historical qualification, distinct visitor/date, fifth bonus, immutable correction, open retention, re-award, deletion, negative balance, rollback and replay PASS (SQLite only)');
 }finally{sql.close();}
};
