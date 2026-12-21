'use strict';
const assert=require('node:assert/strict');
const {productionReceiptSchemaPlan}=require('../scripts/app-native-production-receipt-schema.cjs');
const {scopeFor,snapshotPlan,createSequence,verifySnapshot,execute,authorize,dispatchSql,readBudget,sealRecoveryPoint,openRecoveryPoint}=require('../scripts/app-native-production-receipt-schema-execution.cjs');
const p=productionReceiptSchemaPlan(),snapshot=snapshotPlan(),now=Date.parse('2026-12-12T09:00:00Z');
const good={day:'2026-12-12',observedAt:new Date(now).toISOString(),rowsRead:100,rowsWritten:10,withinReserve:true};
const data=after=>({success:true,result:[{success:true,results:after?p.objects:p.before,meta:{rows_read:480,rows_written:0}},...snapshot.tables.map(t=>({success:true,results:t.name==='app_setup_state'?[{v:JSON.stringify(t.columns.map(()=>['text','AA']))}]:[],meta:{rows_read:2,rows_written:0}}))]});
const ack=()=>({success:true,result:p.batch.map((_,i)=>({success:true,results:i===0||i===17?[{authorized:1}]:[],meta:{rows_read:1,rows_written:0}}))});
const point1='00000085-0000024c-00004c6d-8e61117bf38d7adb71b934ebbf891683',point2='00000085-0000024c-00004c6e-9e61117bf38d7adb71b934ebbf891684',testSeed='s'.repeat(48),testScope=scopeFor('a'.repeat(40),99),testRun=12345678;
function fixture(change={}){
 let calls=[],reads=0,writes=0,bookmarks=0;
 const f={
  observe:async()=>{calls.push('observe');return {verified:true,version:13}},
  probe:async()=>{calls.push('probe');return true},
  measure:async()=>{calls.push('measure');return good},
  read:async()=>{calls.push('read');return data(++reads===2)},
  bookmark:async(...args)=>{assert.equal(args.length,0);calls.push('bookmark');return ++bookmarks<=2?point1:point2},
  protect:(point,proof)=>sealRecoveryPoint(testSeed,testScope,testRun,point,proof),
  authorize:async()=>{calls.push('auth');return true},
  fresh:async()=>{calls.push('fresh');return {name:'global',at:now,remaining:1000,seconds:20}},
  write:async (batch,pre,mark)=>{calls.push('write');assert.equal(batch,p.batch);mark();writes++;return ack()},
  bracket:async()=>{calls.push('bracket');return true},
  clock:()=>now,report:()=>true
 };
 const seq=createSequence({...f,...change});return {seq,calls,writes:()=>writes};
}
// Test-only exact mapping for fictional IDs. The real authorizer, sequence,
// REST limits, quota, SQL transport, and signed GAS client remain intact.
// No actual credentials, repository API, Cloudflare or GAS network access.
async function transportRegression(mode='receipt'){
 const entryMode=mode==='entry',lockMode=mode==='lock',parkingMode=mode==='parking',scheduleMode=lockMode||parkingMode;
 const api=require('../scripts/app-native-production-receipt-schema-execution.cjs'),executor=parkingMode?api.parking:lockMode?api.lock:entryMode?api.entry:api;
 const p=parkingMode?require('../scripts/app-native-production-parking-schema.cjs').parkingSchemaPlan():lockMode?require('../scripts/app-native-production-participation-lock-schema.cjs').participationLockPlan():entryMode?require('../scripts/app-native-production-entry-schema.cjs').productionEntrySchemaPlan():productionReceiptSchemaPlan(),snapshot=executor.snapshotPlan();
 const data=after=>({success:true,result:[{success:true,results:after?p.objects:p.before,meta:{rows_read:480,rows_written:0}},...snapshot.tables.map(t=>({success:true,results:t.name==='app_setup_state'||entryMode&&['app_entry_friendship','app_smash_ticket_journal'].includes(t.name)?[{v:JSON.stringify(t.columns.map(()=>['text','AA']))}]:[],meta:{rows_read:2,rows_written:0}})),...(scheduleMode&&after?[{success:true,results:[{default_off:1}],meta:{rows_read:2,rows_written:0}}]:[])]});
 const ack=()=>({success:true,result:p.batch.map((_,i)=>({success:true,results:i===0||i===p.batch.length-1?[{authorized:1}]:[],meta:{rows_read:1,rows_written:0}}))});
 const {createHmac}=require('node:crypto');
 const originalFetch=global.fetch,base='../scripts/',entry=require.resolve(base+'app-native-production-receipt-schema-execution.cjs'),previous=require.cache[entry];
 const v=require(base+'app-native-production-version-reset.cjs'),init=require(base+'app-native-production-initialization-execution.cjs'),pkg=require(base+'app-native-production-initialization-package.cjs'),prot=require(base+'app-native-production-protected.cjs'),{spec}=require(base+'app-native-production-target.cjs'),{pins:apac}=require(base+'app-native-production-release-surface.cjs'),{receiptKey}=require(base+'app-native-production-receipt.cjs');
 const rev='a'.repeat(40),account='b'.repeat(32),worker='c'.repeat(32),version='11111111-2222-3333-4444-555555555555',deployment='22222222-3333-4444-5555-666666666666',receiptId='fixture_'.repeat(6),seed='s'.repeat(48),token='t'.repeat(32);
 const repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',workflow='.github/workflows/app-native-production-last-access-schema.yml',scope=executor.scopeFor(rev,99),gasUrl='https://script.google.com/macros/s/'+receiptId+'/exec';
 const saved=[v.versionHash,init.targetCommitment,pkg.deploymentCommitment,prot.digest];
 try{
  v.versionHash=x=>x===version?scope.activeVersionHash:saved[0](x);
  init.targetCommitment=x=>x.accountId===account&&x.workerId===worker&&x.databaseId===apac.sourceDb?scope.targetHash:saved[1](x);
  pkg.deploymentCommitment=x=>x===deployment?scope.activeDeploymentHash:saved[2](x);
  prot.digest=(k,x)=>k==='receiptDeploymentIds'&&x===receiptId?'ae007da9b6e5fa1f25b384b851f4d330e47707e657866f6361e6b0e4f7da7433':saved[3](k,x);
  delete require.cache[entry];
  const loaded=require(entry),real=parkingMode?loaded.parking:lockMode?loaded.lock:entryMode?loaded.entry:loaded;
  const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:'1459765623',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:parkingMode?'prepare_parking_schema':lockMode?'prepare_participation_lock_schema':entryMode?'prepare_entry_schema':'repair_receipt_schema',GITHUB_ACTOR_ID:'357278270',GITHUB_ACTOR:owner,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_WORKFLOW_SHA:rev,GITHUB_SHA:rev,ZS_APP_PROD_EXPECTED_SHA:rev,GITHUB_RUN_ID:'12345678',GITHUB_RUN_NUMBER:'99',ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true',GITHUB_TOKEN:'g'.repeat(32),ZS_APP_PROD_ACCOUNT_ID:account,ZS_APP_PROD_BOOTSTRAP_TOKEN:token,ZS_APP_PROD_ZONE_READ_TOKEN:'z'.repeat(32),ZS_APP_PROD_ANALYTICS_TOKEN:'q'.repeat(32),ZS_APP_PROD_KEY_SEED:seed};
  const event={repository:{id:1459765623},sender:{id:357278270,login:owner},inputs:{permit_record:'101',expected_sha:rev,receipt_schema_recovery:entryMode||scheduleMode?'false':'true',...(scheduleMode?{participation_lock_schema:lockMode?'true':'false',parking_schema_prepare:parkingMode?'true':'false'}:{}),entry_schema_prepare:entryMode?'true':'false',initial_friendship:'false'},ref:'main'};
  const binding={APP_NATIVE_SETUP_ENABLED:'false',ZS_APP_PRODUCTION_RELEASE_ENABLED:'true',ZS_APP_PRODUCTION_REVISION:scope.activeRevision,APP_NATIVE_FINANCE_RECOVERY_ENABLED:'true',ZS_APP_STAGE_RECEIPT_ENABLED:'true',APP_NATIVE_RECEIPT_MANAGEMENT_ENABLED:'true',APP_NATIVE_RECEIPT_RECOVERY_V2:'true',APP_NATIVE_RECEIPT_LEGACY_CLOSE_ENABLED:'true',APP_NATIVE_RECEIPT_OPTIONAL_ENABLED:'true',APP_NATIVE_RECEIPT_GAS_URL:gasUrl,...(entryMode?{APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED:'true'}:{})};
  const bindings=[{name:'APP_NATIVE_BFF_DB',type:'d1',id:apac.database},{name:'APP_NATIVE_RECEIPT_GAS_KEY',type:'secret_text'},...Object.entries(binding).map(([name,text])=>({name,type:'plain_text',text}))];
  const w={id:worker,name:spec.worker,subdomain:{enabled:true,previews_enabled:false},observability:{enabled:false},logpush:false};
  const created=new Date(now-60000).toISOString(),run={id:12345678,workflow_id:scope.workflowId,run_number:99,run_attempt:1,head_sha:rev,head_branch:'main',event:'workflow_dispatch',path:workflow,status:'in_progress',conclusion:null,actor:{id:357278270},triggering_actor:{id:357278270},repository:{id:1459765623},head_repository:{id:1459765623},created_at:new Date(now-1000).toISOString()};
  const envelope=result=>({success:true,errors:[],result});
  const list=result=>({...envelope(result),result_info:{page:1,count:result.length,total_count:result.length,total_pages:1}});
  const response=(body,{remaining=1000,missing=false,status=200}={})=>new Response(JSON.stringify(body),{status,headers:missing?{}:{ratelimit:'"global";r='+remaining+';t=30','ratelimit-policy':'"global";q=1200;w=300'}});
  for(const fault of (scheduleMode?['none','ack-lost','post-read-lost','bookmark-mismatch','evidence-write-failed']:['none','pre-rate-missing','post-rate-missing','permit-expired','ddl-rate-70','ack-lost','post-read-lost','ack-over-budget','bookmark-mismatch','pre-rate-stale','historical-different','post-bookmark-drift','evidence-write-failed'])){
   let stamp=now,sqlReads=0,ddl=0,workerReads=0,gas=0,authChecks=0,bookmarks=0,historicalCalls=0,reportRows=[];
   const validUntil=new Date(now+(fault==='permit-expired'?1000:120000)).toISOString();
   const rec=(id,body)=>({id,issue_url:'https://api.github.com/repos/'+repo+'/issues/'+(parkingMode?1172:lockMode?1154:entryMode?731:1094),author_association:'OWNER',user:{id:357278270,login:owner,type:'User'},created_at:created,updated_at:created,body:JSON.stringify(body)});
   const github=async(url,o)=>{
    assert.equal(o.method,'GET');assert.ok(url.startsWith('https://api.github.com/repos/'+repo+'/'));
    if(url.endsWith('/issues/comments/101')){authChecks++;return response(rec(101,{kind:parkingMode?'zs-prod-1172-parking-schema-permit-v1':lockMode?'zs-prod-1154-participation-lock-schema-permit-v1':entryMode?'zs-prod-entry-schema-permit-v1':'zs-prod-receipt-schema-permit-v1',approvalRecord:102,...scope,validUntil}))}
    if(url.endsWith('/issues/comments/102'))return response(rec(102,{kind:parkingMode?'zs-prod-1172-parking-schema-approval-v1':lockMode?'zs-prod-1154-participation-lock-schema-approval-v1':entryMode?'zs-prod-entry-schema-approval-v1':'zs-prod-receipt-schema-approval-v1',...scope}));
    if(url.endsWith('/actions/runs/12345678'))return response(run);
    throw Error('unexpected GitHub route');
   };
   global.fetch=async(url,o)=>{
    assert.equal(url,gasUrl);assert.equal(o.method,'POST');gas++;
    const req=JSON.parse(o.body),body=JSON.parse(req.body),key=receiptKey(seed);
    const mac=(d,b)=>createHmac('sha256',key).update(d+'\n'+b).digest('hex');
    assert.equal(req.mac,mac('zs-receipt-request-v1',req.body));
    const payload={probe:{ready:true,storage:'approved-receipt-folder',revision:'receipt-management-v3',trashSupported:true},'probe-v2':{ready:true,protocol:2},'probe-close':{ready:true,protocol:1,permanentFence:true}}[body.action];
    assert.ok(payload);if(fault==='permit-expired'&&gas===3)stamp+=2000;
    const reply=JSON.stringify({v:1,nonce:body.nonce,action:body.action,ok:true,data:payload});
    return response({body:reply,mac:mac('zs-receipt-response-v1',reply)});
   };
   const root='https://api.cloudflare.com/client/v4/',prefix=root+'accounts/'+account+'/',sp='workers/scripts/'+spec.worker,wl='workers/workers?page=1&per_page=100',sqlUrl='d1/database/'+apac.database+'/query',bm='d1/database/'+apac.database+'/time_travel/bookmark';
   const cf=async(url,o)=>{
    if(url===root+'graphql'){assert.equal(o.method,'POST');return response({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:[{dimensions:{date:'2026-12-12'},sum:{rowsRead:100,rowsWritten:10}}]}]}}})}
    assert.ok(url.startsWith(prefix));const route=url.slice(prefix.length);
    if(route===wl){workerReads++;const missing=fault==='pre-rate-missing'&&workerReads===2||fault==='post-rate-missing'&&ddl===1&&workerReads===6;
     const res=response(list([w]),{missing,remaining:fault==='ddl-rate-70'&&workerReads===4?70:1000});
     if(fault==='pre-rate-stale'&&workerReads===2){const original=res.json.bind(res);res.json=async()=>{stamp+=501;return original()}}
     return res}
    if(route==='d1/database?page=1&per_page=100')return response(list([{name:spec.database,uuid:apac.sourceDb},{name:spec.database+'-apac',uuid:apac.database}]));
    if(route==='workers/workers/'+worker+'/versions?page=1&per_page=100')return response(list(Array.from({length:parkingMode?21:lockMode?18:12},(_,i)=>({number:i+2,id:i===(parkingMode?20:lockMode?17:11)?version:'00000000-0000-0000-0000-'+String(i).padStart(12,'0')}))));
    if(route===sp+'/deployments?page=1&per_page=100')return response(envelope({deployments:[{id:deployment,versions:[{version_id:version,percentage:100}]},...Array.from({length:parkingMode?19:lockMode?16:10},()=>({}))]}));
    if(route===sp+'/versions/'+version)return response(envelope({id:version,number:parkingMode?22:lockMode?19:13,resources:{bindings}}));
    if(route===sp+'/settings')return response(envelope({bindings}));
    if(route===sp+'/subdomain')return response(envelope(w.subdomain));
    if(entryMode&&route===sp+'/schedules')return response(envelope({schedules:[{cron:'0 15 * * *'},{cron:'0-9 3 * * *'}]}));
    if(route.startsWith(bm+'?timestamp=')){historicalCalls++;return response(envelope({bookmark:fault==='historical-different'?'c'.repeat(32):point1}))}
    if(route===bm){assert.equal(o.method,'GET');bookmarks++;return response(envelope({bookmark:fault==='bookmark-mismatch'&&bookmarks===2||fault==='post-bookmark-drift'&&bookmarks===3?'c'.repeat(32):ddl?point2:point1}))}
    if(route===sqlUrl){
     assert.equal(o.method,'POST');assert.equal(o.headers.authorization,'Bearer '+token);const body=JSON.parse(o.body);
     if(JSON.stringify(body.batch)===JSON.stringify(p.batch)){ddl++;assert.equal(ddl,1);if(fault==='ack-lost')throw Error('synthetic disconnect');const a=ack();if(fault==='ack-over-budget')a.result[0].meta.rows_read=48500;return response(a)}
     assert.deepEqual(body.batch,executor.snapshotPlan(ddl===1).batch);sqlReads++;if(fault==='post-read-lost'&&sqlReads===2)throw Error('synthetic disconnect');return response(data(ddl===1));
    }
    throw Error('unexpected CF route '+route);
   };
   if((entryMode||scheduleMode)&&fault==='none'){
    await assert.rejects(loaded.authorize({env,event,proveMain:async()=>true,fetcher:github,clock:()=>stamp}),/AUTH/);
    await assert.rejects(real.authorize({env,event:{...event,inputs:{...event.inputs,receipt_schema_recovery:'true'}},proveMain:async()=>true,fetcher:github,clock:()=>stamp}),/AUTH/);
   }
   const auth=await real.authorize({env,event,proveMain:async x=>x===rev,fetcher:github,clock:()=>stamp});
   if((entryMode||scheduleMode)&&fault==='none')await assert.rejects(loaded.execute({env,auth,fetcher:cf,clock:()=>stamp}),/AUTH/);
   const runExec=()=>real.execute({env,auth,fetcher:cf,clock:()=>stamp,report:(n,d)=>{reportRows.push([n,d]);return !(n==='RECOVERY_POINT_VERIFIED'&&fault==='evidence-write-failed')}});
   if(['none','historical-different'].includes(fault)){const result=await runExec();assert.equal(result.state,parkingMode?'parking-schema-verified':lockMode?'participation-lock-schema-verified':entryMode?'entry-schema-verified':'receipt-schema-verified');if(entryMode){assert.equal(result.tables,87);assert.equal(result.objectsAfter,253);assert.equal(result.friendshipAndTicketJournalPreserved,true);assert.equal(result.publicationAllowed,false);}assert.equal(sqlReads,2);assert.equal(ddl,1);assert.equal(authChecks,5);assert.equal(bookmarks,4);assert.equal(historicalCalls,0);const proof=reportRows.find(x=>x[0]==='RECOVERY_POINT_VERIFIED')[1];assert.equal(real.openRecoveryPoint(seed,proof.recovery.context,proof.recovery.capsule),point1);if(entryMode)assert.throws(()=>loaded.openRecoveryPoint(seed,proof.recovery.context,proof.recovery.capsule),/RECOVERY_/);assert.ok(!JSON.stringify(proof).includes(point1))}
   else{await assert.rejects(runExec());const post=['post-rate-missing','ack-lost','post-read-lost','ack-over-budget','post-bookmark-drift'].includes(fault);assert.equal(ddl,post?1:0,fault);assert.equal(sqlReads,['pre-rate-missing','permit-expired','pre-rate-stale'].includes(fault)?0:['post-read-lost','post-bookmark-drift'].includes(fault)?2:1,fault);const stop=reportRows.find(x=>x[0]==='STOP');assert.equal(stop[1].state==='not-sent',!post,fault)}
   assert.equal(gas,scheduleMode?0:3);await assert.rejects(runExec());assert.equal(ddl,['none','historical-different','post-rate-missing','ack-lost','post-read-lost','ack-over-budget','post-bookmark-drift'].includes(fault)?1:0);
  }
 }finally{global.fetch=originalFetch;[v.versionHash,init.targetCommitment,pkg.deploymentCommitment,prot.digest]=saved;require.cache[entry]=previous}
 console.log((parkingMode?'Production parking schema':lockMode?'Production participation-lock schema':entryMode?'Production entry schema':'Production receipt schema')+' actual authorization/transport synthetic regression, no real network PASS');
}

(async()=>{
 assert.equal(scopeFor('a'.repeat(40),99).planDigest,p.digest);
 assert.equal(snapshot.tables.length,3);assert.equal(verifySnapshot(data(false)).catalogDigest,p.beforeDigest);
 const ok=fixture(),v=await ok.seq();assert.equal(v.state,'receipt-schema-verified');assert.equal(v.accountingAuditPreserved,true);assert.equal(v.ddlBatches,1);assert.equal(ok.writes(),1);
 assert.deepEqual(ok.calls,['observe','probe','measure','bookmark','read','observe','bookmark','auth','fresh','write','bracket','bookmark','read','bookmark','observe','auth']);
 await assert.rejects(ok.seq(),/REPEAT/);assert.equal(ok.writes(),1);
 for(const change of [
  {observe:async()=>({verified:false})},{probe:async()=>false},{measure:async()=>({...good,rowsRead:3499999})},
  {read:async()=>data(true)},{bookmark:async()=>null},{authorize:async()=>false},
  {fresh:async()=>({at:now-1000,seconds:20})},
  {bookmark:(()=>{let i=0;return async()=>++i===1?point1:point2})()}
 ]){const x=fixture(change);await assert.rejects(x.seq());assert.equal(x.writes(),0);await assert.rejects(x.seq(),/REPEAT/)}
 for(const change of [
  {write:async(b,p,mark)=>{mark();throw Error('timeout')}},
  {write:async(b,p,mark)=>{mark();return {success:true,result:[]}}},
  {bracket:async()=>false},
  {read:(()=>{let i=0;return async()=>{const x=data(++i===2);if(i===2)x.result[1].results.push({v:'[]'});return x}})()},
  {observe:(()=>{let i=0;return async()=>({verified:true,version:++i===3?14:13})})()}
 ]){const x=fixture(change);await assert.rejects(x.seq(),/RESULT_UNKNOWN_NO_RETRY/);await assert.rejects(x.seq(),/REPEAT/)}
 // M1: preserve the complete post-read allowance before DDL.
 const budget=readBudget(verifySnapshot(data(false)));
 assert.ok(budget.post>=7000&&budget.ddl+budget.post+verifySnapshot(data(false)).rowsRead===49000);
 const excessive=fixture({write:async(b,p,mark)=>{mark();const a=ack();a.result[0].meta.rows_read=48500;return a}});
 await assert.rejects(excessive.seq(),/RESULT_UNKNOWN_NO_RETRY/);assert.equal(excessive.calls.filter(c=>c==='read').length,1);
 const beforeTooLarge=fixture({read:async()=>{const a=data(false);a.result[1].meta.rows_read=48000;return a}});
 await assert.rejects(beforeTooLarge.seq(),/READ_BUDGET/);assert.equal(beforeTooLarge.writes(),0);
 // M2: a pre-dispatch rejection must NOT be misclassified as unknown.
 const notSent=fixture({write:async()=>{throw Error('PRECHECK')}});
 await assert.rejects(notSent.seq(),/PRECHECK/);await assert.rejects(notSent.seq(),/REPEAT/);
 const reserve70=fixture({fresh:async()=>({name:'global',at:now,remaining:70,seconds:20})});
 await assert.rejects(reserve70.seq(),/REST_RESERVE/);assert.equal(reserve70.writes(),0);
 // M3: exact current point is encrypted, authenticated and written before
 // intent. Historical timestamp identifiers are not used as equality evidence.
 let evidence=[];
 const saved=fixture({report:(n,d)=>{evidence.push([n,d]);return true}});
 await saved.seq();
 const proof=evidence.find(x=>x[0]==='RECOVERY_POINT_VERIFIED');
 assert.equal(proof[1].dataDigest,verifySnapshot(data(false)).dataDigest);assert.equal(proof[1].catalogDigest,p.beforeDigest);
 assert.deepEqual(proof[1].counts,verifySnapshot(data(false)).counts);assert.ok(evidence.indexOf(proof)<evidence.findIndex(x=>x[0]==='DDL_INTENT'));assert.ok(!JSON.stringify(proof).includes(point1));
 const {context,capsule}=proof[1].recovery;
 assert.equal(openRecoveryPoint(testSeed,context,capsule),point1);
 assert.equal(context.capturedAt,new Date(now).toISOString());
 assert.equal(context.scope.planDigest,p.digest);
 assert.equal(context.runId,testRun);
 assert.notEqual(sealRecoveryPoint(testSeed,testScope,testRun,point1,proof[1]).capsule,capsule);
 const tampered=capsule.slice(0,-1)+(capsule.endsWith('0')?'1':'0');
 for(const [key,ctx,cap] of [
  ['z'.repeat(48),context,capsule],[testSeed,context,tampered],
  [testSeed,{...context,runId:testRun+1},capsule],
  [testSeed,{...context,scope:scopeFor('b'.repeat(40),99)},capsule],
  [testSeed,{...context,scope:{...context.scope,database:'wrong'}},capsule],
  [testSeed,{...context,capturedAt:new Date(now+1000).toISOString()},capsule],
  [testSeed,{...context,bookmarkDigest:'0'.repeat(64)},capsule],
  [testSeed,{...context,dataDigest:'1'.repeat(64)},capsule],
  [testSeed,{...context,counts:[0,0,0]},capsule]
 ])assert.throws(()=>openRecoveryPoint(key,ctx,cap),/RECOVERY_/);
 for(const change of [
  {protect:()=>{throw Error('seal failed')}},
  {report:(n)=>n!=='RECOVERY_POINT_VERIFIED'},
  {report:async n=>{if(n==='RECOVERY_POINT_VERIFIED')throw Error('stdout failed');return true}}
 ]){const failed=fixture(change);await assert.rejects(failed.seq());assert.equal(failed.writes(),0);await assert.rejects(failed.seq(),/REPEAT/)}
 // H1/H2: same final gate used by both read and DDL transport. Count actual
 // fetch invocations, including expiry between reserve and dispatch.
 for(const phase of ['before','after','ddl']){
  let physical=0,marked=0,stamp=now,valid=true;
  const gate={sample:{name:'global',at:now,remaining:1000,seconds:20},clock:()=>stamp,assertLocal:()=>{if(!valid)throw Error('EXPIRED')},reserve:()=>{},room:()=>{},dispatch:()=>{marked++},fetcher:()=>{physical++;return phase}};
  for(const patch of [{sample:null},{sample:{...gate.sample,at:now-501}},{sample:{...gate.sample,remaining:70}},{assertLocal:()=>{throw Error('EXPIRED')}},{reserve:()=>{valid=false}},{reserve:()=>{stamp=now+501}},{room:()=>{throw Error('QUOTA')}}]){
   valid=true;stamp=now;assert.throws(()=>dispatchSql({...gate,...patch}));assert.equal(physical,0);assert.equal(marked,0);
  }
  valid=true;stamp=now;assert.equal(dispatchSql(gate),phase);assert.equal(physical,1);assert.equal(marked,1);
 }
 await assert.rejects(execute({env:{},auth:{}}),/AUTH/);
 await assert.rejects(authorize({env:{},event:{}}),/AUTH/);
 await transportRegression();
 await transportRegression('entry');
 await transportRegression('lock');
 await transportRegression('parking');
 console.log('Production receipt schema #1094 fixed sequence: one batch, exact pre/post, data drift, target/permission/quota/bookmark failures, unknown result non-replay PASS');
})().catch(e=>{console.error(e);process.exitCode=1});

