'use strict';
const assert=require('node:assert/strict');
const {createLineMenuTransport}=require('../scripts/app-native-production-line-menu-transport.cjs');
async function verifyTransport(){
 const token='t'.repeat(60),api='https://api.line.me/v2/bot',data='https://api-data.line.me/v2/bot',old='richmenu-'+'f'.repeat(32),id='richmenu-'+'a'.repeat(32);
 const entries=Array.from({length:25},(_,i)=>({definition:{name:'ZS-D1-PRD-v12-test-'+i},alias:'zs-prd-test-'+i}));
 const req=(method,body,type)=>({method,redirect:'manual',headers:{authorization:'Bearer '+token,...(type?{'content-type':type}:{})},...(body===undefined?{}:{body})});
 const get=req('GET'),post=b=>req('POST',JSON.stringify(b),'application/json');
 let calls=0;
 const fixture=async(u,o)=>{calls++;if(u===api+'/richmenu/list')return Response.json({richmenus:[{richMenuId:old,name:'legacy'}]});if(u===api+'/richmenu')return Response.json({richMenuId:id});return Response.json({})};
 const fresh=()=>createLineMenuTransport({fetcher:fixture,token,entries});
 for(const [u,o] of [['https://api.cloudflare.com/client/v4/accounts',get],[api+'/user/all/richmenu/'+old,post({})],[api+'/channel/webhook/endpoint',post({})],[api+'/message/push',post({})],[api+'/richmenu/list?x=1',get],[data+'/richmenu/'+old+'/content',get],[api+'/richmenu',post(entries[0].definition)]]){
  const f=fresh(),n=calls;await assert.rejects(()=>f(u,o));await assert.rejects(()=>f(api+'/info',get));assert.equal(calls,n);
 }
 const f=fresh();
 await f(api+'/richmenu/list',get);
 await f(api+'/richmenu',post(entries[0].definition));
 const n=calls;
 await assert.rejects(()=>f(api+'/richmenu',post(entries[0].definition)));
 await assert.rejects(()=>f(data+'/richmenu/'+id+'/content',req('POST',Buffer.alloc(128),'image/png')));
 assert.equal(calls,n);
 const g=fresh();await g(api+'/richmenu/list',get);const m=calls;
 await assert.rejects(()=>g(data+'/richmenu/'+old+'/content',req('POST',Buffer.alloc(128),'image/png')));assert.equal(calls,m);
 const h=fresh();await h(api+'/richmenu/list',get);await h(api+'/richmenu',post(entries[0].definition));const k=calls;
 await assert.rejects(()=>h(api+'/richmenu/alias',post({richMenuAliasId:entries[0].alias,richMenuId:id})));assert.equal(calls,k);
 const limit=fresh();for(let i=0;i<120;i++)await limit(api+'/info',get);const z=calls;
 await assert.rejects(()=>limit(api+'/info',get));assert.equal(calls,z);
 console.log('GEN54 fixed LINE transport: scope, prior IDs, terminal errors, alias order, call cap PASS');
}
if(require.main===module)verifyTransport().catch(e=>{console.error(e);process.exitCode=1});
module.exports={verifyTransport};
