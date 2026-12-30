'use strict';
// Dedicated first-use only. No shared/prod resource, no LINE, no route,
// retries, replacement, cleanup, or account setting changes. The only logs
// enabled are the NEW test Worker's free invocation logs.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto'),zlib=require('node:zlib'),{DatabaseSync}=require('node:sqlite');
const CANDIDATE='5ba04a46ad9bd43e6358c5209c5158a824997e86',REPO='hitoriojisan52/zenryoku-smash-staging',REPO_ID=1459765623,OWNER=357278270,ISSUE=731;
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5',NAME='zenryoku-smash-t01-capacity-isolated',DBNAME=NAME+'-d1',ORIGIN='https://t01-capacity-isolated.invalid',WORKFLOW='.github/workflows/t01-isolated-provider-once.yml',TAG='zs-t01-capacity-isolated-v1';
const fail=s=>{throw Error('T01_PROVIDER_'+s)},hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x),id32=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x),uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x),num=x=>typeof x==='string'&&/^[1-9][0-9]{0,14}$/.test(x),token=x=>typeof x==='string'&&/^\S{20,500}$/.test(x);
const sorted=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const inventorySql="SELECT type,name,tbl_name,sql FROM sqlite_master WHERE substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV' AND sql IS NOT NULL ORDER BY type,name";
const fixtureId='t01-fiction-'+hash(CANDIDATE).slice(0,12),q=(sql,...params)=>({sql,params:params.map(x=>String(x))});
const guard=q("SELECT CASE WHEN NOT EXISTS ("+inventorySql+") THEN 1 ELSE json_extract('T01_NOT_EMPTY','$.abort') END AS authorized");
const marker=q("SELECT fixture_id,revision FROM t01_isolated_fixture WHERE singleton=1");
const state=q("SELECT (SELECT COUNT(*) FROM members) members,(SELECT COUNT(*) FROM app_entry_tournaments) tournaments,(SELECT COUNT(*) FROM ledger_rows) ledger,(SELECT COUNT(*) FROM operation_audit) audit");
const maxBudget={reads:100000,writes:5000,worker:100,logBytes:16*1024*1024};
const current=(root,expected)=>{const git=(...args)=>cp.execFileSync('git',['-C',root,...args],{encoding:'utf8',timeout:15000,maxBuffer:4096}).trim();if(git('rev-parse','HEAD')!==expected)fail('SOURCE');};
function compileFixture(cfg){
 const d=new DatabaseSync(':memory:');try{d.exec('PRAGMA foreign_keys=ON');let rest=cfg.fixtureSql(fixtureId,CANDIDATE),batch=[guard];
 while(rest.trim()){const st=d.prepare(rest),src=st.sourceSQL;if(!src||!rest.startsWith(src)||!src.trimEnd().endsWith(';'))fail('SQL_SPLIT');st.run();batch.push(q(src.trim()));rest=rest.slice(src.length);}
 const expected=d.prepare(inventorySql).all(),s=d.prepare(state.sql).get(),m=d.prepare(marker.sql).get();
 if(batch.length>300||Buffer.byteLength(JSON.stringify({batch}))>900000||s.members!==2||s.tournaments!==0||s.ledger!==1||s.audit!==2||m.fixture_id!==fixtureId||m.revision!==CANDIDATE)fail('FIXTURE');
 return {batch,inventoryDigest:hash(sorted(expected)),state:s};
 }finally{d.close();}
}
async function buildArtifact(root,runtime,retained=false){
 const sourceRevision=retained?require('./t01-retained-auth-baseline.cjs').NEW_CANDIDATE:CANDIDATE;
 current(root,sourceRevision);const cfg=require(path.join(root,'scripts/t01-isolated-fixture.cjs')),fixture=compileFixture(cfg);
 const esbuild=require(require.resolve('esbuild',{paths:[runtime]}));
 const result=await esbuild.build({absWorkingDir:root,entryPoints:['scripts/t01-isolated-worker.mjs'],bundle:true,format:'esm',platform:'browser',target:'es2022',write:false,legalComments:'none',logLevel:'silent',metafile:true});
 if(result.outputFiles.length!==1||Object.values(result.metafile.outputs).some(o=>o.imports.length)||Object.keys(result.metafile.inputs).some(p=>p.startsWith('../')||p.includes('node_modules/')))fail('BUNDLE_IMPORT');
 const source=result.outputFiles[0].text;if(!source.includes(NAME)||zlib.gzipSync(source).length>=3*1024*1024)fail('BUNDLE_SIZE');
 return {revision:sourceRevision,...(retained?{fixtureRevision:CANDIDATE}:{}),source,bundleDigest:hash(source),fixture};
}
function authorize(e,event){
 const i=event?.inputs??{};
 if(e.GITHUB_ACTIONS!=='true'||e.GITHUB_REPOSITORY!==REPO||e.GITHUB_REPOSITORY_ID!==String(REPO_ID)||e.GITHUB_ACTOR_ID!==String(OWNER)||e.GITHUB_EVENT_NAME!=='workflow_dispatch'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_RUN_ATTEMPT!=='1'||e.GITHUB_JOB!=='execute'||e.GITHUB_WORKFLOW_REF!==REPO+'/'+WORKFLOW+'@refs/heads/main'||e.GITHUB_WORKFLOW_SHA!==e.GITHUB_SHA||event?.sender?.id!==OWNER||event?.repository?.id!==REPO_ID||event?.repository?.full_name!==REPO||!['main','refs/heads/main'].includes(event?.ref)||Object.keys(i).sort().join()!=='confirm_free_plan,expected_sha,permit_record'||i.confirm_free_plan!=='true'||!sha(i.expected_sha)||i.expected_sha!==e.GITHUB_SHA||!num(i.permit_record)||!num(e.GITHUB_RUN_ID)||e.ZS_ISOLATED_ACCOUNT_ID!==ACCOUNT||!token(e.ZS_ISOLATED_PROVISION_TOKEN)||!token(e.GH_TOKEN))fail('OWNER_SCOPE');
 return {main:i.expected_sha,permit:i.permit_record,runId:e.GITHUB_RUN_ID,cf:e.ZS_ISOLATED_PROVISION_TOKEN,gh:e.GH_TOKEN};
}
const permitText=main=>'Q29-T01-ISOLATED-FIRST-RUN-V1 main='+main+' candidate='+CANDIDATE+' target='+NAME+' free-invocation-logs=confirmed';
function verifyPermit(c,comment,run,prior,now){
 const at=Date.parse(comment?.created_at);
 if(comment?.id!==Number(c.permit)||comment?.user?.id!==OWNER||comment.issue_url!=='https://api.github.com/repos/'+REPO+'/issues/'+ISSUE||comment.body!==permitText(c.main)||!Number.isFinite(at)||comment.updated_at!==comment.created_at||now<at||now-at>30*60000||run?.id!==Number(c.runId)||run.path!==WORKFLOW||run.head_sha!==c.main||run.repository?.full_name!==REPO||run.head_branch!=='main'||run.event!=='workflow_dispatch'||run.run_attempt!==1||run.actor?.id!==OWNER||run.triggering_actor?.id!==OWNER||prior?.total_count!==1||prior.workflow_runs?.length!==1||prior.workflow_runs[0].id!==run.id)fail('PERMIT');
}
function inventory(rows,key,ok){
 if(!Array.isArray(rows)||rows.length>100||rows.some(x=>!ok(x?.[key])||typeof x.name!=='string'||!x.name)||new Set(rows.map(x=>x[key])).size!==rows.length||new Set(rows.map(x=>x.name)).size!==rows.length)fail('INVENTORY');
 return rows;
}
const workerBody={name:NAME,logpush:false,observability:{enabled:true,head_sampling_rate:1,logs:{enabled:true,head_sampling_rate:1,persist:true,invocation_logs:true},traces:{enabled:false,persist:false}},subdomain:{enabled:false,previews_enabled:false},tags:[TAG],tail_consumers:[]};
function verifyWorker(x,workerId,deployed){
 if(!id32(workerId)||x?.id!==workerId||x.name!==NAME||(deployed?!Number.isFinite(Date.parse(x.deployed_on)):x.deployed_on!==null)||x.logpush!==false||x.observability?.enabled!==true||x.observability?.logs?.enabled!==true||x.observability?.logs?.persist!==true||x.observability?.logs?.head_sampling_rate!==1||x.observability?.logs?.invocation_logs!==true||x.observability?.traces?.enabled!==false||x.subdomain?.enabled!==false||x.subdomain?.previews_enabled!==false||!Array.isArray(x.tail_consumers)||x.tail_consumers.length||sorted(x.tags)!==sorted([TAG])||!x.references||Object.keys(x.references).sort().join(',')!=='dispatch_namespace_outbounds,domains,durable_objects,queues,workers'||Object.values(x.references).some(r=>!Array.isArray(r)||r.length))fail('WORKER_SURFACE');
}
function verifyDb(x,databaseId){if(!uuid(databaseId)||x?.uuid!==databaseId||x.name!==DBNAME)fail('DB_SURFACE');}
function bindings(databaseId,secrets,expires){return [{name:'T01_DB',type:'d1',database_id:databaseId},...Object.entries({T01_FIXTURE:fixtureId,T01_REVISION:CANDIDATE,T01_EXPIRES:String(expires)}).map(([name,text])=>({name,type:'plain_text',text})),...Object.entries(secrets).map(([name,text])=>({name,type:'secret_text',text}))];}
function verifyVersion(v,id,expected,source){
 if(v?.id!==id||!uuid(id)||v.main_module!=='worker.mjs'||v.compatibility_date!=='2026-11-24'||!Array.isArray(v.urls)||v.urls.length||!Array.isArray(v.modules)||v.modules.length!==1||v.modules[0].name!=='worker.mjs'||v.modules[0].content_type!=='application/javascript+module'||hash(Buffer.from(v.modules[0].content_base64??'','base64'))!==hash(source)||!Array.isArray(v.bindings)||v.bindings.length!==expected.length)fail('VERSION');
 for(const e of expected){const x=v.bindings.find(b=>b.name===e.name);if(x?.type!==e.type||e.type==='d1'&&x.database_id!==e.database_id||e.type==='plain_text'&&x.text!==e.text)fail('BINDING');}
}
function verifyDeployment(x,version){if(!Array.isArray(x?.deployments)||x.deployments.length!==1||!uuid(x.deployments[0]?.id)||x.deployments[0].versions?.length!==1||x.deployments[0].versions[0].version_id!==version||x.deployments[0].versions[0].percentage!==100)fail('DEPLOYMENT');return x.deployments[0].id;}
function verifyResumedDeployment(x,version,oldVersion,oldDeployment){
 const arr=x?.deployments;
 if(!Array.isArray(arr)||arr.length!==2||version===oldVersion||!uuid(oldDeployment))fail('RESUME_DEPLOYMENT_HISTORY');
 const [current,previous]=arr;
 const newId=verifyDeployment({deployments:[current]},version);
 if(newId===oldDeployment||verifyDeployment({deployments:[previous]},oldVersion)!==oldDeployment)fail('RESUME_DEPLOYMENT_HISTORY');
 return newId;
}
function verifyFixedDeploymentHistory(x,history){
 if(!Array.isArray(x?.deployments)||x.deployments.length!==history.length||new Set(history.map(h=>h.version)).size!==history.length||new Set(history.map(h=>h.deployment)).size!==history.length)fail('FIXED_DEPLOYMENT_HISTORY');
 for(let n=0;n<history.length;n++)if(verifyDeployment({deployments:[x.deployments[n]]},history[n].version)!==history[n].deployment)fail('FIXED_DEPLOYMENT_HISTORY');
 return history[0].deployment;
}
function telemetryQuery(from,to){if(!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||to<=from||to-from>900000)fail('TRACE_WINDOW');return {queryId:'t01-isolated-invocations',dry:true,view:'events',limit:40,timeframe:{from,to},parameters:{datasets:['cloudflare-workers'],filterCombination:'and',filters:[{key:'$metadata.service',operation:'eq',type:'string',value:NAME},{key:'$metadata.type',operation:'eq',type:'string',value:'cf-worker-event'}],limit:40}};}
function extractTrace(x,trace,version){
 if(!/^[a-f0-9]{16}$/.test(trace)||x?.run?.accountId!==ACCOUNT||x.run.dry!==true||x.run.status!=='COMPLETED'||x.statistics?.abr_level!==undefined&&x.statistics.abr_level!==1||!Array.isArray(x.events?.events)||x.events.count!==x.events.events.length||x.events.events.length>34)fail('TELEMETRY_RESULT');
 const rows=x.events.events;
 if(rows.some(r=>r.dataset!=='cloudflare-workers'||r.$metadata?.service!==NAME||r.$metadata?.type!=='cf-worker-event'||r.$workers?.scriptName!==NAME||r.$workers?.scriptVersion?.id!==version||r.$workers?.eventType!=='fetch'||r.$workers?.truncated===true||r.$workers?.preview))fail('TRACE_SCOPE');
 const matches=rows.filter(r=>r.$workers?.event?.request?.headers?.['x-zs-t01-trace']===trace);
 if(!matches.length)return null;if(matches.length!==1)fail('TRACE_DUPLICATE');
 const w=matches[0].$workers,req=w.event.request,res=w.event.response;
 if(!Number.isFinite(w.cpuTimeMs)||w.cpuTimeMs<0||!Number.isFinite(w.wallTimeMs)||w.wallTimeMs<0||!Number.isInteger(res?.status)||typeof req.url!=='string'||!req.url.startsWith(ORIGIN+'/d1-app/v1/'))fail('TRACE_MISSING');
 // No raw headers, token, IP, body or logs retained.
 return {scriptName:w.scriptName,scriptVersion:{id:w.scriptVersion.id},outcome:w.outcome,cpuTimeMs:w.cpuTimeMs,wallTimeMs:w.wallTimeMs,event:{request:{url:req.url,method:req.method,headers:{'x-zs-t01-trace':trace}},response:{status:res.status}}};
}
module.exports={CANDIDATE,REPO,REPO_ID,OWNER,ISSUE,ACCOUNT,NAME,DBNAME,ORIGIN,WORKFLOW,fixtureId,compileFixture,buildArtifact,authorize,permitText,verifyPermit,inventory,workerBody,verifyWorker,verifyDb,bindings,verifyVersion,verifyDeployment,verifyResumedDeployment,verifyFixedDeploymentHistory,telemetryQuery,extractTrace,maxBudget};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function runProvider({c,artifact,root,runtime,fetcher=fetch,clock=Date.now,wait=sleep,proveCurrent,quota,workerQuota,proxyFactory,runner,emit=()=>{},diagnosticPermit,recoveryPermit,resumeExisting,guardDiagnostic,versionCanary}){
 const diagnosis=typeof diagnosticPermit==='function',recovery=typeof recoveryPermit==='function';
 if(diagnosis&&recovery)fail('SCOPE');
 const existing=resumeExisting!==undefined;
 // A separate audited execution route supplies exactly the historically ACKed
 // resources. The original creation path cannot select these resources.
 const first=existing?require('./t01-existing-inspect.cjs'):null;
 const previous=existing?require('./t01-post403-proof.cjs'):null;
 const post403=existing&&resumeExisting.version!==first.V;
 const third=post403&&resumeExisting.version!==previous.V;
 const retainingAuth=third&&resumeExisting.version===require('./t01-retained-auth-baseline.cjs').V;
 const old=retainingAuth?require('./t01-retained-auth-baseline.cjs'):third?require('./t01-third-guard-proof.cjs'):post403?previous:first;
 const sourceRevision=retainingAuth?old.NEW_CANDIDATE:CANDIDATE;
 const guardOnly=third&&guardDiagnostic!==undefined,skew=third&&versionCanary!==undefined;
 const diagSource=guardOnly?fs.readFileSync(path.join(__dirname,'t01-isolated-guard-diagnostic.mjs'),'utf8'):null;
 const DIAG_HASH='8d6c3a226c00a46b6bbaa6108e723b1a1b6d9398356cdcf4dd31c4a8dc5295e4';
 if(third&&guardOnly===skew||guardOnly&&(typeof guardDiagnostic?.probe!=='function'||hash(diagSource)!==DIAG_HASH)||skew&&typeof versionCanary?.open!=='function'||!third&&(guardDiagnostic!==undefined||versionCanary!==undefined))fail('GUARD_DIAG_SCOPE');
 if(existing&&(!recovery||diagnosis||sorted(resumeExisting)!==sorted({workerId:old.W,databaseId:old.DB,version:old.V,deployment:old.DEP,bundleDigest:old.BUNDLE})||(!retainingAuth&&artifact?.bundleDigest!==old.BUNDLE)||(retainingAuth&&(!skew||guardOnly||artifact?.fixtureRevision!==CANDIDATE||artifact?.bundleDigest===old.BUNDLE))))fail('RESUME_SCOPE');
 const step=(name)=>{if(diagnosis||recovery)emit({phase:'DIAGNOSTIC_STEP',name});};
 step('FIXED_INPUT');
 if(!c||!sha(c.main)||!num(c.permit)||!num(c.runId)||!token(c.cf)||!token(c.gh)||typeof proveCurrent!=='function'||typeof quota!=='function'||typeof workerQuota!=='function'||typeof proxyFactory!=='function'||typeof runner?.runIsolated!=='function'||artifact?.revision!==sourceRevision||artifact.bundleDigest!==hash(artifact.source??'')||zlib.gzipSync(artifact.source).length>=3*1024*1024)fail('SCOPE');
 step('FIXTURE');
 const cfg=require(path.join(root,'scripts/t01-isolated-fixture.cjs')),local=compileFixture(cfg);
 if(sorted(local)!==sorted(artifact.fixture)||cfg.ACCOUNT!==ACCOUNT||cfg.TARGET!==NAME)fail('ARTIFACT');
 let preservedAuth=null;
 let reads=0,writes=0,traceReads=0,canaryTraceReads=0,phase='PRECHECK',workerId,databaseId,version,deployment,logStart,expires;
 const base='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT,ghBase='https://api.github.com/repos/'+REPO+'/';
 async function request(url,method,secret,body,limit=4*1024*1024){
  let r,b;try{
   r=await fetcher(url,{method,redirect:'manual',headers:{authorization:'Bearer '+secret,accept:'application/json',...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
   if(!r?.ok||r.redirected!==false)fail(r?.status===429?'RATE_LIMIT':r?.status===401||r?.status===403?'ACCESS':'HTTP_NO_RETRY');
   const raw=await r.text();if(Buffer.byteLength(raw)>limit)fail('RESPONSE_LIMIT');b=JSON.parse(raw);
  }catch(e){if(/^T01_PROVIDER_[A-Z_]+$/.test(e.message))throw e;fail('RESULT_UNKNOWN_NO_RETRY');}
  return b;
 }
 const gh=async p=>request(ghBase+p,'GET',c.gh);
 const cf=async(p,method='GET',body,limit)=>{const b=await request(base+p,method,c.cf,body,limit);if(b?.success!==true||b.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))fail('PROVIDER_ACK_NO_RETRY');return b;};
 const data=async(...args)=>(await cf(...args)).result;
 const zoneRead=async suffix=>{const b=await request('https://api.cloudflare.com/client/v4'+suffix,'GET',c.cf);if(b?.success!==true||b.errors!=null&&(!Array.isArray(b.errors)||b.errors.length)||!Array.isArray(b.result))fail('ZONE_READ');return b;};
 const routeProof=async()=>{
  const z=await zoneRead('/zones?account.id='+ACCOUNT+'&page=1&per_page=50&type=full,partial,secondary,internal'),i=z.result_info;
  if(!i||i.page!==1||i.per_page!==50||i.count!==z.result.length||i.total_count!==z.result.length||z.result.length>50||z.result.some(x=>!id32(x.id)||x.account?.id!==ACCOUNT)||new Set(z.result.map(x=>x.id)).size!==z.result.length)fail('ZONE_INVENTORY');
  for(const x of z.result){
   const r=await zoneRead('/zones/'+x.id+'/workers/routes'),rows=r.result,meta=r.result_info;
   if(rows.length>1000||rows.some(y=>!id32(y.id)||typeof y.pattern!=='string'||!y.pattern||y.script!=null&&(typeof y.script!=='string'||!y.script))||new Set(rows.map(y=>y.id)).size!==rows.length||meta!==undefined&&(!meta||meta.page!==1||meta.count!==rows.length||meta.total_count!==rows.length)||rows.some(y=>y.script===NAME))fail('ROUTE_PRESENT_OR_UNKNOWN');
  }
 };

 const checkedMain=async()=>{if(await proveCurrent(c.main)!==true||(await gh('git/ref/heads/main'))?.object?.sha!==c.main)fail('MAIN_MOVED');};
 const permitCheck=async()=>{await checkedMain();if(diagnosis||recovery){await (diagnosis?diagnosticPermit:recoveryPermit)({gh,now:clock()});return;}const run=await gh('actions/runs/'+c.runId),prior=await gh('actions/workflows/t01-isolated-provider-once.yml/runs?event=workflow_dispatch&head_sha='+c.main+'&per_page=100');verifyPermit(c,await gh('issues/comments/'+c.permit),run,prior,clock());};
 step('OWNER_PERMIT');await permitCheck();
 // Single page is sufficient only with the complete inventory proof.
 const list=async(p,kind)=>{const b=await cf(p+'?page=1&per_page=100'),i=b.result_info;if(!i||i.page!==1||i.per_page!==100||i.count!==b.result?.length||i.total_count!==b.result.length)fail('PAGINATION');return inventory(b.result,kind==='worker'?'id':'uuid',kind==='worker'?id32:uuid);};
 const quotaGate=async()=>{
  const now=clock(),day=new Date(now).toISOString().slice(0,10);
  step('D1_QUOTA');const d=await quota({account:ACCOUNT,token:c.cf,fetcher,now});
  step('WORKER_QUOTA');const w=await workerQuota({account:ACCOUNT,token:c.cf,fetcher,now});
  if(diagnosis||recovery)emit({phase:'WORKER_QUOTA_STATE',state:['CONFIG','NO_DATA','UNAVAILABLE','ACCESS_DENIED','RATE_LIMIT','UNKNOWN','HTTP_ERROR','INVALID_RESPONSE','GRAPHQL_ERROR','MEASURED_ESTIMATE'].includes(w?.state)?w.state:'UNKNOWN'});
  if((diagnosis||recovery)&&w?.state!=='MEASURED_ESTIMATE')fail('WORKER_QUOTA_UNPROVEN');
  step('FREE_LOG_PLAN');const o=await data('/observability/usage/limit');
  step('QUOTA_PLAN_CONTRACT');
  const d1Ok=d?.withinReserve===true&&d.day===day&&Number.isSafeInteger(d.rowsRead)&&d.rowsRead>=0&&Number.isSafeInteger(d.rowsWritten)&&d.rowsWritten>=0&&d.rowsRead+maxBudget.reads<3500000&&d.rowsWritten+maxBudget.writes<70000;
  const workerOk=w?.state==='MEASURED_ESTIMATE'&&Number.isSafeInteger(w.requests)&&w.requests>=0&&w.requests+maxBudget.worker<70000;
  const logPlanOk=o?.plan==='free'&&o.status==='normal'&&o.sample_rate===1&&['events','bytes'].includes(o.limit?.unit)&&Number.isSafeInteger(o.limit.daily)&&o.limit.daily>=(o.limit.unit==='bytes'?maxBudget.logBytes:100);
  if(diagnosis||recovery)emit({phase:'QUOTA_CONTRACT',d1Ok,workerOk,logPlanOk});
  if(!d1Ok||!workerOk||!logPlanOk)fail('QUOTA_OR_PLAN');
  // Usage per dataset/service is count and eventSize. Do not expose names.
  step('LOG_USAGE');const usage=await data('/workers/observability/usage?from='+String(Date.parse(day+'T00:00:00.000Z'))+'&to='+String(clock()));
  if(!Array.isArray(usage?.breakdown)||!Number.isSafeInteger(usage.events)||usage.events<0||usage.breakdown.some(x=>Date.parse(x.bin)!==Date.parse(day+'T00:00:00.000Z')||!Number.isSafeInteger(x.count)||x.count<0||!Number.isSafeInteger(x.eventSize)||x.eventSize<0)||usage.breakdown.reduce((n,x)=>n+x.count,0)!==usage.events)fail('LOG_QUOTA');
  // Official Observability usage API: eventSize is ABR-adjusted total bytes
  // for the bucket, not bytes per event. Preserve the daily 70% reserve.
  const used=usage.breakdown.reduce((n,x)=>n+x.eventSize,0),cap=o.limit.unit==='bytes'?o.limit.daily:Math.min(o.limit.daily,200000);
  if(!Number.isSafeInteger(used)||(o.limit.unit==='bytes'?used+maxBudget.logBytes:usage.events+100)>=cap*0.7)fail('LOG_RESERVE');
  emit({phase:'QUOTA',d1Read:d.rowsRead,d1Write:d.rowsWritten,workerRequests:w.requests,freePlan:true,logUnit:o.limit.unit,logLimit:cap,logUsageUpper:o.limit.unit==='bytes'?used:usage.events});
  return {day,at:now};
 };
 let observed=await quotaGate();
 const fresh=async()=>{await checkedMain();if(clock()-observed.at>180000||new Date(clock()).toISOString().slice(0,10)!==observed.day)observed=await quotaGate();};
 step('WORKER_INVENTORY');const workers=await list('/workers/workers','worker');
 step('D1_INVENTORY');const dbs=await list('/d1/database','db');
 step('DEDICATED_ABSENCE');
 const workerExists=workers.some(x=>x.name===NAME),dbExists=dbs.some(x=>x.name===DBNAME);
 if(diagnosis||recovery)emit({phase:'INVENTORY_CONTRACT',workerExists,dbExists,workerCount:workers.length,databaseCount:dbs.length});
 if(existing){
  if(!workerExists||!dbExists||workers.find(x=>x.name===NAME)?.id!==old.W||dbs.find(x=>x.name===DBNAME)?.uuid!==old.DB)fail('RESUME_RESOURCE');
  emit({phase:'DEDICATED_EXISTING',workerId:old.W,databaseId:old.DB});
 }else{
  if(workers.length>=100||dbs.length>=10||workerExists||dbExists)fail('RESOURCE_EXISTS_OR_CAP');
  if(diagnosis||recovery)emit({phase:'DEDICATED_ABSENT',workerCount:workers.length,databaseCount:dbs.length});
 }
 step('TELEMETRY_DRY');const traceNow=clock(),noLogs=await data('/workers/observability/telemetry/query','POST',telemetryQuery(traceNow-60000,traceNow));
 if(noLogs?.run?.accountId!==ACCOUNT||noLogs.run.dry!==true||noLogs.run.status!=='COMPLETED'||noLogs.events?.count!==0||!Array.isArray(noLogs.events.events)||noLogs.events.events.length!==0)fail('TELEMETRY_PREFLIGHT');
 step('OWNER_RECHECK');await permitCheck();step('ZONE_ROUTE_PROOF');await routeProof();
 // The diagnosis terminates before the initial mutation. Its separate
 // transport also independently refuses every non-read endpoint.
 if(diagnosis){emit({phase:'PREFLIGHT_READ_ONLY_PASS',createAllowed:false,retryAllowed:false});return {readOnly:true,preflightPass:true};}
 const created=(x,key,known,started)=>{if(known.some(k=>k===x?.[key])||!Number.isFinite(Date.parse(x?.[key==='id'?'created_on':'created_at']))||Date.parse(x[key==='id'?'created_on':'created_at'])<started-30000||Date.parse(x[key==='id'?'created_on':'created_at'])>clock()+30000)fail('CREATE_ACK');};
 let workerUrl,versionUrl,deployUrl,dbUrl;
 const priorDeploy=x=>post403?verifyFixedDeploymentHistory(x,old.history):verifyDeployment(x,old.V);
 const currentDeploy=x=>post403?((a)=>{const id=verifyDeployment({deployments:[a?.deployments?.[0]]},version);return verifyFixedDeploymentHistory(a,[{version,deployment:id},...old.history]);})(x):existing?verifyResumedDeployment(x,version,old.V,old.DEP):verifyDeployment(x,version);
 if(existing){
  workerId=old.W;databaseId=old.DB;
  workerUrl='/workers/workers/'+workerId;versionUrl=workerUrl+'/versions';deployUrl='/workers/scripts/'+NAME+'/deployments';dbUrl='/d1/database/'+databaseId;
  await fresh();verifyWorker(await data(workerUrl),workerId,true);verifyDb(await data(dbUrl),databaseId);
  if(old.version(await data(versionUrl+'/'+old.V+'?include=modules','GET',undefined,8*1024*1024),clock())!==true||priorDeploy(await data(deployUrl))!==old.DEP)fail('RESUME_VERSION');
  const schedules=await data('/workers/scripts/'+NAME+'/schedules'),domains=await data('/workers/domains?service='+NAME),sub=await data('/workers/scripts/'+NAME+'/subdomain');
  if(sub?.enabled!==false||sub?.previews_enabled!==false||!Array.isArray(schedules?.schedules)||schedules.schedules.length||!Array.isArray(domains)||domains.length)fail('ROUTE_OR_CRON');
  emit({phase:'OLD_VERSION_REPROVEN',workerId,databaseId,version:old.V,deployment:old.DEP,bundleDigest:old.BUNDLE});
  if(post403){
   observed=await quotaGate();
   const t=await data('/workers/observability/telemetry/query','POST',old.window);
   if(clock()<old.window.timeframe.to||(retainingAuth?old.verifiedTelemetry(t):skew?old.rejectedStaleInvocation(t):third?old.rejectedInvocation(t):old.emptyTelemetry(t))!==true)fail('POST403_TELEMETRY');
   emit(retainingAuth?{phase:'OLD_AUTH_CPU_STOP_PROVEN',knownAuth:1,priorBusinessCalls:0,expired:true,actualVersion:old.V}:skew?{phase:'OLD_STALE_VERSION_REJECTION_PROVEN',count:1,status:403,expired:true,actualVersion:old.history[1].version}:third?{phase:'OLD_GUARD_REJECTION_PROVEN',count:1,status:403,expired:true}:{phase:'POST403_NO_TARGET_INVOCATION',count:0,expired:true});
  }
 }else{
  await fresh();phase='CREATE_WORKER';emit({phase,attempt:1});
  let start=clock();const wk=await data('/workers/workers','POST',workerBody);workerId=wk?.id;created(wk,'id',workers.map(x=>x.id),start);verifyWorker(wk,workerId,false);
  emit({phase:'WORKER_ACK',workerId});
  workerUrl='/workers/workers/'+workerId;versionUrl=workerUrl+'/versions';deployUrl='/workers/scripts/'+NAME+'/deployments';
  const wr=await data(workerUrl);verifyWorker(wr,workerId,false);if(wr.created_on!==wk.created_on)fail('WORKER_READBACK');
  await fresh();phase='CREATE_D1';emit({phase,attempt:1});
  start=clock();const db=await data('/d1/database','POST',{name:DBNAME});databaseId=db?.uuid;created(db,'uuid',dbs.map(x=>x.uuid),start);verifyDb(db,databaseId);
  emit({phase:'D1_ACK',databaseId});
  dbUrl='/d1/database/'+databaseId;const dr=await data(dbUrl);verifyDb(dr,databaseId);if(dr.created_at!==db.created_at||!Number.isSafeInteger(dr.file_size)||dr.file_size<0||dr.file_size>65536)fail('DB_READBACK');
 }
 const query=async(plan,write=false)=>{
  if(!Array.isArray(plan)||!plan.length||plan.length>300||!write&&plan.some(x=>!/^SELECT /.test(x.sql))||write&&(existing||sorted(plan)!==sorted(local.batch)))fail('SQL_SCOPE');
  const r=await data(dbUrl+'/query','POST',{batch:plan});
  if(!Array.isArray(r)||r.length!==plan.length)fail('SQL_ACK_NO_RETRY');
  for(const x of r){if(x?.success!==true||!Array.isArray(x.results)||!Number.isSafeInteger(x.meta?.rows_read)||x.meta.rows_read<0||!Number.isSafeInteger(x.meta?.rows_written)||x.meta.rows_written<0||!write&&x.meta.rows_written!==0)fail('SQL_ACK_NO_RETRY');reads+=x.meta.rows_read;writes+=x.meta.rows_written;}
  if(reads>maxBudget.reads||writes>maxBudget.writes)fail('D1_BUDGET');return r.map(x=>x.results);
 };
 if(existing){
  await fresh();observed=await quotaGate();
  const oldRows=await query(old.plan);
  if(retainingAuth)preservedAuth=old.verifyBaseline(oldRows);
  else {const [rows]=oldRows;if(!Array.isArray(rows)||rows.length!==1||Object.keys(rows[0]).length!==20||rows[0].marker_match!==1||Array.from({length:19},(_,i)=>rows[0]['n'+i]).some(x=>x!==0))fail('RESUME_NOT_PRISTINE');}
  const post=await query([q(inventorySql),state,marker]);if(hash(sorted(post[0]))!==local.inventoryDigest||sorted(post[1])!==sorted([local.state])||sorted(post[2])!==sorted([{fixture_id:fixtureId,revision:CANDIDATE}]))fail('RESUME_POSTIMAGE');
  emit({phase:retainingAuth?'EXISTING_AUTH_BASELINE':'EXISTING_PRISTINE',workerId,databaseId,rowsRead:reads,rowsWritten:writes,...(retainingAuth?{retainedBrowsers:1,retainedChallenges:1,otherTablesEmpty:17,fixtureRevision:CANDIDATE,sourceRevision}: {})});
 }else{
 if((await query([q(inventorySql)]))[0].length)fail('NOT_EMPTY');
 // Probe transaction rollback on NEW disposable D1, exact guard failure only.
 await fresh();phase='ROLLBACK_PROBE';emit({phase,attempt:1});
 const probe={batch:[q("CREATE TABLE t01_rollback_probe(n INTEGER CONSTRAINT t01_rollback_guard CHECK(n=1))"),q("INSERT INTO t01_rollback_probe VALUES(1)"),q("INSERT INTO t01_rollback_probe VALUES(0)")]};
 let probeRes,probeJson;try{probeRes=await fetcher(base+dbUrl+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+c.cf,accept:'application/json','content-type':'application/json'},body:JSON.stringify(probe),signal:AbortSignal.timeout(15000)});if(probeRes.redirected!==false||![200,400].includes(probeRes.status))fail('ROLLBACK_PROBE');probeJson=await probeRes.json();}catch{fail('ROLLBACK_PROBE_NO_RETRY');}
 if(probeJson?.success!==false||probeJson.errors?.length!==1||probeJson.errors[0].code!==7500||!probeJson.errors[0].message?.includes('CHECK constraint failed: t01_rollback_guard')||(await query([q(inventorySql)]))[0].length)fail('ROLLBACK_PROBE_NO_RETRY');
 await fresh();phase='INITIALIZE';emit({phase,attempt:1,statements:local.batch.length,batchDigest:hash(sorted(local.batch))});
 const ack=await query(local.batch,true);if(ack[0]?.[0]?.authorized!==1)fail('INIT_ACK');
 const post=await query([q(inventorySql),state,marker]);if(hash(sorted(post[0]))!==local.inventoryDigest||sorted(post[1])!==sorted([local.state])||sorted(post[2])!==sorted([{fixture_id:fixtureId,revision:CANDIDATE}]))fail('INIT_POSTIMAGE');
 emit({phase:'INIT_VERIFIED',databaseId,rowsRead:reads,rowsWritten:writes});
 }
 await fresh();verifyWorker(await data(workerUrl),workerId,existing);await routeProof();
 const vs=await cf(versionUrl+'?page=1&per_page=100');
 if(existing){
  const expectedVersions=post403?old.history.map(h=>h.version):[old.V];
  if(!Array.isArray(vs.result)||vs.result.length!==expectedVersions.length||vs.result_info?.total_count!==expectedVersions.length||new Set(vs.result.map(x=>x?.id)).size!==expectedVersions.length||expectedVersions.some(id=>!vs.result.some(x=>x?.id===id))||priorDeploy(await data(deployUrl))!==old.DEP)fail('RESUME_VERSION_INVENTORY');
  await permitCheck();observed=await quotaGate();
 }else if(!Array.isArray(vs.result)||vs.result.length||vs.result_info?.total_count!==0)fail('VERSION_EXISTS');
 const secrets=Object.fromEntries(['T01_GATE','T01_AUTH','T01_AUDIT'].map(k=>[k,crypto.randomBytes(32).toString('hex')]));
 expires=clock()+890000;const uploadSource=guardOnly?diagSource:artifact.source,uploadDigest=hash(uploadSource),bind=bindings(databaseId,secrets,expires),body={main_module:'worker.mjs',compatibility_date:'2026-11-24',annotations:{'workers/tag':TAG,'workers/message':guardOnly?'T01 diagnostic-only guard classification':'T01 fictional capacity validation '+sourceRevision},modules:[{name:'worker.mjs',content_type:'application/javascript+module',content_base64:Buffer.from(uploadSource).toString('base64')}],bindings:bind};
 phase='VERSION_UPLOAD';emit({phase,attempt:1,bundleDigest:uploadDigest,workerId,databaseId,...(retainingAuth?{fixtureRevision:CANDIDATE,sourceRevision}: {})});
 const v=await data(versionUrl+'?deploy=true','POST',body,8*1024*1024);version=v?.id;if(!uuid(version)||existing&&version===old.V)fail('VERSION_ACK');
 emit({phase:'VERSION_ACK',version});
 verifyVersion(await data(versionUrl+'/'+version+'?include=modules','GET',undefined,8*1024*1024),version,bind,uploadSource);
 const deploymentResponse=await data(deployUrl);deployment=currentDeploy(deploymentResponse);verifyWorker(await data(workerUrl),workerId,true);
 emit({phase:'READY_PRIVATE',workerId,databaseId,version,deployment});
 const pins={origin:ORIGIN,worker:NAME,revision:CANDIDATE,database:databaseId,deployment,version,...(retainingAuth?{sourceRevision}: {})};
 let surfaceAt=0,quotaAt=0;const surface=async()=>{await checkedMain();if(clock()>=expires)fail('WINDOW_EXPIRED');verifyWorker(await data(workerUrl),workerId,true);verifyDb(await data(dbUrl),databaseId);const schedules=await data('/workers/scripts/'+NAME+'/schedules'),domains=await data('/workers/domains?service='+NAME),sub=await data('/workers/scripts/'+NAME+'/subdomain');await routeProof();if(sub?.enabled!==false||sub?.previews_enabled!==false||!Array.isArray(schedules?.schedules)||schedules.schedules.length||!Array.isArray(domains)||domains.length)fail('ROUTE_OR_CRON');const active=await data(deployUrl);if(currentDeploy(active)!==deployment)fail('DEPLOYMENT_MOVED');surfaceAt=clock();};
 const budget=async()=>{observed=await quotaGate();quotaAt=clock();};
 const proveTarget=async p=>{if(sorted(p)!==sorted(pins))fail('PIN');await surface();await budget();return {account:ACCOUNT,worker:NAME,database:DBNAME,databaseId,revision:CANDIDATE,version,deployment,workersDev:false,previewUrls:false,routes:0,crons:0,outboundBindings:0,exclusive:true,quota:true,sampled:false,firstUse:true};};
 const readFixed=async(plan,scope)=>{
  if(sorted(scope)!==sorted({account:ACCOUNT,databaseId,revision:CANDIDATE,fixtureId})||![runner.snapshotPlan(fixtureId),[...runner.snapshotPlan(fixtureId),runner.racePartPlan(fixtureId)]].some(x=>sorted(x)===sorted(plan)))fail('READ_SCOPE');
  if(clock()-surfaceAt>180000||clock()>=expires)fail('SURFACE_STALE');
  const r=await query(plan.map(x=>q(x.sql,...x.params)));return Object.fromEntries(plan.map((p,i)=>[p.name,r[i]]));
 };
 const traceOf=async trace=>{
  // Four bounded observation reads only; never re-dispatch an application request.
  for(const delay of [0,15000,20000,30000]){
   if(delay)await wait(delay);
   if(clock()>=expires-5000||++traceReads>88)fail('TRACE_WINDOW');
   const result=await data('/workers/observability/telemetry/query','POST',telemetryQuery(logStart,clock()+1));
   const t=extractTrace(result,trace,version);
   if(t){emit({phase:'TRACE',correlation:trace,version,path:new URL(t.event.request.url).pathname,status:t.event.response.status,cpuMs:t.cpuTimeMs,wallMs:t.wallTimeMs});return t;}
  }
  fail('TELEMETRY_MISSING_NO_RETRY');
 };
 if(guardOnly){
  await proveTarget(pins);
  phase='GUARD_DIAGNOSTIC_ONLY';emit({phase,attempt:1,oldAppRequestResend:false});
  const started=clock();
  const diagnosticLogs=async()=>{
   if(clock()>=expires-5000||++traceReads>4)fail('DIAG_LOG_WINDOW');
   const t=telemetryQuery(started-1000,clock()+1);
   t.parameters.filters=t.parameters.filters.filter(x=>x.key!=='$metadata.type');
   return data('/workers/observability/telemetry/query','POST',t);
  };
  const result=await guardDiagnostic.probe({pins,gate:secrets.T01_GATE,proxyFactory,proveTarget:async()=>proveTarget(pins),diagnosticLogs,wait});
  if(!result||typeof result.code!=='string'||result.dispatched!==1||result.noBusinessCall!==true)fail('GUARD_DIAG_RESULT');
  const [rows]=await query(old.plan);
  if(!Array.isArray(rows)||rows.length!==1||Object.keys(rows[0]).length!==20||rows[0].marker_match!==1||Array.from({length:19},(_,i)=>rows[0]['n'+i]).some(x=>x!==0))fail('GUARD_DIAG_NOT_PRISTINE');
  await proveTarget(pins);emit({phase:'GUARD_DIAGNOSTIC_COMPLETE',code:result.code,dispatches:1,emptyTables:19,rowsReadRest:reads,rowsWrittenRest:writes,version,deployment,noBusinessCall:true,retryAllowed:false});
  return result;
 }
 let retained=null,handed=false;
 if(skew){
  await proveTarget(pins);phase='VERSION_CANARY';emit({phase,version});
  const canaryLogs=async(start)=>{
   if(clock()>=expires-5000||++canaryTraceReads>16||start>clock()||clock()-start>120000)fail('CANARY_LOG_WINDOW');
   return data('/workers/observability/telemetry/query','POST',telemetryQuery(start,clock()+1));
  };
  retained=await versionCanary.open({pins,oldVersions:old.history.map(h=>h.version),proxyFactory,proveTarget:()=>proveTarget(pins),canaryLogs,clock,expires,wait,emit,retainedAuth:retainingAuth});
  if(!retained||typeof retained.dispose!=='function'||typeof retained.env?.T01_TARGET?.fetch!=='function')fail('CANARY_PROXY');
  emit({phase:'VERSION_CANARY_PROVEN',version,appDispatches:0,canaryTelemetryQueries:canaryTraceReads});
 }
 try{await proveTarget(pins);}catch(e){if(retained)await retained.dispose();throw e;}phase='SINGLE_RUN';logStart=clock()-(skew?0:1000);emit({phase,attempt:1,fixtureId});
 let refresh;
 const guardedProxy=async options=>{
  let p;
  if(skew){
   if(handed||!retained||options.persist!==false||options.remoteBindings!==true||sorted(JSON.parse(fs.readFileSync(options.configPath,'utf8')))!==sorted(cfg.privateProxyConfig()))fail('CANARY_HANDOFF');
   handed=true;p=retained;
  }else p=await proxyFactory(options);
  const target=p?.env?.T01_TARGET;if(typeof target?.fetch!=='function'||typeof p?.dispose!=='function')fail('PRIVATE_TRANSPORT');
  return {env:{T01_TARGET:{fetch:async (...args)=>{
   if(clock()>=expires-1000)fail('WINDOW_EXPIRED');
   // Metadata/quota refreshed before dispatch (never following an unknown response).
   if(clock()-surfaceAt>90000||clock()-quotaAt>90000){
    if(!refresh)refresh=(async()=>{await surface();await budget();})().finally(()=>{refresh=null;});
    await refresh;
   }
   return target.fetch(...args);
  }}},dispose:()=>p.dispose()};
 };
 let result;try{result=await runner.runIsolated({scope:{fixtureId,year:2027,isolated:true,noOutboundLine:true},pins,gate:secrets.T01_GATE,getPlatformProxy:guardedProxy,proveTarget,readFixed,traceOf,traceSource:'cloudflare-workers-invocation-log'});}finally{if(retained&&!handed)await retained.dispose();}
 if(result?.realWorkerEvidence!==true||result.cases!==21||!Number.isFinite(result.maxCpuMs)||result.maxCpuMs<0||result.maxCpuMs>=8){emit({phase:'STOP_NO_RETRY',result:result?.classification??'UNPROVEN'});fail('PEAK_NO_RETRY');}
 if(retainingAuth){await proveTarget(pins);if(old.verifyPreserved(await query(old.rowsPlan),preservedAuth)!==true)fail('OLD_AUTH_CHANGED');emit({phase:'OLD_AUTH_PRESERVED',fixtureRevision:CANDIDATE,sourceRevision,unchanged:true});}
 emit({phase:'PASS',cases:result.cases,maxCpuMs:result.maxCpuMs,workerId,databaseId,version,deployment,rowsReadRest:reads,rowsWrittenRest:writes,telemetryQueries:traceReads,...(retainingAuth?{sourceRevision,fixtureRevision:CANDIDATE,oldAuthPreserved:true}: {}),...(skew?{canaryTelemetryQueries:canaryTraceReads,totalTelemetryQueries:traceReads+canaryTraceReads}:{}),retryAllowed:false});
 return result;
}
module.exports.runProvider=runProvider;
if(require.main===module){
 (async()=>{
 const [mode,root,runtime,artifactPath]=process.argv.slice(2).map((s,i)=>i===0?s:path.resolve(s));
 if(mode==='build'){
  const a=await buildArtifact(root,runtime),raw=JSON.stringify(a);fs.writeFileSync(artifactPath,raw,{flag:'wx',mode:0o600});
  fs.appendFileSync(process.env.GITHUB_OUTPUT,'digest='+hash(raw)+'\n');console.log('T01_ARTIFACT '+JSON.stringify({revision:CANDIDATE,digest:hash(raw),bundleDigest:a.bundleDigest,statements:a.fixture.batch.length}));return;
 }
 if(mode!=='execute')fail('MODE');
 const e=process.env,c=authorize(e,JSON.parse(fs.readFileSync(e.GITHUB_EVENT_PATH,'utf8')));
 current(root,CANDIDATE);const raw=fs.readFileSync(artifactPath,'utf8');if(hash(raw)!==e.T01_ARTIFACT_DIGEST)fail('ARTIFACT_DIGEST');
 const main=process.cwd(),proveCurrent=async expected=>{try{current(main,expected);return true}catch{return false;}};
 // Existing credential is injected only into this protected runner step; no
 // credential/output in config/artifact/log. Wrangler uses the same account.
 if(e.CLOUDFLARE_API_TOKEN!==c.cf||e.CLOUDFLARE_ACCOUNT_ID!==ACCOUNT)fail('PROXY_SCOPE');
 const {getPlatformProxy}=require(require.resolve('wrangler',{paths:[runtime]}));
 await runProvider({c,artifact:JSON.parse(raw),root,runtime,proveCurrent,quota:require(path.join(root,'scripts/d1-quota-preflight.cjs')).checkQuota,workerQuota:require(path.join(root,'scripts/shared-worker-analytics.cjs')).checkWorkerAnalytics,proxyFactory:getPlatformProxy,runner:require(path.join(root,'scripts/t01-isolated-runner.cjs')),emit:x=>console.log('T01_PROVIDER '+JSON.stringify(x))});
 })().catch(e=>{console.error(/^T01_PROVIDER_[A-Z_]+$/.test(e?.message??'')?e.message:'T01_PROVIDER_STOP_RECONCILE_NO_RETRY');process.exitCode=1;});
}

