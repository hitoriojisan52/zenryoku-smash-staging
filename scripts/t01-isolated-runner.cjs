'use strict';
// Candidate orchestration; there is deliberately NO standalone live entry
// point. Owner-approved fixed provisioning / provider adapters are required.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{createHash,randomBytes}=require('node:crypto');
const load=require('./t01-stage-load-evidence.cjs'),cfg=require('./t01-isolated-fixture.cjs');
const fail=x=>{throw Error('T01_ISOLATED_'+x);},hash=x=>createHash('sha256').update(x).digest('hex');
const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const bounded=async(f,ms=15000)=>{let timer;try{return await Promise.race([Promise.resolve().then(f),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('T01_ISOLATED_TIMEOUT_NO_RETRY')),ms);})]);}finally{clearTimeout(timer);}};
const readBody=async(r)=>{
 const reader=r.body?.getReader();if(!reader)fail('BODY');const chunks=[];let n=0;
 try{for(;;){const {value,done}=await reader.read();if(done)break;n+=value.byteLength;if(n>4600000)fail('SIZE');chunks.push(Buffer.from(value));}}
 catch(e){void reader.cancel().catch(()=>{});throw e;}finally{reader.releaseLock();}
 return JSON.parse(Buffer.concat(chunks).toString('utf8'));
};
// Every SELECT is fixed and contains fictional fixture scope. No body/payload,
// real user, secret or full archive is selected. Use only on approved NEW D1.
const snapshotPlan=id=>[
 ['tournaments','SELECT * FROM app_entry_tournaments ORDER BY tournament_id',[]],
 ['operations','SELECT operation_id,tournament_id,response_json FROM app_entry_tournament_operations ORDER BY operation_id',[]],
 ['documents','SELECT operation_id,response_json FROM app_entry_document_operations ORDER BY operation_id',[]],
 ['versions','SELECT kind,tournament_id,version,operation_id,content_hash,size_bytes,part_count FROM app_entry_capacity_versions ORDER BY kind,tournament_id,version',[]],
 ['parts','SELECT operation_id,part_no,length(data) n FROM app_entry_capacity_parts ORDER BY operation_id,part_no',[]],
 ['links','SELECT * FROM app_entry_capacity_copy_links ORDER BY tournament_id,copy_version',[]],
 ['layouts','SELECT operation_id,template_hash,version,settings_json FROM app_entry_shared_layouts ORDER BY template_hash,version',[]],
 ['legacyGuidance','SELECT tournament_id,version,operation_id,content_hash,size_bytes FROM app_entry_guidance_originals ORDER BY tournament_id,version',[]],
 ['legacyOriginals','SELECT tournament_id,version,operation_id,content_hash,size_bytes FROM app_entry_originals ORDER BY tournament_id,version',[]],
 ['legacyCopies','SELECT tournament_id,version,operation_id,content_hash,size_bytes FROM app_entry_submission_copies ORDER BY tournament_id,version',[]],
 ['categories','SELECT * FROM app_entry_categories ORDER BY tournament_id,category_id',[]],
 ['schedules','SELECT * FROM app_entry_schedule_overrides ORDER BY tournament_id,category_id,rank_key',[]],
 ['applications','SELECT application_id,tournament_id,version,status FROM app_entry_applications ORDER BY application_id',[]],
 ['marker','SELECT fixture_id,revision FROM t01_isolated_fixture WHERE singleton=1',[]]
].map(([name,sql,params])=>({name,sql,params}));
function checkedSnapshot(rows,id,revision){
 const names=snapshotPlan(id).map(x=>x.name);
 if(!rows||Object.keys(rows).sort().join()!==names.sort().join()||names.some(k=>!Array.isArray(rows[k])||rows[k].length>200)||rows.marker.length!==1||rows.marker[0].fixture_id!==id||rows.marker[0].revision!==revision)fail('FIXTURE_SNAPSHOT');
 const scope=[id,id+'-six',id+'-over',id+'-split',id+'-race'];
 const docIds=new Set();
 for(const row of rows.documents){
  const j=JSON.parse(row.response_json);
  if(!scope.includes(j.tournamentId)||j.operationId!==row.operation_id||!(row.operation_id.startsWith(id+'-')||/^entry-(?:original|layout)-[a-f0-9]{64}$/.test(row.operation_id)))fail('OUTSIDE_DOCUMENT');docIds.add(row.operation_id);
 }
 for(const k of names.filter(k=>!['marker','documents'].includes(k)))for(const row of rows[k]){
  if(!row||typeof row!=='object'||Object.hasOwn(row,'tournament_id')&&!scope.includes(row.tournament_id)||Object.hasOwn(row,'application_id')&&!row.application_id.startsWith(id+'-')||Object.hasOwn(row,'operation_id')&&!(row.operation_id.startsWith(id+'-')||docIds.has(row.operation_id)))fail('OUTSIDE_FIXTURE');
 }
 return rows;
}
const receipt=(s,a,data)=>{
 const rows=a.route==='tournament'?s.operations:s.documents;
 const r=rows.filter(x=>x.operation_id===a.body.operationId);if(r.length!==1)return false;
 const j=JSON.parse(r[0].response_json);if(j._entryWriteVersion!==2)return false;delete j._entryWriteVersion;
 return stable(j)===stable(data);
};
// Only the normal settled 200/409 pair gets this extra SELECT in the same
// fixed snapshot batch. No arbitrary archive, and at most the 512B race file.
function racePartPlan(id){
 if(!/^t01-fiction-[a-z0-9]{12}$/.test(id??''))fail('RACE_SCOPE');
 return {name:'racePart',sql:"SELECT p.operation_id,p.part_no,p.data FROM app_entry_capacity_parts p JOIN app_entry_capacity_versions v ON v.operation_id=p.operation_id WHERE v.tournament_id=? AND v.kind='guidance' AND v.version=1 AND v.size_bytes=512 AND v.part_count=1 AND p.part_no=0 AND length(p.data)=684 LIMIT 2",params:[id+'-race']};
}
function compareRace(before,after,{fixtureId,operations,statuses,winnerData},plan,actualParts){
 const i=statuses.indexOf(200),winner=operations[i],loser=operations[1-i];
 const docs=s=>s.documents.filter(r=>JSON.parse(r.response_json).tournamentId===fixtureId);
 const other=s=>{const ids=new Set(docs(s).map(x=>x.operation_id));return Object.fromEntries(Object.entries(s).map(([k,v])=>[k,v.filter(r=>r.tournament_id!==fixtureId&&!ids.has(r.operation_id))]));};
 const t=after.tournaments.filter(x=>x.tournament_id===fixtureId),ops=after.operations.filter(x=>x.tournament_id===fixtureId),versions=after.versions.filter(x=>x.tournament_id===fixtureId),a=plan.concurrent[i],contentHash=hash(Buffer.from(a.body.attachments[0].fileBase64,'base64'));
 const archiveDocs=docs(after).map(x=>JSON.parse(x.response_json)),guidance=archiveDocs.filter(x=>x.mode==='guidance-original'),layouts=archiveDocs.filter(x=>x.mode==='registration-layout');
 const bytes=Array.isArray(actualParts)&&actualParts.length===1&&typeof actualParts[0].data==='string'&&actualParts[0].data.length===684?Buffer.from(actualParts[0].data,'base64'):null;
 const file=versions[0],doc=guidance[0],manifest=winnerData?.publicDocuments;
 const manifestMatched=Array.isArray(manifest)&&manifest.length===1&&manifest[0].kind==='guidance'&&manifest[0].version===1&&manifest[0].contentHash===contentHash&&manifest[0].sizeBytes===512&&manifest[0].name===a.body.attachments[0].name;
 const winnerReceiptMatched=winnerData?.operationId===winner&&winnerData?.version===1&&receipt(after,a,winnerData)&&manifestMatched;
 const winnerHashMatched=!!bytes&&bytes.length===512&&bytes.toString('base64')===actualParts[0].data&&hash(bytes)===contentHash&&actualParts[0].operation_id===file?.operation_id&&actualParts[0].part_no===0&&file?.content_hash===contentHash&&file?.size_bytes===512&&file?.version===1&&doc?.operationId===file?.operation_id&&doc?.contentHash===contentHash&&doc?.sizeBytes===512&&doc?.version===1&&manifestMatched;
 return {fixtureId,beforeVersion:before.tournaments.some(x=>x.tournament_id===fixtureId)?-1:0,afterVersion:t[0]?.version,tournamentCount:t.length,attachmentCount:versions.length,receiptCount:ops.length,inFlight:false,samePair:true,noResend:true,unrelatedUnchanged:stable(other(before))===stable(other(after)),receiptOperation:ops[0]?.operation_id,loserReceiptAbsent:!after.operations.some(r=>r.operation_id===loser),winnerHashMatched,winnerReceiptMatched,loserArchiveAbsent:archiveDocs.length===1&&guidance.length===1&&layouts.length===0&&versions.length===1&&after.parts.filter(r=>r.operation_id===versions[0].operation_id).length===versions[0].part_count,loserOperation:loser};
}
async function runIsolated({scope,pins,gate,getPlatformProxy,proveTarget,readFixed,traceOf,fixtures=load.fixture(),traceSource='cloudflare-real-time-invocation'}){
 if(!['cloudflare-real-time-invocation','cloudflare-workers-invocation-log'].includes(traceSource)||!scope||!/^t01-fiction-[a-z0-9]{12}$/.test(scope.fixtureId)||scope.isolated!==true||scope.noOutboundLine!==true||pins?.origin!==load.ORIGIN||pins.worker!==load.NAME||!/^[a-f0-9]{40}$/.test(pins.revision??'')||![pins.database,pins.deployment,pins.version].every(v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v))||!(/^[a-f0-9]{64}$/.test(gate??''))||[getPlatformProxy,proveTarget,readFixed,traceOf].some(x=>typeof x!=='function'))fail('SCOPE');
 const expected=cfg.workerConfig(pins.database),id=scope.fixtureId,plan=load.peakPlan({...scope,pins},fixtures);
 const check=async()=>{
  const p=await bounded(()=>proveTarget(pins));
  if(!p||p.account!==cfg.ACCOUNT||p.worker!==expected.name||p.database!==expected.d1_databases[0].database_name||p.databaseId!==pins.database||p.revision!==pins.revision||p.version!==pins.version||p.deployment!==pins.deployment||p.workersDev!==false||p.previewUrls!==false||p.routes!==0||p.crons!==0||p.outboundBindings!==0||p.exclusive!==true||p.quota!==true||p.sampled!==false||p.firstUse!==true)fail('TARGET');
  return p;
 };
 await check();
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'t01-private-'));let proxy,stopped=false,inflight=0,calls=0;
 const take=async()=>checkedSnapshot(await bounded(()=>readFixed(snapshotPlan(id),{account:cfg.ACCOUNT,databaseId:pins.database,revision:pins.revision,fixtureId:id})),id,pins.revision);
 try{
  const configPath=path.join(dir,'wrangler.json');fs.writeFileSync(configPath,JSON.stringify(cfg.privateProxyConfig()),{mode:0o600,flag:'wx'});
  // The only remote binding is the fixed dedicated Worker. No direct D1 or public URL.
  let expired=false;const pending=Promise.resolve().then(()=>getPlatformProxy({configPath,persist:false,remoteBindings:true}));
  pending.then(x=>{if(expired)Promise.resolve(x?.dispose?.()).catch(()=>{});},()=>{});
  try{proxy=await bounded(()=>pending,30000);}catch(e){expired=true;throw e;}
  await check();if(typeof proxy?.env?.T01_TARGET?.fetch!=='function'||typeof proxy?.dispose!=='function')fail('TRANSPORT');
  let last=await take();if(Object.entries(last).some(([k,v])=>k!=='marker'&&v.length))fail('NOT_EMPTY');
  const request=async(route,body,headers={},peak=false)=>{
   if(stopped||inflight>=2||++calls>34)fail('CALL_SCOPE');
   const traceId=randomBytes(8).toString('hex'),h=new Headers(headers);h.set('authorization','Bearer '+gate);h.set('origin',load.ORIGIN);h.set('sec-fetch-site','same-origin');h.set('x-zs-request','1');h.set('x-zs-t01-trace',traceId);h.set('content-type','application/json');
   const method=body===undefined?'GET':'POST',path='/d1-app/v1/'+route;inflight++;
   try{
    const response=await bounded(()=>proxy.env.T01_TARGET.fetch(load.ORIGIN+path,{method,headers:h,redirect:'manual',...(body!==undefined?{body:JSON.stringify(body)}:{})}));
    if(response.headers.get('x-zs-t01-trace')!==traceId||response.status<200||response.status>=300&&response.status<400)fail('RESPONSE');
    const j=await bounded(()=>readBody(response));
    if(!peak&&response.status!==200)fail('SETUP');
    if(calls===1&&traceSource==='cloudflare-workers-invocation-log'){const t=await bounded(()=>traceOf(traceId),75000);if(t?.scriptName!==load.NAME||t.scriptVersion?.id!==pins.version||t.outcome!=='ok'||t.event?.request?.url!==load.ORIGIN+path||t.event?.request?.method!==method||t.event?.request?.headers?.['x-zs-t01-trace']!==traceId||t.event?.response?.status!==200||!Number.isFinite(t.cpuTimeMs)||t.cpuTimeMs<0||t.cpuTimeMs>=8||!Number.isFinite(t.wallTimeMs)||t.wallTimeMs>15000||t.wallTimeMs<0)fail('TELEMETRY_CANARY');}
    return {status:response.status,data:j.data,code:j.error,ray:traceId,...(peak?{trace:await bounded(()=>traceOf(traceId),traceSource==='cloudflare-workers-invocation-log'?75000:15000)}:{cookies:response.headers.getSetCookie()})};
   }catch(e){stopped=true;throw e;}finally{inflight--;}
  };
  const getCookie=(r,n)=>{const v=r.cookies?.find(v=>v.startsWith(n+'='));if(!v)fail('COOKIE');return v.split(';')[0];};
  const login=async role=>{
   const ch=await request('auth/liff/challenge',{}),browser=getCookie(ch,'__Host-zs_app_browser');
   const ex=await request('auth/liff/exchange',{challenge:ch.data.challenge,idToken:'fictional.'+role+'.signature',accessToken:'fictional-t01-'+role+'-access-only'},{cookie:browser});
   const cookie=browser+'; '+getCookie(ex,'__Host-zs_app_session'),s=await request('auth/session',undefined,{cookie});
   if(s.data?.active!==true||s.data.admin!==(role==='admin')||s.data.tournamentEntryAvailable!==true||typeof s.data.csrfToken!=='string')fail('ROLE');
   return {cookie,'x-csrf-token':s.data.csrfToken};
  };
  const auth={admin:await login('admin'),member:await login('member')};
  const splitId=id+'-split',base={...plan.actions[0].body,tournamentId:splitId,operationId:id+'-split-seed'};delete base.attachments;
  const seed=async(route,body)=>(await request('tournament-entry/'+route,body,auth.admin)).data;
  await seed('tournament',base);
  const original=await seed('document-save',{mode:'original',operationId:id+'-split-original',expectedVersion:0,tournamentId:splitId,fileBase64:fixtures.xl.toString('base64')});
  const layout={version:1,templateHash:original.contentHash,rows:[{sheet:'Fixture',cell:'A1',categoryId:'MS',source:'player|1|name',step:1,capacity:1,required:true}],common:[]};
  await seed('document-save',{mode:'registration-layout',operationId:id+'-split-layout',expectedVersion:0,tournamentId:splitId,tournamentVersion:1,reviewed:true,layout,templateBase64:fixtures.xl.toString('base64')});
  for(let i=0;i<2;i++)await seed('application',{operationId:id+'-split-apply-'+i,applicationId:splitId+'-app-'+i,tournamentId:splitId,expectedVersion:0,ownerMemberId:'T01-MEMBER',categoryId:'MS',action:'approve',rank:null,players:[{memberId:null,name:'架空選手'+i,affiliation:'架空所属',gender:'male',consent:true}],reason:'',memo:'',ackExternalDuplicate:false});
  const snap=await seed('export',{tournamentId:splitId,associationYear:scope.year});
  const {entrySnapshotHash}=await import('../d1-staging/app-native/tournament-entry-archive.mjs');
  const splitProof={tournamentId:splitId,fictional:true,splitCount:2,originalVersion:original.version,registrationVersion:1,originalHash:original.contentHash,snapshotHash:await entrySnapshotHash(snap)};
  if(snap.applications?.length!==2)fail('SPLIT');
  last=await take();if(last.tournaments.length!==1||last.tournaments[0].tournament_id!==splitId)fail('SEED');
  const result=await load.runPeak({scope,pins,fixtures,splitProof,traceSource,
    verifyIsolation:async()=>{await check();return {verified:true,origin:pins.origin,version:pins.version,deployment:pins.deployment,noOutboundLine:true,newFixtureIds:true,quota:true,memberSessionVerified:true,adminSessionVerified:true,publicationIsolated:true};},
    invoke:async a=>({...await request('tournament-entry/'+a.route,a.body,auth[a.role],true),verifiedRole:a.role}),
    readback:async(a,data)=>{const next=await take(),ok=data?receipt(next,a,data):stable(last)===stable(next);last=next;return ok;},
    raceReadback:async a=>{if(inflight!==0||a.fixtureId!==id+'-race'||a.statuses.filter(x=>x===200).length!==1||a.statuses.filter(x=>x===409).length!==1)fail('RACE_INFLIGHT');const {racePart,...rows}=await bounded(()=>readFixed([...snapshotPlan(id),racePartPlan(id)],{account:cfg.ACCOUNT,databaseId:pins.database,revision:pins.revision,fixtureId:id}));const next=checkedSnapshot(rows,id,pins.revision);return compareRace(last,next,a,plan,racePart);},
    finish:async()=>{await check();return {verified:true,origin:pins.origin,version:pins.version,deployment:pins.deployment,noOutboundLine:true,preservation:true,quota:true,sampled:false};}});
  stopped=true;return result;
 }finally{stopped=true;try{if(proxy)await bounded(()=>proxy.dispose(),10000);}finally{fs.rmSync(dir,{recursive:true,force:true});}}
}
module.exports={runIsolated,snapshotPlan,checkedSnapshot,compareRace,racePartPlan};
