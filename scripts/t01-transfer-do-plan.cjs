'use strict';
// Fixed isolated resource plan. Pure: no API client, credentials or live execution.
// Reuse the existing isolated Worker; allocate a fresh *fictional* D1 only after
// complete inventory/free-plan proof. Old DB, Worker versions and receipts stay.
const crypto=require('node:crypto');
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5',WORKER='zenryoku-smash-t01-transfer-isolated',WORKER_ID='b9e37ba2d118409ea2b4eb5b04523c0a';
const OLD_DB='87b18678-758a-4d34-a7a6-1a9e48305cd6',OLD_DB_NAME=WORKER+'-d1',DB_NAME='zenryoku-smash-t01-do-isolated-d1';
const OLD_VERSION='7af211af-99e4-4991-b4a4-1d253fd7642c',OLD_DEPLOYMENT='29bb8987-cd4f-463b-897a-2c23823c843e',OLD_EXPIRY=Date.parse('2026-12-31T03:04:10Z');
const CANDIDATE='1f7fab43471eb89087b95469ba88d10be1f25dca',FIXTURE_REVISION='e8e419abfb54be42266e30ce125ed74f5e2da5ee',FIXTURE='t01-fiction-'+crypto.createHash('sha256').update(FIXTURE_REVISION).digest('hex').slice(0,12),CLASS='T01TransferCompute',BINDING='T01_COMPUTE',TAG='t01-do-v1';
const fail=x=>{throw Error('T01_DO_PLAN_'+x+'_NO_RETRY')}; const uid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const hex=(x,n)=>typeof x==='string'&&x.length===n&&/^[a-f0-9]+$/.test(x);
const integer=x=>Number.isSafeInteger(x)&&x>=0;
function gateBudget(q,now,{remainingCalls=426,remainingD1Read=1000000,remainingD1Write=25000,remainingLogBytes=64*1024*1024,remainingLogEvents=900,remainingDoGbSeconds=1000}={}){
 // Existing conservative 70% operating ceiling, including fresh trial worst
 // case; the distinct DO budget is provider-reported, not a guess.
 if(!integer(now)||q?.freePlan!==true||q.day!==new Date(now).toISOString().slice(0,10)||!integer(q.at)||q.at>now||now-q.at>90000||
 ![q.d1Read,q.d1Write,q.workerRequests,q.doRequests,q.doGbSeconds,q.doStorageBytes,q.doRowsRead,q.doRowsWritten,q.logUsage,q.logLimit,remainingCalls,remainingD1Read,remainingD1Write,remainingLogBytes,remainingLogEvents,remainingDoGbSeconds].every(integer)||
 !['bytes','events'].includes(q.logUnit)||remainingCalls>426||remainingD1Read>1000000||remainingD1Write>25000||remainingLogBytes>64*1024*1024||remainingLogEvents>900||remainingDoGbSeconds>1000||
 q.d1Read+remainingD1Read>=3500000||q.d1Write+remainingD1Write>=70000||q.workerRequests+remainingCalls+10>=70000||q.doRequests+remainingCalls+10>=70000||
 q.doGbSeconds+remainingDoGbSeconds>=9100||q.doStorageBytes+65536>=3500000000||q.doRowsRead>=3500000||q.doRowsWritten>=70000||
 q.logUsage+(q.logUnit==='bytes'?remainingLogBytes:remainingLogEvents)>=Math.floor(q.logLimit*0.7))fail('FREE_QUOTA');
 return true;
}
function proveFresh({now,main,candidate,worker,databases,namespaces,deployments,oldVersion,quota,exclusive,privateSurface,approval,historyVerified}){
 const expiry=oldVersion?.bindings?.find(x=>x.name==='T01_EXPIRES')?.text;
 if(!integer(now)||now<OLD_EXPIRY||historyVerified!==true||!hex(main,40)||candidate!==CANDIDATE||exclusive!==true||privateSurface!==true||approval!==true||worker?.id!==WORKER_ID||worker.name!==WORKER||worker.migration_tag!=null&&worker.migration_tag!==''||!Array.isArray(databases)||databases.length>=10||databases.some(x=>!uid(x.uuid)||typeof x.name!=='string')||new Set(databases.map(x=>x.uuid)).size!==databases.length||databases.filter(x=>x.uuid===OLD_DB&&x.name===OLD_DB_NAME).length!==1||databases.some(x=>x.name===DB_NAME)||
 !Array.isArray(namespaces)||namespaces.length>=100||namespaces.some(x=>!hex(x.id,32)||typeof x.script!=='string'||typeof x.class!=='string')||new Set(namespaces.map(x=>x.id)).size!==namespaces.length||namespaces.some(x=>x.script===WORKER||x.class===CLASS)||
 !Array.isArray(deployments)||deployments.length!==12||deployments[0]?.id!==OLD_DEPLOYMENT||deployments[0]?.versions?.length!==1||deployments[0].versions[0].version_id!==OLD_VERSION||deployments[0].versions[0].percentage!==100||
 oldVersion?.id!==OLD_VERSION||oldVersion.bindings?.find(b=>b.name==='T01_DB')?.database_id!==OLD_DB||!Array.isArray(oldVersion.bindings)||oldVersion.bindings.length!==7||oldVersion.bindings.map(x=>x.name).sort().join()!=='T01_AUDIT,T01_AUTH,T01_DB,T01_EXPIRES,T01_FIXTURE,T01_GATE,T01_REVISION'||oldVersion.bindings.some(b=>b.type==='durable_object_namespace')||oldVersion.bindings.find(b=>b.name==='T01_FIXTURE')?.text!==FIXTURE||oldVersion.bindings.find(b=>b.name==='T01_REVISION')?.text!==FIXTURE_REVISION||!/^\d{13}$/.test(expiry??'')||Number(expiry)>OLD_EXPIRY||Number(expiry)>=now)fail('FRESH_SCOPE');
 gateBudget(quota,now);return {databaseCreate:{name:DB_NAME},oldDatabase:OLD_DB,workerId:WORKER_ID,priorVersion:OLD_VERSION,priorDeployment:OLD_DEPLOYMENT};
}
function createVersionBody({databaseId,source,sourceDigest,secrets,expires,now,firstMigration=true}){
 if(!uid(databaseId)||databaseId===OLD_DB||typeof source!=='string'||crypto.createHash('sha256').update(source).digest('hex')!==sourceDigest||!hex(sourceDigest,64)||Object.keys(secrets??{}).sort().join()!=='T01_AUDIT,T01_AUTH,T01_GATE'||!Object.values(secrets).every(x=>hex(x,64))||new Set(Object.values(secrets)).size!==3||!integer(expires)||!integer(now)||expires<=now+800000||expires>now+900000||typeof firstMigration!=='boolean')fail('VERSION_BODY');
 return {main_module:'worker.mjs',compatibility_date:'2026-11-24',annotations:{'workers/tag':'zs-t01-do-isolated-v1','workers/message':'T01 isolated DO verification '+CANDIDATE},modules:[{name:'worker.mjs',content_type:'application/javascript+module',content_base64:Buffer.from(source).toString('base64')}],bindings:[{name:'T01_DB',type:'d1',database_id:databaseId},...Object.entries({T01_FIXTURE:FIXTURE,T01_REVISION:FIXTURE_REVISION,T01_EXPIRES:String(expires)}).map(([name,text])=>({name,type:'plain_text',text})),...Object.entries(secrets).map(([name,text])=>({name,type:'secret_text',text})),{name:BINDING,type:'durable_object_namespace',class_name:CLASS}],...(firstMigration?{migrations:{new_tag:TAG,new_sqlite_classes:[CLASS]}}:{})};
}
module.exports={ACCOUNT,WORKER,WORKER_ID,OLD_DB,OLD_VERSION,OLD_DEPLOYMENT,DB_NAME,CANDIDATE,FIXTURE_REVISION,FIXTURE,CLASS,BINDING,TAG,gateBudget,proveFresh,createVersionBody};
