'use strict';
// GEN54: distinct owner-approved, single-run LINE-only entry. No CF/GAS
// credentials, Worker request, deployment, default/link/webhook mutation,
// notification send, Cron, or public release. No permit is issued here.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{pathToFileURL}=require('node:url'),{execFileSync}=require('node:child_process');
const {prepareFullMenu,prepareProductionLineMenuCandidate,prepareProductionEntryLineMenuCandidate,productionLineMenuTarget:target}=require('./app-native-production-full-menu.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',owner=repo.split('/')[0],ownerId=357278270,repositoryId=1459765623;
const workflow='.github/workflows/app-native-production-normal-closed.yml',workflowId=442113753;
const source=Object.freeze({run:47994715721,number:15,revision:'3b0e2c18ab21a2fed9aea951888f27f26819c923',record:7507792160,activeVersionHash:'25bdd6dfe032d9c0b0aa567d8c5cf3ec332e944354fe4280edbd159e17f21d2f',createdVersionHash:'119976c652d255c520176388d26adb56d059786d8e1c162e421ed31b5be9882c',activeDeploymentHash:'cea6a58b4f87f12531713f15e294e7ce7d7eba007d79814416305b99b32da553'});
// GEN58: the exact successful read-only witness, not a generic 403 waiver.
const inspection=Object.freeze({run:48019871794,number:18,revision:'a97940104d280b1bca1c1a5665bfc342e5923e86',record:7511044278,result:'{"inspectionState":"absent","candidateMenus":0,"candidateAliases":0,"reservedMenus":0,"reservedAliases":0,"foreignLinks":0,"defaultCandidate":null,"defaultState":"unobservable_403","verifiedImages":0,"stableDuringInspection":true,"calls":10,"mutationCount":0,"publicationAllowed":false,"remoteAuthorized":false,"retryAllowed":false,"state":"line-menu-inspection-only","tokenIssues":1,"lineCalls":11,"cloudflareCalls":0,"deploymentAllowed":false}'});
const inspectionExpiresAt=Date.parse('2026-12-09T08:30:53.489Z');
const fail=c=>{throw Error('PRODUCTION_LINE_MENU_NO_GO_'+c)};
const pos=n=>Number.isSafeInteger(n)&&n>0,sha=s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);
const exact=(a,b)=>a&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).length===Object.keys(b).length&&Object.entries(b).every(([k,v])=>a[k]===v);
const parse=c=>{try{return JSON.parse(c.body)}catch{fail('RECORD')}};
const ownerRecord=(c,n,issue=517)=>c?.id===n&&c.issue_url==='https://api.github.com/repos/'+repo+'/issues/'+issue&&c.author_association==='OWNER'&&c.user?.id===ownerId&&c.user.login===owner&&c.user.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&typeof c.body==='string'&&c.body.length<=8192;
const entryPrior=Object.freeze({productionRevision:'ff560791bba6e1bfb81ba0072b078c9dd2845b39',activeVersionHash:'ae8440f4f87008cabe62c962eaaa3dbfc6547e06ebdcd7625c988a9e6768546b',activeDeploymentHash:'49351bf9437f8348dab7b39cf734c0b4459eabb90681d44f20725dc6e6895585'});
function entryLineVersion(event){
 const i=event?.inputs??{},v=i.entry_line_catalog;
 if(i.entry_public_update!==undefined&&i.entry_public_update!=='false')fail('ENTRY_MODE');
 if(v===undefined||v==='none')return 0;
 if(!['14','15'].includes(v)||['initial_release_surface','initial_release_line_cutover','initial_developer_reserve','apac_data_migration','ordinary_public_update','ordinary_closed_update','initial_release_version_upload','initial_release_existing_version_deploy','initial_release_line_menu_prepare','initial_release_line_menu_inspect'].some(k=>i[k]!=='false'))fail('ENTRY_MODE');
 return Number(v);
}
function entryScopeFor(revision,runNumber,version){
 if(!sha(revision)||!pos(runNumber)||![14,15].includes(version))fail('ENTRY_SCOPE');
 return Object.freeze({revision,workflowId,runNumber,...entryPrior,catalogVersion:version,maxLineCalls:120,maxLinePosts:72,maxTokenIssues:1,cloudflareCalls:0,defaultWriteAllowed:false,defaultObservation:'api_set',publicationAllowed:false});
}
function lineMenuMode(event){
 const i=event?.inputs??{},v=i.initial_release_line_menu_prepare,w=i.initial_release_line_menu_inspect;
 if(entryLineVersion(event))return false;
 if([v,w].some(x=>x!==undefined&&x!=='false'&&x!=='true'))fail('MODE');
 if(v!=='true'&&w!=='true')return false;
 if(v==='true'&&w==='true'||['ordinary_closed_update','initial_release_version_upload','initial_release_existing_version_deploy'].some(k=>i[k]!==undefined&&i[k]!=='false'))fail('MODE');
 return true;
}
function scopeFor(revision,runNumber,inspectOnly=false){
 return Object.freeze({revision,workflowId,runNumber,sourceRunId:source.run,evidenceRecord:source.record,productionRevision:target.revision,activeVersionHash:source.activeVersionHash,createdVersionHash:source.createdVersionHash,activeDeploymentHash:source.activeDeploymentHash,maxLineCalls:inspectOnly?40:120,maxLinePosts:inspectOnly?0:75,maxTokenIssues:1,cloudflareCalls:0,publicationAllowed:false,...(inspectOnly?{failureRunId:48010138580,readOnly:true}:{inspectionRunId:inspection.run,inspectionRecord:inspection.record,defaultObservation:'unobservable_403',defaultWriteAllowed:false})});
}
const identity=(r,id,n,rev)=>r?.id===id&&r.workflow_id===workflowId&&r.run_number===n&&r.run_attempt===1&&r.head_sha===rev&&r.head_branch==='main'&&r.event==='workflow_dispatch'&&[workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path)&&r.actor?.id===ownerId&&r.triggering_actor?.id===ownerId&&r.repository?.id===repositoryId&&r.repository?.full_name===repo&&r.head_repository?.id===repositoryId;
const grants=new WeakMap();
async function createLineMenuAuthorization({env,event,proveRefs,fetcher,clock=Date.now}={}){
 const rev=env?.GITHUB_SHA,runId=Number(env?.GITHUB_RUN_ID),n=Number(env?.GITHUB_RUN_NUMBER),id=Number(event?.inputs?.permit_record),entryVersion=entryLineVersion(event);
 if(env?.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repositoryId)||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='prepare_line_menu'||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_ACTOR!==owner||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==rev||!sha(rev)||env.ZS_APP_PROD_EXPECTED_SHA!==rev||event?.repository?.id!==repositoryId||event.sender?.id!==ownerId||event.sender.login!==owner||event.inputs?.expected_sha!==rev||!['main','refs/heads/main'].includes(event.ref)||!entryVersion&&!lineMenuMode(event)||!pos(runId)||!pos(n)||n<=source.number||!pos(id)||id===source.record||env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true'||!/^\S{20,500}$/.test(env.GITHUB_TOKEN||'')||typeof proveRefs!=='function'||typeof fetcher!=='function')fail('AUTHORIZATION');
 const inspectOnly=event.inputs.initial_release_line_menu_inspect==='true';
 if(!entryVersion&&(inspectOnly?n<=16:n<=inspection.number))fail('MODE');
 const scope=entryVersion?entryScopeFor(rev,n,entryVersion):scopeFor(rev,n,inspectOnly),kindPrefix=entryVersion?'zs-prod-entry-line-menu':inspectOnly?'zs-prod-initial-release-line-menu-inspect':'zs-prod-initial-release-line-menu',kindVersion=entryVersion||inspectOnly?'v1':'v2',issue=entryVersion?731:517;
 const get=async p=>{
  let r;try{r=await fetcher('https://api.github.com/repos/'+repo+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});if(r?.status!==200||r.ok!==true||r.redirected!==false||r.headers?.get('retry-after')!==null||r.headers?.get('x-ratelimit-remaining')==='0')fail('GITHUB_READ');return await r.json()}catch{fail('GITHUB_READ')}
 };
 let proofAt=null,deadline=null,immutable=null,claimed=false,terminal=false,busy=false;
 const refresh=async()=>{
  if(terminal||busy){terminal=true;fail('AUTHORITY_TERMINAL')}
  busy=true;proofAt=null;
  try{
   const c=await get('/issues/comments/'+id);
   if(!ownerRecord(c,id,issue))fail('PERMIT');
   const p=parse(c);
   if(!pos(p?.approvalRecord)||[id,source.record].includes(p.approvalRecord)||!exact(p,{kind:kindPrefix+'-permit-'+kindVersion,approvalRecord:p.approvalRecord,...scope,validUntil:p.validUntil}))fail('PERMIT');
   const a=await get('/issues/comments/'+p.approvalRecord),r=await get('/actions/runs/'+runId);
   if(!ownerRecord(a,p.approvalRecord,issue)||!exact(parse(a),{kind:kindPrefix+'-approval-'+kindVersion,...scope})||!identity(r,runId,n,rev)||r.status!=='in_progress'||r.conclusion!==null)fail('APPROVAL_RUN');
   const now=clock(),until=Date.parse(p.validUntil),approved=Date.parse(a.created_at),created=Date.parse(c.created_at),started=Date.parse(r.created_at);
   if(![now,until,approved,created,started].every(Number.isFinite)||new Date(until).toISOString()!==p.validUntil||approved>created||created>started||started>now||until<=now||until-created>3600000)fail('WINDOW');
   const records=JSON.stringify([c.body,c.created_at,a.body,a.created_at]);
   if(immutable!==null&&immutable!==records)fail('REVOKED');
   if(immutable===null&&!entryVersion){
    const e=await get('/issues/comments/'+source.record),sr=await get('/actions/runs/'+source.run),j=await get('/actions/runs/'+source.run+'/attempts/1/jobs?per_page=100');
    if(!ownerRecord(e,source.record)||!['run47994715721 workflow442113753 #15 attempt1',source.revision,'activeVersion7 unchanged hash'+source.activeVersionHash,'createdVersion8 hash'+source.createdVersionHash,'activeDeploymentHash '+source.activeDeploymentHash,'final release-version-created-not-deployed','lineBotIdentityVerified=true','deploymentAllowed/publicationAllowed/releaseAllowed/retryAllowed=false'].every(v=>e.body.includes(v))||!Number.isFinite(Date.parse(e.created_at))||Date.parse(e.created_at)>approved||!identity(sr,source.run,source.number,source.revision)||sr.status!=='completed'||sr.conclusion!=='success'||!Number.isFinite(Date.parse(sr.updated_at))||Date.parse(sr.updated_at)>Date.parse(e.created_at))fail('SOURCE');
    const expected=new Map([[147235202133,['offline','success']],[147236237296,['deploy_closed','success']],[147236240234,['deploy_production_candidate','skipped']]]);
    if(j?.total_count!==3||!Array.isArray(j.jobs)||j.jobs.length!==3||new Set(j.jobs.map(x=>x.id)).size!==3||j.jobs.some(x=>!expected.has(x.id)||expected.get(x.id)[0]!==x.name||expected.get(x.id)[1]!==x.conclusion||x.status!=='completed'||x.run_id!==source.run||x.head_sha!==source.revision||x.run_attempt!==undefined&&x.run_attempt!==1))fail('SOURCE_JOBS');
   }
   if(!entryVersion&&immutable===null&&inspectOnly){const prior=await get('/actions/runs/48010138580');if(!identity(prior,48010138580,16,'b6a7b235a94f383faf378b484722440c997aeeb9')||prior.status!=='completed'||prior.conclusion!=='failure')fail('FAILED_RUN');}
   if(!entryVersion&&immutable===null&&!inspectOnly){
    const e=await get('/issues/comments/'+inspection.record),sr=await get('/actions/runs/'+inspection.run),j=await get('/actions/runs/'+inspection.run+'/attempts/1/jobs?per_page=100');
    if(!ownerRecord(e,inspection.record)||!e.body.includes('PRODUCTION_LINE_MENU_RESULT: '+inspection.result+'。')||!e.body.includes('run48019871794 workflow442113753 #18 attempt1 main '+inspection.revision)||!Number.isFinite(Date.parse(e.created_at))||Date.parse(e.created_at)>approved||!identity(sr,inspection.run,inspection.number,inspection.revision)||sr.status!=='completed'||sr.conclusion!=='success'||!Number.isFinite(Date.parse(sr.updated_at))||Date.parse(sr.updated_at)>Date.parse(e.created_at)||now-Date.parse(sr.updated_at)>86400000)fail('INSPECTION_SOURCE');
    const expected=new Map([[147318034225,['offline','success']],[147318815237,['prepare_line_menu','success']],[147318818009,['deploy_production_candidate','skipped']],[147318818595,['deploy_closed','skipped']]]);
    if(j?.total_count!==4||!Array.isArray(j.jobs)||j.jobs.length!==4||new Set(j.jobs.map(x=>x.id)).size!==4||j.jobs.some(x=>!expected.has(x.id)||expected.get(x.id)[0]!==x.name||expected.get(x.id)[1]!==x.conclusion||x.status!=='completed'||x.run_id!==inspection.run||x.head_sha!==inspection.revision||x.run_attempt!==undefined&&x.run_attempt!==1))fail('INSPECTION_JOBS');
   }
   // Bind every cached proof and every local send to the earlier of both
   // deadlines. Re-read the clock after asynchronous refs/source checks.
   const effectiveDeadline=entryVersion||inspectOnly?until:Math.min(until,inspectionExpiresAt);
   if(now>=effectiveDeadline)fail('INSPECTION_EXPIRED');
   if(await proveRefs(rev,entryVersion?entryPrior.productionRevision:target.revision)!==true||terminal)fail('REFS');
   const checkedAt=clock();
   if(!Number.isFinite(checkedAt)||checkedAt<now||checkedAt>=effectiveDeadline)fail('WINDOW');
   immutable=records;proofAt=checkedAt;deadline=effectiveDeadline;return true;
  }catch(e){terminal=true;throw e}finally{busy=false}
 };
 const assertLocal=()=>{
  const now=clock();
  if(terminal||busy||proofAt===null||!Number.isFinite(now)||now<proofAt||now-proofAt>15000||now>=deadline)fail('LOCAL_PROOF');
  return true;
 };
 const authorize=async()=>{
  const now=clock();
  if(terminal||busy||proofAt!==null&&(!Number.isFinite(now)||now<proofAt||now>=deadline)){terminal=true;fail('AUTHORITY_TERMINAL')}
  if(proofAt===null||now-proofAt>=12000)await refresh();
  return assertLocal();
 };
 authorize.assertLocal=assertLocal;
 authorize.finish=refresh;
 grants.set(authorize,{entryVersion,revision:rev,inspectOnly,allowDefaultUnobservable:!entryVersion&&!inspectOnly,claim:()=>{assertLocal();if(claimed)fail('CONSUMED');claimed=true}});
 return authorize;
}
// Only the fixed source of the already-created Version 8 is acceptable.
// Reuse the current generator only when its V12 generating prefix and all
// stage modules/renderer inputs are byte-identical to that source.
function provePinnedSources(root,git=execFileSync){
 const run=args=>git('git',args,{cwd:root,encoding:'utf8',timeout:15000,stdio:['ignore','pipe','ignore']}).trim();
 if(run(['rev-parse',target.revision+'^{commit}'])!==target.revision||run(['status','--porcelain','--untracked-files=no'])!=='')fail('SOURCE_PIN');
 const sources=['d1-staging','scripts/app-native-rich-menu-deploy.cjs','scripts/sky-premium-art.cjs'];
 if(run(['diff','--name-only',target.revision,'HEAD','--',...sources])!=='')fail('SOURCE_DRIFT');
 const file='scripts/app-native-production-full-menu.cjs',old=run(['show',target.revision+':'+file]),current=fs.readFileSync(path.join(root,file),'utf8');
 if(!old.endsWith('module.exports={prepareFullMenu};')||current.split('\n// GEN49:').length!==2||old.slice(0,-'module.exports={prepareFullMenu};'.length).trimEnd()!==current.split('\n// GEN49:')[0].trimEnd())fail('SOURCE_DRIFT');
 return true;
}
function makeRefProof(root){
 const git=args=>execFileSync('git',args,{cwd:root,encoding:'utf8',timeout:15000,stdio:['ignore','pipe','ignore']}).trim();
 return (main,production)=>{
  try{
   if(!['https://github.com/'+repo,'https://github.com/'+repo+'.git'].includes(git(['remote','get-url','origin']))||git(['rev-parse','HEAD'])!==main)return false;
   const refs=git(['ls-remote','origin','refs/heads/main','refs/heads/production']).split('\n').sort();
   return JSON.stringify(refs)===JSON.stringify([main+'\trefs/heads/main',production+'\trefs/heads/production'].sort());
  }catch{return false}
 };
}
async function loadGeneratedMenus(root,dir,entryRevision=null){
 const base='d1-staging/app-native',read=n=>fs.readFileSync(path.join(root,base,n),'utf8');
 const raw=read('rich-menu-tabs.mjs'),g0=prepareFullMenu(entryRevision?{...target,revision:entryRevision}:target,raw,read('line-messaging.mjs'),12),g=entryRevision?require('./app-native-production-entry-menu.cjs').prepareEntryCatalogSources(g0,raw):g0;
 fs.cpSync(path.join(root,'d1-staging'),path.join(dir,'d1-staging'),{recursive:true});
 for(const [name,content] of Object.entries({'production-rich-menu-tabs.generated.mjs':g.tabs,'production-rich-menu.generated.mjs':g.menus}))fs.writeFileSync(path.join(dir,base,name),content);
 const load=n=>import(pathToFileURL(path.join(dir,base,n)).href);
 return {menus:await load('production-rich-menu.generated.mjs'),tabs:await load('production-rich-menu-tabs.generated.mjs')};
}
async function runAuthorizedLineMenu({env,authorize,fetcher,root=path.resolve(__dirname,'..'),renderMenu,report=()=>{}}={}){
 const grant=grants.get(authorize),secret=env?.ZS_APP_PROD_MESSAGING_SECRET;
 if(!grant||grant.entryVersion&&env?.GITHUB_SHA!==grant.revision||typeof fetcher!=='function'||!/^[a-f0-9]{32}$/i.test(secret||'')||env.ZS_APP_PROD_FREE_CONFIRMED!=='true')fail('RUNNER');
 if(await authorize()!==true)fail('AUTHORITY');grant.claim();
 const {entryVersion,inspectOnly,allowDefaultUnobservable}=grant;
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-prd-line-menu-'));
 let phase='source_generation',tokenIssues=0,lineCalls=0,posts=0,postHttpOk=0,terminal=false,lastOperation='none',lastHttpStatus=null;
 try{
  const {menus,tabs}=await loadGeneratedMenus(root,dir,entryVersion?env.GITHUB_SHA:null);
  const {issueMessagingToken}=await import('../d1-staging/app-native/line-messaging.mjs');
  const send=async(u,o)=>{
   if(terminal)fail('TERMINAL');
   try{
    lastHttpStatus=null;
    authorize.assertLocal();
    if(o.redirect!=='manual')fail('HTTP_SCOPE');
    if(u==='https://api.line.me/oauth2/v3/token'){
     lastOperation='token';
     if(++tokenIssues!==1||o.method!=='POST'||o.headers?.['content-type']!=='application/x-www-form-urlencoded'||o.body!==new URLSearchParams({grant_type:'client_credentials',client_id:target.messagingChannelId,client_secret:secret}).toString())fail('TOKEN_SCOPE');
    }else{
     lastOperation=o.method==='GET'?'line_read':'line_write';
     if(!/^https:\/\/api(?:-data)?\.line\.me\/v2\/bot\//.test(u)||++lineCalls>(inspectOnly?40:120)||!['GET','POST'].includes(o.method)||o.method==='POST'&&(inspectOnly||++posts>(entryVersion?72:75)))fail('HTTP_SCOPE');
    }
    const r=await fetcher(u,o);
    if(Number.isInteger(r?.status)&&r.status>=100&&r.status<=599)lastHttpStatus=r.status;
    const observeDefaultForbidden=(inspectOnly||allowDefaultUnobservable)&&u==='https://api.line.me/v2/bot/user/all/richmenu'&&o.method==='GET'&&r?.status===403;
    if(!r||r.redirected!==false||r.headers?.get('retry-after')!==null||r.status===429||!r.ok&&r.status!==404&&!observeDefaultForbidden||u==='https://api.line.me/oauth2/v3/token'&&r.status!==200)fail('HTTP');
    if(lastOperation==='line_write'&&r.status===200)postHttpOk++;
    return r;
   }catch{terminal=true;fail('HTTP_TERMINAL')}
  };
  const connect=async()=>{
   phase='token';
   if(await authorize()!==true)fail('AUTHORITY');
   const token=await issueMessagingToken(target.messagingChannelId,secret,send);
   if(!/^\S{40,500}$/.test(token))fail('TOKEN');
   phase='bot_identity';
   if(await authorize()!==true)fail('AUTHORITY');
   const res=await send('https://api.line.me/v2/bot/info',{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(8000)});
   if(res.status!==200)fail('BOT');
   const bot=await res.json();
   if(bot?.basicId!==target.legacyLine.botBasicId||!/^U[0-9a-f]{32}$/i.test(bot?.userId||''))fail('BOT');
   return {token,linkedBotId:bot.userId};
  };
  const options={menus,tabs,connect,fetcher:send,assertScope:authorize,renderMenu,reportStage:s=>{phase=s}};
  const result=entryVersion?await prepareProductionEntryLineMenuCandidate(entryVersion,options):await prepareProductionLineMenuCandidate({...options,inspectOnly,allowDefaultUnobservable});
  phase='final_authority';
  if(await authorize.finish()!==true||tokenIssues!==1||lineCalls!==result.calls+1||posts!==result.mutationCount)fail('RESULT');
  if(entryVersion){if(!((result.created===24&&result.reused===0&&result.aliasesCreated===24&&posts===72)||(result.created===0&&result.reused===24&&result.aliasesCreated===0&&posts===0))||result.images!==6||result.linked!==0||result.defaultChanged!==false||result.webhookChanged!==false)fail('RESULT');return Object.freeze({...result,state:'entry-line-catalog-verified-not-public',catalogVersion:entryVersion,tokenIssues,lineCalls,cloudflareCalls:0,quotaMode:'NOT_APPLICABLE_NON_CONSUMING',accountQuotaVerified:false,publicationAllowed:false,deploymentAllowed:false,retryAllowed:false});}
  if(inspectOnly){if(posts!==0||!['absent','complete_verified','complete_catalog_default_unverified','partial_or_conflicting'].includes(result.inspectionState)||result.stableDuringInspection!==true)fail('RESULT');return Object.freeze({...result,state:'line-menu-inspection-only',tokenIssues,lineCalls,cloudflareCalls:0,publicationAllowed:false,deploymentAllowed:false,retryAllowed:false});}
  if(result.created!==25||result.reused!==0||result.aliasesCreated!==25||result.defaultState!=='unobservable_403'||result.defaultIdentityVerified!==false||result.defaultWriteAttempts!==0||result.images!==7||result.linked!==0||result.defaultChanged!==false||result.webhookChanged!==false)fail('RESULT');
  return Object.freeze({...result,state:'line-menu-candidate-verified-not-public',tokenIssues,lineCalls,cloudflareCalls:0,quotaMode:'NOT_APPLICABLE_NON_CONSUMING',accountQuotaVerified:false,accountUpperBoundProven:false,publicationAllowed:false,deploymentAllowed:false,retryAllowed:false});
 }catch(e){
  // No URL, token, response body, user ID or provider error string in logs.
  report(Object.freeze({phase,lastOperation,lastHttpStatus,tokenIssues,lineCalls,postAttempts:posts,postHttpOk,writeOutcome:posts===0?'NO_MENU_POST_ATTEMPT':'RECONCILE_REQUIRED',retryAllowed:false}));
  throw e;
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
async function main(){
 const env=process.env,root=path.resolve(__dirname,'..');
 if(process.argv.length!==2||!env.GITHUB_EVENT_PATH||fs.statSync(env.GITHUB_EVENT_PATH).size>1048576)fail('EVENT');
 // Deliberately reject the credentials used by other production modes.
 if(Object.keys(env).some(k=>/^ZS_APP_PROD_(ACCOUNT_ID|BOOTSTRAP_TOKEN|ZONE_READ_TOKEN|ANALYTICS_TOKEN|KEY_SEED|LINE_LOGIN_CHANNEL_SECRET|GAS_CLASPRC_JSON|OWNER_LINE_USER_ID)$/.test(k)))fail('UNRELATED_CREDENTIALS');
 const event=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8'));
 if(entryLineVersion(event)){const clean=execFileSync('git',['status','--porcelain','--untracked-files=no'],{cwd:root,encoding:'utf8',timeout:15000,stdio:['ignore','pipe','ignore']}).trim();if(clean)fail('SOURCE_DRIFT');}else provePinnedSources(root);
 const authorize=await createLineMenuAuthorization({env,event,proveRefs:makeRefProof(root),fetcher:fetch});
 const result=await runAuthorizedLineMenu({env,authorize,fetcher:fetch,root,report:s=>console.error('PRODUCTION_LINE_MENU_STOP '+JSON.stringify(s))});
 console.log('PRODUCTION_LINE_MENU_RESULT '+JSON.stringify(result));
}
if(require.main===module)main().catch(e=>{console.error(/^PRODUCTION_[A-Z_]+_NO_GO(?:_[A-Z_]+)?$/.test(e?.message||'')?e.message:'PRODUCTION_LINE_MENU_NO_GO_UNKNOWN');process.exitCode=1});
module.exports={lineMenuMode,entryLineVersion,entryScopeFor,scopeFor,createLineMenuAuthorization,runAuthorizedLineMenu,loadGeneratedMenus,provePinnedSources};
