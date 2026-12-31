'use strict';
// Reuse fixed private Worker, route proofs, protected quota and business runner.
// A new fictional D1 only. No old DB SQL, public URL, settings or retry.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),zlib=require('node:zlib');
const p=require('./t01-transfer-do-plan.cjs'),g=require('./t01-transfer-do-gate.cjs'),q=require('./t01-transfer-do-quota.cjs'),e=require('./t01-transfer-do-execute.cjs'),old=require('./t01-transfer-business-tenth/t01-transfer-cold-provider.cjs'),history=require('./t01-transfer-business-eleventh/r11-accepted-proof.cjs'),runner=require('./t01-transfer-history/t01-transfer-runner.cjs'),relay=require('./t01-transfer-seventh-smoke/t01-transfer-local-relay.cjs');
const fail=x=>{throw Error('T01_DO_PROVIDER_'+x+'_NO_RETRY')},hash=x=>crypto.createHash('sha256').update(x).digest('hex'),stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v),same=(a,b)=>stable(a)===stable(b);
const BUNDLE='d2cfe74e329e58245968e253014acfdbce62b6a681600dab9f660ec8663b779e',CATALOG='37128732279901e7d88c4511ba39b4c8209a2659ed9065d90ca0318a92cc6b3c';
const priorDeployment='899a5854-ced1-4245-ab24-015892df6557';
const api='https://api.cloudflare.com/client/v4',base=api+'/accounts/'+p.ACCOUNT,gb='https://api.github.com/repos/'+g.REPO+'/',worker='/workers/workers/'+p.WORKER_ID,versions=worker+'/versions',deploy='/workers/scripts/'+p.WORKER+'/deployments?page=1&per_page=100';
const sql=(x,...params)=>({sql:x,params:params.map(String)}),inventory=sql("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV' AND sql IS NOT NULL ORDER BY type,name"),state=sql("SELECT (SELECT COUNT(*) FROM members) members,(SELECT COUNT(*) FROM app_entry_tournaments) tournaments,(SELECT COUNT(*) FROM ledger_rows) ledger,(SELECT COUNT(*) FROM operation_audit) audit"),marker=sql("SELECT fixture_id,revision FROM t01_isolated_fixture WHERE singleton=1");
const uuid=x=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x??''),id=x=>/^[a-f0-9]{32}$/.test(x??'');
function historyPlus(result,prior,version){
 if(!Array.isArray(result?.result?.deployments)||result.result.deployments.length!==13)fail('HISTORY_SIZE');
 const i=result.result_info;
 if(i!=null&&(typeof i!=='object'||Array.isArray(i)||i.page!==undefined&&i.page!==1||i.per_page!==undefined&&i.per_page!==100||i.count!==undefined&&i.count!==13||i.total_count!==undefined&&i.total_count!==13||i.total_pages!==undefined&&i.total_pages!==1))fail('HISTORY_PAGE');
 const [next,...rest]=result.result.deployments;
 if(!same(rest,prior.result.deployments)||!uuid(next?.id)||rest.some(x=>x.id===next.id)||new Set(rest.map(x=>x.id)).size!==12||!same(next.versions?.map(x=>({version_id:x.version_id,percentage:x.percentage})),[{version_id:version,percentage:100}]))fail('HISTORY_CHANGED');
 return next.id;
}
function exactPage(b){
 const i=b?.result_info;if(!Array.isArray(b?.result)||!i||i.page!==1||i.per_page!==100||i.count!==b.result.length||i.total_count!==b.result.length||b.result.length>=100)fail('PAGINATION');return b.result;
}
function verifyVersionInventoryPlus(response,prior,version){
 const items=response?.result,old=prior?.result,i=response?.result_info;
 // Existing version inventory helper uses the documented complete page, returns IDs only.
 if(!Array.isArray(items)||!Array.isArray(old)||items.length!==13||old.length!==12||i!=null&&(i.page!==undefined&&i.page!==1||i.per_page!==undefined&&i.per_page!==100||i.count!==undefined&&i.count!==13||i.total_count!==undefined&&i.total_count!==13||i.total_pages!==undefined&&i.total_pages!==1)||items.some(x=>!uuid(x?.id))||new Set(items.map(x=>x.id)).size!==13||!items.some(x=>x.id===version)||old.some(x=>!items.some(y=>y.id===x.id)))fail('VERSION_INVENTORY_PLUS');
 return true;
}
function verifyStorage(dbs){
 if(!Array.isArray(dbs)||dbs.length>=10||dbs.some(x=>!Number.isSafeInteger(x.file_size)||x.file_size<0)||dbs.reduce((sum,x)=>sum+x.file_size,0)+64*1024*1024>=3500000000)fail('D1_STORAGE_RESERVE');
 return true;
}
function verifyPostWorker(x,ns){
 if(!x?.references||!Array.isArray(x.references.durable_objects)||x.references.durable_objects.length>1)fail('REFERENCES');
 const ref=x.references.durable_objects[0];
 if(ref!==undefined&&ref!==ns.id&&ref?.id!==ns.id&&ref?.namespace_id!==ns.id)fail('DO_REFERENCE');
 old.verifyWorker({...x,references:{...x.references,durable_objects:[]}},p.WORKER_ID,true);
}
function verifyNewVersion(v,version,body,source,namespace){
 old.verifyVersion(v,version,body.bindings,source);
 const d=v.bindings.find(x=>x.name===p.BINDING);
 if(d?.class_name!==p.CLASS||d.script_name!==undefined&&d.script_name!==p.WORKER||d.namespace_id!==undefined&&d.namespace_id!==namespace.id||namespace.class!==p.CLASS||namespace.script!==p.WORKER||namespace.use_sqlite!==true)fail('DO_BINDING');
}
async function run({c,source,fixture,cfg,fetcher=fetch,quota,workerQuota,proxyFactory,clock=Date.now,wait=ms=>new Promise(r=>setTimeout(r,ms)),emit=()=>{}}){
 if(hash(source)!==BUNDLE||zlib.gzipSync(source).length>=3*1024*1024||fixture.inventoryDigest!==CATALOG||!same(fixture,old.compileFixture(cfg))||cfg.ACCOUNT!==p.ACCOUNT||cfg.TARGET!==p.WORKER)fail('ARTIFACT');
 let mutation=0,version,db,namespace,expires,priorHistory,priorNamespaces,telemetryBytes=0,reads=0,writes=0,unit,initialQuota,quotaAt=0,preflight;
 const request=async(url,method,token,body,limit=4*1024*1024)=>{
  let r;try{r=await fetcher(url,{method,redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/json',...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
  if(r?.ok!==true||r.redirected!==false||r.headers?.get('link'))fail(r?.status===429?'RATE_LIMIT':r?.status===403||r?.status===401?'ACCESS':'HTTP');
  const result=await old.readJsonBounded(r,limit);return result;}catch(err){if(/^T01_DO_PROVIDER_/.test(err?.message??''))throw err;fail('ACK_UNKNOWN');}
 };
 const gh=x=>request(gb+x,'GET',c.gh),cf=async(x,method='GET',body,limit)=>{const b=await request(base+x,method,c.cf,body,limit);if(b.success!==true||b.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))fail('PROVIDER_ACK');return b;},data=async(...a)=>(await cf(...a)).result;
 const obs=async(x,method='GET',body,limit=4*1024*1024)=>{const b=await request(base+x,method,c.ro,body,limit);if(b.success!==true||b.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))fail('OBS_ACK');const bytes=Buffer.byteLength(JSON.stringify(b));if(method==='POST'){telemetryBytes+=bytes;if(telemetryBytes>32*1024*1024)fail('LOG_BYTES');return {result:b.result,bytes};}return b.result;};
 const gql=async b=>{
  const phase=b?.query===q.INTROSPECTION?'INTROSPECTION':Object.entries(q.Q).find(([,query])=>b?.query===query)?.[0]?.toUpperCase()??null;if(!phase||!b.variables||typeof b.variables!=='object'||Array.isArray(b.variables))fail('DO_GRAPHQL_SCOPE');
  let v;try{v=await request(api+'/graphql','POST',c.ro,b,phase==='INTROSPECTION'?8*1024*1024:4*1024*1024);}catch(err){emit({phase:'DO_GRAPHQL_FAILURE',stage:phase,reason:'HTTP_OR_TRANSPORT',mutationAttempts:mutation});throw err;}
  const category=q.classifyGraphQL(v);if(category!=='OK'){emit({phase:'DO_GRAPHQL_FAILURE',stage:phase,reason:category,mutationAttempts:mutation});fail('DO_GRAPHQL_'+phase+'_'+category);}emit({phase:'DO_GRAPHQL_OK',stage:phase,mutationAttempts:mutation});return v;
 };
 const legacyId='5d5a776ed15e45bdbff8d7c4ad6d5ca7',legacyName='zenryoku-smash-shared-role-isolated',legacyVersion='77793c95-7f72-4b58-97f9-e40519147b0f',legacyNs=q.DASHBOARD.namespace;
 let legacyCodeProven=false,legacyPlanAt=0;
 const proveClosed=async()=>{
  const rows=await listNs(),oldNs=rows.find(x=>x.id===legacyNs);
  if(rows.length!==(namespace?2:1)||oldNs?.script!==legacyName||oldNs.class!=='SharedCredentialObjectCandidate'||oldNs.use_sqlite!==true||namespace&&!same(rows.find(x=>x.id===namespace.id),namespace))fail('BASELINE_NAMESPACE');
  const w=await data('/workers/workers/'+legacyId),summary=require('./shared-role-isolated-reference-audit.cjs').summarize(w);
  if(!summary.routeClosed||!summary.otherTargetChecks||!summary.onlySelfReferenceCandidate||w.references.durable_objects[0].namespace_id!==legacyNs)fail('BASELINE_CLOSED');
  const d=await data('/workers/scripts/'+legacyName+'/deployments?page=1&per_page=100'),active=d?.deployments?.[0]?.versions;
  if(!Array.isArray(active)||active.length!==1||active[0]?.version_id!==legacyVersion||active[0]?.percentage!==100)fail('BASELINE_VERSION');
  const schedules=await data('/workers/scripts/'+legacyName+'/schedules'),sub=await data('/workers/scripts/'+legacyName+'/subdomain'),domains=await data('/workers/domains?service='+legacyName);
  if(!Array.isArray(schedules?.schedules)||schedules.schedules.length||sub?.enabled!==false||sub?.previews_enabled!==false||!Array.isArray(domains)||domains.length)fail('BASELINE_SURFACE');
  // Every current zone route is checked by surface; require freshness of that exact proof.
  if(!legacyPlanAt||clock()-legacyPlanAt>90000)fail('BASELINE_ROUTE_STALE');
  if(!legacyCodeProven){
   const v=await data('/workers/workers/'+legacyId+'/versions/'+legacyVersion+'?include=modules','GET',undefined,8*1024*1024),m=v?.modules?.[0],src=Buffer.from(m?.content_base64??'','base64');
   if(v?.id!==legacyVersion||v.modules?.length!==1||hash(src)!=='b2149899fe4dfc78dfb1144a412ca9178efa45b926a22e28e1af20d0a3501eed'||/setAlarm|\balarm\s*\(|WorkflowEntrypoint/.test(src.toString('utf8'))||!Array.isArray(v.urls)||v.urls.length||!v.exports||Object.keys(v.exports).some(x=>!['default','SharedCredentialObjectCandidate'].includes(x))||v.exports.SharedCredentialObjectCandidate?.storage!=='sqlite')fail('BASELINE_SOURCE');
   const b=v.bindings;if(!Array.isArray(b)||b.length!==10||new Set(b.map(x=>x.name)).size!==10||b.some(x=>!['secret_text','plain_text','d1','durable_object_namespace'].includes(x.type)))fail('BASELINE_BINDINGS');
   const o=b.find(x=>x.name==='SHARED_CREDENTIAL_OBJECT'),win=b.find(x=>x.name==='ISOLATED_HTTPS_WINDOW'),m0=/^(\d{13}):(\d{13})$/.exec(win?.text??'');
   if(o?.type!=='durable_object_namespace'||o.class_name!=='SharedCredentialObjectCandidate'||o.namespace_id!=null&&o.namespace_id!==legacyNs||!m0||Number(m0[2])-Number(m0[1])!==120000||clock()-Number(m0[2])<900000)fail('BASELINE_WINDOW');
   legacyCodeProven=true;
  }
  return {verified:true,account:p.ACCOUNT,oldNamespace:legacyNs,namespaceIds:rows.map(x=>x.id),at:clock()};
 };
 const quotaCheck=async()=>{const now=clock(),r=await q.observeQuota({gql,observation:x=>obs(x),quota:n=>quota({account:p.ACCOUNT,token:c.ro,fetcher,now:n}),workerQuota:n=>workerQuota({account:p.ACCOUNT,token:c.ro,fetcher,now:n}),now,unit,namespaces:await listNs(),proveClosed,emit});unit=r.unit;p.gateBudget(r.q,clock());if(initialQuota&&r.q.day!==initialQuota.day)fail('DAY_CHANGED');initialQuota??=r.q;quotaAt=clock();emit({phase:'QUOTA',...r.q});return r.q;};
 const zoneRead=async x=>{const b=await request(api+x,'GET',c.cf);if(b.success!==true||!Array.isArray(b.result)||b.errors?.length)fail('ZONE');return b;};
 const surface=async(post=false)=>{
  if((await gh('git/ref/heads/main'))?.object?.sha!==c.main)fail('MAIN_MOVED');
  const x=await data(worker);if(post)verifyPostWorker(x,namespace);else old.verifyWorker(x,p.WORKER_ID,true);
  const z=await zoneRead('/zones?account.id='+p.ACCOUNT+'&page=1&per_page=50&type=full,partial,secondary,internal'),i=z.result_info;
  if(i?.page!==1||i.per_page!==50||i.count!==z.result.length||i.total_count!==z.result.length||z.result.some(y=>!id(y.id)||y.account?.id!==p.ACCOUNT))fail('ZONE_INVENTORY');
  for(const y of z.result){const r=await zoneRead('/zones/'+y.id+'/workers/routes');if(r.result.length>=1000||r.result_info&&r.result_info.total_count!==r.result.length||r.result.some(t=>t.script===p.WORKER||t.script===legacyName))fail('PUBLIC_ROUTE');}
  const sub=await data('/workers/scripts/'+p.WORKER+'/subdomain'),domains=await data('/workers/domains?service='+p.WORKER),schedules=await data('/workers/scripts/'+p.WORKER+'/schedules');
  if(sub?.enabled!==false||sub.previews_enabled!==false||!Array.isArray(domains)||domains.length||!Array.isArray(schedules?.schedules)||schedules.schedules.length)fail('PUBLIC_SURFACE');
  legacyPlanAt=clock();return x;
 };
 const listDb=async()=>exactPage(await cf('/d1/database?page=1&per_page=100')),listNs=async()=>exactPage(await cf('/workers/durable_objects/namespaces?page=1&per_page=100'));
 const verifyGate=()=>g.verifyGate(c,gh,clock());
 await verifyGate();const w=await surface(),databases=await listDb();priorNamespaces=await listNs();priorHistory=await cf(deploy);
 if(history.verifyHistory(priorHistory,priorDeployment,p.OLD_VERSION)!==p.OLD_DEPLOYMENT)fail('PRIOR_HISTORY');
 const priorInventory=await cf(versions+'?page=1&per_page=100');history.verifyInventory(priorInventory,p.OLD_VERSION);
 const oldVersion=await data(versions+'/'+p.OLD_VERSION+'?include=modules','GET',undefined,8*1024*1024);
 if(hash(Buffer.from(oldVersion.modules?.[0]?.content_base64??'','base64'))!=='276c77045811f684a0360423a7d4bf41b602efe8a43be9ca08a81043379a9022')fail('PRIOR_SOURCE');
 const sizes=[];
 for(const d of databases){if(!uuid(d.uuid))fail('DB_INVENTORY');const metadata=Number.isSafeInteger(d.file_size)?d:await data('/d1/database/'+d.uuid);if(metadata.uuid!==d.uuid||metadata.name!==d.name)fail('DB_METADATA');sizes.push({file_size:metadata.file_size});}verifyStorage(sizes);
 const currentQuota=await quotaCheck();
 preflight=p.proveFresh({now:clock(),main:c.main,candidate:p.CANDIDATE,worker:w,databases,namespaces:priorNamespaces,deployments:priorHistory.result.deployments,oldVersion,quota:currentQuota,exclusive:true,privateSurface:true,approval:true,historyVerified:true});
 emit({phase:'OLD_VERSION_PRESERVED',oldDatabase:p.OLD_DB,oldVersion:p.OLD_VERSION,priorDeployments:12});await verifyGate();
 if(clock()-quotaAt>90000)await quotaCheck();
 emit({phase:'CREATE_FICTIONAL_D1_INTENT',attempt:++mutation});
 const created=await data('/d1/database','POST',preflight.databaseCreate);db=created?.uuid;
 if(!uuid(db)||db===p.OLD_DB||databases.some(x=>x.uuid===db)||created.name!==p.DB_NAME)fail('D1_ACK');
 const dbUrl='/d1/database/'+db,dbRead=await data(dbUrl);
 if(dbRead.uuid!==db||dbRead.name!==p.DB_NAME||dbRead.created_at!==created.created_at||!Number.isSafeInteger(dbRead.file_size)||dbRead.file_size<0||dbRead.file_size>65536)fail('DB_READBACK');
 emit({phase:'CREATE_FICTIONAL_D1_ACK',database:db});
 const query=async(plan,init=false)=>{
  if(!Array.isArray(plan)||!plan.length||plan.length>300||init&&!same(plan,fixture.batch)||!init&&plan.some(x=>!/^SELECT /.test(x.sql)||!Array.isArray(x.params)||x.params.some(y=>typeof y!=='string')))fail('SQL_SCOPE');
  const rs=await data(dbUrl+'/query','POST',{batch:plan});if(!Array.isArray(rs)||rs.length!==plan.length)fail('SQL_ACK');
  for(const r of rs){if(r.success!==true||!Array.isArray(r.results)||!Number.isSafeInteger(r.meta?.rows_read)||r.meta.rows_read<0||!Number.isSafeInteger(r.meta?.rows_written)||r.meta.rows_written<0||!init&&r.meta.rows_written!==0)fail('SQL_ACK');reads+=r.meta.rows_read;writes+=r.meta.rows_written;}if(reads>1000000||writes>25000)fail('D1_BUDGET');return rs.map(x=>x.results);
 };
 if((await query([inventory]))[0].length)fail('D1_NOT_EMPTY');
 await verifyGate();await surface();await quotaCheck();if(!same(await cf(deploy),priorHistory)||!same(await listNs(),priorNamespaces))fail('PREIMAGE_MOVED');
 const secrets=Object.fromEntries(['T01_GATE','T01_AUTH','T01_AUDIT'].map(k=>[k,crypto.randomBytes(32).toString('hex')]));
 expires=clock()+890000;const body=p.createVersionBody({databaseId:db,source,sourceDigest:BUNDLE,secrets,expires,now:clock()});
 emit({phase:'DO_VERSION_INTENT',attempt:++mutation});
 const v=await data(versions+'?deploy=true','POST',body,8*1024*1024);version=v?.id;if(!uuid(version)||[p.OLD_VERSION,...history.priorVersionIds].includes(version))fail('VERSION_ACK');
 emit({phase:'DO_VERSION_ACK',version});
 const ns=await listNs();const added=ns.filter(x=>!priorNamespaces.some(y=>y.id===x.id));
 if(added.length!==1||ns.length!==priorNamespaces.length+1||priorNamespaces.some(y=>!ns.some(x=>same(x,y)))||!id(added[0].id))fail('NAMESPACE_CHANGED');
 namespace=added[0];verifyNewVersion(await data(versions+'/'+version+'?include=modules','GET',undefined,8*1024*1024),version,body,source,namespace);
 verifyVersionInventoryPlus(await cf(versions+'?page=1&per_page=100'),priorInventory,version);
 const deployment=historyPlus(await cf(deploy),priorHistory,version),pins={origin:'https://t01-capacity-isolated.invalid',worker:p.WORKER,revision:p.CANDIDATE,database:db,version,deployment};
 const prove=async()=>{await surface(true);if(historyPlus(await cf(deploy),priorHistory,version)!==deployment||!same((await listNs()).find(x=>x.id===namespace.id),namespace))fail('SURFACE_MOVED');const v=await data(dbUrl);if(v.uuid!==db||v.name!==p.DB_NAME)fail('DB_MOVED');await quotaCheck();return true;};
 const observe=async(b,{remainingBytes})=>{if(!same(b,old.telemetryQuery(b?.timeframe?.from,b?.timeframe?.to))||b.timeframe.to>clock()+1000||b.timeframe.from<expires-900000||clock()+5000>=expires)fail('LOG_SCOPE');return obs('/workers/observability/telemetry/query','POST',b,Math.min(remainingBytes,8*1024*1024));};
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'t01-do-private-'));let proxy;
 try{
  const configPath=path.join(dir,'wrangler.json');fs.writeFileSync(configPath,JSON.stringify(cfg.privateProxyConfig()),{flag:'wx',mode:0o600});
  proxy=await proxyFactory({configPath,persist:false,remoteBindings:true},version);
  const ready=await e.verifyReadiness({proxy,pins,gate:secrets.T01_GATE,expires,observe,check:prove,clock,wait,emit});
  await prove();if((await query([inventory]))[0].length)fail('D1_NOT_EMPTY');
  emit({phase:'FIXTURE_INIT_INTENT',attempt:++mutation,statements:fixture.batch.length,batchDigest:hash(stable(fixture.batch))});
  const result=await query(fixture.batch,true);if(result[0]?.[0]?.authorized!==1)fail('INIT_ACK');
  const post=await query([inventory,state,marker]);if(hash(stable(post[0]))!==CATALOG||!same(post[1],[fixture.state])||!same(post[2],[{fixture_id:p.FIXTURE,revision:p.FIXTURE_REVISION}]))fail('INIT_POSTIMAGE');
  emit({phase:'FIXTURE_INIT_VERIFIED',rowsRead:reads,rowsWritten:writes});
  const proveBoundary=async a=>{if(!same(a.pins,ready.pins)||clock()+15000>=expires||a.sent>82||a.reads>3||a.logs>88||a.rawBytes>telemetryBytes)fail('BOUNDARY');await prove();return {verified:true,account:p.ACCOUNT,worker:p.WORKER,databaseId:db,version,deployment,revision:p.CANDIDATE,firstUse:true,preservation:true,noProduction:true,exclusive:true,quota:true,sampled:false,observationBudgetPass:true,validUntil:Math.min(expires,quotaAt+90000)};};
  const readSnapshot=async(plan,scope)=>{if(!same(scope,{account:p.ACCOUNT,databaseId:db,revision:p.FIXTURE_REVISION,fixtureId:p.FIXTURE})||!same(plan,runner.snapshotPlan(p.FIXTURE)))fail('SNAPSHOT');const r=await query(plan.map(x=>sql(x.sql,...x.params)));return Object.fromEntries(plan.map((x,i)=>[x.name,r[i]]));};
  const pdf=await e.executeSegment({proxy,ready,gate:secrets.T01_GATE,expires,observe,proveBoundary,readSnapshot,index:0,clock,wait,emit});
  await surface(true);await quotaCheck();const final={...pdf,database:db,version,deployment,namespace:namespace.id,oldDatabaseUnmodified:true,reads,writes,mutationAttempts:mutation,actualProvider:true,full21CasePassed:false,retryAllowed:false};
  emit({phase:'DO_PDF_FIRST_SEGMENT_COMPLETE',...final});return final;
 }finally{try{if(proxy)await proxy.dispose();}finally{fs.rmSync(dir,{recursive:true,force:true});}}
}
module.exports={BUNDLE,CATALOG,exactPage,historyPlus,verifyVersionInventoryPlus,verifyStorage,verifyNewVersion,verifyPostWorker,run};
