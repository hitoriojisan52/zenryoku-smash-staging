'use strict';
const assert=require('node:assert/strict');
const {parkingSchemaPlan}=require('../scripts/app-native-production-parking-schema.cjs');
const {addition,selectProductionParkingReleaseCatalog:select,verifyProductionParkingAdditionResult:proved}=require('../scripts/app-native-production-parking-release-catalog.cjs');
const p=parkingSchemaPlan();
const body=results=>({success:true,result:[{success:true,results,meta:{rows_read:results.length,rows_written:0}}]});
const lock={participationLockSchemaDigest:p.beforeDigest};
const both={...lock,parkingSchemaDigest:p.afterDigest};
assert.equal(select(lock).verify(body(p.before)).catalogDigest,p.beforeDigest);
assert.equal(select(both).verify(body(p.objects)).catalogDigest,p.afterDigest);
assert.throws(()=>select({parkingSchemaDigest:p.afterDigest}));
assert.throws(()=>select({...lock,parkingSchemaDigest:p.beforeDigest}));
assert.throws(()=>select(lock).verify(body(p.objects)));
assert.throws(()=>select(both).verify(body(p.before)));
assert.throws(()=>select(both).verify(body(p.objects.filter(x=>x.type!=='trigger'||!x.name.startsWith('practice_parking_')))));
assert.throws(()=>select(both).verify(body([...p.objects,{type:'table',name:'unexpected',tbl_name:'unexpected',sql:'CREATE TABLE unexpected(id)'}])));
const r={state:'parking-schema-verified',activeVersion:addition.activeVersion,activeRevision:addition.activeRevision,
 planDigest:p.digest,beforeDigest:p.beforeDigest,afterDigest:p.afterDigest,ddlBatches:1,defaultOff:true,parkingRequests:0,
 existingPracticesAndAttendancesPreserved:true,bookmarkVerified:true,workerInvocations:0,deploymentPosts:0,retryAllowed:false};
assert.equal(proved(r),p.afterDigest);
for(const [k,v] of Object.entries({state:'acknowledged-readback-incomplete',activeVersion:21,planDigest:p.afterDigest,beforeDigest:p.afterDigest,ddlBatches:2,defaultOff:false,
 parkingRequests:1,existingPracticesAndAttendancesPreserved:false,bookmarkVerified:false,workerInvocations:1,deploymentPosts:1,retryAllowed:true}))assert.throws(()=>proved({...r,[k]:v}),k);
const {parkingReleaseScopeMatches,verifyParkingReleaseLog}=require('../scripts/app-native-production-normal-execution.cjs');
const scope=require('../scripts/app-native-production-receipt-schema-execution.cjs').parking.scopeFor(addition.revision,addition.runNumber);
const expected={activeNumber:scope.activeVersion,priorRevision:scope.activeRevision,priorVersionHash:scope.activeVersionHash,
 priorDeploymentHash:scope.activeDeploymentHash,targetHash:scope.targetHash,participationLockSchemaDigest:scope.beforeDigest,
 parkingSchemaDigest:scope.afterDigest,parkingSchemaRunId:addition.runId,parkingSchemaJobId:addition.jobId};
assert.equal(parkingReleaseScopeMatches(expected,'v16_ordinary'),true);
for(const k of Object.keys(expected)){
 const { [k]: omitted, ...partial }=expected;
 assert.equal(parkingReleaseScopeMatches(partial,'v16_ordinary'),false,k);
}
assert.equal(parkingReleaseScopeMatches(expected,'v16_ordinary_rollback'),true);
assert.equal(parkingReleaseScopeMatches({...expected,activeNumber:23},'v16_ordinary_rollback'),false);
assert.equal(parkingReleaseScopeMatches(expected,'v16_rollback'),false);
assert.equal(parkingReleaseScopeMatches(expected,'v16_ordinary_resume'),false);
const prefix='PRODUCTION_PARKING_SCHEMA_PHASE ';
const lines=[prefix+'RECOVERY_POINT_VERIFIED {}',prefix+'DDL_INTENT {}',prefix+'DDL_ACK_NOT_FINAL {}','PRODUCTION_PARKING_SCHEMA_RESULT '+JSON.stringify(r)];
const log=xs=>xs.map(s=>'2026-12-21T14:06:08.000Z '+s).join('\n');
assert.equal(verifyParkingReleaseLog(log(lines)),p.afterDigest);
assert.throws(()=>verifyParkingReleaseLog(log(lines.slice(0,-1))));
assert.throws(()=>verifyParkingReleaseLog(log([lines[0],lines[2],lines[1],lines[3]])));
assert.throws(()=>verifyParkingReleaseLog(log([...lines,lines[3]])));
assert.throws(()=>verifyParkingReleaseLog(log([...lines,prefix+'STOP {}'])));
console.log('PASS: scoped catalog selection and preservation evidence; partial, mismatched and unknown outcomes stop.');
