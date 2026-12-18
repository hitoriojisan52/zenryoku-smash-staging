'use strict';
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {participationLockPlan,verifyParticipationLockCatalog,participationLockReadPlan,verifyParticipationLockRead,verifyParticipationLockAck}=require('../scripts/app-native-production-participation-lock-schema.cjs');
const p=participationLockPlan();
const fixture=()=>{
 const db=new DatabaseSync(':memory:');
 db.exec('PRAGMA foreign_keys=ON;');
 for(const k of ['table','index','view','trigger'])for(const o of p.before.filter(o=>o.type===k))db.exec(o.sql);
 return db;
};
const write=(db,batch=p.batch)=>{
 db.exec('BEGIN IMMEDIATE');
 try{for(const s of batch)db.prepare(s.sql).all(...s.params);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
};
const beforeInsert="INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,enabled,remark,version) VALUES(?,?,?,?,?,?,?,?,?)";
const add=(db,id)=>db.prepare(beforeInsert).run(id,id==='fixture-old-worker'?'2026-12-20':'2026-12-19','fixture','10:00','12:00',2,0,'fixture',1);
const readBack=(db,after)=>({success:true,result:participationLockReadPlan(after).batch.map(x=>({
 success:true,results:db.prepare(x.sql).all(...x.params),meta:{rows_read:300,rows_written:0}
}))});
const fakeAck=db=>({success:true,result:[{success:true,results:db.prepare(p.query.sql).all(),meta:{rows_read:300,rows_written:0}}]});
{
 const db=fixture();
 try{
  assert.throws(()=>verifyParticipationLockCatalog(fakeAck(db)),/CATALOG/);
  add(db,'fixture-before');
  const before=verifyParticipationLockRead(readBack(db,false));
  write(db);
  const after=verifyParticipationLockRead(readBack(db,true),true);
  assert.equal(before.dataDigest,after.dataDigest);
  assert.deepEqual(before.counts,after.counts);
  assert.equal(after.catalogDigest,p.afterDigest);
  assert.equal(verifyParticipationLockCatalog(fakeAck(db)).catalogDigest,p.afterDigest);
  assert.deepEqual(db.prepare('SELECT practice_id,remark,version,participation_locked FROM practices').all().map(x=>({...x})),
   [{practice_id:'fixture-before',remark:'fixture',version:1,participation_locked:0}]);
  // Production V19 writes specify named columns, so old writers still default OFF.
  add(db,'fixture-old-worker');
  assert.equal(db.prepare("SELECT participation_locked FROM practices WHERE practice_id='fixture-old-worker'").get().participation_locked,0);
  assert.throws(()=>db.exec("UPDATE practices SET participation_locked=2"),/CHECK/);
  db.exec("UPDATE practices SET participation_locked=1 WHERE practice_id='fixture-before'");
  assert.equal(verifyParticipationLockCatalog(fakeAck(db)).catalogDigest,p.afterDigest);
  assert.throws(()=>verifyParticipationLockRead(readBack(db,true),true),/NOT_ALL_OFF/);
  assert.throws(()=>write(db),/malformed JSON/);
  assert.equal(db.prepare("SELECT participation_locked FROM practices WHERE practice_id='fixture-before'").get().participation_locked,1);
 }finally{db.close()}
}
{
 const db=fixture();
 try{
  add(db,'fixture-preserved');
  assert.throws(()=>write(db,[p.batch[0],p.batch[1],{sql:'SELECT json_extract(\'fail\',\'$.x\')',params:[]}]),/malformed JSON/);
  assert.equal(db.prepare(p.column.sql).all().length,0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM practices').get().n,1);
  db.exec('CREATE TABLE unexpected(x);');
  assert.throws(()=>write(db),/malformed JSON/);
  assert.equal(db.prepare(p.column.sql).all().length,0);
 }finally{db.close()}
}
{
 const ack={success:true,result:[0,1,2].map(i=>({success:true,results:i===1?[]:[{authorized:1}],meta:{rows_read:3,rows_written:i===1?2:0}}))};
 const reserve={rowsReadLimit:20,rowsWrittenLimit:10};
 assert.equal(verifyParticipationLockAck(ack,reserve).final,false);
 assert.throws(()=>verifyParticipationLockAck(ack,{...reserve,rowsWrittenLimit:0}),/DDL_BUDGET/);
 delete ack.result[1].meta.rows_written;
 assert.throws(()=>verifyParticipationLockAck(ack,reserve),/DDL_ACK/);
}
{
 const {participationLockRecoveryWitnessMatches,participationLockScopeMatches,participationLockRepairCompare}=require('../scripts/app-native-production-normal-execution.cjs');
 const base='91f4c9b56c940450ea66158085865af4da8cb3c5',head='a'.repeat(40);
 const schema=require('../scripts/app-native-production-receipt-schema-execution.cjs').lock.scopeFor(base,77);
 const permit={activeNumber:schema.activeVersion,priorRevision:schema.activeRevision,priorVersionHash:schema.activeVersionHash,
  priorDeploymentHash:schema.activeDeploymentHash,targetHash:schema.targetHash,participationLockSchemaDigest:schema.afterDigest};
 assert.equal(participationLockScopeMatches(permit),true);
 assert.equal(participationLockScopeMatches({...permit,priorDeploymentHash:(schema.activeDeploymentHash[0]==='0'?'1':'0')+schema.activeDeploymentHash.slice(1)}),false);
 assert.equal(participationLockScopeMatches({...permit,participationLockSchemaDigest:'0'.repeat(64)}),false);
 assert.equal(participationLockScopeMatches({...permit,targetHash:'0'.repeat(64)}),false);
 const witness={activeVersion:schema.activeVersion,activeRevision:schema.activeRevision,activeVersionHash:schema.activeVersionHash,
  activeDeploymentHash:schema.activeDeploymentHash,catalogDigest:schema.beforeDigest,planDigest:schema.planDigest,bookmarkDigest:'9'.repeat(64)};
 const trace=v=>'2026-12-18T12:10:05.4178299Z PRODUCTION_PARTICIPATION_LOCK_SCHEMA_PHASE RECOVERY_POINT_VERIFIED '+JSON.stringify(v);
 assert.equal(participationLockRecoveryWitnessMatches(trace(witness),permit),true);
 assert.equal(participationLockRecoveryWitnessMatches(trace({...witness,activeDeploymentHash:'0'.repeat(64)}),permit),false);
 assert.equal(participationLockRecoveryWitnessMatches(trace({...witness,catalogDigest:'0'.repeat(64)}),permit),false);
 assert.equal(participationLockRecoveryWitnessMatches(trace(witness)+'\n'+trace(witness),permit),false);
 const files=['scripts/app-native-production-normal-execution.cjs','tests/check-app-native-production-participation-lock-schema.cjs','docs/ACTIVE_TASK.md'].map(filename=>({filename,status:'modified'}));
 const c={status:'ahead',behind_by:0,ahead_by:1,total_commits:1,base_commit:{sha:base},
  merge_base_commit:{sha:base},commits:[{sha:head}],files};
 assert.equal(participationLockRepairCompare(c,head),true);
 assert.equal(participationLockRepairCompare({...c,ahead_by:2,total_commits:2,commits:[{sha:'b'.repeat(40)},{sha:head}]},head),true);
 assert.equal(participationLockRepairCompare({...c,behind_by:1},head),false);
 assert.equal(participationLockRepairCompare({...c,merge_base_commit:{sha:'b'.repeat(40)}},head),false);
 assert.equal(participationLockRepairCompare({...c,commits:[{sha:'b'.repeat(40)}]},head),false);
 assert.equal(participationLockRepairCompare({...c,files:[...files,{filename:'d1-staging/app-native/schedule-participation-lock.mjs',status:'modified'}]},head),false);
 assert.equal(participationLockRepairCompare({...c,files:[files[0],{...files[1],status:'renamed',previous_filename:'other'},files[2]]},head),false);
 assert.equal(participationLockRepairCompare({...c,files:[files[0],files[0],files[2]]},head),false);
}
console.log('PASS #1154 production catalog delta, default-off, legacy insert, replay/drift rejection and SQLite rollback');
