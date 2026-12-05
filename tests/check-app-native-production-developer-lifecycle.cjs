'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {inventory,checkSurface,closed,createWitness,verifyWitness,routeRequest,bindingDigest}=require('../scripts/app-native-production-developer-lifecycle.cjs');
const {versionHash}=require('../scripts/app-native-production-version-reset.cjs');
const {deploymentCommitment}=require('../scripts/app-native-production-initialization-package.cjs');
const {spec}=require('../scripts/app-native-production-target.cjs');
const {secretNames}=require('../scripts/app-native-production-developer-package.cjs');
const id=n=>String(n).repeat(8)+'-'+String(n).repeat(4)+'-'+String(n).repeat(4)+'-'+String(n).repeat(4)+'-'+String(n).repeat(12);
const at='2026-12-06T00:00:00.000Z',from=Date.parse(at),seed='s'.repeat(64);
const prior=id(5),limited=id(6),targetHash='a'.repeat(64),workerId='b'.repeat(32),dep=n=>({id:id(n+10).slice(0,36),strategy:'percentage',created_on:at,versions:[{version_id:id(n),percentage:100}]});
const v2=id(2),v3=id(3),v4=id(4),oldDep=[5,4,3].map((n,i)=>({id:id(7-i),strategy:'percentage',created_on:at,versions:[{version_id:id(n),percentage:100}]}));
const activeDep={id:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',strategy:'percentage',created_on:at,versions:[{version_id:limited,percentage:100}]},restoredDep={id:'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',strategy:'percentage',created_on:at,versions:[{version_id:prior,percentage:100}]};
const expected={targetHash,versionHash:versionHash(prior),deploymentHash:deploymentCommitment(oldDep[0].id)};
const version=(n)=>({id:id(n),number:n,urls:[]});
const envelope=(rows)=>({success:true,result:rows,result_info:{page:1,count:rows.length,total_count:rows.length,total_pages:1}});
const snapshot=(n,d,enabled=false)=>({targetHash,workerId,otherRoutesEmpty:true,cronEmpty:true,observabilityDisabled:true,logpushDisabled:true,publicEnabled:enabled,previewEnabled:false,versions:envelope([2,3,4,5,...(n===5?[6]:[])].map(version)),deployments:{success:true,result:{deployments:d},result_info:{page:1,count:d.length,total_count:d.length,total_pages:1}}});
const base=snapshot(4,oldDep),created=snapshot(5,oldDep),activated=snapshot(5,[activeDep,...oldDep]),restored=snapshot(5,[restoredDep,activeDep,...oldDep]);
const a=closed(base,expected),b=closed(created,expected),c=closed(activated,expected),d=closed(restored,expected);
assert.equal(a.activeId,prior);assert.equal(b.limitedId,limited);assert.equal(c.activeId,limited);assert.equal(d.activeId,prior);assert.equal(a.oldHistory,b.oldHistory);assert.equal(b.oldHistory,c.oldHistory);assert.equal(c.oldHistory,d.oldHistory);
for(const s of [snapshot(4,[activeDep,...oldDep]),snapshot(5,[restoredDep,...oldDep]),{...base,versions:{...base.versions,result_info:{page:1,count:3,total_count:4,total_pages:1}}},{...base,deployments:{...base.deployments,result:{deployments:[...oldDep,oldDep[2]]}}},{...base,targetHash:'c'.repeat(64)},{...base,cronEmpty:false},{...base,otherRoutesEmpty:false},{...base,logpushDisabled:false}])assert.throws(()=>closed(s,expected),/NO_GO/);
assert.throws(()=>closed({...activated,publicEnabled:true},expected),/CLOSURE/);assert.equal(checkSurface({...activated,publicEnabled:true},expected).activeId,limited);
const bindings=secretNames.map(name=>({name,type:'secret_text'})).concat([{name:'APP_NATIVE_BFF_DB',type:'d1',id:id(1)},{name:'ZS_APP_PRODUCTION_RELEASE_ENABLED',type:'plain_text',text:'false'}]);
const secrets=bindings.filter(x=>x.type==='secret_text'),digest=bindingDigest(bindings,secrets);
assert.equal(bindingDigest(bindings.slice().reverse(),secrets.slice().reverse()),digest);assert.notEqual(bindingDigest(bindings.map(x=>x.type==='plain_text'?{...x,text:'true'}:x),secrets),digest);
assert.throws(()=>bindingDigest(bindings,secrets.slice(1)),/SECRETS/);
const w=createWitness({revision:'a'.repeat(40),runId:123,expected,inv:c,priorBindingDigest:digest,limitedBindingDigest:digest,packageDigest:'d'.repeat(64),packageBytes:100,from,until:from+1800000,seed});
assert.equal(verifyWitness(w,seed,expected),true);assert.equal(verifyWitness(Object.fromEntries(Object.entries(w).reverse()),seed,expected),true);
for(const patch of [{until:w.until+1},{targetHash:'e'.repeat(64)},{packageDigest:'e'.repeat(64)},{activationDeploymentHash:'e'.repeat(64)},{priorBindingDigest:'e'.repeat(64)},{extra:true}])assert.throws(()=>verifyWitness({...w,...patch},seed,expected),/WITNESS/);
assert.throws(()=>verifyWitness(w,'z'.repeat(64),expected),/WITNESS/);
assert.deepEqual(routeRequest(workerId,true),{method:'PATCH',path:'workers/workers/'+workerId,body:{subdomain:{enabled:true,previews_enabled:false}}});assert.deepEqual(routeRequest(workerId,false).body,{subdomain:{enabled:false,previews_enabled:false}});
assert.throws(()=>routeRequest('unknown',true),/ROUTE/);
console.log('GEN139 lifecycle inventory: exact retained history, active/restore ordering, closed surface, binding digest, signed write-ahead witness, tamper refusal PASS');

// Entirely in-memory simulation. No credentials, network transport, real Worker,
// database, or GitHub dispatch. Mutations below alter fictional snapshots only.
const {createLifecycle,pins}=require('../scripts/app-native-production-developer-lifecycle.cjs');
const {bindingPlan,expectedRetained,pdfConfig}=require('../scripts/app-native-production-normal-package.cjs');
const {assetConfig}=require('../scripts/native-receipt-pdf-assets.cjs');
const {moduleName}=require('../scripts/app-native-production-developer-package.cjs');
const {gzipSync}=require('node:zlib');
const input={revision:'a'.repeat(40),accountId:'b'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',origin:spec.origin,loginChannelId:'9000000001',messagingChannelId:'9000000002',fullLiffId:'9000000001-AbCd1234',receiptDeploymentId:'fixture-production-gas-deployment',receiptFolderId:'fixture-production-folder',protected:{accountIds:['c'.repeat(32)],databaseIds:['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],origins:['https://zenryoku-smash-app-native-business-stage.fictional.workers.dev'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:['2012771887-50YzlwL5'],receiptDeploymentIds:['fixture-protected-gas-deployment'],receiptFolderIds:['fixture-protected-folder']}};

const fixtureSource='export default {}; // inert fictional module';
const fixtureHash=crypto.createHash('sha256').update(fixtureSource).digest('hex');
const pack={main:moduleName,modules:{[moduleName]:fixtureSource},bytes:Buffer.byteLength(fixtureSource),gzipBytes:gzipSync(fixtureSource).length,digest:fixtureHash,revision:input.revision,releaseAllowed:false,deploymentAllowed:false};
const priorBindings=bindingPlan({...input,revision:'ca139eefffd46684d16ec16eea7ea3161577e142'},{seed:'s'.repeat(64),lineSecret:'l'.repeat(32),lastAccessSchemaVerified:true}).bindings.map(b=>b.type==='secret_text'?{name:b.name,type:b.type}:b).concat(expectedRetained.map(name=>({name,type:'secret_text'})));
function fixture(options={}){
 let surface=structuredClone(base),currentBindings=structuredClone(priorBindings),limitedVersion=null,limitedBindings=null,witness=null,now=from,readCount=0;
 const events=[];
 const settings=()=>({settings:{bindings:structuredClone(currentBindings),compatibility_date:'2026-11-24'},secrets:currentBindings.filter(x=>x.type==='secret_text').map(x=>({name:x.name,type:x.type}))});
 const io={
  async observe(){readCount++;return structuredClone(surface)},
  async readVersion(id){events.push('read-version');if(id===prior)return {version:{fictional:true},bindings:structuredClone(priorBindings)};assert.equal(id,limited);return {version:structuredClone(limitedVersion),bindings:structuredClone(limitedBindings)}},
  async readSettings(){return settings()},
  async verifyRegistration(phase){events.push('registration-'+phase);return {state:phase==='before'?'ready':options.registration??'enrolled',registrationPreserved:!options.badRegistration,rowsRead:20,rowsWritten:0}},
  async recordWitness(w){events.push('save-witness');if(options.noSave)return false;witness=structuredClone(w);return true},
  async authorizeChange(kind){events.push('authorize:'+kind);return options.deny!==kind},
  async send(kind,request){
   events.push('simulate:'+kind);
   // A lost acknowledgement is simulated after applying a fictional change.
   let ack;
   if(kind==='create-version'){
    assert.equal(surface.publicEnabled,false);
    const metadata=JSON.parse(await request.form.get('metadata').text());
    limitedBindings=metadata.bindings.map(b=>b.type==='inherit'?{name:b.name,type:'secret_text'}:b);
    limitedVersion={id:limited,number:6,urls:[],created_on:new Date(now).toISOString(),main_module:moduleName,compatibility_date:metadata.compatibility_date,compatibility_flags:metadata.compatibility_flags,cache_options:metadata.cache_options,annotations:metadata.annotations,assets:metadata.assets,modules:[{name:moduleName,content_type:'application/javascript+module',content_base64:Buffer.from(fixtureSource).toString('base64')},{name:'_headers',content_type:'text/plain',content_base64:Buffer.from(assetConfig._headers).toString('base64')}]};
    if(options.badModule)limitedVersion.modules[0].content_base64='YQ==';
    surface=structuredClone(created);ack={id:limited,number:6};
   }else if(kind==='activate-closed'){
    assert.equal(surface.publicEnabled,false);
    surface=structuredClone(activated);currentBindings=structuredClone(limitedBindings);ack=structuredClone(activeDep);
   }else if(kind==='open-limited-route'){
    assert.ok(witness);assert.equal(surface.publicEnabled,false);
    surface.publicEnabled=true;ack={id:workerId,name:spec.worker,subdomain:{enabled:true,previews_enabled:false}};
   }else if(kind==='close-route'){
    surface.publicEnabled=false;surface.previewEnabled=false;ack={id:workerId,name:spec.worker,subdomain:{enabled:false,previews_enabled:false}};
   }else if(kind==='restore-closed'){
    assert.equal(surface.publicEnabled,false);assert.equal(surface.previewEnabled,false);
    surface=structuredClone(restored);currentBindings=structuredClone(priorBindings);ack=structuredClone(restoredDep);
   }else assert.fail('Unexpected fictional operation');
   if(options.lost===kind)throw Error('fictional lost acknowledgement');
   return {success:true,result:ack};
  }
 };
 const make=()=>createLifecycle({io,clock:()=>now,seed,expected,fixturePriorCode:v=>v?.fictional===true});
 const prep=()=>make().prepare({input,pack,revision:input.revision,runId:123});
 const enable=(patch={})=>make().enable({witness,revision:input.revision,runId:123,artifactVerified:true,...patch});
 const close=()=>make().close({witness});
 return {io,make,prep,enable,close,events,ops:()=>events.filter(x=>x.startsWith('simulate:')).map(x=>x.slice(9)),surface:()=>surface,witness:()=>witness,clock:n=>{now=n},corrupt:()=>{limitedVersion.modules[0].content_base64='YQ=='},reads:()=>readCount};
}
(async()=>{
 const originalFetch=global.fetch;
 global.fetch=async()=>{throw Error('OFFLINE_NETWORK_FORBIDDEN')};
 try{
  // Fixture-only code matcher must never be accepted for the real pins.
  assert.throws(()=>createLifecycle({io:{},expected:pins,fixturePriorCode:()=>true}),/FIXTURE_SCOPE/);
  let f=fixture();
  const p=await f.prep();
  assert.equal(p.state,'limited-enrollment-prepared');assert.equal(p.publicEnabled,false);
  assert.deepEqual(f.ops(),['create-version','activate-closed']);
  assert.equal(f.events.at(-1),'save-witness');
  assert.equal((await f.enable()).state,'limited-enrollment-open');
  assert.equal(f.surface().publicEnabled,true);
  assert.equal((await f.close()).state,'initial-developer-enrolled-closed');
  assert.equal(f.surface().publicEnabled,false);
  assert.deepEqual(f.ops(),['create-version','activate-closed','open-limited-route','close-route','restore-closed']);
  assert.ok(f.events.indexOf('simulate:close-route')<f.events.indexOf('simulate:restore-closed'));
  assert.ok(f.events.indexOf('simulate:restore-closed')<f.events.indexOf('registration-after'));
  const oldOps=f.ops();assert.equal((await f.close()).state,'initial-developer-enrolled-closed');assert.deepEqual(f.ops(),oldOps);
  for(const state of ['ready','pending']){
   f=fixture({registration:state});await f.prep();await f.enable();
   assert.equal((await f.close()).state,'limited-enrollment-closed-'+state);
  }
  f=fixture({noSave:true});await assert.rejects(f.prep(),/WITNESS_NOT_SAVED/);assert.equal(f.surface().publicEnabled,false);
  assert.deepEqual(f.ops(),['create-version','activate-closed']);assert.equal(f.witness(),null);
  f=fixture({badModule:true});await assert.rejects(f.prep(),/MODULES/);assert.deepEqual(f.ops(),['create-version']);
  f=fixture({deny:'activate-closed'});await assert.rejects(f.prep(),/AUTHORIZATION/);assert.deepEqual(f.ops(),['create-version']);
  f=fixture({badRegistration:true});await assert.rejects(f.prep(),/REGISTRATION/);assert.deepEqual(f.ops(),[]);
  f=fixture({lost:'create-version'});const instance=f.make();await assert.rejects(instance.prepare({input,pack,revision:input.revision,runId:123}),/RESULT_UNKNOWN_NO_RETRY/);await assert.rejects(instance.prepare({input,pack,revision:input.revision,runId:123}),/REPEAT_NO_RETRY/);assert.deepEqual(f.ops(),['create-version']);
  f=fixture({lost:'activate-closed'});await assert.rejects(f.prep(),/RESULT_UNKNOWN_NO_RETRY/);assert.equal(f.surface().publicEnabled,false);assert.deepEqual(f.ops(),['create-version','activate-closed']);
  for(const patch of [{artifactVerified:false},{runId:124},{revision:'e'.repeat(40)}]){
   f=fixture();await f.prep();const n=f.reads();await assert.rejects(f.enable(patch),/WITNESS_ARTIFACT/);assert.equal(f.reads(),n);assert.equal(f.surface().publicEnabled,false);
  }
  f=fixture();await f.prep();f.clock(from+900001);await assert.rejects(f.enable(),/WINDOW/);assert.equal(f.surface().publicEnabled,false);
  f=fixture();await f.prep();f.corrupt();await assert.rejects(f.enable(),/LIMITED_MODULES/);assert.equal(f.surface().publicEnabled,false);
  f=fixture({lost:'open-limited-route'});await f.prep();await assert.rejects(f.enable(),/RESULT_UNKNOWN_NO_RETRY/);assert.equal(f.surface().publicEnabled,true);assert.equal((await f.close()).state,'initial-developer-enrolled-closed');
  f=fixture({lost:'close-route'});await f.prep();await f.enable();await assert.rejects(f.close(),/RESULT_UNKNOWN_NO_RETRY/);assert.equal(f.surface().publicEnabled,false);assert.ok(!f.ops().includes('restore-closed'));
  f=fixture({lost:'restore-closed'});await f.prep();await f.enable();await assert.rejects(f.close(),/RESULT_UNKNOWN_NO_RETRY/);assert.equal(f.surface().publicEnabled,false);
  const before=f.ops();assert.equal((await f.close()).state,'initial-developer-enrolled-closed');assert.deepEqual(f.ops(),before);
  f=fixture();await f.prep();await f.enable();f.surface().cronEmpty=false;await assert.rejects(f.close(),/SURFACE/);assert.equal(f.surface().publicEnabled,false);assert.ok(!f.ops().includes('restore-closed'));
  console.log('GEN140 in-memory lifecycle: prepare/enable/close, audit states, stale or absent evidence, tamper, deny, lost acknowledgement, protective closure and readback-only recovery PASS');
 }finally{global.fetch=originalFetch}
})().catch(e=>{console.error(e);process.exitCode=1});
