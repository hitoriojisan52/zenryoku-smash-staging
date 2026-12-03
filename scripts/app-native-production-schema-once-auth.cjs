'use strict';
// Unique, non-renewable exception. Only the first attempt of the first push
// run of this new workflow can execute, regardless of deleted run history.
// No dispatch, retry, arbitrary command, new permission or mutation capability.
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',repoId=1459765623,owner='hitoriojisan52',ownerId=357278270;
const workflow='.github/workflows/app-native-production-schema-once-20261203.yml',environment='app-native-business-production',recordId=7364430650;
const permit=Object.freeze({kind:'zs-prod-schema-once-20261203-v1',approval:'user-approved-20261203-schema-metadata-only',base:'96a97d618e5c99dc9510071ea23e6c22687a1437',targetHash:'de151acae789e817d8b40f764a45d36bd12142b61b1a1e8f2269c69f9d755667',priorRun:47009563823,operation:'one-read-only-schema-catalog',sql:'SELECT type,name,tbl_name,sql FROM sqlite_master LIMIT 256',maxExpectedRowsRead:512,rowsWritten:0,ordinaryNoDataStop:true,deploymentAllowed:false});
const fail=c=>{throw Error('PRODUCTION_SCHEMA_ONCE_NO_GO_'+c)};
const sha=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v),pos=v=>Number.isSafeInteger(v)&&v>0;
const number=v=>typeof v==='string'&&/^[1-9][0-9]*$/.test(v)&&pos(Number(v))?Number(v):null;
const validTime=(created,now,age)=>typeof created==='string'&&Number.isFinite(Date.parse(created))&&Number.isFinite(now)&&now>=Date.parse(created)&&now-Date.parse(created)<=age;
function validateEvent(env,event){
 const rev=env?.GITHUB_SHA,runId=number(env?.GITHUB_RUN_ID);
 if(!sha(rev)||!runId||env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repoId)||env.GITHUB_ACTOR!==owner||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_RUN_NUMBER!=='1'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='schema_once'||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==rev||env.ZS_APP_PROD_EXPECTED_SHA!==rev||env.ZS_APP_PROD_EXECUTION_ENVIRONMENT!==environment||env.ZS_APP_PROD_INITIALIZATION_APPROVAL!==permit.approval||env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true')fail('EXECUTION');
 if(event?.repository?.id!==repoId||event.repository.full_name!==repo||event.sender?.id!==ownerId||event.sender.login!==owner||event.ref!=='refs/heads/main'||event.before!==permit.base||event.after!==rev||event.created!==false||event.deleted!==false||event.forced!==false)fail('EVENT');
 return {revision:rev,runId};
}
function verifyRecord(c,now){
 if(c?.id!==recordId||c.issue_url!=='https://api.github.com/repos/'+repo+'/issues/517'||c.user?.id!==ownerId||c.user.login!==owner||c.author_association!=='OWNER'||c.minimized===true||c.created_at!==c.updated_at||!validTime(c.created_at,now,7200000)||c.body!==JSON.stringify(permit))fail('RECORD');
 return true;
}
function verifyRun(r,req,now){
 if(r?.id!==req.runId||r.run_number!==1||r.run_attempt!==1||r.event!=='push'||r.head_branch!=='main'||r.head_sha!==req.revision||r.status!=='in_progress'||r.conclusion!==null||r.actor?.id!==ownerId||r.repository?.id!==repoId||r.head_repository?.id!==repoId||![workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path)||!validTime(r.created_at,now,600000))fail('RUN_PROOF');
 return true;
}
const issued=new WeakMap(),attempted=new Set();
function isSchemaOnceAuthorized(env,cap){
 const s=cap&&issued.get(cap);
 return !!s&&s.env===env&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_NUMBER==='1'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_JOB==='schema_once'&&env.GITHUB_SHA===s.revision&&env.GITHUB_WORKFLOW_SHA===s.revision&&env.ZS_APP_PROD_EXPECTED_SHA===s.revision&&env.ZS_APP_PROD_INITIALIZATION_APPROVAL===permit.approval&&number(env.GITHUB_RUN_ID)===s.runId&&env.ZS_APP_PROD_ACCOUNT_ID===s.account;
}
async function authorizeSchemaOnce({env,event,proveMain,fetcher=fetch,clock=Date.now}={}){
 const req=validateEvent(env,event);
 if(attempted.has(req.runId))fail('LOCAL_REPEAT');attempted.add(req.runId);
 if(typeof proveMain!=='function'||typeof fetcher!=='function'||!/^\S{20,500}$/.test(env.GITHUB_TOKEN||''))fail('CONFIG');
 const read=async path=>{
  if(path!=='/issues/comments/'+recordId&&path!=='/actions/runs/'+req.runId)fail('GITHUB_SCOPE');
  try{const r=await fetcher('https://api.github.com/repos/'+repo+path,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'},signal:AbortSignal.timeout(15000)});
   if(!r.ok||r.redirected!==false)fail('GITHUB_READ');return await r.json();
  }catch{fail('GITHUB_READ')}
 };
 const proof=async()=>{
  validateEvent(env,event);if(!await proveMain(req.revision))fail('MAIN_CHANGED');
  verifyRecord(await read('/issues/comments/'+recordId),clock());
  verifyRun(await read('/actions/runs/'+req.runId),req,clock());
  if(!await proveMain(req.revision))fail('MAIN_CHANGED');validateEvent(env,event);
 };
 await proof();
 let consumed=false;
 const cap=Object.freeze({...req,consume:async target=>{
  if(consumed)fail('REPEAT');consumed=true;
  if(!isSchemaOnceAuthorized(env,cap)||target?.accountId!==env.ZS_APP_PROD_ACCOUNT_ID||targetCommitment(target)!==permit.targetHash)fail('TARGET');
  await proof();return true;
 }});
 issued.set(cap,{...req,env,account:env.ZS_APP_PROD_ACCOUNT_ID});
 return cap;
}
module.exports={authorizeSchemaOnce,isSchemaOnceAuthorized,validateEvent,verifyRecord,verifyRun,permit,recordId,workflow,environment};
