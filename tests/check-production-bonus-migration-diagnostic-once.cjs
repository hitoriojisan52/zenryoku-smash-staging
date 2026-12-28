'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const {MAX_READ}=require('../scripts/stage-bonus-migration-diagnostic-once.cjs');
const p=require('../scripts/production-bonus-migration-diagnostic-once.cjs'),{guardedSql,classify}=p;
(async()=>{
 const d=new DatabaseSync(':memory:');d.exec('PRAGMA foreign_keys=ON');
 for(const file of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/app-native/schedule-confirm-guards-candidate.sql','d1-staging/app-native/my-smash-candidate.sql','d1-staging/app-native/developer-candidate.sql','d1-staging/app-native/my-smash-publication-candidate.sql','d1-staging/app-native/my-smash-store-candidate.sql','d1-staging/app-native/my-smash-image-candidate.sql','d1-staging/app-native/my-smash-managed-card-candidate.sql'])d.exec(fs.readFileSync(path.resolve(__dirname,'..',file),'utf8'));
 const now=new Date('2026-12-27T12:00:00.000Z'),at=now.toISOString(),sub='U'+'a'.repeat(32);
 d.exec("CREATE TABLE zs_app_business_production_guard(marker,auth_only); INSERT INTO zs_app_business_production_guard VALUES('ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1',1); UPDATE app_smash_ticket_program SET state='active'; UPDATE app_smash_program_epoch SET activated_at='2026-12-01T00:00:00.000Z'; UPDATE app_smash_publication SET scope='all'; INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,status,version) VALUES('OPEN','2025-01-01','opening',0,'opening','confirmed',1); INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,opening_row_id,generation,operation_id,updated_at) VALUES('app','ready','M-A','OPEN',2,'OP-SYN-opening','2025-01-01T00:00:00Z')");
 const add=(id,ch,admin=0)=>{d.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,?,?,1,?)").run(id,'secret-name-'+id,'U'+(ch.length===1?ch.repeat(32):ch.padStart(32,'0')),admin);d.prepare("INSERT INTO app_smash_profiles VALUES(?,'accepted',1,0,'secret-card','S01',1)").run(id);d.prepare("INSERT INTO app_smash_eligibility_events VALUES(?,1,'2026-12-01T00:00:00.000Z',1)").run(id);};
 add('M-A','a',1);add('M-B','b');add('M-C','c');add('M-D','d');add('M-E','e');
 d.prepare("INSERT INTO app_developer_accounts VALUES('M-A',?,1,1)").run('a'.repeat(64));
 const db={prepare(s){const bind=(...v)=>({s,v,first:async()=>d.prepare(s).get(...v)||null});return {...bind(),bind};},async batch(ss){d.exec('BEGIN IMMEDIATE');try{const rows=ss.map(({s,v})=>{const st=d.prepare(s);return {success:true,results:st.columns().length?st.all(...v):(st.run(...v),[])};});d.exec('COMMIT');return rows;}catch(e){d.exec('ROLLBACK');throw e;}}};
 const {settleMySmashRewards,previewPracticeBonusMigration}=await import('../d1-staging/app-native/my-smash-rewards.mjs');
 const make=(day,id)=>{
  const date='2026-12-'+String(day).padStart(2,'0'),pid='PR-SYN-'+day,op='OP-'+pid;
  if(!d.prepare('SELECT 1 FROM practices WHERE practice_id=?').get(pid)){
   d.prepare("INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,enabled,version) VALUES(?,?,'架空','09:00','11:00',2,0,0)").run(pid,date);
   d.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,practice_id,status,version,publish_operation_id) VALUES(?,?,?,0,'practice',?,'open',1,?)").run('P-'+pid,date,'fixture',pid,op);
   d.prepare("UPDATE practices SET enabled=1,version=1,confirm_operation_id=? WHERE practice_id=?").run(op,pid);
   d.prepare("UPDATE ledger_rows SET status='confirmed' WHERE practice_id=?").run(pid);
   d.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'ledger.change','M-A',?,?,?)").run('CONF-'+pid,at,'P-'+pid,JSON.stringify({response:{action:'confirm',version:1}}));
  }
  d.prepare("INSERT INTO attendances(practice_id,participant_id,display_name,category,attending,registered_by_member_id) VALUES(?,?,'架空','member',1,?)").run(pid,id,id);
  d.prepare("INSERT INTO payments(practice_id,participant_id,completed) VALUES(?,?,1)").run(pid,id);
 };
 for(const [id,ch,n] of [['M-A','a',8],['M-B','b',5],['M-C','c',3],['M-D','d',0],['M-E','e',3]]){
  for(let i=1;i<=n;i++)make(i,id);
  await settleMySmashRewards({db,session:{source:'liff',memberBinding:id,sub:'U'+ch.repeat(32)},body:{},now});
 }
 d.exec("UPDATE app_smash_profiles SET owner_enabled=0 WHERE member_id='M-C'; INSERT INTO app_smash_eligibility_events VALUES('M-C',2,'2026-12-27T12:00:00.000Z',0)");
 const sql=guardedSql();
 const historical=require('../scripts/stage-bonus-migration-diagnostic-once.cjs');
 const priorSql=historical.guardedSql().replace("(SELECT COUNT(*) FROM zs_app_business_stage_guard WHERE marker='ZS_APP_NATIVE_BUSINESS_STAGE_20261124' AND auth_only=1)=1 AND NOT EXISTS(SELECT 1 FROM pragma_table_list('zs_app_native_integration_guard') WHERE schema='main')","(SELECT COUNT(*) FROM zs_app_business_production_guard WHERE marker='ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1' AND auth_only=1)=1 AND NOT EXISTS(SELECT 1 FROM sqlite_master WHERE name IN ('zs_app_native_integration_guard','zs_app_business_stage_guard'))");
 const snapshot=()=>{const before=d.prepare(priorSql).get(at),row=d.prepare(sql).get(at);assert.deepEqual(Object.fromEntries(Object.keys(before).map(k=>[k,row[k]])),{...before});return row;};
 const row=snapshot(),count=classify(row);
 assert.deepEqual(count,{ready:1,eligible:4,excluded:1,inactiveHistory:0,blocked:0,pending:2,zero:2,eligibleBlocked:0,excludedResidual:1,tickets:6,maxDelta:3,practiceNetInvalid:0,bonusNetInvalid:0,oldBonusMismatch:0,rewardDiff:0,rewardUnknown:0,receiptMissing:0,receiptDuplicate:0,proofOther:0,reasonUnion:0,reasonOverlap:0,reasonMismatch:0});
 const preview=await previewPracticeBonusMigration({db,session:{source:'liff',memberBinding:'M-A',sub},now});
 assert.equal(preview.members.length,count.eligible);assert.equal(preview.members.filter(x=>x.state==='pending').length,count.pending);assert.equal(preview.members.filter(x=>x.state==='pending').reduce((a,x)=>a+x.delta,0),count.tickets);
 assert(!JSON.stringify(count).includes('M-')&&!JSON.stringify(count).includes('secret'));
 const tamper=(fn,check)=>{d.exec('SAVEPOINT t');try{fn();check();}finally{d.exec('ROLLBACK TO t; RELEASE t');}};
 // Missing/duplicate canonical source proof, unsettled source, invalid old
 // net and excluded corruption cannot be read as an executable candidate.
 tamper(()=>d.exec("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) SELECT 'DUP-1',operation,actor_member_id,timestamp_raw,target_id,result_json FROM operation_audit WHERE operation_id='CONF-PR-SYN-1'"),()=>{const r=classify(snapshot());assert.equal(r.eligibleBlocked,3);assert.equal(r.receiptDuplicate,3);assert.equal(r.receiptMissing,0);assert.equal(r.reasonUnion,3);assert.equal(r.reasonOverlap,0);});
 tamper(()=>d.exec("DELETE FROM operation_audit WHERE operation_id='CONF-PR-SYN-1'"),()=>{const r=classify(snapshot());assert.equal(r.receiptMissing,3);assert.equal(r.receiptDuplicate,0);assert.equal(r.reasonUnion,3);});
 tamper(()=>d.exec("UPDATE payments SET completed=0 WHERE participant_id='M-A' AND practice_id='PR-SYN-1'"),()=>{const r=classify(snapshot());assert.equal(r.eligibleBlocked,1);assert.equal(r.rewardDiff,1);assert.equal(r.reasonUnion,1);});
 tamper(()=>d.prepare("INSERT INTO app_smash_ticket_journal VALUES('CORRUPT','M-C','practice_adjust','PR-SYN-1',1,?)").run(at),()=>{const r=classify(snapshot());assert.equal(r.blocked,1);assert.equal(r.excludedResidual,0);assert.equal(r.practiceNetInvalid,1);assert.equal(r.reasonUnion,1);});
 tamper(()=>d.exec("DELETE FROM operation_audit WHERE operation_id='CONF-PR-SYN-1'; UPDATE payments SET completed=0 WHERE participant_id='M-A' AND practice_id='PR-SYN-1'"),()=>{const r=classify(snapshot());assert.equal(r.receiptMissing,3);assert.equal(r.rewardDiff,1);assert.equal(r.reasonOverlap,1);assert.equal(r.reasonUnion,3);});
 tamper(()=>d.prepare("INSERT INTO app_smash_ticket_journal VALUES('UNKNOWN','M-D','practice','PR-NONEXISTENT',3,?)").run(at),()=>{const r=classify(snapshot());assert.equal(r.rewardUnknown,1);assert.equal(r.reasonUnion,1);});
 tamper(()=>d.prepare("INSERT INTO app_smash_ticket_journal VALUES('BADBONUS','M-D','practice_bonus','SMASH-PRACTICE-BONUS',3,?)").run(at),()=>{const r=classify(snapshot());assert.equal(r.bonusNetInvalid,1);assert.equal(r.oldBonusMismatch,1);assert.equal(r.rewardDiff,1);assert.equal(r.reasonUnion,1);assert.equal(r.reasonOverlap,1);});
 tamper(()=>d.exec("CREATE TABLE zs_app_native_integration_guard(marker)"),()=>assert.throws(()=>classify(snapshot()),/SCOPE_OR_BOUNDS/));
 tamper(()=>d.exec("CREATE TABLE zs_app_business_stage_guard(marker,auth_only)"),()=>assert.throws(()=>classify(snapshot()),/SCOPE_OR_BOUNDS/));
 tamper(()=>d.exec("UPDATE zs_app_business_production_guard SET marker='WRONG'"),()=>assert.throws(()=>classify(snapshot()),/SCOPE_OR_BOUNDS/));
 tamper(()=>d.exec("UPDATE app_smash_ticket_program SET state='retired'"),()=>assert.throws(()=>classify(snapshot()),/SCOPE_OR_BOUNDS/));
 tamper(()=>{for(let i=0;i<96;i++)add('SYN-'+i.toString().padStart(3,'0'),(i+100).toString(16).padStart(4,'0'));},()=>{const t=performance.now();assert.equal(classify(snapshot()).eligible,100);console.log('Fictional 100-member read-only diagnostic SQLite ms='+Math.round(performance.now()-t));add('SYN-OVER','0fff');assert.throws(()=>classify(snapshot()),/SCOPE_OR_BOUNDS/);});
 assert.throws(()=>classify({...row,private:'secret'}),/REASON_SHAPE/);assert.throws(()=>classify({...row,receiptMissing:1}),/REASON_COUNTS/);assert.throws(()=>classify({...row,reasonMismatch:1}),/REASON_COUNTS/);assert.throws(()=>classify({...row,pending:99}),/COUNTS/);
 const recovery=require('../scripts/production-practice-reward-recovery-candidate.cjs'),previewSql=recovery.previewSql(),previewRow=recovery.classifyPreview({...d.prepare(previewSql).get(at)});
 d.close();
 const {targetCommitment}=require('../scripts/app-native-production-initialization-execution.cjs'),{versionHash}=require('../scripts/app-native-production-version-reset.cjs'),{deploymentCommitment}=require('../scripts/app-native-production-initialization-package.cjs'),{pins:apac}=require('../scripts/app-native-production-release-surface.cjs'),{spec}=require('../scripts/app-native-production-target.cjs');
 const rev='a'.repeat(40),account='b'.repeat(32),worker='c'.repeat(32),vid='00000000-0000-0000-0000-000000000001',did='00000000-0000-0000-0000-000000000002',clock=()=>now.getTime(),created=new Date(clock()-1000).toISOString(),earlier=new Date(clock()-3000).toISOString(),permitId=999,runId=998,workflowId=997,runNumber=4;
 const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:p.REPO,GITHUB_REPOSITORY_ID:String(p.REPO_ID),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'diagnose',GITHUB_ACTOR:p.OWNER,GITHUB_ACTOR_ID:String(p.OWNER_ID),GITHUB_WORKFLOW_REF:p.REPO+'/'+p.WORKFLOW+'@refs/heads/main',GITHUB_WORKFLOW_SHA:rev,GITHUB_SHA:rev,GITHUB_RUN_ID:String(runId),GITHUB_RUN_NUMBER:String(runNumber),ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ACCOUNT_ID:account,ZS_APP_PROD_BOOTSTRAP_TOKEN:'d'.repeat(32),ZS_APP_PROD_ZONE_READ_TOKEN:'z'.repeat(32),ZS_APP_PROD_ANALYTICS_TOKEN:'q'.repeat(32)};
 const event={repository:{id:p.REPO_ID,full_name:p.REPO},sender:{id:p.OWNER_ID,login:p.OWNER},inputs:{expected_sha:rev,permit_record:String(permitId)},ref:'main'};
 const comment=(id,body,at)=>({id,issue_url:'https://api.github.com/repos/'+p.REPO+'/issues/1267',author_association:'OWNER',user:{id:p.OWNER_ID,login:p.OWNER,type:'User'},created_at:at,updated_at:at,body});
 const identity={repository:{id:p.REPO_ID},head_repository:{id:p.REPO_ID},actor:{id:p.OWNER_ID},triggering_actor:{id:p.OWNER_ID},head_branch:'main',event:'workflow_dispatch',run_attempt:1};
 const permit=p.permitFor(rev,workflowId,runNumber,new Date(clock()+1800000).toISOString());
 const fixtures={};
 fixtures['/actions/workflows/'+p.WORKFLOW.split('/').at(-1)]={id:workflowId,path:p.WORKFLOW,state:'active'};
 fixtures['/actions/runs/'+p.SOURCE_RUN]={...identity,id:p.SOURCE_RUN,workflow_id:442113753,run_number:83,head_sha:p.SOURCE_REV,status:'completed',conclusion:'success',updated_at:new Date(clock()-4000).toISOString()};
 fixtures['/issues/comments/'+p.APPROVAL]=comment(p.APPROVAL,'原因分類診断・独立レビュー1回・条件付き統合と単回読取を承認',earlier);
 fixtures['/issues/comments/'+permitId]=comment(permitId,JSON.stringify(permit),created);
 fixtures['/actions/runs/'+runId]={...identity,id:runId,workflow_id:workflowId,run_number:runNumber,head_sha:rev,path:p.WORKFLOW,status:'in_progress',conclusion:null,created_at:at};
 const get=async k=>structuredClone(fixtures[k]),authInput={env,event,get,proveMain:()=>true,clock};
 const auth=await p.authorization(authInput);assert(auth.claim());assert.throws(()=>auth.claim(),/AUTH_CONSUMED/);assert(await auth.refresh());
 for(const patch of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_ACTOR_ID:'1'},{GITHUB_JOB:'other'},{ZS_APP_PROD_FREE_CONFIRMED:'false'}])await assert.rejects(p.authorization({...authInput,env:{...env,...patch}}),/AUTH/);
 for(const [key,patch] of [['/issues/comments/'+permitId,{updated_at:at}],['/actions/runs/'+runId,{triggering_actor:{id:1}}],['/actions/runs/'+runId,{run_number:runNumber+1}],['/actions/runs/'+p.SOURCE_RUN,{conclusion:'failure'}]]){const old=fixtures[key];fixtures[key]={...old,...patch};await assert.rejects(p.authorization(authInput));fixtures[key]=old}
 await assert.rejects(p.authorization({...authInput,proveMain:()=>false}),/MAIN_CHANGED/);
 const originalPermit=fixtures['/issues/comments/'+permitId].body;fixtures['/issues/comments/'+permitId].body=JSON.stringify({...permit,kind:'zs-prod-bonus-diagnosis-permit-v1',approvalRecord:8127112972});await assert.rejects(p.authorization(authInput),/PERMIT_SCOPE/);fixtures['/issues/comments/'+permitId].body=originalPermit;
 // Use actual production package binding generation (fictional input)
 // instead of the incomplete hand-built six-field version response.
 const {publicBindingPlan}=require('../scripts/app-native-production-normal-package.cjs');
 const fakeTarget={revision:p.SOURCE_REV,accountId:account,databaseId:apac.database,origin:spec.origin,loginChannelId:'9000000001',messagingChannelId:'9000000002',fullLiffId:'9000000001-AbCd1234',receiptDeploymentId:'fictional-production-gas-deployment',receiptFolderId:'fictional-production-folder',protected:{accountIds:['c'.repeat(32)],databaseIds:[apac.sourceDb],origins:['https://fictional-stage.invalid'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:['2012771887-50YzlwL5'],receiptDeploymentIds:['fictional-protected-gas-deployment'],receiptFolderIds:['fictional-protected-folder']}};
 const bindings=publicBindingPlan(fakeTarget,{lastAccessSchemaVerified:true}).bindings.map(b=>b.name==='ZS_APP_PRODUCTION_RELEASE_ENABLED'?{...b,text:'true'}:b).concat({name:'APP_NATIVE_PRACTICE_REWARDS_FROM',type:'plain_text',text:'2026-12-27T11:00:00.000Z'});
 const version={id:vid,number:30,resources:{bindings}},deployments={success:true,result:{deployments:[{id:did,strategy:'percentage',versions:[{version_id:vid,percentage:100}],created_on:earlier}]}};
 const legacy=bindings.filter(b=>b.name.startsWith('ZS_APP_STAGE_'));
 assert.deepEqual(legacy.map(b=>b.name).sort(),['ZS_APP_STAGE_MEMBER_ENABLED','ZS_APP_STAGE_DELETE_ENABLED','ZS_APP_STAGE_GUEST_ENABLED','ZS_APP_STAGE_RECEIPT_ENABLED'].sort());
 const expected={targetHash:targetCommitment({accountId:account,workerId:worker,databaseId:apac.sourceDb}),versionHash:versionHash(vid),deploymentHash:deploymentCommitment(did)};
 p.verifyVersion(version,vid);assert.equal(p.verifyActive(deployments,expected),vid);assert.throws(()=>p.verifyActive(deployments),/ACTIVE_DEPLOYMENT/);assert.throws(()=>p.verifyVersion({...version,resources:{bindings:bindings.map(x=>x.name==='APP_NATIVE_BFF_DB'?{...x,id:apac.sourceDb}:x)}},vid),/ACTIVE_VERSION_BINDINGS/);
 const withDb=db=>({...version,resources:{bindings:[db,...bindings.slice(1)]}});
 for(const db of [{name:'APP_NATIVE_BFF_DB',type:'d1',database_id:apac.database},{name:'APP_NATIVE_BFF_DB',type:'d1',id:apac.database,database_id:apac.database}])p.verifyVersion(withDb(db),vid);
 for(const db of [{name:'APP_NATIVE_BFF_DB',type:'d1',database_id:apac.sourceDb},{name:'APP_NATIVE_BFF_DB',type:'d1',id:apac.database,database_id:apac.sourceDb},{name:'APP_NATIVE_BFF_DB',type:'d1',id:apac.sourceDb,database_id:apac.database},{name:'APP_NATIVE_BFF_DB',type:'d1',id:null,database_id:apac.database},{name:'APP_NATIVE_BFF_DB',type:'plain_text',text:apac.database}])assert.throws(()=>p.verifyVersion(withDb(db),vid),/ACTIVE_VERSION_BINDINGS_DB/);
 for(const extra of [{name:'OTHER_DB',type:'d1',database_id:apac.sourceDb},{name:'APP_NATIVE_DB',type:'plain_text',text:'x'},{name:'ZS_APP_STAGE_GUARD',type:'plain_text',text:'x'},bindings[0]])assert.throws(()=>p.verifyVersion({...version,resources:{bindings:[...bindings,extra]}},vid),/ACTIVE_VERSION_BINDINGS/);
 // Every approved legacy flag is required with exact plain_text true.
 for(const flag of legacy){
  for(const replacement of [null,{...flag,text:'false'},{...flag,text:'https://fictional-stage.invalid'},{...flag,type:'secret_text'}]){
   const modified=bindings.flatMap(b=>b.name===flag.name?(replacement?[replacement]:[]):[b]);
   assert.throws(()=>p.verifyVersion({...version,resources:{bindings:modified}},vid),/ACTIVE_VERSION_BINDINGS_ISOLATION/);
  }
 }
 for(const name of ['ZS_APP_STAGE_AUTH_ONLY','ZS_APP_STAGE_SETUP_ONLY','ZS_APP_STAGE_CRON_ENABLED','ZS_APP_STAGE_ACCOUNT_ID','ZS_APP_NATIVE_SYNTHETIC_ONLY'])assert.throws(()=>p.verifyVersion({...version,resources:{bindings:[...bindings,{name,type:'plain_text',text:'true'}]}},vid),/ACTIVE_VERSION_BINDINGS_ISOLATION/);
 const aliasVersion=withDb({name:'APP_NATIVE_BFF_DB',type:'d1',database_id:apac.database});
 const headers=new Headers({'ratelimit':'"default";r=1000;t=200','ratelimit-policy':'"default";q=1200;w=300'}),json=b=>({ok:true,status:200,redirected:false,headers,json:async()=>({...b,errors:null})}),list=a=>({success:true,result:a,result_info:{page:1,count:a.length,total_count:a.length,total_pages:1}}),calls=[],logs=[];
 let fault='',selects=0,deployReads=0,previewMode=false,executeMode=false,activationMode=false;
 const writer=require('../scripts/production-practice-reward-recovery-execute-once.cjs'),seed='S'.repeat(43);
 const activation=require('../scripts/production-bonus-activate-once.cjs');
 const version31={...version,number:31,resources:{bindings:bindings.map(b=>b.name==='ZS_APP_PRODUCTION_REVISION'?{...b,text:rev}:b)}};
 const validActivationResult=()=>({success:true,result:Array.from({length:13},(_,i)=>{const writes={1:5,3:5,5:1,8:1,10:1};return {success:true,results:Object.hasOwn(writes,i)?[]:[{authorized:1}],meta:{rows_read:3000,rows_written:writes[i]||0}};})});
 const validBatchResult=()=>({success:true,result:[{success:true,results:[{authorized:1}],meta:{rows_read:36000,rows_written:0}},{success:true,results:[],meta:{rows_read:30000,rows_written:88}},{success:true,results:[{authorized:1}],meta:{rows_read:0,rows_written:0}},{success:true,results:[{authorized:1}],meta:{rows_read:36000,rows_written:0}}]});
 const fetcher=async(url,o)=>{
   calls.push({url,method:o.method});
   if(url.endsWith('/graphql')){const body=JSON.parse(o.body);return json(body.query.includes('ProductionWorkerQuota')?{data:{viewer:{accounts:[{workersInvocationsAdaptive:[{sum:{requests:1000}}]}]}}}:{data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:[{dimensions:{date:at.slice(0,10)},sum:{rowsRead:fault==='quota'?3200000:10000,rowsWritten:fault==='writequota'?69900:0}}]}]}}})}
   if(url.endsWith('workers/workers?page=1&per_page=100'))return json(list([{name:spec.worker,id:worker,subdomain:{enabled:true,previews_enabled:false},observability:{enabled:false},logpush:false}]));
   if(url.endsWith('d1/database?page=1&per_page=100'))return json(list([{name:spec.database,uuid:apac.sourceDb},{name:spec.database+'-apac',uuid:apac.database}]));
   if(url.endsWith('/deployments?page=1&per_page=100')){deployReads++;return json(fault==='changed'&&deployReads>1?{success:true,result:{deployments:[]}}:deployments)}
   if(url.endsWith('/versions/'+vid))return json({success:true,result:fault==='binding'?{...version,resources:{bindings:[]}}:fault==='alias'?aliasVersion:fault==='ambiguous'?withDb({name:'APP_NATIVE_BFF_DB',type:'d1',id:apac.database,database_id:apac.sourceDb}):fault==='stageFlag'?{...version,resources:{bindings:[...bindings,{name:'ZS_APP_STAGE_AUTH_ONLY',type:'plain_text',text:'true'}]}}:activationMode&&fault!=='oldVersion'?version31:version});
   if(url.endsWith('/query')){selects++;assert.equal(url,'https://api.cloudflare.com/client/v4/accounts/'+account+'/d1/database/'+apac.database+'/query');assert.equal(o.method,'POST');if(activationMode){assert.deepEqual(JSON.parse(o.body),{batch:activation.executionPlan(at,seed,{permitRecord:permitId,runId})});if(fault==='network')throw Error('secret');const result=validActivationResult();if(fault==='badguard')result.result[12].results[0].authorized=0;if(fault==='badwrite')result.result[3].meta.rows_written=4;if(fault==='readcap')result.result[0].meta.rows_read=activation.MAX_READ+1;if(fault==='writecap')result.result[1].meta.rows_written=activation.MAX_WRITE+1;if(fault==='partial')result.result.pop();return json(result);}if(executeMode){assert.deepEqual(JSON.parse(o.body),{batch:writer.executionPlan(at,seed)});if(fault==='network')throw Error('secret');const result=validBatchResult();if(fault==='badguard')result.result[3].results[0].authorized=0;if(fault==='badwrite')result.result[1].meta.rows_written=21;if(fault==='readcap')result.result[0].meta.rows_read=writer.MAX_READ+1;if(fault==='writecap')result.result[1].meta.rows_written=writer.MAX_WRITE+1;if(fault==='partial')result.result.pop();return json(result);}assert.deepEqual(JSON.parse(o.body),{sql:previewMode?previewSql:sql,params:[at]});if(fault==='network')throw Error('secret');const selectedRow=previewMode?previewRow:row;return json({success:true,result:[{success:true,results:[fault==='badreason'?{...selectedRow,reasonMismatch:1}:selectedRow],meta:{rows_read:fault==='readcap'?MAX_READ+1:100,rows_written:fault==='write'?1:0}}]});}
   throw Error('unexpected endpoint');
 };
 for(const x of ['', 'alias','quota','binding','ambiguous','stageFlag','changed','network','write','readcap','badreason']){
   fault=x;selects=0;deployReads=0;calls.length=0;logs.length=0;
   const auth=await p.authorization(authInput),opts={env,auth,clock,fetcher,report:(n,v)=>logs.push([n,v])};
   if(!x||x==='alias'){const out=await p.runWithPins(opts,expected);assert.equal(out.tickets,6);assert.equal(out.rowsWritten,0);assert.equal(out.mutationAllowed,false);assert.equal(logs.at(-1)[0],'PROD_BONUS_DIAG_RESULT');assert(!JSON.stringify(logs).includes('M-A'));}else{await assert.rejects(p.runWithPins(opts,expected));assert(!logs.some(([n])=>n==='PROD_BONUS_DIAG_RESULT'))}
   assert.equal(selects,['quota','binding','ambiguous','stageFlag','changed'].includes(x)?0:1);
   assert(calls.every(c=>c.method==='GET'||c.method==='POST'&&(c.url.endsWith('/graphql')||c.url.endsWith('/query'))));
 }
 // Preview uses a different fixed workflow and owner permit. Old run scope
 // cannot authorize it, and the read transport has no path to the writer.
 const route=p.PREVIEW_ROUTE,pEnv={...env,GITHUB_WORKFLOW_REF:p.REPO+'/'+route.workflow+'@refs/heads/main'},pAuthInput={...authInput,env:pEnv};
 const oldWorkflow=fixtures['/actions/runs/'+runId],pPermit=p.previewPermitFor(rev,workflowId,runNumber,permit.validUntil);
 fixtures['/actions/workflows/'+route.workflow.split('/').at(-1)]={id:workflowId,path:route.workflow,state:'active'};
 fixtures['/issues/comments/'+route.approval]=comment(route.approval,'限定補正経路の実装・CI・独立レビュー1回を承認する',earlier);
 fixtures['/actions/runs/'+runId]={...oldWorkflow,path:route.workflow};
 await assert.rejects(p.authorizationPreview(pAuthInput),/PERMIT_SCOPE/);
 fixtures['/issues/comments/'+permitId].body=JSON.stringify(pPermit);
 await assert.rejects(p.authorization(pAuthInput),/AUTH/);
 await assert.rejects(p.authorizationPreview({...pAuthInput,env:{...pEnv,GITHUB_RUN_ATTEMPT:'2'}}),/AUTH/);
 previewMode=true;
 for(const faultCase of ['', 'quota','binding','changed','network','write','readcap','badreason']){
  fault=faultCase;selects=0;deployReads=0;calls.length=0;logs.length=0;
  const auth=await p.authorizationPreview(pAuthInput),opts={env:pEnv,auth,clock,fetcher,report:(n,v)=>logs.push([n,v])};
  if(!fault){const out=await p.runPreviewWithPins(opts,expected);assert.equal(out.planValid,1);assert.equal(out.rowsWritten,0);assert.equal(out.mutationAllowed,false);assert.equal(out.futureTickets,previewRow.futureTickets);assert.equal(logs.at(-1)[0],'PROD_REWARD_PREVIEW_RESULT');assert(!JSON.stringify(logs).includes('M-A'));}
  else{await assert.rejects(p.runPreviewWithPins(opts,expected));assert(!logs.some(([n])=>n==='PROD_REWARD_PREVIEW_RESULT'));}
  assert.equal(selects,['quota','binding','changed'].includes(fault)?0:1);
 }
 // Fixed writer: the previous owner read authorization cannot authorize
 // even one write, and a new permit is insufficient without separate actual
 // execution approval explicitly tied to the revision and successful preview.
 const wRoute=p.EXECUTE_ROUTE,wEnv={...env,GITHUB_WORKFLOW_REF:p.REPO+'/'+wRoute.workflow+'@refs/heads/main',ZS_APP_PROD_KEY_SEED:seed},wInput={...authInput,env:wEnv};
 const execId=996,execApproveTime=new Date(clock()-2000).toISOString(),previewRecorded=new Date(clock()-3500).toISOString();
 fixtures['/actions/workflows/'+wRoute.workflow.split('/').at(-1)]={id:workflowId,path:wRoute.workflow,state:'active'};
 fixtures['/actions/runs/'+p.PREVIEW_RUN]={...identity,id:p.PREVIEW_RUN,workflow_id:471099321,run_number:3,head_sha:p.PREVIEW_REV,path:p.PREVIEW_ROUTE.workflow,status:'completed',conclusion:'success',updated_at:new Date(clock()-3800).toISOString()};
 fixtures['/issues/comments/'+p.PREVIEW_RECORD]=comment(p.PREVIEW_RECORD,'run52231800354 normalEntries22 normalAdd64 normalRemove0 bonusAdd0 bonusRemove0 negativeBalanceMembers0 sqlCalls1 rowsRead36219 rowsWritten0 futureMembers5 futureTickets15 futureMax3',previewRecorded);
 fixtures['/issues/comments/'+wRoute.approval]=comment(wRoute.approval,wRoute.approvalText,earlier);
 fixtures['/issues/comments/'+execId]=comment(execId,p.EXECUTION_APPROVAL_TEXT+' previewRun52231800354 revision'+rev,execApproveTime);
 fixtures['/actions/runs/'+runId]={...oldWorkflow,path:wRoute.workflow};
 await assert.rejects(p.authorizationExecute(wInput),/PERMIT_SCOPE/);
 const wPermit=p.executePermitFor(rev,workflowId,runNumber,permit.validUntil,execId);
 fixtures['/issues/comments/'+permitId].body=JSON.stringify(wPermit);
 for(const [key,patch] of [['/issues/comments/'+execId,{body:'missing approval'}],['/issues/comments/'+execId,{body:p.EXECUTION_APPROVAL_TEXT+' previewRun52231800354 revision'+'b'.repeat(40)}],['/issues/comments/'+execId,{updated_at:at}],['/actions/runs/'+p.PREVIEW_RUN,{conclusion:'failure'}],['/issues/comments/'+p.PREVIEW_RECORD,{body:'wrong totals'}],['/issues/comments/'+permitId,{body:JSON.stringify({...wPermit,normalAdd:65})}],['/issues/comments/'+permitId,{body:JSON.stringify({...wPermit,executionApprovalRecord:wRoute.approval})}]]){
   const old=fixtures[key];fixtures[key]={...old,...patch};await assert.rejects(p.authorizationExecute(wInput));fixtures[key]=old;
 }
 await assert.rejects(p.authorizationExecute({...wInput,env:{...wEnv,GITHUB_RUN_ATTEMPT:'2'}}),/AUTH/);
 await assert.rejects(p.runExecuteWithPins({env:wEnv,auth,clock,fetcher},expected),/ROUTE/);
 const noSeed=await p.authorizationExecute(wInput);await assert.rejects(p.runExecuteWithPins({env:{...wEnv,ZS_APP_PROD_KEY_SEED:''},auth:noSeed,clock,fetcher},expected),/EXECUTION_SEED/);
 executeMode=true;
 for(const faultCase of ['', 'quota','writequota','binding','changed','network','badguard','badwrite','readcap','writecap','partial']){
  fault=faultCase;selects=0;deployReads=0;calls.length=0;logs.length=0;
  const a=await p.authorizationExecute(wInput),opts={env:wEnv,auth:a,clock,fetcher,report:(n,v)=>logs.push([n,v])};
  if(!fault){const out=await p.runExecuteWithPins(opts,expected);assert.equal(out.normalAdd,64);assert.equal(out.journalEntries,22);assert.equal(out.rowsWritten,88);assert.equal(out.futureTickets,15);assert.equal(out.batchCalls,1);assert.equal(out.migrationAllowed,false);assert.equal(logs.at(-1)[0],'PROD_REWARD_RECOVERY_RESULT');assert(!JSON.stringify(logs).includes(seed));await assert.rejects(p.runExecuteWithPins(opts,expected));}
  else{await assert.rejects(p.runExecuteWithPins(opts,expected));assert(!logs.some(([n])=>n==='PROD_REWARD_RECOVERY_RESULT'));}
  assert.equal(selects,['quota','writequota','binding','changed'].includes(fault)?0:1);
  assert(calls.every(c=>c.method==='GET'||c.method==='POST'&&(c.url.endsWith('/graphql')||c.url.endsWith('/query'))));
 }
 const ar=p.ACTIVATE_ROUTE,aEnv={...wEnv,GITHUB_WORKFLOW_REF:p.REPO+'/'+ar.workflow+'@refs/heads/main'},aInput={...authInput,env:aEnv};
 const time=(ms)=>new Date(clock()-ms).toISOString(),releaseRun=994,releaseRecord=993;
 const pins={releaseRun,releaseRecord,versionHash:expected.versionHash,deploymentHash:expected.deploymentHash};
 const releaseProof={kind:'zs-prod-bonus-v31-release-proof-v1',releaseRun,revision:rev,activeVersion:31,versionHash:pins.versionHash,deploymentHash:pins.deploymentHash,compatibleRevision:p.COMPAT_REV,compatibleTree:p.COMPAT_TREE};
 const activationApproval={kind:'zs-prod-bonus-v31-activation-approval-v1',approval:p.ACTIVATION_APPROVAL_TEXT,revision:rev,recoveryRun:p.RECOVERY_RUN,releaseRun,releaseRecord,versionHash:pins.versionHash,deploymentHash:pins.deploymentHash,eligible:48,creditedMembers:5,bonusAdd:15,bonusRemove:0,compatibleRevision:p.COMPAT_REV,compatibleTree:p.COMPAT_TREE};
 fixtures['/actions/workflows/'+ar.workflow.split('/').at(-1)]={id:workflowId,path:ar.workflow,state:'active'};
 fixtures['/actions/runs/'+runId]={...oldWorkflow,path:ar.workflow};
 fixtures['/actions/runs/'+p.RECOVERY_RUN]={...identity,id:p.RECOVERY_RUN,workflow_id:471144554,run_number:2,head_sha:p.RECOVERY_REV,path:p.EXECUTE_ROUTE.workflow,status:'completed',conclusion:'success',updated_at:time(3900)};
 fixtures['/issues/comments/'+p.RECOVERY_RECORD]=comment(p.RECOVERY_RECORD,'run52240425960 journalEntries22 normalAdd64 normalRemove0 bonusAdd0 bonusRemove0 negativeBalanceMembers0 postBlocked0 futureMembers5 futureTickets15 futureMax3',time(3800));
 fixtures['/issues/comments/'+ar.approval]=comment(ar.approval,ar.approvalText,time(3700));
 fixtures['/actions/runs/'+releaseRun]={...identity,id:releaseRun,workflow_id:442113753,run_number:84,head_sha:rev,status:'completed',conclusion:'success',created_at:time(3600),updated_at:time(3400)};
 fixtures['/issues/comments/'+releaseRecord]=comment(releaseRecord,JSON.stringify(releaseProof),time(3300));
 fixtures['/issues/comments/'+execId]=comment(execId,JSON.stringify(activationApproval),time(3200));
 await assert.rejects(p.authorizationActivate(aInput),/PERMIT_SCOPE/);
 const aPermit=p.activationPermitFor(rev,workflowId,runNumber,permit.validUntil,execId,pins);
 fixtures['/issues/comments/'+permitId].body=JSON.stringify(aPermit);
 for(const [key,patch] of [['/issues/comments/'+execId,{body:JSON.stringify({...activationApproval,bonusAdd:16})}],['/issues/comments/'+releaseRecord,{body:JSON.stringify({...releaseProof,activeVersion:30})}],['/actions/runs/'+releaseRun,{head_sha:p.SOURCE_REV}],['/actions/runs/'+releaseRun,{conclusion:'failure'}],['/actions/runs/'+p.RECOVERY_RUN,{conclusion:'failure'}],['/issues/comments/'+permitId,{body:JSON.stringify({...aPermit,compatibleTree:'b'.repeat(40)})}],['/issues/comments/'+permitId,{body:JSON.stringify({...aPermit,bonusAdd:16})}],['/issues/comments/'+releaseRecord,{updated_at:at}]]){
 const old=fixtures[key];fixtures[key]={...old,...patch};await assert.rejects(p.authorizationActivate(aInput));fixtures[key]=old;
 }
 executeMode=false;activationMode=true;
 for(const faultCase of ['', 'quota','writequota','binding','oldVersion','changed','network','badguard','badwrite','readcap','writecap','partial']){
 fault=faultCase;selects=0;deployReads=0;calls.length=0;logs.length=0;
 const a=await p.authorizationActivate(aInput),opts={env:aEnv,auth:a,clock,fetcher,report:(n,v)=>logs.push([n,v])};
 if(!fault){const out=await p.runActivateWithPins(opts,expected);assert.equal(out.bonusEvery,3);assert.equal(out.activeVersion,31);assert.equal(out.creditedMembers,5);assert.equal(out.bonusAdd,15);assert.equal(out.batchCalls,1);assert.equal(logs.at(-1)[0],'PROD_BONUS_ACTIVATION_RESULT');assert(!JSON.stringify(logs).includes(seed));await assert.rejects(p.runActivateWithPins(opts,expected));}
 else{await assert.rejects(p.runActivateWithPins(opts,expected));assert(!logs.some(([n])=>n==='PROD_BONUS_ACTIVATION_RESULT'));}
 assert.equal(selects,['quota','writequota','binding','oldVersion','changed'].includes(fault)?0:1);
 assert(calls.every(c=>c.method==='GET'||c.method==='POST'&&(c.url.endsWith('/graphql')||c.url.endsWith('/query'))));
 }
 console.log('PASS separate V31 activation: exact successful V30 recovery/V31 release and immutable owner scope, fixed hashes/compatibility tree, one atomic +15, old-version/failed/changed/replayed/unknown fail closed');
 console.log('PASS fixed positive-only production writer: separate owner approval and permit, preview provenance, route isolation, quotas, exact batch 1, no retry on incomplete result');
 console.log('PASS production fixed one SELECT: fictional SQL parity, environment/identity/permit/target/active V30/quota/rate fence, no identities, no writes and no retry');
})().catch(e=>{console.error(e);process.exitCode=1;});
