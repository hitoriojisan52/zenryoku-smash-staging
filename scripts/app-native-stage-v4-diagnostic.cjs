'use strict';
// One fixed, separately approved stage read-only diagnostic. No LINE menu
// writes, assignment, or recovery authority. Partial/unknown never authorizes retry.
const {verifyPrior}=require('./app-native-stage-v4-register.cjs');
const validId=x=>typeof x==='string'&&/^richmenu-[a-f0-9]{32}$/.test(x);
const fail=()=>{throw Error('V4_DIAGNOSTIC_INVENTORY_INVALID')};
const recordVersion=x=>/^ZS-D1-STAGE-v(16|17)-/.exec(x)?.[1]||null;
const aliasVersion=x=>/^zs-v(16|17)-/.exec(x)?.[1]||null;
async function classifyInventory({menus,aliases,defaultId,flags},token,tall){
 if(!Array.isArray(menus)||!Array.isArray(aliases)||menus.length>1000||aliases.length>1000||menus.some(x=>!validId(x?.richMenuId)||typeof x.name!=='string')||aliases.some(x=>!validId(x?.richMenuId)||typeof x.richMenuAliasId!=='string')||new Set(menus.map(x=>x.richMenuId)).size!==menus.length||new Set(aliases.map(x=>x.richMenuAliasId)).size!==aliases.length||defaultId!==null&&!validId(defaultId))fail();
 const newMenus=menus.filter(x=>recordVersion(x.name)),newAliases=aliases.filter(x=>aliasVersion(x.richMenuAliasId)),newIds=new Set(newMenus.map(x=>x.richMenuId));
 const oldMenus=menus.filter(x=>!newIds.has(x.richMenuId)),oldAliases=aliases.filter(x=>!aliasVersion(x.richMenuAliasId));
 const counts={v16Menus:newMenus.filter(x=>recordVersion(x.name)==='16').length,v17Menus:newMenus.filter(x=>recordVersion(x.name)==='17').length,v16Aliases:newAliases.filter(x=>aliasVersion(x.richMenuAliasId)==='16').length,v17Aliases:newAliases.filter(x=>aliasVersion(x.richMenuAliasId)==='17').length};
 let legacyVerified=false,newDefinitionsVerified=false,pairReady=false;
 try{legacyVerified=await verifyPrior({menus:oldMenus,aliases:oldAliases,defaultId},token,tall);}catch{}
 try{
  const {inspectV4}=await import('../d1-staging/app-native/rich-menu-v4-publication.mjs');
  const result=inspectV4({environment:'stage',full:'2012771887-50YzlwL5',profilePublic:flags?.profilePublic??false,gachaPublic:flags?.gachaPublic??false,menus,aliases});
  newDefinitionsVerified=result.known.size===newMenus.length;
  pairReady=!!flags&&result.pairReady&&newMenus.length===48&&newAliases.length===48;
 }catch{}
 const foreignAliasCount=oldAliases.filter(x=>newIds.has(x.richMenuId)).length;
 const state=(!newMenus.length&&!newAliases.length&&legacyVerified&&newDefinitionsVerified&&defaultId===null)?'EMPTY':pairReady&&legacyVerified&&newDefinitionsVerified&&!foreignAliasCount&&defaultId===null?'COMPLETE_DEFINITIONS_AND_ALIASES':'PARTIAL_OR_UNVERIFIED';
 return {...counts,legacyVerified,newDefinitionsVerified,pairReady,foreignAliasCount,defaultUnchanged:defaultId===null,state,imageVerification:'NOT_PERFORMED',mutationAllowed:false,retryAllowed:false};
}

const fs=require('node:fs'),cp=require('node:child_process');
const stage=require('./app-native-business-stage.cjs'),messaging=require('./app-native-messaging-deploy.cjs'),register=require('./app-native-stage-v4-register.cjs');
const REPO='hitoriojisan52/zenryoku-smash-staging',PARENT='cf3117ab3d628c49554fab31f6ee50b04693d6a1';
const SUBJECT='approved-1221-stage-v4-diagnostic-20261223: #1221 read only';
const failScope=()=>{throw Error('V4_DIAGNOSTIC_SCOPE_NO_GO')};
function authorize(env,event,commit,now=new Date()){
 if(env.GITHUB_REPOSITORY!==REPO||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_WORKFLOW_REF!==REPO+'/'+register.WORKFLOW+'@refs/heads/main'||! /^[a-f0-9]{40}$/.test(env.GITHUB_SHA||'')||!/^\d+$/.test(env.GITHUB_RUN_ID||'')||event?.before!==PARENT||event?.after!==env.GITHUB_SHA||event?.head_commit?.id!==env.GITHUB_SHA||event?.ref!=='refs/heads/main'||event?.sender?.id!==357278270||event?.repository?.full_name!==REPO||event?.head_commit?.message?.split('\n')[0]!==SUBJECT||now.toISOString().slice(0,10)!=='2026-12-23')failScope();
 const i=commit.indexOf('\n\n');if(i<0||commit.slice(0,i).split('\n').filter(x=>x.startsWith('parent ')).join('\n')!=='parent '+PARENT||commit.slice(i+2).split('\n')[0]!==SUBJECT)failScope();
 return true;
}
function verifyFailedRun(run,jobs){
 if(run?.id!==51284600096||run.head_sha!==PARENT||run.run_attempt!==1||run.head_branch!=='main'||run.event!=='push'||run.path!==register.WORKFLOW||run.workflow_id!==register.WORKFLOW_ID||run.repository?.full_name!==REPO||run.status!=='completed'||run.conclusion!=='failure'||!Array.isArray(jobs?.jobs)||jobs.total_count!==jobs.jobs.length)failScope();
 const get=n=>jobs.jobs.filter(j=>j.name===n);
 const reg=get('stage-v4-registration-only'),off=get('offline-safety'),ordinary=get('manual-new-business-stage-only');
 if(reg.length!==1||reg[0].id!==158421769852||reg[0].conclusion!=='failure'||off.length!==1||off[0].id!==158420317333||off[0].conclusion!=='success'||ordinary.length!==1||ordinary[0].conclusion!=='skipped')failScope();
}
function readOnlyTransport(c,fetcher){
 let tokenRequests=0,reads=0,terminal=false;const observed=new Set();
 const paths=new Set(['/v2/bot/info','/v2/bot/channel/webhook/endpoint','/v2/bot/richmenu/list','/v2/bot/richmenu/alias/list','/v2/bot/user/all/richmenu']);
 return {stats:()=>({tokenRequests,reads}),fetch:async(u,o)=>{
  try{
   if(terminal||typeof u!=='string'||o?.redirect!=='manual')failScope();
   const url=new URL(u);if(url.origin!=='https://api.line.me'||url.search||url.hash||url.username||url.password)failScope();
   if(url.pathname==='/oauth2/v3/token'){
    if(o.method!=='POST'||++tokenRequests!==1||o.headers?.['content-type']!=='application/x-www-form-urlencoded'||typeof o.body!=='string')failScope();
    const params=new URLSearchParams(o.body);
    if([...params].length!==3||params.get('grant_type')!=='client_credentials'||params.get('client_id')!==c.messaging.channel||params.get('client_secret')!==c.messaging.secret)failScope();
   }else{
    if(tokenRequests!==1||o.method!=='GET'||!paths.has(url.pathname)||observed.has(url.pathname)||++reads>5||o.body!==undefined)failScope();
    observed.add(url.pathname);
   }
   const response=await fetcher(u,o);if(!response||response.redirected||response.headers?.get('retry-after')!==null||response.status===429)failScope();
   if(!response.ok&&!(url.pathname==='/v2/bot/user/all/richmenu'&&response.status===404))failScope();
   return response;
  }catch(e){terminal=true;throw e;}
 }};
}
function stageIdentity(c,surface){
 const b=surface?.settings?.bindings;if(!Array.isArray(b))failScope();
 const plain=k=>{const f=b.filter(x=>x.name===k);if(f.length!==1||f[0].type!=='plain_text'||typeof f[0].text!=='string')failScope();return f[0].text;};
 const tall=plain('APP_NATIVE_PARTICIPANT_TALL_LIFF_ID');
 if(plain('APP_NATIVE_LIFF_ID')!=='2012771887-50YzlwL5'||plain('APP_NATIVE_LIFF_ENABLED')!=='true'||!/^2012771887-[A-Za-z0-9]{6,40}$/.test(tall)||tall==='2012771887-50YzlwL5')failScope();
 const bot=messaging.fromSurface(c,surface);if(!bot)failScope();
 return {bot,tall};
}
async function diagnose({env,assertMain,proveSurface,fetcher,log=console.log}){
 const c=register.stageConfig(env);
 log('V4_DIAGNOSTIC_PHASE SURFACE');
 const surface=await proveSurface(c),identity=stageIdentity(c,surface);
 let flags=null;try{flags=register.stageFlags(c,surface);}catch{}
 log('V4_DIAGNOSTIC_FEATURE_GATE '+JSON.stringify({verified:!!flags,profile:flags?.profilePublic??null,gacha:flags?.gachaPublic??null,memberPublic:flags?.memberPublic??null}));
 await assertMain();
 const transport=readOnlyTransport(c,fetcher);
 log('V4_DIAGNOSTIC_PHASE LINE_IDENTITY');
 const proof=await messaging.preflight(c,identity.bot,transport.fetch);
 if(proof.bot!==identity.bot||!proof.basicId||proof.basicId==='@983lkprz'||proof.prior?.active!==true||proof.prior.endpoint!==c.origin+messaging.PATH)failScope();
 const m=await import('../d1-staging/app-native/rich-menu.mjs'),get=p=>m.menuApi(proof.token,p,{fetcher:transport.fetch,missing:p==='/user/all/richmenu'});
 log('V4_DIAGNOSTIC_PHASE INVENTORY');
 const menus=(await get('/richmenu/list'))?.richmenus,aliases=(await get('/richmenu/alias/list'))?.aliases,def=await get('/user/all/richmenu');
 const result=await classifyInventory({menus,aliases,defaultId:def===null?null:def?.richMenuId,flags},proof.token,identity.tall);
 await assertMain();const stats=transport.stats();if(stats.tokenRequests!==1||stats.reads!==5)failScope();
 return {...result,featureGateVerified:!!flags,identityVerified:true,tokenIssues:1,lineReads:5,menuWrites:0,cloudflareWrites:0,dbQueries:0,publicationAllowed:false};
}
async function main(){
 const env=process.env,event=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8')),git=args=>cp.execFileSync('git',args,{encoding:'utf8',timeout:15000,maxBuffer:65536}).trim();
 authorize(env,event,git(['cat-file','-p',env.GITHUB_SHA]));if(!/^\S{20,500}$/.test(env.GH_TOKEN||''))failScope();
 const get=async p=>{const r=await fetch('https://api.github.com/repos/'+REPO+'/actions/runs'+p,{headers:{authorization:'Bearer '+env.GH_TOKEN,accept:'application/vnd.github+json'},redirect:'manual',signal:AbortSignal.timeout(10000)});if(!r.ok||r.redirected||r.headers.get('link')||r.headers.get('retry-after'))failScope();return r.json();};
 register.verifyRun(env,await get('?head_sha='+env.GITHUB_SHA+'&event=push&per_page=100'));
 verifyFailedRun(await get('/51284600096'),await get('/51284600096/jobs?filter=latest&per_page=100'));
 const assertMain=async()=>{if(git(['ls-remote','origin','refs/heads/main'])!==env.GITHUB_SHA+'\trefs/heads/main'||new Date().toISOString().slice(0,10)!=='2026-12-23')failScope();};
 await assertMain();
 // Same special-operation quota policy; no D1 SQL.
 await require('./d1-quota-preflight.cjs').requireOrdinaryQuota({account:register.stageConfig(env).account,token:env.ZS_APP_STAGE_ANALYTICS_TOKEN,env});
 const result=await diagnose({env,assertMain,proveSurface:c=>stage.proveWorker(c,{fresh:false,allowCron:true}),fetcher:fetch});
 console.log('V4_DIAGNOSTIC_RESULT '+JSON.stringify(result));
}
module.exports={classifyInventory,authorize,verifyFailedRun,readOnlyTransport,stageIdentity,diagnose,SUBJECT,PARENT};
if(require.main===module)main().catch(e=>{const allowed=new Set(['V4_DIAGNOSTIC_SCOPE_NO_GO','V4_DIAGNOSTIC_INVENTORY_INVALID','ZS_APP_STAGE_NO_GO_WORKER_SURFACE_NOT_VERIFIED','ZS_APP_STAGE_NO_GO_MESSAGING_BOT_IDENTITY','ZS_APP_STAGE_NO_GO_MESSAGING_OTHER_ENDPOINT','ZS_APP_STAGE_NO_GO_MESSAGING_TOKEN','RICH_MENU_NO_GO']);console.error('V4_DIAGNOSTIC_STOP '+(allowed.has(e?.message)?e.message:'PROVIDER_OR_SAFETY_GATE'));process.exitCode=1;});
