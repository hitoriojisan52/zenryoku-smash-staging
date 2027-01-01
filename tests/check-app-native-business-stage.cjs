'use strict';
const assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
const d=require('../scripts/app-native-business-stage.cjs');
const readReduction=require('./check-stage-witness-read-reduction.cjs');
require('./check-1172-cash-count-entry.cjs');
require('./check-match-scoreboard-1172.cjs');
require('./check-stage-parking-schema-shape.cjs');
require('./check-stage-parking-history-witness.cjs');
(async()=>{
 await require('./check-miniapp-menu-return.cjs');
 await require('./check-stage-entry-transfer-do.cjs').run();
 await import('./check-schedule-parking.mjs');
 await import('./check-stage-parking-extended.mjs');
 await import('./check-stage-parking-delete-real.mjs');
 await import('./check-miniapp-menu.mjs');
 await require('./check-miniapp-menu-client-diagnostic.cjs')();
 await import('./check-stage-practice-reward-schedule.mjs');
 // #1172: valid post-auto participation locks must explain each version,
 // not relax the publication or ledger witness. No reads for exact legacy version.
 {
  const crypto=require('node:crypto'),key='a'.repeat(64),id='PR-synthetic-lock',subject='U'+'1'.repeat(32),actor='member-1';
  const sign=parts=>crypto.createHmac('sha256',key).update(JSON.stringify(parts)).digest('hex');
  const op='AUTO-'+crypto.createHash('sha256').update('schedule.auto|'+id+'|1').digest('hex');
  const rec={requestHash:sign(['schedule.auto',id,1]),expectedVersion:1,response:{practiceId:id,action:'auto_confirm',version:2,ledgerCreated:true}};
  const x={practice_id:id,practice_date:'2026-12-21',ledger_date:'2026-12-21',version:4,participation_locked:0,enabled:1,actor_member_id:null,created_by_member_id:null,publish_operation_id:op,operation_id:op,kind:'practice',result_json:JSON.stringify(rec),audit_rowid:10,timestamp_raw:'2026-12-21T00:00:00.000Z'};
  const mk=(v,locked,rowid)=>({audit_rowid:rowid,operation_id:'synthetic-lock-'+rowid,operation:'schedule.participation-lock',actor_member_id:actor,subject,target_id:id,timestamp_raw:'2026-12-21T00:00:01.000Z',result_json:JSON.stringify({requestHash:sign(['schedule.participation-lock',subject,id,v,locked]),expectedVersion:v,response:{practiceId:id,action:'participation-lock',version:v+1,participationLocked:locked}})});
  const rows=[mk(2,true,11),mk(3,false,12)],verify=(v=x,a=rows,k=key)=>d.verifyCurrentAutoPublication(v,(p,c)=>{assert.equal(p,id);assert.equal(c,10);return a;},k);
  assert.equal(verify(),true);
  assert.equal(d.verifyCurrentAutoPublication({...x,version:2},()=>{throw Error('unnecessary read');},null),true);
  for(const bad of [rows.slice(1),[rows[1],rows[0]],[rows[0],{...rows[1],audit_rowid:11}],[rows[0],{...rows[1],subject:'U'+'2'.repeat(32)}],[rows[0],{...rows[1],operation:'schedule.edit'}],[rows[0],{...rows[1],target_id:'PR-other-id'}],[rows[0],{...rows[1],timestamp_raw:'2026-12-20T00:00:00.000Z'}],[rows[0],{...rows[1],result_json:JSON.stringify({...JSON.parse(rows[1].result_json),requestHash:'0'.repeat(64)})}]])assert.equal(verify(x,bad),false);
  assert.equal(verify({...x,participation_locked:1}),false);
  assert.equal(verify({...x,version:5}),false);
  assert.equal(verify({...x,ledger_date:'2026-12-22'}),false);
  assert.equal(verify({...x,operation_id:'AUTO-incorrect',publish_operation_id:'AUTO-incorrect'}),false);
  assert.equal(verify({...x,result_json:JSON.stringify({...rec,requestHash:'0'.repeat(64)})}),false);
  assert.equal(verify(x,rows,'b'.repeat(64)),false);
 }
 // #1154: accept only well-formed participation-lock audit receipts.
 {
  const wdb=new DatabaseSync(':memory:');
  wdb.exec(`CREATE TABLE operation_audit(operation_id TEXT, operation TEXT, actor_member_id TEXT, timestamp_raw TEXT, target_id TEXT, result_json TEXT);
   CREATE TABLE members(member_id TEXT); CREATE TABLE withdrawal_history(member_id TEXT,state TEXT);
   CREATE TABLE practices(practice_id TEXT,version INTEGER); CREATE TABLE practice_delete_archive_chunks(practice_id TEXT,status TEXT);
   INSERT INTO members VALUES('member-1'); INSERT INTO withdrawal_history VALUES('former-1','completed');
   INSERT INTO practices VALUES('PR-schedule1',3),('PR-stale001',1);
   INSERT INTO practice_delete_archive_chunks VALUES('PR-archived1','completed'),('PR-invalid1','failed');`);
  const write=wdb.prepare('INSERT INTO operation_audit VALUES(?,?,?,?,?,?)'), check=wdb.prepare(d.scheduleParticipationLockWitnessSql());
  const response={action:'participation-lock',practiceId:'PR-schedule1',participationLocked:true,version:2};
  function count({id='op-123456789',operation='schedule.participation-lock',actor='member-1',at='2026-12-18T07:50:00.000Z',target='PR-schedule1',body={}}={}){
   wdb.exec('DELETE FROM operation_audit');
   const payload={requestHash:'a'.repeat(64),expectedVersion:1,response:{...response,practiceId:target},...body};
   write.run(id,operation,actor,at,target,typeof body==='string'?body:JSON.stringify(payload));
   return check.get().bad;
  }
  assert.equal(check.get().bad,0);
  for(const good of [{},{actor:'former-1',target:'PR-archived1'},{body:{response:{...response,participationLocked:false}}}])
   assert.equal(count(good),0);
  for(const bad of [{id:'too-short'},{actor:null},{actor:'unknown'},{at:'bad'},{target:'PR-invalid1'},{target:'PR-stale001'},
    {target:'PR-missing1'},{body:'{'},{body:{requestHash:'g'.repeat(64)}},{body:{expectedVersion:'1'}},
    {body:{response:{...response,practiceId:'PR-other000'}}},{body:{response:{...response,version:3}}},
    {body:{response:{...response,action:'edit'}}},{body:{response:{...response,participationLocked:1}}},
    {body:{response:{...response,participationLocked:null}}}]) assert.equal(count(bad),1,JSON.stringify(bad));
  assert.equal(count({operation:'schedule.edit',body:'{'}),0);
  wdb.close();
  console.log('Schedule participation-lock deployment witness: legitimate history accepted and malformed history rejected PASS');
 }
 // #906: one-time linked validation bot proof; no other activation or quota exception.
 {
  const f=require('../scripts/member-friendship-deploy.cjs'),bot='U'+'b'.repeat(32),c={channel:'2012771887',messaging:{channel:'2012782629'},origin:'https://example.invalid'};
  const env={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_ID:'1234',GITHUB_SHA:'a'.repeat(40),GITHUB_WORKFLOW_REF:'hitoriojisan52/zenryoku-smash-staging/.github/workflows/app-native-business-stage.yml@refs/heads/main',ZS_APP_STAGE_MODE:'update-schedule',ZS_APP_STAGE_SETUP_ACTIVATION:'20261124-schedule-test-approved'};
  const raw='tree '+'a'.repeat(40)+'\nparent '+f.parent+'\n\n'+f.title+'\n',now=Date.parse('2026-12-04T03:00:00Z');
  assert.equal(f.activationRequested(env,'update-schedule',raw,now),true);
  assert.equal(f.activationRequested(env,'update-schedule',raw.replace(f.title,'ordinary update'),now),false);
  for(const e of [{...env,GITHUB_RUN_ATTEMPT:'2'},{...env,GITHUB_EVENT_NAME:'workflow_dispatch'},{...env,GITHUB_REF:'refs/heads/staging'},{...env,ZS_APP_STAGE_ENTRY_HEADROOM:'other'},{...env,ZS_RECEIPT_RECOVERY_DIAGNOSE:'other'}])assert.throws(()=>f.activationRequested(e,'update-schedule',raw,now),/APPROVAL/);
  assert.throws(()=>f.activationRequested(env,'update-schedule',raw.replace(f.parent,'c'.repeat(40)),now),/APPROVAL/);
  assert.throws(()=>f.activationRequested(env,'update-schedule',raw,now+86400000),/APPROVAL/);
  const surface=bindings=>({settings:{bindings}});
  assert.equal(f.fromSurface(c,surface([]),bot),false);
  const b=f.bindings(c,bot);assert.deepEqual(b,[{name:f.binding,type:'plain_text',text:bot}]);
  assert.equal(f.fromSurface(c,surface(b),bot),true);
  for(const list of [[...b,...b],[{...b[0],text:'U'+'c'.repeat(32)}],[{...b[0],type:'secret_text'}]])assert.throws(()=>f.fromSurface(c,surface(list),bot),/SURFACE/);
  assert.throws(()=>f.bindings({...c,channel:'1234567890'},bot),/SCOPE/);
  const proof={bot,basicId:'@657ovvkn',prior:{active:true},endpoint:c.origin+'/d1-app/v1/line/webhook'};
  assert.equal(f.verifyProof(c,bot,proof),bot);
  for(const p of [{...proof,basicId:'@other'},{...proof,bot:'U'+'c'.repeat(32)},{...proof,prior:{active:false}},{...proof,endpoint:'https://wrong.invalid'}])assert.throws(()=>f.verifyProof(c,bot,p),/LINK_PROOF/);
  console.log('Member friendship linked validation bot / exact single activation / binding readback / wrong bot and wrong environment refusal PASS');
 }
 // #517: ordinary upload ACK gets one bounded settling interval; never resends.
 {
  const calls=[],logs=[];
  await d.settleOrdinaryStageUpload(async ms=>calls.push(ms),x=>logs.push(x));
  assert.deepEqual(calls,[10000]);
  assert.deepEqual(logs,['ZS_APP_STAGE_ORDINARY_POST_ACK_SETTLE: 10000ms; no retry']);
  await assert.rejects(d.settleOrdinaryStageUpload(async()=>{throw Error('interrupted');},()=>{}),/interrupted/);
 }
 // #899: fixed public GET retry only; error classification is deliberately redacted.
 {
  const origin='https://example.invalid',asset=origin+'/d1-app/liff/d1-tournament-ui.js';
  const options={method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)};
  const timeout=new DOMException('SENSITIVE URL MUST NOT BE LOGGED','TimeoutError');
  const transient=new TypeError('SENSITIVE',{cause:{code:'ECONNRESET'}});
  const unknown=new TypeError('SENSITIVE',{cause:{code:'PRIVATE_DATA'}});
  assert.equal(d.stageWitnessErrorKind(timeout),'TIMEOUT');
  assert.equal(d.stageWitnessErrorKind(transient),'ECONNRESET');
  assert.equal(d.stageWitnessErrorKind(unknown),'TYPE_ERROR');
  assert.equal(d.stageWitnessErrorKind(new ReferenceError('SENSITIVE')),'REFERENCE_ERROR');
  let calls=0,log=[],signals=[];
  const wrap=d.createStagePublicWitnessFetch(origin,async(url,opt)=>{signals.push(opt.signal);if(++calls===1)throw timeout;if(calls===2)return {status:200};throw transient;},x=>log.push(x),async()=>{});
  assert.equal((await wrap(asset,options)).status,200);assert.equal(calls,2);assert.notEqual(signals[0],signals[1]);
  await assert.rejects(wrap(asset,options),e=>e===transient);assert.equal(calls,3);
  assert.deepEqual(log,['ZS_APP_STAGE_PUBLIC_WITNESS_STATIC_RETRY: TIMEOUT']);
  for(const [url,opt,error] of [[asset,{...options,method:'POST'},timeout],[origin+'/d1-app/v1/tournament/change',options,timeout],['https://other.invalid/d1-app/liff/x.js',options,timeout],[asset,{...options,headers:{authorization:'SENSITIVE'}},timeout],[asset,options,unknown],[asset,options,new DOMException('cancel','AbortError')]]){
   let n=0;const noRetry=d.createStagePublicWitnessFetch(origin,async()=>{n++;throw error;},()=>assert.fail('unexpected retry log'),async()=>assert.fail('unexpected retry wait'));
   await assert.rejects(noRetry(url,opt),e=>e===error);assert.equal(n,1);
  }
  let n=0;const statusOnly=d.createStagePublicWitnessFetch(origin,async()=>{n++;return {status:503};},()=>assert.fail('unexpected retry log'));
  assert.equal((await statusOnly(asset,options)).status,503);assert.equal(n,1);
  console.log('Post-upload witness redacted diagnostics / single static GET transport retry / no POST or HTTP mismatch retry PASS');
 }
 // #899 one-time read-only recovery: exact day/parent/scope and active bytes.
 {
  const p=require('../scripts/d1-quota-preflight.cjs'),tm=Date.parse('2026-12-03T17:50:12Z'),clock=()=>tm;
  const env={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_ID:'1234',GITHUB_SHA:'a'.repeat(40),GITHUB_WORKFLOW_REF:'hitoriojisan52/zenryoku-smash-staging/.github/workflows/app-native-business-stage.yml@refs/heads/main',ZS_APP_STAGE_MODE:'update-schedule',ZS_APP_STAGE_SETUP_ACTIVATION:'20261124-schedule-test-approved',ZS_APP_STAGE_ENTRY_HEADROOM:p.POST_UPLOAD_RECOVERY_MARKER};
  const commit='tree '+'b'.repeat(40)+'\nparent 91100d2ab8dc47d3511cac2c3c3c2a69b81df57c\n\napproved-post-upload-witness-recovery-20261204: #899 read-only recovery\n';
  assert.equal(p.postUploadRecoveryRequested(env,'update-schedule',commit,tm),true);
  for(const bad of [{...env,GITHUB_RUN_ATTEMPT:'2'},{...env,GITHUB_REF:'refs/heads/staging'},{...env,GITHUB_EVENT_NAME:'workflow_dispatch'},{...env,ZS_APP_STAGE_FINANCE_RECOVERY:'approved'},{...env,ZS_RECEIPT_RECOVERY_DIAGNOSE:'anything'}])assert.throws(()=>p.postUploadRecoveryRequested(bad,'update-schedule',commit,tm),/QUOTA_SCOPE/);
  for(const bad of [commit.replace('91100d2ab8dc47d3511cac2c3c3c2a69b81df57c','c'.repeat(40)),commit.replace('\n\n','\nparent '+'c'.repeat(40)+'\n\n'),commit.replace('#899','#900')])assert.throws(()=>p.postUploadRecoveryRequested(env,'update-schedule',bad,tm),/QUOTA_SCOPE/);
  assert.throws(()=>p.postUploadRecoveryRequested(env,'update-schedule',commit,Date.parse('2026-12-04T00:00:00Z')),/QUOTA_SCOPE/);
  const q={day:'2026-12-03',observedAt:new Date(tm).toISOString(),rowsRead:4629809,rowsWritten:3238};
  const b=p.createPostUploadRecoveryBudget(q,clock);
  b.note({rowsRead:130701,rowsWritten:0});assert.equal(b.rowsRead(),130701);
  b.assertReadOnly(['d1','execute','DB','--remote','--command','SELECT 1','--json']);
  b.note({rowsRead:40000,rowsWritten:0});assert.throws(()=>b.assertReadOnly(['d1','execute','DB','--remote','--command','SELECT 1','--json']),/QUOTA_RESERVE/);
  assert.throws(()=>p.createPostUploadRecoveryBudget({...q,rowsRead:4700000},clock),/QUOTA_RESERVE/);
  assert.throws(()=>p.createPostUploadRecoveryBudget({...q,rowsRead:null},clock),/QUOTA_UNKNOWN/);
  assert.throws(()=>p.createPostUploadRecoveryBudget(q,clock).note({rowsRead:1,rowsWritten:1}),/UNEXPECTED_WRITE/);
  const active='11111111-2222-4333-8444-555555555555',deployment='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',bundle='export default {};';
  const a={deployments:[{id:deployment,versions:[{percentage:100,version_id:active}]}]};
  const version={id:active,created_on:'2026-12-03T17:31:17Z',main_module:'worker.mjs',modules:[{name:'worker.mjs',content_type:'application/javascript+module',content_base64:Buffer.from(bundle).toString('base64')}]};
  const c={account:'a'.repeat(32),workerToken:'s'.repeat(43)};
  const fetcher=(v=version,last=a)=>{let n=0;return async(url,opt)=>{assert.equal(opt.method,'GET');assert.equal(opt.redirect,'manual');n++;assert.equal(n===2,url.endsWith('/versions/'+active+'?include=modules'));return new Response(JSON.stringify({success:true,result:n===1?a:n===2?v:last}));};};
  assert.deepEqual(await d.provePostUploadRecoveryVersion(c,bundle,fetcher()),{deployment,version:active});
  for(const bad of [{...version,id:'wrong'},{...version,created_on:'2026-12-03T16:00:00Z'},{...version,modules:[]},{...version,modules:[{...version.modules[0],content_base64:Buffer.from('different').toString('base64')}]},{...version,modules:[...version.modules,...version.modules]}])await assert.rejects(d.provePostUploadRecoveryVersion(c,bundle,fetcher(bad)),/POST_UPLOAD_VERSION_NOT_PROVEN/);
  await assert.rejects(d.provePostUploadRecoveryVersion(c,bundle,fetcher(version,{deployments:[{id:'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff',versions:[{percentage:100,version_id:active}]}]})),/POST_UPLOAD_VERSION_CHANGED/);
  await assert.rejects(d.upload({...c,postUploadRecovery:true},bundle,async()=>assert.fail('no upload')),/POST_UPLOAD_WRITE_FORBIDDEN/);
  console.log('PASS #899 exact one-shot scope/date/read budget and version-specific module bytes, drift/unknown/mutation denied');
 }
 // #899 GEN6: immutable original bytes, not a regenerated build.
 {
  const crypto=require('node:crypto'),original='export const buildInfo={revision:"original",builtAt:"2026-12-03T17:31:00Z"};',rebuilt=original.replace('original','new').replace('17:31','17:59');
  const hash=crypto.createHash('sha256').update(original,'utf8').digest('hex');
  assert.equal(d.workerBundleDigest(original),hash);assert.notEqual(d.workerBundleDigest(rebuilt),hash);
  const version='11111111-2222-4333-8444-555555555555',at='2026-12-03T17:31:17Z',bounds={earliest:Date.parse(at)-1000,latest:Date.parse(at)+1000};
  const module={name:'worker.mjs',content_type:'application/javascript+module',content_base64:Buffer.from(original).toString('base64')};
  const v={id:version,created_on:at,main_module:'worker.mjs',modules:[module]};
  assert.doesNotThrow(()=>d.verifyVersionModuleDigest(v,version,hash,bounds));
  for(const [bad,code] of [[{...v,id:'other'},'ID'],[{...v,created_on:'invalid'},'TIME'],[{...v,main_module:'wrong'},'MAIN'],[{...v,modules:[]},'MODULE_COUNT'],[{...v,modules:[{...module,name:'wrong'}]},'MODULE_METADATA'],[{...v,modules:[{...module,content_base64:''}]},'CONTENT'],[{...v,modules:[{...module,content_base64:module.content_base64+'!'}]},'ENCODING'],[{...v,modules:[{...module,content_base64:Buffer.from(rebuilt).toString('base64')}]},'DIGEST']]){
   assert.throws(()=>d.verifyVersionModuleDigest(bad,version,hash,bounds),e=>e.message==='ZS_APP_STAGE_NO_GO_POST_UPLOAD_VERSION_NOT_PROVEN_'+code);
  }
  assert.throws(()=>d.verifyVersionModuleDigest(v,version,d.workerBundleDigest(rebuilt),bounds),/POST_UPLOAD_VERSION_NOT_PROVEN_DIGEST/);
  const cfg={account:'a'.repeat(32),workerToken:'t'.repeat(43)},logs=[],log=console.log;
  try{
   console.log=x=>logs.push(x);
   await d.upload(cfg,original,async(u,o)=>{assert.equal(await o.body.get('worker.mjs').text(),original);return Response.json({success:true,result:{}});},{preserve:true});
   assert.equal(logs.filter(x=>x==='ZS_APP_STAGE_WORKER_UPLOAD_DIGEST_REQUEST: '+hash).length,1);
   assert.equal(logs.filter(x=>x==='ZS_APP_STAGE_WORKER_UPLOAD_DIGEST_ACK: '+hash).length,1);
   logs.length=0;
   await assert.rejects(d.upload(cfg,original,async()=>{throw Error('private transport failure');},{preserve:true}),/UPLOAD_RESULT_UNKNOWN/);
   assert.equal(logs.some(x=>x.startsWith('ZS_APP_STAGE_WORKER_UPLOAD_DIGEST_ACK:')),false);
  }finally{console.log=log;}
  console.log('PASS original upload digest acknowledgment / redacted version mismatch classification (offline)');
 }
 // #1066: exact ACK, no quota exception or historical permit reuse.
 {
  const p=require('../scripts/d1-quota-preflight.cjs'),tm=Date.parse('2026-12-09T15:30:00Z'),clock=()=>tm;
  const env={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_ID:'1234',GITHUB_SHA:'a'.repeat(40),GITHUB_WORKFLOW_REF:'hitoriojisan52/zenryoku-smash-staging/.github/workflows/app-native-business-stage.yml@refs/heads/main',ZS_APP_STAGE_MODE:'update-schedule',ZS_APP_STAGE_SETUP_ACTIVATION:'20261124-schedule-test-approved',ZS_APP_STAGE_ENTRY_HEADROOM:p.V9_READBACK_MARKER};
  const commit='tree '+'b'.repeat(40)+'\nparent 364a592bd033167071af9135845ceab915f30fc2\n\napproved-v9-stage-readback-20261210: #517 #1066 read-only recovery\n';
  assert.equal(p.v9ReadbackRequested(env,'update-schedule',commit,tm),true);
  for(const bad of [{...env,GITHUB_RUN_ATTEMPT:'2'},{...env,GITHUB_REF:'refs/heads/production'},{...env,GITHUB_EVENT_NAME:'workflow_dispatch'},{...env,ZS_APP_STAGE_FINANCE_RECOVERY:'approved'},{...env,ZS_RECEIPT_RECOVERY_DIAGNOSE:'anything'}])assert.throws(()=>p.v9ReadbackRequested(bad,'update-schedule',commit,tm),/QUOTA_SCOPE/);
  assert.throws(()=>p.v9ReadbackRequested(env,'update-schedule',commit.replace('364a592bd033167071af9135845ceab915f30fc2','c'.repeat(40)),tm),/QUOTA_SCOPE/);
  assert.throws(()=>p.v9ReadbackRequested(env,'update-schedule',commit,Date.parse('2026-12-10T15:00:00Z')),/QUOTA_SCOPE/);
  assert.equal(p.postUploadRecoveryRequested(env,'update-schedule',commit,tm),false);
  const q={day:'2026-12-09',observedAt:new Date(tm).toISOString(),rowsRead:157612,rowsWritten:78};
  const b=p.createV9ReadbackBudget(q,clock);b.note({rowsRead:130701,rowsWritten:0});b.assertReadOnly(['d1','execute','DB','--remote','--command','SELECT 1','--json']);
  assert.throws(()=>p.createV9ReadbackBudget({...q,rowsRead:3300000},clock),/QUOTA_RESERVE/);
  assert.throws(()=>p.createV9ReadbackBudget({...q,rowsWritten:70000},clock),/QUOTA_RESERVE/);
  assert.throws(()=>p.createV9ReadbackBudget({...q,rowsRead:null},clock),/QUOTA_UNKNOWN/);
  assert.throws(()=>p.createV9ReadbackBudget(q,clock).assertReadOnly(['d1','execute','DB','--file','x.sql','--json']),/WRITE_FORBIDDEN/);
  const active='11111111-2222-4333-8444-555555555555',deployment='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const a={deployments:[{id:deployment,versions:[{percentage:100,version_id:active}]}]};
  const version={id:active,created_on:'2026-12-09T15:15:15Z',main_module:'worker.mjs',modules:[{name:'worker.mjs',content_type:'application/javascript+module',content_base64:Buffer.from('rebuilt code').toString('base64')}]};
  let calls=0;
  await assert.rejects(d.proveV9ReadbackVersion({account:'a'.repeat(32),workerToken:'s'.repeat(43)},async(url,opt)=>{assert.equal(opt.method,'GET');calls++;return Response.json({success:true,result:calls===1?a:version});}),/POST_UPLOAD_VERSION_NOT_PROVEN_DIGEST/);
  assert.equal(calls,2);
  console.log('PASS #1066 fixed ACK recovery refuses rebuilt bytes, wrong parent/replay and ordinary 70% reserve');
 }
 // #899 GEN7: new permit is single-parent, fixed-title, first-run and day bound.
 {
  const p=require('../scripts/d1-quota-preflight.cjs'),tm=Date.parse('2026-12-03T18:10:00Z'),clock=()=>tm;
  const env={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_ID:'1234',GITHUB_SHA:'a'.repeat(40),GITHUB_WORKFLOW_REF:'hitoriojisan52/zenryoku-smash-staging/.github/workflows/app-native-business-stage.yml@refs/heads/main',ZS_APP_STAGE_MODE:'update-schedule',ZS_APP_STAGE_SETUP_ACTIVATION:'20261124-schedule-test-approved',ZS_APP_STAGE_ENTRY_HEADROOM:p.REPAIR_DEPLOY_MARKER};
  const commit='tree '+'b'.repeat(40)+'\nparent fb52c36172725d3a0318a0ec1d77b4df7af7b0be\n\napproved-899-repair-deploy-20261204: #899 ordinary code-only repair\n';
  assert.equal(p.repairDeployRequested(env,'update-schedule',commit,tm),true);
  assert.equal(p.repairDeployRequested({...env,ZS_APP_STAGE_ENTRY_HEADROOM:p.POST_UPLOAD_RECOVERY_MARKER},'update-schedule',commit,tm),false);
  for(const bad of [{...env,GITHUB_RUN_ATTEMPT:'2'},{...env,GITHUB_REF:'refs/heads/staging'},{...env,GITHUB_EVENT_NAME:'workflow_dispatch'},{...env,ZS_APP_STAGE_FINANCE_RECOVERY:'approved'},{...env,ZS_RECEIPT_RECOVERY_DIAGNOSE:'anything'}])assert.throws(()=>p.repairDeployRequested(bad,'update-schedule',commit,tm),/QUOTA_SCOPE/);
  for(const bad of [commit.replace('fb52c36172725d3a0318a0ec1d77b4df7af7b0be','c'.repeat(40)),commit.replace('\n\n','\nparent '+'c'.repeat(40)+'\n\n'),commit.replace('#899','#900')])assert.throws(()=>p.repairDeployRequested(env,'update-schedule',bad,tm),/QUOTA_SCOPE/);
  assert.throws(()=>p.repairDeployRequested(env,'update-schedule',commit,Date.parse('2026-12-04T00:00:00Z')),/QUOTA_SCOPE/);
  const q={day:'2026-12-03',observedAt:new Date(tm).toISOString(),rowsRead:4630042,rowsWritten:3238};
  const b=p.createRepairDeployBudget(q,clock);
  b.note({rowsRead:130701,rowsWritten:0});assert.equal(b.rowsRead(),130701);
  b.assertReadOnly(['d1','execute','DB','--remote','--command','SELECT 1','--json']);
  b.note({rowsRead:40000,rowsWritten:0});assert.throws(()=>b.assertReadOnly(['d1','execute','DB','--remote','--command','SELECT 1','--json']),/QUOTA_RESERVE/);
  assert.throws(()=>p.createRepairDeployBudget({...q,rowsRead:4700000},clock),/QUOTA_RESERVE/);
  assert.throws(()=>p.createRepairDeployBudget({...q,rowsRead:null},clock),/QUOTA_UNKNOWN/);
  assert.throws(()=>p.createRepairDeployBudget(q,clock).note({rowsRead:1,rowsWritten:1}),/UNEXPECTED_WRITE/);
  let puts=0,checks=0;
  const c={account:'a'.repeat(32),workerToken:'t'.repeat(43),repairDeploy:true,entryOrdinaryHeadroomBudget:p.createRepairDeployBudget(q,clock),assertRepairMain:async()=>{checks++;}};
  const pdfAssets={jwt:'test',config:{}},bundle='export default {};';
  const send=async(url,opt)=>{puts++;assert.equal(opt.method,'PUT');return Response.json({success:true,result:{}});};
  await assert.rejects(d.upload(c,bundle,send,{preserve:true,pdfAssets,enableOptionalReceipt:true}),/REPAIR_DEPLOY_UPLOAD_SCOPE/);
  await d.upload(c,bundle,send,{preserve:true,pdfAssets});
  await assert.rejects(d.upload(c,bundle,send,{preserve:true,pdfAssets}),/REPAIR_DEPLOY_UPLOAD_SCOPE/);
  assert.equal(puts,1);assert.equal(checks,1);
  console.log('PASS #899 GEN7 exact one-time code-only permit / bounded reads / single scoped PUT');
 }
 readReduction.run(d);
 require('./check-release-qa-history.cjs')();
 await require('./check-release-qa-integrated.cjs')();
 assert.deepEqual(d.d1ReadMetrics([{meta:{rows_read:12,rows_written:0}},{result:{meta:{rows_read:5,rows_written:1}}}]),{rowsRead:17,rowsWritten:1});
 assert.deepEqual(d.d1ReadMetrics([{meta:{rows_read:0,rows_written:0}}]),{rowsRead:0,rowsWritten:0});
 assert.deepEqual(d.d1ReadMetrics([{meta:{rows_read:5,rows_written:0}},{}]),{rowsRead:null,rowsWritten:null});
 assert.deepEqual(d.d1ReadMetrics([{meta:{rows_read:-1,rows_written:'0'}}]),{rowsRead:null,rowsWritten:null});
 assert.deepEqual(d.d1ReadMetrics([{meta:{rows_read:Number.MAX_SAFE_INTEGER,rows_written:0}},{meta:{rows_read:1,rows_written:0}}]),{rowsRead:null,rowsWritten:0});
 assert.deepEqual(d.d1ReadMetrics([]),{rowsRead:null,rowsWritten:null});
 {
  const {checkQuota,ordinaryHeadroomRequested:req,createOrdinaryHeadroomBudget:budget}=require('../scripts/d1-quota-preflight.cjs');
  const t=Date.parse('2026-11-30T15:06:33.004Z'),clock=()=>t;
  const q={day:'2026-11-30',observedAt:new Date(t).toISOString(),rowsRead:3489841,rowsWritten:1564};
  const env={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',ZS_APP_STAGE_ENTRY_HEADROOM:'approved-smash-pool-fix-deploy-20261201'};
  assert.equal(req({},'update-schedule'),false);assert.equal(req(env,'update-schedule'),true);
  for(const [k,v] of Object.entries({GITHUB_REPOSITORY:'else/repo',GITHUB_REF:'refs/heads/stage',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'2',ZS_APP_STAGE_ENTRY_HEADROOM:'approved-entry-tka-row-headroom-20261201'}))assert.throws(()=>req({...env,[k]:v},'update-schedule'),/QUOTA_SCOPE/);
  assert.throws(()=>req(env,'enable-setup'),/QUOTA_SCOPE/);assert.throws(()=>req(env,'update-schedule',true),/QUOTA_SCOPE/);
  for(const bad of [{...q,rowsRead:4600000},{...q,rowsWritten:70000}])assert.throws(()=>budget(bad,clock),/QUOTA_RESERVE/);
  for(const bad of [null,{...q,rowsRead:null},{...q,rowsWritten:-1},{...q,day:'2026-12-01'},{...q,observedAt:'invalid'},{...q,observedAt:new Date(t-300001).toISOString()},{...q,observedAt:new Date(t+1).toISOString()}])assert.throws(()=>budget(bad,clock),/QUOTA_UNKNOWN/);
  const b=budget(q,clock);b.assertReadOnly(['d1','execute','DB','--remote','--command','SELECT 1','--json']);b.note({rowsRead:144434,rowsWritten:0});b.note({rowsRead:155565,rowsWritten:0});assert.throws(()=>b.note({rowsRead:1,rowsWritten:0}),/QUOTA_RESERVE/);assert.throws(()=>b.assertOpen(),/QUOTA_RESERVE/);
  const m=budget(q,clock);assert.throws(()=>m.note({rowsRead:null,rowsWritten:0}),/METADATA_UNKNOWN/);assert.throws(()=>m.assertOpen(),/QUOTA_RESERVE/);
  const w=budget(q,clock);assert.throws(()=>w.note({rowsRead:1,rowsWritten:1}),/UNEXPECTED_WRITE/);assert.throws(()=>w.assertOpen(),/QUOTA_RESERVE/);
  for(const a of [['d1','execute','--file','old.sql'],['d1','execute','--command','DELETE FROM x','--json'],['d1','execute','--command','SELECT 1; DELETE FROM x','--json']])assert.throws(()=>budget(q,clock).assertReadOnly(a),/WRITE_FORBIDDEN/);
  let now=t;const day=budget(q,()=>now);now=Date.parse('2026-12-01T00:00:00Z');assert.throws(()=>day.assertOpen(),/QUOTA_RESERVE/);
  const pre=await checkQuota({account:'a'.repeat(32),token:'x'.repeat(40),now:t,fetcher:async()=>new Response(JSON.stringify({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:[{dimensions:{date:q.day},sum:{rowsRead:3600000,rowsWritten:100}}]}]}}}))});assert.equal(pre.withinReserve,false);assert.doesNotThrow(()=>budget(pre,clock));
  console.log('PASS ordinary 70% unchanged; scoped 98% guard, projected reserve, metadata, write refusal, day rollover and authorization');
 }
 {const guardDb=new DatabaseSync(':memory:');const read=q=>guardDb.prepare(q).all();
  assert.throws(()=>d.verifyGuardMetadata(read),/GUARD_METADATA_MISMATCH/);
  guardDb.exec('CREATE TABLE zs_app_business_stage_guard(marker TEXT)');d.verifyGuardMetadata(read);
  guardDb.exec('CREATE TABLE zs_app_native_integration_guard(marker TEXT)');assert.throws(()=>d.verifyGuardMetadata(read),/GUARD_METADATA_MISMATCH/);
  assert.throws(()=>d.verifyGuardMetadata(()=>{throw Error('unavailable');}),/unavailable/);guardDb.close();
 }
 const env={ZS_APP_STAGE_ACCOUNT_ID:'a'.repeat(32),ZS_APP_STAGE_DB_ID:'11111111-2222-3333-4444-555555555555',
  ZS_APP_STAGE_ORIGIN:'https://'+d.NAME+'.example.workers.dev',ZS_APP_STAGE_LINE_CHANNEL_ID:'1234567890',
  ZS_APP_STAGE_WORKER_TOKEN:'w'.repeat(43),ZS_APP_STAGE_D1_TOKEN:'d'.repeat(43),
  ZS_APP_STAGE_LINE_SECRET:'b'.repeat(32),ZS_APP_STAGE_KEY_SEED:'c'.repeat(43),ZS_APP_STAGE_READY:'true'};
 const c=d.readConfig(env);
 {const meta='m'.repeat(43),analytics='a'.repeat(43),gh='g'.repeat(43);
 assert.equal(d.readConfig({...env,ZS_APP_STAGE_DO_METADATA_TOKEN:meta,ZS_APP_STAGE_ANALYTICS_TOKEN:analytics,GH_TOKEN:gh}).doMetadataToken,meta);
 for(const v of [env.ZS_APP_STAGE_WORKER_TOKEN,env.ZS_APP_STAGE_D1_TOKEN,env.ZS_APP_STAGE_LINE_SECRET,env.ZS_APP_STAGE_KEY_SEED,analytics,gh])assert.throws(()=>d.readConfig({...env,ZS_APP_STAGE_DO_METADATA_TOKEN:v,ZS_APP_STAGE_ANALYTICS_TOKEN:analytics,GH_TOKEN:gh}),/SECRETS_NOT_SEPARATE/);}
 assert.throws(()=>d.readConfig({...env,ZS_APP_STAGE_ORIGIN:'https://old.example.workers.dev'}),/ORIGIN_MISMATCH/);
 assert.throws(()=>d.readConfig({...env,ZS_APP_STAGE_LINE_CHANNEL_ID:'2012602642'}),/EXISTING_LINE_CHANNEL_FORBIDDEN/);
 assert.throws(()=>d.manual({},'deploy'),/MANUAL_MAIN_ONLY/);
 const dispatch={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',GITHUB_REF:'refs/heads/main',
  GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1'};
 d.manual(dispatch,'update-auth');d.manual(dispatch,'enable-setup');assert.throws(()=>d.manual(dispatch,'deploy'));assert.throws(()=>d.manual({...dispatch,GITHUB_RUN_ATTEMPT:'2'},'update-auth'));
 const recovery={...dispatch,GITHUB_SHA:'a'.repeat(40),GITHUB_RUN_ID:'123',GITHUB_WORKFLOW_REF:'hitoriojisan52/zenryoku-smash-staging/.github/workflows/app-native-business-stage.yml@refs/heads/main',ZS_APP_STAGE_MODE:'update-schedule',ZS_APP_STAGE_SETUP_ACTIVATION:'20261124-schedule-test-approved',ZS_APP_STAGE_ORDINARY_RECOVERY_PROOF:'a'.repeat(40)};
 d.manual(recovery,'update-schedule');for(const bad of [dispatch,{...recovery,ZS_APP_STAGE_ORDINARY_RECOVERY_PROOF:''},{...recovery,GITHUB_RUN_ATTEMPT:'2'},{...recovery,ZS_APP_STAGE_ENTRY_HEADROOM:'old'}])assert.throws(()=>d.manual(bad,'update-schedule'),/MANUAL_MAIN_ONLY/);
 const push={...dispatch,GITHUB_EVENT_NAME:'push'};
 d.manual({...push,ZS_APP_STAGE_RICH_MENU_UPGRADE:'20261125-v2-approved'},'upgrade-rich-menu');assert.throws(()=>d.manual(push,'upgrade-rich-menu'));assert.throws(()=>d.manual({...dispatch,ZS_APP_STAGE_RICH_MENU_UPGRADE:'20261125-v2-approved'},'upgrade-rich-menu'));
 d.manual({...push,ZS_APP_STAGE_RICH_MENU_V3:'20261125-v3-approved'},'upgrade-rich-menu-v3');assert.throws(()=>d.manual(push,'upgrade-rich-menu-v3'));assert.throws(()=>d.manual({...dispatch,ZS_APP_STAGE_RICH_MENU_V3:'20261125-v3-approved'},'upgrade-rich-menu-v3'));
 d.manual({...push,ZS_APP_STAGE_LONG_SESSION_ACTIVATION:'20261125-long-session-approved'},'enable-long-session');
 for(const bad of [push,{...dispatch,ZS_APP_STAGE_LONG_SESSION_ACTIVATION:'20261125-long-session-approved'},{...push,GITHUB_RUN_ATTEMPT:'2',ZS_APP_STAGE_LONG_SESSION_ACTIVATION:'20261125-long-session-approved'}])assert.throws(()=>d.manual(bad,'enable-long-session'));
 d.manual({...push,ZS_APP_STAGE_DEVELOPER_ACTIVATION:'20261126-developer-approved'},'enable-developer');
 d.manual({...push,ZS_APP_STAGE_DEVELOPER_PIN_ACTIVATION:'20261126-pin-approved'},'enable-developer-pin');
 d.manual({...push,ZS_APP_STAGE_DEVELOPER_MASTER_ACTIVATION:'20261126-master-approved'},'enable-developer-master');
 for(const bad of [push,{...dispatch,ZS_APP_STAGE_DEVELOPER_MASTER_ACTIVATION:'20261126-master-approved'},{...push,GITHUB_RUN_ATTEMPT:'2',ZS_APP_STAGE_DEVELOPER_MASTER_ACTIVATION:'20261126-master-approved'}])assert.throws(()=>d.manual(bad,'enable-developer-master'));
 d.manual({...push,ZS_APP_STAGE_DEVELOPER_PIN_RECOVERY:'20261126-pin-recovery-approved'},'recover-developer-pin');
 for(const bad of [push,{...dispatch,ZS_APP_STAGE_DEVELOPER_PIN_RECOVERY:'20261126-pin-recovery-approved'},{...push,GITHUB_RUN_ATTEMPT:'2',ZS_APP_STAGE_DEVELOPER_PIN_RECOVERY:'20261126-pin-recovery-approved'}])assert.throws(()=>d.manual(bad,'recover-developer-pin'));
 for(const bad of [push,{...dispatch,ZS_APP_STAGE_DEVELOPER_PIN_ACTIVATION:'20261126-pin-approved'},{...push,GITHUB_RUN_ATTEMPT:'2',ZS_APP_STAGE_DEVELOPER_PIN_ACTIVATION:'20261126-pin-approved'}])assert.throws(()=>d.manual(bad,'enable-developer-pin'));
 const ps=d.expectedSchema(true,true,true,true,true,true,true),ds0=d.expectedSchema(true,true,true,true,true,true);assert.equal(ps.tables.length,ds0.tables.length+2);assert.equal(ps.triggers.length,ds0.triggers.length+3);assert.ok(!ps.triggers.includes('tr_p39_last_admin_update')&&ps.triggers.includes('tr_developer_pin_last_admin_update'));
 const ms=d.expectedSchema(true,true,true,true,true,true,true,true);assert.equal(ms.tables.length,ps.tables.length+1);assert.equal(ms.triggers.length,ps.triggers.length+4);assert.ok(ms.triggers.includes('tr_developer_master_last_admin_update')&&!ms.triggers.includes('tr_developer_pin_last_admin_update'));
 assert.throws(()=>d.expectedSchema(true,true,true,true,true,true,false,true));
 const ns=d.expectedSchema(true,true,true,true,true,true,true,true,true);assert.equal(ns.tables.length,ms.tables.length+3);assert.deepEqual(ns.tables.filter(x=>x.startsWith('app_notification_')),['app_notification_preferences','app_notification_runs','app_notification_settings']);assert.deepEqual(ns.triggers,ms.triggers);
 assert.throws(()=>d.expectedSchema(true,true,true,true,true,true,true,false,true));
 d.manual({...push,ZS_APP_STAGE_NOTIFICATION_ACTIVATION:'20261126-settings-only-approved'},'enable-notification-settings');
 for(const e of [push,{...dispatch,ZS_APP_STAGE_NOTIFICATION_ACTIVATION:'20261126-settings-only-approved'},{...push,GITHUB_RUN_ATTEMPT:'2',ZS_APP_STAGE_NOTIFICATION_ACTIVATION:'20261126-settings-only-approved'}])assert.throws(()=>d.manual(e,'enable-notification-settings'));
 assert.deepEqual(d.notificationBindings(),[{name:'APP_NATIVE_NOTIFICATION_ENABLED',type:'plain_text',text:'true'}]);assert.equal(d.notificationFromSurface({settings:{bindings:[]}}),false);
 assert.throws(()=>d.notificationFromSurface({settings:{bindings:d.notificationBindings()}}));assert.throws(()=>d.notificationFromSurface({settings:{bindings:[{name:'APP_NATIVE_NOTIFICATION_SEND_ENABLED',type:'plain_text',text:'true'}]}}));
 assert.throws(()=>d.setupWitnessSql(d.expectedSchema().tables,false,false,false,false,false,false,false,false,true));
 const ts=d.expectedSchema(true,true,true,true,true,true,true,true,true,true),sr=d.expectedSchema(true,true,true,true,true,true,true,true,true,true,true);assert.deepEqual(sr.tables,ts.tables.concat('app_smash_publication','app_smash_publication_members').sort());assert.deepEqual(sr.triggers,ts.triggers);assert.throws(()=>d.expectedSchema(true,true,true,true,true,true,true,true,true,false,true));
 {const preview=d.expectedSchema(true,true,true,true,true,true,true,true,true,true,true,true),readSchema=d.expectedSchema(true,true,true,true,true,true,true,true,true,true,true);assert.equal(preview.tables.length,readSchema.tables.length+10);assert.ok(preview.triggers.length>readSchema.triggers.length);assert.throws(()=>d.expectedSchema(true,true,true,true,true,true,true,true,true,true,false,true));}
 assert.equal(d.smashStoreFromSurface({settings:{bindings:[]}}),false);assert.throws(()=>d.smashStoreFromSurface({settings:{bindings:d.smashStoreBindings()}}));assert.equal(d.smashCatalogExpected().length,37);assert.equal(d.smashExtraDefinitions().length,2);assert.equal(d.expectedSchema(...Array(13).fill(true)).tables.length,d.expectedSchema(...Array(12).fill(true)).tables.length+2);assert.throws(()=>d.expectedSchema(...Array(11).fill(true),false,true),/SMASH_EXTRA_SCHEMA_SCOPE/);await assert.rejects(()=>d.upload(c,'export default {}',async()=>{throw Error('external call');},{preserve:true,enableSmashExtra:true}),/SMASH_EXTRA_UPLOAD_SCOPE/);
 assert.equal(d.smashMutationRequest('', 'push','1'),false);assert.equal(d.smashSamplesRequest('','push','1'),false);assert.equal(d.smashSamplesRequest('20261127-smash-samples-approved','push','1'),true);assert.throws(()=>d.smashSamplesRequest('20261127-smash-samples-approved','push','2'),/SMASH_SAMPLES_APPROVAL_REQUIRED/);assert.equal(d.expectedSchema(...Array(15).fill(true)).tables.length,d.expectedSchema(...Array(14).fill(true)).tables.length+1);assert.equal(d.smashSampleDefinitions().length,3);assert.equal(d.smashMemberPublicRequest('','push','1'),false);assert.equal(d.smashMemberPublicRequest('20261127-smash-members-approved','push','1'),true);assert.throws(()=>d.smashMemberPublicRequest('20261127-smash-members-approved','push','2'),/SMASH_MEMBER_PUBLIC_APPROVAL_REQUIRED/);assert.throws(()=>d.smashMemberPublicRequest('20261127-smash-members-approved','workflow_dispatch','1'),/SMASH_MEMBER_PUBLIC_APPROVAL_REQUIRED/);assert.equal(d.smashManagedRequest('','push','1'),false);assert.equal(d.smashManagedRequest('20261127-smash-managed-approved','push','1'),true);assert.throws(()=>d.smashManagedRequest('20261127-smash-managed-approved','push','2'),/SMASH_MANAGED_APPROVAL_REQUIRED/);assert.throws(()=>d.smashManagedRequest('20261127-smash-managed-approved','workflow_dispatch','1'),/SMASH_MANAGED_APPROVAL_REQUIRED/);assert.equal(d.expectedSchema(...Array(14).fill(true)).tables.length,d.expectedSchema(...Array(13).fill(true)).tables.length+1);assert.throws(()=>d.expectedSchema(...Array(12).fill(true),false,true),/SMASH_MANAGED_SCHEMA_SCOPE/);
 assert.throws(()=>d.smashMutationRequest('20261127-smash-validation-approved','push','1',null),/SMASH_MUTATION_APPROVAL_REQUIRED/);assert.equal(d.smashMutationRequest('20261127-smash-validation-approved','push','1'),true);assert.throws(()=>d.smashMutationRequest('different-marker','push','1'),/SMASH_MUTATION_APPROVAL_REQUIRED/);
 assert.throws(()=>d.smashMutationRequest('20261127-smash-validation-approved','workflow_dispatch','1','20261127-smash-validation-approved'),/SMASH_MUTATION_APPROVAL_REQUIRED/);
 assert.throws(()=>d.smashMutationRequest('20261127-smash-validation-approved','push','2','20261127-smash-validation-approved'),/SMASH_MUTATION_APPROVAL_REQUIRED/);
 assert.equal(d.smashMutationRequest('20261127-smash-validation-approved','push','1','20261127-smash-validation-approved'),true);
 let mutationCalls=0;const mutationConfig={...c,channel:'2012771887',messaging:{channel:'2012782629'}},mutationOptions={preserve:true,pdfAssets:{jwt:'fictional',config:{}},enableSmashMutation:true};
 for(const [cfg,opts] of [[{...mutationConfig,channel:'2012602642'},mutationOptions],[{...mutationConfig,messaging:{channel:'other'}},mutationOptions],[mutationConfig,{...mutationOptions,enableSmashExtra:true}],[mutationConfig,{...mutationOptions,preserve:false}],[mutationConfig,{...mutationOptions,pdfAssets:null}]])await assert.rejects(()=>d.upload(cfg,'export default {}',async()=>{mutationCalls++;throw Error('external call');},opts),/SMASH_MUTATION_UPLOAD_SCOPE/);assert.equal(mutationCalls,0);
 await d.upload(mutationConfig,'export default {}',async(u,o)=>{mutationCalls++;const m=JSON.parse(await o.body.get('metadata').text());assert.deepEqual(m.bindings,d.smashMutationBindings());assert.deepEqual(m.keep_bindings,['d1','plain_text','secret_text','durable_object_namespace']);assert.equal(o.method,'PUT');return Response.json({success:true,result:{}});},mutationOptions);assert.equal(mutationCalls,1);await assert.rejects(()=>d.upload({...mutationConfig,channel:'other'},'export default {}',async()=>{throw Error('external call');},{preserve:true,pdfAssets:mutationOptions.pdfAssets,enableSmashMemberPublic:true}),/SMASH_MEMBER_PUBLIC_UPLOAD_SCOPE/);await assert.rejects(()=>d.upload(mutationConfig,'export default {}',async()=>{throw Error('external call');},{preserve:true,pdfAssets:mutationOptions.pdfAssets,enableSmashMemberPublic:true,enableSmashManaged:true}),/SMASH_MEMBER_PUBLIC_UPLOAD_SCOPE/);await d.upload(mutationConfig,'export default {}',async(u,o)=>{const m=JSON.parse(await o.body.get('metadata').text());assert.deepEqual(m.bindings,d.smashMemberPublicBindings());assert.deepEqual(m.keep_bindings,['d1','plain_text','secret_text','durable_object_namespace']);return Response.json({success:true,result:{}});},{preserve:true,pdfAssets:mutationOptions.pdfAssets,enableSmashMemberPublic:true});await assert.rejects(()=>d.upload({...mutationConfig,channel:'other'},'export default {}',async()=>{throw Error('external call');},{preserve:true,pdfAssets:mutationOptions.pdfAssets,enableSmashManaged:true}),/SMASH_MANAGED_UPLOAD_SCOPE/);await d.upload(mutationConfig,'export default {}',async(u,o)=>{const m=JSON.parse(await o.body.get('metadata').text());assert.deepEqual(m.bindings,d.smashManagedBindings());assert.deepEqual(m.keep_bindings,['d1','plain_text','secret_text','durable_object_namespace']);return Response.json({success:true,result:{}});},{preserve:true,pdfAssets:mutationOptions.pdfAssets,enableSmashManaged:true});
 await assert.rejects(()=>d.upload(c,'export default {}',async()=>{throw Error('external call');},{preserve:true,enableSmashStore:true}),/SMASH_STORE_UPLOAD_SCOPE/);
 assert.equal(d.smashReadFromSurface({settings:{bindings:[]}}),false);assert.throws(()=>d.smashReadFromSurface({settings:{bindings:d.smashReadBindings()}}));
 // The optional bridge reuses the existing upload contract, changes exactly
 // one binding and cannot mix another activation or another channel.
 const optionalCtx={...c,channel:'2012771887',messaging:{channel:'2012782629'}},optionalPdf={jwt:'fictional',config:{}};
 let optionalUploads=0;
 const optionalUpload=async(u,o)=>{optionalUploads++;const m=JSON.parse(await o.body.get('metadata').text());assert.deepEqual(m.keep_bindings,['d1','plain_text','secret_text','durable_object_namespace']);assert.deepEqual(m.bindings,[{name:'APP_NATIVE_RECEIPT_OPTIONAL_ENABLED',type:'plain_text',text:'true'}]);return Response.json({success:true,result:{}});};
 await d.upload(optionalCtx,'export default {}',optionalUpload,{preserve:true,pdfAssets:optionalPdf,enableOptionalReceipt:true});assert.equal(optionalUploads,1);
 for(const opts of [{preserve:false,pdfAssets:optionalPdf},{preserve:true},{preserve:true,pdfAssets:optionalPdf,enableReceiptClose:true},{preserve:true,pdfAssets:optionalPdf,tallLiffId:'fictional'}])await assert.rejects(()=>d.upload(optionalCtx,'export default {}',optionalUpload,{...opts,enableOptionalReceipt:true}),/OPTIONAL_RECEIPT_UPLOAD_SCOPE/);
 // Combined activation fails at the earlier finance guard, before any upload.
 await assert.rejects(()=>d.upload(optionalCtx,'export default {}',optionalUpload,{preserve:true,pdfAssets:optionalPdf,enableFinanceRecovery:true,enableOptionalReceipt:true}),/FINANCE_RECOVERY_UPLOAD_SCOPE/);
 await assert.rejects(()=>d.upload({...optionalCtx,channel:'wrong'},'export default {}',optionalUpload,{preserve:true,pdfAssets:optionalPdf,enableOptionalReceipt:true}),/OPTIONAL_RECEIPT_UPLOAD_SCOPE/);
 assert.equal(optionalUploads,1);
 const optionalPriorSurface={settings:{bindings:[{name:'base',type:'plain_text',text:'v'}]},secrets:[{name:'key',type:'secret_text'}],cron:['x']};
 const optionalSurfaceHash=d.optionalSurfaceDigest(optionalPriorSurface);
 assert.equal(d.optionalSurfaceDigest({...optionalPriorSurface,settings:{bindings:[{name:'APP_NATIVE_RECEIPT_OPTIONAL_ENABLED',type:'plain_text',text:'true'},...optionalPriorSurface.settings.bindings]}}),optionalSurfaceHash);
 assert.notEqual(d.optionalSurfaceDigest({...optionalPriorSurface,cron:['y']}),optionalSurfaceHash);
 assert.notEqual(d.optionalSurfaceDigest({...optionalPriorSurface,settings:{bindings:[{name:'base',type:'plain_text',text:'changed'}]}}),optionalSurfaceHash);
 assert.notEqual(d.optionalSurfaceDigest({...optionalPriorSurface,secrets:[]}),optionalSurfaceHash);
 await assert.rejects(()=>d.runOptionalReceiptStage({}),/OPTIONAL_RECEIPT_BRIDGE_SCOPE/);
 // The real bridge, not just the proof helper, must reject a replayed
 // activation before GitHub, quota, D1, Worker or GAS access. An extra
 // caller-supplied fake proof must have no authority.
 {
  const flag=n=>({name:n,type:'plain_text',text:'true'});
  const prior={settings:{bindings:['APP_NATIVE_RECEIPT_MANAGEMENT_ENABLED','APP_NATIVE_RECEIPT_RECOVERY_V2','APP_NATIVE_RECEIPT_LEGACY_CLOSE_ENABLED','APP_NATIVE_FINANCE_RECOVERY_ENABLED'].map(flag)},secrets:[],cron:[]};
  const repo='hitoriojisan52/zenryoku-smash-staging',revision='a'.repeat(40),runId='200';
  const stageEnv={GITHUB_REPOSITORY:repo,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_WORKFLOW_REF:repo+'/.github/workflows/app-native-business-stage.yml@refs/heads/main',GITHUB_RUN_ID:runId,GITHUB_SHA:revision,ZS_APP_STAGE_MODE:'update-schedule',ZS_APP_STAGE_SETUP_ACTIVATION:'20261124-schedule-test-approved',ZS_APP_STAGE_OPTIONAL_RECEIPT:'20261203-optional-receipt-approved',GH_TOKEN:'t'.repeat(40)};
  let calls=0;
  await assert.rejects(()=>d.runOptionalReceiptStage({c:optionalCtx,prior,pdfAssets:optionalPdf,bindingArgs:[null,'2012771887-50YzlwL5',true,true,true,'https://fictional.example',true,true,true,true,{}],schemaMode:{},assets:{'live.js':'fixture','d1-live-transport.js':'fixture'},env:{...stageEnv,GITHUB_RUN_ATTEMPT:'2'},verifyRollout:async()=>{calls++;return revision+':'+runId;},verifyQuota:async()=>{calls++;return true;},fetcher:async()=>{calls++;throw Error('unexpected external call');}}),/NO_GO_OPTIONAL_RECEIPT_SCHEMA/);
  assert.equal(calls,0);
 }
 console.log('Optional receipt stage bridge: exact single binding, exclusive upload scope, unrelated surface preservation, fail-closed missing admission PASS');
 await assert.rejects(()=>d.upload(c,'export default {}',async()=>{throw Error('external call');},{preserve:true,enableSmashRead:true}),/SMASH_READ_UPLOAD_SCOPE/);
 const pinSql=require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../d1-staging/app-native/developer-pin-candidate.sql'),'utf8');assert.ok(pinSql.indexOf('CREATE TRIGGER tr_developer_pin_last_admin_update')<pinSql.indexOf('DROP TRIGGER tr_p39_last_admin_update'));
 const baseTables=d.expectedSchema(true,true,true).tables.filter(n=>n!=='zs_app_business_stage_guard'&&!n.startsWith('app_auth_')&&!n.startsWith('app_liff_'));const pinWitness=d.setupWitnessSql(baseTables,true,true,true,true,true,true,true);console.log('PIN setup witness SQL bytes='+Buffer.byteLength(pinWitness));assert.ok(Buffer.byteLength(pinWitness)<32768);assert.ok(Buffer.byteLength(d.setupWitnessSql(baseTables,true,true,true,true,true,true,true,true))<32768);assert.ok(Buffer.byteLength(d.setupWitnessSql(baseTables,true,true,true,true,true,true,true,true,true))<32768);
 for(const bad of [push,{...dispatch,ZS_APP_STAGE_DEVELOPER_ACTIVATION:'20261126-developer-approved'},{...push,GITHUB_RUN_ATTEMPT:'2',ZS_APP_STAGE_DEVELOPER_ACTIVATION:'20261126-developer-approved'}])assert.throws(()=>d.manual(bad,'enable-developer'));
 d.manual({...push,ZS_APP_STAGE_DEVELOPER_RECOVERY:'20261126-developer-recovery-approved'},'recover-developer');
 for(const bad of [push,{...dispatch,ZS_APP_STAGE_DEVELOPER_RECOVERY:'20261126-developer-recovery-approved'},{...push,GITHUB_RUN_ATTEMPT:'2',ZS_APP_STAGE_DEVELOPER_RECOVERY:'20261126-developer-recovery-approved'}])assert.throws(()=>d.manual(bad,'recover-developer'));
 const ds=d.expectedSchema(true,true,true,true,true,true),ls=d.expectedSchema(true,true,true,true,true);
 const old=[ls.tables,ls.triggers],full=[ds.tables,ds.triggers];
 assert.equal(d.developerRecoveryMode(false,old,old,full),'enable-developer');assert.equal(d.developerRecoveryMode(true,full,old,full),'inspect-developer');
 for(const [flag,inventory] of [[false,full],[true,old],[false,[ds.tables,ls.triggers]],[true,[ls.tables,ds.triggers]],[false,[ls.tables.concat('unexpected'),ls.triggers]]])assert.throws(()=>d.developerRecoveryMode(flag,inventory,old,full),/DEVELOPER_RECOVERY_PARTIAL_OR_UNKNOWN/);
 assert.deepEqual(ds.tables,ls.tables.concat('app_developer_accounts','app_developer_switches').sort());assert.equal(ds.triggers.length,ls.triggers.length+5);
 assert.throws(()=>d.expectedSchema(true,true,true,true,false,true));
 assert.equal(d.developerFromSurface({settings:{bindings:[]}}),false);assert.throws(()=>d.developerFromSurface({settings:{bindings:d.developerBindings()}}));
 await assert.rejects(()=>d.upload(c,'export default {}',async()=>{throw Error('external call');},{preserve:true,enableDeveloper:true}),/DEVELOPER_UPLOAD_SCOPE/);
 await assert.rejects(()=>d.upload(c,'export default {}',async()=>{throw Error('external call');},{preserve:true,enablePin:true}),/PIN_UPLOAD_SCOPE/);
 await assert.rejects(()=>d.upload(c,'export default {}',async()=>{throw Error('external call');},{preserve:true,enableMaster:true}),/MASTER_UPLOAD_SCOPE/);
 await d.upload(c,'export default {}',async(u,o)=>{const m=JSON.parse(await o.body.get('metadata').text());assert.deepEqual(m.bindings,d.masterBindings());return Response.json({success:true,result:{}});},{preserve:true,enableMaster:true,pdfAssets:{jwt:'fictional',config:{}}});
 assert.equal(await d.inspectDeveloperMaster(c,async u=>u.endsWith('/health')?Response.json({developerMasterEnabled:true,developerPinEnabled:true}):new Response(null,{status:u.endsWith('/pin-change')?404:401})),true);
 await d.upload(c,'export default {}',async(u,o)=>{const m=JSON.parse(await o.body.get('metadata').text());assert.deepEqual(m.bindings,d.pinBindings());return Response.json({success:true,result:{}});},{preserve:true,enablePin:true,pdfAssets:{jwt:'fictional',config:{}}});
 await d.upload(c,'export default {}',async(u,o)=>{const m=JSON.parse(await o.body.get('metadata').text());assert.deepEqual(m.keep_bindings,['d1','plain_text','secret_text','durable_object_namespace']);assert.deepEqual(m.bindings,d.developerBindings());return Response.json({success:true,result:{}});},{preserve:true,enableDeveloper:true,pdfAssets:{jwt:'fictional',config:{}}});
 const dd=new DatabaseSync(':memory:');
 dd.exec("CREATE TABLE members(member_id TEXT PRIMARY KEY,active INTEGER,is_admin INTEGER,line_user_id TEXT);CREATE TABLE withdrawal_history(member_id TEXT);CREATE TABLE app_liff_sessions(member_binding TEXT,challenge_hash TEXT,browser_hash TEXT);CREATE TABLE app_liff_challenges(challenge_hash TEXT,browser_hash TEXT,completed_at INTEGER);CREATE TABLE operation_audit(operation_id TEXT,operation TEXT,actor_member_id TEXT,target_id TEXT,result_json TEXT);");
 dd.exec(require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../d1-staging/app-native/developer-candidate.sql'),'utf8'));
 dd.exec("INSERT INTO members VALUES('M-FICTIONAL',1,1,'fictional');");assert.equal(dd.prepare(d.developerCandidateSql()).all().length,0);
 dd.exec("INSERT INTO app_liff_sessions VALUES('M-FICTIONAL','challenge','browser');INSERT INTO app_liff_challenges VALUES('challenge','browser',100);");
 assert.equal(dd.prepare(d.developerCandidateSql()).get().member_id,'M-FICTIONAL');
 dd.exec("INSERT INTO members VALUES('M-SECOND',1,1,'fictional2');");assert.equal(dd.prepare(d.developerCandidateSql()).all().length,0);
 dd.exec("DELETE FROM members WHERE member_id='M-SECOND'");
 dd.exec(d.developerEnrollmentSql('M-FICTIONAL'));dd.exec(d.developerEnrollmentSql('M-FICTIONAL'));assert.equal(dd.prepare('SELECT COUNT(*) AS n FROM app_developer_accounts').get().n,1);
 assert.deepEqual({...dd.prepare(d.developerWitnessSql()).get()},{accounts:1,bad:0,auditBad:0});assert.throws(()=>d.developerEnrollmentSql("M-';DELETE"));
 dd.close();
 assert.equal(await d.inspectDeveloper(c,async(u)=>u.endsWith('/health')?Response.json({developerEnabled:true,longSessionEnabled:true}):new Response(null,{status:401})),true);
 assert.equal(await d.inspectDeveloper(c,async(u)=>Response.json({developerEnabled:true,longSessionEnabled:true})),false);
 const longSchema=d.expectedSchema(true,true,true,true,true),shortSchema=d.expectedSchema(true,true,true,true);
 assert.deepEqual(longSchema.tables,shortSchema.tables.concat('app_session_windows').sort());assert.deepEqual(longSchema.triggers,shortSchema.triggers);
 assert.throws(()=>d.expectedSchema(true,true,true,false,true));
 assert.equal(d.longFromSurface({settings:{bindings:[]}}),false);
 assert.throws(()=>d.longFromSurface({settings:{bindings:d.longBindings()}}));
 await assert.rejects(()=>d.upload(c,'export default {}',async()=>{throw Error('unexpected external call');},{preserve:true,enableLong:true}),/LONG_UPLOAD_SCOPE/);
 await d.upload(c,'export default {}',async(u,o)=>{const m=JSON.parse(await o.body.get('metadata').text());assert.deepEqual(m.keep_bindings,['d1','plain_text','secret_text','durable_object_namespace']);assert.deepEqual(m.bindings,d.longBindings());return Response.json({success:true,result:{}});},{preserve:true,enableLong:true,pdfAssets:{jwt:'fictional',config:{}}});
 const sample=new DatabaseSync(':memory:');sample.exec("CREATE TABLE a(id TEXT PRIMARY KEY,value TEXT);CREATE TABLE b(n INTEGER);INSERT INTO a VALUES('x','一'),('y','二');");
 const cols=[{table_name:'a',name:'id'},{table_name:'a',name:'value'},{table_name:'b',name:'n'}];
 const snapshot=d.longBusinessSnapshotSql(cols,['a','b']);const before=JSON.stringify(sample.prepare(snapshot).all());
 sample.exec("CREATE TABLE app_session_windows(x TEXT);");assert.equal(JSON.stringify(sample.prepare(snapshot).all()),before);
 sample.exec("UPDATE a SET value='変更' WHERE id='x'");assert.notEqual(JSON.stringify(sample.prepare(snapshot).all()),before);
 const tables=['a','b','c','d','e','f','g','h','i'];
 for(const n of tables.slice(2)){sample.exec('CREATE TABLE '+n+'(v TEXT)');cols.push({table_name:n,name:'v'});}
 let reads=0;const read=q=>{reads++;assert.ok(q.split(' UNION ALL ').length<=4);return sample.prepare(q).all();};
 const digest=d.longBusinessSnapshotDigest(cols,tables,read);assert.equal(reads,3);
 sample.exec("INSERT INTO i VALUES('new')");assert.notEqual(d.longBusinessSnapshotDigest(cols,tables,read),digest);
 assert.throws(()=>d.longBusinessSnapshotDigest(cols,tables,()=>[]),/LONG_SNAPSHOT_RESULT/);
 assert.throws(()=>d.longBusinessSnapshotSql(cols,tables),/LONG_SNAPSHOT_INVENTORY/);sample.close();
 // Exercise the actual finance activation table inventory with the strict
 // sorted snapshot digest, including a cash-only change.
 const receiptTables=d.receiptManagementSnapshotTables(),financeTables=d.receiptManagementSnapshotTables(true);
 assert.deepEqual(receiptTables,['attendances','ledger_rows','members','operation_audit','payments','practice_delete_archive_chunks','practices','withdrawal_history']);
 assert.deepEqual(financeTables,['attendances','cash_audits',...receiptTables.slice(1)]);
 const snapshotFixture=new DatabaseSync(':memory:');const snapshotCols=financeTables.map(table_name=>({table_name,name:'value'}));
 for(const name of financeTables)snapshotFixture.exec('CREATE TABLE '+name+'(value TEXT)');
 const readSnapshot=sql=>snapshotFixture.prepare(sql).all();
 assert.throws(()=>d.longBusinessSnapshotDigest(snapshotCols,[...receiptTables,'cash_audits'],readSnapshot),/LONG_SNAPSHOT_INVENTORY/);
 const receiptBefore=d.longBusinessSnapshotDigest(snapshotCols,receiptTables,readSnapshot),financeBefore=d.longBusinessSnapshotDigest(snapshotCols,financeTables,readSnapshot);
 snapshotFixture.exec("INSERT INTO cash_audits VALUES('fictional change')");
 assert.equal(d.longBusinessSnapshotDigest(snapshotCols,receiptTables,readSnapshot),receiptBefore);
 assert.notEqual(d.longBusinessSnapshotDigest(snapshotCols,financeTables,readSnapshot),financeBefore);
 snapshotFixture.close();
 assert.throws(()=>d.longBusinessSnapshotSql(cols,['a; DROP TABLE a']));
 assert.equal(await d.inspectLong(c,true,async()=>Response.json({service:'business-stage-schedule',longSessionEnabled:true})),true);
 assert.equal(await d.inspectLong(c,true,async()=>Response.json({service:'business-stage-schedule'})),false);
 d.manual(push,'update-auth');d.manual({...push,ZS_APP_STAGE_SETUP_ACTIVATION:'20261124-schedule-test-approved'},'update-schedule');assert.throws(()=>d.manual(push,'update-schedule'));d.manual({...push,ZS_APP_STAGE_SETUP_ACTIVATION:'20261124-test-auto-approved'},'provision-test');assert.throws(()=>d.manual(push,'provision-test'));d.manual({...push,ZS_APP_STAGE_SETUP_ACTIVATION:'20261124-approved'},'advance-setup');assert.throws(()=>d.manual(push,'advance-setup'));assert.throws(()=>d.manual({...push,GITHUB_RUN_ATTEMPT:'2',ZS_APP_STAGE_SETUP_ACTIVATION:'20261124-approved'},'advance-setup'));for(const mode of ['inspect','deploy','recover','enable-setup'])assert.throws(()=>d.manual(push,mode));
 for(const rejected of [{GITHUB_EVENT_NAME:'pull_request'},{GITHUB_REF:'refs/heads/test'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_REPOSITORY:'other/repo'}])assert.throws(()=>d.manual({...push,...rejected},'update-auth'));
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');db.exec(d.schemaText());
 const expected=d.expectedSchema();
 for(const type of ['table','trigger']){
  const names=db.prepare("SELECT name FROM sqlite_master WHERE type=? AND name NOT LIKE 'sqlite_%' ORDER BY name").all(type).map(x=>x.name);
  assert.deepEqual(names,type==='table'?expected.tables:expected.triggers);
 }
 assert.equal(expected.tables.length,26);
 for(const t of expected.tables.filter(n=>n!=='zs_app_business_stage_guard'))
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM '+t).get().n,0);
 const setupTables=expected.tables.filter(n=>n!=='zs_app_business_stage_guard'&&!n.startsWith('app_auth_'));
 const witnessSql=d.setupWitnessSql(setupTables);
 assert.equal(d.classifySetupWitness(db.prepare(witnessSql).all()),'uninitialized');
 const {setupAdmin,setupOpening}=await import('../d1-staging/phase39/initialization-api.mjs');
 const subject='U'+'a'.repeat(32),secret='q'.repeat(64),hash=require('node:crypto').createHash('sha256').update(subject).digest('hex');
 const setupKeys={PHASE39_BOOTSTRAP_KEY:secret,PHASE39_BOOTSTRAP_SUB_SHA256:hash,PHASE39_AUDIT_HMAC_KEY:'k'.repeat(64)};
 const sqlDb={prepare(q){return {bind(...v){return {q,v,async first(){return db.prepare(q).get(...v);}};},async first(){return db.prepare(q).get();}};},async batch(items){db.exec('BEGIN');try{for(const p of items)db.prepare(p.q).run(...p.v);db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}}};
 await setupAdmin(sqlDb,setupKeys,new Request(c.origin,{headers:{'x-setup-authorization':secret}}),{operationId:'TEST-ADMIN-12345',expectedGeneration:0,displayName:'架空管理者',nameKana:'カクウ'},subject);
 assert.equal(d.classifySetupWitness(db.prepare(witnessSql).all()),'admin_ready');
 await setupOpening(sqlDb,setupKeys,{operationId:'TEST-OPENING-12345',expectedGeneration:1,openingDate:'2026-11-24',amountYen:1000},subject);
 assert.equal(d.classifySetupWitness(db.prepare(witnessSql).all()),'ready');
 assert.throws(()=>d.classifySetupWitness([{...db.prepare(witnessSql).get(),other:1}]),/SETUP_STATE_INCONSISTENT/);
 const approval=d.parseSetupApproval('a'.repeat(64)+':'+('0123456789abcdef'.repeat(4)));
 assert.throws(()=>d.parseSetupApproval(''));assert.throws(()=>d.parseSetupApproval('a'.repeat(64)+':'+('b'.repeat(64))));
 const meta=d.metadata(c);
 assert.equal(meta.bindings.find(x=>x.name==='APP_NATIVE_BUSINESS_ENABLED').text,'false');
 assert.notEqual(meta.bindings.find(x=>x.name==='APP_NATIVE_AUTH_KEY_HEX').text,meta.bindings.find(x=>x.name==='APP_NATIVE_AUDIT_HMAC_KEY').text);
 const settings={bindings:meta.bindings.map(x=>x.type==='secret_text'?{name:x.name,type:x.type}:x)};
 const secrets=settings.bindings.filter(x=>x.type==='secret_text');
 d.assertBindings(c,{settings,secrets});
 const setupSettings={bindings:settings.bindings.concat(d.setupBindings(approval).map(x=>x.type==='secret_text'?{name:x.name,type:x.type}:x))};
 const setupSecrets=setupSettings.bindings.filter(x=>x.type==='secret_text');
 d.assertBindings(c,{settings:setupSettings,secrets:setupSecrets},approval);
 assert.throws(()=>d.assertBindings(c,{settings:setupSettings,secrets:setupSecrets}));
 assert.throws(()=>d.assertBindings(c,{settings:{bindings:[]},secrets}));
 const good=async(url,opts)=>{
  assert.equal(opts.method,'GET');
  const v=url.endsWith('/d1/database/'+c.id)?{name:d.DBNAME,uuid:c.id}:
   url.endsWith('/settings')?{bindings:[]}:url.endsWith('/secrets')?[]:
   url.endsWith('/schedules')?{schedules:[]}:url.endsWith('/subdomain')?{enabled:true}:
   url.includes('/workers/domains?')?[]:url.endsWith('/workers/scripts')?[{id:d.NAME,routes:[]}]:null;
  assert.notEqual(v,null);return Response.json({success:true,result:v});
 };
 await d.proveDb(c,good);await d.proveWorker(c,{fresh:true,fetcher:good});
 // Invalid metadata still stops, one GET per endpoint, no raw values logged.
 for(const [endpoint,result] of [['/settings',{bindings:null,privateValue:'PRIVATE'}],['/secrets',{privateValue:'PRIVATE'}],['/schedules',{schedules:[{cron:'PRIVATE'}]}]]){
  const calls=[],logs=[],log=console.log;
  try{console.log=x=>logs.push(x);
   await assert.rejects(d.proveWorker({...c,postUploadRecovery:true},{fresh:false,allowCron:true,fetcher:async(u,o)=>{calls.push(u);assert.equal(o.method,'GET');return u.endsWith(endpoint)?Response.json({success:true,result}):good(u,o);}}),/WORKER_SURFACE_NOT_VERIFIED/);
   assert.equal(calls.length,4);assert.equal(logs.length,1);assert.ok(logs[0].startsWith('ZS_APP_STAGE_WORKER_SURFACE_SHAPE: '));assert.ok(!logs[0].includes('PRIVATE'));
  }finally{console.log=log;}
 }
 await assert.rejects(d.proveDb(c,async()=>Response.json({success:true,result:{name:'wrong',uuid:c.id}})),/DB_NAME_UUID_MISMATCH/);
 await assert.rejects(d.proveWorker(c,{fresh:true,fetcher:async(u,o)=>u.endsWith('/settings')?Response.json({success:true,result:settings}):good(u,o)}),/WORKER_NOT_FRESH/);
 // Check the current provider limit on UTF-8 bytes, not obsolete compressed size.
 assert.throws(()=>d.workerBundleSize('  '),/BUNDLE_EMPTY/);
 assert.equal(d.workerBundleSize('日本語').bytes,9);
 const large=require('node:crypto').randomBytes(4*1024*1024).toString('base64');
 const sizes=d.workerBundleSize(large);assert.ok(sizes.gzipBytes>3*1024*1024);assert.equal(sizes.bytes,Buffer.byteLength(large));
 assert.equal(d.workerBundleSize('x'.repeat(64*1024*1024)).bytes,64*1024*1024);
 assert.throws(()=>d.workerBundleSize('あ'.repeat(Math.floor(64*1024*1024/3)+1)),/WORKER_UNCOMPRESSED_SIZE_LIMIT/);
 let uploads=0;
 await d.upload(c,'export default {}',async(u,o)=>{
  uploads++;assert.equal(u,'https://api.cloudflare.com/client/v4/accounts/'+c.account+'/workers/scripts/'+d.NAME);
  assert.equal(o.method,'PUT');assert.equal(o.redirect,'manual');
  assert.deepEqual(JSON.parse(await o.body.get('metadata').text()),meta);
  return Response.json({success:true,result:{}});
 });assert.equal(uploads,1);
 await d.upload(c,'export default {}',async(u,o)=>{
  assert.equal(o.method,'PUT');const m=JSON.parse(await o.body.get('metadata').text());
  assert.deepEqual(m.keep_bindings,['d1','plain_text','secret_text','durable_object_namespace']);assert.equal(m.bindings,undefined);
  assert.ok(!JSON.stringify(m).includes(c.lineSecret));return Response.json({success:true,result:{}});
 },{preserve:true});
 await d.upload(c,'export default {}',async(u,o)=>{const m=JSON.parse(await o.body.get('metadata').text());assert.deepEqual(m.keep_bindings,['d1','plain_text','secret_text','durable_object_namespace']);assert.deepEqual(m.bindings,d.setupBindings(approval));assert.ok(!JSON.stringify(m).includes(c.lineSecret));return Response.json({success:true,result:{}});},{preserve:true,approval});
 await d.provisionTest(c,async(url,o)=>{assert.equal(url,c.origin+'/d1-app/v1/internal/provision-test');assert.equal(o.method,'POST');assert.match(o.headers['x-zs-provision-proof'],/^[a-f0-9]{64}$/);assert.ok(!JSON.stringify(o).includes(c.seed));return Response.json({ok:true,state:'ready'},{status:201});});
 // Fixed activation: cron before flags, exact pair, no unknown resend.
 const menuC={...c,channel:'2012771887',messaging:{channel:'2012782629'},entryRev4Sync:true,assertEntryRev4SyncMain:async()=>{}};
 const oldCron=[d.CRON,d.NOTIFICATION_VALIDATION_CRON].map(cron=>({cron})),newCron=[...oldCron,{cron:d.ENTRY_STAGE_MENU_CRON}];let schedule=oldCron,cronWrites=0;
 const cronProvider=async(u,o)=>{assert.match(u,/\/schedules$/);if(o.method==='GET')return Response.json({success:true,result:{schedules:schedule}});assert.equal(o.method,'PUT');assert.deepEqual(JSON.parse(o.body),newCron);cronWrites++;schedule=newCron;return Response.json({success:true});};
 await assert.rejects(d.registerEntryMenuCron({...menuC,entryRev4Sync:false},cronProvider),/ENTRY_REV4_CRON_SCOPE/);
 assert.equal(cronWrites,0);assert.equal(await d.registerEntryMenuCron(menuC,cronProvider),true);assert.equal(cronWrites,1);assert.equal(menuC.entryRev4CronConfirmed,true);
 await assert.rejects(d.registerEntryMenuCron(menuC,cronProvider),/ENTRY_REV4_CRON_SCOPE/);assert.equal(cronWrites,1);
 const unknownCron={...menuC,entryRev4CronAttempted:false,entryRev4CronConfirmed:false};let unknownWrites=0;
 await assert.rejects(d.registerEntryMenuCron(unknownCron,async(u,o)=>{if(o.method==='GET')return Response.json({success:true,result:{schedules:oldCron}});unknownWrites++;throw Error('unknown')}),/ENTRY_REV4_CRON_RESULT_UNKNOWN/);
 await assert.rejects(d.registerEntryMenuCron(unknownCron,cronProvider),/ENTRY_REV4_CRON_SCOPE/);assert.equal(unknownWrites,1);
 const fakePdf={jwt:'synthetic-jwt',config:{}};let menuUploads=0;
 const menuUpload=async(u,o)=>{menuUploads++;const meta=JSON.parse(await o.body.get('metadata').text());assert.deepEqual(meta.bindings,require('../scripts/tournament-entry-deployment-witness.cjs').entryStageMenuBindings());assert.deepEqual(meta.keep_bindings,['d1','plain_text','secret_text','durable_object_namespace']);return Response.json({success:true,result:{}});};
 await assert.rejects(d.upload({...menuC,entryRev4CronConfirmed:false},'export default {}',menuUpload,{preserve:true,pdfAssets:fakePdf,enableEntryMenuSync:true}),/ENTRY_REV4_SYNC_UPLOAD_SCOPE/);
 await assert.rejects(d.upload(menuC,'export default {}',menuUpload,{preserve:true,pdfAssets:fakePdf,enableEntryMenuSync:true,enableLastAccess:true}),/ENTRY_REV4_SYNC_UPLOAD_SCOPE/);
 assert.equal(menuUploads,0);
 await d.upload(menuC,'export default {}',menuUpload,{preserve:true,pdfAssets:fakePdf,enableEntryMenuSync:true});assert.equal(menuUploads,1);
 await assert.rejects(d.upload(menuC,'export default {}',menuUpload,{preserve:true,pdfAssets:fakePdf,enableEntryMenuSync:true}),/ENTRY_REV4_SYNC_UPLOAD_SCOPE/);assert.equal(menuUploads,1);
 console.log('PASS stage entry menu activation: cron before flag upload, exact pair, existing bindings retained, unknown/non-replay');
 let fail=0;await assert.rejects(d.upload(c,'export default {}',async()=>{fail++;throw Error('timeout');}),/UPLOAD_RESULT_UNKNOWN/);
 assert.equal(fail,1);

 const witnessFetch=async(u,o)=>{
  assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');assert.ok(!o.headers.authorization&&!o.headers.cookie);
  if(u.endsWith('/d1-app/?utm_source=chatgpt.com'))return new Response(null,{status:303,headers:{location:'/d1-app/'}});
  if(u.endsWith('/d1-app/'))return new Response('<html>LINEでログイン /d1-app/v1/auth/session</html>',{headers:{'content-type':'text/html'}});
  if(u.endsWith('/auth/session')){assert.equal(o.headers['x-zs-request'],'1');return Response.json({ok:false,error:'unauthorized'},{status:401});}
  assert.ok(['/schedule/list','/d1-app/setup/','/setup/status','/setup/admin','/setup/opening'].some(p=>u.endsWith(p)));return Response.json({ok:false,error:'not_found'},{status:404});
 };
 const witness=await d.inspectPublicAuth(c,witnessFetch);assert.equal(witness.ok,true);assert.equal(witness.callbackRevision,false);assert.equal(witness.setupClosed,true);assert.equal(witness.trackingRedirect,true);
 const openSetup=await d.inspectPublicAuth(c,async(u,o)=>u.endsWith('/setup/status')?Response.json({ok:true}):witnessFetch(u,o));assert.equal(openSetup.ok,false);assert.equal(openSetup.setupClosed,false);
 const setupWitness=await d.inspectPublicAuth(c,async(u,o)=>u.endsWith('/d1-app/setup/')?new Response('初期管理者登録',{headers:{'content-type':'text/html'}}):u.endsWith('/setup/status')?Response.json({ok:false,error:'unauthorized'},{status:401}):['/setup/admin','/setup/opening'].some(p=>u.endsWith(p))?Response.json({ok:false,error:'method_not_allowed'},{status:405}):witnessFetch(u,o),true);assert.equal(setupWitness.ok,true);assert.equal(setupWitness.setupReady,true);
 const revised=await d.inspectPublicAuth(c,async(u,o)=>u.endsWith('/d1-app/')?new Response('<meta name="zs-auth-revision" content="callback-v2">LINEでログイン /d1-app/v1/auth/session',{headers:{'content-type':'text/html'}}):witnessFetch(u,o));assert.equal(revised.callbackRevision,true);assert.equal(revised.identityPreparation,false);
 const prepared=await d.inspectPublicAuth(c,async(u,o)=>u.endsWith('/d1-app/')?new Response('<meta name="zs-setup-preparation" content="identity-v1">LINEでログイン /d1-app/v1/auth/session',{headers:{'content-type':'text/html'}}):witnessFetch(u,o));assert.equal(prepared.identityPreparation,true);
 const failed=await d.inspectPublicAuth(c,async(u,o)=>u.endsWith('/d1-app/')?Response.json({ok:false,error:'unavailable'},{status:503}):witnessFetch(u,o));
 assert.equal(failed.ok,false);assert.equal(failed.pageHttp,503);assert.equal(failed.pageState,'unavailable');
 const configFailed=await d.inspectPublicAuth(c,async(u,o)=>u.endsWith('/auth/session')?Response.json({ok:false,error:'unavailable'},{status:503}):witnessFetch(u,o));
 assert.equal(configFailed.ok,false);assert.equal(configFailed.sessionState,'unavailable');

 const {handleBusinessStage,handleBusinessStageScheduled,BUSINESS_STAGE_CRON}=await import('../d1-staging/app-native/business-stage-worker.mjs');
 const binding={prepare(q){return {async first(){return db.prepare(q).get();},bind(...v){return {async first(){return db.prepare(q).get(...v);}};}};}};
 const e={APP_NATIVE_BFF_DB:binding,APP_NATIVE_BFF_ORIGIN:c.origin,APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'false',ZS_APP_STAGE_AUTH_ONLY:'true'};
 const req=p=>new Request(c.origin+p);
 const h=await handleBusinessStage(req('/d1-app/v1/health'),e);
 const tracked=await handleBusinessStage(req('/d1-app/?utm_source=chatgpt.com'),e);assert.equal(tracked.status,303);assert.equal(tracked.headers.get('location'),'/d1-app/');
 const setupEnv={...e,ZS_APP_STAGE_SETUP_ONLY:'true',APP_NATIVE_SETUP_ENABLED:'true',PHASE39_BOOTSTRAP_SUB_SHA256:approval.subjectHash,PHASE39_BOOTSTRAP_KEY:approval.authorization,APP_NATIVE_AUDIT_HMAC_KEY:'a'.repeat(64)};
 for(const p of ['/d1-app/setup/','/d1-app/v1/setup/status','/d1-app/v1/setup/admin','/d1-app/v1/setup/opening','/d1-app/v1/setup/lookup'])assert.equal((await handleBusinessStage(req(p),setupEnv)).status,404);
 assert.equal((await handleBusinessStage(req('/d1-app/v1/internal/provision-test'),setupEnv)).status,404);
 const scheduleWitness=async(u,o)=>u.endsWith('/d1-app/')?new Response('<meta name="zs-stage-schedule" content="master-v1"><a href="/d1-app/schedule/">日程</a>'):u.endsWith('/d1-app/schedule/')?new Response(null,{status:303,headers:{location:'/d1-app/live.html'}}):u.endsWith('/d1-app/live.html')?new Response(null,{status:303,headers:{location:'/d1-app/'}}):u.endsWith('/d1-live-transport.js')?new Response('SMD1Transport'):u.endsWith('/schedule/list')?Response.json({ok:false,error:'unauthorized'},{status:401}):Response.json({ok:false,error:'not_found'},{status:404});
 assert.equal(await d.inspectSchedule(c,scheduleWitness),true);assert.equal(await d.inspectSchedule(c,async(u,o)=>u.endsWith('/schedule/list')?Response.json({ok:true}):scheduleWitness(u,o)),false);
 const matchEntryWitness=async(u,o)=>{assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');const path=new URL(u).pathname+new URL(u).search;if(path==='/d1-app/liff/match.html')return new Response(null,{status:303,headers:{location:'/d1-app/liff/?entry=matchManageMenu'}});if(path==='/d1-app/liff/match.html?from=line')return new Response(null,{status:303,headers:{location:'/d1-app/liff/?entry=matchManage'}});if(path==='/d1-app/liff/?entry=matchManage')return new Response('{"matchManage":"/d1-app/liff/match.html?from=line","matchManageMenu":"/d1-app/liff/match.html"}');throw Error('unexpected probe');};
 assert.equal(await d.inspectMatchManagementEntry(c,matchEntryWitness),true);
 for(const path of ['/d1-app/liff/match.html','/d1-app/liff/match.html?from=line','/d1-app/liff/?entry=matchManage'])assert.equal(await d.inspectMatchManagementEntry(c,(u,o)=>u.endsWith(path)?Promise.resolve(new Response('old',{status:200})):matchEntryWitness(u,o)),false);
 assert.equal(await d.inspectMatchManagementEntry(c,(u,o)=>u.endsWith('/?entry=matchManage')?Promise.resolve(new Response('{"matchManage":"/d1-app/liff/match.html"}')):matchEntryWitness(u,o)),false);
 console.log('Public match launch witness: LINE and menu fixed route split, stale mapping and unauthorized shell rejected PASS');
 const assets=require('../scripts/app-native-legacy-assets.cjs').legacyAssets(require('node:path').resolve(__dirname,'..'));
 const builder=require('../scripts/app-native-miniapp-menu-stage.cjs');
 const menuAssets=builder.stageMenuAssets(require('node:path').resolve(__dirname,'..'));
 assert.equal(Buffer.from(menuAssets['miniapp-menu-logo.webp'],'base64').toString('ascii',8,12),'WEBP');
 const menuBuild=builder.stageMenuLegacy(assets);
 for(const name of ['live.js','match.js','d1-attendance.js','d1-schedule-master.js','d1-visitor.js','d1-visitor-admin.js','d1-participant-view.js','d1-my-smash.js','d1-my-smash-gacha.js','registration.js']){
  assert.match(menuBuild[name],/zs-miniapp-nav-v1/);
  new (require('node:vm').Script)(menuBuild[name],{filename:name});
 }
 assert.match(menuBuild['tournament-entry.html'],/zs-miniapp-nav-v1/);
 // The staging worker bundle and its post-upload checks must use the same
 // transformed bytes. The public witnesses remain exact, not substring probes.
 const stageBuildSrc=require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../scripts/app-native-business-stage.cjs'),'utf8');
 assert.equal((stageBuildSrc.match(/\.stageMenuLegacy\(/g)||[]).length,1);
 assert.ok(stageBuildSrc.includes("const deploymentAssets=Object.freeze(require('./app-native-miniapp-menu-stage.cjs').stageMenuLegacy(nrDelivery.assets));"));
 assert.ok(stageBuildSrc.includes('config(c,dir,deploymentAssets,nrDelivery.initialOverrides)'));
 assert.ok(stageBuildSrc.includes('buildAssetDeclarations(assets,initialOverrides,'));
 for(const [page,key] of [['live.html','live.js'],['match.html','match.js'],['participants.html','d1-participant-view.js']]){
  assert.notEqual(assets[key],menuBuild[key],key+' must be transformed');
  const hash=require('node:crypto').createHash('sha256').update(menuBuild[key]).digest('hex');
  assert.ok(menuBuild[page].includes(key+'?v='+hash),page+' must use the bytes verified after upload');
 }
 const stageWorkerSrc=require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../d1-staging/app-native/business-stage-worker.mjs'),'utf8');
 assert.match(stageWorkerSrc,/const menuRoute=!PRODUCTION_NORMAL_RUNTIME&&liffOnly/);
 for(const route of ['parking/list','parking/change','parking/lookup','miniapp-menu/challenge','miniapp-menu/exchange','miniapp-menu/context','miniapp-menu/summary','miniapp-menu/launch'])assert.ok(stageWorkerSrc.includes("'"+route+"'"),route);
 assert.match(assets['live.html'],/id="manageDialog"/);assert.match(assets['live.html'],/id="scheduleEditDialog"/);assert.doesNotMatch(assets['live.html'],/static.line-scdn|src="runtime-config/);const originalLive=require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../live.js'),'utf8');
 assert.doesNotMatch(assets['live.html'],/<a[^>]*>認証画面<\/a>/);assert.match(assets['live.html'],/収支の確定は、古い日付から順に行ってください。/);assert.match(assets['live.html'],/id="cashDisabledReason"/);assert.match(assets['live.html'],/id="d1ArchiveOpen"/);assert.match(assets['live.html'],/d1-archive-review.js/);assert.match(assets['d1-archive-review.js'],/SMD1ArchiveReview/);
 const {receiptUiEdits,navigationUiEdits,ledgerInputUiEdits,formValidationUiEdits,releaseUiEdits,usabilityUiEdits,scheduleShareUiEdits,multiuserUiEdits,collectionUiEdits,faultIsolationUiEdits,receiptProgressUiEdits,finalScreenUiEdits,dutyTodoUiEdits,homeCashUiEdits,collection1249UiEdits,parking1259UiEdits}=require('../scripts/app-native-legacy-assets.cjs');
 const popupEdits=[
  ["     button.className='btn-green';button.textContent='確定解除';","     button.className='btn-outline';button.textContent='確定解除';"],
  [" $('doConfirmAction').className=act==='delete'?'btn-danger':'btn-green';"," $('doConfirmAction').className=act==='delete'?'btn-danger':act==='unlock'?'btn-outline':'btn-green';\n $('confirmActionDialog').setAttribute('data-popup-kind',act==='delete'?'danger':'confirm');"],
  [" $('scheduleActionSubmit').className=action==='delete'?'btn-danger':'btn-green';"," $('scheduleActionSubmit').className=action==='delete'?'btn-danger':'btn-green';\n $('scheduleActionDialog').setAttribute('data-popup-kind',action==='delete'?'danger':'confirm');"]
 ];
 const {setupEntryPersonalInfo}=require('../scripts/tournament-entry-personal-info-ui.cjs');
 const entryPersonalInfoEdits=[['if(S.actor.developerFeaturesEnabled===true){','if(S.actor.developerFeaturesEnabled===true){('+setupEntryPersonalInfo.toString()+')(S.actor,(path,body)=>window.SMD1Transport.call(path,body));']];
 const nativeReceiptEdits=[...receiptUiEdits,...navigationUiEdits,...popupEdits,...ledgerInputUiEdits,...formValidationUiEdits,...releaseUiEdits,...parking1259UiEdits,...usabilityUiEdits,...scheduleShareUiEdits,...multiuserUiEdits,...collectionUiEdits,...entryPersonalInfoEdits,...faultIsolationUiEdits,...receiptProgressUiEdits,...finalScreenUiEdits,...dutyTodoUiEdits,...homeCashUiEdits,...collection1249UiEdits];
 assert.match(assets['live.js'],/S.actor\?\.receiptAvailable/);assert.match(assets['live.js'],/RECEIPT_AFTER_LEDGER_UNKNOWN/);assert.match(assets['stage-ui.js'],/収支・領収書を再登録せず更新で確認/);
 let priorLive=assets['live.js'];for(const [from,to] of [...nativeReceiptEdits].reverse()){assert.ok(priorLive.includes(to),'reverse native edit: '+to.slice(0,120));priorLive=priorLive.replace(to,from);}
 assert.equal(priorLive.replace("\n window.SMD1ArchiveReview?.setup(S.actor);\n window.SMD1ReceiptReview?.setup(S.actor);\n window.SMD1MatchArchive?.setup(S.actor);","").replace("notice.textContent=S.actor.guestShareAvailable?'D1移行中：集金・会計・対戦表・閲覧QRが利用できます。領収書は未接続です。':'D1移行中：集金・会計・対戦表が利用できます。領収書・閲覧QRは未接続です。';","notice.textContent='D1移行中：集金・会計・対戦表が利用できます。領収書・閲覧QR等は未接続です。';"),originalLive);
 assert.doesNotMatch(originalLive,/SMD1ArchiveReview/);
 // Exercise the actual generated home-control sync and event bindings.
 {
  const vm=require('node:vm'),nodes=new Map(),calls=[],messages=[],file={name:'fictional.png'};
  const $=id=>{if(!nodes.has(id))nodes.set(id,{disabled:true,value:'',options:[{value:'PR-test'}],files:[],listeners:{},querySelectorAll(){return [];},addEventListener(k,fn){this.listeners[k]=fn;},click(){if(!this.disabled)calls.push(['picker']);}});return nodes.get(id);};
  const S={actor:{role:'admin',collectionAvailable:true,ledgerAvailable:true,receiptAvailable:true},pending:new Set(),overview:{ledger:{rowId:'P-PR-test',version:1,status:'open',receiptFileId:''},practice:{date:'2026-11-28'},collectionAccess:{canCollect:false}}};
  const ctx=vm.createContext({$,S,CASH:{},today:()=> '2026-11-25',window:{SMStageUX:{isBusy:()=>false}},toast:x=>messages.push(x),guard:async fn=>fn(),gateEdit:()=>{},uploadReceipt_:async(f,r)=>calls.push(['upload',f.name,r.rowId,r.version]),reload:async()=>calls.push(['reload']),viewReceipt_:id=>calls.push(['view',id])});
  const src=assets['live.js'];
  vm.runInContext(src.slice(src.indexOf('function nativeHomeMenuAllowed_(){'),src.indexOf('function nativeHomeAuthorityError_(e){')),ctx);
  vm.runInContext(src.slice(src.indexOf('function homeCashAvailable_(){'),src.indexOf('function openCash(){')),ctx);
  vm.runInContext(src.slice(src.indexOf('function syncPaymentControls(){'),src.indexOf('function drainPaymentQueue_(){')),ctx);
  vm.runInContext(src.slice(src.indexOf(' let homeReceiptTarget=null;'),src.indexOf(" $('ledgerViewReceipt').addEventListener('click'")),ctx);
  const sync=()=>vm.runInContext('syncPaymentControls()',ctx);
  sync();assert.equal($('receiptBtn').disabled,false);assert.equal($('homeReceipt').disabled,false);assert.equal($('homeReceiptView').disabled,true);
  $('receiptBtn').listeners.click();assert.deepEqual(calls,[['picker']]);
  $('homeReceipt').files=[file];await $('homeReceipt').listeners.change();assert.deepEqual(calls.slice(1),[['upload','fictional.png','P-PR-test',1],['reload']]);
  $('receiptBtn').listeners.click();S.overview.ledger.version=2;await $('homeReceipt').listeners.change();assert.equal(calls.filter(x=>x[0]==='upload').length,1);assert.match(messages.at(-1),/対象の収支行が変わりました/);
  S.overview.ledger.receiptFileId='attached';sync();assert.equal($('homeReceiptView').disabled,false);$('homeReceiptView').listeners.click();assert.deepEqual(calls.at(-1),['view','P-PR-test']);
  S.overview.ledger.status='confirmed';sync();assert.equal($('receiptBtn').disabled,true);assert.equal($('homeReceipt').disabled,true);assert.equal($('homeReceiptView').disabled,false);
  S.overview.ledger.status='open';S.pending.add('amount');sync();assert.equal($('receiptBtn').disabled,true);assert.equal($('homeReceipt').disabled,true);assert.equal($('homeReceiptView').disabled,true);
  S.pending.clear();S.homeReadFailed=true;sync();assert.equal($('homeReceipt').disabled,true);assert.equal($('homeReceiptView').disabled,true);
  S.homeReadFailed=false;S.actor.receiptAvailable=false;sync();assert.equal($('homeReceipt').disabled,true);assert.equal($('homeReceiptView').disabled,true);
  S.actor.receiptAvailable=true;S.actor.role='member';sync();assert.equal($('receiptBtn').disabled,true);assert.equal($('homeReceiptView').disabled,true);
  S.actor.role='duty';S.overview.ledger=null;sync();assert.equal($('receiptBtn').disabled,true);assert.equal($('homeReceipt').disabled,true);
  console.log('Native home receipt picker, target version and view controls: PASS');
 }

 assert.match(assets['live.html'],/id="d1MatchArchiveOpen"/);assert.match(assets['d1-match-archive.js'],/SMD1MatchArchive/);
 assert.match(assets['live.html'],/id="d1DeveloperHeading"[^>]*hidden[^>]*><span class="sky-legacy-symbol">🛠️ <\/span>開発者メニュー/);
 assert.match(assets['live.html'],/id="d1DeveloperPinOpen"[^>]*hidden disabled(?:[^>]*)><span class="sky-legacy-symbol">🔑 <\/span>パスフレーズ設定/);
 for(const id of ['Current','Next','Confirm'])assert.match(assets['live.html'],new RegExp('id="d1DeveloperPin'+id+'" type="text"'));
 assert.match(assets['live.html'],/id="d1DeveloperMasterCurrent" type="text" readonly/);assert.match(assets['live.html'],/id="d1DeveloperMasterOpen"[^>]*hidden disabled[^>]*><span class="sky-legacy-symbol">🔑 <\/span>パスフレーズ設定/);
 assert.match(assets['d1-developer-enroll.js'],/developerMasterAvailable!==true/);
 const menuHtml=assets['live.html'].match(/<dialog id="manageDialog"[\s\S]*?<\/dialog>/)[0];
 const order=['cashCounter','openLedger','managePeople','matchManage','d1AuditOpen','d1NoticeOpen','d1DeveloperMasterOpen','d1PerfOpen','d1ReceiptReviewOpen'];assert.deepEqual(order.map(id=>menuHtml.indexOf('id="'+id+'"')).slice().sort((a,b)=>a-b),order.map(id=>menuHtml.indexOf('id="'+id+'"')));assert.ok(order.every(id=>menuHtml.includes('id="'+id+'"')));
 assert.doesNotMatch(menuHtml,/id="(?:d1MenuReimbursement|d1ArchiveHubOpen)"/);
 assert.match(assets['live.html'],/id="reimbursementBtn"/);assert.match(assets['live.html'],/id="d1ArchiveHub"/);
 assert.doesNotMatch(menuHtml,/id="d1ProxyAttendanceOpen"/);assert.doesNotMatch(assets['live.html'],/id="d1ProxyAttendanceDialog"/);assert.match(assets['live.html'],/id="participantDialog"[\s\S]*?id="d1ProxyAttendanceOpen"[\s\S]*?id="d1ProxyAttendancePanel"/);assert.match(assets['live.js'],/SMD1ProxyAttendance\?\.setup\(S.actor\)/);assert.doesNotMatch(assets['live.html'],/参加連絡・予定修正/);assert.doesNotMatch(assets['attendance.html'],/参加連絡・予定修正/);
 assert.match(assets['live.js'],/return '練習開催：'\+p.place\+'\('/);assert.match(assets['live.js'],/i===5&&r.receiptFileId/);
 assert.match(assets['live.html'],/id="managePeople"[^>]*><span class="sky-legacy-symbol">[^<]*<\/span>参加者管理<\/button>/);
 assert.match(assets['live.html'],/id="participantTitle"[^>]*><span class="sky-legacy-symbol">[^<]*<\/span>参加者管理<\/h2>/);
 assert.match(assets['live.js'],/action==='delete'&&\(isVisitorParticipant_\(p\)\|\|p\.collectionCompleted\)/);
 assert.match(assets['live.html'],/id="participantTabs"/);assert.match(assets['live.html'],/id="participantAttendance"[^>]*><option value="attend">参加<\/option><option value="undecided">未定<\/option><option value="absent">欠席/);
 assert.match(assets['visitor-admin.html'],/id="visitorAdminTabs"/);assert.match(assets['live.html'],/id="visitorAdminTabs"/);
 assert.doesNotMatch(assets['live.html'],/id="d1AllVisitor(?:Open|Dialog|Search)"/);
 for(const vr of ['visitor-approval.js','d1-visitor-admin-review.js']){assert.doesNotMatch(assets[vr],/adminDelete|openDelete\(data,true\)/);assert.match(assets[vr],/action:'delete'/);}
 assert.match(assets['visitor-admin.html'],/id="visitorMineDeleteDialog"/);
 assert.match(assets['live.html'],/class="home-footer-buttons"[^>]*><button[^>]*id="homeCashCounter"[^>]*disabled[^>]*>現金確認<\/button><button[^>]*id="confirm"/);
 assert.match(assets['live.js'],/homeCashAvailable_\(\)\)openCash\(\)/);
 {const guard=assets['live.js'].match(/function homeCashAvailable_\(\)\{[^\n]+\}/)[0];const S={actor:{role:'duty',collectionAvailable:true},practiceId:'PR-1',overview:{practice:{practiceId:'PR-1'},ledger:{status:'confirmed'}},pending:new Set()};const can=new Function('S','CASH','$',guard+';return homeCashAvailable_();');const cash={disabled:false};assert.equal(can(S,{},()=>cash),true);
  for(const patch of [{homeReadFailed:true},{homeAccessDenied:true},{paymentNeedsRefresh:true},{pending:new Set(['payment'])},{practiceId:'PR-2'},{actor:{role:'member',collectionAvailable:true}},{actor:{role:'admin',collectionAvailable:false}}])assert.equal(can({...S,...patch},{},()=>cash),false);
  assert.equal(can(S,null,()=>cash),false);assert.equal(can(S,{},()=>({disabled:true})),false);}
 assert.match(assets['participants-tall.html'],/id="participantViewTabs"/);assert.match(assets['participants-tall.html'],/d1-participant-tall\.js/);assert.doesNotMatch(assets['participants-tall.html'],/d1-live-transport\.js|sdk\.js" async/);
 assert.match(assets['participants.html'],/id="participantViewTabs"/);assert.doesNotMatch(assets['participants.html'],/登録日|更新日|participantEdit|participantDelete|src="live.js/);
 for(const name of ['d1-local-ui.js','d1-participant-view.js','d1-audit-ui.js','visitor-approval.js','d1-visitor-admin-review.js','live.js'])new(require('node:vm').Script)(assets[name],{filename:name});
 {const w={},ctx={window:w,document:{readyState:'loading',addEventListener(){}}};require('node:vm').runInNewContext(assets['d1-local-ui.js'],ctx);
 const rows=[{date:'2027-02-14',startTime:'09:00',endTime:'13:00',place:'曽谷公民館',enabled:false},{date:'2027-02-07',startTime:'09:00',endTime:'13:00',place:'曽谷公民館',enabled:true}];
 assert.equal(w.SMD1LocalUI.scheduleText(rows,'2027-02'),'2027年2月\n2/7(日)9:00～13:00@曽谷公民館\n2/14(日)9:00～13:00@曽谷公民館');assert.equal(w.SMD1LocalUI.scheduleText(rows,'2027-03'),'');assert.equal(w.SMD1LocalUI.scheduleText([],'2027-02'),'');}
 console.log('Native operation menu, ledger receipt placement, roster filters, consolidated visitor and monthly clipboard format PASS (generated assets)');
 assert.match(assets['d1-developer-enroll.js'],/open.disabled=!allowed\|\|busy\|\|unknown/);
 assert.match(assets['live.html'],/id="d1PerfOpen"[^>]*hidden disabled/);
 assert.match(menuHtml,/<button[^>]*id="d1LineQuotaOpen"[^>]*hidden disabled[^>]*>[\s\S]*?<\/button><button[^>]*id="d1SystemStatusOpen"[^>]*hidden disabled/);
 assert.ok(assets['stage-ui.css'].includes('.stage-ui #manageDialog #d1LineQuotaOpen{min-width:0}'));assert.ok(assets['stage-ui.css'].includes('.stage-ui #manageDialog #d1SystemStatusOpen{min-width:0}'));
 assert.match(menuHtml,/id="d1SystemStatusOpen"[^>]*hidden disabled/);assert.match(assets['live.html'],/id="d1SystemStatusDialog"/);assert.match(assets['live.js'],/SMD1SystemStatusUI\?\.setup/);assert.match(assets['d1-live-transport.js'],/developer\/system-status/);assert.match(assets['d1-audit-ui.js'],/developer\/system-status/);
 assert.match(assets['live.js'],/S.actor.developerAvailable===true&&window.SMD1Transport\?\.observePerformance/);
 {
  const vm=require('node:vm'),window={},samples=[];let tick=0,calls=0,reject=false;
  vm.runInNewContext(assets['d1-live-transport.js'],{window,location:new URL('https://zenryoku-smash-app-native-business-stage.example.workers.dev/d1-app/liff/live.html'),performance:{now:()=>tick},AbortSignal,fetch:async()=>{calls++;tick+=12;return Response.json(reject?{ok:false,error:'unauthorized'}:{ok:true,data:{authenticated:true,active:true,admin:true,role:'admin',csrfToken:'fictional-secret',memberId:'M-private',participationAvailable:true}},{status:reject?401:200});}});
  const transport=window.SMD1Transport;await transport.call('/api/session');assert.equal(samples.length,0);
  transport.observePerformance(v=>samples.push(JSON.parse(JSON.stringify(v))));await transport.call('/api/session');reject=true;await assert.rejects(()=>transport.call('/api/session'));reject=false;
  assert.deepEqual(samples,[{path:'auth/session',ms:12,ok:true},{path:'auth/session',ms:12,ok:false}]);
  transport.observePerformance(null);await transport.call('/api/session');assert.equal(samples.length,2);assert.equal(calls,4);
  transport.observePerformance(()=>{throw Error('diagnostic only');});await transport.call('/api/session');assert.equal(calls,5);
  console.log('Native opt-in timing: no extra fetch, no identity or response values, stopped observer and isolated callback: PASS');
 }
 {
  const vm=require('node:vm'),window={};let sessions=0,apiCalls=0,gate=null,admin=true,denied=false;
  vm.runInNewContext(assets['d1-live-transport.js'],{window,location:new URL('https://zenryoku-smash-app-native-business-stage.example.workers.dev/d1-app/liff/live.html'),AbortSignal,fetch:async(u,o)=>{
   if(u.endsWith('/auth/session')){sessions++;if(gate)await gate;return Response.json(denied?{ok:false,error:'unauthorized'}:{ok:true,data:{authenticated:true,active:true,admin,role:admin?'admin':'member',csrfToken:'fresh-csrf',memberId:'M-test',participationAvailable:true,notificationAvailable:admin}},{status:denied?401:200});}
   apiCalls++;assert.ok(u.endsWith('/notification/follow-plan'));assert.equal(o.headers['x-csrf-token'],'fresh-csrf');return Response.json({ok:true,data:{days:[]}});
  }});
  const api=window.SMD1Transport;let release;gate=new Promise(r=>release=r);
  const concurrent=[api.call('/api/session'),api.call('/api/notification/follow-plan',{}),api.call('/api/session')];assert.equal(sessions,1);release();await Promise.all(concurrent);gate=null;assert.equal(apiCalls,1);
  await api.call('/api/session');assert.equal(sessions,2); // no completed-response cache
  admin=false;gate=new Promise(r=>release=r);const demotion=Promise.allSettled([api.call('/api/session'),api.call('/api/notification/follow-plan',{})]);assert.equal(sessions,3);release();const result=await demotion;gate=null;assert.equal(result[0].value.role,'member');assert.equal(result[1].status,'rejected');assert.equal(apiCalls,1);
  denied=true;gate=new Promise(r=>release=r);const failed=Promise.allSettled([api.call('/api/session'),api.call('/api/session')]);assert.equal(sessions,4);release();assert.ok((await failed).every(v=>v.status==='rejected'));gate=null;denied=false;admin=true;
  await api.call('/api/session');assert.equal(sessions,5);
  console.log('Concurrent session reads: one in-flight GET, independent role checks, no stale cache, failure resets PASS');
 }
 assert.match(assets['live-access-v2.js'],/roleLocked=[^;]*m.roleProtected===true/);
 assert.match(assets['live-access-v2.js'],/withdraw.disabled=[^;]*m.roleProtected===true/);
 assert.match(assets['d1-archive-review.js'],/developerFeaturesEnabled!==true\|\|actor\?\.developerAvailable===true/);
 assert.match(assets['d1-receipt-review.js'],/developerFeaturesEnabled!==true\|\|actor\?\.developerAvailable===true/);
 // Exercise the actual delivered archive UI, including explicit consent and
 // cancel; opening a history or a preview must never call the write route.
 {
  const nodes=new Map(),requests=[],errors=[];
  const make=()=>({hidden:false,disabled:false,open:false,children:[],handlers:{},textContent:'',
   addEventListener(k,fn){this.handlers[k]=fn;},append(...x){this.children.push(...x);},replaceChildren(){this.children=[];},
   showModal(){this.open=true;},close(){this.open=false;this.handlers.close?.();}});
  const $=id=>{if(!nodes.has(id))nodes.set(id,make());return nodes.get(id);};
  const practiceId='PR-SYN-MATCH-UI01',deleteOperationId='OP-SYN-UI-DELETE01',previewToken='a'.repeat(64);
  const item={practiceId,deleteOperationId,verified:true,date:'2026-12-01',place:'架空会場',deletedAt:'2026-11-25T00:00:00Z',revisionCount:2,operationCount:2,linkCount:1,availability:'review_only'};
  let restored=false;
  const browser={SMStageUX:{isBusy:()=>false,run:async(_,fn)=>fn(),showError:async e=>errors.push(e.message)},
   SMDate:{date:x=>x,dateTimeJst:x=>x},
   SMD1Transport:{call:async(path,body)=>{requests.push({path,body});if(path.endsWith('archive-list'))return {readOnly:true,records:[{...item,availability:restored?'active_match_exists':'review_only'}],next:null};if(path.endsWith('restore-preview'))return {practiceId,deleteOperationId,previewToken,record:item};if(path.endsWith('/restore')){restored=true;return {restored:true,operationId:body.operationId};}throw Error('unexpected route');}}};
  const ctx=require('node:vm').createContext({window:browser,document:{getElementById:$,createElement:make},crypto:{randomUUID:()=> 'OP-SYN-UI-RESTORE01'}});
  require('node:vm').runInContext(assets['d1-match-archive.js'],ctx);
  browser.SMD1MatchArchive.setup({role:'member',matchAvailable:true});assert.equal($('d1MatchArchiveOpen').disabled,true);
  browser.SMD1MatchArchive.setup({role:'admin',matchAvailable:true,developerFeaturesEnabled:true,developerAvailable:false});assert.equal($('d1MatchArchiveOpen').disabled,true);assert.equal($('d1MatchArchiveOpen').hidden,true);
  browser.SMD1MatchArchive.setup({role:'admin',matchAvailable:true,developerFeaturesEnabled:true,developerAvailable:true});assert.equal($('d1MatchArchiveOpen').disabled,false);
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  $('d1MatchArchiveOpen').handlers.click();await flush();
  const button=$('d1MatchArchiveRecords').children[0].children.at(-1);
  assert.equal(button.disabled,false);button.handlers.click();await flush();
  assert.equal($('d1MatchRestoreConfirm').open,true);
  $('d1MatchRestoreCancel').handlers.click();assert.equal($('d1MatchRestoreConfirm').open,false);
  assert.equal(requests.filter(x=>x.path.endsWith('/restore')).length,0);
  button.handlers.click();await flush();await $('d1MatchRestoreExecute').handlers.click();await flush();
  assert.equal(requests.filter(x=>x.path.endsWith('/restore')).length,1);
  assert.equal(requests.find(x=>x.path.endsWith('/restore')).body.previewToken,previewToken);
  assert.equal($('d1MatchArchiveRecords').children[0].children.at(-1).disabled,true);
  assert.deepEqual(errors,[]);
  console.log('Native match archive explicit preview/cancel/restore button wiring: PASS');
 }
 assert.match(assets['live.html'],/id="d1ReceiptReviewOpen"/);assert.match(assets['d1-receipt-review.js'],/SMD1ReceiptReview/);
 assert.match(assets['guest.html'],/guestRounds/);assert.doesNotMatch(assets['guest.html'],/workers\.dev/);assert.match(assets['guest.js'],/\/d1-app\/v1\/match\/guest/);assert.match(assets['guest.js'],/credentials:'omit'/);
 assert.equal((await handleBusinessStage(req('/d1-app/guest.html'),setupEnv,{legacyAssets:assets})).status,404);
 // Run the generated setupRegistration_ and complete bootD1Standard_,
 // not a hand-extracted event handler. The event must actually be installed.
 {
  const vm=require('node:vm'),nodes=new Map(),location={href:''},S={};
  const $=id=>{if(!nodes.has(id))nodes.set(id,{disabled:true,hidden:false,style:{},textContent:'',addEventListener(k,fn){this[k]=fn;},append(){}});return nodes.get(id);};
  const src=assets['live.js'],slice=(start,end)=>src.slice(src.indexOf(start),src.indexOf(end));
  const actor={role:'admin',participationAvailable:true,memberManagementAvailable:true,collectionAvailable:false};
  const ctx=vm.createContext({$,S,location,document:{querySelectorAll:()=>[...nodes.values()],createElement:()=>({})},window:{SMStageUX:{isBusy:()=>false}},call:async()=>actor,refreshRegistration_:()=>{},close:()=>{},registrationPending:false});
  vm.runInContext(slice('function setupRegistration_(){','async function boot(){')+'\n'+slice('async function bootD1Standard_(){','function showHomeReadError_('),ctx);
  await vm.runInContext('bootD1Standard_()',ctx);
  assert.equal($('stageRegistrationOpen').disabled,false);
  assert.equal(typeof $('stageRegistrationOpen').click,'function');
  $('stageRegistrationOpen').click();assert.equal(location.href,'/d1-app/liff/registration.html');
  location.href='';S.actor.participationAvailable=false;$('stageRegistrationOpen').click();assert.equal(location.href,'');
  S.actor.participationAvailable=true;S.actor.role='member';$('stageRegistrationOpen').click();assert.equal(location.href,'');
 }
 assert.match(assets['attendance.html'],/id="attendanceForm"/);
 assert.match(assets['attendance.html'],/d1-live-transport.js/);
 // Every existing content-versioned reference must match the final served JS.
 const revisionPages={
  'live.html':['visitor-approval.js','d1-local-ui.js','live.js','date-format.js','d1-proxy-attendance.js'],
  'match.html':['match.js','date-format.js','match-scoreboard.js'],
  'match-view.html':['match.js','date-format.js','match-scoreboard.js'],
  'visitor.html':['date-format.js','cash-reconcile.js','d1-live-transport.js','stage-ui.js','d1-ui-interaction.js','d1-visitor-review.js','d1-visitor.js'],
  'visitor-admin.html':['date-format.js','d1-live-transport.js','stage-ui.js','d1-ui-interaction.js','d1-visitor-admin-review.js','d1-visitor-admin.js'],
  'schedule-master.html':['date-format.js','cash-reconcile.js','d1-live-transport.js','stage-ui.js','d1-ui-interaction.js','d1-schedule-master.js','d1-local-ui.js']
 };
 for(const page of ['live.html','visitor.html','visitor-admin.html','schedule-master.html','participants.html','participants-tall.html','match.html','match-view.html'])revisionPages[page]=[...(revisionPages[page]||[]),'d1-sky-header-fit.js'];
 for(const [page,names] of Object.entries(revisionPages)){
  const sources=[...assets[page].matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)].map(m=>m[1]);
  for(const name of names){
   const expected=name+'?v='+require('node:crypto').createHash('sha256').update(assets[name]).digest('hex');
   assert.deepEqual(sources.filter(src=>src.split('?')[0]===name),[expected],page+' '+name);
  }
  assert.deepEqual(sources.filter(src=>/\?v=[0-9a-f]{64}$/.test(src)).map(src=>src.split('?')[0]).sort(),[...names].sort(),page+' revision coverage');
 }
 assert.match(assets['live.html'],/<form id="ledgerEditForm" novalidate>/);
 assert.match(assets['live.html'],/<span class="sky-legacy-symbol">💴 <\/span>立替精算<\/h2><p class="native-entry-description">/);assert.match(assets['live.html'],/id="ledgerEditTitle">📊 収支を追加<\/h2>/);assert.match(assets['stage-ui.css'],/#reimbursementForm,\.stage-ui #ledgerEditForm\{padding:6px 9px 8px\}/);
 assert.match(assets['live.js'],/収支の内容を修正してください。/);
 for(const id of ['ledgerEditIncome','ledgerEditExpense','ledgerReimbursementAmount','reimbursementAmount']){
  const tag=[...assets['live.html'].matchAll(/<input\b[^>]*>/g)].find(m=>m[0].includes('id="'+id+'"'))?.[0];
  assert.ok(tag&&tag.includes('placeholder="0"')&&!/\bvalue=/.test(tag),id);
 }
 assert.match(assets['attendance.html'],/d1-attendance.js/);
 assert.doesNotMatch(assets['attendance.html'],/src="live.js|manageDialog|overview|live.html/);
 assert.match(assets['visitor.html'],/id="visitorForm"/);assert.match(assets['visitor.html'],/id="visitorMineEditForm"/);assert.match(assets['visitor.html'],/id="visitorMineDeleteDialog"/);
 assert.doesNotMatch(assets['visitor.html'],/src="live\.js|id="manageDialog"|id="visitorAdminMenu"|id="visitorAdminDialog"|id="visitorDecisionDialog"|live\.html/);
 assert.match(assets['visitor.html'],/d1-visitor-review\.js\?v=/);assert.match(assets['visitor.html'],/d1-visitor\.js\?v=/);
 assert.match(assets['d1-visitor.js'],/function registerVisitor_\(/);assert.match(assets['d1-visitor.js'],/function visitorFormDraft_\(/);
 assert.doesNotMatch(assets['d1-visitor.js'],/openVisitorForm_|\/api\/overview/);
 assert.match(assets['d1-visitor-review.js'],/function loadMine/);assert.doesNotMatch(assets['d1-visitor-review.js'],/visitorAdminMenu'\)\.addEventListener/);
 for(const name of ['d1-visitor.js','d1-visitor-review.js'])new (require('node:vm').Script)(assets[name],{filename:name});
 assert.match(assets['visitor-admin.html'],/id="visitorAdminCards"/);assert.match(assets['visitor-admin.html'],/id="visitorDecisionDialog"/);
 assert.match(assets['visitor-admin.html'],/id="visitorMineEditForm"/);assert.match(assets['visitor-admin.html'],/id="visitorAdminPageClose"/);
 // Administrator routes never offer developer-only withdrawal.
 assert.doesNotMatch(assets['visitor-admin.html'],/src="live\.js|id="manageDialog"|id="visitorForm"/);
 for(const [page,script] of [['live.html','visitor-approval.js'],['visitor-admin.html','d1-visitor-admin-review.js']]){
  const html=assets[page],ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  for(const id of ['visitorMineDeleteDialog','visitorMineDeleteText','visitorMineDeleteCancel','visitorMineDeleteSave','visitorAdminCards','visitorAdminPractice','visitorAdminStatus'])assert.equal(ids.filter(x=>x===id).length,1,page+' '+id);
  // Exercise the delivered scripts with synthetic data and a minimal DOM/API.
  // The real authorization/transaction checks remain in the auth-BFF regression.
  const vm=require('node:vm'),nodes=new Map();
  const make=()=>({children:[],handlers:{},value:'',open:false,disabled:false,append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x},addEventListener(k,f){this.handlers[k]=f},setAttribute(){},showModal(){this.open=true},close(){this.open=false}});
  const document={createElement:make,getElementById(id){if(!ids.includes(id))return null;if(!nodes.has(id))nodes.set(id,make());return nodes.get(id)}};
  const $=id=>document.getElementById(id),today='2026-12-13';
  let errors=[],calls=[],confirmed=[],rows=[{requestId:'VR-pending',practiceId:'P',date:today,name:'架空',version:2,status:'pending'},{requestId:'VR-approved',practiceId:'P',date:today,name:'承認済',version:3,status:'approved'},{requestId:'VR-rejected',practiceId:'P',date:today,name:'却下',version:4,status:'rejected'},{requestId:'VR-past',practiceId:'OLD',date:'2026-12-12',name:'過去',version:0,status:'pending'}];
  const window={SMDate:{todayJst:()=>today,date:x=>x,dateTimeJst:()=> '2026/12/13 10:00'},SMStageUX:{run:async(_,fn)=>fn(),showError:async(e)=>{errors.push(String(e))}}};
  const api=async(path,body)=>{calls.push({path,body});if(path.endsWith('/admin-list'))return {requests:rows,confirmedPracticeIds:confirmed};if(path.endsWith('/modify')){rows=rows.filter(r=>r.requestId!==body.requestId);return {requestId:body.requestId,status:'withdrawn',version:body.expectedVersion+1}}throw Error(path)};
  vm.runInNewContext(assets[script],{window,document,crypto:{randomUUID:()=> 'fictional-op'}},{filename:script});
  const setup=developerAvailable=>window.SMVisitor.setup({api,actor:{role:'admin',developerAvailable}});
  const flatten=n=>[n,...n.children.flatMap(flatten)];
  const deletes=()=>$('visitorAdminCards').children.map(c=>flatten(c).filter(x=>x.textContent==='削除'));
  const writes=()=>calls.filter(x=>x.path.endsWith('/modify'));
  setup(false);await window.SMVisitor.loadAdmin();assert.equal(deletes().flat().length,0,page+' ordinary admin');
  setup(true);await window.SMVisitor.loadAdmin();assert.equal(deletes().flat().length,0,page+' developer admin');
  $('visitorAdminPractice').value='OLD';$('visitorAdminPractice').handlers.change();assert.equal(deletes().flat().length,0,page+' past');
  $('visitorAdminPractice').value='P';$('visitorAdminPractice').handlers.change();
  confirmed=['P'];await window.SMVisitor.loadAdmin();assert.equal(deletes().flat().length,0,page+' confirmed');
  confirmed=[];await window.SMVisitor.loadAdmin();
  assert.ok($('visitorAdminCards').children.some(card=>flatten(card).some(x=>x.textContent==='却下')),page+' rejection retained');
  await $('visitorMineDeleteSave').handlers.click();assert.equal(writes().length,0,page+' no unbound deletion');assert.equal(errors.length,0);
 }
 for(const name of ['d1-visitor-admin.js','d1-visitor-admin-review.js'])new (require('node:vm').Script)(assets[name],{filename:name});
 assert.match(assets['schedule-master.html'],/id="scheduleMonth"/);assert.match(assets['schedule-master.html'],/id="scheduleEditForm"/);assert.match(assets['schedule-master.html'],/id="scheduleActionDialog"/);assert.match(assets['schedule-master.html'],/id="schedulePageClose"/);
 assert.doesNotMatch(assets['schedule-master.html'],/src="live\.js|id="manageDialog"|id="visitorForm"/);
 assert.doesNotMatch(assets['d1-schedule-master.js'],/await reload\(true\)|SHARED_SCHEDULE_FUNCTIONS/);
 new (require('node:vm').Script)(assets['d1-schedule-master.js'],{filename:'d1-schedule-master.js'});
 assert.equal((await handleBusinessStage(req('/d1-app/liff/visitor-admin.html'),setupEnv,{legacyAssets:assets})).status,404);
 assert.equal((await handleBusinessStage(req('/d1-app/liff/schedule-master.html'),setupEnv,{legacyAssets:assets})).status,404);
 assert.doesNotMatch(assets['live.js'],/openDirectD1Entry_/);
 assert.equal((await handleBusinessStage(req('/d1-app/liff/attendance.html'),setupEnv,{legacyAssets:assets})).status,404);
 assert.equal((await handleBusinessStage(req('/d1-app/liff/visitor.html'),setupEnv,{legacyAssets:assets})).status,404);
 assert.match(assets['registration.html'],/id="registrationForm"/);assert.match(assets['registration.html'],/d1-registration-transport.js/);assert.doesNotMatch(assets['registration.html'],/src="runtime-config/);
 assert.match(assets['registration.html'],/https:\/\/static\.line-scdn\.net\/liff\/edge\/2\/sdk\.js" defer/);
 // Exercise the actual generated registration close callback without LINE or writes.
 {
  const vm=require('node:vm'),match=assets['registration.js'].match(/^\$\('registrationClose'\)\.addEventListener\('click',.*\);$/m);
  assert.ok(match,'native registration close handler');
  for(const [client,throws,length,expected] of [[true,false,2,'liff'],[true,true,2,'back'],[false,false,2,'back'],[false,false,1,'window,warning']]){
   const events=[];let click;
   vm.runInNewContext(match[0],{$:()=>({addEventListener:(_event,fn)=>{click=fn;}}),window:{liff:{isInClient:()=>client,closeWindow:()=>{if(throws)throw Error('fixture');events.push('liff');}},close:()=>events.push('window')},history:{length,back:()=>events.push('back')},setStatus:kind=>events.push(kind)});
   click();assert.equal(events.join(','),expected);
  }
  new vm.Script(assets['registration.js']);
 }
 assert.equal((await handleBusinessStage(req('/d1-app/liff/registration.html'),setupEnv,{legacyAssets:assets})).status,404);
 assert.equal((await handleBusinessStage(req('/d1-app/d1-live-transport.js'),setupEnv,{legacyAssets:assets})).status,200);
 const sky=require('../scripts/sky-premium-art.cjs'),skyFile=sky.art(),skyResponse=await handleBusinessStage(req('/d1-app/sky-premium-icons.webp'),setupEnv,{legacyAssets:assets});
 assert.equal(skyResponse.status,200);assert.equal(skyResponse.headers.get('content-type'),'image/webp');assert.deepEqual(Buffer.from(await skyResponse.arrayBuffer()),skyFile);
 assert.equal((await handleBusinessStage(req('/d1-app/sky-premium-icons.webp?unexpected=1'),setupEnv,{legacyAssets:assets})).status,404);
 // Public fixed N/R delivery revalidates only after all existing route gates.
 const nrName='smash-nr-v2-N-01.webp',nrPath='/d1-app/liff/'+nrName;
 const nrTags=require('../scripts/my-smash-nr-delivery.cjs').nrDeliveryEtags(assets),nrTag=nrTags[nrName];
 assert.equal(Object.keys(nrTags).length,80);assert.equal(nrTag,'"'+require('node:crypto').createHash('sha256').update(Buffer.from(assets[nrName],'base64')).digest('hex')+'"');
 const nrEnv={...setupEnv,APP_NATIVE_LIFF_ENABLED:'true',APP_NATIVE_LIFF_ID:'1234567890-testABC123',LINE_LOGIN_CHANNEL_ID:'1234567890',ZS_APP_STAGE_MEMBER_ENABLED:'true',APP_NATIVE_MY_SMASH_ENABLED:'true',APP_NATIVE_MY_SMASH_STORE_ENABLED:'true'};
 const nrOpts={legacyAssets:assets,nrImageEtags:nrTags};
 // New transfer routes traverse the actual outer stage gate before the BFF.
 const transferEnv={...nrEnv,APP_NATIVE_BFF_DB:{...binding,async batch(){throw Error('Unexpected unauthenticated transfer batch');}},APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'true',APP_NATIVE_LINE_CHANNEL_SECRET:'fixture-only-line-secret',APP_NATIVE_AUTH_KEY_HEX:'b'.repeat(64)};
 const transferRoutes=['upload-begin','upload-chunk','upload-verify','upload-seal','upload-status','upload-cancel','document-manifest','document-chunk'];
 for(const endpoint of transferRoutes){
  const transferReq=()=>new Request(c.origin+'/d1-app/v1/tournament-entry/'+endpoint,{method:'POST',headers:{'x-zs-request':'1',origin:c.origin,'sec-fetch-site':'same-origin','content-type':'application/json','x-csrf-token':'fictional'},body:'{}'});
  assert.equal((await handleBusinessStage(transferReq(),transferEnv,{...nrOpts,entryReleasePaused:false})).status,401,endpoint);
  assert.equal((await handleBusinessStage(transferReq(),{...transferEnv,APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'false'},{...nrOpts,entryReleasePaused:false})).status,404,endpoint);
 }

 // Exact ready+marker read: compare the old and optimized unauthenticated
 // routes using the actual stage handler and fictional SQLite. No file or
 // session data can be released before the BFF authorizes it.
 {
  const qlog=[],b={...transferEnv.APP_NATIVE_BFF_DB,prepare(sql){qlog.push(sql);return binding.prepare(sql);}},scope={...transferEnv,APP_NATIVE_BFF_DB:b};
  const request=(endpoint,accept,extra='')=>new Request(c.origin+'/d1-app/v1/tournament-entry/'+endpoint+extra,{method:'POST',headers:{'x-zs-request':'1',origin:c.origin,'sec-fetch-site':'same-origin','content-type':'application/json','x-csrf-token':'fictional',accept},body:'{}'});
  const invoke=async(req,env=scope)=>{qlog.length=0;const out=await handleBusinessStage(req,env,{...nrOpts,entryReleasePaused:false});return {status:out.status,queries:qlog.slice()};};
  for(const endpoint of ['list','document-read']){
   const old=await invoke(request(endpoint,'application/json')),fast=await invoke(request(endpoint,'application/vnd.zs.entry-pdf'));
   assert.equal(old.status,401);assert.equal(fast.status,401);
   assert.equal(fast.queries.length,old.queries.length-1);
   assert.ok(fast.queries[0].includes(' AS entry_pdf_ready'));
   assert.equal(fast.queries.filter(x=>x=== "SELECT generation FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2").length,0);
   const disabled=await invoke(request(endpoint,'application/vnd.zs.entry-pdf'),{...scope,APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'false'});assert.equal(disabled.status,404);
   const closed=await invoke(request(endpoint,'application/vnd.zs.entry-pdf'),{...scope,PHASE39_BOOTSTRAP_KEY:''});assert.equal(closed.status,503);assert.ok(!closed.queries[0].includes('entry_pdf_ready'));
  }
  const slow=await invoke(request('document-manifest','application/vnd.zs.entry-pdf'));assert.ok(!slow.queries[0].includes('entry_pdf_ready'));
  // Deliberately deny the fused readiness or marker without changing any DB.
  for(const marker of [null,{marker:'ZS_APP_NATIVE_BUSINESS_STAGE_20261124',entry_pdf_ready:null}]){
   const denied={...scope,APP_NATIVE_BFF_DB:{...b,prepare(sql){if(sql.includes(' AS entry_pdf_ready'))return {bind(){return {async first(){return marker;}};}};throw Error('no further read on denied readiness');}}};
   const result=await invoke(request('list','application/vnd.zs.entry-pdf'),denied);assert.ok([404,503].includes(result.status));
  }
  console.log('PASS exact PDF marker/readiness fused, one fewer D1 roundtrip, denied auth/disabled/missing ready and unrelated route unchanged');
 }

 const nrReq=(value,p=nrPath)=>new Request(c.origin+p,{headers:value===undefined?{}:{'if-none-match':value}});
 const nr200=await handleBusinessStage(nrReq(),nrEnv,nrOpts);assert.equal(nr200.status,200);assert.equal(nr200.headers.get('etag'),nrTag);assert.deepEqual(Buffer.from(await nr200.arrayBuffer()),Buffer.from(assets[nrName],'base64'));
 for(const tag of [nrTag,'W/'+nrTag,'"other", W/'+nrTag,'*']){const r=await handleBusinessStage(nrReq(tag),nrEnv,nrOpts);assert.equal(r.status,304);assert.equal(r.headers.get('etag'),nrTag);assert.equal(r.headers.get('cache-control'),'public, max-age=0, must-revalidate');assert.equal((await r.arrayBuffer()).byteLength,0);}
 const stale=await handleBusinessStage(nrReq('"stale"'),nrEnv,nrOpts);assert.equal(stale.status,200);assert.equal(stale.headers.get('etag'),nrTag);assert.deepEqual(Buffer.from(await stale.arrayBuffer()),Buffer.from(assets[nrName],'base64'));
 assert.equal((await handleBusinessStage(nrReq('*'),{...nrEnv,APP_NATIVE_MY_SMASH_ENABLED:'false'},nrOpts)).status,404);
 assert.equal((await handleBusinessStage(nrReq('*',nrPath+'?v=wrong'),nrEnv,nrOpts)).status,404);
 assert.equal((await handleBusinessStage(nrReq('*','/d1-app/'+nrName),nrEnv,nrOpts)).status,404);
 for(const [name,key] of Object.entries(sky.screenIcons))assert.match(assets[name],new RegExp('<h1[^>]*data-sky-icon="'+key+'"'));
 assert.equal((await handleBusinessStage(req('/d1-app/runtime-config.js'),setupEnv,{legacyAssets:assets})).status,404);
 // Exercise the real shared-UI transport, not an imitation of its behavior.
 const vm=require('node:vm'),store=new Map(),requests=[],browser={};let committed=false,edited=false,deleted=false;
 const pId='PR-test-standard-0001',op='standard-op-00000001';
 const body={operationId:op,practiceId:pId,action:'add',expectedVersion:0,date:'2026-12-01',place:'架空会場',startTime:'09:00',endTime:'13:00',hours:4,remark:''};
 vm.runInNewContext(assets['d1-live-transport.js'],{window:browser,location:{protocol:'https:',hostname:new URL(c.origin).hostname,pathname:'/d1-app/live.html'},localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},AbortSignal,fetch:async(u,o)=>{
  requests.push([u,o.method]);assert.ok(u.startsWith('/d1-app/v1/'));
  if(u.endsWith('/auth/session'))return Response.json({ok:true,data:{authenticated:true,active:true,admin:true,csrfToken:'csrf',scheduleDeleteAvailable:true}});
  assert.equal(o.headers['x-csrf-token'],'csrf');
  if(u.endsWith('/schedule/add')){assert.deepEqual(JSON.parse(o.body),{operationId:op,practiceId:pId,date:body.date,place:body.place,startTime:body.startTime,endTime:body.endTime,hours:4,remark:''});committed=true;throw Error('lost response');}
  if(u.endsWith('/lookup-add'))return Response.json({ok:true,data:committed?{status:'committed',result:{practiceId:pId,action:'add',version:1}}:{status:'unknown'}});
  if(u.endsWith('/schedule/edit')){assert.deepEqual(JSON.parse(o.body),{operationId:'standard-edit-000001',practiceId:pId,expectedVersion:1,date:body.date,place:body.place,startTime:body.startTime,endTime:body.endTime,hours:4,remark:'修正'});edited=true;throw Error('lost response');}
  if(u.endsWith('/lookup-edit')){assert.deepEqual(JSON.parse(o.body),{operationId:'standard-edit-000001',practiceId:pId,expectedVersion:1});return Response.json({ok:true,data:edited?{status:'committed',result:{practiceId:pId,action:'edit',version:2}}:{status:'unknown'}});}
  if(u.endsWith('/schedule/delete-preview'))return Response.json({ok:true,data:{practiceId:pId,version:2,counts:{},canDelete:true,previewToken:'a'.repeat(64)}});
  if(u.endsWith('/schedule/delete')){assert.deepEqual(JSON.parse(o.body),{operationId:'standard-delete-0001',practiceId:pId,expectedVersion:2,previewToken:'a'.repeat(64)});deleted=true;throw Error('lost response');}
  if(u.endsWith('/lookup-delete')){assert.deepEqual(JSON.parse(o.body),{operationId:'standard-delete-0001',practiceId:pId,expectedVersion:2});return Response.json({ok:true,data:deleted?{status:'committed',result:{practiceId:pId,action:'delete',version:3,archived:true}}:{status:'unknown'}});}
  if(u.endsWith('/schedule/list'))return Response.json({ok:true,data:{schedules:deleted?[]:[{practiceId:pId,date:body.date,enabled:false,version:edited?2:1}]}});
  throw Error('unexpected path');
 }});
 const api=browser.SMD1Transport;
 await assert.rejects(()=>api.call('/api/overview'),/D1移行中/);
 await assert.rejects(()=>api.call('/api/schedule/change',body),/保存結果が不明/);
 assert.equal(api.pending(),true);await assert.rejects(()=>api.call('/api/schedule/change',body),/保存結果が不明/);
 await api.call('/api/schedule/list');assert.equal(api.pending(),false);
 assert.equal(requests.filter(x=>x[0].endsWith('/schedule/add')).length,1);
 assert.equal(requests.filter(x=>x[0].endsWith('/lookup-add')).length,1);
 const edit={...body,action:'edit',operationId:'standard-edit-000001',expectedVersion:1,remark:'修正'};
 await assert.rejects(()=>api.call('/api/schedule/change',edit),/保存結果が不明/);
 assert.equal(api.pending(),true);await assert.rejects(()=>api.call('/api/schedule/change',edit),/保存結果が不明/);
 await api.call('/api/schedule/list');assert.equal(api.pending(),false);
 assert.equal(requests.filter(x=>x[0].endsWith('/schedule/edit')).length,1);
 assert.equal(requests.filter(x=>x[0].endsWith('/lookup-edit')).length,1);
 const preview=await api.call('/api/schedule/delete-preview',{practiceId:pId,expectedVersion:2});
 const deletion={action:'delete',practiceId:pId,expectedVersion:2,operationId:'standard-delete-0001',previewToken:preview.previewToken};
 await assert.rejects(()=>api.call('/api/schedule/change',deletion),/保存結果が不明/);
 assert.equal(api.pending(),true);await assert.rejects(()=>api.call('/api/schedule/change',deletion),/保存結果が不明/);
 const afterDeletion=await api.call('/api/schedule/list');assert.equal(afterDeletion.schedules.length,0);assert.equal(api.pending(),false);
 assert.equal(requests.filter(x=>x[0].endsWith('/schedule/delete')).length,1);
 assert.equal(requests.filter(x=>x[0].endsWith('/lookup-delete')).length,1);
 const wrong={};vm.runInNewContext(assets['d1-live-transport.js'],{window:wrong,location:{protocol:'https:',hostname:'hitoriojisan52.github.io',pathname:'/d1-app/live.html'}});assert.equal(wrong.SMD1Transport,undefined);
 const setupHealth=await handleBusinessStage(req('/d1-app/v1/health'),setupEnv);assert.equal((await setupHealth.json()).service,'business-stage-schedule');
 // The fixture has completed initial setup, but lacks auth config; only
 // the explicit schedule allowlist reaches the BFF, not arbitrary routes.
 assert.equal((await handleBusinessStage(req('/d1-app/v1/schedule/delete'),setupEnv)).status,404);
 assert.equal((await handleBusinessStage(req('/d1-app/v1/schedule/add'),setupEnv)).status,503);
 assert.equal((await handleBusinessStage(req('/d1-app/v1/schedule/edit'),setupEnv)).status,503);
 assert.equal((await handleBusinessStage(req('/d1-app/v1/schedule/edit'),e)).status,404);
 assert.equal((await handleBusinessStage(req('/d1-app/v1/health'),{...setupEnv,PHASE39_BOOTSTRAP_KEY:''})).status,503);
 assert.equal(h.status,200);assert.equal((await h.json()).businessEnabled,false);
 assert.equal((await handleBusinessStage(req('/d1-app/v1/schedule/add'),e)).status,404);
 for(const p of ['/d1-app/setup/','/d1-app/v1/setup/status','/d1-app/v1/setup/admin','/d1-app/v1/setup/opening','/d1-app/v1/setup/lookup'])assert.equal((await handleBusinessStage(req(p),{...e,APP_NATIVE_SETUP_ENABLED:'true'})).status,404);
 assert.equal((await handleBusinessStage(req('/d1-app/v1/health'),{...e,APP_NATIVE_BUSINESS_ENABLED:'true'})).status,503);
 assert.equal((await handleBusinessStage(req('/d1-app/v1/health'),{...e,APP_NATIVE_DB:{}})).status,503);
 // Exercise the actual dedicated scheduled entry and the existing SQL
 // against the very same stage schema. No Cron registration in this test.
 assert.deepEqual(await handleBusinessStageScheduled({},setupEnv),{ok:true,skipped:true});
 const nativeDb={
  prepare(q){const bind=(...v)=>({isRead:/^SELECT /i.test(q),async first(){return db.prepare(q).get(...v)||null;},
   async all(){return {success:true,results:db.prepare(q).all(...v)};},
   async run(){return {success:true,meta:{changes:Number(db.prepare(q).run(...v).changes)}};}});return {...bind(),bind};},
  async batch(items){db.exec('BEGIN IMMEDIATE');try{const out=[];for(const x of items)out.push(x.isRead?await x.all():await x.run());db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}}
 };
 const autoEnv={...setupEnv,APP_NATIVE_BFF_DB:nativeDb,ZS_APP_STAGE_CRON_ENABLED:'true'};
 const event={cron:BUSINESS_STAGE_CRON,scheduledTime:Date.parse('2026-11-24T15:00:00Z')},before25=()=>new Date('2026-11-24T14:59:00Z'),at25=()=>new Date('2026-11-24T15:00:00Z');
 // Approved notification fixture uses the real schema and single atomic batch.
 db.exec('SAVEPOINT notification_fixture');
 for(const p of ['developer-candidate.sql','notification-candidate.sql'])db.exec(require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../d1-staging/app-native',p),'utf8'));
 const fixtureMember=db.prepare('SELECT member_id FROM members WHERE active=1 AND is_admin=1').get().member_id;
 db.prepare('INSERT INTO app_developer_accounts VALUES(?,?,1,1)').run(fixtureMember,'a'.repeat(64));
 const fixtureRead=q=>db.prepare(q).all(),fixturePlan=d.notificationFixturePlan(c.seed,fixtureMember,new Date('2026-11-27T00:00:00Z'));
 const openingBefore=db.prepare('SELECT * FROM ledger_rows').all();assert.equal(d.notificationFixtureInspect(fixtureRead,c.seed),'absent');
 for(const stmt of fixturePlan){const q=db.prepare(stmt.sql);if(stmt.sql.startsWith('SELECT '))q.all(...stmt.params);else q.run(...stmt.params);}
 assert.equal(d.notificationFixtureInspect(fixtureRead,c.seed),'pending');assert.deepEqual(db.prepare('SELECT * FROM ledger_rows').all(),openingBefore);
 assert.throws(()=>db.prepare(fixturePlan[0].sql).all(...fixturePlan[0].params));assert.equal(db.prepare(d.notificationValidationRunSql()).get().bad,0);
 db.prepare("INSERT INTO app_notification_runs VALUES('2026-11-28','2026-11-28T03:00:00Z','done',?)").run(JSON.stringify([{kind:'follow',status:'accepted',count:1,estimated:1,names:['架空'],dates:['12/1(火)13:00～16:00@【架空検証】LINE個別フォロー']}]));
 assert.equal(db.prepare(d.notificationValidationRunSql()).get().bad,0);
 db.exec("UPDATE app_notification_runs SET entries_json=json_insert(entries_json,'$[#]',json_extract(entries_json,'$[0]'))");assert.ok(db.prepare(d.notificationValidationRunSql()).get().bad>0);
 db.exec('ROLLBACK TO notification_fixture; RELEASE notification_fixture');
 let notifyCron=[{cron:d.CRON}],notifyPuts=0;const notifyCronApi=async(u,o)=>{assert.ok(u.endsWith('/schedules'));if(o.method==='PUT'){notifyPuts++;notifyCron=JSON.parse(o.body);assert.deepEqual(notifyCron,[{cron:d.CRON},{cron:d.NOTIFICATION_VALIDATION_CRON}]);}return Response.json({success:true,result:{schedules:notifyCron}});};
 await d.registerNotificationValidationCron(c,notifyCronApi);assert.equal(notifyPuts,1);await assert.rejects(()=>d.registerNotificationValidationCron(c,notifyCronApi),/NOTIFICATION_CRON_SCOPE/);assert.equal(notifyPuts,1);
 for(const [id,day] of [['PR-SYN-AUTO-0001','2026-12-01'],['PR-SYN-AUTO-0002','2027-01-02']])
  db.prepare("INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,enabled,version) VALUES(?,?,'架空','09:00','13:00',4,0,1)").run(id,day);
 await assert.rejects(()=>handleBusinessStageScheduled({cron:'0 0 * * *'},autoEnv,{clock:at25}),/CRON_NO_GO/);
 await assert.rejects(()=>handleBusinessStageScheduled(event,{...autoEnv,APP_NATIVE_DB:{}},{clock:at25}),/CRON_NO_GO/);
 assert.equal((await handleBusinessStageScheduled(event,autoEnv,{clock:before25})).committed,0);
 const offsetEvent={...event,scheduledTime:event.scheduledTime+20000},at25Offset=()=>new Date(event.scheduledTime+20000);
 assert.equal((await handleBusinessStageScheduled(offsetEvent,autoEnv,{clock:at25})).committed,0);
 assert.equal((await handleBusinessStageScheduled({...event,scheduledTime:event.scheduledTime+60000},autoEnv,{clock:()=>new Date(event.scheduledTime+60000)})).committed,0);
 assert.equal((await handleBusinessStageScheduled(offsetEvent,autoEnv,{clock:at25Offset})).committed,1);
 assert.equal((await handleBusinessStageScheduled(offsetEvent,autoEnv,{clock:at25Offset})).committed,0);
 assert.equal((await handleBusinessStageScheduled(event,autoEnv,{clock:at25})).committed,0);
 // A new practice registered after the monthly midnight must remain pending,
 // even if the original event is replayed on day 25 or daily cron runs on 26.
 const lateId='PR-SYN-AUTO-LATE';db.prepare("INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,enabled,version) VALUES(?,'2026-12-02','架空','09:00','13:00',4,0,1)").run(lateId);
 db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('OP-SYN-AUTO-LATE','schedule.add',?, '2026-11-24T15:01:00.000Z',?, '{}')").run(fixtureMember,lateId);
 const late25=()=>new Date('2026-11-24T15:02:00Z'),at26=()=>new Date('2026-11-25T15:00:00Z');
 assert.equal((await handleBusinessStageScheduled(event,autoEnv,{clock:late25})).committed,0);
 assert.equal((await handleBusinessStageScheduled({cron:'*/15 * * * *'},autoEnv,{clock:late25})).committed,0);
 assert.equal((await handleBusinessStageScheduled({...event,scheduledTime:at26().getTime()},autoEnv,{clock:at26})).committed,0);
 assert.equal((await handleBusinessStageScheduled({...event,scheduledTime:event.scheduledTime-86400000},autoEnv,{clock:late25})).committed,0);
 assert.equal(db.prepare('SELECT enabled FROM practices WHERE practice_id=?').get(lateId).enabled,0);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM ledger_rows WHERE practice_id=?').get(lateId).n,0);
 assert.equal(db.prepare("SELECT enabled FROM practices WHERE practice_id='PR-SYN-AUTO-0001'").get().enabled,1);
 assert.equal(db.prepare("SELECT enabled FROM practices WHERE practice_id='PR-SYN-AUTO-0002'").get().enabled,0);
 assert.equal(db.prepare("SELECT balance_yen FROM ledger_rows WHERE practice_id='PR-SYN-AUTO-0001'").get().balance_yen,1000);
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM operation_audit WHERE operation='schedule.auto' AND actor_member_id IS NULL").get().n,1);
 db.exec('DELETE FROM zs_app_business_stage_guard');
 await assert.rejects(()=>handleBusinessStageScheduled(event,autoEnv,{clock:at25}),/CRON_NO_GO/);
 assert.equal((await handleBusinessStage(req('/d1-app/v1/health'),e)).status,503);
 // LIFF provisioning, scoped upload and future ordinary deployments.
 const lp=require('../scripts/app-native-liff-provision.cjs');
 const wanted={liffId:c.channel+'-TestApp123',...lp.spec(c)};
 let apps=[],posts=0,lostResponse=false;
 const liffApi=async(url,o)=>{
  if(url.endsWith('/oauth2/v3/token')){assert.equal(o.body.get('client_id'),c.channel);assert.equal(o.body.get('client_secret'),c.lineSecret);return Response.json({token_type:'Bearer',access_token:'synthetic-stateless-token-123',expires_in:900});}
  assert.equal(url,'https://api.line.me/liff/v1/apps');assert.equal(o.headers.authorization,'Bearer synthetic-stateless-token-123');
  if(o.method==='GET')return Response.json({apps});
  assert.equal(o.method,'POST');posts++;assert.deepEqual(JSON.parse(o.body),lp.spec(c));apps=[wanted];if(lostResponse)throw Error('response lost');return Response.json({liffId:wanted.liffId});
 };
 assert.equal(await lp.ensureLiff(c,liffApi),wanted.liffId);assert.equal(posts,1);
 assert.equal(await lp.ensureLiff(c,liffApi),wanted.liffId);assert.equal(posts,1);
 apps=[{...wanted,description:'foreign'}];await assert.rejects(()=>lp.ensureLiff(c,liffApi),/LIFF_CHANNEL_NOT_EMPTY/);assert.equal(posts,1);
 apps=[];lostResponse=true;assert.equal(await lp.ensureLiff(c,liffApi),wanted.liffId);assert.equal(posts,2);
 await assert.rejects(()=>lp.ensureLiff({...c,channel:'2012602642'},liffApi),/LIFF_TARGET_INVALID/);
 assert.equal(d.expectedSchema(true).tables.length,d.expectedSchema().tables.length+2);
 {
 const tc={...c,channel:'2012771887'},full={liffId:'2012771887-50YzlwL5',...lp.spec(tc)},tall={liffId:'2012771887-TallTest123',...lp.tallSpec(tc)};
 let ta=[full],tp=0;
 const tf=async(url,o)=>{if(url.endsWith('/oauth2/v3/token'))return Response.json({token_type:'Bearer',access_token:'synthetic-tall-token-123',expires_in:900});assert.equal(url,'https://api.line.me/liff/v1/apps');if(o.method==='GET')return Response.json({apps:ta});assert.equal(o.method,'POST');assert.deepEqual(JSON.parse(o.body),lp.tallSpec(tc));tp++;ta=[full,tall];throw Error('ack lost');};
 assert.equal(await lp.ensureTallLiff(tc,full.liffId,tf),tall.liffId);assert.equal(tp,1);assert.equal(await lp.ensureTallLiff(tc,full.liffId,tf),tall.liffId);assert.equal(tp,1);
 ta=[full,{...tall,description:'foreign'}];await assert.rejects(()=>lp.ensureTallLiff(tc,full.liffId,tf));assert.equal(tp,1);
 await assert.rejects(()=>lp.ensureTallLiff(c,full.liffId,tf));
 d.manual({...push,ZS_APP_STAGE_PARTICIPANT_TALL:'20261126-tall-approved'},'upgrade-participant-tall');for(const e of [push,{...dispatch,ZS_APP_STAGE_PARTICIPANT_TALL:'20261126-tall-approved'},{...push,GITHUB_RUN_ATTEMPT:'2',ZS_APP_STAGE_PARTICIPANT_TALL:'20261126-tall-approved'}])assert.throws(()=>d.manual(e,'upgrade-participant-tall'));
 }
 // Exercise actual Tall transport with an SDK and network fixture, not an altered script.
 {
  const vm=require('node:vm'),source=assets['d1-participant-tall.js'];
  const data={readOnly:true,practices:[],participants:[]};
  const run=async(mode)=>{
   const calls=[];let inits=0;
   const window={liff:{init:async cfg=>{inits++;assert.equal(cfg.liffId,'2012771887-TallTest123');},isLoggedIn:()=>true,getAccessToken:()=> 'fictional-tall-access-token',getIDToken:()=> 'fictional.id.token'}};
   vm.runInNewContext(source,{window,document:{body:{dataset:{liffId:'2012771887-TallTest123'}}},setTimeout,clearTimeout,AbortSignal,fetch:async(path,opts)=>{
    calls.push(path.split('/v1/')[1]);assert.equal(opts.credentials,'same-origin');assert.equal(opts.cache,'no-store');
    if(path.endsWith('participant/view-fast')){
     assert.equal(JSON.parse(opts.body).accessToken,'fictional-tall-access-token');
     if(calls.length===1&&mode==='cold')return Response.json({ok:false},{status:401});
     if(mode==='outage')return Response.json({ok:false},{status:503});
     if(mode==='forbidden')return Response.json({ok:false},{status:403});
     return Response.json({ok:true,data});
    }
    if(path.endsWith('challenge'))return Response.json({ok:true,data:{challenge:'fictional'}});
    if(path.endsWith('exchange'))return Response.json({ok:true});
    throw Error('unexpected call');
   }});
   const call=()=>window.SMD1Transport.call('/api/participant/view',{practiceId:''});
   if(mode==='outage'||mode==='forbidden')await assert.rejects(call);else{assert.equal((await call()).readOnly,true);await call();}
   await assert.rejects(()=>window.SMD1Transport.call('/api/participant/change',{}));
   assert.equal(inits,1);return calls;
  };
  assert.deepEqual(await run('warm'),['participant/view-fast','participant/view-fast']);
  assert.deepEqual(await run('cold'),['participant/view-fast','auth/liff/challenge','auth/liff/exchange','participant/view-fast','participant/view-fast']);
  assert.deepEqual(await run('outage'),['participant/view-fast']);assert.deepEqual(await run('forbidden'),['participant/view-fast']);
 }
 d.manual({...push,ZS_APP_STAGE_LIFF_ACTIVATION:'20261124-liff-test-approved'},'enable-liff');
 assert.throws(()=>d.manual(push,'enable-liff'));assert.throws(()=>d.manual({...dispatch,ZS_APP_STAGE_LIFF_ACTIVATION:'20261124-liff-test-approved'},'enable-liff'));
 const liffSettings={bindings:setupSettings.bindings.concat(d.liffBindings(c,wanted.liffId))};
 assert.equal(d.liffIdFromSurface(c,{settings:liffSettings}),wanted.liffId);
 d.assertBindings(c,{settings:liffSettings,secrets:setupSecrets},approval,wanted.liffId);
 assert.throws(()=>d.assertBindings(c,{settings:liffSettings,secrets:setupSecrets},approval));
 await d.upload(c,'export default {}',async(u,o)=>{const m=JSON.parse(await o.body.get('metadata').text());assert.deepEqual(m.keep_bindings,['d1','plain_text','secret_text','durable_object_namespace']);assert.deepEqual(m.bindings,d.liffBindings(c,wanted.liffId));return Response.json({success:true,result:{}});},{preserve:true,liffId:wanted.liffId});
 // Dedicated approved activation gate and exact Cron inventory; no remote network.
 d.manual({...push,ZS_APP_STAGE_SCHEDULE_ACTIVATION:'20261124-delete-cron-test-approved'},'enable-schedule-complete');
 d.manual(push,'inspect-schedule-acceptance');assert.throws(()=>d.manual({...push,GITHUB_RUN_ATTEMPT:'2'},'inspect-schedule-acceptance'));assert.throws(()=>d.manual({...push,GITHUB_REF:'refs/heads/test'},'inspect-schedule-acceptance'));
 assert.throws(()=>d.manual(push,'enable-schedule-complete'));assert.throws(()=>d.manual({...dispatch,ZS_APP_STAGE_SCHEDULE_ACTIVATION:'20261124-delete-cron-test-approved'},'enable-schedule-complete'));
 assert.equal(d.expectedSchema(true,true).triggers.length,d.expectedSchema(true).triggers.length+6);
 assert.equal(d.completeFromSurface({settings:liffSettings,cron:[]}),false);
 const completedSettings={bindings:liffSettings.bindings.concat(d.scheduleBindings())};
 assert.throws(()=>d.completeFromSurface({settings:completedSettings,cron:[]}),/PARTIAL_OR_UNKNOWN/);
 assert.equal(d.completeFromSurface({settings:completedSettings,cron:[d.CRON]}),true);
 assert.equal(d.completeFromSurface({settings:completedSettings,cron:[d.LEGACY_CRON]}),true);
 assert.throws(()=>d.completeFromSurface({settings:completedSettings,cron:[d.CRON,d.LEGACY_CRON]}),/PARTIAL_OR_UNKNOWN/);
 d.assertBindings(c,{settings:completedSettings,secrets:setupSecrets},approval,wanted.liffId,true);
 await d.upload(c,'export default {}',async(u,o)=>{const m=JSON.parse(await o.body.get('metadata').text());assert.deepEqual(m.keep_bindings,['d1','plain_text','secret_text','durable_object_namespace']);assert.deepEqual(m.bindings,d.scheduleBindings());return Response.json({success:true,result:{}});},{preserve:true,complete:true});
 let crons=[],puts=0;
 const cronApi=async(u,o)=>{assert.ok(u.endsWith('/workers/scripts/'+d.NAME+'/schedules'));assert.equal(o.redirect,'manual');if(o.method==='PUT'){puts++;assert.deepEqual(JSON.parse(o.body),[{cron:d.CRON}]);crons=[{cron:d.CRON}];}else assert.equal(o.method,'GET');return Response.json({success:true,result:{schedules:crons}});};
 await d.registerCron(c,cronApi);assert.equal(puts,1);await assert.rejects(()=>d.registerCron(c,cronApi),/CRON_NOT_EMPTY/);assert.equal(puts,1);
 crons=[];await assert.rejects(()=>d.registerCron(c,async(u,o)=>{if(o.method==='PUT'){puts++;throw Error('lost');}return cronApi(u,o);}),/CRON_WRITE_RESULT_UNKNOWN/);assert.equal(puts,2);
 crons=[{cron:d.LEGACY_CRON}];await d.registerCron(c,cronApi,{upgrade:true});assert.equal(puts,3);assert.deepEqual(crons,[{cron:d.CRON}]);await assert.rejects(()=>d.registerCron(c,cronApi,{upgrade:true}),/CRON_UPGRADE_SCOPE/);assert.equal(puts,3);crons=[{cron:d.LEGACY_CRON},{cron:d.CRON}];await assert.rejects(()=>d.registerCron(c,cronApi,{upgrade:true}),/CRON_UPGRADE_SCOPE/);assert.equal(puts,3);
 // Auto audits must remain accepted by the deployment witness; unknown operations must not.
 const postTables=d.expectedSchema(true,true).tables.filter(n=>n!=='zs_app_business_stage_guard'&&!n.startsWith('app_auth_')&&!n.startsWith('app_liff_'));
 db.exec(require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../d1-staging/app-native/schedule-delete-guards-candidate.sql'),'utf8'));
 assert.equal(d.classifySetupWitness(db.prepare(d.setupWitnessSql(postTables,true,true)).all()),'ready');
 const archiveFixture={schema:1,practiceId:'PR-SYN-00001',version:2,practice:{practice_id:'PR-SYN-00001',version:2,enabled:1,practice_date:'2026-11-29',confirm_operation_id:'AUTO-SYN'},ledgerRemoved:[{row_id:'P-PR-SYN-00001',practice_id:'PR-SYN-00001',ledger_date:'2026-11-29',publish_operation_id:'AUTO-SYN',created_by_member_id:null,income_yen:0,expense_yen:0}]};
 const rawArchive=JSON.stringify(archiveFixture),archiveSha256=require('node:crypto').createHash('sha256').update(rawArchive).digest('hex');
 const archiveRows=[{operation_id:'DEL-SYN',practice_id:archiveFixture.practiceId,chunk_index:1,chunk_count:1,status:'completed',archived_by_member_id:'M-SYN',actor_member_id:'M-SYN',target_id:archiveFixture.practiceId,remains:0,snapshot_chunk:rawArchive,result_json:JSON.stringify({archiveSha256,expectedVersion:2,response:{practiceId:archiveFixture.practiceId,action:'delete',version:3,archived:true,removed:{'全体収支管理表':1}}}),auto_operation_id:'AUTO-SYN',auto_actor:null,auto_result_json:JSON.stringify({expectedVersion:1,response:{practiceId:archiveFixture.practiceId,action:'auto_confirm',version:2,ledgerCreated:true}})}];
 assert.deepEqual(d.verifyScheduleArchiveRows(archiveRows),{count:1,auto:1});
 const autoPublication={operation_id:'AUTO-SYN',operation:'schedule.auto',target_id:archiveFixture.practiceId,actor_member_id:null,result_json:archiveRows[0].auto_result_json};
 archiveFixture.ledgerRemoved[0].kind='practice';archiveFixture.ledgerRemoved[0].status='open';
 assert.equal(d.classifyArchivedPublication(archiveFixture,[autoPublication]),'auto');
 const manualFixture=JSON.parse(JSON.stringify(archiveFixture));manualFixture.practice.confirm_operation_id='MANUAL-SYN';manualFixture.ledgerRemoved[0].publish_operation_id='MANUAL-SYN';manualFixture.ledgerRemoved[0].created_by_member_id='M-SYN';
 const manualPublication={...autoPublication,operation_id:'MANUAL-SYN',operation:'schedule.confirm',actor_member_id:'M-SYN',result_json:JSON.stringify({expectedVersion:1,response:{practiceId:archiveFixture.practiceId,action:'confirm',version:2,ledgerCreated:true}})};
 assert.equal(d.classifyArchivedPublication(manualFixture,[manualPublication]),'manual');
 assert.throws(()=>d.classifyArchivedPublication(manualFixture,[{...manualPublication,actor_member_id:'M-OTHER'}]),/ARCHIVE_PUBLICATION_INVALID/);
 assert.throws(()=>d.classifyArchivedPublication(archiveFixture,[]),/ARCHIVE_PUBLICATION_INVALID/);
 // The 12/26 deletion may follow an ordinary published-version advance.
 // Only a bounded, signed, continuous post-publication chain is acceptable.
 {
  const crypto=require('node:crypto'),key='a'.repeat(64),sub='U'+'1'.repeat(32),actor='M-ARCHIVE',id='PR-ARCHIVE1234';
  const confirm='CONFIRM-ARCHIVE1',configure='CONFIGURE-ARCHIVE1',parking='PARK-CONFIRM-ARCHIVE1',lock='LOCK-ARCHIVE123',edit='EDIT-ARCHIVE123',del='DELETE-ARCHIVE123';
  const sign=x=>crypto.createHmac('sha256',key).update(JSON.stringify(x)).digest('hex');
  const before={date:'2026-12-26',place:'Fixture-A',startTime:'13:00',endTime:'16:00',hours:3,remark:'fixture',parkingEnabled:true},after={...before,place:'Fixture-B'};
  const attrs=x=>[x.date,x.place,x.startTime,x.endTime,x.hours,x.remark,x.parkingEnabled];
  const p={schema:1,practiceId:id,version:5,practice:{practice_id:id,practice_date:after.date,place:after.place,start_time:after.startTime,end_time:after.endTime,hours:after.hours,remark:after.remark,enabled:1,version:5,confirm_operation_id:confirm},
    ledgerRemoved:[{row_id:'P-'+id,practice_id:id,ledger_date:after.date,label:after.place,kind:'practice',status:'open',publish_operation_id:confirm,created_by_member_id:actor}],related:{attendances:[{attending:1,category:'member',participant_id:'M-PLAYER'}]}};
  const row=(n,operation,operation_id,obj)=>({audit_rowid:n,timestamp_raw:'2026-12-22T00:00:0'+n+'.000Z',operation,operation_id,actor_member_id:actor,subject:sub,target_id:id,result_json:JSON.stringify(obj)});
  const receipt=(action,version,parts,other={})=>({requestHash:sign(parts),expectedVersion:version-1,response:{practiceId:id,action,version,...other}});
  const token=sign(['parking.eligible-set.v1',actor,id,1,['M-PLAYER']]);
  const rows=[
   row(1,'schedule.confirm',confirm,receipt('confirm',2,['schedule.confirm',sub,id,1],{ledgerCreated:true})),
   row(2,'parking.configure',configure,{requestHash:sign(['parking.configure',actor,id,2,true]),response:{operationId:configure,practiceId:id,action:'configure',enabled:true}}),
   row(3,'parking.confirm',parking,{requestHash:sign(['parking.confirm',actor,id,1,[],token]),response:{operationId:parking,practiceId:id,action:'confirm'}}),
   row(4,'schedule.participation-lock',lock,receipt('participation-lock',4,['schedule.participation-lock',sub,id,3,true],{participationLocked:true})),
   row(5,'schedule.edit',edit,{...receipt('edit',5,['schedule.edit',sub,id,4,...attrs(after).slice(0,-1)]),editWitness:{confirmedOperationId:confirm,before,after,hash:sign(['schedule.edit.confirmed.v1',sub,id,4,confirm,...attrs(before),...attrs(after)])}}),
   row(6,'schedule.delete',del,{archiveSha256:crypto.createHash('sha256').update(JSON.stringify(p)).digest('hex'),expectedVersion:5,response:{practiceId:id,action:'delete',version:6,archived:true}})];
  assert.equal(d.classifyArchivedPublication(p,rows,key),'manual');
  for(const bad of [rows.filter(x=>x.operation_id!==configure),rows.filter(x=>x.operation_id!==lock),rows.map(x=>x.operation_id===parking?{...x,result_json:x.result_json.replace(token,'0'.repeat(64)).replace(/"requestHash":"[a-f0-9]{64}"/,'"requestHash":"'+'0'.repeat(64)+'"')}:x),rows.map(x=>x.operation_id===confirm?{...x,subject:'U'+'2'.repeat(32)}:x),rows.map(x=>x.operation_id===edit?{...x,audit_rowid:7}:x),rows.map(x=>x.operation_id===del?{...x,operation:'schedule.edit'}:x)]){
   assert.throws(()=>d.classifyArchivedPublication(p,bad,key),/ARCHIVE_PUBLICATION_VERSION_UNPROVEN/);
  }
  assert.throws(()=>d.classifyArchivedPublication({...p,version:6},rows,key),/ARCHIVE_PUBLICATION_VERSION_UNPROVEN/);
  assert.throws(()=>d.classifyArchivedPublication({...p,practice:{...p.practice,practice_date:'2026-12-27'}},rows,key),/ARCHIVE_PUBLICATION_INVALID/);
  assert.throws(()=>d.classifyArchivedPublication(p,rows,'b'.repeat(64)),/ARCHIVE_PUBLICATION_VERSION_UNPROVEN/);
 }

 assert.throws(()=>d.verifyScheduleArchiveRows([{...archiveRows[0],snapshot_chunk:rawArchive+' '}]),/ARCHIVE_HASH_OR_RECEIPT/);
 assert.throws(()=>d.verifyScheduleArchiveRows([{...archiveRows[0],remains:1}]),/ARCHIVE_INCONSISTENT/);
 // Membership activation is a separate one-time gate, default off.
 d.manual({...push,ZS_APP_STAGE_MEMBER_ACTIVATION:'20261124-members-test-approved'},'enable-members');
 d.manual({...push,ZS_APP_STAGE_GUEST_ACTIVATION:'20261124-guest-test-approved'},'enable-guest');
 assert.throws(()=>d.manual(push,'enable-guest'));assert.throws(()=>d.manual({...dispatch,ZS_APP_STAGE_GUEST_ACTIVATION:'20261124-guest-test-approved'},'enable-guest'));
 assert.throws(()=>d.manual(push,'enable-members'));assert.throws(()=>d.manual({...dispatch,ZS_APP_STAGE_MEMBER_ACTIVATION:'20261124-members-test-approved'},'enable-members'));
 assert.equal(d.expectedSchema(true,true,true).triggers.length,d.expectedSchema(true,true).triggers.length+7);
 assert.equal(d.memberFromSurface({settings:completedSettings,cron:[d.CRON]}),false);
 const memberSettings={bindings:completedSettings.bindings.concat(d.memberBindings())};
 assert.equal(d.memberFromSurface({settings:memberSettings,cron:[d.CRON]}),true);
 assert.throws(()=>d.memberFromSurface({settings:memberSettings,cron:[]}));
 d.assertBindings(c,{settings:memberSettings,secrets:setupSecrets},approval,wanted.liffId,true,true);
 assert.equal(d.guestFromSurface({settings:memberSettings,cron:[d.CRON]}),false);
 const guestSettings={bindings:memberSettings.bindings.concat(d.guestBindings())};
 assert.equal(d.guestFromSurface({settings:guestSettings,cron:[d.CRON]}),true);
 assert.throws(()=>d.guestFromSurface({settings:guestSettings,cron:[]}));
 d.assertBindings(c,{settings:guestSettings,secrets:setupSecrets},approval,wanted.liffId,true,true,true);
 assert.throws(()=>d.assertBindings(c,{settings:guestSettings,secrets:setupSecrets},approval,wanted.liffId,true,true));
 const pinConfig=d.readConfig({...env,ZS_APP_STAGE_MESSAGING_CHANNEL_ID:'9999999999',ZS_APP_STAGE_MESSAGING_SECRET:'e'.repeat(32)}),pinUrl='https://script.google.com/macros/s/'+'A'.repeat(50)+'/exec';
 const pinSettings={bindings:guestSettings.bindings.concat(d.receiptBindings(pinConfig,pinUrl),d.longBindings(),d.developerBindings(),d.pinBindings(),require('../scripts/app-native-messaging-deploy.cjs').bindings(pinConfig,'U'+'f'.repeat(32)))};
 const pinSurface={settings:pinSettings,secrets:pinSettings.bindings.filter(x=>x.type==='secret_text'),cron:[d.CRON]};assert.equal(d.pinFromSurface(pinSurface),true);const masterSettings={bindings:pinSettings.bindings.concat(d.masterBindings())},masterSurface={...pinSurface,settings:masterSettings};assert.equal(d.masterFromSurface(masterSurface),true);d.assertBindings(pinConfig,masterSurface,approval,wanted.liffId,true,true,true,pinUrl,true,true,true,true);
 const noticeSurface={...masterSurface,settings:{bindings:masterSettings.bindings.concat(d.notificationBindings())}};
 assert.equal(d.notificationFromSurface(noticeSurface),true);
 const appNoticeSurface={...noticeSurface,settings:{bindings:noticeSurface.settings.bindings.concat(d.notificationApplicationBindings())}};assert.equal(d.notificationApplicationRequest('20261128-application-send-approved','push','1'),true);assert.throws(()=>d.notificationApplicationRequest('20261128-application-send-approved','push','2'));assert.equal(d.notificationApplicationFromSurface(noticeSurface),false);assert.equal(d.notificationApplicationFromSurface(appNoticeSurface),true);assert.equal(d.notificationFromSurface(appNoticeSurface),true);assert.equal(d.notificationValidationFromSurface(appNoticeSurface),false);assert.throws(()=>d.notificationFromSurface({...appNoticeSurface,settings:{bindings:appNoticeSurface.settings.bindings.concat(d.notificationValidationBindings())}}));assert.throws(()=>d.notificationApplicationFromSurface({settings:{bindings:d.notificationApplicationBindings()}}));
 assert.throws(()=>d.assertBindings(pinConfig,appNoticeSurface,approval,wanted.liffId,true,true,true,pinUrl,true,true,true,true),/NOTIFICATION_BINDINGS_SCOPE/);
 const followSurface={...appNoticeSurface,cron:[d.CRON,d.NOTIFICATION_VALIDATION_CRON],settings:{bindings:appNoticeSurface.settings.bindings.concat(d.notificationFollowBindings())}};assert.equal(d.notificationFollowFromSurface(followSurface),true);assert.equal(d.notificationFollowFromSurface(appNoticeSurface),false);assert.equal(d.notificationFromSurface(followSurface),true);assert.equal(d.completeFromSurface(followSurface),true);assert.equal(d.notificationApplicationFromSurface(followSurface),true);assert.equal(d.notificationValidationFromSurface(followSurface),false);assert.equal(d.notificationFollowRequest('','push','1'),false);assert.equal(d.notificationFollowRequest('20261128-independent-follow-approved','push','1'),true);assert.throws(()=>d.notificationFollowRequest('20261128-independent-follow-approved','push','2'),/NOTIFICATION_FOLLOW_APPROVAL_REQUIRED/);assert.throws(()=>d.notificationFollowRequest('20261128-independent-follow-approved','workflow_dispatch','1'),/NOTIFICATION_FOLLOW_APPROVAL_REQUIRED/);assert.throws(()=>d.notificationFromSurface({...noticeSurface,settings:{bindings:noticeSurface.settings.bindings.concat(d.notificationFollowBindings())}}),/NOTIFICATION_FOLLOW_SURFACE_INVALID/);assert.throws(()=>d.notificationFromSurface({...followSurface,settings:{bindings:followSurface.settings.bindings.concat(d.notificationValidationBindings())}}));assert.throws(()=>d.notificationFromSurface({...followSurface,settings:{bindings:followSurface.settings.bindings.concat({name:'APP_NATIVE_NOTIFICATION_GROUP_ID',type:'plain_text',text:'C'+'a'.repeat(32)})}}));
 const validationSurface={...noticeSurface,cron:[d.CRON,d.NOTIFICATION_VALIDATION_CRON],settings:{bindings:noticeSurface.settings.bindings.concat(d.notificationValidationBindings())}};assert.equal(d.notificationValidationRequest('20261128-private-follow-approved','push','1'),true);assert.throws(()=>d.notificationValidationRequest('20261128-private-follow-approved','push','2'));assert.equal(d.notificationValidationFromSurface(validationSurface),true);assert.equal(d.notificationFromSurface(validationSurface),true);assert.equal(d.completeFromSurface(validationSurface),true);assert.throws(()=>d.completeFromSurface({...noticeSurface,cron:validationSurface.cron}));assert.throws(()=>d.notificationFromSurface({...validationSurface,settings:{bindings:validationSurface.settings.bindings.slice(0,-1)}}));
 const tourSurface={...noticeSurface,settings:{bindings:noticeSurface.settings.bindings.concat(d.tournamentBindings())}};
 {const readSurface={...tourSurface,settings:{bindings:tourSurface.settings.bindings.concat(d.smashReadBindings())}};const previewSurface={...readSurface,settings:{bindings:readSurface.settings.bindings.concat(d.smashStoreBindings())}};assert.equal(d.smashStoreFromSurface(previewSurface),true);assert.equal(d.smashReadFromSurface(previewSurface),true);assert.equal(d.smashExtraFromSurface(previewSurface),false);const extra={...previewSurface,settings:{bindings:previewSurface.settings.bindings.concat(d.smashExtraBindings())}};assert.equal(d.smashExtraFromSurface(extra),true);const live={...extra,settings:{bindings:extra.settings.bindings.concat(d.smashMutationBindings())}};assert.throws(()=>d.smashMutationFromSurface(live,false),/SMASH_READ_SURFACE_INVALID/);assert.equal(d.smashMutationFromSurface(live),true);assert.equal(d.smashMutationFromSurface(live,true),true);const managed={...live,settings:{bindings:live.settings.bindings.concat(d.smashManagedBindings())}};assert.equal(d.smashManagedFromSurface(live),false);assert.equal(d.smashManagedFromSurface(managed),true);const memberPublic={...managed,settings:{bindings:managed.settings.bindings.concat(d.smashMemberPublicBindings())}};assert.equal(d.smashMemberPublicFromSurface(memberPublic),true);const samples={...memberPublic,settings:{bindings:memberPublic.settings.bindings.concat(d.smashSamplesBindings())}};assert.equal(d.smashSamplesFromSurface(samples),true);const nr={...samples,settings:{bindings:samples.settings.bindings.concat(d.smashNrRefreshBindings())}};assert.equal(d.smashNrRefreshFromSurface(nr),true);assert.equal(d.smashNrRefreshFromSurface(samples),false);assert.equal(d.smashSamplesFromSurface(nr),true);assert.equal(d.smashNrRefreshRequest('','push','1'),false);assert.equal(d.smashNrRefreshRequest('20261128-smash-nr-refresh-approved','push','1'),true);assert.throws(()=>d.smashNrRefreshRequest('20261128-smash-nr-refresh-approved','push','2'),/SMASH_NR_REFRESH_APPROVAL_REQUIRED/);assert.throws(()=>d.smashNrRefreshRequest('20261128-smash-nr-refresh-approved','workflow_dispatch','1'),/SMASH_NR_REFRESH_APPROVAL_REQUIRED/);assert.throws(()=>d.smashReadFromSurface({...memberPublic,settings:{bindings:memberPublic.settings.bindings.concat(d.smashNrRefreshBindings())}}),/SMASH_NR_REFRESH_SURFACE_INVALID/);assert.throws(()=>d.smashReadFromSurface({...nr,settings:{bindings:nr.settings.bindings.concat(d.smashNrRefreshBindings())}}),/SMASH_NR_REFRESH_SURFACE_INVALID/);assert.throws(()=>d.smashReadFromSurface({...nr,settings:{bindings:nr.settings.bindings.map(x=>x.name==='APP_NATIVE_MY_SMASH_NR_REFRESH_ENABLED'?{...x,text:'false'}:x)}}),/SMASH_NR_REFRESH_SURFACE_INVALID/);await assert.rejects(d.verifyNrRefreshDelivery('https://fixture.invalid',{},()=>{throw Error('must not fetch');}),/SMASH_NR_REFRESH_ASSETS_REQUIRED/);assert.equal(d.smashSamplesFromSurface(memberPublic),false);assert.throws(()=>d.smashSamplesFromSurface({...managed,settings:{bindings:managed.settings.bindings.concat(d.smashSamplesBindings())}}),/SMASH_SAMPLES_SURFACE_INVALID/);assert.equal(d.smashMemberPublicFromSurface(managed),false);assert.throws(()=>d.smashMemberPublicFromSurface({...live,settings:{bindings:live.settings.bindings.concat(d.smashMemberPublicBindings())}}),/SMASH_MEMBER_PUBLIC_SURFACE_INVALID/);assert.throws(()=>d.smashReadFromSurface({...memberPublic,settings:{bindings:memberPublic.settings.bindings.map(x=>x.name==='APP_NATIVE_MY_SMASH_MEMBER_PUBLIC_ENABLED'?{...x,text:'false'}:x)}}),/SMASH_MEMBER_PUBLIC_SURFACE_INVALID/);assert.throws(()=>d.smashManagedFromSurface({...extra,settings:{bindings:extra.settings.bindings.concat(d.smashManagedBindings())}}),/SMASH_MANAGED_SURFACE_INVALID/);assert.throws(()=>d.smashMutationFromSurface({...previewSurface,settings:{bindings:previewSurface.settings.bindings.concat(d.smashMutationBindings())}},true),/SMASH_READ_SURFACE_INVALID/);assert.throws(()=>d.smashExtraFromSurface({...previewSurface,settings:{bindings:previewSurface.settings.bindings.concat(d.smashExtraBindings()[0])}}),/SMASH_READ_SURFACE_INVALID/);assert.throws(()=>d.smashExtraFromSurface({...extra,settings:{bindings:extra.settings.bindings.concat({name:'APP_NATIVE_MY_SMASH_MUTATIONS_ENABLED',type:'plain_text',text:'true'})}}),/SMASH_READ_SURFACE_INVALID/);assert.throws(()=>d.smashStoreFromSurface({...previewSurface,settings:{bindings:previewSurface.settings.bindings.concat({name:'APP_NATIVE_MY_SMASH_MUTATIONS_ENABLED',type:'plain_text',text:'true'})}}));}
 assert.equal(d.tournamentFromSurface(tourSurface),true);assert.equal(d.tournamentFromSurface(noticeSurface),false);
 assert.throws(()=>d.tournamentFromSurface({...masterSurface,settings:{bindings:masterSurface.settings.bindings.concat(d.tournamentBindings())}}),/TOURNAMENT_SURFACE_INVALID/);
 assert.equal(d.expectedSchema(true,true,true,true,true,true,true,true,true,true).tables.length,d.expectedSchema(true,true,true,true,true,true,true,true,true).tables.length+6);
 assert.throws(()=>d.expectedSchema(true,true,true,true,true,true,true,true,false,true),/TOURNAMENT_SCHEMA_SCOPE/);
 // Fictional dedicated-stage identity; all existing bindings, including Cron, must be supplied.
 assert.throws(()=>d.assertBindings(pinConfig,{...noticeSurface,cron:undefined},approval,wanted.liffId,true,true,true,pinUrl,true,true,true,true),/SCHEDULE_SURFACE_INVALID/);
 assert.throws(()=>d.assertBindings(pinConfig,noticeSurface,approval,wanted.liffId,true,true,true,pinUrl,true,true,true,true),/NOTIFICATION_BINDINGS_SCOPE/);
 assert.throws(()=>d.notificationFromSurface({...noticeSurface,cron:[]}),/SCHEDULE_SURFACE_PARTIAL_OR_UNKNOWN/);assert.throws(()=>d.assertBindings(pinConfig,masterSurface,approval,wanted.liffId,true,true,true,pinUrl,true,true,true,false),/BINDINGS_MISMATCH/);d.assertBindings(pinConfig,pinSurface,approval,wanted.liffId,true,true,true,pinUrl,true,true,true);assert.throws(()=>d.assertBindings(pinConfig,pinSurface,approval,wanted.liffId,true,true,true,pinUrl,true,true,false),/BINDINGS_MISMATCH/);
 await d.upload(c,'export default {}',async(u,o)=>{const m=JSON.parse(await o.body.get('metadata').text());assert.deepEqual(m.keep_bindings,['d1','plain_text','secret_text','durable_object_namespace']);assert.deepEqual(m.bindings,d.guestBindings());return Response.json({success:true,result:{}});},{preserve:true,enableGuest:true});
 await d.upload(c,'export default {}',async(u,o)=>{const m=JSON.parse(await o.body.get('metadata').text());assert.deepEqual(m.keep_bindings,['d1','plain_text','secret_text','durable_object_namespace']);assert.deepEqual(m.bindings,d.memberBindings());return Response.json({success:true,result:{}});},{preserve:true,enableMembers:true});
 db.exec(require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../d1-staging/app-native/liff-auth-schema-candidate.sql'),'utf8'));
 db.exec(require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../d1-staging/app-native/member-guards-candidate.sql'),'utf8'));
 assert.equal(d.classifySetupWitness(db.prepare(d.setupWitnessSql(postTables,true,true,true)).all(),true),'ready');
 const guestTables=d.expectedSchema(true,true,true).tables.filter(n=>n!=='zs_app_business_stage_guard'&&!n.startsWith('app_auth_')&&!n.startsWith('app_liff_'));
 assert.equal(d.classifySetupWitness(readReduction.compareWitness(db,d.setupWitnessSql(guestTables,true,true,true,true)),true),'ready');
 assert.throws(()=>d.setupWitnessSql(guestTables.filter(n=>n!=='guest_links'),true,true,true,true),/SCHEMA_WITNESS_INVALID/);
 assert.throws(()=>d.setupWitnessSql([...guestTables,'unknown_table'],true,true,true,true),/SCHEMA_WITNESS_INVALID/);
 assert.throws(()=>d.setupWitnessSql(guestTables,true,true,false,true),/SCHEMA_WITNESS_INVALID/);
 {
  // Use the same exact overlay shape and initialized guest fixture as the
  // ordinary remote stage, without persisting any parking activity.
  const parking=require('../scripts/stage-parking-schema-shape.cjs');
  db.exec('SAVEPOINT parking_stage_witness');
  try{
   const baseSql=d.setupWitnessSql(guestTables,true,true,true,true);
   assert.equal(parking.inspectParkingSchema(db.prepare(parking.namespaceSql).all()).present,false);
   db.exec(parking.ddl.join('\n'));
   const shape=parking.inspectParkingSchema(db.prepare(parking.namespaceSql).all());
   assert.equal(shape.present,true);
   const tables=guestTables.concat(shape.tables);
   const read=sql=>{assert.match(sql,/^SELECT /);assert.ok(Buffer.byteLength(sql)<512);return db.prepare(sql).all();};
   const witness=t=>d.verifyInactiveParkingForSetup(read,t,shape);
   const sql=t=>d.setupWitnessSql(witness(t),true,true,true,true);
   assert.throws(()=>d.setupWitnessSql(tables,true,true,true,true),/SCHEMA_WITNESS_INVALID/);
   assert.throws(()=>sql(guestTables),/PARKING_SETUP_INVENTORY_MISMATCH/);
   assert.throws(()=>sql(tables.concat('unknown_table')),/SCHEMA_WITNESS_INVALID/);
   assert.throws(()=>sql(tables.filter(n=>n!=='guest_links')),/SCHEMA_WITNESS_INVALID/);
   assert.throws(()=>d.verifyInactiveParkingForSetup(()=>[],tables,shape),/PARKING_SETUP_NOT_INACTIVE/);
   assert.equal(sql(tables),baseSql);
   assert.deepEqual(db.prepare(sql(tables)).all(),db.prepare(baseSql).all());
   const practice=db.prepare('SELECT practice_id AS id FROM practices LIMIT 1').get();
   assert.ok(practice);
   db.prepare('UPDATE practices SET parking_enabled=1 WHERE practice_id=?').run(practice.id);
   assert.throws(()=>witness(tables),/PARKING_SETUP_NOT_INACTIVE/);
   db.prepare('UPDATE practices SET parking_enabled=0 WHERE practice_id=?').run(practice.id);
   const member=db.prepare('SELECT member_id AS id FROM members LIMIT 1').get();
   db.prepare("INSERT INTO practice_parking_requests VALUES(?,?,'pending')").run(practice.id,member.id);
   db.prepare('UPDATE practices SET parking_revision=0 WHERE practice_id=?').run(practice.id);
   assert.throws(()=>witness(tables),/PARKING_SETUP_NOT_INACTIVE/);
  } finally{
   db.exec('ROLLBACK TO parking_stage_witness; RELEASE parking_stage_witness');
  }
 }
 {
 // Exercise the actual direct-registration API, followed by promotion and
 // withdrawal, against the same SQL deployed as the safety witness.
 db.exec(require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../d1-staging/app-native/developer-candidate.sql'),'utf8'));
 const devId=db.prepare('SELECT bootstrap_admin_member_id AS id FROM app_setup_state').get().id;
 db.prepare('INSERT INTO app_developer_accounts VALUES(?,?,1,1)').run(devId,'a'.repeat(64));
 const nativeDb={prepare(s){const bind=(...v)=>({s,v,first:async()=>db.prepare(s).get(...v)||null,all:async()=>({success:true,results:db.prepare(s).all(...v)})});return {...bind(),bind};},async batch(ss){db.exec('SAVEPOINT native_batch');try{const out=ss.map(({s,v})=>{const st=db.prepare(s);return {success:true,results:st.columns().length?st.all(...v):(st.run(...v),[])};});db.exec('RELEASE native_batch');return out;}catch(e){db.exec('ROLLBACK TO native_batch; RELEASE native_batch');throw e;}}};
 const {manualRegisterMember,memberChange,applyMember}=await import('../d1-staging/app-native/member-write.mjs');
 const now=new Date('2026-11-29T08:00:00Z'),opt={db:nativeDb,verifiedLineSubject:subject,session:{source:'liff',sub:subject,memberBinding:devId},auditHmacKey:'b'.repeat(64),now,developerEnabled:true};
 const body={operationId:'TEST-MANUAL-REG-12345',lineUserId:'U'+'e'.repeat(32),displayName:'架空直接登録',nameKana:'カクウトウロク',identityConfirmed:true};
 const witness=d.setupWitnessSql(guestTables,true,true,true,true,true,true),read=()=>readReduction.compareWitness(db,witness),manualRead=()=>db.prepare(d.developerRegistrationWitnessSql()).all();
 const ready=()=>d.verifyMemberSetupWitness(read(),true,manualRead());
 assert.equal(ready(),'ready');
 // Reproduce #914 post-upload failure with the exact original table inventory.
 // The fixed witness must allow both an empty and a populated access table,
 // without allowing unapproved/missing tables or malformed access data.
 {
  const accessTable='app_member_last_access',accessTables=[...guestTables,accessTable].sort();
  const sql=tables=>d.setupWitnessSql(tables,true,true,true,true,true,true,false,false,false,false,false,false,false,false,true);
  assert.throws(()=>d.setupWitnessSql(accessTables,true,true,true,true,true,true),/SCHEMA_WITNESS_INVALID/);
  assert.throws(()=>sql(guestTables),/SCHEMA_WITNESS_INVALID/);
  assert.throws(()=>sql([...accessTables,'unknown_table']),/SCHEMA_WITNESS_INVALID/);
  assert.throws(()=>d.setupWitnessSql(accessTables,true,true,true,true,false,false,false,false,false,false,false,false,false,false,true),/LAST_ACCESS_WITNESS_SCOPE/);
  db.exec(require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../d1-staging/app-native/member-last-access-candidate.sql'),'utf8'));
  const observe=()=>d.verifyMemberSetupWitness(db.prepare(sql(accessTables)).all(),true,manualRead());
  assert.equal(observe(),'ready');
  db.prepare('INSERT INTO app_member_last_access VALUES(?,?)').run(devId,1796355000);
  assert.equal(observe(),'ready');
  db.prepare('INSERT INTO app_member_last_access VALUES(?,?)').run('bad id',1796355000);
  assert.throws(observe,/MEMBER_STATE_INCONSISTENT/);
  db.prepare('DELETE FROM app_member_last_access WHERE member_id=?').run('bad id');
  assert.equal(observe(),'ready');
  // Test-only in-memory cleanup; no remote DDL in this regression.
  db.exec('DROP TABLE app_member_last_access');
 }

 assert.throws(()=>d.verifyMemberSetupWitness(read(),true,[{bad:0}]),/PROXY_ATTENDANCE_WITNESS_MISMATCH/);
 assert.throws(()=>d.verifyMemberSetupWitness(read(),true,null),/MANUAL_MEMBER_WITNESS_MISMATCH/);
 const normalSub='U'+'c'.repeat(32);
 await applyMember({...opt,verifiedLineSubject:normalSub,body:{displayName:'架空通常申請',nameKana:'カクウ'}});
 const reqId=db.prepare('SELECT request_id FROM registration_requests WHERE line_user_id=?').get(normalSub).request_id;
 await memberChange('decide')({...opt,body:{requestId:reqId,approve:true,operationId:'TEST-NORMAL-APPROVE-12345'}});assert.equal(ready(),'ready');
 // Use the actual proxy API and real deployment witness, not a hand-built
 // receipt alone. Enrollment proof is synthetic but follows the stored format.
 const enrollOp='DEV-ENROLL-FICTIONAL-001',proxyId='PR-SYN-AUTO-0001';
 db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'developer.enroll',?,?,?,?)").run(enrollOp,devId,'2026-11-28T08:00:00.000Z',devId,JSON.stringify({requestHash:'d'.repeat(64),response:{enrolled:true,version:1}}));
 const normalId=db.prepare('SELECT member_id FROM members WHERE line_user_id=?').get(normalSub).member_id;
 const {addProxyAttendance,submitAttendance}=await import('../d1-staging/app-native/participation.mjs');
 const practice=db.prepare('SELECT version,practice_date FROM practices WHERE practice_id=? AND enabled=1').get(proxyId);
 assert.ok(practice);
 const proxyBody={operationId:'TEST-PROXY-ATTEND-0001',practiceId:proxyId,practiceVersion:practice.version,participantId:normalId,attendanceStatus:'undecided',category:'member',memo:'架空代理回答'};
 const proxyResult=await addProxyAttendance({...opt,body:proxyBody});assert.equal(proxyResult.data.actorMemberId,devId);
 assert.equal(ready(),'ready');assert.equal(db.prepare(d.proxyAttendanceWitnessSql()).get().proxyBad,0);
 const proof=db.prepare('SELECT * FROM operation_audit WHERE operation_id=?').get(proxyBody.operationId),target=proof.target_id;
 const invalidProxy=mutate=>{db.exec('SAVEPOINT bad_proxy');try{mutate();assert.throws(ready,/PROXY_ATTENDANCE_WITNESS_MISMATCH|MEMBER_STATE_INCONSISTENT/);}finally{db.exec('ROLLBACK TO bad_proxy; RELEASE bad_proxy');}};
 const addInvalid=(modify,actor=devId)=>{
  const v=JSON.parse(proof.result_json);v.response.operationId='TEST-PROXY-FORGED-001';modify(v);
  db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'attendance.proxy',?,?,?,?)").run('TEST-PROXY-FORGED-001',actor,proof.timestamp_raw,target,JSON.stringify(v));
 };
 invalidProxy(()=>addInvalid(v=>v.response.actorMemberId=normalId));
 invalidProxy(()=>addInvalid(v=>v.requestHash='z'.repeat(64)));
 invalidProxy(()=>addInvalid(v=>v.response.version=1));
 invalidProxy(()=>addInvalid(v=>v.response.category='visitor'));
 invalidProxy(()=>addInvalid(v=>v.response.participantId='M-MISSING'));
 invalidProxy(()=>addInvalid(v=>v.response.attending=true));
 invalidProxy(()=>addInvalid(v=>{v.response.actorMemberId=normalId;},normalId));
 const demote=()=>db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'developer.self_role',?,?,?,?)").run('DEV-ROLE-FICTIONAL-001',devId,'2026-11-29T09:00:00.000Z',devId,JSON.stringify({requestHash:'e'.repeat(64),response:{from:'developer',to:'admin',version:2}}));
 // Historical valid receipt survives a later demotion; another claimed
 // proxy after that demotion must fail, even if its actor matches.
 db.exec('SAVEPOINT proxy_role');try{demote();assert.equal(ready(),'ready');invalidProxy(()=>{const v=JSON.parse(proof.result_json);v.response.operationId='TEST-PROXY-DENIED-001';v.response.reportedAt='2026-11-29T10:00:00.000Z';db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'attendance.proxy',?,?,?,?)").run(v.response.operationId,devId,v.response.reportedAt,target,JSON.stringify(v));});}finally{db.exec('ROLLBACK TO proxy_role; RELEASE proxy_role');}
 const {runAttendanceAutoAbsent}=await import('../d1-staging/app-native/attendance-auto-absent.mjs');
 const {projectAuditV2}=await import('../d1-staging/app-native/developer-audit.mjs');
 const selfArgs={...opt,verifiedLineSubject:normalSub};
 const selfBase={practiceId:proxyId,attendanceStatus:'undecided',attending:false,category:'member',memo:'架空代理回答',expectedVersion:0};
 const auditRow=operationId=>db.prepare('SELECT * FROM operation_audit WHERE operation_id=?').get(operationId);
 const detail=row=>projectAuditV2({...row,source:'core',actor_name:'架空通常申請',practice_date:practice.practice_date}).details;
 const editSelf=(operationId,patch={})=>submitAttendance({...selfArgs,body:{...selfBase,operationId,...patch}});
 db.exec('SAVEPOINT self_audit1168');try{
  const memoOp='TEST-SELF-AUDIT-MEMO';await editSelf(memoOp,{memo:'架空備考本文は非表示'});
  assert.ok(detail(auditRow(memoOp)).includes('変更：備考'));
  assert.ok(!JSON.stringify(detail(auditRow(memoOp))).includes('架空備考本文'));
  const changeOp='TEST-SELF-AUDIT-CHANGE';
  const patch={attendanceStatus:'absent',expectedVersion:1,memo:'架空備考本文は非表示'};
  const changed=await editSelf(changeOp,patch);assert.deepEqual(await editSelf(changeOp,patch),changed);
  assert.ok(detail(auditRow(changeOp)).includes('変更：未定→欠席'));
  assert.equal(db.prepare('SELECT count(*) AS n FROM operation_audit WHERE operation_id=?').get(changeOp).n,1);
  const attendOp='TEST-SELF-AUDIT-FROM-ABSENT';
  await editSelf(attendOp,{attendanceStatus:'attend',attending:true,expectedVersion:2});
  assert.ok(detail(auditRow(attendOp)).includes('変更：欠席→参加'));
  const categoryOp='TEST-SELF-AUDIT-CATEGORY';
  await editSelf(categoryOp,{attendanceStatus:'attend',attending:true,expectedVersion:3,category:'student'});
  assert.ok(detail(auditRow(categoryOp)).includes('変更：メンバー→学生'));
  const noopOp='TEST-SELF-AUDIT-NOOP';
  await editSelf(noopOp,{attendanceStatus:'attend',attending:true,expectedVersion:4,category:'student'});
  assert.ok(detail(auditRow(noopOp)).includes('出欠：参加'));
  await assert.rejects(()=>editSelf('TEST-SELF-AUDIT-STALE',{expectedVersion:4}),e=>e.code==='conflict');
  assert.equal(auditRow('TEST-SELF-AUDIT-STALE'),undefined);
  const bothOp='TEST-SELF-AUDIT-BOTH';
  await editSelf(bothOp,{attendanceStatus:'attend',attending:true,expectedVersion:5,category:'member',memo:'別の架空備考'});
  assert.ok(detail(auditRow(bothOp)).includes('変更：備考・学生→メンバー'));
  const bothStatusOp='TEST-SELF-AUDIT-CAT-STATUS';
  await editSelf(bothStatusOp,{attendanceStatus:'absent',attending:false,expectedVersion:6,category:'student',memo:'別の架空備考'});
  assert.ok(detail(auditRow(bothStatusOp)).includes('変更：参加→欠席'));
  assert.ok(detail(auditRow(bothStatusOp)).includes('区分：メンバー→学生'));
  const oldCategory=auditRow(categoryOp),oldValue=JSON.parse(oldCategory.result_json);delete oldValue.attendanceTransition.categoryFrom;delete oldValue.attendanceTransition.categoryTo;oldCategory.result_json=JSON.stringify(oldValue);
  assert.ok(detail(oldCategory).includes('変更：区分'));
  assert.ok(detail(auditRow(categoryOp)).includes('変更：メンバー→学生'));

  const legacy=auditRow(attendOp),v=JSON.parse(legacy.result_json);delete v.attendanceTransition;legacy.result_json=JSON.stringify(v);
  assert.ok(detail(legacy).includes('出欠：参加'));
  const unknowable=auditRow(changeOp),unknown=JSON.parse(unknowable.result_json);unknown.attendanceTransition={from:'untrusted free text',memoChanged:false,categoryChanged:false};unknowable.result_json=JSON.stringify(unknown);
  assert.ok(detail(unknowable).includes('出欠：欠席'));
  // Actual delete and re-register must start a new history, with no transition.
  db.prepare('DELETE FROM attendances WHERE practice_id=? AND participant_id=?').run(proxyId,normalId);
  const newOp='TEST-SELF-AUDIT-NEW';
  await editSelf(newOp,{attendanceStatus:'attend',attending:true,expectedVersion:null});
  assert.equal(JSON.parse(auditRow(newOp).result_json).attendanceTransition,undefined);
  assert.ok(detail(auditRow(newOp)).includes('出欠：参加'));
  assert.ok(detail(proof).includes('出欠：未定'));
 }finally{db.exec('ROLLBACK TO self_audit1168; RELEASE self_audit1168');}
 const midnight=new Date(practice.practice_date+'T00:00:01+09:00');const auto=await runAttendanceAutoAbsent({...opt,now:midnight});assert.equal(auto.committed,1);assert.equal(db.prepare(d.attendanceAutoWitnessSql()).get().n,0);assert.equal(ready(),'ready');
 const edited=await submitAttendance({...opt,now:midnight,verifiedLineSubject:normalSub,body:{operationId:'TEST-PROXY-SELF-EDIT-01',practiceId:proxyId,attendanceStatus:'attend',attending:true,category:'member',memo:'本人修正',expectedVersion:0}});
 assert.equal(edited.data.version,1);assert.equal(ready(),'ready');
 assert.ok(detail(auditRow('TEST-PROXY-SELF-EDIT-01')).includes('変更：欠席→参加'));
 assert.equal(db.prepare('SELECT registered_by_member_id FROM attendances WHERE practice_id=? AND participant_id=?').get(proxyId,normalId).registered_by_member_id,devId);
 console.log('Developer proxy deployment witness: real API/role history/auto absence/self edit, forged receipts rejected PASS');
 const dutyProxy={...proxyBody,operationId:'TEST-DUTY-PROXY-001',participantId:devId,attendanceStatus:'attend',memo:''};
 const dutyArgs={...opt,verifiedLineSubject:normalSub,body:dutyProxy};
 await assert.rejects(()=>addProxyAttendance(dutyArgs,true),e=>e.code==='forbidden');
 db.prepare('INSERT INTO duty_teams(team_id,team_name,active) VALUES(?,?,1)').run('T-SYN-PROXY','架空当番');
 db.prepare('INSERT INTO team_memberships(team_id,member_id,active) VALUES(?,?,1)').run('T-SYN-PROXY',normalId);
 const managedResult=await addProxyAttendance(dutyArgs,true);assert.equal(managedResult.data.actorMemberId,normalId);
 assert.equal(ready(),'ready');
 const readProofs=q=>db.prepare(q).all();
 assert.doesNotThrow(()=>d.verifyManagedProxyProofs(readProofs,opt.auditHmacKey));
 db.prepare('UPDATE team_memberships SET active=0 WHERE team_id=?').run('T-SYN-PROXY');
 assert.doesNotThrow(()=>d.verifyManagedProxyProofs(readProofs,opt.auditHmacKey));
 assert.throws(()=>d.verifyManagedProxyProofs(readProofs,'z'.repeat(64)),/MANAGED_PROXY_AUTHORITY_WITNESS/);
 await assert.rejects(()=>addProxyAttendance(dutyArgs,true),e=>e.code==='forbidden');
 console.log('Managed proxy deployment witness: authority signature, historical verdict after role loss, and legacy proof preserved PASS');


 const result=await manualRegisterMember({...opt,body});const mid=result.data.memberId;
 assert.deepEqual(await manualRegisterMember({...opt,body}),result);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM registration_requests WHERE member_id=?').get(mid).n,0);
 assert.equal(ready(),'ready');
 assert.throws(()=>d.classifySetupWitness(db.prepare(d.setupWitnessSql(guestTables,true,true,true,true)).all(),true),/MEMBER_STATE_INCONSISTENT/);
 const role=(to,from,op)=>memberChange('role')({...opt,body:{memberId:mid,role:to,expectedRole:from,operationId:op}});
 await role('admin','member','TEST-MANUAL-ADMIN-12345');assert.equal(ready(),'ready');
 await role('member','admin','TEST-MANUAL-MEMBER-12345');assert.equal(ready(),'ready');
 // Invalid or duplicated registration origins fail even when the member exists.
 const rejected=mutate=>{db.exec('SAVEPOINT invalid');try{mutate();assert.throws(ready,/MEMBER_STATE_INCONSISTENT|MANUAL_MEMBER_WITNESS_MISMATCH/);}finally{db.exec('ROLLBACK TO invalid; RELEASE invalid');}};
 const insertAudit=(op,target,actor,record)=>db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'member.manage.manual_register',?,?,?,?)").run(op,actor,now.toISOString(),target,JSON.stringify(record));
 const record=(op,target)=>({requestHash:'c'.repeat(64),response:{operationId:op,action:'member.manage.manual_register',memberId:target,status:'approved',role:'member'}});
 rejected(()=>db.prepare("INSERT INTO members(member_id,display_name,name_kana,line_user_id,active,is_admin) VALUES('M-UNPROVED','架空','カクウ',?,1,0)").run('U'+'f'.repeat(32)));
 rejected(()=>insertAudit('TEST-DUPLICATE-12345',mid,devId,record('TEST-DUPLICATE-12345',mid)));
 rejected(()=>insertAudit('TEST-ORPHAN-12345','M-MISSING',devId,record('TEST-ORPHAN-12345','M-MISSING')));
 for(const [actor,field,value] of [[mid,'role','member'],[devId,'memberId','M-OTHER'],[devId,'role','admin'],[devId,'status','pending']])rejected(()=>{const target='M-UNPROVED';db.prepare("INSERT INTO members(member_id,display_name,name_kana,line_user_id,active,is_admin) VALUES(?, '架空','カクウ',?,1,0)").run(target,'U'+'f'.repeat(32));const op='TEST-INVALID-MANUAL-12345',v=record(op,target);v.response[field]=value;insertAudit(op,target,actor,v);});
 rejected(()=>{const target='M-UNPROVED';db.prepare("INSERT INTO members(member_id,display_name,name_kana,line_user_id,active,is_admin) VALUES(?, '架空','カクウ',?,1,0)").run(target,'U'+'f'.repeat(32));const op='TEST-INVALID-HASH-12345',v=record(op,target);v.requestHash='z'.repeat(64);insertAudit(op,target,devId,v);});
 await memberChange('withdraw')({...opt,body:{memberId:mid,confirmMemberId:mid,operationId:'TEST-MANUAL-WITHDRAW-12345'}});assert.equal(ready(),'ready');
 console.log('Manual member registration deployment witness: actual registration, promotion, withdrawal, replay; missing/duplicate/orphan/forged receipt rejection PASS (offline)');
 }
 await import('./check-q29-ledger-static-assets.mjs');
 db.close();console.log('New app business-stage auth-only deployment: schema, scoped upload, health and closed business routes PASS (offline)');
})().catch(e=>{console.error(e);process.exitCode=1;});

