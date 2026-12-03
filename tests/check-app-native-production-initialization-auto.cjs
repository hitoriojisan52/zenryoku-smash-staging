'use strict';
const assert=require('node:assert/strict');
const {authorizeAutomatic,isReadOnlyAuthorized,validateEvent,verifyRequests,verifyRuns,operations,command,title}=require('../scripts/app-native-production-initialization-auto.cjs');
const {validateContext}=require('../scripts/app-native-production-initialization-transport.cjs');
const {validate:validateSchema}=require('../scripts/app-native-production-schema.cjs');
const {validateExecution,runInfrastructurePreflight}=require('../scripts/app-native-production-initialization-inspect.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',repoId=1459765623,owner='hitoriojisan52',ownerId=357278270,rev='a'.repeat(40),id=12345,account='b'.repeat(32),token='t'.repeat(48),created='2026-12-03T00:00:00Z',now=Date.parse(created)+1000;
const workflow='.github/workflows/app-native-production-initialization-preflight.yml',user={id:ownerId,login:owner},repository={id:repoId,full_name:repo};
let nextRun=10000;
function fixture(operation=operations.read,options={}){
 const runId=++nextRun;
 const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repoId),GITHUB_ACTOR:owner,GITHUB_ACTOR_ID:String(ownerId),GITHUB_EVENT_NAME:'issue_comment',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:operation===operations.proof?'authorization_check':'preflight',GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_WORKFLOW_SHA:rev,GITHUB_RUN_ID:String(runId),GITHUB_SHA:rev,GITHUB_TOKEN:token,ZS_APP_PROD_EXECUTION_ENVIRONMENT:'app-native-business-production',ZS_APP_PROD_INITIALIZATION_APPROVAL:operations.read,ZS_APP_PROD_EXPECTED_SHA:rev,ZS_APP_PROD_ACCOUNT_ID:account,ZS_APP_PROD_BOOTSTRAP_TOKEN:token,ZS_APP_PROD_ANALYTICS_TOKEN:token,ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true'};
 const comment={id,user,author_association:'OWNER',body:command(operation,rev),created_at:created,updated_at:created,issue_url:'https://api.github.com/repos/'+repo+'/issues/789'};
 const event={action:'created',repository,sender:user,issue:{number:789,state:'open'},comment};
 const run={id:runId,display_title:title(operation,id),head_sha:rev,event:'issue_comment',head_branch:'main',run_attempt:1,status:'in_progress',conclusion:null,actor:user,repository,head_repository:repository,path:workflow};
 const req={revision:rev,requestId:id,runId,created,operation},calls=[];
 let proofs=0;
 const args={env,event,operation,clock:()=>now,proveMain:async()=>!options.stale||++proofs===1,fetcher:async(url,o)=>{
  assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');assert.equal(o.headers.authorization,'Bearer '+token);
  calls.push(url);
  if(options.lost)throw Error('private upstream');
  return {ok:!options.denied,redirected:false,headers:{get:()=>options.pagination?'next':null},json:async()=>url.includes('/issues/789/')?(options.comments??[comment]):(options.runs??{total_count:1,workflow_runs:[run]})};
 }};
 return {env,event,comment,run,req,calls,args};
}
(async()=>{
 let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++},throws=(f,re)=>{assert.throws(f,re);n++},reject=async(f,re)=>{await assert.rejects(f,re);n++};
 let f=fixture();
 eq(validateEvent(f.env,f.event,operations.read,now),f.req);
 for(const e of [{GITHUB_ACTOR_ID:'1'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_REF:'refs/heads/other'},{GITHUB_WORKFLOW_SHA:'b'.repeat(40)},{GITHUB_JOB:'authorization_check'},{GITHUB_REPOSITORY_ID:'1'},{RUNNER_ENVIRONMENT:'self-hosted'},{GITHUB_WORKFLOW_REF:repo+'/other.yml@refs/heads/main'}])throws(()=>validateEvent({...f.env,...e},f.event,operations.read,now),/EXECUTION/);
 for(const e of [{action:'edited'},{issue:{number:790,state:'open'}},{issue:{number:789,state:'open',pull_request:{}}},{sender:{id:1,login:owner}},{comment:{...f.comment,body:command('deploy',rev)}},{comment:{...f.comment,body:command(operations.read,rev)+'; echo x'}},{comment:{...f.comment,updated_at:new Date(now).toISOString()}},{comment:{...f.comment,author_association:'MEMBER'}}])throws(()=>validateEvent(f.env,{...f.event,...e},operations.read,now),/EVENT/);
 throws(()=>validateEvent(f.env,f.event,operations.read,Date.parse(created)+600001),/EVENT/);
 throws(()=>validateEvent({...f.env,ZS_APP_PROD_INITIALIZATION_APPROVAL:'production-initialization-deploy'},f.event,operations.read,now),/READ_SCOPE/);
 eq(verifyRequests([f.comment],f.req),true);
 throws(()=>verifyRequests([{...f.comment,id:id-1},f.comment],f.req),/REQUEST_REPEAT/);
 throws(()=>verifyRequests([{...f.comment,body:'edited'}],f.req),/REQUEST_CHANGED/);
 eq(verifyRuns({total_count:1,workflow_runs:[f.run]},f.req),true);
 for(const r of [{...f.run,id:f.run.id-1,event:'workflow_dispatch'},{...f.run,id:f.run.id-1,display_title:title(operations.read,id-1)}])throws(()=>verifyRuns({total_count:2,workflow_runs:[r,f.run]},f.req),/RUN_REPEAT/);
 eq(verifyRuns({total_count:2,workflow_runs:[{...f.run,id:f.run.id-1,display_title:title(operations.proof,id-1)},f.run]},f.req),true);
 throws(()=>verifyRuns({total_count:1,workflow_runs:[{...f.run,status:'completed'}]},f.req),/RUN_PROOF/);
 throws(()=>verifyRuns({total_count:2,workflow_runs:[f.run]},f.req),/RUN_INVENTORY/);
 const cap=await authorizeAutomatic(f.args);
 eq(f.calls.length,2);eq(isReadOnlyAuthorized(f.env,cap),true);
 eq(isReadOnlyAuthorized(f.env,{...cap}),false);eq(isReadOnlyAuthorized({...f.env},cap),false);
 eq(validateContext(f.env,'inspect',cap).account,account);eq(validateSchema(f.env,'inspect',cap).account,account);
 eq(validateExecution(f.env,f.event,cap).revision,rev);
 for(const mode of ['deploy','close'])throws(()=>validateContext(f.env,mode,cap),/EXACT_MAIN/);
 for(const mode of ['apply','probe-apply'])throws(()=>validateSchema(f.env,mode,cap),/EXACT_MAIN_ONLY/);
 throws(()=>validateContext(f.env,'inspect',{...cap}),/EXACT_MAIN/);
 throws(()=>validateExecution(f.env,f.event),/EXACT_MAIN/);
 await reject(()=>authorizeAutomatic(f.args),/LOCAL_REPEAT/);
 const proof=fixture(operations.proof);const p=await authorizeAutomatic(proof.args);eq(isReadOnlyAuthorized(proof.env,p),false);
 for(const options of [{lost:true},{denied:true},{pagination:true},{stale:true}]){const x=fixture(operations.read,options);await reject(()=>authorizeAutomatic(x.args),/READ_UNAVAILABLE|MAIN_CHANGED/)}
 f=fixture();let external=0;
 await reject(()=>runInfrastructurePreflight({env:f.env,event:f.event,proveMain:f.args.proveMain,clock:f.args.clock,githubFetcher:f.args.fetcher,fetcher:async()=>{external++;throw Error('external')}}),/AUTO_ROUTE_SCOPE_MISSING/);
 eq(external,0);
 f=fixture();f.env.ZS_APP_PROD_ZONE_SCOPE_CONFIRMED='true';f.env.ZS_APP_PROD_ZONE_READ_TOKEN=token;
 // No real Cloudflare calls: the full entrypoint must propagate the minted
 // capability to both existing read-only adapters, never mutation methods.
 const tables=Object.keys(require('../scripts/app-native-production-schema.cjs').seedCounts);
 const plan={expected:{tables:[...tables,...Array.from({length:59-tables.length},(_,i)=>'fixture_'+i)]}};
 const databaseId='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',workerId='c'.repeat(32),day='2026-12-03',observedAt=new Date(now).toISOString(),quota={d1:{day,observedAt,rowsRead:0,rowsWritten:0,withinReserve:true},worker:{day,observedAt,requests:0,withinReserve:true}};
 let evidence=[];
 const out=await runInfrastructurePreflight({env:f.env,event:f.event,clock:f.args.clock,proveMain:f.args.proveMain,githubFetcher:f.args.fetcher,fetcher:async()=>{throw Error('unexpected external')},planFactory:()=>plan,transportFactory:(env,mode,o)=>{eq(mode,'inspect');eq(isReadOnlyAuthorized(env,o.readOnlyAuthorization),true);return{surface:async()=>{evidence.push('surface');return{workerId,databaseId,empty:true,publicEnabled:false,previewEnabled:false,routesEmpty:true,cronEmpty:true}}}},quotaCollector:async()=>{evidence.push('quota');return quota},schemaFactory:o=>{eq(isReadOnlyAuthorized(o.env,o.readOnlyAuthorization),true);return async()=>{evidence.push('schema');return{state:'verified'}}}});
 eq(evidence,['surface','quota','schema']);eq(out.deploymentAllowed,false);
 console.log('Production automatic read-only authorization: '+n+' checks PASS (mock GitHub and Cloudflare)');
})().catch(e=>{console.error(e);process.exitCode=1});
