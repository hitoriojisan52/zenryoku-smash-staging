'use strict';
// Read-only reconciliation of the ACKed isolated T01 resources. No application
// fetch, creation, version upload, DDL, replay, cleanup, or shared DB access.
const p=require('./t01-provider-execution.cjs'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const WORKFLOW='.github/workflows/t01-existing-inspect.yml',OLD=52790089533,OLD_JOB=163401048662,OLD_MAIN='492807717c7b05f0b2fa04b215c393b153f4c5bf',OLD_PERMIT=8227106426;
const W='74e310512aef4b43bf81dfc7b33de646',DB='ab6aa637-0fe1-49c2-88d5-b4eedd632548',V='d0d874f7-c98f-4ac7-9fd5-72de29d8d6b0',DEP='5cd2a21e-6c97-44a4-b2ef-4fcf8e479235',BUNDLE='0910adeb57d3ba8177d39d6597ca4c6a9d3955b1fe8ca9a691e709821f9ae5c9';
const GH='https://api.github.com/repos/'+p.REPO+'/',CF='https://api.cloudflare.com/client/v4/accounts/'+p.ACCOUNT,wu='/workers/workers/'+W,du='/d1/database/'+DB;
const sha=x=>/^[a-f0-9]{40}$/.test(x??''),fail=x=>{throw Error('T01_INSPECT_'+x)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),digest=x=>crypto.createHash('sha256').update(x).digest('hex');
const command=main=>'Q29-T01-EXISTING-INSPECT-V1 main='+main+' stopped-run='+OLD+' worker='+W+' db='+DB;
const title=id=>'T01 existing resource inspection '+id;
const tables=['app_liff_challenges','app_liff_sessions','app_auth_browsers','app_auth_attempts','app_auth_sessions','app_auth_audit','app_entry_tournaments','app_entry_tournament_operations','app_entry_document_operations','app_entry_capacity_versions','app_entry_capacity_parts','app_entry_capacity_copy_links','app_entry_shared_layouts','app_entry_guidance_originals','app_entry_originals','app_entry_submission_copies','app_entry_categories','app_entry_schedule_overrides','app_entry_applications'];
const aggregate='SELECT (SELECT COUNT(*) FROM t01_isolated_fixture WHERE singleton=1 AND fixture_id=? AND revision=?) AS marker_match, '+tables.map((t,i)=>'EXISTS(SELECT 1 FROM '+t+' LIMIT 1) AS n'+i).join(', ');
const plan=[{sql:aggregate,params:[p.fixtureId,p.CANDIDATE]}];
const oldWindow=p.telemetryQuery(Date.parse('2026-12-30T16:20:14Z'),Date.parse('2026-12-30T16:35:14Z'));
function auth(e,event,now=Date.now()){
 const c=event?.comment,i=event?.issue,m=e.GITHUB_SHA;
 if(e.GITHUB_ACTIONS!=='true'||e.RUNNER_ENVIRONMENT!=='github-hosted'||e.GITHUB_REPOSITORY!==p.REPO||e.GITHUB_REPOSITORY_ID!==String(p.REPO_ID)||e.GITHUB_ACTOR_ID!==String(p.OWNER)||e.GITHUB_EVENT_NAME!=='issue_comment'||e.GITHUB_RUN_ATTEMPT!=='1'||e.GITHUB_JOB!=='execute'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_WORKFLOW_REF!==p.REPO+'/'+WORKFLOW+'@refs/heads/main'||e.GITHUB_WORKFLOW_SHA!==m||!sha(m)||!/^\d+$/.test(e.GITHUB_RUN_ID)||Number(e.GITHUB_RUN_ID)<=OLD||e.ZS_ISOLATED_ACCOUNT_ID!==p.ACCOUNT||![e.GH_TOKEN,e.ZS_ISOLATED_PROVISION_TOKEN,e.ZS_ISOLATED_ANALYTICS_TOKEN].every(x=>/^\S{20,500}$/.test(x??''))||e.ZS_ISOLATED_PROVISION_TOKEN===e.ZS_ISOLATED_ANALYTICS_TOKEN)fail('ENV');
 const at=Date.parse(c?.created_at);
 if(event?.action!=='created'||event.repository?.id!==p.REPO_ID||event.repository?.full_name!==p.REPO||event.sender?.id!==p.OWNER||i?.number!==p.ISSUE||i.state!=='open'||i.pull_request!=null||c?.user?.id!==p.OWNER||c.author_association!=='OWNER'||c.body!==command(m)||!Number.isSafeInteger(c.id)||c.id<=OLD_PERMIT||c.created_at!==c.updated_at||!Number.isFinite(at)||at>now||now-at>1800000)fail('EVENT');
 return {main:m,run:Number(e.GITHUB_RUN_ID),permit:c.id,created:c.created_at,gh:e.GH_TOKEN,cf:e.ZS_ISOLATED_PROVISION_TOKEN,ro:e.ZS_ISOLATED_ANALYTICS_TOKEN};
}
function oldProof(log){
 const lines=log.split(/\r?\n/).map(x=>x.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z /,'')).filter(x=>x.startsWith('T01_CONTINUATION ')).map(x=>JSON.parse(x.slice(17)));
 const one=(phase,check)=>{const a=lines.filter(x=>x.phase===phase);if(a.length!==1||!check(a[0]))fail('OLD_LOG');};
 one('CREATE_WORKER',x=>x.attempt===1);one('CREATE_D1',x=>x.attempt===1);one('ROLLBACK_PROBE',x=>x.attempt===1);one('INITIALIZE',x=>x.attempt===1&&x.statements===230&&x.batchDigest==='a735f3f32492523cdd628c25b1071ac2ff0a061d449bf481bc706778c02a3333');one('WORKER_ACK',x=>x.workerId===W);one('D1_ACK',x=>x.databaseId===DB);one('INIT_VERIFIED',x=>x.databaseId===DB&&x.rowsWritten===479);one('VERSION_UPLOAD',x=>x.attempt===1&&x.bundleDigest===BUNDLE&&x.workerId===W&&x.databaseId===DB);one('VERSION_ACK',x=>x.version===V);
 one('READY_PRIVATE',x=>x.workerId===W&&x.databaseId===DB&&x.version===V&&x.deployment===DEP);
 one('SINGLE_RUN',x=>x.attempt===1&&x.fixtureId===p.fixtureId);
 one('STOP_NO_RETRY',x=>x.stage==='QUOTA'&&x.code==='T01_CONTINUATION_STOP_NO_RETRY'&&x.retryAllowed===false);
 const ordered=['CREATE_WORKER','WORKER_ACK','CREATE_D1','D1_ACK','ROLLBACK_PROBE','INITIALIZE','INIT_VERIFIED','VERSION_UPLOAD','VERSION_ACK','READY_PRIVATE','SINGLE_RUN','STOP_NO_RETRY'];if(!same(lines.filter(x=>ordered.includes(x.phase)).map(x=>x.phase),ordered)||lines.some(x=>x.phase==='TRACE'||x.phase==='PASS')||lines.at(-1)?.phase!=='STOP_NO_RETRY')fail('OLD_LOG');
}
function version(v,now){
 const ex=v?.bindings?.find(b=>b.name==='T01_EXPIRES')?.text;
 if(!/^\d{13}$/.test(ex??'')||Number(ex)>=now||Number(ex)<Date.parse('2026-12-30T16:20:14Z')||Number(ex)>oldWindow.timeframe.to)fail('GATE_NOT_EXPIRED');
 if(digest(Buffer.from(v?.modules?.[0]?.content_base64??'','base64'))!==BUNDLE)fail('BUNDLE');
 p.verifyVersion(v,V,p.bindings(DB,{T01_GATE:'not-read',T01_AUTH:'not-read',T01_AUDIT:'not-read'},Number(ex)),Buffer.from(v.modules[0].content_base64,'base64'));
 return true;
}
function aggregateResult(x){
 if(!Array.isArray(x)||x.length!==1||x[0]?.success!==true||x[0].meta?.rows_written!==0||!Number.isSafeInteger(x[0].meta?.rows_read)||x[0].meta.rows_read<0||x[0].meta.rows_read>10000||!Array.isArray(x[0].results)||x[0].results.length!==1)fail('SQL_ACK');
 const row=x[0].results[0];
 if(Object.keys(row).length!==tables.length+1||row.marker_match!==1||tables.some((_,i)=>row['n'+i]!==0))fail('NOT_PRISTINE');
 return x[0].meta.rows_read;
}
async function inspect({c,fetcher=fetch,now=Date.now,quota,workerQuota,emit=()=>{},versionCheck=version}){
 const read=async(url,secret,body,raw=false)=>{
  const r=await fetcher(url,{method:body?'POST':'GET',headers:{authorization:'Bearer '+secret,accept:'application/json',...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:'manual',signal:AbortSignal.timeout(15000)});
  if(!r.ok||r.redirected!==false||r.headers.get('link'))fail('HTTP');
  const t=await r.text();if(Buffer.byteLength(t)>8*1024*1024)fail('SIZE');return raw?t:JSON.parse(t);
 };
 const gh=s=>read(GH+s,c.gh),cf=async(s,secret=c.cf,body)=>{const b=await read(CF+s,secret,body);if(b.success!==true||b.errors?.length)fail('CF_ACK');return b;};
 const current=await gh('git/ref/heads/main'),run=await gh('actions/runs/'+c.run),old=await gh('actions/runs/'+OLD),comment=await gh('issues/comments/'+c.permit),inv=await gh('actions/workflows/t01-existing-inspect.yml/runs?event=issue_comment&per_page=100'),jobs=await gh('actions/runs/'+OLD+'/jobs?filter=latest&per_page=100');
 const workflow=await gh('actions/workflows/t01-existing-inspect.yml');
 const valid=(r,id,main,w)=>r?.id===id&&r.head_sha===main&&r.repository?.id===p.REPO_ID&&r.head_repository?.id===p.REPO_ID&&r.head_branch==='main'&&r.event==='issue_comment'&&r.run_attempt===1&&r.actor?.id===p.OWNER&&r.triggering_actor?.id===p.OWNER&&[w,w+'@main',w+'@refs/heads/main'].includes(r.path);
 if(current.object?.sha!==c.main||!valid(run,c.run,c.main,WORKFLOW)||run.workflow_id!==workflow.id||workflow.path!==WORKFLOW||workflow.state!=='active'||run.display_title!==title(c.permit)||run.status!=='in_progress'||run.conclusion!==null||!valid(old,OLD,OLD_MAIN,'.github/workflows/t01-provider-continuation.yml')||old.conclusion!=='failure'||old.status!=='completed'||old.workflow_id!==474581432||old.display_title!=='T01 first-use continuation '+OLD_PERMIT||!Array.isArray(jobs.jobs)||jobs.total_count!==2||jobs.jobs.length!==2||new Set(jobs.jobs.map(j=>j.name)).size!==2||jobs.jobs.some(j=>j.run_id!==OLD||j.status!=='completed')||!jobs.jobs.some(j=>j.id===OLD_JOB&&j.name==='execute'&&j.conclusion==='failure')||!jobs.jobs.some(j=>j.name==='offline'&&j.conclusion==='success'))fail('RUN');
 if(comment.id!==c.permit||comment.user?.id!==p.OWNER||comment.author_association!=='OWNER'||comment.issue_url!==GH+'issues/'+p.ISSUE||comment.body!==command(c.main)||comment.created_at!==c.created||comment.updated_at!==c.created||comment.minimized===true||now()-Date.parse(c.created)>1800000||!Array.isArray(inv.workflow_runs)||inv.total_count!==inv.workflow_runs.length||inv.total_count>100||new Set(inv.workflow_runs.map(r=>r.id)).size!==inv.workflow_runs.length||inv.workflow_runs.some(r=>r.event!=='issue_comment'||r.workflow_id!==workflow.id||!sha(r.head_sha))||inv.workflow_runs.filter(r=>r.display_title?.startsWith('T01 existing resource inspection ')).length!==1||!inv.workflow_runs.some(r=>r.id===c.run&&r.display_title===title(c.permit)))fail('PERMIT');
 // GitHub job log endpoint may redirect; caller obtains verified job log via
 // the preexisting restricted downloader, not any arbitrary location.
 await oldProof(await c.loadOldLog());emit({phase:'OLD_STOP_PROVEN'});
 const graphRead=require('./t01-provider-diagnose-once.cjs').readTransport({...c,runId:String(c.run),permit:String(c.permit)},fetcher,now);
 const gql=(url,opt)=>{if(url!=='https://api.cloudflare.com/client/v4/graphql'||opt.headers?.authorization!=='Bearer '+c.ro)fail('GRAPH_SCOPE');return graphRead(url,opt);};
 const budget=async()=>{const d=await quota({account:p.ACCOUNT,token:c.ro,now:now(),fetcher:gql}),w=await workerQuota({account:p.ACCOUNT,token:c.ro,now:now(),fetcher:gql});
 if(d.withinReserve!==true||d.day!==new Date(now()).toISOString().slice(0,10)||!Number.isSafeInteger(d.rowsRead)||d.rowsRead<0||d.rowsRead+10000>=3500000||!Number.isSafeInteger(d.rowsWritten)||d.rowsWritten<0||d.rowsWritten>=70000||w.state!=='MEASURED_ESTIMATE'||!Number.isSafeInteger(w.requests)||w.requests<0||w.requests>=70000)fail('QUOTA');
 const o=(await cf('/observability/usage/limit',c.ro)).result,day=new Date(now()).toISOString().slice(0,10);
 const u=(await cf('/workers/observability/usage?from='+Date.parse(day+'T00:00:00.000Z')+'&to='+now(),c.ro)).result;
 if(o?.plan!=='free'||o.status!=='normal'||o.sample_rate!==1||!['bytes','events'].includes(o.limit?.unit)||!Number.isSafeInteger(o.limit.daily)||!Array.isArray(u?.breakdown)||!Number.isSafeInteger(u.events)||u.events<0||u.breakdown.some(x=>Date.parse(x.bin)!==Date.parse(day+'T00:00:00.000Z')||!Number.isSafeInteger(x.count)||x.count<0||!Number.isSafeInteger(x.eventSize)||x.eventSize<0)||u.breakdown.reduce((n,x)=>n+x.count,0)!==u.events)fail('LOG_QUOTA');
 const used=u.breakdown.reduce((n,x)=>n+x.eventSize,0),cap=o.limit.unit==='bytes'?o.limit.daily:Math.min(o.limit.daily,200000);
 if(!Number.isSafeInteger(used)||(o.limit.unit==='bytes'?used+1024*1024:u.events+10)>=cap*0.7)fail('LOG_RESERVE');
 emit({phase:'QUOTA_PASS',d1Read:d.rowsRead,d1Write:d.rowsWritten,workerRequests:w.requests,freePlan:true});};
 await budget();
 p.verifyWorker((await cf(wu)).result,W,true);p.verifyDb((await cf(du)).result,DB);
 if(versionCheck((await cf(wu+'/versions/'+V+'?include=modules')).result,now())!==true)fail('VERSION_CHECK');
 if(p.verifyDeployment((await cf('/workers/scripts/'+p.NAME+'/deployments')).result,V)!==DEP)fail('DEPLOYMENT');
 const sub=(await cf('/workers/scripts/'+p.NAME+'/subdomain')).result,sched=(await cf('/workers/scripts/'+p.NAME+'/schedules')).result,domains=(await cf('/workers/domains?service='+p.NAME)).result;
 if(sub?.enabled!==false||sub?.previews_enabled!==false||!Array.isArray(sched?.schedules)||sched.schedules.length||!Array.isArray(domains)||domains.length)fail('SURFACE');
 const z=await read('https://api.cloudflare.com/client/v4/zones?account.id='+p.ACCOUNT+'&page=1&per_page=50&type=full,partial,secondary,internal',c.ro),i=z.result_info;
 if(z.success!==true||z.errors?.length||!Array.isArray(z.result)||!i||i.page!==1||i.per_page!==50||i.count!==z.result.length||i.total_count!==z.result.length||z.result.length>50||new Set(z.result.map(x=>x.id)).size!==z.result.length||z.result.some(x=>! /^[a-f0-9]{32}$/.test(x.id)||x.account?.id!==p.ACCOUNT))fail('ZONE');
 for(const x of z.result){const r=await read('https://api.cloudflare.com/client/v4/zones/'+x.id+'/workers/routes',c.ro);if(r.success!==true||r.errors?.length||!Array.isArray(r.result)||r.result.length>1000||new Set(r.result.map(y=>y.id)).size!==r.result.length||r.result.some(y=>y.script===p.NAME||! /^[a-f0-9]{32}$/.test(y.id)||typeof y.pattern!=='string'||!y.pattern||y.script!=null&&(typeof y.script!=='string'||!y.script))||r.result_info&&(r.result_info.total_count!==r.result.length||r.result_info.count!==r.result.length||r.result_info.page!==1))fail('ROUTE');}
 emit({phase:'EXPIRED_PRIVATE_VERSION_PROVEN',worker:W,db:DB,version:V,deployment:DEP,bundle:BUNDLE});
 await budget();const t=(await cf('/workers/observability/telemetry/query',c.ro,oldWindow)).result;
 if(t?.run?.accountId!==p.ACCOUNT||t.run.dry!==true||t.run.status!=='COMPLETED'||t.statistics?.abr_level!==undefined&&t.statistics.abr_level!==1||!Array.isArray(t.events?.events)||t.events.count!==t.events.events.length||t.events.count>34||t.events.events.some(x=>x.dataset!=='cloudflare-workers'||x.$metadata?.service!==p.NAME||x.$metadata?.type!=='cf-worker-event'||x.$workers?.scriptName!==p.NAME||x.$workers?.scriptVersion?.id!==V||x.$workers?.eventType!=='fetch'||x.$workers?.truncated===true||x.$workers?.preview))fail('TELEMETRY');
 emit({phase:'OLD_INVOCATION_COUNT',count:t.events.count});
 if((await gh('git/ref/heads/main')).object?.sha!==c.main)fail('MAIN_MOVED');
 await budget();const rowsRead=aggregateResult((await cf(du+'/query',c.cf,{batch:plan})).result);
 emit({phase:'PRISTINE_AGGREGATE',marker:1,emptyTables:tables.length,rowsRead,rowsWritten:0});
 emit({phase:'INSPECTION_COMPLETE',oldInvocations:t.events.count,newGenerationEligible:t.events.count===0,readOnly:true,retryAllowed:false});
}
module.exports={auth,oldProof,version,aggregateResult,inspect,command,title,plan,OLD,OLD_JOB,W,DB,V,DEP,BUNDLE,WORKFLOW};
if(require.main===module){(async()=>{const root=path.resolve(process.argv[2]),e=process.env,c=auth(e,JSON.parse(fs.readFileSync(e.GITHUB_EVENT_PATH,'utf8')));if(cp.execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()!==c.main||cp.execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim()!==p.CANDIDATE)fail('CHECKOUT');c.loadOldLog=async()=>{const r=await require('./app-native-production-normal-execution.cjs').readPublicPushStageLog({fetcher:fetch,token:c.gh,jobId:OLD_JOB});if(r.requestedJobId!==OLD_JOB)fail('LOG_JOB');return r.content;};await inspect({c,quota:require(path.join(root,'scripts/d1-quota-preflight.cjs')).checkQuota,workerQuota:require(path.join(root,'scripts/shared-worker-analytics.cjs')).checkWorkerAnalytics,emit:x=>console.log('T01_INSPECT '+JSON.stringify(x))});})().catch(e=>{console.error('T01_INSPECT '+JSON.stringify({phase:'STOP_NO_RETRY',code:/^T01_(?:INSPECT|PROVIDER)_[A-Z_]+$/.test(e?.message??'')?e.message:'T01_INSPECT_UNKNOWN',retryAllowed:false}));process.exitCode=1;});}
