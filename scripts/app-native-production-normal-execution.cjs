'use strict';
// GEN129: one new closed normal deployment, after independently verified
// registration and additive schema. No public route, DELETE, Cron or D1 write.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spec,validateProductionTarget}=require('./app-native-production-target.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {createClient,createBoundedReadRate,targetHash,versionHash,parseLimits}=require('./app-native-production-version-reset.cjs');
const {createMainProof,createReadOnlyFetch}=require('./app-native-production-initialization-inspect.cjs');
const {collectQuota,verifyCombinedQuota,verifyQuota}=require('./app-native-production-measured-quota.cjs');
const {collectInitialQuotaEvidence:collectTypedQuotaEvidence}=require('./app-native-production-initialization-evidence.cjs'); // pure strict readers, not initial-operation authority
const {inspectOnly,inventoryState}=require('./app-native-production-closure-diagnostic.cjs');
const {validateClosure,rateSample,requireFresh}=require('./app-native-production-registration-evidence.cjs');
const {makePlan,verifyBatch,ordinarySchemaPlan,verifyOrdinarySchema,makeInitialFriendshipPlan,verifyInitialFriendshipBatch,verifyInitialFriendshipSchema}=require('./app-native-production-last-access-schema.cjs');
const {complete}=require('./app-native-production-upload-diagnostic.cjs');
const {supplyVersionInputs}=require('./app-native-production-metadata.cjs');
const {verifyNormalReceiptCompatibility}=require('./app-native-production-receipt-connect.cjs');
const {configurationStatus}=require('./app-native-production-initialization-config.cjs');
const {loadPdfAssets}=require('./native-receipt-pdf-assets.cjs');
const {materializeBundle,materializeInitialReleaseBundle}=require('./app-native-production-normal-package.cjs');
const {prepareOfflineEntryRecoveryTransition,prepareOfflineEntryRecoveryRollback,verifyOfflineEntryRecoveryRollback,prepareOfflineEntryOrdinaryUpload,verifyOfflineEntryOrdinaryCreated,prepareOfflineEntryOrdinaryActivation,verifyOfflineEntryOrdinaryActivation,prepareOfflineEntryReleaseUpload,verifyOfflineEntryReleaseCreated,prepareOfflineEntryReleaseActivation,verifyOfflineEntryReleaseActivation,prepareOfflineEntryCronTransition,verifyOfflineEntryCronTransition,preparePublicOrdinaryRecovery,preparePublicOrdinaryUpdate,verifyPublicOrdinaryCreated,preparePublicOrdinaryActivation,verifyPublicOrdinaryActivation,ordinarySettingsEvidence,prepareExistingVersionDeployment,prepareExistingReleaseActivation,verifyExistingReleaseActivation,prepareInitialReleaseVersionCandidate,verifyInitialReleaseVersionCreated,verifyOrdinaryInventoryObservation,ordinaryRecoveryWitness,verifyOrdinaryRecoveryWitness,ordinaryRecoveryInventory,verifyOrdinaryRecovery,verifyOrdinaryPrior,verifyOrdinaryPriorUnchanged,ordinaryBindingPlan,prepareOrdinaryClosedUpload,verifyOrdinaryClosedReadback,prepareInitialReleaseClosedUpload,verifyInitialReleaseClosedReadback,prepareInitialReleaseClosedAssets,initialReleaseClosedRecoveryWitness,verifyInitialReleaseClosedRecoveryWitness,initialReleaseClosedRecoveryInventory,verifyInitialReleaseClosedRecovery,verifyInitialReleaseFriendshipObservation,prepareAssets,completionToken,prepareClosedUpload,verifyNewVersion,verifyBindings,verifyInventoryTransition,verifyPriorSecrets}=require('./app-native-production-normal-deployment.cjs');
const {deploymentCommitment}=require('./app-native-production-initialization-package.cjs');
const rewards=require('./app-native-production-practice-reward-policy.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',owner=repo.split('/')[0],ownerId=357278270,repositoryId=1459765623;
const workflow='.github/workflows/app-native-production-normal-closed.yml',approvalRecord=7439382763,priorRun=47533653066,priorRevision='6d545249c0d176e7394c924c704aafd06191eff2';
const failedRun=47535664319,failedRevision='7dfed42a399d9a664bfb9900d4c3e4960c15f487',failureRecord=7440375075;
const secondFailedRun=47542058670,secondFailedRevision='dd824019ea756c9744ff739697fd7665b2853e9a',secondFailureRecord=7441355383,policyApprovalRecord=7441419524;
const thirdFailedRun=47548607284,thirdFailedRevision='e23c8606bd1f75255ddb2c5a74d2eac0fa20680f',thirdFailureRecord=7442341796;
const recoveryNotBefore='2026-12-05T18:38:00.000Z';
const fail=c=>{throw Error('PRODUCTION_NORMAL_EXECUTION_NO_GO_'+c)};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),empty=x=>Array.isArray(x)&&x.length===0;
const pos=n=>Number.isSafeInteger(n)&&n>0;
const validUuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s);
const okEnvelope=b=>b?.success===true&&(b.errors===null||empty(b.errors))&&Object.hasOwn(b,'result');
async function authorization({env,event,proveMain,fetcher=fetch,clock=Date.now}={}){
 const rev=env.GITHUB_SHA,runId=Number(env.GITHUB_RUN_ID),runNumber=Number(env.GITHUB_RUN_NUMBER),id=Number(event?.inputs?.permit_record);
 if(env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repositoryId)||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='deploy_closed'||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_ACTOR!==owner||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==rev||!/^[a-f0-9]{40}$/.test(rev||'')||event?.repository?.id!==repositoryId||event.sender?.id!==ownerId||event.sender.login!==owner||event.inputs.expected_sha!==rev||!['main','refs/heads/main'].includes(event.ref)||!pos(id)||!pos(runId)||!pos(runNumber)||env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true'||env.ZS_APP_PROD_ZONE_SCOPE_CONFIRMED!=='true'||!/^\S{20,500}$/.test(env.GITHUB_TOKEN||''))fail('AUTHORIZATION');
 let original,at=null,deadline=null,failedVerified=false;
 const get=async p=>{const r=await fetcher('https://api.github.com/repos/'+repo+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});if(r?.ok!==true||r.redirected!==false)fail('GITHUB_READ');return r.json()};
 const ownerComment=(c,n)=>c?.id===n&&c.issue_url==='https://api.github.com/repos/'+repo+'/issues/517'&&c.author_association==='OWNER'&&c.user?.id===ownerId&&c.user.login===owner&&c.user.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&typeof c.body==='string';
 const authorize=async()=>{
  at=null;if(await proveMain(rev)!==true)fail('MAIN_CHANGED');
  if(clock()<Date.parse(recoveryNotBefore))fail('OLD_SESSION_NOT_EXPIRED');
  const a=await get('/issues/comments/'+approvalRecord),c=await get('/issues/comments/'+id),p=await get('/actions/runs/'+priorRun),r=await get('/actions/runs/'+runId),w=await get('/actions/workflows/app-native-production-normal-closed.yml');
  if(!ownerComment(a,approvalRecord)||!a.body.includes('GEN129の通常稼働版の開発・検証・品質改善・成果保存、および安全条件成立後の本番非公開配備を承認します。')||!ownerComment(c,id)||c.body.length>2048)fail('APPROVAL');
  if(p?.id!==priorRun||p.workflow_id!==442091881||p.run_number!==6||p.run_attempt!==1||p.head_sha!==priorRevision||p.head_branch!=='main'||p.event!=='workflow_dispatch'||p.status!=='completed'||p.conclusion!=='success'||p.actor?.id!==ownerId||p.repository?.id!==repositoryId)fail('PRIOR_RUN');
  if(!failedVerified){
   const f=await get('/actions/runs/'+failedRun),e=await get('/issues/comments/'+failureRecord);
   if(f?.id!==failedRun||f.workflow_id!==442113753||f.run_number!==1||f.run_attempt!==1||f.head_sha!==failedRevision||f.head_branch!=='main'||f.status!=='completed'||f.conclusion!=='failure'||f.event!=='workflow_dispatch'||f.actor?.id!==ownerId||f.repository?.id!==repositoryId||!Number.isFinite(Date.parse(f.updated_at))||Date.parse(f.updated_at)+3660000>Date.parse(recoveryNotBefore)||!ownerComment(e,failureRecord)||!e.body.includes('ASSET_SESSION_ACK/BUCKET_INTENT/CLOSED_UPLOAD_INTENTなし')||!e.body.includes('PRODUCTION_REGISTRATION_EVIDENCE_NO_GO_REST_RATE'))fail('FAILED_RUN_PROOF');
   const f2=await get('/actions/runs/'+secondFailedRun),e2=await get('/issues/comments/'+secondFailureRecord),a2=await get('/issues/comments/'+policyApprovalRecord);
   if(f2?.id!==secondFailedRun||f2.workflow_id!==442113753||f2.run_number!==2||f2.run_attempt!==1||f2.head_sha!==secondFailedRevision||f2.head_branch!=='main'||f2.status!=='completed'||f2.conclusion!=='failure'||f2.event!=='workflow_dispatch'||f2.actor?.id!==ownerId||f2.repository?.id!==repositoryId||!Number.isFinite(Date.parse(f2.updated_at))||Date.parse(f2.updated_at)+3660000>Date.parse(recoveryNotBefore)||!ownerComment(e2,secondFailureRecord)||!e2.body.includes('ASSET_SESSION_ACK/BUCKET_INTENT/CLOSED_UPLOAD_INTENTなし')||!e2.body.includes('PRODUCTION_NORMAL_EXECUTION_NO_GO_REST_POLICY_RESERVE')||!ownerComment(a2,policyApprovalRecord)||!a2.body.includes('GEN131の個別サービスAPIの安全判定の適正化を承認します。全体API・D1・Worker無料枠の既存安全基準を維持し、非公開配備まで自律的に進めてください。')||!Number.isFinite(Date.parse(a2.created_at))||Date.parse(a2.created_at)<Date.parse(f2.updated_at)||Date.parse(c.created_at)<Date.parse(a2.created_at))fail('SECOND_FAILED_RUN_OR_APPROVAL');
   const f3=await get('/actions/runs/'+thirdFailedRun),e3=await get('/issues/comments/'+thirdFailureRecord);
   if(f3?.id!==thirdFailedRun||f3.workflow_id!==442113753||f3.run_number!==3||f3.run_attempt!==1||f3.head_sha!==thirdFailedRevision||f3.head_branch!=='main'||f3.status!=='completed'||f3.conclusion!=='failure'||f3.event!=='workflow_dispatch'||f3.actor?.id!==ownerId||f3.repository?.id!==repositoryId||!Number.isFinite(Date.parse(f3.updated_at))||Date.parse(f3.updated_at)+3660000>Date.parse(recoveryNotBefore)||!ownerComment(e3,thirdFailureRecord)||!e3.body.includes('PRODUCTION_NORMAL_DEPLOYMENT_NO_GO_ASSET_ACK')||!e3.body.includes('bucket2/3 INTENTなし、CLOSED_UPLOAD_INTENTなし')||!Number.isFinite(Date.parse(e3.created_at))||Date.parse(e3.created_at)<Date.parse(f3.updated_at)||Date.parse(c.created_at)<Date.parse(e3.created_at))fail('THIRD_FAILED_RUN_PROOF');
   failedVerified=true;
  }
  if(runNumber!==4||!pos(w?.id)||w.path!==workflow||w.state!=='active'||r?.id!==runId||r.workflow_id!==w.id||r.run_number!==runNumber||r.run_attempt!==1||r.head_sha!==rev||r.head_branch!=='main'||r.event!=='workflow_dispatch'||![workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path)||r.status!=='in_progress'||r.conclusion!==null||r.actor?.id!==ownerId||r.repository?.id!==repositoryId||r.head_repository?.id!==repositoryId)fail('RUN');
  let permit;try{permit=JSON.parse(c.body)}catch{fail('PERMIT')}
  const expected={kind:'zs-prod-normal-closed-recovery-permit-v4',approvalRecord,policyApprovalRecord,priorRun,failedRun,failureRecord,secondFailedRun,secondFailureRecord,thirdFailedRun,thirdFailureRecord,notBefore:recoveryNotBefore,revision:rev,workflowId:w.id,runNumber,targetHash,validUntil:permit?.validUntil};
  const until=Date.parse(permit?.validUntil),created=Date.parse(c.created_at),now=clock(),approved=Date.parse(a.created_at);
  if(!permit||Object.keys(permit).length!==Object.keys(expected).length||Object.keys(expected).some(k=>permit[k]!==expected[k])||!Number.isFinite(until)||new Date(until).toISOString()!==permit.validUntil||!Number.isFinite(created)||!Number.isFinite(approved)||created<Date.parse(p.updated_at)||created<Date.parse('2026-12-05T17:36:17Z')||created<approved||created>now||until<=now||until-created>86400000||original!==undefined&&original!==c.body)fail('PERMIT');
  original=c.body;if(await proveMain(rev)!==true||clock()>=until)fail('MAIN_CHANGED');
  at=clock();deadline=until;return true;
 };
 authorize.assertLocal=()=>{const n=clock();if(!Number.isFinite(at)||n<at||n-at>15000||n>=deadline)fail('LOCAL_PROOF');return true};
 return authorize;
}

// Ordinary approval is a new immutable, exact per-run record. GitHub's
// workflow run number is unique and increments for each new run; re-run
// changes attempt, not number. Do not rely on deletable historical runs.
// No owner permit is issued by this module. The candidate is not selected
// by the historical CLI until independent review and separate approval.
const ordinaryAuthorizations=new WeakMap(),ordinaryReadbackAuthorizations=new WeakMap(),publicOrdinaryAuthorizations=new WeakMap(),entryPublicAuthorizations=new WeakMap();
const ordinaryMetadataProofs=new WeakMap(),entryRecoveryAuthorizations=new WeakMap();
// Distinct candidate authority; never accepted by the historical ordinary runner.
const initialReleasePushAuthorizations=new WeakMap(),initialReleaseReadbackAuthorizations=new WeakMap(),initialFriendshipAuthorizations=new WeakMap(),initialReleaseUploadAuthorizations=new WeakMap(),initialReleaseActivationAuthorizations=new WeakMap();
const ordinaryWorkflowId=442113753;
const hex64=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const sha40=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const exactKeys=(a,b)=>a&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).length===Object.keys(b).length&&Object.entries(b).every(([k,v])=>a[k]===v);
// #731 fixed T01 deployment is separately approved, one initial native
// environment-reviewed run. New phase authority cannot enter any legacy mode.
const t01Authorizations=new WeakMap();
const t01Fixed=Object.freeze({
 applicationRevision:'c258d0b701d36864d86cac85be8466b6eaeaeea8',
 priorRevision:'8fb832ea73510d73788f62fc028f142928381cd1',
 priorVersionHash:'ec1a7ab848b7ba5355dc4af6fb9e07f863f6c1d43e84174a853ccc7fac89dc11',
 priorDeploymentHash:'0b33e52b18f38e7081bbd4e3ba1fc403c45d59926a9f8d5b7d8c7dfe6159990d',
 stageRunId:52999713861,stageJobId:164104142818,acceptanceRecord:8267700204,
 stageEvidenceRecord:8259889891,stageDeviceRecord:8260368762,
 activeNumber:32,versionCount:31,deploymentCount:30,priorTagPrefix:'zs-entry-offline-',
 activationAt:'2026-12-16T15:00:00.000Z',nrRefreshTransition:'retain',
 entryReleaseTransition:'retain',miniappLinkTransition:'retain-a48',practiceRewardsTransition:'retain',
 practiceRewardsFrom:'2026-12-27T11:00:00.000Z',operation:'register-activate-install'
});
// #92 completed exact source-specific zero-write absence proof. Only its immediate #93 successor can enter the distinct registration PUT.
const t01DirectAbsenceFixed=Object.freeze({sourceExecutionRevision:'6af9d59f613f745e6d09c7cbd5e5960b76d618de',absenceRunId:53085567476,absenceJobId:164385893646,absenceExecutionRevision:'28b3dd854b82fb31d51f14646088d34e20544d46',absenceRunNumber:92,directRunNumber:93});
function makeT01PackagePin(expectedAsset){
 if(!hex64(expectedAsset))fail('T01_PACKAGE_PIN');let digest=null;
 return Object.freeze({observe(pack){if(!pack||!hex64(pack.digest)||pack.assetDigest!==expectedAsset||digest!==null&&pack.digest!==digest)fail('T01_PACKAGE_PIN');digest=pack.digest;return true;},matches(d){return digest!==null&&digest===d;}});
}
// Only the exact failed first-registration source can produce this flat
// absence witness after TWO identical runtime reads and verified schema/ledger.
function t01RegistrationAbsenceProof(grant,w,runtime,result,next,rowsWritten){
 if(grant?.sourceRunId!==53078321422||grant.sourceJobId!==164362861286||
    !sha40(grant.sourceExecutionRevision)||w?.received!==1||w.phases?.[0]?.direct===true||!Number.isSafeInteger(w.phases?.[0]?.uploadAt)||w.phases[0].versionHash||w.phases[0].deployAt||
    runtime?.activeNumber!==32||runtime.versionHash!==grant.priorVersionHash||runtime.deploymentHash!==grant.priorDeploymentHash||runtime.namespaceHash!==null||runtime.artifacts?.length!==1||
    runtime.artifacts[0].number!==32||runtime.artifacts[0].versionHash!==grant.priorVersionHash||runtime.artifacts[0].packageDigest!==grant.priorPackageDigest||
    result?.state!=='not-installed'||result.ledgerCertified!==true||next?.nextCandidate!=='registration-result-unresolved-no-replay'||next.retryAllowed!==false||rowsWritten!==0)return null;
 return Object.freeze({sourceRunId:grant.sourceRunId,sourceJobId:grant.sourceJobId,sourceExecutionRevision:grant.sourceExecutionRevision,activeVersion:32,versionHash:runtime.versionHash,deploymentHash:runtime.deploymentHash,packageDigest:grant.priorPackageDigest,artifactCount:1,namespaceAbsent:true,schemaState:'not-installed',ledgerCertified:true,rowsWritten:0,retryAllowed:false});
}
function parseT01RecoveryLog(log,scope){return require('./production-t01-recovery.cjs').parse(log,scope);}
function t01Mode(event){
 const i=event?.inputs??{};if(!['t01_upgrade','t01_inspect','t01_retain','t01_index_install','t01_index_retain'].includes(i.v14_match_operation))return false;
 const allow=new Set(['v14_match_operation','expected_sha','permit_record']),choices=new Set(['entry_menu_recovery','entry_line_catalog']);
 const flags=new Set(['initial_release_surface','initial_release_line_cutover','initial_developer_reserve','apac_data_migration','ordinary_public_update','ordinary_closed_update','initial_release_version_upload','initial_release_existing_version_deploy','initial_release_line_menu_prepare','initial_release_line_menu_inspect','entry_public_update','entry_recovery']);
 if(Object.entries(i).some(([k,v])=>!allow.has(k)&&!(choices.has(k)&&v==='none')&&!(flags.has(k)&&v==='false')))fail('T01_MODE');
 return true;
}
async function t01Authorization({env,event,proveMain,fetcher=fetch,clock=Date.now,report=()=>{}}={}){
 if(!['t01_upgrade','t01_inspect'].includes(event?.inputs?.v14_match_operation))fail('T01_AUTH');
 const isInspect=event?.inputs?.v14_match_operation==='t01_inspect',kind=isInspect?'zs-prod-t01-inspect':'zs-prod-t01-upgrade';
 const rev=env?.GITHUB_SHA,runId=Number(env?.GITHUB_RUN_ID),runNumber=Number(env?.GITHUB_RUN_NUMBER),id=Number(event?.inputs?.permit_record);
 if(!t01Mode(event)||env?.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repositoryId)||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='deploy_closed'||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_ACTOR!==owner||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==rev||!sha40(rev)||env.ZS_APP_PROD_EXPECTED_SHA!==rev||event?.repository?.id!==repositoryId||event.sender?.id!==ownerId||event.sender.login!==owner||event.inputs.expected_sha!==rev||!['main','refs/heads/main'].includes(event.ref)||![id,runId,runNumber].every(pos)||!['ZS_APP_PROD_FREE_CONFIRMED','ZS_APP_PROD_SCOPE_CONFIRMED','ZS_APP_PROD_ZONE_SCOPE_CONFIRMED'].every(k=>env[k]==='true')||!/^\S{20,500}$/.test(env.GITHUB_TOKEN||'')||typeof proveMain!=='function')fail('T01_AUTH');
 const get=(p,stage)=>ordinaryGithubEvidenceRead({fetcher,token:env.GITHUB_TOKEN,p,stage,report,stopOnLimit:true});
 const record=(c,n,issue)=>c?.id===n&&c.issue_url==='https://api.github.com/repos/'+repo+'/issues/'+issue&&c.author_association==='OWNER'&&c.user?.id===ownerId&&c.user.login===owner&&c.user.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&typeof c.body==='string'&&c.body.length<=8192;
 let immutable,pin,deadline,at,failed=false,busy=false,claimed=false,step=0,phaseHash=null,finalPackage=null,current;
 const authorize=async()=>{
  at=null;if(failed||busy)fail('T01_AUTH_TERMINAL');busy=true;
  try{
   if(await proveMain(rev)!==true)fail('MAIN_CHANGED');
   const c=await get('/issues/comments/'+id,'T01_PERMIT');if(!record(c,id,517))fail('T01_PERMIT');
   const p=JSON.parse(c.body),scope={...t01Fixed,revision:rev,workflowId:ordinaryWorkflowId,runNumber,targetHash,
    priorPackageDigest:p.priorPackageDigest,assetDigest:p.assetDigest,previousProductionRevision:p.previousProductionRevision,...(isInspect?{operation:'readback-only',sourceRunId:p.sourceRunId,sourceJobId:p.sourceJobId,sourceExecutionRevision:p.sourceExecutionRevision}:{operation:'register-direct-activate-install',registrationDirect:true,sourceRunId:53078321422,sourceJobId:164362861286,sourceExecutionRevision:t01DirectAbsenceFixed.sourceExecutionRevision,absenceRunId:t01DirectAbsenceFixed.absenceRunId,absenceJobId:t01DirectAbsenceFixed.absenceJobId,absenceExecutionRevision:t01DirectAbsenceFixed.absenceExecutionRevision}),
    participationLockSchemaDigest:require('./app-native-production-participation-lock-schema.cjs').participationLockPlan().afterDigest,
    parkingSchemaDigest:require('./app-native-production-parking-schema.cjs').parkingSchemaPlan().afterDigest};
   if(![scope.priorPackageDigest,scope.assetDigest].every(hex64)||!sha40(scope.previousProductionRevision)||rev===scope.previousProductionRevision||p.approvalRecord===id||!pos(p.approvalRecord)||isInspect&&(!pos(p.sourceRunId)||!pos(p.sourceJobId)||p.sourceRunId===runId||!sha40(p.sourceExecutionRevision))||!isInspect&&(!sha40(scope.sourceExecutionRevision)||!sha40(scope.absenceExecutionRevision)||!pos(scope.absenceRunId)||!pos(scope.absenceJobId)||!pos(t01DirectAbsenceFixed.absenceRunNumber)||t01DirectAbsenceFixed.absenceRunNumber+1!==t01DirectAbsenceFixed.directRunNumber||runNumber!==t01DirectAbsenceFixed.directRunNumber||new Set([scope.sourceRunId,scope.absenceRunId,runId]).size!==3)||!exactKeys(p,{kind:kind+'-permit-v1',...scope,approvalRecord:p.approvalRecord,validUntil:p.validUntil}))fail('T01_PERMIT');
   const a=await get('/issues/comments/'+p.approvalRecord,'T01_APPROVAL'),r=await get('/actions/runs/'+runId,'T01_RUN'),prod=await get('/branches/production','T01_PRODUCTION_REF');
   if(!record(a,p.approvalRecord,517)||!exactKeys(JSON.parse(a.body),{kind:kind+'-approval-v1',...scope})||ordinaryRunMismatches(r,{runId,runNumber,rev}).length||prod?.commit?.sha!==scope.previousProductionRevision||prod.protected!==true)fail('T01_APPROVAL');
   const n=clock(),until=Date.parse(p.validUntil),times=[Date.parse(a.created_at),Date.parse(c.created_at),Date.parse(r.created_at),n];
   const imm=JSON.stringify([a.body,a.created_at,c.body,c.created_at]);
   if(!times.every(Number.isSafeInteger)||times.some((x,i)=>i>0&&x<times[i-1])||!Number.isFinite(until)||new Date(until).toISOString()!==p.validUntil||n>=until||until-times[1]>3600000||immutable&&immutable!==imm)fail('T01_PERMIT_WINDOW');
   if(!pin){
    await verifyV14MatchWorkflowGate(get,runId,rev);
    const diff=await get('/compare/'+scope.applicationRevision+'...'+rev,'T01_ACCEPTED_SOURCE_DIFF');
    const allowed=new Set(['scripts/app-native-production-normal-package.cjs','scripts/app-native-production-normal-deployment.cjs','scripts/app-native-production-normal-execution.cjs','scripts/q29-stage-entry-capacity.cjs','scripts/q29-production-entry-capacity.cjs','scripts/production-t01-catalog.cjs','scripts/production-t01-do-transition.cjs','scripts/production-t01-render-transfer.cjs','scripts/production-t01-install.cjs','scripts/production-t01-recovery.cjs','scripts/app-native-production-version-reset.cjs','d1-staging/app-native/production-entry-transfer-compute.mjs','.github/workflows/app-native-production-normal-offline.yml','.github/workflows/app-native-production-normal-closed.yml']);
    if(diff?.status!=='ahead'||diff.behind_by!==0||!pos(diff.ahead_by)||diff.base_commit?.sha!==scope.applicationRevision||diff.merge_base_commit?.sha!==scope.applicationRevision||!Array.isArray(diff.files)||!diff.files.length||diff.files.length>=300||new Set(diff.files.map(f=>f.filename)).size!==diff.files.length||diff.files.some(f=>f.previous_filename||!['added','modified'].includes(f.status)||!(allowed.has(f.filename)||f.filename.startsWith('docs/')||f.filename.startsWith('tests/check-production-t01-')||f.filename==='tests/check-production-entry-transfer-compute.mjs'||f.filename==='tests/check-production-v14-match-workflow.cjs'))||!diff.files.some(f=>f.filename==='d1-staging/app-native/production-entry-transfer-compute.mjs'&&f.status==='added'))fail('T01_ACCEPTED_SOURCE_DIFF');
    const s=await get('/actions/runs/'+scope.stageRunId,'T01_STAGE_RUN'),j=await get('/actions/jobs/'+scope.stageJobId,'T01_STAGE_JOB');
    if(s?.id!==scope.stageRunId||s.head_sha!==scope.applicationRevision||s.status!=='completed'||s.conclusion!=='success'||s.run_attempt!==1||s.repository?.id!==repositoryId||j?.id!==scope.stageJobId||j.run_id!==s.id||j.head_sha!==s.head_sha||j.status!=='completed'||j.conclusion!=='success'||Date.parse(s.updated_at)>times[0])fail('T01_STAGE_PROOF');
    const log=await readPublicPushStageLog({fetcher,token:env.GITHUB_TOKEN,jobId:j.id});
    if(log.requestedJobId!==j.id||!log.content.includes('WITNESS_COMPLETE'))fail('T01_STAGE_PROOF');
    // These records identify the actual accepted source; the separately
    // native-approved permit/approval authorizes this run, not old records.
    for(const n of [scope.acceptanceRecord,scope.stageEvidenceRecord,scope.stageDeviceRecord]){
     const e=await get('/issues/comments/'+n,'T01_ACCEPTED_STAGE_RECORD');
     if(e?.id!==n||e.issue_url!=='https://api.github.com/repos/'+repo+'/issues/731'||typeof e.body!=='string'||!e.body.length||Date.parse(e.created_at)>times[0])fail('T01_STAGE_RECORD');
    }
    let witness=null;
    if(isInspect){
     const sr=await get('/actions/runs/'+p.sourceRunId,'T01_READBACK_SOURCE'),sj=await get('/actions/jobs/'+p.sourceJobId,'T01_READBACK_JOB');
     if(sr?.id!==p.sourceRunId||sr.workflow_id!==ordinaryWorkflowId||sr.run_attempt!==1||sr.run_number>=runNumber||sr.head_sha!==p.sourceExecutionRevision||sr.head_branch!=='main'||sr.event!=='workflow_dispatch'||sr.status!=='completed'||sr.conclusion!=='failure'||sr.actor?.id!==ownerId||sr.repository?.id!==repositoryId||sj?.id!==p.sourceJobId||sj.run_id!==sr.id||sj.head_sha!==sr.head_sha||sj.name!=='deploy_closed'||sj.status!=='completed'||sj.conclusion!=='failure'||Date.parse(sr.updated_at)>times[0])fail('T01_READBACK_SOURCE');
     const l=await readPublicPushStageLog({fetcher,token:env.GITHUB_TOKEN,jobId:sj.id});if(l.requestedJobId!==sj.id)fail('T01_READBACK_SOURCE');
     witness=parseT01RecoveryLog(l.content,scope);
    }else{
     // A consumed legacy registration attempt never becomes retry authority.
     // Require the exact failed source job plus a later successful read-only
     // job proving absence, and a fresh owner permit for the DIFFERENT PUT.
     const sr=await get('/actions/runs/'+scope.sourceRunId,'T01_DIRECT_FAILED_SOURCE'),sj=await get('/actions/jobs/'+scope.sourceJobId,'T01_DIRECT_FAILED_JOB');
     const ar=await get('/actions/runs/'+scope.absenceRunId,'T01_DIRECT_ABSENCE_SOURCE'),aj=await get('/actions/jobs/'+scope.absenceJobId,'T01_DIRECT_ABSENCE_JOB');
     const checked=(r,j,id,jid,sha,conclusion)=>r?.id===id&&r.workflow_id===ordinaryWorkflowId&&r.run_attempt===1&&r.head_sha===sha&&r.head_branch==='main'&&r.event==='workflow_dispatch'&&r.status==='completed'&&r.conclusion===conclusion&&r.actor?.id===ownerId&&r.repository?.id===repositoryId&&j?.id===jid&&j.run_id===id&&j.head_sha===sha&&j.name==='deploy_closed'&&j.status==='completed'&&j.conclusion===conclusion&&Number.isFinite(Date.parse(r.updated_at))&&Date.parse(r.updated_at)<=times[0];
     if(!checked(sr,sj,scope.sourceRunId,scope.sourceJobId,scope.sourceExecutionRevision,'failure')||!checked(ar,aj,scope.absenceRunId,scope.absenceJobId,scope.absenceExecutionRevision,'success')||!pos(sr.run_number)||!pos(ar.run_number)||sr.run_number>=ar.run_number||ar.run_number!==t01DirectAbsenceFixed.absenceRunNumber||ar.run_number+1!==runNumber||!Number.isFinite(Date.parse(ar.created_at))||Date.parse(sr.updated_at)>Date.parse(ar.created_at)||Date.parse(ar.created_at)>Date.parse(ar.updated_at)||scope.sourceJobId===scope.absenceJobId)fail('T01_DIRECT_ABSENCE_SOURCE');
     const l=await readPublicPushStageLog({fetcher,token:env.GITHUB_TOKEN,jobId:aj.id});if(l.requestedJobId!==aj.id)fail('T01_DIRECT_ABSENCE_SOURCE');
     require('./production-t01-recovery.cjs').parseAbsenceProof(l.content,scope);
    }
    pin=Object.freeze({...scope,approvalScope:scope,runId,permitId:id,approvalId:p.approvalRecord,...(isInspect?{witness}:{} )});finalPackage=makeT01PackagePin(scope.assetDigest);
   }
   if(await proveMain(rev)!==true||clock()>=until)fail('MAIN_CHANGED');
   immutable=imm;deadline=until;at=clock();return true;
  }catch(e){failed=true;throw e;}finally{busy=false;}
 };
 authorize.assertLocal=()=>{const n=clock();if(failed||busy||!Number.isFinite(at)||n<at||n-at>15000||n>=deadline)fail('LOCAL_PROOF');return true;};
 const phases=['register:UPLOAD','register:DEPLOY','activate:UPLOAD','activate:DEPLOY'];
 const scopeFor=mode=>{
  authorize.assertLocal();
  if(isInspect){if(mode!=='inspect'||claimed||!pin?.witness)fail('T01_CLAIM');claimed=true;current=pin;return current;}
  if(mode==='register'){if(claimed||step!==0)fail('T01_CLAIM');claimed=true;current=pin;return current;}
  if(mode!=='activate'||step!==2||!current?.t01Namespace)fail('T01_CLAIM');
  return current;
 };
 const mutation=async(phase,w)=>{
  const mode=step<2?'register':'activate',p=current;
  const direct=mode==='register'&&p?.registrationDirect===true;
  if(isInspect||!claimed||(direct?step!==0||phase!=='REGISTER_DIRECT':phases[step]!==mode+':'+phase)||!p||w?.t01Mode!==mode||w.revision!==t01Fixed.applicationRevision||w.sourceRevision!==p.priorRevision||w.sourceVersionHash!==p.priorVersionHash||w.sourceDeploymentHash!==p.priorDeploymentHash||w.assetDigest!==pin.assetDigest||w.activationAt!==pin.activationAt||!hex64(w.packageDigest)||mode==='activate'&&!finalPackage.matches(w.packageDigest)||phase==='DEPLOY'&&w.packageDigest!==phaseHash||await authorize()!==true)fail('T01_MUTATION_AUTH');
  if(mode==='activate'&&w.t01NamespaceHash!==require('node:crypto').createHash('sha256').update(p.t01Namespace).digest('hex'))fail('T01_MUTATION_NAMESPACE');
  phaseHash=w.packageDigest;step+=direct?2:1;return true;
 };
 const pinPackage=pack=>{authorize.assertLocal();if(!pin||!finalPackage)fail('T01_PACKAGE_PIN');return finalPackage.observe(pack);};
 const registered=r=>{
  authorize.assertLocal();
  if(step!==2||r?.activeVersion!==33||r?.healthVerified!==true||!hex64(r?.versionHash)||!hex64(r?.deploymentHash)||r.packageDigest!==phaseHash||!/^[a-f0-9]{32}$/.test(r.namespace||''))fail('T01_REGISTRATION_RESULT');
  current=Object.freeze({...pin,priorPackageDigest:r.packageDigest,priorVersionHash:r.versionHash,priorDeploymentHash:r.deploymentHash,activeNumber:33,versionCount:32,deploymentCount:31,t01Namespace:r.namespace});
 };
 const mayInstall=()=>{authorize.assertLocal();if(isInspect||step!==4)fail('T01_INSTALL_AUTH');return true;};
 const mayInspect=()=>{authorize.assertLocal();if(!isInspect||!claimed||!pin?.witness)fail('T01_READBACK_AUTH');return true;};
 t01Authorizations.set(authorize,{scopeFor,mutation,registered,mayInstall,mayInspect,pinPackage});return authorize;
}
// Q29 A03: a distinct forward code-only retain of the already active
// T01/DO configuration. Never re-enter registration or archive installation.
const t01RetainFixed=Object.freeze({
 applicationRevision:'4e60aa5a9a1723c52d24ae22e2d9e93c85771fb2',
 priorRevision:'c258d0b701d36864d86cac85be8466b6eaeaeea8',
 priorVersionHash:'a3c33fc595bbb83c5e73fa8e0850b9eb6e02dee61531ae04507b2202622df2c4',
 priorDeploymentHash:'c1f3df8d5d5aadd908ea93525a3f85d880734f422743e4f676c81bd8fdede60b',
 priorPackageDigest:'4792a688962eb4842dd2a13fb05d9e1c6bab1629c09414a26c6f34b0c80c6beb',
 assetDigest:'4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99',
 t01NamespaceHash:'4ae326bfe0e8146b2535cb70dc3832515bef3d21b4a4f20b36dcaee40305c8b3',
 previousProductionRevision:'ff560791bba6e1bfb81ba0072b078c9dd2845b39',
 priorExecutionRevision:'f1c8c33411255f0a0c03048c84b38bdec1acd367',priorRunId:53087456091,priorJobId:164392078391,
 stageRunId:53114806459,stageJobId:164477341904,stageEvidenceRecord:8277406314,
 activeNumber:34,versionCount:33,deploymentCount:32,priorTagPrefix:'zs-entry-offline-',
 activationAt:'2026-12-16T15:00:00.000Z',nrRefreshTransition:'retain',entryReleaseTransition:'retain',miniappLinkTransition:'retain-a48',practiceRewardsTransition:'retain',
 practiceRewardsFrom:'2026-12-27T11:00:00.000Z',operation:'retain-code-only',approvalChannel:'Dot'
});
const dotMessageId=x=>typeof x==='string'&&/^Sentinel_[a-f0-9]{24,80}$/.test(x);
function retainApprovalScope(revision,runNumber,stageDeviceRecord,dotApprovalMessageId){
 if(!sha40(revision)||revision===t01RetainFixed.priorRevision||!pos(runNumber)||runNumber<=93||!pos(stageDeviceRecord)||!dotMessageId(dotApprovalMessageId))fail('T01_RETAIN_SCOPE');
 return Object.freeze({...t01RetainFixed,revision,workflowId:ordinaryWorkflowId,runNumber,targetHash,stageDeviceRecord,dotApprovalMessageId,
  participationLockSchemaDigest:require('./app-native-production-participation-lock-schema.cjs').participationLockPlan().afterDigest,
  parkingSchemaDigest:require('./app-native-production-parking-schema.cjs').parkingSchemaPlan().afterDigest});
}
// The historical runner's JSON log may redact braces as ***. Only the
// canonical scalar top-level header is evidence; migrated/registration
// subobjects may repeat hashes and never supply any required header value.
function verifyT01RetainPriorLog(log,scope){
 const marker='PRODUCTION_T01_RESULT ';
 const lines=typeof log==='string'?log.split(/\r?\n/).map(l=>l.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,'')).filter(l=>l.startsWith(marker)):[];
 if(lines.length!==1)return false;
 const raw=lines[0].slice(marker.length),cut=raw.indexOf(',"migrated":');
 if(cut<0)return false;
 const masked=raw.startsWith('***');
 if(!masked&&!raw.startsWith('{'))return false;
 const header=(masked?'{'+raw.slice(3,cut):raw.slice(0,cut))+'}';
 let parsed;try{parsed=JSON.parse(header)}catch{return false;}
 if(JSON.stringify(parsed)!==header||Object.values(parsed).some(x=>x!==null&&typeof x==='object'))return false;
 const expected={state:'t01-production-installed-verified',activeVersion:scope.activeNumber,versionHash:scope.priorVersionHash,deploymentHash:scope.priorDeploymentHash,versionCount:scope.versionCount,deploymentCount:scope.deploymentCount,namespaceHash:scope.t01NamespaceHash,revision:scope.priorRevision,executionRevision:scope.priorExecutionRevision,packageDigest:scope.priorPackageDigest,assetDigest:scope.assetDigest,t01Mode:'activate',schemaPreserved:true,healthVerified:true,configurationWrites:0,rowsWritten:75,retryAllowed:false};
 return Object.entries(expected).every(([k,v])=>Object.hasOwn(parsed,k)&&parsed[k]===v);
}
const finiteEvidenceTime=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(x)&&Number.isSafeInteger(Date.parse(x))&&new Date(Date.parse(x)).toISOString()===x.replace(/Z$/,(x.includes('.')?'Z':'.000Z'));
async function t01RetainAuthorization({env,event,proveMain,fetcher=fetch,clock=Date.now,report=()=>{}}={}){
 const rev=env?.GITHUB_SHA,runId=Number(env?.GITHUB_RUN_ID),runNumber=Number(env?.GITHUB_RUN_NUMBER),id=Number(event?.inputs?.permit_record);
 if(event?.inputs?.v14_match_operation!=='t01_retain'||!t01Mode(event)||env?.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repositoryId)||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='deploy_closed'||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_ACTOR!==owner||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==rev||!sha40(rev)||env.ZS_APP_PROD_EXPECTED_SHA!==rev||event?.repository?.id!==repositoryId||event.sender?.id!==ownerId||event.sender.login!==owner||event.inputs.expected_sha!==rev||!['main','refs/heads/main'].includes(event.ref)||![id,runId,runNumber].every(pos)||!['ZS_APP_PROD_FREE_CONFIRMED','ZS_APP_PROD_SCOPE_CONFIRMED','ZS_APP_PROD_ZONE_SCOPE_CONFIRMED'].every(k=>env[k]==='true')||!/^\S{20,500}$/.test(env.GITHUB_TOKEN||'')||typeof proveMain!=='function')fail('T01_RETAIN_AUTH');
 const get=(p,stage)=>ordinaryGithubEvidenceRead({fetcher,token:env.GITHUB_TOKEN,p,stage,report,stopOnLimit:true});
 const ownerRecord=(c,n)=>c?.id===n&&c.issue_url==='https://api.github.com/repos/'+repo+'/issues/745'&&c.author_association==='OWNER'&&c.user?.id===ownerId&&c.user.login===owner&&c.user.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&typeof c.body==='string'&&c.body.length<=8192;
 let pin,immutable,deadline,at,failed=false,busy=false,claimed=false,step=0,phaseHash=null,packagePin=null;
 const authorize=async()=>{
  at=null;if(failed||busy)fail('T01_RETAIN_TERMINAL');busy=true;
  try{
   if(await proveMain(rev)!==true)fail('MAIN_CHANGED');
   const c=await get('/issues/comments/'+id,'T01_RETAIN_PERMIT');if(!ownerRecord(c,id))fail('T01_RETAIN_PERMIT');
   const p=JSON.parse(c.body),scope=retainApprovalScope(rev,runNumber,p.stageDeviceRecord,p.dotApprovalMessageId);
   if(!pos(p.approvalRecord)||new Set([id,p.approvalRecord,p.stageDeviceRecord,scope.stageEvidenceRecord]).size!==4||!exactKeys(p,{kind:'zs-prod-t01-retain-permit-v1',...scope,approvalRecord:p.approvalRecord,validUntil:p.validUntil}))fail('T01_RETAIN_PERMIT');
   const a=await get('/issues/comments/'+p.approvalRecord,'T01_RETAIN_APPROVAL'),r=await get('/actions/runs/'+runId,'T01_RETAIN_RUN'),prod=await get('/branches/production','T01_RETAIN_PRODUCTION_REF');
   if(!ownerRecord(a,p.approvalRecord)||!exactKeys(JSON.parse(a.body),{kind:'zs-prod-t01-retain-approval-v1',...scope})||ordinaryRunMismatches(r,{runId,runNumber,rev}).length||prod?.commit?.sha!==scope.previousProductionRevision||prod.protected!==true)fail('T01_RETAIN_APPROVAL');
   const now=clock(),until=Date.parse(p.validUntil),times=[Date.parse(a.created_at),Date.parse(c.created_at),Date.parse(r.created_at),now],imm=JSON.stringify([a.body,a.created_at,c.body,c.created_at]);
   if(!times.every(Number.isSafeInteger)||times.some((x,i)=>i>0&&x<times[i-1])||!Number.isFinite(until)||new Date(until).toISOString()!==p.validUntil||now>=until||until-times[1]>3600000||immutable&&immutable!==imm)fail('T01_RETAIN_WINDOW');
   if(!pin){
    await verifyV14MatchWorkflowGate(get,runId,rev);
    const diff=await get('/compare/'+scope.applicationRevision+'...'+rev,'T01_RETAIN_ACCEPTED_SOURCE_DIFF');
    // No application or asset changes since the exact stage-accepted revision.
    const allowed=new Set(['scripts/app-native-production-normal-deployment.cjs','scripts/app-native-production-normal-execution.cjs','scripts/production-t01-catalog.cjs','.github/workflows/app-native-production-normal-offline.yml','.github/workflows/app-native-production-normal-closed.yml']);
    if(diff?.status!=='ahead'||diff.behind_by!==0||!pos(diff.ahead_by)||diff.base_commit?.sha!==scope.applicationRevision||diff.merge_base_commit?.sha!==scope.applicationRevision||!Array.isArray(diff.files)||!diff.files.length||diff.files.length>=300||new Set(diff.files.map(f=>f.filename)).size!==diff.files.length||diff.files.some(f=>f.previous_filename||!['added','modified'].includes(f.status)||!(allowed.has(f.filename)||f.filename.startsWith('docs/')||f.filename.startsWith('tests/check-production-t01-')||f.filename==='tests/check-production-v14-match-workflow.cjs')))fail('T01_RETAIN_SOURCE_DIFF');
    const sr=await get('/actions/runs/'+scope.stageRunId,'T01_RETAIN_STAGE_RUN'),sj=await get('/actions/jobs/'+scope.stageJobId,'T01_RETAIN_STAGE_JOB');
    if(sr?.id!==scope.stageRunId||sr.head_sha!==scope.applicationRevision||sr.head_branch!=='main'||sr.event!=='push'||sr.status!=='completed'||sr.conclusion!=='success'||sr.run_attempt!==1||sr.repository?.id!==repositoryId||sj?.id!==scope.stageJobId||sj.run_id!==sr.id||sj.head_sha!==sr.head_sha||sj.name!=='manual-new-business-stage-only'||sj.status!=='completed'||sj.conclusion!=='success'||!finiteEvidenceTime(sr.updated_at)||Date.parse(sr.updated_at)>times[0])fail('T01_RETAIN_STAGE_PROOF');
    const sl=await readPublicPushStageLog({fetcher,token:env.GITHUB_TOKEN,jobId:sj.id});
    if(sl.requestedJobId!==sj.id||!sl.content.includes('WITNESS_COMPLETE'))fail('T01_RETAIN_STAGE_PROOF');
    const ev=await get('/issues/comments/'+scope.stageEvidenceRecord,'T01_RETAIN_STAGE_EVIDENCE'),device=await get('/issues/comments/'+scope.stageDeviceRecord,'T01_RETAIN_STAGE_DEVICE');
    if(!ownerRecord(ev,scope.stageEvidenceRecord)||!ev.body.includes('53114806459')||!ev.body.includes('WITNESS_COMPLETE')||!ownerRecord(device,scope.stageDeviceRecord)||![ev.created_at,device.created_at].every(finiteEvidenceTime)||Date.parse(sr.updated_at)>Date.parse(ev.created_at)||Date.parse(ev.created_at)>Date.parse(device.created_at)||Date.parse(device.created_at)>times[0])fail('T01_RETAIN_STAGE_RECORD');
    const accepted=JSON.parse(device.body);if(!dotMessageId(accepted.dotMessageId)||!exactKeys(accepted,{kind:'zs-q29-a03-stage-device-v1',applicationRevision:scope.applicationRevision,result:'accepted',dotMessageId:accepted.dotMessageId,recordedBy:'Dot'}))fail('T01_RETAIN_DEVICE');
    const prior=await get('/actions/runs/'+scope.priorRunId,'T01_RETAIN_PRIOR_RUN'),job=await get('/actions/jobs/'+scope.priorJobId,'T01_RETAIN_PRIOR_JOB');
    if(prior?.id!==scope.priorRunId||prior.workflow_id!==ordinaryWorkflowId||prior.run_number!==93||prior.run_attempt!==1||prior.head_sha!==scope.priorExecutionRevision||prior.head_branch!=='main'||prior.event!=='workflow_dispatch'||prior.status!=='completed'||prior.conclusion!=='success'||prior.actor?.id!==ownerId||prior.repository?.id!==repositoryId||job?.id!==scope.priorJobId||job.run_id!==prior.id||job.head_sha!==prior.head_sha||job.name!=='deploy_closed'||job.status!=='completed'||job.conclusion!=='success'||!finiteEvidenceTime(prior.updated_at)||Date.parse(prior.updated_at)>times[0])fail('T01_RETAIN_PRIOR');
    const priorLog=await readPublicPushStageLog({fetcher,token:env.GITHUB_TOKEN,jobId:job.id});
    if(priorLog.requestedJobId!==job.id||!verifyT01RetainPriorLog(priorLog.content,scope))fail('T01_RETAIN_PRIOR_PROOF');
    pin=Object.freeze({...scope,approvalScope:scope,runId,permitId:id,approvalId:p.approvalRecord});packagePin=makeT01PackagePin(scope.assetDigest);
   }
   if(await proveMain(rev)!==true||clock()>=until)fail('MAIN_CHANGED');immutable=imm;deadline=until;at=clock();return true;
  }catch(e){failed=true;throw e;}finally{busy=false;}
 };
 authorize.assertLocal=()=>{const n=clock();if(failed||busy||!Number.isFinite(at)||n<at||n-at>15000||n>=deadline)fail('LOCAL_PROOF');return true;};
 const scopeFor=mode=>{authorize.assertLocal();if(mode!=='retain'||claimed||!pin||step!==0)fail('T01_RETAIN_CLAIM');claimed=true;return pin;};
 const pinPackage=pack=>{authorize.assertLocal();if(!packagePin)fail('T01_PACKAGE_PIN');return packagePin.observe(pack);};
 const mutation=async(phase,w)=>{
  if(!claimed||!pin||step>1||phase!==['UPLOAD','DEPLOY'][step]||w?.t01Mode!=='retain'||w.revision!==pin.applicationRevision||w.sourceRevision!==pin.priorRevision||w.sourceVersionHash!==pin.priorVersionHash||w.sourceDeploymentHash!==pin.priorDeploymentHash||w.assetDigest!==pin.assetDigest||w.t01NamespaceHash!==pin.t01NamespaceHash||w.activationAt!==pin.activationAt||!packagePin?.matches(w.packageDigest)||phase==='DEPLOY'&&w.packageDigest!==phaseHash||await authorize()!==true)fail('T01_RETAIN_MUTATION_AUTH');
  phaseHash=w.packageDigest;step++;return true;
 };
 const complete=()=>{authorize.assertLocal();if(!claimed||step!==2)fail('T01_RETAIN_COMPLETE');return true;};
 t01Authorizations.set(authorize,{retainOnly:true,scopeFor,mutation,pinPackage,complete,mayInstall:()=>fail('T01_RETAIN_NO_DDL')});return authorize;
}


async function t01IndexedAuthorization({env,event,proveMain,fetcher=fetch,clock=Date.now,report=()=>{}}={}){
 const proof=require('./q29-production-read-index-proof.cjs'),mode=event?.inputs?.v14_match_operation,retained=mode==='t01_index_retain';
 const rev=env?.GITHUB_SHA,runId=Number(env?.GITHUB_RUN_ID),runNumber=Number(env?.GITHUB_RUN_NUMBER),id=Number(event?.inputs?.permit_record);
 if(!['t01_index_install','t01_index_retain'].includes(mode)||!t01Mode(event)||env?.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repositoryId)||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='deploy_closed'||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_ACTOR!==owner||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==rev||!sha40(rev)||env.ZS_APP_PROD_EXPECTED_SHA!==rev||event?.repository?.id!==repositoryId||event.sender?.id!==ownerId||event.sender.login!==owner||event.inputs.expected_sha!==rev||!['main','refs/heads/main'].includes(event.ref)||![id,runId,runNumber].every(pos)||!['ZS_APP_PROD_FREE_CONFIRMED','ZS_APP_PROD_SCOPE_CONFIRMED','ZS_APP_PROD_ZONE_SCOPE_CONFIRMED'].every(k=>env[k]==='true')||!/^\S{20,500}$/.test(env.GITHUB_TOKEN||'')||typeof proveMain!=='function')fail('T01_INDEX_AUTH');
 const get=(p,stage)=>ordinaryGithubEvidenceRead({fetcher,token:env.GITHUB_TOKEN,p,stage,report,stopOnLimit:true});
 const ownerRecord=(c,n)=>c?.id===n&&c.issue_url==='https://api.github.com/repos/'+repo+'/issues/745'&&c.author_association==='OWNER'&&c.user?.id===ownerId&&c.user.login===owner&&c.user.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&typeof c.body==='string'&&c.body.length<=8192;
 const completed=async(run,job,{revision,event,name,number,workflowId,actor,latest}={})=>{
  const r=await get('/actions/runs/'+run,'T01_INDEX_SOURCE_RUN'),j=await get('/actions/jobs/'+job,'T01_INDEX_SOURCE_JOB');
  if(r?.id!==run||r.head_sha!==revision||r.head_branch!=='main'||r.event!==event||r.status!=='completed'||r.conclusion!=='success'||r.run_attempt!==1||r.repository?.id!==repositoryId||r.head_repository?.id!==repositoryId||number!==undefined&&r.run_number!==number||workflowId!==undefined&&r.workflow_id!==workflowId||actor===true&&r.actor?.id!==ownerId||!finiteEvidenceTime(r.updated_at)||Date.parse(r.updated_at)>latest||j?.id!==job||j.run_id!==run||j.head_sha!==revision||j.name!==name||j.status!=='completed'||j.conclusion!=='success')fail('T01_INDEX_EVIDENCE');
  const l=await readPublicPushStageLog({fetcher,token:env.GITHUB_TOKEN,jobId:job});
  if(l.requestedJobId!==job)fail('T01_INDEX_LOG');return {r,log:l.content};
 };
 const prefix=retained?'zs-prod-t01-index-retain':'zs-prod-t01-index-install';
 let pin,immutable,deadline,at,failed=false,busy=false,claimed=false,step=0,phaseHash=null,packagePin=null,indexIntent=null,indexSent=false;
 const authorize=async()=>{
  at=null;if(failed||busy)fail('T01_INDEX_TERMINAL');busy=true;
  try{
   if(await proveMain(rev)!==true)fail('MAIN_CHANGED');
   const c=await get('/issues/comments/'+id,'T01_INDEX_PERMIT');if(!ownerRecord(c,id))fail('T01_INDEX_PERMIT');
   const p=JSON.parse(c.body),scope=proof.indexScope({mode,revision:rev,applicationRevision:p.applicationRevision,runNumber,stageDeviceRecord:p.stageDeviceRecord,stageEvidenceRecord:p.stageEvidenceRecord,dotApprovalMessageId:p.dotApprovalMessageId,indexInstallRunId:p.indexInstallRunId,indexInstallJobId:p.indexInstallJobId,indexInstallRevision:p.indexInstallRevision,indexInstallNumber:p.indexInstallNumber});
   if(!pos(p.approvalRecord)||new Set([id,p.approvalRecord,p.stageDeviceRecord,p.stageEvidenceRecord]).size!==4||!exactKeys(p,{kind:prefix+'-permit-v1',...scope,approvalRecord:p.approvalRecord,validUntil:p.validUntil}))fail('T01_INDEX_PERMIT');
   const a=await get('/issues/comments/'+p.approvalRecord,'T01_INDEX_APPROVAL'),r=await get('/actions/runs/'+runId,'T01_INDEX_RUN'),prod=await get('/branches/production','T01_INDEX_PRODUCTION_REF');
   if(!ownerRecord(a,p.approvalRecord)||!exactKeys(JSON.parse(a.body),{kind:prefix+'-approval-v1',...scope})||ordinaryRunMismatches(r,{runId,runNumber,rev}).length||prod?.commit?.sha!==scope.previousProductionRevision||prod.protected!==true)fail('T01_INDEX_APPROVAL');
   const now=clock(),until=Date.parse(p.validUntil),times=[Date.parse(a.created_at),Date.parse(c.created_at),Date.parse(r.created_at),now],imm=JSON.stringify([a.body,a.created_at,c.body,c.created_at]);
   if(!times.every(Number.isSafeInteger)||times.some((x,i)=>i>0&&x<times[i-1])||!Number.isFinite(until)||new Date(until).toISOString()!==p.validUntil||now>=until||until-times[0]>3600000||until-times[1]>3600000||immutable&&immutable!==imm)fail('T01_INDEX_WINDOW');
   if(!pin){
    await verifyV14MatchWorkflowGate(get,runId,rev);
    const diff=await get('/compare/'+scope.applicationRevision+'...'+rev,'T01_INDEX_SOURCE_DIFF');
    const allowed=new Set(['scripts/app-native-production-normal-deployment.cjs','scripts/app-native-production-normal-execution.cjs','scripts/production-t01-catalog.cjs','scripts/production-t01-install.cjs','scripts/q29-production-read-index-proof.cjs','.github/workflows/app-native-production-normal-offline.yml','.github/workflows/app-native-production-normal-closed.yml']);
    if(diff?.status!=='ahead'||diff.behind_by!==0||!pos(diff.ahead_by)||diff.base_commit?.sha!==scope.applicationRevision||diff.merge_base_commit?.sha!==scope.applicationRevision||!Array.isArray(diff.files)||!diff.files.length||diff.files.length>=300||new Set(diff.files.map(f=>f.filename)).size!==diff.files.length||diff.files.some(f=>f.previous_filename||!['added','modified'].includes(f.status)||!(allowed.has(f.filename)||f.filename.startsWith('docs/')||f.filename.startsWith('tests/check-production-t01-')||f.filename.startsWith('tests/check-q29-production-read-index')||f.filename==='tests/check-production-v14-match-workflow.cjs')))fail('T01_INDEX_SOURCE_DIFF');
    const stage=await completed(scope.stageRunId,scope.stageJobId,{revision:scope.applicationRevision,event:'push',name:'manual-new-business-stage-only',latest:times[0]});
    if(!proof.verifyNextStageLog(stage.log,scope.applicationRevision))fail('T01_INDEX_STAGE_PROOF');
    const ev=await get('/issues/comments/'+scope.stageEvidenceRecord,'T01_INDEX_STAGE_EVIDENCE'),dev=await get('/issues/comments/'+scope.stageDeviceRecord,'T01_INDEX_STAGE_DEVICE');
    if(!ownerRecord(ev,scope.stageEvidenceRecord)||!ownerRecord(dev,scope.stageDeviceRecord)||![ev.created_at,dev.created_at].every(finiteEvidenceTime)||Date.parse(stage.r.updated_at)>Date.parse(ev.created_at)||Date.parse(ev.created_at)>Date.parse(dev.created_at)||Date.parse(dev.created_at)>times[0])fail('T01_INDEX_STAGE_RECORD');
    const e=JSON.parse(ev.body),d=JSON.parse(dev.body);
    if(!exactKeys(e,{kind:'zs-q29-a03-index-stage-evidence-v1',applicationRevision:scope.applicationRevision,stageRunId:scope.stageRunId,stageJobId:scope.stageJobId,result:'WITNESS_COMPLETE',recordedBy:'Dot'})||!proof.isDot(d.dotMessageId)||!exactKeys(d,{kind:'zs-q29-a03-index-stage-device-v1',applicationRevision:scope.applicationRevision,result:'accepted',dotMessageId:d.dotMessageId,recordedBy:'Dot'}))fail('T01_INDEX_STAGE_RECORD');
    const predecessor=proof.releaseFor(scope.applicationRevision)?.prior;if(!predecessor)fail('T01_INDEX_PREDECESSOR');
    const prior=await completed(scope.priorRunId,scope.priorJobId,{revision:scope.priorExecutionRevision,event:'workflow_dispatch',name:'deploy_closed',number:predecessor.runNumber,workflowId:ordinaryWorkflowId,actor:true,latest:times[0]});
    if(!proof.verifyPriorLog(prior.log,predecessor))fail('T01_INDEX_PRIOR_PROOF');
    const si=await completed(scope.stageIndexRunId,scope.stageIndexJobId,{revision:scope.stageIndexRevision,event:'issue_comment',name:'apply',actor:true,latest:times[0]});
    if(!proof.verifyStageIndexLog(si.log))fail('T01_INDEX_STAGE_INSTALL_PROOF');
    if(retained){
     const install=await completed(scope.indexInstallRunId,scope.indexInstallJobId,{revision:scope.indexInstallRevision,event:'workflow_dispatch',name:'deploy_closed',number:scope.indexInstallNumber,workflowId:ordinaryWorkflowId,actor:true,latest:times[0]});
     if(!proof.verifyProductionIndexInstallLog(install.log,scope))fail('T01_INDEX_PRODUCTION_INSTALL_PROOF');
    }
    pin=Object.freeze({...scope,approvalScope:scope,runId,permitId:id,approvalId:p.approvalRecord,indexInstallOnly:!retained});
    packagePin=makeT01PackagePin(scope.assetDigest);
   }
   if(await proveMain(rev)!==true||clock()>=until)fail('MAIN_CHANGED');immutable=imm;deadline=until;at=clock();return true;
  }catch(e){failed=true;throw e;}finally{busy=false;}
 };
 authorize.assertLocal=()=>{const n=clock();if(failed||busy||!Number.isFinite(at)||n<at||n-at>15000||n>=deadline)fail('LOCAL_PROOF');return true;};
 const scopeFor=mode=>{authorize.assertLocal();if(mode!=='retain'||claimed||!pin||step!==0)fail('T01_INDEX_CLAIM');claimed=true;return pin;};
 const pinPackage=pack=>{authorize.assertLocal();if(!packagePin)fail('T01_INDEX_PACKAGE_PIN');return packagePin.observe(pack);};
 const mutation=async(phase,w)=>{
  if(!retained||!claimed||!pin||step>1||phase!==['UPLOAD','DEPLOY'][step]||w?.t01Mode!=='retain'||w.revision!==pin.applicationRevision||w.sourceRevision!==pin.priorRevision||w.sourceVersionHash!==pin.priorVersionHash||w.sourceDeploymentHash!==pin.priorDeploymentHash||w.assetDigest!==pin.assetDigest||w.t01NamespaceHash!==pin.t01NamespaceHash||w.activationAt!==pin.activationAt||!packagePin?.matches(w.packageDigest)||phase==='DEPLOY'&&w.packageDigest!==phaseHash||await authorize()!==true)fail('T01_INDEX_MUTATION_AUTH');
  phaseHash=w.packageDigest;step++;return true;
 };
 const claimWrite=async intent=>{
  if(retained||!claimed||!pin||indexIntent||indexSent||!exactKeys(intent,{mode:'q29-a03-read-index-v1',purpose:'install-two-fixed-indexes',applicationRevision:pin.priorRevision,sourceVersionHash:pin.priorVersionHash,sourceDeploymentHash:pin.priorDeploymentHash,runtimeTargetHash:intent.runtimeTargetHash,beforeDigest:pin.beforeDigest,afterDigest:pin.afterDigest,planDigest:intent.planDigest})||!hex64(intent.runtimeTargetHash)||!hex64(intent.planDigest)||await authorize()!==true)fail('T01_INDEX_WRITE_AUTH');
  indexIntent=Object.freeze({...intent});return true;
 };
 const consumeWrite=(plan,runtimeTargetHash)=>{
  authorize.assertLocal();if(retained||!claimed||!indexIntent||indexSent||indexIntent.runtimeTargetHash!==runtimeTargetHash||require('node:crypto').createHash('sha256').update(JSON.stringify(plan)).digest('hex')!==indexIntent.planDigest)fail('T01_INDEX_WRITE_AUTH');
  indexSent=true;return true;
 };
 const complete=()=>{authorize.assertLocal();if(!claimed||retained&&step!==2||!retained&&!indexSent)fail('T01_INDEX_COMPLETE');return true;};
 t01Authorizations.set(authorize,{retainOnly:true,scopeFor,mutation,pinPackage,complete,claimWrite,consumeWrite,mayInstall:()=>fail('T01_INDEX_NO_ARCHIVE_DDL')});return authorize;
}

// GEN33: separately acknowledged, single-run exception. Unknown is never
// zero or a proved 70% bound. No existing measured-gate permit accepts it.
const unknownQuotaPolicy=Object.freeze({riskRecord:7470234276,evidenceRecord:7470076631,diagnosticRun:47736571341,risk:'ACCOUNT_DAILY_BOUND_UNPROVEN',maxSqlCalls:3,maxReportedRowsReadPerCall:2048,maxWorkerPuts:1,maxAssetBuckets:6});
const ordinaryPermitKind='zs-prod-ordinary-closed-permit-v1',unknownPermitKind='zs-prod-ordinary-closed-unknown-quota-permit-v1';
const ordinaryApprovalKind='zs-prod-ordinary-closed-approval-v1',unknownApprovalKind='zs-prod-ordinary-closed-unknown-quota-approval-v1';
const isUnknownPermit=p=>p?.kind===unknownPermitKind;
// GEN38: independent readback exception scoped to consumed #8, never a PUT.
const readbackUnknownKind='zs-prod-ordinary-readback-unknown-quota-permit-v1';
const readbackUnknownPolicy=Object.freeze({riskRecord:7472270251,evidenceRecord:7472167837,risk:'ACCOUNT_DAILY_BOUND_UNPROVEN',maxSqlCalls:1,maxReportedRowsReadPerCall:2048,maxWorkerPuts:0,maxAssetBuckets:0});
const reusableReadbackKind='zs-prod-ordinary-readback-unknown-quota-permit-v2';
const reusableReadbackApprovalKind='zs-prod-ordinary-readback-unknown-quota-approval-v2';
const reusableReadbackEvidenceKind='zs-prod-ordinary-readback-source-witness-v2';
const reusableReadbackLimits=Object.freeze({risk:'ACCOUNT_DAILY_BOUND_UNPROVEN',maxSqlCalls:1,maxReportedRowsReadPerCall:2048,maxWorkerPuts:0,maxAssetBuckets:0});
const isReusableReadback=p=>p?.kind===reusableReadbackKind;
// Hash the canonical, validated witness in its fixed field order. The
// companion intent is emitted only by the authenticated update wrapper.
const authorizedIntent=(pins,w)=>Object.freeze({kind:'zs-prod-ordinary-authorized-intent-v1',sourceRunId:pins.sourceRunId,sourceRunNumber:pins.sourceRunNumber,sourcePermitId:pins.sourcePermitId,sourceApprovalId:pins.sourceApprovalId,sourceRevision:w.revision,targetHash:w.targetHash,witnessDigest:require('node:crypto').createHash('sha256').update(JSON.stringify(verifyOrdinaryRecoveryWitness(w))).digest('hex')});
const isUnknownReadback=p=>p?.kind===readbackUnknownKind||isReusableReadback(p);
// GEN39: exact, independently issued owner records; no generic grant or
// implication that an operator's log attestation proves the account bound.
const readbackPolicyFor=p=>isReusableReadback(p)?{approvalRecord:p?.approvalRecord,evidenceRecord:p?.evidenceRecord,...reusableReadbackLimits}:readbackUnknownPolicy;
function ordinaryPermitExpected(p,scope){
 return {kind:isUnknownPermit(p)?unknownPermitKind:ordinaryPermitKind,approvalRecord:p?.approvalRecord,...scope,...(isUnknownPermit(p)?unknownQuotaPolicy:{}),validUntil:p?.validUntil};
}
function ordinaryApprovalExpected(p,scope){return {kind:isUnknownPermit(p)?unknownApprovalKind:ordinaryApprovalKind,...scope,...(isUnknownPermit(p)?unknownQuotaPolicy:{})}}
function verifyUnknownQuotaEvidence(q,now){
 if(!Number.isFinite(now)||q?.day!==new Date(now).toISOString().slice(0,10)||q.deploymentAllowed!==false)fail('UNKNOWN_QUOTA_EVIDENCE');
 for(const [kind,v] of [['d1',q.d1],['worker',q.worker]]){
  const at=Date.parse(v?.observedAt);
  if(!Number.isFinite(at)||at>now||now-at>300000||v.day!==q.day)fail('UNKNOWN_QUOTA_EVIDENCE');
  if(v.state==='NO_DATA'){if(!exactKeys(v,{state:'NO_DATA',day:q.day,observedAt:v.observedAt}))fail('UNKNOWN_QUOTA_EVIDENCE');continue}
  if(v.state!=='observed')fail('UNKNOWN_QUOTA_EVIDENCE');
  if(kind==='d1')verifyQuota(v,now);
  else if(v.withinReserve!==true||!Number.isSafeInteger(v.requests)||v.requests<0||v.requests+1000>=70000)fail('UNKNOWN_QUOTA_WORKER_RESERVE');
 }
 if(Date.parse(q.worker.observedAt)<Date.parse(q.d1.observedAt)||q.accountQuotaVerified!==(q.d1.state==='observed'&&q.worker.state==='observed'))fail('UNKNOWN_QUOTA_EVIDENCE');
 if(q.accountQuotaVerified)verifyCombinedQuota(q,now);
 return true;
}
// GEN47: closed initial friendship DDL is a fixed management API/D1 REST
// operation, not a Worker invocation. Require measured D1, preserve known
// Worker reserve and allow only strictly typed Worker NO_DATA. Never treat
// missing data as zero or claim an account-wide quota proof.
function verifyFriendshipQuota(q,now){
 if(q?.d1?.state!=='observed')fail('FRIENDSHIP_D1_MEASURED_REQUIRED');
 return verifyUnknownQuotaEvidence(q,now);
}
// GEN53: upload-only management POST. No deployment, Worker HTTP, preview
// URL or scheduled invocation. The fixed scope verifies closed surfaces
// and exact active version, uses existing assets and only read-only D1 SQL.
// A missing Worker measurement is NOT zero or proof of account headroom.
function verifyReleaseUploadQuota(q,now){
 if(q?.d1?.state!=='observed')fail('RELEASE_UPLOAD_D1_MEASURED_REQUIRED');
 return verifyUnknownQuotaEvidence(q,now);
}
// GEN62: fixed Version 8 activation only; missing Worker evidence is never zero.
function verifyExistingReleaseQuota(q,now){
 if(q?.d1?.state!=='observed')fail('EXISTING_RELEASE_D1_MEASURED_REQUIRED');
 return verifyUnknownQuotaEvidence(q,now);
}
// GEN37: bounded diagnostic only; no extra requests, retries or gate changes.
async function ordinaryGithubEvidenceRead({fetcher,token,p,stage,report,stopOnLimit=false}){
 const failure=(kind,r)=>{
  const header=k=>typeof r?.headers?.get==='function'?r.headers.get(k):null;
  const remaining=header('x-ratelimit-remaining');
  report('ORDINARY_GITHUB_READ_FAILURE',{stage,kind,status:Number.isInteger(r?.status)&&r.status>=100&&r.status<=599?r.status:null,retryAfterPresent:header('retry-after')!=null,rateLimitRemaining:typeof remaining==='string'&&/^\d{1,10}$/.test(remaining)?Number(remaining):null});
  fail('GITHUB_READ');
 };
 let r;try{r=await fetcher('https://api.github.com/repos/'+repo+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)})}catch{return failure('TRANSPORT')}
 if(r?.ok!==true||r.redirected!==false)return failure(r?.redirected===true?'REDIRECT':'HTTP',r);
 if(stopOnLimit&&(r.headers?.get('retry-after')!=null||r.headers?.get('x-ratelimit-remaining')==='0'))return failure('LIMIT',r);
 try{return await r.json()}catch{return failure('JSON',r)}
}
// #731: fixed V13 entry publication. Distinct owner upload/publication
// records, exact preparation jobs and logged results, no legacy permit.
const entryPublicPrior=Object.freeze({priorRevision:'ff560791bba6e1bfb81ba0072b078c9dd2845b39',priorVersionHash:'ae8440f4f87008cabe62c962eaaa3dbfc6547e06ebdcd7625c988a9e6768546b',priorDeploymentHash:'49351bf9437f8348dab7b39cf734c0b4459eabb90681d44f20725dc6e6895585',priorPackageDigest:'adbb5021c17a08406cd30c16a65f7561ae6b319ff724228fc08dd9d1ee5054f5',assetDigest:'4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99',activeNumber:13,versionCount:12,deploymentCount:11,priorTagPrefix:'zs-public-update-',previousProductionRevision:'ff560791bba6e1bfb81ba0072b078c9dd2845b39'});
// Fixed #57 upload-only stop. The application revision and immutable
// provider bytes remain the original approval, not the new executor HEAD.
const entryResume57=Object.freeze({
 sourceRevision:'7147b37f4ad6320e75c633fa38dbf4849846ea18',sourceRunNumber:57,sourceRunId:49151279436,sourceJobId:151199209416,
 sourcePackageDigest:'bdecf8dd9d05d62e072b0e0a8e7bc3630a5bb48c17b0cb0bafc25741a0575e7b',sourcePackageBytes:7770222,createdVersionHash:'918663fb291fe7ee502bb6d0963f5b14022c03bd065e818c8702dbdc7ac24e8f',
 sourceOwnerRecordsDigest:'5cce366100bb1514cd949b3b7cd08ad60f4b4e7b57bca1464123b7523309c0a2',sourceUploadIntentAt:1797189226450,
 schemaRunId:49147883397,schemaJobId:151187860001,menu14RunId:49149107240,menu14JobId:151192149443,menu15RunId:49150289966,menu15JobId:151196103439,
 menu14Digest:'0cf41f6e6fd9969db8c708b50558cd5305f17a2a44723789ce1342a8b64279b1',menu15Digest:'707f3747a9d9ba1d0db22311a41802682ec33b2422373a4730aed62406e21d60'
});
const entryResume57Kind='zs-prod-entry-resume57-permit-v1';
function entryResume57Scope(revision,runNumber){
 if(!sha40(revision)||revision===entryResume57.sourceRevision||runNumber!==58)fail('ENTRY_RESUME57_SCOPE');
 return Object.freeze({...entryPublicScope(revision,runNumber,entryResume57),...entryResume57,operation:'activate-acknowledged-entry-version-only'});
}
// GitHub may mask the two outer JSON braces (observed in #53 and #57).
// Normalize only that exact envelope; all fields still pass exact checks.
function entryLogJson(v){if(v.startsWith('***')&&v.endsWith('***'))v='{'+v.slice(3,-3)+'}';return JSON.parse(v)}
function entryPublicMode(event){
 if(entryMenuRecoveryMode(event)||entryRecoveryMode(event))return false;
 const i=event?.inputs??{},v=i.entry_public_update;
 if(v===undefined||v==='false')return false;
 if(v!=='true'||(i.entry_line_catalog!==undefined&&i.entry_line_catalog!=='none')||['ordinary_public_update','ordinary_closed_update','initial_release_surface','initial_release_line_cutover','initial_developer_reserve','apac_data_migration','initial_release_version_upload','initial_release_existing_version_deploy','initial_release_line_menu_prepare','initial_release_line_menu_inspect'].some(k=>i[k]!=='false'))fail('ENTRY_PUBLIC_MODE');
 return true;
}
function entryPublicScope(revision,runNumber,prepared){
 const schema=require('./app-native-production-entry-schema.cjs').productionEntrySchemaPlan(),keys=['schemaRunId','schemaJobId','menu14RunId','menu14JobId','menu15RunId','menu15JobId'],ids=keys.map(k=>prepared?.[k]);
 if(!sha40(revision)||revision===entryPublicPrior.priorRevision||!pos(runNumber)||!ids.every(pos)||new Set(ids).size!==ids.length||!hex64(prepared?.menu14Digest)||!hex64(prepared?.menu15Digest)||prepared.menu14Digest===prepared.menu15Digest)fail('ENTRY_PREPARATION_SCOPE');
 return Object.freeze({revision,workflowId:ordinaryWorkflowId,runNumber,targetHash,...entryPublicPrior,entryPlanDigest:schema.digest,entrySchemaDigest:schema.afterDigest,cronChange:'add-entry-five-minute-only',...Object.fromEntries(keys.map(k=>[k,prepared[k]])),menu14Digest:prepared.menu14Digest,menu15Digest:prepared.menu15Digest});
}
function verifyEntryPreparationLog(log,kind,scope){
 const lines=log.split(/\r?\n/).map(l=>l.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,''));
 const one=prefix=>{const a=lines.filter(l=>l.startsWith(prefix));if(a.length!==1)fail('ENTRY_PREPARATION_LOG');try{return JSON.parse(a[0].slice(prefix.length))}catch{fail('ENTRY_PREPARATION_LOG')}};
 if(kind===0){
  const v=one('PRODUCTION_ENTRY_SCHEMA_RESULT '),intent=one('PRODUCTION_ENTRY_SCHEMA_PHASE DDL_INTENT ');
  if(v.state!=='entry-schema-verified'||v.version!==13||v.tables!==87||v.objectsBefore!==178||v.objectsAfter!==253||v.ddlBatches!==1||v.accountingAuditPreserved!==true||v.friendshipAndTicketJournalPreserved!==true||v.bookmarkVerified!==true||v.publicationAllowed!==false||v.workerInvocations!==0||v.deploymentPosts!==0||v.retryAllowed!==false||intent.statements!==78||intent.planDigest!==scope.entryPlanDigest||lines.some(l=>l.startsWith('PRODUCTION_ENTRY_SCHEMA_PHASE STOP ')))fail('ENTRY_PREPARATION_LOG');
 }else{
  const v=one('PRODUCTION_LINE_MENU_RESULT '),created=v.created===24&&v.reused===0&&v.aliasesCreated===24&&v.mutationCount===72,reused=v.created===0&&v.reused===24&&v.aliasesCreated===0&&v.mutationCount===0;
  if(v.state!=='entry-line-catalog-verified-not-public'||v.catalogVersion!==kind||!(created||reused)||v.catalogDigest!==scope['menu'+kind+'Digest']||v.images!==6||Object.keys(v.imageGroupDigests??{}).length!==6||!Object.values(v.imageGroupDigests??{}).every(hex64)||v.linked!==0||v.defaultChanged!==false||v.webhookChanged!==false||v.tokenIssues!==1||v.cloudflareCalls!==0||v.publicationAllowed!==false||v.deploymentAllowed!==false||v.retryAllowed!==false||lines.some(l=>l.startsWith('PRODUCTION_LINE_MENU_STOP ')))fail('ENTRY_PREPARATION_LOG');
 }
 return true;
}
async function verifyEntryPreparationRuns({scope,approved,runId,get,fetcher,token}){
 for(const kind of [0,14,15]){
  const name=kind===0?'schema':'menu'+kind,expectedJob=kind===0?'prepare_entry_schema':'prepare_line_menu',wf=kind===0?442091881:ordinaryWorkflowId,file=kind===0?'.github/workflows/app-native-production-last-access-schema.yml':workflow,id=scope[name+'RunId'],jobId=scope[name+'JobId'];
  if(id===runId)fail('ENTRY_PREPARATION_RUN');
  const r=await get('/actions/runs/'+id,'ENTRY_PREPARATION_RUN'),j=await get('/actions/jobs/'+jobId,'ENTRY_PREPARATION_JOB');
  if(r?.id!==id||r.workflow_id!==wf||r.head_sha!==scope.revision||r.head_branch!=='main'||r.event!=='workflow_dispatch'||r.run_attempt!==1||r.status!=='completed'||r.conclusion!=='success'||r.actor?.id!==ownerId||r.triggering_actor?.id!==ownerId||r.repository?.id!==repositoryId||r.head_repository?.id!==repositoryId||![file,file+'@main',file+'@refs/heads/main'].includes(r.path)||!Number.isFinite(Date.parse(r.updated_at))||Date.parse(r.updated_at)>approved||j?.id!==jobId||j.run_id!==id||j.head_sha!==scope.revision||j.name!==expectedJob||j.status!=='completed'||j.conclusion!=='success'||j.run_attempt!==undefined&&j.run_attempt!==1)fail('ENTRY_PREPARATION_RUN');
  const log=await readPublicPushStageLog({fetcher,token,jobId});
  if(log.requestedJobId!==jobId||verifyEntryPreparationLog(log.content,kind,scope)!==true)fail('ENTRY_PREPARATION_LOG');
 }
}
function entryOwnerRecord(c,n){return c?.id===n&&c.issue_url==='https://api.github.com/repos/'+repo+'/issues/731'&&c.author_association==='OWNER'&&c.user?.id===ownerId&&c.user.login===owner&&c.user.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&typeof c.body==='string'&&c.body.length<=4096}
function entryOwnerRecordsDigest(c,a,pub,cron){return require('node:crypto').createHash('sha256').update(JSON.stringify([c.body,c.created_at,a.body,a.created_at,pub.body,pub.created_at,cron.body,cron.created_at])).digest('hex')}
async function entryPublicAuthorization({env,event,proveMain,fetcher=fetch,clock=Date.now,report=()=>{}}={}){
 const rev=env?.GITHUB_SHA,runId=Number(env?.GITHUB_RUN_ID),runNumber=Number(env?.GITHUB_RUN_NUMBER),id=Number(event?.inputs?.permit_record);
 if(!entryPublicMode(event)||env?.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repositoryId)||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='deploy_closed'||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_ACTOR!==owner||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==rev||!sha40(rev)||env.ZS_APP_PROD_EXPECTED_SHA!==rev||event?.repository?.id!==repositoryId||event.sender?.id!==ownerId||event.sender.login!==owner||event.inputs?.expected_sha!==rev||!['main','refs/heads/main'].includes(event.ref)||![id,runId,runNumber].every(pos)||!['ZS_APP_PROD_FREE_CONFIRMED','ZS_APP_PROD_SCOPE_CONFIRMED','ZS_APP_PROD_ZONE_SCOPE_CONFIRMED'].every(k=>env[k]==='true')||!/^\S{20,500}$/.test(env.GITHUB_TOKEN||'')||typeof proveMain!=='function')fail('ENTRY_PUBLIC_AUTH');
 const get=(p,stage)=>ordinaryGithubEvidenceRead({fetcher,token:env.GITHUB_TOKEN,p,stage,report,stopOnLimit:true});
 const record=entryOwnerRecord;
 const parse=c=>{try{return JSON.parse(c.body)}catch{fail('ENTRY_PUBLIC_RECORD')}};
 let original=null,pin=null,at=null,until=null,failed=false,busy=false,claimed=false,phase=0,bundle=null;
 const authorize=async()=>{
  at=null;if(failed||busy){failed=true;fail('ENTRY_PUBLIC_AUTH_TERMINAL')}busy=true;
  try{
   if(await proveMain(rev)!==true)fail('MAIN_CHANGED');
   const c=await get('/issues/comments/'+id,'ENTRY_PUBLIC_PERMIT');if(!record(c,id))fail('ENTRY_PUBLIC_RECORD');
   const p=parse(c),resume=p.kind===entryResume57Kind,scope=resume?entryResume57Scope(rev,runNumber):entryPublicScope(rev,runNumber,p);
   if(![p.approvalRecord,p.publicationRecord,p.cronRecord].every(pos)||new Set([id,p.approvalRecord,p.publicationRecord,p.cronRecord]).size!==4||!exactKeys(p,{kind:resume?entryResume57Kind:'zs-prod-entry-public-permit-v1',approvalRecord:p.approvalRecord,publicationRecord:p.publicationRecord,cronRecord:p.cronRecord,...scope,validUntil:p.validUntil}))fail('ENTRY_PUBLIC_PERMIT');
   const a=await get('/issues/comments/'+p.approvalRecord,'ENTRY_UPLOAD_APPROVAL'),pub=await get('/issues/comments/'+p.publicationRecord,'ENTRY_PUBLICATION_APPROVAL'),cron=await get('/issues/comments/'+p.cronRecord,'ENTRY_CRON_APPROVAL'),r=await get('/actions/runs/'+runId,'ENTRY_PUBLIC_RUN'),prod=await get('/branches/production','ENTRY_PUBLIC_REF');
   if(!record(a,p.approvalRecord)||!record(pub,p.publicationRecord)||!record(cron,p.cronRecord)||!exactKeys(parse(cron),{kind:resume?'zs-prod-entry-resume57-cron-approval-v1':'zs-prod-entry-cron-approval-v1',...scope})||!exactKeys(parse(a),{kind:resume?'zs-prod-entry-resume57-readback-approval-v1':'zs-prod-entry-upload-approval-v1',...scope})||!exactKeys(parse(pub),{kind:resume?'zs-prod-entry-resume57-deploy-approval-v1':'zs-prod-entry-publication-approval-v1',...scope})||ordinaryRunMismatches(r,{runId,runNumber,rev}).length||prod?.commit?.sha!==scope.previousProductionRevision||prod.protected!==true)fail('ENTRY_PUBLIC_APPROVAL');
   const now=clock(),expiry=Date.parse(p.validUntil),approved=Date.parse(a.created_at),published=Date.parse(pub.created_at),scheduled=Date.parse(cron.created_at),created=Date.parse(c.created_at),started=Date.parse(r.created_at),immutable=JSON.stringify([c.body,c.created_at,a.body,a.created_at,pub.body,pub.created_at,cron.body,cron.created_at]);
   if(![now,expiry,approved,published,scheduled,created,started].every(Number.isFinite)||new Date(expiry).toISOString()!==p.validUntil||Math.max(approved,published,scheduled)>created||created>started||started>now||now>=expiry||expiry-created>3600000||original!==null&&immutable!==original)fail('ENTRY_PUBLIC_WINDOW');
   let witness=null;
   if(!pin){
    const preparation=resume?entryPublicScope(entryResume57.sourceRevision,57,entryResume57):scope;
    await verifyEntryPreparationRuns({scope:preparation,approved:Math.min(approved,published,scheduled),runId,get,fetcher,token:env.GITHUB_TOKEN});
    if(resume){
     witness=await verifyEntryResume57Source({get,fetcher,token:env.GITHUB_TOKEN});
     if(witness.sourceRunEndedAt>Math.min(approved,published,scheduled)||[witness.sourcePermitId,witness.sourceApprovalId,witness.sourcePublicationId,witness.sourceCronId].some(n=>[id,p.approvalRecord,p.publicationRecord,p.cronRecord].includes(n)))fail('ENTRY_RESUME57_SOURCE');
    }
   }
   if(await proveMain(rev)!==true||clock()<now||clock()>=expiry||failed)fail('MAIN_CHANGED');
   original=immutable;until=expiry;at=clock();if(!pin)pin=Object.freeze({...scope,runId,permitId:id,approvalId:p.approvalRecord,publicationId:p.publicationRecord,cronId:p.cronRecord,ownerRecordsDigest:entryOwnerRecordsDigest(c,a,pub,cron),nrRefreshTransition:'retain',...(resume?{resume57:witness,sourceLogDigest:witness.sourceLogDigest}:{})});return true;
  }catch(e){failed=true;throw e}finally{busy=false}
 };
 authorize.assertLocal=()=>{const n=clock();if(failed||busy||!Number.isFinite(at)||n<at||n-at>15000||n>=until)fail('LOCAL_PROOF');return true};
 const claim=()=>{authorize.assertLocal();if(claimed||!pin)fail('ORDINARY_RUN_CONSUMED');claimed=true;report(pin.resume57?'ENTRY_RESUME57_AUTHORIZED_INTENT':'ENTRY_PUBLIC_AUTHORIZED_INTENT',{revision:pin.revision,runId:pin.runId,runNumber:pin.runNumber,permitId:pin.permitId,approvalId:pin.approvalId,publicationId:pin.publicationId,cronId:pin.cronId,ownerRecordsDigest:pin.ownerRecordsDigest,...(pin.resume57?{sourceRevision:pin.sourceRevision,sourceLogDigest:pin.sourceLogDigest}:{})});return pin};
 const mutation=async(which,w)=>{
  authorize.assertLocal();if(!claimed||which!==(pin.resume57?['DEPLOY','CRON']:['UPLOAD','DEPLOY','CRON'])[phase]||w?.revision!==(pin.resume57?pin.sourceRevision:pin.revision)||w.sourceVersionHash!==pin.priorVersionHash||w.sourceDeploymentHash!==pin.priorDeploymentHash||w.assetDigest!==pin.assetDigest||!hex64(w.packageDigest)||w.packageDigest===pin.priorPackageDigest||pin.resume57&&w.packageDigest!==pin.sourcePackageDigest||bundle!==null&&bundle!==w.packageDigest)fail('ENTRY_MUTATION_AUTHORITY');
  bundle=w.packageDigest;phase++;return true;
 };
 entryPublicAuthorizations.set(authorize,{claim,mutation});return authorize;
}
function publicOrdinaryMode(event){
 const i=event?.inputs,v=i?.ordinary_public_update;
 if(entryPublicMode(event))return false;
 if(v===undefined||v==='false')return false;
 if(v!=='true'||['ordinary_closed_update','initial_release_surface','initial_release_line_cutover','initial_developer_reserve','apac_data_migration','initial_release_version_upload','initial_release_existing_version_deploy','initial_release_line_menu_prepare','initial_release_line_menu_inspect'].some(k=>i[k]!==undefined&&i[k]!=='false'))fail('PUBLIC_MODE');
 return true;
}
// Purpose-specific immutable owner records, not a new dispatch path.
const publicNrModes=Object.freeze({
 'zs-prod-ordinary-public-entry-retain-permit-v1':{approval:'zs-prod-ordinary-public-entry-retain-approval-v1',transition:'retain',entryRetain:true},
 'zs-prod-ordinary-public-permit-v1':{approval:'zs-prod-ordinary-public-approval-v1',transition:'disabled'},
 'zs-prod-ordinary-public-nr-enable-permit-v1':{approval:'zs-prod-ordinary-public-nr-enable-approval-v1',transition:'enable'},
 'zs-prod-ordinary-public-nr-retain-permit-v1':{approval:'zs-prod-ordinary-public-nr-retain-approval-v1',transition:'retain'},
 'zs-prod-ordinary-public-nr-retain-v12-headroom-permit-v1':{approval:'zs-prod-ordinary-public-nr-retain-v12-headroom-approval-v1',transition:'retain',readPolicy:'v12-2026-12-10'},
 'zs-prod-ordinary-public-nr-retain-resume-permit-v1':{approval:'zs-prod-ordinary-public-nr-retain-resume-approval-v1',transition:'retain',prechangeResume:true},
 'zs-prod-ordinary-public-nr-recover47-permit-v1':{approval:'zs-prod-ordinary-public-nr-recover47-approval-v1',transition:'enable',recovery:true},
 'zs-prod-ordinary-public-nr-retain-recover53-permit-v1':{approval:'zs-prod-ordinary-public-nr-retain-recover53-approval-v1',transition:'retain',recovery:true,recovery53:true}
});
// Initial enablement is restricted to the separately accepted V10 (#46).
// No permissive discovery of the prior configuration and no legacy permit.
const nrEnablePrior=Object.freeze({
 priorRevision:'5627e0d04feb34682aa33b8eb2461ade51864228',
 priorVersionHash:'212028c57d2fdc22eeb762748fae05f1811d34435507eae8bbc48f330e15a6cc',
 priorDeploymentHash:'6b7bbcf74afc292493bd8cdef9c57d075555cfd49d5f93ea24ef08ea91a94017',
 priorPackageDigest:'2c53c5f9695e460201e2804dd98e24d2c8d4f0bf0277729672de6d606db89259',
 assetDigest:'4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99',
 activeNumber:10,versionCount:9,deploymentCount:8,priorTagPrefix:'zs-public-update-',
 previousProductionRevision:'bedbc67e635d4c30c442a9744777e0e9e0295eaa'
});
// #47 only: source evidence from the one accepted upload, never a new build.
const nrRecovery47=Object.freeze({
 revision:'899c77d86ec6e35aed7efa3fcc5a766a70399149',
 versionHash:'91ef1fc26bd63fe60181a891d7d48dea2b80e2b0455b6b03e5c80f4978abb818',
 packageDigest:'4ef467dbb075d151a95f5899cda6ff6656cddc8d48b01102718b0a4ab6377d1d',
 assetDigest:nrEnablePrior.assetDigest,bytes:7577172,
 from:Date.parse('2026-12-10T00:19:49.000Z'),until:Date.parse('2026-12-10T00:19:52.000Z')
});
const nrRecovery47Jobs=Object.freeze([
 [148782507129,'offline','success'],[148783682608,'deploy_closed','failure'],
 [148783685261,'migrate_apac','skipped'],[148783685961,'reserve_initial_developer','skipped'],
 [148783685993,'deploy_production_candidate','skipped'],[148783686075,'prepare_line_menu','skipped'],
 [148783686150,'publish_initial_surface','skipped']
]);
// #53 only: exact ACKed, not activated V13. Never upload it again.
const nrRecovery53Prior=Object.freeze({"priorRevision":"7c31564a9eddc742239cef9af4b4f3f5b3cd53b4","priorVersionHash":"8ef8ef7117552bdc3f8d965366de5fb63187a44f82d18bf1d49277ea662e7882","priorDeploymentHash":"a82d13422a3cd854011af670d980a48860cc3869b9245edd4e2c6859257bdc76","priorPackageDigest":"0a82623eba55b1b8ecf235965ed6e5d0aaefdd26b1d5305d0a973008608b0a2d","assetDigest":"4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99","activeNumber":12,"versionCount":11,"deploymentCount":10,"priorTagPrefix":"zs-public-update-","previousProductionRevision":"ff560791bba6e1bfb81ba0072b078c9dd2845b39"});
const nrRecovery53=Object.freeze({...{"revision":"ff560791bba6e1bfb81ba0072b078c9dd2845b39","versionHash":"ae8440f4f87008cabe62c962eaaa3dbfc6547e06ebdcd7625c988a9e6768546b","packageDigest":"adbb5021c17a08406cd30c16a65f7561ae6b319ff724228fc08dd9d1ee5054f5","assetDigest":"4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99","bytes":7601829},from:Date.parse('2026-12-11T09:28:09.000Z'),until:Date.parse('2026-12-11T09:28:13.000Z')});
const nrRecovery53Jobs=Object.freeze([[149875433735,"offline","success"],[149876970052,"deploy_production_candidate","failure"],[149876971890,"migrate_apac","skipped"],[149876972065,"publish_initial_surface","skipped"],[149876972587,"reserve_initial_developer","skipped"],[149876973908,"prepare_line_menu","skipped"],[149876972855,"deploy_closed","skipped"]]);
function verifyPublicRecovery53Log(log){
 const bad=()=>fail('PUBLIC_RECOVERY53_LOG');
 if(typeof log!=='string'||!log.length||log.length>2*1024*1024)bad();
 const lines=log.split(/\r?\n/).map(l=>l.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,''));
 const phases=(name)=>lines.map((line,i)=>({line,i})).filter(x=>x.line.startsWith('PRODUCTION_NORMAL_EXECUTION_PHASE '+name+' '));
 const one=(name)=>{const a=phases(name);if(a.length!==1)bad();return a[0]};
 const data=(entry,name)=>{let v=entry.line.slice(('PRODUCTION_NORMAL_EXECUTION_PHASE '+name+' ').length);if(v.startsWith('***')&&v.endsWith('***'))v='{'+v.slice(3,-3)+'}';try{return JSON.parse(v)}catch{bad()}};
 const route=one('PRODUCTION_PUSH_ROUTE_SELECTED'),pkg=one('PUBLIC_PACKAGE_VERIFIED'),intent=one('PUBLIC_UPLOAD_INTENT'),ack=one('PUBLIC_UPLOAD_ACK_NOT_FINAL'),stop=one('PUBLIC_STOP_NO_RETRY');
 const rate=phases('MUTATION_RATE_SHAPE').filter(x=>x.i>ack.i&&x.i<stop.i);
 const errors=lines.map((line,i)=>({line,i})).filter(x=>x.line==='PRODUCTION_NORMAL_EXECUTION_NO_GO_REST_POLICY_RESERVE');
 if(!(route.i<pkg.i&&pkg.i<intent.i&&intent.i<ack.i&&ack.i<stop.i)||errors.length!==1||errors[0].i<=stop.i||rate.length!==1||!rate[0].line.includes('"resetSeconds":0')||!rate[0].line.includes('"reset-not-positive"')||lines.some(l=>/^PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_(DEPLOY_|RECOVERY_PIN|EXISTING_VERSION_VERIFIED)|^PRODUCTION_PUBLIC_ORDINARY_RESULT /.test(l)))bad();
 const p=data(pkg,'PUBLIC_PACKAGE_VERIFIED'),u=data(intent,'PUBLIC_UPLOAD_INTENT'),a=data(ack,'PUBLIC_UPLOAD_ACK_NOT_FINAL'),t=data(stop,'PUBLIC_STOP_NO_RETRY');
 if(data(route,'PRODUCTION_PUSH_ROUTE_SELECTED')?.mode!=='public-ordinary'||!exactKeys(p,{revision:nrRecovery53.revision,packageDigest:nrRecovery53.packageDigest,assetDigest:nrRecovery53.assetDigest,bytes:nrRecovery53.bytes})||!exactKeys(u,{sourceVersionHash:nrRecovery53Prior.priorVersionHash,sourceDeploymentHash:nrRecovery53Prior.priorDeploymentHash,packageDigest:nrRecovery53.packageDigest,assetDigest:nrRecovery53.assetDigest})||!exactKeys(a,{digest:nrRecovery53.versionHash})||!exactKeys(t,{phase:'UPLOAD',mutationAttempts:1,retryAllowed:false}))bad();
 return true;
}
async function verifyPublicRecovery53Evidence({scope,currentRun,approval,permit,get,comment,body,fetcher,token}){
 const bad=()=>fail('PUBLIC_RECOVERY53_SOURCE');
 const policy=await get('/issues/comments/7616212242','PUBLIC_RECOVERY53_POLICY'),oldA=await get('/issues/comments/7615893386','PUBLIC_RECOVERY53_OLD_APPROVAL'),oldP=await get('/issues/comments/7615913751','PUBLIC_RECOVERY53_OLD_PERMIT');
 const source=await get('/actions/runs/48753651565','PUBLIC_RECOVERY53_RUN'),jobs=await get('/actions/runs/48753651565/attempts/1/jobs?per_page=100','PUBLIC_RECOVERY53_JOBS');
 const oldScope={...nrRecovery53Prior,revision:nrRecovery53.revision,workflowId:ordinaryWorkflowId,runNumber:53,targetHash,...{"previousProductionRevision":"162728c91edb653bbf58422a84f885671dac9bb5","nrRefreshTransition":"retain","acceptanceRecord":7615888238,"stageRunId":48742629797,"stageJobId":149839139141,"bundleDigest":"f440cb92567869b1144d7287a122806883226e856e4dd2671fefece6cb1e1f0b","liveScriptDigest":"8f3bbef14a103713760c98092582fe6253f67f7c1ab4665148a83a867614dee9"}};
 if(!comment(policy,7616212242)||policy.created_at!=='2026-12-11T09:35:31Z'||!policy.body.includes('V13限定復旧方針を承認します。既存の安全条件を維持し、再アップロードせず')||Date.parse(policy.created_at)>Date.parse(approval.created_at)||!comment(oldA,7615893386)||!comment(oldP,7615913751)||oldA.created_at!=='2026-12-11T09:21:25Z'||oldP.created_at!=='2026-12-11T09:22:21Z'||!exactKeys(body(oldA),{kind:'zs-prod-public-push-nr-retain-approval-v1',...oldScope})||!exactKeys(body(oldP),{kind:'zs-prod-public-push-nr-retain-permit-v1',approvalRecord:7615893386,...oldScope,validUntil:'2026-12-11T10:16:25.000Z'})||new Set([policy.id,oldA.id,oldP.id,approval.id,permit.id]).size!==5)bad();
 if(source?.id!==48753651565||source.id===currentRun.id||source.workflow_id!==ordinaryWorkflowId||source.run_number!==53||source.run_attempt!==1||source.head_sha!==nrRecovery53.revision||source.head_branch!=='production'||source.event!=='push'||![workflow,workflow+'@production',workflow+'@refs/heads/production'].includes(source.path)||source.status!=='completed'||source.conclusion!=='failure'||source.actor?.id!==ownerId||source.triggering_actor?.id!==ownerId||source.repository?.id!==repositoryId||source.repository?.full_name!==repo||source.head_repository?.id!==repositoryId||source.created_at!=='2026-12-11T09:23:38Z'||source.updated_at!=='2026-12-11T09:28:15Z')bad();
 if(jobs?.total_count!==nrRecovery53Jobs.length||!Array.isArray(jobs.jobs)||jobs.jobs.length!==nrRecovery53Jobs.length||new Set(jobs.jobs.map(j=>j.id)).size!==nrRecovery53Jobs.length||nrRecovery53Jobs.some(([id,name,conclusion])=>!jobs.jobs.some(j=>j.id===id&&j.name===name&&j.conclusion===conclusion&&j.status==='completed'&&j.run_id===source.id&&j.head_sha===source.head_sha&&(j.run_attempt===undefined||j.run_attempt===1))))bad();
 const job=jobs.jobs.find(j=>j.id===149876970052);
 if(!Array.isArray(job.steps)||job.steps.filter(s=>s.conclusion==='failure').length!==1||!job.steps.some(s=>s.name==='Separately approved public ordinary update (revalidate before execution)'&&s.status==='completed'&&s.conclusion==='failure'))bad();
 const log=await readPublicPushStageLog({fetcher,token,jobId:job.id});
 if(log.requestedJobId!==job.id||!verifyPublicRecovery53Log(log.content))bad();
 return true;
}

// #1078: immutable V11 prior pins, next single run and explicit user approval.
const v12HeadroomScope=Object.freeze({"runNumber":52,"priorRevision":"899c77d86ec6e35aed7efa3fcc5a766a70399149","priorVersionHash":"91ef1fc26bd63fe60181a891d7d48dea2b80e2b0455b6b03e5c80f4978abb818","priorDeploymentHash":"2b463436115b7d400d8138269e86320aacc5fd7dca31e3f2c3dac4194c765b18","priorPackageDigest":"4ef467dbb075d151a95f5899cda6ff6656cddc8d48b01102718b0a4ab6377d1d","assetDigest":"4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99","activeNumber":11,"versionCount":10,"deploymentCount":9,"priorTagPrefix":"zs-public-update-","previousProductionRevision":"162728c91edb653bbf58422a84f885671dac9bb5","headroomApproval":7593257854});
const v12HeadroomEnd=Date.parse('2026-12-11T00:00:00Z');
// #1091 fixed application and independent management/runtime pins.
// Evidence: #731 7679277492 / #517 7682964286. Keep the V13 ref independently
// protected and pin all V14 runtime facts, rather than ignoring ref drift.
const offlineV14MatchPins=Object.freeze({
 applicationRevision:'b6ea18d1559bbc2f4342a0fa9e686947072fbb7c',
 previousProductionRevision:'ff560791bba6e1bfb81ba0072b078c9dd2845b39',
 priorRevision:'7147b37f4ad6320e75c633fa38dbf4849846ea18',
 priorVersionHash:'918663fb291fe7ee502bb6d0963f5b14022c03bd065e818c8702dbdc7ac24e8f',
 priorDeploymentHash:'43c0771a728e71eccc3b5d1fa7cb2d4cecfdb3f0d015ed2aa89427eb6d867cc9',
 priorPackageDigest:'bdecf8dd9d05d62e072b0e0a8e7bc3630a5bb48c17b0cb0bafc25741a0575e7b',
 assetDigest:'4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99',
 activeNumber:14,versionCount:13,deploymentCount:12,priorTagPrefix:'zs-entry-offline-'
});
// #1121: exact accepted application tree, distinct authorization and V15 witness.
const fixed1121Pins=Object.freeze({
 applicationRevision:'8ba56194bc7d87e05bd2fb8e836c44bb78d9de25',
 previousProductionRevision:'ff560791bba6e1bfb81ba0072b078c9dd2845b39',
 priorRevision:'b6ea18d1559bbc2f4342a0fa9e686947072fbb7c',
 priorVersionHash:'25e4635b053f15a5b3f9eccf5c67c7b05ac066037530080007fbfbdc8186afc6',
 priorDeploymentHash:'7e0353d1641e57c563295e426563aa7b3c0ebfb8e56dec64f2a4384c099bb4f5',
 priorPackageDigest:'38b8a9e886a86126585a0b75162f5bf52425d716c15bc76c8fb9622ae8a0061a',
 assetDigest:'4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99',
 activeNumber:15,versionCount:14,deploymentCount:13,priorTagPrefix:'zs-entry-offline-'
});
const is1121Operation=op=>op==='v16_update'||op==='v16_rollback'||op==='v16_recover';
const is1121ResumeOperation=op=>op==='v16_ordinary_resume';
const is1121RetainOperation=op=>op==='v16_ordinary'||op==='v16_ordinary_rollback'||is1121ResumeOperation(op);
const has1121Boundary=op=>is1121Operation(op)||is1121RetainOperation(op);
const matchRollbackOperation=op=>op==='rollback'||op==='v16_rollback'||op==='v16_ordinary_rollback';
const connectedV14MatchKinds=Object.freeze({update:'zs-prod-1091-v14-update',rollback:'zs-prod-1091-v14-rollback',v16_update:'zs-prod-1121-v16-update',v16_rollback:'zs-prod-1121-v16-rollback',v16_recover:'zs-prod-1121-v16-retained',v16_ordinary:'zs-prod-v16-ordinary-retain',v16_ordinary_resume:'zs-prod-v16-ordinary-resume',v16_ordinary_rollback:'zs-prod-v16-ordinary-retain-rollback'});
const offlineV14MatchKinds=Object.freeze({
 update:'zs-prod-1091-offline-v14-update',
 rollback:'zs-prod-1091-offline-v14-rollback'
});

 // Fixed audit observation, not a permit. The original failed run and its
 // owner authorization are separately verified against the immutable source.
 const retained1121AuditText="## GEN57 本人提示Cloudflare監査証跡：元#60配備要求 failure / HTTP 500\nGEN56承認7746881488・引継ぎ7746912251に基づく本人管理画面読取。添付3段階（一覧、個別詳細、RAW REQUEST）を目視照合。2026-12-16 03:17–03:19 JST、Action != view、4件（成功3/失敗1）、03:17:24 D1 query、03:17:29 Upload Version、03:17:43 D1 query、03:17:49 Create Worker Deployment 1件。個別詳細：audit ID 01a27aec-ce8f-7b03-aeb0-1125ce193778、action create/result failure、actor Account、resource workers / zenryoku-smash-app-prd、RAW method POST、status_code 500、URI末尾 /workers/scripts/zenryoku-smash-app-prd/deployments、cf_ray_id a6a772840b70db5c、user_agent node。元intent03:17:49.445 JSTと時刻・対象・操作一致。アカウントID等は省略。監査上の失敗応答を確認、500の内部原因・副作用なしを単独では断定しない。GEN55 #27のV15 active/V16 retained・34/34 MATCHを組み合わせ復旧方針検討。providerResultFinal等の実行器フラグは未変更、直前schema再確認未実施。旧#60/#19/#22/#25/#27再送禁止維持。本番書込/再配備/LINE/切戻し/拡権なし。登録済み固定V16のみ単回有効化する限定経路を既存ソースに照らし提案、実装と本番実行は別承認。監査画面の追加本人操作不要。";
 const retained1121AuditAt="2026-12-15T19:27:59Z";
 function retained1121SourceFields(){
  const {pins:p}=require('./app-native-production-1121-readback.cjs'),{retained1121Audit:a}=require('./app-native-production-normal-deployment.cjs');
  return Object.freeze({sourceRunId:a.sourceRunId,sourceJobId:a.sourceJobId,sourceApprovalId:7745051678,sourcePermitId:7745053241,
   auditRecord:a.record,createdVersionHash:p.createdVersionHash,sourcePackageDigest:p.packageDigest,sourcePackageBytes:p.packageBytes});
 }
 async function verifyRetained1121Audit(get){
  const fields=retained1121SourceFields(),a=await get('/issues/comments/'+fields.auditRecord,'ENTRY_1121_RETAINED_AUDIT');
  if(a?.id!==fields.auditRecord||a.issue_url!=='https://api.github.com/repos/'+repo+'/issues/1121'||a.author_association!=='OWNER'||a.user?.id!==ownerId||a.user.login!==owner||a.user.type!=='User'||a.minimized===true||
   a.created_at!==retained1121AuditAt||a.updated_at!==a.created_at||a.body!==retained1121AuditText)fail('ENTRY_1121_RETAINED_AUDIT');
  return true;
 }
 async function verifyRetained1121Source({get,comment,body,fetcher,token,approved,runNumber}){
  const reader=require('./app-native-production-1121-readback.cjs'),p=reader.pins,f=retained1121SourceFields();
  const source=await get('/actions/runs/'+f.sourceRunId,'ENTRY_1121_RETAINED_SOURCE'),job=await get('/actions/jobs/'+f.sourceJobId,'ENTRY_1121_RETAINED_JOB');
  const started=Date.parse(job?.started_at),ended=Date.parse(job?.completed_at),runStart=Date.parse(source?.created_at),runEnd=Date.parse(source?.updated_at),auditAt=Date.parse(retained1121AuditAt);
  if(source?.id!==f.sourceRunId||source.workflow_id!==p.workflowId||source.run_number!==60||runNumber<=60||source.run_attempt!==1||source.head_sha!==p.revision||source.head_branch!=='main'||source.event!=='workflow_dispatch'||
   ![workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(source.path)||source.status!=='completed'||source.conclusion!=='failure'||source.actor?.id!==ownerId||source.triggering_actor?.id!==ownerId||source.repository?.id!==repositoryId||source.head_repository?.id!==repositoryId||
   job?.id!==f.sourceJobId||job.run_id!==f.sourceRunId||job.run_attempt!==1||job.name!=='deploy_closed'||job.head_sha!==p.revision||job.status!=='completed'||job.conclusion!=='failure'||
   ![runStart,started,ended,runEnd,auditAt,approved].every(Number.isFinite)||!(runStart<=started&&started<=p.uploadIntentAt&&p.uploadIntentAt<=p.deployIntentAt&&p.deployIntentAt<=ended&&ended<=runEnd&&runEnd<=auditAt&&auditAt<=approved))fail('ENTRY_1121_RETAINED_SOURCE');
  const scope=Object.fromEntries(Object.entries(p).filter(([k])=>!['createdVersionHash','packageDigest','packageBytes','uploadIntentAt','deployIntentAt'].includes(k)));
  const sa=await get('/issues/comments/'+f.sourceApprovalId,'ENTRY_1121_RETAINED_SOURCE_APPROVAL'),sp=await get('/issues/comments/'+f.sourcePermitId,'ENTRY_1121_RETAINED_SOURCE_PERMIT');
  if(!comment(sa,f.sourceApprovalId)||!comment(sp,f.sourcePermitId)||!exactKeys(body(sa),{kind:'zs-prod-1121-v16-update-approval-v1',...scope})||!exactKeys(body(sp),{kind:'zs-prod-1121-v16-update-permit-v1',approvalRecord:f.sourceApprovalId,...scope,validUntil:'2026-12-15T19:00:00.000Z'})||
   !(Date.parse(sa.created_at)<=Date.parse(sp.created_at)&&Date.parse(sp.created_at)<=runStart))fail('ENTRY_1121_RETAINED_SOURCE_PERMIT');
  const log=await readPublicPushStageLog({fetcher,token,jobId:f.sourceJobId});
  if(log.requestedJobId!==f.sourceJobId||!reader.verifySourceLog(log.content))fail('ENTRY_1121_RETAINED_SOURCE_LOG');
  await verifyRetained1121Audit(get);
 }

function publicNrPurpose(p,scope,v14Operation,connected){
 const kind=p?.kind;
 if(v14Operation){
  const prefix=connected&&v14Operation==='v16_ordinary'&&scope.practiceRewardsTransition==='probe'?'zs-prod-v16-practice-rewards-probe':connected&&v14Operation==='v16_rollback'&&scope.retainedApprovalId!==undefined?'zs-prod-1121-v16-retained-rollback':(connected?connectedV14MatchKinds:offlineV14MatchKinds)[v14Operation];
  if(is1121RetainOperation(v14Operation)){
   if(!connected||kind!==prefix+'-permit-v1'||scope.activeNumber<16||scope.activationAt!=='2026-12-16T15:00:00.000Z'||scope.priorTagPrefix!=='zs-entry-offline-'||(!is1121ResumeOperation(v14Operation)&&scope.applicationRevision!==(matchRollbackOperation(v14Operation)?scope.sourceExecutionRevision:scope.revision)&&!(v14Operation==='v16_ordinary_rollback'&&scope.resumeApprovalId!==undefined)||is1121ResumeOperation(v14Operation)&&scope.applicationRevision===scope.revision)||!sha40(scope.applicationRevision)||scope.applicationRevision===scope.priorRevision)fail('ENTRY_1121_RETAIN_SCOPE');
   return {approval:prefix+'-approval-v1',transition:'retain',entryRetain:true};
  }
  if(!prefix||is1121Operation(v14Operation)&&!connected||kind!==prefix+'-permit-v1'||Object.entries(is1121Operation(v14Operation)?fixed1121Pins:offlineV14MatchPins).some(([key,value])=>scope[key]!==value))fail('ENTRY_V14_FIXED_SCOPE');
  if(is1121Operation(v14Operation))require('./app-native-production-1121.cjs').proposedBindings(scope.activationAt);
  return {approval:prefix+'-approval-v1',transition:'retain',entryRetain:true};
 }
 if(typeof kind!=='string'||!Object.hasOwn(publicNrModes,kind))fail('PUBLIC_PERMIT_SCOPE');
 const mode=publicNrModes[kind];
 if(mode.readPolicy&&Object.keys(v12HeadroomScope).some(k=>scope[k]!==v12HeadroomScope[k]))fail('PUBLIC_V12_HEADROOM_SCOPE');
 if(mode.transition==='enable'&&Object.keys(nrEnablePrior).some(k=>scope[k]!==nrEnablePrior[k]))fail('PUBLIC_NR_PRIOR');
 if(mode.transition==='retain'&&scope.activeNumber<11)fail('PUBLIC_NR_PRIOR');
 if(mode.entryRetain&&(scope.activeNumber<14||scope.previousProductionRevision!==scope.priorRevision||scope.priorTagPrefix!=='zs-entry-offline-'))fail('ENTRY_ORDINARY_PRIOR_SCOPE');
 if(mode.recovery53){if(scope.runNumber!==54||scope.revision===nrRecovery53.revision||Object.keys(nrRecovery53Prior).some(k=>scope[k]!==nrRecovery53Prior[k]))fail('PUBLIC_RECOVERY53_SCOPE');}
 else if(mode.recovery&&(scope.runNumber!==48||scope.revision===nrRecovery47.revision))fail('PUBLIC_RECOVERY_RUN');
 return mode;
}
// #789: narrowly resume a known pre-mutation quota stop via the existing
// owner dispatch + Environment. Historical permits are evidence, not authority.
// Prior runtime inventory and all current quota/rate checks remain mandatory.
// #731: extract only the fixed previous-run intent commitments. A parsed
// log, even a successful readback, is NOT a new permit or a retry decision.
function verifyEntryRecoveryStopLog(log,scope,{startedAt,endedAt,sourceConclusion='failure',resumeWitness=null,executionRevision=null}={}){
 const bad=()=>fail('ENTRY_RECOVERY_LOG');
 if(typeof log!=='string'||!log.length||Buffer.byteLength(log)>2*1024*1024||!sha40(scope?.revision)||![scope.priorVersionHash,scope.priorDeploymentHash,scope.assetDigest].every(hex64)||![startedAt,endedAt].every(Number.isSafeInteger)||startedAt<0||endedAt<startedAt)bad();
 const lines=log.split(/\r?\n/).map(l=>l.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,''));
 const phase=(name,required=false)=>{
  const prefix='PRODUCTION_NORMAL_EXECUTION_PHASE '+name+' ',matches=lines.map((l,i)=>({l,i})).filter(x=>x.l.startsWith(prefix));
  if(matches.length>1||required&&matches.length!==1)bad();
  if(!matches.length)return null;
  const x=matches[0];try{return {i:x.i,v:entryLogJson(x.l.slice(prefix.length))}}catch{bad()}
 };
 const resume=resumeWitness!==null;
 if(resume&&(!sha40(executionRevision)||executionRevision===scope.revision||resumeWitness.revision!==scope.revision||resumeWitness.sourceIntentVerified!==true||resumeWitness.historicalOwnerRecordsVerified!==true||resumeWitness.sourceJobVerified!==true||!hex64(resumeWitness.uploadAckHash)||resumeWitness.deployIntentAt!==null||resumeWitness.cronIntentAt!==null||resumeWitness.sourceRunEndedAt>startedAt))bad();
 const pkg=phase('PUBLIC_PACKAGE_VERIFIED',true),up=phase('PUBLIC_UPLOAD_INTENT',!resume),ua=phase('PUBLIC_UPLOAD_ACK_NOT_FINAL'),existing=phase('PUBLIC_EXISTING_VERSION_VERIFIED',resume),dep=phase('PUBLIC_DEPLOY_INTENT'),da=phase('PUBLIC_DEPLOY_ACK_NOT_FINAL'),active=phase('ENTRY_CODE_ACTIVATION_VERIFIED'),cron=phase('ENTRY_CRON_INTENT'),ca=phase('ENTRY_CRON_ACK_NOT_FINAL'),stop=phase('PUBLIC_STOP_NO_RETRY'),cs=phase('ENTRY_CRON_STOP_NO_RETRY');
 const terminal=stop||cs,success=sourceConclusion==='success',prefix='PRODUCTION_ENTRY_PUBLIC_RESULT ',results=lines.map((l,i)=>({l,i})).filter(x=>x.l.startsWith(prefix));
 if(!['success','failure'].includes(sourceConclusion)||stop&&cs||resume&&(up||ua)||!resume&&existing||(success?terminal!==null||results.length!==1||!resume&&!ua||!dep||!da||!active||!cron||!ca:!terminal||results.length!==0)||lines.some(l=>/^PRODUCTION_PUBLIC_ORDINARY_RESULT |^PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_RECOVERY_PIN /.test(l)))bad();
 let final=null;
 if(success){try{final={i:results[0].i,v:entryLogJson(results[0].l.slice(prefix.length))}}catch{bad()}}
 const sequence=[pkg,up,ua,existing,dep,da,active,cron,ca,terminal,final].filter(Boolean);
 if(sequence.some((x,i)=>i>0&&x.i<=sequence[i-1].i))bad();
 const p=pkg.v;
 if(!hex64(p?.packageDigest)||!pos(p?.bytes)||p.bytes>64*1024*1024||!exactKeys(p,{revision:scope.revision,packageDigest:p.packageDigest,assetDigest:scope.assetDigest,bytes:p.bytes}))bad();
 const intent=v=>Number.isSafeInteger(v?.intentAt)&&v.intentAt>=startedAt&&v.intentAt<=endedAt&&exactKeys(v,{sourceVersionHash:scope.priorVersionHash,sourceDeploymentHash:scope.priorDeploymentHash,packageDigest:p.packageDigest,assetDigest:scope.assetDigest,intentAt:v.intentAt});
 const ack=v=>hex64(v?.digest)&&exactKeys(v,{digest:v.digest});
 const uploadAt=resume?resumeWitness.uploadIntentAt:up.v.intentAt,uploadHash=resume?resumeWitness.uploadAckHash:ua?.v.digest??null;
 if(resume?(!exactKeys(existing.v,{versionHash:uploadHash,packageDigest:p.packageDigest,assetDigest:scope.assetDigest})||resumeWitness.packageDigest!==p.packageDigest||resumeWitness.packageBytes!==p.bytes||resumeWitness.assetDigest!==scope.assetDigest):(!intent(up.v)||ua&&!ack(ua.v)))bad();
 if(dep&&(!uploadHash||!intent(dep.v)||dep.v.intentAt<uploadAt)||da&&(!dep||!ack(da.v))||active&&(!da||!exactKeys(active.v,{versionHash:uploadHash,deploymentHash:da.v.digest,packageDigest:p.packageDigest,assetDigest:scope.assetDigest,cronConfigured:false})))bad();
 if(cron&&(!active||!Number.isSafeInteger(cron.v?.intentAt)||cron.v.intentAt<dep.v.intentAt||cron.v.intentAt>endedAt||!exactKeys(cron.v,{versionHash:uploadHash,deploymentHash:da.v.digest,cronCount:3,intentAt:cron.v.intentAt}))||ca&&(!cron||!exactKeys(ca.v,{cronCount:3})))bad();
 if(stop){
  if(active||cron||ca||!['UPLOAD','CREATED_READBACK','DEPLOY','FINAL_READBACK','HEALTH','FINAL_QUOTA'].includes(stop.v?.phase)||!exactKeys(stop.v,{phase:stop.v.phase,mutationAttempts:resume?1:dep?2:1,retryAllowed:false})||resume&&!dep||dep&&['UPLOAD','CREATED_READBACK'].includes(stop.v.phase)||!dep&&['FINAL_READBACK','HEALTH','FINAL_QUOTA'].includes(stop.v.phase)||!da&&['FINAL_READBACK','HEALTH','FINAL_QUOTA'].includes(stop.v.phase))bad();
 }else if(!success){if(!active||!exactKeys(cs.v,{state:cron?(ca?'acknowledged-readback-incomplete':'sent-ack-unconfirmed'):'not-sent',codeActivationVerified:true,retryAllowed:false}))bad();}
 else{const v=final.v;if(v?.state!=='entry-code-and-cron-update-verified'||v.revision!==scope.revision||v.versionHash!==uploadHash||v.deploymentHash!==da.v.digest||v.packageDigest!==p.packageDigest||v.assetDigest!==scope.assetDigest||v.cronConfigured!==true||v.cronCount!==3||v.healthVerified!==true||v.unauthenticatedRefused!==true||v.configurationWrites!==1||v.deploymentPosts!==1||v.versionUploads!==(resume?0:1)||resume&&(v.executionRevision!==executionRevision||v.recoveredExistingVersion!==true)||v.rowsWritten!==0||v.retryAllowed!==false)bad();}
 return Object.freeze({revision:scope.revision,packageDigest:p.packageDigest,assetDigest:scope.assetDigest,priorVersionHash:scope.priorVersionHash,priorDeploymentHash:scope.priorDeploymentHash,uploadIntentAt:uploadAt,uploadAckHash:uploadHash,deployIntentAt:dep?.v.intentAt??null,deployAckHash:da?.v.digest??null,cronIntentAt:cron?.v.intentAt??null,packageBytes:p.bytes,sourceIntentVerified:false,remoteAuthorized:false,retryAllowed:false,newApprovalRequired:true});
}
// Historical proof only: a consumed/expired source permit is NEVER a new
// grant. Match the original immutable owner records against the exact source
// job's own authorized-intent log and the times of its actual mutation intents.
async function verifyEntryHistoricalOwnerRecords({log,scope,run,job,witness,get,resumeWitness=null}={}){
 const bad=()=>fail('ENTRY_RECOVERY_OWNER_EVIDENCE');
 if(typeof log!=='string'||Buffer.byteLength(log)>2*1024*1024||typeof get!=='function'||!pos(run?.run_number)||!pos(run?.id)||job?.run_id!==run.id||witness?.revision!==(resumeWitness?scope?.sourceRevision:scope?.revision))bad();
 const lines=log.split(/\r?\n/).map(l=>l.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,''));
 const prefix='PRODUCTION_NORMAL_EXECUTION_PHASE '+(resumeWitness?'ENTRY_RESUME57_AUTHORIZED_INTENT ':'ENTRY_PUBLIC_AUTHORIZED_INTENT '),idx=lines.map((l,i)=>l.startsWith(prefix)?i:-1).filter(i=>i>=0);
 const upload=lines.findIndex(l=>l.startsWith('PRODUCTION_NORMAL_EXECUTION_PHASE '+(resumeWitness?'PUBLIC_EXISTING_VERSION_VERIFIED ':'PUBLIC_UPLOAD_INTENT ')));
 const pkg=lines.findIndex(l=>l.startsWith('PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_PACKAGE_VERIFIED '));
 if(idx.length!==1||pkg<0||upload<=pkg||idx[0]>=pkg)bad();
 let evidence;try{evidence=entryLogJson(lines[idx[0]].slice(prefix.length))}catch{bad()}
 const ids=[evidence?.permitId,evidence?.approvalId,evidence?.publicationId,evidence?.cronId];
 if(!ids.every(pos)||new Set(ids).size!==4||!hex64(evidence.ownerRecordsDigest)||!exactKeys(evidence,{revision:scope.revision,runId:run.id,runNumber:run.run_number,permitId:ids[0],approvalId:ids[1],publicationId:ids[2],cronId:ids[3],ownerRecordsDigest:evidence.ownerRecordsDigest,...(resumeWitness?{sourceRevision:scope.sourceRevision,sourceLogDigest:resumeWitness.sourceLogDigest}:{})}))bad();
 const records=[];for(const id of ids){const c=await get('/issues/comments/'+id,'ENTRY_RECOVERY_OWNER_RECORD');if(!entryOwnerRecord(c,id))bad();records.push(c)}
 const [c,a,pub,cron]=records;
 let p,expected,ab,pb,cb;try{p=JSON.parse(c.body);ab=JSON.parse(a.body);pb=JSON.parse(pub.body);cb=JSON.parse(cron.body);expected=resumeWitness?entryResume57Scope(scope.revision,run.run_number):entryPublicScope(scope.revision,run.run_number,p)}catch{bad()}
 if(!exactKeys(scope,expected)||!exactKeys(p,{kind:resumeWitness?entryResume57Kind:'zs-prod-entry-public-permit-v1',approvalRecord:ids[1],publicationRecord:ids[2],cronRecord:ids[3],...expected,validUntil:p.validUntil})||
  !exactKeys(ab,{kind:resumeWitness?'zs-prod-entry-resume57-readback-approval-v1':'zs-prod-entry-upload-approval-v1',...expected})||!exactKeys(pb,{kind:resumeWitness?'zs-prod-entry-resume57-deploy-approval-v1':'zs-prod-entry-publication-approval-v1',...expected})||!exactKeys(cb,{kind:resumeWitness?'zs-prod-entry-resume57-cron-approval-v1':'zs-prod-entry-cron-approval-v1',...expected})||
  entryOwnerRecordsDigest(c,a,pub,cron)!==evidence.ownerRecordsDigest)bad();
 const [created,approved,published,scheduled]=records.map(v=>Date.parse(v.created_at)),expiry=Date.parse(p.validUntil),runStart=Date.parse(run.created_at),start=Date.parse(job.started_at),end=Date.parse(job.completed_at);
 const intents=[...(resumeWitness?[]:[witness.uploadIntentAt]),...[witness.deployIntentAt,witness.cronIntentAt].filter(v=>v!==null)];
 if(![created,approved,published,scheduled,expiry,runStart,start,end,...intents].every(Number.isSafeInteger)||new Date(expiry).toISOString()!==p.validUntil||
  Math.max(approved,published,scheduled)>created||resumeWitness&&(resumeWitness.sourceRunEndedAt>Math.min(approved,published,scheduled)||[resumeWitness.sourcePermitId,resumeWitness.sourceApprovalId,resumeWitness.sourcePublicationId,resumeWitness.sourceCronId].some(n=>ids.includes(n)))||created>runStart||runStart>start||start>=expiry||expiry-created>3600000||end<start||
  intents.some((v,i)=>v<start||v>end||v>=expiry||i>0&&v<intents[i-1]))bad();
 return Object.freeze({historicalOwnerRecordsVerified:true,sourceIntentVerified:true,sourcePermitId:ids[0],sourceApprovalId:ids[1],sourcePublicationId:ids[2],sourceCronId:ids[3],sourceOwnerRecordsDigest:evidence.ownerRecordsDigest,remoteAuthorized:false,retryAllowed:false,newApprovalRequired:true});
}
async function readEntryRecoverySource({scope,sourceRunId,sourceJobId,get,fetcher,token,verifyHistoricalOwner=false,sourceConclusion='failure',resumeSource=false,requireResume57Stop=false}={}){
 if(!['success','failure'].includes(sourceConclusion)||!pos(sourceRunId)||!pos(sourceJobId)||sourceRunId===sourceJobId||typeof get!=='function'||typeof fetcher!=='function')fail('ENTRY_RECOVERY_SOURCE');
 const r=await get('/actions/runs/'+sourceRunId,'ENTRY_RECOVERY_SOURCE_RUN'),j=await get('/actions/jobs/'+sourceJobId,'ENTRY_RECOVERY_SOURCE_JOB');
 const start=Date.parse(j?.started_at),end=Date.parse(j?.completed_at);
 if(r?.id!==sourceRunId||r.workflow_id!==ordinaryWorkflowId||r.head_sha!==scope?.revision||r.head_branch!=='main'||r.event!=='workflow_dispatch'||r.run_attempt!==1||r.status!=='completed'||r.conclusion!==sourceConclusion||r.actor?.id!==ownerId||r.triggering_actor?.id!==ownerId||r.repository?.id!==repositoryId||r.repository?.full_name!==repo||r.head_repository?.id!==repositoryId||![workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path)||j?.id!==sourceJobId||j.run_id!==sourceRunId||j.head_sha!==scope.revision||j.name!=='deploy_closed'||j.status!=='completed'||j.conclusion!==sourceConclusion||j.run_attempt!==undefined&&j.run_attempt!==1||![start,end,Date.parse(r.created_at),Date.parse(r.updated_at)].every(Number.isFinite)||start<Date.parse(r.created_at)||end<start||end>Date.parse(r.updated_at))fail('ENTRY_RECOVERY_SOURCE');
 const log=await readPublicPushStageLog({fetcher,token,jobId:sourceJobId});
 if(log.requestedJobId!==sourceJobId)fail('ENTRY_RECOVERY_SOURCE');
 const resumeWitness=resumeSource?await verifyEntryResume57Source({get,fetcher,token}):null;
 const w=verifyEntryRecoveryStopLog(log.content,resumeWitness?{...scope,revision:scope.sourceRevision}:scope,{startedAt:start,endedAt:end,sourceConclusion,resumeWitness,executionRevision:resumeWitness?scope.revision:null});
 if(requireResume57Stop){
  const lines=log.content.split(/\r?\n/).map(l=>l.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,''));
  const ack=lines.findIndex(l=>l.startsWith('PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_UPLOAD_ACK_NOT_FINAL ')),stop=lines.findIndex(l=>l.startsWith('PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_STOP_NO_RETRY '));
  const rate=lines.slice(ack+1,stop).filter(l=>l.startsWith('PRODUCTION_NORMAL_EXECUTION_PHASE MUTATION_RATE_SHAPE '));
  if(ack<0||stop<=ack||rate.length!==1||!['"state":"service-only"','"remaining":179999','"resetSeconds":0','"quota":180000','"windowSeconds":300','"requiredReserve":2','"reset-not-positive"'].every(k=>rate[0].includes(k))||lines.filter(l=>l==='PRODUCTION_NORMAL_EXECUTION_NO_GO_REST_POLICY_RESERVE').length!==1||!exactKeys(entryLogJson(lines[stop].slice('PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_STOP_NO_RETRY '.length)),{phase:'UPLOAD',mutationAttempts:1,retryAllowed:false}))fail('ENTRY_RESUME57_STOP');
 }
 // A legacy read-only observation is not sufficient for future recovery.
 // Require the explicit full historical proof for any new recovery authority.
 if(typeof verifyHistoricalOwner!=='boolean')fail('ENTRY_RECOVERY_OWNER_EVIDENCE');
 const ownerProof=verifyHistoricalOwner?await verifyEntryHistoricalOwnerRecords({log:log.content,scope,run:r,job:j,witness:w,get,resumeWitness}):{};
 return Object.freeze({...w,...ownerProof,sourceRunId,sourceJobId,sourceLogDigest:require('node:crypto').createHash('sha256').update(log.content).digest('hex'),sourceJobVerified:true,sourceConclusion,sourceRunNumber:r.run_number,sourceRunEndedAt:Date.parse(r.updated_at)});
}
async function verifyEntryResume57Source({get,fetcher,token}){
 const scope=entryPublicScope(entryResume57.sourceRevision,57,entryResume57),w=await readEntryRecoverySource({scope,sourceRunId:entryResume57.sourceRunId,sourceJobId:entryResume57.sourceJobId,get,fetcher,token,verifyHistoricalOwner:true,sourceConclusion:'failure',requireResume57Stop:true});
 if(w.sourceRunNumber!==57||w.sourceOwnerRecordsDigest!==entryResume57.sourceOwnerRecordsDigest||w.packageDigest!==entryResume57.sourcePackageDigest||w.packageBytes!==entryResume57.sourcePackageBytes||w.uploadIntentAt!==entryResume57.sourceUploadIntentAt||w.uploadAckHash!==entryResume57.createdVersionHash||w.deployIntentAt!==null||w.deployAckHash!==null||w.cronIntentAt!==null||w.sourceIntentVerified!==true||w.historicalOwnerRecordsVerified!==true||w.sourceJobVerified!==true)fail('ENTRY_RESUME57_SOURCE');
 return w;
}
// #731: separately authorized code/Cron recovery after initial publication
// failure or verified publication success. No LINE roster/catalog prerequisites.
// Source permits never authorize new mutations.
function entryMenuRecoveryMode(event){
 const i=event?.inputs??{},v=i.entry_menu_recovery;
 if(v===undefined||v==='none')return null;
 if(!['inspect','restore'].includes(v)||i.entry_line_catalog!=='none'||['entry_recovery','entry_public_update','ordinary_public_update','ordinary_closed_update','initial_release_surface','initial_release_line_cutover','initial_developer_reserve','apac_data_migration','initial_release_version_upload','initial_release_existing_version_deploy','initial_release_line_menu_prepare','initial_release_line_menu_inspect'].some(k=>i[k]!=='false'))fail('ENTRY_MENU_RECOVERY_MODE');
 return v;
}
function entryMenuRecoveryScope(revision,runNumber,p,mode){
 if(!sha40(revision)||!pos(runNumber)||!['inspect','restore'].includes(mode)||!hex64(p?.activeDeploymentHash)||p.activeDeploymentHash===entryPublicPrior.priorDeploymentHash)fail('ENTRY_MENU_RECOVERY_SCOPE');
 if(mode==='restore'&&(!hex64(p.catalogDigest)||!hex64(p.rosterDigest)||!Number.isSafeInteger(p.rosterCount)||p.rosterCount<1||p.rosterCount>100||!Number.isSafeInteger(p.chunkStart)||p.chunkStart<0||!Number.isSafeInteger(p.chunkCount)||p.chunkCount<1||p.chunkCount>18||p.chunkStart+p.chunkCount>p.rosterCount))fail('ENTRY_MENU_RECOVERY_SCOPE');
 return Object.freeze({revision,workflowId:ordinaryWorkflowId,runNumber,targetHash,operation:mode==='inspect'?'inspect-v13-menu-recovery':'restore-v13-known-menu-slice',activeVersionHash:entryPublicPrior.priorVersionHash,activeDeploymentHash:p.activeDeploymentHash,previousProductionRevision:entryPublicPrior.previousProductionRevision,...(mode==='restore'?Object.fromEntries(['catalogDigest','rosterDigest','rosterCount','chunkStart','chunkCount'].map(k=>[k,p[k]])):{})});
}
const entryMenuRecoveryGrants=new WeakMap();
async function entryMenuRecoveryAuthorization({env,event,proveMain,fetcher=fetch,clock=Date.now,report=()=>{}}={}){
 const mode=entryMenuRecoveryMode(event),rev=env?.GITHUB_SHA,runId=Number(env?.GITHUB_RUN_ID),runNumber=Number(env?.GITHUB_RUN_NUMBER),id=Number(event?.inputs?.permit_record),i=event?.inputs;
 if(!mode||env?.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repositoryId)||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='deploy_closed'||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_ACTOR!==owner||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==rev||!sha40(rev)||env.ZS_APP_PROD_EXPECTED_SHA!==rev||event?.repository?.id!==repositoryId||event.sender?.id!==ownerId||event.sender.login!==owner||i.expected_sha!==rev||!['main','refs/heads/main'].includes(event.ref)||![id,runId,runNumber].every(pos)||!['ZS_APP_PROD_FREE_CONFIRMED','ZS_APP_PROD_SCOPE_CONFIRMED','ZS_APP_PROD_ZONE_SCOPE_CONFIRMED'].every(k=>env[k]==='true')||!/^\S{20,500}$/.test(env.GITHUB_TOKEN||'')||typeof proveMain!=='function')fail('ENTRY_MENU_RECOVERY_AUTH');
 const get=(p,stage)=>ordinaryGithubEvidenceRead({fetcher,token:env.GITHUB_TOKEN,p,stage,report,stopOnLimit:true});
 let pin=null,original=null,at=null,until=null,failed=false,busy=false,claimed=false;
 const authorize=async()=>{
  at=null;if(failed||busy){failed=true;fail('ENTRY_MENU_RECOVERY_TERMINAL')}busy=true;
  try{
   if(await proveMain(rev)!==true)fail('MAIN_CHANGED');
   const c=await get('/issues/comments/'+id,'MENU_RECOVERY_PERMIT');if(!entryOwnerRecord(c,id))fail('ENTRY_MENU_RECOVERY_PERMIT');
   const p=JSON.parse(c.body),scope=entryMenuRecoveryScope(rev,runNumber,p,mode);
   if(!pos(p.approvalRecord)||p.approvalRecord===id||!exactKeys(p,{kind:'zs-prod-entry-menu-'+mode+'-permit-v1',approvalRecord:p.approvalRecord,...scope,validUntil:p.validUntil}))fail('ENTRY_MENU_RECOVERY_PERMIT');
   const a=await get('/issues/comments/'+p.approvalRecord,'MENU_RECOVERY_APPROVAL'),r=await get('/actions/runs/'+runId,'MENU_RECOVERY_RUN'),prod=await get('/branches/production','MENU_RECOVERY_REF');
   if(!entryOwnerRecord(a,p.approvalRecord)||!exactKeys(JSON.parse(a.body),{kind:'zs-prod-entry-menu-'+mode+'-approval-v1',...scope})||ordinaryRunMismatches(r,{runId,runNumber,rev}).length||prod?.commit?.sha!==scope.previousProductionRevision||prod.protected!==true)fail('ENTRY_MENU_RECOVERY_APPROVAL');
   const now=clock(),expiry=Date.parse(p.validUntil),approved=Date.parse(a.created_at),created=Date.parse(c.created_at),started=Date.parse(r.created_at),immutable=JSON.stringify([c.body,c.created_at,a.body,a.created_at]);
   if(![now,expiry,approved,created,started].every(Number.isSafeInteger)||new Date(expiry).toISOString()!==p.validUntil||approved>created||created>started||started>now||now>=expiry||expiry-created>3600000||original!==null&&immutable!==original)fail('ENTRY_MENU_RECOVERY_WINDOW');
   if(await proveMain(rev)!==true||clock()<now||clock()>=expiry||failed)fail('MAIN_CHANGED');
   original=immutable;pin=Object.freeze({...scope,mode});until=expiry;at=clock();return true;
  }catch(e){failed=true;throw e}finally{busy=false}
 };
 authorize.assertLocal=()=>{const n=clock();if(failed||busy||!Number.isSafeInteger(at)||n<at||n-at>15000||n>=until)fail('LOCAL_PROOF');return true};
 entryMenuRecoveryGrants.set(authorize,{claim:()=>{authorize.assertLocal();if(claimed||!pin)fail('ENTRY_MENU_RECOVERY_CONSUMED');claimed=true;return pin}});
 return authorize;
}
function entryRecoveryMode(event){
 const i=event?.inputs??{},v=i.entry_recovery;
 if(v===undefined||v==='false')return false;
 if(v!=='true'||i.entry_line_catalog!=='none'||i.entry_menu_recovery!==undefined&&i.entry_menu_recovery!=='none'||['entry_public_update','ordinary_public_update','ordinary_closed_update','initial_release_surface','initial_release_line_cutover','initial_developer_reserve','apac_data_migration','initial_release_version_upload','initial_release_existing_version_deploy','initial_release_line_menu_prepare','initial_release_line_menu_inspect'].some(k=>i[k]!=='false'))fail('ENTRY_RECOVERY_MODE');
 return true;
}
function entryRecoveryScope(revision,runNumber,p){
 const ids=['sourceRunId','sourceJobId','sourceRunNumber','schemaRunId','schemaJobId','menu14RunId','menu14JobId','menu15RunId','menu15JobId'];
 if(!sha40(revision)||!sha40(p?.sourceRevision)||!pos(runNumber)||!ids.every(k=>pos(p[k]))||p.sourceRunNumber>=runNumber||
  !['success','failure'].includes(p.sourceConclusion)||!['sourceLogDigest','sourceOwnerRecordsDigest','sourcePackageDigest','menu14Digest','menu15Digest','activeVersionHash','activeDeploymentHash'].every(k=>hex64(p[k]))||
  p.sourcePackageDigest===entryPublicPrior.priorPackageDigest||p.activeVersionHash===entryPublicPrior.priorVersionHash||p.activeDeploymentHash===entryPublicPrior.priorDeploymentHash||
  ![2,3].includes(p.cronCount)||p.sourceConclusion==='success'&&p.cronCount!==3)fail('ENTRY_RECOVERY_SCOPE');
 // Validate the exact old preparation scope (fixed V13 source); retain
 // only scalar pins so existing exactKeys remains strict.
 const resumed=p.sourceApplicationRevision!==undefined;
 if(resumed){
  const old=entryResume57Scope(p.sourceRevision,p.sourceRunNumber);
  if(p.sourceApplicationRevision!==old.sourceRevision||p.sourcePackageDigest!==old.sourcePackageDigest||p.activeVersionHash!==old.createdVersionHash||['schemaRunId','schemaJobId','menu14RunId','menu14JobId','menu15RunId','menu15JobId','menu14Digest','menu15Digest'].some(k=>p[k]!==old[k]))fail('ENTRY_RECOVERY_SCOPE');
 }else entryPublicScope(p.sourceRevision,p.sourceRunNumber,p);
 return Object.freeze({revision,workflowId:ordinaryWorkflowId,runNumber,targetHash,operation:'restore-v13-code-cron-only',sourceRevision:p.sourceRevision,...(resumed?{sourceApplicationRevision:p.sourceApplicationRevision}:{}),sourceConclusion:p.sourceConclusion,...Object.fromEntries(ids.map(k=>[k,p[k]])),
  ...Object.fromEntries(['sourceLogDigest','sourceOwnerRecordsDigest','sourcePackageDigest','menu14Digest','menu15Digest','activeVersionHash','activeDeploymentHash','cronCount'].map(k=>[k,p[k]])),
  priorVersionHash:entryPublicPrior.priorVersionHash,priorDeploymentHash:entryPublicPrior.priorDeploymentHash,assetDigest:entryPublicPrior.assetDigest,previousProductionRevision:entryPublicPrior.previousProductionRevision});
}
async function entryRecoveryAuthorization({env,event,proveMain,fetcher=fetch,clock=Date.now,report=()=>{}}={}){
 const rev=env?.GITHUB_SHA,runId=Number(env?.GITHUB_RUN_ID),runNumber=Number(env?.GITHUB_RUN_NUMBER),id=Number(event?.inputs?.permit_record),i=event?.inputs;
 if(!entryRecoveryMode(event)||
  env?.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repositoryId)||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='deploy_closed'||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_ACTOR!==owner||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==rev||!sha40(rev)||env.ZS_APP_PROD_EXPECTED_SHA!==rev||event?.repository?.id!==repositoryId||event.sender?.id!==ownerId||event.sender.login!==owner||i.expected_sha!==rev||!['main','refs/heads/main'].includes(event.ref)||![id,runId,runNumber].every(pos)||!['ZS_APP_PROD_FREE_CONFIRMED','ZS_APP_PROD_SCOPE_CONFIRMED','ZS_APP_PROD_ZONE_SCOPE_CONFIRMED'].every(k=>env[k]==='true')||!/^\S{20,500}$/.test(env.GITHUB_TOKEN||'')||typeof proveMain!=='function')fail('ENTRY_RECOVERY_AUTH');
 const get=(p,stage)=>ordinaryGithubEvidenceRead({fetcher,token:env.GITHUB_TOKEN,p,stage,report,stopOnLimit:true});
 const parse=c=>{try{return JSON.parse(c.body)}catch{fail('ENTRY_RECOVERY_RECORD')}};
 let original=null,pin=null,at=null,until=null,failed=false,busy=false,claimed=false;
 const authorize=async()=>{
  at=null;if(failed||busy){failed=true;fail('ENTRY_RECOVERY_AUTH_TERMINAL')}busy=true;
  try{
   if(await proveMain(rev)!==true)fail('MAIN_CHANGED');
   const c=await get('/issues/comments/'+id,'ENTRY_RECOVERY_PERMIT');if(!entryOwnerRecord(c,id))fail('ENTRY_RECOVERY_RECORD');
   const p=parse(c),scope=entryRecoveryScope(rev,runNumber,p);
   if(!pos(p.approvalRecord)||p.approvalRecord===id||scope.sourceRunId===runId||!exactKeys(p,{kind:'zs-prod-entry-code-cron-recovery-permit-v2',approvalRecord:p.approvalRecord,...scope,validUntil:p.validUntil}))fail('ENTRY_RECOVERY_PERMIT');
   const a=await get('/issues/comments/'+p.approvalRecord,'ENTRY_RECOVERY_APPROVAL'),r=await get('/actions/runs/'+runId,'ENTRY_RECOVERY_RUN'),prod=await get('/branches/production','ENTRY_RECOVERY_REF');
   if(!entryOwnerRecord(a,p.approvalRecord)||!exactKeys(parse(a),{kind:'zs-prod-entry-code-cron-recovery-approval-v2',...scope})||ordinaryRunMismatches(r,{runId,runNumber,rev}).length||prod?.commit?.sha!==scope.previousProductionRevision||prod.protected!==true)fail('ENTRY_RECOVERY_APPROVAL');
   const now=clock(),expiry=Date.parse(p.validUntil),approved=Date.parse(a.created_at),created=Date.parse(c.created_at),started=Date.parse(r.created_at),immutable=JSON.stringify([c.body,c.created_at,a.body,a.created_at]);
   if(![now,expiry,approved,created,started].every(Number.isSafeInteger)||new Date(expiry).toISOString()!==p.validUntil||approved>created||created>started||started>now||now>=expiry||expiry-created>3600000||original!==null&&immutable!==original)fail('ENTRY_RECOVERY_WINDOW');
   if(!pin){
    const resumed=scope.sourceApplicationRevision!==undefined,oldScope=resumed?entryResume57Scope(scope.sourceRevision,scope.sourceRunNumber):entryPublicScope(scope.sourceRevision,scope.sourceRunNumber,scope);
    const w=await readEntryRecoverySource({scope:oldScope,sourceRunId:scope.sourceRunId,sourceJobId:scope.sourceJobId,get,fetcher,token:env.GITHUB_TOKEN,verifyHistoricalOwner:true,sourceConclusion:scope.sourceConclusion,resumeSource:resumed});
    const oldIds=[w.sourcePermitId,w.sourceApprovalId,w.sourcePublicationId,w.sourceCronId];
    if(w.sourceIntentVerified!==true||w.historicalOwnerRecordsVerified!==true||w.sourceConclusion!==scope.sourceConclusion||w.sourceRunNumber!==scope.sourceRunNumber||!Number.isSafeInteger(w.sourceRunEndedAt)||w.sourceRunEndedAt>approved||oldIds.some(n=>n===id||n===p.approvalRecord)||
     w.sourceLogDigest!==scope.sourceLogDigest||w.sourceOwnerRecordsDigest!==scope.sourceOwnerRecordsDigest||w.packageDigest!==scope.sourcePackageDigest||
     w.deployIntentAt===null||w.uploadAckHash!==scope.activeVersionHash||w.deployAckHash!==null&&w.deployAckHash!==scope.activeDeploymentHash||scope.cronCount===3&&w.cronIntentAt===null)fail('ENTRY_RECOVERY_SOURCE_PIN');
    pin=Object.freeze({...scope,runId,permitId:id,approvalId:p.approvalRecord,witness:w});
   }
   if(await proveMain(rev)!==true||clock()<now||clock()>=expiry||failed)fail('MAIN_CHANGED');
   original=immutable;until=expiry;at=clock();return true;
  }catch(e){failed=true;throw e}finally{busy=false}
 };
 authorize.assertLocal=()=>{const n=clock();if(failed||busy||!Number.isSafeInteger(at)||n<at||n-at>15000||n>=until)fail('LOCAL_PROOF');return true};
 const claim=()=>{authorize.assertLocal();if(claimed||!pin)fail('ENTRY_RECOVERY_CONSUMED');claimed=true;return pin};
 // Separate code/Cron authority only; no LINE reads or writes.
 const used=new Set();
 const mutation=async(phase,w)=>{
  if(!claimed||!pin||!['CRON','ROLLBACK'].includes(phase)||used.has(phase)||phase==='CRON'&&(pin.cronCount!==3||used.size!==0)||phase==='ROLLBACK'&&pin.cronCount===3&&!used.has('CRON')||
   !exactKeys(w,{sourceRunId:pin.sourceRunId,activeVersionHash:pin.activeVersionHash,activeDeploymentHash:pin.activeDeploymentHash,priorVersionHash:pin.priorVersionHash})||await authorize()!==true)fail('ENTRY_RECOVERY_MUTATION_AUTHORITY');
  used.add(phase);return true;
 };
 entryRecoveryAuthorizations.set(authorize,{claim,mutation});return authorize;
}
function verifyPublicPrechangeStopLog(log,revision){
 const bad=()=>fail('PUBLIC_RESUME_LOG');
 if(typeof log!=='string'||!sha40(revision)||!log.length||log.length>2*1024*1024)bad();
 const lines=log.split(/\r?\n/).map(l=>l.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,''));
 const packages=lines.map((l,i)=>({l,i})).filter(x=>x.l.startsWith('PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_PACKAGE_VERIFIED '));
 const stops=lines.map((l,i)=>({l,i})).filter(x=>/^(PRODUCTION_INIT_PACKAGE_NO_GO_QUOTA|PRODUCTION_INIT_PREFLIGHT_NO_GO_WORKER_(RESERVE|NO_DATA)|ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA)$/.test(x.l));
 const errors=lines.map((l,i)=>({l,i})).filter(x=>x.l==='##[error]Process completed with exit code 1.');
 if(packages.length!==1||!packages[0].l.includes('"revision":"'+revision+'"')||stops.length!==1||errors.length!==1||!(packages[0].i<stops[0].i&&stops[0].i<errors[0].i)||lines.some(l=>/PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_(UPLOAD_|DEPLOY_|STOP_NO_RETRY|RECOVERY_PIN|EXISTING_VERSION_VERIFIED)|^PRODUCTION_PUBLIC_ORDINARY_RESULT /.test(l)))bad();
 return true;
}
async function verifyPublicPrechangeResume({scope,currentRun,approval,permit,get,comment,body,fetcher,token}){
 const bad=()=>fail('PUBLIC_RESUME_EVIDENCE');
 const sr=await get('/actions/runs/'+scope.sourceRunId,'PUBLIC_RESUME_SOURCE');
 const push=sr?.event==='push';
 if(sr?.id!==scope.sourceRunId||sr.id===currentRun.id||sr.workflow_id!==ordinaryWorkflowId||sr.run_number!==scope.runNumber-1||sr.run_attempt!==1||sr.head_sha!==scope.revision||sr.head_branch!==(push?'production':'main')||(!push&&sr.event!=='workflow_dispatch')||![workflow,workflow+'@'+sr.head_branch,workflow+'@refs/heads/'+sr.head_branch].includes(sr.path)||sr.status!=='completed'||sr.conclusion!=='failure'||sr.actor?.id!==ownerId||sr.triggering_actor?.id!==ownerId||sr.repository?.id!==repositoryId||sr.repository?.full_name!==repo||sr.head_repository?.id!==repositoryId)bad();
 const old=await get('/issues/comments/'+scope.sourcePermitId,'PUBLIC_RESUME_SOURCE_PERMIT');
 if(!comment(old,scope.sourcePermitId))bad();
 const op=body(old),k=op?.kind,expectedKind=push?'zs-prod-public-push-nr-retain-permit-v1':'zs-prod-ordinary-public-nr-retain-resume-permit-v1';
 if(k!==expectedKind)bad();
 const fields=['revision','workflowId','targetHash','priorVersionHash','priorDeploymentHash','priorRevision','priorPackageDigest','assetDigest','activeNumber','versionCount','deploymentCount','priorTagPrefix'];
 if(!fields.every(key=>op[key]===scope[key])||op.runNumber!==sr.run_number||!pos(op.approvalRecord)||new Set([old.id,op.approvalRecord,approval.id,permit.id]).size!==4||!sha40(op.previousProductionRevision)||(op.previousProductionRevision===scope.revision)===push)bad();
 const sourceScope={...Object.fromEntries(fields.map(key=>[key,scope[key]])),previousProductionRevision:op.previousProductionRevision,runNumber:sr.run_number};
 if(push){
  if(op.nrRefreshTransition!=='retain'||![op.acceptanceRecord,op.stageRunId,op.stageJobId].every(pos)||!hex64(op.bundleDigest)||!hex64(op.liveScriptDigest))bad();
  Object.assign(sourceScope,{nrRefreshTransition:'retain',acceptanceRecord:op.acceptanceRecord,stageRunId:op.stageRunId,stageJobId:op.stageJobId,bundleDigest:op.bundleDigest,liveScriptDigest:op.liveScriptDigest});
 }else{
  if(![op.sourceRunId,op.sourceJobId,op.sourcePermitId].every(pos)||new Set([op.sourceRunId,op.sourceJobId,op.sourcePermitId]).size!==3||op.sourceRunId===sr.id||op.sourcePermitId===old.id)bad();
  Object.assign(sourceScope,{sourceRunId:op.sourceRunId,sourceJobId:op.sourceJobId,sourcePermitId:op.sourcePermitId});
 }
 if(!exactKeys(op,{kind:k,approvalRecord:op.approvalRecord,...sourceScope,validUntil:op.validUntil}))bad();
 const oa=await get('/issues/comments/'+op.approvalRecord,'PUBLIC_RESUME_SOURCE_APPROVAL');
 if(!comment(oa,op.approvalRecord))bad();
 const {validUntil}=op;
 if(!exactKeys(body(oa),{kind:k.replace(/-permit-v1$/,'-approval-v1'),...sourceScope}))bad();
 const times=[Date.parse(oa.created_at),Date.parse(old.created_at),Date.parse(sr.created_at),Date.parse(sr.updated_at),Date.parse(approval.created_at),Date.parse(permit.created_at),Date.parse(currentRun.created_at)];
 if(!times.every(Number.isFinite)||times.some((v,i)=>i>0&&v<times[i-1])||!Number.isFinite(Date.parse(validUntil))||new Date(Date.parse(validUntil)).toISOString()!==validUntil||Date.parse(validUntil)<=times[2]||Date.parse(validUntil)-times[1]>3600000)bad();
 const jobs=await get('/actions/runs/'+sr.id+'/attempts/1/jobs?per_page=100','PUBLIC_RESUME_SOURCE_JOBS');
 const expected=['offline','deploy_closed','deploy_production_candidate','prepare_line_menu','migrate_apac','reserve_initial_developer','publish_initial_surface'],failedName=push?'deploy_production_candidate':'deploy_closed';
 if(jobs?.total_count!==expected.length||!Array.isArray(jobs.jobs)||jobs.jobs.length!==expected.length||new Set(jobs.jobs.map(j=>j.id)).size!==expected.length||expected.some(name=>jobs.jobs.filter(j=>j.name===name).length!==1)||jobs.jobs.some(j=>j.run_id!==sr.id||j.head_sha!==scope.revision||j.run_attempt!==1||j.status!=='completed'||j.conclusion!==(j.name==='offline'?'success':j.name===failedName?'failure':'skipped')))bad();
 const job=jobs.jobs.find(j=>j.name===failedName);
 const step=push?'Separately approved public ordinary update (revalidate before execution)':'One approved normal deployment with exact pre/post witnesses';
 if(job.id!==scope.sourceJobId||!Array.isArray(job.steps)||job.steps.filter(s=>s.conclusion==='failure').length!==1||!job.steps.some(s=>s.name===step&&s.status==='completed'&&s.conclusion==='failure'))bad();
 const log=await readPublicPushStageLog({fetcher,token,jobId:job.id});
 if(log.requestedJobId!==job.id||!verifyPublicPrechangeStopLog(log.content,scope.revision))bad();
 if(push&&log.content.split(/\r?\n/).filter(l=>l.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,'').startsWith('PRODUCTION_NORMAL_EXECUTION_PHASE PRODUCTION_PUSH_ROUTE_SELECTED ')&&l.includes('"mode":"public-ordinary"')).length!==1)bad();
 return true;
}
// #789/#1078: report only names of failed predicates from the existing
// run response. No new read, no retry, no change to the accepted run shape.
function ordinaryRunMismatches(r,{runId,runNumber,rev}){
 const checks={
  id:r?.id===runId,workflow_id:r?.workflow_id===ordinaryWorkflowId,run_number:r?.run_number===runNumber,run_attempt:r?.run_attempt===1,
  head_sha:r?.head_sha===rev,head_branch:r?.head_branch==='main',event:r?.event==='workflow_dispatch',
  path:[workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r?.path),
  status:r?.status==='in_progress',conclusion:r?.conclusion===null,
  actor:r?.actor?.id===ownerId,triggering_actor:r?.triggering_actor?.id===ownerId,
  repository_id:r?.repository?.id===repositoryId,repository_name:r?.repository?.full_name===repo,head_repository_id:r?.head_repository?.id===repositoryId
 };
 return Object.keys(checks).filter(k=>!checks[k]);
}
async function publicOrdinaryAuthorization(options){return ordinaryAuthorizationFor(options,true)}
async function ordinaryAuthorization(options){return ordinaryAuthorizationFor(options,false)}
function v14MatchOperation(event){
 const inputs=event?.inputs??{},op=inputs.v14_match_operation;
 if(op===undefined||op==='none')return null;
 const allowed=['v14_match_operation','expected_sha','permit_record'];
 const disabled=['ordinary_public_update','ordinary_closed_update','entry_recovery','entry_public_update','initial_release_surface',
  'initial_release_line_cutover','initial_developer_reserve','apac_data_migration','initial_release_version_upload','initial_release_existing_version_deploy',
  'initial_release_line_menu_prepare','initial_release_line_menu_inspect'];
 if(!Object.hasOwn(connectedV14MatchKinds,op)||Object.entries(inputs).some(([k,v])=>
  !allowed.includes(k)&&!((k==='entry_menu_recovery'||k==='entry_line_catalog')&&v==='none')&&!(disabled.includes(k)&&v==='false')))fail('ENTRY_V14_MODE');
 return op;
}
async function connectedV14MatchAuthorization(options){
 const operation=v14MatchOperation(options?.event);
 if(!operation)fail('ENTRY_V14_MODE');
 return ordinaryAuthorizationFor(options,true,operation,true);
}
async function verifyV14MatchWorkflowGate(get,runId,revision){
 const name='app-native-business-production';
 const environment=await get('/environments/'+name,'ENTRY_V14_ENVIRONMENT');
 const branch=await get('/environments/'+name+'/deployment-branch-policies','ENTRY_V14_ENVIRONMENT_BRANCHES');
 const reviews=await get('/actions/runs/'+runId+'/approvals','ENTRY_V14_ENVIRONMENT_APPROVAL');
 const inventory=await get('/actions/runs/'+runId+'/jobs?per_page=100','ENTRY_V14_WORKFLOW_JOBS');
 const rules=environment?.protection_rules,gate=rules?.find?.(r=>r.type==='required_reviewers'),reviewer=gate?.reviewers?.[0];
 if(environment?.name!==name||!pos(environment.id)||environment.can_admins_bypass!==false||
  environment.deployment_branch_policy?.protected_branches!==false||environment.deployment_branch_policy?.custom_branch_policies!==true||
  !Array.isArray(rules)||rules.length!==2||rules.filter(r=>r.type==='branch_policy').length!==1||
  gate?.prevent_self_review!==false||gate.reviewers?.length!==1||reviewer?.type!=='User'||reviewer.reviewer?.id!==ownerId||reviewer.reviewer.login!==owner||
  branch?.total_count!==2||branch.branch_policies?.length!==2||branch.branch_policies.some(r=>r.type!=='branch')||
  !same(branch.branch_policies.map(r=>r.name).sort(),['main','production'])||
  !Array.isArray(reviews)||reviews.length!==1||reviews[0]?.state!=='approved'||reviews[0].user?.id!==ownerId||reviews[0].user.login!==owner||
  reviews[0].environments?.length!==1||reviews[0].environments[0]?.id!==environment.id||reviews[0].environments[0].name!==name)fail('ENTRY_V14_WORKFLOW_PROTECTION');
 const expected=['offline','deploy_closed','deploy_production_candidate','prepare_line_menu','migrate_apac','reserve_initial_developer','publish_initial_surface'];
 const jobs=inventory?.jobs;
 if(inventory?.total_count!==expected.length||!Array.isArray(jobs)||jobs.length!==expected.length||new Set(jobs.map(j=>j.name)).size!==expected.length||
  jobs.some(j=>!expected.includes(j.name)||j.run_id!==runId||j.run_attempt!==1||j.head_sha!==revision||
   (j.name==='deploy_closed'?(j.status!=='in_progress'||j.conclusion!==null):
    j.status!=='completed'||j.conclusion!==(j.name==='offline'?'success':'skipped'))))fail('ENTRY_V14_WORKFLOW_EXCLUSIVE');
}
function verifyV14MatchSourceLog(log,expected,{start,end,deploymentHash}){
 const prefix='PRODUCTION_NORMAL_EXECUTION_PHASE V14_MATCH_DEPLOY_AUTHORIZED ';
 const ackPrefix='PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_DEPLOY_ACK_NOT_FINAL ';
 const lines=log.split(/\r?\n/).map(line=>line.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,''));
 const intents=lines.filter(line=>line.startsWith(prefix)),acks=lines.filter(line=>line.startsWith(ackPrefix));
 if(intents.length!==1||acks.length>1||acks.length===1&&lines.indexOf(acks[0])<lines.indexOf(intents[0]))fail('ENTRY_V14_SOURCE_INTENT');
 let proof,ack;
 try{
  proof=entryLogJson(intents[0].slice(prefix.length));
  if(acks.length)ack=entryLogJson(acks[0].slice(ackPrefix.length));
 }catch{fail('ENTRY_V14_SOURCE_INTENT')}
 if(!exactKeys(proof,{...expected,intentAt:proof?.intentAt})||!Number.isSafeInteger(proof.intentAt)||proof.intentAt<start||proof.intentAt>end||
  acks.length===1&&!exactKeys(ack,{digest:deploymentHash}))fail('ENTRY_V14_SOURCE_INTENT');
 return proof.intentAt;
}
// Source log commitments for a separate #1121 rollback permit. No log grants authority.
// Source scope is deliberately flat and exact. An old permit is evidence
// only; it never grants new authority.
// Copy only fields already authenticated in the new owner scope. The old
// upload/resume records must carry precisely the same safety commitments;
// absence cannot be inferred from the current live catalog.
function retainedReleaseSafetyScope(scope){
 const keys=['participationLockSchemaRunId','participationLockSchemaJobId','participationLockSchemaDigest','parkingSchemaRunId','parkingSchemaJobId','parkingSchemaDigest','miniappLinkTransition',...Object.keys(rewards.fields(scope))];
 return Object.fromEntries(keys.filter(k=>Object.hasOwn(scope,k)).map(k=>[k,scope[k]]));
}
function retainResumeFields(p){
 const f={uploadRunId:p?.uploadRunId,uploadJobId:p?.uploadJobId,uploadApprovalId:p?.uploadApprovalId,uploadPermitId:p?.uploadPermitId,createdVersionHash:p?.createdVersionHash,sourcePackageDigest:p?.sourcePackageDigest,sourcePackageBytes:p?.sourcePackageBytes};
 if(![f.uploadRunId,f.uploadJobId,f.uploadApprovalId,f.uploadPermitId,f.sourcePackageBytes].every(pos)||f.uploadApprovalId===f.uploadPermitId||f.sourcePackageBytes>64*1024*1024||![f.createdVersionHash,f.sourcePackageDigest].every(hex64))fail('ENTRY_1121_RETAIN_RESUME_SCOPE');
 return f;
}
function verifyRetainResumeUploadLog(log,scope,{start,end}){
 const bad=()=>fail('ENTRY_1121_RETAIN_RESUME_LOG');
 if(typeof log!=='string'||Buffer.byteLength(log)>2*1024*1024||![start,end].every(Number.isSafeInteger)||end<start)bad();
 const lines=log.split(/\r?\n/).map(l=>l.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,''));
 const phases=n=>lines.map((l,i)=>({l,i})).filter(x=>x.l.startsWith('PRODUCTION_NORMAL_EXECUTION_PHASE '+n+' '));
 const one=n=>{const a=phases(n);if(a.length!==1)bad();try{return {i:a[0].i,v:entryLogJson(a[0].l.slice(('PRODUCTION_NORMAL_EXECUTION_PHASE '+n+' ').length))}}catch{bad()}};
 const pkg=one('PUBLIC_PACKAGE_VERIFIED'),intent=one('PUBLIC_UPLOAD_INTENT'),ack=one('PUBLIC_UPLOAD_ACK_NOT_FINAL'),stop=one('PUBLIC_STOP_NO_RETRY');
 // #74 stopped after a confirmed upload but before any deployment
 // intent: the later bounded read rejected its REST limit evidence. This
 // recovery exception is pinned to that one historical workflow/job and
 // committed package. No allowance is added to the live rate guard.
 const stop74=scope.uploadRunId===51258385351;
 if(stop74){
  if(scope.uploadJobId!==158335666731||scope.uploadApprovalId!==7980900811||scope.uploadPermitId!==7981039229||
   scope.applicationRevision!=='db4dd9053263263af72848e6697080649afa7bf3'||scope.activeNumber!==24||scope.versionCount!==23||scope.deploymentCount!==22||
   scope.priorVersionHash!=='bb938c54b6fe152a92fe5429899c860ccf802416f6739309f4b297e97a514eec'||
   scope.priorDeploymentHash!=='acd95ff84752a546f8659391ddb32a5335e6e229691d6e06da5d039f4a487e81'||
   scope.createdVersionHash!=='8ba572a7f7632c2e83717ebf640d9582945e5c6c6ef6896c42b2f716e9dc8fb1'||
   scope.sourcePackageDigest!=='90a99a377844a82f80fc61e3160a0a72eaf15864f781998c338a5470f030cb47'||scope.sourcePackageBytes!==9018201||
   scope.miniappLinkTransition!=='retain'||intent.v.intentAt!==1798004687259||
   !exactKeys(stop.v,{phase:'DEPLOY',mutationAttempts:1,retryAllowed:false})||
   !(pkg.i<intent.i&&intent.i<ack.i&&ack.i<stop.i)||
   lines.some(l=>/^PRODUCTION_NORMAL_EXECUTION_PHASE (?:PUBLIC_DEPLOY_|V16_ORDINARY_DEPLOY_AUTHORIZED|PUBLIC_EXISTING_VERSION_VERIFIED)|^PRODUCTION_1121_V16_RESULT /.test(l)))bad();
  const after=n=>phases(n).filter(x=>x.i>ack.i&&x.i<stop.i);
  const rates=after('MUTATION_RATE_SHAPE'),brackets=after('MUTATION_GLOBAL_BRACKET_VERIFIED'),d1=after('PUBLIC_D1_QUOTA_MEASURED'),worker=after('PUBLIC_WORKER_QUOTA_MEASURED'),reads=after('READ_RATE_UNMEASURED');
  const errors=lines.map((l,i)=>({l,i})).filter(x=>/^PRODUCTION_[A-Z0-9_]+_NO_GO_/.test(x.l));
  if(rates.length!==2||brackets.length!==2||d1.length!==1||worker.length!==1||reads.length!==5||
   errors.length!==1||errors[0].l!=='PRODUCTION_VERSION_RESET_NO_GO_REST_LIMIT_UNKNOWN'||
   !(rates[0].i<brackets[0].i&&brackets[0].i<rates[1].i&&rates[1].i<brackets[1].i&&brackets[1].i<d1[0].i&&d1[0].i<worker[0].i&&worker[0].i<reads.at(-1).i&&reads.at(-1).i<stop.i&&errors[0].i>reads.at(-1).i))bad();
  const read=(x,n)=>entryLogJson(x.l.slice(('PRODUCTION_NORMAL_EXECUTION_PHASE '+n+' ').length));
  let accepted;
  try{
   let v=rates[0].l.slice('PRODUCTION_NORMAL_EXECUTION_PHASE MUTATION_RATE_SHAPE '.length);
   if(v.startsWith('***')&&v.endsWith('***'))v=v.replace('"checks":[***','"checks":[{').replace('***]***','}]***');
   accepted=entryLogJson(v);
   const c=accepted?.checks?.[0];
   if(!exactKeys(accepted,{state:'service-only',policies:1,globalPresent:false,withinReserve:true,checks:accepted?.checks})||!Array.isArray(accepted.checks)||accepted.checks.length!==1||
    !exactKeys(c,{scope:'service',remaining:179999,resetSeconds:1,quota:180000,windowSeconds:300,requiredReserve:2,reasons:c?.reasons})||!same(c.reasons,[])||
    !exactKeys(read(rates[1],'MUTATION_RATE_SHAPE'),{state:'absent',policies:0})||
    brackets.some(x=>!exactKeys(read(x,'MUTATION_GLOBAL_BRACKET_VERIFIED'),{remaining:1199}))||
    !exactKeys(read(d1[0],'PUBLIC_D1_QUOTA_MEASURED'),{day:'2026-12-23',observedAt:'2026-12-23T05:45:01.336Z',rowsRead:145082,rowsWritten:358,readCeiling:3500000,writeCeiling:70000,readReserve:50000,writeReserve:2000,decision:'PASS'})||
    !exactKeys(read(worker[0],'PUBLIC_WORKER_QUOTA_MEASURED'),{day:'2026-12-23',observedAt:'2026-12-23T05:45:02.070Z',requests:416,ceiling:70000,reserve:1000,decision:'PASS'})||
    reads.some((x,i)=>!exactKeys(read(x,'READ_RATE_UNMEASURED'),{calls:[29,45,47,48,49][i],missing:5+i})))bad();
  }catch{bad()}
 }else{
 const rate=phases('MUTATION_RATE_SHAPE').filter(x=>x.i>ack.i&&x.i<stop.i),err=lines.map((l,i)=>({l,i})).filter(x=>x.l==='PRODUCTION_NORMAL_EXECUTION_NO_GO_REST_POLICY_RESERVE');
 // GitHub can capture stderr (NO_GO) before or after stdout (STOP).
 // Both terminal markers must follow the same post-upload rate observation.
 if(!(pkg.i<intent.i&&intent.i<ack.i&&ack.i<stop.i)||rate.length!==1||err.length!==1||err[0].i<=rate[0].i||
  lines.some(l=>/^PRODUCTION_NORMAL_EXECUTION_PHASE (?:PUBLIC_DEPLOY_|V16_ORDINARY_DEPLOY_AUTHORIZED|PUBLIC_EXISTING_VERSION_VERIFIED)|^PRODUCTION_1121_V16_RESULT /.test(l)))bad();
 // The runner's log masker replaces braces, including the single nested
 // check object. Accept only that exact structural mask, not arbitrary
 // replacement of redacted values or multiple/ambiguous objects.
 let rateData;
 try{
  let v=rate[0].l.slice('PRODUCTION_NORMAL_EXECUTION_PHASE MUTATION_RATE_SHAPE '.length);
  if(v.startsWith('***')&&v.endsWith('***'))v=v.replace('"checks":[***','"checks":[{').replace('***]***','}]***');
  rateData=entryLogJson(v);
 }catch{bad()}
 const check=rateData?.checks?.[0];
 if(!exactKeys(rateData,{state:'service-only',policies:1,globalPresent:false,withinReserve:false,reason:'policy-validation-failed',checks:rateData?.checks})||!Array.isArray(rateData.checks)||rateData.checks.length!==1||
  !exactKeys(check,{scope:'service',remaining:check?.remaining,resetSeconds:0,quota:check?.quota,windowSeconds:check?.windowSeconds,requiredReserve:2,reasons:check?.reasons})||
  ![check.remaining,check.quota,check.windowSeconds].every(Number.isSafeInteger)||check.remaining<2||check.remaining>check.quota||check.windowSeconds<=0||!same(check.reasons,['reset-not-positive']))bad();
 }
 const at=intent.v.intentAt;
 if(!exactKeys(pkg.v,{revision:scope.applicationRevision,packageDigest:scope.sourcePackageDigest,assetDigest:scope.assetDigest,bytes:scope.sourcePackageBytes})||
  !exactKeys(intent.v,{sourceVersionHash:scope.priorVersionHash,sourceDeploymentHash:scope.priorDeploymentHash,packageDigest:scope.sourcePackageDigest,assetDigest:scope.assetDigest,intentAt:at,activationAt:scope.activationAt,...rewards.fields(scope)})||
  !exactKeys(ack.v,{digest:scope.createdVersionHash})||!exactKeys(stop.v,{phase:stop74?'DEPLOY':'UPLOAD',mutationAttempts:1,retryAllowed:false})||
  !Number.isSafeInteger(at)||at<start||at>end||end-at>300000)bad();
 return Object.freeze({revision:scope.applicationRevision,activationAt:scope.activationAt,sourceVersionHash:scope.priorVersionHash,sourceDeploymentHash:scope.priorDeploymentHash,packageDigest:scope.sourcePackageDigest,assetDigest:scope.assetDigest,bytes:scope.sourcePackageBytes,createdVersionHash:scope.createdVersionHash,uploadIntentAt:at,endedAt:end,...(scope.miniappLinkTransition?{miniappLinkTransition:scope.miniappLinkTransition}:{}),...rewards.fields(scope)});
}
async function verifyRetainResumeSource({scope,get,comment,body,fetcher,token,approved,currentRun,immediate=false}){
 const f=retainResumeFields(scope),bad=()=>fail('ENTRY_1121_RETAIN_RESUME_SOURCE');
 if(f.uploadRunId===currentRun.id||f.sourcePackageDigest===scope.priorPackageDigest||f.createdVersionHash===scope.priorVersionHash)bad();
 const run=await get('/actions/runs/'+f.uploadRunId,'RETAIN_RESUME_RUN'),job=await get('/actions/jobs/'+f.uploadJobId,'RETAIN_RESUME_JOB');
 const start=Date.parse(job?.started_at),end=Date.parse(job?.completed_at),runStart=Date.parse(run?.created_at),runEnd=Date.parse(run?.updated_at);
 if(immediate&&run?.run_number!==currentRun.run_number-1)fail('ENTRY_1121_RETAIN_RESUME_INTERVENING_RUN');
 if(run?.id!==f.uploadRunId||run.workflow_id!==ordinaryWorkflowId||run.run_attempt!==1||!pos(run.run_number)||run.run_number>=currentRun.run_number||
  run.head_sha!==scope.applicationRevision||run.head_branch!=='main'||run.event!=='workflow_dispatch'||![workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(run.path)||run.status!=='completed'||run.conclusion!=='failure'||
  run.actor?.id!==ownerId||run.triggering_actor?.id!==ownerId||run.repository?.id!==repositoryId||run.head_repository?.id!==repositoryId||
  job?.id!==f.uploadJobId||job.run_id!==f.uploadRunId||job.run_attempt!==1||job.head_sha!==scope.applicationRevision||job.name!=='deploy_closed'||job.status!=='completed'||job.conclusion!=='failure'||
  ![start,end,runStart,runEnd,approved].every(Number.isSafeInteger)||!(runStart<=start&&start<=end&&end<=runEnd&&runEnd<=approved))bad();
 const a=await get('/issues/comments/'+f.uploadApprovalId,'RETAIN_RESUME_OLD_APPROVAL'),p=await get('/issues/comments/'+f.uploadPermitId,'RETAIN_RESUME_OLD_PERMIT');
 const old={revision:scope.applicationRevision,workflowId:ordinaryWorkflowId,runNumber:run.run_number,targetHash,applicationRevision:scope.applicationRevision,activationAt:scope.activationAt,
  priorVersionHash:scope.priorVersionHash,priorDeploymentHash:scope.priorDeploymentHash,priorRevision:scope.priorRevision,priorPackageDigest:scope.priorPackageDigest,assetDigest:scope.assetDigest,activeNumber:scope.activeNumber,versionCount:scope.versionCount,deploymentCount:scope.deploymentCount,priorTagPrefix:scope.priorTagPrefix,previousProductionRevision:scope.previousProductionRevision,...retainedReleaseSafetyScope(scope)};
 if(!comment(a,f.uploadApprovalId)||!comment(p,f.uploadPermitId)||!exactKeys(body(a),{kind:'zs-prod-v16-ordinary-retain-approval-v1',...old}))bad();
 const permit=body(p),expiry=Date.parse(permit.validUntil),aAt=Date.parse(a.created_at),pAt=Date.parse(p.created_at);
 if(!exactKeys(permit,{kind:'zs-prod-v16-ordinary-retain-permit-v1',approvalRecord:f.uploadApprovalId,...old,validUntil:permit.validUntil})||
  ![expiry,aAt,pAt].every(Number.isSafeInteger)||new Date(expiry).toISOString()!==permit.validUntil||!(aAt<=pAt&&pAt<=runStart&&start<expiry&&expiry-pAt<=3600000))bad();
 const log=await readPublicPushStageLog({fetcher,token,jobId:f.uploadJobId});
 if(log.requestedJobId!==f.uploadJobId)bad();
 const witness=verifyRetainResumeUploadLog(log.content,scope,{start,end});
 if(witness.uploadIntentAt>=expiry)bad();
 return witness;
}
function verifyRetainResumeDeployLog(log,expected,{start,end,deploymentHash,conclusion}){
 const bad=()=>fail('ENTRY_1121_RETAIN_RESUME_DEPLOY_LOG');
 if(typeof log!=='string'||Buffer.byteLength(log)>2*1024*1024||![start,end].every(Number.isSafeInteger)||end<start||!['success','failure'].includes(conclusion))bad();
 const lines=log.split(/\r?\n/).map(l=>l.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,''));
 const phase=(name,required=true)=>{
  const prefix='PRODUCTION_NORMAL_EXECUTION_PHASE '+name+' ',a=lines.map((l,i)=>({l,i})).filter(x=>x.l.startsWith(prefix));
  if(a.length>1||required&&a.length!==1)bad();if(!a.length)return null;
  try{return {i:a[0].i,v:entryLogJson(a[0].l.slice(prefix.length))}}catch{bad()}
 };
 const existing=phase('PUBLIC_EXISTING_VERSION_VERIFIED'),intent=phase('PUBLIC_DEPLOY_INTENT'),deploy=phase('V16_ORDINARY_DEPLOY_AUTHORIZED'),ack=phase('PUBLIC_DEPLOY_ACK_NOT_FINAL',false),stop=phase('PUBLIC_STOP_NO_RETRY',false),at=intent.v.intentAt;
 if(phase('PUBLIC_UPLOAD_INTENT',false)||phase('PUBLIC_UPLOAD_ACK_NOT_FINAL',false)||
  !exactKeys(existing.v,{versionHash:expected.createdVersionHash,packageDigest:expected.packageDigest,assetDigest:expected.assetDigest})||
  !exactKeys(intent.v,{sourceVersionHash:expected.sourceVersionHash,sourceDeploymentHash:expected.sourceDeploymentHash,packageDigest:expected.packageDigest,assetDigest:expected.assetDigest,intentAt:at,activationAt:expected.activationAt,...rewards.fields(expected)})||
  !exactKeys(deploy.v,{...expected,intentAt:deploy.v.intentAt})||!Number.isSafeInteger(deploy.v.intentAt)||deploy.v.intentAt<at||deploy.v.intentAt-at>15000||
  !Number.isSafeInteger(at)||at<start||deploy.v.intentAt>end||!(existing.i<intent.i&&intent.i<deploy.i)||
  ack&&(!exactKeys(ack.v,{digest:deploymentHash})||ack.i<=deploy.i)||
  conclusion==='success'&&(!ack||stop)||conclusion==='failure'&&(!stop||stop.i<=(ack??deploy).i||!exactKeys(stop.v,{phase:stop.v.phase,mutationAttempts:1,retryAllowed:false})||!['DEPLOY','FINAL_READBACK','HEALTH','FINAL_QUOTA'].includes(stop.v.phase)))bad();
 return Object.freeze({deployIntentAt:at});
}
function verify1121SourceLog(log,expected,{start,end,deploymentHash},retain1121=false){
 const bad=()=>fail('ENTRY_1121_SOURCE_INTENT');
 if(typeof log!=='string'||Buffer.byteLength(log)>2*1024*1024||![start,end].every(Number.isSafeInteger)||end<start)bad();
 const lines=log.split(/\r?\n/).map(l=>l.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,''));
 const phase=(name,required=true)=>{
  const prefix='PRODUCTION_NORMAL_EXECUTION_PHASE '+name+' ',found=lines.map((l,i)=>({l,i})).filter(x=>x.l.startsWith(prefix));
  if(found.length>1||required&&found.length!==1)bad();
  if(!found.length)return null;
  try{return {i:found[0].i,v:entryLogJson(found[0].l.slice(prefix.length))}}catch{bad()}
 };
 const upload=phase('PUBLIC_UPLOAD_INTENT'),ua=phase('PUBLIC_UPLOAD_ACK_NOT_FINAL'),deploy=phase(retain1121?'V16_ORDINARY_DEPLOY_AUTHORIZED':'V16_MATCH_DEPLOY_AUTHORIZED'),da=phase('PUBLIC_DEPLOY_ACK_NOT_FINAL',false);
 const intent=upload.v.intentAt,at=deploy.v.intentAt;
 if(!(upload.i<ua.i&&ua.i<deploy.i&&(!da||deploy.i<da.i))||
  !exactKeys(upload.v,{sourceVersionHash:expected.sourceVersionHash,sourceDeploymentHash:expected.sourceDeploymentHash,packageDigest:expected.packageDigest,assetDigest:expected.assetDigest,intentAt:intent,activationAt:expected.activationAt,...rewards.fields(expected)})||
  !exactKeys(ua.v,{digest:expected.createdVersionHash})||!exactKeys(deploy.v,{...expected,intentAt:at})||
  ![intent,at].every(Number.isSafeInteger)||intent<start||at<intent||at>end||!retain1121&&at+60000>=Date.parse(expected.activationAt)||
  da&&!exactKeys(da.v,{digest:deploymentHash}))bad();
 return Object.freeze({uploadIntentAt:intent,deployIntentAt:at});
}

function verifyRetained1121SourceLog(log,expected,{start,end,deploymentHash,conclusion}){
 const bad=()=>fail('ENTRY_1121_RETAINED_SOURCE_INTENT');
 if(typeof log!=='string'||Buffer.byteLength(log)>2*1024*1024||![start,end].every(Number.isSafeInteger)||end<start||!['success','failure'].includes(conclusion))bad();
 const lines=log.split(/\r?\n/).map(l=>l.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,''));
 const phase=(name,required=true)=>{
  const prefix='PRODUCTION_NORMAL_EXECUTION_PHASE '+name+' ',found=lines.map((l,i)=>({l,i})).filter(x=>x.l.startsWith(prefix));
  if(found.length>1||required&&found.length!==1)bad();
  if(!found.length)return null;
  try{return {i:found[0].i,v:entryLogJson(found[0].l.slice(prefix.length))}}catch{bad()}
 };
 const intent=phase('V16_RETAINED_DEPLOY_INTENT'),authorized=phase('V16_RETAINED_DEPLOY_AUTHORIZED'),ack=phase('V16_RETAINED_DEPLOY_ACK_NOT_FINAL',false),stop=phase('V16_RETAINED_STOP_NO_RETRY',false);
 const at=intent.v.intentAt;
 if(!exactKeys(intent.v,{createdVersionHash:expected.createdVersionHash,sourceDeploymentHash:expected.sourceDeploymentHash,auditRecord:expected.auditRecord,intentAt:at,activationAt:expected.activationAt})||
 !exactKeys(authorized.v,{...expected,intentAt:at})||!Number.isSafeInteger(at)||at<start||at>end||at+60000>=Date.parse(expected.activationAt)||intent.i>=authorized.i||
 ack&&(!exactKeys(ack.v,{digest:deploymentHash})||ack.i<=authorized.i)||
 conclusion==='success'&&(!ack||stop)||conclusion==='failure'&&(!stop||stop.i<=(ack??authorized).i||!exactKeys(stop.v,{phase:stop.v.phase,mutationAttempts:1,retryAllowed:false})||!['DEPLOY','FINAL_READBACK','HEALTH','FINAL_QUOTA'].includes(stop.v.phase))||
 ['PUBLIC_UPLOAD_INTENT','PUBLIC_UPLOAD_ACK_NOT_FINAL','PUBLIC_DEPLOY_INTENT','PUBLIC_DEPLOY_ACK_NOT_FINAL','V16_MATCH_DEPLOY_AUTHORIZED'].some(n=>phase(n,false)))bad();
 return Object.freeze({deployIntentAt:at});
}


 // This immutable owner record is an independent observation, not a new
 // mutation permit or an assertion that a provider failure has no effects.
 // The exact deployment ID hash and timestamp are subsequently rechecked
 // from the credentialed provider inventory before the rollback POST.
 async function verifyRetained1121LateWitness({get,comment,body,scope,sourceEndedAt,sourceRunEndedAt,approved}){
  const id=scope.lateWitnessId,c=await get('/issues/comments/'+id,'ENTRY_1121_RETAINED_LATE_WITNESS'),w=body(c);
  const deployedAt=Date.parse(w?.deployedAt),observedAt=Date.parse(w?.observedAt),recordedAt=Date.parse(c?.created_at);
  if(!comment(c,id)||scope.sourceConclusion!=='failure'||!exactKeys(w,{kind:'zs-prod-1121-v16-retained-late-observation-v1',
   sourceRunId:scope.sourceRunId,sourceJobId:scope.sourceJobId,sourceExecutionRevision:scope.sourceExecutionRevision,
   retainedApprovalId:scope.retainedApprovalId,retainedPermitId:scope.retainedPermitId,auditRecord:retained1121SourceFields().auditRecord,
   targetHash:scope.targetHash,versionHash:scope.sourceVersionHash,deploymentHash:scope.sourceDeploymentHash,
   deployedAt:w?.deployedAt,observedAt:w?.observedAt})||
   ![deployedAt,observedAt,recordedAt,sourceEndedAt,sourceRunEndedAt,approved].every(Number.isSafeInteger)||
   new Date(deployedAt).toISOString()!==w.deployedAt||new Date(observedAt).toISOString()!==w.observedAt||
   !(sourceEndedAt<deployedAt&&deployedAt<=observedAt&&sourceRunEndedAt<=observedAt&&observedAt<=recordedAt&&recordedAt<=approved))fail('ENTRY_1121_RETAINED_LATE_WITNESS');
  return Object.freeze({deploymentHash:w.deploymentHash,versionHash:w.versionHash,deployedAt,observedAt,recordedAt,approvedAt:approved,sourceEndedAt});
 }

async function offlineV14MatchAuthorization(options,operation){
 if(!Object.hasOwn(offlineV14MatchKinds,operation)||typeof options?.fetcher!=='function')fail('ENTRY_V14_OFFLINE_SCOPE');
 return ordinaryAuthorizationFor(options,true,operation);
}
// #1154: the catalog change is not accepted on the normal legacy path.
const participationLockWorkflow='.github/workflows/app-native-production-last-access-schema.yml';
const participationLockWorkflowId=442091881;
function verifyParticipationLockSchemaReleaseLog(log){
 const p=require('./app-native-production-participation-lock-schema.cjs').participationLockPlan();
 if(typeof log!=='string'||Buffer.byteLength(log)>2*1024*1024)fail('PARTICIPATION_LOCK_SCHEMA_LOG');
 const lines=log.split(/\r?\n/).map(l=>l.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,''));
 const prefix='PRODUCTION_PARTICIPATION_LOCK_SCHEMA_RESULT ';
 const result=lines.filter(l=>l.startsWith(prefix));
 const phases=lines.filter(l=>l.startsWith('PRODUCTION_PARTICIPATION_LOCK_SCHEMA_PHASE '));
 if(result.length!==1||phases.filter(l=>l.startsWith('PRODUCTION_PARTICIPATION_LOCK_SCHEMA_PHASE DDL_INTENT ')).length!==1||
  phases.some(l=>l.startsWith('PRODUCTION_PARTICIPATION_LOCK_SCHEMA_PHASE STOP ')))fail('PARTICIPATION_LOCK_SCHEMA_LOG');
 const d=entryLogJson(result[0].slice(prefix.length));
 if(!exactKeys(d,{state:'participation-lock-schema-verified',activeVersion:19,applicationRevision:'8d7ae6622c831c98bdd322ccdbbd55a1a1672c51',
  planDigest:p.digest,beforeDigest:p.beforeDigest,afterDigest:p.afterDigest,rowsRead:d?.rowsRead,rowsWritten:d?.rowsWritten,
  ddlBatches:1,defaultOff:true,existingPracticesAndAttendancesPreserved:true,bookmarkVerified:true,
  workerInvocations:0,deploymentPosts:0,retryAllowed:false,apiCalls:d?.apiCalls})||
  !Number.isSafeInteger(d.rowsRead)||d.rowsRead<0||d.rowsRead>49000||!Number.isSafeInteger(d.rowsWritten)||d.rowsWritten<0||d.rowsWritten>1999||
  !pos(d.apiCalls)||d.apiCalls>60)fail('PARTICIPATION_LOCK_SCHEMA_LOG');
 return p.afterDigest;
}
// #1154: reuse only the exact completed DB receipt across the approved
// release-check repair. Do not accept app, workflow, or schema changes.
const participationLockRepair=Object.freeze({
 revision:'91f4c9b56c940450ea66158085865af4da8cb3c5',runId:50292051683,jobId:155124657389,runNumber:77,
 files:Object.freeze(['scripts/app-native-production-normal-execution.cjs','tests/check-app-native-production-participation-lock-schema.cjs','docs/ACTIVE_TASK.md'])
});
function participationLockScopeMatches(p){
 // Read the same V19 pins that the completed, separately authorized DDL used.
 // Lazy import: the schema executor uses this module's rate-limit helpers.
 const w=participationLockRepair;
 const a=require('./app-native-production-receipt-schema-execution.cjs').lock.scopeFor(w.revision,w.runNumber);
 return p?.activeNumber===a.activeVersion&&p.priorRevision===a.activeRevision&&p.priorVersionHash===a.activeVersionHash&&
  p.priorDeploymentHash===a.activeDeploymentHash&&p.targetHash===a.targetHash&&p.participationLockSchemaDigest===a.afterDigest;
}
function participationLockRepairCompare(c,revision){
 const w=participationLockRepair;
 return sha40(revision)&&c?.status==='ahead'&&c.behind_by===0&&[1,2].includes(c.ahead_by)&&
  c.total_commits===c.ahead_by&&c.base_commit?.sha===w.revision&&c.merge_base_commit?.sha===w.revision&&
  Array.isArray(c.commits)&&c.commits.length===c.total_commits&&c.commits.at(-1)?.sha===revision&&
  Array.isArray(c.files)&&c.files.length===w.files.length&&w.files.every(name=>
   c.files.filter(f=>f.filename===name&&f.status==='modified'&&!f.previous_filename).length===1);
}
function participationLockRecoveryWitnessMatches(log,p){
 if(typeof log!=='string'||Buffer.byteLength(log)>2*1024*1024)return false;
 const prefix='PRODUCTION_PARTICIPATION_LOCK_SCHEMA_PHASE RECOVERY_POINT_VERIFIED ';
 const marks=log.split(/\r?\n/).map(l=>l.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,'')).filter(l=>l.startsWith(prefix));
 if(marks.length!==1)return false;
 let v;try{v=entryLogJson(marks[0].slice(prefix.length))}catch{return false}
 const w=participationLockRepair, a=require('./app-native-production-receipt-schema-execution.cjs').lock.scopeFor(w.revision,w.runNumber);
 return participationLockScopeMatches(p)&&v?.activeVersion===a.activeVersion&&v.activeRevision===a.activeRevision&&v.activeVersionHash===a.activeVersionHash&&
  v.activeDeploymentHash===a.activeDeploymentHash&&v.catalogDigest===a.beforeDigest&&v.planDigest===a.planDigest&&hex64(v.bookmarkDigest);
}
async function proveParticipationLockSchemaRelease({get,fetcher,token,scope,approved,runId}){
 const schemaRun=scope.participationLockSchemaRunId,schemaJob=scope.participationLockSchemaJobId;
 const releaseRevision=scope.sourceExecutionRevision??scope.revision;
 const fixedReceipt=schemaRun===participationLockRepair.runId&&schemaJob===participationLockRepair.jobId;
 const schemaRevision=fixedReceipt?participationLockRepair.revision:releaseRevision;
 if(fixedReceipt&&releaseRevision!==schemaRevision){
  if(!sha40(releaseRevision))fail('PARTICIPATION_LOCK_REPAIR_DIFF');
  const c=await get('/compare/'+schemaRevision+'...'+releaseRevision,'PARTICIPATION_LOCK_REPAIR_DIFF');
  if(!participationLockRepairCompare(c,releaseRevision))fail('PARTICIPATION_LOCK_REPAIR_DIFF');
 }
 const a=await get('/actions/runs/'+schemaRun,'PARTICIPATION_LOCK_SCHEMA_RUN');
 const b=await get('/actions/jobs/'+schemaJob,'PARTICIPATION_LOCK_SCHEMA_JOB');
 const start=Date.parse(a?.created_at),js=Date.parse(b?.started_at),je=Date.parse(b?.completed_at),end=Date.parse(a?.updated_at);
 if(a?.id!==schemaRun||schemaRun===runId||a.workflow_id!==participationLockWorkflowId||a.run_attempt!==1||(fixedReceipt&&a.run_number!==participationLockRepair.runNumber)||
  a.head_sha!==schemaRevision||a.head_branch!=='main'||a.event!=='workflow_dispatch'||![participationLockWorkflow,participationLockWorkflow+'@main',participationLockWorkflow+'@refs/heads/main'].includes(a.path)||
  a.status!=='completed'||a.conclusion!=='success'||a.actor?.id!==ownerId||a.triggering_actor?.id!==ownerId||a.repository?.id!==repositoryId||a.head_repository?.id!==repositoryId||
  b?.id!==schemaJob||b.run_id!==schemaRun||(b.run_attempt!==undefined&&b.run_attempt!==1)||b.name!=='prepare_participation_lock_schema'||
  b.head_sha!==schemaRevision||b.status!=='completed'||b.conclusion!=='success'||![start,js,je,end,approved].every(Number.isFinite)||!(start<=js&&js<=je&&je<=end&&end<=approved))
  fail('PARTICIPATION_LOCK_SCHEMA_EVIDENCE');
 const log=await readPublicPushStageLog({fetcher,token,jobId:schemaJob});
 if(log.requestedJobId!==schemaJob||verifyParticipationLockSchemaReleaseLog(log.content)!==scope.participationLockSchemaDigest||
  (fixedReceipt&&!participationLockRecoveryWitnessMatches(log.content,scope)))
  fail('PARTICIPATION_LOCK_SCHEMA_EVIDENCE');
}
// #1163: #77 was the migration, #68 was its first successful ordinary
// deployment. They are historical evidence only; neither authorizes a write.
const participationLockV20=Object.freeze({
 revision:'69c2e9a4440ca7ffc4bf0bf184baf47517d657b8',runId:50300805785,jobId:155155267708,runNumber:68,
 versionHash:'9092a9671d479e3d0cbaaaa629b46d08989f3ff5d1ed7cbb2815904f2bfce284',
 deploymentHash:'7ef304406e84540e314a1a3cc7c70c776f91949c30a7baedc1a40db7af866dc1',
 packageDigest:'c714698dc61e8403440ad3744d196e4dc56338c0ff477a74bbf5b05b12dfb152',
 assetDigest:'4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99',
 activationAt:'2026-12-16T15:00:00.000Z'
});
function participationLockContinuityMatches(p,operation){
 const w=participationLockRepair,v=participationLockV20;
 const old=require('./app-native-production-receipt-schema-execution.cjs').lock.scopeFor(w.revision,w.runNumber);
 return operation==='v16_ordinary'&&pos(p?.runNumber)&&p.runNumber>v.runNumber&&pos(p.activeNumber)&&p.activeNumber>=20&&
  p.participationLockSchemaRunId===w.runId&&p.participationLockSchemaJobId===w.jobId&&
  p.targetHash===old.targetHash&&p.participationLockSchemaDigest===old.afterDigest&&
  (p.activeNumber!==20||p.priorRevision===v.revision&&p.priorVersionHash===v.versionHash&&
   p.priorDeploymentHash===v.deploymentHash&&p.priorPackageDigest===v.packageDigest&&p.assetDigest===v.assetDigest);
}
function verifyParticipationLockV20Log(log,{start,end}){
 const w=participationLockRepair,v=participationLockV20;
 const old=require('./app-native-production-receipt-schema-execution.cjs').lock.scopeFor(w.revision,w.runNumber);
 const bad=()=>fail('PARTICIPATION_LOCK_V20_LOG');
 const expected={runId:v.runId,executionRevision:v.revision,applicationRevision:v.revision,
  sourceVersionHash:old.activeVersionHash,sourceDeploymentHash:old.activeDeploymentHash,
  createdVersionHash:v.versionHash,packageDigest:v.packageDigest,assetDigest:v.assetDigest,activationAt:v.activationAt};
 verify1121SourceLog(log,expected,{start,end,deploymentHash:v.deploymentHash},true);
 const lines=log.split(/\r?\n/).map(l=>l.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,''));
 const prefix='PRODUCTION_1121_V16_RESULT ',results=lines.filter(l=>l.startsWith(prefix));
 const ack=lines.findIndex(l=>l.startsWith('PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_DEPLOY_ACK_NOT_FINAL '));
 if(results.length!==1||ack<0||lines.indexOf(results[0])<=ack||lines.some(l=>l.startsWith('PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_STOP_NO_RETRY ')))bad();
 let r;try{r=entryLogJson(results[0].slice(prefix.length))}catch{bad()}
 const fields={state:'entry-1121-retain-update-verified',activeVersion:20,revision:v.revision,executionRevision:v.revision,sourceRevision:old.activeRevision,
  versionHash:v.versionHash,deploymentHash:v.deploymentHash,packageDigest:v.packageDigest,assetDigest:v.assetDigest,activationAt:v.activationAt,
  versionCount:19,deploymentCount:18,surfaceConfigurationVerified:true,schemaPreserved:true,healthVerified:true,nrRefreshEnabled:true,unauthenticatedRefused:true,
  cronConfigured:true,cronCount:3,versionUploads:1,deploymentPosts:1,configurationWrites:0,rowsWritten:0,retryAllowed:false};
 if(!r||Object.entries(fields).some(([k,value])=>r[k]!==value))bad();
 return true;
}
async function proveParticipationLockContinuity({get,fetcher,token,scope,approved,runId}){
 const w=participationLockRepair,v=participationLockV20;
 const old=require('./app-native-production-receipt-schema-execution.cjs').lock.scopeFor(w.revision,w.runNumber);
 // Preserve the original compare/fixed-DDL proof against the original app
 // release, not against an unrelated later HEAD. Live catalog + normal
 // prior-version and deployment checks still run before any mutation.
 await proveParticipationLockSchemaRelease({get,fetcher,token,approved,runId,scope:{
  revision:v.revision,activeNumber:old.activeVersion,priorRevision:old.activeRevision,
  priorVersionHash:old.activeVersionHash,priorDeploymentHash:old.activeDeploymentHash,targetHash:old.targetHash,
  participationLockSchemaRunId:w.runId,participationLockSchemaJobId:w.jobId,participationLockSchemaDigest:old.afterDigest}});
 const a=await get('/actions/runs/'+v.runId,'PARTICIPATION_LOCK_V20_RUN');
 const b=await get('/actions/jobs/'+v.jobId,'PARTICIPATION_LOCK_V20_JOB');
 const start=Date.parse(a?.created_at),js=Date.parse(b?.started_at),je=Date.parse(b?.completed_at),end=Date.parse(a?.updated_at);
 if(a?.id!==v.runId||a.id===runId||a.workflow_id!==ordinaryWorkflowId||a.run_number!==v.runNumber||a.run_attempt!==1||
  a.head_sha!==v.revision||a.head_branch!=='main'||a.event!=='workflow_dispatch'||![workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(a.path)||
  a.status!=='completed'||a.conclusion!=='success'||a.actor?.id!==ownerId||a.triggering_actor?.id!==ownerId||
  a.repository?.id!==repositoryId||a.repository?.full_name!==repo||a.head_repository?.id!==repositoryId||
  b?.id!==v.jobId||b.run_id!==v.runId||(b.run_attempt!==undefined&&b.run_attempt!==1)||b.name!=='deploy_closed'||
  b.head_sha!==v.revision||b.status!=='completed'||b.conclusion!=='success'||![start,js,je,end,approved].every(Number.isFinite)||
  !(start<=js&&js<=je&&je<=end&&end<=approved))fail('PARTICIPATION_LOCK_V20_EVIDENCE');
 const log=await readPublicPushStageLog({fetcher,token,jobId:v.jobId});
 if(log.requestedJobId!==v.jobId)fail('PARTICIPATION_LOCK_V20_EVIDENCE');
 verifyParticipationLockV20Log(log.content,{start:js,end:je});
}
// #1172: the completed schema receipt is evidence only. Existing lock
// evidence, exact current owner release approval, and all other gates remain.
const parkingReleaseCatalog=require('./app-native-production-parking-release-catalog.cjs');
function parkingReleaseScopeMatches(p,operation){
 const w=parkingReleaseCatalog.addition;
 const a=require('./app-native-production-receipt-schema-execution.cjs').parking.scopeFor(w.revision,w.runNumber);
 return ['v16_ordinary','v16_ordinary_rollback'].includes(operation)&&p?.activeNumber===a.activeVersion&&p.priorRevision===a.activeRevision&&
  p.priorVersionHash===a.activeVersionHash&&p.priorDeploymentHash===a.activeDeploymentHash&&p.targetHash===a.targetHash&&
  p.participationLockSchemaDigest===a.beforeDigest&&p.parkingSchemaDigest===a.afterDigest&&p.parkingSchemaRunId===w.runId&&p.parkingSchemaJobId===w.jobId;
}
// The first successful parking-capable deployment is historical evidence, not a permit.
// Verify it separately from the exact current owner permit and live schema/version.
const parkingV23=Object.freeze({
 revision:'ad998faa210267ba633f6c2b0c9ac0c9c4462c99',runId:50832573683,jobId:156885240645,runNumber:71,
 versionHash:'68111ca748e4467177ab5bbf7a948f2c7aa0f343bbef136fe53f2399878737fe',
 deploymentHash:'29a3d853a9ca1c74c5fa0ee0060dd24a02e78f900031f979c5c01777fc84e754',
 packageDigest:'224a2e57e8ec9be5b369ff419695a4c23fe37ae0dae06f6a4dbd2f098e57a806',
 assetDigest:'4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99',activationAt:'2026-12-16T15:00:00.000Z'
});
function parkingContinuityMatches(p,operation){
 const w=parkingReleaseCatalog.addition,v=parkingV23;
 const old=require('./app-native-production-receipt-schema-execution.cjs').parking.scopeFor(w.revision,w.runNumber);
 return ['v16_ordinary','v16_ordinary_rollback','v16_ordinary_resume'].includes(operation)&&pos(p?.runNumber)&&p.runNumber>v.runNumber&&pos(p.activeNumber)&&p.activeNumber>=23&&
  p.parkingSchemaRunId===w.runId&&p.parkingSchemaJobId===w.jobId&&p.targetHash===old.targetHash&&
  p.participationLockSchemaDigest===old.beforeDigest&&p.parkingSchemaDigest===old.afterDigest&&
  (p.activeNumber!==23||p.priorRevision===v.revision&&p.priorVersionHash===v.versionHash&&p.priorDeploymentHash===v.deploymentHash&&p.priorPackageDigest===v.packageDigest&&p.assetDigest===v.assetDigest);
}
function verifyParkingV23Log(log,{start,end}){
 const w=parkingReleaseCatalog.addition,v=parkingV23;
 const old=require('./app-native-production-receipt-schema-execution.cjs').parking.scopeFor(w.revision,w.runNumber);
 verify1121SourceLog(log,{runId:v.runId,executionRevision:v.revision,applicationRevision:v.revision,sourceVersionHash:old.activeVersionHash,sourceDeploymentHash:old.activeDeploymentHash,
  createdVersionHash:v.versionHash,packageDigest:v.packageDigest,assetDigest:v.assetDigest,activationAt:v.activationAt},{start,end,deploymentHash:v.deploymentHash},true);
 const lines=log.split(/\r?\n/).map(l=>l.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,''));
 const prefix='PRODUCTION_1121_V16_RESULT ',results=lines.filter(l=>l.startsWith(prefix)),ack=lines.findIndex(l=>l.startsWith('PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_DEPLOY_ACK_NOT_FINAL '));
 if(results.length!==1||ack<0||lines.indexOf(results[0])<=ack||lines.some(l=>l.startsWith('PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_STOP_NO_RETRY ')))fail('PARKING_V23_LOG');
 const r=entryLogJson(results[0].slice(prefix.length));
 const expected={state:'entry-1121-retain-update-verified',activeVersion:23,revision:v.revision,executionRevision:v.revision,sourceRevision:old.activeRevision,versionHash:v.versionHash,deploymentHash:v.deploymentHash,packageDigest:v.packageDigest,assetDigest:v.assetDigest,activationAt:v.activationAt,versionCount:22,deploymentCount:21,surfaceConfigurationVerified:true,schemaPreserved:true,healthVerified:true,nrRefreshEnabled:true,unauthenticatedRefused:true,cronConfigured:true,cronCount:3,versionUploads:1,deploymentPosts:1,configurationWrites:0,rowsWritten:0,retryAllowed:false};
 if(!r||Object.entries(expected).some(([k,value])=>r[k]!==value))fail('PARKING_V23_LOG');
 return true;
}
async function proveParkingContinuity({get,fetcher,token,scope,approved,runId}){
 // Original migration receipt must remain successful; then the first V23
 // ordinary deployment proves the adoption of that schema.
 await proveParkingReleaseSchema({get,fetcher,token,scope,approved,runId});
 const v=parkingV23,a=await get('/actions/runs/'+v.runId,'PARKING_V23_RUN'),b=await get('/actions/jobs/'+v.jobId,'PARKING_V23_JOB');
 const start=Date.parse(a?.created_at),js=Date.parse(b?.started_at),je=Date.parse(b?.completed_at),end=Date.parse(a?.updated_at);
 if(a?.id!==v.runId||a.id===runId||a.workflow_id!==ordinaryWorkflowId||a.run_number!==v.runNumber||a.run_attempt!==1||a.head_sha!==v.revision||
  a.head_branch!=='main'||a.event!=='workflow_dispatch'||![workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(a.path)||a.status!=='completed'||a.conclusion!=='success'||
  a.actor?.id!==ownerId||a.triggering_actor?.id!==ownerId||a.repository?.id!==repositoryId||a.head_repository?.id!==repositoryId||
  b?.id!==v.jobId||b.run_id!==v.runId||(b.run_attempt!==undefined&&b.run_attempt!==1)||b.name!=='deploy_closed'||b.head_sha!==v.revision||b.status!=='completed'||b.conclusion!=='success'||
  ![start,js,je,end,approved].every(Number.isFinite)||!(start<=js&&js<=je&&je<=end&&end<=approved))fail('PARKING_V23_EVIDENCE');
 const log=await readPublicPushStageLog({fetcher,token,jobId:v.jobId});
 if(log.requestedJobId!==v.jobId||verifyParkingV23Log(log.content,{start:js,end:je})!==true)fail('PARKING_V23_EVIDENCE');
}
function verifyParkingReleaseLog(log){
 const bad=()=>fail('PARKING_RELEASE_SCHEMA_LOG');
 if(typeof log!=='string'||Buffer.byteLength(log)>2*1024*1024)bad();
 const lines=log.split(/\r?\n/).map(l=>l.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,''));
 const indexes=p=>lines.flatMap((l,i)=>l.startsWith(p+' ')?[i]:[]);
 const prefix='PRODUCTION_PARKING_SCHEMA_PHASE ',result='PRODUCTION_PARKING_SCHEMA_RESULT';
 const order=[prefix+'RECOVERY_POINT_VERIFIED',prefix+'DDL_INTENT',prefix+'DDL_ACK_NOT_FINAL',result].map(indexes);
 if(order.some((a,i)=>a.length!==1||(i>0&&a[0]<=order[i-1][0]))||indexes(prefix+'STOP').length)bad();
 try{return parkingReleaseCatalog.verifyProductionParkingAdditionResult(entryLogJson(lines[order[3][0]].slice(result.length+1)))}catch{bad()}
}
async function proveParkingReleaseSchema({get,fetcher,token,scope,approved,runId}){
 const w=parkingReleaseCatalog.addition,currentFailure=()=>fail('PARKING_RELEASE_SCHEMA_EVIDENCE');
 const a=await get('/actions/runs/'+w.runId,'PARKING_RELEASE_SCHEMA_RUN');
 const b=await get('/actions/jobs/'+w.jobId,'PARKING_RELEASE_SCHEMA_JOB');
 const at=Date.parse(a?.created_at),js=Date.parse(b?.started_at),je=Date.parse(b?.completed_at),end=Date.parse(a?.updated_at);
 if(a?.id!==w.runId||w.runId===runId||a.workflow_id!==w.workflowId||a.run_number!==w.runNumber||a.run_attempt!==1||
  a.head_sha!==w.revision||a.head_branch!=='main'||a.event!=='workflow_dispatch'||![participationLockWorkflow,participationLockWorkflow+'@main',participationLockWorkflow+'@refs/heads/main'].includes(a.path)||
  a.status!=='completed'||a.conclusion!=='success'||a.actor?.id!==ownerId||a.triggering_actor?.id!==ownerId||a.repository?.id!==repositoryId||a.head_repository?.id!==repositoryId||
  b?.id!==w.jobId||b.run_id!==w.runId||(b.run_attempt!==undefined&&b.run_attempt!==1)||b.name!=='prepare_parking_schema'||b.head_sha!==w.revision||
  b.status!=='completed'||b.conclusion!=='success'||![at,js,je,end,approved].every(Number.isFinite)||!(at<=js&&js<=je&&je<=end&&end<=approved))currentFailure();
 const log=await readPublicPushStageLog({fetcher,token,jobId:w.jobId});
 if(log.requestedJobId!==w.jobId||verifyParkingReleaseLog(log.content)!==scope.parkingSchemaDigest)currentFailure();
}
function miniappLinkPermitScope(p,{publicMode,connected,operation,parkingContinuity,resumeApprovalId}={}){
 if(!Object.hasOwn(p,'miniappLinkTransition'))return undefined;
 const mode=p.miniappLinkTransition;
 const v4=require('./app-native-production-menu-v4-release-policy.cjs');
 if(v4.isV4Mode(mode))return v4.v4PermitScope(p,{publicMode,connected,operation,parkingContinuity,resumeApprovalId});
 if(!publicMode||!connected||!['v16_ordinary','v16_ordinary_rollback','v16_ordinary_resume'].includes(operation)||!parkingContinuity||
  !['enable','retain'].includes(mode)||!pos(p.activeNumber)||mode==='enable'&&p.activeNumber!==23||mode==='retain'&&p.activeNumber<24||
  resumeApprovalId!==undefined&&!(operation==='v16_ordinary_rollback'&&pos(resumeApprovalId)))fail('MINIAPP_LINK_PERMIT_SCOPE');
 if(operation==='v16_ordinary_resume'||resumeApprovalId!==undefined)retainResumeFields(p);
 return mode;
}
// The detailed retained Mini App rollback carries both original and resume
// commitments. Keep the historical 2 KiB cap for every other operation;
// for this exact rollback shape allow a bounded 3 KiB input before the
// unchanged exact-schema, owner, timestamp, provenance and permit checks.
function ordinaryOwnerCommentLength(body,publicMode,operation,connected){
 if(typeof body!=='string')return false;
 if(body.length<=2048)return true;
 if(body.length>3072||!publicMode||!connected||operation!=='v16_ordinary_rollback')return false;
 let p;try{p=JSON.parse(body)}catch{return false}
 return ['zs-prod-v16-ordinary-retain-rollback-approval-v1','zs-prod-v16-ordinary-retain-rollback-permit-v1'].includes(p?.kind)&&
  (['enable','retain'].includes(p.miniappLinkTransition)||p.miniappLinkTransition==='retain-a48'&&Object.keys(rewards.fields(p)).length>=2)&&pos(p.resumeApprovalId)&&pos(p.resumePermitId);
}
async function ordinaryAuthorizationFor({env,event,proveMain,fetcher=fetch,clock=Date.now,report=()=>{}}={},publicMode,v14Operation,connected=false){
 if(connected?v14MatchOperation(event)!==v14Operation:(v14MatchOperation(event)||entryPublicMode(event)||publicOrdinaryMode(event)!==publicMode))fail('ORDINARY_MODE');
 const rev=env?.GITHUB_SHA,runId=Number(env?.GITHUB_RUN_ID),runNumber=Number(env?.GITHUB_RUN_NUMBER),id=Number(event?.inputs?.permit_record);
 if(env?.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repositoryId)||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='deploy_closed'||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_ACTOR!==owner||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==rev||!sha40(rev)||env.ZS_APP_PROD_EXPECTED_SHA!==rev||event?.repository?.id!==repositoryId||event.sender?.id!==ownerId||event.sender.login!==owner||event.inputs?.expected_sha!==rev||(!publicMode&&event.inputs?.ordinary_closed_update!=='true')||!['main','refs/heads/main'].includes(event.ref)||!pos(id)||!pos(runId)||!pos(runNumber)||runNumber<=4||env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true'||env.ZS_APP_PROD_ZONE_SCOPE_CONFIRMED!=='true'||!/^\S{20,500}$/.test(env.GITHUB_TOKEN||'')||typeof proveMain!=='function')fail('ORDINARY_AUTHORIZATION');
 let original=null,approvalBody=null,pin=null,at=null,deadline=null,failed=false,started=false,rewardProbeEvidence=null;
 const get=(p,stage)=>ordinaryGithubEvidenceRead({fetcher,token:env.GITHUB_TOKEN,p,stage,report,stopOnLimit:publicMode});
 const comment=(c,n)=>c?.id===n&&c.issue_url==='https://api.github.com/repos/'+repo+'/issues/517'&&c.author_association==='OWNER'&&c.user?.id===ownerId&&c.user.login===owner&&c.user.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&ordinaryOwnerCommentLength(c.body,publicMode,v14Operation,connected);
 const body=c=>{try{return JSON.parse(c.body)}catch{fail('ORDINARY_PERMIT')}};
 const authorize=async()=>{
  at=null;if(failed)fail('ORDINARY_AUTHORIZATION_TERMINAL');
  try{
   if(await proveMain(rev)!==true)fail('MAIN_CHANGED');
   const c=await get('/issues/comments/'+id,'WRITE_PERMIT');if(!comment(c,id))fail('ORDINARY_PERMIT');
   const p=body(c);
   const approvalScope={revision:rev,workflowId:ordinaryWorkflowId,runNumber,targetHash,...(v14Operation?{applicationRevision:p?.applicationRevision}:{}),...(has1121Boundary(v14Operation)?{activationAt:p?.activationAt}:{}),priorVersionHash:p?.priorVersionHash,priorDeploymentHash:p?.priorDeploymentHash,priorRevision:p?.priorRevision};
   if(publicMode){
    // Bind every update to the approved current immutable version and
    // the independent production management ref. No initial-release permit.
    const fields={priorPackageDigest:p?.priorPackageDigest,assetDigest:p?.assetDigest,activeNumber:p?.activeNumber,versionCount:p?.versionCount,deploymentCount:p?.deploymentCount,priorTagPrefix:p?.priorTagPrefix,previousProductionRevision:p?.previousProductionRevision};
    if(!hex64(fields.priorPackageDigest)||!hex64(fields.assetDigest)||!pos(fields.activeNumber)||fields.activeNumber<9||fields.versionCount!==fields.activeNumber-1||fields.versionCount>=99||fields.deploymentCount!==fields.versionCount-1||fields.priorTagPrefix!==(v14Operation||p.kind==='zs-prod-ordinary-public-entry-retain-permit-v1'?'zs-entry-offline-':fields.activeNumber===9?'zs-apac-title-':'zs-public-update-')||!sha40(fields.previousProductionRevision)||(fields.previousProductionRevision===rev)!==(p.kind==='zs-prod-ordinary-public-nr-retain-resume-permit-v1'))fail('PUBLIC_PERMIT_SCOPE');
    Object.assign(approvalScope,fields);
    if(v14Operation==='v16_recover')Object.assign(approvalScope,retained1121SourceFields());
    if(is1121ResumeOperation(v14Operation))Object.assign(approvalScope,retainResumeFields(p));
    if(matchRollbackOperation(v14Operation)){
     const deployed={sourceRunId:p.sourceRunId,sourceJobId:p.sourceJobId,sourceConclusion:p.sourceConclusion,...(connected?{sourceExecutionRevision:p.sourceExecutionRevision}:{}),sourceVersionHash:p.sourceVersionHash,sourceDeploymentHash:p.sourceDeploymentHash,sourcePackageDigest:p.sourcePackageDigest};
     if(connected&&!sha40(deployed.sourceExecutionRevision)||!['success','failure'].includes(deployed.sourceConclusion)||!pos(deployed.sourceRunId)||!pos(deployed.sourceJobId)||deployed.sourceRunId===runId||![deployed.sourceVersionHash,deployed.sourceDeploymentHash,deployed.sourcePackageDigest].every(hex64)||
      deployed.sourceVersionHash===p.priorVersionHash||deployed.sourceDeploymentHash===p.priorDeploymentHash||deployed.sourcePackageDigest===p.priorPackageDigest)fail('ENTRY_V14_ROLLBACK_SCOPE');
     Object.assign(approvalScope,deployed);
     if(v14Operation==='v16_ordinary_rollback'&&p.resumeApprovalId!==undefined){
      const f=retainResumeFields(p);
      if(!pos(p.resumeApprovalId)||!pos(p.resumePermitId)||new Set([p.resumeApprovalId,p.resumePermitId,f.uploadApprovalId,f.uploadPermitId,id,p.approvalRecord]).size!==6||f.uploadRunId===p.sourceRunId||f.uploadJobId===p.sourceJobId||f.createdVersionHash!==p.sourceVersionHash||p.applicationRevision===p.sourceExecutionRevision)fail('ENTRY_1121_RETAIN_RESUME_ROLLBACK_SCOPE');
      Object.assign(approvalScope,f,{resumeApprovalId:p.resumeApprovalId,resumePermitId:p.resumePermitId});
     }
     if(v14Operation==='v16_rollback'&&p.kind==='zs-prod-1121-v16-retained-rollback-permit-v1'){
      const f=retained1121SourceFields();
      if(!pos(p.retainedApprovalId)||!pos(p.retainedPermitId)||new Set([p.retainedApprovalId,p.retainedPermitId,id,p.approvalRecord,f.sourceApprovalId,f.sourcePermitId]).size!==6||deployed.sourceRunId===f.sourceRunId||deployed.sourceJobId===f.sourceJobId||deployed.sourceVersionHash!==f.createdVersionHash||deployed.sourcePackageDigest!==f.sourcePackageDigest)fail('ENTRY_1121_RETAINED_ROLLBACK_SCOPE');
      Object.assign(approvalScope,{retainedApprovalId:p.retainedApprovalId,retainedPermitId:p.retainedPermitId});
      if(p.lateWitnessId!==undefined){
       if(!pos(p.lateWitnessId)||p.sourceConclusion!=='failure'||[id,p.approvalRecord,p.retainedApprovalId,p.retainedPermitId,f.sourceApprovalId,f.sourcePermitId,f.auditRecord].includes(p.lateWitnessId))fail('ENTRY_1121_RETAINED_LATE_WITNESS');
       approvalScope.lateWitnessId=p.lateWitnessId;
      }
     }
    }
    if(p.kind==='zs-prod-ordinary-public-nr-retain-v12-headroom-permit-v1')approvalScope.headroomApproval=p.headroomApproval;
    if(p.kind==='zs-prod-ordinary-public-nr-retain-resume-permit-v1'){
     const source={sourceRunId:p.sourceRunId,sourceJobId:p.sourceJobId,sourcePermitId:p.sourcePermitId};
     if(!Object.values(source).every(pos)||new Set(Object.values(source)).size!==3||source.sourceRunId===runId||source.sourcePermitId===id||source.sourcePermitId===p.approvalRecord)fail('PUBLIC_RESUME_SCOPE');
     Object.assign(approvalScope,source);
    }
   }
   const lockFields=['participationLockSchemaRunId','participationLockSchemaJobId','participationLockSchemaDigest'];
   const parkingContinuity=publicMode&&connected&&parkingContinuityMatches(p,v14Operation);
   const parkingScope=publicMode&&connected&&(parkingReleaseScopeMatches(p,v14Operation)||parkingContinuity);
   // Rollback of this exact successor restores V22 code, not the old
   // catalog. The existing separately approved rollback proof stays required.
   const lockContinuity=participationLockContinuityMatches(p,v14Operation)||
    (parkingScope&&['v16_ordinary_rollback','v16_ordinary_resume'].includes(v14Operation)&&participationLockContinuityMatches(p,'v16_ordinary'));
   if(lockFields.some(k=>Object.hasOwn(p,k))){
    if(!publicMode||!connected||!['v16_ordinary','v16_ordinary_rollback','v16_ordinary_resume'].includes(v14Operation)||approvalScope.resumeApprovalId!==undefined&&!(parkingContinuity&&p.miniappLinkTransition&&v14Operation==='v16_ordinary_rollback')||(!participationLockScopeMatches(p)&&!lockContinuity)||
      !pos(p.participationLockSchemaRunId)||!pos(p.participationLockSchemaJobId))
     fail('PARTICIPATION_LOCK_SCHEMA_SCOPE');
    for(const k of lockFields)approvalScope[k]=p[k];
   }
   const parkingFields=['parkingSchemaRunId','parkingSchemaJobId','parkingSchemaDigest'];
   if(parkingFields.some(k=>Object.hasOwn(p,k))){
    if(!parkingScope||!lockContinuity)fail('PARKING_RELEASE_SCHEMA_SCOPE');
    for(const k of parkingFields)approvalScope[k]=p[k];
   }
   const miniappTransition=miniappLinkPermitScope(p,{publicMode,connected,operation:v14Operation,parkingContinuity,resumeApprovalId:approvalScope.resumeApprovalId});
   if(miniappTransition!==undefined)approvalScope.miniappLinkTransition=miniappTransition;
   Object.assign(approvalScope,rewards.validate(p,{retained:publicMode&&connected,operation:v14Operation,parkingContinuity,miniappTransition}));
   const nrPurpose=publicMode?publicNrPurpose(p,approvalScope,v14Operation,connected):null;
   if(nrPurpose?.entryRetain&&((event.inputs.entry_line_catalog!==undefined&&event.inputs.entry_line_catalog!=='none')||(event.inputs.entry_recovery!==undefined&&event.inputs.entry_recovery!=='false')))fail('ENTRY_ORDINARY_MODE');
   const expected=publicMode?{kind:p.kind,approvalRecord:p?.approvalRecord,...approvalScope,validUntil:p?.validUntil}:ordinaryPermitExpected(p,approvalScope);
   if(!exactKeys(p,expected)||!pos(p.approvalRecord)||p.approvalRecord===id||!hex64(p.priorVersionHash)||!hex64(p.priorDeploymentHash)||!sha40(p.priorRevision)||p.priorRevision===rev||original!==null&&original!==c.body)fail('ORDINARY_PERMIT');
   const a=await get('/issues/comments/'+p.approvalRecord,'WRITE_APPROVAL'),r=await get('/actions/runs/'+runId,'WRITE_RUN');
   const expectedApproval=publicMode?{kind:nrPurpose.approval,...approvalScope}:ordinaryApprovalExpected(p,approvalScope);
   if(!comment(a,p.approvalRecord)||!exactKeys(body(a),expectedApproval)||approvalBody!==null&&approvalBody!==a.body)fail('ORDINARY_APPROVAL');
   const created=Date.parse(c.created_at),approved=Date.parse(a.created_at),runCreated=Date.parse(r?.created_at),now=clock(),until=Date.parse(p.validUntil);
   if(![created,approved,runCreated,now,until].every(Number.isFinite)||new Date(until).toISOString()!==p.validUntil||approved>created||created>runCreated||runCreated>now||until<=now||until-created>3600000)fail('ORDINARY_PERMIT_WINDOW');
   rewards.checkWindow(approvalScope,v14Operation,until,now);
   if(['v16_update','v16_recover'].includes(v14Operation)&&until>=Date.parse(approvalScope.activationAt))fail('ENTRY_1121_PERMIT_BOUNDARY');
   if(nrPurpose?.readPolicy&&(new Date(now).toISOString().slice(0,10)!=='2026-12-10'||until>v12HeadroomEnd||created<Date.parse('2026-12-10T16:17:26Z')))fail('PUBLIC_V12_HEADROOM_WINDOW');
   const mismatches=ordinaryRunMismatches(r,{runId,runNumber,rev});
   if(mismatches.length){
    const status=['queued','in_progress','completed','waiting','requested','pending'].includes(r?.status)?r.status:r?.status===undefined?'missing':'other';
    const conclusion=r?.conclusion===null?'null':r?.conclusion===undefined?'missing':r.conclusion===''?'empty':['success','failure','cancelled','skipped','neutral','timed_out','action_required','stale','startup_failure'].includes(r.conclusion)?r.conclusion:'other';
    report('ORDINARY_RUN_MISMATCH',{fields:mismatches,status,conclusion});fail('ORDINARY_RUN');
   }
   if(publicMode){const prod=await get('/branches/production','PUBLIC_PRODUCTION_REF');if(prod?.commit?.sha!==p.previousProductionRevision||(nrPurpose?.prechangeResume||nrPurpose?.recovery53||nrPurpose?.entryRetain)&&prod.protected!==true)fail('PUBLIC_PRODUCTION_CHANGED');}
   if(connected&&!pin)await verifyV14MatchWorkflowGate(get,runId,rev);
   if(!pin&&approvalScope.participationLockSchemaDigest)await (lockContinuity?proveParticipationLockContinuity:proveParticipationLockSchemaRelease)({get,fetcher,token:env.GITHUB_TOKEN,scope:approvalScope,approved,runId});
   if(!pin&&approvalScope.parkingSchemaDigest)await (parkingContinuity?proveParkingContinuity:proveParkingReleaseSchema)({get,fetcher,token:env.GITHUB_TOKEN,scope:approvalScope,approved,runId});
   const v4=require('./app-native-production-menu-v4-release-policy.cjs');
   if(!pin&&v4.isV4Mode(approvalScope.miniappLinkTransition)){
    const x=v4.registration,rr=await get('/actions/runs/'+x.run,'V4_REGISTRATION_RUN'),jj=await get('/actions/jobs/'+x.job,'V4_REGISTRATION_JOB'),cc=await get('/issues/comments/'+x.record,'V4_REGISTRATION_RECORD');
    const log=await readPublicPushStageLog({fetcher,token:env.GITHUB_TOKEN,jobId:x.job});
    if(log.requestedJobId!==x.job||v4.verifyRegistration({run:rr,job:jj,record:cc,log:log.content,approved})!==true)fail('V4_REGISTRATION_EVIDENCE');
   }
   if(!pin&&approvalScope.practiceRewardsTransition==='enable'&&!matchRollbackOperation(v14Operation)){
    const f=approvalScope,pr=await get('/actions/runs/'+f.practiceRewardsProbeRunId,'PRACTICE_REWARDS_PROBE_RUN'),pj=await get('/actions/jobs/'+f.practiceRewardsProbeJobId,'PRACTICE_REWARDS_PROBE_JOB');
    const ps=Date.parse(pr?.created_at),js=Date.parse(pj?.started_at),je=Date.parse(pj?.completed_at),pe=Date.parse(pr?.updated_at);
    if(pr?.id!==f.practiceRewardsProbeRunId||pr.id===runId||pr.workflow_id!==ordinaryWorkflowId||pr.run_attempt!==1||pr.run_number>=runNumber||pr.head_sha!==f.applicationRevision||pr.head_branch!=='main'||pr.event!=='workflow_dispatch'||![workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(pr.path)||pr.status!=='completed'||pr.conclusion!=='success'||pr.actor?.id!==ownerId||pr.triggering_actor?.id!==ownerId||pr.repository?.id!==repositoryId||pr.head_repository?.id!==repositoryId||pj?.id!==f.practiceRewardsProbeJobId||pj.run_id!==pr.id||pj.run_attempt!==1||pj.name!=='deploy_closed'||pj.head_sha!==f.applicationRevision||pj.status!=='completed'||pj.conclusion!=='success'||![ps,js,je,pe,approved].every(Number.isSafeInteger)||!(ps<=js&&js<=je&&je<=pe&&pe<=approved&&approved-pe<=86400000))fail('PRACTICE_REWARDS_PROBE_EVIDENCE');
    const log=await readPublicPushStageLog({fetcher,token:env.GITHUB_TOKEN,jobId:pj.id}),prefix='PRODUCTION_PRACTICE_REWARDS_PROBE_RESULT ';
    const lines=log.content.split(/\r?\n/).map(l=>l.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,'')),results=lines.filter(l=>l.startsWith(prefix));
    if(log.requestedJobId!==pj.id||results.length!==1||lines.filter(l=>l.startsWith('PRODUCTION_NORMAL_EXECUTION_PHASE PRACTICE_REWARDS_PROBE_INTENT ')).length!==1||lines.some(l=>/^PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_(?:UPLOAD|DEPLOY)_INTENT |^PRODUCTION_1121_V16_RESULT /.test(l)))fail('PRACTICE_REWARDS_PROBE_EVIDENCE');
    rewardProbeEvidence=rewards.verifyProbeReceipt(entryLogJson(results[0].slice(prefix.length)),{...f,revision:f.applicationRevision});
   }
   if(!pin&&v4.isA48Mode(approvalScope.miniappLinkTransition)){
    const x=v4.a48Registration,rr=await get('/actions/runs/'+x.run,'A48_REGISTRATION_RUN'),jj=await get('/actions/jobs/'+x.job,'A48_REGISTRATION_JOB'),cc=await get('/issues/comments/'+x.record,'A48_REGISTRATION_RECORD');
    const log=await readPublicPushStageLog({fetcher,token:env.GITHUB_TOKEN,jobId:x.job});
    if(log.requestedJobId!==x.job||v4.verifyA48Registration({run:rr,job:jj,record:cc,log:log.content,approved})!==true)fail('A48_REGISTRATION_EVIDENCE');
   }
   if(v14Operation==='v16_recover'&&!pin)await verifyRetained1121Source({get,comment,body,fetcher,token:env.GITHUB_TOKEN,approved,runNumber});
   let sourceStartedAt=null,sourceIntentAt=null,sourceEndedAt=null,sourceUploadIntentAt=null,lateWitness,lateSourceRunEndedAt,retainResumeWitness;
   if(is1121ResumeOperation(v14Operation)&&!pin){
    if([approvalScope.uploadApprovalId,approvalScope.uploadPermitId].some(x=>x===id||x===p.approvalRecord))fail('ENTRY_1121_RETAIN_RESUME_SOURCE');
    // The same production workflow counts dispatches and production pushes.
    // Never resume an older source after any intervening run, even if the
    // candidate is still inactive: a prior deploy result may be unknown.
    retainResumeWitness=await verifyRetainResumeSource({scope:approvalScope,get,comment,body,fetcher,token:env.GITHUB_TOKEN,approved,currentRun:r,immediate:true});
   }
   if(matchRollbackOperation(v14Operation)&&!pin){
    const source=await get('/actions/runs/'+p.sourceRunId,'ENTRY_V14_ROLLBACK_SOURCE');
    const job=await get('/actions/jobs/'+p.sourceJobId,'ENTRY_V14_ROLLBACK_JOB');
    const ended=Date.parse(job?.completed_at),sourceRevision=connected?p.sourceExecutionRevision:rev;
    if(source?.id!==p.sourceRunId||source.workflow_id!==ordinaryWorkflowId||source.run_attempt!==1||!pos(source.run_number)||source.run_number>=runNumber||
     source.head_sha!==sourceRevision||source.head_branch!=='main'||source.event!=='workflow_dispatch'||![workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(source.path)||
     source.status!=='completed'||source.conclusion!==p.sourceConclusion||source.actor?.id!==ownerId||source.triggering_actor?.id!==ownerId||
     source.repository?.id!==repositoryId||source.repository?.full_name!==repo||source.head_repository?.id!==repositoryId||
     job?.id!==p.sourceJobId||job.run_id!==p.sourceRunId||(job.run_attempt!==undefined&&job.run_attempt!==1)||job.name!=='deploy_closed'||
     job.head_sha!==sourceRevision||job.status!=='completed'||job.conclusion!==p.sourceConclusion||
     !Number.isFinite(ended)||ended>approved)fail('ENTRY_V14_ROLLBACK_SOURCE');
    if(connected){
     const startedAt=Date.parse(job.started_at),runStartedAt=Date.parse(source.created_at),runEndedAt=Date.parse(source.updated_at);
     if(![startedAt,runStartedAt,runEndedAt].every(Number.isFinite)||startedAt<runStartedAt||ended<startedAt||runEndedAt<ended||runEndedAt>approved)fail('ENTRY_V14_ROLLBACK_SOURCE');
     const log=await readPublicPushStageLog({fetcher,token:env.GITHUB_TOKEN,jobId:p.sourceJobId});
     if(log.requestedJobId!==p.sourceJobId)fail('ENTRY_V14_ROLLBACK_SOURCE');
     const scope={runId:p.sourceRunId,executionRevision:sourceRevision,applicationRevision:p.applicationRevision,
      sourceVersionHash:p.priorVersionHash,sourceDeploymentHash:p.priorDeploymentHash,createdVersionHash:p.sourceVersionHash,
      packageDigest:p.sourcePackageDigest,assetDigest:p.assetDigest};
     if(approvalScope.retainedApprovalId!==undefined){
      const f=retained1121SourceFields(),sa=await get('/issues/comments/'+p.retainedApprovalId,'ENTRY_1121_RETAINED_ROLLBACK_APPROVAL'),sp=await get('/issues/comments/'+p.retainedPermitId,'ENTRY_1121_RETAINED_ROLLBACK_PERMIT');
      const priorScope={revision:sourceRevision,workflowId:ordinaryWorkflowId,runNumber:source.run_number,targetHash,activationAt:p.activationAt,...fixed1121Pins,...f};
      if(!comment(sa,p.retainedApprovalId)||!comment(sp,p.retainedPermitId)||!exactKeys(body(sa),{kind:'zs-prod-1121-v16-retained-approval-v1',...priorScope}))fail('ENTRY_1121_RETAINED_ROLLBACK_APPROVAL');
      const priorPermit=body(sp),expiry=Date.parse(priorPermit.validUntil),saAt=Date.parse(sa.created_at),spAt=Date.parse(sp.created_at);
      if(!exactKeys(priorPermit,{kind:'zs-prod-1121-v16-retained-permit-v1',approvalRecord:p.retainedApprovalId,...priorScope,validUntil:priorPermit.validUntil})||
       ![expiry,saAt,spAt].every(Number.isFinite)||new Date(expiry).toISOString()!==priorPermit.validUntil||!(saAt<=spAt&&spAt<=runStartedAt&&expiry>startedAt&&expiry-spAt<=3600000&&expiry<Date.parse(p.activationAt)))fail('ENTRY_1121_RETAINED_ROLLBACK_PERMIT');
      await verifyRetained1121Source({get,comment,body,fetcher,token:env.GITHUB_TOKEN,approved:saAt,runNumber:source.run_number});
      const proof=verifyRetained1121SourceLog(log.content,{...scope,activationAt:p.activationAt,auditRecord:f.auditRecord,approvalId:p.retainedApprovalId,permitId:p.retainedPermitId},{start:startedAt,end:ended,deploymentHash:p.sourceDeploymentHash,conclusion:p.sourceConclusion});
      if(proof.deployIntentAt>=expiry)fail('ENTRY_1121_RETAINED_ROLLBACK_PERMIT');
      sourceIntentAt=proof.deployIntentAt;
      if(approvalScope.lateWitnessId!==undefined){
       lateSourceRunEndedAt=runEndedAt;
       lateWitness=await verifyRetained1121LateWitness({get,comment,body,scope:approvalScope,sourceEndedAt:ended,sourceRunEndedAt:runEndedAt,approved});
      }
     }else if(approvalScope.resumeApprovalId!==undefined){
      const f=retainResumeFields(approvalScope),sa=await get('/issues/comments/'+p.resumeApprovalId,'RETAIN_RESUME_ROLLBACK_APPROVAL'),sp=await get('/issues/comments/'+p.resumePermitId,'RETAIN_RESUME_ROLLBACK_PERMIT');
      const priorScope={revision:sourceRevision,workflowId:ordinaryWorkflowId,runNumber:source.run_number,targetHash,applicationRevision:p.applicationRevision,activationAt:p.activationAt,priorVersionHash:p.priorVersionHash,priorDeploymentHash:p.priorDeploymentHash,priorRevision:p.priorRevision,priorPackageDigest:p.priorPackageDigest,assetDigest:p.assetDigest,activeNumber:p.activeNumber,versionCount:p.versionCount,deploymentCount:p.deploymentCount,priorTagPrefix:p.priorTagPrefix,previousProductionRevision:p.previousProductionRevision,...f,...retainedReleaseSafetyScope(approvalScope)};
      if(!comment(sa,p.resumeApprovalId)||!comment(sp,p.resumePermitId)||!exactKeys(body(sa),{kind:'zs-prod-v16-ordinary-resume-approval-v1',...priorScope}))fail('ENTRY_1121_RETAIN_RESUME_ROLLBACK_APPROVAL');
      const pp=body(sp),expiry=Date.parse(pp.validUntil),saAt=Date.parse(sa.created_at),spAt=Date.parse(sp.created_at);
      if(!exactKeys(pp,{kind:'zs-prod-v16-ordinary-resume-permit-v1',approvalRecord:p.resumeApprovalId,...priorScope,validUntil:pp.validUntil})||![expiry,saAt,spAt].every(Number.isSafeInteger)||new Date(expiry).toISOString()!==pp.validUntil||!(saAt<=spAt&&spAt<=runStartedAt&&startedAt<expiry&&expiry-spAt<=3600000))fail('ENTRY_1121_RETAIN_RESUME_ROLLBACK_PERMIT');
      retainResumeWitness=await verifyRetainResumeSource({scope:priorScope,get,comment,body,fetcher,token:env.GITHUB_TOKEN,approved:saAt,currentRun:source});
      const proof=verifyRetainResumeDeployLog(log.content,{...scope,activationAt:p.activationAt,...rewards.fields(approvalScope)},{start:startedAt,end:ended,deploymentHash:p.sourceDeploymentHash,conclusion:p.sourceConclusion});
      if(proof.deployIntentAt>=expiry)fail('ENTRY_1121_RETAIN_RESUME_ROLLBACK_PERMIT');
      sourceIntentAt=proof.deployIntentAt;sourceUploadIntentAt=retainResumeWitness.uploadIntentAt;
     }else if(has1121Boundary(v14Operation)){
      const proof=verify1121SourceLog(log.content,{...scope,activationAt:p.activationAt,...rewards.fields(approvalScope)},{start:startedAt,end:ended,deploymentHash:p.sourceDeploymentHash},is1121RetainOperation(v14Operation));
      sourceIntentAt=proof.deployIntentAt;sourceUploadIntentAt=proof.uploadIntentAt;
     }else sourceIntentAt=verifyV14MatchSourceLog(log.content,scope,{start:startedAt,end:ended,deploymentHash:p.sourceDeploymentHash});
     sourceStartedAt=startedAt;sourceEndedAt=ended;
    }
   }
   if(pin?.lateWitness){
    const witness=await verifyRetained1121LateWitness({get,comment,body,scope:approvalScope,sourceEndedAt:pin.sourceEndedAt,sourceRunEndedAt:pin.lateSourceRunEndedAt,approved});
    if(!exactKeys(witness,pin.lateWitness))fail('ENTRY_1121_RETAINED_LATE_WITNESS');
   }
   if(nrPurpose?.prechangeResume&&!pin)await verifyPublicPrechangeResume({scope:approvalScope,currentRun:r,approval:a,permit:c,get,comment,body,fetcher,token:env.GITHUB_TOKEN});
   if(nrPurpose?.recovery53&&!pin)await verifyPublicRecovery53Evidence({scope:approvalScope,currentRun:r,approval:a,permit:c,get,comment,body,fetcher,token:env.GITHUB_TOKEN});
    if(nrPurpose?.recovery&&!nrPurpose.recovery53&&!pin){
    const e=await get('/issues/comments/7570500871','PUBLIC_RECOVERY_EVIDENCE'),policy=await get('/issues/comments/7570638126','PUBLIC_RECOVERY_POLICY');
    const source=await get('/actions/runs/48438191997','PUBLIC_RECOVERY_SOURCE'),jobs=await get('/actions/runs/48438191997/attempts/1/jobs?per_page=100','PUBLIC_RECOVERY_JOBS');
    if(!comment(e,7570500871)||e.created_at!=='2026-12-10T00:26:42Z'||![nrRecovery47.revision,nrRecovery47.versionHash,nrRecovery47.packageDigest,nrRecovery47.assetDigest,'bytes7577172','approval7570265382/permit7570268580','PUBLIC_STOP_NO_RETRY phase CREATED_READBACK mutationAttempts1 retryAllowed=false','PUBLIC_DEPLOY_INTENT/ACKなし'].every(m=>e.body.includes(m))||
     !comment(policy,7570638126)||policy.created_at!=='2026-12-10T00:33:30Z'||!policy.body.includes('アップロード済みVersion 11を再利用する復旧方針を承認します。')||Date.parse(policy.created_at)>approved||
     source?.id!==48438191997||source.workflow_id!==ordinaryWorkflowId||source.run_number!==47||source.run_attempt!==1||source.head_sha!==nrRecovery47.revision||source.head_branch!=='main'||source.event!=='workflow_dispatch'||![workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(source.path)||source.status!=='completed'||source.conclusion!=='failure'||source.actor?.id!==ownerId||source.triggering_actor?.id!==ownerId||source.repository?.id!==repositoryId||source.repository?.full_name!==repo||source.head_repository?.id!==repositoryId||!Number.isFinite(Date.parse(source.updated_at))||Date.parse(source.updated_at)>Date.parse(e.created_at)||
     jobs?.total_count!==nrRecovery47Jobs.length||!Array.isArray(jobs.jobs)||jobs.jobs.length!==nrRecovery47Jobs.length||new Set(jobs.jobs.map(j=>j.id)).size!==nrRecovery47Jobs.length||nrRecovery47Jobs.some(([id,name,conclusion])=>!jobs.jobs.some(j=>j.id===id&&j.name===name&&j.conclusion===conclusion&&j.status==='completed'&&j.run_id===source.id&&j.head_sha===source.head_sha&&(j.run_attempt===undefined||j.run_attempt===1))))fail('PUBLIC_RECOVERY_SOURCE');
   }
   if(!publicMode&&!pin&&isUnknownPermit(p)){
    const policy=await get('/issues/comments/'+unknownQuotaPolicy.riskRecord,'UNKNOWN_POLICY'),evidence=await get('/issues/comments/'+unknownQuotaPolicy.evidenceRecord,'UNKNOWN_EVIDENCE'),diagnostic=await get('/actions/runs/'+unknownQuotaPolicy.diagnosticRun,'UNKNOWN_DIAGNOSTIC');
    const evidenceAt=Date.parse(evidence?.created_at),policyAt=Date.parse(policy?.created_at),diagnosticEnd=Date.parse(diagnostic?.updated_at);
    if(!comment(policy,unknownQuotaPolicy.riskRecord)||!policy.body.includes('利用量の上界に関しては証明できない場合でもその旨をユーザーの報告することで、承認をもとに後続を実施可とする認識です。')||evidence?.id!==unknownQuotaPolicy.evidenceRecord||evidence.issue_url!=='https://api.github.com/repos/'+repo+'/issues/981'||evidence.author_association!=='OWNER'||evidence.user?.id!==ownerId||evidence.created_at!==evidence.updated_at||evidence.minimized===true||typeof evidence.body!=='string'||!evidence.body.includes('D1 NO_DATA 11:35:44.359 / Worker NO_DATA 11:35:44.704')||!evidence.body.includes('SQL0・配備/公開0')||diagnostic?.id!==unknownQuotaPolicy.diagnosticRun||diagnostic.workflow_id!==443544390||diagnostic.run_number!==6||diagnostic.run_attempt!==1||diagnostic.head_sha!=='9a9243bc1a4d5a6d98ac9112f9c05edb8fa70f88'||diagnostic.head_branch!=='main'||diagnostic.event!=='workflow_dispatch'||diagnostic.status!=='completed'||diagnostic.conclusion!=='success'||diagnostic.actor?.id!==ownerId||diagnostic.triggering_actor?.id!==ownerId||diagnostic.repository?.id!==repositoryId||diagnostic.head_repository?.id!==repositoryId||![diagnosticEnd,evidenceAt,policyAt].every(Number.isFinite)||diagnosticEnd>evidenceAt||evidenceAt>policyAt||policyAt>approved)fail('UNKNOWN_QUOTA_POLICY');
   }
   if(await proveMain(rev)!==true||clock()>=until)fail('MAIN_CHANGED');
   original=c.body;approvalBody=a.body;deadline=until;at=clock();
   if(!pin)pin=Object.freeze({priorRevision:p.priorRevision,priorVersionHash:p.priorVersionHash,priorDeploymentHash:p.priorDeploymentHash,revision:rev,runNumber,runId,permitId:id,approvalId:p.approvalRecord,unknownQuotaApproved:!publicMode&&isUnknownPermit(p),...(publicMode?{priorPackageDigest:p.priorPackageDigest,assetDigest:p.assetDigest,activeNumber:p.activeNumber,versionCount:p.versionCount,deploymentCount:p.deploymentCount,priorTagPrefix:p.priorTagPrefix,previousProductionRevision:p.previousProductionRevision,nrRefreshTransition:nrPurpose.transition,...(nrPurpose.entryRetain?{entryReleaseTransition:'retain'}:{}),...(nrPurpose.readPolicy?{readPolicy:nrPurpose.readPolicy}:{}),...(nrPurpose.recovery?{nrRecovery:nrPurpose.recovery53?nrRecovery53:nrRecovery47}:{})}:{}),...(v14Operation?{v14Operation,connected,approvalScope:Object.freeze(approvalScope),...(rewardProbeEvidence?{rewardProbeEvidence}:{}),...(retainResumeWitness?{retainResumeWitness}:{}),sourceStartedAt,sourceIntentAt,sourceEndedAt,...(has1121Boundary(v14Operation)?{sourceUploadIntentAt,...(lateWitness?{lateWitness,lateSourceRunEndedAt}:{})}:{})}:{})});
   return true;
  }catch(e){failed=true;throw e}
 };
 authorize.assertLocal=()=>{const n=clock();if(failed||!Number.isFinite(at)||n<at||n-at>15000||n>=deadline)fail('LOCAL_PROOF');return true};
 const used=new Set();let packagePin=null;
 (publicMode?publicOrdinaryAuthorizations:ordinaryAuthorizations).set(authorize,{claim:()=>{
  authorize.assertLocal();if(started||!pin)fail('ORDINARY_RUN_CONSUMED');started=true;return pin;
 },mutation:async(phase,w)=>{
  if(pin?.approvalScope?.practiceRewardsTransition==='probe')fail('PRACTICE_REWARDS_PROBE_READ_ONLY');
  if(pin?.v14Operation==='v16_recover'){
   const f=retained1121SourceFields();
   if(!started||!pin.connected||pin.entryReleaseTransition!=='retain'||phase!=='DEPLOY'||used.has(phase)||
    !exactKeys(w,{revision:pin.approvalScope.applicationRevision,sourceVersionHash:pin.priorVersionHash,sourceDeploymentHash:pin.priorDeploymentHash,createdVersionHash:f.createdVersionHash,packageDigest:f.sourcePackageDigest,assetDigest:pin.assetDigest,activationAt:pin.approvalScope.activationAt,auditRecord:f.auditRecord})||await authorize()!==true)fail('ENTRY_1121_RETAINED_MUTATION_AUTHORITY');
   await verifyRetained1121Audit(get);await authorize();used.add(phase);return true;
  }
  if(is1121ResumeOperation(pin?.v14Operation)){
   const f=pin.retainResumeWitness;
   if(!started||!f||!pin.connected||phase!=='DEPLOY'||used.has(phase)||!exactKeys(w,{revision:f.revision,sourceVersionHash:f.sourceVersionHash,sourceDeploymentHash:f.sourceDeploymentHash,packageDigest:f.packageDigest,assetDigest:f.assetDigest,activationAt:f.activationAt,createdVersionHash:f.createdVersionHash,...(f.miniappLinkTransition?{miniappLinkTransition:f.miniappLinkTransition}:{}),...rewards.fields(f)})||!same(rewards.fields(f),rewards.fields(pin.approvalScope))||f.miniappLinkTransition!==pin.approvalScope?.miniappLinkTransition||await authorize()!==true)fail('ENTRY_1121_RETAIN_RESUME_AUTH');
   used.add(phase);return true;
  }
  if(!started||matchRollbackOperation(pin?.v14Operation)||pin?.entryReleaseTransition!=='retain'||!['UPLOAD','DEPLOY'].includes(phase)||used.has(phase)||phase==='DEPLOY'&&!used.has('UPLOAD')||!hex64(w?.packageDigest)||
   w.packageDigest===pin.priorPackageDigest||packagePin!==null&&packagePin!==w.packageDigest||!exactKeys(w,{revision:pin.approvalScope?.applicationRevision??pin.revision,sourceVersionHash:pin.priorVersionHash,sourceDeploymentHash:pin.priorDeploymentHash,packageDigest:w.packageDigest,assetDigest:pin.assetDigest,...(has1121Boundary(pin.v14Operation)?{activationAt:pin.approvalScope.activationAt}:{}),...(pin.approvalScope?.miniappLinkTransition?{miniappLinkTransition:pin.approvalScope.miniappLinkTransition}:{}),...rewards.fields(pin.approvalScope)})||
   await authorize()!==true)fail('ENTRY_ORDINARY_MUTATION_AUTHORITY');
  packagePin=w.packageDigest;used.add(phase);return true;
 }});
 return authorize;
}
// Ordinary global reserve remains exactly 1200/300, >=70 and fresh
// before/after the operation. A response may additionally describe service
// rate limits. All returned policies must be complete and matched. Global
// remains >=70; service reserve is the validated remaining mutations + 1.
// Missing global on this middle response never substitutes
// for a global observation. No 429 or Retry-After is accepted. Names and
// tokens are never emitted. Do not accept partial/malformed policy data.
function mutationRate(headers,pre,report=()=>{},remainingMutations=69,observe=()=>{}){
 if(!Number.isSafeInteger(remainingMutations)||remainingMutations<0||remainingMutations>69||typeof observe!=='function')fail('REST_PLAN');
 const raw=headers?.get('ratelimit'),policy=headers?.get('ratelimit-policy');
 if(headers?.get('retry-after')!==null&&headers?.get('retry-after')!==undefined){report('MUTATION_RATE_SHAPE',{state:'rejected',reason:'retry-after-present'});fail('REST_RETRY_AFTER');}
 if(raw==null&&policy==null){report('MUTATION_RATE_SHAPE',{state:'absent',policies:0});return 'absent';}
 if(raw==null||policy==null){report('MUTATION_RATE_SHAPE',{state:'partial',reason:raw==null?'remaining-header-missing':'policy-header-missing'});fail('REST_POLICY_PARTIAL');}
 let limits,policies;try{limits=parseLimits(raw,['r','t']);policies=parseLimits(policy,['q','w']);}catch{report('MUTATION_RATE_SHAPE',{state:'malformed',reason:'invalid-header-syntax'});fail('REST_POLICY_INVALID');}
 const global=policies.get(pre.name);
 const shapes={state:global?'global-present':'service-only',policies:policies.size,globalPresent:!!global,withinReserve:false};
 // Preserve the approved reserve rule. Report bounded numeric fields and
 // enumerated reason codes only, never the raw headers or provider names.
 if(limits.size!==policies.size||limits.size<1||limits.size>8){report('MUTATION_RATE_SHAPE',{...shapes,reason:'policy-count-mismatch-or-out-of-range'});fail('REST_POLICY_RESERVE');}
 const checks=[...limits].map(([n,v])=>{
  const p=policies.get(n),reasons=[];
  if(!p)reasons.push('policy-name-unmatched');
  else{
   if(p.q<=0||p.w<=0)reasons.push('quota-or-window-invalid');
   if(v.r>p.q)reasons.push('remaining-exceeds-quota');
   if(v.t>p.w)reasons.push('reset-exceeds-window');
  }
  const requiredReserve=n===pre.name?70:remainingMutations+1;
  if(v.r<requiredReserve)reasons.push('remaining-below-reserve');
  if(v.t<=0)reasons.push('reset-not-positive');
  return {scope:n===pre.name?'global':'service',remaining:v.r,resetSeconds:v.t,quota:p?.q??null,windowSeconds:p?.w??null,requiredReserve,reasons};
 });
 if(checks.some(c=>c.reasons.length)){report('MUTATION_RATE_SHAPE',{...shapes,reason:'policy-validation-failed',checks});fail('REST_POLICY_RESERVE');}
 if(global&&(global.q!==1200||global.w!==300)||[...policies].some(([n,p])=>n!==pre.name&&p.q===1200&&p.w===300)){report('MUTATION_RATE_SHAPE',{...shapes,reason:'global-policy-conflict',checks});fail('REST_POLICY_GLOBAL_CONFLICT');}
 observe([...limits].filter(([n])=>n!==pre.name).map(([n,v])=>({name:n,remaining:v.r,quota:policies.get(n).q,window:policies.get(n).w}))); 
 report('MUTATION_RATE_SHAPE',{...shapes,withinReserve:true,checks});return shapes.state;
}
// Conservatively debit every remaining mutation against every observed
// service policy, regardless of credential. Never credit a reset or larger
// subsequent observation; retain earlier constraints if headers are absent.
// Global is verified independently through the original same-token bracket.
function serviceBudget(totalBuckets,report=()=>{}){
 if(!Number.isSafeInteger(totalBuckets)||totalBuckets<0||totalBuckets>6)fail('REST_PLAN');
 let left=totalBuckets+1;const known=new Map();
 const check=()=>{if([...known.values()].some(p=>p.remaining<left+1))fail('REST_POLICY_RESERVE')};
 return {
  remaining:()=>left,
  observe(items){
   for(const p of items){
    const prev=known.get(p.name);
    if(prev&&(prev.quota!==p.quota||prev.window!==p.window))fail('REST_POLICY_SERVICE_CONFLICT');
    known.set(p.name,{...p,remaining:Math.min(p.remaining,prev?.remaining??p.remaining)});
   }
   check();
  },
  consume(kind){
   if(left<=0||kind!==(left===1?'worker-put':'asset-bucket'))fail('REST_PLAN');
   check();left--;for(const p of known.values())p.remaining--;
   check();report('SERVICE_BUDGET_DEBIT',{kind,remainingMutations:left,policies:known.size,minimumRemaining:known.size?Math.min(...[...known.values()].map(p=>p.remaining)):null,requiredReserve:left+1});
  }
 };
}
function confirmBracket(pre,post,report=()=>{}){
 if(!pre||!post||pre.name!==post.name||pre.remaining<70||post.remaining<70)fail('REST_RATE');
 report('MUTATION_GLOBAL_BRACKET_VERIFIED',{remaining:post.remaining});
}
// Pure orchestration: fixed one-shot asset session, exact server-requested
// buckets, closed PUT, no fallback mutation. Never expose JWT or body.
function createAssetTransfer(options){return createAssetTransferFor(options,false)}
function createAssetTransferFor({account,token,target,pack,assets,request,assertScope,reserve,report=()=>{}},initialRelease){
 if(!/^[a-f0-9]{32}$/.test(account||'')||target?.accountId!==account||!/^\S{20,500}$/.test(token||'')||[request,assertScope,reserve].some(v=>typeof v!=='function'))fail('ASSET_CONFIG');
 const a=(initialRelease?prepareInitialReleaseClosedAssets:prepareAssets)(pack,assets),root='https://api.cloudflare.com/client/v4/accounts/'+account+'/';
 let attempted=false;
 return async()=>{
  if(attempted)fail('REPEAT_NO_RETRY');attempted=true;
  await assertScope();reserve(1);
  report('ASSET_SESSION_INTENT',{count:a.count,digest:a.digest});
  const sessionResponse=await request({kind:'asset-session',url:root+'workers/scripts/'+spec.worker+'/assets-upload-session',method:'POST',credential:token,body:a.body,json:true});
  if(sessionResponse.status!==200||!okEnvelope(sessionResponse.body))fail('ASSET_SESSION_ACK');
  const s=sessionResponse.body.result,batches=a.batches(s);
  reserve(batches.forms.length);
  report('ASSET_SESSION_ACK',{count:a.count,requested:batches.requested,buckets:batches.forms.length});
  let jwt=s.jwt;
  for(let i=0;i<batches.forms.length;i++){
   await assertScope();report('ASSET_BUCKET_INTENT',{bucket:i+1,total:batches.forms.length});
   const b=await request({kind:'asset-bucket',url:root+'workers/assets/upload?base64=true',method:'POST',credential:s.jwt,body:batches.forms[i]});
   const result=b.body?.result;
   report('ASSET_BUCKET_HTTP_ACK_NOT_FINAL',{bucket:i+1,total:batches.forms.length,status:b.status,resultShape:result===undefined?'missing':result===null?'null':Array.isArray(result)?'array':typeof result,completionTokenPresent:!!(result&&typeof result==='object'&&Object.hasOwn(result,'jwt'))});
   const done=completionToken(b,i===batches.forms.length-1);
   if(done)jwt=done;
   report('ASSET_BUCKET_ACK',{bucket:i+1,total:batches.forms.length});
  }
  return jwt;
 };
}
// Reuse the same ordered, non-retryable upload phase in both contracts.
// Transport, approval, quota, target and exclusive execution are the caller's
// responsibility. This helper is not a permission or a new CLI entry point.
function createClosedUpdateSequence({beforeTransfer,transfer,prepare,put,verify}={}){
 if([beforeTransfer,transfer,prepare,put,verify].some(x=>typeof x!=='function'))fail('UPDATE_SEQUENCE_SCOPE');
 let attempted=false;
 return async()=>{
  if(attempted)fail('REPEAT_NO_RETRY');attempted=true;
  if(await beforeTransfer()!==true)fail('UPDATE_PREFLIGHT');
  const assetJwt=await transfer(),upload=await prepare(assetJwt);
  if(upload?.deploymentAllowed!==false||upload.publicationAllowed!==false||!(upload.form instanceof FormData))fail('UPLOAD_SCOPE');
  const at=await put(upload);
  if(!Number.isFinite(at))fail('UPLOAD_RESULT_UNKNOWN_NO_RETRY');
  return await verify(upload,at);
 };
}
// Ordinary candidate: the same sequence is exercised with fixture transport.
// The legacy main-only CLI does NOT select this path. No live authorization
// can be derived from these observations or callbacks.
// Raw evidence, not a caller-provided boolean. A future credentialed adapter
// must obtain these responses through the existing fixed-target read fence,
// bind the account and IDs to the approved target commitment, and hold the
// shared exclusion across the final read and PUT. No permission issued here.
// scripts.list routes is nullable/optional (GEN32 live shape NULL). The
// complete empty zones, custom domains, Pages and schedules proofs remain
// mandatory independently, as in the existing post-deployment verifier.
// GEN36: the fixed version's runtime fields and script settings are
// different provider response contracts. Never fabricate a setting or
// substitute for an explicit contradictory value. Omitted flags in the
// version runtime mean zero explicitly set flags (Cloudflare Version GET).
function verifyOrdinaryClosedMetadata({input,workerId,observation}={}){
 const target=validateProductionTarget(input),x=observation,w=x?.worker,s=x?.subdomain,settings=x?.settings;
 if(!/^[a-f0-9]{32}$/.test(workerId||'')||x?.accountId!==target.accountId||x?.database?.uuid!==target.databaseId||x.database.name!==spec.database||w?.id!==workerId||w.name!==spec.worker||!Number.isFinite(Date.parse(w.deployed_on)))fail('ORDINARY_TARGET');
 if(w.subdomain?.enabled!==false||w.subdomain?.previews_enabled!==false||w.observability?.enabled!==false||w.logpush!==false||s?.enabled!==false||s?.previews_enabled!==false||!empty(x.domains)||!empty(x.schedules)||!empty(x.zones)||!empty(x.pages)||!Array.isArray(x.scripts)||x.scripts.length!==1||x.scripts[0]?.id!==spec.worker||x.scripts[0].routes!=null&&!empty(x.scripts[0].routes))fail('ORDINARY_SURFACE');
 if(!ordinarySettingsEvidence(settings,w,x.runtimeVersions).valid)fail('ORDINARY_SETTINGS');
 return true;
}
function verifyOrdinaryClosedSurface(options){verifyOrdinaryClosedMetadata(options);return verifyOrdinarySchema(options.observation.schema)}
// GEN51: fixed Version Upload sequence for the initial release. Reuse the
// normal quota/rate fences and GEN47/50 witnesses. The future credentialed
// entry must supply the already scoped request, bounded reader, independent
// LINE proof and separately approved authorization; no CLI selects this yet.
function createInitialReleaseVersionUploadSequence({input,workerId,ownerSubject,messagingBotId,linkedBotId,messagingSecret,loginSecret,authorize,measure,readBefore,readAfter,request,fresh,reserve,clock=Date.now,report=()=>{}}={}){
 if([authorize,authorize?.assertLocal,measure,readBefore,readAfter,request,fresh,reserve,clock,report].some(f=>typeof f!=='function'))fail('RELEASE_UPLOAD_SCOPE');
 const target=validateProductionTarget(input),plan=makeInitialFriendshipPlan(ownerSubject);
 const url='https://api.cloudflare.com/client/v4/accounts/'+target.accountId+'/workers/scripts/'+spec.worker+'/versions?bindings_inherit=strict';
 let attempted=false;
 return async()=>{
  if(attempted)fail('RELEASE_UPLOAD_REPEAT_NO_RETRY');attempted=true;
  const start=clock(),window=()=>{const n=clock();if(!Number.isFinite(n)||n<start||n-start>300000||new Date(n).toISOString().slice(0,10)!==new Date(start).toISOString().slice(0,10))fail('RELEASE_UPLOAD_WINDOW');return n};
  if(await authorize()!==true)fail('RELEASE_UPLOAD_AUTHORITY');
  const quota=await measure(),scope=async()=>{if(await authorize()!==true)fail('RELEASE_UPLOAD_AUTHORITY');verifyReleaseUploadQuota(quota,window());return true};
  await scope();
  const verifySnapshot=x=>{
   const now=window();
   if(!Number.isSafeInteger(x?.now)||x.now<start||x.now>now)fail('RELEASE_UPLOAD_OBSERVATION');
   verifyOrdinaryClosedMetadata({input,workerId,observation:x});
   const batch=verifyInitialFriendshipBatch(plan,2,x.registrationBatch);
   if(batch.rowsWritten!==0)fail('RELEASE_UPLOAD_REGISTRATION');
   const schema={success:true,result:[x.registrationBatch.result[0]]};
   return {...x,schema};
  };
  const before=verifySnapshot(await readBefore());
  const candidate=prepareInitialReleaseVersionCandidate({input,workerId,before,messagingBotId,linkedBotId,messagingSecret,loginSecret});
  if(candidate.method!=='POST'||candidate.path!=='workers/scripts/'+spec.worker+'/versions?bindings_inherit=strict'||!(candidate.form instanceof FormData))fail('RELEASE_UPLOAD_SCOPE');
  // Budget the single mutation, its immediate bracket and complete
  // readback before dispatch. The caller enforces the existing total limit.
  await scope();if(reserve(1,18)!==true)fail('RELEASE_UPLOAD_BUDGET');
  const pre=await fresh();requireFresh(pre,window());authorize.assertLocal();verifyReleaseUploadQuota(quota,window());
  report('RELEASE_VERSION_UPLOAD_INTENT',{sourceVersion:candidate.sourceVersion,sourceVersionHash:candidate.sourceVersionHash,sourceDeploymentHash:candidate.sourceDeploymentHash,packageDigest:candidate.packageDigest,assetDigest:candidate.assetDigest});
  let response,body;
  try{response=await request(url,{method:'POST',redirect:'manual',body:candidate.form,signal:AbortSignal.timeout(60000)},'RELEASE_VERSION_UPLOAD');
   if(response?.ok!==true||response.redirected!==false||response.headers?.get('retry-after')!=null)fail('RELEASE_UPLOAD_HTTP');
   body=await response.json();
  }catch{fail('RELEASE_UPLOAD_RESULT_UNKNOWN_NO_RETRY')}
  if(!okEnvelope(body)||!validUuid(body.result?.id)||body.result.number!==candidate.sourceVersion+1)fail('RELEASE_UPLOAD_ACK_UNKNOWN_NO_RETRY');
  const id=body.result.id;
  report('RELEASE_VERSION_UPLOAD_ACK_NOT_FINAL',{number:body.result.number,versionHash:versionHash(id)});
  mutationRate(response.headers,pre,report,0);confirmBracket(pre,await fresh(),report);
  await scope();
  const after=verifySnapshot(await readAfter(id));
  if(after.version?.id!==id)fail('RELEASE_UPLOAD_READBACK_ID');
  const verified=verifyInitialReleaseVersionCreated({...after,candidate,now:window()});
  await scope();
  return Object.freeze({...verified,registrationVerified:true,closedMetadataVerified:true,rowsWritten:0,versionUploads:1,workerPuts:0,quotaMode:quota.accountQuotaVerified?'MEASURED':'NON_CONSUMING_WORKER_NO_DATA',accountQuotaVerified:quota.accountQuotaVerified,accountUpperBoundProven:false,retryAllowed:false});
 };
}
// GEN60: fixed existing-version activation, shared closed metadata,
// read-only registration checks and one mutation. GEN62: typed Worker
// NO_DATA only in the separately authorized fixed activation path.
function createExistingReleaseActivationSequence({input,workerId,pins,ownerSubject,authorize,measure,readBefore,readAfter,request,fresh,reserve,allowWorkerNoData=false,clock=Date.now,report=()=>{}}={}){
 if([authorize,authorize?.assertLocal,measure,readBefore,readAfter,request,fresh,reserve,clock,report].some(f=>typeof f!=='function'))fail('EXISTING_RELEASE_SCOPE');
 const target=validateProductionTarget(input),registration=makeInitialFriendshipPlan(ownerSubject);
 let attempted=false;
 return async()=>{
  if(attempted)fail('EXISTING_RELEASE_REPEAT_NO_RETRY');attempted=true;
  const start=clock(),window=()=>{const n=clock();if(!Number.isSafeInteger(n)||n<start||n-start>300000||new Date(n).toISOString().slice(0,10)!==new Date(start).toISOString().slice(0,10))fail('EXISTING_RELEASE_WINDOW');return n};
  if(await authorize()!==true)fail('EXISTING_RELEASE_AUTHORITY');
  const quota=await measure(),verify=()=>allowWorkerNoData===true?verifyExistingReleaseQuota(quota,window()):verifyCombinedQuota(quota,window()),scope=async()=>{if(await authorize()!==true)fail('EXISTING_RELEASE_AUTHORITY');verify();return true};
  const snapshot=x=>{
   if(!Number.isSafeInteger(x?.now)||x.now<start||x.now>window())fail('EXISTING_RELEASE_OBSERVATION');
   verifyOrdinaryClosedMetadata({input,workerId,observation:x});
   const batch=verifyInitialFriendshipBatch(registration,2,x.registrationBatch);
   if(batch.rowsWritten!==0)fail('EXISTING_RELEASE_REGISTRATION');
   return {...x,schema:{success:true,result:[x.registrationBatch.result[0]]}};
  };
  await scope();
  const before=snapshot(await readBefore()),plan=prepareExistingReleaseActivation({input,workerId,observation:before,pins});
  if(plan.method!=='POST'||plan.path!=='workers/scripts/'+spec.worker+'/deployments'||typeof plan.body!=='string')fail('EXISTING_RELEASE_SCOPE');
  await scope();if(reserve(1,18)!==true)fail('EXISTING_RELEASE_BUDGET');
  const pre=await fresh();requireFresh(pre,window());authorize.assertLocal();verify();
  const notBefore=window();
  report('EXISTING_RELEASE_DEPLOYMENT_INTENT',{activeVersion:pins.activeNumber,createdVersion:pins.createdNumber,createdVersionHash:pins.createdVersionHash});
  let response,body;
  try{
   response=await request('https://api.cloudflare.com/client/v4/accounts/'+target.accountId+'/'+plan.path,{method:'POST',redirect:'manual',headers:{'content-type':'application/json'},body:plan.body,signal:AbortSignal.timeout(60000)},'EXISTING_RELEASE_DEPLOYMENT');
   if(response?.ok!==true||response.redirected!==false||response.headers?.get('retry-after')!=null)fail('EXISTING_RELEASE_HTTP');
   body=await response.json();
  }catch{fail('EXISTING_RELEASE_RESULT_UNKNOWN_NO_RETRY')}
  if(!okEnvelope(body)||!validUuid(body.result?.id))fail('EXISTING_RELEASE_ACK_UNKNOWN_NO_RETRY');
  const ackHash=deploymentCommitment(body.result.id);
  report('EXISTING_RELEASE_ACK_NOT_FINAL',{deploymentHash:ackHash});
  mutationRate(response.headers,pre,report,0);confirmBracket(pre,await fresh(),report);
  await scope();
  const after=snapshot(await readAfter()),observed=verifyExistingReleaseActivation({plan,observation:after,notBefore});
  if(observed.deploymentHash!==ackHash)fail('EXISTING_RELEASE_READBACK_ID');
  await scope();
  // Never log the raw rollback request (contains an immutable version ID).
  const {rollbackPlan,...safe}=observed;
  return Object.freeze({...safe,registrationPreserved:true,closedMetadataVerified:true,rowsWritten:0,versionUploads:0,workerPuts:0,deploymentPosts:1,quotaMode:allowWorkerNoData===true&&!quota.accountQuotaVerified?'CLOSED_EXISTING_VERSION_WORKER_NO_DATA':'MEASURED',accountQuotaVerified:allowWorkerNoData===true?quota.accountQuotaVerified:true,accountUpperBoundProven:false,retryAllowed:false});
 };
}
// Ordinary public execution sequence. Uses the existing strict measured
// quota and REST brackets, not the initial release exception. The actual
// credentialed runner must supply its existing independently authorized,
// exclusive scoped transport and immutable source/build proof. No CLI mode
// selects this sequence yet; callbacks are not authorization by themselves.
function createPublicOrdinaryUpdateSequence(options){return createPublicUpdateSequence(options,false)}
// #731 fixture-only adaptation of the same bounded execution sequence.
// The existing CLI, authorization maps and live runner cannot select it.
// A future caller must independently authorize each exact mutation, including
// a separately verified menu/DDL preparation and publication approval.
function createOfflineEntryPublicUpdateSequence(options){return createPublicUpdateSequence(options,true)}
// Subsequent updates reuse the same bounded offline sequence, never the initial publication grant.
function createOfflineEntryOrdinaryUpdateSequence(options){return createPublicUpdateSequence(options,'retain')}
// #1121 offline fixture-only sequence. No CLI selection or new authority.
// All existing quota, REST, per-phase approval and no-retry gates are reused.
function createOffline1121UpdateSequence(options){return createPublicUpdateSequence(options,'entry1121')}
function createOffline1121RetainUpdateSequence(options){return createPublicUpdateSequence(options,'retain1121')}
function createOffline1121RetainResumeSequence(options){return createPublicUpdateSequence(options,'retain1121Resume')}
// T01 explicit offline-only sequence. No CLI/credentialed workflow selection.
function createOfflineT01UpdateSequence(options){
 const modes={register:'t01Register',activate:'t01Activate',retain:'t01Retain'};
 if(!Object.hasOwn(modes,options?.t01Mode))fail('T01_MODE');const mode=modes[options.t01Mode];
 return createPublicUpdateSequence(options,mode);
}
function v14MatchRuntimePins(w,targetHash=w.targetHash){
 return {targetHash,sourceRevision:w.priorRevision,activeVersionHash:w.priorVersionHash,activeDeploymentHash:w.priorDeploymentHash,
  packageDigest:w.priorPackageDigest,assetDigest:w.assetDigest,activeNumber:w.activeNumber,versionCount:w.versionCount,deploymentCount:w.deploymentCount,
  priorTagPrefix:w.priorTagPrefix,nrRefreshTransition:'retain',entryReleaseTransition:'retain',
  ...(w.participationLockSchemaDigest!==undefined?{participationLockSchemaDigest:w.participationLockSchemaDigest}:{}),...(w.parkingSchemaDigest!==undefined?{parkingSchemaDigest:w.parkingSchemaDigest}:{}),...(w.miniappLinkTransition!==undefined?{miniappLinkTransition:w.miniappLinkTransition}:{}),...rewards.fields(w)};
}
async function runOfflineV14MatchUpdate({authorize,assertExclusive,...options}={}){
 const authority=publicOrdinaryAuthorizations.get(authorize);
 if(!authority||typeof assertExclusive!=='function')fail('ENTRY_V14_UPDATE_AUTH');
 const exclusive=async()=>await authorize()===true&&await assertExclusive()===true;
 exclusive.assertLocal=authorize.assertLocal;
 if(await exclusive()!==true)fail('ENTRY_V14_UPDATE_AUTH');
 const pin=authority.claim(),w=pin.approvalScope;
 if(pin.connected||pin.v14Operation!=='update'||!w||options.input?.revision!==w.applicationRevision)fail('ENTRY_V14_UPDATE_SCOPE');
 return createOfflineEntryOrdinaryUpdateSequence({...options,pins:v14MatchRuntimePins(w),authorize:exclusive,authorizeEntryMutation:authority.mutation})();
}
// Re-derive the ordinary rollback plan from substantially the same verified
// snapshots as the forward run. No persisted opaque plan or historic permit
// conveys authority. The fixture supplies every I/O boundary, with no defaults
// to live transports. The CLI has no route to this preparation entry point.
async function runOfflineV14MatchRollback({input,workerId,pack,before,created,authorize,measure,readCurrent,readAfter,
 request,publicGet,fresh,reserve,assertExclusive,clock,report=()=>{}}={}){
 const authority=publicOrdinaryAuthorizations.get(authorize);
 if(!authority||[measure,readCurrent,readAfter,request,publicGet,fresh,reserve,assertExclusive,clock,report].some(f=>typeof f!=='function'))fail('ENTRY_V14_ROLLBACK_AUTH');
 const start=clock(),window=()=>{
  const n=clock();
  if(!Number.isSafeInteger(n)||n<start||n-start>300000||new Date(n).toISOString().slice(0,10)!==new Date(start).toISOString().slice(0,10))fail('ENTRY_V14_ROLLBACK_WINDOW');
  return n;
 };
 const check=async()=>{
  if(await authorize()!==true||await assertExclusive()!==true)fail('ENTRY_V14_ROLLBACK_AUTH');
  window();
 };
 await check();
 const pin=authority.claim();
 if(pin.connected||pin.v14Operation!=='rollback')fail('ENTRY_V14_ROLLBACK_SCOPE');
 return executeV14MatchRollback({pin,input,workerId,pack,before,created,authorize,measure,readCurrent,readAfter,request,publicGet,fresh,reserve,check,window,report,start});
}
async function executeV14MatchRollback({pin,input,workerId,pack,before,created,priorVersion,priorActiveVersion,authorize,measure,readCurrent,readAfter,request,publicGet,fresh,reserve,check,window,report,start,runtimeTargetHash}){
 const w=pin.approvalScope;
 if(!w||input?.revision!==w.applicationRevision||pack?.digest!==w.sourcePackageDigest)fail('ENTRY_V14_ROLLBACK_SCOPE');
 const entry1121=has1121Boundary(pin.v14Operation),retain1121=is1121RetainOperation(pin.v14Operation),pins=v14MatchRuntimePins(w,runtimeTargetHash),v16=entry1121?require('./app-native-production-normal-deployment.cjs'):null;
 const candidate=entry1121?null:prepareOfflineEntryOrdinaryUpload({input,workerId,before,pack,pins});
 const activation=entry1121?null:prepareOfflineEntryOrdinaryActivation({candidate,observation:created});
 const snapshot=x=>{
  if(!Number.isSafeInteger(x?.now)||x.now<start||x.now>window())fail('ENTRY_V14_ROLLBACK_OBSERVATION');
  return x;
 };
 const verifyCurrent=async()=>{
  const current=snapshot(await readCurrent());
  if(entry1121){
   const source={runId:w.sourceRunId,jobId:w.sourceJobId,revision:w.applicationRevision,activationAt:w.activationAt,priorVersionHash:w.priorVersionHash,priorDeploymentHash:w.priorDeploymentHash,createdVersionHash:w.sourceVersionHash,deploymentHash:w.sourceDeploymentHash,packageDigest:w.sourcePackageDigest,assetDigest:w.assetDigest,startedAt:pin.sourceStartedAt,uploadIntentAt:pin.sourceUploadIntentAt,deployIntentAt:pin.sourceIntentAt,endedAt:pin.sourceEndedAt};
   return (retain1121?v16.prepareOffline1121RetainRollbackFromObservation:v16.prepareOffline1121RollbackFromObservation)({input,workerId,pack,pins,activationAt:w.activationAt,observation:current,priorVersion,priorActiveVersion,source,...(pin.retainResumeWitness?{resumeWitness:pin.retainResumeWitness}:{})}).plan;
  }
  const observed=verifyOfflineEntryOrdinaryActivation({plan:activation,observation:current,notBefore:created.now});
  if(observed.versionHash!==w.sourceVersionHash||observed.deploymentHash!==w.sourceDeploymentHash)fail('ENTRY_V14_ROLLBACK_CURRENT');
  return observed.rollbackPlan;
 };
 await verifyCurrent();
 const q=await measure();verifyCombinedQuota(q,window());await check();
 const plan=await verifyCurrent();
 const path='workers/scripts/'+spec.worker+'/deployments';
 if(plan.method!=='POST'||plan.path!==path||reserve(1,18)!==true)fail('ENTRY_V14_ROLLBACK_BUDGET');
 const pre=await fresh();requireFresh(pre,window());
 await check();
 verifyCombinedQuota(q,window());authorize.assertLocal();
 const at=window();
 report('ENTRY_V14_ROLLBACK_INTENT',{sourceVersionHash:w.sourceVersionHash,restoreVersionHash:w.priorVersionHash});
 let body,response;
 try{
  response=await request({method:'POST',path,body:plan.body,redirect:'manual'});
  if(response?.ok!==true||response.redirected!==false||response.headers?.get('retry-after')!=null)fail('ENTRY_V14_ROLLBACK_HTTP');
  body=await response.json();
 }catch{fail('ENTRY_V14_ROLLBACK_RESULT_UNKNOWN_NO_RETRY')}
 if(!okEnvelope(body)||!validUuid(body.result?.id))fail('ENTRY_V14_ROLLBACK_ACK_UNKNOWN_NO_RETRY');
 const id=deploymentCommitment(body.result.id);
 report('ENTRY_V14_ROLLBACK_ACK_NOT_FINAL',{deploymentHash:id});
 mutationRate(response.headers,pre,report,0);confirmBracket(pre,await fresh(),report);
 await check();
 const result=(retain1121?v16.verifyOffline1121RetainActivation:entry1121?v16.verifyOffline1121Activation:verifyOfflineEntryOrdinaryActivation)({plan,observation:snapshot(await readAfter()),notBefore:at});
 if(result.versionHash!==w.priorVersionHash||result.deploymentHash!==id||result.activeVersion!==w.activeNumber)fail('ENTRY_V14_ROLLBACK_READBACK');
 await readPublicUpdateHealth({origin:input.origin,authorize,publicGet,window});
 verifyCombinedQuota(await measure(),window());await check();
 return Object.freeze({...result,healthVerified:true,unauthenticatedRefused:true,cronCount:3,versionUploads:0,deploymentPosts:1,configurationWrites:0,rowsWritten:0,remoteAuthorized:false,retryAllowed:false});
}
// Fixed public GETs only, with no individual records or business mutations.
async function readPublicUpdateHealth({origin,authorize,publicGet,window,t01}){
 const read=async(path,status)=>{
  window();authorize.assertLocal();
  const r=await publicGet(origin+path,{method:'GET',redirect:'manual',headers:{accept:'application/json',origin,'x-zs-request':'1'},signal:AbortSignal.timeout(15000)});
  if(r?.status!==status||r.redirected!==false||r.headers?.get('retry-after')!=null)fail('PUBLIC_HEALTH_HTTP');
  if(t01&&path==='/d1-app/v1/health'&&(r.headers?.get('x-zs-entry-transfer-do')!==(t01.active?'active':null)||r.headers?.get('x-zs-q29-ledger-mode')!=='certified'||r.headers?.get('x-zs-q29-source-revision')!==t01.revision))fail('T01_HEALTH');
  return r.json();
 };
 const h=await read('/d1-app/v1/health',200);
 if(h?.ok!==true||h.service!=='production-normal-candidate'||h.setupEnabled!==false||!['d1','businessEnabled','scheduleEnabled','longSessionEnabled','developerEnabled','developerPinEnabled','developerMasterEnabled','lastAccessEnabled'].every(k=>h[k]===true))fail('PUBLIC_HEALTH');
 const denied=await read('/d1-app/v1/auth/session',401);
 if(denied?.ok!==false||denied.error!=='unauthorized')fail('PUBLIC_ANONYMOUS');
}
// Offline orchestration for the retained V16 only. This does not grant
// authority: the connected caller must independently authenticate the new
// approval and consume its separate mutation permit. No upload or retry.
function createOffline1121RetainedSequence({input,workerId,pins,audit,authorize,authorizeMutation,measure,readBefore,readAfter,recheck,request,publicGet,fresh,reserve,clock=Date.now,report=()=>{}}={}){
 const v16=require('./app-native-production-normal-deployment.cjs');
 if([authorize,authorize?.assertLocal,authorizeMutation,measure,readBefore,readAfter,recheck,request,publicGet,fresh,reserve,clock,report].some(f=>typeof f!=='function'))fail('ENTRY_1121_RETAINED_SEQUENCE');
 const target=validateProductionTarget(input),prefix='https://api.cloudflare.com/client/v4/accounts/'+target.accountId+'/',boundary=Date.parse(pins?.activationAt);
 if(!Number.isFinite(boundary))fail('ENTRY_1121_RETAINED_BOUNDARY');
 let attempted=false;
 return async()=>{
  if(attempted)fail('PUBLIC_REPEAT_NO_RETRY');attempted=true;
  const start=clock(),window=()=>{const n=clock();if(!Number.isSafeInteger(n)||n<start||n-start>300000||new Date(n).toISOString().slice(0,10)!==new Date(start).toISOString().slice(0,10))fail('PUBLIC_WINDOW');return n};
  const auth=async()=>{window();if(await authorize()!==true)fail('PUBLIC_AUTHORITY');window()};
  const quota=async()=>{const q=await measure();verifyCombinedQuota(q,window());return q};
  const snapshot=x=>{if(!Number.isSafeInteger(x?.now)||x.now<start||x.now>window())fail('PUBLIC_OBSERVATION');return x};
  let sent=false,phase='PREFLIGHT';
  try{
   await auth();await quota();await auth();
   await readPublicUpdateHealth({origin:target.origin,authorize,publicGet,window});
   const before=snapshot(await readBefore()),plan=v16.prepareOffline1121RetainedActivation({input,workerId,observation:before,pins,audit});
   if(plan.path!=='workers/scripts/'+spec.worker+'/deployments'||plan.method!=='POST'||typeof plan.body!=='string')fail('PUBLIC_REQUEST_SCOPE');
   await auth();const q=await quota();await auth();
   if(reserve(1,34)!==true||await recheck(before)!==true)fail('ENTRY_1121_RETAINED_PRECHECK');
   if(await authorizeMutation('DEPLOY',Object.freeze({revision:target.revision,sourceVersionHash:pins.priorVersionHash,sourceDeploymentHash:pins.priorDeploymentHash,createdVersionHash:pins.createdVersionHash,packageDigest:pins.packageDigest,assetDigest:pins.assetDigest,activationAt:pins.activationAt,auditRecord:audit.record}))!==true)fail('ENTRY_1121_RETAINED_AUTH');
   const pre=await fresh();requireFresh(pre,window());verifyCombinedQuota(q,window());authorize.assertLocal();
   const at=window();if(at-before.now>300000||at+60000>=boundary)fail('ENTRY_1121_RETAINED_BOUNDARY');
   phase='DEPLOY';report('V16_RETAINED_DEPLOY_INTENT',{createdVersionHash:pins.createdVersionHash,sourceDeploymentHash:pins.priorDeploymentHash,auditRecord:audit.record,intentAt:at,activationAt:pins.activationAt});
   sent=true;let response,body;
   try{
    response=await request(prefix+plan.path,{method:'POST',redirect:'manual',headers:{'content-type':'application/json'},body:plan.body,signal:AbortSignal.timeout(60000)},'V16_RETAINED_DEPLOY',at);
    if(response?.ok!==true||response.redirected!==false||response.headers?.get('retry-after')!=null)fail('PUBLIC_HTTP');
    body=await response.json();
   }catch{fail('PUBLIC_DEPLOY_RESULT_UNKNOWN_NO_RETRY')}
   if(!okEnvelope(body)||!validUuid(body.result?.id))fail('PUBLIC_DEPLOY_ACK_UNKNOWN_NO_RETRY');
   const ackHash=deploymentCommitment(body.result.id);report('V16_RETAINED_DEPLOY_ACK_NOT_FINAL',{digest:ackHash});
   mutationRate(response.headers,pre,report,0);confirmBracket(pre,await fresh(),report);
   phase='FINAL_READBACK';await auth();
   const result=v16.verifyOffline1121RetainedActivation({plan,observation:snapshot(await readAfter()),notBefore:at,ackHash});
   phase='HEALTH';await auth();await readPublicUpdateHealth({origin:target.origin,authorize,publicGet,window});
   phase='FINAL_QUOTA';await quota();await auth();
   return Object.freeze({...result,state:'entry-1121-retained-activation-verified-offline',healthVerified:true,unauthenticatedRefused:true,versionUploads:0,deploymentPosts:1,configurationWrites:0,rowsWritten:0,realDeviceVerified:false});
  }catch(err){if(sent)report('V16_RETAINED_STOP_NO_RETRY',{phase,mutationAttempts:1,retryAllowed:false});throw err}
 };
}

function createPublicUpdateSequence({input,workerId,pack,pins,activationAt,recovery,entryResume,retainResume,readPolicy,authorize,authorizeEntryMutation,measure,readBefore,readCreated,readAfter,request,publicGet,fresh,reserve,clock=Date.now,report=()=>{}}={},entryMode){
 if(pins?.practiceRewardsTransition==='probe')fail('PRACTICE_REWARDS_PROBE_READ_ONLY');
 if(entryMode&&(recovery!==undefined||typeof authorizeEntryMutation!=='function')||entryResume!==undefined&&(entryMode!==true||recovery!==undefined))fail('ENTRY_SEQUENCE_SCOPE');
 const t01Mode=({t01Register:'register',t01Activate:'activate',t01Retain:'retain'})[entryMode];
 if(t01Mode&&(recovery!==undefined||entryResume!==undefined||retainResume!==undefined||!pins?.sourceRevision))fail('T01_SEQUENCE_SCOPE');
 const resuming=entryMode==='retain1121Resume',retain1121=entryMode==='retain1121'||resuming||!!t01Mode,retain=entryMode==='retain'||retain1121,entry1121=entryMode==='entry1121';
 if(resuming!==Boolean(retainResume)||resuming&&(recovery!==undefined||entryResume!==undefined))fail('ENTRY_1121_RETAIN_RESUME_SCOPE');
 const v16=entry1121||retain1121?require('./app-native-production-normal-deployment.cjs'):null;
 if(entry1121||retain1121){
  require('./app-native-production-1121.cjs').proposedBindings(activationAt);
  if(!resuming&&pack?.activationAt!==activationAt||recovery!==undefined||entryResume!==undefined||readPolicy!==undefined)fail('ENTRY_1121_SEQUENCE_SCOPE');
 }
 const prepare=t01Mode?o=>v16.prepareOfflineT01Upload({...o,mode:t01Mode}):retain1121?v16.prepareOffline1121RetainUpload:entry1121?v16.prepareOffline1121Upload:retain?prepareOfflineEntryOrdinaryUpload:entryMode?prepareOfflineEntryReleaseUpload:preparePublicOrdinaryUpdate,verifyCreated=t01Mode?v16.verifyOfflineT01Created:retain1121?v16.verifyOffline1121RetainCreated:entry1121?v16.verifyOffline1121Created:retain?verifyOfflineEntryOrdinaryCreated:entryMode?verifyOfflineEntryReleaseCreated:verifyPublicOrdinaryCreated,prepareActivation=t01Mode?v16.prepareOfflineT01Activation:retain1121?v16.prepareOffline1121RetainActivation:entry1121?v16.prepareOffline1121Activation:retain?prepareOfflineEntryOrdinaryActivation:entryMode?prepareOfflineEntryReleaseActivation:preparePublicOrdinaryActivation,verifyActivation=t01Mode?v16.verifyOfflineT01Activation:retain1121?v16.verifyOffline1121RetainActivation:entry1121?v16.verifyOffline1121Activation:retain?verifyOfflineEntryOrdinaryActivation:entryMode?verifyOfflineEntryReleaseActivation:verifyPublicOrdinaryActivation;
 if([authorize,authorize?.assertLocal,measure,readBefore,readCreated,readAfter,request,publicGet,fresh,reserve,clock,report].some(v=>typeof v!=='function'))fail('PUBLIC_SEQUENCE_SCOPE');
 const target=validateProductionTarget(input),prefix='https://api.cloudflare.com/client/v4/accounts/'+target.accountId+'/';
 let attempted=false;
 return async()=>{
  if(attempted)fail('PUBLIC_REPEAT_NO_RETRY');attempted=true;
  const start=clock(),window=()=>{const n=clock();if(!Number.isSafeInteger(n)||n<start||n-start>300000||new Date(n).toISOString().slice(0,10)!==new Date(start).toISOString().slice(0,10))fail('PUBLIC_WINDOW');return n};
  const auth=async()=>{window();if(await authorize()!==true)fail('PUBLIC_AUTHORITY');window()};
  const snapshot=x=>{if(!Number.isSafeInteger(x?.now)||x.now<start||x.now>window())fail('PUBLIC_OBSERVATION');return x};
  const health=(after=false)=>readPublicUpdateHealth({origin:target.origin,authorize,publicGet,window,...(t01Mode?{t01:{active:t01Mode==='retain'||t01Mode==='activate'&&after,revision:after&&t01Mode!=='register'?target.revision:pins.sourceRevision}}:{})});
  const strictQuota=async()=>{const q=await measure();verifyCombinedQuota(q,window(),readPolicy);return q};
  await auth();
  const initial=await strictQuota();await auth();verifyCombinedQuota(initial,window(),readPolicy);
  await health();
  const before=snapshot(await readBefore()),recovering=recovery!==undefined||entryResume!==undefined||resuming,retained=retainResume??entryResume?.witness??recovery;
  const candidate=recovering?{sourceVersionHash:pins.activeVersionHash,sourceDeploymentHash:pins.activeDeploymentHash,packageDigest:retained.packageDigest,assetDigest:retained.assetDigest}:await prepare({input,workerId,before,pack,pins,...(entry1121||retain1121?{activationAt}:{})});
  if(t01Mode==='register'&&pins.registrationDirect===true){
   const path='workers/scripts/'+spec.worker+'?bindings_inherit=strict';
   if(candidate.path!==path||candidate.method!=='PUT'||!(candidate.form instanceof FormData))fail('T01_DIRECT_SCOPE');
   await auth();const q=await strictQuota();await auth();
   if(await authorizeEntryMutation('REGISTER_DIRECT',Object.freeze({revision:target.revision,sourceVersionHash:candidate.sourceVersionHash,sourceDeploymentHash:candidate.sourceDeploymentHash,packageDigest:candidate.packageDigest,assetDigest:candidate.assetDigest,activationAt,t01Mode,sourceRevision:pins.sourceRevision,...rewards.fields(pins)}))!==true)fail('T01_DIRECT_AUTHORITY');
   if(reserve(1,36)!==true)fail('PUBLIC_BUDGET');
   const pre=await fresh();requireFresh(pre,window());verifyCombinedQuota(q,window(),readPolicy);authorize.assertLocal();const at=window();
   report('T01_DIRECT_REGISTER_INTENT',{sourceVersionHash:candidate.sourceVersionHash,sourceDeploymentHash:candidate.sourceDeploymentHash,packageDigest:candidate.packageDigest,assetDigest:candidate.assetDigest,intentAt:at,activationAt,...rewards.fields(pins)});
   try{
    let response,body;try{response=await request(prefix+path,{method:'PUT',redirect:'manual',body:candidate.form,signal:AbortSignal.timeout(60000)},'T01_DIRECT_REGISTER');if(response?.ok!==true||response.redirected!==false||response.headers?.get('retry-after')!=null)fail('T01_DIRECT_HTTP');body=await response.json();}catch{fail('T01_DIRECT_RESULT_UNKNOWN_NO_RETRY')}
    // Optional response metadata must never contradict the exact readback.
    // Only the mandatory immutable full observation below establishes V33.
    const ack=body?.result,object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
    if(response.status!==200||!okEnvelope(body)||!object(ack)||
       Object.hasOwn(ack,'id')&&ack.id!==spec.worker||Object.hasOwn(ack,'has_assets')&&ack.has_assets!==true||
       Object.hasOwn(ack,'cache_options')&&(!object(ack.cache_options)||Object.hasOwn(ack.cache_options,'enabled')&&ack.cache_options.enabled!==false)||
       Object.hasOwn(ack,'migration_tag')&&ack.migration_tag!==require('./production-t01-do-transition.cjs').TAG)fail('T01_DIRECT_ACK_UNKNOWN_NO_RETRY');
    report('T01_DIRECT_REGISTER_ACK_NOT_FINAL',{status:response.status});mutationRate(response.headers,pre,report,0);confirmBracket(pre,await fresh(),report);
    await auth();const after=snapshot(await readAfter(null)),observed=v16.verifyOfflineT01DirectRegistration({candidate,observation:after,notBefore:at});
    await auth();await health(true);await strictQuota();await auth();
    report('T01_DIRECT_REGISTER_VERIFIED',{versionHash:observed.versionHash,deploymentHash:observed.deploymentHash,packageDigest:candidate.packageDigest,namespaceHash:observed.namespaceHash});
    return Object.freeze({...observed,state:'t01-register-offline-verified',healthVerified:true,unauthenticatedRefused:true,versionUploads:1,deploymentPosts:0,configurationWrites:0,versionBindingAdditions:0,activationAt,...rewards.fields(pins),rowsWritten:0,realDeviceVerified:false,remoteAuthorized:false,retryAllowed:false});
   }catch(e){report('PUBLIC_STOP_NO_RETRY',{phase:'REGISTER_DIRECT',mutationAttempts:1,retryAllowed:false});throw e;}
  }
  // Mutation calls are fixed to these two exact paths; never retry, issue
  // setup/configuration changes, or automatically roll back a live system.
  let phase=recovering?'CREATED_READBACK':'UPLOAD',sent=0;
  const send=async(plan,remaining)=>{
   const upload=phase==='UPLOAD',path='workers/scripts/'+spec.worker+(upload?'/versions?bindings_inherit=strict':'/deployments');
   if(plan?.path!==path||plan.method!=='POST'||(upload?!(plan.form instanceof FormData):typeof plan.body!=='string'))fail('PUBLIC_REQUEST_SCOPE');
   await auth();
   const q=await strictQuota();await auth();
   if(entryMode&&await authorizeEntryMutation(phase,Object.freeze({revision:target.revision,sourceVersionHash:candidate.sourceVersionHash,sourceDeploymentHash:candidate.sourceDeploymentHash,packageDigest:candidate.packageDigest,assetDigest:candidate.assetDigest,...(entry1121||retain1121?{activationAt}:{}),...(pins.miniappLinkTransition?{miniappLinkTransition:pins.miniappLinkTransition}:{}),...(resuming?{createdVersionHash:retained.createdVersionHash}:{}),...(t01Mode?{t01Mode,sourceRevision:pins.sourceRevision,...(pins.t01Namespace?{t01NamespaceHash:require('node:crypto').createHash('sha256').update(pins.t01Namespace).digest('hex')}:{})}:{}),...rewards.fields(pins)}))!==true)fail('ENTRY_MUTATION_AUTHORITY');
   if(reserve(remaining+1,upload?36:18)!==true)fail('PUBLIC_BUDGET');
   const pre=await fresh();requireFresh(pre,window());verifyCombinedQuota(q,window(),readPolicy);authorize.assertLocal();
   const at=window();
   // Reserve the entire existing 60s request window before the fixed cutoff.
   // A late provider switch is independently rejected on readback; no retry.
   if(entry1121&&at+60000>=Date.parse(activationAt))fail('ENTRY_1121_MUTATION_BOUNDARY');
   report('PUBLIC_'+phase+'_INTENT',{sourceVersionHash:candidate.sourceVersionHash,sourceDeploymentHash:candidate.sourceDeploymentHash,packageDigest:candidate.packageDigest,assetDigest:candidate.assetDigest,...(entryMode?{intentAt:at}:{}),...(entry1121||retain1121?{activationAt}:{}),...rewards.fields(pins)});
   sent++;
   let response,body;
   try{
    response=await request(prefix+path,{method:'POST',redirect:'manual',...(upload?{body:plan.form}:{headers:{'content-type':'application/json'},body:plan.body}),signal:AbortSignal.timeout(60000)},'PUBLIC_'+phase);
    if(response?.ok!==true||response.redirected!==false||response.headers?.get('retry-after')!=null)fail('PUBLIC_HTTP');
    body=await response.json();
   }catch{fail('PUBLIC_'+phase+'_RESULT_UNKNOWN_NO_RETRY')}
   if(!okEnvelope(body)||!validUuid(body.result?.id)||upload&&body.result.number!==candidate.sourceVersion+1)fail('PUBLIC_'+phase+'_ACK_UNKNOWN_NO_RETRY');
   const id=body.result.id,digest=upload?versionHash(id):deploymentCommitment(id);
   report('PUBLIC_'+phase+'_ACK_NOT_FINAL',{digest});
   mutationRate(response.headers,pre,report,remaining);confirmBracket(pre,await fresh(),report);
   await auth();
   return {id,digest,at};
  };
  try{
   let uploaded,activation;
   if(recovering){
    activation=resuming?v16.prepareOffline1121RetainResume({input,workerId,observation:before,pack,pins,activationAt,witness:retained}):entryResume?require('./app-native-production-normal-deployment.cjs').prepareOfflineEntryResumeActivation({input,workerId,observation:before,pack,pins,witness:entryResume.witness,scope:entryResume.scope}):preparePublicOrdinaryRecovery({input,workerId,observation:before,pins,recovery});
    uploaded={id:before.created.id,digest:resuming?retained.createdVersionHash:entryResume?retained.uploadAckHash:retained.versionHash};
    report('PUBLIC_EXISTING_VERSION_VERIFIED',{versionHash:uploaded.digest,packageDigest:retained.packageDigest,assetDigest:retained.assetDigest});
   }else{
    uploaded=await send(candidate,1);
    phase='CREATED_READBACK';
    const created=snapshot(await readCreated(uploaded.id));
    if(created.created?.id!==uploaded.id||Date.parse(created.created.created_on)<uploaded.at)fail('PUBLIC_UPLOAD_READBACK_ID');
    const verified=verifyCreated({candidate,observation:created});
    if(verified.createdVersionHash!==uploaded.digest)fail('PUBLIC_UPLOAD_READBACK_ID');
    activation=prepareActivation({candidate,observation:created});
   }
   phase='DEPLOY';
   const deployed=await send(activation,0);
   phase='FINAL_READBACK';
   const after=snapshot(await readAfter(uploaded.id));
   const observed=verifyActivation({plan:activation,observation:after,notBefore:deployed.at});
   if(observed.deploymentHash!==deployed.digest||observed.versionHash!==uploaded.digest)fail('PUBLIC_DEPLOY_READBACK_ID');
   phase='HEALTH';await auth();await health(true);
   phase='FINAL_QUOTA';await strictQuota();await auth();
   const {rollbackPlan,...safe}=observed;
   return Object.freeze({...safe,...(entryMode===true?{activationEvidence:observed}:{}),state:t01Mode?'t01-'+t01Mode+'-offline-verified':resuming?'entry-1121-retain-resume-offline-verified':retain1121?'entry-1121-retain-update-offline-verified':entry1121?'entry-1121-update-offline-verified':retain?'entry-ordinary-code-update-offline-verified':entryMode?'entry-code-update-offline-verified':'public-code-update-verified',healthVerified:true,unauthenticatedRefused:true,versionUploads:recovering?0:1,deploymentPosts:1,configurationWrites:0,...(entry1121?{versionBindingAdditions:4,activationAt}:retain1121?{versionBindingAdditions:!resuming&&(pins.miniappLinkTransition==='enable'||pins.practiceRewardsTransition==='enable')?1:0,activationAt,...rewards.fields(pins),...(pins.practiceRewardsTransition==='disable'?{versionBindingRemovals:resuming?0:1}:{}),...(pins.miniappLinkTransition?{miniappLinkTransition:pins.miniappLinkTransition,...(resuming?{retainedVersionBindingAdditions:pins.miniappLinkTransition==='enable'?1:0}:{})}:{})}:{}),...(t01Mode?{versionBindingAdditions:t01Mode==='activate'?1:0,automaticRollbackAllowed:false}:{}),rowsWritten:0,realDeviceVerified:false,remoteAuthorized:false,retryAllowed:false});
  }catch(e){
   if(sent)report('PUBLIC_STOP_NO_RETRY',{phase,mutationAttempts:sent,retryAllowed:false});
   throw e;
  }
 };
}

// #731: bounded recovery execution of the already verified fixed transition.
// Reuse the same measured quota / REST bracket / exact acknowledgement /
// observation gates as public updates. No upload, DDL, automatic retry or
// implicit menu recovery. This factory is not a credentialed CLI route.
function createOfflineEntryRecoverySequence({input,workerId,pack,pins,witness,scope,authorize,authorizeMutation,measure,readBefore,readCron,readAfter,request,publicGet,fresh,reserve,clock=Date.now,report=()=>{}}={}){
 if([authorize,authorize?.assertLocal,authorizeMutation,measure,readBefore,readCron,readAfter,request,publicGet,fresh,reserve,clock,report].some(v=>typeof v!=='function'))fail('ENTRY_RECOVERY_SEQUENCE_SCOPE');
 const target=validateProductionTarget(input),prefix='https://api.cloudflare.com/client/v4/accounts/'+target.accountId+'/',sp='workers/scripts/'+spec.worker;
 let attempted=false;
 return async()=>{
  if(attempted)fail('ENTRY_RECOVERY_REPEAT_NO_RETRY');attempted=true;
  const start=clock(),window=()=>{const n=clock();if(!Number.isSafeInteger(n)||n<start||n-start>300000||new Date(n).toISOString().slice(0,10)!==new Date(start).toISOString().slice(0,10))fail('ENTRY_RECOVERY_WINDOW');return n};
  const auth=async()=>{window();if(await authorize()!==true)fail('ENTRY_RECOVERY_AUTHORITY');window()};
  const snap=x=>{if(!Number.isSafeInteger(x?.now)||x.now<start||x.now>window())fail('ENTRY_RECOVERY_OBSERVATION');return x};
  const quota=async()=>{const q=await measure();verifyCombinedQuota(q,window());return q};
  let phase='BEFORE',sent=0,ack=0,cronRestored=false;
  const send=async(plan,remaining)=>{
   const cron=phase==='CRON',path=sp+(cron?'/schedules':'/deployments'),method=cron?'PUT':'POST';
   if(plan?.path!==path||plan.method!==method||typeof plan.body!=='string'||cron&&plan.body!==JSON.stringify([{cron:'0 15 * * *'},{cron:'0-9 3 * * *'}]))fail('ENTRY_RECOVERY_REQUEST_SCOPE');
   await auth();const q=await quota();await auth();
   if(await authorizeMutation(phase,Object.freeze({sourceRunId:scope.sourceRunId,activeVersionHash:scope.activeVersionHash,activeDeploymentHash:scope.activeDeploymentHash,priorVersionHash:scope.priorVersionHash}))!==true)fail('ENTRY_RECOVERY_MUTATION_AUTHORITY');
   if(reserve(remaining+1,cron?36:18)!==true)fail('ENTRY_RECOVERY_BUDGET');
   const pre=await fresh();requireFresh(pre,window());verifyCombinedQuota(q,window());authorize.assertLocal();
   const at=window();report('ENTRY_RECOVERY_'+phase+'_INTENT',{sourceRunId:scope.sourceRunId,activeVersionHash:scope.activeVersionHash,priorVersionHash:scope.priorVersionHash,intentAt:at});sent++;
   let response,b;
   try{response=await request(prefix+path,{method,redirect:'manual',headers:{'content-type':'application/json'},body:plan.body,signal:AbortSignal.timeout(60000)},'ENTRY_RECOVERY_'+phase);
    if(response?.ok!==true||response.redirected!==false||response.headers?.get('retry-after')!=null)fail('ENTRY_RECOVERY_HTTP');b=await response.json();
   }catch{fail('ENTRY_RECOVERY_'+phase+'_RESULT_UNKNOWN_NO_RETRY')}
   if(!okEnvelope(b)|| (cron? !Array.isArray(b.result?.schedules)||JSON.stringify(b.result.schedules.map(v=>v?.cron).sort())!==JSON.stringify(['0 15 * * *','0-9 3 * * *'].sort()):!validUuid(b.result?.id)))fail('ENTRY_RECOVERY_'+phase+'_ACK_UNKNOWN_NO_RETRY');
   const digest=cron?null:deploymentCommitment(b.result.id);ack++;report('ENTRY_RECOVERY_'+phase+'_ACK_NOT_FINAL',cron?{cronCount:2}:{digest});
   mutationRate(response.headers,pre,report,remaining);confirmBracket(pre,await fresh(),report);await auth();return {at,digest};
  };
  try{
   await auth();const q=await quota();await auth();verifyCombinedQuota(q,window());
   const before=snap(await readBefore()),recovery=prepareOfflineEntryRecoveryTransition({input,workerId,observation:before,pack,pins,witness,scope});
   let stopped=before;
   if(recovery.cronPlan){phase='CRON';await send(recovery.cronPlan,1);phase='CRON_READBACK';stopped=snap(await readCron());}
   const plan=prepareOfflineEntryRecoveryRollback({recovery,observation:stopped});cronRestored=true;
   phase='ROLLBACK';const done=await send(plan,0);
   phase='ROLLBACK_READBACK';const observed=verifyOfflineEntryRecoveryRollback({recovery,plan,observation:snap(await readAfter()),notBefore:done.at});
   if(observed.deploymentHash!==done.digest||observed.versionHash!==scope.priorVersionHash)fail('ENTRY_RECOVERY_READBACK_ID');
   phase='HEALTH';await auth();
   const read=async(path,status)=>{window();authorize.assertLocal();const r=await publicGet(target.origin+path,{method:'GET',redirect:'manual',headers:{accept:'application/json',origin:target.origin,'x-zs-request':'1'},signal:AbortSignal.timeout(15000)});if(r?.status!==status||r.redirected!==false||r.headers?.get('retry-after')!=null)fail('PUBLIC_HEALTH_HTTP');return r.json()};
   const h=await read('/d1-app/v1/health',200);
   if(h?.ok!==true||h.service!=='production-normal-candidate'||h.setupEnabled!==false||!['d1','businessEnabled','scheduleEnabled','longSessionEnabled','developerEnabled','developerPinEnabled','developerMasterEnabled','lastAccessEnabled'].every(k=>h[k]===true))fail('PUBLIC_HEALTH');
   const denied=await read('/d1-app/v1/auth/session',401);if(denied?.ok!==false||denied.error!=='unauthorized')fail('PUBLIC_ANONYMOUS');
   phase='FINAL_QUOTA';await quota();await auth();
   return Object.freeze({...observed,state:'entry-code-cron-recovery-offline-verified',healthVerified:true,unauthenticatedRefused:true,configurationWrites:recovery.cronPlan?1:0,deploymentPosts:1,versionUploads:0,rowsWritten:0,menuReconciliationRequired:true,providerQuiescenceVerified:false,realDeviceVerified:false,remoteAuthorized:false,retryAllowed:false});
  }catch(e){if(sent)report('ENTRY_RECOVERY_STOP_NO_RETRY',{phase,mutationAttempts:sent,acknowledgements:ack,oldCronVerified:cronRestored,retryAllowed:false});throw e;}
 };
}

function createOrdinaryClosedUpdateSequence(options){return createOrdinarySequence(options,false)}
// Offline candidate only: no credentialed runner selects this path.
function createInitialReleaseClosedSequence(options){return createOrdinarySequence(options,true)}
function createOrdinarySequence({input,workerId,pack,prior,readPrior,transfer,put,readAfter,clock=Date.now}={},initialRelease){
 if([readPrior,transfer,put,readAfter,clock].some(x=>typeof x!=='function'))fail('ORDINARY_SEQUENCE_SCOPE');
 let schemaDigest=null;
 const check=async()=>{
  const x=await readPrior(),now=clock();
  const schema=verifyOrdinaryClosedSurface({input,workerId,observation:x});
  if(schemaDigest!==null&&schemaDigest!==schema.catalogDigest)fail('ORDINARY_SCHEMA_CHANGED');schemaDigest=schema.catalogDigest;
  verifyOrdinaryPriorUnchanged({prior,versions:x?.versions,deployments:x?.deployments,now});
  const args={input,prior,priorBindings:x?.bindings,priorSecretList:x?.secrets,lastAccessSchemaVerified:true};
  const plan=ordinaryBindingPlan(args);
  const priorExpected=plan.expected.map(b=>b.name==='ZS_APP_PRODUCTION_REVISION'?{...b,text:prior.priorRevision}:b);
  verifyBindings({expected:priorExpected},x.settings.bindings,x.secrets);
  return args;
 };
 return createClosedUpdateSequence({
  beforeTransfer:async()=>{await check();return true},
  transfer,
  prepare:async assetJwt=>(initialRelease?prepareInitialReleaseClosedUpload:prepareOrdinaryClosedUpload)({...await check(),pack,assetJwt}),
  put:upload=>put(upload,schemaDigest),
  verify:async(upload,notBefore)=>{
   const x=await readAfter(),now=clock();
   const schema=verifyOrdinaryClosedSurface({input,workerId,observation:x});
   if(schema.catalogDigest!==schemaDigest)fail('ORDINARY_SCHEMA_CHANGED');
   const id=x?.afterVersions?.result?.find(v=>v.number===prior.priorNumber+1)?.id;
   const result=(initialRelease?verifyInitialReleaseClosedReadback:verifyOrdinaryClosedReadback)({upload,pack,version:x?.version,id,bindings:x?.bindings,secrets:x?.secrets,afterVersions:x?.afterVersions,afterDeployments:x?.afterDeployments,notBefore,now});
   // The closed-surface check above already proves the runtime settings
   // using the fixed version and script evidence, including all conflicts.
   verifyBindings(upload,x.settings.bindings,x.secrets);
   return Object.freeze({...result,publicationAllowed:false,releaseAllowed:false});
  }
 });
}
// Ordinary closed code-only observation adapter. Reuses the existing scoped
// GET client, strict account quota and same-token SQL brackets. No public
// invocation, business SELECT, Workflow/DO analytics, asset transfer or PUT.
// The caller must provide actual per-run authorization and shared exclusion;
// this adapter is not exposed by the historical CLI and grants no authority.
// Readback is independently approved, never a substitute for a consumed
// write permit. The owner record must contain the exact sole intent witness
// copied from the terminal source run log by the operator; this module checks
// its provenance pins, not the archived log bytes. The result is observation
// only even if the source request might still be processed later.
async function ordinaryReadbackAuthorization(options){return readbackAuthorizationFor(options,false)}
// GEN38: explicit, mutually exclusive readback modes in the existing workflow.
function normalReadbackMode(event){
 const ordinary=event?.inputs?.ordinary_readback,initial=event?.inputs?.initial_release_readback;
 if([ordinary,initial].some(v=>v!==undefined&&v!=='true'&&v!=='false')||ordinary==='true'&&initial==='true')fail('READBACK_MODE');
 return initial==='true'?'initial-release':ordinary==='true'?'ordinary':'legacy';
}
async function initialReleaseReadbackAuthorization(options){return readbackAuthorizationFor(options,true)}
async function readbackAuthorizationFor({env,event,proveMain,fetcher=fetch,clock=Date.now,report=()=>{}}={},initialRelease){
 const initialKinds={permit:'zs-prod-initial-release-readback-permit-v1',approval:'zs-prod-initial-release-readback-approval-v1',evidence:'zs-prod-initial-release-readback-source-witness-v1'};
 const initialUnknownKinds={permit:'zs-prod-initial-release-readback-unknown-quota-permit-v1',approval:'zs-prod-initial-release-readback-unknown-quota-approval-v1'};
 const validateWitness=initialRelease?verifyInitialReleaseClosedRecoveryWitness:verifyOrdinaryRecoveryWitness;
 const rev=env?.GITHUB_SHA,runId=Number(env?.GITHUB_RUN_ID),runNumber=Number(env?.GITHUB_RUN_NUMBER),id=Number(event?.inputs?.permit_record);
 const rb='.github/workflows/app-native-production-normal-readback.yml',rbId=442284342;
 if(env?.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repositoryId)||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='diagnose'||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_ACTOR!==owner||env.GITHUB_WORKFLOW_REF!==repo+'/'+rb+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==rev||!sha40(rev)||env.ZS_APP_PROD_EXPECTED_SHA!==rev||event?.repository?.id!==repositoryId||event.sender?.id!==ownerId||event.sender.login!==owner||event.inputs?.expected_sha!==rev||normalReadbackMode(event)!==(initialRelease?'initial-release':'ordinary')||!['main','refs/heads/main'].includes(event.ref)||!pos(id)||!pos(runId)||!pos(runNumber)||!['ZS_APP_PROD_FREE_CONFIRMED','ZS_APP_PROD_SCOPE_CONFIRMED','ZS_APP_PROD_ZONE_SCOPE_CONFIRMED'].every(k=>env[k]==='true')||!/^\S{20,500}$/.test(env.GITHUB_TOKEN||'')||typeof proveMain!=='function')fail('READBACK_AUTHORIZATION');
 let at=null,deadline=null,original=null,pin=null,failed=false,claimed=false,readbackRecords=null,busy=false;
 const get=(p,stage)=>ordinaryGithubEvidenceRead({fetcher,token:env.GITHUB_TOKEN,p,stage,report,stopOnLimit:initialRelease});
 const comment=(c,n)=>c?.id===n&&c.issue_url==='https://api.github.com/repos/'+repo+'/issues/517'&&c.author_association==='OWNER'&&c.user?.id===ownerId&&c.user.login===owner&&c.user.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&typeof c.body==='string'&&c.body.length<=4096;
 const body=c=>{try{return JSON.parse(c.body)}catch{fail('READBACK_PERMIT')}};
 const baseRun=(r,id,workflowId,revision,file)=>r?.id===id&&r.workflow_id===workflowId&&r.run_attempt===1&&r.head_sha===revision&&r.head_branch==='main'&&r.event==='workflow_dispatch'&&[file,file+'@main',file+'@refs/heads/main'].includes(r.path)&&r.actor?.id===ownerId&&r.triggering_actor?.id===ownerId&&r.repository?.id===repositoryId&&r.repository?.full_name===repo&&r.head_repository?.id===repositoryId;
 const authorize=async()=>{
  at=null;if(failed||busy){failed=true;fail('READBACK_AUTHORIZATION_TERMINAL')}busy=true;
  try{
   if(await proveMain(rev)!==true)fail('MAIN_CHANGED');
   const c=await get('/issues/comments/'+id,'READBACK_PERMIT');if(!comment(c,id)||original!==null&&original!==c.body)fail('READBACK_PERMIT');
   const p=body(c),w=validateWitness(p?.witness);
   const initialUnknown=initialRelease&&p?.kind===initialUnknownKinds.permit;
   const expected={kind:initialRelease?(initialUnknown?initialUnknownKinds.permit:initialKinds.permit):isReusableReadback(p)?reusableReadbackKind:isUnknownReadback(p)?readbackUnknownKind:'zs-prod-ordinary-readback-permit-v1',revision:rev,workflowId:rbId,runNumber,sourceRunId:p?.sourceRunId,sourcePermitId:p?.sourcePermitId,witness:p?.witness,...(initialRelease?{approvalRecord:p?.approvalRecord,evidenceRecord:p?.evidenceRecord,...(initialUnknown?reusableReadbackLimits:{})}:isUnknownReadback(p)?readbackPolicyFor(p):{}),validUntil:p?.validUntil};
   if(initialRelease&&(!pos(p.approvalRecord)||!pos(p.evidenceRecord)||new Set([id,p.sourcePermitId,p.approvalRecord,p.evidenceRecord]).size!==4))fail('INITIAL_RELEASE_READBACK_SCOPE');
   if(!exactKeys(p,expected)||w.targetHash!==targetHash||!pos(p.sourceRunId)||!pos(p.sourcePermitId)||p.sourceRunId===runId||p.sourcePermitId===id)fail('READBACK_PERMIT');
   if(p.kind===readbackUnknownKind&&(id!==7472689050||runNumber!==8))fail('READBACK_LEGACY_CONSUMED');
   if(isReusableReadback(p)&&(!pos(p.approvalRecord)||!pos(p.evidenceRecord)||new Set([id,p.sourcePermitId,p.approvalRecord,p.evidenceRecord]).size!==4||p.sourceRunId===47751453628||p.sourcePermitId===7472019144))fail('READBACK_REUSABLE_SCOPE');
   const current=await get('/actions/runs/'+runId,'READBACK_RUN');
   if(!baseRun(current,runId,rbId,rev,rb)||current.run_number!==runNumber||current.status!=='in_progress'||current.conclusion!==null)fail('READBACK_RUN');
   const now=clock(),until=Date.parse(p.validUntil),created=Date.parse(c.created_at),currentCreated=Date.parse(current.created_at);
   if(![now,until,created,currentCreated].every(Number.isFinite)||new Date(until).toISOString()!==p.validUntil||created>currentCreated||currentCreated>now||until<=now||until-created>3600000)fail('READBACK_WINDOW');
   if(!pin){
    const source=await get('/actions/runs/'+p.sourceRunId,'SOURCE_RUN'),sc=await get('/issues/comments/'+p.sourcePermitId,'SOURCE_PERMIT');
    const sourceIdentity=initialRelease?source?.id===p.sourceRunId&&source.workflow_id===ordinaryWorkflowId&&source.run_attempt===1&&source.head_sha===w.revision&&source.head_branch==='production'&&source.event==='push'&&[workflow,workflow+'@production',workflow+'@refs/heads/production'].includes(source.path)&&source.actor?.id===ownerId&&source.triggering_actor?.id===ownerId&&source.repository?.id===repositoryId&&source.repository?.full_name===repo&&source.head_repository?.id===repositoryId:baseRun(source,p.sourceRunId,ordinaryWorkflowId,w.revision,workflow);
    if(!sourceIdentity||source.status!=='completed'||!['failure','cancelled','timed_out'].includes(source.conclusion)||!pos(source.run_number)||source.run_number<=4||!comment(sc,p.sourcePermitId))fail('READBACK_SOURCE');
    const sp=body(sc),sourceScope={revision:w.revision,workflowId:ordinaryWorkflowId,runNumber:source.run_number,targetHash,priorVersionHash:w.priorVersionHash,priorDeploymentHash:w.priorDeploymentHash,priorRevision:w.priorRevision,...(initialRelease?{previousProductionRevision:sp?.previousProductionRevision}:{})},sourceKind=initialRelease?pushKindForPermit(sp):null,expectedSource=initialRelease&&initialReleasePushKinds.includes(sourceKind)?pushPermitExpected(sourceKind,sp,sourceScope):ordinaryPermitExpected(sp,sourceScope);
    if(initialRelease&&(!initialReleasePushKinds.includes(sourceKind)||!pushRunAllowed(sourceKind,source.run_number)||!sha40(sp.previousProductionRevision)||sp.previousProductionRevision===w.revision||source.run_number<=10||[p.approvalRecord,p.evidenceRecord].includes(sp.approvalRecord)))fail('INITIAL_RELEASE_READBACK_SOURCE');
    if(!exactKeys(sp,expectedSource)||!pos(sp.approvalRecord)||[id,p.sourcePermitId].includes(sp.approvalRecord))fail('READBACK_SOURCE_PERMIT');
    const sa=await get('/issues/comments/'+sp.approvalRecord,'SOURCE_APPROVAL'),expectedApproval=initialRelease?pushApprovalExpected(sourceKind,sourceScope):ordinaryApprovalExpected(sp,sourceScope);
    const sourceCreated=Date.parse(source.created_at),sourceEnd=Date.parse(source.updated_at),sourcePermitAt=Date.parse(sc.created_at),sourceUntil=Date.parse(sp.validUntil),approved=Date.parse(sa?.created_at);
    if(!comment(sa,sp.approvalRecord)||!exactKeys(body(sa),expectedApproval)||![sourceCreated,sourceEnd,sourcePermitAt,sourceUntil,approved].every(Number.isFinite)||new Date(sourceUntil).toISOString()!==sp.validUntil||approved>sourcePermitAt||sourcePermitAt>sourceCreated||sourceCreated>w.notBefore||w.notBefore>=sourceUntil||w.notBefore>sourceEnd||sourceEnd>created||sourceUntil-sourcePermitAt>3600000)fail('READBACK_SOURCE_WINDOW');
    if(initialRelease){
     const e=await get('/issues/comments/'+p.evidenceRecord,'INITIAL_RELEASE_SOURCE_WITNESS'),a=await get('/issues/comments/'+p.approvalRecord,'INITIAL_RELEASE_READBACK_APPROVAL');
     const evidenceAt=Date.parse(e?.created_at),approvalAt=Date.parse(a?.created_at);
     if(!comment(e,p.evidenceRecord)||!comment(a,p.approvalRecord)||![evidenceAt,approvalAt].every(Number.isFinite)||sourceEnd>evidenceAt||evidenceAt>approvalAt||approvalAt>created)fail('INITIAL_RELEASE_READBACK_WINDOW');
     const er=body(e),ar=body(a),pins={sourceRunId:p.sourceRunId,sourceRunNumber:source.run_number,sourcePermitId:p.sourcePermitId,sourceApprovalId:sp.approvalRecord};
     const observed=validateWitness(er?.witness);
     const intent={kind:'zs-prod-initial-release-authorized-intent-v1',...pins,sourceRevision:w.revision,targetHash,witnessDigest:require('node:crypto').createHash('sha256').update(JSON.stringify(w)).digest('hex')};
     if(!exactKeys(er,{kind:initialKinds.evidence,...pins,soleIntentCount:1,authorizedIntentCount:1,witness:er?.witness,authorizationIntent:er?.authorizationIntent})||!exactKeys(w,observed)||!exactKeys(er.authorizationIntent,intent))fail('INITIAL_RELEASE_READBACK_WITNESS');
     if(!exactKeys(ar,{kind:initialUnknown?initialUnknownKinds.approval:initialKinds.approval,revision:rev,workflowId:rbId,runNumber,...pins,sourceRevision:w.revision,targetHash,evidenceRecord:p.evidenceRecord,...(initialUnknown?reusableReadbackLimits:{})}))fail('INITIAL_RELEASE_READBACK_APPROVAL');
     readbackRecords=Object.freeze([{id:p.evidenceRecord,stage:'INITIAL_RELEASE_SOURCE_WITNESS',body:e.body,created:e.created_at},{id:p.approvalRecord,stage:'INITIAL_RELEASE_READBACK_APPROVAL',body:a.body,created:a.created_at}].map(Object.freeze));
    }else if(isReusableReadback(p)){
     // Only future ordinary source runs. Keep #8 and earlier historical
     // recovery cases outside the newly approved exception.
     if(source.run_number<=8||[p.approvalRecord,p.evidenceRecord].includes(sp.approvalRecord))fail('READBACK_REUSABLE_SOURCE');
     const e=await get('/issues/comments/'+p.evidenceRecord,'READBACK_SOURCE_WITNESS'),a=await get('/issues/comments/'+p.approvalRecord,'READBACK_APPROVAL');
     const evidenceAt=Date.parse(e?.created_at),approvalAt=Date.parse(a?.created_at);
     if(!comment(e,p.evidenceRecord)||!comment(a,p.approvalRecord)||![evidenceAt,approvalAt].every(Number.isFinite)||sourceEnd>evidenceAt||evidenceAt>approvalAt||approvalAt>created)fail('READBACK_REUSABLE_WINDOW');
     const er=body(e),ar=body(a);
     const sourcePins={sourceRunId:p.sourceRunId,sourceRunNumber:source.run_number,sourcePermitId:p.sourcePermitId,sourceApprovalId:sp.approvalRecord};
     const observed=verifyOrdinaryRecoveryWitness(er?.witness);
     if(!exactKeys(er,{kind:reusableReadbackEvidenceKind,...sourcePins,soleIntentCount:1,authorizedIntentCount:1,witness:er?.witness,authorizationIntent:er?.authorizationIntent})||!exactKeys(w,observed)||!exactKeys(er.authorizationIntent,authorizedIntent(sourcePins,w)))fail('READBACK_REUSABLE_WITNESS');
     const approvedScope={kind:reusableReadbackApprovalKind,revision:rev,workflowId:rbId,runNumber,...sourcePins,sourceRevision:w.revision,targetHash:w.targetHash,evidenceRecord:p.evidenceRecord,...reusableReadbackLimits};
     if(!exactKeys(ar,approvedScope))fail('READBACK_REUSABLE_APPROVAL');
     readbackRecords=Object.freeze([{id:p.evidenceRecord,stage:'READBACK_SOURCE_WITNESS',body:e.body,created:e.created_at},{id:p.approvalRecord,stage:'READBACK_APPROVAL',body:a.body,created:a.created_at}].map(Object.freeze));
    }else if(isUnknownReadback(p)){
     if(p.sourceRunId!==47751453628||p.sourcePermitId!==7472019144||source.run_number!==8||source.conclusion!=='failure'||!isUnknownPermit(sp))fail('READBACK_UNKNOWN_SOURCE');
     const risk=await get('/issues/comments/'+readbackUnknownPolicy.riskRecord,'READBACK_UNKNOWN_POLICY'),evidence=await get('/issues/comments/'+readbackUnknownPolicy.evidenceRecord,'READBACK_UNKNOWN_EVIDENCE');
     const riskAt=Date.parse(risk?.created_at),evidenceAt=Date.parse(evidence?.created_at);
     if(!comment(risk,readbackUnknownPolicy.riskRecord)||!risk.body.includes('ユーザー原文「承認します。作業を継続して下さい。」')||!risk.body.includes('#8 run47751453628の読取り専用確認')||!risk.body.includes('固定catalog SELECT最大1回')||evidence?.id!==readbackUnknownPolicy.evidenceRecord||evidence.issue_url!=='https://api.github.com/repos/'+repo+'/issues/981'||evidence.author_association!=='OWNER'||evidence.user?.id!==ownerId||evidence.user?.login!==owner||evidence.user?.type!=='User'||evidence.created_at!==evidence.updated_at||evidence.minimized===true||typeof evidence.body!=='string'||evidence.body.length>8192||![riskAt,evidenceAt].every(Number.isFinite)||sourceEnd>evidenceAt||evidenceAt>riskAt||riskAt>created)fail('READBACK_UNKNOWN_POLICY');
     const blocks=[...evidence.body.matchAll(/\x60\x60\x60json\n([^\n]+)\n\x60\x60\x60/g)];
     if(blocks.length!==1)fail('READBACK_UNKNOWN_WITNESS');
     let logged;try{logged=verifyOrdinaryRecoveryWitness(JSON.parse(blocks[0][1]))}catch{fail('READBACK_UNKNOWN_WITNESS')}
     if(!exactKeys(w,logged))fail('READBACK_UNKNOWN_WITNESS');
    }
    pin=Object.freeze({revision:rev,witness:w,sourceRunId:p.sourceRunId,sourcePermitId:p.sourcePermitId,unknownReadbackApproved:initialUnknown||!initialRelease&&isUnknownReadback(p),readbackPolicy:initialUnknown?reusableReadbackLimits:!initialRelease&&isUnknownReadback(p)?Object.freeze(readbackPolicyFor(p)):null});
   }else if(initialRelease||isReusableReadback(p)){
    // Revalidate both live authorization records at every existing scope
    // checkpoint, including before catalog SELECT and final confirmation.
    // Only two GitHub reads per checkpoint; no new Cloudflare requests.
    if(!readbackRecords)fail('READBACK_REUSABLE_REVOKED');
    for(const saved of readbackRecords){
     const latest=await get('/issues/comments/'+saved.id,saved.stage);
     if(!comment(latest,saved.id)||latest.body!==saved.body||latest.created_at!==saved.created)fail('READBACK_REUSABLE_REVOKED');
    }
   }
   if(await proveMain(rev)!==true||clock()>=until)fail('MAIN_CHANGED');
   if(failed)fail('READBACK_AUTHORIZATION_TERMINAL');original=c.body;deadline=until;at=clock();return true;
  }catch(e){failed=true;throw e}finally{busy=false}
 };
 authorize.assertLocal=()=>{const n=clock();if(failed||busy||!Number.isFinite(at)||n<at||n-at>15000||n>=deadline)fail('LOCAL_PROOF');return true};
 (initialRelease?initialReleaseReadbackAuthorizations:ordinaryReadbackAuthorizations).set(authorize,{claim:()=>{authorize.assertLocal();if(claimed||!pin)fail('READBACK_CONSUMED');claimed=true;return pin}});
 return authorize;
}
function createOrdinaryContext({input,workerId,priorId,priorRevision,priorVersionHash,priorDeploymentHash,metadataProof,recoveryWitness,friendshipSubject,releaseUploadSubject,activationSubject,token,zoneToken,analytics,authorize,fetcher=fetch,clock=Date.now,report=()=>{}}={},initialReleaseRecovery=false){
 // Initial-release reconciliation is a distinct read-only contract. Until
 // separate source-run/permit authorization is connected, only the private
 // injected fixture may select it; no ordinary or write grant is accepted.
 const friendshipAuth=initialFriendshipAuthorizations.has(authorize),friendshipMode=friendshipSubject!==undefined;
 if(friendshipAuth!==friendshipMode||friendshipMode&&(!initialReleaseRecovery||metadataProof===undefined))fail('FRIENDSHIP_AUTHORITY');
 const releaseUploadAuth=initialReleaseUploadAuthorizations.has(authorize),releaseUploadMode=releaseUploadSubject!==undefined;
 if(releaseUploadAuth!==releaseUploadMode||releaseUploadMode&&(!initialReleaseRecovery||metadataProof===undefined||friendshipMode))fail('RELEASE_UPLOAD_AUTHORITY');
 const activationAuth=initialReleaseActivationAuthorizations.has(authorize),activationMode=activationSubject!==undefined;
 if(activationAuth!==activationMode||activationMode&&(!initialReleaseRecovery||metadataProof===undefined||friendshipMode||releaseUploadMode))fail('EXISTING_RELEASE_AUTHORITY');
 const initialReadAuth=initialReleaseReadbackAuthorizations.has(authorize)||friendshipAuth||releaseUploadAuth||activationAuth;
 if(initialReadAuth&&!initialReleaseRecovery||initialReleaseRecovery&&(recoveryWitness===undefined||initialReadAuth!==(metadataProof!==undefined)||ordinaryAuthorizations.has(authorize)||ordinaryReadbackAuthorizations.has(authorize)||initialReleasePushAuthorizations.has(authorize)))fail('INITIAL_RELEASE_READBACK_SCOPE');
 const recovery=recoveryWitness===undefined?null:(initialReleaseRecovery?verifyInitialReleaseClosedRecoveryWitness:verifyOrdinaryRecoveryWitness)(recoveryWitness);
 const recoveryInventory=initialReleaseRecovery?initialReleaseClosedRecoveryInventory:ordinaryRecoveryInventory;
 const verifyRecovery=initialReleaseRecovery?verifyInitialReleaseClosedRecovery:verifyOrdinaryRecovery;
 if(initialReleaseRecovery&&(priorId!==undefined||priorRevision!==recovery.priorRevision||priorVersionHash!==recovery.priorVersionHash||priorDeploymentHash!==recovery.priorDeploymentHash))fail('INITIAL_RELEASE_READBACK_PIN');
 if(recovery&&recovery.targetHash!==targetHash)fail('READBACK_TARGET');
 const target=validateProductionTarget(input),account=target.accountId,databaseId=target.databaseId;
 const meta=metadataProof===undefined?null:ordinaryMetadataProofs.get(metadataProof);
 if(metadataProof!==undefined&&(!meta||meta.used||meta.input!==input||meta.workerId!==workerId||meta.authorize!==authorize||meta.fetcher!==fetcher))fail('ORDINARY_METADATA_PROOF');
 if(meta)meta.used=true;
 const releaseLifecycle=releaseUploadMode||activationMode;
 const friendshipPlan=friendshipMode||releaseLifecycle?makeInitialFriendshipPlan(friendshipMode?friendshipSubject:activationMode?activationSubject:releaseUploadSubject):null;
 const friendshipBodies=friendshipPlan?.batches.map(batch=>JSON.stringify({batch}));
 const unknownReadbackApproved=!friendshipMode&&!releaseLifecycle&&!!recovery&&meta?.unknownReadbackApproved===true&&(initialReleaseRecovery?initialReadAuth:ordinaryReadbackAuthorizations.has(authorize));
 const initialReleaseWorkerMissingApproved=!recovery&&meta?.initialReleaseWorkerMissingApproved===true&&initialReleasePushAuthorizations.has(authorize);
 const initialReleaseUnknownQuotaApproved=!recovery&&meta?.initialReleaseUnknownQuotaApproved===true&&initialReleasePushAuthorizations.has(authorize);
 const unknownQuotaApproved=meta?.unknownQuotaApproved===true&&!recovery||unknownReadbackApproved||initialReleaseWorkerMissingApproved||initialReleaseUnknownQuotaApproved;
 const verifyEvidence=(q,n)=>{if(initialReleaseWorkerMissingApproved&&q?.d1?.state!=='observed')fail('INITIAL_RELEASE_D1_MEASURED_REQUIRED');return verifyUnknownQuotaEvidence(q,n)};
 if(!(validUuid(priorId)&&priorVersionHash===undefined&&priorDeploymentHash===undefined||priorId===undefined&&hex64(priorVersionHash)&&hex64(priorDeploymentHash))||!/^[a-f0-9]{40}$/.test(priorRevision||'')||!/^[a-f0-9]{32}$/.test(workerId||'')||targetCommitment({accountId:account,workerId,databaseId})!==targetHash||![token,zoneToken,analytics].every(x=>typeof x==='string'&&/^\S{20,500}$/.test(x))||typeof authorize!=='function'||typeof authorize.assertLocal!=='function'||typeof fetcher!=='function'||typeof clock!=='function')fail('ORDINARY_READER_SCOPE');
 const root='https://api.cloudflare.com/client/v4/',prefix=root+'accounts/'+account+'/',workerList=prefix+'workers/workers?page=1&per_page=100',wp='workers/workers/'+workerId,sp='workers/scripts/'+spec.worker,zone='zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal';
 const start=meta?meta.start:clock(),day=new Date(start).toISOString().slice(0,10);
 let calls=meta?meta.calls:0,reads=0,rowsRead=0,rowsWritten=0,phase=0,busy=false,failed=false,quota=null,database=meta?meta.database:null,initial=null,rate=null,bracket=false,lastWorker=null,uploadForm=null,uploadSent=false,activationBody=null,activationSent=false;
 const window=()=>{const n=clock();if(!Number.isFinite(n)||n<start||n-start>300000||new Date(n).toISOString().slice(0,10)!==day)fail('ORDINARY_READER_WINDOW');return n};
 const take=()=>{window();if(++calls>60)fail('HTTP_BUDGET')};
 const scope=async()=>{if(await authorize()!==true)fail('AUTHORIZATION');if(quota){if(friendshipMode)verifyFriendshipQuota(quota,window());else if(releaseUploadMode)verifyReleaseUploadQuota(quota,window());else if(activationMode)verifyExistingReleaseQuota(quota,window());else if(unknownQuotaApproved)verifyEvidence(quota,window());else verifyCombinedQuota(quota,window())}return true};
 const request=async(url,o,kind='READ')=>{
  const upload=releaseUploadMode&&kind==='RELEASE_VERSION_UPLOAD'&&o?.method==='POST'&&url===prefix+sp+'/versions?bindings_inherit=strict'&&uploadForm!==null&&o.body===uploadForm&&!uploadSent&&o.headers?.authorization==='Bearer '+token;
  const activationPost=activationMode&&kind==='EXISTING_RELEASE_DEPLOYMENT'&&o?.method==='POST'&&url===prefix+sp+'/deployments'&&activationBody!==null&&o.body===activationBody&&!activationSent&&o.headers?.authorization==='Bearer '+token;
  if(recovery&&!upload&&!activationPost&&!(o?.method==='GET'&&o.body===undefined||o?.method==='POST'&&(url===root+'graphql'||url===prefix+'d1/database/'+databaseId+'/query'&&o.body===(releaseLifecycle?friendshipBodies[2]:friendshipMode?friendshipBodies[reads-1]:JSON.stringify({batch:[ordinarySchemaPlan().query]})))))fail('READBACK_HTTP_SCOPE');
  if(upload){if(o.redirect!=='manual'||reads!==1)fail('RELEASE_UPLOAD_HTTP_SCOPE');uploadSent=true;uploadForm=null;}
  if(activationPost){if(o.redirect!=='manual'||reads!==1)fail('EXISTING_RELEASE_HTTP_SCOPE');activationSent=true;activationBody=null;}
  take();
  let r;try{r=await fetcher(url,o)}catch{fail('ORDINARY_'+kind+'_RESULT_UNKNOWN_NO_RETRY')}
  if(r?.headers?.get('retry-after')!=null||r?.status===429)fail('REST_RETRY_AFTER');
  return r;
 };
 const get=createClient({account,token,zoneToken,closureReadOnly:true,clock,fetcher:async(url,o)=>{
  if(o?.method!=='GET'||o.redirect!=='manual'||o.body!==undefined||!(url.startsWith(prefix)||url===root+zone)||o.headers?.authorization!=='Bearer '+(url===root+zone?zoneToken:token))fail('HTTP_SCOPE');
  const r=await request(url,o);
  if(bracket&&url===workerList){if(r?.ok!==true||r.redirected!==false)fail('REST_READ');rate=rateSample(r.headers,window())}
  return r;
 },report:n=>{if(/^REST_[A-Z0-9_]+$/.test(n))report(n,{})}});
 const read=async path=>(await get({path})).result;
 const fresh=async()=>{rate=null;lastWorker=null;bracket=true;try{
  const w=complete(await get({path:'workers/workers?page=1&per_page=100'}),1)[0];
  if(w?.id!==workerId||w.name!==spec.worker||w.subdomain?.enabled!==false||w.subdomain?.previews_enabled!==false||w.observability?.enabled!==false||w.logpush!==false||!Number.isFinite(Date.parse(w.deployed_on)))fail('ORDINARY_TARGET_CHANGED');
  lastWorker=w;
  requireFresh(rate,window());return rate;
 }finally{bracket=false}};
 const schema=async(verifyBefore,post=false)=>{
  if(reads>=(releaseLifecycle?2:friendshipMode?3:recovery?1:3)||releaseLifecycle&&reads!==(post?1:0)||friendshipMode&&reads!==(post?2:0))fail('SQL_SCOPE');
  await scope();const pre=await fresh();requireFresh(pre,window());if(typeof verifyBefore!=='function'||verifyBefore(lastWorker)!==true)fail('ORDINARY_SURFACE');authorize.assertLocal();
  const body=releaseLifecycle?friendshipBodies[2]:friendshipMode?friendshipBodies[reads]:JSON.stringify({batch:[ordinarySchemaPlan().query]});reads++;
  const r=await request(prefix+'d1/database/'+databaseId+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body,signal:AbortSignal.timeout(20000)});
  if(r?.ok!==true||r.redirected!==false)fail('SQL_RESULT_UNKNOWN_NO_RETRY');
  let b;try{b=await r.json()}catch{fail('SQL_RESULT_UNKNOWN_NO_RETRY')}
  const verified=releaseLifecycle?verifyInitialFriendshipBatch(friendshipPlan,2,b):friendshipMode?verifyInitialFriendshipBatch(friendshipPlan,reads-1,b):verifyOrdinarySchema(b);rowsRead+=verified.rowsRead;
  if(r.headers?.get('ratelimit')!=null||r.headers?.get('ratelimit-policy')!=null)mutationRate(r.headers,pre,report);
  confirmBracket(pre,await fresh(),report);
  report('ORDINARY_SCHEMA_VERIFIED',{rowsRead:verified.rowsRead,rowsWritten:0});
  return {body:friendshipMode||releaseLifecycle?{success:true,result:[b.result[0]]}:b,worker:lastWorker,...(releaseLifecycle?{registrationBatch:b}:{})};
 };
 const snapshot=async(post,uploadedId)=>{
  await scope();
  // Exact target ID verified once from the complete database inventory. Each
  // snapshot reads the schema from that same fixed ID; never resolve by name.
  if(!database){
   database=complete(await get({path:'d1/database?page=1&per_page=100'}),1)[0];
   if(database?.uuid!==databaseId||database.name!==spec.database)fail('ORDINARY_TARGET');
  }
  const versions=await get({path:wp+'/versions?page=1&per_page=100'}),deployments=await get({path:sp+'/deployments?page=1&per_page=100'});
  const shape=(b,items)=>{
   const i=b?.result_info;
   return {items:Array.isArray(items)?items.length:null,metadata:i===undefined?'OMITTED':i===null?'NULL':typeof i==='object'&&!Array.isArray(i)?'OBJECT':'INVALID',...Object.fromEntries(['page','count','total_count','total_pages','per_page'].map(k=>[k,i&&Object.hasOwn(i,k)?Number.isSafeInteger(i[k])?i[k]:'INVALID':'OMITTED'])),cursor:i?.cursor==null||i.cursor===''?'ABSENT':'PRESENT'};
  };
  report('ORDINARY_INVENTORY_SHAPE',{post,recovery:!!recovery,versions:shape(versions,versions?.result),deployments:shape(deployments,deployments?.result?.deployments)});
  if(!recovery&&!post&&priorVersionHash!==undefined){
   const matches=versions.result?.filter(v=>validUuid(v?.id)&&versionHash(v.id)===priorVersionHash);
   const deployment=deployments.result?.deployments?.[0];
   if(!Array.isArray(matches)||matches.length!==1||!validUuid(deployment?.id)||deploymentCommitment(deployment.id)!==priorDeploymentHash||priorId!==undefined&&priorId!==matches[0].id)fail('ORDINARY_PRIOR_PIN');
   priorId=matches[0].id;
  }
  const activationIds=activationMode?(()=>{
   if(post){if(!activationSent||!initial?.activationIds)fail('EXISTING_RELEASE_READBACK');return initial.activationIds;}
   const plan=prepareExistingVersionDeployment({...activationPins,versions,deployments,now:window()});
   const candidate=JSON.parse(plan.body).versions[0].version_id,prior=deployments.result.deployments[0].versions[0].version_id;
   return {prior,candidate};
  })():null;
  const releaseAfter=releaseUploadMode&&post;
  if(releaseAfter&&(!uploadSent||!validUuid(uploadedId)||!initial?.x))fail('RELEASE_UPLOAD_READBACK');
  const recovered=recovery&&!releaseAfter&&!activationMode?recoveryInventory({witness:recovery,versions,deployments,now:window()}):null;
  const nextId=activationMode?activationIds.prior:releaseAfter?uploadedId:recovered?recovered.id:post?versions.result?.find(v=>v.number===initial.prior.priorNumber+1)?.id:priorId;
  if(!validUuid(nextId))fail('ORDINARY_ACTIVE_VERSION');
  // Refuse unproven or incomplete inventory before downloading modules.
  const proof=activationMode?{priorNumber:activationPins.activeNumber}:releaseAfter?{priorNumber:recovery.priorNumber+2}:recovered?{priorNumber:recovered.number}:(post?verifyOrdinaryInventoryObservation:verifyOrdinaryPrior)({versions,deployments,priorId:nextId,priorRevision:post?target.revision:priorRevision,now:window()});
  const moduleRead=activationMode||releaseAfter|| (recovered?recovered.updated:post);
  const version=moduleRead?await read(wp+'/versions/'+nextId+'?include=modules'):await read(sp+'/versions/'+nextId);
  if(version?.id!==nextId||version.number!==proof.priorNumber)fail('ORDINARY_VERSION');
  const runtimeVersions=[version];
  let bindings=moduleRead?version.bindings:version.resources?.bindings;
  if(moduleRead&&!Object.hasOwn(version,'bindings')){
   const alternative=await read(sp+'/versions/'+nextId);
   if(alternative?.id!==nextId||alternative.number!==proof.priorNumber)fail('ORDINARY_VERSION');
   bindings=alternative.resources?.bindings;runtimeVersions.push(alternative);
  }
  if(!Array.isArray(bindings))fail('VERSION_BINDINGS');
  let activationVersion=null,activationBindings=null;
  if(activationMode){
   activationVersion=await read(wp+'/versions/'+activationIds.candidate+'?include=modules');
   if(activationVersion?.id!==activationIds.candidate||activationVersion.number!==activationPins.createdNumber)fail('EXISTING_RELEASE_VERSION');
   runtimeVersions.push(activationVersion);activationBindings=activationVersion.bindings;
   if(!Object.hasOwn(activationVersion,'bindings')){const alternative=await read(sp+'/versions/'+activationIds.candidate);if(alternative?.id!==activationIds.candidate||alternative.number!==activationPins.createdNumber)fail('EXISTING_RELEASE_VERSION');runtimeVersions.push(alternative);activationBindings=alternative.resources?.bindings;}
   if(!Array.isArray(activationBindings))fail('VERSION_BINDINGS');
  }
  const subdomain=await read(sp+'/subdomain'),domains=await read('workers/domains?service='+encodeURIComponent(spec.worker)),schedules=(await read(sp+'/schedules'))?.schedules,scripts=await read('workers/scripts');
  const zones=complete(await get({path:zone,zone:true}),0),pages=complete(await get({path:'pages/projects?page=1&per_page=10'}),0);
  const settings=await read(sp+'/settings'),secrets=await read(sp+'/secrets');
  const activeVersion=releaseAfter?await read(sp+'/versions/'+initial.x.version.id):null;
  if(activeVersion)runtimeVersions.push(activeVersion);
  const surface={accountId:account,database,subdomain,domains,schedules,scripts,zones,pages,settings,runtimeVersions};
  const catalog=await schema(worker=>{const evidence=ordinarySettingsEvidence(settings,worker,runtimeVersions);report('ORDINARY_SETTINGS_SHAPE',{post,recovery:!!recovery,...evidence.shape,valid:evidence.valid});return verifyOrdinaryClosedMetadata({input,workerId,observation:{...surface,worker}})},post);
  // The complete Workers list and detail endpoint return the same Worker
  // fields (official List Workers API). Reuse the fresh post-SQL observation
  // rather than a duplicate detail GET; verify every required field.
  const x={...surface,worker:catalog.worker,secrets,bindings,schema:catalog.body,...((post||recovery)?{version,afterVersions:versions,afterDeployments:deployments}:{versions,deployments})};
  if(releaseLifecycle||friendshipMode&&post){verifyOrdinaryClosedMetadata({input,workerId,observation:x});verifyInitialFriendshipSchema(x.schema)}else verifyOrdinaryClosedSurface({input,workerId,observation:x});await scope();
  if(releaseUploadMode)Object.assign(x,{versions,deployments,registrationBatch:catalog.registrationBatch,now:window(),...(releaseAfter?{activeVersion,latestSecrets:secrets}:{witness:recovery})});
  if(activationMode)Object.assign(x,{versions,deployments,priorVersion:version,priorBindings:bindings,candidateVersion:activationVersion,candidateBindings:activationBindings,latestSecrets:secrets,witness:recovery,registrationBatch:catalog.registrationBatch,now:window()});
  return {x,proof,...(activationMode?{activationIds}:{})};
 };
 const once=async(expected,next,fn)=>{
  if(busy||failed||phase!==expected)fail('ORDINARY_READER_REPEAT');
  busy=true;phase=next;
  try{return await fn()}catch(e){failed=true;throw e}finally{busy=false}
 };
 const measure=async()=>{
   await scope();
   // Only existing exact analytics query bodies are allowed. Workflow/DO
   // accounting is unrelated to this code-only, closed target.
   const {buildPlan}=require('./app-native-production-schema.cjs');
   const fence=createReadOnlyFetch(account,async(url,o)=>{
    if(url!==root+'graphql'||o.method!=='POST'||o.headers?.authorization!=='Bearer '+analytics)fail('GRAPHQL_SCOPE');
    return request(url,o);
   },buildPlan());
   if(friendshipMode){
    quota=await collectTypedQuotaEvidence({account,token:analytics,fetcher:fence.read,clock,requireD1Measured:true});
    verifyFriendshipQuota(quota,window());
    report('FRIENDSHIP_QUOTA_EVIDENCE',{mode:quota.accountQuotaVerified?'MEASURED':'NON_CONSUMING_WORKER_NO_DATA',day,d1:quota.d1,worker:quota.worker,accountQuotaVerified:quota.accountQuotaVerified,accountUpperBoundProven:false});
   }else if(releaseUploadMode){
    quota=await collectTypedQuotaEvidence({account,token:analytics,fetcher:fence.read,clock,requireD1Measured:true});
    verifyReleaseUploadQuota(quota,window());
    report('RELEASE_UPLOAD_QUOTA_EVIDENCE',{mode:quota.accountQuotaVerified?'MEASURED':'NON_CONSUMING_WORKER_NO_DATA',day,d1:quota.d1,worker:quota.worker,accountQuotaVerified:quota.accountQuotaVerified,accountUpperBoundProven:false});
   }else if(activationMode){
    quota=await collectTypedQuotaEvidence({account,token:analytics,fetcher:fence.read,clock,requireD1Measured:true});
    verifyExistingReleaseQuota(quota,window());
    report('EXISTING_RELEASE_QUOTA_EVIDENCE',{mode:quota.accountQuotaVerified?'MEASURED':'CLOSED_EXISTING_VERSION_WORKER_NO_DATA',day,d1:quota.d1,worker:quota.worker,accountQuotaVerified:quota.accountQuotaVerified,accountUpperBoundProven:false});
   }else if(unknownQuotaApproved){
    quota=await collectTypedQuotaEvidence({account,token:analytics,fetcher:fence.read,clock,requireD1Measured:initialReleaseWorkerMissingApproved});
    verifyEvidence(quota,window());
    report('ORDINARY_QUOTA_EVIDENCE',{mode:quota.accountQuotaVerified?'MEASURED':'INDIVIDUALLY_APPROVED_UNKNOWN',day,d1:quota.d1,worker:quota.worker,accountUpperBoundProven:false,accountQuotaVerified:quota.accountQuotaVerified,...(initialReleaseUnknownQuotaApproved?productionPushUnknownPolicy:initialReleaseWorkerMissingApproved?productionPushWorkerMissingPolicy:unknownReadbackApproved?meta.readbackPolicy:unknownQuotaPolicy)});
   }else quota=await collectQuota({account,token:analytics,fetcher:fence.read,clock});
 };
 const reader=Object.freeze({
  prepare:()=>once(0,1,async()=>{
   if(recovery)fail('READBACK_ONLY');await measure();
   const s=await snapshot(false);
   initial={prior:s.proof,x:s.x};return s.proof;
  }),
  // No extra first snapshot: the prepare observation is reused once, within
  // the same run and freshness window. Subsequent phases re-read from provider.
  readPrior:async()=>{
   if(recovery)fail('READBACK_ONLY');
   if(phase===1)return once(1,2,async()=>{await scope();verifyOrdinaryPriorUnchanged({prior:initial.prior,versions:initial.x.versions,deployments:initial.x.deployments,now:window()});return initial.x});
   return once(2,3,async()=>(await snapshot(false)).x);
  },
  readAfter:()=>once(3,4,async()=>(await snapshot(true)).x),
  activateExistingRelease:()=>once(0,4,async()=>{
   if(!activationMode||!activationAuth||unknownQuotaApproved)fail('EXISTING_RELEASE_AUTHORITY');
   const sourceInput={...input,revision:recovery.revision};
   let bracketCount=0;
   const result=await createExistingReleaseActivationSequence({input:sourceInput,workerId,pins:activationPins,ownerSubject:activationSubject,authorize,allowWorkerNoData:true,clock:window,report,
    measure:async()=>{await measure();return quota;},
    readBefore:async()=>{const {x,activationIds}=await snapshot(false);initial={x,activationIds};return x;},
    reserve:()=>calls+4+(quota.worker.state==='NO_DATA'?4:0)+2+1+23<=60,
    fresh:async()=>{
     if(++bracketCount===1){
      const v=await get({path:wp+'/versions?page=1&per_page=100'}),ds=await get({path:sp+'/deployments?page=1&per_page=100'}),sub=await read(sp+'/subdomain'),schedules=(await read(sp+'/schedules'))?.schedules;
      const pinned=prepareExistingVersionDeployment({...activationPins,versions:v,deployments:ds,now:window()});
      if(!same(v.result,initial.x.versions.result)||!same(ds.result.deployments,initial.x.deployments.result.deployments)||JSON.parse(pinned.body).versions[0].version_id!==initial.activationIds.candidate||sub?.enabled!==false||sub?.previews_enabled!==false||!empty(schedules))fail('EXISTING_RELEASE_SOURCE_CHANGED');
      if(quota.worker.state==='NO_DATA'){
       const domains=await read('workers/domains?service='+encodeURIComponent(spec.worker)),scripts=await read('workers/scripts'),zones=complete(await get({path:zone,zone:true}),0),pages=complete(await get({path:'pages/projects?page=1&per_page=10'}),0);
       const rate=await fresh();
       verifyOrdinaryClosedMetadata({input,workerId,observation:{...initial.x,worker:lastWorker,subdomain:sub,schedules,domains,scripts,zones,pages}});
       await scope();requireFresh(rate,window());return rate;
      }
     }
     return fresh();
    },
    request:(url,o,kind)=>{
     if(activationSent||activationBody!==null||kind!=='EXISTING_RELEASE_DEPLOYMENT'||url!==prefix+sp+'/deployments'||o.method!=='POST'||o.redirect!=='manual'||o.body!==JSON.stringify({strategy:'percentage',versions:[{version_id:initial.activationIds.candidate,percentage:100}]}))fail('EXISTING_RELEASE_HTTP_SCOPE');
     authorize.assertLocal();verifyExistingReleaseQuota(quota,window());activationBody=o.body;
     return request(url,{...o,headers:{authorization:'Bearer '+token,accept:'application/json','content-type':'application/json'}},kind);
    },
    readAfter:async()=>(await snapshot(true)).x
   })();
   if(!activationSent||reads!==2||rowsWritten!==0)fail('EXISTING_RELEASE_READBACK');
   return Object.freeze({...result,apiCalls:calls,sqlBatches:reads,rowsRead,ddlBatches:0,lineCalls:0,releaseAllowed:false});
  }),
  uploadReleaseVersion:({verifyLine,messagingSecret,loginSecret,expectedVersionHash,expectedDeploymentHash}={})=>once(0,4,async()=>{
   if(!releaseUploadMode||!releaseUploadAuth||unknownQuotaApproved||typeof verifyLine!=='function')fail('RELEASE_UPLOAD_AUTHORITY');
   await measure();const {x}=await snapshot(false);
   const observed=verifyInitialReleaseFriendshipObservation(x);
   if(observed.state!=='updated-state-observed'||observed.activeVersion!==7||observed.versionHash!==expectedVersionHash||observed.deploymentHash!==expectedDeploymentHash)fail('RELEASE_UPLOAD_SOURCE_CHANGED');
   initial={x};await scope();
   const line=await verifyLine();await scope();
   const sourceInput={...input,revision:recovery.revision};
   let bracketCount=0;
   const result=await createInitialReleaseVersionUploadSequence({input:sourceInput,workerId,ownerSubject:releaseUploadSubject,messagingBotId:line.bot,linkedBotId:line.linkedBot,messagingSecret,loginSecret,authorize,measure:async()=>quota,clock:window,report,
    readBefore:async()=>({...x,now:window()}),
    reserve:()=>calls+3+2+1+20<=60,
    fresh:async()=>{
     if(++bracketCount===1){
      const v=await get({path:wp+'/versions?page=1&per_page=100'}),ds=await get({path:sp+'/deployments?page=1&per_page=100'}),sub=await read(sp+'/subdomain');
      const pinned=recoveryInventory({witness:recovery,versions:v,deployments:ds,now:window()});
      if(!pinned.updated||pinned.versionHash!==observed.versionHash||pinned.deploymentHash!==observed.deploymentHash||sub?.enabled!==false||sub?.previews_enabled!==false)fail('RELEASE_UPLOAD_SOURCE_CHANGED');
     }
     return fresh();
    },
    request:(url,o,kind)=>{
     if(uploadSent||uploadForm!==null||kind!=='RELEASE_VERSION_UPLOAD'||url!==prefix+sp+'/versions?bindings_inherit=strict'||o.method!=='POST'||o.redirect!=='manual'||!(o.body instanceof FormData))fail('RELEASE_UPLOAD_HTTP_SCOPE');
     authorize.assertLocal();verifyReleaseUploadQuota(quota,window());uploadForm=o.body;
     return request(url,{...o,headers:{authorization:'Bearer '+token,accept:'application/json'}},kind);
    },
    readAfter:async id=>(await snapshot(true,id)).x
   })();
   if(!uploadSent||reads!==2||rowsWritten!==0)fail('RELEASE_UPLOAD_READBACK');
   return Object.freeze({...result,apiCalls:calls,sqlBatches:reads,rowsRead,ddlBatches:0,lineBotIdentityVerified:true,lineLinkedAccountHistoricalEvidenceVerified:true,lineAuthenticationVerified:false,releaseAllowed:false});
  }),
  migrateFriendship:()=>once(0,4,async()=>{
   if(!friendshipMode||!friendshipAuth||!friendshipPlan||unknownQuotaApproved)fail('FRIENDSHIP_AUTHORITY');
   await measure();const before=await snapshot(false),x=before.x;
   const evidence={witness:recovery,versions:x.afterVersions,deployments:x.afterDeployments,version:x.version,bindings:x.bindings,secrets:x.secrets,settings:x.settings,schemaDigest:verifyOrdinarySchema(x.schema).catalogDigest,now:window()};
   const prior=verifyInitialReleaseClosedRecovery(evidence);
   if(prior.state!=='updated-state-observed'||prior.activeVersion!==recovery.priorNumber+1||reads!==1)fail('FRIENDSHIP_SOURCE');
   // Do not enter a mutation if the remaining budget cannot cover the complete post-read.
   if(calls+3+1+1+1+16>60)fail('HTTP_BUDGET');
   await scope();
   const v=await get({path:wp+'/versions?page=1&per_page=100'}),ds=await get({path:sp+'/deployments?page=1&per_page=100'}),sub=await read(sp+'/subdomain');
   const pinned=recoveryInventory({witness:recovery,versions:v,deployments:ds,now:window()});
   if(!pinned.updated||pinned.versionHash!==prior.versionHash||pinned.deploymentHash!==prior.deploymentHash||sub?.enabled!==false||sub?.previews_enabled!==false)fail('FRIENDSHIP_SOURCE_CHANGED');
   const pre=await fresh();requireFresh(pre,window());authorize.assertLocal();verifyFriendshipQuota(quota,window());
   report('FRIENDSHIP_DDL_INTENT',{sourceVersion:prior.activeVersion,versionHash:prior.versionHash,deploymentHash:prior.deploymentHash,planDigest:friendshipPlan.digest});
   reads++;let r,b;
   try{r=await request(prefix+'d1/database/'+databaseId+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:friendshipBodies[1],signal:AbortSignal.timeout(20000)},'FRIENDSHIP_DDL');if(r?.ok!==true||r.redirected!==false)fail('SQL_HTTP');b=await r.json()}catch{fail('FRIENDSHIP_DDL_RESULT_UNKNOWN_NO_RETRY')}
   const checked=verifyInitialFriendshipBatch(friendshipPlan,1,b);rowsRead+=checked.rowsRead;rowsWritten+=checked.rowsWritten;
   report('FRIENDSHIP_DDL_ACK_NOT_FINAL',checked);
   if(r.headers?.get('ratelimit')!=null||r.headers?.get('ratelimit-policy')!=null)mutationRate(r.headers,pre,report);
   confirmBracket(pre,await fresh(),report);
   const {x:after}=await snapshot(true);
   const final=verifyInitialReleaseFriendshipObservation({witness:recovery,versions:after.afterVersions,deployments:after.afterDeployments,version:after.version,bindings:after.bindings,secrets:after.secrets,settings:after.settings,schema:after.schema,now:window()});
   if(final.state!=='updated-state-observed'||final.versionHash!==prior.versionHash||final.deploymentHash!==prior.deploymentHash||reads!==3)fail('FRIENDSHIP_POST_CHANGED');
   await scope();return Object.freeze({state:'initial-friendship-schema-verified',activeVersion:final.activeVersion,versionHash:final.versionHash,deploymentHash:final.deploymentHash,sourceRevision:final.sourceRevision,planDigest:friendshipPlan.digest,tablesBefore:60,tablesAfter:61,objectsBefore:163,objectsAfter:166,registrationPreserved:true,newTableEmpty:true,apiCalls:calls,sqlBatches:reads,ddlBatches:1,rowsRead,rowsWritten,workerPuts:0,quotaMode:quota.accountQuotaVerified?'MEASURED':'NON_CONSUMING_WORKER_NO_DATA',accountQuotaVerified:quota.accountQuotaVerified,accountUpperBoundProven:false,publicationAllowed:false,deploymentAllowed:false,releaseAllowed:false,retryAllowed:false});
  }),
  recover:()=>once(0,4,async()=>{
   if(!recovery||friendshipMode||releaseLifecycle)fail('READBACK_SCOPE');await measure();const {x}=await snapshot(false);
   const result=verifyRecovery({witness:recovery,versions:x.afterVersions,deployments:x.afterDeployments,version:x.version,bindings:x.bindings,secrets:x.secrets,settings:x.settings,schemaDigest:verifyOrdinarySchema(x.schema).catalogDigest,now:window()});
   // An intervening deployment or closure change is not a verified result.
   const v=await get({path:wp+'/versions?page=1&per_page=100'}),ds=await get({path:sp+'/deployments?page=1&per_page=100'}),sub=await read(sp+'/subdomain');
   const after=recoveryInventory({witness:recovery,versions:v,deployments:ds,now:window()});
   if(after.versionHash!==result.versionHash||after.deploymentHash!==result.deploymentHash||sub?.enabled!==false||sub?.previews_enabled!==false)fail('READBACK_CHANGED');
   await scope();return Object.freeze({...result,apiCalls:calls,rowsRead,releaseAllowed:false,...(unknownReadbackApproved?{quotaMode:quota.accountQuotaVerified?'MEASURED':'INDIVIDUALLY_APPROVED_UNKNOWN',accountQuotaVerified:quota.accountQuotaVerified,accountUpperBoundProven:false}: {})});
  }),
  stats:()=>Object.freeze({calls,catalogReads:reads,rowsRead,phase,failed,remoteAuthorized:false,...(unknownQuotaApproved&&quota?{quotaMode:quota.accountQuotaVerified?'MEASURED':'INDIVIDUALLY_APPROVED_UNKNOWN',accountQuotaVerified:quota.accountQuotaVerified,accountUpperBoundProven:false}:{})})
 });
 return {reader,scope,window,fresh,request,phase:()=>phase};
}
function createOrdinaryObservationReader(options){return createOrdinaryContext(options).reader}
// No CLI or exported production entry selects this fixture-only reader.
function createInitialReleaseRecoveryReader(options){return createOrdinaryContext(options,true).reader}
// Integrated candidate only; no CLI dispatch or credential loading. The
// future real entry must bind authorize to a durable per-run approval and
// shared exclusion. Explicit transport required, so importing this module
// cannot accidentally start a live deployment.
async function runOrdinaryClosedCandidate(options){return runOrdinaryUpdateCandidate(options,false)}
// New bundle mode is private; exercised only by the injected module fixture.
// No credentialed CLI/authorized wrapper selects it. Existing authority
// tokens are deliberately refused for this unapproved transport contract.
async function runOrdinaryUpdateCandidate({input,workerId,priorId,priorRevision,priorVersionHash,priorDeploymentHash,metadataProof,pack,assets,token,zoneToken,analytics,authorize,fetcher,clock=Date.now,report=()=>{}}={},initialRelease){
 const pushAuth=initialReleasePushAuthorizations.has(authorize);
 if(typeof fetcher!=='function'||ordinaryReadbackAuthorizations.has(authorize)||initialReleaseReadbackAuthorizations.has(authorize)||initialFriendshipAuthorizations.has(authorize)||initialReleaseUploadAuthorizations.has(authorize)||pushAuth&&!initialRelease||initialRelease&&(ordinaryAuthorizations.has(authorize)||pushAuth!==(metadataProof!==undefined)))fail('ORDINARY_RUNNER_NOT_ACTIVE');
 const assetPlan=initialRelease?prepareInitialReleaseClosedAssets:prepareAssets;
 assetPlan(pack,assets);
 const ctx=createOrdinaryContext({input,workerId,priorId,priorRevision,priorVersionHash,priorDeploymentHash,metadataProof,token,zoneToken,analytics,authorize,fetcher,clock,report}),reader=ctx.reader;
 const prior=await reader.prepare(),account=input.accountId,root='https://api.cloudflare.com/client/v4/accounts/'+account+'/',sp='workers/scripts/'+spec.worker;
 // Maximum remaining observations: 14 GET/SQL calls pre-PUT, 15 post-PUT
 // including the single documented alternative binding GET. All analytics,
 // SQL, assets, PUT and bracket calls share the same 60-call counter.
 const preRead=14,postRead=15;
 let sessionSent=false,putSent=false,credential=null,service=null,preAsset=null,buckets=0;
 const room=(extra,remaining)=>{
  if(!Number.isSafeInteger(extra)||extra<0||!Number.isSafeInteger(remaining)||remaining<0||reader.stats().calls+extra+remaining>60)fail('HTTP_BUDGET');
 };
 const reserve=extra=>room(extra,sessionSent?1+preRead+1+1+1+postRead:2+1+preRead+1+1+1+postRead);
 const parse=async(r,kind,optional=false)=>{
  let b;try{if(r?.ok!==true||r.redirected!==false)fail('HTTP');b=await r.json()}catch{fail(kind+'_RESULT_UNKNOWN_NO_RETRY')}
  if(!okEnvelope(b)&&!(optional===true&&b?.success===true&&(b.errors===null||empty(b.errors))))fail(kind+'_NOT_CONFIRMED_NO_RETRY');
  return {ok:true,redirected:false,status:r.status,body:b};
 };
 const assertScope=async()=>{await ctx.scope();authorize.assertLocal();return true};
 const bracket=async()=>{await ctx.scope();const p=await ctx.fresh();requireFresh(p,ctx.window());authorize.assertLocal();return p};
 const assetRequest=async({kind,url,method,credential:key,body,json})=>{
  if(ctx.phase()!==2||method!=='POST'||putSent)fail('ASSET_SCOPE');
  if(kind==='asset-session'){
   if(sessionSent||url!==root+sp+'/assets-upload-session'||key!==token||typeof body!=='string'||json!==true)fail('ASSET_SCOPE');
   reserve(1);preAsset=await bracket();sessionSent=true;
  }else if(kind==='asset-bucket'){
   if(!sessionSent||url!==root+'workers/assets/upload?base64=true'||key!==credential||!(body instanceof FormData)||json!==undefined||!service||++buckets>6)fail('ASSET_SCOPE');
   authorize.assertLocal();service.consume('asset-bucket');
  }else fail('ASSET_SCOPE');
  const r=await ctx.request(url,{method,redirect:'manual',headers:{authorization:'Bearer '+key,...(json?{'content-type':'application/json'}:{})},body,signal:AbortSignal.timeout(60000)},'ASSET');
  const v=await parse(r,'ASSET',kind==='asset-bucket');
  if(kind==='asset-session'){
   if(v.status!==200)fail('ASSET_SESSION_ACK');
   const n=assetPlan(pack,assets).batches(v.body.result).forms.length;
   service=serviceBudget(n,report);mutationRate(r.headers,preAsset,report,service.remaining(),items=>service.observe(items));
   confirmBracket(preAsset,await ctx.fresh(),report);credential=v.body.result?.jwt;
  }else mutationRate(r.headers,preAsset,report,service.remaining(),items=>service.observe(items));
  return v;
 };
 const transfer=createAssetTransferFor({account,token,target:{accountId:account},pack,assets,request:assetRequest,assertScope,reserve,report},initialRelease);
 const sequence=(initialRelease?createInitialReleaseClosedSequence:createOrdinaryClosedUpdateSequence)({input,workerId,pack,prior,readPrior:reader.readPrior,readAfter:reader.readAfter,clock,
  transfer:async()=>{const jwt=await transfer();confirmBracket(preAsset,await ctx.fresh(),report);return jwt},
  put:async(upload,schemaDigest)=>{
   if(ctx.phase()!==3||!sessionSent||putSent||!service||upload.path!==sp+'?bindings_inherit=strict'||!(upload.form instanceof FormData))fail('UPLOAD_SCOPE');
   room(1,1+1+postRead);
   const pre=await bracket();room(1,1+postRead);service.consume('worker-put');authorize.assertLocal();
   const at=ctx.window();const witness=(initialRelease?initialReleaseClosedRecoveryWitness:ordinaryRecoveryWitness)({upload,pack,targetHash,revision:input.revision,schemaDigest,notBefore:at});
   report(initialRelease?'INITIAL_RELEASE_CLOSED_UPLOAD_INTENT':'ORDINARY_CLOSED_UPLOAD_INTENT',witness);putSent=true;
   const r=await ctx.request(root+upload.path,{method:'PUT',redirect:'manual',headers:{authorization:'Bearer '+token},body:upload.form,signal:AbortSignal.timeout(60000)},'UPLOAD');
   const ack=await parse(r,'UPLOAD');
   if(r.status!==200||ack.body.result?.id!==spec.worker||ack.body.result?.has_assets!==true||ack.body.result?.cache_options?.enabled!==false)fail('UPLOAD_ACK_UNVERIFIED_NO_RETRY');
   report('ORDINARY_CLOSED_UPLOAD_ACK_NOT_FINAL',{status:r.status});
   mutationRate(r.headers,pre,report,service.remaining(),items=>service.observe(items));
   confirmBracket(pre,await ctx.fresh(),report);
   report('ORDINARY_CLOSED_UPLOAD_BRACKET_VERIFIED',{finalReadbackVerified:false});return at;
  }
 });
 const result=await sequence(),stats=reader.stats();
 return Object.freeze({...result,apiCalls:stats.calls,rowsRead:stats.rowsRead,rowsWritten:0,assetBuckets:buckets,remoteAuthorized:false,publicationAllowed:false,releaseAllowed:false,...(stats.quotaMode?{quotaMode:stats.quotaMode,accountQuotaVerified:stats.accountQuotaVerified,accountUpperBoundProven:false}:{})});
}
// Same existing private metadata and package preparation, with all its
// protected-target, receipt/LINE evidence checks retained. No new credential,
// no new environment, no CLI activation. Count actual metadata HTTP requests
// in the SAME 60-call budget; reuse only the observed D1 inventory.
async function prepareOrdinaryMetadata({env,authorize,proveMain,fetcher,githubFetcher,clock,report,root,pin}){
 const rev=env?.GITHUB_SHA,account=env?.ZS_APP_PROD_ACCOUNT_ID,token=env?.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken=env?.ZS_APP_PROD_ZONE_READ_TOKEN,analytics=env?.ZS_APP_PROD_ANALYTICS_TOKEN;
 if(rev!==pin.revision||env.ZS_APP_PROD_EXPECTED_SHA!==rev||!['ZS_APP_PROD_FREE_CONFIRMED','ZS_APP_PROD_SCOPE_CONFIRMED','ZS_APP_PROD_ZONE_SCOPE_CONFIRMED'].every(k=>env[k]==='true')||!/^[a-f0-9]{32}$/.test(account||'')||![token,zoneToken,analytics].every(x=>typeof x==='string'&&/^\S{20,500}$/.test(x)))fail('ORDINARY_CONFIG');
 const prefix='https://api.cloudflare.com/client/v4/accounts/'+account+'/',start=clock(),day=new Date(start).toISOString().slice(0,10);
 let calls=0,database=null,workerId=null;
 const window=()=>{const n=clock();if(!Number.isFinite(n)||n<start||n-start>300000||new Date(n).toISOString().slice(0,10)!==day)fail('ORDINARY_READER_WINDOW');return n};
 const get=createClient({account,token,zoneToken,closureReadOnly:true,clock,report:n=>{if(/^REST_[A-Z0-9_]+$/.test(n))report(n,{})},fetcher:async(url,o)=>{
  window();authorize.assertLocal();
  if(o.method!=='GET'||o.redirect!=='manual'||o.body!==undefined||!url.startsWith(prefix)||o.headers?.authorization!=='Bearer '+token||++calls>5)fail('ORDINARY_METADATA_SCOPE');
  const r=await fetcher(url,o);if(r?.headers?.get('retry-after')!=null||r?.status===429)fail('REST_RETRY_AFTER');return r;
 }});
 const metaFetch=async(url,o)=>{
  await authorize();
  if(o?.method!=='GET'||o.redirect!=='manual'||o.headers?.authorization!=='Bearer '+token||!url.startsWith(prefix))fail('ORDINARY_METADATA_SCOPE');
  const p=url.slice(prefix.length);
  if(!['workers/workers?page=1&per_page=100','d1/database?page=1&per_page=100','workers/workers/'+workerId].includes(p))fail('ORDINARY_METADATA_SCOPE');
  const b=await get({path:p});
  if(p==='workers/workers?page=1&per_page=100'){
   if(workerId!==null)fail('ORDINARY_METADATA_SCOPE');
   const w=complete(b,1)[0];if(w?.name!==spec.worker||!/^[a-f0-9]{32}$/.test(w.id||''))fail('ORDINARY_TARGET');
   workerId=w.id;
  }else if(p==='d1/database?page=1&per_page=100'){
   if(database!==null)fail('ORDINARY_METADATA_SCOPE');
   database=complete(b,1)[0];
   if(database?.name!==spec.database||!validUuid(database.uuid)||targetCommitment({accountId:account,workerId,databaseId:database.uuid})!==targetHash)fail('ORDINARY_TARGET');
  }else if(!database||b.result?.id!==workerId)fail('ORDINARY_TARGET');
  return {ok:true,redirected:false,json:async()=>b};
 };
 const prepared=await supplyVersionInputs({env,read:p=>fs.readFileSync(path.join(root,p),'utf8'),proveMain,verifyPreparation:authorize,fetcher:metaFetch,githubFetcher,state:'closed-deployed'});
 const input=prepared.privateTarget,t=validateProductionTarget(input);
 if(calls!==5||!database||targetCommitment(prepared.expectedTarget)!==targetHash||prepared.expectedTarget.workerId!==workerId||t.accountId!==account||t.databaseId!==database.uuid||t.revision!==rev||!t.legacyLine||t.loginChannelId!=='2012934945'||t.messagingChannelId!=='2012596717'||t.fullLiffId!=='2012934945-MPGHJQwN'||prepared.receiptMetadataVerified!==true||prepared.receiptHistoryVerified!==true||prepared.receiptLiveProbePerformed!==false||prepared.lineConsoleEvidenceVerified!==true||prepared.lineAuthenticationVerified!==false)fail('METADATA');
 const proof=Object.freeze({remoteAuthorized:false});
 ordinaryMetadataProofs.set(proof,{input,workerId,authorize,fetcher,start,calls,database,used:false,unknownQuotaApproved:pin.unknownQuotaApproved===true,initialReleaseWorkerMissingApproved:pin.initialReleaseWorkerMissingApproved===true,initialReleaseUnknownQuotaApproved:pin.initialReleaseUnknownQuotaApproved===true,unknownReadbackApproved:pin.unknownReadbackApproved===true,readbackPolicy:pin.readbackPolicy});
 return {input,workerId,proof,token,zoneToken,analytics,window};
}
// GEN45: fixed first-release DDL only. Reuse the existing schema Workflow,
// closed observation, measured D1 and exact atomic 3-DDL plan.
const friendshipSource=Object.freeze({sourceRunId:47963666799,sourceJobId:147132653071,sourceRunNumber:13,sourcePermitId:7502084825,sourceApprovalId:7502079413,evidenceRecord:7502619680,sourceRevision:'bedbc67e635d4c30c442a9744777e0e9e0295eaa',witnessDigest:'134d8c6f95648b5e10843b99ed2c84992c623b91f6edbe0d408b413a0ff67670'});
const friendshipWorkflow='.github/workflows/app-native-production-last-access-schema.yml',friendshipWorkflowId=442091881;
const friendshipLimits=Object.freeze({maxSqlBatches:3,maxDdlBatches:1,maxDdlObjects:3,maxReportedRowsReadPerBatch:2048,maxReportedRowsWrittenPerBatch:32,maxWorkerPuts:0,measuredD1Required:true,workerQuotaPolicy:'NON_CONSUMING_WORKER_NO_DATA_ONLY'});
function initialFriendshipMode(event){
 const v=event?.inputs?.initial_friendship;
 if(v===undefined||v==='false')return false;if(v==='true')return true;fail('FRIENDSHIP_MODE');
}
async function initialFriendshipAuthorization({env,event,proveMain,fetcher=fetch,clock=Date.now,report=()=>{}}={}){
 const rev=env?.GITHUB_SHA,runId=Number(env?.GITHUB_RUN_ID),runNumber=Number(env?.GITHUB_RUN_NUMBER),id=Number(event?.inputs?.permit_record);
 if(env?.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repositoryId)||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='add_schema'||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_ACTOR!==owner||env.GITHUB_WORKFLOW_REF!==repo+'/'+friendshipWorkflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==rev||!sha40(rev)||env.ZS_APP_PROD_EXPECTED_SHA!==rev||event?.repository?.id!==repositoryId||event.sender?.id!==ownerId||event.sender.login!==owner||event.inputs?.expected_sha!==rev||!initialFriendshipMode(event)||!['main','refs/heads/main'].includes(event.ref)||!pos(id)||!pos(runId)||!pos(runNumber)||!['ZS_APP_PROD_FREE_CONFIRMED','ZS_APP_PROD_SCOPE_CONFIRMED','ZS_APP_PROD_ZONE_SCOPE_CONFIRMED'].every(k=>env[k]==='true')||!/^\S{20,500}$/.test(env.GITHUB_TOKEN||'')||typeof proveMain!=='function')fail('FRIENDSHIP_AUTHORIZATION');
 const plan=makeInitialFriendshipPlan(env.ZS_APP_PROD_OWNER_LINE_USER_ID),get=(p,stage)=>ordinaryGithubEvidenceRead({fetcher,token:env.GITHUB_TOKEN,p,stage,report,stopOnLimit:true});
 const record=(c,n)=>c?.id===n&&c.issue_url==='https://api.github.com/repos/'+repo+'/issues/517'&&c.author_association==='OWNER'&&c.user?.id===ownerId&&c.user.login===owner&&c.user.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&typeof c.body==='string'&&c.body.length<=4096;
 const body=c=>{try{return JSON.parse(c.body)}catch{fail('FRIENDSHIP_RECORD')}};
 const runIdentity=(r,run,workflowId,number,revision,branch,eventName,file)=>r?.id===run&&r.workflow_id===workflowId&&r.run_number===number&&r.run_attempt===1&&r.head_sha===revision&&r.head_branch===branch&&r.event===eventName&&[file,file+'@'+branch,file+'@refs/heads/'+branch].includes(r.path)&&r.actor?.id===ownerId&&r.triggering_actor?.id===ownerId&&r.repository?.id===repositoryId&&r.repository?.full_name===repo&&r.head_repository?.id===repositoryId;
 const scope={revision:rev,workflowId:friendshipWorkflowId,runNumber,targetHash,sourceRunId:friendshipSource.sourceRunId,evidenceRecord:friendshipSource.evidenceRecord,witnessDigest:friendshipSource.witnessDigest,planDigest:plan.digest,...friendshipLimits};
 let original=null,at=null,deadline=null,pin=null,claimed=false,failed=false,busy=false;
 const authorize=async()=>{
  at=null;if(failed||busy){failed=true;fail('FRIENDSHIP_TERMINAL')}busy=true;
  try{
   if(await proveMain(rev)!==true)fail('MAIN_CHANGED');
   const c=await get('/issues/comments/'+id,'FRIENDSHIP_PERMIT');if(!record(c,id))fail('FRIENDSHIP_PERMIT');
   const p=body(c);if(!pos(p?.approvalRecord)||new Set([id,p.approvalRecord,friendshipSource.evidenceRecord,friendshipSource.sourcePermitId,friendshipSource.sourceApprovalId]).size!==5||!exactKeys(p,{kind:'zs-prod-initial-friendship-schema-permit-v2',approvalRecord:p.approvalRecord,...scope,validUntil:p.validUntil}))fail('FRIENDSHIP_PERMIT');
   const a=await get('/issues/comments/'+p.approvalRecord,'FRIENDSHIP_APPROVAL'),e=await get('/issues/comments/'+friendshipSource.evidenceRecord,'FRIENDSHIP_SOURCE_EVIDENCE'),r=await get('/actions/runs/'+runId,'FRIENDSHIP_RUN');
   if(!record(a,p.approvalRecord)||!exactKeys(body(a),{kind:'zs-prod-initial-friendship-schema-approval-v2',...scope})||!record(e,friendshipSource.evidenceRecord)||!runIdentity(r,runId,friendshipWorkflowId,runNumber,rev,'main','workflow_dispatch',friendshipWorkflow)||r.status!=='in_progress'||r.conclusion!==null)fail('FRIENDSHIP_APPROVAL_OR_RUN');
   const evidence=body(e),w=verifyInitialReleaseClosedRecoveryWitness(evidence.witness),digest=require('node:crypto').createHash('sha256').update(JSON.stringify(w)).digest('hex');
   const pins={sourceRunId:friendshipSource.sourceRunId,sourceRunNumber:friendshipSource.sourceRunNumber,sourcePermitId:friendshipSource.sourcePermitId,sourceApprovalId:friendshipSource.sourceApprovalId};
   const result={priorNumber:6,newNumber:7,versionCount:6,deploymentCount:5,remoteAuthorized:false,publicationAllowed:false,releaseAllowed:false,apiCalls:56,rowsRead:708,rowsWritten:0,assetBuckets:0,quotaMode:'INDIVIDUALLY_APPROVED_UNKNOWN',accountQuotaVerified:false,accountUpperBoundProven:false};
   if(digest!==friendshipSource.witnessDigest||w.revision!==friendshipSource.sourceRevision||w.targetHash!==targetHash||w.priorNumber!==6||!exactKeys(evidence,{kind:'zs-prod-initial-release-success-witness-v1',...pins,sourceJobId:friendshipSource.sourceJobId,soleIntentCount:1,authorizedIntentCount:1,witness:evidence.witness,authorizationIntent:evidence.authorizationIntent,result:evidence.result})||!exactKeys(evidence.authorizationIntent,{kind:'zs-prod-initial-release-authorized-intent-v1',...pins,sourceRevision:w.revision,targetHash,witnessDigest:digest})||!exactKeys(evidence.result,result))fail('FRIENDSHIP_SOURCE');
   const current=clock(),until=Date.parse(p.validUntil),created=Date.parse(c.created_at),approved=Date.parse(a.created_at),saved=Date.parse(e.created_at),started=Date.parse(r.created_at);
   if(![current,until,created,approved,saved,started].every(Number.isFinite)||new Date(until).toISOString()!==p.validUntil||saved>approved||approved>created||created>started||started>current||until<=current||until-created>3600000)fail('FRIENDSHIP_WINDOW');
   const immutable=[c.body,a.body,e.body,c.created_at,a.created_at,e.created_at];if(original&&!same(original,immutable))fail('FRIENDSHIP_REVOKED');
   if(!pin){
    const source=await get('/actions/runs/'+friendshipSource.sourceRunId,'FRIENDSHIP_SOURCE_RUN'),jobs=await get('/actions/runs/'+friendshipSource.sourceRunId+'/attempts/1/jobs?per_page=100','FRIENDSHIP_SOURCE_JOBS');
    const list=jobs?.jobs,job=Array.isArray(list)?list.find(j=>j.id===friendshipSource.sourceJobId):null;
    if(jobs?.total_count!==3||!Array.isArray(list)||list.length!==3||new Set(list.map(j=>j.id)).size!==3||list.some(j=>j.run_id!==friendshipSource.sourceRunId||j.head_sha!==w.revision||j.run_attempt!==undefined&&j.run_attempt!==1||j.status!=='completed')||!list.some(j=>j.name==='offline'&&j.conclusion==='success')||!list.some(j=>j.name==='deploy_closed'&&j.conclusion==='skipped'))fail('FRIENDSHIP_SOURCE_JOBS');
    const end=Date.parse(source?.updated_at);
    if(!runIdentity(source,friendshipSource.sourceRunId,ordinaryWorkflowId,13,w.revision,'production','push',workflow)||source.status!=='completed'||source.conclusion!=='success'||!Number.isFinite(end)||end<w.notBefore||end>saved||job?.id!==friendshipSource.sourceJobId||job.run_id!==friendshipSource.sourceRunId||job.run_attempt!==undefined&&job.run_attempt!==1||job.head_sha!==w.revision||job.name!=='deploy_production_candidate'||job.status!=='completed'||job.conclusion!=='success')fail('FRIENDSHIP_SOURCE_RUN');
    pin=Object.freeze({revision:rev,witness:w,planDigest:plan.digest});original=immutable;
   }
   if(await proveMain(rev)!==true||clock()>=until||failed)fail('MAIN_CHANGED');at=clock();deadline=until;return true;
  }catch(e){failed=true;throw e}finally{busy=false}
 };
 authorize.assertLocal=()=>{const n=clock();if(failed||busy||!pin||!Number.isFinite(at)||!Number.isFinite(n)||n<at||n-at>15000||n>=deadline)fail('LOCAL_PROOF');return true};
 initialFriendshipAuthorizations.set(authorize,{claim:()=>{authorize.assertLocal();if(claimed)fail('FRIENDSHIP_CONSUMED');claimed=true;return pin}});
 return authorize;
}
async function runAuthorizedInitialFriendship({env,authorize,proveMain,fetcher,githubFetcher=fetch,clock=Date.now,report=()=>{},root=path.resolve(__dirname,'..')}={}){
 const auth=initialFriendshipAuthorizations.get(authorize);
 if(!auth||typeof fetcher!=='function'||typeof proveMain!=='function'||await authorize()!==true)fail('FRIENDSHIP_AUTHORITY');
 const pin=auth.claim(),{input,workerId,proof,token,zoneToken,analytics}=await prepareOrdinaryMetadata({env,authorize,proveMain,fetcher,githubFetcher,clock,report,root,pin});
 const w=pin.witness,friendshipSubject=env.ZS_APP_PROD_OWNER_LINE_USER_ID;
 if(makeInitialFriendshipPlan(friendshipSubject).digest!==pin.planDigest)fail('FRIENDSHIP_PLAN');
 const ctx=createOrdinaryContext({input,workerId,priorRevision:w.priorRevision,priorVersionHash:w.priorVersionHash,priorDeploymentHash:w.priorDeploymentHash,metadataProof:proof,recoveryWitness:w,friendshipSubject,token,zoneToken,analytics,authorize,fetcher,clock,report},true);
 return ctx.reader.migrateFriendship();
}
// Fixed first release only; never accept a DDL, ordinary update or historic
// permit. No new workflow, no production branch change, no deployment call.
const releaseUploadSource=Object.freeze({run:47978789376,job:147182815320,revision:'2ca215bcba374aabb886af0c32eabb13e75ce7c1',record:7504800571,versionHash:'25bdd6dfe032d9c0b0aa567d8c5cf3ec332e944354fe4280edbd159e17f21d2f',deploymentHash:'cea6a58b4f87f12531713f15e294e7ce7d7eba007d79814416305b99b32da553'});
// GEN61: exact prior successes, no reconstructed package or LINE mutation.
const activationPins=Object.freeze({activeNumber:7,createdNumber:8,activeVersionHash:releaseUploadSource.versionHash,createdVersionHash:'119976c652d255c520176388d26adb56d059786d8e1c162e421ed31b5be9882c',activeDeploymentHash:releaseUploadSource.deploymentHash,versionCount:7,deploymentCount:5,packageDigest:'dc8a300146a452a2e683f91c995e2ff191a8b2ef18584574281a15a39107cf82',assetDigest:'4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99'});
const activationSources=Object.freeze([
 {run:47994715721,number:15,revision:'3b0e2c18ab21a2fed9aea951888f27f26819c923',record:7507792160,markers:['run47994715721 workflow442113753 #15 attempt1','final release-version-created-not-deployed','activeVersion7 unchanged hash'+activationPins.activeVersionHash,'createdVersion8 hash'+activationPins.createdVersionHash,'activeDeploymentHash '+activationPins.activeDeploymentHash,'packageDigest '+activationPins.packageDigest,'assetDigest'+activationPins.assetDigest,'registrationVerified=true/closedMetadataVerified=true'],jobs:[[147235202133,'offline','success'],[147236237296,'deploy_closed','success'],[147236240234,'deploy_production_candidate','skipped']]},
 {run:48023809125,number:19,revision:'b7a53d37159dda4b87f42322606d5682d0e43fcc',record:7511655634,markers:['run48023809125 workflow442113753 #19 attempt1','PRODUCTION_LINE_MENU_RESULT: {"created":25,"reused":0,"aliasesCreated":25,"images":7,"linked":0,"defaultChanged":false,"webhookChanged":false,"calls":115,"mutationCount":75,"publicationAllowed":false,"remoteAuthorized":false,"defaultState":"unobservable_403","defaultIdentityVerified":false,"defaultWriteAttempts":0,"state":"line-menu-candidate-verified-not-public","tokenIssues":1,"lineCalls":116,"cloudflareCalls":0,"quotaMode":"NOT_APPLICABLE_NON_CONSUMING","accountQuotaVerified":false,"accountUpperBoundProven":false,"deploymentAllowed":false,"retryAllowed":false}'],jobs:[[147331285885,'offline','success'],[147331855666,'prepare_line_menu','success'],[147331858015,'deploy_closed','skipped'],[147331858426,'deploy_production_candidate','skipped']]}
]);
function initialReleaseActivationMode(event){
 const i=event?.inputs??{},v=i.initial_release_existing_version_deploy;
 if(v===undefined||v==='false')return false;
 if(v!=='true'||['ordinary_closed_update','initial_release_version_upload','initial_release_line_menu_prepare','initial_release_line_menu_inspect'].some(k=>i[k]!==undefined&&i[k]!=='false'))fail('EXISTING_RELEASE_MODE');
 return true;
}
function existingReleaseScope(revision,runNumber){
 return {revision,workflowId:ordinaryWorkflowId,runNumber,targetHash,sourceRunId:activationSources[0].run,evidenceRecord:activationSources[0].record,lineRunId:activationSources[1].run,lineEvidenceRecord:activationSources[1].record,productionRevision:friendshipSource.sourceRevision,witnessDigest:friendshipSource.witnessDigest,...activationPins,maxDeploymentPosts:1,maxVersionUploads:0,maxSqlBatches:2,maxWorkerPuts:0,maxLineCalls:0,measuredD1Required:true,workerQuotaPolicy:'CLOSED_EXISTING_VERSION_WORKER_NO_DATA_ONLY',risk:'ACCOUNT_DAILY_BOUND_UNPROVEN',policyApprovalRecord:7512845872,publicationAllowed:false};
}
function initialReleaseUploadMode(event){
 const v=event?.inputs?.initial_release_version_upload;
 if(v===undefined||v==='false')return false;
 if(v!=='true'||ordinaryMode(event)||event?.inputs?.initial_release_existing_version_deploy!==undefined&&event.inputs.initial_release_existing_version_deploy!=='false')fail('RELEASE_UPLOAD_MODE');return true;
}
async function initialReleaseUploadAuthorization({env,event,proveMain,fetcher=fetch,clock=Date.now,report=()=>{}}={}){
 const activation=initialReleaseActivationMode(event),rev=env?.GITHUB_SHA,runId=Number(env?.GITHUB_RUN_ID),runNumber=Number(env?.GITHUB_RUN_NUMBER),id=Number(event?.inputs?.permit_record);
 if(env?.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repositoryId)||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='deploy_closed'||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_ACTOR!==owner||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==rev||!sha40(rev)||env.ZS_APP_PROD_EXPECTED_SHA!==rev||event?.repository?.id!==repositoryId||event.sender?.id!==ownerId||event.sender.login!==owner||event.inputs?.expected_sha!==rev||!(activation?runNumber>19:initialReleaseUploadMode(event))||!['main','refs/heads/main'].includes(event.ref)||!pos(id)||!pos(runId)||!pos(runNumber)||!['ZS_APP_PROD_FREE_CONFIRMED','ZS_APP_PROD_SCOPE_CONFIRMED','ZS_APP_PROD_ZONE_SCOPE_CONFIRMED'].every(k=>env[k]==='true')||typeof proveMain!=='function'||typeof env.GITHUB_TOKEN!=='string'||env.GITHUB_TOKEN.length<20||env.GITHUB_TOKEN.length>500)fail('RELEASE_UPLOAD_AUTHORIZATION');
 const kind=activation?'zs-prod-initial-release-existing-version-deploy':'zs-prod-initial-release-version-upload',suffix='v2';
 const scope=activation?existingReleaseScope(rev,runNumber):{revision:rev,workflowId:ordinaryWorkflowId,runNumber,targetHash,sourceRunId:releaseUploadSource.run,evidenceRecord:releaseUploadSource.record,sourceRevision:friendshipSource.sourceRevision,witnessDigest:friendshipSource.witnessDigest,priorVersionHash:releaseUploadSource.versionHash,priorDeploymentHash:releaseUploadSource.deploymentHash,maxVersionUploads:1,maxSqlBatches:2,maxWorkerPuts:0,maxLineTokenIssues:1,measuredD1Required:true,workerQuotaPolicy:'NON_CONSUMING_WORKER_NO_DATA_ONLY',publicationAllowed:false};
 const get=(p,stage)=>ordinaryGithubEvidenceRead({fetcher,token:env.GITHUB_TOKEN,p,stage,report,stopOnLimit:true});
 const ownerRecord=(c,n)=>c?.id===n&&c.issue_url==='https://api.github.com/repos/'+repo+'/issues/517'&&c.author_association==='OWNER'&&c.user?.id===ownerId&&c.user.login===owner&&c.user.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&typeof c.body==='string'&&c.body.length<=8192;
 const parse=c=>{try{return JSON.parse(c.body)}catch{fail('RELEASE_UPLOAD_RECORD')}};
 const identity=(r,n,wf,number,sha,file)=>r?.id===n&&r.workflow_id===wf&&r.run_number===number&&r.run_attempt===1&&r.head_sha===sha&&r.head_branch==='main'&&r.event==='workflow_dispatch'&&[file,file+'@main',file+'@refs/heads/main'].includes(r.path)&&r.actor?.id===ownerId&&r.triggering_actor?.id===ownerId&&r.repository?.id===repositoryId&&r.repository?.full_name===repo&&r.head_repository?.id===repositoryId;
 let at=null,deadline=null,pin=null,immutable=null,failed=false,busy=false,claimed=false;
 const authorize=async()=>{
  if(activation&&at!==null&&!failed&&!busy&&Number.isFinite(clock())&&clock()>=at&&clock()-at<12000&&clock()<deadline)return authorize.assertLocal();
  at=null;if(failed||busy){failed=true;fail('RELEASE_UPLOAD_AUTHORITY_TERMINAL')}busy=true;
  try{
   if(await proveMain(rev)!==true)fail('MAIN_CHANGED');
   const c=await get('/issues/comments/'+id,'RELEASE_UPLOAD_PERMIT');if(!ownerRecord(c,id))fail('RELEASE_UPLOAD_PERMIT');
   const p=parse(c);
   if(!pos(p?.approvalRecord)||new Set([id,p.approvalRecord,releaseUploadSource.record,friendshipSource.evidenceRecord,7504007956,7504006408]).size!==6||!exactKeys(p,{kind:kind+'-permit-'+suffix,approvalRecord:p.approvalRecord,...scope,validUntil:p.validUntil}))fail('RELEASE_UPLOAD_PERMIT');
   const a=await get('/issues/comments/'+p.approvalRecord,'RELEASE_UPLOAD_APPROVAL'),r=await get('/actions/runs/'+runId,'RELEASE_UPLOAD_RUN');
   if(!ownerRecord(a,p.approvalRecord)||!exactKeys(parse(a),{kind:kind+'-approval-'+suffix,...scope})||!identity(r,runId,ordinaryWorkflowId,runNumber,rev,workflow)||r.status!=='in_progress'||r.conclusion!==null)fail('RELEASE_UPLOAD_APPROVAL_OR_RUN');
   const now=clock(),until=Date.parse(p.validUntil),approved=Date.parse(a.created_at),created=Date.parse(c.created_at),started=Date.parse(r.created_at);
   if(![now,until,approved,created,started].every(Number.isFinite)||new Date(until).toISOString()!==p.validUntil||approved<Date.parse('2026-12-08T03:30:16Z')||approved>created||created>started||started>now||until<=now||until-created>3600000)fail('RELEASE_UPLOAD_WINDOW');
   const records=[c.body,c.created_at,a.body,a.created_at];if(immutable&&!same(records,immutable))fail('RELEASE_UPLOAD_REVOKED');
   if(!pin){
    const e=await get('/issues/comments/'+releaseUploadSource.record,'RELEASE_UPLOAD_DDL_EVIDENCE'),old=await get('/issues/comments/'+friendshipSource.evidenceRecord,'RELEASE_UPLOAD_CLOSED_WITNESS'),sr=await get('/actions/runs/'+releaseUploadSource.run,'RELEASE_UPLOAD_DDL_RUN'),jobs=await get('/actions/runs/'+releaseUploadSource.run+'/attempts/1/jobs?per_page=100','RELEASE_UPLOAD_DDL_JOBS');
    if(!ownerRecord(e,releaseUploadSource.record)||e.created_at!=='2026-12-08T03:30:16Z'||!['run47978789376 #20 attempt1','final initial-friendship-schema-verified','tables60→61/objects163→166','registrationPreserved=true/newTableEmpty=true',releaseUploadSource.versionHash,releaseUploadSource.deploymentHash,friendshipSource.sourceRevision].every(s=>e.body.includes(s))||!ownerRecord(old,friendshipSource.evidenceRecord))fail('RELEASE_UPLOAD_SOURCE');
    const witness=verifyInitialReleaseClosedRecoveryWitness(parse(old).witness),digest=require('node:crypto').createHash('sha256').update(JSON.stringify(witness)).digest('hex');
    if(digest!==friendshipSource.witnessDigest||witness.targetHash!==targetHash||witness.revision!==friendshipSource.sourceRevision||witness.priorNumber!==6)fail('RELEASE_UPLOAD_SOURCE');
    if(!identity(sr,releaseUploadSource.run,friendshipWorkflowId,20,releaseUploadSource.revision,friendshipWorkflow)||sr.status!=='completed'||sr.conclusion!=='success'||!Number.isFinite(Date.parse(sr.updated_at))||Date.parse(sr.updated_at)>Date.parse(e.created_at)||jobs?.total_count!==2||!Array.isArray(jobs.jobs)||jobs.jobs.length!==2||jobs.jobs.some(j=>j.run_id!==sr.id||j.head_sha!==sr.head_sha||j.status!=='completed'||j.conclusion!=='success'||j.run_attempt!==undefined&&j.run_attempt!==1)||!jobs.jobs.some(j=>j.id===releaseUploadSource.job&&j.name==='add_schema')||!jobs.jobs.some(j=>j.name==='offline'&&j.id===147182753998))fail('RELEASE_UPLOAD_SOURCE_RUN');
    if(activation){
     for(const source of activationSources){
      const e=await get('/issues/comments/'+source.record,'ACTIVATION_SOURCE'),r=await get('/actions/runs/'+source.run,'ACTIVATION_SOURCE_RUN'),j=await get('/actions/runs/'+source.run+'/attempts/1/jobs?per_page=100','ACTIVATION_SOURCE_JOBS');
      if(!ownerRecord(e,source.record)||!source.markers.every(m=>e.body.includes(m))||!identity(r,source.run,ordinaryWorkflowId,source.number,source.revision,workflow)||r.status!=='completed'||r.conclusion!=='success'||![Date.parse(r.updated_at),Date.parse(e.created_at)].every(Number.isFinite)||Date.parse(r.updated_at)>Date.parse(e.created_at)||Date.parse(e.created_at)>approved||j?.total_count!==source.jobs.length||!Array.isArray(j.jobs)||j.jobs.length!==source.jobs.length||new Set(j.jobs.map(x=>x.id)).size!==source.jobs.length||source.jobs.some(([id,name,conclusion])=>!j.jobs.some(x=>x.id===id&&x.name===name&&x.conclusion===conclusion&&x.status==='completed'&&x.run_id===source.run&&x.head_sha===source.revision&&(x.run_attempt===undefined||x.run_attempt===1))))fail('EXISTING_RELEASE_EVIDENCE');
     }
    }
    pin=Object.freeze({revision:rev,witness});immutable=records;
   }
   if(activation){const r=await get('/git/ref/heads/production','ACTIVATION_PRODUCTION_REF');if(r?.ref!=='refs/heads/production'||r.object?.type!=='commit'||r.object.sha!==friendshipSource.sourceRevision)fail('PRODUCTION_CHANGED');}
   if(await proveMain(rev)!==true||clock()>=until||failed)fail('MAIN_CHANGED');at=clock();deadline=until;return true;
  }catch(e){failed=true;throw e}finally{busy=false}
 };
 authorize.assertLocal=()=>{const n=clock();if(failed||busy||!pin||!Number.isFinite(at)||!Number.isFinite(n)||n<at||n-at>15000||n>=deadline)fail('LOCAL_PROOF');return true};
 (activation?initialReleaseActivationAuthorizations:initialReleaseUploadAuthorizations).set(authorize,{claim:()=>{authorize.assertLocal();if(claimed)fail('RELEASE_UPLOAD_CONSUMED');claimed=true;return pin}});
 return authorize;
}
async function verifyReleaseLineIdentity({input,messagingSecret,loginSecret,fetcher,authorize}){
 const t=validateProductionTarget(input);
 if(!t.legacyLine||! /^[0-9a-f]{32}$/i.test(messagingSecret||'')||! /^[0-9a-f]{32}$/i.test(loginSecret||'')||messagingSecret.toLowerCase()===loginSecret.toLowerCase())fail('RELEASE_UPLOAD_LINE_CONFIG');
 const {issueMessagingToken}=await import('../d1-staging/app-native/line-messaging.mjs');
 if(await authorize()!==true)fail('RELEASE_UPLOAD_AUTHORITY');
 let calls=0;
 const token=await issueMessagingToken(t.messagingChannelId,messagingSecret,async(u,o)=>{
  if(++calls!==1||u!=='https://api.line.me/oauth2/v3/token'||o.method!=='POST'||o.redirect!=='manual'||o.body!==new URLSearchParams({grant_type:'client_credentials',client_id:t.messagingChannelId,client_secret:messagingSecret}).toString())fail('RELEASE_UPLOAD_LINE_SCOPE');
  authorize.assertLocal();const r=await fetcher(u,o);if(r?.headers?.get('retry-after')!=null||r?.status===429)fail('RELEASE_UPLOAD_LINE_HTTP');return r;
 });
 if(await authorize()!==true)fail('RELEASE_UPLOAD_AUTHORITY');authorize.assertLocal();
 let response,bot;try{response=await fetcher('https://api.line.me/v2/bot/info',{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(8000)});if(!response.ok||response.redirected!==false||response.headers?.get('retry-after')!=null)fail('RELEASE_UPLOAD_LINE_HTTP');bot=await response.json()}catch{fail('RELEASE_UPLOAD_LINE_IDENTITY')}
 // Historical independent Login console evidence was checked by the
 // existing metadata reader. Same basic ID identifies its linked account;
 // this does not prove current LINE Login or friendship authentication.
 if(calls!==1||bot?.basicId!==t.legacyLine.botBasicId||!/^U[0-9a-f]{32}$/i.test(bot?.userId||''))fail('RELEASE_UPLOAD_LINE_IDENTITY');
 return Object.freeze({bot:bot.userId,linkedBot:bot.userId});
}
async function runAuthorizedExistingReleaseActivation({env,authorize,proveMain,fetcher,githubFetcher=fetch,clock=Date.now,report=()=>{},root=path.resolve(__dirname,'..')}={}){
 const auth=initialReleaseActivationAuthorizations.get(authorize);
 if(!auth||typeof fetcher!=='function'||typeof proveMain!=='function'||await authorize()!==true)fail('EXISTING_RELEASE_AUTHORITY');
 const pin=auth.claim(),{input,workerId,proof,token,zoneToken,analytics}=await prepareOrdinaryMetadata({env,authorize,proveMain,fetcher,githubFetcher,clock,report,root,pin});
 const w=pin.witness,ctx=createOrdinaryContext({input,workerId,priorRevision:w.priorRevision,priorVersionHash:w.priorVersionHash,priorDeploymentHash:w.priorDeploymentHash,metadataProof:proof,recoveryWitness:w,activationSubject:env.ZS_APP_PROD_OWNER_LINE_USER_ID,token,zoneToken,analytics,authorize,fetcher,clock,report},true);
 return ctx.reader.activateExistingRelease();
}
async function runAuthorizedInitialReleaseVersionUpload({env,authorize,proveMain,fetcher,githubFetcher=fetch,clock=Date.now,report=()=>{},root=path.resolve(__dirname,'..')}={}){
 const auth=initialReleaseUploadAuthorizations.get(authorize);
 if(!auth||typeof fetcher!=='function'||typeof proveMain!=='function'||await authorize()!==true)fail('RELEASE_UPLOAD_AUTHORITY');
 const pin=auth.claim(),messagingSecret=env.ZS_APP_PROD_MESSAGING_SECRET,loginSecret=env.ZS_APP_PROD_LINE_LOGIN_CHANNEL_SECRET;
 if(!/^[0-9a-f]{32}$/i.test(messagingSecret||'')||! /^[0-9a-f]{32}$/i.test(loginSecret||'')||messagingSecret.toLowerCase()===loginSecret.toLowerCase())fail('RELEASE_UPLOAD_LINE_CONFIG');
 const {input,workerId,proof,token,zoneToken,analytics}=await prepareOrdinaryMetadata({env,authorize,proveMain,fetcher,githubFetcher,clock,report,root,pin});
 const w=pin.witness,ctx=createOrdinaryContext({input,workerId,priorRevision:w.priorRevision,priorVersionHash:w.priorVersionHash,priorDeploymentHash:w.priorDeploymentHash,metadataProof:proof,recoveryWitness:w,releaseUploadSubject:env.ZS_APP_PROD_OWNER_LINE_USER_ID,token,zoneToken,analytics,authorize,fetcher,clock,report},true);
 return ctx.reader.uploadReleaseVersion({verifyLine:()=>verifyReleaseLineIdentity({input,messagingSecret,loginSecret,fetcher,authorize}),messagingSecret,loginSecret,expectedVersionHash:releaseUploadSource.versionHash,expectedDeploymentHash:releaseUploadSource.deploymentHash});
}
// Ordinary public provider adapter: one existing production Workflow, same
// Environment and exclusion. Never select a historical permit or a generic
// management operation. Reuse the existing metadata, read/rate, quota,
// package and immutable-version contracts. No configuration or business SQL.
async function runAuthorizedT01Candidate(options){
 const auth=t01Authorizations.get(options?.authorize);if(!auth||await options.authorize()!==true)fail('T01_RUNNER_AUTH');
 const t01Rate=require('./app-native-production-version-reset.cjs').createT01BoundedReadRate({report:options.report}),scoped={...options,t01Rate};
 const first=await runAuthorizedPublicCandidate(scoped,false,'register');
 await options.authorize();auth.registered(first);
 const next=await runAuthorizedPublicCandidate(scoped,false,'activate');
 return {...next,registration:{versionHash:first.versionHash,deploymentHash:first.deploymentHash,packageDigest:first.packageDigest},apiCalls:first.apiCalls+next.apiCalls,rowsRead:first.rowsRead+next.rowsRead};
}
async function runAuthorizedT01RetainCandidate(options){
 const auth=t01Authorizations.get(options?.authorize);if(!auth?.retainOnly||await options.authorize()!==true)fail('T01_RETAIN_RUNNER_AUTH');
 const t01Rate=require('./app-native-production-version-reset.cjs').createT01BoundedReadRate({report:options.report});
 return runAuthorizedPublicCandidate({...options,t01Rate},false,'retain');
}
async function runAuthorizedPublicOrdinaryCandidate(options){return runAuthorizedPublicCandidate(options,false)}
async function runAuthorizedEntryPublicCandidate(options){return runAuthorizedPublicCandidate(options,true)}
async function runAuthorizedEntryRecoveryCandidate(options){return runAuthorizedPublicCandidate(options,'recovery')}
// Use the existing metadata, quota, exact role/roster and LINE executor.
// No Worker call, version/configuration write, D1 write or default mutation.
async function runAuthorizedEntryMenuRecovery({env,authorize,proveMain,fetcher=fetch,githubFetcher=fetch,clock=Date.now,report=()=>{},root=path.resolve(__dirname,'..')}={}){
 const auth=entryMenuRecoveryGrants.get(authorize);
 if(!auth||typeof proveMain!=='function'||await authorize()!==true)fail('ENTRY_MENU_RECOVERY_RUNNER');
 const pin=auth.claim(),account=env.ZS_APP_PROD_ACCOUNT_ID,token=env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken=env.ZS_APP_PROD_ZONE_READ_TOKEN,analytics=env.ZS_APP_PROD_ANALYTICS_TOKEN,secret=env.ZS_APP_PROD_MESSAGING_SECRET;
 if(!/^[a-f0-9]{32}$/.test(account||'')||![token,zoneToken,analytics].every(x=>/^\S{20,500}$/.test(x||''))||!/^[a-f0-9]{32}$/i.test(secret||'')||pin.revision!==env.GITHUB_SHA)fail('ENTRY_MENU_RECOVERY_CONFIG');
 const {pins:apac}=require('./app-native-production-release-surface.cjs'),{verifyDatabases}=require('./app-native-production-apac-migration.cjs'),{verifyEntryMenuRecoveryRuntime}=require('./app-native-production-normal-deployment.cjs');
 const {entryRollbackRosterDigest,entryRollbackCatalogDigest,rosterSql,createEntryRosterRecoveryWithReadDb}=require('./app-native-production-entry-menu-rollback.cjs');
 const {checkQuota}=require('./d1-quota-preflight.cjs'),{loadGeneratedMenus}=require('./app-native-production-line-menu-execution.cjs');
 const {issueMessagingToken}=await import('../d1-staging/app-native/line-messaging.mjs'),{menuApi}=await import('../d1-staging/app-native/rich-menu.mjs');
 const api='https://api.cloudflare.com/client/v4/',prefix=api+'accounts/'+account+'/',wl='workers/workers?page=1&per_page=100',sp='workers/scripts/'+spec.worker;
 const rate=createBoundedReadRate({report}),start=clock(),day=new Date(start).toISOString().slice(0,10);
 let calls=0,workerId=null,reads=0,rowsRead=0,lineCalls=0,posts=0,tokenIssues=0,phase='METADATA',runtime=null;
 const window=()=>{const n=clock();if(!Number.isSafeInteger(n)||n<start||n-start>600000||new Date(n).toISOString().slice(0,10)!==day)fail('ENTRY_MENU_RECOVERY_WINDOW');return n};
 const scoped=async()=>{window();try{return authorize.assertLocal()}catch{return await authorize()===true&&authorize.assertLocal()}};
 const transport=async(url,o)=>{window();if(++calls>100||o?.redirect!=='manual')fail('ENTRY_MENU_RECOVERY_HTTP');const r=await fetcher(url,o);if(r?.ok!==true||r.redirected!==false||r.headers?.get('retry-after')!=null)fail('ENTRY_MENU_RECOVERY_HTTP');return r};
 const get=createClient({account,token,zoneToken,closureReadOnly:true,boundedReadRate:rate,clock,fetcher:transport});
 const read=async p=>(await get({path:p})).result;
 const verifyWorker=w=>{if(w?.id!==workerId||w.name!==spec.worker||targetCommitment({accountId:account,workerId,databaseId:apac.sourceDb})!==targetHash||w.subdomain?.enabled!==true||w.subdomain?.previews_enabled!==false)fail('ENTRY_MENU_RECOVERY_TARGET');return w};
 const metaFetch=async(url,o)=>{
  if(phase!=='METADATA'||o?.method!=='GET'||o.redirect!=='manual'||o.headers?.authorization!=='Bearer '+token||!url.startsWith(prefix))fail('ENTRY_MENU_RECOVERY_METADATA');
  const p=url.slice(prefix.length);if(![wl,'d1/database?page=1&per_page=100','workers/workers/'+workerId].includes(p))fail('ENTRY_MENU_RECOVERY_METADATA');
  const b=await get({path:p});
  if(p===wl){if(workerId!==null)fail('ENTRY_MENU_RECOVERY_METADATA');const w=complete(b,1)[0];workerId=w.id;verifyWorker(w)}
  else if(p==='d1/database?page=1&per_page=100')verifyDatabases(b);else verifyWorker(b.result);
  return {ok:true,redirected:false,json:async()=>b};
 };
 const prepared=await supplyVersionInputs({env,read:p=>fs.readFileSync(path.join(root,p),'utf8'),proveMain,verifyPreparation:authorize,fetcher:metaFetch,githubFetcher,state:'public-apac-pair'});
 const input={...prepared.privateTarget,databaseId:apac.database},target=validateProductionTarget(input);
 if(prepared.expectedTarget?.workerId!==workerId||targetCommitment(prepared.expectedTarget)!==targetHash||prepared.privateTarget.databaseId!==apac.sourceDb||target.accountId!==account||target.revision!==pin.revision)fail('ENTRY_MENU_RECOVERY_METADATA');
 phase='READ';
 const oldPins={sourceRevision:entryPublicPrior.priorRevision,activeVersionHash:entryPublicPrior.priorVersionHash,activeNumber:entryPublicPrior.activeNumber,packageDigest:entryPublicPrior.priorPackageDigest,priorTagPrefix:entryPublicPrior.priorTagPrefix,nrRefreshTransition:'retain'};
 const observe=async()=>{
  if(await authorize()!==true)fail('ENTRY_MENU_RECOVERY_AUTH');
  verifyWorker(complete(await get({path:wl}),1)[0]);verifyDatabases(await get({path:'d1/database?page=1&per_page=100'}));
  const wp='workers/workers/'+workerId,vs=complete(await get({path:wp+'/versions?page=1&per_page=100'}),entryPublicPrior.versionCount+1),v=vs.find(x=>x.number===entryPublicPrior.activeNumber);
  if(!validUuid(v?.id)||versionHash(v.id)!==pin.activeVersionHash)fail('ENTRY_MENU_RECOVERY_VERSION');
  return verifyEntryMenuRecoveryRuntime({input,version:await read(wp+'/versions/'+v.id+'?include=modules'),activeVersion:await read(sp+'/versions/'+v.id),deployments:await get({path:sp+'/deployments?page=1&per_page=100'}),schedules:(await read(sp+'/schedules'))?.schedules,pins:oldPins,activeDeploymentHash:pin.activeDeploymentHash,now:window()});
 };
 const measure=async()=>{const fence=createReadOnlyFetch(account,(url,o)=>{if(url!==api+'graphql'||o.method!=='POST'||o.headers?.authorization!=='Bearer '+analytics)fail('ENTRY_MENU_RECOVERY_QUOTA');rate.before();return transport(url,o).then(r=>{rate.after({headers:r.headers,credential:'analytics',status:r.status});return r})},require('./app-native-production-schema.cjs').buildPlan());const q=await checkQuota({account,token:analytics,fetcher:fence.read,now:window()});verifyQuota(q,window());return q};
 runtime=await observe();const quota=await measure();
 const fresh=async()=>{rate.before();const r=await transport(prefix+wl,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)});rate.after({headers:r.headers,credential:'bootstrap',status:r.status});const b=await r.json();verifyWorker(complete(b,1)[0]);const p=rateSample(r.headers,window());requireFresh(p,window());return p};
 const pre=await fresh();
 const query=async({sql,params})=>{
  if(await scoped()!==true||++reads>60||typeof sql!=='string'||!/^SELECT /.test(sql)||!Array.isArray(params))fail('ENTRY_MENU_RECOVERY_QUERY');
  verifyQuota(quota,window());rate.before();const r=await transport(prefix+'d1/database/'+target.databaseId+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({batch:[{sql,params}]}),signal:AbortSignal.timeout(20000)});
  mutationRate(r.headers,pre,report,0);rate.afterMutation({headers:r.headers,status:r.status,globalName:pre.name});
  const b=await r.json(),v=b?.result?.[0],n=v?.meta?.rows_read;
  if(b?.success!==true||!empty(b.errors)||!Array.isArray(b.result)||b.result.length!==1||v?.success!==true||!Array.isArray(v.results)||!Number.isSafeInteger(n)||n<v.results.length||v.meta.rows_written!==0||(rowsRead+=n)>2048)fail('ENTRY_MENU_RECOVERY_QUERY_RESULT');
  return b;
 };
 const leaseSql="SELECT lease_id,lease_until_ms,blocked_until_ms,(SELECT json_group_array(member_id) FROM (SELECT member_id FROM app_entry_menu_progress WHERE status='unknown' ORDER BY member_id LIMIT 101)) AS unknown_members FROM app_entry_menu_sync WHERE singleton_key='entry'";
 const lease=async()=>{const v=(await query({sql:leaseSql,params:[]})).result[0].results;if(v.length!==1||!(v[0].lease_id===null||typeof v[0].lease_id==='string'&&validUuid(v[0].lease_id))||!Number.isSafeInteger(v[0].lease_until_ms)||v[0].lease_until_ms<0||v[0].lease_until_ms>window()||!Number.isSafeInteger(v[0].blocked_until_ms)||v[0].blocked_until_ms<0||v[0].blocked_until_ms>window())fail('ENTRY_MENU_RECOVERY_LEASE');const a=JSON.parse(v[0].unknown_members);if(!Array.isArray(a)||a.length>100||new Set(a).size!==a.length||a.some(x=>typeof x!=='string'||!x||x.length>100))fail('ENTRY_MENU_RECOVERY_LEASE');return a};
 const excluded=await lease(),people=(await query({sql:rosterSql,params:[]})).result[0].results,rosterDigest=entryRollbackRosterDigest(people);
 if(pin.mode==='restore'&&(rosterDigest!==pin.rosterDigest||people.length!==pin.rosterCount))fail('ENTRY_MENU_RECOVERY_ROSTER');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-entry-menu-recovery-'));
 try{
  const {menus,tabs}=await loadGeneratedMenus(root,dir,pin.revision);
  const lineFetch=async(url,o)=>{
   if(await scoped()!==true||o?.redirect!=='manual'||++lineCalls>10+people.length+5*(pin.chunkCount??0)+6)fail('ENTRY_MENU_RECOVERY_LINE');
   const issue=url==='https://api.line.me/oauth2/v3/token';
   if(issue){if(++tokenIssues!==1||o.method!=='POST'||o.body!==new URLSearchParams({grant_type:'client_credentials',client_id:target.messagingChannelId,client_secret:secret}).toString())fail('ENTRY_MENU_RECOVERY_TOKEN')}
   else if(o.method==='POST'){
    if(pin.mode!=='restore'||!/^https:\/\/api\.line\.me\/v2\/bot\/user\/U[a-f0-9]{32}\/richmenu\/richmenu-[a-f0-9]{32}$/i.test(url)||++posts>pin.chunkCount||await authorize()!==true)fail('ENTRY_MENU_RECOVERY_LINE_WRITE');
    authorize.assertLocal();
   }else if(o.method!=='GET'||!/^https:\/\/api(?:-data)?\.line\.me\/v2\/bot\//.test(url))fail('ENTRY_MENU_RECOVERY_LINE');
   const response=await fetcher(url,o);
   if(response?.redirected!==false||response.headers?.get('retry-after')!==null||!(response.status===200&&response.ok===true||o.method==='GET'&&/^https:\/\/api\.line\.me\/v2\/bot\/user\/U[a-f0-9]{32}\/richmenu$/i.test(url)&&response.status===404))fail('ENTRY_MENU_RECOVERY_LINE_RESPONSE');
   return response;
  };
  const messagingToken=await issueMessagingToken(target.messagingChannelId,secret,lineFetch);
  if(!/^\S{30,500}$/.test(messagingToken||''))fail('ENTRY_MENU_RECOVERY_TOKEN');
  const bot=await menuApi(messagingToken,'/info',{fetcher:lineFetch}),hook=await menuApi(messagingToken,'/channel/webhook/endpoint',{fetcher:lineFetch}),catalog=await menus.discoverProductionCatalog(messagingToken,lineFetch,{rev4:true}),def=await menuApi(messagingToken,'/user/all/richmenu',{fetcher:lineFetch}),catalogDigest=entryRollbackCatalogDigest(catalog);
  if(bot?.userId!==runtime.botId||bot.basicId!==target.legacyLine?.botBasicId||hook?.active!==true||hook.endpoint!==target.origin+'/d1-app/v1/line/webhook'||def?.richMenuId!==catalog.registration||pin.mode==='restore'&&catalogDigest!==pin.catalogDigest)fail('ENTRY_MENU_RECOVERY_CATALOG');
  let result={state:'known-roster-inspected',rosterVerified:false,rosterCount:people.length,rosterDigest,catalogDigest,unknownSyncSubjects:people.filter(r=>excluded.includes(r.member_id)).length,postAttempts:0,providerQuiescenceVerified:false,unregisteredSubjectsVerified:false,retryAllowed:false};
  if(pin.mode==='restore'){
   const scope={...runtime,revision:pin.revision,rosterDigest,catalogDigest,rosterCount:people.length,chunkStart:pin.chunkStart,chunkCount:pin.chunkCount,excludedMemberIds:excluded};
   const run=await createEntryRosterRecoveryWithReadDb({input,menus,tabs,token:messagingToken,scope,query,maxQueries:57,maxRowsRead:2048-rowsRead,assertScope:scoped,clock:window,fetcher:lineFetch,report:v=>report('MENU_RECOVERY_PROGRESS',v)});
   result=await run();
   if(result.postAttempts!==posts)fail('ENTRY_MENU_RECOVERY_RESULT');
  }
  const after=await lease();if(!same(excluded,after)||!same(runtime,await observe()))fail('ENTRY_MENU_RECOVERY_CHANGED');
  confirmBracket(pre,await fresh(),report);await measure();if(await authorize()!==true||tokenIssues!==1)fail('ENTRY_MENU_RECOVERY_FINAL');
  return Object.freeze({...result,rosterDigest,catalogDigest,activeVersionHash:pin.activeVersionHash,activeDeploymentHash:pin.activeDeploymentHash,lineCalls,postAttempts:posts,queryCalls:reads,rowsRead,rowsWritten:0,providerQuiescenceVerified:false,unregisteredSubjectsVerified:false,completeRecoveryVerified:false,remoteAuthorized:false,retryAllowed:false});
 }catch(e){report('MENU_RECOVERY_STOP_NO_RETRY',{lineCalls,postAttempts:posts,queryCalls:reads,rowsRead,retryAllowed:false});throw e}
 finally{fs.rmSync(dir,{recursive:true,force:true})}
}
function projectV14MatchRollbackSnapshots(current,prior,pin){
 const w=pin.approvalScope,deployments=current.deployments?.result?.deployments,versions=current.versions?.result;
 const active=deployments?.[0],deployedAt=Date.parse(active?.created_on),createdAt=Date.parse(current.version?.created_on);
 if(!Array.isArray(deployments)||deployments.length!==pin.deploymentCount+1||!Array.isArray(versions)||versions.length!==pin.versionCount+1||
  !validUuid(active?.id)||deploymentCommitment(active.id)!==w.sourceDeploymentHash||!Number.isFinite(createdAt)||!Number.isFinite(deployedAt)||
  createdAt<pin.sourceStartedAt||createdAt>deployedAt||deployedAt<pin.sourceIntentAt||deployedAt>pin.sourceEndedAt||
  !validUuid(prior?.view?.id)||versionHash(prior.view.id)!==pin.priorVersionHash)fail('ENTRY_V14_ROLLBACK_HISTORY');
 // Historical inventory is the exact immutable prefix preceding this known
 // creation/activation. Current settings are separately verified against the
 // actually active new version before any rollback request.
 const historicalVersions={...current.versions,result:versions.filter(v=>v.id!==current.version.id),
  result_info:{page:1,count:pin.versionCount,total_count:pin.versionCount,total_pages:1}};
 const historicalDeployments={...current.deployments,result:{...current.deployments.result,deployments:deployments.slice(1)}};
 if(historicalDeployments.result_info!==undefined)historicalDeployments.result_info={page:1,count:pin.deploymentCount,total_count:pin.deploymentCount,total_pages:1};
 const bindings=prior.view.resources?.bindings;
 const before={...current,versions:historicalVersions,deployments:historicalDeployments,version:prior.module,activeVersion:prior.view,
  runtimeVersions:[prior.module,prior.view],bindings,settings:{...current.settings,bindings},now:createdAt};
 const created={...before,versions:current.versions,created:current.version,createdBindings:current.bindings};
 return {before,created};
}
async function runAuthorizedPublicCandidate({env,authorize,proveMain,fetcher=fetch,githubFetcher=fetch,clock=Date.now,report=()=>{},root=path.resolve(__dirname,'..'),t01Rate}={},entryMode,t01Mode=null){
 const restoring=entryMode==='recovery',auth=(t01Mode?t01Authorizations:restoring?entryRecoveryAuthorizations:entryMode?entryPublicAuthorizations:publicOrdinaryAuthorizations).get(authorize);
 if(!auth||typeof proveMain!=='function'||await authorize()!==true)fail('PUBLIC_RUNNER_NOT_ACTIVE');
 const grant=t01Mode?auth.scopeFor(t01Mode):auth.claim(),retain=entryMode===false&&grant.entryReleaseTransition==='retain';if(retain)entryMode='retain';
 if(grant.v14Operation&&(!grant.connected||entryMode!=='retain'))fail('ENTRY_V14_OFFLINE_SCOPE');
 const matchOperation=grant.connected?grant.v14Operation:null,matchRollback=matchRollbackOperation(matchOperation),entry1121=is1121Operation(matchOperation),retain1121=!!t01Mode||is1121RetainOperation(matchOperation),resume1121=is1121ResumeOperation(matchOperation),retainedV16=matchOperation==='v16_recover',retainedRollback=matchOperation==='v16_rollback'&&grant.approvalScope?.retainedApprovalId!==undefined;
 // The first package containing the lock must not run ahead of schema prep.
 // Never infer permission from a local file: it only adds a fail-closed check.
 if(matchOperation==='v16_ordinary'&&fs.existsSync(path.join(root,'d1-staging/app-native/schedule-participation-lock.mjs'))&&
  grant.activeNumber>=19&&!grant.approvalScope?.participationLockSchemaDigest)fail('PARTICIPATION_LOCK_SCHEMA_EVIDENCE');
 if(t01Mode==='register')report('T01_UPGRADE_SCOPE',{executionRevision:grant.revision,applicationRevision:grant.applicationRevision,sourceVersionHash:grant.priorVersionHash,sourceDeploymentHash:grant.priorDeploymentHash,assetDigest:grant.assetDigest});
 const pin=restoring?Object.freeze({...grant,...entryPublicPrior,nrRefreshTransition:'retain'}):grant,account=env.ZS_APP_PROD_ACCOUNT_ID,token=env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken=env.ZS_APP_PROD_ZONE_READ_TOKEN,analytics=env.ZS_APP_PROD_ANALYTICS_TOKEN;
 if(!/^[a-f0-9]{32}$/.test(account||'')||![token,zoneToken,analytics].every(x=>/^\S{20,500}$/.test(x||''))||pin.revision!==env.GITHUB_SHA)fail('PUBLIC_CONFIG');
 const {pins:apac}=require('./app-native-production-release-surface.cjs');
 const {verifyDatabases}=require('./app-native-production-apac-migration.cjs');
 const api='https://api.cloudflare.com/client/v4/',prefix=api+'accounts/'+account+'/',wl='workers/workers?page=1&per_page=100',sp='workers/scripts/'+spec.worker;
 const zone='zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal';
 const rate=t01Mode?t01Rate:createBoundedReadRate({report}),start=clock(),day=new Date(start).toISOString().slice(0,10);
 if(t01Mode&&!rate)fail('T01_RATE_SCOPE');
 if(pin.indexInstallOnly===true&&t01Mode!=='retain'||pin.indexCatalogProfile!==undefined&&t01Mode!=='retain')fail('T01_INDEX_SCOPE');
 let calls=0,workerId=null,phase='METADATA',candidateId=null,lastRate=null,publicCalls=0,rowsRead=0,entryAfter=null;
 const window=()=>{const n=clock();if(!Number.isSafeInteger(n)||n<start||n-start>600000||new Date(n).toISOString().slice(0,10)!==day)fail('PUBLIC_WINDOW');return n};
 const transport=async(url,o)=>{
  window();if(++calls>(pin.indexInstallOnly===true?180:t01Mode&&['T01_INSTALL','T01_INSPECT'].includes(phase)?1100:100)||o?.redirect!=='manual')fail('PUBLIC_HTTP_SCOPE');
  const r=await fetcher(url,o);
  if(r?.ok!==true||r.redirected!==false||r.headers?.get('retry-after')!=null)fail('PUBLIC_HTTP');
  return r;
 };
 const get=createClient({account,token,zoneToken,closureReadOnly:true,boundedReadRate:rate,clock,fetcher:transport});
 const read=async p=>(await get({path:p})).result;
 const verifyWorker=w=>{
  if(w?.id!==workerId||w.name!==spec.worker||targetCommitment({accountId:account,workerId,databaseId:apac.sourceDb})!==targetHash||w.subdomain?.enabled!==true||w.subdomain?.previews_enabled!==false||w.observability?.enabled!==false||w.logpush!==false)fail('PUBLIC_TARGET');
  return w;
 };
 const metaFetch=async(url,o)=>{
  if(phase!=='METADATA'||o?.method!=='GET'||o.redirect!=='manual'||o.headers?.authorization!=='Bearer '+token||!url.startsWith(prefix))fail('PUBLIC_METADATA_SCOPE');
  const p=url.slice(prefix.length);
  if(![wl,'d1/database?page=1&per_page=100','workers/workers/'+workerId].includes(p))fail('PUBLIC_METADATA_SCOPE');
  const b=await get({path:p});
  if(p===wl){if(workerId!==null)fail('PUBLIC_METADATA_SCOPE');const w=complete(b,1)[0];workerId=w.id;verifyWorker(w)}
  else if(p==='d1/database?page=1&per_page=100')verifyDatabases(b);
  else verifyWorker(b.result);
  return {ok:true,redirected:false,json:async()=>b};
 };
 const prepared=await supplyVersionInputs({env,read:p=>fs.readFileSync(path.join(root,p),'utf8'),proveMain,verifyPreparation:authorize,fetcher:metaFetch,githubFetcher,state:'public-apac-pair'});
 const preparedInput={...prepared.privateTarget,databaseId:apac.database},target=validateProductionTarget(preparedInput);
 if(prepared.expectedTarget?.workerId!==workerId||targetCommitment(prepared.expectedTarget)!==targetHash||prepared.privateTarget.databaseId!==apac.sourceDb||target.accountId!==account||target.revision!==pin.revision||prepared.receiptMetadataVerified!==true||prepared.receiptHistoryVerified!==true||prepared.lineConsoleEvidenceVerified!==true||prepared.receiptLiveProbePerformed!==false||prepared.lineAuthenticationVerified!==false)fail('PUBLIC_METADATA');
 const input=t01Mode?{...preparedInput,revision:pin.applicationRevision}:restoring?{...preparedInput,revision:grant.sourceApplicationRevision??grant.sourceRevision}:pin.resume57?{...preparedInput,revision:pin.sourceRevision}:pin.nrRecovery?{...preparedInput,revision:pin.nrRecovery.revision}:matchOperation?{...preparedInput,revision:pin.approvalScope.applicationRevision}:preparedInput;
 // #1094: read-only signed probes before normal version/activation mutations.
 // No CF/D1 calls or retries, no bootstrap, no receipt/claim/file writes.
 // Existing preparation, metadata, authorization and quota gates remain.
 await authorize();
 if(await verifyNormalReceiptCompatibility({input,seed:env.ZS_APP_PROD_KEY_SEED,report:name=>report(name,{})})!==true)fail('RECEIPT_COMPATIBILITY');
 await authorize();
 report('NORMAL_RECEIPT_COMPATIBILITY_VERIFIED',{protocol:2,probes:3});
 const pins={targetHash:targetCommitment({accountId:account,workerId,databaseId:target.databaseId}),sourceRevision:pin.priorRevision,activeVersionHash:pin.priorVersionHash,activeDeploymentHash:pin.priorDeploymentHash,packageDigest:pin.priorPackageDigest,assetDigest:pin.assetDigest,activeNumber:pin.activeNumber,versionCount:pin.versionCount,deploymentCount:pin.deploymentCount,priorTagPrefix:pin.priorTagPrefix,nrRefreshTransition:pin.nrRefreshTransition,...(pin.approvalScope?.participationLockSchemaDigest?{participationLockSchemaDigest:pin.approvalScope.participationLockSchemaDigest}:{}),...(pin.approvalScope?.parkingSchemaDigest?{parkingSchemaDigest:pin.approvalScope.parkingSchemaDigest}:{}),...(pin.approvalScope?.miniappLinkTransition?{miniappLinkTransition:pin.approvalScope.miniappLinkTransition}:{}),...(retain?{entryReleaseTransition:'retain'}:{}),...(t01Mode&&pin.t01Namespace?{t01Namespace:pin.t01Namespace}:{}),...(pin.indexCatalogProfile!==undefined?{indexCatalogProfile:pin.indexCatalogProfile}:{}),...(t01Mode==='register'&&pin.registrationDirect===true?{registrationDirect:true}:{}),...rewards.fields(pin.approvalScope)};
 // Approved HEAD/tree only. Build tool receives no production credentials.
 let pack;
 if(t01Mode!=='inspect'&&!pin.nrRecovery&&!pin.resume57&&!restoring&&!matchRollback&&!retainedV16&&!resume1121){
 const exec=require('node:child_process').execFileSync,dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-prod-public-'));
 try{
  const sourceRoot=matchOperation&&!retain1121?path.join(root,entry1121?'v16-accepted-source':'v14-match-accepted-source'):root;
  const git=(...args)=>exec('git',['-C',sourceRoot,...args],{encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:10000}).trim();
  const clean=()=>matchOperation?git('rev-parse','HEAD')===input.revision&&git('status','--porcelain','--untracked-files=all')==='':
   git('status','--porcelain','--untracked-files=all','--','d1-staging','scripts')==='';
  if(await proveMain(pin.revision)!==true||!clean())fail('PUBLIC_SOURCE');
  const js="const fs=require('node:fs');const o=JSON.parse(fs.readFileSync(0,'utf8'));process.stdout.write(JSON.stringify(require(o.module)."+(t01Mode?'materializeProductionT01Bundle':pins.miniappLinkTransition?'materializeMiniappRetainBundle':entry1121||retain1121?'materializeOffline1121Bundle':entryMode?'materializeOfflineEntryReleaseBundle':'materializeInitialReleaseBundle')+"(o.options"+(entry1121||retain1121?",o.activationAt":"")+(pins.miniappLinkTransition&&!t01Mode?",o.miniappLinkTransition":"")+")));";
  const options={input,root:sourceRoot,dir,runtimeDir:env.ZS_OFFLINE_RUNTIME_DIR,pdfDist:env.ZS_RECEIPT_PDF_DIST,builtAt:t01Mode?'2027-01-01T00:00:00.000Z':entry1121?'2026-12-15T17:28:15.000Z':matchOperation?'2026-12-14T02:41:00.000Z':new Date(window()).toISOString()};
  pack=JSON.parse(exec(process.execPath,['-e',js],{input:JSON.stringify({module:path.join(sourceRoot,'scripts/app-native-production-normal-package.cjs'),options,...(entry1121||retain1121?{activationAt:pin.approvalScope.activationAt}:{}),...(pins.miniappLinkTransition?{miniappLinkTransition:pins.miniappLinkTransition}:{})}),encoding:'utf8',env:{PATH:env.PATH||'',HOME:dir,LANG:'C.UTF-8',CI:'true',ZS_NR_ART_PYTHON:env.ZS_NR_ART_PYTHON||''},stdio:['pipe','pipe','ignore'],timeout:180000,maxBuffer:96*1024*1024}));
  if(await proveMain(pin.revision)!==true||!clean())fail('PUBLIC_SOURCE');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
 if(t01Mode&&(await authorize()!==true||auth.pinPackage({digest:pack.digest,assetDigest:pack.pdf.digest})!==true))fail('T01_PACKAGE_PIN');
 report('PUBLIC_PACKAGE_VERIFIED',{revision:input.revision,packageDigest:pack.digest,assetDigest:pack.pdf.digest,bytes:pack.bytes});
 }else if(t01Mode!=='inspect'&&!restoring&&!pin.resume57&&!matchRollback&&!retainedV16&&!resume1121)report('PUBLIC_RECOVERY_PIN',{revision:pin.nrRecovery.revision,versionHash:pin.nrRecovery.versionHash,packageDigest:pin.nrRecovery.packageDigest});
 phase=retainedRollback?'V16_RETAINED_ROLLBACK_BEFORE':retainedV16?'V16_RETAINED_BEFORE':matchRollback?'V14_CURRENT':pin.nrRecovery||pin.resume57||resume1121?'UPLOADED':'BEFORE';
 const bounded=async(url,o,credential)=>{rate.before();const r=await transport(url,o);rate.after({headers:r.headers,credential,status:r.status});return r};
 const fresh=async()=>{
  const r=await bounded(prefix+wl,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)},'bootstrap');
  const at=window(),b=await r.json();if(!okEnvelope(b))fail('PUBLIC_FRESH');verifyWorker(complete(b,1)[0]);
  lastRate=rateSample(r.headers,at);requireFresh(lastRate,window());return lastRate;
 };
 const measure=async()=>{
  // Fresh, strictly measured pair each time; exact GraphQL read scope.
  const fence=createReadOnlyFetch(account,(url,o)=>{
   if(url!==api+'graphql'||o?.method!=='POST'||o.headers?.authorization!=='Bearer '+analytics)fail('PUBLIC_QUOTA_SCOPE');
   return bounded(url,o,'analytics');
  },require('./app-native-production-schema.cjs').buildPlan());
  const q=await collectQuota({account,token:analytics,fetcher:fence.read,clock:window,report,readPolicy:pin.readPolicy});
  if(pins.practiceRewardsTransition==='enable'&&!matchRollback&&(!pin.rewardProbeEvidence||q.d1.rowsRead+pin.rewardProbeEvidence.estimatedDailyReadRows+50000>=3500000))fail('PRACTICE_REWARDS_PROJECTED_RESERVE');
  return q;
 };
 const t01NamespaceInventory=async()=>{
  if(!t01Mode||await authorize()!==true)fail('T01_NAMESPACE_AUTH');
  const r=await bounded(prefix+'workers/durable_objects/namespaces?page=1&per_page=100',{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)},'bootstrap');
  return require('./production-t01-do-transition.cjs').parseNamespaceInventory(await r.json());
 };
 const schema=async()=>{
  if(await authorize()!==true)fail('PUBLIC_AUTHORITY');
  const pre=await fresh();requireFresh(pre,window());authorize.assertLocal();
  const schemaPlan=entryMode?require('./app-native-production-entry-schema.cjs').productionEntrySchemaPlan():require('./app-native-production-receipt-schema.cjs').productionReceiptSchemaPlan();
  const sampleCheck=!t01Mode&&(entry1121||retain1121)&&!matchRollback&&['BEFORE','UPLOADED','V16_RETAINED_BEFORE'].includes(phase);
  const sampleTools=sampleCheck?require('./app-native-production-1121.cjs'):null;
  const releaseSchema=pin.approvalScope?.participationLockSchemaDigest?parkingReleaseCatalog.selectProductionParkingReleaseCatalog(pin.approvalScope):null;
  const retainCatalog=t01Mode==='retain'?require('./production-t01-catalog.cjs'):null;
  const body=JSON.stringify({batch:[retainCatalog?retainCatalog.retainRawQuery():releaseSchema?.query??schemaPlan.query,...(sampleCheck?[sampleTools.sampleCatalogQuery]:[])]});
  rate.before();
  const r=await transport(prefix+'d1/database/'+target.databaseId+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body,signal:AbortSignal.timeout(20000)});
  mutationRate(r.headers,pre,report,2);rate.afterMutation({headers:r.headers,status:r.status,globalName:pre.name});
  const b=await r.json();
  if(sampleCheck){const s=sampleTools.verifySampleCatalog(b);rowsRead+=s.rowsRead;report('ENTRY_1121_SAMPLE_CATALOG_VERIFIED',{scanned:s.scanned,slots:s.slots,staticSlots:s.staticSlots,selectable:s.selectable,rowsRead:s.rowsRead});}
  const catalog=sampleCheck?{...b,result:[b.result[0]]}:b;
  const v=(retainCatalog?(pins.indexCatalogProfile!==undefined?retainCatalog.verifyIndexedRetainCatalog:retainCatalog.verifyRetainCatalog):releaseSchema?releaseSchema.verify:
   entryMode?require('./app-native-production-entry-schema.cjs').verifyProductionEntrySchema:require('./app-native-production-receipt-schema.cjs').verifyProductionReceiptSchema)(catalog);rowsRead+=v.rowsRead;
  confirmBracket(pre,await fresh(),report);
  // Do not treat the exact seven definitions alone as a healthy migrated
  // ledger. Require a clean certificate before and after an ordinary update.
  if(v.mode==='certified'){
   const q29=require('./q29-production-ledger-catalog.cjs');
   if(!retain1121||await authorize()!==true)fail('PUBLIC_Q29_AUTHORITY');
   const statePre=await fresh();requireFresh(statePre,window());authorize.assertLocal();
   rate.before();
   const sr=await transport(prefix+'d1/database/'+target.databaseId+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({batch:[q29.stateQuery]}),signal:AbortSignal.timeout(20000)});
   mutationRate(sr.headers,statePre,report,0);rate.afterMutation({headers:sr.headers,status:sr.status,globalName:statePre.name});
   const state=await sr.json();rowsRead+=q29.verifyCertifiedState(state);confirmBracket(statePre,await fresh(),report);
   catalog.ledgerState=state;
  }
  return catalog;
 };

 // #1121 retained activation reuses the credentialed normal runner and its
 // protected environment, exact quotas and bounded client, but not upload,
 // build, rollback, LINE or readback-only authorization. Source pins are
 // fixed; the APAC database target commitment is derived only after the
 // original-account/worker and exact database-pair checks above.
 if(retainedV16||retainedRollback){
  const {pins:sourcePins}=require('./app-native-production-1121-readback.cjs'),{retained1121Audit:audit}=require('./app-native-production-normal-deployment.cjs');
  const retainedPins=Object.freeze({...sourcePins,targetHash:pins.targetHash});
  if(input.revision!==sourcePins.applicationRevision||target.databaseId!==apac.database||pin.approvalScope.activationAt!==sourcePins.activationAt||
   (retainedV16?!Object.entries(retained1121SourceFields()).every(([k,v])=>pin.approvalScope[k]===v):pin.approvalScope.sourceVersionHash!==sourcePins.createdVersionHash||pin.approvalScope.sourcePackageDigest!==sourcePins.packageDigest))fail('ENTRY_1121_RETAINED_TARGET');
  const wp='workers/workers/'+workerId,vpath=wp+'/versions?page=1&per_page=100',dpath=sp+'/deployments?page=1&per_page=100';
  const recheck=async x=>{
   if(await authorize()!==true)fail('PUBLIC_AUTHORITY');
   const v=await get({path:vpath}),d=await get({path:dpath});
   return same(v.result,x.versions.result)&&same(d.result,x.deployments.result)&&same(v.result_info,x.versions.result_info)&&same(d.result_info??null,x.deployments.result_info??null);
  };
  const observeRetained=async stage=>{
   if(phase!==stage||await authorize()!==true)fail('ENTRY_1121_RETAINED_PHASE');
   const w=verifyWorker(complete(await get({path:wl}),1)[0]),dbs=await get({path:'d1/database?page=1&per_page=100'});verifyDatabases(dbs);
   const database=dbs.result.find(d=>d.uuid===target.databaseId),versions=await get({path:vpath}),deployments=await get({path:dpath});
   const vs=complete(versions,15),prior=vs.find(v=>v.number===15),candidate=vs.find(v=>v.number===16);
   if(!validUuid(prior?.id)||!validUuid(candidate?.id)||versionHash(prior.id)!==sourcePins.priorVersionHash||versionHash(candidate.id)!==sourcePins.createdVersionHash||candidateId!==null&&candidateId!==candidate.id)fail('ENTRY_1121_RETAINED_VERSION');
   candidateId=candidate.id;
   const priorVersion=await read(wp+'/versions/'+prior.id+'?include=modules'),priorView=await read(sp+'/versions/'+prior.id);
   const candidateVersion=await read(wp+'/versions/'+candidate.id+'?include=modules'),candidateView=await read(sp+'/versions/'+candidate.id);
   const subdomain=await read(sp+'/subdomain'),domains=await read('workers/domains?service='+encodeURIComponent(spec.worker)),schedules=(await read(sp+'/schedules'))?.schedules,scripts=await read('workers/scripts');
   const zones=complete(await get({path:zone,zone:true}),0),pages=complete(await get({path:'pages/projects?page=1&per_page=10'}),0),settings=await read(sp+'/settings'),secrets=await read(sp+'/secrets');
   const x={accountId:account,databaseId:target.databaseId,database,worker:w,subdomain,domains,schedules,scripts,zones,pages,settings,secrets,versions,deployments,priorVersion,priorView,candidateVersion,candidateView,schema:await schema(),now:window()};
   if(await recheck(x)!==true)fail('ENTRY_1121_RETAINED_INVENTORY_CHANGED');
   x.now=window();phase=stage==='V16_RETAINED_BEFORE'?'V16_RETAINED_READY':stage==='V16_RETAINED_ROLLBACK_BEFORE'?'V16_RETAINED_ROLLBACK_BEFORE':'V16_RETAINED_DONE';return x;
  };
  const request=async(url,o,kind,intentAt)=>{
   if(!Number.isSafeInteger(intentAt)||window()<intentAt||window()-intentAt>500||phase!=='V16_RETAINED_READY'||kind!=='V16_RETAINED_DEPLOY'||url!==prefix+sp+'/deployments'||o.method!=='POST'||o.redirect!=='manual'||!validUuid(candidateId)||
    o.body!==JSON.stringify({strategy:'percentage',versions:[{version_id:candidateId,percentage:100}]}))fail('ENTRY_1121_RETAINED_MUTATION_SCOPE');
   authorize.assertLocal();requireFresh(lastRate,window());if(window()+60000>=Date.parse(sourcePins.activationAt))fail('ENTRY_1121_RETAINED_BOUNDARY');
   rate.before();phase='V16_RETAINED_SENT';
   report('V16_RETAINED_DEPLOY_AUTHORIZED',{runId:pin.runId,executionRevision:pin.revision,applicationRevision:input.revision,sourceVersionHash:pin.priorVersionHash,sourceDeploymentHash:pin.priorDeploymentHash,createdVersionHash:sourcePins.createdVersionHash,packageDigest:sourcePins.packageDigest,assetDigest:sourcePins.assetDigest,activationAt:sourcePins.activationAt,auditRecord:audit.record,approvalId:pin.approvalId,permitId:pin.permitId,intentAt});
   const r=await transport(url,{...o,headers:{...o.headers,authorization:'Bearer '+token}});
   rate.afterMutation({headers:r.headers,status:r.status,globalName:lastRate.name});return r;
  };
  const publicGet=async(url,o)=>{if(++publicCalls>4||o.method!=='GET'||o.redirect!=='manual'||![target.origin+'/d1-app/v1/health',target.origin+'/d1-app/v1/auth/session'].includes(url)||o.headers?.authorization!==undefined)fail('PUBLIC_HTTP_PROBE_SCOPE');window();return fetcher(url,o)};

  if(retainedRollback){
   // Reuse the established rollback execution sequence and fresh gates.
   // Only this source kind uses the retained history reconstruction.
   const {prepareOffline1121RetainedRollback,verifyOffline1121RetainedRollback}=require('./app-native-production-normal-deployment.cjs');
   const source={startedAt:pin.sourceStartedAt,deployIntentAt:pin.sourceIntentAt,endedAt:pin.sourceEndedAt,deploymentHash:pin.approvalScope.sourceDeploymentHash};
   const check=async()=>{if(await authorize()!==true)fail('ENTRY_V14_ROLLBACK_AUTH')};
   const observe=()=>observeRetained('V16_RETAINED_ROLLBACK_BEFORE');
   verifyCombinedQuota(await measure(),window());await check();
   const before=await observe();
   prepareOffline1121RetainedRollback({input,workerId,observation:before,pins:retainedPins,source,lateWitness:pin.lateWitness});
   const q=await measure();verifyCombinedQuota(q,window());await check();
   const current=await observe(),plan=prepareOffline1121RetainedRollback({input,workerId,observation:current,pins:retainedPins,source,lateWitness:pin.lateWitness});
   if(calls+35>100||await recheck(current)!==true)fail('ENTRY_V14_ROLLBACK_BUDGET');
   await check();
   const pre=await fresh();requireFresh(pre,window());verifyCombinedQuota(q,window());authorize.assertLocal();
   const at=window(),id=current.priorView.id;
   if(phase!=='V16_RETAINED_ROLLBACK_BEFORE'||plan.method!=='POST'||plan.path!==sp+'/deployments'||!validUuid(id)||plan.body!==JSON.stringify({strategy:'percentage',versions:[{version_id:id,percentage:100}]}))fail('ENTRY_V14_MUTATION_SCOPE');
   report('ENTRY_V14_ROLLBACK_INTENT',{sourceVersionHash:sourcePins.createdVersionHash,restoreVersionHash:sourcePins.priorVersionHash});
   phase='V16_RETAINED_ROLLBACK_SENT';let response,body;
   try{
    rate.before();
    response=await transport(prefix+plan.path,{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:plan.body,signal:AbortSignal.timeout(60000)});
    rate.afterMutation({headers:response.headers,status:response.status,globalName:pre.name});
    body=await response.json();
    if(!okEnvelope(body)||!validUuid(body.result?.id))fail('ENTRY_V14_ROLLBACK_ACK_UNKNOWN_NO_RETRY');
    const ack=deploymentCommitment(body.result.id);
    report('ENTRY_V14_ROLLBACK_ACK_NOT_FINAL',{deploymentHash:ack});
    mutationRate(response.headers,pre,report,0);confirmBracket(pre,await fresh(),report);
    await check();
    const result=verifyOffline1121RetainedRollback({plan,observation:await observeRetained('V16_RETAINED_ROLLBACK_SENT'),notBefore:at});
    if(result.deploymentHash!==ack||result.activeVersion!==15||phase!=='V16_RETAINED_DONE')fail('ENTRY_V14_ROLLBACK_READBACK');
    await check();await readPublicUpdateHealth({origin:input.origin,authorize,publicGet,window});
    verifyCombinedQuota(await measure(),window());await check();
    if(publicCalls!==2)fail('ENTRY_V14_ROLLBACK_FINAL');
    return Object.freeze({...result,state:'entry-1121-retained-rollback-verified',revision:pin.priorRevision,executionRevision:pin.revision,healthVerified:true,unauthenticatedRefused:true,cronCount:3,versionUploads:0,deploymentPosts:1,configurationWrites:0,rowsWritten:0,apiCalls:calls,rowsRead,publicChecks:publicCalls});
   }catch(err){report('ENTRY_V14_ROLLBACK_STOP_NO_RETRY',{phase,retryAllowed:false});throw err}
  }

  const run=createOffline1121RetainedSequence({input,workerId,pins:retainedPins,audit,authorize,authorizeMutation:auth.mutation,measure,fresh,recheck,readBefore:()=>observeRetained('V16_RETAINED_BEFORE'),readAfter:()=>observeRetained('V16_RETAINED_SENT'),request,publicGet,reserve:(mutations,reads)=>calls+mutations+reads<=100,clock:window,report});
  const result=await run();if(phase!=='V16_RETAINED_DONE'||publicCalls!==4)fail('ENTRY_1121_RETAINED_FINAL');
  return Object.freeze({...result,state:'entry-1121-retained-update-verified',recoveredExistingVersion:true,priorAuditFailureVerified:true,revision:input.revision,executionRevision:pin.revision,sourceRevision:pin.priorRevision,packageDigest:sourcePins.packageDigest,assetDigest:sourcePins.assetDigest,cronConfigured:true,cronCount:3,apiCalls:calls,rowsRead,publicChecks:publicCalls});
 }

 // Recovery: do not rebuild or execute historical code. Read exact
 // immutable deployed bytes and compare the original source-job package
 // digest/length, module name and retained PDF manifest before any mutation.
 if(restoring){
  const {entryReleaseModuleName,pdfPlan}=require('./app-native-production-normal-package.cjs'),witness=grant.witness;
  let base=null,priorId=null,nextId=null;
  phase='RECOVERY_BEFORE';
  const observeRecovery=async(stage)=>{
   if(phase!==stage||await authorize()!==true)fail('ENTRY_RECOVERY_OBSERVATION_PHASE');
   const w=verifyWorker(complete(await get({path:wl}),1)[0]),dbs=await get({path:'d1/database?page=1&per_page=100'});verifyDatabases(dbs);
   const database=dbs.result.find(d=>d.uuid===target.databaseId),wp='workers/workers/'+workerId,versions=await get({path:wp+'/versions?page=1&per_page=100'}),deployments=await get({path:sp+'/deployments?page=1&per_page=100'});
   const vs=complete(versions,pin.versionCount+1),prior=vs.find(v=>v.number===pin.activeNumber),next=vs.find(v=>v.number===pin.activeNumber+1);
   if(!validUuid(prior?.id)||!validUuid(next?.id)||versionHash(prior.id)!==pin.priorVersionHash||versionHash(next.id)!==grant.activeVersionHash||base&&(prior.id!==priorId||next.id!==nextId))fail('ENTRY_RECOVERY_VERSION');
   priorId=prior.id;nextId=next.id;
   const activeId=stage==='RECOVERY_ROLLED'?priorId:nextId;
   const activeVersion=await read(sp+'/versions/'+activeId),version=await read(wp+'/versions/'+activeId+'?include=modules');
   const settings=await read(sp+'/settings'),secrets=await read(sp+'/secrets'),subdomain=await read(sp+'/subdomain'),schedules=(await read(sp+'/schedules'))?.schedules;
   let x;
   if(!base){
    const priorVersion=await read(wp+'/versions/'+priorId+'?include=modules'),priorView=await read(sp+'/versions/'+priorId);
    const domains=await read('workers/domains?service='+encodeURIComponent(spec.worker)),scripts=await read('workers/scripts'),zones=complete(await get({path:zone,zone:true}),0),pages=complete(await get({path:'pages/projects?page=1&per_page=10'}),0);
    if(priorView?.id!==priorId||priorView.number!==priorVersion.number)fail('ENTRY_RECOVERY_VERSION');
    const m=version.modules?.find(v=>v.name===entryReleaseModuleName),code=Buffer.from(m?.content_base64||'','base64').toString('utf8'),digest=require('node:crypto').createHash('sha256').update(code).digest('hex'),pdf=pdfPlan(loadPdfAssets(env.ZS_RECEIPT_PDF_DIST));
    if(digest!==witness.packageDigest||digest!==grant.sourcePackageDigest||Buffer.byteLength(code)!==witness.packageBytes||pdf.digest!==grant.assetDigest)fail('ENTRY_RECOVERY_PACKAGE');
    pack={main:entryReleaseModuleName,modules:{[entryReleaseModuleName]:code},bytes:witness.packageBytes,digest,pdf,releaseAllowed:false,deploymentAllowed:false};
    x={domains,scripts,zones,pages,priorVersion,priorBindings:priorView.resources?.bindings,candidateVersion:version,candidateBindings:activeVersion.resources?.bindings};
   }else x={...base};
   x={...x,accountId:account,database,worker:w,subdomain,schedules,settings,secrets,versions,deployments,version,activeVersion,bindings:activeVersion?.resources?.bindings,runtimeVersions:[version,activeVersion],schema:await schema(),now:window()};
   if(!base)base=x;
   phase=stage==='RECOVERY_BEFORE'?(grant.cronCount===3?'RECOVERY_CRON_READY':'RECOVERY_ROLLBACK_READY'):stage==='RECOVERY_CRON_READBACK'?'RECOVERY_ROLLBACK_READY':'RECOVERY_DONE';
   return x;
  };
  // The package is derived from the initial immutable observation. The
  // sequence receives a getter-backed object without any executable code.
  const packView={};for(const k of ['main','modules','bytes','digest','pdf','releaseAllowed','deploymentAllowed'])Object.defineProperty(packView,k,{get:()=>pack?.[k],enumerable:true});
  const request=async(url,o,kind)=>{
   const cron=kind==='ENTRY_RECOVERY_CRON'&&phase==='RECOVERY_CRON_READY'&&url===prefix+sp+'/schedules'&&o.method==='PUT'&&o.body===JSON.stringify([{cron:'0 15 * * *'},{cron:'0-9 3 * * *'}]);
   const rollback=kind==='ENTRY_RECOVERY_ROLLBACK'&&phase==='RECOVERY_ROLLBACK_READY'&&url===prefix+sp+'/deployments'&&o.method==='POST'&&validUuid(priorId)&&o.body===JSON.stringify({strategy:'percentage',versions:[{version_id:priorId,percentage:100}]});
   if(!cron&&!rollback||o.redirect!=='manual')fail('ENTRY_RECOVERY_MUTATION_SCOPE');
   authorize.assertLocal();requireFresh(lastRate,window());rate.before();phase=cron?'RECOVERY_CRON_READBACK':'RECOVERY_ROLLED';
   const r=await transport(url,{...o,headers:{...o.headers,authorization:'Bearer '+token}});rate.afterMutation({headers:r.headers,status:r.status,globalName:lastRate.name});return r;
  };
  const publicGet=async(url,o)=>{if(++publicCalls>2||o.method!=='GET'||o.redirect!=='manual'||![target.origin+'/d1-app/v1/health',target.origin+'/d1-app/v1/auth/session'].includes(url)||o.headers?.authorization!==undefined)fail('PUBLIC_HTTP_PROBE_SCOPE');window();return fetcher(url,o)};
  const sequence=createOfflineEntryRecoverySequence({input,workerId,pack:packView,pins,witness,scope:{...grant,sourceRevision:input.revision},authorize,authorizeMutation:auth.mutation,measure,fresh,clock:window,report,
   readBefore:()=>observeRecovery('RECOVERY_BEFORE'),readCron:()=>observeRecovery('RECOVERY_CRON_READBACK'),readAfter:()=>observeRecovery('RECOVERY_ROLLED'),request,publicGet,reserve:(mutations,reads)=>calls+mutations+reads<=100});
  const result=await sequence();
  if(phase!=='RECOVERY_DONE'||publicCalls!==2)fail('ENTRY_RECOVERY_FINAL');
  return Object.freeze({...result,state:'entry-code-cron-recovery-verified-menu-pending',revision:grant.revision,sourceRevision:input.revision,...(grant.sourceApplicationRevision?{sourceExecutionRevision:grant.sourceRevision}:{}),apiCalls:calls,rowsRead,publicChecks:publicCalls,completeRecoveryVerified:false});
 }
 let rollbackPrior=null;
 const observe=async(expectedPhase,id)=>{
  if(phase!==expectedPhase||await authorize()!==true)fail('PUBLIC_OBSERVATION_PHASE');
  const w=verifyWorker(complete(await get({path:wl}),1)[0]),dbs=await get({path:'d1/database?page=1&per_page=100'});verifyDatabases(dbs);
  const database=dbs.result.find(d=>d.uuid===target.databaseId),wp='workers/workers/'+workerId;
  const versions=await get({path:wp+'/versions?page=1&per_page=100'}),deployments=await get({path:sp+'/deployments?page=1&per_page=100'});
  const vs=complete(versions,pin.versionCount+(expectedPhase==='BEFORE'?0:1)),prior=vs.find(v=>v.number===pin.activeNumber);
  if(!validUuid(prior?.id)||versionHash(prior.id)!==pin.priorVersionHash)fail('PUBLIC_PRIOR');
  if((pin.nrRecovery||pin.resume57||resume1121)&&expectedPhase==='UPLOADED'){
   const created=vs.find(v=>v.number===pin.activeNumber+1);
   if(!validUuid(created?.id)||versionHash(created.id)!==(resume1121?pin.retainResumeWitness.createdVersionHash:pin.resume57?pin.createdVersionHash:pin.nrRecovery.versionHash))fail('PUBLIC_RECOVERY_VERSION');
   id=created.id;candidateId=id;
  }
  if(matchRollback){
   const created=vs.find(v=>v.number===pin.activeNumber+1);
   if(!validUuid(created?.id)||versionHash(created.id)!==pin.approvalScope.sourceVersionHash)fail('ENTRY_V14_ROLLBACK_VERSION');
   id=created.id;
  }
  if(t01Mode==='register'&&pin.registrationDirect===true&&expectedPhase==='DEPLOYED'){if(id!==null)fail('T01_DIRECT_SCOPE');id=vs.find(v=>v.number===pin.activeNumber+1)?.id;candidateId=id;}
  const activeId=['DEPLOYED','V14_CURRENT'].includes(expectedPhase)?id:prior.id;
  if(!validUuid(activeId)||expectedPhase!=='BEFORE'&&(!validUuid(id)||vs.find(v=>v.number===pin.activeNumber+1)?.id!==id))fail('PUBLIC_VERSION');
  const activeVersion=await read(sp+'/versions/'+activeId),version=await read(wp+'/versions/'+activeId+'?include=modules');
  const subdomain=await read(sp+'/subdomain'),domains=await read('workers/domains?service='+encodeURIComponent(spec.worker)),schedules=(await read(sp+'/schedules'))?.schedules,scripts=await read('workers/scripts');
  const zones=complete(await get({path:zone,zone:true}),0),pages=complete(await get({path:'pages/projects?page=1&per_page=10'}),0),settings=await read(sp+'/settings'),secrets=await read(sp+'/secrets');
  const x={accountId:account,database,worker:w,subdomain,domains,schedules,scripts,zones,pages,settings,secrets,versions,deployments,version,activeVersion,bindings:activeVersion?.resources?.bindings,runtimeVersions:[version,activeVersion]};
  if(expectedPhase==='UPLOADED'){
   const created=await read(wp+'/versions/'+id+'?include=modules'),bindingVersion=await read(sp+'/versions/'+id);
   if(created?.id!==id||bindingVersion?.id!==id||bindingVersion.number!==created.number)fail('PUBLIC_CREATED_ID');
   x.created=created;x.createdBindings=bindingVersion.resources?.bindings;x.runtimeVersions.push(created,bindingVersion);
   if(resume1121){
    const {entry1121ModuleName:main,pdfPlan}=require('./app-native-production-normal-package.cjs'),f=pin.retainResumeWitness;
    const code=Buffer.from(created.modules?.find(v=>v.name===main)?.content_base64||'','base64').toString('utf8'),digest=require('node:crypto').createHash('sha256').update(code).digest('hex'),pdf=pdfPlan(loadPdfAssets(env.ZS_RECEIPT_PDF_DIST));
    if(digest!==f.packageDigest||Buffer.byteLength(code)!==f.bytes||pdf.digest!==f.assetDigest)fail('ENTRY_1121_RETAIN_RESUME_PACKAGE');
    pack={main,modules:{[main]:code},bytes:f.bytes,digest,pdf,releaseAllowed:false,deploymentAllowed:false,activationAt:f.activationAt,...(f.miniappLinkTransition?{miniappLinkTransition:f.miniappLinkTransition}:{})};
    report('PUBLIC_PACKAGE_VERIFIED',{revision:input.revision,packageDigest:digest,assetDigest:pdf.digest,bytes:pack.bytes});
   }
   if(pin.resume57){
    const {entryReleaseModuleName,pdfPlan}=require('./app-native-production-normal-package.cjs'),m=created.modules?.find(v=>v.name===entryReleaseModuleName),code=Buffer.from(m?.content_base64||'','base64').toString('utf8'),digest=require('node:crypto').createHash('sha256').update(code).digest('hex'),pdf=pdfPlan(loadPdfAssets(env.ZS_RECEIPT_PDF_DIST));
    if(digest!==pin.resume57.packageDigest||digest!==pin.sourcePackageDigest||Buffer.byteLength(code)!==pin.sourcePackageBytes||pdf.digest!==pin.assetDigest)fail('ENTRY_RESUME57_PACKAGE');
    pack={main:entryReleaseModuleName,modules:{[entryReleaseModuleName]:code},bytes:pin.sourcePackageBytes,digest,pdf,releaseAllowed:false,deploymentAllowed:false};
    report('PUBLIC_PACKAGE_VERIFIED',{revision:input.revision,packageDigest:digest,assetDigest:pdf.digest,bytes:pack.bytes});
   }
  }
  if(expectedPhase==='V14_CURRENT'&&rollbackPrior===null){
   const module=await read(wp+'/versions/'+prior.id+'?include=modules'),view=await read(sp+'/versions/'+prior.id);
   if(module?.id!==prior.id||view?.id!==prior.id||module.number!==pin.activeNumber||view.number!==pin.activeNumber)fail('ENTRY_V14_ROLLBACK_VERSION');
   rollbackPrior={module,view};
  }
  x.schema=await schema();if(t01Mode)x.doNamespaces=await t01NamespaceInventory();
  if(t01Mode==='retain'){
   const ns=require('./production-t01-do-transition.cjs').namespaceState(x.doNamespaces,[],'registered');
   if(require('node:crypto').createHash('sha256').update(ns).digest('hex')!==pin.t01NamespaceHash||pins.t01Namespace&&pins.t01Namespace!==ns)fail('T01_RETAIN_NAMESPACE');
   if(expectedPhase==='BEFORE'&&!pins.t01Namespace)pins.t01Namespace=ns;
   else if(pins.t01Namespace!==ns)fail('T01_RETAIN_NAMESPACE');
  }

  if(t01Mode==='register'&&expectedPhase==='BEFORE'){
   const {archiveBudgetQuery,estimateArchiveRest,ARCHIVE_REST_CEILING}=require('./production-t01-install.cjs'),quota=await measure();
   verifyCombinedQuota(quota,window());if(quota.d1.rowsRead+500000>=3500000||quota.d1.rowsWritten+10000>=70000)fail('T01_ARCHIVE_RESERVE');
   await authorize();const pre=await fresh();requireFresh(pre,window());authorize.assertLocal();rate.before();
   const r=await transport(prefix+'d1/database/'+target.databaseId+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({batch:[archiveBudgetQuery()]}),signal:AbortSignal.timeout(30000)});
   mutationRate(r.headers,pre,report,0);rate.afterMutation({headers:r.headers,status:r.status,globalName:pre.name});const b=await r.json(),v=b?.result?.[0];
   if(!okEnvelope(b)||b.result?.length!==1||v?.success!==true||!Number.isSafeInteger(v.meta?.rows_read)||v.meta.rows_read<0||v.meta.rows_written!==0)fail('T01_ARCHIVE_BUDGET');
   rowsRead+=v.meta.rows_read;confirmBracket(pre,await fresh(),report);
   // existing normal phase transport <=100 calls each; retain both full
   // allowances and archive-specific worst case before first version POST.
   const used=rate.summary().calls,reserved=200,remaining=ARCHIVE_REST_CEILING-used;
   const e=estimateArchiveRest(v.results,{budget:Math.max(0,remaining-reserved)}),decision=used+reserved+e.archiveCalls<=ARCHIVE_REST_CEILING;
   report('T01_ARCHIVE_BUDGET_DECISION',{estimatedArchiveCalls:e.archiveCalls,used,reserved,remaining,files:e.files,rows:e.rows,pages:e.pages,preferFence:e.preferFence,decision:decision?'PASS':'STOP'});
   if(!decision)fail('T01_ARCHIVE_BUDGET');
   report('T01_ARCHIVE_BUDGET_VERIFIED',{estimatedArchiveCalls:e.archiveCalls,remaining,files:e.files});
  }
  x.now=window();
  if(expectedPhase==='V14_CURRENT')return x;
  phase=expectedPhase==='BEFORE'?'UPLOAD_READY':expectedPhase==='UPLOADED'?'DEPLOY_READY':'DONE';
  return x;
 };
 const request=async(url,o,kind)=>{
  const upload=!pin.nrRecovery&&!pin.resume57&&!resume1121&&kind==='PUBLIC_UPLOAD'&&phase==='UPLOAD_READY'&&url===prefix+sp+'/versions?bindings_inherit=strict'&&o.body instanceof FormData;
  const direct=t01Mode==='register'&&pin.registrationDirect===true&&kind==='T01_DIRECT_REGISTER'&&phase==='UPLOAD_READY'&&url===prefix+sp+'?bindings_inherit=strict'&&o.body instanceof FormData;
  const deploy=kind==='PUBLIC_DEPLOY'&&phase==='DEPLOY_READY'&&url===prefix+sp+'/deployments'&&validUuid(candidateId)&&o.body===JSON.stringify({strategy:'percentage',versions:[{version_id:candidateId,percentage:100}]});
  if((!upload&&!deploy&&!direct)||o.method!==(direct?'PUT':'POST')||o.redirect!=='manual'||t01Mode==='register'&&pin.registrationDirect===true&&!direct)fail('PUBLIC_MUTATION_SCOPE');
  authorize.assertLocal();requireFresh(lastRate,window());rate.before();
  if(matchOperation==='update'&&deploy)report('V14_MATCH_DEPLOY_AUTHORIZED',{runId:pin.runId,executionRevision:pin.revision,applicationRevision:input.revision,
   sourceVersionHash:pin.priorVersionHash,sourceDeploymentHash:pin.priorDeploymentHash,createdVersionHash:versionHash(candidateId),
   packageDigest:pack.digest,assetDigest:pack.pdf.digest,intentAt:window()});
  if(!t01Mode&&(entry1121||retain1121)){const at=window();if(entry1121&&at+60000>=Date.parse(pin.approvalScope.activationAt))fail('ENTRY_1121_MUTATION_BOUNDARY');
   if(deploy)report(retain1121?'V16_ORDINARY_DEPLOY_AUTHORIZED':'V16_MATCH_DEPLOY_AUTHORIZED',{runId:pin.runId,executionRevision:pin.revision,applicationRevision:input.revision,sourceVersionHash:pin.priorVersionHash,sourceDeploymentHash:pin.priorDeploymentHash,createdVersionHash:versionHash(candidateId),packageDigest:pack.digest,assetDigest:pack.pdf.digest,activationAt:pin.approvalScope.activationAt,intentAt:at,...rewards.fields(pin.approvalScope)});}
  phase=upload?'UPLOADED':'DEPLOYED'; // consume before dispatch, even on unknown result
  const r=await transport(url,{...o,headers:{...o.headers,authorization:'Bearer '+token}});
  rate.afterMutation({headers:r.headers,status:r.status,globalName:lastRate.name});
  return r;
 };
 const publicGet=async(url,o)=>{
  if(++publicCalls>(pin.indexInstallOnly===true?6:4)||o.method!=='GET'||o.redirect!=='manual'||![target.origin+'/d1-app/v1/health',target.origin+'/d1-app/v1/auth/session'].includes(url)||o.headers?.authorization!==undefined)fail('PUBLIC_HTTP_PROBE_SCOPE');
  window();return fetcher(url,o);
 };
 if(t01Mode==='inspect'){
  phase='T01_INSPECT';const w=grant.witness,dp='d1/database/'+target.databaseId;
  if(await authorize()!==true||auth.mayInspect()!==true)fail('T01_READBACK_AUTH');
  const q=await measure();verifyCombinedQuota(q,window());
  const {MAX_READ}=require('./q29-stage-entry-capacity.cjs');if(q.d1.rowsRead+MAX_READ>=3500000)fail('T01_READBACK_RESERVE');
  const recovery=require('./production-t01-recovery.cjs'),main=require('./app-native-production-normal-package.cjs').entry1121ModuleName;
  const surface=async()=>{
   if(await authorize()!==true||auth.mayInspect()!==true)fail('T01_READBACK_AUTH');
   const wp='workers/workers/'+workerId,versions=await get({path:wp+'/versions?page=1&per_page=100'}),deployments=await get({path:sp+'/deployments?page=1&per_page=100'});
   const inv=recovery.verifyInventory({versions,deployments,scope:grant,witness:w,now:window()}),artifacts=[];
   for(const x of [inv.old,...inv.extra]) artifacts.push({view:await read(sp+'/versions/'+x.id),version:await read(wp+'/versions/'+x.id+'?include=modules')});
   const result=recovery.verifyArtifacts({inventory:inv,artifacts,namespaceInventory:await t01NamespaceInventory(),scope:grant,witness:w,main});
   await authorize();await readPublicUpdateHealth({origin:target.origin,authorize,publicGet,window,t01:{active:result.activeNumber===34,revision:result.sourceRevision}});
   return result;
  };
  const first=await surface();
  const readBatch=async plan=>{
   require('./q29-stage-entry-capacity.cjs').checkBatch(plan);
   if(!plan.length||plan.some(p=>!(/^SELECT /i.test(p.sql)||/^WITH manifest AS /.test(p.sql))||p.sql.includes(';'))||rowsRead>=MAX_READ)fail('T01_READBACK_SQL');
   try{authorize.assertLocal()}catch{await authorize();}
   if(auth.mayInspect()!==true)fail('T01_READBACK_AUTH');
   const pre=await fresh();requireFresh(pre,window());authorize.assertLocal();rate.before();
   const r=await transport(prefix+dp+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({batch:plan}),signal:AbortSignal.timeout(30000)});
   mutationRate(r.headers,pre,report,0);rate.afterMutation({headers:r.headers,status:r.status,globalName:pre.name});const b=await r.json();
   if(!okEnvelope(b)||!Array.isArray(b.result)||b.result.length!==plan.length||b.result.some(x=>x.success!==true||!Array.isArray(x.results)||!Number.isSafeInteger(x.meta?.rows_read)||x.meta.rows_read<0||x.meta.rows_written!==0))fail('T01_READBACK_SQL_RESULT');
   rowsRead+=b.result.reduce((n,x)=>n+x.meta.rows_read,0);if(rowsRead>MAX_READ)fail('T01_READBACK_RESERVE');confirmBracket(pre,await fresh(),report);return b.result.map(x=>x.results);
  };
  const prior=w.prior??w.preFence??null,r=await require('./q29-production-entry-capacity.cjs').observe(readBatch,{prior});
  const last=await surface();if(!same(first,last))fail('T01_READBACK_SURFACE_CHANGED');
  verifyCombinedQuota(await measure(),window());await authorize();
  const next=recovery.nextCandidate(last,r,w);
  const absence=t01RegistrationAbsenceProof(grant,w,last,r,next,0);if(absence)report('T01_REGISTRATION_ABSENCE_PROOF',absence);
  return {...r,runtime:last,...next,state:'t01-production-readback-'+r.state,rowsRead,rowsWritten:0,apiCalls:calls,automaticRollbackAllowed:false,retryAllowed:false,remoteAuthorized:false};
 }
 if(matchRollback){
  const w=pin.approvalScope;
  const start=window();
  verifyCombinedQuota(await measure(),window());
  const current=await observe('V14_CURRENT');
  const {entryReleaseModuleName,entry1121ModuleName,pdfPlan}=require('./app-native-production-normal-package.cjs');
  const main=entry1121||retain1121?entry1121ModuleName:entryReleaseModuleName;
  const code=Buffer.from(current.version.modules?.find(m=>m.name===main)?.content_base64||'','base64');
  const pdf=pdfPlan(loadPdfAssets(env.ZS_RECEIPT_PDF_DIST));
  pack={main,modules:{[main]:code.toString('utf8')},bytes:code.length,
   digest:require('node:crypto').createHash('sha256').update(code).digest('hex'),pdf,releaseAllowed:false,deploymentAllowed:false,...(entry1121||retain1121?{activationAt:w.activationAt}:{}),...(w.miniappLinkTransition?{miniappLinkTransition:w.miniappLinkTransition}:{})};
  const snapshots=entry1121||retain1121?{priorVersion:rollbackPrior.module,priorActiveVersion:rollbackPrior.view}:projectV14MatchRollbackSnapshots(current,rollbackPrior,pin);
  const rollbackRequest=async plan=>{
   const id=rollbackPrior.view.id;
   if(phase!=='V14_CURRENT'||plan.path!==sp+'/deployments'||plan.method!=='POST'||plan.redirect!=='manual'||
    !validUuid(id)||plan.body!==JSON.stringify({strategy:'percentage',versions:[{version_id:id,percentage:100}]}))fail('ENTRY_V14_MUTATION_SCOPE');
   authorize.assertLocal();requireFresh(lastRate,window());rate.before();phase='V14_RESTORED';
   const response=await transport(prefix+plan.path,{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},
    body:plan.body,signal:AbortSignal.timeout(60000)});
   rate.afterMutation({headers:response.headers,status:response.status,globalName:lastRate.name});
   return response;
  };
  try{
   let initial=current;
   const readCurrent=()=>{const observed=initial;initial=null;return observed??observe('V14_CURRENT')};
   const result=await executeV14MatchRollback({pin,input,workerId,pack,...snapshots,authorize,measure,readCurrent,runtimeTargetHash:pins.targetHash,
    readAfter:()=>observe('V14_RESTORED'),request:rollbackRequest,publicGet,fresh,
    reserve:(mutations,reads)=>calls+mutations+Math.max(reads,26)<=100,
    check:async()=>{if(await authorize()!==true)fail('ENTRY_V14_ROLLBACK_AUTH')},window,report,start});
   if(phase!=='DONE'||publicCalls!==2)fail('ENTRY_V14_ROLLBACK_FINAL');
   return {...result,revision:pin.priorRevision,executionRevision:pin.revision,apiCalls:calls,rowsRead,publicChecks:publicCalls};
  }catch(e){
   if(phase!=='V14_CURRENT')report('ENTRY_V14_ROLLBACK_STOP_NO_RETRY',{phase,retryAllowed:false});
   throw e;
  }
 }
 if(pins.practiceRewardsTransition==='probe'){
  if(matchOperation!=='v16_ordinary'||phase!=='BEFORE'||!retain1121||matchRollback||resume1121||pin.nrRecovery||pin.resume57)fail('PRACTICE_REWARDS_PROBE_SCOPE');
  verifyCombinedQuota(await measure(),window());await authorize();
  const before=await observe('BEFORE');
  require('./app-native-production-normal-deployment.cjs').prepareOffline1121RetainPreflight({input,workerId,before,pack,pins,activationAt:pin.approvalScope.activationAt});
  const q=await measure();verifyCombinedQuota(q,window());await authorize();
  const pre=await fresh();requireFresh(pre,window());authorize.assertLocal();
  const {practiceRewardReadProbe}=await import('../d1-staging/app-native/my-smash-rewards.mjs');
  const batch=practiceRewardReadProbe(new Date(window()));
  if(phase!=='UPLOAD_READY'||batch.length!==4||batch.some(x=>!(/^(?:WITH|SELECT) /).test(x.sql)||/;|\b(?:INSERT|UPDATE|DELETE|REPLACE|CREATE|DROP|ALTER|PRAGMA)\b/i.test(x.sql.replace(/'[^']*'/g,''))))fail('PRACTICE_REWARDS_PROBE_SCOPE');
  phase='PRACTICE_REWARD_PROBE_CONSUMED'; // no retry, including unknown result
  report('PRACTICE_REWARDS_PROBE_INTENT',{statements:4,rowsWritten:0});
  rate.before();
  const r=await transport(prefix+'d1/database/'+target.databaseId+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({batch}),signal:AbortSignal.timeout(20000)});
  mutationRate(r.headers,pre,report,0);rate.afterMutation({headers:r.headers,status:r.status,globalName:pre.name});
  const result=rewards.measureProbe(await r.json(),{...q,revision:pin.revision,sourceRevision:pin.priorRevision,sourceVersionHash:pin.priorVersionHash,sourceDeploymentHash:pin.priorDeploymentHash});
  confirmBracket(pre,await fresh(),report);verifyCombinedQuota(await measure(),window());await authorize();
  return result;
 }
  if(pin.indexInstallOnly===true){
  // Separate DDL-only grant: never invoke the Worker mutation sequence.
  if(t01Mode!=='retain'||phase!=='BEFORE'||typeof auth.claimWrite!=='function'||typeof auth.consumeWrite!=='function'||!pin.beforeDigest||!pin.afterDigest)fail('T01_INDEX_INSTALL_SCOPE');
  const ix=require('./production-t01-install.cjs'),catalog=require('./production-t01-catalog.cjs'),dp='d1/database/'+target.databaseId;
  let writeObserved=false;
  const dbGet=async p=>{
   if(p!==dp&&!p.startsWith(dp+'/time_travel/bookmark?timestamp='))fail('T01_INDEX_METADATA_SCOPE');
   if(await authorize()!==true)fail('T01_INDEX_AUTH');
   const r=await bounded(prefix+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)},'bootstrap');
   const b=await r.json();if(!okEnvelope(b))fail('T01_INDEX_METADATA');return b.result;
  };
  const readSurface=async()=>{
   if(await authorize()!==true)fail('T01_INDEX_AUTH');
   // Use the same complete immutable predecessor, catalog, settings,
   // binding, artifact and health verification as a code-only deployment.
   // Only the explicitly acknowledged installation selects exact321.
   if(writeObserved)pins.indexCatalogProfile=catalog.INDEX_PROFILE;
   else if(pins.indexCatalogProfile!==undefined)fail('T01_INDEX_PROFILE');
   phase='BEFORE';
   const before=await observe('BEFORE');
   const p=await require('./app-native-production-normal-deployment.cjs').prepareOfflineT01Upload({mode:'retain',input,workerId,before,pack,pins,activationAt:pin.approvalScope.activationAt});
   if(p.sourceVersion!==35||p.sourceVersionHash!==pin.priorVersionHash||p.sourceDeploymentHash!==pin.priorDeploymentHash||p.assetDigest!==pin.assetDigest||p.remoteAuthorized!==false||p.deploymentAllowed!==false)fail('T01_INDEX_SURFACE');
   await authorize();
   await readPublicUpdateHealth({origin:target.origin,authorize,publicGet,window,t01:{active:true,revision:pin.priorRevision}});
   phase='T01_INDEX_INSTALL';
   const configurationDigest=require('node:crypto').createHash('sha256').update(JSON.stringify([before.bindings,before.subdomain,before.domains,before.schedules,before.settings,before.secrets,pins.targetHash])).digest('hex');
   return {applicationRevision:pin.priorRevision,activeVersion:35,versionHash:pin.priorVersionHash,deploymentHash:pin.priorDeploymentHash,packageDigest:pin.priorPackageDigest,assetDigest:pin.assetDigest,namespaceHash:pin.t01NamespaceHash,runtimeTargetHash:pins.targetHash,versionCount:pin.versionCount,deploymentCount:pin.deploymentCount,mode:'certified',doActive:true,targetVerified:true,configurationDigest};
  };
  const sendBatch=async(plan,write)=>{
   if(phase!=='T01_INDEX_INSTALL'||write!==null&&write!=='install'||writeObserved&&write!==null)fail('T01_INDEX_TRANSPORT_SCOPE');
   require('./q29-stage-entry-capacity.cjs').checkBatch(plan);
   if(write===null&&plan.some(x=>!x.sql.startsWith('SELECT ')||x.sql.includes(';')))fail('T01_INDEX_READ_SCOPE');
   await authorize();const pre=await fresh();requireFresh(pre,window());authorize.assertLocal();
   if(write==='install'&&auth.consumeWrite(plan,pins.targetHash)!==true)fail('T01_INDEX_WRITE_AUTH');
   rate.before();
   const r=await transport(prefix+dp+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({batch:plan}),signal:AbortSignal.timeout(30000)});
   mutationRate(r.headers,pre,report,0);rate.afterMutation({headers:r.headers,status:r.status,globalName:pre.name});const b=await r.json();
   confirmBracket(pre,await fresh(),report);
   if(write==='install'&&b?.success===true&&Array.isArray(b.result)&&b.result.length===plan.length&&b.result.every(x=>x.success===true))writeObserved=true;
   return b;
  };
  const source={applicationRevision:pin.priorRevision,activeVersion:35,versionHash:pin.priorVersionHash,deploymentHash:pin.priorDeploymentHash,packageDigest:pin.priorPackageDigest,assetDigest:pin.assetDigest,namespaceHash:pin.t01NamespaceHash,runtimeTargetHash:pins.targetHash,versionCount:pin.versionCount,deploymentCount:pin.deploymentCount};
  const install=ix.makeReadIndexOperation({operation:'install',source,authorize,authorizeWrite:async w=>w.runtimeTargetHash===pins.targetHash&&await auth.claimWrite(w)===true,measure,readSurface,
   readDatabase:async()=>{const db=await dbGet(dp);return {targetVerified:db?.uuid===target.databaseId&&db.name===spec.database+'-apac',file_size:db?.file_size};},
   readBookmark:async at=>(await dbGet(dp+'/time_travel/bookmark?timestamp='+encodeURIComponent(at)))?.bookmark,
   sendBatch,reserve:(kind,n)=>kind==='read'?calls+n+4<180:calls+n+50<180,clock:window,report});
  const r=await install();
  if(r.state!=='installed-retain-v35'||r.beforeDigest!==pin.beforeDigest||r.afterDigest!==pin.afterDigest||r.writeCalls!==1||!writeObserved||publicCalls!==6||await authorize()!==true||auth.complete()!==true)fail('T01_INDEX_FINAL');
  return Object.freeze({...r,revision:pin.priorRevision,executionRevision:pin.revision,activeVersion:35,versionHash:pin.priorVersionHash,deploymentHash:pin.priorDeploymentHash,healthVerified:true,schemaPreserved:true,configurationWrites:0,versionUploads:0,deploymentPosts:0,apiCalls:calls,rowsRead:r.rowsRead+rowsRead,retryAllowed:false});
 }

 const resumePack={};if(pin.resume57||resume1121)for(const k of ['main','modules','bytes','digest','pdf','releaseAllowed','deploymentAllowed','activationAt','miniappLinkTransition'])Object.defineProperty(resumePack,k,{get:()=>pack?.[k],enumerable:true});
 const sequence=(t01Mode?createOfflineT01UpdateSequence:resume1121?createOffline1121RetainResumeSequence:retain1121?createOffline1121RetainUpdateSequence:entry1121?createOffline1121UpdateSequence:retain?createOfflineEntryOrdinaryUpdateSequence:entryMode?createOfflineEntryPublicUpdateSequence:createPublicOrdinaryUpdateSequence)({input,workerId,pack:pin.resume57||resume1121?resumePack:pack,pins,...(t01Mode?{t01Mode}:{}),...(entry1121||retain1121?{activationAt:pin.approvalScope.activationAt}:{}),recovery:pin.nrRecovery,...(resume1121?{retainResume:pin.retainResumeWitness}:{}),...(pin.resume57?{entryResume:{witness:pin.resume57,scope:pin}}:{}),readPolicy:pin.readPolicy,authorize,...(entryMode?{authorizeEntryMutation:auth.mutation}:{}),measure,fresh,clock:window,report,
  readBefore:()=>observe(pin.nrRecovery||pin.resume57||resume1121?'UPLOADED':'BEFORE'),readCreated:id=>{candidateId=id;return observe('UPLOADED',id)},readAfter:async id=>{if(id!==candidateId)fail('PUBLIC_CREATED_ID');const x=await observe('DEPLOYED',id);if(entryMode)entryAfter=x;return x},request,publicGet,reserve:(mutations,reads)=>calls+mutations+reads+(entryMode===true?27:0)<=100});
 const result=await sequence();
 if(phase!=='DONE'||publicCalls!==4)fail('PUBLIC_FINAL');
 const {activationEvidence,...safeResult}=result;
 if(t01Mode){
  const ns=require('./production-t01-do-transition.cjs').namespaceState(entryAfter.doNamespaces,[], 'registered');
  if(!ns||t01Mode==='activate'&&ns!==pin.t01Namespace)fail('T01_NAMESPACE_RESULT');
  if(t01Mode==='register'){const main=require('./app-native-production-normal-package.cjs').entry1121ModuleName,code=entryAfter.version.modules.find(m=>m.name===main)?.content_base64;if(typeof code!=='string')fail('T01_REGISTERED_CODE');return {...safeResult,namespace:ns,packageDigest:require('node:crypto').createHash('sha256').update(Buffer.from(code,'base64')).digest('hex'),apiCalls:calls,rowsRead};}
  // A retain run ends here: no registration, D1 archive reinstallation,
  // index DDL, settings or LINE mutation, even if a later phase is reachable.
  if(t01Mode==='retain'){
   if(ns!==pins.t01Namespace||result.namespaceHash!==pin.t01NamespaceHash||await authorize()!==true||auth.complete()!==true||result.rowsWritten!==0||result.versionUploads!==1||result.deploymentPosts!==1||result.configurationWrites!==0||result.schemaPreserved!==true||result.healthVerified!==true)fail('T01_RETAIN_FINAL');
   return Object.freeze({...safeResult,state:'t01-retain-code-only-verified',revision:input.revision,executionRevision:pin.revision,packageDigest:pack.digest,assetDigest:pack.pdf.digest,apiCalls:calls,rowsRead,rowsWritten:0,automaticRollbackAllowed:false,retryAllowed:false});
  }
  if(t01Mode!=='activate'||await authorize()!==true||auth.mayInstall()!==true)fail('T01_INSTALL_AUTH');
  report('T01_PRODUCTION_ACTIVE_CODE_VERIFIED',{revision:input.revision,activeVersion:result.activeVersion,versionHash:result.versionHash,deploymentHash:result.deploymentHash,packageDigest:pack.digest,assetDigest:pack.pdf.digest,namespaceHash:result.namespaceHash});
  phase='T01_INSTALL';
  const dp='d1/database/'+target.databaseId;
  const t01Get=async p=>{
   if(p!==dp&&!p.startsWith(dp+'/time_travel/bookmark?timestamp='))fail('T01_D1_METADATA_SCOPE');
   if(await authorize()!==true)fail('T01_INSTALL_AUTH');
   const r=await bounded(prefix+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)},'bootstrap');
   const b=await r.json();if(!okEnvelope(b))fail('T01_D1_METADATA');return b.result;
  };
  const sendBatch=async(plan,write)=>{
   if(phase!=='T01_INSTALL')fail('T01_INSTALL_AUTH');
   if(write)await authorize();else try{authorize.assertLocal()}catch{await authorize();}
   if(auth.mayInstall()!==true)fail('T01_INSTALL_AUTH');
   const pre=await fresh();requireFresh(pre,window());authorize.assertLocal();rate.before();
   const r=await transport(prefix+dp+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({batch:plan}),signal:AbortSignal.timeout(30000)});
   mutationRate(r.headers,pre,report,0);rate.afterMutation({headers:r.headers,status:r.status,globalName:pre.name});const b=await r.json();
   confirmBracket(pre,await fresh(),report);return b;
  };
  const readSurface=async()=>{
   if(await authorize()!==true)fail('T01_INSTALL_AUTH');
   const d=await get({path:sp+'/deployments?page=1&per_page=100'}),v=d?.result?.deployments?.[0];
   if(!validUuid(v?.id)||deploymentCommitment(v.id)!==result.deploymentHash||v.versions?.length!==1||v.versions[0].percentage!==100||versionHash(v.versions[0].version_id)!==result.versionHash)fail('T01_INSTALL_SURFACE');
   const version=await read(sp+'/versions/'+v.versions[0].version_id);
   const actualNs=require('./production-t01-do-transition.cjs').namespaceState(await t01NamespaceInventory(),version?.resources?.bindings,'active');
   if(actualNs!==ns||version.number!==34)fail('T01_INSTALL_NS');
   const h=await fetcher(target.origin+'/d1-app/v1/health',{method:'GET',redirect:'manual',headers:{accept:'application/json',origin:target.origin,'x-zs-request':'1'},signal:AbortSignal.timeout(15000)});
   if(h?.status!==200||h.redirected!==false||h.headers?.get('retry-after')!=null||h.headers?.get('x-zs-entry-transfer-do')!=='active'||h.headers?.get('x-zs-q29-ledger-mode')!=='certified'||h.headers?.get('x-zs-q29-source-revision')!==input.revision)fail('T01_INSTALL_HEALTH');
   const b=await h.json();if(b?.ok!==true||b.service!=='production-normal-candidate'||b.d1!==true||b.businessEnabled!==true||b.scheduleEnabled!==true||b.setupEnabled!==false)fail('T01_INSTALL_HEALTH');
   return {mode:'certified',doActive:true,activeVersion:34,versionHash:result.versionHash,deploymentHash:result.deploymentHash};
  };
  const install=require('./production-t01-install.cjs').makeInstall({authorize,measure,readSurface,readDatabase:async()=>{const db=await t01Get(dp);return {targetVerified:db?.uuid===target.databaseId&&db.name===spec.database+'-apac',file_size:db?.file_size};},readBookmark:async at=>(await t01Get(dp+'/time_travel/bookmark?timestamp='+encodeURIComponent(at)))?.bookmark,sendBatch,reserveArchive:n=>rate.summary().calls+n<=require('./production-t01-install.cjs').ARCHIVE_REST_CEILING,clock:window,report});
  const migrated=await install();return {...safeResult,state:'t01-production-installed-verified',revision:input.revision,executionRevision:pin.revision,packageDigest:pack.digest,assetDigest:pack.pdf.digest,apiCalls:calls,rowsRead:rowsRead+migrated.rowsRead,rowsWritten:migrated.rowsWritten,migrated,configurationWrites:0,realDeviceVerified:false,retryAllowed:false};
 }

 let cronResult=null;
 if(entryMode===true){
  // Do not log internal handles or raw bindings. Successful code switch
  // remains distinguishable from a later configuration failure.
  report('ENTRY_CODE_ACTIVATION_VERIFIED',{versionHash:result.versionHash,deploymentHash:result.deploymentHash,packageDigest:pack.digest,assetDigest:pack.pdf.digest,cronConfigured:false});
  let sent=false,ack=false;
  try{
   if(!entryAfter||!activationEvidence||calls+27>100||await authorize()!==true)fail('ENTRY_CRON_BUDGET');
   // Immutable code + complete current inventories and schedules rechecked
   // before the single fixed PUT; reuse the just verified binding snapshot.
   const x={...entryAfter,versions:await get({path:'workers/workers/'+workerId+'/versions?page=1&per_page=100'}),deployments:await get({path:sp+'/deployments?page=1&per_page=100'}),schedules:(await read(sp+'/schedules'))?.schedules,now:window()};
   const plan=prepareOfflineEntryCronTransition({activation:activationEvidence,observation:x,operation:'enable'}),expected=['0 15 * * *','0-9 3 * * *','*/5 * * * *'];
   if(plan.method!=='PUT'||plan.path!==sp+'/schedules'||plan.body!==JSON.stringify(expected.map(cron=>({cron}))))fail('ENTRY_CRON_SCOPE');
   const q=await measure();verifyCombinedQuota(q,window(),pin.readPolicy);
   if(await authorize()!==true||await auth.mutation('CRON',Object.freeze({revision:input.revision,sourceVersionHash:pin.priorVersionHash,sourceDeploymentHash:pin.priorDeploymentHash,packageDigest:pack.digest,assetDigest:pack.pdf.digest}))!==true)fail('ENTRY_CRON_AUTH');
   if(calls+23>100)fail('ENTRY_CRON_BUDGET');
   const pre=await fresh();requireFresh(pre,window());verifyCombinedQuota(q,window(),pin.readPolicy);authorize.assertLocal();rate.before();
   report('ENTRY_CRON_INTENT',{versionHash:result.versionHash,deploymentHash:result.deploymentHash,cronCount:3,intentAt:window()});
   phase='CRON_WRITTEN';sent=true;
   const response=await transport(prefix+plan.path,{method:'PUT',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:plan.body,signal:AbortSignal.timeout(30000)});
   const body=await response.json();
   if(!okEnvelope(body)||!Array.isArray(body.result?.schedules)||JSON.stringify(body.result.schedules.map(x=>x?.cron).sort())!==JSON.stringify(expected.slice().sort()))fail('ENTRY_CRON_ACK');
   ack=true;report('ENTRY_CRON_ACK_NOT_FINAL',{cronCount:3});mutationRate(response.headers,pre,report,0);rate.afterMutation({headers:response.headers,status:response.status,globalName:pre.name});confirmBracket(pre,await fresh(),report);
   // Reuse the unaffected route/zone/Page evidence from the just
   // verified activation. Read back all changed or identity-related
   // surfaces. This fits the unchanged 60-client / 100-total caps.
   if(phase!=='CRON_WRITTEN'||await authorize()!==true)fail('ENTRY_CRON_READBACK');
   const worker=verifyWorker(complete(await get({path:wl}),1)[0]),dbs=await get({path:'d1/database?page=1&per_page=100'});verifyDatabases(dbs);
   const wp='workers/workers/'+workerId,versions=await get({path:wp+'/versions?page=1&per_page=100'}),deployments=await get({path:sp+'/deployments?page=1&per_page=100'});
   const vs=complete(versions,pin.versionCount+1);
   if(vs.find(v=>v.number===pin.activeNumber+1)?.id!==candidateId)fail('ENTRY_CRON_READBACK');
   const activeVersion=await read(sp+'/versions/'+candidateId),version=await read(wp+'/versions/'+candidateId+'?include=modules'),settings=await read(sp+'/settings'),secrets=await read(sp+'/secrets'),subdomain=await read(sp+'/subdomain'),schedules=(await read(sp+'/schedules'))?.schedules;
   const observed={...entryAfter,worker,database:dbs.result.find(d=>d.uuid===target.databaseId),versions,deployments,activeVersion,version,bindings:activeVersion?.resources?.bindings,runtimeVersions:[version,activeVersion],settings,secrets,subdomain,schedules,schema:await schema(),now:window()};
   cronResult=verifyOfflineEntryCronTransition({plan,observation:observed});phase='CRON_DONE';
   verifyCombinedQuota(await measure(),window(),pin.readPolicy);
   if(phase!=='CRON_DONE'||await authorize()!==true)fail('ENTRY_CRON_FINAL');
  }catch(e){report('ENTRY_CRON_STOP_NO_RETRY',{state:sent?(ack?'acknowledged-readback-incomplete':'sent-ack-unconfirmed'):'not-sent',codeActivationVerified:true,retryAllowed:false});throw e;}
 }
 return {...safeResult,...(retain?{state:resume1121?'entry-1121-retain-resume-verified':retain1121?'entry-1121-retain-update-verified':entry1121?'entry-1121-update-verified':'entry-ordinary-code-update-verified',cronConfigured:true,cronCount:3,configurationWrites:0,scheduledExecutionVerified:false,realDeviceVerified:false}:{}),...(entryMode===true?{state:'entry-code-and-cron-update-verified',cronConfigured:true,cronCount:cronResult.cronCount,scheduledExecutionVerified:false,configurationWrites:1,menuReconciliationRequired:true,realDeviceVerified:false}:{}),revision:input.revision,...(matchOperation?{executionRevision:pin.revision}:{}),...(pin.nrRecovery||pin.resume57||resume1121?{executionRevision:pin.revision,recoveredExistingVersion:true}:{}),sourceRevision:pin.priorRevision,packageDigest:pin.nrRecovery?pin.nrRecovery.packageDigest:pack.digest,assetDigest:pin.nrRecovery?pin.nrRecovery.assetDigest:pack.pdf.digest,apiCalls:calls,rowsRead,publicChecks:publicCalls};
}

async function runAuthorizedOrdinaryCandidate({env,authorize,proveMain,fetcher,githubFetcher=fetch,clock=Date.now,report=()=>{},root=path.resolve(__dirname,'..'),runtimeDir=env?.ZS_OFFLINE_RUNTIME_DIR,pdfDist=env?.ZS_RECEIPT_PDF_DIST}={}){
 const auth=ordinaryAuthorizations.get(authorize);
 if(!auth||typeof fetcher!=='function'||typeof proveMain!=='function'||await authorize()!==true)fail('ORDINARY_RUNNER_NOT_ACTIVE');
 const pin=auth.claim(),{input,workerId,proof,token,zoneToken,analytics,window}=await prepareOrdinaryMetadata({env,authorize,proveMain,fetcher,githubFetcher,clock,report,root,pin});
 // #1094: read-only signed probes before normal version/activation mutations.
 // No CF/D1 calls or retries, no bootstrap, no receipt/claim/file writes.
 // Existing preparation, metadata, authorization and quota gates remain.
 await authorize();
 if(await verifyNormalReceiptCompatibility({input,seed:env.ZS_APP_PROD_KEY_SEED,report:name=>report(name,{})})!==true)fail('RECEIPT_COMPATIBILITY');
 await authorize();
 report('NORMAL_RECEIPT_COMPATIBILITY_VERIFIED',{protocol:2,probes:3});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-prod-ordinary-'));
 try{
  const pack=materializeBundle({input,root,dir,runtimeDir,builtAt:new Date(window()).toISOString(),pdfDist}),assets=loadPdfAssets(pdfDist);
  await authorize();
  report('ORDINARY_PACKAGE_VERIFIED',{digest:pack.digest,pdfDigest:pack.pdf.digest,bytes:pack.bytes,pdfAssets:pack.pdf.count,uiAssets:pack.assets});
  const boundReport=(name,data)=>{
   if(name==='ORDINARY_CLOSED_UPLOAD_INTENT'){
    authorize.assertLocal();
    report('ORDINARY_CLOSED_UPLOAD_AUTHORIZED_INTENT',authorizedIntent({sourceRunId:pin.runId,sourceRunNumber:pin.runNumber,sourcePermitId:pin.permitId,sourceApprovalId:pin.approvalId},data));
   }
   report(name,data);
  };
  return await runOrdinaryClosedCandidate({input,workerId,priorRevision:pin.priorRevision,priorVersionHash:pin.priorVersionHash,priorDeploymentHash:pin.priorDeploymentHash,metadataProof:proof,pack,assets,token,zoneToken,analytics,authorize,fetcher,clock,report:boundReport});
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
// Private candidate wrapper: the existing metadata, quota, transfer and
// readback lifecycle is reused. No exception quota, no release flag, no
// externally supplied target or package. Selected only by explicit execution CLI.
async function runAuthorizedInitialReleasePushCandidate({env,authorize,proveMain,fetcher,githubFetcher,clock=Date.now,report=()=>{},root=path.resolve(__dirname,'..'),runtimeDir=env?.ZS_OFFLINE_RUNTIME_DIR,pdfDist=env?.ZS_RECEIPT_PDF_DIST}={}){
 const auth=initialReleasePushAuthorizations.get(authorize);
 if(!auth||typeof fetcher!=='function'||typeof githubFetcher!=='function'||typeof proveMain!=='function'||await authorize()!==true)fail('ORDINARY_RUNNER_NOT_ACTIVE');
 const pin=auth.claim(),{input,workerId,proof,token,zoneToken,analytics,window}=await prepareOrdinaryMetadata({env,authorize,proveMain,fetcher,githubFetcher,clock,report,root,pin});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-prod-initial-release-'));
 try{
  const pack=materializeInitialReleaseBundle({input,root,dir,runtimeDir,builtAt:new Date(window()).toISOString(),pdfDist}),assets=loadPdfAssets(pdfDist);
  await authorize();
  report('INITIAL_RELEASE_CLOSED_PACKAGE_VERIFIED',{digest:pack.digest,pdfDigest:pack.pdf.digest,bytes:pack.bytes,pdfAssets:pack.pdf.count,uiAssets:pack.assets});
  const boundReport=(name,data)=>{
   if(name==='INITIAL_RELEASE_CLOSED_UPLOAD_INTENT'){
    authorize.assertLocal();
    const witness=verifyInitialReleaseClosedRecoveryWitness(data);
    report('INITIAL_RELEASE_CLOSED_UPLOAD_AUTHORIZED_INTENT',Object.freeze({kind:'zs-prod-initial-release-authorized-intent-v1',sourceRunId:pin.runId,sourceRunNumber:pin.runNumber,sourcePermitId:pin.permitId,sourceApprovalId:pin.approvalId,sourceRevision:pin.revision,targetHash,witnessDigest:require('node:crypto').createHash('sha256').update(JSON.stringify(witness)).digest('hex')}));
   }
   report(name,data);
  };
  return await runOrdinaryUpdateCandidate({input,workerId,priorRevision:pin.priorRevision,priorVersionHash:pin.priorVersionHash,priorDeploymentHash:pin.priorDeploymentHash,metadataProof:proof,pack,assets,token,zoneToken,analytics,authorize,fetcher,clock,report:boundReport},true);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
async function runAuthorizedOrdinaryReadback(options){return runAuthorizedReadbackFor(options,false)}
async function runAuthorizedInitialReleaseReadback(options){return runAuthorizedReadbackFor(options,true)}
async function runAuthorizedReadbackFor({env,authorize,proveMain,fetcher,githubFetcher=fetch,clock=Date.now,report=()=>{},root=path.resolve(__dirname,'..')}={},initialRelease){
 const auth=(initialRelease?initialReleaseReadbackAuthorizations:ordinaryReadbackAuthorizations).get(authorize);
 if(!auth||typeof fetcher!=='function'||typeof proveMain!=='function'||await authorize()!==true)fail('READBACK_SCOPE');
 const pin=auth.claim(),{input,workerId,proof,token,zoneToken,analytics}=await prepareOrdinaryMetadata({env,authorize,proveMain,fetcher,githubFetcher,clock,report,root,pin});
 const w=pin.witness;
 const reader=(initialRelease?createInitialReleaseRecoveryReader:createOrdinaryObservationReader)({input,workerId,priorRevision:w.priorRevision,priorVersionHash:w.priorVersionHash,priorDeploymentHash:w.priorDeploymentHash,metadataProof:proof,recoveryWitness:w,token,zoneToken,analytics,authorize,fetcher,clock,report});
 const result=await reader.recover();
 return Object.freeze({...result,sourceRunId:pin.sourceRunId,sourcePermitId:pin.sourcePermitId});
}
async function run({env,authorize,proveMain,fetcher=fetch,githubFetcher=fetch,clock=Date.now,report=()=>{},root=path.resolve(__dirname,'..'),runtimeDir=env?.ZS_OFFLINE_RUNTIME_DIR,pdfDist=env?.ZS_RECEIPT_PDF_DIST}={}){
 const status=configurationStatus(env);
 if(Object.entries(status).some(([k,v])=>k!=='ZS_APP_PROD_TARGET_MANIFEST'&&v!=='present')||typeof authorize!=='function'||typeof authorize.assertLocal!=='function'||typeof proveMain!=='function'||await authorize()!==true||env.GITHUB_SHA!==env.ZS_APP_PROD_EXPECTED_SHA)fail('CONFIG');
 if(clock()<Date.parse(recoveryNotBefore))fail('OLD_SESSION_NOT_EXPIRED');
 const account=env.ZS_APP_PROD_ACCOUNT_ID,token=env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken=env.ZS_APP_PROD_ZONE_READ_TOKEN,analytics=env.ZS_APP_PROD_ANALYTICS_TOKEN;
 const apiRoot='https://api.cloudflare.com/client/v4/',prefix=apiRoot+'accounts/'+account+'/',workerList=prefix+'workers/workers?page=1&per_page=100',zone=apiRoot+'zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal',sp='workers/scripts/'+spec.worker;
 const started=clock(),day=new Date(started).toISOString().slice(0,10);
 const window=()=>{const n=clock();if(!Number.isFinite(n)||n<started||n-started>540000||new Date(n).toISOString().slice(0,10)!==day)fail('WINDOW');return n};
 let calls=0,target=null,quota=null,rate=null,bracket=false,analyticsCount=0,sqlCalls=0,sessionSent=false,putSent=false,assetCount=0;
 // Capture already authenticated pre-inspection list responses. No duplicate
 // remote reads solely to get their raw IDs.
 let beforeVersions=null,beforeDeployments=null,capture=true;
 const take=()=>{window();if(++calls>60)fail('HTTP_BUDGET')};
 const readScope=async(url,o)=>{
  if(o?.redirect!=='manual')fail('HTTP_SCOPE');take();
  if(o.method==='GET'&&o.body===undefined&&(url.startsWith(prefix)||url===zone)){
   const r=await fetcher(url,o);
   if(bracket&&url===workerList&&o.headers?.authorization==='Bearer '+token){if(r?.ok!==true||r.redirected!==false)fail('REST_READ');rate=rateSample(r.headers,window())}
   if(capture&&r?.ok===true&&r.redirected===false){
    if(/^workers\/workers\/[a-f0-9]{32}\/versions\?page=1&per_page=100$/.test(url.slice(prefix.length)))beforeVersions=await r.clone().json();
    if(url===prefix+sp+'/deployments?page=1&per_page=100')beforeDeployments=await r.clone().json();
   }
   return r;
  }
  if(o.method==='POST'&&url===apiRoot+'graphql'&&o.headers?.authorization==='Bearer '+analytics&&!sessionSent&&++analyticsCount<=2)return fetcher(url,o);
  fail('HTTP_SCOPE');
 };
 const closure=await inspectOnly({account,token,zoneToken,authorize,fetcher:readScope,clock,report,onTarget:t=>{if(target)fail('TARGET');target=t}});
 capture=false;validateClosure(closure);
 if(!target||targetCommitment({accountId:target.accountId,workerId:target.workerId,databaseId:target.databaseId})!==targetHash||!validUuid(target.activeVersionId)||inventoryState(beforeVersions,beforeDeployments,clock).fresh!==target.activeVersionId)fail('TARGET');
 const wp='workers/workers/'+target.workerId,priorId=target.activeVersionId,priorBindings=closure.versionBindings.known;
 verifyPriorSecrets(priorBindings);
 const get=createClient({account,token,zoneToken,closureReadOnly:true,fetcher:readScope,clock,report:name=>{if(/^REST_[A-Z0-9_]+$/.test(name))report(name,{})}});
 const fresh=async()=>{rate=null;bracket=true;try{const w=complete(await get({path:'workers/workers?page=1&per_page=100'}),1)[0];if(w?.id!==target.workerId||w.name!==spec.worker||!Number.isFinite(Date.parse(w.deployed_on))||w.subdomain?.enabled!==false||w.subdomain?.previews_enabled!==false)fail('TARGET_CHANGED');requireFresh(rate,window());return rate}finally{bracket=false}};
 // supplyVersionInputs uses three fixed metadata GETs. Route through the
 // already rate-checked GET client, including its D1 metadata bracket.
 const metadataFetch=async(url,o)=>{
  const p=url.slice(prefix.length);
  if(o?.method!=='GET'||o.redirect!=='manual'||o.headers?.authorization!=='Bearer '+token||!url.startsWith(prefix)||!['workers/workers?page=1&per_page=100','d1/database?page=1&per_page=100',wp].includes(p))fail('METADATA_SCOPE');
  const body=await get({path:p});return {ok:true,redirected:false,json:async()=>body};
 };
 const read=p=>fs.readFileSync(path.join(root,p),'utf8');
 const prepared=await supplyVersionInputs({env,read,proveMain,verifyPreparation:authorize,fetcher:metadataFetch,githubFetcher,state:'closed-deployed'});
 const input=prepared.privateTarget,t=validateProductionTarget(input);
 if(targetCommitment(prepared.expectedTarget)!==targetHash||t.accountId!==account||t.databaseId!==target.databaseId||t.revision!==env.GITHUB_SHA||!t.legacyLine||t.loginChannelId!=='2012934945'||t.messagingChannelId!=='2012596717'||t.fullLiffId!=='2012934945-MPGHJQwN'||prepared.receiptMetadataVerified!==true||prepared.receiptHistoryVerified!==true||prepared.receiptLiveProbePerformed!==false||prepared.lineConsoleEvidenceVerified!==true||prepared.lineAuthenticationVerified!==false)fail('METADATA');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-prod-normal-'));
 try{
  const pack=materializeBundle({input,root,dir,runtimeDir,builtAt:new Date(window()).toISOString(),pdfDist}),assets=loadPdfAssets(pdfDist);
  // Validate exact candidate before any mutating provider request.
  prepareAssets(pack,assets);
  report('PACKAGE_VERIFIED',{digest:pack.digest,pdfDigest:pack.pdf.digest,bytes:pack.bytes,pdfAssets:pack.pdf.count,uiAssets:pack.assets});
  const plan=makePlan(env.ZS_APP_PROD_OWNER_LINE_USER_ID);
  if(plan.digest!=='cb472a252a1b758f071ff0d49c6f414688f3d9fdcab9a1c8c026e4c49bad47d7')fail('SCHEMA_PLAN');
  quota=await collectQuota({account,token:analytics,fetcher:createReadOnlyFetch(account,readScope,plan.original).read,clock});
  const scope=async()=>{await authorize();verifyCombinedQuota(quota,window());return true};
  await scope();report('QUOTA_VERIFIED',{day,rowsRead:quota.d1.rowsRead,rowsWritten:quota.d1.rowsWritten,workerRequests:quota.worker.requests});
  const parse=async(r,kind,optionalAssetResult=false)=>{let b;try{if(r?.ok!==true||r.redirected!==false)fail('HTTP');b=await r.json()}catch{fail(kind+'_RESULT_UNKNOWN_NO_RETRY')}if(!okEnvelope(b)&&!(optionalAssetResult===true&&b?.success===true&&(b.errors===null||empty(b.errors))))fail(kind+'_NOT_CONFIRMED_NO_RETRY');return {ok:true,redirected:false,status:r.status,body:b}};
  let service=null;
  const sampleResponse=(r,pre)=>{if(!service)fail('REST_PLAN');return mutationRate(r.headers,pre,report,service.remaining(),items=>service.observe(items));};
  const schemaRead=async()=>{
   if(sqlCalls>=2)fail('SQL_SCOPE');await scope();const pre=await fresh();requireFresh(pre,window());authorize.assertLocal();
   const body=JSON.stringify({batch:plan.batches[2]});sqlCalls++;take();report('SCHEMA_READ_INTENT',{batch:sqlCalls});
   let r;try{r=await fetcher(prefix+'d1/database/'+target.databaseId+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body,signal:AbortSignal.timeout(20000)})}catch{fail('SQL_RESULT_UNKNOWN_NO_RETRY')}
   const v=await parse(r,'SQL'),verified=verifyBatch(plan,2,v.body);
   if(r.headers?.get('ratelimit')!=null){const sample=rateSample(r.headers,window());if(sample.name!==pre.name)fail('REST_RATE');}
   const post=await fresh();confirmBracket(pre,post,report);
   report('SCHEMA_VERIFIED',{batch:sqlCalls,...verified,tables:60,registrationPreserved:true,newTableEmpty:true});return verified;
  };
  const first=await schemaRead();
  // Account cap includes post-verification; never begin PUT without room.
  // Max 15 management GETs + 3 SQL bracket calls after PUT, plus reserve.
  const reserve=(extra,remaining=21)=>{if(!Number.isSafeInteger(extra)||extra<0||calls+extra+remaining>60)fail('HTTP_BUDGET')};
  let sessionCredential=null,preAsset=null;
  const request=async({kind,url,method,credential,body,json})=>{
   if(method!=='POST')fail('ASSET_SCOPE');
   if(kind==='asset-session'){
    if(sessionSent||url!==prefix+sp+'/assets-upload-session'||credential!==token||typeof body!=='string'||json!==true)fail('ASSET_SCOPE');
    await scope();preAsset=await fresh();requireFresh(preAsset,window());authorize.assertLocal();reserve(2);sessionSent=true;
   }else if(kind==='asset-bucket'){
    if(!sessionSent||putSent||url!==prefix+'workers/assets/upload?base64=true'||credential!==sessionCredential||!(body instanceof FormData)||json!==undefined||++assetCount>6)fail('ASSET_SCOPE');
    authorize.assertLocal();verifyCombinedQuota(quota,window());if(!service)fail('REST_PLAN');service.consume('asset-bucket');
   }else fail('ASSET_SCOPE');
   take();let r;try{r=await fetcher(url,{method,redirect:'manual',headers:{authorization:'Bearer '+credential,...(json?{'content-type':'application/json'}:{})},body,signal:AbortSignal.timeout(60000)})}catch{fail('ASSET_RESULT_UNKNOWN_NO_RETRY')}
   const v=await parse(r,'ASSET',kind==='asset-bucket');
   if(kind==='asset-session'){
    report('ASSET_SESSION_HTTP_ACK_NOT_FINAL',{status:r.status,bodySuccess:true});
    // Validate the exact server-selected plan before applying its reserve.
    // No asset body is transferred before both policy and global checks pass.
    if(v.status!==200)fail('ASSET_SESSION_ACK');
    const buckets=prepareAssets(pack,assets).batches(v.body.result).forms.length;
    service=serviceBudget(buckets,report);sampleResponse(r,preAsset);
    const post=await fresh();confirmBracket(preAsset,post,report);
    sessionCredential=v.body.result?.jwt;
   }else{
    // JWT-specific response cannot replace a same-token global sample.
    // It may add a tighter service constraint; absent headers retain debits.
    sampleResponse(r,preAsset);
   }
   return v;
  };
  const transfer=createAssetTransfer({account,token,target,pack,assets,request,assertScope:scope,reserve,report});
  let preVersions,preDeployments;
  const execute=createClosedUpdateSequence({
   // Historical path already verified authorization and schema above.
   beforeTransfer:()=>true,
   transfer:async()=>{const assetJwt=await transfer();const postAssets=await fresh();confirmBracket(preAsset,postAssets,report);return assetJwt},
   prepare:async assetJwt=>{
  // Re-read version and deployment immediately before inheritance. Never
  // rely on inheritance from an unverified latest or a different version.
  preVersions=await get({path:wp+'/versions?page=1&per_page=100'}),preDeployments=await get({path:sp+'/deployments?page=1&per_page=100'});
  const preInv=inventoryState(preVersions,preDeployments,clock);
  if(preInv.fresh!==priorId||preInv.activeVersion!==4||!same(preVersions.result,beforeVersions.result)||!same(preDeployments.result,beforeDeployments.result))fail('PRIOR_VERSION_CHANGED');
  return prepareClosedUpload({input,seed:env.ZS_APP_PROD_KEY_SEED,lineSecret:env.ZS_APP_PROD_LINE_LOGIN_CHANNEL_SECRET,pack,priorVersionId:priorId,priorBindings,assetJwt,lastAccessSchemaVerified:true});
   },
   put:async upload=>{
  await scope();const pre=await fresh();requireFresh(pre,window());authorize.assertLocal();reserve(1,18);
  if(putSent||upload.path!==sp+'?bindings_inherit=strict'||!(upload.form instanceof FormData))fail('UPLOAD_SCOPE');
  if(!service)fail('REST_PLAN');service.consume('worker-put');
  const at=window();putSent=true;take();report('CLOSED_UPLOAD_INTENT',{packageDigest:pack.digest,assetDigest:pack.pdf.digest});
  let r;try{r=await fetcher(prefix+upload.path,{method:'PUT',redirect:'manual',headers:{authorization:'Bearer '+token},body:upload.form,signal:AbortSignal.timeout(60000)})}catch{fail('UPLOAD_RESULT_UNKNOWN_NO_RETRY')}
  const ack=await parse(r,'UPLOAD');
  report('CLOSED_UPLOAD_ACK_NOT_FINAL',{status:r.status,startupTimeMs:Number.isFinite(ack.body.result?.startup_time_ms)?ack.body.result.startup_time_ms:null});
  if(r.status!==200||ack.body.result?.id!==spec.worker||ack.body.result?.has_assets!==true||ack.body.result?.cache_options?.enabled!==false)fail('UPLOAD_ACK_UNVERIFIED_NO_RETRY');
  sampleResponse(r,pre);const post=await fresh();confirmBracket(pre,post,report);
    return at;
   },
   verify:async(upload,at)=>{
  const worker=(await get({path:wp})).result,sub=(await get({path:sp+'/subdomain'})).result;
  if(worker?.id!==target.workerId||worker.name!==spec.worker||worker.subdomain?.enabled!==false||worker.subdomain?.previews_enabled!==false||worker.observability?.enabled!==false||worker.logpush!==false||!Number.isFinite(Date.parse(worker.deployed_on))||sub?.enabled!==false||sub?.previews_enabled!==false)fail('POST_CLOSURE');
  if(!empty((await get({path:'workers/domains?service='+encodeURIComponent(spec.worker)})).result)||!empty((await get({path:sp+'/schedules'})).result?.schedules))fail('POST_ROUTES');
  const scripts=(await get({path:'workers/scripts'})).result;
  if(!Array.isArray(scripts)||scripts.length!==1||scripts.some(s=>s.id!==spec.worker||s.routes!=null&&!empty(s.routes)))fail('POST_ROUTES');
  complete(await get({path:'zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal',zone:true}),0);
  complete(await get({path:'pages/projects?page=1&per_page=10'}),0);
  const afterVersions=await get({path:wp+'/versions?page=1&per_page=100'}),afterDeployments=await get({path:sp+'/deployments?page=1&per_page=100'});
  const newId=afterVersions.result?.find(v=>v.number===5)?.id;
  verifyInventoryTransition({beforeVersions:preVersions,beforeDeployments:preDeployments,afterVersions,afterDeployments,priorId,newId,notBefore:at,now:window()});
  const version=(await get({path:wp+'/versions/'+newId+'?include=modules'})).result;
  let bindings=version?.bindings;
  if(version&&!Object.hasOwn(version,'bindings')){
   const alt=(await get({path:sp+'/versions/'+newId})).result;
   if(alt?.id!==newId||alt.number!==5||!Array.isArray(alt.resources?.bindings))fail('VERSION_BINDINGS');bindings=alt.resources.bindings;
  }
  const settings=(await get({path:sp+'/settings'})).result,secrets=(await get({path:sp+'/secrets'})).result;
  verifyNewVersion({upload,pack,version,id:newId,bindings,secrets,notBefore:at,now:window()});
  if(settings?.compatibility_date!=='2026-11-24')fail('SETTINGS');
  verifyBindings(upload,settings.bindings,secrets);
  report('CLOSED_VERSION_VERIFIED',{version:5,retainedVersions:3,bindings:upload.expected.length,assetRoutingVerified:true});
  const last=await schemaRead();await scope();
  return {state:'normal-closed-deployment-verified',targetHash,revision:env.GITHUB_SHA,priorRun,packageDigest:pack.digest,assetDigest:pack.pdf.digest,versionHash:versionHash(newId),deploymentHash:deploymentCommitment(afterDeployments.result.deployments[0].id),activeVersion:5,retainedVersions:3,registrationPreserved:true,lastAccessSchemaVerified:true,rowsRead:first.rowsRead+last.rowsRead,rowsWritten:0,apiCalls:calls,assetBuckets:assetCount,publicEnabled:false,previewEnabled:false,publicationAllowed:false,releaseAllowed:false};
   }
  });
  return await execute();
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
// Existing shared production workflow/job remains the only candidate entry.
// No credential is added and no new permit is issued here. Ordinary mode is
// explicit, never inferred from an error, old permit, or prior run.
// Offline-only validation of production-push evidence. Keep the two
// existing per-run owner records and require a separate Environment review.
// A same-owner review is NOT evidence of a distinct human reviewer.
// The current CLI/Workflow does not select this contract.
// GEN38: explicitly separate the future initial-release closed update's
// per-run owner records from observation. Both verifiers are still evidence
// only; neither creates a runner authorization or grants remote access.
// #789: public ordinary push evidence only. Not selected by any live CLI or
// workflow; preserve existing Environment review and every existing runner gate.
const publicPushRetainKinds=Object.freeze({approval:'zs-prod-public-push-nr-retain-approval-v1',permit:'zs-prod-public-push-nr-retain-permit-v1'});
const productionPushObservationKinds=Object.freeze({approval:'zs-prod-production-push-closed-approval-v1',permit:'zs-prod-production-push-closed-permit-v1'});
const productionPushInitialReleaseKinds=Object.freeze({approval:'zs-prod-production-push-initial-release-closed-approval-v1',permit:'zs-prod-production-push-initial-release-closed-permit-v1'});
// GEN40: distinct, exact per-run approval of Worker-only missing measurement.
// D1 still requires a fresh measured reserve. No historical permit is reused.
const productionPushWorkerMissingKinds=Object.freeze({approval:'zs-prod-production-push-initial-release-worker-no-data-approval-v1',permit:'zs-prod-production-push-initial-release-worker-no-data-permit-v1'});
const productionPushWorkerMissingPolicy=Object.freeze({risk:'WORKER_ACCOUNT_DAILY_BOUND_UNPROVEN',d1MeasuredRequired:true,maxSqlCalls:3,maxReportedRowsReadPerCall:2048,maxWorkerPuts:1,maxAssetBuckets:6});
// GEN42: a new grant, never reinterpret the Worker-only or measured permits.
const productionPushUnknownKinds=Object.freeze({approval:'zs-prod-production-push-initial-release-unknown-quota-approval-v1',permit:'zs-prod-production-push-initial-release-unknown-quota-permit-v1'});
const productionPushUnknownPolicy=Object.freeze({risk:'ACCOUNT_DAILY_BOUND_UNPROVEN',maxSqlCalls:3,maxReportedRowsReadPerCall:2048,maxWorkerPuts:1,maxAssetBuckets:6});
const initialReleasePushKinds=Object.freeze([productionPushInitialReleaseKinds,productionPushWorkerMissingKinds,productionPushUnknownKinds]);
const pushQuotaPolicy=k=>k===productionPushUnknownKinds?productionPushUnknownPolicy:k===productionPushWorkerMissingKinds?productionPushWorkerMissingPolicy:{};
const pushRunAllowed=(k,n)=>initialReleasePushKinds.includes(k)?n>10&&(k!==productionPushWorkerMissingKinds||n>11)&&(k!==productionPushUnknownKinds||n>12):true;
const productionPushKinds=Object.freeze([productionPushObservationKinds,...initialReleasePushKinds,publicPushRetainKinds]);
const pushKindForPermit=p=>productionPushKinds.find(k=>k.permit===p?.kind);
const pushApprovalExpected=(k,scope)=>({kind:k.approval,...scope,...pushQuotaPolicy(k)});
const pushPermitExpected=(k,p,scope)=>({kind:k.permit,approvalRecord:p?.approvalRecord,...scope,...pushQuotaPolicy(k),validUntil:p?.validUntil});
// Adapt the already evaluated #1012 stage log parser without granting authority.
function readStageDeploymentLog(log,job){
  const fail=()=>{throw Error("PROXY_CANDIDATE_NO_GO_STAGE_DEPLOYMENT")};
  if(log?.requestedJobId!==job?.id||typeof log.content!=="string"||!log.content.length||log.content.length>2*1024*1024)fail();
  if(!Array.isArray(job.steps)||["Verify current main before any remote action","Dedicated approved stage action"].some(name=>job.steps.filter(x=>x.name===name).length!==1||!job.steps.some(x=>x.name===name&&x.status==="completed"&&x.conclusion==="success")))fail();
  const lines=log.content.split(/\r?\n/).map(line=>line.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,""));
  const modes=lines.filter(l=>/^\s*ZS_APP_STAGE_MODE: /.test(l));
  if(!modes.length||modes.some(l=>l.trim()!=="ZS_APP_STAGE_MODE: update-schedule"))fail();
  const marker=(prefix,regex)=>{
    const found=lines.map((line,index)=>({line,index})).filter(x=>x.line.startsWith(prefix));
    if(found.length!==1||!regex.test(found[0].line))fail();
    return found[0];
  };
  const req=marker("ZS_APP_STAGE_WORKER_UPLOAD_DIGEST_REQUEST:",/^ZS_APP_STAGE_WORKER_UPLOAD_DIGEST_REQUEST: [a-f0-9]{64}$/);
  const ack=marker("ZS_APP_STAGE_WORKER_UPLOAD_DIGEST_ACK:",/^ZS_APP_STAGE_WORKER_UPLOAD_DIGEST_ACK: [a-f0-9]{64}$/);
  const uploaded=marker("ZS_APP_STAGE_WORKER_UPLOAD_ACK",/^ZS_APP_STAGE_WORKER_UPLOAD_ACK$/);
  const script=marker("ZS_APP_STAGE_LIVE_SCRIPT_READY:",/^ZS_APP_STAGE_LIVE_SCRIPT_READY: [a-f0-9]{64}$/);
  const complete=marker("ZS_APP_STAGE_WORKER_WITNESS_COMPLETE",/^ZS_APP_STAGE_WORKER_WITNESS_COMPLETE$/);
  const digest=req.line.slice(-64);
  if(digest!==ack.line.slice(-64)||!(req.index<ack.index&&ack.index<uploaded.index&&uploaded.index<script.index&&script.index<complete.index)||lines.some(l=>l.startsWith("ZS_APP_STAGE_WORKER_WITNESS_FAILURE")))fail();
  return Object.freeze({bundleDigest:digest,liveScriptDigest:script.line.slice(-64)});
}
function verifyPublicProductionPushEvidence(args){
 const invalid=()=>fail('PRODUCTION_PUSH_EVIDENCE');
 const {revision,previousProductionRevision,compareRequest,compare,stageWorkflow,stageRun,stageJob,stageLog,acceptance,approval,permit,now}=args??{};
 const stagePath='.github/workflows/app-native-business-stage.yml';
 if(compareRequest?.base!==previousProductionRevision||compareRequest?.head!==revision||compare?.status!=='ahead'||compare.behind_by!==0||!pos(compare.ahead_by)||compare.base_commit?.sha!==previousProductionRevision||compare.merge_base_commit?.sha!==previousProductionRevision)invalid();
 if(stageWorkflow?.id!==428600337||stageWorkflow.path!==stagePath||stageWorkflow.state!=='active'||!pos(stageRun?.id)||stageRun.workflow_id!==stageWorkflow.id||stageRun.head_sha!==revision||stageRun.head_branch!=='main'||!['push','workflow_dispatch'].includes(stageRun.event)||stageRun.status!=='completed'||stageRun.conclusion!=='success'||stageRun.run_attempt!==1||stageRun.repository?.id!==repositoryId||stageRun.head_repository?.id!==repositoryId||![stagePath,stagePath+'@main',stagePath+'@refs/heads/main'].includes(stageRun.path)||!pos(stageJob?.id)||stageJob.run_id!==stageRun.id||stageJob.head_sha!==revision||stageJob.run_attempt!==1||stageJob.name!=='manual-new-business-stage-only'||stageJob.status!=='completed'||stageJob.conclusion!=='success')invalid();
 let witness;try{witness=readStageDeploymentLog(stageLog,stageJob)}catch{invalid()}
 if(!pos(acceptance?.id)||acceptance.id===approval?.id||acceptance.id===permit?.id||acceptance.issue_url!=='https://api.github.com/repos/'+repo+'/issues/517'||acceptance.author_association!=='OWNER'||acceptance.user?.id!==ownerId||acceptance.user.login!==owner||acceptance.user.type!=='User'||acceptance.created_at!==acceptance.updated_at||acceptance.minimized===true||typeof acceptance.body!=='string'||acceptance.body.length>2048)invalid();
 let accepted;try{accepted=JSON.parse(acceptance.body)}catch{invalid()}
 const stagePins={acceptanceRecord:acceptance.id,stageRunId:stageRun.id,stageJobId:stageJob.id,bundleDigest:witness.bundleDigest,liveScriptDigest:witness.liveScriptDigest};
 if(!exactKeys(accepted,{kind:'zs-prod-proxy-stage-acceptance-v1',revision,stageRunId:stageRun.id,stageJobId:stageJob.id,bundleDigest:witness.bundleDigest,liveScriptDigest:witness.liveScriptDigest}))invalid();
 const times=[Date.parse(stageJob.completed_at),Date.parse(stageRun.updated_at),Date.parse(acceptance.created_at),Date.parse(approval?.created_at),now];
 if(!times.every(Number.isFinite)||times.some((v,i)=>i>0&&v<times[i-1]))invalid();
 return verifyProductionPushEvidenceFor(args,publicPushRetainKinds,stagePins);
}
function verifyProductionPushEvidence(args){return verifyProductionPushEvidenceFor(args,productionPushObservationKinds)}
function verifyProductionPushInitialReleaseEvidence(args){return verifyProductionPushEvidenceFor(args,productionPushInitialReleaseKinds)}
function verifyProductionPushWorkerMissingEvidence(args){return verifyProductionPushEvidenceFor(args,productionPushWorkerMissingKinds)}
function verifyProductionPushUnknownEvidence(args){return verifyProductionPushEvidenceFor(args,productionPushUnknownKinds)}
function verifyProductionPushEvidenceFor({revision,previousProductionRevision,main,production,protection,effectiveRules,environment,branchRules,run,jobs,reviews,event,approval,permit,now}={},kinds,stagePins){
 const invalid=()=>fail('PRODUCTION_PUSH_EVIDENCE');
 const publicPush=kinds===publicPushRetainKinds;
 const scope={revision,previousProductionRevision,workflowId:ordinaryWorkflowId,runNumber:run?.run_number,targetHash};
 const ownerRecord=c=>c&&pos(c.id)&&c.issue_url==='https://api.github.com/repos/'+repo+'/issues/517'&&c.author_association==='OWNER'&&c.user?.id===ownerId&&c.user.login===owner&&c.user.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&typeof c.body==='string'&&c.body.length<=2048;
 if(!sha40(revision)||!sha40(previousProductionRevision)||revision===previousProductionRevision||!Number.isFinite(now)||main?.name!=='main'||main.commit?.sha!==revision||production?.name!=='production'||production.commit?.sha!==revision||production.protected!==true)invalid();
 // Alternative observation uses the documented metadata-read effective
 // rules endpoint. It cannot prove the management-only bypass list.
 // Both variants are NON-authorizing; actual setup must be approved/verified.
 const nativeObservation=effectiveRules!==undefined;
 if(nativeObservation){
  if(protection!==undefined||!Array.isArray(effectiveRules)||effectiveRules.length>=100)invalid();
  const relevant=effectiveRules.filter(r=>['deletion','non_fast_forward'].includes(r?.type));
  if(relevant.length!==2||!same(relevant.map(r=>r.type).sort(),['deletion','non_fast_forward'])||relevant.some(r=>!pos(r.ruleset_id)||r.ruleset_id!==relevant[0].ruleset_id||r.ruleset_source_type!=='Repository'||r.ruleset_source!==repo))invalid();
 }else if(protection?.allow_force_pushes?.enabled!==false||protection?.allow_deletions?.enabled!==false||protection?.enforce_admins?.enabled!==true)invalid();
 if(event?.repository?.id!==repositoryId||event.repository.full_name!==repo||event.sender?.id!==ownerId||event.sender.login!==owner||event.ref!=='refs/heads/production'||event.before!==previousProductionRevision||event.after!==revision||event.created!==false||event.deleted!==false||event.forced!==false)invalid();
 if(!pos(run?.id)||!pos(run.run_number)||run.run_number<=4||run.workflow_id!==ordinaryWorkflowId||run.run_attempt!==1||run.head_sha!==revision||run.head_branch!=='production'||run.event!=='push'||![workflow,workflow+'@production',workflow+'@refs/heads/production'].includes(run.path)||run.status!=='in_progress'||run.conclusion!==null||run.actor?.id!==ownerId||run.triggering_actor?.id!==ownerId||run.repository?.id!==repositoryId||run.repository.full_name!==repo||run.head_repository?.id!==repositoryId)invalid();
 if(!ownerRecord(approval)||!ownerRecord(permit)||approval.id===permit.id)invalid();
 let a,p;try{a=JSON.parse(approval.body);p=JSON.parse(permit.body)}catch{invalid()}
 const pins={...scope,priorVersionHash:p?.priorVersionHash,priorDeploymentHash:p?.priorDeploymentHash,priorRevision:p?.priorRevision};
 if(!hex64(pins.priorVersionHash)||!hex64(pins.priorDeploymentHash)||!sha40(pins.priorRevision)||pins.priorRevision===revision)invalid();
 if(publicPush){
  const fields={priorPackageDigest:p?.priorPackageDigest,assetDigest:p?.assetDigest,activeNumber:p?.activeNumber,versionCount:p?.versionCount,deploymentCount:p?.deploymentCount,priorTagPrefix:p?.priorTagPrefix,nrRefreshTransition:p?.nrRefreshTransition};
  if(!stagePins||!hex64(fields.priorPackageDigest)||!hex64(fields.assetDigest)||!pos(fields.activeNumber)||fields.activeNumber<11||fields.versionCount!==fields.activeNumber-1||fields.versionCount>=99||fields.deploymentCount!==fields.versionCount-1||fields.priorTagPrefix!=='zs-public-update-'||fields.nrRefreshTransition!=='retain')invalid();
  Object.assign(pins,fields,stagePins);
 }
 if(!pushRunAllowed(kinds,run.run_number)||!exactKeys(a,pushApprovalExpected(kinds,pins))||!exactKeys(p,pushPermitExpected(kinds,{...p,approvalRecord:approval.id},pins)))invalid();
 const approved=Date.parse(approval.created_at),created=Date.parse(permit.created_at),started=Date.parse(run.created_at),until=Date.parse(p.validUntil);
 if(![approved,created,started,until].every(Number.isFinite)||new Date(until).toISOString()!==p.validUntil||approved>created||created>started||started>now||until<=now||until-created>3600000)invalid();
 const name='app-native-business-production',rules=environment?.protection_rules;
 if(environment?.name!==name||!pos(environment.id)||environment.can_admins_bypass!==false||environment.deployment_branch_policy?.protected_branches!==false||environment.deployment_branch_policy?.custom_branch_policies!==true||!Array.isArray(rules)||rules.length!==2||rules.filter(x=>x.type==='branch_policy').length!==1)invalid();
 const rule=rules.find(x=>x.type==='required_reviewers');
 if(!rule||rule.prevent_self_review!==false||!Array.isArray(rule.reviewers)||rule.reviewers.length!==1||rule.reviewers[0]?.type!=='User'||rule.reviewers[0].reviewer?.id!==ownerId||rule.reviewers[0].reviewer?.login!==owner)invalid();
 if(branchRules?.total_count!==2||!Array.isArray(branchRules.branch_policies)||branchRules.branch_policies.length!==2||branchRules.branch_policies.some(x=>x.type!=='branch')||!same(branchRules.branch_policies.map(x=>x.name).sort(),['main','production']))invalid();
 if(!Array.isArray(reviews)||reviews.length!==1||reviews[0]?.state!=='approved'||reviews[0].user?.id!==ownerId||reviews[0].user.login!==owner||reviews[0].user.type!=='User'||!Array.isArray(reviews[0].environments)||reviews[0].environments.length!==1||reviews[0].environments[0]?.id!==environment.id||reviews[0].environments[0].name!==name)invalid();
 const expectedJobs=publicPush?['offline','deploy_closed','deploy_production_candidate','prepare_line_menu','migrate_apac','reserve_initial_developer','publish_initial_surface']:['offline','deploy_closed','deploy_production_candidate'];
 if(jobs?.total_count!==expectedJobs.length||!Array.isArray(jobs.jobs)||jobs.jobs.length!==expectedJobs.length||new Set(jobs.jobs.map(j=>j.id)).size!==expectedJobs.length||new Set(jobs.jobs.map(j=>j.name)).size!==expectedJobs.length||jobs.jobs.some(j=>!pos(j.id)||j.run_id!==run.id||j.run_attempt!==1||j.head_sha!==revision||!expectedJobs.includes(j.name)))invalid();
 if(publicPush&&jobs.jobs.some(j=>!['offline','deploy_production_candidate'].includes(j.name)&&(j.status!=='completed'||j.conclusion!=='skipped')))invalid();
 const build=jobs.jobs.find(j=>j.name==='offline'),legacy=jobs.jobs.find(j=>j.name==='deploy_closed'),deploy=jobs.jobs.find(j=>j.name==='deploy_production_candidate');
 if(build?.status!=='completed'||build.conclusion!=='success'||legacy?.status!=='completed'||legacy.conclusion!=='skipped'||deploy?.status!=='in_progress'||deploy.conclusion!==null)invalid();
 return Object.freeze({revision,previousProductionRevision,runId:run.id,runNumber:run.run_number,approvalId:approval.id,permitId:permit.id,priorRevision:pins.priorRevision,priorVersionHash:pins.priorVersionHash,priorDeploymentHash:pins.priorDeploymentHash,validUntil:p.validUntil,...(publicPush?{...pins,ordinaryPublicEvidenceOnly:true,quotaVerified:false,singleUseVerified:false}:{}),...(kinds===productionPushWorkerMissingKinds?{initialReleaseWorkerMissingApproved:true}:kinds===productionPushUnknownKinds?{initialReleaseUnknownQuotaApproved:true}:{}),environmentReviewObserved:true,distinctHumanReviewerProven:false,branchProtectionDetailsVerified:!nativeObservation,nativeRulesObserved:nativeObservation,bypassConfigurationVerified:!nativeObservation,remoteAuthorized:false,deploymentAllowed:false,publicationAllowed:false});
}
// Proposed non-mutating production event evidence reader. No new token,
// no Cloudflare requests, no CLI selection, no authorization claim. Locate
// an exact immutable permit in a single bounded recent-comment page; never
// ask the operator to transcribe its ID and never retry a denied/unknown read.
async function observeProductionPushEvidence(args){return readProductionPushEvidenceFor(args,productionPushObservationKinds)}
// Offline/injected-reader candidate only. CLI and workflow do not select
// this function; it uses no production credentials and cannot deploy.
async function inspectProductionPushInitialReleaseEvidence(args){return readProductionPushEvidenceFor(args,productionPushInitialReleaseKinds)}
// Selection uses the same strict, secret-free reader; the output never grants authority.
async function selectProductionPushMode(args){return readProductionPushEvidenceFor(args,null)}
// A completed stage job's immutable log is read only from the exact GitHub
// job endpoint. Follow its one signed download redirect without forwarding
// the GitHub token; never emit the URL or log text. No retries.
async function readPublicPushStageLog({fetcher,token,jobId}){
 const bad=()=>fail('PRODUCTION_PUSH_EVIDENCE');
 if(!pos(jobId))bad();
 try{
  const redirect=await fetcher('https://api.github.com/repos/'+repo+'/actions/jobs/'+jobId+'/logs',{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});
  if(redirect?.status!==302||redirect.redirected!==false||redirect.headers?.get('retry-after')!=null||redirect.headers?.get('x-ratelimit-remaining')==='0')bad();
  const location=redirect.headers?.get('location');
  if(typeof location!=='string'||location.length>8192)bad();
  const u=new URL(location);
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||!['.actions.githubusercontent.com','.blob.core.windows.net'].some(s=>u.hostname.endsWith(s)))bad();
  const r=await fetcher(u.href,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(15000)});
  if(r?.ok!==true||r.redirected!==false||r.headers?.get('retry-after')!=null||!r.body)bad();
  const max=2*1024*1024,declared=r.headers?.get('content-length');
  if(declared!==null&&declared!==undefined&&(!/^\d+$/.test(declared)||Number(declared)>max))bad();
  let size=0;const chunks=[];
  for await(const chunk of r.body){size+=chunk.byteLength;if(size>max)bad();chunks.push(Buffer.from(chunk))}
  if(!size)bad();
  return Object.freeze({requestedJobId:jobId,content:new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,size))});
 }catch{bad()}
}
async function readProductionPushEvidenceFor({env,event,fetcher=fetch,clock=Date.now,report=()=>{},stageCache}={},kinds){
 const revision=env?.GITHUB_SHA,previousProductionRevision=event?.before,runId=Number(env?.GITHUB_RUN_ID),runNumber=Number(env?.GITHUB_RUN_NUMBER);
 const invalid=()=>fail('PRODUCTION_PUSH_EVIDENCE');
 if(env?.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repositoryId)||env.GITHUB_REF!=='refs/heads/production'||env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='deploy_production_candidate'||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_ACTOR!==owner||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/production'||env.GITHUB_WORKFLOW_SHA!==revision||!sha40(revision)||!sha40(previousProductionRevision)||revision===previousProductionRevision||!pos(runId)||!pos(runNumber)||runNumber<=4||!/^\S{20,500}$/.test(env.GITHUB_TOKEN||'')||typeof fetcher!=='function'||typeof clock!=='function')invalid();
 if(event?.repository?.id!==repositoryId||event.repository.full_name!==repo||event.sender?.id!==ownerId||event.sender.login!==owner||event.ref!==env.GITHUB_REF||event.after!==revision||event.created!==false||event.deleted!==false||event.forced!==false)invalid();
 const get=(p,stage)=>ordinaryGithubEvidenceRead({token:env.GITHUB_TOKEN,p,stage,report,fetcher,stopOnLimit:true});
 const run=await get('/actions/runs/'+runId,'PUSH_RUN'),started=Date.parse(run?.created_at),observed=clock();
 if(run?.id!==runId||run.run_number!==runNumber||run.workflow_id!==ordinaryWorkflowId||run.run_attempt!==1||run.head_sha!==revision||run.head_branch!=='production'||run.event!=='push'||run.status!=='in_progress'||run.conclusion!==null||run.actor?.id!==ownerId||run.triggering_actor?.id!==ownerId||run.repository?.id!==repositoryId||run.repository?.full_name!==repo||run.head_repository?.id!==repositoryId||!Number.isFinite(started)||!Number.isFinite(observed)||started>observed||observed-started>=3600000)invalid();
 const since=encodeURIComponent(new Date(started-3600000).toISOString());
 const comments=await get('/issues/517/comments?since='+since+'&per_page=100','PUSH_PERMIT_LOOKUP');
 if(!Array.isArray(comments)||comments.length>=100)invalid();
 const candidates=[];
 for(const c of comments){
  if(typeof c?.body!=='string'||c.body.length>2048)continue;
  let p;try{p=JSON.parse(c.body)}catch{continue}
  if(pushKindForPermit(p)&&p.revision===revision&&p.previousProductionRevision===previousProductionRevision&&p.workflowId===ordinaryWorkflowId&&p.runNumber===runNumber&&p.targetHash===targetHash)candidates.push({c,p});
 }
 if(candidates.length!==1||!pos(candidates[0].c.id)||!pos(candidates[0].p.approvalRecord)||candidates[0].c.id===candidates[0].p.approvalRecord)invalid();
 const selected=pushKindForPermit(candidates[0].p);
 if(!selected||kinds&&!Array.isArray(kinds)&&kinds!==selected||Array.isArray(kinds)&&!kinds.includes(selected)||!pushRunAllowed(selected,runNumber))invalid();
 const {c:permit,p}=candidates[0],approval=await get('/issues/comments/'+p.approvalRecord,'PUSH_APPROVAL');
 if(approval?.id!==p.approvalRecord)invalid();
 const main=await get('/branches/main','PUSH_MAIN'),production=await get('/branches/production','PUSH_PRODUCTION');
 if(main?.commit?.sha!==revision||production?.commit?.sha!==revision||production?.protected!==true)invalid();
 const effectiveRules=await get('/rules/branches/production?per_page=100&page=1','PUSH_EFFECTIVE_RULES');
 const environment=await get('/environments/app-native-business-production','PUSH_ENVIRONMENT');
 const branchRules=await get('/environments/app-native-business-production/deployment-branch-policies?per_page=100','PUSH_BRANCH_POLICIES');
 const reviews=await get('/actions/runs/'+runId+'/approvals','PUSH_REVIEW');
 const jobs=await get('/actions/runs/'+runId+'/attempts/1/jobs?per_page=100','PUSH_JOBS');
 const common={revision,previousProductionRevision,main,production,effectiveRules,environment,branchRules,run,jobs,reviews,event,approval,permit};
 let evidence;
 if(selected===publicPushRetainKinds){
  if(![p.stageRunId,p.stageJobId,p.acceptanceRecord].every(pos)||p.acceptanceRecord===approval.id||p.acceptanceRecord===permit.id)invalid();
  // Compare and the original completed job log are immutable within this
  // run. Re-read all mutable refs, permit, stage run/job, review and
  // acceptance on every authorization; cache only after a full valid proof.
  const compareRequest={base:previousProductionRevision,head:revision},key=JSON.stringify([revision,previousProductionRevision,p.stageRunId,p.stageJobId]);
  const cached=stageCache?.key===key?stageCache:null;
  const compare=cached?.compare??await get('/compare/'+previousProductionRevision+'...'+revision,'PUBLIC_PUSH_ANCESTRY');
  const stageWorkflow=await get('/actions/workflows/428600337','PUBLIC_PUSH_STAGE_WORKFLOW');
  const stageRun=await get('/actions/runs/'+p.stageRunId,'PUBLIC_PUSH_STAGE_RUN');
  const stageJobs=await get('/actions/runs/'+p.stageRunId+'/attempts/1/jobs?per_page=100','PUBLIC_PUSH_STAGE_JOBS');
  if(!Array.isArray(stageJobs?.jobs)||stageJobs.total_count!==stageJobs.jobs.length||stageJobs.jobs.length>100||stageJobs.jobs.filter(j=>j.id===p.stageJobId).length!==1)invalid();
  const stageJob=stageJobs.jobs.find(j=>j.id===p.stageJobId);
  const acceptance=await get('/issues/comments/'+p.acceptanceRecord,'PUBLIC_PUSH_STAGE_ACCEPTANCE');
  if(acceptance?.id!==p.acceptanceRecord||stageRun?.id!==p.stageRunId||stageJob.run_id!==p.stageRunId||stageJob.head_sha!==revision||stageJob.status!=='completed'||stageJob.conclusion!=='success')invalid();
  const stageLog=cached?.stageLog??await readPublicPushStageLog({fetcher,token:env.GITHUB_TOKEN,jobId:p.stageJobId});
  evidence=verifyPublicProductionPushEvidence({...common,compareRequest,compare,stageWorkflow,stageRun,stageJob,stageLog,acceptance,now:clock()});
  if(stageCache&&!cached)Object.assign(stageCache,{key,compare,stageLog});
 }else evidence=verifyProductionPushEvidenceFor({...common,now:clock()},selected);
 return kinds?evidence:Object.freeze({mode:selected===productionPushObservationKinds?'observe':selected===publicPushRetainKinds?'public-ordinary':'initial-release',evidence});
}
// GEN38 continuation: a private, one-shot candidate authorization fence.
// Only the explicit execution CLI selects it; observation alone cannot create it.
// Recheck the exact current run, owner records, both refs and all native
// review/rules evidence at each authorized boundary; fail terminally on drift.
async function createInitialReleasePushAuthorization(options){return createProductionPushAuthorization(options,initialReleasePushKinds)}
async function createPublicProductionPushAuthorization(options){return createProductionPushAuthorization(options,publicPushRetainKinds)}
async function createProductionPushAuthorization({env,event,proveMain,fetcher,clock=Date.now,report=()=>{}}={},kinds){
 const publicMode=kinds===publicPushRetainKinds,authorizationMap=publicMode?publicOrdinaryAuthorizations:initialReleasePushAuthorizations,stageCache={};
 const prefix=publicMode?'PUBLIC_PRODUCTION_PUSH':'INITIAL_RELEASE_PUSH';
 if(typeof proveMain!=='function'||typeof fetcher!=='function'||typeof clock!=='function'||env?.ZS_APP_PROD_EXPECTED_SHA!==env?.GITHUB_SHA||!['ZS_APP_PROD_FREE_CONFIRMED','ZS_APP_PROD_SCOPE_CONFIRMED','ZS_APP_PROD_ZONE_SCOPE_CONFIRMED'].every(k=>env[k]==='true'))fail(prefix+'_SCOPE');
 let pin=null,at=null,failed=false,busy=false,claimed=false;
 const authorize=async()=>{
  if(failed||busy){failed=true;fail(prefix+'_TERMINAL')}
  busy=true;at=null;
  try{
   const rev=env.GITHUB_SHA;
   // The full GitHub evidence reader checks both refs at every boundary.
   // Retain the initial precheck and the final checkout/main proof every time;
   // omit only the redundant precheck on subsequent full revalidations.
   if(pin===null&&await proveMain(rev)!==true)fail('MAIN_CHANGED');
   const proof=await readProductionPushEvidenceFor({env,event,fetcher,clock,report,stageCache},kinds);
   if(pin!==null&&!same(pin,proof))fail(prefix+'_PIN_CHANGED');
   if(await proveMain(rev)!==true)fail('MAIN_CHANGED');
   const n=clock();
   if(failed||!Number.isFinite(n)||n>=Date.parse(proof.validUntil))fail(prefix+'_EXPIRED');
   if(pin===null)pin=proof;
   at=n;return true;
  }catch(e){failed=true;throw e}finally{busy=false}
 };
 authorize.assertLocal=()=>{const n=clock();if(failed||busy||!pin||!Number.isFinite(n)||!Number.isFinite(at)||n<at||n-at>15000||n>=Date.parse(pin.validUntil))fail('LOCAL_PROOF');return true};
 authorizationMap.set(authorize,{claim:()=>{
  authorize.assertLocal();if(claimed)fail(publicMode?'ORDINARY_RUN_CONSUMED':prefix+'_CONSUMED');claimed=true;return pin;
 }});
 return authorize;
}
function ordinaryMode(event){
 const v=event?.inputs?.ordinary_closed_update;
 if(v===undefined||v==='false')return false;
 if(v==='true')return true;
 fail('ORDINARY_MODE');
}
async function main(){
 const env=process.env,{execFileSync}=require('node:child_process');
 if(!env.GITHUB_EVENT_PATH||fs.statSync(env.GITHUB_EVENT_PATH).size>1048576)fail('EVENT');
 const event=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8'));
 const report=(n,d)=>console.log('PRODUCTION_NORMAL_EXECUTION_PHASE '+n+' '+JSON.stringify(d));
 // Selection/observation is secret-free and never authorizes deployment.
 // Execution must independently revalidate the separate initial-release
 // permit, exact refs and native review. Never fall through to legacy mode.
 const args=process.argv.slice(2);
 if(t01Mode(event)){
  if(args.length)fail('T01_MODE');
  const proveMain=createMainProof(execFileSync),op=event.inputs.v14_match_operation,indexed=['t01_index_install','t01_index_retain'].includes(op),isRetain=op==='t01_retain'||indexed,authorize=await (indexed?t01IndexedAuthorization:isRetain?t01RetainAuthorization:t01Authorization)({env,event,proveMain,report});
  const r=isRetain?await runAuthorizedT01RetainCandidate({env,authorize,proveMain,report}):event.inputs.v14_match_operation==='t01_inspect'?await runAuthorizedPublicCandidate({env,authorize,proveMain,report,t01Rate:require('./app-native-production-version-reset.cjs').createT01BoundedReadRate({report})},false,'inspect'):await runAuthorizedT01Candidate({env,authorize,proveMain,report});
  console.log((op==='t01_index_install'?'PRODUCTION_T01_INDEX_INSTALL_RESULT ':op==='t01_index_retain'?'PRODUCTION_T01_INDEX_RETAIN_RESULT ':isRetain?'PRODUCTION_T01_RETAIN_RESULT ':op==='t01_inspect'?'PRODUCTION_T01_INSPECT_RESULT ':'PRODUCTION_T01_RESULT ')+JSON.stringify(r));return;
 }
 const matchOperation=v14MatchOperation(event);
 if(matchOperation){
  if(args.length)fail('ENTRY_V14_MODE');
  const proveMain=createMainProof(execFileSync);
  const authorize=await connectedV14MatchAuthorization({env,event,proveMain,report});
  const result=await runAuthorizedPublicOrdinaryCandidate({env,authorize,proveMain,report});
  console.log((result.state==='practice-rewards-read-probe-verified'?'PRODUCTION_PRACTICE_REWARDS_PROBE_RESULT ':has1121Boundary(matchOperation)?'PRODUCTION_1121_V16_RESULT ':'PRODUCTION_V14_MATCH_RESULT ')+JSON.stringify(result));return;
 }
 if(args.length){
  if(args.length!==1||!['--observe-production-push','--select-production-push','--execute-initial-release-production-push','--execute-public-production-push'].includes(args[0]))fail('CLI_MODE');
  if(args[0]==='--execute-public-production-push'){
   const proveMain=createMainProof(execFileSync);
   const authorize=await createPublicProductionPushAuthorization({env,event,proveMain,fetcher:fetch,report});
   const result=await runAuthorizedPublicOrdinaryCandidate({env,authorize,proveMain,fetcher:fetch,githubFetcher:fetch,report});
   console.log('PRODUCTION_PUBLIC_ORDINARY_RESULT '+JSON.stringify(result));return;
  }
  if(args[0]==='--execute-initial-release-production-push'){
   const proveMain=createMainProof(execFileSync);
   const authorize=await createInitialReleasePushAuthorization({env,event,proveMain,fetcher:fetch,report});
   const result=await runAuthorizedInitialReleasePushCandidate({env,authorize,proveMain,fetcher:fetch,githubFetcher:fetch,report});
   console.log('PRODUCTION_NORMAL_EXECUTION_RESULT '+JSON.stringify(result));return;
  }
  if(Object.keys(env).some(k=>/^ZS_APP_PROD_(ACCOUNT_ID|BOOTSTRAP_TOKEN|ZONE_READ_TOKEN|ANALYTICS_TOKEN|KEY_SEED|LINE_LOGIN_CHANNEL_SECRET|GAS_CLASPRC_JSON|OWNER_LINE_USER_ID)$/.test(k)))fail('OBSERVATION_CREDENTIALS');
  if(args[0]==='--observe-production-push'){
   const evidence=await observeProductionPushEvidence({env,event,report});
   console.log('PRODUCTION_PUSH_OBSERVATION_RESULT '+JSON.stringify(evidence));return;
  }
  if(typeof env.GITHUB_OUTPUT!=='string'||!env.GITHUB_OUTPUT)fail('CLI_MODE');
  const selected=await selectProductionPushMode({env,event,report});
  if(!['observe','initial-release','public-ordinary'].includes(selected.mode))fail('CLI_MODE');
  fs.appendFileSync(env.GITHUB_OUTPUT,'mode='+selected.mode+'\n');
  if(selected.mode==='observe')console.log('PRODUCTION_PUSH_OBSERVATION_RESULT '+JSON.stringify(selected.evidence));
  else report('PRODUCTION_PUSH_ROUTE_SELECTED',{mode:selected.mode,remoteAuthorized:false,deploymentAllowed:false,publicationAllowed:false});
  return;
 }
 if(['initial_release_line_menu_prepare','initial_release_line_menu_inspect'].some(k=>event?.inputs?.[k]!==undefined&&event.inputs[k]!=='false'))fail('LINE_MENU_SEPARATE_MODE');
 const proveMain=createMainProof(execFileSync),ordinary=ordinaryMode(event);
 if(entryMenuRecoveryMode(event)){
  const authorize=await entryMenuRecoveryAuthorization({env,event,proveMain,report});
  const result=await runAuthorizedEntryMenuRecovery({env,authorize,proveMain,report});
  console.log('PRODUCTION_ENTRY_MENU_RECOVERY_RESULT '+JSON.stringify(result));return;
 }
 if(entryRecoveryMode(event)){
  const authorize=await entryRecoveryAuthorization({env,event,proveMain,report});
  const result=await runAuthorizedEntryRecoveryCandidate({env,authorize,proveMain,report});
  if(result.completeRecoveryVerified!==false||result.menuReconciliationRequired!==true||result.providerQuiescenceVerified!==false||result.state!=='entry-code-cron-recovery-verified-menu-pending')fail('ENTRY_RECOVERY_FINAL');
  console.log('PRODUCTION_ENTRY_CODE_CRON_RECOVERY_RESULT '+JSON.stringify(result));return;
 }
 if(entryPublicMode(event)){
  const authorize=await entryPublicAuthorization({env,event,proveMain,report});
  const result=await runAuthorizedEntryPublicCandidate({env,authorize,proveMain,report});
  console.log('PRODUCTION_ENTRY_PUBLIC_RESULT '+JSON.stringify(result));return;
 }
 if(event?.inputs?.entry_line_catalog!==undefined&&event.inputs.entry_line_catalog!=='none')fail('LINE_MENU_SEPARATE_MODE');
 if(publicOrdinaryMode(event)){
  const authorize=await publicOrdinaryAuthorization({env,event,proveMain,report});
  const result=await runAuthorizedPublicOrdinaryCandidate({env,authorize,proveMain,report});
  console.log('PRODUCTION_PUBLIC_ORDINARY_RESULT '+JSON.stringify(result));return;
 }
 if(initialReleaseActivationMode(event)){
  const authorize=await initialReleaseUploadAuthorization({env,event,proveMain,report});
  const result=await runAuthorizedExistingReleaseActivation({env,authorize,proveMain,fetcher:fetch,report});
  console.log('PRODUCTION_EXISTING_RELEASE_ACTIVATION_RESULT '+JSON.stringify(result));return;
 }
 if(initialReleaseUploadMode(event)){
  const authorize=await initialReleaseUploadAuthorization({env,event,proveMain,report});
  const result=await runAuthorizedInitialReleaseVersionUpload({env,authorize,proveMain,fetcher:fetch,report});
  console.log('PRODUCTION_INITIAL_RELEASE_VERSION_UPLOAD_RESULT '+JSON.stringify(result));return;
 }
 const authorize=await (ordinary?ordinaryAuthorization:authorization)({env,event,proveMain,report});
 const result=ordinary?await runAuthorizedOrdinaryCandidate({env,authorize,proveMain,fetcher:fetch,report}):await run({env,authorize,proveMain,report});
 console.log('PRODUCTION_NORMAL_EXECUTION_RESULT '+JSON.stringify(result));
}
// Keep arbitrary provider/runtime details private. The fixed T01 prefix
// contains digits, which the legacy alphabet-only regex suppressed.
function normalExecutionErrorCode(e){
 const code=e?.message;
 return /^(?:PRODUCTION_[A-Z_]+_NO_GO_(?:T01_)?|ZS_APP_STAGE_QUOTA_PREFLIGHT_|T01_PRODUCTION_INSTALL_|T01_PRODUCTION_CAPACITY_|T01_STAGE_|T01_RECOVERY_)[A-Z_]+$/.test(code||'')?code:'PRODUCTION_NORMAL_EXECUTION_NO_GO_UNKNOWN';
}
if(require.main===module)main().catch(e=>{console.error(normalExecutionErrorCode(e));process.exitCode=1});
module.exports={t01IndexedAuthorization,verifyT01RetainPriorLog,t01RetainFixed,retainApprovalScope,t01RetainAuthorization,runAuthorizedT01RetainCandidate,t01RegistrationAbsenceProof,normalExecutionErrorCode,parseT01RecoveryLog,t01Fixed,t01Mode,makeT01PackagePin,t01Authorization,runAuthorizedT01Candidate,createOfflineT01UpdateSequence,ordinaryOwnerCommentLength,retainedReleaseSafetyScope,miniappLinkPermitScope,parkingContinuityMatches,verifyParkingV23Log,entryResume57Scope,verifyEntryResume57Source,entryMenuRecoveryMode,entryMenuRecoveryScope,entryMenuRecoveryAuthorization,runAuthorizedEntryMenuRecovery,verifyPublicProductionPushEvidence,verifyEntryRecoveryStopLog,readEntryRecoverySource,entryRecoveryMode,entryRecoveryScope,entryRecoveryAuthorization,runAuthorizedEntryRecoveryCandidate,entryPublicMode,entryPublicScope,entryPublicAuthorization,verifyEntryPreparationLog,runAuthorizedEntryPublicCandidate,publicOrdinaryMode,publicOrdinaryAuthorization,runAuthorizedPublicOrdinaryCandidate,createPublicOrdinaryUpdateSequence,createOfflineEntryPublicUpdateSequence,createOfflineEntryOrdinaryUpdateSequence,createOffline1121UpdateSequence,createOffline1121RetainUpdateSequence,createOffline1121RetainResumeSequence,verifyRetainResumeUploadLog,verifyRetainResumeDeployLog,createOfflineEntryRecoverySequence,verifyOrdinaryClosedMetadata,verifyUnknownQuotaEvidence,verifyReleaseUploadQuota,initialReleaseActivationMode,existingReleaseScope,runAuthorizedExistingReleaseActivation,createExistingReleaseActivationSequence,initialReleaseUploadMode,initialReleaseUploadAuthorization,runAuthorizedInitialReleaseVersionUpload,createInitialReleaseVersionUploadSequence,initialFriendshipMode,initialFriendshipAuthorization,runAuthorizedInitialFriendship,selectProductionPushMode,normalReadbackMode,initialReleaseReadbackAuthorization,runAuthorizedInitialReleaseReadback,observeProductionPushEvidence,verifyProductionPushEvidence,inspectProductionPushInitialReleaseEvidence,verifyProductionPushInitialReleaseEvidence,verifyProductionPushWorkerMissingEvidence,verifyProductionPushUnknownEvidence,createInitialReleaseClosedSequence,ordinaryReadbackAuthorization,runAuthorizedOrdinaryReadback,ordinaryMode,ordinaryAuthorization,runAuthorizedOrdinaryCandidate,runOrdinaryClosedCandidate,createOrdinaryObservationReader,verifyOrdinaryClosedSurface,createClosedUpdateSequence,createOrdinaryClosedUpdateSequence,authorization,createAssetTransfer,mutationRate,serviceBudget,confirmBracket,recoveryNotBefore,run};
Object.assign(module.exports,{parkingReleaseScopeMatches,verifyParkingReleaseLog,v14MatchRuntimePins,participationLockRecoveryWitnessMatches,participationLockScopeMatches,participationLockRepairCompare,participationLockContinuityMatches,verifyParticipationLockV20Log,verifyParticipationLockSchemaReleaseLog,verifyRetained1121SourceLog,retained1121SourceFields,retained1121AuditText,createOffline1121RetainedSequence,readPublicPushStageLog,verify1121SourceLog,v14MatchOperation,connectedV14MatchAuthorization,verifyV14MatchWorkflowGate,verifyV14MatchSourceLog,projectV14MatchRollbackSnapshots,offlineV14MatchAuthorization,runOfflineV14MatchUpdate,runOfflineV14MatchRollback});
