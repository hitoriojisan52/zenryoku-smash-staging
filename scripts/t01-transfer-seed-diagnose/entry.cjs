'use strict';
const fs=require('node:fs'),cp=require('node:child_process'),p=require('../t01-transfer-business-diagnostic/t01-transfer-cold-provider.cjs'),g=require('../t01-transfer-business-diagnostic/t01-transfer-cold-gate.cjs'),seventh=require('../t01-transfer-business-diagnostic/seventh-stop-proof.cjs'),{F,window,stopped,version,telemetry,sql,database,fail}=require('./proof.cjs');
const W='.github/workflows/t01-transfer-seed-diagnose.yml',gb='https://api.github.com/repos/'+p.REPO+'/',cb='https://api.cloudflare.com/client/v4/accounts/'+p.ACCOUNT,token=x=>/^\S{20,500}$/.test(x??''),sha=x=>/^[a-f0-9]{40}$/.test(x??'');
const command=m=>'Q29-T01-SEED-READ-V1 main='+m+' stopped-run='+F.run+' version='+F.version+' delegate=dot read-only=confirmed',title=id=>'T01 seed read only '+id;
function authorize(e,a,now){
 const m=e.GITHUB_SHA,c=a?.comment;
 if(e.GITHUB_ACTIONS!=='true'||e.RUNNER_ENVIRONMENT!=='github-hosted'||e.GITHUB_REPOSITORY!==p.REPO||e.GITHUB_REPOSITORY_ID!==String(p.REPO_ID)||e.GITHUB_ACTOR_ID!==String(p.OWNER)||e.GITHUB_EVENT_NAME!=='issue_comment'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_RUN_ATTEMPT!=='1'||e.GITHUB_JOB!=='execute'||e.GITHUB_WORKFLOW_REF!==p.REPO+'/'+W+'@refs/heads/main'||e.GITHUB_WORKFLOW_SHA!==m||!sha(m)||!/^\d+$/.test(e.GITHUB_RUN_ID??'')||Number(e.GITHUB_RUN_ID)<=F.run||e.ZS_ISOLATED_ACCOUNT_ID!==p.ACCOUNT||![e.GH_TOKEN,e.ZS_ISOLATED_PROVISION_TOKEN,e.ZS_ISOLATED_ANALYTICS_TOKEN].every(token)||e.ZS_ISOLATED_PROVISION_TOKEN===e.ZS_ISOLATED_ANALYTICS_TOKEN||now<F.end)fail('ENV');
 const at=Date.parse(c?.created_at);
 if(a.action!=='created'||a.repository?.id!==p.REPO_ID||a.repository?.full_name!==p.REPO||a.sender?.id!==p.OWNER||a.issue?.number!==p.ISSUE||a.issue?.state!=='open'||a.issue?.pull_request!=null||c?.user?.id!==p.OWNER||c.author_association!=='OWNER'||c.body!==command(m)||!Number.isSafeInteger(c.id)||c.id<=F.permit||c.created_at!==c.updated_at||at<F.end||!Number.isFinite(at)||at>now||now-at>1800000)fail('PERMIT');
 return Object.freeze({main:m,run:Number(e.GITHUB_RUN_ID),permit:c.id,created:c.created_at,gh:e.GH_TOKEN,cf:e.ZS_ISOLATED_PROVISION_TOKEN,ro:e.ZS_ISOLATED_ANALYTICS_TOKEN});
}
function gate(c,x,now){
 const match=(r,id,m,w,wid)=>r?.id===id&&r.workflow_id===wid&&r.head_sha===m&&r.repository?.id===p.REPO_ID&&r.head_repository?.id===p.REPO_ID&&r.head_branch==='main'&&r.event==='issue_comment'&&r.run_attempt===1&&r.actor?.id===p.OWNER&&r.triggering_actor?.id===p.OWNER&&[w,w+'@main',w+'@refs/heads/main'].includes(r.path);
 if(x.main?.object?.sha!==c.main||x.workflow?.path!==W||x.workflow.state!=='active'||!match(x.current,c.run,c.main,W,x.workflow.id)||x.current.display_title!==title(c.permit)||x.current.status!=='in_progress'||x.current.conclusion!==null||!match(x.previous,F.run,F.main,p.WORKFLOW,F.workflowId)||x.previous.display_title!=='T01 business diagnostic '+F.permit||x.previous.status!=='completed'||x.previous.conclusion!=='failure'||x.jobs?.total_count!==2||x.jobs.jobs?.length!==2||x.jobs.jobs.some(j=>j.run_id!==F.run||j.status!=='completed')||!x.jobs.jobs.some(j=>j.id===F.offline&&j.name==='offline'&&j.conclusion==='success')||!x.jobs.jobs.some(j=>j.id===F.job&&j.name==='execute'&&j.conclusion==='failure'))fail('RUN_PROOF');
 const a=x.comment,r=x.runs;
 if(a?.id!==c.permit||a.user?.id!==p.OWNER||a.author_association!=='OWNER'||a.issue_url!==gb+'issues/'+p.ISSUE||a.body!==command(c.main)||a.created_at!==c.created||a.updated_at!==c.created||a.minimized===true||now-Date.parse(c.created)>1800000||now<Date.parse(c.created)||!Array.isArray(r?.workflow_runs)||r.total_count!==r.workflow_runs.length||r.total_count>100||new Set(r.workflow_runs.map(y=>y.id)).size!==r.workflow_runs.length||r.workflow_runs.some(y=>y.workflow_id!==x.workflow.id||y.event!=='issue_comment'||!sha(y.head_sha))||r.workflow_runs.filter(y=>/^T01 seed read only [1-9][0-9]*$/.test(y.display_title??'')).length!==1||!r.workflow_runs.some(y=>y.id===c.run&&y.display_title===title(c.permit)))fail('SINGLE_USE');
 return g.appProof(x.app,x.ci);
}
async function execute(c,{fetcher=fetch,clock=Date.now,loadLog,quota,emit=()=>{}}){
 // Closed transport. No raw result, secret, generic SQL or mutation leaves.
 let calls=0;
 const request=async(url,method,key,body,limit=4*1024*1024)=>{
  if(++calls>40)fail('REQUEST_LIMIT');
  const r=await fetcher(url,{method,redirect:'manual',headers:{authorization:'Bearer '+key,accept:'application/json',...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
  if(!r.ok||r.redirected!==false||url.startsWith(gb)&&r.headers.get('link'))fail(r.status===429?'RATE_LIMIT':'HTTP');return p.readJsonBounded(r,limit);
 };
 const gh=path=>request(gb+path,'GET',c.gh);
 const cf=async(path,method='GET',body,key=c.cf,limit)=>{const x=await request(cb+path,method,key,body,limit);if(x?.success!==true||x.errors!=null&&(!Array.isArray(x.errors)||x.errors.length))fail('ACK');return x;};
 const proof=async()=>gate(c,{main:await gh('git/ref/heads/main'),current:await gh('actions/runs/'+c.run),workflow:await gh('actions/workflows/'+W.split('/').at(-1)),runs:await gh('actions/workflows/'+W.split('/').at(-1)+'/runs?event=issue_comment&per_page=100'),comment:await gh('issues/comments/'+c.permit),previous:await gh('actions/runs/'+F.run),jobs:await gh('actions/runs/'+F.run+'/jobs?filter=latest&per_page=100'),app:await gh('pulls/1282'),ci:await gh('actions/runs?event=pull_request&head_sha='+p.CANDIDATE+'&per_page=100')},clock());
 await proof();const old=await loadLog(F.job);if(old?.requestedJobId!==F.job||!stopped(old.content))fail('LOG');emit({phase:'SEED_STOP_PROVEN',run:F.run,previousRequestResend:false});
 const worker='/workers/workers/'+F.worker,db='/d1/database/'+F.db;
 p.verifyWorker((await cf(worker)).result,F.worker,true);p.verifyDb((await cf(db)).result,F.db);
 if(seventh.verifyHistory((await cf('/workers/scripts/'+p.NAME+'/deployments')).result,F.version)!==F.deployment||!seventh.verifyInventory(await cf(worker+'/versions?page=1&per_page=100'),F.version))fail('HISTORY');
 version((await cf(worker+'/versions/'+F.version+'?include=modules','GET',undefined,c.cf,8*1024*1024)).result,clock());
 const q=await quota({account:p.ACCOUNT,token:c.ro,now:clock(),fetcher:async(url,opt)=>{
  const x=JSON.parse(opt.body),day=new Date(clock()).toISOString().slice(0,10);
  if(url!=='https://api.cloudflare.com/client/v4/graphql'||opt.method!=='POST'||opt.redirect!=='manual'||opt.headers.authorization!=='Bearer '+c.ro||x.variables?.accountTag!==p.ACCOUNT||x.variables?.day!==day||x.query!=='query EntryQuota($accountTag: string!, $day: Date!) { viewer { accounts(filter:{accountTag:$accountTag}) { d1AnalyticsAdaptiveGroups(limit:1,filter:{date_geq:$day,date_leq:$day},orderBy:[date_DESC]) { dimensions { date } sum { rowsRead rowsWritten } } } } }')fail('QUOTA_SCOPE');return fetcher(url,opt);
 }});
 if(q?.withinReserve!==true||q.rowsRead+10000>=3500000||q.rowsWritten>=70000)fail('QUOTA');
 const plan=(await cf('/observability/usage/limit','GET',undefined,c.ro)).result;if(plan?.plan!=='free'||plan.status!=='normal'||plan.sample_rate!==1||!['events','bytes'].includes(plan.limit?.unit)||!Number.isSafeInteger(plan.limit.daily)||plan.limit.daily<=0)fail('LOG_QUOTA');
 const day=new Date(clock()).toISOString().slice(0,10),begin=Date.parse(day+'T00:00:00.000Z'),usage=(await cf('/workers/observability/usage?from='+begin+'&to='+clock(),'GET',undefined,c.ro)).result;
 if(!Number.isSafeInteger(usage?.events)||usage.events<0||!Array.isArray(usage.breakdown)||usage.breakdown.some(x=>Date.parse(x.bin)!==begin||!Number.isSafeInteger(x.count)||x.count<0||!Number.isSafeInteger(x.eventSize)||x.eventSize<0)||usage.breakdown.reduce((n,x)=>n+x.count,0)!==usage.events)fail('LOG_USAGE');
 const used=usage.breakdown.reduce((n,x)=>n+x.eventSize,0);if(!Number.isSafeInteger(used)||(plan.limit.unit==='bytes'?used+256*1024:usage.events+1)>=Math.min(plan.limit.daily,plan.limit.unit==='bytes'?plan.limit.daily:200000)*0.7)fail('LOG_RESERVE');
 const t=telemetry((await cf('/workers/observability/telemetry/query','POST',window,c.ro,256*1024)).result);
 if(q.day!==new Date(clock()).toISOString().slice(0,10)||!Number.isFinite(Date.parse(q.observedAt))||clock()-Date.parse(q.observedAt)>60000||Date.parse(q.observedAt)>clock()||sql.length!==22||sql.some(x=>!/^SELECT /.test(x.sql)||x.params.some(y=>typeof y!=='string')))fail('READ_SCOPE');
 const a=await cf(db+'/query','POST',{batch:sql});if(!Array.isArray(a.result)||a.result.length!==sql.length||a.result.some(z=>z.success!==true||!Array.isArray(z.results)||z.meta?.rows_written!==0||!Number.isSafeInteger(z.meta?.rows_read)||z.meta.rows_read<0))fail('SQL_ACK');
 const reads=a.result.reduce((n,z)=>n+z.meta.rows_read,0);if(reads>10000)fail('READ_BUDGET');
 const d=database(a.result.map(z=>z.results));await proof();const result={phase:'SEED_READ_RESULT',...t,...d,rowsRead:reads,rowsWritten:0,appRequests:0,versionWrites:0,retryAllowed:false};emit(result);return result;
}
module.exports={W,command,title,authorize,gate,execute};
if(require.main===module)(async()=>{const e=process.env,c=authorize(e,JSON.parse(fs.readFileSync(e.GITHUB_EVENT_PATH,'utf8')),Date.now());if(cp.execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()!==c.main)fail('CHECKOUT');await execute(c,{loadLog:jobId=>require('../app-native-production-normal-execution.cjs').readPublicPushStageLog({fetcher:fetch,token:c.gh,jobId}),quota:require('../../candidate/scripts/d1-quota-preflight.cjs').checkQuota,emit:x=>console.log('T01_SEED_DIAG '+JSON.stringify(x))});})().catch(e=>{console.error(/^T01_[A-Z_]+$/.test(e?.message??'')?e.message:'T01_SEED_DIAG_STOP');process.exitCode=1;});
