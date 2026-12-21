'use strict';
// #1094: one separately approved V13/APAC trigger-only repair.
// No old initialization permission, Worker deployment, receipt upload,
// business row writes, fallback/retry or automatic Time Travel restoration.
const fs=require('node:fs'),{createHash,createHmac,createCipheriv,createDecipheriv,randomBytes}=require('node:crypto'),{execFileSync}=require('node:child_process');
const receiptSchema=require('./app-native-production-receipt-schema.cjs');
const entrySchema=require('./app-native-production-entry-schema.cjs');
const parkingSchema=require('./app-native-production-parking-schema.cjs');
const lockSchema=require('./app-native-production-participation-lock-schema.cjs');
const {verifyInitialFriendshipSchema}=require('./app-native-production-last-access-schema.cjs');
const {plan:tablePlan,normalize,verifyDatabases}=require('./app-native-production-apac-migration.cjs');
const {pins:apac}=require('./app-native-production-release-surface.cjs');
const {spec}=require('./app-native-production-target.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {createClient,createBoundedReadRate,targetHash,versionHash}=require('./app-native-production-version-reset.cjs');
const {deploymentCommitment}=require('./app-native-production-initialization-package.cjs');
const {complete}=require('./app-native-production-upload-diagnostic.cjs');
const {sameNormalizedBindings}=require('./app-native-production-normal-deployment.cjs');
const {createMainProof,createReadOnlyFetch}=require('./app-native-production-initialization-inspect.cjs');
const {buildPlan}=require('./app-native-production-schema.cjs');
const {checkQuota}=require('./d1-quota-preflight.cjs');
const {verifyQuota}=require('./app-native-production-measured-quota.cjs');
const {rateSample,requireFresh}=require('./app-native-production-registration-evidence.cjs');
const {mutationRate,confirmBracket}=require('./app-native-production-normal-execution.cjs');
const {requiredReceiptProbeMode,verifyReceiptCompatibility}=require('./app-native-production-receipt-connect.cjs');
const {receiptKey}=require('./app-native-production-receipt.cjs');
const {digest}=require('./app-native-production-protected.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',ownerId=357278270,repoId=1459765623;
const workflow='.github/workflows/app-native-production-last-access-schema.yml',workflowId=442091881;
// Fixed modes, private separate authorization sets and recovery keys.
// No input-supplied plan, SQL, target, or alternate executable.
function schemaExecutor(mode){
const entryMode=mode==='entry',lockMode=mode==='participation-lock',parkingMode=mode==='parking',scheduleMode=lockMode||parkingMode;
const {productionReceiptSchemaPlan,verifyProductionReceiptSchema,verifyProductionReceiptSchemaBatch}=receiptSchema;
const planFor=parkingMode?parkingSchema.parkingSchemaPlan:lockMode?lockSchema.participationLockPlan:entryMode?entrySchema.productionEntrySchemaPlan:productionReceiptSchemaPlan,verifyBefore=entryMode?verifyProductionReceiptSchema:verifyInitialFriendshipSchema,verifyAfter=entryMode?entrySchema.verifyProductionEntrySchema:verifyProductionReceiptSchema,verifyAck=parkingMode?parkingSchema.verifyParkingAck:lockMode?lockSchema.verifyParticipationLockAck:entryMode?entrySchema.verifyProductionEntrySchemaBatch:verifyProductionReceiptSchemaBatch;
const job=parkingMode?'prepare_parking_schema':lockMode?'prepare_participation_lock_schema':entryMode?'prepare_entry_schema':'repair_receipt_schema',issue=parkingMode?1172:lockMode?1154:entryMode?731:1094,kind=parkingMode?'zs-prod-1172-parking-schema':lockMode?'zs-prod-1154-participation-lock-schema':entryMode?'zs-prod-entry-schema':'zs-prod-receipt-schema';
const snapshotNames=scheduleMode?['attendances','practices']:entryMode?['app_setup_state','ledger_rows','operation_audit','app_entry_friendship','app_smash_ticket_journal']:['app_setup_state','ledger_rows','operation_audit'];
const appTarget='8d7ae6622c831c98bdd322ccdbbd55a1a1672c51';
const pins=parkingMode?Object.freeze({revision:'bab70f8f9da7efaf07c150a79dc9720e28f51659',version:22,
 versionCount:21,deploymentCount:20,versionHash:'b3b5b2263c1517c21a36313e06435f180107b5478ec5db1091f6ec81d294620a',
 deploymentHash:'f310582efb6103a9f1ffb0f3677098d4cfd2cba40f3537fe9b99965d4aac0030',versionRun:50355891097}):lockMode?Object.freeze({revision:'832f226eba74da5dfc97c81c9a2bcb2ff19575e8',version:19,
 versionCount:18,deploymentCount:17,versionHash:'d3e8a6ad5ce7780c64e36951eed52b80cb017f92d6fb33590279f5532a41e731',
 deploymentHash:'7e0f6e813cc789a31cd12282fa1271f91f82f3ae037256f3f2ba240f9437b8c5',versionRun:50112343915}):Object.freeze({revision:'ff560791bba6e1bfb81ba0072b078c9dd2845b39',version:13,versionCount:12,deploymentCount:11,versionHash:'ae8440f4f87008cabe62c962eaaa3dbfc6547e06ebdcd7625c988a9e6768546b',deploymentHash:'49351bf9437f8348dab7b39cf734c0b4459eabb90681d44f20725dc6e6895585',versionRun:48757900188,receiptRun:entryMode?48990556160:48946754912});
const limits=Object.freeze({maxRead:49000,maxWrite:1999,maxDdlBatches:1,maxCfCalls:60});
const need=(v,c)=>{if(!v)throw Error('PRODUCTION_RECEIPT_SCHEMA_EXECUTION_NO_GO_'+c)};
const hash=v=>createHash('sha256').update(v).digest('hex'),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const pos=n=>Number.isSafeInteger(n)&&n>0,nonneg=n=>Number.isSafeInteger(n)&&n>=0,empty=x=>Array.isArray(x)&&x.length===0;
const hex40=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const exact=(a,b)=>a&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(b).every(k=>a[k]===b[k]);
function scopeFor(revision,runNumber){
 need(hex40(revision)&&pos(runNumber),'SCOPE');
 const p=planFor();
 return {revision,workflowId,runNumber,targetHash,database:apac.database,...(lockMode?{applicationRevision:appTarget}:{}),activeVersion:pins.version,activeRevision:pins.revision,activeVersionHash:pins.versionHash,activeDeploymentHash:pins.deploymentHash,versionRun:pins.versionRun,...(scheduleMode?{}:{receiptRun:pins.receiptRun}),planDigest:p.digest,beforeDigest:p.beforeDigest,afterDigest:p.afterDigest,...limits};
}
// #1094 GEN11: preserve the exact current bookmark, not an assumed
// equivalent timestamp-derived point. Use the existing protected production
// seed with a distinct purpose label; do not publish plaintext or the key.
// The logged ciphertext can be opened only in a separately authorized recovery
// context with the original seed. No restore or network operation is provided.
const recoveryTag=kind+'-bookmark-v1';
const hex64=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const validBookmark=v=>typeof v==='string'&&/^[a-f0-9-]{20,128}$/.test(v);
function recoveryAad(c){
 need(c&&typeof c==='object'&&!Array.isArray(c)&&Object.keys(c).length===6&&pos(c.runId)&&c.scope&&exact(c.scope,scopeFor(c.scope.revision,c.scope.runNumber))&&typeof c.capturedAt==='string'&&Number.isFinite(Date.parse(c.capturedAt))&&new Date(Date.parse(c.capturedAt)).toISOString()===c.capturedAt&&hex64(c.bookmarkDigest)&&hex64(c.dataDigest)&&Array.isArray(c.counts)&&c.counts.length===snapshotNames.length&&c.counts.every(n=>nonneg(n)&&n<=2000),'RECOVERY_CONTEXT');
 // Canonical ordered fields; the approved scope includes target, database,
 // both catalogs, exact DDL plan, revision, workflow/run number and budgets.
 return Buffer.from(JSON.stringify([recoveryTag,c.runId,scopeFor(c.scope.revision,c.scope.runNumber),c.capturedAt,c.bookmarkDigest,c.dataDigest,c.counts]),'utf8');
}
function recoveryKey(seed){
 need(typeof seed==='string'&&/^[A-Za-z0-9_-]{43,128}$/.test(seed),'RECOVERY_KEY');
 return createHmac('sha256',seed).update(recoveryTag).digest();
}
function openRecoveryPoint(seed,context,capsule){
 need(typeof capsule==='string'&&/^[a-f0-9]{24}\.[a-f0-9]{40,256}\.[a-f0-9]{32}$/.test(capsule)&&capsule.split('.')[1].length%2===0,'RECOVERY_CAPSULE');
 const aad=recoveryAad(context),key=recoveryKey(seed);
 try{
  const [iv,ct,tag]=capsule.split('.').map(x=>Buffer.from(x,'hex'));
  const dec=createDecipheriv('aes-256-gcm',key,iv);dec.setAAD(aad);dec.setAuthTag(tag);
  const point=Buffer.concat([dec.update(ct),dec.final()]).toString('utf8');
  need(validBookmark(point)&&hash(point)===context.bookmarkDigest,'RECOVERY_DIGEST');
  return point;
 }catch{need(false,'RECOVERY_DECRYPT')}finally{key.fill(0)}
}
function sealRecoveryPoint(seed,scope,runId,point,proof){
 need(validBookmark(point)&&proof?.bookmarkDigest===hash(point)&&proof.catalogDigest===scope?.beforeDigest&&proof.planDigest===scope?.planDigest,'RECOVERY_PROOF');
 const context={scope,runId,capturedAt:proof.capturedAt,bookmarkDigest:proof.bookmarkDigest,dataDigest:proof.dataDigest,counts:proof.counts};
 const aad=recoveryAad(context),key=recoveryKey(seed);
 let capsule;
 try{
  const iv=randomBytes(12),enc=createCipheriv('aes-256-gcm',key,iv);enc.setAAD(aad);
  const ct=Buffer.concat([enc.update(point,'utf8'),enc.final()]);
  capsule=[iv,ct,enc.getAuthTag()].map(x=>x.toString('hex')).join('.');
 }finally{key.fill(0)}
 need(openRecoveryPoint(seed,context,capsule)===point,'RECOVERY_ROUNDTRIP');
 return {context,capsule};
}
const approvals=new WeakSet();
async function authorize({env,event,proveMain,fetcher=fetch,clock=Date.now}={}){
 const rev=env?.GITHUB_SHA,run=Number(env?.GITHUB_RUN_ID),n=Number(env?.GITHUB_RUN_NUMBER),id=Number(event?.inputs?.permit_record);
 need(env?.GITHUB_ACTIONS==='true'&&env.RUNNER_ENVIRONMENT==='github-hosted'&&env.GITHUB_REPOSITORY===repo&&env.GITHUB_REPOSITORY_ID===String(repoId)&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='workflow_dispatch'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_JOB===job&&env.GITHUB_ACTOR_ID===String(ownerId)&&env.GITHUB_ACTOR===owner&&env.GITHUB_WORKFLOW_REF===repo+'/'+workflow+'@refs/heads/main'&&env.GITHUB_WORKFLOW_SHA===rev&&env.ZS_APP_PROD_EXPECTED_SHA===rev&&hex40(rev)&&event?.repository?.id===repoId&&event.sender?.id===ownerId&&event.sender.login===owner&&event.inputs?.expected_sha===rev&&
   (parkingMode?event.inputs.parking_schema_prepare==='true'&&event.inputs.participation_lock_schema==='false'&&event.inputs.entry_schema_prepare==='false'&&event.inputs.receipt_schema_recovery==='false':
    (event.inputs.parking_schema_prepare===undefined||event.inputs.parking_schema_prepare==='false')&&(lockMode?event.inputs.participation_lock_schema==='true'&&event.inputs.entry_schema_prepare==='false'&&event.inputs.receipt_schema_recovery==='false':
  (event.inputs.participation_lock_schema===undefined||event.inputs.participation_lock_schema==='false')&&(entryMode?event.inputs.entry_schema_prepare==='true'&&event.inputs.receipt_schema_recovery==='false':event.inputs.receipt_schema_recovery==='true'&&(event.inputs.entry_schema_prepare===undefined||event.inputs.entry_schema_prepare==='false'))))&&event.inputs.initial_friendship==='false'&&['main','refs/heads/main'].includes(event.ref)&&[run,n,id].every(pos)&&['ZS_APP_PROD_FREE_CONFIRMED','ZS_APP_PROD_SCOPE_CONFIRMED','ZS_APP_PROD_ZONE_SCOPE_CONFIRMED'].every(k=>env[k]==='true')&&/^\S{20,500}$/.test(env.GITHUB_TOKEN||'')&&typeof proveMain==='function','AUTH');
 const scope=scopeFor(rev,n);
 const get=async p=>{
  const r=await fetcher('https://api.github.com/repos/'+repo+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});
  need(r?.ok===true&&r.redirected===false&&r.headers?.get('retry-after')==null,'GITHUB_READ');return r.json();
 };
 const record=(c,i)=>c?.id===i&&c.issue_url==='https://api.github.com/repos/'+repo+'/issues/'+issue&&c.author_association==='OWNER'&&c.user?.id===ownerId&&c.user?.login===owner&&c.user?.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&typeof c.body==='string'&&c.body.length<=4096;
 const parse=c=>{try{return JSON.parse(c.body)}catch{need(false,'RECORD')}};
 let original=null,at=null,until=null,failed=false,busy=false,checks=0,claimed=false;
 const check=async()=>{
  at=null;need(!failed&&!busy&&++checks<=5,'AUTH_REPEAT');busy=true;
  try{
   need(await proveMain(rev)===true,'MAIN');
   const p=await get('/issues/comments/'+id);need(record(p,id),'PERMIT');const v=parse(p);
   need(pos(v?.approvalRecord)&&v.approvalRecord!==id&&exact(v,{kind:kind+'-permit-v1',approvalRecord:v.approvalRecord,...scope,validUntil:v.validUntil}),'PERMIT');
   const a=await get('/issues/comments/'+v.approvalRecord),r=await get('/actions/runs/'+run);
   need(record(a,v.approvalRecord)&&exact(parse(a),{kind:kind+'-approval-v1',...scope}),'APPROVAL');
   need(r?.id===run&&r.workflow_id===workflowId&&r.run_number===n&&r.run_attempt===1&&r.head_sha===rev&&r.head_branch==='main'&&r.event==='workflow_dispatch'&&[workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path)&&r.status==='in_progress'&&r.conclusion===null&&r.actor?.id===ownerId&&r.triggering_actor?.id===ownerId&&r.repository?.id===repoId&&r.head_repository?.id===repoId,'RUN');
   const now=clock(),expiry=Date.parse(v.validUntil),approved=Date.parse(a.created_at),created=Date.parse(p.created_at),started=Date.parse(r.created_at);
   need([now,expiry,approved,created,started].every(Number.isFinite)&&new Date(expiry).toISOString()===v.validUntil&&approved<=created&&created<=started&&started<=now&&now<expiry&&expiry-created<=3600000,'WINDOW');
   const immutable=[a.body,p.body,a.created_at,p.created_at];need(original===null||same(original,immutable),'REVOKED');original=immutable;
   need(await proveMain(rev)===true&&clock()<expiry,'MAIN');at=clock();until=expiry;return true;
  }catch(e){failed=true;throw e}finally{busy=false}
 };
 const local=()=>{const now=clock();need(!failed&&!busy&&Number.isFinite(at)&&now>=at&&now-at<=15000&&now<until,'LOCAL_AUTH');return true};
 const auth=Object.freeze({check,local,claim(){local();need(!claimed,'AUTH_CONSUMED');claimed=true;return scope}});
 await check();approvals.add(auth);return auth;
}
function snapshotPlan(after=false){
 if(parkingMode)return parkingSchema.parkingReadPlan(after);
 if(lockMode)return lockSchema.participationLockReadPlan(after);
 const p=planFor();
 // Reuse typed, ordered, capped rows from the previously verified APAC
 // snapshot; only the three business tables relevant to this DDL are read.
 const tables=tablePlan().filter(t=>snapshotNames.includes(t.name));
 need(tables.length===snapshotNames.length,'SNAPSHOT_PLAN');
 return {tables,batch:[p.query,...tables.map(t=>({sql:t.sql,params:[]}))]};
}
function verifySnapshot(body,after=false){
 if(parkingMode)return parkingSchema.verifyParkingRead(body,after);
 if(lockMode)return lockSchema.verifyParticipationLockRead(body,after);
 const plan=snapshotPlan(),rs=body?.result;
 need(body?.success===true&&(body.errors==null||empty(body.errors))&&Array.isArray(rs)&&rs.length===plan.batch.length,'READ_RESULT');
 let reads=0;
 for(const r of rs){need(r?.success===true&&Array.isArray(r.results)&&nonneg(r.meta?.rows_read)&&r.meta?.rows_written===0,'READ_METRICS');reads+=r.meta.rows_read}
 const checked=(after?verifyAfter:verifyBefore)({success:true,result:[rs[0]]});
 const data=rs.slice(1).map((r,i)=>{const rows=normalize(r.results);need(rows.every(x=>x.length===plan.tables[i].columns.length),'ROW_SHAPE');return rows});
 need(reads<=limits.maxRead&&data[plan.tables.findIndex(t=>t.name==='app_setup_state')].length===1,'SNAPSHOT');
 return {catalogDigest:checked.catalogDigest,dataDigest:hash(JSON.stringify(data)),rowsRead:reads,counts:data.map(x=>x.length)};
}
function verifyLiveBindings(active,settings){
 const b=active?.resources?.bindings;
 need(active?.number===pins.version&&uuid(active.id)&&versionHash(active.id)===pins.versionHash&&Array.isArray(b)&&sameNormalizedBindings(b,settings?.bindings)&&new Set(b.map(x=>x.name)).size===b.length,'BINDINGS');
 const value=(n,v)=>b.filter(x=>x.name===n).length===1&&b.some(x=>x.name===n&&x.type==='plain_text'&&x.text===v);
 const db=b.filter(x=>x.type==='d1');
 need(db.length===1&&db[0].name==='APP_NATIVE_BFF_DB'&&(db[0].id??db[0].database_id)===apac.database&&value('ZS_APP_PRODUCTION_REVISION',pins.revision)&&value('ZS_APP_PRODUCTION_RELEASE_ENABLED','true')&&value('APP_NATIVE_SETUP_ENABLED','false')&&value('APP_NATIVE_FINANCE_RECOVERY_ENABLED','true')&&requiredReceiptProbeMode(b)==='inspect-v2','PROFILE');
 const u=b.find(x=>x.name==='APP_NATIVE_RECEIPT_GAS_URL'),m=u?.type==='plain_text'&&/^https:\/\/script\.google\.com\/macros\/s\/([A-Za-z0-9_-]{30,180})\/exec$/.exec(u.text);
 need(m&&digest('receiptDeploymentIds',m[1])==='ae007da9b6e5fa1f25b384b851f4d330e47707e657866f6361e6b0e4f7da7433'&&b.some(x=>x.name==='APP_NATIVE_RECEIPT_GAS_KEY'&&x.type==='secret_text'),'RECEIPT_TARGET');
 if(entryMode)need(value('APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED','true')&&!b.some(x=>/^APP_NATIVE_TOURNAMENT_ENTRY.*ENABLED$/.test(x.name)&&(x.type!=='plain_text'||x.text!=='false')),'ENTRY_CLOSED');
 return {bindings:b,receiptUrl:u.text};
}
// Snapshot uses capped ordered queries (catalog <=512, 3 tables <=2001).
// Reserve the larger of a conservative scan allowance and observed cost plus
// catalog growth. Guard allowance assumes the existing indexed terminal lookup;
// it is a planning estimate, not a provider-enforced SQL consumption cap.
function readBudget(before){
 if(scheduleMode){
  need(before?.counts?.length===2&&before.counts.every(n=>nonneg(n)&&n<=2000)&&nonneg(before.rowsRead),'READ_BUDGET');
  // Guard scans the same exact catalog twice and checks existing rows are OFF.
  const post=Math.max(7000,before.rowsRead+4000),guard=4096+4*before.counts.reduce((x,y)=>x+y,0);
  const ddl=limits.maxRead-before.rowsRead-post;
  need(ddl>=guard&&ddl<50000,'READ_BUDGET');return {post,ddl,guard};
 }
 const audit=before.counts[snapshotPlan().tables.findIndex(t=>t.name==='operation_audit')];
 need(nonneg(audit)&&audit<=2000&&nonneg(before.rowsRead),'READ_BUDGET');
 const journal=entryMode?before.counts[snapshotPlan().tables.findIndex(t=>t.name==='app_smash_ticket_journal')]:0;
 need(nonneg(journal)&&journal<=2000,'READ_BUDGET');
 const post=Math.max(7000,before.rowsRead+512),guard=2*(2048+8*audit+4*journal);
 const ddl=limits.maxRead-before.rowsRead-post;
 need(ddl>=guard&&ddl<50000,'READ_BUDGET');
 return {post,ddl,guard};
}
// Shared final send boundary: reject stale or exhausted evidence BEFORE the
// transport is invoked; only a real dispatch attempt is marked as uncertain.
function dispatchSql({sample,clock,assertLocal,reserve,room,dispatch,fetcher}){
 requireFresh(sample,clock());assertLocal();room();
 need(sample.remaining>70,'REST_RESERVE');reserve();
 requireFresh(sample,clock());assertLocal();room();
 dispatch();return fetcher();
}
// Pure order/one-shot contract; injected callbacks carry no authority. The
// real executor below additionally fences target, permission, URL and body.
function createSequence({observe,probe,measure,read,bookmark,protect,authorize,fresh,write,bracket,clock=Date.now,report=()=>{}}={}){
 need([observe,probe,measure,read,bookmark,protect,authorize,fresh,write,bracket,clock,report].every(f=>typeof f==='function'),'SEQUENCE_CONFIG');
 let attempted=false;
 return async()=>{
  need(!attempted,'REPEAT');attempted=true;let sent=false,acked=false,reads=0;
  const p=planFor();
  try{
   const initial=await observe();need(initial?.verified===true,'TARGET');need(await probe(initial)===true,'PROBE');
   const quota=await measure();const room=()=>verifyQuota(quota,clock());room();
   const first=await bookmark();need(validBookmark(first),'BOOKMARK');const at=new Date(clock()).toISOString();
   const before=verifySnapshot(await read(false),false);reads+=before.rowsRead;
   need(reads<limits.maxRead&&before.catalogDigest===p.beforeDigest,'BEFORE');
   const budget=readBudget(before);
   // Keep current-to-current concurrency checks. A timestamp is supplementary
   // metadata, not an interchangeable identifier. Seal the exact current point.
   need(same(await observe(),initial),'TARGET_CHANGED');
   need(await bookmark()===first,'CONCURRENT_WRITE');
   const proof={capturedAt:at,bookmarkDigest:hash(first),catalogDigest:before.catalogDigest,dataDigest:before.dataDigest,counts:before.counts,tableOrder:snapshotPlan().tables.map(t=>t.name),activeVersion:pins.version,activeRevision:pins.revision,activeVersionHash:pins.versionHash,activeDeploymentHash:pins.deploymentHash,planDigest:p.digest,rowsRead:before.rowsRead,postReadReserve:budget.post,guardReadEstimate:budget.guard,ddlReadLimit:budget.ddl};
   const recovery=protect(first,proof);
   need(recovery?.context?.bookmarkDigest===proof.bookmarkDigest&&typeof recovery.capsule==='string','RECOVERY_PROOF');
   // Require the runner's stdout write acknowledgement before any DDL intent.
   // This is not a remote log-retention acknowledgement; preserve the encrypted
   // evidence from the completed job. No plaintext/row values are logged.
   need(await report('RECOVERY_POINT_VERIFIED',{...proof,recovery})===true,'RECOVERY_EVIDENCE_WRITE');
   need(await authorize()===true,'AUTH');room();
   const pre=await fresh();requireFresh(pre,clock());room();
   need(pre.remaining>70,'REST_RESERVE');
   const body=await write(p.batch,pre,()=>{need(!sent,'REPEAT');report('DDL_INTENT',{statements:p.batch.length,planDigest:p.digest});sent=true});
   need(sent,'DDL_NOT_DISPATCHED');
   const ack=verifyAck(body,{rowsReadLimit:budget.ddl,rowsWrittenLimit:limits.maxWrite});reads+=ack.rowsRead;acked=true;
   report('DDL_ACK_NOT_FINAL',{rowsRead:ack.rowsRead,rowsWritten:ack.rowsWritten});
   need(await bracket(pre)===true,'REST_BRACKET');
   const second=await bookmark();need(validBookmark(second),'BOOKMARK');
   need(limits.maxRead-reads>=budget.post,'POST_READ_BUDGET');room();
   const after=verifySnapshot(await read(true),true);reads+=after.rowsRead;
   need(reads<=limits.maxRead&&after.catalogDigest===p.afterDigest&&before.dataDigest===after.dataDigest&&same(before.counts,after.counts),'DATA_OR_CATALOG_DRIFT');
   need(await bookmark()===second,'CONCURRENT_WRITE');
   need(same(await observe(),initial)&&await authorize()===true,'FINAL_TARGET');room();
   if(parkingMode)return Object.freeze({state:'parking-schema-verified',activeVersion:pins.version,activeRevision:pins.revision,
    planDigest:p.digest,beforeDigest:p.beforeDigest,afterDigest:p.afterDigest,
    rowsRead:reads,rowsWritten:ack.rowsWritten,ddlBatches:1,defaultOff:true,parkingRequests:0,existingPracticesAndAttendancesPreserved:true,
    bookmarkVerified:true,workerInvocations:0,deploymentPosts:0,retryAllowed:false});
   if(lockMode)return Object.freeze({state:'participation-lock-schema-verified',activeVersion:19,applicationRevision:appTarget,
    planDigest:p.digest,beforeDigest:p.beforeDigest,afterDigest:p.afterDigest,
    rowsRead:reads,rowsWritten:ack.rowsWritten,ddlBatches:1,defaultOff:true,existingPracticesAndAttendancesPreserved:true,
    bookmarkVerified:true,workerInvocations:0,deploymentPosts:0,retryAllowed:false});
   return Object.freeze({state:entryMode?'entry-schema-verified':'receipt-schema-verified',version:13,tables:entryMode?87:61,objectsBefore:entryMode?178:166,objectsAfter:entryMode?253:178,ddlBatches:1,rowsRead:reads,rowsWritten:ack.rowsWritten,accountingAuditPreserved:true,bookmarkVerified:true,...(entryMode?{friendshipAndTicketJournalPreserved:true,publicationAllowed:false}:{}),workerInvocations:0,deploymentPosts:0,retryAllowed:false});
  }catch(e){report('STOP',{state:sent?(acked?'acknowledged-readback-incomplete':'sent-ack-unconfirmed'):'not-sent',retryAllowed:false});if(sent)need(false,'RESULT_UNKNOWN_NO_RETRY');throw e}
 };
}
async function execute({env,auth,fetcher=fetch,clock=Date.now,report=()=>{}}={}){
 need(approvals.has(auth),'AUTH');const scope=auth.claim();
 const account=env.ZS_APP_PROD_ACCOUNT_ID,token=env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken=env.ZS_APP_PROD_ZONE_READ_TOKEN,analytics=env.ZS_APP_PROD_ANALYTICS_TOKEN,seed=env.ZS_APP_PROD_KEY_SEED;
 need(/^[a-f0-9]{32}$/.test(account||'')&&account!=='5817f07a73dbb56011012074ce1b11c5'&&[token,zoneToken,analytics].every(x=>/^\S{20,500}$/.test(x||''))&&/^[A-Za-z0-9_-]{43,128}$/.test(seed||'')&&scope.revision===env.GITHUB_SHA,'CONFIG');
 const root='https://api.cloudflare.com/client/v4/',prefix=root+'accounts/'+account+'/',wl='workers/workers?page=1&per_page=100',sp='workers/scripts/'+spec.worker,queryUrl=prefix+'d1/database/'+apac.database+'/query',bookmarkUrl=prefix+'d1/database/'+apac.database+'/time_travel/bookmark',zoneUrl=root+'zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal';
 const start=clock(),day=new Date(start).toISOString().slice(0,10),tick=()=>{const n=clock();need(n>=start&&n-start<300000&&new Date(n).toISOString().slice(0,10)===day,'WINDOW');return n};
 const fixedBody=JSON.stringify({batch:planFor().batch}),readBody=JSON.stringify({batch:snapshotPlan().batch}),postBody=JSON.stringify({batch:snapshotPlan(true).batch}),headers={authorization:'Bearer '+token,'content-type':'application/json'};
 let calls=0,workerId=null,workerVersion=null,receipt=null,measuring=false,reading=false,armed=false,sent=false,bookmarkCalls=0,readCalls=0,mutationHeaders=null,sqlSample=null,quota=null,onDispatch=null;
 const rate=createBoundedReadRate({report});
 const send=async(url,o)=>{
  tick();need(++calls<=limits.maxCfCalls&&o?.redirect==='manual','HTTP_SCOPE');
  if(o.method==='GET')need(o.body===undefined&&(url.startsWith(prefix)||url===zoneUrl),'GET_SCOPE');
  else if(o.method==='POST'&&url===root+'graphql')need(measuring&&o.headers?.authorization==='Bearer '+analytics,'QUOTA_SCOPE');
  else if(o.method==='POST'&&url===queryUrl){
   need(o.headers?.authorization==='Bearer '+token,'SQL_SCOPE');
   const read=reading&&o.body===(sent?postBody:readBody);
   if(!read)need(armed&&!sent&&o.body===fixedBody&&typeof onDispatch==='function','DDL_SCOPE');
   const r=await dispatchSql({sample:sqlSample,clock:tick,assertLocal:auth.local,reserve:rate.before,room:()=>verifyQuota(quota,tick()),dispatch:()=>{if(!read){onDispatch();sent=true;armed=false}},fetcher:()=>fetcher(url,o)});
   need(r?.ok===true&&r.redirected===false&&r.headers?.get('retry-after')==null,'HTTP');return r;
  }else need(false,'HTTP_SCOPE');
  const r=await fetcher(url,o);need(r?.ok===true&&r.redirected===false&&r.headers?.get('retry-after')==null,'HTTP');return r;
 };
 const get=createClient({account,token,zoneToken,closureReadOnly:true,boundedReadRate:rate,fetcher:send,clock:tick,report});
 const getResult=async path=>(await get({path})).result;
 const checkWorker=w=>{need(w?.name===spec.worker&&targetCommitment({accountId:account,workerId:w.id,databaseId:apac.sourceDb})===targetHash&&(!workerId||w.id===workerId)&&w.subdomain?.enabled===true&&w.subdomain?.previews_enabled===false&&w.observability?.enabled===false&&w.logpush===false,'WORKER');workerId=w.id;return w};
 const observe=async()=>{
  checkWorker(complete(await get({path:wl}),1)[0]);verifyDatabases(await get({path:'d1/database?page=1&per_page=100'}));
  const versions=complete(await get({path:'workers/workers/'+workerId+'/versions?page=1&per_page=100'}),pins.versionCount),v=versions.find(x=>x.number===pins.version);
  need(uuid(v?.id)&&versionHash(v.id)===pins.versionHash&&(!workerVersion||v.id===workerVersion),'VERSION');workerVersion=v.id;
  const ds=await getResult(sp+'/deployments?page=1&per_page=100'),d=ds?.deployments?.[0];
  need(ds?.deployments?.length===pins.deploymentCount&&uuid(d?.id)&&deploymentCommitment(d.id)===pins.deploymentHash&&d.versions?.length===1&&d.versions[0].version_id===v.id&&d.versions[0].percentage===100,'DEPLOYMENT');
  const active=await getResult(sp+'/versions/'+v.id),settings=await getResult(sp+'/settings'),sub=await getResult(sp+'/subdomain');
  need(sub?.enabled===true&&sub.previews_enabled===false,'PUBLIC_SURFACE');
  if(entryMode){const cron=await getResult(sp+'/schedules');need(Array.isArray(cron?.schedules)&&same(cron.schedules.map(x=>x.cron).sort(),['0 15 * * *','0-9 3 * * *']),'ENTRY_CRON');}
  const observed=verifyLiveBindings(active,settings);
  if(receipt)need(receipt.receiptUrl===observed.receiptUrl&&sameNormalizedBindings(receipt.bindings,observed.bindings),'BINDING_CHANGED');else receipt=observed;
  return {verified:true,versionHash:pins.versionHash,deploymentHash:pins.deploymentHash};
 };
 const bounded=async(url,o,credential)=>{rate.before();const r=await send(url,o);rate.after({headers:r.headers,credential,status:r.status});return r};
 const fresh=async()=>{const r=await bounded(prefix+wl,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)},'bootstrap');const at=tick(),b=await r.json();checkWorker(complete(b,1)[0]);const s=rateSample(r.headers,at);requireFresh(s,tick());return s};
 const read=async(after)=>{
  need(after===sent,'READ_PHASE');
  need(++readCalls===(sent?2:1)&&!reading,'READ_SCOPE');
  await auth.check();verifyQuota(quota,tick());sqlSample=await fresh();reading=true;
  try{const r=await send(queryUrl,{method:'POST',redirect:'manual',headers,body:after?postBody:readBody,signal:AbortSignal.timeout(30000)});rate.after({headers:r.headers,credential:'bootstrap',status:r.status});const raw=await r.text();need(Buffer.byteLength(raw)<=12*1024*1024,'READ_SIZE');return JSON.parse(raw)}finally{reading=false;sqlSample=null}
 };
 const bookmark=async(...args)=>{
  need(args.length===0&&++bookmarkCalls<=(sent?4:2),'BOOKMARK_SCOPE');
  const r=await bounded(bookmarkUrl,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)},'bootstrap'),b=await r.json();
  need(b?.success===true&&(b.errors==null||empty(b.errors))&&validBookmark(b.result?.bookmark),'BOOKMARK');return b.result.bookmark;
 };
 const measure=async()=>{
  need(!measuring&&!sent,'QUOTA_SCOPE');measuring=true;
  try{
   const fence=createReadOnlyFetch(account,(url,o)=>bounded(url,o,'analytics'),buildPlan());
   quota=await checkQuota({account,token:analytics,fetcher:fence.read,now:tick()});verifyQuota(quota,tick());report('D1_QUOTA_VERIFIED',{rowsRead:quota.rowsRead,rowsWritten:quota.rowsWritten,workerInvocationsPlanned:0});return quota;
  }finally{measuring=false}
 };
 const probe=async()=>{
  need(receipt!==null&&!sent,'RECEIPT_SCOPE');
  // No receipt API interaction for the schedule/attendance-only schema job.
  if(scheduleMode)return true;
  const {createReceiptGasStore}=await import('../d1-staging/app-native/receipt-gas-store.mjs');
  const store=createReceiptGasStore({url:receipt.receiptUrl,key:receiptKey(seed)});
  return verifyReceiptCompatibility({bindings:receipt.bindings,store,report:n=>report(n,{})});
 };
 const write=async(batch,pre,mark)=>{
  need(!sent&&!armed&&JSON.stringify({batch})===fixedBody&&typeof mark==='function','DDL_SCOPE');requireFresh(pre,tick());auth.local();
  sqlSample=pre;onDispatch=mark;armed=true;
  try{
   const r=await send(queryUrl,{method:'POST',redirect:'manual',headers,body:fixedBody,signal:AbortSignal.timeout(30000)});
   mutationRate(r.headers,pre,report,0);rate.afterMutation({headers:r.headers,status:r.status,globalName:pre.name});mutationHeaders=r.headers;
   const raw=await r.text();need(Buffer.byteLength(raw)<=12*1024*1024,'DDL_SIZE');return JSON.parse(raw);
  }finally{armed=false;sqlSample=null;onDispatch=null}
 };
 const bracket=async pre=>{need(sent&&mutationHeaders!==null,'DDL_SCOPE');confirmBracket(pre,await fresh(),report);return true};
 const protect=(point,proof)=>sealRecoveryPoint(seed,scope,Number(env.GITHUB_RUN_ID),point,proof);
 const result=await createSequence({observe,probe,measure,read,bookmark,protect,authorize:auth.check,fresh,write,bracket,clock:tick,report})();
 need(sent&&readCalls===2&&bookmarkCalls===4,'FINAL');return {...result,apiCalls:calls};
}
async function main(){
 const env=process.env;need(env.GITHUB_EVENT_PATH&&fs.statSync(env.GITHUB_EVENT_PATH).size<=1048576,'EVENT');
 const event=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8'));
 const auth=await authorize({env,event,proveMain:createMainProof(execFileSync)});
 const result=await execute({env,auth,report:(n,d)=>{
  const line=(parkingMode?'PRODUCTION_PARKING_SCHEMA_PHASE ':lockMode?'PRODUCTION_PARTICIPATION_LOCK_SCHEMA_PHASE ':entryMode?'PRODUCTION_ENTRY_SCHEMA_PHASE ':'PRODUCTION_RECEIPT_SCHEMA_PHASE ')+n+' '+JSON.stringify(d??{});
  if(n==='RECOVERY_POINT_VERIFIED')return new Promise((resolve,reject)=>process.stdout.write(line+'\n',e=>e?reject(e):resolve(true)));
  console.log(line);
 }});
 console.log((parkingMode?'PRODUCTION_PARKING_SCHEMA_RESULT ':lockMode?'PRODUCTION_PARTICIPATION_LOCK_SCHEMA_RESULT ':entryMode?'PRODUCTION_ENTRY_SCHEMA_RESULT ':'PRODUCTION_RECEIPT_SCHEMA_RESULT ')+JSON.stringify(result));
}
return Object.freeze({scopeFor,snapshotPlan,verifySnapshot,verifyLiveBindings,readBudget,dispatchSql,createSequence,authorize,execute,sealRecoveryPoint,openRecoveryPoint,main});
}
const receipt=schemaExecutor('receipt'),entry=schemaExecutor('entry'),lock=schemaExecutor('participation-lock'),parking=schemaExecutor('parking');
if(require.main===module)(process.env.GITHUB_JOB==='prepare_parking_schema'?parking:process.env.GITHUB_JOB==='prepare_participation_lock_schema'?lock:process.env.GITHUB_JOB==='prepare_entry_schema'?entry:receipt).main().catch(e=>{console.error(/^PRODUCTION_(?:RECEIPT_SCHEMA_EXECUTION|PARTICIPATION_LOCK_SCHEMA|PARKING_SCHEMA)_NO_GO_[A-Z_]+$/.test(e?.message||'')?e.message:'PRODUCTION_RECEIPT_SCHEMA_EXECUTION_NO_GO_STOP');process.exitCode=1});
module.exports={...receipt,entry,lock,parking};

