'use strict';
// Entirely offline: real SQLite, generated production bridge and mock HTTP.
const assert=require('node:assert/strict'),{fixture}=require('./check-q29-stage-ledger-migration.cjs');
const m=require('../scripts/q29-production-ledger-migration.cjs'),stage=require('../scripts/q29-stage-ledger-migration.cjs');
const {productionLedgerEnvironment,productionLedgerFetch,productionLedgerScheduled,Q29_PRODUCTION_ORIGIN}=require('../d1-staging/app-native/production-ledger-rollout.mjs');
const {renderWorkerEntry}=require('../scripts/app-native-production-normal-package.cjs');
const {pins:apac}=require('../scripts/app-native-production-release-surface.cjs');
const {targetCommitment}=require('../scripts/app-native-production-initialization-execution.cjs');
const {versionHash}=require('../scripts/app-native-production-version-reset.cjs');
const {deploymentCommitment}=require('../scripts/app-native-production-initialization-package.cjs');
const {changeLedger,readLedger}=require('../d1-staging/app-native/ledger.mjs');
const {spec}=require('../scripts/app-native-production-target.cjs');
const rev='a'.repeat(40),repo='hitoriojisan52/zenryoku-smash-staging',rId=1459765623,user={id:357278270,login:'hitoriojisan52'},repository={id:rId,full_name:repo};
const version='11111111-1111-1111-1111-111111111111',deployment='22222222-2222-2222-2222-222222222222',account='b'.repeat(32),workerId='c'.repeat(32);
const now=Date.parse('2026-12-30T01:00:00Z'),iso=n=>new Date(n).toISOString();
const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(rId),GITHUB_REF:'refs/heads/main',GITHUB_WORKFLOW_REF:repo+'/'+m.WORKFLOW+'@refs/heads/main',GITHUB_WORKFLOW_SHA:rev,GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_ACTOR_ID:String(user.id),GITHUB_ACTOR:user.login,GITHUB_RUN_ID:'789',GITHUB_SHA:rev,GITHUB_JOB:'execute',GITHUB_TOKEN:'g'.repeat(40),ZS_APP_PROD_ACCOUNT_ID:account,ZS_APP_PROD_BOOTSTRAP_TOKEN:'b'.repeat(40),ZS_APP_PROD_ANALYTICS_TOKEN:'a'.repeat(40),ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true'};
const baseInputs={mode:'install',expected_sha:rev,release_run:'123',active_version:'32',version_hash:versionHash(version),deployment_hash:deploymentCommitment(deployment),permit_record:'456'};
const event=inputs=>({inputs,sender:user,repository,ref:'main'});
const ownerRun={repository,head_repository:repository,head_branch:'main',run_attempt:1,actor:user,triggering_actor:user,event:'workflow_dispatch',head_sha:rev};
const current={...ownerRun,id:789,path:m.WORKFLOW,status:'in_progress',created_at:iso(now-200000)};
const release={...ownerRun,id:123,path:m.RELEASE,workflow_id:442113753,run_number:85,status:'completed',conclusion:'success',updated_at:iso(now-600000)};
const jobs={total_count:1,jobs:[{name:'deploy_closed',status:'completed',conclusion:'success',steps:[{name:'One approved normal deployment with exact pre/post witnesses',conclusion:'success'}]}]};
const stageProof={...ownerRun,id:m.BASELINE_STAGE_RUN,head_sha:m.BASELINE_STAGE_MAIN,status:'completed',conclusion:'success',path:'.github/workflows/q29-stage-ledger-install.yml',repository};
const comment=i=>({id:456,user:{...user,type:'User'},author_association:'OWNER',issue_url:'https://api.github.com/repos/'+repo+'/issues/1261',body:m.permitText(i),created_at:iso(now-300000),updated_at:iso(now-300000)});
const healthReq=new Request(Q29_PRODUCTION_ORIGIN+'/d1-app/v1/health');
const handler=async()=>Response.json({ok:true,service:'production-normal-candidate',d1:true,businessEnabled:true,scheduleEnabled:true,setupEnabled:false});
function prodFixture(){
 const f=fixture({productionCatalog:true});
 const runtime={APP_NATIVE_BFF_ORIGIN:Q29_PRODUCTION_ORIGIN,ZS_APP_PRODUCTION_REVISION:rev,ZS_APP_PRODUCTION_RELEASE_ENABLED:'true',APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'true',APP_NATIVE_SETUP_ENABLED:'false',APP_NATIVE_BFF_DB:f.db};
 return {...f,runtime};
}
async function simulate({lost=false,badQuota=false,lateQuota=false,badVersion=false,badPoint=false,inspect=false,existing='none',badTarget=false}={}){
 const f=prodFixture(),i={...baseInputs,mode:inspect?'inspect':'install'},c=comment(i);
 if(existing==='certified'||existing==='dirty'){f.execute((await stage.prepareProductionInstallation(f.read)).plan);if(existing==='dirty')f.sql.exec('UPDATE app_native_ledger_integrity SET revision=1');}
 if(existing==='partial')f.sql.exec('CREATE TABLE app_native_ledger_integrity(x TEXT)');
 let writes=0,backup=0,measurements=0,sqlReads=0,logs=[];
 const headers={'content-type':'application/json','ratelimit':'"default";r=1100;t=200','ratelimit-policy':'"default";q=1200;w=300'};
 const response=v=>new Response(JSON.stringify(v),{status:200,headers}),cf=v=>response({success:true,result:v});
 const list=v=>response({success:true,result:v,result_info:{page:1,count:v.length,total_count:v.length,total_pages:1}});
 const fetcher=async(url,o)=>{
  const u=new URL(url),p=u.pathname;assert.equal(o.redirect,'manual');
  if(u.origin===Q29_PRODUCTION_ORIGIN)return productionLedgerFetch(healthReq,f.runtime,handler,rev);
  if(u.hostname==='api.github.com'){
   if(p.endsWith('/issues/comments/456'))return response(c);
   if(p.endsWith('/actions/runs/123/jobs'))return response(jobs);
   if(p.endsWith('/actions/runs/123'))return response(release);
   if(p.endsWith('/actions/runs/789'))return response(current);
   if(p.endsWith('/actions/runs/'+m.BASELINE_STAGE_RUN))return response(stageProof);
   if(p.includes('/actions/workflows/')){const a=inspect?[{...current,id:788,status:'completed'},current]:[current];return response({total_count:a.length,workflow_runs:a});}
  }
  if(u.hostname==='api.cloudflare.com'){
   if(p.endsWith('/workers/workers'))return list([{id:badTarget?'d'.repeat(32):workerId,name:spec.worker,subdomain:{enabled:true,previews_enabled:false},observability:{enabled:false},logpush:false}]);
   if(p.endsWith('/d1/database'))return list([{name:spec.database,uuid:apac.sourceDb},{name:spec.database+'-apac',uuid:apac.database}]);
   if(p.endsWith('/deployments'))return cf({deployments:[{id:deployment,strategy:'percentage',created_on:iso(now-600000),versions:[{version_id:badVersion?deployment:version,percentage:100}]}]});
   if(p.endsWith('/versions/'+version)){
    const text=(name,text)=>({name,type:'plain_text',text});
    return cf({id:version,number:32,resources:{bindings:[{name:'APP_NATIVE_BFF_DB',type:'d1',id:apac.database},text('ZS_APP_PRODUCTION_REVISION',rev),text('APP_NATIVE_BFF_ORIGIN',Q29_PRODUCTION_ORIGIN),text('APP_NATIVE_BFF_ENABLED','true'),text('APP_NATIVE_BUSINESS_ENABLED','true'),text('APP_NATIVE_PRACTICE_REWARDS_FROM','2026-12-27T11:00:00.000Z'),...['MEMBER','DELETE','GUEST','RECEIPT'].map(x=>text('ZS_APP_STAGE_'+x+'_ENABLED','true'))]}});
   }
   if(p.endsWith('/time_travel/bookmark')){backup++;assert.equal(u.searchParams.get('timestamp'),iso(now));return cf({bookmark:badPoint&&backup===2?'fictional-backup-point-02':'fictional-backup-point-01'});}
   if(p.endsWith('/d1/database/'+apac.database+'/query')){
    const {batch}=JSON.parse(o.body);assert.ok(batch.every(x=>x.params.every(v=>typeof v==='string')));
    const write=batch.some(s=>s.sql.startsWith('CREATE '));if(write)writes++;else sqlReads++;
    const result=f.execute(batch);if(write&&lost)throw Error('lost ack');return cf(result);
   }
  }
  throw Error('Unexpected fictional route '+p);
 };
 const measureQuota=async()=>{measurements++;return {d1:{day:'2026-12-30',observedAt:iso(now),rowsRead:badQuota||lateQuota&&measurements===2?2600000:100,rowsWritten:0,withinReserve:true},worker:{day:'2026-12-30',observedAt:iso(now),requests:100,withinReserve:true}}};
 let value,error;
 try{value=await m.run({env,event:event(i),fetcher,measureQuota,assertMain:()=>{},clock:()=>now,report:(n,v)=>logs.push([n,v]),expectedTargetHash:targetCommitment({accountId:account,workerId,databaseId:apac.sourceDb})});}catch(e){error=e;}
 const objects=f.inventory().length;f.close();return {value,error,writes,backup,sqlReads,objects,logs};
}
async function main(){
 const i=baseInputs,c=m.authorize(env,event(i));m.verifyPermit(c,comment(i),now);const history={total_count:1,workflow_runs:[current]};
 assert.equal(m.verifyRuns(c,release,jobs,current,history,stageProof),rev);
 const sourceRevision='8fb832ea73510d73788f62fc028f142928381cd1',candidateHash='ec1a7ab848b7ba5355dc4af6fb9e07f863f6c1d43e84174a853ccc7fac89dc11';
 const resumeInputs={...i,release_run:'124',version_hash:candidateHash},resume=m.authorize(env,event(resumeInputs));
 const resumeRelease={...release,id:124,run_number:86},resumeJob={...jobs.jobs[0],id:1001,run_id:124,run_attempt:1,head_sha:rev},resumeJobs={total_count:1,jobs:[resumeJob]};
 assert.equal(m.verifyRuns(resume,resumeRelease,resumeJobs,current,history,stageProof),sourceRevision);
 for(const [ctx,r,j] of [
  [m.authorize(env,event({...resumeInputs,version_hash:i.version_hash})),resumeRelease,resumeJobs],
  [m.authorize(env,event({...resumeInputs,active_version:'33'})),resumeRelease,resumeJobs],
  [resume,{...resumeRelease,run_number:87},resumeJobs],
  [resume,{...resumeRelease,head_sha:sourceRevision},resumeJobs],
  [resume,{...resumeRelease,conclusion:'failure'},resumeJobs],
  [resume,{...resumeRelease,triggering_actor:{id:1}},resumeJobs],
  [resume,resumeRelease,{total_count:1,jobs:[{...resumeJob,run_id:123}]}],
  [resume,resumeRelease,{total_count:1,jobs:[{...resumeJob,run_attempt:2}]}],
  [resume,resumeRelease,{total_count:1,jobs:[{...resumeJob,head_sha:sourceRevision}]}]
 ])assert.throws(()=>m.verifyRuns(ctx,r,j,current,history,stageProof));
 assert.throws(()=>m.verifyRuns(resume,resumeRelease,resumeJobs,current,{total_count:2,workflow_runs:[current,{...current,id:788,status:'completed'}]},stageProof));
 for(const bad of [{...env,GITHUB_REF:'refs/heads/production'},{...env,GITHUB_RUN_ATTEMPT:'2'},{...env,GITHUB_ACTOR_ID:'1'}])assert.throws(()=>m.authorize(bad,event(i)));
 assert.throws(()=>m.verifyPermit(c,{...comment(i),updated_at:iso(now)},now));
 assert.throws(()=>m.verifyRuns(c,release,jobs,current,{total_count:2,workflow_runs:[current,{...current,id:788,status:'completed'}]},stageProof));
 // Reuse the existing ordinary-resume verifier on the exact #85 stop
 // evidence shape; no exception or relaxed live rate guard is added.
 const exec=require('../scripts/app-native-production-normal-execution.cjs');
 const sourcePackageDigest='cd893702117b1ecfb30b2d9b93aa3ac1093c53e8e25a0fd82351292945fd07bc',assetDigest='4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99',at=1798606995950;
 const scope={uploadRunId:52682713643,applicationRevision:sourceRevision,sourcePackageDigest,sourcePackageBytes:9138548,assetDigest,priorVersionHash:'c8b8a7bab1b98f7d6aee088a9f719f7a7887fbefbf3eb5ff552443832be46598',priorDeploymentHash:'912f6df7a225f461531505c46c8e5e363d89a0c227551198d4e2e5d600e34bbb',createdVersionHash:candidateHash,activationAt:'2026-12-16T15:00:00.000Z',miniappLinkTransition:'retain-a48',practiceRewardsTransition:'retain',practiceRewardsFrom:'2026-12-27T11:00:00.000Z'};
 const phase=(n,v)=>'PRODUCTION_NORMAL_EXECUTION_PHASE '+n+' '+JSON.stringify(v);
 const log=[phase('PUBLIC_PACKAGE_VERIFIED',{revision:sourceRevision,packageDigest:sourcePackageDigest,assetDigest,bytes:scope.sourcePackageBytes}),
  phase('PUBLIC_UPLOAD_INTENT',{sourceVersionHash:scope.priorVersionHash,sourceDeploymentHash:scope.priorDeploymentHash,packageDigest:sourcePackageDigest,assetDigest,intentAt:at,activationAt:scope.activationAt,practiceRewardsTransition:scope.practiceRewardsTransition,practiceRewardsFrom:scope.practiceRewardsFrom}),
  phase('PUBLIC_UPLOAD_ACK_NOT_FINAL',{digest:candidateHash}),
  phase('MUTATION_RATE_SHAPE',{state:'service-only',policies:1,globalPresent:false,withinReserve:false,reason:'policy-validation-failed',checks:[{scope:'service',remaining:179999,resetSeconds:0,quota:180000,windowSeconds:300,requiredReserve:2,reasons:['reset-not-positive']}]}),
  phase('PUBLIC_STOP_NO_RETRY',{phase:'UPLOAD',mutationAttempts:1,retryAllowed:false}),'PRODUCTION_NORMAL_EXECUTION_NO_GO_REST_POLICY_RESERVE'].join('\n');
 const bounds={start:at-1000,end:at+2000};
 assert.equal(exec.verifyRetainResumeUploadLog(log,scope,bounds).createdVersionHash,candidateHash);
 assert.throws(()=>exec.verifyRetainResumeUploadLog(log.replace(candidateHash,'d'.repeat(64)),scope,bounds));
 assert.throws(()=>exec.verifyRetainResumeUploadLog(log+'\n'+phase('PUBLIC_DEPLOY_INTENT',{}),scope,bounds));
 assert.throws(()=>exec.verifyRetainResumeUploadLog(log.replace('"resetSeconds":0','"resetSeconds":1'),scope,bounds));
 const f=prodFixture(),legacy=await productionLedgerEnvironment(f.runtime,rev);
 assert.equal(legacy.mode,'legacy');assert.equal((await productionLedgerFetch(healthReq,f.runtime,handler,rev)).headers.get('x-zs-q29-ledger-mode'),'legacy');
 await assert.rejects(productionLedgerEnvironment({...f.runtime,ZS_APP_STAGE_AUTH_ONLY:'true'},rev));
 assert.equal((await productionLedgerFetch(new Request('https://wrong.invalid'),f.runtime,handler,rev)).status,503);
 const before=f.ledger();const plan=await stage.prepareProductionInstallation(f.read);
 f.failAt('CREATE INDEX ix_native_ledger_last_confirmed');assert.throws(()=>f.execute(plan.plan));f.failAt(null);assert.equal(f.inventory().length,0);
 f.execute(plan.plan);assert.equal(f.ledger(),before);
 await assert.rejects(legacy.env.APP_NATIVE_BFF_DB.batch([f.db.prepare("UPDATE ledger_rows SET label='legacy'").bind()]));
 assert.throws(()=>f.sql.exec("UPDATE ledger_rows SET label='pre-bridge'"));
 const active=await productionLedgerEnvironment(f.runtime,rev);assert.equal(active.mode,'certified');
 const body={action:'add',operationId:'OP-Q29-PROD-TEST01',rowId:'O-Q29-PROD-TEST01',date:'2026-12-30',kind:'other',label:'架空',income:100,expense:0};
 await changeLedger({...f.ctx,db:active.env.APP_NATIVE_BFF_DB,body});
 assert.equal((await readLedger({...f.ctx,db:active.env.APP_NATIVE_BFF_DB,body:{month:'2026-12'}})).data.closingBalance,100);
 let cm;await productionLedgerScheduled({},f.runtime,async(c,e)=>{cm=e.APP_NATIVE_LEDGER_INTEGRITY_V1},rev);assert.equal(cm,'true');
 assert.equal((await productionLedgerFetch(healthReq,f.runtime,handler,rev)).headers.get('x-zs-q29-ledger-mode'),'certified');f.close();
 const cat=require('../scripts/q29-production-ledger-catalog.cjs'),p=cat.catalogPlan(),envl=rows=>({success:true,result:[{success:true,results:rows,meta:{rows_read:rows.length,rows_written:0}}]});
 assert.equal(cat.verifyCatalog(envl(p.before)).mode,'legacy');
 assert.equal(cat.verifyCatalog(envl(p.after)).catalogDigest,p.afterDigest);
 assert.equal(cat.verifyCertifiedState(envl([{revision:3,certified_revision:3,write_open:0}])),1);
 assert.throws(()=>cat.verifyCertifiedState(envl([{revision:3,certified_revision:2,write_open:0}])));
 assert.throws(()=>cat.verifyCatalog(envl(p.after.slice(1))));
 const bridge=cat.bridgeMarker+' x-zs-q29-ledger-mode x-zs-q29-source-revision';
 assert.ok(cat.verifyCompatibleTransition('certified',bridge,bridge));
 assert.throws(()=>cat.verifyCompatibleTransition('certified','V31',bridge));
 assert.throws(()=>cat.verifyCompatibleTransition('certified',bridge,'V31'));
 const generated=renderWorkerEntry({initialRelease:true,miniappConnection:true,ledgerBridge:true,menuAssets:{},childOverrides:{},assets:{},initialOverrides:{},tags:{},t:{origin:Q29_PRODUCTION_ORIGIN,revision:rev,loginChannelId:'123'},builtAt:iso(now),pdf:{manifest:{}}});
 assert.ok(generated.includes('productionLedgerFetch')&&generated.includes('productionLedgerScheduled')&&generated.includes('initialReleaseReady(env)'));
 assert.equal((generated.match(/export default/g)||[]).length,1);
 const good=await simulate();if(good.error)throw good.error;assert.equal(good.writes,1);assert.equal(good.value.active,'certified');assert.equal(good.objects,7);
 const lost=await simulate({lost:true});assert.match(lost.error.message,/RESULT_UNKNOWN_NO_RETRY/);assert.equal(lost.writes,1);assert.equal(lost.objects,7);
 for(const bad of [{badQuota:true},{lateQuota:true},{badVersion:true},{badPoint:true},{badTarget:true}]){const v=await simulate(bad);assert.ok(v.error);assert.equal(v.writes,0);}
 for(const [existing,classification] of [['none','UNCHANGED_LEGACY_NO_RETRY'],['certified','CERTIFIED_RETAIN_COMPATIBLE_VERSION'],['dirty','STOP'],['partial','STOP']]){const x=await simulate({inspect:true,existing});if(x.error)throw x.error;assert.equal(x.value.classification,classification);assert.equal(x.writes,0);assert.equal(x.backup,0);}
 console.log('Q29 production-only bridge/atomic migration/strict owner+version+quota/lost ACK/no retry/recovery inspection PASS');
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
module.exports=main;
