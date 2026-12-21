'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite');
const {pairedSql,oldVerifier,run,readScope,classify,REPO,PARENT,TITLE}=require('../scripts/stage-parking-witness-compare-once.cjs');
const crypto=require('node:crypto');
const wf=fs.readFileSync('.github/workflows/stage-parking-witness-compare-once.yml','utf8');
assert.ok(wf.includes(PARENT)&&wf.includes(TITLE)&&!wf.includes('workflow_dispatch'));
const db=new DatabaseSync(':memory:'),seed='s'.repeat(43),practice='PR-SYNTHETICTEST',actor='ADMIN-FIXTURE',sub='U'+'7'.repeat(32),attrs=['2027-01-23','synthetic','13:00','16:00',3,''],at='2026-12-21T00:00:00.000Z';
db.exec('CREATE TABLE practices(practice_id TEXT,parking_enabled INT,parking_open INT,parking_confirmed INT,parking_revision INT,version INT,practice_date TEXT,place TEXT,start_time TEXT,end_time TEXT,hours INT,remark TEXT,enabled INT DEFAULT 0,confirm_operation_id TEXT,participation_locked INT NOT NULL DEFAULT 0);CREATE TABLE practice_parking_requests(id INT);CREATE TABLE members(member_id TEXT,line_user_id TEXT);CREATE TABLE operation_audit(operation_id TEXT,operation TEXT,actor_member_id TEXT,target_id TEXT,timestamp_raw TEXT,result_json TEXT)');
db.exec(`CREATE TABLE zs_app_business_stage_guard(marker,auth_only);
INSERT INTO zs_app_business_stage_guard VALUES('ZS_APP_NATIVE_BUSINESS_STAGE_20261124',1);
CREATE TABLE app_setup_state(singleton_key,state,generation);
INSERT INTO app_setup_state VALUES('app','ready',2);`);
db.prepare("INSERT INTO practices(practice_id,parking_enabled,parking_open,parking_confirmed,parking_revision,version,practice_date,place,start_time,end_time,hours,remark) VALUES(?,1,1,0,0,1,?,?,?,?,?,?)").run(practice,...attrs);
db.prepare('INSERT INTO members VALUES(?,?)').run(actor,sub);
const key=crypto.createHmac('sha256',seed).update('zs-app-stage-audit-v1').digest('hex');
const hash=x=>crypto.createHmac('sha256',key).update(JSON.stringify(x)).digest('hex');
const receipt={requestHash:hash(['schedule.add',sub,practice,...attrs,{parkingEnabled:true}]),response:{practiceId:practice,action:'add',version:1}};
db.prepare('INSERT INTO operation_audit VALUES(?,?,?,?,?,?)').run('SYNTHETIC-OPERATOR-01','schedule.add',actor,practice,at,JSON.stringify(receipt));
const previous=oldVerifier(),sql=pairedSql(previous);
const read=()=>db.prepare(sql).all();
const compare=()=>classify(previous,read()[0],seed);
assert.equal(compare(),'OLD_MATCH NEW_MATCH');
for(const [sql,want] of [
 ["UPDATE operation_audit SET result_json=json_set(result_json,'$.response.practiceId','mismatch')",'OTHER_REJECTION'],
 ["UPDATE operation_audit SET result_json=json_set(result_json,'$.response.action','other')",'OTHER_REJECTION'],
 ["UPDATE operation_audit SET result_json=json_set(result_json,'$.requestHash','bad')",'CREATION_MISMATCH'],
 ["UPDATE operation_audit SET result_json='broken'",'OTHER_REJECTION'],
 ["UPDATE operation_audit SET operation_id='short'",'OTHER_REJECTION'],
 ]){
 db.exec('SAVEPOINT altered');db.exec(sql);assert.equal(compare(),'OLD_'+want+' NEW_'+want);db.exec('ROLLBACK TO altered; RELEASE altered');
 }
db.exec('CREATE TABLE zs_app_native_integration_guard(id)');
assert.throws(compare,/SNAPSHOT/);
db.exec('DROP TABLE zs_app_native_integration_guard');
const id='12345678-1234-1234-1234-123456789abc',head='c'.repeat(40);
const env={GITHUB_REPOSITORY:REPO,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:head,ZS_APP_STAGE_READY:'true',ZS_APP_STAGE_KEY_SEED:seed,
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
 assert.equal(await run({env,event,fetcher,checkMain:h=>assert.equal(h,head),report:l=>lines.push(l)}),'OLD_MATCH NEW_MATCH');
 assert.deepEqual(ops.map(x=>x[1]),['GET','GET','POST']);
 assert.deepEqual(lines,['ZS_PARKING_WITNESS_COMPARE_RESULT OLD_MATCH NEW_MATCH']);
 const bad=async(url,opts)=>url.endsWith('/settings')?{ok:true,redirected:false,json:async()=>({success:true,result:{bindings:[]}})}:fetcher(url,opts);
 ops.length=0;
 await assert.rejects(run({env,event,fetcher:bad,checkMain:()=>{}}),/DB_BINDING/);
 assert.deepEqual(ops.map(x=>x[1]),['GET']);
 const denyWrite=async(url,opts)=>url.endsWith('/query')?{ok:true,redirected:false,json:async()=>({success:true,result:[{success:true,results:read(),meta:{rows_written:1,rows_read:50}}]})}:fetcher(url,opts);
 await assert.rejects(run({env,event,fetcher:denyWrite,checkMain:()=>{}}),/READ_RESULT/);
 console.log('One-shot diagnostic scope, fixture isolation, and no-write contract verified');
})().catch(e=>{console.error(e);process.exitCode=1;});
