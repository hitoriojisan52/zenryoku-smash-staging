'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const {buildIsolatedFixture,localBatch,NAME,DBNAME,MARK,TABLE}=require('../scripts/shared-role-isolated-fixture.cjs');
const {inventorySql,inventoryDigest}=require('../scripts/shared-role-stage-package.cjs');
(async()=>{
 const root=path.resolve(__dirname,'..'),revision='a'.repeat(40),p=await buildIsolatedFixture(root,{revision});
 assert.equal(p.workerName,NAME);assert.equal(p.databaseName,DBNAME);assert.equal(p.fixtureOnly,true);assert.equal(p.deploymentAllowed,false);
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
 try{
  localBatch(db,p.batch);
  assert.equal(inventoryDigest(db.prepare(inventorySql).all()),p.inventoryDigest);
  assert.equal(db.prepare('SELECT marker FROM '+TABLE).get().marker,MARK);
  assert.equal(db.prepare('SELECT revision FROM '+TABLE).get().revision,revision);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name IN ('zs_app_business_stage_guard','zs_app_production_guard')").get().n,0);
  assert.deepEqual(db.prepare('SELECT member_id,is_admin FROM members ORDER BY member_id').all().map(x=>({...x})),[{member_id:'M-iso-member',is_admin:0},{member_id:'M-iso-owner',is_admin:1}]);
  assert.equal(db.prepare('SELECT balance_yen FROM ledger_rows').get().balance_yen,0);
  for(const n of ['app_shared_role_config','app_shared_role_state','app_developer_accounts','app_liff_sessions'])assert.equal(db.prepare('SELECT COUNT(*) AS n FROM '+n).get().n,0);
  assert.throws(()=>localBatch(db,p.batch));
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM members').get().n,2);
 }finally{db.close()}
 const wrong=new DatabaseSync(':memory:');try{wrong.exec('CREATE TABLE unrelated(x)');assert.throws(()=>localBatch(wrong,p.batch));assert.equal(wrong.prepare('SELECT COUNT(*) AS n FROM sqlite_master').get().n,1)}finally{wrong.close()}
 await assert.rejects(()=>buildIsolatedFixture(root,{revision:'bad'}),/SCOPE/);
 console.log('GEN172 isolated blank DB source-only fixture, exact schema replay, old marker removal, zero balance and no auth secrets, nonempty target rejection PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
