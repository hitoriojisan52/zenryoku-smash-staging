'use strict';
// #517 GEN10 offline recovery candidate. No fetch, credentials, or deployment.
// Exact existing version and namespace; only a fresh fictional gate/window change.
const {createHash}=require('node:crypto');
const {summarize}=require('./shared-role-isolated-reference-audit.cjs');
const WORKER='5d5a776ed15e45bdbff8d7c4ad6d5ca7',NAME='zenryoku-smash-shared-role-isolated';
const DB='d8155e91-46bc-4399-9a40-4a4b01065df8',VERSION='83037b52-4343-467e-9e9c-8dd2960aa656';
const REV='3403486d08899f038a6e99536c022ff48a0a8f06',DIGEST='b2149899fe4dfc78dfb1144a412ca9178efa45b926a22e28e1af20d0a3501eed';
const CLS='SharedCredentialObjectCandidate',TAG='isolated-shared-role-sqlite-v1',SCOPE='zs-shared-isolated-v1';
const INHERIT=['ISOLATED_AUTH_KEY','ISOLATED_AUDIT_KEY','SHARED_ROLE_SERVICE_KEY','SHARED_CREDENTIAL_PEPPER'];
const NAMES=['ISOLATED_DB','ISOLATED_REVISION','SHARED_CREDENTIAL_SCOPE','SHARED_CREDENTIAL_OBJECT','ISOLATED_GATE_KEY',...INHERIT,'ISOLATED_HTTPS_WINDOW'];
const stop=x=>{throw Error('GEN10_RECOVERY_'+x)};
const hash=x=>createHash('sha256').update(x).digest('hex');
const nsId=x=>typeof x==='string'&&/^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.test(x);
function verifyReferences(worker,namespaces,namespaceInfo,database){
 const s=summarize(worker);
 if(!s.routeClosed||!s.otherTargetChecks||!s.onlySelfReferenceCandidate)stop('REFERENCES');
 if(database?.uuid!==DB||database.name!==NAME+'-d1')stop('DATABASE');
 if(!Array.isArray(namespaces)||namespaceInfo?.page!==1||namespaceInfo.per_page!==100||namespaceInfo.count!==namespaces.length||namespaceInfo.total_count!==namespaces.length||namespaces.length!==1)stop('NAMESPACE_INVENTORY');
 const n=namespaces[0],r=worker.references.durable_objects[0];
 if(!nsId(n?.id)||n.script!==NAME||n.class!==CLS||n.use_sqlite!==true||r.namespace_id!==n.id||r.worker_id!==WORKER||r.worker_name!==NAME)stop('NAMESPACE_IDENTITY');
 return n.id;
}
// Cloudflare's deployment-list contract: the first item serves traffic.
// This one-shot recovery may have only the old and the newly created deployment.
function activeMatches(deployment,id){
 const a=deployment?.deployments;
 if(!Array.isArray(a)||a.length<1||a.length>(id===VERSION?1:2))return false;
 const single=(x,v)=>Array.isArray(x?.versions)&&x.versions.length===1&&x.versions[0]?.version_id===v&&x.versions[0]?.percentage===100;
 return single(a[0],id)&&(a.length===1||single(a[1],VERSION));
}
function plan(input,expectedDigest,updated=null){
 const {worker,namespaces,namespaceInfo,database,version,versions,versionInfo,deployment,gate,now}=input;
 const namespace=verifyReferences(worker,namespaces,namespaceInfo,database);
 if(!updated&&(!Array.isArray(versions)||versionInfo?.page!==1||versionInfo.per_page!==100||versionInfo.count!==1||versionInfo.total_count!==1||versions.length!==1||versions[0]?.id!==VERSION))stop('VERSION_INVENTORY');
 if(!activeMatches(deployment,updated?.id??VERSION))stop('ACTIVE_VERSION');
 if(version?.id!==(updated?.id??VERSION)||version.number!==(updated?2:1)||version.main_module!=='worker.mjs'||version.compatibility_date!=='2026-11-24'||(updated?version.migration_tag!=null&&version.migration_tag!==TAG:version.migration_tag!==TAG)||!Array.isArray(version.urls)||version.urls.length||version.assets!=null||version.containers!=null&&(!Array.isArray(version.containers)||version.containers.length)||version.compatibility_flags!=null&&(!Array.isArray(version.compatibility_flags)||version.compatibility_flags.length)||version.cache_options?.enabled===true||version.limits!=null)stop('VERSION');
 const m=version.modules;
 if(!Array.isArray(m)||m.length!==1||m[0]?.name!=='worker.mjs'||m[0]?.content_type!=='application/javascript+module'||typeof m[0]?.content_base64!=='string')stop('MODULE');
 const bytes=Buffer.from(m[0].content_base64,'base64');
 if(bytes.toString('base64')!==m[0].content_base64||hash(bytes)!==expectedDigest)stop('MODULE_DIGEST');
 const b=version.bindings;
 if(!Array.isArray(b)||b.length!==NAMES.length||new Set(b.map(x=>x?.name)).size!==NAMES.length||NAMES.some(n=>!b.some(x=>x?.name===n)))stop('BINDINGS');
 const get=n=>b.find(x=>x.name===n),d=get('ISOLATED_DB'),o=get('SHARED_CREDENTIAL_OBJECT');
 if(d.type!=='d1'||d.database_id!==DB||d.id!=null&&d.id!==DB||o.type!=='durable_object_namespace'||o.class_name!==CLS||o.namespace_id!=null&&o.namespace_id!==namespace||o.script_name!=null&&o.script_name!==NAME||o.environment!=null||o.dispatch_namespace!=null)stop('RESOURCE_BINDINGS');
 for(const [name,value] of [['ISOLATED_REVISION',REV],['SHARED_CREDENTIAL_SCOPE',SCOPE]])if(get(name).type!=='plain_text'||get(name).text!==value)stop('TEXT_BINDINGS');
 if(['ISOLATED_GATE_KEY',...INHERIT].some(n=>get(n).type!=='secret_text'))stop('SECRET_BINDINGS');
 const old=get('ISOLATED_HTTPS_WINDOW'),parts=typeof old.text==='string'?old.text.split(':'):[];
 if(old.type!=='plain_text'||parts.length!==2||parts.some(x=>!/^\d{13}$/.test(x))||Number(parts[1])-Number(parts[0])!==120000||!Number.isSafeInteger(now)||(!updated&&now<Number(parts[1]))|| (updated&&old.text!==updated.window)||!/^\d{13}$/.test(String(now))||!/^\d{13}$/.test(String(now+120000))||typeof gate!=='string'||!/^[a-f0-9]{64}$/.test(gate))stop('WINDOW');
 // Do not replay migrations; inherit the four old secrets from the exact
 // version. Explicit export preserves the proven existing SQLite class.
 const exp=version.exports;
 if(exp!=null){
  if(typeof exp!=='object'||Array.isArray(exp)||Object.keys(exp).some(k=>k!==CLS&&k!=='default'))stop('EXPORTS');
  const e=exp[CLS],def=exp.default;
  if(e?.type!=='durable-object'||e.storage!=='sqlite'||e.state!=null&&e.state!=='created'||e.container!=null||Object.keys(e).some(k=>!['type','storage','state'].includes(k)))stop('EXPORTS');
  if(def!=null&&(def.type!=='worker'||def.state!=null&&def.state!=='created'||def.cache!=null&&(Object.keys(def.cache).join(',')!=='enabled'||def.cache.enabled!==false)||Object.keys(def).some(k=>!['type','state','cache'].includes(k))))stop('EXPORTS');
 }
 if(updated){if(!exp||exp[CLS]?.type!=='durable-object'||exp[CLS]?.storage!=='sqlite')stop('EXPORTS');return {namespace,verified:true};}
 const window=now+':'+(now+120000);
 const body={main_module:'worker.mjs',compatibility_date:version.compatibility_date,modules:[{name:m[0].name,content_type:m[0].content_type,content_base64:m[0].content_base64}],exports:{default:{type:'worker'},[CLS]:{type:'durable-object',storage:'sqlite'}},bindings:[
  {name:'ISOLATED_DB',type:'d1',database_id:DB},{name:'ISOLATED_REVISION',type:'plain_text',text:REV},{name:'SHARED_CREDENTIAL_SCOPE',type:'plain_text',text:SCOPE},{name:'SHARED_CREDENTIAL_OBJECT',type:'durable_object_namespace',class_name:CLS},
  {name:'ISOLATED_GATE_KEY',type:'secret_text',text:gate},...INHERIT.map(name=>({name,type:'inherit',version_id:VERSION})),{name:'ISOLATED_HTTPS_WINDOW',type:'plain_text',text:window}]};
 return {body,namespace,window,oldVersion:VERSION,offlineOnly:true,deploymentAllowed:false,runtimeAllowed:false};
}
const prepare=input=>plan(input,DIGEST);
if(require.main===module){
 const assert=require('node:assert/strict');
 const id='a'.repeat(32),now=Date.parse('2026-12-07T10:50:00Z'),module=Buffer.from('fictional module only');
 const info={page:1,per_page:100,count:1,total_count:1};
 const input={worker:{id:WORKER,name:NAME,deployed_on:'2026-12-07T10:37:30Z',subdomain:{enabled:false,previews_enabled:false},logpush:false,observability:{enabled:false,logs:{enabled:false},traces:{enabled:false}},tail_consumers:[],tags:['zs-shared-role-isolated-20261206'],references:{dispatch_namespace_outbounds:[],domains:[],durable_objects:[{worker_id:WORKER,worker_name:NAME,namespace_id:id}],queues:[],workers:[]}},namespaces:[{id,script:NAME,class:CLS,use_sqlite:true}],namespaceInfo:{...info},database:{uuid:DB,name:NAME+'-d1'},versions:[{id:VERSION}],versionInfo:{...info},deployment:{deployments:[{versions:[{version_id:VERSION,percentage:100}]}]},version:{id:VERSION,number:1,main_module:'worker.mjs',compatibility_date:'2026-11-24',migration_tag:TAG,urls:[],modules:[{name:'worker.mjs',content_type:'application/javascript+module',content_base64:module.toString('base64')}],exports:{[CLS]:{type:'durable-object',storage:'sqlite'}},bindings:[{name:'ISOLATED_DB',type:'d1',database_id:DB},{name:'ISOLATED_REVISION',type:'plain_text',text:REV},{name:'SHARED_CREDENTIAL_SCOPE',type:'plain_text',text:SCOPE},{name:'SHARED_CREDENTIAL_OBJECT',type:'durable_object_namespace',class_name:CLS,namespace_id:id},...['ISOLATED_GATE_KEY',...INHERIT].map(name=>({name,type:'secret_text'})),{name:'ISOLATED_HTTPS_WINDOW',type:'plain_text',text:(now-240000)+':'+(now-120000)}]},gate:'b'.repeat(64),now};
 const run=x=>plan(x,hash(module)),p=run(input);
 assert.equal(p.namespace,id);assert.equal(p.deploymentAllowed,false);assert.equal(p.runtimeAllowed,false);assert.equal(p.body.migrations,undefined);assert.equal(p.body.exports[CLS].storage,'sqlite');assert.equal(p.body.modules[0].content_base64,module.toString('base64'));assert.equal(p.body.bindings.filter(x=>x.type==='inherit').length,4);assert.ok(p.body.bindings.filter(x=>x.type==='inherit').every(x=>x.version_id===VERSION));assert.equal(p.window,now+':'+(now+120000));
 assert.throws(()=>prepare(input),/MODULE_DIGEST/);
 for(const [change,reason] of [
  [x=>x.worker.references.workers.push({}),'REFERENCES'],[x=>x.worker.references.durable_objects[0].namespace_id='c'.repeat(32),'NAMESPACE_IDENTITY'],[x=>x.worker.subdomain.enabled=true,'REFERENCES'],[x=>x.namespaces[0].use_sqlite=false,'NAMESPACE_IDENTITY'],[x=>x.namespaces.push(x.namespaces[0]),'NAMESPACE_INVENTORY'],[x=>x.database.uuid='foreign','DATABASE'],[x=>x.versionInfo.total_count=2,'VERSION_INVENTORY'],[x=>x.deployment.deployments[0].versions[0].percentage=50,'ACTIVE_VERSION'],[x=>x.version.modules[0].content_base64='YQ==','MODULE_DIGEST'],[x=>x.version.bindings.push({name:'foreign'}),'BINDINGS'],[x=>x.version.bindings[3].namespace_id='c'.repeat(32),'RESOURCE_BINDINGS'],[x=>x.version.exports[CLS].state='deleted','EXPORTS'],[x=>x.version.exports.other={type:'worker'},'EXPORTS'],[x=>x.version.bindings.at(-1).text=now+':'+(now+120000),'WINDOW']
 ]){const x=structuredClone(input);change(x);assert.throws(()=>run(x),new RegExp('GEN10_RECOVERY_'+reason))}
 const newId='12345678-1234-1234-1234-123456789abc',u=structuredClone(input);
 u.version.id=newId;u.version.number=2;u.version.migration_tag=null;u.version.bindings.at(-1).text=p.window;
 u.version.exports.default={type:'worker',state:'created',cache:{enabled:false}};
 const previous=structuredClone(u.deployment.deployments[0]);u.deployment.deployments.unshift({versions:[{version_id:newId,percentage:100}]});
 const updated={id:newId,window:p.window};
 assert.deepEqual(plan(u,hash(module),updated),{namespace:id,verified:true});
 assert.equal(activeMatches(u.deployment,newId),true);
 assert.equal(activeMatches({deployments:[previous,u.deployment.deployments[0]]},newId),false);
 assert.equal(activeMatches({deployments:[...u.deployment.deployments,previous]},newId),false);
 assert.equal(activeMatches(u.deployment,VERSION),false);
 for(const [change,reason] of [
  [x=>x.deployment.deployments[0].versions[0].percentage=90,'ACTIVE_VERSION'],
  [x=>x.deployment.deployments.reverse(),'ACTIVE_VERSION'],
  [x=>x.deployment.deployments[1].versions[0].version_id=newId,'ACTIVE_VERSION'],
  [x=>x.version.bindings.at(-1).text=(now+1)+':'+(now+120001),'WINDOW'],
  [x=>x.version.exports.default.cache.enabled=true,'EXPORTS'],
  [x=>delete x.version.exports,'EXPORTS'],
  [x=>x.version.modules[0].content_base64='YQ==','MODULE_DIGEST'],
  [x=>x.worker.references.durable_objects[0].namespace_id='c'.repeat(32),'NAMESPACE_IDENTITY']
 ]){const x=structuredClone(u);change(x);assert.throws(()=>plan(x,hash(module),updated),new RegExp('GEN10_RECOVERY_'+reason))}
 console.log('GEN10 offline recovery plan PASS: fixed existing namespace/version, no migration, four fixed-version inherited secrets, new gate/window, no execution');
}
const verifyUpdated=(input,updated)=>{if(!updated||typeof updated.id!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(updated.id)||updated.id===VERSION||typeof updated.window!=='string')stop('NEW_VERSION');return plan(input,DIGEST,updated);};
module.exports={verifyReferences,prepare,verifyUpdated,activeMatches};
