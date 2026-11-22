#!/usr/bin/env node
// Phase53 synthetic OFFLINE SQLite regression: trigger writes inflate meta.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../d1-staging/phase53/disposable-native-audit-worker.mjs',import.meta.url),'utf8');
assert.ok(source.includes("acknowledgeInspection+' RETURNING inspection_ref'"));
assert.ok(source.includes('result[0].results.length'));
assert.ok(!source.includes('updated=changes(result[0])'));
assert.ok(source.includes('AND is_admin=1 RETURNING member_id'));
assert.ok(source.includes('DELETE FROM members WHERE member_id=? RETURNING member_id'));
// A plain inspection INSERT has no audit trigger; its meta.changes is 1.
const db=new DatabaseSync(':memory:');
try{
  db.exec([
    'PRAGMA foreign_keys=ON;',
    'CREATE TABLE receipt(id TEXT PRIMARY KEY,ack INTEGER);',
    'CREATE TABLE audit(id TEXT PRIMARY KEY,ack INTEGER, FOREIGN KEY(id) REFERENCES receipt(id));',
    'CREATE TRIGGER audit_on_ack AFTER UPDATE OF ack ON receipt',
    'WHEN OLD.ack IS NULL AND NEW.ack IS NOT NULL',
    'BEGIN INSERT INTO audit VALUES(NEW.id,NEW.ack); END;',
    "INSERT INTO receipt(id,ack) VALUES('FAKE_ACK_53',NULL);"
  ].join('\n'));
  const before=db.prepare('SELECT total_changes() AS changes').get().changes;
  const sql='UPDATE receipt SET ack=? WHERE id=? AND ack IS NULL RETURNING id';
  const rows=db.prepare(sql).all(1000,'FAKE_ACK_53');
  assert.equal(rows.length,1);
  assert.equal(rows[0].id,'FAKE_ACK_53'); // node:sqlite returns null-prototype objects
  assert.equal(db.prepare('SELECT total_changes() AS changes').get().changes-before,2);
  assert.equal(db.prepare('SELECT count(*) AS n FROM audit').get().n,1);
  assert.deepEqual(db.prepare(sql).all(1000,'FAKE_ACK_53'),[]);
  assert.equal(db.prepare('SELECT count(*) AS n FROM audit').get().n,1);
  db.exec("CREATE TRIGGER synthetic_fault BEFORE INSERT ON audit BEGIN SELECT RAISE(ABORT,'fake_fault'); END");
  db.prepare("INSERT INTO receipt VALUES('FAKE_ACK_54',NULL)").run();
  assert.throws(()=>db.prepare(sql).all(1000,'FAKE_ACK_54'));
  assert.equal(db.prepare("SELECT ack FROM receipt WHERE id='FAKE_ACK_54'").get().ack,null);
  assert.equal(db.prepare('SELECT count(*) AS n FROM audit').get().n,1);
  db.exec([
    'CREATE TABLE member(id TEXT PRIMARY KEY,admin INTEGER);',
    'CREATE TABLE fence(id TEXT PRIMARY KEY,rev INTEGER);',
    'CREATE TRIGGER role_fence AFTER UPDATE OF admin ON member',
    'BEGIN UPDATE fence SET rev=rev+1 WHERE id=NEW.id; END;',
    'CREATE TRIGGER withdraw_fence AFTER DELETE ON member',
    'BEGIN UPDATE fence SET rev=rev+1 WHERE id=OLD.id; END;',
    "INSERT INTO member VALUES('FAKE_MEMBER',1);",
    "INSERT INTO fence VALUES('FAKE_MEMBER',1);"
  ].join('\n'));
  const initial=db.prepare('SELECT total_changes() AS n').get().n;
  const role=db.prepare(
    'UPDATE member SET admin=0 WHERE id=? AND admin=1 RETURNING id'
  ).all('FAKE_MEMBER');
  assert.equal(role.length,1);
  assert.equal(role[0].id,'FAKE_MEMBER');
  assert.equal(db.prepare('SELECT total_changes() AS n').get().n-initial,2);
  const withdrawn=db.prepare('DELETE FROM member WHERE id=? RETURNING id')
    .all('FAKE_MEMBER');
  assert.equal(withdrawn.length,1);
  assert.equal(db.prepare('SELECT rev FROM fence WHERE id=?')
    .get('FAKE_MEMBER').rev,3);
}finally{db.close();}
console.log('PHASE53_ACK_RETURNING_ROW_COUNT_NOT_TRIGGER_META_PASS');
console.log('PHASE53_TRIGGER_AUDIT_FAILURE_ROLLS_BACK_RECEIPT_PASS');
console.log('PHASE53_MEMBER_ROLE_WITHDRAW_RETURNING_NOT_META_PASS');
