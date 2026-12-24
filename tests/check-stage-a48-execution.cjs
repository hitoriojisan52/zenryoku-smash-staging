'use strict';
const assert=require('node:assert/strict'),{scope,verifyPermit,bridgeHealth,execute,WORKFLOW,KIND}=require('../scripts/app-native-stage-a48-execution.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',oid=357278270,rid=1459765623,revision='a'.repeat(40);
const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(rid),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'register',GITHUB_ACTOR:owner,GITHUB_ACTOR_ID:String(oid),GITHUB_WORKFLOW_REF:repo+'/'+WORKFLOW+'@refs/heads/main',GITHUB_SHA:revision,GITHUB_WORKFLOW_SHA:revision,GITHUB_RUN_ID:'100',GITHUB_RUN_NUMBER:'1'};
const event={repository:{id:rid,full_name:repo},sender:{id:oid,login:owner},ref:'main',inputs:{expected_sha:revision,permit_record:'200'}};
const s=scope(env,event);
for(const x of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_JOB:'offline'},{GITHUB_ACTOR_ID:'1'},{GITHUB_EVENT_NAME:'push'},{GITHUB_WORKFLOW_SHA:'b'.repeat(40)},{GITHUB_REF:'refs/heads/branch'}])assert.throws(()=>scope({...env,...x},event));
for(const x of [{sender:{id:1,login:owner}},{inputs:{...event.inputs,expected_sha:'b'.repeat(40)}}])assert.throws(()=>scope(env,{...event,...x}));
const p={kind:KIND,revision,runNumber:1,workflow:WORKFLOW,scope:'stage-only-add-24-menus-24-aliases-no-activation',validUntil:'2026-12-24T08:20:00.000Z'};
const comment={id:200,issue_url:'https://api.github.com/repos/'+repo+'/issues/1249',author_association:'OWNER',user:{id:oid,login:owner,type:'User'},created_at:'2026-12-24T07:50:00Z',updated_at:'2026-12-24T07:50:00Z',body:JSON.stringify(p)};
const run={id:100,run_number:1,head_sha:revision,head_branch:'main',event:'workflow_dispatch',run_attempt:1,status:'in_progress',conclusion:null,path:WORKFLOW,actor:{id:oid},triggering_actor:{id:oid},repository:{id:rid},head_repository:{id:rid},created_at:'2026-12-24T07:51:00Z'};
const now=Date.parse('2026-12-24T07:55:00Z');assert.equal(verifyPermit(s,comment,run,now),Date.parse(p.validUntil));
for(const x of [{updated_at:'2026-12-24T07:51:00Z'},{user:{id:1,login:owner,type:'User'}},{issue_url:'https://api.github.com/repos/'+repo+'/issues/1221'},{body:JSON.stringify({...p,runNumber:2})},{body:JSON.stringify({...p,scope:'production'})},{body:JSON.stringify({...p,validUntil:'2026-12-24T09:00:00.000Z'})}])assert.throws(()=>verifyPermit(s,{...comment,...x},run,now));
for(const x of [{run_attempt:2},{actor:{id:1}},{triggering_actor:{id:1}},{head_sha:'b'.repeat(40)},{created_at:'2026-12-24T07:49:00Z'},{run_number:2}])assert.throws(()=>verifyPermit(s,comment,{...run,...x},now));
assert.throws(()=>verifyPermit(s,comment,run,Date.parse(p.validUntil)));
const health={ok:true,service:'business-stage-schedule',d1:true,businessEnabled:false,scheduleEnabled:true,stageA48Bridge:'inactive'};assert(bridgeHealth(health));
for(const x of [{stageA48Bridge:undefined},{stageA48Bridge:'active'},{service:'production-normal-candidate'},{businessEnabled:true},{scheduleEnabled:false}])assert(!bridgeHealth({...health,...x}));
const d=require('../scripts/app-native-business-stage.cjs'),m=require('../scripts/app-native-messaging-deploy.cjs'),entry=require('../scripts/tournament-entry-deployment-witness.cjs'),old=require('../scripts/app-native-stage-v4-register.cjs');
const stageEnv={...env,ZS_APP_STAGE_ACCOUNT_ID:'a'.repeat(32),ZS_APP_STAGE_ORIGIN:'https://zenryoku-smash-app-native-business-stage.fixture.workers.dev',ZS_APP_STAGE_LINE_CHANNEL_ID:'2012771887',ZS_APP_STAGE_MESSAGING_CHANNEL_ID:'2012782629',ZS_APP_STAGE_READY:'true',ZS_APP_STAGE_WORKER_TOKEN:'w'.repeat(40),ZS_APP_STAGE_LINE_SECRET:'b'.repeat(32),ZS_APP_STAGE_MESSAGING_SECRET:'c'.repeat(32)};
const c=old.stageConfig(stageEnv),bot='U'+'a'.repeat(32),full='2012771887-50YzlwL5',tall='2012771887-Abcdefghi',plain=(name,text='true')=>({name,type:'plain_text',text});
const surface={cron:[d.CRON,d.NOTIFICATION_VALIDATION_CRON,d.ENTRY_STAGE_MENU_CRON],settings:{bindings:[plain('APP_NATIVE_LIFF_ID',full),plain('APP_NATIVE_LIFF_ENABLED'),plain('ZS_APP_STAGE_MEMBER_ENABLED'),plain('APP_NATIVE_PARTICIPANT_TALL_LIFF_ID',tall),...m.bindings(c,bot),...d.scheduleBindings(),...d.guestBindings(),...d.receiptBindings({...c,seed:'a'.repeat(43)},'https://script.google.com/macros/s/'+'A'.repeat(50)+'/exec'),...d.longBindings(),...d.developerBindings(),...d.pinBindings(),...d.masterBindings(),...d.notificationBindings(),...d.notificationApplicationBindings(),...d.notificationFollowBindings(),...d.tournamentBindings(),...d.smashReadBindings(),...d.smashStoreBindings(),...d.smashExtraBindings(),...d.smashMutationBindings(),...d.smashManagedBindings(),...d.smashMemberPublicBindings(),...entry.entryCoreBindings(),...entry.entryStageMenuBindings()]}};
const uuid=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0');
async function test(){
 // Verify full entry wrapper refuses unproven bridge, quota denial, scope and
 // changed active version before the registration runner can issue LINE calls.
 for(const mode of ['bridge','quota','scope','rate']){
  let line=0,cf=0;
  const fetcher=async(u,o)=>{
   if(u.startsWith('https://api.line.me')){line++;throw Error('forbidden before gate');}
   if(u===c.origin+'/d1-app/v1/health')return Response.json({...health,stageA48Bridge:undefined});
   cf++;
   if(mode==='rate')return new Response('',{status:429});
   const result=u.endsWith('/deployments')?{deployments:[{id:uuid(1),versions:[{percentage:100,version_id:uuid(2)}]}]}:u.endsWith('/settings')?surface.settings:u.endsWith('/secrets')?[]:u.endsWith('/schedules')?{schedules:surface.cron.map(cron=>({cron}))}:u.endsWith('/subdomain')?{enabled:true}:u.endsWith('/workers/scripts')?[{id:d.NAME,routes:[]}]:[];
   return Response.json({success:true,result});
  };
  await assert.rejects(()=>execute({env:stageEnv,authorize:()=>mode!=='scope',fetcher,quota:()=>{if(mode==='quota')throw Error('quota')}}));
  assert.equal(line,0);
  if(mode==='quota'||mode==='scope')assert.equal(cf,0);
 }
 const api=await import('../d1-staging/app-native/rich-menu.mjs'),{v4Catalog}=await import('../d1-staging/app-native/rich-menu-v4.mjs');
 const menus=[],aliases=[],images=new Map();let n=0,posts=0,tokenIssues=0,healthReads=0,quotaReads=0;
 const id=k=>'richmenu-'+k.toString(16).padStart(32,'0');
 const add=(d,a)=>{const richMenuId=id(++n);menus.push({...d,richMenuId});if(a)aliases.push({richMenuId,richMenuAliasId:a});};
 for(const def of Object.values(api.menuDefinitions()))add(def);add(api.registrationSkyDefinition(),api.registrationSkyAlias);
 for(const v of [10,11,12,14,15])for(const [k,def] of Object.entries(api.tabbedDefinitions(full,tall,v)))add(def,api.tabAlias(k,v));
 for(const tournament of [false,true]){const cat=v4Catalog({environment:'stage',full,tournament,profilePublic:true,gachaPublic:true});for(const [k,def] of Object.entries(cat.definitions))add(def,cat.aliases[k]);}
 const oldMenus=structuredClone(menus),oldAliases=structuredClone(aliases);
 const png=require('node:child_process').execFileSync(process.env.ZS_NR_ART_PYTHON,['-I','-c','from PIL import Image;import sys;Image.new("RGB",(1200,810),(25,0,0)).save(sys.stdout.buffer,format="PNG")']);
 const fetcher=async(u,o)=>{
  if(u===c.origin+'/d1-app/v1/health'){healthReads++;return Response.json(health);}
  if(u.startsWith('https://api.cloudflare.com/')){assert.equal(o.method,'GET');const result=u.endsWith('/deployments')?{deployments:[{id:uuid(1),versions:[{percentage:100,version_id:uuid(2)}]}]}:u.endsWith('/settings')?surface.settings:u.endsWith('/secrets')?[]:u.endsWith('/schedules')?{schedules:surface.cron.map(cron=>({cron}))}:u.endsWith('/subdomain')?{enabled:true}:u.endsWith('/workers/scripts')?[{id:d.NAME,routes:[]}]:[];return Response.json({success:true,result});}
  const path=new URL(u).pathname;
  if(path==='/oauth2/v3/token'){tokenIssues++;return Response.json({access_token:'t'.repeat(60),token_type:'Bearer',expires_in:900});}
  if(path==='/v2/bot/info')return Response.json({userId:bot,basicId:'@stage-fixture',displayName:m.BOT_NAME});
  if(path==='/v2/bot/channel/webhook/endpoint')return Response.json({endpoint:c.origin+m.PATH,active:true});
  if(path==='/v2/bot/richmenu/list')return Response.json({richmenus:menus});
  if(path==='/v2/bot/richmenu/alias/list')return Response.json({aliases});
  if(path==='/v2/bot/user/all/richmenu')return new Response('',{status:404});
  if(o.method==='POST')posts++;
  if(path==='/v2/bot/richmenu'&&o.method==='POST'){const richMenuId=id(++n);menus.push({...JSON.parse(o.body),richMenuId});return Response.json({richMenuId});}
  if(path==='/v2/bot/richmenu/alias'&&o.method==='POST'){aliases.push(JSON.parse(o.body));return Response.json({});}
  const match=/^\/v2\/bot\/richmenu\/(richmenu-[a-f0-9]{32})\/content$/.exec(path);
  if(match&&o.method==='POST'){images.set(match[1],Buffer.from(o.body));return Response.json({});}
  if(match&&o.method==='GET')return new Response(images.get(match[1]),{headers:{'content-type':'image/png'}});
  throw Error('unexpected '+path);
 };
 const r=await execute({env:stageEnv,authorize:()=>true,fetcher,quota:()=>{quotaReads++},render:()=>png});
 assert.equal(posts,72);assert.equal(tokenIssues,1);assert.equal(healthReads,4);assert.equal(quotaReads,1);assert.equal(r.lineCalls,132);assert.equal(r.created,24);assert.equal(r.dbWrites,0);assert.equal(r.publicationAllowed,false);
 assert.deepEqual(menus.slice(0,oldMenus.length),oldMenus);assert.deepEqual(aliases.slice(0,oldAliases.length),oldAliases);
 console.log('PASS A48 protected execution: owner exact main, fresh single run, quota/rate/bridge refusal; complete mock entrypoint 24 images, 72 catalog posts, no assignment or Worker/data writes');
}
module.exports=test;if(require.main===module)test().catch(e=>{console.error(e);process.exitCode=1;});
