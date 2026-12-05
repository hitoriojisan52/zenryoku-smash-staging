'use strict';
// Offline package/metadata builder. No credentials are printed or persisted.
// Real API upload, observed version reconciliation and publication are separate.
const crypto=require('node:crypto'),path=require('node:path').posix;
const {spec,prepareProductionInitializationSources,prepareInitialIdentity,validateProductionTarget}=require('./app-native-production-target.cjs');
const base='d1-staging/app-native/';
const paths={worker:'business-stage-worker.mjs',auth:'auth-bff.mjs',live:'d1-live-transport.js',registration:'d1-registration-transport.js',marker:'business-stage-marker.sql',tabs:'rich-menu-tabs.mjs',messaging:'line-messaging.mjs'};
const entry=base+'production-initialization-worker.generated.mjs';
const closedEntry='production-closed.mjs';
const stop=c=>{throw Error('PRODUCTION_INIT_PACKAGE_NO_GO_'+c)};
const hash=v=>crypto.createHash('sha256').update(v).digest('hex');
const closedCode="export default {fetch:()=>new Response(JSON.stringify({ok:false,error:'production_not_approved'}),{status:503,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}}),scheduled:()=>{throw Error('PRODUCTION_NOT_APPROVED')}};\n";
function closedPackage(){
 return {main:closedEntry,modules:{[closedEntry]:closedCode},metadata:{main_module:closedEntry,compatibility_date:'2026-11-24',observability:{enabled:false},bindings:[]}};
}
function packageSources(input,read){
 if(typeof read!=='function')stop('SOURCE_READER');
 const readText=p=>{const v=read(p);if(typeof v!=='string'||!v.length)stop('SOURCE_MISSING');return v;};
 const src=Object.fromEntries(Object.entries(paths).map(([k,p])=>[k,readText(base+p)]));
 const g=prepareProductionInitializationSources(input,src,readText(base+'setup-screen.mjs'));
 const generated={
  [entry]:g.worker,
  [base+'production-initialization-auth.generated.mjs']:g.auth,
  [base+'production-initialization-screen.generated.mjs']:g.screen,
  [base+'production-rich-menu-tabs.generated.mjs']:g.tabs,
  [base+'production-rich-menu.generated.mjs']:g.menus,
  [base+'production-line-messaging.generated.mjs']:g.messaging
 };
 // Retain the original directory structure, including phase39 dependencies.
 // Reject arbitrary external imports, generated-name drift and traversal.
 const modules={},visit=p=>{
  if(Object.hasOwn(modules,p))return;
  if(!/^d1-staging\/[a-zA-Z0-9_./-]+\.mjs$/.test(p)||path.normalize(p)!==p||p.includes('/../'))stop('MODULE_PATH');
  if(p.endsWith('.generated.mjs')&&!Object.hasOwn(generated,p))stop('GENERATED_MODULE');
  const source=generated[p]??readText(p);modules[p]=source;
  // Existing modules use top-level static ESM imports/exports. Node import in
  // regression tests separately proves that the resulting graph resolves.
  for(const m of source.matchAll(/^(?:import\s+(?:[^'"\n;]*?\s+from\s*)?|export\s+(?:\*|\{[^}\n]*\})\s+from\s*)['"]([^'"]+)['"]/gm)){
   const name=m[1];if(!/^\.\.?\/[A-Za-z0-9_./-]+\.mjs$/.test(name))stop('MODULE_IMPORT');
   visit(path.normalize(path.join(path.dirname(p),name)));
  }
 };
 visit(entry);
 if(Object.keys(generated).some(p=>!Object.hasOwn(modules,p)))stop('GENERATED_UNREACHABLE');
 if(Object.keys(modules).length>160||Object.values(modules).reduce((n,s)=>n+Buffer.byteLength(s),0)>3*1024*1024)stop('MODULE_BUDGET');
 const digest=hash(JSON.stringify(Object.entries(modules).sort().map(([p,s])=>[p,hash(s)])));
 return {main:entry,modules,digest};
}
function prepareInitializationPackage({input,line,ownerLineUserId,seed,lineSecret,mode,from,until,now=Date.now(),read}={}){
 const target=validateProductionTarget(input);
 if(!['active','recovery'].includes(mode)||!Number.isSafeInteger(from)||!Number.isSafeInteger(until)||from!==Math.floor(now/1000)||until<=from||until-from>1800)stop('WINDOW');
 if(!/^[A-Za-z0-9_-]{43,128}$/.test(seed||'')||!/^(\S){16,128}$/.test(lineSecret||'')||seed===lineSecret)stop('PRIVATE_CONFIG');
 const identity=prepareInitialIdentity(input,line,{ownerLineUserId});
 const derive=s=>crypto.createHmac('sha256',seed).update('zs-app-production-'+s+'-v1').digest('hex');
 const pack=packageSources(input,read);
 const plain={APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'false',APP_NATIVE_SETUP_ENABLED:'true',APP_NATIVE_BFF_ORIGIN:target.origin,LINE_LOGIN_CHANNEL_ID:target.loginChannelId,ZS_APP_PRODUCTION_REVISION:target.revision,ZS_APP_PRODUCTION_SETUP_MODE:mode,ZS_APP_PRODUCTION_INITIALIZATION_ENABLED:'true',ZS_APP_PROD_INIT_FROM:String(from),ZS_APP_PROD_INIT_UNTIL:String(until)};
 const secrets={APP_NATIVE_LINE_CHANNEL_SECRET:lineSecret,APP_NATIVE_AUTH_KEY_HEX:derive('auth-encryption'),APP_NATIVE_AUDIT_HMAC_KEY:derive('audit'),PHASE39_BOOTSTRAP_KEY:derive('bootstrap'),PHASE39_BOOTSTRAP_SUB_SHA256:identity.PHASE39_BOOTSTRAP_SUB_SHA256};
 const bindings=[{name:'APP_NATIVE_BFF_DB',type:'d1',id:target.databaseId},...Object.entries(plain).map(([name,text])=>({name,type:'plain_text',text})),...Object.entries(secrets).map(([name,text])=>({name,type:'secret_text',text})),{name:'ZS_APP_PROD_INIT_RATE',type:'ratelimit',namespace_id:'51701',simple:{limit:20,period:60}}];
 return {...pack,metadata:{main_module:pack.main,compatibility_date:'2026-11-24',observability:{enabled:false},bindings},window:{from,until},closed:closedPackage()};
}
function verifyQuota(q,now=Date.now()){
 const at=Date.parse(q?.observedAt);
 if(q?.withinReserve!==true||!Number.isFinite(at)||at>now||now-at>300000||q.day!==new Date(now).toISOString().slice(0,10)||![q.rowsRead,q.rowsWritten].every(v=>Number.isSafeInteger(v)&&v>=0)||q.rowsRead+50000>=3500000||q.rowsWritten+2000>=70000)stop('QUOTA');
 return true;
}
// The existing 30-minute runtime bound is unchanged. Reserve enough of
// that same immutable window for the next steps; a delay never extends it.
// These are conservative preparation deadlines, not permission to publish.
const windowReserve=Object.freeze({create:1500,activate:1200,publish:900});
function assertInitializationWindow(pack,now,stage){
 const min=windowReserve[stage],w=pack?.window,bindings=pack?.metadata?.bindings;
 if(!Object.hasOwn(windowReserve,stage)||!Number.isFinite(now)||!Number.isSafeInteger(w?.from)||!Number.isSafeInteger(w?.until)||w.from<1000000000||w.until>9999999999||w.until<=w.from||w.until-w.from>1800||!Array.isArray(bindings))stop('WINDOW');
 const exact=(name,text)=>{const found=bindings.filter(b=>b.name===name);return found.length===1&&found[0].type==='plain_text'&&found[0].text===text};
 if(!exact('ZS_APP_PROD_INIT_FROM',String(w.from))||!exact('ZS_APP_PROD_INIT_UNTIL',String(w.until))||!exact('APP_NATIVE_BUSINESS_ENABLED','false')||!exact('ZS_APP_PRODUCTION_INITIALIZATION_ENABLED','true')||!exact('ZS_APP_PRODUCTION_SETUP_MODE','active'))stop('WINDOW_BINDINGS');
 const seconds=Math.floor(now/1000);
 if(seconds<w.from||seconds>=w.until||w.until-seconds<min)stop('WINDOW_TOO_SHORT');
 return true;
}
// A secret-keyed package commitment allows a later run to reconstruct the
// exact initial package without storing its bindings, LINE data or secrets.
// Only issue the witness after successful API readback; the later workflow
// must independently verify its originating run, not accept arbitrary JSON.
function buildVersionWitness({pack,revision,targetHash,versionId,seed,runId,predecessorVersionHash}={}){
 const hex=(v,n)=>typeof v==='string'&&v.length===n&&/^[a-f0-9]+$/.test(v);
 if(!hex(revision,40)||!hex(targetHash,64)||!hex(pack?.digest,64)||typeof versionId!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(versionId)||!Number.isSafeInteger(runId)||runId<1||!/^[A-Za-z0-9_-]{43,128}$/.test(seed||''))stop('VERSION_WITNESS');
 assertInitializationWindow(pack,pack.window.from*1000,'create');
 if(pack.metadata.bindings.filter(b=>b.name==='ZS_APP_PRODUCTION_REVISION'&&b.type==='plain_text'&&b.text===revision).length!==1||pack.metadata.bindings.filter(b=>b.name==='ZS_APP_PRODUCTION_REVISION').length!==1)stop('VERSION_WITNESS_REVISION');
 const moduleDigest=hash(JSON.stringify(Object.entries(pack.modules).sort().map(([p,src])=>[p,hash(src)])));
 if(moduleDigest!==pack.digest)stop('VERSION_WITNESS_PACKAGE');
 const versionHash=hash('zs-prod-version-v1\n'+versionId);
 if(predecessorVersionHash!==undefined&&(!hex(predecessorVersionHash,64)||predecessorVersionHash===versionHash))stop('VERSION_WITNESS_PREDECESSOR');
 const witness={kind:predecessorVersionHash===undefined?'zs-prod-closed-version-witness-v1':'zs-prod-recovered-version-witness-v2',revision,targetHash,runId,versionHash,packageDigest:pack.digest,window:{from:pack.window.from,until:pack.window.until},...(predecessorVersionHash===undefined?{}:{predecessorVersionHash})};
 const commitment=crypto.createHmac('sha256',seed).update('zs-prod-version-witness-v1\n'+JSON.stringify(witness)+'\n'+JSON.stringify(pack.metadata)).digest('hex');
 return Object.freeze({...witness,commitment});
}
function verifyVersionWitness(witness,input){
 const expected=buildVersionWitness({...input,predecessorVersionHash:witness?.predecessorVersionHash});
 if(!witness||Object.keys(witness).length!==Object.keys(expected).length||Object.keys(expected).some(k=>k==='window'?witness.window?.from!==expected.window.from||witness.window?.until!==expected.window.until||Object.keys(witness.window).length!==2:witness[k]!==expected[k]))stop('VERSION_WITNESS_MISMATCH');
 return true;
}
// Bind closed activation to its verified deployment and original version.
// A separate successful-run readback is still required before publication.
function buildActivationWitness({versionWitness,deploymentHash,seed,runId}={}){
 const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
 if(!['zs-prod-closed-version-witness-v1','zs-prod-recovered-version-witness-v2'].includes(versionWitness?.kind)||!hex(versionWitness.commitment)||!hex(deploymentHash)||!Number.isSafeInteger(runId)||runId<=versionWitness.runId||!/^[A-Za-z0-9_-]{43,128}$/.test(seed||''))stop('ACTIVATION_WITNESS');
 const value={kind:'zs-prod-closed-activation-witness-v1',versionWitness:structuredClone(versionWitness),deploymentHash,runId};
 return Object.freeze({...value,commitment:crypto.createHmac('sha256',seed).update('zs-prod-activation-witness-v1\n'+JSON.stringify(value)).digest('hex')});
}
function verifyActivationWitness(value,input){
 const expected=buildActivationWitness(input);
 if(!value||JSON.stringify(value)!==JSON.stringify(expected))stop('ACTIVATION_WITNESS_MISMATCH');
 return true;
}
// A standard PUT creates and deploys one version in the same successful
// run. Preserve a distinct HMAC witness, never forge a second activation.
function buildStandardDeploymentWitness({pack,result,seed,runId,publicationRecordId,closureRecordId}={}){
 const hex=(v,n)=>typeof v==='string'&&v.length===n&&/^[a-f0-9]+$/.test(v);
 if(result?.state!=='standard-closed-deployment-verified'||result.publicationAllowed!==false||result.registrationVerified!==false||!hex(result.revision,40)||!['targetHash','packageDigest','retainedVersionHash','versionHash','deploymentHash'].every(k=>hex(result[k],64))||result.retainedVersionHash===result.versionHash||!Number.isSafeInteger(runId)||runId<1||![publicationRecordId,closureRecordId].every(v=>Number.isSafeInteger(v)&&v>0)||publicationRecordId===closureRecordId||!/^[A-Za-z0-9_-]{43,128}$/.test(seed||'')||pack?.digest!==result.packageDigest||result.window?.from!==pack.window?.from||result.window?.until!==pack.window?.until||pack.window.until-pack.window.from!==1800)stop('STANDARD_WITNESS');
 assertInitializationWindow(pack,pack.window.from*1000,'create');
 if(hash(JSON.stringify(Object.entries(pack.modules).sort().map(([p,src])=>[p,hash(src)])))!==pack.digest||pack.metadata.bindings.filter(b=>b.name==='ZS_APP_PRODUCTION_REVISION'&&b.type==='plain_text'&&b.text===result.revision).length!==1)stop('STANDARD_WITNESS_PACKAGE');
 const value={kind:'zs-prod-standard-closed-deployment-witness-v1',revision:result.revision,targetHash:result.targetHash,runId,publicationRecordId,closureRecordId,versionHash:result.versionHash,retainedVersionHash:result.retainedVersionHash,deploymentHash:result.deploymentHash,packageDigest:result.packageDigest,window:{from:pack.window.from,until:pack.window.until}};
 return Object.freeze({...value,commitment:crypto.createHmac('sha256',seed).update('zs-prod-standard-deployment-witness-v1\n'+JSON.stringify(value)+'\n'+JSON.stringify(pack.metadata)).digest('hex')});
}
function verifyStandardDeploymentWitness(witness,{pack,seed,revision,targetHash,versionHash,retainedVersionHash,deploymentHash,runId,publicationRecordId,closureRecordId}={}){
 const value=buildStandardDeploymentWitness({pack,seed,runId,publicationRecordId,closureRecordId,result:{state:'standard-closed-deployment-verified',publicationAllowed:false,registrationVerified:false,revision,targetHash,versionHash,retainedVersionHash,deploymentHash,packageDigest:pack?.digest,window:pack?.window}});
 if(!witness||JSON.stringify(witness)!==JSON.stringify(value))stop('STANDARD_WITNESS_MISMATCH');
 return true;
}
function deploymentCommitment(id){
 if(typeof id!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))stop('DEPLOYMENT_ID');
 return hash('zs-prod-deployment-v1\n'+id);
}
// Diagnostic only: no decision here grants a permit, retries an unknown
// mutation, deletes a version, resets a window or authorizes registration.
function classifyInitializationRecovery({targetVerified,publicEnabled,previewEnabled,otherRoutesEmpty,cronEmpty,versionState,deploymentState,resultUnknown,window,now}={}){
 const noGo=reason=>({state:reason,mutationAllowed:false,publicationAllowed:false});
 if(targetVerified!==true||typeof publicEnabled!=='boolean'||typeof previewEnabled!=='boolean')return noGo('target-unverified');
 if(publicEnabled||previewEnabled)return noGo('close-route-before-any-other-operation');
 if(otherRoutesEmpty!==true||cronEmpty!==true)return noGo('route-inventory-unverified');
 if(resultUnknown!==false||!['empty','exact','unknown'].includes(versionState)||!['none','exact','unknown'].includes(deploymentState)||versionState==='unknown'||deploymentState==='unknown')return noGo('read-only-reconciliation-required');
 if(versionState==='empty'&&deploymentState==='none')return noGo('never-created');
 if(versionState!=='exact'||!Number.isFinite(now)||!Number.isSafeInteger(window?.from)||!Number.isSafeInteger(window?.until)||window.until-window.from!==1800||Math.floor(now/1000)<window.from)return noGo('read-only-reconciliation-required');
 const remaining=window.until-Math.floor(now/1000);
 if(remaining<=(deploymentState==='none'?1199:899))return noGo('expired-or-insufficient-window-recovery-approval-required');
 return noGo(deploymentState==='none'?'closed-version-awaits-deployment-permit':'closed-deployment-awaits-publication-permit');
}
// Pure state decision: never reopen a possibly changed worker; a lost response
// requires readback. Closure is not a database restore and cannot erase commits.
function nextDeploymentAction({mode,revision,observed,approval,quota,now=Date.now()}={}){
 if(!['deploy','inspect','close'].includes(mode)||!/^[a-f0-9]{40}$/.test(revision||'')||observed?.revision!==revision||observed?.targetVerified!==true||observed?.exclusive!==true||observed?.previewEnabled!==false||observed?.routesEmpty!==true||observed?.cronEmpty!==true||observed?.freePlan!==true)stop('TARGET_STATE');
 if(mode==='inspect')return 'inspect-only';
 if(mode==='close'){
  if(approval!=='production-initialization-close'||!['initialization','closed'].includes(observed.codeState))stop('CLOSE_SCOPE');
  return observed.publicEnabled===true?'disable-public-route':observed.publicEnabled===false&&observed.codeState==='initialization'?'upload-closed-only':observed.publicEnabled===false&&observed.codeState==='closed'?'verify-closed':'inspect-only';
 }
 if(approval!=='production-initialization-deploy'||observed.publicEnabled!==false||observed.codeState!=='empty'||observed.schemaVerified!==true||observed.ownerVerified!==true||observed.lineTargetVerified!==true||observed.receiptVerified!==true)stop('DEPLOY_SCOPE');
 verifyQuota(quota,now);
 return 'upload-initialization-closed-route';
}
module.exports={packageSources,prepareInitializationPackage,closedPackage,verifyQuota,nextDeploymentAction,assertInitializationWindow,buildVersionWitness,verifyVersionWitness,buildActivationWitness,verifyActivationWitness,deploymentCommitment,classifyInitializationRecovery,buildStandardDeploymentWitness,verifyStandardDeploymentWitness};
