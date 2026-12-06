'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const {buildPlan}=require('../scripts/app-native-production-schema.cjs');
const tables=['app_developer_accounts','app_developer_switches','app_developer_pin_state','app_developer_pin_events','app_developer_master_credentials','app_smash_formal_developer_admin'];
const ddl=n=>fs.readFileSync(path.join(__dirname,'../d1-staging/app-native',n),'utf8');
function fixture(){
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
 for(const x of buildPlan().batch)db.prepare(x.sql).all(...x.params);
 const member=(c,admin)=>db.prepare('INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES(?,?,?,?,?,?)').run('M-'+c,'架空','U'+c.repeat(32),1,admin,'カクウ');
 member('a',1);
 const at='2026-12-06T00:00:00.000Z';
 db.prepare("INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready','M-a',1,'ADMIN-TEST',?)").run(at);
 db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('ADMIN-TEST','setup.admin','M-a',?,'app','{}')").run(at);
 db.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES('OPEN-TEST','2026-12-05','初期残高',0,0,0,'opening','confirmed',1,'M-a')").run();
 db.prepare("UPDATE app_setup_state SET state='ready',opening_row_id='OPEN-TEST',generation=2,operation_id='OPEN-OP',updated_at=? WHERE singleton_key='app'").run(at);
 db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('OPEN-OP','setup.opening','M-a',?,'OPEN-TEST','{}')").run(at);
 member('b',0);member('c',1);member('d',0);member('e',0);
 const account=db.prepare('INSERT INTO app_developer_accounts(member_id,phrase_hash,elevated,role_version) VALUES(?,?,?,?)');
 account.run('M-a','a'.repeat(64),1,3);account.run('M-b','b'.repeat(64),0,2);account.run('M-c',null,0,0);
 db.prepare('INSERT INTO app_developer_pin_state(member_id,pin_version,revision,duty_override) VALUES(?,1,1,?)').run('M-a',0);
 db.prepare('INSERT INTO app_developer_pin_state(member_id,pin_version,revision,duty_override) VALUES(?,1,1,?)').run('M-b',1);
 db.prepare('INSERT INTO app_developer_master_credentials VALUES(?,?,?,?,?)').run('M-a','c'.repeat(64),1,'A'.repeat(16),'B'.repeat(32));
 db.prepare('INSERT INTO app_smash_formal_developer_admin VALUES(?)').run('M-a');
 const now=db.prepare('SELECT unixepoch() AS t').get().t;
 db.prepare("INSERT INTO app_developer_switches(request_event,member_id,token_hash,from_role,to_role,expected_version,created_at,expires_at) VALUES(?,'M-b',?,'duty','member',2,?,?)").run('d'.repeat(64),'e'.repeat(64),now-200,now-20);
 db.prepare('UPDATE app_developer_pin_state SET pending_event=? WHERE member_id=?').run('d'.repeat(64),'M-b');
 db.prepare("INSERT INTO app_developer_pin_events VALUES(?,'M-b','start',?)").run('f'.repeat(64),now-200);
 for(const f of ['shared-role-state-candidate.sql','shared-role-config-candidate.sql','shared-role-last-admin-candidate.sql','shared-role-legacy-retirement-candidate.sql'])db.exec(ddl(f));
 return db;
}
const snapshot=db=>JSON.stringify([...tables,'members','operation_audit','ledger_rows'].map(n=>db.prepare('SELECT * FROM '+n+' ORDER BY rowid').all()));
const prepare=db=>db.exec("INSERT INTO app_shared_role_legacy_retirement SELECT 'legacy-retirement',unixepoch(),COUNT(*) FROM app_developer_accounts");
const n=(db,t)=>db.prepare('SELECT COUNT(*) AS n FROM '+t).get().n;
function blocked(change){
 const db=fixture();try{change(db);const before=snapshot(db);assert.throws(()=>prepare(db),/SHARED_LEGACY_PREPARATION_BLOCKED/);assert.equal(n(db,'app_shared_role_legacy_retirement'),0);assert.equal(n(db,'app_shared_role_state'),0);assert.equal(snapshot(db),before);}finally{db.close()}
}
blocked(db=>db.prepare("UPDATE app_developer_pin_state SET failures=2 WHERE member_id='M-b'").run());
blocked(db=>db.prepare("UPDATE app_developer_pin_state SET failures=5,locked_until=unixepoch()+60,pending_event=NULL WHERE member_id='M-b'").run());
blocked(db=>db.prepare("INSERT INTO app_developer_switches(request_event,member_id,token_hash,from_role,to_role,expected_version,created_at,expires_at) VALUES(?,'M-b',?,'duty','member',2,unixepoch(),unixepoch()+180)").run('1'.repeat(64),'2'.repeat(64)));
blocked(db=>db.prepare("INSERT INTO app_smash_formal_developer_admin VALUES('M-d')").run());
blocked(db=>db.prepare("UPDATE app_developer_pin_state SET pin_version=2 WHERE member_id='M-a'").run());
const db=fixture();try{
 const before=snapshot(db);
 db.exec('BEGIN');prepare(db);assert.equal(n(db,'app_shared_role_state'),3);db.exec('ROLLBACK');assert.equal(n(db,'app_shared_role_legacy_retirement'),0);assert.equal(n(db,'app_shared_role_state'),0);assert.equal(snapshot(db),before);
 prepare(db);assert.equal(snapshot(db),before);assert.equal(n(db,'app_shared_role_legacy_retirement'),1);
 const state=db.prepare('SELECT member_id,role_version,elevated,duty_override,formal_admin FROM app_shared_role_state ORDER BY member_id').all().map(r=>({...r}));
 assert.deepEqual(state,[{member_id:'M-a',role_version:4,elevated:1,duty_override:null,formal_admin:1},{member_id:'M-b',role_version:3,elevated:0,duty_override:1,formal_admin:0},{member_id:'M-c',role_version:1,elevated:0,duty_override:null,formal_admin:0}]);
 // Real legacy table data must remain byte-for-byte equal, including the
 // old expired request, immutable master and formal designation.
 for(const table of tables){
  assert.throws(()=>db.exec('UPDATE '+table+' SET member_id=member_id'),/SHARED_LEGACY_RETIRED|DEVELOPER_MASTER_IMMUTABLE/);
  assert.throws(()=>db.exec('DELETE FROM '+table),/SHARED_LEGACY_RETIRED|DEVELOPER_MASTER_IMMUTABLE/);
 }
 assert.throws(()=>db.prepare("INSERT INTO app_developer_accounts(member_id,phrase_hash,elevated,role_version) VALUES('M-d',NULL,0,0)").run(),/SHARED_LEGACY_RETIRED/);
 assert.throws(()=>db.prepare("INSERT INTO app_developer_pin_events VALUES(?,'M-a','start',unixepoch())").run('3'.repeat(64)),/SHARED_LEGACY_RETIRED/);
 assert.throws(()=>db.prepare("UPDATE app_developer_switches SET state='processing',confirmation_event=? WHERE member_id='M-b'").run('4'.repeat(64)),/SHARED_LEGACY_RETIRED|DEVELOPER_PIN_SWITCH_PROTECTED/);
 assert.throws(()=>db.exec("UPDATE members SET is_admin=0 WHERE member_id='M-a'"),/DEVELOPER_ROLE_PROTECTED|SHARED_ROLE_STATE_INCONSISTENT/);
 assert.throws(()=>db.exec("DELETE FROM members WHERE member_id='M-b'"),/DEVELOPER_IDENTITY_PROTECTED|MEMBER_DELETE_GUARD/);
 assert.throws(()=>db.exec('DELETE FROM app_shared_role_legacy_retirement'),/IMMUTABLE/);
 assert.throws(()=>prepare(db),/SHARED_LEGACY_PREPARATION_BLOCKED|UNIQUE/);
 assert.equal(snapshot(db),before);
 assert.equal(n(db,'app_shared_role_config'),0);
 assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
 console.log('GEN152 offline legacy preparation: atomic projection/rollback, legacy rows unchanged, stale writes blocked, lock/pending/conflict refusal, no activation PASS');
}finally{db.close()}
