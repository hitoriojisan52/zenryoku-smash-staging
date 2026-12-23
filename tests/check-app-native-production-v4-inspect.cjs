'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const {scope,verifyPermit,classify,inspect,KIND,WORKFLOW}=require('../scripts/app-native-production-v4-inspect.cjs');
const {prepareProductionV4Pair}=require('../scripts/app-native-production-v4-register.cjs');
const {loadGeneratedMenus}=require('../scripts/app-native-production-line-menu-execution.cjs');
const id=n=>'richmenu-'+n.toString(16).padStart(32,'0');
const revision='a'.repeat(40),repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',now=Date.parse('2026-12-24T00:00:00Z');
const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:'1459765623',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'inspect',GITHUB_ACTOR:owner,GITHUB_ACTOR_ID:'357278270',GITHUB_WORKFLOW_REF:repo+'/'+WORKFLOW+'@refs/heads/main',GITHUB_SHA:revision,GITHUB_WORKFLOW_SHA:revision,GITHUB_RUN_NUMBER:'1',GITHUB_RUN_ID:'2',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_FREE_CONFIRMED:'true'};
const event={repository:{id:1459765623,full_name:repo},sender:{id:357278270,login:owner},ref:'main',inputs:{expected_sha:revision,permit_record:'3'}};
const s=scope(env,event),account={id:357278270,login:owner,type:'User'};
const comment={id:3,issue_url:'https://api.github.com/repos/'+repo+'/issues/1221',author_association:'OWNER',user:account,created_at:new Date(now-2000).toISOString(),updated_at:new Date(now-2000).toISOString(),body:JSON.stringify({kind:KIND,approvalRecord:4,revision,runNumber:1,workflow:WORKFLOW,validUntil:new Date(now+60000).toISOString()})};
const approval={...comment,id:4,body:JSON.stringify({kind:'zs-prod-v4-inspect-approval-v1',revision,runNumber:1,workflow:WORKFLOW})};
const run={id:2,run_number:1,head_sha:revision,head_branch:'main',event:'workflow_dispatch',run_attempt:1,status:'in_progress',conclusion:null,path:WORKFLOW,actor:account,triggering_actor:account,repository:{id:1459765623},head_repository:{id:1459765623},created_at:new Date(now-1000).toISOString()};
(async()=>{
 assert.equal(verifyPermit(s,comment,approval,run,now),now+60000);
 for(const changed of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_REF:'refs/heads/production'},{GITHUB_ACTOR_ID:'1'},{GITHUB_WORKFLOW_SHA:'b'.repeat(40)}])assert.throws(()=>scope({...env,...changed},event));
 assert.throws(()=>verifyPermit(s,{...comment,updated_at:new Date(now).toISOString()},approval,run,now));
 assert.throws(()=>verifyPermit(s,comment,approval,{...run,run_number:2},now));
 assert.throws(()=>verifyPermit(s,comment,approval,run,now+60001));
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-v4-production-test-'));
 try{
  const generated=await loadGeneratedMenus(path.resolve(__dirname,'..'),dir,revision);
  const bot={userId:'U'+'a'.repeat(32),basicId:'@983lkprz'},webhook={active:true,endpoint:'https://zenryoku-smash-app-prd.zensuma.workers.dev/d1-app/v1/line/webhook'};
  const defs=generated.menus.productionMenuDefinitions(12),menus=[{...defs.registration,richMenuId:id(1)}],aliases=[{richMenuAliasId:generated.menus.registrationAlias,richMenuId:id(1)}];let index=1;
  for(const v of [12,14,15])for(const [k,d] of Object.entries(generated.menus.productionMenuDefinitions(v).tabs)){const richMenuId=id(++index);menus.push({...d,richMenuId});aliases.push({richMenuAliasId:generated.tabs.tabAlias(k,v),richMenuId});}
  const snapshot=()=>({bot,webhook,menus:structuredClone(menus).sort((a,b)=>a.richMenuId.localeCompare(b.richMenuId)),aliases:structuredClone(aliases).sort((a,b)=>a.richMenuAliasId.localeCompare(b.richMenuAliasId)),defaultId:id(1)});
  const initial=snapshot(),proof=await classify(initial,generated);assert.equal(proof.state,'EMPTY_VERIFIED');assert.equal(proof.legacyDefinitionsMatched,73);
  assert.equal((await classify({...initial,defaultId:id(2)},generated)).state,'PARTIAL_OR_UNVERIFIED');
  assert.equal((await classify({...initial,aliases:initial.aliases.slice(1)},generated)).state,'PARTIAL_OR_UNVERIFIED');
  assert.equal((await classify({...initial,menus:initial.menus.map((m,i)=>i===1?{...m,chatBarText:'changed'}:m)},generated)).state,'PARTIAL_OR_UNVERIFIED');
  const token='t'.repeat(60),images=new Map(),flags={profilePublic:true,gachaPublic:true,memberPublic:true};let calls=0,posts=0,n=100,tokenIssues=0,wrongBot=false,unknown=false,oneReadback=null;
  const fetcher=async(u,o)=>{calls++;const p=new URL(u).pathname.replace('/v2/bot','');
   if(p==='/oauth2/v3/token'){tokenIssues++;assert.equal(o.method,'POST');return Response.json({access_token:token,token_type:'Bearer',expires_in:900})}
   if(p==='/info')return Response.json(wrongBot?{...bot,basicId:'@wrong'}:bot);
   if(p==='/channel/webhook/endpoint')return Response.json(webhook);
   if(p==='/richmenu/list')return Response.json({richmenus:menus});
   if(p==='/richmenu/alias/list')return Response.json({aliases});
   if(p==='/user/all/richmenu')return Response.json({richMenuId:id(1)});
   assert.ok(p==='/richmenu'||p==='/richmenu/alias'||/^\/richmenu\/.+\/content$/.test(p));
   if(o.method==='POST')posts++;
   if(p==='/richmenu'&&o.method==='POST'){const richMenuId=id(++n);menus.push({...JSON.parse(o.body),richMenuId});if(unknown)throw Error('unknown');return Response.json({richMenuId});}
   if(p==='/richmenu/alias'&&o.method==='POST'){aliases.push(JSON.parse(o.body));return Response.json({});}
   const m=/^\/richmenu\/(.+)\/content$/.exec(p);if(o.method==='POST'){images.set(m[1],Buffer.from(o.body));return Response.json({});}
   const b=oneReadback??images.get(m[1]);oneReadback=null;return new Response(b,{headers:{'content-type':'image/png'}});
  };
  const diag=await inspect({secret:'f'.repeat(32),assertScope:()=>true,fetcher,generated});
  assert.equal(diag.state,'EMPTY_VERIFIED');assert.equal(diag.lineReads,5);assert.equal(diag.lineWrites,0);assert.equal(calls,6);assert.equal(posts,0);assert.equal(tokenIssues,1);assert.equal(diag.snapshotDigest,proof.snapshotDigest);
  wrongBot=true;const before=calls;await assert.rejects(()=>inspect({secret:'f'.repeat(32),assertScope:()=>true,fetcher,generated}));assert.equal(calls,before+2);wrongBot=false;
  // Actual valid PNG and strict RGBA validator; no browser or provider needed here.
  const png=cp.execFileSync(process.env.ZS_NR_ART_PYTHON||'python3',['-c','from PIL import Image; import sys; Image.new("RGB",(1200,810),(7,12,23)).save(sys.stdout.buffer,format="PNG")']);
  const py=process.env.ZS_NR_ART_PYTHON||'python3';
  const reencoded=cp.execFileSync(py,['-c','from PIL import Image; import sys; Image.new("RGB",(1200,810),(7,12,23)).save(sys.stdout.buffer,format="PNG",compress_level=1)']);
  const different=cp.execFileSync(py,['-c','from PIL import Image; import sys; im=Image.new("RGB",(1200,810),(7,12,23));im.putpixel((0,0),(1,2,3));im.save(sys.stdout.buffer,format="PNG")']);
  assert.notDeepEqual(reencoded,png);
  const phases=[];
  const args={approvedSnapshot:initial,approvedDigest:proof.snapshotDigest,generated,readFlags:()=>flags,assertScope:()=>true,token,fetcher,render:()=>png,report:p=>phases.push(p)};
  await assert.rejects(()=>prepareProductionV4Pair({...args,approvedDigest:'0'.repeat(64)}));assert.equal(posts,0);
  await assert.rejects(()=>prepareProductionV4Pair({...args,readFlags:()=>({...flags,profilePublic:false})}));assert.equal(posts,0);
  oneReadback=reencoded;const ready=await prepareProductionV4Pair(args);assert.ok(phases.includes('PRODUCTION_STRICT_PIXEL_READBACK_MATCH'));assert.deepEqual(ready.versions,[16,17]);assert.equal(posts,144);assert.equal(ready.linked,0);assert.equal(ready.defaultChanged,false);assert.equal(ready.publicationAllowed,false);assert.deepEqual(menus.slice(0,73),initial.menus);assert.deepEqual(aliases.slice(0,73).sort((a,b)=>a.richMenuAliasId.localeCompare(b.richMenuAliasId)),initial.aliases);
  await assert.rejects(()=>prepareProductionV4Pair(args));assert.equal(posts,144);
  menus.splice(73);aliases.splice(73);images.clear();oneReadback=different;
  await assert.rejects(()=>prepareProductionV4Pair(args));assert.equal(posts,146);assert.equal(aliases.length,73);
  menus.splice(73);aliases.splice(73);images.clear();unknown=true;
  await assert.rejects(()=>prepareProductionV4Pair(args));assert.equal(posts,147);
  await assert.rejects(()=>prepareProductionV4Pair(args));assert.equal(posts,147);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
 console.log('PASS production V4: permit, 5 read-only GET, old catalogs/default, strict production pair, prior unchanged, scope and unknown no retry (mock only)');
})().catch(e=>{console.error(e);process.exitCode=1})
