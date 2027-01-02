'use strict';
// Fixed T01 install coordinator: reuse production ledger transport admission,
// exact protected active worker proof, same measured rate/quota. No fetch defaults.
const crypto=require('node:crypto'),planner=require('./q29-production-entry-capacity.cjs'),stage=require('./q29-stage-entry-capacity.cjs');
const fail=s=>{throw Error('T01_PRODUCTION_INSTALL_'+s)},hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const {MAX_READ,MAX_WRITE}=stage;
const ARCHIVE_REST_CEILING=1100;
// One bounded aggregate query. No records or payload bytes leave the runner.
const archiveTables=require('./tournament-entry-deployment-witness.cjs').expectedEntrySchema('current').filter(x=>x[0]==='table').map(x=>x[1]).sort();
const archiveBudgetQuery=()=>stage.q('SELECT '+archiveTables.map((t,i)=>'(SELECT COUNT(*) FROM (SELECT 1 FROM '+t+' LIMIT 5001)) AS t'+i).join(',')+','+['app_entry_guidance_originals','app_entry_originals','app_entry_submission_copies'].map(t=>'(SELECT COALESCE(SUM(length(file_base64)),0) FROM '+t+')').join('+')+' AS bytes');
function estimateArchiveRest(rows,{budget=Infinity}={}){
 if(!(budget===Infinity||Number.isSafeInteger(budget)&&budget>=0))fail('ARCHIVE_BUDGET');
 const r=rows?.[0];if(rows?.length!==1||!r||Object.keys(r).length!==archiveTables.length+1||!Number.isSafeInteger(r.bytes)||r.bytes<0||r.bytes>4*262144000/3+1600)fail('ARCHIVE_BUDGET');
 const counts=archiveTables.map((t,i)=>r['t'+i]);
 if(counts.some(n=>!Number.isSafeInteger(n)||n<0||n>5000))fail('ARCHIVE_BUDGET');
 const files=archiveTables.reduce((n,t,i)=>n+(['app_entry_guidance_originals','app_entry_originals','app_entry_submission_copies'].includes(t)?counts[i]:0),0);
 if(files>400)fail('ARCHIVE_BUDGET');
 const pages=counts.reduce((n,x)=>n+Math.ceil(x/16),0),guards=archiveTables.length+pages,rawGuardMinimum=files+Math.ceil(r.bytes/60000);
 // The current direct plan allows at most floor((300-50-4-9-13)/2)
 // metadata guards. Every table/page contributes at least one; every raw
 // file contributes its length guard and at least ceil(total bytes/60000)
 // equality guards. Reject an impossible direct plan before reading files.
 const impossibleDirect=r.bytes>3*1024*1024||guards>112||2*guards+rawGuardMinimum+50+4+9+13>300;
 // Production only: one fixed COUNT batch and one metadata-only manifest
 // batch. Pages and file payloads still read individually. Strict full
 // pages are required, so ceil(rows/16) is a real bound. Current witness
 // has 5 exact reads; post capacity-upload has 11 exact reads. Include
 // fence guard, relation batch, counts and manifests, and trailing fence
 // guard for frozen snapshots. Direct fallback reserves a fourth snapshot.
 const current=5+4+pages+files, frozen=current+1, post=11+4+pages+files;
 const directCalls=3*(2*current+frozen+post)+90,fencedCalls=3*(current+frozen+post)+90;
 const fenceRemainingCalls=3*(frozen+post)+60,installRemainingCalls=3*post+40;
 const preferFence=impossibleDirect||directCalls>budget&&fencedCalls<=budget,archiveCalls=preferFence?fencedCalls:directCalls;
 // +90 covers fixed non-snapshot physical requests conservatively:
 // initial surface/db/quota/aggregate/bookmarks <=11; all four possible
 // extra planner catalog/certificate reads <=18; two actual writes plus
 // known pre-install refusal/cleanup preflight <=27; final surface/quota
 // <=5; periodic quota pair (10 minute window, >60s interval) <=20.
 // 81 total worst-case sum, rounded up; provider account rate remains measured. Existing physical 1100/70 cap remains.
 return Object.freeze({archiveCalls,files,bytes:r.bytes,pages,rows:counts.reduce((n,x)=>n+x,0),preferFence,directCalls,fencedCalls,fenceRemainingCalls,installRemainingCalls});
}
function makeInstall({authorize,measure,readSurface,readDatabase,readBookmark,sendBatch,reserveArchive,clock=Date.now,report=()=>{}}={}){
 if([authorize,authorize?.assertLocal,measure,readSurface,readDatabase,readBookmark,sendBatch,reserveArchive,clock,report].some(v=>typeof v!=='function'))fail('SCOPE');
 let consumed=false;
 return async function install(){
  if(consumed)fail('CONSUMED_NO_RETRY');consumed=true;
  const start=clock(),day=new Date(start).toISOString().slice(0,10);
  let rowsRead=0,rowsWritten=0,phase='preflight',fenceSent=false,fenced=false,installSent=false,cleanupSent=false;
  const now=()=>{const n=clock();if(!Number.isSafeInteger(n)||n<start||n-start>600000||new Date(n).toISOString().slice(0,10)!==day)fail('WINDOW');return n;};
  const auth=async()=>{now();if(await authorize()!==true)fail('AUTH');};
  const freshQuota=async()=>{await auth();const q=await measure();require('./app-native-production-measured-quota.cjs').verifyCombinedQuota(q,now());if(q.d1.rowsRead+MAX_READ>=3500000||q.d1.rowsWritten+MAX_WRITE>=70000)fail('RESERVE');return q;};
  // readSurface supplies the existing normal deployment observation's exact
  // worker/database/version/deployment identity, DO active and ledger state.
  const surface=await readSurface(),sameSurface=async()=>{if(JSON.stringify(await readSurface())!==JSON.stringify(surface))fail('SURFACE_CHANGED');};
  if(surface?.mode!=='certified'||surface.doActive!==true||surface.activeVersion!==34||typeof surface.versionHash!=='string'||typeof surface.deploymentHash!=='string')fail('SURFACE');
  const db=await readDatabase();
  if(db?.targetVerified!==true||!Number.isSafeInteger(db.file_size)||db.file_size<0||db.file_size>400000000)fail('DB_SIZE');
  let quota=await freshQuota();
  async function batch(plan,write=null){
   stage.checkBatch(plan);
   if(!write&&plan.some(p=>!(/^SELECT /i.test(p.sql)||/^WITH manifest AS /.test(p.sql))||p.sql.includes(';')))fail('READ_SCOPE');
   if(!plan.length||rowsRead>=MAX_READ||rowsWritten>=MAX_WRITE)fail('BATCH_RESERVE');
   // A verified fence can be cleared by the pre-existing exact cleanup
   // route before install is sent. Do not spend its physical request
   // reserve on another read (3 bracket requests + possible quota pair).
   if(fenced&&!installSent&&!cleanupSent&&!write&&reserveArchive(16,'fenced-read')!==true)fail('ARCHIVE_BUDGET');
   if(write==='cleanup'&&reserveArchive(8,'cleanup')!==true)fail('ARCHIVE_BUDGET');
   // Before the install preflight itself consumes the three surface and
   // two quota reads, preserve the sixteen-request guarded-read reserve.
   // A known refusal then leaves all eight exact cleanup calls available.
   if(write==='install'&&fenced&&reserveArchive(21,'fenced-install-preflight')!==true)fail('ARCHIVE_BUDGET');
   if(write){
    await auth();await sameSurface();quota=await freshQuota();await auth();
    if(rowsRead>=MAX_READ/2&&write!=='cleanup')fail('BATCH_RESERVE');
    if(write==='fence'||write==='install'){
     const e=estimateArchiveRest((await batch([archiveBudgetQuery()]))[0]),required=write==='fence'?e.fenceRemainingCalls:e.installRemainingCalls,pass=reserveArchive(required,write)===true;
     report('T01_PRODUCTION_ARCHIVE_MUTATION_BUDGET',{phase:write,estimatedRemainingCalls:required,files:e.files,rows:e.rows,pages:e.pages,decision:pass?'PASS':'STOP'});
     if(!pass)fail('ARCHIVE_BUDGET');
    }
    if(write==='fence'){if(fenceSent||installSent||cleanupSent)fail('FENCE_REPEAT');fenceSent=true;}
    else if(write==='install'){if(installSent||cleanupSent||fenceSent&&!fenced)fail('INSTALL_REPEAT');installSent=true;}
    else if(write==='cleanup'){if(!fenced||cleanupSent||installSent)fail('CLEANUP_SCOPE');cleanupSent=true;}
    else fail('WRITE_SCOPE');
    phase=write;report('T01_PRODUCTION_'+write.toUpperCase()+'_INTENT',{digest:hash(JSON.stringify(plan)),statements:plan.length});
   }
   if(!write&&now()-Date.parse(quota.d1.observedAt)>60000)quota=await freshQuota();
   // Existing transport revalidates permit, rate bracket and exact request
   // before dispatch; query errors after mutation are terminal.
   const b=await sendBatch(plan,write),rs=b?.result;
   if(b?.success!==true||b.errors!=null&&(!Array.isArray(b.errors)||b.errors.length)||!Array.isArray(rs)||rs.length!==plan.length)fail('BATCH_RESULT');
   for(const [i,r] of rs.entries()){
    if(r?.success!==true||!Array.isArray(r.results)||!Number.isSafeInteger(r.meta?.rows_read)||r.meta.rows_read<0||!Number.isSafeInteger(r.meta?.rows_written)||r.meta.rows_written<0||!write&&r.meta.rows_written!==0||plan[i].sql.endsWith('END AS authorized')&&(r.results.length!==1||r.results[0].authorized!==1))fail('BATCH_RESULT');
    rowsRead+=r.meta.rows_read;rowsWritten+=r.meta.rows_written;
   }
   if(rowsRead>MAX_READ||rowsWritten>MAX_WRITE)fail('BATCH_RESERVE');
   if(write)report('T01_PRODUCTION_'+write.toUpperCase()+'_ACK_NOT_FINAL',{rowsRead,rowsWritten});
   return rs.map(x=>x.results);
  }
  const read=plan=>batch(plan);
  try{
   let ready;
   // Preflight only aggregate encoded archive size (no payload/count details
   // leave this runner). A large archive selects the existing bounded
   // fence before expensive exact-byte direct planning.
   const aggregate=(await read([archiveBudgetQuery()]))[0];
   let estimate=estimateArchiveRest(aggregate),budgetPass=reserveArchive(estimate.archiveCalls,'initial')===true;
   // If direct's conservative fallback bound cannot fit, the already
   // approved archive fence may fit under exactly the same remaining cap.
   if(!budgetPass&&!estimate.preferFence&&reserveArchive(estimate.fencedCalls,'initial')===true){estimate=estimateArchiveRest(aggregate,{budget:estimate.fencedCalls});budgetPass=true;}
   report('T01_PRODUCTION_ARCHIVE_BUDGET',{estimatedCalls:estimate.archiveCalls,files:estimate.files,rows:estimate.rows,pages:estimate.pages,preferFence:estimate.preferFence,decision:budgetPass?'PASS':'STOP'});
   if(!budgetPass)fail('ARCHIVE_BUDGET');
   // Use direct exact byte guards if the existing archive fits. Only the
   // explicit planner-size failure can select the fenced path; unrelated
   // integrity/authorization/API failures cannot initiate writes.
   try{if(!estimate.preferFence)ready=await planner.prepare(read);}
   catch(e){
    if(!['T01_STAGE_RAW_BATCH_CAP_FENCE_REQUIRED','T01_STAGE_BATCH_CAP_EARLY','T01_STAGE_BATCH_CAP'].includes(e?.message))throw e;
   }
   const at=new Date(now()).toISOString(),p=await readBookmark(at),p2=await readBookmark(at);
   if(typeof p!=='string'||!/^[-A-Za-z0-9_]{10,200}$/.test(p)||p!==p2)fail('BACKUP');
   report('T01_PRODUCTION_RESTORE_POINT',{at,digest:hash(p)});
   if(!ready){
    const beforeFence=await planner.observe(read,{archive:true});if(beforeFence.state!=='not-installed')fail('FENCE_PRECONDITION');
    report('T01_PRODUCTION_PRE_FENCE_BASELINE',{digest:beforeFence.digest,count:beforeFence.count,raw:beforeFence.raw});
    await batch(planner.makeFence().plan,'fence');fenced=true;
    try{ready=await planner.prepare(read,{frozen:true});if(ready.before.digest!==beforeFence.digest||ready.before.count!==beforeFence.count||ready.before.raw!==beforeFence.raw)fail('FENCE_ARCHIVE_CHANGED');}
    catch(e){if(!installSent)await batch(planner.clearFence().plan,'cleanup');throw e;}
   }
   const prior=ready.before;
   report('T01_PRODUCTION_ARCHIVE_BASELINE',{digest:prior.digest,count:prior.count,raw:prior.raw});
   try{await batch(ready.plan,'install');}
   catch(e){
    // Known budget refusal before dispatch may clear only our verified
    // fence via the existing cleanup route. Unknown results are never retried.
    if(fenced&&!installSent&&e?.message==='T01_PRODUCTION_INSTALL_ARCHIVE_BUDGET')await batch(planner.clearFence().plan,'cleanup');
    throw e;
   }
   const result=await planner.inspect(read,prior);
   if(result.state!=='installed'||result.ledgerCertified!==true)fail('POSTCHECK');
   await sameSurface();await freshQuota();await auth();
   return Object.freeze({state:'installed',files:result.count,raw:result.raw,digest:result.digest,rowsRead,rowsWritten,fenceUsed:fenceSent,installAttempts:1,retryAllowed:false,automaticRollbackAllowed:false});
  }catch(e){
   if(fenceSent||installSent||cleanupSent){report('T01_PRODUCTION_INSTALL_STOP_NO_RETRY',{phase,fenceSent,installSent,cleanupSent,rowsRead,rowsWritten,retryAllowed:false});fail('RESULT_UNKNOWN_NO_RETRY');}
   throw e;
  }
 };
}
// Q29 A03 fixed successor. Offline coordinator only until the exact V35
// running-version proof and a NEW per-run owner permit are independently
// connected to this operation by the existing production workflow.
const INDEX_SOURCE_REVISION='4e60aa5a9a1723c52d24ae22e2d9e93c85771fb2';
const INDEX_SOURCE_VERSION=35;
const INDEX_MODE='q29-a03-read-index-v1';
const indexHex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const indexKeys=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===keys.slice().sort().join(',');
const ixFail=c=>{throw Error('T01_PRODUCTION_INSTALL_READ_INDEX_'+c);};
const v35Keys=['applicationRevision','activeVersion','versionHash','deploymentHash','packageDigest','assetDigest','namespaceHash','runtimeTargetHash','versionCount','deploymentCount'];
function validateReadIndexSource(p){
 if(!indexKeys(p,v35Keys)||p.applicationRevision!==INDEX_SOURCE_REVISION||p.activeVersion!==INDEX_SOURCE_VERSION||
  !['versionHash','deploymentHash','packageDigest','runtimeTargetHash'].every(k=>indexHex(p[k]))||
  p.assetDigest!=='4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99'||
  p.namespaceHash!=='4ae326bfe0e8146b2535cb70dc3832515bef3d21b4a4f20b36dcaee40305c8b3'||
  p.versionCount!==34||p.deploymentCount!==33)ixFail('V35_SOURCE');
 return Object.freeze({...p});
}
function readIndexPlan(counts){
 const i=require('./q29-read-index-catalog.cjs'),p=i.productionPlan(counts),n=counts.liffRows+counts.adminRows;
 const fences=p.plan.filter(s=>s.sql.includes(i.countSql));
 if(fences.length!==1||p.plan.filter(s=>s.sql.startsWith('CREATE INDEX ')).length!==2||p.plan.filter(s=>s.sql.startsWith('CREATE INDEX ')).some((s,k)=>s.sql!==i.definitions[k].sql))ixFail('PLAN_SCOPE');
 // Repeat the compact count guard after both CREATEs while still in the
 // same D1 transaction. No business DML, no third DDL/fence or cleanup.
 const plan=[...p.plan.slice(0,-1),fences[0],p.plan.at(-1)];
 stage.checkBatch(plan);
 return Object.freeze({...p,plan,digest:hash(JSON.stringify(plan)),reserve:Object.freeze({reads:8*n+20000,writes:2*n+1024}),remoteAuthorized:false,retryAllowed:false});
}
function makeReadIndexOperation({operation,source,authorize,authorizeWrite,measure,readSurface,readDatabase,readBookmark,sendBatch,reserve,clock=Date.now,report=()=>{}}={}){
 if(!['install','inspect'].includes(operation)||[authorize,authorize?.assertLocal,measure,readSurface,readDatabase,sendBatch,reserve,clock,report].some(v=>typeof v!=='function')||
  operation==='install'&&[authorizeWrite,readBookmark].some(v=>typeof v!=='function')||operation==='inspect'&&(authorizeWrite!==undefined||readBookmark!==undefined))ixFail('SCOPE');
 const pin=validateReadIndexSource(source),pl=require('./q29-read-index-catalog.cjs'),ledger=require('./q29-production-ledger-catalog.cjs'),verifyQuota=require('./app-native-production-measured-quota.cjs').verifyCombinedQuota;
 let consumed=false;
 return async()=>{
  if(consumed)ixFail('CONSUMED_NO_RETRY');consumed=true;
  const start=clock(),day=new Date(start).toISOString().slice(0,10);
  const now=()=>{const n=clock();if(!Number.isSafeInteger(n)||n<start||n-start>600000||new Date(n).toISOString().slice(0,10)!==day)ixFail('WINDOW');return n;};
  const auth=async()=>{now();if(await authorize()!==true)ixFail('AUTH');return now();};
  let rowsRead=0,rowsWritten=0,sent=false,readCalls=0,writeCalls=0,quota;
  const freshQuota=async()=>{await auth();const q=await measure(),n=now();verifyQuota(q,n);if(n-Date.parse(q.d1.observedAt)>60000||n-Date.parse(q.worker.observedAt)>60000||q.d1.rowsRead+MAX_READ>=3500000||q.d1.rowsWritten+MAX_WRITE>=70000)ixFail('QUOTA_RESERVE');return q;};
  const surfaceProof=async()=>{await auth();const s=await readSurface();if(!indexKeys(s,[...v35Keys,'mode','doActive','targetVerified','configurationDigest'])||
    s.mode!=='certified'||s.doActive!==true||s.targetVerified!==true||!indexHex(s.configurationDigest)||v35Keys.some(k=>s[k]!==pin[k]))ixFail('SURFACE');return s.configurationDigest;};
  const surface=await surfaceProof(),sameSurface=async()=>{if(await surfaceProof()!==surface)ixFail('SURFACE_CHANGED');};
  const db=await readDatabase();if(!indexKeys(db,['targetVerified','file_size'])||db.targetVerified!==true||!Number.isSafeInteger(db.file_size)||db.file_size<0||db.file_size>400000000)ixFail('DB_SIZE');
  quota=await freshQuota();
  async function batch(plan,write=false){
   stage.checkBatch(plan);
   if(rowsRead>=MAX_READ||rowsWritten>=MAX_WRITE||!plan.length||write&&(operation!=='install'||sent||writeCalls!==0)||!write&&plan.some(s=>!s.sql.startsWith('SELECT ')||s.sql.includes(';')))ixFail('BATCH_SCOPE');
   if(!write&&now()-Date.parse(quota.d1.observedAt)>60000)quota=await freshQuota();
   if(await reserve(write?'write':'read',plan.length)!==true)ixFail('REST_RESERVE');
   await auth();authorize.assertLocal();if(write){sent=true;writeCalls++;}else readCalls++;
   const body=await sendBatch(plan,write?'install':null),rs=body?.result;
   if(body?.success!==true||body.errors!=null&&(!Array.isArray(body.errors)||body.errors.length)||!Array.isArray(rs)||rs.length!==plan.length)ixFail('BATCH_RESULT');
   for(const [j,r] of rs.entries()){
    const ddl=write&&pl.definitions.some(d=>d.sql===plan[j].sql);
    if(r?.success!==true||!Array.isArray(r.results)||!Number.isSafeInteger(r.meta?.rows_read)||r.meta.rows_read<0||!Number.isSafeInteger(r.meta?.rows_written)||r.meta.rows_written<0||!ddl&&r.meta.rows_written!==0||
      plan[j].sql.endsWith('END AS authorized')&&(r.results.length!==1||r.results[0].authorized!==1))ixFail('BATCH_RESULT');
    rowsRead+=r.meta.rows_read;rowsWritten+=r.meta.rows_written;
   }
   if(rowsRead>MAX_READ||rowsWritten>MAX_WRITE)ixFail('BATCH_RESERVE');
   return body;
  }
  const rawQuery=pl.productionRawQuery();
  if(rawQuery.sql!=='SELECT type,name,tbl_name,sql FROM sqlite_master ORDER BY rowid LIMIT 512'||rawQuery.params.length!==0)ixFail('CATALOG_SCOPE');
  async function inventory(withCounts=false){
   const body=await batch([rawQuery,ledger.stateQuery,...(withCounts?[stage.q(pl.countSql)]:[])]);
   const catalog={success:body.success,errors:body.errors,result:[body.result[0]]};
   ledger.verifyCertifiedState({success:body.success,errors:body.errors,result:[body.result[1]]});
   const v=pl.verifyProductionCatalog(catalog);
   const counts=withCounts?body.result[2].results:null;
   if(withCounts&&(!Array.isArray(counts)||counts.length!==1))ixFail('COUNTS');
   return {catalog:v,counts:counts?.[0]??null};
  }
  try{
   if(operation==='inspect'){
    const r=await inventory();await sameSurface();await auth();
    return Object.freeze({state:r.catalog.readIndexMode==='installed'?'installed-retain-v35':'absent-no-retry',catalogDigest:r.catalog.catalogDigest,rowsRead,rowsWritten,readCalls,writeCalls,retryAllowed:false,automaticRollbackAllowed:false,remoteAuthorized:false});
   }
   const before=await inventory(true);
   if(before.catalog.readIndexMode!=='absent')ixFail('PRECONDITION');
   const p=readIndexPlan(before.counts);
   const reserveOk=()=>rowsRead+p.reserve.reads<MAX_READ&&rowsWritten+p.reserve.writes<MAX_WRITE&&quota.d1.rowsRead+p.reserve.reads<3500000&&quota.d1.rowsWritten+p.reserve.writes<70000;
   if(!reserveOk())ixFail('PLAN_RESERVE');
   const at=new Date(now()).toISOString(),a=await readBookmark(at),b=await readBookmark(at);
   if(typeof a!=='string'||!/^[-A-Za-z0-9_]{10,200}$/.test(a)||a!==b)ixFail('BACKUP');
   report('Q29_PRODUCTION_READ_INDEX_RESTORE_POINT',{at,digest:hash(a)});
   await sameSurface();quota=await freshQuota();await auth();
   if(!reserveOk())ixFail('PLAN_RESERVE');
   const intent=Object.freeze({mode:INDEX_MODE,purpose:'install-two-fixed-indexes',applicationRevision:pin.applicationRevision,sourceVersionHash:pin.versionHash,sourceDeploymentHash:pin.deploymentHash,runtimeTargetHash:pin.runtimeTargetHash,beforeDigest:p.beforeDigest,afterDigest:p.afterDigest,planDigest:p.digest});
   if(await authorizeWrite(intent)!==true)ixFail('WRITE_AUTHORITY');
   await auth();authorize.assertLocal();
   report('Q29_PRODUCTION_READ_INDEX_INTENT_ONCE',{...intent,statements:p.plan.length,reserve:p.reserve});
   await batch(p.plan,true);
   const post=await inventory();
   if(post.catalog.readIndexMode!=='installed'||post.catalog.catalogDigest!==p.afterDigest)ixFail('POSTCHECK');
   await sameSurface();quota=await freshQuota();await auth();
   if(writeCalls!==1)ixFail('POSTCHECK');
   return Object.freeze({state:'installed-retain-v35',beforeDigest:p.beforeDigest,afterDigest:p.afterDigest,rowsRead,rowsWritten,readCalls,writeCalls,retryAllowed:false,automaticRollbackAllowed:false,remoteAuthorized:false});
  }catch(e){
   if(sent){report('Q29_PRODUCTION_READ_INDEX_RESULT_UNKNOWN_NO_RETRY',{rowsRead,rowsWritten,readCalls,writeCalls,retryAllowed:false});ixFail('RESULT_UNKNOWN_NO_RETRY');}
   throw e;
  }
 };
}
module.exports={makeInstall,archiveBudgetQuery,estimateArchiveRest,ARCHIVE_REST_CEILING,INDEX_SOURCE_REVISION,INDEX_SOURCE_VERSION,INDEX_MODE,validateReadIndexSource,readIndexPlan,makeReadIndexOperation};
