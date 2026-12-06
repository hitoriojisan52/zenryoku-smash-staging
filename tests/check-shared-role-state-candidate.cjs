'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const {buildPlan}=require('../scripts/app-native-production-schema.cjs');
const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
const member=(id,active=1,admin=0)=>db.prepare('INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES(?,?,?,?,?,?)').run('M-'+id,'架空','U'+id.repeat(32),active,admin,'カクウ');
const catalog=()=>db.prepare("SELECT type,name,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type,name").all();
try{
 for(const x of buildPlan().batch)db.prepare(x.sql).all(...x.params);
 const before=catalog();
 member('a',1,1);member('b');member('c',0);member('d');member('e',1,1);
 // Existing special developer history remains protected and is not cloned.
 db.prepare('INSERT INTO app_developer_accounts(member_id,phrase_hash,elevated,role_version) VALUES(?,?,1,1)').run('M-a','f'.repeat(64));
 assert.throws(()=>db.prepare('UPDATE members SET active=0 WHERE member_id=?').run('M-a'),/DEVELOPER_IDENTITY_PROTECTED/);
 assert.throws(()=>db.prepare('DELETE FROM members WHERE member_id=?').run('M-a'),/MEMBER_DELETE_GUARD|DEVELOPER_IDENTITY_PROTECTED|FOREIGN KEY/);
 db.exec(fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/shared-role-state-candidate.sql'),'utf8'));
 const after=catalog();assert.deepEqual(after.filter(x=>!x.name.includes('shared_role_state')),before);
 // An ordinary user has no prior developer account and remains withdrawable.
 db.prepare('INSERT INTO app_shared_role_state(member_id) VALUES(?)').run('M-b');
 assert.deepEqual({...db.prepare('SELECT elevated,role_version,duty_override FROM app_shared_role_state WHERE member_id=?').get('M-b')},{elevated:0,role_version:0,duty_override:null});
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM app_developer_accounts').get().n,1);
 assert.throws(()=>db.prepare('INSERT INTO app_shared_role_state(member_id,elevated) VALUES(?,1)').run('M-d'),/INCONSISTENT/);
 assert.throws(()=>db.prepare('INSERT INTO app_shared_role_state(member_id) VALUES(?)').run('M-c'),/INCONSISTENT/);
 assert.throws(()=>db.prepare('UPDATE app_shared_role_state SET role_version=2 WHERE member_id=?').run('M-b'),/INCONSISTENT/);
 db.prepare('UPDATE app_shared_role_state SET role_version=1,duty_override=1 WHERE member_id=?').run('M-b');
 // Data-level consistency test only; no authorization route or role changes.
 db.prepare('INSERT INTO app_shared_role_state(member_id,elevated) VALUES(?,1)').run('M-e');
 assert.throws(()=>db.prepare('UPDATE members SET is_admin=0 WHERE member_id=?').run('M-e'),/INCONSISTENT/);
 assert.throws(()=>db.prepare('UPDATE members SET active=0 WHERE member_id=?').run('M-e'),/INCONSISTENT/);
 assert.throws(()=>db.prepare('UPDATE app_shared_role_state SET member_id=?,role_version=1 WHERE member_id=?').run('M-d','M-e'),/INCONSISTENT/);
 // Preserve the actual ordered withdrawal guards; no direct active-row delete.
 assert.throws(()=>db.prepare('DELETE FROM members WHERE member_id=?').run('M-b'),/MEMBER_DELETE_GUARD/);
 const at='2026-12-06T00:00:00.000Z',op='OP-SYN-withdraw-b';
 db.exec('BEGIN');
 try{
  db.prepare("INSERT INTO withdrawal_history(member_id,display_name,withdrawn_at_raw,withdrawn_by_member_id,state,operation_id) VALUES(?,?,?,?, 'processing',?)").run('M-b','架空',at,'M-a',op);
  db.prepare('UPDATE members SET active=0 WHERE member_id=? AND active=1 AND is_admin=0').run('M-b');
  db.prepare("UPDATE withdrawal_history SET state='completed' WHERE operation_id=? AND state='processing'").run(op);
  db.prepare('DELETE FROM members WHERE member_id=? AND active=0 AND is_admin=0').run('M-b');
  db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'member.manage.withdraw',?,?,?,?)").run(op,'M-a',at,'M-b',JSON.stringify({response:{memberId:'M-b',state:'completed'}}));
  db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e;}
 assert.equal(db.prepare('SELECT state FROM withdrawal_history WHERE operation_id=?').get(op).state,'completed');
 assert.throws(()=>db.prepare('DELETE FROM operation_audit WHERE operation_id=?').run(op),/MEMBER_AUDIT_IMMUTABLE/);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM app_shared_role_state WHERE member_id=?').get('M-b').n,0);
 assert.throws(()=>db.prepare('UPDATE members SET active=0 WHERE member_id=?').run('M-a'),/DEVELOPER_IDENTITY_PROTECTED/);
 assert.throws(()=>db.prepare('DELETE FROM members WHERE member_id=?').run('M-a'),/MEMBER_DELETE_GUARD|DEVELOPER_IDENTITY_PROTECTED|FOREIGN KEY/);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM app_developer_accounts').get().n,1);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM operation_audit').get().n,1);
 console.log('GEN141 fictional SQLite: additive shared-role state, no legacy account cloning, legacy protection retained, inactive/non-admin inconsistency rejected, ordinary withdrawal cascade PASS');
}finally{db.close()}
