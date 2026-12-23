'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const runner=require('../scripts/app-native-stage-v4-register.cjs'),d=require('../scripts/app-native-business-stage.cjs'),messaging=require('../scripts/app-native-messaging-deploy.cjs'),entry=require('../scripts/tournament-entry-deployment-witness.cjs');
const recovery=require('../scripts/app-native-stage-v4-recovery.cjs');
const {SUBJECT,PARENT}=recovery,{WORKFLOW,WORKFLOW_ID}=runner,repo='hitoriojisan52/zenryoku-smash-staging',head='a'.repeat(40),token='t'.repeat(60),bot='U'+'a'.repeat(32),full='2012771887-50YzlwL5',tall='2012771887-Abcdefghi',id=n=>'richmenu-'+n.toString(16).padStart(32,'0');
const env={GITHUB_REPOSITORY:repo,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_WORKFLOW_REF:repo+'/'+WORKFLOW+'@refs/heads/main',GITHUB_SHA:head,GITHUB_RUN_ID:'100',ZS_APP_STAGE_ACCOUNT_ID:'a'.repeat(32),ZS_APP_STAGE_ORIGIN:'https://zenryoku-smash-app-native-business-stage.fixture.workers.dev',ZS_APP_STAGE_LINE_CHANNEL_ID:'2012771887',ZS_APP_STAGE_MESSAGING_CHANNEL_ID:'2012782629',ZS_APP_STAGE_READY:'true',ZS_APP_STAGE_WORKER_TOKEN:'w'.repeat(40),ZS_APP_STAGE_LINE_SECRET:'b'.repeat(32),ZS_APP_STAGE_MESSAGING_SECRET:'c'.repeat(32)};
const event={before:PARENT,after:head,sender:{id:357278270},repository:{full_name:repo},ref:'refs/heads/main',head_commit:{id:head,message:SUBJECT}},commit='tree '+head+'\nparent '+PARENT+'\n\n'+SUBJECT,now=new Date('2026-12-23T08:00:00Z');
assert.equal(recovery.authorize(env,event,commit,now),true);
for(const bad of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_REF:'refs/heads/branch'},{GITHUB_WORKFLOW_REF:'other'}])assert.throws(()=>recovery.authorize({...env,...bad},event,commit,now));
for(const bad of [{before:head},{sender:{id:1}},{head_commit:{id:head,message:SUBJECT+' (wrong)'}}])assert.throws(()=>recovery.authorize(env,{...event,...bad},commit,now));
assert.throws(()=>recovery.authorize(env,event,commit,new Date('2026-12-24T00:00:00Z')));
assert.throws(()=>recovery.authorize(env,event,commit.replace('parent '+PARENT,'parent '+head),now));
const run={workflow_id:WORKFLOW_ID,path:WORKFLOW,id:100,head_sha:head,head_branch:'main',repository:{full_name:repo},event:'push',run_attempt:1,status:'in_progress',conclusion:null};
runner.verifyRun(env,{total_count:1,workflow_runs:[run]});assert.throws(()=>runner.verifyRun(env,{total_count:2,workflow_runs:[run,run]}));
const c=runner.stageConfig(env);assert.throws(()=>runner.stageConfig({...env,ZS_APP_STAGE_MESSAGING_CHANNEL_ID:'2012596717'}));
const plain=(name,text='true')=>({name,type:'plain_text',text});
const surface={cron:[d.CRON,d.NOTIFICATION_VALIDATION_CRON,d.ENTRY_STAGE_MENU_CRON],settings:{bindings:[plain('APP_NATIVE_LIFF_ID',full),plain('APP_NATIVE_LIFF_ENABLED'),plain('ZS_APP_STAGE_MEMBER_ENABLED'),plain('APP_NATIVE_PARTICIPANT_TALL_LIFF_ID',tall),...messaging.bindings(c,bot),...d.scheduleBindings(),...d.guestBindings(),...d.receiptBindings({...c,seed:'a'.repeat(43)},'https://script.google.com/macros/s/'+'A'.repeat(50)+'/exec'),...d.longBindings(),...d.developerBindings(),...d.pinBindings(),...d.masterBindings(),...d.notificationBindings(),...d.notificationApplicationBindings(),...d.notificationFollowBindings(),...d.tournamentBindings(),...d.smashReadBindings(),...d.smashStoreBindings(),...d.smashExtraBindings(),...d.smashMutationBindings(),...d.smashManagedBindings(),...d.smashMemberPublicBindings(),...entry.entryCoreBindings(),...entry.entryStageMenuBindings()]}};
assert.equal(runner.stageFlags(c,surface).gachaPublic,true);
const badSurface={...surface,settings:{bindings:surface.settings.bindings.filter(x=>x.name!=='APP_NATIVE_MY_SMASH_MEMBER_PUBLIC_ENABLED')}};
assert.equal(runner.stageFlags(c,badSurface).memberPublic,false);
const badFlag={...surface,settings:{bindings:surface.settings.bindings.map(x=>x.name==='APP_NATIVE_MY_SMASH_MEMBER_PUBLIC_ENABLED'?{...x,text:'false'}:x)}};assert.throws(()=>runner.stageFlags(c,badFlag));
async function test(mode){
 const m=await import('../d1-staging/app-native/rich-menu.mjs');
 const menus=[],aliases=[],images=new Map();let num=0,posts=0,reads=0;
 const add=(d,alias)=>{const richMenuId=id(++num);menus.push({...d,richMenuId});aliases.push({richMenuAliasId:alias,richMenuId});};
 add(m.registrationSkyDefinition(),m.registrationSkyAlias);
 for(const v of [10,11,12,14,15])for(const [k,d] of Object.entries(m.tabbedDefinitions(full,tall,v)))add(d,m.tabAlias(k,v));
 const before=structuredClone({menus,aliases});
 const {v4Catalog}=await import('../d1-staging/app-native/rich-menu-v4.mjs');
 const c0=v4Catalog({environment:'stage',full,tournament:false,profilePublic:true,gachaPublic:true});
 const key=Object.keys(c0.definitions)[0],first={...c0.definitions[key],richMenuId:id(++num)};
 menus.push(mode==='wrong-first'?{...Object.values(c0.definitions)[1],richMenuId:first.richMenuId}:first);
 if(mode==='extra')menus.push({...Object.values(c0.definitions)[1],richMenuId:id(++num)});
 const webhook={active:true,endpoint:c.origin+messaging.PATH};
 const proof={token,bot,basicId:'@stage-fixture',prior:webhook};
 const fetcher=async(u,o)=>{const p=new URL(u).pathname.replace('/v2/bot','');if(o.method==='POST')posts++;else reads++;
  if(p==='/info')return Response.json({userId:bot,basicId:proof.basicId});
  if(p==='/channel/webhook/endpoint')return Response.json(webhook);
  if(p==='/richmenu/list')return Response.json({richmenus:menus});
  if(p==='/richmenu/alias/list')return Response.json({aliases});
  if(p==='/user/all/richmenu')return new Response('',{status:404});
  if(p==='/richmenu'&&o.method==='POST'){const richMenuId=id(++num);menus.push({...JSON.parse(o.body),richMenuId});return Response.json({richMenuId});}
  if(p==='/richmenu/alias'&&o.method==='POST'){aliases.push(JSON.parse(o.body));return Response.json({});}
  const match=/^\/richmenu\/(richmenu-[a-f0-9]{32})\/content$/.exec(p);
  if(match&&o.method==='POST'){if(images.has(match[1]))throw Error('cannot overwrite');images.set(match[1],Buffer.from(o.body));if(mode==='ambiguous'&&match[1]===first.richMenuId)throw Error('unknown acknowledgement');return Response.json({});}
  if(match&&o.method==='GET'){
   if(match[1]===first.richMenuId&&mode==='rate')return new Response('',{status:429,headers:{'retry-after':'1'}});
   if(match[1]===first.richMenuId&&mode==='drift'){menus.pop();return new Response('',{status:404});}
   return images.has(match[1])?new Response(images.get(match[1])):new Response('',{status:404});
  }
  throw Error('unexpected provider route');
 };
 const render=tiles=>{const b=Buffer.alloc(130);Buffer.from('89504e470d0a1a0a','hex').copy(b);b.writeUInt32BE(1200,16);b.writeUInt32BE(810,20);b[25]=tiles.length;return b;};
 if(mode==='present')images.set(first.richMenuId,render(c0.tiles[key]));
 if(mode==='mismatch')images.set(first.richMenuId,Buffer.alloc(130,12));
 const opts={env,assertMain:async()=>{},proveSurface:async()=>surface,preflight:async()=>proof,fetcher,render,log:()=>{},recoverOne:true};
 if(mode==='ambiguous'){await assert.rejects(()=>runner.registerPair(opts));assert.equal(posts,1);assert.equal(menus.length,before.menus.length+1);assert.equal(aliases.length,before.aliases.length);return;}
 if(['mismatch','rate','drift','extra','wrong-first'].includes(mode)){
  await assert.rejects(()=>runner.registerPair(opts));assert.equal(posts,0,mode);return;
 }
 const result=await runner.registerPair(opts);
 assert.deepEqual(result.catalogs,[16,17]);assert.equal(result.created,47);assert.equal(result.reused,1);assert.equal(posts,mode==='present'?142:143);assert.equal(result.linked,0);
 assert.deepEqual(menus.slice(0,before.menus.length),before.menus);assert.deepEqual(aliases.slice(0,before.aliases.length),before.aliases);
 assert.equal(menus.filter(x=>x.name===first.name).length,1);assert.equal(aliases.filter(x=>x.richMenuId===first.richMenuId).length,1);assert.deepEqual(images.get(first.richMenuId),render(c0.tiles[key]));
 const count=posts;await assert.rejects(()=>runner.registerPair(opts));assert.equal(posts,count);
}
const diagnostic={id:51292639789,head_sha:PARENT,run_attempt:1,head_branch:'main',event:'push',path:WORKFLOW,workflow_id:WORKFLOW_ID,repository:{full_name:repo},status:'completed',conclusion:'success'};
const jobs={total_count:4,jobs:[['stage-v4-diagnostic-only',158449120212,'success'],['offline-safety',158447506671,'success'],['stage-v4-registration-only',158449123311,'skipped'],['manual-new-business-stage-only',158449125364,'skipped']].map(([name,id,conclusion])=>({name,id,conclusion,status:'completed'}))};
recovery.verifyDiagnostic(diagnostic,jobs);assert.throws(()=>recovery.verifyDiagnostic({...diagnostic,run_attempt:2},jobs));assert.throws(()=>recovery.verifyDiagnostic(diagnostic,{...jobs,jobs:jobs.jobs.slice(1)}));
const workflow=fs.readFileSync('.github/workflows/app-native-business-stage.yml','utf8');
assert.match(workflow,/manual-new-business-stage-only:\n    if: [^\n]+!\(github.event_name == 'push' && startsWith\(github.event.head_commit.message, 'approved-1221-stage-v4-recovery-20261223:'\)\)/);
const job=workflow.split('  stage-v4-recovery-only:')[1];assert.match(job,/environment: app-native-business-stage/);assert.doesNotMatch(job,/ZS_APP_STAGE_D1_TOKEN|PRODUCTION|deploy.*wrangler/);
(async()=>{for(const mode of ['missing','present','mismatch','rate','drift','extra','wrong-first','ambiguous'])await test(mode);console.log('Stage V4 partial recovery: exact first menu, missing/matching image, 47 new/48 aliases, mismatch/429/drift/extra no mutation, no replay, protected workflow PASS');})().catch(e=>{console.error(e);process.exitCode=1;});
