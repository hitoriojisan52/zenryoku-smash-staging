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
 worker=replace(worker,"env.APP_NATIVE_BFF_ENABLED!=='true'||env.APP_NATIVE_BUSINESS_ENABLED!=='false'||\n     env.ZS_APP_NATIVE_SYNTHETIC_ONLY","env.APP_NATIVE_BFF_ENABLED!=='true'||env.APP_NATIVE_BUSINESS_ENABLED!=='true'||\n     env.ZS_APP_NATIVE_SYNTHETIC_ONLY");
 worker=replace(worker,"env.APP_NATIVE_DB||env.ZS_APP_STAGE_AUTH_ONLY!=='true')","env.APP_NATIVE_DB||env.ZS_APP_STAGE_AUTH_ONLY!==undefined||env.ZS_APP_STAGE_SETUP_ONLY!==undefined||env.ZS_APP_STAGE_AUTOMATED_PROVISION!==undefined||env.APP_NATIVE_SETUP_ENABLED!=='false'||env.ZS_APP_PRODUCTION_INITIALIZATION_ENABLED!==undefined||env.ZS_APP_PRODUCTION_SETUP_MODE!==undefined||env.ZS_APP_PROD_INIT_FROM!==undefined||env.ZS_APP_PROD_INIT_UNTIL!==undefined)");
 worker=replace(worker,"  const marker=await env.APP_NATIVE_BFF_DB.prepare(","  // Reject initialization, messaging, and every automatic/external-send flag before any DB access. The retained bootstrap secrets are inert.\n  if(Object.keys(env).some(k=>/^(?:ZS_APP_STAGE_CRON_ENABLED|ZS_APP_PRODUCTION_(?:MESSAGING|MENU)_ENABLED|ZS_APP_STAGE_MESSAGING_ENABLED|APP_NATIVE_NOTIFICATION_.*SEND_ENABLED|APP_NATIVE_TOURNAMENT_ENTRY.*ENABLED)$/.test(k)&&env[k]!==undefined&&env[k]!=='false'))return reply(503,{ok:false,error:'production_not_approved'});\n  if(u.pathname==='/d1-app/setup/'||u.pathname.startsWith(P+'setup/')||u.pathname===LINE_WEBHOOK_PATH)return reply(404,{ok:false,error:'not_found'});\n  const marker=await env.APP_NATIVE_BFF_DB.prepare(");
 worker=cut(worker,"  const setupOnly=env.ZS_APP_STAGE_SETUP_ONLY==='true';","  const devEnabled=","  const setupOnly=false;\n  const ready=await env.APP_NATIVE_BFF_DB.prepare(\"SELECT generation FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2\").first();\n  if(ready?.generation!==2)return reply(503,{ok:false,error:'unavailable'});\n  const scheduleOnly=true;\n");
 worker=replace(worker,"service:scheduleOnly?'business-stage-schedule':setupOnly?'business-stage-setup-only':'business-stage-auth-only',d1:true,businessEnabled:false","service:'production-normal-candidate',d1:true,businessEnabled:true");
 worker=replace(worker,"req,setupOnly?{...env,ZS_APP_STAGE_AUTH_ONLY:'false',ZS_APP_STAGE_AUTOMATED_PROVISION:'true',","req,{...env,ZS_APP_STAGE_AUTH_ONLY:'false',");
 worker=replace(worker,"}:{})}:env,options);","}:{})},options);");
 // The existing stage flags on internal requests are compatibility names;
 // no setup secret or setup mode is injected. The original retired setup
 // implementation is removed from auth, independently of outer routing.
 auth=cut(auth,"  if([P+'setup/status',P+'setup/admin',P+'setup/opening',P+'setup/lookup'].includes(path)){","  if([P+'schedule/delete-preview',","  if(path.startsWith(P+'setup/'))deny(404,'not_found');\n");
 auth=cut(auth," if(url.pathname==='/d1-app/setup/'){"," if(url.pathname!=='/d1-app/')"," if(url.pathname==='/d1-app/setup/')return json(404,{ok:false,error:'not_found'});\n");
 auth=replace(auth,"...(env.ZS_APP_STAGE_AUTH_ONLY==='true'&&m==null?{bootstrapFingerprint:await digest(s.sub)}:{}),","...");
 // Remove the two stage setup-only response fields as a unit, without
 // changing session binding, membership, or CSRF fields.
 auth=replace(auth,"...\n    ...(env.ZS_APP_STAGE_SETUP_ONLY==='true'&&env.ZS_APP_STAGE_AUTOMATED_PROVISION!=='true'&&setupEnabled(env)?{setupAvailable:(m?.active===1&&m?.is_admin===1)||(m==null&&eq(await digest(s.sub),env.PHASE39_BOOTSTRAP_SUB_SHA256))}:{})","...{}");
 // Production's verified DB-backed developer authority is independent of
 // the still-disabled LINE messaging cutover. Require the final authority
 // mode (including master/PIN) rather than falling back to admin-only checks.
 worker=replace(worker,"  if(env.APP_NATIVE_DEVELOPER_ENABLED!==undefined&&(!devEnabled||!longEnabled||!scheduleOnly||!messagingReady(env)))","  if(!devEnabled||!pinEnabled||!masterEnabled||!longEnabled||!scheduleOnly)");
 auth=replace(auth,"if(developerEnabled(env)&&(env.APP_NATIVE_MEMBER_ENABLED!=='true'||env.APP_NATIVE_LIFF_ENABLED!=='true'||env.ZS_APP_STAGE_MESSAGING_ENABLED!=='true'))","if(!developerEnabled(env)||env.APP_NATIVE_MEMBER_ENABLED!=='true'||env.APP_NATIVE_LIFF_ENABLED!=='true'||env.APP_NATIVE_DEVELOPER_PIN_ENABLED!=='true'||env.APP_NATIVE_DEVELOPER_MASTER_ENABLED!=='true')");
 // Access observation keeps the existing session-fenced, throttled write.
 // LINE events remain unavailable until the separately approved cutover.
 const lastAccessSource=read(base+'member-last-access.mjs');
 const oldGate=lastAccessSource.split('\n').find(l=>l.startsWith('const stageGate='));
 const oldLineGate=lastAccessSource.split('\n').find(l=>l.startsWith('export const lineLastAccessEnabled='));
 if(!oldGate||!oldLineGate)fail('SOURCE_DRIFT');
 const lastAccess=replace(replace(lastAccessSource,oldGate,"const stageGate=env=>env?.APP_NATIVE_LAST_ACCESS_ENABLED==='true'&&env.APP_NATIVE_BFF_ENABLED==='true'&&env.APP_NATIVE_DEVELOPER_ENABLED==='true'&&env.LINE_LOGIN_CHANNEL_ID==="+JSON.stringify(target.loginChannelId)+"&&env.APP_NATIVE_BFF_ORIGIN==="+JSON.stringify(target.origin)+"&&env.ZS_APP_PRODUCTION_REVISION==="+JSON.stringify(target.revision)+";"),oldLineGate,"export const lineLastAccessEnabled=()=>false;");
 worker=replace(worker,"scheduleOnly&&lineLastAccessEnabled(env)&&","scheduleOnly&&devEnabled&&env.APP_NATIVE_LAST_ACCESS_ENABLED==='true'&&");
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
