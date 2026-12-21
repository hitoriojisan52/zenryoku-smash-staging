'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite');
const {sql,run,readScope,classify,REPO,PARENT,TITLE}=require('../scripts/stage-parking-edit-metadata-once.cjs');
const wf=fs.readFileSync('.github/workflows/stage-parking-edit-metadata-once.yml','utf8');
assert.ok(wf.includes(PARENT)&&wf.includes(TITLE)&&!wf.includes('workflow_dispatch'));
const db=new DatabaseSync(':memory:');
db.exec(`CREATE TABLE practices(practice_id TEXT,parking_enabled INT,parking_open INT,parking_confirmed INT,parking_revision INT);
CREATE TABLE operation_audit(operation TEXT,target_id TEXT,result_json TEXT);
CREATE TABLE zs_app_business_stage_guard(marker,auth_only);
INSERT INTO zs_app_business_stage_guard VALUES('ZS_APP_NATIVE_BUSINESS_STAGE_20261124',1);
CREATE TABLE app_setup_state(singleton_key,state,generation);
INSERT INTO app_setup_state VALUES('app','ready',2);`);
const read=()=>db.prepare(sql).all(),out=()=>classify(read()[0]);
assert.equal(out(),'NO_CANDIDATE');
db.exec("INSERT INTO practices VALUES('PR-fictional-candidate',1,1,0,0); INSERT INTO operation_audit VALUES('schedule.add','PR-fictional-candidate','{}')");
assert.equal(out(),'NO_EDIT');
db.exec("INSERT INTO operation_audit VALUES('schedule.edit','PR-fictional-candidate','not-json')");
assert.equal(out(),'EDIT_NO_BEFORE');
db.prepare("INSERT INTO operation_audit VALUES('schedule.edit','PR-fictional-candidate',?)").run(JSON.stringify({editWitness:{before:{fictional:true}}}));
assert.equal(out(),'EDIT_SOME_BEFORE');
db.exec("DELETE FROM operation_audit WHERE result_json='not-json'");
assert.equal(out(),'EDIT_ALL_BEFORE');
db.exec("SAVEPOINT add_second; INSERT INTO practices VALUES('PR-other-fictional',1,1,0,0); INSERT INTO operation_audit VALUES('schedule.add','PR-other-fictional','{}')");
assert.equal(out(),'AMBIGUOUS');
db.exec("ROLLBACK TO add_second; RELEASE add_second");
db.exec("CREATE TABLE zs_app_native_integration_guard(id)");
assert.deepEqual(read(),[]);
db.exec("DROP TABLE zs_app_native_integration_guard");
assert.throws(()=>classify({outcome:'EDIT_ALL_BEFORE',id:'do-not-report'}),/RESULT_SHAPE/);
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
   result=[{success:true,results:read(),meta:{rows_written:0,rows_read:50}}];
  }else result={uuid:id,name:'zenryoku-smash-app-native-business-stage-d1'};
  return {ok:true,redirected:false,json:async()=>({success:true,result})};
 };
 assert.equal(await run({env,event,fetcher,checkMain:h=>assert.equal(h,head),report:l=>lines.push(l)}),'EDIT_ALL_BEFORE');
 assert.deepEqual(ops.map(x=>x[1]),['GET','GET','POST']);
 assert.deepEqual(lines,['ZS_PARKING_EDIT_METADATA_RESULT EDIT_ALL_BEFORE']);
 const bad=async(url,opts)=>url.endsWith('/settings')?{ok:true,redirected:false,json:async()=>({success:true,result:{bindings:[]}})}:fetcher(url,opts);
 ops.length=0;
 await assert.rejects(run({env,event,fetcher:bad,checkMain:()=>{}}),/DB_BINDING/);
 assert.deepEqual(ops.map(x=>x[1]),['GET']);
 const denyWrite=async(url,opts)=>url.endsWith('/query')?{ok:true,redirected:false,json:async()=>({success:true,result:[{success:true,results:read(),meta:{rows_written:1,rows_read:50}}]})}:fetcher(url,opts);
 await assert.rejects(run({env,event,fetcher:denyWrite,checkMain:()=>{}}),/READ_RESULT/);
 console.log('One-shot diagnostic scope, fixture isolation, and no-write contract verified');
})().catch(e=>{console.error(e);process.exitCode=1;});
