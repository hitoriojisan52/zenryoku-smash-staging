'use strict';
// GEN128: newly approved single read after GEN127 postcheck failure. A single fixed SELECT,
// no personal fields in the returned result, no Worker invocation or mutation.
const {createClient,parseLimits,targetHash}=require('./app-native-production-version-reset.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {inspectOnly,inventoryState}=require('./app-native-production-closure-diagnostic.cjs');
const {createMainProof,createReadOnlyFetch}=require('./app-native-production-initialization-inspect.cjs');
const {collectQuota,verifyCombinedQuota}=require('./app-native-production-initialization-preflight.cjs');
const {buildPlan}=require('./app-native-production-schema.cjs');
const {complete}=require('./app-native-production-upload-diagnostic.cjs');
const {spec}=require('./app-native-production-target.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',workflow='.github/workflows/app-native-production-registration-evidence.yml',owner=repo.split('/')[0],ownerId=357278270,repositoryId=1459765623;
const priorRun=47526153377,priorRevision='6bff92150503519ad03aa1ecc1b77534f33aa0ac',approvalRecord=7439016802;
const fail=c=>{throw Error('PRODUCTION_REGISTRATION_EVIDENCE_NO_GO_'+c)};
const pos=n=>Number.isSafeInteger(n)&&n>0;
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const empty=a=>Array.isArray(a)&&a.length===0;
const validSubject=s=>typeof s==='string'&&/^U[0-9a-f]{32}$/i.test(s);
const openingDate='2026-12-05',maxRead=2048;
const sql="WITH s AS (SELECT singleton_key,state,generation,bootstrap_admin_member_id,opening_row_id,operation_id FROM app_setup_state LIMIT 2), m AS (SELECT member_id,line_user_id,active,is_admin FROM members LIMIT 2), l AS (SELECT row_id,ledger_date,kind,status,version,income_yen,expense_yen,balance_yen,adjustment_yen,created_by_member_id,practice_id FROM ledger_rows LIMIT 2), a AS (SELECT operation_id,operation,actor_member_id,target_id FROM operation_audit LIMIT 3) SELECT (SELECT COUNT(*) FROM s) AS setupCount,(SELECT COUNT(*) FROM m) AS memberCount,(SELECT COUNT(*) FROM l) AS ledgerCount,(SELECT COUNT(*) FROM a) AS auditCount,EXISTS(SELECT 1 FROM s WHERE singleton_key='app' AND state='ready' AND generation=2) AS setupReady,EXISTS(SELECT 1 FROM s JOIN m ON m.member_id=s.bootstrap_admin_member_id WHERE m.line_user_id=? AND m.active=1 AND m.is_admin=1) AS ownerAdmin,EXISTS(SELECT 1 FROM s JOIN l ON l.row_id=s.opening_row_id WHERE l.ledger_date='2026-12-05' AND l.kind='opening' AND l.status='confirmed' AND l.version=1 AND l.income_yen=0 AND l.expense_yen=0 AND l.balance_yen=0 AND l.adjustment_yen=0 AND l.practice_id IS NULL AND l.created_by_member_id=s.bootstrap_admin_member_id) AS openingVerified,EXISTS(SELECT 1 FROM s JOIN a ON a.actor_member_id=s.bootstrap_admin_member_id WHERE a.operation='setup.admin' AND a.target_id='app' AND a.operation_id<>s.operation_id) AND EXISTS(SELECT 1 FROM s JOIN a ON a.actor_member_id=s.bootstrap_admin_member_id WHERE a.operation='setup.opening' AND a.target_id=s.opening_row_id AND a.operation_id=s.operation_id) AS auditVerified";
function fixedBody(subject){
 if(!validSubject(subject))fail('IDENTITY_CONFIG');
 return JSON.stringify({batch:[{sql,params:[subject]}]});
}
function verifyResult(b){
 if(b?.success!==true||!(b.errors===null||b.errors===undefined||empty(b.errors))||!Array.isArray(b.result)||b.result.length!==1)fail('SQL_UNKNOWN_NO_RETRY');
 const r=b.result[0],row=r?.results?.[0],keys=['setupCount','memberCount','ledgerCount','auditCount','setupReady','ownerAdmin','openingVerified','auditVerified'];
 if(r?.success!==true||!Array.isArray(r.results)||r.results.length!==1||!exact(row,keys)||!Number.isSafeInteger(r.meta?.rows_read)||r.meta.rows_read<0||r.meta.rows_read>maxRead||r.meta?.rows_written!==0||keys.slice(0,4).some((k,i)=>!Number.isSafeInteger(row[k])||row[k]<0||row[k]>(i===3?3:2))||keys.slice(4).some(k=>![0,1].includes(row[k])))fail('SQL_METRICS_OR_SHAPE');
 const ok=row.setupCount===1&&row.memberCount===1&&row.ledgerCount===1&&row.auditCount===2&&keys.slice(4).every(k=>row[k]===1);
 return {state:ok?'registration-verified':'registration-mismatch-no-retry',setupCount:row.setupCount,memberCount:row.memberCount,ledgerCount:row.ledgerCount,auditCount:row.auditCount,setupReady:row.setupReady===1,ownerAdmin:row.ownerAdmin===1,openingVerified:row.openingVerified===1,auditVerified:row.auditVerified===1,rowsRead:r.meta.rows_read,rowsWritten:0,registrationVerified:ok};
}
// No missing rate header is treated as a numeric zero. Match the prior
// same-token global 1200/300 measurement and preserve its reserve.
function rateSample(headers,at){
 const limits=parseLimits(headers?.get('ratelimit'),['r','t']),policy=parseLimits(headers?.get('ratelimit-policy'),['q','w']);
 if(limits.size!==1||policy.size!==1||!Number.isFinite(at))fail('REST_RATE');
 const [name,v]=[...limits][0],p=policy.get(name);
 if(p?.q!==1200||p.w!==300||v.r>1200||v.r<70||v.t<=0||v.t>300)fail('REST_RATE');
 return {name,at,remaining:v.r,seconds:v.t};
}
function requireFresh(sample,now){
 if(!sample||!Number.isFinite(now)||now<sample.at||now-sample.at>500||now-sample.at>=sample.seconds*1000)fail('REST_RATE_STALE');
 return true;
}
// Report only bounded status/phase codes, never provider error text or a URL.
async function observedRead({fetcher,url,options,phase,clock,report,check}){
 let response;
 try{response=await fetcher(url,options)}catch{report('MANAGEMENT_READ_FAILED',{phase,reason:'transport'});throw Error('PRODUCTION_REGISTRATION_EVIDENCE_NO_GO_MANAGEMENT_TRANSPORT')}
 const status=response?.status;
 report('MANAGEMENT_HTTP',{phase,status:Number.isInteger(status)&&status>=100&&status<=599?status:null});
 if(check){
  if(response?.ok!==true||response.redirected!==false){report('MANAGEMENT_READ_FAILED',{phase,reason:'http'});fail('REST_RATE_HTTP')}
  try{check(response,clock());}catch{report('MANAGEMENT_READ_FAILED',{phase,reason:'rate-sample'});fail('REST_RATE')}
 }
 return response;
}
function recordSqlObservation(result,report){
 // Result is already reduced by verifyResult; explicitly prevent this
 // provisional evidence from being interpreted as completion or authority.
 report('SQL_OBSERVED_NOT_FINAL',{state:'sql-observed-not-final',setupCount:result.setupCount,memberCount:result.memberCount,ledgerCount:result.ledgerCount,auditCount:result.auditCount,setupReady:result.setupReady,ownerAdmin:result.ownerAdmin,openingVerified:result.openingVerified,auditVerified:result.auditVerified,rowsRead:result.rowsRead,rowsWritten:0,registrationVerified:false,sqlMatched:result.registrationVerified,postconditionsVerified:false,deploymentAllowed:false,publicationAllowed:false});
}
function validateClosure(v){
 const names=['APP_NATIVE_AUDIT_HMAC_KEY','APP_NATIVE_AUTH_KEY_HEX','APP_NATIVE_LINE_CHANNEL_SECRET','PHASE39_BOOTSTRAP_KEY','PHASE39_BOOTSTRAP_SUB_SHA256'];
 const same=b=>b?.state==='nonempty'&&b.count===5&&b.unknownCount===0&&Array.isArray(b.known)&&b.known.length===5&&b.known.every((x,i)=>x.name===names[i]&&x.type==='secret_text');
 if(v?.state!=='read-only-observation-needs-review'||v.targetHash!==targetHash||v.activeVersion!==4||v.versions!==3||v.deployments!==2||v.retainedContentVerified!==true||v.initialContentVerified!==true||v.closedCodeMatches!==true||v.compatibilityMatches!==true||v.bindingNamesMatch!==true||v.publicEnabled!==false||v.previewEnabled!==false||v.rowsRead!==0||v.rowsWritten!==0||v.deploymentAllowed!==false||v.publicationAllowed!==false||![v.versionBindings,v.settingBindings,v.secretBindings].every(same))fail('CLOSURE_CHANGED');
 return true;
}
async function runRegistrationRead({env,authorize,fetcher=fetch,clock=Date.now,report=()=>{}}={}){
 const account=env?.ZS_APP_PROD_ACCOUNT_ID,token=env?.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken=env?.ZS_APP_PROD_ZONE_READ_TOKEN,analytics=env?.ZS_APP_PROD_ANALYTICS_TOKEN,subject=env?.ZS_APP_PROD_OWNER_LINE_USER_ID;
 if(!/^[a-f0-9]{32}$/.test(account||'')||account==='5817f07a73dbb56011012074ce1b11c5'||![token,zoneToken,analytics].every(x=>typeof x==='string'&&/^\S{20,500}$/.test(x))||!validSubject(subject)||typeof authorize!=='function'||typeof authorize.assertLocal!=='function'||await authorize()!==true)fail('CONFIG');
 const root='https://api.cloudflare.com/client/v4/',prefix=root+'accounts/'+account+'/',workerList=prefix+'workers/workers?page=1&per_page=100';
 const started=clock(),day=new Date(started).toISOString().slice(0,10);
 const window=()=>{const n=clock();if(!Number.isFinite(n)||n<started||n-started>300000||new Date(n).toISOString().slice(0,10)!==day)fail('WINDOW');return n};
 let calls=0,querySent=false,sqlReady=false,target=null,rate=null,quota=null,managementPhase=null;
 const body=fixedBody(subject);
 const scoped=async(url,o)=>{
  if(o?.redirect!=='manual'||++calls>32)fail('HTTP_SCOPE');
  const zone=root+'zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal';
  if(o.method==='GET'&&o.body===undefined&&(url.startsWith(prefix)||url===zone)){
   if(managementPhase!==null){
    const check=url===workerList&&o.headers?.authorization==='Bearer '+token&&sqlReady?(r,at)=>{rate=rateSample(r.headers,at)}:undefined;
    return observedRead({fetcher,url,options:o,phase:managementPhase,clock,report,check});
   }
   return fetcher(url,o);
  }
  if(o.method==='POST'&&url===root+'graphql'&&o.headers?.authorization==='Bearer '+analytics&&!sqlReady&&!querySent)return fetcher(url,o); // further exact fence: createReadOnlyFetch
  if(o.method==='POST'&&target&&url===prefix+'d1/database/'+target.databaseId+'/query'&&o.headers?.authorization==='Bearer '+token&&o.body===body&&sqlReady&&!querySent){
   requireFresh(rate,window());authorize.assertLocal();verifyCombinedQuota(quota,window());
   querySent=true;report('SQL_DISPATCH',{batch:1,maxRowsRead:maxRead,rowsWrittenPlanned:0});
   return fetcher(url,o);
  }
  fail('HTTP_SCOPE');
 };
 const closure=await inspectOnly({account,token,zoneToken,authorize,fetcher:scoped,clock,report,onTarget:t=>{if(target!==null)fail('TARGET');target=t}});
 validateClosure(closure);
 if(!target||targetCommitment({accountId:target.accountId,workerId:target.workerId,databaseId:target.databaseId})!==targetHash)fail('TARGET');
 const plan=buildPlan();if(plan.digest!==require('./app-native-production-initialization-evidence.cjs').schemaDigest)fail('SCHEMA_DRIFT');
 // Reuse normal strict quota readers/fence. No NO_DATA exception for this read.
 const gate=createReadOnlyFetch(account,scoped,plan);
 quota=await collectQuota({account,token:analytics,fetcher:gate.read,clock});
 verifyCombinedQuota(quota,window());
 report('QUOTA_VERIFIED',{day,rowsRead:quota.d1.rowsRead,rowsWritten:quota.d1.rowsWritten,workerRequests:quota.worker.requests});
 const request=createClient({account,token,zoneToken,closureReadOnly:true,fetcher:scoped,clock,report:name=>{if(/^REST_[A-Z0-9_]+$/.test(name))report('MANAGEMENT_RESERVE',{phase:managementPhase,code:name})}});
 const get=async(path,zone=false,phase)=>{
  if(typeof phase!=='string'||managementPhase!==null)fail('MANAGEMENT_PHASE');
  managementPhase=phase;
  try{return await request({method:'GET',path,zone})}
  catch{report('MANAGEMENT_PHASE_STOP',{phase});fail('MANAGEMENT_POSTCHECK')}
  finally{managementPhase=null}
 };
 const workerFresh=async phase=>{const w=complete(await get('workers/workers?page=1&per_page=100',false,phase),1)[0];if(w?.id!==target.workerId||w.name!==spec.worker||!Number.isFinite(Date.parse(w.deployed_on))||w.subdomain?.enabled!==false||w.subdomain?.previews_enabled!==false)fail('TARGET_CHANGED');return true;};
 await authorize();verifyCombinedQuota(quota,window());
 sqlReady=true;await workerFresh('pre-sql-worker');requireFresh(rate,window());authorize.assertLocal();
 const pre=rate;
 let response,json;
 try{response=await scoped(prefix+'d1/database/'+target.databaseId+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body,signal:AbortSignal.timeout(15000)});if(response?.ok!==true||response.redirected!==false)fail('SQL_HTTP');json=await response.json();}catch{fail(querySent?'SQL_UNKNOWN_NO_RETRY':'SQL_PRECHECK');}
 const result=verifyResult(json);
 recordSqlObservation(result,report);
 // An explicit SQL response header must not contradict the same global policy.
 if(response.headers?.get('ratelimit')!==null){
  const l=parseLimits(response.headers?.get('ratelimit'),['r','t']);
  if(l.size!==1||!l.has(pre.name)||l.get(pre.name).r>1200||l.get(pre.name).r<70||l.get(pre.name).t>300)fail('REST_RATE');
 }
 if(response.headers?.get('ratelimit-policy')!==null){
  const p=parseLimits(response.headers?.get('ratelimit-policy'),['q','w']);
  if(p.size!==1||p.get(pre.name)?.q!==1200||p.get(pre.name)?.w!==300)fail('REST_RATE');
 }
 await workerFresh('post-sql-worker');requireFresh(rate,window());if(rate.name!==pre.name)fail('REST_RATE_CHANGED');
 sqlReady=false;
 const wp='workers/workers/'+target.workerId,sp='workers/scripts/'+spec.worker;
 const inv=inventoryState(await get(wp+'/versions?page=1&per_page=100',false,'post-sql-versions'),await get(sp+'/deployments?page=1&per_page=100',false,'post-sql-deployments'),clock);
 if(inv.activeVersion!==4||inv.fresh!==target.activeVersionId||inv.versions!==3||inv.deployments!==2)fail('TARGET_CHANGED');
 const sub=(await get(sp+'/subdomain',false,'post-sql-subdomain')).result;
 if(sub?.enabled!==false||sub?.previews_enabled!==false||!empty((await get('workers/domains?service='+encodeURIComponent(spec.worker),false,'post-sql-domains')).result)||!empty((await get(sp+'/schedules',false,'post-sql-schedules')).result?.schedules))fail('CLOSURE_CHANGED');
 await authorize();verifyCombinedQuota(quota,window());
 return {...result,targetHash,priorRun,openingDateExpected:openingDate,openingBalanceExpected:0,publicEnabled:false,previewEnabled:false,activeVersion:4,sqlBatches:1,apiCalls:calls,publicationAllowed:false,deploymentAllowed:false};
}
async function authorization({env,event,proveMain,fetcher=fetch,clock=Date.now}={}){
 const revision=env.GITHUB_SHA,id=Number(event?.inputs?.permit_record),runId=Number(env.GITHUB_RUN_ID),runNumber=Number(env.GITHUB_RUN_NUMBER);
 if(env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repositoryId)||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='diagnose'||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_ACTOR!==owner||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==revision||!/^[a-f0-9]{40}$/.test(revision||'')||event?.repository?.id!==repositoryId||event.sender?.id!==ownerId||event.sender.login!==owner||event.inputs.expected_sha!==revision||!['main','refs/heads/main'].includes(event.ref)||!pos(id)||!pos(runId)||!pos(runNumber)||env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true'||env.ZS_APP_PROD_ZONE_SCOPE_CONFIRMED!=='true'||!/^\S{20,500}$/.test(env.GITHUB_TOKEN||''))fail('AUTHORIZATION');
 let original,lastProof=null,deadline=null;
 const get=async path=>{const r=await fetcher('https://api.github.com/repos/'+repo+path,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});if(r?.ok!==true||r.redirected!==false)fail('GITHUB_READ');return r.json()};
 const authorize=async()=>{
  lastProof=null;
  if(await proveMain(revision)!==true)fail('MAIN_CHANGED');
  const c=await get('/issues/comments/'+id),r=await get('/actions/runs/'+runId),p=await get('/actions/runs/'+priorRun),w=await get('/actions/workflows/app-native-production-registration-evidence.yml'),a=await get('/issues/comments/'+approvalRecord);
  if(a?.id!==approvalRecord||a.issue_url!=='https://api.github.com/repos/'+repo+'/issues/517'||a.author_association!=='OWNER'||a.user?.id!==ownerId||a.user.login!==owner||a.user.type!=='User'||a.created_at!==a.updated_at||a.minimized===true||!Number.isFinite(Date.parse(a.created_at))||Date.parse(a.created_at)<Date.parse(p?.updated_at)||typeof a.body!=='string'||!a.body.includes('GEN128の改善済み診断コードの統合、本番D1初期登録結果の読み取り専用再照合を承認します。'))fail('APPROVAL');
  if(p?.id!==priorRun||p.workflow_id!==442029755||p.run_number!==2||p.run_attempt!==1||p.head_sha!==priorRevision||p.head_branch!=='main'||p.event!=='workflow_dispatch'||p.status!=='completed'||p.conclusion!=='failure'||p.actor?.id!==ownerId||p.repository?.id!==repositoryId)fail('PRIOR_RUN');
  if(r?.id!==runId||!pos(w?.id)||w.path!==workflow||w.state!=='active'||r.workflow_id!==w.id||r.run_number!==runNumber||r.run_attempt!==1||r.head_sha!==revision||r.head_branch!=='main'||r.event!=='workflow_dispatch'||![workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path)||r.status!=='in_progress'||r.conclusion!==null||r.actor?.id!==ownerId||r.repository?.id!==repositoryId||r.head_repository?.id!==repositoryId)fail('RUN');
  if(c?.id!==id||c.issue_url!=='https://api.github.com/repos/'+repo+'/issues/517'||c.author_association!=='OWNER'||c.user?.id!==ownerId||c.user.login!==owner||c.user.type!=='User'||c.created_at!==c.updated_at||c.minimized===true||typeof c.body!=='string'||c.body.length>2048)fail('PERMIT');
  let permit;try{permit=JSON.parse(c.body)}catch{fail('PERMIT')}
  const expected={kind:'zs-prod-registration-evidence-permit-v2',approvalRecord,priorRun,revision,workflowId:r.workflow_id,runNumber,targetHash,validUntil:permit?.validUntil};
  const until=Date.parse(permit?.validUntil),created=Date.parse(c.created_at),now=clock();
  if(!exact(permit,Object.keys(expected))||Object.keys(expected).some(k=>permit[k]!==expected[k])||!Number.isFinite(until)||new Date(until).toISOString()!==permit.validUntil||!Number.isFinite(created)||created<Date.parse(p.updated_at)||created<Date.parse(a.created_at)||created>now||until<=now||until-created>86400000)fail('PERMIT');
  if(original!==undefined&&original!==c.body)fail('PERMIT_CHANGED');original=c.body;
  if(await proveMain(revision)!==true||clock()>=until)fail('MAIN_CHANGED');
  lastProof=clock();deadline=until;return true;
 };
 authorize.assertLocal=()=>{const now=clock();if(!Number.isFinite(lastProof)||!Number.isFinite(deadline)||now<lastProof||now-lastProof>15000||now>=deadline)fail('LOCAL_PROOF');return true;};
 return authorize;
}

async function main(){
 const fs=require('node:fs'),{execFileSync}=require('node:child_process'),env=process.env;
 if(!env.GITHUB_EVENT_PATH||fs.statSync(env.GITHUB_EVENT_PATH).size>1024*1024)fail('EVENT');
 const event=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8')),authorize=await authorization({env,event,proveMain:createMainProof(execFileSync)});
 const result=await runRegistrationRead({env,authorize,report:(name,data)=>console.log('PRODUCTION_REGISTRATION_EVIDENCE_PHASE '+name+' '+JSON.stringify(data))});
 console.log('PRODUCTION_REGISTRATION_EVIDENCE_RESULT '+JSON.stringify(result));
 if(!result.registrationVerified)process.exitCode=1;
}
if(require.main===module)main().catch(e=>{console.error(/^(?:PRODUCTION_[A-Z_]+_NO_GO_|ZS_APP_STAGE_QUOTA_PREFLIGHT_)[A-Z_]+$/.test(e?.message||'')?e.message:'PRODUCTION_REGISTRATION_EVIDENCE_NO_GO_UNKNOWN');process.exitCode=1});
module.exports={sql,fixedBody,verifyResult,rateSample,requireFresh,validateClosure,authorization,runRegistrationRead,observedRead,recordSqlObservation};
