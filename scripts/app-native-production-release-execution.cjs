'use strict';
// One fixed first-publication configuration route. Existing closed deployment
// and LINE routes remain unchanged. No version upload, D1 query or LINE secret.
const fs=require('node:fs'),{execFileSync}=require('node:child_process');
const {pins,cron,observeV9Surface,createPublicationSequence}=require('./app-native-production-release-surface.cjs');
const {spec}=require('./app-native-production-target.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {createClient,createBoundedReadRate,targetHash}=require('./app-native-production-version-reset.cjs');
const {complete}=require('./app-native-production-upload-diagnostic.cjs');
const {rateSample,requireFresh}=require('./app-native-production-registration-evidence.cjs');
const {mutationRate,confirmBracket}=require('./app-native-production-normal-execution.cjs');
const {productionLineMenuTarget}=require('./app-native-production-full-menu.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',ownerId=357278270,repositoryId=1459765623,workflowId=442113753,workflow='.github/workflows/app-native-production-normal-closed.yml';
const production='bedbc67e635d4c30c442a9744777e0e9e0295eaa',designRecord=7549125639,releaseRecord=7548754815;
const mode='initial_release_surface',otherModes=['initial_release_line_cutover','initial_developer_reserve','apac_data_migration','ordinary_closed_update','initial_release_version_upload','initial_release_existing_version_deploy','initial_release_line_menu_prepare','initial_release_line_menu_inspect'];
const fail=c=>{throw Error('PROD_RELEASE_EXEC_'+c)},need=(v,c)=>{if(!v)fail(c)};
const pos=n=>Number.isSafeInteger(n)&&n>0,hex=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const same=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
const exact=(a,b)=>a&&typeof a==='object'&&!Array.isArray(a)&&same(a,b);
function scopeFor(revision,runNumber){
 need(hex(revision)&&pos(runNumber)&&runNumber>42,'SCOPE');
 return {revision,workflowId,runNumber,operation:'open-fixed-v9',designRecord,releaseRecord,appRevision:pins.appRevision,
  versionHash:pins.versionHash,deploymentHash:pins.deploymentHash,database:pins.database,cron:[...cron],
  dailyUsagePolicy:'FIRST_RELEASE_UNMEASURED_ONLY',restRatePolicy:'COMPLETE_FRESH_BRACKET',
  maxManagementCalls:60,maxConfigurationWrites:2,maxPublicChecks:2};
}
const ownerRecord=(c,n)=>c?.id===n&&c.issue_url==='https://api.github.com/repos/'+repo+'/issues/517'&&c.author_association==='OWNER'&&c.user?.id===ownerId&&c.user.login===owner&&c.user.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&typeof c.body==='string'&&c.body.length<=8192;
function parse(c){try{return JSON.parse(c.body)}catch{fail('RECORD')}}
async function authorize({env,event,get,clock=Date.now}){
 const rev=env.GITHUB_SHA,n=Number(env.GITHUB_RUN_NUMBER),run=Number(env.GITHUB_RUN_ID),id=Number(event?.inputs?.permit_record),i=event?.inputs;
 need(env.GITHUB_ACTIONS==='true'&&env.RUNNER_ENVIRONMENT==='github-hosted'&&env.GITHUB_REPOSITORY===repo&&env.GITHUB_REPOSITORY_ID===String(repositoryId)&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='workflow_dispatch'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_JOB==='publish_initial_surface'&&env.GITHUB_ACTOR_ID===String(ownerId)&&env.GITHUB_ACTOR===owner&&env.GITHUB_WORKFLOW_REF===repo+'/'+workflow+'@refs/heads/main'&&env.GITHUB_WORKFLOW_SHA===rev&&hex(rev)&&env.ZS_APP_PROD_EXPECTED_SHA===rev&&event?.repository?.id===repositoryId&&event.sender?.id===ownerId&&event.sender.login===owner&&i?.expected_sha===rev&&i?.[mode]==='true'&&otherModes.every(k=>i[k]==='false')&&['main','refs/heads/main'].includes(event.ref)&&[n,run,id].every(pos)&&n>42&&['ZS_APP_PROD_FREE_CONFIRMED','ZS_APP_PROD_SCOPE_CONFIRMED','ZS_APP_PROD_ZONE_SCOPE_CONFIRMED'].every(k=>env[k]==='true'),'AUTH');
 const scope=scopeFor(rev,n);
 let immutable=null,deadline=0,terminal=false,claimed=false,checks=0;
 async function refresh(){
  need(!terminal,'AUTH_TERMINAL');
  try{
   need(++checks<=5,'AUTH_BUDGET');
   const p=await get('/issues/comments/'+id);need(ownerRecord(p,id),'PERMIT');const v=parse(p);
   need(pos(v.approvalRecord)&&v.approvalRecord!==id&&exact(v,{kind:'zs-prod-release-surface-permit-v1',approvalRecord:v.approvalRecord,...scope,validUntil:v.validUntil}),'PERMIT');
   const a=await get('/issues/comments/'+v.approvalRecord),r=await get('/actions/runs/'+run),m=await get('/branches/main'),prod=await get('/branches/production');
   need(ownerRecord(a,v.approvalRecord)&&exact(parse(a),{kind:'zs-prod-release-surface-approval-v1',...scope})&&m?.commit?.sha===rev&&prod?.commit?.sha===production,'APPROVAL');
   need(r?.id===run&&r.workflow_id===workflowId&&r.run_number===n&&r.run_attempt===1&&r.head_sha===rev&&r.head_branch==='main'&&r.event==='workflow_dispatch'&&[workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path)&&r.status==='in_progress'&&r.conclusion===null&&r.actor?.id===ownerId&&r.triggering_actor?.id===ownerId&&r.repository?.id===repositoryId&&r.head_repository?.id===repositoryId,'RUN');
   const now=clock(),approved=Date.parse(a.created_at),created=Date.parse(p.created_at),started=Date.parse(r.created_at),until=Date.parse(v.validUntil);
   need([now,approved,created,started,until].every(Number.isFinite)&&new Date(until).toISOString()===v.validUntil&&approved<=created&&created<=started&&started<=now&&now<until&&until-created<=3600000,'WINDOW');
   const mark=JSON.stringify([p.body,p.created_at,a.body,a.created_at]);need(immutable===null||immutable===mark,'CHANGED');
   immutable=mark;deadline=until;return true;
  }catch(e){terminal=true;throw e}
 }
 // These are the distinct user instructions. An old inspect or deployment
 // permit can never be converted into publication authority.
 const d=await get('/issues/comments/'+designRecord),a=await get('/issues/comments/'+releaseRecord);
 need(ownerRecord(d,designRecord)&&d.body.includes('本人原文：承認します。後続を進めて下さい。')&&ownerRecord(a,releaseRecord)&&a.body.includes('今回限定の利用量未取得時の代替条件と正式公開・Cron設定・LINE切替を一括承認します。'),'POLICY');
 await refresh();
 return {scope:Object.freeze(scope),refresh,local:()=>need(!terminal&&clock()<deadline,'WINDOW'),claim(){need(!claimed,'REPLAY');claimed=true}};
}
function safeCronWindow(ms){
 const d=new Date(ms),minute=d.getUTCHours()*60+d.getUTCMinutes();
 return Number.isFinite(ms)&&!(minute>=165&&minute<=205)&&!(minute>=885&&minute<=915);
}
async function execute({env,auth,fetcher=fetch,clock=Date.now,report=()=>{},observer=observeV9Surface}){
 const account=env.ZS_APP_PROD_ACCOUNT_ID,token=env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken=env.ZS_APP_PROD_ZONE_READ_TOKEN;
 need(/^[a-f0-9]{32}$/.test(account||'')&&account!=='5817f07a73dbb56011012074ce1b11c5'&&[token,zoneToken].every(x=>/^\S{20,500}$/.test(x||''))&&exact(auth.scope,scopeFor(auth.scope.revision,auth.scope.runNumber)),'CONFIG');
 auth.claim();
 const root='https://api.cloudflare.com/client/v4/',prefix=root+'accounts/'+account+'/',sp='workers/scripts/'+spec.worker,wl='workers/workers?page=1&per_page=100',zoneUrl=root+'zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal';
 const start=clock(),day=new Date(start).toISOString().slice(0,10),rate=createBoundedReadRate({report});
 let calls=0,attempts=0,publicChecks=0,armed=null,pre=null,workerId=null;
 const tick=()=>{auth.local();const t=clock();need(t>=start&&t-start<300000&&new Date(t).toISOString().slice(0,10)===day,'WINDOW');return t};
 const headers={authorization:'Bearer '+token,'content-type':'application/json'};
 const allowedWrites=[
  {phase:'cron',method:'PUT',url:prefix+sp+'/schedules',body:JSON.stringify(cron.map(x=>({cron:x})))},
  {phase:'open',method:'POST',url:prefix+sp+'/subdomain',body:JSON.stringify({enabled:true,previews_enabled:false})}
 ];
 const send=async(url,o)=>{
  tick();need(++calls<=auth.scope.maxManagementCalls&&o.redirect==='manual','CALL_LIMIT');
  if(o.method==='GET')need(o.body===undefined&&(url.startsWith(prefix)&&o.headers?.authorization==='Bearer '+token||url===zoneUrl&&o.headers?.authorization==='Bearer '+zoneToken),'READ_SCOPE');
  else{
   const w=allowedWrites[attempts];need(w&&armed===w.phase&&url===w.url&&o.method===w.method&&o.body===w.body&&o.headers?.authorization==='Bearer '+token,'WRITE_SCOPE');
   attempts++;armed=null;
  }
  const r=await fetcher(url,o);need(r?.ok===true&&r.status===200&&r.redirected===false&&r.headers?.get('retry-after')==null,'HTTP');return r;
 };
 const get=createClient({account,token,zoneToken,closureReadOnly:true,boundedReadRate:rate,fetcher:send,clock});
 const fresh=async()=>{
  rate.before();
  const r=await send(prefix+wl,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)});
  const measuredAt=tick();rate.after({headers:r.headers,credential:'bootstrap',status:r.status});
  const w=complete(await r.json(),1)[0];
  need(w?.name===spec.worker&&targetCommitment({accountId:account,workerId:w.id,databaseId:pins.sourceDb})===targetHash&&w.subdomain?.previews_enabled===false&&(!workerId||workerId===w.id),'TARGET');
  workerId=w.id;return rateSample(r.headers,measuredAt);
 };
 const authorizeMutation=async phase=>{
  need(allowedWrites[attempts]?.phase===phase&&armed===null&&safeCronWindow(tick()),'PHASE_OR_CRON_WINDOW');
  need(await auth.refresh()===true,'AUTH');
  pre=await fresh();armed=phase;
 };
 const mutate=async(phase,body)=>{
  const w=allowedWrites[attempts];need(w?.phase===phase&&armed===phase&&JSON.stringify(body)===w.body,'BODY');
  requireFresh(pre,tick());need(safeCronWindow(tick()),'CRON_WINDOW');
  rate.before();
  const r=await send(w.url,{method:w.method,redirect:'manual',headers,body:w.body,signal:AbortSignal.timeout(20000)});
  const b=await r.json();need(b?.success===true&&Array.isArray(b.errors)&&b.errors.length===0,'ACK');
  if(phase==='cron')need(Array.isArray(b.result?.schedules)&&same(b.result.schedules.map(x=>x.cron).sort(),[...cron].sort()),'ACK_CRON');
  else need(b.result?.enabled===true&&b.result?.previews_enabled===false,'ACK_OPEN');
  mutationRate(r.headers,pre,report,2-attempts);rate.afterMutation({headers:r.headers,status:r.status,globalName:pre.name});
  confirmBracket(pre,await fresh(),report);pre=null;return true;
 };
 report('DAILY_USAGE_UNMEASURED',{accountQuotaVerified:false,usageAssumedZero:false,initialReleaseOnly:true,restRateRequired:true});
 const result=await createPublicationSequence({
  observe:()=>observer({account,get}),authorizeMutation,
  putSchedules:b=>mutate('cron',b),postSubdomain:b=>mutate('open',b),report
 })();
 // Two fixed unauthenticated HTTP probes only; no credentials, business
 // data, synthetic session, or notification. Prior V9 user acceptance remains
 // distinct from these checks. The public surface stays partial on failure.
 const origin=productionLineMenuTarget.origin;
 const check=async(path,status)=>{
  tick();need(++publicChecks<=auth.scope.maxPublicChecks,'PUBLIC_BUDGET');
  const r=await fetcher(origin+path,{method:'GET',redirect:'manual',headers:{accept:'application/json',origin,'x-zs-request':'1'},signal:AbortSignal.timeout(15000)});
  need(r.status===status&&r.redirected===false&&r.headers?.get('retry-after')==null,'PUBLIC_HTTP');
  const b=await r.json();return b;
 };
 try{
  const health=await check('/d1-app/v1/health',200);
  need(health?.ok===true&&health.service==='production-normal-candidate'&&health.d1===true&&health.businessEnabled===true&&health.setupEnabled===false&&health.scheduleEnabled===true&&health.longSessionEnabled===true&&health.developerEnabled===true&&health.developerPinEnabled===true&&health.developerMasterEnabled===true&&health.lastAccessEnabled===true,'HEALTH');
  const denied=await check('/d1-app/v1/auth/session',401);
  need(denied?.ok===false&&denied.error==='unauthorized','AUTH_WITNESS');
  need(await auth.refresh()===true,'AUTH');
 }catch{report('SURFACE_CONFIGURED_PUBLIC_CHECK_FAILED',{configurationWrites:attempts,retryAllowed:false});fail('PUBLIC_CHECK_FAILED_NO_RETRY')}
 return {...result,state:'surface-configured-health-verified',healthVerified:true,unauthenticatedRefused:true,managementCalls:calls,publicChecks,accountQuotaVerified:false,dailyUsageUnmeasured:true,realDeviceVerified:false};
}
async function main(){
 const env=process.env;
 need(process.argv.length===2&&env.GITHUB_EVENT_PATH&&fs.statSync(env.GITHUB_EVENT_PATH).size<=1048576&&/^\S{20,500}$/.test(env.GITHUB_TOKEN||'')&&!Object.keys(env).some(k=>/^ZS_APP_PROD_(ANALYTICS_TOKEN|KEY_SEED|LINE_LOGIN_CHANNEL_SECRET|GAS_CLASPRC_JSON|OWNER_LINE_USER_ID|MESSAGING_SECRET)$/.test(k)),'ENV');
 need(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',timeout:15000,stdio:['ignore','pipe','ignore']}).trim()===env.GITHUB_SHA,'SOURCE_PIN');
 const event=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8'));
 const get=async p=>{const r=await fetch('https://api.github.com/repos/'+repo+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});need(r.status===200&&r.redirected===false&&r.headers.get('retry-after')===null&&r.headers.get('x-ratelimit-remaining')!=='0','GITHUB');return r.json()};
 const auth=await authorize({env,event,get});
 const result=await execute({env,auth,report:(n,v)=>console.log('PROD_RELEASE_SURFACE_'+n,JSON.stringify(v))});
 console.log('PROD_RELEASE_SURFACE_RESULT '+JSON.stringify(result));
}
if(require.main===module)main().catch(e=>{console.error(/^PROD_RELEASE_(EXEC|SURFACE)_[A-Z_]+$/.test(e?.message||'')?e.message:'PROD_RELEASE_EXEC_UNKNOWN_NO_RETRY');process.exitCode=1});
module.exports={scopeFor,authorize,safeCronWindow,execute};
