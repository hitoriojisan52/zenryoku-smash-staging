'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto'),p=require('./t01-transfer-cold-provider.cjs'),g=require('./t01-transfer-cold-gate.cjs'),{makeTransport}=require('./t01-transfer-cold-transport.cjs'),relay=require('./t01-transfer-local-relay.cjs'),runner={...require('./t01-transfer-runner.cjs'),...require('./t01-transfer-provider-adapter.cjs')};
const hash=x=>crypto.createHash('sha256').update(x).digest('hex'),fail=x=>{throw Error('T01_SMOKE_ENTRY_'+x)},sameHead=(dir,rev)=>cp.execFileSync('git',['-C',dir,'rev-parse','HEAD'],{encoding:'utf8',timeout:15000,maxBuffer:4096}).trim()===rev;
(async()=>{
 const [mode,root,runtime,artifactPath,setupRoot]=process.argv.slice(2).map((s,i)=>i===0?s:path.resolve(s)),e=process.env;
 if(mode==='build'){
  const a=await p.buildArtifact(root,runtime,setupRoot),raw=JSON.stringify(a);fs.writeFileSync(artifactPath,raw,{flag:'wx',mode:0o600});fs.appendFileSync(e.GITHUB_OUTPUT,'digest='+hash(raw)+'\n');console.log('T01_SMOKE_ARTIFACT '+JSON.stringify({revision:a.revision,fixtureRevision:a.fixtureRevision,digest:hash(raw),bundle:a.bundleDigest,setupBundle:a.setupDigest,statements:a.fixture.batch.length}));return;
 }
 if(mode!=='execute')fail('MODE');
 const c=g.authorize(e,JSON.parse(fs.readFileSync(e.GITHUB_EVENT_PATH,'utf8')));
 if(!sameHead(root,p.CANDIDATE)||!sameHead(process.cwd(),c.main))fail('CHECKOUT');
 const raw=fs.readFileSync(artifactPath,'utf8');if(hash(raw)!==e.T01_ARTIFACT_DIGEST)fail('ARTIFACT_DIGEST');
 const artifact=JSON.parse(raw),oldLog=async id=>{
  if(id!==g.OLD.job&&id!==g.DIAG.job&&id!==g.READ.job)fail('OLD_JOB');
  return require('../app-native-production-normal-execution.cjs').readPublicPushStageLog({fetcher:fetch,token:c.gh,jobId:id});
 };
 const proof=g.proofReader(c,oldLog),api=makeTransport(c,artifact,runner,fetch,Date.now,proof);
 const wrangler=require(require.resolve('wrangler',{paths:[runtime]})),miniflare=require(require.resolve('miniflare',{paths:[runtime]}));
 const result=await p.runProvider({c,artifact,root,runtime,fetcher:api,proveCurrent:async rev=>sameHead(process.cwd(),rev),quota:require(path.join(root,'scripts/d1-quota-preflight.cjs')).checkQuota,workerQuota:require(path.join(root,'scripts/shared-worker-analytics.cjs')).checkWorkerAnalytics,proxyFactory:(o,pin)=>relay.makeProxy(o,{wrangler,miniflare,token:c.cf,versionPin:pin.versionPin}),runner,verifyGate:api.verifyGate,emit:x=>console.log('T01_SMOKE_PROVIDER '+JSON.stringify(x))});
 if(result.businessDiagnosticPassed!==true||result.authPerformanceEvidence!==false||result.releaseGatePassed!==false||result.full21CasePassed!==false)fail('RESULT');
})().catch(e=>{console.error(/^(?:T01_(?:SMOKE|PROVIDER|TRANSFER|RELAY|RETAINED_SMOKE|HISTORY_SMOKE|THIRD_STOP|FOURTH|FIFTH_PROOF|SIX_PROOF|SEVEN_PROOF|EIGHT_PROOF|NINE_PROOF|SEED_DIAG|READINESS|DIAGNOSTIC_SEED|DIAGNOSTIC_PLAN)_[A-Z_]+|ZS_APP_STAGE_QUOTA_PREFLIGHT_[A-Z_]+)$/.test(e?.message??'')?e.message:'T01_SMOKE_STOP_RECONCILE_NO_RETRY');process.exitCode=1;});
