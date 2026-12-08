'use strict';
const assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
const {makePlan,verifyBatch,authorization,run}=require('../scripts/app-native-production-last-access-schema.cjs');
const subject='U'+'a'.repeat(32),plan=makePlan(subject);
function fixture(){
 const db=new DatabaseSync(':memory:');
 for(const q of plan.original.batch)db.prepare(q.sql).all(...q.params);
 db.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES(?,?,?,1,1,?)").run('M-TEST','架空',subject,'カクウ');
 db.prepare("INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready',?,1,?,?)").run('M-TEST','ADMIN-OP','2026-12-05T10:00:00Z');
 db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)").run('ADMIN-OP','setup.admin','M-TEST','2026-12-05T10:00:00Z','app','{}');
 db.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES('OPEN-TEST','2026-12-05','初期残高',0,0,0,'opening','confirmed',1,'M-TEST')").run();
 db.prepare("UPDATE app_setup_state SET state='ready',opening_row_id='OPEN-TEST',generation=2,operation_id='OPEN-OP',updated_at='2026-12-05T10:01:00Z' WHERE singleton_key='app'").run();
 db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)").run('OPEN-OP','setup.opening','M-TEST','2026-12-05T10:01:00Z','OPEN-TEST','{}');
 return db;
}
function batch(db,queries){
 db.exec('BEGIN IMMEDIATE');
 try{const result=queries.map(q=>({success:true,results:db.prepare(q.sql).all(...q.params).map(r=>({...r})),meta:{rows_read:0,rows_written:0}}));db.exec('COMMIT');return {success:true,result}}
 catch(e){db.exec('ROLLBACK');throw e}
}
const db=fixture();
try{
 const snapshot=()=>Object.fromEntries(plan.original.expected.tables.map(n=>[n,db.prepare('SELECT * FROM "'+n+'" ORDER BY rowid').all()]));
 const before=snapshot();
 assert.equal(plan.batches[1].length,3);
 verifyBatch(plan,0,batch(db,plan.batches[0]));
 verifyBatch(plan,1,batch(db,plan.batches[1]));
 verifyBatch(plan,2,batch(db,plan.batches[2]));
 assert.deepEqual(snapshot(),before);
 assert.throws(()=>batch(db,plan.batches[1]));
 assert.deepEqual(snapshot(),before);
 const bad=batch(db,plan.batches[2]);bad.result[1].meta.rows_written=1;assert.throws(()=>verifyBatch(plan,2,bad),/SQL_METRICS/);
 db.prepare("INSERT INTO app_member_last_access VALUES('M-TEST',123)").run();
 assert.throws(()=>verifyBatch(plan,2,batch(db,plan.batches[2])),/NOT_EMPTY/);
}finally{db.close()}
for(const change of [d=>d.exec('CREATE TABLE unrelated(x)'),d=>d.exec("CREATE INDEX unrelated_index ON members(display_name)"),d=>d.exec('CREATE TABLE app_member_last_access(x)')]){
 const d=fixture();try{change(d);assert.throws(()=>batch(d,plan.batches[1]));assert.equal(d.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name='app_member_last_access' AND sql LIKE '%last_access_at%'").get().n,0)}finally{d.close()}
}
const rollback=fixture();try{assert.throws(()=>batch(rollback,[...plan.batches[1],{sql:"SELECT json_extract('FAIL','$.x')",params:[]}]));assert.equal(rollback.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name='app_member_last_access'").get().n,0)}finally{rollback.close()}
console.log('GEN129 last access: exact 59→60 catalog, atomic single DDL, registration/rows preserved, replay and drift denied PASS');

// GEN24: actual SQLite catalog (including implicit indexes) and plan.
// Business rows do not participate. The limit executes before advancing
// the cursor and the engine uses no sorting pass.
const {ordinarySchemaPlan,verifyOrdinarySchema}=require('../scripts/app-native-production-last-access-schema.cjs');
const bounded=fixture();
try{
 verifyBatch(plan,1,batch(bounded,plan.batches[1]));
 const p=ordinarySchemaPlan(),r=()=>batch(bounded,[p.query]);
 const raw=r(),n=raw.result[0].results.length;
 assert.ok(n>=163&&n<512);
 assert.equal(verifyOrdinarySchema(raw).rowsWritten,0);
 assert.equal(verifyOrdinarySchema({...raw,result:[{...raw.result[0],results:[...raw.result[0].results].reverse()}]}).catalogDigest,verifyOrdinarySchema(raw).catalogDigest);
 const ops=bounded.prepare('EXPLAIN '+p.query.sql).all().map(x=>x.opcode);
 assert.ok(ops.includes('Rewind')&&ops.includes('DecrJumpZero')&&ops.indexOf('DecrJumpZero')<ops.indexOf('Next'));
 assert.ok(!ops.some(x=>/Sort|OpenEphemeral/.test(x)));
 // Adding business rows does not change the catalog size or digest.
 bounded.prepare("INSERT INTO app_member_last_access VALUES('M-TEST',123)").run();
 assert.equal(r().result[0].results.length,n);
 assert.equal(verifyOrdinarySchema(r()).catalogDigest,verifyOrdinarySchema(raw).catalogDigest);
 const mk=rows=>({...raw,result:[{...raw.result[0],results:rows}]});
 const row=raw.result[0].results[0];
 assert.throws(()=>verifyOrdinarySchema(mk([...raw.result[0].results,row])),/CATALOG/);
 assert.throws(()=>verifyOrdinarySchema(mk([...raw.result[0].results,{type:'table',name:'unexpected',tbl_name:'unexpected',sql:null}])),/CATALOG/);
 assert.throws(()=>verifyOrdinarySchema(mk(raw.result[0].results.slice(1))),/CATALOG/);
 bounded.exec('CREATE TABLE unrelated(x)');
 assert.throws(()=>verifyOrdinarySchema(r()),/CATALOG/);
 // Overfull raw catalog fails closed, regardless of visible prefix.
 for(let i=0;i<520;i++)bounded.exec('CREATE TABLE extra_'+i+'(x)');
 const full=r();assert.equal(full.result[0].results.length,512);
 assert.throws(()=>verifyOrdinarySchema(full),/CATALOG_INCOMPLETE/);
 assert.throws(()=>verifyOrdinarySchema({...raw,result:[{...raw.result[0],meta:{rows_read:2049,rows_written:0}}]}),/SQL_METRICS/);
 console.log('GEN24 bounded catalog actual SQLite PASS raw='+n+' limit=512 no sorter; exact catalog, overflow, drift, duplicate and metric checks');
}finally{bounded.close()}

// GEN44: full exact before/after catalogs, atomic additive-only migration,
// initial registration preserved, no reuse of retired last-access permit.
const {makeInitialFriendshipPlan,verifyInitialFriendshipBatch,verifyInitialFriendshipSchema}=require('../scripts/app-native-production-last-access-schema.cjs');
const friendship=makeInitialFriendshipPlan(subject);
// Permit preparation must not require the real LINE subject or a guessed digest.
const independentSubject=subject==='U'+'f'.repeat(32)?'U'+'e'.repeat(32):'U'+'f'.repeat(32);
assert.match(friendship.digest,/^[0-9a-f]{64}$/);
assert.equal(makeInitialFriendshipPlan(independentSubject).digest,friendship.digest);
console.log('GEN46 FRIENDSHIP_PLAN_EVIDENCE '+JSON.stringify({planDigest:friendship.digest,subjectIndependent:true,sqlBatches:3,ddlObjects:3}));
const closedFixture=()=>{const d=fixture();verifyBatch(plan,1,batch(d,plan.batches[1]));return d};
const fresh=closedFixture();
try{
 const existing=plan.original.expected.tables.concat('app_member_last_access');
 fresh.prepare("INSERT INTO app_member_last_access VALUES('M-TEST',123)").run();
 const snapshot=()=>existing.map(n=>fresh.prepare('SELECT * FROM "'+n+'" ORDER BY rowid').all());
 const before=snapshot();
 assert.equal(friendship.before.length,163);assert.equal(friendship.after.length,166);assert.equal(friendship.batches[1].length,5);
 assert.equal(friendship.deploymentAllowed,false);
 verifyInitialFriendshipBatch(friendship,0,batch(fresh,friendship.batches[0]));
 verifyInitialFriendshipBatch(friendship,1,batch(fresh,friendship.batches[1]));
 verifyInitialFriendshipBatch(friendship,2,batch(fresh,friendship.batches[2]));
 assert.deepEqual(snapshot(),before);
 const raw=batch(fresh,[ordinarySchemaPlan().query]);
 assert.equal(verifyInitialFriendshipSchema(raw).rowsWritten,0);
 assert.throws(()=>verifyOrdinarySchema(raw),/CATALOG/);
 assert.throws(()=>batch(fresh,friendship.batches[1]));
 assert.deepEqual(snapshot(),before);
 const bad=batch(fresh,friendship.batches[2]);bad.result[0].meta.rows_read=2049;
 assert.throws(()=>verifyInitialFriendshipBatch(friendship,2,bad),/SQL_BUDGET/);
 fresh.prepare("INSERT INTO app_entry_friendship VALUES('M-TEST','"+"c".repeat(64)+"',1,1,'follow')").run();
 assert.throws(()=>verifyInitialFriendshipBatch(friendship,2,batch(fresh,friendship.batches[2])),/NOT_EMPTY/);
 fresh.exec('DROP TRIGGER app_entry_friendship_withdraw');
 assert.throws(()=>verifyInitialFriendshipSchema(batch(fresh,[ordinarySchemaPlan().query])),/CATALOG/);
}finally{fresh.close()}
for(const change of [d=>d.exec('CREATE TABLE unrelated(x)'),d=>d.exec('CREATE TABLE app_entry_friendship(x)'),d=>d.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES(?,?,?,1,0,?)").run('M-EXTRA','架空追加','U'+'b'.repeat(32),'カクウ')]){
 const f=closedFixture();try{change(f);assert.throws(()=>batch(f,friendship.batches[1]));assert.equal(f.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name='app_entry_friendship_withdraw'").get().n,0)}finally{f.close()}
}
const atomic=closedFixture();
try{
 assert.throws(()=>batch(atomic,[...friendship.batches[1],{sql:"SELECT json_extract('FAIL','$.x')",params:[]}]));
 assert.equal(atomic.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name LIKE 'app_entry_friendship%'").get().n,0);
 verifyOrdinarySchema(batch(atomic,[ordinarySchemaPlan().query]));
}finally{atomic.close()}
console.log('GEN44 initial friendship: exact 60→61 tables/163→166 objects, atomic 3 DDL, existing rows/registration preserved, drift/replay/partial/metric rollback PASS');
 // GEN45: reproduce the actual workflow CLI entry order in a separate process.
 // The hook verifies the real circular dependency loads after schema exports
 // exist, then replaces only external execution; no real credentials or I/O.
 {
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-schema-cli-fixture-'));
  try{
   const eventPath=path.join(dir,'event.json'),preload=path.join(dir,'preload.cjs');
   fs.writeFileSync(eventPath,JSON.stringify({inputs:{initial_friendship:'true'}}));
   fs.writeFileSync(preload,`const assert=require('node:assert/strict'),Module=require('node:module'),load=Module._load;
global.fetch=async()=>{throw Error('NETWORK_FORBIDDEN')};
Module._load=function(request,parent,isMain){
 if(request==='./app-native-production-normal-execution.cjs'&&parent?.filename.endsWith('app-native-production-last-access-schema.cjs')){
  for(const key of ['makeInitialFriendshipPlan','verifyInitialFriendshipBatch','verifyInitialFriendshipSchema','ordinarySchemaPlan'])assert.equal(typeof parent.exports[key],'function',key);
  const executor=load.apply(this,arguments);
  assert.equal(typeof executor.initialFriendshipAuthorization,'function');
  assert.equal(typeof executor.runAuthorizedInitialFriendship,'function');
  return {...executor,initialFriendshipAuthorization:async()=>async()=>true,runAuthorizedInitialFriendship:async()=>({fixtureCliOrder:true})};
 }
 return load.apply(this,arguments);
};`);
   const run=spawnSync(process.execPath,['--require',preload,require.resolve('../scripts/app-native-production-last-access-schema.cjs')],{encoding:'utf8',timeout:10000,env:{PATH:process.env.PATH||'',GITHUB_EVENT_PATH:eventPath}});
   assert.equal(run.status,0,run.stderr);
   assert.match(run.stdout,/PRODUCTION_INITIAL_FRIENDSHIP_RESULT \{"fixtureCliOrder":true\}/);
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
 }
 console.log('GEN45 actual schema CLI load order: exports before dependent runner, offline fixture PASS');


(async()=>{
 const repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',ownerId=357278270,repositoryId=1459765623,revision='a'.repeat(40),priorRun=47528682163,runId=90000001,runNumber=6,permitId=90000002,workflowId=441800248,workflow='.github/workflows/app-native-production-last-access-schema.yml';
 const now=Date.parse('2026-12-05T14:55:00Z'),created='2026-12-05T14:54:00Z';
 const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repositoryId),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'add_schema',GITHUB_ACTOR_ID:String(ownerId),GITHUB_ACTOR:owner,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_SHA:revision,GITHUB_WORKFLOW_SHA:revision,GITHUB_RUN_ID:String(runId),GITHUB_RUN_NUMBER:String(runNumber),ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true',GITHUB_TOKEN:'x'.repeat(32)};
 const event={repository:{id:repositoryId},sender:{id:ownerId,login:owner},inputs:{expected_sha:revision,permit_record:String(permitId)},ref:'main'};
 const p={id:priorRun,workflow_id:442029755,run_number:5,run_attempt:1,head_sha:'60aec42399da0e7cbf5dd19047f96561f3885519',head_branch:'main',event:'workflow_dispatch',status:'completed',conclusion:'success',actor:{id:ownerId},repository:{id:repositoryId},updated_at:'2026-12-05T14:08:05Z'};
 const r={id:runId,workflow_id:workflowId,run_number:runNumber,run_attempt:1,head_sha:revision,head_branch:'main',event:'workflow_dispatch',path:workflow,status:'in_progress',conclusion:null,actor:{id:ownerId},repository:{id:repositoryId},head_repository:{id:repositoryId}};
 const permit={kind:'zs-prod-last-access-schema-permit-v1',approvalRecord:7439858828,priorRun,revision,workflowId,runNumber,targetHash:require('../scripts/app-native-production-version-reset.cjs').targetHash,validUntil:'2026-12-05T15:30:00.000Z'};
 const c={id:permitId,issue_url:'https://api.github.com/repos/'+repo+'/issues/517',author_association:'OWNER',user:{id:ownerId,login:owner,type:'User'},created_at:created,updated_at:created,body:JSON.stringify(permit)};
 const a={...c,id:7439858828,created_at:'2026-12-05T14:47:00Z',updated_at:'2026-12-05T14:47:00Z',body:'本番D1への最終アクセス記録用テーブル1件の追加を承認します。'};
 let prior=p,current=r,record=c,approval=a;
 const fetcher=async(u,o)=>{
  assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');
  const v=u.endsWith('/issues/comments/'+permitId)?record:u.endsWith('/issues/comments/7439858828')?approval:u.endsWith('/actions/runs/'+runId)?current:u.endsWith('/actions/runs/'+priorRun)?prior:u.endsWith('/actions/workflows/app-native-production-last-access-schema.yml')?{id:workflowId,path:workflow,state:'active'}:null;
  assert.ok(v);return new Response(JSON.stringify(v),{status:200});
 };
 const make=()=>authorization({env,event,proveMain:async()=>true,fetcher,clock:()=>now});
 assert.equal(await (await make())(),true);
 approval={...a,updated_at:'2026-12-05T14:48:00Z'};await assert.rejects(async()=> (await make())(),/APPROVAL/);approval=a;
 prior={...p,conclusion:'failure'};await assert.rejects(async()=> (await make())(),/PRIOR_RUN/);prior=p;
 record={...c,body:JSON.stringify({...permit,kind:'zs-prod-registration-evidence-permit-v1',approvalRecord:7437364241,priorRun:47525230071})};await assert.rejects(async()=> (await make())(),/PERMIT/);record=c;
 prior={...p,run_number:10};await assert.rejects(async()=> (await make())(),/PRIOR_RUN/);prior=p;
 current={...r,workflow_id:441800249};await assert.rejects(async()=> (await make())(),/NO_GO_RUN/);current=r;
 for(const change of [{approvalRecord:7434499974},{priorRun:47496201417},{runNumber:runNumber-1},{revision:'b'.repeat(40)},{validUntil:'2026-12-05T13:49:00.000Z'}]){
  record={...c,body:JSON.stringify({...permit,...change})};await assert.rejects(async()=> (await make())(),/PERMIT/);
 }
 record=c;const authorize=await make();assert.equal(await authorize(),true);
 record={...c,body:JSON.stringify({...permit,validUntil:'2026-12-05T15:31:00.000Z'})};await assert.rejects(()=>authorize(),/PERMIT/);

  record={...c,body:JSON.stringify({...permit,kind:'zs-prod-upload-diagnostic-permit-v1'})};await assert.rejects(async()=> (await make())(),/PERMIT/);
 record=c;const a2=await make();assert.throws(()=>a2.assertLocal(),/LOCAL_PROOF/);await a2();assert.equal(a2.assertLocal(),true);
 
 await assert.rejects(()=>run({env:{},authorize:async()=>true,fetcher:async()=>{throw Error('unreachable')}}),/CONFIG/);
 console.log('GEN129 owner permit, prior successful run, expiry, no replay PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
