'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {Miniflare,convertV4MiniflareOptions}=require(require.resolve('miniflare',{paths:[process.argv[3]]}));
const {runWorkflow,NAME,INSTANCE,REVISION,DDL,ARM,READ,CALLS,WINDOW_MS,stepConfig}=require('../scripts/shared-role-isolated-workflow-engine.cjs');
const {runtimePostimageSql,verifyRuntimePostimage}=require('../scripts/shared-role-isolated-scenario-core.cjs');
const artifact=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const ORIGIN='https://shared-role-isolated.invalid';
const secretNames=['ISOLATED_GATE_KEY','ISOLATED_AUTH_KEY','ISOLATED_AUDIT_KEY','SHARED_ROLE_SERVICE_KEY','SHARED_CREDENTIAL_PEPPER'];
const keys=Object.fromEntries(secretNames.map(k=>[k,crypto.randomBytes(32).toString('hex')]));
const dummyDb='11111111-1111-4111-8111-111111111111';
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-workflow-'));
 let mf,external=0,phase='BOOT';
 try{
  const opts=convertV4MiniflareOptions({name:'zs-workflow-offline',modules:true,script:artifact.bundle.source,compatibilityDate:'2026-11-24',host:'127.0.0.1',port:0,upstream:ORIGIN,cf:false,unsafeRegisterWorker:false,bindings:{...keys,ISOLATED_REVISION:REVISION,SHARED_CREDENTIAL_SCOPE:'zs-shared-isolated-v1'},d1Databases:{ISOLATED_DB:dummyDb},durableObjects:{SHARED_CREDENTIAL_OBJECT:{className:'SharedCredentialObjectCandidate',useSQLite:true}},resourcePersistencePath:path.join(dir,'state'),outboundService:async()=>{external++;return new Response(null,{status:503})}});
  mf=new Miniflare(opts);await mf.ready;const db=await mf.getD1Database('ISOLATED_DB');
  phase='FIXTURE';await db.batch(artifact.fixture.body.batch.map(x=>db.prepare(x.sql).bind(...x.params)));await db.prepare(DDL).run();
  const clock=()=>1700000000000;
  const deadline=clock()+WINDOW_MS;await db.prepare(ARM).bind(INSTANCE,REVISION,deadline).run();
  const event={instanceId:INSTANCE,workflowName:NAME,payload:{revision:REVISION}},env={ISOLATED_REVISION:REVISION,ISOLATED_GATE_KEY:keys.ISOLATED_GATE_KEY,ISOLATED_DB:db};
  const cache=new Map();let calls=0,steps=0;
  const invoke=async req=>{calls++;return mf.dispatchFetch(req.url,{method:req.method,headers:req.headers,...(req.method==='POST'?{body:await req.text()}:{}),redirect:'manual'})};
  const makeStep=(store,lose)=>({do:async(name,config,fn)=>{
   assert.deepEqual(config,stepConfig);assert.equal(config.retries.limit,0);
   if(store.has(name))return structuredClone(store.get(name));steps++;
   const result=await fn();if(lose===name)throw Error('lost result');
   store.set(name,structuredClone(result));return result;
  }});
  const options={event,env,invoke,nonRetryable:x=>Error(x),clock};
  phase='RUN';const result=await runWorkflow({...options,step:makeStep(cache)});
  assert.equal(calls,CALLS);assert.equal(steps,36);assert.equal(result.postimageVerified,true);assert.equal(result.additionalUseAllowed,false);
  assert.equal((await db.prepare(READ).first()).state,'completed');verifyRuntimePostimage(await db.prepare(runtimePostimageSql).first());
  for(const [name,v] of cache)if(name.startsWith('fixed-call-')){assert.deepEqual(Object.keys(v).sort(),['cipher','iv']);assert.ok(v.cipher.length<=43712);assert.ok(!JSON.stringify(v).includes('Set-Cookie'))}
  phase='REPLAY';assert.deepEqual(await runWorkflow({...options,step:makeStep(cache)}),result);assert.equal(calls,CALLS);assert.equal(steps,36);
  await assert.rejects(runWorkflow({...options,step:makeStep(new Map())}),/RECONCILE/);assert.equal(calls,CALLS);
  const missing=new Map(cache);missing.delete('fixed-call-01');await assert.rejects(runWorkflow({...options,step:makeStep(missing)}),/RECONCILE/);assert.equal(calls,CALLS);
  const tampered=new Map(cache),record=tampered.get('fixed-call-02');tampered.set('fixed-call-02',{...record,cipher:(record.cipher[0]==='A'?'B':'A')+record.cipher.slice(1)});
  await assert.rejects(runWorkflow({...options,step:makeStep(tampered)}));assert.equal(calls,CALLS);
  await assert.rejects(runWorkflow({...options,event:{...event,instanceId:'wrong'},step:makeStep(new Map())}),/EVENT/);
  await assert.rejects(runWorkflow({...options,event:{...event,payload:{revision:REVISION,extra:true}},step:makeStep(new Map())}),/EVENT/);
  assert.equal(external,0);
  // Fresh fixture is unnecessary for fail-closed fence-only negative checks:
  // these branches must reject before any handler invocation.
  phase='NEGATIVE';await db.prepare("UPDATE zs_isolated_workflow_fence SET state='armed',next_step=0,deadline_ms=? WHERE slot=1").bind(clock()-1).run();
  await assert.rejects(runWorkflow({...options,step:makeStep(new Map())}),/RECONCILE/);assert.equal(calls,CALLS);
  await db.prepare("UPDATE zs_isolated_workflow_fence SET state='armed',next_step=0,deadline_ms=? WHERE slot=1").bind(deadline).run();
  const lost=new Map();await assert.rejects(runWorkflow({...options,invoke:async()=>{throw Error('response unknown')},step:makeStep(lost)}),/RECONCILE/);
  assert.equal((await db.prepare(READ).first()).next_step,-1);
  await assert.rejects(runWorkflow({...options,step:makeStep(lost)}),/RECONCILE/);assert.equal(calls,CALLS);
  console.log('GEN196 Workflow engine PASS '+JSON.stringify({calls:CALLS,steps:36,postimageVerified:true,cacheReplayNoCalls:true,lostResultNoResend:true,encryptedState:true,external}));
 }catch(e){console.error('GEN196_WORKFLOW_PHASE '+phase);throw e;}finally{if(mf)await mf.dispose();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(/^ISOLATED_WORKFLOW_[A-Z_]+$/.test(e?.message)?e.message:'GEN196_WORKFLOW_OFFLINE_FAILED');process.exitCode=1});
