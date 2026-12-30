'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),crypto=require('node:crypto'),fs=require('node:fs');
const p=require('../scripts/t01-provider-execution.cjs'),d=require('../scripts/t01-provider-diagnose-once.cjs');
const root=path.resolve(process.argv[2]??path.join(__dirname,'..')),cfg=require(path.join(root,'scripts/t01-isolated-fixture.cjs'));
const quota=require(path.join(root,'scripts/d1-quota-preflight.cjs')).checkQuota,workerQuota=require(path.join(root,'scripts/shared-worker-analytics.cjs')).checkWorkerAnalytics;
const source='// mock only',artifact={revision:p.CANDIDATE,source,bundleDigest:crypto.createHash('sha256').update(source).digest('hex'),fixture:p.compileFixture(cfg)};
const now=Date.parse('2026-12-30T14:30:00Z'),day='2026-12-30',at=new Date(now).toISOString(),c={main:'8'.repeat(40),permit:'12345',runId:'12346',created:at,cf:'x'.repeat(40),gh:'y'.repeat(40)};
const owner={id:p.OWNER,login:'hitoriojisan52'},repo={id:p.REPO_ID,full_name:p.REPO};
const runShape=(id,workflow,main,event)=>({id:Number(id),path:workflow,head_sha:main,repository:repo,head_repository:repo,head_branch:'main',event,run_attempt:1,actor:owner,triggering_actor:owner});
const old={...runShape(d.OLD_RUN,p.WORKFLOW,d.OLD_SHA,'workflow_dispatch'),conclusion:'failure',status:'completed',workflow_id:474371255,display_title:'T01 isolated one-time '+d.OLD_PERMIT};
const run={...runShape(c.runId,d.WORKFLOW,c.main,'issue_comment'),display_title:d.title(c.permit),workflow_id:d.DIAG_WORKFLOW_ID,status:'in_progress',conclusion:null};
const comment={id:Number(c.permit),user:owner,author_association:'OWNER',issue_url:'https://api.github.com/repos/'+p.REPO+'/issues/'+p.ISSUE,body:d.permitText(c.main),created_at:at,updated_at:at};
const ignored={...run,id:12349,display_title:'T01 ignored event / offline CI',status:'completed',conclusion:'skipped'},prior={total_count:2,workflow_runs:[run,ignored]},empty={total_count:0,workflow_runs:[]};
const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:p.REPO,GITHUB_REPOSITORY_ID:String(p.REPO_ID),GITHUB_ACTOR:owner.login,GITHUB_ACTOR_ID:String(p.OWNER),GITHUB_EVENT_NAME:'issue_comment',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'diagnose',GITHUB_WORKFLOW_REF:p.REPO+'/'+d.WORKFLOW+'@refs/heads/main',GITHUB_WORKFLOW_SHA:c.main,GITHUB_SHA:c.main,GITHUB_RUN_ID:c.runId,ZS_ISOLATED_ACCOUNT_ID:p.ACCOUNT,ZS_ISOLATED_PROVISION_TOKEN:c.cf,GH_TOKEN:c.gh},event={action:'created',sender:owner,repository:repo,issue:{number:p.ISSUE,state:'open'},comment};
assert.deepEqual(d.authorize(env,event,now),c);
for(const change of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_JOB:'execute'},{GITHUB_ACTOR_ID:'99'},{GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_WORKFLOW_REF:p.REPO+'/'+p.WORKFLOW+'@refs/heads/main'}])assert.throws(()=>d.authorize({...env,...change},event,now),/OWNER_SCOPE/);
for(const change of [{action:'edited'},{issue:{...event.issue,pull_request:{}}},{issue:{number:789,state:'open'}},{comment:{...comment,id:d.MANUAL_PERMIT}},{comment:{...comment,body:'ordinary note'}},{comment:{...comment,author_association:'MEMBER'}},{comment:{...comment,updated_at:new Date(now+1).toISOString()}}])assert.throws(()=>d.authorize(env,{...event,...change},now),/EVENT/);
assert.throws(()=>d.authorize(env,event,now+1800001),/EVENT/);
d.verifyPermit(c,comment,run,prior,old,empty,[comment],now);
const earlier={...run,id:999,head_sha:'7'.repeat(40),display_title:d.title('999')};
for(const [cc,rr,pp,oo,mm,cs,tt] of [
 [{...comment,body:p.permitText(c.main)},run,prior,old,empty,[comment],now],
 [comment,run,{...prior,total_count:3},old,empty,[comment],now],
 [comment,run,prior,{...old,conclusion:'success'},empty,[comment],now],
 [comment,run,prior,old,empty,[comment],now+1800001],
 [{...comment,updated_at:new Date(now+1).toISOString()},run,prior,old,empty,[comment],now],
 [comment,run,{total_count:3,workflow_runs:[...prior.workflow_runs,earlier]},old,empty,[comment],now],
 [comment,run,{total_count:3,workflow_runs:[...prior.workflow_runs,{...run,id:12350}]},old,empty,[comment],now],
 [comment,run,prior,old,{total_count:1,workflow_runs:[old]},[comment],now],
 [comment,run,prior,old,empty,[comment,{...comment,id:12344}],now],
 [comment,run,prior,old,empty,[],now],
 [comment,{...run,status:'completed',conclusion:'success'},prior,old,empty,[comment],now],
])assert.throws(()=>d.verifyPermit(c,cc,rr,pp,oo,mm,cs,tt));
assert.equal(d.classify(Error('ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA')),'ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA');
assert.equal(d.classify(Error('secret fictional error')),'T01_DIAG_UNCLASSIFIED');
assert.equal(d.classify(Error('T01_PROVIDER_ARBITRARY_SECRET')),'T01_DIAG_UNCLASSIFIED');
const ok=(data)=>new Response(JSON.stringify(data)),cf=(result,info)=>ok({success:true,result,...(info?{result_info:info}:{})}),page=(rows,per_page=100)=>({page:1,per_page,count:rows.length,total_count:rows.length});
const id='a'.repeat(32),zone='b'.repeat(32),base='https://api.cloudflare.com/client/v4/accounts/'+p.ACCOUNT;
async function trial(bad,tick=false){
 let requests=[],events=[];
 const fetcher=async(url,opt)=>{
  requests.push({url,method:opt.method});const u=new URL(url),pp=u.pathname,body=opt.body?JSON.parse(opt.body):null;
  if(u.origin==='https://api.github.com'){
   if(pp.endsWith('/git/ref/heads/main'))return ok({object:{sha:c.main}});
   if(pp.endsWith('/actions/runs/'+d.OLD_RUN))return ok(bad==='old'?{...old,conclusion:'success'}:old);
   if(pp.endsWith('/actions/runs/'+c.runId))return ok(run);
   if(pp.endsWith('/issues/comments/'+c.permit))return ok(comment);
   if(pp.endsWith('/issues/'+p.ISSUE+'/comments'))return ok(bad==='duplicate-comment'?[comment,{...comment,id:12344}]:[comment]);
   if(pp.endsWith('/runs')){if(u.searchParams.get('event')==='workflow_dispatch')return ok(bad==='old-manual'?{total_count:1,workflow_runs:[old]}:empty);return ok(bad==='duplicate-run'?{total_count:3,workflow_runs:[...prior.workflow_runs,earlier]}:prior);}

  }
  if(pp==='/client/v4/graphql'){
   if(body.query===d.D1_QUERY){if(bad==='d1-denied')return new Response('',{status:403});return ok({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:bad==='d1-nodata'?[]:[{dimensions:{date:day},sum:{rowsRead:bad==='d1-reserve'?3400000:10,rowsWritten:10}}]}]}}});}
   if(body.query===d.WORKER_QUERY){if(bad==='worker-rate')return new Response('',{status:429});return ok({data:{viewer:{accounts:[{workersInvocationsAdaptive:[{sum:{requests:10}}]}]}}});}
  }
  if(url===base+'/observability/usage/limit')return cf({plan:bad==='paid'?'paid':'free',status:'normal',sample_rate:1,limit:{daily:500000000,unit:'bytes'}});
  if(pp.endsWith('/workers/observability/usage'))return cf({events:0,breakdown:[]});
  if(pp.endsWith('/workers/workers')){const rows=bad==='exists'?[{id,name:p.NAME}]:[];return cf(rows,page(rows));}
  if(pp.endsWith('/d1/database'))return cf([],page([]));
  if(pp.endsWith('/workers/observability/telemetry/query'))return cf({run:{accountId:p.ACCOUNT,dry:true,status:bad==='trace'?'FAILED':'COMPLETED'},events:{count:0,events:[]}});
  if(pp==='/client/v4/zones'){const rows=[{id:zone,account:{id:p.ACCOUNT}}];return cf(rows,page(rows,50));}
  if(pp==='/client/v4/zones/'+zone+'/workers/routes')return cf(bad==='route'?[{id,pattern:'example.invalid/*',script:p.NAME}]:[]);
  throw Error('unexpected endpoint');
 };
 let time=now;const args={c,artifact,root,runtime:'/tmp/no-proxy',fetcher,clock:()=>tick?time++:now,proveCurrent:async()=>true,quota,workerQuota,emit:x=>events.push(x)};
 if(!bad){
  assert.deepEqual(await d.diagnose(args),{readOnly:true,preflightPass:true});
  assert.equal(events.at(-1).phase,'PREFLIGHT_READ_ONLY_PASS');
  assert.equal(requests.filter(x=>x.url.startsWith('https://api.cloudflare.com')).length,9);
 }else{
  const wanted={'duplicate-comment':'T01_DIAG_COMMENT_REPEAT','duplicate-run':'T01_DIAG_RUN_REPEAT','old-manual':'T01_DIAG_MANUAL_ATTEMPT',old:'T01_DIAG_PREVIOUS_RUN','d1-denied':'ZS_APP_STAGE_QUOTA_PREFLIGHT_ACCESS_DENIED','d1-nodata':'ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA','d1-reserve':'T01_PROVIDER_QUOTA_OR_PLAN','worker-rate':'T01_PROVIDER_WORKER_QUOTA_UNPROVEN',paid:'T01_PROVIDER_QUOTA_OR_PLAN',exists:'T01_PROVIDER_RESOURCE_EXISTS_OR_CAP',trace:'T01_PROVIDER_TELEMETRY_PREFLIGHT',route:'T01_PROVIDER_ROUTE_PRESENT_OR_UNKNOWN'}[bad];
  await assert.rejects(()=>d.diagnose(args),e=>d.classify(e)===wanted);
  assert.ok(!events.some(x=>x.phase==='PREFLIGHT_READ_ONLY_PASS'));
  if(['old','duplicate-comment','duplicate-run','old-manual'].includes(bad))assert.equal(requests.filter(x=>x.url.startsWith('https://api.cloudflare.com')).length,0);
  if(bad==='d1-denied'||bad==='d1-nodata')assert.equal(requests.filter(x=>x.url.startsWith('https://api.cloudflare.com')).length,1);
  if(bad==='worker-rate')assert.equal(requests.filter(x=>x.url.startsWith('https://api.cloudflare.com')).length,2);
 }
 assert.ok(requests.every(x=>x.method==='GET'||x.url.endsWith('/graphql')||x.url.endsWith('/telemetry/query')));
}
(async()=>{
 await trial(null,true);
 for(const bad of [null,'old','duplicate-comment','duplicate-run','old-manual','d1-denied','d1-nodata','d1-reserve','worker-rate','paid','exists','trace','route'])await trial(bad);
 let forwarded=0;const guard=d.readTransport(c,async()=>{forwarded++;return ok({})},()=>now);
 for(const [url,method,body] of [[base+'/workers/workers','POST','{}'],[base+'/d1/database','POST','{}'],[base+'/d1/database/x/query','POST','{}'],[base+'/workers/workers/'+id+'/versions?deploy=true','POST','{}'],[base+'/workers/observability/telemetry/query','POST',JSON.stringify({...p.telemetryQuery(now-60000,now),dry:false})],['https://api.cloudflare.com/client/v4/graphql','POST',JSON.stringify({query:'mutation { change }',variables:{accountTag:p.ACCOUNT}})],['https://api.cloudflare.com/client/v4/zones/'+zone+'/workers/routes','GET'],[base+'/workers/workers','DELETE'],['https://example.invalid','GET']]){
  await assert.rejects(()=>guard(url,{method,redirect:'manual',...(body===undefined?{}:{body})}),/TRANSPORT_SCOPE/);
 }
 assert.equal(forwarded,0);
 const y=fs.readFileSync(path.join(__dirname,'../.github/workflows/t01-provider-diagnose-once.yml'),'utf8');
 assert.match(y,/app-native-business-stage[^\n]*\n      cancel-in-progress: false\n      queue: max/);
 assert.match(y,/environment: app-native-shared-role-isolated/);assert.doesNotMatch(y,/\n  push:|\n  workflow_dispatch:/);assert.match(y,/issue_comment:\n    types: \[created\]/);
 console.log('PASS: one-time readonly diagnosis, exact old failure/new owner permit, original preflight, 12 fault cases, event/duplicate/manual invalidation, 9 forbidden transports, no SQL/mutation/proxy');
})().catch(e=>{console.error(e);process.exitCode=1});
