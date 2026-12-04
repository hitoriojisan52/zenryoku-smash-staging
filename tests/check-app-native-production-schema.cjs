'use strict';
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {buildPlan,run,approval,probeApproval,probeRunNumber,schemaSql}=require('../scripts/app-native-production-schema.cjs');
const {spec}=require('../scripts/app-native-production-target.cjs');
const env={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:'a'.repeat(40),ZS_APP_PROD_EXPECTED_SHA:'a'.repeat(40),ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ACCOUNT_ID:'b'.repeat(32),ZS_APP_PROD_BOOTSTRAP_TOKEN:'fixture-only-not-a-secret',ZS_APP_PROD_SCHEMA_APPROVAL:approval};
const plan=buildPlan(),date=Date.parse('2026-12-02T01:00:00Z'),id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',wid='c'.repeat(32);
const probeEnv={...env,GITHUB_RUN_NUMBER:probeRunNumber,ZS_APP_PROD_SCHEMA_APPROVAL:probeApproval,ZS_APP_PROD_ANALYTICS_TOKEN:'fixture-analytics-not-a-secret'};
function fixture({quotaMissing=false,quotaHigh=false,unknown=false,wrongTarget=false,existing=false,stale=false,overBudget=false,reorder=false,quotaSequence=[],probeFault=false,probeBadMetrics=false}={}){
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');if(existing)db.exec('CREATE TABLE existing_data(x)');
 const calls=[],events=[],batches=[],worker={name:wrongTarget?'wrong':spec.worker,id:wid,deployed_on:null,subdomain:{enabled:false,previews_enabled:false}};
 let writes=0,proofs=0,quotaCalls=0;
 const ok=result=>({ok:true,redirected:false,json:async()=>({success:true,result,...(Array.isArray(result)?{result_info:{page:1,count:result.length,total_count:result.length}}:{})})});
 const fetcher=async(url,o)=>{
  const p=url.split('/accounts/'+env.ZS_APP_PROD_ACCOUNT_ID)[1];calls.push([o.method,p]);
  const data={name:spec.database,uuid:id,num_tables:db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND substr(name,1,7)<>'sqlite_'").get().n};
  if(o.method==='GET'){
   if(p.startsWith('/workers/workers?'))return ok([worker]);if(p==='/workers/workers/'+wid)return ok(worker);if(p==='/workers/subdomain')return ok({subdomain:spec.subdomain});if(p.startsWith('/d1/database?'))return ok([data]);if(p==='/d1/database/'+id)return ok(data);throw Error('unexpected GET');
  }
  if(p!=='/d1/database/'+id+'/query')throw Error('unexpected write path');
  const {batch}=JSON.parse(o.body),write=batch.some(x=>/^CREATE /i.test(x.sql)),probe=batch.length===1&&batch[0].sql==='SELECT 1 AS quota_probe';batches.push(batch);if(write)writes++;
  if(probe&&probeFault)throw Error('probe response unknown');
  db.exec('BEGIN IMMEDIATE');let results;try{results=batch.map(x=>({success:true,results:db.prepare(x.sql).all(...x.params).map(r=>reorder?Object.fromEntries(Object.entries(r).reverse()):r),meta:{rows_read:overBudget?50000:1,rows_written:write||probe&&probeBadMetrics?1:0}}));db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
  if(write&&unknown)throw Error('response lost after commit');
  return ok(results);
 };
 const quotaCheck=async()=>{const state=quotaSequence[quotaCalls++];if(quotaMissing||state==='missing')throw Error('ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA');if(state==='denied')throw Error('ZS_APP_STAGE_QUOTA_PREFLIGHT_ACCESS_DENIED');return {day:'2026-12-02',observedAt:new Date(date).toISOString(),rowsRead:quotaHigh||state==='high'?3499999:1,rowsWritten:1,withinReserve:true}};
 return {db,calls,events,batches,quotaCalls:()=>quotaCalls,writes:()=>writes,opts:{fetcher,quotaCheck,plan,proveMain:async()=>!stale||++proofs<2,report:(e,v)=>events.push([e,v]),now:()=>date}};
}
(async()=>{
 // Exercise the actual production read-only entrypoint, transport, quota
 // collectors, read-only fetch gate and schema verifier together. Only the
 // Cloudflare HTTP boundary is mocked. Build the expected DB in local SQLite;
 // never generate a real D1 query or workflow dispatch.
 const {runInfrastructurePreflight,approval:inspectApproval,environment,workflow}=require('../scripts/app-native-production-initialization-inspect.cjs');
 const {seedCounts}=require('../scripts/app-native-production-schema.cjs');
 const {targetCommitment}=require('../scripts/app-native-production-initialization-execution.cjs');
 const revision=env.GITHUB_SHA,account=env.ZS_APP_PROD_ACCOUNT_ID,repo=env.GITHUB_REPOSITORY,day=new Date(date).toISOString().slice(0,10);
 const inspectEnv={...env,GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_JOB:'preflight',GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_WORKFLOW_SHA:revision,GITHUB_RUN_ID:'123',ZS_APP_PROD_EXECUTION_ENVIRONMENT:environment,ZS_APP_PROD_INITIALIZATION_APPROVAL:inspectApproval,ZS_APP_PROD_ANALYTICS_TOKEN:'fixture-analytics-token',ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_READ_TOKEN:'fixture-zone-read-token'};
 const event={repository:{full_name:repo},ref:'main',inputs:{expected_sha:revision,approval:inspectApproval}};
 const runIntegrated=async variant=>{
  const db=new DatabaseSync(':memory:'),calls=[],batches=[],events=[],analytics=[];
  try{
   db.exec('PRAGMA foreign_keys=ON');
   for(const q of plan.batch)db.prepare(q.sql).all(...q.params);
   if(variant==='schema')db.exec('CREATE INDEX unexpected_index ON '+Object.keys(seedCounts)[0]+'(marker)');
   const root='https://api.cloudflare.com/client/v4/',accountRoot=root+'accounts/'+account,worker={name:spec.worker,id:wid,deployed_on:null,subdomain:{enabled:false,previews_enabled:false}},meta={name:spec.database,uuid:id,num_tables:59};
   const ok=(result,result_info)=>new Response(JSON.stringify({success:true,result,...(result_info?{result_info}:{})}),{headers:{'content-type':'application/json'}});
   const page={page:1,count:1,total_count:1};
   const f=async(url,o)=>{
    calls.push([o.method,url]);assert.equal(o.redirect,'manual');
    if(url===root+'graphql'){
     assert.equal(o.method,'POST');assert.equal(o.headers.authorization,'Bearer '+inspectEnv.ZS_APP_PROD_ANALYTICS_TOKEN);
     const v=JSON.parse(o.body);assert.equal(v.variables.accountTag,account);
     if(v.query.includes('d1AnalyticsAdaptiveGroups')){
      analytics.push('d1');assert.equal(v.variables.day,day);
      return new Response(JSON.stringify({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:variant==='d1-missing'?[]:[{dimensions:{date:day},sum:{rowsRead:variant==='d1-high'?3450000:0,rowsWritten:0}}]}]}}}));
     }
     if(v.query.includes('workersInvocationsAdaptive')){
      analytics.push('worker');assert.equal(v.variables.start,day+'T00:00:00.000Z');assert.equal(v.variables.end,new Date(date).toISOString());
      return new Response(JSON.stringify({data:{viewer:{accounts:[{workersInvocationsAdaptive:variant==='worker-missing'?[]:[{sum:{requests:variant==='worker-high'?69000:0}}]}]}}}));
     }
     throw Error('unexpected GraphQL');
    }
    if(url===root+'zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal'){
     assert.equal(o.method,'GET');assert.equal(o.headers.authorization,'Bearer '+inspectEnv.ZS_APP_PROD_ZONE_READ_TOKEN);return ok([],{page:1,count:0,total_count:0,total_pages:0});
    }
    assert.ok(url.startsWith(accountRoot+'/'));assert.equal(o.headers.authorization,'Bearer '+inspectEnv.ZS_APP_PROD_BOOTSTRAP_TOKEN);
    const path=url.slice(accountRoot.length);
    if(o.method==='GET'){
     if(path==='/workers/workers?page=1&per_page=100')return ok([worker],page);
     if(path==='/pages/projects?page=1&per_page=10')return ok([],{page:1,count:0,total_count:0,total_pages:0,per_page:10});
     if(path==='/workers/workers/'+wid)return ok(worker);
     if(path==='/workers/subdomain')return ok({subdomain:spec.subdomain});
     if(path==='/d1/database?page=1&per_page=100')return ok([meta],page);
     if(path==='/d1/database/'+id)return ok(meta);
     if(path==='/workers/domains?service='+spec.worker||path==='/workers/scripts')return ok([]);
     if(path==='/workers/scripts/'+spec.worker+'/schedules')return ok({schedules:[]});
     if(path==='/workers/workers/'+wid+'/versions?page=1&per_page=100')return ok([],{page:1,count:0,total_count:0,per_page:100});
     throw Error('unexpected legacy or unapproved read');
    }
    assert.equal(o.method,'POST');assert.equal(path,'/d1/database/'+id+'/query');
    assert.deepEqual(analytics,['d1','worker']);
    const {batch}=JSON.parse(o.body);assert.ok(batch.every(x=>/^SELECT /.test(x.sql)&&!x.sql.includes('quota_probe')&&x.params.length===0));
    batches.push(batch);
    if(variant==='lost')throw Error('unknown read');
    return ok(batch.map(x=>({success:true,results:db.prepare(x.sql).all(...x.params),meta:{rows_read:1,rows_written:0}})));
   };
   const opts={env:inspectEnv,event,fetcher:f,clock:()=>date,proveMain:async()=>true,report:(e,v)=>events.push([e,v])};
   const run=()=>runInfrastructurePreflight(opts);
   if(variant==='ok'){
    assert.deepEqual(await run(),{state:'infrastructure-verified-only',revision,targetHash:targetCommitment({accountId:account,workerId:wid,databaseId:id}),deploymentAllowed:false});
    assert.deepEqual(analytics,['d1','worker']);assert.deepEqual(batches.map(b=>b.length),[1,59,8]);
    assert.ok(events.some(([e])=>e==='NEVER_DEPLOYED_SURFACE_VERIFIED'));assert.ok(events.some(([e,v])=>e==='VERIFIED'&&v.businessRows===0&&v.seedRows===31));
   }else{
    const code={'d1-missing':/NO_DATA/,'d1-high':/QUOTA/,'worker-missing':/WORKER_NO_DATA/,'worker-high':/WORKER_RESERVE/,schema:/SCHEMA_MISMATCH/,lost:/READ_UNAVAILABLE/}[variant];
    await assert.rejects(run(),code);
    assert.deepEqual(analytics,variant==='d1-high'?['d1']:['d1','worker']);
    if(variant==='d1-missing'){assert.ok(events.some(([e])=>e==='D1_ANALYTICS_NO_DATA'));assert.ok(events.some(([e])=>e==='WORKER_ANALYTICS_OBSERVED'));}
    assert.equal(batches.length,['schema','lost'].includes(variant)?1:0);
    assert.ok(!events.some(([e])=>e==='INFRASTRUCTURE_VERIFIED_ONLY'));
   }
   assert.ok(calls.every(([m])=>['GET','POST'].includes(m)));assert.equal(batches.flat().filter(x=>!x.sql.startsWith('SELECT ')).length,0);
   assert.ok(!calls.some(([,u])=>/\/workers\/scripts\/[^/]+\/(?:settings|secrets|subdomain)$/.test(u)));
  }finally{db.close()}
 };
 for(const variant of ['ok','d1-missing','d1-high','worker-missing','worker-high','schema','lost'])await runIntegrated(variant);
 console.log('Production infrastructure integrated regression: 7 scenarios, actual modules + SQLite, mock HTTP only PASS');
 const use=async(opts,fn)=>{const x=fixture(opts);try{await fn(x)}finally{x.db.close()}};
 await use({},async x=>{assert.equal((await run(env,'apply',x.opts)).state,'verified');assert.equal(x.writes(),1);assert.equal((await run(env,'inspect',x.opts)).state,'verified');assert.equal(x.writes(),1);await assert.rejects(()=>run(env,'apply',x.opts),/EXISTING_SCHEMA/);assert.equal(x.writes(),1)});
 await use({reorder:true},async x=>{assert.equal((await run(env,'apply',x.opts)).state,'verified');assert.equal(x.writes(),1)});
 await use({overBudget:true},async x=>{await assert.rejects(()=>run(env,'apply',x.opts),/RESERVATION_REACHED/);assert.equal(x.writes(),0)});
 await use({unknown:true},async x=>{await assert.rejects(()=>run(env,'apply',x.opts),/RESULT_UNKNOWN/);assert.equal(x.writes(),1);assert.equal((await run(env,'inspect',x.opts)).state,'verified');assert.equal(x.writes(),1)});
 for(const [cfg,code] of [[{quotaMissing:true},'QUOTA_UNAVAILABLE'],[{quotaHigh:true},'QUOTA_RESERVE'],[{wrongTarget:true},'TARGET'],[{existing:true},'EXISTING_SCHEMA'],[{stale:true},'STALE_PREFLIGHT']])await use(cfg,async x=>{await assert.rejects(()=>run(env,'apply',x.opts),new RegExp(code));assert.equal(x.writes(),0)});
 await use({},async x=>{assert.equal((await run(env,'inspect',x.opts)).state,'empty');assert.equal(x.writes(),0);for(const [k,v] of Object.entries({GITHUB_RUN_ATTEMPT:'2',ZS_APP_PROD_SCHEMA_APPROVAL:'wrong',ZS_APP_PROD_SCOPE_CONFIRMED:'false',ZS_APP_PROD_ACCOUNT_ID:'5817f07a73dbb56011012074ce1b11c5',GITHUB_REF:'refs/heads/other'}))await assert.rejects(()=>run({...env,[k]:v},'apply',x.opts),/PRODUCTION_SCHEMA_NO_GO/);assert.equal(x.writes(),0)});
 const probeSql='SELECT 1 AS quota_probe';
 const probes=x=>x.batches.flat().filter(b=>b.sql===probeSql).length;
 await use({quotaSequence:['missing','ok']},async x=>{assert.equal((await run(probeEnv,'probe-apply',x.opts)).state,'verified');assert.equal(probes(x),1);assert.deepEqual(x.batches[0],[{sql:probeSql,params:[]}]);assert.equal(x.quotaCalls(),2);assert.equal(x.writes(),1);assert.ok(x.events.findIndex(e=>e[0]==='PROBE_OK')<x.events.findIndex(e=>e[0]==='QUOTA'));assert.ok(x.events.findIndex(e=>e[0]==='QUOTA')<x.events.findIndex(e=>e[0]==='DDL_INTENT'))});
 await use({},async x=>{assert.equal((await run(probeEnv,'probe-apply',x.opts)).state,'verified');assert.equal(probes(x),0);assert.equal(x.quotaCalls(),1)});
 for(const [cfg,code,count,quotaCount] of [[{quotaSequence:['missing','missing']},'QUOTA_UNAVAILABLE',1,2],[{quotaSequence:['missing','high']},'QUOTA_RESERVE',1,2],[{quotaSequence:['denied']},'QUOTA_UNAVAILABLE',0,1],[{quotaMissing:true,existing:true},'EXISTING_SCHEMA',0,1],[{quotaMissing:true,wrongTarget:true},'TARGET',0,0],[{quotaMissing:true,stale:true},'STALE_PREFLIGHT',0,1],[{quotaMissing:true,probeFault:true},'PROBE_RESULT_UNKNOWN',1,1],[{quotaMissing:true,probeBadMetrics:true},'PROBE_METRICS_UNKNOWN',1,1]])await use(cfg,async x=>{await assert.rejects(()=>run(probeEnv,'probe-apply',x.opts),new RegExp(code));assert.equal(probes(x),count);assert.equal(x.quotaCalls(),quotaCount);assert.equal(x.writes(),0);assert.ok(!x.events.some(e=>e[0]==='DDL_INTENT'))});
 await use({quotaMissing:true},async x=>{await assert.rejects(()=>run(env,'apply',x.opts),/QUOTA_UNAVAILABLE/);assert.equal(x.batches.length,0);for(const [k,v] of Object.entries({GITHUB_RUN_NUMBER:'3',GITHUB_RUN_ATTEMPT:'2',ZS_APP_PROD_SCHEMA_APPROVAL:approval,ZS_APP_PROD_ANALYTICS_TOKEN:''}))await assert.rejects(()=>run({...probeEnv,[k]:v},'probe-apply',x.opts),/PRODUCTION_SCHEMA_NO_GO/);assert.equal(x.batches.length,0);assert.equal(x.quotaCalls(),1)});
 // Initialization inspection is read-only, uses the observed UUID and one schema read.
 await use({},async x=>{
  await run(env,'apply',x.opts);const before=x.batches.length;
  await assert.rejects(()=>run(env,'inspect',{...x.opts,expectedDatabaseId:'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'}),/TARGET/);
  assert.equal(x.batches.length,before);
  const calls=x.calls.length;
  await assert.rejects(()=>run(env,'apply',{...x.opts,expectedDatabaseId:id}),/INSPECT_TARGET_SCOPE/);
  await assert.rejects(()=>run(probeEnv,'probe-apply',{...x.opts,expectedDatabaseId:id}),/INSPECT_TARGET_SCOPE/);
  assert.equal(x.calls.length,calls);
  assert.deepEqual(await run(env,'inspect',{...x.opts,expectedDatabaseId:id}),{state:'verified',databaseId:id});
  assert.equal(x.batches.slice(before).flat().filter(b=>b.sql===schemaSql).length,1);
  assert.equal(x.batches.slice(before).flat().filter(b=>b.sql===probeSql).length,0);
  assert.equal(x.writes(),1);
 });
 // GEN35: pinned historical proof and a bounded empty-database inspection
 // plan. Mock GitHub/GraphQL and real SQLite only; no live NO_DATA bypass.
 {
  const e=require('../scripts/app-native-production-initialization-evidence.cjs');
  const proof={plan,target:e.targetHash,records:e.historical.map(h=>({
   run:{id:h.id,workflow_id:h.workflow,path:h.path,head_sha:h.sha,head_branch:'main',event:h.event,run_attempt:1,actor:{id:357278270},repository:{id:1459765623},head_repository:{id:1459765623},status:'completed',conclusion:'success'},
   jobs:{total_count:1,jobs:[{id:h.job,name:h.name,run_id:h.id,head_sha:h.sha,status:'completed',conclusion:'success',steps:[{name:h.step,status:'completed',conclusion:'success'}]}]}
  }))};
  assert.equal(plan.digest,e.schemaDigest,'current schema digest matches CP111 exactly');
  const v=e.verifyHistoricalEvidence(proof);
  assert.equal(v.historicalSchemaVerified,true);assert.equal(v.currentBusinessRowsVerified,false);assert.equal(v.accountQuotaVerified,false);assert.equal(v.deploymentAllowed,false);
  for(const change of [{target:'0'.repeat(64)},{plan:{...plan,digest:'0'.repeat(64)}},{records:[]},{records:[{...proof.records[0],run:{...proof.records[0].run,run_attempt:2}},proof.records[1]]},{records:[proof.records[0],{...proof.records[1],jobs:{total_count:0,jobs:[]}}]}])assert.throws(()=>e.verifyHistoricalEvidence({...proof,...change}),/PRODUCTION_INIT_EVIDENCE_NO_GO/);
  const db=new DatabaseSync(':memory:');try{
   db.exec('PRAGMA foreign_keys=ON');for(const q of plan.batch)db.prepare(q.sql).all(...q.params);
   const queries=e.boundedSchemaReadPlan(plan);assert.equal(queries[1].length,59);
   const snapshot=()=>queries.map(batch=>batch.map(q=>({success:true,results:db.prepare(q.sql).all(...q.params),meta:{rows_read:1,rows_written:0}})));
   const rows=snapshot();assert.equal(e.verifyBoundedSchemaRead(plan,rows).rowsRead,60);
   assert.ok(queries[1].filter(q=>q.sql.startsWith('SELECT 1 AS occupied')).length===51);
   const invoke=({response=rows,scope=async()=>true}={})=>{
    let calls=0;const inspect=e.createBoundedSchemaInspector({plan,assertScope:scope,clock:()=>date,readBatch:async q=>{assert.deepEqual(q,queries[calls]);return response[calls++]}});
    return {inspect,calls:()=>calls};
   };
   const ok=invoke();assert.equal((await ok.inspect()).rowsRead,60);assert.equal(ok.calls(),2);await assert.rejects(()=>ok.inspect(),/READ_REPEAT_NO_RETRY/);
   const malformed=structuredClone(rows);malformed[0][0].results.pop();
   const bad=invoke({response:malformed});await assert.rejects(()=>bad.inspect(),/SCHEMA_CHANGED/);assert.equal(bad.calls(),1);
   const missing=structuredClone(rows);delete missing[0][0].meta.rows_read;
   const noMeta=invoke({response:missing});await assert.rejects(()=>noMeta.inspect(),/READ_METRICS/);assert.equal(noMeta.calls(),1);
   const margin=structuredClone(rows);margin[0][0].meta.rows_read=1025;
   const tooHigh=invoke({response:margin});await assert.rejects(()=>tooHigh.inspect(),/READ_BUDGET/);assert.equal(tooHigh.calls(),1);
   let scopeCalls=0;const stopped=invoke({scope:async()=>++scopeCalls===1});await assert.rejects(()=>stopped.inspect(),/READ_SCOPE/);assert.equal(stopped.calls(),1);
   const changed=structuredClone(rows);changed[1][0].results.push({unexpected:1});assert.throws(()=>e.verifyBoundedSchemaRead(plan,changed),/ROW_CHANGED/);
   const lost=structuredClone(rows);delete lost[1][0].meta.rows_read;assert.throws(()=>e.verifyBoundedSchemaRead(plan,lost),/READ_METRICS/);
   const over=structuredClone(rows);over[0][0].meta.rows_read=2049;assert.throws(()=>e.verifyBoundedSchemaRead(plan,over),/READ_BUDGET/);
   db.exec('CREATE TABLE unexpected_table(x)');assert.throws(()=>e.verifyBoundedSchemaRead(plan,snapshot()),/SCHEMA_CHANGED/);
  }finally{db.close()}
  const day=new Date(date).toISOString().slice(0,10),d1group={dimensions:{date:day},sum:{rowsRead:0,rowsWritten:0}},workerGroup={sum:{requests:0}};
  async function quota(d,w){
   let calls=0;const result=await e.collectInitialQuotaEvidence({account:env.ZS_APP_PROD_ACCOUNT_ID,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,clock:()=>date,fetcher:async(url,o)=>{
    assert.equal(url,'https://api.cloudflare.com/client/v4/graphql');assert.equal(o.method,'POST');
    const q=JSON.parse(o.body).query;calls++;
    const group=q.includes('d1AnalyticsAdaptiveGroups')?'d1AnalyticsAdaptiveGroups':'workersInvocationsAdaptive';
    const value=group==='d1AnalyticsAdaptiveGroups'?d:w;
    return value==='403'?new Response('',{status:403}):Response.json({data:{viewer:{accounts:[{[group]:value}]}}});
   }});assert.equal(calls,2);return result;
  }
  for(const [d,w] of [[[],[]],[[d1group],[]],[[],[workerGroup]],[[d1group],[workerGroup]]]){
   const q=await quota(d,w);assert.equal(q.d1.state,d.length?'observed':'NO_DATA');assert.equal(q.worker.state,w.length?'observed':'NO_DATA');assert.equal(q.accountQuotaVerified,!!(d.length&&w.length));assert.equal(q.deploymentAllowed,false);
   if(!d.length)assert.equal(Object.hasOwn(q.d1,'rowsRead'),false);
   if(!w.length)assert.equal(Object.hasOwn(q.worker,'requests'),false);
  }
  for(const [d,w] of [['403',[]],[[],'403'],[[{...d1group,sum:{rowsRead:3499999,rowsWritten:0}}],[]],[[],[{sum:{requests:69999}}]],[null,[]]])await assert.rejects(()=>quota(d,w),/NO_GO|PREFLIGHT/);
  // The real adapter refuses arbitrary targets even with a valid-looking
  // run and fabricated success callbacks. Production identifiers are never
  // embedded as fixtures to force the positive path.
  const fixtureEnv={...env,GITHUB_SHA:'a'.repeat(40),ZS_APP_PROD_EXPECTED_SHA:'a'.repeat(40),GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_INITIALIZATION_APPROVAL:'production-initialization-read-evidence',GITHUB_TOKEN:'t'.repeat(48),ZS_APP_PROD_ANALYTICS_TOKEN:'t'.repeat(48)};
  let unapprovedCalls=0;const never=async()=>{unapprovedCalls++;throw Error('unexpected external call')};
  assert.throws(()=>e.createInitialReadEvidence({env:fixtureEnv,target:{accountId:fixtureEnv.ZS_APP_PROD_ACCOUNT_ID,workerId:'c'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'},plan,guard:{verifyInitialRead:never},fetcher:never,githubFetcher:never,proveMain:never,readSurface:never,clock:()=>date}),/INITIAL_SCOPE/);
  assert.equal(unapprovedCalls,0);
  // Mock only the private target commitment, never actual production IDs
  // or a live permit. Exercise the real exact-path read adapter with SQLite
  // and the same historical/GraphQL response shapes used above.
  const execution=require('../scripts/app-native-production-initialization-execution.cjs');
  const originalCommitment=execution.targetCommitment;
  const fixtureTarget={accountId:fixtureEnv.ZS_APP_PROD_ACCOUNT_ID,workerId:'c'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'};
  const fixtureDb=new DatabaseSync(':memory:');
  try{
   fixtureDb.exec('PRAGMA foreign_keys=ON');for(const q of plan.batch)fixtureDb.prepare(q.sql).all(...q.params);
   execution.targetCommitment=t=>JSON.stringify(t)===JSON.stringify(fixtureTarget)?e.targetHash:originalCommitment(t);
   const invoke=({bad='',bothObserved=false}={})=>{
    const calls=[];let scopeCount=0,sqlCount=0,surfaceCount=0;
    const inspect=e.createInitialReadEvidence({env:fixtureEnv,target:fixtureTarget,plan,clock:()=>date,
     proveMain:async rev=>rev===fixtureEnv.GITHUB_SHA,
     guard:{verifyInitialRead:async scope=>{assert.equal(scope.operation,'initial-read-evidence');assert.deepEqual(scope.target,fixtureTarget);scopeCount++;return bad!=='scope'||scopeCount<3}},
     readSurface:async()=>{calls.push('surface');surfaceCount++;return {...fixtureTarget,evidence:'never-deployed-version-inventory',empty:true,publicEnabled:bad==='surface'||bad==='postsurface'&&surfaceCount>1,previewEnabled:false,routesEmpty:true,cronEmpty:true}},
     githubFetcher:async(url,o)=>{assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');
      const i=e.historical.findIndex(h=>url.endsWith('/actions/runs/'+h.id)||url.endsWith('/actions/runs/'+h.id+'/jobs?per_page=100'));
      assert.ok(i>=0);calls.push('history');const record=proof.records[i],jobs=url.endsWith('/jobs?per_page=100');
      return Response.json(bad==='history'?{}:jobs?record.jobs:record.run);
     },
     fetcher:async(url,o)=>{assert.equal(o.redirect,'manual');const root='https://api.cloudflare.com/client/v4/accounts/'+fixtureTarget.accountId;
      if(url===root+'/pages/projects?page=1&per_page=10'){assert.equal(o.method,'GET');calls.push('pages');return Response.json({success:true,result:bad==='pages'?[{name:'fixture'}]:[],result_info:{page:1,count:0,total_count:0,total_pages:1,per_page:10}})}
      if(url==='https://api.cloudflare.com/client/v4/graphql'){assert.equal(o.method,'POST');calls.push('analytics');const query=JSON.parse(o.body).query,group=query.includes('d1AnalyticsAdaptiveGroups')?'d1AnalyticsAdaptiveGroups':'workersInvocationsAdaptive';
       return bad==='analytics'?new Response('',{status:403}):Response.json({data:{viewer:{accounts:[{[group]:bothObserved?[group==='d1AnalyticsAdaptiveGroups'?d1group:workerGroup]:[]}]}}});
      }
      assert.equal(url,root+'/d1/database/'+fixtureTarget.databaseId+'/query');assert.equal(o.method,'POST');calls.push('sql');const body=JSON.parse(o.body),qs=e.boundedSchemaReadPlan(plan);assert.deepEqual(body.batch,qs[sqlCount++]);
      if(bad==='lost')throw Error('lost');
      return Response.json({success:true,result:body.batch.map(q=>({success:true,results:fixtureDb.prepare(q.sql).all(...q.params),meta:{rows_read:1,rows_written:bad==='metrics'?1:0}}))});
     }});
    return {inspect,calls};
   };
   const good=invoke();const out=await good.inspect();assert.equal(out.state,'initial-only-read-evidence');assert.equal(out.rowsRead,60);assert.equal(out.rowsWritten,0);assert.equal(out.accountQuotaVerified,false);assert.equal(out.deploymentAllowed,false);assert.deepEqual(good.calls,['surface','pages','analytics','analytics','history','history','history','history','sql','sql','surface']);await assert.rejects(()=>good.inspect(),/INITIAL_REPEAT_NO_RETRY/);
   for(const [bad,expectedReads] of [['surface',0],['pages',0],['analytics',0],['history',0],['scope',1],['lost',1],['metrics',1],['postsurface',2]]){
    const test=invoke({bad});await assert.rejects(()=>test.inspect(),/NO_GO|PREFLIGHT/);assert.equal(test.calls.filter(x=>x==='sql').length,expectedReads,bad);
    await assert.rejects(()=>test.inspect(),/INITIAL_REPEAT_NO_RETRY/);
   }
   const normal=invoke({bothObserved:true});await assert.rejects(()=>normal.inspect(),/NORMAL_QUOTA_REQUIRED/);assert.equal(normal.calls.filter(x=>x==='sql').length,0);
  }finally{execution.targetCommitment=originalCommitment;fixtureDb.close()}
  console.log('Production initial-only evidence: exact historical runs/schema digest, bounded SQLite row inspection, typed NO_DATA vs observed reserve, no deployment permit PASS');
 }
 console.log('Production D1 schema: actual SQLite replay and rollback, closed target, quota, one-shot probe, result-unknown recovery and no replay PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
