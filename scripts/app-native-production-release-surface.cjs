'use strict';
// Fixed V9 configuration transition. Not an authorization or executable CLI.
// No credential lookup, network client, Workflow trigger or deployment here.
// The existing production authorization/transport must be wired separately.
const {spec}=require('./app-native-production-target.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {versionHash,targetHash}=require('./app-native-production-version-reset.cjs');
const {deploymentCommitment}=require('./app-native-production-initialization-package.cjs');
const {complete}=require('./app-native-production-upload-diagnostic.cjs');
const {verifyDatabases}=require('./app-native-production-apac-migration.cjs');
const {sameNormalizedBindings}=require('./app-native-production-normal-deployment.cjs');
const pins=Object.freeze({
 worker:spec.worker,
 appRevision:'fdded946e2b460e18ccfc5411cbea626c7a66460',
 sourceDb:'f53689ca-9164-4255-9164-6be17cd031e2',
 database:'8c1b5f39-966a-441b-87ba-e57d07ab44a7',
 version:9,versionCount:8,deploymentCount:7,
 versionHash:'9f6aa257dc7c8368d4e0b80124290fefccb01e329495653c43c324d82015f9f9',
 deploymentHash:'a145992666d25178df0f15a77786ffb4b31a0743890d7e0dd8b3fda90406e27f'
});
const cron=Object.freeze(['0 15 * * *','0-9 3 * * *']);
const requiredFlags=Object.freeze([
 'ZS_APP_PRODUCTION_RELEASE_ENABLED','ZS_APP_PRODUCTION_CRON_ENABLED',
 'ZS_APP_PRODUCTION_MESSAGING_ENABLED','ZS_APP_PRODUCTION_MENU_ENABLED',
 'APP_NATIVE_NOTIFICATION_ENABLED','APP_NATIVE_NOTIFICATION_FOLLOW_SEND_ENABLED',
 'APP_NATIVE_NOTIFICATION_APPLICATION_SEND_ENABLED','APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED'
]);
const fail=c=>{throw Error('PROD_RELEASE_SURFACE_'+c)};
const need=(v,c)=>{if(!v)fail(c)};
const empty=x=>Array.isArray(x)&&x.length===0;
const sameCron=(a,b)=>Array.isArray(a)&&a.length===b.length&&a.every(x=>typeof x==='string')&&new Set(a).size===a.length&&[...a].sort().join('\n')===[...b].sort().join('\n');
function assertSurface(s,{publicEnabled,cronEnabled}){
 need(s&&s.worker===pins.worker&&s.appRevision===pins.appRevision&&s.database===pins.database&&
  s.version===pins.version&&s.versionCount===pins.versionCount&&s.deploymentCount===pins.deploymentCount&&
  s.versionHash===pins.versionHash&&s.deploymentHash===pins.deploymentHash&&s.percentage===100&&
  s.publicEnabled===publicEnabled&&s.previewEnabled===false&&s.isolated===true&&s.bindingsVerified===true&&
  sameCron(s.cron,cronEnabled?cron:[]),'WITNESS');
}
// Read-only observer, reusing the existing fixed production metadata client.
// A caller must provide the existing authorized/bounded GET client; this
// module has no access to credentials. Validate raw evidence, not user input.
async function observeV9Surface({account,get}){
 need(/^[a-f0-9]{32}$/.test(account||'')&&account!=='5817f07a73dbb56011012074ce1b11c5'&&typeof get==='function','CONFIG');
 const read=async(path,zone=false)=>(await get({path,zone})).result;
 const w=complete(await get({path:'workers/workers?page=1&per_page=100'}),1)[0];
 need(w?.name===pins.worker&&targetCommitment({accountId:account,workerId:w.id,databaseId:pins.sourceDb})===targetHash&&w.observability?.enabled===false&&w.logpush===false,'TARGET');
 verifyDatabases(await get({path:'d1/database?page=1&per_page=100'}));
 const sp='workers/scripts/'+pins.worker;
 const versions=complete(await get({path:'workers/workers/'+w.id+'/versions?page=1&per_page=100'}),pins.versionCount);
 const v=versions.find(x=>x.number===pins.version);
 need(v&&versionHash(v.id)===pins.versionHash,'VERSION');
 const deployments=await read(sp+'/deployments?page=1&per_page=100'),d=deployments?.deployments?.[0];
 need(deployments?.deployments?.length===pins.deploymentCount&&deploymentCommitment(d.id)===pins.deploymentHash&&
  d.versions?.length===1&&d.versions[0].version_id===v.id&&d.versions[0].percentage===100,'DEPLOYMENT');
 const active=await read(sp+'/versions/'+v.id),settings=await read(sp+'/settings'),bindings=active?.resources?.bindings;
 need(active?.id===v.id&&active.number===pins.version&&Array.isArray(bindings)&&sameNormalizedBindings(bindings,settings?.bindings),'BINDINGS');
 const dbs=bindings.filter(b=>b.type==='d1');
 const text=(name,value)=>bindings.filter(b=>b.name===name).length===1&&bindings.some(b=>b.name===name&&b.type==='plain_text'&&b.text===value);
 need(dbs.length===1&&dbs[0].name==='APP_NATIVE_BFF_DB'&&(dbs[0].id??dbs[0].database_id)===pins.database&&
  text('ZS_APP_PRODUCTION_REVISION',pins.appRevision)&&text('APP_NATIVE_SETUP_ENABLED','false')&&
  requiredFlags.every(name=>text(name,'true')),'APAC_BINDING');
 const sub=await read(sp+'/subdomain'),domains=await read('workers/domains?service='+encodeURIComponent(pins.worker));
 const schedules=await read(sp+'/schedules'),scripts=await read('workers/scripts');
 need(typeof sub?.enabled==='boolean'&&sub.previews_enabled===false&&w.subdomain?.enabled===sub.enabled&&w.subdomain?.previews_enabled===false&&
  empty(domains)&&Array.isArray(schedules?.schedules)&&scripts?.length===1&&scripts[0].id===pins.worker&&
  (scripts[0].routes==null||empty(scripts[0].routes)),'ROUTES');
 complete(await get({path:'zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal',zone:true}),0);
 complete(await get({path:'pages/projects?page=1&per_page=10'}),0);
 const result=Object.freeze({worker:pins.worker,appRevision:pins.appRevision,database:pins.database,version:pins.version,
  versionCount:versions.length,deploymentCount:deployments.deployments.length,versionHash:pins.versionHash,deploymentHash:pins.deploymentHash,
  percentage:d.versions[0].percentage,publicEnabled:sub.enabled,previewEnabled:sub.previews_enabled,isolated:true,bindingsVerified:true,
  cron:Object.freeze(schedules.schedules.map(x=>x.cron))});
 // Permit only the three explicit phases of this initial publication.
 need((!result.publicEnabled&&sameCron(result.cron,[]))||sameCron(result.cron,cron),'UNEXPECTED_STATE');
 return result;
}
// Fixed one-shot sequence, with no retry or automatic rollback.
// The caller's real authorization and rate gate are mandatory before each
// mutation; callbacks are test seams, not a replacement for those gates.
// Do not wire this to a live caller until the current provider transport,
// per-operation authorization, and failure handling have been reviewed.
function createPublicationSequence({observe,authorizeMutation,putSchedules,postSubdomain,report=()=>{}}){
 need([observe,authorizeMutation,putSchedules,postSubdomain,report].every(f=>typeof f==='function'),'CONFIG');
 let claimed=false;
 return async()=>{
  need(!claimed,'REPLAY');claimed=true;
  let phase='PREFLIGHT',attempts=0,cronVerified=false;
  try{
   assertSurface(await observe(),{publicEnabled:false,cronEnabled:false});
   await authorizeMutation('cron');
   phase='CRON';attempts++;
   report('CRON_INTENT',{count:2});
   need(await putSchedules(cron.map(x=>({cron:x})))===true,'CRON_ACK');
   assertSurface(await observe(),{publicEnabled:false,cronEnabled:true});
   cronVerified=true;report('CRON_VERIFIED',{count:2});
   phase='OPEN_PRECHECK';await authorizeMutation('open');
   phase='OPEN';attempts++;
   report('OPEN_INTENT',{production:true,preview:false});
   need(await postSubdomain({enabled:true,previews_enabled:false})===true,'OPEN_ACK');
   assertSurface(await observe(),{publicEnabled:true,cronEnabled:true});
   phase='FINAL';
   return Object.freeze({state:'surface-configured',activeVersion:9,appRevision:pins.appRevision,cronCount:2,
    publicEnabled:true,previewEnabled:false,configurationWrites:2,versionUploads:0,deploymentPosts:0,
    // Configuration readback only: no health, LINE or scheduled tick verified.
    healthVerified:false,lineCutoverVerified:false,scheduledExecutionVerified:false,retryAllowed:false});
  }catch(e){
   if(attempts===0)throw e;
   report('STOP',{phase,attempts,cronVerified,retryAllowed:false});
   fail(phase==='OPEN_PRECHECK'&&cronVerified?'PARTIAL_CRON_VERIFIED_NO_RETRY':'RESULT_UNKNOWN_NO_RETRY');
  }
 };
}
module.exports={pins,cron,assertSurface,observeV9Surface,createPublicationSequence};
