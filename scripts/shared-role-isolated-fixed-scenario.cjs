'use strict';
// GEN187: fixed fictional scenario. No live entry point or credentials.
// CI runs this through the same private transport against the exact local bundle.
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {withPrivateTransport,ORIGIN}=require('./shared-role-isolated-private-transport.cjs');
const {fixedScenario,runtimePostimageSql,expectedRuntimePostimage,verifyRuntimePostimage}=require('./shared-role-isolated-scenario-core.cjs');
const check=(ok,code)=>{if(!ok)throw Error('ISOLATED_SCENARIO_'+code)};
async function runFixed({getPlatformProxy,gate,proveTarget}){
 let report;
 const transport=await withPrivateTransport({getPlatformProxy,gate,proveTarget,scenario:async call=>{report=await fixedScenario(call)}});
 check(report?.checks.length===11&&transport.scenarioCompleted===true&&transport.proxyDisposed===true,'COMPLETE');
 return {...transport,...report};
}
async function runFixedAndVerify({getPlatformProxy,gate,proveTarget,readPostimage}){
 check(typeof readPostimage==='function','POSTIMAGE_READER');
 const result=await runFixed({getPlatformProxy,gate,proveTarget});
 check(result.calls===34&&result.counters[200]===23&&result.counters[403]===7&&result.counters[404]===1&&result.counters[409]===2&&result.counters[429]===1,'COUNTERS');
 check(await proveTarget()===true,'POST_TARGET');
 const row=await readPostimage(runtimePostimageSql);
 verifyRuntimePostimage(row);
 check(await proveTarget()===true,'POST_TARGET');
 return {...result,postimageVerified:true};
}
module.exports={runFixed,fixedScenario,runFixedAndVerify,runtimePostimageSql,expectedRuntimePostimage,verifyRuntimePostimage};
if(require.main===module){(async()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
 const [artifactPath,runtimeDir]=process.argv.slice(2);
 const artifact=JSON.parse(fs.readFileSync(artifactPath,'utf8'));
 const {Miniflare,convertV4MiniflareOptions}=require(require.resolve('miniflare',{paths:[runtimeDir]}));
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-gen187-local-'));
 const keys=Object.fromEntries(['ISOLATED_GATE_KEY','ISOLATED_AUTH_KEY','ISOLATED_AUDIT_KEY','SHARED_ROLE_SERVICE_KEY','SHARED_CREDENTIAL_PEPPER'].map(k=>[k,crypto.randomBytes(32).toString('hex')]));
 const dummyDb='11111111-1111-4111-8111-111111111111';
 let mf,external=0,disposed=0,phase='BOOT';
 try{
  const opts=convertV4MiniflareOptions({name:'zs-gen187-local',modules:true,script:artifact.bundle.source,compatibilityDate:'2026-11-24',host:'127.0.0.1',port:0,upstream:ORIGIN,cf:false,unsafeRegisterWorker:false,
   bindings:{...keys,ISOLATED_REVISION:artifact.revision,SHARED_CREDENTIAL_SCOPE:'zs-shared-isolated-v1'},d1Databases:{ISOLATED_DB:dummyDb},
   durableObjects:{SHARED_CREDENTIAL_OBJECT:{className:'SharedCredentialObjectCandidate',useSQLite:true}},resourcePersistencePath:path.join(dir,'state'),
   outboundService:async()=>{external++;return new Response(null,{status:503})}});
  assert.equal(opts.enableDevRegistry,false);mf=new Miniflare(opts);await mf.ready;
  phase='INIT';const db=await mf.getD1Database('ISOLATED_DB');
  const ack=await db.batch(artifact.fixture.body.batch.map(x=>db.prepare(x.sql).bind(...x.params)));
  assert.equal(ack.length,artifact.fixture.statements);assert.ok(ack.every(x=>x.success===true));
  phase='SCENARIO';const result=await runFixedAndVerify({readPostimage:sql=>db.prepare(sql).first(),gate:keys.ISOLATED_GATE_KEY,proveTarget:async()=>true,getPlatformProxy:async()=>({env:{ISOLATED_TARGET:{fetch:async(url,init)=>{const res=await mf.dispatchFetch(url,init);console.log('GEN187_LOCAL_HTTP '+JSON.stringify({route:new URL(url).pathname,status:res.status}));return res;}}},dispose:async()=>{disposed++}})});phase='POSTIMAGE';
  assert.equal(disposed,1);assert.equal(external,0);assert.ok(result.calls<=40);assert.equal(result.postimageVerified,true);
  for(const k of Object.keys(expectedRuntimePostimage))assert.throws(()=>verifyRuntimePostimage({...expectedRuntimePostimage,[k]:-1}),/POSTIMAGE/);
  assert.throws(()=>verifyRuntimePostimage({...expectedRuntimePostimage,unexpected:1}),/POSTIMAGE/);
  assert.equal((await db.prepare('SELECT balance_yen FROM ledger_rows').first()).balance_yen,0);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM operation_audit WHERE operation='developer.shared_denied'").first()).n,6);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM members WHERE active=1 AND is_admin=1").first()).n,1);
  console.log('GEN187 fixed scenario local workerd PASS '+JSON.stringify({calls:result.calls,checks:result.checks,counters:result.counters,postimageVerified:result.postimageVerified,external}));
 }catch(e){console.error('GEN187_LOCAL_PHASE '+phase);throw e;}finally{if(mf)await mf.dispose();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(/^ISOLATED_SCENARIO_[A-Z_]+$/.test(e?.message)?e.message:'GEN187_LOCAL_FAILED');process.exitCode=1});}
