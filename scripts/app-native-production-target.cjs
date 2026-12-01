'use strict';
// Offline only. No I/O, credentials, deployment or production activation.
const spec=Object.freeze({
  "worker": "zenryoku-smash-app-prd",
  "subdomain": "zensuma",
  "origin": "https://zenryoku-smash-app-prd.zensuma.workers.dev",
  "database": "zenryoku-smash-app-native-production-d1",
  "marker": "ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1",
  "markerTable": "zs_app_business_production_guard",
  "environment": "app-native-business-production",
  "stageWorker": "zenryoku-smash-app-native-business-stage",
  "stageMarker": "ZS_APP_NATIVE_BUSINESS_STAGE_20261124",
  "stageTable": "zs_app_business_stage_guard"
});
function fail(code){throw new Error("PRODUCTION_PREPARATION_NO_GO_"+code)}

function exact(x,keys){return x!==null&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k))}

function validateProductionTarget(input){
 const keys=["revision","accountId","databaseId","origin","loginChannelId","messagingChannelId","fullLiffId","tallLiffId","receiptDeploymentId","receiptFolderId","protected"];
 if(!exact(input,keys))fail("FIELDS");
 const patterns={revision:/^[0-9a-f]{40}$/,accountId:/^[0-9a-f]{32}$/,databaseId:/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/,origin:/^https:\/\/zenryoku-smash-app-prd\.zensuma\.workers\.dev$/,loginChannelId:/^\d{5,20}$/,messagingChannelId:/^\d{5,20}$/,fullLiffId:/^\d{5,20}-[A-Za-z0-9]{6,40}$/,tallLiffId:/^\d{5,20}-[A-Za-z0-9]{6,40}$/,receiptDeploymentId:/^[A-Za-z0-9_-]{20,200}$/,receiptFolderId:/^[A-Za-z0-9_-]{10,200}$/};
 for(const [k,re] of Object.entries(patterns))if(typeof input[k]!=="string"||!re.test(input[k]))fail("FORMAT_"+k);
 if(input.loginChannelId===input.messagingChannelId||input.fullLiffId===input.tallLiffId||![input.fullLiffId,input.tallLiffId].every(id=>id.startsWith(input.loginChannelId+"-")))fail("LINE_BINDING");
 const categories={accountIds:["accountId"],databaseIds:["databaseId"],origins:["origin"],channelIds:["loginChannelId","messagingChannelId"],liffIds:["fullLiffId","tallLiffId"],receiptDeploymentIds:["receiptDeploymentId"],receiptFolderIds:["receiptFolderId"]};
 if(!exact(input.protected,Object.keys(categories)))fail("PROTECTED_INVENTORY");
 for(const [k,fields] of Object.entries(categories)){
  const a=input.protected[k];
  if(!Array.isArray(a)||a.length<1||a.length>100||a.some(v=>typeof v!=="string"||!v||v!==v.trim())||new Set(a).size!==a.length)fail("PROTECTED_"+k);
  for(const f of fields)if(a.some(v=>v.toLowerCase()===input[f].toLowerCase()))fail("REUSED_"+f);
 }
 if(!["2012602642","2012771887","2012782629"].every(id=>input.protected.channelIds.includes(id))||["2012602642","2012771887","2012782629"].some(id=>id===input.loginChannelId||id===input.messagingChannelId))fail("KNOWN_LINE");
 const {protected:inventory,...ids}=input;
 return Object.freeze({...ids,workerName:spec.worker,databaseName:spec.database,marker:spec.marker,markerTable:spec.markerTable,environment:spec.environment,callback:input.origin+"/d1-app/v1/auth/callback",fullEndpoint:input.origin+"/d1-app/liff/",tallEndpoint:input.origin+"/d1-app/liff/participants-tall.html",receiptUrl:"https://script.google.com/macros/s/"+input.receiptDeploymentId+"/exec",openingYen:0,initialAdminCount:1,copyExistingData:false,entryEnabled:false,cronEnabled:false,notificationSendEnabled:false,releaseAllowed:false});
}

function replaceExact(s,old,next,expected=1){if(typeof s!=="string"||s.split(old).length!==expected+1)fail("SOURCE_DRIFT");return s.split(old).join(next)}

function prepareProductionSources(input,sources){
 const target=validateProductionTarget(input);
 if(!exact(sources,["worker","auth","live","registration","marker"])||Object.values(sources).some(s=>typeof s!=="string"||s.length<20))fail("SOURCE_FIELDS");
 let worker=replaceExact(sources.worker,"const NAME='"+spec.stageWorker+"';","const PRODUCTION_ORIGIN="+JSON.stringify(target.origin)+";\nconst PRODUCTION_REVISION="+JSON.stringify(target.revision)+";");
 worker=replaceExact(worker,"const MARK='"+spec.stageMarker+"';","const MARK='"+spec.marker+"';");
 worker=replaceExact(worker,"!u.hostname.startsWith(NAME+'.')||","u.origin!==PRODUCTION_ORIGIN||env.ZS_APP_PRODUCTION_REVISION!==PRODUCTION_REVISION||",2);
 worker=replaceExact(worker,spec.stageTable,spec.markerTable,2);
 // No live production entry point exists in this preparation artifact. Retain
 // shared candidate behavior for offline review, but never expose it as fetch/Cron.
 const tail="export default {fetch:(req,env)=>handleBusinessStage(req,env),\n scheduled:async(controller,env)=>{await handleBusinessStageScheduled(controller,env);}};";
 worker=replaceExact(worker,tail,"export default {fetch:()=>reply(503,{ok:false,error:'production_not_approved'}),scheduled:()=>{throw Error('PRODUCTION_NOT_APPROVED');}};");
 // Production candidate must keep entry disabled even if a wrong flag is supplied.
 worker=replaceExact(worker,"if(entryReleasePaused(env,options)){","{");
 worker=replaceExact(worker,"if(!(req.method==='POST'&&u.pathname===P+'tournament-entry/lookup'&&!u.search))env=entryReleaseEnvironment(env);","env=entryReleaseEnvironment(env);");
 worker=replaceExact(worker,"export async function handleBusinessStage(","async function handleBusinessStage(");
 worker=replaceExact(worker,"export async function handleBusinessStageScheduled(","async function handleBusinessStageScheduled(");
 worker=replaceExact(worker,"if(entryReleasePaused(env,options))env=entryReleaseEnvironment(env);","env=entryReleaseEnvironment(env);");
 const start="export async function provisionApprovedStage(req,env,{clock=()=>new Date()}={}){",end="\nexport async function handleAppNativeBff(";
 const a=sources.auth.indexOf(start),b=sources.auth.indexOf(end,a);
 if(a<0||b<=a||sources.auth.split(start).length!==2||sources.auth.split(end).length!==2||!sources.auth.slice(a,b).includes("amountYen:1000"))fail("BOOTSTRAP_SOURCE_DRIFT");
 let auth=sources.auth.slice(0,a)+"export async function provisionApprovedStage(){return json(404,{ok:false,error:'not_found'});}\n"+sources.auth.slice(b);
 // Bind the candidate BFF to the same exact origin, revision and new LINE
 // login channel, not just the outer Worker. Initial setup remains opt-in.
 auth=replaceExact(auth,"function config(env,request){","function config(env,request){\n if(env?.APP_NATIVE_BFF_ORIGIN!=="+JSON.stringify(target.origin)+"||env.ZS_APP_PRODUCTION_REVISION!=="+JSON.stringify(target.revision)+"||env.LINE_LOGIN_CHANNEL_ID!=="+JSON.stringify(target.loginChannelId)+")deny(503,'unavailable');");
 const setupAnchor="  if([P+'setup/status',P+'setup/admin',P+'setup/opening',P+'setup/lookup'].includes(path)){";
 auth=replaceExact(auth,setupAnchor,setupAnchor+"\n   const setupWrite=path===P+'setup/admin'||path===P+'setup/opening';\n   if(!['active','recovery'].includes(env.ZS_APP_PRODUCTION_SETUP_MODE)||setupWrite&&env.ZS_APP_PRODUCTION_SETUP_MODE!=='active')deny(404,'not_found');");
 auth=replaceExact(auth,"if(s.source==='liff')deny(403,'forbidden'); // no LIFF bootstrap or OIDC impersonation","if(s.source!=='oidc'||!eq(await digest(s.sub),env.PHASE39_BOOTSTRAP_SUB_SHA256))deny(403,'forbidden'); // production initial subject only");
 auth=replaceExact(auth,"   const result=await writeSetup({...args,body,action:path.endsWith('/admin')?'admin':'opening'});","   if(path===P+'setup/opening'&&body?.amountYen!==0)deny(400,'invalid_input');\n   const result=await writeSetup({...args,body,action:path.endsWith('/admin')?'admin':'opening'});");
 const old="!location.hostname.startsWith('"+spec.stageWorker+".')||!location.hostname.endsWith('.workers.dev')";
 const replacement="location.origin!=="+JSON.stringify(target.origin);
 const live=replaceExact(sources.live,old,replacement),registration=replaceExact(sources.registration,old,replacement);
 const marker=prepareProductionMarker(sources.marker);
 if([worker,live,registration,marker].some(s=>s.includes(spec.stageWorker)||s.includes(spec.stageMarker)||s.includes(spec.stageTable))||auth.includes("STAGE-PROVISION-OPENING-V1"))fail("STAGE_RESIDUE");
 return Object.freeze({worker,auth,live,registration,marker,target});
}
// Ordered, empty database rehearsal only. Reuse the real schema files; no
// fixture, historical business data, or optional tournament-entry schema.
const productionBaseSchemas=Object.freeze([
  "d1-staging/migrations/0002_business_skeleton.sql",
  "d1-staging/phase38/app-native-candidate.sql",
  "d1-staging/phase39/initialization-guards-candidate.sql",
  "d1-staging/app-native/schedule-confirm-guards-candidate.sql",
  "d1-staging/app-native/schedule-auto-guards-candidate.sql",
  "d1-staging/app-native/auth-schema-candidate.sql"
]);
const productionAdditionalSchemas=Object.freeze([
  "d1-staging/app-native/liff-auth-schema-candidate.sql",
  "d1-staging/app-native/schedule-delete-guards-candidate.sql",
  "d1-staging/app-native/member-guards-candidate.sql",
  "d1-staging/app-native/receipt-guards-candidate.sql",
  "d1-staging/app-native/long-session-candidate.sql",
  "d1-staging/app-native/developer-candidate.sql",
  "d1-staging/app-native/developer-pin-candidate.sql",
  "d1-staging/app-native/developer-master-candidate.sql",
  "d1-staging/app-native/notification-candidate.sql",
  "d1-staging/app-native/my-smash-candidate.sql",
  "d1-staging/app-native/my-smash-publication-candidate.sql",
  "d1-staging/app-native/my-smash-store-candidate.sql",
  "d1-staging/app-native/my-smash-image-candidate.sql",
  "d1-staging/app-native/my-smash-marks-candidate.sql",
  "d1-staging/app-native/my-smash-managed-card-candidate.sql",
  "d1-staging/app-native/my-smash-sample-candidate.sql",
  "d1-staging/app-native/receipt-trash-guards-candidate.sql"
]);
function prepareProductionMarker(sql){return replaceExact(replaceExact(sql,spec.stageTable,spec.markerTable,2),spec.stageMarker,spec.marker,2)}
function productionSchemaParts(marker,readSource){
 if(marker!==prepareProductionMarker(readSource("d1-staging/app-native/business-stage-marker.sql")))fail("MARKER_SOURCE");
 const read=p=>{const sql=readSource(p);if(typeof sql!=="string"||!sql.trim()||sql.includes(spec.stageMarker))fail("SCHEMA_SOURCE");return sql;};
 return Object.freeze([...productionBaseSchemas.map(read),marker,...productionAdditionalSchemas.map(read)]);
}
function prepareProductionSchema(input,sources,readSource){const c=prepareProductionSources(input,sources);return productionSchemaParts(c.marker,readSource)}
module.exports={spec,validateProductionTarget,prepareProductionSources,prepareProductionSchema,prepareProductionMarker,productionSchemaParts,productionBaseSchemas,productionAdditionalSchemas};
