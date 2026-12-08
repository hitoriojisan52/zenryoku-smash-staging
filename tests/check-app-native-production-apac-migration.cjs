'use strict';
const assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
const {initialFriendshipSchemaPlan}=require('../scripts/app-native-production-last-access-schema.cjs');
const {plan,normalize,compare,usage,quotaRoom,checkLocalDump,verifyDatabases,wranglerConfig,commands,permitFor,authorize,remoteStage,reconcileState}=require('../scripts/app-native-production-apac-migration.cjs');
const {spec}=require('../scripts/app-native-production-target.cjs');
(async()=>{
 const p=plan(),objects=initialFriendshipSchemaPlan().objects;assert.equal(p.length,61);
 const db=new DatabaseSync(':memory:',{enableForeignKeyConstraints:false});
 const schema=objects.filter(o=>o.type==='table').concat(objects.filter(o=>o.type==='index'),objects.filter(o=>o.type==='trigger')).map(o=>o.sql+';').join('\n');
 const data="INSERT INTO app_auth_browsers(browser_hash,expires_at) VALUES('"+'a'.repeat(64)+"',1900000000000); INSERT INTO app_auth_browsers(browser_hash,expires_at) VALUES('"+'b'.repeat(64)+"',1900000000001);";
 db.exec(schema);db.exec(data);const rows=p.map(t=>normalize(db.prepare(t.sql).all()));db.close();
 checkLocalDump(schema+'\n'+data,p,rows);
 assert.throws(()=>checkLocalDump(schema,p,rows),/DATA_MISMATCH/);
 assert.throws(()=>checkLocalDump(schema+'\n'+data.replace('1900000000001','1900000000002'),p,rows),/DATA_MISMATCH/);
 assert.throws(()=>checkLocalDump(schema+'\n'+data+'\nCREATE TABLE extra (x);',p,rows),{message:'PROD_APAC_DUMP_CATALOG_MISMATCH'});
 assert.throws(()=>checkLocalDump(schema+'\nINSERT INTO synthetic_private_marker VALUES(1);',p,rows),{message:'PROD_APAC_DUMP_SQL_RESTORE'});
 assert.throws(()=>checkLocalDump(schema+'\n'+data,p,rows.map((r,i)=>i===0?[[['text','FF']]]:r)),/DATA_MISMATCH/);
 assert.throws(()=>compare([[['integer','31']]],[[['text','31']]]),/DATA_MISMATCH/);
 assert.throws(()=>compare([[1],[2]],[[2],[1]]),/DATA_MISMATCH/);
 assert.equal(reconcileState(rows,rows,true),'copied-and-verified');
 assert.equal(reconcileState(rows,rows,false),'data-or-integrity-mismatch');
 assert.equal(reconcileState([[1],[2]],[[2],[1]],true),'data-or-integrity-mismatch');
 assert.equal(reconcileState([[['integer','31']]],[[['text','31']]],true),'data-or-integrity-mismatch');
 assert.throws(()=>normalize(Array.from({length:2001},()=>({v:'[]'}))),/ROW_LIMIT/);
 assert.throws(()=>usage(p,p.map(()=>Array(2000).fill([]))),/ROW_LIMIT/);
 const now=Date.parse('2026-12-08T13:00:00Z'),q={observedAt:new Date(now).toISOString(),day:'2026-12-08',rowsRead:100,rowsWritten:100,withinReserve:true};
 quotaRoom(q,now,usage(p,rows));assert.throws(()=>quotaRoom({...q,rowsWritten:67999},now,usage(p,rows)));
 const revision='a'.repeat(40),permit=permitFor(revision,25,new Date(now+1800000).toISOString());
 assert.equal(wranglerConfig(permit.sourceId,'a'.repeat(32)).d1_databases[0].database_name,spec.database);
 assert.equal(wranglerConfig(permit.targetId,'a'.repeat(32)).d1_databases[0].database_name,spec.database+'-apac');
 assert.throws(()=>wranglerConfig('wrong','a'.repeat(32)),/DB_SCOPE/);
 assert.equal(permit.kind,'zs-prod-apac-reconcile-permit-v1');assert.equal(permit.failedRun,48091835340);
 const cmd=commands('/tmp/test');assert.equal(cmd.export[1],'export');assert.equal(cmd.export[2],spec.database);assert.equal(cmd.import[1],'execute');assert.equal(cmd.import[2],spec.database+'-apac');assert.ok(!cmd.export.includes('execute'));
 const list=[{name:spec.database,uuid:permit.sourceId},{name:spec.database+'-apac',uuid:permit.targetId}],wrap=result=>({success:true,result,result_info:{page:1,count:result.length,total_count:result.length,total_pages:1}});
 assert.ok(verifyDatabases(wrap(list)));assert.throws(()=>verifyDatabases(wrap(list.slice(0,1))));assert.throws(()=>verifyDatabases(wrap([list[0],{...list[1],uuid:permit.sourceId}])));
 const repo='hitoriojisan52/zenryoku-smash-staging',wf='.github/workflows/app-native-production-normal-closed.yml',id=357278270,rid=1459765623;
 const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(rid),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'migrate_apac',GITHUB_ACTOR_ID:String(id),GITHUB_ACTOR:'hitoriojisan52',GITHUB_WORKFLOW_REF:repo+'/'+wf+'@refs/heads/main',GITHUB_WORKFLOW_SHA:revision,GITHUB_SHA:revision,ZS_APP_PROD_EXPECTED_SHA:revision,GITHUB_RUN_ID:'100',GITHUB_RUN_NUMBER:'25',ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true'};
 const event={repository:{id:rid},sender:{id,login:'hitoriojisan52'},ref:'main',inputs:{expected_sha:revision,permit_record:'123',apac_data_migration:'true',ordinary_closed_update:'false',initial_release_version_upload:'false',initial_release_existing_version_deploy:'false',initial_release_line_menu_prepare:'false',initial_release_line_menu_inspect:'false'}};
 const iso=t=>new Date(t).toISOString(),comment=(i,body,at)=>({id:i,issue_url:'https://api.github.com/repos/'+repo+'/issues/517',author_association:'OWNER',user:{id,login:'hitoriojisan52',type:'User'},created_at:iso(at),updated_at:iso(at),body});
 const run={id:100,workflow_id:442113753,run_number:25,run_attempt:1,head_sha:revision,head_branch:'main',event:'workflow_dispatch',path:wf,status:'in_progress',conclusion:null,actor:{id},triggering_actor:{id},repository:{id:rid},head_repository:{id:rid},created_at:iso(now-1000)};
 const failed={id:48091835340,workflow_id:442113753,run_number:24,run_attempt:1,head_sha:'a3abc2b6a579d90c957f0e8afbaf954939565974',status:'completed',conclusion:'failure',updated_at:iso(now-3000)};
 const get=async p=>p.endsWith('/48091835340')?failed:p.endsWith('/7518565699')?comment(7518565699,'上記の実データ移行条件を承認します。既存の本番用Workflowと標準機能を再利用し',now-4000):p.endsWith('/123')?comment(123,JSON.stringify(permit),now-2000):run;
 const args={env,event,get,proveMain:()=>true,clock:()=>now};const auth=await authorize(args);await auth.check();auth.local();
 await assert.rejects(()=>authorize({...args,env:{...env,GITHUB_RUN_ATTEMPT:'2'}}),/AUTH/);
 await assert.rejects(()=>authorize({...args,event:{...event,inputs:{...event.inputs,ordinary_closed_update:'true'}}}),/AUTH/);
 await assert.rejects(()=>authorize({...args,env:{...env,GITHUB_RUN_NUMBER:'24'}}));
 await assert.rejects(()=>authorize({...args,proveMain:()=>false}),/MAIN/);
 await assert.rejects(()=>authorize({...args,get:async p=>p.endsWith('/123')?comment(123,JSON.stringify({...permit,targetId:permit.sourceId}),now-2000):get(p)}),/PERMIT/);
 await assert.rejects(()=>authorize({...args,get:async p=>p.endsWith('/123')?comment(123,JSON.stringify({...permit,kind:'zs-prod-apac-copy-permit-v1'}),now-2000):get(p)}),/PERMIT/);
 await assert.rejects(()=>authorize({...args,get:async p=>p.endsWith('/48091835340')?{...failed,conclusion:'success'}:get(p)}),/FAILED_RUN/);
 // Every pre-import witness remains mandatory; fixed helper codes survive
 // sanitization and arbitrary error strings never reach the report.
 const observed=[],log=(name,value)=>observed.push([name,value]);
 for(const [stage,code,reason] of [
  ['SOURCE_BOOKMARK','PRODUCTION_REGISTRATION_EVIDENCE_NO_GO_REST_RATE_STALE','RATE_STALE'],
  ['TARGET_EMPTY','PRODUCTION_REGISTRATION_EVIDENCE_NO_GO_REST_RATE','RATE_SAMPLE'],
  ['TARGET_BOOKMARK','synthetic private SQL/credential marker','UNKNOWN'],
  ['CLOSURE','PRODUCTION_VERSION_RESET_NO_GO_REST_LIMIT_UNKNOWN','REST_LIMIT_UNKNOWN'],
  ['DATABASES','PRODUCTION_UPLOAD_DIAGNOSTIC_NO_GO_INVENTORY','INVENTORY'],
  ['QUOTA','ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA','D1_QUOTA_NO_DATA'],
  ['AUTH','synthetic secret','UNKNOWN'],
  ['RATE','PRODUCTION_REGISTRATION_EVIDENCE_NO_GO_REST_RATE','RATE_SAMPLE']
 ]){
  await assert.rejects(()=>remoteStage(stage,async()=>{throw Error(code)},log),{message:'PROD_APAC_PREIMPORT_'+stage+'_'+reason});
  assert.deepEqual(observed.pop(),['PREIMPORT_CHECK_FAILED',{stage,reason}]);
 }
 await assert.rejects(()=>remoteStage('TARGET_EMPTY',()=>compare([[1]],[[2]]),log),{message:'PROD_APAC_DATA_MISMATCH'});
 assert.deepEqual(observed.pop(),['PREIMPORT_CHECK_FAILED',{stage:'TARGET_EMPTY',reason:'APAC_CHECK'}]);
 await assert.rejects(()=>remoteStage('arbitrary private marker',async()=>true,log),{message:'PROD_APAC_DIAGNOSTIC_SCOPE'});
 assert.equal(await remoteStage('QUOTA',async()=>42,log),42);assert.deepEqual(observed,[]);
 console.log('GEN69 fixed migration offline checks PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
