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
module.exports={packageSources,prepareInitializationPackage,closedPackage,verifyQuota,nextDeploymentAction};
