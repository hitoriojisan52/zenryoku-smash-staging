'use strict';
// Fixed second-generation refusal, proven locally as the Miniflare internal
// platform-proxy origin check. No replay of the old request.
const p=require('./t01-provider-execution.cjs'),i=require('./t01-existing-inspect.cjs'),crypto=require('node:crypto');
const W=i.W,DB=i.DB,BUNDLE=i.BUNDLE,V='2d7246b1-c95f-42a7-af97-8c380c3e1001',DEP='f05f927e-9738-4941-971c-2f9f49a37707';
const RUN=52794515403,JOB=163416345656,MAIN='594d7fb80d8d2968fd5c5e7e42d9ad3f359c728c',PERMIT=8227783574;
const fail=x=>{throw Error('T01_POST403_'+x)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const from=Date.parse('2026-12-30T16:44:38.000Z'),to=from+900000,window=p.telemetryQuery(from,to);
const history=Object.freeze([{version:V,deployment:DEP},{version:i.V,deployment:i.DEP}]);
function version(v,now){
 const ex=v?.bindings?.find(b=>b.name==='T01_EXPIRES')?.text;
 if(!/^\d{13}$/.test(ex??'')||Number(ex)>=now||Number(ex)<from||Number(ex)>to||now<to)fail('GATE_NOT_EXPIRED');
 const src=Buffer.from(v?.modules?.[0]?.content_base64??'','base64');
 if(hash(src)!==BUNDLE)fail('BUNDLE');
 p.verifyVersion(v,V,p.bindings(DB,{T01_GATE:'not-read',T01_AUTH:'not-read',T01_AUDIT:'not-read'},Number(ex)),src);
 return true;
}
function verifyStoppedLog(log){
 const m=log.split(/\r?\n/).map(x=>x.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z /,'')).filter(x=>x.startsWith('T01_RESUME ')).map(x=>JSON.parse(x.slice(11)));
 const single=(phase,test)=>{const a=m.filter(x=>x.phase===phase);if(a.length!==1||!test(a[0]))fail('OLD_LOG');};
 single('INSPECTION_PROVEN',x=>x.run===52793067093);
 single('EXISTING_PRISTINE',x=>x.workerId===W&&x.databaseId===DB&&x.rowsWritten===0&&x.rowsRead===482);
 single('VERSION_UPLOAD',x=>x.attempt===1&&x.workerId===W&&x.databaseId===DB&&x.bundleDigest===BUNDLE);
 single('VERSION_ACK',x=>x.version===V);
 single('READY_PRIVATE',x=>x.workerId===W&&x.databaseId===DB&&x.version===V&&x.deployment===DEP);
 single('SINGLE_RUN',x=>x.attempt===1&&x.fixtureId===p.fixtureId);
 const stages=m.filter(x=>x.phase==='RUNNER_STAGE').map(x=>x.name);
 if(!same(stages,['TARGET_BEGIN','TARGET_ACK','PROXY_BEGIN','PROXY_ACK','TARGET_BEGIN','TARGET_ACK','SNAPSHOT_BEGIN','SNAPSHOT_ACK','APP_DISPATCH_INTENT','APP_RESPONSE']))fail('STAGE_ORDER');
 if(!same(m.find(x=>x.phase==='RUNNER_STAGE'&&x.name==='SNAPSHOT_BEGIN'),{phase:'RUNNER_STAGE',name:'SNAPSHOT_BEGIN',number:1,statements:14})||!same(m.find(x=>x.phase==='RUNNER_STAGE'&&x.name==='APP_DISPATCH_INTENT'),{phase:'RUNNER_STAGE',name:'APP_DISPATCH_INTENT',number:1})||!same(m.find(x=>x.phase==='RUNNER_STAGE'&&x.name==='APP_RESPONSE'),{phase:'RUNNER_STAGE',name:'APP_RESPONSE',number:1,status:403,tracePresent:false}))fail('RESPONSE_PROOF');
 single('RUNNER_CLEANUP_ACK',()=>true);single('RUNNER_STOP',x=>x.stage==='APP_RESPONSE'&&x.code==='T01_ISOLATED_RESPONSE'&&x.dispatches===1&&x.snapshots===1&&x.cleanupFailure===false&&x.retryAllowed===false);
 single('STOP_NO_RETRY',x=>x.stage==='RUNNER_STOP'&&x.code==='T01_ISOLATED_RESPONSE'&&x.retryAllowed===false);
 if(m.at(-1)?.phase!=='STOP_NO_RETRY'||m.some(x=>['CREATE_WORKER','CREATE_D1','INITIALIZE','ROLLBACK_PROBE','APP_RESPONSE_UNKNOWN','TRACE','PASS','RUNNER_CLEANUP_FAILED'].includes(x.phase)))fail('OLD_LOG');
}
function emptyTelemetry(t){
 if(t?.run?.accountId!==p.ACCOUNT||t.run.dry!==true||t.run.status!=='COMPLETED'||t.statistics?.abr_level!==undefined&&t.statistics.abr_level!==1||!Array.isArray(t.events?.events)||t.events.count!==0||t.events.events.length!==0)fail('OLD_INVOCATION_OR_UNKNOWN');
 return true;
}
module.exports={W,DB,BUNDLE,V,DEP,RUN,JOB,MAIN,PERMIT,window,history,version,verifyStoppedLog,emptyTelemetry,plan:i.plan};
