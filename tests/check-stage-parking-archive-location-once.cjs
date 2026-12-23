'use strict';
const assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
const {guardedSql,run,readScope,REPO,PARENT,TITLE}=require('../scripts/stage-parking-archive-location-once.cjs');
{
const assert=require('node:assert/strict'), crypto=require('node:crypto'),{classify}=require('../scripts/stage-parking-archive-location-once.cjs');
const seed='a'.repeat(43),key=crypto.createHmac('sha256',seed).update('zs-app-stage-audit-v1').digest('hex');
const sign=x=>crypto.createHmac('sha256',key).update(JSON.stringify(x)).digest('hex');
const target='PR-EXAMPLE123',actor='TEST-ADMIN',person='TEST-PERSON',op='TEST-PARK-CONFIRM-1',del='TEST-DELETE-0001',at='2026-12-22T01:00:00.000Z',deleted='2026-12-22T02:00:00.000Z';
const raw=JSON.stringify({schema:1,practiceId:target,version:3,practice:{practice_id:target,practice_date:'2027-01-10',version:3,enabled:1},ledgerRemoved:[{status:'open',income_yen:0,expense_yen:0}],related:{attendances:[{participant_id:person,attending:1,category:'member'}],payments:[]}});
const result_json=JSON.stringify({archiveSha256:crypto.createHash('sha256').update(raw).digest('hex'),expectedVersion:3,response:{practiceId:target,action:'delete',version:4,archived:true,removed:{'全体収支管理表':1}}});
const token=sign(['parking.eligible-set.v1',actor,target,2,[person]]);
const receipt=JSON.stringify({requestHash:sign(['parking.confirm',actor,target,2,[],token]),response:{operationId:op,practiceId:target,action:'confirm'}});
const rec={rowid:1,id:op,op:'parking.confirm',actor,target,at,receipt},chk={operation_id:del,practice_id:target,archived_by_member_id:actor,archived_at_raw:deleted,chunk_index:1,chunk_count:1,snapshot_chunk:raw,status:'completed',actor_member_id:actor,target_id:target,result_json,deleted_rowid:3,deleted_at:deleted,remains:0};
const run=(rs,cs)=>classify({n:rs.length,ops:JSON.stringify(rs),archives:JSON.stringify(cs)},seed);
assert.equal(run([rec],[chk]).global,'MATCH');
assert.equal(run([rec,{...rec,id:'TEST-PARK-CONFIRM-2',rowid:2}],[chk]).global,'JAN10_OPERATION_SCOPE');
assert.equal(run([rec],[]).global,'ARCHIVE_JSON_OR_MISSING');
assert.equal(run([rec],[{...chk,remains:1}]).global,'ARCHIVE_METADATA_OR_REMAINS');
const altered=JSON.parse(receipt);altered.requestHash='0'.repeat(64);
assert.equal(run([{...rec,receipt:JSON.stringify(altered)}],[chk]).global,'CONFIRM_SINGLETON_SIGNATURE');
assert.equal(run([rec],[{...chk,snapshot_chunk:raw.replace('TEST-PERSON','TEST-OTHER')}]).global,'DELETION_ARCHIVE_INTEGRITY');
const values=JSON.stringify(run([rec],[chk]));for(const s of [target,actor,person,op,del,key,receipt,raw])assert.ok(!values.includes(s));
console.log('Offline diagnostic: exact witness MATCH; multiple confirms, missing archive, remains, signature, archive integrity classified; no private data or raw errors');

}
const d=new DatabaseSync(':memory:');
d.exec("CREATE TABLE practices(practice_id); CREATE TABLE ledger_rows(practice_id,row_id); CREATE TABLE practice_parking_requests(practice_id); CREATE TABLE operation_audit(operation_id,operation,actor_member_id,target_id,timestamp_raw,result_json); CREATE TABLE practice_delete_archive_chunks(operation_id,practice_id,archived_by_member_id,archived_at_raw,chunk_index,chunk_count,snapshot_chunk,status); CREATE TABLE zs_app_business_stage_guard(marker,auth_only); CREATE TABLE app_setup_state(singleton_key,state,generation); INSERT INTO zs_app_business_stage_guard VALUES('ZS_APP_NATIVE_BUSINESS_STAGE_20261124',1); INSERT INTO app_setup_state VALUES('app','ready',2)");
const sql=guardedSql();assert(sql.startsWith('SELECT ')&&!sql.includes(';'));const row=d.prepare(sql).get();assert.equal(row.n,0);
d.exec('CREATE TABLE zs_app_native_integration_guard(marker)');assert.equal(d.prepare(sql).get(),undefined);d.close();
const sha='a'.repeat(40),db='00000000-0000-0000-0000-000000000001',env={GITHUB_REPOSITORY:REPO,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:sha,ZS_APP_STAGE_ACCOUNT_ID:'b'.repeat(32),ZS_APP_STAGE_DB_ID:db,ZS_APP_STAGE_D1_TOKEN:'d'.repeat(32),ZS_APP_STAGE_WORKER_TOKEN:'w'.repeat(32),ZS_APP_STAGE_ANALYTICS_TOKEN:'q'.repeat(32),ZS_APP_STAGE_KEY_SEED:'k'.repeat(43),ZS_APP_STAGE_READY:'true',ZS_APP_STAGE_ORIGIN:'https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev'};
const event={repository:{full_name:REPO},ref:env.GITHUB_REF,before:PARENT,after:sha,head_commit:{message:TITLE}};
assert.throws(()=>readScope({...env,GITHUB_RUN_ATTEMPT:'2'},event),/ONE_TIME_SCOPE/);
assert.throws(()=>readScope(env,{...event,before:'f'.repeat(40)}),/ONE_TIME_SCOPE/);
(async()=>{
 const calls=[],logs=[],json=result=>({ok:true,json:async()=>({success:true,result})});
 let quota=0;
 const fetcher=async(url,opts)=>{calls.push(opts.method);if(url.endsWith('/settings'))return json({bindings:[{name:'APP_NATIVE_BFF_DB',type:'d1',id:db}]});if(url.endsWith('/query')){assert(quota>0);assert.equal(JSON.parse(opts.body).sql,sql);return json([{success:true,meta:{rows_written:0},results:[row]}]);}return json({name:'zenryoku-smash-app-native-business-stage-d1',uuid:db});};
 await run({env,event,fetcher,checkMain:()=>{},quota:async()=>{quota++},report:x=>logs.push(x)});
 assert.deepEqual(calls,['GET','GET','POST']);assert.equal(logs.length,1);assert.equal(JSON.parse(logs[0].split('RESULT ')[1]).global,'MATCH');assert(!logs[0].includes(env.ZS_APP_STAGE_KEY_SEED));
 calls.length=0;await assert.rejects(run({env,event,fetcher,checkMain:()=>{},quota:async()=>{throw Error('private')},report:()=>assert.fail('unexpected report')}),/QUOTA/);assert.deepEqual(calls,['GET','GET']);
 calls.length=0;await assert.rejects(run({env,event,fetcher:async(u,o)=>{if(u.endsWith('/query')){calls.push(o.method);return json([{success:true,meta:{rows_written:1},results:[row]}]);}return fetcher(u,o);},checkMain:()=>{},quota:async()=>{},report:()=>assert.fail('unexpected report')}),/READ_RESULT/);assert.deepEqual(calls,['GET','GET','POST']);
 console.log('PASS fixed one-SELECT scope, quota/target/replay and zero write gate');
})().catch(e=>{console.error(e);process.exitCode=1});
