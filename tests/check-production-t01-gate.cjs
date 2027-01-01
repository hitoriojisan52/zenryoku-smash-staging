'use strict';
// Entirely fictional provider metadata and no network.
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {spec}=require('../scripts/app-native-production-target.cjs'),pkg=require('../scripts/app-native-production-normal-package.cjs'),gate=require('../scripts/app-native-production-normal-deployment.cjs');
const menu=require('../scripts/app-native-production-menu-v4-release-policy.cjs'),ledger=require('../scripts/q29-production-ledger-catalog.cjs').catalogPlan(),locks=require('../scripts/app-native-production-participation-lock-schema.cjs').participationLockPlan(),parking=require('../scripts/app-native-production-parking-schema.cjs').parkingSchemaPlan();
const {targetCommitment}=require('../scripts/app-native-production-initialization-execution.cjs');
const hash=v=>crypto.createHash('sha256').update(v).digest('hex'),canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x,vId=n=>n.toString(16).padStart(8,'0')+'-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const vi=ns=>({success:true,result:ns.map(number=>({id:vId(number),number,urls:[]})),result_info:{page:1,count:ns.length,total_count:ns.length,total_pages:1}}),di=(n,at)=>({id:vId(1000+n),strategy:'percentage',versions:[{version_id:vId(n),percentage:100}],created_on:new Date(at).toISOString()}),deps=d=>({success:true,result:{deployments:d}});
const sourceRevision='a'.repeat(40),revision='b'.repeat(40),workerId='1'.repeat(32),now=Date.parse('2027-01-01T00:00:00.000Z'),activationAt='2026-12-17T15:00:00.000Z',practiceRewardsFrom='2026-12-27T11:00:00.000Z';
const input={revision,accountId:'b'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',origin:spec.origin,loginChannelId:'9000000001',messagingChannelId:'9000000002',fullLiffId:'9000000001-AbCd1234',receiptDeploymentId:'fixture-production-gas-deployment',receiptFolderId:'fixture-production-folder',protected:{accountIds:['c'.repeat(32)],databaseIds:['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],origins:['https://zenryoku-smash-app-native-business-stage.fictional.workers.dev'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:['2012771887-50YzlwL5'],receiptDeploymentIds:['fixture-protected-gas-deployment'],receiptFolderIds:['fixture-protected-folder']}};
const priorInput={...input,revision:sourceRevision},bot='U'+'1'.repeat(32),bots={messagingBotId:bot,linkedBotId:bot},sort=rows=>rows.sort((a,b)=>a.name.localeCompare(b.name)),plain=o=>Object.entries(o).map(([name,text])=>({name,type:'plain_text',text}));
const baseFlags={...Object.fromEntries(pkg.publicBindingPlan(priorInput,{lastAccessSchemaVerified:true}).bindings.filter(b=>b.type==='plain_text').map(b=>[b.name,b.text])),
 ...pkg.initialReleaseConnectionPlan(priorInput,bots).desiredPlain,...pkg.offlineEntryReleaseConnectionPlan(priorInput,bots).entryFlags,...require('../scripts/app-native-production-1121.cjs').proposedBindings(activationAt),
 ZS_APP_PRODUCTION_RELEASE_ENABLED:'true',APP_NATIVE_MY_SMASH_NR_REFRESH_ENABLED:'true',ZS_APP_PRODUCTION_MINIAPP_LINK_ENABLED:'true',APP_NATIVE_PRACTICE_REWARDS_FROM:practiceRewardsFrom};
const bindings=sort([...plain(baseFlags),...pkg.publicBindingPlan(priorInput,{lastAccessSchemaVerified:true}).bindings.filter(b=>b.type!=='plain_text'),...gate.priorSecrets.concat(['APP_NATIVE_RECEIPT_GAS_KEY','APP_NATIVE_MESSAGING_SECRET']).map(name=>({name,type:'secret_text'}))]);
const assets=Object.fromEntries(Array.from({length:100},(_,i)=>['receipt-pdf-6.5.438/web/cmaps/fixture-'+i+'.bcmap',{type:'application/octet-stream',base64:Buffer.from('fixture-'+i).toString('base64')}]));
const code='// '+menu.activeMarker+' '+menu.a48ActiveMarker+' Q29_PRODUCTION_LEDGER_BRIDGE_V1 x-zs-q29-ledger-mode x-zs-q29-source-revision\nexport default {};';
const main=pkg.entry1121ModuleName, pdf=pkg.pdfPlan(assets),oldDigest=hash(code),tag=(digest,b)=>'zs-entry-offline-'+hash(digest+'\n'+pdf.digest+'\n'+hash(JSON.stringify(canonical(b)))).slice(0,40),oldTag=tag(oldDigest,bindings);
const vers=(n,at,text,b,annotation,extra={})=>({id:vId(n),number:n,urls:[],created_on:new Date(at).toISOString(),main_module:main,compatibility_date:'2026-11-24',compatibility_flags:[],cache_options:{enabled:false},annotations:{'workers/tag':annotation},modules:[{name:main,content_type:'application/javascript+module',content_base64:Buffer.from(text).toString('base64')}],assets:{config:pkg.pdfConfig},resources:{bindings:b},...extra});
const old=vers(32,now-1000,code,bindings,oldTag),ns=Array.from({length:31},(_,i)=>32-i),hist=ns.slice(0,-1).map((n,i)=>di(n,now-10000-i*1000));
const schema={success:true,result:[{success:true,results:ledger.after,meta:{rows_read:337,rows_written:0}}],ledgerState:{success:true,result:[{success:true,results:[{revision:2,certified_revision:2,write_open:0}],meta:{rows_read:1,rows_written:0}}]}};
const before={accountId:input.accountId,database:{uuid:input.databaseId,name:spec.database+'-apac'},worker:{id:workerId,name:spec.worker,deployed_on:new Date(now-10000).toISOString(),subdomain:{enabled:true,previews_enabled:false},observability:{enabled:false},logpush:false},subdomain:{enabled:true,previews_enabled:false},domains:[],zones:[],pages:[],scripts:[{id:spec.worker}],schedules:['0-9 3 * * *','0 15 * * *','*/5 * * * *'].map(cron=>({cron})),schema,activeVersion:old,version:old,bindings,settings:{bindings},secrets:bindings.filter(b=>b.type==='secret_text'),versions:vi(ns),deployments:deps(hist),now,doNamespaces:[]};
const pins={entryReleaseTransition:'retain',sourceRevision,priorTagPrefix:'zs-entry-offline-',activeNumber:32,targetHash:targetCommitment({accountId:input.accountId,workerId,databaseId:input.databaseId}),activeVersionHash:hash('zs-prod-version-v1\n'+old.id),activeDeploymentHash:hash('zs-prod-deployment-v1\n'+hist[0].id),packageDigest:oldDigest,assetDigest:pdf.digest,versionCount:31,deploymentCount:30,nrRefreshTransition:'retain',participationLockSchemaDigest:locks.afterDigest,parkingSchemaDigest:parking.afterDigest,miniappLinkTransition:'retain-a48',practiceRewardsTransition:'retain',practiceRewardsFrom};
const candidateCode=code+'\n// EntryTransferCompute entry-transfer-apac-ne-v1 apac-ne',candidateMain='d1-staging/app-native/production-t01.offline-candidate.mjs',pack={main:candidateMain,modules:{[candidateMain]:candidateCode},bytes:Buffer.byteLength(candidateCode),digest:hash(candidateCode),pdf,activationAt,miniappLinkTransition:'retain-a48',releaseAllowed:false,deploymentAllowed:false};
const namespace='2'.repeat(32),inventory=[{id:namespace,script:spec.worker,class:'EntryTransferCompute',use_sqlite:true}];
(async()=>{
 const args={input,workerId,before,pack,pins,activationAt};
 const reg=await gate.prepareOfflineT01Upload({...args,mode:'register'}),regCode=await reg.form.get(main).text(),regMeta=JSON.parse(await reg.form.get('metadata').text());
 assert.ok(regCode.startsWith(code));assert.deepEqual(regMeta.migrations,{new_tag:'zs-entry-transfer-compute-v1',new_sqlite_classes:['EntryTransferCompute']});
 assert.equal(regMeta.bindings.find(b=>b.name==='ZS_APP_PRODUCTION_REVISION').text,sourceRevision);
 assert.equal(regMeta.bindings.filter(b=>b.type==='durable_object_namespace').length,0);
 await assert.rejects(()=>gate.prepareOfflineT01Upload({...args,mode:'register',before:{...before,doNamespaces:inventory}}));
 const new33=vers(33,now+1000,regCode,bindings,reg.tag,{migrations:regMeta.migrations}),created33={...before,created:new33,createdBindings:bindings,versions:vi([33,...ns]),now:now+1000};
 assert.equal(gate.verifyOfflineT01Created({candidate:reg,observation:created33}).createdVersion,33);
 assert.throws(()=>gate.verifyOfflineT01Created({candidate:reg,observation:{...created33,created:{...new33,migrations:{new_tag:'evil'}}}}));
 const regPlan=gate.prepareOfflineT01Activation({candidate:reg,observation:created33});
 const regLive={...new33,migration_tag:'zs-entry-transfer-compute-v1'},hist33=[di(33,now+2000),...hist],after33={...created33,version:regLive,activeVersion:regLive,deployments:deps(hist33),now:now+2000,doNamespaces:inventory};
 const regResult=gate.verifyOfflineT01Activation({plan:regPlan,observation:after33,notBefore:now+1000});assert.equal(regResult.activeVersion,33);assert.equal(regResult.automaticRollbackAllowed,false);assert.equal(regResult.rollbackPlan,undefined);
 assert.throws(()=>gate.verifyOfflineT01Activation({plan:regPlan,observation:{...after33,doNamespaces:[]},notBefore:now+1000}));
 const direct=await gate.prepareOfflineT01Upload({...args,mode:'register',pins:{...pins,registrationDirect:true}});
 assert.equal(direct.method,'PUT');assert.equal(direct.path,'workers/scripts/'+spec.worker+'?bindings_inherit=strict');
 assert.deepEqual(JSON.parse(await direct.form.get('metadata').text()),regMeta);assert.equal(await direct.form.get(main).text(),regCode);
 const liveDirect={...after33,created:undefined,createdBindings:undefined};
 const directResult=gate.verifyOfflineT01DirectRegistration({candidate:direct,observation:liveDirect,notBefore:now});
 assert.equal(directResult.activeVersion,33);assert.equal(directResult.versionHash,regResult.versionHash);assert.equal(directResult.deploymentHash,regResult.deploymentHash);assert.equal(directResult.rollbackPlan,undefined);
 assert.throws(()=>gate.verifyOfflineT01Created({candidate:direct,observation:created33}));
 for(const change of [{doNamespaces:[]},{version:{...regLive,migration_tag:'wrong'}},{deployments:deps(hist)},{versions:vi([34,33,...ns])},{settings:{bindings:[]}},{schedules:[]},{schema:{...schema,result:[{...schema.result[0],results:[]}]}},{version:{...regLive,modules:old.modules}}])assert.throws(()=>gate.verifyOfflineT01DirectRegistration({candidate:direct,observation:{...liveDirect,...change},notBefore:now}));
 const registered={...after33,created:undefined,createdBindings:undefined,now:now+3000},newPins={...pins,activeNumber:33,activeVersionHash:regResult.versionHash,activeDeploymentHash:regResult.deploymentHash,packageDigest:reg.packageDigest,versionCount:32,deploymentCount:31,t01Namespace:namespace};
 const act=await gate.prepareOfflineT01Upload({...args,mode:'activate',before:registered,pins:newPins}),actMeta=JSON.parse(await act.form.get('metadata').text());
 assert.equal(actMeta.migrations,undefined);assert.equal(actMeta.bindings.find(b=>b.name==='ZS_APP_PRODUCTION_REVISION').text,revision);assert.deepEqual(actMeta.bindings.filter(b=>b.type==='durable_object_namespace'),[{name:'APP_NATIVE_ENTRY_TRANSFER_COMPUTE',type:'durable_object_namespace',class_name:'EntryTransferCompute'}]);
 const b34=actMeta.bindings.map(b=>b.type==='inherit'?{name:b.name,type:'secret_text'}:b.type==='durable_object_namespace'?{...b,namespace_id:namespace}:b),new34=vers(34,now+4000,candidateCode,b34,act.tag),created34={...registered,created:new34,createdBindings:b34,versions:vi([34,33,...ns]),now:now+4000};
 const actPlan=gate.prepareOfflineT01Activation({candidate:act,observation:created34});
 const live34={...new34,migration_tag:'zs-entry-transfer-compute-v1'},after34={...created34,version:live34,activeVersion:live34,bindings:b34,settings:{bindings:b34},deployments:deps([di(34,now+5000),...hist33]),now:now+5000};
 const done=gate.verifyOfflineT01Activation({plan:actPlan,observation:after34,notBefore:now+4000});assert.equal(done.activeVersion,34);assert.equal(done.rollbackPlan,undefined);
 assert.throws(()=>gate.verifyOfflineT01Activation({plan:actPlan,observation:{...after34,bindings:bindings},notBefore:now+4000}));
 assert.throws(()=>gate.verifyOfflineT01Activation({plan:actPlan,observation:{...after34,doNamespaces:[{...inventory[0],id:'3'.repeat(32)}]},notBefore:now+4000}));
 const postCatalog=require('../scripts/q29-production-entry-capacity.cjs').planCatalog().after,postSchema={...schema,result:[{...schema.result[0],results:postCatalog}]};
 const nextInput={...input,revision:'c'.repeat(40)},nextCode=candidateCode+'\n// fixed forward recovery fixture',nextPack={...pack,modules:{[candidateMain]:nextCode},bytes:Buffer.byteLength(nextCode),digest:hash(nextCode)};
 const current34={...after34,created:undefined,createdBindings:undefined,schema:postSchema,now:now+6000},pins34={...newPins,sourceRevision:revision,activeNumber:34,activeVersionHash:done.versionHash,activeDeploymentHash:done.deploymentHash,packageDigest:act.packageDigest,versionCount:33,deploymentCount:32};
 const retainArgs={input:nextInput,workerId,before:current34,pack:nextPack,pins:pins34,activationAt,mode:'retain'};
 const retain=await gate.prepareOfflineT01Upload(retainArgs),retainMeta=JSON.parse(await retain.form.get('metadata').text());
 assert.equal(retainMeta.migrations,undefined);assert.deepEqual(retainMeta.bindings.filter(b=>b.type==='durable_object_namespace'),actMeta.bindings.filter(b=>b.type==='durable_object_namespace'));
 await assert.rejects(()=>gate.prepareOfflineT01Upload({...retainArgs,before:{...current34,schema}}));
 await assert.rejects(()=>gate.prepareOfflineT01Upload({...retainArgs,before:{...current34,doNamespaces:[]}}));
 await assert.rejects(()=>gate.prepareOfflineT01Upload({...retainArgs,before:{...current34,settings:{bindings:bindings}}}));
 const b35=retainMeta.bindings.map(b=>b.type==='inherit'?{name:b.name,type:'secret_text'}:b.type==='durable_object_namespace'?{...b,namespace_id:namespace}:b),new35=vers(35,now+7000,nextCode,b35,retain.tag),created35={...current34,created:new35,createdBindings:b35,versions:vi([35,34,33,...ns]),now:now+7000};
 const retainPlan=gate.prepareOfflineT01Activation({candidate:retain,observation:created35}),live35={...new35,migration_tag:'zs-entry-transfer-compute-v1'},after35={...created35,version:live35,activeVersion:live35,bindings:b35,settings:{bindings:b35},deployments:deps([di(35,now+8000),...after34.deployments.result.deployments]),now:now+8000};
 const kept=gate.verifyOfflineT01Activation({plan:retainPlan,observation:after35,notBefore:now+7000});
 assert.equal(kept.activeVersion,35);assert.equal(kept.rollbackPlan,undefined);
 assert.throws(()=>gate.verifyOfflineT01Activation({plan:retainPlan,observation:{...after35,schema},notBefore:now+7000}));
 // Reuse the existing protected ordinary sequence; all callbacks below are
 // fictional and the direct request callback is only a recording stub.
 const {createOfflineT01UpdateSequence}=require('../scripts/app-native-production-normal-execution.cjs');
 assert.throws(()=>createOfflineT01UpdateSequence({t01Mode:'toString'}),/T01_MODE/);
 for(const fault of ['none','sparse','sparse-cache','sparse-drift','denied','unknown','bad-ack','bad-assets','bad-cache','bad-cache-shape','bad-tag','bad-result','drift','quota']){
  let tick=now,writes=0;const reports=[],authorize=async()=>true;authorize.assertLocal=()=>true;
  const get=async url=>url.endsWith('/health')?Response.json({ok:true,service:'production-normal-candidate',setupEnabled:false,d1:true,businessEnabled:true,scheduleEnabled:true,longSessionEnabled:true,developerEnabled:true,developerPinEnabled:true,developerMasterEnabled:true,lastAccessEnabled:true},{headers:{'x-zs-q29-ledger-mode':'certified','x-zs-q29-source-revision':sourceRevision}}):Response.json({ok:false,error:'unauthorized'},{status:401});
  const run=createOfflineT01UpdateSequence({...args,t01Mode:'register',pins:{...pins,registrationDirect:true},authorize,
   authorizeEntryMutation:async(phase,w)=>{assert.equal(phase,'REGISTER_DIRECT');assert.equal(w.packageDigest,direct.packageDigest);return fault!=='denied'},
   measure:async()=>({d1:{observedAt:new Date(tick).toISOString(),day:new Date(tick).toISOString().slice(0,10),rowsRead:fault==='quota'?5000000:200,rowsWritten:10,withinReserve:fault!=='quota'},worker:{observedAt:new Date(tick).toISOString(),day:new Date(tick).toISOString().slice(0,10),requests:10,withinReserve:true}}),
   clock:()=>tick,report:(n,d)=>reports.push({n,d}),readBefore:async()=>before,readCreated:async()=>assert.fail('direct must not use created phase'),
   readAfter:async id=>{assert.equal(id,null);tick=liveDirect.now;return ['drift','sparse-drift'].includes(fault)?{...liveDirect,doNamespaces:[]}:liveDirect},
   request:async(url,o,kind)=>{writes++;assert.equal(o.method,'PUT');assert.equal(kind,'T01_DIRECT_REGISTER');assert.ok(url.endsWith(direct.path));assert.equal(await o.body.get(main).text(),regCode);if(fault==='unknown')throw Error('unknown');const result=({sparse:{},'sparse-cache':{cache_options:{}},'sparse-drift':{},'bad-ack':{id:'wrong'},'bad-assets':{has_assets:false},'bad-cache':{cache_options:{enabled:true}},'bad-cache-shape':{cache_options:null},'bad-tag':{migration_tag:'wrong'},'bad-result':[]})[fault]??{id:spec.worker,has_assets:true,cache_options:{enabled:false}};return Response.json({success:true,errors:[],result});},
   publicGet:get,fresh:async()=>({name:'fixture',remaining:100,seconds:60,at:tick}),reserve:()=>true});
  if(['none','sparse','sparse-cache'].includes(fault)){const v=await run();assert.equal(v.activeVersion,33);assert.equal(v.deploymentPosts,0);assert.equal(v.versionUploads,1);assert.equal(v.healthVerified,true);}
  else await assert.rejects(run);
  assert.equal(writes,['denied','quota'].includes(fault)?0:1);await assert.rejects(run,/REPEAT_NO_RETRY/);
 }
 for(const [t01Mode,pre,created,after,pp,expected] of [['register',before,created33,after33,pins,reg],['activate',registered,created34,after34,newPins,act]]){
  for(const fault of ['none','denied','unknown','quota','health']){
   let tick=pre.now;const writes=[],permits=[],reports=[];
   const authorize=async()=>true;authorize.assertLocal=()=>true;
   const measure=async()=>{const observedAt=new Date(tick).toISOString(),day=observedAt.slice(0,10);return {d1:{observedAt,day,rowsRead:fault==='quota'?5000000:200,rowsWritten:10,withinReserve:fault!=='quota'},worker:{observedAt,day,requests:10,withinReserve:true}};};
   const run=createOfflineT01UpdateSequence({...args,t01Mode,pins:pp,authorize,measure,clock:()=>tick,report:(phase,data)=>reports.push({phase,data}),authorizeEntryMutation:async(phase,w)=>{permits.push(phase);assert.equal(w.packageDigest,expected.packageDigest);assert.equal(w.t01Mode,t01Mode);return fault!=='denied'||phase!=='DEPLOY';},
    readBefore:async()=>pre,readCreated:async()=>created,readAfter:async()=>after,
    request:async(url,o,kind)=>{assert.equal(o.method,'POST');if(kind==='PUBLIC_UPLOAD'){writes.push('UPLOAD');assert.deepEqual(JSON.parse(await o.body.get('metadata').text()),JSON.parse(await expected.form.get('metadata').text()));tick=created.now;if(fault==='unknown')throw Error('UNKNOWN');return Response.json({success:true,errors:[],result:{id:created.created.id,number:created.created.number}});}assert.equal(kind,'PUBLIC_DEPLOY');writes.push('DEPLOY');tick=after.now;return Response.json({success:true,errors:[],result:{id:after.deployments.result.deployments[0].id}});},
    publicGet:async(url)=>{const afterDeploy=writes.length===2,head={'x-zs-q29-ledger-mode':'certified','x-zs-q29-source-revision':afterDeploy&&t01Mode==='activate'?revision:sourceRevision};if(afterDeploy&&t01Mode==='activate'&&fault!=='health')head['x-zs-entry-transfer-do']='active';if(!afterDeploy&&fault==='health')head['x-zs-q29-ledger-mode']='legacy';
     return url.endsWith('/health')?Response.json({ok:true,service:'production-normal-candidate',setupEnabled:false,d1:true,businessEnabled:true,scheduleEnabled:true,longSessionEnabled:true,developerEnabled:true,developerPinEnabled:true,developerMasterEnabled:true,lastAccessEnabled:true},{headers:head}):Response.json({ok:false,error:'unauthorized'},{status:401});},
    fresh:async()=>({name:'fixture',remaining:100,seconds:60,at:tick}),reserve:()=>true});
   if(fault==='none'){const v=await run();assert.equal(v.state,'t01-'+t01Mode+'-offline-verified');assert.equal(v.versionBindingAdditions,t01Mode==='activate'?1:0);assert.equal(v.rowsWritten,0);assert.deepEqual(permits,['UPLOAD','DEPLOY']);}
   else await assert.rejects(run);
   assert.deepEqual(writes,['quota','health'].includes(fault)?[]:['denied','unknown'].includes(fault)?['UPLOAD']:['UPLOAD','DEPLOY']);
   if(fault!=='none'&&writes.length)assert.ok(reports.some(x=>x.phase==='PUBLIC_STOP_NO_RETRY'&&x.data.retryAllowed===false));
   await assert.rejects(run,/REPEAT_NO_RETRY/);
  }
 }
 console.log('T01 two-phase production ordinary gate mocked upload/readback/activation, exact namespace, wrong binding/namespace and unsafe rollback refusal PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
