'use strict';
const assert=require('node:assert/strict');
const {verifyInitialVersionInventory,versionHash}=require('../scripts/app-native-production-initialization-transport.cjs');
const {assertThirdHistory,createCombinedExecutor,secondExpected,verifyReconciliationRun,reconciliation,partial}=require('../scripts/app-native-production-third-recovery.cjs');
const ids=['11111111-1111-1111-8111-111111111111','22222222-2222-2222-8222-222222222222','33333333-3333-3333-8333-333333333333'];
const inv=(items)=>({success:true,result:items.map(i=>({id:ids[i-1],number:i,urls:[]})),result_info:{page:1,count:items.length,total_count:items.length,total_pages:1}});
const v=inv([2,3]),removed=versionHash(ids[0]),retained=versionHash(ids[1]);
assert.equal(verifyInitialVersionInventory(inv([2]),ids[1],undefined,removed),true);
assert.equal(verifyInitialVersionInventory(v,ids[2],retained,removed),true);
assert.equal(verifyInitialVersionInventory(inv([3,2]),ids[2],retained,removed),true);
for(const x of [inv([]),inv([1,2]),inv([1,2,3]),inv([3])])assert.throws(()=>verifyInitialVersionInventory(x,ids[1],undefined,removed),/RETAINED_INVENTORY/);
for(const change of [x=>x.result.pop(),x=>x.result_info.total_count=3,x=>x.result[0].number=1,x=>x.result[1].urls=['unexpected'],x=>x.result[0].id=ids[0]]){const x=structuredClone(v);change(x);assert.throws(()=>verifyInitialVersionInventory(x,ids[2],retained,removed),/RETAINED_INVENTORY/);}
assert.throws(()=>verifyInitialVersionInventory(v,ids[2],retained),/RECOVERY_INVENTORY/);
assert.equal(verifyInitialVersionInventory(inv([1,2]),ids[1],removed),true);
for(const p of [partial,reconciliation]){
 const r={id:p.id,workflow_id:p.workflow,run_number:p.number,run_attempt:1,event:'workflow_dispatch',head_branch:'main',head_sha:p.revision,path:p.path,status:'completed',conclusion:p.conclusion,actor:{id:357278270,login:'hitoriojisan52'},repository:{id:1459765623},head_repository:{id:1459765623}};
 const jobs={total_count:1,jobs:[{id:p.job,run_id:p.id,name:p.name,head_sha:p.revision,status:'completed',conclusion:p.conclusion,steps:[{name:p.step,status:'completed',conclusion:p.conclusion}]}]};
 assert.equal(verifyReconciliationRun(r,jobs,p,reconciliation.id+1),true);
 for(const changed of [{conclusion:null},{head_sha:'f'.repeat(40)},{run_attempt:2},{workflow_id:1}])assert.throws(()=>verifyReconciliationRun({...r,...changed},jobs,p,reconciliation.id+1),/RECONCILIATION/);
 assert.throws(()=>verifyReconciliationRun(r,{...jobs,jobs:[]},p,reconciliation.id+1),/RECONCILIATION/);
 assert.throws(()=>verifyReconciliationRun(r,jobs,p,p.id),/RECONCILIATION/);
}
assert.throws(()=>assertThirdHistory(secondExpected,{},Date.now()),/HISTORY_CAP/);
assert.throws(()=>createCombinedExecutor({env:{},event:{}}),/SCOPE/);
const {safePhase}=require('../scripts/app-native-production-initialization-workflow.cjs');
const d={revision:'a'.repeat(40),runId:1,versionHash:'b'.repeat(64),packageDigest:'c'.repeat(64),window:{from:1800000000,until:1800001800,extra:'not-logged'},extra:'not-logged'};
const label='PRODUCTION_INIT_PHASE THIRD_VERSION_READBACK_DIAGNOSTIC ';
const line=safePhase('THIRD_VERSION_READBACK_DIAGNOSTIC',d);
assert.ok(line.startsWith(label));
const recorded=JSON.parse(line.slice(label.length));
assert.deepEqual(recorded,{diagnosticOnly:true,runSuccessVerified:false,activationAllowed:false,publicationAllowed:false,revision:d.revision,runId:d.runId,versionHash:d.versionHash,packageDigest:d.packageDigest,window:{from:d.window.from,until:d.window.until}});
assert.ok(!line.includes('not-logged'));
for(const bad of [{revision:'bad'},{runId:0},{versionHash:'bad'},{packageDigest:'bad'},{window:{from:d.window.from,until:d.window.until+1}}])assert.throws(()=>safePhase('THIRD_VERSION_READBACK_DIAGNOSTIC',{...d,...bad}),/NO_GO_DIAGNOSTIC/);
console.log('Production retained-version inventory, reconciliation and scope checks PASS (offline only)');
