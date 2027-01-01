'use strict';
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const candidate=require('../scripts/q29-read-index-catalog.cjs'),c=require('../scripts/production-t01-catalog.cjs');
const p=candidate.productionCatalogPlan();
function fixture(stage=false){
 const inventory=stage?candidate.stageCatalogPlan():p;
 const d=new DatabaseSync(':memory:');
 const overlay=require('../d1-staging/app-native/ledger-integrity.mjs').ledgerIntegrityDefinitions;
 const names=new Set(overlay.map(x=>x[0]));
 d.exec('PRAGMA foreign_keys=ON');
 for(const t of ['table','index','view','trigger'])for(const r of inventory.before.filter(x=>x.type===t&&!names.has(x.name)))d.exec(r.sql);
 // Fictional compact state; no real user values. Schema reconstruction itself
 // is tested against every exact T01 catalog object. No remote I/O.
 const seed="INSERT INTO zs_app_business_production_guard VALUES('ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1',1);INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES('MEM-0','fixture','U"+'a'.repeat(32)+"',1,1);INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready','MEM-0',1,'ADMIN-OP','2025-01-01T00:00:00Z');INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,status,version,created_by_member_id) VALUES('OPEN','2025-01-01','fixture',0,'opening','confirmed',1,'MEM-0');UPDATE app_setup_state SET state='ready',opening_row_id='OPEN',generation=2,operation_id='OP-SYN-opening',updated_at='2025-01-01T00:00:01Z' WHERE singleton_key='app'";
 d.exec(stage?seed.replace('zs_app_business_production_guard','zs_app_business_stage_guard').replace('ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1','ZS_APP_NATIVE_BUSINESS_STAGE_20261124'):seed);
 for(const [_,ddl] of overlay)d.exec(ddl);
 d.exec('INSERT INTO app_native_ledger_integrity VALUES(1,0,0,0)');
 const browser='b'.repeat(64);
 d.prepare('INSERT INTO app_auth_browsers(browser_hash,expires_at) VALUES(?,?)').run(browser,9999999999);
 const insert=d.prepare("INSERT INTO app_liff_sessions(session_hash,challenge_hash,browser_hash,access_hash,subject_ciphertext,csrf_hash,expires_at,revoked_at) VALUES(?,?,?,?,?,?,?,?)");
 for(let i=1;i<=6;i++){const challenge=String(i+6).padStart(64,'0');d.prepare('INSERT INTO app_liff_challenges(challenge_hash,browser_hash,expires_at) VALUES(?,?,?)').run(challenge,browser,9999999999);insert.run(String(i).repeat(64),challenge,browser,String(i+12).padStart(64,'0'),'fixture-only','c'.repeat(64),9999999999,i%2?null:1);}
 const op=d.prepare("INSERT INTO app_smash_admin_operations VALUES(?,?,?,?,?,?,?,?)");
 for(let i=1;i<=4;i++)op.run('F'+i,'F','f'.repeat(64),i===4?'other':'managedUr','2027-01-01','{}','{}',JSON.stringify({cardId:'UR-'+i,cancelled:i===2}));
 return d;
}
const tx=(d,statements)=>{d.exec('BEGIN');try{for(const s of statements)d.prepare(s.sql).all(...s.params);d.exec('COMMIT');}catch(e){d.exec('ROLLBACK');throw e;}};
function rows(d){return ['app_liff_sessions','app_smash_admin_operations','app_native_ledger_integrity','app_setup_state'].map(t=>d.prepare('SELECT * FROM '+t+' ORDER BY 1').all());}
assert.equal(p.before.length,319);assert.equal(p.after.length,321);
assert.equal(candidate.inspectOverlay([]),'absent');
assert.equal(candidate.inspectOverlay(candidate.definitions),'installed');
for(const wrong of [[candidate.definitions[0]],[{...candidate.definitions[0],sql:'CREATE INDEX bad'},candidate.definitions[1]],[candidate.definitions[1],candidate.definitions[0]]])assert.throws(()=>candidate.inspectOverlay(wrong));
const d=fixture(),counts=d.prepare(candidate.countSql).get(),before=rows(d);
assert.deepEqual({...counts},{liffRows:6,adminRows:4,liveRows:3,managedRows:2});
const plan=candidate.productionPlan(counts);
assert.equal(plan.remoteAuthorized,false);assert.equal(plan.retryAllowed,false);
assert.equal(candidate.classifyProductionCatalog(d.prepare(c.query).all()),'absent');
const envelope=rows=>({success:true,result:[{success:true,results:rows,meta:{rows_read:420,rows_written:0}}]});
assert.equal(candidate.verifyProductionCatalog(envelope(p.before)).readIndexMode,'absent');
assert.equal(candidate.verifyProductionCatalog(envelope(p.after)).readIndexMode,'installed');
for(const bad of [{success:false,result:[]},{...envelope(p.after),errors:[{message:'fictional'}]}, {success:true,result:[{...envelope(p.after).result[0],meta:{rows_read:100,rows_written:1}}]},envelope(p.after.slice(1)),envelope([...p.after,{type:'table',name:'rogue',tbl_name:'rogue',sql:'CREATE TABLE rogue(a)'}])])assert.throws(()=>candidate.verifyProductionCatalog(bad));

tx(d,plan.plan);assert.equal(candidate.classifyProductionCatalog(d.prepare(c.query).all()),'installed');
const raw=d.prepare(candidate.productionRawQuery().sql).all();
assert.ok(raw.length>321&&raw.length<512);
assert.equal(candidate.verifyProductionCatalog(envelope(raw)).readIndexMode,'installed');
const excess=[...raw];for(let i=raw.length;i<512;i++)excess.push({type:'index',name:'sqlite_autoindex_fixture_'+i,tbl_name:'fixture',sql:null});
assert.throws(()=>candidate.verifyProductionCatalog(envelope(excess)));
assert.throws(()=>candidate.verifyProductionCatalog(envelope([...raw,{type:'table',name:'sqlite_bad',tbl_name:'fixture',sql:null}])));

assert.deepEqual(rows(d),before);
assert.throws(()=>tx(d,plan.plan));assert.deepEqual(rows(d),before);
for(const [table,sql] of [
 ['wrong name','CREATE TABLE rogue_table(n INTEGER)'],['wrong definition','CREATE INDEX app_liff_sessions_live_browser ON app_liff_sessions(session_hash)'],['equivalent extra','CREATE INDEX other_idx ON app_liff_sessions(browser_hash) WHERE revoked_at IS NULL'],['changed count',"UPDATE app_liff_sessions SET revoked_at=1 WHERE revoked_at IS NULL"],['changed anchor','DELETE FROM zs_app_business_production_guard'],['uncertified','UPDATE app_native_ledger_integrity SET certified_revision=-1']]){
 const f=fixture();f.exec(sql);const original=f.prepare(c.query).all(),originalRows=rows(f);
 assert.throws(()=>tx(f,plan.plan),null,table);assert.deepEqual(f.prepare(c.query).all(),original);assert.deepEqual(rows(f),originalRows);f.close();
}
for(const bad of [{...counts,liffRows:-1},{...counts,liffRows:50001},{...counts,liveRows:10001},{...counts,managedRows:5}])assert.throws(()=>candidate.productionPlan(bad));
// Reuse the actual browser-bound revocation predicate, including the current
// session exclusion. Compare all rows before/after, not only row counts.
const revoke="UPDATE app_liff_sessions SET revoked_at=? WHERE browser_hash=? AND session_hash<>? AND revoked_at IS NULL";
assert.ok(require('node:fs').readFileSync(require('node:path').join(__dirname,'../d1-staging/app-native/long-session.mjs'),'utf8').includes(revoke));
const noIndex=fixture(),withIndex=fixture();
tx(withIndex,candidate.productionPlan(withIndex.prepare(candidate.countSql).get()).plan);
const args=[2,'b'.repeat(64),'1'.repeat(64)];
assert.ok(noIndex.prepare('EXPLAIN QUERY PLAN '+revoke).all(...args).some(r=>/SCAN app_liff_sessions/.test(r.detail)));
assert.ok(withIndex.prepare('EXPLAIN QUERY PLAN '+revoke).all(...args).some(r=>/SEARCH app_liff_sessions USING INDEX app_liff_sessions_live_browser/.test(r.detail)));
assert.equal(noIndex.prepare(revoke).run(...args).changes,2);
assert.equal(withIndex.prepare(revoke).run(...args).changes,2);
assert.deepEqual(rows(withIndex),rows(noIndex));
assert.equal(withIndex.prepare('SELECT revoked_at FROM app_liff_sessions WHERE session_hash=?').get(args[2]).revoked_at,null);
noIndex.close();withIndex.close();
d.close();
console.log('Exact two-index additive catalog, count/anchor/ledger fences, preserved fictional rows, wrong or partial schema and unknown-result replay refusal PASS');

const stage=candidate.stageCatalogPlan(),m=require('../scripts/q29-stage-entry-capacity.cjs'),stageDb=fixture(true),sc=stageDb.prepare(candidate.countSql).get(),sp=candidate.stagePlan(sc),sr=rows(stageDb);
assert.deepEqual({...sc},{liffRows:6,adminRows:4,liveRows:3,managedRows:2});assert.equal(sp.remoteAuthorized,false);assert.equal(sp.retryAllowed,false);
assert.equal(sp.plan.filter(x=>/^CREATE INDEX /.test(x.sql)).length,2);
assert.deepEqual(sp.reserve,{reads:20080,writes:1044});
const stageRaw=()=>stageDb.prepare(candidate.productionRawQuery().sql).all();
assert.equal(candidate.verifyStageCatalog(envelope(stageRaw()),'absent').rowsWritten,0);
assert.throws(()=>candidate.verifyStageCatalog(envelope(p.before),'absent'));
assert.throws(()=>candidate.verifyStageCatalog(envelope(stageRaw()),'installed'));
assert.throws(()=>candidate.verifyStageCatalog(envelope(stageRaw()),'unknown'));
assert.throws(()=>tx(stageDb,sp.plan.map(x=>x.sql===candidate.definitions[1].sql?{sql:'CREATE INDEX absent_table_idx ON absent_table(a)',params:[]}:x)));
assert.equal(candidate.verifyStageCatalog(envelope(stageRaw()),'absent').rowsWritten,0);assert.deepEqual(rows(stageDb),sr);
tx(stageDb,sp.plan);assert.equal(candidate.verifyStageCatalog(envelope(stageRaw()),'installed').rowsWritten,0);assert.deepEqual(rows(stageDb),sr);
assert.throws(()=>tx(stageDb,sp.plan));assert.deepEqual(rows(stageDb),sr);stageDb.close();
const wrongTarget=fixture();assert.throws(()=>tx(wrongTarget,sp.plan));wrongTarget.close();
for(const sql of [candidate.definitions[0].sql,'CREATE TABLE wrong_extra(x TEXT)',"UPDATE app_liff_sessions SET revoked_at=1 WHERE revoked_at IS NULL","UPDATE app_native_ledger_integrity SET certified_revision=-1","DELETE FROM zs_app_business_stage_guard"]){
 const f=fixture(true);f.exec(sql);const before=f.prepare(c.query).all(),data=rows(f);
 assert.throws(()=>tx(f,sp.plan));assert.deepEqual(f.prepare(c.query).all(),before);assert.deepEqual(rows(f),data);f.close();
}
(async()=>{
 const REPO='hitoriojisan52/zenryoku-smash-staging',main='a'.repeat(40),id='11111111-1111-1111-1111-111111111111',version='22222222-2222-2222-2222-222222222222',deployment='33333333-3333-3333-3333-333333333333',now=new Date('2027-01-02T01:45:00Z');
 const env={GITHUB_REPOSITORY:REPO,GITHUB_REPOSITORY_ID:'1459765623',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'issue_comment',GITHUB_RUN_ATTEMPT:'1',GITHUB_ACTOR_ID:'357278270',GITHUB_RUN_ID:'50',GITHUB_SHA:main,GITHUB_WORKFLOW_SHA:main,GITHUB_JOB:'apply',GITHUB_WORKFLOW_REF:REPO+'/'+m.INSTALL+'@refs/heads/main',ZS_APP_STAGE_ORIGIN:'https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev',ZS_APP_STAGE_READY:'true',ZS_APP_STAGE_ACCOUNT_ID:'5817f07a73dbb56011012074ce1b11c5',ZS_APP_STAGE_DB_ID:id,ZS_APP_STAGE_D1_TOKEN:'d'.repeat(32),ZS_APP_STAGE_WORKER_TOKEN:'w'.repeat(32),ZS_APP_STAGE_DO_METADATA_TOKEN:'m'.repeat(32),ZS_APP_STAGE_ANALYTICS_TOKEN:'a'.repeat(32),GH_TOKEN:'g'.repeat(32)};
 const inputs={expected_sha:main,expected_deployment:deployment,expected_version:version,stage_run_id:'41',permit_record:'101'};
 const issue={number:745,state:'open'},realId={id:1459765623,full_name:REPO},permit=mode=>({id:101,user:{id:357278270},author_association:'OWNER',issue_url:'https://api.github.com/repos/'+REPO+'/issues/745',body:m.permitText(inputs,mode),created_at:'2027-01-02T01:43:00Z',updated_at:'2027-01-02T01:43:00Z'});
 const ev=mode=>({sender:{id:357278270},repository:realId,action:'created',issue,comment:permit(mode)});
 const original=ev('read-index-install');assert.equal(m.authorize(env,original).mode,'read-index-install');assert.equal(m.authorize(env,ev('read-index-inspect')).mode,'read-index-inspect');
 for(const e of [{...env,GITHUB_RUN_ATTEMPT:'2'},{...env,GITHUB_WORKFLOW_SHA:'b'.repeat(40)},{...env,GITHUB_JOB:'offline'},{...env,GITHUB_REPOSITORY_ID:'2'},{...env,ZS_APP_STAGE_ACCOUNT_ID:'a'.repeat(32)},{...env,GITHUB_WORKFLOW_REF:REPO+'/'+m.INSPECT+'@refs/heads/main'}])assert.throws(()=>m.authorize(e,original));
 for(const e of [{...original,issue:{number:731,state:'open'}},{...original,issue:{...issue,state:'closed'}},{...original,issue:{...issue,pull_request:{}}},{...original,comment:{...original.comment,body:original.comment.body+' '}},{...original,sender:{id:2}},ev('install')])assert.throws(()=>m.authorize(env,e));
 for(const bad of [{...permit('read-index-install'),author_association:'MEMBER'},{...permit('read-index-install'),updated_at:now.toISOString()},{...permit('read-index-install'),created_at:'2027-01-02T00:00:00Z'},{...permit('read-index-install'),issue_url:'https://api.github.com/repos/'+REPO+'/issues/731'}])assert.throws(()=>m.verifyPermit(m.authorize(env,original),bad,now.getTime()));
 async function provider({mode='read-index-install',installed=false,partial=false,unknown=false,overBudget=false,lowQuota=false,duplicate=false,changedVersion=false,mainMismatch=false,countDrift=false,secondFail=false,malformedRead=false}={}){
  const a=fixture(true),before=rows(a);if(installed)tx(a,candidate.stagePlan(a.prepare(candidate.countSql).get()).plan);if(partial)a.exec(candidate.definitions[0].sql);
  if(overBudget){const ins=a.prepare("INSERT INTO app_smash_admin_operations VALUES(?,?,?,?,?,?,?,?)");a.exec('BEGIN');for(let n=0;n<4600;n++)ins.run('B'+n,'F','f'.repeat(64),'other','2027-01-01','{}','{}','{}');a.exec('COMMIT');}
  const e=ev(mode),comment=e.comment;let writes=0,bookmarks=0,readCalls=0;
  const stageRun={id:41,head_sha:mainMismatch?'b'.repeat(40):main,path:'.github/workflows/app-native-business-stage.yml',repository:realId,head_repository:realId,head_branch:'main',status:'completed',conclusion:'success',run_attempt:1,updated_at:'2027-01-02T01:40:00Z'};
  const current={id:50,head_sha:main,path:m.INSTALL,repository:realId,head_repository:realId,head_branch:'main',event:'issue_comment',display_title:'Q29 A03 stage '+mode+' 101',status:'in_progress',conclusion:null,run_attempt:1,actor:{id:357278270},triggering_actor:{id:357278270}};
  const response=result=>({ok:true,redirected:false,json:async()=>result}),cf=result=>response({success:true,result});
  const fetcher=async(url,o)=>{
   if(url.endsWith('/issues/comments/101'))return response(comment);
   if(url.endsWith('/actions/runs/41'))return response(stageRun);if(url.endsWith('/actions/runs/50'))return response(current);
   if(url.includes('/jobs?'))return response({total_count:1,jobs:[{name:'manual-new-business-stage-only',status:'completed',conclusion:'success',steps:[{name:'Dedicated approved stage action',conclusion:'success'}]}]});
   if(url.includes('/runs?branch='))return response(duplicate?{total_count:2,workflow_runs:[current,{...current,id:51,display_title:'Q29 A03 stage '+mode+' 102'}]}:{total_count:1,workflow_runs:[current]});
   if(url.endsWith('/deployments'))return cf({deployments:[{id:deployment,versions:[{version_id:changedVersion?'44444444-4444-4444-4444-444444444444':version,percentage:100}]}]});
   if(url.endsWith('/settings'))return cf({bindings:[{name:'APP_NATIVE_BFF_DB',type:'d1',id},{name:'APP_NATIVE_TOURNAMENT_ENTRY_ENABLED',type:'plain_text',text:'true'},{name:'APP_NATIVE_ENTRY_TRANSFER_COMPUTE',type:'durable_object_namespace',class_name:'EntryTransferCompute',namespace_id:'b'.repeat(32)}]});
   if(url.includes('/workers/durable_objects/namespaces?'))return response({success:true,result:[{script:'zenryoku-smash-app-native-business-stage',class:'EntryTransferCompute',id:'b'.repeat(32),use_sqlite:true}],result_info:{page:1,per_page:100,count:1,total_count:1,total_pages:1}});
   if(url.endsWith('/health'))return new Response(JSON.stringify({ok:true,service:'business-stage-schedule',d1:true,businessEnabled:false,scheduleEnabled:true}),{headers:{'x-zs-q29-source-revision':main,'x-zs-q29-ledger-mode':'certified','x-zs-entry-transfer-do':'active'}});
   if(url.includes('/time_travel/bookmark?')){bookmarks++;if(countDrift&&bookmarks===1)a.exec('UPDATE app_liff_sessions SET revoked_at=1 WHERE revoked_at IS NULL');return cf({bookmark:'fictional-time-travel-bookmark'});}
   if(url.endsWith('/database/'+id))return cf({name:'zenryoku-smash-app-native-business-stage-d1',uuid:id,file_size:5000000});
   if(url.endsWith('/query')){
    assert.equal(o.headers.authorization,'Bearer '+env.ZS_APP_STAGE_D1_TOKEN);
    const plan=JSON.parse(o.body).batch,isWrite=plan.some(s=>/^CREATE INDEX /.test(s.sql));
    if(isWrite){writes++;assert.equal(plan.filter(s=>/^CREATE INDEX /.test(s.sql)).length,2);}else{readCalls++;assert(plan.every(s=>s.sql.startsWith('SELECT ')));}
    a.exec('SAVEPOINT mock');
    let out;
    try{out=plan.map(s=>{if(secondFail&&s.sql===candidate.definitions[1].sql)throw Error('second DDL fixture');const q=a.prepare(s.sql);const results=q.columns().length?q.all(...s.params):(q.run(...s.params),[]);return{success:true,results,meta:{rows_read:1,rows_written:q.columns().length?0:1}}});a.exec('RELEASE mock');}
    catch(e){a.exec('ROLLBACK TO mock; RELEASE mock');throw e;}
    if(isWrite&&unknown)throw Error('result lost');
    if(malformedRead&&!isWrite)out[0].results[0].type=null;
    return cf(out);
   }
   throw Error('unexpected fixture endpoint');
  };
  const expectedFail=partial||unknown||overBudget||lowQuota||duplicate||changedVersion||mainMismatch||countDrift||secondFail||malformedRead||installed&&mode==='read-index-install';
  try{
   let result,error;try{result=await m.run({env,event:e,fetcher,assertMain:x=>assert.equal(x,main),quota:async()=>({day:'2027-01-02',observedAt:now.toISOString(),withinReserve:!lowQuota,rowsRead:100,rowsWritten:0}),clock:()=>now,report:()=>{}});}catch(e){error=e;}
   if(expectedFail){
    assert(error,'expected runner failure');assert.equal(writes,unknown||countDrift||secondFail?1:0);
    if(unknown||countDrift||secondFail)assert.match(error.message,/RESULT_UNKNOWN_NO_RETRY/);
    if(overBudget)assert.match(error.message,/INDEX_BUDGET/);if(duplicate)assert.match(error.message,/PRIOR_ATTEMPT/);if(mainMismatch)assert.match(error.message,/INDEX_STAGE_REVISION/);
    if(lowQuota)assert.match(error.message,/QUOTA/);if(changedVersion)assert.match(error.message,/ACTIVE_VERSION/);
    if(unknown)assert.equal(candidate.inspectOverlay(a.prepare(candidate.inventorySql).all()),'installed');
    if(secondFail||countDrift)assert.equal(candidate.inspectOverlay(a.prepare(candidate.inventorySql).all()),'absent');
   }else{
    if(error)throw error;assert.equal(result.retryAllowed,false);
    assert.equal(result.classification,mode==='read-index-inspect'&&!installed?'READ_INDEX_ABSENT_NO_RETRY':'READ_INDEX_INSTALLED_RETAIN');
    assert.equal(writes,mode==='read-index-inspect'?0:1);assert.equal(bookmarks,mode==='read-index-inspect'?0:2);assert.deepEqual(rows(a),before);
    assert.equal(readCalls,mode==='read-index-inspect'?1:2);
   }
  }finally{a.close();}
 }
 await provider();await provider({mode:'read-index-inspect'});await provider({mode:'read-index-inspect',installed:true});await provider({mode:'read-index-inspect',partial:true});await provider({installed:true});await provider({partial:true});await provider({unknown:true});await provider({overBudget:true});await provider({lowQuota:true});await provider({duplicate:true});await provider({changedVersion:true});await provider({mainMismatch:true});await provider({countDrift:true});await provider({secondFail:true});await provider({malformedRead:true});
 console.log('Read-index stage 2-index atomic overlay and mocked once-only scope, read-only inspect, wrong/partial/drift/budget/unknown result refusal PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
