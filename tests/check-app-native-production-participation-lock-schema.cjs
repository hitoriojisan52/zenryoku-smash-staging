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
 const {participationLockContinuityMatches,verifyParticipationLockV20Log}=require('../scripts/app-native-production-normal-execution.cjs');
 const v20={...permit,runNumber:69,activeNumber:20,participationLockSchemaRunId:50292051683,participationLockSchemaJobId:155124657389,
  priorRevision:'69c2e9a4440ca7ffc4bf0bf184baf47517d657b8',
  priorVersionHash:'9092a9671d479e3d0cbaaaa629b46d08989f3ff5d1ed7cbb2815904f2bfce284',
  priorDeploymentHash:'7ef304406e84540e314a1a3cc7c70c776f91949c30a7baedc1a40db7af866dc1',
  priorPackageDigest:'c714698dc61e8403440ad3744d196e4dc56338c0ff477a74bbf5b05b12dfb152',
  assetDigest:'4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99'};
 assert.equal(participationLockContinuityMatches(v20,'v16_ordinary'),true);
 assert.equal(participationLockContinuityMatches({...v20,activeNumber:21,runNumber:70},'v16_ordinary'),true);
 for(const x of [{runNumber:68},{activeNumber:19},{activeNumber:'20'},{participationLockSchemaRunId:1},{participationLockSchemaJobId:1},
  {targetHash:'0'.repeat(64)},{participationLockSchemaDigest:'0'.repeat(64)},{priorVersionHash:'0'.repeat(64)},{priorDeploymentHash:'0'.repeat(64)},
  {priorPackageDigest:'0'.repeat(64)},{assetDigest:'0'.repeat(64)},{priorRevision:'0'.repeat(40)}]){
  assert.equal(participationLockContinuityMatches({...v20,...x},'v16_ordinary'),false,JSON.stringify(x));
 }
 for(const op of ['v16_ordinary_rollback','v16_ordinary_resume','v16_update',null])assert.equal(participationLockContinuityMatches(v20,op),false);
 const activationAt='2026-12-16T15:00:00.000Z',pkg={packageDigest:v20.priorPackageDigest,assetDigest:v20.assetDigest};
 const source={sourceVersionHash:permit.priorVersionHash,sourceDeploymentHash:permit.priorDeploymentHash};
 const phase=(k,v)=>'PRODUCTION_NORMAL_EXECUTION_PHASE '+k+' '+JSON.stringify(v);
 const final={state:'entry-1121-retain-update-verified',activeVersion:20,revision:v20.priorRevision,executionRevision:v20.priorRevision,sourceRevision:permit.priorRevision,
  versionHash:v20.priorVersionHash,deploymentHash:v20.priorDeploymentHash,...pkg,activationAt,
  versionCount:19,deploymentCount:18,surfaceConfigurationVerified:true,schemaPreserved:true,healthVerified:true,nrRefreshEnabled:true,unauthenticatedRefused:true,
  cronConfigured:true,cronCount:3,versionUploads:1,deploymentPosts:1,configurationWrites:0,rowsWritten:0,retryAllowed:false};
 const v20Rows=[phase('PUBLIC_UPLOAD_INTENT',{...source,...pkg,activationAt,intentAt:100}),
  phase('PUBLIC_UPLOAD_ACK_NOT_FINAL',{digest:v20.priorVersionHash}),
  phase('V16_ORDINARY_DEPLOY_AUTHORIZED',{runId:50300805785,executionRevision:v20.priorRevision,applicationRevision:v20.priorRevision,
   ...source,createdVersionHash:v20.priorVersionHash,...pkg,activationAt,intentAt:110}),
  phase('PUBLIC_DEPLOY_ACK_NOT_FINAL',{digest:v20.priorDeploymentHash}),
  'PRODUCTION_1121_V16_RESULT '+JSON.stringify(final)];
 const v20Trace=v20Rows.join('\n'),period={start:90,end:120};
 assert.equal(verifyParticipationLockV20Log(v20Trace,period),true);
 for(const bad of [v20Trace.replace('"schemaPreserved":true','"schemaPreserved":false'),v20Trace.replace('"rowsWritten":0','"rowsWritten":1'),
  v20Rows.filter((_,i)=>i!==3).join('\n'),v20Trace+'\n'+v20Rows[4],v20Trace.replace('50300805785','50300805786'),
  v20Trace+'\n'+phase('PUBLIC_STOP_NO_RETRY',{retryAllowed:false})])
  assert.throws(()=>verifyParticipationLockV20Log(bad,period),/PARTICIPATION_LOCK_V20_LOG|ENTRY_1121_SOURCE_INTENT/);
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
