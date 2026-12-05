'use strict';
// GEN6: production-only transport. Not an entrypoint or dispatchable workflow.
// The caller must establish the live target, exact current main and exclusive
// approved execution. Upload leaves workers.dev closed; publication is separate.
const {spec}=require('./app-native-production-target.cjs');
const {closedPackage,nextDeploymentAction,assertInitializationWindow,verifyVersionWitness,verifyActivationWitness,deploymentCommitment,verifyStandardDeploymentWitness}=require('./app-native-production-initialization-package.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {verifyCombinedQuota,verifyOperationQuota,verifyStandardInitialQuota}=require('./app-native-production-initialization-preflight.cjs');
const fail=c=>{throw Error('PRODUCTION_INIT_TRANSPORT_NO_GO_'+c)};
const hex32=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
const sha=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const repo='hitoriojisan52/zenryoku-smash-staging';
const script='/workers/scripts/'+spec.worker;
const isObject=x=>x&&typeof x==='object'&&!Array.isArray(x);
const {isReadOnlyAuthorized}=require('./app-native-production-initialization-auto.cjs');
const {isSchemaOnceAuthorized}=require('./app-native-production-schema-once-auth.cjs');
function validateContext(env,mode,readOnlyAuthorization){
 if(!['inspect','deploy','close','version','activate','publish','standard'].includes(mode)||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REF!=='refs/heads/main'||(env.GITHUB_EVENT_NAME!=='workflow_dispatch'&&!(mode==='inspect'&&(isReadOnlyAuthorized(env,readOnlyAuthorization)||isSchemaOnceAuthorized(env,readOnlyAuthorization))))||env.GITHUB_RUN_ATTEMPT!=='1'||!sha(env.GITHUB_SHA)||env.GITHUB_SHA!==env.ZS_APP_PROD_EXPECTED_SHA)fail('EXACT_MAIN');
 if(env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true'||!hex32(env.ZS_APP_PROD_ACCOUNT_ID)||env.ZS_APP_PROD_ACCOUNT_ID==='5817f07a73dbb56011012074ce1b11c5'||!/^\S{20,500}$/.test(env.ZS_APP_PROD_BOOTSTRAP_TOKEN||''))fail('TARGET_CONFIG');
 return {account:env.ZS_APP_PROD_ACCOUNT_ID,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,revision:env.GITHUB_SHA};
}
function uploadForm(pack){
 if(!isObject(pack?.metadata)||!isObject(pack?.modules)||pack.metadata.main_module!==pack.main||!Object.hasOwn(pack.modules,pack.main)||!Array.isArray(pack.metadata.bindings))fail('PACKAGE');
 if(pack.metadata.keep_bindings!==undefined||pack.metadata.assets!==undefined||pack.metadata.keep_assets!==undefined)fail('PACKAGE_SCOPE');
 const form=new FormData();form.append('metadata',new Blob([JSON.stringify(pack.metadata)],{type:'application/json'}),'metadata.json');
 for(const [name,source] of Object.entries(pack.modules)){
  if(!/^(?:d1-staging\/[A-Za-z0-9_./-]+|production-closed)\.mjs$/.test(name)||name.includes('..')||typeof source!=='string'||!source.length)fail('MODULE');
  // Match Wrangler's upload contract: both part name and filename carry
  // the same complete virtual module path, including nested directories.
  form.append(name,new Blob([source],{type:'application/javascript+module'}),name);
 }
 return form;
}
function verifyBindings(expected,actual,secrets){
 if(!Array.isArray(expected)||!Array.isArray(actual)||!Array.isArray(secrets)||actual.length!==expected.length||new Set(actual.map(b=>b.name)).size!==actual.length)fail('BINDINGS');
 const names=expected.filter(b=>b.type==='secret_text').map(b=>b.name).sort(),observedNames=secrets.map(s=>s.name).sort();
 if(JSON.stringify(names)!==JSON.stringify(observedNames)||secrets.some(s=>s.type!=='secret_text'))fail('SECRETS');
 for(const e of expected){
  const a=actual.find(b=>b.name===e.name);
  if(!a||a.type!==e.type)fail('BINDINGS');
  if(e.type==='plain_text'&&a.text!==e.text||e.type==='d1'&&a.id!==e.id||e.type==='ratelimit'&&(String(a.namespace_id)!==e.namespace_id||a.simple?.limit!==e.simple.limit||a.simple?.period!==e.simple.period)||!['plain_text','d1','ratelimit','secret_text'].includes(e.type))fail('BINDINGS');
 }
 return true;
}
async function verifyContent(response,pack){
 if(!response?.ok||response.redirected)fail('CONTENT');
 const type=response.headers.get('content-type')||'',entries=Object.entries(pack.modules);
 if(entries.length===1&&!type.startsWith('multipart/')){
  if(await response.text()!==entries[0][1])fail('CONTENT');
  return true;
 }
 if(!type.startsWith('multipart/form-data;'))fail('CONTENT_FORMAT');
 let form;try{form=await response.formData()}catch{fail('CONTENT_FORMAT')}
 const parts=[...form.entries()];
 if(parts.length!==entries.length||new Set(parts.map(x=>x[0])).size!==parts.length)fail('CONTENT');
 for(const [name,source] of entries){
  const file=form.get(name);if(typeof file?.text!=='function'||await file.text()!==source)fail('CONTENT');
 }
 return true;
}
// Beta Workers versions returns a paginated array. Cloudflare documents each
// result_info field as optional. Explicit total_count=0, or an empty first and
// only page with a consistent page total, proves the same empty inventory;
// absence of both complete-inventory witnesses is never treated as zero.
// Report only fixed categories, never raw metadata, code, IDs or bindings.
function inspectVersionInventory(v){
 const i=v?.result_info,validInfo=isObject(i),array=Array.isArray(v?.result);
 const field=(k,ok)=>!validInfo||!Object.hasOwn(i,k)?'absent':ok(i[k])?'consistent':'contradictory';
 const state={
  result:array?(v.result.length===0?'empty':'nonempty'):'invalid',
  metadata:validInfo?'object':i===undefined?'absent':'invalid',
  page:field('page',n=>n===1),
  count:field('count',n=>n===0),
  totalCount:field('total_count',n=>n===0),
  totalPages:field('total_pages',n=>n===0||n===1),
  perPage:field('per_page',n=>Number.isSafeInteger(n)&&n>=1&&n<=100)
 };
 let decision='unverified';
 if(v?.success!==true||!array)decision='invalid';
 else if(v.result.length>0)decision='present';
 else if(!validInfo)decision='unverified';
 else if(Object.values(state).includes('contradictory'))decision='contradictory';
 else if(state.totalCount==='consistent'||state.totalPages==='consistent'&&state.page==='consistent')decision='verified-empty';
 return Object.freeze({...state,decision});
}


function verifySingleVersionInventory(v,versionId){
 const i=v?.result_info;
 if(!uuid(versionId)||v?.success!==true||!Array.isArray(v.result)||v.result.length!==1||v.result[0]?.id!==versionId||!isObject(i))fail('VERSION_INVENTORY_AFTER');
 const allowed={page:n=>n===1,count:n=>n===1,total_count:n=>n===1,total_pages:n=>n===1,per_page:n=>Number.isSafeInteger(n)&&n>=1&&n<=100};
 if(Object.entries(allowed).some(([k,ok])=>Object.hasOwn(i,k)&&!ok(i[k]))||!(i.total_count===1||i.total_pages===1&&i.page===1&&i.count===1))fail('VERSION_INVENTORY_AFTER');
 return true;
}


// A recovered initial version must coexist with exactly one known expired
// predecessor. The complete inventory, not API result ordering, selects it.
// Ordinary first-version checks are unchanged.
const versionHash=id=>require('node:crypto').createHash('sha256').update('zs-prod-version-v1\n'+id).digest('hex');
function verifyInitialVersionInventory(v,versionId,predecessorVersionHash){
 if(predecessorVersionHash===undefined)return verifySingleVersionInventory(v,versionId);
 const i=v?.result_info;
 if(!uuid(versionId)||!/^[a-f0-9]{64}$/.test(predecessorVersionHash)||v?.success!==true||!Array.isArray(v.result)||v.result.length!==2||!isObject(i)||new Set(v.result.map(x=>x?.id)).size!==2||v.result.some(x=>!uuid(x?.id)||x.urls!==undefined&&(!Array.isArray(x.urls)||x.urls.length!==0)))fail('RECOVERY_INVENTORY');
 const allowed={page:n=>n===1,count:n=>n===2,total_count:n=>n===2,total_pages:n=>n===1,per_page:n=>Number.isSafeInteger(n)&&n>=2&&n<=100};
 if(Object.entries(allowed).some(([k,ok])=>Object.hasOwn(i,k)&&!ok(i[k]))||!(i.total_count===2||i.total_pages===1&&i.page===1&&i.count===2))fail('RECOVERY_INVENTORY');
 const current=v.result.find(x=>x.id===versionId),previous=v.result.find(x=>x.id!==versionId);
 if(current?.number!==2||previous?.number!==1||versionHash(previous.id)!==predecessorVersionHash||versionHash(versionId)===predecessorVersionHash)fail('RECOVERY_INVENTORY');
 return true;
}
function resolveInitialVersion(v,witness){
 if(!Array.isArray(v?.result)||typeof witness?.versionHash!=='string')fail('VERSION_INVENTORY_AFTER');
 const hits=v.result.filter(x=>uuid(x?.id)&&versionHash(x.id)===witness.versionHash);
 if(hits.length!==1)fail('VERSION_INVENTORY_AFTER');
 const id=hits[0].id;verifyInitialVersionInventory(v,id,witness.predecessorVersionHash);return id;
}

// Beta version creation has a separate JSON representation. Never copy
// undocumented legacy upload fields into it or make a deployment implicitly.
// This helper is pure. The separate version transport below has no live entrypoint.
function buildClosedVersionRequest(pack,workerId){
 if(!hex32(workerId)||!isObject(pack?.metadata)||!isObject(pack.modules)||pack.main!==pack.metadata.main_module||!Object.hasOwn(pack.modules,pack.main)||pack.metadata.observability?.enabled!==false||!Array.isArray(pack.metadata.bindings))fail('VERSION_PACKAGE');
 const allowed=['main_module','compatibility_date','observability','bindings'];
 if(Object.keys(pack.metadata).some(k=>!allowed.includes(k))||!/^\d{4}-\d{2}-\d{2}$/.test(pack.metadata.compatibility_date)||new Set(pack.metadata.bindings.map(b=>b.name)).size!==pack.metadata.bindings.length)fail('VERSION_PACKAGE');
 const business=pack.metadata.bindings.find(b=>b.name==='APP_NATIVE_BUSINESS_ENABLED');
 if(!business||business.type!=='plain_text'||business.text!=='false'||pack.metadata.bindings.some(b=>!['plain_text','secret_text','d1','ratelimit'].includes(b.type)))fail('VERSION_PACKAGE');
 const modules=Object.entries(pack.modules).map(([name,source])=>{
  if(!/^d1-staging\/[A-Za-z0-9_./-]+\.mjs$/.test(name)||name.includes('..')||typeof source!=='string'||!source.length)fail('MODULE');
  return {name,content_type:'application/javascript+module',content_base64:Buffer.from(source,'utf8').toString('base64')};
 });
 return {path:'/workers/workers/'+workerId+'/versions?deploy=false',body:{main_module:pack.main,compatibility_date:pack.metadata.compatibility_date,bindings:structuredClone(pack.metadata.bindings),cache_options:{enabled:false},modules}};
}
function verifyClosedVersionReadback({version,versionId,pack,worker,workerId,number=1}={}){
 if(!uuid(versionId)||version?.id!==versionId||![1,2].includes(number)||version.number!==number||!Array.isArray(version.urls)||version.urls.length!==0||worker?.id!==workerId||worker.name!==spec.worker||worker.deployed_on!==null||worker.subdomain?.enabled!==false||worker.subdomain?.previews_enabled!==false)fail('VERSION_CLOSURE');
 const req=buildClosedVersionRequest(pack,workerId).body;
 if(version.main_module!==req.main_module||version.compatibility_date!==req.compatibility_date||version.cache_options?.enabled!==false||!Array.isArray(version.modules)||version.modules.length!==req.modules.length||new Set(version.modules.map(m=>m.name)).size!==version.modules.length||version.modules.some(m=>!req.modules.some(e=>e.name===m.name&&e.content_type===m.content_type&&e.content_base64===m.content_base64)))fail('VERSION_CONTENT');
 if(!Array.isArray(version.bindings))fail('VERSION_BINDINGS');
 verifyBindings(req.bindings,version.bindings,version.bindings.filter(b=>b.type==='secret_text').map(({name,type})=>({name,type})));
 return Object.freeze({state:'closed-version-verified',deploymentAllowed:false,publicationAllowed:false});
}

// Standard retained deployment candidate. Unlike the older recovery path,
// the known immutable retained version is not reconstructed from an expired
// package. Only an exact, complete before/after inventory is accepted.
function verifyRetainedStandardInventory(v,retainedHash,deployed=false){
 const n=deployed?2:1,i=v?.result_info;
 if(!/^[a-f0-9]{64}$/.test(retainedHash||'')||v?.success!==true||!Array.isArray(v.result)||v.result.length!==n||!isObject(i)||new Set(v.result.map(x=>x?.id)).size!==n||v.result.some(x=>!uuid(x?.id)||x.urls!==undefined&&(!Array.isArray(x.urls)||x.urls.length!==0)))fail('STANDARD_INVENTORY');
 const allowed={page:x=>x===1,count:x=>x===n,total_count:x=>x===n,total_pages:x=>x===1,per_page:x=>Number.isSafeInteger(x)&&x>=n&&x<=100};
 if(Object.entries(allowed).some(([k,ok])=>Object.hasOwn(i,k)&&!ok(i[k]))||!(i.total_count===n||i.total_pages===1&&i.page===1&&i.count===n))fail('STANDARD_INVENTORY');
 const retained=v.result.find(x=>versionHash(x.id)===retainedHash),fresh=v.result.find(x=>x!==retained);
 if(retained?.number!==2||deployed&&fresh?.number!==3||!deployed&&fresh!==undefined)fail('STANDARD_INVENTORY');
 return {retained:retained.id,fresh:fresh?.id??null};
}
// The documented script-version endpoint names the D1 field database_id;
// legacy responses may use id. Reject conflicting aliases, not just missing
// values. Secrets are compared by type/name only; their values are not readable.
function standardBindings(a){
 if(!Array.isArray(a)||a.some(b=>!isObject(b)||typeof b.name!=='string'||!/^[A-Za-z_][A-Za-z0-9_]*$/.test(b.name))||new Set(a.map(b=>b.name)).size!==a.length)fail('STANDARD_BINDINGS');
 return a.map(b=>{
  const {name,type}=b;
  if(type==='secret_text')return {name,type};
  if(type==='plain_text'&&typeof b.text==='string')return {name,type,text:b.text};
  if(type==='d1'){
   const id=b.database_id??b.id;
   if(!uuid(id)||Object.hasOwn(b,'id')&&b.id!==id||Object.hasOwn(b,'database_id')&&b.database_id!==id)fail('STANDARD_BINDINGS');
   return {name,type,id};
  }
  if(type==='ratelimit'&&/^[0-9]+$/.test(String(b.namespace_id??''))&&Number.isSafeInteger(b.simple?.limit)&&b.simple.limit>0&&[10,60].includes(b.simple?.period))return {name,type,namespace_id:String(b.namespace_id),simple:{limit:b.simple.limit,period:b.simple.period}};
  fail('STANDARD_BINDINGS');
 }).sort((a,b)=>a.name.localeCompare(b.name));
}
async function standardVersionSnapshot({version,id,number,readAlternative}){
 if(!uuid(id)||version?.id!==id||version.number!==number||!Array.isArray(version.urls)||version.urls.length!==0||typeof version.main_module!=='string'||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(version.compatibility_date||'')||version.cache_options?.enabled!==false||!Array.isArray(version.modules)||version.modules.length===0||version.modules.some(m=>typeof m?.name!=='string'||m.content_type!=='application/javascript+module'||typeof m.content_base64!=='string'||m.content_base64.length===0||Buffer.from(m.content_base64,'base64').toString('base64')!==m.content_base64)||new Set(version.modules.map(m=>m.name)).size!==version.modules.length||!version.modules.some(m=>m.name===version.main_module))fail('STANDARD_VERSION_CONTENT');
 let bindings=version.bindings;
 // GEN95: only absence (not null/malformed/mismatch) permits positive
 // evidence from the exact same immutable version in the second API.
 if(!Object.hasOwn(version,'bindings')){
  const alt=await readAlternative(id);
  if(alt?.id!==id||alt.number!==number||!Array.isArray(alt.resources?.bindings))fail('STANDARD_BINDINGS_UNVERIFIED');
  bindings=alt.resources.bindings;
 }
 if(version.compatibility_flags!==undefined&&(!Array.isArray(version.compatibility_flags)||version.compatibility_flags.some(f=>typeof f!=='string')))fail('STANDARD_VERSION_CONTENT');
 return {id,number,urls:[],created_on:version.created_on,main_module:version.main_module,compatibility_date:version.compatibility_date,compatibility_flags:[...(version.compatibility_flags??[])].sort(),cache_options:{enabled:false},modules:version.modules.map(({name,content_type,content_base64})=>({name,content_type,content_base64})).sort((a,b)=>a.name.localeCompare(b.name)),bindings:standardBindings(bindings)};
}
function verifyStandardDeploymentList(b,versionId=null){
 const a=b?.result?.deployments,n=versionId===null?0:1,i=b?.result_info;
 if(b?.success!==true||!Array.isArray(a)||a.length!==n)fail('STANDARD_DEPLOYMENT');
 if(i!==undefined&&(!isObject(i)||Object.hasOwn(i,'page')&&i.page!==1||Object.hasOwn(i,'count')&&i.count!==n||Object.hasOwn(i,'total_count')&&i.total_count!==n||Object.hasOwn(i,'total_pages')&&!(n===0?[0,1]:[1]).includes(i.total_pages)||!(i.total_count===n||i.page===1&&i.count===n&&(n===0?[0,1]:[1]).includes(i.total_pages))))fail('STANDARD_DEPLOYMENT');
 if(n===0)return null;
 const d=a[0];
 if(!uuid(d?.id)||d.strategy!=='percentage'||!Array.isArray(d.versions)||d.versions.length!==1||d.versions[0]?.version_id!==versionId||d.versions[0].percentage!==100||typeof d.created_on!=='string'||!Number.isFinite(Date.parse(d.created_on)))fail('STANDARD_DEPLOYMENT');
 return d;
}

// After protective closed-artifact replacement the two prior versions
// must still exist. Cloudflare documents the first deployment as active.
// Retain the original deployment record; never treat history as active.
function verifyStandardClosureInventory(v,deployments,witness){
 const i=v?.result_info,a=v?.result,n=3;
 if(v?.success!==true||!Array.isArray(a)||a.length!==n||!isObject(i)||new Set(a.map(x=>x?.id)).size!==n||a.some(x=>!uuid(x?.id)||x.urls!==undefined&&(!Array.isArray(x.urls)||x.urls.length!==0)))fail('STANDARD_CLOSURE_INVENTORY');
 const allowed={page:x=>x===1,count:x=>x===n,total_count:x=>x===n,total_pages:x=>x===1,per_page:x=>Number.isSafeInteger(x)&&x>=n&&x<=100};
 if(Object.entries(allowed).some(([k,ok])=>Object.hasOwn(i,k)&&!ok(i[k]))||!(i.total_count===n||i.total_pages===1&&i.page===1&&i.count===n))fail('STANDARD_CLOSURE_INVENTORY');
 const old=a.find(x=>versionHash(x.id)===witness.retainedVersionHash),initial=a.find(x=>versionHash(x.id)===witness.versionHash),fresh=a.find(x=>x!==old&&x!==initial);
 if(old?.number!==2||initial?.number!==3||fresh?.number!==4)fail('STANDARD_CLOSURE_INVENTORY');
 const ds=deployments?.result?.deployments;
 if(deployments?.success!==true||!Array.isArray(ds)||ds.length!==2||ds[0]?.id===ds[1]?.id)fail('STANDARD_CLOSURE_DEPLOYMENT');
 if(deployments.result_info!==undefined){
  const p=deployments.result_info;
  if(!isObject(p)||Object.hasOwn(p,'page')&&p.page!==1||Object.hasOwn(p,'count')&&p.count!==2||Object.hasOwn(p,'total_count')&&p.total_count!==2||Object.hasOwn(p,'total_pages')&&p.total_pages!==1||!(p.total_count===2||p.page===1&&p.count===2&&p.total_pages===1))fail('STANDARD_CLOSURE_DEPLOYMENT');
 }
 const latest=verifyStandardDeploymentList({success:true,result:{deployments:[ds[0]]}},fresh.id);
 const prior=verifyStandardDeploymentList({success:true,result:{deployments:[ds[1]]}},initial.id);
 if(deploymentCommitment(prior.id)!==witness.deploymentHash||Date.parse(latest.created_on)<Date.parse(prior.created_on))fail('STANDARD_CLOSURE_DEPLOYMENT');
 return true;
}
function createTransport(env,mode,{fetcher=fetch,proveMain,authorizeMutation,readOnlyAuthorization,report=()=>{},now=Date.now}={}){
 const c=validateContext(env,mode,readOnlyAuthorization);
 if(typeof proveMain!=='function')fail('MAIN_PROOF');
 if(mode!=='inspect'&&typeof authorizeMutation!=='function')fail('EXECUTION_PROOF_REQUIRED');
 let mutationAttempted=false;
 const authorize=async(operation,observed)=>{
  if(mode==='inspect'||mutationAttempted)fail('MUTATION_REPEAT_NO_RETRY');
  mutationAttempted=true;
  const target={accountId:c.account,workerId:observed.workerId,databaseId:observed.databaseId};
  if(await authorizeMutation({operation,target})!==true)fail('EXECUTION_PROOF_REQUIRED');
 };
 const url='https://api.cloudflare.com/client/v4/accounts/'+c.account;
 const assertMain=async()=>{if(!await proveMain(c.revision))fail('MAIN_CHANGED')};
 // Only bounded, non-secret provider error codes are emitted; never error
 // messages, response bodies, request content or credential values.
 const standardUploadResponse=(method,p)=>mode==='standard'&&method==='PUT'&&p===script;
 const reportUploadEnvelope=v=>{
  const success=v?.success===true?'true':v?.success===false?'false':'invalid';
  const errorCodes=Array.isArray(v?.errors)?v.errors.slice(0,8).map(e=>e?.code).filter(n=>Number.isSafeInteger(n)&&n>=1&&n<=9999999):[];
  report('STANDARD_UPLOAD_API_ENVELOPE',{success,errorCodes});
 };
 async function request(method,p,body,form=false){
  const write=method!=='GET';let r;
  try{r=await fetcher(url+p,{method,redirect:'manual',headers:{authorization:'Bearer '+c.token,...(form?{}:{accept:'application/json',...(body?{'content-type':'application/json'}:{})})},...(body?{body:form?body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(write?60000:15000)})}
  catch{fail(write?'RESULT_UNKNOWN_NO_RETRY':'READ_UNAVAILABLE')}
  if(!r.ok||r.redirected){
   if(standardUploadResponse(method,p)&&r.redirected===false){try{reportUploadEnvelope(await r.json())}catch{report('STANDARD_UPLOAD_API_RESPONSE_INVALID');}}
   fail(write?'RESULT_UNKNOWN_NO_RETRY':'READ_UNAVAILABLE');
  }
  return r;
 }
 async function json(method,p,body,form=false){
  const r=await request(method,p,body,form);let v;
  try{v=await r.json()}catch{if(standardUploadResponse(method,p))report('STANDARD_UPLOAD_API_RESPONSE_INVALID');fail(method==='GET'?'READ_UNAVAILABLE':'RESULT_UNKNOWN_NO_RETRY')}
  if(standardUploadResponse(method,p))reportUploadEnvelope(v);
  if(v?.success!==true||!Object.hasOwn(v,'result'))fail(method==='GET'?'READ_UNAVAILABLE':'RESULT_UNKNOWN_NO_RETRY');
  return v;
 }
 const read=async p=>(await json('GET',p)).result;
 async function listOne(p){
  const b=await json('GET',p+'?page=1&per_page=100'),i=b.result_info;
  if(!Array.isArray(b.result)||b.result.length!==1||i?.page!==1||i?.count!==1||i?.total_count!==1)fail('INVENTORY');
  return b.result[0];
 }
 // The uploaded-script list is not an inventory of never-deployed Workers.
 // A missing routes property is not an empty list. Fallback is permitted only
 // for the independently confirmed all-zone read scope of this exact account.
 // This deliberately supports a zone-free account, not arbitrary zone scans.
 async function proveZeroZones(){
  const token=env.ZS_APP_PROD_ZONE_READ_TOKEN;
  if(env.ZS_APP_PROD_ZONE_SCOPE_CONFIRMED!=='true'||!/^\S{20,500}$/.test(token||''))fail('ROUTES_UNKNOWN');
  const endpoint='https://api.cloudflare.com/client/v4/zones?account.id='+c.account+'&page=1&per_page=50&type=full,partial,secondary,internal';
  let r,b;try{
   r=await fetcher(endpoint,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/json'},signal:AbortSignal.timeout(15000)});
   if(!r.ok||r.redirected!==false)fail('ZONE_INVENTORY_UNAVAILABLE');b=await r.json();
  }catch{fail('ZONE_INVENTORY_UNAVAILABLE')}
  const i=b?.result_info;
  if(b?.success!==true||!Array.isArray(b.result)||b.result.length!==0||i?.page!==1||i.count!==0||i.total_count!==0||![0,1].includes(i.total_pages))fail('ZONE_INVENTORY_UNVERIFIED');
  return true;
 }
 async function targetIdentity(){
  await assertMain();
  const w=await listOne('/workers/workers'),d=await listOne('/d1/database');
  if(w?.name!==spec.worker||!hex32(w.id)||d?.name!==spec.database||!uuid(d.uuid))fail('TARGET');
  const actual=await read('/workers/workers/'+w.id),db=await read('/d1/database/'+d.uuid),brand=await read('/workers/subdomain');
  if(actual?.id!==w.id||actual.name!==spec.worker||db?.uuid!==d.uuid||db.name!==spec.database||db.num_tables!==59||brand?.subdomain!==spec.subdomain)fail('TARGET');
  if(!isObject(actual.subdomain)||typeof actual.subdomain.enabled!=='boolean'||typeof actual.subdomain.previews_enabled!=='boolean')fail('SUBDOMAIN');
  return {workerId:w.id,databaseId:d.uuid,actual};
 }
 async function surface(expectedVersionId=null,predecessorVersionHash=undefined){
  const {workerId,databaseId,actual}=await targetIdentity();
  if(expectedVersionId!==null&&(!['version','activate'].includes(mode)||!uuid(expectedVersionId)))fail('VERSION_SCOPE');
  if(predecessorVersionHash!==undefined&&(expectedVersionId===null||!/^[a-f0-9]{64}$/.test(predecessorVersionHash)))fail('VERSION_SCOPE');
  const beforeVersion=mode==='version'||mode==='activate'&&expectedVersionId!==null;
  if((beforeVersion||mode==='activate')&&(actual.subdomain.enabled!==false||actual.subdomain.previews_enabled!==false||actual.observability?.enabled!==false||actual.logpush!==false)||beforeVersion&&actual.deployed_on!==null)fail('VERSION_CLOSURE');
  if((mode==='activate'&&!beforeVersion||mode==='publish')&&(typeof actual.deployed_on!=='string'||!Number.isFinite(Date.parse(actual.deployed_on))))fail('DEPLOYMENT_UNCONFIRMED');
  if(mode==='publish'&&(actual.observability?.enabled!==false||actual.logpush!==false||actual.subdomain.url!==undefined&&actual.subdomain.url!==spec.origin))fail('PUBLICATION_SURFACE');
  if(actual.subdomain.previews_enabled!==false)fail('SUBDOMAIN');
  // This read-only endpoint and existing account-wide list prove separate
  // routing conditions. Unknown route metadata cannot be treated as empty.
  const domains=await read('/workers/domains?service='+encodeURIComponent(spec.worker)),cron=await read(script+'/schedules'),scripts=await read('/workers/scripts');
  if(!Array.isArray(domains)||domains.length!==0||!Array.isArray(cron?.schedules)||cron.schedules.length!==0||!Array.isArray(scripts))fail('ROUTES_CRON');
  const matching=scripts.filter(s=>s.id===spec.worker);
  if(matching.length>1||scripts.length!==matching.length||matching.length===0&&actual.deployed_on!==null)fail('ROUTES_UNKNOWN');
  if(matching.length===1&&Array.isArray(matching[0].routes)){
   if(matching[0].routes.length!==0)fail('ROUTES_PRESENT');
  }else{
   if(matching.length===1&&matching[0].routes!=null)fail('ROUTES_UNKNOWN');
   await proveZeroZones(); // independent complete account inventory, never infer [] from null
  }
  // The new standard candidate is deliberately not a workflow operation.
  // Reuse the existing target, routing and account isolation checks.
  if(mode==='standard'){
   if(actual.subdomain.enabled!==false||actual.observability?.enabled!==false||actual.logpush!==false||actual.deployed_on!==null&&(typeof actual.deployed_on!=='string'||!Number.isFinite(Date.parse(actual.deployed_on))))fail('STANDARD_SURFACE');
   if(actual.deployed_on===null){
    const sub=await read(script+'/subdomain');
    if(sub?.enabled!==false||sub.previews_enabled!==false)fail('STANDARD_SURFACE');
    return {workerId,databaseId,publicEnabled:false,previewEnabled:false,routesEmpty:true,cronEmpty:true,empty:false,settings:null,secrets:null,worker:actual,evidence:'standard-retained-candidate'};
   }
  }
  if(beforeVersion&&expectedVersionId===null&&matching.length!==0)fail('VERSION_LEGACY_PRESENT');
  if(matching.length===0||beforeVersion&&expectedVersionId!==null){
   const v=await json('GET','/workers/workers/'+workerId+'/versions?page=1&per_page=100');
   if(beforeVersion&&expectedVersionId!==null){
    verifyInitialVersionInventory(v,expectedVersionId,predecessorVersionHash);
    // Live GEN51: a non-deployed version may appear in the legacy list.
    // Require explicit empty deployment list, not just the listing or null.
    if(matching.length===1){
     const d=await json('GET',script+'/deployments?page=1&per_page=100'),i=d.result_info;
     if(!Array.isArray(d.result?.deployments)||d.result.deployments.length!==0||i!==undefined&&(!isObject(i)||i.page!==1||i.count!==0||i.total_count!==0||i.total_pages!==undefined&&![0,1].includes(i.total_pages)))fail('VERSION_DEPLOYMENT_PRESENT');
    }
    return {workerId,databaseId,publicEnabled:false,previewEnabled:false,routesEmpty:true,cronEmpty:true,empty:false,settings:null,secrets:null,worker:actual,evidence:'closed-version-inventory'};
   }
   const evidence=inspectVersionInventory(v);
   report('VERSION_INVENTORY_STATUS',evidence);
   if(evidence.decision==='present')fail('VERSIONS_PRESENT');
   if(evidence.decision!=='verified-empty')fail('VERSIONS_UNVERIFIED');
   // A never-deployed Worker is a Beta resource, not an uploaded legacy
   // script. Cloudflare's Worker API defines deployed_on=null as never
   // deployed, and its versions docs state that code, bindings, settings
   // and secret changes create versions. Here the immutable Worker,
   // absent uploaded script, complete empty version inventory, empty
   // zone/domain/cron inventory and closed preview have all been checked.
   // This is sufficient for READ-ONLY infrastructure evidence. Do not
   // invent legacy settings or secret results or relax the upload gate.
   if(mode==='inspect'||mode==='version'){
    if(actual.subdomain.enabled!==false)fail('SUBDOMAIN');
    report('NEVER_DEPLOYED_SURFACE_VERIFIED',{legacyScriptPresent:false,versionInventory:'verified-empty',publicEnabled:false,previewEnabled:false,legacySettingsVerified:false,deploymentAllowed:false});
    return {workerId,databaseId,publicEnabled:false,previewEnabled:false,routesEmpty:true,cronEmpty:true,empty:true,settings:null,secrets:null,...(mode==='version'?{worker:actual}:{}),evidence:'never-deployed-version-inventory'};
   }
  }
  const settings=await read(script+'/settings'),secrets=await read(script+'/secrets'),sub=await read(script+'/subdomain');
  if(!Array.isArray(settings?.bindings)||!Array.isArray(secrets)||sub?.enabled!==actual.subdomain.enabled||sub?.previews_enabled!==false)fail('SURFACE');
  return {workerId,databaseId,publicEnabled:sub.enabled,previewEnabled:false,routesEmpty:true,cronEmpty:true,empty:actual.deployed_on===null&&settings.bindings.length===0&&secrets.length===0,settings,secrets,...(mode==='standard'?{worker:actual}:{})};
 }
 async function exactPackage(pack,standard=false){
  const s=await surface();if(!isObject(s.settings)||!Array.isArray(s.secrets))fail('PACKAGE_NOT_INSTALLED');verifyBindings(standard?standardBindings(pack.metadata.bindings):pack.metadata.bindings,standard?standardBindings(s.settings.bindings):s.settings.bindings,s.secrets);
  await verifyContent(await request('GET',script+'/content/v2'),pack);
  if(s.settings.compatibility_date!==pack.metadata.compatibility_date)fail('COMPATIBILITY');
  return s;
 }
 // No public-enable method is exposed. Caller must separately implement and
 // approve the initial setup publication after closed upload is read back.
 async function uploadClosed({pack,observed,quota,approval}){
  if(mode!=='deploy'||nextDeploymentAction({mode,revision:c.revision,observed,approval,quota:quota?.d1,now:now()})!=='upload-initialization-closed-route')fail('DEPLOY_SCOPE');
  verifyCombinedQuota(quota,now());
  const prior=await surface();
  if(!prior.empty||prior.publicEnabled||prior.databaseId!==observed.databaseId||prior.workerId!==observed.workerId)fail('TARGET_CHANGED');
  if(!pack?.metadata?.bindings?.some(b=>b.type==='d1'&&b.name==='APP_NATIVE_BFF_DB'&&b.id===prior.databaseId)||pack.metadata.bindings.some(b=>b.name==='APP_NATIVE_BUSINESS_ENABLED'&&b.text!=='false'))fail('PACKAGE_TARGET');
  await assertMain();verifyCombinedQuota(quota,now());
  const form=uploadForm(pack);
  await authorize('closed-upload',prior);
  await assertMain();verifyCombinedQuota(quota,now());
  report('UPLOAD_INTENT');
  await json('PUT',script,form,true);
  report('UPLOAD_ACK');
  const after=await exactPackage(pack);
  if(after.publicEnabled||after.workerId!==prior.workerId||after.databaseId!==prior.databaseId)fail('POST_UPLOAD_NO_GO');
  report('CLOSED_UPLOAD_VERIFIED');
  return true;
 }

 // Shared exact GET-only retained-version inspection. The diagnostic uses
 // this same function, without authorization to upload or create a window.
 async function inspectRetainedClosed({expectedTarget,expectedRetainedVersionHash,verifyRetainedVersion}={}){
  if(mode!=='standard'||expectedTarget?.accountId!==c.account||!hex32(expectedTarget?.workerId)||!uuid(expectedTarget?.databaseId)||!/^[a-f0-9]{64}$/.test(expectedRetainedVersionHash||''))fail('STANDARD_SCOPE');
  const before=await surface();
  const sameTarget=s=>s.workerId===expectedTarget.workerId&&s.databaseId===expectedTarget.databaseId&&s.publicEnabled===false&&s.previewEnabled===false&&s.routesEmpty===true&&s.cronEmpty===true;
  if(!sameTarget(before)||before.worker?.deployed_on!==null||before.evidence!=='standard-retained-candidate')fail('STANDARD_TARGET');
  const versions='/workers/workers/'+before.workerId+'/versions',page='?page=1&per_page=100';
  const pre=verifyRetainedStandardInventory(await json('GET',versions+page),expectedRetainedVersionHash);
  const snapshot=async(id,number)=>standardVersionSnapshot({version:await read(versions+'/'+id+'?include=modules'),id,number,readAlternative:v=>read(script+'/versions/'+v)});
  const old=await snapshot(pre.retained,2);
  if(old.bindings.filter(b=>b.type==='d1'&&b.name==='APP_NATIVE_BFF_DB'&&b.id===before.databaseId).length!==1||old.bindings.some(b=>b.type==='d1'&&b.id!==before.databaseId))fail('STANDARD_OLD_TARGET');
  if(verifyRetainedVersion!==undefined&&(typeof verifyRetainedVersion!=='function'||await verifyRetainedVersion(old,pre.retained,before.databaseId)!==true))fail('STANDARD_RETAINED_PROOF');
  verifyStandardDeploymentList(await json('GET',script+'/deployments'+page));
  await assertMain();
  return {before,pre,old};
 }
 // The production mutation remains a separate exact permit, with fresh
 // preflight and the owner's readiness verified before the runtime window.
 async function uploadRetainedClosed({preparePackage,expectedPackageDigest,expectedRetainedVersionHash,expectedTarget,observed,quota,approval,beforeWindow,verifyRetainedVersion}={}){
  if(mode!=='standard'||mutationAttempted||approval!=='production-initialization-deploy'||typeof preparePackage!=='function'||!/^[a-f0-9]{64}$/.test(expectedPackageDigest||'')||!/^[a-f0-9]{64}$/.test(expectedRetainedVersionHash||'')||expectedTarget?.accountId!==c.account||!hex32(expectedTarget?.workerId)||!uuid(expectedTarget?.databaseId)||observed?.revision!==c.revision||observed.workerId!==expectedTarget.workerId||observed.databaseId!==expectedTarget.databaseId||observed.codeState!=='retained-undeployed'||observed.publicEnabled!==false||observed.previewEnabled!==false||!['targetVerified','exclusive','routesEmpty','cronEmpty','freePlan','schemaVerified','ownerVerified','lineTargetVerified','receiptVerified'].every(k=>observed[k]===true))fail('STANDARD_SCOPE');
  // Only the separate, authenticated initial-standard proof may carry
  // typed NO_DATA. The older operation-bound exception is not accepted.
  const verifyQ=()=>verifyStandardInitialQuota(quota,now(),{operation:'standard-closed-upload',revision:c.revision,targetHash:targetCommitment(expectedTarget)});
  verifyQ();
  const {before,pre,old}=await inspectRetainedClosed({expectedTarget,expectedRetainedVersionHash,verifyRetainedVersion});
  const sameTarget=s=>s.workerId===expectedTarget.workerId&&s.databaseId===expectedTarget.databaseId&&s.publicEnabled===false&&s.previewEnabled===false&&s.routesEmpty===true&&s.cronEmpty===true;
  const versions='/workers/workers/'+before.workerId+'/versions',page='?page=1&per_page=100';
  const snapshot=async(id,number)=>standardVersionSnapshot({version:await read(versions+'/'+id+'?include=modules'),id,number,readAlternative:v=>read(script+'/versions/'+v)});
  if(beforeWindow!==undefined&&(typeof beforeWindow!=='function'||await beforeWindow()!==true))fail('STANDARD_READINESS');
  await assertMain();verifyQ();
  // All external preparation and the retained-version reads precede the
  // immutable 30-minute runtime window. No extension or reset after upload.
  const at=now(),from=Math.floor(at/1000);
  const pack=await preparePackage({from,until:from+1800,now:at});
  if(pack?.digest!==expectedPackageDigest||pack.window?.from!==from||pack.window.until!==from+1800)fail('STANDARD_PACKAGE');
  const digest=require('node:crypto').createHash('sha256').update(JSON.stringify(Object.entries(pack.modules||{}).sort().map(([p,v])=>[p,require('node:crypto').createHash('sha256').update(v).digest('hex')]))).digest('hex');
  if(digest!==expectedPackageDigest)fail('STANDARD_PACKAGE');
  assertInitializationWindow(pack,now(),'create');
  const expected=buildClosedVersionRequest(pack,before.workerId).body;
  const required=standardBindings(expected.bindings);
  if(required.filter(b=>b.type==='d1').length!==1||!required.some(b=>b.name==='APP_NATIVE_BFF_DB'&&b.type==='d1'&&b.id===before.databaseId)||!required.some(b=>b.name==='ZS_APP_PRODUCTION_REVISION'&&b.type==='plain_text'&&b.text===c.revision))fail('STANDARD_PACKAGE_TARGET');
  const form=uploadForm({...pack,metadata:{...pack.metadata,cache_options:{enabled:false},logpush:false}});
  await authorize('standard-closed-upload',before);
  await assertMain();verifyQ();assertInitializationWindow(pack,now(),'create');
  report('STANDARD_UPLOAD_INTENT');
  await json('PUT',script,form,true);
  report('STANDARD_UPLOAD_ACK');
  // No fallback write, no publication, no deletion, no old permit reuse.
  const after=await surface();
  if(!sameTarget(after)||!Number.isFinite(Date.parse(after.worker?.deployed_on)))fail('STANDARD_POST_SURFACE');
  const post=verifyRetainedStandardInventory(await json('GET',versions+page),expectedRetainedVersionHash,true);
  if(post.retained!==pre.retained)fail('STANDARD_INVENTORY');
  const deployment=verifyStandardDeploymentList(await json('GET',script+'/deployments'+page),post.fresh);
  if(Date.parse(deployment.created_on)<from*1000||Date.parse(deployment.created_on)>now())fail('STANDARD_DEPLOYMENT');
  const retainedAfter=await snapshot(post.retained,2);
  if(JSON.stringify(retainedAfter)!==JSON.stringify(old)||verifyRetainedVersion!==undefined&&await verifyRetainedVersion(retainedAfter,post.retained,before.databaseId)!==true)fail('STANDARD_RETAINED_CHANGED');
  const fresh=await snapshot(post.fresh,3);
  const modules=expected.modules.map(({name,content_type,content_base64})=>({name,content_type,content_base64})).sort((a,b)=>a.name.localeCompare(b.name));
  if(fresh.main_module!==expected.main_module||fresh.compatibility_date!==expected.compatibility_date||fresh.compatibility_flags.length!==0||JSON.stringify(fresh.modules)!==JSON.stringify(modules))fail('STANDARD_VERSION_CONTENT');
  const secretNames=required.filter(b=>b.type==='secret_text');
  verifyBindings(required,fresh.bindings,secretNames);
  if(!isObject(after.settings)||after.settings.compatibility_date!==expected.compatibility_date)fail('STANDARD_SETTINGS');
  verifyBindings(required,standardBindings(after.settings.bindings),after.secrets);
  await verifyContent(await request('GET',script+'/content/v2'),pack);
  await assertMain();
  report('STANDARD_CLOSED_DEPLOYMENT_VERIFIED');
  return {state:'standard-closed-deployment-verified',revision:c.revision,targetHash:targetCommitment(expectedTarget),packageDigest:pack.digest,window:{...pack.window},retainedVersionHash:expectedRetainedVersionHash,versionHash:versionHash(post.fresh),deploymentHash:deploymentCommitment(deployment.id),publicationAllowed:false,registrationVerified:false};
 }

 // A new, non-deploying Beta version, not the legacy PUT and not publication.
 // Distinct authorization operation. No current Workflow can call this
 // method with a real permit; do not map it to an existing upload permit.
 let versionAttempted=false;
 async function createClosedVersion({pack,observed,quota,approval}={}){
  if(mode!=='version'||nextDeploymentAction({mode:'deploy',revision:c.revision,observed,approval,quota:quota?.d1,now:now()})!=='upload-initialization-closed-route')fail('VERSION_SCOPE');
  if(versionAttempted)fail('VERSION_REPEAT_NO_RETRY');versionAttempted=true;
  verifyOperationQuota(quota,now(),{operation:'closed-version-create',revision:c.revision,targetHash:targetCommitment({accountId:c.account,workerId:observed.workerId,databaseId:observed.databaseId})});
  const prior=await surface();
  if(!prior.empty||prior.evidence!=='never-deployed-version-inventory'||prior.workerId!==observed.workerId||prior.databaseId!==observed.databaseId)fail('TARGET_CHANGED');
  const d1=pack?.metadata?.bindings?.filter(b=>b.type==='d1');
  if(!Array.isArray(d1)||d1.length!==1||d1[0].name!=='APP_NATIVE_BFF_DB'||d1[0].id!==prior.databaseId)fail('PACKAGE_TARGET');
  const candidate=buildClosedVersionRequest(pack,prior.workerId);
  await assertMain();verifyOperationQuota(quota,now(),{operation:'closed-version-create',revision:c.revision,targetHash:targetCommitment({accountId:c.account,workerId:observed.workerId,databaseId:observed.databaseId})});assertInitializationWindow(pack,now(),'create');
  await authorize('closed-version-create',prior);await assertMain();verifyOperationQuota(quota,now(),{operation:'closed-version-create',revision:c.revision,targetHash:targetCommitment({accountId:c.account,workerId:observed.workerId,databaseId:observed.databaseId})});assertInitializationWindow(pack,now(),'create');
  report('VERSION_ONLY_INTENT');
  const r=await json('POST',candidate.path,candidate.body);
  const id=r.result?.id;
  if(!uuid(id))fail('RESULT_UNKNOWN_NO_RETRY');
  report('VERSION_ONLY_ACK');
  const after=await surface(id);
  if(after.workerId!==prior.workerId||after.databaseId!==prior.databaseId||after.evidence!=='closed-version-inventory')fail('VERSION_TARGET_CHANGED');
  const version=await read('/workers/workers/'+prior.workerId+'/versions/'+id+'?include=modules');
  const verified=verifyClosedVersionReadback({version,versionId:id,pack,worker:after.worker,workerId:prior.workerId});
  await assertMain();
  report('CLOSED_VERSION_VERIFIED');
  return verified;
 }


 // Separate recovery: only a proven expired, never-deployed first version
 // can be followed by one new non-deploying version. No DELETE/PUT/retry.
 async function recoverClosedVersion({pack,oldPack,oldWitness,ackEvidence,oldVersionId,expectedTarget,quota,approval,seed}={}){
  const acknowledged=ackEvidence!==undefined;
  if(mode!=='version'||approval!=='production-initialization-recover'||(!acknowledged&&(oldWitness?.kind!=='zs-prod-closed-version-witness-v1'||oldWitness.predecessorVersionHash!==undefined))||acknowledged&&oldWitness!==undefined||!uuid(oldVersionId)||expectedTarget?.accountId!==c.account)fail('RECOVERY_SCOPE');
  if(acknowledged)require('./app-native-production-ack-reconcile.cjs').assertAcknowledgedRecoveryEvidence(ackEvidence,env,now());
  const predecessor=acknowledged?ackEvidence:oldWitness;
  if(versionAttempted)fail('VERSION_REPEAT_NO_RETRY');versionAttempted=true;
  const targetHash=targetCommitment(expectedTarget),scope={operation:'recover-closed-version',revision:c.revision,targetHash};
  if(acknowledged){
   const binding=(p,n)=>p?.metadata?.bindings?.find(b=>b.name===n&&b.type==='plain_text')?.text;
   if(targetHash!==ackEvidence.targetHash||versionHash(oldVersionId)!==ackEvidence.versionHash||oldPack.digest!==ackEvidence.packageDigest||oldPack.window.from!==ackEvidence.window.from||oldPack.window.until!==ackEvidence.window.until||binding(oldPack,'ZS_APP_PRODUCTION_REVISION')!==ackEvidence.revision||binding(pack,'ZS_APP_PRODUCTION_REVISION')!==c.revision)fail('ACK_RECOVERY_PACKAGE');
  }else verifyVersionWitness(oldWitness,{pack:oldPack,revision:c.revision,targetHash,versionId:oldVersionId,seed,runId:oldWitness.runId});
  if(now()<predecessor.window.until*1000||pack?.window?.from<predecessor.window.until||!acknowledged&&pack.digest!==oldPack.digest)fail('RECOVERY_WINDOW');
  verifyOperationQuota(quota,now(),scope);assertInitializationWindow(pack,now(),'create');
  const prior=await surface(oldVersionId);
  if(prior.workerId!==expectedTarget.workerId||prior.databaseId!==expectedTarget.databaseId||prior.evidence!=='closed-version-inventory')fail('TARGET_CHANGED');
  const old=await read('/workers/workers/'+prior.workerId+'/versions/'+oldVersionId+'?include=modules');
  if(acknowledged){const at=Date.parse(old.created_on),p=require('./app-native-production-ack-reconcile.cjs').prior;if(!Number.isFinite(at)||at<p.start||at>p.end)fail('ACK_RECOVERY_CREATED_TIME');}
  verifyClosedVersionReadback({version:old,versionId:oldVersionId,pack:oldPack,worker:prior.worker,workerId:prior.workerId});
  const d1=pack.metadata.bindings.filter(b=>b.type==='d1');
  if(d1.length!==1||d1[0].name!=='APP_NATIVE_BFF_DB'||d1[0].id!==prior.databaseId)fail('PACKAGE_TARGET');
  const candidate=buildClosedVersionRequest(pack,prior.workerId);
  await assertMain();verifyOperationQuota(quota,now(),scope);assertInitializationWindow(pack,now(),'create');
  await authorize('recover-closed-version',prior);await assertMain();verifyOperationQuota(quota,now(),scope);assertInitializationWindow(pack,now(),'create');
  report('VERSION_ONLY_INTENT');
  const r=await json('POST',candidate.path,candidate.body),id=r.result?.id;
  if(!uuid(id)||id===oldVersionId)fail('RESULT_UNKNOWN_NO_RETRY');
  report('VERSION_ONLY_ACK');
  const after=await surface(id,predecessor.versionHash);
  if(after.workerId!==prior.workerId||after.databaseId!==prior.databaseId||after.evidence!=='closed-version-inventory')fail('VERSION_TARGET_CHANGED');
  const version=await read('/workers/workers/'+prior.workerId+'/versions/'+id+'?include=modules');
  const verified=verifyClosedVersionReadback({version,versionId:id,pack,worker:after.worker,workerId:prior.workerId,number:2});
  await assertMain();report('CLOSED_VERSION_VERIFIED');return verified;
 }

 // An independently approved activation of the exact first version. This
 // does not enable a public route. Unknown API results require read-only
 // reconciliation; do not fall back to PUT, deploy=true, force, or retry.
 let activationAttempted=false;
 async function activateClosedVersion({pack,expectedTarget,versionId,witness,seed,quota,approval}={}){
  if(mode!=='activate'||approval!=='production-initialization-deploy'||expectedTarget?.accountId!==c.account||!uuid(versionId)||!hex32(expectedTarget?.workerId)||!uuid(expectedTarget?.databaseId))fail('ACTIVATION_SCOPE');
  if(activationAttempted)fail('ACTIVATION_REPEAT_NO_RETRY');activationAttempted=true;
  const targetHash=targetCommitment(expectedTarget);
  verifyVersionWitness(witness,{pack,revision:c.revision,targetHash,versionId,seed,runId:witness?.runId});
  assertInitializationWindow(pack,now(),'activate');verifyOperationQuota(quota,now(),{operation:'closed-version-deploy',revision:c.revision,targetHash});
  const prior=await surface(versionId,witness.predecessorVersionHash);
  if(prior.workerId!==expectedTarget.workerId||prior.databaseId!==expectedTarget.databaseId||prior.evidence!=='closed-version-inventory')fail('TARGET_CHANGED');
  const d1=pack.metadata.bindings.filter(b=>b.type==='d1');
  if(d1.length!==1||d1[0].name!=='APP_NATIVE_BFF_DB'||d1[0].id!==prior.databaseId)fail('PACKAGE_TARGET');
  const version=await read('/workers/workers/'+prior.workerId+'/versions/'+versionId+'?include=modules');
  verifyClosedVersionReadback({version,versionId,pack,worker:prior.worker,workerId:prior.workerId,number:witness.predecessorVersionHash===undefined?1:2});
  await assertMain();verifyOperationQuota(quota,now(),{operation:'closed-version-deploy',revision:c.revision,targetHash});assertInitializationWindow(pack,now(),'activate');
  await authorize('closed-version-deploy',prior);await assertMain();verifyOperationQuota(quota,now(),{operation:'closed-version-deploy',revision:c.revision,targetHash});assertInitializationWindow(pack,now(),'activate');
  const requestBody={strategy:'percentage',versions:[{version_id:versionId,percentage:100}]};
  const matches=d=>uuid(d?.id)&&d.strategy==='percentage'&&Array.isArray(d.versions)&&d.versions.length===1&&d.versions[0]?.version_id===versionId&&d.versions[0].percentage===100&&typeof d.created_on==='string'&&Number.isFinite(Date.parse(d.created_on))&&Date.parse(d.created_on)>=pack.window.from*1000&&Date.parse(d.created_on)<=now();
  report('CLOSED_ACTIVATION_INTENT');
  const ack=await json('POST',script+'/deployments',requestBody);
  if(!matches(ack.result))fail('RESULT_UNKNOWN_NO_RETRY');
  report('CLOSED_ACTIVATION_ACK');
  const after=await exactPackage(pack);
  if(after.workerId!==prior.workerId||after.databaseId!==prior.databaseId||after.publicEnabled||after.previewEnabled)fail('ACTIVATION_NOT_VERIFIED');
  verifyInitialVersionInventory(await json('GET','/workers/workers/'+prior.workerId+'/versions?page=1&per_page=100'),versionId,witness.predecessorVersionHash);
  const deployments=await read(script+'/deployments');
  if(!Array.isArray(deployments?.deployments)||deployments.deployments.length!==1||!matches(deployments.deployments[0])||deployments.deployments[0].id!==ack.result.id)fail('ACTIVATION_NOT_VERIFIED');
  await assertMain();
  report('CLOSED_ACTIVATION_VERIFIED');
  // Even a verified closed deployment is not publication approval.
  return {state:'closed-deployment-verified',deploymentVerified:true,publicationAllowed:false,window:{...pack.window},deploymentHash:deploymentCommitment(ack.result.id)};
 }

 // Only the initialization URL may be enabled, and only after the exact
 // activation witness, schema and fresh combined quota have been checked.
 // No general business flag, preview, custom route, cron or secret mutation.
 // The production runner/Workflow must independently validate the prior
 // run and readiness evidence; this candidate exposes no live entrypoint.
 let publicationAttempted=false;
 async function publishInitialization({pack,expectedTarget,versionId,versionWitness,activationWitness,standardWitness,seed,quota,approval,observed}={}){
  if(mode!=='publish'||approval!=='production-initialization-publish'||expectedTarget?.accountId!==c.account||!uuid(versionId)||!hex32(expectedTarget?.workerId)||!uuid(expectedTarget?.databaseId)||observed?.schemaVerified!==true||observed?.exclusive!==true||observed?.revision!==c.revision||observed?.closureReady!==true||observed?.ownerReady!==true)fail('PUBLICATION_SCOPE');
  if(publicationAttempted)fail('PUBLICATION_REPEAT_NO_RETRY');publicationAttempted=true;
  const targetHash=targetCommitment(expectedTarget);
  const standard=standardWitness!==undefined;
  if(standard&&(versionWitness!==undefined||activationWitness!==undefined))fail('PUBLICATION_SCOPE');
  const standardProof=deploymentHash=>({pack,seed,revision:c.revision,targetHash,versionHash:versionHash(versionId),retainedVersionHash:standardWitness?.retainedVersionHash,deploymentHash,runId:standardWitness?.runId,publicationRecordId:standardWitness?.publicationRecordId,closureRecordId:standardWitness?.closureRecordId});
  if(standard)verifyStandardDeploymentWitness(standardWitness,standardProof(standardWitness.deploymentHash));
  else verifyVersionWitness(versionWitness,{pack,revision:c.revision,targetHash,versionId,seed,runId:versionWitness?.runId});
  const verifyQ=()=>standard?verifyStandardInitialQuota(quota,now(),{operation:'standard-publication',revision:c.revision,targetHash}):verifyOperationQuota(quota,now(),{operation:'publish-initialization',revision:c.revision,targetHash});
  assertInitializationWindow(pack,now(),'publish');verifyQ();
  const exact=async expectPublic=>{
   const s=await exactPackage(pack,standard);
   if(s.workerId!==expectedTarget.workerId||s.databaseId!==expectedTarget.databaseId||s.publicEnabled!==expectPublic||s.previewEnabled!==false||s.routesEmpty!==true||s.cronEmpty!==true)fail('PUBLICATION_SURFACE');
   const inv=await json('GET','/workers/workers/'+s.workerId+'/versions?page=1&per_page=100');
   if(standard){if(verifyRetainedStandardInventory(inv,standardWitness.retainedVersionHash,true).fresh!==versionId)fail('PUBLICATION_DEPLOYMENT');}
   else verifyInitialVersionInventory(inv,versionId,versionWitness.predecessorVersionHash);
   const list=await read(script+'/deployments'),d=list?.deployments?.[0];
   if(!Array.isArray(list?.deployments)||list.deployments.length!==1||!uuid(d?.id)||d.strategy!=='percentage'||!Array.isArray(d.versions)||d.versions.length!==1||d.versions[0]?.version_id!==versionId||d.versions[0].percentage!==100)fail('PUBLICATION_DEPLOYMENT');
   if(standard)verifyStandardDeploymentWitness(standardWitness,standardProof(deploymentCommitment(d.id)));
   else verifyActivationWitness(activationWitness,{versionWitness,deploymentHash:deploymentCommitment(d.id),seed,runId:activationWitness?.runId});
   return s;
  };
  const before=await exact(false);
  await assertMain();verifyQ();assertInitializationWindow(pack,now(),'publish');
  await authorize('publish-initialization',before);
  await assertMain();verifyQ();assertInitializationWindow(pack,now(),'publish');
  report('INITIALIZATION_PUBLICATION_INTENT');
  const r=await json('PATCH','/workers/workers/'+before.workerId,{subdomain:{enabled:true,previews_enabled:false}});
  if(r.result?.id!==before.workerId||r.result.name!==spec.worker||r.result.subdomain?.enabled!==true||r.result.subdomain.previews_enabled!==false)fail('RESULT_UNKNOWN_NO_RETRY');
  report('INITIALIZATION_PUBLICATION_ACK');
  await exact(true);await assertMain();
  // Acknowledged and verified publication is distinct from the time
  // remaining for registration. Never repeat an already verified PATCH.
  try{assertInitializationWindow(pack,now(),'publish')}catch(e){
   if(e?.message!=='PRODUCTION_INIT_PACKAGE_NO_GO_WINDOW_TOO_SHORT')throw e;
   report('INITIALIZATION_PUBLICATION_VERIFIED_CLOSE_REQUIRED');
   return {state:'initialization-route-verified-close-required',generalReleaseAllowed:false,registrationVerified:false,window:{...pack.window}};
  }
  report('INITIALIZATION_PUBLICATION_VERIFIED');
  return {state:'initialization-route-verified',generalReleaseAllowed:false,registrationVerified:false,window:{...pack.window}};
 }

 // Stop only workers.dev and previews by immutable Worker ID. Code, bindings,
 // D1 and other routes are untouched; no assertion of complete closure here.
 // expectedTarget must be supplied from the approved durable deployment record,
 // not fabricated from the current response. Full closure is separate.
 let routeCloseAttempted=false;
 async function closePublicRouteOnly({approval,expectedTarget}={}){
  if(mode!=='close'||approval!=='production-initialization-close'||expectedTarget?.accountId!==c.account||!hex32(expectedTarget?.workerId)||!uuid(expectedTarget?.databaseId))fail('CLOSE_SCOPE');
  if(routeCloseAttempted)fail('CLOSE_REPEAT_NO_RETRY');
  routeCloseAttempted=true;
  const before=await targetIdentity();
  if(before.workerId!==expectedTarget.workerId||before.databaseId!==expectedTarget.databaseId)fail('TARGET_CHANGED');
  const sub=before.actual.subdomain;
  await assertMain();
  if(sub.enabled||sub.previews_enabled){
   await authorize('close-route',before);await assertMain();
   report('CLOSE_ROUTE_INTENT');
   const r=await json('PATCH','/workers/workers/'+before.workerId,{subdomain:{enabled:false,previews_enabled:false}});
   if(r.result?.id!==before.workerId||r.result.name!==spec.worker||r.result.subdomain?.enabled!==false||r.result.subdomain.previews_enabled!==false)fail('RESULT_UNKNOWN_NO_RETRY');
  }
  const after=await targetIdentity();
  const legacy=await read(script+'/subdomain');
  if(after.workerId!==before.workerId||after.databaseId!==before.databaseId||after.actual.subdomain.enabled!==false||after.actual.subdomain.previews_enabled!==false||legacy?.enabled!==false||legacy.previews_enabled!==false)fail('CLOSE_NOT_VERIFIED');
  report('WORKERS_DEV_ROUTE_CLOSED');
  return {state:'workers-dev-closed',workerId:after.workerId,databaseId:after.databaseId};
 }
 async function closePublic({approval,expectedPack,expectedTarget}={}){
  const stopped=await closePublicRouteOnly({approval,expectedTarget});
  // Any remaining unknown code/route/settings is a separate recovery blocker.
  // Never undo the successful route closure, and never blindly replace code.
  const verified=await exactPackage(expectedPack);
  if(verified.publicEnabled||verified.workerId!==stopped.workerId||verified.databaseId!==stopped.databaseId)fail('CLOSE_NOT_VERIFIED');
  report('PUBLIC_ROUTE_CLOSED');
  return true;
 }
 async function replaceClosed({approval,expectedPack,standardWitness}){
  if(mode!=='close'||approval!=='production-initialization-close')fail('CLOSE_SCOPE');
  const standard=standardWitness!==undefined;
  if(standard&&standardWitness?.kind!=='zs-prod-standard-closed-deployment-witness-v1')fail('STANDARD_CLOSURE_SCOPE');
  const before=await exactPackage(expectedPack,standard);
  if(before.publicEnabled)fail('CLOSE_ROUTE_FIRST');
  await assertMain();
  const pack=closedPackage(),form=uploadForm(pack);
  await authorize('replace-closed',before);await assertMain();report('CLOSED_REPLACEMENT_INTENT');
  await json('PUT',script,form,true);
  const after=await exactPackage(pack,standard);
  if(after.publicEnabled||after.workerId!==before.workerId||after.databaseId!==before.databaseId)fail('CLOSE_NOT_VERIFIED');
  if(standard)verifyStandardClosureInventory(await json('GET','/workers/workers/'+after.workerId+'/versions?page=1&per_page=100'),await json('GET',script+'/deployments'),standardWitness);
  report('CLOSED_REPLACEMENT_VERIFIED');return true;
 }
 return {surface,exactPackage,inspectRetainedClosed,uploadClosed,uploadRetainedClosed,createClosedVersion,recoverClosedVersion,activateClosedVersion,publishInitialization,closePublicRouteOnly,closePublic,replaceClosed};
}
module.exports={validateContext,uploadForm,verifyBindings,verifyContent,createTransport,inspectVersionInventory,verifySingleVersionInventory,verifyInitialVersionInventory,resolveInitialVersion,versionHash,buildClosedVersionRequest,verifyClosedVersionReadback,verifyRetainedStandardInventory,standardBindings,standardVersionSnapshot,verifyStandardDeploymentList};
