'use strict';
// Read-only reconciliation. It identifies exact observed artifacts and the
// next separately reviewed fixed successor; it never issues a mutation plan.
const crypto=require('node:crypto'),gate=require('./app-native-production-normal-deployment.cjs'),d=require('./production-t01-do-transition.cjs');
const {versionHash}=require('./app-native-production-version-reset.cjs'),{deploymentCommitment}=require('./app-native-production-initialization-package.cjs');
const fail=s=>{throw Error('T01_RECOVERY_'+s)},hex=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s),uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s),hash=s=>crypto.createHash('sha256').update(s).digest('hex');
// GitHub may mask only the literal enclosing braces of these machine JSON
// records. Accept that exact shape, never recover any masked field/value.
// The ordered key list and canonical JSON must match the original emitter.
const logKeys={
 T01_REGISTRATION_ABSENCE_PROOF:['sourceRunId','sourceJobId','sourceExecutionRevision','activeVersion','versionHash','deploymentHash','packageDigest','artifactCount','namespaceAbsent','schemaState','ledgerCertified','rowsWritten','retryAllowed'],
 T01_UPGRADE_SCOPE:['executionRevision','applicationRevision','sourceVersionHash','sourceDeploymentHash','assetDigest'],
 PUBLIC_PACKAGE_VERIFIED:['revision','packageDigest','assetDigest','bytes'],
 PUBLIC_UPLOAD_INTENT:['sourceVersionHash','sourceDeploymentHash','packageDigest','assetDigest','intentAt','activationAt','practiceRewardsTransition','practiceRewardsFrom'],
 PUBLIC_DEPLOY_INTENT:['sourceVersionHash','sourceDeploymentHash','packageDigest','assetDigest','intentAt','activationAt','practiceRewardsTransition','practiceRewardsFrom'],
 PUBLIC_UPLOAD_ACK_NOT_FINAL:['digest'],PUBLIC_DEPLOY_ACK_NOT_FINAL:['digest'],
 T01_DIRECT_REGISTER_INTENT:['sourceVersionHash','sourceDeploymentHash','packageDigest','assetDigest','intentAt','activationAt','practiceRewardsTransition','practiceRewardsFrom'],T01_DIRECT_REGISTER_ACK_NOT_FINAL:['status'],T01_DIRECT_REGISTER_VERIFIED:['versionHash','deploymentHash','packageDigest','namespaceHash'],
 T01_PRODUCTION_ACTIVE_CODE_VERIFIED:['revision','activeVersion','versionHash','deploymentHash','packageDigest','assetDigest','namespaceHash'],
 T01_PRODUCTION_PRE_FENCE_BASELINE:['digest','count','raw'],T01_PRODUCTION_ARCHIVE_BASELINE:['digest','count','raw'],
 T01_PRODUCTION_FENCE_INTENT:['digest','statements'],T01_PRODUCTION_INSTALL_INTENT:['digest','statements'],T01_PRODUCTION_CLEANUP_INTENT:['digest','statements'],
 T01_PRODUCTION_FENCE_ACK_NOT_FINAL:['rowsRead','rowsWritten'],T01_PRODUCTION_INSTALL_ACK_NOT_FINAL:['rowsRead','rowsWritten'],T01_PRODUCTION_CLEANUP_ACK_NOT_FINAL:['rowsRead','rowsWritten']
};
function phaseJson(name,text){
 const masked=text.startsWith('***')&&text.endsWith('***');
 const raw=masked?'{'+text.slice(3,-3)+'}':text;
 if(raw.includes('***'))fail('LOG_MASK');
 let x;try{x=JSON.parse(raw)}catch{fail('LOG_JSON')}
 if(!x||Array.isArray(x)||typeof x!=='object'||JSON.stringify(x)!==raw)fail('LOG_JSON');
 if(!logKeys[name]||JSON.stringify(Object.keys(x))!==JSON.stringify(logKeys[name]))fail('LOG_KEYS');
 return x;
}
function parseAbsenceProof(log,scope){
 const prefix='PRODUCTION_NORMAL_EXECUTION_PHASE T01_REGISTRATION_ABSENCE_PROOF ';
 if(typeof log!=='string'||Buffer.byteLength(log)>2*1024*1024)fail('ABSENCE_LOG');
 const rows=log.split(/\r?\n/).map(l=>l.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,'')).filter(l=>l.startsWith(prefix));
 if(rows.length!==1)fail('ABSENCE_LOG');
 const x=phaseJson('T01_REGISTRATION_ABSENCE_PROOF',rows[0].slice(prefix.length));
 const expected={sourceRunId:scope.sourceRunId,sourceJobId:scope.sourceJobId,sourceExecutionRevision:scope.sourceExecutionRevision,activeVersion:32,versionHash:scope.priorVersionHash,deploymentHash:scope.priorDeploymentHash,packageDigest:scope.priorPackageDigest,artifactCount:1,namespaceAbsent:true,schemaState:'not-installed',ledgerCertified:true,rowsWritten:0,retryAllowed:false};
 if(JSON.stringify(x)!==JSON.stringify(expected)||!hex(x.versionHash)||!hex(x.deploymentHash)||!hex(x.packageDigest))fail('ABSENCE_PROOF');
 return Object.freeze(x);
}
function parse(log,scope){
 if(typeof log!=='string'||Buffer.byteLength(log)>2*1024*1024||![scope?.assetDigest,scope?.priorVersionHash,scope?.priorDeploymentHash].every(hex))fail('LOG');
 const prefix='PRODUCTION_NORMAL_EXECUTION_PHASE ',lines=log.split(/\r?\n/).map(l=>l.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,''));
 if(lines.some(l=>l.startsWith('PRODUCTION_T01_RESULT ')))fail('ALREADY_COMPLETE');
 const seq=['PUBLIC_UPLOAD_INTENT','PUBLIC_UPLOAD_ACK_NOT_FINAL','PUBLIC_DEPLOY_INTENT','PUBLIC_DEPLOY_ACK_NOT_FINAL'];
 const phases=[{},{}],packages=[];
 let received=0,active=null,prior=null,preFence=null,fenceIntent=false,fenceAck=false,installIntent=false,installAck=false,cleanupIntent=false,cleanupAck=false,scopeSeen=false;
 const lookup=(name)=>{const rows=lines.filter(l=>l.startsWith(prefix+name+' '));if(rows.length>1)fail('DUPLICATE');return rows.length?phaseJson(name,rows[0].slice((prefix+name+' ').length)):null;};
 const counters=x=>Number.isSafeInteger(x.rowsRead)&&x.rowsRead>=0&&x.rowsRead<=500000&&Number.isSafeInteger(x.rowsWritten)&&x.rowsWritten>=0&&x.rowsWritten<=10000;
 const plan=x=>hex(x.digest)&&Number.isSafeInteger(x.statements)&&x.statements>=1&&x.statements<=300;
 const run=lookup('T01_UPGRADE_SCOPE');
 if(!run||run.applicationRevision!==scope.applicationRevision||run.sourceVersionHash!==scope.priorVersionHash||run.sourceDeploymentHash!==scope.priorDeploymentHash||run.assetDigest!==scope.assetDigest||run.executionRevision!==scope.sourceExecutionRevision)fail('SOURCE_SCOPE');
 for(const line of lines){
  if(!line.startsWith(prefix))continue;
  const split=line.indexOf(' ',prefix.length);if(split<0)continue;
  const name=line.slice(prefix.length,split),text=line.slice(split+1);
  if(name==='T01_UPGRADE_SCOPE'){if(scopeSeen||packages.length||received)fail('PHASE_ORDER');scopeSeen=true;continue;}
  if(Object.hasOwn(logKeys,name)&&!scopeSeen)fail('PHASE_ORDER');
  if(name==='PUBLIC_PACKAGE_VERIFIED'){
   const x=phaseJson(name,text);if(packages.length>=2||received!==packages.length*4||x.revision!==scope.applicationRevision||x.assetDigest!==scope.assetDigest||!hex(x.packageDigest)||!Number.isSafeInteger(x.bytes)||x.bytes<1||x.bytes>32*1024*1024||packages.length&&(x.packageDigest!==packages[0].packageDigest||x.bytes!==packages[0].bytes))fail('PACKAGE');
   packages.push(x);continue;
  }
  if(name==='T01_DIRECT_REGISTER_INTENT'){
   const x=phaseJson(name,text);if(received||packages.length!==1||x.sourceVersionHash!==scope.priorVersionHash||x.sourceDeploymentHash!==scope.priorDeploymentHash||!hex(x.packageDigest)||x.assetDigest!==scope.assetDigest||x.activationAt!==scope.activationAt||x.practiceRewardsTransition!==scope.practiceRewardsTransition||x.practiceRewardsFrom!==scope.practiceRewardsFrom||!Number.isSafeInteger(x.intentAt)||x.intentAt<1)fail('DIRECT_INTENT');
   phases[0]={direct:true,packageDigest:x.packageDigest,uploadAt:x.intentAt,deployAt:x.intentAt};received=1;continue;
  }else if(name==='T01_DIRECT_REGISTER_ACK_NOT_FINAL'){
   const x=phaseJson(name,text);if(!phases[0].direct||received!==1||x.status!==200)fail('DIRECT_ACK');received=2;continue;
  }else if(name==='T01_DIRECT_REGISTER_VERIFIED'){
   const x=phaseJson(name,text);if(!phases[0].direct||received!==2||![x.versionHash,x.deploymentHash,x.namespaceHash].every(hex)||x.packageDigest!==phases[0].packageDigest)fail('DIRECT_VERIFIED');
   Object.assign(phases[0],{versionHash:x.versionHash,deploymentHash:x.deploymentHash,namespaceHash:x.namespaceHash});received=4;continue;
  }
  if(seq.includes(name)){
   if(received>=8||phases[0].direct&&received<4||seq[received%4]!==name||active)fail('PHASE_ORDER');
   const index=Math.floor(received/4),phase=phases[index],x=phaseJson(name,text),part=received%4;
   if(part===0||part===2){
    const sv=index?phases[0].versionHash:scope.priorVersionHash,sd=index?phases[0].deploymentHash:scope.priorDeploymentHash;
    if(packages.length!==index+1||x.sourceVersionHash!==sv||x.sourceDeploymentHash!==sd||!hex(x.packageDigest)||x.assetDigest!==scope.assetDigest||x.activationAt!==scope.activationAt||x.practiceRewardsTransition!==scope.practiceRewardsTransition||x.practiceRewardsFrom!==scope.practiceRewardsFrom||!Number.isSafeInteger(x.intentAt)||x.intentAt<1||index&&x.intentAt<phases[0].deployAt||part===2&&x.packageDigest!==phase.packageDigest||index&&x.packageDigest!==packages[0].packageDigest)fail('INTENT');
    if(part===0){phase.packageDigest=x.packageDigest;phase.uploadAt=x.intentAt;}else{if(x.intentAt<phase.uploadAt)fail('INTENT_TIME');phase.deployAt=x.intentAt;}
   }else{
    if(!hex(x.digest))fail('ACK');if(part===1)phase.versionHash=x.digest;else phase.deploymentHash=x.digest;
   }
   received++;continue;
  }
  if(name==='T01_PRODUCTION_ACTIVE_CODE_VERIFIED'){
   const x=phaseJson(name,text);if(received!==8||active||x.activeVersion!==34||x.revision!==scope.applicationRevision||x.assetDigest!==scope.assetDigest||x.packageDigest!==phases[1].packageDigest||x.versionHash!==phases[1].versionHash||x.deploymentHash!==phases[1].deploymentHash||!hex(x.namespaceHash))fail('ACTIVE');active=x;
  }else if(name==='T01_PRODUCTION_PRE_FENCE_BASELINE'){const x=phaseJson(name,text);if(!active||preFence||fenceIntent||!hex(x.digest)||!Number.isSafeInteger(x.count)||x.count<0||x.count>400||!Number.isSafeInteger(x.raw)||x.raw<0||x.raw>262144000)fail('FENCE_BASELINE');preFence={digest:x.digest,count:x.count,raw:x.raw};}
  else if(name==='T01_PRODUCTION_FENCE_INTENT'){if(!plan(phaseJson(name,text))||!active||!preFence||fenceIntent||installIntent||prior)fail('FENCE_ORDER');fenceIntent=true;}
  else if(name==='T01_PRODUCTION_FENCE_ACK_NOT_FINAL'){if(!counters(phaseJson(name,text))||!fenceIntent||fenceAck)fail('FENCE_ORDER');fenceAck=true;}
  else if(name==='T01_PRODUCTION_ARCHIVE_BASELINE'){
   const x=phaseJson(name,text);if(!active||prior||installIntent||fenceIntent&&!fenceAck||!hex(x.digest)||!Number.isSafeInteger(x.count)||x.count<0||x.count>400||!Number.isSafeInteger(x.raw)||x.raw<0||x.raw>262144000)fail('ARCHIVE_BASELINE');prior={digest:x.digest,count:x.count,raw:x.raw};if(preFence&&JSON.stringify(preFence)!==JSON.stringify(prior))fail('FENCE_BASELINE_CHANGED');
  }else if(name==='T01_PRODUCTION_INSTALL_INTENT'){
   const x=phaseJson(name,text);if(!active||!prior||installIntent||cleanupIntent||!hex(x.digest)||!Number.isSafeInteger(x.statements)||x.statements<1||x.statements>300)fail('INSTALL_ORDER');installIntent=true;
  }else if(name==='T01_PRODUCTION_INSTALL_ACK_NOT_FINAL'){if(!counters(phaseJson(name,text))||!installIntent||installAck)fail('INSTALL_ORDER');installAck=true;}
  else if(name==='T01_PRODUCTION_CLEANUP_INTENT'){if(!plan(phaseJson(name,text))||!fenceAck||cleanupIntent||installIntent)fail('CLEANUP_ORDER');cleanupIntent=true;}
  else if(name==='T01_PRODUCTION_CLEANUP_ACK_NOT_FINAL'){if(!counters(phaseJson(name,text))||!cleanupIntent||cleanupAck)fail('CLEANUP_ORDER');cleanupAck=true;}
 }
 if(!received)fail('NO_MUTATION_INTENT');
 return Object.freeze({phases,active,prior,preFence,fenceIntent,fenceAck,installIntent,installAck,cleanupIntent,cleanupAck,received});
}
function projectEnvelope(body,result){return {...body,result,result_info:{page:1,count:result.length,total_count:result.length,total_pages:1}};}
function projectDeployment(body,rows){const x={...body,result:{deployments:rows}};if(body.result_info!==undefined)x.result_info={page:1,count:rows.length,total_count:rows.length,total_pages:1};return x;}
function verifyInventory({versions,deployments,scope,witness,now}){
 const vs=versions?.result,ds=deployments?.result?.deployments;
 // Same positively complete page contract as the verified ordinary runner.
 // Optional provider fields are not required, but contradictions, cursors
 // or incomplete enumeration are terminal. No row/ID/value leaves logs.
 if([versions,deployments].some(b=>b?.success!==true||b.errors!=null&&(!Array.isArray(b.errors)||b.errors.length)))fail('INVENTORY_ENVELOPE');
 if(!Array.isArray(vs)||vs.length<31||vs.length>33)fail('INVENTORY_VERSION_COUNT');
 if(!Array.isArray(ds)||ds.length<30||ds.length>32)fail('INVENTORY_DEPLOYMENT_COUNT');
 try{gate.verifyOrdinaryPage(versions,vs.length);}catch{fail('INVENTORY_VERSION_PAGE')}
 // The deployment endpoint may omit result_info. The exact linear
 // historical suffix is verified by verifyOrdinaryPrior below; extras are
 // bound to the source witness and exact immutable artifacts, not inferred.
 if(deployments.result_info!==undefined)try{gate.verifyOrdinaryPage(deployments,ds.length);}catch{fail('INVENTORY_DEPLOYMENT_PAGE')}
 if(vs.some(v=>!uuid(v?.id)||!Number.isSafeInteger(v.number)||v.number<1)||new Set(vs.map(v=>v.number)).size!==vs.length||new Set(vs.map(v=>v.id)).size!==vs.length)fail('INVENTORY_VERSION_IDENTITY');
 if(ds.some(v=>!uuid(v?.id))||new Set(ds.map(v=>v.id)).size!==ds.length)fail('INVENTORY_DEPLOYMENT_IDENTITY');
 if(ds.some(v=>v.strategy!=='percentage'||!Array.isArray(v.versions)||v.versions.length!==1||v.versions[0]?.percentage!==100||!uuid(v.versions[0]?.version_id)))fail('INVENTORY_DEPLOYMENT_TRAFFIC');
 const old=vs.find(v=>v.number===32),baseVs=vs.filter(v=>v.number<=32),baseDs=ds.slice(ds.length-30);
 if(!old||baseVs.length!==31||versionHash(old.id)!==scope.priorVersionHash||deploymentCommitment(baseDs[0].id)!==scope.priorDeploymentHash)fail('PRIOR');
 gate.verifyOrdinaryPrior({versions:projectEnvelope(versions,baseVs),deployments:projectDeployment(deployments,baseDs),priorId:old.id,priorRevision:scope.priorRevision,now});
 const extra=vs.filter(v=>v.number>32).sort((a,b)=>a.number-b.number),activeNumber=ds.length+2;
 if(extra.some((v,i)=>v.number!==33+i)||activeNumber>32+extra.length||activeNumber<32+extra.length-1)fail('SEQUENCE');
 for(let i=0;i<2;i++){
  const p=witness.phases[i],v=extra[i],dep=i<activeNumber-32?ds[activeNumber-33-i]:null;
  if(!v){if(p.versionHash||p.deployAt&&!p.direct||p.deploymentHash)fail('ACK_MISSING');continue;}
  if(!p.uploadAt||p.direct&&!dep||p.versionHash&&versionHash(v.id)!==p.versionHash||dep&&(!p.deployAt||dep.versions[0].version_id!==v.id||p.deploymentHash&&deploymentCommitment(dep.id)!==p.deploymentHash)||!dep&&p.deploymentHash)fail('PHASE_MISMATCH');
 }
 if(ds[0].versions[0].version_id!==(activeNumber===32?old.id:extra[activeNumber-33].id))fail('ACTIVE');
 return {old,extra,activeNumber,activeDeployment:ds[0],deployments:ds};
}
function verifyArtifacts({inventory,artifacts,namespaceInventory,scope,witness,main}){
 const {old,extra,activeNumber}=inventory,expectedIds=[old,...extra].map(x=>x.id);
 if(!Array.isArray(artifacts)||artifacts.length!==expectedIds.length||artifacts.some((x,i)=>x?.version?.id!==expectedIds[i]||x?.view?.id!==expectedIds[i]||x.version.number!==32+i||x.view.number!==32+i))fail('ARTIFACT_IDS');
 const code=x=>{const m=x.version.modules?.filter(m=>m.name===main);if(m?.length!==1||typeof m[0].content_base64!=='string')fail('CODE');return Buffer.from(m[0].content_base64,'base64');};
 const base=artifacts[0].view.resources?.bindings,regCode=code(artifacts[0]);
 if(!Array.isArray(base)||hash(regCode)!==scope.priorPackageDigest||base.find(b=>b.name==='ZS_APP_PRODUCTION_REVISION')?.text!==scope.priorRevision)fail('PRIOR_ARTIFACT');
 const bindings=x=>x.view.resources?.bindings,withoutDo=b=>b.filter(v=>v.type!=='durable_object_namespace'&&v.name!==d.BINDING);
 gate.verifyT01RecoveryArtifact({...artifacts[0],assetDigest:scope.assetDigest,expectedDigest:scope.priorPackageDigest});
 if(activeNumber===32)d.namespaceState(namespaceInventory,base,'before');
 else {const ns=d.namespaceState(namespaceInventory,base,'registered');if(witness.phases[0].namespaceHash&&hash(ns)!==witness.phases[0].namespaceHash)fail('DIRECT_NAMESPACE');}
 if(extra.length){
  const x=artifacts[1],b=bindings(x);
  const proposal=d.proposal({mode:'register',inventory:[],bindings:base,main,priorCode:regCode.toString('utf8'),priorDigest:scope.priorPackageDigest,sourceRevision:scope.priorRevision,targetRevision:scope.priorRevision,metadata:{main_module:main,keep_assets:true}});
  gate.verifyT01RecoveryArtifact({...x,assetDigest:scope.assetDigest,expectedDigest:proposal.digest});
  if(!Array.isArray(b)||!gate.sameNormalizedBindings(b,base)||hash(code(x))!==proposal.digest||hash(code(x))!==witness.phases[0].packageDigest||activeNumber>=33&&x.version.migration_tag!==d.TAG||activeNumber===32&&(!x.version.migrations||x.version.migrations.new_tag!==d.TAG||JSON.stringify(x.version.migrations.new_sqlite_classes)!=='["EntryTransferCompute"]'))fail('REGISTRATION_ARTIFACT');
 }
 if(extra.length===2){
  const x=artifacts[2],b=bindings(x),ns=d.namespaceState(namespaceInventory,b,'active');
  gate.verifyT01RecoveryArtifact({...x,assetDigest:scope.assetDigest,expectedDigest:witness.phases[1].packageDigest,namespace:ns,hasDo:true});
  if(!Array.isArray(b)||!gate.sameNormalizedBindings(withoutDo(b),base.map(v=>v.name==='ZS_APP_PRODUCTION_REVISION'?{...v,text:scope.applicationRevision}:v))||hash(code(x))!==witness.phases[1].packageDigest||activeNumber===34&&x.version.migration_tag!==d.TAG||witness.active&&hash(ns)!==witness.active.namespaceHash)fail('ACTIVE_ARTIFACT');
 }
 const active=artifacts[activeNumber-32],namespace=activeNumber===34?d.namespaceState(namespaceInventory,bindings(active),'active'):activeNumber===33?d.namespaceState(namespaceInventory,bindings(active),'registered'):null;
 const artifactProof=artifacts.map(x=>({number:x.version.number,versionHash:versionHash(x.version.id),packageDigest:hash(code(x))}));
 return Object.freeze({activeNumber,versionHash:versionHash(active.version.id),deploymentHash:deploymentCommitment(inventory.activeDeployment.id),namespaceHash:namespace?hash(namespace):null,sourceRevision:activeNumber===34?scope.applicationRevision:scope.priorRevision,artifacts:artifactProof,automaticRollbackAllowed:false,retryAllowed:false,remoteAuthorized:false});
}
function nextCandidate(runtime,schema,witness){
 // All outputs are non-authorizing classifications. An absent ACK is not
 // a resend decision, even if a new version was not observed.
 if(runtime.activeNumber<34&&schema.state!=='not-installed'||schema.state==='installed'&&!witness.installIntent||schema.state==='fenced-not-installed'&&!witness.fenceIntent)fail('SCHEMA_PHASE');
 let next;
 if(runtime.activeNumber===32)next=witness.phases[0].direct?'registration-direct-result-unresolved-no-replay':runtime.artifacts.length===2? (witness.phases[0].deployAt?'registration-deploy-unresolved-no-replay':'registration-deploy-only-candidate'):'registration-result-unresolved-no-replay';
 else if(runtime.activeNumber===33)next=runtime.artifacts.length===3?(witness.phases[1].deployAt?'activation-deploy-unresolved-no-replay':'activation-deploy-only-candidate'):witness.phases[1].uploadAt?'activation-upload-unresolved-no-replay':'activation-only-candidate';
 else next=schema.state==='installed'?'installed-readback':schema.state==='fenced-not-installed'?'fenced-archive-recovery-candidate':witness.installIntent?'migration-result-unresolved-no-replay':'first-capacity-install-candidate';
 return Object.freeze({nextCandidate:next,successorSeparatelyApprovedOnly:true,automaticRollbackAllowed:false,retryAllowed:false,remoteAuthorized:false});
}
module.exports={parseAbsenceProof,parse,verifyInventory,verifyArtifacts,nextCandidate};
