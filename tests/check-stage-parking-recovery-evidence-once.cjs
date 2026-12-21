'use strict';
const assert=require('node:assert/strict');
const {classify,guardedSql,readScope,run,REPO,PARENT,TITLE}=require('../scripts/stage-parking-recovery-evidence-once.cjs');
const target='PR-syntheticsecret',privateText='DO_NOT_OUTPUT_PRIVATE';
const make=(id,date)=>({id,date,place:privateText,remark:privateText,enabled:1,open:1,confirmed:0,revision:1,version:2,ops:[]});
const dependency={id:target,edits:1,editWithoutWitness:1,attendance:1,parking:0,cash:0,ledger:1};
const rows=[make(target,'2026-12-21'),make('PR-syntheticother','2027-01-01')];
const row={requests:0,parking_operations:0,audit_cursor:1,modified:2,states:JSON.stringify(rows),target_flags:JSON.stringify([dependency]),request_flags:JSON.stringify(rows.map(x=>({id:x.id,requests:0})))};
const seed='s'.repeat(45),result=classify(row,seed);
assert.equal(result.target.status,'CREATION_RECORD');
assert.equal(result.target.editWithoutWitness,true);
assert.equal(result.target.fixtureProven,false);
assert.equal(result.target.dependencies.ledger,true);
assert.deepEqual(result.otherRejections,['CREATION_RECORD']);
for(const forbidden of [privateText,target,'2026-12-21','2027-01-01',seed])assert(!JSON.stringify(result).includes(forbidden));
assert.equal(classify({...row,target_flags:JSON.stringify([dependency,dependency])},seed).target.status,'AMBIGUOUS');
assert.equal(classify({...row,modified:21},seed).scope,'INCOMPLETE');
const sql=guardedSql();assert(sql.startsWith('SELECT '));assert(!sql.includes(';'));
const {DatabaseSync}=require('node:sqlite');
const db0=new DatabaseSync(':memory:');
db0.exec(`
 CREATE TABLE practices(practice_id, parking_enabled, parking_open, parking_confirmed, parking_revision, version, practice_date, place, start_time, end_time, hours, remark, enabled, confirm_operation_id, participation_locked);
 CREATE TABLE operation_audit(operation_id, operation, actor_member_id, timestamp_raw, result_json, target_id);
 CREATE TABLE members(member_id,line_user_id);
 CREATE TABLE attendances(practice_id);
 CREATE TABLE practice_parking_requests(practice_id);
 CREATE TABLE cash_audits(practice_id);
 CREATE TABLE ledger_rows(practice_id);
 CREATE TABLE zs_app_business_stage_guard(marker,auth_only);
 CREATE TABLE app_setup_state(singleton_key,state,generation);
 INSERT INTO zs_app_business_stage_guard VALUES('ZS_APP_NATIVE_BUSINESS_STAGE_20261124',1);
 INSERT INTO app_setup_state VALUES('app','ready',2);
 INSERT INTO practices VALUES('PR-syntheticsecret',1,1,0,1,2,'2026-12-21','synthetic','10:00','12:00',2,'synthetic',0,NULL,0);
 INSERT INTO operation_audit VALUES('synthetic-edit','schedule.edit',NULL,NULL,'{}','PR-syntheticsecret');
 INSERT INTO attendances VALUES('PR-syntheticsecret');
`);
const fromSql=classify(db0.prepare(sql).get(),seed);
assert.equal(fromSql.target.status,'CREATION_RECORD');
assert.equal(fromSql.target.editWithoutWitness,true);
assert.equal(fromSql.target.dependencies.attendance,true);
db0.exec("CREATE TABLE zs_app_native_integration_guard(marker)");
assert.equal(db0.prepare(sql).get(),undefined);
db0.close();
const sha='a'.repeat(40),db='00000000-0000-0000-0000-000000000001',env={GITHUB_REPOSITORY:REPO,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:sha,
 ZS_APP_STAGE_ACCOUNT_ID:'b'.repeat(32),ZS_APP_STAGE_DB_ID:db,ZS_APP_STAGE_D1_TOKEN:'d'.repeat(32),ZS_APP_STAGE_WORKER_TOKEN:'w'.repeat(32),ZS_APP_STAGE_ANALYTICS_TOKEN:'q'.repeat(32),
 ZS_APP_STAGE_KEY_SEED:seed,ZS_APP_STAGE_READY:'true',ZS_APP_STAGE_ORIGIN:'https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev'};
const event={repository:{full_name:REPO},ref:env.GITHUB_REF,before:PARENT,after:sha,head_commit:{message:TITLE}};
assert.throws(()=>readScope({...env,GITHUB_RUN_ATTEMPT:'2'},event),/ONE_TIME_SCOPE/);
assert.throws(()=>readScope(env,{...event,before:'f'.repeat(40)}),/ONE_TIME_SCOPE/);
(async()=>{
 const calls=[],logs=[],json=(result)=>({ok:true,json:async()=>({success:true,result})});
 let quotaRuns=0;
 const fetcher=async(url,opts)=>{
  calls.push(opts.method);
  if(url.endsWith('/settings'))return json({bindings:[{name:'APP_NATIVE_BFF_DB',type:'d1',id:db}]});
  if(url.endsWith('/query')){
   assert(quotaRuns>0); assert.equal(JSON.parse(opts.body).sql,sql);
   return json([{success:true,meta:{rows_written:0},results:[row]}]);
  }
  return json({name:'zenryoku-smash-app-native-business-stage-d1',uuid:db});
 };
 await run({env,event,fetcher,checkMain:()=>{},quota:async()=>{quotaRuns++},report:x=>logs.push(x)});
 assert.deepEqual(calls,['GET','GET','POST']);
 assert.equal(quotaRuns,1);
 assert.equal(logs.length,1);
 assert(!logs[0].includes(privateText));
 calls.length=0;
 await assert.rejects(run({env,event,fetcher,checkMain:()=>{},quota:async()=>{throw Error(privateText)},report:x=>logs.push(x)}),/QUOTA/);
 assert.deepEqual(calls,['GET','GET']);
 assert.equal(logs.length,1);
 console.log('PASS bounded classification, scope, quota-before-read, and single SELECT');
})().catch(e=>{console.error(e);process.exitCode=1;});
