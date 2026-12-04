'use strict';
// Dedicated issue-comment authorization for the existing READ-ONLY preflight.
// No shell command, arbitrary workflow selection, external-environment write,
// dispatch token or synthetic workflow_dispatch context.
const {createMainProof}=require('./ai-approved-actions.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',repoId=1459765623,owner='hitoriojisan52',ownerId=357278270,issue=789;
const workflow='.github/workflows/app-native-production-initialization-preflight.yml',environment='app-native-business-production',approval='production-initialization-preflight';
const operations=Object.freeze({proof:'authorization-check',read:approval,config:'production-initialization-config-only',reconcile:'production-initialization-ack-reconcile'});
const fail=c=>{throw Error('PRODUCTION_INIT_AUTO_NO_GO_'+c)};
const sha=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
const pos=v=>Number.isSafeInteger(v)&&v>0;
const number=v=>typeof v==='string'&&/^[1-9][0-9]*$/.test(v)&&pos(Number(v))?Number(v):null;
const command=(operation,revision)=>'ZS_ACTIONS_READONLY_V1 '+operation+' '+revision;
const title=(operation,id)=>'ZS preflight '+(operation===operations.proof?'authorization':operation===operations.config?'config':operation===operations.reconcile?'reconcile':'read')+' request '+id;
const fresh=(created,now)=>Number.isFinite(now)&&typeof created==='string'&&Number.isFinite(Date.parse(created))&&now>=Date.parse(created)&&now-Date.parse(created)<=600000;
function validateEvent(env,event,operation,now){
 const rev=env?.GITHUB_SHA,id=event?.comment?.id,run=number(env?.GITHUB_RUN_ID),job=operation===operations.proof?'authorization_check':operation===operations.config?'configuration_only':operation===operations.reconcile?'ack_reconciliation':'preflight';
 if(!Object.values(operations).includes(operation)||!sha(rev)||!run||env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repoId)||env.GITHUB_ACTOR!==owner||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_EVENT_NAME!=='issue_comment'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!==job||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==rev)fail('EXECUTION');
 if(operation!==operations.proof&&(env.ZS_APP_PROD_EXECUTION_ENVIRONMENT!==environment||env.ZS_APP_PROD_INITIALIZATION_APPROVAL!==operation||env.ZS_APP_PROD_EXPECTED_SHA!==rev))fail('READ_SCOPE');
 const c=event?.comment,i=event?.issue;
 if(event?.action!=='created'||event.repository?.id!==repoId||event.repository?.full_name!==repo||event.sender?.id!==ownerId||event.sender?.login!==owner||i?.number!==issue||i.state!=='open'||i.pull_request!=null||!pos(id)||c.user?.id!==ownerId||c.user?.login!==owner||c.author_association!=='OWNER'||c.body!==command(operation,rev)||!fresh(c.created_at,now)||c.created_at!==c.updated_at)fail('EVENT');
 return Object.freeze({revision:rev,requestId:id,runId:run,created:c.created_at,operation});
}
function verifyRequests(comments,req){
 if(!Array.isArray(comments)||comments.length>=100||comments.some(x=>!pos(x?.id))||new Set(comments.map(x=>x.id)).size!==comments.length)fail('REQUEST_INVENTORY');
 const current=comments.find(x=>x.id===req.requestId);
 if(!current||current.issue_url!=='https://api.github.com/repos/'+repo+'/issues/'+issue||current.user?.id!==ownerId||current.user?.login!==owner||current.author_association!=='OWNER'||current.body!==command(req.operation,req.revision)||current.created_at!==req.created||current.updated_at!==req.created||current.minimized===true)fail('REQUEST_CHANGED');
 if(comments.some(x=>x.id<req.requestId&&x.user?.id===ownerId&&(x.body===command(req.operation,req.revision)||req.operation===operations.reconcile&&/^ZS_ACTIONS_READONLY_V1 production-initialization-ack-reconcile [0-9a-f]{40}$/.test(x.body||''))))fail('REQUEST_REPEAT');
 return true;
}
function verifyRuns(b,req){
 const runs=b?.workflow_runs;
 if(!Array.isArray(runs)||!Number.isSafeInteger(b.total_count)||b.total_count!==runs.length||runs.length<1||runs.length>=100||runs.some(x=>!pos(x?.id))||new Set(runs.map(x=>x.id)).size!==runs.length)fail('RUN_INVENTORY');
 const r=runs.find(x=>x.id===req.runId);
 if(!r||r.display_title!==title(req.operation,req.requestId)||r.head_sha!==req.revision||r.event!=='issue_comment'||r.head_branch!=='main'||r.run_attempt!==1||r.status!=='in_progress'||r.conclusion!==null||r.actor?.id!==ownerId||r.repository?.id!==repoId||r.head_repository?.id!==repoId||![workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path))fail('RUN_PROOF');
 const pattern=req.operation===operations.proof?/^ZS preflight authorization request [1-9][0-9]*$/:req.operation===operations.config?/^ZS preflight config request [1-9][0-9]*$/:req.operation===operations.reconcile?/^ZS preflight reconcile request [1-9][0-9]*$/:/^ZS preflight read request [1-9][0-9]*$/;
 // A previous actual read on this SHA (including manual runs, even failed)
 // must be inspected, not automatically repeated. Proof runs do not count.
 if(runs.some(x=>x.id<req.runId&&(pattern.test(x.display_title||'')||req.operation===operations.read&&x.event==='workflow_dispatch')))fail('RUN_REPEAT');
 return true;
}
function reader(token,revision,fetcher){
 if(typeof token!=='string'||!/^\S{20,500}$/.test(token)||typeof fetcher!=='function'||!sha(revision))fail('TOKEN');
 const paths=['/issues/789/comments?per_page=100&page=1','/actions/workflows/app-native-production-initialization-preflight.yml/runs?head_sha='+revision+'&per_page=100&page=1'];
 return async index=>{
  let r;try{r=await fetcher('https://api.github.com/repos/'+repo+paths[index],{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'},signal:AbortSignal.timeout(15000)});
   if(r?.ok!==true||r.redirected!==false||r.headers.get('link'))fail('INVENTORY');
   return await r.json();
  }catch{fail('READ_UNAVAILABLE')}
 };
}
const issued=new WeakMap(),attempted=new Set();
async function authorizeAutomatic({env,event,operation,proveMain,fetcher=fetch,clock=Date.now}={}){
 const req=validateEvent(env,event,operation,clock());
 if(attempted.has(req.runId))fail('LOCAL_REPEAT');
 attempted.add(req.runId);
 if(typeof proveMain!=='function'||await proveMain(req.revision)!==true)fail('MAIN_CHANGED');
 const read=reader(env.GITHUB_TOKEN,req.revision,fetcher);
 verifyRequests(await read(0),req);
 verifyRuns(await read(1),req);
 if(await proveMain(req.revision)!==true)fail('MAIN_CHANGED');
 validateEvent(env,event,operation,clock());
 if(operation===operations.read)issued.set(req,{env,revision:req.revision,runId:req.runId,account:env.ZS_APP_PROD_ACCOUNT_ID});
 return req;
}
// Only a capability minted in this process by the actual event verification
// can authorize the lower-level inspect-only adapters. Plain objects fail.
function isReadOnlyAuthorized(env,capability){
 const s=capability&&issued.get(capability);
 return !!s&&s.env===env&&env.GITHUB_EVENT_NAME==='issue_comment'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_JOB==='preflight'&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_SHA===s.revision&&env.GITHUB_WORKFLOW_SHA===s.revision&&number(env.GITHUB_RUN_ID)===s.runId&&env.ZS_APP_PROD_EXPECTED_SHA===s.revision&&env.ZS_APP_PROD_INITIALIZATION_APPROVAL===approval&&env.ZS_APP_PROD_ACCOUNT_ID===s.account;
}
async function main(){
 const fs=require('node:fs'),{execFileSync}=require('node:child_process');
 const env=process.env,p=env.GITHUB_EVENT_PATH;
 if(!p||fs.statSync(p).size>1024*1024)fail('EVENT');
 let event;try{event=JSON.parse(fs.readFileSync(p,'utf8'))}catch{fail('EVENT')}
 const req=await authorizeAutomatic({env,event,operation:operations.proof,proveMain:createMainProof(execFileSync)});
 console.log('PRODUCTION_INIT_AUTO_AUTHORIZATION_VERIFIED '+JSON.stringify({revision:req.revision,requestId:req.requestId,runId:req.runId,externalEnvironmentOperations:0,deploymentAllowed:false}));
}
if(require.main===module)main().catch(e=>{console.error(/^PRODUCTION_INIT_AUTO_NO_GO_[A-Z_]+$/.test(e?.message||'')?e.message:'PRODUCTION_INIT_AUTO_NO_GO_UNKNOWN');process.exitCode=1});
module.exports={authorizeAutomatic,isReadOnlyAuthorized,validateEvent,verifyRequests,verifyRuns,operations,command,title};
