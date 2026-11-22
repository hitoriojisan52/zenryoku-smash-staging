#!/usr/bin/env node
// Phase53 synthetic OFFLINE SQLite regression: trigger writes inflate meta.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../d1-staging/phase53/disposable-native-audit-worker.mjs',import.meta.url),'utf8');
assert.ok(source.includes("acknowledgeInspection+' RETURNING inspection_ref'"));
assert.ok(source.includes('result[0].results.length'));
assert.ok(!source.includes('updated=changes(result[0])'));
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
}finally{db.close();}
console.log('PHASE53_ACK_RETURNING_ROW_COUNT_NOT_TRIGGER_META_PASS');
console.log('PHASE53_TRIGGER_AUDIT_FAILURE_ROLLS_BACK_RECEIPT_PASS');
