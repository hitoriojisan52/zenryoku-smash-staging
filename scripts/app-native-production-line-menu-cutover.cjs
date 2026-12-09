'use strict';
// Fixed V9 LINE-only cutover. No application deployment, notification, D1,
// menu creation, foreign link writes, or automatic retry. Only the separate
// initial-publication permit may set the fixed new webhook and default.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const {loadGeneratedMenus}=require('./app-native-production-line-menu-execution.cjs');
const {productionLineMenuTarget:target}=require('./app-native-production-full-menu.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',ownerId=357278270,repositoryId=1459765623,workflowId=442113753,workflow='.github/workflows/app-native-production-normal-closed.yml';
const version='fdded946e2b460e18ccfc5411cbea626c7a66460',production='bedbc67e635d4c30c442a9744777e0e9e0295eaa',designRecord=7544452085;
const oldWebhookHash='9920cbf19222a58858bcc0ce6e9646862c07299ddd52549c00b890d98191234d',newWebhook=target.origin+'/d1-app/v1/line/webhook';
const modes=['initial_developer_reserve','apac_data_migration','ordinary_closed_update','initial_release_version_upload','initial_release_existing_version_deploy','initial_release_line_menu_prepare','initial_release_line_menu_inspect'];
const fail=c=>{throw Error('PRODUCTION_LINE_CUTOVER_NO_GO_'+c)},need=(v,c)=>{if(!v)fail(c)};
const sha=v=>createHash('sha256').update(v).digest('hex'),digestOk=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v),idOk=v=>typeof v==='string'&&/^richmenu-[a-f0-9]{32}$/.test(v),requestOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v),pos=v=>Number.isSafeInteger(v)&&v>0;
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const same=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
const exact=(a,b)=>a&&typeof a==='object'&&!Array.isArray(a)&&same(a,b);
const operations=['inspect','activate','rollback','status','publish'];
const initialDigest='e51d26aa12656c8b29098b5c619a1dc4a1eabd33b29d98434f471d0aaac5dd2c';
function scopeFor(revision,runNumber,operation,catalogDigest=null,requestId=null,surfaceRun=null,surfaceRecord=null){
 need(/^[a-f0-9]{40}$/.test(revision)&&pos(runNumber)&&runNumber>41&&operations.includes(operation),'SCOPE');
 need(operation==='inspect'?catalogDigest===null:digestOk(catalogDigest),'DIGEST');
 need(operation==='status'?requestOk(requestId):requestId===null,'REQUEST_ID');
 need(operation==='publish'?runNumber>43&&catalogDigest===initialDigest&&pos(surfaceRun)&&pos(surfaceRecord):surfaceRun===null&&surfaceRecord===null,'SURFACE_SCOPE');
 return {revision,workflowId,runNumber,operation,catalogDigest,requestId,designRecord,appRevision:version,menuPreparationRun:48023809125,registrationRun:48244364910,botBasicId:target.legacyLine.botBasicId,expectedWebhook:operation==='activate'?'new':operation==='inspect'?'observe':'old',operatorPreconditions:operation==='publish'?'surface-health-and-device-reviewed':operation==='activate'?'public-ready-reviewed':operation==='rollback'?'closed-cron-off-old-webhook-restored':operation==='status'?'closed-cron-off-old-webhook-restored':'read-only',maxMutations:operation==='activate'?1:['rollback','publish'].includes(operation)?2:0,maxLineCalls:64,maxTokenIssues:1,...(operation==='publish'?{surfaceRun,surfaceRecord,maxWebhookTests:2,releaseRecord:7548754815,settingsDesignRecord:7549125639}:{})};
}
const ownerRecord=(c,n)=>c?.id===n&&c.issue_url==='https://api.github.com/repos/'+repo+'/issues/517'&&c.author_association==='OWNER'&&c.user?.id===ownerId&&c.user.login===owner&&c.user.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&typeof c.body==='string'&&c.body.length<=8192;
function parse(c){try{return JSON.parse(c.body)}catch{fail('RECORD')}}
async function createAuthorization({env,event,get,clock=Date.now}){
 const rev=env.GITHUB_SHA,n=Number(env.GITHUB_RUN_NUMBER),runId=Number(env.GITHUB_RUN_ID),id=Number(event?.inputs?.permit_record),i=event?.inputs;
 need(env.GITHUB_ACTIONS==='true'&&env.RUNNER_ENVIRONMENT==='github-hosted'&&env.GITHUB_REPOSITORY===repo&&env.GITHUB_REPOSITORY_ID===String(repositoryId)&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='workflow_dispatch'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_JOB==='prepare_line_menu'&&env.GITHUB_ACTOR_ID===String(ownerId)&&env.GITHUB_ACTOR===owner&&env.GITHUB_WORKFLOW_REF===repo+'/'+workflow+'@refs/heads/main'&&env.GITHUB_WORKFLOW_SHA===rev&&/^[a-f0-9]{40}$/.test(rev||'')&&env.ZS_APP_PROD_EXPECTED_SHA===rev&&event?.repository?.id===repositoryId&&event.sender?.id===ownerId&&event.sender.login===owner&&i?.expected_sha===rev&&i?.initial_release_line_cutover==='true'&&(!Object.hasOwn(i,'initial_release_surface')||i.initial_release_surface==='false')&&modes.every(k=>i[k]==='false')&&['main','refs/heads/main'].includes(event.ref)&&[n,runId,id].every(pos)&&n>41&&env.ZS_APP_PROD_FREE_CONFIRMED==='true'&&env.ZS_APP_PROD_SCOPE_CONFIRMED==='true','AUTH');
 let immutable=null,scope=null,deadline=0,terminal=false,claimed=false;
 async function refresh(){
  need(!terminal,'AUTH_TERMINAL');
  try{
   const p=await get('/issues/comments/'+id);need(ownerRecord(p,id),'PERMIT');const v=parse(p);
   const s=scopeFor(rev,n,v.operation,v.catalogDigest,v.requestId,v.surfaceRun??null,v.surfaceRecord??null);
   need(pos(v.approvalRecord)&&v.approvalRecord!==id&&exact(v,{kind:'zs-prod-line-cutover-permit-v1',approvalRecord:v.approvalRecord,...s,validUntil:v.validUntil}),'PERMIT');
   const a=await get('/issues/comments/'+v.approvalRecord),r=await get('/actions/runs/'+runId),m=await get('/branches/main'),prod=await get('/branches/production');
   need(ownerRecord(a,v.approvalRecord)&&exact(parse(a),{kind:'zs-prod-line-cutover-approval-v1',...s})&&m?.commit?.sha===rev&&prod?.commit?.sha===production,'APPROVAL');
   need(r?.id===runId&&r.workflow_id===workflowId&&r.run_number===n&&r.run_attempt===1&&r.head_sha===rev&&r.head_branch==='main'&&r.event==='workflow_dispatch'&&[workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path)&&r.status==='in_progress'&&r.conclusion===null&&r.actor?.id===ownerId&&r.triggering_actor?.id===ownerId&&r.repository?.id===repositoryId&&r.head_repository?.id===repositoryId,'RUN');
   const now=clock(),approved=Date.parse(a.created_at),created=Date.parse(p.created_at),started=Date.parse(r.created_at),until=Date.parse(v.validUntil);
   need([now,approved,created,started,until].every(Number.isFinite)&&new Date(until).toISOString()===v.validUntil&&approved<=created&&created<=started&&started<=now&&now<until&&until-created<=3600000,'WINDOW');
   let surfaceMark=null;
   if(s.operation==='publish'){
    // Require the same main, a completed, separately authorized surface run,
    // and owner evidence after log readback and the required real-device check.
    // A successful job alone is not a substitute for that evidence.
    const c=await get('/issues/comments/'+s.surfaceRecord),sr=await get('/actions/runs/'+s.surfaceRun);
    need(ownerRecord(c,s.surfaceRecord)&&exact(parse(c),{kind:'zs-prod-release-surface-witness-v1',revision:rev,runId:s.surfaceRun,appRevision:version,activeVersion:9,cronCount:2,publicEnabled:true,previewEnabled:false,healthVerified:true,unauthenticatedRefused:true,realDeviceVerified:true,retryAllowed:false}),'SURFACE_RECORD');
    need(sr?.id===s.surfaceRun&&sr.workflow_id===workflowId&&sr.run_number>42&&sr.run_number<n&&sr.run_attempt===1&&sr.head_sha===rev&&sr.head_branch==='main'&&sr.event==='workflow_dispatch'&&[workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(sr.path)&&sr.status==='completed'&&sr.conclusion==='success'&&sr.actor?.id===ownerId&&sr.triggering_actor?.id===ownerId&&sr.repository?.id===repositoryId&&sr.head_repository?.id===repositoryId,'SURFACE_RUN');
    const finished=Date.parse(sr.updated_at),witnessAt=Date.parse(c.created_at);
    need(Number.isFinite(finished)&&Number.isFinite(witnessAt)&&finished<=witnessAt&&witnessAt<=approved&&started-finished<=3600000,'SURFACE_AGE');
    const jobs=await get('/actions/runs/'+s.surfaceRun+'/jobs?per_page=10');
    need(Array.isArray(jobs?.jobs)&&jobs.total_count===jobs.jobs.length&&new Set(jobs.jobs.map(j=>j.name)).size===jobs.jobs.length&&jobs.jobs.filter(j=>j.name==='publish_initial_surface'&&j.status==='completed'&&j.conclusion==='success').length===1&&jobs.jobs.filter(j=>j.name==='offline'&&j.status==='completed'&&j.conclusion==='success').length===1&&jobs.jobs.every(j=>['publish_initial_surface','offline'].includes(j.name)||j.conclusion==='skipped'),'SURFACE_JOBS');
    surfaceMark=[c.body,c.created_at,sr.updated_at];
   }
   const mark=JSON.stringify([p.body,p.created_at,a.body,a.created_at,surfaceMark]);need(immutable===null||immutable===mark,'CHANGED');
   immutable=mark;scope=s;deadline=until;return true;
  }catch(e){terminal=true;throw e}
 }
 await refresh();
 return {scope:Object.freeze(scope),refresh,local:()=>need(!terminal&&clock()<deadline,'WINDOW'),claim(){need(!claimed,'REPLAY');claimed=true}};
}
async function runCutover({auth,token,fetcher,menus,tabs,report=()=>{},wait=ms=>new Promise(r=>setTimeout(r,ms)),oldHash=oldWebhookHash}){
 const scope=auth.scope,mode=scope.operation;auth.claim();
 need(operations.includes(mode)&&typeof fetcher==='function'&&/^\S{30,500}$/.test(token||''),'RUNNER');
 let calls=0,writes=0,requestId=null,webhookWrites=0,webhookWriteAttempts=0,webhookTests=0;
 const api=async(method,p,{body,allowed=[200],image=false,mutation=false}={})=>{
  auth.local();need(++calls<=scope.maxLineCalls,'CALL_LIMIT');
  if(mutation){await auth.refresh();auth.local();need(++writes<=scope.maxMutations,'MUTATION_LIMIT');report({stage:'mutation_intent',operation:mode,mutation:writes});}
  const host=image?'https://api-data.line.me':'https://api.line.me',headers={authorization:'Bearer '+token,...(body?{'content-type':'application/json'}:{})};
  if(method==='PUT'&&p==='/channel/webhook/endpoint'){need(mode==='publish'&&mutation&&++webhookWriteAttempts===1,'WEBHOOK_SCOPE');}
  const r=await fetcher(host+'/v2/bot'+p,{method,headers,redirect:'manual',signal:AbortSignal.timeout(12000),...(body?{body:JSON.stringify(body)}:{})});
  need(r?.redirected===false&&r.headers?.get('retry-after')===null&&allowed.includes(r.status),'HTTP');
  if(image)return Buffer.from(await r.arrayBuffer());
  if(r.status===403||r.status===404)return {status:r.status};
  return {status:r.status,value:await r.json(),requestId:r.headers.get('x-line-request-id')};
 };
 const get=async p=>(await api('GET',p)).value;
 const webhook=async()=>{const v=await get('/channel/webhook/endpoint');need(v?.active===true&&typeof v.endpoint==='string','WEBHOOK');return v.endpoint===newWebhook?'new':sha(v.endpoint)===oldHash?'old':'foreign'};
 const bot=async()=>{const v=await get('/info');need(v?.basicId===target.legacyLine.botBasicId&&/^U[0-9a-f]{32}$/i.test(v.userId||''),'BOT');return v.userId};
 const defaultState=async registration=>{const r=await api('GET','/user/all/richmenu',{allowed:[200,403,404]});if(r.status===403)return 'manager_unobservable';if(r.status===404)return 'none';need(idOk(r.value?.richMenuId),'DEFAULT');return r.value.richMenuId===registration?'candidate':'foreign'};
 const definitions=menus.productionMenuDefinitions(),entries=[['registration',definitions.registration],...Object.entries(definitions.tabs)];
 need(entries.length===25&&new Set(entries.map(([,d])=>d.name)).size===25,'DEFINITIONS');
 const metadata=async()=>{
  const records=(await get('/richmenu/list'))?.richmenus,aliases=(await get('/richmenu/alias/list'))?.aliases;
  need(Array.isArray(records)&&records.length<=1000&&records.every(r=>idOk(r?.richMenuId)&&typeof r.name==='string')&&new Set(records.map(r=>r.richMenuId)).size===records.length&&Array.isArray(aliases)&&aliases.length<=1000&&aliases.every(a=>typeof a.richMenuAliasId==='string'&&idOk(a.richMenuId))&&new Set(aliases.map(a=>a.richMenuAliasId)).size===aliases.length,'CATALOG');
  const selected=entries.map(([k,d])=>{const matches=records.filter(r=>r.name===d.name);need(matches.length===1,'MENU');const {richMenuId,...rest}=matches[0],alias=k==='registration'?menus.registrationAlias:tabs.tabAlias(k,12);need(same(rest,d)&&aliases.some(a=>a.richMenuAliasId===alias&&a.richMenuId===richMenuId),'DEFINITION');return {k,id:richMenuId,alias,definition:d}});
  const ids=new Set(selected.map(x=>x.id)),names=new Set(selected.map(x=>x.alias));
  need(ids.size===25&&names.size===25&&records.filter(r=>r.name.startsWith('ZS-D1-PRD-')).length===25&&aliases.filter(a=>a.richMenuAliasId.startsWith('zs-prd-')).length===25&&!aliases.some(a=>ids.has(a.richMenuId)&&!names.has(a.richMenuAliasId)),'FOREIGN_CATALOG');
  return selected;
 };
 try{
  const who=await bot();let hook=await webhook();const cat=await metadata(),registration=cat[0].id,initial=await defaultState(registration);
  need(hook!=='foreign'&&initial!=='foreign','FOREIGN_STATE');
  const groups=new Map(),images=[];
  for(const x of cat){
   const bytes=await api('GET','/richmenu/'+x.id+'/content',{image:true});
   need(bytes.length>=100&&bytes.length<=1048576&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&bytes.readUInt32BE(16)===1200&&bytes.readUInt32BE(20)===810,'IMAGE');
   const group=x.k==='registration'?'registration':tabs.tabbedImageKey(x.k),hash=sha(bytes);
   need(!groups.has(group)||groups.get(group)===hash,'IMAGE_GROUP');groups.set(group,hash);images.push(hash);
  }
  need(groups.size===7,'IMAGE_GROUPS');
  const catalogDigest=sha(JSON.stringify(stable({cat,images})));
  const verify=async expected=>{need(await bot()===who&&await webhook()===hook&&same(await metadata(),cat)&&await defaultState(registration)===expected,'READBACK')};
  if(mode!=='inspect')need(catalogDigest===scope.catalogDigest&&hook===scope.expectedWebhook,'WITNESS');
  let result;
  if(mode==='inspect'){
   await verify(initial);result={state:'inspected',defaultState:initial,webhookState:hook};
  }else if(mode==='activate'){
   need(initial==='manager_unobservable','DEFAULT_BASELINE');await verify(initial);
   await api('POST','/user/all/richmenu/'+registration,{mutation:true});
   await verify('candidate');result={state:'default_activated',defaultState:'candidate',webhookState:hook};
  }else if(mode==='publish'){
   need(initial==='manager_unobservable'&&hook==='old'&&scope.maxWebhookTests===2,'PUBLICATION_BASELINE');
   const test=async body=>{
    await auth.refresh();auth.local();need(++webhookTests<=scope.maxWebhookTests,'TEST_LIMIT');
    report({stage:'webhook_test_intent',test:webhookTests});
    const v=(await api('POST','/channel/webhook/test',{body})).value;
    need(v?.success===true&&v.statusCode===200,'WEBHOOK_TEST');
   };
   await verify(initial);await test({endpoint:newWebhook});await verify(initial);
   // The old endpoint is validated by its retained hash; do not log the URL.
   // A failure after PUT is never retried, and requires explicit reconciliation.
   await api('PUT','/channel/webhook/endpoint',{body:{endpoint:newWebhook},mutation:true});
   // LINE documents that the endpoint update may take a minute to propagate.
   await wait(60000);auth.local();hook='new';await verify(initial);webhookWrites=1;
   await test({});await verify(initial);
   await api('POST','/user/all/richmenu/'+registration,{mutation:true});
   await verify('candidate');
   result={state:'webhook_and_default_activated',defaultState:'candidate',webhookState:hook,webhookVerified:true};
  }else if(mode==='rollback'){
   need(['candidate','manager_unobservable'].includes(initial),'ROLLBACK_BASELINE');
   const body={operations:cat.map(x=>({type:'unlink',from:x.id}))};
   await api('POST','/richmenu/validate/batch',{body});
   await verify(initial);
   if(initial==='candidate'){await api('DELETE','/user/all/richmenu',{mutation:true});await verify('manager_unobservable')}
   await verify('manager_unobservable');
   const accepted=await api('POST','/richmenu/batch',{body,allowed:[202],mutation:true});requestId=accepted.requestId;
   need(requestOk(requestId),'BATCH_REQUEST_ID');report({stage:'batch_accepted',requestId});
   let phase='ongoing';
   for(let k=0;k<3&&phase==='ongoing';k++){if(k)await wait(2000);phase=(await get('/richmenu/progress/batch?requestId='+encodeURIComponent(requestId)))?.phase;need(['ongoing','succeeded','failed'].includes(phase),'BATCH_PHASE')}
   need(phase!=='failed','BATCH_FAILED');await verify('manager_unobservable');
   // LINE tab switches can leave per-user candidate links even after batch success.
   // Catalog/default readback is not a per-user link audit. Never retry here.
   result={state:phase==='succeeded'?'batch_completed':'batch_pending',requestId,phase,candidateLinksVerified:false,reconciliationRequired:true,defaultState:'manager_unobservable',webhookState:hook};
  }else{
   need(initial==='manager_unobservable','STATUS_BASELINE');
   const phase=(await get('/richmenu/progress/batch?requestId='+encodeURIComponent(scope.requestId)))?.phase;
   need(['ongoing','succeeded','failed'].includes(phase),'BATCH_PHASE');await verify(initial);
   result={state:'batch_status',phase,requestId:scope.requestId,candidateLinksVerified:false,reconciliationRequired:true,defaultState:initial,webhookState:hook};
  }
  await auth.refresh();return {...result,catalogDigest,menuCount:25,imageGroups:7,lineCalls:calls,mutations:writes,notificationSends:0,webhookWrites,workerCalls:mode==='publish'?null:0,databaseCalls:mode==='publish'?null:0,...(mode==='publish'?{webhookTestRequests:webhookTests,directDatabaseCalls:0,accountQuotaVerified:false}:{}),foreignIndividualLinksObserved:false,retryAllowed:false};
 }catch(e){report({stage:writes?'result_requires_reconciliation':'pre_mutation_stop',calls,writes,requestId,webhookWrites,webhookWriteAttempts,webhookTests,retryAllowed:false});throw e}
}
async function main(){
 const env=process.env,root=path.resolve(__dirname,'..'),pinned=path.join(root,'apac-approved-source');
 need(process.argv.length===2&&env.GITHUB_EVENT_PATH&&fs.statSync(env.GITHUB_EVENT_PATH).size<=1048576&&/^\S{20,500}$/.test(env.GITHUB_TOKEN||'')&&/^[a-f0-9]{32}$/i.test(env.ZS_APP_PROD_MESSAGING_SECRET||''),'ENV');
 need(!Object.keys(env).some(k=>/^ZS_APP_PROD_(ACCOUNT_ID|BOOTSTRAP_TOKEN|ZONE_READ_TOKEN|ANALYTICS_TOKEN|KEY_SEED|LINE_LOGIN_CHANNEL_SECRET|GAS_CLASPRC_JSON|OWNER_LINE_USER_ID)$/.test(k)),'UNRELATED_CREDENTIALS');
 const git=(cwd,args)=>execFileSync('git',args,{cwd,encoding:'utf8',timeout:15000,stdio:['ignore','pipe','ignore']}).trim();
 need(git(root,['rev-parse','HEAD'])===env.GITHUB_SHA&&git(pinned,['rev-parse','HEAD'])===version&&git(pinned,['status','--porcelain','--untracked-files=no'])==='' ,'SOURCE_PIN');
 const generator='scripts/app-native-production-full-menu.cjs';
 need(fs.readFileSync(path.join(root,generator),'utf8').split('\n// GEN49:')[0].trimEnd()===fs.readFileSync(path.join(pinned,generator),'utf8').split('\n// GEN49:')[0].trimEnd(),'GENERATOR_DRIFT');
 const event=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8'));
 const get=async p=>{const r=await fetch('https://api.github.com/repos/'+repo+p,{method:'GET',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json'},redirect:'manual',signal:AbortSignal.timeout(15000)});need(r.status===200&&r.redirected===false&&r.headers.get('retry-after')===null&&r.headers.get('x-ratelimit-remaining')!=='0','GITHUB');return r.json()};
 const auth=await createAuthorization({env,event,get});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-line-cutover-'));
 try{
  const {menus,tabs}=await loadGeneratedMenus(pinned,dir);
  const {issueMessagingToken}=await import('../d1-staging/app-native/line-messaging.mjs');
  let tokenCalls=0;await auth.refresh();
  const token=await issueMessagingToken(target.messagingChannelId,env.ZS_APP_PROD_MESSAGING_SECRET,async(u,o)=>{
   auth.local();need(++tokenCalls===1&&u==='https://api.line.me/oauth2/v3/token'&&o.method==='POST'&&o.redirect==='manual'&&o.body===new URLSearchParams({grant_type:'client_credentials',client_id:target.messagingChannelId,client_secret:env.ZS_APP_PROD_MESSAGING_SECRET}).toString(),'TOKEN_SCOPE');
   const r=await fetch(u,o);need(r.status===200&&r.redirected===false&&r.headers.get('retry-after')===null,'TOKEN');return r;
  });
  const result=await runCutover({auth,token,fetcher:fetch,menus,tabs,report:s=>console.log('PRODUCTION_LINE_CUTOVER_STAGE '+JSON.stringify(s))});
  console.log('PRODUCTION_LINE_CUTOVER_RESULT '+JSON.stringify({...result,tokenIssues:tokenCalls}));
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
if(require.main===module)main().catch(e=>{console.error(/^PRODUCTION_LINE_CUTOVER_NO_GO_[A-Z_]+$/.test(e?.message||'')?e.message:'PRODUCTION_LINE_CUTOVER_NO_GO_UNKNOWN');process.exitCode=1});
module.exports={scopeFor,createAuthorization,runCutover};
