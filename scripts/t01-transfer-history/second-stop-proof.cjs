'use strict';
// Reconcile the second version's acknowledged upload without replay. The
// existing first-use 8ms auth row remains the only prior invocation.
const p=require('../t01-transfer-retained/t01-transfer-retained-provider.cjs'),first=require('../t01-transfer-retained/old-stop-proof.cjs'),history=require('../t01-provider-execution.cjs'),crypto=require('node:crypto');
const FIRST=first.OLD,SECOND=Object.freeze({run:52828792860,offline:163532930415,job:163533310499,permit:8232959723,main:'a99c189a08611ebbf3d3227fa0b6c717177af0ca',candidate:p.CANDIDATE,version:'724501c5-a712-47b8-81bc-05d0cd59d93f',bundle:'952e22fb5ee67220b00348cb01acf362336a70d156d77c42cdda2ccd800125bc',start:Date.parse('2026-12-30T20:00:37.825Z'),end:Date.parse('2026-12-30T20:15:30.000Z')});
const fail=x=>{throw Error('T01_HISTORY_SMOKE_'+x)},hash=x=>crypto.createHash('sha256').update(x).digest('hex'),uuid=x=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x??'');
const window=p.telemetryQuery(SECOND.start,SECOND.end);
function verifyStopLog(log){
 if(typeof log!=='string'||Buffer.byteLength(log)>2*1024*1024)fail('LOG_SIZE');
 const lines=log.split(/\r?\n/).map(x=>x.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z /,''));
 const m=lines.filter(x=>x.startsWith('T01_SMOKE_PROVIDER ')).map(x=>JSON.parse(x.slice(19)));
 const one=(phase,test)=>{const a=m.filter(x=>x.phase===phase);if(a.length!==1||!test(a[0]))fail('LOG_PHASE');};
 one('RETAINED_OLD_VERSION_PROVEN',x=>x.workerId===FIRST.worker&&x.databaseId===FIRST.database&&x.version===FIRST.version&&x.deployment===FIRST.deployment);
 one('RETAINED_PRIOR_AUTH_PROVEN',x=>x.count===1&&x.cpuMs===8&&x.wallMs===101&&x.previousRequestResend===false);
 one('RETAINED_BASELINE_PROVEN',x=>x.fixtureRevision===FIRST.candidate&&x.sourceRevision===SECOND.candidate&&x.oldAuthRows===1&&x.rowsRead===521&&x.rowsWritten===0);
 one('VERSION_UPLOAD',x=>x.attempt===1&&x.bundleDigest===SECOND.bundle&&x.workerId===FIRST.worker&&x.databaseId===FIRST.database);
 one('VERSION_ACK',x=>x.version===SECOND.version);
 if(lines.filter(x=>x==='T01_PROVIDER_DEPLOYMENT').length!==1||m.some(x=>['READY_PRIVATE','APP_DISPATCH_INTENT','APP_RESPONSE','TRACE','TRACE_LIMIT_REFUSED','CREATE_WORKER','CREATE_D1','INITIALIZE','ROLLBACK_PROBE','PDF_SMOKE_RESULT_NOT_FULL_21_CASE'].includes(x.phase))||m.at(-1)?.phase!=='VERSION_ACK')fail('STOP_LOG');
 return true;
}
function verifyVersion(v,now){
 const ex=v?.bindings?.find(x=>x.name==='T01_EXPIRES')?.text;
 if(!/^\d{13}$/.test(ex??'')||Number(ex)>=now||Number(ex)<SECOND.start||Number(ex)>SECOND.end||now<SECOND.end)fail('NOT_EXPIRED');
 const src=Buffer.from(v?.modules?.[0]?.content_base64??'','base64');if(hash(src)!==SECOND.bundle)fail('BUNDLE');
 p.verifyVersion(v,SECOND.version,p.bindings(FIRST.database,{T01_GATE:'not-read',T01_AUTH:'not-read',T01_AUDIT:'not-read'},Number(ex)),src);return true;
}
function verifyNoInvocations(t){
 if(t?.run?.accountId!==p.ACCOUNT||t.run.dry!==true||t.run.status!=='COMPLETED'||t.statistics?.abr_level!==undefined&&t.statistics.abr_level!==1||!Array.isArray(t.events?.events)||t.events.count!==0||t.events.events.length!==0)fail('NO_INVOCATIONS_UNPROVEN');return true;
}
function verifyOldHistory(x,known){
 // Reuse the existing history-aware deployment witness rather than the
 // first-use single-deployment function that stopped the second run.
 const id=history.verifyResumedDeployment(x,SECOND.version,FIRST.version,FIRST.deployment);
 if(!uuid(id)||known!==undefined&&id!==known)fail('HISTORY_MOVED');
 return id;
}
function verifyNewHistory(x,newVersion,oldId){
 if(!uuid(oldId)||!uuid(newVersion)||[FIRST.version,SECOND.version].includes(newVersion))fail('HISTORY_INPUT');
 const id=history.verifyDeployment({deployments:[x?.deployments?.[0]]},newVersion);
 return history.verifyFixedDeploymentHistory(x,[{version:newVersion,deployment:id},{version:SECOND.version,deployment:oldId},{version:FIRST.version,deployment:FIRST.deployment}]);
}
function verifyVersionInventory(r,expected){
 if(!r?.result_info||r.result_info.page!==undefined&&r.result_info.page!==1||r.result_info.per_page!==undefined&&r.result_info.per_page!==100||r.result_info.total_count!==expected.length||!Array.isArray(r.result)||r.result.length!==expected.length||new Set(r.result.map(v=>v.id)).size!==expected.length||r.result.some(v=>!expected.includes(v.id)))fail('VERSIONS_MOVED');
 return true;
}
module.exports={FIRST,SECOND,window,verifyStopLog,verifyVersion,verifyNoInvocations,verifyOldHistory,verifyNewHistory,verifyVersionInventory};
