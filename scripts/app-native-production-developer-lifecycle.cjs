'use strict';
// GEN139 — lifecycle orchestration. The caller MUST supply the existing
// production authorization, quota and bounded REST adapter. No direct
// provider call, credential reading or standalone entrypoint in this module.
const crypto=require('node:crypto');
const {spec}=require('./app-native-production-target.cjs');
const {versionHash,targetHash}=require('./app-native-production-version-reset.cjs');
const {deploymentCommitment}=require('./app-native-production-initialization-package.cjs');
const {expectedVersionHash,expectedDeploymentHash,betaObservation,exactStaticHeaders}=require('./app-native-production-normal-code-proof.cjs');
const {assetConfig}=require('./native-receipt-pdf-assets.cjs');
const {versionChecks,checkBindings}=require('./app-native-production-normal-readback.cjs');
const {verifyStandardDeploymentList}=require('./app-native-production-initialization-transport.cjs');
const {prepareLimitedVersion,verifyLimitedVersion,deploymentRequest,normalized,secretNames,moduleName}=require('./app-native-production-developer-package.cjs');
const fail=c=>{throw Error('PRODUCTION_DEVELOPER_LIFECYCLE_NO_GO_'+c)};
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s);
const hex=(s,n=64)=>typeof s==='string'&&new RegExp('^[a-f0-9]{'+n+'}$').test(s);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const hash=v=>crypto.createHash('sha256').update(v).digest('hex');
const exactKeys=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const pins=Object.freeze({targetHash,versionHash:expectedVersionHash,deploymentHash:expectedDeploymentHash});
const success=b=>b?.success===true&&(b.errors==null||Array.isArray(b.errors)&&b.errors.length===0);
function page(b,n,required=false){
 const p=b?.result_info;
 if(p===undefined&&!required)return;
 if(!p||typeof p!=='object'||Array.isArray(p)||!Object.hasOwn(p,'total_count')&&!(p.page===1&&p.count===n&&p.total_pages===1))fail('PAGINATION');
 for(const [k,value] of Object.entries({page:1,count:n,total_count:n,total_pages:1}))if(Object.hasOwn(p,k)&&p[k]!==value)fail('PAGINATION');
 if(Object.hasOwn(p,'per_page')&&(!Number.isSafeInteger(p.per_page)||p.per_page<n||p.per_page>100))fail('PAGINATION');
}
function inventory(s,expected=pins){
 const a=s?.versions?.result,d=s?.deployments?.result?.deployments;
 if(!success(s?.versions)||!success(s?.deployments)||!Array.isArray(a)||![4,5].includes(a.length)||!Array.isArray(d)||![3,4,5].includes(d.length))fail('INVENTORY');
 page(s.versions,a.length,true);page(s.deployments,d.length);
 const versions=a.map(v=>{
  if(!uuid(v?.id)||![2,3,4,5,6].includes(v.number)||v.urls!==undefined&&(!Array.isArray(v.urls)||v.urls.length))fail('VERSION_HISTORY');
  return {id:v.id,number:v.number};
 }).sort((x,y)=>x.number-y.number);
 if(new Set(versions.map(v=>v.id)).size!==a.length||!same(versions.map(v=>v.number),a.length===4?[2,3,4,5]:[2,3,4,5,6]))fail('VERSION_HISTORY');
 const ids=new Map(versions.map(v=>[v.number,v.id])),priorId=ids.get(5),limitedId=ids.get(6)||null;
 if(versionHash(priorId)!==expected.versionHash)fail('PRIOR_VERSION');
 const deployments=d.map(v=>{
  const id=v?.versions?.[0]?.version_id;
  const known=versions.find(x=>x.id===id);
  if(!known)fail('DEPLOYMENT_HISTORY');
  verifyStandardDeploymentList({success:true,result:{deployments:[v]}},id);
  return {id:v.id,number:known.number,versionId:id,created_on:v.created_on};
 });
 if(new Set(deployments.map(v=>v.id)).size!==d.length||deployments.some((v,i)=>i&&Date.parse(v.created_on)>Date.parse(deployments[i-1].created_on)))fail('DEPLOYMENT_HISTORY');
 const shape=deployments.map(v=>v.number);
 if(!same(shape,[5,4,3])&&!same(shape,[6,5,4,3])&&!same(shape,[5,6,5,4,3])||!limitedId&&d.length!==3)fail('DEPLOYMENT_HISTORY');
 const original=deployments.slice(-3);
 if(deploymentCommitment(original[0].id)!==expected.deploymentHash)fail('PRIOR_DEPLOYMENT');
 const oldHistory=hash(JSON.stringify({versions:versions.slice(0,4),deployments:original}));
 const allHistory=hash(JSON.stringify({versions,deployments}));
 return {priorId,limitedId,activeId:deployments[0].versionId,activeDeploymentId:deployments[0].id,versionCount:versions.length,deploymentCount:deployments.length,oldHistory,allHistory,activationId:deployments.find(x=>x.number===6)?.id??null};
}
function checkIdentity(s,expected=pins){
 if(s?.targetHash!==expected.targetHash||typeof s.publicEnabled!=='boolean'||typeof s.previewEnabled!=='boolean'||!hex(s.workerId,32))fail('TARGET');
 return inventory(s,expected);
}
function checkSurface(s,expected=pins){
 const i=checkIdentity(s,expected);
 if(s.otherRoutesEmpty!==true||s.cronEmpty!==true||s.observabilityDisabled!==true||s.logpushDisabled!==true)fail('SURFACE');
 return i;
}
function closed(s,expected=pins){
 const x=checkSurface(s,expected);
 if(s.publicEnabled!==false||s.previewEnabled!==false)fail('CLOSURE');
 return x;
}
function priorCode(v,id){
 const fields=versionChecks(v,id);
 return Object.entries(fields).every(([k,x])=>['moduleCount','moduleName','moduleType','codeDigest'].includes(k)||x==='match')&&exactStaticHeaders(v,betaObservation(v));
}
function bindingDigest(bindings,secrets){
 const b=normalized(bindings);
 if(!Array.isArray(secrets)||secrets.some(x=>x?.type!=='secret_text')||!same(secrets.map(x=>x.name).sort(),secretNames)||!same(b.filter(x=>x.type==='secret_text').map(x=>x.name).sort(),secretNames))fail('SECRETS');
 return hash(JSON.stringify(b));
}
const witnessKeys=['kind','revision','runId','targetHash','priorVersionHash','priorDeploymentHash','limitedVersionHash','activationDeploymentHash','oldHistory','priorBindingDigest','limitedBindingDigest','packageDigest','packageBytes','from','until','commitment'];
function signWitness(value,seed){
 if(!/^[A-Za-z0-9_-]{43,128}$/.test(seed||''))fail('WITNESS_KEY');
 return crypto.createHmac('sha256',seed).update('zs-prod-developer-lifecycle-v1\n'+JSON.stringify(value)).digest('hex');
}
function createWitness({revision,runId,expected=pins,inv,priorBindingDigest,limitedBindingDigest,packageDigest,packageBytes,from,until,seed}){
 const value={kind:'zs-prod-developer-lifecycle-v1',revision,runId,targetHash:expected.targetHash,priorVersionHash:expected.versionHash,priorDeploymentHash:expected.deploymentHash,limitedVersionHash:versionHash(inv.limitedId),activationDeploymentHash:deploymentCommitment(inv.activationId),oldHistory:inv.oldHistory,priorBindingDigest,limitedBindingDigest,packageDigest,packageBytes,from,until};
 return Object.freeze({...value,commitment:signWitness(value,seed)});
}
function verifyWitness(w,seed,expected=pins){
 if(!exactKeys(w,witnessKeys)||w.kind!=='zs-prod-developer-lifecycle-v1'||!hex(w.revision,40)||!Number.isSafeInteger(w.runId)||w.runId<1||w.targetHash!==expected.targetHash||w.priorVersionHash!==expected.versionHash||w.priorDeploymentHash!==expected.deploymentHash||!['limitedVersionHash','activationDeploymentHash','oldHistory','priorBindingDigest','limitedBindingDigest','packageDigest','commitment'].every(k=>hex(w[k]))||w.limitedVersionHash===w.priorVersionHash||!Number.isSafeInteger(w.packageBytes)||w.packageBytes<1||w.packageBytes>8*1024*1024||!Number.isSafeInteger(w.from)||!Number.isSafeInteger(w.until)||w.until-w.from!==1800000||w.from%1000!==0)fail('WITNESS');
 // Canonical property order, independent of comment JSON field ordering.
 const value=Object.fromEntries(witnessKeys.slice(0,-1).map(k=>[k,w[k]]));
 if(!crypto.timingSafeEqual(Buffer.from(signWitness(value,seed),'hex'),Buffer.from(w.commitment,'hex')))fail('WITNESS');
 return true;
}
// The enable job reconstructs only the exact immutable package witness.
// Never trust an artifact solely because its filename matches.
function verifyLimitedWitness(r,w,s,id,now){
 const v=r?.version,c=v?.assets?.config,at=Date.parse(v?.created_on),mods=v?.modules;
 if(v?.id!==id||versionHash(id)!==w.limitedVersionHash||v.number!==6||!Array.isArray(v.urls)||v.urls.length||!Number.isFinite(at)||at<w.from||at>now||v.main_module!==moduleName||v.compatibility_date!=='2026-11-24'||v.compatibility_flags!==undefined&&(!Array.isArray(v.compatibility_flags)||v.compatibility_flags.length)||v.cache_options?.enabled!==false||v.annotations?.['workers/tag']!=='zs-developer-closed-'+hash(w.packageDigest+'\n'+w.from+'\n'+w.until).slice(0,40)||!c||!(c.run_worker_first===true||same(c.run_worker_first,['/*']))||c.html_handling!=='none'||c.not_found_handling!=='none'||c.base_path!==undefined&&c.base_path!=='/'||!Array.isArray(mods)||mods.length!==2)fail('LIMITED_VERSION');
 const m=mods.filter(x=>x?.name===moduleName),h=mods.filter(x=>x?.name==='_headers');
 if(m.length!==1||h.length!==1||m[0].content_type!=='application/javascript+module'||typeof m[0].content_base64!=='string'||m[0].content_base64.length!==Math.ceil(w.packageBytes/3)*4||h[0].content_type!=='text/plain'||Buffer.byteLength(assetConfig._headers)!==315||h[0].content_base64!==Buffer.from(assetConfig._headers).toString('base64'))fail('LIMITED_MODULES');
 const bytes=Buffer.from(m[0].content_base64,'base64');
 if(bytes.length!==w.packageBytes||bytes.toString('base64')!==m[0].content_base64||hash(bytes)!==w.packageDigest)fail('LIMITED_MODULES');
 if(s?.settings?.compatibility_date!=='2026-11-24'||bindingDigest(r.bindings,s.secrets)!==w.limitedBindingDigest||bindingDigest(s.settings.bindings,s.secrets)!==w.limitedBindingDigest)fail('LIMITED_BINDINGS');
 const p=new Map(normalized(r.bindings).filter(b=>b.type==='plain_text').map(b=>[b.name,b.text]));
 if(p.get('ZS_APP_PRODUCTION_RELEASE_ENABLED')!=='false'||p.get('ZS_APP_PROD_DEV_ENROLLMENT_ENABLED')!=='true'||p.get('ZS_APP_PROD_DEV_FROM')!==new Date(w.from).toISOString()||p.get('ZS_APP_PROD_DEV_UNTIL')!==new Date(w.until).toISOString()||p.get('ZS_APP_PRODUCTION_REVISION')!==w.revision||p.get('APP_NATIVE_SETUP_ENABLED')!=='false')fail('LIMITED_BINDINGS');
 return true;
}
function routeRequest(workerId,enabled){
 if(!hex(workerId,32)||typeof enabled!=='boolean')fail('ROUTE');
 return {method:'PATCH',path:'workers/workers/'+workerId,body:{subdomain:{enabled,previews_enabled:false}}};
}
function matchesWitness(inv,w){
 return inv.limitedId&&versionHash(inv.limitedId)===w.limitedVersionHash&&inv.activationId&&deploymentCommitment(inv.activationId)===w.activationDeploymentHash&&inv.oldHistory===w.oldHistory;
}
// Adapter contract: observations must be fresh, raw provider readbacks;
// authorizeChange enforces latest main / owner permit / shared exclusivity /
// quota (except existing protective route closure) / same-token REST reserve.
// Unknown writes are terminal. No retry or repeated upload/activation.
function createLifecycle({io,clock=Date.now,seed,expected=pins,report=()=>{},fixturePriorCode}={}){
 if(fixturePriorCode!==undefined&&(expected===pins||expected.targetHash===pins.targetHash||typeof fixturePriorCode!=='function'))fail('FIXTURE_SCOPE');
 const checkCode=fixturePriorCode??priorCode;
 if(!io||!['observe','readVersion','readSettings','authorizeChange','send','verifyRegistration','recordWitness'].every(k=>typeof io[k]==='function'))fail('ADAPTER');
 let used=false;const attempted=new Set();
 const observe=async()=>io.observe();
 const mutation=async(kind,req)=>{
  if(attempted.has(kind))fail('REPEAT_NO_RETRY');
  if(await io.authorizeChange(kind,req)!==true)fail('AUTHORIZATION');
  attempted.add(kind);report('INTENT',{kind});
  let ack;try{ack=await io.send(kind,req)}catch{fail('RESULT_UNKNOWN_NO_RETRY')}
  if(!success(ack))fail('RESULT_UNKNOWN_NO_RETRY');
  report('ACK_NOT_FINAL',{kind});return ack.result;
 };
 const checkPrior=async({input,inv,settingsRequired=true,priorBindingDigest}={})=>{
  const r=await io.readVersion(inv.priorId);
  if(!checkCode(r.version,inv.priorId))fail('PRIOR_CODE');
  const settings=await io.readSettings();
  if(settingsRequired){
   if(input&&!Object.values(checkBindings(input,r.bindings,settings.settings,settings.secrets)).every(x=>x==='match'))fail('PRIOR_BINDINGS');
   const a=bindingDigest(r.bindings,settings.secrets),b=bindingDigest(settings.settings?.bindings,settings.secrets);
   if(settings.settings?.compatibility_date!=='2026-11-24'||a!==b||priorBindingDigest&&a!==priorBindingDigest)fail('PRIOR_BINDINGS');
   return {versionBindings:r.bindings,settings:settings.settings,secrets:settings.secrets,digest:a};
  }
  return {versionBindings:r.bindings,settings:settings.settings,secrets:settings.secrets,digest:bindingDigest(r.bindings,settings.secrets)};
 };
 const phaseWindow=(w,minimum)=>{if(clock()<w.from||w.until-clock()<minimum)fail('WINDOW')};
 async function prepare({input,pack,revision,runId}){
  if(used)fail('REPEAT_NO_RETRY');used=true;
  const before=await observe(),base=closed(before,expected);
  if(base.versionCount!==4||base.deploymentCount!==3||base.activeId!==base.priorId||base.limitedId)fail('BASELINE');
  const original=await checkPrior({input,inv:base});
  const reg=await io.verifyRegistration('before');
  if(reg?.state!=='ready'||reg.registrationPreserved!==true||reg.rowsWritten!==0)fail('REGISTRATION');
  const pre=await observe(),preInv=closed(pre,expected);
  if(preInv.allHistory!==base.allHistory||pre.workerId!==before.workerId)fail('CHANGED');
  const from=Math.floor(clock()/1000)*1000,until=from+1800000;
  const request=prepareLimitedVersion({input,pack,clock,from,until,versionPin:expected.versionHash,deploymentPin:expected.deploymentHash,prior:{id:base.priorId,deploymentId:base.activeDeploymentId,number:5,latest:true,active:true,publicEnabled:false,previewEnabled:false,otherRoutesEmpty:true,cronEmpty:true,codeVerified:true,headersExactMatch:true,registrationPreserved:true,observedAt:clock(),versionBindings:original.versionBindings,settings:original.settings,secrets:original.secrets}});
  phaseWindow(request,1500000);
  const created=await mutation('create-version',{method:request.method,path:request.path,form:request.form});
  if(!uuid(created?.id)||created.number!==6)fail('VERSION_ACK_UNKNOWN_NO_RETRY');
  const staged=await observe(),stagedInv=closed(staged,expected);
  if(stagedInv.oldHistory!==base.oldHistory||stagedInv.versionCount!==5||stagedInv.deploymentCount!==3||stagedInv.activeId!==base.priorId||stagedInv.limitedId!==created.id)fail('CREATE_READBACK');
  const candidate=await io.readVersion(created.id);
  const verified=verifyLimitedVersion({request,pack,version:candidate.version,bindings:candidate.bindings,now:clock()});
  if(verified.codeVerified!==true||verified.headersExactMatch!==true||verified.workerFirst!==true)fail('VERSION_READBACK');
  phaseWindow(request,1200000);
  const activated=await mutation('activate-closed',deploymentRequest({phase:'activate',priorId:base.priorId,limitedId:created.id,activeId:stagedInv.activeId,publicEnabled:staged.publicEnabled,previewEnabled:staged.previewEnabled,verified:true}));
  if(!uuid(activated?.id))fail('ACTIVATION_ACK_UNKNOWN_NO_RETRY');
  verifyStandardDeploymentList({success:true,result:{deployments:[activated]}},created.id);
  const active=await observe(),activeInv=closed(active,expected);
  if(activeInv.oldHistory!==base.oldHistory||activeInv.limitedId!==created.id||activeInv.activeId!==created.id||activeInv.activationId!==activated.id||activeInv.activeDeploymentId!==activated.id||activeInv.deploymentCount!==4)fail('ACTIVATION_READBACK');
  const settings=await io.readSettings();
  if(settings.settings?.compatibility_date!=='2026-11-24'||bindingDigest(settings.settings.bindings,settings.secrets)!==bindingDigest(request.expected,settings.secrets))fail('ACTIVATION_BINDINGS');
  phaseWindow(request,900000);
  const w=createWitness({revision,runId,expected,inv:activeInv,priorBindingDigest:original.digest,limitedBindingDigest:bindingDigest(request.expected,settings.secrets),packageDigest:pack.digest,packageBytes:pack.bytes,from,until,seed});
  verifyWitness(w,seed,expected);
  // The caller must upload this signed witness as an immutable workflow
  // artifact before the separately authorized enable job is allowed to run.
  if(await io.recordWitness(w)!==true)fail('WITNESS_NOT_SAVED');
  return {state:'limited-enrollment-prepared',activeVersion:6,publicEnabled:false,previewEnabled:false,normalPublicationAllowed:false,releaseAllowed:false,from,until,witness:w};
 }
 async function enable({witness:w,revision,runId,artifactVerified}){
  if(used)fail('REPEAT_NO_RETRY');used=true;verifyWitness(w,seed,expected);
  if(w.revision!==revision||w.runId!==runId||artifactVerified!==true)fail('WITNESS_ARTIFACT');
  phaseWindow(w,900000);
  const before=await observe(),inv=closed(before,expected);
  if(!matchesWitness(inv,w)||inv.activeId!==inv.limitedId||inv.deploymentCount!==4)fail('ACTIVATION_WITNESS_CHANGED');
  const r=await io.readVersion(inv.limitedId),settings=await io.readSettings();
  verifyLimitedWitness(r,w,settings,inv.limitedId,clock());
  const again=await observe(),againInv=closed(again,expected);
  if(againInv.allHistory!==inv.allHistory||again.workerId!==before.workerId)fail('CHANGED');
  phaseWindow(w,900000);
  const opened=await mutation('open-limited-route',routeRequest(again.workerId,true));
  if(opened?.id!==again.workerId||opened.name!==spec.worker||opened.subdomain?.enabled!==true||opened.subdomain?.previews_enabled!==false)fail('OPEN_ACK_UNKNOWN_NO_RETRY');
  const last=await observe(),lastInv=checkSurface(last,expected);
  if(last.publicEnabled!==true||last.previewEnabled!==false||lastInv.allHistory!==inv.allHistory||last.workerId!==again.workerId||clock()>=w.until)fail('OPEN_READBACK');
  return {state:'limited-enrollment-open',activeVersion:6,publicEnabled:true,previewEnabled:false,normalPublicationAllowed:false,releaseAllowed:false,from:w.from,until:w.until,witness:w};
 }
 async function close({witness:w}){
  if(used)fail('REPEAT_NO_RETRY');used=true;verifyWitness(w,seed,expected);
  const before=await observe(),pre=checkIdentity(before,expected);
  // Protective route closure comes before quota/DB/audit checks. It is
  // explicitly scoped to the target and signed activation intent. Never
  // restore or expose unknown code; no repeat of an unknown close result.
  if(!matchesWitness(pre,w))fail('ACTIVATION_WITNESS_CHANGED');
  if(before.publicEnabled||before.previewEnabled){
   const ack=await mutation('close-route',routeRequest(before.workerId,false));
   if(ack?.id!==before.workerId||ack.name!==spec.worker||ack.subdomain?.enabled!==false||ack.subdomain?.previews_enabled!==false)fail('CLOSE_ACK_UNKNOWN_NO_RETRY');
  }
  const shut=await observe(),shutInv=checkIdentity(shut,expected);
  if(shut.publicEnabled||shut.previewEnabled||shutInv.allHistory!==pre.allHistory||shut.workerId!==before.workerId)fail('CLOSE_READBACK');
  report('ROUTE_CLOSED',{publicEnabled:false,previewEnabled:false});
  closed(shut,expected); // additional surface anomalies block restore, not protective closure
  if(shutInv.activeId===shutInv.limitedId&&shutInv.deploymentCount===4){
   const p=await checkPrior({inv:shutInv,settingsRequired:false});
   if(p.digest!==w.priorBindingDigest)fail('PRIOR_BINDINGS');
   const again=await observe(),inv=closed(again,expected);
   if(inv.allHistory!==shutInv.allHistory)fail('CHANGED');
   const ack=await mutation('restore-closed',deploymentRequest({phase:'restore',priorId:inv.priorId,limitedId:inv.limitedId,activeId:inv.activeId,publicEnabled:again.publicEnabled,previewEnabled:again.previewEnabled,verified:true}));
   if(!uuid(ack?.id))fail('RESTORE_ACK_UNKNOWN_NO_RETRY');
   verifyStandardDeploymentList({success:true,result:{deployments:[ack]}},inv.priorId);
   const restored=await observe(),r=closed(restored,expected);
   if(!matchesWitness(r,w)||r.activeId!==r.priorId||r.deploymentCount!==5||r.activeDeploymentId!==ack.id||restored.workerId!==shut.workerId)fail('RESTORE_READBACK');
   await checkPrior({inv:r,priorBindingDigest:w.priorBindingDigest});
  }else if(shutInv.activeId===shutInv.priorId&&shutInv.deploymentCount===5){
   // Readback-only recovery after an already successful restore.
   await checkPrior({inv:shutInv,priorBindingDigest:w.priorBindingDigest});
  }else fail('RESTORE_STATE');
  const reg=await io.verifyRegistration('after');
  if(!['ready','pending','enrolled'].includes(reg?.state)||reg.registrationPreserved!==true||reg.rowsWritten!==0)fail('REGISTRATION');
  const final=await observe(),f=closed(final,expected);
  if(!matchesWitness(f,w)||f.activeId!==f.priorId||f.deploymentCount!==5)fail('FINAL_READBACK');
  return {state:reg.state==='enrolled'?'initial-developer-enrolled-closed':'limited-enrollment-closed-'+reg.state,registrationState:reg.state,activeVersion:5,retainedVersions:4,publicEnabled:false,previewEnabled:false,normalPublicationAllowed:false,releaseAllowed:false,rowsRead:reg.rowsRead,rowsWritten:0};
 }
 return Object.freeze({prepare,enable,close});
}
module.exports={createLifecycle,inventory,checkSurface,closed,priorCode,bindingDigest,createWitness,verifyWitness,verifyLimitedWitness,routeRequest,pins};
