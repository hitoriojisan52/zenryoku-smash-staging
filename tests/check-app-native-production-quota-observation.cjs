'use strict';
// GEN29: fresh observation only; no D1 SQL, worker invocation, deployment, or release authority.
const repo='hitoriojisan52/zenryoku-smash-staging', owner='hitoriojisan52', ownerId=357278270, repositoryId=1459765623;
const workflow='.github/workflows/app-native-production-quota-observation.yml', sourceRunId=47718259787, approvalRecord=7467667132;
const fail=c=>{throw Error('PROD_QUOTA_OBSERVATION_'+c)};
const pos=n=>Number.isSafeInteger(n)&&n>0;
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const empty=a=>Array.isArray(a)&&a.length===0;
const exact=(a,b)=>a&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(b).every(k=>a[k]===b[k]);
async function tests(api){
 const start=Date.parse('2026-12-07T01:00:00Z'),revision='a'.repeat(40),targetHash='b'.repeat(64),runId=123,runNumber=2,workflowId=456,permitId=789,account='c'.repeat(32),token='T'.repeat(30),zoneToken='Z'.repeat(30),analytics='A'.repeat(30),workerId='d'.repeat(32),db='00000000-0000-0000-0000-000000000001';
 const permit={kind:'zs-prod-quota-observation-permit-v1',approvalRecord,sourceRunId,revision,workflowId,runNumber,targetHash,validUntil:new Date(start+600000).toISOString()};
 const ownerC=(id,issue,body)=>({id,issue_url:'https://api.github.com/repos/'+repo+'/issues/'+issue,author_association:'OWNER',user:{id:ownerId,login:owner,type:'User'},created_at:new Date(start-2000).toISOString(),updated_at:new Date(start-2000).toISOString(),body});
 const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repositoryId),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'observe',GITHUB_ACTOR_ID:String(ownerId),GITHUB_ACTOR:owner,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_WORKFLOW_SHA:revision,GITHUB_SHA:revision,GITHUB_RUN_ID:String(runId),GITHUB_RUN_NUMBER:String(runNumber),ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ACCOUNT_ID:account,ZS_APP_PROD_BOOTSTRAP_TOKEN:token,ZS_APP_PROD_ZONE_READ_TOKEN:zoneToken,ZS_APP_PROD_ANALYTICS_TOKEN:analytics};
 const event={repository:{id:repositoryId},sender:{id:ownerId,login:owner},ref:'main',inputs:{expected_sha:revision,permit_record:String(permitId)}};
 const current={id:runId,workflow_id:workflowId,run_number:runNumber,run_attempt:1,head_sha:revision,head_branch:'main',event:'workflow_dispatch',path:workflow,status:'in_progress',conclusion:null,actor:{id:ownerId},triggering_actor:{id:ownerId},repository:{id:repositoryId},head_repository:{id:repositoryId},created_at:new Date(start-1000).toISOString()};
 const gh=async(path)=>{
  if(path==='/actions/workflows/'+workflow.split('/').at(-1))return {id:workflowId,path:workflow,state:'active'};
  if(path==='/actions/runs/'+sourceRunId)return {id:sourceRunId,workflow_id:442113753,run_attempt:1,run_number:5,status:'completed',conclusion:'failure',actor:{id:ownerId},repository:{id:repositoryId},head_sha:'2d3c7ead78da828d10a864ebe6d9eb4b00529735',head_branch:'main',event:'workflow_dispatch',updated_at:new Date(start-3000).toISOString()};
  if(path==='/issues/comments/'+approvalRecord)return ownerC(approvalRecord,981,'上記のD1利用量取得復旧対策を承認します。開発・検証を進めて下さい。');
  if(path==='/issues/comments/'+permitId)return ownerC(permitId,517,JSON.stringify(permit));
  if(path==='/actions/runs/'+runId)return current;
  throw Error('unexpected GH');
 };
 const options={env,event,proveMain:async()=>true,get:gh,clock:()=>start,targetHash};
 let n=0;
 const check=(b,m)=>{if(!b)throw Error(m);n++};
 async function reject(f,msg){let rejected=false;try{await f()}catch{rejected=true}check(rejected,msg)}
 const auth=await api.createAuthorization(options);check(auth.claim()===true,'claim');await reject(()=>auth.claim(),'repeat');check(await auth.refresh()===true,'refresh');check(await auth.refresh()===true,'last refresh');await reject(()=>auth.refresh(),'refresh bound');
 for(const [k,v] of [['GITHUB_RUN_ATTEMPT','2'],['GITHUB_EVENT_NAME','pull_request'],['GITHUB_ACTOR_ID','1'],['GITHUB_REF','refs/heads/other'],['ZS_APP_PROD_FREE_CONFIRMED','false'],['GITHUB_WORKFLOW_SHA','d'.repeat(40)]])await reject(()=>api.createAuthorization({...options,env:{...env,[k]:v}}),k);
 await reject(()=>api.createAuthorization({...options,proveMain:async()=>false}),'main moved');
 await reject(()=>api.createAuthorization({...options,get:async p=>p==='/issues/comments/'+approvalRecord?{...await gh(p),created_at:new Date(start+1000).toISOString(),updated_at:new Date(start+1000).toISOString()}:gh(p)}),'permit before approval');
 await reject(()=>api.createAuthorization({...options,get:async p=>p==='/actions/runs/'+sourceRunId?{...await gh(p),updated_at:new Date(start+1000).toISOString()}:gh(p)}),'source still not prior');
 for(const [k,v] of [['runNumber',3],['revision','d'.repeat(40)],['targetHash','d'.repeat(64)],['validUntil',new Date(start-1).toISOString()],['kind','write']])await reject(()=>api.createAuthorization({...options,get:async p=>p==='/issues/comments/'+permitId?ownerC(permitId,517,JSON.stringify({...permit,[k]:v})):gh(p)}),k);
 await reject(()=>api.createAuthorization({...options,get:async p=>p==='/actions/runs/'+runId?{...current,triggering_actor:{id:1}}:gh(p)}),'trigger');
 const base='https://api.cloudflare.com/client/v4/accounts/'+account+'/',spec={worker:'fixture-worker',database:'fixture-db'},wl='workers/workers?page=1&per_page=100';
 const closed={name:spec.worker,id:workerId,subdomain:{enabled:false,previews_enabled:false},observability:{enabled:false},logpush:false,deployed_on:new Date(start-10000).toISOString()};
 const list=a=>({success:true,result:a,result_info:{page:1,count:a.length,total_count:a.length,total_pages:a.length?1:0}});
 async function exercise(change,expect){
  const trace=[],auth=await api.createAuthorization(options);
  const deps={spec,targetHash,targetCommitment:t=>t.accountId===account&&t.workerId===workerId&&t.databaseId===db?targetHash:'bad',complete:(r,n)=>{if(r.result.length!==n||r.result_info?.total_count!==n)throw Error('inventory');return r.result},buildPlan:()=>({}),createClient:({fetcher})=>async({path,zone=false})=>(await fetcher((zone?'https://api.cloudflare.com/client/v4/':base)+path,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+(zone?zoneToken:token)}})).json(),createReadOnlyFetch:(_a,f)=>({read:f}),collectDiagnosticQuota:async({fetcher,report})=>{
   const q=()=>fetcher('https://api.cloudflare.com/client/v4/graphql',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+analytics},body:'fixture'});
   await q();if(change==='sql')await fetcher(base+'d1/database/'+db+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token},body:'SELECT 1'});
   if(change==='third'){await q();await q();}
   if(change==='missing'){report('D1_ANALYTICS_NO_DATA',{day:'2026-12-07'});await q();report('WORKER_ANALYTICS_NO_DATA',{});throw Error('ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA')}
   await q();return {d1:{rowsRead:1,rowsWritten:0,observedAt:new Date(start).toISOString()},worker:{requests:2,observedAt:new Date(start).toISOString()}};
  }};
  const fetcher=async(url,o)=>{
   trace.push({url,method:o.method});
   let b;const p=url.slice(base.length);
   if(url.endsWith('/graphql'))b={};
   else if(p===wl)b=list([change==='open'?{...closed,subdomain:{enabled:true}}:closed]);
   else if(p==='d1/database?page=1&per_page=100')b=list([{name:spec.database,uuid:change==='target'?'bad':db}]);
   else if(p==='workers/scripts/'+spec.worker+'/subdomain')b={result:{enabled:false,previews_enabled:false}};
   else if(p.startsWith('workers/domains?'))b={result:change==='domain'?[{}]:[]};
   else if(p.endsWith('/schedules'))b={result:{schedules:[]}};
   else if(p==='workers/scripts')b={result:[{id:spec.worker,routes:[]}]};
   else if(url.includes('/zones?'))b=list([]);
   else if(p==='pages/projects?page=1&per_page=10')b=list(change==='pages'?[{}]:[]);
   else throw Error('unexpected CF');
   return {status:200,ok:true,redirected:false,headers:{get:()=>null},json:async()=>b};
  };
  let result,error;try{result=await api.runObservation({env,auth,fetcher,clock:()=>start,deps})}catch(e){error=e}
  check(expect?result?.state===expect&&result.sqlCalls===0&&result.remoteAuthorized===false&&result.deploymentAllowed===false:!!error,change);
  check(!trace.some(x=>x.url.includes('/query')||!['GET','POST'].includes(x.method))&&trace.filter(x=>x.url.endsWith('/graphql')).length<=2,change+' no SQL');
  await reject(()=>api.runObservation({env,auth,fetcher,clock:()=>start,deps}),change+' replay');
 }
 await exercise('ok','MEASURED');await exercise('missing','D1_NO_DATA');
 for(const e of ['sql','third','open','target','domain','pages'])await exercise(e,null);
 return n;
}
if(require.main===module)tests(require('../scripts/app-native-production-quota-observation.cjs')).then(n=>console.log('PASS '+n+' quota observation checks')).catch(e=>{console.error(e.message);process.exitCode=1});
