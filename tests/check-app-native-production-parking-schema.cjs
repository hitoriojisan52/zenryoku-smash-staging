'use strict';
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {parkingSchemaPlan,verifyParkingCatalog,initialOff,parkingReadPlan,verifyParkingRead,verifyParkingAck}=require('../scripts/app-native-production-parking-schema.cjs');
const p=parkingSchemaPlan();
const catalog=db=>db.prepare(p.query.sql).all();
const envelope=results=>({success:true,result:[{success:true,results,meta:{rows_read:results.length,rows_written:0}}]});
const run=(db,batch=p.batch)=>{
 db.exec('BEGIN IMMEDIATE');
 try{
  for(const {sql,params} of batch){
   const s=db.prepare(sql);
   if(sql.startsWith('SELECT '))assert.equal(s.get(...params).authorized,1);
   else s.run(...params);
  }
  db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e}
};
function create(){
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
 for(const type of ['table','index','view','trigger'])for(const a of p.before.filter(o=>o.type===type))db.exec(a.sql);
 return db;
}
const rows=db=>[
 'SELECT practice_id,practice_date,place,remark,version,participation_locked FROM practices ORDER BY practice_id',
 'SELECT * FROM members ORDER BY member_id',
 'SELECT * FROM attendances ORDER BY practice_id,participant_id',
 'SELECT * FROM ledger_rows ORDER BY row_id',
 'SELECT * FROM operation_audit ORDER BY operation_id'
].map(sql=>db.prepare(sql).all());
const db=create();
db.exec(`
 INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES ('m','Fixture','test-only',1,0);
 INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,enabled,remark,version)
 VALUES ('p','2099-01-01','Fixture','09:00','11:00',2,0,'keep',1);
 INSERT INTO attendances(practice_id,participant_id,display_name,category,attending,remark)
 VALUES ('p','m','Fixture','member',1,'keep');
 INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,status,version)
 VALUES ('fixture-ledger','2099-01-01','Fixture',1500,'other','confirmed',2);
 INSERT INTO operation_audit(operation_id,operation,timestamp_raw,result_json)
 VALUES ('old','fixture.test','2099-01-01T00:00:00Z','{}');
`);
const before=rows(db);
const readback=(after)=>({success:true,result:parkingReadPlan(after).batch.map(({sql,params})=>{
 const results=db.prepare(sql).all(...params);return {success:true,results,meta:{rows_read:results.length,rows_written:0}};
})});
const beforeRead=verifyParkingRead(readback(false));
assert.equal(verifyParkingCatalog(envelope(catalog(db))).catalogDigest,p.beforeDigest);
run(db);
assert.deepEqual(rows(db),before);
const afterRead=verifyParkingRead(readback(true),true);
assert.equal(afterRead.dataDigest,beforeRead.dataDigest);
assert.deepEqual(afterRead.counts,beforeRead.counts);
assert.equal(verifyParkingCatalog(envelope(catalog(db)),true).catalogDigest,p.afterDigest);
assert.equal(db.prepare('SELECT '+initialOff+' AS ok').get().ok,1);
assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
assert.throws(()=>run(db));
assert.deepEqual(rows(db),before);
db.exec("UPDATE practices SET parking_enabled=1 WHERE practice_id='p'; INSERT INTO practice_parking_requests VALUES ('p','m','pending')");
assert.equal(db.prepare("SELECT parking_revision FROM practices WHERE practice_id='p'").get().parking_revision,1);
assert.throws(()=>verifyParkingRead(readback(true),true),/NOT_ALL_OFF/);
db.exec("UPDATE practices SET parking_enabled=0 WHERE practice_id='p'");
assert.equal(db.prepare("SELECT count(*) AS n FROM practice_parking_requests").get().n,0);
db.close();
for(const stop of [2,6,p.batch.length-1]){
 const d=create();
 assert.throws(()=>run(d,[...p.batch.slice(0,stop),{sql:"SELECT json_extract('bad','$.x') AS authorized",params:[]},...p.batch.slice(stop)]));
 assert.equal(verifyParkingCatalog(envelope(catalog(d))).catalogDigest,p.beforeDigest);
 d.close();
}
for(const sql of [p.batch[1].sql,'CREATE TABLE unrelated_fixture(x)']){
 const d=create();d.exec(sql);const prior=catalog(d);
 assert.throws(()=>verifyParkingCatalog(envelope(prior)));
 assert.throws(()=>run(d));assert.deepEqual(catalog(d),prior);d.close();
}
const ack={success:true,result:p.batch.map((_,i)=>({success:true,results:i===0||i===p.batch.length-1?[{authorized:1}]:[],meta:{rows_read:1,rows_written:0}}))};
const limits={rowsReadLimit:100,rowsWrittenLimit:100};
assert.equal(verifyParkingAck(ack,limits).final,false);
assert.throws(()=>verifyParkingAck({...ack,result:ack.result.slice(1)},limits));
assert.throws(()=>verifyParkingAck(ack,{...limits,rowsReadLimit:3}));
ack.result[0].meta.rows_written=1;
assert.throws(()=>verifyParkingAck(ack,limits));
console.log('PASS: exact 4 columns / 1 table / 8 triggers, preserved fixture records, initially OFF, partial/drift/duplicate rejected, atomic rollbacks.');
