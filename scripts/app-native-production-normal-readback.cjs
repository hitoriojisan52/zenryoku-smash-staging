'use strict';
// GEN133: reconcile the acknowledged GEN132 PUT. No Worker upload, assets
// session, route change, secret change, business request, or database write.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {spec}=require('./app-native-production-target.cjs');
const {createClient,targetHash,versionHash}=require('./app-native-production-version-reset.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {createMainProof,createReadOnlyFetch}=require('./app-native-production-initialization-inspect.cjs');
const {collectQuota,verifyCombinedQuota}=require('./app-native-production-initialization-preflight.cjs');
const {inventoryState,closedContent}=require('./app-native-production-closure-diagnostic.cjs');
const {verifyInventoryTransition,verifyBindings,priorSecrets}=require('./app-native-production-normal-deployment.cjs');
const {bindingPlan,moduleName,pdfConfig,expectedRetained}=require('./app-native-production-normal-package.cjs');
const {complete}=require('./app-native-production-upload-diagnostic.cjs');
const {supplyVersionInputs}=require('./app-native-production-metadata.cjs');
const {makePlan,verifyBatch}=require('./app-native-production-last-access-schema.cjs');
const {rateSample,requireFresh}=require('./app-native-production-registration-evidence.cjs');
const {deploymentCommitment}=require('./app-native-production-initialization-package.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',owner=repo.split('/')[0],ownerId=357278270,repositoryId=1459765623;
const workflow='.github/workflows/app-native-production-normal-readback.yml',approvalRecord=7439382763,priorRun=47555261014,priorRevision='ca139eefffd46684d16ec16eea7ea3161577e142',failureRecord=7443395665;
const packageDigest='de4a09690e3587a6859f9f5ae7df11e6d1edf6e872a57b8a0b4f6d46411b6cfc',assetDigest='4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99',packageBytes=7520515;
const notBefore=Date.parse('2026-12-05T18:44:05.436Z'),notAfter=Date.parse('2026-12-05T18:44:12Z');
const hash=v=>crypto.createHash('sha256').update(v).digest('hex'),expectedTag='zs-normal-closed-'+hash(packageDigest+'\n'+assetDigest).slice(0,40);
const fail=c=>{throw Error('PRODUCTION_NORMAL_READBACK_NO_GO_'+c)};
const pos=n=>Number.isSafeInteger(n)&&n>0,empty=a=>Array.isArray(a)&&a.length===0;
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const state=(v,ok)=>v===undefined?'missing':ok?'match':'mismatch';
function versionChecks(v,id){
 const m=v?.modules,mod=Array.isArray(m)&&m.length===1?m[0]:undefined,raw=mod?.content_base64;
 let code=false;
 if(typeof raw==='string'&&raw.length===Math.ceil(packageBytes/3)*4){
  const buf=Buffer.from(raw,'base64');code=buf.length===packageBytes&&buf.toString('base64')===raw&&hash(buf)===packageDigest;
 }
 const at=Date.parse(v?.created_on),cfg=v?.assets?.config;
 return {
  id:state(v?.id,uuid(id)&&v.id===id),number:state(v?.number,v?.number===5),urls:state(v?.urls,empty(v?.urls)),
  created:state(v?.created_on,Number.isFinite(at)&&at>=notBefore&&at<=notAfter),
  main:state(v?.main_module,v?.main_module===moduleName),compatibility:state(v?.compatibility_date,v?.compatibility_date==='2026-11-24'),
  flags:v?.compatibility_flags===undefined||empty(v.compatibility_flags)?'match':'mismatch',
  cache:state(v?.cache_options,v?.cache_options?.enabled===false),
  annotation:state(v?.annotations,v?.annotations?.['workers/tag']===expectedTag),
  moduleCount:state(m,Array.isArray(m)&&m.length===1),
  moduleName:state(mod?.name,mod?.name===moduleName),moduleType:state(mod?.content_type,mod?.content_type==='application/javascript+module'),
  codeDigest:state(raw,code),
  assetConfig:state(v?.assets,obj(cfg)),
  workerFirst:state(cfg?.run_worker_first,cfg?.run_worker_first===true||same(cfg?.run_worker_first,['/*'])),
  html:state(cfg?.html_handling,cfg?.html_handling==='none'),notFound:state(cfg?.not_found_handling,cfg?.not_found_handling==='none'),
  basePath:cfg?.base_path===undefined||cfg.base_path==='/'?'match':'mismatch'
 };
}
// Preserve all GEN132 checks. No omission of an expected setting is treated
// as success. Alternative API observations diagnose omission, never silently
// replace a conflicting beta field.
function supplementalChecks(alt,id){
 return {id:state(alt?.id,alt?.id===id),number:state(alt?.number,alt?.number===5),
  bindings:Array.isArray(alt?.resources?.bindings)?'present':alt?.resources?.bindings===undefined?'missing':'invalid',
  compatibility:state(alt?.resources?.script_runtime?.compatibility_date,alt?.resources?.script_runtime?.compatibility_date==='2026-11-24'),
  cache:state(alt?.resources?.script_runtime?.cache_options,alt?.resources?.script_runtime?.cache_options?.enabled===false),
  metadata:obj(alt?.metadata)?'present':'missing'};
}
const allMatch=c=>Object.values(c).every(v=>v==='match');
function checkBindings(input,versionBindings,settings,secrets){
 // Pure bindingPlan; secret values are neither read nor recomputed from real
 // credentials. The two fixture inputs are discarded after extracting names.
 const plan=bindingPlan({...input,revision:priorRevision},{seed:'s'.repeat(64),lineSecret:'l'.repeat(32),lastAccessSchemaVerified:true});
 const expected=plan.bindings.map(b=>b.type==='secret_text'?{name:b.name,type:b.type}:b).concat(expectedRetained.map(name=>({name,type:'secret_text'}))).sort((a,b)=>a.name.localeCompare(b.name));
 const check=b=>{try{verifyBindings({expected},b,secrets);return 'match'}catch{return b===undefined?'missing':'mismatch'}};
 return {versionBindings:check(versionBindings),settingsBindings:check(settings?.bindings),settingsCompatibility:state(settings?.compatibility_date,settings?.compatibility_date==='2026-11-24')};
}
function priorSuffix(v,d,clock){
 // Original before/after transition was validated in run4. Here verify the
 // complete present inventory and exact pinned older suffix independently.
 const a=v?.result,ds=d?.result?.deployments;
 if(!Array.isArray(a)||a.length!==4||!Array.isArray(ds)||ds.length!==3)fail('INVENTORY');
 const current=a.find(x=>x.number===5),old=a.filter(x=>x.number!==5),oldDs=ds.slice(1);
 if(!uuid(current?.id)||old.length!==3)fail('INVENTORY');
 const prev={...v,result:old,result_info:{...v.result_info,page:1,count:3,total_count:3,total_pages:1}};
 const prevD={...d,result:{deployments:oldDs},...(d.result_info===undefined?{}:{result_info:{...d.result_info,page:1,count:2,total_count:2,total_pages:1}})};
 const inv=inventoryState(prev,prevD,clock);
 verifyInventoryTransition({beforeVersions:prev,beforeDeployments:prevD,afterVersions:v,afterDeployments:d,priorId:inv.fresh,newId:current.id,notBefore,now:notAfter});
 return {id:current.id,priorId:inv.fresh,deploymentId:ds[0].id,versionCount:a.length,deploymentCount:ds.length};
}
async function authorization({env,event,proveMain,fetcher=fetch,clock=Date.now}={}){
 const rev=env.GITHUB_SHA,runId=Number(env.GITHUB_RUN_ID),runNumber=Number(env.GITHUB_RUN_NUMBER),id=Number(event?.inputs?.permit_record);
 if(env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repositoryId)||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='diagnose'||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_ACTOR!==owner||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==rev||!/^[a-f0-9]{40}$/.test(rev||'')||event?.repository?.id!==repositoryId||event.sender?.id!==ownerId||event.sender.login!==owner||event.inputs.expected_sha!==rev||!['main','refs/heads/main'].includes(event.ref)||!pos(id)||!pos(runId)||!pos(runNumber)||env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true'||env.ZS_APP_PROD_ZONE_SCOPE_CONFIRMED!=='true'||!/^\S{20,500}$/.test(env.GITHUB_TOKEN||''))fail('AUTHORIZATION');
 let original,at=null,deadline=null;
 const get=async p=>{const r=await fetcher('https://api.github.com/repos/'+repo+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});if(r?.ok!==true||r.redirected!==false)fail('GITHUB_READ');return r.json()};
 const ownerComment=(c,n)=>c?.id===n&&c.issue_url==='https://api.github.com/repos/'+repo+'/issues/517'&&c.author_association==='OWNER'&&c.user?.id===ownerId&&c.user.login===owner&&c.user.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&typeof c.body==='string';
 const authorize=async()=>{
  at=null;if(await proveMain(rev)!==true)fail('MAIN_CHANGED');
  const a=await get('/issues/comments/'+approvalRecord),e=await get('/issues/comments/'+failureRecord),c=await get('/issues/comments/'+id),p=await get('/actions/runs/'+priorRun),r=await get('/actions/runs/'+runId),w=await get('/actions/workflows/app-native-production-normal-readback.yml');
  if(!ownerComment(a,approvalRecord)||!a.body.includes('GEN129の通常稼働版の開発・検証・品質改善・成果保存、および安全条件成立後の本番非公開配備を承認します。')||!ownerComment(e,failureRecord)||!e.body.includes('CLOSED_UPLOAD_ACK_NOT_FINAL HTTP200')||!e.body.includes('PRODUCTION_NORMAL_DEPLOYMENT_NO_GO_VERSION_READBACK')||!ownerComment(c,id)||c.body.length>2048)fail('APPROVAL');
  if(p?.id!==priorRun||p.workflow_id!==442113753||p.run_number!==4||p.run_attempt!==1||p.head_sha!==priorRevision||p.head_branch!=='main'||p.event!=='workflow_dispatch'||p.status!=='completed'||p.conclusion!=='failure'||p.actor?.id!==ownerId||p.repository?.id!==repositoryId)fail('PRIOR_RUN');
  // PR checks share the workflow run counter. The immutable owner permit
  // pins the single next manual run; a PR's ordinal is not an authorization.
  if(!pos(w?.id)||w.path!==workflow||w.state!=='active'||r?.id!==runId||r.workflow_id!==w.id||r.run_number!==runNumber||r.run_attempt!==1||r.head_sha!==rev||r.head_branch!=='main'||r.event!=='workflow_dispatch'||![workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path)||r.status!=='in_progress'||r.conclusion!==null||r.actor?.id!==ownerId||r.repository?.id!==repositoryId||r.head_repository?.id!==repositoryId)fail('RUN');
  let permit;try{permit=JSON.parse(c.body)}catch{fail('PERMIT')}
  const expected={kind:'zs-prod-normal-readback-permit-v1',approvalRecord,priorRun,failureRecord,packageDigest,revision:rev,workflowId:w.id,runNumber,targetHash,validUntil:permit?.validUntil};
  const until=Date.parse(permit?.validUntil),created=Date.parse(c.created_at),now=clock(),approved=Date.parse(a.created_at);
  if(!permit||Object.keys(permit).length!==Object.keys(expected).length||Object.keys(expected).some(k=>permit[k]!==expected[k])||!Number.isFinite(until)||new Date(until).toISOString()!==permit.validUntil||!Number.isFinite(created)||!Number.isFinite(approved)||!Number.isFinite(Date.parse(e.created_at))||Date.parse(e.created_at)<Date.parse(p.updated_at)||created<Date.parse(e.created_at)||created<approved||created>now||until<=now||until-created>86400000||original!==undefined&&original!==c.body)fail('PERMIT');
  original=c.body;if(await proveMain(rev)!==true||clock()>=until)fail('MAIN_CHANGED');
  at=clock();deadline=until;return true;
 };
 authorize.assertLocal=()=>{const n=clock();if(!Number.isFinite(at)||n<at||n-at>15000||n>=deadline)fail('LOCAL_PROOF');return true};
 return authorize;
}

async function run({env,authorize,proveMain,fetcher=fetch,githubFetcher=fetch,clock=Date.now,report=()=>{},root=path.resolve(__dirname,'..')}={}){
 const account=env?.ZS_APP_PROD_ACCOUNT_ID,token=env?.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken=env?.ZS_APP_PROD_ZONE_READ_TOKEN,analytics=env?.ZS_APP_PROD_ANALYTICS_TOKEN;
 if(!/^[a-f0-9]{32}$/.test(account||'')||account==='5817f07a73dbb56011012074ce1b11c5'||![token,zoneToken,analytics].every(x=>/^\S{20,500}$/.test(x||''))||typeof authorize!=='function'||typeof authorize.assertLocal!=='function'||typeof proveMain!=='function'||await authorize()!==true||env.GITHUB_SHA!==env.ZS_APP_PROD_EXPECTED_SHA)fail('CONFIG');
 const api='https://api.cloudflare.com/client/v4/',prefix=api+'accounts/'+account+'/',workerList=prefix+'workers/workers?page=1&per_page=100',zone=api+'zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal',sp='workers/scripts/'+spec.worker;
 const started=clock(),day=new Date(started).toISOString().slice(0,10);
 const window=()=>{const n=clock();if(!Number.isFinite(n)||n<started||n-started>300000||new Date(n).toISOString().slice(0,10)!==day)fail('WINDOW');return n};
 let calls=0,rate=null,bracket=false,analyticsCount=0,sqlSent=false;
 const take=()=>{window();if(++calls>60)fail('HTTP_BUDGET')};
 const readScope=async(url,o)=>{
  if(o?.redirect!=='manual')fail('HTTP_SCOPE');take();
  if(o.method==='GET'&&o.body===undefined&&(url.startsWith(prefix)||url===zone)){
   const r=await fetcher(url,o);
   if(bracket&&url===workerList&&o.headers?.authorization==='Bearer '+token){if(r?.ok!==true||r.redirected!==false)fail('REST_READ');rate=rateSample(r.headers,window())}
   return r;
  }
  if(o.method==='POST'&&url===api+'graphql'&&o.headers?.authorization==='Bearer '+analytics&&!sqlSent&&++analyticsCount<=2)return fetcher(url,o);
  fail('HTTP_SCOPE');
 };
 const get=createClient({account,token,zoneToken,closureReadOnly:true,fetcher:readScope,clock,report:name=>{if(/^REST_[A-Z0-9_]+$/.test(name))report(name,{})}});
 const w=complete(await get({path:'workers/workers?page=1&per_page=100'}),1)[0],db=complete(await get({path:'d1/database?page=1&per_page=100'}),1)[0];
 const target={accountId:account,workerId:w?.id,databaseId:db?.uuid};
 if(w?.name!==spec.worker||!(/^[a-f0-9]{32}$/.test(w.id))||db?.name!==spec.database||!uuid(db.uuid)||targetCommitment(target)!==targetHash)fail('TARGET');
 const wp='workers/workers/'+w.id;
 const closed=x=>x?.id===w.id&&x.name===spec.worker&&x.subdomain?.enabled===false&&x.subdomain?.previews_enabled===false&&Number.isFinite(Date.parse(x.deployed_on));
 const worker=(await get({path:wp})).result,sub=(await get({path:sp+'/subdomain'})).result,brand=(await get({path:'workers/subdomain'})).result;
 if(!closed(worker)||worker.observability?.enabled!==false||worker.logpush!==false||sub?.enabled!==false||sub?.previews_enabled!==false||brand?.subdomain!==spec.subdomain)fail('CLOSURE');
 if(!empty((await get({path:'workers/domains?service='+encodeURIComponent(spec.worker)})).result)||!empty((await get({path:sp+'/schedules'})).result?.schedules))fail('ROUTES');
 const scripts=(await get({path:'workers/scripts'})).result;
 if(!Array.isArray(scripts)||scripts.length!==1||scripts.some(s=>s.id!==spec.worker||s.routes!=null&&!empty(s.routes)))fail('ROUTES');
 complete(await get({path:'zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal',zone:true}),0);
 complete(await get({path:'pages/projects?page=1&per_page=10'}),0);
 report('CLOSURE_VERIFIED',{publicEnabled:false,previewEnabled:false});
 const readInv=async()=>priorSuffix(await get({path:wp+'/versions?page=1&per_page=100'}),await get({path:sp+'/deployments?page=1&per_page=100'}),clock);
 const inv=await readInv();
 if(!closedContent((await get({path:wp+'/versions/'+inv.priorId+'?include=modules'})).result,inv.priorId,clock))fail('PRIOR_CLOSED_CODE');
 report('INVENTORY_VERIFIED',{activeVersion:5,retainedVersions:3,deployments:3,versionHash:versionHash(inv.id),deploymentHash:deploymentCommitment(inv.deploymentId)});
 const v=(await get({path:wp+'/versions/'+inv.id+'?include=modules'})).result;
 const checks=versionChecks(v,inv.id);report('VERSION_FIELDS',checks);
 const alt=(await get({path:sp+'/versions/'+inv.id})).result;
 const supplement=supplementalChecks(alt,inv.id);report('ALTERNATIVE_FIELDS',supplement);
 if(alt?.id!==inv.id||alt.number!==5)fail('ALTERNATIVE_VERSION');
 const versionBindings=v&&!Object.hasOwn(v,'bindings')?alt.resources?.bindings:v?.bindings;
 const settings=(await get({path:sp+'/settings'})).result,secrets=(await get({path:sp+'/secrets'})).result;
 // The exact receipt configuration comes from the same existing metadata
 // adapter. Only existing metadata reads, no receipt execution or upload.
 const metadataFetch=async(url,o)=>{
  const p=url.slice(prefix.length);
  if(o?.method!=='GET'||o.redirect!=='manual'||o.headers?.authorization!=='Bearer '+token||!url.startsWith(prefix)||!['workers/workers?page=1&per_page=100','d1/database?page=1&per_page=100',wp].includes(p))fail('METADATA_SCOPE');
  return {ok:true,redirected:false,json:async()=>get({path:p})};
 };
 const prepared=await supplyVersionInputs({env,read:p=>fs.readFileSync(path.join(root,p),'utf8'),proveMain,verifyPreparation:authorize,fetcher:metadataFetch,githubFetcher,state:'closed-deployed'});
 if(targetCommitment(prepared.expectedTarget)!==targetHash||prepared.privateTarget?.databaseId!==db.uuid||prepared.privateTarget?.revision!==env.GITHUB_SHA||prepared.receiptMetadataVerified!==true||prepared.receiptHistoryVerified!==true||prepared.receiptLiveProbePerformed!==false)fail('METADATA');
 const bindings=checkBindings(prepared.privateTarget,versionBindings,settings,secrets);report('BINDING_FIELDS',bindings);
 // Fixed read-only schema/registration query from successful GEN129 addition.
 // Do not query if quota is missing, stale, above the existing reserve, or
 // any precondition fails. No writes or retries are authorized.
 const plan=makePlan(env.ZS_APP_PROD_OWNER_LINE_USER_ID);
 if(plan.digest!=='cb472a252a1b758f071ff0d49c6f414688f3d9fdcab9a1c8c026e4c49bad47d7')fail('SCHEMA_PLAN');
 const quota=await collectQuota({account,token:analytics,fetcher:createReadOnlyFetch(account,readScope,plan.original).read,clock});
 report('QUOTA_VERIFIED',{day,rowsRead:quota.d1.rowsRead,rowsWritten:quota.d1.rowsWritten,workerRequests:quota.worker.requests});
 const fresh=async()=>{rate=null;bracket=true;try{if(!closed(complete(await get({path:'workers/workers?page=1&per_page=100'}),1)[0]))fail('CLOSURE');requireFresh(rate,window());return rate}finally{bracket=false}};
 await authorize();verifyCombinedQuota(quota,window());const pre=await fresh();requireFresh(pre,window());authorize.assertLocal();
 if(sqlSent)fail('SQL_REPEAT');sqlSent=true;take();
 report('SCHEMA_READ_INTENT',{readOnly:true});
 let rr,b;try{rr=await fetcher(prefix+'d1/database/'+db.uuid+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({batch:plan.batches[2]}),signal:AbortSignal.timeout(20000)});if(rr?.ok!==true||rr.redirected!==false)fail('SQL_HTTP');b=await rr.json()}catch{fail('SQL_RESULT_UNKNOWN_NO_RETRY')}
 const rows=verifyBatch(plan,2,b);
 if(rr.headers?.get('ratelimit')!=null&&rateSample(rr.headers,window()).name!==pre.name)fail('REST_RATE');
 if((await fresh()).name!==pre.name)fail('REST_RATE');
 const after=await readInv(),subAfter=(await get({path:sp+'/subdomain'})).result;
 if(!same(after,inv)||subAfter?.enabled!==false||subAfter?.previews_enabled!==false)fail('POST_CHANGED');
 await authorize();verifyCombinedQuota(quota,window());
 const verified=allMatch(checks)&&allMatch(bindings);
 return {state:verified?'normal-closed-deployment-verified':'normal-readback-needs-review',priorRun,targetHash,revision:priorRevision,packageDigest,assetDigest,versionHash:versionHash(inv.id),deploymentHash:deploymentCommitment(inv.deploymentId),activeVersion:5,retainedVersions:3,publicEnabled:false,previewEnabled:false,registrationPreserved:true,lastAccessSchemaVerified:true,rowsRead:rows.rowsRead,rowsWritten:rows.rowsWritten,apiCalls:calls,versionFields:checks,bindingFields:bindings,publicationAllowed:false,deploymentAllowed:false,releaseAllowed:false};
}
async function main(){
 const env=process.env,{execFileSync}=require('node:child_process');
 if(!env.GITHUB_EVENT_PATH||fs.statSync(env.GITHUB_EVENT_PATH).size>1048576)fail('EVENT');
 const event=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8')),proveMain=createMainProof(execFileSync);
 const v16=require('./app-native-production-1121-readback.cjs');
 if(v16.selected(event)){
  const report=(n,d)=>console.log('PRODUCTION_1121_READBACK_PHASE '+n+' '+JSON.stringify(d));
  const authorize=await v16.authorization({env,event,proveMain});
  const result=await v16.run({env,authorize,report});
  console.log('PRODUCTION_1121_READBACK_RESULT '+JSON.stringify(result));return;
 }
 const inspect=require('./app-native-production-entry-menu-inspect.cjs');
 if(inspect.selected(event)){
  const report=(n,d)=>console.log('PRODUCTION_ENTRY_INSPECT_PHASE '+n+' '+JSON.stringify(d));
  const authorize=await inspect.authorization({env,event,proveMain});
  const result=await inspect.run({env,authorize,report});
  console.log('PRODUCTION_ENTRY_INSPECT_RESULT '+JSON.stringify(result));return;
 }
 const candidate=require('./app-native-production-normal-execution.cjs'),mode=candidate.normalReadbackMode(event);
 const report=(n,d)=>console.log('PRODUCTION_NORMAL_READBACK_PHASE '+n+' '+JSON.stringify(d));
 const [authorizeFor,runFor]=mode==='initial-release'?[candidate.initialReleaseReadbackAuthorization,candidate.runAuthorizedInitialReleaseReadback]:mode==='ordinary'?[candidate.ordinaryReadbackAuthorization,candidate.runAuthorizedOrdinaryReadback]:[authorization,run];
 const authorize=await authorizeFor({env,event,proveMain,report});
 const result=await runFor({env,authorize,proveMain,fetcher:fetch,report});
 console.log('PRODUCTION_NORMAL_READBACK_RESULT '+JSON.stringify(result));
}
// Preserve only established, finite diagnostic codes; never emit raw errors or provider text.
function safeFailureCode(error){
 const m=error?.message||'';
 const v16=/^PRODUCTION_1121_READBACK_NO_GO_(?:APPROVAL|AUTH|AUTH_TERMINAL|CONFIG|ENVIRONMENT|EXCLUSIVE|GITHUB_READ|HTTP|HTTP_SCOPE|HTTP_UNKNOWN_NO_RETRY|MAIN|MODE|OBSERVATION_CHANGED|PERMIT|PRODUCTION|QUOTA_SCOPE|REST_BRACKET|REUSE|RUN|SOURCE|SOURCE_LOG|SOURCE_PERMIT|TARGET|VERSION|WINDOW)$/;
 const deployment=/^PRODUCTION_NORMAL_DEPLOYMENT_NO_GO_ENTRY_1121_(?:BINDINGS|BOUNDARY|DEPLOYMENT_BOUNDARY|READBACK|ROLLBACK_SCOPE)$/;
 return typeof m==='string'&&(/^(?:PRODUCTION_[A-Z_]+_NO_GO_|ZS_APP_STAGE_QUOTA_PREFLIGHT_)[A-Z_]+$/.test(m)||v16.test(m)||deployment.test(m))?m:'PRODUCTION_NORMAL_READBACK_NO_GO_UNKNOWN';
}
if(require.main===module)main().catch(e=>{console.error(safeFailureCode(e));process.exitCode=1});
module.exports={safeFailureCode,versionChecks,supplementalChecks,allMatch,checkBindings,priorSuffix,authorization,run,packageDigest,assetDigest,packageBytes,expectedTag};
