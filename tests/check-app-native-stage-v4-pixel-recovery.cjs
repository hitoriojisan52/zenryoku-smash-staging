'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const runner=require('../scripts/app-native-stage-v4-register.cjs'),d=require('../scripts/app-native-business-stage.cjs'),messaging=require('../scripts/app-native-messaging-deploy.cjs'),entry=require('../scripts/tournament-entry-deployment-witness.cjs');
const recovery=require('../scripts/app-native-stage-v4-pixel-recovery.cjs');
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
const png=(red,level)=>{const z=require('node:zlib');const crc=b=>{let c=0xffffffff;for(const v of b){c^=v;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;};const chunk=(tag,b)=>{const h=Buffer.alloc(8),t=Buffer.alloc(4);h.writeUInt32BE(b.length);h.write(tag,4,'ascii');t.writeUInt32BE(crc(Buffer.concat([h.subarray(4),b])));return Buffer.concat([h,b,t]);};const h=Buffer.alloc(13);h.writeUInt32BE(1200);h.writeUInt32BE(810,4);h[8]=8;h[9]=2;const row=Buffer.alloc(3601);for(let i=1;i<row.length;i+=3)row[i]=red;const scanlines=Buffer.concat(Array(810).fill(row));return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',h),chunk('IDAT',z.deflateSync(scanlines,{level})),chunk('IEND',Buffer.alloc(0))]);};

const {exactPixels,exactImage}=require('../scripts/app-native-stage-v4-strict-pixels.cjs');
const red=png(12,1),recoded=png(12,9),different=png(13,9);
assert.notDeepEqual(red,recoded);
assert.equal(exactPixels(red,recoded),'MATCH');assert.equal(exactPixels(red,different),'DIFFERENT');
assert.equal(exactImage(red,recoded),true);assert.equal(exactImage(red,different),false);
const malformed=Buffer.from(recoded);malformed[malformed.length-1]^=1;
assert.notEqual(exactPixels(red,malformed),'MATCH');
assert.equal(exactImage(red,malformed),false);
const saved=process.env.ZS_NR_ART_PYTHON;delete process.env.ZS_NR_ART_PYTHON;
assert.equal(exactImage(red,recoded),false);process.env.ZS_NR_ART_PYTHON=saved;
const fixture= require('node:child_process').spawnSync(saved,['-I','-c',`
from PIL import Image,PngImagePlugin
import io,json,base64,struct
def img(mode,color,meta=None):
 b=io.BytesIO(); Image.new(mode,(1200,810),color).save(b,format='PNG',pnginfo=meta); return base64.b64encode(b.getvalue()).decode()
g=PngImagePlugin.PngInfo();g.add(b'gAMA',struct.pack('>I',100000))
i=PngImagePlugin.PngInfo();i.add(b'cICP',bytes([1,13,0,1]))
print(json.dumps([img('RGBA',(12,0,0,255)),img('RGBA',(12,0,0,254)),img('RGB',(12,0,0),g),img('RGB',(12,0,0),i)]))
`],{encoding:'utf8',timeout:6000,maxBuffer:100000});
assert.equal(fixture.status,0);
const [rgba,alpha,badGamma,unknown]=JSON.parse(fixture.stdout).map(x=>Buffer.from(x,'base64'));
assert.equal(exactPixels(red,rgba),'MATCH');assert.equal(exactPixels(red,alpha),'DIFFERENT');
assert.notEqual(exactPixels(red,badGamma),'MATCH');assert.notEqual(exactPixels(red,unknown),'MATCH');
const {spawnSync}=require('node:child_process');
const invalid=spawnSync(saved,['-I','-c',`
import io,struct,zlib,json,base64
from PIL import Image
b=io.BytesIO();Image.new("RGB",(1200,810),(12,0,0)).save(b,format="PNG");a=b.getvalue()
def chunk(t,d):return struct.pack(">I",len(d))+t+d+struct.pack(">I",zlib.crc32(t+d))
def insert(t,d):return a[:33]+chunk(t,d)+a[33:]
def bad_idat():
 return a[:33]+chunk(b"IDAT",zlib.compress(bytes([0])+bytes([12,0,0])*1200)*810)+chunk(b"IEND",b"")
def extra_row():
 rows=(bytes([0])+bytes([12,0,0])*1200)*811
 return a[:33]+chunk(b"IDAT",zlib.compress(rows))+chunk(b"IEND",b"")
def trailing_zlib():
 rows=(bytes([0])+bytes([12,0,0])*1200)*810
 return a[:33]+chunk(b"IDAT",zlib.compress(rows)+b"x")+chunk(b"IEND",b"")
print(json.dumps([base64.b64encode(x).decode() for x in [insert(b"PLTE",b"x"),insert(b"tEXt",b""),insert(b"tRNS",b"x"),insert(b"tRNS",bytes([1,0,0,0,0,0])),insert(b"tEXt",b"abc"),insert(b"tEXt",b"hello"+bytes([0])+b"world"),bad_idat(),trailing_zlib(),extra_row()]]))
`],{encoding:'utf8',timeout:6000,maxBuffer:1000000});
assert.equal(invalid.status,0);
const [badPalette,badText,badTransparency,badTransparencyValue,badTextSeparator,goodText,badStream,trailingStream,extraRow]=JSON.parse(invalid.stdout).map(x=>Buffer.from(x,'base64'));
for(const data of [badPalette,badText,badTransparency,badTransparencyValue,badTextSeparator,badStream,trailingStream,extraRow])assert.notEqual(exactPixels(red,data),'MATCH');
assert.equal(exactPixels(red,goodText),'MATCH');
console.log('STRICT_PIXEL_PREFLIGHT MATCH DIFFERENT INVALID UNAVAILABLE ALPHA COLOR METADATA ZLIB');
async function test(mode){
 const m=await import('../d1-staging/app-native/rich-menu.mjs');
 const menus=[],aliases=[],images=new Map();let num=0,posts=0,reads=0;const diagnostics=[];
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
  if(match&&o.method==='POST'){if(images.has(match[1]))throw Error('cannot overwrite');images.set(match[1],mode==='reencoded'?recoded:mode==='new-mismatch'?different:Buffer.from(o.body));if(mode==='ambiguous'&&match[1]===first.richMenuId)throw Error('unknown acknowledgement');return Response.json({});}
  if(match&&o.method==='GET'){
   if(match[1]===first.richMenuId&&mode==='oversize')return new Response(Buffer.alloc(1000001),{headers:{'content-type':'image/png'}});
   if(match[1]===first.richMenuId&&mode==='redirect')return new Response('',{status:302,headers:{location:'https://example.invalid'}});
   if(match[1]===first.richMenuId&&mode==='rate')return new Response('',{status:429,headers:{'retry-after':'1'}});
   if(match[1]===first.richMenuId&&mode==='drift'){menus.pop();return new Response('',{status:404});}
   return images.has(match[1])?new Response(images.get(match[1]),{headers:{'content-type':'image/png'}}):new Response('',{status:404});
  }
  throw Error('unexpected provider route');
 };
 const render=()=>red;
 if(mode==='present'||mode==='new-mismatch')images.set(first.richMenuId,red);
 if(mode==='reencoded')images.set(first.richMenuId,recoded);
 if(mode==='mismatch')images.set(first.richMenuId,different);
 const opts={env,assertMain:async()=>{},proveSurface:async()=>surface,preflight:async()=>proof,fetcher,render,log:l=>{if(l.startsWith('V4_RECOVERY_IMAGE_DIAGNOSTIC '))diagnostics.push(JSON.parse(l.split(' ').slice(1).join(' ')));},recoverOne:true,diagnoseImage:true,strictPixels:true};
 if(mode==='new-mismatch'){await assert.rejects(()=>runner.registerPair(opts));assert.equal(posts,2);assert.equal(aliases.length,before.aliases.length);return;}
 if(mode==='ambiguous'){await assert.rejects(()=>runner.registerPair(opts));assert.equal(posts,1);assert.equal(menus.length,before.menus.length+1);assert.equal(aliases.length,before.aliases.length);return;}
 if(['mismatch','rate','drift','extra','wrong-first','oversize','redirect'].includes(mode)){
  await assert.rejects(()=>runner.registerPair(opts));assert.equal(posts,0,mode);
  if(mode==='mismatch')assert.equal(diagnostics.find(x=>x.phase==='STRICT_BODY_FACTS').byteMatch,false);
  if(mode==='rate')assert.equal(diagnostics.find(x=>x.phase==='HTTP_RESPONSE').retryAfter,true);
  if(mode==='oversize')assert.ok(diagnostics.some(x=>x.phase==='BODY_READ_REJECTED'));
  if(mode==='redirect')assert.equal(diagnostics.find(x=>x.phase==='HTTP_RESPONSE').status,302);
  if(['extra','wrong-first'].includes(mode))assert.equal(diagnostics.length,0);
  assert.ok(!JSON.stringify(diagnostics).includes(first.richMenuId));return;
 }
 const result=await runner.registerPair(opts);
 assert.deepEqual(result.catalogs,[16,17]);assert.equal(result.created,47);assert.equal(result.reused,1);assert.equal(posts,['present','reencoded'].includes(mode)?142:143);assert.equal(result.linked,0);
 assert.equal(diagnostics.filter(x=>x.phase==='ALLOWED_REQUEST').length,1);
 if(mode==='missing')assert.ok(diagnostics.some(x=>x.phase==='IMAGE_NOT_FOUND'));
 if(mode==='present')assert.equal(diagnostics.find(x=>x.phase==='STRICT_BODY_FACTS').byteMatch,true);
 if(mode==='reencoded')assert.equal(diagnostics.find(x=>x.phase==='STRICT_BODY_FACTS').pixelMatch,'MATCH');
 assert.deepEqual(menus.slice(0,before.menus.length),before.menus);assert.deepEqual(aliases.slice(0,before.aliases.length),before.aliases);
 assert.equal(menus.filter(x=>x.name===first.name).length,1);assert.equal(aliases.filter(x=>x.richMenuId===first.richMenuId).length,1);assert.equal(exactImage(images.get(first.richMenuId),render(c0.tiles[key])),true);
 const count=posts;await assert.rejects(()=>runner.registerPair(opts));assert.equal(posts,count);
}
const failed={id:51317441677,head_sha:PARENT,run_attempt:1,head_branch:'main',event:'push',path:WORKFLOW,workflow_id:WORKFLOW_ID,repository:{full_name:repo},status:'completed',conclusion:'failure'};
const jobs={total_count:6,jobs:[['stage-v4-recovery-only',158533372899,'skipped'],['stage-v4-image-recovery-only',158533370047,'failure'],['offline-safety',158531798157,'success'],['stage-v4-registration-only',158533372919,'skipped'],['stage-v4-diagnostic-only',158533374394,'skipped'],['manual-new-business-stage-only',158533377055,'skipped']].map(([name,id,conclusion])=>({name,id,conclusion,status:'completed'}))};
recovery.verifyFailedRecovery(failed,jobs);assert.throws(()=>recovery.verifyFailedRecovery({...failed,run_attempt:2},jobs));assert.throws(()=>recovery.verifyFailedRecovery(failed,{...jobs,jobs:jobs.jobs.slice(1)}));
const {imageFacts,responseFacts}=require('../scripts/app-native-stage-v4-image-diagnostics.cjs');
const a=png(12,1),b=png(12,9),c2=png(13,9);
assert.equal(imageFacts(a,a).byteMatch,true);
const reencoded=imageFacts(a,b),changed=imageFacts(a,c2);
assert.equal(reencoded.byteMatch,false);assert.equal(changed.byteMatch,false);
// Legacy diagnostic is informational only; the strict tests above are mandatory.
assert.ok(['MATCH','UNAVAILABLE_OR_INVALID'].includes(reencoded.pixelMatch));assert.ok(['DIFFERENT','UNAVAILABLE_OR_INVALID'].includes(changed.pixelMatch));
if(reencoded.pixelMatch==='MATCH')assert.equal(changed.pixelMatch,'DIFFERENT');
console.log('PIXEL_DIAGNOSTIC '+JSON.stringify({reencoded:reencoded.pixelMatch,changed:changed.pixelMatch,byteMatch:false}));
assert.deepEqual(responseFacts(new Response('',{status:404,headers:{'content-type':'application/json','content-length':'12'}})),{status:404,ok:false,redirected:false,redirectedKnown:true,retryAfter:false,format:'JSON',contentLength:12});
const workflow=fs.readFileSync('.github/workflows/app-native-business-stage.yml','utf8');
assert.match(workflow,/manual-new-business-stage-only:\n    if: [^\n]+!\(github.event_name == 'push' && startsWith\(github.event.head_commit.message, 'approved-1221-stage-v4-pixel-recovery-20261223:'\)\)/);
const job=workflow.split('  stage-v4-pixel-recovery-only:')[1];assert.match(job,/environment: app-native-business-stage/);assert.doesNotMatch(job,/ZS_APP_STAGE_D1_TOKEN|PRODUCTION|deploy.*wrangler/);
(async()=>{for(const mode of ['reencoded','mismatch','new-mismatch','oversize','rate','extra'])await test(mode);console.log('Stage V4 strict pixel recovery: reencoded first and every new image accepted; differences before/after new upload stop, no aliases on failed readback, 429/oversize/extra stop, protected workflow PASS');})().catch(e=>{console.error(e);process.exitCode=1;});
