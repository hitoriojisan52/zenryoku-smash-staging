'use strict';
// Build an exact candidate upload metadata contract from the existing verified
// stage surface. No network, no dispatch, no standalone entry point.
// Existing secret values are inherited by original version, never read/logged.
const crypto=require('node:crypto');
const stage=require('./app-native-business-stage.cjs');
const {assertTarget}=require('./member-last-access-deployment.cjs');
const {assetConfig}=require('./native-receipt-pdf-assets.cjs');
const {oldFlags,requiredSecrets}=require('./shared-role-stage-package.cjs');
const stop=code=>{throw Error('SHARED_STAGE_BINDINGS_NO_GO_'+code)};
const sha=v=>crypto.createHash('sha256').update(v).digest('hex');
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const revisionOk=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
const cls='SharedCredentialObjectCandidate',name='SHARED_CREDENTIAL_OBJECT',tag='shared-role-sqlite-v1';
const normalize=b=>{
 if(!b||typeof b.name!=='string'||!/^[A-Z][A-Z0-9_]{0,127}$/.test(b.name))stop('BINDING_NAME');
 if(b.type==='plain_text'&&typeof b.text==='string')return {name:b.name,type:b.type,text:b.text};
 if(b.type==='secret_text')return {name:b.name,type:b.type};
 if(b.type==='d1'&&uuid(b.id??b.database_id)&&(!b.id||!b.database_id||b.id===b.database_id))return {name:b.name,type:b.type,id:b.id??b.database_id};
 if(b.type==='durable_object_namespace'&&b.class_name===cls&&b.name===name&&typeof b.namespace_id==='string'&&/^[a-f0-9]{32}$/i.test(b.namespace_id)&&(!b.script_name||b.script_name===stage.NAME)&&!b.dispatch_namespace&&!b.environment)return {name:b.name,type:b.type,class_name:b.class_name,namespace_id:b.namespace_id};
 stop('BINDING_TYPE');
};
const order=rows=>rows.slice().sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);
function normalized(rows){if(!Array.isArray(rows)||!rows.length||rows.length>200)stop('BINDINGS');const v=order(rows.map(normalize));if(new Set(v.map(x=>x.name)).size!==v.length)stop('DUPLICATE');return v}
function same(a,b){return JSON.stringify(a)===JSON.stringify(b)}
function secretNames(rows){return rows.filter(x=>x.type==='secret_text').map(x=>x.name).sort()}
function verifySecrets(rows,secrets){if(!Array.isArray(secrets)||!same(secrets.map(x=>x?.name).sort(),secretNames(rows)))stop('SECRET_NAMES')}
function additions(revision,scope){return [{name:'APP_NATIVE_SHARED_ROLE_ENABLED',type:'plain_text',text:'true'},{name:'ZS_APP_STAGE_SHARED_ROLE_REVISION',type:'plain_text',text:revision},{name:'SHARED_CREDENTIAL_SCOPE',type:'plain_text',text:scope},...requiredSecrets.map(name=>({name,type:'secret_text'})),{name,type:'durable_object_namespace',class_name:cls}];}
// The beta Worker API addresses an immutable ID, not a script name.
const workerIdOk=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
function planStageBindings(c,surface,approval,originalVersion,revision,workerId){
 assertTarget(c);
 if(!workerIdOk(workerId)||!uuid(originalVersion)||!revisionOk(revision)||!uuid(c.id)||!/^[a-f0-9]{32}$/i.test(c.account||''))stop('TARGET_VERSION');
 const liff=stage.liffIdFromSurface(c,surface),receipt=stage.receiptFromSurface(surface);
 if(liff!=='2012771887-50YzlwL5'||!receipt||!stage.masterFromSurface(surface)||!stage.longFromSurface(surface)||!stage.completeFromSurface(surface)||!stage.memberFromSurface(surface)||!stage.guestFromSurface(surface)||stage.notificationValidationFromSurface(surface))stop('LEGACY_SURFACE');
 stage.assertBindings(c,surface,approval,liff,true,true,true,receipt,true,true,true,true);
 const before=normalized(surface.settings.bindings);
 verifySecrets(before,surface.secrets);
 if(oldFlags.some(k=>!before.some(x=>x.name===k&&x.type==='plain_text'&&x.text==='true'))||before.some(x=>x.type==='durable_object_namespace'||x.name.startsWith('SHARED_')||x.name==='APP_NATIVE_SHARED_ROLE_ENABLED'||x.name==='ZS_APP_STAGE_SHARED_ROLE_REVISION'))stop('LEGACY_ONLY');
 const scope='zs-stage-'+sha(c.account+':'+c.id).slice(0,32);
 const preserved=before.filter(x=>!oldFlags.includes(x.name));
 const added=additions(revision,scope);
 // Keep all existing validated feature flags and D1. Only the three retired
 // auth switches disappear. The new DO namespace is allocated by CF, not
 // chosen by the client or pointed at another script.
 const expected=order([...preserved,...added]);
 const digest=sha(JSON.stringify({workerId,originalVersion,revision,before,expected}));
 return {workerId,originalVersion,revision,before,preserved,added,expected,digest,scope,deploymentAllowed:false};
}
function uploadMetadata(c,plan,pdfAssets){
 assertTarget(c);
 if(!plan||plan.deploymentAllowed!==false||!workerIdOk(plan.workerId)||!uuid(plan.originalVersion)||!revisionOk(plan.revision)||!Array.isArray(plan.before)||!Array.isArray(plan.preserved)||!Array.isArray(plan.added)||!Array.isArray(plan.expected)||!same(plan.preserved,plan.before.filter(x=>!oldFlags.includes(x.name)))||!same(order([...plan.preserved,...plan.added]),plan.expected)||plan.digest!==sha(JSON.stringify({workerId:plan.workerId,originalVersion:plan.originalVersion,revision:plan.revision,before:plan.before,expected:plan.expected}))||plan.scope!=='zs-stage-'+sha(c.account+':'+c.id).slice(0,32)||!plan.before.some(x=>x.type==='d1'&&x.name==='APP_NATIVE_BFF_DB'&&x.id===c.id))stop('PLAN');
 if(!same(normalized(plan.before),plan.before)||!same(plan.added,additions(plan.revision,plan.scope))||oldFlags.some(k=>!plan.before.some(x=>x.name===k&&x.type==='plain_text'&&x.text==='true')))stop('PLAN_SHAPE');
 if(!pdfAssets||typeof pdfAssets.jwt!=='string'||pdfAssets.jwt.length>=10000||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(pdfAssets.jwt)||!same(pdfAssets.config,assetConfig))stop('PDF_ASSETS');
 if(typeof c.seed!=='string'||!/^[A-Za-z0-9_-]{43,128}$/.test(c.seed))stop('SEED');
 // Existing isolated stage seed, domain-separated and target-bound. Stable
 // on forward recovery; never regenerate the pepper after activation.
 const derive=label=>crypto.createHmac('sha256',c.seed).update('zs-shared-role-stage-v1:'+plan.scope+':'+label).digest('hex');
 const secrets=Object.fromEntries(requiredSecrets.map(k=>[k,derive(k)]));
 if(new Set(Object.values(secrets)).size!==requiredSecrets.length||stage.metadata(c).bindings.some(x=>x.type==='secret_text'&&Object.values(secrets).includes(x.text)))stop('SECRET_SEPARATION');
 const bindings=plan.preserved.map(x=>x.type==='secret_text'?{name:x.name,type:'inherit',version_id:plan.originalVersion}:x.type==='d1'?{name:x.name,type:x.type,database_id:x.id}:x);
 bindings.push(...plan.added.map(x=>x.type==='secret_text'?{...x,text:secrets[x.name]}:x));
 if(oldFlags.some(k=>bindings.some(x=>x.name===k)))stop('LEGACY_FLAGS');
 // The legacy scripts upload endpoints accept "latest" only, even in
 // strict mode. Exact historical version inheritance requires the documented
 // Workers version JSON endpoint. Do not switch to latest after closure.
 // No auto-deploy. Actual access, observability, strict inheritance semantics,
 // absent migration state and drain still need independent verification.
 const {_headers,...config}=assetConfig;
 return {metadata:{main_module:'worker.mjs',compatibility_date:'2026-11-24',bindings,assets:{jwt:pdfAssets.jwt,config},migrations:{new_tag:tag,new_sqlite_classes:[cls]}},headersModule:{name:'_headers',content_type:'text/plain',content_base64:Buffer.from(_headers,'utf8').toString('base64')},path:'/accounts/'+c.account+'/workers/workers/'+plan.workerId+'/versions',query:'deploy=false',apiContract:'exact-version-json-only',requiredObservability:{enabled:false},deploymentAllowed:false};
}
function verifySharedBindingSurface(plan,surface,expectedNamespace=null){
 if(!plan||!Array.isArray(plan.expected)||plan.deploymentAllowed!==false)stop('PLAN');
 const actual=normalized(surface?.settings?.bindings),ns=actual.find(x=>x.name===name);
 if(!ns||ns.type!=='durable_object_namespace'||(expectedNamespace!==null&&ns.namespace_id!==expectedNamespace))stop('NAMESPACE');
 const projected=actual.map(x=>x.name===name?{name:x.name,type:x.type,class_name:x.class_name}:x);
 if(!same(projected,plan.expected))stop('READBACK');
 verifySecrets(actual,surface.secrets);
 return {namespaceDigest:sha(ns.namespace_id),bindingsDigest:plan.digest,matched:true,activationAllowed:false};
}
// Build the JSON request from the exact offline stage artifact. The returned
// body holds secret values in memory: never log, persist, or stringify this
// envelope for diagnostics. This helper does not perform any network call.
function prepareVersionRequest(c,plan,pdfAssets,bundle){
 const candidate=uploadMetadata(c,plan,pdfAssets);
 if(!bundle||bundle.releaseAllowed!==false||bundle.deploymentAllowed!==false||bundle.revision!==plan.revision||typeof bundle.source!=='string'||!bundle.source.length||bundle.bytes!==Buffer.byteLength(bundle.source)||bundle.bytes>64*1024*1024||bundle.digest!==sha(bundle.source)||!bundle.source.includes(cls)||!bundle.source.includes('ZS_APP_STAGE_SHARED_ROLE_REVISION')||bundle.config?.name!==stage.NAME||bundle.config?.workers_dev!==false||bundle.config?.preview_urls!==false||bundle.config?.compatibility_date!==candidate.metadata.compatibility_date||!same(bundle.config?.observability,candidate.requiredObservability)||!same(bundle.config?.migrations,[{tag,new_sqlite_classes:[cls]}])||!same(bundle.config?.durable_objects?.bindings,[{name,class_name:cls}]))stop('BUNDLE');
 const modules=[{name:candidate.metadata.main_module,content_type:'application/javascript+module',content_base64:Buffer.from(bundle.source,'utf8').toString('base64')},candidate.headersModule];
 const body=JSON.stringify({...candidate.metadata,modules});
 const expected=Object.freeze({workerId:plan.workerId,originalVersion:plan.originalVersion,revision:plan.revision,bindingsDigest:plan.digest,moduleDigests:modules.map(m=>({name:m.name,content_type:m.content_type,digest:sha(Buffer.from(m.content_base64,'base64'))}))});
 return {url:'https://api.cloudflare.com/client/v4'+candidate.path+'?'+candidate.query,method:'POST',contentType:'application/json',body,expected,deploymentAllowed:false};
}
// Exact immutable version metadata/code readback, before any activation.
// A DO namespace may not exist until deploy; do not accept a prebound one.
// This compares names/metadata, NOT secret values, route closure, or drain.
function verifyPreparedVersion(plan,expected,version,detail){
 if(!uuid(version)||version===plan?.originalVersion||detail?.id!==version||!workerIdOk(plan?.workerId)||expected?.workerId!==plan.workerId||expected?.originalVersion!==plan?.originalVersion||expected?.revision!==plan?.revision||expected?.bindingsDigest!==plan?.digest||!Array.isArray(expected.moduleDigests)||expected.moduleDigests.length!==2||!Array.isArray(detail.modules)||detail.modules.length!==2||detail.main_module!=='worker.mjs'||detail.compatibility_date!=='2026-11-24')stop('VERSION_READBACK');
 const modules=detail.modules.map(m=>{
  if(typeof m?.content_base64!=='string'||m.content_base64.length>90*1024*1024)stop('MODULE_READBACK');
  const b=Buffer.from(m.content_base64,'base64');if(b.toString('base64')!==m.content_base64)stop('MODULE_READBACK');
  return {name:m.name,content_type:m.content_type,digest:sha(b)};
 });
 const sortModules=ms=>ms.slice().sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);
 if(!same(sortModules(modules),sortModules(expected.moduleDigests)))stop('MODULE_READBACK');
 const {_headers,...config}=assetConfig;
 if(!same(detail.assets?.config,config)||!same(detail.migrations,{new_tag:tag,new_sqlite_classes:[cls]})||detail.migration_tag!=null||!Array.isArray(detail.urls)||detail.urls.length!==0)stop('VERSION_RESOURCES');
 if(!Array.isArray(detail.bindings))stop('VERSION_BINDINGS');
 const rows=detail.bindings.map(b=>{
  if(b?.name===name){if(b.type!=='durable_object_namespace'||b.class_name!==cls||b.namespace_id!=null||b.script_name!=null||b.environment!=null||b.dispatch_namespace!=null)stop('VERSION_DO');return {name,type:'durable_object_namespace',class_name:cls};}
  return normalize(b);
 });
 if(!same(order(rows),plan.expected))stop('VERSION_BINDINGS');
 return {version,artifactMatched:true,bindingNamesMatched:true,secretValuesVerified:false,drainProven:false,activationAllowed:false};
}
module.exports={planStageBindings,uploadMetadata,verifySharedBindingSurface,prepareVersionRequest,verifyPreparedVersion};
