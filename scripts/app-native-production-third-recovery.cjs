'use strict';
// GEN72 only. Authenticated retained one-version inventory after GEN69/71; exact run 6;
// two independent permits in the real event, two independent read/quota gates.
// No public mutation, no D1 writes, no replay, no synthetic dispatch context.
const ex=require('./app-native-production-initialization-execution.cjs');
const pkg=require('./app-native-production-initialization-package.cjs');
const tr=require('./app-native-production-initialization-transport.cjs');
const pre=require('./app-native-production-initialization-preflight.cjs');
const {createReadOnlyFetch,verifyEmptyPages}=require('./app-native-production-initialization-inspect.cjs');
const {buildPlan}=require('./app-native-production-schema.cjs');
const {configurationStatus}=require('./app-native-production-initialization-config.cjs');
const {spec}=require('./app-native-production-target.cjs');
const ack=require('./app-native-production-ack-reconcile.cjs');
const combo='recover-and-deploy-closed-version',activate='activate-recovered-third-version',approval='production-initialization-recover-and-deploy';
const repo='hitoriojisan52/zenryoku-smash-staging',secondRecord=7415019774;
const secondExpected=Object.freeze({kind:'zs-prod-recovered-version-witness-v2',revision:'99646f27884741f2120463cafc51927be29b98c0',targetHash:'de151acae789e817d8b40f764a45d36bd12142b61b1a1e8f2269c69f9d755667',runId:47358549563,versionHash:'b68fd417ef74fa27ef5e5560c5943986d73d166f930925c06cdad4711116be98',packageDigest:'505cd08df811078e189be6b3bb6b08b4722c29e33a70a6048fcdf38d295b6636',window:Object.freeze({from:1796395988,until:1796397788}),predecessorVersionHash:'0874bd2d6e1f342a49ce6b092e2cb9bb01c10529f197d402db9cd0829cfc3d41',commitment:'eac929bb3c47da69d921017e18b6cd44c7a05ba609eff0ef1cc430f1774cc2dc'});
const fail=c=>{throw Error('PRODUCTION_INIT_THIRD_NO_GO_'+c)};
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const caps=new WeakMap();
function assertThirdHistory(h,env,now){
 const p=h&&caps.get(h);
 if(!p||p.env!==env||p.revision!==env.GITHUB_SHA||p.runId!==env.GITHUB_RUN_ID||!Number.isFinite(now)||now<h.first.window.until*1000||now<h.second.window.until*1000)fail('HISTORY_CAP');
 return true;
}
// A successful exact read-only reconciliation proves the post-409 surface.
// The failed delete run is not itself accepted as a success witness.
const reconciliation=Object.freeze({id:47392136782,workflow:441169206,number:3,revision:'bed1dbe71f21a7a960a9289491f874c25b53a147',job:145248030715,conclusion:'success',name:'diagnose',path:'.github/workflows/app-native-production-version-reset-diagnostic.yml',step:'Reconcile retained version after partial deletion (management GET only)'});
const partial=Object.freeze({id:47390321741,workflow:441160028,number:4,revision:'8764cb8f27c9f86c6de55b589b5155f35c996989',job:145241637299,conclusion:'failure',name:'execute',path:'.github/workflows/app-native-production-version-reset.yml',step:'Execute separately approved two-version management operation'});
function verifyReconciliationRun(run,jobs,expected,currentRunId){
 if(![partial,reconciliation].includes(expected)||!Number.isSafeInteger(currentRunId)||expected.id>=currentRunId||run?.id!==expected.id||run.workflow_id!==expected.workflow||run.run_number!==expected.number||run.run_attempt!==1||run.event!=='workflow_dispatch'||run.head_branch!=='main'||run.head_sha!==expected.revision||![expected.path,expected.path+'@main',expected.path+'@refs/heads/main'].includes(run.path)||run.status!=='completed'||run.conclusion!==expected.conclusion||run.actor?.id!==357278270||run.actor?.login!=='hitoriojisan52'||run.repository?.id!==1459765623||run.head_repository?.id!==1459765623||jobs?.total_count!==1||!Array.isArray(jobs.jobs)||jobs.jobs.length!==1)fail('RECONCILIATION');
 const j=jobs.jobs[0];
 if(j.id!==expected.job||j.name!==expected.name||j.run_id!==expected.id||j.head_sha!==expected.revision||j.status!=='completed'||j.conclusion!==expected.conclusion||!Array.isArray(j.steps)||j.steps.filter(x=>x.name===expected.step&&x.status==='completed'&&x.conclusion===expected.conclusion).length!==1)fail('RECONCILIATION');
 return true;
}
async function readHistory({env,event,guard,proveMain,githubFetcher=fetch,clock=Date.now}){
 if(event?.inputs?.operation!==combo||event.inputs.witness_record!==String(secondRecord)||env.GITHUB_RUN_NUMBER!=='6'||env.ZS_APP_PROD_INITIALIZATION_APPROVAL!==approval||Number(env.GITHUB_RUN_ID)<=secondExpected.runId||clock()<secondExpected.window.until*1000||!await proveMain(env.GITHUB_SHA))fail('HISTORY_SCOPE');
 const get=async path=>{const r=await githubFetcher('https://api.github.com/repos/'+repo+path,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});if(r?.ok!==true||r.redirected!==false||r.headers.get('link'))fail('HISTORY_READ');return r.json()};
 const first=ack.ackResult,old=await get('/actions/runs/'+ack.prior.id);
 ack.validatePrior(old,await get('/actions/runs/'+ack.prior.id+'/jobs?per_page=100'));
 ack.verifyReconciliationRecord(await get('/issues/comments/'+ack.ackRecordId),await get('/actions/runs/'+first.reconciliationRun),await get('/actions/runs/'+first.reconciliationRun+'/jobs?per_page=100'));
 const c=await get('/issues/comments/'+secondRecord),second=ex.parseVersionWitnessRecord(c,secondRecord,secondExpected.revision,first.targetHash,clock());
 if(c.body!==JSON.stringify(secondExpected)||Date.parse(c.created_at)!==Date.parse('2026-12-04T14:53:41Z')||second.predecessorVersionHash!==first.versionHash||second.window.from<first.window.until)fail('HISTORY_WITNESS');
 const run=await get('/actions/runs/'+second.runId),jobs=await get('/actions/runs/'+second.runId+'/jobs?per_page=100');
 ex.verifyVersionRunEvidence(second,run,jobs,Number(env.GITHUB_RUN_ID),clock());
 if(run.run_number!==5||run.workflow_id!==439260421||Date.parse(run.updated_at)!==Date.parse('2026-12-04T14:53:18Z')||jobs.jobs[0]?.id!==145129528800||Date.parse(c.created_at)<Date.parse(run.updated_at)||await guard.verifyRecoveryPredecessor(run)!==true||!await proveMain(env.GITHUB_SHA))fail('HISTORY_RUN');
 for(const expected of [partial,reconciliation])verifyReconciliationRun(await get('/actions/runs/'+expected.id),await get('/actions/runs/'+expected.id+'/jobs?per_page=100'),expected,Number(env.GITHUB_RUN_ID));
 if(!await proveMain(env.GITHUB_SHA))fail('HISTORY_RUN');
 const result=Object.freeze({first,second:Object.freeze({...second,window:Object.freeze({...second.window})}),firstStart:ack.prior.start,firstEnd:ack.prior.end,secondEnd:Date.parse(run.updated_at)});
 caps.set(result,{env,revision:env.GITHUB_SHA,runId:env.GITHUB_RUN_ID});return result;
}
function createCombinedExecutor({env,event,read,proveMain,fetcher=fetch,githubFetcher=fetch,clock=Date.now,report=()=>{}}={}){
 if(event?.inputs?.operation!==combo||event.inputs.approval!==approval||env?.ZS_APP_PROD_INITIALIZATION_APPROVAL!==approval||env.GITHUB_RUN_NUMBER!=='6'||event.inputs.witness_record!==String(secondRecord)||!event.inputs.activation_record||event.inputs.activation_record===event.inputs.approval_record||event.inputs.closure_record||event.inputs.owner_ready==='true'||[read,proveMain,fetcher,githubFetcher,clock,report].some(x=>typeof x!=='function'))fail('SCOPE');
 if(Object.entries(configurationStatus(env)).some(([k,v])=>k!=='ZS_APP_PROD_TARGET_MANIFEST'&&v!=='present'))fail('CONFIG');
 let attempted=false;
 return async()=>{
  if(attempted)fail('REPEAT_NO_RETRY');attempted=true;
  const args={env,event,proveMain,fetcher:githubFetcher,clock};
  const g1=await ex.createExecutionGuard(args),g2=await ex.createExecutionGuard({...args,recordRole:'activation'});
  const targetHash=secondExpected.targetHash;
  await g1.verifyPreparation({operation:combo,targetHash});await g2.verifyPreparation({operation:activate,targetHash});
  const history=await readHistory({env,event,guard:g1,proveMain,githubFetcher,clock});
  const prepared=await require('./app-native-production-metadata.cjs').supplyVersionInputs({env,read,proveMain,fetcher,githubFetcher,verifyPreparation:()=>g1.verifyPreparation({operation:combo,targetHash})});
  if(prepared?.receiptMetadataVerified!==true||prepared.receiptHistoryVerified!==true||prepared.receiptLiveProbePerformed!==false||prepared.lineConsoleEvidenceVerified!==true||prepared.lineAuthenticationVerified!==false)fail('METADATA');
  const target=Object.freeze({...prepared.expectedTarget}),input=prepared.privateTarget,seed=env.ZS_APP_PROD_KEY_SEED,lineSecret=env.ZS_APP_PROD_LINE_LOGIN_CHANNEL_SECRET,ownerLineUserId=env.ZS_APP_PROD_OWNER_LINE_USER_ID;
  if(require('./app-native-production-initialization-runner.cjs').verifyPrivateInputs({env,privateTarget:input,expectedTarget:target,ownerLineUserId,lineSecret,seed})!==targetHash)fail('TARGET');
  const scope1={operation:combo,target},scope2={operation:activate,target};
  await g1.verifyPending(scope1);await g2.verifyPending(scope2);
  const plan=buildPlan(),base='https://api.cloudflare.com/client/v4/accounts/'+target.accountId,versions=base+'/workers/workers/'+target.workerId+'/versions',script=base+'/workers/scripts/'+spec.worker;
  const newGate=()=>{const g=createReadOnlyFetch(target.accountId,fetcher,plan,true);g.bindDatabase(target.databaseId);return g};
  const gate1=newGate();
  const inventory=async gate=>{const r=await gate.read(versions+'?page=1&per_page=100',{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.ZS_APP_PROD_BOOTSTRAP_TOKEN,accept:'application/json'},signal:AbortSignal.timeout(15000)});if(!r.ok||r.redirected!==false)fail('INVENTORY');return r.json()};
  const inv=await inventory(gate1);
  const secondId=Array.isArray(inv?.result)?inv.result.find(x=>uuid(x?.id)&&tr.versionHash(x.id)===history.second.versionHash)?.id:null;
  if(!uuid(secondId))fail('INVENTORY');
  tr.verifyInitialVersionInventory(inv,secondId,undefined,history.first.versionHash);
  const packArgs={input,line:prepared.line,ownerLineUserId,seed,lineSecret,mode:'active',read};
  const oldPack=h=>pkg.prepareInitializationPackage({...packArgs,input:{...input,revision:h.revision},from:h.window.from,until:h.window.until,now:h.window.from*1000});
  const firstPack=oldPack(history.first),secondPack=oldPack(history.second);
  if(firstPack.digest!==history.first.packageDigest)fail('FIRST_PACKAGE');
  pkg.verifyVersionWitness(history.second,{pack:secondPack,revision:history.second.revision,targetHash,versionId:secondId,seed,runId:history.second.runId});
  // The bounded quota+SQL check is repeated in each independently authorized phase.
  const checkPhase=async(gate,guard,operation,surface)=>{
   await guard.verifyPending({operation,target});
   const q=await pre.collectInitialWorkerQuota({env,target,operation,guard,proveMain,readSurface:surface,fetcher:gate.read,clock});
   if(q.worker.state!=='NO_DATA')await verifyEmptyPages({account:target.accountId,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,fetcher:gate.read});
   const inspect=pre.createInitialWorkerSchemaInspector({env,target,operation,guard,proveMain,plan,fetcher,clock,report});
   if((await inspect({quota:q.d1,databaseId:target.databaseId,initialQuota:q})).state!=='verified')fail('SCHEMA');
   report('PREFLIGHT_VERIFIED',{d1Reads:q.d1.rowsRead,d1Writes:q.d1.rowsWritten,workerRequests:q.worker.requests,workerState:q.worker.state||'observed'});
   return q;
  };
  const oldReads=new Set();let posted=false,authorized1=false,newId=null,newRead=false,body1=null;
  const scoped1=async(url,o)=>{
   if(o?.redirect!=='manual')fail('HTTP_SCOPE');
   if(o.method==='GET'&&o.body===undefined){
    const old=url===versions+'/'+secondId+'?include=modules'?secondId:null;
    if(old){if(posted||oldReads.has(old))fail('HTTP_SCOPE');oldReads.add(old);return fetcher(url,o)}
    if(newId!==null&&url===versions+'/'+newId+'?include=modules'){if(!posted||newRead)fail('HTTP_SCOPE');newRead=true;return fetcher(url,o)}
    return gate1.read(url,o);
   }
   if(o.method!=='POST'||url!==versions+'?deploy=false'||!authorized1||posted||oldReads.size!==1||body1===null||o.body!==body1)fail('HTTP_SCOPE');
   posted=true;body1=null;const resp=await fetcher(url,o);
   return {ok:resp.ok,redirected:resp.redirected,json:async()=>{const b=await resp.json(),id=b?.result?.id;if(b?.success===true&&uuid(id)&&tr.versionHash(id)!==history.first.versionHash&&id!==secondId)newId=id;return b}};
  };
  const transport1=tr.createTransport(env,'version',{fetcher:scoped1,proveMain,now:clock,report,authorizeMutation:async a=>{
   if(a.operation!==combo||ex.targetCommitment(a.target)!==targetHash)fail('MUTATION_SCOPE');
   await g2.verifyPending(scope2);await g1.consume(scope1);authorized1=true;return true;
  }});
  const surface1=()=>transport1.surface(secondId,undefined,history.first.versionHash);
  await surface1();const q1=await checkPhase(gate1,g1,combo,surface1);
  const now=clock(),from=Math.floor(now/1000),pack=pkg.prepareInitializationPackage({...packArgs,from,until:from+1800,now});
  body1=JSON.stringify(tr.buildClosedVersionRequest(pack,target.workerId).body);
  const created=await transport1.recoverThirdClosedVersion({pack,history,firstPack,secondPack,secondId,expectedTarget:target,quota:q1,seed});
  if(!posted||!authorized1||oldReads.size!==1||!newRead||!newId||created?.state!=='closed-version-verified')fail('CREATE_UNCONFIRMED');
  const witness=pkg.buildVersionWitness({pack,revision:env.GITHUB_SHA,targetHash,versionId:newId,seed,runId:Number(env.GITHUB_RUN_ID),predecessorVersionHash:history.second.versionHash,deletedVersionHash:history.first.versionHash});
  report('THIRD_VERSION_READBACK_DIAGNOSTIC',{revision:witness.revision,runId:witness.runId,versionHash:witness.versionHash,packageDigest:witness.packageDigest,window:witness.window});
  // No second mutation unless the new exact version was completely read back.
  pkg.assertInitializationWindow(pack,clock(),'activate');
  const gate2=newGate();
  let authorized2=false,activated=false,versionRead=false,contentRead=false,deploymentRead=false;
  const deployBody=JSON.stringify({strategy:'percentage',versions:[{version_id:newId,percentage:100}]});
  const scoped2=async(url,o)=>{
   if(o?.redirect!=='manual')fail('HTTP_SCOPE');
   if(o.method==='GET'&&o.body===undefined){
    if(url===versions+'/'+newId+'?include=modules'){if(activated||versionRead)fail('HTTP_SCOPE');versionRead=true;return fetcher(url,o)}
    if(url===script+'/content/v2'){if(!activated||contentRead)fail('HTTP_SCOPE');contentRead=true;return fetcher(url,o)}
    if(url===script+'/deployments'){if(!activated||deploymentRead)fail('HTTP_SCOPE');deploymentRead=true;return fetcher(url,o)}
    return gate2.read(url,o);
   }
   if(o.method!=='POST'||url!==script+'/deployments'||!authorized2||activated||!versionRead||o.body!==deployBody)fail('HTTP_SCOPE');
   activated=true;return fetcher(url,o);
  };
  const transport2=tr.createTransport(env,'activate',{fetcher:scoped2,proveMain,now:clock,report,authorizeMutation:async a=>{
   if(a.operation!==activate||ex.targetCommitment(a.target)!==targetHash)fail('MUTATION_SCOPE');
   pkg.assertInitializationWindow(pack,clock(),'activate');await g2.consume(scope2);authorized2=true;return true;
  }});
  const surface2=()=>transport2.surface(newId,witness.predecessorVersionHash,witness.deletedVersionHash);
  await surface2();const q2=await checkPhase(gate2,g2,activate,surface2);
  const result=await transport2.activateClosedVersion({pack,expectedTarget:target,versionId:newId,witness,seed,quota:q2,approval:'production-initialization-deploy'});
  if(!authorized2||!activated||!versionRead||!contentRead||!deploymentRead||result?.state!=='closed-deployment-verified'||result.publicationAllowed!==false)fail('ACTIVATION_UNCONFIRMED');
  const activationWitness=pkg.buildActivationWitness({versionWitness:witness,deploymentHash:result.deploymentHash,seed,runId:Number(env.GITHUB_RUN_ID)});
  return {...result,targetHash,versionWitness:witness,activationWitness,publicationAllowed:false};
 };
}
module.exports={createCombinedExecutor,readHistory,assertThirdHistory,secondExpected,secondRecord,combo,activate,approval,verifyReconciliationRun,reconciliation,partial};
