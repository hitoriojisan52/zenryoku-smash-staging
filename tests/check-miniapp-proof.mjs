import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {handleMiniAppProof,MINI_APP_PROOF_PATH as path} from '../d1-staging/app-native/miniapp-proof-stage.mjs';
const origin='https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev';
const sub='U'+'a'.repeat(32);
const hash=createHash('sha256').update(sub).digest('hex');
const now=Math.floor(Date.now()/1000);
const windowFor=(digest=hash,from=now-60,to=now+300)=>[digest,from,to].join(':');
const claims={iss:'https://access.line.me',aud:'2013279510',iat:Math.floor(Date.now()/1000)-1,exp:Math.floor(Date.now()/1000)+300,sub};
const fetchImpl=async(url,opt)=>{
 assert.equal(url,'https://api.line.me/oauth2/v2.1/verify');
 assert.equal(opt.body.get('client_id'),'2013279510');
 assert.equal(opt.redirect,'manual');
 assert.equal(opt.headers['content-type'],'application/x-www-form-urlencoded');
 return Response.json(claims);
};
const request=(body={idToken:'first.second.third'},src=origin)=>new Request(origin+path+'/inspect',{method:'POST',headers:{origin:src,'content-type':'application/json'},body:JSON.stringify(body)});
const forbiddenDb={prepare(){assert.fail('unauthorized DB read');}};
test('staging page loads without data; other origin and paths closed',async()=>{
 const html=await handleMiniAppProof(new Request(origin+path+'?liff.state=%2F'));
 assert.equal(html.status,200);assert.match(await html.text(),/会員・権限照合/);
 assert.equal(html.headers.get('referrer-policy'),'no-referrer');
 for(const url of ['https://production.example'+path,origin+path+'/bad']){
  assert.equal((await handleMiniAppProof(new Request(url))).status,404);
 }
});
test('origin, shape and body limit enforced before calling LINE',async()=>{
 const fail=()=>assert.fail('bad request reached LINE');
 for(const [req,status] of [[request(undefined,'https://other.example'),403],[request({idToken:'x',memberId:'ID'}),400],[request({idToken:'a'.repeat(13000)}),400]]){
  assert.equal((await handleMiniAppProof(req,{db:forbiddenDb,fetchImpl:fail})).status,status);
 }
});
test('verified identity never causes a member read without the matching tester binding',async()=>{
 for(const testerWindow of [undefined,hash,windowFor('0'.repeat(64)),windowFor(hash,now-60,now),
   windowFor(hash,now+60,now+120),windowFor(hash,now-60,now+1800),windowFor()+'\n',windowFor()+':extra']){
  const r=await handleMiniAppProof(request(),{fetchImpl,db:forbiddenDb,testerWindow});
  assert.deepEqual(await r.json(),{state:'identity_verified'});
 }
});
test('verified tester reads own name and currently effective role only',async()=>{
 let changes=0;
 const db={prepare(sql){
  assert.match(sql,/^SELECT.*duty_override.*WHERE m.line_user_id=\? AND m.active=1$/);
  return {bind(s){assert.equal(s,sub);return {async first(){return {display_name:'検証用',is_admin:0,duty:changes++};}};}};
 }};
 for(const role of ['member','duty']){
  const r=await handleMiniAppProof(request(),{fetchImpl,db,testerWindow:windowFor(),pinAuthority:true});
  assert.deepEqual(await r.json(),{state:'matched',member:{role,name:'検証用'}});
 }
});
test('different audience and expired tokens rejected before any member read',async()=>{
 for(const patch of [{aud:'2012771887'},{exp:1}]){
  const r=await handleMiniAppProof(request(),{fetchImpl:async()=>Response.json({...claims,...patch}),db:forbiddenDb,testerWindow:windowFor()});
  assert.deepEqual(await r.json(),{state:'not_authenticated'});
 }
});
test('served browser JS leaves login untouched and uses the fixed development shortcut on click',async()=>{
 const r=await handleMiniAppProof(new Request(origin+path+'/app.js'));
 const source=await r.text();
 for(const [loggedIn,state] of [[false,null],[true,'identity_verified'],[true,'verification_timeout']]){
 const nodes=new Map();let add;
 const document={getElementById(k){if(!nodes.has(k))nodes.set(k,{addEventListener(_,fn){add=fn;}});return nodes.get(k);}};
 const liff={
  init(o){assert.equal(o.liffId,'2013279510-9W7sLmMY');assert.equal(o.withLoginOnExternalBrowser,false);},
  isInClient:()=>true,isLoggedIn:()=>loggedIn,getIDToken:()=> 'first.second.third',
  login(){assert.fail('forced login');},
  createShortcutOnHomeScreen(o){assert.equal(o.url,'https://miniapp.line.me/2013279510-9W7sLmMY');}
 };
 await vm.runInNewContext(source,{document,window:{liff},AbortSignal,fetch:async(url,opt)=>{
  assert.equal(loggedIn,true);assert.equal(url,path+'/inspect');assert.equal(opt.credentials,'omit');
  return Response.json({state});
 }});
 if(state==='identity_verified'){assert.equal(nodes.get('auth').textContent,'LINE認証を確認');await add();}
 else {
  assert.equal(add,undefined);
  if(state==='verification_timeout'){
   assert.match(nodes.get('auth').textContent,/時間切れ/);
   assert.equal(nodes.get('runtime').textContent,'LINE内');
   assert.equal(nodes.get('member').textContent,'未実施');
  }
 }
 }
});

test('LINE timeout, denial and network failure never read a member',async()=>{
 for(const [expected,timeout,impl] of [
  ['verification_timeout',true,async()=>{throw new DOMException('aborted','TimeoutError');}],
  ['not_authenticated',false,async()=>new Response(null,{status:400})],
  ['unavailable',false,async()=>{throw new TypeError('network');}]
 ]){
  const real=AbortSignal.timeout;
  AbortSignal.timeout=(ms)=>{assert.equal(ms,12000);return timeout?AbortSignal.abort():real(ms);};
  try{
   const r=await handleMiniAppProof(request(),{fetchImpl:impl,db:forbiddenDb,testerWindow:windowFor(),pinAuthority:true});
   assert.deepEqual(await r.json(),{state:expected});
  }finally{AbortSignal.timeout=real;}
 }
});

test('staging-compatible LINE form request never follows a redirect',async()=>{
 let calls=0;
 const res=await handleMiniAppProof(request(),{db:forbiddenDb,testerWindow:windowFor(),pinAuthority:true,fetchImpl:async(url,opt)=>{
  calls++;
  assert.equal(url,'https://api.line.me/oauth2/v2.1/verify');
  assert.equal(opt.method,'POST');
  assert.equal(opt.redirect,'manual');
  assert.equal(opt.headers['content-type'],'application/x-www-form-urlencoded');
  assert.equal(opt.body.get('client_id'),'2013279510');
  return new Response(null,{status:307,headers:{Location:'https://redirect.invalid/'}});
 }});
 assert.equal(calls,1);
 assert.deepEqual(await res.json(),{state:'unavailable'});
});


test('a permit that expires during verification never reads a member record',async()=>{
 const realNow=Date.now;
 try {
  Date.now=()=>now*1000;
  const res=await handleMiniAppProof(request(),{db:forbiddenDb,
   testerWindow:windowFor(hash,now-60,now+120),fetchImpl:async()=>{
    Date.now=()=>(now+120)*1000;
    return Response.json(claims);
   }});
  assert.deepEqual(await res.json(),{state:'identity_verified'});
 } finally {Date.now=realNow;}
});
