'use strict';
// Resume the exact accepted migration, preserving all prior deployments. No DDL resend; one distinct private version and first r11 diagnostic only.
const path=require('node:path'),fs=require('node:fs'),cp=require('node:child_process'),zlib=require('node:zlib'),crypto=require('node:crypto'),old=require('../t01-transfer-business-tenth/t01-transfer-cold-provider.cjs'),ten=require('./tenth-stop-proof.cjs'),accepted=require('./r11-accepted-proof.cjs'),migration=require('./migration-plan.cjs');
const previous=require('../t01-transfer-retained/old-stop-proof.cjs'),second=require('../t01-transfer-history/second-stop-proof.cjs'),third=require('../t01-transfer-cold-smoke/third-stop-proof.cjs'),fourth=require('../t01-transfer-begin-smoke/fourth-stop-proof.cjs'),fifth=require('../t01-transfer-sixth-smoke/fifth-stop-proof.cjs'),sixth=require('../t01-transfer-seventh-smoke/sixth-stop-proof.cjs'),seventh=require('../t01-transfer-business-diagnostic/seventh-stop-proof.cjs'),eighth=require('../t01-transfer-business-linear/eighth-stop-proof.cjs'),ninth=require('../t01-transfer-business-tenth/ninth-stop-proof.cjs');
const {REPO,REPO_ID,OWNER,ISSUE,ACCOUNT,NAME,DBNAME,ORIGIN,readJsonBounded,inventory,verifyWorker,verifyDb,verifyVersion,bindings,telemetryQuery,compileFixture,fixtureId,fixtureRevision,maxBudget}=old;
const TAG='zs-t01-transfer-isolated-v1',readiness=require('../t01-transfer-business-tenth/readiness.cjs'),seedSession=require('../t01-transfer-business-tenth/seed-session.cjs'),seedPlan=require('../t01-transfer-business-tenth/seed-plan.cjs'),freshPlan=require('../t01-transfer-business-tenth/fresh-pdf-plan.cjs'),seventhProvider=require('../t01-transfer-seventh-smoke/t01-transfer-cold-provider.cjs');
const PINNED_BUNDLE='276c77045811f684a0360423a7d4bf41b602efe8a43be9ca08a81043379a9022',CANDIDATE='1f7fab43471eb89087b95469ba88d10be1f25dca',APP_PR=1311,WORKFLOW='.github/workflows/t01-transfer-private-migration.yml';
const uuid=x=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x??''),fail=x=>{throw Error('T01_R11_PROVIDER_'+x)},hash=x=>crypto.createHash('sha256').update(x).digest('hex'),sha=x=>/^[a-f0-9]{40}$/.test(x??''),id32=x=>/^[a-f0-9]{32}$/.test(x??''),num=x=>typeof x==='string'&&/^[1-9][0-9]{0,14}$/.test(x),token=x=>typeof x==='string'&&/^\S{20,500}$/.test(x);
const sorted=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v),q=(sql,...params)=>({sql,params:params.map(String)});
const inventorySql=migration.inventorySql,marker=q("SELECT fixture_id,revision FROM t01_isolated_fixture WHERE singleton=1"),state=q("SELECT (SELECT COUNT(*) FROM members) members,(SELECT COUNT(*) FROM app_entry_tournaments) tournaments,(SELECT COUNT(*) FROM ledger_rows) ledger,(SELECT COUNT(*) FROM operation_audit) audit");
async function runMigration({c,root,fetcher,clock=Date.now,proveCurrent,quota,workerQuota,emit=()=>{},verifyGate,diagnostic,wait=ms=>new Promise(r=>setTimeout(r,ms))}){
 const step=name=>emit({phase:'PROVIDER_STEP',name});
 if(!c||!['actual','mock'].includes(c.mode)||!sha(c.main)||!num(c.permit)||!num(c.runId)||!token(c.cf)||!token(c.gh)||!token(c.ro)||c.ro===c.cf||typeof fetcher!=='function'||typeof verifyGate!=='function'||typeof proveCurrent!=='function'||typeof quota!=='function'||typeof workerQuota!=='function')fail('SCOPE');
 if(c.mode==='actual'&&!diagnostic)fail('DIAGNOSTIC_REQUIRED');
 const cfg=require(path.join(root,'scripts/t01-transfer-isolated-fixture.cjs')),local=compileFixture(cfg);
 if(diagnostic){const {artifact,runner,proxyFactory}=diagnostic;if(!artifact||artifact.revision!==CANDIDATE||artifact.fixtureRevision!==fixtureRevision||artifact.bundleDigest!==hash(artifact.source??'')||artifact.bundleDigest!==PINNED_BUNDLE||artifact.setupDigest!==seventh.SEVEN.bundle||hash(artifact.setupSource??'')!==artifact.setupDigest||artifact.fixture?.inventoryDigest!==migration.NEW||typeof runner?.executeSmoke!=='function'||typeof runner.snapshotPlan!=='function'||typeof proxyFactory!=='function')fail('DIAGNOSTIC_ARTIFACT');}
 if(local.inventoryDigest!==migration.OLD||cfg.ACCOUNT!==ACCOUNT||cfg.TARGET!==NAME)fail('ARTIFACT');
 let reads=0,writes=0,telemetryBytes=0,workerId,databaseId,version,deployment,acceptedDeployment,expires,traceReads=0,phase='PRECHECK';
 const base='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT,ghBase='https://api.github.com/repos/'+REPO+'/';
 async function request(url,method,secret,body,limit=4*1024*1024){
  let r,b;try{
   r=await fetcher(url,{method,redirect:'manual',headers:{authorization:'Bearer '+secret,accept:'application/json',...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
   if(!r?.ok||r.redirected!==false)fail(r?.status===429?'RATE_LIMIT':r?.status===401||r?.status===403?'ACCESS':'HTTP_NO_RETRY');
   b=await readJsonBounded(r,limit);
  }catch(e){if(/^(?:T01_R11_PROVIDER_[A-Z_]+|T01_R11_TRANSPORT_[A-Z_]+)$/.test(e.message))throw e;fail('RESULT_UNKNOWN_NO_RETRY');}
  return b;
 }
 const gh=async p=>request(ghBase+p,'GET',c.gh);
 const cf=async(p,method='GET',body,limit)=>{const b=await request(base+p,method,c.cf,body,limit);if(b?.success!==true||b.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))fail('PROVIDER_ACK_NO_RETRY');return b;};
 const data=async(...args)=>(await cf(...args)).result;
 const observation=async(p,method='GET',body,remaining=maxBudget.logBytes)=>{if(!Number.isSafeInteger(remaining)||remaining<=0||remaining>maxBudget.logBytes)fail('OBS_BUDGET');let r,raw;try{r=await fetcher(base+p,{method,redirect:'manual',headers:{authorization:'Bearer '+c.ro,accept:'application/json',...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});if(!r.ok||r.redirected!==false)fail(r.status===429?'RATE_LIMIT':'OBS_ACCESS');const reader=r.body?.getReader();if(!reader)fail('OBS_BODY');const max=Math.min(remaining,maxBudget.logBytes-telemetryBytes),chunks=[];let total=0;try{for(;;){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;if(total>max)fail('OBS_BYTES');chunks.push(Buffer.from(value));}}catch(e){void reader.cancel().catch(()=>{});throw e;}finally{reader.releaseLock();}raw=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks));}catch(e){if(/^T01_R11_PROVIDER_[A-Z_]+$/.test(e.message))throw e;fail('OBS_UNKNOWN');}const n=Buffer.byteLength(raw);if(n>remaining||n>maxBudget.logBytes-telemetryBytes)fail('OBS_BYTES');telemetryBytes+=n;let b;try{b=JSON.parse(raw)}catch{fail('OBS_JSON')};if(b?.success!==true||b.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))fail('OBS_ACK');return method==='POST'?{result:b.result,bytes:n}:b.result;};
 const zoneRead=async suffix=>{const b=await request('https://api.cloudflare.com/client/v4'+suffix,'GET',c.cf);if(b?.success!==true||b.errors!=null&&(!Array.isArray(b.errors)||b.errors.length)||!Array.isArray(b.result))fail('ZONE_READ');return b;};
 const routeProof=async()=>{
  const z=await zoneRead('/zones?account.id='+ACCOUNT+'&page=1&per_page=50&type=full,partial,secondary,internal'),i=z.result_info;
  if(!i||i.page!==1||i.per_page!==50||i.count!==z.result.length||i.total_count!==z.result.length||z.result.length>50||z.result.some(x=>!id32(x.id)||x.account?.id!==ACCOUNT)||new Set(z.result.map(x=>x.id)).size!==z.result.length)fail('ZONE_INVENTORY');
  for(const x of z.result){
   const r=await zoneRead('/zones/'+x.id+'/workers/routes'),rows=r.result,meta=r.result_info;
   if(rows.length>1000||rows.some(y=>!id32(y.id)||typeof y.pattern!=='string'||!y.pattern||y.script!=null&&(typeof y.script!=='string'||!y.script))||new Set(rows.map(y=>y.id)).size!==rows.length||meta!==undefined&&(!meta||meta.page!==1||meta.count!==rows.length||meta.total_count!==rows.length)||rows.some(y=>y.script===NAME))fail('ROUTE_PRESENT_OR_UNKNOWN');
  }
 };

 const checkedMain=async()=>{if(await proveCurrent(c.main)!==true||(await gh('git/ref/heads/main'))?.object?.sha!==c.main)fail('MAIN_MOVED');const pr=await gh('pulls/'+APP_PR);if(pr?.number!==APP_PR||pr.state!=='open'||pr.draft!==true||pr.merged!==false||pr.head?.sha!==CANDIDATE||pr.head?.repo?.id!==REPO_ID||pr.base?.ref!=='main'||pr.base?.repo?.id!==REPO_ID)fail('APP_MOVED');};
 const permitCheck=async()=>{await checkedMain();if(await verifyGate({gh,c,now:clock()})!==true)fail('OWNER_SCOPE');};
 step('OWNER_PERMIT');await permitCheck();
 // Single page is sufficient only with the complete inventory proof.
 const list=async(p,kind)=>{const b=await cf(p+'?page=1&per_page=100'),i=b.result_info;if(!i||i.page!==1||i.per_page!==100||i.count!==b.result?.length||i.total_count!==b.result.length)fail('PAGINATION');return inventory(b.result,kind==='worker'?'id':'uuid',kind==='worker'?id32:uuid);};
 const quotaGate=async()=>{
  const now=clock(),day=new Date(now).toISOString().slice(0,10);
  step('D1_QUOTA');const d=await quota({account:ACCOUNT,token:c.ro,fetcher,now});
  step('WORKER_QUOTA');const w=await workerQuota({account:ACCOUNT,token:c.ro,fetcher,now});
 
  if(w?.state!=='MEASURED_ESTIMATE')fail('WORKER_QUOTA_UNPROVEN');
  step('FREE_LOG_PLAN');const o=await observation('/observability/usage/limit');
  step('QUOTA_PLAN_CONTRACT');
  const d1Ok=d?.withinReserve===true&&d.day===day&&Number.isSafeInteger(d.rowsRead)&&d.rowsRead>=0&&Number.isSafeInteger(d.rowsWritten)&&d.rowsWritten>=0&&d.rowsRead+maxBudget.reads<3500000&&d.rowsWritten+maxBudget.writes<70000;
  const workerOk=w?.state==='MEASURED_ESTIMATE'&&Number.isSafeInteger(w.requests)&&w.requests>=0&&w.requests+maxBudget.worker<70000;
  const logPlanOk=o?.plan==='free'&&o.status==='normal'&&o.sample_rate===1&&['events','bytes'].includes(o.limit?.unit)&&Number.isSafeInteger(o.limit.daily)&&o.limit.daily>=(o.limit.unit==='bytes'?maxBudget.logBytes:100);
 
  if(!d1Ok||!workerOk||!logPlanOk)fail('QUOTA_OR_PLAN');
  // Usage per dataset/service is count and eventSize. Do not expose names.
  step('LOG_USAGE');const usage=await observation('/workers/observability/usage?from='+String(Date.parse(day+'T00:00:00.000Z'))+'&to='+String(clock()));
  if(!Array.isArray(usage?.breakdown)||!Number.isSafeInteger(usage.events)||usage.events<0||usage.breakdown.some(x=>Date.parse(x.bin)!==Date.parse(day+'T00:00:00.000Z')||!Number.isSafeInteger(x.count)||x.count<0||!Number.isSafeInteger(x.eventSize)||x.eventSize<0)||usage.breakdown.reduce((n,x)=>n+x.count,0)!==usage.events)fail('LOG_QUOTA');
  // Official Observability usage API: eventSize is ABR-adjusted total bytes
  // for the bucket, not bytes per event. Preserve the daily 70% reserve.
  const used=usage.breakdown.reduce((n,x)=>n+x.eventSize,0),cap=o.limit.unit==='bytes'?o.limit.daily:Math.min(o.limit.daily,200000);
  if(!Number.isSafeInteger(used)||(o.limit.unit==='bytes'?used+maxBudget.logBytes:usage.events+100)>=cap*0.7)fail('LOG_RESERVE');
  emit({phase:'QUOTA',d1Read:d.rowsRead,d1Write:d.rowsWritten,workerRequests:w.requests,freePlan:true,logUnit:o.limit.unit,logLimit:cap,logUsageUpper:o.limit.unit==='bytes'?used:usage.events});
  return {day,at:now,d1Read:d.rowsRead,d1Write:d.rowsWritten,workerRequests:w.requests};
 };
 let observed=await quotaGate();const startQuota=observed;
 const verifyBudget=(o,sent)=>{if(o.day!==startQuota.day||o.d1Read<startQuota.d1Read||o.d1Write<startQuota.d1Write||o.workerRequests<startQuota.workerRequests||o.d1Read-startQuota.d1Read>maxBudget.reads||o.d1Write-startQuota.d1Write>maxBudget.writes||o.workerRequests-startQuota.workerRequests>maxBudget.worker||reads>maxBudget.reads||writes>maxBudget.writes||sent>79||sent>maxBudget.worker)fail('CUMULATIVE_QUOTA');};
 const fresh=async()=>{await checkedMain();if(clock()-observed.at>90000||new Date(clock()).toISOString().slice(0,10)!==observed.day)observed=await quotaGate();verifyBudget(observed,0);};
 step('WORKER_INVENTORY');const workers=await list('/workers/workers','worker');
 step('D1_INVENTORY');const dbs=await list('/d1/database','db');
 step('RETAINED_IDENTITY');
 const workerId0=workers.find(x=>x.name===NAME)?.id,databaseId0=dbs.find(x=>x.name===DBNAME)?.uuid;
 if(workerId0!==previous.OLD.worker||databaseId0!==previous.OLD.database)fail('RETAINED_RESOURCE');
 workerId=workerId0;databaseId=databaseId0;
 const workerUrl='/workers/workers/'+workerId,versionUrl=workerUrl+'/versions',deployUrl='/workers/scripts/'+NAME+'/deployments?page=1&per_page=100',dbUrl='/d1/database/'+databaseId;
 
 const oldSurface=async()=>{
  await routeProof();verifyWorker(await data(workerUrl),workerId,true);verifyDb(await data(dbUrl),databaseId);
  const schedules=await data('/workers/scripts/'+NAME+'/schedules'),domains=await data('/workers/domains?service='+NAME),sub=await data('/workers/scripts/'+NAME+'/subdomain');
  if(sub?.enabled!==false||sub?.previews_enabled!==false||!Array.isArray(schedules?.schedules)||schedules.schedules.length||!Array.isArray(domains)||domains.length)fail('OLD_SURFACE');
  const page=await cf(deployUrl);const prior=accepted.verifyAcceptedHistory(page);if(acceptedDeployment&&prior!==acceptedDeployment)fail('ACCEPTED_DEPLOYMENT_CHANGED');acceptedDeployment=prior;
  accepted.verifyInventory(await cf(versionUrl+'?page=1&per_page=100'));
  previous.oldVersion(await data(versionUrl+'/'+previous.OLD.version+'?include=modules','GET',undefined,8*1024*1024),clock());
  second.verifyVersion(await data(versionUrl+'/'+second.SECOND.version+'?include=modules','GET',undefined,8*1024*1024),clock());
  third.verifyVersion(await data(versionUrl+'/'+third.THIRD.version+'?include=modules','GET',undefined,8*1024*1024),clock());
  fourth.verifyVersion(await data(versionUrl+'/'+fourth.FOURTH.version+'?include=modules','GET',undefined,8*1024*1024),clock());
  fifth.version(await data(versionUrl+'/'+fifth.F.version+'?include=modules','GET',undefined,8*1024*1024),clock());
  sixth.verifyVersion(await data(versionUrl+'/'+sixth.SIX.version+'?include=modules','GET',undefined,8*1024*1024),clock());
  seventh.verifyVersion(await data(versionUrl+'/'+seventh.SEVEN.version+'?include=modules','GET',undefined,8*1024*1024),clock());
  eighth.verifyVersion(await data(versionUrl+'/'+eighth.EIGHT.version+'?include=modules','GET',undefined,8*1024*1024),clock());
  ninth.verifyVersion(await data(versionUrl+'/'+ninth.NINE.version+'?include=modules','GET',undefined,8*1024*1024),clock());
  ten.verifyVersion(await data(versionUrl+'/'+ten.TEN.version+'?include=modules','GET',undefined,8*1024*1024),clock());
  accepted.verifyVersion(await data(versionUrl+'/'+accepted.R11.version+'?include=modules','GET',undefined,8*1024*1024),clock());
 };
 await oldSurface();emit({phase:'RETAINED_ELEVEN_VERSIONS_PROVEN',workerId,databaseId,acceptedVersion:accepted.R11.version,acceptedDeployment,history:ten.prior});
 const query=async plan=>{if(!Array.isArray(plan)||!plan.length||plan.length>300||plan.some(x=>!/^SELECT /.test(x.sql)||!Array.isArray(x.params)||x.params.some(y=>typeof y!=='string')))fail('SQL_SCOPE');
  const r=await data(dbUrl+'/query','POST',{batch:plan});if(!Array.isArray(r)||r.length!==plan.length)fail('SQL_ACK');
  for(const x of r){if(x?.success!==true||!Array.isArray(x.results)||!Number.isSafeInteger(x.meta?.rows_read)||x.meta.rows_read<0||x.meta?.rows_written!==0)fail('SQL_ACK');reads+=x.meta.rows_read;}if(reads>maxBudget.reads)fail('D1_BUDGET');return r.map(x=>x.results);
 };
 await fresh();const prior=(await observation('/workers/observability/telemetry/query','POST',previous.window)).result;
 previous.verifyTelemetry(prior);emit({phase:'RETAINED_PRIOR_AUTH_PROVEN',count:1,cpuMs:8,wallMs:101,previousRequestResend:false});
 const secondObs=(await observation('/workers/observability/telemetry/query','POST',second.window)).result;second.verifyNoInvocations(secondObs);emit({phase:'RETAINED_SECOND_NO_INVOCATIONS_PROVEN',count:0,previousRequestResend:false});
 const thirdObs=(await observation('/workers/observability/telemetry/query','POST',third.window)).result;third.verifyTelemetry(thirdObs);emit({phase:'RETAINED_THIRD_AUTH_PROVEN',count:1,cpuMs:15,wallMs:231,previousRequestResend:false});
 const fourthObs=(await observation('/workers/observability/telemetry/query','POST',fourth.window)).result;fourth.verifyTelemetry(fourthObs);emit({phase:'RETAINED_FOURTH_BEGIN_PROVEN',count:4,cpuMs:[5,7,4,26],previousRequestResend:false});
 const fifthObs=(await observation('/workers/observability/telemetry/query','POST',fifth.window)).result;fifth.verifyTelemetry(fifthObs);emit({phase:'RETAINED_FIFTH_STALE_PROVEN',count:1,version:fourth.FOURTH.version,previousRequestResend:false});
 const sixthObs=(await observation('/workers/observability/telemetry/query','POST',sixth.window)).result;sixth.verifyTelemetry(sixthObs);emit({phase:'RETAINED_SIXTH_AUTH_PROVEN',count:3,cpuMs:[2,4,20],previousRequestResend:false});
 const seventhObs=(await observation('/workers/observability/telemetry/query','POST',seventh.window)).result;seventh.verifyTelemetry(seventhObs);emit({phase:'RETAINED_SEVENTH_CHALLENGE_PROVEN',count:2,cpuMs:[2,13],previousRequestResend:false});
 const eighthObs=(await observation('/workers/observability/telemetry/query','POST',eighth.window)).result;eighth.verifyTelemetry(eighthObs);emit({phase:'RETAINED_EIGHTH_SEED_PROVEN',count:1,cpuMs:0,wallMs:1,previousRequestResend:false,priorSeedLogicalRows:4});
 const ninthObs=(await observation('/workers/observability/telemetry/query','POST',ninth.window)).result;ninth.verifyTelemetry(ninthObs);emit({phase:'RETAINED_NINTH_BEGIN_PROVEN',count:2,cpuMs:[0,19],wallMs:[1,1269],previousRequestResend:false,priorSeedLogicalRows:4});
 const tenthObs=(await observation('/workers/observability/telemetry/query','POST',ten.window)).result;ten.verifyTelemetry(tenthObs);emit({phase:'RETAINED_TENTH_STOP_PROVEN',cpuMs:[1,21],wallMs:[1,631],previousRequestResend:false});
 const acceptedObs=(await observation('/workers/observability/telemetry/query','POST',accepted.window)).result;accepted.verifyNoTraffic(acceptedObs);emit({phase:'ACCEPTED_R11_NO_INVOCATIONS_PROVEN',count:0,previousRequestResend:false});
 const post=await query([q(inventorySql),state,marker]);if(hash(sorted(post[0]))!==migration.NEW||sorted(post[1])!==sorted([local.state])||sorted(post[2])!==sorted([{fixture_id:fixtureId,revision:fixtureRevision}]))fail('RETAINED_FIXTURE');
 const baselineResponse=await query([...ten.countsPlan,...ten.rowsPlan,...ten.emptyPlan]),baselineRows=baselineResponse.slice(0,-ten.emptyPlan.length),emptyRows=baselineResponse.slice(-ten.emptyPlan.length);const priorAuth=accepted.verifyRetainedBaseline(baselineRows,emptyRows,c.mode==='actual');if(emptyRows.some(x=>x?.length!==1||x[0].n!==0))fail('OLD_EMPTY');if(clock()<Math.max(priorAuth.expiresAt,priorAuth.ninthExpiresAt,priorAuth.tenthExpiresAt)*1000+15000)fail('PRIOR_UPLOAD_NOT_EXPIRED');
 emit({phase:'RETAINED_BASELINE_PROVEN',oldAuthRows:8,oldUploadRows:6,fixtureRevision,sourceRevision:CANDIDATE,rowsRead:reads,rowsWritten:0});
 await permitCheck();await oldSurface();observed=await quotaGate();verifyBudget(observed,0);await checkedMain();
 const inventoryRows=post[0];
 if(typeof fetcher.registerRecovery!=='function'||await fetcher.registerRecovery({inventoryRows,baselineRows,emptyRows,acceptedDeployment})!==true)fail('RECOVERY_TRANSPORT');
 if(clock()-observed.at>60000||new Date(clock()).toISOString().slice(0,10)!==observed.day)fail('STALE_QUOTA');
 emit({phase:'RETAINED_MIGRATION_PROVEN',definitionsAdded:0,logicalBusinessWrites:0,oldSchema:migration.OLD,newSchema:migration.NEW,oldWitnessSha256:accepted.R11.witness,priorPlanSha256:accepted.R11.plan,oldVersion:accepted.R11.version,oldDeployment:acceptedDeployment,reuploadPriorVersion:false,retryAllowed:false});
 if(!diagnostic)fail('DIAGNOSTIC_REQUIRED');
 const {artifact,runner,proxyFactory}=diagnostic;
 const secrets=Object.fromEntries(['T01_GATE','T01_AUTH','T01_AUDIT'].map(k=>[k,crypto.randomBytes(32).toString('hex')]));
 expires=clock()+890000;const bind=bindings(databaseId,secrets,expires),body={main_module:'worker.mjs',compatibility_date:'2026-11-24',annotations:{'workers/tag':TAG,'workers/message':'T01 fictional capacity validation '+CANDIDATE},modules:[{name:'worker.mjs',content_type:'application/javascript+module',content_base64:Buffer.from(artifact.source).toString('base64')}],bindings:bind};
 await fresh();phase='VERSION_UPLOAD';emit({phase,attempt:1,bundleDigest:artifact.bundleDigest,workerId,databaseId});
 const v=await data(versionUrl+'?deploy=true','POST',body,8*1024*1024);version=v?.id;if(!uuid(version)||accepted.priorVersionIds.includes(version))fail('VERSION_ACK');
 emit({phase:'VERSION_ACK',version});
 verifyVersion(await data(versionUrl+'/'+version+'?include=modules','GET',undefined,8*1024*1024),version,bind,artifact.source);
 deployment=accepted.verifyHistory(await cf(deployUrl),acceptedDeployment,version);accepted.verifyInventory(await cf(versionUrl+'?page=1&per_page=100'),version);verifyWorker(await data(workerUrl),workerId,true);
 emit({phase:'READY_PRIVATE',workerId,databaseId,version,deployment});
 const pins={origin:ORIGIN,worker:NAME,revision:CANDIDATE,database:databaseId,deployment,version};
 let surfaceAt=0,quotaAt=0;
 const surface=async()=>{await checkedMain();if(clock()+15000>=expires)fail('WINDOW_EXPIRED');verifyWorker(await data(workerUrl),workerId,true);verifyDb(await data(dbUrl),databaseId);const schedules=await data('/workers/scripts/'+NAME+'/schedules'),domains=await data('/workers/domains?service='+NAME),sub=await data('/workers/scripts/'+NAME+'/subdomain');await routeProof();if(sub?.enabled!==false||sub?.previews_enabled!==false||!Array.isArray(schedules?.schedules)||schedules.schedules.length||!Array.isArray(domains)||domains.length||accepted.verifyHistory(await cf(deployUrl),acceptedDeployment,version)!==deployment)fail('ROUTE_OR_CRON');accepted.verifyInventory(await cf(versionUrl+'?page=1&per_page=100'),version);surfaceAt=clock();};
 const proveBoundary=async p=>{
  if(!samePins(p.pins,pins)||p.fixtureId!==fixtureId||p.fixtureRevision!==fixtureRevision||p.expires!==expires||p.sent>79||p.reads>3||p.logs>88||p.rawBytes>maxBudget.logBytes||p.rawBytes>telemetryBytes)fail('PIN');
  await surface();observed=await quotaGate();verifyBudget(observed,p.sent);quotaAt=clock();
  if(clock()+15000>=expires||telemetryBytes>=maxBudget.logBytes||reads>maxBudget.reads||writes>maxBudget.writes)fail('BUDGET');
  return {verified:true,account:ACCOUNT,worker:NAME,databaseId,revision:CANDIDATE,version,deployment,workersDev:false,previewUrls:false,routes:0,crons:0,outboundBindings:0,exclusive:true,quota:true,sampled:false,observationBudgetPass:true,firstUse:true,noProduction:true,preservation:true,validUntil:Math.min(expires,surfaceAt+90000,quotaAt+90000)};
 };
 const samePins=(a,b)=>sorted(a)===sorted(b);
 let snapReads=0,canaryQueries=0,canaryCount=0;
 const readSnapshot=async(plan,scope)=>{
  if(++snapReads>3||!samePins(scope,{account:ACCOUNT,databaseId,revision:fixtureRevision,fixtureId})||!samePins(plan,runner.snapshotPlan(fixtureId))||clock()-surfaceAt>90000||clock()>=expires)fail('READ_SCOPE');
  const r=await query(plan.map(x=>q(x.sql,...x.params)));const rows=Object.fromEntries(plan.map((p,i)=>[p.name,r[i]]));return freshPlan.projectSnapshot(rows,priorAuth,snapReads===1?'open':'expired');
 };
 const observe=async(body,{remainingBytes})=>{
  if(clock()>=expires-5000||++traceReads>88||!samePins(body,telemetryQuery(body?.timeframe?.from,body?.timeframe?.to))||body.timeframe.to>clock()+1000||body.timeframe.to<clock()-30000)fail('LOG_SCOPE');
  return observation('/workers/observability/telemetry/query','POST',body,remainingBytes);
 };
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'t01-transfer-private-'));let proxy;
 try{
  const configPath=path.join(dir,'wrangler.json');fs.writeFileSync(configPath,JSON.stringify(cfg.privateProxyConfig()),{mode:0o600,flag:'wx'});
  const prove=async()=>{await surface();observed=await quotaGate();verifyBudget(observed,0);};
  const canaryLog=async from=>{if(++canaryQueries>16||clock()+360000>=expires||from<accepted.R11.end)fail('CANARY_LOG_SCOPE');return observation('/workers/observability/telemetry/query','POST',telemetryQuery(from,clock()+1));};
  const ready=await readiness.open({factory:proxyFactory,configPath,version,oldVersions:accepted.priorVersionIds,prove,log:canaryLog,clock,expires,wait,emit});proxy=ready.proxy;canaryCount=ready.count;
  if(ready.queries!==canaryQueries||canaryCount<1||canaryCount>4)fail('CANARY_RESULT');emit({phase:'READINESS_EXACT_VERSION',version,canaryCount,canaryQueries,coldFirstAppProof:false});
  if(typeof proxy?.env?.T01_TARGET?.fetch!=='function'||typeof proxy?.dispose!=='function'||ready.verifiedVersion!==version)fail('PRIVATE_TRANSPORT');
  // The local setup source is exactly the previously verified candidate BFF.
  // It generates fictional rows; no real LINE request, no copied real session.
  const setupPath=path.join(dir,'setup.mjs');fs.writeFileSync(setupPath,artifact.setupSource,{mode:0o600,flag:'wx'});
  const setupWorker=await import(require('node:url').pathToFileURL(setupPath).href);
  const seed=await seedSession.createSeed({worker:setupWorker,cfg,fixtureId,fixtureRevision,secrets,expires,clock});
  await prove();const exactPlan=seedPlan.prepare({baselineRows,emptyRows,inventoryRows,expectedInventoryDigest:migration.NEW,seedData:seed,actual:c.mode==='actual',history:ten});
  if(typeof fetcher.registerSeed!=='function'||await fetcher.registerSeed({ready,baselineRows,emptyRows,inventoryRows,seed})!==exactPlan.planSha256)fail('SEED_TRANSPORT');
  emit({phase:'DIAGNOSTIC_SEED_INTENT',logicalRows:4,oldWitnessSha256:exactPlan.oldWitnessSha256,newWitnessSha256:exactPlan.newWitnessSha256,planSha256:exactPlan.planSha256});
  const seedResponse=await data(dbUrl+'/query','POST',{batch:exactPlan.batch});
  const seedAck=seedPlan.verifyAck(exactPlan,seedResponse);reads+=seedAck.rowsRead;writes+=seedAck.physicalRowsWritten;
  if(reads>maxBudget.reads||writes>maxBudget.writes)fail('SEED_BUDGET_RECONCILE');emit({phase:'DIAGNOSTIC_SEED_ACK',...seedAck});
  const result=await runner.executeSmoke({scope:{fixtureId,fixtureRevision,year:2027,isolated:true,noOutboundLine:true,operationSuffix:'r11'},pins,gate:secrets.T01_GATE,expires,proxy,proveBoundary,readSnapshot,observe,clock,wait,emit,seededHeaders:seed.headers});
  if(result.businessDiagnosticPassed!==true||result.authPerformanceEvidence!==false||result.releaseGatePassed!==false||result.full21CasePassed!==false||result.providerEvidence!==true||result.requests!==79||result.maxCpuMs>=8||result.maxWallMs>15000||result.telemetryBytes>telemetryBytes||result.telemetryQueries!==traceReads)fail('SMOKE_NO_RETRY');
  const postRows=await query([...ten.rowsPlan,...ten.emptyPlan,...exactPlan.newRows]);ten.verifyPreserved(postRows.slice(0,-4),priorAuth,[...baselineRows.slice(1),...emptyRows],'expired');seedSession.verifyAfter(seed,postRows.slice(-4),clock());emit({phase:'RETAINED_OLD_AUTH_UPLOAD_PRESERVED',oldAuthRows:8,oldUploadRows:6,priorTransientExpiredOnly:true,rowsWritten:0});
  // Final accounting-only observation after the last invocation. No new app
  // calls, mutation, telemetry resend, recovery, or resource change after PASS.
  emit({phase:'BUSINESS_DIAGNOSTIC_CPU_INTEGRITY_PASS_QUOTA_PENDING',workerId,databaseId,version,deployment,...result});
  await wait(60000);
  const after=await quotaGate();verifyBudget(after,79);
  const deltas={d1Read:after.d1Read-startQuota.d1Read,d1Write:after.d1Write-startQuota.d1Write,worker:after.workerRequests-startQuota.workerRequests};
  const lagging=deltas.d1Read<reads||deltas.d1Write<writes||deltas.worker<79+canaryCount;
  const final={...result,retainedEvidenceSha256:hash(sorted(priorAuth)),full21CasePassed:false,quotaEstimateOnly:true,quotaFinalized:false,canaryCount,canaryQueries,coldFirstAppProof:false,quotaCheckpoint:lagging?'LAGGING_OR_UNPROVEN':'ACCOUNT_ESTIMATE_RESERVE_PASS',deltas,rowsReadRest:reads,rowsWrittenRest:writes,allObservationBytes:telemetryBytes};
  emit({phase:'BUSINESS_DIAGNOSTIC_RESULT_NOT_RELEASE_GATE',workerId,databaseId,version,deployment,...final});
  return final;
 }finally{try{if(proxy)await proxy.dispose();}finally{fs.rmSync(dir,{recursive:true,force:true});}}
}
async function buildArtifact(root,runtime,setupRoot){
 const checked=(dir,expected)=>cp.execFileSync('git',['-C',dir,'rev-parse','HEAD'],{encoding:'utf8',timeout:15000,maxBuffer:4096}).trim()===expected;
 if(!checked(root,CANDIDATE))fail('SOURCE');
 const cfg=require(path.join(root,'scripts/t01-transfer-isolated-fixture.cjs')),fixture=compileFixture(cfg);
 if(fixture.inventoryDigest!==migration.NEW)fail('FIXTURE_SCHEMA');
 const esbuild=require(require.resolve('esbuild',{paths:[runtime]})),original=path.join(root,'scripts/t01-transfer-isolated-worker.mjs'),fresh=fs.readFileSync(path.join(__dirname,'fresh-pdf-worker.mjs'),'utf8');
 if(hash(fs.readFileSync(original))!=='e4269af5723f192c5cb1022595aa0608cdc66698d93e49b8905a5a6c8f65cdbb'||hash(fresh)!=='04bc17788a3b7e1c4b01ba75f9da7bfdf614a1157e15b7691e8bf6da7072803e')fail('WRAPPER_DRIFT');
 const x=await esbuild.build({absWorkingDir:root,entryPoints:['scripts/t01-transfer-isolated-worker.mjs'],bundle:true,format:'esm',platform:'browser',target:'es2022',write:false,legalComments:'none',logLevel:'silent',metafile:true,plugins:[{name:'t01-fixed-fresh-harness',setup(b){b.onLoad({filter:/\/t01-transfer-isolated-worker\.mjs$/},a=>{if(a.path!==original)fail('WRAPPER_PATH');return {contents:fresh,loader:'js',resolveDir:path.dirname(original)};});}}]});
 if(x.outputFiles.length!==1||Object.values(x.metafile.outputs).some(o=>o.imports.length)||Object.keys(x.metafile.inputs).some(p=>p.startsWith('../')||p.includes('node_modules/')))fail('BUNDLE_IMPORT');
 const source=x.outputFiles[0].text;if(!source.includes(NAME)||zlib.gzipSync(source).length>=3*1024*1024||hash(source)!==PINNED_BUNDLE)fail('BUNDLE_DRIFT');
 const setup=await seventhProvider.buildArtifact(setupRoot,runtime);if(setup.bundleDigest!==seventh.SEVEN.bundle)fail('SETUP_SOURCE');return {revision:CANDIDATE,fixtureRevision,source,bundleDigest:hash(source),fixture,setupSource:setup.source,setupDigest:setup.bundleDigest};
}
module.exports={...old,CANDIDATE,APP_PR,WORKFLOW,PINNED_BUNDLE,buildArtifact,runMigration};
