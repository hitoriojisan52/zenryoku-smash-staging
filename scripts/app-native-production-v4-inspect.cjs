'use strict';
// #1221 production catalog read-only preparation. No registration, cutover,
// user lookup, database/Worker mutation, or token logging. Only owner-bound
// manual workflow on main and existing protected production Environment.
const fs=require('node:fs'),cp=require('node:child_process'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {loadGeneratedMenus}=require('./app-native-production-line-menu-execution.cjs');
const {productionLineMenuTarget:target}=require('./app-native-production-full-menu.cjs');
const REPO='hitoriojisan52/zenryoku-smash-staging',OWNER='hitoriojisan52',OWNER_ID=357278270,REPO_ID=1459765623;
const WORKFLOW='.github/workflows/app-native-production-v4-inspect.yml',ISSUE=1221;
const KIND='zs-prod-v4-inspect-once-v1';
const A48=Object.freeze({workflow:'.github/workflows/app-native-production-a48-inspect.yml',issue:1249,kind:'zs-prod-a48-inspect-once-v1',approval:'zs-prod-a48-inspect-approval-v1'});
const V4=Object.freeze({workflow:WORKFLOW,issue:ISSUE,kind:KIND,approval:'zs-prod-v4-inspect-approval-v1'});
const fail=()=>{throw Error('PRODUCTION_V4_INSPECT_NO_GO')},need=v=>{if(!v)fail()};
const id=x=>typeof x==='string'&&/^richmenu-[a-f0-9]{32}$/.test(x),sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x),num=x=>Number.isSafeInteger(x)&&x>0;
const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
const same=(x,y)=>JSON.stringify(stable(x))===JSON.stringify(stable(y));
const sort=(x,k)=>x.slice().sort((a,b)=>a[k].localeCompare(b[k]));
function scope(env,event,mode=V4){
 need(mode===V4||mode===A48);
 const n=Number(env.GITHUB_RUN_NUMBER),run=Number(env.GITHUB_RUN_ID),permit=Number(event?.inputs?.permit_record);
 need(env.GITHUB_ACTIONS==='true'&&env.RUNNER_ENVIRONMENT==='github-hosted'&&env.GITHUB_REPOSITORY===REPO&&env.GITHUB_REPOSITORY_ID===String(REPO_ID)&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='workflow_dispatch'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_JOB==='inspect'&&env.GITHUB_ACTOR===OWNER&&env.GITHUB_ACTOR_ID===String(OWNER_ID)&&env.GITHUB_WORKFLOW_REF===REPO+'/'+mode.workflow+'@refs/heads/main'&&sha(env.GITHUB_SHA)&&env.GITHUB_WORKFLOW_SHA===env.GITHUB_SHA&&event?.repository?.id===REPO_ID&&event.repository.full_name===REPO&&event.sender?.id===OWNER_ID&&event.sender.login===OWNER&&['main','refs/heads/main'].includes(event.ref)&&event.inputs.expected_sha===env.GITHUB_SHA&&num(n)&&num(run)&&num(permit)&&env.ZS_APP_PROD_SCOPE_CONFIRMED==='true'&&env.ZS_APP_PROD_FREE_CONFIRMED==='true');
 return {n,run,permit,revision:env.GITHUB_SHA};
}
function verifyPermit(s,comment,approval,run,now,mode=V4){
 need(mode===V4||mode===A48);
 const p=JSON.parse(comment?.body??'null'),created=Date.parse(comment?.created_at),started=Date.parse(run?.created_at),until=Date.parse(p?.validUntil);
 need(comment?.id===s.permit&&comment.issue_url==='https://api.github.com/repos/'+REPO+'/issues/'+mode.issue&&comment.author_association==='OWNER'&&comment.user?.id===OWNER_ID&&comment.user.login===OWNER&&comment.user.type==='User'&&comment.created_at===comment.updated_at&&comment.minimized!==true&&num(p?.approvalRecord)&&p.approvalRecord!==s.permit&&same(p,{kind:mode.kind,approvalRecord:p.approvalRecord,revision:s.revision,runNumber:s.n,workflow:mode.workflow,validUntil:p?.validUntil})&&[created,started,now,until].every(Number.isFinite)&&new Date(until).toISOString()===p.validUntil&&created<=started&&started<=now&&now<until&&until-created<=3600000);
 const approvedAt=Date.parse(approval?.created_at);
 need(approval?.id===p.approvalRecord&&approval.issue_url===comment.issue_url&&approval.author_association==='OWNER'&&approval.user?.id===OWNER_ID&&approval.user.login===OWNER&&approval.user.type==='User'&&approval.created_at===approval.updated_at&&approval.minimized!==true&&same(JSON.parse(approval.body),{kind:mode.approval,revision:s.revision,runNumber:s.n,workflow:mode.workflow})&&Number.isFinite(approvedAt)&&approvedAt<=created);
 need(run.id===s.run&&run.run_number===s.n&&run.head_sha===s.revision&&run.head_branch==='main'&&run.event==='workflow_dispatch'&&run.run_attempt===1&&run.status==='in_progress'&&run.conclusion===null&&[mode.workflow,mode.workflow+'@main',mode.workflow+'@refs/heads/main'].includes(run.path)&&run.actor?.id===OWNER_ID&&run.triggering_actor?.id===OWNER_ID&&run.repository?.id===REPO_ID&&run.head_repository?.id===REPO_ID);
 return until;
}
async function classify(snapshot,generated){
 const {menus,aliases,defaultId,bot,webhook}=snapshot;
 need(bot?.basicId===target.legacyLine.botBasicId&&/^U[a-f0-9]{32}$/i.test(bot.userId||'')&&webhook?.active===true&&webhook.endpoint===target.origin+'/d1-app/v1/line/webhook');
 need(Array.isArray(menus)&&menus.length<=1000&&menus.every(m=>id(m?.richMenuId)&&typeof m.name==='string')&&new Set(menus.map(m=>m.richMenuId)).size===menus.length&&Array.isArray(aliases)&&aliases.length<=1000&&aliases.every(a=>id(a?.richMenuId)&&typeof a.richMenuAliasId==='string')&&new Set(aliases.map(a=>a.richMenuAliasId)).size===aliases.length);
 const defs=generated.menus.productionMenuDefinitions(12),entries=[{d:defs.registration,a:generated.menus.registrationAlias}];
 for(const v of [12,14,15])for(const [k,d] of Object.entries(generated.menus.productionMenuDefinitions(v).tabs))entries.push({d,a:generated.tabs.tabAlias(k,v)});
 need(entries.length===73&&new Set(entries.map(e=>e.d.name)).size===73&&new Set(entries.map(e=>e.a)).size===73);
 const ids=new Set(),expectedAliases=new Set(entries.map(e=>e.a));let legacyVerified=true,registration=null;
 for(const e of entries){
  const m=menus.filter(m=>m.name===e.d.name);if(m.length!==1){legacyVerified=false;continue;}
  const {richMenuId,...d}=m[0];if(!same(d,e.d)||ids.has(richMenuId)||!aliases.some(a=>a.richMenuAliasId===e.a&&a.richMenuId===richMenuId))legacyVerified=false;
  ids.add(richMenuId);if(e.d===defs.registration)registration=richMenuId;
 }
 if(aliases.some(a=>ids.has(a.richMenuId)&&!expectedAliases.has(a.richMenuAliasId)))legacyVerified=false;
 const defaultVerified=id(defaultId)&&defaultId===registration;
 const newMenus=menus.filter(m=>/^ZS-D1-PRD-v(?:16|17)-/.test(m.name)),newAliases=aliases.filter(a=>/^zs-prd-v(?:16|17)-/.test(a.richMenuAliasId));
 const {inspectV4}=await import('../d1-staging/app-native/rich-menu-v4-publication.mjs');
 let newDefinitionsVerified=false;try{const x=inspectV4({environment:'production',full:target.fullLiffId,profilePublic:false,gachaPublic:false,menus,aliases});newDefinitionsVerified=x.known.size===newMenus.length;}catch{}
 const counts={v16Menus:newMenus.filter(m=>m.name.startsWith('ZS-D1-PRD-v16-')).length,v17Menus:newMenus.filter(m=>m.name.startsWith('ZS-D1-PRD-v17-')).length,v16Aliases:newAliases.filter(a=>a.richMenuAliasId.startsWith('zs-prd-v16-')).length,v17Aliases:newAliases.filter(a=>a.richMenuAliasId.startsWith('zs-prd-v17-')).length};
 const empty=legacyVerified&&defaultVerified&&newDefinitionsVerified&&newMenus.length===0&&newAliases.length===0&&menus.length+48<=1000&&aliases.length+48<=1000;
 return {...counts,legacyVerified,defaultVerified,newDefinitionsVerified,legacyDefinitionsMatched:ids.size,totalMenus:menus.length,totalAliases:aliases.length,state:empty?'EMPTY_VERIFIED':'PARTIAL_OR_UNVERIFIED',snapshotDigest:crypto.createHash('sha256').update(JSON.stringify(stable({...snapshot,menus:sort(menus,'richMenuId'),aliases:sort(aliases,'richMenuAliasId')}))).digest('hex'),featureFlags:'NOT_OBSERVED',images:'NOT_OBSERVED',registrationAllowed:false};
}
// A48 inspection is a separate owner-scoped read-only operation. The full
// V16/V17 pair and all 73 legacy definitions/default must be present. Unknown,
// extra, partial or inconsistent inventory never authorizes a registration.
async function classifyA48(snapshot,generated){
 const {menus,aliases,defaultId}=snapshot;
 const fullProof=await classify(snapshot,generated);
 const cfg={environment:'production',full:target.fullLiffId,profilePublic:true,gachaPublic:true};
 const {inspectV4}=await import('../d1-staging/app-native/rich-menu-v4-publication.mjs');
 const {inspectA48}=await import('../d1-staging/app-native/rich-menu-a48-publication.mjs');
 const v4=inspectV4({...cfg,menus,aliases}),a48=inspectA48({...cfg,menus,aliases});
 const legacy=await classify({...snapshot,menus:menus.filter(m=>!v4.known.has(m.richMenuId)&&!a48.known.has(m.richMenuId)),aliases:aliases.filter(a=>!v4.known.has(a.richMenuId)&&!a48.known.has(a.richMenuId))},generated);
 const n18=menus.filter(m=>m.name.startsWith('ZS-D1-PRD-v18-')).length,n19=menus.filter(m=>m.name.startsWith('ZS-D1-PRD-v19-')).length;
 const a18=aliases.filter(a=>a.richMenuAliasId.startsWith('zs-prd-v18-')).length,a19=aliases.filter(a=>a.richMenuAliasId.startsWith('zs-prd-v19-')).length;
 const empty=legacy.state==='EMPTY_VERIFIED'&&legacy.totalMenus===73&&legacy.totalAliases===73&&v4.pairReady&&v4.known.size===48&&a48.known.size===0&&[n18,n19,a18,a19].every(n=>n===0)&&menus.length===121&&aliases.length===121&&defaultId!==null;
 return {state:empty?'A48_EMPTY_VERIFIED':'PARTIAL_OR_UNVERIFIED',legacyDefinitionsMatched:legacy.legacyDefinitionsMatched,defaultVerified:legacy.defaultVerified,priorV4PairReady:v4.pairReady,priorV4Menus:v4.known.size,v18Menus:n18,v19Menus:n19,v18Aliases:a18,v19Aliases:a19,totalMenus:menus.length,totalAliases:aliases.length,snapshotDigest:fullProof.snapshotDigest,featureFlags:'NOT_OBSERVED',images:'NOT_OBSERVED',registrationAllowed:false};
}
async function inspect({secret,assertScope,fetcher,generated,mode=V4}){
 need(mode===V4||mode===A48);
 need(/^[a-f0-9]{32}$/i.test(secret||'')&&typeof assertScope==='function'&&typeof fetcher==='function');
 const {issueMessagingToken}=await import('../d1-staging/app-native/line-messaging.mjs');
 let tokenIssues=0,reads=0,token=null,terminal=false;const seen=new Set();
 const paths=['/info','/channel/webhook/endpoint','/richmenu/list','/richmenu/alias/list','/user/all/richmenu'];
 const send=async(u,o)=>{
  try{
   need(!terminal&&await assertScope()===true&&o?.redirect==='manual');
   const tokenCall=u==='https://api.line.me/oauth2/v3/token';
   if(tokenCall)need(++tokenIssues===1&&o.method==='POST'&&o.body===new URLSearchParams({grant_type:'client_credentials',client_id:target.messagingChannelId,client_secret:secret}).toString());
   else{need(tokenIssues===1&&token&&o.method==='GET'&&o.body===undefined&&o.headers?.authorization==='Bearer '+token&&paths.some(p=>u==='https://api.line.me/v2/bot'+p)&&!seen.has(u)&&++reads<=5);seen.add(u);}
   const r=await fetcher(u,o);need(r?.redirected===false&&r.headers?.get('retry-after')===null&&(r.status===200&&r.ok===true||u.endsWith('/user/all/richmenu')&&r.status===404));return r;
  }catch{terminal=true;fail()}
 };
 token=await issueMessagingToken(target.messagingChannelId,secret,send);
 const get=async p=>{const r=await send('https://api.line.me/v2/bot'+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(8000)});return r.status===404?null:r.json();};
 const bot=await get('/info');need(bot?.basicId===target.legacyLine.botBasicId&&/^U[a-f0-9]{32}$/i.test(bot.userId||''));
 const webhook=await get('/channel/webhook/endpoint');need(webhook?.active===true&&webhook.endpoint===target.origin+'/d1-app/v1/line/webhook');
 const menus=(await get('/richmenu/list'))?.richmenus,aliases=(await get('/richmenu/alias/list'))?.aliases,d=await get('/user/all/richmenu');
 need(d===null||id(d.richMenuId));need(await assertScope()===true&&reads===5&&tokenIssues===1);
 const result=await (mode===A48?classifyA48:classify)({bot:{userId:bot.userId,basicId:bot.basicId},webhook,menus,aliases,defaultId:d?.richMenuId??null},generated);
 return {...result,tokenIssues,lineReads:reads,lineWrites:0,cloudflareCalls:0,d1Queries:0,retryAllowed:false};
}
async function main(){
 const args=process.argv.slice(2);need(args.length===0||args.length===1&&args[0]==='--a48');const mode=args.length?A48:V4;
 const env=process.env,event=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8')),s=scope(env,event,mode);
 need(/^\S{20,500}$/.test(env.GITHUB_TOKEN||'')&&!Object.keys(env).some(k=>/^ZS_APP_PROD_(ACCOUNT_ID|BOOTSTRAP_TOKEN|ZONE_READ_TOKEN|ANALYTICS_TOKEN|KEY_SEED|LINE_LOGIN_CHANNEL_SECRET|GAS_CLASPRC_JSON|OWNER_LINE_USER_ID)$/.test(k)));
 const git=args=>cp.execFileSync('git',args,{encoding:'utf8',timeout:15000,stdio:['ignore','pipe','ignore']}).trim();
 need(git(['rev-parse','HEAD'])===s.revision&&git(['status','--porcelain','--untracked-files=no'])==='');
 const get=async p=>{const r=await fetch('https://api.github.com/repos/'+REPO+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});need(r.ok&&r.status===200&&!r.redirected&&r.headers.get('retry-after')===null&&r.headers.get('x-ratelimit-remaining')!=='0');return r.json()};
 const c=await get('/issues/comments/'+s.permit),aId=JSON.parse(c.body).approvalRecord;need(num(aId)&&aId!==s.permit);
 const a=await get('/issues/comments/'+aId),r=await get('/actions/runs/'+s.run),until=verifyPermit(s,c,a,r,Date.now(),mode);
 need(git(['ls-remote','origin','refs/heads/main'])===s.revision+'\trefs/heads/main');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-prd-v4-'));
 try{
  const generated=await loadGeneratedMenus(path.resolve(__dirname,'..'),dir,s.revision);
  const local=()=>Date.now()<until;
  const result=await inspect({secret:env.ZS_APP_PROD_MESSAGING_SECRET,assertScope:local,fetcher:fetch,generated,mode});
  need(git(['ls-remote','origin','refs/heads/main'])===s.revision+'\trefs/heads/main'&&local());verifyPermit(s,await get('/issues/comments/'+s.permit),await get('/issues/comments/'+aId),await get('/actions/runs/'+s.run),Date.now(),mode);
  console.log((mode===A48?'PRODUCTION_A48_INSPECTION_RESULT ':'PRODUCTION_V4_INSPECTION_RESULT ')+JSON.stringify(result));
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
module.exports={scope,verifyPermit,classify,inspect,KIND,WORKFLOW,classifyA48,A48};
if(require.main===module)main().catch(()=>{console.error('PRODUCTION_V4_INSPECT_NO_GO; no LINE menu writes; do not retry this permit');process.exitCode=1});
