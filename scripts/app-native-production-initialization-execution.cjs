'use strict';
// Offline candidate: actual user approval must be recorded separately before
// issuing a permit. This module cannot dispatch, deploy, publish, or write data.
const crypto=require('node:crypto');
const repo='hitoriojisan52/zenryoku-smash-staging',repoId=1459765623,issue=517;
const workflow='.github/workflows/app-native-production-initialization.yml',environment='app-native-business-production',job='execute';
const approvals=Object.freeze({'closed-upload':'production-initialization-deploy','closed-version-create':'production-initialization-deploy','closed-version-deploy':'production-initialization-deploy','publish-initialization':'production-initialization-publish','close-route':'production-initialization-close','replace-closed':'production-initialization-close'});
const fail=c=>{throw Error('PRODUCTION_INIT_EXECUTION_NO_GO_'+c)};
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
 const expires=Date.parse(p.validUntil);
 if(!Number.isFinite(expires)||new Date(expires).toISOString()!==p.validUntil||expires<=now||expires<=created)fail('PERMIT_EXPIRED');
 return Object.freeze({...p,recordId:id,created,expires});
}
function validateDispatch(env,event,permit,now){
 const runId=number(env?.GITHUB_RUN_ID),recordId=number(event?.inputs?.approval_record);
 if(!permit||!Number.isFinite(now)||now<permit.created||now>=permit.expires||env?.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repoId)||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!==job||!runId||number(env.GITHUB_RUN_NUMBER)!==permit.runNumber||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_SHA!==permit.revision||env.GITHUB_WORKFLOW_SHA!==permit.revision||env.ZS_APP_PROD_EXPECTED_SHA!==permit.revision||env.ZS_APP_PROD_EXECUTION_ENVIRONMENT!==environment||env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true'||env.ZS_APP_PROD_INITIALIZATION_APPROVAL!==permit.approval)fail('EXECUTION');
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
 let consumed=false;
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
  if(operation!=='closed-version-create'||permit.operation!==operation||!hex(targetHash,64)||targetHash!==permit.targetHash)fail('TARGET_SCOPE');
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
  if(consumed)fail('PERMIT_CONSUMED');consumed=true;
  if(operation!==permit.operation||targetCommitment(target)!==permit.targetHash||target.accountId!==env.ZS_APP_PROD_ACCOUNT_ID)fail('TARGET_SCOPE');
  // Re-read the exact record: edited/revoked/deleted permits fail closed.
  const current=parsePermit(await read('/issues/comments/'+recordId),recordId,clock());
  if(JSON.stringify(current)!==JSON.stringify(permit))fail('PERMIT_CHANGED');
  return proof();
 };
 return Object.freeze({verifyPreparation,verify,consume});
}
module.exports={targetCommitment,parsePermit,validateDispatch,verifyRun,createExecutionGuard,workflow,environment,job};
