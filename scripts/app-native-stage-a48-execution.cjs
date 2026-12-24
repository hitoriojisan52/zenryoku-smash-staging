'use strict';
// No dispatch or mutation on push/PR. Owner-issued single run authorization,
// existing stage Environment + shared lock, prior inactive bridge required.
const fs=require('node:fs');
const stage=require('./app-native-business-stage.cjs'),prior=require('./app-native-stage-v4-register.cjs'),messaging=require('./app-native-messaging-deploy.cjs');
const {registerStageA48Pair}=require('./app-native-stage-a48-registration.cjs');
const {activeVersion}=require('./tournament-entry-stage-upgrade.cjs');
const REPO='hitoriojisan52/zenryoku-smash-staging',RID=1459765623,OWNER='hitoriojisan52',OID=357278270,ISSUE=1249,WORKFLOW='.github/workflows/app-native-stage-a48-registration.yml',KIND='zs-stage-a48-register-once-v1';
const fail=()=>{throw Error('STAGE_A48_EXECUTION_NO_GO')};
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x),num=x=>Number.isSafeInteger(x)&&x>0;
const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
const same=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
function scope(env,event){
 const run=Number(env.GITHUB_RUN_ID),runNumber=Number(env.GITHUB_RUN_NUMBER),permit=Number(event?.inputs?.permit_record);
 if(env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==REPO||env.GITHUB_REPOSITORY_ID!==String(RID)||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='register'||env.GITHUB_ACTOR!==OWNER||env.GITHUB_ACTOR_ID!==String(OID)||env.GITHUB_WORKFLOW_REF!==REPO+'/'+WORKFLOW+'@refs/heads/main'||!sha(env.GITHUB_SHA)||env.GITHUB_WORKFLOW_SHA!==env.GITHUB_SHA||event?.repository?.id!==RID||event.repository.full_name!==REPO||event.sender?.id!==OID||event.sender.login!==OWNER||!['main','refs/heads/main'].includes(event.ref)||event.inputs.expected_sha!==env.GITHUB_SHA||![run,runNumber,permit].every(num))fail();
 return {run,runNumber,permit,revision:env.GITHUB_SHA};
}
function verifyPermit(s,c,r,now){
 let p;try{p=JSON.parse(c.body)}catch{fail()}
 const created=Date.parse(c.created_at),started=Date.parse(r?.created_at),until=Date.parse(p?.validUntil);
 if(c?.id!==s.permit||c.issue_url!=='https://api.github.com/repos/'+REPO+'/issues/'+ISSUE||c.author_association!=='OWNER'||c.user?.id!==OID||c.user.login!==OWNER||c.user.type!=='User'||c.created_at!==c.updated_at||c.minimized===true||c.body.length>4096||!same(p,{kind:KIND,revision:s.revision,runNumber:s.runNumber,workflow:WORKFLOW,scope:'stage-only-add-24-menus-24-aliases-no-activation',validUntil:p.validUntil})||![created,started,now,until].every(Number.isFinite)||new Date(until).toISOString()!==p.validUntil||created>started||started>now||now>=until||until-created>3600000)fail();
 if(r.id!==s.run||r.run_number!==s.runNumber||r.head_sha!==s.revision||r.head_branch!=='main'||r.event!=='workflow_dispatch'||r.run_attempt!==1||r.status!=='in_progress'||r.conclusion!==null||![WORKFLOW,WORKFLOW+'@main',WORKFLOW+'@refs/heads/main'].includes(r.path)||r.actor?.id!==OID||r.triggering_actor?.id!==OID||r.repository?.id!==RID||r.head_repository?.id!==RID)fail();
 return until;
}
const order=(a,k)=>a.slice().sort((x,y)=>x[k].localeCompare(y[k]));
function bridgeHealth(body){return body?.ok===true&&body.service==='business-stage-schedule'&&body.d1===true&&body.businessEnabled===false&&body.scheduleEnabled===true&&body.stageA48Bridge==='inactive';}
async function execute({env,authorize,fetcher,quota,render,report=()=>{}}){
 const c=prior.stageConfig(env),root='https://api.cloudflare.com/client/v4/accounts/'+c.account,worker='/workers/scripts/'+stage.NAME;
 let terminal=false,cfReads=0,lineCalls=0,phase=0,version,flags;
 const cf=async(u,o)=>{
  if(terminal||!u.startsWith(root+'/')||o.method!=='GET'||o.redirect!=='manual'||++cfReads>20)fail();
  if(!await authorize())fail();
  const r=await fetcher(u,o);
  if(r.redirected!==false||r.headers.get('retry-after')!==null||r.status===429){terminal=true;fail()}
  return r;
 };
 const cfJson=async(p)=>{const r=await cf(root+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+c.workerToken,accept:'application/json'},signal:AbortSignal.timeout(15000)});const body=await r.json();if(r.status!==200||body.success!==true)fail();return body.result;};
 const prove=async()=>{
  if(!await authorize()||++phase>4)fail();
  const observed=activeVersion(await cfJson(worker+'/deployments'));
  if(!flags){
   const surf=await stage.proveWorker(c,{fresh:false,allowCron:true,fetcher:cf});flags=prior.stageFlags(c,surf);version=observed;
   if(!flags.profilePublic||!flags.gachaPublic||!flags.memberPublic)fail();
  }else if(!same(version,observed))fail();
  const health=await fetcher(c.origin+'/d1-app/v1/health',{method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(health.status!==200||health.redirected!==false||health.headers.get('retry-after')!==null||!bridgeHealth(await health.json()))fail();
  return !terminal;
 };
 await quota(c);await prove();
 // Exactly one token issue; only fixed additive-stage catalog runner can call POST.
 const line=async(u,o)=>{
  if(terminal||!await authorize()||++lineCalls>135||o.redirect!=='manual'||!/^https:\/\/(?:api\.line\.me\/(?:oauth2\/v3\/token|v2\/bot\/(?:info|channel\/webhook\/endpoint|richmenu(?:\/list|\/alias(?:\/list)?)?|user\/all\/richmenu))|api-data\.line\.me\/v2\/bot\/richmenu\/richmenu-[a-f0-9]{32}\/content)$/.test(u))fail();
  const path=new URL(u).pathname,write=path==='/oauth2/v3/token'||path==='/v2/bot/richmenu'||path==='/v2/bot/richmenu/alias',content=path.endsWith('/content');
  if(!(write?o.method==='POST':content?['GET','POST'].includes(o.method):o.method==='GET'))fail();
  try{const r=await fetcher(u,o);if(r.redirected!==false||r.headers.get('retry-after')!==null||r.status===429)fail();if(r.status!==200&&!(o.method==='GET'&&path==='/v2/bot/user/all/richmenu'&&r.status===404)){report('LINE_HTTP_STOP_'+r.status);fail();}return r;}catch(e){terminal=true;throw e;}
 };
 const proof=await messaging.preflight(c,flags.bot,line);
 if(proof.bot!==flags.bot||proof.basicId==='@983lkprz'||!proof.basicId||proof.prior?.endpoint!==c.origin+messaging.PATH||proof.prior.active!==true)fail();
 const m=await import('../d1-staging/app-native/rich-menu.mjs');
 const read=p=>m.menuApi(proof.token,p,{fetcher:line,missing:p==='/user/all/richmenu'});
 const menus=(await read('/richmenu/list'))?.richmenus,aliases=(await read('/richmenu/alias/list'))?.aliases,def=await read('/user/all/richmenu');
 if(!Array.isArray(menus)||!Array.isArray(aliases)||def!==null)fail();
 const snapshot={bot:{userId:proof.bot,basicId:proof.basicId},webhook:proof.prior,menus:order(menus,'richMenuId'),aliases:order(aliases,'richMenuAliasId'),defaultId:null};
 const r=await registerStageA48Pair({approvedSnapshot:snapshot,expectedBot:flags.bot,expectedEndpoint:c.origin+messaging.PATH,tallId:flags.tall,fetcher:line,token:proof.token,assertScope:authorize,proveBridge:prove,...(render?{render}:{}),reportPhase:report});
 if(r.created!==24||r.aliasesCreated!==24||r.imagesVerified!==24||r.linked!==0||r.publicationAllowed!==false||lineCalls!==132||terminal)fail();
 return {...r,lineCalls,cfReads,workerWrites:0,dbWrites:0};
}
async function main(){
 const env=process.env,event=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8')),s=scope(env,event);
 if(!/^\S{20,500}$/.test(env.GITHUB_TOKEN||''))fail();
 const get=async(path)=>{const r=await fetch('https://api.github.com/repos/'+REPO+path,{headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json'},redirect:'manual',signal:AbortSignal.timeout(10000)});if(r.status!==200||r.redirected!==false||r.headers.get('retry-after')!==null)fail();return r.json();};
 const until=verifyPermit(s,await get('/issues/comments/'+s.permit),await get('/actions/runs/'+s.run),Date.now());
 let checked=0;
 const authorize=async()=>{if(Date.now()>=until)fail();if(Date.now()-checked>=30000){const ref=await get('/git/ref/heads/main');if(ref?.ref!=='refs/heads/main'||ref.object?.type!=='commit'||ref.object.sha!==s.revision)fail();checked=Date.now();}return true;};
 await authorize();
 const r=await execute({env,authorize,fetcher:fetch,quota:c=>require('./d1-quota-preflight.cjs').requireOrdinaryQuota({account:c.account,token:env.ZS_APP_STAGE_ANALYTICS_TOKEN,env}),report:p=>console.log('STAGE_A48_PHASE '+p)});
 console.log('STAGE_A48_REGISTRATION_RESULT '+JSON.stringify(r));
}
module.exports={scope,verifyPermit,bridgeHealth,execute,WORKFLOW,KIND};
if(require.main===module)main().catch(()=>{console.error('STAGE_A48_REGISTRATION_STOP_NO_RETRY');process.exitCode=1;});
