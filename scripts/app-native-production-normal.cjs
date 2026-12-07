'use strict';
// GEN129: offline normal-business candidate. Existing verified stage modules
// are reused. This generator has NO deploy method or live default entry.
const {prepareProductionSources,spec}=require('./app-native-production-target.cjs');
const fail=c=>{throw Error('PRODUCTION_NORMAL_NO_GO_'+c)};
function replace(s,a,b){if(typeof s!=='string'||s.split(a).length!==2)fail('SOURCE_DRIFT');return s.replace(a,b)}
function cut(s,a,b,replacement){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);if(i<0||j<=i||s.split(a).length!==2||s.split(b).length!==2)fail('SOURCE_DRIFT');return s.slice(0,i)+replacement+s.slice(j)}
const paths={worker:'business-stage-worker.mjs',auth:'auth-bff.mjs',live:'d1-live-transport.js',registration:'d1-registration-transport.js',marker:'business-stage-marker.sql',tabs:'rich-menu-tabs.mjs',messaging:'line-messaging.mjs'};
const base='d1-staging/app-native/';
function prepareNormalSources(input,read){
 const src=Object.fromEntries(Object.entries(paths).map(([k,p])=>[k,read(base+p)]));
 const g=prepareProductionSources(input,src),target=g.target;
 let worker=g.worker,auth=g.auth;
 worker=replace(worker,'async function handleBusinessStage(req,env,options={}){','export async function handleProductionBusiness(req,env,options={}){');
 // Select the shared runtime at build time; retain all separate outer target and closed-entry fences.
 worker=replace(worker,'const PRODUCTION_NORMAL_RUNTIME=false;','const PRODUCTION_NORMAL_RUNTIME=true;');
 // The shared outer runtime keeps initialization disabled in production.
 // The retired setup implementation is also removed from auth independently.
 auth=cut(auth,"  if([P+'setup/status',P+'setup/admin',P+'setup/opening',P+'setup/lookup'].includes(path)){","  if([P+'schedule/delete-preview',","  if(path.startsWith(P+'setup/'))deny(404,'not_found');\n");
 auth=cut(auth," if(url.pathname==='/d1-app/setup/'){"," if(url.pathname!=='/d1-app/')"," if(url.pathname==='/d1-app/setup/')return json(404,{ok:false,error:'not_found'});\n");
 auth=replace(auth,"...(env.ZS_APP_STAGE_AUTH_ONLY==='true'&&m==null?{bootstrapFingerprint:await digest(s.sub)}:{}),","...");
 // Remove the two stage setup-only response fields as a unit, without
 // changing session binding, membership, or CSRF fields.
 auth=replace(auth,"...\n    ...(env.ZS_APP_STAGE_SETUP_ONLY==='true'&&env.ZS_APP_STAGE_AUTOMATED_PROVISION!=='true'&&setupEnabled(env)?{setupAvailable:(m?.active===1&&m?.is_admin===1)||(m==null&&eq(await digest(s.sub),env.PHASE39_BOOTSTRAP_SUB_SHA256))}:{})","...{}");
 // Keep the BFF's independent developer authority requirement as well as the outer runtime gate.
 auth=replace(auth,"if(developerEnabled(env)&&(env.APP_NATIVE_MEMBER_ENABLED!=='true'||env.APP_NATIVE_LIFF_ENABLED!=='true'||env.ZS_APP_STAGE_MESSAGING_ENABLED!=='true'))","if(!developerEnabled(env)||env.APP_NATIVE_MEMBER_ENABLED!=='true'||env.APP_NATIVE_LIFF_ENABLED!=='true'||env.APP_NATIVE_DEVELOPER_PIN_ENABLED!=='true'||env.APP_NATIVE_DEVELOPER_MASTER_ENABLED!=='true')");
 // Access observation keeps the existing session-fenced, throttled write.
 // LINE events remain unavailable until the separately approved cutover.
 const lastAccessSource=read(base+'member-last-access.mjs');
 const oldGate=lastAccessSource.split('\n').find(l=>l.startsWith('const stageGate='));
 const oldLineGate=lastAccessSource.split('\n').find(l=>l.startsWith('export const lineLastAccessEnabled='));
 if(!oldGate||!oldLineGate)fail('SOURCE_DRIFT');
 const lastAccess=replace(replace(lastAccessSource,oldGate,"const stageGate=env=>env?.APP_NATIVE_LAST_ACCESS_ENABLED==='true'&&env.APP_NATIVE_BFF_ENABLED==='true'&&env.APP_NATIVE_DEVELOPER_ENABLED==='true'&&env.LINE_LOGIN_CHANNEL_ID==="+JSON.stringify(target.loginChannelId)+"&&env.APP_NATIVE_BFF_ORIGIN==="+JSON.stringify(target.origin)+"&&env.ZS_APP_PRODUCTION_REVISION==="+JSON.stringify(target.revision)+";"),oldLineGate,"export const lineLastAccessEnabled=()=>false;");
 // Use the exact production origin/login scope for the previously stage-only
 // optional receipt recovery. Actual GAS configuration remains separately pinned.
 const stageReceipt=src.auth.split('\n').find(l=>l.startsWith('const receiptRecoveryStage='));
 if(!stageReceipt)fail('SOURCE_DRIFT');
 auth=replace(auth,stageReceipt,"const receiptRecoveryStage=(env,c)=>env.ZS_APP_STAGE_RECEIPT_ENABLED==='true'&&c.clientId==="+JSON.stringify(target.loginChannelId)+"&&c.origin==="+JSON.stringify(target.origin)+";");
 // Keep the existing OIDC callback flow, but remove bootstrap UI from its
 // landing page. Both direct setup paths are denied above.
 const start='<section id="bootstrapIdentity" hidden>',end='<a id="scheduleLink"';
 auth=cut(auth,start,end,'');
 auth=replace(auth,'document.getElementById("setupLink").hidden=j.data.setupAvailable!==true;','');
 const bootIf='if(/^[a-f0-9]{64}$/.test(j.data.bootstrapFingerprint||"")){document.getElementById("fingerprint").value=j.data.bootstrapFingerprint;document.getElementById("bootstrapIdentity").hidden=false;}';
 auth=replace(auth,bootIf,'');
 auth=cut(auth,'document.getElementById("copyFingerprint").addEventListener','logout.addEventListener','');
 if(!worker.includes("fetch:()=>reply(503")||!worker.includes("scheduled:()=>{throw Error('PRODUCTION_NOT_APPROVED')")||auth.includes('id="bootstrapIdentity"')||auth.includes('bootstrapFingerprint:'))fail('CLOSED_CANDIDATE');
 return Object.freeze({...g,worker,auth,lastAccess,releaseAllowed:false,deploymentAllowed:false});
}
function convertNormalAssets(g,assets){
 const out={...assets};
 for(const [key,source] of [['d1-live-transport.js','live'],['d1-registration-transport.js','registration']]){
  // legacyAssets adds the access signal and entry transport to these files.
  // Preserve those transformations; replace only the exact origin guard.
  const old="!location.hostname.startsWith('"+spec.stageWorker+".')||!location.hostname.endsWith('.workers.dev')";
  const next="location.origin!=="+JSON.stringify(g.target.origin);
  if(!g[source].includes(next)||g[source].includes(old))fail('SOURCE_DRIFT');
  out[key]=replace(out[key],old,next);
 }
 return out;
}
function prepareNormalAssets(input,read,assets){return convertNormalAssets(prepareNormalSources(input,read),assets)}
module.exports={prepareNormalSources,prepareNormalAssets,convertNormalAssets,paths,base};
