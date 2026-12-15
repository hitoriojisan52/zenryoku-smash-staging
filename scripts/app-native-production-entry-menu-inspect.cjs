'use strict';
// #731 / #1121: one fixed anonymous V15 diagnosis, never a deploy or LINE call.
const {spec}=require('./app-native-production-target.cjs');
const {pins:apac}=require('./app-native-production-release-surface.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {versionHash,targetHash,createClient,createBoundedReadRate}=require('./app-native-production-version-reset.cjs');
const {deploymentCommitment}=require('./app-native-production-initialization-package.cjs');
const {complete}=require('./app-native-production-upload-diagnostic.cjs');
const {verifyDatabases}=require('./app-native-production-apac-migration.cjs');
const {collectQuota,verifyCombinedQuota}=require('./app-native-production-measured-quota.cjs');
const {rateSample,requireFresh}=require('./app-native-production-registration-evidence.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',owner=repo.split('/')[0],ownerId=357278270,repositoryId=1459765623;
const workflow='.github/workflows/app-native-production-normal-readback.yml',workflowId=442284342,approvalRecord=7738622576;
// #1091 production run #59 / job 151483135118, 2026-12-14T08:04:54Z, owner acceptance 7692185538.
const pins=Object.freeze({revision:'b6ea18d1559bbc2f4342a0fa9e686947072fbb7c',version:15,versionCount:14,deploymentCount:13,versionHash:'25e4635b053f15a5b3f9eccf5c67c7b05ac066037530080007fbfbdc8186afc6',deploymentHash:'7e0353d1641e57c563295e426563aa7b3c0ebfb8e56dec64f2a4384c099bb4f5',sourceRun:49239302010});
const approvalText='本番環境の匿名状態集計・Cron実行履歴の読取専用調査、および既存安全条件を維持した必要最小限の読取経路整備を承認します。本番書込・LINE通信・強制同期・本番配備は禁止とし、後続を自律継続してください。';
const sql="WITH params(today,now_ms) AS (VALUES (?,?)),\ns AS (SELECT generation,desired,lease_until_ms,blocked_until_ms FROM app_entry_menu_sync WHERE singleton_key='entry'),\nroster AS (SELECT m.member_id,p.member_id IS NULL AS missing,p.status,p.attempts,CASE WHEN typeof(m.line_user_id)='text' AND length(m.line_user_id)=33 AND length(CAST(m.line_user_id AS BLOB))=33 AND substr(m.line_user_id,1,1) IN ('U','u') AND lower(substr(m.line_user_id,2)) NOT GLOB '*[^0-9a-f]*' THEN 1 ELSE 0 END AS valid_id FROM s JOIN members m ON m.active=1 LEFT JOIN app_entry_menu_progress p ON p.member_id=m.member_id AND p.generation=s.generation),\nclassified AS (SELECT CASE WHEN valid_id=0 THEN 'invalid_subject' WHEN missing THEN 'pending' WHEN status IN ('linked','unchanged') THEN 'recorded_sync' WHEN status='unlinked' THEN 'unlinked' WHEN status='preserved_unknown' THEN 'preserved_unknown' WHEN status='unknown' AND attempts=1 THEN 'retry_pending' WHEN status='unknown' AND attempts>=2 THEN 'retry_exhausted' ELSE 'unclassified' END AS state,COUNT(*) AS n FROM roster GROUP BY state),\nold_candidates AS (SELECT valid_id FROM roster WHERE missing OR status='unknown' AND attempts<2 ORDER BY COALESCE(attempts,0),member_id LIMIT 3)\nSELECT s.generation,s.desired,EXISTS(SELECT 1 FROM app_entry_tournaments t JOIN app_entry_schedule_options o USING(tournament_id) WHERE t.published=1 AND o.event_date>params.today) AS expected,s.lease_until_ms>params.now_ms AS leased,s.blocked_until_ms>params.now_ms AS blocked,s.blocked_until_ms,(SELECT COUNT(*) FROM roster) AS active,(SELECT COUNT(*) FROM roster WHERE missing OR status IN ('unknown','preserved_unknown','unlinked')) AS old_attention,(SELECT COUNT(*) FROM old_candidates) AS old_batch,(SELECT COUNT(*) FROM old_candidates WHERE valid_id=0) AS invalid_in_old_batch,(SELECT COUNT(*) FROM roster WHERE valid_id=1 AND (missing OR status='unknown' AND attempts<2)) AS valid_pending,(SELECT json_group_object(state,n) FROM classified) AS counts FROM s CROSS JOIN params";
const fail=c=>{throw Error('PRODUCTION_ENTRY_INSPECT_NO_GO_'+c)};
const need=(v,c)=>{if(!v)fail(c)};
const sha=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v),pos=v=>Number.isSafeInteger(v)&&v>0,count=v=>Number.isSafeInteger(v)&&v>=0;
const exact=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const empty=v=>v==null||Array.isArray(v)&&v.length===0;
const keys=['recorded_sync','pending','retry_pending','unlinked','preserved_unknown','invalid_subject','retry_exhausted','unclassified'];
const cron='*/5 * * * *';
const cronQuery='query EntryMenuCron($accountTag: string!, $start: string!, $end: string!) { viewer { accounts(filter:{accountTag:$accountTag}) { workersInvocationsScheduled(limit:30,filter:{scriptName:"'+spec.worker+'",datetime_geq:$start,datetime_lt:$end},orderBy:[datetime_ASC]) { scriptName cron datetime scheduledDatetime status cpuTimeUs } } } }';
const guards=new WeakMap();
function selected(event){
 const x=event?.inputs||{};
 need([x.entry_menu_inspect,x.ordinary_readback,x.initial_release_readback].every(v=>v===undefined||v==='true'||v==='false'),'MODE');
 if(x.entry_menu_inspect!=='true')return false;
 need(x.ordinary_readback!=='true'&&x.initial_release_readback!=='true','MODE');return true;
}
function permitExpected(revision,runNumber,validUntil){return {kind:'zs-prod-entry-menu-inspect-permit-v1',approvalRecord,revision,workflowId,runNumber,sourceRun:pins.sourceRun,activeVersionHash:pins.versionHash,activeDeploymentHash:pins.deploymentHash,targetHash,validUntil};}
async function authorization({env,event,proveMain,fetcher=fetch,clock=Date.now}){
 const revision=env.GITHUB_SHA,runId=Number(env.GITHUB_RUN_ID),runNumber=Number(env.GITHUB_RUN_NUMBER),id=Number(event?.inputs?.permit_record);
 need(selected(event)&&env.GITHUB_ACTIONS==='true'&&env.RUNNER_ENVIRONMENT==='github-hosted'&&env.GITHUB_REPOSITORY===repo&&env.GITHUB_REPOSITORY_ID===String(repositoryId)&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='workflow_dispatch'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_JOB==='diagnose'&&env.GITHUB_ACTOR_ID===String(ownerId)&&env.GITHUB_ACTOR===owner&&env.GITHUB_WORKFLOW_REF===repo+'/'+workflow+'@refs/heads/main'&&env.GITHUB_WORKFLOW_SHA===revision&&sha(revision)&&env.ZS_APP_PROD_EXPECTED_SHA===revision&&event.repository?.id===repositoryId&&event.sender?.id===ownerId&&event.sender.login===owner&&event.inputs.expected_sha===revision&&['main','refs/heads/main'].includes(event.ref)&&pos(id)&&id!==approvalRecord&&pos(runId)&&pos(runNumber)&&['ZS_APP_PROD_FREE_CONFIRMED','ZS_APP_PROD_SCOPE_CONFIRMED','ZS_APP_PROD_ZONE_SCOPE_CONFIRMED'].every(k=>env[k]==='true')&&/^\S{20,500}$/.test(env.GITHUB_TOKEN||'')&&typeof proveMain==='function','AUTH');
 const get=async p=>{let r;try{r=await fetcher('https://api.github.com/repos/'+repo+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)})}catch{fail('GITHUB_READ')}need(r?.ok===true&&r.redirected===false&&r.headers?.get('retry-after')==null&&r.headers?.get('x-ratelimit-remaining')!=='0','GITHUB_READ');return r.json()};
 const comment=(c,n)=>c?.id===n&&c.issue_url==='https://api.github.com/repos/'+repo+'/issues/1121'&&c.author_association==='OWNER'&&c.user?.id===ownerId&&c.user.login===owner&&c.user.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&typeof c.body==='string'&&c.body.length<4096;
 let saved=null,claimed=false,failed=false,busy=false,deadline=0;
 const auth=async()=>{need(!failed&&!busy,'AUTH_TERMINAL');busy=true;try{
  need(await proveMain(revision)===true,'MAIN');
  const a=await get('/issues/comments/'+approvalRecord),p=await get('/issues/comments/'+id);
  need(comment(a,approvalRecord)&&a.body.includes(approvalText)&&comment(p,id),'APPROVAL');
  let permit;try{permit=JSON.parse(p.body)}catch{fail('PERMIT')}
  const expected=permitExpected(revision,runNumber,permit?.validUntil),now=clock(),until=Date.parse(permit?.validUntil),created=Date.parse(p.created_at);
  need(exact(permit,Object.keys(expected))&&Object.keys(expected).every(k=>permit[k]===expected[k])&&[now,until,created,Date.parse(a.created_at)].every(Number.isFinite)&&Date.parse(a.created_at)<=created&&created<=now&&now<until&&until-created<=3600000&&new Date(until).toISOString()===permit.validUntil,'PERMIT');
  if(saved===null){const r=await get('/actions/runs/'+runId);need(r?.id===runId&&r.workflow_id===workflowId&&r.run_number===runNumber&&r.run_attempt===1&&r.head_sha===revision&&r.head_branch==='main'&&r.event==='workflow_dispatch'&&[workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path)&&r.status==='in_progress'&&r.conclusion===null&&r.actor?.id===ownerId&&r.triggering_actor?.id===ownerId&&r.repository?.id===repositoryId&&r.head_repository?.id===repositoryId&&Date.parse(r.created_at)>=created&&Date.parse(r.created_at)<=now,'RUN');saved=p.body;}
  need(saved===p.body&&await proveMain(revision)===true&&clock()<until,'MAIN');deadline=until;return true;
 }catch(e){failed=true;throw e}finally{busy=false}};
 guards.set(auth,{claim:()=>{need(!claimed&&!failed&&deadline>clock(),'REUSE');claimed=true},window:()=>need(!failed&&clock()<deadline,'WINDOW')});return auth;
}
function verifyRow(b){
 const r=b?.result?.[0],v=r?.results?.[0],fields=['generation','desired','expected','leased','blocked','blocked_until_ms','active','old_attention','old_batch','invalid_in_old_batch','valid_pending','counts'];
 need(b?.success===true&&empty(b.errors)&&Array.isArray(b.result)&&b.result.length===1&&r?.success===true&&Array.isArray(r.results)&&r.results.length===1&&exact(v,fields)&&count(r.meta?.rows_read)&&r.meta.rows_read<=2048&&r.meta.rows_written===0,'SQL_RESULT');
 need(pos(v.generation)&&['desired','expected','leased','blocked'].every(k=>[0,1].includes(v[k]))&&['blocked_until_ms','active','old_attention','old_batch','invalid_in_old_batch','valid_pending'].every(k=>count(v[k]))&&v.active<=128&&v.old_attention<=v.active&&v.old_batch<=3&&v.invalid_in_old_batch<=v.old_batch&&v.valid_pending<=v.active,'SQL_SHAPE');
 let c;try{c=JSON.parse(v.counts)}catch{fail('SQL_COUNTS')}
 need(c&&typeof c==='object'&&!Array.isArray(c)&&Object.entries(c).every(([k,n])=>keys.includes(k)&&count(n))&&Object.values(c).reduce((a,b)=>a+b,0)===v.active&&(c.pending??0)+(c.retry_pending??0)===v.valid_pending,'SQL_COUNTS');
 return {...v,counts:Object.fromEntries(keys.map(k=>[k,c[k]??0])),rowsRead:r.meta.rows_read,rowsWritten:0};
}
function verifyCron(b,start,end){
 const a=b?.data?.viewer?.accounts,rs=a?.[0]?.workersInvocationsScheduled;
 need(empty(b?.errors)&&Array.isArray(a)&&a.length===1&&Array.isArray(rs)&&rs.length<30,'CRON_RESULT');
 const events=[];for(const x of rs){const at=Date.parse(x?.datetime),scheduled=Date.parse(x?.scheduledDatetime);need(x?.scriptName===spec.worker&&Number.isFinite(at)&&at>=Date.parse(start)&&at<Date.parse(end)&&Number.isFinite(scheduled)&&typeof x.cron==='string'&&/^[0-9*, /-]{1,60}$/.test(x.cron)&&typeof x.status==='string'&&/^[A-Za-z0-9_ -]{1,60}$/.test(x.status),'CRON_RESULT');if(x.cron===cron)events.push({scheduledAt:new Date(scheduled).toISOString(),observedAt:new Date(at).toISOString(),status:x.status});}
 return {state:events.length?'events_observed':'no_events_returned',start,end,events};
}
// Distinguish inventory failures without printing provider bodies, names or IDs.
// Keep the existing exact inventory and target validators unchanged.
function inventoryCheck(kind,body,expected,validate,report){
 const safe=n=>Number.isSafeInteger(n)&&n>=0?n:null,i=body?.result_info;
 const observation={kind,expected,success:body?.success===true,length:Array.isArray(body?.result)?body.result.length:null,page:safe(i?.page),count:safe(i?.count),totalCount:safe(i?.total_count),totalPages:safe(i?.total_pages)};
 try{const value=validate(body);report('INVENTORY_CHECK',{...observation,verified:true});return value;}
 catch{report('INVENTORY_CHECK',{...observation,verified:false});fail('INVENTORY_'+kind);}
}
async function run({env,authorize,fetcher=fetch,clock=Date.now,report=()=>{}}){
 const guard=guards.get(authorize);need(guard&&await authorize()===true,'AUTH');guard.claim();
 const account=env.ZS_APP_PROD_ACCOUNT_ID,token=env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken=env.ZS_APP_PROD_ZONE_READ_TOKEN,analytics=env.ZS_APP_PROD_ANALYTICS_TOKEN;
 need(/^[a-f0-9]{32}$/.test(account||'')&&account!=='5817f07a73dbb56011012074ce1b11c5'&&[token,zoneToken,analytics].every(v=>/^\S{20,500}$/.test(v||'')),'CONFIG');
 const api='https://api.cloudflare.com/client/v4/',prefix=api+'accounts/'+account+'/',wl='workers/workers?page=1&per_page=100',sp='workers/scripts/'+spec.worker,rate=createBoundedReadRate({report}),started=clock(),day=new Date(started).toISOString().slice(0,10);
 let calls=0,workerId=null,versionId=null,sqlBody=null,sqlSent=false,cronBody=null,cronSent=false,quotaCalls=0;
 const window=()=>{guard.window();const n=clock();need(n>=started&&n-started<=240000&&new Date(n).toISOString().slice(0,10)===day,'WINDOW');return n};
 const transport=async(url,o)=>{window();need(++calls<=18&&o?.redirect==='manual','HTTP_SCOPE');
  const getPaths=[wl,'d1/database?page=1&per_page=100',sp+'/deployments?page=1&per_page=100',sp+'/settings',sp+'/schedules',...(workerId?['workers/workers/'+workerId+'/versions?page=1&per_page=100']:[]),...(versionId?[sp+'/versions/'+versionId]:[])];
  if(o.method==='GET')need(o.body===undefined&&getPaths.some(p=>url===prefix+p)&&o.headers?.authorization==='Bearer '+token,'HTTP_SCOPE');
  else if(o.method==='POST'&&url===prefix+'d1/database/'+apac.database+'/query'){need(!sqlSent&&sqlBody!==null&&o.body===sqlBody&&o.headers?.authorization==='Bearer '+token,'SQL_SCOPE');sqlSent=true;}
  else if(o.method==='POST'&&url===api+'graphql'){need(o.headers?.authorization==='Bearer '+analytics,'HTTP_SCOPE');if(cronBody!==null&&o.body===cronBody){need(!cronSent,'CRON_SCOPE');cronSent=true;}else{let x;try{x=JSON.parse(o.body)}catch{fail('QUOTA_SCOPE')}need(++quotaCalls<=2&&x.variables?.accountTag===account&&typeof x.query==='string'&&(/^query EntryQuota\(/.test(x.query)||/^query ProductionWorkerQuota\(/.test(x.query)),'QUOTA_SCOPE');}}
  else fail('HTTP_SCOPE');
  let r;try{r=await fetcher(url,o)}catch{fail('HTTP_UNKNOWN_NO_RETRY')}need(r?.ok===true&&r.redirected===false&&r.headers?.get('retry-after')==null,'HTTP');return r;
 };
 const client=createClient({account,token,zoneToken,closureReadOnly:true,boundedReadRate:rate,clock,fetcher:transport});
 const read=async path=>(await client({path})).result;
 const w=inventoryCheck('WORKER',await client({path:wl}),1,b=>complete(b,1),report)[0];workerId=w?.id;need(w?.name===spec.worker&&targetCommitment({accountId:account,workerId,databaseId:apac.sourceDb})===targetHash&&w.subdomain?.enabled===true&&w.subdomain?.previews_enabled===false,'TARGET');
 inventoryCheck('DATABASE',await client({path:'d1/database?page=1&per_page=100'}),2,verifyDatabases,report);
 const versions=inventoryCheck('VERSION',await client({path:'workers/workers/'+workerId+'/versions?page=1&per_page=100'}),pins.versionCount,b=>complete(b,pins.versionCount),report),v=versions.find(x=>x.number===pins.version);versionId=v?.id;need(versionHash(versionId)===pins.versionHash,'VERSION');
 const ds=await read(sp+'/deployments?page=1&per_page=100'),d=ds?.deployments?.[0];need(ds?.deployments?.length===pins.deploymentCount&&deploymentCommitment(d?.id)===pins.deploymentHash&&d.versions?.length===1&&d.versions[0].version_id===versionId&&d.versions[0].percentage===100,'DEPLOYMENT');
 const active=await read(sp+'/versions/'+versionId),settings=await read(sp+'/settings');
 const checkBindings=b=>{need(Array.isArray(b)&&new Set(b.map(x=>x.name)).size===b.length,'BINDINGS');const db=b.filter(x=>x.type==='d1');need(db.length===1&&db[0].name==='APP_NATIVE_BFF_DB'&&(db[0].id??db[0].database_id)===apac.database,'DATABASE');for(const [name,value] of Object.entries({ZS_APP_PRODUCTION_REVISION:pins.revision,APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED:'true',ZS_APP_PRODUCTION_CRON_ENABLED:'true'}))need(b.some(x=>x.name===name&&x.type==='plain_text'&&x.text===value),'BINDINGS');};
 need(active?.id===versionId&&active.number===pins.version,'VERSION');checkBindings(active.resources?.bindings);checkBindings(settings?.bindings);
 const schedules=await read(sp+'/schedules');need(Array.isArray(schedules?.schedules)&&JSON.stringify(schedules.schedules.map(x=>x.cron).sort())===JSON.stringify(['*/5 * * * *','0 15 * * *','0-9 3 * * *'].sort()),'CRON_CONFIG');
 const quota=await collectQuota({account,token:analytics,clock,report,fetcher:async(u,o)=>{rate.before();const r=await transport(u,o);rate.after({headers:r.headers,credential:'analytics',status:r.status});return r}});
 need(await authorize()===true,'AUTH');verifyCombinedQuota(quota,window());
 const fresh=async()=>{rate.before();const r=await transport(prefix+wl,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)});rate.after({headers:r.headers,credential:'bootstrap',status:r.status});const x=inventoryCheck('FRESH_WORKER',await r.json(),1,b=>complete(b,1),report)[0];need(x.id===workerId&&x.name===spec.worker,'TARGET');return rateSample(r.headers,window())};
 const pre=await fresh();const now=window(),today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));sqlBody=JSON.stringify({batch:[{sql,params:[today,now]}]});requireFresh(pre,window());rate.before();
 const qr=await transport(prefix+'d1/database/'+apac.database+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:sqlBody,signal:AbortSignal.timeout(20000)});rate.after({headers:qr.headers,credential:'bootstrap',status:qr.status});
 const aggregate=verifyRow(await qr.json()),post=await fresh();need(post.name===pre.name,'REST_BRACKET');report('ENTRY_MENU_ANONYMOUS',{...aggregate,observedAt:new Date(now).toISOString()});
 need(await authorize()===true,'AUTH');const end=new Date(window()).toISOString(),start=new Date(Date.parse(end)-30*60000).toISOString();cronBody=JSON.stringify({query:cronQuery,variables:{accountTag:account,start,end}});rate.before();
 const cr=await transport(api+'graphql',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+analytics,'content-type':'application/json'},body:cronBody,signal:AbortSignal.timeout(15000)});rate.after({headers:cr.headers,credential:'analytics',status:cr.status});
 const history=verifyCron(await cr.json(),start,end);need(await authorize()===true,'AUTH');
 return {state:'read-only-observed',version:pins.version,revision:pins.revision,aggregate,history,apiCalls:calls,rowsWritten:0,lineCalls:0,deployments:0,retryAllowed:false};
}
module.exports={selected,permitExpected,authorization,run,sql,verifyRow,verifyCron,inventoryCheck,pins};
