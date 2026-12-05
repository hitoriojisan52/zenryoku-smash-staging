'use strict';
// GEN126: separately approved read-only reconciliation of failed initialization
// run 15. Never reuse an upload permit, run 11 diagnostic permit, or write API.
const {createHash}=require('node:crypto');
const {createClient,targetHash,pins,validateVersion,versionHash}=require('./app-native-production-version-reset.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {verifyRetainedStandardInventory,verifyStandardDeploymentList,standardBindings}=require('./app-native-production-initialization-transport.cjs');
const {closedPackage,deploymentCommitment}=require('./app-native-production-initialization-package.cjs');
const {createReadFence,complete}=require('./app-native-production-upload-diagnostic.cjs');
const {createMainProof}=require('./app-native-production-initialization-inspect.cjs');
const {spec}=require('./app-native-production-target.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',workflow='.github/workflows/app-native-production-closure-diagnostic.yml',owner=repo.split('/')[0],ownerId=357278270,repositoryId=1459765623;
const priorRun=47515119335,priorRevision='f8a26550266a5c8940195c0d7f9e39f73f7eb872',approvalRecord=7437364241;
const init=Object.freeze({hash:'38ae72a42d34ae5f2240d5f3c5aeaafb0b8c88594bda9542d60ce6a02620ea79',digest:'64d764d84aac7f03d52b0c1cefcf031a2c043a8f6c70d56110332200babf5b15',revision:priorRevision,number:3,from:1796468268,until:1796470068});
const originalDeployment='1229dfff42868b7ef191e68eb79ba80c66e72075e5917fee76306078e003f818';
const fail=c=>{throw Error('PRODUCTION_CLOSURE_DIAGNOSTIC_NO_GO_'+c)};
const pos=n=>Number.isSafeInteger(n)&&n>0;
const hex32=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s);
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s);
const empty=a=>Array.isArray(a)&&a.length===0;
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const known=new Set(['APP_NATIVE_BFF_DB','APP_NATIVE_BFF_ENABLED','APP_NATIVE_BUSINESS_ENABLED','APP_NATIVE_SETUP_ENABLED','APP_NATIVE_BFF_ORIGIN','LINE_LOGIN_CHANNEL_ID','ZS_APP_PRODUCTION_REVISION','ZS_APP_PRODUCTION_SETUP_MODE','ZS_APP_PRODUCTION_INITIALIZATION_ENABLED','ZS_APP_PROD_INIT_FROM','ZS_APP_PROD_INIT_UNTIL','APP_NATIVE_LINE_CHANNEL_SECRET','APP_NATIVE_AUTH_KEY_HEX','APP_NATIVE_AUDIT_HMAC_KEY','PHASE39_BOOTSTRAP_KEY','PHASE39_BOOTSTRAP_SUB_SHA256','ZS_APP_PROD_INIT_RATE']);
const knownTypes=new Set(['plain_text','secret_text','d1','ratelimit']);
function summarizeBindings(a){
 if(!Array.isArray(a))return {state:a===undefined?'missing':'invalid',count:null,known:[],unknownCount:null};
 if(a.length>128||a.some(b=>!b||typeof b.name!=='string'||typeof b.type!=='string')||new Set(a.map(b=>b.name)).size!==a.length)return {state:'invalid',count:null,known:[],unknownCount:null};
 return {state:a.length?'nonempty':'empty',count:a.length,known:a.filter(b=>known.has(b.name)).map(b=>({name:b.name,type:knownTypes.has(b.type)?b.type:'other'})).sort((x,y)=>x.name.localeCompare(y.name)),unknownCount:a.filter(b=>!known.has(b.name)).length};
}
function inventoryState(v,d,clock=Date.now,retainedHash=pins[1].hash,initHash=init.hash,priorDeployment=originalDeployment){
 const n=v?.result?.length;
 if(![2,3].includes(n))fail('VERSION_INVENTORY');
 const a=v.result,i=v.result_info;
 // Same positive pagination evidence as the already verified standard closure
 // transport. A list may omit urls; every individual version must prove [].
 if(v.success!==true||!i||typeof i!=='object'||Array.isArray(i)||a.some(x=>!uuid(x?.id)||x.urls!==undefined&&!empty(x.urls))||new Set(a.map(x=>x.id)).size!==n)fail('VERSION_INVENTORY');
 const allowed={page:x=>x===1,count:x=>x===n,total_count:x=>x===n,total_pages:x=>x===1,per_page:x=>Number.isSafeInteger(x)&&x>=n&&x<=100};
 if(Object.entries(allowed).some(([k,ok])=>Object.hasOwn(i,k)&&!ok(i[k]))||!(i.total_count===n||i.total_pages===1&&i.page===1&&i.count===n))fail('VERSION_INVENTORY');
 const old=a.find(x=>versionHash(x.id)===retainedHash),initial=a.find(x=>versionHash(x.id)===initHash),fresh=a.find(x=>x!==old&&x!==initial);
 if(old?.number!==2||initial?.number!==3||n===3&&fresh?.number!==4||n===2&&fresh!==undefined)fail('VERSION_PINS');
 const ds=d?.result?.deployments;
 if(d?.success!==true||!Array.isArray(ds)||![1,2].includes(ds.length)||ds.length===2&&!fresh)fail('DEPLOYMENT_INVENTORY');
 if(d.result_info!==undefined){const i=d.result_info;if(!i||i.total_count!==ds.length&&!(i.page===1&&i.count===ds.length&&i.total_pages===1)||Object.hasOwn(i,'page')&&i.page!==1||Object.hasOwn(i,'count')&&i.count!==ds.length||Object.hasOwn(i,'total_count')&&i.total_count!==ds.length||Object.hasOwn(i,'total_pages')&&i.total_pages!==1)fail('DEPLOYMENT_INVENTORY');}
 const previous=verifyStandardDeploymentList({success:true,result:{deployments:[ds.at(-1)]}},initial.id);
 if(deploymentCommitment(previous.id)!==priorDeployment||Date.parse(previous.created_on)>clock())fail('DEPLOYMENT_PIN');
 let latest=previous;
 if(ds.length===2){
  latest=verifyStandardDeploymentList({success:true,result:{deployments:[ds[0]]}},fresh.id);
  if(latest.id===previous.id||Date.parse(latest.created_on)<Date.parse(previous.created_on)||Date.parse(latest.created_on)<Date.parse('2026-12-05T11:34:32Z')||Date.parse(latest.created_on)>clock())fail('DEPLOYMENT_TIME');
 }
 return {old:old.id,initial:initial.id,fresh:fresh?.id??null,activeVersion:ds.length===2?4:3,versions:n,deployments:ds.length};
}
function closedContent(v,id,clock=Date.now){
 const pack=closedPackage(),m=v?.modules;
 const validTime=Number.isFinite(Date.parse(v?.created_on))&&Date.parse(v.created_on)>=Date.parse('2026-12-05T11:34:32Z')&&Date.parse(v.created_on)<=clock();
 return v?.id===id&&v?.number===4&&empty(v.urls)&&validTime&&v.main_module===pack.main&&v.compatibility_date===pack.metadata.compatibility_date&&(v.compatibility_flags===undefined||empty(v.compatibility_flags))&&Array.isArray(m)&&m.length===1&&m[0].name===pack.main&&m[0].content_type==='application/javascript+module'&&m[0].content_base64===Buffer.from(pack.modules[pack.main],'utf8').toString('base64');
}
async function inspectOnly({account,token,zoneToken,authorize,fetcher=fetch,clock=Date.now,report=()=>{},onTarget}={}){
 if(typeof authorize!=='function'||onTarget!==undefined&&typeof onTarget!=='function'||await authorize()!==true)fail('AUTHORIZATION');
 const request=createClient({account,token,zoneToken,closureReadOnly:true,clock,fetcher:createReadFence({account,fetcher,report}),report:name=>{if(/^REST_[A-Z0-9_]+$/.test(name))report(name,{})}});
 const get=(path,zone=false)=>request({method:'GET',path,zone});
 const w=complete(await get('workers/workers?page=1&per_page=100'),1)[0],d=complete(await get('d1/database?page=1&per_page=100'),1)[0];
 if(w?.name!==spec.worker||!hex32(w.id)||d?.name!==spec.database||!uuid(d.uuid)||targetCommitment({accountId:account,workerId:w.id,databaseId:d.uuid})!==targetHash)fail('TARGET');
 const wp='workers/workers/'+w.id,sp='workers/scripts/'+spec.worker;
 const worker=(await get(wp)).result,brand=(await get('workers/subdomain')).result;
 if(worker?.id!==w.id||worker.name!==spec.worker||brand?.subdomain!==spec.subdomain||typeof worker.subdomain?.enabled!=='boolean'||typeof worker.subdomain?.previews_enabled!=='boolean'||!Number.isFinite(Date.parse(worker.deployed_on)))fail('TARGET');
 report('TARGET_SURFACE',{publicEnabled:worker.subdomain.enabled,previewEnabled:worker.subdomain.previews_enabled});
 if(worker.subdomain.enabled||worker.subdomain.previews_enabled||worker.observability?.enabled!==false||worker.logpush!==false)fail('CLOSURE_UNCONFIRMED');
 if(!empty((await get('workers/domains?service='+encodeURIComponent(spec.worker))).result)||!empty((await get(sp+'/schedules')).result?.schedules))fail('ROUTES');
 const scripts=(await get('workers/scripts')).result;
 if(!Array.isArray(scripts)||scripts.length!==1||scripts.some(s=>s.id!==spec.worker||s.routes!=null&&!empty(s.routes)))fail('LEGACY');
 complete(await get('zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal',true),0);
 complete(await get('pages/projects?page=1&per_page=10'),0);
 const v=await get(wp+'/versions?page=1&per_page=100'),dps=await get(sp+'/deployments?page=1&per_page=100');
 const inv=inventoryState(v,dps,clock);
 report('INVENTORY',{activeVersion:inv.activeVersion,versions:inv.versions,deployments:inv.deployments});
 const getVersion=async id=>(await get(wp+'/versions/'+id+'?include=modules')).result;
 const retained=await getVersion(inv.old),initial=await getVersion(inv.initial);
 validateVersion({...retained,bindings:standardBindings(retained.bindings)},inv.old,pins[1],d.uuid,clock());
 // Only explicit omission allows the same immutable version's documented
 // alternative GET, not null, malformed or conflicting values. At most one
 // alternate request keeps the existing 20-GET fence even with #4 present.
 let alternativeUsed=false;
 const bindingsFor=async(v,id,number)=>{
  if(!v||Object.hasOwn(v,'bindings')||alternativeUsed)return v?.bindings;
  alternativeUsed=true;
  const alt=(await get(sp+'/versions/'+id)).result;
  if(alt?.id!==id||alt.number!==number||!Array.isArray(alt.resources?.bindings))fail('VERSION_BINDINGS_UNVERIFIED');
  return alt.resources.bindings;
 };
 validateVersion({...initial,bindings:standardBindings(await bindingsFor(initial,inv.initial,3))},inv.initial,init,d.uuid,clock());
 const fresh=inv.fresh?await getVersion(inv.fresh):null;
 const codeMatches=fresh?closedContent(fresh,inv.fresh,clock):false;
 const versionBindings=summarizeBindings(fresh?await bindingsFor(fresh,inv.fresh,4):undefined);
 const settings=(await get(sp+'/settings')).result,secrets=(await get(sp+'/secrets')).result,sub=(await get(sp+'/subdomain')).result;
 if(sub?.enabled!==false||sub?.previews_enabled!==false)fail('CLOSURE_UNCONFIRMED');
 const settingBindings=summarizeBindings(settings?.bindings),secretBindings=summarizeBindings(secrets);
 const bindingNamesMatch=['empty','nonempty'].includes(settingBindings.state)&&['empty','nonempty'].includes(secretBindings.state)&&settingBindings.unknownCount===0&&secretBindings.unknownCount===0&&settingBindings.known.every(b=>knownTypes.has(b.type))&&secretBindings.known.every(b=>b.type==='secret_text')&&JSON.stringify(settingBindings.known.filter(b=>b.type==='secret_text').map(b=>b.name))===JSON.stringify(secretBindings.known.map(b=>b.name));
 const compatibilityMatches=settings?.compatibility_date===closedPackage().metadata.compatibility_date;
 if(await authorize()!==true)fail('AUTHORIZATION');
 if(onTarget)onTarget(Object.freeze({accountId:account,workerId:w.id,databaseId:d.uuid,activeVersionId:inv.activeVersion===4?inv.fresh:inv.initial}));
 const fullyClosed=inv.activeVersion===4&&codeMatches&&versionBindings.state==='empty'&&settingBindings.state==='empty'&&secretBindings.state==='empty'&&compatibilityMatches;
 return {state:fullyClosed?'closed-artifact-and-surface-verified':'read-only-observation-needs-review',targetHash,priorRun,versions:inv.versions,deployments:inv.deployments,activeVersion:inv.activeVersion,retainedContentVerified:true,initialContentVerified:true,closedCodeMatches:codeMatches,versionBindings,settingBindings,secretBindings,bindingNamesMatch,compatibilityMatches,publicEnabled:false,previewEnabled:false,rowsRead:0,rowsWritten:0,publicationAllowed:false,deploymentAllowed:false,registrationVerified:false};
}
async function authorization({env,event,proveMain,fetcher=fetch,clock=Date.now}={}){
 const revision=env.GITHUB_SHA,id=Number(event?.inputs?.permit_record),runId=Number(env.GITHUB_RUN_ID),runNumber=Number(env.GITHUB_RUN_NUMBER);
 if(env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repositoryId)||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='diagnose'||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_ACTOR!==owner||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==revision||!/^[a-f0-9]{40}$/.test(revision||'')||event?.repository?.id!==repositoryId||event.sender?.id!==ownerId||event.sender.login!==owner||event.inputs.expected_sha!==revision||!['main','refs/heads/main'].includes(event.ref)||!pos(id)||!pos(runId)||!pos(runNumber)||env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true'||env.ZS_APP_PROD_ZONE_SCOPE_CONFIRMED!=='true'||!/^\S{20,500}$/.test(env.GITHUB_TOKEN||''))fail('AUTHORIZATION');
 let original;
 const get=async path=>{const r=await fetcher('https://api.github.com/repos/'+repo+path,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});if(r?.ok!==true||r.redirected!==false)fail('GITHUB_READ');return r.json()};
 return async()=>{
  if(await proveMain(revision)!==true)fail('MAIN_CHANGED');
  const c=await get('/issues/comments/'+id),r=await get('/actions/runs/'+runId),p=await get('/actions/runs/'+priorRun),w=await get('/actions/workflows/app-native-production-closure-diagnostic.yml');
  if(p?.id!==priorRun||p.workflow_id!==439260421||p.run_number!==15||p.run_attempt!==1||p.head_sha!==priorRevision||p.head_branch!=='main'||p.event!=='workflow_dispatch'||p.status!=='completed'||p.conclusion!=='failure'||p.actor?.id!==ownerId||p.repository?.id!==repositoryId)fail('PRIOR_RUN');
  if(r?.id!==runId||!pos(w?.id)||w.path!==workflow||w.state!=='active'||r.workflow_id!==w.id||r.run_number!==runNumber||r.run_attempt!==1||r.head_sha!==revision||r.head_branch!=='main'||r.event!=='workflow_dispatch'||![workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path)||r.status!=='in_progress'||r.conclusion!==null||r.actor?.id!==ownerId||r.repository?.id!==repositoryId||r.head_repository?.id!==repositoryId)fail('RUN');
  if(c?.id!==id||c.issue_url!=='https://api.github.com/repos/'+repo+'/issues/517'||c.author_association!=='OWNER'||c.user?.id!==ownerId||c.user.login!==owner||c.user.type!=='User'||c.created_at!==c.updated_at||c.minimized===true||typeof c.body!=='string'||c.body.length>2048)fail('PERMIT');
  let permit;try{permit=JSON.parse(c.body)}catch{fail('PERMIT')}
  const expected={kind:'zs-prod-closure-diagnostic-permit-v1',approvalRecord,priorRun,revision,workflowId:r.workflow_id,runNumber,targetHash,validUntil:permit?.validUntil};
  const until=Date.parse(permit?.validUntil),created=Date.parse(c.created_at),now=clock();
  if(!exact(permit,Object.keys(expected))||Object.keys(expected).some(k=>permit[k]!==expected[k])||!Number.isFinite(until)||new Date(until).toISOString()!==permit.validUntil||!Number.isFinite(created)||created<Date.parse(p.updated_at)||created>now||until<=now||until-created>86400000)fail('PERMIT');
  if(original!==undefined&&original!==c.body)fail('PERMIT_CHANGED');original=c.body;
  if(await proveMain(revision)!==true||clock()>=until)fail('MAIN_CHANGED');
  return true;
 };
}
async function main(){
 const fs=require('node:fs'),{execFileSync}=require('node:child_process'),env=process.env;
 if(!env.GITHUB_EVENT_PATH||fs.statSync(env.GITHUB_EVENT_PATH).size>1024*1024)fail('EVENT');
 const event=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8'));
 const authorize=await authorization({env,event,proveMain:createMainProof(execFileSync)});
 const result=await inspectOnly({account:env.ZS_APP_PROD_ACCOUNT_ID,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken:env.ZS_APP_PROD_ZONE_READ_TOKEN,authorize,report:(name,data)=>console.log('PRODUCTION_CLOSURE_DIAGNOSTIC_PHASE '+name+' '+JSON.stringify(data))});
 console.log('PRODUCTION_CLOSURE_DIAGNOSTIC_RESULT '+JSON.stringify(result));
}
if(require.main===module)main().catch(e=>{console.error(/^PRODUCTION_[A-Z_]+_NO_GO_[A-Z_]+$/.test(e?.message||'')?e.message:'PRODUCTION_CLOSURE_DIAGNOSTIC_NO_GO_UNKNOWN');process.exitCode=1});
module.exports={inspectOnly,authorization,summarizeBindings,inventoryState,closedContent};
