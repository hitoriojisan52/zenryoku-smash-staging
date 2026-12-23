'use strict';
// #1221, separately owner-approved first-push registration ONLY. No Worker
// upload, database, user/default links, message send, or webhook writes.
// Existing stage protected environment and shared deployment lock are reused.
const fs=require('node:fs'),cp=require('node:child_process');
const {prepareOfflineV4Registration}=require('./app-native-rich-menu-v4-publication.cjs');
const messaging=require('./app-native-messaging-deploy.cjs');
const stage=require('./app-native-business-stage.cjs');
const {renderV4}=require('./app-native-rich-menu-v4.cjs');
const {renderV4Menu}=require('./app-native-rich-menu-deploy.cjs');
const REPO='hitoriojisan52/zenryoku-smash-staging',PARENT='3699889790bc60167357303c4da27e19c74dfef5';
const SUBJECT='approved-1221-stage-v4-registration-20261223: #1221 V16/V17 preparation only';
const WORKFLOW='.github/workflows/app-native-business-stage.yml',WORKFLOW_ID=428600337;
const full='2012771887-50YzlwL5';
const fail=()=>{throw Error('V4_STAGE_REGISTRATION_NO_GO')};
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const menuId=x=>typeof x==='string'&&/^richmenu-[a-f0-9]{32}$/.test(x);
const ordered=(a,k)=>a.slice().sort((x,y)=>x[k].localeCompare(y[k]));
function authorize(env,event,commit,now=new Date()){
 if(env.GITHUB_REPOSITORY!==REPO||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_WORKFLOW_REF!==REPO+'/'+WORKFLOW+'@refs/heads/main'||!sha(env.GITHUB_SHA)||!/^\d+$/.test(env.GITHUB_RUN_ID||'')||event?.before!==PARENT||event?.after!==env.GITHUB_SHA||event?.sender?.id!==357278270||event?.repository?.full_name!==REPO||event?.ref!=='refs/heads/main'||event?.head_commit?.id!==env.GITHUB_SHA||event?.head_commit?.message?.split('\n')[0]!==SUBJECT||now.toISOString().slice(0,10)!=='2026-12-23')fail();
 const i=commit.indexOf('\n\n');if(i<0||commit.slice(0,i).split('\n').filter(x=>x.startsWith('parent ')).join('\n')!=='parent '+PARENT||commit.slice(i+2).split('\n')[0]!==SUBJECT)fail();
 return true;
}
function verifyRun(env,v){
 if(!Array.isArray(v?.workflow_runs)||v.total_count!==v.workflow_runs.length||v.total_count>100)fail();
 const runs=v.workflow_runs.filter(r=>r.workflow_id===WORKFLOW_ID&&r.path===WORKFLOW);
 if(runs.length!==1)fail();
 const r=runs[0];if(String(r.id)!==env.GITHUB_RUN_ID||r.head_sha!==env.GITHUB_SHA||r.head_branch!=='main'||r.repository?.full_name!==REPO||r.event!=='push'||r.run_attempt!==1||r.status!=='in_progress'||r.conclusion!==null)fail();
}
function stageConfig(env){
 if(env.ZS_APP_STAGE_LINE_CHANNEL_ID!=='2012771887'||env.ZS_APP_STAGE_MESSAGING_CHANNEL_ID!=='2012782629'||env.ZS_APP_STAGE_READY!=='true'||!/^https:\/\/zenryoku-smash-app-native-business-stage\.[a-z0-9.-]+\.workers\.dev$/.test(env.ZS_APP_STAGE_ORIGIN||'')||! /^[a-f0-9]{32}$/i.test(env.ZS_APP_STAGE_ACCOUNT_ID||'')||!/^\S{20,500}$/.test(env.ZS_APP_STAGE_WORKER_TOKEN||'')||! /^[a-f0-9]{32}$/i.test(env.ZS_APP_STAGE_LINE_SECRET||''))fail();
 return {account:env.ZS_APP_STAGE_ACCOUNT_ID,workerToken:env.ZS_APP_STAGE_WORKER_TOKEN,origin:env.ZS_APP_STAGE_ORIGIN,channel:env.ZS_APP_STAGE_LINE_CHANNEL_ID,messaging:messaging.config(env,env.ZS_APP_STAGE_LINE_CHANNEL_ID,env.ZS_APP_STAGE_LINE_SECRET)};
}
function stageFlags(c,surface){
 const bindings=surface?.settings?.bindings;if(!Array.isArray(bindings))fail();
 const plain=k=>{const f=bindings.filter(x=>x.name===k);if(f.length!==1||f[0].type!=='plain_text'||typeof f[0].text!=='string')fail();return f[0].text;};
 if(plain('APP_NATIVE_LIFF_ID')!==full||plain('APP_NATIVE_LIFF_ENABLED')!=='true'||plain('ZS_APP_STAGE_MEMBER_ENABLED')!=='true'||plain('APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED')!=='true'||plain('APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED')!=='true'||!stage.entryMenuSteadyState(surface))fail();
 const tall=plain('APP_NATIVE_PARTICIPANT_TALL_LIFF_ID');if(!/^2012771887-[A-Za-z0-9]{6,40}$/.test(tall)||tall===full)fail();
 const bot=messaging.fromSurface(c,surface);if(!bot)fail();
 // Validate actual old business feature surface, not guesses from owner role.
 const memberPublic=stage.smashMemberPublicFromSurface(surface),profilePublic=stage.smashReadFromSurface(surface),gachaPublic=stage.smashStoreFromSurface(surface);
 if(gachaPublic&&!profilePublic||memberPublic&&(!profilePublic||!gachaPublic))fail();
 return {bot,tall,profilePublic,gachaPublic,memberPublic};
}
async function verifyPrior(snapshot,token,tall){
 const m=await import('../d1-staging/app-native/rich-menu.mjs');
 if(snapshot.defaultId!==null||snapshot.menus.length+48>1000||snapshot.aliases.length+48>1000||new Set(snapshot.menus.map(x=>x.richMenuId)).size!==snapshot.menus.length||new Set(snapshot.aliases.map(x=>x.richMenuAliasId)).size!==snapshot.aliases.length)fail();
 // Verify every existing definition using the old canonical discovery on the
 // already retrieved list (no extra provider call, no V4 partial recovery).
 const old=await m.discoverCatalog(token,async()=>Response.json({richmenus:snapshot.menus}),{exclusive:true,tallId:tall});
 if(old.ids.length!==snapshot.menus.length||!old.registrationSky||!snapshot.aliases.some(a=>a.richMenuAliasId===m.registrationSkyAlias&&a.richMenuId===old.registrationSky)||![10,11,12,14,15].every(v=>Object.keys(old['tabbedV'+v]).length===24&&m.tabbedAliasMatches(old['tabbedV'+v],snapshot.aliases,v)))fail();
 if(snapshot.aliases.some(a=>/^zs-v(?:16|17)-/.test(a.richMenuAliasId)))fail();
 return true;
}
async function registerPair({env,assertMain,proveSurface,preflight,fetcher,render=renderV4Menu,log=console.log,recoverOne=false,diagnoseImage=false,strictPixels=false}){
 if(strictPixels===true&&(!recoverOne||!diagnoseImage))fail();
 log('V4_STAGE_PHASE SURFACE');
 const c=stageConfig(env),surface=await proveSurface(c),flags=stageFlags(c,surface);
 log('V4_STAGE_PHASE IDENTITY');
 await assertMain();
 const proof=await preflight(c,flags.bot);
 if(proof.bot!==flags.bot||!proof.basicId||proof.basicId==='@983lkprz'||proof.prior?.active!==true||proof.prior.endpoint!==c.origin+messaging.PATH)fail();
 const m=await import('../d1-staging/app-native/rich-menu.mjs'),token=proof.token;
 const bot={userId:proof.bot,basicId:proof.basicId},webhook=proof.prior;
 const limitedRead=async(u,o)=>{if(!['https://api.line.me/v2/bot/richmenu/list','https://api.line.me/v2/bot/richmenu/alias/list','https://api.line.me/v2/bot/user/all/richmenu'].includes(u)||o.method!=='GET')fail();const r=await fetcher(u,o);if(r.headers.get('retry-after')!==null||r.status===429)fail();return r;};
 const get=p=>m.menuApi(token,p,{fetcher:limitedRead,missing:p==='/user/all/richmenu'});
 const menus=(await get('/richmenu/list'))?.richmenus,aliases=(await get('/richmenu/alias/list'))?.aliases,def=await get('/user/all/richmenu');
 if(!Array.isArray(menus)||!Array.isArray(aliases)||menus.some(x=>!menuId(x.richMenuId)||typeof x.name!=='string')||aliases.some(x=>!menuId(x.richMenuId)||typeof x.richMenuAliasId!=='string')||def!==null)fail();
 log('V4_STAGE_PHASE LEGACY_CHECK');
 let snapshot={bot,webhook,menus:ordered(menus,'richMenuId'),aliases:ordered(aliases,'richMenuAliasId'),defaultId:null};
 if(recoverOne){
  // Match the single partial state proven by run51292639789, and exact
  // feature variant as observed then. Do not permit any other partial state.
  if(!flags.profilePublic||!flags.gachaPublic||!flags.memberPublic)fail();
  const {classifyInventory}=require('./app-native-stage-v4-diagnostic.cjs');
  const observed=await classifyInventory({...snapshot,flags},token,flags.tall);
  if(observed.v16Menus!==1||observed.v17Menus!==0||observed.v16Aliases!==0||observed.v17Aliases!==0||!observed.legacyVerified||!observed.newDefinitionsVerified||observed.foreignAliasCount!==0||!observed.defaultUnchanged||observed.state!=='PARTIAL_OR_UNVERIFIED')fail();
 }else await verifyPrior(snapshot,token,flags.tall);
 log('V4_STAGE_PHASE LEGACY_VERIFIED');
 // Canonical rendered HTML is a cache key, so identical visible layouts are
 // rendered once, but each exact intended menu still gets independent bytes.
 const cache=new Map(),image=async tiles=>{const key=renderV4(tiles);if(!cache.has(key))cache.set(key,await render(tiles));return cache.get(key);};
 // Main/permission recheck at phase boundaries plus a cached bound in each
 // provider call. Never poll GitHub once per LINE request.
 let checked=0;
 const guard=async()=>{if(Date.now()-checked>=30000){await assertMain();checked=Date.now();}return true;};
 // Render both versions completely before the first provider write.
 if(recoverOne){
  const {v4Catalog}=await import('../d1-staging/app-native/rich-menu-v4.mjs');
  const {checkPng}=require('./app-native-rich-menu-deploy.cjs');
  log('V4_STAGE_PHASE PAIR_RENDER_START');
  const verifiedImages=new Set();
  for(const tournament of [false,true])for(const tiles of Object.values(v4Catalog({environment:'stage',full,tournament,profilePublic:flags.profilePublic,gachaPublic:flags.gachaPublic}).tiles)){
   const bytes=await image(tiles);checkPng(bytes);
   if(strictPixels){const digest=require('node:crypto').createHash('sha256').update(bytes).digest('hex');if(!verifiedImages.has(digest)){if(require('./app-native-stage-v4-strict-pixels.cjs').exactPixels(bytes,bytes)!=='MATCH')fail();verifiedImages.add(digest);}}
  }
  log('V4_STAGE_PHASE PAIR_RENDER_VERIFIED');
  if(JSON.stringify(stageFlags(c,await proveSurface(c)))!==JSON.stringify(flags))fail();
 }
 const results=[];
 for(const tournament of [false,true]){
  if(tournament&&JSON.stringify(stageFlags(c,await proveSurface(c)))!==JSON.stringify(flags))fail();
  await assertMain();checked=Date.now();
  const r=await prepareOfflineV4Registration({environment:'stage',full,tournament,profilePublic:flags.profilePublic,gachaPublic:flags.gachaPublic,token,fetcher,approvedSnapshot:snapshot,renderMenu:image,assertScope:guard,recoverOne:recoverOne&&!tournament,strictPixels,imageDiagnostic:recoverOne&&!tournament&&diagnoseImage?(f=>log('V4_RECOVERY_IMAGE_DIAGNOSTIC '+JSON.stringify(f))):undefined,reportPhase:p=>log('V4_STAGE_PHASE '+p),acceptVerifiedSnapshot:s=>{snapshot=s;}});
  if(r.created!==(recoverOne&&!tournament?23:24)||r.posts!==(recoverOne&&!tournament?70+r.recoveredImageUploaded:72)||r.reused!==(recoverOne&&!tournament?1:0)||r.linked!==0||r.publicationAllowed!==false)fail();
  results.push(r);log('V4_STAGE_BATCH_VERIFIED '+JSON.stringify(r));
 }
 await assertMain();
 if(JSON.stringify(stageFlags(c,await proveSurface(c)))!==JSON.stringify(flags))fail();
 return {catalogs:results.map(r=>r.version),created:results.reduce((n,r)=>n+r.created,0),reused:results.reduce((n,r)=>n+r.reused,0),posts:results.reduce((n,r)=>n+r.posts,0),linked:0,defaultChanged:false,webhookChanged:false,publicationAllowed:false};
}
async function main(){
 const env=process.env,event=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8'));
 const git=args=>cp.execFileSync('git',args,{encoding:'utf8',timeout:15000,maxBuffer:65536}).trim();
 authorize(env,event,git(['cat-file','-p',env.GITHUB_SHA]));
 if(!/^\S{20,500}$/.test(env.GH_TOKEN||''))fail();
 const runs=await fetch('https://api.github.com/repos/'+REPO+'/actions/runs?head_sha='+env.GITHUB_SHA+'&event=push&per_page=100',{headers:{authorization:'Bearer '+env.GH_TOKEN,accept:'application/vnd.github+json'},redirect:'manual',signal:AbortSignal.timeout(10000)});
 if(!runs.ok||runs.redirected||runs.headers.get('link')||runs.headers.get('retry-after'))fail();
 verifyRun(env,await runs.json());
 const assertMain=async()=>{if(git(['ls-remote','origin','refs/heads/main'])!==env.GITHUB_SHA+'\trefs/heads/main'||new Date().toISOString().slice(0,10)!=='2026-12-23')fail();};
 await assertMain();
 // Reuse existing special-scope 70% gate even though this path never queries D1.
 await require('./d1-quota-preflight.cjs').requireOrdinaryQuota({account:stageConfig(env).account,token:env.ZS_APP_STAGE_ANALYTICS_TOKEN,env});
 const result=await registerPair({env,assertMain,proveSurface:c=>stage.proveWorker(c,{fresh:false,allowCron:true}),preflight:(c,bot)=>messaging.preflight(c,bot),fetcher:fetch});
 console.log('V4_STAGE_REGISTRATION_RESULT '+JSON.stringify(result));
}
module.exports={authorize,verifyRun,stageConfig,stageFlags,verifyPrior,registerPair,SUBJECT,PARENT,WORKFLOW,WORKFLOW_ID};
if(require.main===module)main().catch(e=>{const allowed=new Set(['V4_STAGE_REGISTRATION_NO_GO','V4_REGISTRATION_NO_GO','V4_RENDER_FONT','V4_RENDER_TIMEOUT','V4_RENDER_BINARY','V4_RENDER_EXIT','V4_RENDER_PNG_CONTRACT','PRODUCTION_MENU_TRANSPORT_NO_GO','RICH_MENU_NO_GO','ZS_APP_STAGE_NO_GO_WORKER_SURFACE_NOT_VERIFIED','ZS_APP_STAGE_NO_GO_MESSAGING_BOT_IDENTITY','ZS_APP_STAGE_NO_GO_MESSAGING_OTHER_ENDPOINT']);console.error('V4_STAGE_REGISTRATION_STOP '+(allowed.has(e?.message)?e.message:'PROVIDER_OR_SAFETY_GATE'));process.exitCode=1;});
