'use strict';
const assert=require('node:assert/strict');
const {prepareOfflineV4Registration}=require('../scripts/app-native-rich-menu-v4-publication.cjs');
const {createOfflineV4MenuTransport}=require('../scripts/app-native-production-line-menu-transport.cjs');
const token='t'.repeat(60),id=n=>'richmenu-'+n.toString(16).padStart(32,'0');
const render=tiles=>{const b=Buffer.alloc(130);Buffer.from('89504e470d0a1a0a','hex').copy(b);b.writeUInt32BE(1200,16);b.writeUInt32BE(810,20);b[25]=tiles.length;return b;};
async function test(){
 for(const [environment,full] of [['stage','2012771887-50YzlwL5'],['production','2012934945-MPGHJQwN']]){
  const production=environment==='production';
  const bot={userId:'U'+'a'.repeat(32),basicId:production?'@983lkprz':'@stage-fixture'},webhook={active:true,endpoint:'https://'+(production?'zenryoku-smash-app-prd.zensuma.workers.dev':'zenryoku-smash-app-native-business-stage.fixture.workers.dev')+'/d1-app/v1/line/webhook'};
  const menus=[{name:'legacy',richMenuId:id(1)}],aliases=[{richMenuAliasId:'legacy',richMenuId:id(1)}],defaultId=production?id(1):null,images=new Map();let n=10,posts=0,remoteCalls=0,failOnce=false;
  const snapshot=()=>structuredClone({bot,webhook,menus,aliases:aliases.slice().sort((a,b)=>a.richMenuAliasId.localeCompare(b.richMenuAliasId)),defaultId});
  const fetcher=async(u,o)=>{remoteCalls++;const path=new URL(u).pathname.replace('/v2/bot','');if(o.method==='POST')posts++;
   if(path==='/info')return Response.json(bot);
   if(path==='/channel/webhook/endpoint')return Response.json(webhook);
   if(path==='/richmenu/list')return Response.json({richmenus:menus});
   if(path==='/richmenu/alias/list')return Response.json({aliases});
   if(path==='/user/all/richmenu')return defaultId?Response.json({richMenuId:defaultId}):new Response('',{status:404});
   if(path==='/richmenu'&&o.method==='POST'){const richMenuId=id(++n);menus.push({...JSON.parse(o.body),richMenuId});if(failOnce){failOnce=false;throw Error('ambiguous');}return Response.json({richMenuId});}
   if(path==='/richmenu/alias'&&o.method==='POST'){aliases.push(JSON.parse(o.body));return Response.json({});}
   const match=/^\/richmenu\/(richmenu-[a-f0-9]{32})\/content$/.exec(path);
   if(match&&o.method==='POST'){images.set(match[1],Buffer.from(o.body));return Response.json({});}
   if(match&&o.method==='GET')return new Response(images.get(match[1]));
   throw Error('unexpected '+path);
  };
  const options={environment,full,tournament:false,profilePublic:true,gachaPublic:true,token,fetcher,assertScope:async()=>true,renderMenu:render};
  const prior=snapshot();
  const res=await prepareOfflineV4Registration({...options,approvedSnapshot:prior});
  assert.equal(res.created,24);assert.equal(res.posts,72);assert.equal(res.calls,111);assert.equal(res.linked,0);assert.equal(res.publicationAllowed,false);
  assert.deepEqual(menus[0],prior.menus[0]);assert.deepEqual(aliases[0],prior.aliases[0]);
  const before=posts,reuse=await prepareOfflineV4Registration({...options,approvedSnapshot:snapshot()});
  assert.equal(posts,before);assert.equal(reuse.reused,24);
  await assert.rejects(()=>prepareOfflineV4Registration({...options,approvedSnapshot:prior}));assert.equal(posts,before);
  const sibling=await prepareOfflineV4Registration({...options,tournament:true,approvedSnapshot:snapshot()});assert.equal(sibling.created,24);
  // Scope failure never reaches provider.
  const calls=remoteCalls;await assert.rejects(()=>prepareOfflineV4Registration({...options,assertScope:()=>false,approvedSnapshot:snapshot()}));assert.equal(remoteCalls,calls);
  // Unknown target calls are blocked before reaching provider.
  const transport=await createOfflineV4MenuTransport(options);
  const blocked=remoteCalls;await assert.rejects(()=>transport('https://api.line.me/v2/bot/user/all/richmenu/'+id(1),{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:'{}'}));assert.equal(remoteCalls,blocked);
  // Ambiguous creation is terminal, next invocation sees partial inventory.
  failOnce=true;const start=posts;
  await assert.rejects(()=>prepareOfflineV4Registration({...options,profilePublic:false,gachaPublic:false,approvedSnapshot:snapshot()}));assert.equal(posts,start+1);
  await assert.rejects(()=>prepareOfflineV4Registration({...options,profilePublic:false,gachaPublic:false,approvedSnapshot:snapshot()}));assert.equal(posts,start+1);
 }
 console.log('V4 candidate registration: both environments, 24 menu/72 POST/111 calls, reuse, unchanged prior, scope/target, ambiguous partial failure: PASS (mock only)');
}
module.exports=test;
if(require.main===module)test().catch(e=>{console.error(e);process.exitCode=1});
