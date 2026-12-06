'use strict';
const assert=require('node:assert/strict');
const {createEmpty,assertExecution,ACCOUNT,WORKFLOW}=require('../scripts/shared-role-isolated-create-empty.cjs');
const {NAME,DBNAME}=require('../scripts/shared-role-isolated-provision.cjs');
const now=Date.parse('2026-12-06T09:39:09Z'),revision='b'.repeat(40),token='c'.repeat(40),base='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT;
const workerId='d'.repeat(32),databaseId='dddddddd-dddd-dddd-dddd-dddddddddddd';
const worker={id:workerId,name:NAME,deployed_on:null,created_on:new Date(now).toISOString(),logpush:false,observability:{enabled:false,logs:{enabled:false},traces:{enabled:false}},subdomain:{enabled:false,previews_enabled:false},tail_consumers:[],tags:['zs-shared-role-isolated-20261206'],references:{dispatch_namespace_outbounds:[],domains:[],durable_objects:[],queues:[],workers:[]}};
const db={uuid:databaseId,name:DBNAME,created_at:new Date(now).toISOString()};
const env={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',GITHUB_REPOSITORY_ID:'1459765623',GITHUB_ACTOR_ID:'357278270',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'create-empty',GITHUB_WORKFLOW_REF:'hitoriojisan52/zenryoku-smash-staging/'+WORKFLOW+'@refs/heads/main',GITHUB_WORKFLOW_SHA:revision,GITHUB_SHA:revision,ZS_ISOLATED_ACCOUNT_ID:ACCOUNT,ZS_ISOLATED_FREE_CONFIRMED:'true',GITHUB_RUN_ID:'123'};
assert.doesNotThrow(()=>assertExecution(env));
for(const delta of [{GITHUB_REF:'refs/heads/other'},{GITHUB_RUN_ATTEMPT:'2'},{ZS_ISOLATED_FREE_CONFIRMED:'false'},{GITHUB_ACTOR_ID:'999'},{GITHUB_EVENT_NAME:'push'},{GITHUB_WORKFLOW_SHA:'f'.repeat(40)},{ZS_ISOLATED_ACCOUNT_ID:'a'.repeat(32)}])assert.throws(()=>assertExecution({...env,...delta}),/EXECUTION/);
const response=(result,extra={})=>Response.json({success:true,errors:[],result,...extra});
function mock(mode,calls){
 return async(url,o)=>{
  assert.equal(o.redirect,'manual');assert.equal(o.headers.authorization,'Bearer '+token);
  calls.push({url,method:o.method,body:o.body?JSON.parse(o.body):undefined});
  if(url.endsWith('/graphql')){
   const q=JSON.parse(o.body).query;
   if(q.includes('d1AnalyticsAdaptiveGroups'))return Response.json({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:mode==='noData'?[]:[{dimensions:{date:'2026-12-06'},sum:{rowsRead:62,rowsWritten:5}}]}]}}});
   assert.match(q,/workersInvocationsAdaptive/);
   return Response.json({data:{viewer:{accounts:[{workersInvocationsAdaptive:[{sum:{requests:mode==='workerQuota'?69900:20}}]}]}}});
  }
  if(url===base+'/workers/workers?page=1&per_page=100'){
   const rows=Array.from({length:9},(_,i)=>({id:(i+1).toString(16).padStart(32,'0'),name:mode==='collision'&&i===0?NAME:'mock-worker-'+i}));
   return response(rows,{errors:null,result_info:{page:1,per_page:100,count:9,total_count:9}});
  }
  if(url===base+'/d1/database?page=1&per_page=100'){
   const rows=Array.from({length:4},(_,i)=>({uuid:'aaaaaaaa-aaaa-aaaa-aaaa-'+(i+1).toString(16).padStart(12,'0'),name:'mock-db-'+i}));
   return response(rows,{result_info:{page:1,per_page:100,count:4,total_count:4}});
  }
  if(url===base+'/workers/workers'&&o.method==='POST'){
   assert.deepEqual(JSON.parse(o.body).subdomain,{enabled:false,previews_enabled:false});
   assert.equal(JSON.parse(o.body).name,NAME);
   if(mode==='workerUnknown')throw Error('transport');
   return response(mode==='workerPublic'?{...worker,subdomain:{enabled:true,previews_enabled:false}}:worker,{errors:null});
  }
  if(url===base+'/workers/workers/'+workerId&&o.method==='GET')return response(mode==='readbackPublic'?{...worker,subdomain:{enabled:false,previews_enabled:true}}:worker,{errors:null});
  if(url===base+'/d1/database'&&o.method==='POST'){
   assert.deepEqual(JSON.parse(o.body),{name:DBNAME});
   if(mode==='dbUnknown')throw Error('transport');
   return response(db);
  }
  if(url===base+'/d1/database/'+databaseId&&o.method==='GET')return response(db);
  assert.fail('unexpected request');
 };
}
(async()=>{
 const run=async(mode,extra={})=>{
  const calls=[],events=[];
  const p=createEmpty({account:ACCOUNT,revision,token,freeConfirmed:true,proveCurrent:async()=>true,clock:()=>now,fetcher:mock(mode,calls),emit:x=>events.push(x),...extra});
  return {p,calls,events};
 };
 const success=await run('ok'),r=await success.p;
 assert.equal(r.workerId,workerId);assert.equal(r.databaseId,databaseId);assert.equal(r.readbackVerified,true);assert.equal(r.emptySchemaProven,false);assert.equal(r.deploymentAllowed,false);
 const writes=x=>x.calls.filter(c=>c.method==='POST'&&!c.url.endsWith('/graphql'));
 assert.deepEqual(writes(success).map(x=>x.url),[base+'/workers/workers',base+'/d1/database']);
 assert.equal(success.calls.length,8);assert.ok(!JSON.stringify(success.events).includes(token));
 for(const [mode,pattern,n] of [['collision',/ALREADY_EXISTS/,0],['noData',/NO_DATA/,0],['workerQuota',/RESERVE/,0],['workerUnknown',/RECONCILE/,1],['workerPublic',/WORKER_SURFACE/,1],['readbackPublic',/WORKER_SURFACE/,1],['dbUnknown',/RECONCILE/,2]]){
  const x=await run(mode);await assert.rejects(x.p,pattern);assert.equal(writes(x).length,n);
 }
 let n=0;const changed=await run('ok',{proveCurrent:async()=>++n<3});await assert.rejects(changed.p,/MAIN_CHANGED/);assert.equal(writes(changed).length,1);
 const refused=await run('ok',{freeConfirmed:false});await assert.rejects(refused.p,/SCOPE/);assert.equal(refused.calls.length,0);
 console.log('GEN183 first creation only, exact private surface and IDs, fresh quotas, free attestation, no replay/SQL/cleanup PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
