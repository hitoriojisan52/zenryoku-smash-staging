'use strict';
// GEN6: production-only transport. Not an entrypoint or dispatchable workflow.
// The caller must establish the live target, exact current main and exclusive
// approved execution. Upload leaves workers.dev closed; publication is separate.
const {spec}=require('./app-native-production-target.cjs');
const {closedPackage,nextDeploymentAction,assertInitializationWindow,verifyVersionWitness,verifyActivationWitness,deploymentCommitment}=require('./app-native-production-initialization-package.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {verifyCombinedQuota,verifyOperationQuota}=require('./app-native-production-initialization-preflight.cjs');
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
 if(!['inspect','deploy','close','version','activate','publish'].includes(mode)||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REF!=='refs/heads/main'||(env.GITHUB_EVENT_NAME!=='workflow_dispatch'&&!(mode==='inspect'&&(isReadOnlyAuthorized(env,readOnlyAuthorization)||isSchemaOnceAuthorized(env,readOnlyAuthorization))))||env.GITHUB_RUN_ATTEMPT!=='1'||!sha(env.GITHUB_SHA)||env.GITHUB_SHA!==env.ZS_APP_PROD_EXPECTED_SHA)fail('EXACT_MAIN');
 if(env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true'||!hex32(env.ZS_APP_PROD_ACCOUNT_ID)||env.ZS_APP_PROD_ACCOUNT_ID==='5817f07a73dbb56011012074ce1b11c5'||!/^\S{20,500}$/.test(env.ZS_APP_PROD_BOOTSTRAP_TOKEN||''))fail('TARGET_CONFIG');
 return {account:env.ZS_APP_PROD_ACCOUNT_ID,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,revision:env.GITHUB_SHA};
}
function uploadForm(pack){
 if(!isObject(pack?.metadata)||!isObject(pack?.modules)||pack.metadata.main_module!==pack.main||!Object.hasOwn(pack.modules,pack.main)||!Array.isArray(pack.metadata.bindings))fail('PACKAGE');
 if(pack.metadata.keep_bindings!==undefined||pack.metadata.assets!==undefined||pack.metadata.keep_assets!==undefined)fail('PACKAGE_SCOPE');
 const form=new FormData();form.append('metadata',new Blob([JSON.stringify(pack.metadata)],{type:'application/json'}),'metadata.json');
 for(const [name,source] of Object.entries(pack.modules)){
  if(!/^(?:d1-staging\/[A-Za-z0-9_./-]+|production-closed)\.mjs$/.test(name)||name.includes('..')||typeof source!=='string'||!source.length)fail('MODULE');
  form.append(name,new Blob([source],{type:'application/javascript+module'}),name.split('/').at(-1));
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
function verifyInitialVersionInventory(v,versionId,predecessorVersionHash,deletedVersionHash){
 if(deletedVersionHash!==undefined){
  const i=v?.result_info,items=v?.result,base=predecessorVersionHash===undefined,n=base?1:2;
  const hashes=base?[deletedVersionHash,versionHash(versionId)]:[deletedVersionHash,predecessorVersionHash,versionHash(versionId)];
  if(!uuid(versionId)||!hashes.every(h=>/^[a-f0-9]{64}$/.test(h||''))||new Set(hashes).size!==hashes.length||v?.success!==true||!Array.isArray(items)||items.length!==n||!isObject(i)||new Set(items.map(x=>x?.id)).size!==n||items.some(x=>!uuid(x?.id)||x.urls!==undefined&&(!Array.isArray(x.urls)||x.urls.length!==0)||versionHash(x.id)===deletedVersionHash))fail('RETAINED_INVENTORY');
  const allowed={page:k=>k===1,count:k=>k===n,total_count:k=>k===n,total_pages:k=>k===1,per_page:k=>Number.isSafeInteger(k)&&k>=n&&k<=100};
  if(Object.entries(allowed).some(([k,ok])=>Object.hasOwn(i,k)&&!ok(i[k]))||!(i.total_count===n||i.total_pages===1&&i.page===1&&i.count===n))fail('RETAINED_INVENTORY');
  if(base?items[0].id!==versionId||items[0].number!==2:items.filter(x=>x.number===2&&versionHash(x.id)===predecessorVersionHash).length!==1||items.filter(x=>x.number===3&&x.id===versionId).length!==1)fail('RETAINED_INVENTORY');
  return true;
 }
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
 const id=hits[0].id;verifyInitialVersionInventory(v,id,witness.predecessorVersionHash,witness.deletedVersionHash);return id;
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
 if(!uuid(versionId)||version?.id!==versionId||![1,2,3].includes(number)||version.number!==number||!Array.isArray(version.urls)||version.urls.length!==0||worker?.id!==workerId||worker.name!==spec.worker||worker.deployed_on!==null||worker.subdomain?.enabled!==false||worker.subdomain?.previews_enabled!==false)fail('VERSION_CLOSURE');
 const req=buildClosedVersionRequest(pack,workerId).body;
 if(version.main_module!==req.main_module||version.compatibility_date!==req.compatibility_date||version.cache_options?.enabled!==false||!Array.isArray(version.modules)||version.modules.length!==req.modules.length||new Set(version.modules.map(m=>m.name)).size!==version.modules.length||version.modules.some(m=>!req.modules.some(e=>e.name===m.name&&e.content_type===m.content_type&&e.content_base64===m.content_base64)))fail('VERSION_CONTENT');
 if(!Array.isArray(version.bindings))fail('VERSION_BINDINGS');
 verifyBindings(req.bindings,version.bindings,version.bindings.filter(b=>b.type==='secret_text').map(({name,type})=>({name,type})));
 return Object.freeze({state:'closed-version-verified',deploymentAllowed:false,publicationAllowed:false});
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
 async function request(method,p,body,form=false){
  const write=method!=='GET';let r;
  try{r=await fetcher(url+p,{method,redirect:'manual',headers:{authorization:'Bearer '+c.token,...(form?{}:{accept:'application/json',...(body?{'content-type':'application/json'}:{})})},...(body?{body:form?body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(write?60000:15000)})}
  catch{fail(write?'RESULT_UNKNOWN_NO_RETRY':'READ_UNAVAILABLE')}
  if(!r.ok||r.redirected)fail(write?'RESULT_UNKNOWN_NO_RETRY':'READ_UNAVAILABLE');
  return r;
 }
 async function json(method,p,body,form=false){
  const r=await request(method,p,body,form);let v;
  try{v=await r.json()}catch{fail(method==='GET'?'READ_UNAVAILABLE':'RESULT_UNKNOWN_NO_RETRY')}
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
 async function surface(expectedVersionId=null,predecessorVersionHash=undefined,deletedVersionHash=undefined){
  const combined=env.ZS_APP_PROD_INITIALIZATION_APPROVAL==='production-initialization-recover-and-deploy';
  if(deletedVersionHash!==undefined&&(!combined||expectedVersionId===null||!/^[a-f0-9]{64}$/.test(deletedVersionHash)))fail('VERSION_SCOPE');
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
   if(combined)await proveZeroZones();
  }else{
   if(matching.length===1&&matching[0].routes!=null)fail('ROUTES_UNKNOWN');
   await proveZeroZones(); // independent complete account inventory, never infer [] from null
  }
  if(beforeVersion&&expectedVersionId===null&&matching.length!==0)fail('VERSION_LEGACY_PRESENT');
  if(matching.length===0||beforeVersion&&expectedVersionId!==null){
   const v=await json('GET','/workers/workers/'+workerId+'/versions?page=1&per_page=100');
   if(beforeVersion&&expectedVersionId!==null){
    verifyInitialVersionInventory(v,expectedVersionId,predecessorVersionHash,deletedVersionHash);
    // Live GEN51: a non-deployed version may appear in the legacy list.
    // Require explicit empty deployment list, not just the listing or null.
    if(matching.length===1||combined){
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
  return {workerId,databaseId,publicEnabled:sub.enabled,previewEnabled:false,routesEmpty:true,cronEmpty:true,empty:actual.deployed_on===null&&settings.bindings.length===0&&secrets.length===0,settings,secrets};
 }
 async function exactPackage(pack){
  const s=await surface();if(!isObject(s.settings)||!Array.isArray(s.secrets))fail('PACKAGE_NOT_INSTALLED');verifyBindings(pack.metadata.bindings,s.settings.bindings,s.secrets);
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


 // GEN72 incident only: one retained expired predecessor and one proven deleted historical version; one POST.
 async function recoverThirdClosedVersion({pack,history,firstPack,secondPack,secondId,expectedTarget,quota,seed}={}){
  if(mode!=='version'||env.ZS_APP_PROD_INITIALIZATION_APPROVAL!=='production-initialization-recover-and-deploy'||versionAttempted||!uuid(secondId)||expectedTarget?.accountId!==c.account)fail('THIRD_SCOPE');
  versionAttempted=true;
  require('./app-native-production-third-recovery.cjs').assertThirdHistory(history,env,now());
  const targetHash=targetCommitment(expectedTarget),scope={operation:'recover-and-deploy-closed-version',revision:c.revision,targetHash};
  const {first,second}=history,revisionOf=p=>p?.metadata?.bindings?.find(b=>b.name==='ZS_APP_PRODUCTION_REVISION'&&b.type==='plain_text')?.text;
  if(targetHash!==first.targetHash||targetHash!==second.targetHash||versionHash(secondId)!==second.versionHash||second.predecessorVersionHash!==first.versionHash||firstPack.digest!==first.packageDigest||revisionOf(firstPack)!==first.revision||firstPack.window.from!==first.window.from||firstPack.window.until!==first.window.until||revisionOf(pack)!==c.revision||now()<first.window.until*1000||now()<second.window.until*1000||pack.window.from<second.window.until)fail('THIRD_PACKAGE');
  verifyVersionWitness(second,{pack:secondPack,revision:second.revision,targetHash,versionId:secondId,seed,runId:second.runId});
  verifyOperationQuota(quota,now(),scope);assertInitializationWindow(pack,now(),'create');
  const prior=await surface(secondId,undefined,first.versionHash);
  if(prior.workerId!==expectedTarget.workerId||prior.databaseId!==expectedTarget.databaseId||prior.evidence!=='closed-version-inventory')fail('TARGET_CHANGED');
  for(const [id,p,n,from,until] of [[secondId,secondPack,2,second.window.from*1000,history.secondEnd]]){
   const old=await read('/workers/workers/'+prior.workerId+'/versions/'+id+'?include=modules'),at=Date.parse(old?.created_on);
   if(!Number.isFinite(at)||at<from||at>until)fail('THIRD_CREATED_TIME');
   verifyClosedVersionReadback({version:old,versionId:id,pack:p,worker:prior.worker,workerId:prior.workerId,number:n});
  }
  const d1=pack.metadata.bindings.filter(b=>b.type==='d1');
  if(d1.length!==1||d1[0].name!=='APP_NATIVE_BFF_DB'||d1[0].id!==prior.databaseId)fail('PACKAGE_TARGET');
  const candidate=buildClosedVersionRequest(pack,prior.workerId);
  await assertMain();verifyOperationQuota(quota,now(),scope);assertInitializationWindow(pack,now(),'create');
  await authorize('recover-and-deploy-closed-version',prior);
  await assertMain();verifyOperationQuota(quota,now(),scope);assertInitializationWindow(pack,now(),'create');
  report('VERSION_ONLY_INTENT');
  const r=await json('POST',candidate.path,candidate.body),id=r.result?.id;
  if(!uuid(id)||versionHash(id)===first.versionHash||id===secondId)fail('RESULT_UNKNOWN_NO_RETRY');
  report('VERSION_ONLY_ACK');
  const after=await surface(id,second.versionHash,first.versionHash);
  if(after.workerId!==prior.workerId||after.databaseId!==prior.databaseId||after.evidence!=='closed-version-inventory')fail('VERSION_TARGET_CHANGED');
  const version=await read('/workers/workers/'+prior.workerId+'/versions/'+id+'?include=modules');
  const verified=verifyClosedVersionReadback({version,versionId:id,pack,worker:after.worker,workerId:prior.workerId,number:3});
  await assertMain();report('CLOSED_VERSION_VERIFIED');return verified;
 }

 // An independently approved activation of the exact first version. This
 // does not enable a public route. Unknown API results require read-only
 // reconciliation; do not fall back to PUT, deploy=true, force, or retry.
 let activationAttempted=false;
 async function activateClosedVersion({pack,expectedTarget,versionId,witness,seed,quota,approval}={}){
  const third=witness?.kind==='zs-prod-retained-recovery-version-witness-v1',operation=third?'activate-recovered-third-version':'closed-version-deploy';
  if(third&&(env.ZS_APP_PROD_INITIALIZATION_APPROVAL!=='production-initialization-recover-and-deploy'||Number(env.GITHUB_RUN_ID)!==witness.runId)||!third&&env.ZS_APP_PROD_INITIALIZATION_APPROVAL==='production-initialization-recover-and-deploy')fail('ACTIVATION_SCOPE');
  if(mode!=='activate'||approval!=='production-initialization-deploy'||expectedTarget?.accountId!==c.account||!uuid(versionId)||!hex32(expectedTarget?.workerId)||!uuid(expectedTarget?.databaseId))fail('ACTIVATION_SCOPE');
  if(activationAttempted)fail('ACTIVATION_REPEAT_NO_RETRY');activationAttempted=true;
  const targetHash=targetCommitment(expectedTarget);
  verifyVersionWitness(witness,{pack,revision:c.revision,targetHash,versionId,seed,runId:witness?.runId});
  assertInitializationWindow(pack,now(),'activate');verifyOperationQuota(quota,now(),{operation,revision:c.revision,targetHash});
  const prior=await surface(versionId,witness.predecessorVersionHash,witness.deletedVersionHash);
  if(prior.workerId!==expectedTarget.workerId||prior.databaseId!==expectedTarget.databaseId||prior.evidence!=='closed-version-inventory')fail('TARGET_CHANGED');
  const d1=pack.metadata.bindings.filter(b=>b.type==='d1');
  if(d1.length!==1||d1[0].name!=='APP_NATIVE_BFF_DB'||d1[0].id!==prior.databaseId)fail('PACKAGE_TARGET');
  const version=await read('/workers/workers/'+prior.workerId+'/versions/'+versionId+'?include=modules');
  verifyClosedVersionReadback({version,versionId,pack,worker:prior.worker,workerId:prior.workerId,number:third?3:witness.predecessorVersionHash===undefined?1:2});
  await assertMain();verifyOperationQuota(quota,now(),{operation,revision:c.revision,targetHash});assertInitializationWindow(pack,now(),'activate');
  await authorize(operation,prior);await assertMain();verifyOperationQuota(quota,now(),{operation,revision:c.revision,targetHash});assertInitializationWindow(pack,now(),'activate');
  const requestBody={strategy:'percentage',versions:[{version_id:versionId,percentage:100}]};
  const matches=d=>uuid(d?.id)&&d.strategy==='percentage'&&Array.isArray(d.versions)&&d.versions.length===1&&d.versions[0]?.version_id===versionId&&d.versions[0].percentage===100&&typeof d.created_on==='string'&&Number.isFinite(Date.parse(d.created_on))&&Date.parse(d.created_on)>=pack.window.from*1000&&Date.parse(d.created_on)<=now();
  report('CLOSED_ACTIVATION_INTENT');
  const ack=await json('POST',script+'/deployments',requestBody);
  if(!matches(ack.result))fail('RESULT_UNKNOWN_NO_RETRY');
  report('CLOSED_ACTIVATION_ACK');
  const after=await exactPackage(pack);
  if(after.workerId!==prior.workerId||after.databaseId!==prior.databaseId||after.publicEnabled||after.previewEnabled)fail('ACTIVATION_NOT_VERIFIED');
  verifyInitialVersionInventory(await json('GET','/workers/workers/'+prior.workerId+'/versions?page=1&per_page=100'),versionId,witness.predecessorVersionHash,witness.deletedVersionHash);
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
 async function publishInitialization({pack,expectedTarget,versionId,versionWitness,activationWitness,seed,quota,approval,observed}={}){
  if(mode!=='publish'||approval!=='production-initialization-publish'||expectedTarget?.accountId!==c.account||!uuid(versionId)||!hex32(expectedTarget?.workerId)||!uuid(expectedTarget?.databaseId)||observed?.schemaVerified!==true||observed?.exclusive!==true||observed?.revision!==c.revision||observed?.closureReady!==true||observed?.ownerReady!==true)fail('PUBLICATION_SCOPE');
  if(publicationAttempted)fail('PUBLICATION_REPEAT_NO_RETRY');publicationAttempted=true;
  const targetHash=targetCommitment(expectedTarget);
  verifyVersionWitness(versionWitness,{pack,revision:c.revision,targetHash,versionId,seed,runId:versionWitness?.runId});
  assertInitializationWindow(pack,now(),'publish');verifyOperationQuota(quota,now(),{operation:'publish-initialization',revision:c.revision,targetHash});
  const exact=async expectPublic=>{
   const s=await exactPackage(pack);
   if(s.workerId!==expectedTarget.workerId||s.databaseId!==expectedTarget.databaseId||s.publicEnabled!==expectPublic||s.previewEnabled!==false||s.routesEmpty!==true||s.cronEmpty!==true)fail('PUBLICATION_SURFACE');
   verifyInitialVersionInventory(await json('GET','/workers/workers/'+s.workerId+'/versions?page=1&per_page=100'),versionId,versionWitness.predecessorVersionHash,versionWitness.deletedVersionHash);
   const list=await read(script+'/deployments'),d=list?.deployments?.[0];
   if(!Array.isArray(list?.deployments)||list.deployments.length!==1||!uuid(d?.id)||d.strategy!=='percentage'||!Array.isArray(d.versions)||d.versions.length!==1||d.versions[0]?.version_id!==versionId||d.versions[0].percentage!==100)fail('PUBLICATION_DEPLOYMENT');
   verifyActivationWitness(activationWitness,{versionWitness,deploymentHash:deploymentCommitment(d.id),seed,runId:activationWitness?.runId});
   return s;
  };
  const before=await exact(false);
  await assertMain();verifyOperationQuota(quota,now(),{operation:'publish-initialization',revision:c.revision,targetHash});assertInitializationWindow(pack,now(),'publish');
  await authorize('publish-initialization',before);
  await assertMain();verifyOperationQuota(quota,now(),{operation:'publish-initialization',revision:c.revision,targetHash});assertInitializationWindow(pack,now(),'publish');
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
 async function replaceClosed({approval,expectedPack}){
  if(mode!=='close'||approval!=='production-initialization-close')fail('CLOSE_SCOPE');
  const before=await exactPackage(expectedPack);
  if(before.publicEnabled)fail('CLOSE_ROUTE_FIRST');
  await assertMain();
  const pack=closedPackage(),form=uploadForm(pack);
  await authorize('replace-closed',before);await assertMain();report('CLOSED_REPLACEMENT_INTENT');
  await json('PUT',script,form,true);
  const after=await exactPackage(pack);
  if(after.publicEnabled||after.workerId!==before.workerId||after.databaseId!==before.databaseId)fail('CLOSE_NOT_VERIFIED');
  report('CLOSED_REPLACEMENT_VERIFIED');return true;
 }
 return {surface,exactPackage,uploadClosed,createClosedVersion,recoverClosedVersion,recoverThirdClosedVersion,activateClosedVersion,publishInitialization,closePublicRouteOnly,closePublic,replaceClosed};
}
module.exports={validateContext,uploadForm,verifyBindings,verifyContent,createTransport,inspectVersionInventory,verifySingleVersionInventory,verifyInitialVersionInventory,resolveInitialVersion,versionHash,buildClosedVersionRequest,verifyClosedVersionReadback};
