'use strict';
// Owner-approved, fixed APAC V9 maintenance; no Worker or LINE invocation,
// no version upload, deployment, route change, general SQL, or automatic retry.
const fs=require('node:fs'),{execFileSync}=require('node:child_process');
const {spec}=require('./app-native-production-target.cjs');
const {proofRead,reservationBatch,verifyDelta}=require('./app-native-production-developer-reservation.cjs');
const {plan,normalize,usage,quotaRoom,verifyDatabases}=require('./app-native-production-apac-migration.cjs');
const {verifyInitialFriendshipSchema,makeRegisteredReadPlan,verifyRegisteredRead}=require('./app-native-production-last-access-schema.cjs');
const {buildPlan}=require('./app-native-production-schema.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {deploymentCommitment}=require('./app-native-production-initialization-package.cjs');
const {createClient,createBoundedReadRate,targetHash,versionHash}=require('./app-native-production-version-reset.cjs');
const {createMainProof,createReadOnlyFetch}=require('./app-native-production-initialization-inspect.cjs');
const {checkQuota}=require('./d1-quota-preflight.cjs');
const {complete}=require('./app-native-production-upload-diagnostic.cjs');
const {rateSample,requireFresh}=require('./app-native-production-registration-evidence.cjs');
const {mutationRate,confirmBracket}=require('./app-native-production-normal-execution.cjs');
const {sameNormalizedBindings}=require('./app-native-production-normal-deployment.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',ownerId=357278270,repoId=1459765623;
const workflow='.github/workflows/app-native-production-normal-closed.yml',workflowId=442113753;
const approvalRecord=7540863260,confirmationRecord=7540967009;
const sourceId='f53689ca-9164-4255-9164-6be17cd031e2',targetId='8c1b5f39-966a-441b-87ba-e57d07ab44a7';
const activeVersionHash='9f6aa257dc7c8368d4e0b80124290fefccb01e329495653c43c324d82015f9f9',activeDeploymentHash='a145992666d25178df0f15a77786ffb4b31a0743890d7e0dd8b3fda90406e27f',appRevision='fdded946e2b460e18ccfc5411cbea626c7a66460';
const otherModes=['apac_data_migration','ordinary_closed_update','initial_release_version_upload','initial_release_existing_version_deploy','initial_release_line_menu_prepare','initial_release_line_menu_inspect'];
const fail=c=>{throw Error('PROD_DEV_RESERVE_'+c)},need=(v,c)=>{if(!v)fail(c)};
const pos=n=>Number.isSafeInteger(n)&&n>0,empty=v=>Array.isArray(v)&&v.length===0;
const exact=(a,b)=>a&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).length===Object.keys(b).length&&Object.entries(b).every(([k,v])=>a[k]===v);
function permitFor(revision,runNumber,validUntil){return {kind:'zs-prod-initial-developer-reserve-v1',approvalRecord,confirmationRecord,revision,workflowId,runNumber,targetId,activeVersionHash,activeDeploymentHash,validUntil}}
async function authorize({env,event,get,proveMain,clock=Date.now}){
 const rev=env.GITHUB_SHA,n=Number(env.GITHUB_RUN_NUMBER),run=Number(env.GITHUB_RUN_ID),id=Number(event?.inputs?.permit_record);
 need(env.GITHUB_ACTIONS==='true'&&env.RUNNER_ENVIRONMENT==='github-hosted'&&env.GITHUB_REPOSITORY===repo&&env.GITHUB_REPOSITORY_ID===String(repoId)&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='workflow_dispatch'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_JOB==='reserve_initial_developer'&&env.GITHUB_ACTOR_ID===String(ownerId)&&env.GITHUB_ACTOR===owner&&env.GITHUB_WORKFLOW_REF===repo+'/'+workflow+'@refs/heads/main'&&env.GITHUB_WORKFLOW_SHA===rev&&/^[a-f0-9]{40}$/.test(rev||'')&&env.ZS_APP_PROD_EXPECTED_SHA===rev&&event?.repository?.id===repoId&&event.sender?.id===ownerId&&event.sender.login===owner&&event.inputs?.expected_sha===rev&&event.inputs?.initial_developer_reserve==='true'&&otherModes.every(k=>event.inputs[k]==='false')&&['main','refs/heads/main'].includes(event.ref)&&[n,run,id].every(pos)&&n>39&&![approvalRecord,confirmationRecord].includes(id)&&['ZS_APP_PROD_FREE_CONFIRMED','ZS_APP_PROD_SCOPE_CONFIRMED','ZS_APP_PROD_ZONE_SCOPE_CONFIRMED'].every(k=>env[k]==='true'),'AUTH');
 const ownerComment=(c,i)=>c?.id===i&&c.issue_url==='https://api.github.com/repos/'+repo+'/issues/517'&&c.author_association==='OWNER'&&c.user?.id===ownerId&&c.user?.login===owner&&c.user?.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&typeof c.body==='string'&&c.body.length<=4096;
 let original,deadline,checks=0;
 const check=async()=>{
  need(++checks<=3&&await proveMain(rev)===true,'MAIN');
  const a=await get('/issues/comments/'+approvalRecord),z=await get('/issues/comments/'+confirmationRecord),p=await get('/issues/comments/'+id),r=await get('/actions/runs/'+run);
  need(ownerComment(a,approvalRecord)&&a.body.includes('初期開発者の登録予約に限定したDBメンテナンス方式を承認します。')&&ownerComment(z,confirmationRecord)&&z.body.includes('app_developer_accountsは0件でした。')&&ownerComment(p,id)&&(original===undefined||original===p.body),'APPROVAL');
  need(r?.id===run&&r.workflow_id===workflowId&&r.run_number===n&&r.run_attempt===1&&r.head_sha===rev&&r.head_branch==='main'&&r.event==='workflow_dispatch'&&[workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path)&&r.status==='in_progress'&&r.conclusion===null&&r.actor?.id===ownerId&&r.triggering_actor?.id===ownerId&&r.repository?.id===repoId&&r.head_repository?.id===repoId,'RUN');
  let v;try{v=JSON.parse(p.body)}catch{fail('PERMIT')}
  need(exact(v,permitFor(rev,n,v?.validUntil)),'PERMIT');
  const now=clock(),approved=Date.parse(a.created_at),confirmed=Date.parse(z.created_at),created=Date.parse(p.created_at),started=Date.parse(r.created_at),until=Date.parse(v.validUntil);
  need([now,approved,confirmed,created,started,until].every(Number.isFinite)&&new Date(until).toISOString()===v.validUntil&&approved<=confirmed&&confirmed<=created&&created<=started&&started<=now&&now<until&&until-created<=3600000&&await proveMain(rev)===true,'WINDOW');
  original=p.body;deadline=until;return true;
 };
 await check();return {check,local:()=>need(clock()<deadline,'WINDOW')};
}
function verifyBatch(b,count,{write=false}={}){
 need(b?.success===true&&(b.errors==null||empty(b.errors))&&Array.isArray(b.result)&&b.result.length===count,'SQL_RESULT');
 let reads=0,writes=0;
 for(const r of b.result){
  need(r?.success===true&&Array.isArray(r.results)&&[r.meta?.rows_read,r.meta?.rows_written].every(n=>Number.isSafeInteger(n)&&n>=0),'SQL_METRICS');
  reads+=r.meta.rows_read;writes+=r.meta.rows_written;
 }
 need(reads<=50000&&(!write?writes===0:writes>=2&&writes<=100),'SQL_BUDGET');
 if(write){
  need(count===6&&[0,2,4,5].every(i=>b.result[i].results.length===1&&b.result[i].results[0].authorized===1)&&[1,3].every(i=>b.result[i].meta.changes===1),'WRITE_WITNESS');
 }
 return {reads,writes};
}
async function execute({env,auth,fetcher=fetch,clock=Date.now,report=()=>{}}){
 const account=env.ZS_APP_PROD_ACCOUNT_ID,token=env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken=env.ZS_APP_PROD_ZONE_READ_TOKEN,analytics=env.ZS_APP_PROD_ANALYTICS_TOKEN,subject=env.ZS_APP_PROD_OWNER_LINE_USER_ID,seed=env.ZS_APP_PROD_KEY_SEED;
 need(/^[a-f0-9]{32}$/.test(account||'')&&account!=='5817f07a73dbb56011012074ce1b11c5'&&[token,zoneToken,analytics].every(x=>/^\S{20,500}$/.test(x||''))&&/^U[0-9a-f]{32}$/.test(subject||'')&&/^[A-Za-z0-9_-]{43,128}$/.test(seed||''),'CONFIG');
 const start=clock(),day=new Date(start).toISOString().slice(0,10),root='https://api.cloudflare.com/client/v4/',prefix=root+'accounts/'+account+'/',wl='workers/workers?page=1&per_page=100',sp='workers/scripts/'+spec.worker,queryUrl=prefix+'d1/database/'+targetId+'/query';
 const tick=()=>{auth.local();const t=clock();need(t>=start&&t-start<300000&&new Date(t).toISOString().slice(0,10)===day,'WINDOW');return t};
 let calls=0,reads=0,sent=false,writeDispatched=false,armedWriteBody=null,activeReadBody=null,quotaInProgress=false;
 const zoneUrl=root+'zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal';
 const send=async(url,o)=>{
  tick();need(++calls<=60&&o.redirect==='manual','CALL_LIMIT');
  if(o.method==='GET')need(o.body===undefined&&(url.startsWith(prefix)||url===zoneUrl),'GET_SCOPE');
  else if(o.method==='POST'&&url===root+'graphql')need(quotaInProgress&&o.headers?.authorization==='Bearer '+analytics,'QUOTA_SCOPE');
  else if(o.method==='POST'&&url===queryUrl){
   need(o.headers?.authorization==='Bearer '+token&&typeof o.body==='string','SQL_SCOPE');
   if(activeReadBody!==null&&o.body===activeReadBody){} // fixed reads only
   else{need(sent&&!writeDispatched&&armedWriteBody!==null&&o.body===armedWriteBody,'WRITE_SCOPE');writeDispatched=true}
  }else fail('HTTP_SCOPE');
  const r=await fetcher(url,o);need(r?.ok===true&&r.redirected===false&&r.headers?.get('retry-after')==null,'HTTP');return r;
 };
 const rate=createBoundedReadRate({report});
 const get=createClient({account,token,zoneToken,closureReadOnly:true,boundedReadRate:rate,fetcher:send,clock});
 const read=async(path,zone=false)=>(await get({path,zone})).result;
 const bounded=async(url,o,credential)=>{
  rate.before();const r=await send(url,o);rate.after({headers:r.headers,credential,status:r.status});return r;
 };
 const headers={authorization:'Bearer '+token,'content-type':'application/json'};
 let snapshotCalls=0,proofCalls=0,readbackCalls=0,operation=null;
 const query=async(kind)=>{
  let batch;
  if(kind==='snapshot'){need(++snapshotCalls===(sent?2:1),'SQL_SCOPE');batch=snapshotBatch}
  else if(kind==='proof'){need(!sent&&++proofCalls===1,'SQL_SCOPE');batch=[proofRead(subject)]}
  else if(kind==='readback'){need(sent&&operation!==null&&++readbackCalls===1,'SQL_SCOPE');batch=[operation.readback]}
  else fail('SQL_SCOPE');
  need(activeReadBody===null,'SQL_SCOPE');activeReadBody=JSON.stringify({batch});
  try{
   const r=await bounded(queryUrl,{method:'POST',redirect:'manual',headers,body:activeReadBody,signal:AbortSignal.timeout(30000)},'bootstrap');
   const raw=await r.text();need(Buffer.byteLength(raw)<=12*1024*1024,'RESPONSE_SIZE');
   const b=JSON.parse(raw),v=verifyBatch(b,batch.length);reads+=v.reads;need(reads<=150000,'READ_BUDGET');return b;
  }finally{activeReadBody=null}
 };
 let workerId=null;
 const closedWorker=w=>w?.name===spec.worker&&targetCommitment({accountId:account,workerId:w.id,databaseId:sourceId})===targetHash&&w.subdomain?.enabled===false&&w.subdomain?.previews_enabled===false&&w.observability?.enabled===false&&w.logpush===false;
 const observe=async()=>{
  const w=complete(await get({path:wl}),1)[0];need(closedWorker(w)&&(!workerId||workerId===w.id),'TARGET_OR_CLOSURE');workerId=w.id;
  verifyDatabases(await get({path:'d1/database?page=1&per_page=100'}));
  const versions=complete(await get({path:'workers/workers/'+workerId+'/versions?page=1&per_page=100'}),8),v=versions.find(x=>x.number===9);
  need(v&&versionHash(v.id)===activeVersionHash,'VERSION');
  const ds=await read(sp+'/deployments?page=1&per_page=100'),d=ds?.deployments?.[0];
  need(ds?.deployments?.length===7&&deploymentCommitment(d.id)===activeDeploymentHash&&d.versions?.length===1&&d.versions[0].version_id===v.id&&d.versions[0].percentage===100,'DEPLOYMENT');
  const active=await read(sp+'/versions/'+v.id),settings=await read(sp+'/settings'),bindings=active?.resources?.bindings;
  need(active?.id===v.id&&active.number===9&&Array.isArray(bindings)&&sameNormalizedBindings(bindings,settings.bindings),'BINDINGS');
  const dbs=bindings.filter(b=>b.type==='d1'),rev=bindings.find(b=>b.name==='ZS_APP_PRODUCTION_REVISION');
  need(dbs.length===1&&dbs[0].name==='APP_NATIVE_BFF_DB'&&(dbs[0].id??dbs[0].database_id)===targetId&&rev?.type==='plain_text'&&rev.text===appRevision,'APAC_BINDING');
  const sub=await read(sp+'/subdomain'),domains=await read('workers/domains?service='+encodeURIComponent(spec.worker)),schedules=await read(sp+'/schedules'),scripts=await read('workers/scripts');
  need(sub?.enabled===false&&sub?.previews_enabled===false&&empty(domains)&&empty(schedules?.schedules)&&scripts?.length===1&&scripts[0].id===spec.worker&&(scripts[0].routes==null||empty(scripts[0].routes)),'PUBLIC_SURFACE');
  complete(await get({path:'zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal',zone:true}),0);
  complete(await get({path:'pages/projects?page=1&per_page=10'}),0);
  return true;
 };
 const tables=plan(),reg=makeRegisteredReadPlan(subject),catalog='SELECT type,name,tbl_name,sql FROM sqlite_master ORDER BY rowid LIMIT 512';
 const snapshotBatch=[catalog,...tables.map(t=>t.sql),'PRAGMA foreign_key_check'].map(sql=>({sql,params:[]})).concat(reg);
 need(tables.length===61&&snapshotBatch.length===66,'SNAPSHOT_PLAN');
 const snapshot=async()=>{
  const b=await query('snapshot');
  verifyInitialFriendshipSchema({success:true,result:[b.result[0]]});
  need(empty(b.result[62].results),'FOREIGN_KEYS');
  const data=b.result.slice(1,62).map(x=>normalize(x.results));
  need(data.every((rs,i)=>rs.every(r=>r.length===tables[i].columns.length)),'ROW_SHAPE');
  usage(tables,data);
  verifyRegisteredRead({success:true,result:b.result.slice(63)});
  return new Map(tables.map((t,i)=>[t.name,data[i]]));
 };
 const fresh=async()=>{
  const r=await bounded(prefix+wl,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)},'bootstrap');
  const w=complete(await r.json(),1)[0];need(closedWorker(w)&&w.id===workerId,'CLOSURE');
  return rateSample(r.headers,tick());
 };
 await observe();report('CLOSED_V9_APAC_VERIFIED',{});
 // Only D1 is consumed by the fixed closed management request. No Worker
 // HTTP/scheduled invocation occurs. This is not a Worker NO_DATA waiver
 // for the separately authorized fresh LIFF login/opening.
 const fence=createReadOnlyFetch(account,(url,o)=>bounded(url,o,'analytics'),buildPlan());
 quotaInProgress=true;let quota;try{quota=await checkQuota({account,token:analytics,fetcher:fence.read,now:tick()})}finally{quotaInProgress=false}
 const room=()=>quotaRoom(quota,tick(),{readEstimate:150000,writeEstimate:100});
 room();report('D1_QUOTA_VERIFIED',{rowsRead:quota.rowsRead,rowsWritten:quota.rowsWritten,workerInvocationsPlanned:0});
 const before=await snapshot();need(before.get('app_developer_accounts')?.length===0&&before.get('members')?.length===1,'RESERVATION_PRECONDITION');
 const evidence=(await query('proof')).result[0].results;
 need(evidence.length===1,'FRESH_LIFF_REQUIRED');
 await auth.check();room();
 operation=reservationBatch({subject,seed,proof:evidence[0],now:Math.floor(tick()/1000)});
 armedWriteBody=JSON.stringify({batch:operation.batch});
 const pre=await fresh();requireFresh(pre,tick());room();
 let writes=0;
 try{
  need(!sent,'REPEAT');sent=true;rate.before();report('RESERVATION_INTENT',{plannedRows:2});
  const r=await send(queryUrl,{method:'POST',redirect:'manual',headers,body:armedWriteBody,signal:AbortSignal.timeout(30000)});
  const b=await r.json(),v=verifyBatch(b,operation.batch.length,{write:true});reads+=v.reads;writes=v.writes;
  mutationRate(r.headers,pre,report,0);rate.afterMutation({headers:r.headers,status:r.status,globalName:pre.name});confirmBracket(pre,await fresh(),report);
  const after=await snapshot();verifyDelta(before,after);
  const rb=await query('readback');need(rb.result[0].results.length===1&&rb.result[0].results[0].authorized===1,'READBACK');
  await observe();await auth.check();room();
 }catch{fail('RESULT_UNKNOWN_NO_RETRY')}
 report('RESULT',{state:'pending-reservation-verified',activeVersion:9,appRevision,developerReservationsAdded:1,auditRecordsAdded:1,otherTablesUnchanged:true,rowsRead:reads,rowsWritten:writes,apiCalls:calls,workerInvocations:0,lineCalls:0,versionUploads:0,deploymentPosts:0,publicationAllowed:false,retryAllowed:false});
}
async function main(){
 const env=process.env,event=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8')),token=env.GITHUB_TOKEN;
 need(/^\S{20,500}$/.test(token||''),'GITHUB_TOKEN');
 const get=async p=>{const r=await fetch('https://api.github.com/repos/'+repo+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});need(r.ok&&r.redirected===false&&!r.headers.get('retry-after'),'GITHUB_READ');return r.json()};
 const auth=await authorize({env,event,get,proveMain:createMainProof(execFileSync)});
 await execute({env,auth,report:(name,value)=>console.log('PROD_DEV_RESERVE_'+name,JSON.stringify(value))});
}
if(require.main===module)main().catch(e=>{console.error(/^PROD_DEV_RESERVE_[A-Z_]+$/.test(e?.message||'')?e.message:'PROD_DEV_RESERVE_UNKNOWN_NO_RETRY');process.exitCode=1});
module.exports={permitFor,authorize,verifyBatch,execute};
