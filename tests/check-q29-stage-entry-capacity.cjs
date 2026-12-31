'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite'),{createHash}=require('node:crypto');
const m=require('../scripts/q29-stage-entry-capacity.cjs'),w=require('../scripts/tournament-entry-deployment-witness.cjs'),load=require('../scripts/t01-stage-load-evidence.cjs');
const REPO='hitoriojisan52/zenryoku-smash-staging',main='a'.repeat(40),id='1'.repeat(8)+'-1111-1111-1111-'+'1'.repeat(12),version=id.replace(/1/g,'2'),deployment=id.replace(/1/g,'3'),now=new Date('2026-12-30T11:45:00Z');
const env={GITHUB_REPOSITORY:REPO,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'issue_comment',GITHUB_RUN_ATTEMPT:'1',GITHUB_ACTOR_ID:'357278270',GITHUB_RUN_ID:'50',GITHUB_SHA:main,GITHUB_WORKFLOW_REF:REPO+'/'+m.INSTALL+'@refs/heads/main',ZS_APP_STAGE_ORIGIN:'https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev',ZS_APP_STAGE_READY:'true',ZS_APP_STAGE_ACCOUNT_ID:'5817f07a73dbb56011012074ce1b11c5',ZS_APP_STAGE_DB_ID:id,ZS_APP_STAGE_D1_TOKEN:'d'.repeat(32),ZS_APP_STAGE_WORKER_TOKEN:'w'.repeat(32),ZS_APP_STAGE_DO_METADATA_TOKEN:'m'.repeat(32),ZS_APP_STAGE_ANALYTICS_TOKEN:'a'.repeat(32),GH_TOKEN:'g'.repeat(32)};
const event={inputs:{expected_sha:main,expected_deployment:deployment,expected_version:version,stage_run_id:'41',permit_record:'101'},ref:'main',sender:{id:357278270},repository:{full_name:REPO,id:1459765623},action:'created',issue:{number:731,state:'open'}};
const comment={id:101,user:{id:357278270},issue_url:'https://api.github.com/repos/'+REPO+'/issues/731',body:m.permitText(event.inputs,'install'),created_at:'2026-12-30T11:43:00Z',updated_at:'2026-12-30T11:43:00Z'};
event.comment={...comment,author_association:'OWNER'};
const f=load.fixture();
function fixture(){
 const d=new DatabaseSync(':memory:');
 d.exec("PRAGMA foreign_keys=ON;CREATE TABLE members(member_id TEXT PRIMARY KEY,line_user_id TEXT,active INTEGER,is_admin INTEGER);INSERT INTO members VALUES('fictional','U0',1,1);CREATE TABLE app_setup_state(singleton_key TEXT,state TEXT,generation INTEGER);INSERT INTO app_setup_state VALUES('app','ready',2);CREATE TABLE zs_app_business_stage_guard(marker TEXT,auth_only INTEGER);INSERT INTO zs_app_business_stage_guard VALUES('ZS_APP_NATIVE_BUSINESS_STAGE_20261124',1);CREATE TABLE app_smash_ticket_journal(operation_id TEXT,member_id TEXT,kind TEXT,source_id TEXT,delta INTEGER,at_raw TEXT)");
 d.exec(fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/tournament-entry-schema-candidate.sql'),'utf8'));d.exec(w.migrationSql());
 d.exec("INSERT INTO app_entry_tournaments(tournament_id,name,event_date,venue) VALUES('cup','架空','2027-05-01','架空')");
 const file=(kind,table,buf)=>{const h=createHash('sha256').update(buf).digest('hex');d.prepare('INSERT INTO app_entry_document_operations VALUES(?,?,?,?,?)').run(kind,'fictional','a'.repeat(64),JSON.stringify({_entryWriteVersion:2}),'2026-12-30T01:00:00Z');if(kind==='copy')d.prepare('INSERT INTO '+table+' VALUES(?,?,?,?,?,?,?,?,?)').run('cup',1,kind,2027,'b'.repeat(64),h,buf.toString('base64'),buf.length,1);else d.prepare('INSERT INTO '+table+' VALUES(?,?,?,?,?,?)').run('cup',1,kind,h,buf.toString('base64'),buf.length);};
 file('guidance','app_entry_guidance_originals',f.six[0]);file('original','app_entry_originals',f.six[1]);file('copy','app_entry_submission_copies',f.six[2]);
 d.exec("INSERT INTO app_entry_copy_originals VALUES('cup',1,1);INSERT INTO app_entry_document_operations VALUES('mark','fictional','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',json_object('_entryWriteVersion',2),'2026-12-30T01:00:00Z');INSERT INTO app_entry_submission_marks VALUES('cup',1,1,'submitted','','mark')");
 let failAt=null;
 function execute(plan){d.exec('SAVEPOINT t');try{const r=plan.map(p=>{if(failAt&&p.sql.includes(failAt))throw Error('fixture fail');const st=d.prepare(p.sql);const results=st.columns().length?st.all(...p.params):(st.run(...p.params),[]);return {success:true,results,meta:{rows_read:1,rows_written:st.columns().length?0:1}}});d.exec('RELEASE t');return r;}catch(e){d.exec('ROLLBACK TO t; RELEASE t');throw e}}
 return {d,execute,read:async plan=>execute(plan).map(x=>x.results),fail:x=>failAt=x,close:()=>d.close()};
}
(async()=>{
 const c=m.authorize(env,event);m.verifyPermit(c,comment,now.getTime());for(const e of [{...env,GITHUB_RUN_ATTEMPT:'2'},{...env,GITHUB_ACTOR_ID:'2'},{...env,ZS_APP_STAGE_ORIGIN:'https://production.invalid'},{...env,ZS_APP_STAGE_ACCOUNT_ID:'a'.repeat(32)},{...env,GITHUB_SHA:'b'.repeat(40)},{...env,ZS_APP_STAGE_WORKER_TOKEN:env.ZS_APP_STAGE_D1_TOKEN},{...env,ZS_APP_STAGE_DO_METADATA_TOKEN:undefined},{...env,ZS_APP_STAGE_DO_METADATA_TOKEN:env.ZS_APP_STAGE_WORKER_TOKEN},{...env,ZS_APP_STAGE_DO_METADATA_TOKEN:env.ZS_APP_STAGE_D1_TOKEN}])assert.throws(()=>m.authorize(e,event));
 for(const v of [{...comment,user:{id:1}},{...comment,body:comment.body+' '},{...comment,updated_at:now.toISOString()},{...comment,created_at:'2026-12-29T00:00:00Z'}])assert.throws(()=>m.verifyPermit(c,v,now.getTime()));
 const a=fixture();const pre=await m.prepare(a.read);assert.equal(pre.before.count,3);assert.equal(pre.before.raw,1572864);
 a.fail('CREATE VIEW app_entry_capacity_copies');assert.throws(()=>a.execute(pre.plan));a.fail(null);assert.equal(w.entrySchemaState(s=>a.d.prepare(s).all()),'current');
 // Receipt race immediately before migration invalidates the atomic preimage.
 a.d.exec("INSERT INTO app_entry_document_operations VALUES('race','fictional','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',json_object('_entryWriteVersion',2),'2026-12-30T01:00:00Z')");
 assert.throws(()=>a.execute(pre.plan));assert.equal(w.entrySchemaState(s=>a.d.prepare(s).all()),'current');
 const prepared=await m.prepare(a.read);a.execute(prepared.plan);const post=await m.snapshot(a.read,'capacity-upload','current',{digestOnly:true});assert.equal(post.count,3);assert.equal(post.digest,prepared.before.digest);assert.equal(post.raw,prepared.before.raw);assert.equal(a.d.prepare('SELECT count(*) n FROM app_entry_capacity_versions').get().n,0);
 assert.throws(()=>a.execute(prepared.plan));await assert.rejects(m.prepare(a.read));assert.equal(a.d.prepare('PRAGMA foreign_key_check').all().length,0);a.close();
 const existing=fixture();existing.d.exec(fs.readFileSync(w.capacityMigrationFile,'utf8'));const split=f.six[0],sh=createHash('sha256').update(split).digest('hex'),parts=Math.ceil(split.length/262143);existing.d.prepare('INSERT INTO app_entry_document_operations VALUES(?,?,?,?,?)').run('split','fictional','c'.repeat(64),JSON.stringify({_entryWriteVersion:2}),'2026-12-30T01:00:00Z');existing.d.prepare('INSERT INTO app_entry_capacity_versions(kind,tournament_id,version,operation_id,content_hash,size_bytes,part_count) VALUES(?,?,?,?,?,?,?)').run('guidance','cup',2,'split',sh,split.length,parts);for(let n=0;n<parts;n++)existing.d.prepare('INSERT INTO app_entry_capacity_parts VALUES(?,?,?)').run('split',n,split.subarray(n*262143,(n+1)*262143).toString('base64'));const ep=await m.prepare(existing.read);assert.equal(ep.version,'capacity');assert.equal(ep.plan.filter(x=>/^CREATE /.test(x.sql.replace(/^(?:\s|--[^\n]*(?:\n|$))+/,'').trim())).length,22);existing.execute(ep.plan);assert.equal(w.entrySchemaState(q=>existing.d.prepare(q).all()),'capacity-upload');assert.equal((await m.snapshot(existing.read,'capacity-upload','capacity',{digestOnly:true})).digest,ep.before.digest);existing.close();
 // Large archive: exact fence must block all three operations including
 // INSERT OR REPLACE even with recursive_triggers OFF, and no data truncation.
 const large=fixture();for(let i=2;i<=7;i++){const op='large'+i;large.d.prepare('INSERT INTO app_entry_document_operations VALUES(?,?,?,?,?)').run(op,'fictional','d'.repeat(64),JSON.stringify({_entryWriteVersion:2}),'2026-12-30T01:00:00Z');large.d.prepare('INSERT INTO app_entry_guidance_originals SELECT tournament_id,?, ?,content_hash,file_base64,size_bytes FROM app_entry_guidance_originals WHERE version=1').run(i,op);}
 await assert.rejects(()=>m.prepare(large.read),/RAW_BATCH_CAP_FENCE_REQUIRED/);const freeze=m.makeFence('current');large.d.exec('PRAGMA recursive_triggers=OFF');large.execute(freeze);
 assert.equal(large.d.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name GLOB 'zs_t01_archive_fence_*'").get().n,m.fenceDefinitions('current').length);
 for(const stmt of ["UPDATE app_entry_tournaments SET name='change' WHERE tournament_id='cup'","DELETE FROM app_entry_tournaments WHERE tournament_id='cup'","INSERT OR REPLACE INTO app_entry_tournaments(tournament_id,name,event_date,venue) VALUES('cup','change','2027-05-01','change')"])assert.throws(()=>large.d.exec(stmt),/T01_ARCHIVE_FROZEN/);
 const fz=await m.prepare(large.read,'current',{frozen:true});assert.equal(fz.before.count,9);assert.equal(fz.before.rawGuards.length,0);assert(fz.plan.length<=300);assert(Buffer.byteLength(JSON.stringify({batch:fz.plan}))<=4*1024*1024);
 large.fail('CREATE VIEW app_entry_capacity_copies');assert.throws(()=>large.execute(fz.plan));large.fail(null);assert.equal(w.entrySchemaState(s=>large.d.prepare(s).all()),'current');assert.throws(()=>large.d.exec("UPDATE app_entry_tournaments SET name='change'"),/T01_ARCHIVE_FROZEN/);
 large.execute(fz.plan);assert.equal(large.d.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name GLOB 'zs_t01_archive_fence_*'").get().n,0);assert.equal((await m.snapshot(large.read,'capacity-upload','current',{digestOnly:true})).digest,fz.before.digest);assert.equal(large.d.prepare('PRAGMA foreign_key_check').all().length,0);large.close();
 const tamper=fixture();tamper.execute(m.makeFence('current'));tamper.d.exec('DROP TRIGGER '+m.fenceDefinitions('current')[0][1]);await assert.rejects(()=>m.prepare(tamper.read,'current',{frozen:true}));assert.throws(()=>tamper.execute(m.clearFence('current')));tamper.close();
 const release=fixture();release.execute(m.makeFence('current'));release.execute(m.clearFence('current'));assert.equal(release.d.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name GLOB 'zs_t01_archive_fence_*'").get().n,0);release.close();
 const corrupt=fixture();corrupt.d.exec('DROP TRIGGER app_entry_guidance_original_no_update');corrupt.d.exec("UPDATE app_entry_guidance_originals SET file_base64='A'||substr(file_base64,2)");await assert.rejects(m.prepare(corrupt.read));corrupt.close();
 // Full mocked provider execution: owner/workflow, exact prior stage, quota,
 // bookmark readback, confirmed DDL and no retry on uncertain response.
 async function provider({unknown=false,inspect=false,quotaLow=false,doBad=false,dup=false,fenced=false,changedRuntime=false,unknownFence=false,failRead=false,retained=false,partialFence=false}={}){
  const a=fixture();let batchCalls=0,ddlCalls=0,restoreCalls=0,gets=0,fenceCalls=0,clearCalls=0;const stageRev=fenced?'b'.repeat(40):main;const e=inspect?{...env,GITHUB_WORKFLOW_REF:REPO+'/'+m.INSPECT+'@refs/heads/main'}:env;
  const permit=inspect?{...comment,body:m.permitText(event.inputs,'inspect')}:comment;const ev={...event,comment:{...permit,author_association:'OWNER'}};
  if(inspect){if(retained||partialFence){a.execute(m.makeFence('current'));if(partialFence)a.d.exec('DROP TRIGGER '+m.fenceDefinitions('current')[0][1]);}else a.execute((await m.prepare(a.read)).plan);}
  const stage={id:41,head_sha:stageRev,path:'.github/workflows/app-native-business-stage.yml',repository:{full_name:REPO},head_branch:'main',status:'completed',conclusion:'success',run_attempt:1,updated_at:'2026-12-30T11:40:00Z'};
  const current={id:50,head_sha:main,path:inspect?m.INSPECT:m.INSTALL,repository:{full_name:REPO},head_branch:'main',event:'issue_comment',display_title:'T01 stage '+(inspect?'inspect':'install')+' 101',run_attempt:1,actor:{id:357278270},triggering_actor:{id:357278270}};
  const response=result=>({ok:true,redirected:false,json:async()=>result});const cf=result=>response({success:true,result});
  const fetcher=async(url,o)=>{
   if(url.endsWith('/issues/comments/101'))return response(permit);
   if(url.includes('/compare/'))return response({status:'ahead',ahead_by:1,behind_by:0,total_commits:1,base_commit:{sha:stageRev},merge_base_commit:{sha:stageRev},files:[{filename:changedRuntime?'d1-staging/app-native/business-stage-worker.mjs':'scripts/q29-stage-entry-capacity.cjs',status:'modified'}]});
   if(url.endsWith('/actions/runs/41'))return response(stage);if(url.endsWith('/actions/runs/50'))return response(current);
   if(url.includes('/jobs?'))return response({total_count:1,jobs:[{name:'manual-new-business-stage-only',status:'completed',conclusion:'success',steps:[{name:'Dedicated approved stage action',conclusion:'success'}]}]});
   if(url.includes('/runs?branch='))return response(dup?{total_count:2,workflow_runs:[current,{...current,id:51,display_title:'T01 stage install 102'}]}:{total_count:1,workflow_runs:[current]});
   if(url.endsWith('/deployments')){assert.equal(o.headers.authorization,'Bearer '+env.ZS_APP_STAGE_WORKER_TOKEN);return cf({deployments:[{id:deployment,versions:[{version_id:version,percentage:100}]}]});}
   if(url.endsWith('/settings'))return cf({bindings:[{name:'APP_NATIVE_BFF_DB',type:'d1',id},{name:'APP_NATIVE_TOURNAMENT_ENTRY_ENABLED',type:'plain_text',text:'true'},{name:'APP_NATIVE_ENTRY_TRANSFER_COMPUTE',type:'durable_object_namespace',class_name:'EntryTransferCompute',namespace_id:'b'.repeat(32)}]});
   if(url.includes('/workers/durable_objects/namespaces?')){assert.equal(o.method,'GET');assert.equal(o.headers.authorization,'Bearer '+env.ZS_APP_STAGE_DO_METADATA_TOKEN);return response({success:true,result:[{script:'zenryoku-smash-app-native-business-stage',class:'EntryTransferCompute',id:(doBad?'c':'b').repeat(32),use_sqlite:true}],result_info:{page:1,per_page:100,count:1,total_count:1,total_pages:1}});}
   if(url.endsWith('/health'))return new Response(JSON.stringify({ok:true,service:'business-stage-schedule',d1:true,businessEnabled:false,scheduleEnabled:true}),{headers:{'x-zs-q29-source-revision':stageRev,'x-zs-q29-ledger-mode':'certified','x-zs-entry-transfer-do':'active'}});
   if(url.includes('/time_travel/bookmark?')){restoreCalls++;return cf({bookmark:'fictional-time-travel-bookmark'})}
   if(url.endsWith('/database/'+id))return cf({name:'zenryoku-smash-app-native-business-stage-d1',uuid:id,file_size:5000000});
   if(url.endsWith('/query')){const p=JSON.parse(o.body).batch;batchCalls++;const creates=p.some(x=>/^CREATE /.test(x.sql.replace(/^(?:\s|--[^\n]*(?:\n|$))+/,'').trim())),isFence=p.some(x=>x.sql.startsWith('CREATE TRIGGER zs_t01_archive_fence_')),isClear=!creates&&p.some(x=>x.sql.startsWith('DROP TRIGGER zs_t01_archive_fence_'));if(isFence)fenceCalls++;else if(isClear)clearCalls++;else if(creates)ddlCalls++;if(failRead&&fenceCalls&&!isFence&&!creates&&!isClear&&p.some(x=>x.sql.startsWith('SELECT rowid rid,')))throw Error('fixture reads unavailable');const result=a.execute(p);if(creates&&!isFence&&unknown||isFence&&unknownFence)throw Error('fictional result lost');return cf(result);}
   throw Error('unexpected url');
  };
  // Response.redirected false is the default; fake quota has exact UTC clock.
  try{const r=await m.run({env:e,event:ev,fetcher,assertMain:x=>assert.equal(x,main),quota:async()=>({day:'2026-12-30',observedAt:now.toISOString(),withinReserve:!quotaLow,rowsRead:100,rowsWritten:0}),clock:()=>now,report:()=>{}});assert(!unknown&&!quotaLow&&!doBad&&!dup&&!changedRuntime&&!unknownFence&&!failRead);assert.equal(ddlCalls,inspect?0:1);assert.equal(fenceCalls,fenced&&!inspect?1:0);assert.equal(restoreCalls,inspect?0:2);assert.equal(r.retryAllowed,false);if(retained)assert.equal(r.classification,'ARCHIVE_FENCE_RETAINED_NO_RETRY');if(partialFence)assert.equal(r.classification,'ARCHIVE_FENCE_UNRECOGNIZED_NO_RETRY');}catch(err){if(!unknown&&!quotaLow&&!doBad&&!dup&&!changedRuntime&&!unknownFence&&!failRead)throw err;assert.equal(ddlCalls,unknown?1:0);assert.match(err.message,quotaLow?/QUOTA/:doBad?/DO_NAMESPACE/:dup?/PRIOR_ATTEMPT/:changedRuntime?/STAGE_REVISION/:failRead?/READ_UNKNOWN/:/RESULT_UNKNOWN_NO_RETRY/);if(fenced){assert.equal(fenceCalls,changedRuntime||quotaLow||doBad||dup?0:1);assert.equal(clearCalls,failRead?1:0);}}
  finally{a.close();}
 }
 await provider();await provider({unknown:true});await provider({quotaLow:true});await provider({inspect:true});await provider({inspect:true,retained:true});await provider({inspect:true,partialFence:true});await provider({doBad:true});await provider({dup:true});await provider({fenced:true});await provider({fenced:true,changedRuntime:true});await provider({fenced:true,unknownFence:true});await provider({fenced:true,unknown:true});await provider({fenced:true,failRead:true});
 const b=await import('../d1-staging/app-native/tournament-entry-originals.mjs');assert.equal(b.guidanceBytes(f.pdfMax.toString('base64')).length,2097152);assert.throws(()=>b.guidanceBytes(f.pdfOver.toString('base64')));assert.equal(f.six.reduce((n,x)=>n+x.length,0),3145728);assert.equal(f.over.reduce((n,x)=>n+x.length,0),3145729);
 assert.equal(b.submissionBytes(f.xl.toString('base64')).length,1048576);assert.throws(()=>b.submissionBytes(f.xlOver.toString('base64')));assert.equal(b.preparedSubmissionBytes(f.zip.toString('base64'),2).length,1048576);assert.throws(()=>b.preparedSubmissionBytes(f.zipOver.toString('base64'),2));assert.deepEqual(load.fixture().manifest,f.manifest);
 const pins={origin:load.ORIGIN,worker:load.NAME,revision:main,deployment,version};
 const hs={'pdf-max-read':f.manifest.pdfMax,'pdf-max-member-read':f.manifest.pdfMax,'xlsx-max-read':f.manifest.xl,'split-zip-max-read':f.manifest.zip,...Object.fromEntries(f.manifest.six.map((h,i)=>['six-max-read-'+(i+1),h]))};
 const proof={...pins,provider:'cloudflare-real-time-invocation',sampled:false,noLine:true,noProduction:true,noRealPersonalData:true,preservation:true,quotaBefore:true,quotaAfter:true,concurrentDistinctOps:true,concurrentSameVersion:true,raceSingleCommit:true,cases:load.CASES.map(([name,route,status],i)=>({name,worker:load.NAME,version,ray:i.toString(16).padStart(16,'0'),method:'POST',path:'/d1-app/v1/tournament-entry/'+route,status,outcome:'ok',cpuTimeMs:5,wallTimeMs:100,knownResult:true,role:name==='pdf-max-member-read'?'member':'admin',noMutation:true,code:status===409?'conflict':'invalid_input',receiptMatched:true,contentHash:hs[name]}))};
 assert.equal(load.verifyPeakEvidence(proof,pins,f).cases,21);
 for(const change of [{sampled:true},{origin:'https://production.invalid'},{quotaAfter:false},{cases:proof.cases.slice(1)},{cases:proof.cases.map((x,i)=>i?x:{...x,cpuTimeMs:10})},{cases:proof.cases.map((x,i)=>i?x:{...x,cpuTimeMs:null})},{cases:proof.cases.map((x,i)=>i?x:{...x,ray:proof.cases[1].ray})}])assert.throws(()=>load.verifyPeakEvidence({...proof,...change},pins,f));
 const scope={fixtureId:'t01-fiction-abcdef123456',year:2027,isolated:true,noOutboundLine:true};
 const splitProof={tournamentId:scope.fixtureId+'-split',fictional:true,splitCount:2,originalVersion:1,registrationVersion:1,originalHash:f.manifest.xl,snapshotHash:'a'.repeat(64)};
 let invoked=0;
 const verifyIsolation=async()=>({verified:true,origin:load.ORIGIN,version,deployment,noOutboundLine:true,newFixtureIds:true,quota:true,memberSessionVerified:true,adminSessionVerified:true,publicationIsolated:true});
 const finish=async()=>({...await verifyIsolation(),preservation:true,sampled:false});
 const invoke=async({route,body,role})=>{
  const n=invoked++,label=body.operationId?.slice(scope.fixtureId.length+1),status=label?.includes('plus-one')?400:label==='concurrent-b'?409:200,ray=n.toString(16).padStart(16,'0');
  const trace={scriptName:load.NAME,scriptVersion:{id:version},outcome:'ok',cpuTimeMs:3,wallTimeMs:30,event:{request:{url:load.ORIGIN+'/d1-app/v1/tournament-entry/'+route,method:'POST',headers:{'x-zs-t01-trace':ray}},response:{status}}};
  let buf;if(route==='document-read'||route==='list'){buf=body.mode==='copy'?f.zip:body.mode==='original'?f.xl:body.tournamentId.endsWith('-six')?f.six[body.version-1]:f.pdfMax;}
  return {status,ray,trace,verifiedRole:role,data:buf?{fileBase64:buf.toString('base64')}:status===200?{operationId:body.operationId}:null,code:status===409?'conflict':'invalid_input'};
 };
 const raceReadback=async({fixtureId,operations,statuses})=>({fixtureId,beforeVersion:0,afterVersion:1,tournamentCount:1,attachmentCount:1,receiptCount:1,inFlight:false,samePair:true,noResend:true,unrelatedUnchanged:true,receiptOperation:operations[statuses.indexOf(200)],loserOperation:operations[1-statuses.indexOf(200)],loserReceiptAbsent:true,winnerHashMatched:true,winnerReceiptMatched:true,loserArchiveAbsent:true});
 const result=await load.runPeak({scope,pins,splitProof,invoke,verifyIsolation,finish,readback:async()=>true,raceReadback,fixtures:f});assert.equal(result.cases,21);assert.equal(invoked,21);
 invoked=0;await assert.rejects(load.runPeak({scope,pins,splitProof,invoke:async a=>{const r=await invoke(a);r.trace.cpuTimeMs=null;return r;},verifyIsolation,finish,readback:async()=>true,raceReadback,fixtures:f}));assert.equal(invoked,1);
 invoked=0;await assert.rejects(load.runPeak({scope,pins,splitProof,invoke,verifyIsolation:async()=>({...await verifyIsolation(),noOutboundLine:false}),finish,readback:async()=>true,raceReadback,fixtures:f}));assert.equal(invoked,0);
 // Stop at the very first mismatch; no later write is dispatched.
 for(const bad of ['hash','duplicate-ray','role','code']){
   invoked=0;await assert.rejects(load.runPeak({scope,pins,splitProof,invoke:async a=>{const r=await invoke(a);
    if(bad==='hash'&&invoked===2)r.data.fileBase64=Buffer.from('bad').toString('base64');
    if(bad==='duplicate-ray'&&invoked===2){r.ray='0000000000000000';r.trace.event.request.headers['x-zs-t01-trace']=r.ray;}
    if(bad==='role'&&a.role==='member')r.verifiedRole='admin';
    if(bad==='code'&&r.status===400)r.code='conflict';return r;},verifyIsolation,finish,readback:async()=>true,raceReadback,fixtures:f}));
   assert.equal(invoked,bad==='role'?4:bad==='code'?5:2);
 }
 invoked=0;let readbackCalls=0,finished=0,reconciled=0;
 const raceUnknown=await load.runPeak({scope,pins,splitProof,invoke:async a=>{const r=await invoke(a);if(a.body.operationId?.endsWith('concurrent-b')){r.status=503;r.trace.event.response.status=503;r.code='result_unknown';}return r;},verifyIsolation,finish:async()=>{finished++;return finish();},readback:async()=>{readbackCalls++;return true;},raceReadback:async()=>{reconciled++;throw Error('must not run automatically');},fixtures:f});
 assert.equal(raceUnknown.classification,'RACE_UNKNOWN_RESPONSE_STOP');assert.equal(raceUnknown.retryAllowed,false);assert.equal(invoked,21);assert.equal(finished,0);assert.equal(reconciled,0);
 // Explicit ordering: 503 first then delayed 200, and 200 first then
 // delayed 503. No per-request race readback or aggregate reconciliation.
 for(const unknownFirst of [true,false]){
  invoked=0;let raceReads=0,afterUnknownReads=0,unknownSeen=false,aggregateReads=0,finishCalls=0;
  let unblock;const wait=new Promise(r=>unblock=r);
  const stopped=await load.runPeak({scope,pins,splitProof,invoke:async a=>{
   const r=await invoke(a),isA=a.body.operationId?.endsWith('concurrent-a'),isB=a.body.operationId?.endsWith('concurrent-b');
   if(isA&&unknownFirst||isB&&!unknownFirst)await wait;
   if(isB){r.status=503;r.trace.event.response.status=503;r.code='result_unknown';unknownSeen=true;}
   if(isB&&unknownFirst||isA&&!unknownFirst)unblock();
   return r;
  },verifyIsolation,finish:async()=>{finishCalls++;return finish();},readback:async a=>{if(a.body.operationId?.includes('concurrent-')){raceReads++;if(unknownSeen)afterUnknownReads++;}return true;},raceReadback:async()=>{aggregateReads++;throw Error('must not reconcile');},fixtures:f});
  assert.equal(stopped.classification,'RACE_UNKNOWN_RESPONSE_STOP');assert.equal(stopped.retryAllowed,false);assert.deepEqual(stopped.statuses,[200,503]);assert.equal(invoked,21);assert.equal(raceReads,0);assert.equal(afterUnknownReads,0);assert.equal(aggregateReads,0);assert.equal(finishCalls,0);
 }
 // Two known responses permit exactly one post-pair proof; no per-request
 // readbacks, even when the first response arrives before its peer.
 invoked=0;let settled=0,raceReads=0,aggregateReads=0;let releaseKnown;const knownWait=new Promise(r=>releaseKnown=r);
 const known=await load.runPeak({scope,pins,splitProof,invoke:async a=>{const r=await invoke(a),isA=a.body.operationId?.endsWith('concurrent-a'),isB=a.body.operationId?.endsWith('concurrent-b');if(isB)await knownWait;if(isA||isB)settled++;if(isA)releaseKnown();return r;},verifyIsolation,finish,readback:async a=>{if(a.body.operationId?.includes('concurrent-'))raceReads++;return true;},raceReadback:async x=>{aggregateReads++;assert.equal(settled,2);return raceReadback(x);},fixtures:f});
 assert.equal(known.cases,21);assert.equal(raceReads,0);assert.equal(aggregateReads,1);
 const raceId=scope.fixtureId+'-race',operations=[scope.fixtureId+'-concurrent-a',scope.fixtureId+'-concurrent-b'],statuses=[200,503],rp=await raceReadback({fixtureId:raceId,operations,statuses});
 assert.equal(load.classifyRace({fixtureId:raceId,operations,statuses,proof:rp}).classification,'RACE_SINGLE_COMMIT_UNKNOWN_RESPONSE_NO_RETRY');
 assert.equal(load.classifyRace({fixtureId:raceId,operations,statuses,proof:{...rp,receiptCount:2}}).classification,'RACE_UNRESOLVED_STOP');
 assert.equal(load.classifyRace({fixtureId:raceId,operations,statuses,proof:{...rp,inFlight:true}}).classification,'RACE_UNRESOLVED_STOP');
 console.log('PASS T01 verification-only migration: owner and exact target, atomic DDL, receipt race, existing files and links/marks preserved, recovery inspect, quota, unknown outcome single dispatch; peak fixture and per-invocation evidence rejection (fictional only)');
})().catch(e=>{console.error(e);process.exitCode=1});

