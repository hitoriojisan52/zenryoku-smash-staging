import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectIdentity} from './miniapp-proof.mjs';
const channelId='1234567890', sub='U'+'1'.repeat(32), t=2000000000;
const claims={iss:'https://access.line.me',aud:channelId,sub,iat:t-10,exp:t+60};
const record={name:'検証会員',role:'duty',active:true,lineId:sub};
function ops({patch={}, user=record, token='a.b.c', status=200, failure=false, id=channelId}={}){
 let reads=0;
 const run=()=>inspectIdentity({idToken:token,channelId:id,now:()=>t*1000,
  fetchImpl:async (url,init)=>{
   assert.equal(url,'https://api.line.me/oauth2/v2.1/verify');
   assert.equal(init.method,'POST');assert.equal(init.body.get('client_id'),channelId);
   if(failure)throw Error('transport');
   return {status,json:async()=>({...claims,...patch})};
  },
  lookup:async subject=>{reads++;assert.equal(subject,sub);return user;}
 });
 return {run,reads:()=>reads};
}
test('only verified subject is read; response contains display fields only',async()=>{
 const o=ops();assert.deepEqual(await o.run(),{state:'matched',member:{name:'検証会員',role:'duty'}});assert.equal(o.reads(),1)
});
for(const [name,opts,state] of [
 ['wrong audit audience',{patch:{aud:'999999'}},'not_authenticated'],
 ['expired',{patch:{exp:t}},'not_authenticated'],
 ['future issue time',{patch:{iat:t+100}},'not_authenticated'],
 ['wrong issuer',{patch:{iss:'https://example.org'}},'not_authenticated'],
 ['invalid subject',{patch:{sub:'x'}},'not_authenticated'],
 ['malformed token',{token:'no'},'not_authenticated'],
 ['LINE refusal',{status:400},'not_authenticated'],
 ['LINE down',{failure:true},'unavailable'],
 ['no channel',{id:''},'unavailable']
])test(name,async()=>{const o=ops(opts);assert.deepEqual(await o.run(),{state});assert.equal(o.reads(),0)});
test('unknown or inactive member never receives identity details',async()=>{
 for(const user of [null,{...record,active:false}]){
  const o=ops({user});assert.deepEqual(await o.run(),{state:'no_match'});
 }
});
test('role is read fresh and not cached',async()=>{
 for(const role of ['member','duty','admin','developer']){
  const o=ops({user:{...record,role}});assert.equal((await o.run()).member.role,role);
 }
});
import {observeLaunch} from './launch.mjs';
test('browser without existing login does not trigger interactive login or API calls',async()=>{
 let init;
 const sdk={init:async x=>{init=x},isInClient:()=>false,isLoggedIn:()=>false,
  login:()=>assert.fail('must not prompt login'),getIDToken:()=>assert.fail('no active session')};
 assert.deepEqual(await observeLaunch(sdk,'1234567890-Ab12',()=>assert.fail('no API call')),{state:'login_required',environment:'外部ブラウザ'});
 assert.equal(init.withLoginOnExternalBrowser,false);
});
test('LINE startup sends the SDK token only to the injected same-origin verifier',async()=>{
 const sdk={init:async()=>{},isInClient:()=>true,isLoggedIn:()=>true,getIDToken:()=>'a.b.c'};
 assert.deepEqual(await observeLaunch(sdk,'1234567890-Ab12',async t=>{assert.equal(t,'a.b.c');return {state:'no_match'}}),{state:'no_match',environment:'LINE内'});
});
