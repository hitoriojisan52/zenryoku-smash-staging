'use strict';
// GEN129 offline deployment contract. No network client or CLI entrypoint.
// The future one-shot executor must bind every call to the verified closed
// target and owner permit, then use this exact request/readback contract.
const crypto=require('node:crypto'),path=require('node:path');
const {spec}=require('./app-native-production-target.cjs');
const {publicBindingPlan,bindingPlan,pdfPlan,pdfConfig,assetBinding,expectedRetained,closedFlag,moduleName}=require('./app-native-production-normal-package.cjs');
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
function verifyPack(pack){
 if(pack?.main!==moduleName||!plainObject(pack.modules)||Object.keys(pack.modules).length!==1||typeof pack.modules[moduleName]!=='string'||Buffer.byteLength(pack.modules[moduleName])!==pack.bytes||pack.bytes<1||pack.bytes>64*1024*1024||hash(pack.modules[moduleName])!==pack.digest||pack.releaseAllowed!==false||pack.deploymentAllowed!==false||!eq(pack.pdf?.config,pdfConfig)||pack.pdf?.uploadAllowed!==false||!plainObject(pack.pdf.manifest)||pack.pdf.count!==Object.keys(pack.pdf.manifest).length||pack.pdf.count<100||pack.pdf.count>1000||hash(JSON.stringify(Object.entries(pack.pdf.manifest).sort()))!==pack.pdf.digest)fail('PACKAGE');
 return true;
}
// Provider gets only the path/hash/size manifest; MIME is checked locally and
// supplied on each file part, not included in the session request.
function prepareAssets(pack,assets){
 verifyPack(pack);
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
function verifyVersionAtNumber({upload,pack,version,id,bindings,secrets,notBefore,now}={},expectedNumber,ordinary=false){
 verifyPack(pack);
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
// Ordinary updates require positive completeness evidence for BOTH lists.
// The historical #4→#5 contract deliberately retains its existing pins.
// Cloudflare documents optional result_info on the deployment list; an
// omitted envelope is not proof of completeness.
function ordinaryPage(b,n){
 const i=b?.result_info;
 if(!plainObject(i)||i.page!==1||i.count!==n||i.total_count!==n||i.total_pages!==1||i.per_page!==undefined&&(!Number.isSafeInteger(i.per_page)||i.per_page<n||i.per_page>100))fail('ORDINARY_INVENTORY_INCOMPLETE');
}
function verifyOrdinaryInventoryTransition({beforeVersions,beforeDeployments,afterVersions,afterDeployments,priorId,newId,notBefore,now}={}){
 const n=beforeVersions?.result?.length,d=beforeDeployments?.result?.deployments?.length;
 // A partial page or retention rollover is not evidence of an exact transition.
 if(!Number.isSafeInteger(n)||n<1||n>=100||!Number.isSafeInteger(d)||d<1||d>=100||
    !uuid(priorId)||!uuid(newId)||priorId===newId||!Number.isFinite(notBefore)||!Number.isFinite(now)||notBefore>now)fail('ORDINARY_SCOPE');
 for(const b of [beforeVersions,afterVersions,beforeDeployments,afterDeployments]){
  if(b?.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))fail('ORDINARY_RESPONSE');
 }
 ordinaryPage(beforeVersions,n);ordinaryPage(afterVersions,n+1);ordinaryPage(beforeDeployments,d);ordinaryPage(afterDeployments,d+1);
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
const ordinaryUploads=new WeakMap();
function verifyOrdinaryPrior({versions,deployments,priorId,priorRevision,now}={}){
 const n=versions?.result?.length,d=deployments?.result?.deployments?.length;
 if(!Number.isSafeInteger(n)||n<1||n>=100||!Number.isSafeInteger(d)||d<1||d>=100||!uuid(priorId)||typeof priorRevision!=='string'||!/^[a-f0-9]{40}$/.test(priorRevision)||!Number.isFinite(now))fail('ORDINARY_SCOPE');
 for(const b of [versions,deployments])if(b?.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))fail('ORDINARY_RESPONSE');
 ordinaryPage(versions,n);ordinaryPage(deployments,d);
 const v=inventory(versions,n);
 if(v.some(x=>x.number<1))fail('ORDINARY_VERSION_HISTORY');
 const latest=v.reduce((a,b)=>a.number>b.number?a:b);
 const ids=deployments.result.deployments.map(x=>x?.versions?.[0]?.version_id);
 if(latest.id!==priorId||!Number.isSafeInteger(latest.number+1)||ids[0]!==priorId||ids.some(id=>!uuid(id)||!v.some(x=>x.id===id)))fail('ORDINARY_ACTIVE_VERSION');
 const ds=deployList(deployments,ids);
 if(ds.some((x,i)=>Date.parse(x.created_on)>now||i>0&&Date.parse(x.created_on)>Date.parse(ds[i-1].created_on)))fail('ORDINARY_DEPLOYMENT_HISTORY');
 const proof=Object.freeze({priorId,priorNumber:latest.number,priorRevision,remoteAuthorized:false});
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
function prepareOrdinaryClosedUpload({input,pack,prior,priorBindings,priorSecretList,assetJwt,lastAccessSchemaVerified}={}){
 verifyPack(pack);
 if(!jwt(assetJwt))fail('ORDINARY_UPLOAD_SCOPE');
 const {plain,allSecrets,expected}=ordinaryBindingPlan({input,prior,priorBindings,priorSecretList,lastAccessSchemaVerified});
 const bindings=plain.concat(allSecrets.map(name=>({name,type:'inherit',old_name:name})));
 if(bindings.some(b=>b.type==='secret_text')||bindings.filter(b=>b.name===closedFlag&&b.type==='plain_text'&&b.text==='false').length!==1||new Set(bindings.map(b=>b.name)).size!==bindings.length)fail('ORDINARY_UPLOAD_SCOPE');
 const tag='zs-normal-closed-'+hash(pack.digest+'\n'+pack.pdf.digest).slice(0,40);
 const metadata={main_module:pack.main,compatibility_date:'2026-11-24',compatibility_flags:[],observability:{enabled:false},logpush:false,cache_options:{enabled:false},bindings,assets:{jwt:assetJwt,config:pdfConfig},annotations:{'workers/tag':tag}};
 const form=new FormData();form.append('metadata',new Blob([JSON.stringify(metadata)],{type:'application/json'}),'metadata.json');
 form.append(pack.main,new Blob([pack.modules[pack.main]],{type:'application/javascript+module'}),pack.main);
 const upload=Object.freeze({path:'workers/scripts/'+spec.worker+'?bindings_inherit=strict',form,expected:Object.freeze(expected.map(b=>Object.freeze(b))),tag,priorVersionId:prior.priorId,packageDigest:pack.digest,assetDigest:pack.pdf.digest,publicationAllowed:false,deploymentAllowed:false});
 ordinaryUploads.set(upload,prior);
 return upload;
}
function verifyOrdinaryClosedReadback({upload,pack,version,id,bindings,secrets,afterVersions,afterDeployments,notBefore,now}={}){
 const prior=ordinaryUploads.get(upload),p=ordinaryPriorProofs.get(prior);
 if(!p||!Number.isFinite(notBefore)||notBefore<p.observedAt||!Number.isFinite(now)||now<notBefore)fail('ORDINARY_READBACK_SCOPE');
 const transition=verifyOrdinaryInventoryTransition({beforeVersions:p.versions,beforeDeployments:p.deployments,afterVersions,afterDeployments,priorId:prior.priorId,newId:id,notBefore,now});
 if(transition.priorNumber!==prior.priorNumber)fail('ORDINARY_READBACK_SCOPE');
 verifyVersionAtNumber({upload,pack,version,id,bindings,secrets,notBefore,now},transition.newNumber,true);
 return transition;
}
module.exports={verifyOrdinaryPriorUnchanged,ordinaryBindingPlan,verifyOrdinaryPrior,prepareOrdinaryClosedUpload,verifyOrdinaryClosedReadback,verifyOrdinaryInventoryTransition,prepareAssets,completionToken,prepareClosedUpload,verifyNewVersion,verifyBindings,verifyInventoryTransition,verifyPriorSecrets,priorSecrets};
