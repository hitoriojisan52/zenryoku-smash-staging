'use strict';
// Fixed production APAC one-shot ledger overlay. No deployment, LINE or
// configuration transport. Only the separate owner-dispatched install can
// change D1; inspect is a read-only reconciliation, never a replay.
const fs=require('node:fs'),cp=require('node:child_process'),crypto=require('node:crypto');
const m=require('./q29-stage-ledger-migration.cjs');
const catalog=require('./q29-production-ledger-catalog.cjs');
const {ledgerNamespaceSql,inspectLedgerOverlay}=require('../d1-staging/app-native/stage-ledger-rollout.mjs');
const {Q29_PRODUCTION_ORIGIN}=require('../d1-staging/app-native/production-ledger-rollout.mjs');
const {ledgerInitialRelationships,ledgerGuard}=require('../d1-staging/app-native/ledger-integrity.mjs');
const {spec}=require('./app-native-production-target.cjs'),{pins:apac}=require('./app-native-production-release-surface.cjs');
const {verifyDatabases}=require('./app-native-production-apac-migration.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {targetHash,createBoundedReadRate}=require('./app-native-production-version-reset.cjs');
const {verifyActive,verifyVersion}=require('./production-bonus-migration-diagnostic-once.cjs');
const {complete}=require('./app-native-production-upload-diagnostic.cjs');
const {collectQuota,verifyCombinedQuota}=require('./app-native-production-measured-quota.cjs');
const {rateSample,requireFresh}=require('./app-native-production-registration-evidence.cjs');
const {mutationRate,confirmBracket}=require('./app-native-production-normal-execution.cjs');
const REPO='hitoriojisan52/zenryoku-smash-staging',REPO_ID=1459765623,OWNER=357278270,ISSUE=1261;
const WORKFLOW='.github/workflows/q29-production-ledger.yml',RELEASE='.github/workflows/app-native-production-normal-closed.yml',STAGE='.github/workflows/app-native-business-stage.yml';
const BASELINE_STAGE_MAIN='e3ef5c6b80e59e6e525850a899afe80881872fcc',BASELINE_STAGE_RUN=52618070019;
// Exact acknowledged #85 upload only. The established ordinary-resume
// workflow proves the immediately preceding source run, owner permits,
// upload ACK, candidate bytes and unchanged pre/post deployment. Its
// execution revision must be newer than the immutable uploaded application.
const Q29_RESUME=Object.freeze({runNumber:86,sourceRun:52682713643,sourceRevision:'8fb832ea73510d73788f62fc028f142928381cd1',versionHash:'ec1a7ab848b7ba5355dc4af6fb9e07f863f6c1d43e84174a853ccc7fac89dc11',activeVersion:32});
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x),hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),pos=x=>typeof x==='string'&&/^[1-9][0-9]{0,14}$/.test(x),tok=x=>typeof x==='string'&&/^\S{20,500}$/.test(x);
const fail=c=>{throw Error('Q29_PRODUCTION_'+c)},need=(v,c)=>{if(!v)fail(c)};
const q=(sql,...params)=>({sql,params:params.map(x=>String(x))});
const g=(s,...p)=>ledgerGuard({prepare(sql){return {bind(...a){return q(sql,...a)}}}},s,...p);
function authorize(env,event){
 const i=event?.inputs??{};
 need(Object.keys(i).sort().join()==='active_version,expected_sha,mode,permit_record,release_run,version_hash,deployment_hash'.split(',').sort().join()&&['install','inspect'].includes(i.mode)&&sha(i.expected_sha)&&pos(i.release_run)&&pos(i.permit_record)&&hash(i.version_hash)&&hash(i.deployment_hash)&&pos(i.active_version)&&Number(i.active_version)>=32,'INPUT');
 need(env.GITHUB_ACTIONS==='true'&&env.RUNNER_ENVIRONMENT==='github-hosted'&&env.GITHUB_REPOSITORY===REPO&&env.GITHUB_REPOSITORY_ID===String(REPO_ID)&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_WORKFLOW_REF===REPO+'/'+WORKFLOW+'@refs/heads/main'&&env.GITHUB_WORKFLOW_SHA===i.expected_sha&&env.GITHUB_EVENT_NAME==='workflow_dispatch'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_ACTOR_ID===String(OWNER)&&env.GITHUB_ACTOR==='hitoriojisan52'&&pos(env.GITHUB_RUN_ID)&&env.GITHUB_SHA===i.expected_sha&&event?.sender?.id===OWNER&&event?.sender?.login==='hitoriojisan52'&&event?.repository?.id===REPO_ID&&event?.repository?.full_name===REPO&&['main','refs/heads/main'].includes(event?.ref),'OWNER');
 return Object.freeze({inputs:i,runId:env.GITHUB_RUN_ID});
}
const permitText=i=>'Q29-PRODUCTION-LEDGER-'+i.mode.toUpperCase()+'-V1 main='+i.expected_sha+' releaseRun='+i.release_run+' activeVersion='+i.active_version+' versionHash='+i.version_hash+' deploymentHash='+i.deployment_hash;
function verifyPermit(c,comment,now){
 const at=Date.parse(comment?.created_at);
 need(comment?.id===Number(c.inputs.permit_record)&&comment.user?.id===OWNER&&comment.user?.login==='hitoriojisan52'&&comment.user?.type==='User'&&comment.author_association==='OWNER'&&comment.issue_url==='https://api.github.com/repos/'+REPO+'/issues/'+ISSUE&&comment.body===permitText(c.inputs)&&comment.updated_at===comment.created_at&&Number.isFinite(at)&&at<=now&&now-at<=30*60000,'PERMIT');
}
function verifyRuns(c,release,jobs,current,prior,stage){
 const i=c.inputs,own=r=>r?.repository?.id===REPO_ID&&r.repository.full_name===REPO&&r.head_repository?.id===REPO_ID&&r.head_branch==='main'&&r.run_attempt===1&&r.actor?.id===OWNER&&r.triggering_actor?.id===OWNER&&r.event==='workflow_dispatch',ok=r=>r.status==='completed'&&r.conclusion==='success';
 need(own(release)&&ok(release)&&release.id===Number(i.release_run)&&release.path===RELEASE&&release.workflow_id===442113753&&release.head_sha===i.expected_sha&&release.run_number>84,'RELEASE');
 const deployJobs=jobs?.jobs?.filter(j=>j.name==='deploy_closed'&&ok(j)&&j.steps?.some(s=>s.name==='One approved normal deployment with exact pre/post witnesses'&&s.conclusion==='success'));
 need(jobs?.total_count===jobs?.jobs?.length&&deployJobs?.length===1,'RELEASE_JOB');
 // Do not accept an arbitrary different application SHA or infer it from
 // an input. For #86 only, the prior authenticated ACK is fixed; exact
 // candidate version, successful owner execution on current main and
 // runtime revision must all agree. All other releases retain the
 // original equality rule.
 let applicationRevision=i.expected_sha;
 if(release.run_number===Q29_RESUME.runNumber){
  const j=deployJobs[0];
  need(i.expected_sha!==Q29_RESUME.sourceRevision&&release.id!==Q29_RESUME.sourceRun&&i.version_hash===Q29_RESUME.versionHash&&Number(i.active_version)===Q29_RESUME.activeVersion&&j.run_id===release.id&&j.run_attempt===1&&j.head_sha===i.expected_sha&&Number.isSafeInteger(j.id)&&j.id>0,'RESUME_RELEASE_IDENTITY');
  applicationRevision=Q29_RESUME.sourceRevision;
 }else need(i.version_hash!==Q29_RESUME.versionHash,'RESUME_RELEASE_IDENTITY');
 need(own(current)&&current.id===Number(c.runId)&&current.path===WORKFLOW&&current.head_sha===i.expected_sha,'CURRENT');
 // History is checked even on a different permit. Exactly one install
 // attempt per fixed revision; inspection cannot consume or replay install.
 need(prior?.total_count===prior?.workflow_runs?.length&&prior.total_count<=30&&prior.workflow_runs.some(r=>r.id===current.id),'HISTORY');
 need(prior.workflow_runs.every(r=>r.id===current.id||r.status==='completed'),'BUSY');
 const previous=prior.workflow_runs.filter(r=>r.id!==current.id);
 if(i.mode==='install')need(previous.length===0,'INSTALL_CONSUMED');
 else need(previous.length===1,'INSPECT_CONSUMED_OR_NO_INSTALL');
 need(stage?.id===BASELINE_STAGE_RUN&&stage.head_sha===BASELINE_STAGE_MAIN&&stage.status==='completed'&&stage.conclusion==='success'&&stage.path==='.github/workflows/q29-stage-ledger-install.yml'&&stage.repository?.id===REPO_ID&&stage.head_repository?.id===REPO_ID&&stage.actor?.id===OWNER&&stage.triggering_actor?.id===OWNER&&stage.run_attempt===1,'STAGE_PROOF');
 return applicationRevision;
}
function fixedMain(expected){
 const git=(...a)=>cp.execFileSync('git',a,{encoding:'utf8',timeout:15000,maxBuffer:65536}).trim();
 need(git('rev-parse','HEAD')===expected&&git('ls-remote','origin','refs/heads/main')===expected+'\trefs/heads/main','MAIN_MOVED');
}
function assertQuota(q,now,day){
 verifyCombinedQuota(q,now);
 need(q.d1.day===day&&q.worker.day===day&&now-Date.parse(q.d1.observedAt)<=60000&&q.d1.rowsRead+m.MAX_READ+50000<3500000&&q.d1.rowsWritten+m.MAX_WRITE+2000<70000,'QUOTA_RESERVE');
}
async function run({env,event,fetcher=fetch,assertMain=fixedMain,measureQuota=collectQuota,clock=Date.now,report=()=>{},expectedTargetHash=targetHash}={}){
 const c=authorize(env,event),i=c.inputs,account=env.ZS_APP_PROD_ACCOUNT_ID,token=env.ZS_APP_PROD_BOOTSTRAP_TOKEN,analytics=env.ZS_APP_PROD_ANALYTICS_TOKEN,gh=env.GITHUB_TOKEN,start=clock(),day=new Date(start).toISOString().slice(0,10),inspect=i.mode==='inspect';
 need(env.GITHUB_JOB==='execute'&&['ZS_APP_PROD_FREE_CONFIRMED','ZS_APP_PROD_SCOPE_CONFIRMED','ZS_APP_PROD_ZONE_SCOPE_CONFIRMED'].every(k=>env[k]==='true')&&/^[a-f0-9]{32}$/.test(account||'')&&account!=='5817f07a73dbb56011012074ce1b11c5'&&[token,analytics,gh].every(tok)&&new Set([token,analytics,gh]).size===3,'CONFIG');
 const window=()=>{const n=clock();need(n>=start&&n-start<600000&&new Date(n).toISOString().slice(0,10)===day,'WINDOW');return n};
 const rate=createBoundedReadRate(),root='https://api.cloudflare.com/client/v4/',base=root+'accounts/'+account+'/',github='https://api.github.com/repos/'+REPO+'/',wl='workers/workers?page=1&per_page=100',sp='workers/scripts/'+spec.worker,dp='d1/database/'+apac.database;
 let reads=0,writes=0,posted=false,sent=false,calls=0,pre,workerId,permit,applicationRevision;
 async function ghGet(path){
  window();const r=await fetcher(github+path,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+gh,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});
  need(r.ok===true&&r.redirected===false&&r.headers.get('retry-after')==null,'GITHUB_READ');return r.json();
 }
 async function refresh(){assertMain(i.expected_sha);const x=await ghGet('issues/comments/'+i.permit_record);verifyPermit(c,x,window());if(permit)need(permit.body===x.body&&permit.created_at===x.created_at,'PERMIT_CHANGED');permit=x;}
 async function response(url,options,credential,{query=false,write=false}={}){
  window();need(++calls<=120,'HTTP_CAP');rate.before();
  let r;try{r=await fetcher(url,options)}catch{fail(write?'RESULT_UNKNOWN_NO_RETRY':'READ_UNKNOWN')}
  need(r?.ok===true&&r.redirected===false&&r.headers?.get('retry-after')==null,write?'RESULT_UNKNOWN_NO_RETRY':'HTTP');
  if(query){mutationRate(r.headers,pre,()=>{},0);rate.afterMutation({headers:r.headers,status:r.status,globalName:pre.name});}
  else rate.after({headers:r.headers,credential,status:r.status});
  return r;
 }
 async function cf(path){const r=await response(base+path,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)},'bootstrap'),b=await r.json();need(b?.success===true&&(b.errors==null||Array.isArray(b.errors)&&!b.errors.length),'METADATA');return {r,b};}
 function worker(b){const w=complete(b,1)[0];need(w?.name===spec.worker&&targetCommitment({accountId:account,workerId:w.id,databaseId:apac.sourceDb})===expectedTargetHash&&w.subdomain?.enabled===true&&w.subdomain?.previews_enabled===false&&w.observability?.enabled===false&&w.logpush===false&&(!workerId||workerId===w.id),'TARGET');workerId=w.id;}
 async function fresh(){const {r,b}=await cf(wl);worker(b);const v=rateSample(r.headers,window());requireFresh(v,window());return v;}
 async function surface(expected){
  const active=verifyActive((await cf(sp+'/deployments?page=1&per_page=100')).b,{versionHash:i.version_hash,deploymentHash:i.deployment_hash});
  need(sha(applicationRevision),'APPLICATION_REVISION');
  const v=(await cf(sp+'/versions/'+active)).b.result;verifyVersion(v,active,{sourceRevision:applicationRevision,activeVersion:Number(i.active_version)});
  need(!v.resources.bindings.some(b=>b.name==='APP_NATIVE_LEDGER_INTEGRITY_V1'),'CONFIG_FLAG');
  const r=await fetcher(Q29_PRODUCTION_ORIGIN+'/d1-app/v1/health',{method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(inspect&&(!r?.ok||r.redirected!==false))return 'unavailable';
  const mode=r.headers.get('x-zs-q29-ledger-mode'),b=await r.json();
  need(r.ok===true&&r.redirected===false&&r.headers.get('retry-after')==null&&r.headers.get('x-zs-q29-ledger-bridge')===catalog.bridgeMarker&&r.headers.get('x-zs-q29-source-revision')===applicationRevision&&['legacy','certified'].includes(mode)&&(!expected||mode===expected)&&b?.ok===true&&b.service==='production-normal-candidate'&&b.d1===true&&b.businessEnabled===true&&b.scheduleEnabled===true&&b.setupEnabled===false,'HEALTH');return mode;
 }
 async function measure(){const r=await measureQuota({account,token:analytics,clock:window,fetcher:(url,o)=>{need(url===root+'graphql'&&o.method==='POST'&&o.redirect==='manual'&&o.headers.authorization==='Bearer '+analytics,'ANALYTICS_SCOPE');return response(url,o,'analytics');}});assertQuota(r,window(),day);return r;}
 async function batch(plan,write=false){
  need(Array.isArray(plan)&&plan.length>0&&plan.length<=m.MAX_STATEMENTS&&plan.every(p=>Buffer.byteLength(p.sql)<=32768&&p.params.length<=100)&&Buffer.byteLength(JSON.stringify({batch:plan}))<=m.MAX_BATCH_BYTES,'SQL_SCOPE');
  if(write){need(!inspect&&!sent&&posted,'WRITE_ONCE');sent=true;}
  else need(plan.every(p=>(p.sql.startsWith('SELECT ')&&!p.sql.includes(';'))||p.sql===m.explainSql),'READ_ONLY');
  pre=await fresh();requireFresh(pre,window());verifyPermit(c,permit,window());
  const r=await response(base+dp+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({batch:plan}),signal:AbortSignal.timeout(30000)},'bootstrap',{query:true,write});
  const b=await r.json(),rs=b?.result;
  need(b?.success===true&&(b.errors==null||Array.isArray(b.errors)&&!b.errors.length)&&Array.isArray(rs)&&rs.length===plan.length,'SQL_RESULT');
  for(const [k,x] of rs.entries()){need(x?.success===true&&Array.isArray(x.results)&&Number.isSafeInteger(x.meta?.rows_read)&&x.meta.rows_read>=0&&Number.isSafeInteger(x.meta?.rows_written)&&x.meta.rows_written>=0&&(write||x.meta.rows_written===0)&&(!plan[k].sql.startsWith('SELECT CASE WHEN (')||x.results[0]?.authorized===1),'SQL_METRICS');reads+=x.meta.rows_read;writes+=x.meta.rows_written;}
  need(reads<=m.MAX_READ&&writes<=m.MAX_WRITE,'RUN_RESERVE');confirmBracket(pre,await fresh());return rs.map(x=>x.results);
 }
 try{
  await refresh();
  const release=await ghGet('actions/runs/'+i.release_run),jobs=await ghGet('actions/runs/'+i.release_run+'/jobs?filter=latest&per_page=100'),current=await ghGet('actions/runs/'+c.runId),prior=await ghGet('actions/workflows/'+WORKFLOW.split('/').at(-1)+'/runs?branch=main&event=workflow_dispatch&head_sha='+i.expected_sha+'&per_page=100'),stage=await ghGet('actions/runs/'+BASELINE_STAGE_RUN);
  applicationRevision=verifyRuns(c,release,jobs,current,prior,stage);
  const completed=Date.parse(release.updated_at),postedAt=Date.parse(permit.created_at),started=Date.parse(current.created_at);need([completed,postedAt,started].every(Number.isFinite)&&window()-completed>=120000&&postedAt>=completed&&started>=postedAt&&window()>=started,'SETTLE');
  worker((await cf(wl)).b);verifyDatabases((await cf('d1/database?page=1&per_page=100')).b);
  await measure();const mode=await surface(inspect?null:'legacy');
  if(inspect){
   const [inventory,anchor]=await batch([q(ledgerNamespaceSql),g(m.productionAnchor)]);
   need(anchor?.[0]?.authorized===1,'ANCHOR');let state=[];try{if(inspectLedgerOverlay(inventory))[state]=await batch([q(m.stateSql)]);}catch{}
   let classification=m.recoveryClass(inventory,state,mode);
   if(classification!=='STOP'){try{await batch([catalog.guardCatalog(mode)]);}catch{classification='STOP';}}
   await refresh();const after=await surface(null);await measure();
   const result={classification:after===mode?classification:'STOP',rowsRead:reads,rowsWritten:0,retryAllowed:false};report('Q29_PRODUCTION_RECOVERY_INSPECT_RESULT',result);return result;
  }
  await batch([catalog.guardCatalog('legacy')]);
  m.verifyPlan((await batch([q(m.explainSql,'[]')]))[0]);
  const plan=await m.prepareProductionInstallation(batch);
  // Reject an excessive actual open suffix before installing. The existing
  // per-operation archive bound remains; never truncate or drop old rows.
  const suffixSql="SELECT COUNT(*) AS n,COALESCE(SUM(length(CAST(json_object('row_id',row_id,'ledger_date',ledger_date,'label',label,'income_yen',income_yen,'expense_yen',expense_yen,'balance_yen',balance_yen,'confirmed_by',confirmed_by,'kind',kind,'practice_id',practice_id,'status',status,'version',version,'adjustment_yen',adjustment_yen,'item',item,'payee',payee,'receipt_file_id',receipt_file_id,'created_by_member_id',created_by_member_id,'publish_operation_id',publish_operation_id) AS BLOB))+1),0) AS bytes FROM ledger_rows WHERE status='open'";
  const open=await batch([q(suffixSql)]),o=open?.[0]?.[0];
  need(open?.[0]?.length===1&&Number.isSafeInteger(o?.n)&&o.n>=0&&Number.isSafeInteger(o.bytes)&&o.bytes>=0&&o.bytes<=256000,'OPEN_SUFFIX_REQUIRES_DESIGN');
  const at=new Date(window()).toISOString(),p=dp+'/time_travel/bookmark?timestamp='+encodeURIComponent(at);
  const a=(await cf(p)).b.result,b=(await cf(p)).b.result;
  need(typeof a?.bookmark==='string'&&/^[-A-Za-z0-9_]{10,200}$/.test(a.bookmark)&&a.bookmark===b?.bookmark,'RECOVERY_POINT');
  report('Q29_PRODUCTION_RESTORE_POINT',{at,digest:crypto.createHash('sha256').update(a.bookmark).digest('hex')});
  await refresh();await surface('legacy');await measure();assertMain(i.expected_sha);
  need(reads<m.MAX_READ/2&&writes===0,'READ_RESERVE');
  // Bind the final open-suffix check into the same atomic installation.
  plan.plan.unshift(catalog.guardCatalog('legacy'),g('(SELECT bytes FROM ('+suffixSql+'))<=256000'));
  plan.plan.push(catalog.guardCatalog('certified'));
  posted=true;report('Q29_PRODUCTION_INSTALL_INTENT_ONCE',{rows:plan.rows,statements:plan.plan.length});
  await batch(plan.plan,true);
  const [inventory,state,anchor,witness,schema]=await batch([q(ledgerNamespaceSql),q(m.stateSql),g(m.productionAnchor+' AND '+ledgerInitialRelationships),m.sourceGuards(),catalog.guardCatalog('certified')]);
  const revision=m.certifiedState(inventory,state);need(anchor?.[0]?.authorized===1&&witness?.[0]?.authorized===1&&schema?.[0]?.authorized===1,'POSTCHECK');
  await surface('certified');await measure();await refresh();
  const result={rows:plan.rows,revision,rowsRead:reads,rowsWritten:writes,active:'certified',retryAllowed:false};report('Q29_PRODUCTION_INSTALL_COMPLETE',result);return result;
 }catch(e){if(posted)fail('RESULT_UNKNOWN_NO_RETRY');throw e;}
}
if(require.main===module)Promise.resolve().then(()=>run({env:process.env,event:JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8')),report:(name,data)=>console.log(name+' '+JSON.stringify(data))})).catch(e=>{console.error(/^Q29_PRODUCTION_[A-Z_]+$/.test(e?.message||'')?e.message:'Q29_PRODUCTION_STOP_NO_RETRY');process.exitCode=1});
module.exports={authorize,permitText,verifyPermit,verifyRuns,assertQuota,run,WORKFLOW,RELEASE,BASELINE_STAGE_RUN,BASELINE_STAGE_MAIN};
