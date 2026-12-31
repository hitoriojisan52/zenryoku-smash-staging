'use strict';
// GEN62: offline candidate for a separately approved, one-time management
// operation. No Worker invocation, D1 SQL, deployment or route changes.
const crypto=require('node:crypto');
const {spec}=require('./app-native-production-target.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {verifyBindings,inspectVersionInventory,verifySingleVersionInventory,verifyInitialVersionInventory}=require('./app-native-production-initialization-transport.cjs');
const {createMainProof}=require('./app-native-production-initialization-inspect.cjs');
const {configurationStatus}=require('./app-native-production-initialization-config.cjs');
const fail=c=>{throw Error('PRODUCTION_VERSION_RESET_NO_GO_'+c)};
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const versionHash=id=>hash('zs-prod-version-v1\n'+id);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const hex32=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
const empty=x=>Array.isArray(x)&&x.length===0;
// Live GEN63 worker-list HTTP 200: success=true, errors=null.
// Only these two explicit empty-error representations are accepted.
const noErrors=x=>x===null||empty(x);
const targetHash='de151acae789e817d8b40f764a45d36bd12142b61b1a1e8f2269c69f9d755667';
const pins=Object.freeze([
 Object.freeze({hash:'0874bd2d6e1f342a49ce6b092e2cb9bb01c10529f197d402db9cd0829cfc3d41',digest:'2ffe99e74900597d88656896b7bf78cc548e6b232abf03cbe1e3b0e44d61a73e',revision:'17522973a01e934fe143b2747b99ef3430579fa8',number:1,from:1796385639,until:1796387439}),
 Object.freeze({hash:'b68fd417ef74fa27ef5e5560c5943986d73d166f930925c06cdad4711116be98',digest:'505cd08df811078e189be6b3bb6b08b4722c29e33a70a6048fcdf38d295b6636',revision:'99646f27884741f2120463cafc51927be29b98c0',number:2,from:1796395988,until:1796397788})
]);
function complete(b,n){
 const i=b?.result_info;
 if(!i||!Number.isSafeInteger(n)||n<0||!Array.isArray(b.result)||b.result.length!==n)fail('INVENTORY');
 if(i.page!==1||i.count!==n||i.total_count!==n||i.total_pages!==undefined&&!(i.total_pages===1||n===0&&i.total_pages===0))fail('INVENTORY');
 return b.result;
}
function inventory(b,expected){
 if(expected.length===0){
  if(inspectVersionInventory(b).decision!=='verified-empty')fail('VERSIONS');
  return [];
 }
 const list=b?.result;
 if(!Array.isArray(list)||list.length!==expected.length||list.some(x=>!uuid(x?.id))||new Set(list.map(x=>x.id)).size!==list.length)fail('VERSIONS');
 const ids=expected.map(p=>{
  const m=list.filter(v=>versionHash(v.id)===p.hash&&v.number===p.number);
  if(m.length!==1)fail('VERSIONS');
  return m[0].id;
 });
 // Reuse the complete-inventory proof already exercised in GEN51/57.
 if(ids.length===2)verifyInitialVersionInventory(b,ids[1],expected[0].hash);
 else if(ids.length===1)verifySingleVersionInventory(b,ids[0]);
 else fail('VERSIONS');
 return ids;
}
function validateVersion(v,id,p,db,now){
 if(v?.id!==id||!uuid(id)||versionHash(id)!==p.hash||v.number!==p.number||!empty(v.urls)||v.main_module!=='d1-staging/app-native/production-initialization-worker.generated.mjs'||v.compatibility_date!=='2026-11-24'||v.cache_options?.enabled!==false||now<p.until*1000)fail('VERSION');
 const created=Date.parse(v.created_on);
 if(!Number.isFinite(created)||created<p.from*1000||created>=p.until*1000)fail('VERSION_TIME');
 const plain={APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'false',APP_NATIVE_SETUP_ENABLED:'true',APP_NATIVE_BFF_ORIGIN:spec.origin,LINE_LOGIN_CHANNEL_ID:'2012934945',ZS_APP_PRODUCTION_REVISION:p.revision,ZS_APP_PRODUCTION_SETUP_MODE:'active',ZS_APP_PRODUCTION_INITIALIZATION_ENABLED:'true',ZS_APP_PROD_INIT_FROM:String(p.from),ZS_APP_PROD_INIT_UNTIL:String(p.until)};
 const names=['APP_NATIVE_LINE_CHANNEL_SECRET','APP_NATIVE_AUTH_KEY_HEX','APP_NATIVE_AUDIT_HMAC_KEY','PHASE39_BOOTSTRAP_KEY','PHASE39_BOOTSTRAP_SUB_SHA256'];
 if(!Array.isArray(v.bindings))fail('BINDINGS');
 verifyBindings([{name:'APP_NATIVE_BFF_DB',type:'d1',id:db},...Object.entries(plain).map(([name,text])=>({name,type:'plain_text',text})),...names.map(name=>({name,type:'secret_text'})),{name:'ZS_APP_PROD_INIT_RATE',type:'ratelimit',namespace_id:'51701',simple:{limit:20,period:60}}],v.bindings,v.bindings.filter(b=>b.type==='secret_text').map(({name,type})=>({name,type})));
 if(!Array.isArray(v.modules)||v.modules.length<1||v.modules.length>160||new Set(v.modules.map(m=>m.name)).size!==v.modules.length)fail('MODULES');
 let bytes=0;
 const entries=v.modules.map(m=>{
  if(!/^d1-staging\/[A-Za-z0-9_./-]+\.mjs$/.test(m.name||'')||m.name.includes('..')||m.content_type!=='application/javascript+module'||typeof m.content_base64!=='string'||m.content_base64.length>4*1024*1024)fail('MODULES');
  const buf=Buffer.from(m.content_base64,'base64');bytes+=buf.length;
  if(!buf.length||buf.toString('base64')!==m.content_base64||bytes>3*1024*1024)fail('MODULES');
  return [m.name,hash(buf)];
 });
 if(hash(JSON.stringify(entries.sort()))!==p.digest)fail('DIGEST');
 return true;
}
// GEN69: Cloudflare REST global limit: 1200/300s per user/account token.
// The D1 REST management docs explicitly apply that same global limit.
// Fixed D1 metadata GETs are bracketed by fresh, explicit same-token global
// policy measurements. The middle response never supplies an inferred sample.
// No borrowing between credentials, no assumption that an invalid header
// is missing, and no substitution for Worker/D1 invocation analytics.
function parseLimits(header,fields){
 if(typeof header!=='string'||!header.trim())fail('REST_LIMIT_UNKNOWN');
 const out=new Map();
 for(const item of header.split(',')){
  const m=/^\s*"([^"\\]+)"\s*;(.*)$/.exec(item.trim());
  if(!m||out.has(m[1]))fail('REST_LIMIT_UNKNOWN');
  const v={};
  for(const p of m[2].split(';')){
   const a=/^\s*([a-z])\s*=\s*(\d+)\s*$/.exec(p);
   if(!a||!fields.includes(a[1])||Object.hasOwn(v,a[1])||!Number.isSafeInteger(Number(a[2])))fail('REST_LIMIT_UNKNOWN');
   v[a[1]]=Number(a[2]);
  }
  if(fields.some(k=>!Object.hasOwn(v,k)))fail('REST_LIMIT_UNKNOWN');
  out.set(m[1],v);
 }
 return out;
}
function remaining(header){return Math.min(...[...parseLimits(header,['r','t']).values()].map(x=>x.r))}
function createRestBudget({clock=Date.now,budget=60,report=()=>{}}={}){
 if(budget!==60||typeof clock!=='function')fail('CONFIG');
 const observed=new Map();
 let pending=null;
 const fresh=(p,now)=>!!p&&Number.isFinite(now)&&now>=p.at&&now-p.at<=500&&[...p.limits.values()].every(x=>now-p.at<x.t*1000);
 const room=(p,calls)=>Math.min(...[...p.limits.values()].map(x=>x.r))-(calls-p.calls);
 const globalOnly=(limits,policy)=>{
  if(!policy||limits.size!==1||policy.size!==1)return false;
  const [name,v]=[...limits][0],p=policy.get(name);
  return p?.q===1200&&p.w===300&&v.r<=1200&&v.t<=300;
 };
 const enough=(r,calls)=>{if(r<budget-calls+10)fail('REST_LIMIT')};
 const beforeD1=({credential,calls,path})=>{
  const p=observed.get(credential);
  if(pending||credential!=='bootstrap'||!fresh(p,clock())||!p.global||p.method!=='GET'||p.path!=='workers/workers?page=1&per_page=100'||p.calls!==calls-1||!d1Metadata(path))fail('REST_LIMIT_UNKNOWN');
  enough(room(p,calls),calls);
  pending={calls,path,name:[...p.limits.keys()][0],received:false};
  // The precheck is consumed at dispatch. Its value cannot authorize
  // subsequent operations, including when the D1 response crosses a reset.
  observed.delete(credential);
 };
 const finishD1=({credential,calls})=>{
  const p=observed.get(credential);
  if(credential!=='bootstrap'||!pending?.received||calls!==pending.calls+1||!fresh(p,clock())||p.calls!==calls||!p.global||p.path!=='workers/workers?page=1&per_page=100'||[...p.limits.keys()][0]!==pending.name)fail('REST_LIMIT_UNKNOWN');
  enough(room(p,calls),calls);
  pending=null;
  report('REST_LIMIT_GLOBAL_BRACKET_VERIFIED_'+calls);
 };
 const beforeDelete=({credential,calls,path})=>{
  const p=observed.get(credential);
  if(pending||credential!=='bootstrap'||!fresh(p,clock())||p.method!=='GET'||p.path!==path+'?include=modules'||p.calls!==calls-1)fail('REST_DELETE_LIMIT_UNKNOWN');
  enough(room(p,calls),calls);
  observed.delete(credential);
  report('REST_DELETE_LIMIT_VERIFIED_'+calls);
 };
 const after=({headers,credential,calls,method,path,measuredAt=clock()})=>{
  const now=clock(),raw=headers?.get('ratelimit'),policyRaw=headers?.get('ratelimit-policy');
  if(!Number.isFinite(now)||!Number.isFinite(measuredAt)||measuredAt>now)fail('REST_LIMIT_UNKNOWN');
  const middle=credential==='bootstrap'&&method==='GET'&&d1Metadata(path);
  if(middle&&(!pending||pending.path!==path||pending.calls!==calls||pending.received))fail('REST_LIMIT_UNKNOWN');
  let policy=null;
  if(policyRaw!=null){
   try{policy=parseLimits(policyRaw,['q','w'])}catch{report('REST_POLICY_INVALID_'+calls);fail('REST_LIMIT_UNKNOWN')}
   if([...policy.values()].some(p=>p.q<=0||p.w<=0))fail('REST_LIMIT_UNKNOWN');
  }
  if(raw==null){
   report('REST_LIMIT_MISSING_'+calls);
   if(!middle||policy&&(policy.size!==1||policy.get(pending.name)?.q!==1200||policy.get(pending.name)?.w!==300))fail('REST_LIMIT_UNKNOWN');
   pending.received=true;
   return;
  }
  let limits;
  try{limits=parseLimits(raw,['r','t'])}catch{report('REST_LIMIT_INVALID_'+calls);fail('REST_LIMIT_UNKNOWN')}
  if(policy&&(limits.size!==policy.size||[...limits].some(([name,v])=>!policy.has(name)||v.r>policy.get(name).q||v.t>policy.get(name).w)))fail('REST_LIMIT_UNKNOWN');
  const p={at:measuredAt,calls,limits,global:globalOnly(limits,policy),method,path};
  enough(room(p,calls),calls);
  if(middle){
   if(limits.size!==1||!limits.has(pending.name)||policy&&!p.global)fail('REST_LIMIT_UNKNOWN');
   pending.received=true;
   return;
  }
  observed.set(credential,p);
  report('REST_LIMIT_MEASURED_'+calls);
 };
 return {beforeD1,finishD1,beforeDelete,after};
}
// Fixed bounded read-only policy. Missing headers are UNKNOWN, never
// a measured reserve or mutation permit. Debit every physical call against
// all previously observed policies (even across credentials); only a new
// valid measurement can update it. All other client modes stay unchanged.
const boundedReadRates=new WeakSet();
function createBoundedReadRate(options){return createBoundedReadRateFor(options,120);}
// Dedicated exact T01 migration policy; one cumulative account-rate object
// is shared through both version phases and archive installation.
// The provider's actual global reserve and every rate header stay unchanged.
function createT01BoundedReadRate(options){return createBoundedReadRateFor(options,1100);}
function createBoundedReadRateFor({report=()=>{}}={},maxCalls){
 const known=new Map();let calls=0,missing=0;
 const before=()=>{
  if(++calls>maxCalls)fail('REST_SCOPE');
  for(const x of known.values())if(x.remaining!==null){
   if(x.remaining<=70)fail('REST_LIMIT');x.remaining--;
  }
 };
 const record=({headers,credential,status},mutationGlobal=null)=>{
  const mutation=mutationGlobal!==null;
  if((status!==200&&!(mutation&&status===201))||!['bootstrap','zone','analytics'].includes(credential)||typeof headers?.get!=='function'||headers.get('retry-after')!=null)fail('REST_READ_FAILED');
  const raw=headers.get('ratelimit'),policyRaw=headers.get('ratelimit-policy');
  const limits=raw==null?null:parseLimits(raw,['r','t']),policies=policyRaw==null?null:parseLimits(policyRaw,['q','w']);
  if(limits&&policies&&(limits.size!==policies.size||[...limits.keys()].some(n=>!policies.has(n))))fail('REST_LIMIT_UNKNOWN');
  if((limits?.size||0)>8||(policies?.size||0)>8)fail('REST_LIMIT_UNKNOWN');
  const names=new Set([...(limits?.keys()||[]),...(policies?.keys()||[])]);
  // A mutation endpoint's service policy does not establish a GET
  // reserve. The caller validates every mutation policy using the existing
  // mutationRate contract; only the named global sample updates read budget.
  if(mutation){
   if((raw==null)!==(policyRaw==null))fail('REST_LIMIT_UNKNOWN');
   if(names.has(mutationGlobal)&&(policies?.get(mutationGlobal)?.q!==1200||policies?.get(mutationGlobal)?.w!==300))fail('REST_LIMIT_UNKNOWN');
  }
  for(const name of names){
   if(mutation&&name!==mutationGlobal)continue;
   const key=JSON.stringify([credential,name]),old=known.get(key),l=limits?.get(name),p=policies?.get(name);
   if(p&&(p.q<=0||p.w<=0||old?.policy&&(p.q!==old.policy.q||p.w!==old.policy.w)))fail('REST_LIMIT_UNKNOWN');
   const policy=p||old?.policy||null;
   if(l&&(l.t<=0||policy&&(l.r>policy.q||l.t>policy.w)))fail('REST_LIMIT_UNKNOWN');
   if(l&&l.r<70||policy&&policy.q<70)fail('REST_LIMIT');
   const remaining=l?(p?l.r:Math.min(l.r,old?.remaining??l.r)):old?.remaining??null;
   if(remaining!==null&&remaining<70)fail('REST_LIMIT');
   known.set(key,{policy,remaining});
  }
  if(raw==null||policyRaw==null||mutation&&!names.has(mutationGlobal)){missing++;report('READ_RATE_UNMEASURED',{calls,missing});}
 };
 const guard=Object.freeze({before,after:x=>record(x),afterMutation:({headers,status,globalName})=>{
  if(typeof globalName!=='string'||!globalName)fail('REST_LIMIT_UNKNOWN');
  return record({headers,status,credential:'bootstrap'},globalName);
 },summary:()=>({calls,missing})});boundedReadRates.add(guard);return guard;
}
function d1Metadata(path){
 return path==='d1/database?page=1&per_page=100'||/^d1\/database\/[a-f0-9-]{36}$/.test(path);
}
function createClient({account,token,zoneToken,fetcher=fetch,budget=60,expectedPins=pins,report=()=>{},clock=Date.now,closureReadOnly=false,boundedReadRate=null}){
 if(!hex32(account)||![token,zoneToken].every(x=>/^\S{20,500}$/.test(x||''))||budget!==60)fail('CONFIG');
 let calls=0;const attempted=new Set(),approved=new Set(expectedPins.map(p=>p.hash));
 const rate=createRestBudget({clock,budget,report});
 const fixedReads=new Set(['workers/workers?page=1&per_page=100','d1/database?page=1&per_page=100','workers/subdomain','workers/domains?service='+encodeURIComponent(spec.worker),'workers/scripts','workers/scripts/'+spec.worker+'/schedules','workers/scripts/'+spec.worker+'/deployments?page=1&per_page=100','pages/projects?page=1&per_page=10']);
 if(typeof closureReadOnly!=='boolean'||boundedReadRate!==null&&(!closureReadOnly||!boundedReadRates.has(boundedReadRate)))fail('CONFIG');
 if(closureReadOnly)for(const suffix of ['settings','secrets','subdomain'])fixedReads.add('workers/scripts/'+spec.worker+'/'+suffix);
 const root='https://api.cloudflare.com/client/v4/';
 const base=root+'accounts/'+account+'/';
 const perform=async({method='GET',path,zone=false})=>{
  if(closureReadOnly&&method!=='GET')fail('REST_READ_SCOPE');
  if(!['GET','DELETE'].includes(method)||typeof path!=='string'||path.startsWith('/')||path.includes('..')||zone&&(method!=='GET'||path!=='zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal')||method==='DELETE'&&!/^workers\/workers\/[a-f0-9]{32}\/versions\/[a-f0-9-]{36}$/.test(path)||++calls>budget)fail('REST_SCOPE');
  if(!zone&&method==='GET'&&!fixedReads.has(path)&&!(closureReadOnly&&path.startsWith('workers/scripts/'+spec.worker+'/versions/')&&uuid(path.slice(('workers/scripts/'+spec.worker+'/versions/').length)))&&!/^workers\/workers\/[a-f0-9]{32}(?:\/versions\?page=1&per_page=100|\/versions\/[a-f0-9-]{36}\?include=modules)?$/.test(path)&&!/^d1\/database\/[a-f0-9-]{36}$/.test(path))fail('REST_READ_SCOPE');
  if(method==='DELETE'){
   const id=path.split('/').at(-1),h=uuid(id)?versionHash(id):null;
   if(!h||!approved.has(h)||attempted.has(h))fail('REST_DELETE_SCOPE');
   rate.beforeDelete({credential:'bootstrap',calls,path});
   attempted.add(h);
  }
  if(method==='GET'&&!zone&&d1Metadata(path)&&!boundedReadRate)rate.beforeD1({credential:'bootstrap',calls,path});
  if(boundedReadRate)boundedReadRate.before();
  report('REST_'+method+'_REQUEST_'+calls);
  let r,b;try{r=await fetcher((zone?root:base)+path,{method,redirect:'manual',headers:{authorization:'Bearer '+(zone?zoneToken:token),accept:'application/json'},signal:AbortSignal.timeout(15000)});}catch{fail(method==='DELETE'?'DELETE_RESULT_UNKNOWN':'REST_READ_FAILED')}
  const measuredAt=clock();
  if(Number.isInteger(r?.status)&&r.status>=100&&r.status<=599)report('REST_HTTP_'+r.status+'_CALL_'+calls);
  if(r?.status===429)fail('REST_LIMIT');
  if(r?.ok!==true||r.redirected!==false)fail(method==='DELETE'?'DELETE_NOT_CONFIRMED':'REST_READ_FAILED');
  try{b=await r.json()}catch{fail(method==='DELETE'?'DELETE_RESULT_UNKNOWN':'REST_READ_FAILED')}
  if(b?.success!==true||!noErrors(b.errors))fail(method==='DELETE'?'DELETE_NOT_CONFIRMED':'REST_READ_FAILED');
  if(boundedReadRate)boundedReadRate.after({headers:r.headers,credential:zone?'zone':'bootstrap',status:r.status});
  else rate.after({headers:r.headers,credential:zone?'zone':'bootstrap',calls,method,path,measuredAt});
  return b;
 };
 let busy=false,failed=false;
 return async p=>{
  if(busy||failed)fail('REST_REPEAT');
  busy=true;
  try{
   if(!boundedReadRate&&(p?.method===undefined||p.method==='GET')&&!p.zone&&d1Metadata(p.path)){
    const path='workers/workers?page=1&per_page=100';
    const before=complete(await perform({path}),1)[0];
    if(before?.name!==spec.worker||!hex32(before.id))fail('TARGET');
    const data=await perform(p);
    const after=complete(await perform({path}),1)[0];
    if(after?.name!==before.name||after.id!==before.id)fail('TARGET');
    rate.finishD1({credential:'bootstrap',calls});
    return data;
   }
   return await perform(p);
  }catch(e){failed=true;throw e}
  finally{busy=false}
 };
}
async function snapshot({account,request,expected,expectedTarget,clock}){
 const get=async(path,zone=false)=>request({path,zone});
 const w=complete(await get('workers/workers?page=1&per_page=100'),1)[0],d=complete(await get('d1/database?page=1&per_page=100'),1)[0];
 if(w?.name!==spec.worker||!hex32(w.id)||d?.name!==spec.database||!uuid(d.uuid)||targetCommitment({accountId:account,workerId:w.id,databaseId:d.uuid})!==expectedTarget)fail('TARGET');
 const wp='workers/workers/'+w.id,sp='workers/scripts/'+spec.worker;
 const worker=(await get(wp)).result,db=(await get('d1/database/'+d.uuid)).result,brand=(await get('workers/subdomain')).result;
 if(worker?.id!==w.id||worker.name!==spec.worker||worker.deployed_on!==null||worker.subdomain?.enabled!==false||worker.subdomain?.previews_enabled!==false||worker.observability?.enabled!==false||worker.logpush!==false||db?.uuid!==d.uuid||db.name!==spec.database||db.num_tables!==59||brand?.subdomain!==spec.subdomain)fail('CLOSURE_TARGET');
 if(!empty((await get('workers/domains?service='+encodeURIComponent(spec.worker))).result)||!empty((await get(sp+'/schedules')).result?.schedules))fail('ROUTES');
 const scripts=(await get('workers/scripts')).result;
 if(!Array.isArray(scripts)||scripts.length>1||scripts.some(s=>s.id!==spec.worker||s.routes!=null&&!empty(s.routes)))fail('LEGACY');
 complete(await get('zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal',true),0);
 complete(await get('pages/projects?page=1&per_page=10'),0);
 const ids=inventory(await get(wp+'/versions?page=1&per_page=100'),expected);
 if(expected.length>0||scripts.length===1){
  const b=await get(sp+'/deployments?page=1&per_page=100');
  if(!empty(b.result?.deployments)||b.result_info!==undefined&&(![0,1,undefined].includes(b.result_info.total_pages)||b.result_info.page!==1||b.result_info.count!==0||b.result_info.total_count!==0))fail('DEPLOYMENTS');
 }
 for(let i=0;i<ids.length;i++)validateVersion((await get(wp+'/versions/'+ids[i]+'?include=modules')).result,ids[i],expected[i],d.uuid,clock());
 return {workerPath:wp,databaseId:d.uuid,ids,legacyListed:scripts.length!==0};
}
// The only mutation paths are the two verified IDs. A failed response or
// readback is terminal; this executor never retries or resumes a partial run.
function createReset({account,request,authorize,clock=Date.now,report=()=>{},expectedTarget=targetHash,expectedPins=pins}){
 let attempted=false;
 return async()=>{
  if(attempted)fail('REPEAT');attempted=true;
  if(expectedPins.length!==2||expectedPins.some(p=>clock()<p.until*1000))fail('WINDOW');
  if(await authorize()!==true)fail('AUTHORIZATION');
  let state=await snapshot({account,request,expected:expectedPins,expectedTarget,clock});
  report('PRECHECK_VERIFIED');
  for(let i=0;i<2;i++){
   const id=state.ids[0];
   if(!uuid(id)||versionHash(id)!==expectedPins[i].hash)fail('VERSIONS');
   if(await authorize()!==true)fail('AUTHORIZATION');
   const path=state.workerPath+'/versions/'+id;
   validateVersion((await request({path:path+'?include=modules'})).result,id,expectedPins[i],state.databaseId,clock());
   report('VERSION_DELETE_INTENT_'+(i+1));
   const ack=await request({method:'DELETE',path});
   if(ack?.success!==true||!noErrors(ack.errors))fail('DELETE_NOT_CONFIRMED');
   report('VERSION_DELETE_ACK_'+(i+1));
   state=await snapshot({account,request,expected:expectedPins.slice(i+1),expectedTarget,clock});
   report('VERSION_DELETE_READBACK_'+(i+1));
  }
  if(await authorize()!==true)fail('AUTHORIZATION');
  return {state:state.legacyListed?'versions-deleted-legacy-present':'versions-deleted-initial-surface-candidate',versions:0,deployments:0,publicEnabled:false,initializationAuthorized:false};
 };
}
const repo='hitoriojisan52/zenryoku-smash-staging',workflow='.github/workflows/app-native-production-version-reset.yml';
async function createAuthorization({env,event,proveMain,fetcher=fetch,clock=Date.now}){
 const revision=env.GITHUB_SHA,id=Number(event?.inputs?.permit_record),runId=Number(env.GITHUB_RUN_ID);
 if(env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!=='1459765623'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_NUMBER!=='4'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='execute'||env.GITHUB_ACTOR_ID!=='357278270'||env.GITHUB_ACTOR!=='hitoriojisan52'||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==revision||!/^[a-f0-9]{40}$/.test(revision||'')||event?.repository?.id!==1459765623||event.sender?.id!==357278270||event.sender.login!=='hitoriojisan52'||event.inputs.expected_sha!==revision||!['main','refs/heads/main'].includes(event.ref)||!Number.isSafeInteger(id)||id<1||!Number.isSafeInteger(runId)||runId<1||env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true'||env.ZS_APP_PROD_ZONE_SCOPE_CONFIRMED!=='true'||!/^\S{20,500}$/.test(env.GITHUB_TOKEN||''))fail('AUTHORIZATION');
 let original;
 return async()=>{
  if(!await proveMain(revision))fail('MAIN_CHANGED');
  const get=async path=>{let r;try{r=await fetcher('https://api.github.com/repos/'+repo+path,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});if(r?.ok!==true||r.redirected!==false)fail('GITHUB_READ');return await r.json()}catch{fail('GITHUB_READ')}};
  const c=await get('/issues/comments/'+id),r=await get('/actions/runs/'+runId);
  const prior=await get('/actions/runs/47383151026');
  if(prior?.id!==47383151026||prior.workflow_id!==441160028||prior.run_number!==1||prior.run_attempt!==1||prior.head_sha!=='b7807a81d73b5e0f84fd19f2998c14a961515222'||prior.event!=='workflow_dispatch'||prior.status!=='completed'||prior.conclusion!=='failure'||prior.actor?.id!==357278270||prior.repository?.id!==1459765623)fail('PRIOR_RUN');
  const prior2=await get('/actions/runs/47385502316');
  if(prior2?.id!==47385502316||prior2.workflow_id!==441160028||prior2.run_number!==2||prior2.run_attempt!==1||prior2.head_sha!=='b97952640bde9eef5a03b7f42db18cbc5d61fd5a'||prior2.event!=='workflow_dispatch'||prior2.status!=='completed'||prior2.conclusion!=='failure'||prior2.actor?.id!==357278270||prior2.repository?.id!==1459765623)fail('PRIOR_RUN');
  const prior3=await get('/actions/runs/47387437471');
  if(prior3?.id!==47387437471||prior3.workflow_id!==441160028||prior3.run_number!==3||prior3.run_attempt!==1||prior3.head_sha!=='91fd77c0cb70e9cd8160ccdce122fa8191017d65'||prior3.event!=='workflow_dispatch'||prior3.status!=='completed'||prior3.conclusion!=='failure'||prior3.actor?.id!==357278270||prior3.repository?.id!==1459765623)fail('PRIOR_RUN');
  if(c?.id!==id||c.issue_url!=='https://api.github.com/repos/'+repo+'/issues/517'||c.author_association!=='OWNER'||c.user?.id!==357278270||c.user.login!=='hitoriojisan52'||c.user.type!=='User'||c.created_at!==c.updated_at||c.minimized===true||typeof c.body!=='string'||c.body.length>2048)fail('PERMIT');
  let p;try{p=JSON.parse(c.body)}catch{fail('PERMIT')}
  const expected={kind:'zs-prod-version-reset-permit-v1',approvalRecord:7419222187,revision,workflowId:r.workflow_id,runNumber:4,targetHash,versionHashes:pins.map(x=>x.hash),validUntil:p.validUntil};
  if(JSON.stringify(p)!==JSON.stringify(expected)||r.workflow_id!==441160028||!Number.isFinite(Date.parse(p.validUntil))||new Date(Date.parse(p.validUntil)).toISOString()!==p.validUntil||!Number.isFinite(Date.parse(c.created_at))||Date.parse(c.created_at)>clock()||Date.parse(p.validUntil)<=clock()||Date.parse(p.validUntil)-Date.parse(c.created_at)>3600000)fail('PERMIT');
  if(r?.id!==runId||r.run_number!==4||r.run_attempt!==1||r.head_sha!==revision||r.head_branch!=='main'||r.event!=='workflow_dispatch'||![workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path)||r.status!=='in_progress'||r.conclusion!==null||r.actor?.id!==357278270||r.repository?.id!==1459765623||r.head_repository?.id!==1459765623)fail('RUN');
  if(original!==undefined&&original!==c.body)fail('PERMIT_CHANGED');original=c.body;
  if(!await proveMain(revision)||Date.parse(p.validUntil)<=clock())fail('MAIN_CHANGED');
  return true;
 };
}
async function main(){
 const fs=require('node:fs'),{execFileSync}=require('node:child_process'),env=process.env;
 if(!env.GITHUB_EVENT_PATH||fs.statSync(env.GITHUB_EVENT_PATH).size>1024*1024)fail('EVENT');
 const event=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8'));
 // Existing reconstruction inputs must still be present and well formed.
 // This does not read, print, rotate or modify any secret.
 const status=configurationStatus(env);
 for(const k of ['ZS_APP_PROD_KEY_SEED','ZS_APP_PROD_LINE_LOGIN_CHANNEL_SECRET','ZS_APP_PROD_OWNER_LINE_USER_ID'])if(status[k]!=='present')fail('RECONSTRUCTION_INPUTS');
 const authorize=await createAuthorization({env,event,proveMain:createMainProof(execFileSync)});
 const request=createClient({account:env.ZS_APP_PROD_ACCOUNT_ID,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken:env.ZS_APP_PROD_ZONE_READ_TOKEN,report:n=>console.log('PRODUCTION_VERSION_RESET_PHASE '+n)});
 const result=await createReset({account:env.ZS_APP_PROD_ACCOUNT_ID,request,authorize,report:n=>console.log('PRODUCTION_VERSION_RESET_PHASE '+n)})();
 console.log('PRODUCTION_VERSION_RESET_RESULT '+JSON.stringify(result));
}
if(require.main===module)main().catch(e=>{console.error(/^PRODUCTION_[A-Z_]+_NO_GO_[A-Z_]+$/.test(e?.message||'')?e.message:'PRODUCTION_VERSION_RESET_NO_GO_UNKNOWN');process.exitCode=1});
module.exports={createReset,createClient,createBoundedReadRate,createT01BoundedReadRate,createAuthorization,validateVersion,inventory,remaining,parseLimits,createRestBudget,versionHash,snapshot,targetHash,pins};
