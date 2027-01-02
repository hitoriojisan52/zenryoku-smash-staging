'use strict';
// Fixed, already observed predecessor and verification migration. No live authority.
const v35=Object.freeze({
 applicationRevision:'4e60aa5a9a1723c52d24ae22e2d9e93c85771fb2',
 executionRevision:'b5db36bcd790ea6e09812558fc5f1e0e25fff221',runId:53238364068,jobId:164868287413,runNumber:94,
 activeVersion:35,versionHash:'236dbfda3877a7c9c9b6fb04853f94208c5208efc2fb08a5781323850086c2f4',
 deploymentHash:'badbd4b8ae895517cf3895711f286ee958c228fc11a980fc8a15ce08b69accdd',
 packageDigest:'0f5ca99112e1e669afc76963875664666decacb46b5b9727e6e1a76ab75f0ec0',
 assetDigest:'4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99',
 namespaceHash:'4ae326bfe0e8146b2535cb70dc3832515bef3d21b4a4f20b36dcaee40305c8b3',versionCount:34,deploymentCount:33
});
// Fixed observed indexed predecessor, not a new authority or DDL permission.
const v36=Object.freeze({
 applicationRevision:'6918f3fb42b951d42d4ccc865c4d4716e75016a5',
 executionRevision:'7a7423be6aececf42c188f9c9f9c298254ea6ed5',runId:53261561485,jobId:164942381090,runNumber:96,
 activeVersion:36,versionHash:'bfb09e737e9960ffeb83757158749500ba82501cc8e63d8c19b642d8b64fc1a8',
 deploymentHash:'e4f71fea4a86022edca9ed5f0ddb09c3497f4463bbbaa714369d4ef6e2e65c7d',
 packageDigest:'fbb9209c33497736f2be96f5025ff83709db7f9c01b637df23cc227289846221',
 assetDigest:v35.assetDigest,namespaceHash:v35.namespaceHash,versionCount:35,deploymentCount:34
});
const installed=Object.freeze({indexInstallRunId:53251531724,indexInstallJobId:164910540139,indexInstallRevision:v36.executionRevision,indexInstallNumber:95});
const stageIndex=Object.freeze({
 applicationRevision:'3de86ec6f2a4346c014cffeba9dd82fbfcf6ff4a',runId:53242573228,jobId:164881127344,permitRecord:8297897648,
 sourceStageRun:53240869866,sourceStageDeployment:'9b919fe0-321f-42d9-b6fc-65af8f8805ea',sourceStageVersion:'2b87f3e9-ac1c-4b97-b2dd-7dae40fbc140',
 beforeDigest:'954ad00b47c6171a6ceb59d283f58a641696c5cb2d29d5b93d915c3053203a0c',
 afterDigest:'0fca1e43b63b98ef07df9252c10789881b5d4a41fc0151ae903e5bb0d5b09678',
 restoreDigest:'5b50e16302af2dd049b9bad139c6be98b8fdef8679612e73bec84ea081ab6389',
 planDigest:'0ebe578096841d7e67202d0b60440f5d550837a93672b1aaa732b6817f6222d9',
 rowsRead:21143,rowsWritten:157
});
function scalarMarker(log,marker){
 if(typeof log!=='string')return null;
 const lines=log.split(/\r?\n/).map(l=>l.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,'')).filter(l=>l.startsWith(marker+' '));
 if(lines.length!==1)return null;
 const raw=lines[0].slice(marker.length+1),masked=raw.startsWith('***')&&raw.endsWith('***'),json=masked?'{'+raw.slice(3,-3)+'}':raw;
 let x;try{x=JSON.parse(json)}catch{return null;}
 if(!x||Array.isArray(x)||typeof x!=='object'||JSON.stringify(x)!==json||Object.values(x).some(v=>v!==null&&typeof v==='object'))return null;
 return x;
}
const matches=(x,w)=>x!==null&&Object.entries(w).every(([k,v])=>Object.hasOwn(x,k)&&x[k]===v);
function verifyPriorLog(log,expected){
 if(expected!==v35&&expected!==v36)return false;
 const x=scalarMarker(log,expected===v36?'PRODUCTION_T01_INDEX_RETAIN_RESULT':'PRODUCTION_T01_RETAIN_RESULT');
 const {applicationRevision:revision,executionRevision,activeVersion,versionHash,deploymentHash,packageDigest,assetDigest,namespaceHash,versionCount,deploymentCount}=expected;
 return matches(x,{state:'t01-retain-code-only-verified',revision,executionRevision,activeVersion,versionHash,deploymentHash,packageDigest,assetDigest,namespaceHash,versionCount,deploymentCount,
  surfaceConfigurationVerified:true,schemaPreserved:true,healthVerified:true,unauthenticatedRefused:true,configurationWrites:0,versionBindingAdditions:0,rowsWritten:0,
  versionUploads:1,deploymentPosts:1,nrRefreshEnabled:true,t01Mode:'retain',practiceRewardsTransition:'retain',miniappLinkTransition:'retain-a48',retryAllowed:false});
}
function verifyV35Log(log){return verifyPriorLog(log,v35);}
function verifyStageIndexLog(log){
 return matches(scalarMarker(log,'Q29_STAGE_READ_INDEX_INSTALL_COMPLETE'),{classification:'READ_INDEX_INSTALLED_RETAIN',beforeDigest:stageIndex.beforeDigest,afterDigest:stageIndex.afterDigest,rowsRead:stageIndex.rowsRead,rowsWritten:stageIndex.rowsWritten,retryAllowed:false})&&
 matches(scalarMarker(log,'Q29_STAGE_READ_INDEX_RESTORE_POINT'),{at:'2027-01-02T03:33:06.907Z',digest:stageIndex.restoreDigest});
}
module.exports={v35,stageIndex,scalarMarker,verifyV35Log,verifyStageIndexLog};
// The combined optimization application revision is immutable. The
// verification job is fixed by the actual post-merge workflow inventory.
const next=Object.freeze({applicationRevision:'6918f3fb42b951d42d4ccc865c4d4716e75016a5',stageRunId:53243914681,stageJobId:164886300819,stageDeployment:'bc04a128-0a21-41ce-9add-f77240ade93a',stageVersion:'fcb680e4-2073-4521-9049-b0f0bb2df651'});
// Fixed successful stage witness for the V37 application revision.
const nextV37=Object.freeze({applicationRevision:'8ba4b9a73dd054d6be0176647c0dd30d669a824a',stageRunId:53270181781,stageJobId:164969815622,stageDeployment:'2b974c73-031d-497a-8d25-3491b595fb8e',stageVersion:'0231a831-ff11-4320-b846-11ce74e04c0f'});
function releaseFor(applicationRevision){
 if(applicationRevision===next.applicationRevision)return {target:next,prior:v35};
 if(applicationRevision===nextV37.applicationRevision)return {target:nextV37,prior:v36};
 return null;
}
function verifyNextStageLog(log,applicationRevision=next.applicationRevision){
 const release=releaseFor(applicationRevision);if(!release)return false;
 const target=release.target;
 if(typeof log!=='string')return false;
 const lines=log.split(/\r?\n/).map(x=>x.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,''));
 if(lines.filter(x=>x==='ZS_APP_STAGE_WORKER_WITNESS_COMPLETE').length!==1)return false;
 const v=scalarMarker(log,'ZS_ENTRY_TRANSFER_DO_STAGE_READY:');
 return matches(v,{revision:target.applicationRevision,deployment:target.stageDeployment,version:target.stageVersion,health:'active'});
}
const isPositive=x=>Number.isSafeInteger(x)&&x>0;
const isHash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const isSha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const isDot=x=>typeof x==='string'&&/^Sentinel_[a-f0-9]{24,80}$/.test(x);
const exact=(x,y)=>matches(x,y)&&Object.keys(x).length===Object.keys(y).length;
function indexScope({mode,revision,applicationRevision=next.applicationRevision,runNumber,stageDeviceRecord,stageEvidenceRecord,dotApprovalMessageId,indexInstallRunId,indexInstallJobId,indexInstallRevision,indexInstallNumber}={}){
 const release=releaseFor(applicationRevision),target=release?.target,prior=release?.prior;
 if(!release||prior===v36&&mode!=='t01_index_retain'||!['t01_index_install','t01_index_retain'].includes(mode)||!isSha(revision)||revision===target.applicationRevision||
 !isPositive(runNumber)||runNumber<=prior.runNumber||![stageDeviceRecord,stageEvidenceRecord].every(isPositive)||
 stageDeviceRecord===stageEvidenceRecord||!isDot(dotApprovalMessageId))throw Error('T01_INDEX_SCOPE');
 const retained=mode==='t01_index_retain';
 if(retained?(![indexInstallRunId,indexInstallJobId,indexInstallNumber].every(isPositive)||!isSha(indexInstallRevision)||indexInstallNumber<=v35.runNumber||indexInstallNumber>=runNumber):
 [indexInstallRunId,indexInstallJobId,indexInstallRevision,indexInstallNumber].some(v=>v!==undefined))throw Error('T01_INDEX_SCOPE');
 if(prior===v36&&!exact({indexInstallRunId,indexInstallJobId,indexInstallRevision,indexInstallNumber},installed))throw Error('T01_INDEX_PREDECESSOR');
 const catalog=require('./q29-read-index-catalog.cjs').productionCatalogPlan();
 return Object.freeze({
  ...target,stageDeviceRecord,stageEvidenceRecord,dotApprovalMessageId,
  revision,runNumber,workflowId:442113753,targetHash:'de151acae789e817d8b40f764a45d36bd12142b61b1a1e8f2269c69f9d755667',
  previousProductionRevision:'ff560791bba6e1bfb81ba0072b078c9dd2845b39',
  priorRevision:prior.applicationRevision,priorExecutionRevision:prior.executionRevision,priorVersionHash:prior.versionHash,priorDeploymentHash:prior.deploymentHash,priorPackageDigest:prior.packageDigest,
  activeNumber:prior.activeVersion,versionCount:prior.versionCount,deploymentCount:prior.deploymentCount,priorRunId:prior.runId,priorJobId:prior.jobId,
  assetDigest:prior.assetDigest,t01NamespaceHash:prior.namespaceHash,
  stageIndexRunId:stageIndex.runId,stageIndexJobId:stageIndex.jobId,stageIndexRevision:stageIndex.applicationRevision,stageIndexBeforeDigest:stageIndex.beforeDigest,stageIndexAfterDigest:stageIndex.afterDigest,
  beforeDigest:catalog.beforeDigest,afterDigest:catalog.afterDigest,
  operation:retained?'retain-code-only-indexed':'install-two-fixed-indexes-v35-retain',approvalChannel:'Dot',
  priorTagPrefix:'zs-entry-offline-',activationAt:'2026-12-16T15:00:00.000Z',nrRefreshTransition:'retain',entryReleaseTransition:'retain',miniappLinkTransition:'retain-a48',practiceRewardsTransition:'retain',practiceRewardsFrom:'2026-12-27T11:00:00.000Z',
  participationLockSchemaDigest:require('./app-native-production-participation-lock-schema.cjs').participationLockPlan().afterDigest,
  parkingSchemaDigest:require('./app-native-production-parking-schema.cjs').parkingSchemaPlan().afterDigest,
  ...(retained?{indexInstallRunId,indexInstallJobId,indexInstallRevision,indexInstallNumber,indexCatalogProfile:'q29-a03-read-index-v1'}:{})
 });
}
function verifyProductionIndexInstallLog(log,scope){
 const x=scalarMarker(log,'PRODUCTION_T01_INDEX_INSTALL_RESULT');
 return matches(x,{state:'installed-retain-v35',revision:v35.applicationRevision,executionRevision:scope.indexInstallRevision,
  versionHash:v35.versionHash,deploymentHash:v35.deploymentHash,activeVersion:35,beforeDigest:scope.beforeDigest,afterDigest:scope.afterDigest,
  writeCalls:1,configurationWrites:0,versionUploads:0,deploymentPosts:0,healthVerified:true,schemaPreserved:true,retryAllowed:false})&&
 Number.isSafeInteger(x.rowsRead)&&x.rowsRead>=0&&Number.isSafeInteger(x.rowsWritten)&&x.rowsWritten>=0;
}
Object.assign(module.exports,{next,nextV37,v36,installed,releaseFor,indexScope,verifyNextStageLog,verifyPriorLog,verifyProductionIndexInstallLog,isDot,exact});
