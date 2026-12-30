'use strict';
// Offline fixture. No external network or credentials; actual SQLite executes
// the exact production candidate ledger statements and the installation batch.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const m=require('../scripts/q29-stage-ledger-migration.cjs');
const {ledgerNamespaceSql,stageLedgerEnvironment,stageLedgerFetch,stageLedgerScheduled,Q29_STAGE_ORIGIN}=require('../d1-staging/app-native/stage-ledger-rollout.mjs');
const {ledgerEpoch}=require('../d1-staging/app-native/ledger-integrity.mjs');
const {changeLedger,readLedger}=require('../d1-staging/app-native/ledger.mjs');
const repo='hitoriojisan52/zenryoku-smash-staging',main='a'.repeat(40),id='1'.repeat(8)+'-1111-1111-1111-'+'1'.repeat(12),version=id.replace(/1/g,'2'),deployment=id.replace(/1/g,'3'),sub='U'+'a'.repeat(32);
const now=new Date('2026-12-30T01:00:00.000Z');
const inputs={expected_sha:main,stage_run_id:'123',expected_deployment:deployment,expected_version:version,permit_record:'456'};
const env={GITHUB_REPOSITORY:repo,GITHUB_REF:'refs/heads/main',GITHUB_WORKFLOW_REF:repo+'/'+m.WORKFLOW+'@refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_ACTOR_ID:'357278270',GITHUB_RUN_ID:'789',GITHUB_SHA:main,ZS_APP_STAGE_ACCOUNT_ID:'a'.repeat(32),ZS_APP_STAGE_DB_ID:id,ZS_APP_STAGE_D1_TOKEN:'d'.repeat(50),ZS_APP_STAGE_WORKER_TOKEN:'w'.repeat(50),ZS_APP_STAGE_ANALYTICS_TOKEN:'a'.repeat(50),GH_TOKEN:'g'.repeat(50),ZS_APP_STAGE_ORIGIN:Q29_STAGE_ORIGIN,ZS_APP_STAGE_READY:'true'};
const event={inputs,sender:{id:357278270},repository:{full_name:repo},ref:'main'};
const comment={id:456,user:{id:357278270},issue_url:'https://api.github.com/repos/'+repo+'/issues/1261',body:m.permitText(inputs),created_at:'2026-12-30T00:55:00.000Z',updated_at:'2026-12-30T00:55:00.000Z'};
const stage={id:123,head_sha:main,path:'.github/workflows/app-native-business-stage.yml',repository:{full_name:repo},head_branch:'main',status:'completed',conclusion:'success',run_attempt:1,updated_at:'2026-12-30T00:45:00Z'};
const stageJobs={total_count:1,jobs:[{name:'manual-new-business-stage-only',status:'completed',conclusion:'success',steps:[{name:'Dedicated approved stage action',conclusion:'success'}]}]};
const current={id:789,path:m.WORKFLOW,head_sha:main,repository:{full_name:repo},head_branch:'main',event:'workflow_dispatch',run_attempt:1,actor:{id:357278270},triggering_actor:{id:357278270}};
const priorRuns={total_count:1,workflow_runs:[current]};
const stateSql='SELECT revision,certified_revision,write_open FROM app_native_ledger_integrity WHERE singleton=1';
function fixture({productionCatalog=false}={}){
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
 if(productionCatalog){
  for(const type of ['table','index','view','trigger'])for(const o of require('../scripts/q29-production-ledger-catalog.cjs').catalogPlan().before.filter(x=>x.type===type))sql.exec(o.sql);
  sql.exec("INSERT INTO zs_app_business_production_guard(marker,auth_only) VALUES('ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1',1)");
 }else{
 for(const f of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/app-native/schedule-confirm-guards-candidate.sql','d1-staging/app-native/schedule-delete-guards-candidate.sql','d1-staging/app-native/schedule-parking-migration-candidate.sql','d1-staging/app-native/receipt-guards-candidate.sql'])sql.exec(fs.readFileSync(path.resolve(__dirname,'..',f),'utf8'));
 sql.exec("CREATE TABLE zs_app_business_stage_guard(marker TEXT,auth_only INTEGER); INSERT INTO zs_app_business_stage_guard VALUES('ZS_APP_NATIVE_BUSINESS_STAGE_20261124',1)");
 }
 sql.prepare('INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,?,?,1,1)').run('MEM-0','架空',sub);
 if(productionCatalog)sql.exec("INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready','MEM-0',1,'ADMIN-OP','2025-01-01T00:00:00Z'); INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,status,version,created_by_member_id) VALUES('OPEN','2025-01-01','開始',0,'opening','confirmed',1,'MEM-0'); UPDATE app_setup_state SET state='ready',opening_row_id='OPEN',generation=2,operation_id='OP-SYN-opening',updated_at='2025-01-01T00:00:01Z' WHERE singleton_key='app'");
 else sql.exec("INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,status,version) VALUES('OPEN','2025-01-01','開始',0,'opening','confirmed',1); INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,opening_row_id,generation,operation_id,updated_at) VALUES('app','ready','MEM-0','OPEN',2,'OP-SYN-opening','2025-01-01T00:00:00Z')");
 let failure=null;
 const execute=ss=>{sql.exec('SAVEPOINT b');try{const r=ss.map(({sql:s,params:v})=>{
  if(failure&&s.includes(failure))throw Error('fixture failure');const st=sql.prepare(s),out=st.columns().length?st.all(...v):(st.run(...v),[]);
  return {success:true,results:out,meta:{rows_read:1,rows_written:st.columns().length?0:1}};
 });sql.exec('RELEASE b');return r;}catch(e){sql.exec('ROLLBACK TO b; RELEASE b');throw e;}};
 const db={prepare(s){const bind=(...v)=>({sql:s,params:v,first:async()=>sql.prepare(s).get(...v)||null,all:async()=>({success:true,results:sql.prepare(s).all(...v)})});return {...bind(),bind};},async batch(ss){return execute(ss);}};
 const runtime={APP_NATIVE_BFF_ORIGIN:Q29_STAGE_ORIGIN,APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'false',ZS_APP_STAGE_AUTH_ONLY:'true',ZS_APP_STAGE_CRON_ENABLED:'true',APP_NATIVE_BFF_DB:db};
 const ctx={db,verifiedLineSubject:sub,auditHmacKey:'x'.repeat(64),now:new Date('2026-12-30T01:00:00Z')};
 return {sql,db,ctx,runtime,execute,read:async ss=>execute(ss).map(x=>x.results),failAt:x=>{failure=x;},ledger:()=>JSON.stringify(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all()),inventory:()=>sql.prepare(ledgerNamespaceSql).all(),close:()=>sql.close()};
}
const req=new Request(Q29_STAGE_ORIGIN+'/d1-app/v1/health'),info={revision:main};
const mockHandler=async()=>Response.json({ok:true,service:'business-stage-schedule',d1:true,scheduleEnabled:true,businessEnabled:false});
async function mainTest(){
 // Owner, exact fixed main/workflow, one-use record, previously successful stage deployment.
 const c=m.authorize(env,event);m.verifyPermit(c,comment,now.getTime());m.verifyRun(c,stage,stageJobs,current,priorRuns);
 for(const e of [{...env,GITHUB_RUN_ATTEMPT:'2'},{...env,GITHUB_ACTOR_ID:'1'},{...env,ZS_APP_STAGE_ORIGIN:'https://production.invalid'},{...env,GITHUB_SHA:'b'.repeat(40)},{...env,ZS_APP_STAGE_WORKER_TOKEN:env.ZS_APP_STAGE_D1_TOKEN}])assert.throws(()=>m.authorize(e,event));
 for(const x of [{...comment,body:comment.body+' '},{...comment,updated_at:now.toISOString()},{...comment,user:{id:1}},{...comment,created_at:'2026-12-29T00:00:00Z'}])assert.throws(()=>m.verifyPermit(c,x,now.getTime()));
 assert.throws(()=>m.verifyRun(c,stage,stageJobs,{...current,triggering_actor:{id:1}},priorRuns));
 assert.throws(()=>m.verifyRun(c,stage,stageJobs,current,{total_count:2,workflow_runs:[current,current]}));
 const f=fixture();
 const add={action:'add',operationId:'OP-Q29-BOOT-0001',rowId:'O-Q29-BOOT-0001',date:'2026-12-29',kind:'other',label:'架空',income:200,expense:0};
 await changeLedger({...f.ctx,body:add});
 const prior=f.ledger(),legacy=await stageLedgerEnvironment(f.runtime);assert.equal(legacy.mode,'legacy');assert.equal(legacy.env.APP_NATIVE_LEDGER_INTEGRITY_V1,undefined);
 assert.equal((await stageLedgerFetch(req,f.runtime,mockHandler,info)).headers.get('x-zs-q29-ledger-mode'),'legacy');
 const plan=await m.prepareInstallation(f.read);assert.equal(plan.rows,2);assert.equal(f.inventory().length,0);assert.equal(f.ledger(),prior);
 // Failure after one DDL: all schema and data changes must roll back.
 f.failAt('CREATE INDEX ix_native_ledger_last_confirmed');assert.throws(()=>f.execute(plan.plan));f.failAt(null);
 assert.equal(f.inventory().length,0);assert.equal(f.ledger(),prior);
 // Concurrent legitimate old write after the plan: stale exact preimage fails.
 const edit={...add,action:'edit',operationId:'OP-Q29-BOOT-EDIT1',expectedVersion:1,income:300};
 await changeLedger({...f.ctx,body:edit});const newer=f.ledger();assert.throws(()=>f.execute(plan.plan));
 assert.equal(f.inventory().length,0);assert.equal(f.ledger(),newer);
 const plan2=await m.prepareInstallation(f.read);f.execute(plan2.plan);assert.equal(f.ledger(),newer);
 assert.deepEqual({...f.sql.prepare(stateSql).get()},{revision:0,certified_revision:0,write_open:0});
 // Legacy in-flight request cannot use a stale write batch after schema activation.
 await assert.rejects(legacy.env.APP_NATIVE_BFF_DB.batch([legacy.env.APP_NATIVE_BFF_DB.prepare("UPDATE ledger_rows SET label='stale' WHERE row_id='OPEN'").bind()]));
 assert.equal(f.ledger(),newer);
 // Even a pre-bridge batch without an overlay guard is rejected atomically.
 await assert.rejects(f.db.batch([f.db.prepare("UPDATE app_setup_state SET generation=3 WHERE singleton_key='app'").bind(),f.db.prepare("UPDATE ledger_rows SET label='stale pre-bridge' WHERE row_id='OPEN'").bind()]));
 assert.equal(f.sql.prepare("SELECT generation FROM app_setup_state WHERE singleton_key='app'").get().generation,2);
 assert.equal(f.ledger(),newer);
 const active=await stageLedgerEnvironment(f.runtime);assert.equal(active.mode,'certified');assert.equal(active.env.APP_NATIVE_LEDGER_INTEGRITY_V1,'true');assert.equal(await ledgerEpoch(active.env.APP_NATIVE_BFF_DB),0);
 assert.equal((await stageLedgerFetch(req,f.runtime,mockHandler,info)).headers.get('x-zs-q29-ledger-mode'),'certified');
 let cronMode;await stageLedgerScheduled({cron:'fixture'},f.runtime,async(c,e)=>{cronMode=e.APP_NATIVE_LEDGER_INTEGRITY_V1;});assert.equal(cronMode,'true');
 const confirmed=await readLedger({...f.ctx,db:active.env.APP_NATIVE_BFF_DB,body:{month:'2026-12'}});assert.equal(confirmed.data.closingBalance,300);
 await changeLedger({...f.ctx,db:active.env.APP_NATIVE_BFF_DB,body:{...add,operationId:'OP-Q29-BOOT-0002',rowId:'O-Q29-BOOT-0002',income:100}});
 assert.equal((await readLedger({...f.ctx,db:active.env.APP_NATIVE_BFF_DB,body:{month:'2026-12'}})).data.closingBalance,400);
 assert.equal(m.recoveryClass(f.inventory(),f.sql.prepare(stateSql).all(),'certified'),'CERTIFIED_RETAIN_COMPATIBLE_VERSION');
 await assert.rejects(m.prepareInstallation(f.read)); // never recertify or replay
 assert.throws(()=>f.sql.exec("UPDATE ledger_rows SET label='raw' WHERE row_id='OPEN'"));f.sql.exec("UPDATE app_native_ledger_integrity SET revision=revision+1");
 assert.equal((await stageLedgerFetch(req,f.runtime,mockHandler,info)).status,503);
 assert.equal(m.recoveryClass(f.inventory(),f.sql.prepare(stateSql).all(),'certified'),'STOP');
 const dirty=await stageLedgerEnvironment(f.runtime);assert.equal(dirty.mode,'certified');await assert.rejects(readLedger({...f.ctx,db:dirty.env.APP_NATIVE_BFF_DB,body:{month:'2026-12'}}));
 f.close();
 // Corrupt and partial/out-of-scope state stop, not legacy fallback.
 const partial=fixture();partial.sql.exec('CREATE TABLE app_native_ledger_integrity(x TEXT)');
 await assert.rejects(stageLedgerEnvironment(partial.runtime));assert.equal(m.recoveryClass(partial.inventory(),[],'legacy'),'STOP');partial.close();
 const broken=fixture();broken.sql.exec("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,balance_yen,kind,status,version) VALUES('O-BAD-0000001','2026-12-01','bad',1,999,'other','open',1)");
 await assert.rejects(m.prepareInstallation(broken.read));assert.equal(broken.inventory().length,0);broken.close();
 // Long existing ledger already over 512KB, with valid immutable add receipts.
 const big=fixture(),insert=big.sql.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,balance_yen,kind,status,version,created_by_member_id) VALUES(?,?,?,1,?,'other','confirmed',1,'MEM-0')"),
  audit=big.sql.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'ledger.change','MEM-0','2026-12-30T00:00:00Z',?,?)");
 big.sql.exec('BEGIN');
 for(let k=1;k<=5000;k++){const rowId='O-Q29-LONG-'+String(k).padStart(8,'0'),op='OP-Q29-LONG-'+String(k).padStart(8,'0'),date=new Date(Date.UTC(2025,0,1+k%360)).toISOString().slice(0,10);
  // Fixed date order by ID makes sequential cumulative balance exact.
  insert.run(rowId,'2025-12-31','架空'+'備'.repeat(100),k);
  audit.run(op,rowId,JSON.stringify({requestHash:'a'.repeat(64),before:null,after:{row_id:rowId},response:{operationId:op,rowId,action:'add'}}));
 }big.sql.exec('COMMIT');
 const oldBig=big.ledger();assert.ok(Buffer.byteLength(oldBig)>512000);
 const large=await m.prepareInstallation(big.read);assert.equal(large.rows,5001);assert.ok(large.bytes<=m.MAX_BATCH_BYTES);
 big.execute(large.plan);assert.equal(big.ledger(),oldBig);assert.equal(big.sql.prepare(stateSql).get().certified_revision,0);
 const largeEnv=await stageLedgerEnvironment(big.runtime);
 assert.equal((await readLedger({...big.ctx,db:largeEnv.env.APP_NATIVE_BFF_DB,body:{month:'2026-12'}})).data.closingBalance,5000);
 console.log('Q29 existing 5,001 rows atomic installation plan bytes='+large.bytes+' statements='+large.statementCount);
 big.close();
 // Same production-like route using only a fictional fetcher, with transport
 // unknown checked after actual commit. No remote writes or retries.
 const simulate=async({lost=false,quotaBad=false,quotaLate=false,staleQuota=false,pointMismatch=false,wrongVersion=false,inspect=false,recoveryState='absent'}={})=>{
  const f=fixture(),calls={write:0,read:0,backup:0,quota:0},secretless='fixture';
  let lostOnce=lost;
  const activeEnv=inspect?{...env,GITHUB_WORKFLOW_REF:repo+'/'+m.RECOVERY_WORKFLOW+'@refs/heads/main'}:env;
  const activeComment=inspect?{...comment,body:m.permitText(inputs,'inspect')}:comment,activeRun=inspect?{...current,path:m.RECOVERY_WORKFLOW}:current;
  if(inspect&&['certified','dirty'].includes(recoveryState)){f.execute((await m.prepareInstallation(f.read)).plan);if(recoveryState==='dirty')f.sql.exec("UPDATE app_native_ledger_integrity SET revision=revision+1");}
  if(inspect&&recoveryState==='partial')f.sql.exec('CREATE TABLE app_native_ledger_integrity(x TEXT)');
  const response=(result,status=200)=>new Response(JSON.stringify(result),{status,headers:{'content-type':'application/json'}});
  const cf=x=>response({success:true,result:x});
  const fetcher=async(url,opt={})=>{
   const u=new URL(url),p=u.pathname;
   if(u.origin===Q29_STAGE_ORIGIN)return stageLedgerFetch(req,f.runtime,mockHandler,info);
   if(u.hostname==='api.github.com'){
    if(p.endsWith('/issues/comments/456'))return response(activeComment);
    if(p.endsWith('/actions/runs/123/jobs'))return response(stageJobs);
    if(p.endsWith('/actions/runs/123'))return response(stage);
    if(p.endsWith('/actions/runs/789'))return response(activeRun);
    if(p.includes('/actions/workflows/'))return response({total_count:1,workflow_runs:[activeRun]});
   }else if(u.hostname==='api.cloudflare.com'){
    if(p.endsWith('/deployments'))return cf({deployments:[{id:deployment,versions:[{version_id:wrongVersion?id:version,percentage:100}]}]});
    if(p.endsWith('/settings'))return cf({bindings:[{name:'APP_NATIVE_BFF_DB',type:'d1',id}]});
    if(p.endsWith('/time_travel/bookmark')){calls.backup++;assert.equal(u.searchParams.get('timestamp'),now.toISOString());return cf({bookmark:pointMismatch&&calls.backup===2?'fictional-backup-point-02':'fictional-backup-point-01'});}
    if(p.endsWith('/d1/database/'+id))return cf({name:'zenryoku-smash-app-native-business-stage-d1',uuid:id});
    if(p.endsWith('/query')){
     const {batch}=JSON.parse(opt.body);assert.ok(batch.every(s=>s.params.every(v=>typeof v==='string')));
     const write=batch.some(s=>s.sql.startsWith('CREATE '));
     if(write)calls.write++;else calls.read++;
     const results=f.execute(batch);if(write&&lostOnce){lostOnce=false;throw Error('fictional lost response');}
     return cf(results);
    }
   }throw Error(secretless+' unexpected route '+p);
  };
  const quota=async()=>({withinReserve:!(quotaBad||++calls.quota===2&&quotaLate),day:'2026-12-30',observedAt:new Date(now.getTime()-(staleQuota&&calls.quota===2?61000:0)).toISOString(),rowsRead:100,rowsWritten:0}),logs=[];
  let value,error;try{value=await m.run({env:activeEnv,event,fetcher,assertMain:()=>{},quota,clock:()=>now,report:x=>logs.push(x)});}catch(e){error=e;}
  const overlay=f.inventory().length,state=overlay===7?f.sql.prepare(stateSql).get():null;f.close();
  return {calls,value,error,overlay,state,logs};
 };
 const ok=await simulate();assert.equal(ok.error,undefined);assert.equal(ok.calls.write,1);assert.equal(ok.overlay,7);assert.equal(ok.value.active,'certified');assert.equal(ok.calls.quota,2);assert.equal(ok.calls.backup,2);
 const lost=await simulate({lost:true});assert.match(lost.error.message,/RESULT_UNKNOWN_NO_RETRY/);assert.equal(lost.calls.write,1);assert.equal(lost.overlay,7);assert.equal(lost.state.certified_revision,0);
 for(const bad of [{quotaBad:true},{wrongVersion:true},{quotaLate:true},{staleQuota:true},{pointMismatch:true}]){const r=await simulate(bad);assert.ok(r.error);assert.equal(r.calls.write,0);assert.equal(r.overlay,0);}
 for(const [recoveryState,classification] of [['absent','UNCHANGED_LEGACY_NO_RETRY'],['certified','CERTIFIED_RETAIN_COMPATIBLE_VERSION'],['dirty','STOP'],['partial','STOP']]){
  const r=await simulate({inspect:true,recoveryState});assert.equal(r.error,undefined);assert.equal(r.value.classification,classification);assert.equal(r.calls.write,0);assert.equal(r.calls.backup,0);
 }
 // Exact UPDATE FROM query-plan preflight must not accept a full-table scan.
 assert.throws(()=>m.verifyPlan([{detail:'SCAN ledger_rows'}]),/SQL_QUERY_PLAN/);
 console.log('Q29 stage migration: fixed owner/permit/version/quota, atomic DDL+certification, concurrent rollback, legacy transition fence, compatible recovery, lost ACK no retry, no live calls PASS');
}
if(require.main===module)mainTest().catch(e=>{console.error(e);process.exitCode=1;});
module.exports=mainTest;
module.exports.fixture=fixture;
