'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {buildIsolatedFixture}=require('../scripts/shared-role-isolated-fixture.cjs');
const {materializeIsolatedBundle,secretNames,cls,scope,dummyDb}=require('../scripts/shared-role-isolated-package.cjs');
const {inventorySql,inventoryDigest}=require('../scripts/shared-role-stage-package.cjs');
(async()=>{
 const root=path.resolve(__dirname,'..'),runtimeDir=process.env.ZS_OFFLINE_RUNTIME_DIR,revision='a'.repeat(40);
 assert.ok(path.isAbsolute(runtimeDir||''));
 const {Miniflare,convertV4MiniflareOptions}=require(require.resolve('miniflare',{paths:[runtimeDir]}));
 assert.equal(typeof convertV4MiniflareOptions,'function');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-isolated-runtime-'));
 let mf,external=0;
 const origin='https://shared-role-isolated.invalid',keys=Object.fromEntries(secretNames.map((k,i)=>[k,String(i+1).repeat(64)]));
 const base={authorization:'Bearer '+keys.ISOLATED_GATE_KEY,origin,'sec-fetch-site':'same-origin','x-zs-request':'1','content-type':'application/json'};
 try{
  const art=materializeIsolatedBundle({root,dir,runtimeDir,revision});
  assert.equal(art.deploymentAllowed,false);assert.equal(art.config.workers_dev,false);assert.equal(art.config.preview_urls,false);assert.equal(art.config.d1_databases[0].database_id,dummyDb);
  assert.deepEqual(art.config.migrations,[{tag:'isolated-shared-role-sqlite-v1',new_sqlite_classes:[cls]}]);
  const accessDir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-isolated-access-build-'));
  try{
   const origin='https://zenryoku-smash-shared-role-isolated.fixture.workers.dev',audience='a'.repeat(64);
   const candidate=materializeIsolatedBundle({root,dir:accessDir,runtimeDir,revision,access:{origin,audience}});
   assert.equal(candidate.accessProtectedCandidate,true);assert.equal(candidate.deploymentAllowed,false);
   assert.equal(candidate.config.workers_dev,false);assert.equal(candidate.config.preview_urls,false);
   assert.equal(candidate.source.includes(origin),true);assert.equal(candidate.source.includes(audience),true);
   assert.equal(candidate.source.includes('x-zs-isolated-access'),true);
   assert.deepEqual(candidate.config.d1_databases,art.config.d1_databases);
   assert.deepEqual(candidate.config.durable_objects,art.config.durable_objects);
   assert.equal(Object.hasOwn(candidate.config,'workflows'),false);
   console.log('GEN8 Access-only bundle dry-run, existing isolated bindings, no Workflow binding PASS');
  }finally{fs.rmSync(accessDir,{recursive:true,force:true});}
  const httpsDir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-isolated-https-build-'));
  try{
   const origin='https://zenryoku-smash-shared-role-isolated.fixture.workers.dev';
   const candidate=materializeIsolatedBundle({root,dir:httpsDir,runtimeDir,revision,httpsOrigin:origin});
   assert.equal(candidate.limitedHttpsCandidate,true);assert.equal(candidate.accessProtectedCandidate,false);assert.equal(candidate.deploymentAllowed,false);
   assert.equal(candidate.config.workers_dev,false);assert.equal(candidate.config.preview_urls,false);assert.equal(candidate.config.vars.ISOLATED_HTTPS_WINDOW,'closed');
   assert.equal(candidate.source.includes('x-zs-isolated-https'),true);
   assert.deepEqual(candidate.config.d1_databases,art.config.d1_databases);assert.deepEqual(candidate.config.durable_objects,art.config.durable_objects);
   assert.equal(Object.hasOwn(candidate.config,'workflows'),false);
   console.log('GEN9 limited HTTPS bundle dry-run, closed window, no Workflow binding PASS');
  }finally{fs.rmSync(httpsDir,{recursive:true,force:true});}
  const fixture=await buildIsolatedFixture(root,{revision});
  const start=async()=>{
   // The pinned Wrangler includes Miniflare v5: use the official converter,
   // a single explicit module manifest and the new shared persistence root.
   const opts=convertV4MiniflareOptions({name:'zs-isolated-local',modules:true,script:art.source,compatibilityDate:'2026-11-24',host:'127.0.0.1',port:0,upstream:origin,cf:false,unsafeRegisterWorker:false,
    bindings:{...keys,ISOLATED_REVISION:revision,SHARED_CREDENTIAL_SCOPE:scope},d1Databases:{ISOLATED_DB:dummyDb},durableObjects:{SHARED_CREDENTIAL_OBJECT:{className:cls,useSQLite:true}},resourcePersistencePath:path.join(dir,'state'),
    outboundService:async()=>{external++;return new Response(null,{status:503})}});
   assert.equal(opts.workers.length,1);
   assert.equal(opts.resourcePersistencePath,path.join(dir,'state'));
   const worker=opts.workers[0];
   assert.equal(worker.config.manifest.modules[worker.config.manifest.mainModule].contents,art.source);
   assert.equal(worker.config.exports[cls].storage,'sqlite');
   assert.equal(worker.config.env.ISOLATED_DB.type,'d1');
   assert.equal(worker.dev.outboundService.type,'fetcher');
   assert.equal(opts.enableDevRegistry,false);
   mf=new Miniflare(opts);
   await mf.ready;
   return await mf.getD1Database('ISOLATED_DB');
  };
  let db=await start();
  const call=(route,body={},headers={},method='POST')=>mf.dispatchFetch(origin+'/d1-app/v1/'+route,{method,headers:{...base,...headers},...(method==='POST'?{body:JSON.stringify(body)}:{})});
  const status=async(p,n)=>{const r=await p;assert.equal(r.status,n);return r};
  const json=async(p,n=200)=>(await status(p,n)).json();
  const cookie=(r,name)=>r.headers.getSetCookie().map(x=>x.split(';')[0]).find(x=>x.startsWith(name+'='));
  await status(call('auth/liff/challenge'),503); // blank database is closed
  const init=await db.batch(fixture.batch.map(x=>db.prepare(x.sql).bind(...x.params)));
  assert.equal(init.length,fixture.batch.length);assert.ok(init.every(x=>x.success===true));
  assert.equal(inventoryDigest((await db.prepare(inventorySql).all()).results),fixture.inventoryDigest);
  await status(call('auth/liff/challenge',{}, {authorization:'Bearer wrong'}),404);
  await status(call('line/webhook'),404);await status(call('receipt/upload'),404);
  async function login(role,n){
   const r=await status(call('auth/liff/challenge'),200),b=cookie(r,'__Host-zs_app_browser'),challenge=(await r.json()).data.challenge;
   assert.ok(b);
   const s=await status(call('auth/liff/exchange',{challenge,idToken:'iso.'+role+'.'+n.repeat(32),accessToken:'iso-'+role+'-'+n.repeat(32)},{cookie:b}),200);
   const session=cookie(s,'__Host-zs_app_session');assert.ok(session);
   const pair=b+'; '+session,j=await json(call('auth/session',{}, {cookie:pair},'GET'));
   assert.equal(j.data.authenticated,true);assert.equal(j.data.active,true);
   return {cookie:pair,'x-csrf-token':j.data.csrfToken};
  }
  const owner=await login('owner','a'),member=await login('member','b'),pin='01020304',master='fictional-master-only';
  assert.equal((await json(call('shared-role/status',{},owner))).data.setupAvailable,true);
  await status(call('shared-role/setup',{pin,confirm:pin,master},member),403);
  assert.equal((await json(call('shared-role/setup',{pin,confirm:pin,master},owner))).data.configured,true);
  const begin=(await json(call('shared-role/begin',{to:'developer'},member))).data;
  await status(call('shared-role/confirm',{...begin,secret:pin},owner),409);
  assert.equal((await json(call('shared-role/confirm',{...begin,secret:pin},member))).data.role,'developer');
  await status(call('shared-role/confirm',{...begin,secret:pin},member),409);
  // Five definite failed verifications lock the actor in the real SQLite DO.
  // Each request is new; neither the DB session nor the DO is mocked.
  for(let i=0;i<5;i++){
   const b=(await json(call('shared-role/begin',{to:'member'},member))).data;
   await status(call('shared-role/confirm',{...b,secret:'01020305'},member),403);
  }
  const locked=(await json(call('shared-role/begin',{to:'member'},member))).data;
  await status(call('shared-role/confirm',{...locked,secret:pin},member),429);
  await mf.dispose();mf=null;db=await start();
  assert.equal((await json(call('shared-role/status',{},member))).data.role,'developer');
  const after=(await json(call('shared-role/begin',{to:'member'},member))).data;
  await status(call('shared-role/confirm',{...after,secret:pin},member),429);
  assert.equal((await db.prepare('SELECT balance_yen FROM ledger_rows').first()).balance_yen,0);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM operation_audit WHERE operation='developer.shared_denied'").first()).n,5);
  assert.equal(external,0);
  console.log('GEN175 local workerd: bundled private BFF + local D1 + real SQLite DO, setup/switch/denial/lock/restart, zero outbound PASS; actual Cloudflare not exercised');
 }finally{if(mf)await mf.dispose();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
