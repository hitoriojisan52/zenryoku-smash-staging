'use strict';
// Offline candidate: actual user approval must be recorded separately before
// issuing a permit. This module cannot dispatch, deploy, publish, or write data.
const crypto=require('node:crypto');
const repo='hitoriojisan52/zenryoku-smash-staging',repoId=1459765623,issue=517;
const workflow='.github/workflows/app-native-production-initialization.yml',environment='app-native-business-production',job='execute';
const approvals=Object.freeze({'initial-read-evidence':'production-initialization-read-evidence','closed-upload':'production-initialization-deploy','standard-closed-upload':'production-initialization-deploy','standard-read-evidence':'production-initialization-read-evidence','standard-initial-read-evidence':'production-initialization-read-evidence','closed-version-create':'production-initialization-deploy','recover-closed-version':'production-initialization-recover','closed-version-deploy':'production-initialization-deploy','publish-initialization':'production-initialization-publish','close-route':'production-initialization-close','replace-closed':'production-initialization-close'});
const fail=c=>{throw Error('PRODUCTION_INIT_EXECUTION_NO_GO_'+c)};
const publicationSchemaProofs=new WeakMap();
const hex=(v,n)=>typeof v==='string'&&v.length===n&&/^[a-f0-9]+$/.test(v);
const pos=v=>Number.isSafeInteger(v)&&v>0;
const number=v=>typeof v==='string'&&/^[1-9][0-9]*$/.test(v)&&pos(Number(v))?Number(v):null;
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
function targetCommitment(target){
 if(!exact(target,['accountId','workerId','databaseId'])||!hex(target.accountId,32)||target.accountId==='5817f07a73dbb56011012074ce1b11c5'||!hex(target.workerId,32)||typeof target.databaseId!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(target.databaseId))fail('TARGET');
 return crypto.createHash('sha256').update('zs-prod-init-target-v1\n'+target.accountId+'\n'+target.workerId+'\n'+target.databaseId).digest('hex');
}
function parsePermit(comment,id,now){
 if(!pos(id)||!Number.isFinite(now)||comment?.id!==id||comment.issue_url!=='https://api.github.com/repos/'+repo+'/issues/'+issue||comment.author_association!=='OWNER'||comment.user?.login!==repo.split('/')[0]||comment.user.type!=='User'||comment.created_at!==comment.updated_at||comment.minimized===true||typeof comment.body!=='string'||comment.body.length>2048)fail('APPROVAL_RECORD');
 const created=Date.parse(comment.created_at);if(!Number.isFinite(created)||created>now)fail('APPROVAL_RECORD');
 let p;try{p=JSON.parse(comment.body)}catch{fail('APPROVAL_RECORD')}
 if(!exact(p,['kind','revision','workflowId','runNumber','operation','approval','targetHash','validUntil'])||p.kind!=='zs-production-initialization-permit-v1'||!hex(p.revision,40)||!pos(p.workflowId)||!pos(p.runNumber)||!Object.hasOwn(approvals,p.operation)||p.approval!==approvals[p.operation]||!hex(p.targetHash,64)||typeof p.validUntil!=='string')fail('PERMIT');
 if(['initial-read-evidence','recover-closed-version','standard-closed-upload','standard-read-evidence','standard-initial-read-evidence'].includes(p.operation)&&comment.user?.id!==357278270)fail('APPROVAL_RECORD');
 const expires=Date.parse(p.validUntil);
 if(!Number.isFinite(expires)||new Date(expires).toISOString()!==p.validUntil||expires<=now||expires<=created)fail('PERMIT_EXPIRED');
 return Object.freeze({...p,recordId:id,created,expires});
}
function validateDispatch(env,event,permit,now){
 const runId=number(env?.GITHUB_RUN_ID),recordId=number(event?.inputs?.approval_record);
 if(!permit||!Number.isFinite(now)||now<permit.created||now>=permit.expires||env?.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repoId)||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!==job||!runId||number(env.GITHUB_RUN_NUMBER)!==permit.runNumber||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_SHA!==permit.revision||env.GITHUB_WORKFLOW_SHA!==permit.revision||env.ZS_APP_PROD_EXPECTED_SHA!==permit.revision||env.ZS_APP_PROD_EXECUTION_ENVIRONMENT!==environment||env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true'||env.ZS_APP_PROD_INITIALIZATION_APPROVAL!==permit.approval)fail('EXECUTION');
 if(['standard-read-evidence','standard-initial-read-evidence'].includes(permit.operation)&&(event?.inputs?.owner_ready==='true'||event?.inputs?.publication_record||event?.inputs?.closure_record||event?.inputs?.witness_record||env.GITHUB_ACTOR_ID!=='357278270'||env.GITHUB_ACTOR!=='hitoriojisan52'||event.sender?.id!==357278270||event.sender?.login!=='hitoriojisan52'))fail('STANDARD_READ_SCOPE');
 if(permit.operation==='standard-closed-upload'&&(event?.inputs?.owner_ready!=='true'||!number(event.inputs.publication_record)||!number(event.inputs.closure_record)||new Set([recordId,number(event.inputs.publication_record),number(event.inputs.closure_record)]).size!==3||event.inputs.witness_record||env.GITHUB_ACTOR_ID!=='357278270'||env.GITHUB_ACTOR!=='hitoriojisan52'||event.sender?.id!==357278270||event.sender?.login!=='hitoriojisan52'))fail('STANDARD_READINESS');
 if(event?.repository?.id!==repoId||event.repository.full_name!==repo||!['main','refs/heads/main'].includes(event.ref)||recordId!==permit.recordId||event.inputs.expected_sha!==permit.revision||event.inputs.approval!==permit.approval||event.inputs.operation!==permit.operation)fail('EVENT');
 return runId;
}
function verifyRun(r,runId,p){
 if(!r||r.id!==runId||r.workflow_id!==p.workflowId||r.run_number!==p.runNumber||r.run_attempt!==1||r.event!=='workflow_dispatch'||r.head_branch!=='main'||r.head_sha!==p.revision||![workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path)||r.status!=='in_progress'||r.conclusion!==null||r.repository?.id!==repoId||r.repository.full_name!==repo||r.head_repository?.id!==repoId||r.head_repository.full_name!==repo)fail('RUN_PROOF');
 return true;
}
function githubReader(token,fetcher=fetch){
 if(typeof token!=='string'||!/^\S{20,500}$/.test(token)||typeof fetcher!=='function')fail('GITHUB_CONFIG');
 return async path=>{
  if(!/^\/(?:issues\/comments|actions\/runs)\/[1-9][0-9]*$/.test(path))fail('GITHUB_SCOPE');
  try{
   const r=await fetcher('https://api.github.com/repos/'+repo+path,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'},signal:AbortSignal.timeout(15000)});
   if(r?.ok!==true||r.redirected!==false)fail('GITHUB_UNAVAILABLE');
   return await r.json();
  }catch{fail('GITHUB_UNAVAILABLE')}
 };
}
async function createExecutionGuard({env,event,proveMain,fetcher=fetch,clock=Date.now}={}){
 if(typeof proveMain!=='function'||typeof clock!=='function'||env?.GITHUB_REPOSITORY!==repo||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1')fail('EXECUTION');
 const recordId=number(event?.inputs?.approval_record);if(!recordId)fail('APPROVAL_RECORD');
 const read=githubReader(env.GITHUB_TOKEN,fetcher);
 const permit=parsePermit(await read('/issues/comments/'+recordId),recordId,clock());
 const runId=validateDispatch(env,event,permit,clock());
 let consumed=false,lastStandardSqlProof=null,lastStandardMutationProof=null;
 const proof=async()=>{
  validateDispatch(env,event,permit,clock());
  if(await proveMain(permit.revision)!==true)fail('MAIN_CHANGED');
  verifyRun(await read('/actions/runs/'+runId),runId,permit);
  validateDispatch(env,event,permit,clock());
  if(await proveMain(permit.revision)!==true)fail('MAIN_CHANGED');
  validateDispatch(env,event,permit,clock());
  return true;
 };
 // Pre-reads for the confirmed version executor need a real run permit
 // before the private target can be reconstructed. This does not consume
 // the permit or authorize an external mutation. The full target is checked
 // again before any quota/schema query and at consumption.
 const verifyPreparation=async({operation,targetHash}={})=>{
  if(consumed)fail('PERMIT_CONSUMED');
  if(!['initial-read-evidence','closed-version-create','recover-closed-version','closed-version-deploy','publish-initialization','close-route','replace-closed','standard-closed-upload','standard-read-evidence','standard-initial-read-evidence'].includes(operation)||permit.operation!==operation||!hex(targetHash,64)||targetHash!==permit.targetHash)fail('TARGET_SCOPE');
  return proof();
 };
 const verify=async({operation,target}={})=>{
  if(consumed)fail('PERMIT_CONSUMED');
  if(operation!==permit.operation||targetCommitment(target)!==permit.targetHash||target.accountId!==env.ZS_APP_PROD_ACCOUNT_ID)fail('TARGET_SCOPE');
  return proof();
 };
 // Only the future, separately reviewed executor may call this immediately
 // before a single mutation. Mark consumed synchronously, even if proof fails.
 const consume=async({operation,target}={})=>{
  if(['initial-read-evidence','standard-read-evidence','standard-initial-read-evidence'].includes(permit.operation))fail('READ_ONLY');
  if(consumed)fail('PERMIT_CONSUMED');consumed=true;
  if(operation!==permit.operation||targetCommitment(target)!==permit.targetHash||target.accountId!==env.ZS_APP_PROD_ACCOUNT_ID)fail('TARGET_SCOPE');
  // Re-read the exact record: edited/revoked/deleted permits fail closed.
  const current=parsePermit(await read('/issues/comments/'+recordId),recordId,clock());
  if(JSON.stringify(current)!==JSON.stringify(permit))fail('PERMIT_CHANGED');
  const ok=await proof();
  if(ok===true&&['standard-closed-upload','publish-initialization'].includes(operation))lastStandardMutationProof=clock();
  return ok;
 };
 // Only the actual publish permit can authorize the existing read-only
 // schema checker on a deployed-but-closed, immutable target. This
 // unforgeable in-process proof is not a new DDL or write authority.
 const verifyPublicationSchema=async({target}={})=>{
  await verify({operation:'publish-initialization',target});
  const proof=Object.freeze({});
  publicationSchemaProofs.set(proof,{env,revision:permit.revision,target:Object.freeze({...target})});
  return proof;
 };
 // A separate, already approved closure operation must be ready before
 // the route can open; it may be used even after the initialization window.
 const verifyClosureReadiness=async({recordId,target,until}={})=>{
  if(consumed||permit.operation!=='publish-initialization'||targetCommitment(target)!==permit.targetHash||!pos(recordId)||recordId===permit.recordId||!pos(until))fail('CLOSURE_READINESS');
  const close=parsePermit(await read('/issues/comments/'+recordId),recordId,clock());
  if(close.operation!=='close-route'||close.targetHash!==permit.targetHash||close.revision!==permit.revision||close.workflowId!==permit.workflowId||close.runNumber!==permit.runNumber+1||close.expires<until*1000+300000)fail('CLOSURE_READINESS');
  return proof();
 };
 // Confirm readiness before the non-renewable runtime window starts.
 const verifyStandardReadiness=async({target}={})=>{
  if(consumed||permit.operation!=='standard-closed-upload'||targetCommitment(target)!==permit.targetHash||target.accountId!==env.ZS_APP_PROD_ACCOUNT_ID||event.inputs.owner_ready!=='true')fail('STANDARD_READINESS');
  const pubId=number(event.inputs.publication_record),closeId=number(event.inputs.closure_record);
  if(!pubId||!closeId||new Set([permit.recordId,pubId,closeId]).size!==3)fail('STANDARD_READINESS');
  const pubComment=await read('/issues/comments/'+pubId),closeComment=await read('/issues/comments/'+closeId);
  if(pubComment?.user?.id!==357278270||closeComment?.user?.id!==357278270)fail('STANDARD_READINESS');
  const pub=parsePermit(pubComment,pubId,clock()),close=parsePermit(closeComment,closeId,clock());
  const valid=(p,op,offset)=>p.operation===op&&p.targetHash===permit.targetHash&&p.revision===permit.revision&&p.workflowId===permit.workflowId&&p.runNumber===permit.runNumber+offset;
  if(!valid(pub,'publish-initialization',1)||!valid(close,'close-route',2)||pub.expires<clock()+1800000||close.expires<clock()+2100000)fail('STANDARD_READINESS');
  await proof();
  if(pub.expires<clock()+1800000||close.expires<clock()+2100000)fail('STANDARD_READINESS');
  return true;
 };
 // Exact read-only permit is never a mutation permit. Re-read its record
 // before each bounded batch and after result verification, including revocation.
 let lastInitialReadProof=null;
 const verifyInitialRead=async({operation,target}={})=>{
  lastInitialReadProof=null;
  if(!['initial-read-evidence','standard-read-evidence','standard-initial-read-evidence'].includes(permit.operation)||operation!==permit.operation)fail('READ_ONLY');
  const current=parsePermit(await read('/issues/comments/'+recordId),recordId,clock());
  if(JSON.stringify(current)!==JSON.stringify(permit))fail('PERMIT_CHANGED');
  const ok=await verify({operation,target});
  if(ok===true&&operation==='standard-initial-read-evidence')lastInitialReadProof=clock();
  return ok;
 };
 // Local expiry/identity recheck after the final Cloudflare reserve sample.
 // This never establishes a remote proof or replaces verifyInitialRead.
 // No API call may intervene between that reserve sample and fixed SQL.
 const assertInitialReadLocal=({operation,target}={})=>{
  const now=clock();
  if(consumed||permit.operation!=='standard-initial-read-evidence'||operation!==permit.operation||targetCommitment(target)!==permit.targetHash||target.accountId!==env.ZS_APP_PROD_ACCOUNT_ID||!Number.isFinite(lastInitialReadProof)||!Number.isFinite(now)||now<lastInitialReadProof||now-lastInitialReadProof>15000)fail('INITIAL_READ_LOCAL_PROOF');
  validateDispatch(env,event,permit,now);
  return true;
 };
 // Separate standard-only SQL proof. No authority to perform arbitrary SQL,
 // issue a permit or consume one. The caller still fences the exact body.
 const verifyStandardSql=async({operation,target}={})=>{
  lastStandardSqlProof=null;
  if(consumed||!['standard-closed-upload','publish-initialization'].includes(permit.operation)||operation!==permit.operation)fail('STANDARD_LOCAL_PROOF');
  const current=parsePermit(await read('/issues/comments/'+recordId),recordId,clock());
  if(JSON.stringify(current)!==JSON.stringify(permit))fail('PERMIT_CHANGED');
  const ok=await verify({operation,target});
  if(ok===true)lastStandardSqlProof=clock();
  return ok;
 };
 const assertStandardLocal=({operation,target,mutation=false}={})=>{
  const now=clock(),at=mutation===true?lastStandardMutationProof:lastStandardSqlProof;
  if(typeof mutation!=='boolean'||consumed!==mutation||!['standard-closed-upload','publish-initialization'].includes(permit.operation)||operation!==permit.operation||targetCommitment(target)!==permit.targetHash||target.accountId!==env.ZS_APP_PROD_ACCOUNT_ID||!Number.isFinite(at)||!Number.isFinite(now)||now<at||now-at>15000)fail('STANDARD_LOCAL_PROOF');
  validateDispatch(env,event,permit,now);return true;
 };
 // The preceding recovery run must belong to the same workflow identity as
 // the current verified permit, not just have a matching path and run number.
 const verifyRecoveryPredecessor=async prior=>{
  if(consumed||permit.operation!=='recover-closed-version'||prior?.workflow_id!==permit.workflowId||!pos(prior.run_number)||prior.run_number+1!==permit.runNumber||prior?.id>=runId||!pos(prior?.id))fail('RECOVERY_HISTORY');
  return proof();
 };
 return Object.freeze({verifyPreparation,verify,consume,verifyPublicationSchema,verifyClosureReadiness,verifyStandardReadiness,verifyInitialRead,assertInitialReadLocal,verifyStandardSql,assertStandardLocal,verifyRecoveryPredecessor});
}
// The HMAC is verified against the reconstructed live package separately.
// Bind the non-secret witness to the successful prior exact-main creation run.
function parseVersionWitnessRecord(comment,id,revision,targetHash,now,{expiredRecovery=false}={}){
 if(!pos(id)||comment?.id!==id||comment.issue_url!=='https://api.github.com/repos/'+repo+'/issues/'+issue||comment.author_association!=='OWNER'||comment.user?.login!==repo.split('/')[0]||comment.user?.id!==357278270||comment.user?.type!=='User'||comment.created_at!==comment.updated_at||comment.minimized===true||typeof comment.body!=='string'||comment.body.length>2048)fail('VERSION_RECORD');
 const at=Date.parse(comment.created_at);if(!Number.isFinite(at)||at>now)fail('VERSION_RECORD');
 let w;try{w=JSON.parse(comment.body)}catch{fail('VERSION_RECORD')}
 const recovered=w?.kind==='zs-prod-recovered-version-witness-v2';
 if(!exact(w,['kind','revision','targetHash','runId','versionHash','packageDigest','window','commitment',...(recovered?['predecessorVersionHash']:[])])||!['zs-prod-closed-version-witness-v1','zs-prod-recovered-version-witness-v2'].includes(w.kind)||recovered&&(!hex(w.predecessorVersionHash,64)||w.predecessorVersionHash===w.versionHash)||!hex(revision,40)||w.revision!==revision||!hex(targetHash,64)||w.targetHash!==targetHash||!pos(w.runId)||![w.versionHash,w.packageDigest,w.commitment].every(v=>hex(v,64))||!exact(w.window,['from','until'])||!pos(w.window.from)||!pos(w.window.until)||w.window.from<1000000000||w.window.until>9999999999||w.window.until-w.window.from!==1800||at<w.window.from*1000||!expiredRecovery&&at>=w.window.until*1000||expiredRecovery&&(recovered||now<w.window.until*1000))fail('VERSION_RECORD');
 return w;
}
function verifyVersionRunEvidence(w,run,jobs,currentRunId,now,expectedOperation=w?.kind==='zs-prod-recovered-version-witness-v2'?'recover-closed-version':'closed-version-create'){
 const standard=w?.kind==='zs-prod-standard-closed-deployment-witness-v1';
 if(expectedOperation==='standard-closed-upload'?!standard:standard||!['closed-version-create','recover-closed-version','closed-version-deploy'].includes(expectedOperation)||expectedOperation!=='closed-version-deploy'&&(expectedOperation==='recover-closed-version')!==(w?.kind==='zs-prod-recovered-version-witness-v2'))fail('VERSION_RUN');
 if(!pos(currentRunId)||!w||w.runId>=currentRunId||run?.id!==w.runId||!pos(run.workflow_id)||run.event!=='workflow_dispatch'||run.head_branch!=='main'||run.head_sha!==w.revision||![workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(run.path)||run.status!=='completed'||run.conclusion!=='success'||run.run_attempt!==1||run.actor?.id!==357278270||run.actor?.login!==repo.split('/')[0]||run.repository?.id!==repoId||run.repository?.full_name!==repo||run.head_repository?.id!==repoId||run.head_repository?.full_name!==repo||run.display_title!=='ZS production '+expectedOperation||!Number.isFinite(Date.parse(run.updated_at))||Date.parse(run.updated_at)>now||Date.parse(run.updated_at)<w.window.from*1000||Date.parse(run.updated_at)>=w.window.until*1000)fail('VERSION_RUN');
 if(jobs?.total_count!==1||!Array.isArray(jobs.jobs)||jobs.jobs.length!==1)fail('VERSION_JOB');
 const j=jobs.jobs[0];
 if(j?.name!=='execute'||!pos(j.id)||j.run_id!==w.runId||j.head_sha!==w.revision||j.status!=='completed'||j.conclusion!=='success'||!Array.isArray(j.steps)||j.steps.filter(s=>s.name==='Execute exact approved production operation'&&s.status==='completed'&&s.conclusion==='success').length!==1)fail('VERSION_JOB');
 return true;
}
async function readVersionWitnessRecord({env,event,targetHash,fetcher=fetch,clock=Date.now,requireImmediateSuccessor=false,verifyRecoveryPredecessor}={}){
 const id=number(event?.inputs?.witness_record),currentRunId=number(env?.GITHUB_RUN_ID);
 if(!id||!currentRunId||!hex(env?.GITHUB_SHA,40)||!hex(targetHash,64)||typeof fetcher!=='function'||typeof clock!=='function'||typeof env.GITHUB_TOKEN!=='string'||!/^\S{20,500}$/.test(env.GITHUB_TOKEN))fail('VERSION_RECORD');
 const get=async p=>{
  let r;try{r=await fetcher('https://api.github.com/repos/'+repo+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'},signal:AbortSignal.timeout(15000)});
  if(r?.ok!==true||r.redirected!==false||r.headers?.get('link'))fail('VERSION_EVIDENCE');return await r.json()}catch{fail('VERSION_EVIDENCE')}
 };
 const comment=await get('/issues/comments/'+id);
 if(requireImmediateSuccessor&&(event?.inputs?.operation!=='recover-closed-version'||env.ZS_APP_PROD_INITIALIZATION_APPROVAL!=='production-initialization-recover'||typeof verifyRecoveryPredecessor!=='function'))fail('RECOVERY_HISTORY');
 // The first successful run may be documented after expiry for recovery.
 // The immutable prior run must still have succeeded within the OLD window.
 // Normal activation/publication record deadlines remain unchanged.
 const witness=parseVersionWitnessRecord(comment,id,env.GITHUB_SHA,targetHash,clock(),{expiredRecovery:requireImmediateSuccessor});
 if(witness.runId>=currentRunId)fail('VERSION_RUN');
 const run=await get('/actions/runs/'+witness.runId),jobs=await get('/actions/runs/'+witness.runId+'/jobs?per_page=100');
 verifyVersionRunEvidence(witness,run,jobs,currentRunId,clock());
 // Recovery may follow only the successful original creation directly.
 // Any intervening manual operation needs separate reconciliation; never
 // infer that an unknown activation failed merely from a closed surface.
 if(requireImmediateSuccessor&&(witness.kind!=='zs-prod-closed-version-witness-v1'||!pos(run.run_number)||number(env.GITHUB_RUN_NUMBER)!==run.run_number+1||await verifyRecoveryPredecessor(run)!==true))fail('RECOVERY_HISTORY');
 if(Date.parse(comment.created_at)<Date.parse(run.updated_at))fail('VERSION_RECORD');
 return witness;
}
function publicationSchemaTarget(env,authorization,expectedDatabaseId){
 const p=authorization&&publicationSchemaProofs.get(authorization);
 if(!p||p.env!==env||p.revision!==env.GITHUB_SHA||p.target.accountId!==env.ZS_APP_PROD_ACCOUNT_ID||p.target.databaseId!==expectedDatabaseId||env.ZS_APP_PROD_INITIALIZATION_APPROVAL!=='production-initialization-publish')return null;
 return p.target.workerId;
}
function parseStandardWitnessRecord(comment,id,revision,targetHash,now,{closureOnly=false}={}){
 if(!pos(id)||comment?.id!==id||comment.issue_url!=='https://api.github.com/repos/'+repo+'/issues/'+issue||comment.author_association!=='OWNER'||comment.user?.id!==357278270||comment.user?.login!==repo.split('/')[0]||comment.user?.type!=='User'||comment.created_at!==comment.updated_at||comment.minimized===true||typeof comment.body!=='string'||comment.body.length>4096)fail('STANDARD_WITNESS_RECORD');
 const at=Date.parse(comment.created_at);if(!Number.isFinite(at)||at>now)fail('STANDARD_WITNESS_RECORD');
 let w;try{w=JSON.parse(comment.body)}catch{fail('STANDARD_WITNESS_RECORD')}
 if(!exact(w,['kind','revision','targetHash','runId','publicationRecordId','closureRecordId','versionHash','retainedVersionHash','deploymentHash','packageDigest','window','commitment'])||w.kind!=='zs-prod-standard-closed-deployment-witness-v1'||!hex(revision,40)||w.revision!==revision||!hex(targetHash,64)||w.targetHash!==targetHash||!pos(w.runId)||!pos(w.publicationRecordId)||!pos(w.closureRecordId)||new Set([id,w.publicationRecordId,w.closureRecordId]).size!==3||!['versionHash','retainedVersionHash','deploymentHash','packageDigest','commitment'].every(k=>hex(w[k],64))||w.versionHash===w.retainedVersionHash||!exact(w.window,['from','until'])||!pos(w.window.from)||!pos(w.window.until)||w.window.from<1000000000||w.window.until>9999999999||w.window.until-w.window.from!==1800||at<w.window.from*1000||at>=w.window.until*1000&&!closureOnly)fail('STANDARD_WITNESS_RECORD');
 return w;
}
async function readActivationWitnessRecord({env,event,targetHash,fetcher=fetch,clock=Date.now}={}){
 const id=number(event?.inputs?.witness_record),currentRunId=number(env?.GITHUB_RUN_ID);
 if(!id||!currentRunId||!hex(env?.GITHUB_SHA,40)||!hex(targetHash,64)||typeof fetcher!=='function'||typeof clock!=='function'||typeof env.GITHUB_TOKEN!=='string'||!/^\S{20,500}$/.test(env.GITHUB_TOKEN))fail('ACTIVATION_RECORD');
 const get=async p=>{try{
  const r=await fetcher('https://api.github.com/repos/'+repo+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'},signal:AbortSignal.timeout(15000)});
  if(r?.ok!==true||r.redirected!==false||r.headers?.get('link'))fail('ACTIVATION_EVIDENCE');return await r.json();
 }catch{fail('ACTIVATION_EVIDENCE')}};
 const comment=await get('/issues/comments/'+id);
 let a;try{if(typeof comment?.body!=='string'||comment.body.length>4096)fail('ACTIVATION_RECORD');a=JSON.parse(comment.body)}catch{fail('ACTIVATION_RECORD')}
 if(a?.kind==='zs-prod-standard-closed-deployment-witness-v1'){
  const w=parseStandardWitnessRecord(comment,id,env.GITHUB_SHA,targetHash,clock(),{closureOnly:event.inputs.operation==='replace-closed'});
  if(w.runId>=currentRunId||!['publish-initialization','replace-closed'].includes(event.inputs.operation))fail('STANDARD_WITNESS_RECORD');
  const r=await get('/actions/runs/'+w.runId),j=await get('/actions/runs/'+w.runId+'/jobs?per_page=100');
  verifyVersionRunEvidence(w,r,j,currentRunId,clock(),'standard-closed-upload');
  if(Date.parse(comment.created_at)<Date.parse(r.updated_at)||event.inputs.operation==='publish-initialization'&&(number(env.GITHUB_RUN_NUMBER)!==r.run_number+1||number(event.inputs.approval_record)!==w.publicationRecordId||number(event.inputs.closure_record)!==w.closureRecordId))fail('STANDARD_WITNESS_RECORD');
  return w;
 }
 if(!exact(a,['kind','versionWitness','deploymentHash','runId','commitment'])||a.kind!=='zs-prod-closed-activation-witness-v1'||!hex(a.deploymentHash,64)||!hex(a.commitment,64)||!pos(a.runId)||a.runId>=currentRunId)fail('ACTIVATION_RECORD');
 const w=parseVersionWitnessRecord({...comment,body:JSON.stringify(a.versionWitness)},id,env.GITHUB_SHA,targetHash,clock());
 if(w.runId>=a.runId)fail('ACTIVATION_RECORD');
 const vr=await get('/actions/runs/'+w.runId),vj=await get('/actions/runs/'+w.runId+'/jobs?per_page=100');
 verifyVersionRunEvidence(w,vr,vj,a.runId,clock());
 const ar=await get('/actions/runs/'+a.runId),aj=await get('/actions/runs/'+a.runId+'/jobs?per_page=100');
 verifyVersionRunEvidence({...w,runId:a.runId},ar,aj,currentRunId,clock(),'closed-version-deploy');
 if(ar.workflow_id!==vr.workflow_id||Date.parse(ar.updated_at)<Date.parse(vr.updated_at)||Date.parse(comment.created_at)<Date.parse(ar.updated_at))fail('ACTIVATION_RECORD');
 return a;
}
module.exports={targetCommitment,parsePermit,validateDispatch,verifyRun,createExecutionGuard,parseVersionWitnessRecord,parseStandardWitnessRecord,verifyVersionRunEvidence,readVersionWitnessRecord,readActivationWitnessRecord,publicationSchemaTarget,workflow,environment,job};
