'use strict';
// Entirely fictional provider metadata and no network.
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {spec}=require('../scripts/app-native-production-target.cjs'),pkg=require('../scripts/app-native-production-normal-package.cjs'),gate=require('../scripts/app-native-production-normal-deployment.cjs');
const menu=require('../scripts/app-native-production-menu-v4-release-policy.cjs'),ledger=require('../scripts/q29-production-ledger-catalog.cjs').catalogPlan(),locks=require('../scripts/app-native-production-participation-lock-schema.cjs').participationLockPlan(),parking=require('../scripts/app-native-production-parking-schema.cjs').parkingSchemaPlan();
const {targetCommitment}=require('../scripts/app-native-production-initialization-execution.cjs');
const hash=v=>crypto.createHash('sha256').update(v).digest('hex'),canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x,vId=n=>n.toString(16).padStart(8,'0')+'-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const vi=ns=>({success:true,result:ns.map(number=>({id:vId(number),number,urls:[]})),result_info:{page:1,count:ns.length,total_count:ns.length,total_pages:1}}),di=(n,at)=>({id:vId(1000+n),strategy:'percentage',versions:[{version_id:vId(n),percentage:100}],created_on:new Date(at).toISOString()}),deps=d=>({success:true,result:{deployments:d}});
const sourceRevision='a'.repeat(40),revision='b'.repeat(40),workerId='1'.repeat(32),now=Date.parse('2027-01-01T00:00:00.000Z'),activationAt='2026-12-16T15:00:00.000Z',practiceRewardsFrom='2026-12-27T11:00:00.000Z';
const input={revision,accountId:'b'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',origin:spec.origin,loginChannelId:'9000000001',messagingChannelId:'9000000002',fullLiffId:'9000000001-AbCd1234',receiptDeploymentId:'fixture-production-gas-deployment',receiptFolderId:'fixture-production-folder',protected:{accountIds:['c'.repeat(32)],databaseIds:['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],origins:['https://zenryoku-smash-app-native-business-stage.fictional.workers.dev'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:['2012771887-50YzlwL5'],receiptDeploymentIds:['fixture-protected-gas-deployment'],receiptFolderIds:['fixture-protected-folder']}};
const priorInput={...input,revision:sourceRevision},bot='U'+'1'.repeat(32),bots={messagingBotId:bot,linkedBotId:bot},sort=rows=>rows.sort((a,b)=>a.name.localeCompare(b.name)),plain=o=>Object.entries(o).map(([name,text])=>({name,type:'plain_text',text}));
const baseFlags={...Object.fromEntries(pkg.publicBindingPlan(priorInput,{lastAccessSchemaVerified:true}).bindings.filter(b=>b.type==='plain_text').map(b=>[b.name,b.text])),
 ...pkg.initialReleaseConnectionPlan(priorInput,bots).desiredPlain,...pkg.offlineEntryReleaseConnectionPlan(priorInput,bots).entryFlags,...require('../scripts/app-native-production-1121.cjs').proposedBindings(activationAt),
 ZS_APP_PRODUCTION_RELEASE_ENABLED:'true',APP_NATIVE_MY_SMASH_NR_REFRESH_ENABLED:'true',ZS_APP_PRODUCTION_MINIAPP_LINK_ENABLED:'true',APP_NATIVE_PRACTICE_REWARDS_FROM:practiceRewardsFrom};
const bindings=sort([...plain(baseFlags),...pkg.publicBindingPlan(priorInput,{lastAccessSchemaVerified:true}).bindings.filter(b=>b.type!=='plain_text'),...gate.priorSecrets.concat(['APP_NATIVE_RECEIPT_GAS_KEY','APP_NATIVE_MESSAGING_SECRET']).map(name=>({name,type:'secret_text'}))]);
const assets=Object.fromEntries(Array.from({length:100},(_,i)=>['receipt-pdf-6.5.438/web/cmaps/fixture-'+i+'.bcmap',{type:'application/octet-stream',base64:Buffer.from('fixture-'+i).toString('base64')}]));
const code='// '+menu.activeMarker+' '+menu.a48ActiveMarker+' Q29_PRODUCTION_LEDGER_BRIDGE_V1 x-zs-q29-ledger-mode x-zs-q29-source-revision\nexport default {};';
const main=pkg.entry1121ModuleName, pdf=pkg.pdfPlan(assets),oldDigest=hash(code),tag=(digest,b)=>'zs-entry-offline-'+hash(digest+'\n'+pdf.digest+'\n'+hash(JSON.stringify(canonical(b)))).slice(0,40),oldTag=tag(oldDigest,bindings);
const vers=(n,at,text,b,annotation,extra={})=>({id:vId(n),number:n,urls:[],created_on:new Date(at).toISOString(),main_module:main,compatibility_date:'2026-11-24',compatibility_flags:[],cache_options:{enabled:false},annotations:{'workers/tag':annotation},modules:[{name:main,content_type:'application/javascript+module',content_base64:Buffer.from(text).toString('base64')}],assets:{config:pkg.pdfConfig},resources:{bindings:b},...extra});
const old=vers(32,now-1000,code,bindings,oldTag),ns=Array.from({length:31},(_,i)=>32-i),hist=ns.slice(0,-1).map((n,i)=>di(n,now-10000-i*1000));
const schema={success:true,result:[{success:true,results:ledger.after,meta:{rows_read:337,rows_written:0}}],ledgerState:{success:true,result:[{success:true,results:[{revision:2,certified_revision:2,write_open:0}],meta:{rows_read:1,rows_written:0}}]}};
const before={accountId:input.accountId,database:{uuid:input.databaseId,name:spec.database+'-apac'},worker:{id:workerId,name:spec.worker,deployed_on:new Date(now-10000).toISOString(),subdomain:{enabled:true,previews_enabled:false},observability:{enabled:false},logpush:false},subdomain:{enabled:true,previews_enabled:false},domains:[],zones:[],pages:[],scripts:[{id:spec.worker}],schedules:['0-9 3 * * *','0 15 * * *','*/5 * * * *'].map(cron=>({cron})),schema,activeVersion:old,version:old,bindings,settings:{bindings},secrets:bindings.filter(b=>b.type==='secret_text'),versions:vi(ns),deployments:deps(hist),now,doNamespaces:[]};
const pins={entryReleaseTransition:'retain',sourceRevision,priorTagPrefix:'zs-entry-offline-',activeNumber:32,targetHash:targetCommitment({accountId:input.accountId,workerId,databaseId:input.databaseId}),activeVersionHash:hash('zs-prod-version-v1\n'+old.id),activeDeploymentHash:hash('zs-prod-deployment-v1\n'+hist[0].id),packageDigest:oldDigest,assetDigest:pdf.digest,versionCount:31,deploymentCount:30,nrRefreshTransition:'retain',participationLockSchemaDigest:locks.afterDigest,parkingSchemaDigest:parking.afterDigest,miniappLinkTransition:'retain-a48',practiceRewardsTransition:'retain',practiceRewardsFrom};
const candidateCode=code+'\n// EntryTransferCompute entry-transfer-apac-ne-v1 apac-ne',candidateMain='d1-staging/app-native/production-t01.offline-candidate.mjs',pack={main:candidateMain,modules:{[candidateMain]:candidateCode},bytes:Buffer.byteLength(candidateCode),digest:hash(candidateCode),pdf,activationAt,miniappLinkTransition:'retain-a48',releaseAllowed:false,deploymentAllowed:false};
const namespace='2'.repeat(32),inventory=[{id:namespace,script:spec.worker,class:'EntryTransferCompute',use_sqlite:true}];
const retainPriorCode=candidateCode+' // fixture V34 predecessor',retainPriorDigest=hash(retainPriorCode),retainBindings=sort([...bindings,{name:'APP_NATIVE_ENTRY_TRANSFER_COMPUTE',type:'durable_object_namespace',class_name:'EntryTransferCompute',namespace_id:namespace}]),retainPrior=vers(34,now-1000,retainPriorCode,retainBindings,tag(retainPriorDigest,bindings),{migration_tag:'zs-entry-transfer-compute-v1'}),retainDeploy=di(34,now-5000);


const {DatabaseSync}=require('node:sqlite'),capacity=require('../scripts/q29-production-entry-capacity.cjs');
const fixture=()=>{
 const d=new DatabaseSync(':memory:'),c=capacity.planCatalog().before;
 for(const o of c.filter(o=>o.type==='table'))d.exec(o.sql);
 d.exec("INSERT INTO members VALUES('fictional','架空','U0',1,1,'カクウ');INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,status,version) VALUES('opening','2025-01-01','架空',1200,'opening','confirmed',0);INSERT INTO app_setup_state VALUES('app','ready','fictional','opening',2,'fixture-setup','2025-01-01');INSERT INTO zs_app_business_production_guard VALUES('ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1',1);INSERT INTO app_native_ledger_integrity VALUES(1,0,0,0);INSERT INTO app_entry_menu_sync(singleton_key,generation,desired) VALUES('entry',1,0);INSERT INTO app_entry_tournaments(tournament_id,name,event_date,venue) VALUES('cup','架空大会','2027-06-01','架空会場')");
 const file=Buffer.from('fictional PDF payload'),h=crypto.createHash('sha256').update(file).digest('hex');
 d.prepare('INSERT INTO app_entry_document_operations VALUES(?,?,?,?,?)').run('fixture','fictional','a'.repeat(64),JSON.stringify({_entryWriteVersion:2}),'2026-12-30T01:00:00Z');d.prepare('INSERT INTO app_entry_guidance_originals VALUES(?,?,?,?,?,?)').run('cup',1,'fixture',h,file.toString('base64'),file.length);
 for(const type of ['index','view','trigger'])for(const o of c.filter(o=>o.type===type))d.exec(o.sql);
 d.exec('PRAGMA foreign_keys=ON');
 let failAt;
 function execute(plan){d.exec('SAVEPOINT f');try{const result=plan.map(p=>{if(failAt&&p.sql.includes(failAt))throw Error('fixture reject');const stmt=d.prepare(p.sql);return stmt.columns().length?stmt.all(...p.params):(stmt.run(...p.params),[]);});d.exec('RELEASE f');return result;}catch(e){d.exec('ROLLBACK TO f; RELEASE f');throw e;}}
 return {d,execute,read:async plan=>execute(plan),fail:s=>failAt=s};
};

// The actual connected entrypoint is compiled from the checked source with
// ONLY its environment-specific immutable pins substituted to fictional IDs.
// All auth/phase/ordinary upload/activation/namespace/SQL/REST gates execute.
const fs=require('node:fs'),Module=require('node:module'),cp=require('node:child_process');
const sr='c'.repeat(40),repo='hitoriojisan52/zenryoku-smash-staging',owner=repo.split('/')[0],ownerId=357278270,rid=1459765623,workflow='.github/workflows/app-native-production-normal-closed.yml',runId=900001,runNumber=99,permitId=900002,approvalId=900003,prod='d'.repeat(40),name='app-native-business-production',user={id:ownerId,login:owner,type:'User'},sourceDb='bbbbbbbb-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const reset=require('../scripts/app-native-production-version-reset.cjs'),meta=require('../scripts/app-native-production-metadata.cjs'),receipt=require('../scripts/app-native-production-receipt-connect.cjs'),measured=require('../scripts/app-native-production-measured-quota.cjs'),release=require('../scripts/app-native-production-release-surface.cjs'),apac=require('../scripts/app-native-production-apac-migration.cjs');
const prodTarget=targetCommitment({accountId:input.accountId,workerId,databaseId:sourceDb});
reset.targetHash=prodTarget;release.pins={...release.pins,sourceDb,database:input.databaseId};
const workerList='workers/workers?page=1&per_page=100',dbList='d1/database?page=1&per_page=100',sp='workers/scripts/'+spec.worker,wp='workers/workers/'+workerId,prefix='https://api.cloudflare.com/client/v4/accounts/'+input.accountId+'/',token='fictional-production-bootstrap-token',zoneToken='fictional-production-zone-token',analytics='fictional-production-analytics-token';
const databases=[{name:spec.database,uuid:sourceDb},{name:spec.database+'-apac',uuid:input.databaseId}];
apac.verifyDatabases=b=>assert.deepEqual(b.result,databases)===undefined;
meta.supplyVersionInputs=async({fetcher,verifyPreparation})=>{await verifyPreparation();for(const p of [workerList,dbList,wp])await fetcher(prefix+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token}});return {privateTarget:{...input,revision:sr,databaseId:sourceDb},expectedTarget:{accountId:input.accountId,databaseId:sourceDb,workerId},receiptMetadataVerified:true,receiptHistoryVerified:true,lineConsoleEvidenceVerified:true,receiptLiveProbePerformed:false,lineAuthenticationVerified:false};};
receipt.verifyNormalReceiptCompatibility=async()=>true;
let tick=now,drift=false,builds=0;
measured.collectQuota=async()=>{const observedAt=new Date(tick).toISOString(),day=observedAt.slice(0,10);return {d1:{observedAt,day,rowsRead:200,rowsWritten:10,withinReserve:true},worker:{observedAt,day,requests:10,withinReserve:true}};};
const original=cp.execFileSync;cp.execFileSync=(cmd,args)=>{if(cmd==='git')return '';if(cmd===process.execPath){builds++;if(drift&&builds===2){const next=candidateCode+' // drift';return JSON.stringify({...pack,modules:{[candidateMain]:next},digest:hash(next),bytes:Buffer.byteLength(next)});}return JSON.stringify(pack);}throw Error('fixture unexpected command');};
const execPath=require.resolve('../scripts/app-native-production-normal-execution.cjs'),src=fs.readFileSync(execPath,'utf8'),start=src.indexOf('const t01Fixed=Object.freeze({'),end=src.indexOf('});',start)+3;
let block=src.slice(start,end);
for(const [key,value] of Object.entries({applicationRevision:revision,priorRevision:sourceRevision,priorVersionHash:pins.activeVersionHash,priorDeploymentHash:pins.activeDeploymentHash}))block=block.replace(new RegExp(key+":'[a-f0-9]{40,64}'"),key+':'+JSON.stringify(value));
const retainFixtureFixed={...require(execPath).t01RetainFixed,applicationRevision:revision,priorRevision:sourceRevision,priorVersionHash:reset.versionHash(retainPrior.id),priorDeploymentHash:hash('zs-prod-deployment-v1\n'+retainDeploy.id),priorPackageDigest:retainPriorDigest,assetDigest:pdf.digest,t01NamespaceHash:hash(namespace),previousProductionRevision:prod,activationAt,practiceRewardsFrom};
const compiled=new Module(execPath,module);compiled.filename=execPath;compiled.paths=module.paths;compiled._compile((src.slice(0,start)+block+src.slice(end)).replace(/const t01RetainFixed=Object.freeze\(\{[\s\S]*?\}\);/,'const t01RetainFixed=Object.freeze('+JSON.stringify(retainFixtureFixed)+');').replace(/const t01DirectAbsenceFixed=Object.freeze\(.*?\);/,'const t01DirectAbsenceFixed=Object.freeze('+JSON.stringify({sourceExecutionRevision:sr,absenceRunId:900020,absenceJobId:900021,absenceExecutionRevision:sr,absenceRunNumber:98,directRunNumber:99})+');')+'\nmodule.exports.fixtureReadback=options=>runAuthorizedPublicCandidate(options,false,"inspect");module.exports.fixtureGrants=t01Authorizations;',execPath);const m=compiled.exports;
const scope={...m.t01Fixed,revision:sr,workflowId:442113753,runNumber,targetHash:prodTarget,priorPackageDigest:oldDigest,assetDigest:pdf.digest,previousProductionRevision:prod,participationLockSchemaDigest:locks.afterDigest,parkingSchemaDigest:parking.afterDigest};
const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(rid),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'deploy_closed',GITHUB_ACTOR_ID:String(ownerId),GITHUB_ACTOR:owner,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_WORKFLOW_SHA:sr,GITHUB_SHA:sr,GITHUB_RUN_ID:String(runId),GITHUB_RUN_NUMBER:String(runNumber),ZS_APP_PROD_EXPECTED_SHA:sr,ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true',GITHUB_TOKEN:'fixture-token-not-a-real-secret',ZS_APP_PROD_ACCOUNT_ID:input.accountId,ZS_APP_PROD_BOOTSTRAP_TOKEN:token,ZS_APP_PROD_ZONE_READ_TOKEN:zoneToken,ZS_APP_PROD_ANALYTICS_TOKEN:analytics,ZS_OFFLINE_RUNTIME_DIR:'/fixture-runtime',ZS_RECEIPT_PDF_DIST:'/fixture-pdf'};
const event={repository:{id:rid},sender:user,ref:'main',inputs:{v14_match_operation:'t01_upgrade',expected_sha:sr,permit_record:String(permitId)}};
const time=n=>new Date(now-n).toISOString(),record=(number,issue,body,ago)=>({id:number,issue_url:'https://api.github.com/repos/'+repo+'/issues/'+issue,author_association:'OWNER',user,created_at:time(ago),updated_at:time(ago),body}),jobs=['offline','deploy_closed','deploy_production_candidate','prepare_line_menu','migrate_apac','reserve_initial_developer','publish_initial_surface'];
function github(inspection=null){
 const direct={operation:'register-direct-activate-install',registrationDirect:true,sourceRunId:53078321422,sourceJobId:164362861286,sourceExecutionRevision:sr,absenceRunId:900020,absenceJobId:900021,absenceExecutionRevision:sr};
 const actualScope=inspection?{...scope,operation:'readback-only',sourceRunId:900010,sourceJobId:900011,sourceExecutionRevision:sr}:{...scope,...direct},kind=inspection?'zs-prod-t01-inspect':'zs-prod-t01-upgrade';
 const routes=new Map([
 ['/issues/comments/'+permitId,record(permitId,517,JSON.stringify({kind:kind+'-permit-v1',...actualScope,approvalRecord:approvalId,validUntil:time(-600000)}),20000)],
 ['/issues/comments/'+approvalId,record(approvalId,517,JSON.stringify({kind:kind+'-approval-v1',...actualScope}),30000)],
 ['/actions/runs/'+runId,{id:runId,workflow_id:442113753,run_number:runNumber,run_attempt:1,head_sha:sr,head_branch:'main',event:'workflow_dispatch',path:workflow,status:'in_progress',conclusion:null,actor:user,triggering_actor:user,repository:{id:rid,full_name:repo},head_repository:{id:rid},created_at:time(10000)}],
 ['/branches/production',{commit:{sha:prod},protected:true}],
 ['/environments/'+name,{name,id:9,can_admins_bypass:false,deployment_branch_policy:{protected_branches:false,custom_branch_policies:true},protection_rules:[{type:'branch_policy'},{type:'required_reviewers',prevent_self_review:false,reviewers:[{type:'User',reviewer:user}]}]}],
 ['/environments/'+name+'/deployment-branch-policies',{total_count:2,branch_policies:['main','production'].map(name=>({type:'branch',name}))}],
 ['/actions/runs/'+runId+'/approvals',[{state:'approved',user,environments:[{id:9,name}]}]],
 ['/actions/runs/'+runId+'/jobs?per_page=100',{total_count:jobs.length,jobs:jobs.map(name=>({name,run_id:runId,run_attempt:1,head_sha:sr,status:name==='deploy_closed'?'in_progress':'completed',conclusion:name==='deploy_closed'?null:name==='offline'?'success':'skipped'}))}],
 ['/compare/'+scope.applicationRevision+'...'+sr,{status:'ahead',behind_by:0,ahead_by:2,base_commit:{sha:scope.applicationRevision},merge_base_commit:{sha:scope.applicationRevision},files:[{"filename":".github/workflows/app-native-production-normal-closed.yml","status":"modified"},{"filename":".github/workflows/app-native-production-normal-offline.yml","status":"modified"},{"filename":"d1-staging/app-native/production-entry-transfer-compute.mjs","status":"added"},{"filename":"docs/ACTIVE_TASK.md","status":"modified"},{"filename":"scripts/app-native-production-normal-deployment.cjs","status":"modified"},{"filename":"scripts/app-native-production-normal-execution.cjs","status":"modified"},{"filename":"scripts/app-native-production-normal-package.cjs","status":"modified"},{"filename":"scripts/app-native-production-version-reset.cjs","status":"modified"},{"filename":"scripts/production-t01-catalog.cjs","status":"added"},{"filename":"scripts/production-t01-do-transition.cjs","status":"added"},{"filename":"scripts/production-t01-install.cjs","status":"added"},{"filename":"scripts/production-t01-recovery.cjs","status":"added"},{"filename":"scripts/production-t01-render-transfer.cjs","status":"added"},{"filename":"scripts/q29-production-entry-capacity.cjs","status":"added"},{"filename":"scripts/q29-stage-entry-capacity.cjs","status":"modified"},{"filename":"tests/check-production-entry-transfer-compute.mjs","status":"added"},{"filename":"tests/check-production-t01-capacity.cjs","status":"added"},{"filename":"tests/check-production-t01-connected.cjs","status":"added"},{"filename":"tests/check-production-t01-do-transition.cjs","status":"added"},{"filename":"tests/check-production-t01-gate.cjs","status":"added"},{"filename":"tests/check-production-t01-install.cjs","status":"added"},{"filename":"tests/check-production-t01-live-mock.cjs","status":"added"},{"filename":"tests/check-production-t01-recovery.cjs","status":"added"},{"filename":"tests/check-production-t01-workerd.cjs","status":"added"},{"filename":"tests/check-production-v14-match-workflow.cjs","status":"modified"}]}],
 ['/actions/runs/'+scope.stageRunId,{id:scope.stageRunId,head_sha:scope.applicationRevision,status:'completed',conclusion:'success',run_attempt:1,repository:{id:rid},updated_at:time(40000)}],
 ['/actions/jobs/'+scope.stageJobId,{id:scope.stageJobId,run_id:scope.stageRunId,head_sha:scope.applicationRevision,status:'completed',conclusion:'success'}],
 ...[scope.acceptanceRecord,scope.stageEvidenceRecord,scope.stageDeviceRecord].map(n=>['/issues/comments/'+n,record(n,731,'fixture accepted stage record',40000)])
 ]);
 const absence={sourceRunId:direct.sourceRunId,sourceJobId:direct.sourceJobId,sourceExecutionRevision:sr,activeVersion:32,versionHash:scope.priorVersionHash,deploymentHash:scope.priorDeploymentHash,packageDigest:scope.priorPackageDigest,artifactCount:1,namespaceAbsent:true,schemaState:'not-installed',ledgerCertified:true,rowsWritten:0,retryAllowed:false};
 if(!inspection){
  for(const [id,jid,n,outcome] of [[direct.sourceRunId,direct.sourceJobId,95,'failure'],[direct.absenceRunId,direct.absenceJobId,98,'success']]){
   routes.set('/actions/runs/'+id,{id,workflow_id:442113753,run_attempt:1,run_number:n,head_sha:sr,head_branch:'main',event:'workflow_dispatch',status:'completed',conclusion:outcome,actor:user,repository:{id:rid},created_at:time(n===95?70000:50000),updated_at:time(n===95?60000:40000)});
   routes.set('/actions/jobs/'+jid,{id:jid,run_id:id,head_sha:sr,name:'deploy_closed',status:'completed',conclusion:outcome});
  }
 }
 if(inspection){routes.set('/actions/runs/900010',{id:900010,workflow_id:442113753,run_attempt:1,run_number:98,head_sha:sr,head_branch:'main',event:'workflow_dispatch',status:'completed',conclusion:'failure',actor:user,repository:{id:rid},updated_at:time(40000)});routes.set('/actions/jobs/900011',{id:900011,run_id:900010,head_sha:sr,name:'deploy_closed',status:'completed',conclusion:'failure'});}
 return async(url,o)=>{assert.equal(o.method,'GET');const p=url.slice(('https://api.github.com/repos/'+repo).length);if(!inspection&&url==='https://fixture.actions.githubusercontent.com/absence')return {ok:true,redirected:false,headers:new Headers(),body:[Buffer.from('PRODUCTION_NORMAL_EXECUTION_PHASE T01_REGISTRATION_ABSENCE_PROOF '+JSON.stringify(absence).replace(/^\{/,'***').replace(/\}$/,'***'))]};if(!inspection&&p==='/actions/jobs/'+direct.absenceJobId+'/logs')return {status:302,redirected:false,headers:new Headers({location:'https://fixture.actions.githubusercontent.com/absence'})};if(inspection&&url==='https://fixture.actions.githubusercontent.com/recovery')return {ok:true,redirected:false,headers:new Headers(),body:[Buffer.from(inspection)]};if(inspection&&p==='/actions/jobs/900011/logs')return {status:302,redirected:false,headers:new Headers({location:'https://fixture.actions.githubusercontent.com/recovery'})};if(url==='https://fixture.actions.githubusercontent.com/log')return {ok:true,redirected:false,headers:new Headers(),body:[Buffer.from('WITNESS_COMPLETE')]};if(p==='/actions/jobs/'+scope.stageJobId+'/logs')return {status:302,redirected:false,headers:new Headers({location:'https://fixture.actions.githubusercontent.com/log'})};if(!routes.has(p))throw Error('fixture unexpected github path '+p);return {ok:true,redirected:false,status:200,headers:new Headers(),json:async()=>routes.get(p)};};
}
function githubRetain(fault){
 const f=m.t01RetainFixed,deviceId=900100,rs=m.retainApprovalScope(sr,runNumber,deviceId,'Sentinel_'+'a'.repeat(32));
 const rec=(id,body,ago)=>record(id,745,body,ago);
 const routes=new Map([
 ['/issues/comments/'+permitId,rec(permitId,JSON.stringify({kind:'zs-prod-t01-retain-permit-v1',...rs,approvalRecord:approvalId,validUntil:time(-600000)}),20000)],
 ['/issues/comments/'+approvalId,rec(approvalId,JSON.stringify({kind:'zs-prod-t01-retain-approval-v1',...rs}),30000)],
 ['/actions/runs/'+runId,{id:runId,workflow_id:rs.workflowId,run_number:runNumber,run_attempt:1,head_sha:sr,head_branch:'main',event:'workflow_dispatch',path:workflow,status:'in_progress',conclusion:null,actor:user,triggering_actor:user,repository:{id:rid,full_name:repo},head_repository:{id:rid},created_at:time(10000)}],
 ['/branches/production',{commit:{sha:prod},protected:true}],
 ['/environments/'+name,{name,id:9,can_admins_bypass:false,deployment_branch_policy:{protected_branches:false,custom_branch_policies:true},protection_rules:[{type:'branch_policy'},{type:'required_reviewers',prevent_self_review:false,reviewers:[{type:'User',reviewer:user}]}]}],
 ['/environments/'+name+'/deployment-branch-policies',{total_count:2,branch_policies:['main','production'].map(name=>({type:'branch',name}))}],
 ['/actions/runs/'+runId+'/approvals',[{state:'approved',user,environments:[{id:9,name}]}]],
 ['/actions/runs/'+runId+'/jobs?per_page=100',{total_count:jobs.length,jobs:jobs.map(name=>({name,run_id:runId,run_attempt:1,head_sha:sr,status:name==='deploy_closed'?'in_progress':'completed',conclusion:name==='deploy_closed'?null:name==='offline'?'success':'skipped'}))}],
 ['/compare/'+f.applicationRevision+'...'+sr,{status:'ahead',behind_by:0,ahead_by:1,base_commit:{sha:f.applicationRevision},merge_base_commit:{sha:f.applicationRevision},files:[{filename:'scripts/app-native-production-normal-execution.cjs',status:'modified'}]}],
 ['/actions/runs/'+f.stageRunId,{id:f.stageRunId,head_sha:f.applicationRevision,head_branch:'main',event:'push',status:'completed',conclusion:'success',run_attempt:1,repository:{id:rid},updated_at:time(50000)}],
 ['/actions/jobs/'+f.stageJobId,{id:f.stageJobId,run_id:f.stageRunId,head_sha:f.applicationRevision,name:'manual-new-business-stage-only',status:'completed',conclusion:'success'}],
 ['/issues/comments/'+f.stageEvidenceRecord,rec(f.stageEvidenceRecord,'53114806459 WITNESS_COMPLETE',45000)],
 ['/issues/comments/'+deviceId,rec(deviceId,JSON.stringify({kind:'zs-q29-a03-stage-device-v1',applicationRevision:f.applicationRevision,result:'accepted',dotMessageId:'Sentinel_'+'b'.repeat(32),recordedBy:'Dot'}),40000)],
 ['/actions/runs/'+f.priorRunId,{id:f.priorRunId,workflow_id:rs.workflowId,run_number:93,run_attempt:1,head_sha:f.priorExecutionRevision,head_branch:'main',event:'workflow_dispatch',status:'completed',conclusion:'success',actor:user,repository:{id:rid},updated_at:time(60000)}],
 ['/actions/jobs/'+f.priorJobId,{id:f.priorJobId,run_id:f.priorRunId,head_sha:f.priorExecutionRevision,name:'deploy_closed',status:'completed',conclusion:'success'}]
 ]);
 return async(url,o)=>{assert.equal(o.method,'GET');const p=url.slice(('https://api.github.com/repos/'+repo).length);
  if(url==='https://fixture.actions.githubusercontent.com/retain-stage')return {ok:true,redirected:false,headers:new Headers(),body:[Buffer.from('WITNESS_COMPLETE')]};
  if(url==='https://fixture.actions.githubusercontent.com/retain-prior')return {ok:true,redirected:false,headers:new Headers(),body:[Buffer.from('PRODUCTION_T01_RESULT '+JSON.stringify({state:'t01-production-installed-verified',activeVersion:34,versionHash:f.priorVersionHash,deploymentHash:f.priorDeploymentHash,packageDigest:f.priorPackageDigest,namespaceHash:f.t01NamespaceHash,revision:f.priorRevision,assetDigest:f.assetDigest,versionCount:f.versionCount,deploymentCount:f.deploymentCount,executionRevision:f.priorExecutionRevision,t01Mode:'activate',schemaPreserved:true,healthVerified:true,configurationWrites:0,rowsWritten:75,retryAllowed:false,migrated:{state:'installed'},registration:{versionHash:'fixture-registration'}}))]};
  if(p==='/actions/jobs/'+f.stageJobId+'/logs')return {status:302,redirected:false,headers:new Headers({location:'https://fixture.actions.githubusercontent.com/retain-stage'})};
  if(p==='/actions/jobs/'+f.priorJobId+'/logs')return {status:302,redirected:false,headers:new Headers({location:'https://fixture.actions.githubusercontent.com/retain-prior'})};
  if(!routes.has(p))throw Error('fixture unexpected retain github path '+p);
  return {ok:true,redirected:false,status:200,headers:new Headers(),json:async()=>routes.get(p)};
 };
}
function provider(fault,retain=false,indexMode=null){
 const f=fixture(),versions=new Map(retain?[[34,retainPrior]]:[[32,old]]),depsLive=retain?[retainDeploy,di(33,now-8000),...hist]:[...hist],requested=[],rateCalls=[];let active=retain?34:32,number=active;
 if(indexMode){active=35;number=35;versions.clear();versions.set(35,{...retainPrior,id:vId(35),number:35});depsLive.unshift(di(35,now-4000));}
 if(retain){for(const type of ['table','index','view','trigger'])for(const o of capacity.planCatalog().newObjects.filter(x=>x.type===type))f.d.exec(o.sql);}
 if(indexMode==='retain'){for(const x of require('../scripts/q29-read-index-catalog.cjs').definitions)f.d.exec(x.sql);}
 if(retain&&fault==='catalog-drift')f.d.exec('CREATE TABLE unexpected_fixture(a INTEGER)');
 if(['fence','cleanup'].includes(fault))for(let i=0;i<4;i++){
  const tid='large'+i,op='large-op'+i,b=Buffer.alloc(800000,i+1),digest=hash(b);
  f.d.prepare('INSERT INTO app_entry_tournaments(tournament_id,name,event_date,venue) VALUES(?,?,?,?)').run(tid,'架空','2027-06-01','架空');
  f.d.prepare('INSERT INTO app_entry_document_operations VALUES(?,?,?,?,?)').run(op,'fictional','a'.repeat(64),JSON.stringify({_entryWriteVersion:2}),'2026-12-30T01:00:00Z');
  f.d.prepare('INSERT INTO app_entry_guidance_originals VALUES(?,?,?,?,?,?)').run(tid,1,op,digest,b.toString('base64'),b.length);
 }
 let failAfterFence=false;
 const headers=new Headers({ratelimit:'"fixture";r=1000;t=60','ratelimit-policy':'"fixture";q=1200;w=300'});
 const response=(b,status=200)=>({ok:status<400,status,redirected:false,headers,json:async()=>b}),wrap=x=>response({success:true,errors:[],result:x}),page=a=>response({success:true,errors:[],result:a,result_info:{page:1,per_page:100,count:a.length,total_count:a.length,total_pages:1}});
 const fetcher=async(url,o)=>{
  if(url.startsWith(spec.origin)){assert.equal(o.method,'GET');const h={'x-zs-q29-ledger-mode':'certified','x-zs-q29-source-revision':retain?(active===(indexMode?36:35)?revision:sourceRevision):(active===34?revision:sourceRevision),...(active>=34?{'x-zs-entry-transfer-do':'active'}:{})};return url.endsWith('/health')?{...response({ok:true,service:'production-normal-candidate',setupEnabled:false,d1:true,businessEnabled:true,scheduleEnabled:true,longSessionEnabled:true,developerEnabled:true,developerPinEnabled:true,developerMasterEnabled:true,lastAccessEnabled:true}),headers:new Headers(h)}:response({ok:false,error:'unauthorized'},401);}
  assert.equal(o.redirect,'manual');rateCalls.push(o.method);
  if(url.startsWith('https://api.cloudflare.com/client/v4/zones?'))return page([]);
  assert.ok(url.startsWith(prefix));const p=url.slice(prefix.length),live=versions.get(active);
  if(o.method==='GET'){
   if(p===workerList)return page([before.worker]);if(p===dbList)return page(databases);if(p===wp)return wrap(before.worker);
   if(p===wp+'/versions?page=1&per_page=100'){const a=vi(Array.from({length:number-1},(_,i)=>number-i)).result;return response({success:true,errors:[],result:a,result_info:{page:1,per_page:100,count:a.length,total_count:a.length}});}
   if(p===sp+'/deployments?page=1&per_page=100')return wrap({deployments:depsLive});
   if(p===sp+'/subdomain')return wrap(before.subdomain);if(p.startsWith('workers/domains?'))return wrap([]);if(p===sp+'/schedules')return wrap({schedules:before.schedules});
   if(p==='workers/scripts')return wrap(before.scripts);if(p.startsWith('pages/projects?'))return page([]);if(p===sp+'/settings')return wrap({bindings:live.resources.bindings});
   if(p===sp+'/secrets')return wrap(before.secrets);if(p==='workers/durable_objects/namespaces?page=1&per_page=100')return page(active>=33?(retain&&fault==='namespace-drift'?[{...inventory[0],id:'4'.repeat(32)}]:inventory):[]);
   if(p.startsWith(wp+'/versions/')||p.startsWith(sp+'/versions/')){const id=p.match(/[a-f0-9]{8}-aaaa-aaaa-aaaa-aaaaaaaaaaaa/)[0];return wrap([...versions.values()].find(v=>v.id===id));}
   if(p==='d1/database/'+input.databaseId)return wrap({...databases[1],file_size:10000});if(p.startsWith('d1/database/'+input.databaseId+'/time_travel/bookmark?'))return wrap({bookmark:'fictional-point-value'});
   throw Error('unexpected GET '+p);
  }
  if(p===sp+'?bindings_inherit=strict'){
   assert.equal(o.method,'PUT');assert.equal(active,32);assert.equal(number,32);requested.push('DIRECT33');
   if(fault==='directAbsent')throw Error('fixture unknown before commit');
   const meta=JSON.parse(await o.body.get('metadata').text()),code=await o.body.get(main).text();assert.deepEqual(meta.migrations,{new_tag:'zs-entry-transfer-compute-v1',new_sqlite_classes:['EntryTransferCompute']});
   const b=meta.bindings.map(x=>x.type==='inherit'?{name:x.name,type:'secret_text'}:x);number=33;tick+=1000;versions.set(33,vers(33,tick,code,b,meta.annotations['workers/tag'],{migration_tag:'zs-entry-transfer-compute-v1'}));active=33;tick+=1000;depsLive.unshift(di(33,tick));
   if(fault==='directUnknown')throw Error('fixture unknown after commit');
   return wrap(fault==='sparseAck'?{}:{id:spec.worker,has_assets:true,cache_options:{enabled:false}});
  }
  assert.equal(o.method,'POST');
  if(p===sp+'/versions?bindings_inherit=strict'){assert.equal(number,indexMode?35:retain?34:33);assert.notEqual(indexMode,'install');
   requested.push('UPLOAD'+(number+1));const meta=JSON.parse(await o.body.get('metadata').text()),code=await o.body.get(main).text();
   const b=meta.bindings.map(x=>x.type==='inherit'?{name:x.name,type:'secret_text'}:x),extra=meta.migrations?{migrations:meta.migrations}:{};if(retain){assert.equal(meta.migrations,undefined);assert.equal(meta.keep_assets,true);}
   number++;tick+=1000;versions.set(number,vers(number,tick,code,b,meta.annotations['workers/tag'],extra));
   if(fault==='upload'+number)throw Error('fixture outcome unknown');return wrap({id:vId(number),number});
  }
  if(p===sp+'/deployments'){assert.notEqual(indexMode,'install');requested.push('DEPLOY'+number);assert.equal(JSON.parse(o.body).versions[0].version_id,vId(number));active=number;tick+=1000;depsLive.unshift(di(active,tick));versions.set(active,{...versions.get(active),migration_tag:'zs-entry-transfer-compute-v1'});if(fault==='deploy'+number)throw Error('fixture outcome unknown');return wrap({id:depsLive[0].id});}
  if(p==='d1/database/'+input.databaseId+'/query'){
   const plan=JSON.parse(o.body).batch;
   const ddl=plan.some(x=>/^CREATE |^DROP /m.test(x.sql)),fence=plan.some(x=>/^CREATE TRIGGER zs_t01_archive_fence_/.test(x.sql)),cleanup=ddl&&!fence&&plan.every(x=>!/^CREATE /m.test(x.sql));if(ddl)requested.push(fence?'D1_FENCE':cleanup?'D1_CLEANUP':'D1_INSTALL');if(retain&&indexMode!=='install')assert.ok(!ddl,'retain cannot apply DDL');if(indexMode==='install'&&ddl){const ds=plan.filter(x=>/^CREATE |^DROP /m.test(x.sql));assert.deepEqual(ds.map(x=>x.sql),require('../scripts/q29-read-index-catalog.cjs').definitions.map(x=>x.sql));}
   if(fault==='cleanup'&&failAfterFence&&!ddl){failAfterFence=false;throw Error('fictional preinstall read failure');}
   if(indexMode==='install'&&fault==='index-write-unknown'&&ddl){f.execute(plan);throw Error('fixture index write unknown');}
   if(fault==='budget'&&plan.length===1&&plan[0].sql.includes(' AS t0,')&&plan[0].sql.includes(' AS bytes')){const result=f.execute(plan);result[0][0].t0=5000;return wrap([{success:true,results:result[0],meta:{rows_read:1,rows_written:0}}]);}
   const result=f.execute(plan);if(fence&&fault==='cleanup')failAfterFence=true;if(fence&&fault==='fence'||cleanup&&fault==='cleanup'||ddl&&!fence&&!cleanup&&fault==='install')throw Error('fixture unknown database write');
   return wrap(result.map((r,i)=>({success:true,results:r,meta:{rows_read:1,rows_written:ddl&&/^CREATE |^DROP /m.test(plan[i].sql)?1:0}})));
  }
  throw Error('unexpected POST '+p);
 };
 return {fetcher,requested,rateCalls,f,get active(){return active;}};
}
(async()=>{
 try{
  for(const code of ['PRODUCTION_NORMAL_EXECUTION_NO_GO_T01_ARCHIVE_BUDGET','T01_PRODUCTION_INSTALL_ARCHIVE_BUDGET','T01_STAGE_PAGE'])assert.equal(m.normalExecutionErrorCode(new Error(code)),code);
  for(const code of ['provider token private details','PRODUCTION_NORMAL_EXECUTION_NO_GO_T01_HIDDEN 123'])assert.equal(m.normalExecutionErrorCode(new Error(code)),'PRODUCTION_NORMAL_EXECUTION_NO_GO_UNKNOWN');
  for(const fault of ['budget','directAbsent','directUnknown','drift','upload34','deploy34','fence','cleanup','install','none','sparseAck']){
   drift=fault==='drift';builds=0;tick=now;const g=github(),p=provider(fault),reports=[];
   const opts={env,event,proveMain:async()=>true,fetcher:g,clock:()=>tick,report:(n,d)=>reports.push({n,d})};
   const auth=await m.t01Authorization(opts),run=()=>m.runAuthorizedT01Candidate({...opts,authorize:auth,fetcher:p.fetcher,githubFetcher:g});
   if(['none','sparseAck'].includes(fault)){const x=await run();assert.equal(x.state,'t01-production-installed-verified');assert.deepEqual(p.requested,['DIRECT33','UPLOAD34','DEPLOY34','D1_INSTALL']);}
   else {await assert.rejects(run);const expected={budget:[],directAbsent:['DIRECT33'],directUnknown:['DIRECT33'],drift:['DIRECT33'],upload34:['DIRECT33','UPLOAD34'],deploy34:['DIRECT33','UPLOAD34','DEPLOY34'],fence:['DIRECT33','UPLOAD34','DEPLOY34','D1_FENCE'],cleanup:['DIRECT33','UPLOAD34','DEPLOY34','D1_FENCE','D1_CLEANUP'],install:['DIRECT33','UPLOAD34','DEPLOY34','D1_INSTALL']}[fault];assert.deepEqual(p.requested,expected,fault);}
   const decision=reports.find(x=>x.n==='T01_ARCHIVE_BUDGET_DECISION');assert.ok(decision, fault);assert.equal(decision.d.decision,fault==='budget'?'STOP':'PASS');assert.deepEqual(Object.keys(decision.d).sort(),['decision','estimatedArchiveCalls','files','pages','preferFence','remaining','reserved','rows','used'].sort());assert.equal(decision.d.reserved,200);if(fault==='budget')assert.equal(reports.some(x=>x.n==='T01_ARCHIVE_BUDGET_VERIFIED'),false);
   const before=p.requested.slice();await assert.rejects(run);assert.deepEqual(p.requested,before);assert.ok(p.rateCalls.length<=1100);const budget=reports.find(x=>x.n==='T01_ARCHIVE_BUDGET_VERIFIED');if(budget&&['none','sparseAck','fence','cleanup','install'].includes(fault))assert.ok(p.rateCalls.length<=budget.d.estimatedArchiveCalls+200);
   if(['directAbsent','directUnknown','drift','upload34','deploy34','fence','cleanup','install'].includes(fault)){
    const log=reports.map(x=>'PRODUCTION_NORMAL_EXECUTION_PHASE '+x.n+' '+JSON.stringify(x.d).replace(/^\{/,'***').replace(/\}$/,'***')).join('\n'),g2=github(log),inspectEvent={...event,inputs:{...event.inputs,v14_match_operation:'t01_inspect'}},permit=await m.t01Authorization({...opts,event:inspectEvent,fetcher:g2});
    const r=await m.fixtureReadback({...opts,event:inspectEvent,authorize:permit,fetcher:p.fetcher,githubFetcher:g2,t01Rate:reset.createT01BoundedReadRate()});
    const next={directAbsent:'registration-direct-result-unresolved-no-replay',directUnknown:'activation-only-candidate',drift:'activation-only-candidate',upload34:'activation-deploy-only-candidate',deploy34:'first-capacity-install-candidate',fence:'fenced-archive-recovery-candidate',cleanup:'first-capacity-install-candidate',install:'installed-readback'}[fault];
    assert.equal(r.nextCandidate,next,fault);assert.equal(r.rowsWritten,0);assert.equal(r.retryAllowed,false);assert.deepEqual(p.requested,before);
   }
   p.f.d.close();
  }
  // Code-only forward retain starts at an already migrated V34 with the
  // same DO, exact 319 catalog, credentials and native reviewer.
  for(const fault of ['none','upload35','deploy35','catalog-drift','namespace-drift']){
   drift=false;builds=0;tick=now;const g=githubRetain(fault),p=provider(fault,true),reports=[],retainEvent={...event,inputs:{...event.inputs,v14_match_operation:'t01_retain'}};
   const opts={env,event:retainEvent,proveMain:async()=>true,fetcher:g,clock:()=>tick,report:(n,d)=>reports.push({n,d})};
   const auth=await m.t01RetainAuthorization(opts),run=()=>m.runAuthorizedT01RetainCandidate({...opts,authorize:auth,fetcher:p.fetcher,githubFetcher:g});
   if(fault==='none'){const x=await run();assert.equal(x.state,'t01-retain-code-only-verified');assert.equal(x.activeVersion,35);assert.equal(x.rowsWritten,0);assert.equal(x.configurationWrites,0);}
   else await assert.rejects(run);
   assert.deepEqual(p.requested,{none:['UPLOAD35','DEPLOY35'],upload35:['UPLOAD35'],deploy35:['UPLOAD35','DEPLOY35'],'catalog-drift':[],'namespace-drift':[]}[fault],fault);
   const before=p.requested.slice();await assert.rejects(run);assert.deepEqual(p.requested,before);p.f.d.close();
  }
  // Test-only fixture substitutions: the coordinator's hard-coded V35
  // revision/digest pins are replaced with the fictional artifact; all
  // provider, catalog, quota and mutation gates remain actual code.
  const ip=require.resolve('../scripts/production-t01-install.cjs'),origIndex=require(ip),im=new Module(ip,module);im.filename=ip;im.paths=module.paths;
  im._compile(fs.readFileSync(ip,'utf8').replace("const INDEX_SOURCE_REVISION='4e60aa5a9a1723c52d24ae22e2d9e93c85771fb2'","const INDEX_SOURCE_REVISION="+JSON.stringify(sourceRevision)).replace('4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99',pdf.digest).replace('4ae326bfe0e8146b2535cb70dc3832515bef3d21b4a4f20b36dcaee40305c8b3',hash(namespace)),ip);
  require.cache[ip].exports=im.exports;
  try{
   const cpPlan=require('../scripts/q29-read-index-catalog.cjs').productionCatalogPlan();
   for(const [indexMode,fault] of [['install','none'],['install','index-write-unknown'],['install','catalog-drift'],['retain','none'],['retain','upload36'],['retain','deploy36'],['retain','catalog-drift']]){
    builds=0;tick=now;drift=false;const p=provider(fault,true,indexMode),grant={...retainFixtureFixed,activeNumber:35,versionCount:34,deploymentCount:33,priorVersionHash:reset.versionHash(vId(35)),priorDeploymentHash:hash('zs-prod-deployment-v1\n'+di(35,now-4000).id),
     revision:sr,approvalScope:{...scope,activationAt,miniappLinkTransition:'retain-a48',practiceRewardsTransition:'retain',practiceRewardsFrom},indexInstallOnly:indexMode==='install',beforeDigest:cpPlan.beforeDigest,afterDigest:cpPlan.afterDigest,...(indexMode==='retain'?{indexCatalogProfile:'q29-a03-read-index-v1'}:{})};
    const auth=async()=>true;auth.assertLocal=()=>true;let claimed=false,step=0,intent=null,sent=false;
    m.fixtureGrants.set(auth,{retainOnly:true,scopeFor:mode=>{assert.equal(claimed,false);assert.equal(mode,'retain');claimed=true;return grant;},pinPackage:()=>true,
     mutation:async(phase)=>{assert.equal(indexMode,'retain');assert.equal(phase,['UPLOAD','DEPLOY'][step++]);return true;},
     claimWrite:async w=>{assert.equal(indexMode,'install');assert.equal(intent,null);assert.equal(w.beforeDigest,cpPlan.beforeDigest);assert.equal(w.afterDigest,cpPlan.afterDigest);intent=w;return true;},
     consumeWrite:(plan,target)=>{assert.equal(indexMode,'install');assert.equal(sent,false);assert.equal(intent.runtimeTargetHash,target);assert.equal(hash(JSON.stringify(plan)),intent.planDigest);sent=true;return true;},
     complete:()=>{assert.ok(indexMode==='install'?sent:step===2);return true;}});
    const run=()=>m.runAuthorizedT01RetainCandidate({env,authorize:auth,proveMain:async()=>true,fetcher:p.fetcher,githubFetcher:async()=>{throw Error('unexpected authorization HTTP from mocked test grant')},clock:()=>tick});
    if(fault==='none'){const x=await run();assert.equal(x.state,indexMode==='install'?'installed-retain-v35':'t01-retain-code-only-verified');assert.equal(x.activeVersion,indexMode==='install'?35:36);assert.equal(x.configurationWrites,0);if(indexMode==='install')assert.equal(x.versionUploads,0);}
    else await assert.rejects(run);
    assert.deepEqual(p.requested,indexMode==='install'?fault==='catalog-drift'?[]:['D1_INSTALL']:fault==='catalog-drift'?[]:fault==='upload36'?['UPLOAD36']:['UPLOAD36','DEPLOY36'],indexMode+' '+fault);
    const before=p.requested.slice();await assert.rejects(run);assert.deepEqual(p.requested,before);p.f.d.close();
   }
  }finally{require.cache[ip].exports=origIndex;}
  console.log('T01 fixed index-only and indexed code-only connected provider fixture PASS');
  console.log('T01 actual connected two-version + D1 runner mocked provider success, every unknown phase, package drift and no resend PASS');
 }finally{cp.execFileSync=original;}
})().catch(e=>{console.error(e);process.exitCode=1});
