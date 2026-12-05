'use strict';
// GEN136: exact static headers proof after GEN134 code and GEN135 classification.
// Read-only; never re-fetch content/v2, upload, invoke a Worker, or query D1/GAS.
// Require exact pinned code and static header bytes, not merely a recognized name.
const fs=require('node:fs'),crypto=require('node:crypto');
const {spec}=require('./app-native-production-target.cjs');
const {createClient,targetHash,versionHash}=require('./app-native-production-version-reset.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {createMainProof,createReadOnlyFetch}=require('./app-native-production-initialization-inspect.cjs');
const {collectQuota,verifyCombinedQuota}=require('./app-native-production-initialization-preflight.cjs');
const {makePlan}=require('./app-native-production-last-access-schema.cjs');
const {complete}=require('./app-native-production-upload-diagnostic.cjs');
const {rateSample,requireFresh}=require('./app-native-production-registration-evidence.cjs');
const {deploymentCommitment}=require('./app-native-production-initialization-package.cjs');
const {priorSuffix,versionChecks,packageDigest,packageBytes,assetDigest}=require('./app-native-production-normal-readback.cjs');
const {moduleName}=require('./app-native-production-normal-package.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',owner=repo.split('/')[0],ownerId=357278270,repositoryId=1459765623;
const workflow='.github/workflows/app-native-production-normal-code-proof.yml',approvalRecord=7439382763,priorRun=47558716626,priorRevision='1ea77dd1c5ad3eb5a47c4cf79ec16d0f2528ca8c',failureRecord=7443875878;
const expectedVersionHash='9d715f5b892ed3710b7e91ccec886593998d147b52b7a4796d2db12370e75448',expectedDeploymentHash='29204c5e1c1d29eced69fa5217e533d5d110386b546fe6616946f3f69fbb8e04';
const fail=c=>{throw Error('PRODUCTION_NORMAL_CODE_PROOF_NO_GO_'+c)},pos=n=>Number.isSafeInteger(n)&&n>0,empty=a=>Array.isArray(a)&&a.length===0;
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const mime=s=>typeof s==='string'?s.split(';')[0].trim().toLowerCase():'';
const jsMime=s=>['application/javascript+module','text/javascript+module','application/javascript','text/javascript'].includes(mime(s));
const maxBody=32*1024*1024;
async function boundedBody(r){
 const size=r.headers.get('content-length');
 if(size!==null&&(!/^\d+$/.test(size)||Number(size)>maxBody))fail('CONTENT_SIZE');
 if(!r.body)fail('CONTENT_BODY');
 const reader=r.body.getReader(),parts=[];let n=0;
 try{for(;;){const v=await reader.read();if(v.done)break;n+=v.value.byteLength;if(n>maxBody){await reader.cancel();fail('CONTENT_SIZE')}parts.push(Buffer.from(v.value));}}finally{reader.releaseLock()}
 return Buffer.concat(parts,n);
}
// GET content/v2 may return raw JavaScript or a multipart module set.
// Require exact bytes and, for multipart, the exact sole module name;
// never select one matching part while ignoring additional executable parts.
// No raw response, code, unknown file names, or secrets leave memory.
async function contentProof(r,expected={name:moduleName,bytes:packageBytes,digest:packageDigest}){
 if(r?.status!==200||r.redirected!==false)fail('CONTENT_HTTP');
 const type=r.headers.get('content-type'),bytes=await boundedBody(r);
 let body=bytes,form='raw',count=1;
 if(mime(type)==='multipart/form-data'){
  form='multipart';let f;try{f=await new Response(bytes,{headers:{'content-type':type}}).formData()}catch{fail('CONTENT_MULTIPART')}
  const a=[...f.entries()];count=a.length;
  if(count!==1)return {format:form,parts:count,exactModule:false,byteCount:null,digestMatches:false};
  const [name,file]=a[0];
  if(name!==expected.name||typeof file==='string'||file.name!==expected.name||!jsMime(file.type))return {format:form,parts:count,exactModule:false,byteCount:null,digestMatches:false};
  body=Buffer.from(await file.arrayBuffer());
 }else if(!jsMime(type))return {format:'unrecognized',parts:null,exactModule:false,byteCount:null,digestMatches:false};
 return {format:form,parts:count,exactModule:true,byteCount:body.length,digestMatches:body.length===expected.bytes&&hash(body)===expected.digest};
}
function betaObservation(v){
 const m=v?.modules;
 const named=Array.isArray(m)?m.filter(x=>x?.name===moduleName):[];
 const candidate=named.length===1?named[0]:null;
 let digest='missing';
 if(typeof candidate?.content_base64==='string'){
  const raw=candidate.content_base64;
  if(raw.length===Math.ceil(packageBytes/3)*4){const b=Buffer.from(raw,'base64');digest=b.length===packageBytes&&b.toString('base64')===raw&&hash(b)===packageDigest?'match':'mismatch';}else digest='mismatch';
 }
 return {moduleCount:Array.isArray(m)?m.length:null,mainCount:named.length,mainType:candidate?jsMime(candidate.content_type)?'match':'mismatch':'missing',mainDigest:digest,
 // Explicit extra modules are not assumed harmless. A content-only proof
 // can establish the uploaded bytes, but extra beta modules need review.
 extraCount:Array.isArray(m)?m.length-named.length:null};
}
// Only fixed categories and booleans are emitted. Never print unknown module
// names, module bodies, hashes of unknown content, secrets, or JSON values.
// A recognizable category is evidence for review, NOT authorization.
function extraModuleObservation(v){
 const modules=Array.isArray(v?.modules)?v.modules:null;
 if(!modules)return {count:null,items:[]};
 const extras=modules.filter(m=>m?.name!==moduleName);
 if(extras.length!==1)return {count:extras.length,items:[]};
 const m=extras[0],n=m?.name;
 const nameKind=n==='_headers'?'headers':n==='_redirects'?'redirects':n==='metadata'||n==='metadata.json'?'upload-metadata':n===moduleName+'.map'?'main-source-map':n==='__STATIC_CONTENT_MANIFEST'?'static-content-manifest':n==='__STATIC_ASSETS_MANIFEST'?'static-assets-manifest':n==='__STATIC_ASSETS_CONFIG'?'static-assets-config':'unknown';
 const mt=mime(m?.content_type),typeKind=jsMime(mt)?'javascript':mt==='text/plain'?'text':mt==='application/json'?'json':mt==='application/source-map'||mt==='application/sourcemap'?'source-map':mt==='application/wasm'?'wasm':mt==='application/octet-stream'?'binary':mt?'other':'missing';
 const raw=m?.content_base64;
 let bytes=null,base64Valid=false,empty=null,metadataMatches=false,sourceMapShape=false,assetManifestMatches=false;
 if(typeof raw==='string'&&raw.length<=Math.ceil(maxBody/3)*4&&raw.length%4===0&&/^[A-Za-z0-9+/]*={0,2}$/.test(raw)){
  const b=Buffer.from(raw,'base64');
  if(b.length<=maxBody&&b.toString('base64')===raw){
   bytes=b.length;base64Valid=true;empty=b.length===0;
   if(b.length<=1024*1024&&(typeKind==='json'||typeKind==='text'||typeKind==='source-map')){
    let j;try{j=JSON.parse(b.toString('utf8'))}catch{}
    if(j&&typeof j==='object'&&!Array.isArray(j)){
     if(nameKind==='upload-metadata'){
      const c=j.assets?.config;
      metadataMatches=j.main_module===moduleName&&j.compatibility_date==='2026-11-24'&&Array.isArray(j.compatibility_flags)&&j.compatibility_flags.length===0&&j.observability?.enabled===false&&j.logpush===false&&j.cache_options?.enabled===false&&Array.isArray(j.bindings)&&j.annotations?.['workers/tag']===v.annotations?.['workers/tag']&&typeof v.annotations?.['workers/tag']==='string'&&!!c&&(c.run_worker_first===true||JSON.stringify(c.run_worker_first)==='["/*"]')&&c.html_handling==='none'&&c.not_found_handling==='none'&&(c.base_path===undefined||c.base_path==='/');
     }
     sourceMapShape=nameKind==='main-source-map'&&j.version===3&&Array.isArray(j.sources)&&typeof j.mappings==='string';
     const entries=Object.entries(j);
     if(entries.length>=100&&entries.length<=1000&&entries.every(([p,e])=>p.startsWith('/d1-app/')&&e&&typeof e==='object'&&!Array.isArray(e)&&Object.keys(e).length===3&&/^[a-f0-9]{32}$/.test(e.hash||'')&&Number.isSafeInteger(e.size)&&e.size>0&&typeof e.type==='string')){
      const canonical=entries.map(([p,e])=>[p,{hash:e.hash,size:e.size,type:e.type}]).sort();
      assetManifestMatches=hash(JSON.stringify(canonical))===assetDigest;
     }
    }
   }
  }
 }
 return {count:1,items:[{nameKind,typeKind,base64Valid,bytes,empty,metadataMatches,sourceMapShape,assetManifestMatches}]};
}
// Exact approved PDF static headers, pinned to the original deployment revision
// ca139eefffd46684d16ec16eea7ea3161577e142 (native-receipt-pdf-assets.cjs).
// No normalization, partial matching, or other extra modules.
const expectedStaticHeaders="/d1-app/receipt-pdf-6.5.438/*\n  Cache-Control: public, max-age=31536000, immutable\n  X-Content-Type-Options: nosniff\n  Cross-Origin-Resource-Policy: same-origin\n  Referrer-Policy: no-referrer\n  Content-Security-Policy: default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'self'\n";
function exactStaticHeaders(v,beta){
 if(beta?.moduleCount!==2||beta.mainCount!==1||beta.mainType!=='match'||beta.mainDigest!=='match'||beta.extraCount!==1||!Array.isArray(v?.modules)||v.modules.length!==2)return false;
 const extra=v.modules.filter(m=>m?.name!==moduleName);
 if(extra.length!==1)return false;
 const m=extra[0],expected=Buffer.from(expectedStaticHeaders,'utf8');
 return expected.length===315&&m?.name==='_headers'&&m.content_type==='text/plain'&&typeof m.content_base64==='string'&&m.content_base64===expected.toString('base64');
}
function reconcileCode(beta,content){
 return content.exactModule===true&&content.digestMatches===true&&beta.mainCount<=1&&beta.mainType!=='mismatch'&&beta.mainDigest!=='mismatch'&&(beta.extraCount===null||beta.extraCount===0);
}
async function authorization({env,event,proveMain,fetcher=fetch,clock=Date.now}={}){
 const rev=env.GITHUB_SHA,runId=Number(env.GITHUB_RUN_ID),runNumber=Number(env.GITHUB_RUN_NUMBER),id=Number(event?.inputs?.permit_record);
 if(env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repositoryId)||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='diagnose'||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_ACTOR!==owner||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==rev||!/^[a-f0-9]{40}$/.test(rev||'')||event?.repository?.id!==repositoryId||event.sender?.id!==ownerId||event.sender.login!==owner||event.inputs.expected_sha!==rev||!['main','refs/heads/main'].includes(event.ref)||!pos(id)||!pos(runId)||!pos(runNumber)||env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true'||env.ZS_APP_PROD_ZONE_SCOPE_CONFIRMED!=='true'||!/^\S{20,500}$/.test(env.GITHUB_TOKEN||''))fail('AUTHORIZATION');
 let original,at=null,deadline=null;
 const get=async p=>{const r=await fetcher('https://api.github.com/repos/'+repo+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});if(r?.ok!==true||r.redirected!==false)fail('GITHUB_READ');return r.json()};
 const ownerComment=(c,n)=>c?.id===n&&c.issue_url==='https://api.github.com/repos/'+repo+'/issues/517'&&c.author_association==='OWNER'&&c.user?.id===ownerId&&c.user.login===owner&&c.user.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&typeof c.body==='string';
 const authorize=async()=>{
  at=null;if(await proveMain(rev)!==true)fail('MAIN_CHANGED');
  const a=await get('/issues/comments/'+approvalRecord),e=await get('/issues/comments/'+failureRecord),c=await get('/issues/comments/'+id),p=await get('/actions/runs/'+priorRun),r=await get('/actions/runs/'+runId),w=await get('/actions/workflows/app-native-production-normal-code-proof.yml');
  if(!ownerComment(a,approvalRecord)||!a.body.includes('GEN129の通常稼働版の開発・検証・品質改善・成果保存、および安全条件成立後の本番非公開配備を承認します。')||!ownerComment(e,failureRecord)||!e.body.includes('state=normal-extra-module-diagnosed')||!e.body.includes('nameKind=headers/typeKind=text/base64Valid=true/bytes315/empty=false')||!e.body.includes('priorContentDigestMatched=true')||!e.body.includes('extraCount1')||!e.body.includes(expectedVersionHash)||!e.body.includes(expectedDeploymentHash)||!ownerComment(c,id)||c.body.length>2048)fail('APPROVAL');
  if(p?.id!==priorRun||p.workflow_id!==442294144||p.run_number!==4||p.run_attempt!==1||p.head_sha!==priorRevision||p.head_branch!=='main'||p.event!=='workflow_dispatch'||p.status!=='completed'||p.conclusion!=='success'||p.actor?.id!==ownerId||p.repository?.id!==repositoryId)fail('PRIOR_RUN');
  // PR checks share the workflow run counter. The immutable owner permit
  // pins the single next manual run; a PR's ordinal is not an authorization.
  if(!pos(w?.id)||w.path!==workflow||w.state!=='active'||r?.id!==runId||r.workflow_id!==w.id||r.run_number!==runNumber||r.run_attempt!==1||r.head_sha!==rev||r.head_branch!=='main'||r.event!=='workflow_dispatch'||![workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path)||r.status!=='in_progress'||r.conclusion!==null||r.actor?.id!==ownerId||r.repository?.id!==repositoryId||r.head_repository?.id!==repositoryId)fail('RUN');
  let permit;try{permit=JSON.parse(c.body)}catch{fail('PERMIT')}
  const expected={kind:'zs-prod-normal-static-headers-permit-v1',approvalRecord,priorRun,failureRecord,packageDigest,expectedVersionHash,expectedDeploymentHash,revision:rev,workflowId:w.id,runNumber,targetHash,validUntil:permit?.validUntil};
  const until=Date.parse(permit?.validUntil),created=Date.parse(c.created_at),now=clock(),approved=Date.parse(a.created_at);
  if(!permit||Object.keys(permit).length!==Object.keys(expected).length||Object.keys(expected).some(k=>permit[k]!==expected[k])||!Number.isFinite(until)||new Date(until).toISOString()!==permit.validUntil||!Number.isFinite(created)||!Number.isFinite(approved)||!Number.isFinite(Date.parse(e.created_at))||Date.parse(e.created_at)<Date.parse(p.updated_at)||created<Date.parse(e.created_at)||created<approved||created>now||until<=now||until-created>86400000||original!==undefined&&original!==c.body)fail('PERMIT');
  original=c.body;if(await proveMain(rev)!==true||clock()>=until)fail('MAIN_CHANGED');
  at=clock();deadline=until;return true;
 };
 authorize.assertLocal=()=>{const n=clock();if(!Number.isFinite(at)||n<at||n-at>15000||n>=deadline)fail('LOCAL_PROOF');return true};
 return authorize;
}


async function run({env,authorize,fetcher=fetch,clock=Date.now,report=()=>{}}={}){
 const account=env?.ZS_APP_PROD_ACCOUNT_ID,token=env?.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken=env?.ZS_APP_PROD_ZONE_READ_TOKEN,analytics=env?.ZS_APP_PROD_ANALYTICS_TOKEN;
 if(!/^[a-f0-9]{32}$/.test(account||'')||account==='5817f07a73dbb56011012074ce1b11c5'||![token,zoneToken,analytics].every(x=>/^\S{20,500}$/.test(x||''))||typeof authorize!=='function'||typeof authorize.assertLocal!=='function'||await authorize()!==true||env.GITHUB_SHA!==env.ZS_APP_PROD_EXPECTED_SHA)fail('CONFIG');
 const api='https://api.cloudflare.com/client/v4/',prefix=api+'accounts/'+account+'/',workerList=prefix+'workers/workers?page=1&per_page=100',sp='workers/scripts/'+spec.worker,contentUrl=prefix+sp+'/content/v2',zone=api+'zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal';
 const started=clock(),day=new Date(started).toISOString().slice(0,10);
 const window=()=>{const n=clock();if(!Number.isFinite(n)||n<started||n-started>300000||new Date(n).toISOString().slice(0,10)!==day)fail('WINDOW');return n};
 let calls=0,rate=null,bracket=false,analyticsCount=0,moduleRead=false;
 const take=()=>{window();if(++calls>60)fail('HTTP_BUDGET')};
 const readScope=async(url,o)=>{
  if(o?.redirect!=='manual')fail('HTTP_SCOPE');take();
  if(o.method==='GET'&&o.body===undefined&&url!==contentUrl&&(url.startsWith(prefix)||url===zone)){
   if(url.includes('?include=modules')){if(moduleRead)fail('MODULE_REPEAT');moduleRead=true;}
   const r=await fetcher(url,o);
   if(r?.headers?.get('retry-after')!=null)fail('REST_RETRY_AFTER');
   if(bracket&&url===workerList&&o.headers?.authorization==='Bearer '+token){if(r?.ok!==true||r.redirected!==false)fail('REST_READ');rate=rateSample(r.headers,window())}
   return r;
  }
  if(o.method==='POST'&&url===api+'graphql'&&o.headers?.authorization==='Bearer '+analytics&&!moduleRead&&++analyticsCount<=2)return fetcher(url,o);
  fail('HTTP_SCOPE');
 };
 const get=createClient({account,token,zoneToken,closureReadOnly:true,fetcher:readScope,clock,report:n=>{if(/^REST_[A-Z0-9_]+$/.test(n))report(n,{})}});
 const w=complete(await get({path:'workers/workers?page=1&per_page=100'}),1)[0],d=complete(await get({path:'d1/database?page=1&per_page=100'}),1)[0];
 if(w?.name!==spec.worker||d?.name!==spec.database||targetCommitment({accountId:account,workerId:w.id,databaseId:d.uuid})!==targetHash)fail('TARGET');
 const wp='workers/workers/'+w.id;
 const closed=x=>x?.id===w.id&&x.name===spec.worker&&x.subdomain?.enabled===false&&x.subdomain?.previews_enabled===false&&Number.isFinite(Date.parse(x.deployed_on));
 const readInv=async()=>{
  const inv=priorSuffix(await get({path:wp+'/versions?page=1&per_page=100'}),await get({path:sp+'/deployments?page=1&per_page=100'}),clock);
  if(versionHash(inv.id)!==expectedVersionHash||deploymentCommitment(inv.deploymentId)!==expectedDeploymentHash)fail('PIN_CHANGED');
  return inv;
 };
 const verifyClosed=async()=>{
  const v=(await get({path:wp})).result,s=(await get({path:sp+'/subdomain'})).result;
  if(!closed(v)||v.observability?.enabled!==false||v.logpush!==false||s?.enabled!==false||s?.previews_enabled!==false||!empty((await get({path:'workers/domains?service='+encodeURIComponent(spec.worker)})).result)||!empty((await get({path:sp+'/schedules'})).result?.schedules))fail('CLOSURE');
 };
 await verifyClosed();const inv=await readInv();
 // Reuse the confirmed quota query contract, no D1 SELECT or GAS calls.
 // Establish fresh quota and REST evidence before the only module read.
 const plan=makePlan(env.ZS_APP_PROD_OWNER_LINE_USER_ID);
 if(plan.digest!=='cb472a252a1b758f071ff0d49c6f414688f3d9fdcab9a1c8c026e4c49bad47d7')fail('SCHEMA_PLAN');
 const quota=await collectQuota({account,token:analytics,fetcher:createReadOnlyFetch(account,readScope,plan.original).read,clock});
 report('QUOTA_VERIFIED',{day,rowsRead:quota.d1.rowsRead,rowsWritten:quota.d1.rowsWritten,workerRequests:quota.worker.requests});
 const fresh=async()=>{rate=null;bracket=true;try{if(!closed(complete(await get({path:'workers/workers?page=1&per_page=100'}),1)[0]))fail('CLOSURE');requireFresh(rate,window());return rate}finally{bracket=false}};
 await authorize();verifyCombinedQuota(quota,window());const pre=await fresh();requireFresh(pre,window());authorize.assertLocal();
 const v=(await get({path:wp+'/versions/'+inv.id+'?include=modules'})).result;
 if(!moduleRead)fail('MODULE_SCOPE');
 const meta=versionChecks(v,inv.id);for(const [k,x] of Object.entries(meta))if(!['moduleCount','moduleName','moduleType','codeDigest'].includes(k)&&x!=='match')fail('VERSION_METADATA');
 const beta=betaObservation(v);
 if(beta.moduleCount!==2||beta.mainCount!==1||beta.mainType!=='match'||beta.mainDigest!=='match'||beta.extraCount!==1)fail('MODULE_WITNESS_CHANGED');
 const extra=extraModuleObservation(v);report('BETA_EXTRA_MODULE_CLASSIFICATION',extra);
 const headersExactMatch=exactStaticHeaders(v,beta);report('STATIC_HEADERS_EXACT_PROOF',{headersExactMatch,expectedBytes:315});
 if((await fresh()).name!==pre.name)fail('REST_RATE');
 const after=await readInv();if(JSON.stringify(after)!==JSON.stringify(inv))fail('PIN_CHANGED');await verifyClosed();
 await authorize();verifyCombinedQuota(quota,window());
 // The existing main/deployment fence, prior content/v2 proof and current
 // matching main digest plus exact sole static headers establish code proof.
 // This never grants publication, deployment or release authority.
 return {state:headersExactMatch?'normal-closed-code-verified':'normal-code-needs-review',priorRun,targetHash,versionHash:expectedVersionHash,deploymentHash:expectedDeploymentHash,packageDigest,assetDigest,activeVersion:5,beta,extra,priorContentDigestMatched:true,headersExactMatch,codeVerified:headersExactMatch,rowsRead:0,rowsWritten:0,apiCalls:calls,publicEnabled:false,previewEnabled:false,publicationAllowed:false,deploymentAllowed:false,releaseAllowed:false};
}
async function main(){
 const env=process.env,{execFileSync}=require('node:child_process');
 if(!env.GITHUB_EVENT_PATH||fs.statSync(env.GITHUB_EVENT_PATH).size>1048576)fail('EVENT');
 const event=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8')),authorize=await authorization({env,event,proveMain:createMainProof(execFileSync)});
 const result=await run({env,authorize,report:(n,d)=>console.log('PRODUCTION_NORMAL_CODE_PROOF_PHASE '+n+' '+JSON.stringify(d))});
 console.log('PRODUCTION_NORMAL_CODE_PROOF_RESULT '+JSON.stringify(result));
}
if(require.main===module)main().catch(e=>{console.error(/^(?:PRODUCTION_[A-Z_]+_NO_GO_|ZS_APP_STAGE_QUOTA_PREFLIGHT_)[A-Z_]+$/.test(e?.message||'')?e.message:'PRODUCTION_NORMAL_CODE_PROOF_NO_GO_UNKNOWN');process.exitCode=1});
module.exports={contentProof,betaObservation,extraModuleObservation,exactStaticHeaders,reconcileCode,authorization,run,expectedVersionHash,expectedDeploymentHash};
