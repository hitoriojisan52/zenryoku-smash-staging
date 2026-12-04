'use strict';
// Fixed incident GEN50. Read-only evidence, NOT a successful version witness.
const crypto=require('node:crypto');
const {authorizeAutomatic,operations}=require('./app-native-production-initialization-auto.cjs');
const {spec}=require('./app-native-production-target.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {verifySingleVersionInventory,verifyBindings,versionHash}=require('./app-native-production-initialization-transport.cjs');
const {verifyEmptyPages,createMainProof}=require('./app-native-production-initialization-inspect.cjs');
const prior=Object.freeze({id:47330156965,workflow:439260421,job:145031494220,revision:'17522973a01e934fe143b2747b99ef3430579fa8',targetHash:'de151acae789e817d8b40f764a45d36bd12142b61b1a1e8f2269c69f9d755667',start:Date.parse('2026-12-04T11:59:55Z'),end:Date.parse('2026-12-04T12:00:52Z')});
const fail=c=>{throw Error('PRODUCTION_ACK_RECONCILE_NO_GO_'+c)};
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const hex32=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
const empty=a=>Array.isArray(a)&&a.length===0;
function complete(b,n){
 const i=b?.result_info;
 return !!i&&i.page===1&&i.count===n&&i.total_count===n&&(i.total_pages===undefined||i.total_pages===1||n===0&&i.total_pages===0);
}
function validatePrior(r,j){
 if(r?.id!==prior.id||r.workflow_id!==prior.workflow||r.run_number!==4||r.run_attempt!==1||r.head_sha!==prior.revision||r.head_branch!=='main'||r.event!=='workflow_dispatch'||r.display_title!=='ZS production closed-version-create'||r.status!=='completed'||r.conclusion!=='failure'||r.actor?.id!==357278270||r.repository?.id!==1459765623||Date.parse(r.created_at)!==prior.start||Date.parse(r.updated_at)!==prior.end||j?.total_count!==1||j.jobs?.length!==1||j.jobs[0]?.id!==prior.job||j.jobs[0].run_id!==prior.id||j.jobs[0].head_sha!==prior.revision||j.jobs[0].conclusion!=='failure'||!j.jobs[0].steps?.some(s=>s.name==='Execute exact approved production operation'&&s.conclusion==='failure'))fail('PRIOR_RUN');
}
function verifyVersion(v,id,databaseId,readSource){
 if(v?.id!==id||v.number!==1||!empty(v.urls)||v.main_module!=='d1-staging/app-native/production-initialization-worker.generated.mjs'||v.compatibility_date!=='2026-11-24'||v.cache_options?.enabled!==false||!Array.isArray(v.bindings))fail('VERSION_SHAPE');
 const t=Date.parse(v.created_on);
 if(!Number.isFinite(t)||t<prior.start||t>prior.end)fail('CREATED_TIME');
 const b=v.bindings,plain=n=>b.find(x=>x.name===n&&x.type==='plain_text')?.text,from=Number(plain('ZS_APP_PROD_INIT_FROM')),until=Number(plain('ZS_APP_PROD_INIT_UNTIL')),login=plain('LINE_LOGIN_CHANNEL_ID');
 if(!Number.isSafeInteger(from)||!Number.isSafeInteger(until)||until-from!==1800||from*1000<prior.start||from*1000>t||!/^\d{5,20}$/.test(login||'')||['2012602642','2012771887','2012782629','2012596717'].includes(login))fail('WINDOW');
 const expectedPlain={APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'false',APP_NATIVE_SETUP_ENABLED:'true',APP_NATIVE_BFF_ORIGIN:spec.origin,LINE_LOGIN_CHANNEL_ID:login,ZS_APP_PRODUCTION_REVISION:prior.revision,ZS_APP_PRODUCTION_SETUP_MODE:'active',ZS_APP_PRODUCTION_INITIALIZATION_ENABLED:'true',ZS_APP_PROD_INIT_FROM:String(from),ZS_APP_PROD_INIT_UNTIL:String(until)};
 const names=['APP_NATIVE_LINE_CHANNEL_SECRET','APP_NATIVE_AUTH_KEY_HEX','APP_NATIVE_AUDIT_HMAC_KEY','PHASE39_BOOTSTRAP_KEY','PHASE39_BOOTSTRAP_SUB_SHA256'];
 verifyBindings([{name:'APP_NATIVE_BFF_DB',type:'d1',id:databaseId},...Object.entries(expectedPlain).map(([name,text])=>({name,type:'plain_text',text})),...names.map(name=>({name,type:'secret_text'})),{name:'ZS_APP_PROD_INIT_RATE',type:'ratelimit',namespace_id:'51701',simple:{limit:20,period:60}}],b,b.filter(x=>x.type==='secret_text').map(({name,type})=>({name,type})));
 const generated=new Set(['production-initialization-worker','production-initialization-auth','production-initialization-screen','production-rich-menu-tabs','production-rich-menu','production-line-messaging'].map(x=>'d1-staging/app-native/'+x+'.generated.mjs'));
 if(!Array.isArray(v.modules)||v.modules.length<generated.size||v.modules.length>160||new Set(v.modules.map(x=>x.name)).size!==v.modules.length)fail('MODULES');
 let total=0,original=0;const entries=[];
 for(const m of v.modules){
  if(!/^d1-staging\/[A-Za-z0-9_./-]+\.mjs$/.test(m.name||'')||m.name.includes('..')||m.content_type!=='application/javascript+module'||typeof m.content_base64!=='string'||m.content_base64.length>4*1024*1024)fail('MODULE_SHAPE');
  const buf=Buffer.from(m.content_base64,'base64');total+=buf.length;
  if(!buf.length||buf.toString('base64')!==m.content_base64||total>3*1024*1024)fail('MODULE_CONTENT');
  if(m.name.endsWith('.generated.mjs')){if(!generated.delete(m.name))fail('GENERATED_NAME')}
  else {if(!buf.equals(Buffer.from(readSource(m.name),'utf8')))fail('SOURCE_MISMATCH');original++}
  entries.push([m.name,hash(buf)]);
 }
 if(generated.size||original<1)fail('MODULES');
 return {versionHash:versionHash(id),packageDigest:hash(JSON.stringify(entries.sort())),window:{from,until},moduleCount:entries.length,originalModulesMatched:original,generatedModulesVerified:false,secretValuesVerified:false};
}
async function inspect({env,req,proveMain,fetcher=fetch,readSource,report=()=>{}}){
 const account=env.ZS_APP_PROD_ACCOUNT_ID,token=env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken=env.ZS_APP_PROD_ZONE_READ_TOKEN;
 if(req?.operation!==operations.reconcile||req.revision!==env.GITHUB_SHA||env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true'||env.ZS_APP_PROD_ZONE_SCOPE_CONFIRMED!=='true'||!hex32(account)||account==='5817f07a73dbb56011012074ce1b11c5'||![token,zoneToken].every(x=>/^\S{20,500}$/.test(x||''))||!await proveMain(req.revision))fail('CONFIG');
 const root='https://api.cloudflare.com/client/v4/',base=root+'accounts/'+account+'/',script='workers/scripts/'+spec.worker;
 const requested=new Set();
 const get=async(p,zone=false)=>{
  const url=zone?root+p:base+p;
  if(requested.has(url)||requested.size>=15)fail('READ_REPEAT');requested.add(url);
  let r,b;try{r=await fetcher(url,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+(zone?zoneToken:token),accept:'application/json'},signal:AbortSignal.timeout(15000)});if(r?.ok!==true||r.redirected!==false)fail('HTTP');b=await r.json()}catch{fail('HTTP')}
  if(b?.success!==true||!Object.hasOwn(b,'result')||b.errors!=null&&!empty(b.errors))fail('RESPONSE');return b;
 };
 const wl=await get('workers/workers?page=1&per_page=100'),dl=await get('d1/database?page=1&per_page=100');
 if(!complete(wl,1)||!complete(dl,1)||wl.result?.length!==1||dl.result?.length!==1)fail('TARGET_INVENTORY');
 const w=wl.result[0],d=dl.result[0];
 if(w.name!==spec.worker||!hex32(w.id)||d.name!==spec.database||!uuid(d.uuid)||targetCommitment({accountId:account,workerId:w.id,databaseId:d.uuid})!==prior.targetHash)fail('TARGET');
 const workerPath='workers/workers/'+w.id,actual=(await get(workerPath)).result,db=(await get('d1/database/'+d.uuid)).result,brand=(await get('workers/subdomain')).result;
 if(actual.id!==w.id||actual.name!==spec.worker||db.uuid!==d.uuid||db.name!==spec.database||db.num_tables!==59||brand.subdomain!==spec.subdomain)fail('TARGET');
 if(actual.deployed_on!==null||actual.subdomain?.enabled!==false||actual.subdomain?.previews_enabled!==false||actual.observability?.enabled!==false||actual.logpush!==false)fail('CLOSURE');
 const domains=(await get('workers/domains?service='+encodeURIComponent(spec.worker))).result,cron=(await get(script+'/schedules')).result,scripts=(await get('workers/scripts')).result;
 if(!empty(domains)||!empty(cron?.schedules)||!Array.isArray(scripts)||scripts.length>1||scripts.some(s=>s.id!==spec.worker||s.routes!=null&&!empty(s.routes)))fail('ROUTES');
 const zones=await get('zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal',true);
 if(!empty(zones.result)||!complete(zones,0))fail('ZONES');
 await verifyEmptyPages({account,token,fetcher});
 report('CLOSED_SURFACE',{legacyListed:scripts.length===1,deployedOnNull:true,publicEnabled:false,previewEnabled:false});
 const inventory=await get(workerPath+'/versions?page=1&per_page=100'),id=inventory.result?.[0]?.id;
 verifySingleVersionInventory(inventory,id);
 if(inventory.result[0].number!==1)fail('VERSION_NUMBER');
 const deployment=await get(script+'/deployments?page=1&per_page=100');
 if(!empty(deployment.result?.deployments)||deployment.result_info!==undefined&&!complete(deployment,0))fail('DEPLOYMENTS');
 report('INVENTORY',{versionCount:1,deploymentCount:0});
 const version=(await get(workerPath+'/versions/'+id+'?include=modules')).result;
 const proof=verifyVersion(version,id,d.uuid,readSource);
 if(!await proveMain(req.revision))fail('MAIN_CHANGED');
 return {state:'ack-version-read-only-evidence',priorRun:prior.id,revision:req.revision,targetHash:prior.targetHash,...proof,publicEnabled:false,deploymentAllowed:false,publicationAllowed:false,versionWitnessIssued:false};
}
async function run({env,event,proveMain,fetcher=fetch,githubFetcher=fetch,readSource,report}){
 const req=await authorizeAutomatic({env,event,operation:operations.reconcile,proveMain,fetcher:githubFetcher});
 const get=async path=>{const r=await githubFetcher('https://api.github.com/repos/hitoriojisan52/zenryoku-smash-staging'+path,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});if(!r.ok||r.redirected!==false||r.headers.get('link'))fail('PRIOR_READ');return r.json()};
 validatePrior(await get('/actions/runs/'+prior.id),await get('/actions/runs/'+prior.id+'/jobs?per_page=100'));
 return inspect({env,req,proveMain,fetcher,readSource,report});
}
if(require.main===module)(async()=>{
 const fs=require('node:fs'),{execFileSync}=require('node:child_process'),env=process.env;
 if(!env.GITHUB_EVENT_PATH||fs.statSync(env.GITHUB_EVENT_PATH).size>1024*1024)fail('EVENT');
 const result=await run({env,event:JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8')),proveMain:createMainProof(execFileSync),readSource:p=>execFileSync('git',['show',prior.revision+':'+p],{encoding:'utf8',stdio:['ignore','pipe','ignore'],maxBuffer:4*1024*1024}),report:(n,v)=>console.log('PRODUCTION_ACK_RECONCILE_'+n+' '+JSON.stringify(v))});
 console.log('PRODUCTION_ACK_RECONCILE_RESULT '+JSON.stringify(result));
})().catch(e=>{console.error(/^PRODUCTION_(ACK_RECONCILE|INIT_(AUTO|TRANSPORT|INSPECT))_NO_GO_[A-Z_]+$/.test(e?.message||'')?e.message:'PRODUCTION_ACK_RECONCILE_NO_GO_UNKNOWN');process.exitCode=1});

 // Exact GEN51 read-only result; never represent the failed creation run as success.
const ackRecordId=7411084479;
const ackResult=Object.freeze({kind:'zs-prod-ack-reconciliation-evidence-v1',priorRun:prior.id,reconciliationRun:47331439530,revision:prior.revision,targetHash:prior.targetHash,versionHash:'0874bd2d6e1f342a49ce6b092e2cb9bb01c10529f197d402db9cd0829cfc3d41',packageDigest:'2ffe99e74900597d88656896b7bf78cc548e6b232abf03cbe1e3b0e44d61a73e',window:Object.freeze({from:1796385639,until:1796387439}),moduleCount:74,originalModulesMatched:68,deploymentAllowed:false,publicationAllowed:false,versionWitnessIssued:false});
const recoveryCaps=new WeakMap();
function verifyReconciliationRecord(c,r,j){
 const repo='hitoriojisan52/zenryoku-smash-staging';
 if(c?.id!==ackRecordId||c.issue_url!=='https://api.github.com/repos/'+repo+'/issues/517'||c.author_association!=='OWNER'||c.user?.id!==357278270||c.user?.login!=='hitoriojisan52'||c.user?.type!=='User'||c.created_at!==c.updated_at||c.minimized===true||c.body!==JSON.stringify(ackResult)||Date.parse(c.created_at)!==Date.parse('2026-12-04T12:11:01Z'))fail('RECOVERY_RECORD');
 if(r?.id!==ackResult.reconciliationRun||r.workflow_id!==438950509||r.run_number!==321||r.run_attempt!==1||r.head_sha!=='3786157e10dbeb8ab94629f637685bb8b1319cdd'||r.head_branch!=='main'||r.event!=='issue_comment'||r.display_title!=='ZS preflight reconcile request 7411018613'||r.status!=='completed'||r.conclusion!=='success'||r.actor?.id!==357278270||r.repository?.id!==1459765623||r.head_repository?.id!==1459765623||r.path!=='.github/workflows/app-native-production-initialization-preflight.yml'||Date.parse(r.updated_at)!==Date.parse('2026-12-04T12:08:28Z')||Date.parse(c.created_at)<Date.parse(r.updated_at))fail('RECOVERY_READ_RUN');
 const jobs=j?.jobs,x=jobs?.find(q=>q.id===145035792562);
 if(j?.total_count!==4||jobs?.length!==4||new Set(jobs.map(q=>q.id)).size!==4||jobs.some(q=>q.run_id!==r.id||q.status!=='completed')||jobs.filter(q=>q.conclusion==='success').length!==1||jobs.filter(q=>q.conclusion==='skipped').length!==3||x?.name!=='ack_reconciliation'||x.head_sha!==r.head_sha||x.conclusion!=='success'||!x.steps?.some(s=>s.name==='Reconcile acknowledged version (GET only)'&&s.conclusion==='success'))fail('RECOVERY_READ_JOB');
 return true;
}
async function readAcknowledgedRecoveryEvidence({env,event,guard,proveMain,fetcher=fetch,clock=Date.now}){
 if(event?.inputs?.operation!=='recover-closed-version'||event.inputs.witness_record!==String(ackRecordId)||env.GITHUB_RUN_NUMBER!=='5'||env.ZS_APP_PROD_INITIALIZATION_APPROVAL!=='production-initialization-recover'||!Number.isSafeInteger(Number(env.GITHUB_RUN_ID))||Number(env.GITHUB_RUN_ID)<=ackResult.reconciliationRun||clock()<ackResult.window.until*1000||!await proveMain(env.GITHUB_SHA))fail('RECOVERY_SCOPE');
 const get=async path=>{const r=await fetcher('https://api.github.com/repos/hitoriojisan52/zenryoku-smash-staging'+path,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});if(!r.ok||r.redirected!==false||r.headers.get('link'))fail('RECOVERY_READ');return r.json()};
 const old=await get('/actions/runs/'+prior.id);
 validatePrior(old,await get('/actions/runs/'+prior.id+'/jobs?per_page=100'));
 const c=await get('/issues/comments/'+ackRecordId);
 verifyReconciliationRecord(c,await get('/actions/runs/'+ackResult.reconciliationRun),await get('/actions/runs/'+ackResult.reconciliationRun+'/jobs?per_page=100'));
 if(clock()<Date.parse(c.created_at))fail('RECOVERY_RECORD');
 if(await guard.verifyRecoveryPredecessor(old)!==true||await proveMain(env.GITHUB_SHA)!==true)fail('RECOVERY_SCOPE');
 const cap=Object.freeze({...ackResult});
 recoveryCaps.set(cap,{env,revision:env.GITHUB_SHA,runId:env.GITHUB_RUN_ID});return cap;
}
function assertAcknowledgedRecoveryEvidence(cap,env,now){
 const p=cap&&recoveryCaps.get(cap);
 if(!p||p.env!==env||p.revision!==env.GITHUB_SHA||p.runId!==env.GITHUB_RUN_ID||!Number.isFinite(now)||now<ackResult.window.until*1000)fail('RECOVERY_PROOF');
 return true;
}

module.exports={validatePrior,verifyVersion,inspect,prior,ackRecordId,ackResult,verifyReconciliationRecord,readAcknowledgedRecoveryEvidence,assertAcknowledgedRecoveryEvidence};
