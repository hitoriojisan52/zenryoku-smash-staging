'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const w=require('../scripts/app-native-production-1121-readback.cjs'),{verify1121Readback}=require('../scripts/app-native-production-normal-deployment.cjs');
const {entryReleaseModuleName,entry1121ModuleName,pdfConfig}=require('../scripts/app-native-production-normal-package.cjs');
const {proposeV16BindingDelta}=require('../scripts/app-native-production-1121.cjs');
const {versionHash}=require('../scripts/app-native-production-version-reset.cjs'),{deploymentCommitment}=require('../scripts/app-native-production-initialization-package.cjs');
const {spec}=require('../scripts/app-native-production-target.cjs');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex'),same=x=>JSON.parse(JSON.stringify(x));
const id=n=>String(n).padStart(8,'0')+'-aaaa-aaaa-aaaa-aaaaaaaaaaaa',old=id(15),next=id(16),db=id(101);
const sort=b=>b.slice().sort((a,b)=>a.name.localeCompare(b.name)),canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const priorBindings=sort([{name:'ZS_APP_PRODUCTION_REVISION',type:'plain_text',text:w.pins.priorRevision},{name:'APP_NATIVE_BFF_DB',type:'d1',id:db},{name:'TEST_SECRET',type:'secret_text'}]),delta=proposeV16BindingDelta(priorBindings,w.pins.priorRevision,w.pins.applicationRevision,w.pins.activationAt),newBindings=sort([...priorBindings.filter(b=>b.name!=='ZS_APP_PRODUCTION_REVISION'),...delta.changes]);
const pins={...w.pins,priorVersionHash:versionHash(old),createdVersionHash:versionHash(next),priorDeploymentHash:deploymentCommitment(id(215)),priorPackageDigest:sha('old fixture'),packageDigest:sha('next fixture'),packageBytes:12};
const ver=(n,main,code,bindings,at)=>({id:id(n),number:n,created_on:new Date(at).toISOString(),urls:[],main_module:main,compatibility_date:'2026-11-24',compatibility_flags:[],cache_options:{enabled:false},annotations:{'workers/tag':'zs-entry-offline-'+sha(sha(code)+'\n'+pins.assetDigest+'\n'+sha(JSON.stringify(canonical(bindings)))).slice(0,40)},modules:[{name:main,content_type:'application/javascript+module',content_base64:Buffer.from(code).toString('base64')}],assets:{config:pdfConfig}});
const priorVersion=ver(15,entryReleaseModuleName,'old fixture',priorBindings,pins.uploadIntentAt-100000),candidateVersion=ver(16,entry1121ModuleName,'next fixture',newBindings,pins.uploadIntentAt+1000);
const envelope=(result,n)=>({success:true,errors:[],result,result_info:{page:1,count:n,total_count:n,total_pages:1}});
const vs=Array.from({length:15},(_,i)=>({id:id(16-i),number:16-i,urls:[]}));
const dep=n=>({id:id(200+n),strategy:'percentage',created_on:new Date(n===16?pins.deployIntentAt+1000:pins.uploadIntentAt-100000-(15-n)*1000).toISOString(),versions:[{version_id:id(n),percentage:100}]});
const ds=Array.from({length:14},(_,i)=>dep(16-i));
const make=switched=>({versions:envelope(vs,15),deployments:{success:true,errors:[],result:{deployments:switched?ds:ds.slice(1)}},priorVersion,priorView:{id:old,number:15,resources:{bindings:priorBindings}},candidateVersion,candidateView:{id:next,number:16,resources:{bindings:newBindings}},settings:{bindings:switched?newBindings:priorBindings,compatibility_date:'2026-11-24',compatibility_flags:[],cache_options:{enabled:false}},secrets:[{name:'TEST_SECRET',type:'secret_text'}],worker:{subdomain:{enabled:true,previews_enabled:false},observability:{enabled:false},logpush:false},subdomain:{enabled:true,previews_enabled:false},schedules:['*/5 * * * *','0 15 * * *','0-9 3 * * *'].map(cron=>({cron})),domains:[],zones:[],pages:[],scripts:[{id:spec.worker,routes:[]}],databaseId:db,now:pins.deployIntentAt+120000,pins});
const retainedActiveSettings=verify1121Readback(make(false));
assert.equal(retainedActiveSettings.state,'v15-active-v16-retained-observed');
assert.equal(retainedActiveSettings.settingsVersion,15);
assert.equal(retainedActiveSettings.settingsMatch,'ACTIVE');
const deployed=verify1121Readback(make(true));
assert.equal(deployed.state,'v16-active-observed');
assert.equal(deployed.settingsVersion,16);
assert.equal(deployed.settingsMatch,'ACTIVE');
// Real #25 shape: the settings endpoint matches the retained candidate,
// not the active deployment. No mutation, finality or schema authority.
{
 const x=same(make(false)),events=[];x.settings.bindings=same(newBindings);
 const result=verify1121Readback(x,(name,data)=>events.push({name,data}));
 assert.equal(result.state,'v15-active-v16-retained-observed');
 assert.equal(result.activeVersion,15);assert.equal(result.settingsVersion,16);
 assert.equal(result.settingsMatch,'INACTIVE');assert.equal(result.settingsVerified,true);
 for(const key of ['providerResultFinal','schemaRechecked','remoteAuthorized','deploymentAllowed','retryAllowed'])assert.equal(result[key],false,key);
 assert.deepEqual(events.find(e=>e.name==='SETTINGS_BINDING_VIEW').data,{match:'INACTIVE',settingsVersion:16,activeVersion:15});
 assert.ok(Object.values(events.find(e=>e.name==='OBSERVATION_FIELDS').data.fields).every(v=>v==='MATCH'));
}
for(const fault of [
 x=>{x.settings.bindings=same(newBindings);x.settings.bindings.find(b=>b.name==='ZS_APP_PRODUCTION_REVISION').text=pins.priorRevision},
 x=>{x.settings.bindings=same(newBindings);x.settings.bindings.find(b=>b.name==='ZS_APP_PRODUCTION_REVISION').text='f'.repeat(40)},
 x=>{x.settings.bindings=same(newBindings);x.settings.bindings.pop()},
 x=>{x.settings.bindings=same(newBindings);x.settings.bindings.push(same(newBindings[0]))},
 x=>{delete x.settings.bindings},
 x=>{x.settings.bindings=same(newBindings);x.candidateView.resources.bindings.pop()},
 x=>{x.settings.bindings=same(newBindings);x.candidateVersion.modules[0].content_base64='YQ=='},
 x=>{x.settings.bindings=same(newBindings);x.priorVersion.modules[0].content_base64='YQ=='},
 x=>{x.settings.bindings=same(newBindings);x.schedules.pop()},
 x=>{x.settings.bindings=same(newBindings);x.secrets=[]},
 x=>{x.settings.bindings=same(newBindings);x.settings.compatibility_date='2026-01-01'},
 x=>{x.settings.bindings=same(newBindings);x.deployments.result.deployments[0].versions[0].percentage=50}
]){const x=same(make(false));fault(x);assert.throws(()=>verify1121Readback(x),/ENTRY_1121_READBACK/);}
{
 const x=same(make(true));x.settings.bindings=same(priorBindings);
 assert.throws(()=>verify1121Readback(x),/ENTRY_1121_READBACK/);
}
for(const fault of [x=>x.deployments.result.deployments[0].versions[0].percentage=50,x=>x.candidateView.resources.bindings.pop(),x=>x.settings.bindings=[],x=>x.versions.result_info.total_count=16,x=>x.schedules.pop(),x=>x.candidateVersion.modules[0].content_base64='YQ==',x=>x.now=pins.deployIntentAt+1000,x=>x.deployments.result.deployments[1].id=id(999)]){const x=same(make(true));fault(x);assert.throws(()=>verify1121Readback(x));}
// All independent mismatch verdicts are emitted together; the successful
// inventory snapshot alone cannot turn a failed observation into a pass.
for(const switched of [false,true]){
 const x=same(make(switched)),events=[];x.settings.bindings=switched?priorBindings:newBindings;x.schedules=[];x.candidateVersion.created_on=new Date(pins.uploadIntentAt-1).toISOString();x.candidateVersion.modules[0].content_base64=Buffer.from('PRIVATE_FIXTURE').toString('base64');
 assert.throws(()=>verify1121Readback(x,(name,data)=>events.push({name,data})),/ENTRY_1121_READBACK/);
 const snap=events.find(e=>e.name==='INVENTORY_SNAPSHOT').data;
 assert.deepEqual(snap,{activeVersion:switched?16:15,versionCount:15,deploymentCount:switched?14:13,provisional:true,stable:false,integrityVerified:false,deploymentAllowed:false});
 assert.equal(events.find(e=>e.name==='SETTINGS_BINDING_VIEW').data.match,'INACTIVE');
 const fields=events.find(e=>e.name==='OBSERVATION_FIELDS').data.fields;
 for(const key of ['settingsBindings','schedules','candidateCreationAfterUploadIntent','candidateCodeDigest'])assert.equal(fields[key],'MISMATCH',key);
 assert.equal(fields.priorCodeDigest,'MATCH');
 assert.ok(!JSON.stringify(events).includes('PRIVATE_FIXTURE')&&!JSON.stringify(events).includes('TEST_SECRET'));
}
{
 const x=same(make(true)),events=[];x.deployments.result.deployments[0].versions[0].percentage=50;
 assert.throws(()=>verify1121Readback(x,(name,data)=>events.push({name,data})));
 assert.equal(events.some(e=>e.name==='INVENTORY_SNAPSHOT'),false);
 assert.equal(events.find(e=>e.name==='OBSERVATION_FIELDS').data.fields.deploymentInventory,'MISMATCH');
}

let retainedSequenceChecks;
 // GEN58: retained version only; no live authorization or transport.
 {
  const {retained1121Audit,prepareOffline1121RetainedActivation,verifyOffline1121RetainedActivation}=require('../scripts/app-native-production-normal-deployment.cjs');
  const {productionEntrySchemaPlan}=require('../scripts/app-native-production-entry-schema.cjs');
  const {targetCommitment}=require('../scripts/app-native-production-initialization-execution.cjs');
  const input={revision:pins.applicationRevision,accountId:'b'.repeat(32),databaseId:db,origin:spec.origin,loginChannelId:'9000000001',messagingChannelId:'9000000002',fullLiffId:'9000000001-AbCd1234',receiptDeploymentId:'fixture-production-gas-deployment',receiptFolderId:'fixture-production-folder',protected:{accountIds:['c'.repeat(32)],databaseIds:['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],origins:['https://fixture.example'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:['2012771887-50YzlwL5'],receiptDeploymentIds:['fixture-protected-gas-deployment'],receiptFolderIds:['fixture-protected-folder']}};
  const workerId='e'.repeat(32),rp={...pins,targetHash:targetCommitment({accountId:input.accountId,workerId,databaseId:db})};
  const schema={success:true,errors:[],result:[{success:true,results:productionEntrySchemaPlan().objects,meta:{rows_read:253,rows_written:0}}]};
  const obs=switched=>{const x=same(make(switched));x.accountId=input.accountId;x.database={uuid:db,name:spec.database+'-apac'};x.worker={...x.worker,id:workerId,name:spec.worker,deployed_on:new Date(pins.uploadIntentAt-100000).toISOString()};x.schema=same(schema);return x};
  const before=obs(false),at=before.now+1000,after=obs(true);
  before.settings.bindings=same(newBindings);
  after.now=at+1000;after.deployments.result.deployments[0].created_on=new Date(at).toISOString();
  const args={input,workerId,observation:before,pins:rp,audit:retained1121Audit};
  const plan=prepareOffline1121RetainedActivation(args);
  assert.equal(plan.path,'workers/scripts/'+spec.worker+'/deployments');
  assert.deepEqual(JSON.parse(plan.body),{strategy:'percentage',versions:[{version_id:next,percentage:100}]});
  for(const key of ['remoteAuthorized','publicationAllowed','deploymentAllowed','retryAllowed'])assert.equal(plan[key],false);
  const ackHash=deploymentCommitment(id(216)),final={plan,observation:after,notBefore:at,ackHash};
  const result=verifyOffline1121RetainedActivation(final);
  assert.equal(result.activeVersion,16);assert.equal(result.versionCount,15);assert.equal(result.deploymentCount,14);assert.equal(result.schemaRechecked,true);
  for(const key of ['healthVerified','providerResultFinal','remoteAuthorized','publicationAllowed','deploymentAllowed','retryAllowed'])assert.equal(result[key],false);
  for(const key of Object.keys(retained1121Audit))assert.throws(()=>prepareOffline1121RetainedActivation({...args,audit:{...retained1121Audit,[key]:null}}));
  for(const fault of [x=>x.schema.result[0].results.pop(),x=>x.schema.result[0].meta.rows_written=1,x=>x.worker.id='f'.repeat(32),x=>x.settings.bindings.pop(),x=>x.candidateVersion.modules[0].content_base64='YQ==',x=>x.now=Date.parse(pins.activationAt)-60000,x=>x.deployments.result.deployments[0].versions[0].percentage=50]){
   const x=same(before);fault(x);assert.throws(()=>prepareOffline1121RetainedActivation({...args,observation:x}));
  }
  assert.throws(()=>prepareOffline1121RetainedActivation({...args,observation:after}));
  assert.throws(()=>verifyOffline1121RetainedActivation({...final,plan:{...plan}}));
  assert.throws(()=>verifyOffline1121RetainedActivation({...final,ackHash:'f'.repeat(64)}));
  assert.throws(()=>verifyOffline1121RetainedActivation({...final,notBefore:at+1000}));
  for(const fault of [x=>x.settings.bindings=same(priorBindings),x=>x.schema.result[0].results.pop(),x=>x.deployments.result.deployments[0].created_on=pins.activationAt,x=>x.deployments.result.deployments[1].id=id(999)]){
   const x=same(after);fault(x);assert.throws(()=>verifyOffline1121RetainedActivation({...final,observation:x}));
  }


 // GEN59: independent retained rollback uses old upload + new activation
 // timestamps, not an invented upload in the new run. Both immutable
 // versions and the actual final V15 settings are still required.
 const {prepareOffline1121RetainedRollback,verifyOffline1121RetainedRollback}=require('../scripts/app-native-production-normal-deployment.cjs');
 const source={startedAt:before.now-1000,deployIntentAt:at,endedAt:after.now,deploymentHash:ackHash};
 const restored=same(after);restored.now=after.now+2000;
 restored.deployments.result.deployments.unshift({id:id(217),strategy:'percentage',created_on:new Date(after.now+1000).toISOString(),versions:[{version_id:old,percentage:100}]});restored.settings.bindings=same(priorBindings);
 const rb=prepareOffline1121RetainedRollback({input,workerId,observation:after,pins:rp,source});
 assert.deepEqual(JSON.parse(rb.body),{strategy:'percentage',versions:[{version_id:old,percentage:100}]});
 assert.equal(rb.remoteAuthorized,false);
 const rbDone=verifyOffline1121RetainedRollback({plan:rb,observation:restored,notBefore:after.now+1000});
 assert.equal(rbDone.activeVersion,15);assert.equal(rbDone.deploymentCount,15);assert.equal(rbDone.versionHash,rp.priorVersionHash);
 for(const fault of [x=>x.settings.bindings=same(newBindings),x=>x.candidateVersion.modules[0].content_base64='YQ==',x=>x.deployments.result.deployments[1].id=id(999),x=>x.schema.result[0].results.pop()]){
  const x=same(restored);fault(x);assert.throws(()=>verifyOffline1121RetainedRollback({plan:rb,observation:x,notBefore:after.now+1000}));
 }
 for(const fault of [{deploymentHash:'f'.repeat(64)},{deployIntentAt:at+1000},{endedAt:at-1},{startedAt:pins.deployIntentAt}]){
  assert.throws(()=>prepareOffline1121RetainedRollback({input,workerId,observation:after,pins:rp,source:{...source,...fault}}));
 }
 const lateAfter=same(after);lateAfter.now=Date.parse(pins.activationAt)+2000;lateAfter.deployments.result.deployments[0].created_on=pins.activationAt;
 assert.throws(()=>verifyOffline1121RetainedActivation({...final,observation:lateAfter}));
 const lateWitness={deploymentHash:ackHash,versionHash:rp.createdVersionHash,deployedAt:Date.parse(pins.activationAt),observedAt:lateAfter.now-1000,recordedAt:lateAfter.now-500,approvedAt:lateAfter.now,sourceEndedAt:source.endedAt};
 assert.throws(()=>prepareOffline1121RetainedRollback({input,workerId,observation:lateAfter,pins:rp,source}),/LATE_WITNESS/);
 const latePlan=prepareOffline1121RetainedRollback({input,workerId,observation:lateAfter,pins:rp,source,lateWitness});
 assert.equal(latePlan.remoteAuthorized,false);
 const lateRestored=same(lateAfter);lateRestored.now+=2000;lateRestored.settings.bindings=same(priorBindings);
 lateRestored.deployments.result.deployments.unshift({id:id(217),strategy:'percentage',created_on:new Date(lateAfter.now+1000).toISOString(),versions:[{version_id:old,percentage:100}]});
 assert.equal(verifyOffline1121RetainedRollback({plan:latePlan,observation:lateRestored,notBefore:lateAfter.now+1000}).activeVersion,15);
 for(const bad of [{deploymentHash:'f'.repeat(64)},{versionHash:'f'.repeat(64)},{sourceEndedAt:source.endedAt+1},{deployedAt:lateWitness.deployedAt+1},{observedAt:lateWitness.deployedAt-1},{recordedAt:lateWitness.observedAt-1},{approvedAt:lateWitness.recordedAt-1}]){
  assert.throws(()=>prepareOffline1121RetainedRollback({input,workerId,observation:lateAfter,pins:rp,source,lateWitness:{...lateWitness,...bad}}),/LATE_WITNESS/);
 }
 assert.throws(()=>prepareOffline1121RetainedRollback({input,workerId,observation:after,pins:rp,source,lateWitness}),/LATE_WITNESS/);

 // Retained sequence checks its real helper with simulated provider calls.
 async function sequenceFixture(fault){
  let time=before.now,posts=0,health=0,authorizations=0;const reports=[];
  const approve=async()=>true;approve.assertLocal=()=>true;
  const day=new Date(time).toISOString().slice(0,10);
  const measure=async()=>({d1:{withinReserve:true,observedAt:new Date(time).toISOString(),day,rowsRead:fault==='quota'?4000000:100,rowsWritten:0},worker:{withinReserve:true,observedAt:new Date(time).toISOString(),day,requests:100}});
  const run=require('../scripts/app-native-production-normal-execution.cjs').createOffline1121RetainedSequence({input,workerId,pins:rp,audit:retained1121Audit,authorize:approve,
   authorizeMutation:async(phase,scope)=>{authorizations++;assert.equal(phase,'DEPLOY');assert.equal(scope.createdVersionHash,rp.createdVersionHash);return fault!=='auth'},
   measure,readBefore:async()=>({...same(before),now:time}),recheck:async()=>fault!=='drift',
   readAfter:async()=>{const x=same(after);x.now=time;x.deployments.result.deployments[0].created_on=new Date(time-1).toISOString();if(fault==='after')x.settings.bindings=[];return x},
   request:async(url,o,kind)=>{posts++;assert.equal(kind,'V16_RETAINED_DEPLOY');assert.equal(url,'https://api.cloudflare.com/client/v4/accounts/'+input.accountId+'/workers/scripts/'+spec.worker+'/deployments');assert.deepEqual(JSON.parse(o.body),{strategy:'percentage',versions:[{version_id:next,percentage:100}]});assert.equal(o.method,'POST');time+=1000;if(fault==='timeout')throw Error('fixture');return {ok:fault!=='http500',redirected:false,headers:new Headers(),json:async()=>({success:true,errors:[],result:{id:fault==='ack'?id(999):id(216)}})}},
   publicGet:async(url,o)=>{health++;assert.equal(o.method,'GET');const isHealth=url.endsWith('/health');return {status:isHealth?200:401,redirected:false,headers:new Headers(),json:async()=>isHealth?{ok:true,service:'production-normal-candidate',setupEnabled:false,d1:true,businessEnabled:true,scheduleEnabled:true,longSessionEnabled:true,developerEnabled:true,developerPinEnabled:true,developerMasterEnabled:true,lastAccessEnabled:true}:{ok:false,error:'unauthorized'}}},
   fresh:async()=>({name:'default',remaining:100,at:time,seconds:100,quota:1200,windowSeconds:300}),reserve:()=>fault!=='budget',clock:()=>time,report:(n,d)=>reports.push([n,d])});
  if(fault){await assert.rejects(run);assert.equal(posts,['timeout','http500','ack','after'].includes(fault)?1:0);if(posts)assert.ok(reports.some(([n])=>n==='V16_RETAINED_STOP_NO_RETRY'))}
  else{const done=await run();assert.equal(done.deploymentPosts,1);assert.equal(done.versionUploads,0);assert.equal(done.healthVerified,true);assert.equal(posts,1);assert.equal(health,4);assert.equal(authorizations,1)}
  const oldPosts=posts;await assert.rejects(run,/REPEAT_NO_RETRY/);assert.equal(posts,oldPosts);
 }
 retainedSequenceChecks=async()=>{for(const fault of [null,'quota','auth','drift','budget','timeout','http500','ack','after'])await sequenceFixture(fault)};
 }

const late=same(make(true));late.now=Date.parse(pins.activationAt)+120000;late.deployments.result.deployments[0].created_on=pins.activationAt;assert.equal(verify1121Readback(late).state,'v16-late-active-observed');
assert.equal(w.selected({inputs:{v16_result_readback:'true'}}),true);assert.equal(w.selected({inputs:{ordinary_readback:'true'}}),false);assert.throws(()=>w.selected({inputs:{v16_result_readback:'true',entry_menu_inspect:'true'}}));
const prefix='PRODUCTION_NORMAL_EXECUTION_PHASE ',p=w.pins,base={sourceVersionHash:p.priorVersionHash,sourceDeploymentHash:p.priorDeploymentHash,packageDigest:p.packageDigest,assetDigest:p.assetDigest,activationAt:p.activationAt};
const log=[prefix+'PUBLIC_UPLOAD_INTENT '+JSON.stringify({...base,intentAt:p.uploadIntentAt}),prefix+'PUBLIC_UPLOAD_ACK_NOT_FINAL '+JSON.stringify({digest:p.createdVersionHash}),prefix+'PUBLIC_DEPLOY_INTENT '+JSON.stringify({...base,intentAt:p.deployIntentAt}),prefix+'V16_MATCH_DEPLOY_AUTHORIZED '+JSON.stringify({...base,runId:49612317696,executionRevision:p.revision,applicationRevision:p.applicationRevision,createdVersionHash:p.createdVersionHash,intentAt:p.deployIntentAt}),prefix+'PUBLIC_STOP_NO_RETRY '+JSON.stringify({phase:'DEPLOY',mutationAttempts:2,retryAllowed:false}),'PRODUCTION_NORMAL_EXECUTION_NO_GO_PUBLIC_DEPLOY_RESULT_UNKNOWN_NO_RETRY'];
assert.equal(w.verifySourceLog(log.join('\n')),true);
for(const bad of [log.slice(1),[...log,log[0]],[...log,prefix+'PUBLIC_DEPLOY_ACK_NOT_FINAL {}']])assert.throws(()=>w.verifySourceLog(bad.join('\n')));
const yaml=fs.readFileSync(path.join(__dirname,'../.github/workflows/app-native-production-normal-readback.yml'),'utf8');assert.match(yaml,/!\(inputs\.v16_result_readback && \(inputs\.entry_menu_inspect \|\| inputs\.ordinary_readback \|\| inputs\.initial_release_readback\)\)/);
// Exercise the actual credentialed authorization against fixed source
// identifiers and an owner/environment fixture, never live credentials.
function fixture(fault,retained=false){
 const retainedRollback=retained==='rollback';
 const repo='hitoriojisan52/zenryoku-smash-staging',owner={id:357278270,login:'hitoriojisan52',type:'User'},repoId=1459765623,rev='a'.repeat(40),runId=90000001,runNumber=90,permitId=90000002,clock=()=>Date.parse(retained?'2026-12-15T19:40:00Z':'2026-12-15T19:00:00Z'),at=clock();
 const wf='.github/workflows/app-native-production-normal-readback.yml',sourceWf='.github/workflows/app-native-production-normal-closed.yml',envName='app-native-business-production',envId=90001;
 const iso=n=>new Date(n).toISOString();
 const comment=(id,body,issue,created)=>({id,body:typeof body==='string'?body:JSON.stringify(body),issue_url:'https://api.github.com/repos/'+repo+'/issues/'+issue,author_association:'OWNER',user:owner,created_at:iso(created),updated_at:iso(created)});
 const run=(id,workflow_id,run_number,head_sha,file,created,updated,status,conclusion)=>({id,workflow_id,run_number,head_sha,head_branch:'main',run_attempt:1,event:'workflow_dispatch',path:file,actor:owner,triggering_actor:owner,repository:{id:repoId},head_repository:{id:repoId},created_at:iso(created),updated_at:iso(updated),status,conclusion});
 const srcScope=Object.fromEntries(Object.entries(p).filter(([k])=>!['createdVersionHash','packageDigest','packageBytes','uploadIntentAt','deployIntentAt'].includes(k)));
 const permit=w.permitExpected(rev,runNumber,iso(at+(fault==='expired'?-1:1800000)));
 const records={
 '/issues/comments/7745270586':comment(7745270586,'本番書込・再配備・LINE通信・切戻しは禁止として、後続を自律継続してください。',1121,p.deployIntentAt+60000),
 ['/issues/comments/'+permitId]:comment(permitId,permit,517,at-30000),
 ['/issues/comments/7745051678']:comment(7745051678,{kind:'zs-prod-1121-v16-update-approval-v1',...srcScope},517,p.uploadIntentAt-302843),
 ['/issues/comments/7745053241']:comment(7745053241,{kind:'zs-prod-1121-v16-update-permit-v1',approvalRecord:7745051678,...srcScope,validUntil:'2026-12-15T19:00:00.000Z'},517,p.uploadIntentAt-299843),
 ['/actions/runs/'+runId]:run(runId,442284342,runNumber,rev,wf,at-20000,at,'in_progress',null),
 '/actions/runs/49612317696':run(49612317696,442113753,60,p.revision,sourceWf,p.uploadIntentAt-240000,p.deployIntentAt+3000,'completed','failure'),
 '/actions/jobs/152786136675':{id:152786136675,run_id:49612317696,run_attempt:1,head_sha:p.revision,name:'deploy_closed',status:'completed',conclusion:'failure',started_at:iso(p.uploadIntentAt-30000),completed_at:iso(p.deployIntentAt+3000)},
 '/branches/production':{protected:true,commit:{sha:p.previousProductionRevision}},
 ['/environments/'+envName]:{name:envName,id:envId,can_admins_bypass:false,deployment_branch_policy:{protected_branches:false,custom_branch_policies:true},protection_rules:[{type:'branch_policy'},{type:'required_reviewers',prevent_self_review:false,reviewers:[{type:'User',reviewer:owner}]}]},
 ['/environments/'+envName+'/deployment-branch-policies']:{total_count:2,branch_policies:['main','production'].map(name=>({name,type:'branch'}))},
 ['/actions/runs/'+runId+'/approvals']:[{state:'approved',user:owner,environments:[{id:envId,name:envName}]}],
 ['/actions/runs/'+runId+'/jobs?per_page=100']:{total_count:2,jobs:['offline','diagnose'].map(name=>({name,run_id:runId,run_attempt:1,head_sha:rev,status:name==='offline'?'completed':'in_progress',conclusion:name==='offline'?'success':null}))}
 };

 if(retained){
  const api=require('../scripts/app-native-production-normal-execution.cjs'),fields=api.retained1121SourceFields(),approvalId=90000003,scope={...srcScope,revision:rev,workflowId:442113753,runNumber,...fields};
  records['/issues/comments/'+approvalId]=comment(approvalId,{kind:'zs-prod-1121-v16-retained-approval-v1',...scope},517,at-40000);
  records['/issues/comments/'+permitId]=comment(permitId,{kind:'zs-prod-1121-v16-retained-permit-v1',approvalRecord:approvalId,...scope,validUntil:iso(at+(fault==='expired'?-1:1800000))},517,at-30000);
  const auditId=fields.auditRecord,auditAt=Date.parse('2026-12-15T19:27:59Z');
  records['/issues/comments/'+auditId]=comment(auditId,api.retained1121AuditText,1121,auditAt);
  records['/issues/comments/'+auditId].created_at=records['/issues/comments/'+auditId].updated_at='2026-12-15T19:27:59Z';
  const current=run(runId,442113753,runNumber,rev,sourceWf,at-20000,at,'in_progress',null);current.repository.full_name=repo;records['/actions/runs/'+runId]=current;
  const jobs=['offline','deploy_closed','deploy_production_candidate','prepare_line_menu','migrate_apac','reserve_initial_developer','publish_initial_surface'];
  records['/actions/runs/'+runId+'/jobs?per_page=100']={total_count:jobs.length,jobs:jobs.map(name=>({name,run_id:runId,run_attempt:1,head_sha:rev,status:name==='deploy_closed'?'in_progress':'completed',conclusion:name==='deploy_closed'?null:name==='offline'?'success':'skipped'}))};
  if(fault==='audit')records['/issues/comments/'+auditId].body+='changed';
  if(fault==='audit-owner')records['/issues/comments/'+auditId].user={...owner,id:1};
  if(fault==='source-hash')records['/issues/comments/'+permitId].body=JSON.stringify({...JSON.parse(records['/issues/comments/'+permitId].body),createdVersionHash:'f'.repeat(64)});
 }

 let recoveryLog=null;
 if(retainedRollback){
  const api=require('../scripts/app-native-production-normal-execution.cjs'),fields=api.retained1121SourceFields(),rollbackApprovalId=90000004,retainedApprovalId=90000005,retainedPermitId=90000006,recoveryRunId=90001000,recoveryJobId=90001001,recoveryRev='e'.repeat(40),recoveryNumber=89;
  const recoveryAt=at-120000,recoveryCreated=recoveryAt-30000,recoveryStarted=recoveryAt-10000,recoveryEnded=recoveryAt+1000;
  const sourceScope={...srcScope,revision:recoveryRev,runNumber:recoveryNumber,...fields},deploymentHash='d'.repeat(64),conclusion=fault==='post-ack-failure'||fault==='unknown-ack'||fault?.startsWith('late-')&&fault!=='late-success'?'failure':'success';
  records['/issues/comments/'+retainedApprovalId]=comment(retainedApprovalId,{kind:'zs-prod-1121-v16-retained-approval-v1',...sourceScope},517,recoveryCreated-2000);
  records['/issues/comments/'+retainedPermitId]=comment(retainedPermitId,{kind:'zs-prod-1121-v16-retained-permit-v1',approvalRecord:retainedApprovalId,...sourceScope,validUntil:iso(recoveryAt+60000)},517,recoveryCreated-1000);
  const recoveryRun=run(recoveryRunId,442113753,recoveryNumber,recoveryRev,sourceWf,recoveryCreated,recoveryEnded,'completed',conclusion);recoveryRun.repository.full_name=repo;records['/actions/runs/'+recoveryRunId]=recoveryRun;
  records['/actions/jobs/'+recoveryJobId]={id:recoveryJobId,run_id:recoveryRunId,run_attempt:1,head_sha:recoveryRev,name:'deploy_closed',status:'completed',conclusion,started_at:iso(recoveryStarted),completed_at:iso(recoveryEnded)};
  const scope={...srcScope,revision:rev,workflowId:442113753,runNumber,sourceRunId:recoveryRunId,sourceJobId:recoveryJobId,sourceConclusion:conclusion,sourceExecutionRevision:recoveryRev,sourceVersionHash:p.createdVersionHash,sourceDeploymentHash:deploymentHash,sourcePackageDigest:p.packageDigest,retainedApprovalId,retainedPermitId};
  if(fault?.startsWith('late-')){
   const lateWitnessId=90000007,deployedAt=iso(recoveryEnded+5000),observedAt=iso(recoveryEnded+10000);
   scope.lateWitnessId=lateWitnessId;
   const witness={kind:'zs-prod-1121-v16-retained-late-observation-v1',sourceRunId:recoveryRunId,sourceJobId:recoveryJobId,sourceExecutionRevision:recoveryRev,retainedApprovalId,retainedPermitId,auditRecord:fields.auditRecord,targetHash:p.targetHash,versionHash:p.createdVersionHash,deploymentHash,deployedAt,observedAt};
   if(fault==='late-hash')witness.deploymentHash='f'.repeat(64);
   if(fault==='late-time')witness.deployedAt=iso(recoveryEnded-1);
   if(fault==='late-job')witness.sourceJobId=1;
   records['/issues/comments/'+lateWitnessId]=comment(lateWitnessId,witness,517,at-50000);
   if(fault==='late-owner')records['/issues/comments/'+lateWitnessId].user={...owner,id:1};
   if(fault==='late-edited')records['/issues/comments/'+lateWitnessId].updated_at=iso(at-49000);
   if(fault==='late-after-approval')records['/issues/comments/'+lateWitnessId].created_at=records['/issues/comments/'+lateWitnessId].updated_at=iso(at-35000);
  }
  records['/issues/comments/'+rollbackApprovalId]=comment(rollbackApprovalId,{kind:'zs-prod-1121-v16-retained-rollback-approval-v1',...scope},517,at-40000);
  records['/issues/comments/'+permitId]=comment(permitId,{kind:'zs-prod-1121-v16-retained-rollback-permit-v1',approvalRecord:rollbackApprovalId,...scope,validUntil:iso(at+(fault==='expired'?-1:1800000))},517,at-30000);
  const authorized={runId:recoveryRunId,executionRevision:recoveryRev,applicationRevision:p.applicationRevision,sourceVersionHash:p.priorVersionHash,sourceDeploymentHash:p.priorDeploymentHash,createdVersionHash:p.createdVersionHash,packageDigest:p.packageDigest,assetDigest:p.assetDigest,activationAt:p.activationAt,auditRecord:fields.auditRecord,approvalId:retainedApprovalId,permitId:retainedPermitId,intentAt:recoveryAt};
  recoveryLog=[prefix+'V16_RETAINED_DEPLOY_INTENT '+JSON.stringify({createdVersionHash:p.createdVersionHash,sourceDeploymentHash:p.priorDeploymentHash,auditRecord:fields.auditRecord,intentAt:recoveryAt,activationAt:p.activationAt}),prefix+'V16_RETAINED_DEPLOY_AUTHORIZED '+JSON.stringify(authorized),...(fault==='unknown-ack'||fault?.startsWith('late-')&&fault!=='late-success'?[]:[prefix+'V16_RETAINED_DEPLOY_ACK_NOT_FINAL '+JSON.stringify({digest:deploymentHash})]),...(conclusion==='failure'?[prefix+'V16_RETAINED_STOP_NO_RETRY '+JSON.stringify({phase:fault==='unknown-ack'||fault?.startsWith('late-')?'DEPLOY':'FINAL_READBACK',mutationAttempts:1,retryAllowed:false})]:[])];
  if(fault==='retained-log')recoveryLog.shift();
  if(fault==='retained-approval')records['/issues/comments/'+retainedApprovalId].body='{}';
  if(fault==='retained-permit')records['/issues/comments/'+retainedPermitId].body='{}';
  if(fault==='retained-job')records['/actions/jobs/'+recoveryJobId].head_sha='c'.repeat(40);
 }
 if(fault==='owner')records['/issues/comments/'+permitId].user={...owner,id:1};
 if(fault==='old-permit')records['/issues/comments/'+permitId].body=records['/issues/comments/7745053241'].body;
 if(fault==='source-job')records['/actions/jobs/152786136675'].run_id=1;
 if(fault==='source-permit')records['/issues/comments/7745053241'].body='{}';
 if(fault==='environment')records['/environments/'+envName].can_admins_bypass=true;
 if(fault==='parallel')records['/actions/runs/'+runId+'/jobs?per_page=100'].total_count=3;
 if(fault==='no-review')records['/actions/runs/'+runId+'/approvals']=[];
 if(fault==='production')records['/branches/production'].commit.sha='b'.repeat(40);
 let main=true,githubCalls=0,cloudCalls=0;
 const options={env:{GITHUB_SHA:rev,GITHUB_RUN_ID:String(runId),GITHUB_RUN_NUMBER:String(runNumber),GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repoId),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'diagnose',GITHUB_ACTOR_ID:String(owner.id),GITHUB_ACTOR:owner.login,GITHUB_WORKFLOW_REF:repo+'/'+wf+'@refs/heads/main',GITHUB_WORKFLOW_SHA:rev,ZS_APP_PROD_EXPECTED_SHA:rev,ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true',GITHUB_TOKEN:'fictional-github-token-for-fixture'},event:{repository:{id:repoId},sender:owner,ref:'main',inputs:{expected_sha:rev,permit_record:String(permitId),v16_result_readback:'true'}},proveMain:async v=>main&&v===rev,clock,fetcher:async(url,o)=>{
   githubCalls++;assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');
   if(url==='https://fixture.actions.githubusercontent.com/retained'){assert.equal(o.headers,undefined);return new Response(recoveryLog.join('\n'));}
   if(retainedRollback&&url.endsWith('/actions/jobs/90001001/logs'))return new Response(null,{status:302,headers:{location:'https://fixture.actions.githubusercontent.com/retained'}});
   if(url==='https://fixture.actions.githubusercontent.com/source'){assert.equal(o.headers,undefined);return new Response((fault==='source-log'?log.slice(1):log).join('\n'));}
   if(url.endsWith('/actions/jobs/152786136675/logs'))return new Response(null,{status:302,headers:{location:'https://fixture.actions.githubusercontent.com/source'}});
   const u=new URL(url),key=u.pathname.slice(('/repos/'+repo).length)+u.search;assert.ok(Object.hasOwn(records,key),key);
   return Response.json(records[key]);
 }};
 if(retained){options.env.GITHUB_JOB='deploy_closed';options.env.GITHUB_WORKFLOW_REF=repo+'/'+sourceWf+'@refs/heads/main';options.event.inputs={expected_sha:rev,permit_record:String(permitId),v14_match_operation:retainedRollback?'v16_rollback':'v16_recover'}}
 return {options,changeMain:()=>{main=false},changePermit:()=>{records['/issues/comments/'+permitId].body='{}'},calls:()=>githubCalls,cloud:()=>cloudCalls};
}
(async()=>{
 await retainedSequenceChecks();
 const api=require('../scripts/app-native-production-normal-execution.cjs');

 // A separate retained activation log cannot masquerade as a new upload.
 const retainedLogScope={runId:90001000,executionRevision:'b'.repeat(40),applicationRevision:p.applicationRevision,sourceVersionHash:p.priorVersionHash,sourceDeploymentHash:p.priorDeploymentHash,createdVersionHash:p.createdVersionHash,packageDigest:p.packageDigest,assetDigest:p.assetDigest,activationAt:p.activationAt,auditRecord:7747134809,approvalId:90001001,permitId:90001002};
 const rat=p.deployIntentAt+3600000,rack='a'.repeat(64),rwindow={start:rat-1000,end:rat+1000,deploymentHash:rack,conclusion:'success'};
 const retainedLog=[prefix+'V16_RETAINED_DEPLOY_INTENT '+JSON.stringify({createdVersionHash:p.createdVersionHash,sourceDeploymentHash:p.priorDeploymentHash,auditRecord:7747134809,intentAt:rat,activationAt:p.activationAt}),prefix+'V16_RETAINED_DEPLOY_AUTHORIZED '+JSON.stringify({...retainedLogScope,intentAt:rat}),prefix+'V16_RETAINED_DEPLOY_ACK_NOT_FINAL '+JSON.stringify({digest:rack})];
 assert.equal(api.verifyRetained1121SourceLog(retainedLog.join('\n'),retainedLogScope,rwindow).deployIntentAt,rat);
 const stop=prefix+'V16_RETAINED_STOP_NO_RETRY '+JSON.stringify({phase:'DEPLOY',mutationAttempts:1,retryAllowed:false});
 assert.equal(api.verifyRetained1121SourceLog([...retainedLog.slice(0,2),stop].join('\n'),retainedLogScope,{...rwindow,conclusion:'failure'}).deployIntentAt,rat);
 for(const bad of [retainedLog.slice(1),retainedLog.slice(0,2),[...retainedLog,retainedLog[1]],[...retainedLog,log[0]], [...retainedLog,stop]])assert.throws(()=>api.verifyRetained1121SourceLog(bad.join('\n'),retainedLogScope,rwindow));
 assert.throws(()=>api.verifyRetained1121SourceLog(retainedLog.join('\n'),{...retainedLogScope,permitId:1},rwindow));

 assert.equal(api.v14MatchOperation({inputs:{v14_match_operation:'v16_recover'}}),'v16_recover');
 assert.throws(()=>api.v14MatchOperation({inputs:{v14_match_operation:'v16_recover',ordinary_public_update:'true'}}));
 for(const fault of [null,'expired','owner','old-permit','source-job','source-permit','source-log','environment','parallel','no-review','production','audit','audit-owner','source-hash']){
  const f=fixture(fault,true),auth=await api.connectedV14MatchAuthorization(f.options);
  if(fault){await assert.rejects(auth);await assert.rejects(auth,/AUTHORIZATION_TERMINAL/)}else{assert.equal(await auth(),true);assert.equal(await auth(),true);f.changePermit();await assert.rejects(auth)}
  assert.equal(f.cloud(),0);
 }
 for(const fault of [null,'post-ack-failure','unknown-ack','expired','owner','old-permit','source-job','source-permit','source-log','environment','parallel','no-review','production','audit','audit-owner','retained-log','retained-approval','retained-permit','retained-job','late-ok','late-hash','late-time','late-job','late-owner','late-edited','late-after-approval','late-success']){
  const f=fixture(fault,'rollback'),auth=await api.connectedV14MatchAuthorization(f.options);
  if(fault&&!['post-ack-failure','unknown-ack','late-ok'].includes(fault)){await assert.rejects(auth);await assert.rejects(auth,/AUTHORIZATION_TERMINAL/)}else{assert.equal(await auth(),true);assert.equal(await auth(),true);f.changePermit();await assert.rejects(auth)}
  assert.equal(f.cloud(),0);
 }
 await assert.rejects(w.authorization({env:{},event:{},proveMain:()=>true}),/AUTH/);
 await assert.rejects(w.run({env:{},authorize:async()=>true}),/AUTH/);
 for(const fault of [null,'expired','owner','old-permit','source-job','source-permit','source-log','environment','parallel','no-review','production']){
  const f=fixture(fault),authorize=await w.authorization(f.options);
  if(fault){await assert.rejects(authorize);await assert.rejects(authorize,/AUTH_TERMINAL/);}
  else{assert.equal(await authorize(),true);assert.equal(await authorize(),true);f.changePermit();await assert.rejects(authorize);}
  assert.equal(f.cloud(),0);
 }
 const f=fixture(null),auth=await w.authorization(f.options);assert.equal(await auth(),true);f.changeMain();await assert.rejects(auth,/MAIN/);
 console.log('PASS #60 fixed readback: active V15/V16/late, immutable code and bindings, inventory, source log, owner/single-use scope/environment/source provenance and terminal failure (no credentials)');
})().catch(e=>{console.error(e);process.exitCode=1});

