'use strict';
// Provider transport mock only. No Cloudflare network / credentials.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite'),crypto=require('node:crypto'),p=require('../scripts/t01-provider-execution.cjs'),recover=require('../scripts/t01-provider-recovery-once.cjs'),diag=require('../scripts/t01-provider-diagnose-once.cjs');
assert.match(fs.readFileSync(path.join(__dirname,'../.github/workflows/t01-isolated-provider-once.yml'),'utf8'),/concurrency:\n[^\n]*app-native-business-stage[^\n]*\n\s+cancel-in-progress: false\n\s+queue: max\n/);
const root=path.resolve(process.argv[2]??path.join(__dirname,'..')),cfg=require(path.join(root,'scripts/t01-isolated-fixture.cjs')),runner=require(path.join(root,'scripts/t01-isolated-runner.cjs'));
const worker='a'.repeat(32),dbId='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',version='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',deploy='cccccccc-cccc-cccc-cccc-cccccccccccc',main='d'.repeat(40),now=Date.parse('2026-12-30T16:00:00Z'),iso=new Date(now).toISOString(),c={main,permit:'8229999999',runId:'52799999999',cf:'x'.repeat(40),gh:'y'.repeat(40)};
const comment={id:8229999999,user:{id:p.OWNER},issue_url:'https://api.github.com/repos/'+p.REPO+'/issues/'+p.ISSUE,body:p.permitText(main),created_at:iso,updated_at:iso},run={id:52799999999,path:p.WORKFLOW,head_sha:main,repository:{full_name:p.REPO},head_branch:'main',event:'workflow_dispatch',run_attempt:1,actor:{id:p.OWNER},triggering_actor:{id:p.OWNER}};
const e={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:p.REPO,GITHUB_REPOSITORY_ID:String(p.REPO_ID),GITHUB_ACTOR_ID:String(p.OWNER),GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'execute',GITHUB_WORKFLOW_REF:p.REPO+'/'+p.WORKFLOW+'@refs/heads/main',GITHUB_WORKFLOW_SHA:main,GITHUB_SHA:main,GITHUB_RUN_ID:c.runId,ZS_ISOLATED_ACCOUNT_ID:p.ACCOUNT,ZS_ISOLATED_PROVISION_TOKEN:c.cf,GH_TOKEN:c.gh},event={sender:{id:p.OWNER},repository:{id:p.REPO_ID,full_name:p.REPO},ref:'main',inputs:{expected_sha:main,permit_record:c.permit,confirm_free_plan:'true'}};
assert.deepEqual(p.authorize(e,event),c);assert.throws(()=>p.authorize({...e,GITHUB_RUN_ATTEMPT:'2'},event),/OWNER_SCOPE/);assert.throws(()=>p.verifyPermit(c,{...comment,body:'bad'},run,{total_count:1,workflow_runs:[run]},now),/PERMIT/);
assert.throws(()=>p.verifyPermit(c,comment,run,{total_count:2,workflow_runs:[run,run]},now),/PERMIT/);
const source='// fictional provider mock artifact';const artifact={revision:p.CANDIDATE,source,bundleDigest:crypto.createHash('sha256').update(source).digest('hex'),fixture:p.compileFixture(cfg)};
const ray='0123456789abcdef';
const log={dataset:'cloudflare-workers',$metadata:{service:p.NAME,type:'cf-worker-event'},$workers:{scriptName:p.NAME,scriptVersion:{id:version},eventType:'fetch',outcome:'ok',cpuTimeMs:3,wallTimeMs:30,event:{request:{url:p.ORIGIN+'/d1-app/v1/auth/liff/challenge',method:'POST',headers:{'x-zs-t01-trace':ray,authorization:'should never be copied'}},response:{status:200}}}};
const logResults={run:{accountId:p.ACCOUNT,dry:true,status:'COMPLETED'},statistics:{abr_level:1},events:{count:1,events:[log]}};
assert.equal(p.extractTrace(logResults,ray,version).cpuTimeMs,3);assert.equal(p.extractTrace(logResults,ray,version).event.request.headers.authorization,undefined);assert.throws(()=>p.extractTrace({...logResults,statistics:{abr_level:2}},ray,version),/TELEMETRY_RESULT/);assert.throws(()=>p.extractTrace({...logResults,events:{count:2,events:[log,log]}},ray,version),/TRACE_DUPLICATE/);
const empty=rows=>({page:1,per_page:100,count:rows.length,total_count:rows.length});
const reply=(result,info)=>({ok:true,redirected:false,status:200,text:async()=>JSON.stringify({success:true,result,...(info?{result_info:info}:{})}),json:async()=>({success:true,result})});
async function trial(bad,recovery=false){
 let workerCreated=false,dbCreated=false,deployed=false,versionBody,mutations=[],runnerCalled=0,metadataReads=0,analyticsReads=0;
 const rc={...c,created:iso},analytics={value:'z'.repeat(40),source:'ISOLATED_ANALYTICS'},owner={id:p.OWNER,login:'hitoriojisan52'},repo={id:p.REPO_ID,full_name:p.REPO};
 const shape=(r,workflow,rev,event,id,wid,title)=>({...r,path:workflow,head_sha:rev,head_branch:'main',event,id,workflow_id:wid,repository:repo,head_repository:repo,actor:owner,triggering_actor:owner,display_title:title,run_attempt:1});
 const old=shape({status:'completed',conclusion:'failure'},p.WORKFLOW,recover.OLD_MAIN,'workflow_dispatch',recover.OLD_RUN,recover.WORKFLOW_ID,'T01 isolated one-time '+recover.OLD_PERMIT);
 const oldDiag=shape({status:'completed',conclusion:'failure'},diag.WORKFLOW,recover.DIAG_MAIN,'issue_comment',recover.DIAG_RUN,recover.DIAG_WORKFLOW_ID,diag.title(recover.DIAG_PERMIT));
 const current=shape({status:'in_progress',conclusion:null,created_at:iso},p.WORKFLOW,main,'issue_comment',Number(c.runId),recover.WORKFLOW_ID,recover.title(c.permit));
 const probe=shape({status:'completed',conclusion:'success',updated_at:new Date(now-1000).toISOString()},p.WORKFLOW,main,'issue_comment',52799999998,recover.WORKFLOW_ID,recover.credentialTitle('8229999998'));
 const negative=shape({status:'completed',conclusion:'success',updated_at:recover.NEGATIVE_AT},p.WORKFLOW,recover.NEGATIVE_MAIN,'issue_comment',recover.NEGATIVE_RUN,recover.WORKFLOW_ID,recover.credentialTitle(recover.NEGATIVE_PERMIT));
 const rcComment={...comment,body:recover.command(main),user:owner,author_association:'OWNER'};
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
 const workerData=()=>({...p.workerBody,id:worker,created_on:iso,deployed_on:deployed?iso:null,references:{dispatch_namespace_outbounds:[],domains:[],durable_objects:[],queues:[],workers:[]}});
 const dbData=()=>({uuid:dbId,name:p.DBNAME,created_at:iso,file_size:4096});
 const fetcher=async(url,opt)=>{
  const u=new URL(url),m=opt.method,body=opt.body?JSON.parse(opt.body):null;
  if(u.hostname==='api.github.com'){
   const r=u.pathname.split('/repos/'+p.REPO+'/')[1];
   if(r==='git/ref/heads/main')return {ok:true,redirected:false,text:async()=>JSON.stringify({object:{sha:main}})};
   if(r==='actions/runs/'+c.runId)return {ok:true,redirected:false,text:async()=>JSON.stringify(recovery?current:run)};
   if(recovery&&r==='actions/runs/'+recover.OLD_RUN)return {ok:true,redirected:false,text:async()=>JSON.stringify(old)};
   if(recovery&&r==='actions/runs/'+recover.DIAG_RUN)return {ok:true,redirected:false,text:async()=>JSON.stringify(oldDiag)};
   if(r==='issues/comments/'+c.permit)return {ok:true,redirected:false,text:async()=>JSON.stringify(recovery?rcComment:comment)};
   if(recovery&&r==='actions/runs/'+recover.NEGATIVE_RUN+'/jobs')return {ok:true,redirected:false,text:async()=>JSON.stringify({total_count:3,jobs:[{id:recover.NEGATIVE_JOB,run_id:negative.id,name:'credential_check',status:'completed',conclusion:'success'},{id:98,run_id:negative.id,name:'offline',conclusion:'skipped'},{id:97,run_id:negative.id,name:'execute',conclusion:'skipped'}]})};
   if(recovery&&r==='actions/runs/'+probe.id+'/jobs')return {ok:true,redirected:false,text:async()=>JSON.stringify({total_count:3,jobs:[{id:99,run_id:probe.id,name:'credential_check',status:'completed',conclusion:'success'},{id:98,run_id:probe.id,name:'offline',conclusion:'skipped'},{id:97,run_id:probe.id,name:'execute',conclusion:'skipped'}]})};
   if(recovery&&r==='issues/'+p.ISSUE+'/comments')return {ok:true,redirected:false,text:async()=>JSON.stringify([rcComment])};
   if(recovery&&r.endsWith('/runs')){const rows=u.searchParams.get('event')==='workflow_dispatch'?[old]:[current,probe,negative];return {ok:true,redirected:false,text:async()=>JSON.stringify({total_count:rows.length,workflow_runs:rows})};}
   return {ok:true,redirected:false,text:async()=>JSON.stringify({total_count:1,workflow_runs:[run]})};
  }
  assert.equal(u.hostname,'api.cloudflare.com');
  if(recovery&&u.pathname==='/client/v4/graphql'){
   assert.equal(opt.headers.authorization,'Bearer '+analytics.value);assert.equal(body.variables.accountTag,p.ACCOUNT);assert.ok([diag.D1_QUERY,diag.WORKER_QUERY].includes(body.query));analyticsReads++;return reply({});
  }
  if(recovery)assert.equal(opt.headers.authorization,'Bearer '+rc.cf);
  if(u.pathname==='/client/v4/zones'){assert.equal(u.searchParams.get('account.id'),p.ACCOUNT);if(bad==='zone-denied')return {ok:false,redirected:false,status:403};const rows=bad==='route'||bad==='route-late'&&dbCreated?[{id:'e'.repeat(32),account:{id:p.ACCOUNT}}]:[];return reply(rows,{page:1,per_page:50,count:rows.length,total_count:bad==='zone-incomplete'?1:rows.length});}
  if(u.pathname==='/client/v4/zones/'+'e'.repeat(32)+'/workers/routes')return reply([{id:'f'.repeat(32),pattern:'example.invalid/*',script:p.NAME}]);
  const a=u.pathname.split('/accounts/'+p.ACCOUNT)[1];assert.ok(a);
  if(a==='/observability/usage/limit')return reply({plan:bad==='paid'?'paid':'free',status:'normal',sample_rate:1,limit:{daily:500000000,unit:'bytes'}});
  if(a==='/workers/observability/usage')return reply({events:0,breakdown:[]});
  if(a==='/workers/workers'&&m==='GET'){const rows=bad==='exists'?[{id:worker,name:p.NAME}]:workerCreated?[workerData()]:[];return reply(rows,empty(rows));}
  if(a==='/d1/database'&&m==='GET'){let rows=dbCreated?[dbData()]:[];return reply(rows,empty(rows));}
  if(a==='/workers/workers'&&m==='POST'){mutations.push('worker');assert.equal(body.name,p.NAME);assert.equal(body.subdomain.enabled,false);workerCreated=true;if(bad==='lost')throw Error('fake lost ack');return reply(workerData());}
  if(a==='/workers/workers/'+worker&&m==='GET'){metadataReads++;return reply(workerData());}
  if(a==='/d1/database'&&m==='POST'){mutations.push('db');assert.equal(body.name,p.DBNAME);dbCreated=true;return reply(dbData());}
  if(a==='/d1/database/'+dbId&&m==='GET')return reply(dbData());
  if(a==='/d1/database/'+dbId+'/query'&&m==='POST'){
   const plan=body.batch,isWrite=plan.some(x=>!/^SELECT /.test(x.sql));if(isWrite)mutations.push(plan[0].sql.includes('rollback_probe')?'probe':'init');
   sql.exec('BEGIN');let out=[];
   try{for(const x of plan){const st=sql.prepare(x.sql);const rows=st.columns().length?st.all(...x.params):(st.run(...x.params),[]);out.push({success:true,results:rows,meta:{rows_read:1,rows_written:isWrite?1:0}});}sql.exec('COMMIT');}
   catch(err){sql.exec('ROLLBACK');if(plan[0].sql.includes('rollback_probe'))return {ok:false,redirected:false,status:400,json:async()=>({success:false,errors:[{code:7500,message:'CHECK constraint failed: t01_rollback_guard'}]})};throw err;}
   return reply(out);
  }
  if(a==='/workers/workers/'+worker+'/versions'&&m==='GET')return reply([],empty([]));
  if(a==='/workers/workers/'+worker+'/versions'&&m==='POST'){mutations.push('deploy');assert.equal(u.searchParams.get('deploy'),'true');versionBody=body;deployed=true;return reply({id:version});}
  if(a==='/workers/workers/'+worker+'/versions/'+version)return reply({...versionBody,id:version,urls:[]});
  if(a==='/workers/scripts/'+p.NAME+'/deployments')return reply({deployments:[{id:deploy,versions:[{version_id:version,percentage:100}]}]});
  if(a==='/workers/scripts/'+p.NAME+'/schedules')return reply({schedules:[]});
  if(a==='/workers/domains')return reply([]);
  if(a==='/workers/scripts/'+p.NAME+'/subdomain')return reply({enabled:false,previews_enabled:false});
  if(a==='/workers/observability/telemetry/query'){assert.equal(body.dry,true);assert.equal(body.parameters.filters[0].value,p.NAME);return reply(deployed?logResults:{...logResults,events:{count:0,events:[]}});}
  throw Error('unexpected endpoint');
 };
 const mockRunner={...runner,runIsolated:async({pins,proveTarget,readFixed,traceOf,traceSource})=>{
  runnerCalled++;assert.equal(traceSource,'cloudflare-workers-invocation-log');assert.equal((await proveTarget(pins)).workersDev,false);
  const data=await readFixed(runner.snapshotPlan(p.fixtureId),{account:p.ACCOUNT,databaseId:dbId,revision:p.CANDIDATE,fixtureId:p.fixtureId});assert.equal(data.tournaments.length,0);assert.equal(data.marker[0].fixture_id,p.fixtureId);
  assert.equal((await traceOf(ray)).cpuTimeMs,3);return {cases:21,maxCpuMs:3,realWorkerEvidence:true};
 }};
 try{
 const args={c,artifact,root,runtime:'/tmp/not-used',fetcher,clock:()=>now,wait:async()=>{},proveCurrent:async()=>true,quota:async()=>({withinReserve:true,day:'2026-12-30',rowsRead:1,rowsWritten:1}),workerQuota:async()=>({state:'MEASURED_ESTIMATE',requests:1}),proxyFactory:async()=>{throw Error('mock runner must not open live proxy');},runner:mockRunner};
 if(recovery){
  const call=async({account,token,fetcher},query,variables)=>{assert.equal(account,p.ACCOUNT);assert.equal(token,analytics.value);await fetcher('https://api.cloudflare.com/client/v4/graphql',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token},body:JSON.stringify({query,variables})});};
  args.quota=async o=>{await call(o,diag.D1_QUERY,{accountTag:p.ACCOUNT,day:'2026-12-30'});return {withinReserve:true,day:'2026-12-30',rowsRead:1,rowsWritten:1}};
  args.workerQuota=async o=>{await call(o,diag.WORKER_QUERY,{accountTag:p.ACCOUNT,start:'2026-12-30T00:00:00.000Z',end:iso});return {state:'MEASURED_ESTIMATE',requests:1}};
 }
 const result=recovery?await recover.recover({...args,c:rc,analytics,readPriorLogs:async()=>{},readCredentialLog:async(c,f,id)=>{if(id===recover.NEGATIVE_JOB)return iso+' T01_RECOVERY '+JSON.stringify({phase:'CREDENTIAL_METADATA_ONLY',available:false,providerCalls:0,createAllowed:false});assert.equal(id,99);return iso+' T01_RECOVERY '+JSON.stringify({phase:'CREDENTIAL_METADATA_ONLY',available:true,source:analytics.source,providerCalls:0,createAllowed:false});}}):await p.runProvider(args);
 if(recovery)assert.ok(analyticsReads>=4);assert.equal(bad,null);assert.equal(result.cases,21);assert.deepEqual(mutations,['worker','db','probe','init','deploy']);assert.equal(runnerCalled,1);assert.ok(metadataReads>1);}
 catch(err){if(!bad)throw err;assert.match(err.message,/^T01_PROVIDER_/);assert.deepEqual(mutations,bad==='lost'?['worker']:bad==='route-late'?['worker','db','probe','init']:[]);assert.equal(runnerCalled,0);}
 finally{sql.close();}
}
(async()=>{for(const x of [null,'paid','exists','route','route-late','zone-denied','zone-incomplete','lost'])await trial(x);await trial(null,true);console.log('PASS provider mock: owner/permit/first use/private target/free quota/empty rollback/init/exact version/readback/invocation metadata; no actual provider calls');})().catch(e=>{console.error(e);process.exitCode=1});

