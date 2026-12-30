'use strict';
// Candidate for a separately owner-approved stage-only one-shot activation.
// No service changes, no LINE, no automatic retry, no production endpoint.
const fs=require('node:fs'),cp=require('node:child_process'),crypto=require('node:crypto');
const {ledgerIntegrityDefinitions,ledgerInitialRelationships,ledgerColumns,ledgerOrder,ledgerRank,ledgerRowsProof,ledgerGuard,validateLedgerSegment}=require('../d1-staging/app-native/ledger-integrity.mjs');
const {inspectLedgerOverlay,ledgerNamespaceSql,ledgerAbsentSql,Q29_STAGE_ORIGIN}=require('../d1-staging/app-native/stage-ledger-rollout.mjs');
const REPO='hitoriojisan52/zenryoku-smash-staging',OWNER=357278270,ISSUE=1261;
const NAME='zenryoku-smash-app-native-business-stage',DBNAME=NAME+'-d1',WORKFLOW='.github/workflows/q29-stage-ledger-install.yml',RECOVERY_WORKFLOW='.github/workflows/q29-stage-ledger-recovery-inspect.yml';
const MARK='ZS_APP_NATIVE_BUSINESS_STAGE_20261124',MAX_READ=1000000,MAX_WRITE=25000,MAX_BATCH_BYTES=4*1024*1024,MAX_STATEMENTS=200,MAX_ROWS=10000;
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x),uid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x),numid=x=>typeof x==='string'&&/^[1-9][0-9]{0,14}$/.test(x),token=x=>typeof x==='string'&&/^\S{20,500}$/.test(x);
const fail=code=>{throw Error('Q29_STAGE_'+code);};
const q=(sql,...params)=>({sql,params:params.map(v=>typeof v==='string'?v:Number.isSafeInteger(v)?String(v):fail('PARAM_TYPE'))});
const adapter={prepare(sql){return {bind(...params){return q(sql,...params);}};}};
const g=(condition,...params)=>ledgerGuard(adapter,condition,...params);
const stageAnchor="(SELECT COUNT(*) FROM zs_app_business_stage_guard WHERE marker='"+MARK+"' AND auth_only=1)=1 AND NOT EXISTS(SELECT 1 FROM pragma_table_list('zs_app_native_integration_guard') WHERE schema='main') AND (SELECT COUNT(*) FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2)=1";
// Fixed production anchor, never accepted as a caller-controlled SQL fragment.
const productionAnchor="(SELECT COUNT(*) FROM zs_app_business_production_guard WHERE marker='ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1' AND auth_only=1)=1 AND NOT EXISTS(SELECT 1 FROM sqlite_master WHERE name IN ('zs_app_native_integration_guard','zs_app_business_stage_guard')) AND (SELECT COUNT(*) FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2)=1";
const stateSql='SELECT revision,certified_revision,write_open FROM app_native_ledger_integrity WHERE singleton=1';
const schemaPredicate=ledgerIntegrityDefinitions.map(()=>"(name=? AND sql=?)").join(' OR ');
const schemaArgs=ledgerIntegrityDefinitions.flat();
const schemaProof="(SELECT COUNT(*) FROM sqlite_master WHERE "+schemaPredicate+")="+ledgerIntegrityDefinitions.length;
const snapshotSql='SELECT '+ledgerColumns.join(',')+' FROM ledger_rows';
const explainSql="EXPLAIN QUERY PLAN WITH changeset AS MATERIALIZED (SELECT json_extract(value,'$.rowId') AS rowId,json_extract(value,'$.version') AS version,json_extract(value,'$.balance') AS balance FROM json_each(?)) UPDATE ledger_rows SET balance_yen=c.balance,version=ledger_rows.version+1 FROM changeset c WHERE ledger_rows.status='open' AND ledger_rows.row_id=c.rowId AND ledger_rows.version=c.version";
function verifyPlan(rows){
 if(!Array.isArray(rows)||!rows.some(x=>typeof x.detail==='string'&&/^SEARCH ledger_rows USING (?:COVERING )?INDEX .*row_id=\?/.test(x.detail))||rows.some(x=>typeof x.detail==='string'&&/^SCAN ledger_rows(?:\s|$)/.test(x.detail)))fail('SQL_QUERY_PLAN');
}

const rank={opening:0,practice:1,reimbursement:2,other:3};
const key=r=>[r.ledger_date,rank[r.kind],r.row_id];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const shape=r=>r&&Object.keys(r).length===3&&r.write_open===0&&Number.isSafeInteger(r.revision)&&r.revision>=0&&r.revision===r.certified_revision;
// One bounded SELECT before the existing witness SQL. Work estimate is
// deliberately conservative; actual D1 metrics are checked too.
const cap=(table,n,where='')=>"(SELECT COUNT(*) FROM (SELECT 1 FROM "+table+where+" LIMIT "+(n+1)+"))";
const caps=[['ledger','ledger_rows',MAX_ROWS],['ordinary','ledger_rows',MAX_ROWS," WHERE kind IN ('other','reimbursement')"],['audit','operation_audit',50000],['payments','payments',10000],['cash','cash_audits',2000],['practices','practices',3000],['attendances','attendances',50000],['members','members',300],['withdrawals','withdrawal_history',1000]];
const sizeSql='SELECT '+caps.map(([k,t,n,w])=>cap(t,n,w)+' AS '+k).join(',');
function boundedWork(row){
 if(!row||caps.some(([k,,n])=>!Number.isSafeInteger(row[k])||row[k]<0||row[k]>n))fail('RUN_CAPACITY');
 // The migration creates the audit lookup index inside the atomic batch
 // before running the unchanged audit witnesses. Account for index work
 // and all rows touched by those witnesses (not a provider billing guarantee).
 const work=12*(row.ledger+row.audit+row.payments+row.cash+row.practices+row.attendances+row.members+row.withdrawals);
 if(!Number.isSafeInteger(work)||work>=MAX_READ||row.ledger*2+row.audit+10>MAX_WRITE)fail('RUN_WITNESS_CAPACITY');
 return {rows:row.ledger,audits:row.audit};
}
const sourceGuards=()=>{
 const {ledgerWitnessClauses,collectionWitnessClauses}=require('./app-native-business-stage.cjs');
 return g('('+[...ledgerWitnessClauses(true),...collectionWitnessClauses()].join('+')+')=0');
};
function certifiedState(rows,state){if(!inspectLedgerOverlay(rows)||!Array.isArray(state)||state.length!==1||!shape(state[0]))fail('UNCERTIFIED');return state[0].revision;}
// A single transaction installs exactly the existing reviewed DDL, checks the
// entire prior ledger image and current relations, certifies generation zero.
// An intervening legacy write invalidates the exact preimage and rolls back DDL.
async function prepareInstallation(read,options={}){
 return prepareForAnchor(read,stageAnchor,options);
}
async function prepareProductionInstallation(read){
 return prepareForAnchor(read,productionAnchor);
}
async function prepareForAnchor(read,anchor,{guardBusiness=sourceGuards,maxRows=MAX_ROWS}={}){
 if(typeof read!=='function')fail('READ_REQUIRED');
 const before=await read([q(ledgerNamespaceSql),q(sizeSql),g(anchor+' AND '+ledgerAbsentSql+' AND '+ledgerInitialRelationships)]);
 if(!Array.isArray(before)||before.length!==3||inspectLedgerOverlay(before[0])||before[1]?.length!==1||before[2]?.[0]?.authorized!==1)fail('PRECHECK');
 const sizeRow=before[1][0],{rows:n,audits}=boundedWork(sizeRow);if(!Number.isSafeInteger(n)||n<1||n>maxRows)fail('RUN_CAPACITY');
 const rows=[];let cursor=null;
 while(rows.length<n){
  const results=await read([g(anchor+' AND '+ledgerAbsentSql),q(snapshotSql+(cursor?' WHERE (ledger_date, '+ledgerRank+', row_id)>(?,CAST(? AS INTEGER),?)':'')+' ORDER BY '+ledgerOrder+' LIMIT 128',...(cursor?key(cursor):[]))]);
  if(results.length!==2||results[0]?.[0]?.authorized!==1||!Array.isArray(results[1])||!results[1].length||results[1].length>128||rows.length+results[1].length>n)fail('PAGE');
  validateLedgerSegment(results[1],cursor,{requireOpening:!cursor});rows.push(...results[1]);cursor=rows.at(-1);
 }
 const fixedProof=[...ledgerRowsProof(adapter,rows),g('(SELECT COUNT(*) FROM ledger_rows)=CAST(? AS INTEGER)',n),g(ledgerInitialRelationships)];
 // The DDL only creates objects and one state row. Compare every
 // original business row after DDL, before certification; the final UPDATE
 // affects only the singleton, so a second full JSON copy is unnecessary.
 const plan=[g(anchor+' AND '+ledgerAbsentSql+' AND '+ledgerInitialRelationships),g('EXISTS(SELECT 1 FROM ('+sizeSql+') s WHERE '+caps.map(([k])=>'s.'+k+'=CAST(? AS INTEGER)').join(' AND ')+')',...caps.map(([k])=>sizeRow[k])),
  ...ledgerIntegrityDefinitions.map(x=>q(x[1])),q('INSERT INTO app_native_ledger_integrity VALUES(1,0,-1,0)'),...fixedProof,guardBusiness(),
  g(schemaProof,...schemaArgs),g("EXISTS(SELECT 1 FROM app_native_ledger_integrity WHERE singleton=1 AND revision=0 AND certified_revision=-1 AND write_open=0)"),
  q("UPDATE app_native_ledger_integrity SET certified_revision=0 WHERE singleton=1 AND revision=0 AND certified_revision=-1 AND write_open=0"),
  g("changes()=1 AND EXISTS(SELECT 1 FROM app_native_ledger_integrity WHERE singleton=1 AND revision=0 AND certified_revision=0 AND write_open=0)")];
 // These are single migration-run bounds, not business ledger limits. Refuse
 // before dispatch instead of partial commits or dropping any old data.
 const bytes=Buffer.byteLength(JSON.stringify({batch:plan}));
 if(plan.length>MAX_STATEMENTS||bytes>MAX_BATCH_BYTES||plan.some(s=>s.params.length>100||Buffer.byteLength(s.sql)>32768))fail('RUN_BATCH_CAPACITY');
 return {plan,rows:n,audits,bytes,statementCount:plan.length};
}
function recoveryClass(inventory,state,health){
 try{
  if(!inspectLedgerOverlay(inventory))return health==='legacy'?'UNCHANGED_LEGACY_NO_RETRY':'STOP';
  if(health!=='certified'||certifiedState(inventory,state)<0)return 'STOP';
  return 'CERTIFIED_RETAIN_COMPATIBLE_VERSION';
 }catch{return 'STOP';}
}
function authorize(env,event){
 const workflow=env.GITHUB_WORKFLOW_REF===REPO+'/'+RECOVERY_WORKFLOW+'@refs/heads/main'?RECOVERY_WORKFLOW:WORKFLOW;
 const mode=workflow===RECOVERY_WORKFLOW?'inspect':'install';
 const i=event?.inputs??{},required=['expected_sha','stage_run_id','expected_deployment','expected_version','permit_record'];
 if(Object.keys(i).sort().join()!==required.sort().join()||!sha(i.expected_sha)||!uid(i.expected_deployment)||!uid(i.expected_version)||!numid(i.stage_run_id)||!numid(i.permit_record)||env.GITHUB_REPOSITORY!==REPO||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_WORKFLOW_REF!==REPO+'/'+workflow+'@refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_ACTOR_ID!==String(OWNER)||!numid(env.GITHUB_RUN_ID)||env.GITHUB_SHA!==i.expected_sha||event?.sender?.id!==OWNER||event?.repository?.full_name!==REPO||!['main','refs/heads/main'].includes(event?.ref))fail('OWNER_SCOPE');
 const {ZS_APP_STAGE_ACCOUNT_ID:account,ZS_APP_STAGE_DB_ID:id,ZS_APP_STAGE_D1_TOKEN:d1Token,ZS_APP_STAGE_WORKER_TOKEN:workerToken,ZS_APP_STAGE_ANALYTICS_TOKEN:analytics,GH_TOKEN:gh}=env;
 if(env.ZS_APP_STAGE_ORIGIN!==Q29_STAGE_ORIGIN||env.ZS_APP_STAGE_READY!=='true'||!(/^[a-f0-9]{32}$/i.test(account||''))||!uid(id)||![d1Token,workerToken,analytics,gh].every(token)||new Set([d1Token,workerToken,analytics,gh]).size!==4)fail('TARGET');
 return {account,id,d1Token,workerToken,analytics,gh,inputs:i,runId:env.GITHUB_RUN_ID,workflow,mode};
}
function fixedMain(expected){
 const git=(...args)=>cp.execFileSync('git',args,{encoding:'utf8',timeout:15000,maxBuffer:65536}).trim();
 if(git('rev-parse','HEAD')!==expected||git('ls-remote','origin','refs/heads/main')!==expected+'\trefs/heads/main')fail('MAIN_MOVED');
}
const permitText=(i,mode='install')=>'Q29-STAGE-LEDGER-'+(mode==='inspect'?'RECOVERY-INSPECT':'INSTALL')+'-V1 main='+i.expected_sha+' stageRun='+i.stage_run_id+' deployment='+i.expected_deployment+' version='+i.expected_version;
function verifyPermit(c,comment,now){
 const at=Date.parse(comment?.created_at);if(comment?.id!==Number(c.inputs.permit_record)||comment?.user?.id!==OWNER||comment.issue_url!=='https://api.github.com/repos/'+REPO+'/issues/'+ISSUE||comment.body!==permitText(c.inputs,c.mode)||!Number.isFinite(at)||comment.updated_at!==comment.created_at||now-at<0||now-at>30*60000)fail('PERMIT');
}
function verifyRun(c,stage,stageJobs,current,priorRuns){
 const path='.github/workflows/app-native-business-stage.yml';
 if(stage?.id!==Number(c.inputs.stage_run_id)||stage.head_sha!==c.inputs.expected_sha||stage.path!==path||stage.repository?.full_name!==REPO||stage.head_branch!=='main'||stage.status!=='completed'||stage.conclusion!=='success'||stage.run_attempt!==1||!Array.isArray(stageJobs?.jobs)||stageJobs.total_count!==stageJobs.jobs.length)fail('PRIOR_STAGE');
 const jobs=stageJobs.jobs.filter(j=>j.name==='manual-new-business-stage-only');
 if(jobs.length!==1||jobs[0].status!=='completed'||jobs[0].conclusion!=='success'||!jobs[0].steps?.some(s=>s.name==='Dedicated approved stage action'&&s.conclusion==='success'))fail('PRIOR_STAGE_JOB');
 if(current?.id!==Number(c.runId)||current.path!==c.workflow||current.head_sha!==c.inputs.expected_sha||current.repository?.full_name!==REPO||current.head_branch!=='main'||current.event!=='workflow_dispatch'||current.run_attempt!==1||current.actor?.id!==OWNER||current.triggering_actor?.id!==OWNER)fail('CURRENT_RUN');
 // Every first-attempt dispatch on a SHA consumes that SHA. No result-unknown
 // replay; a different approved fixed revision is required for any later repair.
 if(priorRuns?.total_count!==1||!Array.isArray(priorRuns.workflow_runs)||priorRuns.workflow_runs.length!==1||priorRuns.workflow_runs[0].id!==current.id)fail('PRIOR_ATTEMPT');
}
async function run({env,event,fetcher=fetch,assertMain=fixedMain,quota=require('./d1-quota-preflight.cjs').requireOrdinaryQuota,clock=()=>new Date(),report=console.log}={}){
 const c=authorize(env,event),i=c.inputs,base='https://api.cloudflare.com/client/v4/accounts/'+c.account,rest='/d1/database/'+c.id,worker='/workers/scripts/'+NAME,github='https://api.github.com/repos/'+REPO+'/';
 let usedRead=0,usedWrite=0;
 async function get(url,key){
  let res,b;try{res=await fetcher(url,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+key,accept:'application/json'},signal:AbortSignal.timeout(15000)});b=await res.json();}catch{fail('READ_UNKNOWN');}
  if(!res?.ok||res.redirected!==false||b?.success===false)fail('READ_UNKNOWN');return url.startsWith(base)?b.result:b;
 }
 const gh=path=>get(github+path,c.gh),cf=(path,t=c.workerToken)=>get(base+path,t);
 async function batch(plan,write=false){
  if(c.mode==='inspect'&&write)fail('RECOVERY_WRITE_FORBIDDEN');
  let res,b;try{res=await fetcher(base+rest+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+c.d1Token,'content-type':'application/json'},body:JSON.stringify({batch:plan}),signal:AbortSignal.timeout(30000)});b=await res.json();}catch{fail(write?'RESULT_UNKNOWN_NO_RETRY':'READ_UNKNOWN');}
  if(!res?.ok||res.redirected!==false||b?.success!==true||!Array.isArray(b.result)||b.result.length!==plan.length)fail(write?'RESULT_UNKNOWN_NO_RETRY':'READ_UNKNOWN');
  for(const [k,x] of b.result.entries()){
   if(x?.success!==true||!Array.isArray(x.results)||!Number.isSafeInteger(x.meta?.rows_read)||x.meta.rows_read<0||!Number.isSafeInteger(x.meta?.rows_written)||x.meta.rows_written<0||(!write&&x.meta.rows_written!==0)||plan[k].sql.startsWith('SELECT CASE WHEN (')&&x.results[0]?.authorized!==1)fail(write?'RESULT_UNKNOWN_NO_RETRY':'READ_UNKNOWN');
   usedRead+=x.meta.rows_read;usedWrite+=x.meta.rows_written;
  }
  if(usedRead>MAX_READ||usedWrite>MAX_WRITE)fail(write?'RESULT_UNKNOWN_NO_RETRY':'READ_RESERVE');
  return b.result.map(x=>x.results);
 }
 const read=plan=>{if(plan.some(p=>!p.sql.startsWith('SELECT ')||p.sql.includes(';')))fail('READ_ONLY');return batch(plan);};
 async function surface(expectedMode){
  const d=require('./tournament-entry-stage-upgrade.cjs').activeVersion(await cf(worker+'/deployments'));
  if(d.version!==i.expected_version||d.deployment!==i.expected_deployment)fail('ACTIVE_VERSION');
  const settings=await cf(worker+'/settings'),bindings=settings?.bindings,db=bindings?.filter(x=>x.name==='APP_NATIVE_BFF_DB');
  if(!Array.isArray(bindings)||db.length!==1||db[0].type!=='d1'||(db[0].id??db[0].database_id)!==c.id||bindings.some(x=>['APP_NATIVE_DB','APP_NATIVE_LEDGER_INTEGRITY_V1'].includes(x.name)))fail('BINDING');
  let h;try{h=await fetcher(Q29_STAGE_ORIGIN+'/d1-app/v1/health',{method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)});}catch{fail('HEALTH');}
  if(c.mode==='inspect'&&(!h?.ok||h.redirected!==false))return {...d,mode:'unavailable'};
  const mode=h.headers.get('x-zs-q29-ledger-mode');
  if(!h?.ok||h.redirected!==false||h.headers.get('x-zs-q29-source-revision')!==i.expected_sha||!['legacy','certified'].includes(mode)||expectedMode&&mode!==expectedMode)fail('HEALTH');
  const body=await h.json();if(body?.ok!==true||body.service!=='business-stage-schedule'||body.d1!==true||body.scheduleEnabled!==true||body.businessEnabled!==false)fail('HEALTH');
  return {...d,mode};
 }
 assertMain(i.expected_sha);
 const initialPermit=await gh('issues/comments/'+i.permit_record);verifyPermit(c,initialPermit,clock().getTime());
 const stage=await gh('actions/runs/'+i.stage_run_id),current=await gh('actions/runs/'+c.runId);
 const staged=await gh('actions/runs/'+i.stage_run_id+'/jobs?filter=latest&per_page=100'),prior=await gh('actions/workflows/'+c.workflow.split('/').at(-1)+'/runs?branch=main&event=workflow_dispatch&head_sha='+i.expected_sha+'&per_page=100');
 verifyRun(c,stage,staged,current,prior);
 const completed=Date.parse(stage.updated_at),now=clock().getTime();
 if(!Number.isFinite(completed)||now-completed<120000||Date.parse(initialPermit.created_at)<completed)fail('STAGE_SETTLE');
 const named=await cf(rest,c.d1Token);if(named?.name!==DBNAME||named.uuid!==c.id)fail('DB_NAME');
 const live=await surface(c.mode==='install'?'legacy':null);
 const day=clock().toISOString().slice(0,10);
 function assertFreshQuota(r){
  const age=clock().getTime()-Date.parse(r?.observedAt);
  if(!r?.withinReserve||r.day!==day||clock().toISOString().slice(0,10)!==day||!Number.isFinite(age)||age<0||age>60000||!Number.isSafeInteger(r.rowsRead)||r.rowsRead<0||!Number.isSafeInteger(r.rowsWritten)||r.rowsWritten<0||r.rowsRead+MAX_READ>=3500000||r.rowsWritten+MAX_WRITE>=70000)fail('QUOTA');
 }
 async function freshQuota(){const r=await quota({account:c.account,token:c.analytics,fetcher,now:clock().getTime()},report);assertFreshQuota(r);return r;}
 const reserved=await freshQuota();
 if(c.mode==='inspect'){
  // No backup request, write SQL, deployment or retry in the recovery path.
  const [inventory,anchor]=await read([q(ledgerNamespaceSql),g(stageAnchor)]);
  if(anchor?.[0]?.authorized!==1)fail('RECOVERY_SCOPE');
  let state=[];try{if(inspectLedgerOverlay(inventory))[state]=await read([q(stateSql)]);}catch{}
  const classification=recoveryClass(inventory,state,live.mode);
  assertMain(i.expected_sha);
  const after=await surface(null);
  const summary={classification:after.mode===live.mode?classification:'STOP',rowsRead:usedRead,rowsWritten:0,retryAllowed:false};
  report('Q29_STAGE_RECOVERY_INSPECT_RESULT '+JSON.stringify(summary));return summary;
 }
 const [queryPlan]=await batch([q(explainSql,'[]')]);verifyPlan(queryPlan);
 const prepared=await prepareInstallation(read);
 const estimatedIndexWrites=prepared.rows*2+prepared.audits+10;
 if(estimatedIndexWrites>MAX_WRITE||reserved.rowsWritten+estimatedIndexWrites>=70000)fail('WRITE_RESERVE');
 const recoveryAt=clock().toISOString(),pointPath=rest+'/time_travel/bookmark?timestamp='+encodeURIComponent(recoveryAt);
 const point=await cf(pointPath,c.d1Token),repeatPoint=await cf(pointPath,c.d1Token);
 if(typeof point?.bookmark!=='string'||!/^[-A-Za-z0-9_]{10,200}$/.test(point.bookmark)||repeatPoint?.bookmark!==point.bookmark)fail('RECOVERY_POINT');
 report('Q29_STAGE_RESTORE_POINT '+JSON.stringify({at:recoveryAt,digest:crypto.createHash('sha256').update(point.bookmark).digest('hex')}));
 assertMain(i.expected_sha);verifyPermit(c,await gh('issues/comments/'+i.permit_record),clock().getTime());await surface('legacy');
 const dispatchQuota=await freshQuota();assertMain(i.expected_sha);assertFreshQuota(dispatchQuota);
 if(usedRead>=MAX_READ/2)fail('QUOTA_DAY_OR_HEADROOM');
 report('Q29_STAGE_INSTALL_INTENT_ONCE '+JSON.stringify({rows:prepared.rows,bytes:prepared.bytes,statements:prepared.statementCount}));
 await batch(prepared.plan,true);
 // No mutating retry. Exact row count and certified schema from the committed
 // transaction plus public runtime mode; state may advance by valid new work.
 try{
  const after=await read([q(ledgerNamespaceSql),q(stateSql),g(stageAnchor+' AND '+ledgerInitialRelationships),sourceGuards()]);
  const revision=certifiedState(after[0],after[1]);
  if(after[2]?.[0]?.authorized!==1||after[3]?.[0]?.authorized!==1)fail('POSTCHECK');
  await surface('certified');assertMain(i.expected_sha);
  const summary={rows:prepared.rows,revision,rowsRead:usedRead,rowsWritten:usedWrite,active:'certified',retryAllowed:false};
  report('Q29_STAGE_INSTALL_COMPLETE '+JSON.stringify(summary));return summary;
 }catch{fail('RESULT_UNKNOWN_NO_RETRY');}
}
if(require.main===module)Promise.resolve().then(()=>run({env:process.env,event:JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'))})).catch(e=>{console.error(/^Q29_STAGE_[A-Z_]+$/.test(e?.message||'')?e.message:'Q29_STAGE_STOP_NO_RETRY');process.exitCode=1;});
module.exports={prepareInstallation,prepareProductionInstallation,productionAnchor,stateSql,sourceGuards,certifiedState,recoveryClass,authorize,verifyPermit,verifyRun,permitText,run,MAX_READ,MAX_WRITE,MAX_ROWS,MAX_BATCH_BYTES,MAX_STATEMENTS,WORKFLOW,RECOVERY_WORKFLOW,verifyPlan,explainSql};
