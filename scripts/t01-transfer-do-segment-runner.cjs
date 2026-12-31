'use strict';
// Pure orchestration. No network client, secret, filesystem, or provider entry point.
const {createHash,randomBytes}=require('node:crypto');
const planModule=require('../candidate/scripts/t01-transfer-plan.cjs'),load=require('../candidate/scripts/t01-stage-load-evidence.cjs');
const legacy=require('../candidate/scripts/t01-isolated-runner.cjs');
const fail=x=>{throw Error('T01_TRANSFER_'+x+'_NO_RETRY');};
const sha=x=>createHash('sha256').update(x).digest('hex');
const hex=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x);
const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const same=(a,b)=>stable(a)===stable(b);
const WORKER='zenryoku-smash-t01-transfer-isolated',ORIGIN=load.ORIGIN,GROUP=16,ACCOUNT='5817f07a73dbb56011012074ce1b11c5';
const bounded=async(f,ms)=>{let t;try{return await Promise.race([Promise.resolve().then(f),new Promise((_,no)=>{t=setTimeout(()=>no(Error('T01_TRANSFER_TIMEOUT_NO_RETRY')),ms)})]);}finally{clearTimeout(t)}};
const extraPlan=[
 {name:'applicationOps',sql:'SELECT operation_id,application_id,response_json FROM app_entry_operations ORDER BY operation_id',params:[]},
 {name:'uploads',sql:'SELECT upload_id,actor_member_id,target_id,purpose,expected_version,manifest_hash,created_at,expires_at,state FROM app_entry_upload_sets ORDER BY upload_id',params:[]},
 {name:'uploadFiles',sql:'SELECT upload_id,file_no,kind,size_bytes,expected_hash,chunk_count FROM app_entry_upload_files ORDER BY upload_id,file_no',params:[]},
 {name:'uploadChunks',sql:'SELECT upload_id,file_no,chunk_no,size_bytes,digest FROM app_entry_upload_chunks ORDER BY upload_id,file_no,chunk_no',params:[]},
 {name:'uploadProofs',sql:'SELECT upload_id,file_no,chunk_no,chunk_digest FROM app_entry_upload_proofs ORDER BY upload_id,file_no,chunk_no',params:[]},
 {name:'uploadSeals',sql:'SELECT upload_id,file_no,content_hash FROM app_entry_upload_seals ORDER BY upload_id,file_no',params:[]}
];
const snapshotPlan=id=>[...legacy.snapshotPlan(id),...extraPlan];
const splitSnapshot=rows=>Object.fromEntries(Object.entries(rows).filter(([k])=>!extraPlan.some(x=>x.name===k)));
function checkedSnapshot(rows,id,rev){
 if(!rows||!same(Object.keys(rows).sort(),snapshotPlan(id).map(x=>x.name).sort()))fail('SNAPSHOT_FIELDS');
 legacy.checkedSnapshot(splitSnapshot(rows),id,rev);
 for(const k of extraPlan.map(x=>x.name)){
  if(!Array.isArray(rows[k])||rows[k].length>200)fail('SNAPSHOT_LIMIT');
  for(const r of rows[k])if(!r||typeof r!=='object'||Object.hasOwn(r,'upload_id')&&!r.upload_id.startsWith(id+'-')||Object.hasOwn(r,'operation_id')&&!r.operation_id.startsWith(id+'-')||Object.hasOwn(r,'target_id')&&![id,id+'-six',id+'-over',id+'-split',id+'-race'].includes(r.target_id))fail('SNAPSHOT_SCOPE');
 }
 return rows;
}
function matchedReceipt(s,a,data){
 const table=a.route==='tournament'?'operations':a.route==='application'?'applicationOps':'documents',r=s[table].filter(x=>x.operation_id===a.body.operationId);
 if(r.length!==1)return false;const j=JSON.parse(r[0].response_json);if(j._entryWriteVersion!==2)return false;delete j._entryWriteVersion;return same(j,data);
}
function validateInvocation(event,expected,pins){
 const req=event?.event?.request,res=event?.event?.response;
 if(event?.scriptName!==WORKER||event.scriptVersion?.id!==pins.version||event.outcome!=='ok'||req?.url!==ORIGIN+expected.path||req.method!==expected.method||req.headers?.['x-zs-t01-trace']!==expected.traceId||res?.status!==expected.status||!Number.isFinite(event.cpuTimeMs)||event.cpuTimeMs<0||event.cpuTimeMs>=8||!Number.isFinite(event.wallTimeMs)||event.wallTimeMs<0||event.wallTimeMs>15000)fail('INVOCATION');
 return {name:expected.name,traceId:expected.traceId,path:expected.path,method:expected.method,status:expected.status,cpuTimeMs:event.cpuTimeMs,wallTimeMs:event.wallTimeMs,role:expected.role};
}
async function runTransfer({scope,pins,request,measureGroup,readFixed,checkBoundary,fixtures=load.fixture(),clock=Date.now,mode='full',segmentId=null,priorSnapshotSha256=null,completedSegments=[],resumeFinalRead=false}){
 if(!['full','pdf-smoke','segment'].includes(mode)||!scope||scope.isolated!==true||scope.noOutboundLine!==true||!/^t01-fiction-[a-z0-9]{12}$/.test(scope.fixtureId??'')||pins?.worker!==WORKER||pins.origin!==ORIGIN||!uuid(pins.database)||!uuid(pins.deployment)||!uuid(pins.version)||!/^[0-9a-f]{40}$/.test(pins.revision??'')||[request,measureGroup,readFixed,checkBoundary,clock].some(f=>typeof f!=='function'))fail('SCOPE');
 const id=scope.fixtureId,fixtureRevision=scope.fixtureRevision??pins.revision;if(!/^[a-f0-9]{40}$/.test(fixtureRevision??''))fail('FIXTURE_REVISION');const base=planModule.fixedPlan({fixtureId:id,year:scope.year},fixtures),rawPlan=load.peakPlan({...scope,pins},fixtures),started=clock(),traces=new Set(),evidence=[],pending=[],routeSeen=new Set(),open=new Map(),auth={};
 let segment,segPlan;
 if(mode==='segment'){
  if(!hex(priorSnapshotSha256)||!Array.isArray(completedSegments)||new Set(completedSegments).size!==completedSegments.length||!completedSegments.includes('pdf-save-read'))fail('SEGMENT_PRIOR');
  const placeholder={tournamentId:id+'-split',fictional:true,splitCount:2,originalVersion:1,registrationVersion:1,originalHash:fixtures.manifest.xl,snapshotHash:'0'.repeat(64)};
  segPlan=planModule.fixedPlan({fixtureId:id,year:scope.year,splitProof:placeholder},fixtures);
  const specs=require('./t01-transfer-do-segment-plan.cjs').segmentPlan(segPlan);
  segment=specs.find(x=>x.id===segmentId);
  if(!segment||segmentId==='pdf-save-read'||completedSegments.includes(segmentId)||completedSegments.some(x=>!specs.some(y=>y.id===x))||segment.requires.some(x=>!completedSegments.includes(x)))fail('SEGMENT_ID');
 }
 if(resumeFinalRead&&(mode!=='segment'||segmentId!=='xlsx-split-read-race'))fail('RESUME_SCOPE');
 const plannedCalls=resumeFinalRead?28:mode==='pdf-smoke'?3+base.actions[0].prepare.length+1+base.actions[1].read.length:mode==='segment'?segment.calls:base.calls;
 let calls=0,groups=0,snapshots=0,stopped=false,last;
 const boundary=async phase=>{
  const x=await bounded(()=>checkBoundary({phase,pins,fixtureId:id,calls,groups,snapshots,plannedCalls,mode,groupMax:GROUP,elapsedMs:clock()-started,openUploads:[...open.values()].map(x=>({uploadId:x.id,expiresAt:x.expiresAt}))}),75000);
  if(x?.verified!==true||x.account!==ACCOUNT||x.worker!==WORKER||x.databaseId!==pins.database||x.revision!==pins.revision||x.version!==pins.version||x.deployment!==pins.deployment||x.workersDev!==false||x.previewUrls!==false||x.routes!==0||x.crons!==0||x.outboundBindings!==0||x.exclusive!==true||x.quota!==true||x.sampled!==false||x.observationBudgetPass!==true||x.firstUse!==true||x.noProduction!==true||x.preservation!==true)fail('BOUNDARY');
  if(!Number.isFinite(x.validUntil)||x.validUntil<=clock())fail('BOUNDARY_STALE');
  for(const item of open.values())if(clock()+15000>=item.expiresAt*1000)fail('UPLOAD_TTL');
 };
 const take=async race=>{snapshots++;const p=race?[...snapshotPlan(id),legacy.racePartPlan(id)]:snapshotPlan(id),res=await bounded(()=>readFixed(p,{account:ACCOUNT,databaseId:pins.database,revision:fixtureRevision,fixtureId:id}),75000);if(race){const {racePart,...rows}=res;return {rows:checkedSnapshot(rows,id,fixtureRevision),racePart};}return checkedSnapshot(res,id,fixtureRevision);};
 const flush=async()=>{
  if(!pending.length)return;
  if(pending.length>GROUP)fail('GROUP');
  const batch=pending.splice(0);groups++;
  const events=await bounded(()=>measureGroup(batch.map(({name,path,method,status,traceId,role})=>({name,path,method,status,traceId,role})),{pins,group:groups}),75000);
  if(!Array.isArray(events)||events.length!==batch.length)fail('LOG_COUNT');
  for(const row of batch){const matched=events.filter(e=>e?.event?.request?.headers?.['x-zs-t01-trace']===row.traceId);if(matched.length!==1)fail('LOG_CORRELATION');evidence.push(validateInvocation(matched[0],row,pins));}
  await boundary('after-group');
 };
 const invoke=async(a,{defer=false,race=false}={})=>{
  if(stopped||calls>=plannedCalls)fail('CALL_SCOPE');
  const role=a.role??'admin',route=a.route.startsWith('auth/')?a.route:'tournament-entry/'+a.route,path='/d1-app/v1/'+route,method=a.body===undefined?'GET':'POST';
  const canary=!routeSeen.has(route);if(!race&&(canary||pending.length===GROUP))await flush();
  if(!race&&((canary)||pending.length===0))await boundary('before-group');
  for(const item of open.values())if(clock()+15000>=item.expiresAt*1000)fail('UPLOAD_TTL');
  const traceId=randomBytes(8).toString('hex');if(traces.has(traceId))fail('TRACE_DUP');traces.add(traceId);calls++;
  let x;try{x=await bounded(()=>request({path,method,body:a.body,traceId,role,headers:{...(auth[role]??{}),...a.headers}}),15000);}catch{stopped=true;fail('RESULT_UNKNOWN');}
  if(!x||x.traceId!==traceId||!Number.isInteger(x.status)||x.status===200&&(!x.data||typeof x.data!=='object')||x.status!==200&&x.code!==(x.status===409?'conflict':'invalid_input')||(!race&&x.status!==(a.expected??200))||race&&![200,409].includes(x.status)){stopped=true;fail('API_RESULT');}
  const row={name:a.name,path,method,status:x.status,traceId,role};pending.push(row);routeSeen.add(route);
  if(!defer&&(canary||pending.length===GROUP||a.route.startsWith('auth/')||a.route==='upload-begin'||a.route==='upload-seal'||!a.route.startsWith('upload-')&&!a.route.startsWith('document-')))await flush();
  return x;
 };
 const cookie=(r,n)=>{const c=r.cookies?.filter(x=>typeof x==='string'&&x.startsWith(n+'='));if(c?.length!==1)fail('COOKIE');return c[0].split(';')[0];};
 async function login(role){
  const ch=await invoke({name:role+'-challenge',route:'auth/liff/challenge',body:{},role}),browser=cookie(ch,'__Host-zs_app_browser');
  if(typeof ch.data.challenge!=='string')fail('CHALLENGE');
  const ex=await invoke({name:role+'-exchange',route:'auth/liff/exchange',body:{challenge:ch.data.challenge,idToken:'fictional.'+role+'.signature',accessToken:'fictional-t01-'+role+'-access-only'},headers:{cookie:browser},role});
  const c=browser+'; '+cookie(ex,'__Host-zs_app_session'),s=await invoke({name:role+'-session',route:'auth/session',headers:{cookie:c},role});
  if(s.data.active!==true||s.data.admin!==(role==='admin')||s.data.tournamentEntryAvailable!==true||typeof s.data.csrfToken!=='string')fail('ROLE');auth[role]={cookie:c,'x-csrf-token':s.data.csrfToken};
 }
 async function prep(item){
  for(const a of item.prepare){
   const x=await invoke(a),d=x.data,b=a.body;
   if(d.uploadId!==b.uploadId)fail('UPLOAD_RECEIPT');
   if(a.route==='upload-begin'){
    if(!hex(d.manifestHash)||!Number.isSafeInteger(d.expiresAt)||d.expiresAt*1000<=clock()||d.expiresAt*1000>clock()+900000+1000||!same(d.files,b.files.map(f=>({fileNo:f.fileNo,chunkCount:Math.ceil(f.sizeBytes/planModule.CHUNK),chunkBytes:planModule.CHUNK}))))fail('BEGIN_RECEIPT');
    open.set(b.uploadId,{id:b.uploadId,expiresAt:d.expiresAt,meta:b.files,manifestHash:d.manifestHash});
   }else if(a.route==='upload-chunk'||a.route==='upload-verify'){
    if(d.fileNo!==b.fileNo||d.chunkNo!==b.chunkNo||d.digest!==a.digest||d.existing!==false||a.route==='upload-verify'&&d.verified!==true)fail('CHUNK_RECEIPT');
   }else if(a.route==='upload-seal'&&(d.fileNo!==b.fileNo||d.contentHash!==a.digest||d.sizeBytes!==a.sizeBytes||d.sealed!==true))fail('SEAL_RECEIPT');
  }
  await flush();
 }
 async function final(item){
  if(item.negative){await flush();const before=await take(),x=await invoke(item.negative);await flush();if(x.status!==400||!same(before,await take()))fail('NEGATIVE_MUTATION');return;}
  if(item.read){const parts=[];for(const a of item.read){const x=await invoke(a),d=x.data;if(d.contentHash!==a.digest||d.version!==a.body.version||d.sizeBytes!==a.sizeBytes)fail('READ_META');
    if(a.route==='document-manifest'){if(d.chunkCount!==a.chunkCount||d.chunkBytes!==planModule.CHUNK)fail('READ_MANIFEST');}
    else{if(d.chunkNo!==a.body.chunkNo||typeof d.data!=='string')fail('READ_CHUNK');const bytes=Buffer.from(d.data,'base64');if(bytes.toString('base64')!==d.data||bytes.length!==a.sizeBytes||sha(bytes)!==a.chunkDigest)fail('READ_HASH');parts.push(bytes);}
   }await flush();const full=Buffer.concat(parts);if(full.length!==item.sizeBytes||sha(full)!==item.digest)fail('READ_FULL_SHA');return;}
  await prep(item);await boundary('before-final');const a=item.final,x=await invoke(a);await flush();
  if(a.route==='export')return x.data;
  if(x.data.operationId!==a.body.operationId||x.data.version!==a.body.expectedVersion+1)fail('FINAL_ACK');
  const next=await take();if(!matchedReceipt(next,a,x.data))fail('FINAL_RECEIPT');
  const upload=open.get(a.body.uploadId);if(upload){
   const s=next.uploads.find(z=>z.upload_id===upload.id);
   if(s?.state!=='committed'||s.manifest_hash!==upload.manifestHash||next.uploadChunks.some(z=>z.upload_id===upload.id)||next.uploadProofs.some(z=>z.upload_id===upload.id))fail('FINAL_STAGING');
   if(a.body.mode!=='registration-layout')for(const f of upload.meta){
    const v=next.versions.filter(z=>z.tournament_id===a.body.tournamentId&&z.kind===f.kind&&z.content_hash===f.contentHash&&z.size_bytes===f.sizeBytes&&(a.route==='tournament'||z.operation_id===a.body.operationId&&z.version===x.data.version));
    if(v.length!==1)fail('FINAL_ARCHIVE');
    if(a.route==='tournament'&&(!Array.isArray(x.data.publicDocuments)||!x.data.publicDocuments.some(p=>p.contentHash===f.contentHash&&p.sizeBytes===f.sizeBytes&&p.version===v[0].version&&p.name===f.name)))fail('FINAL_PUBLIC_MANIFEST');
   }
   open.delete(upload.id);
  }last=next;return x.data;
 }
 try{
  await boundary('start');last=await take();if(mode==='segment'){if(sha(stable(last))!==priorSnapshotSha256)fail('SEGMENT_STATE');}else if(Object.entries(last).some(([k,v])=>k!=='marker'&&v.length))fail('NOT_EMPTY');
  await login('admin');
  if(mode==='pdf-smoke'){
   for(const item of base.actions.slice(0,2))await final(item);
   await boundary('finish');if(calls!==plannedCalls||evidence.length!==calls||traces.size!==calls||open.size)fail('COUNT');
   return {mode,calls,groups,snapshots,businessWitnessSha256:sha(stable(last)),maxCpuMs:Math.max(...evidence.map(x=>x.cpuTimeMs)),evidence,pdfSmokePassed:true,full21CasePassed:false,retryAllowed:false,realWorkerEvidence:false,requiresVerifiedAdapter:true};
  }
  if(mode==='segment'){
   if(segment.roles.includes('member'))await login('member');
   if(segmentId==='split-seed-and-save'){
    let original,snap;for(const item of base.seeds){const data=await final(item);if(item.name==='split-original')original=data;if(item.name==='split-export')snap=data;}
    if(original?.version!==1||original.contentHash!==fixtures.manifest.xl||snap?.applications?.length!==2||!Array.isArray(snap.warnings)||snap.warnings.length)fail('SPLIT_SEED');
    const {applicationOrder,...s}=snap,proof={tournamentId:id+'-split',fictional:true,splitCount:2,originalVersion:1,registrationVersion:1,originalHash:original.contentHash,snapshotHash:sha(JSON.stringify({...s,generatedAt:null}))};
    const actual=planModule.fixedPlan({fixtureId:id,year:scope.year,splitProof:proof},fixtures);await final(actual.split.find(x=>x.name==='split-zip-max-save'));
   }else for(const item of segment.items.filter(x=>!segPlan.race.some(y=>y.name===x.name)&&(!resumeFinalRead||['split-zip-max-read','split-zip-plus-one'].includes(x.name)))){
    if(item.final?.body?.snapshotHash==='0'.repeat(64))fail('PLACEHOLDER');await final(item);
   }
   if(segmentId!=='xlsx-split-read-race'){
    await boundary('finish');if(calls!==plannedCalls||evidence.length!==calls||traces.size!==calls||open.size)fail('COUNT');
    return {mode,segmentId,calls,groups,snapshots,businessWitnessSha256:sha(stable(last)),maxCpuMs:Math.max(...evidence.map(x=>x.cpuTimeMs)),evidence,segmentPassed:true,full21CasePassed:false,retryAllowed:false,realWorkerEvidence:false,requiresVerifiedAdapter:true};
   }
  }else await login('member');
  let original,snap;
  let plan;
  if(mode==='segment')plan=segPlan;else{
   for(const item of base.seeds){const data=await final(item);if(item.name==='split-original')original=data;if(item.name==='split-export')snap=data;}
   if(original?.version!==1||original.contentHash!==fixtures.manifest.xl||snap?.applications?.length!==2||!Array.isArray(snap.warnings)||snap.warnings.length)fail('SPLIT_SEED');
   const {applicationOrder,...s}=snap,splitProof={tournamentId:id+'-split',fictional:true,splitCount:2,originalVersion:1,registrationVersion:1,originalHash:original.contentHash,snapshotHash:sha(JSON.stringify({...s,generatedAt:null}))};
   plan=planModule.fixedPlan({fixtureId:id,year:scope.year,splitProof},fixtures);if(plan.calls!==base.calls)fail('PLAN_CHANGED');
   for(const item of [...plan.actions,...plan.split])await final(item);
  }
  for(const item of plan.race)await prep(item);
  await flush();await boundary('before-race');const before=await take();
  const pair=await Promise.allSettled(plan.race.map(item=>invoke(item.final,{race:true,defer:true})));
  if(pair.some(r=>r.status!=='fulfilled'))fail('RACE_UNKNOWN');
  const xs=pair.map(r=>r.value),statuses=xs.map(x=>x.status),operations=plan.race.map(item=>item.final.body.operationId);
  if(statuses.filter(s=>s===200).length!==1||statuses.filter(s=>s===409).length!==1)fail('RACE_STATUS');
  await flush();const {rows:after,racePart}=await take(true);
  const proof=legacy.compareRace(splitSnapshot(before),splitSnapshot(after),{fixtureId:id+'-race',operations,statuses,winnerData:xs[statuses.indexOf(200)].data},rawPlan,racePart);
  if(load.classifyRace({fixtureId:id+'-race',operations,statuses,proof}).classification!=='RACE_SINGLE_COMMIT_CONFIRMED')fail('RACE_PROOF');
  for(const i of [0,1]){const u=after.uploads.find(x=>x.upload_id===operations[i]);if(u?.state!==(statuses[i]===200?'committed':'open'))fail('RACE_UPLOAD_STATE');open.delete(operations[i]);}
  last=after;await boundary('finish');if(calls!==plannedCalls||evidence.length!==calls||traces.size!==calls)fail('COUNT');
  return {mode,...(mode==='segment'?{segmentId,segmentPassed:true,full21CasePassed:false,businessWitnessSha256:sha(stable(last))}:{}),calls,groups,snapshots,maxCpuMs:Math.max(...evidence.map(x=>x.cpuTimeMs)),evidence,raceSingleCommit:true,retryAllowed:false,realWorkerEvidence:false,requiresVerifiedAdapter:true};
 }catch(e){const safe=/^T01_(?:TRANSFER|SMOKE)_[A-Z_]+_NO_RETRY$/.test(e?.message??'')?e:Error('T01_TRANSFER_ADAPTER_OR_WITNESS_NO_RETRY');safe.partial={mode,calls,groups,snapshots,observed:evidence.length,evidence,retryAllowed:false};throw safe;}finally{stopped=true;}
}
module.exports={runTransfer,snapshotPlan,checkedSnapshot,validateInvocation,matchedReceipt,GROUP,WORKER,ORIGIN};
