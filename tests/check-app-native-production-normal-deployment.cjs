'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {pdfPlan,pdfConfig,moduleName}=require('../scripts/app-native-production-normal-package.cjs');
const {verifyOrdinaryPrior,prepareOrdinaryClosedUpload,verifyOrdinaryClosedReadback,verifyOrdinaryInventoryTransition,prepareAssets,completionToken,prepareClosedUpload,verifyNewVersion,verifyInventoryTransition,verifyPriorSecrets,priorSecrets}=require('../scripts/app-native-production-normal-deployment.cjs');
const {createOrdinaryClosedUpdateSequence,createAssetTransfer,authorization,run}=require('../scripts/app-native-production-normal-execution.cjs');
const {spec}=require('../scripts/app-native-production-target.cjs');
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
 const vId=n=>n.toString(16).padStart(8,'0')+'-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
 const vi=ns=>({success:true,result:ns.map(number=>({id:vId(number),number,urls:[]})),result_info:{page:1,count:ns.length,total_count:ns.length,total_pages:1}});
 const di=(n,at,seq=n)=>({id:vId(1000+seq),strategy:'percentage',versions:[{version_id:vId(n),percentage:100}],created_on:new Date(at).toISOString()});
 const before=[di(18,now-10000),di(17,now-20000)],after=[di(19,now),...before];
 const ordinary={beforeVersions:vi([18,17,16]),beforeDeployments:deps(before),afterVersions:vi([19,18,17,16]),afterDeployments:deps(after),priorId:vId(18),newId:vId(19),notBefore:start,now};
 assert.deepEqual(verifyOrdinaryInventoryTransition(ordinary),{priorNumber:18,newNumber:19,versionCount:4,deploymentCount:3,remoteAuthorized:false});
 assert.deepEqual(verifyOrdinaryInventoryTransition({...ordinary,beforeVersions:vi([18]),beforeDeployments:deps([before[0]]),afterVersions:vi([19,18]),afterDeployments:deps(after.slice(0,2))}),{priorNumber:18,newNumber:19,versionCount:2,deploymentCount:2,remoteAuthorized:false});
 const rejected=[
  {priorId:vId(17)}, {newId:vId(18)}, {newId:vId(20)}, {now:start-1},
  {notBefore:now+1}, {afterVersions:vi([20,18,17,16])}, {afterVersions:vi([19,18,17])},
  {afterVersions:vi([19,18,17,17])},{afterVersions:{...vi([19,18,17,16]),result_info:{page:1,count:4,total_count:5,total_pages:2}}},
  {beforeVersions:{...ordinary.beforeVersions,errors:[{}]}},
  {afterVersions:{...ordinary.afterVersions,result:ordinary.afterVersions.result.map((v,i)=>i===0?{...v,urls:['public']}:v)}},
  {beforeDeployments:deps([before[1],before[0]])},
  {beforeDeployments:deps([before[0],di(15,now-20000)])},
  {afterDeployments:deps([after[0],before[1],before[0]])},
  {afterDeployments:deps([after[0],before[0]])},
  {afterDeployments:deps([{...after[0],versions:[{version_id:vId(19),percentage:99}]},...before])},
  {afterDeployments:deps([{...after[0],id:before[0].id},...before])},
  {afterDeployments:deps([di(19,now+1),...before])},
  {afterDeployments:deps([di(19,start-1),...before])},
  {afterDeployments:deps([after[0],{...before[0],created_on:new Date(now-9000).toISOString()},before[1]])},
  {beforeVersions:vi(Array.from({length:100},(_,i)=>i+1))},
  {afterDeployments:{...deps(after),errors:[{}]}},
  {beforeDeployments:deps([])}, {beforeVersions:vi([])}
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
 assert.throws(()=>verifyNewVersion({...readback,version:ordinaryVersion}),/VERSION_READBACK/);
 let rejectedOrdinary=0;
 for(const patch of [{prior:{...priorProof}},{priorBindings:priorFull.slice(1)},{priorSecretList:priorSecretList.slice(1)},{lastAccessSchemaVerified:false},{priorBindings:priorFull.map(b=>b.name==='ZS_APP_PRODUCTION_RELEASE_ENABLED'?{...b,text:'true'}:b)},{priorBindings:priorFull.map(b=>b.name==='ZS_APP_PRODUCTION_REVISION'?{...b,text:input.revision}:b)}]){
  assert.throws(()=>prepareOrdinaryClosedUpload({...ordinaryArgs,...patch}));rejectedOrdinary++;
 }
 for(const patch of [{upload:{...ordinaryUpload}},{version:{...ordinaryVersion,number:20}},{version:{...ordinaryVersion,urls:['public']}},{version:{...ordinaryVersion,modules:[]}},{secrets:priorSecretList.slice(1)},{notBefore:start-1},{afterDeployments:deps([after[0],before[1],before[0]])},{afterVersions:vi([19,18,17])}]){
  assert.throws(()=>verifyOrdinaryClosedReadback({...readback,...patch}));rejectedOrdinary++;
 }
 for(const patch of [{priorId:vId(17)},{priorRevision:'wrong'},{now:now-20000},{deployments:deps([before[1],before[0]])},{versions:vi([])}]){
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
 // GEN14: real shared sequence with fixture callbacks. Fail closed before
 // transfer or PUT if prior history/settings changed, never retry a phase.
 const beforeState={versions:ordinary.beforeVersions,deployments:ordinary.beforeDeployments,bindings:priorFull,secrets:priorSecretList,lastAccessSchemaVerified:true};
 const afterState={afterVersions:ordinary.afterVersions,afterDeployments:ordinary.afterDeployments,version:ordinaryVersion,bindings:ordinaryUpload.expected,secrets:priorSecretList,settings:{compatibility_date:'2026-11-24',bindings:ordinaryUpload.expected}};
 for(const mode of ['ok','before-drift','after-drift','binding-drift','schema-drift','stale','asset-unknown','put-unknown','post-drift','settings-drift']){
  const order=[];let reads=0,nowAt=start;
  const sequence=createOrdinaryClosedUpdateSequence({input,pack,prior:priorProof,clock:()=>nowAt,
   readPrior:async()=>{order.push('read');reads++;if(mode==='stale')nowAt=start+300001;
    if(mode==='before-drift'||mode==='after-drift'&&reads===2)return {...beforeState,versions:vi([19,18,17,16])};
    if(mode==='binding-drift'&&reads===2)return {...beforeState,bindings:priorFull.slice(1)};
    if(mode==='schema-drift')return {...beforeState,lastAccessSchemaVerified:false};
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
