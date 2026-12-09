'use strict';
// One immutable APAC/title version upload; no D1 write, deployment, LINE,
// Cron, public-route, secret update or automatic retry. Existing Workflow,
// schema snapshot, metadata, quota, rate and version contracts are reused.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{execFileSync}=require('node:child_process');
const {spec}=require('./app-native-production-target.cjs');
const {apacVersionPins,prepareApacVersionCandidate,verifyInitialReleaseVersionCreated}=require('./app-native-production-normal-deployment.cjs');
const {verifyOrdinaryClosedMetadata,verifyReleaseUploadQuota,mutationRate,confirmBracket}=require('./app-native-production-normal-execution.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {createClient,createBoundedReadRate,targetHash,versionHash,parseLimits}=require('./app-native-production-version-reset.cjs');
const {createMainProof,createReadOnlyFetch}=require('./app-native-production-initialization-inspect.cjs');
const {complete}=require('./app-native-production-upload-diagnostic.cjs');
const {rateSample,requireFresh}=require('./app-native-production-registration-evidence.cjs');
const {makeInitialFriendshipPlan,verifyInitialFriendshipBatch,verifyInitialFriendshipSchema}=require('./app-native-production-last-access-schema.cjs');
const {collectInitialQuotaEvidence}=require('./app-native-production-initialization-evidence.cjs');
const {supplyVersionInputs}=require('./app-native-production-metadata.cjs');
const {plan,normalize,compare,usage,quotaRoom,verifyDatabases,verifyDeployment}=require('./app-native-production-apac-migration.cjs');
const {buildPlan}=require('./app-native-production-schema.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',ownerId=357278270,repoId=1459765623;
const workflow='.github/workflows/app-native-production-normal-closed.yml',workflowId=442113753,approvalRecord=7533247001,safetyRecord=7534514351,ratePolicyRecord=7535234424;
const sourceId='f53689ca-9164-4255-9164-6be17cd031e2',targetId='8c1b5f39-966a-441b-87ba-e57d07ab44a7',targetName=spec.database+'-apac';
const activeHash='119976c652d255c520176388d26adb56d059786d8e1c162e421ed31b5be9882c',deploymentHash='586ce0396b1ca5b21e9beb3ced531acdf94d3bc1fd32b8bc167866f0063942f2';
class ApacFailure extends Error{}
const fail=code=>{throw new ApacFailure('PROD_APAC_VERSION_'+code)},need=(v,c)=>{if(!v)fail(c)};
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),empty=v=>Array.isArray(v)&&v.length===0;
const pos=v=>Number.isSafeInteger(v)&&v>0,nonnegative=v=>Number.isSafeInteger(v)&&v>=0;
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const exact=(a,b)=>a&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).length===Object.keys(b).length&&Object.entries(b).every(([k,v])=>a[k]===v);
const otherModes=['ordinary_closed_update','initial_release_version_upload','initial_release_existing_version_deploy','initial_release_line_menu_prepare','initial_release_line_menu_inspect'];
function permitFor(revision,runNumber,validUntil){return {kind:'zs-prod-apac-title-version-upload-permit-v1',approvalRecord,safetyRecord,ratePolicyRecord,copyRun:48174998049,copyRecord:7533155922,sourceRevision:apacVersionPins.sourceRevision,appRevision:apacVersionPins.revision,revision,workflowId,runNumber,sourceId,targetId,activeHash,deploymentHash,validUntil}}
async function authorize({env,event,get,proveMain,clock=Date.now}){
 const rev=env.GITHUB_SHA,n=Number(env.GITHUB_RUN_NUMBER),run=Number(env.GITHUB_RUN_ID),id=Number(event?.inputs?.permit_record);
 need(env.GITHUB_ACTIONS==='true'&&env.RUNNER_ENVIRONMENT==='github-hosted'&&env.GITHUB_REPOSITORY===repo&&env.GITHUB_REPOSITORY_ID===String(repoId)&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='workflow_dispatch'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_JOB==='migrate_apac'&&env.GITHUB_ACTOR_ID===String(ownerId)&&env.GITHUB_ACTOR===owner&&env.GITHUB_WORKFLOW_REF===repo+'/'+workflow+'@refs/heads/main'&&env.GITHUB_WORKFLOW_SHA===rev&&/^[a-f0-9]{40}$/.test(rev||'')&&env.ZS_APP_PROD_EXPECTED_SHA===rev&&event?.repository?.id===repoId&&event.sender?.id===ownerId&&event.sender.login===owner&&event.inputs?.expected_sha===rev&&event.inputs?.apac_data_migration==='true'&&otherModes.every(k=>event.inputs[k]==='false')&&['main','refs/heads/main'].includes(event.ref)&&[n,run,id].every(pos)&&n>33&&id!==approvalRecord&&id!==safetyRecord&&id!==ratePolicyRecord&&id!==7533155922&&['ZS_APP_PROD_FREE_CONFIRMED','ZS_APP_PROD_SCOPE_CONFIRMED','ZS_APP_PROD_ZONE_SCOPE_CONFIRMED'].every(k=>env[k]==='true'),'AUTH');
 const ownerComment=(c,i)=>c?.id===i&&c.issue_url==='https://api.github.com/repos/'+repo+'/issues/517'&&c.author_association==='OWNER'&&c.user?.id===ownerId&&c.user?.login===owner&&c.user?.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&typeof c.body==='string'&&c.body.length<=4096;
 let original,deadline,checks=0;
 const check=async()=>{
  need(++checks<=4&&await proveMain(rev)===true,'MAIN');
  const a=await get('/issues/comments/'+approvalRecord),safety=await get('/issues/comments/'+safetyRecord),ratePolicy=await get('/issues/comments/'+ratePolicyRecord),p=await get('/issues/comments/'+id),r=await get('/actions/runs/'+run),f=await get('/actions/runs/48174998049'),proof=await get('/issues/comments/7533155922');
  need(f?.id===48174998049&&f.workflow_id===workflowId&&f.run_number===29&&f.run_attempt===1&&f.head_sha==='868c7d2749851e8bd89c9da9e29dd584162880d3'&&f.status==='completed'&&f.conclusion==='success'&&ownerComment(proof,7533155922)&&proof.body.includes('run48174998049 #29')&&proof.body.includes("state:'copied-and-verified'")&&proof.body.includes('rowsMatch:true')&&proof.body.includes('retryAllowed:false'),'RECONCILE_RUN');
  need(ownerComment(safety,safetyRecord)&&safety.body.includes('DB照合処理の一括化およびAPI利用制限情報欠落時の読取り専用GETの限定的な再取得を承認します。'),'SAFETY_APPROVAL');
  need(ownerComment(ratePolicy,ratePolicyRecord)&&ratePolicy.body.includes('利用制限情報の欠落対策について、利用量取得障害対策と同様の考え方で抜本的に見直す方針を承認します。'),'RATE_POLICY_APPROVAL');
  need(ownerComment(a,approvalRecord)&&a.body.includes('新APAC DBへの本番接続先変更およびアプリケーション名称変更を一括で実施する方針を承認します。')&&ownerComment(p,id)&&(original===undefined||original===p.body),'APPROVAL');
  need(r?.id===run&&r.workflow_id===workflowId&&r.run_number===n&&r.run_attempt===1&&r.head_sha===rev&&r.head_branch==='main'&&r.event==='workflow_dispatch'&&[workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path)&&r.status==='in_progress'&&r.conclusion===null&&r.actor?.id===ownerId&&r.triggering_actor?.id===ownerId&&r.repository?.id===repoId&&r.head_repository?.id===repoId,'RUN');
  let v;try{v=JSON.parse(p.body)}catch{fail('PERMIT')}
  need(exact(v,permitFor(rev,n,v?.validUntil)),'PERMIT');
  const now=clock(),approved=Date.parse(a.created_at),created=Date.parse(p.created_at),started=Date.parse(r.created_at),until=Date.parse(v.validUntil);
  need([now,approved,created,started,until].every(Number.isFinite)&&new Date(until).toISOString()===v.validUntil&&Date.parse(f.updated_at)<=Date.parse(proof.created_at)&&Date.parse(proof.created_at)<=approved&&approved<=Date.parse(safety.created_at)&&Date.parse(safety.created_at)<=Date.parse(ratePolicy.created_at)&&Date.parse(ratePolicy.created_at)<=created&&created<=started&&started<=now&&now<until&&until-created<=3600000&&await proveMain(rev)===true,'WINDOW');
  original=p.body;deadline=until;return true;
 };
 await check();return {check,local:()=>need(clock()<deadline,'WINDOW')};
}

// #30 stopped before UPLOAD_INTENT with a generic exception. Report only
// a fixed stage and allowlisted reason; do not log provider bodies, URLs,
// stack traces, business rows, bindings or exception text. No extra I/O.
const stages=new Set(['QUOTA','PRIOR','BOOKMARKS','SOURCE_ROWS','TARGET_ROWS','REGISTRATION','STABILITY','PRIOR_RECHECK','CANDIDATE','AUTH','RATE','READBACK','FINAL']);
const reasonGroups={
 'PRODUCTION_VERSION_RESET_NO_GO_':['REST_LIMIT_UNKNOWN','REST_LIMIT','REST_READ_FAILED','REST_SCOPE','REST_READ_SCOPE','REST_REPEAT','TARGET'],
 'PRODUCTION_REGISTRATION_EVIDENCE_NO_GO_':['REST_RATE','REST_RATE_STALE','SQL_UNKNOWN_NO_RETRY','SQL_METRICS_OR_SHAPE'],
 'PRODUCTION_LAST_ACCESS_SCHEMA_NO_GO_':['SQL_RESULT','SQL_METRICS','SQL_BUDGET','CATALOG','CATALOG_INCOMPLETE','FRIENDSHIP_SCHEMA_SOURCE','REGISTRATION','NOT_EMPTY'],
 'PRODUCTION_UPLOAD_DIAGNOSTIC_NO_GO_':['INVENTORY'],
 'PRODUCTION_INIT_PACKAGE_NO_GO_':['QUOTA'],
 'PRODUCTION_INIT_PREFLIGHT_NO_GO_':['WORKER_ANALYTICS_HTTP','WORKER_ANALYTICS_UNAVAILABLE','WORKER_ANALYTICS_ERROR','WORKER_ANALYTICS_UNKNOWN','WORKER_NO_DATA','WORKER_RESERVE'],
 'ZS_APP_STAGE_QUOTA_PREFLIGHT_':['CONFIG','UNAVAILABLE','ACCESS_DENIED','RATE_LIMIT','HTTP_ERROR','INVALID_RESPONSE','GRAPHQL_ERROR','NO_DATA','UNKNOWN','RESERVE'],
 'PRODUCTION_NORMAL_EXECUTION_NO_GO_':['ORDINARY_TARGET','ORDINARY_SURFACE','ORDINARY_SETTINGS','RELEASE_UPLOAD_D1_MEASURED_REQUIRED','UNKNOWN_QUOTA_EVIDENCE','UNKNOWN_QUOTA_WORKER_RESERVE','REST_RATE','REST_RETRY_AFTER','REST_POLICY_PARTIAL','REST_POLICY_INVALID','REST_POLICY_RESERVE','REST_POLICY_GLOBAL_CONFLICT'],
 'PRODUCTION_NORMAL_DEPLOYMENT_NO_GO_':['APAC_PACKAGE','APAC_TARGET','APAC_BINDINGS','APAC_PRIOR','APAC_PRIOR_CODE','ORDINARY_SCOPE','ORDINARY_ACTIVE_VERSION','ORDINARY_DEPLOYMENT_HISTORY','BINDINGS','PACKAGE','RELEASE_VERSION_READBACK','RELEASE_VERSION_HISTORY','RELEASE_VERSION_CODE','RELEASE_VERSION_BINDINGS'],
 'PROD_APAC_VERSION_':['HTTP','CALL_LIMIT','READ_SCOPE','SQL_SCOPE','SQL','SQL_METRICS','READ_BUDGET','RESPONSE_SIZE','RESPONSE_JSON','BOOKMARK','DB_CHANGED','FK','ROWS_CHANGED','VERSION','TARGET','TARGET_OR_CLOSURE','PRIOR_CHANGED','CREATED_BINDINGS','CREATED_VERSION','READBACK_BUDGET','RATE_HEADER_MISSING','RATE_HEADER_CONFLICT','RATE_HEADER_REJECTED','SAFETY_APPROVAL','RATE_POLICY_APPROVAL','WINDOW','MAIN','AUTH','APPROVAL','PERMIT'],
 'PROD_APAC_':['DATABASES','DEPLOYMENT','QUOTA','DATA_MISMATCH','ROW_SHAPE','ROW_LIMIT','ROW_TYPE']
};
const reasons=new Map(Object.entries(reasonGroups).flatMap(([prefix,codes])=>codes.map(c=>[prefix+c,c])));
async function stage(name,fn,report=()=>{}){
 need(stages.has(name),'DIAGNOSTIC_SCOPE');
 try{const result=await fn();report('CHECK_OK',{stage:name});return result}
 catch(e){const reason=reasons.get(e?.message)||'UNKNOWN';report('CHECK_FAILED',{stage:name,reason});fail('CHECK_'+name+'_'+reason)}
}
const sourceTree='4ef2480f122b00ced8805994a225cbb0244d31f8';
const catalogSql='SELECT type,name,tbl_name,sql FROM sqlite_master ORDER BY rowid LIMIT 512';
// Fixed 66 read-only statements per database: exact same checks and bounds
// as the old 4 snapshot batches + 1 registration batch, no arbitrary SQL.
function createParityRead(subject){
 const p=plan(),registration=makeInitialFriendshipPlan(subject),reg=registration.batches[2];
 const batch=[catalogSql,...p.map(t=>t.sql),'PRAGMA foreign_key_check'].map(sql=>({sql,params:[]})).concat(reg);
 need(p.length===61&&reg.length===3&&batch.length===66,'SQL_SCOPE');
 const body=JSON.stringify({batch});
 need(batch.every(x=>Buffer.byteLength(x.sql)<=100000&&x.params.length<=100)&&Buffer.byteLength(body)<=500000,'SQL_SCOPE');
 function verify(b,report=()=>{}){
  need(b?.success===true&&(b.errors==null||empty(b.errors))&&Array.isArray(b.result)&&b.result.length===batch.length,'SQL');
  let reads=0;
  for(const x of b.result){need(x.success===true&&Array.isArray(x.results)&&nonnegative(x.meta?.rows_read)&&x.meta?.rows_written===0,'SQL_METRICS');reads+=x.meta.rows_read;need(reads<=50000,'READ_BUDGET')}
  report('PARITY_METRICS_VERIFIED',{statements:66,rowsRead:reads,rowsWritten:0});
  verifyInitialFriendshipSchema({success:true,result:[b.result[0]]});
  need(empty(b.result[62].results),'FK');
  const rows=b.result.slice(1,62).map(x=>normalize(x.results));
  need(rows.every((rs,i)=>rs.every(row=>row.length===p[i].columns.length)),'SQL');
  need(usage(p,rows).count===60,'ROWS_CHANGED');
  report('PARITY_ROWS_VERIFIED',{tables:61,rows:60,foreignKeysVerified:true});
  // The existing registration verifier is deliberately unchanged. Its
  // exact fixed failure codes now survive the outer stage sanitizer.
  const registrationResult=verifyInitialFriendshipBatch(registration,2,{success:true,result:b.result.slice(63)});
  report('PARITY_REGISTRATION_VERIFIED',{rowsRead:registrationResult.rowsRead,rowsWritten:registrationResult.rowsWritten});
  return {rows,reads,registrationVerified:true};
 }
 return Object.freeze({body,verify});
}
// #31: only a genuinely missing header on a successful, verified target
// GET may trigger one extra GET in this entire run. No retry of SQL/POST,
// HTTP failures, invalid headers, low reserve or stale complete evidence.
function createFreshRateRead({read,verify,clock,report=()=>{}}){
 let used=false;
 async function observe(){
  const r=await read();
  need(r?.status===200&&r.ok===true&&r.redirected===false&&r.headers?.get('retry-after')==null,'RATE_HEADER_REJECTED');
  const at=clock(),raw=r.headers.get('ratelimit'),policy=r.headers.get('ratelimit-policy');
  const b=await r.json();need(b?.success===true&&(b.errors===null||empty(b.errors)),'RATE_HEADER_REJECTED');
  const w=verify(b);
  if(raw!=null&&policy!=null){const sample=rateSample(r.headers,at);requireFresh(sample,clock());return {sample,w}}
  // Validate whichever half exists; empty/malformed is not absent.
  let name=null;
  if(raw!=null){
   const m=parseLimits(raw,['r','t']);need(m.size===1,'RATE_HEADER_REJECTED');
   const [n,v]=[...m][0];need(v.r>=70&&v.r<=1200&&v.t>0&&v.t<=300,'RATE_HEADER_REJECTED');name=n;
  }
  if(policy!=null){
   const m=parseLimits(policy,['q','w']);need(m.size===1,'RATE_HEADER_REJECTED');
   const [n,v]=[...m][0];need(v.q===1200&&v.w===300,'RATE_HEADER_REJECTED');name=n;
  }
  return {missing:true,name,kind:raw==null&&policy==null?'both':raw==null?'remaining':'policy'};
 }
 return async()=>{
  const first=await observe();if(!first.missing)return first;
  need(!used,'RATE_HEADER_MISSING');used=true;
  report('RATE_HEADER_REACQUIRE',{missing:first.kind});
  const next=await observe();need(!next.missing,'RATE_HEADER_MISSING');
  need(first.name===null||first.name===next.sample.name,'RATE_HEADER_CONFLICT');
  requireFresh(next.sample,clock());
  report('RATE_HEADER_REACQUIRED',{remaining:next.sample.remaining});return next;
 };
}
// The validated mutation response may contain a newer, lower reserve.
// Record it before even the first readback GET; absent remains unknown.
function recordMutationRate(response,pre,readRate,report=()=>{}){
 mutationRate(response.headers,pre,report,0);
 readRate.afterMutation({headers:response.headers,status:response.status,globalName:pre.name});
}
function assertSource(root,git=execFileSync){
 const cwd=path.join(root,'apac-approved-source'),run=args=>git('git',['-C',cwd,...args],{encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:10000}).trim();
 need(run(['rev-parse','HEAD'])===apacVersionPins.revision&&run(['rev-parse','HEAD^{tree}'])===sourceTree&&run(['status','--porcelain','--untracked-files=all'])==='','SOURCE_TREE');
 return cwd;
}
function buildPinnedPack({root,input,env,builtAt}){
 const source=assertSource(root),dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-apac-title-'));
 try{
  // The approved checkout supplies the existing builder. No credentials
  // reach the build subprocess; stderr is not emitted on any failure.
  const js="const fs=require('node:fs');const o=JSON.parse(fs.readFileSync(0,'utf8'));const b=require(o.module).materializeInitialReleaseBundle(o.options);process.stdout.write(JSON.stringify(b));";
  const opts={input,root:source,dir,runtimeDir:env.ZS_OFFLINE_RUNTIME_DIR,pdfDist:env.ZS_RECEIPT_PDF_DIST,builtAt};
  const raw=execFileSync(process.execPath,['-e',js],{input:JSON.stringify({module:path.join(source,'scripts/app-native-production-normal-package.cjs'),options:opts}),encoding:'utf8',env:{PATH:env.PATH||'',HOME:dir,LANG:'C.UTF-8',CI:'true',ZS_NR_ART_PYTHON:env.ZS_NR_ART_PYTHON||''},stdio:['pipe','pipe','ignore'],timeout:180000,maxBuffer:96*1024*1024});
  assertSource(root);return JSON.parse(raw);
 }catch{fail('BUILD')}finally{fs.rmSync(dir,{recursive:true,force:true})}
}
async function execute({env,auth,proveMain,fetcher=fetch,githubFetcher=fetch,clock=Date.now,report=()=>{},root=path.resolve(__dirname,'..')}){
 const account=env.ZS_APP_PROD_ACCOUNT_ID,token=env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken=env.ZS_APP_PROD_ZONE_READ_TOKEN,analytics=env.ZS_APP_PROD_ANALYTICS_TOKEN;
 need(/^[a-f0-9]{32}$/.test(account||'')&&account!=='5817f07a73dbb56011012074ce1b11c5'&&[token,zoneToken,analytics].every(x=>/^\S{20,500}$/.test(x||'')),'CONFIG');
 const start=clock(),day=new Date(start).toISOString().slice(0,10),api='https://api.cloudflare.com/client/v4/',prefix=api+'accounts/'+account+'/',wl='workers/workers?page=1&per_page=100',sp='workers/scripts/'+spec.worker,zone='zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal';
 const tick=()=>{auth.local();const t=clock();need(t>=start&&t-start<540000&&new Date(t).toISOString().slice(0,10)===day,'WINDOW');return t};
 const parity=createParityRead(env.ZS_APP_PROD_OWNER_LINE_USER_ID),queryPaths=[sourceId,targetId].map(id=>prefix+'d1/database/'+id+'/query');
 const readDatabases=new Set();
 let calls=0,rowsRead=0,armed=null,sent=false;
 const transport=async(url,o)=>{
  tick();need(++calls<=120&&o?.redirect==='manual','CALL_LIMIT');
  if(o.method==='GET')need(o.body===undefined&&(url.startsWith(prefix)||url===api+zone),'READ_SCOPE');
  else if(o.method==='POST'&&queryPaths.includes(url)){
   need(o.body===parity.body&&o.headers?.authorization==='Bearer '+token&&!readDatabases.has(url),'SQL_SCOPE');readDatabases.add(url);
  }else if(o.method==='POST'&&url===api+'graphql')need(o.headers?.authorization==='Bearer '+analytics,'QUOTA_SCOPE');
  else if(o.method==='POST'&&url===prefix+sp+'/versions?bindings_inherit=strict'){
   need(!sent&&armed!==null&&o.body===armed.form&&o.headers?.authorization==='Bearer '+token,'UPLOAD_SCOPE');sent=true;
  }else fail('TRANSPORT_SCOPE');
  let r;try{r=await fetcher(url,o)}catch(e){report('TRANSPORT_FAILED',{call:calls,method:o.method,reason:e?.name==='TimeoutError'||e?.name==='AbortError'?'TIMEOUT':'TRANSPORT'});fail('HTTP')}
  if(r?.ok!==true||r.redirected!==false||r.headers?.get('retry-after')!=null)report('TRANSPORT_REJECTED',{call:calls,method:o.method,status:Number.isInteger(r?.status)&&r.status>=100&&r.status<=599?r.status:null,retryAfterPresent:r?.headers?.get('retry-after')!=null});
  need(r?.ok===true&&r.redirected===false&&r.headers?.get('retry-after')==null,'HTTP');return r;
 };
 const readRate=createBoundedReadRate({report});
 const boundedRead=async(url,o)=>{
  const credential=o.headers?.authorization==='Bearer '+token?'bootstrap':o.headers?.authorization==='Bearer '+analytics?'analytics':null;
  need(credential!==null&&(o.method==='GET'||o.method==='POST'&&(queryPaths.includes(url)||url===api+'graphql')),'READ_SCOPE');
  readRate.before();const r=await transport(url,o);readRate.after({headers:r.headers,credential,status:r.status});return r;
 };
 const fresh=createFreshRateRead({
  read:()=>boundedRead(prefix+wl,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)}),
  verify:b=>{const w=complete(b,1)[0];need(w?.name===spec.worker&&targetCommitment({accountId:account,workerId:w.id,databaseId:sourceId})===targetHash&&w.subdomain?.enabled===false&&w.subdomain?.previews_enabled===false,'TARGET_OR_CLOSURE');return w},
  clock:tick,report
 });
 const get=createClient({account,token,zoneToken,closureReadOnly:true,fetcher:transport,boundedReadRate:readRate,clock,report:n=>{if(/^REST_(?:GET_REQUEST|HTTP_[1-5][0-9]{2}_CALL|LIMIT_MEASURED|LIMIT_MISSING|LIMIT_INVALID|POLICY_INVALID|LIMIT_GLOBAL_BRACKET_VERIFIED)_[0-9]{1,2}$/.test(n))report(n,{})}});
 const read=async p=>(await get({path:p})).result;
 const inventory=async()=>{const b=await get({path:'d1/database?page=1&per_page=100'});verifyDatabases(b);return b.result.find(x=>x.uuid===sourceId)};
 const snapshot=async id=>{
  need([sourceId,targetId].includes(id),'DB_SCOPE');
  const r=await boundedRead(prefix+'d1/database/'+id+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:parity.body,signal:AbortSignal.timeout(30000)});
  const raw=await r.text();need(Buffer.byteLength(raw)<=12*1024*1024,'RESPONSE_SIZE');
  let body;try{body=JSON.parse(raw)}catch{fail('RESPONSE_JSON')}
  const result=parity.verify(body,report);rowsRead+=result.reads;need(rowsRead<=50000,'READ_BUDGET');
  return result;
 };
 const bookmark=async id=>{
  need([sourceId,targetId].includes(id),'DB_SCOPE');
  const r=await boundedRead(prefix+'d1/database/'+id+'/time_travel/bookmark',{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)}),b=await r.json();
  need(b?.success===true&&(b.errors==null||empty(b.errors))&&typeof b.result?.bookmark==='string'&&/^[a-f0-9-]{20,128}$/.test(b.result.bookmark),'BOOKMARK');
  return b.result.bookmark;
 };
 // Reuse existing metadata read, including protected-environment identities
 // and receipt metadata. The new two-DB state is explicit; old modes retain
 // their exact one-DB guard. No GAS execution or mutation.
 const metaFetch=async(url,o)=>{
  need(o.method==='GET'&&o.redirect==='manual'&&o.headers?.authorization==='Bearer '+token&&url.startsWith(prefix),'METADATA_SCOPE');
  const path=url.slice(prefix.length);need(path===wl||path==='d1/database?page=1&per_page=100'||/^workers\/workers\/[a-f0-9]{32}$/.test(path),'METADATA_SCOPE');
  return {ok:true,redirected:false,json:async()=>get({path})};
 };
 const prepared=await supplyVersionInputs({env,read:p=>fs.readFileSync(path.join(root,p),'utf8'),proveMain,verifyPreparation:async()=>{auth.local();return true},fetcher:metaFetch,githubFetcher,state:'closed-apac-pair'});
 const input={...prepared.privateTarget,revision:apacVersionPins.sourceRevision},workerId=prepared.expectedTarget.workerId;
 need(prepared.privateTarget.databaseId===sourceId&&targetCommitment(prepared.expectedTarget)===targetHash&&prepared.receiptMetadataVerified===true&&prepared.receiptHistoryVerified===true&&prepared.receiptLiveProbePerformed===false&&prepared.lineConsoleEvidenceVerified===true,'METADATA');
 const builtAt=new Date(tick()).toISOString(),pack=buildPinnedPack({root,input:{...input,revision:apacVersionPins.revision,databaseId:targetId},env,builtAt});
 report('PACKAGE_VERIFIED',{appRevision:apacVersionPins.revision,builtAt,packageDigest:pack.digest,assetDigest:pack.pdf.digest,bytes:pack.bytes});
 const wp='workers/workers/'+workerId;
 const observe=async(candidateId=null)=>{
  const w=complete(await get({path:wl}),1)[0],database=await inventory();
  need(w.id===workerId&&targetCommitment({accountId:account,workerId,databaseId:database.uuid})===targetHash,'TARGET');
  const versions=await get({path:wp+'/versions?page=1&per_page=100'}),deployments=await get({path:sp+'/deployments?page=1&per_page=100'});
  const prior=complete(versions,candidateId?8:7).find(v=>v.number===8);
  need(uuid(prior?.id)&&versionHash(prior.id)===activeHash,'VERSION');verifyDeployment(deployments,prior.id);
  const activeVersion=await read(sp+'/versions/'+prior.id),version=await read(wp+'/versions/'+prior.id+'?include=modules');
  need(activeVersion?.id===prior.id&&activeVersion.number===8&&version?.id===prior.id&&version.number===8,'VERSION');
  const subdomain=await read(sp+'/subdomain'),domains=await read('workers/domains?service='+encodeURIComponent(spec.worker)),schedules=(await read(sp+'/schedules'))?.schedules,scripts=await read('workers/scripts'),zones=complete(await get({path:zone,zone:true}),0),pages=complete(await get({path:'pages/projects?page=1&per_page=10'}),0),settings=await read(sp+'/settings'),secrets=await read(sp+'/secrets');
  const x={accountId:account,database,worker:w,subdomain,domains,schedules,scripts,zones,pages,settings,secrets,versions,deployments,version,activeVersion,bindings:activeVersion.resources?.bindings,runtimeVersions:[version,activeVersion],now:tick()};
  verifyOrdinaryClosedMetadata({input,workerId,observation:x});
  if(candidateId){
   const created=await read(wp+'/versions/'+candidateId+'?include=modules'),bindingVersion=await read(sp+'/versions/'+candidateId);
   need(created?.id===candidateId&&created.number===9&&bindingVersion?.id===candidateId&&bindingVersion.number===9,'CREATED_VERSION');
   const createdBindings=bindingVersion.resources?.bindings;
   if(Object.hasOwn(created,'bindings'))need(require('./app-native-production-normal-deployment.cjs').sameNormalizedBindings(created.bindings,createdBindings),'CREATED_BINDINGS');
   return {...x,created,createdBindings};
  }
  return x;
 };
 // Closed operation: use existing typed quota policy for genuine Worker
 // NO_DATA only, never D1 NO_DATA or known-over-limit evidence.
 const measure=async()=>{
  const fence=createReadOnlyFetch(account,boundedRead,buildPlan());
  const q=await collectInitialQuotaEvidence({account,token:analytics,fetcher:fence.read,clock:tick,requireD1Measured:true});
  verifyReleaseUploadQuota(q,tick());quotaRoom(q.d1,tick(),{readEstimate:50000,writeEstimate:0});return q;
 };
 const check=(name,fn)=>stage(name,fn,report);
 let quota=await check('QUOTA',measure);
 const before=await check('PRIOR',observe),bookmarks=await check('BOOKMARKS',async()=>[await bookmark(sourceId),await bookmark(targetId)]);
 const source=await check('SOURCE_ROWS',()=>snapshot(sourceId)),target=await check('TARGET_ROWS',async()=>{const x=await snapshot(targetId);compare(source.rows,x.rows);return x});
 await check('REGISTRATION',async()=>need(source.registrationVerified===true&&target.registrationVerified===true,'SQL'));
 const stable=async()=>{need(await bookmark(sourceId)===bookmarks[0]&&await bookmark(targetId)===bookmarks[1],'DB_CHANGED')};
 await check('STABILITY',stable);
 const prior=await check('PRIOR_RECHECK',async()=>{const x=await observe();
  // Compare the actual ordered immutable inventory and deployment history,
  // as in the existing ordinary verifier, not incidental envelope messages.
  need(eq(x.versions.result,before.versions.result)&&eq(x.deployments.result.deployments,before.deployments.result.deployments),'PRIOR_CHANGED');return x});
 // Exact active V8 bytes, binding/settings/secrets, preserved PDF digest.
 const candidate=await check('CANDIDATE',()=>prepareApacVersionCandidate({input,before:prior,pack}));
 quota=await check('QUOTA',measure);await check('AUTH',()=>auth.check());
 const pre=await check('RATE',async()=>{const sample=(await fresh()).sample;requireFresh(sample,tick());verifyReleaseUploadQuota(quota,tick());need(calls+32<=120,'READBACK_BUDGET');readRate.before();return sample});
 armed=candidate;report('UPLOAD_INTENT',{appRevision:apacVersionPins.revision,packageDigest:candidate.packageDigest,assetDigest:candidate.assetDigest,sourceVersionHash:candidate.sourceVersionHash,sourceDeploymentHash:candidate.sourceDeploymentHash,rows:60});
 let response,ack;
 try{
  response=await transport(prefix+sp+'/versions?bindings_inherit=strict',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token},body:candidate.form,signal:AbortSignal.timeout(60000)});
  ack=await response.json();
 }catch{fail('UPLOAD_RESULT_UNKNOWN_NO_RETRY')}finally{armed=null}
 need(ack?.success===true&&(ack.errors==null||empty(ack.errors))&&uuid(ack.result?.id)&&ack.result.number===9,'UPLOAD_ACK_UNKNOWN_NO_RETRY');
 report('UPLOAD_ACK_NOT_FINAL',{number:9,versionHash:versionHash(ack.result.id)});
 recordMutationRate(response,pre,readRate,report);
 let rateAfterVerified=true;
 try{confirmBracket(pre,(await fresh()).sample,report)}catch(e){
  if(!(e instanceof ApacFailure)||e.message!=='PROD_APAC_VERSION_RATE_HEADER_MISSING')throw e;
  rateAfterVerified=false;report('POST_RATE_UNMEASURED',{readbackOnly:true,retryAllowed:false});
 }
 const result=await check('READBACK',async()=>{const after=await observe(ack.result.id);
  return verifyInitialReleaseVersionCreated({candidate,versions:after.versions,deployments:after.deployments,version:after.created,bindings:after.createdBindings,activeVersion:after.activeVersion,latestSecrets:after.secrets,now:tick()})});
 await check('FINAL',async()=>{await stable();await auth.check();await measure()});
 report('RESULT',{...result,appRevision:apacVersionPins.revision,builtAt,dbParityVerified:true,oldUnchanged:true,closureVerified:true,registrationPreserved:true,rowsRead,rowsWritten:0,apiCalls:calls,rateBeforeVerified:true,rateAfterVerified,readRateMissing:readRate.summary().missing,workerQuotaState:quota.worker.state,accountQuotaVerified:quota.accountQuotaVerified,versionUploads:1,deploymentPosts:0,lineCalls:0,retryAllowed:false});
}
async function main(){
 const env=process.env;need(/^\S{20,500}$/.test(env.GITHUB_TOKEN||'')&&env.GITHUB_EVENT_PATH&&fs.statSync(env.GITHUB_EVENT_PATH).size<=1048576,'EVENT');
 const get=async p=>{need(/^\/(?:issues\/comments|actions\/runs)\/[1-9]\d{0,19}$/.test(p),'GITHUB_SCOPE');const r=await fetch('https://api.github.com/repos/'+repo+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});need(r.ok&&!r.redirected&&r.headers.get('retry-after')==null&&r.headers.get('x-ratelimit-remaining')!=='0','GITHUB');return r.json()};
 const proveMain=createMainProof(execFileSync),auth=await authorize({env,event:JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8')),get,proveMain});
 await execute({env,auth,proveMain,report:(name,data)=>console.log('PROD_APAC_VERSION_'+name+' '+JSON.stringify(data))});
}
module.exports={permitFor,authorize,assertSource,buildPinnedPack,stage,createParityRead,createFreshRateRead,recordMutationRate};
if(require.main===module)main().catch(e=>{console.error(e instanceof ApacFailure?e.message:'PROD_APAC_VERSION_STOP_NO_RETRY');process.exitCode=1});
