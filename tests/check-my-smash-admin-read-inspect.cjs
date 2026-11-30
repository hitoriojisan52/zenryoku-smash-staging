'use strict';
const assert=require('node:assert/strict'),{inspect,classify}=require('../scripts/my-smash-admin-read-inspect.cjs');
(async()=>{
 const e={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',ZS_SMASH_ADMIN_INSPECT:'approved-smash-admin-read-inspect-20261130',ZS_APP_STAGE_READY:'true',ZS_APP_STAGE_ACCOUNT_ID:'a'.repeat(32),ZS_APP_STAGE_DB_ID:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',ZS_APP_STAGE_D1_TOKEN:'d'.repeat(32),ZS_APP_STAGE_ANALYTICS_TOKEN:'q'.repeat(32)};
 const {mySmashAdminReadStatements}=await import('../d1-staging/app-native/my-smash-admin.mjs');
 const statements=mySmashAdminReadStatements({prepare(sql){return {bind(...params){return {sql,params}}}}},{mySmashImageEnabled:true,mySmashManagedEnabled:true,mySmashSamplesEnabled:true,mySmashAutoInitEnabled:true,now:new Date('2026-11-30T13:00:00Z')});
 assert.equal(statements.length,8);let calls=[],logs=[],bad=false;
 const opts={statements,quota:async()=>({withinReserve:true,rowsRead:100,rowsWritten:10}),log:x=>logs.push(x),fetcher:async(url,o)=>{calls.push([url,o.method]);if(o.method==='GET')return Response.json({success:true,result:{uuid:e.ZS_APP_STAGE_DB_ID,name:'zenryoku-smash-app-native-business-stage-d1'}});const {sql}=JSON.parse(o.body);assert.ok(sql.startsWith('SELECT ')||sql.startsWith('WITH diagnostic_rows AS MATERIALIZED ('));assert.ok(!sql.includes(';'));if(bad&&calls.length===3)return Response.json({success:false,errors:[{message:"Your account has exceeded D1's free tier daily row read limit. PRIVATE VALUE"}]},{status:400});const row=calls.length===2?{stage:1,synthetic:0}:calls.length===3?{n:1,nrVersion:2,poolReady:1}:calls.length===8?{n:24,invalid:0}:{n:1};return Response.json({success:true,result:[{success:true,meta:{rows_read:10,rows_written:0},results:[row]}]});}};
 await assert.rejects(inspect({...e,GITHUB_RUN_ATTEMPT:'2'},opts),/SCOPE/);assert.equal(calls.length,0);
 const limited=await inspect(e,{...opts,quota:async()=>({withinReserve:false,rowsRead:4000000,rowsWritten:0})});assert.equal(limited.status,'reserve');assert.equal(calls.length,0);
 const result=await inspect(e,opts);assert.equal(result.status,'ok');assert.equal(calls.length,10);assert.equal(result.results.length,8);
 calls=[];logs=[];bad=true;await assert.rejects(inspect(e,opts),/REMOTE/);assert.equal(calls.length,3);assert.ok(logs.some(x=>x.includes('DAILY_QUOTA')));assert.ok(!logs.join(' ').includes('PRIVATE VALUE'));
 assert.equal(classify('D1_ERROR: no such column: private_column'),'SQL_ERROR');assert.equal(classify('D1 DB is overloaded'),'RESOURCE_LIMIT');
 console.log('Smash admin read-only diagnostic: scope, quota, fixed queries, safe failure, no raw data PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
