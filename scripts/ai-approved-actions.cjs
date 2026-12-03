'use strict';
// This gateway can execute exactly one existing OFFLINE test. No external
// environment, deployment, arbitrary workflow name, shell input or secrets.
const repo='hitoriojisan52/zenryoku-smash-staging',repoId=1459765623,owner='hitoriojisan52',ownerId=357278270,issue=789;
const workflow='.github/workflows/ai-approved-actions.yml';
const fail=c=>{throw Error('ZS_ACTIONS_NO_GO_'+c)};
const sha=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
const pos=v=>Number.isSafeInteger(v)&&v>0;
const number=v=>typeof v==='string'&&/^[1-9][0-9]*$/.test(v)&&pos(Number(v))?Number(v):null;
const command=revision=>'ZS_ACTIONS_OFFLINE_V1 continuity '+revision;
const title=id=>'ZS approved offline request '+id;
function validateEvent(env,event){
 const rev=env?.GITHUB_SHA,id=event?.comment?.id,run=number(env?.GITHUB_RUN_ID);
 if(!sha(rev)||!run||env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repoId)||env.GITHUB_ACTOR!==owner||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_EVENT_NAME!=='issue_comment'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='offline'||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==rev)fail('EXECUTION');
 const c=event?.comment,i=event?.issue;
 if(event?.action!=='created'||event.repository?.id!==repoId||event.repository?.full_name!==repo||event.sender?.id!==ownerId||event.sender?.login!==owner||i?.number!==issue||i.state!=='open'||i.pull_request!=null||!pos(id)||c.user?.id!==ownerId||c.user?.login!==owner||c.author_association!=='OWNER'||c.body!==command(rev)||typeof c.created_at!=='string'||!Number.isFinite(Date.parse(c.created_at))||c.created_at!==c.updated_at)fail('EVENT');
 return Object.freeze({revision:rev,requestId:id,runId:run,created:c.created_at});
}
function createMainProof(execFileSync){
 return rev=>{
  if(!sha(rev))return false;
  const git=args=>execFileSync('git',args,{encoding:'utf8',timeout:10000,stdio:['ignore','pipe','ignore']}).trim();
  try{return ['https://github.com/'+repo,'https://github.com/'+repo+'.git'].includes(git(['remote','get-url','origin']))&&git(['rev-parse','HEAD'])===rev&&git(['ls-remote','origin','refs/heads/main'])===rev+'\trefs/heads/main'}catch{return false}
 };
}
function createReader(token,fetcher=fetch){
 if(typeof token!=='string'||!/^\S{20,500}$/.test(token))fail('TOKEN');
 return async path=>{
  if(path!=='/issues/789/comments?per_page=100&page=1'&&!/^\/actions\/workflows\/ai-approved-actions\.yml\/runs\?head_sha=[a-f0-9]{40}&event=issue_comment&actor=hitoriojisan52&per_page=100&page=1$/.test(path))fail('API_SCOPE');
  let r,b;
  try{r=await fetcher('https://api.github.com/repos/'+repo+path,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'},signal:AbortSignal.timeout(15000)});
   if(r?.ok!==true||r.redirected!==false||r.headers.get('link'))fail('INVENTORY');
   b=await r.json();
  }catch{fail('READ_UNAVAILABLE')}
  return b;
 };
}
function verifyRequests(comments,req){
 if(!Array.isArray(comments)||comments.length>100||comments.some(x=>!pos(x?.id))||new Set(comments.map(x=>x.id)).size!==comments.length)fail('REQUEST_INVENTORY');
 const current=comments.find(x=>x.id===req.requestId);
 if(!current||current.issue_url!=='https://api.github.com/repos/'+repo+'/issues/'+issue||current.user?.id!==ownerId||current.user?.login!==owner||current.author_association!=='OWNER'||current.body!==command(req.revision)||current.created_at!==req.created||current.updated_at!==req.created||current.minimized===true)fail('REQUEST_CHANGED');
 // One request per operation and revision; the run inventory is a second
 // fence even when an earlier request comment has been edited or deleted.
 if(comments.some(x=>x.id<req.requestId&&x.user?.id===ownerId&&x.body===command(req.revision)))fail('REQUEST_REPEAT');
 return true;
}
function verifyRuns(b,req){
 const runs=b?.workflow_runs;
 if(!Array.isArray(runs)||!Number.isSafeInteger(b.total_count)||b.total_count!==runs.length||runs.length<1||runs.length>100||runs.some(x=>!pos(x?.id))||new Set(runs.map(x=>x.id)).size!==runs.length)fail('RUN_INVENTORY');
 const matches=runs.filter(x=>x.display_title===title(req.requestId));
 const r=matches.find(x=>x.id===req.runId);
 if(!r||r.head_sha!==req.revision||r.event!=='issue_comment'||r.head_branch!=='main'||r.run_attempt!==1||r.status!=='in_progress'||r.conclusion!==null||r.actor?.id!==ownerId||r.repository?.id!==repoId||r.head_repository?.id!==repoId||![workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path))fail('RUN_PROOF');
 if(runs.some(x=>x.id<req.runId&&/^ZS approved offline request [1-9][0-9]*$/.test(x.display_title||'')))fail('RUN_REPEAT');
 return true;
}
async function authorize({env,event,proveMain,fetcher=fetch}={}){
 const req=validateEvent(env,event);
 if(typeof proveMain!=='function'||await proveMain(req.revision)!==true)fail('MAIN_CHANGED');
 const read=createReader(env.GITHUB_TOKEN,fetcher);
 verifyRequests(await read('/issues/789/comments?per_page=100&page=1'),req);
 verifyRuns(await read('/actions/workflows/ai-approved-actions.yml/runs?head_sha='+req.revision+'&event=issue_comment&actor='+owner+'&per_page=100&page=1'),req);
 if(await proveMain(req.revision)!==true)fail('MAIN_CHANGED');
 return req;
}
async function main(){
 const fs=require('node:fs'),{execFileSync}=require('node:child_process');
 const env=process.env,p=env.GITHUB_EVENT_PATH;
 if(!p||fs.statSync(p).size>1024*1024)fail('EVENT');
 let event;try{event=JSON.parse(fs.readFileSync(p,'utf8'))}catch{fail('EVENT')}
 const req=await authorize({env,event,proveMain:createMainProof(execFileSync)});
 // No untrusted command substitution. Only this fixed test, with a minimal
 // environment that excludes the GitHub token and any inherited secrets.
 const result=execFileSync(process.execPath,['tests/check-development-continuity.cjs'],{encoding:'utf8',timeout:30000,stdio:['ignore','pipe','ignore'],env:{PATH:process.env.PATH||'',LANG:'C.UTF-8'}});
 if(!result.trim().startsWith('PASS: development continuity'))fail('TEST');
 console.log('ZS_ACTIONS_OFFLINE_VERIFIED '+JSON.stringify({revision:req.revision,requestId:req.requestId,runId:req.runId,operation:'continuity',externalOperations:0}));
}
if(require.main===module)main().catch(e=>{console.error(/^ZS_ACTIONS_NO_GO_[A-Z_]+$/.test(e?.message||'')?e.message:'ZS_ACTIONS_NO_GO_UNKNOWN');process.exitCode=1});
module.exports={validateEvent,createMainProof,verifyRequests,verifyRuns,authorize,command,title};
