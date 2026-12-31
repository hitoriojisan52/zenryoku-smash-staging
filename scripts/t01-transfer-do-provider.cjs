'use strict';
// Reuse fixed private Worker, route proofs, protected quota and business runner.
// Continue the successful PDF fictional D1; no DDL/init resend, old DB SQL or public URL.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),zlib=require('node:zlib');
const p=require('./t01-transfer-do-plan.cjs'),g=require('./t01-transfer-do-gate.cjs'),q=require('./t01-transfer-do-quota.cjs'),e=require('./t01-transfer-do-execute.cjs'),old=require('./t01-transfer-business-tenth/t01-transfer-cold-provider.cjs'),history=require('./t01-transfer-business-eleventh/r11-accepted-proof.cjs'),runner=require('./t01-transfer-history/t01-transfer-runner.cjs'),relay=require('./t01-transfer-seventh-smoke/t01-transfer-local-relay.cjs');
const fail=x=>{throw Error('T01_DO_PROVIDER_'+x+'_NO_RETRY')},hash=x=>crypto.createHash('sha256').update(x).digest('hex'),stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v),same=(a,b)=>stable(a)===stable(b);
const BUNDLE='d2cfe74e329e58245968e253014acfdbce62b6a681600dab9f660ec8663b779e',CATALOG='37128732279901e7d88c4511ba39b4c8209a2659ed9065d90ca0318a92cc6b3c';
const priorDeployment='899a5854-ced1-4245-ab24-015892df6557';
const V3=Object.freeze({db:'3f76a246-6370-4ef7-a957-3daea46b7a89',version:'aaac09ef-8df0-4ed8-9b5f-5afecdc9c1ad',object:'89fac63056702632600382215dc5dc544d59c7e0621a0f5b7efe21c0e9af0f51',start:Date.parse('2026-12-31T04:29:38Z'),end:Date.parse('2026-12-31T04:44:30Z')});
const V4=Object.freeze({...V3,version:'aad67c91-5f78-4e1c-9afe-35a66067789f',namespace:'62963dba536842eb9b2e5f418ee56338',v3Deployment:'b14ffa18-c078-420d-a655-ff03df6794ca',start:Date.parse('2026-12-31T04:47:04Z'),end:Date.parse('2026-12-31T05:02:00Z')});
const RETAINED=Object.freeze({...V4,version:'4f8944a5-97fa-4a71-a058-ddfd5dc42a59',v4Deployment:'ddcb51aa-2772-41d5-a965-8e2feaedbd65',deployment:'cd0b8c81-63e4-46fe-8631-b5b5a8aa6d6d',start:Date.parse('2026-12-31T05:07:03Z'),end:Date.parse('2026-12-31T05:22:00Z'),witness:'d1b68fc65a95cb04b2305b1f0d3bd7a48ffeafb2528080399bbb81078f23d325'});
const PROPAGATION_WAIT_MS=90000;
const resume=require('./t01-transfer-do-resume.cjs');
const hex64=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function verifyWitness(rows,witness){
 if(!hex64(witness)||!Array.isArray(rows)||rows.length!==4+runner.snapshotPlan(p.FIXTURE).length||hash(stable(rows[0]))!==CATALOG||!Array.isArray(rows[1])||rows[1].length!==1||rows[1][0].members!==2||rows[1][0].ledger!==1||!same(rows[2],[{fixture_id:p.FIXTURE,revision:p.FIXTURE_REVISION}])||!same(rows[3],[{memberCount:2,ledgerCount:1,setupCount:2}]))fail('RETAINED_PREIMAGE');
 const snapshot=Object.fromEntries(runner.snapshotPlan(p.FIXTURE).map((x,i)=>[x.name,rows[i+4]]));runner.checkedSnapshot(snapshot,p.FIXTURE,p.FIXTURE_REVISION);
 if(hash(stable(snapshot))!==witness)fail('RETAINED_WITNESS');return true;
}
function boundaryReceipt({database,version,deployment,validUntil}){
 return {verified:true,account:p.ACCOUNT,worker:p.WORKER,databaseId:database,version,deployment,revision:p.CANDIDATE,workersDev:false,previewUrls:false,routes:0,crons:0,outboundBindings:0,firstUse:true,preservation:true,noProduction:true,exclusive:true,quota:true,sampled:false,observationBudgetPass:true,validUntil};
}
function verifyEmptyFixture(rows,fixture){
 if(!Array.isArray(rows)||rows.length!==4+runner.snapshotPlan(p.FIXTURE).length||hash(stable(rows[0]))!==CATALOG||!same(rows[1],[fixture.state])||!same(rows[2],[{fixture_id:p.FIXTURE,revision:p.FIXTURE_REVISION}])||!same(rows[3],[{sessions:0,challenges:0}]))fail('RETAINED_PREIMAGE');
 const plan=runner.snapshotPlan(p.FIXTURE),snapshot=Object.fromEntries(plan.map((x,i)=>[x.name,rows[i+4]]));
 runner.checkedSnapshot(snapshot,p.FIXTURE,p.FIXTURE_REVISION);
 if(plan.some(x=>x.name!=='marker'&&snapshot[x.name].length!==0))fail('RETAINED_NONEMPTY');
 return true;
}
const api='https://api.cloudflare.com/client/v4',base=api+'/accounts/'+p.ACCOUNT,gb='https://api.github.com/repos/'+g.REPO+'/',worker='/workers/workers/'+p.WORKER_ID,versions=worker+'/versions',deploy='/workers/scripts/'+p.WORKER+'/deployments?page=1&per_page=100';
const sql=(x,...params)=>({sql:x,params:params.map(String)}),inventory=sql("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV' AND sql IS NOT NULL ORDER BY type,name"),state=sql("SELECT (SELECT COUNT(*) FROM members) members,(SELECT COUNT(*) FROM app_entry_tournaments) tournaments,(SELECT COUNT(*) FROM ledger_rows) ledger,(SELECT COUNT(*) FROM operation_audit) audit"),marker=sql("SELECT fixture_id,revision FROM t01_isolated_fixture WHERE singleton=1");
function retainedWitnessPlan(){
 const stableSetup=sql("SELECT (SELECT COUNT(*) FROM members WHERE (member_id='T01-ADMIN' AND display_name='架空管理者' AND line_user_id='Uaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' AND active=1 AND is_admin=1) OR (member_id='T01-MEMBER' AND display_name='架空会員' AND line_user_id='Ubbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' AND active=1 AND is_admin=0)) memberCount,(SELECT COUNT(*) FROM ledger_rows WHERE row_id='T01-OPENING' AND ledger_date='2026-11-24' AND label='架空初期残高' AND income_yen=0 AND expense_yen=0 AND balance_yen=1000 AND kind='opening' AND status='confirmed' AND version=1 AND created_by_member_id='T01-ADMIN') ledgerCount,(SELECT COUNT(*) FROM operation_audit WHERE operation_id IN ('T01-setup-admin','T01-setup-opening') AND actor_member_id='T01-ADMIN' AND timestamp_raw='2026-11-24T00:00:00Z' AND result_json='{}' AND (operation_id='T01-setup-admin' AND operation='setup.admin' AND target_id='app' OR operation_id='T01-setup-opening' AND operation='setup.opening' AND target_id='T01-OPENING')) setupCount");
 return [inventory,state,marker,stableSetup,...runner.snapshotPlan(p.FIXTURE).map(x=>sql(x.sql,...x.params))];
}
const uuid=x=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x??''),id=x=>/^[a-f0-9]{32}$/.test(x??'');
function historyPlus(result,prior,version){
 if(!Array.isArray(result?.result?.deployments)||result.result.deployments.length!==prior.result.deployments.length+1)fail('HISTORY_SIZE');
 const i=result.result_info;
 if(i!=null&&(typeof i!=='object'||Array.isArray(i)||i.page!==undefined&&i.page!==1||i.per_page!==undefined&&i.per_page!==100||i.count!==undefined&&i.count!==prior.result.deployments.length+1||i.total_count!==undefined&&i.total_count!==prior.result.deployments.length+1||i.total_pages!==undefined&&i.total_pages!==1))fail('HISTORY_PAGE');
 const [next,...rest]=result.result.deployments;
 if(!same(rest,prior.result.deployments)||!uuid(next?.id)||rest.some(x=>x.id===next.id)||new Set(rest.map(x=>x.id)).size!==prior.result.deployments.length||!same(next.versions?.map(x=>({version_id:x.version_id,percentage:x.percentage})),[{version_id:version,percentage:100}]))fail('HISTORY_CHANGED');
 return next.id;
}
function exactPage(b){
 const i=b?.result_info;if(!Array.isArray(b?.result)||!i||i.page!==1||i.per_page!==100||i.count!==b.result.length||i.total_count!==b.result.length||b.result.length>=100)fail('PAGINATION');return b.result;
}
function verifyVersionInventoryPlus(response,prior,version){
 const items=response?.result,old=prior?.result,i=response?.result_info;
 // Existing version inventory helper uses the documented complete page, returns IDs only.
 if(!Array.isArray(items)||!Array.isArray(old)||items.length!==old.length+1||![12,13,14,15,16,17,18,19].includes(old.length)||i!=null&&(i.page!==undefined&&i.page!==1||i.per_page!==undefined&&i.per_page!==100||i.count!==undefined&&i.count!==items.length||i.total_count!==undefined&&i.total_count!==items.length||i.total_pages!==undefined&&i.total_pages!==1)||items.some(x=>!uuid(x?.id))||new Set(items.map(x=>x.id)).size!==items.length||!items.some(x=>x.id===version)||old.some(x=>!items.some(y=>y.id===x.id)))fail('VERSION_INVENTORY_PLUS');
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
 let mutation=0,version,db,namespace,expires,priorHistory,priorNamespaces,telemetryBytes=0,reads=0,writes=0,unit,initialQuota,quotaAt=0;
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
 let planProof={at:c.planAt,requests:c.doRequests,duration:c.doDuration},planRefreshAt=0;
 const ensurePlan=async()=>{
  if(clock()-planProof.at>=3000000&&clock()-planRefreshAt>=60000){
   const comments=await gh('issues/'+g.ISSUE+'/comments?per_page=100&since='+encodeURIComponent(c.created));
   const next=g.verifyRefresh(c,comments,planProof,clock());planRefreshAt=clock();
   if(next.at>planProof.at){planProof=next;emit({phase:'FREE_PLAN_OBSERVATION_REFRESHED',...planProof});}
  }
  q.verifyFreePlan({...q.FREE_OBSERVATION,at:planProof.at},clock());
 };
 const quotaCheck=async()=>{await ensurePlan();const now=clock(),r=await q.observeQuota({gql,observation:x=>obs(x),quota:n=>quota({account:p.ACCOUNT,token:c.ro,fetcher,now:n}),workerQuota:n=>workerQuota({account:p.ACCOUNT,token:c.ro,fetcher,now:n}),now,unit,namespaces:await listNs(),proveClosed,freeObservation:{...q.FREE_OBSERVATION,at:planProof.at},dashboard:{...q.DASHBOARD,at:planProof.at,requests:planProof.requests,duration:planProof.duration},emit});unit=r.unit;p.gateBudget(r.q,clock());if(initialQuota&&r.q.day!==initialQuota.day)fail('DAY_CHANGED');initialQuota??=r.q;quotaAt=clock();emit({phase:'QUOTA',...r.q});return r.q;};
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
 let verifiedAt=null;const verifyGate=async()=>{await g.verifyGate(c,gh,clock(),verifiedAt);verifiedAt??=clock();};
 await verifyGate();
 if(clock()<resume.V6.versions.at(-1).expiry)fail('RETAINED_WINDOW_ACTIVE');
 db=RETAINED.db;priorNamespaces=await listNs();
 const owned=priorNamespaces.filter(x=>x.script===p.WORKER||x.class===p.CLASS);
 if(owned.length!==1||owned[0].script!==p.WORKER||owned[0].class!==p.CLASS||owned[0].use_sqlite!==true||owned[0].id!==RETAINED.namespace)fail('RETAINED_NAMESPACE');
 namespace=owned[0];
 const w=await surface(true),databases=await listDb();priorHistory=await cf(deploy);
 if(w.migration_tag!=null&&w.migration_tag!==p.TAG||databases.filter(x=>x.name===p.DB_NAME&&x.uuid===db).length!==1||databases.filter(x=>x.name===p.DB_NAME).length!==1||databases.filter(x=>x.uuid===p.OLD_DB).length!==1)fail('RETAINED_RESOURCE');
 const historySlice=(count)=>{const h={...priorHistory,result:{...priorHistory.result,deployments:priorHistory.result.deployments.slice(count)}};if(h.result_info)h.result_info={...h.result_info,...Object.fromEntries(['count','total_count'].filter(k=>h.result_info[k]!==undefined).map(k=>[k,19-count]))};return h;};
 const oldHistory=historySlice(7),v3History=historySlice(6),v4History=historySlice(5),pdfHistory=historySlice(4);
 if(history.verifyHistory(oldHistory,priorDeployment,p.OLD_VERSION)!==p.OLD_DEPLOYMENT||historyPlus(v3History,oldHistory,V3.version)!==RETAINED.v3Deployment||historyPlus(v4History,v3History,V4.version)!==RETAINED.v4Deployment||historyPlus(pdfHistory,v4History,RETAINED.version)!==RETAINED.deployment)fail('PRIOR_HISTORY');
 let retainedHistory=pdfHistory,retainedDeployment;
 for(let i=0;i<resume.V6.versions.length;i++){const pin=resume.V6.versions[i],next=historySlice(3-i);retainedDeployment=historyPlus(next,retainedHistory,pin.version);if(pin.deployment&&retainedDeployment!==pin.deployment)fail('V6_DEPLOYMENT');retainedHistory=next;}
 let priorInventory=await cf(versions+'?page=1&per_page=100');
 const allPins=[V3,V4,RETAINED,...resume.V6.versions],inventoryAt=n=>{const ids=allPins.slice(n).map(x=>x.version),count=12+n,i={...priorInventory,result:priorInventory.result.filter(x=>!ids.includes(x.id))};if(i.result_info)i.result_info={...i.result_info,...Object.fromEntries(['count','total_count'].filter(k=>i.result_info[k]!==undefined).map(k=>[k,count]))};return i;};
 history.verifyInventory(inventoryAt(0),p.OLD_VERSION);for(let i=0;i<allPins.length;i++)verifyVersionInventoryPlus(inventoryAt(i+1),inventoryAt(i),allPins[i].version);
 const oldVersion=await data(versions+'/'+p.OLD_VERSION+'?include=modules','GET',undefined,8*1024*1024);
 if(hash(Buffer.from(oldVersion.modules?.[0]?.content_base64??'','base64'))!=='276c77045811f684a0360423a7d4bf41b602efe8a43be9ca08a81043379a9022')fail('PRIOR_SOURCE');
 for(const pin of allPins){
  const retained=await data(versions+'/'+pin.version+'?include=modules','GET',undefined,8*1024*1024),expiry=Number(retained?.bindings?.find(x=>x.name==='T01_EXPIRES')?.text);
  if(!Number.isSafeInteger(expiry)||expiry>=clock()||(pin.expiry!==undefined?expiry!==pin.expiry:expiry<pin.start+800000||expiry>pin.end))fail('RETAINED_EXPIRY');
  verifyNewVersion(retained,pin.version,p.createVersionBody({databaseId:db,source,sourceDigest:BUNDLE,secrets:{T01_GATE:'a'.repeat(64),T01_AUTH:'b'.repeat(64),T01_AUDIT:'c'.repeat(64)},expires:expiry,now:expiry-890000,firstMigration:false}),source,namespace);
 }
 const sizes=[];
 for(const d of databases){if(!uuid(d.uuid))fail('DB_INVENTORY');const metadata=Number.isSafeInteger(d.file_size)?d:await data('/d1/database/'+d.uuid);if(metadata.uuid!==d.uuid||metadata.name!==d.name)fail('DB_METADATA');sizes.push({file_size:metadata.file_size});}verifyStorage(sizes);
 await quotaCheck();
 const dbUrl='/d1/database/'+db,dbRead=await data(dbUrl);
 if(dbRead.uuid!==db||dbRead.name!==p.DB_NAME||!Number.isSafeInteger(dbRead.file_size)||dbRead.file_size<=0||dbRead.file_size>64*1024*1024)fail('DB_READBACK');
 const query=async(plan)=>{
  if(!Array.isArray(plan)||!plan.length||plan.length>300||plan.some(x=>!/^SELECT /.test(x.sql)||!Array.isArray(x.params)||x.params.some(y=>typeof y!=='string')))fail('SQL_SCOPE');
  const rs=await data(dbUrl+'/query','POST',{batch:plan});if(!Array.isArray(rs)||rs.length!==plan.length)fail('SQL_ACK');
  for(const r of rs){if(r.success!==true||!Array.isArray(r.results)||!Number.isSafeInteger(r.meta?.rows_read)||r.meta.rows_read<0||r.meta?.rows_written!==0)fail('SQL_ACK');reads+=r.meta.rows_read;}if(reads>1000000)fail('D1_BUDGET');return rs.map(x=>x.results);
 };
 const businessPlan=runner.snapshotPlan(p.FIXTURE),racePlan=[...businessPlan,require('../candidate/scripts/t01-isolated-runner.cjs').racePartPlan(p.FIXTURE)];
 const witnessPlan=retainedWitnessPlan();
 const readResume=async()=>{const rows=await query(witnessPlan),snapshot=Object.fromEntries(businessPlan.map((x,i)=>[x.name,rows[i+4]]));const [archive]=await query([resume.archivePlan]);const witness=resume.proveResume(snapshot,resume.V6.witness,archive);verifyWitness(rows,witness);return witness;};
 let witness=await readResume(),completed=e.order.slice(0,4),receipts=[],previousExpiry=resume.V6.versions.at(-1).expiry;
 emit({phase:'RETAINED_V6_PARTIAL_PROVEN',database:db,version:resume.V6.versions.at(-1).version,deployment:retainedDeployment,namespace:namespace.id,witness,reads,writes,mutationAttempts:mutation,priorPaired:401,priorReadOnlyUnpaired:14,notSent:11});
 for(let index=4;index<e.order.length;index++){
 if(clock()<previousExpiry)await wait(previousExpiry-clock()+1000);
 if(clock()<previousExpiry)fail('PREVIOUS_WINDOW_ACTIVE');
 await verifyGate();await surface(true);await quotaCheck();
 if(!same(await cf(deploy),priorHistory)||!same(await cf(versions+'?page=1&per_page=100'),priorInventory)||!same(await listNs(),priorNamespaces))fail('PREIMAGE_MOVED');
 verifyWitness(await query(witnessPlan),witness);
 const secrets=Object.fromEntries(['T01_GATE','T01_AUTH','T01_AUDIT'].map(k=>[k,crypto.randomBytes(32).toString('hex')]));
 expires=clock()+890000;const body=p.createVersionBody({databaseId:db,source,sourceDigest:BUNDLE,secrets,expires,now:clock(),firstMigration:false});
 emit({phase:'DO_VERSION_INTENT',segment:e.order[index],attempt:++mutation});
 const v=await data(versions+'?deploy=true','POST',body,8*1024*1024);version=v?.id;if(!uuid(version)||[p.OLD_VERSION,...history.priorVersionIds].includes(version))fail('VERSION_ACK');
 emit({phase:'DO_VERSION_ACK',segment:e.order[index],version,expires});
 const ns=await listNs();if(!same(ns,priorNamespaces))fail('NAMESPACE_CHANGED');
 verifyNewVersion(await data(versions+'/'+version+'?include=modules','GET',undefined,8*1024*1024),version,body,source,namespace);
 const nextInventory=await cf(versions+'?page=1&per_page=100');verifyVersionInventoryPlus(nextInventory,priorInventory,version);
 const nextHistory=await cf(deploy),deployment=historyPlus(nextHistory,priorHistory,version),pins={origin:'https://t01-capacity-isolated.invalid',worker:p.WORKER,revision:p.CANDIDATE,database:db,version,deployment};
 const prove=async()=>{await surface(true);if(historyPlus(await cf(deploy),priorHistory,version)!==deployment||!same((await listNs()).find(x=>x.id===namespace.id),namespace))fail('SURFACE_MOVED');const v=await data(dbUrl);if(v.uuid!==db||v.name!==p.DB_NAME)fail('DB_MOVED');await quotaCheck();return true;};
 const observe=async(b,{remainingBytes})=>{if(!same(b,old.telemetryQuery(b?.timeframe?.from,b?.timeframe?.to))||b.timeframe.to>clock()+1000||b.timeframe.from<expires-900000||clock()+5000>=expires)fail('LOG_SCOPE');return obs('/workers/observability/telemetry/query','POST',b,Math.min(remainingBytes,8*1024*1024));};
 // Cloudflare version override is ignored until the destination deployment converges.
 // V4 actual trace proved the prior expired version served a known 403 (no DO call).
 // A fixed wait reduces propagation race; only exact paired actual telemetry proves readiness.
 const ackAt=clock();emit({phase:'DEPLOYMENT_PROPAGATION_WAIT',milliseconds:PROPAGATION_WAIT_MS,version});
 await wait(PROPAGATION_WAIT_MS);
 if(clock()<ackAt+PROPAGATION_WAIT_MS||clock()+15000>=expires)fail('PROPAGATION_WINDOW');
 await verifyGate();await prove();
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'t01-do-private-'));let proxy;
 try{
  const configPath=path.join(dir,'wrangler.json');fs.writeFileSync(configPath,JSON.stringify(cfg.privateProxyConfig()),{flag:'wx',mode:0o600});
  proxy=await proxyFactory({configPath,persist:false,remoteBindings:true},version);
  const ready=await e.verifyReadiness({proxy,pins,gate:secrets.T01_GATE,expires,observe,check:prove,clock,wait,emit});
  if(ready.pins.objectId!==RETAINED.object)fail('RETAINED_OBJECT_CHANGED');
  await prove();verifyWitness(await query(witnessPlan),witness);
  let lastBoundary=null,lastAt=0;
  const proveBoundary=async a=>{
   if(!same(a.pins,ready.pins)||clock()+15000>=expires||a.sent>28||a.reads>21||a.logs>88||a.rawBytes>telemetryBytes)fail('BOUNDARY');
   // Existing after-group and next before-group have identical state. Reuse only
   // within 10s and unexpired 90s proof, with no app, DB or log activity in between.
   if(lastBoundary&&same(lastBoundary.state,a)&&clock()-lastAt<=10000&&lastBoundary.receipt.validUntil>clock())return lastBoundary.receipt;
   await prove();const receipt=boundaryReceipt({database:db,version,deployment,validUntil:Math.min(expires,quotaAt+90000)});lastAt=clock();lastBoundary={state:a,receipt};return receipt;
  };
  const readSnapshot=async(plan,scope)=>{if(!same(scope,{account:p.ACCOUNT,databaseId:db,revision:p.FIXTURE_REVISION,fixtureId:p.FIXTURE})||!same(plan,businessPlan)&&!(index===4&&same(plan,racePlan)))fail('SNAPSHOT');const r=await query(plan.map(x=>sql(x.sql,...x.params)));return Object.fromEntries(plan.map((x,i)=>[x.name,r[i]]));};
  const result=await e.executeSegment({proxy,ready,gate:secrets.T01_GATE,expires,observe,proveBoundary,readSnapshot,index,priorSnapshotSha256:witness,completed,resumeFinalRead:true,clock,wait,emit});
  await surface(true);await quotaCheck();verifyWitness(await query(witnessPlan),result.businessWitnessSha256);
  const final={...result,index,database:db,version,deployment,namespace:namespace.id,oldDatabaseUnmodified:true,reads,writes,mutationAttempts:mutation,actualProvider:true,full21CasePassed:false,retryAllowed:false};
  emit({phase:'DO_REMAINDER_SEGMENT_COMPLETE',...final});
  receipts.push(final);completed.push(e.order[index]);witness=result.businessWitnessSha256;previousExpiry=expires;priorInventory=nextInventory;priorHistory=nextHistory;

 }finally{try{if(proxy)await proxy.dispose();}finally{fs.rmSync(dir,{recursive:true,force:true});}}
 }
 if(!same(completed,e.order)||receipts.length!==1||receipts[0].requests!==28||mutation!==1||receipts.some(x=>x.actualProvider!==true||x.pairedTelemetryPassed!==true))fail('REMAINDER_RESULT');
 const final={full21CasePassed:true,actualProvider:true,plannedRequests:426,verifiedRequests:429,priorVerifiedRequests:401,additionalAuthRequests:3,newRequests:28,priorReadOnlyUnpaired:14,neverReplayedBusinessMutation:true,maxWorkerCpuMs:Math.max(4,...receipts.map(x=>x.maxWorkerCpuMs)),maxDoCpuMs:Math.max(51,...receipts.map(x=>x.maxDoCpuMs)),maxEndToEndMs:Math.max(977.1584629999707,...receipts.map(x=>x.maxEndToEndMs)),completed,receipts,witness,oldDatabaseUnmodified:true,mutationAttempts:mutation,retryAllowed:false};emit({phase:'DO_FULL21_COMPLETE',...final});return final;
}
module.exports={BUNDLE,CATALOG,verifyWitness,retainedWitnessPlan,RETAINED,PROPAGATION_WAIT_MS,boundaryReceipt,verifyEmptyFixture,exactPage,historyPlus,verifyVersionInventoryPlus,verifyStorage,verifyNewVersion,verifyPostWorker,run};
