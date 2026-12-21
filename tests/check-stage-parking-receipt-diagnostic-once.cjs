'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite');
const {sql,run,readScope,classify,REPO,PARENT,TITLE}=require('../scripts/stage-parking-receipt-diagnostic-once.cjs');
const {ID}=require('../scripts/app-native-match-fixture.cjs');
const wf=fs.readFileSync('.github/workflows/stage-parking-receipt-diagnostic-once.yml','utf8');
assert.ok(wf.includes(PARENT)&&wf.includes(TITLE)&&!wf.includes('workflow_dispatch'));
const db=new DatabaseSync(':memory:');
db.exec(`CREATE TABLE zs_app_business_stage_guard(marker,auth_only);
INSERT INTO zs_app_business_stage_guard VALUES('ZS_APP_NATIVE_BUSINESS_STAGE_20261124',1);
CREATE TABLE app_setup_state(singleton_key,state,generation);
INSERT INTO app_setup_state VALUES('app','ready',2);
CREATE TABLE practices(practice_id,parking_enabled,parking_open,parking_confirmed,parking_revision,version,practice_date,place,start_time,end_time,hours,remark,enabled,confirm_operation_id,participation_locked);
CREATE TABLE operation_audit(operation_id,operation,actor_member_id,timestamp_raw,result_json,target_id);
CREATE TABLE members(member_id,line_user_id);
CREATE TABLE practice_parking_requests(id);`);
db.prepare("INSERT INTO practices VALUES(?,1,1,0,1,3,'2027-01-10','fixture','13:00','16:00',3,'',1,'publication',0)").run(ID);
const read=()=>db.prepare(sql).get();
assert.equal(classify(read()),'SHAPE_OK_NO_CONFIGURE');
db.prepare("INSERT INTO operation_audit VALUES('operation-00000','parking.configure','member-01','2026-12-20T00:00:00.000Z',?,?)").run(JSON.stringify({response:{practiceId:ID,operationId:'operation-00000',action:'configure',enabled:true}}),ID);
assert.equal(classify(read()),'SHAPE_OK_FIXTURE_CONFIGURE_ONLY');
for(const [q,result] of [["UPDATE operation_audit SET result_json='{}'",'CONFIGURE_RESPONSE_FIELDS'],["UPDATE operation_audit SET result_json='!'",'CONFIGURE_RECORD_SHAPE'],["UPDATE operation_audit SET operation='parking.confirm'",'UNEXPECTED_PARKING_OPERATION']]){
 db.exec('SAVEPOINT altered');db.exec(q);assert.equal(classify(read()),result);db.exec('ROLLBACK TO altered; RELEASE altered');
}
db.exec('CREATE TABLE zs_app_native_integration_guard(id)');
assert.throws(()=>classify(read()),/SCOPE_OR_RESULT/);
db.exec('DROP TABLE zs_app_native_integration_guard');
const id='12345678-1234-1234-1234-123456789abc',head='c'.repeat(40);
const env={GITHUB_REPOSITORY:REPO,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:head,ZS_APP_STAGE_READY:'true',
 ZS_APP_STAGE_ORIGIN:'https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev',ZS_APP_STAGE_ACCOUNT_ID:'b'.repeat(32),ZS_APP_STAGE_DB_ID:id,ZS_APP_STAGE_D1_TOKEN:'D'.repeat(30),ZS_APP_STAGE_WORKER_TOKEN:'W'.repeat(30)};
const event={repository:{full_name:REPO},ref:'refs/heads/main',before:PARENT,after:head,head_commit:{message:TITLE+'\n\nRead-only approved'}};
for(const e of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_REF:'refs/heads/test'},{GITHUB_EVENT_NAME:'pull_request'},{ZS_APP_STAGE_ORIGIN:'https://production.example'},{ZS_APP_STAGE_D1_TOKEN:env.ZS_APP_STAGE_WORKER_TOKEN}]){
 assert.throws(()=>readScope({...env,...e},event));
}
assert.throws(()=>readScope(env,{...event,before:head}),/ONE_TIME_SCOPE/);
assert.throws(()=>readScope(env,{...event,head_commit:{message:'ordinary merge'}}),/ONE_TIME_SCOPE/);
(async()=>{
 const ops=[],lines=[];
 const fetcher=async(url,opts)=>{
  const p=new URL(url).pathname;
  ops.push([p,opts.method]);
  let result;
  if(p.endsWith('/settings'))result={bindings:[{name:'APP_NATIVE_BFF_DB',type:'d1',id}]};
  else if(p.endsWith('/query')){
   assert.deepEqual(JSON.parse(opts.body),{sql,params:[]});
   assert.ok(sql.startsWith('SELECT ')&&!sql.includes(';'));
   result=[{success:true,results:[read()],meta:{rows_written:0,rows_read:50}}];
  }else result={uuid:id,name:'zenryoku-smash-app-native-business-stage-d1'};
  return {ok:true,redirected:false,json:async()=>({success:true,result})};
 };
 assert.equal(await run({env,event,fetcher,checkMain:h=>assert.equal(h,head),report:l=>lines.push(l)}),'SHAPE_OK_FIXTURE_CONFIGURE_ONLY');
 assert.deepEqual(ops.map(x=>x[1]),['GET','GET','POST']);
 assert.deepEqual(lines,['ZS_PARKING_RECEIPT_DIAGNOSTIC_RESULT SHAPE_OK_FIXTURE_CONFIGURE_ONLY']);
 const bad=async(url,opts)=>url.endsWith('/settings')?{ok:true,redirected:false,json:async()=>({success:true,result:{bindings:[]}})}:fetcher(url,opts);
 ops.length=0;
 await assert.rejects(run({env,event,fetcher:bad,checkMain:()=>{}}),/DB_BINDING/);
 assert.deepEqual(ops.map(x=>x[1]),['GET']);
 const denyWrite=async(url,opts)=>url.endsWith('/query')?{ok:true,redirected:false,json:async()=>({success:true,result:[{success:true,results:[read()],meta:{rows_written:1}}]})}:fetcher(url,opts);
 await assert.rejects(run({env,event,fetcher:denyWrite,checkMain:()=>{}}),/READ_RESULT/);
 console.log('One-shot diagnostic scope, fixture isolation, and no-write contract verified');
})().catch(e=>{console.error(e);process.exitCode=1;});
