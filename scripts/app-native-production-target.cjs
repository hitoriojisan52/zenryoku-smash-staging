'use strict';
// Offline only. No I/O, credentials, deployment or production activation.
const spec=Object.freeze({
  "worker": "zenryoku-smash-app-native-production",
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
 const patterns={revision:/^[0-9a-f]{40}$/,accountId:/^[0-9a-f]{32}$/,databaseId:/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/,origin:/^https:\/\/zenryoku-smash-app-native-production\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.workers\.dev$/,loginChannelId:/^\d{5,20}$/,messagingChannelId:/^\d{5,20}$/,fullLiffId:/^\d{5,20}-[A-Za-z0-9]{6,40}$/,tallLiffId:/^\d{5,20}-[A-Za-z0-9]{6,40}$/,receiptDeploymentId:/^[A-Za-z0-9_-]{20,200}$/,receiptFolderId:/^[A-Za-z0-9_-]{10,200}$/};
 for(const [k,re] of Object.entries(patterns))if(typeof input[k]!=="string"||!re.test(input[k]))fail("FORMAT_"+k);
 if(input.loginChannelId===input.messagingChannelId||input.fullLiffId===input.tallLiffId||![input.fullLiffId,input.tallLiffId].every(id=>id.startsWith(input.loginChannelId+"-")))fail("LINE_BINDING");
 const categories={accountIds:["accountId"],databaseIds:["databaseId"],origins:["origin"],channelIds:["loginChannelId","messagingChannelId"],liffIds:["fullLiffId","tallLiffId"],receiptDeploymentIds:["receiptDeploymentId"],receiptFolderIds:["receiptFolderId"]};
 if(!exact(input.protected,Object.keys(categories)))fail("PROTECTED_INVENTORY");
 for(const [k,fields] of Object.entries(categories)){
  const a=input.protected[k];
  if(!Array.isArray(a)||a.length<1||a.length>100||a.some(v=>typeof v!=="string"||!v||v!==v.trim())||new Set(a).size!==a.length)fail("PROTECTED_"+k);
  for(const f of fields)if(a.some(v=>v.toLowerCase()===input[f].toLowerCase()))fail("REUSED_"+f);
 }
 if(!["2012602642","2012771887"].every(id=>input.protected.channelIds.includes(id))||["2012602642","2012771887"].some(id=>id===input.loginChannelId||id===input.messagingChannelId))fail("KNOWN_LINE");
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
 const auth=sources.auth.slice(0,a)+"export async function provisionApprovedStage(){return json(404,{ok:false,error:'not_found'});}\n"+sources.auth.slice(b);
 const old="!location.hostname.startsWith('"+spec.stageWorker+".')||!location.hostname.endsWith('.workers.dev')";
 const replacement="location.origin!=="+JSON.stringify(target.origin);
 const live=replaceExact(sources.live,old,replacement),registration=replaceExact(sources.registration,old,replacement);
 const marker=replaceExact(replaceExact(sources.marker,spec.stageTable,spec.markerTable,2),spec.stageMarker,spec.marker,2);
 if([worker,live,registration,marker].some(s=>s.includes(spec.stageWorker)||s.includes(spec.stageMarker)||s.includes(spec.stageTable))||auth.includes("STAGE-PROVISION-OPENING-V1"))fail("STAGE_RESIDUE");
 return Object.freeze({worker,auth,live,registration,marker,target});
}
module.exports={spec,validateProductionTarget,prepareProductionSources};
