'use strict';
// GEN6: production-only transport. Not an entrypoint or dispatchable workflow.
// The caller must establish the live target, exact current main and exclusive
// approved execution. Upload leaves workers.dev closed; publication is separate.
const {spec}=require('./app-native-production-target.cjs');
const {closedPackage,nextDeploymentAction,verifyQuota}=require('./app-native-production-initialization-package.cjs');
const fail=c=>{throw Error('PRODUCTION_INIT_TRANSPORT_NO_GO_'+c)};
const hex32=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
const sha=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const repo='hitoriojisan52/zenryoku-smash-staging';
const script='/workers/scripts/'+spec.worker;
const isObject=x=>x&&typeof x==='object'&&!Array.isArray(x);
function validateContext(env,mode){
 if(!['inspect','deploy','close'].includes(mode)||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||!sha(env.GITHUB_SHA)||env.GITHUB_SHA!==env.ZS_APP_PROD_EXPECTED_SHA)fail('EXACT_MAIN');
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
function createTransport(env,mode,{fetcher=fetch,proveMain,report=()=>{},now=Date.now}={}){
 const c=validateContext(env,mode);
 if(typeof proveMain!=='function')fail('MAIN_PROOF');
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
 async function surface(){
  await assertMain();
  const w=await listOne('/workers/workers'),d=await listOne('/d1/database');
  if(w?.name!==spec.worker||!hex32(w.id)||d?.name!==spec.database||!uuid(d.uuid))fail('TARGET');
  const actual=await read('/workers/workers/'+w.id),db=await read('/d1/database/'+d.uuid),brand=await read('/workers/subdomain');
  if(actual?.id!==w.id||actual.name!==spec.worker||db?.uuid!==d.uuid||db.name!==spec.database||db.num_tables!==59||brand?.subdomain!==spec.subdomain)fail('TARGET');
  if(!isObject(actual.subdomain)||typeof actual.subdomain.enabled!=='boolean'||actual.subdomain.previews_enabled!==false)fail('SUBDOMAIN');
  // This read-only endpoint and existing account-wide list prove separate
  // routing conditions. Unknown route metadata cannot be treated as empty.
  const domains=await read('/workers/domains?service='+encodeURIComponent(spec.worker)),cron=await read(script+'/schedules'),scripts=await read('/workers/scripts');
  if(!Array.isArray(domains)||domains.length!==0||!Array.isArray(cron?.schedules)||cron.schedules.length!==0||!Array.isArray(scripts))fail('ROUTES_CRON');
  const matching=scripts.filter(s=>s.id===spec.worker);
  if(matching.length!==1||!Array.isArray(matching[0].routes)||matching[0].routes.length!==0)fail('ROUTES_UNKNOWN');
  const settings=await read(script+'/settings'),secrets=await read(script+'/secrets'),sub=await read(script+'/subdomain');
  if(!Array.isArray(settings?.bindings)||!Array.isArray(secrets)||sub?.enabled!==actual.subdomain.enabled||sub?.previews_enabled!==false)fail('SURFACE');
  return {workerId:w.id,databaseId:d.uuid,publicEnabled:sub.enabled,previewEnabled:false,routesEmpty:true,cronEmpty:true,empty:actual.deployed_on===null&&settings.bindings.length===0&&secrets.length===0,settings,secrets};
 }
 async function exactPackage(pack){
  const s=await surface();verifyBindings(pack.metadata.bindings,s.settings.bindings,s.secrets);
  await verifyContent(await request('GET',script+'/content/v2'),pack);
  if(s.settings.compatibility_date!==pack.metadata.compatibility_date)fail('COMPATIBILITY');
  return s;
 }
 // No public-enable method is exposed. Caller must separately implement and
 // approve the initial setup publication after closed upload is read back.
 async function uploadClosed({pack,observed,quota,approval}){
  if(mode!=='deploy'||nextDeploymentAction({mode,revision:c.revision,observed,approval,quota,now:now()})!=='upload-initialization-closed-route')fail('DEPLOY_SCOPE');
  const prior=await surface();
  if(!prior.empty||prior.publicEnabled||prior.databaseId!==observed.databaseId||prior.workerId!==observed.workerId)fail('TARGET_CHANGED');
  if(!pack?.metadata?.bindings?.some(b=>b.type==='d1'&&b.name==='APP_NATIVE_BFF_DB'&&b.id===prior.databaseId)||pack.metadata.bindings.some(b=>b.name==='APP_NATIVE_BUSINESS_ENABLED'&&b.text!=='false'))fail('PACKAGE_TARGET');
  await assertMain();verifyQuota(quota,now());
  report('UPLOAD_INTENT');
  await json('PUT',script,uploadForm(pack),true);
  report('UPLOAD_ACK');
  const after=await exactPackage(pack);
  if(after.publicEnabled||after.workerId!==prior.workerId||after.databaseId!==prior.databaseId)fail('POST_UPLOAD_NO_GO');
  report('CLOSED_UPLOAD_VERIFIED');
  return true;
 }
 async function closePublic({approval,expectedPack}){
  if(mode!=='close'||approval!=='production-initialization-close')fail('CLOSE_SCOPE');
  const before=await exactPackage(expectedPack);
  await assertMain();
  if(before.publicEnabled){
   report('CLOSE_ROUTE_INTENT');
   const r=await json('POST',script+'/subdomain',{enabled:false,previews_enabled:false});
   if(r.result?.enabled!==false||r.result.previews_enabled!==false)fail('RESULT_UNKNOWN_NO_RETRY');
  }
  const stopped=await exactPackage(expectedPack);
  if(stopped.publicEnabled||stopped.workerId!==before.workerId||stopped.databaseId!==before.databaseId)fail('CLOSE_NOT_VERIFIED');
  report('PUBLIC_ROUTE_CLOSED');
  return true;
 }
 async function replaceClosed({approval,expectedPack}){
  if(mode!=='close'||approval!=='production-initialization-close')fail('CLOSE_SCOPE');
  const before=await exactPackage(expectedPack);
  if(before.publicEnabled)fail('CLOSE_ROUTE_FIRST');
  await assertMain();report('CLOSED_REPLACEMENT_INTENT');
  const pack=closedPackage();await json('PUT',script,uploadForm(pack),true);
  const after=await exactPackage(pack);
  if(after.publicEnabled||after.workerId!==before.workerId||after.databaseId!==before.databaseId)fail('CLOSE_NOT_VERIFIED');
  report('CLOSED_REPLACEMENT_VERIFIED');return true;
 }
 return {surface,exactPackage,uploadClosed,closePublic,replaceClosed};
}
module.exports={validateContext,uploadForm,verifyBindings,verifyContent,createTransport};
