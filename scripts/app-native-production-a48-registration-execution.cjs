'use strict';
// #1249 production-only additive registration; never deploys/assigns/sends,
// changes defaults, settings, webhook, or DB. Requires fresh exact owner
// authorization and the existing production Environment/shared lock.
const fs=require('node:fs'),cp=require('node:child_process'),os=require('node:os'),path=require('node:path');
const {classifyA48}=require('./app-native-production-v4-inspect.cjs');
const {registerProductionA48Pair}=require('./app-native-production-a48-register.cjs');
const {loadGeneratedMenus}=require('./app-native-production-line-menu-execution.cjs');
const {productionLineMenuTarget:target}=require('./app-native-production-full-menu.cjs');
const {spec}=require('./app-native-production-target.cjs');
const {pins:apac}=require('./app-native-production-release-surface.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {versionHash,targetHash,createBoundedReadRate}=require('./app-native-production-version-reset.cjs');
const {deploymentCommitment}=require('./app-native-production-initialization-package.cjs');
const REPO='hitoriojisan52/zenryoku-smash-staging',OWNER='hitoriojisan52',OWNER_ID=357278270,REPO_ID=1459765623,ISSUE=1249;
const WORKFLOW='.github/workflows/app-native-production-a48-registration.yml',KIND='zs-prod-a48-register-once-v1',APPROVAL='zs-prod-a48-register-approval-v1';
const PINS=Object.freeze({
 inspectionRun:51588435568,inspectionJob:159447712099,inspectionRevision:'fc531e2287eea53258703f31582479ecf981cb31',inspectionRecord:8033630815,
 snapshotDigest:'dda581d986ff15d66ef2d81d7af4e5d2028cc2aa1c13a902e5e94e6129172ae6',
 activeNumber:26,applicationRevision:'ba2efdad89330883d370081e993d896e9b80d29e',versionHash:'b295fa2532bb4f60b199817ad41d8ea6acbcadcfabc2513a0bb582913e2640e1',deploymentHash:'90c7ccc358886b5d59ca1b051e86a073436cb5a2214d8d27234194b4ab8bd5e3',
 targetHash
});
const fail=c=>{throw Error('PRODUCTION_A48_REGISTER_NO_GO_'+c)},need=(v,c)=>{if(!v)fail(c)};
const id=x=>typeof x==='string'&&/^richmenu-[a-f0-9]{32}$/.test(x),uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x),sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x),num=x=>Number.isSafeInteger(x)&&x>0;
const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
const same=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
const sort=(a,k)=>a.slice().sort((x,y)=>x[k].localeCompare(y[k]));
function scope(env,event){
 const n=Number(env.GITHUB_RUN_NUMBER),run=Number(env.GITHUB_RUN_ID),permit=Number(event?.inputs?.permit_record);
 need(env.GITHUB_ACTIONS==='true'&&env.RUNNER_ENVIRONMENT==='github-hosted'&&env.GITHUB_REPOSITORY===REPO&&env.GITHUB_REPOSITORY_ID===String(REPO_ID)&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='workflow_dispatch'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_JOB==='register'&&env.GITHUB_ACTOR===OWNER&&env.GITHUB_ACTOR_ID===String(OWNER_ID)&&env.GITHUB_WORKFLOW_REF===REPO+'/'+WORKFLOW+'@refs/heads/main'&&sha(env.GITHUB_SHA)&&env.GITHUB_WORKFLOW_SHA===env.GITHUB_SHA&&event?.repository?.id===REPO_ID&&event.repository.full_name===REPO&&event.sender?.id===OWNER_ID&&event.sender.login===OWNER&&['main','refs/heads/main'].includes(event.ref)&&event.inputs.expected_sha===env.GITHUB_SHA&&num(n)&&num(run)&&num(permit)&&env.ZS_APP_PROD_SCOPE_CONFIRMED==='true'&&env.ZS_APP_PROD_FREE_CONFIRMED==='true','AUTH_SCOPE');
 return {n,run,permit,revision:env.GITHUB_SHA};
}
function approvedScope(s){return {revision:s.revision,runNumber:s.n,workflow:WORKFLOW,inspectionRun:PINS.inspectionRun,snapshotDigest:PINS.snapshotDigest,activeVersionHash:PINS.versionHash};}
const ownerRecord=(c,n)=>c?.id===n&&c.issue_url==='https://api.github.com/repos/'+REPO+'/issues/'+ISSUE&&c.author_association==='OWNER'&&c.user?.id===OWNER_ID&&c.user.login===OWNER&&c.user.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&typeof c.body==='string'&&c.body.length<=8192;
function verifyPermit(s,c,a,r,now){
 let p,approval;try{p=JSON.parse(c.body);approval=JSON.parse(a.body)}catch{fail('PERMIT')}
 const created=Date.parse(c.created_at),approvedAt=Date.parse(a.created_at),started=Date.parse(r?.created_at),until=Date.parse(p?.validUntil),f=approvedScope(s);
 need(ownerRecord(c,s.permit)&&num(p?.approvalRecord)&&p.approvalRecord!==s.permit&&ownerRecord(a,p.approvalRecord)&&same(p,{kind:KIND,approvalRecord:p.approvalRecord,...f,validUntil:p?.validUntil})&&same(approval,{kind:APPROVAL,...f})&&[created,approvedAt,started,now,until].every(Number.isFinite)&&new Date(until).toISOString()===p.validUntil&&approvedAt<=created&&created<=started&&started<=now&&now<until&&until-created<=3600000,'PERMIT');
 need(r.id===s.run&&r.run_number===s.n&&r.head_sha===s.revision&&r.head_branch==='main'&&r.event==='workflow_dispatch'&&r.run_attempt===1&&r.status==='in_progress'&&r.conclusion===null&&[WORKFLOW,WORKFLOW+'@main',WORKFLOW+'@refs/heads/main'].includes(r.path)&&r.actor?.id===OWNER_ID&&r.triggering_actor?.id===OWNER_ID&&r.repository?.id===REPO_ID&&r.head_repository?.id===REPO_ID,'RUN');
 return until;
}
function verifyInspection(r,j,record){
 need(r?.id===PINS.inspectionRun&&r.head_sha===PINS.inspectionRevision&&r.head_branch==='main'&&r.event==='workflow_dispatch'&&r.workflow_id===466727567&&r.run_number===2&&r.run_attempt===1&&r.status==='completed'&&r.conclusion==='success'&&r.actor?.id===OWNER_ID&&r.triggering_actor?.id===OWNER_ID&&r.repository?.id===REPO_ID&&r.head_repository?.id===REPO_ID&&['.github/workflows/app-native-production-a48-inspect.yml','.github/workflows/app-native-production-a48-inspect.yml@main','.github/workflows/app-native-production-a48-inspect.yml@refs/heads/main'].includes(r.path),'INSPECTION_RUN');
 need(Array.isArray(j?.jobs)&&j.total_count===2&&j.jobs.length===2&&j.jobs.some(x=>x.id===PINS.inspectionJob&&x.name==='inspect'&&x.status==='completed'&&x.conclusion==='success'&&x.run_id===PINS.inspectionRun&&x.head_sha===PINS.inspectionRevision)&&j.jobs.some(x=>x.name==='offline'&&x.status==='completed'&&x.conclusion==='success'&&x.run_id===PINS.inspectionRun&&x.head_sha===PINS.inspectionRevision&&x.run_id===PINS.inspectionRun),'INSPECTION_JOBS');
 need(ownerRecord(record,PINS.inspectionRecord)&&record.body.includes('A48_EMPTY_VERIFIED')&&record.body.includes('totalMenus121/totalAliases121')&&record.body.includes('lineWrites0')&&record.body.includes(PINS.snapshotDigest)&&record.body.includes(String(PINS.inspectionRun))&&record.body.includes(String(PINS.inspectionJob))&&Number.isFinite(Date.parse(record.created_at))&&Date.parse(record.created_at)>=Date.parse(r.updated_at),'INSPECTION_RECORD');
}
const flags=Object.freeze({profilePublic:true,gachaPublic:true,memberPublic:true});
const required=Object.freeze({ZS_APP_PRODUCTION_REVISION:PINS.applicationRevision,ZS_APP_PRODUCTION_RELEASE_ENABLED:'true',ZS_APP_PRODUCTION_MESSAGING_ENABLED:'true',ZS_APP_PRODUCTION_MENU_ENABLED:'true',ZS_APP_PRODUCTION_CRON_ENABLED:'true',ZS_APP_PRODUCTION_MINIAPP_LINK_ENABLED:'true',APP_NATIVE_BFF_ORIGIN:target.origin,LINE_LOGIN_CHANNEL_ID:target.loginChannelId,APP_NATIVE_MESSAGING_CHANNEL_ID:target.messagingChannelId,APP_NATIVE_LIFF_ID:target.fullLiffId,APP_NATIVE_LIFF_ENABLED:'true',APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'true',ZS_APP_STAGE_MEMBER_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED:'true',APP_NATIVE_SETUP_ENABLED:'false',...Object.fromEntries(['MEMBER_PUBLIC_ENABLED','ENABLED','STORE_ENABLED','IMAGE_ENABLED','MANAGED_ENABLED','MUTATIONS_ENABLED','VALIDATION_ONLY'].map(k=>['APP_NATIVE_MY_SMASH_'+k,'true']))});
function readBindings(bindings){
 need(Array.isArray(bindings)&&new Set(bindings.map(x=>x.name)).size===bindings.length,'BINDINGS');
 const map=new Map(bindings.map(b=>[b.name,b]));
 for(const [name,text] of Object.entries(required))need(map.get(name)?.type==='plain_text'&&map.get(name).text===text,'FLAGS');
 need(!['ZS_APP_STAGE_AUTH_ONLY','ZS_APP_STAGE_SETUP_ONLY','ZS_APP_STAGE_CRON_ENABLED','ZS_APP_STAGE_MESSAGING_ENABLED','APP_NATIVE_PARTICIPANT_TALL_LIFF_ID','APP_NATIVE_DB'].some(k=>map.has(k)),'STAGE_BINDINGS');
 const db=bindings.filter(b=>b.type==='d1');need(db.length===1&&db[0].name==='APP_NATIVE_BFF_DB'&&(db[0].id??db[0].database_id)===apac.database,'DATABASE');
 const b=map.get('APP_NATIVE_MESSAGING_BOT_ID');need(b?.type==='plain_text'&&/^U[a-f0-9]{32}$/i.test(b.text||''),'BOT_BINDING');
 return b.text;
}
function validateDeployment(response){
 const ds=response?.deployments;need(Array.isArray(ds)&&ds.length>0&&ds.length<=100,'DEPLOYMENT');
 const d=ds[0];need(uuid(d?.id)&&deploymentCommitment(d.id)===PINS.deploymentHash&&d.versions?.length===1&&d.versions[0].percentage===100&&uuid(d.versions[0].version_id)&&versionHash(d.versions[0].version_id)===PINS.versionHash,'ACTIVE_VERSION');
 return d.versions[0].version_id;
}
function createRuntimeRead({account,token,fetcher,authorize,report=()=>{}}){
 need(/^[a-f0-9]{32}$/.test(account||'')&&account!=='5817f07a73dbb56011012074ce1b11c5'&&/^\S{20,500}$/.test(token||'')&&typeof fetcher==='function'&&typeof authorize==='function','CF_CONFIG');
 const prefix='https://api.cloudflare.com/client/v4/accounts/'+account+'/',wl='workers/workers?page=1&per_page=100',sp='workers/scripts/'+spec.worker,dp=sp+'/deployments?page=1&per_page=100',st=sp+'/settings';
 const rate=createBoundedReadRate({report:(key,info)=>report(key,info)});let calls=0,terminal=false,version=null,bot=null,initial=false;
 const get=async p=>{
  try{
   need(!terminal&&await authorize()===true&&++calls<=16&&[wl,dp,st,...(version?[sp+'/versions/'+version]:[])].includes(p),'CF_SCOPE');rate.before();
   const r=await fetcher(prefix+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/json'},signal:AbortSignal.timeout(15000)});
   need(r?.status===200&&r.ok===true&&r.redirected===false&&r.headers.get('retry-after')===null,'CF_HTTP');rate.after({headers:r.headers,credential:'bootstrap',status:r.status});
   const b=await r.json();need(b?.success===true&&(b.errors===null||Array.isArray(b.errors)&&b.errors.length===0),'CF_BODY');return b;
  }catch(e){terminal=true;throw e}
 };
 const observe=async()=>{
  try{
   if(!initial){
    const w=await get(wl),i=w.result_info;need(Array.isArray(w.result)&&w.result.length===1&&i?.page===1&&i.count===1&&i.total_count===1&&(i.total_pages===undefined||i.total_pages===1),'WORKER_INVENTORY');
    const worker=w.result[0];need(worker?.name===spec.worker&&worker.subdomain?.enabled===true&&worker.subdomain?.previews_enabled===false&&targetCommitment({accountId:account,workerId:worker.id,databaseId:apac.sourceDb})===targetHash,'WORKER_TARGET');
    version=validateDeployment((await get(dp)).result);
    const v=(await get(sp+'/versions/'+version)).result;
    need(v?.id===version&&v.number===PINS.activeNumber,'VERSION_NUMBER');bot=readBindings(v.resources?.bindings);initial=true;
   }else need(validateDeployment((await get(dp)).result)===version,'VERSION_CHANGED');
   need(readBindings((await get(st)).result?.bindings)===bot,'SETTINGS_MISMATCH');
   return {bot,flags:{...flags}};
  }catch(e){terminal=true;throw e}
 };
 return {observe,stats:()=>({calls,...rate.summary()})};
}
async function runRegistration({secret,readRuntime,generated,authorize,fetcher,render,report=()=>{},pins=PINS}){
 // Production entry point passes the immutable PINS; tests may inject a
 // synthetic snapshot digest only into this unexported-live-authority helper.
 need(/^[a-f0-9]{32}$/i.test(secret||'')&&typeof readRuntime==='function'&&typeof authorize==='function'&&typeof fetcher==='function','LINE_CONFIG');
 const first=await readRuntime();need(same(first.flags,flags)&&/^U[a-f0-9]{32}$/i.test(first.bot||''),'FEATURE_FLAGS');
 const {issueMessagingToken}=await import('../d1-staging/app-native/line-messaging.mjs');
 let requests=0,tokenIssues=0,posts=0,lineReads=0,terminal=false,token=null,lastHttp=null;
 const paths=new Set(['/info','/channel/webhook/endpoint','/richmenu/list','/richmenu/alias/list','/user/all/richmenu']);
 const send=async(u,o)=>{
  try{
   need(!terminal&&await authorize()===true&&o?.redirect==='manual'&&++requests<=132,'LINE_SCOPE');
   const tokenCall=u==='https://api.line.me/oauth2/v3/token';
   if(tokenCall)need(++tokenIssues===1&&o.method==='POST'&&o.body===new URLSearchParams({grant_type:'client_credentials',client_id:target.messagingChannelId,client_secret:secret}).toString(),'TOKEN_SCOPE');
   else{
    need(tokenIssues===1&&token&&o.headers?.authorization==='Bearer '+token,'LINE_TOKEN');
    const v=new URL(u),p=v.pathname.replace(/^\/v2\/bot/,'');need(!v.search&&!v.hash&&!v.username&&!v.password&&(v.origin==='https://api.line.me'||v.origin==='https://api-data.line.me')&&v.pathname.startsWith('/v2/bot/'),'LINE_PATH');
    const img=/^\/richmenu\/richmenu-[a-f0-9]{32}\/content$/.test(p);
    if(o.method==='GET'){need(o.body===undefined&&(v.origin==='https://api.line.me'&&paths.has(p)||v.origin==='https://api-data.line.me'&&img),'LINE_GET');lineReads++;}
    else if(o.method==='POST'){need(++posts<=72&&(v.origin==='https://api.line.me'&&['/richmenu','/richmenu/alias'].includes(p)||v.origin==='https://api-data.line.me'&&img),'LINE_POST');}
    else fail('LINE_METHOD');
   }
   lastHttp=null;const r=await fetcher(u,o);lastHttp=r?.status;
   need(r?.status===200&&r.ok===true&&r.redirected===false&&r.headers.get('retry-after')===null,'LINE_HTTP');return r;
  }catch(e){terminal=true;throw e}
 };
 try{
  token=await issueMessagingToken(target.messagingChannelId,secret,send);
  const get=async p=>{const r=await send('https://api.line.me/v2/bot'+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(8000)});return r.json()};
  const bot=await get('/info');need(bot?.basicId===target.legacyLine.botBasicId&&bot.userId===first.bot,'BOT_IDENTITY');
  const webhook=await get('/channel/webhook/endpoint');need(webhook?.active===true&&webhook.endpoint===target.origin+'/d1-app/v1/line/webhook','WEBHOOK');
  const menus=(await get('/richmenu/list'))?.richmenus,aliases=(await get('/richmenu/alias/list'))?.aliases,d=await get('/user/all/richmenu');
  need(Array.isArray(menus)&&Array.isArray(aliases)&&id(d?.richMenuId),'INVENTORY');
  const snapshot={bot:{userId:bot.userId,basicId:bot.basicId},webhook,menus:sort(menus,'richMenuId'),aliases:sort(aliases,'richMenuAliasId'),defaultId:d.richMenuId};
  const proof=await classifyA48(snapshot,generated);need(proof.state==='A48_EMPTY_VERIFIED'&&proof.snapshotDigest===pins.snapshotDigest,'SNAPSHOT');report('PRIOR_VERIFIED');
  const proveRuntime=async()=>{const observed=await readRuntime();need(observed.bot===first.bot&&same(observed.flags,flags),'RUNTIME_DRIFT');return true};
  const result=await registerProductionA48Pair({approvedSnapshot:snapshot,approvedDigest:pins.snapshotDigest,generated,expectedBot:first.bot,proveRuntime,assertScope:authorize,token,fetcher:send,...(render?{render}:{}),reportPhase:report});
  need(tokenIssues===1&&posts===72&&result.posts===posts&&requests===132&&requests===result.calls+6&&lineReads===59&&result.created===24&&result.aliasesCreated===24&&result.imagesVerified===24&&result.linked===0&&result.defaultChanged===false&&result.webhookChanged===false&&result.publicationAllowed===false,'RESULT');
  return {...result,tokenIssues,lineReads,lineWrites:posts,d1Queries:0,workerDeployments:0,settingWrites:0};
 }catch(e){report('STOP_NO_RETRY',{tokenIssues,lineReads,postAttempts:posts,lastHttpStatus:Number.isInteger(lastHttp)?lastHttp:null});throw e}
}
async function main(){
 const env=process.env,event=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8')),s=scope(env,event);
 need(/^\S{20,500}$/.test(env.GITHUB_TOKEN||'')&&!Object.keys(env).some(k=>/^ZS_APP_PROD_(ZONE_READ_TOKEN|ANALYTICS_TOKEN|KEY_SEED|LINE_LOGIN_CHANNEL_SECRET|GAS_CLASPRC_JSON|OWNER_LINE_USER_ID)$/.test(k)),'OTHER_CREDENTIALS');
 const git=a=>cp.execFileSync('git',a,{encoding:'utf8',timeout:15000,stdio:['ignore','pipe','ignore']}).trim();
 need(git(['rev-parse','HEAD'])===s.revision&&git(['status','--porcelain','--untracked-files=no'])==='','CHECKOUT');
 const get=async p=>{const r=await fetch('https://api.github.com/repos/'+REPO+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});need(r.ok&&r.status===200&&!r.redirected&&r.headers.get('retry-after')===null&&r.headers.get('x-ratelimit-remaining')!=='0','GITHUB_READ');return r.json()};
 const c=await get('/issues/comments/'+s.permit),aId=JSON.parse(c.body).approvalRecord;need(num(aId)&&aId!==s.permit,'APPROVAL_ID');
 const a=await get('/issues/comments/'+aId),r=await get('/actions/runs/'+s.run),until=verifyPermit(s,c,a,r,Date.now());
 verifyInspection(await get('/actions/runs/'+PINS.inspectionRun),await get('/actions/runs/'+PINS.inspectionRun+'/attempts/1/jobs?per_page=100'),await get('/issues/comments/'+PINS.inspectionRecord));
 let checked=0,dead=false,started=Date.now();
 const auth=async()=>{
  try{const now=Date.now();need(!dead&&now>=started&&now<until&&now-started<14*60000,'WINDOW');
   if(now-checked>=45000){
    need(git(['ls-remote','origin','refs/heads/main'])===s.revision+'\trefs/heads/main','MAIN');
    const cc=await get('/issues/comments/'+s.permit),aa=await get('/issues/comments/'+aId);
    need(same([cc.body,cc.created_at],[c.body,c.created_at])&&same([aa.body,aa.created_at],[a.body,a.created_at]),'REVOKED');
    verifyPermit(s,cc,aa,await get('/actions/runs/'+s.run),Date.now());checked=Date.now();
   }
   need(Date.now()<until&&Date.now()-started<14*60000,'WINDOW');return true;
  }catch(e){dead=true;throw e}
 };
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-prd-a48-register-')),report=(phase,data)=>console.log('PRODUCTION_A48_REGISTRATION_PHASE '+phase+(data?' '+JSON.stringify(data):''));
 try{
  await auth();const generated=await loadGeneratedMenus(path.resolve(__dirname,'..'),dir,s.revision);
  const runtime=createRuntimeRead({account:env.ZS_APP_PROD_ACCOUNT_ID,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,fetcher:fetch,authorize:auth,report});
  const result=await runRegistration({secret:env.ZS_APP_PROD_MESSAGING_SECRET,readRuntime:runtime.observe,generated,authorize:auth,fetcher:fetch,report});
  await auth();console.log('PRODUCTION_A48_REGISTRATION_RESULT '+JSON.stringify({...result,cloudflareReads:runtime.stats().calls,restUnmeasured:runtime.stats().missing,mutationScope:'LINE_NEW_CATALOG_ONLY',accountQuotaMode:'NO_D1_OR_WORKER_USAGE',retryAllowed:false}));
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
module.exports={scope,verifyPermit,verifyInspection,readBindings,validateDeployment,createRuntimeRead,runRegistration,approvedScope,PINS,WORKFLOW,KIND,APPROVAL,required};
if(require.main===module)main().catch(e=>{console.error(/^PRODUCTION_A48_REGISTER_NO_GO_[A-Z_]+$/.test(e?.message||'')?e.message:'PRODUCTION_A48_REGISTER_NO_GO_UNKNOWN');process.exitCode=1});
