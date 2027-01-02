'use strict';
// GEN129 offline deployment contract. No network client or CLI entrypoint.
// The future one-shot executor must bind every call to the verified closed
// target and owner permit, then use this exact request/readback contract.
const crypto=require('node:crypto'),path=require('node:path');
const {spec}=require('./app-native-production-target.cjs');
const {publicBindingPlan,bindingPlan,pdfPlan,pdfConfig,assetBinding,expectedRetained,closedFlag,moduleName,initialReleaseModuleName}=require('./app-native-production-normal-package.cjs');
const {verifyStandardDeploymentList}=require('./app-native-production-initialization-transport.cjs');
const fail=c=>{throw Error('PRODUCTION_NORMAL_DEPLOYMENT_NO_GO_'+c)};
const hash=v=>crypto.createHash('sha256').update(v).digest('hex');
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const jwt=v=>typeof v==='string'&&v.length<10000&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(v);
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sorted=a=>a.slice().sort((x,y)=>x.name.localeCompare(y.name));
const plainObject=v=>v&&typeof v==='object'&&!Array.isArray(v);
const noErrors=v=>v===null||Array.isArray(v)&&v.length===0;
const priorSecrets=Object.freeze(['APP_NATIVE_AUDIT_HMAC_KEY','APP_NATIVE_AUTH_KEY_HEX','APP_NATIVE_LINE_CHANNEL_SECRET',...expectedRetained].sort());
const receiptSecret='APP_NATIVE_RECEIPT_GAS_KEY';
function verifyPriorSecrets(bindings){
 if(!Array.isArray(bindings)||bindings.length!==priorSecrets.length||bindings.some(b=>b?.type!=='secret_text')||!eq(bindings.map(b=>b.name).sort(),priorSecrets))fail('PRIOR_SECRETS');
 return true;
}
function verifyPack(pack,expectedModule=moduleName){
 if(pack?.main!==expectedModule||!plainObject(pack.modules)||Object.keys(pack.modules).length!==1||typeof pack.modules[expectedModule]!=='string'||Buffer.byteLength(pack.modules[expectedModule])!==pack.bytes||pack.bytes<1||pack.bytes>64*1024*1024||hash(pack.modules[expectedModule])!==pack.digest||pack.releaseAllowed!==false||pack.deploymentAllowed!==false||!eq(pack.pdf?.config,pdfConfig)||pack.pdf?.uploadAllowed!==false||!plainObject(pack.pdf.manifest)||pack.pdf.count!==Object.keys(pack.pdf.manifest).length||pack.pdf.count<100||pack.pdf.count>1000||hash(JSON.stringify(Object.entries(pack.pdf.manifest).sort()))!==pack.pdf.digest)fail('PACKAGE');
 return true;
}
// Provider gets only the path/hash/size manifest; MIME is checked locally and
// supplied on each file part, not included in the session request.
function prepareAssets(pack,assets){return prepareAssetsFor(pack,assets,moduleName)}
function prepareInitialReleaseClosedAssets(pack,assets){return prepareAssetsFor(pack,assets,initialReleaseModuleName)}
function prepareAssetsFor(pack,assets,expectedModule){
 verifyPack(pack,expectedModule);
 const current=pdfPlan(assets);
 if(current.digest!==pack.pdf.digest||!eq(current.manifest,pack.pdf.manifest))fail('ASSET_DRIFT');
 const manifest={},byHash=new Map();
 for(const [name,v] of Object.entries(assets)){
  const p='/d1-app/'+name,e=current.manifest[p];
  const bytes=typeof v==='string'?Buffer.from(v):Buffer.from(v.base64,'base64');
  const data=bytes.toString('base64'),m=byHash.get(e.hash);
  if(bytes.length!==e.size||hash(data+path.extname(name).slice(1)).slice(0,32)!==e.hash||m&&(m.data!==data||m.type!==e.type))fail('ASSET_BYTES');
  manifest[p]={hash:e.hash,size:e.size};byHash.set(e.hash,{data,type:e.type});
 }
 // No arbitrary upload path, no external token acquisition.
 const body=JSON.stringify({manifest});
 function batches(session){
  if(!jwt(session?.jwt)||!Array.isArray(session.buckets)||session.buckets.length>6)fail('ASSET_SESSION');
  const seen=new Set(),forms=[];
  for(const bucket of session.buckets){
   if(!Array.isArray(bucket)||bucket.length<1||bucket.length>byHash.size)fail('ASSET_BUCKET');
   const form=new FormData();
   for(const h of bucket){const item=byHash.get(h);if(!item||seen.has(h))fail('ASSET_BUCKET');seen.add(h);form.append(h,new Blob([item.data],{type:item.type}),h)}
   forms.push(form);
  }
  return {forms,requested:seen.size};
 }
 return {body,batches,count:current.count,digest:current.digest,uploadAllowed:false};
}
function completionToken(response,last){
 if(!response||response.redirected!==false||response.ok!==true||response.body?.success!==true||!noErrors(response.body.errors)||typeof last!=='boolean')fail('ASSET_ACK');
 const result=response.body.result;
 // Cloudflare's asset-upload contract: interim accepted buckets do not
 // authorize a deployment. 202 Accepted (and documented 200 success)
 // may omit the optional result. The final 201 must return the JWT.
 if(last){if(response.status!==201||!plainObject(result)||!jwt(result.jwt))fail('ASSET_COMPLETION');return result.jwt}
 if(![200,202].includes(response.status)||!(result==null||plainObject(result)&&Object.keys(result).length===0))fail('ASSET_ACK');
 return null;
}
// Preserve all five existing secret bindings by exact name and immutable #4
// version. No raw secret values from the active worker are fetched or replaced.
function prepareClosedUpload({input,seed,lineSecret,pack,priorVersionId,priorBindings,assetJwt,lastAccessSchemaVerified}={}){
 verifyPack(pack);verifyPriorSecrets(priorBindings);
 if(!uuid(priorVersionId)||!jwt(assetJwt)||lastAccessSchemaVerified!==true)fail('UPLOAD_SCOPE');
 const plan=bindingPlan(input,{seed,lineSecret,lastAccessSchemaVerified});
 const ordinary=plan.bindings.filter(b=>b.type!=='secret_text'||b.name===receiptSecret);
 // The script PUT strict-inherit API resolves the previous version. The executor
 // must prove that #4 is both latest and deployed immediately before PUT.
 const inherited=priorSecrets.map(name=>({name,type:'inherit',old_name:name}));
 const bindings=ordinary.concat(inherited);
 if(bindings.some(b=>b.type==='secret_text'&&b.name!==receiptSecret)||bindings.filter(b=>b.name===closedFlag&&b.type==='plain_text'&&b.text==='false').length!==1||new Set(bindings.map(b=>b.name)).size!==bindings.length)fail('UPLOAD_SCOPE');
 const tag='zs-normal-closed-'+hash(pack.digest+'\n'+pack.pdf.digest).slice(0,40);
 const metadata={main_module:pack.main,compatibility_date:'2026-11-24',compatibility_flags:[],observability:{enabled:false},logpush:false,cache_options:{enabled:false},bindings,assets:{jwt:assetJwt,config:pdfConfig},annotations:{'workers/tag':tag}};
 const form=new FormData();form.append('metadata',new Blob([JSON.stringify(metadata)],{type:'application/json'}),'metadata.json');
 form.append(pack.main,new Blob([pack.modules[pack.main]],{type:'application/javascript+module'}),pack.main);
 const expected=sorted(bindings.map(b=>b.type==='inherit'||b.type==='secret_text'?{name:b.name,type:'secret_text'}:b));
 return {path:'workers/scripts/'+spec.worker+'?bindings_inherit=strict',form,expected,tag,priorVersionId,packageDigest:pack.digest,assetDigest:pack.pdf.digest,publicationAllowed:false,deploymentAllowed:false};
}
function normalizeBindings(list){
 if(!Array.isArray(list)||list.some(b=>!plainObject(b)||typeof b.name!=='string')||new Set(list.map(b=>b.name)).size!==list.length)fail('BINDINGS');
 return sorted(list.map(b=>{
  if(b.type==='plain_text'&&typeof b.text==='string')return {name:b.name,type:b.type,text:b.text};
  if(b.type==='d1'&&uuid(b.id??b.database_id)&&(!Object.hasOwn(b,'id')||b.id===(b.id??b.database_id))&&(!Object.hasOwn(b,'database_id')||b.database_id===(b.id??b.database_id)))return {name:b.name,type:b.type,id:b.id??b.database_id};
  if(b.type==='secret_text'||b.type==='assets'&&b.name===assetBinding)return {name:b.name,type:b.type};
  fail('BINDINGS');
 }));
}
function verifyBindings(upload,actual,secrets){
 const expected=upload?.expected;
 if(!Array.isArray(expected)||!eq(normalizeBindings(actual),expected)||!Array.isArray(secrets)||secrets.some(b=>b?.type!=='secret_text')||!eq(secrets.map(b=>b.name).sort(),[...priorSecrets,receiptSecret].sort()))fail('BINDINGS');
 return true;
}
// A successful PUT by itself is not completion. Require exact module bytes,
// the new immutable #5, closed asset routing, and all retained binding names.
// GEN136 observed the provider's exact PDF static _headers module beside
// the main code. Reuse the pinned asset config; never accept an unknown extra
// module or conflicting header text. Historical #5 rules remain unchanged.
function ordinaryModulesMatch(m,cfg,pack){
 if(!Array.isArray(m)||![1,2].includes(m.length)||typeof pack.pdf.config._headers!=='string'||pack.pdf.config._headers!==pdfConfig._headers)return false;
 const main=m.filter(x=>x?.name===pack.main),extra=m.filter(x=>x?.name!==pack.main);
 if(main.length!==1||!['application/javascript+module','text/javascript+module','application/javascript','text/javascript'].includes(typeof main[0].content_type==='string'?main[0].content_type.split(';')[0].trim().toLowerCase():'')||main[0].content_base64!==Buffer.from(pack.modules[pack.main]).toString('base64'))return false;
 if(Object.hasOwn(cfg??{},'_headers')&&cfg._headers!==pdfConfig._headers)return false;
 if(extra.length===0)return cfg?._headers===pdfConfig._headers;
 return extra.length===1&&extra[0]?.name==='_headers'&&extra[0].content_type==='text/plain'&&extra[0].content_base64===Buffer.from(pdfConfig._headers,'utf8').toString('base64');
}
function verifyVersionAtNumber({upload,pack,version,id,bindings,secrets,notBefore,now}={},expectedNumber,ordinary=false,expectedModule=moduleName){
 verifyPack(pack,expectedModule);
 const v=version,m=v?.modules,at=Date.parse(v?.created_on),cfg=v?.assets?.config;
 if(!uuid(id)||id===upload?.priorVersionId||v?.id!==id||v.number!==expectedNumber||!Array.isArray(v.urls)||v.urls.length!==0||!Number.isFinite(notBefore)||!Number.isFinite(now)||!Number.isFinite(at)||at<notBefore||at>now||v.main_module!==pack.main||v.compatibility_date!=='2026-11-24'||v.compatibility_flags!==undefined&&(!Array.isArray(v.compatibility_flags)||v.compatibility_flags.length!==0)||v.cache_options?.enabled!==false||v.annotations?.['workers/tag']!==upload.tag||(ordinary?!ordinaryModulesMatch(m,cfg,pack):(!Array.isArray(m)||m.length!==1||m[0].name!==pack.main||m[0].content_type!=='application/javascript+module'||m[0].content_base64!==Buffer.from(pack.modules[pack.main]).toString('base64')))||!cfg||!(cfg.run_worker_first===true||eq(cfg.run_worker_first,['/*']))||cfg.html_handling!=='none'||cfg.not_found_handling!=='none'||cfg.base_path!==undefined&&cfg.base_path!=='/')fail('VERSION_READBACK');
 if(upload.packageDigest!==pack.digest||upload.assetDigest!==pack.pdf.digest)fail('PACKAGE_DRIFT');
 verifyBindings(upload,bindings,secrets);return true;
}
function verifyNewVersion(args){return verifyVersionAtNumber(args,5)}
function inventory(v,n){
 const a=v?.result,i=v?.result_info;
 if(v?.success!==true||!Array.isArray(a)||a.length!==n||!plainObject(i)||a.some(x=>!uuid(x?.id)||!Number.isSafeInteger(x.number)||x.urls!==undefined&&(!Array.isArray(x.urls)||x.urls.length!==0))||new Set(a.map(x=>x.id)).size!==n||new Set(a.map(x=>x.number)).size!==n||!(i.total_count===n||i.page===1&&i.count===n&&i.total_pages===1)||Object.hasOwn(i,'total_count')&&i.total_count!==n||Object.hasOwn(i,'page')&&i.page!==1||Object.hasOwn(i,'count')&&i.count!==n||Object.hasOwn(i,'total_pages')&&i.total_pages!==1)fail('INVENTORY');
 return a;
}
function deployList(b,ids){
 const ds=b?.result?.deployments,i=b?.result_info;
 if(b?.success!==true||!Array.isArray(ds)||ds.length!==ids.length||new Set(ds.map(d=>d?.id)).size!==ids.length||i!==undefined&&(!plainObject(i)||!(i.total_count===ids.length||i.page===1&&i.count===ids.length&&i.total_pages===1)||Object.hasOwn(i,'total_count')&&i.total_count!==ids.length||Object.hasOwn(i,'count')&&i.count!==ids.length||Object.hasOwn(i,'page')&&i.page!==1||Object.hasOwn(i,'total_pages')&&i.total_pages!==1))fail('DEPLOYMENTS');
 return ds.map((d,i)=>verifyStandardDeploymentList({success:true,result:{deployments:[d]}},ids[i]));
}
function verifyInventoryTransition({beforeVersions,beforeDeployments,afterVersions,afterDeployments,priorId,newId,notBefore,now}={}){
 const old=inventory(beforeVersions,3),next=inventory(afterVersions,4),oldByNumber=n=>old.find(v=>v.number===n)?.id;
 if(!uuid(priorId)||priorId!==oldByNumber(4)||!uuid(oldByNumber(2))||!uuid(oldByNumber(3))||!uuid(newId)||old.some(v=>v.id===newId)||next.find(v=>v.number===5)?.id!==newId||old.some(v=>next.find(x=>x.number===v.number)?.id!==v.id))fail('VERSION_HISTORY');
 const before=deployList(beforeDeployments,[priorId,oldByNumber(3)]),after=deployList(afterDeployments,[newId,priorId,oldByNumber(3)]);
 const at=Date.parse(after[0].created_on);
 if(!Number.isFinite(notBefore)||!Number.isFinite(now)||at<notBefore||at>now||before.some((v,i)=>!eq(v,after[i+1]))||after[0].id===before[0].id||at<Date.parse(before[0].created_on))fail('DEPLOYMENT_HISTORY');
 return true;
}
// Reusable ordinary closed-update inventory contract. No mutation authority.
// The caller must separately prove current main, exact account/target, shared
// exclusion, approval, quota and code/bindings/surface readback.
// Keep the historical first construction verifyInventoryTransition unchanged.
// Require positive completeness evidence, not a particular optional field
// combination. Versions is paginated. Deployments is documented as a single
// list with active deployment first (no pagination query parameters).
// GEN35: match the existing proven initial inventory contract. If the
// deployment envelope is omitted, additionally prove the complete linear
// deployment suffix against the independently complete version inventory.
// No fallback for contradictory metadata, gaps, repeats, or mixed traffic.
function ordinaryPage(b,n,versions){
 const i=b?.result_info;
 if(versions!==undefined&&i===undefined){
  const v=versions?.result,ds=b?.result?.deployments;
  if(!Array.isArray(v)||!Array.isArray(ds)||ds.length!==n||v.length<2||n!==v.length-1||v.some(x=>!uuid(x?.id)||!Number.isSafeInteger(x.number)))fail('ORDINARY_INVENTORY_INCOMPLETE');
  const ordered=[...v].sort((a,b)=>b.number-a.number);
  if(ordered.some((x,j)=>!Number.isSafeInteger(x.number)||x.number<1||j>0&&x.number!==ordered[j-1].number-1)||ds.some((x,j)=>x?.strategy!=='percentage'||!Array.isArray(x.versions)||x.versions.length!==1||x.versions[0]?.percentage!==100||x.versions[0]?.version_id!==ordered[j].id))fail('ORDINARY_INVENTORY_INCOMPLETE');
  return;
 }
 if(!plainObject(i)||!(i.total_count===n||i.page===1&&i.count===n&&i.total_pages===1)||Object.hasOwn(i,'page')&&i.page!==1||Object.hasOwn(i,'count')&&i.count!==n||Object.hasOwn(i,'total_count')&&i.total_count!==n||Object.hasOwn(i,'total_pages')&&i.total_pages!==1||Object.hasOwn(i,'per_page')&&(!Number.isSafeInteger(i.per_page)||i.per_page<n||i.per_page>100)||i.cursor!=null&&i.cursor!=='')fail('ORDINARY_INVENTORY_INCOMPLETE');
}
function verifyOrdinaryInventoryTransition({beforeVersions,beforeDeployments,afterVersions,afterDeployments,priorId,newId,notBefore,now}={}){
 const n=beforeVersions?.result?.length,d=beforeDeployments?.result?.deployments?.length;
 // A partial page or retention rollover is not evidence of an exact transition.
 if(!Number.isSafeInteger(n)||n<1||n>=100||!Number.isSafeInteger(d)||d<1||d>=100||
    !uuid(priorId)||!uuid(newId)||priorId===newId||!Number.isFinite(notBefore)||!Number.isFinite(now)||notBefore>now)fail('ORDINARY_SCOPE');
 for(const b of [beforeVersions,afterVersions,beforeDeployments,afterDeployments]){
  if(b?.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))fail('ORDINARY_RESPONSE');
 }
 ordinaryPage(beforeVersions,n);ordinaryPage(afterVersions,n+1);ordinaryPage(beforeDeployments,d,beforeVersions);ordinaryPage(afterDeployments,d+1,afterVersions);
 const old=inventory(beforeVersions,n),next=inventory(afterVersions,n+1);
 if(old.some(v=>v.number<1)||next.some(v=>v.number<1))fail('ORDINARY_VERSION_HISTORY');
 const latest=old.reduce((a,b)=>a.number>b.number?a:b);
 const fresh=next.find(v=>v.id===newId);
 if(latest.id!==priorId||!Number.isSafeInteger(latest.number+1)||fresh?.number!==latest.number+1||
    old.some(v=>v.id===newId)||old.some(v=>next.find(x=>x.number===v.number)?.id!==v.id))fail('ORDINARY_VERSION_HISTORY');
 const ids=beforeDeployments.result.deployments.map(v=>v?.versions?.[0]?.version_id);
 if(ids[0]!==priorId||ids.some(id=>!uuid(id)||!old.some(v=>v.id===id)))fail('ORDINARY_ACTIVE_VERSION');
 const before=deployList(beforeDeployments,ids),after=deployList(afterDeployments,[newId,...ids]);
 const at=Date.parse(after[0].created_on);
 if(at<notBefore||at>now||before.some((v,i)=>!eq(v,after[i+1]))||
    before.some((v,i)=>i>0&&Date.parse(v.created_on)>Date.parse(before[i-1].created_on))||
    after[0].id===before[0].id||at<Date.parse(before[0].created_on))fail('ORDINARY_DEPLOYMENT_HISTORY');
 return Object.freeze({priorNumber:latest.number,newNumber:fresh.number,versionCount:n+1,deploymentCount:d+1,remoteAuthorized:false});
}
// Ordinary closed code-only updates retain every existing secret, including
// the receipt key. No secret derivation, readback of values, or secret rotation.
const ordinaryPriorProofs=new WeakMap();
const ordinaryUploads=new WeakMap(),initialReleaseClosedUploads=new WeakMap();
function verifyOrdinaryInventoryObservation({versions,deployments,priorId,priorRevision,now}={}){
 const n=versions?.result?.length,d=deployments?.result?.deployments?.length;
 if(!Number.isSafeInteger(n)||n<1||n>100||!Number.isSafeInteger(d)||d<1||d>100||!uuid(priorId)||typeof priorRevision!=='string'||!/^[a-f0-9]{40}$/.test(priorRevision)||!Number.isFinite(now))fail('ORDINARY_SCOPE');
 for(const b of [versions,deployments])if(b?.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))fail('ORDINARY_RESPONSE');
 ordinaryPage(versions,n);ordinaryPage(deployments,d,versions);
 const v=inventory(versions,n);
 if(v.some(x=>x.number<1))fail('ORDINARY_VERSION_HISTORY');
 const latest=v.reduce((a,b)=>a.number>b.number?a:b);
 const ids=deployments.result.deployments.map(x=>x?.versions?.[0]?.version_id);
 if(latest.id!==priorId||!Number.isSafeInteger(latest.number+1)||ids[0]!==priorId||ids.some(id=>!uuid(id)||!v.some(x=>x.id===id)))fail('ORDINARY_ACTIVE_VERSION');
 const ds=deployList(deployments,ids);
 if(ds.some((x,i)=>Date.parse(x.created_on)>now||i>0&&Date.parse(x.created_on)>Date.parse(ds[i-1].created_on)))fail('ORDINARY_DEPLOYMENT_HISTORY');
 return Object.freeze({priorId,priorNumber:latest.number,priorRevision,remoteAuthorized:false});
}
function verifyOrdinaryPrior(args={}){
 if(args.versions?.result?.length>=100||args.deployments?.result?.deployments?.length>=100)fail('ORDINARY_SCOPE');
 const proof=verifyOrdinaryInventoryObservation(args),{versions,deployments,now}=args;
 ordinaryPriorProofs.set(proof,{versions:JSON.parse(JSON.stringify(versions)),deployments:JSON.parse(JSON.stringify(deployments)),observedAt:now});
 return proof;
}
// Reuse existing target binding plan; preserve all existing nonsecret values
// except revision. Only the closed configuration is supported by this contract.
function verifyOrdinaryPriorUnchanged({prior,versions,deployments,now}={}){
 const p=ordinaryPriorProofs.get(prior);
 if(!p||!Number.isFinite(now)||now<p.observedAt||now-p.observedAt>300000)fail('ORDINARY_PRIOR_STALE');
 const observed=verifyOrdinaryPrior({versions,deployments,priorId:prior.priorId,priorRevision:prior.priorRevision,now});
 if(observed.priorNumber!==prior.priorNumber||!eq(versions.result,p.versions.result)||!eq(deployments.result,p.deployments.result))fail('ORDINARY_PRIOR_CHANGED');
 return true;
}
function ordinaryBindingPlan({input,prior,priorBindings,priorSecretList,lastAccessSchemaVerified}={}){
 if(!ordinaryPriorProofs.has(prior)||lastAccessSchemaVerified!==true)fail('ORDINARY_UPLOAD_SCOPE');
 const plan=publicBindingPlan(input,{lastAccessSchemaVerified});
 const plain=plan.bindings,allSecrets=[...priorSecrets,receiptSecret].sort();
 const expected=sorted(plain.concat(allSecrets.map(name=>({name,type:'secret_text'}))));
 const expectedBefore=expected.map(b=>b.name==='ZS_APP_PRODUCTION_REVISION'?{...b,text:prior.priorRevision}:b);
 verifyBindings({expected:expectedBefore},priorBindings,priorSecretList);
 return {plain,allSecrets,expected};
}
function prepareOrdinaryClosedUpload(options){return prepareOrdinaryUpload(options,false)}
// Separate offline contract: stage the initial-release-capable code without
// enabling any public binding or changing the existing database/secret set.
function prepareInitialReleaseClosedUpload(options){return prepareOrdinaryUpload(options,true)}
function prepareOrdinaryUpload({input,pack,prior,priorBindings,priorSecretList,assetJwt,lastAccessSchemaVerified}={},initialRelease){
 verifyPack(pack,initialRelease?initialReleaseModuleName:moduleName);
 if(!jwt(assetJwt))fail('ORDINARY_UPLOAD_SCOPE');
 const {plain,allSecrets,expected}=ordinaryBindingPlan({input,prior,priorBindings,priorSecretList,lastAccessSchemaVerified});
 const bindings=plain.concat(allSecrets.map(name=>({name,type:'inherit',old_name:name})));
 if(bindings.some(b=>b.type==='secret_text')||bindings.filter(b=>b.name===closedFlag&&b.type==='plain_text'&&b.text==='false').length!==1||new Set(bindings.map(b=>b.name)).size!==bindings.length)fail('ORDINARY_UPLOAD_SCOPE');
 const tag=(initialRelease?'zs-initial-candidate-closed-':'zs-normal-closed-')+hash(pack.digest+'\n'+pack.pdf.digest).slice(0,40);
 const metadata={main_module:pack.main,compatibility_date:'2026-11-24',compatibility_flags:[],observability:{enabled:false},logpush:false,cache_options:{enabled:false},bindings,assets:{jwt:assetJwt,config:pdfConfig},annotations:{'workers/tag':tag}};
 const form=new FormData();form.append('metadata',new Blob([JSON.stringify(metadata)],{type:'application/json'}),'metadata.json');
 form.append(pack.main,new Blob([pack.modules[pack.main]],{type:'application/javascript+module'}),pack.main);
 const upload=Object.freeze({path:'workers/scripts/'+spec.worker+'?bindings_inherit=strict',form,expected:Object.freeze(expected.map(b=>Object.freeze(b))),tag,priorVersionId:prior.priorId,packageDigest:pack.digest,assetDigest:pack.pdf.digest,publicationAllowed:false,deploymentAllowed:false});
 (initialRelease?initialReleaseClosedUploads:ordinaryUploads).set(upload,prior);
 return upload;
}
function verifyOrdinaryClosedReadback(options){return verifyOrdinaryReadback(options,false)}
function verifyInitialReleaseClosedReadback(options){return verifyOrdinaryReadback(options,true)}
function verifyOrdinaryReadback({upload,pack,version,id,bindings,secrets,afterVersions,afterDeployments,notBefore,now}={},initialRelease){
 const prior=(initialRelease?initialReleaseClosedUploads:ordinaryUploads).get(upload),p=ordinaryPriorProofs.get(prior);
 if(!p||!Number.isFinite(notBefore)||notBefore<p.observedAt||!Number.isFinite(now)||now<notBefore)fail('ORDINARY_READBACK_SCOPE');
 const transition=verifyOrdinaryInventoryTransition({beforeVersions:p.versions,beforeDeployments:p.deployments,afterVersions,afterDeployments,priorId:prior.priorId,newId:id,notBefore,now});
 if(transition.priorNumber!==prior.priorNumber)fail('ORDINARY_READBACK_SCOPE');
 verifyVersionAtNumber({upload,pack,version,id,bindings,secrets,notBefore,now},transition.newNumber,true,initialRelease?initialReleaseModuleName:moduleName);
 return transition;
}
// Durable, privacy-minimised evidence emitted BEFORE the sole PUT. Only
// commitments and counts are persisted. No ID, binding value, token or body.
const canonical=x=>Array.isArray(x)?x.map(canonical):plainObject(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const commitment=x=>hash(JSON.stringify(canonical(x)));
const versionPin=id=>hash('zs-prod-version-v1\n'+id);
const deploymentPin=require('./app-native-production-initialization-package.cjs').deploymentCommitment;
const versionHistory=v=>commitment(v.map(x=>({id:x.id,number:x.number})).sort((a,b)=>a.number-b.number));
const deploymentHistory=d=>commitment(d);
const bindingHash=b=>commitment(normalizeBindings(b));
const witnessFields=['kind','targetHash','revision','priorRevision','priorVersionHash','priorDeploymentHash','priorNumber','versionCount','deploymentCount','versionHistory','deploymentHistory','priorBindingsHash','bindingsHash','packageDigest','packageBytes','assetDigest','schemaDigest','notBefore'];
const recoveryKind=initialRelease=>initialRelease?'zs-initial-candidate-closed-put-witness-v1':'zs-ordinary-put-witness-v1';
function verifyOrdinaryRecoveryWitness(w){return verifyRecoveryWitnessFor(w,false)}
function verifyInitialReleaseClosedRecoveryWitness(w){return verifyRecoveryWitnessFor(w,true)}
function verifyRecoveryWitnessFor(w,initialRelease){
 if(!plainObject(w)||Object.keys(w).length!==witnessFields.length||witnessFields.some(k=>!Object.hasOwn(w,k))||w.kind!==recoveryKind(initialRelease)||!['targetHash','priorVersionHash','priorDeploymentHash','versionHistory','deploymentHistory','priorBindingsHash','bindingsHash','packageDigest','assetDigest','schemaDigest'].every(k=>hex(w[k]))||!['revision','priorRevision'].every(k=>/^[a-f0-9]{40}$/.test(w[k]||''))||w.revision===w.priorRevision||!Number.isSafeInteger(w.priorNumber)||w.priorNumber<1||!Number.isSafeInteger(w.priorNumber+1)||!['versionCount','deploymentCount'].every(k=>Number.isSafeInteger(w[k])&&w[k]>=1&&w[k]<100)||!Number.isSafeInteger(w.packageBytes)||w.packageBytes<1||w.packageBytes>64*1024*1024||!Number.isSafeInteger(w.notBefore)||w.notBefore<1)fail('RECOVERY_WITNESS');
 return Object.freeze(Object.fromEntries(witnessFields.map(k=>[k,w[k]])));
}
function ordinaryRecoveryWitness(options){return recoveryWitnessFor(options,false)}
function initialReleaseClosedRecoveryWitness(options){return recoveryWitnessFor(options,true)}
function recoveryWitnessFor({upload,pack,targetHash,revision,schemaDigest,notBefore}={},initialRelease){
 const prior=(initialRelease?initialReleaseClosedUploads:ordinaryUploads).get(upload),p=ordinaryPriorProofs.get(prior);
 verifyPack(pack,initialRelease?initialReleaseModuleName:moduleName);
 if(!p||upload.packageDigest!==pack.digest||upload.assetDigest!==pack.pdf.digest||!Number.isSafeInteger(notBefore)||notBefore<p.observedAt||notBefore-p.observedAt>300000||upload.expected.find(b=>b.name==='ZS_APP_PRODUCTION_REVISION')?.text!==revision)fail('RECOVERY_WITNESS');
 const vs=p.versions.result,ds=p.deployments.result.deployments;
 const w={kind:recoveryKind(initialRelease),targetHash,revision,priorRevision:prior.priorRevision,priorVersionHash:versionPin(prior.priorId),priorDeploymentHash:deploymentPin(ds[0].id),priorNumber:prior.priorNumber,versionCount:vs.length,deploymentCount:ds.length,versionHistory:versionHistory(vs),deploymentHistory:deploymentHistory(ds),priorBindingsHash:bindingHash(upload.expected.map(b=>b.name==='ZS_APP_PRODUCTION_REVISION'?{...b,text:prior.priorRevision}:b)),bindingsHash:bindingHash(upload.expected),packageDigest:pack.digest,packageBytes:pack.bytes,assetDigest:pack.pdf.digest,schemaDigest,notBefore};
 return verifyRecoveryWitnessFor(w,initialRelease);
}
// Recover only a verified present state. An unchanged state is not proof
// that a pending/late PUT will never take effect, and NEVER grants retry.
function ordinaryRecoveryInventory(options){return recoveryInventoryFor(options,false)}
function initialReleaseClosedRecoveryInventory(options){return recoveryInventoryFor(options,true)}
function recoveryInventoryFor({witness,versions,deployments,now}={},initialRelease){
 const w=verifyRecoveryWitnessFor(witness,initialRelease),a=versions?.result,ds=deployments?.result?.deployments;
 if(!Array.isArray(a)||!Array.isArray(ds)||!Number.isFinite(now)||now<w.notBefore)fail('RECOVERY_HISTORY');
 const increment=a.length-w.versionCount;
 if(![0,1].includes(increment)||ds.length!==w.deploymentCount+increment)fail('RECOVERY_HISTORY');
 const id=ds[0]?.versions?.[0]?.version_id;
 const v=verifyOrdinaryInventoryObservation({versions,deployments,priorId:id,priorRevision:increment?w.revision:w.priorRevision,now});
 if(v.priorNumber!==w.priorNumber+increment)fail('RECOVERY_HISTORY');
 const old=a.filter(x=>!increment||x.id!==id),prior=old.find(x=>x.number===w.priorNumber),oldDs=ds.slice(increment);
 if(!prior||versionPin(prior.id)!==w.priorVersionHash||deploymentPin(oldDs[0].id)!==w.priorDeploymentHash||oldDs[0].versions[0].version_id!==prior.id||versionHistory(old)!==w.versionHistory||deploymentHistory(oldDs)!==w.deploymentHistory||increment&&(Date.parse(ds[0].created_on)<w.notBefore||Date.parse(ds[0].created_on)<Date.parse(oldDs[0].created_on)))fail('RECOVERY_HISTORY');
 return Object.freeze({id,number:v.priorNumber,updated:increment===1,versionHash:versionPin(id),deploymentHash:deploymentPin(ds[0].id),remoteAuthorized:false});
}
function verifyOrdinaryRecovery(options){return verifyRecoveryFor(options,false)}
function verifyInitialReleaseClosedRecovery(options){return verifyRecoveryFor(options,true)}
function verifyInitialReleaseFriendshipObservation({schema,...options}={}){
 const {ordinarySchemaPlan,verifyInitialFriendshipSchema}=require('./app-native-production-last-access-schema.cjs');
 const oldDigest=hash(JSON.stringify(ordinarySchemaPlan().objects.map(x=>[x.type,x.name,x.tbl_name,x.sql])));
 if(options.witness?.schemaDigest!==oldDigest)fail('FRIENDSHIP_SCHEMA_SOURCE');
 const checked=verifyInitialFriendshipSchema(schema);
 return verifyRecoveryFor({...options,schemaDigest:checked.catalogDigest},true,checked.catalogDigest);
}
function verifyRecoveryFor({witness,versions,deployments,version,bindings,secrets,settings,schemaDigest,now}={},initialRelease,friendshipDigest){
 const w=verifyRecoveryWitnessFor(witness,initialRelease),current=recoveryInventoryFor({witness:w,versions,deployments,now},initialRelease);
 const expectedModule=initialRelease?initialReleaseModuleName:moduleName,tagPrefix=initialRelease?'zs-initial-candidate-closed-':'zs-normal-closed-';
 const expectedHash=current.updated?w.bindingsHash:w.priorBindingsHash,actual=normalizeBindings(bindings);
 if(friendshipDigest!==undefined&&(!initialRelease||!current.updated)||schemaDigest!==(friendshipDigest===undefined?w.schemaDigest:friendshipDigest)||version?.id!==current.id||version.number!==current.number||bindingHash(actual)!==expectedHash||bindingHash(settings?.bindings)!==expectedHash||actual.find(b=>b.name===closedFlag)?.text!=='false'||actual.find(b=>b.name==='ZS_APP_PRODUCTION_REVISION')?.text!==(current.updated?w.revision:w.priorRevision)||!Array.isArray(secrets)||secrets.some(b=>b?.type!=='secret_text')||!eq(secrets.map(b=>b.name).sort(),[...priorSecrets,receiptSecret].sort()))fail('RECOVERY_BINDINGS');
 if(current.updated){
  const m=version.modules,main=Array.isArray(m)?m.filter(x=>x?.name===expectedModule):[],cfg=version.assets?.config,raw=main[0]?.content_base64,at=Date.parse(version.created_on);
  if(main.length!==1||typeof raw!=='string'||raw.length!==Math.ceil(w.packageBytes/3)*4)fail('RECOVERY_CODE');
  const code=Buffer.from(raw,'base64');
  if(code.length!==w.packageBytes||code.toString('base64')!==raw||hash(code)!==w.packageDigest||!ordinaryModulesMatch(m,cfg,{main:expectedModule,modules:{[expectedModule]:code},pdf:{config:pdfConfig}})||!Array.isArray(version.urls)||version.urls.length!==0||version.main_module!==expectedModule||version.compatibility_date!=='2026-11-24'||version.compatibility_flags!==undefined&&(!Array.isArray(version.compatibility_flags)||version.compatibility_flags.length!==0)||version.cache_options?.enabled!==false||version.annotations?.['workers/tag']!==tagPrefix+hash(w.packageDigest+'\n'+w.assetDigest).slice(0,40)||!Number.isFinite(at)||at<w.notBefore||at>now||!(cfg?.run_worker_first===true||eq(cfg?.run_worker_first,['/*']))||cfg?.html_handling!=='none'||cfg?.not_found_handling!=='none'||cfg.base_path!==undefined&&cfg.base_path!=='/')fail('RECOVERY_CODE');
 }
 return Object.freeze({state:current.updated?'updated-state-observed':'prior-state-observed-no-retry',activeVersion:current.number,versionHash:current.versionHash,deploymentHash:current.deploymentHash,sourceRevision:w.revision,packageDigest:w.packageDigest,assetDigest:w.assetDigest,readOnly:true,rowsWritten:0,retryAllowed:false,deploymentAllowed:false,publicationAllowed:false,remoteAuthorized:false});
}
// GEN38: distinguish an intentional rollback observation from an unknown PUT
// that left the prior deployment active. This is a pure, non-authorizing
// contract: the source update must first have been verified and a subsequent
// single deployment must select its exact retained prior version. No new
// version, altered history, partial traffic or schema/binding drift allowed.
// It does not prove a real rollback was approved, that the entire D1 data
// set is unchanged, or that a subsequent deployment is authorized.
function verifyInitialReleaseClosedRollbackObservation({before,after,rollbackNotBefore}={}){
 const updated=verifyInitialReleaseClosedRecovery(before);
 if(updated.state!=='updated-state-observed'||!Number.isSafeInteger(rollbackNotBefore)||rollbackNotBefore<before.now||!Number.isSafeInteger(after?.now)||after.now<rollbackNotBefore)fail('ROLLBACK_SCOPE');
 const w=verifyInitialReleaseClosedRecoveryWitness(before.witness);
 const vs=before.versions.result,ds=before.deployments.result.deployments;
 const target=vs.find(x=>x.number===w.priorNumber);
 if(!target||versionPin(target.id)!==w.priorVersionHash||ds.length>=100||!Array.isArray(after.versions?.result)||!Array.isArray(after.deployments?.result?.deployments))fail('ROLLBACK_HISTORY');
 const next=after.deployments.result.deployments;
 if(next.length!==ds.length+1||!eq(next.slice(1),ds)||!eq(after.versions.result,vs))fail('ROLLBACK_HISTORY');
 for(const envelope of [after.versions,after.deployments])if(envelope?.errors!=null&&(!Array.isArray(envelope.errors)||envelope.errors.length))fail('ROLLBACK_HISTORY');
 ordinaryPage(after.versions,vs.length);
 inventory(after.versions,vs.length);
 // When the provider omits deployment pagination metadata, the verified
 // complete source inventory plus exact unchanged suffix proves this one
 // transition. Contradictory metadata never falls back to that rule.
 if(after.deployments.result_info!==undefined)ordinaryPage(after.deployments,next.length);
 const checked=deployList(after.deployments,[target.id,...ds.map(x=>x.versions[0].version_id)]);
 const at=Date.parse(checked[0].created_on);
 if(!Number.isFinite(at)||at<rollbackNotBefore||at>after.now||at<Date.parse(checked[1].created_on))fail('ROLLBACK_HISTORY');
 const actual=normalizeBindings(after.bindings);
 if(after.version?.id!==target.id||after.version.number!==target.number||!Array.isArray(after.version.urls)||after.version.urls.length!==0||after.schemaDigest!==w.schemaDigest||bindingHash(actual)!==w.priorBindingsHash||bindingHash(after.settings?.bindings)!==w.priorBindingsHash||actual.find(b=>b.name===closedFlag)?.text!=='false'||actual.find(b=>b.name==='ZS_APP_PRODUCTION_REVISION')?.text!==w.priorRevision||!Array.isArray(after.secrets)||after.secrets.some(b=>b?.type!=='secret_text')||!eq(after.secrets.map(b=>b.name).sort(),[...priorSecrets,receiptSecret].sort()))fail('ROLLBACK_BINDINGS');
 return Object.freeze({state:'rollback-observed',activeVersion:target.number,latestVersion:updated.activeVersion,versionHash:versionPin(target.id),deploymentHash:deploymentPin(checked[0].id),sourceRevision:w.revision,activeRevision:w.priorRevision,readOnly:true,retryAllowed:false,deploymentAllowed:false,publicationAllowed:false,remoteAuthorized:false});
}
// GEN48: verify a code-only return to the previously verified closed
// candidate after exactly one intervening version deployment. Keep the
// additive friendship schema; do not restore or mutate D1. This observes
// inventory/code/bindings/catalog only, not public routing, cron, LINE,
// data contents, real publication or authorization to perform a rollback.
function verifyInitialReleaseReclosureObservation({before,intermediate,after,updateNotBefore,reclosureNotBefore}={}){
 const closed=verifyInitialReleaseFriendshipObservation(before);
 if(closed.state!=='updated-state-observed'||![before.now,updateNotBefore,intermediate?.now,reclosureNotBefore,after?.now].every(Number.isSafeInteger)||before.now>updateNotBefore||updateNotBefore>intermediate.now||intermediate.now>reclosureNotBefore||reclosureNotBefore>after.now)fail('RECLOSURE_SCOPE');
 const priorId=before.version.id,newId=intermediate.versionId;
 const moved=verifyOrdinaryInventoryTransition({beforeVersions:before.versions,beforeDeployments:before.deployments,afterVersions:intermediate.versions,afterDeployments:intermediate.deployments,priorId,newId,notBefore:updateNotBefore,now:intermediate.now});
 if(moved.priorNumber!==closed.activeVersion||moved.deploymentCount>=100)fail('RECLOSURE_HISTORY');
 const vs=intermediate.versions.result,ds=intermediate.deployments.result.deployments,next=after.deployments?.result?.deployments;
 for(const e of [after.versions,after.deployments])if(e?.errors!=null&&(!Array.isArray(e.errors)||e.errors.length))fail('RECLOSURE_HISTORY');
 ordinaryPage(after.versions,vs.length);inventory(after.versions,vs.length);
 if(!eq(after.versions.result,vs)||!Array.isArray(next)||next.length!==ds.length+1||!eq(next.slice(1),ds))fail('RECLOSURE_HISTORY');
 if(after.deployments.result_info!==undefined)ordinaryPage(after.deployments,next.length);
 const checked=deployList(after.deployments,[priorId,...ds.map(d=>d.versions[0].version_id)]);
 const at=Date.parse(checked[0].created_on);
 if(!Number.isFinite(at)||at<reclosureNotBefore||at>after.now||at<Date.parse(checked[1].created_on))fail('RECLOSURE_HISTORY');
 // The real complete history has just been checked, including the return to
 // priorId. Reuse the original candidate's pinned code and binding witness
 // without treating the intervening version as the original upload.
 const restored=verifyInitialReleaseFriendshipObservation({...after,witness:before.witness,versions:before.versions,deployments:before.deployments});
 if(restored.state!=='updated-state-observed'||restored.activeVersion!==closed.activeVersion||restored.versionHash!==closed.versionHash)fail('RECLOSURE_CODE');
 return Object.freeze({state:'closed-candidate-code-schema-observed',activeVersion:closed.activeVersion,latestVersion:moved.newNumber,versionHash:restored.versionHash,deploymentHash:deploymentPin(checked[0].id),sourceRevision:restored.sourceRevision,schemaPreserved:true,publicSurfaceVerified:false,registrationPreserved:false,remoteAuthorized:false,publicationAllowed:false,deploymentAllowed:false,retryAllowed:false});
}
// GEN50: prepare one undeployed activation candidate from the exact
// observed closed source. Version Upload (not Script PUT) retains assets.
// No network, environment access, approval, publication or deployment.
// Caller must separately establish closure, current target, LINE identity,
// registration, quota and one-use authorization before any real request.
const releaseVersionCandidates=new WeakMap();
function prepareInitialReleaseVersionCandidate({input,workerId,before,messagingBotId,linkedBotId,messagingSecret,loginSecret}={}){
 const closed=verifyInitialReleaseFriendshipObservation(before);
 const target=require('./app-native-production-target.cjs').validateProductionTarget(input);
 const targetHash=require('./app-native-production-initialization-execution.cjs').targetCommitment({accountId:target.accountId,workerId,databaseId:target.databaseId});
 if(closed.state!=='updated-state-observed'||target.revision!==closed.sourceRevision||targetHash!==before.witness.targetHash||before.versions.result.length>=100||typeof messagingSecret!=='string'||!/^[0-9a-f]{32}$/i.test(messagingSecret)||typeof loginSecret!=='string'||!/^[0-9a-f]{32}$/i.test(loginSecret)||messagingSecret.toLowerCase()===loginSecret.toLowerCase())fail('RELEASE_VERSION_SCOPE');
 const old=normalizeBindings(before.bindings),base=sorted(publicBindingPlan(input,{lastAccessSchemaVerified:true}).bindings.concat([...priorSecrets,receiptSecret].map(name=>({name,type:'secret_text'}))));
 if(!eq(old,base))fail('RELEASE_VERSION_BINDINGS');
 const connection=require('./app-native-production-normal-package.cjs').initialReleaseConnectionPlan(input,{messagingBotId,linkedBotId});
 const extra=Object.entries(connection.desiredPlain).map(([name,text])=>({name,type:'plain_text',text}));
 if(extra.some(b=>old.some(o=>o.name===b.name))||old.some(b=>b.name==='APP_NATIVE_MESSAGING_SECRET'))fail('RELEASE_VERSION_BINDINGS');
 const expected=sorted(old.map(b=>b.name===closedFlag?{...b,text:'true'}:b).concat(extra,{name:'APP_NATIVE_MESSAGING_SECRET',type:'secret_text'}));
 if(expected.length>64||new Set(expected.map(b=>b.name)).size!==expected.length)fail('RELEASE_VERSION_BINDINGS');
 const bindings=expected.map(b=>b.name==='APP_NATIVE_MESSAGING_SECRET'?{...b,text:messagingSecret}:b.type==='secret_text'?{name:b.name,type:'inherit',old_name:b.name}:b);
 const tag='zs-initial-release-'+hash(closed.packageDigest+'\n'+closed.assetDigest+'\n'+bindingHash(expected)).slice(0,40);
 const code=Buffer.from(before.version.modules.find(m=>m.name===initialReleaseModuleName).content_base64,'base64');
 const metadata={main_module:initialReleaseModuleName,compatibility_date:'2026-11-24',compatibility_flags:[],cache_options:{enabled:false},bindings,keep_assets:true,assets:{config:pdfConfig},annotations:{'workers/tag':tag}};
 const form=new FormData();form.append('metadata',new Blob([JSON.stringify(metadata)],{type:'application/json'}),'metadata.json');form.append(initialReleaseModuleName,new Blob([code],{type:'application/javascript+module'}),initialReleaseModuleName);
 const candidate=Object.freeze({method:'POST',path:'workers/scripts/'+spec.worker+'/versions?bindings_inherit=strict',form,sourceVersion:closed.activeVersion,sourceVersionHash:closed.versionHash,sourceDeploymentHash:closed.deploymentHash,packageDigest:closed.packageDigest,assetDigest:closed.assetDigest,tag,assetReuseRequested:true,remoteAuthorized:false,deploymentAllowed:false,publicationAllowed:false});
 releaseVersionCandidates.set(candidate,{closed,code,expected,old,versions:JSON.parse(JSON.stringify(before.versions)),deployments:JSON.parse(JSON.stringify(before.deployments)),at:before.now});
 return candidate;
}
// Readback of the additional immutable version only. The original active
// deployment must be unchanged. Asset routing is checked, not asset bytes.
// This does not prove provider behavior or approve deployment.
// Script-wide secret listing describes the latest version. Read the active
// immutable version by its ID; never infer its bindings from latest settings.
// #517 APAC/title update is not the initial publication operation. Reuse its
// immutable-version multipart and readback contract, but preserve every existing
// binding except the exact D1 identity and source revision. Pure/offline only:
// the runner must separately establish owner authority, exact source provenance,
// closed routes, both DB snapshots/bookmarks and measured quota before POST.
const apacVersionPins=Object.freeze({
 sourceRevision:'bedbc67e635d4c30c442a9744777e0e9e0295eaa',
 revision:'fdded946e2b460e18ccfc5411cbea626c7a66460',
 sourceId:'f53689ca-9164-4255-9164-6be17cd031e2',
 targetId:'8c1b5f39-966a-441b-87ba-e57d07ab44a7',
 activeNumber:8,versionCount:7,deploymentCount:6,
 activeVersionHash:'119976c652d255c520176388d26adb56d059786d8e1c162e421ed31b5be9882c',
 activeDeploymentHash:'586ce0396b1ca5b21e9beb3ced531acdf94d3bc1fd32b8bc167866f0063942f2',
 packageDigest:'dc8a300146a452a2e683f91c995e2ff191a8b2ef18584574281a15a39107cf82',
 assetDigest:'4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99'
});
function apacBindingTransition({input,before,pins}={}){
 const target=require('./app-native-production-target.cjs').validateProductionTarget(input);
 if(!pins||target.databaseId!==pins.sourceId||target.revision!==pins.sourceRevision||
  !uuid(pins.targetId)||pins.sourceId===pins.targetId||!/^[a-f0-9]{40}$/.test(pins.revision||'')||pins.revision===pins.sourceRevision)fail('APAC_TARGET');
 const nextInput={...input,databaseId:pins.targetId,revision:pins.revision};
 require('./app-native-production-target.cjs').validateProductionTarget(nextInput);
 const activeVersion=before.activeVersion??before.version;
 if(activeVersion?.id!==before.version?.id||activeVersion?.number!==before.version?.number)fail('APAC_BINDINGS');
 const old=normalizeBindings(before.bindings),active=normalizeBindings(activeVersion?.resources?.bindings),settings=normalizeBindings(before.settings?.bindings);
 if(Object.hasOwn(before.version,'bindings')&&!eq(normalizeBindings(before.version.bindings),old))fail('APAC_BINDINGS');
 const bot=old.find(b=>b.name==='APP_NATIVE_MESSAGING_BOT_ID')?.text,linked=old.find(b=>b.name==='APP_NATIVE_LINE_FRIENDSHIP_BOT_ID')?.text;
 const connection=require('./app-native-production-normal-package.cjs').initialReleaseConnectionPlan(input,{messagingBotId:bot,linkedBotId:linked});
 const secrets=[...priorSecrets,receiptSecret,'APP_NATIVE_MESSAGING_SECRET'].sort();
 const base=publicBindingPlan(input,{lastAccessSchemaVerified:true}).bindings.map(b=>b.name===closedFlag?{...b,text:'true'}:b);
 const priorExpected=sorted(base.concat(Object.entries(connection.desiredPlain).map(([name,text])=>({name,type:'plain_text',text})),secrets.map(name=>({name,type:'secret_text'}))));
 if(!eq(old,priorExpected)||!eq(active,old)||!eq(settings,old)||!Array.isArray(before.secrets)||before.secrets.some(b=>b?.type!=='secret_text')||!eq(before.secrets.map(b=>b.name).sort(),secrets))fail('APAC_BINDINGS');
 const expected=old.map(b=>b.name==='APP_NATIVE_BFF_DB'?{...b,id:pins.targetId}:b.name==='ZS_APP_PRODUCTION_REVISION'?{...b,text:pins.revision}:b);
 return {nextInput,old,expected,bindings:expected.map(b=>b.type==='secret_text'?{name:b.name,type:'inherit',old_name:b.name}:b)};
}
function prepareApacVersionCandidateFor({input,before,pack,pins}={}){
 verifyPack(pack,initialReleaseModuleName);
 if(!pins||![pins.activeVersionHash,pins.activeDeploymentHash,pins.packageDigest,pins.assetDigest].every(hex)||pack.pdf.digest!==pins.assetDigest||pack.digest===pins.packageDigest)fail('APAC_PACKAGE');
 const {old,expected,bindings}=apacBindingTransition({input,before,pins});
 const v=before.version,now=before.now,prior=verifyOrdinaryPrior({versions:before.versions,deployments:before.deployments,priorId:v.id,priorRevision:pins.sourceRevision,now});
 if(prior.priorNumber!==pins.activeNumber||v.number!==pins.activeNumber||versionPin(v.id)!==pins.activeVersionHash||before.versions.result.length!==pins.versionCount||before.deployments.result.deployments.length!==pins.deploymentCount||deploymentPin(before.deployments.result.deployments[0].id)!==pins.activeDeploymentHash)fail('APAC_PRIOR');
 const codeModule=v.modules?.find(m=>m.name===initialReleaseModuleName);
 const oldCode=Buffer.from(codeModule?.content_base64||'','base64'),cfg=v.assets?.config;
 const oldTag='zs-initial-release-'+hash(pins.packageDigest+'\n'+pins.assetDigest+'\n'+bindingHash(old)).slice(0,40);
 if(hash(oldCode)!==pins.packageDigest||v.annotations?.['workers/tag']!==oldTag||v.main_module!==initialReleaseModuleName||!Array.isArray(v.urls)||v.urls.length!==0||v.compatibility_date!=='2026-11-24'||v.compatibility_flags!==undefined&&(!Array.isArray(v.compatibility_flags)||v.compatibility_flags.length!==0)||v.cache_options?.enabled!==false||!ordinaryModulesMatch(v.modules,cfg,{main:initialReleaseModuleName,modules:{[initialReleaseModuleName]:oldCode},pdf:{config:pdfConfig}})||!(cfg?.run_worker_first===true||eq(cfg?.run_worker_first,['/*']))||cfg.html_handling!=='none'||cfg.not_found_handling!=='none'||cfg.base_path!==undefined&&cfg.base_path!=='/')fail('APAC_PRIOR_CODE');
 const code=Buffer.from(pack.modules[pack.main]),tag='zs-apac-title-'+hash(pack.digest+'\n'+pack.pdf.digest+'\n'+bindingHash(expected)).slice(0,40);
 const metadata={main_module:initialReleaseModuleName,compatibility_date:'2026-11-24',compatibility_flags:[],cache_options:{enabled:false},bindings,keep_assets:true,assets:{config:pdfConfig},annotations:{'workers/tag':tag}};
 const form=new FormData();form.append('metadata',new Blob([JSON.stringify(metadata)],{type:'application/json'}),'metadata.json');form.append(initialReleaseModuleName,new Blob([code],{type:'application/javascript+module'}),initialReleaseModuleName);
 const candidate=Object.freeze({method:'POST',path:'workers/scripts/'+spec.worker+'/versions?bindings_inherit=strict',form,sourceVersion:prior.priorNumber,sourceVersionHash:pins.activeVersionHash,sourceDeploymentHash:pins.activeDeploymentHash,packageDigest:pack.digest,assetDigest:pack.pdf.digest,tag,assetReuseRequested:true,remoteAuthorized:false,deploymentAllowed:false,publicationAllowed:false});
 releaseVersionCandidates.set(candidate,{closed:{activeVersion:prior.priorNumber,deploymentHash:pins.activeDeploymentHash,packageDigest:pack.digest,assetDigest:pack.pdf.digest},code,expected,old,versions:JSON.parse(JSON.stringify(before.versions)),deployments:JSON.parse(JSON.stringify(before.deployments)),at:now});
 return candidate;
}
function prepareApacVersionCandidate(options){return prepareApacVersionCandidateFor({...options,pins:apacVersionPins})}
function verifyInitialReleaseVersionCreated({candidate,versions,deployments,version,bindings,activeVersion,latestSecrets,now}={}){
 const p=releaseVersionCandidates.get(candidate);
 if(!p||!Number.isSafeInteger(now)||now<p.at)fail('RELEASE_VERSION_READBACK');
 const old=p.versions.result,ds=p.deployments.result.deployments,n=old.length,id=version?.id;
 for(const e of [versions,deployments])if(e?.errors!=null&&(!Array.isArray(e.errors)||e.errors.length))fail('RELEASE_VERSION_HISTORY');
 ordinaryPage(versions,n+1);const all=inventory(versions,n+1);
 ordinaryPage(deployments,ds.length,p.versions);deployList(deployments,ds.map(d=>d.versions[0].version_id));
 if(!uuid(id)||old.some(v=>v.id===id)||!eq(all.filter(v=>v.id!==id),old)||all.find(v=>v.id===id)?.number!==p.closed.activeVersion+1||!eq(deployments.result.deployments,ds))fail('RELEASE_VERSION_HISTORY');
 const cfg=version.assets?.config,created=Date.parse(version.created_on),main=p.main??initialReleaseModuleName;
 if(version.number!==p.closed.activeVersion+1||!Number.isFinite(created)||created<p.at||created>now||!Array.isArray(version.urls)||version.urls.length!==0||version.main_module!==main||version.compatibility_date!=='2026-11-24'||version.compatibility_flags!==undefined&&(!Array.isArray(version.compatibility_flags)||version.compatibility_flags.length!==0)||version.cache_options?.enabled!==false||version.annotations?.['workers/tag']!==candidate.tag||!ordinaryModulesMatch(version.modules,cfg,{main,modules:{[main]:p.code},pdf:{config:pdfConfig}})||!(cfg?.run_worker_first===true||eq(cfg?.run_worker_first,['/*']))||cfg.html_handling!=='none'||cfg.not_found_handling!=='none'||cfg.base_path!==undefined&&cfg.base_path!=='/')fail('RELEASE_VERSION_CODE');
 if(activeVersion?.id!==ds[0].versions[0].version_id||activeVersion.number!==p.closed.activeVersion||!eq(normalizeBindings(activeVersion.resources?.bindings),p.old)||!eq(normalizeBindings(bindings),p.expected)||!Array.isArray(latestSecrets)||latestSecrets.some(b=>b?.type!=='secret_text')||!eq(latestSecrets.map(b=>b.name).sort(),p.expected.filter(b=>b.type==='secret_text').map(b=>b.name).sort()))fail('RELEASE_VERSION_BINDINGS');
 return Object.freeze({state:'release-version-created-not-deployed',activeVersion:p.closed.activeVersion,createdVersion:version.number,createdVersionHash:versionPin(id),activeDeploymentHash:p.closed.deploymentHash,packageDigest:p.closed.packageDigest,assetDigest:p.closed.assetDigest,assetContentsVerified:false,publicSurfaceVerified:false,remoteAuthorized:false,deploymentAllowed:false,publicationAllowed:false,retryAllowed:false});
}
// GEN59: use Cloudflare's standard deployment endpoint for an immutable
// already-created version. This is a pure inventory/request contract only.
// Caller still needs target, current code/bindings/schema/registration,
// closed routes/previews/schedules, quota, approval and exclusive execution.
// No credential, network, upload, public route, Cron or database operation.
const existingDeploymentPlans=new WeakMap();
function prepareExistingVersionDeployment({versions,deployments,now,activeNumber,createdNumber,activeVersionHash,createdVersionHash,activeDeploymentHash,versionCount,deploymentCount}={}){
 if(![now,activeNumber,createdNumber,versionCount,deploymentCount].every(Number.isSafeInteger)||activeNumber<1||createdNumber!==activeNumber+1||versionCount<3||versionCount>=100||deploymentCount!==versionCount-2||![activeVersionHash,createdVersionHash,activeDeploymentHash].every(hex))fail('EXISTING_VERSION_SCOPE');
 for(const e of [versions,deployments])if(e?.errors!=null&&(!Array.isArray(e.errors)||e.errors.length))fail('EXISTING_VERSION_HISTORY');
 ordinaryPage(versions,versionCount);
 const vs=inventory(versions,versionCount),ordered=[...vs].sort((a,b)=>b.number-a.number);
 if(ordered[0].number!==createdNumber||ordered[1].number!==activeNumber||ordered.some((v,i)=>v.number!==createdNumber-i||v.number<1)||versionPin(ordered[0].id)!==createdVersionHash||versionPin(ordered[1].id)!==activeVersionHash)fail('EXISTING_VERSION_PIN');
 // The previously verified undeployed version is excluded ONLY for the
 // historical completeness check; retain the real inventory for readback.
 ordinaryPage(deployments,deploymentCount,{result:ordered.slice(1)});
 const ds=deployList(deployments,ordered.slice(1,-1).map(v=>v.id));
 if(deploymentPin(ds[0].id)!==activeDeploymentHash||ds.some((d,i)=>Date.parse(d.created_on)>now||i>0&&Date.parse(d.created_on)>Date.parse(ds[i-1].created_on)))fail('EXISTING_DEPLOYMENT_PIN');
 const request=id=>Object.freeze({method:'POST',path:'workers/scripts/'+spec.worker+'/deployments',body:JSON.stringify({strategy:'percentage',versions:[{version_id:id,percentage:100}]}),remoteAuthorized:false,publicationAllowed:false,deploymentAllowed:false,retryAllowed:false});
 const plan=request(ordered[0].id);
 existingDeploymentPlans.set(plan,{vs:JSON.parse(JSON.stringify(vs)),ds:JSON.parse(JSON.stringify(deployments.result.deployments)),active:ordered[1].id,candidate:ordered[0].id,activeNumber,createdNumber,at:now,request});
 return plan;
}
function verifyExistingVersionDeployment({plan,versions,deployments,notBefore,now}={}){
 const p=existingDeploymentPlans.get(plan);
 if(!p||![notBefore,now].every(Number.isSafeInteger)||notBefore<p.at||notBefore-p.at>300000||now<notBefore)fail('EXISTING_DEPLOYMENT_SCOPE');
 for(const e of [versions,deployments])if(e?.errors!=null&&(!Array.isArray(e.errors)||e.errors.length))fail('EXISTING_DEPLOYMENT_HISTORY');
 ordinaryPage(versions,p.vs.length);
 const vs=inventory(versions,p.vs.length),ds=deployments?.result?.deployments;
 if(!eq(vs,p.vs)||!Array.isArray(ds)||ds.length!==p.ds.length+1||!eq(ds.slice(1),p.ds))fail('EXISTING_DEPLOYMENT_HISTORY');
 if(deployments.result_info!==undefined)ordinaryPage(deployments,ds.length);
 const checked=deployList(deployments,[p.candidate,...p.ds.map(d=>d.versions[0].version_id)]);
 const at=Date.parse(checked[0].created_on);
 if(!Number.isFinite(at)||at<notBefore||at>now||at<Date.parse(checked[1].created_on))fail('EXISTING_DEPLOYMENT_HISTORY');
 const rollbackPlan=p.request(p.active);
 existingDeploymentPlans.set(rollbackPlan,{...p,ds:JSON.parse(JSON.stringify(ds)),active:p.candidate,candidate:p.active,activeNumber:p.createdNumber,createdNumber:p.activeNumber,at:now});
 return Object.freeze({state:'existing-version-deployment-observed',activeVersion:p.createdNumber,versionHash:versionPin(p.candidate),deploymentHash:deploymentPin(checked[0].id),versionCount:vs.length,deploymentCount:ds.length,rollbackPlan,publicSurfaceVerified:false,registrationPreserved:false,remoteAuthorized:false,publicationAllowed:false,deploymentAllowed:false,retryAllowed:false});
}

// GEN60: re-verify both immutable versions without reconstructing the upload
// form or reading any secret value. The initial inventory is already complete
// and pinned; project its verified historical subset solely for the existing
// Version 7 witness check. Actual live settings are checked independently.
const existingReleasePlans=new WeakMap();
function verifyExistingReleasePair({input,workerId,observation,pins,inventoryPlan,after=false}={}){
 const p=existingDeploymentPlans.get(inventoryPlan),x=observation;
 if(!p||!x||!Number.isSafeInteger(x.now)||x.priorVersion?.id!==p.active||x.priorVersion.number!==p.activeNumber||x.candidateVersion?.id!==p.candidate||x.candidateVersion.number!==p.createdNumber||!hex(pins?.packageDigest)||!hex(pins?.assetDigest))fail('EXISTING_RELEASE_PAIR');
 const target=require('./app-native-production-target.cjs').validateProductionTarget(input);
 const targetHash=require('./app-native-production-initialization-execution.cjs').targetCommitment({accountId:target.accountId,workerId,databaseId:target.databaseId});
 const w=verifyInitialReleaseClosedRecoveryWitness(x.witness);
 if(w.targetHash!==targetHash||w.revision!==target.revision||w.packageDigest!==pins.packageDigest||w.assetDigest!==pins.assetDigest)fail('EXISTING_RELEASE_TARGET');
 const old=normalizeBindings(x.priorBindings),base=sorted(publicBindingPlan(input,{lastAccessSchemaVerified:true}).bindings.concat([...priorSecrets,receiptSecret].map(name=>({name,type:'secret_text'}))));
 if(!eq(old,base))fail('EXISTING_RELEASE_BINDINGS');
 const historical=p.vs.filter(v=>v.id!==p.candidate);
 const closed=verifyInitialReleaseFriendshipObservation({witness:w,versions:{success:true,result:historical,result_info:{page:1,count:historical.length,total_count:historical.length,total_pages:1}},deployments:{success:true,result:{deployments:p.ds}},version:x.priorVersion,bindings:old,settings:{bindings:old},secrets:old.filter(b=>b.type==='secret_text'),schema:x.schema,now:x.now});
 if(closed.state!=='updated-state-observed'||closed.versionHash!==pins.activeVersionHash||closed.deploymentHash!==pins.activeDeploymentHash)fail('EXISTING_RELEASE_SOURCE');
 const actual=normalizeBindings(x.candidateBindings),bot=actual.find(b=>b.name==='APP_NATIVE_MESSAGING_BOT_ID')?.text,linked=actual.find(b=>b.name==='APP_NATIVE_LINE_FRIENDSHIP_BOT_ID')?.text;
 const connection=require('./app-native-production-normal-package.cjs').initialReleaseConnectionPlan(input,{messagingBotId:bot,linkedBotId:linked});
 const extra=Object.entries(connection.desiredPlain).map(([name,text])=>({name,type:'plain_text',text}));
 const expected=sorted(old.map(b=>b.name===closedFlag?{...b,text:'true'}:b).concat(extra,{name:'APP_NATIVE_MESSAGING_SECRET',type:'secret_text'}));
 const live=normalizeBindings(x.settings?.bindings);
 if(!eq(actual,expected)||(!eq(live,expected)&&(after||!eq(live,old)))||!Array.isArray(x.latestSecrets)||x.latestSecrets.some(b=>b?.type!=='secret_text')||!eq(x.latestSecrets.map(b=>b.name).sort(),expected.filter(b=>b.type==='secret_text').map(b=>b.name).sort()))fail('EXISTING_RELEASE_BINDINGS');
 const v=x.candidateVersion,cfg=v.assets?.config,at=Date.parse(v.created_on),tag='zs-initial-release-'+hash(w.packageDigest+'\n'+w.assetDigest+'\n'+bindingHash(expected)).slice(0,40);
 const code=Buffer.from(x.priorVersion.modules.find(m=>m.name===initialReleaseModuleName).content_base64,'base64');
 if(!Number.isFinite(at)||at<Date.parse(x.priorVersion.created_on)||at>x.now||!Array.isArray(v.urls)||v.urls.length!==0||v.main_module!==initialReleaseModuleName||v.compatibility_date!=='2026-11-24'||v.compatibility_flags!==undefined&&(!Array.isArray(v.compatibility_flags)||v.compatibility_flags.length!==0)||v.cache_options?.enabled!==false||v.annotations?.['workers/tag']!==tag||!ordinaryModulesMatch(v.modules,cfg,{main:initialReleaseModuleName,modules:{[initialReleaseModuleName]:code},pdf:{config:pdfConfig}})||!(cfg?.run_worker_first===true||eq(cfg?.run_worker_first,['/*']))||cfg.html_handling!=='none'||cfg.not_found_handling!=='none'||cfg.base_path!==undefined&&cfg.base_path!=='/')fail('EXISTING_RELEASE_CODE');
 return true;
}
function prepareExistingReleaseActivation({input,workerId,observation,pins}={}){
 const x=observation;
 const plan=prepareExistingVersionDeployment({...pins,versions:x?.versions,deployments:x?.deployments,now:x?.now});
 verifyExistingReleasePair({input,workerId,observation:x,pins,inventoryPlan:plan});
 existingReleasePlans.set(plan,{input:JSON.parse(JSON.stringify(input)),workerId,pins:Object.freeze({...pins})});
 return plan;
}
function verifyExistingReleaseActivation({plan,observation,notBefore}={}){
 const p=existingReleasePlans.get(plan),x=observation;
 if(!p)fail('EXISTING_RELEASE_PLAN');
 const transition=verifyExistingVersionDeployment({plan,versions:x?.versions,deployments:x?.deployments,notBefore,now:x?.now});
 verifyExistingReleasePair({...p,observation:x,inventoryPlan:plan,after:true});
 return transition;
}

function ordinarySettingsEvidence(settings,worker,runtimeVersions=[]){
 const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const owns=(x,k)=>object(x)&&Object.hasOwn(x,k);
 const field=(x,k,ok)=>!owns(x,k)?'OMITTED':ok(x[k])?'MATCH':'MISMATCH';
 const date=x=>x==='2026-11-24',flags=x=>Array.isArray(x)&&x.length===0,cache=x=>object(x)&&x.enabled===false,obs=x=>object(x)&&x.enabled===false,off=x=>x===false;
 const definitions=[['compatibility_date',date],['compatibility_flags',flags],['cache_options',cache]];
 const out={settings:Object.fromEntries([...definitions,['observability',obs],['logpush',off]].map(([k,ok])=>[k,field(settings,k,ok)])),runtime:[],worker:{observability:field(worker,'observability',obs),logpush:field(worker,'logpush',off)}};
 let invalid=!object(settings)||!Array.isArray(runtimeVersions);
 const sources=[];
 for(const version of Array.isArray(runtimeVersions)?runtimeVersions:[]){
  if(!object(version)){invalid=true;continue}
  if(owns(version,'resources')&&!object(version.resources)){invalid=true;continue}
  if(owns(version.resources,'script_runtime')){
   if(!object(version.resources.script_runtime)){invalid=true;continue}
   sources.push({kind:'SCRIPT_VERSION_RUNTIME',value:version.resources.script_runtime});
  }
  if(definitions.some(([k])=>owns(version,k)))sources.push({kind:'VERSION_FIELDS',value:version});
 }
 for(const {kind,value} of sources){
  const row={kind,...Object.fromEntries(definitions.map(([k,ok])=>[k,field(value,k,ok)]))};
  // The documented empty-flags omission is only useful in a runtime
  // observation that positively supplies its date and disabled cache.
  if(row.compatibility_flags==='OMITTED'&&row.compatibility_date==='MATCH'&&row.cache_options==='MATCH')row.compatibility_flags='EMPTY_BY_VERSION_CONTRACT';
  out.runtime.push(row);
 }
 const matches=k=>out.settings[k]==='MATCH'||out.settings[k]==='OMITTED'&&out.runtime.some(r=>r[k]==='MATCH'||k==='compatibility_flags'&&r[k]==='EMPTY_BY_VERSION_CONTRACT');
 const noConflict=Object.values(out.settings).every(x=>x!=='MISMATCH')&&out.runtime.every(r=>Object.values(r).every(x=>x!=='MISMATCH'));
 // The same fixed Worker listing must independently prove both disabled.
 const workerProof=['observability','logpush'].every(k=>out.worker[k]==='MATCH'&&(out.settings[k]==='MATCH'||out.settings[k]==='OMITTED'));
 return {valid:!invalid&&noConflict&&definitions.every(([k])=>matches(k))&&workerProof,shape:out};
}
// Public ordinary code update: reuse the immutable version and deployment
// contracts. Pure/offline only. No authorization, credential or network here.
// First implementation requires the complete linear history, latest=active.
// Non-linear history after rollback needs independently verified reconciliation.
const publicUpdates=new WeakMap(),publicActivations=new WeakMap(),entryUpdates=new WeakMap(),entryActivations=new WeakMap(),entryObservedActivations=new WeakMap(),entryCronPlans=new WeakMap(),entryRecoveryObserved=new WeakMap(),entryRecoveryTransitions=new WeakMap();
const publicCron=['0 15 * * *','0-9 3 * * *'];
function publicSnapshot({input,workerId,x,expected,alternate,entrySchemaPrepared=false,entryCronPrepared=false,participationLockSchemaDigest,parkingSchemaDigest}){
 const target=require('./app-native-production-target.cjs').validateProductionTarget(input),w=x?.worker,s=x?.subdomain;
 const empty=a=>Array.isArray(a)&&a.length===0;
 const schedules=x?.schedules;
 if(!/^[a-f0-9]{32}$/.test(workerId||'')||x?.accountId!==target.accountId||x.database?.uuid!==target.databaseId||x.database.name!==spec.database+'-apac'||
   w?.id!==workerId||w.name!==spec.worker||!Number.isFinite(Date.parse(w.deployed_on))||w.observability?.enabled!==false||w.logpush!==false||
   w.subdomain?.enabled!==true||w.subdomain?.previews_enabled!==false||s?.enabled!==true||s.previews_enabled!==false||
   !empty(x.domains)||!empty(x.zones)||!empty(x.pages)||!Array.isArray(x.scripts)||x.scripts.length!==1||x.scripts[0]?.id!==spec.worker||x.scripts[0].routes!=null&&!empty(x.scripts[0].routes)||
   !Array.isArray(schedules)||!eq(schedules.map(v=>v?.cron).sort(),entryCronPrepared&&entrySchemaPrepared?[...publicCron,'*/5 * * * *'].sort():publicCron))fail('PUBLIC_SURFACE');
 // Check all supplied runtime views as well as the immutable code and
 // active binding views. An explicitly contradictory setting is never
 // excused by another matching observation.
 if(x.runtimeVersions!==undefined&&!Array.isArray(x.runtimeVersions))fail('PUBLIC_SETTINGS');
 const runtime=[x.version,x.activeVersion,...(x.created===undefined?[]:[x.created]),...(x.runtimeVersions||[])];
 if(!ordinarySettingsEvidence(x.settings,w,runtime).valid)fail('PUBLIC_SETTINGS');
 const live=normalizeBindings(x.settings?.bindings);
 if(!eq(live,expected)&&(!alternate||!eq(live,alternate)))fail('PUBLIC_SETTINGS');
 if(!Array.isArray(x.secrets)||x.secrets.some(b=>b?.type!=='secret_text')||!eq(x.secrets.map(b=>b.name).sort(),expected.filter(b=>b.type==='secret_text').map(b=>b.name).sort()))fail('PUBLIC_SECRETS');
 if(participationLockSchemaDigest!==undefined||parkingSchemaDigest!==undefined){
  if(!entrySchemaPrepared||!entryCronPrepared)fail('ENTRY_PARTICIPATION_LOCK_SCHEMA');
  const plan=require('./app-native-production-parking-release-catalog.cjs').selectProductionParkingReleaseCatalog({participationLockSchemaDigest,parkingSchemaDigest,allowLedgerOverlay:!!parkingSchemaDigest});
  const actual=plan.verify(x.schema).catalogDigest;
  if(actual!==(parkingSchemaDigest??participationLockSchemaDigest)&&!(parkingSchemaDigest&&actual===require('./q29-production-ledger-catalog.cjs').catalogPlan().afterDigest))fail('ENTRY_PARTICIPATION_LOCK_SCHEMA');
  if(parkingSchemaDigest&&actual!==parkingSchemaDigest)require('./q29-production-ledger-catalog.cjs').verifyCertifiedState(x.schema.ledgerState);
  return actual;
 }
 return (entrySchemaPrepared?require('./app-native-production-entry-schema.cjs').verifyProductionEntrySchema(x.schema):require('./app-native-production-receipt-schema.cjs').verifyProductionReceiptSchema(x.schema)).catalogDigest;
}
function publicVersion(v,expected,code,tag,main=initialReleaseModuleName){
 const cfg=v?.assets?.config;
 if(!uuid(v?.id)||!Number.isSafeInteger(v.number)||!Number.isFinite(Date.parse(v.created_on))||!Array.isArray(v.urls)||v.urls.length!==0||
  v.main_module!==main||v.compatibility_date!=='2026-11-24'||v.compatibility_flags!==undefined&&(!Array.isArray(v.compatibility_flags)||v.compatibility_flags.length!==0)||
  v.cache_options?.enabled!==false||v.annotations?.['workers/tag']!==tag||!ordinaryModulesMatch(v.modules,cfg,{main,modules:{[main]:code},pdf:{config:pdfConfig}})||
  !(cfg?.run_worker_first===true||eq(cfg?.run_worker_first,['/*']))||cfg.html_handling!=='none'||cfg.not_found_handling!=='none'||cfg.base_path!==undefined&&cfg.base_path!=='/'||
  Object.hasOwn(v,'bindings')&&!eq(normalizeBindings(v.bindings),expected))fail('PUBLIC_VERSION');
}
function verifyEntryMenuRecoveryRuntime({input,version,activeVersion,deployments,schedules,pins,activeDeploymentHash,now}={}){
 const target=require('./app-native-production-target.cjs').validateProductionTarget(input),ds=deployments?.result?.deployments,dep=ds?.[0];
 if(!pins||!hex(activeDeploymentHash)||!Number.isSafeInteger(now)||deployments?.success!==true||!Array.isArray(ds)||!ds.length||!uuid(dep?.id)||deploymentPin(dep.id)!==activeDeploymentHash||!eq(dep.versions,[{version_id:version?.id,percentage:100}])||!Number.isFinite(Date.parse(dep.created_on))||Date.parse(dep.created_on)+60000>now||version?.number!==pins.activeNumber||!uuid(version?.id)||versionPin(version.id)!==pins.activeVersionHash||!Array.isArray(schedules)||!eq(schedules.map(v=>v?.cron).sort(),publicCron))fail('ENTRY_MENU_RECOVERY_RUNTIME');
 const bindings=activeVersion?.resources?.bindings,{old}=publicBindingTransition(input,target,{bindings},pins);
 const code=Buffer.from(version.modules?.find(m=>m.name===initialReleaseModuleName)?.content_base64||'','base64'),tag=version.annotations?.['workers/tag'];
 if(hash(code)!==pins.packageDigest||typeof tag!=='string'||!tag.startsWith(pins.priorTagPrefix))fail('ENTRY_MENU_RECOVERY_RUNTIME');
 publicVersion(version,old,code,tag);publicActive({activeVersion,bindings},version,old);
 const plain=Object.fromEntries(old.filter(b=>b.type==='plain_text').map(b=>[b.name,b.text]));
 if(plain.APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED!=='true'||plain.APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED!==undefined||plain.APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED!==undefined||!/^U[a-f0-9]{32}$/i.test(plain.APP_NATIVE_MESSAGING_BOT_ID||''))fail('ENTRY_MENU_RECOVERY_RUNTIME');
 return Object.freeze({activeVersionHash:pins.activeVersionHash,activeDeploymentHash,quiescentSince:Date.parse(dep.created_on),botId:plain.APP_NATIVE_MESSAGING_BOT_ID,smashEnabled:plain.APP_NATIVE_MY_SMASH_ENABLED==='true',smashMemberPublic:['MEMBER_PUBLIC_ENABLED','ENABLED','STORE_ENABLED','IMAGE_ENABLED','MANAGED_ENABLED','MUTATIONS_ENABLED','VALIDATION_ONLY'].every(k=>plain['APP_NATIVE_MY_SMASH_'+k]==='true'),pinAuthorityEnabled:plain.APP_NATIVE_DEVELOPER_ENABLED==='true'&&plain.APP_NATIVE_DEVELOPER_PIN_ENABLED==='true'});
}
function publicActive(x,v,expected){
 if(x.activeVersion?.id!==v.id||x.activeVersion.number!==v.number||!eq(normalizeBindings(x.activeVersion.resources?.bindings),expected)||!eq(normalizeBindings(x.bindings),expected))fail('PUBLIC_ACTIVE');
}
function publicBindingTransition(input,target,x,pins){
 const priorInput={...input,revision:pins.sourceRevision},old=normalizeBindings(x.bindings);
 const bot=old.find(b=>b.name==='APP_NATIVE_MESSAGING_BOT_ID')?.text,linked=old.find(b=>b.name==='APP_NATIVE_LINE_FRIENDSHIP_BOT_ID')?.text;
 const connection=require('./app-native-production-normal-package.cjs').initialReleaseConnectionPlan(priorInput,{messagingBotId:bot,linkedBotId:linked});
 const secrets=[...priorSecrets,receiptSecret,'APP_NATIVE_MESSAGING_SECRET'].sort();
 const baseline=sorted(publicBindingPlan(priorInput,{lastAccessSchemaVerified:true}).bindings.map(b=>b.name===closedFlag?{...b,text:'true'}:b).concat(Object.entries(connection.desiredPlain).map(([name,text])=>({name,type:'plain_text',text})),secrets.map(name=>({name,type:'secret_text'}))));
 // Legacy ordinary permits require the original disabled baseline. The
 // separately authorized transition can add only the N/R initializer flag.
 // Future ordinary updates must explicitly attest that the flag is retained.
 const nrTransition=pins.nrRefreshTransition===undefined?'disabled':pins.nrRefreshTransition;
 if(!['disabled','enable','retain'].includes(nrTransition))fail('PUBLIC_NR_SCOPE');
 const nrFlag={name:'APP_NATIVE_MY_SMASH_NR_REFRESH_ENABLED',type:'plain_text',text:'true'};
 const expectedOld=nrTransition==='retain'?sorted([...baseline,nrFlag]):baseline;
 if(!eq(old,expectedOld))fail('PUBLIC_BINDINGS');
 const next=old.map(b=>b.name==='ZS_APP_PRODUCTION_REVISION'?{...b,text:target.revision}:b);
 const expected=nrTransition==='enable'?sorted([...next,nrFlag]):next;
 return {old,expected};
}
// #731: offline-only predecessor and binding-delta verification. Reuse the
// existing public snapshot/identity/version guards. Do not construct a live
// upload, deployment, DDL or Cron request. "prepared" means an exact observed
// additive catalog with the old code still active; also the shape expected
// after code/Cron rollback. An actual recovery point and menu evidence remain
// separately required. No old one-shot permit is imported here.
function prepareOfflineEntryReleasePreflight({input,workerId,before:x,pack,pins,schemaState='before'}={}){
 const {entryReleaseModuleName,offlineEntryReleaseConnectionPlan}=require('./app-native-production-normal-package.cjs');
 const {productionEntrySchemaPlan}=require('./app-native-production-entry-schema.cjs');
 verifyPack(pack,entryReleaseModuleName);
 const target=require('./app-native-production-target.cjs').validateProductionTarget(input);
 if(!['before','prepared'].includes(schemaState)||!pins||!['disabled','retain'].includes(pins.nrRefreshTransition)||!['targetHash','activeVersionHash','activeDeploymentHash','packageDigest','assetDigest'].every(k=>hex(pins[k]))||
  !['zs-apac-title-','zs-public-update-','zs-initial-release-'].includes(pins.priorTagPrefix)||
  !/^[a-f0-9]{40}$/.test(pins.sourceRevision||'')||target.revision===pins.sourceRevision||
  require('./app-native-production-initialization-execution.cjs').targetCommitment({accountId:target.accountId,workerId,databaseId:target.databaseId})!==pins.targetHash||
  pack.pdf.digest!==pins.assetDigest||pack.digest===pins.packageDigest||!Number.isSafeInteger(x?.now))fail('ENTRY_PREFLIGHT_SCOPE');
 const {old,expected}=publicBindingTransition(input,target,x,pins);
 const schemaDigest=publicSnapshot({input,workerId,x,expected:old,entrySchemaPrepared:schemaState==='prepared'}),v=x.version;
 const prior=verifyOrdinaryPrior({versions:x.versions,deployments:x.deployments,priorId:v?.id,priorRevision:pins.sourceRevision,now:x.now});
 if(prior.priorNumber!==pins.activeNumber||v.number!==pins.activeNumber||versionPin(v.id)!==pins.activeVersionHash||x.versions.result.length!==pins.versionCount||x.deployments.result.deployments.length!==pins.deploymentCount||deploymentPin(x.deployments.result.deployments[0].id)!==pins.activeDeploymentHash)fail('ENTRY_PREFLIGHT_PRIOR');
 publicActive(x,v,old);
 const priorCode=Buffer.from(v.modules?.find(m=>m.name===initialReleaseModuleName)?.content_base64||'','base64'),priorTag=pins.priorTagPrefix+hash(pins.packageDigest+'\n'+pins.assetDigest+'\n'+bindingHash(old)).slice(0,40);
 if(hash(priorCode)!==pins.packageDigest)fail('ENTRY_PREFLIGHT_CODE');
 publicVersion(v,old,priorCode,priorTag);
 const bot=old.find(b=>b.name==='APP_NATIVE_MESSAGING_BOT_ID')?.text,linked=old.find(b=>b.name==='APP_NATIVE_LINE_FRIENDSHIP_BOT_ID')?.text;
 const conn=offlineEntryReleaseConnectionPlan(input,{messagingBotId:bot,linkedBotId:linked}),flags=conn.entryFlags;
 if(expected.some(b=>Object.hasOwn(flags,b.name)&&(b.name!=='APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED'||b.type!=='plain_text'||b.text!=='true'))||!expected.some(b=>b.name==='APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED'&&b.text==='true'))fail('ENTRY_PREFLIGHT_FLAGS');
 const next=sorted([...expected.filter(b=>!Object.hasOwn(flags,b.name)),...Object.entries(flags).map(([name,text])=>({name,type:'plain_text',text}))]);
 const changed=next.filter(b=>!old.some(a=>eq(a,b))).map(b=>b.name).sort(),expectedChanged=['ZS_APP_PRODUCTION_REVISION',...Object.keys(flags)].sort();
 if(!eq(changed,expectedChanged)||next.length!==old.length+3||next.length>64||new Set(next.map(b=>b.name)).size!==next.length)fail('ENTRY_PREFLIGHT_DELTA');
 const schema=productionEntrySchemaPlan();
 if(schemaDigest!==(schemaState==='before'?schema.beforeDigest:schema.afterDigest))fail('ENTRY_PREFLIGHT_SCHEMA');
 return Object.freeze({revision:target.revision,sourceRevision:pins.sourceRevision,activeNumber:prior.priorNumber,activeVersionHash:pins.activeVersionHash,activeDeploymentHash:pins.activeDeploymentHash,priorPackageDigest:pins.packageDigest,packageDigest:pack.digest,assetDigest:pack.pdf.digest,schemaState,schemaDigest,entrySchemaPlanDigest:schema.digest,entrySchemaAfterDigest:schema.afterDigest,oldBindingDigest:bindingHash(old),entryBindingDigest:bindingHash(next),changedBindingNames:Object.freeze(changed),oldCron:Object.freeze(publicCron.slice()),entryCron:conn.cron,rollback:Object.freeze({retainEntrySchema:true,restorePriorCode:true,restorePriorCron:true,requiresPriorMenuReconciliation:true,automaticDbRestore:false}),requiredEvidence:conn.requiredEvidence,remoteAuthorized:false,deploymentAllowed:false,publicationAllowed:false,retryAllowed:false});
}
// #731 offline-only upload/activation/readback contracts. These are not
// accepted by the existing live authorization or ordinary runner. DB and
// menu preparation, Cron changes and publication need their own permits.
// Only the exact post-DDL catalog is accepted; no DDL is performed here.
function prepareOfflineEntryReleaseUpload({input,workerId,before:x,pack,pins}={}){
 const {entryReleaseModuleName,offlineEntryReleaseConnectionPlan}=require('./app-native-production-normal-package.cjs');
 const proof=prepareOfflineEntryReleasePreflight({input,workerId,before:x,pack,pins,schemaState:'prepared'});
 const target=require('./app-native-production-target.cjs').validateProductionTarget(input),{old,expected}=publicBindingTransition(input,target,x,pins),v=x.version;
 const bot=old.find(b=>b.name==='APP_NATIVE_MESSAGING_BOT_ID')?.text,linked=old.find(b=>b.name==='APP_NATIVE_LINE_FRIENDSHIP_BOT_ID')?.text;
 const flags=offlineEntryReleaseConnectionPlan(input,{messagingBotId:bot,linkedBotId:linked}).entryFlags;
 const next=sorted([...expected.filter(b=>!Object.hasOwn(flags,b.name)),...Object.entries(flags).map(([name,text])=>({name,type:'plain_text',text}))]);
 if(bindingHash(next)!==proof.entryBindingDigest||bindingHash(old)!==proof.oldBindingDigest)fail('ENTRY_UPLOAD_DELTA');
 const code=Buffer.from(pack.modules[pack.main]),priorCode=Buffer.from(v.modules.find(m=>m.name===initialReleaseModuleName).content_base64,'base64'),priorTag=pins.priorTagPrefix+hash(pins.packageDigest+'\n'+pins.assetDigest+'\n'+bindingHash(old)).slice(0,40);
 const tag='zs-entry-offline-'+hash(pack.digest+'\n'+pack.pdf.digest+'\n'+bindingHash(next)).slice(0,40);
 const metadata={main_module:entryReleaseModuleName,compatibility_date:'2026-11-24',compatibility_flags:[],cache_options:{enabled:false},bindings:next.map(b=>b.type==='secret_text'?{name:b.name,type:'inherit',old_name:b.name}:b),keep_assets:true,assets:{config:pdfConfig},annotations:{'workers/tag':tag}};
 const form=new FormData();form.append('metadata',new Blob([JSON.stringify(metadata)],{type:'application/json'}),'metadata.json');form.append(entryReleaseModuleName,new Blob([code],{type:'application/javascript+module'}),entryReleaseModuleName);
 const candidate=Object.freeze({method:'POST',path:'workers/scripts/'+spec.worker+'/versions?bindings_inherit=strict',form,sourceVersion:proof.activeNumber,sourceVersionHash:pins.activeVersionHash,sourceDeploymentHash:pins.activeDeploymentHash,packageDigest:pack.digest,assetDigest:pack.pdf.digest,tag,assetReuseRequested:true,remoteAuthorized:false,deploymentAllowed:false,publicationAllowed:false,retryAllowed:false});
 releaseVersionCandidates.set(candidate,{main:entryReleaseModuleName,closed:{activeVersion:proof.activeNumber,deploymentHash:pins.activeDeploymentHash,packageDigest:pack.digest,assetDigest:pack.pdf.digest},code,expected:next,old,versions:JSON.parse(JSON.stringify(x.versions)),deployments:JSON.parse(JSON.stringify(x.deployments)),at:x.now});
 entryUpdates.set(candidate,{main:entryReleaseModuleName,input:JSON.parse(JSON.stringify(input)),workerId,old,expected:next,priorId:v.id,priorNumber:v.number,priorCode,priorTag,code,tag,schemaDigest:proof.schemaDigest,pins:Object.freeze({...pins})});
 return candidate;
}
function verifyOfflineEntryReleaseCreated({candidate,observation:x}={}){
 const p=entryUpdates.get(candidate);
 if(!p||publicSnapshot({...p,x,expected:p.old,alternate:p.expected,entrySchemaPrepared:true})!==p.schemaDigest||x.version?.id!==p.priorId||x.version.number!==p.priorNumber)fail('ENTRY_CREATED_SCOPE');
 publicActive(x,x.version,p.old);publicVersion(x.version,p.old,p.priorCode,p.priorTag);
 publicVersion(x.created,p.expected,p.code,p.tag,p.main);
 return verifyInitialReleaseVersionCreated({candidate,versions:x.versions,deployments:x.deployments,version:x.created,bindings:x.createdBindings,activeVersion:x.activeVersion,latestSecrets:x.secrets,now:x.now});
}
function prepareOfflineEntryReleaseActivation({candidate,observation:x}={}){
 const verified=verifyOfflineEntryReleaseCreated({candidate,observation:x}),p=entryUpdates.get(candidate);
 const plan=prepareExistingVersionDeployment({versions:x.versions,deployments:x.deployments,now:x.now,activeNumber:p.priorNumber,createdNumber:verified.createdVersion,activeVersionHash:p.pins.activeVersionHash,createdVersionHash:verified.createdVersionHash,activeDeploymentHash:p.pins.activeDeploymentHash,versionCount:x.versions.result.length,deploymentCount:x.deployments.result.deployments.length});
 entryActivations.set(plan,{p,id:x.created.id,rollback:false});
 return plan;
}
function verifyOfflineEntryReleaseActivation({plan,observation:x,notBefore}={}){
 const a=entryActivations.get(plan);
 if(!a)fail('ENTRY_ACTIVATION_SCOPE');
 const {p,rollback}=a,expected=rollback?p.old:p.expected,v=x?.version;
 // Old two Cron schedules remain during activation readback; for rollback
 // they must already have been restored. Added DB catalog is kept in both.
 if(publicSnapshot({...p,x,expected,entrySchemaPrepared:true})!==p.schemaDigest||v?.id!==(rollback?p.priorId:a.id)||v.number!==(rollback?p.priorNumber:p.priorNumber+1))fail('ENTRY_ACTIVATION_SCOPE');
 publicActive(x,v,expected);publicVersion(v,expected,rollback?p.priorCode:p.code,rollback?p.priorTag:p.tag,rollback?initialReleaseModuleName:p.main);
 const transition=verifyExistingVersionDeployment({plan,versions:x.versions,deployments:x.deployments,notBefore,now:x.now});
 const {rollbackPlan,...safe}=transition;
 if(rollback)return Object.freeze({...safe,state:'entry-code-rollback-observed',schemaPreserved:true,oldCronVerified:true,menuReconciliationRequired:true,healthVerified:false});
 entryActivations.set(rollbackPlan,{...a,rollback:true});
 const observed=Object.freeze({...safe,rollbackPlan,state:'entry-code-deployment-observed',schemaPreserved:true,oldCronVerified:true,menuReconciliationRequired:true,healthVerified:false});
 entryObservedActivations.set(observed,{p,id:a.id,versions:JSON.parse(JSON.stringify(x.versions)),deployments:JSON.parse(JSON.stringify(x.deployments)),at:x.now});
 return observed;
}
// #731: a distinct Cron configuration/readback contract, only after the
// exact new code is observed. No live auth, network or automatic rollback.
// Recheck the active immutable version, DB, bindings and full inventory.
// Remove the added schedule before verifying code rollback; old two stay.
function prepareOfflineEntryCronTransition({activation,observation:x,operation}={}){
 const a=entryObservedActivations.get(activation);
 if(!a||!['enable','restore'].includes(operation))fail('ENTRY_CRON_SCOPE');
 const restore=operation==='restore',p=a.p;
 verifyOfflineEntryCronObservation(a,x,restore);
 const cron=Object.freeze(restore?publicCron.slice():[...publicCron,'*/5 * * * *']);
 const plan=Object.freeze({method:'PUT',path:'workers/scripts/'+spec.worker+'/schedules',body:JSON.stringify(cron.map(cron=>({cron}))),cron,operation,remoteAuthorized:false,publicationAllowed:false,deploymentAllowed:false,retryAllowed:false});
 entryCronPlans.set(plan,{a,restore,at:x.now});
 return plan;
}
function verifyOfflineEntryCronObservation(a,x,entryCronPrepared){
 const p=a.p;
 if(!Number.isSafeInteger(x?.now)||x.now<a.at||publicSnapshot({...p,x,expected:p.expected,entrySchemaPrepared:true,entryCronPrepared})!==p.schemaDigest||x.version?.id!==a.id||x.version.number!==p.priorNumber+1||!eq(x.versions,a.versions)||!eq(x.deployments,a.deployments))fail('ENTRY_CRON_OBSERVATION');
 publicActive(x,x.version,p.expected);publicVersion(x.version,p.expected,p.code,p.tag,p.main);
}
function verifyOfflineEntryCronTransition({plan,observation:x}={}){
 const v=entryCronPlans.get(plan);
 if(!v||!Number.isSafeInteger(x?.now)||x.now<v.at)fail('ENTRY_CRON_READBACK');
 verifyOfflineEntryCronObservation(v.a,x,!v.restore);
 return Object.freeze({state:v.restore?'entry-cron-restored':'entry-cron-observed',cronCount:v.restore?2:3,oldCronPreserved:true,activeVersion:v.a.p.priorNumber+1,schemaPreserved:true,scheduledExecutionVerified:false,remoteAuthorized:false,publicationAllowed:false,deploymentAllowed:false,retryAllowed:false});
}
// #731: across-run read-only observation after a terminal/partial result.
// Never reconstruct a consumed request or treat absence as permission to
// retry. The eventual recovery executor must verify the actual source job
// and its intent commitments, obtain a NEW exact owner grant and fresh quota.
function observeOfflineEntryRecovery({input,workerId,observation:x,pack,pins,witness}={}){
 const {entryReleaseModuleName,offlineEntryReleaseConnectionPlan}=require('./app-native-production-normal-package.cjs');
 const target=require('./app-native-production-target.cjs').validateProductionTarget(input);
 verifyPack(pack,entryReleaseModuleName);
 if(!pins||!witness||witness.revision!==target.revision||witness.packageDigest!==pack.digest||witness.assetDigest!==pack.pdf.digest||witness.priorVersionHash!==pins.activeVersionHash||witness.priorDeploymentHash!==pins.activeDeploymentHash||!Number.isSafeInteger(x?.now)||!Number.isSafeInteger(witness.uploadIntentAt)||witness.uploadIntentAt>x.now||witness.deployIntentAt!==null&&(!Number.isSafeInteger(witness.deployIntentAt)||witness.deployIntentAt<witness.uploadIntentAt||witness.deployIntentAt>x.now)||witness.cronIntentAt!==null&&(!Number.isSafeInteger(witness.cronIntentAt)||witness.deployIntentAt===null||witness.cronIntentAt<witness.deployIntentAt||witness.cronIntentAt>x.now)||witness.uploadAckHash!==null&&!hex(witness.uploadAckHash)||witness.deployAckHash!==null&&!hex(witness.deployAckHash))fail('ENTRY_RECOVERY_WITNESS');
 const vs=x.versions?.result,ds=x.deployments?.result?.deployments;
 if(!Array.isArray(vs)||!Array.isArray(ds)||![pins.versionCount,pins.versionCount+1].includes(vs.length)||![pins.deploymentCount,pins.deploymentCount+1].includes(ds.length))fail('ENTRY_RECOVERY_HISTORY');
 for(const b of [x.versions,x.deployments])if(b?.success!==true||b.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))fail('ENTRY_RECOVERY_HISTORY');
 ordinaryPage(x.versions,vs.length);
 if(x.deployments.result_info!==undefined)ordinaryPage(x.deployments,ds.length);
 const created=vs.length===pins.versionCount+1,deployed=ds.length===pins.deploymentCount+1,cron=Array.isArray(x.schedules)&&eq(x.schedules.map(v=>v?.cron).sort(),[...publicCron,'*/5 * * * *'].sort());
 if(deployed&&!created||cron&&!deployed||!created&&witness.uploadAckHash!==null||!deployed&&witness.deployAckHash!==null||deployed&&witness.deployIntentAt===null||cron&&witness.cronIntentAt===null)fail('ENTRY_RECOVERY_STATE');
 const prior=vs.find(v=>v.number===pins.activeNumber),next=vs.find(v=>v.number===pins.activeNumber+1),priorVersion=x.priorVersion??(!deployed?x.version:null),priorBindings=x.priorBindings??(!deployed?x.bindings:null);
 if(!priorVersion||priorVersion.id!==prior?.id||priorVersion.number!==pins.activeNumber||!Array.isArray(priorBindings)||versionPin(prior.id)!==pins.activeVersionHash)fail('ENTRY_RECOVERY_PRIOR');
 const {old,expected}=publicBindingTransition(input,target,{bindings:priorBindings},pins),bot=old.find(b=>b.name==='APP_NATIVE_MESSAGING_BOT_ID')?.text,linked=old.find(b=>b.name==='APP_NATIVE_LINE_FRIENDSHIP_BOT_ID')?.text;
 const flags=offlineEntryReleaseConnectionPlan(input,{messagingBotId:bot,linkedBotId:linked}).entryFlags,newBindings=sorted([...expected.filter(b=>!Object.hasOwn(flags,b.name)),...Object.entries(flags).map(([name,text])=>({name,type:'plain_text',text}))]);
 const schemaDigest=publicSnapshot({input,workerId,x,expected:deployed?newBindings:old,alternate:created&&!deployed?newBindings:undefined,entrySchemaPrepared:true,entryCronPrepared:cron});
 // Historical projection only: remove the one observed new version and
 // deployment to validate the predecessor, never use this as live evidence.
 const oldVersions=vs.filter(v=>!created||v.id!==next?.id),oldDs=deployed?ds.slice(1):ds;
 const page=(b,rows)=>({...b,result:rows,result_info:{page:1,count:rows.length,total_count:rows.length,total_pages:1}});
 const historical={...x,version:priorVersion,activeVersion:{...priorVersion,resources:{bindings:old}},bindings:old,settings:{...x.settings,bindings:old},runtimeVersions:[priorVersion],created:undefined,schedules:publicCron.map(cron=>({cron})),versions:page(x.versions,oldVersions),deployments:{...x.deployments,result:{deployments:oldDs},result_info:{page:1,count:oldDs.length,total_count:oldDs.length,total_pages:1}}};
 const pre=prepareOfflineEntryReleasePreflight({input,workerId,before:historical,pack,pins,schemaState:'prepared'});
 if(pre.schemaDigest!==schemaDigest||bindingHash(old)!==pre.oldBindingDigest||bindingHash(newBindings)!==pre.entryBindingDigest)fail('ENTRY_RECOVERY_SCHEMA');
 // Current observation must prove actual active state independently.
 const active=deployed?newBindings:old,v=x.version;
 let recoverable=null,resumePlan=null;
 publicActive(x,v,active);
 if(!created){
  if(v.id!==prior.id||witness.deployIntentAt!==null||witness.cronIntentAt!==null)fail('ENTRY_RECOVERY_STATE');
  publicVersion(v,old,Buffer.from(priorVersion.modules.find(m=>m.name===initialReleaseModuleName).content_base64,'base64'),priorVersion.annotations['workers/tag']);
 }else{
  const nv=x.candidateVersion??(deployed?x.version:x.created),nb=x.candidateBindings??(deployed?x.bindings:x.createdBindings),createdAt=Date.parse(nv?.created_on);
  if(!next||!nv||next.id!==nv.id||nv.number!==pins.activeNumber+1||!eq(normalizeBindings(nb),newBindings)||!Number.isFinite(createdAt)||createdAt<witness.uploadIntentAt||createdAt>x.now||witness.uploadAckHash!==null&&versionPin(nv.id)!==witness.uploadAckHash)fail('ENTRY_RECOVERY_CREATED');
  const tag='zs-entry-offline-'+hash(pack.digest+'\n'+pack.pdf.digest+'\n'+bindingHash(newBindings)).slice(0,40),candidateCode=Buffer.from(pack.modules[pack.main]);
  publicVersion(nv,newBindings,candidateCode,tag,entryReleaseModuleName);
  // Reuse the original inventory completeness check, excluding the new
  // deployment only for its predecessor. No plan is exposed to callers.
  const projectedDeployments={...x.deployments,result:{deployments:oldDs},result_info:{page:1,count:oldDs.length,total_count:oldDs.length,total_pages:1}};
  const plan=prepareExistingVersionDeployment({versions:x.versions,deployments:projectedDeployments,now:deployed?witness.deployIntentAt:x.now,activeNumber:pins.activeNumber,createdNumber:pins.activeNumber+1,activeVersionHash:pins.activeVersionHash,createdVersionHash:versionPin(nv.id),activeDeploymentHash:pins.activeDeploymentHash,versionCount:vs.length,deploymentCount:oldDs.length});
  // Both paths share the same verified predecessor, immutable candidate and
  // exact inventory. The non-deployed path is private until the separate
  // historical ACK and current resume authority are checked below.
  const p={input:JSON.parse(JSON.stringify(input)),workerId,old,expected:newBindings,priorId:prior.id,priorNumber:pins.activeNumber,priorCode:Buffer.from(priorVersion.modules.find(m=>m.name===initialReleaseModuleName).content_base64,'base64'),priorTag:priorVersion.annotations['workers/tag'],code:candidateCode,tag,main:entryReleaseModuleName,schemaDigest};
  if(deployed){
   if(v.id!==nv.id||witness.deployIntentAt<createdAt||witness.deployAckHash!==null&&deploymentPin(ds[0].id)!==witness.deployAckHash||witness.cronIntentAt!==null&&witness.cronIntentAt<Date.parse(ds[0].created_on))fail('ENTRY_RECOVERY_DEPLOYED');
   publicVersion(v,newBindings,candidateCode,tag,entryReleaseModuleName);
   const transition=verifyExistingVersionDeployment({plan,versions:x.versions,deployments:x.deployments,notBefore:witness.deployIntentAt,now:x.now});
   // Reconstruct the already-verified rollback handle across runs. It is
   // not exposed by observation and has no transport or live authority.
   const a={p,id:nv.id,versions:JSON.parse(JSON.stringify(x.versions)),deployments:JSON.parse(JSON.stringify(x.deployments)),at:x.now};
   entryActivations.set(transition.rollbackPlan,{p,id:nv.id,rollback:true});
   recoverable={a,rollbackPlan:transition.rollbackPlan};
  }else{
   if(v.id!==prior.id||witness.cronIntentAt!==null)fail('ENTRY_RECOVERY_STATE');
   publicVersion(v,old,Buffer.from(priorVersion.modules.find(m=>m.name===initialReleaseModuleName).content_base64,'base64'),priorVersion.annotations['workers/tag']);
   entryActivations.set(plan,{p,id:nv.id,rollback:false});
   resumePlan=plan;
  }
 }
 const state=!created?'no-candidate-observed':!deployed?'candidate-observed-not-active':cron?'entry-code-and-cron-observed':'entry-code-observed-old-cron';
 const observed=Object.freeze({state,revision:target.revision,schemaPreserved:true,versionHash:versionPin(v.id),deploymentHash:deploymentPin(ds[0].id),candidateVersionHash:created?versionPin(next.id):null,packageDigest:pack.digest,assetDigest:pack.pdf.digest,cronCount:cron?3:2,sourceIntentVerified:false,providerQuiescenceVerified:false,healthVerified:false,menuReconciliationRequired:deployed,remoteAuthorized:false,publicationAllowed:false,deploymentAllowed:false,retryAllowed:false,newApprovalRequired:true});
 if(recoverable)entryRecoveryObserved.set(observed,recoverable);
 if(resumePlan)entryResumeObserved.set(observed,resumePlan);
 return observed;
}
// #731 #57: a historical ACK is evidence, never authority. Return ONLY a
// deployment plan for an exact already-created, never-activated candidate.
// Reuse the same activation/Cron readback and rollback handles. No upload
// plan, transport, configuration mutation or permission is supplied here.
const entryResumeObserved=new WeakMap();
function prepareOfflineEntryResumeActivation({input,workerId,observation,pack,pins,witness,scope}={}){
 if(witness?.historicalOwnerRecordsVerified!==true||witness.sourceIntentVerified!==true||witness.sourceJobVerified!==true||
  witness.sourceConclusion!=='failure'||!hex(witness.uploadAckHash)||witness.deployIntentAt!==null||witness.deployAckHash!==null||witness.cronIntentAt!==null||
  !Number.isSafeInteger(witness.sourceRunEndedAt)||witness.sourceRunEndedAt<witness.uploadIntentAt||witness.sourceRunEndedAt>observation?.now||
  !Number.isSafeInteger(witness.packageBytes)||witness.packageBytes!==pack?.bytes||
  scope?.operation!=='activate-acknowledged-entry-version-only'||scope.sourceRevision!==witness.revision||scope.sourceRunId!==witness.sourceRunId||scope.sourceJobId!==witness.sourceJobId||
  !hex(scope.sourceLogDigest)||scope.sourceLogDigest!==witness.sourceLogDigest||!hex(scope.sourceOwnerRecordsDigest)||scope.sourceOwnerRecordsDigest!==witness.sourceOwnerRecordsDigest||
  scope.sourcePackageDigest!==witness.packageDigest||scope.assetDigest!==witness.assetDigest||scope.createdVersionHash!==witness.uploadAckHash||
  scope.priorVersionHash!==witness.priorVersionHash||scope.priorDeploymentHash!==witness.priorDeploymentHash)fail('ENTRY_RESUME_SCOPE');
 const observed=observeOfflineEntryRecovery({input,workerId,observation,pack,pins,witness}),plan=entryResumeObserved.get(observed);
 const created=observation.candidateVersion??observation.created;
 if(!plan||observed.state!=='candidate-observed-not-active'||observed.cronCount!==2||observed.candidateVersionHash!==scope.createdVersionHash||
  observed.versionHash!==scope.priorVersionHash||observed.deploymentHash!==scope.priorDeploymentHash||
  !Number.isFinite(Date.parse(created?.created_on))||Date.parse(created.created_on)>witness.sourceRunEndedAt)fail('ENTRY_RESUME_OBSERVATION');
 return plan;
}
// Cross-run transition planning reuses the verified source inventory and
// existing Cron/rollback verifiers. A scope is not itself authorization;
// the credentialed runner must supply the separately claimed grant.
function prepareOfflineEntryRecoveryTransition({input,workerId,observation,pack,pins,witness,scope}={}){
 const observed=observeOfflineEntryRecovery({input,workerId,observation,pack,pins,witness}),r=entryRecoveryObserved.get(observed);
 if(!r||witness?.historicalOwnerRecordsVerified!==true||witness.sourceIntentVerified!==true||witness.sourceJobVerified!==true||
  scope?.operation!=='restore-v13-code-cron-only'||scope.sourceRevision!==observed.revision||scope.sourceRunId!==witness.sourceRunId||scope.sourceJobId!==witness.sourceJobId||
  !hex(scope.sourceLogDigest)||scope.sourceLogDigest!==witness.sourceLogDigest||!hex(scope.sourceOwnerRecordsDigest)||scope.sourceOwnerRecordsDigest!==witness.sourceOwnerRecordsDigest||
  scope.sourcePackageDigest!==observed.packageDigest||scope.assetDigest!==observed.assetDigest||scope.priorVersionHash!==pins.activeVersionHash||scope.priorDeploymentHash!==pins.activeDeploymentHash||
  scope.activeVersionHash!==observed.versionHash||scope.activeDeploymentHash!==observed.deploymentHash||scope.cronCount!==observed.cronCount)fail('ENTRY_RECOVERY_TRANSITION_SCOPE');
 const activation=Object.freeze({});entryObservedActivations.set(activation,r.a);
 const cronPlan=observed.cronCount===3?prepareOfflineEntryCronTransition({activation,observation,operation:'restore'}):null;
 const recovery=Object.freeze({state:'entry-recovery-transition-prepared',cronPlan,cronCount:observed.cronCount,activeVersionHash:observed.versionHash,activeDeploymentHash:observed.deploymentHash,remoteAuthorized:false,publicationAllowed:false,deploymentAllowed:false,retryAllowed:false});
 entryRecoveryTransitions.set(recovery,{...r,cronPlan,claimed:false,verified:false});
 return recovery;
}
function prepareOfflineEntryRecoveryRollback({recovery,observation}={}){
 const r=entryRecoveryTransitions.get(recovery);
 if(!r||r.claimed||!Number.isSafeInteger(observation?.now)||observation.now-r.a.at>300000)fail('ENTRY_RECOVERY_TRANSITION_SCOPE');
 // Verify actual readback of the restored two schedules first; no
 // synthetic post-Cron projection, even if the request ACK succeeded.
 if(r.cronPlan)verifyOfflineEntryCronTransition({plan:r.cronPlan,observation});
 else verifyOfflineEntryCronObservation(r.a,observation,false);
 r.claimed=true;return r.rollbackPlan;
}
function verifyOfflineEntryRecoveryRollback({recovery,plan,observation,notBefore}={}){
 const r=entryRecoveryTransitions.get(recovery);
 if(!r||!r.claimed||r.verified||plan!==r.rollbackPlan)fail('ENTRY_RECOVERY_TRANSITION_SCOPE');
 const v=verifyOfflineEntryReleaseActivation({plan,observation,notBefore});
 r.verified=true;
 return Object.freeze({...v,providerQuiescenceVerified:false,menuReconciliationRequired:true,remoteAuthorized:false,retryAllowed:false});
}
// #731 subsequent ordinary update: exact post-entry predecessor only.
// This is a pure offline preflight; it returns no request or authorization.
// Do not use the initial entry publication permit for a subsequent update.
function prepareOfflineEntryOrdinaryPreflight(options){return prepareOfflineEntryOrdinaryPreflightFor(options,false)}
// #1121: separate offline contract, not selected by any live executor.
function prepareOffline1121Preflight(options){return prepareOfflineEntryOrdinaryPreflightFor(options,true)}
// Subsequent V16+ code-only update: retain the already approved benefit flags.
function prepareOffline1121RetainPreflight(options){return prepareOfflineEntryOrdinaryPreflightFor(options,false,true)}
const {isV4Mode,verifyV4PackageTransition}=require('./app-native-production-menu-v4-release-policy.cjs');
const rewards=require('./app-native-production-practice-reward-policy.cjs');
const miniappLinkBinding=Object.freeze({name:'ZS_APP_PRODUCTION_MINIAPP_LINK_ENABLED',type:'plain_text',text:'true'});
function miniappBindingScope(old,expected,mode,retain1121){
 // Prior values and target are exact; no permission widening via arbitrary input.
 const present=old.filter(b=>b.name===miniappLinkBinding.name);
 if(mode===undefined){if(present.length)fail('MINIAPP_LINK_SCOPE');return expected;}
 if(!retain1121||!['enable','retain'].includes(mode)&&!isV4Mode(mode)||
    (mode==='enable'?present.length!==0:present.length!==1||!eq(present[0],miniappLinkBinding)))fail('MINIAPP_LINK_SCOPE');
 return sorted([...expected.filter(b=>b.name!==miniappLinkBinding.name),miniappLinkBinding]);
}
function prepareOfflineEntryOrdinaryPreflightFor({input,workerId,before:x,pack,pins,activationAt}={},entry1121,retain1121=false){
 const {entryReleaseModuleName,entry1121ModuleName,offlineEntryReleaseConnectionPlan}=require('./app-native-production-normal-package.cjs');
 verifyPack(pack,entry1121||retain1121?entry1121ModuleName:entryReleaseModuleName);
 const miniappTransition=pins?.miniappLinkTransition;
 if(pack?.miniappLinkTransition!==miniappTransition||miniappTransition!==undefined&&(!retain1121||!['enable','retain'].includes(miniappTransition)&&!isV4Mode(miniappTransition)||!pins?.parkingSchemaDigest))fail('MINIAPP_LINK_PACKAGE');
 const benefits=retain1121?require('./app-native-production-1121.cjs').proposedBindings(activationAt):null;
 if(retain1121&&(pack.activationAt!==activationAt||pins?.activeNumber<16||pins?.nrRefreshTransition!=='retain'))fail('ENTRY_1121_RETAIN_SCOPE');
 if(entry1121){
  const {proposedBindings}=require('./app-native-production-1121.cjs');
  proposedBindings(activationAt);
  if(pack.activationAt!==activationAt||!Number.isSafeInteger(x?.now)||Date.parse(activationAt)<=x.now)fail('ENTRY_1121_BOUNDARY');
 }
 const target=require('./app-native-production-target.cjs').validateProductionTarget(input);
 if(!pins||pins.entryReleaseTransition!=='retain'||!['disabled','retain'].includes(pins.nrRefreshTransition)||
  pins.priorTagPrefix!=='zs-entry-offline-'||!['targetHash','activeVersionHash','activeDeploymentHash','packageDigest','assetDigest'].every(k=>hex(pins[k]))||
  !/^[a-f0-9]{40}$/.test(pins.sourceRevision||'')||target.revision===pins.sourceRevision||
  require('./app-native-production-initialization-execution.cjs').targetCommitment({accountId:target.accountId,workerId,databaseId:target.databaseId})!==pins.targetHash||
  pack.pdf.digest!==pins.assetDigest||pack.digest===pins.packageDigest||!Number.isSafeInteger(x?.now))fail('ENTRY_ORDINARY_SCOPE');
 const old=normalizeBindings(x.bindings);
 const rewardPlan=rewards.bindingPlan(old,pins,{retained:retain1121,now:x.now});
 const bot=old.find(b=>b.name==='APP_NATIVE_MESSAGING_BOT_ID')?.text,linked=old.find(b=>b.name==='APP_NATIVE_LINE_FRIENDSHIP_BOT_ID')?.text;
 const conn=offlineEntryReleaseConnectionPlan(input,{messagingBotId:bot,linkedBotId:linked}),flags=conn.entryFlags;
 // Verify the original complete public binding contract on a synthetic view,
 // then compare the actual observed bindings to its exact entry counterpart.
 const pause='APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED';
 const baseline=sorted([...old.filter(b=>!Object.hasOwn(flags,b.name)&&(!benefits||!Object.hasOwn(benefits,b.name))&&b.name!==miniappLinkBinding.name&&b.name!==rewards.bindingName),{name:pause,type:'plain_text',text:'true'}]);
 const standard=publicBindingTransition(input,target,{...x,bindings:baseline},pins);
 const retain=bindings=>sorted([...bindings.filter(b=>!Object.hasOwn(flags,b.name)),...Object.entries(flags).map(([name,text])=>({name,type:'plain_text',text})),...Object.entries(benefits||{}).map(([name,text])=>({name,type:'plain_text',text}))]);
 const expectedOld=sorted([...miniappBindingScope(old,retain(standard.old),miniappTransition==='retain'||isV4Mode(miniappTransition)?'retain':undefined,retain1121),...rewardPlan.old]);
 const baseNext=sorted([...miniappBindingScope(old,retain(standard.expected),miniappTransition,retain1121),...rewardPlan.next]);
 const expectedChanged=[...(miniappTransition==='enable'?[miniappLinkBinding.name]:[]),'ZS_APP_PRODUCTION_REVISION',...(rewardPlan.delta===1?[rewards.bindingName]:[])];
 if(!eq(old,expectedOld)||baseNext.length!==old.length+(miniappTransition==='enable'?1:0)+rewardPlan.delta||baseNext.length>64||
  !eq(baseNext.filter(b=>!old.some(a=>eq(a,b))).map(b=>b.name).sort(),expectedChanged.sort())||
  !eq(old.filter(b=>!baseNext.some(a=>a.name===b.name)).map(b=>b.name),rewardPlan.delta===-1?[rewards.bindingName]:[]))fail('ENTRY_ORDINARY_BINDINGS');
 const delta=entry1121?require('./app-native-production-1121.cjs').proposeV16BindingDelta(old,pins.sourceRevision,target.revision,activationAt):null;
 const next=delta?sorted([...baseNext,...delta.changes.filter(b=>b.name!=='ZS_APP_PRODUCTION_REVISION')]):baseNext;
 const changed=next.filter(b=>!old.some(a=>eq(a,b))).map(b=>b.name);
 if(entry1121&&(next.length!==old.length+4||next.length>64||!eq([...changed].sort(),delta.changes.map(b=>b.name).sort())))fail('ENTRY_1121_BINDINGS');
 const {participationLockSchemaDigest,parkingSchemaDigest}=pins;
 if(participationLockSchemaDigest!==undefined&&(!retain1121||!Number.isSafeInteger(pins.activeNumber)||pins.activeNumber<19||
  participationLockSchemaDigest!==require('./app-native-production-participation-lock-schema.cjs').participationLockPlan().afterDigest))fail('ENTRY_PARTICIPATION_LOCK_SCHEMA');
 const schemaDigest=publicSnapshot({input,workerId,x,expected:old,entrySchemaPrepared:true,entryCronPrepared:true,participationLockSchemaDigest,parkingSchemaDigest}),v=x.version;
 const ledgerCatalog=parkingSchemaDigest&&require('./q29-production-ledger-catalog.cjs').catalogPlan().afterDigest===schemaDigest;
 if(!ledgerCatalog&&schemaDigest!==(parkingSchemaDigest??participationLockSchemaDigest??require('./app-native-production-entry-schema.cjs').productionEntrySchemaPlan().afterDigest))fail('ENTRY_ORDINARY_SCHEMA');
 const prior=verifyOrdinaryPrior({versions:x.versions,deployments:x.deployments,priorId:v?.id,priorRevision:pins.sourceRevision,now:x.now});
 if(prior.priorNumber!==pins.activeNumber||v.number!==pins.activeNumber||versionPin(v.id)!==pins.activeVersionHash||
  x.versions.result.length!==pins.versionCount||x.deployments.result.deployments.length!==pins.deploymentCount||
  deploymentPin(x.deployments.result.deployments[0].id)!==pins.activeDeploymentHash)fail('ENTRY_ORDINARY_PRIOR');
 publicActive(x,v,old);
 const priorMain=retain1121?entry1121ModuleName:entryReleaseModuleName;
 const code=Buffer.from(v.modules?.find(m=>m.name===priorMain)?.content_base64||'','base64');
 const tag=pins.priorTagPrefix+hash(pins.packageDigest+'\n'+pins.assetDigest+'\n'+bindingHash(old)).slice(0,40);
 if(hash(code)!==pins.packageDigest)fail('ENTRY_ORDINARY_CODE');
 if(ledgerCatalog)require('./q29-production-ledger-catalog.cjs').verifyCompatibleTransition('certified',code,pack.modules[pack.main]);
 verifyV4PackageTransition({mode:miniappTransition,priorCode:code,nextCode:pack.modules[pack.main],pins});
 publicVersion(v,old,code,tag,priorMain);
 return Object.freeze({revision:target.revision,sourceRevision:pins.sourceRevision,activeNumber:prior.priorNumber,activeVersionHash:pins.activeVersionHash,activeDeploymentHash:pins.activeDeploymentHash,priorPackageDigest:pins.packageDigest,packageDigest:pack.digest,assetDigest:pack.pdf.digest,schemaDigest,oldBindingDigest:bindingHash(old),nextBindingDigest:bindingHash(next),changedBindingNames:Object.freeze(changed),...(entry1121||retain1121?{activationAt}:{}),cron:conn.cron,remoteAuthorized:false,deploymentAllowed:false,publicationAllowed:false,retryAllowed:false});
}
// #731 subsequent ordinary code-only update. Exact three-Cron/entry
// predecessor contract, with no live authority and no configuration writes.
// Keep the same module/tag family for repeated ordinary updates.
function prepareOfflineEntryOrdinaryUpload(options){return prepareOfflineEntryOrdinaryUploadFor(options,false)}
function prepareOffline1121Upload(options){return prepareOfflineEntryOrdinaryUploadFor(options,true)}
function prepareOffline1121RetainUpload(options){return prepareOfflineEntryOrdinaryUploadFor(options,false,true)}
function prepareOfflineEntryOrdinaryUploadFor({input,workerId,before:x,pack,pins,activationAt}={},entry1121,retain1121=false){
 const proof=prepareOfflineEntryOrdinaryPreflightFor({input,workerId,before:x,pack,pins,activationAt},entry1121,retain1121);
 const {entryReleaseModuleName,entry1121ModuleName}=require('./app-native-production-normal-package.cjs');
 const priorMain=retain1121?entry1121ModuleName:entryReleaseModuleName;
 const main=entry1121||retain1121?entry1121ModuleName:priorMain,old=normalizeBindings(x.bindings),baseNext=old.map(b=>b.name==='ZS_APP_PRODUCTION_REVISION'?{...b,text:proof.revision}:b),v=x.version;
 const delta=entry1121?require('./app-native-production-1121.cjs').proposeV16BindingDelta(old,pins.sourceRevision,proof.revision,activationAt):null;
 const rewardPlan=rewards.bindingPlan(old,pins,{retained:retain1121,now:x.now});
 const expected=delta?sorted([...baseNext,...delta.changes.filter(b=>b.name!=='ZS_APP_PRODUCTION_REVISION')]):sorted([...miniappBindingScope(old,baseNext.filter(b=>b.name!==rewards.bindingName),pins.miniappLinkTransition,retain1121),...rewardPlan.next]);
 if(bindingHash(old)!==proof.oldBindingDigest||bindingHash(expected)!==proof.nextBindingDigest)fail('ENTRY_ORDINARY_DELTA');
 const priorCode=Buffer.from(v.modules.find(m=>m.name===priorMain).content_base64,'base64'),priorTag=v.annotations['workers/tag'];
 const code=Buffer.from(pack.modules[main]),tag='zs-entry-offline-'+hash(pack.digest+'\n'+pack.pdf.digest+'\n'+bindingHash(expected)).slice(0,40);
 const metadata={main_module:main,compatibility_date:'2026-11-24',compatibility_flags:[],cache_options:{enabled:false},bindings:expected.map(b=>b.type==='secret_text'?{name:b.name,type:'inherit',old_name:b.name}:b),keep_assets:true,assets:{config:pdfConfig},annotations:{'workers/tag':tag}};
 const form=new FormData();form.append('metadata',new Blob([JSON.stringify(metadata)],{type:'application/json'}),'metadata.json');form.append(main,new Blob([code],{type:'application/javascript+module'}),main);
 const candidate=Object.freeze({method:'POST',path:'workers/scripts/'+spec.worker+'/versions?bindings_inherit=strict',form,sourceVersion:proof.activeNumber,sourceVersionHash:pins.activeVersionHash,sourceDeploymentHash:pins.activeDeploymentHash,packageDigest:pack.digest,assetDigest:pack.pdf.digest,tag,assetReuseRequested:true,remoteAuthorized:false,deploymentAllowed:false,publicationAllowed:false,retryAllowed:false});
 releaseVersionCandidates.set(candidate,{main,closed:{activeVersion:proof.activeNumber,deploymentHash:pins.activeDeploymentHash,packageDigest:pack.digest,assetDigest:pack.pdf.digest},code,expected,old,versions:JSON.parse(JSON.stringify(x.versions)),deployments:JSON.parse(JSON.stringify(x.deployments)),at:x.now});
 publicUpdates.set(candidate,{retainEntry:true,main,...(entry1121?{entry1121:true,activationAt,priorMain}:{}),...(retain1121?{retain1121:true,activationAt,priorMain}:{}),input:JSON.parse(JSON.stringify(input)),workerId,old,expected,priorId:v.id,priorNumber:v.number,priorCode,priorTag,code,tag,schemaDigest:proof.schemaDigest,participationLockSchemaDigest:pins.participationLockSchemaDigest,parkingSchemaDigest:pins.parkingSchemaDigest,pins:Object.freeze({...pins})});
 return candidate;
}
function verifyOfflineEntryOrdinaryCreated(options){return verifyPublicOrdinaryCreatedFor(options,true)}
function prepareOfflineEntryOrdinaryActivation(options){return preparePublicOrdinaryActivationFor(options,true)}
function verifyOfflineEntryOrdinaryActivation(options){return verifyPublicOrdinaryActivationFor(options,true)}
function verifyOffline1121Created(options){return verifyPublicOrdinaryCreatedFor(options,true,true)}
function prepareOffline1121Activation(options){return preparePublicOrdinaryActivationFor(options,true,true)}
function verifyOffline1121Activation(options){return verifyPublicOrdinaryActivationFor(options,true,true)}
// V16+ ACKed, never activated candidate. Pure reconstruction of the
// original immutable upload contract; no transport or authority is granted.
// Historical projection is used only to reconstruct the old inventory;
// the complete current provider inventory and all current settings are
// independently checked by the existing created-version verifier.
function prepareOffline1121RetainResume({input,workerId,observation:x,pack,pins,activationAt,witness}={}){
 const vs=x?.versions?.result,c=x?.created,createdAt=Date.parse(c?.created_on);
 if(!witness||witness.revision!==input?.revision||witness.activationAt!==activationAt||witness.miniappLinkTransition!==pins?.miniappLinkTransition||!eq(rewards.fields(witness),rewards.fields(pins))||
  witness.sourceVersionHash!==pins?.activeVersionHash||witness.sourceDeploymentHash!==pins?.activeDeploymentHash||
  witness.packageDigest!==pack?.digest||witness.assetDigest!==pack?.pdf?.digest||witness.bytes!==pack?.bytes||
  !hex(witness.createdVersionHash)||!uuid(c?.id)||versionPin(c.id)!==witness.createdVersionHash||
  ![witness.uploadIntentAt,witness.endedAt,createdAt,x?.now].every(Number.isSafeInteger)||
  !(witness.uploadIntentAt<=createdAt&&createdAt<=witness.endedAt&&witness.endedAt<=x.now)||
  witness.endedAt-witness.uploadIntentAt>300000||c.number!==pins.activeNumber+1||
  !Array.isArray(vs)||vs.length!==pins.versionCount+1)fail('ENTRY_1121_RETAIN_RESUME_SCOPE');
 // Verify actual complete inventory BEFORE constructing the historical view.
 prepareExistingVersionDeployment({versions:x.versions,deployments:x.deployments,now:x.now,activeNumber:pins.activeNumber,createdNumber:pins.activeNumber+1,
  activeVersionHash:pins.activeVersionHash,createdVersionHash:witness.createdVersionHash,activeDeploymentHash:pins.activeDeploymentHash,versionCount:pins.versionCount+1,deploymentCount:pins.deploymentCount});
 const historical={...x.versions,result:vs.filter(v=>v.id!==c.id),result_info:{page:1,count:pins.versionCount,total_count:pins.versionCount,total_pages:1}};
 const before={...x,versions:historical,created:undefined,createdBindings:undefined,
  runtimeVersions:[x.version,x.activeVersion],settings:{...x.settings,bindings:x.bindings},now:witness.uploadIntentAt};
 const candidate=prepareOffline1121RetainUpload({input,workerId,before,pack,pins,activationAt});
 const verified=verifyOffline1121RetainCreated({candidate,observation:x});
 if(verified.createdVersionHash!==witness.createdVersionHash)fail('ENTRY_1121_RETAIN_RESUME_SCOPE');
 return prepareOffline1121RetainActivation({candidate,observation:x});
}
function verifyOffline1121RetainCreated(options){return verifyPublicOrdinaryCreatedFor(options,true,false,true)}
function prepareOffline1121RetainActivation(options){return preparePublicOrdinaryActivationFor(options,true,false,true)}
function verifyOffline1121RetainActivation(options){return verifyPublicOrdinaryActivationFor(options,true,false,false,true)}
// Reconstruct the immutable forward transition from a separately verified
// source run, current inventory, and the two complete version views. This
// helper deliberately has no live authority or transport; caller-provided
// evidence does not establish owner authorization. Never replay an upload.
// A known late forward activation is not a success, but recovery must still
// be possible once its exact identity and history have been established.
function prepareOffline1121RollbackFromObservation(options){return prepare1121RollbackFromObservation(options,false)}
function prepareOffline1121RetainRollbackFromObservation(options){return prepare1121RollbackFromObservation(options,true)}
function prepare1121RollbackFromObservation({input,workerId,pack,pins,activationAt,observation:x,priorVersion,priorActiveVersion,source,resumeWitness}={},retain1121){
 const ds=x?.deployments?.result?.deployments,vs=x?.versions?.result,active=ds?.[0];
 const createdAt=Date.parse(x?.version?.created_on),deployedAt=Date.parse(active?.created_on),boundary=Date.parse(activationAt);
 const expected={runId:source?.runId,jobId:source?.jobId,revision:input?.revision,activationAt,
  priorVersionHash:pins?.activeVersionHash,priorDeploymentHash:pins?.activeDeploymentHash,
  createdVersionHash:source?.createdVersionHash,deploymentHash:source?.deploymentHash,
  packageDigest:pack?.digest,assetDigest:pack?.pdf?.digest,startedAt:source?.startedAt,uploadIntentAt:source?.uploadIntentAt,deployIntentAt:source?.deployIntentAt,endedAt:source?.endedAt};
 if(!plainObject(source)||!eq(Object.keys(source).sort(),Object.keys(expected).sort())||!Object.entries(expected).every(([k,v])=>source[k]===v)||
  ![source.runId,source.jobId].every(n=>Number.isSafeInteger(n)&&n>0)||
  ![source.createdVersionHash,source.deploymentHash].every(hex)||!uuid(x?.version?.id)||!uuid(active?.id)||
  versionPin(x.version.id)!==source.createdVersionHash||deploymentPin(active.id)!==source.deploymentHash||
  ![source.startedAt,source.uploadIntentAt,createdAt,source.deployIntentAt,deployedAt,source.endedAt,x?.now,boundary].every(Number.isSafeInteger)||
  !(source.uploadIntentAt<=createdAt&&createdAt<=source.deployIntentAt&&source.startedAt<=source.deployIntentAt&&source.deployIntentAt<=deployedAt&&deployedAt<=source.endedAt&&source.endedAt<=x.now)||
  (resumeWitness?(!retain1121||resumeWitness.uploadIntentAt!==source.uploadIntentAt||resumeWitness.createdVersionHash!==source.createdVersionHash||resumeWitness.endedAt>source.startedAt):source.startedAt>source.uploadIntentAt)||
  !retain1121&&source.deployIntentAt+60000>=boundary||!resumeWitness&&source.deployIntentAt-createdAt>300000||
  !Array.isArray(ds)||ds.length!==pins.deploymentCount+1||!Array.isArray(vs)||vs.length!==pins.versionCount+1||
  x.version.number!==pins.activeNumber+1||!uuid(priorVersion?.id)||priorVersion.id!==priorActiveVersion?.id||priorVersion.number!==pins.activeNumber||priorActiveVersion.number!==pins.activeNumber||versionPin(priorVersion.id)!==pins.activeVersionHash)fail('ENTRY_1121_ROLLBACK_SCOPE');
 const historicalVersions={...x.versions,result:vs.filter(v=>v.id!==x.version.id),result_info:{page:1,count:pins.versionCount,total_count:pins.versionCount,total_pages:1}};
 const historicalDeployments={...x.deployments,result:{...x.deployments.result,deployments:ds.slice(1)}};
 if(historicalDeployments.result_info!==undefined)historicalDeployments.result_info={page:1,count:pins.deploymentCount,total_count:pins.deploymentCount,total_pages:1};
 const bindings=priorActiveVersion.resources?.bindings;
 const before={...x,versions:historicalVersions,deployments:historicalDeployments,version:priorVersion,activeVersion:priorActiveVersion,
  runtimeVersions:[priorVersion,priorActiveVersion],created:undefined,bindings,settings:{...x.settings,bindings},now:createdAt};
 const created={...before,versions:x.versions,created:x.version,createdBindings:x.bindings};
 const activation=resumeWitness?prepareOffline1121RetainResume({input,workerId,pack,pins,activationAt,observation:{...created,now:source.deployIntentAt},witness:resumeWitness}):(()=>{
  const candidate=(retain1121?prepareOffline1121RetainUpload:prepareOffline1121Upload)({input,workerId,pack,pins,activationAt,before});
  return (retain1121?prepareOffline1121RetainActivation:prepareOffline1121Activation)({candidate,observation:created});
 })();
 // Only this private recovery invocation may reconstruct a late switch.
 // Its output is solely an offline rollback plan, never a forward success.
 const observed=retain1121?verifyPublicOrdinaryActivationFor({plan:activation,observation:x,notBefore:source.deployIntentAt},true,false,true,true):verifyPublicOrdinaryActivationFor({plan:activation,observation:x,notBefore:source.deployIntentAt},true,true,true);
 if(observed.versionHash!==source.createdVersionHash||observed.deploymentHash!==source.deploymentHash)fail('ENTRY_1121_ROLLBACK_SCOPE');
 return Object.freeze({state:'entry-1121-rollback-prepared-offline',plan:observed.rollbackPlan,restoreVersionHash:pins.activeVersionHash,
  currentVersionHash:source.createdVersionHash,currentDeploymentHash:source.deploymentHash,lateActivation:!retain1121&&deployedAt>=boundary,
  remoteAuthorized:false,deploymentAllowed:false,publicationAllowed:false,retryAllowed:false,newApprovalRequired:true});
}
function preparePublicOrdinaryUpdate({input,workerId,before:x,pack,pins}={}){
 verifyPack(pack,initialReleaseModuleName);
 const target=require('./app-native-production-target.cjs').validateProductionTarget(input);
 if(!pins||!['targetHash','activeVersionHash','activeDeploymentHash','packageDigest','assetDigest'].every(k=>hex(pins[k]))||
  !['zs-apac-title-','zs-public-update-','zs-initial-release-'].includes(pins.priorTagPrefix)||
  !/^[a-f0-9]{40}$/.test(pins.sourceRevision||'')||target.revision===pins.sourceRevision||
  require('./app-native-production-initialization-execution.cjs').targetCommitment({accountId:target.accountId,workerId,databaseId:target.databaseId})!==pins.targetHash||
  pack.pdf.digest!==pins.assetDigest||pack.digest===pins.packageDigest||!Number.isSafeInteger(x?.now))fail('PUBLIC_SCOPE');
 const {old,expected}=publicBindingTransition(input,target,x,pins);
 const schemaDigest=publicSnapshot({input,workerId,x,expected:old}),v=x.version;
 const prior=verifyOrdinaryPrior({versions:x.versions,deployments:x.deployments,priorId:v?.id,priorRevision:pins.sourceRevision,now:x.now});
 if(prior.priorNumber!==pins.activeNumber||v.number!==pins.activeNumber||versionPin(v.id)!==pins.activeVersionHash||x.versions.result.length!==pins.versionCount||x.deployments.result.deployments.length!==pins.deploymentCount||deploymentPin(x.deployments.result.deployments[0].id)!==pins.activeDeploymentHash)fail('PUBLIC_PRIOR');
 publicActive(x,v,old);
 const priorCode=Buffer.from(v.modules?.find(m=>m.name===initialReleaseModuleName)?.content_base64||'','base64');
 const priorTag=pins.priorTagPrefix+hash(pins.packageDigest+'\n'+pins.assetDigest+'\n'+bindingHash(old)).slice(0,40);
 if(hash(priorCode)!==pins.packageDigest)fail('PUBLIC_PRIOR_CODE');
 publicVersion(v,old,priorCode,priorTag);
 const code=Buffer.from(pack.modules[pack.main]),tag='zs-public-update-'+hash(pack.digest+'\n'+pack.pdf.digest+'\n'+bindingHash(expected)).slice(0,40);
 const metadata={main_module:initialReleaseModuleName,compatibility_date:'2026-11-24',compatibility_flags:[],cache_options:{enabled:false},bindings:expected.map(b=>b.type==='secret_text'?{name:b.name,type:'inherit',old_name:b.name}:b),keep_assets:true,assets:{config:pdfConfig},annotations:{'workers/tag':tag}};
 const form=new FormData();form.append('metadata',new Blob([JSON.stringify(metadata)],{type:'application/json'}),'metadata.json');form.append(initialReleaseModuleName,new Blob([code],{type:'application/javascript+module'}),initialReleaseModuleName);
 const candidate=Object.freeze({method:'POST',path:'workers/scripts/'+spec.worker+'/versions?bindings_inherit=strict',form,sourceVersion:prior.priorNumber,sourceVersionHash:pins.activeVersionHash,sourceDeploymentHash:pins.activeDeploymentHash,packageDigest:pack.digest,assetDigest:pack.pdf.digest,tag,assetReuseRequested:true,remoteAuthorized:false,deploymentAllowed:false,publicationAllowed:false});
 releaseVersionCandidates.set(candidate,{closed:{activeVersion:prior.priorNumber,deploymentHash:pins.activeDeploymentHash,packageDigest:pack.digest,assetDigest:pack.pdf.digest},code,expected,old,versions:JSON.parse(JSON.stringify(x.versions)),deployments:JSON.parse(JSON.stringify(x.deployments)),at:x.now});
 publicUpdates.set(candidate,{input:JSON.parse(JSON.stringify(input)),workerId,old,expected,priorId:v.id,priorNumber:v.number,priorCode,priorTag,code,tag,schemaDigest,pins:Object.freeze({...pins})});
 return candidate;
}
function verifyPublicOrdinaryCreated(options){return verifyPublicOrdinaryCreatedFor(options,false)}
function verifyPublicOrdinaryCreatedFor({candidate,observation:x}={},retainEntry,entry1121=false,retain1121=false){
 const p=publicUpdates.get(candidate);
 if(!p||Boolean(p.retainEntry)!==retainEntry||Boolean(p.entry1121)!==entry1121||Boolean(p.retain1121)!==retain1121||entry1121&&(!Number.isSafeInteger(x?.now)||x.now>=Date.parse(p.activationAt))||publicSnapshot({...p,x,expected:p.old,alternate:p.expected,entrySchemaPrepared:retainEntry,entryCronPrepared:retainEntry})!==p.schemaDigest||x.version?.id!==p.priorId||x.version.number!==p.priorNumber)fail('PUBLIC_CREATED_SCOPE');
 publicActive(x,x.version,p.old);publicVersion(x.version,p.old,p.priorCode,p.priorTag,p.priorMain||p.main);
 publicVersion(x.created,p.expected,p.code,p.tag,p.main);
 return verifyInitialReleaseVersionCreated({candidate,versions:x.versions,deployments:x.deployments,version:x.created,bindings:x.createdBindings,activeVersion:x.activeVersion,latestSecrets:x.secrets,now:x.now});
}
function preparePublicOrdinaryActivation(options){return preparePublicOrdinaryActivationFor(options,false)}
function preparePublicOrdinaryActivationFor({candidate,observation:x}={},retainEntry,entry1121=false,retain1121=false){
 const verified=verifyPublicOrdinaryCreatedFor({candidate,observation:x},retainEntry,entry1121,retain1121),p=publicUpdates.get(candidate);
 const plan=prepareExistingVersionDeployment({versions:x.versions,deployments:x.deployments,now:x.now,activeNumber:p.priorNumber,createdNumber:verified.createdVersion,activeVersionHash:p.pins.activeVersionHash,createdVersionHash:verified.createdVersionHash,activeDeploymentHash:p.pins.activeDeploymentHash,versionCount:x.versions.result.length,deploymentCount:x.deployments.result.deployments.length});
 publicActivations.set(plan,{p,id:x.created.id,rollback:false});
 return plan;
}

// T01 offline-only adapter: verify ordinary production predecessor/package
// through the existing gates, then allow precisely one additional self DO
// binding in the new phase. No ordinary caller can select this path.
const t01Uploads=new WeakMap(),t01Activations=new WeakMap();
function t01StripBindings(rows,namespace,expected){
 const {BINDING,CLASS,WORKER}=require('./production-t01-do-transition.cjs');
 if(!Array.isArray(rows))fail('T01_BINDINGS');
 const found=rows.filter(b=>b?.type==='durable_object_namespace'||b?.name===BINDING);
 if(expected===false&&found.length||expected===true&&found.length!==1||found.length>1)fail('T01_BINDINGS');
 if(found.length){const b=found[0];
  if(b.name!==BINDING||b.type!=='durable_object_namespace'||b.class_name!==CLASS||
     b.namespace_id!=null&&b.namespace_id!==namespace||b.script_name!=null&&b.script_name!==WORKER||
     b.environment!=null&&b.environment!=='production'||b.dispatch_namespace!=null)fail('T01_BINDINGS');
 }
 // Existing ordinary binding comparison is still exact, after validating
 // the only additionally allowed binding independently against namespace.
 return rows.filter(b=>!found.includes(b));
}
function t01Observation(x,mode,phase,namespace,catalogProfile){
 const {namespaceState}=require('./production-t01-do-transition.cjs');
 if(catalogProfile!==undefined&&(mode!=='retain'||catalogProfile!==require('./production-t01-catalog.cjs').INDEX_PROFILE))fail('T01_CATALOG_PROFILE');
 if(!x||!Array.isArray(x.doNamespaces)||!['register','activate','retain'].includes(mode)||!['before','created','after'].includes(phase))fail('T01_OBSERVATION');
 const active=mode==='retain'||mode==='activate'&&phase==='after',created=(mode==='activate'||mode==='retain')&&phase==='created';
 const ns=namespaceState(x.doNamespaces,[],mode==='register'&&phase!=='after'?'before':'registered');
 if((mode!=='register'||phase==='after')&&(!ns||namespace&&namespace!==ns))fail('T01_NAMESPACE');
 const strip=(rows,needed)=>t01StripBindings(rows,ns,needed);
 const version=(v,needed)=>v&&Object.hasOwn(v,'bindings')?{...v,bindings:strip(v.bindings,needed)}:v;
 // The settings endpoint can lag following upload but not after deploy.
 const projected={...x,bindings:strip(x.bindings,active),settings:{...x.settings,bindings:strip(x.settings?.bindings,mode==='retain'?true:created?'optional':active)},
  version:version(x.version,active),activeVersion:{...version(x.activeVersion,active),resources:{...x.activeVersion?.resources,bindings:strip(x.activeVersion?.resources?.bindings,active)}}};
 if(phase==='created'){projected.created=version(x.created,created);projected.createdBindings=strip(x.createdBindings,created);}
 if(mode==='register'&&phase==='created'&&!eq(x.created?.migrations,{new_tag:'zs-entry-transfer-compute-v1',new_sqlite_classes:['EntryTransferCompute']}))fail('T01_MIGRATION');
 if((mode==='retain'||phase==='after')&&x.version?.migration_tag!=='zs-entry-transfer-compute-v1')fail('T01_MIGRATION_TAG');
 if(mode==='retain'){
  // Validate all 319 exact catalog objects and certification through the
  // existing ledger proof. Only then project the previously verified 269
  // rows into the ordinary production verifier. No catalog changes ignored.
  const c=require('./q29-production-entry-capacity.cjs').planCatalog(),catalog=require('./production-t01-catalog.cjs');
  const actual=x.schema?.result?.[0]?.results;
  if(x.schema?.success!==true||x.schema.result.length!==1||x.schema.result[0].success!==true||x.schema.result[0].meta?.rows_written!==0)fail('T01_RETAIN_CATALOG');
  if(catalogProfile!==undefined)projected.schema=catalog.projectIndexedRetainCatalog(x.schema);
  else{
   catalog.verifyRetainCatalog(x.schema);
   require('./q29-production-ledger-catalog.cjs').verifyCertifiedState(x.schema.ledgerState);
   projected.schema={...x.schema,result:[{...x.schema.result[0],results:c.before}]};
  }
 }
 return {projected,namespace:ns};
}
// Exact immutable artifact witness for T01 read-only intermediate recovery.
// No activation or rollback request is constructed here. Keep the ordinary
// version content/config/tag and normalized binding proof intact.
function verifyT01RecoveryArtifact({version,view,assetDigest,expectedDigest,namespace=null,hasDo=false}={}){
 const main=require('./app-native-production-normal-package.cjs').entry1121ModuleName;
 if(!hex(assetDigest)||!hex(expectedDigest)||version?.id!==view?.id||version?.number!==view?.number)fail('T01_RECOVERY_ARTIFACT');
 const b=t01StripBindings(view.resources?.bindings,namespace,hasDo),expected=normalizeBindings(b);
 const code=Buffer.from(version.modules?.find(m=>m.name===main)?.content_base64||'','base64');
 if(hash(code)!==expectedDigest)fail('T01_RECOVERY_ARTIFACT');
 const tag='zs-entry-offline-'+hash(expectedDigest+'\n'+assetDigest+'\n'+bindingHash(expected)).slice(0,40);
 const projected={...version,...(Object.hasOwn(version,'bindings')?{bindings:t01StripBindings(version.bindings,namespace,hasDo)}:{})};
 publicVersion(projected,expected,code,tag,main);
 publicActive({activeVersion:{...view,resources:{...view.resources,bindings:b}},bindings:b},projected,expected);
 return true;
}
async function prepareOfflineT01Upload({mode,input,workerId,before,pack,pins,activationAt}={}){
 if(!['register','activate','retain'].includes(mode)||pins?.miniappLinkTransition!=='retain-a48'||pins?.nrRefreshTransition!=='retain'||
    pins?.practiceRewardsTransition!=='retain'||pack?.main!=='d1-staging/app-native/production-t01.offline-candidate.mjs')fail('T01_SCOPE');
 const {entry1121ModuleName:main}=require('./app-native-production-normal-package.cjs');
 verifyPack(pack,pack.main);
 const code=pack.modules[pack.main];
 const validated={...pack,main,modules:{[main]:code}};
 const {projected,namespace}=t01Observation(before,mode,'before',pins.t01Namespace,pins.indexCatalogProfile);
 if(mode!=='register'&&(!pins.t01Namespace||namespace!==pins.t01Namespace||before.version?.migration_tag!=='zs-entry-transfer-compute-v1'))fail('T01_REGISTERED_SCOPE');
 // Use original exact preflight/package/binding/ledger/active predecessor
 // and candidate generation. The ordinary request below is NEVER returned.
 const base=prepareOffline1121RetainUpload({input,workerId,before:projected,pack:validated,pins,activationAt});
 const p=publicUpdates.get(base),r=releaseVersionCandidates.get(base);
 if(!p||!r||!eq(p.old.filter(b=>b.name!=='ZS_APP_PRODUCTION_REVISION'),p.expected.filter(b=>b.name!=='ZS_APP_PRODUCTION_REVISION')))fail('T01_RETAIN_BINDINGS');
 const metadata=JSON.parse(await base.form.get('metadata').text());
 delete metadata.bindings;
 const target=require('./app-native-production-target.cjs').validateProductionTarget(input),d=require('./production-t01-do-transition.cjs');
 const proposal=d.proposal({mode,inventory:before.doNamespaces,bindings:mode==='retain'?[...p.old,{name:d.BINDING,type:'durable_object_namespace',class_name:d.CLASS,namespace_id:namespace}]:p.old,main,metadata,priorCode:p.priorCode.toString('utf8'),priorDigest:pins.packageDigest,
  sourceRevision:pins.sourceRevision,targetRevision:mode==='register'?pins.sourceRevision:target.revision,...(mode!=='register'?{candidateCode:code}:{})});
 const expected=mode==='register'?p.old:p.expected;
 // Keep tag convention so registration becomes a positively verifiable
 // predecessor; the separate namespace proof is never encoded as a secret.
 const tag='zs-entry-offline-'+hash(proposal.digest+'\n'+pack.pdf.digest+'\n'+bindingHash(expected)).slice(0,40);
 proposal.metadata.annotations={'workers/tag':tag};
 const form=new FormData();form.append('metadata',new Blob([JSON.stringify(proposal.metadata)],{type:'application/json'}),'metadata.json');form.append(main,new Blob([proposal.code],{type:'application/javascript+module'}),main);
 const direct=mode==='register'&&pins.registrationDirect===true;
 const candidate=Object.freeze({...base,...(direct?{method:'PUT',path:'workers/scripts/'+spec.worker+'?bindings_inherit=strict'}:{}),form,tag,packageDigest:proposal.digest,t01Mode:mode,remoteAuthorized:false,deploymentAllowed:false,retryAllowed:false});
 const codeBytes=Buffer.from(proposal.code);
 publicUpdates.set(candidate,{...p,expected,code:codeBytes,tag});
 releaseVersionCandidates.set(candidate,{...r,closed:{...r.closed,packageDigest:proposal.digest},expected,code:codeBytes});
 t01Uploads.set(candidate,{mode,namespace,direct,...(pins.indexCatalogProfile!==undefined?{catalogProfile:pins.indexCatalogProfile}:{})});
 return candidate;
}
// Direct deploy is required for the first SQLite DO migration.  The
// previous inert application is byte-identical apart from its class export.
// A transport ACK is not a version/deployment proof; use the exact before
// history plus the actual once-deployed immutable artifact and namespace.
function verifyOfflineT01DirectRegistration({candidate,observation:x,notBefore}={}){
 const t=t01Uploads.get(candidate),p=publicUpdates.get(candidate),r=releaseVersionCandidates.get(candidate);
 if(!t?.direct||t.mode!=='register'||!p||!r||!Number.isSafeInteger(notBefore)||notBefore<r.at||!Number.isSafeInteger(x?.now)||x.now<notBefore||x.now-notBefore>300000)fail('T01_DIRECT_SCOPE');
 const {projected,namespace}=t01Observation(x,'register','after');
 const v=projected.version,ds=x.deployments?.result?.deployments,old=r.versions.result,prior=r.deployments.result.deployments;
 if(publicSnapshot({...p,x:projected,expected:p.old,entrySchemaPrepared:true,entryCronPrepared:true})!==p.schemaDigest||v?.number!==p.priorNumber+1||!uuid(v.id)||!Number.isFinite(Date.parse(v.created_on))||Date.parse(v.created_on)<notBefore||Date.parse(v.created_on)>x.now)fail('T01_DIRECT_ARTIFACT');
 for(const b of [x.versions,x.deployments])if(b?.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))fail('T01_DIRECT_HISTORY');
 ordinaryPage(x.versions,old.length+1);const vs=inventory(x.versions,old.length+1);
 if(!eq(vs.filter(k=>k.id!==v.id),old)||vs.find(k=>k.id===v.id)?.number!==p.priorNumber+1||!Array.isArray(ds)||ds.length!==prior.length+1||!eq(ds.slice(1),prior))fail('T01_DIRECT_HISTORY');
 if(x.deployments.result_info!==undefined)ordinaryPage(x.deployments,ds.length);
 const checked=deployList(x.deployments,[v.id,...prior.map(d=>d.versions[0].version_id)]),at=Date.parse(checked[0].created_on);
 if(!Number.isFinite(at)||at<Date.parse(v.created_on)||at>x.now||at<Date.parse(prior[0].created_on))fail('T01_DIRECT_HISTORY');
 publicActive(projected,v,p.old);publicVersion(v,p.old,p.code,p.tag,p.main);
 return Object.freeze({state:'t01-register-direct-observed',activeVersion:v.number,versionHash:versionPin(v.id),deploymentHash:deploymentPin(checked[0].id),namespaceHash:hash(namespace),schemaPreserved:true,surfaceConfigurationVerified:true,automaticRollbackAllowed:false,healthVerified:false,remoteAuthorized:false,deploymentAllowed:false,retryAllowed:false});
}
function verifyOfflineT01Created({candidate,observation}={}){
 const t=t01Uploads.get(candidate);if(!t||t.direct)fail('T01_SCOPE');
 const {projected}=t01Observation(observation,t.mode,'created',t.namespace,t.catalogProfile);
 return verifyOffline1121RetainCreated({candidate,observation:projected});
}
function prepareOfflineT01Activation({candidate,observation}={}){
 const t=t01Uploads.get(candidate);if(!t||t.direct)fail('T01_SCOPE');
 const {projected}=t01Observation(observation,t.mode,'created',t.namespace,t.catalogProfile);
 const plan=prepareOffline1121RetainActivation({candidate,observation:projected});
 t01Activations.set(plan,t);
 return plan;
}
function verifyOfflineT01Activation({plan,observation,notBefore}={}){
 const t=t01Activations.get(plan);if(!t)fail('T01_SCOPE');
 const {projected,namespace}=t01Observation(observation,t.mode,'after',t.namespace,t.catalogProfile);
 const verified=verifyOffline1121RetainActivation({plan,observation:projected,notBefore});
 // After first registration Cloudflare DO migration may prevent rollback;
 // no unsafe rollback plan is returned here. D1 capacity migration never
 // makes older incompatible code eligible for rollback.
 const {rollbackPlan,...safe}=verified;
 return Object.freeze({...safe,t01Mode:t.mode,namespaceHash:hash(namespace),automaticRollbackAllowed:false,remoteAuthorized:false,deploymentAllowed:false});
}

// Recovery is an offline verification contract only: never construct a new upload.
// The caller must independently authorize and pin the failed upload's evidence.
function preparePublicOrdinaryRecovery({input,workerId,observation:x,pins,recovery}={}){
 const target=require('./app-native-production-target.cjs').validateProductionTarget(input);
 if(!pins||!['enable','retain'].includes(pins.nrRefreshTransition)||pins.nrRefreshTransition==='retain'&&pins.activeNumber<11||!['targetHash','activeVersionHash','activeDeploymentHash','packageDigest','assetDigest'].every(k=>hex(pins[k]))||
  !['zs-apac-title-','zs-public-update-','zs-initial-release-'].includes(pins.priorTagPrefix)||!/^[a-f0-9]{40}$/.test(pins.sourceRevision||'')||target.revision===pins.sourceRevision||
  require('./app-native-production-initialization-execution.cjs').targetCommitment({accountId:target.accountId,workerId,databaseId:target.databaseId})!==pins.targetHash||
  !recovery||recovery.revision!==target.revision||!hex(recovery.versionHash)||!hex(recovery.packageDigest)||recovery.packageDigest===pins.packageDigest||
  recovery.assetDigest!==pins.assetDigest||!Number.isSafeInteger(recovery.bytes)||recovery.bytes<1||recovery.bytes>64*1024*1024||
  ![recovery.from,recovery.until,x?.now].every(Number.isSafeInteger)||recovery.from>recovery.until||recovery.until-recovery.from>60000||recovery.until>x.now)fail('PUBLIC_RECOVERY_SCOPE');
 const plan=prepareExistingVersionDeployment({versions:x.versions,deployments:x.deployments,now:x.now,activeNumber:pins.activeNumber,createdNumber:pins.activeNumber+1,
  activeVersionHash:pins.activeVersionHash,createdVersionHash:recovery.versionHash,activeDeploymentHash:pins.activeDeploymentHash,versionCount:pins.versionCount+1,deploymentCount:pins.deploymentCount});
 const v=x.version,c=x.created,at=Date.parse(c?.created_on);
 if(!uuid(v?.id)||!uuid(c?.id)||v.number!==pins.activeNumber||c.number!==pins.activeNumber+1||
  versionPin(v.id)!==pins.activeVersionHash||versionPin(c.id)!==recovery.versionHash||
  !Number.isFinite(at)||at<recovery.from||at>recovery.until||at<Date.parse(v.created_on))fail('PUBLIC_RECOVERY_ID');
 const {old,expected}=publicBindingTransition(input,target,x,pins),schemaDigest=publicSnapshot({input,workerId,x,expected:old,alternate:expected});
 publicActive(x,v,old);
 const priorCode=Buffer.from(v.modules?.find(m=>m.name===initialReleaseModuleName)?.content_base64||'','base64');
 const code=Buffer.from(c.modules?.find(m=>m.name===initialReleaseModuleName)?.content_base64||'','base64');
 if(hash(priorCode)!==pins.packageDigest||code.length!==recovery.bytes||hash(code)!==recovery.packageDigest)fail('PUBLIC_RECOVERY_CODE');
 const priorTag=pins.priorTagPrefix+hash(pins.packageDigest+'\n'+pins.assetDigest+'\n'+bindingHash(old)).slice(0,40);
 const tag='zs-public-update-'+hash(recovery.packageDigest+'\n'+recovery.assetDigest+'\n'+bindingHash(expected)).slice(0,40);
 publicVersion(v,old,priorCode,priorTag);publicVersion(c,expected,code,tag);
 if(!eq(normalizeBindings(x.createdBindings),expected))fail('PUBLIC_RECOVERY_BINDINGS');
 publicActivations.set(plan,{p:{input:JSON.parse(JSON.stringify(input)),workerId,old,expected,priorId:v.id,priorNumber:v.number,priorCode,priorTag,code,tag,schemaDigest,pins:Object.freeze({...pins})},id:c.id,rollback:false});
 return plan;
}
function verifyPublicOrdinaryActivation(options){return verifyPublicOrdinaryActivationFor(options,false)}
function verifyPublicOrdinaryActivationFor({plan,observation:x,notBefore}={},retainEntry,entry1121=false,recoverLate1121=false,retain1121=false){
 const a=publicActivations.get(plan);
 if(!a||Boolean(a.p.retainEntry)!==retainEntry||Boolean(a.p.entry1121)!==entry1121||Boolean(a.p.retain1121)!==retain1121)fail('PUBLIC_ACTIVATION_SCOPE');
 const {p,rollback}=a,expected=rollback?p.old:p.expected,v=x?.version;
 if(publicSnapshot({...p,x,expected,entrySchemaPrepared:retainEntry,entryCronPrepared:retainEntry})!==p.schemaDigest||v?.id!==(rollback?p.priorId:a.id)||v.number!==(rollback?p.priorNumber:p.priorNumber+1))fail('PUBLIC_ACTIVATION_SCOPE');
 publicActive(x,v,expected);publicVersion(v,expected,rollback?p.priorCode:p.code,rollback?p.priorTag:p.tag,rollback?(p.priorMain||p.main):p.main);
 // #1121: the provider's deployment time, not readback time, is the
 // forward cutoff. A verified on-time switch can be read later; rollback
 // remains possible after the reward boundary.
 let late1121=false;
 if(entry1121&&!rollback){
  const deployedAt=Date.parse(x.deployments?.result?.deployments?.[0]?.created_on),boundary=Date.parse(p.activationAt);
  if(!Number.isFinite(deployedAt)||!Number.isFinite(boundary))fail('ENTRY_1121_DEPLOYMENT_BOUNDARY');
  late1121=deployedAt>=boundary;
  if(late1121&&!recoverLate1121)fail('ENTRY_1121_DEPLOYMENT_BOUNDARY');
 }
 const rewardLate=!rollback&&p.pins?.practiceRewardsTransition==='enable'&&Date.parse(x.deployments?.result?.deployments?.[0]?.created_on)>=Date.parse(p.pins.practiceRewardsFrom);
 if(rewardLate&&!recoverLate1121)fail('PRACTICE_REWARDS_DEPLOYMENT_BOUNDARY');
 const transition=verifyExistingVersionDeployment({plan,versions:x.versions,deployments:x.deployments,notBefore,now:x.now});
 if(rollback){const {rollbackPlan,...safe}=transition;return Object.freeze({...safe,state:'public-code-rollback-observed',surfaceConfigurationVerified:true,schemaPreserved:true,healthVerified:false});}
 publicActivations.set(transition.rollbackPlan,{...a,rollback:true});
 return Object.freeze({...transition,state:late1121||rewardLate?'entry-1121-late-deployment-recovery-only':'public-code-deployment-observed',surfaceConfigurationVerified:true,schemaPreserved:true,healthVerified:false,nrRefreshEnabled:p.expected.some(b=>b.name==='APP_NATIVE_MY_SMASH_NR_REFRESH_ENABLED'&&b.type==='plain_text'&&b.text==='true')});
}

// #1121 #60: pure observation only, no schema assertion or mutation plan.
// Runtime binds this contract to the fixed actual source witness.
function verify1121Readback({versions,deployments,priorVersion,priorView,candidateVersion,candidateView,settings,secrets,worker,subdomain,schedules,domains,zones,pages,scripts,databaseId,now,pins}={},report=()=>{}){
 const {entryReleaseModuleName,entry1121ModuleName}=require('./app-native-production-normal-package.cjs');
 // Only fixed field names and verdicts leave this pure verifier. No provider
 // payload, binding value, secret name, module content or exception message.
 const fields={};
 const check=(key,fn)=>{try{fields[key]=fn()===true?'MATCH':'MISMATCH'}catch{fields[key]='MISMATCH'}return fields[key]==='MATCH'};
 const flush=()=>report('OBSERVATION_FIELDS',{fields:{...fields}});
 const bad=()=>{flush();fail('ENTRY_1121_READBACK')};
 const requireCheck=(key,fn)=>{if(!check(key,fn))bad()};
 requireCheck('observationWindow',()=>!!pins&&[now,pins.uploadIntentAt,pins.deployIntentAt].every(Number.isSafeInteger)&&now>=pins.deployIntentAt+60000);
 let vs;
 requireCheck('versionInventory',()=>{vs=inventory(versions,pins.versionCount+1);ordinaryPage(versions,vs.length);return true});
 const prior=vs.find(v=>v.number===pins.activeNumber),next=vs.find(v=>v.number===pins.activeNumber+1);
 requireCheck('versionIdentity',()=>!!prior&&!!next&&versionPin(prior.id)===pins.priorVersionHash&&versionPin(next.id)===pins.createdVersionHash);
 requireCheck('responseErrors',()=> (versions.errors==null||noErrors(versions.errors))&&(deployments?.errors==null||noErrors(deployments.errors)));
 const ds=deployments?.result?.deployments;
 requireCheck('deploymentCount',()=>Array.isArray(ds)&&[pins.deploymentCount,pins.deploymentCount+1].includes(ds.length));
 const switched=ds.length===pins.deploymentCount+1,oldDs=switched?ds.slice(1):ds;
 const previous={...versions,result:vs.filter(v=>v.id!==next.id),result_info:{page:1,count:pins.versionCount,total_count:pins.versionCount,total_pages:1}};
 const history={...deployments,result:{deployments:oldDs},...(deployments.result_info===undefined?{}:{result_info:{page:1,count:oldDs.length,total_count:oldDs.length,total_pages:1}})};
 requireCheck('priorHistory',()=>{verifyOrdinaryPrior({versions:previous,deployments:history,priorId:prior.id,priorRevision:pins.priorRevision,now});return true});
 requireCheck('priorDeploymentIdentity',()=>deploymentPin(oldDs[0].id)===pins.priorDeploymentHash);
 requireCheck('deploymentInventory',()=>{if(deployments.result_info!==undefined)ordinaryPage(deployments,ds.length);deployList(deployments,[...(switched?[next.id]:[]),...oldDs.map(d=>d.versions[0].version_id)]);return true});
 const dep=ds[0],active=switched?next:prior;
 const deployedAt=Date.parse(dep.created_on),createdAt=Date.parse(candidateVersion?.created_on);
 check('deploymentTime',()=>Number.isFinite(deployedAt)&&deployedAt<=now&&(!switched||deployedAt>=pins.deployIntentAt));
 // A complete single-snapshot inventory is useful diagnostic evidence,
 // but it is not a stable or integrity-verified readback and authorizes nothing.
 report('INVENTORY_SNAPSHOT',{activeVersion:active.number,versionCount:vs.length,deploymentCount:ds.length,provisional:true,stable:false,integrityVerified:false,deploymentAllowed:false});
 check('candidateCreationAfterUploadIntent',()=>Number.isFinite(createdAt)&&createdAt>=pins.uploadIntentAt);
 check('candidateCreationBeforeDeployIntent',()=>Number.isFinite(createdAt)&&createdAt<=pins.deployIntentAt);
 check('priorVersionIdentity',()=>priorVersion?.id===prior.id&&priorVersion.number===prior.number);
 check('candidateVersionIdentity',()=>candidateVersion?.id===next.id&&candidateVersion.number===next.number);
 let old,nextBindings,expected;
 check('priorBindingShape',()=>{old=normalizeBindings(priorView?.resources?.bindings);return true});
 check('candidateBindingShape',()=>{nextBindings=normalizeBindings(candidateView?.resources?.bindings);return true});
 check('bindingDelta',()=>{const delta=require('./app-native-production-1121.cjs').proposeV16BindingDelta(old,pins.priorRevision,pins.applicationRevision,pins.activationAt);
  expected=sorted([...old.filter(b=>b.name!=='ZS_APP_PRODUCTION_REVISION'),...delta.changes]);return eq(nextBindings,expected)});
 const verify=(key,v,view,bindings,digest,main,bytes)=>{
  let code;
  check(key+'CodeDigest',()=>{const raw=v.modules?.find(m=>m.name===main)?.content_base64||'';code=Buffer.from(raw,'base64');return hash(code)===digest});
  if(bytes!==undefined)check(key+'CodeBytes',()=>code?.length===bytes);
  check(key+'ModuleMetadata',()=>{const tag='zs-entry-offline-'+hash(digest+'\n'+pins.assetDigest+'\n'+bindingHash(bindings)).slice(0,40);publicVersion(v,bindings,code,tag,main);return true});
  check(key+'BindingView',()=>{publicActive({activeVersion:view,bindings},v,bindings);return true});
 };
 verify('prior',priorVersion,priorView,old,pins.priorPackageDigest,entryReleaseModuleName);
 verify('candidate',candidateVersion,candidateView,nextBindings,pins.packageDigest,entry1121ModuleName,pins.packageBytes);
 const bindings=switched?nextBindings:old,empty=v=>Array.isArray(v)&&v.length===0;
 check('databaseBinding',()=>{const db=old.filter(b=>b.type==='d1');return db.length===1&&db[0].name==='APP_NATIVE_BFF_DB'&&db[0].id===databaseId});
 // GEN51/52 owner approval: only this fixed #60 read-only observation
 // may accept the fully verified retained V16 settings while V15 is
 // deployed. A script-level settings view is not a deployment witness.
 // V16 deployed still requires V16 settings; never accept a third or
 // mixed binding set, missing values, or a failed immutable-version check.
 let live,settingsView='UNAVAILABLE',settingsVersion=null;
 check('settingsBindings',()=>{
  live=normalizeBindings(settings?.bindings);
  if(!old||!nextBindings)return false;
  if(eq(live,bindings)){settingsView='ACTIVE';settingsVersion=active.number;return true}
  if(eq(live,switched?old:nextBindings)){
   settingsView='INACTIVE';settingsVersion=switched?prior.number:next.number;
   return !switched&&Object.entries(fields).every(([key,value])=>key==='settingsBindings'||value==='MATCH');
  }
  settingsView='NEITHER';return false;
 });
 report('SETTINGS_BINDING_VIEW',{match:settingsView,settingsVersion,activeVersion:active.number});
 check('secretMetadata',()=>Array.isArray(secrets)&&!secrets.some(b=>b?.type!=='secret_text')&&eq(secrets.map(b=>b.name).sort(),bindings.filter(b=>b.type==='secret_text').map(b=>b.name).sort()));
 check('runtimeSettings',()=>{const evidence=ordinarySettingsEvidence(settings,worker,[priorVersion,priorView,candidateVersion,candidateView]);report('RUNTIME_SETTING_FIELDS',evidence.shape);return evidence.valid});
 check('workerSubdomain',()=>worker?.subdomain?.enabled===true&&worker.subdomain.previews_enabled===false);
 check('subdomain',()=>subdomain?.enabled===true&&subdomain.previews_enabled===false);
 check('domains',()=>empty(domains));
 check('zones',()=>empty(zones));
 check('pages',()=>empty(pages));
 check('scripts',()=>Array.isArray(scripts)&&scripts.length===1&&scripts[0]?.id===spec.worker&&(scripts[0].routes==null||empty(scripts[0].routes)));
 check('schedules',()=>Array.isArray(schedules)&&eq(schedules.map(v=>v?.cron).sort(),[...publicCron,'*/5 * * * *'].sort()));
 if(Object.values(fields).some(v=>v!=='MATCH'))bad();
 flush();
 return Object.freeze({state:switched?(deployedAt<Date.parse(pins.activationAt)?'v16-active-observed':'v16-late-active-observed'):'v15-active-v16-retained-observed',
  activeVersion:active.number,activeVersionHash:versionPin(active.id),activeDeploymentHash:deploymentPin(dep.id),createdVersionHash:pins.createdVersionHash,
  deployedAt:new Date(deployedAt).toISOString(),observedAt:new Date(now).toISOString(),versionCount:vs.length,deploymentCount:ds.length,
  immutableCodeVerified:true,bindingDeltaVerified:true,settingsVerified:true,settingsVersion,settingsMatch:settingsView,cronCount:3,schemaRechecked:false,providerResultFinal:false,remoteAuthorized:false,deploymentAllowed:false,retryAllowed:false});
}

// #1121 GEN58: offline-only retained V16 transition. The audit receipt is
// an identity commitment to the owner's observed failure, not authentication,
// proof of absent side effects, or permission to issue another request.
// The future live caller must independently verify the source/owner records,
// target, stable inventory, read-only SQL, quotas, rate and single-use permit.
const retained1121Audit=Object.freeze({
 record:7747134809,auditId:'01a27aec-ce8f-7b03-aeb0-1125ce193778',
 ray:'a6a772840b70db5c',method:'POST',result:'failure',status:500,
 worker:spec.worker,path:'/workers/scripts/'+spec.worker+'/deployments',
 time:'2026-12-15T18:17:49.000Z',sourceRunId:49612317696,sourceJobId:152786136675
});
const retained1121Plans=new WeakMap();
function retained1121Schema({input,workerId,x,pins,active}){
 const target=require('./app-native-production-target.cjs').validateProductionTarget(input);
 if(target.revision!==pins.applicationRevision||x.databaseId!==target.databaseId||
 require('./app-native-production-initialization-execution.cjs').targetCommitment({accountId:target.accountId,workerId,databaseId:target.databaseId})!==pins.targetHash)fail('ENTRY_1121_RETAINED_TARGET');
 const old=normalizeBindings(x.priorView?.resources?.bindings),next=normalizeBindings(x.candidateView?.resources?.bindings);
 const view={...x,version:active===15?x.priorVersion:x.candidateVersion,activeVersion:active===15?x.priorView:x.candidateView,runtimeVersions:[x.priorVersion,x.priorView,x.candidateVersion,x.candidateView]};
 const digest=publicSnapshot({input,workerId,x:view,expected:active===15?old:next,alternate:active===15?next:undefined,entrySchemaPrepared:true,entryCronPrepared:true});
 if(digest!==require('./app-native-production-entry-schema.cjs').productionEntrySchemaPlan().afterDigest)fail('ENTRY_1121_RETAINED_SCHEMA');
 return digest;
}
function prepareOffline1121RetainedActivation({input,workerId,observation:x,pins,audit}={}){
 if(!plainObject(audit)||!eq(Object.keys(audit).sort(),Object.keys(retained1121Audit).sort())||
 !Object.entries(retained1121Audit).every(([k,v])=>audit[k]===v)||
 pins?.activeNumber!==15||pins.versionCount!==14||pins.deploymentCount!==13||
 !Number.isSafeInteger(pins.deployIntentAt)||Math.floor(pins.deployIntentAt/1000)*1000!==Date.parse(audit.time)||
 !Number.isSafeInteger(x?.now)||!Number.isFinite(Date.parse(pins.activationAt))||
 x.now+60000>=Date.parse(pins.activationAt))fail('ENTRY_1121_RETAINED_SCOPE');
 const proof=verify1121Readback({...x,pins});
 if(proof.state!=='v15-active-v16-retained-observed'||proof.activeVersion!==15||proof.versionCount!==15||proof.deploymentCount!==13)fail('ENTRY_1121_RETAINED_STATE');
 const schemaDigest=retained1121Schema({input,workerId,x,pins,active:15});
 const plan=prepareExistingVersionDeployment({versions:x.versions,deployments:x.deployments,now:x.now,
 activeNumber:15,createdNumber:16,activeVersionHash:pins.priorVersionHash,createdVersionHash:pins.createdVersionHash,
 activeDeploymentHash:pins.priorDeploymentHash,versionCount:15,deploymentCount:13});
 retained1121Plans.set(plan,{input:JSON.parse(JSON.stringify(input)),workerId,pins:Object.freeze({...pins}),schemaDigest,at:x.now});
 return plan;
}
function verifyOffline1121RetainedActivation({plan,observation:x,notBefore,ackHash}={}){
 const p=retained1121Plans.get(plan);
 if(!p||!hex(ackHash)||!Number.isSafeInteger(notBefore)||notBefore<p.at||notBefore+60000>=Date.parse(p.pins.activationAt))fail('ENTRY_1121_RETAINED_ACK');
 const proof=verify1121Readback({...x,pins:p.pins});
 if(proof.state!=='v16-active-observed'||proof.activeVersion!==16||
 retained1121Schema({input:p.input,workerId:p.workerId,x,pins:p.pins,active:16})!==p.schemaDigest)fail('ENTRY_1121_RETAINED_FINAL');
 const result=verifyExistingVersionDeployment({plan,versions:x.versions,deployments:x.deployments,notBefore,now:x.now});
 if(result.deploymentHash!==ackHash||result.versionHash!==p.pins.createdVersionHash)fail('ENTRY_1121_RETAINED_ACK');
 return Object.freeze({state:'entry-1121-retained-activation-observed-offline',activeVersion:16,
 versionHash:result.versionHash,deploymentHash:result.deploymentHash,versionCount:result.versionCount,deploymentCount:result.deploymentCount,
 schemaRechecked:true,immutableCodeVerified:true,bindingDeltaVerified:true,settingsVerified:true,
 healthVerified:false,providerResultFinal:false,remoteAuthorized:false,publicationAllowed:false,deploymentAllowed:false,retryAllowed:false,newApprovalRequired:true});
}


// A retained activation's upload and activation are different runs. Keep
// the old single-run rollback proof unchanged; reconstruct the exact
// retained transition using the independently authenticated new intent.
const retained1121RollbackPlans=new WeakMap();
function retained1121Historical(x,ds){
 const deployments={...x.deployments,result:{...x.deployments.result,deployments:ds}};
 if(deployments.result_info!==undefined)deployments.result_info={page:1,count:ds.length,total_count:ds.length,total_pages:1};
 return {...x,deployments};
}
function prepareOffline1121RetainedRollback({input,workerId,observation:x,pins,source,lateWitness}={}){
 const ds=x?.deployments?.result?.deployments;
 if(!plainObject(source)||!eq(Object.keys(source).sort(),['deploymentHash','deployIntentAt','endedAt','startedAt'].sort())||
 !hex(source.deploymentHash)||![source.startedAt,source.deployIntentAt,source.endedAt,x?.now].every(Number.isSafeInteger)||
 !(pins?.deployIntentAt+60000<=source.startedAt&&source.startedAt<=source.deployIntentAt&&source.deployIntentAt+60000<Date.parse(pins.activationAt)&&source.deployIntentAt<=source.endedAt&&source.endedAt<=x.now)||
 !Array.isArray(ds)||ds.length!==14||deploymentPin(ds[0].id)!==source.deploymentHash||
 !(Date.parse(ds[0].created_on)>=source.deployIntentAt&&Date.parse(ds[0].created_on)<=x.now))fail('ENTRY_1121_RETAINED_ROLLBACK_SOURCE');
 const deployedAt=Date.parse(ds[0].created_on);
 // No fabricated job end. A late deployment requires a separate immutable
 // owner observation, bound to the fresh rollback approval/permit. The real
 // stable provider inventory must independently match every relevant field.
 if(deployedAt>source.endedAt){
  if(!plainObject(lateWitness)||!eq(Object.keys(lateWitness).sort(),['deploymentHash','deployedAt','observedAt','recordedAt','approvedAt','sourceEndedAt','versionHash'].sort())||
   lateWitness.deploymentHash!==source.deploymentHash||lateWitness.versionHash!==pins.createdVersionHash||
   lateWitness.sourceEndedAt!==source.endedAt||lateWitness.deployedAt!==deployedAt||
   ![lateWitness.observedAt,lateWitness.recordedAt,lateWitness.approvedAt].every(Number.isSafeInteger)||
   !(deployedAt<=lateWitness.observedAt&&lateWitness.observedAt<=lateWitness.recordedAt&&lateWitness.recordedAt<=lateWitness.approvedAt&&lateWitness.approvedAt<=x.now))fail('ENTRY_1121_RETAINED_LATE_WITNESS');
 }else if(lateWitness!==undefined)fail('ENTRY_1121_RETAINED_LATE_WITNESS');
 const proof=verify1121Readback({...x,pins});
 if(!['v16-active-observed','v16-late-active-observed'].includes(proof.state)||proof.activeVersion!==16||proof.activeDeploymentHash!==source.deploymentHash)fail('ENTRY_1121_RETAINED_ROLLBACK_STATE');
 const schemaDigest=retained1121Schema({input,workerId,x,pins,active:16});
 const before=retained1121Historical(x,ds.slice(1));
 const forward=prepareExistingVersionDeployment({versions:before.versions,deployments:before.deployments,now:source.deployIntentAt,
 activeNumber:15,createdNumber:16,activeVersionHash:pins.priorVersionHash,createdVersionHash:pins.createdVersionHash,
 activeDeploymentHash:pins.priorDeploymentHash,versionCount:15,deploymentCount:13});
 const transition=verifyExistingVersionDeployment({plan:forward,versions:x.versions,deployments:x.deployments,notBefore:source.deployIntentAt,now:x.now});
 if(transition.deploymentHash!==source.deploymentHash)fail('ENTRY_1121_RETAINED_ROLLBACK_STATE');
 const plan=transition.rollbackPlan;
 retained1121RollbackPlans.set(plan,{input:JSON.parse(JSON.stringify(input)),workerId,pins:Object.freeze({...pins}),schemaDigest});
 return plan;
}
function verifyOffline1121RetainedRollback({plan,observation:x,notBefore}={}){
 const p=retained1121RollbackPlans.get(plan),ds=x?.deployments?.result?.deployments;
 if(!p||!Array.isArray(ds)||ds.length!==15)fail('ENTRY_1121_RETAINED_ROLLBACK_FINAL');
 const transition=verifyExistingVersionDeployment({plan,versions:x.versions,deployments:x.deployments,notBefore,now:x.now});
 // Validate both immutable versions against the original fixed history;
 // verifyExistingVersionDeployment above independently verifies the real
 // full history with the two additional deployments. Do not substitute a
 // synthetic settings response: the actual settings must match active V15.
 const history=retained1121Historical(x,ds.slice(2));
 const proof=verify1121Readback({...history,pins:p.pins});
 if(proof.state!=='v15-active-v16-retained-observed'||proof.settingsVersion!==15||
 transition.activeVersion!==15||transition.versionHash!==p.pins.priorVersionHash||
 retained1121Schema({input:p.input,workerId:p.workerId,x,pins:p.pins,active:15})!==p.schemaDigest)fail('ENTRY_1121_RETAINED_ROLLBACK_FINAL');
 return Object.freeze({state:'entry-1121-retained-rollback-observed-offline',activeVersion:15,versionHash:transition.versionHash,
 deploymentHash:transition.deploymentHash,versionCount:transition.versionCount,deploymentCount:transition.deploymentCount,
 schemaRechecked:true,immutableCodeVerified:true,bindingDeltaVerified:true,settingsVerified:true,healthVerified:false,
 remoteAuthorized:false,deploymentAllowed:false,publicationAllowed:false,retryAllowed:false});
}

module.exports={verifyOrdinaryPage:ordinaryPage,verifyOfflineT01DirectRegistration,verifyT01RecoveryArtifact,prepareOfflineT01Upload,verifyOfflineT01Created,prepareOfflineT01Activation,verifyOfflineT01Activation,prepareOffline1121RetainResume,prepareOffline1121RetainRollbackFromObservation,prepareOffline1121RetainPreflight,prepareOffline1121RetainUpload,verifyOffline1121RetainCreated,prepareOffline1121RetainActivation,verifyOffline1121RetainActivation,prepareOffline1121RetainedRollback,verifyOffline1121RetainedRollback,retained1121Audit,prepareOffline1121RetainedActivation,verifyOffline1121RetainedActivation,verify1121Readback,prepareOffline1121RollbackFromObservation,prepareOffline1121Preflight,prepareOffline1121Upload,verifyOffline1121Created,prepareOffline1121Activation,verifyOffline1121Activation,prepareOfflineEntryResumeActivation,verifyEntryMenuRecoveryRuntime,ordinarySettingsEvidence,prepareOfflineEntryOrdinaryPreflight,prepareOfflineEntryOrdinaryUpload,verifyOfflineEntryOrdinaryCreated,prepareOfflineEntryOrdinaryActivation,verifyOfflineEntryOrdinaryActivation,prepareOfflineEntryReleasePreflight,prepareOfflineEntryReleaseUpload,verifyOfflineEntryReleaseCreated,prepareOfflineEntryReleaseActivation,verifyOfflineEntryReleaseActivation,prepareOfflineEntryCronTransition,verifyOfflineEntryCronTransition,observeOfflineEntryRecovery,prepareOfflineEntryRecoveryTransition,prepareOfflineEntryRecoveryRollback,verifyOfflineEntryRecoveryRollback,preparePublicOrdinaryRecovery,preparePublicOrdinaryUpdate,verifyPublicOrdinaryCreated,preparePublicOrdinaryActivation,verifyPublicOrdinaryActivation,sameNormalizedBindings:(a,b)=>eq(normalizeBindings(a),normalizeBindings(b)),apacVersionPins,apacBindingTransition,prepareApacVersionCandidate,prepareApacVersionCandidateFor,prepareExistingReleaseActivation,verifyExistingReleaseActivation,prepareExistingVersionDeployment,verifyExistingVersionDeployment,prepareInitialReleaseVersionCandidate,verifyInitialReleaseVersionCreated,verifyInitialReleaseReclosureObservation,verifyInitialReleaseFriendshipObservation,verifyInitialReleaseClosedRollbackObservation,initialReleaseClosedRecoveryInventory,initialReleaseClosedRecoveryWitness,verifyInitialReleaseClosedRecoveryWitness,verifyInitialReleaseClosedRecovery,verifyOrdinaryInventoryObservation,ordinaryRecoveryWitness,verifyOrdinaryRecoveryWitness,ordinaryRecoveryInventory,verifyOrdinaryRecovery,verifyOrdinaryPriorUnchanged,ordinaryBindingPlan,verifyOrdinaryPrior,prepareOrdinaryClosedUpload,verifyOrdinaryClosedReadback,prepareInitialReleaseClosedUpload,verifyInitialReleaseClosedReadback,prepareInitialReleaseClosedAssets,verifyOrdinaryInventoryTransition,prepareAssets,completionToken,prepareClosedUpload,verifyNewVersion,verifyBindings,verifyInventoryTransition,verifyPriorSecrets,priorSecrets};
