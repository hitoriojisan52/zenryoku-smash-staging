'use strict';
// Dedicated single additive migration. No Worker upload, app dispatch, seed or dynamic SQL.
const path=require('node:path'),crypto=require('node:crypto'),old=require('../t01-transfer-business-tenth/t01-transfer-cold-provider.cjs'),ten=require('./tenth-stop-proof.cjs'),migration=require('./migration-plan.cjs');
const previous=require('../t01-transfer-retained/old-stop-proof.cjs'),second=require('../t01-transfer-history/second-stop-proof.cjs'),third=require('../t01-transfer-cold-smoke/third-stop-proof.cjs'),fourth=require('../t01-transfer-begin-smoke/fourth-stop-proof.cjs'),fifth=require('../t01-transfer-sixth-smoke/fifth-stop-proof.cjs'),sixth=require('../t01-transfer-seventh-smoke/sixth-stop-proof.cjs'),seventh=require('../t01-transfer-business-diagnostic/seventh-stop-proof.cjs'),eighth=require('../t01-transfer-business-linear/eighth-stop-proof.cjs'),ninth=require('../t01-transfer-business-tenth/ninth-stop-proof.cjs');
const {REPO,REPO_ID,OWNER,ISSUE,ACCOUNT,NAME,DBNAME,readJsonBounded,inventory,verifyWorker,verifyDb,compileFixture,fixtureId,fixtureRevision,maxBudget}=old;
const CANDIDATE='1f7fab43471eb89087b95469ba88d10be1f25dca',APP_PR=1311,WORKFLOW='.github/workflows/t01-transfer-private-migration.yml';
const uuid=x=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x??''),fail=x=>{throw Error('T01_R11_PROVIDER_'+x)},hash=x=>crypto.createHash('sha256').update(x).digest('hex'),sha=x=>/^[a-f0-9]{40}$/.test(x??''),id32=x=>/^[a-f0-9]{32}$/.test(x??''),num=x=>typeof x==='string'&&/^[1-9][0-9]{0,14}$/.test(x),token=x=>typeof x==='string'&&/^\S{20,500}$/.test(x);
const sorted=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v),q=(sql,...params)=>({sql,params:params.map(String)});
const inventorySql=migration.inventorySql,marker=q("SELECT fixture_id,revision FROM t01_isolated_fixture WHERE singleton=1"),state=q("SELECT (SELECT COUNT(*) FROM members) members,(SELECT COUNT(*) FROM app_entry_tournaments) tournaments,(SELECT COUNT(*) FROM ledger_rows) ledger,(SELECT COUNT(*) FROM operation_audit) audit");
async function runMigration({c,root,fetcher,clock=Date.now,proveCurrent,quota,workerQuota,emit=()=>{},verifyGate}){
 const step=name=>emit({phase:'PROVIDER_STEP',name});
 if(!c||!['actual','mock'].includes(c.mode)||!sha(c.main)||!num(c.permit)||!num(c.runId)||!token(c.cf)||!token(c.gh)||!token(c.ro)||c.ro===c.cf||typeof fetcher!=='function'||typeof verifyGate!=='function'||typeof proveCurrent!=='function'||typeof quota!=='function'||typeof workerQuota!=='function')fail('SCOPE');
 const cfg=require(path.join(root,'scripts/t01-transfer-isolated-fixture.cjs')),local=compileFixture(cfg);
 if(local.inventoryDigest!==migration.OLD||cfg.ACCOUNT!==ACCOUNT||cfg.TARGET!==NAME)fail('ARTIFACT');
 let reads=0,writes=0,telemetryBytes=0,workerId,databaseId;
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
 const workerUrl='/workers/workers/'+workerId,versionUrl=workerUrl+'/versions',deployUrl='/workers/scripts/'+NAME+'/deployments',dbUrl='/d1/database/'+databaseId;
 
 const oldSurface=async()=>{
  await routeProof();verifyWorker(await data(workerUrl),workerId,true);verifyDb(await data(dbUrl),databaseId);
  const schedules=await data('/workers/scripts/'+NAME+'/schedules'),domains=await data('/workers/domains?service='+NAME),sub=await data('/workers/scripts/'+NAME+'/subdomain');
  if(sub?.enabled!==false||sub?.previews_enabled!==false||!Array.isArray(schedules?.schedules)||schedules.schedules.length||!Array.isArray(domains)||domains.length)fail('OLD_SURFACE');
  ten.verifyHistory(await data(deployUrl));
  ten.verifyInventory(await cf(versionUrl+'?page=1&per_page=100'));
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
 };
 await oldSurface();emit({phase:'RETAINED_TEN_VERSIONS_PROVEN',workerId,databaseId,history:ten.prior});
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
 const post=await query([q(inventorySql),state,marker]);if(hash(sorted(post[0]))!==local.inventoryDigest||sorted(post[1])!==sorted([local.state])||sorted(post[2])!==sorted([{fixture_id:fixtureId,revision:fixtureRevision}]))fail('RETAINED_FIXTURE');
 const baselineResponse=await query([...ten.countsPlan,...ten.rowsPlan,...ten.emptyPlan]),baselineRows=baselineResponse.slice(0,-ten.emptyPlan.length),emptyRows=baselineResponse.slice(-ten.emptyPlan.length);const priorAuth=ten.verifyBaseline(baselineRows,c.mode==='actual');if(emptyRows.some(x=>x?.length!==1||x[0].n!==0))fail('OLD_EMPTY');if(clock()<Math.max(priorAuth.expiresAt,priorAuth.ninthExpiresAt,priorAuth.tenthExpiresAt)*1000+15000)fail('PRIOR_UPLOAD_NOT_EXPIRED');
 emit({phase:'RETAINED_BASELINE_PROVEN',oldAuthRows:8,oldUploadRows:6,fixtureRevision,sourceRevision:CANDIDATE,rowsRead:reads,rowsWritten:0});
 await permitCheck();await oldSurface();observed=await quotaGate();verifyBudget(observed,0);await checkedMain();
 const plan=migration.prepare({inventoryRows:post[0],baselineRows,emptyRows,actual:c.mode==='actual',now:clock()});
 if(typeof fetcher.registerMigration!=='function'||await fetcher.registerMigration({inventoryRows:post[0],baselineRows,emptyRows})!==plan.planSha256)fail('PLAN_TRANSPORT');
 if(clock()-observed.at>60000||new Date(clock()).toISOString().slice(0,10)!==observed.day)fail('STALE_QUOTA');
 emit({phase:'MIGRATION_INTENT',planSha256:plan.planSha256,oldSchema:plan.oldSchema,newSchema:plan.newSchema,definitionsAdded:1,logicalBusinessWrites:0,retryAllowed:false});
 const ack=migration.verifyAck(plan,await data(dbUrl+'/query','POST',{batch:plan.batch},1024*1024));reads+=ack.rowsRead;writes+=ack.physicalRowsWritten;
 if(reads>maxBudget.reads||writes>maxBudget.writes)fail('BUDGET_RECONCILE_NO_RETRY');
 const result={phase:'MIGRATION_ACK',...ack,workerVersions:10,workerWrites:0,appRequests:0,releaseGatePassed:false};emit(result);return result;
}
module.exports={...old,CANDIDATE,APP_PR,WORKFLOW,runMigration};
