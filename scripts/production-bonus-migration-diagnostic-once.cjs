'use strict';
// #1267: fixed production-only one SELECT or separately authorized atomic recovery batch. No deployment.
const fs=require('node:fs'),{execFileSync}=require('node:child_process');
const stage=require('./stage-bonus-migration-diagnostic-once.cjs');
const {spec}=require('./app-native-production-target.cjs');
const {pins:apac}=require('./app-native-production-release-surface.cjs');
const {verifyDatabases}=require('./app-native-production-apac-migration.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {targetHash,versionHash,createClient,createBoundedReadRate}=require('./app-native-production-version-reset.cjs');
const {deploymentCommitment}=require('./app-native-production-initialization-package.cjs');
const {complete}=require('./app-native-production-upload-diagnostic.cjs');
const {createMainProof}=require('./app-native-production-initialization-inspect.cjs');
const {verifyStandardDeploymentList}=require('./app-native-production-initialization-transport.cjs');
const {collectQuota,verifyCombinedQuota}=require('./app-native-production-measured-quota.cjs');
const {rateSample,requireFresh}=require('./app-native-production-registration-evidence.cjs');
const {mutationRate,confirmBracket}=require('./app-native-production-normal-execution.cjs');
const {sameNormalizedBindings}=require('./app-native-production-normal-deployment.cjs');
const REPO='hitoriojisan52/zenryoku-smash-staging',OWNER='hitoriojisan52',OWNER_ID=357278270,REPO_ID=1459765623;
const WORKFLOW='.github/workflows/production-bonus-migration-diagnostic-once.yml';
const APPROVAL=8137022547,SOURCE_RUN=52088758577,SOURCE_REV='792a4d4684c682e149c1273c28d5c6773cd05359',VERSION_HASH='5dd1b5748738bd94fc0e89d2e5556ac4ea416cc0ce543835798d23e89bfcae98',DEPLOYMENT_HASH='774f3756c9160d7aa35590e20482fd92c8c96b98049c2367017f7f122ec01a5f',MAX_READ=stage.MAX_READ;
// Fixed routes, never an environment-supplied SQL/function or permission.
const REASON_ROUTE=Object.freeze({workflow:WORKFLOW,approval:APPROVAL,kind:'zs-prod-bonus-reason-diagnosis-permit-v1',approvalText:'原因分類診断・独立レビュー1回・条件付き統合と単回読取を承認',report:'PROD_BONUS_DIAG',state:'production-bonus-read-only-verified'});
const PREVIEW_ROUTE=Object.freeze({workflow:'.github/workflows/production-practice-reward-recovery-preview-once.yml',approval:8139068399,kind:'zs-prod-practice-reward-recovery-preview-permit-v1',approvalText:'限定補正経路の実装・CI・独立レビュー1回を承認する',report:'PROD_REWARD_PREVIEW',state:'production-practice-reward-recovery-read-only-preview'});
// The writer is an independent owner-permitted route for the one observed
// positive-only recovery plan. It accepts neither old read permits nor a
// caller-supplied SQL/batch or expected counts.
const EXECUTE_ROUTE=Object.freeze({workflow:'.github/workflows/production-practice-reward-recovery-execute-once.yml',approval:8140352725,kind:'zs-prod-practice-reward-recovery-execute-permit-v1',approvalText:'限定補正実行経路の実装・CI・独立レビュー1回',report:'PROD_REWARD_RECOVERY',state:'production-practice-reward-recovery-executed'});
const PREVIEW_RUN=52231800354,PREVIEW_RECORD=8140317648,PREVIEW_REV='25e9114693a4652ef5848f2860b9710c25ecf751';
const EXECUTION_APPROVAL_TEXT='通常チケット64枚の本番限定補正を承認する';
// Separate fixed activation workflow. V31 immutable commitments are not
// known until a separately approved successful normal deployment. Bind that
// exact run/revision/hashes and the distinct execution approval to the fresh
// owner permit; never accept a free-form target or arbitrary code revision.
const ACTIVATE_ROUTE=Object.freeze({workflow:'.github/workflows/production-bonus-activate-once.yml',approval:8141789875,kind:'zs-prod-bonus-activate-permit-v1',approvalText:'本番移行経路と復旧互換版の整備・CI・独立レビュー1回',report:'PROD_BONUS_ACTIVATION',state:'production-practice-bonus-v3-activated'});
const RECOVERY_RUN=52240425960,RECOVERY_RECORD=8141724117,RECOVERY_REV='ab76fce1d9c76b21c8befbac2e12ae27419f00e3';
const COMPAT_REV='56e3f6e87de7834b2b3247b7eb5b9c1a0212f39f',COMPAT_TREE='8a913a27165034b451bca36e5a5558831b59f6c5';
const ACTIVATION_APPROVAL_TEXT='3回ボーナスへの切替・差額チケット15枚の本番限定付与を承認する';
const routeOk=route=>route===REASON_ROUTE||route===PREVIEW_ROUTE||route===EXECUTE_ROUTE||route===ACTIVATE_ROUTE;
const authRoutes=new WeakMap(),activationPins=new WeakMap();
const fail=c=>{throw Error('PROD_BONUS_DIAG_'+c)},need=(v,c)=>{if(!v)fail(c)};
const pos=n=>Number.isSafeInteger(n)&&n>0,sha=s=>/^[a-f0-9]{40}$/.test(s||''),uuid=s=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s||'');
const exact=(a,b)=>a&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).length===Object.keys(b).length&&Object.entries(b).every(([k,v])=>a[k]===v);
// The production extension preserves the existing cohort, guards and blocked
// expression. Reason flags are nonexclusive member counts; no identity,
// date, record value, or per-member amount is returned.
const baseKeys=['ready','eligible','excluded','inactiveHistory','blocked','pending','zero','eligibleBlocked','excludedResidual','tickets','maxDelta'];
const reasonPredicates={
 practiceNetInvalid:"p<0 OR p%3<>0",
 bonusNetInvalid:"b<0 OR b%3<>0 OR b>(p/9)*3",
 oldBonusMismatch:"active=1 AND b<>(p/15)*3",
 rewardDiff:"eligible=1 AND json_extract(proof,'$[0]')=1",
 rewardUnknown:"eligible=1 AND json_extract(proof,'$[0]')=2",
 receiptMissing:"eligible=1 AND json_extract(proof,'$[2]')=1",
 receiptDuplicate:"eligible=1 AND json_extract(proof,'$[3]')=1",
 proofOther:"eligible=1 AND (json_extract(proof,'$[0]') IS NOT 0 AND json_extract(proof,'$[0]') IS NOT 1 AND json_extract(proof,'$[0]') IS NOT 2 OR json_extract(proof,'$[1]') IS NOT 0 AND json_extract(proof,'$[2]') IS NOT 1 AND json_extract(proof,'$[3]') IS NOT 1)"
};
const reasonKeys=Object.keys(reasonPredicates);
const replaceOnce=(s,from,to)=>{need(s.indexOf(from)>=0&&s.indexOf(from)===s.lastIndexOf(from),'SQL_SCOPE');return s.replace(from,to);};
function guardedSql(){
 const from="(SELECT COUNT(*) FROM zs_app_business_stage_guard WHERE marker='ZS_APP_NATIVE_BUSINESS_STAGE_20261124' AND auth_only=1)=1 AND NOT EXISTS(SELECT 1 FROM pragma_table_list('zs_app_native_integration_guard') WHERE schema='main')";
 const to="(SELECT COUNT(*) FROM zs_app_business_production_guard WHERE marker='ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1' AND auth_only=1)=1 AND NOT EXISTS(SELECT 1 FROM sqlite_master WHERE name IN ('zs_app_native_integration_guard','zs_app_business_stage_guard'))";
 let result=replaceOnce(stage.guardedSql(),from,to);
 // Extract the exact existing receipt proof, without a second reward algorithm
 // or another SQL call. Count absent versus multiple receipts separately.
 const proof=stage.sourceProbe(),match=proof.match(/(EXISTS\(SELECT 1 FROM states s JOIN practices p .*?COALESCE\(\(SELECT n FROM confirmation_proof c WHERE c.target_id=l.row_id AND c.version=l.version\),0\)<>1\)) AS unproved\)\)$/);
 need(match?.length===2,'SQL_SCOPE');
 const missing=replaceOnce(match[1],'<>1','=0'),duplicate=replaceOnce(match[1],'<>1','>1');
 result=replaceOnce(result,'json_array(pending,unproved)','json_array(pending,unproved,missingReceipt,duplicateReceipt)');
 result=replaceOnce(result,match[1]+' AS unproved))',match[1]+' AS unproved, '+missing+' AS missingReceipt, '+duplicate+' AS duplicateReceipt))');
 const flags=reasonKeys.map(k=>"CASE WHEN "+reasonPredicates[k]+" THEN 1 ELSE 0 END AS "+k).join(', ');
 const sum=reasonKeys.join('+'),outputs=reasonKeys.map(k=>"COALESCE(SUM("+k+"),0) AS "+k).join(', ');
 result=replaceOnce(result," SELECT (SELECT COUNT(*) FROM ready) AS ready",", reasons AS MATERIALIZED (SELECT *, "+flags+" FROM classified) SELECT (SELECT COUNT(*) FROM ready) AS ready");
 result=replaceOnce(result,"\n FROM classified)"," , "+outputs+", COALESCE(SUM(("+sum+")>0),0) AS reasonUnion, COALESCE(SUM(("+sum+")>1),0) AS reasonOverlap, COALESCE(SUM(blocked<>(("+sum+")>0)),0) AS reasonMismatch FROM reasons)");
 need(result.startsWith('SELECT ')&&!result.includes(';')&&Buffer.byteLength(result)<=32768&&(result.match(/\?/g)||[]).length===1,'SQL_SCOPE');
 return result;
}
function classify(row){
 const extra=[...reasonKeys,'reasonUnion','reasonOverlap','reasonMismatch'];
 need(row&&Object.keys(row).length===baseKeys.length+extra.length&&[...baseKeys,...extra].every(k=>Number.isSafeInteger(row[k])&&row[k]>=0),'REASON_SHAPE');
 const base=stage.classify(Object.fromEntries(baseKeys.map(k=>[k,row[k]])));
 const total=reasonKeys.reduce((n,k)=>n+row[k],0);
 need(row.reasonMismatch===0&&row.reasonUnion===base.blocked&&row.reasonOverlap<=base.blocked&&reasonKeys.every(k=>row[k]<=base.blocked)&&total>=base.blocked+row.reasonOverlap&&total<=base.blocked+row.reasonOverlap*(reasonKeys.length-1),'REASON_COUNTS');
 return {...base,...Object.fromEntries(extra.map(k=>[k,row[k]]))};
}
function permitForRoute(route,revision,workflowId,runNumber,validUntil,executionApprovalRecord,pins){
 need(routeOk(route),'ROUTE');
 const base={kind:route.kind,approvalRecord:route.approval,sourceRun:SOURCE_RUN,revision,workflowId,runNumber,targetHash,versionHash:VERSION_HASH,deploymentHash:DEPLOYMENT_HASH,validUntil};
 if(route===ACTIVATE_ROUTE)return {...base,versionHash:pins?.versionHash,deploymentHash:pins?.deploymentHash,recoveryRun:RECOVERY_RUN,recoveryRecord:RECOVERY_RECORD,releaseRun:pins?.releaseRun,releaseRecord:pins?.releaseRecord,compatibleRevision:COMPAT_REV,compatibleTree:COMPAT_TREE,eligible:48,creditedMembers:5,bonusAdd:15,bonusRemove:0,executionApprovalRecord};
 return route===EXECUTE_ROUTE?{...base,previewRun:PREVIEW_RUN,previewRecord:PREVIEW_RECORD,normalEntries:22,normalAdd:64,normalRemove:0,bonusAdd:0,bonusRemove:0,executionApprovalRecord}:base;
}
const permitFor=(...args)=>permitForRoute(REASON_ROUTE,...args);
const previewPermitFor=(...args)=>permitForRoute(PREVIEW_ROUTE,...args);
const executePermitFor=(...args)=>permitForRoute(EXECUTE_ROUTE,...args);
const activationPermitFor=(...args)=>permitForRoute(ACTIVATE_ROUTE,...args);
function githubGet(token,fetcher=fetch,route=REASON_ROUTE){
 need(routeOk(route),'ROUTE');
 need(/^\S{20,500}$/.test(token||''),'GITHUB_CONFIG');
 return async p=>{need(p==='/actions/workflows/'+route.workflow.split('/').at(-1)||/^\/(?:issues\/comments|actions\/runs)\/[1-9]\d{0,19}$/.test(p),'GITHUB_SCOPE');
  const r=await fetcher('https://api.github.com/repos/'+REPO+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});
  need(r?.ok===true&&r.redirected===false&&r.headers?.get('retry-after')==null,'GITHUB_READ');return r.json();};
}
async function authorization({env,event,get,proveMain,clock=Date.now},route=REASON_ROUTE){
 need(routeOk(route),'ROUTE');
 const rev=env.GITHUB_SHA,run=Number(env.GITHUB_RUN_ID),n=Number(env.GITHUB_RUN_NUMBER),id=Number(event?.inputs?.permit_record);
 need(env.GITHUB_ACTIONS==='true'&&env.RUNNER_ENVIRONMENT==='github-hosted'&&env.GITHUB_REPOSITORY===REPO&&env.GITHUB_REPOSITORY_ID===String(REPO_ID)&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='workflow_dispatch'&&env.GITHUB_RUN_ATTEMPT==='1'&&['authorize','diagnose'].includes(env.GITHUB_JOB)&&env.GITHUB_ACTOR===OWNER&&env.GITHUB_ACTOR_ID===String(OWNER_ID)&&env.GITHUB_WORKFLOW_REF===REPO+'/'+route.workflow+'@refs/heads/main'&&env.GITHUB_WORKFLOW_SHA===rev&&sha(rev)&&event?.repository?.id===REPO_ID&&event.repository.full_name===REPO&&event.sender?.id===OWNER_ID&&event.sender.login===OWNER&&event.inputs?.expected_sha===rev&&String(id)===event.inputs.permit_record&&['main','refs/heads/main'].includes(event.ref)&&[run,n,id].every(pos)&&id!==route.approval&&typeof get==='function'&&typeof proveMain==='function'&&(env.GITHUB_JOB==='authorize'||['ZS_APP_PROD_FREE_CONFIRMED','ZS_APP_PROD_SCOPE_CONFIRMED','ZS_APP_PROD_ZONE_SCOPE_CONFIRMED'].every(k=>env[k]==='true')),'AUTH');
 const ownerComment=(c,i)=>c?.id===i&&c.issue_url==='https://api.github.com/repos/'+REPO+'/issues/1267'&&c.author_association==='OWNER'&&c.user?.id===OWNER_ID&&c.user.login===OWNER&&c.user.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&typeof c.body==='string'&&c.body.length<=4096;
 const w=await get('/actions/workflows/'+route.workflow.split('/').at(-1)),s=await get('/actions/runs/'+SOURCE_RUN),a=await get('/issues/comments/'+route.approval);
 need(pos(w?.id)&&w.path===route.workflow&&w.state==='active','WORKFLOW');
 need(s?.id===SOURCE_RUN&&s.workflow_id===442113753&&s.run_number===83&&s.head_sha===SOURCE_REV&&s.head_branch==='main'&&s.event==='workflow_dispatch'&&s.run_attempt===1&&s.status==='completed'&&s.conclusion==='success'&&s.actor?.id===OWNER_ID&&s.triggering_actor?.id===OWNER_ID&&s.repository?.id===REPO_ID&&s.head_repository?.id===REPO_ID,'SOURCE_RUN');
 need(ownerComment(a,route.approval)&&a.body.includes(route.approvalText)&&Date.parse(a.created_at)>=Date.parse(s.updated_at),'APPROVAL');
 let previewAt=0;
 if(route===EXECUTE_ROUTE){
  const p=await get('/actions/runs/'+PREVIEW_RUN),rec=await get('/issues/comments/'+PREVIEW_RECORD);
  need(p?.id===PREVIEW_RUN&&p.workflow_id===471099321&&p.run_number===3&&p.head_sha===PREVIEW_REV&&[PREVIEW_ROUTE.workflow,PREVIEW_ROUTE.workflow+'@main',PREVIEW_ROUTE.workflow+'@refs/heads/main'].includes(p.path)&&p.head_branch==='main'&&p.event==='workflow_dispatch'&&p.run_attempt===1&&p.status==='completed'&&p.conclusion==='success'&&p.actor?.id===OWNER_ID&&p.triggering_actor?.id===OWNER_ID&&p.repository?.id===REPO_ID&&p.head_repository?.id===REPO_ID,'PREVIEW_RUN');
  need(ownerComment(rec,PREVIEW_RECORD)&&rec.body.includes('run52231800354')&&rec.body.includes('normalEntries22')&&rec.body.includes('normalAdd64 normalRemove0 bonusAdd0 bonusRemove0 negativeBalanceMembers0')&&rec.body.includes('sqlCalls1 rowsRead36219 rowsWritten0')&&rec.body.includes('futureMembers5 futureTickets15 futureMax3')&&Date.parse(rec.created_at)>=Date.parse(p.updated_at)&&Date.parse(a.created_at)>=Date.parse(rec.created_at),'PREVIEW_RECORD');
  previewAt=Date.parse(rec.created_at);
 }
 let recoveryAt=0;
 if(route===ACTIVATE_ROUTE){
  const rr=await get('/actions/runs/'+RECOVERY_RUN),rec=await get('/issues/comments/'+RECOVERY_RECORD);
  need(rr?.id===RECOVERY_RUN&&rr.workflow_id===471144554&&rr.run_number===2&&rr.head_sha===RECOVERY_REV&&[EXECUTE_ROUTE.workflow,EXECUTE_ROUTE.workflow+'@main',EXECUTE_ROUTE.workflow+'@refs/heads/main'].includes(rr.path)&&rr.head_branch==='main'&&rr.event==='workflow_dispatch'&&rr.run_attempt===1&&rr.status==='completed'&&rr.conclusion==='success'&&rr.actor?.id===OWNER_ID&&rr.triggering_actor?.id===OWNER_ID&&rr.repository?.id===REPO_ID&&rr.head_repository?.id===REPO_ID,'RECOVERY_RUN');
  need(ownerComment(rec,RECOVERY_RECORD)&&rec.body.includes('run52240425960')&&rec.body.includes('journalEntries22 normalAdd64 normalRemove0 bonusAdd0 bonusRemove0 negativeBalanceMembers0 postBlocked0 futureMembers5 futureTickets15 futureMax3')&&Date.parse(rec.created_at)>=Date.parse(rr.updated_at)&&Date.parse(a.created_at)>=Date.parse(rec.created_at),'RECOVERY_RECORD');
  recoveryAt=Date.parse(rec.created_at);
 }
 let original,executionOriginal,releaseOriginal,releasePins,until,claimed=false,failed=false,checks=0;
 const check=async()=>{
  if(failed||++checks>3)fail('AUTH_CONSUMED');
  try{
   need(await proveMain(rev)===true,'MAIN_CHANGED');
   const c=await get('/issues/comments/'+id),r=await get('/actions/runs/'+run);
   need(ownerComment(c,id)&&(original===undefined||original===c.body),'PERMIT');
   need(r?.id===run&&r.workflow_id===w.id&&r.run_number===n&&r.run_attempt===1&&r.head_sha===rev&&r.head_branch==='main'&&r.event==='workflow_dispatch'&&[route.workflow,route.workflow+'@main',route.workflow+'@refs/heads/main'].includes(r.path)&&r.status==='in_progress'&&r.conclusion===null&&r.actor?.id===OWNER_ID&&r.triggering_actor?.id===OWNER_ID&&r.repository?.id===REPO_ID&&r.head_repository?.id===REPO_ID,'RUN');
   let p;try{p=JSON.parse(c.body)}catch{fail('PERMIT')}
   need(exact(p,permitForRoute(route,rev,w.id,n,p?.validUntil,p?.executionApprovalRecord,p)),'PERMIT_SCOPE');
   if(route===ACTIVATE_ROUTE){
    const h=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
    need(h(p.versionHash)&&h(p.deploymentHash)&&p.versionHash!==VERSION_HASH&&p.deploymentHash!==DEPLOYMENT_HASH&&[p.releaseRun,p.releaseRecord,p.executionApprovalRecord].every(pos)&&new Set([id,route.approval,RECOVERY_RECORD,p.releaseRecord,p.executionApprovalRecord]).size===5&&p.releaseRun!==SOURCE_RUN&&p.releaseRun!==RECOVERY_RUN&&p.releaseRun!==run,'ACTIVATION_SCOPE');
    const release=await get('/actions/runs/'+p.releaseRun),rec=await get('/issues/comments/'+p.releaseRecord),exec=await get('/issues/comments/'+p.executionApprovalRecord);
    need(release?.id===p.releaseRun&&release.workflow_id===442113753&&release.run_number>83&&release.head_sha===rev&&release.head_branch==='main'&&release.event==='workflow_dispatch'&&release.run_attempt===1&&release.status==='completed'&&release.conclusion==='success'&&release.actor?.id===OWNER_ID&&release.triggering_actor?.id===OWNER_ID&&release.repository?.id===REPO_ID&&release.head_repository?.id===REPO_ID,'V31_RELEASE_RUN');
    const releaseScope={kind:'zs-prod-bonus-v31-release-proof-v1',releaseRun:p.releaseRun,revision:rev,activeVersion:31,versionHash:p.versionHash,deploymentHash:p.deploymentHash,compatibleRevision:COMPAT_REV,compatibleTree:COMPAT_TREE};
    let parsed;try{parsed=JSON.parse(rec.body)}catch{fail('V31_RELEASE_RECORD')}
    need(ownerComment(rec,p.releaseRecord)&&exact(parsed,releaseScope)&&Date.parse(rec.created_at)>=Date.parse(release.updated_at)&&Date.parse(release.created_at)>=Math.max(recoveryAt,Date.parse(a.created_at))&&(releaseOriginal===undefined||releaseOriginal===rec.body),'V31_RELEASE_RECORD');
    const approvalScope={kind:'zs-prod-bonus-v31-activation-approval-v1',approval:ACTIVATION_APPROVAL_TEXT,revision:rev,recoveryRun:RECOVERY_RUN,releaseRun:p.releaseRun,releaseRecord:p.releaseRecord,versionHash:p.versionHash,deploymentHash:p.deploymentHash,eligible:48,creditedMembers:5,bonusAdd:15,bonusRemove:0,compatibleRevision:COMPAT_REV,compatibleTree:COMPAT_TREE};
    try{parsed=JSON.parse(exec.body)}catch{fail('ACTIVATION_APPROVAL')}
    need(ownerComment(exec,p.executionApprovalRecord)&&exact(parsed,approvalScope)&&Date.parse(exec.created_at)>=Date.parse(rec.created_at)&&Date.parse(exec.created_at)<=Date.parse(c.created_at)&&(executionOriginal===undefined||executionOriginal===exec.body),'ACTIVATION_APPROVAL');
    releaseOriginal=rec.body;executionOriginal=exec.body;
    releasePins=Object.freeze({sourceRevision:rev,activeVersion:31,versionHash:p.versionHash,deploymentHash:p.deploymentHash,releaseRun:p.releaseRun,releaseRecord:p.releaseRecord,permitRecord:id,runId:run});
   }
   if(route===EXECUTE_ROUTE){
    const e=p.executionApprovalRecord;
    need(pos(e)&&![id,route.approval,PREVIEW_RECORD].includes(e),'EXECUTION_APPROVAL');
    const c2=await get('/issues/comments/'+e);
    need(ownerComment(c2,e)&&c2.body.includes(EXECUTION_APPROVAL_TEXT)&&c2.body.includes('previewRun52231800354')&&c2.body.includes('revision'+rev)&&Date.parse(c2.created_at)>=Math.max(previewAt,Date.parse(a.created_at))&&Date.parse(c2.created_at)<=Date.parse(c.created_at)&&(executionOriginal===undefined||executionOriginal===c2.body),'EXECUTION_APPROVAL');
    executionOriginal=c2.body;
   }
   const now=clock(),created=Date.parse(c.created_at),started=Date.parse(r.created_at),approved=Date.parse(a.created_at),expires=Date.parse(p.validUntil);
   need([now,created,started,approved,expires].every(Number.isFinite)&&new Date(expires).toISOString()===p.validUntil&&created>=approved&&created<=started&&started<=now&&expires>now&&expires-created<=3600000,'WINDOW');
   original=c.body;until=expires;need(await proveMain(rev)===true&&clock()<until,'MAIN_CHANGED');return true;
  }catch(e){failed=true;throw e}
 };
 await check();
 const result=Object.freeze({claim:()=>{need(!claimed&&!failed&&clock()<until,'AUTH_CONSUMED');claimed=true;return true;},refresh:async()=>{need(claimed,'AUTH_CONSUMED');return check();},assertLocal:()=>{need(claimed&&!failed&&clock()<until,'AUTH_CONSUMED');return true;}});authRoutes.set(result,route);if(route===ACTIVATE_ROUTE)activationPins.set(result,releasePins);return result;
}
function verifyActive(deployments,expected={versionHash:VERSION_HASH,deploymentHash:DEPLOYMENT_HASH}){
 const d=deployments?.result?.deployments?.[0],v=d?.versions?.[0]?.version_id;
 need(uuid(v)&&versionHash(v)===expected.versionHash&&uuid(d?.id)&&deploymentCommitment(d.id)===expected.deploymentHash,'ACTIVE_DEPLOYMENT');
 verifyStandardDeploymentList({success:true,result:{deployments:[d]}},v);
 return v;
}
function verifyVersion(v,id,expected={activeVersion:30,sourceRevision:SOURCE_REV}){
 const bindings=v?.resources?.bindings;
 need(v?.id===id&&v.number===expected.activeVersion,'ACTIVE_VERSION_BINDINGS_ID');
 need(Array.isArray(bindings)&&bindings.every(b=>b&&typeof b.name==='string')&&new Set(bindings.map(b=>b.name)).size===bindings.length,'ACTIVE_VERSION_BINDINGS_SHAPE');
 // Reuse the V30 deployment verifier's strict provider normalization. The
 // version endpoint may report id, database_id, or both agreeing; never
 // accept a conflicting alias or a different/additional D1 database.
 const dbs=bindings.filter(b=>b.type==='d1');
 let exactDb=false;
 try{exactDb=sameNormalizedBindings(dbs,[{name:'APP_NATIVE_BFF_DB',type:'d1',id:apac.database}]);}catch{}
 need(exactDb,'ACTIVE_VERSION_BINDINGS_DB');
 const one=(name,value)=>bindings.some(b=>b.name===name&&b.type==='plain_text'&&b.text===value);
 need(one('ZS_APP_PRODUCTION_REVISION',expected.sourceRevision),'ACTIVE_VERSION_BINDINGS_REVISION');
 need(one('APP_NATIVE_BFF_ORIGIN',spec.origin),'ACTIVE_VERSION_BINDINGS_ORIGIN');
 need(one('APP_NATIVE_BFF_ENABLED','true')&&one('APP_NATIVE_BUSINESS_ENABLED','true'),'ACTIVE_VERSION_BINDINGS_FLAGS');
 need(one('APP_NATIVE_PRACTICE_REWARDS_FROM','2026-12-27T11:00:00.000Z'),'ACTIVE_VERSION_BINDINGS_REWARDS');
 // Despite their historical names, these four feature switches are part
 // of the approved production publicBindingPlan, not staging credentials.
 // Require the exact canonical set (name, type, true), not a prefix allowance.
 const retainedFlags=['ZS_APP_STAGE_MEMBER_ENABLED','ZS_APP_STAGE_DELETE_ENABLED','ZS_APP_STAGE_GUEST_ENABLED','ZS_APP_STAGE_RECEIPT_ENABLED'].map(name=>({name,type:'plain_text',text:'true'}));
 let exactRetained=false;
 try{exactRetained=sameNormalizedBindings(bindings.filter(b=>b.name.startsWith('ZS_APP_STAGE_')),retainedFlags);}catch{}
 need(exactRetained&&!bindings.some(b=>b.name==='APP_NATIVE_DB'||b.name==='ZS_APP_NATIVE_SYNTHETIC_ONLY'),'ACTIVE_VERSION_BINDINGS_ISOLATION');
}
async function runWithPins({env,auth,fetcher=fetch,clock=Date.now,report=()=>{}},expected,route=REASON_ROUTE){
 need(routeOk(route)&&authRoutes.get(auth)===route,'ROUTE');
 const activate=route===ACTIVATE_ROUTE,execute=route===EXECUTE_ROUTE||activate,writer=activate?require('./production-bonus-activate-once.cjs'):execute?require('./production-practice-reward-recovery-execute-once.cjs'):null;
 const pins=activate?activationPins.get(auth):{activeVersion:30,sourceRevision:SOURCE_REV,versionHash:expected.versionHash,deploymentHash:expected.deploymentHash};
 need(pins&&(!activate||pins.sourceRevision===env.GITHUB_SHA),'ACTIVATION_PINS');
 const account=env.ZS_APP_PROD_ACCOUNT_ID,token=env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zone=env.ZS_APP_PROD_ZONE_READ_TOKEN,analytics=env.ZS_APP_PROD_ANALYTICS_TOKEN;
 need(env.GITHUB_JOB==='diagnose'&&/^[a-f0-9]{32}$/.test(account||'')&&account!=='5817f07a73dbb56011012074ce1b11c5'&&[token,zone,analytics].every(t=>/^\S{20,500}$/.test(t||''))&&new Set([token,zone,analytics]).size===3&&auth.claim()===true,'CONFIG');
 need(execute?/^[A-Za-z0-9_-]{43,128}$/.test(env.ZS_APP_PROD_KEY_SEED||'')&&![token,zone,analytics].includes(env.ZS_APP_PROD_KEY_SEED):!env.ZS_APP_PROD_KEY_SEED,'EXECUTION_SEED');
 const start=clock(),day=new Date(start).toISOString().slice(0,10),window=()=>{const n=clock();need(Number.isFinite(n)&&n>=start&&n-start<300000&&new Date(n).toISOString().slice(0,10)===day&&auth.assertLocal()===true,'WINDOW');return n;};
 const root='https://api.cloudflare.com/client/v4/',prefix=root+'accounts/'+account+'/',wl='workers/workers?page=1&per_page=100',sp='workers/scripts/'+spec.worker,queryPath='d1/database/'+apac.database+'/query';
 let calls=0,querySent=false,workerId,versionId;
 const transport=async(url,o)=>{window();need(++calls<=30&&o?.redirect==='manual','HTTP_SCOPE');const r=await fetcher(url,o);need(r?.ok===true&&r.redirected===false&&r.headers?.get('retry-after')==null,'HTTP_NO_RETRY');return r;};
 const rate=createBoundedReadRate();
 const get=createClient({account,token,zoneToken:zone,closureReadOnly:true,boundedReadRate:rate,clock:window,fetcher:(url,o)=>{need(o.method==='GET'&&o.body===undefined&&[wl,'d1/database?page=1&per_page=100',sp+'/deployments?page=1&per_page=100',sp+'/versions/'+versionId].some(p=>url===prefix+p)&&o.headers.authorization==='Bearer '+token,'METADATA_SCOPE');return transport(url,o);}});
 const worker=(b)=>{const w=complete(b,1)[0];need(w?.name===spec.worker&&targetCommitment({accountId:account,workerId:w.id,databaseId:apac.sourceDb})===expected.targetHash&&w.subdomain?.enabled===true&&w.subdomain?.previews_enabled===false&&w.observability?.enabled===false&&w.logpush===false&&(!workerId||w.id===workerId),'TARGET');workerId=w.id;};
 const latest=async()=>verifyActive(await get({path:sp+'/deployments?page=1&per_page=100'}),{...expected,versionHash:pins.versionHash,deploymentHash:pins.deploymentHash});
 worker(await get({path:wl}));verifyDatabases(await get({path:'d1/database?page=1&per_page=100'}));versionId=await latest();verifyVersion((await get({path:sp+'/versions/'+versionId})).result,versionId,pins);
 const measure=()=>collectQuota({account,token:analytics,clock:window,fetcher:async(url,o)=>{need(url===root+'graphql'&&o.method==='POST'&&o.headers.authorization==='Bearer '+analytics,'ANALYTICS_SCOPE');rate.before();const r=await transport(url,o);rate.after({headers:r.headers,credential:'analytics',status:r.status});return r;}});
 const q=await measure();verifyCombinedQuota(q,window());need(q.d1.rowsRead+(execute?writer.MAX_READ:MAX_READ)+50000<3500000&&(!execute||q.d1.rowsWritten+writer.MAX_WRITE+2000<70000),'QUOTA_RESERVE');
 need(await auth.refresh()===true&&await latest()===versionId,'SCOPE_CHANGED');
 const fresh=async()=>{rate.before();const r=await transport(prefix+wl,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)});const at=window();rate.after({headers:r.headers,credential:'bootstrap',status:r.status});const b=await r.json();need(b?.success===true&&(b.errors==null||Array.isArray(b.errors)&&b.errors.length===0),'FRESH');worker(b);const sample=rateSample(r.headers,at);requireFresh(sample,window());return sample;};
 const pre=await fresh(),instant=new Date(window()).toISOString();
 // Each executor prepares its fixed guarded statements, as a single
 // D1 atomic batch. No SELECT outside the batch and no individual row output.
 const body=execute?{batch:writer.executionPlan(instant,env.ZS_APP_PROD_KEY_SEED,pins)}:{sql:route===PREVIEW_ROUTE?require('./production-practice-reward-recovery-candidate.cjs').previewSql():guardedSql(),params:[instant]};
 requireFresh(pre,window());auth.assertLocal();need(!querySent,'QUERY_CONSUMED');querySent=true;report(route.report+'_INTENT',activate?{batchCalls:1,sqlStatements:13,creditedMembers:5,bonusAdd:15,bonusRemove:0,normalAdd:0,normalRemove:0}:execute?{batchCalls:1,sqlStatements:4,expectedJournalEntries:22,normalAdd:64,normalRemove:0,bonusAdd:0,bonusRemove:0}:{sqlCalls:1,rowsWritten:0});
 rate.before();const resp=await transport(prefix+queryPath,{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(execute?30000:20000)});mutationRate(resp.headers,pre,()=>{},0);rate.afterMutation({headers:resp.headers,status:resp.status,globalName:pre.name});
 const b=await resp.json(),r=b?.result?.[0],m=r?.meta;
 if(execute){
  const counts=writer.resultSummary(b);confirmBracket(pre,await fresh());need(await latest()===versionId,'ACTIVE_CHANGED');const after=await measure();verifyCombinedQuota(after,window());need(await auth.refresh()===true,'AUTH');
  const result={...counts,state:route.state,revision:env.GITHUB_SHA,sourceRevision:pins.sourceRevision,activeVersion:pins.activeVersion,versionHash:activate?pins.versionHash:VERSION_HASH,deploymentHash:activate?pins.deploymentHash:DEPLOYMENT_HASH,...(activate?{releaseRun:pins.releaseRun,recoveryRun:RECOVERY_RUN}:{previewRun:PREVIEW_RUN}),observedAt:instant,accountRowsReadBefore:q.d1.rowsRead,accountRowsWrittenBefore:q.d1.rowsWritten,accountRowsReadAfter:after.d1.rowsRead,accountRowsWrittenAfter:after.d1.rowsWritten,batchCalls:1,retryAllowed:false,deploymentAllowed:false,migrationAllowed:false};
  report(route.report+'_RESULT',result);return result;
 }
 need(b?.success===true&&(b.errors==null||Array.isArray(b.errors)&&b.errors.length===0)&&b.result?.length===1&&r?.success===true&&r.results?.length===1&&m?.rows_written===0&&pos(m.rows_read)&&m.rows_read<=MAX_READ,'READ_RESULT_NO_RETRY');
 const counts=route===PREVIEW_ROUTE?require('./production-practice-reward-recovery-candidate.cjs').classifyPreview(r.results[0]):classify(r.results[0]);confirmBracket(pre,await fresh());need(await latest()===versionId,'ACTIVE_CHANGED');const after=await measure();verifyCombinedQuota(after,window());need(await auth.refresh()===true,'AUTH');
 const result={...counts,state:route.state,revision:env.GITHUB_SHA,sourceRevision:SOURCE_REV,activeVersion:30,versionHash:VERSION_HASH,deploymentHash:DEPLOYMENT_HASH,observedAt:instant,rowsRead:m.rows_read,rowsWritten:0,accountRowsReadBefore:q.d1.rowsRead,accountRowsWrittenBefore:q.d1.rowsWritten,accountRowsReadAfter:after.d1.rowsRead,accountRowsWrittenAfter:after.d1.rowsWritten,sqlCalls:1,retryAllowed:false,mutationAllowed:false,deploymentAllowed:false};
 report(route.report+'_RESULT',result);return result;
}
// Production CLI always fixes the approved immutable commitments. The separate
// harness is exported solely for fully offline fictional transport tests.
const run=(options,route=REASON_ROUTE)=>runWithPins(options,{targetHash,versionHash:VERSION_HASH,deploymentHash:DEPLOYMENT_HASH},route);
const authorizationPreview=options=>authorization(options,PREVIEW_ROUTE);
const runPreviewWithPins=(options,pins)=>runWithPins(options,pins,PREVIEW_ROUTE);
const authorizationExecute=options=>authorization(options,EXECUTE_ROUTE);
const authorizationActivate=options=>authorization(options,ACTIVATE_ROUTE);
const runActivateWithPins=(options,pins)=>runWithPins(options,pins,ACTIVATE_ROUTE);
const runExecuteWithPins=(options,pins)=>runWithPins(options,pins,EXECUTE_ROUTE);
async function main(){
 const env=process.env;need(env.GITHUB_EVENT_PATH&&fs.statSync(env.GITHUB_EVENT_PATH).size<=1048576,'EVENT');
 const route=[REASON_ROUTE,PREVIEW_ROUTE,EXECUTE_ROUTE,ACTIVATE_ROUTE].find(r=>env.GITHUB_WORKFLOW_REF===REPO+'/'+r.workflow+'@refs/heads/main');need(routeOk(route),'ROUTE');
 const event=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8')),auth=await authorization({env,event,get:githubGet(env.GITHUB_TOKEN,fetch,route),proveMain:createMainProof(execFileSync)},route);
 if(env.GITHUB_JOB==='authorize'){auth.claim();auth.assertLocal();console.log(route.report+'_PREAUTHORIZED');return;}
 await run({env,auth,report:(n,v)=>console.log(n+' '+JSON.stringify(v))},route);
}
if(require.main===module)main().catch(e=>{console.error(/^(?:PROD_BONUS_DIAG_|PROD_REWARD_RECOVERY_|PROD_BONUS_ACTIVATION_|ZS_STAGE_BONUS_DIAG_|PRODUCTION_[A-Z_]+_NO_GO_|ZS_APP_STAGE_QUOTA_PREFLIGHT_)[A-Z0-9_]+$/.test(e?.message||'')?e.message:'PROD_BONUS_DIAG_STOP_NO_RETRY');process.exitCode=1});
module.exports={ACTIVATE_ROUTE,RECOVERY_RUN,RECOVERY_RECORD,RECOVERY_REV,COMPAT_REV,COMPAT_TREE,ACTIVATION_APPROVAL_TEXT,activationPermitFor,authorizationActivate,runActivateWithPins,EXECUTE_ROUTE,PREVIEW_RUN,PREVIEW_RECORD,PREVIEW_REV,EXECUTION_APPROVAL_TEXT,executePermitFor,authorizationExecute,runExecuteWithPins,guardedSql,classify,permitFor,previewPermitFor,authorization,authorizationPreview,runPreviewWithPins,PREVIEW_ROUTE,verifyActive,verifyVersion,run,runWithPins,REPO,OWNER,OWNER_ID,REPO_ID,WORKFLOW,APPROVAL,SOURCE_RUN,SOURCE_REV,VERSION_HASH,DEPLOYMENT_HASH};
