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
 // One fixed normal-runtime identity for the Worker, BFF, receipt and access observation.
 // Initial setup uses its independent existing generator and never receives this mode.
 const runtimeIdentity=replace(read(base+'runtime-identity.mjs'),'const NORMAL_TARGET=null;','const NORMAL_TARGET=Object.freeze('+JSON.stringify({origin:target.origin,revision:target.revision,loginChannelId:target.loginChannelId,fullLiffId:target.fullLiffId,messagingChannelId:target.messagingChannelId})+');');
 // The shared outer runtime keeps initialization disabled in production.
 // The retired setup implementation is also removed from auth independently.
 auth=cut(auth,"  if([P+'setup/status',P+'setup/admin',P+'setup/opening',P+'setup/lookup'].includes(path)){","  if([P+'schedule/delete-preview',","  if(path.startsWith(P+'setup/'))deny(404,'not_found');\n");
 auth=cut(auth," if(url.pathname==='/d1-app/setup/'){"," if(url.pathname!=='/d1-app/')"," if(url.pathname==='/d1-app/setup/')return json(404,{ok:false,error:'not_found'});\n");
 auth=replace(auth,"...(env.ZS_APP_STAGE_AUTH_ONLY==='true'&&m==null?{bootstrapFingerprint:await digest(s.sub)}:{}),","...");
 // Remove the two stage setup-only response fields as a unit, without
 // changing session binding, membership, or CSRF fields.
 auth=replace(auth,"...\n    ...(env.ZS_APP_STAGE_SETUP_ONLY==='true'&&env.ZS_APP_STAGE_AUTOMATED_PROVISION!=='true'&&setupEnabled(env)?{setupAvailable:(m?.active===1&&m?.is_admin===1)||(m==null&&eq(await digest(s.sub),env.PHASE39_BOOTSTRAP_SUB_SHA256))}:{})","...{}");
 // The BFF and last-access checks now use the same build identity. Keep the source export for existing offline callers.
 const lastAccess=read(base+'member-last-access.mjs');
 // Keep the existing OIDC callback flow, but remove bootstrap UI from its
 // landing page. Both direct setup paths are denied above.
 const start='<section id="bootstrapIdentity" hidden>',end='<a id="scheduleLink"';
 auth=cut(auth,start,end,'');
 auth=replace(auth,'document.getElementById("setupLink").hidden=j.data.setupAvailable!==true;','');
 const bootIf='if(/^[a-f0-9]{64}$/.test(j.data.bootstrapFingerprint||"")){document.getElementById("fingerprint").value=j.data.bootstrapFingerprint;document.getElementById("bootstrapIdentity").hidden=false;}';
 auth=replace(auth,bootIf,'');
 auth=cut(auth,'document.getElementById("copyFingerprint").addEventListener','logout.addEventListener','');
 if(!worker.includes("fetch:()=>reply(503")||!worker.includes("scheduled:()=>{throw Error('PRODUCTION_NOT_APPROVED')")||auth.includes('id="bootstrapIdentity"')||auth.includes('bootstrapFingerprint:'))fail('CLOSED_CANDIDATE');
 // All common modules importing the original path must use the SAME generated
 // production module instance as the Worker and BFF. No stage source rewrite.
 const messagingAlias="export * from './production-line-messaging.generated.mjs';\n";
 return Object.freeze({...g,worker,auth,lastAccess,runtimeIdentity,messagingAlias,releaseAllowed:false,deploymentAllowed:false});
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
// Offline only: reuse exactly the existing friendship schema; never import the
// tournament entry business tables, seeds or migration runner for initial release.
function prepareInitialFriendshipSchema(){
 const {expectedEntrySchema}=require('./tournament-entry-deployment-witness.cjs');
 const table='app_entry_friendship';
 const names=[table,table+'_identity_change',table+'_withdraw'];
 const select=version=>expectedEntrySchema(version).filter(x=>names.includes(x[1]));
 const objects=select('current');
 if(objects.length!==3||JSON.stringify(objects)!==JSON.stringify(select('legacy'))||
    objects.some(x=>x[2]!== (x[0]==='table'?table:'members')||x[0]!== (x[1]===table?'table':'trigger'))||
    new Set(objects.map(x=>x[1])).size!==3)fail('FRIENDSHIP_SCHEMA_DRIFT');
 return {objects,sql:objects.map(x=>x[3]+';'),deploymentAllowed:false};
}
module.exports={prepareNormalSources,prepareNormalAssets,convertNormalAssets,prepareInitialFriendshipSchema,paths,base};
