'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const {scope,verifyPermit,verifyInspection,readBindings,validateDeployment,createRuntimeRead,runRegistration,approvedScope,PINS,WORKFLOW,KIND,APPROVAL,required}=require('../scripts/app-native-production-a48-registration-execution.cjs');
const {classifyA48}=require('../scripts/app-native-production-v4-inspect.cjs');
const {loadGeneratedMenus}=require('../scripts/app-native-production-line-menu-execution.cjs');
const {renderA48}=require('../scripts/app-native-rich-menu-a48.cjs');
const {renderA48Menu,checkPng}=require('../scripts/app-native-rich-menu-deploy.cjs');
const {exactPixels}=require('../scripts/app-native-stage-v4-strict-pixels.cjs');
const rev='a'.repeat(40),repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',now=Date.parse('2026-12-24T01:00:00Z'),id=n=>'richmenu-'+n.toString(16).padStart(32,'0');
const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:'1459765623',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'register',GITHUB_ACTOR:owner,GITHUB_ACTOR_ID:'357278270',GITHUB_WORKFLOW_REF:repo+'/'+WORKFLOW+'@refs/heads/main',GITHUB_SHA:rev,GITHUB_WORKFLOW_SHA:rev,GITHUB_RUN_NUMBER:'1',GITHUB_RUN_ID:'2',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_FREE_CONFIRMED:'true'};
const event={repository:{id:1459765623,full_name:repo},sender:{id:357278270,login:owner},ref:'main',inputs:{expected_sha:rev,permit_record:'3'}},s=scope(env,event),actor={id:357278270,login:owner,type:'User'};
const c={id:3,issue_url:'https://api.github.com/repos/'+repo+'/issues/1249',author_association:'OWNER',user:actor,created_at:new Date(now-2000).toISOString(),updated_at:new Date(now-2000).toISOString(),body:JSON.stringify({kind:KIND,approvalRecord:4,...approvedScope(s),validUntil:new Date(now+60000).toISOString()})};
const a={...c,id:4,body:JSON.stringify({kind:APPROVAL,...approvedScope(s)})};
const run={id:2,run_number:1,head_sha:rev,head_branch:'main',event:'workflow_dispatch',run_attempt:1,status:'in_progress',conclusion:null,path:WORKFLOW,actor,triggering_actor:actor,repository:{id:1459765623},head_repository:{id:1459765623},created_at:new Date(now-1000).toISOString()};
const bot={userId:'U'+'a'.repeat(32),basicId:'@983lkprz'},webhook={active:true,endpoint:'https://zenryoku-smash-app-prd.zensuma.workers.dev/d1-app/v1/line/webhook'};
const flags={profilePublic:true,gachaPublic:true,memberPublic:true};
(async()=>{
 assert.equal(verifyPermit(s,c,a,run,now),now+60000);
 for(const change of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_JOB:'inspect'},{GITHUB_REF:'refs/heads/production'},{GITHUB_ACTOR_ID:'1'}])assert.throws(()=>scope({...env,...change},event));
 assert.throws(()=>verifyPermit(s,{...c,updated_at:new Date(now).toISOString()},a,run,now));
 assert.throws(()=>verifyPermit(s,c,a,{...run,run_number:2},now));
 assert.throws(()=>verifyPermit(s,c,a,run,now+60001));
 const old={...run,id:PINS.inspectionRun,workflow_id:466727567,run_number:2,head_sha:PINS.inspectionRevision,status:'completed',conclusion:'success',path:'.github/workflows/app-native-production-a48-inspect.yml',updated_at:new Date(now-10000).toISOString()};
 const jobs={total_count:2,jobs:[{id:PINS.inspectionJob,name:'inspect',status:'completed',conclusion:'success',run_id:PINS.inspectionRun,head_sha:PINS.inspectionRevision},{name:'offline',status:'completed',conclusion:'success',run_id:PINS.inspectionRun,head_sha:PINS.inspectionRevision}]};
 const evidence={...c,id:PINS.inspectionRecord,body:'A48_EMPTY_VERIFIED totalMenus121/totalAliases121 lineWrites0 '+PINS.snapshotDigest+' '+PINS.inspectionRun+' '+PINS.inspectionJob};
 verifyInspection(old,jobs,evidence);assert.throws(()=>verifyInspection({...old,conclusion:'failure'},jobs,evidence));assert.throws(()=>verifyInspection(old,{...jobs,total_count:3},evidence));assert.throws(()=>verifyInspection(old,jobs,{...evidence,body:'unverified'}));
 const bindings=[...Object.entries(required).map(([name,text])=>({name,type:'plain_text',text})),{name:'APP_NATIVE_BFF_DB',type:'d1',id:'8c1b5f39-966a-441b-87ba-e57d07ab44a7'},{name:'APP_NATIVE_MESSAGING_BOT_ID',type:'plain_text',text:bot.userId}];
 assert.equal(readBindings(bindings),bot.userId);for(const k of ['APP_NATIVE_MY_SMASH_ENABLED','APP_NATIVE_MY_SMASH_STORE_ENABLED','ZS_APP_PRODUCTION_MINIAPP_LINK_ENABLED','APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED'])assert.throws(()=>readBindings(bindings.map(x=>x.name===k?{...x,text:'false'}:x)));
 assert.throws(()=>readBindings([...bindings,{name:'ZS_APP_STAGE_AUTH_ONLY',type:'plain_text',text:'false'}]));assert.throws(()=>readBindings(bindings.map(x=>x.type==='d1'?{...x,id:'wrong'}:x)));assert.throws(()=>validateDeployment({deployments:[]}));
 let cf=0;const runtime=createRuntimeRead({account:'a'.repeat(32),token:'b'.repeat(40),authorize:()=>true,fetcher:async(u,o)=>{cf++;assert.equal(o.method,'GET');return Response.json({success:true,errors:[],result:[{name:'zenryoku-smash-app-prd',id:'b'.repeat(32),subdomain:{enabled:true,previews_enabled:false}}],result_info:{page:1,count:1,total_count:1,total_pages:1}})}});
 await assert.rejects(()=>runtime.observe());assert.equal(cf,1);await assert.rejects(()=>runtime.observe());assert.equal(cf,1);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'prod-a48-exec-test-'));try{
  const generated=await loadGeneratedMenus(path.resolve(__dirname,'..'),dir,rev),d=generated.menus.productionMenuDefinitions(12),menus=[{...d.registration,richMenuId:id(1)}],aliases=[{richMenuAliasId:generated.menus.registrationAlias,richMenuId:id(1)}];
  let n=1;for(const v of [12,14,15])for(const [k,def] of Object.entries(generated.menus.productionMenuDefinitions(v).tabs)){const richMenuId=id(++n);menus.push({...def,richMenuId});aliases.push({richMenuAliasId:generated.tabs.tabAlias(k,v),richMenuId});}
  const {v4Catalog}=await import('../d1-staging/app-native/rich-menu-v4.mjs');
  for(const tournament of [false,true]){const cat=v4Catalog({environment:'production',full:'2012934945-MPGHJQwN',tournament,profilePublic:true,gachaPublic:true});for(const [k,def] of Object.entries(cat.definitions)){const richMenuId=id(++n);menus.push({...def,richMenuId});aliases.push({richMenuAliasId:cat.aliases[k],richMenuId});}}
  const snapshot={bot,webhook,menus:structuredClone(menus),aliases:structuredClone(aliases),defaultId:id(1)},proof=await classifyA48(snapshot,generated);
  assert.equal(proof.state,'A48_EMPTY_VERIFIED');
  const pins={...PINS,snapshotDigest:proof.snapshotDigest},token='t'.repeat(60),images=new Map();let calls=0,posts=0,tokenCalls=0,unknown=false,runtimeCalls=0,changedAt=0,oneReadback=null;
  const fetcher=async(u,o)=>{calls++;const p=new URL(u).pathname.replace('/v2/bot','');
   if(p==='/oauth2/v3/token'){tokenCalls++;assert.equal(o.method,'POST');return Response.json({access_token:token,token_type:'Bearer',expires_in:900})}
   if(p==='/info')return Response.json(bot);
   if(p==='/channel/webhook/endpoint')return Response.json(webhook);
   if(p==='/richmenu/list')return Response.json({richmenus:menus});
   if(p==='/richmenu/alias/list')return Response.json({aliases});
   if(p==='/user/all/richmenu')return Response.json({richMenuId:id(1)});
   assert.ok(p==='/richmenu'||p==='/richmenu/alias'||/^\/richmenu\/.+\/content$/.test(p));
   if(o.method==='POST')posts++;
   if(p==='/richmenu'&&o.method==='POST'){const richMenuId=id(++n);menus.push({...JSON.parse(o.body),richMenuId});if(unknown)throw Error('unknown');return Response.json({richMenuId});}
   if(p==='/richmenu/alias'&&o.method==='POST'){aliases.push(JSON.parse(o.body));return Response.json({});}
   const m=/^\/richmenu\/(.+)\/content$/.exec(p);if(o.method==='POST'){images.set(m[1],Buffer.from(o.body));return Response.json({});}
   const bytes=oneReadback??images.get(m[1]);oneReadback=null;return new Response(bytes,{headers:{'content-type':'image/png'}});
  };
  const png=cp.execFileSync(process.env.ZS_NR_ART_PYTHON||'python3',['-c','from PIL import Image; import sys; Image.new("RGB",(1200,810),(2,7,13)).save(sys.stdout.buffer,format="PNG")']);
  const py=process.env.ZS_NR_ART_PYTHON||'python3';
  const reencoded=cp.execFileSync(py,['-c','from PIL import Image; import sys; Image.new("RGB",(1200,810),(2,7,13)).save(sys.stdout.buffer,format="PNG",compress_level=1)']);
  const different=cp.execFileSync(py,['-c','from PIL import Image; import sys; im=Image.new("RGB",(1200,810),(2,7,13)); im.putpixel((0,0),(1,2,3)); im.save(sys.stdout.buffer,format="PNG")']);
  const args={secret:'f'.repeat(32),readRuntime:()=>({bot:bot.userId,flags:++runtimeCalls===changedAt?{...flags,gachaPublic:false}:flags}),generated,authorize:()=>true,fetcher,render:()=>png,pins};
  await assert.rejects(()=>runRegistration({...args,pins:{...pins,snapshotDigest:'0'.repeat(64)}}));assert.equal(posts,0);
  await assert.rejects(()=>runRegistration({...args,readRuntime:()=>({bot:'U'+'b'.repeat(32),flags})}));assert.equal(posts,0);
  runtimeCalls=0;changedAt=2;await assert.rejects(()=>runRegistration(args));assert.equal(posts,0);changedAt=0;
  oneReadback=reencoded;
  const baseCalls=tokenCalls,out=await runRegistration(args);assert.equal(out.created,24);assert.equal(out.imagesVerified,24);assert.equal(out.lineReads,59);assert.equal(posts,72);assert.equal(tokenCalls,baseCalls+1);assert.equal(out.linked,0);assert.equal(out.defaultChanged,false);assert.equal(out.workerDeployments,0);assert.deepEqual(menus.slice(0,121),snapshot.menus);assert.deepEqual(aliases.slice(0,121),snapshot.aliases);assert.equal(out.aliasesCreated,24);assert.equal(out.calls,126);assert.equal(out.settingWrites,0);
  await assert.rejects(()=>runRegistration(args));assert.equal(posts,72);
  menus.splice(121);aliases.splice(121);images.clear();oneReadback=different;
  await assert.rejects(()=>runRegistration(args));assert.equal(posts,74);assert.equal(aliases.length,121);
  menus.splice(121);aliases.splice(121);images.clear();unknown=true;await assert.rejects(()=>runRegistration(args));assert.equal(posts,75);await assert.rejects(()=>runRegistration(args));assert.equal(posts,75);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
 if(process.argv.includes('--real-render')){
  const {a48Catalog}=await import('../d1-staging/app-native/rich-menu-a48.mjs'),art=new Set();
  for(const tournament of [false,true])for(const t of Object.values(a48Catalog({environment:'production',full:'2012934945-MPGHJQwN',tournament,profilePublic:true,gachaPublic:true}).tiles)){
   const k=renderA48(t);if(art.has(k))continue;const b=renderA48Menu(t);checkPng(b);assert.equal(exactPixels(b,b),'MATCH');art.add(k);
  }assert.ok(art.size>=6&&art.size<=24);console.log('PRODUCTION_A48_RENDER_VERIFIED '+art.size);
 }
 console.log('PASS production A48 registration: scoped permit/evidence, target+flag rejection, fixed old inventory, 24/72 mock execution, unknown/no retry (offline only)');
})().catch(e=>{console.error(e);process.exitCode=1});
