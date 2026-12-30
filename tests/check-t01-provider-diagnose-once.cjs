'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),crypto=require('node:crypto'),fs=require('node:fs');
const p=require('../scripts/t01-provider-execution.cjs'),d=require('../scripts/t01-provider-diagnose-once.cjs');
const root=path.resolve(process.argv[2]??path.join(__dirname,'..')),cfg=require(path.join(root,'scripts/t01-isolated-fixture.cjs'));
const quota=require(path.join(root,'scripts/d1-quota-preflight.cjs')).checkQuota,workerQuota=require(path.join(root,'scripts/shared-worker-analytics.cjs')).checkWorkerAnalytics;
const source='// mock only',artifact={revision:p.CANDIDATE,source,bundleDigest:crypto.createHash('sha256').update(source).digest('hex'),fixture:p.compileFixture(cfg)};
const c={main:'8'.repeat(40),permit:'12345',runId:'12346',cf:'x'.repeat(40),gh:'y'.repeat(40)},now=Date.parse('2026-12-30T14:30:00Z'),day='2026-12-30',at=new Date(now).toISOString();
const runShape=(id,workflow,main)=>({id:Number(id),path:workflow,head_sha:main,repository:{id:p.REPO_ID,full_name:p.REPO},head_branch:'main',event:'workflow_dispatch',run_attempt:1,actor:{id:p.OWNER},triggering_actor:{id:p.OWNER}});
const old={...runShape(d.OLD_RUN,p.WORKFLOW,d.OLD_SHA),conclusion:'failure',status:'completed',workflow_id:474371255,display_title:'T01 isolated one-time '+d.OLD_PERMIT};
const run={...runShape(c.runId,d.WORKFLOW,c.main),display_title:'T01 read-only diagnosis '+c.permit},comment={id:Number(c.permit),user:{id:p.OWNER},issue_url:'https://api.github.com/repos/'+p.REPO+'/issues/'+p.ISSUE,body:d.permitText(c.main),created_at:at,updated_at:at},prior={total_count:1,workflow_runs:[run]};
const env={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:p.REPO,GITHUB_REPOSITORY_ID:String(p.REPO_ID),GITHUB_ACTOR_ID:String(p.OWNER),GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'diagnose',GITHUB_WORKFLOW_REF:p.REPO+'/'+d.WORKFLOW+'@refs/heads/main',GITHUB_WORKFLOW_SHA:c.main,GITHUB_SHA:c.main,GITHUB_RUN_ID:c.runId,ZS_ISOLATED_ACCOUNT_ID:p.ACCOUNT,ZS_ISOLATED_PROVISION_TOKEN:c.cf,GH_TOKEN:c.gh},event={sender:{id:p.OWNER},repository:{id:p.REPO_ID,full_name:p.REPO},ref:'main',inputs:{expected_sha:c.main,permit_record:c.permit}};
assert.deepEqual(d.authorize(env,event),c);
for(const change of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_JOB:'execute'},{GITHUB_ACTOR_ID:'99'},{GITHUB_WORKFLOW_REF:p.REPO+'/'+p.WORKFLOW+'@refs/heads/main'}])assert.throws(()=>d.authorize({...env,...change},event),/OWNER_SCOPE/);
assert.throws(()=>d.authorize(env,{...event,inputs:{...event.inputs,permit_record:String(d.OLD_PERMIT)}}),/OWNER_SCOPE/);
d.verifyPermit(c,comment,run,prior,old,now);
for(const [cc,rr,pp,oo,tt] of [[{...comment,body:p.permitText(c.main)},run,prior,old,now],[comment,run,{...prior,total_count:2},old,now],[comment,run,prior,{...old,conclusion:'success'},now],[comment,run,prior,old,now+1800001],[{...comment,updated_at:new Date(now+1).toISOString()},run,prior,old,now]])assert.throws(()=>d.verifyPermit(c,cc,rr,pp,oo,tt));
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
   if(pp.endsWith('/runs'))return ok(prior);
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
  const wanted={old:'T01_DIAG_PREVIOUS_RUN','d1-denied':'ZS_APP_STAGE_QUOTA_PREFLIGHT_ACCESS_DENIED','d1-nodata':'ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA','d1-reserve':'T01_PROVIDER_QUOTA_OR_PLAN','worker-rate':'T01_PROVIDER_WORKER_QUOTA_UNPROVEN',paid:'T01_PROVIDER_QUOTA_OR_PLAN',exists:'T01_PROVIDER_RESOURCE_EXISTS_OR_CAP',trace:'T01_PROVIDER_TELEMETRY_PREFLIGHT',route:'T01_PROVIDER_ROUTE_PRESENT_OR_UNKNOWN'}[bad];
  await assert.rejects(()=>d.diagnose(args),e=>d.classify(e)===wanted);
  assert.ok(!events.some(x=>x.phase==='PREFLIGHT_READ_ONLY_PASS'));
  if(bad==='old')assert.equal(requests.filter(x=>x.url.startsWith('https://api.cloudflare.com')).length,0);
  if(bad==='d1-denied'||bad==='d1-nodata')assert.equal(requests.filter(x=>x.url.startsWith('https://api.cloudflare.com')).length,1);
  if(bad==='worker-rate')assert.equal(requests.filter(x=>x.url.startsWith('https://api.cloudflare.com')).length,2);
 }
 assert.ok(requests.every(x=>x.method==='GET'||x.url.endsWith('/graphql')||x.url.endsWith('/telemetry/query')));
}
(async()=>{
 await trial(null,true);
 for(const bad of [null,'old','d1-denied','d1-nodata','d1-reserve','worker-rate','paid','exists','trace','route'])await trial(bad);
 let forwarded=0;const guard=d.readTransport(c,async()=>{forwarded++;return ok({})},()=>now);
 for(const [url,method,body] of [[base+'/workers/workers','POST','{}'],[base+'/d1/database','POST','{}'],[base+'/d1/database/x/query','POST','{}'],[base+'/workers/workers/'+id+'/versions?deploy=true','POST','{}'],[base+'/workers/observability/telemetry/query','POST',JSON.stringify({...p.telemetryQuery(now-60000,now),dry:false})],['https://api.cloudflare.com/client/v4/graphql','POST',JSON.stringify({query:'mutation { change }',variables:{accountTag:p.ACCOUNT}})],['https://api.cloudflare.com/client/v4/zones/'+zone+'/workers/routes','GET'],[base+'/workers/workers','DELETE'],['https://example.invalid','GET']]){
  await assert.rejects(()=>guard(url,{method,redirect:'manual',...(body===undefined?{}:{body})}),/TRANSPORT_SCOPE/);
 }
 assert.equal(forwarded,0);
 const y=fs.readFileSync(path.join(__dirname,'../.github/workflows/t01-provider-diagnose-once.yml'),'utf8');
 assert.match(y,/app-native-business-stage[^\n]*\n  cancel-in-progress: false\n  queue: max/);
 assert.match(y,/environment: app-native-shared-role-isolated/);assert.doesNotMatch(y,/\n  push:/);
 console.log('PASS: one-time readonly diagnosis, exact old failure/new owner permit, original preflight, 9 fault cases, 9 forbidden transports, no SQL/mutation/proxy');
})().catch(e=>{console.error(e);process.exitCode=1});
