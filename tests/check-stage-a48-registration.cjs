'use strict';
const assert=require('node:assert/strict'),cp=require('node:child_process');
const {registerStageA48Pair}=require('../scripts/app-native-stage-a48-registration.cjs');
const token='t'.repeat(60),id=n=>'richmenu-'+n.toString(16).padStart(32,'0'),full='2012771887-50YzlwL5',tall='2012771887-Abcdefghi';
const png=(red,level)=>cp.execFileSync(process.env.ZS_NR_ART_PYTHON,['-I','-c','from PIL import Image;import sys;Image.new("RGB",(1200,810),(int(sys.argv[1]),0,0)).save(sys.stdout.buffer,format="PNG",compress_level=int(sys.argv[2]))',String(red),String(level)]);
async function test(){
 const m=await import('../d1-staging/app-native/rich-menu.mjs'),{v4Catalog}=await import('../d1-staging/app-native/rich-menu-v4.mjs');
 const ref=png(25,1),recode=png(25,9),different=png(26,9);
 assert.notDeepEqual(ref,recode);
 const bot={userId:'U'+'a'.repeat(32),basicId:'@stage-fixture'},webhook={active:true,endpoint:'https://zenryoku-smash-app-native-business-stage.fixture.workers.dev/d1-app/v1/line/webhook'};
 const init={bot,webhook,menus:[],aliases:[],defaultId:null};let seq=0;
 const add=(d,a)=>{const richMenuId=id(++seq);init.menus.push({...d,richMenuId});if(a)init.aliases.push({richMenuId,richMenuAliasId:a});};
 for(const d of Object.values(m.menuDefinitions()))add(d);add(m.registrationSkyDefinition(),m.registrationSkyAlias);
 for(const v of [10,11,12,14,15])for(const [k,d] of Object.entries(m.tabbedDefinitions(full,tall,v)))add(d,m.tabAlias(k,v));
 for(const tournament of [false,true]){const c=v4Catalog({environment:'stage',full,tournament,profilePublic:true,gachaPublic:true});for(const [k,d] of Object.entries(c.definitions))add(d,c.aliases[k]);}
 init.aliases.sort((a,b)=>a.richMenuAliasId.localeCompare(b.richMenuAliasId));
 const setup=(mode='ok')=>{
  const state=structuredClone(init),images=new Map();let n=seq,posts=0,calls=0,renders=0,bridge=0;
  const fetcher=async(u,o)=>{
   calls++;assert.equal(renders,24,'both catalogs rendered before provider call');
   const path=new URL(u).pathname.replace('/v2/bot','');
   if(o.method==='POST')posts++;
   if(path==='/info')return Response.json(mode==='wrongbot'?{...bot,userId:'U'+'f'.repeat(32)}:bot);
   if(path==='/channel/webhook/endpoint')return Response.json(webhook);
   if(path==='/richmenu/list')return Response.json({richmenus:state.menus});
   if(path==='/richmenu/alias/list')return Response.json({aliases:state.aliases});
   if(path==='/user/all/richmenu')return new Response('',{status:404});
   if(path==='/richmenu'&&o.method==='POST'){const richMenuId=id(++n);state.menus.push({...JSON.parse(o.body),richMenuId});if(mode==='unknown')throw Error('ambiguous');return Response.json({richMenuId});}
   if(path==='/richmenu/alias'&&o.method==='POST'){state.aliases.push(JSON.parse(o.body));return Response.json({});}
   const match=/^\/richmenu\/(richmenu-[a-f0-9]{32})\/content$/.exec(path);
   if(match&&o.method==='POST'){images.set(match[1],Buffer.from(o.body));return Response.json({});}
   if(match&&o.method==='GET'){assert(images.has(match[1]));return new Response(mode==='pixel'?different:recode,{headers:{'content-type':'image/png'}});}
   throw Error('unexpected '+path);
  };
  const options={approvedSnapshot:structuredClone(init),expectedBot:bot.userId,expectedEndpoint:webhook.endpoint,tallId:tall,token,fetcher,assertScope:()=>mode!=='scope',proveBridge:()=>{bridge++;return mode!=='bridge'&&(mode!=='bridge2'||bridge<2)},render:()=>{renders++;return ref;}};
  return {state,options,counts:()=>({posts,calls,renders,bridge})};
 };
 const ok=setup(),r=await registerStageA48Pair(ok.options);assert.equal(r.created,24);assert.equal(r.imagesVerified,24);assert.equal(r.linked,0);assert.equal(r.publicationAllowed,false);assert.equal(ok.counts().posts,72);assert.deepEqual(ok.state.menus.slice(0,init.menus.length),init.menus);assert.deepEqual(ok.state.aliases.slice(0,init.aliases.length),init.aliases);assert(r.results.every(x=>x.calls===63&&x.posts===36));
 for(const [mode,expected] of [['scope',0],['bridge',0],['wrongbot',0],['unknown',1],['pixel',2],['bridge2',36]]){const i=setup(mode);await assert.rejects(()=>registerStageA48Pair(i.options));assert.equal(i.counts().posts,expected,mode);}
 const old=setup();old.options.approvedSnapshot.menus.pop();await assert.rejects(()=>registerStageA48Pair(old.options));assert.equal(old.counts().calls,0);
 console.log('PASS A48 stage pair: actual PNG strict pixel readback 24, append72, all prior retained, scope, identity, bridge loss, unknown ACK and different pixels stop');
}
module.exports=test;if(require.main===module)test().catch(e=>{console.error(e);process.exitCode=1;});
