'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {permitFor,authorize,assertSource,stage,createParityRead,createFreshRateRead,recordMutationRate,verifyApacQuota,verifyUploadEvidence,verifyFailureEvidence,bookmarkHashes,requireBookmarks,verifyDeploymentParity}=require('../scripts/app-native-production-apac-version.cjs');
(async()=>{
 const now=Date.parse('2026-12-09T00:00:00Z');
 const revision='a'.repeat(40),permit=permitFor(revision,36,new Date(now+1800000).toISOString());
 assert.equal(permit.kind,'zs-prod-apac-v9-upload-permit-v2');assert.equal(permit.copyRun,48174998049);assert.equal(permit.safetyRecord,7534514351);assert.equal(permit.ratePolicyRecord,7535234424);assert.equal(permit.completionPolicyRecord,7536391441);assert.equal(permit.registrationPolicyRecord,7537347152);
 const repo='hitoriojisan52/zenryoku-smash-staging',wf='.github/workflows/app-native-production-normal-closed.yml',id=357278270,rid=1459765623;
 const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(rid),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'migrate_apac',GITHUB_ACTOR_ID:String(id),GITHUB_ACTOR:'hitoriojisan52',GITHUB_WORKFLOW_REF:repo+'/'+wf+'@refs/heads/main',GITHUB_WORKFLOW_SHA:revision,GITHUB_SHA:revision,ZS_APP_PROD_EXPECTED_SHA:revision,GITHUB_RUN_ID:'100',GITHUB_RUN_NUMBER:'36',ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true'};
 const event={repository:{id:rid},sender:{id,login:'hitoriojisan52'},ref:'main',inputs:{expected_sha:revision,permit_record:'123',apac_data_migration:'true',ordinary_closed_update:'false',initial_release_version_upload:'false',initial_release_existing_version_deploy:'false',initial_release_line_menu_prepare:'false',initial_release_line_menu_inspect:'false'}};
 const iso=t=>new Date(t).toISOString(),comment=(i,body,at)=>({id:i,issue_url:'https://api.github.com/repos/'+repo+'/issues/517',author_association:'OWNER',user:{id,login:'hitoriojisan52',type:'User'},created_at:iso(at),updated_at:iso(at),body});
 const run={id:100,workflow_id:442113753,run_number:36,run_attempt:1,head_sha:revision,head_branch:'main',event:'workflow_dispatch',path:wf,status:'in_progress',conclusion:null,actor:{id},triggering_actor:{id},repository:{id:rid},head_repository:{id:rid},created_at:iso(now-1000)};
 const prior={id:48174998049,workflow_id:442113753,run_number:29,run_attempt:1,head_sha:'868c7d2749851e8bd89c9da9e29dd584162880d3',status:'completed',conclusion:'success',updated_at:iso(now-6000)};
 const proof=comment(7533155922,"run48174998049 #29 state:'copied-and-verified' rowsMatch:true retryAllowed:false",now-5000);
 const get=async p=>p.endsWith('/48174998049')?prior:p.endsWith('/7533155922')?proof:p.endsWith('/7533247001')?comment(7533247001,'新APAC DBへの本番接続先変更およびアプリケーション名称変更を一括で実施する方針を承認します。',now-4000):p.endsWith('/7534514351')?comment(7534514351,'DB照合処理の一括化およびAPI利用制限情報欠落時の読取り専用GETの限定的な再取得を承認します。',now-3000):p.endsWith('/7535234424')?comment(7535234424,'利用制限情報の欠落対策について、利用量取得障害対策と同様の考え方で抜本的に見直す方針を承認します。',now-2500):p.endsWith('/7536391441')?comment(7536391441,'本番移行残工程の一括再発防止対策について、提示されたVersion 9作成・閉鎖配備・読戻しに限定するD1真正NO_DATA対策およびREST利用制限欠落対策の適用を承認します。',now-2200):p.endsWith('/7537347152')?comment(7537347152,'初期登録直後の固定件数による確認を、登録済み本番データの整合性・保全確認へ変更する対策を承認します。',now-2100):p.endsWith('/123')?comment(123,JSON.stringify(permit),now-2000):run;
 const args={env,event,get,proveMain:()=>true,clock:()=>now};const auth=await authorize(args);await auth.check();auth.local();
 await assert.rejects(()=>authorize({...args,env:{...env,GITHUB_RUN_ATTEMPT:'2'}}),/AUTH/);
 await assert.rejects(()=>authorize({...args,event:{...event,inputs:{...event.inputs,ordinary_closed_update:'true'}}}),/AUTH/);
 await assert.rejects(()=>authorize({...args,env:{...env,GITHUB_RUN_NUMBER:'33'}}));
 await assert.rejects(()=>authorize({...args,proveMain:()=>false}),/MAIN/);
 await assert.rejects(()=>authorize({...args,get:async p=>p.endsWith('/7537347152')?comment(7537347152,'not approved',now-2100):get(p)}),/REGISTRATION_POLICY_APPROVAL/);
 await assert.rejects(()=>authorize({...args,get:async p=>p.endsWith('/7536391441')?comment(7536391441,'not approved',now-2200):get(p)}),/COMPLETION_POLICY_APPROVAL/);
 await assert.rejects(()=>authorize({...args,get:async p=>p.endsWith('/7535234424')?comment(7535234424,'not approved',now-2500):get(p)}),/RATE_POLICY_APPROVAL/);
 await assert.rejects(()=>authorize({...args,get:async p=>p.endsWith('/7534514351')?comment(7534514351,'not approved',now-3000):get(p)}),/SAFETY_APPROVAL/);
 await assert.rejects(()=>authorize({...args,get:async p=>p.endsWith('/123')?comment(123,JSON.stringify({...permit,targetId:permit.sourceId}),now-2000):get(p)}),/PERMIT/);
 await assert.rejects(()=>authorize({...args,get:async p=>p.endsWith('/123')?comment(123,JSON.stringify({...permit,kind:'zs-prod-apac-rest-batch-permit-v1'}),now-2000):get(p)}),/PERMIT/);
 await assert.rejects(()=>authorize({...args,get:async p=>p.endsWith('/48174998049')?{...prior,conclusion:'failure'}:get(p)}),/RECONCILE_RUN/);
 await assert.rejects(()=>authorize({...args,get:async p=>p.endsWith('/7533155922')?{...proof,body:'state=unknown'}:get(p)}),/RECONCILE_RUN/);
 await assert.rejects(()=>authorize({...args,get:async p=>p.endsWith('/123')?comment(123,JSON.stringify({...permit,kind:'zs-prod-apac-reconcile-permit-v2'}),now-2000):get(p)}),/PERMIT/);

 // Exact source evidence/phase authorizations and typed D1/Worker
 // NO_DATA policy, distinct from the old modes.
 const day=iso(now).slice(0,10),missingQuota={state:'NO_DATA',day,observedAt:iso(now)},measuredQuota={state:'observed',day,observedAt:iso(now),rowsRead:1000,rowsWritten:5,withinReserve:true};
 const quota=(d1,worker=missingQuota)=>({day,d1,worker,accountQuotaVerified:d1.state==='observed'&&worker.state==='observed',deploymentAllowed:false});
 for(const phase of ['upload','deploy']){
  assert.equal(verifyApacQuota(quota(missingQuota),now,phase).d1.state,'NO_DATA');
  assert.equal(verifyApacQuota(quota(measuredQuota),now,phase).d1.state,'observed');
  assert.throws(()=>verifyApacQuota(quota({...missingQuota,rowsRead:0}),now,phase));
  assert.throws(()=>verifyApacQuota(quota({...measuredQuota,rowsRead:3499999}),now,phase));
  assert.throws(()=>verifyApacQuota(quota({...missingQuota,state:'ACCESS_DENIED'}),now,phase));
 }
 const bookmarks=bookmarkHashes(['a'.repeat(30),'b'.repeat(30)]);
 const e={kind:'zs-prod-apac-v9-upload-evidence-v1',state:'created',runId:101,runNumber:36,revision:'c'.repeat(40),builtAt:iso(now-1800),packageDigest:'d'.repeat(64),assetDigest:'4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99',...bookmarks,versionHash:'e'.repeat(64),reconciledFrom:null};
 assert.deepEqual(verifyUploadEvidence(e),e);assert.throws(()=>verifyUploadEvidence({...e,versionHash:null}));assert.throws(()=>verifyUploadEvidence({...e,sql:'SELECT 1'}));requireBookmarks(['a'.repeat(30),'b'.repeat(30)],e);assert.throws(()=>requireBookmarks(['b'.repeat(30),'a'.repeat(30)],e),/DB_CHANGED/);
 const failure={kind:'zs-prod-apac-v9-deploy-unknown-v1',runId:102,runNumber:37,revision:'f'.repeat(40),uploadRecord:124,versionHash:e.versionHash};
 assert.deepEqual(verifyFailureEvidence(failure,124,e),failure);
 const deployPermit=permitFor(revision,37,permit.validUntil,'deploy',124);
 const deployArgs={...args,env:{...env,GITHUB_RUN_NUMBER:'37'},get:async p=>p.endsWith('/123')?comment(123,JSON.stringify(deployPermit),now-1000):p.endsWith('/124')?comment(124,JSON.stringify(e),now-1200):p.endsWith('/101')?{...run,id:101,run_number:36,head_sha:e.revision,status:'completed',conclusion:'success',created_at:iso(now-1900),updated_at:iso(now-1300)}:p.endsWith('/100')?{...run,run_number:37,created_at:iso(now-900)}:get(p)};
 const deployAuth=await authorize(deployArgs);assert.equal(deployAuth.phase,'deploy');assert.deepEqual(deployAuth.evidence,e);
 await assert.rejects(()=>authorize({...deployArgs,get:async p=>p.endsWith('/101')?{...run,id:101,run_number:36,head_sha:e.revision,status:'completed',conclusion:'failure',created_at:iso(now-1900),updated_at:iso(now-1300)}:deployArgs.get(p)}),/EVIDENCE_RUN/);
 const latePermit=permitFor(revision,38,permit.validUntil,'deploy',124);
 await assert.rejects(()=>authorize({...deployArgs,env:{...env,GITHUB_RUN_NUMBER:'38'},get:async p=>p.endsWith('/123')?comment(123,JSON.stringify(latePermit),now-1000):p.endsWith('/100')?{...run,run_number:38,created_at:iso(now-900)}:deployArgs.get(p)}),/EVIDENCE/);
 // #38 is allowed only for the actual known pre-mutation failure.
 const actualRevision='881ca833599407188da054dd49f403921c834d8c';
 const actualEvidence={...e,runId:48215831037,revision:actualRevision,versionHash:'9f6aa257dc7c8368d4e0b80124290fefccb01e329495653c43c324d82015f9f9',builtAt:iso(now-1900)};
 const recoveryPermit=permitFor(revision,38,permit.validUntil,'deploy',7539277359);
 assert.equal(recoveryPermit.kind,'zs-prod-apac-v9-deploy-permit-v3');assert.equal(recoveryPermit.bookmarkPolicyRecord,7539476394);
 const recoveryArgs={...args,env:{...env,GITHUB_RUN_NUMBER:'38'},get:async p=>p.endsWith('/123')?comment(123,JSON.stringify(recoveryPermit),now-300):
 p.endsWith('/7539277359')?comment(7539277359,JSON.stringify(actualEvidence),now-1500):
 p.endsWith('/48215831037')?{...run,id:48215831037,run_number:36,head_sha:actualRevision,status:'completed',conclusion:'success',created_at:iso(now-2000),updated_at:iso(now-1600)}:
 p.endsWith('/48221593355')?{...run,id:48221593355,run_number:37,head_sha:actualRevision,status:'completed',conclusion:'failure',created_at:iso(now-1400),updated_at:iso(now-1000)}:
 p.endsWith('/7539457731')?comment(7539457731,'BOOKMARKS DB_CHANGED、DEPLOYMENT_INTENT/POSTなし。旧permit7539339078消費済',now-900):
 p.endsWith('/7539476394')?comment(7539476394,'別Workflow間のブックマーク一致条件を、提示された両DBの全データ再照合および配備前後の完全一致確認へ変更する方針を承認します。',now-800):
 p.endsWith('/100')?{...run,run_number:38,created_at:iso(now-200)}:get(p)};
 const recoveryAuth=await authorize(recoveryArgs);assert.equal(recoveryAuth.bookmarkRecovery,true);await recoveryAuth.check();
 await assert.rejects(()=>authorize({...recoveryArgs,get:async p=>p.endsWith('/7539457731')?comment(7539457731,'deployment result unknown',now-900):recoveryArgs.get(p)}),/BOOKMARK_RECOVERY_APPROVAL/);
 await assert.rejects(()=>authorize({...recoveryArgs,get:async p=>p.endsWith('/7539476394')?comment(7539476394,'not approved',now-800):recoveryArgs.get(p)}),/BOOKMARK_RECOVERY_APPROVAL/);
 await assert.rejects(()=>authorize({...recoveryArgs,get:async p=>p.endsWith('/48221593355')?{...run,id:48221593355,run_number:37,head_sha:actualRevision,status:'completed',conclusion:'success',created_at:iso(now-1400),updated_at:iso(now-1000)}:recoveryArgs.get(p)}),/EVIDENCE_RUN/);
 await assert.rejects(()=>authorize({...recoveryArgs,env:{...recoveryArgs.env,GITHUB_RUN_NUMBER:'39'}}));
 await assert.rejects(()=>authorize({...recoveryArgs,get:async p=>p.endsWith('/123')?comment(123,JSON.stringify({...recoveryPermit,kind:'zs-prod-apac-v9-deploy-permit-v2'}),now-300):recoveryArgs.get(p)}),/PERMIT/);
 // #39 specifically binds the second known pre-mutation stop and approval.
 const settingsPermit=permitFor(revision,39,permit.validUntil,'deploy',7539277359);
 assert.equal(settingsPermit.kind,'zs-prod-apac-v9-deploy-permit-v4');
 assert.equal(settingsPermit.settingsPolicyRecord,7539961886);assert.equal(settingsPermit.settingsFailureRecord,7539831967);assert.equal(settingsPermit.settingsFailureRun,48224043223);
 const settingsArgs={...recoveryArgs,env:{...env,GITHUB_RUN_NUMBER:'39'},get:async p=>p.endsWith('/123')?comment(123,JSON.stringify(settingsPermit),now-100):
 p.endsWith('/48224043223')?{...run,id:48224043223,run_number:38,head_sha:'040bd5ae0ff612e5926928c40bbc89f7f8e491a9',status:'completed',conclusion:'failure',created_at:iso(now-750),updated_at:iso(now-600)}:
 p.endsWith('/7539831967')?comment(7539831967,'旧permit7539684642消費済。CANDIDATE_CREATED_BINDINGSで停止、DEPLOYMENT_INTENT/POSTなし',now-500):
 p.endsWith('/7539961886')?comment(7539961886,'配備前の共通設定についてVersion 8またはVersion 9との完全一致を許容し、配備後はVersion 9との完全一致を必須とする対策を承認します。',now-400):
 p.endsWith('/100')?{...run,run_number:39,created_at:iso(now-50)}:recoveryArgs.get(p)};
 const settingsAuth=await authorize(settingsArgs);assert.equal(settingsAuth.settingsRecovery,true);assert.equal(settingsAuth.bookmarkRecovery,true);await settingsAuth.check();
 assert.equal(recoveryAuth.settingsRecovery,false);
 await assert.rejects(()=>authorize({...settingsArgs,get:async p=>p.endsWith('/7539831967')?comment(7539831967,'deployment result unknown',now-500):settingsArgs.get(p)}),/SETTINGS_RECOVERY_APPROVAL/);
 await assert.rejects(()=>authorize({...settingsArgs,get:async p=>p.endsWith('/7539961886')?comment(7539961886,'not approved',now-400):settingsArgs.get(p)}),/SETTINGS_RECOVERY_APPROVAL/);
 await assert.rejects(()=>authorize({...settingsArgs,get:async p=>p.endsWith('/48224043223')?{...run,id:48224043223,run_number:38,head_sha:'040bd5ae0ff612e5926928c40bbc89f7f8e491a9',status:'completed',conclusion:'success',created_at:iso(now-750),updated_at:iso(now-600)}:settingsArgs.get(p)}),/EVIDENCE_RUN/);
 await assert.rejects(()=>authorize({...settingsArgs,env:{...settingsArgs.env,GITHUB_RUN_NUMBER:'40'}}));
 await assert.rejects(()=>authorize({...settingsArgs,get:async p=>p.endsWith('/123')?comment(123,JSON.stringify(recoveryPermit),now-100):settingsArgs.get(p)}),/PERMIT/);
 const reconcilePermit=permitFor(revision,38,permit.validUntil,'reconcile',124,125);
 const reconcileArgs={...deployArgs,env:{...env,GITHUB_RUN_NUMBER:'38'},get:async p=>p.endsWith('/123')?comment(123,JSON.stringify(reconcilePermit),now-400):p.endsWith('/100')?{...run,run_number:38,created_at:iso(now-300)}:p.endsWith('/125')?comment(125,JSON.stringify(failure),now-500):p.endsWith('/102')?{...run,id:102,run_number:37,head_sha:failure.revision,status:'completed',conclusion:'failure',created_at:iso(now-1100),updated_at:iso(now-600)}:deployArgs.get(p)};
 const reconciliation=await authorize(reconcileArgs);assert.equal(reconciliation.phase,'reconcile');assert.deepEqual(reconciliation.failure,failure);
 const recovered={...e,state:'reconciled-created',runId:103,runNumber:37,revision:'f'.repeat(40),reconciledFrom:126};
 const oldUnknown={...e,state:'upload-unknown',versionHash:null};
 const recoverPermit=permitFor(revision,38,permit.validUntil,'deploy',124);
 const recoverArgs={...args,env:{...env,GITHUB_RUN_NUMBER:'38'},get:async p=>p.endsWith('/123')?comment(123,JSON.stringify(recoverPermit),now-400):p.endsWith('/124')?comment(124,JSON.stringify(recovered),now-500):p.endsWith('/126')?comment(126,JSON.stringify(oldUnknown),now-1200):p.endsWith('/103')?{...run,id:103,run_number:37,head_sha:recovered.revision,status:'completed',conclusion:'success',created_at:iso(now-1100),updated_at:iso(now-600)}:p.endsWith('/101')?{...run,id:101,run_number:36,head_sha:e.revision,status:'completed',conclusion:'failure',created_at:iso(now-1900),updated_at:iso(now-1300)}:p.endsWith('/100')?{...run,run_number:38,created_at:iso(now-300)}:get(p)};
 const recoveredAuth=await authorize(recoverArgs);assert.equal(recoveredAuth.evidence.state,'reconciled-created');
 await assert.rejects(()=>authorize({...recoverArgs,get:async p=>p.endsWith('/126')?comment(126,JSON.stringify({...oldUnknown,packageDigest:'0'.repeat(64)}),now-1200):recoverArgs.get(p)}),/EVIDENCE/);
 const root=path.resolve(__dirname,'..'),tree='4ef2480f122b00ced8805994a225cbb0244d31f8',sha='fdded946e2b460e18ccfc5411cbea626c7a66460';
 const git=(cmd,args)=>{assert.equal(cmd,'git');assert.equal(args[1],path.join(root,'apac-approved-source'));return args[2]==='status'?'':args[3]==='HEAD'?sha:tree};
 assert.equal(assertSource(root,git),path.join(root,'apac-approved-source'));
 assert.throws(()=>assertSource(root,(cmd,args)=>args[2]==='status'?'dirty':git(cmd,args)),/SOURCE_TREE/);
 assert.throws(()=>assertSource(root,(cmd,args)=>args[3]==='HEAD'?'0'.repeat(40):git(cmd,args)),/SOURCE_TREE/);
 const reports=[],report=(name,data)=>reports.push([name,data]);
 assert.equal(await stage('QUOTA',()=>42,report),42);
 await assert.rejects(()=>stage('PRIOR',()=>{throw Error('PRODUCTION_VERSION_RESET_NO_GO_REST_LIMIT_UNKNOWN')},report),/CHECK_PRIOR_REST_LIMIT_UNKNOWN/);
 await assert.rejects(()=>stage('SOURCE_ROWS',()=>{throw Error('synthetic private row value')},report),/CHECK_SOURCE_ROWS_UNKNOWN/);
 await assert.rejects(()=>stage('arbitrary private string',()=>{throw Error('not reached')},report),/DIAGNOSTIC_SCOPE/);
 assert.deepEqual(reports,[['CHECK_OK',{stage:'QUOTA'}],['CHECK_FAILED',{stage:'PRIOR',reason:'REST_LIMIT_UNKNOWN'}],['CHECK_FAILED',{stage:'SOURCE_ROWS',reason:'UNKNOWN'}]]);
 // Exercise the fixed actual 66-statement plan on fictional initialized
 // SQLite, not a provider or real member data.
 const {DatabaseSync}=require('node:sqlite');
 const {makePlan,makeInitialFriendshipPlan,verifyInitialFriendshipBatch,makeRegisteredReadPlan,verifyRegisteredRead}=require('../scripts/app-native-production-last-access-schema.cjs');
 const {plan:tables,compare}=require('../scripts/app-native-production-apac-migration.cjs');
 const subject='U'+'a'.repeat(32),p=makePlan(subject),db=new DatabaseSync(':memory:');
 try{
  for(const q of p.original.batch)db.prepare(q.sql).all(...q.params);
  db.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES(?,?,?,1,1,?)").run('M-TEST','架空',subject,'カクウ');
  db.prepare("INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready',?,1,?,?)").run('M-TEST','ADMIN-OP','2026-12-05T10:00:00Z');
  db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)").run('ADMIN-OP','setup.admin','M-TEST','2026-12-05T10:00:00Z','app','{}');
  db.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES('OPEN-TEST','2026-12-05','初期残高',0,0,0,'opening','confirmed',1,'M-TEST')").run();
  db.prepare("UPDATE app_setup_state SET state='ready',opening_row_id='OPEN-TEST',generation=2,operation_id='OPEN-OP',updated_at='2026-12-05T10:01:00Z' WHERE singleton_key='app'").run();
  db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)").run('OPEN-OP','setup.opening','M-TEST','2026-12-05T10:01:00Z','OPEN-TEST','{}');
  const local=qs=>({success:true,result:qs.map(q=>({success:true,results:db.prepare(q.sql).all(...q.params).map(r=>({...r})),meta:{rows_read:0,rows_written:0}}))});
  local(p.batches[1]);const friendship=makeInitialFriendshipPlan(subject);verifyInitialFriendshipBatch(friendship,1,local(friendship.batches[1]));
  const parity=createParityRead(subject),batch=JSON.parse(parity.body).batch;
  assert.equal(batch.length,66);assert.deepEqual(batch.slice(1,62),tables().map(t=>({sql:t.sql,params:[]})));
  const registered=makeRegisteredReadPlan(subject);assert.deepEqual(batch.slice(63),registered);
  verifyRegisteredRead(local(registered));
  // Simulate normal audit accumulation after the real-device acceptance.
  db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)").run('NORMAL-OP','test.normal','M-TEST','2026-12-05T10:02:00Z','app','{}');
  db.prepare("INSERT INTO app_entry_friendship(member_id,subject_hash,observed_ms,following,source) VALUES(?,?,?,?,?)").run('M-TEST','a'.repeat(64),1,1,'follow');
  assert.throws(()=>verifyInitialFriendshipBatch(friendship,2,local(friendship.batches[2])),/REGISTRATION/);
  verifyRegisteredRead(local(registered));
  // Fixture row count need not equal real production count. Pad only a
  // legitimate auth-browser table with deterministic fictional rows to 60.
  const n=()=>tables().reduce((sum,t)=>sum+db.prepare(t.sql).all().length,0);
  assert.ok(n()<=60);
  for(let i=n();i<60;i++)db.prepare('INSERT INTO app_auth_browsers(browser_hash,expires_at) VALUES(?,?)').run(i.toString(16).padStart(64,'0'),1900000000000+i);
  const b=local(batch),logs=[],log=(name,data)=>logs.push([name,data]),v=parity.verify(b,log);
  assert.equal(v.registrationVerified,true);assert.equal(v.rows.reduce((sum,rs)=>sum+rs.length,0),60);
  assert.deepEqual(logs.map(x=>x[0]),['PARITY_METRICS_VERIFIED','PARITY_ROWS_VERIFIED','REGISTERED_ANCHORS','PARITY_REGISTRATION_VERIFIED']);
  // Exercise the actual verifier exceptions, through the same sanitizer
  // used by the remote path. No synthetic private rows may reach logs.
  for(const [change,code] of [
   [x=>{x.result[63].meta.rows_read=2049},'SQL_BUDGET'],
   [x=>{x.result[63].results.pop()},'CATALOG'],
   [x=>{x.result[64].results[0].ownerAdmin=0},'REGISTRATION'],
   [x=>{x.result[64].results[0].extra='fictional-private-value'},'REGISTERED_SHAPE'],
   [x=>{x.result[65].results=[{friendshipVerified:0}]},'REGISTERED_FRIENDSHIP']
  ]){
   const bad=structuredClone(b),events=[];change(bad);
   await assert.rejects(()=>stage('SOURCE_ROWS',()=>parity.verify(bad,(name,data)=>events.push([name,data])),(name,data)=>events.push([name,data])),new RegExp('CHECK_SOURCE_ROWS_'+code+'$'));
   assert.equal(events.at(-1)[0],'CHECK_FAILED');assert.equal(events.at(-1)[1].reason,code);
   assert.equal(events.some(x=>x[0]==='PARITY_REGISTRATION_VERIFIED'),false);
   assert.equal(JSON.stringify(events).includes('fictional-private-value'),false);
  }
  assert.ok(compare(v.rows,parity.verify(local(batch)).rows));
  const currentBookmarks=['c'.repeat(30),'d'.repeat(30)],currentBaseline=bookmarkHashes(currentBookmarks);
  assert.throws(()=>requireBookmarks(currentBookmarks,e),/DB_CHANGED/);
  const prePair=verifyDeploymentParity({...v,reads:667},{...v,reads:668});
  assert.equal(prePair.reads,1335);
  assert.equal(verifyDeploymentParity({...v,reads:668},{...v,reads:667},prePair).reads,1335);
  requireBookmarks(currentBookmarks,currentBaseline);
  assert.throws(()=>requireBookmarks(['e'.repeat(30),currentBookmarks[1]],currentBaseline),/DB_CHANGED/);
  const changed=structuredClone(v);changed.rows[0].push([]);
  assert.throws(()=>verifyDeploymentParity(v,changed),/DATA_MISMATCH/);
  assert.throws(()=>verifyDeploymentParity(changed,changed,prePair),/DATA_MISMATCH/);
  assert.throws(()=>verifyDeploymentParity({...v,reads:1025},{...v,reads:1024}),/READ_BUDGET/);
  assert.throws(()=>verifyDeploymentParity({...v,reads:1400},{...v,reads:1400},prePair),/READ_BUDGET/);
  assert.throws(()=>verifyDeploymentParity(v,{...v,registrationVerified:false}),/SQL/);
  // SQL-level negative cases in both the upload and deployment checks.
  // Keep the real immutable/last-admin triggers active. A different
  // subject is a valid SQL-level negative without corrupting the owner.
  assert.throws(()=>verifyRegisteredRead(local(makeRegisteredReadPlan('U'+'b'.repeat(32)))),/REGISTRATION/);
  assert.throws(()=>db.exec("UPDATE members SET is_admin=0 WHERE member_id='M-TEST'"),/LAST_ADMIN_PROTECTED/);
  db.exec('SAVEPOINT registered_fixture');
  try{
   db.exec("UPDATE app_entry_friendship SET member_id='ORPHAN' WHERE member_id='M-TEST'");
   assert.throws(()=>verifyRegisteredRead(local(registered)),/REGISTERED_FRIENDSHIP/);
  }finally{db.exec('ROLLBACK TO registered_fixture; RELEASE registered_fixture');}
  // Immutable opening/audit records cannot be altered through ordinary
  // SQL; the injected response cases below check their failure flags.
  for(const key of ['setupReady','ownerAdmin','openingVerified','adminAuditVerified','openingAuditVerified']){const bad=local(registered);bad.result[1].results[0][key]=0;assert.throws(()=>verifyRegisteredRead(bad),/REGISTRATION/);}
  const other=structuredClone(v.rows);other[0].push([]);assert.throws(()=>compare(v.rows,other));
  for(const mutate of [
   x=>x.result.pop(),x=>{x.result[1].meta.rows_written=1},x=>{x.result[1].meta.rows_read=50001},
   x=>{x.result[62].results=[{table:'bad'}]},x=>{x.result[64].results[0].ownerAdmin=0},
   x=>{x.result[65].results=[{friendshipVerified:0}]},x=>{x.result[0].results.pop()},
   x=>{x.result[1].results=[{v:'[]'}]}
  ]){const bad=structuredClone(b);mutate(bad);assert.throws(()=>parity.verify(bad))}
 }finally{db.close()}
 const full={'ratelimit':'"global";r=100;t=10','ratelimit-policy':'"global";q=1200;w=300'};
 const result=(headers,status=200,valid=true)=>({status,ok:status===200,redirected:false,headers:new Headers(headers),json:async()=>({valid,success:true,errors:null})});
 const scenario=items=>{
  let calls=0;const logs=[];
  const fresh=createFreshRateRead({read:async()=>{const x=items[calls++];if(x instanceof Error)throw x;return x},verify:b=>{assert.equal(b.valid,true);return b},clock:()=>now,report:(name,data)=>logs.push([name,data])});
  return {fresh,logs,count:()=>calls};
 };
 for(const partial of [{},{ratelimit:full.ratelimit},{'ratelimit-policy':full['ratelimit-policy']}]){
  const x=scenario([result(partial),result(full),result({})]);assert.equal((await x.fresh()).sample.remaining,100);assert.equal(x.count(),2);
  await assert.rejects(x.fresh,/RATE_HEADER_MISSING/);assert.equal(x.count(),3);
 }
 const good=scenario([result(full)]);assert.equal((await good.fresh()).sample.remaining,100);assert.equal(good.count(),1);
 for(const bad of [
  result({ratelimit:'"global";r=69;t=10'}),result({ratelimit:'broken'}),result({ratelimit:''}),
  result({'ratelimit-policy':'"global";q=100;w=300'}),result({...full,ratelimit:'"global";r=69;t=10'}),
  result({...full,'retry-after':'1'}),result({},429),result({},401),result({},403),result({},200,false),
  new Error('transport failed')
 ]){const x=scenario([bad,result(full)]);await assert.rejects(x.fresh);assert.equal(x.count(),1)}
 // Missing or invalid success/errors is not a valid response, even
 // when another request could return a complete rate sample.
 for(const body of [{valid:true,success:true},{valid:true,errors:null},{valid:true,success:false,errors:null},{valid:true,success:true,errors:[{}]}]){
  const x=scenario([{...result({}),json:async()=>body},result(full)]);
  await assert.rejects(x.fresh,/RATE_HEADER_REJECTED/);assert.equal(x.count(),1);
 }
 const missing=scenario([result({}),result({}),result(full)]);await assert.rejects(missing.fresh,/RATE_HEADER_MISSING/);assert.equal(missing.count(),2);
 const mismatch=scenario([result({ratelimit:'"other";r=100;t=10'}),result(full)]);await assert.rejects(mismatch.fresh,/RATE_HEADER_CONFLICT/);assert.equal(mismatch.count(),2);
 // The actual metadata client permits repeated absent headers only
 // in the explicit fixed read-only mode; the default still fails closed.
 const {createClient,createBoundedReadRate}=require('../scripts/app-native-production-version-reset.cjs');
 const {spec}=require('../scripts/app-native-production-target.cjs');
 const account='a'.repeat(32),token='fictional-bootstrap-token',zoneToken='fictional-zone-read-token',prefix='https://api.cloudflare.com/client/v4/accounts/'+account+'/';
 const wl='workers/workers?page=1&per_page=100',dl='d1/database?page=1&per_page=100';
 const worker={name:spec.worker,id:'b'.repeat(32),subdomain:{enabled:false,previews_enabled:false}},envelope={success:true,errors:null,result:[worker],result_info:{page:1,count:1,total_count:1,total_pages:1}};
 const workerResponse=(headers,body=envelope,status=200)=>({status,ok:status===200,redirected:false,headers:new Headers(headers),json:async()=>structuredClone(body)});
 function metadataScenario(items,bounded=true){
  let calls=0;const events=[],paths=[];
  const guard=createBoundedReadRate({report:(n,d)=>events.push([n,d])});
  const transport=async(u,o)=>{assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');assert.equal(o.headers.authorization,'Bearer '+token);paths.push(u);return items[calls++]};
  const get=createClient({account,token,zoneToken,closureReadOnly:true,fetcher:transport,clock:()=>now,...(bounded?{boundedReadRate:guard}:{})});
  return {get,guard,calls:()=>calls,events,paths};
 }
 const m=metadataScenario([workerResponse({}),workerResponse({}),workerResponse(full),workerResponse({})]);
 assert.deepEqual(await m.get({path:wl}),envelope);assert.deepEqual(await m.get({path:dl}),envelope);
 assert.deepEqual(await m.get({path:wl}),envelope);assert.deepEqual(await m.get({path:wl}),envelope);
 assert.deepEqual(m.paths,[prefix+wl,prefix+dl,prefix+wl,prefix+wl]);assert.equal(m.guard.summary().missing,3);
 const legacy=metadataScenario([workerResponse({})],false);await assert.rejects(()=>legacy.get({path:wl}),/REST_LIMIT_UNKNOWN/);
 const denied=metadataScenario([workerResponse({})]);await assert.rejects(()=>denied.get({path:wl,method:'DELETE'}),/REST_READ_SCOPE/);assert.equal(denied.calls(),0);
 assert.throws(()=>createClient({account,token,zoneToken,boundedReadRate:createBoundedReadRate()}),/CONFIG/);
 assert.throws(()=>createClient({account,token,zoneToken,closureReadOnly:true,boundedReadRate:{before(){},after(){}}}),/CONFIG/);
 for(const bad of [
  workerResponse({ratelimit:'"global";r=69;t=10'}),workerResponse({ratelimit:'broken'}),
  workerResponse({'ratelimit-policy':'"global";q=0;w=300'}),
  workerResponse({...full,'ratelimit-policy':'"other";q=1200;w=300'}),
  workerResponse({...full,'retry-after':'1'}),workerResponse({},envelope,429),
  workerResponse({},envelope,403),workerResponse({},envelope,401),
  workerResponse({}, {...envelope,success:false})
 ]){const x=metadataScenario([bad]);await assert.rejects(()=>x.get({path:wl}));assert.equal(x.calls(),1)}
 const guard=createBoundedReadRate();
 guard.before();guard.after({headers:new Headers({...full,ratelimit:'"global";r=72;t=10'}),credential:'bootstrap',status:200});
 guard.before();guard.after({headers:new Headers(),credential:'zone',status:200});
 guard.before();guard.after({headers:new Headers(),credential:'analytics',status:200});
 assert.throws(guard.before,/REST_LIMIT/);
 // Actual mutation-response helper: a newer measured low reserve
 // prevents all subsequent GETs, even if their headers would be absent.
 for(const status of [200,201]){
  const g=createBoundedReadRate();g.before();g.after({headers:new Headers(full),credential:'bootstrap',status:200});g.before();
  recordMutationRate({status,headers:new Headers({...full,ratelimit:'"global";r=70;t=10'})},{name:'global',remaining:100},g);
  assert.throws(g.before,/REST_LIMIT/);
 }
 const after=createBoundedReadRate();after.before();after.after({headers:new Headers(full),credential:'bootstrap',status:200});after.before();
 recordMutationRate({status:200,headers:new Headers({...full,ratelimit:'"global";r=71;t=10'})},{name:'global',remaining:100},after);
 after.before();after.after({headers:new Headers(),credential:'bootstrap',status:200});
 assert.throws(after.before,/REST_LIMIT/);
 const absent=createBoundedReadRate();absent.before();absent.after({headers:new Headers(full),credential:'bootstrap',status:200});absent.before();
 recordMutationRate({status:200,headers:new Headers()},{name:'global',remaining:100},absent);absent.before();
 assert.throws(()=>recordMutationRate({status:200,headers:new Headers({ratelimit:full.ratelimit})},{name:'global',remaining:100},absent),/REST_POLICY_PARTIAL/);
 // Mutation-only service limits retain the existing mutation reserve of
 // one; do not import them as a global GET reserve. The observed global
 // sample is still consumed, and a service-only response is not a new
 // global measurement.
 const serviceHeaders={'ratelimit':'"global";r=100;t=10, "version";r=9;t=10','ratelimit-policy':'"global";q=1200;w=300, "version";q=10;w=60'};
 const service=createBoundedReadRate();service.before();service.after({headers:new Headers(full),credential:'bootstrap',status:200});service.before();
 recordMutationRate({status:201,headers:new Headers(serviceHeaders)},{name:'global',remaining:100},service);
 service.before();service.after({headers:new Headers(),credential:'bootstrap',status:200});
 const serviceOnly=createBoundedReadRate();serviceOnly.before();serviceOnly.after({headers:new Headers({...full,ratelimit:'"global";r=72;t=10'}),credential:'bootstrap',status:200});serviceOnly.before();
 recordMutationRate({status:201,headers:new Headers({'ratelimit':'"version";r=9;t=10','ratelimit-policy':'"version";q=10;w=60'})},{name:'global',remaining:72},serviceOnly);
 serviceOnly.before();assert.throws(serviceOnly.before,/REST_LIMIT/);
 assert.throws(()=>recordMutationRate({status:201,headers:new Headers({...serviceHeaders,ratelimit:'"global";r=100;t=10, "version";r=0;t=10'})},{name:'global',remaining:100},service),/REST_POLICY_RESERVE/);
 const cap=createBoundedReadRate();for(let i=0;i<120;i++)cap.before();assert.throws(cap.before,/REST_SCOPE/);
 const noMutationProof=scenario([result({}),result({})]);await assert.rejects(noMutationProof.fresh,/RATE_HEADER_MISSING/);
 console.log('APAC bounded read-only metadata/known reserve/cap and strict mutation rate gate PASS');
 console.log('APAC fixed 66-statement parity, zero writes and one missing-header GET recovery PASS');
 console.log('APAC title fixed permit, clean source pin and bounded stage diagnostics PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
