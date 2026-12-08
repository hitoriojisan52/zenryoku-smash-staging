'use strict';
const assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
const {initialFriendshipSchemaPlan}=require('../scripts/app-native-production-last-access-schema.cjs');
const {plan,normalize,compare,usage,quotaRoom,verifyDatabases,permitFor,authorize,remoteStage,buildCopyBatch,verifyLocalBatch,valueSql,writeMetrics,oneShot}=require('../scripts/app-native-production-apac-migration.cjs');
const {spec}=require('../scripts/app-native-production-target.cjs');
(async()=>{
 const p=plan(),objects=initialFriendshipSchemaPlan().objects;assert.equal(p.length,61);
 const db=new DatabaseSync(':memory:',{enableForeignKeyConstraints:false});
 const {buildPlan,localBatch}=require('../scripts/app-native-production-schema.cjs');
 const ident=n=>'"'+n.replaceAll('"','""')+'"';
 for(const o of objects.filter(o=>o.type==='table'||o.type==='index').sort((a,b)=>a.type===b.type?0:a.type==='table'?-1:1))db.exec(o.sql);
 // Reuse all existing fictional initialization seeds, plus a real-schema
 // parent/child relationship, a sparse rowid and quoted/NUL text.
 for(const [table,seed] of Object.entries(buildPlan().expected.rows))for(const row of seed){
  const cols=Object.keys(row);db.prepare('INSERT INTO '+ident(table)+' ('+cols.map(ident).join(',')+') VALUES ('+cols.map(()=>'?').join(',')+')').run(...cols.map(k=>row[k]));
 }
 const browser=db.prepare('INSERT INTO app_auth_browsers(rowid,browser_hash,expires_at) VALUES(?,?,?)');
 browser.run(3,'a'.repeat(64),1900000000000);
 browser.run(19,'b'.repeat(64),1900000000001);
 db.prepare('INSERT INTO app_auth_attempts(state_hash,browser_hash,nonce_hash,verifier_ciphertext,verifier_iv,expires_at) VALUES(?,?,?,?,?,?)').run('c'.repeat(64),'b'.repeat(64),'d'.repeat(64),"synthetic ';\u0000文字",'fictional-iv',1900000000001);
 for(const o of objects.filter(o=>o.type==='trigger'))db.exec(o.sql);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 const rows=p.map(t=>normalize(db.prepare(t.sql).all()));
 const browserIndex=p.findIndex(t=>t.name==='app_auth_browsers');
 assert.ok(p[browserIndex].columns.includes('rowid'));
 assert.equal(rows[browserIndex].length,2);
 const missingParent=structuredClone(rows);missingParent[browserIndex].pop();
 db.close();
 const prepared=buildCopyBatch(rows);
 verifyLocalBatch(rows,prepared);
 assert.ok(prepared.batch.length<=600&&Buffer.byteLength(prepared.body)<=500000);
 assert.throws(()=>verifyLocalBatch(missingParent,buildCopyBatch(missingParent)),/LOCAL_BATCH|LOCAL_INTEGRITY/);
 const replay=new DatabaseSync(':memory:');
 localBatch(replay,prepared.batch);
 assert.throws(()=>localBatch(replay,prepared.batch));
 compare(p.map(t=>normalize(replay.prepare(t.sql).all())),rows);
 replay.close();
 const rollback=new DatabaseSync(':memory:');
 assert.throws(()=>localBatch(rollback,[...prepared.batch.slice(0,-1),{sql:"SELECT json_extract('synthetic_failure','$.ok')",params:[]}]));
 assert.equal(rollback.prepare("SELECT COUNT(*) AS n FROM sqlite_master").get().n,0);
 rollback.close();
 const params=[];
 assert.equal(valueSql(['integer',Buffer.from('-9223372036854775808').toString('hex').toUpperCase()],params),'CAST(? AS INTEGER)');
 assert.deepEqual(params,['-9223372036854775808']);
 assert.equal(valueSql(['text','0027FF'],[]),"CAST(X'0027FF' AS TEXT)");
 assert.equal(valueSql(['blob','00FF'],[]),"X'00FF'");
 assert.equal(valueSql(['null',null],[]),'NULL');
 const types=new DatabaseSync(':memory:');
 types.exec('CREATE TABLE typed(i INTEGER,r REAL,t TEXT,b BLOB,n TEXT)');
 const values=[['integer','39323233333732303336383534373735383037'],['real','0.12345678901234567'],['text','0027FF'],['blob','00FF'],['null',null]],typeParams=[];
 types.prepare('INSERT INTO typed VALUES('+values.map(v=>valueSql(v,typeParams)).join(',')+')').run(...typeParams);
 const actual=types.prepare("SELECT hex(CAST(i AS BLOB)) AS i,typeof(i) AS it,typeof(r) AS rt,hex(CAST(t AS BLOB)) AS t,hex(b) AS b,typeof(n) AS nt FROM typed").get();
 assert.deepEqual({...actual},{i:values[0][1],it:'integer',rt:'real',t:'0027FF',b:'00FF',nt:'null'});
 types.close();
 assert.throws(()=>valueSql(['text',"00' OR 1"],[]),/HEX/);
 assert.throws(()=>valueSql(['integer',Buffer.from('9223372036854775808').toString('hex').toUpperCase()],[]),/INTEGER/);
 assert.throws(()=>valueSql(['real','Inf'],[]),/REAL/);
 const b={success:true,result:prepared.batch.map(x=>({success:true,results:x.sql.startsWith('SELECT CASE WHEN (')?[{authorized:1}]:[],meta:{rows_read:0,rows_written:0}}))};
 assert.deepEqual(writeMetrics(b,prepared.batch),{reads:0,writes:0});
 assert.throws(()=>writeMetrics({...b,result:b.result.slice(1)},prepared.batch),/BATCH_RESPONSE/);
 assert.throws(()=>writeMetrics({...b,result:[{...b.result[0],results:[{authorized:0}]},...b.result.slice(1)]},prepared.batch),/BATCH_GUARD/);
 let attempts=0;const send=oneShot(async()=>{attempts++;throw Error('synthetic secret')});
 await assert.rejects(send,/BATCH_RESULT_UNKNOWN_NO_RETRY/);
 await assert.rejects(send,/WRITE_REPEAT/);assert.equal(attempts,1);
 assert.throws(()=>compare([[['integer','31']]],[[['text','31']]]),/DATA_MISMATCH/);
 assert.throws(()=>compare([[1],[2]],[[2],[1]]),/DATA_MISMATCH/);
 assert.throws(()=>normalize(Array.from({length:2001},()=>({v:'[]'}))),/ROW_LIMIT/);
 assert.throws(()=>usage(p,p.map(()=>Array(2000).fill([]))),/ROW_LIMIT/);
 const now=Date.parse('2026-12-08T13:00:00Z'),q={observedAt:new Date(now).toISOString(),day:'2026-12-08',rowsRead:100,rowsWritten:100,withinReserve:true};
 quotaRoom(q,now,usage(p,rows));assert.throws(()=>quotaRoom({...q,rowsWritten:67999},now,usage(p,rows)));
 const revision='a'.repeat(40),permit=permitFor(revision,28,new Date(now+1800000).toISOString());
 assert.equal(permit.kind,'zs-prod-apac-rest-batch-permit-v1');assert.equal(permit.reconcileRun,48105895126);
 const list=[{name:spec.database,uuid:permit.sourceId},{name:spec.database+'-apac',uuid:permit.targetId}],wrap=result=>({success:true,result,result_info:{page:1,count:result.length,total_count:result.length,total_pages:1}});
 assert.ok(verifyDatabases(wrap(list)));assert.throws(()=>verifyDatabases(wrap(list.slice(0,1))));assert.throws(()=>verifyDatabases(wrap([list[0],{...list[1],uuid:permit.sourceId}])));
 const repo='hitoriojisan52/zenryoku-smash-staging',wf='.github/workflows/app-native-production-normal-closed.yml',id=357278270,rid=1459765623;
 const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(rid),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'migrate_apac',GITHUB_ACTOR_ID:String(id),GITHUB_ACTOR:'hitoriojisan52',GITHUB_WORKFLOW_REF:repo+'/'+wf+'@refs/heads/main',GITHUB_WORKFLOW_SHA:revision,GITHUB_SHA:revision,ZS_APP_PROD_EXPECTED_SHA:revision,GITHUB_RUN_ID:'100',GITHUB_RUN_NUMBER:'28',ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true'};
 const event={repository:{id:rid},sender:{id,login:'hitoriojisan52'},ref:'main',inputs:{expected_sha:revision,permit_record:'123',apac_data_migration:'true',ordinary_closed_update:'false',initial_release_version_upload:'false',initial_release_existing_version_deploy:'false',initial_release_line_menu_prepare:'false',initial_release_line_menu_inspect:'false'}};
 const iso=t=>new Date(t).toISOString(),comment=(i,body,at)=>({id:i,issue_url:'https://api.github.com/repos/'+repo+'/issues/517',author_association:'OWNER',user:{id,login:'hitoriojisan52',type:'User'},created_at:iso(at),updated_at:iso(at),body});
 const run={id:100,workflow_id:442113753,run_number:28,run_attempt:1,head_sha:revision,head_branch:'main',event:'workflow_dispatch',path:wf,status:'in_progress',conclusion:null,actor:{id},triggering_actor:{id},repository:{id:rid},head_repository:{id:rid},created_at:iso(now-1000)};
 const prior={id:48105895126,workflow_id:442113753,run_number:27,run_attempt:1,head_sha:'15fa0fd83067799ddab75884d38afd08b29eacbc',status:'completed',conclusion:'success',updated_at:iso(now-6000)};
 const proof=comment(7524507992,'run48105895126 #27 attempt1 state=empty sourceRows=60 retryAllowed=false',now-5000);
 const get=async p=>p.endsWith('/48105895126')?prior:p.endsWith('/7524507992')?proof:p.endsWith('/7532365522')?comment(7532365522,'既存の本番DB構築処理を再利用したREST API一括登録方式への変更および実データ移行を承認します。',now-4000):p.endsWith('/123')?comment(123,JSON.stringify(permit),now-2000):run;
 const args={env,event,get,proveMain:()=>true,clock:()=>now};const auth=await authorize(args);await auth.check();auth.local();
 await assert.rejects(()=>authorize({...args,env:{...env,GITHUB_RUN_ATTEMPT:'2'}}),/AUTH/);
 await assert.rejects(()=>authorize({...args,event:{...event,inputs:{...event.inputs,ordinary_closed_update:'true'}}}),/AUTH/);
 await assert.rejects(()=>authorize({...args,env:{...env,GITHUB_RUN_NUMBER:'27'}}));
 await assert.rejects(()=>authorize({...args,proveMain:()=>false}),/MAIN/);
 await assert.rejects(()=>authorize({...args,get:async p=>p.endsWith('/123')?comment(123,JSON.stringify({...permit,targetId:permit.sourceId}),now-2000):get(p)}),/PERMIT/);
 await assert.rejects(()=>authorize({...args,get:async p=>p.endsWith('/123')?comment(123,JSON.stringify({...permit,kind:'zs-prod-apac-copy-permit-v1'}),now-2000):get(p)}),/PERMIT/);
 await assert.rejects(()=>authorize({...args,get:async p=>p.endsWith('/48105895126')?{...prior,conclusion:'failure'}:get(p)}),/RECONCILE_RUN/);
 await assert.rejects(()=>authorize({...args,get:async p=>p.endsWith('/7524507992')?{...proof,body:'state=unknown'}:get(p)}),/RECONCILE_RUN/);
 await assert.rejects(()=>authorize({...args,get:async p=>p.endsWith('/123')?comment(123,JSON.stringify({...permit,kind:'zs-prod-apac-reconcile-permit-v2'}),now-2000):get(p)}),/PERMIT/);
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
