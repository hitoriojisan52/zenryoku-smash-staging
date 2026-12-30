'use strict';
// Structural catalog selection only. The ordinary release caller is still
// responsible for authenticating the owner permit and the Actions evidence.
const {participationLockPlan,verifyParticipationLockCatalog}=require('./app-native-production-participation-lock-schema.cjs');
const {parkingSchemaPlan,verifyParkingCatalog}=require('./app-native-production-parking-schema.cjs');

const addition=Object.freeze({
 workflowId:442091881,runNumber:85,runId:50817344009,jobId:156831185723,
 revision:'a2b6305a4b5fb1edf815e1ea32d1854363e19e39',
 activeVersion:22,activeRevision:'bab70f8f9da7efaf07c150a79dc9720e28f51659',
});
const fail=()=>{throw new Error('PUBLIC_PARKING_RELEASE_CATALOG')};

function selectProductionParkingReleaseCatalog({participationLockSchemaDigest,parkingSchemaDigest,miniappLinkTransition,allowLedgerOverlay=require('./app-native-production-menu-v4-release-policy.cjs').isV4Mode(miniappLinkTransition)}={}){
 const lock=participationLockPlan(),parking=parkingSchemaPlan();
 if(participationLockSchemaDigest!==lock.afterDigest||parking.beforeDigest!==lock.afterDigest)fail();
 if(parkingSchemaDigest===undefined){
  return {query:lock.query,verify:verifyParticipationLockCatalog};
 }
 if(parkingSchemaDigest!==parking.afterDigest)fail();
 return {query:parking.query,verify(body){
  const result=allowLedgerOverlay?require('./q29-production-ledger-catalog.cjs').verifyCatalog(body):verifyParkingCatalog(body,true);
  if(result.catalogDigest!==parkingSchemaDigest&&!(allowLedgerOverlay&&result.mode==='certified'&&result.catalogDigest===require('./q29-production-ledger-catalog.cjs').catalogPlan().afterDigest))fail();
  return result;
 }};
}

function verifyProductionParkingAdditionResult(r){
 const p=parkingSchemaPlan();
 if(r?.state!=='parking-schema-verified'||r.activeVersion!==addition.activeVersion||
    r.activeRevision!==addition.activeRevision||r.planDigest!==p.digest||
    r.beforeDigest!==p.beforeDigest||r.afterDigest!==p.afterDigest||
    r.ddlBatches!==1||r.defaultOff!==true||r.parkingRequests!==0||
    r.existingPracticesAndAttendancesPreserved!==true||r.bookmarkVerified!==true||
    r.workerInvocations!==0||r.deploymentPosts!==0||r.retryAllowed!==false)fail();
 return r.afterDigest;
}
module.exports={addition,selectProductionParkingReleaseCatalog,verifyProductionParkingAdditionResult};
