'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto'),p=require('./t01-transfer-do-plan.cjs');
const fail=x=>{throw Error('T01_DO_ENTRY_'+x+'_NO_RETRY')},head=dir=>cp.execFileSync('git',['-C',dir,'rev-parse','HEAD'],{encoding:'utf8',timeout:15000,maxBuffer:4096}).trim();
(async()=>{
 const [mode,candidateArg,runtimeArg,artifactArg]=process.argv.slice(2),candidate=path.resolve(candidateArg),runtime=path.resolve(runtimeArg),artifact=path.resolve(artifactArg);
 if(head(candidate)!==p.CANDIDATE)fail('CANDIDATE');
 const provider=require('./t01-transfer-do-provider.cjs'),cfg=require(path.join(candidate,'scripts/t01-transfer-isolated-fixture.cjs')),fixture=require('./t01-transfer-business-tenth/t01-transfer-cold-provider.cjs').compileFixture(cfg);
 if(fixture.inventoryDigest!==provider.CATALOG)fail('CATALOG');
 if(mode==='build'){
  const esbuild=require(require.resolve('esbuild',{paths:[runtime]}));
  const x=await esbuild.build({absWorkingDir:candidate,stdin:{contents:fs.readFileSync(path.join(__dirname,'t01-transfer-do-worker.mjs'),'utf8'),resolveDir:path.join(candidate,'scripts'),sourcefile:'scripts/t01-transfer-do-worker.mjs'},bundle:true,format:'esm',platform:'browser',target:'es2022',write:false,legalComments:'none',logLevel:'silent',metafile:true,external:['cloudflare:workers']});
  if(x.outputFiles.length!==1||Object.values(x.metafile.outputs).some(o=>o.imports.some(i=>i.path!=='cloudflare:workers'||!i.external))||Object.keys(x.metafile.inputs).some(p=>p.startsWith('../')||p.includes('node_modules/')))fail('BUNDLE_SCOPE');
  const source=x.outputFiles[0].text,digest=crypto.createHash('sha256').update(source).digest('hex');
  if(digest!==provider.BUNDLE)fail('BUNDLE_DRIFT');
  fs.writeFileSync(artifact,source,{flag:'wx',mode:0o600});console.log('T01_DO_BUNDLE '+digest);return;
 }
 if(mode!=='execute')fail('MODE');
 const g=require('./t01-transfer-do-gate.cjs'),env=process.env,c=g.authorize(env,JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8')));if(head(process.cwd())!==c.main)fail('CHECKOUT');
 const source=fs.readFileSync(artifact,'utf8'),wrangler=require(require.resolve('wrangler',{paths:[runtime]})),miniflare=require(require.resolve('miniflare',{paths:[runtime]})),proxy=require('./t01-transfer-seventh-smoke/t01-transfer-local-relay.cjs');
 const r=await provider.run({c,source,fixture,cfg,quota:require(path.join(candidate,'scripts/d1-quota-preflight.cjs')).checkQuota,workerQuota:require(path.join(candidate,'scripts/shared-worker-analytics.cjs')).checkWorkerAnalytics,proxyFactory:(o,versionPin)=>proxy.makeProxy(o,{wrangler,miniflare,token:c.cf,versionPin,doProfile:true}),emit:x=>console.log('T01_DO_PROVIDER '+JSON.stringify(x))});
 if(r.actualProvider!==true||r.plannedRequests!==426||r.verifiedRequests!==429||r.newRequests!==28||r.neverReplayedBusinessMutation!==true||r.full21CasePassed!==true)fail('RESULT');
})().catch(e=>{console.error(/^T01_[A-Z0-9_]+$/.test(e?.message??'')?e.message:'T01_DO_STOP_RECONCILE_NO_RETRY');process.exitCode=1;});
