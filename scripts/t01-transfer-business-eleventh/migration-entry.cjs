'use strict';
// No CLI SQL, no arbitrary user input. Only protected GitHub job can enter.
const fs=require('node:fs'),crypto=require('node:crypto'),cp=require('node:child_process'),path=require('node:path'),g=require('./migration-gate.cjs'),p=require('./migration-provider.cjs'),m=require('./migration-plan.cjs'),{makeTransport}=require('./migration-transport.cjs');
const sameHead=(dir,rev)=>cp.execFileSync('git',['-C',dir,'rev-parse','HEAD'],{encoding:'utf8',timeout:15000,maxBuffer:4096}).trim()===rev;
const fail=x=>{throw Error('T01_R11_ENTRY_'+x)};
function fixedSources(oldRoot,newRoot){
 const prior=require('../t01-transfer-business-tenth/t01-transfer-cold-provider.cjs');
 if(!sameHead(oldRoot,prior.CANDIDATE)||!sameHead(newRoot,p.CANDIDATE))fail('SOURCE');
 const current=require(path.join(newRoot,'scripts/t01-transfer-isolated-fixture.cjs')),old=require(path.join(oldRoot,'scripts/t01-transfer-isolated-fixture.cjs'));
 const oldCatalog=p.compileFixture(old),newCatalog=p.compileFixture(current);
 const raw=fs.readFileSync(path.join(newRoot,'d1-staging/app-native/tournament-entry-upload-migration-candidate.sql'),'utf8');
 if(oldCatalog.inventoryDigest!==m.OLD||newCatalog.inventoryDigest!==m.NEW||!raw.endsWith(m.trigger+';\n')||current.ACCOUNT!==p.ACCOUNT||current.TARGET!==p.NAME)fail('CATALOG');
}
if(require.main===module)(async()=>{
 const [mode,oldRoot0,newRoot0,runtime0,artifact0,setupRoot0]=process.argv.slice(2),oldRoot=path.resolve(oldRoot0),newRoot=path.resolve(newRoot0);fixedSources(oldRoot,newRoot);
 const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
 if(mode==='offline'){console.log('T01_R11_CATALOG '+JSON.stringify({candidate:p.CANDIDATE,old:m.OLD,new:m.NEW,definitionsAdded:1,execute:false}));return}
 if(mode==='build'){const a=await p.buildArtifact(newRoot,path.resolve(runtime0),path.resolve(setupRoot0)),raw=JSON.stringify(a);fs.writeFileSync(path.resolve(artifact0),raw,{flag:'wx',mode:0o600});fs.appendFileSync(process.env.GITHUB_OUTPUT,'digest='+hash(raw)+'\n');console.log('T01_R11_ARTIFACT '+JSON.stringify({revision:a.revision,bundle:a.bundleDigest,digest:hash(raw)}));return;}
 if(mode!=='execute')fail('MODE');
 const e=process.env,c=g.authorize(e,JSON.parse(fs.readFileSync(e.GITHUB_EVENT_PATH,'utf8')));
 if(c.mode!=='actual'||!sameHead(process.cwd(),c.main))fail('CHECKOUT');
 const oldLog=async id=>{if(![g.OLD.job,g.DIAG.job,g.READ.job].includes(id))fail('OLD_JOB');return require('../app-native-production-normal-execution.cjs').readPublicPushStageLog({fetcher:fetch,token:c.gh,jobId:id});};
 const raw=fs.readFileSync(path.resolve(artifact0),'utf8');if(hash(raw)!==e.T01_ARTIFACT_DIGEST)fail('ARTIFACT_DIGEST');const artifact=JSON.parse(raw),runtime=path.resolve(runtime0),runner={...require('../t01-transfer-business-tenth/t01-transfer-runner.cjs'),...require('../t01-transfer-business-tenth/t01-transfer-provider-adapter.cjs')},relay=require('../t01-transfer-business-tenth/t01-transfer-local-relay.cjs');
 const proof=g.proofReader(c,oldLog),api=makeTransport(c,fetch,Date.now,proof,{artifact,runner});
 const wrangler=require(require.resolve('wrangler',{paths:[runtime]})),miniflare=require(require.resolve('miniflare',{paths:[runtime]}));
 const result=await p.runMigration({c,root:oldRoot,fetcher:api,proveCurrent:async rev=>sameHead(process.cwd(),rev),quota:require(path.join(oldRoot,'scripts/d1-quota-preflight.cjs')).checkQuota,workerQuota:require(path.join(oldRoot,'scripts/shared-worker-analytics.cjs')).checkWorkerAnalytics,verifyGate:api.verifyGate,diagnostic:{artifact,runner,proxyFactory:(o,pin)=>relay.makeProxy(o,{wrangler,miniflare,token:c.cf,versionPin:pin.versionPin})},emit:x=>console.log('T01_R11_MIGRATION '+JSON.stringify(x))});
 if(result.businessDiagnosticPassed!==true||result.authPerformanceEvidence!==false||result.releaseGatePassed!==false||result.full21CasePassed!==false)fail('RESULT');
})().catch(e=>{console.error(/^T01_[A-Z0-9_]+$/.test(e?.message??'')?e.message:'T01_R11_STOP_RECONCILE_NO_RETRY');process.exitCode=1});
module.exports={fixedSources};
