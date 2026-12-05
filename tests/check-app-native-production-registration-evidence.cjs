'use strict';
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {buildPlan}=require('../scripts/app-native-production-schema.cjs');
const {sql,fixedBody,verifyResult,rateSample,requireFresh,authorization,runRegistrationRead,observedRead,recordSqlObservation}=require('../scripts/app-native-production-registration-evidence.cjs');
const subject='U'+'a'.repeat(32),other='U'+'b'.repeat(32);
const envelope=(row,meta={rows_read:12,rows_written:0})=>({success:true,errors:[],result:[{success:true,results:[row],meta}]});
function fixture(amount=0,date='2026-12-05',adminSubject=subject){
 const db=new DatabaseSync(':memory:');
 for(const x of buildPlan().batch)db.prepare(x.sql).all(...x.params);
 const empty=db.prepare(sql).get(subject);assert.equal(verifyResult(envelope({...empty})).registrationVerified,false);
 db.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES(?,?,?,1,1,?)").run('M-TEST','架空',adminSubject,'カクウ');
 db.prepare("INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready',?,1,?,?)").run('M-TEST','ADMIN-TEST','2026-12-05T10:00:00Z');
 db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)").run('ADMIN-TEST','setup.admin','M-TEST','2026-12-05T10:00:00Z','app','{}');
 assert.equal(verifyResult(envelope({...db.prepare(sql).get(subject)})).registrationVerified,false);
 db.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES(?,?,'初期残高',0,0,?,'opening','confirmed',1,?)").run('OPEN-TEST',date,amount,'M-TEST');
 db.prepare("UPDATE app_setup_state SET state='ready',opening_row_id=?,generation=2,operation_id=?,updated_at=? WHERE singleton_key='app'").run('OPEN-TEST','OPEN-OP','2026-12-05T10:01:00Z');
 db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)").run('OPEN-OP','setup.opening','M-TEST','2026-12-05T10:01:00Z','OPEN-TEST','{}');
 const row={...db.prepare(sql).get(subject)};db.close();return row;
}
(async()=>{
 assert.deepEqual(JSON.parse(fixedBody(subject)),{batch:[{sql,params:[subject]}]});
 assert.throws(()=>fixedBody("bad"),/IDENTITY_CONFIG/);
 const row=fixture();
 assert.equal(verifyResult(envelope(row)).registrationVerified,true);
 const events=[],report=(name,value)=>events.push({name,value});
 recordSqlObservation(verifyResult(envelope(row)),report);
 assert.equal(events[0].value.sqlMatched,true);
 assert.equal(events[0].value.registrationVerified,false);
 assert.equal(events[0].value.postconditionsVerified,false);
 assert.equal(events[0].value.deploymentAllowed,false);
 assert.equal(events[0].value.rowsWritten,0);
 assert.doesNotMatch(JSON.stringify(events),/M-TEST|架空|OPEN-TEST|ADMIN-TEST|U[a-f]{32}/);
 events.length=0;
 const opts={url:'private-url',options:{},phase:'post-sql-worker',clock:()=>1000,report};
 await assert.rejects(()=>observedRead({...opts,fetcher:async()=>{throw Error('PRIVATE_PROVIDER_BODY')}}),/MANAGEMENT_TRANSPORT/);
 assert.deepEqual(events,[{name:'MANAGEMENT_READ_FAILED',value:{phase:'post-sql-worker',reason:'transport'}}]);
 events.length=0;
 await assert.rejects(()=>observedRead({...opts,fetcher:async()=>new Response('PRIVATE_PROVIDER_BODY',{status:503}),check:()=>{}}),/REST_RATE_HTTP/);
 assert.equal(events[0].value.status,503);assert.equal(events[1].value.reason,'http');
 events.length=0;
 await assert.rejects(()=>observedRead({...opts,fetcher:async()=>new Response('PRIVATE_PROVIDER_BODY',{status:200}),check:()=>{throw Error('PRIVATE_RATE')}}),/REST_RATE/);
 assert.equal(events[0].value.status,200);assert.equal(events[1].value.reason,'rate-sample');
 assert.doesNotMatch(JSON.stringify(events),/PRIVATE_|private-url/);
 assert.doesNotMatch(JSON.stringify(row),/M-TEST|架空|OPEN-TEST|ADMIN-TEST|U[a-f]{32}/);
 for(const x of [fixture(1),fixture(0,'2026-12-04'),fixture(0,'2026-12-05',other),{...row,memberCount:2},{...row,auditVerified:0}])assert.equal(verifyResult(envelope(x)).registrationVerified,false);
 assert.throws(()=>verifyResult(envelope({...row,unexpected:subject})),/SHAPE/);
 assert.throws(()=>verifyResult(envelope(row,{rows_read:2049,rows_written:0})),/METRICS/);
 assert.throws(()=>verifyResult(envelope(row,{rows_read:12,rows_written:1})),/METRICS/);
 const headers=new Headers({ratelimit:'"default";r=1100;t=60','ratelimit-policy':'"default";q=1200;w=300'});
 const rate=rateSample(headers,1000);assert.equal(requireFresh(rate,1500),true);
 assert.throws(()=>requireFresh(rate,1501),/STALE/);
 assert.throws(()=>rateSample(new Headers(),1000));
 assert.throws(()=>rateSample(new Headers({ratelimit:'"default";r=69;t=60','ratelimit-policy':'"default";q=1200;w=300'}),1000));
 await assert.rejects(()=>runRegistrationRead({env:{},authorize:async()=>true,fetcher:async()=>{throw Error('unreachable')}}),/CONFIG/);
 {
 // Exact failed registration run2 provenance and current run bound permit; old permit/run cannot replay.
 const repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',ownerId=357278270,repositoryId=1459765623,revision='a'.repeat(40),priorRun=47526153377,runId=90000001,runNumber=6,permitId=90000002,workflowId=441800248,workflow='.github/workflows/app-native-production-registration-evidence.yml';
 const now=Date.parse('2026-12-05T13:50:00Z'),created='2026-12-05T13:48:00Z';
 const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repositoryId),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'diagnose',GITHUB_ACTOR_ID:String(ownerId),GITHUB_ACTOR:owner,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_SHA:revision,GITHUB_WORKFLOW_SHA:revision,GITHUB_RUN_ID:String(runId),GITHUB_RUN_NUMBER:String(runNumber),ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true',GITHUB_TOKEN:'x'.repeat(32)};
 const event={repository:{id:repositoryId},sender:{id:ownerId,login:owner},inputs:{expected_sha:revision,permit_record:String(permitId)},ref:'main'};
 const p={id:priorRun,workflow_id:442029755,run_number:2,run_attempt:1,head_sha:'6bff92150503519ad03aa1ecc1b77534f33aa0ac',head_branch:'main',event:'workflow_dispatch',status:'completed',conclusion:'failure',actor:{id:ownerId},repository:{id:repositoryId},updated_at:'2026-12-05T13:40:05Z'};
 const r={id:runId,workflow_id:workflowId,run_number:runNumber,run_attempt:1,head_sha:revision,head_branch:'main',event:'workflow_dispatch',path:workflow,status:'in_progress',conclusion:null,actor:{id:ownerId},repository:{id:repositoryId},head_repository:{id:repositoryId}};
 const permit={kind:'zs-prod-registration-evidence-permit-v2',approvalRecord:7439016802,priorRun,revision,workflowId,runNumber,targetHash:require('../scripts/app-native-production-version-reset.cjs').targetHash,validUntil:'2026-12-05T14:30:00.000Z'};
 const c={id:permitId,issue_url:'https://api.github.com/repos/'+repo+'/issues/517',author_association:'OWNER',user:{id:ownerId,login:owner,type:'User'},created_at:created,updated_at:created,body:JSON.stringify(permit)};
 const a={...c,id:7439016802,created_at:'2026-12-05T13:46:12Z',updated_at:'2026-12-05T13:46:12Z',body:'GEN128の改善済み診断コードの統合、本番D1初期登録結果の読み取り専用再照合を承認します。'};
 let prior=p,current=r,record=c,approval=a;
 const fetcher=async(u,o)=>{
  assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');
  const v=u.endsWith('/issues/comments/'+permitId)?record:u.endsWith('/issues/comments/7439016802')?approval:u.endsWith('/actions/runs/'+runId)?current:u.endsWith('/actions/runs/'+priorRun)?prior:u.endsWith('/actions/workflows/app-native-production-registration-evidence.yml')?{id:workflowId,path:workflow,state:'active'}:null;
  assert.ok(v);return new Response(JSON.stringify(v),{status:200});
 };
 const make=()=>authorization({env,event,proveMain:async()=>true,fetcher,clock:()=>now});
 assert.equal(await (await make())(),true);
 approval={...a,updated_at:'2026-12-05T13:47:00Z'};await assert.rejects(async()=> (await make())(),/APPROVAL/);approval=a;
 prior={...p,conclusion:'success'};await assert.rejects(async()=> (await make())(),/PRIOR_RUN/);prior=p;
 record={...c,body:JSON.stringify({...permit,kind:'zs-prod-registration-evidence-permit-v1',approvalRecord:7437364241,priorRun:47525230071})};await assert.rejects(async()=> (await make())(),/PERMIT/);record=c;
 prior={...p,run_number:10};await assert.rejects(async()=> (await make())(),/PRIOR_RUN/);prior=p;
 current={...r,workflow_id:441800249};await assert.rejects(async()=> (await make())(),/NO_GO_RUN/);current=r;
 for(const change of [{approvalRecord:7434499974},{priorRun:47496201417},{runNumber:runNumber-1},{revision:'b'.repeat(40)},{validUntil:'2026-12-05T13:49:00.000Z'}]){
  record={...c,body:JSON.stringify({...permit,...change})};await assert.rejects(async()=> (await make())(),/PERMIT/);
 }
 record=c;const authorize=await make();assert.equal(await authorize(),true);
 record={...c,body:JSON.stringify({...permit,validUntil:'2026-12-05T14:31:00.000Z'})};await assert.rejects(()=>authorize(),/PERMIT_CHANGED/);

  record={...c,body:JSON.stringify({...permit,kind:'zs-prod-upload-diagnostic-permit-v1'})};await assert.rejects(async()=> (await make())(),/PERMIT/);
 record=c;const a2=await make();assert.throws(()=>a2.assertLocal(),/LOCAL_PROOF/);await a2();assert.equal(a2.assertLocal(),true);
 }
 console.log('GEN128 fixed SELECT, real schema fictional setup, strict metrics and exact authorization PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
