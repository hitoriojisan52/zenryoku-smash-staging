'use strict';
const assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
// This test-only substitution maps ONE fictitious target to the actual
// approval commitment. Production never substitutes targetCommitment; a
// different fictitious target still uses the real hash and must be rejected.
const execution=require('../scripts/app-native-production-initialization-execution.cjs');
const realCommitment=execution.targetCommitment,fixtureTarget={accountId:'b'.repeat(32),workerId:'c'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'};
execution.targetCommitment=t=>JSON.stringify(t)===JSON.stringify(fixtureTarget)?'de151acae789e817d8b40f764a45d36bd12142b61b1a1e8f2269c69f9d755667':realCommitment(t);
const {permit,recordId,workflow,environment,validateEvent,verifyRecord,verifyRun,authorizeSchemaOnce,isSchemaOnceAuthorized}=require('../scripts/app-native-production-schema-once-auth.cjs');
const {catalogMatches,runSchemaOnce}=require('../scripts/app-native-production-schema-once.cjs');
const {buildPlan}=require('../scripts/app-native-production-schema.cjs');
const {validateContext}=require('../scripts/app-native-production-initialization-transport.cjs');
const {validate:validateSchema}=require('../scripts/app-native-production-schema.cjs');
const {spec}=require('../scripts/app-native-production-target.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',repoId=1459765623,owner='hitoriojisan52',ownerId=357278270,revision='a'.repeat(40),now=Date.parse('2026-12-03T01:35:00Z'),created='2026-12-03T01:31:04Z',account='b'.repeat(32),workerId='c'.repeat(32),databaseId='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',user={id:ownerId,login:owner},repository={id:repoId,full_name:repo},token='t'.repeat(48);
let next=10000;
function fixture(){
 const runId=++next;
 const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repoId),GITHUB_ACTOR:owner,GITHUB_ACTOR_ID:String(ownerId),GITHUB_EVENT_NAME:'push',GITHUB_REF:'refs/heads/main',GITHUB_RUN_NUMBER:'1',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'schema_once',GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_WORKFLOW_SHA:revision,GITHUB_RUN_ID:String(runId),GITHUB_SHA:revision,GITHUB_TOKEN:token,ZS_APP_PROD_EXECUTION_ENVIRONMENT:environment,ZS_APP_PROD_INITIALIZATION_APPROVAL:permit.approval,ZS_APP_PROD_EXPECTED_SHA:revision,ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ACCOUNT_ID:account,ZS_APP_PROD_BOOTSTRAP_TOKEN:token,ZS_APP_PROD_ANALYTICS_TOKEN:token,ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_READ_TOKEN:token};
 const event={repository,sender:user,ref:'refs/heads/main',before:permit.base,after:revision,created:false,deleted:false,forced:false};
 const record={id:recordId,issue_url:'https://api.github.com/repos/'+repo+'/issues/517',user,author_association:'OWNER',created_at:created,updated_at:created,body:JSON.stringify(permit)};
 const run={id:runId,run_number:1,run_attempt:1,event:'push',head_branch:'main',head_sha:revision,status:'in_progress',conclusion:null,actor:user,repository,head_repository:repository,path:workflow,created_at:created};
 const githubFetcher=async(url,o)=>{assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');assert.equal(o.headers.authorization,'Bearer '+token);return new Response(JSON.stringify(url.endsWith('/issues/comments/'+recordId)?record:url.endsWith('/actions/runs/'+runId)?run:null))};
 return {env,event,record,run,args:{env,event,proveMain:async()=>true,fetcher:githubFetcher,clock:()=>now},githubFetcher};
}
(async()=>{
 let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++},throws=(f,re)=>{assert.throws(f,re);n++},reject=async(f,re)=>{await assert.rejects(f,re);n++};
 let f=fixture(),req=validateEvent(f.env,f.event);
 eq(req,{revision,runId:f.run.id});eq(verifyRecord(f.record,now),true);eq(verifyRun(f.run,req,now),true);
 for(const e of [{GITHUB_RUN_NUMBER:'2'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_ACTOR_ID:'1'},{GITHUB_EVENT_NAME:'issue_comment'},{GITHUB_REF:'refs/heads/other'},{GITHUB_WORKFLOW_SHA:'d'.repeat(40)},{GITHUB_JOB:'preflight'},{ZS_APP_PROD_FREE_CONFIRMED:'false'},{ZS_APP_PROD_INITIALIZATION_APPROVAL:'production-initialization-deploy'}])throws(()=>validateEvent({...f.env,...e},f.event),/EXECUTION/);
 for(const e of [{before:'d'.repeat(40)},{forced:true},{created:true},{deleted:true},{sender:{id:1,login:owner}}])throws(()=>validateEvent(f.env,{...f.event,...e}),/EVENT/);
 for(const e of [{body:'changed'},{updated_at:new Date(now).toISOString()},{user:{id:1,login:owner}},{author_association:'MEMBER'},{id:recordId+1}])throws(()=>verifyRecord({...f.record,...e},now),/RECORD/);
 throws(()=>verifyRecord(f.record,now+7200001),/RECORD/);
 for(const e of [{run_number:2},{run_attempt:2},{event:'workflow_dispatch'},{head_sha:'b'.repeat(40)},{status:'completed'},{path:'.github/workflows/other.yml'}])throws(()=>verifyRun({...f.run,...e},req,now),/RUN_PROOF/);
 throws(()=>verifyRun(f.run,req,now+600001),/RUN_PROOF/);
 const cap=await authorizeSchemaOnce(f.args);eq(isSchemaOnceAuthorized(f.env,cap),true);eq(isSchemaOnceAuthorized(f.env,{...cap}),false);eq(isSchemaOnceAuthorized({...f.env},cap),false);
 eq(validateContext(f.env,'inspect',cap).account,account);
 for(const mode of ['deploy','close'])throws(()=>validateContext(f.env,mode,cap),/EXACT_MAIN/);
 for(const mode of ['inspect','apply','probe-apply'])throws(()=>validateSchema(f.env,mode,cap),/EXACT_MAIN_ONLY/);
 await reject(()=>cap.consume({accountId:account,workerId:'e'.repeat(32),databaseId}),/TARGET/);
 await reject(()=>cap.consume({accountId:account,workerId,databaseId}),/REPEAT/);
 await reject(()=>authorizeSchemaOnce(f.args),/LOCAL_REPEAT/);
 f=fixture();await reject(()=>authorizeSchemaOnce({...f.args,proveMain:async()=>false}),/MAIN_CHANGED/);
 f=fixture();const valid=await authorizeSchemaOnce(f.args);eq(await valid.consume(fixtureTarget),true);await reject(()=>valid.consume(fixtureTarget),/REPEAT/);
 f=fixture();const revoked=await authorizeSchemaOnce(f.args);f.record.body='revoked';await reject(()=>revoked.consume(fixtureTarget),/RECORD/);await reject(()=>revoked.consume(fixtureTarget),/REPEAT/);
 // Execute only the fixed catalog SELECT on local SQLite. EXPLAIN proves a
 // simple unsorted scan with a decrementing limit, no business table access.
 const plan=buildPlan(),db=new DatabaseSync(':memory:');
 try{
  db.exec('PRAGMA foreign_keys=ON');for(const q of plan.batch)db.prepare(q.sql).all(...q.params);
  const explain=db.prepare('EXPLAIN '+permit.sql).all(),queryPlan=db.prepare('EXPLAIN QUERY PLAN '+permit.sql).all();
  eq(queryPlan.length,1);eq(/SCAN sqlite_master|SCAN sqlite_schema/.test(queryPlan[0].detail),true);
  eq(explain.some(x=>x.opcode==='DecrJumpZero'),true);eq(explain.filter(x=>x.opcode==='OpenRead').length,1);eq(explain.some(x=>/Sort|OpenWrite|Insert|Delete/.test(x.opcode)),false);
  const rows=db.prepare(permit.sql).all();eq(catalogMatches(rows,plan),{tables:59,objects:162});eq(catalogMatches([...rows].reverse(),plan),{tables:59,objects:162});
  throws(()=>catalogMatches(rows.slice(1),plan),/SCHEMA_MISMATCH|CATALOG_INCOMPLETE/);
  throws(()=>catalogMatches(Array.from({length:256},()=>rows[0]),plan),/CATALOG_INCOMPLETE/);
  throws(()=>catalogMatches([...rows,{type:'table',name:'unexpected',tbl_name:'unexpected',sql:'CREATE TABLE unexpected(x)'}],plan),/SCHEMA_MISMATCH/);
  // Demonstrate LIMIT independently even with hundreds of extra schema rows.
  for(let i=0;i<300;i++)db.exec('CREATE TABLE limit_fixture_'+i+'(x)');
  eq(db.prepare(permit.sql).all().length,256);throws(()=>catalogMatches(db.prepare(permit.sql).all(),plan),/CATALOG_INCOMPLETE/);
 }finally{db.close()}
 // Exercise the complete real transport + quota collector + fixed SELECT
 // with simulated HTTP. The test-only hash substitution above is explicit.
 const runCase=async variant=>{
  const f=fixture(),calls=[],events=[],db=new DatabaseSync(':memory:');let sqlCalls=0,analytics=0;
  try{
   db.exec('PRAGMA foreign_keys=ON');for(const q of plan.batch)db.prepare(q.sql).all(...q.params);
   if(variant==='mismatch')db.exec('CREATE TABLE unexpected_catalog_fixture(x)');
   const wid=variant==='target'?'e'.repeat(32):workerId;
   const w={id:wid,name:spec.worker,deployed_on:null,subdomain:{enabled:variant==='public',previews_enabled:false}},d={name:spec.database,uuid:databaseId,num_tables:59},page={page:1,count:1,total_count:1},root='https://api.cloudflare.com/client/v4/',prefix=root+'accounts/'+account;
   const ok=(result,result_info)=>new Response(JSON.stringify({success:true,result,...(result_info?{result_info}:{})}));
   const cf=async(url,o)=>{
    calls.push([o.method,url]);assert.equal(o.redirect,'manual');
    if(url===root+'graphql'){
     assert.equal(o.method,'POST');analytics++;const v=JSON.parse(o.body);assert.equal(v.variables.accountTag,account);
     if(variant==='denied')return new Response('{}',{status:403});
     const groups=variant==='normal'||variant==='high'||analytics===2&&variant==='available'?[{dimensions:{date:'2026-12-03'},sum:{rowsRead:variant==='high'?3450000:10,rowsWritten:0}}]:[];
     return new Response(JSON.stringify({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:groups}]}}}));
    }
    if(o.method==='POST'){
     assert.equal(url,prefix+'/d1/database/'+databaseId+'/query');sqlCalls++;
     assert.deepEqual(JSON.parse(o.body),{batch:[{sql:permit.sql,params:[]}]});assert.equal(analytics,1);
     if(variant==='lost')throw Error('unknown read outcome');
     const rows=db.prepare(permit.sql).all();
     return ok([{success:true,results:rows,meta:{rows_read:variant==='budget'?513:rows.length,rows_written:variant==='write'?1:0}}]);
    }
    assert.equal(o.method,'GET');
    if(url.startsWith(root+'zones?'))return ok([],{page:1,count:0,total_count:0,total_pages:0});
    const p=url.slice(prefix.length);
    if(p==='/workers/workers?page=1&per_page=100')return ok([w],page);
    if(p==='/workers/workers/'+wid)return ok(w);
    if(p==='/workers/subdomain')return ok({subdomain:spec.subdomain});
    if(p==='/d1/database?page=1&per_page=100')return ok([d],page);
    if(p==='/d1/database/'+databaseId)return ok(d);
    if(p==='/workers/domains?service='+spec.worker||p==='/workers/scripts')return ok([]);
    if(p==='/workers/scripts/'+spec.worker+'/schedules')return ok({schedules:[]});
    if(p==='/workers/workers/'+wid+'/versions?page=1&per_page=100')return ok([],{page:1,count:0,total_count:0});
    throw Error('unexpected GET');
   };
   const invoke=()=>runSchemaOnce({env:f.env,event:f.event,proveMain:async()=>true,githubFetcher:f.githubFetcher,fetcher:cf,clock:()=>now,report:(e,v)=>events.push([e,v])});
   if(['ok','available'].includes(variant)){
    const r=await invoke();eq(r.state,'schema-metadata-verified-only');eq(r.accountQuotaVerified,false);eq(r.businessRowsVerified,false);eq(r.deploymentAllowed,false);eq(r.rowsWritten,0);eq(r.objects,162);
    eq(sqlCalls,1);eq(analytics,2);eq(events.some(([e])=>e==='READ_INTENT'),true);eq(events.some(([e])=>e=== (variant==='available'?'POST_READ_QUOTA_AVAILABLE':'POST_READ_QUOTA_NOT_VERIFIED')),true);
   }else if(variant==='normal'){
    eq(await invoke(),{state:'ordinary-quota-available',exceptionUsed:false,deploymentAllowed:false});eq(sqlCalls,0);eq(analytics,1);
   }else{
    const code={target:/TARGET_HASH/,public:/SUBDOMAIN|TARGET_SURFACE/,denied:/ACCESS_DENIED/,high:/QUOTA/,lost:/READ_RESULT_UNKNOWN_NO_RETRY/,budget:/READ_BUDGET/,write:/READ_BUDGET/,mismatch:/SCHEMA_MISMATCH/}[variant];
    await reject(invoke,code);eq(sqlCalls,['lost','budget','write','mismatch'].includes(variant)?1:0);
    eq(analytics,['target','public'].includes(variant)?0:1);
    eq(events.some(([e])=>e==='SCHEMA_METADATA_VERIFIED_ONLY'),false);
   }
   const old=sqlCalls;await reject(invoke,/LOCAL_REPEAT/);eq(sqlCalls,old);
   eq(calls.every(([m])=>m==='GET'||m==='POST'),true);
  }finally{db.close()}
 };
 for(const v of ['ok','available','normal','target','public','denied','high','lost','budget','write','mismatch'])await runCase(v);
 console.log('Production one-time schema metadata: '+n+' checks PASS (actual SQLite, mocked HTTP, no live access)');
})().catch(e=>{console.error(e);process.exitCode=1});
