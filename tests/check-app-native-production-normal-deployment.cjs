'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {pdfPlan,pdfConfig,moduleName,initialReleaseModuleName}=require('../scripts/app-native-production-normal-package.cjs');
const {prepareExistingReleaseActivation,verifyExistingReleaseActivation,prepareExistingVersionDeployment,verifyExistingVersionDeployment,prepareInitialReleaseVersionCandidate,verifyInitialReleaseVersionCreated,verifyInitialReleaseReclosureObservation,verifyInitialReleaseClosedRollbackObservation,initialReleaseClosedRecoveryWitness,verifyInitialReleaseClosedRecoveryWitness,verifyInitialReleaseClosedRecovery,verifyOrdinaryInventoryObservation,ordinaryRecoveryWitness,ordinaryRecoveryInventory,verifyOrdinaryRecovery,verifyOrdinaryRecoveryWitness,verifyOrdinaryPrior,prepareOrdinaryClosedUpload,verifyOrdinaryClosedReadback,prepareInitialReleaseClosedUpload,verifyInitialReleaseClosedReadback,prepareInitialReleaseClosedAssets,verifyOrdinaryInventoryTransition,prepareAssets,completionToken,prepareClosedUpload,verifyNewVersion,verifyInventoryTransition,verifyPriorSecrets,priorSecrets}=require('../scripts/app-native-production-normal-deployment.cjs');
const {createExistingReleaseActivationSequence,createInitialReleaseVersionUploadSequence,createOrdinaryClosedUpdateSequence,createInitialReleaseClosedSequence,createAssetTransfer,authorization,run}=require('../scripts/app-native-production-normal-execution.cjs');
const {spec}=require('../scripts/app-native-production-target.cjs');
const {ordinarySchemaPlan,initialFriendshipSchemaPlan,verifyOrdinarySchema}=require('../scripts/app-native-production-last-access-schema.cjs');
const input={revision:'a'.repeat(40),accountId:'b'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',origin:spec.origin,loginChannelId:'9000000001',messagingChannelId:'9000000002',fullLiffId:'9000000001-AbCd1234',receiptDeploymentId:'fixture-production-gas-deployment',receiptFolderId:'fixture-production-folder',protected:{accountIds:['c'.repeat(32)],databaseIds:['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],origins:['https://zenryoku-smash-app-native-business-stage.fictional.workers.dev'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:['2012771887-50YzlwL5'],receiptDeploymentIds:['fixture-protected-gas-deployment'],receiptFolderIds:['fixture-protected-folder']}};
const hash=v=>crypto.createHash('sha256').update(v).digest('hex'),id=n=>String(n).repeat(8)+'-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const assets=Object.fromEntries(Array.from({length:100},(_,i)=>['receipt-pdf-6.5.438/web/cmaps/fixture-'+i+'.bcmap',{type:'application/octet-stream',base64:Buffer.from('fixture-'+i).toString('base64')}]));
const source='export default {fetch:()=>new Response(null,{status:503})}';
const pack={main:moduleName,modules:{[moduleName]:source},bytes:Buffer.byteLength(source),digest:hash(source),pdf:pdfPlan(assets),releaseAllowed:false,deploymentAllowed:false};
const prior=priorSecrets.map(name=>({name,type:'secret_text'}));
const token='fixture.session.token',seed='s'.repeat(64),lineSecret='l'.repeat(32);
(async()=>{
 assert.equal(verifyPriorSecrets(prior),true);assert.throws(()=>verifyPriorSecrets(prior.slice(1)),/PRIOR_SECRETS/);
 const a=prepareAssets(pack,assets),manifest=JSON.parse(a.body).manifest,keys=Object.values(manifest).map(x=>x.hash);
 assert.equal(Object.keys(manifest).length,100);assert.ok(Object.values(manifest).every(x=>Object.keys(x).length===2));
 const batches=a.batches({jwt:token,buckets:[keys.slice(0,50),keys.slice(50)]});assert.equal(batches.requested,100);assert.equal(batches.forms.length,2);
 const k=keys[0],file=batches.forms[0].get(k);assert.equal(await file.text(),assets[Object.keys(assets)[0]].base64);assert.equal(file.type,'application/octet-stream');
 for(const buckets of [[['unknown']],[[k],[k]],Array.from({length:7},()=>[k]),[[]]])assert.throws(()=>a.batches({jwt:token,buckets}),/ASSET_/);
 assert.throws(()=>prepareAssets(pack,{...assets,[Object.keys(assets)[0]]:{type:'application/octet-stream',base64:'YQ=='}}),/ASSET_DRIFT/);
 const response={ok:true,redirected:false,status:201,body:{success:true,errors:[],result:{jwt:token}}};assert.equal(completionToken(response,true),token);assert.throws(()=>completionToken({...response,status:200},true),/ASSET_COMPLETION/);assert.throws(()=>completionToken(response,false),/ASSET_ACK/);
 for(const status of [200,202])for(const result of [undefined,null,{}])assert.equal(completionToken({...response,status,body:{success:true,errors:[],...(result===undefined?{}:{result})}},false),null);
 for(const result of [null,{},[],{jwt:null},{jwt:token},{other:true}]){
  if(result===null||Object.keys(result).length===0&&!Array.isArray(result))continue;
  assert.throws(()=>completionToken({...response,status:202,body:{success:true,errors:[],result}},false),/ASSET_ACK/);
 }
 for(const result of [null,{},undefined])assert.throws(()=>completionToken({...response,body:{success:true,errors:[],result}},true),/ASSET_COMPLETION/);
 assert.throws(()=>completionToken({...response,status:202},true),/ASSET_COMPLETION/);
 assert.throws(()=>completionToken({...response,status:202,body:{success:true,errors:[{}],result:null}},false),/ASSET_ACK/);
 const upload=prepareClosedUpload({input,seed,lineSecret,pack,priorVersionId:id(4),priorBindings:prior,assetJwt:token,lastAccessSchemaVerified:true});
 const meta=JSON.parse(await upload.form.get('metadata').text());
 assert.equal(upload.path,'workers/scripts/'+spec.worker+'?bindings_inherit=strict');assert.equal(meta.assets.config.run_worker_first,true);assert.equal(meta.assets.jwt,token);assert.equal(meta.bindings.filter(b=>b.type==='inherit').length,5);
 assert.ok(meta.bindings.filter(b=>b.type==='inherit').every(b=>!Object.hasOwn(b,'version_id')&&b.name===b.old_name&&!Object.hasOwn(b,'text')));
 assert.deepEqual(meta.bindings.filter(b=>b.type==='secret_text').map(b=>b.name),['APP_NATIVE_RECEIPT_GAS_KEY']);
 assert.equal(meta.bindings.find(b=>b.name==='ZS_APP_PRODUCTION_RELEASE_ENABLED').text,'false');
 assert.equal(meta.bindings.find(b=>b.name==='APP_NATIVE_LAST_ACCESS_ENABLED').text,'true');
 assert.throws(()=>prepareClosedUpload({input,seed,lineSecret,pack,priorVersionId:id(4),priorBindings:prior,assetJwt:token}),/UPLOAD_SCOPE/);
 assert.equal(await upload.form.get(pack.main).text(),source);
 assert.throws(()=>prepareClosedUpload({input,seed,lineSecret,pack,priorVersionId:id(4),priorBindings:prior.concat({name:'OTHER',type:'secret_text'}),assetJwt:token,lastAccessSchemaVerified:true}),/PRIOR_SECRETS/);
 const now=Date.parse('2026-12-05T14:45:00Z'),start=now-1000,created=new Date(now).toISOString();
 const version={id:id(5),number:5,urls:[],created_on:created,main_module:moduleName,compatibility_date:'2026-11-24',compatibility_flags:[],cache_options:{enabled:false},annotations:{'workers/tag':upload.tag},modules:[{name:moduleName,content_type:'application/javascript+module',content_base64:Buffer.from(source).toString('base64')}],assets:{config:pdfConfig}};
 const args={upload,pack,version,id:id(5),bindings:upload.expected,secrets:upload.expected.filter(b=>b.type==='secret_text'),notBefore:start,now};
 assert.equal(verifyNewVersion(args),true);
 for(const patch of [{urls:['public']},{number:4},{assets:{config:{...pdfConfig,run_worker_first:false}}},{assets:{}},{modules:[]},{annotations:{}}])assert.throws(()=>verifyNewVersion({...args,version:{...version,...patch}}),/VERSION_READBACK/);
 assert.throws(()=>verifyNewVersion({...args,secrets:args.secrets.slice(1)}),/BINDINGS/);
 assert.throws(()=>verifyNewVersion({...args,bindings:args.bindings.map(b=>b.name==='ZS_APP_PRODUCTION_RELEASE_ENABLED'?{...b,text:'true'}:b)}),/BINDINGS/);
 const inv=ns=>({success:true,result:ns.map(number=>({id:id(number),number,urls:[]})),result_info:{page:1,count:ns.length,total_count:ns.length,total_pages:1}});
 const dp=(n,at)=>({id:id(n+3),strategy:'percentage',versions:[{version_id:id(n),percentage:100}],created_on:new Date(at).toISOString()});
 const deps=d=>({success:true,result:{deployments:d}});
 const old=[dp(4,now-10000),dp(3,now-20000)],next=[dp(5,now),...old];
 const transition={beforeVersions:inv([4,3,2]),beforeDeployments:deps(old),afterVersions:inv([5,4,3,2]),afterDeployments:deps(next),priorId:id(4),newId:id(5),notBefore:start,now};
 assert.equal(verifyInventoryTransition(transition),true);
 assert.throws(()=>verifyInventoryTransition({...transition,afterVersions:inv([5,4,3])}),/INVENTORY/);
 assert.throws(()=>verifyInventoryTransition({...transition,afterDeployments:deps([next[0],old[1]])}),/DEPLOYMENTS/);
 assert.throws(()=>verifyInventoryTransition({...transition,afterDeployments:deps([{...next[0],versions:[{version_id:id(5),percentage:99}]},...old])}));
 // #981: repeatable closed update, without treating initial #4/#5 as universal.
 const ordinaryDeps=d=>({...deps(d),result_info:{page:1,count:d.length,total_count:d.length,total_pages:1,per_page:100}});
 const vId=n=>n.toString(16).padStart(8,'0')+'-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
 const vi=ns=>({success:true,result:ns.map(number=>({id:vId(number),number,urls:[]})),result_info:{page:1,count:ns.length,total_count:ns.length,total_pages:1}});
 const di=(n,at,seq=n)=>({id:vId(1000+seq),strategy:'percentage',versions:[{version_id:vId(n),percentage:100}],created_on:new Date(at).toISOString()});
 const before=[di(18,now-10000),di(17,now-20000)],after=[di(19,now),...before];
 const ordinary={beforeVersions:vi([18,17,16]),beforeDeployments:ordinaryDeps(before),afterVersions:vi([19,18,17,16]),afterDeployments:ordinaryDeps(after),priorId:vId(18),newId:vId(19),notBefore:start,now};
 assert.deepEqual(verifyOrdinaryInventoryTransition(ordinary),{priorNumber:18,newNumber:19,versionCount:4,deploymentCount:3,remoteAuthorized:false});
 assert.deepEqual(verifyOrdinaryInventoryTransition({...ordinary,beforeVersions:vi([18]),beforeDeployments:ordinaryDeps([before[0]]),afterVersions:vi([19,18]),afterDeployments:ordinaryDeps(after.slice(0,2))}),{priorNumber:18,newNumber:19,versionCount:2,deploymentCount:2,remoteAuthorized:false});
 const rejected=[
  {priorId:vId(17)}, {newId:vId(18)}, {newId:vId(20)}, {now:start-1},
  {notBefore:now+1}, {afterVersions:vi([20,18,17,16])}, {afterVersions:vi([19,18,17])},
  {afterVersions:vi([19,18,17,17])},{afterVersions:{...vi([19,18,17,16]),result_info:{page:1,count:4,total_count:5,total_pages:2}}},
  {beforeVersions:{...ordinary.beforeVersions,errors:[{}]}},
  {afterVersions:{...ordinary.afterVersions,result:ordinary.afterVersions.result.map((v,i)=>i===0?{...v,urls:['public']}:v)}},
  {beforeDeployments:ordinaryDeps([before[1],before[0]])},
  {beforeDeployments:ordinaryDeps([before[0],di(15,now-20000)])},
  {afterDeployments:ordinaryDeps([after[0],before[1],before[0]])},
  {afterDeployments:ordinaryDeps([after[0],before[0]])},
  {afterDeployments:ordinaryDeps([{...after[0],versions:[{version_id:vId(19),percentage:99}]},...before])},
  {afterDeployments:ordinaryDeps([{...after[0],id:before[0].id},...before])},
  {afterDeployments:ordinaryDeps([di(19,now+1),...before])},
  {afterDeployments:ordinaryDeps([di(19,start-1),...before])},
  {afterDeployments:ordinaryDeps([after[0],{...before[0],created_on:new Date(now-9000).toISOString()},before[1]])},
  {beforeVersions:vi(Array.from({length:100},(_,i)=>i+1))},
  {afterDeployments:{...ordinaryDeps(after),errors:[{}]}},
  {beforeDeployments:ordinaryDeps([])}, {beforeVersions:vi([])}
 ];
 for(const patch of rejected)assert.throws(()=>verifyOrdinaryInventoryTransition({...ordinary,...patch}));
 console.log('GEN12 repeatable inventory: 2 accepted, '+rejected.length+' rejected');
 // GEN13: closed ordinary update retains all six secrets and all existing
 // nonsecret values except the source revision, then proves exact new version.
 const priorRevision='c'.repeat(40);
 const priorProof=verifyOrdinaryPrior({versions:ordinary.beforeVersions,deployments:ordinary.beforeDeployments,priorId:vId(18),priorRevision,now:start});
 const priorFull=upload.expected.map(b=>b.name==='ZS_APP_PRODUCTION_REVISION'?{...b,text:priorRevision}:b);
 const priorSecretList=priorFull.filter(b=>b.type==='secret_text');
 const ordinaryArgs={input,pack,prior:priorProof,priorBindings:priorFull,priorSecretList,assetJwt:token,lastAccessSchemaVerified:true};
 const ordinaryUpload=prepareOrdinaryClosedUpload(ordinaryArgs);
 const ordinaryMeta=JSON.parse(await ordinaryUpload.form.get('metadata').text());
 assert.equal(ordinaryMeta.bindings.filter(b=>b.type==='inherit').length,6);
 assert.equal(ordinaryMeta.bindings.filter(b=>b.type==='secret_text').length,0);
 assert.ok(ordinaryMeta.bindings.filter(b=>b.type==='inherit').every(b=>b.name===b.old_name&&!Object.hasOwn(b,'text')));
 assert.equal(ordinaryMeta.bindings.find(b=>b.name==='ZS_APP_PRODUCTION_REVISION').text,input.revision);
 assert.equal(ordinaryUpload.deploymentAllowed,false);
 const ordinaryVersion={...version,id:vId(19),number:19,annotations:{'workers/tag':ordinaryUpload.tag}};
 const readback={upload:ordinaryUpload,pack,version:ordinaryVersion,id:vId(19),bindings:ordinaryUpload.expected,secrets:priorSecretList,afterVersions:ordinary.afterVersions,afterDeployments:ordinary.afterDeployments,notBefore:start,now};
 assert.equal(verifyOrdinaryClosedReadback(readback).newNumber,19);
 const releasePack={...pack,main:initialReleaseModuleName,modules:{[initialReleaseModuleName]:source}};
 assert.deepEqual(prepareInitialReleaseClosedAssets(releasePack,assets).body,a.body);
 assert.throws(()=>prepareAssets(releasePack,assets),/PACKAGE/);
 assert.throws(()=>prepareOrdinaryClosedUpload({...ordinaryArgs,pack:releasePack}),/PACKAGE/);
 assert.throws(()=>prepareInitialReleaseClosedUpload(ordinaryArgs),/PACKAGE/);
 const releaseUpload=prepareInitialReleaseClosedUpload({...ordinaryArgs,pack:releasePack});
 const releaseMeta=JSON.parse(await releaseUpload.form.get('metadata').text());
 assert.equal(releaseUpload.publicationAllowed,false);assert.equal(releaseUpload.deploymentAllowed,false);
 assert.equal(releaseMeta.main_module,initialReleaseModuleName);
 assert.deepEqual(releaseMeta.bindings,ordinaryMeta.bindings);
 assert.equal(releaseMeta.bindings.find(b=>b.name==='ZS_APP_PRODUCTION_RELEASE_ENABLED').text,'false');
 const releaseVersion={...ordinaryVersion,main_module:initialReleaseModuleName,annotations:{'workers/tag':releaseUpload.tag},modules:[{...ordinaryVersion.modules[0],name:initialReleaseModuleName}]};
 const releaseReadback={...readback,upload:releaseUpload,pack:releasePack,version:releaseVersion,bindings:releaseUpload.expected};
 assert.equal(verifyInitialReleaseClosedReadback(releaseReadback).newNumber,19);
 assert.throws(()=>verifyOrdinaryClosedReadback(releaseReadback),/READBACK_SCOPE/);
 assert.throws(()=>verifyInitialReleaseClosedReadback(readback),/READBACK_SCOPE/);
 assert.throws(()=>ordinaryRecoveryWitness({upload:releaseUpload,pack:releasePack}),/PACKAGE/);
 for(const patch of [{priorBindings:priorFull.map(b=>b.name==='ZS_APP_PRODUCTION_RELEASE_ENABLED'?{...b,text:'true'}:b)},{priorBindings:priorFull.concat({name:'APP_NATIVE_NOTIFICATION_SEND_ENABLED',type:'plain_text',text:'true'})},{priorSecretList:priorSecretList.slice(1)},{lastAccessSchemaVerified:false}])assert.throws(()=>prepareInitialReleaseClosedUpload({...ordinaryArgs,pack:releasePack,...patch}));
 for(const patch of [{version:{...releaseVersion,urls:['https://fixture.invalid']}},{version:{...releaseVersion,modules:[{...releaseVersion.modules[0],content_base64:'YQ=='}]}},{bindings:releaseUpload.expected.map(b=>b.name==='ZS_APP_PRODUCTION_RELEASE_ENABLED'?{...b,text:'true'}:b)},{afterVersions:ordinary.beforeVersions}])assert.throws(()=>verifyInitialReleaseClosedReadback({...releaseReadback,...patch}));
 console.log('GEN32 initial-release code-only closed upload/readback contract PASS');
 assert.throws(()=>verifyNewVersion({...readback,version:ordinaryVersion}),/VERSION_READBACK/);
 let rejectedOrdinary=0;
 for(const patch of [{prior:{...priorProof}},{priorBindings:priorFull.slice(1)},{priorSecretList:priorSecretList.slice(1)},{lastAccessSchemaVerified:false},{priorBindings:priorFull.map(b=>b.name==='ZS_APP_PRODUCTION_RELEASE_ENABLED'?{...b,text:'true'}:b)},{priorBindings:priorFull.map(b=>b.name==='ZS_APP_PRODUCTION_REVISION'?{...b,text:input.revision}:b)}]){
  assert.throws(()=>prepareOrdinaryClosedUpload({...ordinaryArgs,...patch}));rejectedOrdinary++;
 }
 for(const patch of [{upload:{...ordinaryUpload}},{version:{...ordinaryVersion,number:20}},{version:{...ordinaryVersion,urls:['public']}},{version:{...ordinaryVersion,modules:[]}},{secrets:priorSecretList.slice(1)},{notBefore:start-1},{afterDeployments:ordinaryDeps([after[0],before[1],before[0]])},{afterVersions:vi([19,18,17])}]){
  assert.throws(()=>verifyOrdinaryClosedReadback({...readback,...patch}));rejectedOrdinary++;
 }
 for(const patch of [{priorId:vId(17)},{priorRevision:'wrong'},{now:now-20000},{deployments:ordinaryDeps([before[1],before[0]])},{versions:vi([])}]){
  assert.throws(()=>verifyOrdinaryPrior({versions:ordinary.beforeVersions,deployments:ordinary.beforeDeployments,priorId:vId(18),priorRevision,now:start,...patch}));rejectedOrdinary++;
 }
 console.log('GEN13 ordinary closed update: all six secrets retained, exact readback and '+rejectedOrdinary+' rejections');
 // Match the actual GEN136 response contract: exact main plus exact
 // provider static headers. An absent header proof or any extra code fails.
 const headerModule={name:'_headers',content_type:'text/plain',content_base64:Buffer.from(pdfConfig._headers,'utf8').toString('base64')};
 const { _headers:unusedHeader, ...providerConfig }=pdfConfig;
 const providerVersion={...ordinaryVersion,modules:[...ordinaryVersion.modules,headerModule],assets:{config:providerConfig}};
 assert.equal(verifyOrdinaryClosedReadback({...readback,version:providerVersion}).newNumber,19);
 assert.equal(verifyOrdinaryClosedReadback({...readback,version:{...providerVersion,modules:[headerModule,{...ordinaryVersion.modules[0],content_type:'text/javascript'}]}}).newNumber,19);
 for(const v of [
  {...providerVersion,modules:ordinaryVersion.modules},
  {...providerVersion,modules:[...ordinaryVersion.modules,{...headerModule,content_base64:'YQ=='}]},
  {...providerVersion,modules:[...ordinaryVersion.modules,{...headerModule,name:'unexpected'}]},
  {...providerVersion,modules:[...providerVersion.modules,{...headerModule,name:'other.mjs'}]},
  {...providerVersion,modules:[...ordinaryVersion.modules,{...headerModule,content_type:'application/javascript+module'}]},
  {...providerVersion,assets:{config:{...providerConfig,_headers:'different'}}},
  {...providerVersion,modules:[{...ordinaryVersion.modules[0],content_base64:'YQ=='},headerModule]}
 ])assert.throws(()=>verifyOrdinaryClosedReadback({...readback,version:v}),/VERSION_READBACK/);
 console.log('GEN15 provider static headers: 2 accepted, 7 rejected');
 // GEN21: observation at 100 is valid; authorizing another update is not.
 for(const [vCount,dCount] of [[99,2],[3,99],[99,99]]){
  const ns=Array.from({length:vCount},(_,i)=>200-i);
  const bd=Array.from({length:dCount},(_,i)=>di(ns[Math.min(i,vCount-1)],now-10000-i*100,2000+i));
  const beforeVersions=vi(ns),beforeDeployments=ordinaryDeps(bd),afterVersions=vi([201,...ns]),afterDeployments=ordinaryDeps([di(201,now,3000),...bd]);
  const p=verifyOrdinaryPrior({versions:beforeVersions,deployments:beforeDeployments,priorId:vId(200),priorRevision,now:start});
  assert.equal(p.priorNumber,200);
  const observed=verifyOrdinaryInventoryObservation({versions:afterVersions,deployments:afterDeployments,priorId:vId(201),priorRevision:input.revision,now});
  assert.equal(observed.priorNumber,201);
  assert.equal(verifyOrdinaryInventoryTransition({beforeVersions,beforeDeployments,afterVersions,afterDeployments,priorId:vId(200),newId:vId(201),notBefore:start,now}).newNumber,201);
  assert.throws(()=>verifyOrdinaryPrior({versions:afterVersions,deployments:afterDeployments,priorId:vId(201),priorRevision:input.revision,now}),/ORDINARY_SCOPE/);
 }
 const witness=ordinaryRecoveryWitness({upload:ordinaryUpload,pack,targetHash:'a'.repeat(64),revision:input.revision,schemaDigest:'b'.repeat(64),notBefore:start});
 const recover={witness,versions:ordinary.afterVersions,deployments:ordinary.afterDeployments,version:ordinaryVersion,bindings:ordinaryUpload.expected,secrets:priorSecretList,settings:{bindings:ordinaryUpload.expected},schemaDigest:'b'.repeat(64),now};
 assert.equal(verifyOrdinaryRecovery(recover).state,'updated-state-observed');
 const priorObserved=verifyOrdinaryRecovery({...recover,versions:ordinary.beforeVersions,deployments:ordinary.beforeDeployments,version:{id:vId(18),number:18},bindings:priorFull,settings:{bindings:priorFull}});
 assert.equal(priorObserved.state,'prior-state-observed-no-retry');assert.equal(priorObserved.retryAllowed,false);
 assert.equal(verifyOrdinaryRecovery({...recover,version:providerVersion}).state,'updated-state-observed');
 assert.equal(verifyOrdinaryRecovery({...recover,deployments:deps(after)}).state,'updated-state-observed');
 assert.equal(verifyOrdinaryRecovery({...recover,versions:ordinary.beforeVersions,deployments:deps(before),version:{id:vId(18),number:18},bindings:priorFull,settings:{bindings:priorFull}}).state,'prior-state-observed-no-retry');
 assert.equal(verifyOrdinaryRecoveryWitness(JSON.parse(JSON.stringify(witness))).packageDigest,pack.digest);
 assert.ok(!JSON.stringify(witness).includes(vId(18))&&!JSON.stringify(witness).includes('fixture-production'));
 for(const patch of [
  {witness:{...witness,extra:true}}, {witness:{...witness,priorNumber:17}},
  {witness:{...witness,packageDigest:'f'.repeat(64)}},{witness:{...witness,priorVersionHash:'f'.repeat(64)}},
  {witness:{...witness,deploymentHistory:'f'.repeat(64)}},{witness:{...witness,bindingsHash:'f'.repeat(64)}},
  {schemaDigest:'f'.repeat(64)},{versions:vi([19,18,17])},
  {deployments:ordinaryDeps([after[0],before[1],before[0]])},{deployments:deps(after.slice(0,2))},
  {settings:{bindings:priorFull}},{secrets:priorSecretList.slice(1)},
  {version:{...ordinaryVersion,modules:[]}},{version:{...ordinaryVersion,urls:['public']}},
  {version:{...ordinaryVersion,created_on:new Date(start-1).toISOString()}},
  {version:{...ordinaryVersion,annotations:{}}}
 ])assert.throws(()=>verifyOrdinaryRecovery({...recover,...patch}));
 console.log('GEN21 recovery witness and 99→100 inventory boundary: 3 boundary pairs, 5 observed states, 16 rejections PASS');
 const releaseWitness=initialReleaseClosedRecoveryWitness({upload:releaseUpload,pack:releasePack,targetHash:'a'.repeat(64),revision:input.revision,schemaDigest:'b'.repeat(64),notBefore:start});
 assert.equal(verifyInitialReleaseClosedRecoveryWitness(JSON.parse(JSON.stringify(releaseWitness))).kind,'zs-initial-candidate-closed-put-witness-v1');
 assert.throws(()=>verifyOrdinaryRecoveryWitness(releaseWitness),/RECOVERY_WITNESS/);
 assert.throws(()=>verifyInitialReleaseClosedRecoveryWitness(witness),/RECOVERY_WITNESS/);
 const releaseRecover={...recover,witness:releaseWitness,version:releaseVersion,bindings:releaseUpload.expected,settings:{bindings:releaseUpload.expected}};
 const recovered=verifyInitialReleaseClosedRecovery(releaseRecover);assert.equal(recovered.state,'updated-state-observed');assert.equal(recovered.retryAllowed,false);
 const unrecovered=verifyInitialReleaseClosedRecovery({...releaseRecover,versions:ordinary.beforeVersions,deployments:ordinary.beforeDeployments,version:{id:vId(18),number:18},bindings:priorFull,settings:{bindings:priorFull}});
 assert.equal(unrecovered.state,'prior-state-observed-no-retry');assert.equal(unrecovered.retryAllowed,false);
 assert.throws(()=>verifyOrdinaryRecovery(releaseRecover),/RECOVERY_WITNESS/);
 for(const patch of [{version:ordinaryVersion},{version:{...releaseVersion,annotations:{'workers/tag':ordinaryUpload.tag}}},{version:{...releaseVersion,urls:['public']}},{schemaDigest:'f'.repeat(64)},{bindings:releaseUpload.expected.map(b=>b.name==='ZS_APP_PRODUCTION_RELEASE_ENABLED'?{...b,text:'true'}:b)},{versions:ordinary.beforeVersions}])assert.throws(()=>verifyInitialReleaseClosedRecovery({...releaseRecover,...patch}));
 console.log('GEN32 candidate closed recovery: exact module/digest, prior state no retry, old witness rejected PASS');
 // GEN38: a rollback adds one deployment, not a new version. An old
 // deployment surviving an unknown PUT is not evidence of a rollback.
 const rollbackAt=now+1000,rollbackNow=now+2000,rollbackDeployment=di(18,rollbackAt,9999);
 const rollbackAfter={...releaseRecover,deployments:ordinaryDeps([rollbackDeployment,...after]),version:{id:vId(18),number:18,urls:[]},bindings:priorFull,settings:{bindings:priorFull},now:rollbackNow};
 const rollbackArgs={before:releaseRecover,after:rollbackAfter,rollbackNotBefore:rollbackAt};
 const rb=verifyInitialReleaseClosedRollbackObservation(rollbackArgs);
 assert.equal(rb.state,'rollback-observed');assert.equal(rb.activeVersion,18);assert.equal(rb.latestVersion,19);assert.equal(rb.activeRevision,priorRevision);assert.equal(rb.retryAllowed,false);assert.equal(rb.deploymentAllowed,false);assert.equal(rb.remoteAuthorized,false);assert.equal(rb.publicationAllowed,false);
 assert.equal(verifyInitialReleaseClosedRollbackObservation({...rollbackArgs,after:{...rollbackAfter,deployments:deps([rollbackDeployment,...after])}}).state,'rollback-observed');
 const badRollback=[
  {...rollbackArgs,before:{...releaseRecover,versions:ordinary.beforeVersions,deployments:ordinary.beforeDeployments,version:{id:vId(18),number:18},bindings:priorFull,settings:{bindings:priorFull}}},
  {...rollbackArgs,rollbackNotBefore:rollbackAt+1},
  {...rollbackArgs,after:{...rollbackAfter,deployments:ordinaryDeps(after)}},
  {...rollbackArgs,after:{...rollbackAfter,deployments:ordinaryDeps([di(17,rollbackAt,9999),...after])}},
  {...rollbackArgs,after:{...rollbackAfter,deployments:ordinaryDeps([{...rollbackDeployment,versions:[{version_id:vId(18),percentage:90}]},...after])}},
  {...rollbackArgs,after:{...rollbackAfter,deployments:ordinaryDeps([{...rollbackDeployment,id:after[0].id},...after])}},
  {...rollbackArgs,after:{...rollbackAfter,deployments:ordinaryDeps([rollbackDeployment,...after.slice(0,-1)])}},
  {...rollbackArgs,after:{...rollbackAfter,deployments:{...rollbackAfter.deployments,result_info:{page:1,count:4,total_count:5,total_pages:2}}}},
  {...rollbackArgs,after:{...rollbackAfter,versions:vi([20,19,18,17,16])}},
  {...rollbackArgs,after:{...rollbackAfter,version:{...rollbackAfter.version,urls:['public']}}},
  {...rollbackArgs,after:{...rollbackAfter,bindings:releaseUpload.expected}},
  {...rollbackArgs,after:{...rollbackAfter,settings:{bindings:releaseUpload.expected}}},
  {...rollbackArgs,after:{...rollbackAfter,schemaDigest:'f'.repeat(64)}},
  {...rollbackArgs,after:{...rollbackAfter,secrets:priorSecretList.slice(1)}}
 ];
 for(const x of badRollback)assert.throws(()=>verifyInitialReleaseClosedRollbackObservation(x));
 // Do not weaken the existing active=latest gate or turn a rollback
 // observation into proof that the next real update can proceed.
 assert.throws(()=>verifyOrdinaryPrior({versions:rollbackAfter.versions,deployments:rollbackAfter.deployments,priorId:vId(18),priorRevision,now:rollbackNow}),/ORDINARY_ACTIVE_VERSION/);
 assert.throws(()=>verifyInitialReleaseClosedRecovery(rollbackAfter),/RECOVERY_HISTORY/);
 console.log('GEN38 rollback observation: 2 accepted, '+badRollback.length+' rejected; normal update and unknown PUT fences unchanged');
 // GEN48: code-only reclosure after the additive friendship schema is installed.
 const schemaEnvelope=objects=>({success:true,errors:[],result:[{success:true,results:objects,meta:{rows_read:264,rows_written:0}}]});
 const originalCatalog=verifyOrdinarySchema(schemaEnvelope(ordinarySchemaPlan().objects)).catalogDigest;
 const friendshipSchema=schemaEnvelope(initialFriendshipSchemaPlan().objects);
 const installedWitness=initialReleaseClosedRecoveryWitness({upload:releaseUpload,pack:releasePack,targetHash:'a'.repeat(64),revision:input.revision,schemaDigest:originalCatalog,notBefore:start});
 const installed={...releaseRecover,witness:installedWitness,schema:friendshipSchema};
 const intermediateAt=now+1000,reclosureAt=now+3000,endAt=now+4000;
 const middleHistory=[di(20,intermediateAt,9998),...after],restoredHistory=[di(19,reclosureAt,9997),...middleHistory];
 const middle={versionId:vId(20),versions:vi([20,19,18,17,16]),deployments:ordinaryDeps(middleHistory),now:now+2000};
 const restoredState={...installed,versions:middle.versions,deployments:ordinaryDeps(restoredHistory),now:endAt};
 const reclosureArgs={before:installed,intermediate:middle,after:restoredState,updateNotBefore:intermediateAt,reclosureNotBefore:reclosureAt};
 const reclosed=verifyInitialReleaseReclosureObservation(reclosureArgs);
 assert.equal(reclosed.state,'closed-candidate-code-schema-observed');assert.equal(reclosed.activeVersion,19);assert.equal(reclosed.latestVersion,20);assert.equal(reclosed.schemaPreserved,true);
 for(const k of ['publicSurfaceVerified','registrationPreserved','remoteAuthorized','publicationAllowed','deploymentAllowed','retryAllowed'])assert.equal(reclosed[k],false);
 assert.equal(verifyInitialReleaseReclosureObservation({...reclosureArgs,after:{...restoredState,deployments:deps(restoredHistory)}}).activeVersion,19);
 const rejectedReclosures=[
  {...reclosureArgs,before:{...installed,schema:schemaEnvelope(ordinarySchemaPlan().objects)}},
  {...reclosureArgs,intermediate:{...middle,versionId:vId(21)}},
  {...reclosureArgs,reclosureNotBefore:reclosureAt+1},
  {...reclosureArgs,after:{...restoredState,deployments:ordinaryDeps(middleHistory)}},
  {...reclosureArgs,after:{...restoredState,deployments:ordinaryDeps([di(18,reclosureAt,9997),...middleHistory])}},
  {...reclosureArgs,after:{...restoredState,deployments:ordinaryDeps([{...restoredHistory[0],versions:[{version_id:vId(19),percentage:99}]},...middleHistory])}},
  {...reclosureArgs,after:{...restoredState,deployments:ordinaryDeps([restoredHistory[0],...middleHistory.slice(1)])}},
  {...reclosureArgs,after:{...restoredState,deployments:{...restoredState.deployments,result_info:{page:1,count:5,total_count:6,total_pages:2}}}},
  {...reclosureArgs,after:{...restoredState,versions:vi([21,20,19,18,17,16])}},
  {...reclosureArgs,after:{...restoredState,version:{...releaseVersion,modules:[]}}},
  {...reclosureArgs,after:{...restoredState,bindings:releaseUpload.expected.map(b=>b.name==='ZS_APP_PRODUCTION_RELEASE_ENABLED'?{...b,text:'true'}:b)}},
  {...reclosureArgs,after:{...restoredState,settings:{bindings:priorFull}}},
  {...reclosureArgs,after:{...restoredState,secrets:priorSecretList.slice(1)}},
  {...reclosureArgs,after:{...restoredState,schema:schemaEnvelope(ordinarySchemaPlan().objects)}}
 ];
 for(const x of rejectedReclosures)assert.throws(()=>verifyInitialReleaseReclosureObservation(x));
 console.log('GEN48 reclosure observation: 2 accepted, '+rejectedReclosures.length+' rejected; exact additive schema and original closed code retained; no authority PASS');
 // GEN50: upload-only candidate retains source bundle/assets and existing secrets.
 const targetCommitment=require('../scripts/app-native-production-initialization-execution.cjs').targetCommitment;
 const releaseWorker='d'.repeat(32),releaseTargetHash=targetCommitment({accountId:input.accountId,workerId:releaseWorker,databaseId:input.databaseId});
 const releaseSource={...installed,witness:{...installedWitness,targetHash:releaseTargetHash}};
 const releaseOptions={input,workerId:releaseWorker,before:releaseSource,messagingBotId:'U'+'a'.repeat(32),linkedBotId:'U'+'a'.repeat(32),messagingSecret:'1'.repeat(32),loginSecret:'2'.repeat(32)};
 const prepared=prepareInitialReleaseVersionCandidate(releaseOptions),versionMeta=JSON.parse(await prepared.form.get('metadata').text());
 assert.equal(prepared.method,'POST');assert.match(prepared.path,/\/versions\?bindings_inherit=strict$/);
 assert.equal(versionMeta.keep_assets,true);assert.equal(versionMeta.assets.jwt,undefined);assert.equal(versionMeta.bindings.filter(b=>b.type==='inherit').length,6);
 assert.deepEqual(versionMeta.bindings.filter(b=>b.type==='secret_text').map(b=>b.name),['APP_NATIVE_MESSAGING_SECRET']);
 assert.equal(versionMeta.bindings.find(b=>b.name==='ZS_APP_PRODUCTION_RELEASE_ENABLED').text,'true');
 assert.equal(versionMeta.bindings.find(b=>b.name==='APP_NATIVE_BFF_DB').id,input.databaseId);
 assert.equal(versionMeta.bindings.find(b=>b.name==='APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED').text,'true');
 assert.equal(await prepared.form.get(initialReleaseModuleName).text(),await releaseUpload.form.get(initialReleaseModuleName).text());
 assert.equal(prepared.remoteAuthorized,false);assert.equal(prepared.deploymentAllowed,false);assert.equal(prepared.publicationAllowed,false);
 for(const patch of [{workerId:'e'.repeat(32)},{input:{...input,revision:'f'.repeat(40)}},{linkedBotId:'U'+'f'.repeat(32)},{messagingSecret:releaseOptions.loginSecret},{before:{...releaseSource,schema:schemaEnvelope(ordinarySchemaPlan().objects)}},{before:{...releaseSource,version:{...releaseVersion,modules:[]}}}])assert.throws(()=>prepareInitialReleaseVersionCandidate({...releaseOptions,...patch}));
 const newBindings=versionMeta.bindings.map(b=>b.type==='inherit'||b.type==='secret_text'?{name:b.name,type:'secret_text'}:b);
 const newRelease={...releaseVersion,id:vId(20),number:20,created_on:new Date(intermediateAt).toISOString(),annotations:{'workers/tag':prepared.tag}};
 const createdVersionArgs={candidate:prepared,versions:middle.versions,deployments:installed.deployments,version:newRelease,bindings:newBindings,activeVersion:{id:vId(19),number:19,resources:{bindings:installed.bindings}},latestSecrets:newBindings.filter(b=>b.type==='secret_text'),now:endAt};
 const createdResult=verifyInitialReleaseVersionCreated(createdVersionArgs);
 assert.equal(createdResult.state,'release-version-created-not-deployed');assert.equal(createdResult.activeVersion,19);assert.equal(createdResult.createdVersion,20);assert.equal(createdResult.assetContentsVerified,false);assert.equal(createdResult.publicationAllowed,false);
 const badCreated=[{candidate:{...prepared}},{deployments:middle.deployments},{versions:vi([20,19,18,16])},{version:{...newRelease,urls:['public']}},{version:{...newRelease,modules:[]}},{version:{...newRelease,assets:{config:{...pdfConfig,run_worker_first:false}}}},{bindings:newBindings.filter(b=>b.name!=='APP_NATIVE_MESSAGING_SECRET')},{activeVersion:{id:vId(19),number:19,resources:{bindings:newBindings}}},{latestSecrets:installed.secrets},{activeVersion:{id:vId(20),number:19,resources:{bindings:installed.bindings}}},{activeVersion:{id:vId(19),number:20,resources:{bindings:installed.bindings}}},{latestSecrets:newBindings.filter(b=>b.type==='secret_text').concat({name:'UNEXPECTED',type:'secret_text'})}];
 for(const patch of badCreated)assert.throws(()=>verifyInitialReleaseVersionCreated({...createdVersionArgs,...patch}));
 // GEN59: the already-created version is deployed without any version upload.
 const existingArgs={versions:createdVersionArgs.versions,deployments:createdVersionArgs.deployments,now:endAt,activeNumber:19,createdNumber:20,activeVersionHash:hash('zs-prod-version-v1\n'+vId(19)),createdVersionHash:createdResult.createdVersionHash,activeDeploymentHash:createdResult.activeDeploymentHash,versionCount:5,deploymentCount:3};
 const existing=prepareExistingVersionDeployment(existingArgs);
 assert.equal(existing.method,'POST');assert.equal(existing.path,'workers/scripts/'+spec.worker+'/deployments');
 assert.deepEqual(JSON.parse(existing.body),{strategy:'percentage',versions:[{version_id:vId(20),percentage:100}]});
 assert.equal(existing.remoteAuthorized,false);assert.equal(existing.publicationAllowed,false);
 // Provider may omit deployment pagination; its exact linear history before
 // the undeployed version is already proven by the complete version list.
 const initialDeployments=existingArgs.deployments.result.deployments,withoutInfo=deps(initialDeployments);
 assert.equal(prepareExistingVersionDeployment({...existingArgs,deployments:withoutInfo}).body,existing.body);
 for(const patch of [{createdVersionHash:'f'.repeat(64)},{activeVersionHash:'f'.repeat(64)},{activeDeploymentHash:'f'.repeat(64)},{createdNumber:21},{versionCount:6},{versions:vi([20,19,18,16,15])},{versions:vi([21,20,19,18,17])},{deployments:deps(initialDeployments.slice(1))},{deployments:deps([di(20,endAt),...initialDeployments.slice(1)])},{deployments:{...withoutInfo,result_info:{page:1,count:3,total_count:4,total_pages:2}}}])assert.throws(()=>prepareExistingVersionDeployment({...existingArgs,...patch}));
 const deployedAt=endAt+1000,existingHistory=[di(20,deployedAt,222),...initialDeployments],existingAfter={plan:existing,versions:existingArgs.versions,deployments:deps(existingHistory),notBefore:endAt,now:deployedAt};
 const activeExisting=verifyExistingVersionDeployment(existingAfter);
 assert.equal(activeExisting.activeVersion,20);assert.equal(activeExisting.versionCount,5);assert.equal(activeExisting.deploymentCount,4);assert.equal(activeExisting.publicSurfaceVerified,false);
 assert.deepEqual(JSON.parse(activeExisting.rollbackPlan.body),{strategy:'percentage',versions:[{version_id:vId(19),percentage:100}]});
 for(const patch of [{plan:{...existing}},{notBefore:endAt+300001,now:endAt+300002},{versions:vi([21,20,19,18,17,16])},{deployments:deps(initialDeployments)},{deployments:deps([di(19,deployedAt,223),...initialDeployments])},{deployments:deps([{...existingHistory[0],versions:[{version_id:vId(20),percentage:99}]},...initialDeployments])},{deployments:deps([existingHistory[0],...initialDeployments.slice(1)])},{deployments:deps([di(20,endAt-1,224),...initialDeployments])}])assert.throws(()=>verifyExistingVersionDeployment({...existingAfter,...patch}));
 const existingRollbackAt=deployedAt+1000,restoredExisting=verifyExistingVersionDeployment({plan:activeExisting.rollbackPlan,versions:existingArgs.versions,deployments:deps([di(19,existingRollbackAt,225),...existingHistory]),notBefore:deployedAt,now:existingRollbackAt});
 assert.equal(restoredExisting.activeVersion,19);assert.equal(restoredExisting.versionCount,5);assert.equal(restoredExisting.deploymentCount,5);assert.equal(restoredExisting.publicationAllowed,false);
 // #517 APAC/title candidate reuses the exact version-upload contract but
 // retains the already enabled release flags and all seven secret names.
 const {prepareApacVersionCandidateFor,prepareApacVersionCandidate,apacVersionPins}=require('../scripts/app-native-production-normal-deployment.cjs');
 const newRevision='f'.repeat(40),newDatabase='cccccccc-cccc-cccc-cccc-cccccccccccc';
 const apacCode=releasePack.modules[initialReleaseModuleName]+'\n// synthetic title-only candidate';
 const apacPack={...releasePack,modules:{[initialReleaseModuleName]:apacCode},bytes:Buffer.byteLength(apacCode),digest:hash(apacCode)};
 const apacPins={sourceRevision:input.revision,revision:newRevision,sourceId:input.databaseId,targetId:newDatabase,activeNumber:20,versionCount:5,deploymentCount:4,activeVersionHash:createdResult.createdVersionHash,activeDeploymentHash:activeExisting.deploymentHash,packageDigest:releasePack.digest,assetDigest:releasePack.pdf.digest};
 const apacBefore={version:{...newRelease,resources:{bindings:newBindings}},bindings:newBindings,settings:{bindings:newBindings},secrets:newBindings.filter(b=>b.type==='secret_text'),versions:existingArgs.versions,deployments:deps(existingHistory),now:deployedAt};
 const apacArgs={input,before:apacBefore,pack:apacPack,pins:apacPins};
 const apac=prepareApacVersionCandidateFor(apacArgs),apacMeta=JSON.parse(await apac.form.get('metadata').text());
 assert.equal(apac.remoteAuthorized,false);assert.equal(apac.deploymentAllowed,false);assert.equal(apac.publicationAllowed,false);
 assert.equal(apacMeta.keep_assets,true);assert.equal(apacMeta.bindings.filter(b=>b.type==='inherit').length,7);
 assert.equal(apacMeta.bindings.find(b=>b.name==='APP_NATIVE_BFF_DB').id,newDatabase);
 assert.equal(apacMeta.bindings.find(b=>b.name==='ZS_APP_PRODUCTION_REVISION').text,newRevision);
 assert.equal(apacMeta.bindings.find(b=>b.name==='ZS_APP_PRODUCTION_RELEASE_ENABLED').text,'true');
 assert.equal(await apac.form.get(initialReleaseModuleName).text(),apacCode);
 const apacBindings=newBindings.map(b=>b.name==='APP_NATIVE_BFF_DB'?{...b,id:newDatabase}:b.name==='ZS_APP_PRODUCTION_REVISION'?{...b,text:newRevision}:b);
 const apacVersion={...newRelease,id:vId(21),number:21,created_on:new Date(deployedAt+1000).toISOString(),annotations:{'workers/tag':apac.tag},modules:newRelease.modules.map(m=>m.name===initialReleaseModuleName?{...m,content_base64:Buffer.from(apacCode).toString('base64')}:m)};
 const apacReadback={candidate:apac,versions:vi([21,20,19,18,17,16]),deployments:apacBefore.deployments,version:apacVersion,bindings:apacBindings,activeVersion:apacBefore.version,latestSecrets:apacBefore.secrets,now:deployedAt+2000};
 const apacResult=verifyInitialReleaseVersionCreated(apacReadback);
 assert.equal(apacResult.state,'release-version-created-not-deployed');
 assert.equal(apacResult.createdVersion,21);assert.equal(apacResult.activeVersion,20);
 for(const change of [
  {pins:{...apacPins,targetId:input.databaseId}},
  {pins:{...apacPins,activeVersionHash:'0'.repeat(64)}},
  {pins:{...apacPins,activeDeploymentHash:'0'.repeat(64)}},
  {pins:{...apacPins,packageDigest:'0'.repeat(64)}},
  {pins:{...apacPins,assetDigest:'0'.repeat(64)}},
  {before:{...apacBefore,bindings:newBindings.filter(b=>b.name!=='APP_NATIVE_MESSAGING_SECRET')}},
  {before:{...apacBefore,settings:{bindings:apacBindings}}},
  {before:{...apacBefore,secrets:apacBefore.secrets.slice(1)}},
  {before:{...apacBefore,version:{...apacBefore.version,urls:['public']}}},
  {pack:releasePack}
 ])assert.throws(()=>prepareApacVersionCandidateFor({...apacArgs,...change}));
 for(const change of [{bindings:newBindings},{bindings:apacBindings.map(b=>b.name==='ZS_APP_PRODUCTION_MENU_ENABLED'?{...b,text:'false'}:b)},{version:{...apacVersion,modules:newRelease.modules}},{latestSecrets:apacBefore.secrets.slice(1)},{deployments:deps([di(21,deployedAt+1000,777),...existingHistory])}])assert.throws(()=>verifyInitialReleaseVersionCreated({...apacReadback,...change}));
 assert.throws(()=>prepareApacVersionCandidate(apacArgs));assert.equal(apacVersionPins.activeNumber,8);
 // Ordinary public code update: real existing binding, upload and deployment
 // fixtures; no provider, no credentials, no configuration/DB writes.
 const pub=require('../scripts/app-native-production-normal-deployment.cjs');
 const publicInput={...input,revision:newRevision,databaseId:input.databaseId};
 const publicPins={...apacPins,targetHash:releaseTargetHash,priorTagPrefix:'zs-initial-release-'};
 const publicBefore={...apacBefore,accountId:input.accountId,database:{uuid:input.databaseId,name:spec.database+'-apac'},worker:{id:releaseWorker,name:spec.worker,deployed_on:new Date(deployedAt).toISOString(),subdomain:{enabled:true,previews_enabled:false},observability:{enabled:false},logpush:false},subdomain:{enabled:true,previews_enabled:false},domains:[],zones:[],pages:[],scripts:[{id:spec.worker}],schedules:[{cron:'0-9 3 * * *'},{cron:'0 15 * * *'}],schema:schemaEnvelope(require('../scripts/app-native-production-receipt-schema.cjs').productionReceiptSchemaPlan().objects),activeVersion:apacBefore.version};
 const publicArgs={input:publicInput,workerId:releaseWorker,before:publicBefore,pack:apacPack,pins:publicPins};
 {
 // #731 offline entry predecessor and rollback shape, reusing the complete
 // ordinary production fixture. No request/transport authority is returned.
 const {entryReleaseModuleName}=require('../scripts/app-native-production-normal-package.cjs');
 const entryCode=apacCode+'\n// synthetic entry offline candidate',entryPack={...apacPack,main:entryReleaseModuleName,modules:{[entryReleaseModuleName]:entryCode},bytes:Buffer.byteLength(entryCode),digest:hash(entryCode)};
 const entryPins={...publicPins,nrRefreshTransition:'disabled'},entryArgs={...publicArgs,pack:entryPack,pins:entryPins};
 const entryBefore=pub.prepareOfflineEntryReleasePreflight(entryArgs);
 const schema=require('../scripts/app-native-production-entry-schema.cjs').productionEntrySchemaPlan();
 assert.equal(entryBefore.schemaDigest,schema.beforeDigest);assert.equal(entryBefore.entrySchemaAfterDigest,schema.afterDigest);assert.equal(entryBefore.entrySchemaPlanDigest,schema.digest);
 assert.equal(entryBefore.activeNumber,20);assert.equal(entryBefore.packageDigest,entryPack.digest);assert.equal(entryBefore.priorPackageDigest,releasePack.digest);
 assert.deepEqual(entryBefore.changedBindingNames,['APP_NATIVE_TOURNAMENT_ENTRY_ENABLED','APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED','APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED','APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED','ZS_APP_PRODUCTION_REVISION']);
 assert.deepEqual(entryBefore.entryCron,['0 15 * * *','0-9 3 * * *','*/5 * * * *']);
 assert.deepEqual(entryBefore.rollback,{retainEntrySchema:true,restorePriorCode:true,restorePriorCron:true,requiresPriorMenuReconciliation:true,automaticDbRestore:false});
 assert.ok(!['form','path','method','body'].some(k=>Object.hasOwn(entryBefore,k)));
 for(const k of ['remoteAuthorized','deploymentAllowed','publicationAllowed','retryAllowed'])assert.equal(entryBefore[k],false,k);
 const entryPrepared={...publicBefore,schema:schemaEnvelope(schema.objects)};
 const prepared=pub.prepareOfflineEntryReleasePreflight({...entryArgs,before:entryPrepared,schemaState:'prepared'});
 assert.equal(prepared.schemaDigest,schema.afterDigest);assert.equal(prepared.oldBindingDigest,entryBefore.oldBindingDigest);assert.equal(prepared.entryBindingDigest,entryBefore.entryBindingDigest);
 // Old V13-shaped code plus exact additive schema is the safe rollback
 // predecessor shape. Do not accept a partial or extra object or erase data.
 assert.throws(()=>pub.prepareOfflineEntryReleasePreflight({...entryArgs,before:entryPrepared}));
 assert.throws(()=>pub.prepareOfflineEntryReleasePreflight({...entryArgs,schemaState:'prepared'}));
 assert.throws(()=>pub.prepareOfflineEntryReleasePreflight({...entryArgs,before:{...entryPrepared,schema:schemaEnvelope(schema.objects.slice(0,-1))},schemaState:'prepared'}));
 for(const patch of [{schedules:[...publicBefore.schedules,{cron:'*/5 * * * *'}]},{database:{uuid:newDatabase,name:spec.database+'-apac'}},{settings:{bindings:publicBefore.bindings.filter(b=>b.name!=='APP_NATIVE_MESSAGING_BOT_ID')}},{version:{...publicBefore.version,modules:[]}}])assert.throws(()=>pub.prepareOfflineEntryReleasePreflight({...entryArgs,before:{...publicBefore,...patch}}));
 for(const patch of [{pack:apacPack},{schemaState:'unknown'},{pins:{...entryPins,nrRefreshTransition:'enable'}},{pins:{...entryPins,activeVersionHash:'0'.repeat(64)}},{pins:{...entryPins,assetDigest:'0'.repeat(64)}}])assert.throws(()=>pub.prepareOfflineEntryReleasePreflight({...entryArgs,...patch}));
 assert.throws(()=>pub.preparePublicOrdinaryUpdate(entryArgs),/PACKAGE/);
 console.log('PRODUCTION_ENTRY_PREFLIGHT_OFFLINE: exact old version/identity/bindings, additive schema predecessor, 4 flags+revision, old cron and rollback keep DB PASS');
 // Exact module and binding transition through the existing version
 // inventory/readback contracts. All responses are fictional; no provider.
 assert.throws(()=>pub.prepareOfflineEntryReleaseUpload(entryArgs));
 const entryUpload=pub.prepareOfflineEntryReleaseUpload({...entryArgs,before:entryPrepared}),entryMeta=JSON.parse(await entryUpload.form.get('metadata').text());
 assert.equal(entryMeta.main_module,entryReleaseModuleName);assert.equal(entryMeta.keep_assets,true);
 assert.equal(entryMeta.bindings.filter(b=>b.type==='inherit').length,7);
 assert.equal(await entryUpload.form.get(entryReleaseModuleName).text(),entryCode);
 for(const key of ['remoteAuthorized','deploymentAllowed','publicationAllowed','retryAllowed'])assert.equal(entryUpload[key],false);
 const flags={APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED:'false',APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED:'true'};
 const nextEntryBindings=[...newBindings.filter(b=>!Object.hasOwn(flags,b.name)).map(b=>b.name==='ZS_APP_PRODUCTION_REVISION'?{...b,text:newRevision}:b),...Object.entries(flags).map(([name,text])=>({name,type:'plain_text',text}))];
 assert.deepEqual(entryMeta.bindings.filter(b=>b.type!=='inherit').sort((a,b)=>a.name.localeCompare(b.name)),nextEntryBindings.filter(b=>b.type!=='secret_text').sort((a,b)=>a.name.localeCompare(b.name)));
 const entryNew={...apacVersion,main_module:entryReleaseModuleName,annotations:{'workers/tag':entryUpload.tag},modules:apacVersion.modules.map(m=>m.name===initialReleaseModuleName?{...m,name:entryReleaseModuleName,content_base64:Buffer.from(entryCode).toString('base64')}:m),resources:{bindings:nextEntryBindings}};
 const entryCreated={...entryPrepared,created:entryNew,createdBindings:nextEntryBindings,versions:apacReadback.versions,now:deployedAt+2000};
 const entryVerified=pub.verifyOfflineEntryReleaseCreated({candidate:entryUpload,observation:entryCreated});
 assert.equal(entryVerified.createdVersion,21);assert.equal(entryVerified.activeVersion,20);assert.equal(entryVerified.remoteAuthorized,false);
 for(const patch of [{schema:publicBefore.schema},{created:{...entryNew,main_module:initialReleaseModuleName}},{created:{...entryNew,modules:apacVersion.modules}},{createdBindings:newBindings},{settings:{bindings:[]}},{deployments:deps([di(21,deployedAt+1000,777),...existingHistory])}])assert.throws(()=>pub.verifyOfflineEntryReleaseCreated({candidate:entryUpload,observation:{...entryCreated,...patch}}));
 assert.throws(()=>pub.preparePublicOrdinaryActivation({candidate:entryUpload,observation:entryCreated}));
 const entryActivation=pub.prepareOfflineEntryReleaseActivation({candidate:entryUpload,observation:entryCreated});
 assert.deepEqual(JSON.parse(entryActivation.body),{strategy:'percentage',versions:[{version_id:vId(21),percentage:100}]});
 const entryAt=deployedAt+3000,entryHistory=[di(21,entryAt,778),...existingHistory],entryAfter={...entryCreated,version:entryNew,activeVersion:entryNew,bindings:nextEntryBindings,settings:{bindings:nextEntryBindings},deployments:deps(entryHistory),now:entryAt};
 const entryObserved=pub.verifyOfflineEntryReleaseActivation({plan:entryActivation,observation:entryAfter,notBefore:entryCreated.now});
 assert.equal(entryObserved.state,'entry-code-deployment-observed');assert.equal(entryObserved.activeVersion,21);assert.equal(entryObserved.healthVerified,false);assert.equal(entryObserved.schemaPreserved,true);assert.equal(entryObserved.menuReconciliationRequired,true);
 const cronEnable=pub.prepareOfflineEntryCronTransition({activation:entryObserved,observation:entryAfter,operation:'enable'});
 assert.equal(cronEnable.method,'PUT');assert.deepEqual(JSON.parse(cronEnable.body),[{cron:'0 15 * * *'},{cron:'0-9 3 * * *'},{cron:'*/5 * * * *'}]);
 assert.equal(cronEnable.remoteAuthorized,false);assert.equal(cronEnable.retryAllowed,false);
 const cronAfter={...entryAfter,schedules:[...entryAfter.schedules,{cron:'*/5 * * * *'}],now:entryAt+100};
 const cronObserved=pub.verifyOfflineEntryCronTransition({plan:cronEnable,observation:cronAfter});
 assert.equal(cronObserved.cronCount,3);assert.equal(cronObserved.scheduledExecutionVerified,false);
 // Subsequent ordinary updates must retain the exact post-entry shape.
 // This preflight is offline and has no mutation authority or request.
 const laterRevision=newRevision==='e'.repeat(40)?'d'.repeat(40):'e'.repeat(40);
 const laterCode=entryCode+'\n// subsequent ordinary fixture',laterPack={...entryPack,modules:{[entryReleaseModuleName]:laterCode},bytes:Buffer.byteLength(laterCode),digest:hash(laterCode)};
 const laterPins={...entryPins,entryReleaseTransition:'retain',sourceRevision:newRevision,priorTagPrefix:'zs-entry-offline-',activeNumber:21,
  activeVersionHash:require('../scripts/app-native-production-version-reset.cjs').versionHash(entryNew.id),
  activeDeploymentHash:require('../scripts/app-native-production-initialization-package.cjs').deploymentCommitment(entryHistory[0].id),
  packageDigest:entryPack.digest,versionCount:cronAfter.versions.result.length,deploymentCount:cronAfter.deployments.result.deployments.length};
 const laterArgs={...entryArgs,input:{...entryArgs.input,revision:laterRevision},before:cronAfter,pack:laterPack,pins:laterPins};
 const later=pub.prepareOfflineEntryOrdinaryPreflight(laterArgs);
 assert.equal(later.activeNumber,21);assert.equal(later.schemaDigest,schema.afterDigest);assert.equal(later.priorPackageDigest,entryPack.digest);
 assert.equal(later.packageDigest,laterPack.digest);assert.deepEqual(later.changedBindingNames,['ZS_APP_PRODUCTION_REVISION']);
 assert.deepEqual(later.cron,['0 15 * * *','0-9 3 * * *','*/5 * * * *']);
 for(const k of ['remoteAuthorized','deploymentAllowed','publicationAllowed','retryAllowed'])assert.equal(later[k],false);
 assert.ok(!['form','path','method','body'].some(k=>Object.hasOwn(later,k)));
 for(const patch of [{schedules:entryAfter.schedules},{schema:publicBefore.schema},{bindings:nextEntryBindings.filter(b=>b.name!=='APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED')},{settings:{bindings:publicBefore.bindings}},{version:{...entryNew,main_module:initialReleaseModuleName}},{deployments:entryCreated.deployments}])
  assert.throws(()=>pub.prepareOfflineEntryOrdinaryPreflight({...laterArgs,before:{...cronAfter,...patch}}));
 for(const patch of [{pack:apacPack},{pins:{...laterPins,entryReleaseTransition:undefined}},{pins:{...laterPins,priorTagPrefix:'zs-public-update-'}},{pins:{...laterPins,activeVersionHash:'0'.repeat(64)}},{pins:{...laterPins,packageDigest:'0'.repeat(64)}},{input:{...laterArgs.input,revision:newRevision}}])
  assert.throws(()=>pub.prepareOfflineEntryOrdinaryPreflight({...laterArgs,...patch}));
 assert.throws(()=>pub.preparePublicOrdinaryUpdate(laterArgs),/PACKAGE/);
 console.log('PRODUCTION_ENTRY_ORDINARY_PREFLIGHT_OFFLINE: retain exact module/schema/three cron/all entry flags, only revision changes, no authorization PASS');
 // Exercise the next code version with exactly the retained entry settings.
 const laterUpload=pub.prepareOfflineEntryOrdinaryUpload(laterArgs),laterMeta=JSON.parse(await laterUpload.form.get('metadata').text());
 assert.equal(laterMeta.main_module,entryReleaseModuleName);assert.equal(laterMeta.keep_assets,true);assert.equal(laterMeta.bindings.filter(b=>b.type==='inherit').length,7);
 assert.equal(await laterUpload.form.get(entryReleaseModuleName).text(),laterCode);
 const laterBindings=nextEntryBindings.map(b=>b.name==='ZS_APP_PRODUCTION_REVISION'?{...b,text:laterRevision}:b);
 assert.deepEqual(laterMeta.bindings.filter(b=>b.type!=='inherit').sort((a,b)=>a.name.localeCompare(b.name)),laterBindings.filter(b=>b.type!=='secret_text').sort((a,b)=>a.name.localeCompare(b.name)));
 const laterCreatedAt=entryAt+1000,laterDeployAt=entryAt+2000;
 const laterVersion={...entryNew,id:vId(22),number:22,created_on:new Date(laterCreatedAt).toISOString(),annotations:{'workers/tag':laterUpload.tag},modules:entryNew.modules.map(m=>m.name===entryReleaseModuleName?{...m,content_base64:Buffer.from(laterCode).toString('base64')}:m),resources:{bindings:laterBindings}};
 const laterCreated={...cronAfter,created:laterVersion,createdBindings:laterBindings,versions:vi([22,...cronAfter.versions.result.map(v=>v.number)]),now:laterCreatedAt};
 const laterHistory=[di(22,laterDeployAt,780),...entryHistory],laterAfter={...laterCreated,version:laterVersion,activeVersion:laterVersion,bindings:laterBindings,settings:{bindings:laterBindings},deployments:deps(laterHistory),now:laterDeployAt};
 assert.equal(pub.verifyOfflineEntryOrdinaryCreated({candidate:laterUpload,observation:laterCreated}).createdVersion,22);
 assert.throws(()=>pub.verifyPublicOrdinaryCreated({candidate:laterUpload,observation:laterCreated}));
 assert.throws(()=>pub.verifyOfflineEntryReleaseCreated({candidate:laterUpload,observation:laterCreated}));
 for(const patch of [{schedules:entryAfter.schedules},{schema:publicBefore.schema},{createdBindings:nextEntryBindings},{created:{...laterVersion,modules:[]}}])assert.throws(()=>pub.verifyOfflineEntryOrdinaryCreated({candidate:laterUpload,observation:{...laterCreated,...patch}}));
 const laterActivation=pub.prepareOfflineEntryOrdinaryActivation({candidate:laterUpload,observation:laterCreated});
 assert.deepEqual(JSON.parse(laterActivation.body),{strategy:'percentage',versions:[{version_id:vId(22),percentage:100}]});
 assert.throws(()=>pub.verifyPublicOrdinaryActivation({plan:laterActivation,observation:laterAfter,notBefore:laterCreatedAt}));
 const laterObserved=pub.verifyOfflineEntryOrdinaryActivation({plan:laterActivation,observation:laterAfter,notBefore:laterCreatedAt});
 assert.equal(laterObserved.activeVersion,22);assert.equal(laterObserved.schemaPreserved,true);
 assert.throws(()=>pub.prepareOfflineEntryCronTransition({activation:laterObserved,observation:laterAfter,operation:'restore'}));
 for(const patch of [{schedules:entryAfter.schedules},{schema:publicBefore.schema},{bindings:nextEntryBindings},{deployments:entryAfter.deployments}])assert.throws(()=>pub.verifyOfflineEntryOrdinaryActivation({plan:laterActivation,observation:{...laterAfter,...patch},notBefore:laterCreatedAt}));
 const laterRollbackAt=laterDeployAt+1000,laterRolled={...cronAfter,versions:laterCreated.versions,deployments:deps([di(21,laterRollbackAt,781),...laterHistory]),now:laterRollbackAt};
 const laterRollback=pub.verifyOfflineEntryOrdinaryActivation({plan:laterObserved.rollbackPlan,observation:laterRolled,notBefore:laterDeployAt});
 assert.equal(laterRollback.activeVersion,21);assert.equal(laterRollback.schemaPreserved,true);assert.equal(laterRollback.state,'public-code-rollback-observed');
 // #1121 distinct offline upload, activation and exact prior-version rollback.
 const tools1121=require('../scripts/app-native-production-1121.cjs'),module1121=require('../scripts/app-native-production-normal-package.cjs').entry1121ModuleName,boundary1121='2030-01-01T15:00:00.000Z';
 const {DatabaseSync}=require('node:sqlite');
 const sampleDb1121=new DatabaseSync(':memory:');
 try{
  sampleDb1121.exec(require('node:fs').readFileSync(require('node:path').join(__dirname,'../d1-staging/app-native/my-smash-sample-candidate.sql'),'utf8'));
  const sampleResult={...sampleDb1121.prepare(tools1121.sampleCatalogQuery.sql).get()};
  assert.deepEqual(sampleResult,{scanned:24,slots:24,staticSlots:24,selectable:24});
  const body={success:true,result:[{}, {success:true,results:[sampleResult],meta:{rows_read:48,rows_written:0}}]};
  assert.equal(tools1121.verifySampleCatalog(body).staticSlots,24);
  for(const x of [{scanned:1001},{scanned:23},{slots:101},{staticSlots:23},{selectable:0}])assert.throws(()=>tools1121.verifySampleCatalog({...body,result:[{}, {...body.result[1],results:[{...sampleResult,...x}]}]}));
 }finally{sampleDb1121.close()}
 const code1121=laterCode+'\n// isolated 1121 fixture',pack1121={...laterPack,main:module1121,modules:{[module1121]:code1121},bytes:Buffer.byteLength(code1121),digest:hash(code1121),activationAt:boundary1121};
 const args1121={...laterArgs,pack:pack1121,activationAt:boundary1121};
 const pre1121=pub.prepareOffline1121Preflight(args1121),upload1121=pub.prepareOffline1121Upload(args1121),meta1121=JSON.parse(await upload1121.form.get('metadata').text());
 const bindings1121=[...laterBindings,...Object.entries(tools1121.proposedBindings(boundary1121)).map(([name,text])=>({name,type:'plain_text',text}))].sort((a,b)=>a.name.localeCompare(b.name));
 assert.deepEqual([...pre1121.changedBindingNames].sort(),['ZS_APP_PRODUCTION_REVISION',...Object.keys(tools1121.proposedBindings(boundary1121))].sort());
 assert.equal(meta1121.keep_assets,true);assert.equal(meta1121.main_module,module1121);assert.equal(meta1121.bindings.filter(b=>b.type==='inherit').length,7);
 assert.deepEqual(meta1121.bindings.filter(b=>b.type!=='inherit'),bindings1121.filter(b=>b.type!=='secret_text'));
 assert.equal(await upload1121.form.get(module1121).text(),code1121);
 assert.equal(pre1121.remoteAuthorized,false);assert.equal(upload1121.deploymentAllowed,false);
 assert.throws(()=>pub.prepareOfflineEntryOrdinaryUpload(args1121),/PACKAGE/);
 assert.throws(()=>pub.prepareOffline1121Upload(laterArgs),/PACKAGE/);
 assert.throws(()=>pub.prepareOffline1121Preflight({...args1121,activationAt:'2030-01-02T15:00:00.000Z'}));
 const version1121={...laterVersion,main_module:module1121,annotations:{'workers/tag':upload1121.tag},modules:[{...laterVersion.modules[0],name:module1121,content_base64:Buffer.from(code1121).toString('base64')}],resources:{bindings:bindings1121}};
 const created1121={...laterCreated,created:version1121,createdBindings:bindings1121};
 const after1121={...laterAfter,created:version1121,createdBindings:bindings1121,version:version1121,activeVersion:version1121,bindings:bindings1121,settings:{bindings:bindings1121}};
 assert.equal(pub.verifyOffline1121Created({candidate:upload1121,observation:created1121}).createdVersion,22);
 assert.throws(()=>pub.verifyOfflineEntryOrdinaryCreated({candidate:upload1121,observation:created1121}));
 assert.throws(()=>pub.prepareOffline1121Activation({candidate:laterUpload,observation:laterCreated}));
 assert.throws(()=>pub.prepareOffline1121Activation({candidate:upload1121,observation:{...created1121,createdBindings:laterBindings}}));
 assert.throws(()=>pub.prepareOffline1121Activation({candidate:upload1121,observation:{...created1121,now:Date.parse(boundary1121)}}));
 const activation1121=pub.prepareOffline1121Activation({candidate:upload1121,observation:created1121});
 assert.deepEqual(JSON.parse(activation1121.body),JSON.parse(laterActivation.body));
 assert.throws(()=>pub.verifyOfflineEntryOrdinaryActivation({plan:activation1121,observation:after1121,notBefore:laterCreatedAt}));
 const observed1121=pub.verifyOffline1121Activation({plan:activation1121,observation:after1121,notBefore:laterCreatedAt});
 assert.equal(observed1121.activeVersion,22);assert.equal(observed1121.schemaPreserved,true);
 assert.throws(()=>pub.verifyOffline1121Activation({plan:observed1121.rollbackPlan,observation:{...laterRolled,bindings:bindings1121},notBefore:laterDeployAt}));
 const rolled1121=pub.verifyOffline1121Activation({plan:observed1121.rollbackPlan,observation:laterRolled,notBefore:laterDeployAt});
 assert.equal(rolled1121.activeVersion,21);assert.equal(rolled1121.schemaPreserved,true);assert.equal(rolled1121.remoteAuthorized,false);
 // P2: compare real deployment time, not observation time. Equality is rejected.
 const cutoff1121=Date.parse(boundary1121);
 for(const at of [cutoff1121,cutoff1121+1000]){
  const late={...after1121,deployments:deps([di(22,at,780),...entryHistory]),now:at+1000};
  assert.throws(()=>pub.verifyOffline1121Activation({plan:activation1121,observation:late,notBefore:laterCreatedAt}),/ENTRY_1121_DEPLOYMENT_BOUNDARY/);
 }
 const delayed=pub.verifyOffline1121Activation({plan:activation1121,observation:{...after1121,now:cutoff1121+1000},notBefore:laterCreatedAt});
 assert.equal(delayed.activeVersion,22);
 const rollbackLateAt=cutoff1121+2000;
 const rollbackLate={...laterRolled,deployments:deps([di(21,rollbackLateAt,781),...laterHistory]),now:rollbackLateAt};
 assert.equal(pub.verifyOffline1121Activation({plan:delayed.rollbackPlan,observation:rollbackLate,notBefore:cutoff1121+1000}).activeVersion,21);
 // Reconstruct in a fresh run without an opaque saved plan. Historical
 // version/inventory views are rechecked against the actual active snapshot.
 const source1121={runId:100,jobId:101,revision:laterRevision,activationAt:boundary1121,priorVersionHash:laterPins.activeVersionHash,priorDeploymentHash:laterPins.activeDeploymentHash,
  createdVersionHash:observed1121.versionHash,deploymentHash:observed1121.deploymentHash,packageDigest:pack1121.digest,assetDigest:pack1121.pdf.digest,
  startedAt:cronAfter.now,uploadIntentAt:cronAfter.now,deployIntentAt:laterCreatedAt,endedAt:laterDeployAt};
 const recovery1121={...args1121,observation:{...after1121,now:cutoff1121+1000},priorVersion:cronAfter.version,priorActiveVersion:cronAfter.activeVersion,source:source1121};
 const reconstructed1121=pub.prepareOffline1121RollbackFromObservation(recovery1121);
 assert.equal(reconstructed1121.lateActivation,false);assert.equal(reconstructed1121.newApprovalRequired,true);assert.equal(reconstructed1121.remoteAuthorized,false);
 assert.deepEqual(JSON.parse(reconstructed1121.plan.body),JSON.parse(delayed.rollbackPlan.body));
 assert.equal(pub.verifyOffline1121Activation({plan:reconstructed1121.plan,observation:rollbackLate,notBefore:cutoff1121+1000}).activeVersion,21);
 for(const patch of [{source:{...source1121,deploymentHash:'0'.repeat(64)}},{source:{...source1121,deployIntentAt:laterDeployAt+1}},{source:{...source1121,packageDigest:'0'.repeat(64)}},{priorVersion:laterVersion},{priorActiveVersion:laterVersion},{observation:{...recovery1121.observation,bindings:laterBindings}},{observation:{...recovery1121.observation,schedules:entryAfter.schedules}}])assert.throws(()=>pub.prepareOffline1121RollbackFromObservation({...recovery1121,...patch}));
 // Known provider activation at/after cutoff remains a failure for normal
 // verification, but can be rolled back from exact, independent history.
 {
  const boundary='2026-12-05T15:00:00.000Z',cutoff=Date.parse(boundary),start=cutoff-120000,createdAt=start+1000,intent=start+2000,deployedAt=cutoff+1000;
  const pack={...pack1121,activationAt:boundary},args={...args1121,pack,activationAt:boundary,before:{...cronAfter,now:start}};
  const upload=pub.prepareOffline1121Upload(args),bindings=[...laterBindings,...Object.entries(tools1121.proposedBindings(boundary)).map(([name,text])=>({name,type:'plain_text',text}))].sort((a,b)=>a.name.localeCompare(b.name));
  const v={...version1121,created_on:new Date(createdAt).toISOString(),annotations:{'workers/tag':upload.tag},resources:{bindings}};
  const created={...args.before,versions:laterCreated.versions,created:v,createdBindings:bindings,now:createdAt};
  const history=[di(22,deployedAt,780),...entryHistory];
  const current={...after1121,created:v,createdBindings:bindings,version:v,activeVersion:v,bindings,settings:{bindings},deployments:deps(history),now:deployedAt+1000};
  const activation=pub.prepareOffline1121Activation({candidate:upload,observation:created});
  assert.throws(()=>pub.verifyOffline1121Activation({plan:activation,observation:current,notBefore:intent}),/ENTRY_1121_DEPLOYMENT_BOUNDARY/);
  const source={...source1121,activationAt:boundary,startedAt:start,uploadIntentAt:start,deployIntentAt:intent,endedAt:deployedAt+500};
  const restore=pub.prepareOffline1121RollbackFromObservation({...args,observation:current,priorVersion:cronAfter.version,priorActiveVersion:cronAfter.activeVersion,source});
  assert.equal(restore.lateActivation,true);assert.equal(restore.newApprovalRequired,true);
  const rolled={...laterRolled,deployments:deps([di(21,deployedAt+2000,781),...history]),now:deployedAt+2000};
  assert.equal(pub.verifyOffline1121Activation({plan:restore.plan,observation:rolled,notBefore:current.now}).activeVersion,21);
 }
 console.log('PRODUCTION_1121_OFFLINE_ROLLBACK_RECONSTRUCTED: exact historical versions, source commitments, late switch recovery-only, new approval required PASS');
 console.log('PRODUCTION_1121_OFFLINE_TRANSITION: exact predecessor, four additions, inherited secrets, immutable version rollback, cutoff and old mode isolation PASS');
 // V16+ ordinary update must retain the four already-active benefit flags.
 // Use a complete V16-shaped predecessor and exercise after the reward date.
 const retainRevision='1'.repeat(40),retainCode=code1121+'\n// subsequent code-only fixture';
 const retainOld=[...bindings1121,{name:'APP_NATIVE_MY_SMASH_NR_REFRESH_ENABLED',type:'plain_text',text:'true'}].sort((a,b)=>a.name.localeCompare(b.name));
 const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
 const retainPrior={...version1121,annotations:{'workers/tag':'zs-entry-offline-'+hash(pack1121.digest+'\n'+pack1121.pdf.digest+'\n'+hash(JSON.stringify(canonical(retainOld)))).slice(0,40)},resources:{bindings:retainOld}};
 const retainStart=cutoff1121+5000,retainCreatedAt=retainStart+1000,retainDeployAt=retainStart+2000;
 const retainBefore={...after1121,created:undefined,createdBindings:undefined,version:retainPrior,activeVersion:retainPrior,bindings:retainOld,settings:{bindings:retainOld},now:retainStart};
 const retainPins={...laterPins,sourceRevision:laterRevision,activeNumber:22,activeVersionHash:require('../scripts/app-native-production-version-reset.cjs').versionHash(retainPrior.id),activeDeploymentHash:require('../scripts/app-native-production-initialization-package.cjs').deploymentCommitment(laterHistory[0].id),packageDigest:pack1121.digest,versionCount:retainBefore.versions.result.length,deploymentCount:retainBefore.deployments.result.deployments.length,nrRefreshTransition:'retain'};
 const retainPack={...pack1121,modules:{[module1121]:retainCode},bytes:Buffer.byteLength(retainCode),digest:hash(retainCode)};
 const retainArgs={...args1121,input:{...args1121.input,revision:retainRevision},before:retainBefore,pack:retainPack,pins:retainPins};
 const retainProof=pub.prepareOffline1121RetainPreflight(retainArgs);
 assert.deepEqual(retainProof.changedBindingNames,['ZS_APP_PRODUCTION_REVISION']);
 // #1154: exact approved extra column is checked in all snapshots, not
 // accepted as arbitrary catalog drift on the legacy route.
 const lockPlan=require('../scripts/app-native-production-participation-lock-schema.cjs').participationLockPlan();
 const lockResult={state:'participation-lock-schema-verified',activeVersion:19,applicationRevision:'8d7ae6622c831c98bdd322ccdbbd55a1a1672c51',
  planDigest:lockPlan.digest,beforeDigest:lockPlan.beforeDigest,afterDigest:lockPlan.afterDigest,rowsRead:2800,rowsWritten:0,
  ddlBatches:1,defaultOff:true,existingPracticesAndAttendancesPreserved:true,bookmarkVerified:true,
  workerInvocations:0,deploymentPosts:0,retryAllowed:false,apiCalls:40};
 const parseLock=require('../scripts/app-native-production-normal-execution.cjs').verifyParticipationLockSchemaReleaseLog;
 const intent='PRODUCTION_PARTICIPATION_LOCK_SCHEMA_PHASE DDL_INTENT {"statements":3}';
 const receipt='PRODUCTION_PARTICIPATION_LOCK_SCHEMA_RESULT '+JSON.stringify(lockResult);
 assert.equal(parseLock(intent+'\n'+receipt),lockPlan.afterDigest);
 for(const invalid of [receipt,intent+'\n'+intent+'\n'+receipt,intent+'\n'+receipt+'\n'+receipt,
  intent+'\n'+receipt.replace(lockPlan.afterDigest,lockPlan.beforeDigest),
  intent+'\nPRODUCTION_PARTICIPATION_LOCK_SCHEMA_PHASE STOP {}\n'+receipt])
  assert.throws(()=>parseLock(invalid),/PARTICIPATION_LOCK_SCHEMA_LOG/);
 const lockSchema={success:true,result:[{success:true,results:lockPlan.objects,meta:{rows_read:310,rows_written:0}}]};
 assert.throws(()=>pub.prepareOffline1121RetainPreflight({...retainArgs,before:{...retainBefore,schema:lockSchema}}),/CATALOG/);
 const ns19=Array.from({length:18},(_,i)=>19-i),history19=ns19.slice(0,-1).map((n,i)=>di(n,retainStart-10000-i*1000));
 const p19={...retainPrior,id:vId(19),number:19};
 const args19={...retainArgs,pins:{...retainPins,activeNumber:19,versionCount:18,deploymentCount:17,
  activeVersionHash:require('../scripts/app-native-production-version-reset.cjs').versionHash(p19.id),
  activeDeploymentHash:require('../scripts/app-native-production-initialization-package.cjs').deploymentCommitment(history19[0].id),
  participationLockSchemaDigest:lockPlan.afterDigest},
  before:{...retainBefore,version:p19,activeVersion:p19,schema:lockSchema,versions:vi(ns19),deployments:deps(history19)}};
 assert.throws(()=>pub.prepareOffline1121RetainPreflight({...args19,before:{...args19.before,schema:retainBefore.schema}}),/CATALOG/);
 assert.throws(()=>pub.prepareOffline1121RetainPreflight({...args19,pins:{...args19.pins,participationLockSchemaDigest:'0'.repeat(64)}}),/ENTRY_PARTICIPATION_LOCK_SCHEMA/);
 assert.equal(pub.prepareOffline1121RetainPreflight(args19).schemaDigest,lockPlan.afterDigest);
 const retainUpload=pub.prepareOffline1121RetainUpload(retainArgs),retainMeta=JSON.parse(await retainUpload.form.get('metadata').text());
 const retainedBindings=retainOld.map(b=>b.name==='ZS_APP_PRODUCTION_REVISION'?{...b,text:retainRevision}:b);
 assert.equal(retainMeta.main_module,module1121);assert.equal(retainMeta.keep_assets,true);assert.deepEqual(retainMeta.bindings.filter(b=>b.type!=='inherit'),retainedBindings.filter(b=>b.type!=='secret_text'));
 assert.equal(retainMeta.bindings.filter(b=>b.type==='inherit').length,7);
 for(const patch of [{bindings:retainOld.filter(b=>b.name!=='APP_NATIVE_MY_SMASH_SAMPLES_ENABLED')},{bindings:retainOld.map(b=>b.name==='APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_FROM'?{...b,text:'2030-01-02T15:00:00.000Z'}:b)},{schedules:entryAfter.schedules},{schema:publicBefore.schema},{version:{...retainPrior,main_module:entryReleaseModuleName}},{settings:{bindings:laterBindings}}])assert.throws(()=>pub.prepareOffline1121RetainUpload({...retainArgs,before:{...retainBefore,...patch}}));
 assert.throws(()=>pub.prepareOffline1121Upload(retainArgs));
 assert.throws(()=>pub.prepareOfflineEntryOrdinaryUpload(retainArgs));
 const retainVersion={...retainPrior,id:vId(23),number:23,created_on:new Date(retainCreatedAt).toISOString(),annotations:{'workers/tag':retainUpload.tag},modules:retainPrior.modules.map(m=>({...m,content_base64:Buffer.from(retainCode).toString('base64')})),resources:{bindings:retainedBindings}};
 const retainCreated={...retainBefore,created:retainVersion,createdBindings:retainedBindings,versions:vi([23,...retainBefore.versions.result.map(v=>v.number)]),now:retainCreatedAt};
 const retainHistory=[di(23,retainDeployAt,782),...laterHistory],retainAfter={...retainCreated,version:retainVersion,activeVersion:retainVersion,bindings:retainedBindings,settings:{bindings:retainedBindings},deployments:deps(retainHistory),now:retainDeployAt};
 assert.equal(pub.verifyOffline1121RetainCreated({candidate:retainUpload,observation:retainCreated}).createdVersion,23);
 assert.throws(()=>pub.verifyOffline1121Created({candidate:retainUpload,observation:retainCreated}));
 assert.throws(()=>pub.verifyOffline1121RetainCreated({candidate:retainUpload,observation:{...retainCreated,createdBindings:retainOld}}));
 const lockCandidate=pub.prepareOffline1121RetainUpload(args19);
 const lockCreatedVersion={...retainVersion,id:vId(20),number:20,annotations:{'workers/tag':lockCandidate.tag}};
 const lockCreated={...args19.before,versions:vi([20,...ns19]),created:lockCreatedVersion,
  createdBindings:retainedBindings,now:retainCreatedAt};
 assert.equal(pub.verifyOffline1121RetainCreated({candidate:lockCandidate,observation:lockCreated}).createdVersion,20);
 assert.throws(()=>pub.verifyOffline1121RetainCreated({candidate:lockCandidate,observation:{...lockCreated,schema:retainBefore.schema}}),/CATALOG/);
 const lockActivation=pub.prepareOffline1121RetainActivation({candidate:lockCandidate,observation:lockCreated});
 const lockHistory=[di(20,retainDeployAt,900),...history19];
 const lockAfter={...lockCreated,version:lockCreatedVersion,activeVersion:lockCreatedVersion,bindings:retainedBindings,
  settings:{bindings:retainedBindings},deployments:deps(lockHistory),now:retainDeployAt};
 const lockActivated=pub.verifyOffline1121RetainActivation({plan:lockActivation,observation:lockAfter,notBefore:retainCreatedAt});
 assert.equal(lockActivated.activeVersion,20);
 // The next code-only release must retain the new catalog, not require
 // another ALTER TABLE or accept the old catalog.
 const nextRevision='e'.repeat(40),nextCode=retainCode+'\n// next code-only fixture';
 const nextPack={...retainPack,modules:{[module1121]:nextCode},bytes:Buffer.byteLength(nextCode),digest:hash(nextCode)};
 const args20={...args19,input:{...args19.input,revision:nextRevision},before:lockAfter,
  pack:nextPack,pins:{...args19.pins,sourceRevision:retainRevision,packageDigest:retainPack.digest,
   activeNumber:20,versionCount:19,deploymentCount:18,activeVersionHash:lockActivated.versionHash,activeDeploymentHash:lockActivated.deploymentHash}};
 assert.throws(()=>pub.prepareOffline1121RetainPreflight({...args20,pins:{...args20.pins,participationLockSchemaDigest:undefined}}),/CATALOG/);
 assert.throws(()=>pub.prepareOffline1121RetainPreflight({...args20,before:{...args20.before,schema:retainBefore.schema}}),/CATALOG/);
 assert.throws(()=>pub.prepareOffline1121RetainPreflight({...args20,pins:{...args20.pins,activeVersionHash:'0'.repeat(64)}}),/ENTRY_ORDINARY_PRIOR/);
 assert.equal(pub.prepareOffline1121RetainPreflight(args20).schemaDigest,lockPlan.afterDigest);

 const lockRolled={...args19.before,versions:lockCreated.versions,deployments:deps([di(19,retainDeployAt+1000,901),...lockHistory]),now:retainDeployAt+1000};
 assert.equal(pub.verifyOffline1121RetainActivation({plan:lockActivated.rollbackPlan,observation:lockRolled,notBefore:retainDeployAt}).activeVersion,19);
 // The scoped forward/rollback snapshot chain never assumes that the
 // parking catalog disappears when switching back to the prior app version.
 const pk=require('../scripts/app-native-production-parking-schema.cjs').parkingSchemaPlan();
 const parkingSchema={success:true,result:[{success:true,results:pk.objects,meta:{rows_read:330,rows_written:0}}]};
 const pkArgs={...args19,pins:{...args19.pins,parkingSchemaDigest:pk.afterDigest},before:{...args19.before,schema:parkingSchema}};
 const pkCandidate=pub.prepareOffline1121RetainUpload(pkArgs);
 const pkCreatedVersion={...lockCreatedVersion,annotations:{'workers/tag':pkCandidate.tag}};
 const pkCreated={...lockCreated,created:pkCreatedVersion,schema:parkingSchema};
 const pkActivation=pub.prepareOffline1121RetainActivation({candidate:pkCandidate,observation:pkCreated});
 const pkAfter={...lockAfter,created:pkCreatedVersion,version:pkCreatedVersion,activeVersion:pkCreatedVersion,schema:parkingSchema};
 const pkActivated=pub.verifyOffline1121RetainActivation({plan:pkActivation,observation:pkAfter,notBefore:retainCreatedAt});
 assert.equal(pkActivated.activeVersion,20);
 assert.throws(()=>pub.verifyOffline1121RetainActivation({plan:pkActivation,observation:{...pkAfter,schema:lockSchema},notBefore:retainCreatedAt}),/CATALOG/);
 assert.throws(()=>pub.prepareOffline1121RetainUpload({...pkArgs,pins:args19.pins}),/CATALOG/);
 assert.equal(pub.verifyOffline1121RetainActivation({plan:pkActivated.rollbackPlan,observation:{...lockRolled,schema:parkingSchema},notBefore:retainDeployAt}).activeVersion,19);
 console.log('PASS: exact post-parking catalog used for offline upload/activation/rollback observations');
 // #1170 dedicated publication permit permits precisely one version binding.
 const miniFlag={name:'ZS_APP_PRODUCTION_MINIAPP_LINK_ENABLED',type:'plain_text',text:'true'};
 const miniPack={...pkArgs.pack,miniappLinkTransition:'enable'};
 const miniArgs={...pkArgs,pack:miniPack,pins:{...pkArgs.pins,miniappLinkTransition:'enable'}};
 const miniProof=pub.prepareOffline1121RetainPreflight(miniArgs);
 assert.deepEqual(miniProof.changedBindingNames.slice().sort(),['ZS_APP_PRODUCTION_MINIAPP_LINK_ENABLED','ZS_APP_PRODUCTION_REVISION']);
 const miniCandidate=pub.prepareOffline1121RetainUpload(miniArgs);
 const miniBindings=[...retainedBindings,miniFlag].sort((a,b)=>a.name.localeCompare(b.name));
 const miniCreatedVersion={...pkCreatedVersion,annotations:{'workers/tag':miniCandidate.tag},resources:{bindings:miniBindings}};
 const miniCreated={...pkCreated,created:miniCreatedVersion,createdBindings:miniBindings};
 assert.equal(pub.verifyOffline1121RetainCreated({candidate:miniCandidate,observation:miniCreated}).createdVersion,20);
 const miniActivation=pub.prepareOffline1121RetainActivation({candidate:miniCandidate,observation:miniCreated});
 const miniAfter={...pkAfter,created:miniCreatedVersion,version:miniCreatedVersion,activeVersion:miniCreatedVersion,bindings:miniBindings,settings:{bindings:miniBindings}};
 const miniActivated=pub.verifyOffline1121RetainActivation({plan:miniActivation,observation:miniAfter,notBefore:retainCreatedAt});
 assert.equal(miniActivated.activeVersion,20);
 assert.throws(()=>pub.verifyOffline1121RetainActivation({plan:miniActivation,observation:{...miniAfter,settings:{bindings:retainedBindings}},notBefore:retainCreatedAt}),/PUBLIC_SETTINGS/);
 assert.equal(pub.verifyOffline1121RetainActivation({plan:miniActivated.rollbackPlan,observation:{...lockRolled,schema:parkingSchema},notBefore:retainDeployAt}).activeVersion,19);
 for(const args of [
  {...miniArgs,pack:pkArgs.pack},
  {...miniArgs,pins:pkArgs.pins},
  {...miniArgs,pins:{...miniArgs.pins,parkingSchemaDigest:undefined}},
  {...miniArgs,pins:{...miniArgs.pins,miniappLinkTransition:'arbitrary'},pack:{...miniPack,miniappLinkTransition:'arbitrary'}},
  {...miniArgs,before:{...miniArgs.before,bindings:[...miniArgs.before.bindings,miniFlag]}},
 ])assert.throws(()=>pub.prepareOffline1121RetainUpload(args),/MINIAPP_LINK/);
 const miniRetain={...args20,before:miniAfter,pins:{...args20.pins,parkingSchemaDigest:pk.afterDigest,activeVersionHash:miniActivated.versionHash,activeDeploymentHash:miniActivated.deploymentHash,miniappLinkTransition:'retain'},pack:{...args20.pack,miniappLinkTransition:'retain'}};
 assert.deepEqual(pub.prepareOffline1121RetainPreflight(miniRetain).changedBindingNames,['ZS_APP_PRODUCTION_REVISION']);
 assert.throws(()=>pub.prepareOffline1121RetainUpload({...miniRetain,pins:{...miniRetain.pins,miniappLinkTransition:undefined},pack:{...miniRetain.pack,miniappLinkTransition:undefined}}),/MINIAPP_LINK/);
 console.log('#1170 miniapp scoped enable/retain, immutable rollback and unauthorized/wrong flag rejection PASS');
 // #1221: an already V4-enabled synthetic predecessor must not silently
 // return to a legacy-only package. The normal upload proof changes only rev.
 const v4Policy=require('../scripts/app-native-production-menu-v4-release-policy.cjs');
 const v4PriorCode=retainCode+'\n// '+v4Policy.activeMarker, v4PriorDigest=hash(v4PriorCode);
 const v4Old={...miniCreatedVersion,id:vId(26),number:26,annotations:{'workers/tag':'zs-entry-offline-'+hash(v4PriorDigest+'\n'+miniRetain.pack.pdf.digest+'\n'+hash(JSON.stringify(canonical(miniBindings)))).slice(0,40)},modules:miniCreatedVersion.modules.map(m=>({...m,content_base64:Buffer.from(v4PriorCode).toString('base64')}))};
 const v4History=[di(26,retainDeployAt,926),...Array.from({length:23},(_,i)=>di(25-i,retainStart-10000-i*1000))],v4Versions=vi(Array.from({length:25},(_,i)=>26-i));
 const v4Before={...miniAfter,version:v4Old,activeVersion:v4Old,versions:v4Versions,deployments:deps(v4History)};
 const v4Next=nextCode+'\n// '+v4Policy.activeMarker;
 const v4Pack={...miniRetain.pack,modules:{[module1121]:v4Next},bytes:Buffer.byteLength(v4Next),digest:hash(v4Next),miniappLinkTransition:'retain-v4'};
 const v4Args={...miniRetain,before:v4Before,pack:v4Pack,pins:{...miniRetain.pins,activeNumber:26,versionCount:25,deploymentCount:24,packageDigest:v4PriorDigest,activeVersionHash:hash('zs-prod-version-v1\n'+v4Old.id),activeDeploymentHash:hash('zs-prod-deployment-v1\n'+v4History[0].id),miniappLinkTransition:'retain-v4'}};
 assert.deepEqual(pub.prepareOffline1121RetainPreflight(v4Args).changedBindingNames,['ZS_APP_PRODUCTION_REVISION']);
 assert(pub.prepareOffline1121RetainUpload(v4Args).form instanceof FormData);
 assert.throws(()=>pub.prepareOffline1121RetainPreflight({...v4Args,pack:miniRetain.pack,pins:{...v4Args.pins,miniappLinkTransition:'retain'}}),/PRODUCTION_V4_RELEASE_SCOPE/);
 const v4Off=v4Next.replace(v4Policy.activeMarker,v4Policy.legacyMarker);
 assert.deepEqual(pub.prepareOffline1121RetainPreflight({...v4Args,pack:{...v4Pack,miniappLinkTransition:'retain-v4-legacy',modules:{[module1121]:v4Off},bytes:Buffer.byteLength(v4Off),digest:hash(v4Off)},pins:{...v4Args.pins,miniappLinkTransition:'retain-v4-legacy'}}).changedBindingNames,['ZS_APP_PRODUCTION_REVISION']);
 console.log('#1221 V4 retained deployment preflight/upload and explicit rollback package, silent downgrade rejected PASS');
 // Q29: the real ordinary release preflight must observe the full additive
 // catalog and refuse a legacy predecessor or rollback candidate, not merely
 // the standalone catalog helper.
 const q29Catalog=require('../scripts/q29-production-ledger-catalog.cjs'),q29Plan=q29Catalog.catalogPlan();
 const q29Schema={success:true,result:[{success:true,results:q29Plan.after,meta:{rows_read:337,rows_written:0}}],ledgerState:{success:true,result:[{success:true,results:[{revision:2,certified_revision:2,write_open:0}],meta:{rows_read:1,rows_written:0}}]}};
 const q29Mark='\n// '+q29Catalog.bridgeMarker+' x-zs-q29-ledger-mode x-zs-q29-source-revision';
 const q29OldCode=v4PriorCode+q29Mark,q29NextCode=v4Next+q29Mark,q29OldDigest=hash(q29OldCode);
 const q29Old={...v4Old,annotations:{'workers/tag':'zs-entry-offline-'+hash(q29OldDigest+'\n'+v4Pack.pdf.digest+'\n'+hash(JSON.stringify(canonical(miniBindings)))).slice(0,40)},modules:v4Old.modules.map(m=>({...m,content_base64:Buffer.from(q29OldCode).toString('base64')}))};
 const q29Pack={...v4Pack,modules:{[module1121]:q29NextCode},bytes:Buffer.byteLength(q29NextCode),digest:hash(q29NextCode)};
 const q29Args={...v4Args,before:{...v4Before,schema:q29Schema,version:q29Old,activeVersion:q29Old},pins:{...v4Args.pins,packageDigest:q29OldDigest},pack:q29Pack};
 assert.equal(pub.prepareOffline1121RetainPreflight(q29Args).schemaDigest,q29Plan.afterDigest);
 assert.throws(()=>pub.prepareOffline1121RetainPreflight({...q29Args,before:{...q29Args.before,schema:{...q29Schema,ledgerState:undefined}}}),/Q29_PRODUCTION_CATALOG/);
 assert.throws(()=>pub.prepareOffline1121RetainPreflight({...v4Args,before:{...v4Before,schema:q29Schema},pack:q29Pack}),/Q29_PRODUCTION_CATALOG/);
 assert.throws(()=>pub.prepareOffline1121RetainPreflight({...q29Args,pack:v4Pack}),/Q29_PRODUCTION_CATALOG/);
 assert.throws(()=>pub.prepareOffline1121RetainPreflight({...q29Args,before:{...q29Args.before,schema:{success:true,result:[{success:true,results:q29Plan.after.slice(1),meta:{rows_read:337,rows_written:0}}]}}}),/CATALOG/);
 console.log('Q29 production certified catalog preflight: compatible upgrade only, legacy/partial rejected PASS');

 // #1262: create only the optional reward start binding by explicit scope;
 // retain its exact date later, restore the unmodified predecessor on rollback.
 const rewardPolicy=require('../scripts/app-native-production-practice-reward-policy.cjs');
 const a48OldCode=v4PriorCode+'\n// '+v4Policy.a48ActiveMarker,a48NextCode=v4Next+'\n// '+v4Policy.a48ActiveMarker;
 const a48OldDigest=hash(a48OldCode),a48NextDigest=hash(a48NextCode);
 const old29={...v4Old,id:vId(29),number:29,annotations:{'workers/tag':'zs-entry-offline-'+hash(a48OldDigest+'\n'+v4Pack.pdf.digest+'\n'+hash(JSON.stringify(canonical(miniBindings)))).slice(0,40)},modules:v4Old.modules.map(m=>({...m,content_base64:Buffer.from(a48OldCode).toString('base64')}))};
 const ns29=Array.from({length:28},(_,i)=>29-i),hist29=ns29.slice(0,-1).map((n,i)=>di(n,retainStart-10000-i*1000));
 const rewardStart=new Date(Math.ceil((retainStart+7200000)/300000)*300000).toISOString();
 const rewardScope={practiceRewardsTransition:'enable',practiceRewardsFrom:rewardStart,practiceRewardsProbeRunId:80,practiceRewardsProbeJobId:81,practiceRewardsProbeDigest:'a'.repeat(64)};
 const rewardArgs={...v4Args,before:{...v4Before,version:old29,activeVersion:old29,versions:vi(ns29),deployments:deps(hist29),now:retainStart},pins:{...v4Args.pins,activeNumber:29,versionCount:28,deploymentCount:27,activeVersionHash:hash('zs-prod-version-v1\n'+old29.id),activeDeploymentHash:hash('zs-prod-deployment-v1\n'+hist29[0].id),packageDigest:a48OldDigest,miniappLinkTransition:'retain-a48',...rewardScope},pack:{...v4Pack,modules:{[module1121]:a48NextCode},bytes:Buffer.byteLength(a48NextCode),digest:a48NextDigest,miniappLinkTransition:'retain-a48'}};
 const rp=pub.prepareOffline1121RetainPreflight(rewardArgs);
 assert.deepEqual(rp.changedBindingNames.slice().sort(),['APP_NATIVE_PRACTICE_REWARDS_FROM','ZS_APP_PRODUCTION_REVISION']);
 const rewardCandidate=pub.prepareOffline1121RetainUpload(rewardArgs),rewardMeta=JSON.parse(await rewardCandidate.form.get('metadata').text());
 const rewardFlag={name:rewardPolicy.bindingName,type:'plain_text',text:rewardStart};
 assert.deepEqual(rewardMeta.bindings.find(b=>b.name===rewardFlag.name),rewardFlag);
 for(const change of [{practiceRewardsFrom:'2026-01-01T00:00:00.000Z'},{practiceRewardsFrom:'invalid'},{practiceRewardsFrom:undefined},{practiceRewardsTransition:'retain'},{practiceRewardsTransition:'disable'},{practiceRewardsTransition:'arbitrary'},{activeNumber:28},{miniappLinkTransition:'retain-v4'}])assert.throws(()=>pub.prepareOffline1121RetainUpload({...rewardArgs,pins:{...rewardArgs.pins,...change}}));
 assert.throws(()=>pub.prepareOffline1121RetainUpload({...rewardArgs,before:{...rewardArgs.before,bindings:[...miniBindings,rewardFlag]}}),/PRACTICE_REWARDS_SCOPE/);
 const target30=rewardMeta.bindings.map(b=>b.type==='inherit'?{name:b.name,type:'secret_text'}:b);
 const new30={...old29,id:vId(30),number:30,created_on:new Date(retainCreatedAt).toISOString(),annotations:{'workers/tag':rewardCandidate.tag},modules:old29.modules.map(m=>({...m,content_base64:Buffer.from(a48NextCode).toString('base64')})),resources:{bindings:target30}};
 const created30={...rewardArgs.before,created:new30,createdBindings:target30,versions:vi([30,...ns29]),now:retainCreatedAt};
 const plan30=pub.prepareOffline1121RetainActivation({candidate:rewardCandidate,observation:created30});
 const after30={...created30,version:new30,activeVersion:new30,bindings:target30,settings:{bindings:target30},deployments:deps([di(30,retainDeployAt,930),...hist29]),now:retainDeployAt};
 const result30=pub.verifyOffline1121RetainActivation({plan:plan30,observation:after30,notBefore:retainCreatedAt});
 assert.equal(result30.activeVersion,30);
 assert.throws(()=>pub.verifyOffline1121RetainActivation({plan:plan30,observation:{...after30,settings:{bindings:miniBindings}},notBefore:retainCreatedAt}));
 const restored29={...rewardArgs.before,versions:after30.versions,deployments:deps([di(29,retainDeployAt+1000,931),...after30.deployments.result.deployments]),now:retainDeployAt+1000};
 assert.equal(pub.verifyOffline1121RetainActivation({plan:result30.rollbackPlan,observation:restored29,notBefore:retainDeployAt}).activeVersion,29);
 const {practiceRewardsProbeRunId,practiceRewardsProbeJobId,practiceRewardsProbeDigest,...retainedPins}=rewardArgs.pins;
 const retainedReward=rewardPolicy.bindingPlan([rewardFlag],{...retainedPins,activeNumber:30,practiceRewardsTransition:'retain'},{retained:true,now:retainDeployAt});
 assert.deepEqual(retainedReward.next,[rewardFlag]);assert.equal(retainedReward.delta,0);
 assert.throws(()=>rewardPolicy.bindingPlan([rewardFlag],{...rewardArgs.pins,activeNumber:30,practiceRewardsTransition:undefined,practiceRewardsFrom:undefined},{retained:true,now:retainDeployAt}));
 assert.throws(()=>rewardPolicy.bindingPlan([{...rewardFlag,text:new Date(Date.parse(rewardStart)+300000).toISOString()}],{...retainedPins,activeNumber:30,practiceRewardsTransition:'retain'},{retained:true,now:retainDeployAt}));
 assert.deepEqual(rewardPolicy.bindingPlan([rewardFlag],{...retainedPins,activeNumber:30,practiceRewardsTransition:'disable'},{retained:true,now:retainDeployAt}).next,[]);
 const rewardCtx={retained:true,operation:'v16_ordinary',parkingContinuity:true,miniappTransition:'retain-a48'};
 assert.deepEqual(rewardPolicy.validate(rewardArgs.pins,rewardCtx),rewardScope);
 for(const change of [{retained:false},{parkingContinuity:false},{operation:'v16_update'},{miniappTransition:'retain'}])assert.throws(()=>rewardPolicy.validate(rewardArgs.pins,{...rewardCtx,...change}));
 assert.throws(()=>rewardPolicy.checkWindow(rewardScope,'v16_ordinary',Date.parse(rewardStart)-900000,retainStart));
 rewardPolicy.checkWindow(rewardScope,'v16_ordinary',retainStart+1800000,retainStart);
 rewardPolicy.checkWindow(rewardScope,'v16_ordinary_rollback',Date.parse(rewardStart)+60000,Date.parse(rewardStart));
 const probePins={...retainedPins,practiceRewardsTransition:'probe'};delete probePins.practiceRewardsFrom;
 assert.deepEqual(rewardPolicy.validate(probePins,rewardCtx),{practiceRewardsTransition:'probe'});
 assert.throws(()=>rewardPolicy.validate(probePins,{...rewardCtx,operation:'v16_ordinary_resume'}));
 assert.deepEqual(pub.prepareOffline1121RetainPreflight({...rewardArgs,pins:probePins}).changedBindingNames,['ZS_APP_PRODUCTION_REVISION']);
 assert.throws(()=>require('../scripts/app-native-production-normal-execution.cjs').createOffline1121RetainUpdateSequence({pins:probePins}),/PROBE_READ_ONLY/);
 const diagnosticScope={revision:'a'.repeat(40),priorRevision:'b'.repeat(40),priorVersionHash:'c'.repeat(64),priorDeploymentHash:'d'.repeat(64)};
 const diagnosticMock={success:true,result:[{matched:1},{matched:1},{candidates:1,proved:1},{pending:0,sampled:1}].map((row,i)=>({success:true,results:[row],meta:{rows_read:i+1,rows_written:0,duration:1}}))};
 const diagnosticInputs={d1:{rowsRead:10,rowsWritten:0},worker:{requests:10},revision:diagnosticScope.revision,sourceRevision:diagnosticScope.priorRevision,sourceVersionHash:diagnosticScope.priorVersionHash,sourceDeploymentHash:diagnosticScope.priorDeploymentHash};
 const diagnostic=rewardPolicy.measureProbe(diagnosticMock,diagnosticInputs),diagnosticPin={...diagnosticScope,practiceRewardsProbeDigest:rewardPolicy.digest(diagnostic)};
 assert.equal(diagnostic.decision,'PASS');assert.equal(diagnostic.cadence,'daily-jst-midnight-v1');assert.equal(diagnostic.estimatedDailyReadRows,6+16*4*4);assert.deepEqual(rewardPolicy.verifyProbeReceipt(diagnostic,diagnosticPin),diagnostic);
 // Previous actual sample: plain daily reads ~39k; conservative allowance
 // for the mutation-side reads is larger, with the old 50k reserve intact.
 const actualMock={...diagnosticMock,result:diagnosticMock.result.map((r,i)=>({...r,meta:{...r.meta,rows_read:[1,1,899,2380][i]}}))};
 const actualInputs={...diagnosticInputs,d1:{rowsRead:2025287,rowsWritten:11091},worker:{requests:9765}};
 const daily=rewardPolicy.measureProbe(actualMock,actualInputs);assert.equal(daily.estimatedDailyReadRows,153221);assert.equal(daily.decision,'PASS');
 for(const limits of [{d1:{rowsRead:3499999,rowsWritten:0}},{d1:{rowsRead:0,rowsWritten:68000}},{worker:{requests:69000}}])assert.equal(rewardPolicy.measureProbe(actualMock,{...actualInputs,...limits}).decision,'STOP');
 // Even rehashing an old/understated probe cannot authorize daily activation.
 for(const altered of [{...daily,cadence:'five-minute'},{...daily,estimatedDailyReadRows:39000}]){
  assert.throws(()=>rewardPolicy.verifyProbeReceipt(altered,{...diagnosticScope,practiceRewardsProbeDigest:rewardPolicy.digest(altered)}));
 }
 for(const change of [{sourceVersionHash:'e'.repeat(64)},{rowsWritten:1},{sampled:0},{estimatedDailyReadRows:1},{deploymentPosts:1},{decision:'STOP'}])assert.throws(()=>rewardPolicy.verifyProbeReceipt({...diagnostic,...change},diagnosticPin));
 assert.equal(rewardPolicy.measureProbe(diagnosticMock,{...diagnosticInputs,d1:{rowsRead:3499999,rowsWritten:0}}).decision,'STOP');
 assert.throws(()=>rewardPolicy.measureProbe({...diagnosticMock,result:diagnosticMock.result.map((r,i)=>i===2?{...r,results:[{candidates:1,proved:1,private_value:'forbidden'}]}:r)},diagnosticInputs));
 console.log('#1262 explicit future reward flag enable/retain/disable, version readback and rollback, diagnostic no-mutation/receipt gating PASS');


 // A known acknowledged upload must be read back and activated only once,
 // without another version upload. Preserve the exact publication binding.
 const miniResumeAt=retainDeployAt+100000,miniResumeDeployedAt=miniResumeAt+1000;
 const miniWitness={revision:miniArgs.input.revision,activationAt:boundary1121,sourceVersionHash:miniArgs.pins.activeVersionHash,sourceDeploymentHash:miniArgs.pins.activeDeploymentHash,packageDigest:miniPack.digest,assetDigest:miniPack.pdf.digest,bytes:miniPack.bytes,
  createdVersionHash:miniActivated.versionHash,uploadIntentAt:retainStart,endedAt:retainCreatedAt+1000,miniappLinkTransition:'enable'};
 const miniResumeBefore={...miniCreated,now:miniResumeAt};
 const miniResumeArgs={...miniArgs,observation:miniResumeBefore,witness:miniWitness};
 const miniResumePlan=pub.prepareOffline1121RetainResume(miniResumeArgs);
 assert.equal(miniResumePlan.path,'workers/scripts/zenryoku-smash-app-prd/deployments');assert.equal(miniResumePlan.form,undefined);
 const miniResumeHistory=[di(20,miniResumeDeployedAt,902),...history19];
 const miniResumeAfter={...miniAfter,deployments:deps(miniResumeHistory),now:miniResumeDeployedAt};
 const miniResumed=pub.verifyOffline1121RetainActivation({plan:miniResumePlan,observation:miniResumeAfter,notBefore:miniResumeAt});
 assert.equal(miniResumed.activeVersion,20);
 for(const change of [{miniappLinkTransition:undefined},{miniappLinkTransition:'retain'},{createdVersionHash:'0'.repeat(64)}])
  assert.throws(()=>pub.prepareOffline1121RetainResume({...miniResumeArgs,witness:{...miniWitness,...change}}));
 assert.throws(()=>pub.prepareOffline1121RetainResume({...miniResumeArgs,observation:{...miniResumeBefore,createdBindings:retainedBindings}}));
 assert.throws(()=>pub.prepareOffline1121RetainResume({...miniResumeArgs,observation:{...miniResumeBefore,schema:lockSchema}}));
 assert.throws(()=>pub.prepareOffline1121RetainResume({...miniResumeArgs,observation:{...miniResumeBefore,deployments:miniResumeAfter.deployments}}));
 const miniResumeSource={runId:901,jobId:902,revision:miniArgs.input.revision,activationAt:boundary1121,priorVersionHash:miniArgs.pins.activeVersionHash,priorDeploymentHash:miniArgs.pins.activeDeploymentHash,createdVersionHash:miniResumed.versionHash,deploymentHash:miniResumed.deploymentHash,packageDigest:miniPack.digest,assetDigest:miniPack.pdf.digest,startedAt:miniResumeAt,uploadIntentAt:retainStart,deployIntentAt:miniResumeAt,endedAt:miniResumeDeployedAt};
 const miniResumedRollback=pub.prepareOffline1121RetainRollbackFromObservation({...miniArgs,observation:miniResumeAfter,priorVersion:args19.before.version,priorActiveVersion:args19.before.activeVersion,source:miniResumeSource,resumeWitness:miniWitness});
 const miniRolled={...lockRolled,schema:parkingSchema,deployments:deps([di(19,miniResumeDeployedAt+1000,903),...miniResumeHistory]),now:miniResumeDeployedAt+1000};
 assert.equal(pub.verifyOffline1121RetainActivation({plan:miniResumedRollback.plan,observation:miniRolled,notBefore:miniResumeDeployedAt}).activeVersion,19);
 const {createOffline1121RetainResumeSequence:resumeMini}=require('../scripts/app-native-production-normal-execution.cjs');
 for(const bad of [false,true]){
  let tick=miniResumeAt,writes=0;const authorize=async()=>true;authorize.assertLocal=()=>true;
  const run=resumeMini({...miniArgs,retainResume:miniWitness,authorize,clock:()=>tick,
   measure:async()=>{const observedAt=new Date(tick).toISOString(),day=observedAt.slice(0,10);return {d1:{observedAt,day,rowsRead:200,rowsWritten:10,withinReserve:true},worker:{observedAt,day,requests:10,withinReserve:true}};},
   authorizeEntryMutation:async(phase,w)=>{assert.equal(phase,'DEPLOY');assert.equal(w.miniappLinkTransition,'enable');assert.equal(w.createdVersionHash,miniWitness.createdVersionHash);return true;},
   readBefore:async()=>bad?{...miniResumeBefore,createdBindings:retainedBindings}:miniResumeBefore,
   readCreated:async()=>assert.fail('upload forbidden'),readAfter:async()=>miniResumeAfter,
   request:async(url,o,kind)=>{assert.equal(kind,'PUBLIC_DEPLOY');assert.equal(o.body,miniResumePlan.body);writes++;tick=miniResumeDeployedAt;return Response.json({success:true,errors:[],result:{id:miniResumeHistory[0].id}});},
   publicGet:async(url)=>url.endsWith('/health')?Response.json({ok:true,service:'production-normal-candidate',setupEnabled:false,d1:true,businessEnabled:true,scheduleEnabled:true,longSessionEnabled:true,developerEnabled:true,developerPinEnabled:true,developerMasterEnabled:true,lastAccessEnabled:true}):Response.json({ok:false,error:'unauthorized'},{status:401}),
   fresh:async()=>({name:'fixture',remaining:100,seconds:60,at:tick}),reserve:()=>true});
  if(bad)await assert.rejects(run);else{const v=await run();assert.equal(v.versionUploads,0);assert.equal(v.deploymentPosts,1);assert.equal(v.versionBindingAdditions,0);assert.equal(v.retainedVersionBindingAdditions,1);assert.equal(v.miniappLinkTransition,'enable');}
  assert.equal(writes,bad?0:1);await assert.rejects(run,/REPEAT_NO_RETRY/);
 }
 console.log('#1170 retained Mini App publication: one deploy only, exact permission/binding, no upload, rollback and drift rejection PASS');

 // Evidence copied from the actual V23 successful deployment's public commitments only.
 const v23Exec=require('../scripts/app-native-production-normal-execution.cjs');
 const w23=require('../scripts/app-native-production-parking-release-catalog.cjs').addition;
 const o23=require('../scripts/app-native-production-receipt-schema-execution.cjs').parking.scopeFor(w23.revision,w23.runNumber);
 const v23={revision:'ad998faa210267ba633f6c2b0c9ac0c9c4462c99',versionHash:'68111ca748e4467177ab5bbf7a948f2c7aa0f343bbef136fe53f2399878737fe',deploymentHash:'29a3d853a9ca1c74c5fa0ee0060dd24a02e78f900031f979c5c01777fc84e754',packageDigest:'224a2e57e8ec9be5b369ff419695a4c23fe37ae0dae06f6a4dbd2f098e57a806',assetDigest:'4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99',activationAt:'2026-12-16T15:00:00.000Z'};
 const v23Scope={runNumber:72,activeNumber:23,priorRevision:v23.revision,priorVersionHash:v23.versionHash,priorDeploymentHash:v23.deploymentHash,priorPackageDigest:v23.packageDigest,assetDigest:v23.assetDigest,targetHash:o23.targetHash,participationLockSchemaDigest:o23.beforeDigest,parkingSchemaDigest:o23.afterDigest,parkingSchemaRunId:w23.runId,parkingSchemaJobId:w23.jobId};
 assert.equal(v23Exec.parkingContinuityMatches(v23Scope,'v16_ordinary'),true);
 assert.equal(v23Exec.parkingContinuityMatches(v23Scope,'v16_ordinary_rollback'),true);
 for(const changes of [{runNumber:71},{activeNumber:22},{parkingSchemaRunId:1},{parkingSchemaDigest:'0'.repeat(64)},{priorVersionHash:'0'.repeat(64)},{priorPackageDigest:'0'.repeat(64)}])
  assert.equal(v23Exec.parkingContinuityMatches({...v23Scope,...changes},'v16_ordinary'),false);
 const at23=1797866735313,base23={sourceVersionHash:o23.activeVersionHash,sourceDeploymentHash:o23.activeDeploymentHash,packageDigest:v23.packageDigest,assetDigest:v23.assetDigest,activationAt:v23.activationAt};
 const prefix23='PRODUCTION_NORMAL_EXECUTION_PHASE ';
 const result23={state:'entry-1121-retain-update-verified',activeVersion:23,revision:v23.revision,executionRevision:v23.revision,sourceRevision:o23.activeRevision,versionHash:v23.versionHash,deploymentHash:v23.deploymentHash,packageDigest:v23.packageDigest,assetDigest:v23.assetDigest,activationAt:v23.activationAt,versionCount:22,deploymentCount:21,surfaceConfigurationVerified:true,schemaPreserved:true,healthVerified:true,nrRefreshEnabled:true,unauthenticatedRefused:true,cronConfigured:true,cronCount:3,versionUploads:1,deploymentPosts:1,configurationWrites:0,rowsWritten:0,retryAllowed:false};
 const lines23=[prefix23+'PUBLIC_UPLOAD_INTENT '+JSON.stringify({...base23,intentAt:at23-30000}),prefix23+'PUBLIC_UPLOAD_ACK_NOT_FINAL '+JSON.stringify({digest:v23.versionHash}),prefix23+'V16_ORDINARY_DEPLOY_AUTHORIZED '+JSON.stringify({...base23,runId:50832573683,executionRevision:v23.revision,applicationRevision:v23.revision,createdVersionHash:v23.versionHash,intentAt:at23}),prefix23+'PUBLIC_DEPLOY_ACK_NOT_FINAL '+JSON.stringify({digest:v23.deploymentHash}),'PRODUCTION_1121_V16_RESULT '+JSON.stringify(result23)];
 const window23={start:at23-40000,end:at23+40000};
 assert.equal(v23Exec.verifyParkingV23Log(lines23.join('\n'),window23),true);
 for(const invalid of [lines23.slice(0,-1),[...lines23,lines23.at(-1)],lines23.map(l=>l.replace('"schemaPreserved":true','"schemaPreserved":false')),[...lines23,prefix23+'PUBLIC_STOP_NO_RETRY {}']])
   assert.throws(()=>v23Exec.verifyParkingV23Log(invalid.join('\n'),window23),/PARKING_V23_LOG/);
 console.log('#1170 V23 parking historical evidence is exact and current permit stays separate PASS');
 const newResumeFields={uploadRunId:51060086511,uploadJobId:157655429077,uploadApprovalId:7951105614,uploadPermitId:7951187413,createdVersionHash:'bb938c54b6fe152a92fe5429899c860ccf802416f6739309f4b297e97a514eec',sourcePackageDigest:'f31b36296dacda2e8d57c23e382211bdedcd84ac241e6d7e87740b57545fd678',sourcePackageBytes:9004176};
 const resumeContext={publicMode:true,connected:true,parkingContinuity:true,operation:'v16_ordinary_resume'};
 const resumeScope23={...v23Scope,...newResumeFields,runNumber:73,miniappLinkTransition:'enable'};
 assert.equal(v23Exec.miniappLinkPermitScope(resumeScope23,resumeContext),'enable');
 assert.equal(v23Exec.parkingContinuityMatches(resumeScope23,'v16_ordinary_resume'),true);
 assert.throws(()=>v23Exec.miniappLinkPermitScope({...resumeScope23,uploadPermitId:undefined},resumeContext),/RETAIN_RESUME_SCOPE/);
 assert.throws(()=>v23Exec.miniappLinkPermitScope({...resumeScope23,uploadPermitId:resumeScope23.uploadApprovalId},resumeContext),/RETAIN_RESUME_SCOPE/);
 const fixedResumeScope=v23Exec.retainedReleaseSafetyScope(resumeScope23);
 assert.equal(fixedResumeScope.miniappLinkTransition,'enable');assert.equal(fixedResumeScope.parkingSchemaDigest,o23.afterDigest);
 assert.ok(!Object.hasOwn(fixedResumeScope,'uploadRunId'));
 // Exact #72 masked safety-stop structure, only commitments from GitHub logs.
 const uploadAt=1797943580284,appRevision72='212e38a6d3f80dedff2479d344321d8ec5fe0526';
 const logScope72={...resumeScope23,applicationRevision:appRevision72,activationAt:v23.activationAt};
 const prefix72='PRODUCTION_NORMAL_EXECUTION_PHASE ';
 const phases72=[prefix72+'PUBLIC_PACKAGE_VERIFIED '+JSON.stringify({revision:appRevision72,packageDigest:resumeScope23.sourcePackageDigest,assetDigest:v23.assetDigest,bytes:resumeScope23.sourcePackageBytes}),prefix72+'PUBLIC_UPLOAD_INTENT '+JSON.stringify({sourceVersionHash:v23.versionHash,sourceDeploymentHash:v23.deploymentHash,packageDigest:resumeScope23.sourcePackageDigest,assetDigest:v23.assetDigest,intentAt:uploadAt,activationAt:v23.activationAt}),prefix72+'PUBLIC_UPLOAD_ACK_NOT_FINAL '+JSON.stringify({digest:resumeScope23.createdVersionHash}),prefix72+'MUTATION_RATE_SHAPE '+JSON.stringify({state:'service-only',policies:1,globalPresent:false,withinReserve:false,reason:'policy-validation-failed',checks:[{scope:'service',remaining:179999,resetSeconds:0,quota:180000,windowSeconds:300,requiredReserve:2,reasons:['reset-not-positive']}]}),prefix72+'PUBLIC_STOP_NO_RETRY '+JSON.stringify({phase:'UPLOAD',mutationAttempts:1,retryAllowed:false}),'PRODUCTION_NORMAL_EXECUTION_NO_GO_REST_POLICY_RESERVE'];
 const masked72=phases72.map(l=>l.replace(/[{}]/g,'***'));
 const readWindow72={start:uploadAt-100000,end:uploadAt+1000};
 const witness72=v23Exec.verifyRetainResumeUploadLog(masked72.join('\n'),logScope72,readWindow72);
 assert.equal(witness72.miniappLinkTransition,'enable');assert.equal(witness72.createdVersionHash,resumeScope23.createdVersionHash);
 for(const invalid of [masked72.slice(0,2).concat(masked72.slice(3)),[...masked72,prefix72+'PUBLIC_DEPLOY_INTENT {}'],masked72.map(l=>l.replace('"resetSeconds":0','"resetSeconds":1')),masked72.map(l=>l.replace(resumeScope23.createdVersionHash,'0'.repeat(64)))])
  assert.throws(()=>v23Exec.verifyRetainResumeUploadLog(invalid.join('\n'),logScope72,readWindow72),/RETAIN_RESUME_LOG/);
 console.log('#72 exact masked acknowledged upload, no deployment evidence, invalid source rejection PASS');
 // #74: the upload passed its REST check, but a later bounded read failed
 // before any deployment intent. The special case is restricted to this
 // specific run/job/package and cannot authorize an upload or relax a guard.
 const at74=1798004687259,scope74={...logScope72,uploadRunId:51258385351,uploadJobId:158335666731,uploadApprovalId:7980900811,uploadPermitId:7981039229,applicationRevision:'db4dd9053263263af72848e6697080649afa7bf3',activeNumber:24,versionCount:23,deploymentCount:22,priorVersionHash:'bb938c54b6fe152a92fe5429899c860ccf802416f6739309f4b297e97a514eec',priorDeploymentHash:'acd95ff84752a546f8659391ddb32a5335e6e229691d6e06da5d039f4a487e81',createdVersionHash:'8ba572a7f7632c2e83717ebf640d9582945e5c6c6ef6896c42b2f716e9dc8fb1',sourcePackageDigest:'90a99a377844a82f80fc61e3160a0a72eaf15864f781998c338a5470f030cb47',sourcePackageBytes:9018201,miniappLinkTransition:'retain'};
 const line74=(name,v)=>prefix72+name+' '+JSON.stringify(v);
 const log74=[
   line74('PUBLIC_PACKAGE_VERIFIED',{revision:scope74.applicationRevision,packageDigest:scope74.sourcePackageDigest,assetDigest:scope74.assetDigest,bytes:scope74.sourcePackageBytes}),
   line74('PUBLIC_UPLOAD_INTENT',{sourceVersionHash:scope74.priorVersionHash,sourceDeploymentHash:scope74.priorDeploymentHash,packageDigest:scope74.sourcePackageDigest,assetDigest:scope74.assetDigest,intentAt:at74,activationAt:scope74.activationAt}),
   line74('PUBLIC_UPLOAD_ACK_NOT_FINAL',{digest:scope74.createdVersionHash}),
   line74('MUTATION_RATE_SHAPE',{state:'service-only',policies:1,globalPresent:false,withinReserve:true,checks:[{scope:'service',remaining:179999,resetSeconds:1,quota:180000,windowSeconds:300,requiredReserve:2,reasons:[]}]}),
   line74('MUTATION_GLOBAL_BRACKET_VERIFIED',{remaining:1199}),line74('READ_RATE_UNMEASURED',{calls:29,missing:5}),
   line74('MUTATION_RATE_SHAPE',{state:'absent',policies:0}),line74('READ_RATE_UNMEASURED',{calls:45,missing:6}),
   line74('MUTATION_GLOBAL_BRACKET_VERIFIED',{remaining:1199}),line74('READ_RATE_UNMEASURED',{calls:47,missing:7}),
   line74('PUBLIC_D1_QUOTA_MEASURED',{day:'2026-12-23',observedAt:'2026-12-23T05:45:01.336Z',rowsRead:145082,rowsWritten:358,readCeiling:3500000,writeCeiling:70000,readReserve:50000,writeReserve:2000,decision:'PASS'}),
   line74('READ_RATE_UNMEASURED',{calls:48,missing:8}),
   line74('PUBLIC_WORKER_QUOTA_MEASURED',{day:'2026-12-23',observedAt:'2026-12-23T05:45:02.070Z',requests:416,ceiling:70000,reserve:1000,decision:'PASS'}),
   line74('READ_RATE_UNMEASURED',{calls:49,missing:9}),line74('PUBLIC_STOP_NO_RETRY',{phase:'DEPLOY',mutationAttempts:1,retryAllowed:false}),
   'PRODUCTION_VERSION_RESET_NO_GO_REST_LIMIT_UNKNOWN'
 ].map(l=>l.replace(/[{}]/g,'***'));
 const win74={start:at74-100000,end:at74+30000},w74=v23Exec.verifyRetainResumeUploadLog(log74.join('\n'),scope74,win74);
 assert.equal(w74.createdVersionHash,scope74.createdVersionHash);assert.equal(w74.miniappLinkTransition,'retain');
 const advisoryScope={environment:'production',revision:scope74.applicationRevision,packageDigest:scope74.sourcePackageDigest,assetDigest:scope74.assetDigest,priorVersionHash:scope74.priorVersionHash,priorDeploymentHash:scope74.priorDeploymentHash,runId:scope74.uploadRunId,jobId:scope74.uploadJobId,approvalId:scope74.uploadApprovalId,permitId:scope74.uploadPermitId,attempt:1};
 const advisoryObserved={scope:advisoryScope,verifier:'production',complete:true,at:win74.end+1,activeVersionHash:scope74.priorVersionHash,activeDeploymentHash:scope74.priorDeploymentHash,packageDigest:scope74.sourcePackageDigest,assetDigest:scope74.assetDigest,retainedVersionHash:scope74.createdVersionHash,retainedPackageVerified:true,retainedConfigurationVerified:true,noDeploymentIntentVerified:true};
 const advisory=require('../scripts/deployment-stop-classification.cjs').productionRecordedStop({scope:advisoryScope,log:log74.join('\n'),window:win74,observed:advisoryObserved,retainedUploadScope:scope74,reason:'no_data'});
 assert.equal(advisory.state,'retained-hold');assert.equal(advisory.mutationAuthorized,false);
 for(const changed of [
   {uploadRunId:51258385352},{uploadJobId:158335666732},{uploadApprovalId:1},{uploadPermitId:2},{applicationRevision:'f'.repeat(40)},{createdVersionHash:'f'.repeat(64)},{sourcePackageBytes:1},{miniappLinkTransition:'enable'},{activeNumber:25}
 ])assert.throws(()=>v23Exec.verifyRetainResumeUploadLog(log74.join('\n'),{...scope74,...changed},win74),/RETAIN_RESUME_LOG/);
 for(const invalid of [
   log74.filter((l,i)=>i!==2),log74.filter((l,i)=>i!==15),[...log74,line74('PUBLIC_DEPLOY_INTENT',{})],[...log74,line74('V16_ORDINARY_DEPLOY_AUTHORIZED',{})],[...log74,line74('PUBLIC_DEPLOY_ACK_NOT_FINAL',{})],[...log74,'PRODUCTION_1121_V16_RESULT {}'],
   log74.map(l=>l.replace('"mutationAttempts":1','"mutationAttempts":2')),log74.map(l=>l.replace('"decision":"PASS"','"decision":"FAIL"')),log74.map(l=>l.replace('"resetSeconds":1','"resetSeconds":0')),log74.map(l=>l.replace('REST_LIMIT_UNKNOWN','REST_LIMIT')),log74.map(l=>l.replace('"calls":49','"calls":50')),
   log74.map(l=>l.replace('"remaining":1199','"remaining":69')), [...log74,'PRODUCTION_VERSION_RESET_NO_GO_REST_LIMIT_UNKNOWN']
 ])assert.throws(()=>v23Exec.verifyRetainResumeUploadLog(invalid.join('\n'),scope74,win74),/RETAIN_RESUME_LOG/);
 console.log('#74 exact acknowledged upload / bounded read stop, deployment forbidden on unknown or drift PASS');



 const miniPermitContext={publicMode:true,connected:true,operation:'v16_ordinary',parkingContinuity:true};
 assert.equal(v23Exec.miniappLinkPermitScope({...v23Scope,miniappLinkTransition:'enable'},miniPermitContext),'enable');
 assert.equal(v23Exec.miniappLinkPermitScope({...v23Scope,activeNumber:24,miniappLinkTransition:'retain'},miniPermitContext),'retain');
 assert.equal(v23Exec.miniappLinkPermitScope(v23Scope,miniPermitContext),undefined);
 for(const change of [{publicMode:false},{connected:false},{parkingContinuity:false},{operation:'v16_recover'},{resumeApprovalId:999}])
  assert.throws(()=>v23Exec.miniappLinkPermitScope({...v23Scope,miniappLinkTransition:'enable'},{...miniPermitContext,...change}),/MINIAPP_LINK_PERMIT_SCOPE/);
 for(const change of [{activeNumber:22},{activeNumber:24},{miniappLinkTransition:'false'},{miniappLinkTransition:'retain'}])
  assert.throws(()=>v23Exec.miniappLinkPermitScope({...v23Scope,miniappLinkTransition:'enable',...change},miniPermitContext),/MINIAPP_LINK_PERMIT_SCOPE/);



 const lockSource={runId:301,jobId:302,revision:retainRevision,activationAt:boundary1121,
  priorVersionHash:args19.pins.activeVersionHash,priorDeploymentHash:args19.pins.activeDeploymentHash,
  createdVersionHash:lockActivated.versionHash,deploymentHash:lockActivated.deploymentHash,
  packageDigest:retainPack.digest,assetDigest:retainPack.pdf.digest,startedAt:retainStart,
  uploadIntentAt:retainStart,deployIntentAt:retainCreatedAt,endedAt:retainDeployAt};
 // Rebuild these pins with the exact adapter that executeV14MatchRollback uses;
 // directly supplying preflight pins would miss dropped permit fields.
 const runtimePinMapper=require('../scripts/app-native-production-normal-execution.cjs').v14MatchRuntimePins;
 const w19={...args19.pins,priorRevision:args19.pins.sourceRevision,priorVersionHash:args19.pins.activeVersionHash,
  priorDeploymentHash:args19.pins.activeDeploymentHash,priorPackageDigest:args19.pins.packageDigest};
 const runtimePins19=runtimePinMapper(w19,args19.pins.targetHash);
 assert.equal(runtimePins19.participationLockSchemaDigest,lockPlan.afterDigest);
 const reconstruct=pins=>pub.prepareOffline1121RetainRollbackFromObservation({input:args19.input,workerId:args19.workerId,pack:retainPack,
  pins,activationAt:boundary1121,observation:lockAfter,priorVersion:p19,priorActiveVersion:p19,source:lockSource});
 const priorPermit={...w19};delete priorPermit.participationLockSchemaDigest;
 assert.throws(()=>reconstruct(runtimePinMapper(priorPermit,args19.pins.targetHash)),/CATALOG/);
 const lockRestore=reconstruct(runtimePins19);
 assert.equal(pub.verifyOffline1121RetainActivation({plan:lockRestore.plan,observation:lockRolled,notBefore:retainDeployAt}).activeVersion,19);
 console.log('#1154 verified catalog: eligible V19 to V20 transition and in-memory V19 rollback retain the new column PASS');
 const retainActivation=pub.prepareOffline1121RetainActivation({candidate:retainUpload,observation:retainCreated});
 const retainObserved=pub.verifyOffline1121RetainActivation({plan:retainActivation,observation:retainAfter,notBefore:retainCreatedAt});
 assert.equal(retainObserved.activeVersion,23);
 const retainRolled={...retainBefore,versions:retainCreated.versions,deployments:deps([di(22,retainDeployAt+1000,783),...retainHistory]),now:retainDeployAt+1000};
 assert.equal(pub.verifyOffline1121RetainActivation({plan:retainObserved.rollbackPlan,observation:retainRolled,notBefore:retainDeployAt}).activeVersion,22);
 const retainSource={runId:201,jobId:202,revision:retainRevision,activationAt:boundary1121,priorVersionHash:retainPins.activeVersionHash,priorDeploymentHash:retainPins.activeDeploymentHash,createdVersionHash:retainObserved.versionHash,deploymentHash:retainObserved.deploymentHash,packageDigest:retainPack.digest,assetDigest:retainPack.pdf.digest,startedAt:retainStart,uploadIntentAt:retainStart,deployIntentAt:retainCreatedAt,endedAt:retainDeployAt};
 const restored=pub.prepareOffline1121RetainRollbackFromObservation({...retainArgs,observation:retainAfter,priorVersion:retainPrior,priorActiveVersion:retainPrior,source:retainSource});
 assert.equal(restored.newApprovalRequired,true);assert.equal(restored.remoteAuthorized,false);
 assert.equal(pub.verifyOffline1121RetainActivation({plan:restored.plan,observation:retainRolled,notBefore:retainDeployAt}).activeVersion,22);
 assert.throws(()=>pub.prepareOffline1121RetainRollbackFromObservation({...retainArgs,observation:retainAfter,priorVersion:retainPrior,priorActiveVersion:retainPrior,source:{...retainSource,deploymentHash:'0'.repeat(64)}}));
 const {createOffline1121RetainUpdateSequence}=require('../scripts/app-native-production-normal-execution.cjs');
 for(const scenario of ['success','deny-upload','deny-deploy','quota-denied','unknown-upload','unknown-deploy','binding-drift']){
  let tick=retainStart;const writes=[],permits=[],reports=[];
  const authorize=async()=>true;authorize.assertLocal=()=>true;
  const measure=async()=>{const observedAt=new Date(tick).toISOString(),day=observedAt.slice(0,10);return {d1:{observedAt,day,rowsRead:scenario==='quota-denied'?5000000:200,rowsWritten:10,withinReserve:scenario!=='quota-denied'},worker:{observedAt,day,requests:10,withinReserve:true}}};
  const run=createOffline1121RetainUpdateSequence({...retainArgs,authorize,measure,clock:()=>tick,report:(phase,data)=>reports.push({phase,data}),
   authorizeEntryMutation:async(phase,w)=>{permits.push(phase);assert.equal(w.packageDigest,retainPack.digest);assert.equal(w.activationAt,boundary1121);return !(scenario==='deny-upload'&&phase==='UPLOAD'||scenario==='deny-deploy'&&phase==='DEPLOY')},
   readBefore:async()=>retainBefore,readCreated:async()=>scenario==='binding-drift'?{...retainCreated,createdBindings:retainOld}:retainCreated,readAfter:async()=>retainAfter,
   request:async(url,o,kind)=>{assert.equal(o.method,'POST');if(kind==='PUBLIC_UPLOAD'){writes.push('UPLOAD');assert.deepEqual(JSON.parse(await o.body.get('metadata').text()),retainMeta);tick=retainCreatedAt;if(scenario==='unknown-upload')throw Error('UNKNOWN');return Response.json({success:true,errors:[],result:{id:vId(23),number:23}});}
    assert.equal(kind,'PUBLIC_DEPLOY');writes.push('DEPLOY');assert.deepEqual(JSON.parse(o.body),{strategy:'percentage',versions:[{version_id:vId(23),percentage:100}]});tick=retainDeployAt;if(scenario==='unknown-deploy')throw Error('UNKNOWN');return Response.json({success:true,errors:[],result:{id:retainHistory[0].id}});},
   publicGet:async(url)=>url.endsWith('/health')?Response.json({ok:true,service:'production-normal-candidate',setupEnabled:false,d1:true,businessEnabled:true,scheduleEnabled:true,longSessionEnabled:true,developerEnabled:true,developerPinEnabled:true,developerMasterEnabled:true,lastAccessEnabled:true}):Response.json({ok:false,error:'unauthorized'},{status:401}),
   fresh:async()=>({name:'fixture',remaining:100,seconds:60,at:tick}),reserve:()=>true});
  if(scenario==='success'){const v=await run();assert.equal(v.state,'entry-1121-retain-update-offline-verified');assert.equal(v.versionBindingAdditions,0);assert.equal(v.configurationWrites,0);assert.equal(v.rowsWritten,0);assert.deepEqual(permits,['UPLOAD','DEPLOY']);}
  else await assert.rejects(run);
  assert.deepEqual(writes,['deny-upload','quota-denied'].includes(scenario)?[]:['deny-deploy','unknown-upload','binding-drift'].includes(scenario)?['UPLOAD']:['UPLOAD','DEPLOY']);
  if(scenario!=='success'&&writes.length)assert.ok(reports.some(x=>x.phase==='PUBLIC_STOP_NO_RETRY'&&x.data.retryAllowed===false));
  await assert.rejects(run,/REPEAT_NO_RETRY/);
 }
 console.log('PRODUCTION_V16_ORDINARY_RETAIN_OFFLINE: exact V16+ binding preservation, post-boundary update, rollback reconstruction, quota and no-retry PASS');
 // ACKed candidate from a previous terminal run: no new upload, even hours later.
 const resumeAt=retainCreatedAt+3600000,resumeDeployedAt=resumeAt+2000;
 const resumeWitness={revision:retainRevision,activationAt:boundary1121,sourceVersionHash:retainPins.activeVersionHash,sourceDeploymentHash:retainPins.activeDeploymentHash,packageDigest:retainPack.digest,assetDigest:retainPack.pdf.digest,bytes:retainPack.bytes,createdVersionHash:retainObserved.versionHash,uploadIntentAt:retainStart,endedAt:retainCreatedAt+1000};
 const resumeBefore={...retainCreated,now:resumeAt};
 const resumeArgs={...retainArgs,observation:resumeBefore,witness:resumeWitness};
 const resumePlan=pub.prepareOffline1121RetainResume(resumeArgs);
 assert.equal(resumePlan.path,'workers/scripts/zenryoku-smash-app-prd/deployments');assert.equal(resumePlan.form,undefined);
 const resumeHistory=[di(23,resumeDeployedAt,784),...laterHistory],resumeAfter={...retainAfter,deployments:deps(resumeHistory),now:resumeDeployedAt};
 const resumed=pub.verifyOffline1121RetainActivation({plan:resumePlan,observation:resumeAfter,notBefore:resumeAt});
 assert.equal(resumed.activeVersion,23);assert.equal(resumed.versionHash,resumeWitness.createdVersionHash);
 for(const patch of [{created:{...retainVersion,created_on:new Date(retainStart-1000).toISOString()}},{created:{...retainVersion,annotations:{'workers/tag':'wrong'}}},{createdBindings:retainOld},{versions:vi([24,23,...retainBefore.versions.result.map(v=>v.number)])},{deployments:resumeAfter.deployments},{settings:{bindings:laterBindings}},{schedules:entryAfter.schedules},{schema:publicBefore.schema}]){
  assert.throws(()=>pub.prepareOffline1121RetainResume({...resumeArgs,observation:{...resumeBefore,...patch}}));
 }
 for(const patch of [{createdVersionHash:'0'.repeat(64)},{packageDigest:'0'.repeat(64)},{bytes:1},{endedAt:retainStart},{activationAt:'2030-01-02T15:00:00.000Z'}])assert.throws(()=>pub.prepareOffline1121RetainResume({...resumeArgs,witness:{...resumeWitness,...patch}}));
 const resumeSource={...retainSource,startedAt:resumeAt,uploadIntentAt:retainStart,deployIntentAt:resumeAt,endedAt:resumeDeployedAt,deploymentHash:resumed.deploymentHash};
 const resumedRollback=pub.prepareOffline1121RetainRollbackFromObservation({...retainArgs,observation:resumeAfter,priorVersion:retainPrior,priorActiveVersion:retainPrior,source:resumeSource,resumeWitness});
 const resumeRolled={...retainRolled,deployments:deps([di(22,resumeDeployedAt+1000,785),...resumeHistory]),now:resumeDeployedAt+1000};
 assert.equal(pub.verifyOffline1121RetainActivation({plan:resumedRollback.plan,observation:resumeRolled,notBefore:resumeDeployedAt}).activeVersion,22);
 assert.throws(()=>pub.prepareOffline1121RetainRollbackFromObservation({...retainArgs,observation:resumeAfter,priorVersion:retainPrior,priorActiveVersion:retainPrior,source:resumeSource}));
 const {createOffline1121RetainResumeSequence}=require('../scripts/app-native-production-normal-execution.cjs');
 for(const scenario of ['success','deny-deploy','quota-denied','unknown-deploy','binding-drift','history-drift','rest-reset-zero']){
  let tick=resumeAt;const writes=[],permits=[],reports=[];
  const authorize=async()=>true;authorize.assertLocal=()=>true;
  const measure=async()=>{const observedAt=new Date(tick).toISOString(),day=observedAt.slice(0,10);return {d1:{observedAt,day,rowsRead:scenario==='quota-denied'?5000000:200,rowsWritten:10,withinReserve:scenario!=='quota-denied'},worker:{observedAt,day,requests:10,withinReserve:true}}};
  const run=createOffline1121RetainResumeSequence({...retainArgs,retainResume:resumeWitness,authorize,measure,clock:()=>tick,report:(phase,data)=>reports.push({phase,data}),
   authorizeEntryMutation:async(phase,w)=>{permits.push(phase);assert.equal(phase,'DEPLOY');assert.equal(w.createdVersionHash,resumeWitness.createdVersionHash);return scenario!=='deny-deploy';},
   readBefore:async()=>scenario==='binding-drift'?{...resumeBefore,createdBindings:retainOld}:scenario==='history-drift'?{...resumeBefore,deployments:resumeAfter.deployments}:resumeBefore,
   readCreated:async()=>assert.fail('upload readback forbidden'),readAfter:async()=>resumeAfter,
   request:async(url,o,kind)=>{assert.equal(kind,'PUBLIC_DEPLOY');assert.equal(o.method,'POST');assert.equal(o.body,resumePlan.body);writes.push('DEPLOY');tick=resumeDeployedAt;
    if(scenario==='unknown-deploy')throw Error('UNKNOWN');
    return Response.json({success:true,errors:[],result:{id:resumeHistory[0].id}},{headers:scenario==='rest-reset-zero'?{'ratelimit':'"svc";r=179999;t=0','ratelimit-policy':'"svc";q=180000;w=300'}:{}});},
   publicGet:async(url)=>url.endsWith('/health')?Response.json({ok:true,service:'production-normal-candidate',setupEnabled:false,d1:true,businessEnabled:true,scheduleEnabled:true,longSessionEnabled:true,developerEnabled:true,developerPinEnabled:true,developerMasterEnabled:true,lastAccessEnabled:true}):Response.json({ok:false,error:'unauthorized'},{status:401}),
   fresh:async()=>({name:'fixture',remaining:100,seconds:60,at:tick}),reserve:()=>true});
  if(scenario==='success'){const v=await run();assert.equal(v.state,'entry-1121-retain-resume-offline-verified');assert.equal(v.versionUploads,0);assert.equal(v.deploymentPosts,1);assert.equal(v.configurationWrites,0);assert.equal(v.rowsWritten,0);assert.deepEqual(permits,['DEPLOY']);}else await assert.rejects(run);
  assert.deepEqual(writes,['success','unknown-deploy','rest-reset-zero'].includes(scenario)?['DEPLOY']:[]);
  if(scenario!=='success'&&writes.length)assert.ok(reports.some(x=>x.phase==='PUBLIC_STOP_NO_RETRY'&&x.data.retryAllowed===false));
  await assert.rejects(run,/REPEAT_NO_RETRY/);
 }
 console.log('PRODUCTION_V16_ORDINARY_RESUME: retained immutable candidate, delayed activation, separate rollback, exact single deploy and no retry PASS');


 // Same two-mutation bounded executor, with entirely fake I/O, no credentialed CLI path.
 const {createOffline1121UpdateSequence}=require('../scripts/app-native-production-normal-execution.cjs');
 for(const scenario of ['success','deny-upload','deny-deploy','unknown-upload','unknown-deploy','cron-drift','quota-denied','reserve-denied','deadline']){
  let tick=cronAfter.now;const writes=[],permits=[],reports=[];
  const isDeadline=scenario==='deadline',boundary=isDeadline?'2026-12-05T15:00:00.000Z':boundary1121;
  const selectedPack=isDeadline?{...pack1121,activationAt:boundary}:pack1121;
  const selectedArgs={...args1121,pack:selectedPack,activationAt:boundary};
  const start1121=isDeadline?Date.parse(boundary)-90000:cronAfter.now;
  tick=start1121;
  const before1121={...cronAfter,now:start1121};
  const testUpload=pub.prepareOffline1121Upload({...selectedArgs,before:before1121}),testMeta=JSON.parse(await testUpload.form.get('metadata').text());
  const selectedBindings=[...laterBindings,...Object.entries(tools1121.proposedBindings(boundary)).map(([name,text])=>({name,type:'plain_text',text}))].sort((a,b)=>a.name.localeCompare(b.name));
  const createdAt1121=isDeadline?start1121+1000:laterCreatedAt,deployAt1121=isDeadline?start1121+2000:laterDeployAt;
  const selectedVersion={...version1121,created_on:new Date(createdAt1121).toISOString(),annotations:{'workers/tag':testUpload.tag},resources:{bindings:selectedBindings}};
  const selectedCreated={...created1121,now:createdAt1121,created:selectedVersion,createdBindings:selectedBindings};
  const selectedAfter={...after1121,now:deployAt1121,created:selectedVersion,createdBindings:selectedBindings,version:selectedVersion,activeVersion:selectedVersion,bindings:selectedBindings,settings:{bindings:selectedBindings},deployments:deps([di(22,deployAt1121,780),...entryHistory])};
  const authorize=async()=>true;authorize.assertLocal=()=>true;
  const measure=async()=>{const observedAt=new Date(tick).toISOString(),day=observedAt.slice(0,10);return {d1:{observedAt,day,rowsRead:scenario==='quota-denied'?5000000:200,rowsWritten:10,withinReserve:scenario!=='quota-denied'},worker:{observedAt,day,requests:10,withinReserve:true}};};
  const run=createOffline1121UpdateSequence({...selectedArgs,authorize,measure,clock:()=>tick,report:(phase,data)=>reports.push({phase,data}),
   authorizeEntryMutation:async(phase,w)=>{permits.push(phase);assert.equal(w.packageDigest,selectedPack.digest);assert.equal(w.revision,laterRevision);assert.equal(w.activationAt,boundary);return !(scenario==='deny-upload'&&phase==='UPLOAD'||scenario==='deny-deploy'&&phase==='DEPLOY')},
   readBefore:async()=>before1121,readCreated:async()=>scenario==='cron-drift'?{...selectedCreated,schedules:entryAfter.schedules}:selectedCreated,readAfter:async()=>selectedAfter,
   request:async(url,o,kind)=>{assert.equal(o.method,'POST');assert.equal(o.redirect,'manual');if(kind==='PUBLIC_UPLOAD'){assert.ok(url.endsWith('/versions?bindings_inherit=strict'));writes.push('UPLOAD');assert.deepEqual(JSON.parse(await o.body.get('metadata').text()),testMeta);tick=createdAt1121;if(scenario==='unknown-upload')throw Error('UNKNOWN');return Response.json({success:true,errors:[],result:{id:vId(22),number:22}});}
    assert.equal(kind,'PUBLIC_DEPLOY');assert.ok(url.endsWith('/deployments'));writes.push('DEPLOY');assert.deepEqual(JSON.parse(o.body),{strategy:'percentage',versions:[{version_id:vId(22),percentage:100}]});tick=deployAt1121;if(scenario==='unknown-deploy')throw Error('UNKNOWN');return Response.json({success:true,errors:[],result:{id:laterHistory[0].id}});},
   publicGet:async(url,o)=>{assert.equal(o.method,'GET');return url.endsWith('/health')?Response.json({ok:true,service:'production-normal-candidate',setupEnabled:false,d1:true,businessEnabled:true,scheduleEnabled:true,longSessionEnabled:true,developerEnabled:true,developerPinEnabled:true,developerMasterEnabled:true,lastAccessEnabled:true}):Response.json({ok:false,error:'unauthorized'},{status:401});},
   fresh:async()=>{if(isDeadline&&permits.includes('DEPLOY'))tick=Date.parse(boundary)-59000;return {name:'fixture',remaining:100,seconds:60,at:tick}},reserve:()=>scenario!=='reserve-denied'});
  if(scenario==='success'){const v=await run();assert.equal(v.state,'entry-1121-update-offline-verified');assert.equal(v.configurationWrites,0);assert.equal(v.versionBindingAdditions,4);assert.equal(v.rowsWritten,0);assert.equal(v.remoteAuthorized,false);assert.deepEqual(permits,['UPLOAD','DEPLOY']);}
  else if(isDeadline)await assert.rejects(run,/ENTRY_1121_MUTATION_BOUNDARY/);
  else await assert.rejects(run);
  assert.deepEqual(writes,['deny-upload','quota-denied','reserve-denied'].includes(scenario)?[]:['deny-deploy','cron-drift','unknown-upload','deadline'].includes(scenario)?['UPLOAD']:['UPLOAD','DEPLOY'],scenario);
  if(scenario!=='success'&&writes.length)assert.ok(reports.some(x=>x.phase==='PUBLIC_STOP_NO_RETRY'&&x.data.retryAllowed===false));
  await assert.rejects(run,/REPEAT_NO_RETRY/);
 }
 console.log('PRODUCTION_1121_OFFLINE_EXECUTION: shared strict quota and REST, per-phase authority, deadline, no resend and two bounded mock mutations PASS');
 // Run the same bounded sequence with mocked quota/transport, never live.
 const {createOfflineEntryOrdinaryUpdateSequence}=require('../scripts/app-native-production-normal-execution.cjs');
 for(const scenario of ['success','deny-upload','deny-deploy','unknown-deploy','cron-drift']){
  let tick=cronAfter.now;const writes=[],permits=[];
  const authorize=async()=>true;authorize.assertLocal=()=>true;
  const measure=async()=>{const observedAt=new Date(tick).toISOString(),day=observedAt.slice(0,10);return {d1:{observedAt,day,rowsRead:200,rowsWritten:10,withinReserve:true},worker:{observedAt,day,requests:10,withinReserve:true}}};
  const run=createOfflineEntryOrdinaryUpdateSequence({...laterArgs,authorize,measure,clock:()=>tick,
   authorizeEntryMutation:async(phase,w)=>{permits.push(phase);assert.equal(w.packageDigest,laterPack.digest);assert.equal(w.revision,laterRevision);return !(scenario==='deny-upload'&&phase==='UPLOAD'||scenario==='deny-deploy'&&phase==='DEPLOY')},
   readBefore:async()=>cronAfter,readCreated:async()=>scenario==='cron-drift'?{...laterCreated,schedules:entryAfter.schedules}:laterCreated,readAfter:async()=>laterAfter,
   request:async(url,o,kind)=>{assert.equal(o.method,'POST');assert.equal(o.redirect,'manual');if(kind==='PUBLIC_UPLOAD'){assert.ok(url.endsWith('/versions?bindings_inherit=strict'));writes.push('UPLOAD');assert.deepEqual(JSON.parse(await o.body.get('metadata').text()),laterMeta);tick=laterCreatedAt;return Response.json({success:true,errors:[],result:{id:vId(22),number:22}});}
    assert.equal(kind,'PUBLIC_DEPLOY');assert.ok(url.endsWith('/deployments'));writes.push('DEPLOY');assert.deepEqual(JSON.parse(o.body),{strategy:'percentage',versions:[{version_id:vId(22),percentage:100}]});tick=laterDeployAt;if(scenario==='unknown-deploy')throw Error('UNKNOWN');return Response.json({success:true,errors:[],result:{id:laterHistory[0].id}});},
   publicGet:async(url,o)=>{assert.equal(o.method,'GET');return url.endsWith('/health')?Response.json({ok:true,service:'production-normal-candidate',setupEnabled:false,d1:true,businessEnabled:true,scheduleEnabled:true,longSessionEnabled:true,developerEnabled:true,developerPinEnabled:true,developerMasterEnabled:true,lastAccessEnabled:true}):Response.json({ok:false,error:'unauthorized'},{status:401});},
   fresh:async()=>({name:'fixture',remaining:100,seconds:60,at:tick}),reserve:()=>true});
  if(scenario==='success'){const v=await run();assert.equal(v.state,'entry-ordinary-code-update-offline-verified');assert.equal(v.configurationWrites,0);assert.equal(v.rowsWritten,0);assert.equal(v.remoteAuthorized,false);assert.equal(v.activationEvidence,undefined);assert.deepEqual(permits,['UPLOAD','DEPLOY']);}else await assert.rejects(run);
  assert.deepEqual(writes,scenario==='deny-upload'?[]:['deny-deploy','cron-drift'].includes(scenario)?['UPLOAD']:['UPLOAD','DEPLOY'],scenario);
  await assert.rejects(run,/REPEAT_NO_RETRY/);
 }
 await require('./fixture-production-v14-match-preparation.cjs')({...laterArgs,created:laterCreated,after:laterAfter,rolled:laterRolled,vi,di,deps});
 await require('./fixture-production-v14-match-preparation.cjs').retainAuthorizationRegression();
 require('./check-production-v14-match-workflow.cjs');
 console.log('PRODUCTION_ENTRY_ORDINARY_UPDATE_OFFLINE: shared bounded code-only update, exact retained entry module/schema/Cron, rollback, distinct mode, no configuration/DB writes PASS');

 for(const patch of [{schedules:entryAfter.schedules},{schedules:[...cronAfter.schedules,{cron:'* * * * *'}]},{schema:publicBefore.schema},{version:publicBefore.version},{deployments:entryBefore.deployments}])assert.throws(()=>pub.verifyOfflineEntryCronTransition({plan:cronEnable,observation:{...cronAfter,...patch}}));
 assert.throws(()=>pub.prepareOfflineEntryCronTransition({activation:entryObserved,observation:cronAfter,operation:'enable'}));
 assert.throws(()=>pub.prepareOfflineEntryCronTransition({activation:entryObserved,observation:entryAfter,operation:'restore'}));
 assert.throws(()=>pub.prepareOfflineEntryCronTransition({activation:{...entryObserved},observation:entryAfter,operation:'enable'}));
 const cronRestore=pub.prepareOfflineEntryCronTransition({activation:entryObserved,observation:cronAfter,operation:'restore'});
 assert.deepEqual(JSON.parse(cronRestore.body),[{cron:'0 15 * * *'},{cron:'0-9 3 * * *'}]);
 const cronRestored=pub.verifyOfflineEntryCronTransition({plan:cronRestore,observation:{...entryAfter,now:entryAt+200}});
 assert.equal(cronRestored.state,'entry-cron-restored');assert.equal(cronRestored.cronCount,2);
 console.log('PRODUCTION_ENTRY_CRON_OFFLINE: pinned active version, exact 2-to-3-to-2 schedules, no other setting/DB change, readback and drift rejection PASS');

 const rolledAt=entryAt+1000,entryRolled={...entryPrepared,versions:entryCreated.versions,deployments:deps([di(20,rolledAt,779),...entryHistory]),now:rolledAt};
 for(const patch of [{schema:publicBefore.schema},{schedules:[...publicBefore.schedules,{cron:'*/5 * * * *'}]},{version:entryNew}])assert.throws(()=>pub.verifyOfflineEntryReleaseActivation({plan:entryObserved.rollbackPlan,observation:{...entryRolled,...patch},notBefore:entryAt}));
 const rolled=pub.verifyOfflineEntryReleaseActivation({plan:entryObserved.rollbackPlan,observation:entryRolled,notBefore:entryAt});
 assert.equal(rolled.state,'entry-code-rollback-observed');assert.equal(rolled.activeVersion,20);assert.equal(rolled.schemaPreserved,true);assert.equal(rolled.menuReconciliationRequired,true);assert.equal(rolled.rollbackPlan,undefined);
 console.log('PRODUCTION_ENTRY_VERSION_OFFLINE: exact prepared schema, inherited secrets, distinct module upload/readback, activation and code-only rollback, old Cron and menu reconciliation required PASS');
 {
  const witness={revision:entryArgs.input.revision,packageDigest:entryPack.digest,assetDigest:entryPack.pdf.digest,priorVersionHash:entryPins.activeVersionHash,priorDeploymentHash:entryPins.activeDeploymentHash,uploadIntentAt:deployedAt,uploadAckHash:null,deployIntentAt:null,deployAckHash:null,cronIntentAt:null};
  const observe=(observation,w={})=>pub.observeOfflineEntryRecovery({...entryArgs,observation,witness:{...witness,...w}});
  const withPrior=x=>({...x,priorVersion:entryPrepared.version,priorBindings:entryPrepared.bindings,candidateVersion:entryNew,candidateBindings:nextEntryBindings});
  const uploaded={uploadAckHash:require('../scripts/app-native-production-version-reset.cjs').versionHash(entryNew.id)},deployed={...uploaded,deployIntentAt:entryCreated.now,deployAckHash:require('../scripts/app-native-production-initialization-package.cjs').deploymentCommitment(entryHistory[0].id)},scheduled={...deployed,cronIntentAt:entryAt};
  for(const [x,w,state,cronCount] of [
   [entryPrepared,{},'no-candidate-observed',2],
   [entryCreated,{},'candidate-observed-not-active',2],
   [entryCreated,uploaded,'candidate-observed-not-active',2],
   [entryCreated,{...uploaded,deployIntentAt:entryCreated.now},'candidate-observed-not-active',2],
   [withPrior(entryAfter),{...deployed,deployAckHash:null},'entry-code-observed-old-cron',2],
   [withPrior(entryAfter),scheduled,'entry-code-observed-old-cron',2],
   [withPrior(cronAfter),scheduled,'entry-code-and-cron-observed',3]
  ]){
   const v=observe(x,w);assert.equal(v.state,state);assert.equal(v.cronCount,cronCount);assert.equal(v.schemaPreserved,true);assert.equal(v.newApprovalRequired,true);assert.equal(v.sourceIntentVerified,false);assert.equal(v.providerQuiescenceVerified,false);assert.equal(v.healthVerified,false);assert.equal(v.retryAllowed,false);assert.equal(v.remoteAuthorized,false);assert.ok(!['method','path','form','body','rollbackPlan'].some(k=>Object.hasOwn(v,k)));
  }
  for(const [x,w] of [
   [entryPrepared,uploaded],
   [entryCreated,{...uploaded,uploadAckHash:'0'.repeat(64)}],
   [entryCreated,{uploadIntentAt:entryCreated.now}],
   [{...entryCreated,createdBindings:entryPrepared.bindings},uploaded],
   [{...entryCreated,created:{...entryNew,modules:[]}},uploaded],
   [entryAfter,deployed],
   [withPrior(entryAfter),uploaded],
   [withPrior(entryAfter),{...deployed,deployAckHash:'0'.repeat(64)}],
   [withPrior(cronAfter),deployed],
   [withPrior({...cronAfter,schedules:[...cronAfter.schedules,{cron:'* * * * *'}]}),scheduled],
   [withPrior({...entryAfter,schema:publicBefore.schema}),deployed],
   [withPrior({...entryAfter,deployments:deps([entryHistory[0],...existingHistory.slice(1)])}),deployed],
   [withPrior(entryRolled),scheduled],
   [entryCreated,{packageDigest:'0'.repeat(64)}],
   [entryCreated,{revision:'0'.repeat(40)}]
  ])assert.throws(()=>observe(x,w));
  console.log('PRODUCTION_ENTRY_PARTIAL_RECOVERY_OFFLINE: independent observation across runs, old/created/deployed/cron state, exact code/history/DB, no retry or authority PASS');
  // #57 ACK-only resume: no form/upload and no mutation authority.
  const resumeWitness={...witness,...uploaded,historicalOwnerRecordsVerified:true,sourceIntentVerified:true,sourceJobVerified:true,sourceConclusion:'failure',sourceRunEndedAt:entryCreated.now,packageBytes:entryPack.bytes,sourceRunId:201,sourceJobId:202,sourceLogDigest:'1'.repeat(64),sourceOwnerRecordsDigest:'2'.repeat(64)};
  const resumeScope={operation:'activate-acknowledged-entry-version-only',sourceRevision:resumeWitness.revision,sourceRunId:201,sourceJobId:202,sourceLogDigest:resumeWitness.sourceLogDigest,sourceOwnerRecordsDigest:resumeWitness.sourceOwnerRecordsDigest,sourcePackageDigest:entryPack.digest,assetDigest:entryPack.pdf.digest,createdVersionHash:uploaded.uploadAckHash,priorVersionHash:entryPins.activeVersionHash,priorDeploymentHash:entryPins.activeDeploymentHash};
  const resumeArgs={...entryArgs,observation:entryCreated,witness:resumeWitness,scope:resumeScope};
  const resume=patch=>pub.prepareOfflineEntryResumeActivation({...resumeArgs,...patch});
  const resumePlan=resume({});
  assert.equal(resumePlan.method,'POST');assert.ok(resumePlan.path.endsWith('/deployments'));
  assert.deepEqual(JSON.parse(resumePlan.body),{strategy:'percentage',versions:[{version_id:vId(21),percentage:100}]});
  assert.equal(resumePlan.form,undefined);assert.equal(resumePlan.remoteAuthorized,false);
  const resumed=pub.verifyOfflineEntryReleaseActivation({plan:resumePlan,observation:entryAfter,notBefore:entryCreated.now});
  assert.equal(resumed.activeVersion,21);assert.equal(resumed.schemaPreserved,true);
  assert.equal(pub.verifyOfflineEntryCronTransition({plan:pub.prepareOfflineEntryCronTransition({activation:resumed,observation:entryAfter,operation:'enable'}),observation:cronAfter}).cronCount,3);
  for(const k of ['sourceLogDigest','sourceOwnerRecordsDigest','sourcePackageDigest','createdVersionHash','priorVersionHash','priorDeploymentHash','assetDigest'])assert.throws(()=>resume({scope:{...resumeScope,[k]:'0'.repeat(64)}}));
  for(const w of [{uploadAckHash:null},{deployIntentAt:entryCreated.now},{deployAckHash:deployed.deployAckHash},{cronIntentAt:entryAt},{sourceIntentVerified:false},{historicalOwnerRecordsVerified:false},{sourceJobVerified:false},{sourceConclusion:'success'},{sourceRunEndedAt:deployedAt},{packageBytes:entryPack.bytes+1}])assert.throws(()=>resume({witness:{...resumeWitness,...w}}));
  for(const x of [entryPrepared,withPrior(entryAfter),withPrior(cronAfter),{...entryCreated,createdBindings:entryPrepared.bindings},{...entryCreated,created:{...entryNew,modules:[]}},{...entryCreated,schema:publicBefore.schema}])assert.throws(()=>resume({observation:x}));
  console.log('PRODUCTION_ENTRY_ACK_RESUME_OFFLINE: exact historical ACK + current unactivated inventory -> deployment only -> existing activation/Cron checks PASS');
  // Across-run recovery uses a separately pinned historical source, not
  // the same-process release activation handle. Never expose a deployment
  // request until the old two schedules are actually observed.
  for(const cronCount of [2,3]){
   const x=withPrior(cronCount===3?cronAfter:entryAfter),w={...witness,...(cronCount===3?scheduled:deployed),historicalOwnerRecordsVerified:true,sourceIntentVerified:true,sourceJobVerified:true,sourceRunId:101,sourceJobId:102,sourceLogDigest:'1'.repeat(64),sourceOwnerRecordsDigest:'2'.repeat(64)};
   const scope={operation:'restore-v13-code-cron-only',sourceRevision:w.revision,sourceRunId:w.sourceRunId,sourceJobId:w.sourceJobId,sourceLogDigest:w.sourceLogDigest,sourceOwnerRecordsDigest:w.sourceOwnerRecordsDigest,sourcePackageDigest:entryPack.digest,assetDigest:entryPack.pdf.digest,priorVersionHash:entryPins.activeVersionHash,priorDeploymentHash:entryPins.activeDeploymentHash,activeVersionHash:uploaded.uploadAckHash,activeDeploymentHash:deployed.deployAckHash,cronCount,catalogDigest:'3'.repeat(64),rosterDigest:'4'.repeat(64),rosterCount:42};
   const args={...entryArgs,observation:x,witness:w,scope},prepare=patch=>pub.prepareOfflineEntryRecoveryTransition({...args,...patch});
   for(const k of ['sourceLogDigest','sourceOwnerRecordsDigest','sourcePackageDigest','activeVersionHash','activeDeploymentHash','priorVersionHash','assetDigest'])assert.throws(()=>prepare({scope:{...scope,[k]:'0'.repeat(64)}}));
   assert.throws(()=>prepare({witness:{...w,sourceIntentVerified:false}}));
   assert.throws(()=>prepare({scope:{...scope,cronCount:cronCount===2?3:2}}));
   const recovery=prepare({});
   assert.equal(recovery.remoteAuthorized,false);assert.equal(recovery.retryAllowed,false);assert.equal(recovery.rollbackPlan,undefined);
   if(cronCount===3){assert.equal(recovery.cronPlan.method,'PUT');assert.deepEqual(JSON.parse(recovery.cronPlan.body),[{cron:'0 15 * * *'},{cron:'0-9 3 * * *'}]);assert.throws(()=>pub.prepareOfflineEntryRecoveryRollback({recovery,observation:x}));}
   else assert.equal(recovery.cronPlan,null);
   const stopped=withPrior({...entryAfter,now:entryAt+200});
   assert.throws(()=>pub.prepareOfflineEntryRecoveryRollback({recovery,observation:{...stopped,deployments:entryCreated.deployments}}));
   const plan=pub.prepareOfflineEntryRecoveryRollback({recovery,observation:stopped});
   assert.deepEqual(JSON.parse(plan.body),{strategy:'percentage',versions:[{version_id:vId(20),percentage:100}]});
   assert.equal(plan.remoteAuthorized,false);assert.throws(()=>pub.prepareOfflineEntryRecoveryRollback({recovery,observation:stopped}));
   assert.throws(()=>pub.verifyOfflineEntryRecoveryRollback({recovery,plan,observation:{...entryRolled,schedules:cronAfter.schedules},notBefore:stopped.now}));
   const done=pub.verifyOfflineEntryRecoveryRollback({recovery,plan,observation:entryRolled,notBefore:stopped.now});
   assert.equal(done.activeVersion,20);assert.equal(done.schemaPreserved,true);assert.equal(done.oldCronVerified,true);assert.equal(done.providerQuiescenceVerified,false);assert.equal(done.menuReconciliationRequired,true);assert.equal(done.remoteAuthorized,false);
   assert.throws(()=>pub.verifyOfflineEntryRecoveryRollback({recovery,plan,observation:entryRolled,notBefore:stopped.now}));
   const {createOfflineEntryRecoverySequence}=require('../scripts/app-native-production-normal-execution.cjs');
   for(const scenario of ['success','deny-cron','deny-rollback','quota','unknown-cron','unknown-rollback','cron-readback','rollback-readback','bad-health']){
    if(cronCount===2&&['deny-cron','unknown-cron','cron-readback'].includes(scenario))continue;
    let tick=x.now;const writes=[],reports=[],permits=[];
    const authorize=async()=>true;authorize.assertLocal=()=>true;
    const measure=async()=>{const observedAt=new Date(tick).toISOString(),day=observedAt.slice(0,10);return {d1:{observedAt,day,rowsRead:200,rowsWritten:10,withinReserve:scenario!=='quota'},worker:{observedAt,day,requests:10,withinReserve:true}}};
    const run=createOfflineEntryRecoverySequence({...args,authorize,measure,clock:()=>tick,
     authorizeMutation:async(phase,p)=>{permits.push(phase);assert.equal(p.priorVersionHash,entryPins.activeVersionHash);return !(scenario==='deny-cron'&&phase==='CRON'||scenario==='deny-rollback'&&phase==='ROLLBACK')},
     readBefore:async()=>x,readCron:async()=>scenario==='cron-readback'?{...stopped,schedules:cronAfter.schedules}:stopped,readAfter:async()=>scenario==='rollback-readback'?{...entryRolled,schedules:cronAfter.schedules}:entryRolled,
     request:async(url,o,kind)=>{assert.equal(o.redirect,'manual');if(kind==='ENTRY_RECOVERY_CRON'){assert.equal(o.method,'PUT');assert.ok(url.endsWith('/schedules'));writes.push('CRON');tick=stopped.now;if(scenario==='unknown-cron')throw Error('UNKNOWN');return Response.json({success:true,errors:[],result:{schedules:JSON.parse(o.body)}});}
      assert.equal(kind,'ENTRY_RECOVERY_ROLLBACK');assert.equal(o.method,'POST');assert.ok(url.endsWith('/deployments'));writes.push('ROLLBACK');assert.deepEqual(JSON.parse(o.body),{strategy:'percentage',versions:[{version_id:vId(20),percentage:100}]});tick=entryRolled.now;if(scenario==='unknown-rollback')throw Error('UNKNOWN');return Response.json({success:true,errors:[],result:{id:entryRolled.deployments.result.deployments[0].id}});},
     publicGet:async(url,o)=>{assert.equal(o.method,'GET');return url.endsWith('/health')?Response.json({ok:true,service:'production-normal-candidate',setupEnabled:false,d1:true,businessEnabled:true,scheduleEnabled:true,longSessionEnabled:true,developerEnabled:true,developerPinEnabled:true,developerMasterEnabled:true,lastAccessEnabled:scenario!=='bad-health'}):Response.json({ok:false,error:'unauthorized'},{status:401});},
     fresh:async()=>({name:'fixture',remaining:100,seconds:60,at:tick}),reserve:()=>true,report:(n,v)=>reports.push({n,v})});
    if(scenario==='success'){const result=await run();assert.equal(result.state,'entry-code-cron-recovery-offline-verified');assert.equal(result.healthVerified,true);assert.equal(result.rowsWritten,0);assert.equal(result.versionUploads,0);assert.equal(result.menuReconciliationRequired,true);assert.equal(result.providerQuiescenceVerified,false);assert.equal(result.remoteAuthorized,false);}
    else await assert.rejects(run);
    const expected=scenario==='quota'||scenario==='deny-cron'?[]:cronCount===3?['deny-rollback','unknown-cron','cron-readback'].includes(scenario)?['CRON']:['CRON','ROLLBACK']:scenario==='deny-rollback'?[]:['ROLLBACK'];
    assert.deepEqual(writes,expected,scenario);const n=writes.length;await assert.rejects(run,/REPEAT_NO_RETRY/);assert.equal(writes.length,n);
    if(scenario!=='success'&&writes.length)assert.ok(reports.some(v=>v.n==='ENTRY_RECOVERY_STOP_NO_RETRY'));
   }

  }
  console.log('PRODUCTION_ENTRY_CROSS_RUN_ROLLBACK_OFFLINE: pinned historical source -> exact Cron readback -> old version rollback -> schema and menus pending PASS');

 }

 {
  const {createOfflineEntryPublicUpdateSequence,createPublicOrdinaryUpdateSequence}=require('../scripts/app-native-production-normal-execution.cjs');
  assert.throws(()=>createOfflineEntryPublicUpdateSequence({}),/ENTRY_SEQUENCE_SCOPE/);
  for(const scenario of ['success','deny-upload','deny-deploy','missing-quota','stale-rest','unknown-upload','unknown-deploy','readback-drift','schema-drift','health-fail']){
   let clockNow=deployedAt,tag=null;const writes=[],permits=[],reports=[];
   const authorize=async()=>true;authorize.assertLocal=()=>true;
   const measure=async()=>{const observedAt=new Date(clockNow).toISOString(),day=observedAt.slice(0,10);return {d1:{observedAt,day,rowsRead:200,rowsWritten:10,withinReserve:scenario!=='missing-quota'},worker:{observedAt,day,requests:10,withinReserve:true}}};
   const getCreated=()=>({...entryCreated,created:{...entryNew,annotations:{'workers/tag':tag}},now:clockNow});
   const getAfter=()=>{const v=getCreated().created;return {...entryAfter,version:v,activeVersion:v,created:v,now:clockNow}};
   const opts={input:entryArgs.input,workerId:entryArgs.workerId,pack:entryPack,pins:entryPins,authorize,measure,clock:()=>clockNow,
    authorizeEntryMutation:async(phase,w)=>{permits.push(phase);assert.equal(w.packageDigest,entryPack.digest);assert.equal(w.revision,newRevision);return !(scenario==='deny-upload'&&phase==='UPLOAD'||scenario==='deny-deploy'&&phase==='DEPLOY')},
    readBefore:async()=>scenario==='schema-drift'?publicBefore:entryPrepared,
    readCreated:async()=>scenario==='readback-drift'?{...getCreated(),createdBindings:newBindings}:getCreated(),
    readAfter:async()=>getAfter(),
    request:async(url,o,kind)=>{
     assert.equal(o.method,'POST');assert.equal(o.redirect,'manual');
     if(kind==='PUBLIC_UPLOAD'){assert.ok(url.endsWith('/versions?bindings_inherit=strict'));writes.push('UPLOAD');const meta=JSON.parse(await o.body.get('metadata').text());tag=meta.annotations['workers/tag'];assert.equal(meta.main_module,entryReleaseModuleName);clockNow=deployedAt+2000;if(scenario==='unknown-upload')throw Error('UNKNOWN');return Response.json({success:true,errors:[],result:{id:vId(21),number:21}});}
     assert.equal(kind,'PUBLIC_DEPLOY');assert.ok(url.endsWith('/deployments'));writes.push('DEPLOY');assert.deepEqual(JSON.parse(o.body),{strategy:'percentage',versions:[{version_id:vId(21),percentage:100}]});clockNow=entryAt;if(scenario==='unknown-deploy')throw Error('UNKNOWN');return Response.json({success:true,errors:[],result:{id:entryHistory[0].id}});
    },
    publicGet:async(url,o)=>{assert.equal(o.method,'GET');return url.endsWith('/health')?Response.json({ok:true,service:'production-normal-candidate',setupEnabled:false,d1:true,businessEnabled:true,scheduleEnabled:true,longSessionEnabled:true,developerEnabled:true,developerPinEnabled:true,developerMasterEnabled:true,lastAccessEnabled:!(scenario==='health-fail'&&writes.length===2)}):Response.json({ok:false,error:'unauthorized'},{status:401});},
    fresh:async()=>({name:'fixture',remaining:100,seconds:60,at:clockNow-(scenario==='stale-rest'?1000:0)}),reserve:()=>true,report:(name,data)=>reports.push({name,data})};
   const run=createOfflineEntryPublicUpdateSequence(opts);
   if(scenario==='success'){const result=await run();assert.equal(result.state,'entry-code-update-offline-verified');assert.equal(result.healthVerified,true);assert.equal(result.remoteAuthorized,false);assert.equal(result.activationEvidence.state,'entry-code-deployment-observed');}
   else await assert.rejects(run);
   const expected=['deny-upload','missing-quota','stale-rest','schema-drift'].includes(scenario)?[]:['deny-deploy','unknown-upload','readback-drift'].includes(scenario)?['UPLOAD']:['UPLOAD','DEPLOY'];
   assert.deepEqual(writes,expected,scenario);
   const count=writes.length;await assert.rejects(run,/REPEAT_NO_RETRY/);assert.equal(writes.length,count);
   if(scenario==='success'){assert.deepEqual(permits,['UPLOAD','DEPLOY']);clockNow=deployedAt;const beforeWrites=writes.length;await assert.rejects(createPublicOrdinaryUpdateSequence({...opts,request:async()=>{throw Error('OLD_EXECUTOR_MUST_NOT_WRITE')}}),/PACKAGE/);assert.equal(writes.length,beforeWrites);}
  }
  console.log('PRODUCTION_ENTRY_SEQUENCE_OFFLINE: shared existing execution, separate mutation grants, measured quota/REST, exact readback, health, no retry PASS');
 }


 }

 assert.throws(()=>pub.preparePublicOrdinaryUpdate({...publicArgs,before:{...publicBefore,schema:friendshipSchema}}));
 const publicCandidate=pub.preparePublicOrdinaryUpdate(publicArgs),publicMeta=JSON.parse(await publicCandidate.form.get('metadata').text());
 const publicBindings=newBindings.map(b=>b.name==='ZS_APP_PRODUCTION_REVISION'?{...b,text:newRevision}:b);
 assert.equal(publicMeta.keep_assets,true);assert.equal(publicCandidate.remoteAuthorized,false);assert.equal(publicCandidate.deploymentAllowed,false);
 assert.equal(publicMeta.bindings.filter(b=>b.type==='inherit').length,7);
 assert.deepEqual(publicMeta.bindings.filter(b=>b.type!=='inherit').sort((a,b)=>a.name.localeCompare(b.name)),publicBindings.filter(b=>b.type!=='secret_text').sort((a,b)=>a.name.localeCompare(b.name)));
 assert.equal(await publicCandidate.form.get(initialReleaseModuleName).text(),apacCode);
 const publicNew={...apacVersion,annotations:{'workers/tag':publicCandidate.tag},resources:{bindings:publicBindings}};
 const publicCreated={...publicBefore,created:publicNew,createdBindings:publicBindings,versions:apacReadback.versions,now:deployedAt+2000};
 assert.equal(pub.verifyPublicOrdinaryCreated({candidate:publicCandidate,observation:publicCreated}).createdVersion,21);
 assert.equal(pub.verifyPublicOrdinaryCreated({candidate:publicCandidate,observation:{...publicCreated,settings:{bindings:publicBindings}}}).activeVersion,20);
 const publicPlan=pub.preparePublicOrdinaryActivation({candidate:publicCandidate,observation:publicCreated});
 assert.deepEqual(JSON.parse(publicPlan.body),{strategy:'percentage',versions:[{version_id:vId(21),percentage:100}]});
 const publicAt=deployedAt+3000,publicHistory=[di(21,publicAt,778),...existingHistory],publicAfter={...publicCreated,version:publicNew,activeVersion:publicNew,bindings:publicBindings,settings:{bindings:publicBindings},deployments:deps(publicHistory),now:publicAt};
 const publicResult=pub.verifyPublicOrdinaryActivation({plan:publicPlan,observation:publicAfter,notBefore:publicCreated.now});
 assert.equal(publicResult.activeVersion,21);assert.equal(publicResult.surfaceConfigurationVerified,true);assert.equal(publicResult.healthVerified,false);assert.equal(publicResult.remoteAuthorized,false);
 const rollbackPublicAt=publicAt+1000,rollbackPublic={...publicBefore,versions:publicCreated.versions,deployments:deps([di(20,rollbackPublicAt,779),...publicHistory]),now:rollbackPublicAt};
 const rolledPublic=pub.verifyPublicOrdinaryActivation({plan:publicResult.rollbackPlan,observation:rollbackPublic,notBefore:publicAt});
 assert.equal(rolledPublic.activeVersion,20);assert.equal(rolledPublic.state,'public-code-rollback-observed');assert.equal(rolledPublic.rollbackPlan,undefined);
 for(const change of [{subdomain:{enabled:false,previews_enabled:false}},{subdomain:{enabled:true,previews_enabled:true}},{schedules:[]},{schedules:[{cron:'0 15 * * *'},{cron:'0 15 * * *'}]},{database:{uuid:newDatabase,name:spec.database+'-apac'}},{database:{uuid:input.databaseId,name:spec.database}},{domains:['unexpected']},{schema:schemaEnvelope(ordinarySchemaPlan().objects)},{settings:{bindings:newBindings.map(b=>b.name==='ZS_APP_PRODUCTION_CRON_ENABLED'?{...b,text:'false'}:b)}},{secrets:apacBefore.secrets.slice(1)},{version:{...publicBefore.version,modules:[]}}])assert.throws(()=>pub.preparePublicOrdinaryUpdate({...publicArgs,before:{...publicBefore,...change}}));
 for(const change of [{input:{...publicInput,databaseId:newDatabase}},{pins:{...publicPins,targetHash:'0'.repeat(64)}},{pins:{...publicPins,assetDigest:'0'.repeat(64)}},{pack:releasePack}])assert.throws(()=>pub.preparePublicOrdinaryUpdate({...publicArgs,...change}));
 for(const change of [{createdBindings:newBindings},{created:{...publicNew,modules:[]}},{deployments:deps(publicHistory)},{schedules:[]},{version:{...publicBefore.version,modules:[]}}])assert.throws(()=>pub.preparePublicOrdinaryActivation({candidate:publicCandidate,observation:{...publicCreated,...change}}));
 for(const change of [{subdomain:{enabled:false,previews_enabled:false}},{schedules:[]},{settings:{bindings:newBindings}},{version:publicBefore.version},{deployments:deps([di(21,publicAt,778),...existingHistory.slice(1)])}])assert.throws(()=>pub.verifyPublicOrdinaryActivation({plan:publicPlan,observation:{...publicAfter,...change},notBefore:publicCreated.now}));
 // Codex P2: the actual APAC DB name is required even with the correct
 // UUID. Test settings contradictions at all phases, including rollback.
 const badSettings=[{compatibility_date:'2026-01-01'},{compatibility_flags:['nodejs_compat']},{cache_options:{enabled:true}},{observability:{enabled:true}},{logpush:true}];
 for(const patch of badSettings){
  assert.throws(()=>pub.preparePublicOrdinaryUpdate({...publicArgs,before:{...publicBefore,settings:{...publicBefore.settings,...patch}}}),/PUBLIC_SETTINGS/);
  assert.throws(()=>pub.verifyPublicOrdinaryCreated({candidate:publicCandidate,observation:{...publicCreated,settings:{...publicCreated.settings,...patch}}}),/PUBLIC_SETTINGS/);
  assert.throws(()=>pub.preparePublicOrdinaryActivation({candidate:publicCandidate,observation:{...publicCreated,settings:{...publicCreated.settings,...patch}}}),/PUBLIC_SETTINGS/);
  assert.throws(()=>pub.verifyPublicOrdinaryActivation({plan:publicPlan,observation:{...publicAfter,settings:{...publicAfter.settings,...patch}},notBefore:publicCreated.now}),/PUBLIC_SETTINGS/);
  assert.throws(()=>pub.verifyPublicOrdinaryActivation({plan:publicResult.rollbackPlan,observation:{...rollbackPublic,settings:{...rollbackPublic.settings,...patch}},notBefore:publicAt}),/PUBLIC_SETTINGS/);
 }
 for(const runtimeVersions of [null,[null],[{compatibility_date:'2026-01-01'}],[{resources:{script_runtime:{cache_options:{enabled:true}}}}]])assert.throws(()=>pub.preparePublicOrdinaryUpdate({...publicArgs,before:{...publicBefore,runtimeVersions}}),/PUBLIC_SETTINGS/);
 assert.throws(()=>pub.verifyPublicOrdinaryCreated({candidate:publicCandidate,observation:{...publicCreated,created:{...publicNew,resources:{...publicNew.resources,script_runtime:{compatibility_flags:['nodejs_compat']}}}}}),/PUBLIC_SETTINGS/);
 // The dedicated initial enablement adds exactly one immutable plain
 // binding, cannot be selected implicitly, and has the same readback gates.
 const nrFlag={name:'APP_NATIVE_MY_SMASH_NR_REFRESH_ENABLED',type:'plain_text',text:'true'};
 const nrCandidate=pub.preparePublicOrdinaryUpdate({...publicArgs,pins:{...publicPins,nrRefreshTransition:'enable'}});
 const nrMeta=JSON.parse(await nrCandidate.form.get('metadata').text());
 const sortBindings=arr=>arr.slice().sort((a,b)=>a.name.localeCompare(b.name));
 assert.deepEqual(sortBindings(nrMeta.bindings),sortBindings([...publicMeta.bindings,nrFlag]));
 const nrBindings=[...publicBindings,nrFlag],nrNew={...publicNew,annotations:{'workers/tag':nrCandidate.tag},resources:{bindings:nrBindings}};
 const nrCreated={...publicCreated,created:nrNew,createdBindings:nrBindings};
 assert.equal(pub.verifyPublicOrdinaryCreated({candidate:nrCandidate,observation:nrCreated}).createdVersion,21);
 for(const missing of [publicBindings,[...publicBindings,{...nrFlag,text:'false'}],[...nrBindings,{name:'OTHER_FLAG',type:'plain_text',text:'true'}]])assert.throws(()=>pub.verifyPublicOrdinaryCreated({candidate:nrCandidate,observation:{...nrCreated,createdBindings:missing}}));
 const nrPlan=pub.preparePublicOrdinaryActivation({candidate:nrCandidate,observation:nrCreated});
 const nrAfter={...publicAfter,version:nrNew,activeVersion:nrNew,bindings:nrBindings,settings:{bindings:nrBindings}};
 const nrResult=pub.verifyPublicOrdinaryActivation({plan:nrPlan,observation:nrAfter,notBefore:nrCreated.now});
 assert.equal(nrResult.nrRefreshEnabled,true);assert.equal(nrResult.activeVersion,21);
 assert.throws(()=>pub.verifyPublicOrdinaryActivation({plan:nrPlan,observation:{...nrAfter,settings:{bindings:publicBindings}},notBefore:nrCreated.now}));
 assert.equal(pub.verifyPublicOrdinaryActivation({plan:nrResult.rollbackPlan,observation:rollbackPublic,notBefore:publicAt}).activeVersion,20);
 // Recovery uses the already-created N/R version, not a second upload.
 const recovery={revision:newRevision,versionHash:hash('zs-prod-version-v1\n'+vId(21)),packageDigest:apacPack.digest,assetDigest:apacPack.pdf.digest,bytes:apacPack.bytes,from:deployedAt,until:deployedAt+1500};
 const recoveryArgs={input:publicInput,workerId:releaseWorker,observation:nrCreated,pins:{...publicPins,nrRefreshTransition:'enable'},recovery};
 const recoveryPlan=pub.preparePublicOrdinaryRecovery(recoveryArgs);
 assert.equal(recoveryPlan.form,undefined);assert.equal(recoveryPlan.remoteAuthorized,false);
 assert.deepEqual(JSON.parse(recoveryPlan.body),{strategy:'percentage',versions:[{version_id:vId(21),percentage:100}]});
 assert.equal(pub.verifyPublicOrdinaryActivation({plan:recoveryPlan,observation:nrAfter,notBefore:nrCreated.now}).nrRefreshEnabled,true);
 for(const bad of [{versionHash:'0'.repeat(64)},{packageDigest:'0'.repeat(64)},{assetDigest:'0'.repeat(64)},{revision:'0'.repeat(40)},{bytes:1},{from:deployedAt+1100},{until:deployedAt+500}])assert.throws(()=>pub.preparePublicOrdinaryRecovery({...recoveryArgs,recovery:{...recovery,...bad}}));
 for(const bad of [{createdBindings:publicBindings},{created:{...nrNew,annotations:{'workers/tag':'wrong'}}},{created:{...nrNew,modules:[]}},{deployments:deps(publicHistory)},{schedules:[]},{settings:{bindings:publicBindings}},{secrets:publicBefore.secrets.slice(1)}])assert.throws(()=>pub.preparePublicOrdinaryRecovery({...recoveryArgs,observation:{...nrCreated,...bad}}));
 assert.throws(()=>pub.preparePublicOrdinaryRecovery({...recoveryArgs,pins:{...publicPins,nrRefreshTransition:'disabled'}}));
 const retainRevision='e'.repeat(40),retainArgs={...publicArgs,input:{...publicInput,revision:retainRevision},before:nrAfter,pack:releasePack,pins:{...publicPins,sourceRevision:newRevision,activeNumber:21,versionCount:publicPins.versionCount+1,deploymentCount:publicPins.deploymentCount+1,activeVersionHash:nrResult.versionHash,activeDeploymentHash:nrResult.deploymentHash,packageDigest:apacPack.digest,priorTagPrefix:'zs-public-update-',nrRefreshTransition:'retain'}};
 const retained=pub.preparePublicOrdinaryUpdate(retainArgs),retainedMeta=JSON.parse(await retained.form.get('metadata').text());
 assert.deepEqual(sortBindings(retainedMeta.bindings),sortBindings(nrMeta.bindings.map(b=>b.name==='ZS_APP_PRODUCTION_REVISION'?{...b,text:retainRevision}:b)));
 // Retain recovery: actual prior already has the N/R flag. Exactly one
 // existing candidate may be activated; no upload form or binding change.
 const retainBindings=nrBindings.map(b=>b.name==='ZS_APP_PRODUCTION_REVISION'?{...b,text:retainRevision}:b);
 const retainNew={...nrNew,id:vId(22),number:22,created_on:new Date(publicAt+1000).toISOString(),annotations:{'workers/tag':retained.tag},resources:{bindings:retainBindings},modules:nrNew.modules.map(m=>m.name===initialReleaseModuleName?{...m,content_base64:Buffer.from(source).toString('base64')}:m)};
 const retainCreated={...nrAfter,created:retainNew,createdBindings:retainBindings,versions:vi([22,21,20,19,18,17,16]),now:publicAt+2000};
 const retainRecovery={revision:retainRevision,versionHash:hash('zs-prod-version-v1\n'+vId(22)),packageDigest:releasePack.digest,assetDigest:releasePack.pdf.digest,bytes:releasePack.bytes,from:publicAt,until:publicAt+1500};
 const retainRecoveryArgs={input:retainArgs.input,workerId:releaseWorker,observation:retainCreated,pins:retainArgs.pins,recovery:retainRecovery};
 const retainRecoveryPlan=pub.preparePublicOrdinaryRecovery(retainRecoveryArgs);
 assert.equal(retainRecoveryPlan.form,undefined);assert.deepEqual(JSON.parse(retainRecoveryPlan.body),{strategy:'percentage',versions:[{version_id:vId(22),percentage:100}]});
 const retainAfter={...retainCreated,version:retainNew,activeVersion:retainNew,bindings:retainBindings,settings:{bindings:retainBindings},deployments:deps([di(22,publicAt+3000,780),...publicHistory]),now:publicAt+3000};
 assert.equal(pub.verifyPublicOrdinaryActivation({plan:retainRecoveryPlan,observation:retainAfter,notBefore:retainCreated.now}).nrRefreshEnabled,true);
 for(const change of [{createdBindings:retainBindings.filter(b=>b.name!==nrFlag.name)},{created:{...retainNew,modules:[]}},{deployments:deps([di(22,publicAt+1500,780),...publicHistory])},{schedules:[]}])assert.throws(()=>pub.preparePublicOrdinaryRecovery({...retainRecoveryArgs,observation:{...retainCreated,...change}}));
 assert.throws(()=>pub.preparePublicOrdinaryRecovery({...retainRecoveryArgs,pins:{...retainArgs.pins,nrRefreshTransition:'enable'}}));

 for(const transition of [undefined,'disabled','enable','unknown'])assert.throws(()=>pub.preparePublicOrdinaryUpdate({...retainArgs,pins:{...retainArgs.pins,nrRefreshTransition:transition}}));
 assert.throws(()=>pub.preparePublicOrdinaryUpdate({...publicArgs,pins:{...publicPins,nrRefreshTransition:'retain'}}),/PUBLIC_BINDINGS/);
 assert.throws(()=>pub.preparePublicOrdinaryUpdate({...publicArgs,pins:{...publicPins,nrRefreshTransition:'other'}}),/PUBLIC_NR_SCOPE/);
 console.log('N/R isolated binding enable/retain: exact one flag, explicit transition, drift/rollback readback PASS (offline)');
 console.log('Public ordinary code-only version/upload/activation/rollback: preserved APAC surface/bindings/schema, settings contradictions rejected; no remote authorization');

 // Exercise the actual two-mutation sequence with the already verified
 // fictional inventory. No live transport, no credential or config write.
 const {createPublicOrdinaryUpdateSequence}=require('../scripts/app-native-production-normal-execution.cjs');
 const runPublicSequence=async(fault,recovering=false)=>{
  let time=recovering?nrCreated.now:deployedAt,posts=[],gets=[],reports=[],measures=0,reads=0;
  const authorize=async()=>true;authorize.assertLocal=()=>true;
  const quota=()=>{const date=new Date(time).toISOString(),day=date.slice(0,10);return {d1:{day,observedAt:date,withinReserve:true,rowsRead:100,rowsWritten:5},worker:{day,observedAt:date,withinReserve:true,requests:100}}};
  const seq=createPublicOrdinaryUpdateSequence({...publicArgs,...(recovering?{pins:recoveryArgs.pins,recovery}:{}),clock:()=>time,authorize,
   measure:async()=>{measures++;const q=quota();if(fault==='quota'&&measures===2)q.worker.withinReserve=false;return q},
   reserve:()=>fault!=='budget',fresh:async()=>({name:'default',at:time,remaining:1100,seconds:60}),
   readBefore:async()=>recovering?(fault==='created-drift'?{...nrCreated,schedules:[]}:nrCreated):publicBefore,
   readCreated:async id=>{assert.equal(recovering,false);reads++;assert.equal(id,vId(21));time=deployedAt+2000;return fault==='created-drift'?{...publicCreated,schedules:[]}:publicCreated},
   readAfter:async id=>{reads++;assert.equal(id,vId(21));time=publicAt;const after=recovering?nrAfter:publicAfter;return fault==='final-drift'?{...after,schedules:[]}:after},
   request:async(url,o,kind)=>{posts.push(kind);assert.equal(o.method,'POST');assert.equal(o.redirect,'manual');
    const upload=kind==='PUBLIC_UPLOAD';
    assert.equal(url,'https://api.cloudflare.com/client/v4/accounts/'+input.accountId+'/workers/scripts/'+spec.worker+(upload?'/versions?bindings_inherit=strict':'/deployments'));
    if(upload){assert.equal(recovering,false);const meta=JSON.parse(await o.body.get('metadata').text());assert.equal(meta.keep_assets,true);assert.equal(meta.bindings.find(b=>b.name==='APP_NATIVE_BFF_DB').id,input.databaseId)}
    else assert.deepEqual(JSON.parse(o.body),{strategy:'percentage',versions:[{version_id:vId(21),percentage:100}]});
    if(fault==='upload-unknown'&&upload||fault==='deploy-unknown'&&!upload)throw Error('fictional transport');
    return new Response(JSON.stringify({success:true,errors:[],result:upload?{id:fault==='upload-ack'?vId(22):vId(21),number:21}:{id:fault==='deploy-ack'?vId(999):publicHistory[0].id}}),{status:200,headers:{ratelimit:'"default";r=1100;t=60','ratelimit-policy':'"default";q=1200;w=300'}});
   },
   publicGet:async(url,o)=>{gets.push(url);assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');const isHealth=url===input.origin+'/d1-app/v1/health';if(isHealth)return new Response(JSON.stringify({ok:true,service:'production-normal-candidate',setupEnabled:false,d1:true,businessEnabled:true,scheduleEnabled:true,longSessionEnabled:true,developerEnabled:true,developerPinEnabled:true,developerMasterEnabled:true,lastAccessEnabled:!(fault==='health'&&posts.length===(recovering?1:2))}),{status:200});
    assert.equal(url,input.origin+'/d1-app/v1/auth/session');return new Response(JSON.stringify({ok:false,error:'unauthorized'}),{status:401})},
   report:(name,data)=>reports.push({name,data})});
  let result;
  if(fault)await assert.rejects(seq);else result=await seq();
  await assert.rejects(seq,/PUBLIC_REPEAT_NO_RETRY/);
  const expected=recovering?(['quota','budget','created-drift'].includes(fault)?0:1):['quota','budget'].includes(fault)?0:['upload-unknown','upload-ack','created-drift'].includes(fault)?1:2;
  assert.equal(posts.length,expected);
  if(expected>0&&fault)assert.ok(reports.some(r=>r.name==='PUBLIC_STOP_NO_RETRY'));
  if(!fault){assert.equal(reads,recovering?1:2);assert.equal(gets.length,4);assert.equal(result.healthVerified,true);assert.equal(result.unauthenticatedRefused,true);assert.equal(result.versionUploads,recovering?0:1);if(recovering)assert.equal(result.nrRefreshEnabled,true);assert.equal(result.deploymentPosts,1);assert.equal(result.rowsWritten,0);assert.equal(result.remoteAuthorized,false);assert.equal(result.rollbackPlan,undefined);}
 };
 for(const fault of [null,'quota','budget','upload-unknown','upload-ack','created-drift','deploy-unknown','deploy-ack','final-drift','health'])await runPublicSequence(fault);
 for(const fault of [null,'quota','budget','created-drift','deploy-unknown','deploy-ack','final-drift','health'])await runPublicSequence(fault,true);
 console.log('Public ordinary execution sequence: one success, nine stop/no-retry scenarios, strict quota and fixed GET/POST scope PASS');

 // Reuse the exact APAC fixture for the new closed activation and
 // read-only unknown-result contracts. Never accept a different live
 // setting, bundle, version hash, history or public route.
 const {inspectApacVersionFor}=require('../scripts/app-native-production-apac-version.cjs');
 const apacEvidence={builtAt:new Date(deployedAt).toISOString(),packageDigest:apacPack.digest,assetDigest:apacPack.pdf.digest,versionHash:apacResult.createdVersionHash};
 const observeV9={...apacBefore,activeVersion:apacBefore.version,created:apacVersion,createdBindings:apacBindings,versions:apacReadback.versions,now:deployedAt+2000};
 const inspectArgs={input,observation:observeV9,pack:apacPack,evidence:apacEvidence,pins:apacPins};
 const planned=inspectApacVersionFor(inspectArgs);assert.equal(planned.verified.createdVersionHash,apacResult.createdVersionHash);
 assert.deepEqual(JSON.parse(planned.plan.body),{strategy:'percentage',versions:[{version_id:vId(21),percentage:100}]});
 // The exact candidate settings are a supported pre-activation shape
 // only in the approved recovery, never a mixture or a third binding set.
 const settingsEvents=[],settingsReport=(name,data)=>settingsEvents.push([name,data]);
 const candidateSettings={...observeV9,settings:{bindings:apacBindings}};
 assert.equal(inspectApacVersionFor({...inspectArgs,observation:candidateSettings,allowCandidateSettingsBefore:true,report:settingsReport}).verified.createdVersionHash,apacResult.createdVersionHash);
 assert.deepEqual(settingsEvents,[['SETTINGS_BINDINGS',{phase:'before',match:'candidate'}]]);
 inspectApacVersionFor({...inspectArgs,allowCandidateSettingsBefore:true});
 const mixed=apacBindings.map(b=>b.name==='APP_NATIVE_BFF_DB'?newBindings.find(x=>x.name===b.name):b);
 for(const bad of [mixed,apacBindings.slice(1),apacBindings.concat({name:'UNEXPECTED',type:'plain_text',text:'fictional'}),apacBindings.map(b=>b.name==='APP_NATIVE_BFF_DB'?{...b,id:'dddddddd-dddd-dddd-dddd-dddddddddddd'}:b),null,[{name:'bad',type:'unknown'}]]){
  assert.throws(()=>inspectApacVersionFor({...inspectArgs,observation:{...observeV9,settings:{bindings:bad}},allowCandidateSettingsBefore:true,report:settingsReport}),/CREATED_BINDINGS/);
 }
 assert.ok(settingsEvents.every(([name,data])=>name==='SETTINGS_BINDINGS'&&Object.keys(data).length===2&&['prior','candidate','other','invalid'].includes(data.match)));
 const activeAt=deployedAt+3000,afterDeploy=deps([di(21,activeAt,777),...existingHistory]);
 const live={...observeV9,settings:{bindings:apacBindings},deployments:afterDeploy,now:activeAt+1000};
 inspectApacVersionFor({...inspectArgs,observation:live,after:true,allowCandidateSettingsBefore:true,report:settingsReport});
 assert.throws(()=>inspectApacVersionFor({...inspectArgs,observation:{...live,settings:{bindings:newBindings}},after:true,allowCandidateSettingsBefore:true}),/CREATED_BINDINGS/);
 const activated=verifyExistingVersionDeployment({plan:planned.plan,versions:live.versions,deployments:live.deployments,notBefore:activeAt,now:live.now});
 assert.equal(activated.activeVersion,21);assert.equal(activated.versionHash,apacEvidence.versionHash);
 for(const patch of [
  {observation:{...observeV9,settings:{bindings:apacBindings}}},
  {observation:{...observeV9,createdBindings:newBindings}},
  {observation:{...observeV9,created:{...apacVersion,urls:['public']}}},
  {observation:{...observeV9,created:{...apacVersion,modules:newRelease.modules}}},
  {evidence:{...apacEvidence,versionHash:'0'.repeat(64)}},
  {evidence:{...apacEvidence,packageDigest:'0'.repeat(64)}},
  {observation:live},
  {observation:{...live,settings:{bindings:newBindings}},after:true}
 ])assert.throws(()=>inspectApacVersionFor({...inspectArgs,...patch}));
 const absent=inspectApacVersionFor({...inspectArgs,observation:{...apacBefore,activeVersion:apacBefore.version},evidence:{...apacEvidence,versionHash:null},allowAbsent:true});
 assert.equal(absent.state,'version-absent-observed');assert.equal(absent.plan,null);
 assert.throws(()=>inspectApacVersionFor({...inspectArgs,observation:{...apacBefore,activeVersion:apacBefore.version}}));
 console.log('APAC immutable pair/activation history, exact live bindings, absent/unknown reconciliation PASS');
 console.log('APAC/title immutable version upload/readback contract PASS; no remote authority');
 console.log('GEN59 existing-version activation/rollback inventory and fixed 100% deployment body PASS');
 console.log('GEN50 upload-only release version: retained bundle/assets/6 secrets, new version not active, 6 preparation and 12 readback rejections PASS');
 // GEN14: real shared sequence with fixture callbacks. Fail closed before
 // transfer or PUT if prior history/settings changed, never retry a phase.
 const workerId='d'.repeat(32),schemaRows=ordinarySchemaPlan().objects;
 const schema={success:true,errors:[],result:[{success:true,results:schemaRows,meta:{rows_read:163,rows_written:0}}]};
 const closedSurface={accountId:input.accountId,database:{uuid:input.databaseId,name:spec.database},worker:{id:workerId,name:spec.worker,deployed_on:created,subdomain:{enabled:false,previews_enabled:false},observability:{enabled:false},logpush:false},subdomain:{enabled:false,previews_enabled:false},domains:[],schedules:[],zones:[],pages:[],scripts:[{id:spec.worker,routes:[]}],schema};
 const safeSettings={compatibility_date:'2026-11-24',compatibility_flags:[],cache_options:{enabled:false},observability:{enabled:false},logpush:false};
 const beforeState={...closedSurface,settings:{...safeSettings,bindings:priorFull},versions:ordinary.beforeVersions,deployments:ordinary.beforeDeployments,bindings:priorFull,secrets:priorSecretList,lastAccessSchemaVerified:true};
 const afterState={...closedSurface,afterVersions:ordinary.afterVersions,afterDeployments:ordinary.afterDeployments,version:ordinaryVersion,bindings:ordinaryUpload.expected,secrets:priorSecretList,settings:{...safeSettings,bindings:ordinaryUpload.expected}};
 // GEN51: the actual fixed upload request is exercised against an injected
 // local transport, including unknown outcome and closed post-state checks.
 const regRow={setupCount:1,memberCount:1,ledgerCount:1,auditCount:2,setupReady:1,ownerAdmin:1,openingVerified:1,auditVerified:1};
 const regBatch={success:true,errors:[],result:[friendshipSchema.result[0],{success:true,results:[regRow],meta:{rows_read:10,rows_written:0}},{success:true,results:[{count:0}],meta:{rows_read:1,rows_written:0}}]};
 const observedBefore={...closedSurface,...releaseSource,settings:{...safeSettings,bindings:installed.bindings},runtimeVersions:[releaseVersion],registrationBatch:regBatch};
 const observedAfter={...closedSurface,...createdVersionArgs,settings:{...safeSettings,bindings:newBindings},runtimeVersions:[newRelease],registrationBatch:regBatch,now:endAt};
 for(const mode of ['ok','quota','bad-registration','wrong-bot','budget','unknown','bad-ack','wrong-id','route-drift','registration-drift','binding-drift']){
  let current=now,posts=0,reads=0,events=[];
  const authorize=async()=>true;authorize.assertLocal=()=>true;
  const day=new Date(now).toISOString().slice(0,10),observedAt=new Date(now).toISOString();
  const quota={day,d1:{state:'observed',day,observedAt,withinReserve:true,rowsRead:708,rowsWritten:0},worker:{state:'observed',day,observedAt,withinReserve:mode!=='quota',requests:0},accountQuotaVerified:true,deploymentAllowed:false};
  const badReg={...regBatch,result:[regBatch.result[0],{...regBatch.result[1],results:[{...regRow,ownerAdmin:0}]},regBatch.result[2]]};
  const sequence=createInitialReleaseVersionUploadSequence({...releaseOptions,ownerSubject:'U'+'a'.repeat(32),linkedBotId:mode==='wrong-bot'?'U'+'f'.repeat(32):releaseOptions.linkedBotId,authorize,clock:()=>current,measure:async()=>quota,report:(n,d)=>events.push([n,d]),reserve:(n,after)=>n===1&&after===18&&mode!=='budget',fresh:async()=>({name:'global',remaining:1000,seconds:60,at:current}),
   readBefore:async()=>{reads++;return {...observedBefore,registrationBatch:mode==='bad-registration'?badReg:regBatch}},
   request:async(u,o,k)=>{posts++;assert.equal(u,'https://api.cloudflare.com/client/v4/accounts/'+input.accountId+'/workers/scripts/'+spec.worker+'/versions?bindings_inherit=strict');assert.equal(o.method,'POST');assert.equal(o.redirect,'manual');assert.equal(k,'RELEASE_VERSION_UPLOAD');assert.ok(o.body instanceof FormData);const meta=JSON.parse(await o.body.get('metadata').text());assert.equal(meta.keep_assets,true);assert.equal(meta.bindings.filter(b=>b.type==='inherit').length,6);
    if(mode==='unknown')throw Error('unknown');current=intermediateAt;return Response.json({success:true,errors:[],result:{id:vId(20),number:mode==='bad-ack'?21:20}});},
   readAfter:async(id)=>{reads++;assert.equal(id,vId(20));current=endAt;return {...observedAfter,...(mode==='wrong-id'?{version:{...newRelease,id:vId(21)}}:mode==='route-drift'?{subdomain:{enabled:true,previews_enabled:false}}:mode==='registration-drift'?{registrationBatch:badReg}:mode==='binding-drift'?{bindings:installed.bindings}:{})}}
  });
  if(mode==='ok'){const r=await sequence();assert.equal(r.state,'release-version-created-not-deployed');assert.equal(r.registrationVerified,true);assert.equal(r.closedMetadataVerified,true);assert.equal(r.versionUploads,1);assert.equal(r.workerPuts,0);assert.equal(r.publicationAllowed,false);assert.equal(posts,1);assert.equal(reads,2);}
  else{await assert.rejects(sequence());assert.equal(posts,['quota','bad-registration','wrong-bot','budget'].includes(mode)?0:1);}
  const priorPosts=posts;await assert.rejects(sequence(),/RELEASE_UPLOAD_REPEAT_NO_RETRY/);assert.equal(posts,priorPosts);
  assert.ok(events.every(([,d])=>!JSON.stringify(d).includes(releaseOptions.messagingSecret)));
 }
 console.log('GEN51 fixed version POST: verified registration and closure, strict quota, one success and 10 rejected cases, no retry/no secret output PASS');

 // GEN60: verify both already-created versions and exercise the exact
 // activation request with only fixture I/O. No secret values are needed.
 const activationPins={...existingArgs,packageDigest:createdResult.packageDigest,assetDigest:createdResult.assetDigest};
 delete activationPins.versions;delete activationPins.deployments;delete activationPins.now;
 const activationBefore={...closedSurface,versions:existingArgs.versions,deployments:existingArgs.deployments,priorVersion:releaseVersion,candidateVersion:newRelease,priorBindings:installed.bindings,candidateBindings:newBindings,latestSecrets:createdVersionArgs.latestSecrets,witness:releaseSource.witness,schema:friendshipSchema,settings:{...safeSettings,bindings:installed.bindings},runtimeVersions:[releaseVersion,newRelease],registrationBatch:regBatch,now:endAt};
 const activationAfter={...activationBefore,deployments:existingAfter.deployments,settings:{...safeSettings,bindings:newBindings},now:deployedAt};
 const activationPlan=prepareExistingReleaseActivation({input,workerId:releaseWorker,observation:activationBefore,pins:activationPins});
 assert.equal(activationPlan.body,existing.body);
 assert.equal(verifyExistingReleaseActivation({plan:activationPlan,observation:activationAfter,notBefore:endAt}).activeVersion,20);
 for(const patch of [{priorVersion:{...releaseVersion,modules:[]}},{candidateVersion:{...newRelease,modules:[]}},{candidateVersion:{...newRelease,annotations:{'workers/tag':'wrong'}}},{candidateBindings:installed.bindings},{priorBindings:newBindings},{latestSecrets:installed.secrets},{settings:{...safeSettings,bindings:[]}},{schema:schemaEnvelope(ordinarySchemaPlan().objects)},{witness:{...releaseSource.witness,targetHash:'f'.repeat(64)}}])assert.throws(()=>prepareExistingReleaseActivation({input,workerId:releaseWorker,observation:{...activationBefore,...patch},pins:activationPins}));
 for(const mode of ['ok','quota','budget','wrong-pin','bad-before-reg','bad-before-binding','before-route','unknown','bad-ack','ack-id','after-route','after-binding','after-reg','after-version']){
  let tick=endAt,posts=0,reads=0,events=[];
  const auth=async()=>true;auth.assertLocal=()=>true;
  const day=new Date(tick).toISOString().slice(0,10),observedAt=new Date(tick).toISOString(),quota={d1:{day,observedAt,withinReserve:true,rowsRead:708,rowsWritten:0},worker:{day,observedAt,withinReserve:mode!=='quota',requests:0}};
  const wrongReg={...regBatch,result:[regBatch.result[0],{...regBatch.result[1],results:[{...regRow,ownerAdmin:0}]},regBatch.result[2]]};
  const seq=createExistingReleaseActivationSequence({input,workerId:releaseWorker,pins:mode==='wrong-pin'?{...activationPins,createdVersionHash:'f'.repeat(64)}:activationPins,ownerSubject:'U'+'a'.repeat(32),authorize:auth,clock:()=>tick,measure:async()=>quota,report:(n,d)=>events.push([n,d]),reserve:(n,a)=>n===1&&a===18&&mode!=='budget',fresh:async()=>({name:'global',remaining:1000,seconds:60,at:tick}),
   readBefore:async()=>{reads++;return {...activationBefore,...(mode==='bad-before-reg'?{registrationBatch:wrongReg}:mode==='bad-before-binding'?{candidateBindings:installed.bindings}:mode==='before-route'?{subdomain:{enabled:true,previews_enabled:false}}:{})}},
   request:async(u,o,k)=>{posts++;assert.equal(u,'https://api.cloudflare.com/client/v4/accounts/'+input.accountId+'/workers/scripts/'+spec.worker+'/deployments');assert.equal(o.method,'POST');assert.equal(o.redirect,'manual');assert.equal(o.body,existing.body);assert.equal(k,'EXISTING_RELEASE_DEPLOYMENT');if(mode==='unknown')throw Error('fixture unknown');tick=deployedAt;return Response.json({success:true,errors:[],result:{id:mode==='bad-ack'?'wrong':mode==='ack-id'?vId(9999):existingHistory[0].id}})},
   readAfter:async()=>{reads++;return {...activationAfter,...(mode==='after-route'?{schedules:[{}]}:mode==='after-binding'?{settings:{...safeSettings,bindings:installed.bindings}}:mode==='after-reg'?{registrationBatch:wrongReg}:mode==='after-version'?{candidateVersion:{...newRelease,modules:[]}}:{})}}
  });
  if(mode==='ok'){const r=await seq();assert.equal(r.activeVersion,20);assert.equal(r.deploymentPosts,1);assert.equal(r.versionUploads,0);assert.equal(r.rowsWritten,0);assert.equal(r.closedMetadataVerified,true);assert.equal(r.registrationPreserved,true);assert.equal(r.publicationAllowed,false);assert.equal(r.rollbackPlan,undefined);assert.equal(posts,1);assert.equal(reads,2);}
  else{await assert.rejects(seq());assert.equal(posts,['quota','budget','wrong-pin','bad-before-reg','bad-before-binding','before-route'].includes(mode)?0:1);}
  const priorPosts=posts;await assert.rejects(seq(),/EXISTING_RELEASE_REPEAT_NO_RETRY/);assert.equal(posts,priorPosts);
  assert.ok(events.every(([,d])=>!JSON.stringify(d).includes(vId(20))));
 }
 console.log('GEN60 fixed existing release deployment: immutable code/bindings, strict quota, closed surface, initial registration, no retry PASS');

 for(const mode of ['ok','before-drift','after-drift','binding-drift','schema-drift','stale','asset-unknown','put-unknown','post-drift','settings-drift']){
  const order=[];let reads=0,nowAt=start;
  const sequence=createOrdinaryClosedUpdateSequence({input,workerId,pack,prior:priorProof,clock:()=>nowAt,
   readPrior:async()=>{order.push('read');reads++;if(mode==='stale')nowAt=start+300001;
    if(mode==='before-drift'||mode==='after-drift'&&reads===2)return {...beforeState,versions:vi([19,18,17,16])};
    if(mode==='binding-drift'&&reads===2)return {...beforeState,bindings:priorFull.slice(1)};
    if(mode==='schema-drift')return {...beforeState,schema:{...schema,result:[]}};
    return beforeState;},
   transfer:async()=>{order.push('assets');if(mode==='asset-unknown')throw Error('fixture unknown');return token;},
   put:async u=>{order.push('put');const meta=JSON.parse(await u.form.get('metadata').text());assert.equal(meta.bindings.filter(b=>b.type==='inherit').length,6);if(mode==='put-unknown')throw Error('fixture unknown');return start;},
   readAfter:async()=>{order.push('verify');nowAt=now;if(mode==='post-drift')return {...afterState,version:{...ordinaryVersion,number:20}};if(mode==='settings-drift')return {...afterState,settings:{...afterState.settings,bindings:[]}};return afterState;}
  });
  if(mode==='ok'){const r=await sequence();assert.equal(r.newNumber,19);assert.equal(r.remoteAuthorized,false);assert.equal(r.releaseAllowed,false);assert.deepEqual(order,['read','assets','read','put','verify']);}
  else {await assert.rejects(sequence);const expectedOrder=['before-drift','schema-drift','stale'].includes(mode)?['read']:mode==='asset-unknown'?['read','assets']:['after-drift','binding-drift'].includes(mode)?['read','assets','read']:mode==='put-unknown'?['read','assets','read','put']:['read','assets','read','put','verify'];assert.deepEqual(order,expectedOrder,mode);}
  const count=order.length;await assert.rejects(sequence,/REPEAT_NO_RETRY/);assert.equal(order.length,count,mode);
 }
 console.log('GEN14 shared closed-update sequence 10/10 and non-resend PASS');
 for(const mode of ['ok','prior-drift','put-unknown','post-drift']){
  let reads=0,puts=0,transfers=0,at=start;
  const seq=createInitialReleaseClosedSequence({input,workerId,pack:releasePack,prior:priorProof,clock:()=>at,
   readPrior:async()=>{reads++;return mode==='prior-drift'?{...beforeState,bindings:[]}:beforeState},
   transfer:async()=>{transfers++;return token},
   put:async u=>{puts++;assert.equal(u.publicationAllowed,false);if(mode==='put-unknown')throw Error('unknown');return start},
   readAfter:async()=>{at=now;return {...afterState,version:releaseVersion,bindings:releaseUpload.expected,settings:{...safeSettings,bindings:mode==='post-drift'?[]:releaseUpload.expected}}}
  });
  if(mode==='ok'){const result=await seq();assert.equal(result.newNumber,19);assert.equal(result.releaseAllowed,false)}else await assert.rejects(seq);
  assert.equal(puts,mode==='prior-drift'?0:1);assert.equal(transfers,mode==='prior-drift'?0:1);
  const counts=[reads,puts,transfers];await assert.rejects(seq,/REPEAT_NO_RETRY/);assert.deepEqual([reads,puts,transfers],counts);
 }
 console.log('GEN32 release candidate shared sequence 4/4 non-resend PASS');
 // GEN16: explicit complete history, exact closed surface and catalog proof.
 for(const patch of [
  {beforeDeployments:deps(before)}, {afterDeployments:deps(after)}, {beforeDeployments:deps(before),afterDeployments:deps(after)},
  {afterVersions:{...ordinary.afterVersions,result_info:{total_count:4}}},
  {beforeVersions:{...ordinary.beforeVersions,result_info:{page:1,count:3,total_pages:1}}},
  {beforeDeployments:{...ordinary.beforeDeployments,result_info:{total_count:2}}}
 ])assert.equal(verifyOrdinaryInventoryTransition({...ordinary,...patch}).newNumber,19);
 for(const patch of [
  {beforeDeployments:deps(before.slice(0,1))},{afterDeployments:deps([after[0],before[0]])},
  {beforeDeployments:deps([before[0],before[0]])},{beforeDeployments:deps([before[1],before[0]])},
  {beforeDeployments:deps([{...before[0],versions:[{version_id:vId(18),percentage:99}]},before[1]])},
  {beforeVersions:vi([18,17,15]),beforeDeployments:deps(before)},
  {beforeDeployments:{...ordinary.beforeDeployments,result_info:null}},
  {beforeDeployments:{...ordinary.beforeDeployments,result_info:{page:1,count:2,total_count:3,total_pages:2}}},
  {afterVersions:{...ordinary.afterVersions,result_info:{count:4}}},
  {afterVersions:{...ordinary.afterVersions,result_info:{total_count:4,cursor:'next'}}},
  {beforeDeployments:{...ordinary.beforeDeployments,result_info:{...ordinary.beforeDeployments.result_info,per_page:1}}}
 ])assert.throws(()=>verifyOrdinaryInventoryTransition({...ordinary,...patch}),/ORDINARY_INVENTORY_INCOMPLETE/);
 console.log('GEN35 inventory response: 6 valid shapes, 11 incomplete/contradictory rejected PASS');
 let reviewCases=5;
 for(const [stage,patch] of [
  ['before',{worker:{...closedSurface.worker,logpush:true}}],
  ['before',{settings:{...beforeState.settings,observability:{enabled:true}}}],
  ['before',{accountId:'e'.repeat(32)}],
  ['before',{database:{...closedSurface.database,uuid:vId(999)}}],
  ['before',{domains:[{}]}],['before',{pages:[{}]}],['before',{zones:[{}]}],
  ['before',{schema:{...schema,result:[{...schema.result[0],results:schemaRows.slice(1)}]}}],
  ['before',{schema:{...schema,result:[{...schema.result[0],meta:{rows_read:1,rows_written:1}}]}}],
  ['before',{settings:{...beforeState.settings,bindings:[]}}],
  ['preput',{worker:{...closedSurface.worker,subdomain:{enabled:false,previews_enabled:true}}}],
  ['preput',{settings:{...beforeState.settings,compatibility_flags:['nodejs_compat']}}],
  ['preput',{settings:{...beforeState.settings,cache_options:{enabled:true}}}],
  ['after',{worker:{...closedSurface.worker,observability:{enabled:true}}}],
  ['after',{schedules:[{}]}],
  ['after',{schema:{...schema,result:[{...schema.result[0],results:schemaRows.slice(1)}]}}]
 ]){
  let reads=0,assetsSent=0,puts=0,at=start;
  const sequence=createOrdinaryClosedUpdateSequence({input,workerId,pack,prior:priorProof,clock:()=>at,
   readPrior:async()=>({...beforeState,...(++reads===(stage==='preput'?2:1)&&stage!=='after'?patch:{})}),
   transfer:async()=>{assetsSent++;return token},put:async()=>{puts++;return start},readAfter:async()=>{at=now;return {...afterState,...(stage==='after'?patch:{})}}});
  await assert.rejects(sequence);assert.equal(assetsSent,stage==='before'?0:1);assert.equal(puts,stage==='after'?1:0);reviewCases++;
 }
 console.log('GEN16 independent review: '+reviewCases+'/'+reviewCases+' incomplete history/surface/schema rejections');
 const sent=[],reports=[],calls=[];
 const target={accountId:input.accountId},transferArgs={account:input.accountId,token:'x'.repeat(32),target,pack,assets,assertScope:async()=>true,reserve:n=>calls.push(n),report:(n,d)=>reports.push([n,d])};
 const envelope=(status,result)=>({ok:true,redirected:false,status,body:{success:true,errors:[],result}});
 const runner=createAssetTransfer({...transferArgs,request:async x=>{sent.push(x);return x.kind==='asset-session'?envelope(200,{jwt:token,buckets:[[k]]}):envelope(201,{jwt:'fixture.complete.token'})}});
 assert.equal(await runner(),'fixture.complete.token');
 assert.deepEqual(sent.map(x=>[x.kind,x.method,x.url.split('/').at(-1)]),[['asset-session','POST','assets-upload-session'],['asset-bucket','POST','upload?base64=true']]);
 assert.equal(sent[1].credential,token);assert.equal(sent[1].body.get(k).name,k);
 assert.doesNotMatch(JSON.stringify(reports),/fixture\.session\.token|fixture\.complete\.token/);
 await assert.rejects(()=>runner(),/REPEAT_NO_RETRY/);
 let count=0;const unknown=createAssetTransfer({...transferArgs,request:async x=>{count++;if(x.kind==='asset-session')return envelope(200,{jwt:token,buckets:[[k]]});throw Error('unknown')}});
 await assert.rejects(()=>unknown());await assert.rejects(()=>unknown(),/REPEAT_NO_RETRY/);assert.equal(count,2);
 const emptyRun=createAssetTransfer({...transferArgs,request:async x=>{assert.equal(x.kind,'asset-session');return envelope(200,{jwt:token,buckets:[]})}});
 assert.equal(await emptyRun(),token);
 await assert.rejects(()=>run({env:{},authorize:async()=>true,fetcher:async()=>{throw Error('unreachable')}}),/CONFIG/);
 console.log('GEN129 offline closed deployment contract: exact assets, inherited secrets, new version and retained deployments PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
