'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const {buildIsolatedFixture,localBatch}=require('../scripts/shared-role-isolated-fixture.cjs');
(async()=>{
 const {createIsolatedHandler,isolatedProvider,origin,scope}=await import('../d1-staging/app-native/shared-role-isolated-worker.mjs');
 const {createCredential,verifyCredential}=await import('../d1-staging/app-native/shared-role-credential-candidate.mjs');
 const {createAccessHandler,createLimitedHttpsHandler}=await import('../d1-staging/app-native/shared-role-isolated-access.mjs');
 const revision='a'.repeat(40),p=await buildIsolatedFixture(path.resolve(__dirname,'..'),{revision});let db=new DatabaseSync(':memory:');
 db.exec('PRAGMA foreign_keys=ON');localBatch(db,p.batch);
 const prior=global.fetch;global.fetch=async()=>{throw Error('TEST_NETWORK_FORBIDDEN')};
 let reads=0,rpc=0;
 const adapter={prepare(sql){const make=args=>({sql,args,bind:(...a)=>make(a),first:async()=>{reads++;return db.prepare(sql).get(...args)??null},all:async()=>({success:true,results:db.prepare(sql).all(...args)}),run:async()=>({success:true,meta:{changes:Number(db.prepare(sql).run(...args).changes)}})});return make([])},async batch(ss){db.exec('BEGIN');try{const out=ss.map(({sql,args})=>{const st=db.prepare(sql);return st.columns().length?{success:true,results:st.all(...args)}:{success:true,results:[],meta:{changes:Number(st.run(...args).changes)}}});db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e}}};
 const pepper='e'.repeat(64),verifier={async derive(v){rpc++;const {actor,nonce,expiresAt,...args}=v;return {state:'derived',record:await createCredential({...args,scope,pepper})}},async verify(v){rpc++;const {actor,nonce,expiresAt,...args}=v;return await verifyCredential({...args,scope,pepper})?{state:'verified',version:v.version}:{state:'rejected'}}};
 const env={ISOLATED_DB:adapter,ISOLATED_REVISION:revision,ISOLATED_GATE_KEY:'1'.repeat(64),ISOLATED_AUTH_KEY:'2'.repeat(64),ISOLATED_AUDIT_KEY:'3'.repeat(64),SHARED_ROLE_SERVICE_KEY:'4'.repeat(64),SHARED_CREDENTIAL_PEPPER:pepper,SHARED_CREDENTIAL_SCOPE:scope,SHARED_CREDENTIAL_OBJECT:{idFromName(n){assert.equal(n,'shared-credential-v1:'+scope);return n},get(n){assert.equal(n,'shared-credential-v1:'+scope);return verifier}}};
 const worker=createIsolatedHandler(revision),base={'authorization':'Bearer '+env.ISOLATED_GATE_KEY,'origin':origin,'sec-fetch-site':'same-origin','x-zs-request':'1','content-type':'application/json'};
 const call=(route,body={},headers={},e=env,method='POST')=>worker.fetch(new Request(origin+'/d1-app/v1/'+route,{method,headers:{...base,...headers},...(method==='POST'?{body:JSON.stringify(body)}:{})}),e);
 const status=async(p,n)=>{const r=await p;assert.equal(r.status,n);return r};
 const json=async(p,n=200)=>{const r=await status(p,n);return r.json()};
 const cookie=(r,name)=>r.headers.getSetCookie().map(x=>x.split(';')[0]).find(x=>x.startsWith(name+'='));
 try{
  await status(call('auth/liff/challenge',{}, {authorization:'Bearer wrong'}),404);
  await status(call('auth/liff/challenge',{}, {},{...env,APP_NATIVE_BFF_DB:adapter}),404);
  await status(call('auth/liff/challenge',{}, {},{...env,ISOLATED_AUTH_KEY:env.ISOLATED_GATE_KEY}),404);
  await status(call('auth/liff/challenge',{}, {},{...env,ISOLATED_REVISION:'b'.repeat(40)}),404);
  await status(call('auth/start'),404);await status(call('line/webhook'),404);
  await status(call('receipt/upload'),404);assert.equal(reads,0);assert.equal(rpc,0);
  const accessOrigin='https://zenryoku-smash-shared-role-isolated.fixture.workers.dev',audience='a'.repeat(64),ctx={access:{aud:audience}},aw=createAccessHandler(revision,{origin:accessOrigin,audience});
  const accessCall=(context,extra={},url=accessOrigin+'/d1-app/v1/auth/liff/challenge')=>aw.fetch(new Request(url,{method:'POST',headers:{...base,origin:accessOrigin,...extra},body:'{}'}),env,context);
  for(const [context,extra,url] of [[{},{}],[{access:{aud:'b'.repeat(64)}},{}],[{}, {'cf-access-jwt-assertion':'forged'}],[ctx,{origin}],[ctx,{},'https://other.example/d1-app/v1/auth/liff/challenge'],[ctx,{},accessOrigin+'/d1-app/v1/auth/liff/challenge?x=1']]){
   const denied=await status(accessCall(context,extra,url),404);assert.equal(denied.headers.has('x-zs-isolated-access'),false);
  }
  const wrong=await status(accessCall(ctx,{authorization:'Bearer wrong'}),404);assert.equal(wrong.headers.get('x-zs-isolated-access'),revision);assert.equal(reads,0);
  const ok=await status(accessCall(ctx,{'cf-access-client-id':'fictional','cf-access-client-secret':'fictional'}),200);assert.equal(ok.headers.get('x-zs-isolated-access'),revision);assert.ok(ok.headers.getSetCookie().length);assert.ok((await ok.json()).data.challenge);
  assert.equal(aw.scheduled(),undefined);
  assert.throws(()=>createAccessHandler(revision,{origin:'https://other.example',audience}),/ACCESS_CONFIG/);
  const {withAccessTransport,withLimitedHttpsTransport}=require('../scripts/shared-role-isolated-private-transport.cjs');
  const transport={gate:env.ISOLATED_GATE_KEY,origin:accessOrigin,audience,revision,clientId:'fictional.access',clientSecret:'f'.repeat(64),proveTarget:async()=>true};
  let calls=0;
  await assert.rejects(()=>withAccessTransport({...transport,fetcher:async(url,o)=>{calls++;assert.equal(url,accessOrigin+'/d1-app/v1/auth/liff/challenge');assert.equal(o.redirect,'manual');assert.equal(o.headers.get('cf-access-client-secret'),transport.clientSecret);return new Response(null,{status:403});}}),/RECONCILE/);assert.equal(calls,1);
  await assert.rejects(()=>withAccessTransport({...transport,proveTarget:async()=>false,fetcher:async()=>{calls++;}}),/TARGET/);assert.equal(calls,1);
  await assert.rejects(()=>withAccessTransport({...transport,origin:'https://other.example',fetcher:async()=>{calls++;}}),/ACCESS_SCOPE/);assert.equal(calls,1);
  console.log('GEN8 Access context/audience/origin, independent gate, fixture response witness, edge denial/redirect non-retry PASS (simulated Access)');
  assert.equal((await isolatedProvider('https://api.line.me/v2/bot/message/push',{method:'POST',redirect:'manual'})).status,401);
  assert.equal((await isolatedProvider('https://example.com',{method:'GET',redirect:'manual'})).status,401);
  db.exec('CREATE TABLE zs_app_business_stage_guard(x)');
  await status(call('auth/liff/challenge'),503);db.exec('DROP TABLE zs_app_business_stage_guard');
  async function login(role,n,accessRole=role){
   const r=await status(call('auth/liff/challenge'),200),b=cookie(r,'__Host-zs_app_browser'),challenge=(await r.json()).data.challenge;
   assert.ok(b);const s=await status(call('auth/liff/exchange',{challenge,idToken:'iso.'+role+'.'+n.repeat(32),accessToken:'iso-'+accessRole+'-'+n.repeat(32)},{cookie:b}),role===accessRole?200:401);
   if(role!==accessRole)return;
   const pair=b+'; '+cookie(s,'__Host-zs_app_session'),j=await json(call('auth/session',{}, {cookie:pair},env,'GET'));
   assert.equal(j.data.authenticated,true);assert.equal(j.data.active,true);
   return {cookie:pair,'x-csrf-token':j.data.csrfToken};
  }
  await login('owner','a','member');
  const owner=await login('owner','b'),member=await login('member','c');
  assert.equal((await json(call('shared-role/status',{},owner))).data.setupAvailable,true);
  assert.equal((await json(call('shared-role/status',{},member))).data.setupAvailable,false);
  await status(call('shared-role/setup',{pin:'01020304',confirm:'01020304',master:'fictional-master-only'},member),403);
  await status(call('shared-role/setup',{pin:'01020304',confirm:'01020304',master:'fictional-master-only'},{...owner,'x-csrf-token':'bad'}),403);
  assert.equal((await json(call('shared-role/setup',{pin:'01020304',confirm:'01020304',master:'fictional-master-only'},owner))).data.configured,true);
  const begin=(await json(call('shared-role/begin',{to:'developer'},member))).data;
  await status(call('shared-role/confirm',{...begin,secret:'01020304'},owner),409);
  assert.equal((await json(call('shared-role/confirm',{...begin,secret:'01020304'},member))).data.role,'developer');
  await status(call('shared-role/confirm',{...begin,secret:'01020304'},member),409);
  assert.equal((await json(call('shared-role/status',{},member))).data.role,'developer');
  assert.equal(worker.scheduled(),undefined);
  assert.equal(db.prepare('SELECT balance_yen FROM ledger_rows').get().balance_yen,0);
  console.log('GEN174 private isolated BFF: gate/marker/foreign binding refusal, real LIFF challenge+exchange via fake provider, CSRF and shared setup/switch/replay PASS (mock DO)');
  // A fresh fictional fixture exercises the unchanged fixed 34-call scenario
  // through both new Access adapters. Context and credential object are mocks;
  // the existing local workerd test separately covers real SQLite DO locking.
  db.close();db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');localBatch(db,p.batch);
  const failures=new Map(),originalVerify=verifier.verify;
  verifier.verify=async v=>{
   if((failures.get(v.actor)||0)>=5)return {state:'person_locked'};
   const result=await originalVerify(v);
   if(result.state==='rejected')failures.set(v.actor,(failures.get(v.actor)||0)+1);
   else if(result.state==='verified')failures.delete(v.actor);
   return result;
  };
  let accessRequests=0,proofs=0;
  const result=await withAccessTransport({...transport,proveTarget:async target=>{proofs++;assert.deepEqual(target,{origin:accessOrigin,audience,revision});return true;},fetcher:async(url,o)=>{
   accessRequests++;assert.equal(new URL(url).origin,accessOrigin);assert.equal(o.redirect,'manual');assert.equal(o.headers.get('cf-access-client-id'),transport.clientId);assert.equal(o.headers.get('cf-access-client-secret'),transport.clientSecret);
   return aw.fetch(new Request(url,o),env,ctx);
  }});
  const {runtimePostimageSql,verifyRuntimePostimage}=require('../scripts/shared-role-isolated-scenario-core.cjs');
  assert.equal(result.calls,34);assert.equal(accessRequests,34);assert.equal(proofs,2);assert.equal(result.scenarioCompleted,true);
  assert.equal(verifyRuntimePostimage(db.prepare(runtimePostimageSql).get()),true);
  console.log('GEN8 complete fixed 34-call Access scenario and exact fictional postimage PASS (mock Access context/DO, no remote access)');
  db.close();db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');localBatch(db,p.batch);failures.clear();
  const hw=createLimitedHttpsHandler(revision,{origin:accessOrigin});
  const start=Date.now(),window=start+':'+(start+120000),he={...env,ISOLATED_HTTPS_WINDOW:window};
  const hcall=(e,extra={},url=accessOrigin+'/d1-app/v1/auth/liff/challenge')=>hw.fetch(new Request(url,{method:'POST',headers:{...base,origin:accessOrigin,...extra},body:'{}'}),e);
  const beforeReads=reads,beforeRpc=rpc;
  for(const e of [env,{...he,ISOLATED_HTTPS_WINDOW:'closed'},{...he,ISOLATED_HTTPS_WINDOW:(start-120001)+':'+(start-1)},{...he,ISOLATED_HTTPS_WINDOW:(start+10000)+':'+(start+130000)},{...he,ISOLATED_HTTPS_WINDOW:start+':'+(start+120001)}]){
   const r=await status(hcall(e),404);assert.equal(r.headers.has('x-zs-isolated-https'),false);
  }
  await status(hcall(he,{authorization:'Bearer wrong'}),404);
  await status(hcall(he,{},'https://other.example/d1-app/v1/auth/liff/challenge'),404);
  await status(hcall(he,{},accessOrigin+'/d1-app/v1/line/webhook'),404);
  await status(hcall({...he,APP_NATIVE_BFF_DB:adapter}),404);
  assert.equal(reads,beforeReads);assert.equal(rpc,beforeRpc);
  let count=0,checks=0;
  const opts={gate:env.ISOLATED_GATE_KEY,origin:accessOrigin,revision,window,proveTarget:async target=>{checks++;assert.deepEqual(target,{origin:accessOrigin,revision,window});return true;}};
  const final=await withLimitedHttpsTransport({...opts,fetcher:async(url,o)=>{
   count++;assert.equal(o.headers.has('cf-access-client-id'),false);assert.equal(o.headers.has('cf-access-client-secret'),false);assert.equal(o.redirect,'manual');
   return hw.fetch(new Request(url,o),he);
  }});
  assert.equal(final.calls,34);assert.equal(count,34);assert.equal(checks,2);assert.equal(verifyRuntimePostimage(db.prepare(runtimePostimageSql).get()),true);
  await assert.rejects(()=>withLimitedHttpsTransport({...opts,window:(start-120001)+':'+(start-1),fetcher:async()=>{count++;}}),/HTTPS_WINDOW/);
  await assert.rejects(()=>withLimitedHttpsTransport({...opts,clientSecret:'f'.repeat(64),fetcher:async()=>{count++;}}),/HTTPS_SCOPE/);assert.equal(count,34);
  assert.equal(hw.scheduled(),undefined);
  console.log('GEN9 limited HTTPS: closed/early/expired/wrong origin/foreign binding/gate refusal before D1 or DO; exact 34-call fixture and postimage PASS (mock DO, no remote)');
 }finally{global.fetch=prior;db.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
