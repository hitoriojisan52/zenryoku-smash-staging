'use strict';
// GEN138: pure offline packaging and version-only request contract.
// No production token, network transport, activation or publication here.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process'),{gzipSync}=require('node:zlib');
const {prepareDeveloperSources}=require('./app-native-production-developer.cjs');
const {validateProductionTarget,spec}=require('./app-native-production-target.cjs');
const {bindingPlan,expectedRetained,pdfConfig}=require('./app-native-production-normal-package.cjs');
const {assetConfig}=require('./native-receipt-pdf-assets.cjs');
const {versionHash}=require('./app-native-production-version-reset.cjs');
const {deploymentCommitment}=require('./app-native-production-initialization-package.cjs');
const {checkBindings}=require('./app-native-production-normal-readback.cjs');
const {expectedVersionHash,expectedDeploymentHash}=require('./app-native-production-normal-code-proof.cjs');
const moduleName='d1-staging/app-native/production-developer.bundle.mjs';
const priorRevision='ca139eefffd46684d16ec16eea7ea3161577e142';
const sha=v=>crypto.createHash('sha256').update(v).digest('hex');
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(s);
const stop=c=>{throw Error('PRODUCTION_DEVELOPER_PACKAGE_NO_GO_'+c)};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const secretNames=Object.freeze(['APP_NATIVE_AUDIT_HMAC_KEY','APP_NATIVE_AUTH_KEY_HEX','APP_NATIVE_LINE_CHANNEL_SECRET','APP_NATIVE_RECEIPT_GAS_KEY',...expectedRetained].sort());
function materializeDeveloperBundle({input,root,dir,runtimeDir}){
 if(![root,dir,runtimeDir].every(p=>typeof p==='string'&&path.isAbsolute(p)))stop('BUILD_CONFIG');
 const read=p=>fs.readFileSync(path.join(root,p),'utf8'),g=prepareDeveloperSources(input,read),t=validateProductionTarget(input);
 const src=path.join(dir,'src'),out=path.join(dir,'out');fs.mkdirSync(src);fs.cpSync(path.join(root,'d1-staging'),path.join(src,'d1-staging'),{recursive:true});
 const base=path.join(src,'d1-staging/app-native');
 for(const [p,s] of Object.entries({'production-developer-auth.generated.mjs':g.auth,'production-developer-entry.generated.mjs':g.worker,'production-rich-menu-tabs.generated.mjs':g.tabs,'production-rich-menu.generated.mjs':g.menus,'production-line-messaging.generated.mjs':g.messaging,'member-last-access.mjs':g.lastAccess,'runtime-identity.mjs':g.runtimeIdentity}))fs.writeFileSync(path.join(base,p),s);
 const conf=path.join(dir,'wrangler.json');fs.writeFileSync(conf,JSON.stringify({name:t.workerName,main:path.join(base,'production-developer-entry.generated.mjs'),compatibility_date:'2026-11-24',workers_dev:false}));
 const cli=path.join(runtimeDir,'node_modules','.bin','wrangler');fs.accessSync(cli,fs.constants.X_OK);
 const run=spawnSync(cli,['deploy','--dry-run','--config',conf,'--outdir',out],{cwd:src,env:{PATH:process.env.PATH||'',HOME:dir,CI:'true',WRANGLER_SEND_METRICS:'false'},encoding:'utf8',timeout:120000,maxBuffer:2*1024*1024});
 if(run.error||run.status!==0)stop('OFFLINE_BUILD');
 const files=fs.readdirSync(out).filter(p=>/\.(?:js|mjs)$/.test(p));if(files.length!==1)stop('MODULE_COUNT');
 const source=fs.readFileSync(path.join(out,files[0]),'utf8'),bytes=Buffer.byteLength(source),gzipBytes=gzipSync(source).length;
 if(!bytes||bytes>8*1024*1024||gzipBytes>3*1024*1024||!source.includes('ZS_APP_PROD_DEV_ENROLLMENT_ENABLED')||!source.includes('production_not_approved')||!source.includes('DEVELOPER_WINDOW_TARGET_DENIED'))stop('BUNDLE');
 return Object.freeze({main:moduleName,modules:{[moduleName]:source},bytes,gzipBytes,digest:sha(source),revision:t.revision,releaseAllowed:false,deploymentAllowed:false});
}
function verifyPack(pack,t){
 const s=pack?.modules?.[moduleName];
 if(pack?.main!==moduleName||Object.keys(pack.modules||{}).length!==1||typeof s!=='string'||!s.length||Buffer.byteLength(s)!==pack.bytes||pack.bytes>8*1024*1024||sha(s)!==pack.digest||gzipSync(s).length!==pack.gzipBytes||pack.gzipBytes>3*1024*1024||pack.revision!==t.revision||pack.releaseAllowed!==false||pack.deploymentAllowed!==false)stop('PACKAGE');
}
function assertPrior({input,prior,clock=Date.now,versionPin=expectedVersionHash,deploymentPin=expectedDeploymentHash}){
 const t=validateProductionTarget(input);
 if(!uuid(prior?.id)||versionHash(prior.id)!==versionPin||!uuid(prior.deploymentId)||deploymentCommitment(prior.deploymentId)!==deploymentPin||prior.number!==5||prior.latest!==true||prior.active!==true||prior.publicEnabled!==false||prior.previewEnabled!==false||prior.otherRoutesEmpty!==true||prior.cronEmpty!==true||prior.codeVerified!==true||prior.headersExactMatch!==true||prior.registrationPreserved!==true||!Number.isFinite(prior.observedAt)||prior.observedAt>clock()||clock()-prior.observedAt>120000)stop('PRIOR');
 if(!Object.values(checkBindings(input,prior.versionBindings,prior.settings,prior.secrets)).every(x=>x==='match'))stop('PRIOR_BINDINGS');
 return t;
}
// The existing version is latest AND deployed; strict inherit is from latest.
// Preserve all six names and the existing PDF assets. No values are read or
// uploaded. The limited entry denies every PDF path and requires worker-first
// routing; readback must prove that routing before any public activation.
function prepareLimitedVersion({input,prior,pack,from,until,clock=Date.now,versionPin=expectedVersionHash,deploymentPin=expectedDeploymentHash}){
 const t=assertPrior({input,prior,clock,versionPin,deploymentPin});verifyPack(pack,t);
 const now=clock();
 if(!Number.isSafeInteger(from)||!Number.isSafeInteger(until)||from!==Math.floor(now/1000)*1000||until-from!==1800000)stop('WINDOW');
 const plain={APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'true',APP_NATIVE_SETUP_ENABLED:'false',APP_NATIVE_BFF_ORIGIN:t.origin,LINE_LOGIN_CHANNEL_ID:t.loginChannelId,ZS_APP_PRODUCTION_REVISION:t.revision,ZS_APP_PRODUCTION_RELEASE_ENABLED:'false',APP_NATIVE_LIFF_ENABLED:'true',APP_NATIVE_LIFF_ID:t.fullLiffId,APP_NATIVE_DEVELOPER_ENABLED:'true',APP_NATIVE_DEVELOPER_PIN_ENABLED:'true',APP_NATIVE_DEVELOPER_MASTER_ENABLED:'true',APP_NATIVE_LONG_SESSION_ENABLED:'true',ZS_APP_PROD_DEV_ENROLLMENT_ENABLED:'true',ZS_APP_PROD_DEV_FROM:new Date(from).toISOString(),ZS_APP_PROD_DEV_UNTIL:new Date(until).toISOString()};
 const bindings=[{name:'APP_NATIVE_BFF_DB',type:'d1',id:t.databaseId},{name:'APP_NATIVE_PDF_ASSETS',type:'assets'},...Object.entries(plain).map(([name,text])=>({name,type:'plain_text',text})),...secretNames.map(name=>({name,type:'inherit',old_name:name})),{name:'ZS_APP_PROD_DEV_RATE',type:'ratelimit',namespace_id:'51702',simple:{limit:20,period:60}}];
 if(new Set(bindings.map(b=>b.name)).size!==bindings.length||bindings.some(b=>b.type==='secret_text'))stop('BINDING_SCOPE');
 const tag='zs-developer-closed-'+sha(pack.digest+'\n'+from+'\n'+until).slice(0,40);
 const metadata={main_module:moduleName,compatibility_date:'2026-11-24',compatibility_flags:[],observability:{enabled:false},logpush:false,cache_options:{enabled:false},keep_assets:true,assets:{config:pdfConfig},bindings,annotations:{'workers/tag':tag}};
 const form=new FormData();form.append('metadata',new Blob([JSON.stringify(metadata)],{type:'application/json'}),'metadata.json');form.append(moduleName,new Blob([pack.modules[moduleName]],{type:'application/javascript+module'}),moduleName);
 return {method:'POST',path:'workers/scripts/'+spec.worker+'/versions?bindings_inherit=strict',form,metadata,tag,expected:bindings.map(b=>b.type==='inherit'?{name:b.name,type:'secret_text'}:b),from,until,priorId:prior.id,priorDeploymentId:prior.deploymentId,packageDigest:pack.digest,revision:t.revision,releaseAllowed:false,deploymentAllowed:false};
}
function normalized(list){
 if(!Array.isArray(list)||new Set(list.map(x=>x?.name)).size!==list.length)stop('BINDINGS');
 return list.map(b=>{
  if(typeof b?.name!=='string')stop('BINDINGS');
  if(b.type==='plain_text'&&typeof b.text==='string')return {name:b.name,type:b.type,text:b.text};
  if(b.type==='secret_text'||b.type==='assets')return {name:b.name,type:b.type};
  if(b.type==='d1'&&uuid(b.id??b.database_id)&&(!b.id||b.id===(b.id??b.database_id))&&(!b.database_id||b.database_id===(b.id??b.database_id)))return {name:b.name,type:b.type,id:b.id??b.database_id};
  if(b.type==='ratelimit'&&String(b.namespace_id)==='51702'&&b.simple?.limit===20&&b.simple?.period===60&&(!Object.hasOwn(b.simple,'mitigation_timeout')||b.simple.mitigation_timeout===0))return {name:b.name,type:b.type,namespace_id:'51702',simple:{limit:20,period:60}};
  stop('BINDINGS');
 }).sort((a,b)=>a.name.localeCompare(b.name));
}
function verifyLimitedVersion({request,pack,version,bindings,now}){
 const v=version,c=v?.assets?.config,mods=v?.modules,at=Date.parse(v?.created_on);
 if(!uuid(v?.id)||v.id===request.priorId||v.number!==6||!Array.isArray(v.urls)||v.urls.length!==0||!Number.isFinite(now)||!Number.isFinite(at)||at<request.from||at>now||now>=request.until||v.main_module!==moduleName||v.compatibility_date!=='2026-11-24'||v.compatibility_flags!==undefined&&(!Array.isArray(v.compatibility_flags)||v.compatibility_flags.length!==0)||v.cache_options?.enabled!==false||v.annotations?.['workers/tag']!==request.tag||request.packageDigest!==pack.digest||request.revision!==pack.revision||!c||!(c.run_worker_first===true||same(c.run_worker_first,['/*']))||c.html_handling!=='none'||c.not_found_handling!=='none'||c.base_path!==undefined&&c.base_path!=='/')stop('VERSION');
 if(!Array.isArray(mods)||mods.length!==2)stop('MODULES');
 const m=mods.filter(x=>x?.name===moduleName),h=mods.filter(x=>x?.name==='_headers');
 if(m.length!==1||h.length!==1||m[0].content_type!=='application/javascript+module'||m[0].content_base64!==Buffer.from(pack.modules[moduleName]).toString('base64')||h[0].content_type!=='text/plain'||Buffer.byteLength(assetConfig._headers)!==315||h[0].content_base64!==Buffer.from(assetConfig._headers).toString('base64'))stop('MODULES');
 if(!same(normalized(bindings),normalized(request.expected)))stop('BINDINGS');
 return {versionId:v.id,number:6,versionHash:versionHash(v.id),packageDigest:pack.digest,headersExactMatch:true,codeVerified:true,workerFirst:true,publicationAllowed:false,deploymentAllowed:false};
}
// Only pure request shape; a later authorized executor must re-read current
// deployment, preserve all old versions, prove closed, and never force.
function deploymentRequest({phase,priorId,limitedId,activeId,publicEnabled,previewEnabled,verified}){
 if(!uuid(priorId)||!uuid(limitedId)||priorId===limitedId||publicEnabled!==false||previewEnabled!==false||verified!==true)stop('DEPLOYMENT');
 if(phase==='activate'&&activeId===priorId)return {method:'POST',path:'workers/scripts/'+spec.worker+'/deployments',body:{strategy:'percentage',versions:[{version_id:limitedId,percentage:100}]}};
 if(phase==='restore'&&activeId===limitedId)return {method:'POST',path:'workers/scripts/'+spec.worker+'/deployments',body:{strategy:'percentage',versions:[{version_id:priorId,percentage:100}]}};
 stop('DEPLOYMENT');
}
module.exports={materializeDeveloperBundle,prepareLimitedVersion,verifyLimitedVersion,deploymentRequest,moduleName,secretNames};
