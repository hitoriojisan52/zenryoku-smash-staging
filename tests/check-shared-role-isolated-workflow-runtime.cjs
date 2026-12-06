'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const [artifactPath,runtimeDir,workflowPath]=process.argv.slice(2);
const {Miniflare,convertV4MiniflareOptions}=require(require.resolve('miniflare',{paths:[runtimeDir]}));
const {NAME,INSTANCE,REVISION,DDL,ARM,READ,CALLS,WINDOW_MS}=require('../scripts/shared-role-isolated-workflow-engine.cjs');
const {runtimePostimageSql,verifyRuntimePostimage}=require('../scripts/shared-role-isolated-scenario-core.cjs');
const artifact=JSON.parse(fs.readFileSync(artifactPath,'utf8')),bundle=JSON.parse(fs.readFileSync(workflowPath,'utf8'));
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-workflow-real-local-'));
 let mf,external=0,phase='BOOT',lastStatus;
 try{
  assert.equal(bundle.originalDigest,artifact.bundle.digest);
  assert.equal(crypto.createHash('sha256').update(bundle.source).digest('hex'),bundle.digest);
  const keys=Object.fromEntries(['ISOLATED_GATE_KEY','ISOLATED_AUTH_KEY','ISOLATED_AUDIT_KEY','SHARED_ROLE_SERVICE_KEY','SHARED_CREDENTIAL_PEPPER'].map(k=>[k,crypto.randomBytes(32).toString('hex')]));
  const opts=convertV4MiniflareOptions({name:'zs-workflow-real-local',modules:true,script:bundle.source,compatibilityDate:'2026-11-24',host:'127.0.0.1',port:0,cf:false,unsafeRegisterWorker:false,
   bindings:{...keys,ISOLATED_REVISION:REVISION,SHARED_CREDENTIAL_SCOPE:'zs-shared-isolated-v1'},d1Databases:{ISOLATED_DB:'11111111-1111-4111-8111-111111111111'},
   durableObjects:{SHARED_CREDENTIAL_OBJECT:{className:'SharedCredentialObjectCandidate',useSQLite:true}},
   workflows:{LOCAL_WORKFLOW:{name:NAME,className:'SharedRoleIsolatedWorkflow',stepLimit:100}},
   resourcePersistencePath:path.join(dir,'state'),outboundService:async()=>{external++;return new Response(null,{status:503})}});
  mf=new Miniflare(opts);await mf.ready;
  const db=await mf.getD1Database('ISOLATED_DB'),env=await mf.getBindings(),workflow=env.LOCAL_WORKFLOW;
  phase='FIXTURE';await db.batch(artifact.fixture.body.batch.map(x=>db.prepare(x.sql).bind(...x.params)));await db.prepare(DDL).run();
  await db.prepare(ARM).bind(INSTANCE,REVISION,Date.now()+WINDOW_MS).run();
  phase='PUBLIC_CLOSED';assert.equal((await mf.dispatchFetch('https://shared-role-isolated.invalid/d1-app/v1/auth/session')).status,404);
  phase='WORKFLOW';const instance=await workflow.create({id:INSTANCE,params:{revision:REVISION}});
  assert.equal(instance.id,INSTANCE);
  const until=Date.now()+90000;
  for(;;){
   lastStatus=await instance.status();
   if(['complete','errored','terminated'].includes(lastStatus.status))break;
   if(Date.now()>=until)throw Error('LOCAL_DEADLINE');
   await new Promise(resolve=>setTimeout(resolve,500));
  }
  if(lastStatus.status!=='complete'){const fence=await db.prepare(READ).first();console.log('GEN197_LOCAL_SAFE_DIAG '+JSON.stringify({status:lastStatus.status,fenceState:fence?.state,nextStep:fence?.next_step}));throw Error('WORKFLOW_TERMINAL')}
  assert.equal(lastStatus.output.calls,CALLS);assert.equal(lastStatus.output.checks,11);assert.equal(lastStatus.output.postimageVerified,true);assert.equal(lastStatus.output.oneShotConsumed,true);assert.equal(lastStatus.output.additionalUseAllowed,false);
  phase='POSTIMAGE';const fence=await db.prepare(READ).first();assert.equal(fence.state,'completed');assert.equal(fence.next_step,35);verifyRuntimePostimage(await db.prepare(runtimePostimageSql).first());
  assert.equal(external,0);
  console.log('GEN197 local Workflow runtime PASS '+JSON.stringify({calls:CALLS,steps:36,postimageVerified:true,publicClosed:true,external,terminal:'complete'}));
 }catch(e){console.error('GEN197_LOCAL_PHASE '+phase);throw e;}finally{if(mf)await mf.dispose();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(()=>{console.error('GEN197_WORKFLOW_LOCAL_FAILED');process.exitCode=1});
