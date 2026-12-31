'use strict';
// Closed transport for successful migration resume: no DDL path, one distinct private version/seed and fixed diagnostic only.
const p=require('./migration-provider.cjs'),g=require('./migration-gate.cjs'),ten=require('./tenth-stop-proof.cjs'),accepted=require('./r11-accepted-proof.cjs'),migration=require('./migration-plan.cjs'),old=require('../t01-transfer-retained/old-stop-proof.cjs'),second=require('../t01-transfer-history/second-stop-proof.cjs'),third=require('../t01-transfer-cold-smoke/third-stop-proof.cjs'),fourth=require('../t01-transfer-begin-smoke/fourth-stop-proof.cjs'),fifth=require('../t01-transfer-sixth-smoke/fifth-stop-proof.cjs'),sixth=require('../t01-transfer-seventh-smoke/sixth-stop-proof.cjs'),seventh=require('../t01-transfer-business-diagnostic/seventh-stop-proof.cjs'),eighth=require('../t01-transfer-business-linear/eighth-stop-proof.cjs'),ninth=require('../t01-transfer-business-tenth/ninth-stop-proof.cjs');
const seedSession=require('../t01-transfer-business-tenth/seed-session.cjs'),seedPlan=require('../t01-transfer-business-tenth/seed-plan.cjs'),readiness=require('../t01-transfer-business-tenth/readiness.cjs');
const {createHash}=require('node:crypto'),hash=x=>createHash('sha256').update(x).digest('hex');
const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v),same=(a,b)=>stable(a)===stable(b);
const fail=x=>{throw Error('T01_R11_TRANSPORT_'+x)},uuid=x=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x??''),id32=x=>/^[a-f0-9]{32}$/.test(x??'');
const gb='https://api.github.com/repos/'+p.REPO+'/',base='https://api.cloudflare.com/client/v4',cb=base+'/accounts/'+p.ACCOUNT;
const parse=x=>{try{return JSON.parse(x)}catch{fail('JSON')}};
const queryBody=(sql,...params)=>({sql,params:params.map(String)});
const inventorySql=migration.inventorySql;
const post={batch:[queryBody(inventorySql),queryBody("SELECT (SELECT COUNT(*) FROM members) members,(SELECT COUNT(*) FROM app_entry_tournaments) tournaments,(SELECT COUNT(*) FROM ledger_rows) ledger,(SELECT COUNT(*) FROM operation_audit) audit"),queryBody("SELECT fixture_id,revision FROM t01_isolated_fixture WHERE singleton=1")]};
function makeTransport(c,fetcher,clock=Date.now,verifyGate,diagnostic){
 if(!c||!['actual','mock'].includes(c.mode)||c.cf===c.ro||typeof fetcher!=='function'||typeof verifyGate!=='function')fail('SCOPE');
 if(c.mode==='actual'&&!diagnostic)fail('DIAGNOSTIC_REQUIRED');
 const artifact=diagnostic?.artifact,runner=diagnostic?.runner;if(diagnostic&&(!artifact||artifact.revision!==p.CANDIDATE||artifact.bundleDigest!==p.PINNED_BUNDLE||hash(artifact.source??'')!==artifact.bundleDigest||artifact.fixture?.inventoryDigest!==migration.NEW||typeof runner?.snapshotPlan!=='function'))fail('DIAGNOSTIC_ARTIFACT');
 const worker=old.OLD.worker,db=old.OLD.database;let attempted=false,stopped=false,baselineHash,inventoryHash,oldTelemetry=0,gateChecks=0,postReads=0,baselineReads=0,migrationAck=false,acceptedDeployment,version,versionExpires,readyReceipt,canaryProofs=0,versionAttempted=false,seedAttempted=false,seedAck=false,seedSpec,newSecrets,queries=0,canaryQueries=0,snapshots=0,preservedReads=0;const canaryTraces=new Set();
 const zoneIds=new Set(),ghPaths=new Set(['git/ref/heads/main','actions/runs/'+c.runId,'actions/runs/'+accepted.R11.run,'actions/runs/'+accepted.R11.run+'/jobs?filter=latest&per_page=100','actions/runs/'+g.DIAG.run,'actions/runs/'+g.DIAG.run+'/jobs?filter=latest&per_page=100','actions/runs/'+g.READ.run,'actions/runs/'+g.READ.run+'/jobs?filter=latest&per_page=100','actions/workflows/'+p.WORKFLOW.split('/').at(-1),'actions/workflows/'+p.WORKFLOW.split('/').at(-1)+'/runs?event=issue_comment&per_page=100','issues/comments/'+c.permit,'pulls/'+p.APP_PR,'actions/runs?event=pull_request&head_sha='+p.CANDIDATE+'&per_page=100']);
 const ot=async (url,opt)=>{
  if(stopped||opt?.redirect!=='manual'||!['GET','POST'].includes(opt.method))fail('STOP_OR_METHOD');
  const u=new URL(url),auth=opt.headers?.authorization,read=opt.method==='GET'&&opt.body===undefined;
  if(url.startsWith(gb)){if(!read||auth!=='Bearer '+c.gh||!ghPaths.has(url.slice(gb.length)))fail('GH_SCOPE');const r=await fetcher(url,opt);if(r?.ok===true&&r.headers?.get('link'))fail('GH_PAGINATION');return r;}
  const ro=auth==='Bearer '+c.ro;
  if(ro&&url===base+'/graphql'&&opt.method==='POST'){
   const b=parse(opt.body),day=new Date(clock()).toISOString().slice(0,10);
   if(Object.keys(b).sort().join()!=='query,variables'||b.variables?.accountTag!==p.ACCOUNT)fail('GRAPH_SCOPE');
   const allowed=[['query EntryQuota($accountTag: string!, $day: Date!) { viewer { accounts(filter:{accountTag:$accountTag}) { d1AnalyticsAdaptiveGroups(limit:1,filter:{date_geq:$day,date_leq:$day},orderBy:[date_DESC]) { dimensions { date } sum { rowsRead rowsWritten } } } } }',b.variables.day===day&&Object.keys(b.variables).sort().join()==='accountTag,day'],['query StageWorkerUsage($accountTag: string!, $start: Time!, $end: Time!) { viewer { accounts(filter:{accountTag:$accountTag}) { workersInvocationsAdaptive(limit:1,filter:{datetime_geq:$start,datetime_lt:$end}) { sum { requests } } } } }',Object.keys(b.variables).sort().join()==='accountTag,end,start'&&b.variables.start===day+'T00:00:00.000Z'&&Date.parse(b.variables.end)<=clock()+1000&&Date.parse(b.variables.end)>=clock()-30000]];
   if(!allowed.some(([q,v])=>q===b.query&&v))fail('GRAPH_SCOPE');
   return fetcher(url,opt);
  }
  if(ro){
   if(read&&url===cb+'/observability/usage/limit')return fetcher(url,opt);
   if(read&&url.startsWith(cb+'/workers/observability/usage?from=')){if([...u.searchParams.keys()].join()!=='from,to'||Number(u.searchParams.get('from'))!==Date.parse(new Date(clock()).toISOString().slice(0,10)+'T00:00:00Z')||Number(u.searchParams.get('to'))>clock()+1000||Number(u.searchParams.get('to'))<clock()-30000)fail('USAGE_SCOPE');return fetcher(url,opt);}
   if(url===cb+'/workers/observability/telemetry/query'&&opt.method==='POST'){
    const b=parse(opt.body);
    if(!version){if(attempted||++oldTelemetry>11||clock()<accepted.R11.end||!same(b,[old.window,second.window,third.window,fourth.window,fifth.window,sixth.window,seventh.window,eighth.window,ninth.window,ten.window,accepted.window][oldTelemetry-1]))fail('OLD_OBS_SCOPE');const r=await fetcher(url,opt);if(oldTelemetry===11){if(!r.ok||r.redirected!==false)fail('ACCEPTED_OBS_ACK');const j=await p.readJsonBounded(r.clone(),256*1024);if(j.success!==true)fail('ACCEPTED_OBS_ACK');accepted.verifyNoTraffic(j.result);}return r;}
    if((snapshots===0?++canaryQueries>16:++queries>88)||!same(b,p.telemetryQuery(b?.timeframe?.from,b?.timeframe?.to))||b.timeframe.from<accepted.R11.end||b.timeframe.to>clock()+1000||b.timeframe.to<clock()-30000)fail('OBS_SCOPE');
    const r=await fetcher(url,opt);
    if(snapshots===0){
     if(seedSpec||!r.ok||r.redirected!==false)fail('CANARY_ACK');
     const j=await p.readJsonBounded(r.clone(),256*1024);
     if(j.success!==true||j.errors!=null&&(!Array.isArray(j.errors)||j.errors.length))fail('CANARY_ACK');
     const t=j.result,trace=t?.events?.events?.[0]?.$workers?.event?.request?.headers?.['x-zs-t01-trace'];
     if(t?.events?.count>0&&!/^[a-f0-9]{16}$/.test(trace??''))fail('CANARY_TRACE');
     const event=readiness.observe(t,{version,trace,oldVersions:accepted.priorVersionIds});
     if(event){
      if(readyReceipt||canaryTraces.has(trace)||++canaryProofs>4)fail('CANARY_DUPLICATE');canaryTraces.add(trace);
      if(event.version===version)readyReceipt={trace,from:b.timeframe.from,...event,observed:clock()};
     }
    }
    return r;
   }
   fail('RO_SCOPE');
  }
  if(auth!=='Bearer '+c.cf)fail('CF_TOKEN');
  const w=worker?cb+'/workers/workers/'+worker:null,d=db?cb+'/d1/database/'+db:null;
  if(read&&url===base+'/zones?account.id='+p.ACCOUNT+'&page=1&per_page=50&type=full,partial,secondary,internal'){
   const r=await fetcher(url,opt);if(r.ok){let j;try{j=await p.readJsonBounded(r.clone(),4*1024*1024);}catch(e){stopped=true;void r.body?.cancel().catch(()=>{});throw e;}zoneIds.clear();if(Array.isArray(j.result)&&j.result.length<=50&&j.result.every(z=>id32(z.id)&&z.account?.id===p.ACCOUNT))for(const z of j.result)zoneIds.add(z.id);}return r;
  }
  if(read&&[...zoneIds].some(z=>url===base+'/zones/'+z+'/workers/routes'))return fetcher(url,opt);
  const reads=[cb+'/workers/workers?page=1&per_page=100',cb+'/d1/database?page=1&per_page=100',w,w+'/versions?page=1&per_page=100',d,w+'/versions/'+old.OLD.version+'?include=modules',w+'/versions/'+second.SECOND.version+'?include=modules',w+'/versions/'+third.THIRD.version+'?include=modules',w+'/versions/'+fourth.FOURTH.version+'?include=modules',w+'/versions/'+fifth.F.version+'?include=modules',w+'/versions/'+sixth.SIX.version+'?include=modules',w+'/versions/'+seventh.SEVEN.version+'?include=modules',w+'/versions/'+eighth.EIGHT.version+'?include=modules',w+'/versions/'+ninth.NINE.version+'?include=modules',cb+'/workers/scripts/'+p.NAME+'/deployments?page=1&per_page=100',cb+'/workers/scripts/'+p.NAME+'/schedules',cb+'/workers/domains?service='+p.NAME,cb+'/workers/scripts/'+p.NAME+'/subdomain',w+'/versions/'+ten.TEN.version+'?include=modules',w+'/versions/'+accepted.R11.version+'?include=modules',...(version?[w+'/versions/'+version+'?include=modules']:[])];
  if(read&&reads.includes(url)){const r=await fetcher(url,opt);if(url===cb+'/workers/scripts/'+p.NAME+'/deployments?page=1&per_page=100'&&!version){if(!r.ok||r.redirected!==false)fail('HISTORY_ACK');const j=await p.readJsonBounded(r.clone(),1024*1024),id=accepted.verifyAcceptedHistory(j);if(acceptedDeployment&&id!==acceptedDeployment)fail('HISTORY_CHANGED');acceptedDeployment=id;}return r;}
  if(opt.method!=='POST'||typeof opt.body!=='string')fail('MUTATION_SCOPE');
  const b=parse(opt.body);
  if(url===d+'/query'){
   if(!attempted&&gateChecks===1&&oldTelemetry===11&&same(b,post)&&++postReads===1){
    const r=await fetcher(url,opt);let j;try{j=await p.readJsonBounded(r.clone(),4*1024*1024);}catch(e){stopped=true;throw e;}
    if(!r.ok||r.redirected!==false||j.success!==true||!Array.isArray(j.result)||j.result.length!==3||j.result.some(x=>x.success!==true||x.meta?.rows_written!==0||!Array.isArray(x.results)))fail('INVENTORY_ACK');
    inventoryHash=hash(stable(j.result[0].results));if(inventoryHash!==migration.NEW)fail('INVENTORY');return r;
   }
   if(!attempted&&gateChecks===1&&postReads===1&&same(b,{batch:[...ten.countsPlan,...ten.rowsPlan,...ten.emptyPlan]})&&++baselineReads===1){
    const r=await fetcher(url,opt);let j;try{j=await p.readJsonBounded(r.clone(),4*1024*1024);}catch(e){stopped=true;throw e;}
    if(!r.ok||r.redirected!==false||j.success!==true||!Array.isArray(j.result)||j.result.length!==1+ten.rowsPlan.length+ten.emptyPlan.length||j.result.some(x=>x.success!==true||x.meta?.rows_written!==0||!Array.isArray(x.results)))fail('BASELINE_ACK');
    baselineHash=hash(stable(j.result.map(x=>x.results)));return r;
   }
   if(diagnostic&&version){
   const snap={batch:runner.snapshotPlan(p.fixtureId).map(x=>queryBody(x.sql,...x.params))};
   if(version&&gateChecks===2&&seedSpec&&!seedAttempted&&same(b,{batch:seedSpec.batch})){
    if(clock()>=versionExpires-360000||clock()-seedSpec.seedFinished>30000)fail('SEED_EXPIRED');
    seedAttempted=true;
    try{const r=await fetcher(url,opt);if(!r.ok||r.redirected!==false){stopped=true;return r;}const j=await p.readJsonBounded(r.clone(),1024*1024);if(j.success!==true)fail('SEED_ACK');try{seedPlan.verifyAck(seedSpec,j.result);}catch(e){const code=e?.message??'';if(/^T01_DIAGNOSTIC_PLAN_[A-Z_]+$/.test(code))fail('SEED_ACK_VERIFICATION_'+code.split('T01_DIAGNOSTIC_PLAN_')[1]);throw e;}seedAck=true;return r;}catch(e){stopped=true;throw e;}
   }
   if(version&&gateChecks===2&&seedAck&&same(b,snap)&&++snapshots<=3)return fetcher(url,opt);
   if(version&&gateChecks===2&&seedAck&&snapshots>=2&&same(b,{batch:[...ten.rowsPlan,...ten.emptyPlan,...seedSpec.newRows]})&&++preservedReads===1)return fetcher(url,opt);
   fail('SQL_SCOPE');}
   fail('DDL_ALREADY_COMMITTED');
  }
  if(url!==w+'/versions?deploy=true'||gateChecks!==2||!migrationAck||!diagnostic||versionAttempted||version||clock()<accepted.R11.end||oldTelemetry!==11||postReads!==1||baselineReads!==1)fail('MUTATION_SCOPE');
  const exp=b.bindings?.find(x=>x.name==='T01_EXPIRES')?.text,keys=['T01_GATE','T01_AUTH','T01_AUDIT'],secrets=Object.fromEntries(keys.map(k=>[k,b.bindings?.find(x=>x.name===k)?.text]));
  if(!/^\d{13}$/.test(exp??'')||Number(exp)<clock()+800000||Number(exp)>clock()+900000||Object.values(secrets).some(v=>!/^([a-f0-9]{64})$/.test(v??''))||new Set(Object.values(secrets)).size!==3||!same(b.bindings,p.bindings(db,secrets,Number(exp)))||Object.keys(b).sort().join()!=='annotations,bindings,compatibility_date,main_module,modules'||!same(b.annotations,{'workers/tag':'zs-t01-transfer-isolated-v1','workers/message':'T01 fictional capacity validation '+p.CANDIDATE})||b.main_module!=='worker.mjs'||b.compatibility_date!=='2026-11-24'||b.modules?.length!==1||b.modules[0].name!=='worker.mjs'||b.modules[0].content_type!=='application/javascript+module'||hash(Buffer.from(b.modules[0].content_base64??'','base64'))!==artifact.bundleDigest||artifact.bundleDigest!==p.PINNED_BUNDLE)fail('VERSION_SCOPE');
  versionAttempted=true;newSecrets=secrets;versionExpires=Number(exp);
  try{
   const r=await fetcher(url,opt);if(!r?.ok||r.redirected!==false){stopped=true;return r;}
   let j;try{j=await p.readJsonBounded(r.clone(),256*1024);}catch(e){void r.body?.cancel().catch(()=>{});throw e;}
   if(j.success!==true||!uuid(j.result?.id)||accepted.priorVersionIds.includes(j.result.id)){stopped=true;fail('VERSION_ACK');}version=j.result.id;return r;
  }catch(e){stopped=true;throw e;}
 };
 ot.registerRecovery=async({inventoryRows,baselineRows,emptyRows,acceptedDeployment:observed})=>{
  if(stopped||attempted||migrationAck||gateChecks!==2||oldTelemetry!==11||postReads!==1||baselineReads!==1||!acceptedDeployment||observed!==acceptedDeployment||hash(stable(inventoryRows))!==inventoryHash||inventoryHash!==migration.NEW||hash(stable([...baselineRows,...emptyRows]))!==baselineHash)fail('RECOVERY_REGISTRATION');
  accepted.verifyRetainedBaseline(baselineRows,emptyRows,c.mode==='actual');migrationAck=true;attempted=true;return true;
 };
 ot.registerSeed=async({ready,baselineRows,emptyRows,inventoryRows,seed})=>{
  if(stopped||!version||gateChecks!==2||!migrationAck||!versionAttempted||seedSpec||seedAttempted||snapshots!==0||!newSecrets||ready?.verifiedVersion!==version||ready.count<1||ready.count>4||ready.count!==canaryProofs||ready.queries!==canaryQueries||ready.queries<ready.count||!readyReceipt||!same(ready.proof,{trace:readyReceipt.trace,from:readyReceipt.from,version:readyReceipt.version,cpuMs:readyReceipt.cpuMs,wallMs:readyReceipt.wallMs})||clock()-readyReceipt.observed>90000||seed.started<readyReceipt.observed||clock()+360000>=versionExpires||ready.coldFirstAppProof!==false||hash(stable([...baselineRows,...emptyRows]))!==baselineHash||hash(stable(inventoryRows))!==inventoryHash||clock()-seed.finished>30000||clock()<seed.finished)fail('SEED_REGISTRATION');
  seedSession.verifySeedCrypto(seed,newSecrets);seedSpec=seedPlan.prepare({baselineRows,emptyRows,inventoryRows,expectedInventoryDigest:migration.NEW,seedData:seed,actual:c.mode==='actual',history:ten});seedSpec.seedFinished=seed.finished;return seedSpec.planSha256;
 };
 ot.verifyGate=async args=>{if(stopped||gateChecks>=2||attempted||args?.c!==c||await verifyGate(args)!==true)fail('GATE');gateChecks++;return true;};
 return ot;
}
module.exports={makeTransport};
