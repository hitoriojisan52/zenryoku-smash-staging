'use strict';
const p=require('./t01-provider-execution.cjs'),prev=require('./t01-post403-proof.cjs'),crypto=require('node:crypto');
const W=prev.W,DB=prev.DB,BUNDLE=prev.BUNDLE,V='baf9e103-e111-4672-bb1e-0773fa95663b',DEP='d9d85ce1-0bd2-47d1-b831-240ae57f3a7e';
const RUN=52797433532,JOB=163426369034,MAIN='5964e7caf0e2014ce5053c094654d5a2a35b6e81',PERMIT=8228234684;
const from=Date.parse('2026-12-30T17:01:25.000Z'),to=from+900000,window=p.telemetryQuery(from,to);
const history=Object.freeze([{version:V,deployment:DEP},...prev.history]);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),fail=x=>{throw Error('T01_GUARD_DIAG_'+x)},hash=x=>crypto.createHash('sha256').update(x).digest('hex');
function version(v,now){
 const ex=v?.bindings?.find(b=>b.name==='T01_EXPIRES')?.text;
 if(!/^\d{13}$/.test(ex??'')||Number(ex)>=now||Number(ex)<from||Number(ex)>to||now<to)fail('GATE_NOT_EXPIRED');
 const src=Buffer.from(v?.modules?.[0]?.content_base64??'','base64');
 if(hash(src)!==BUNDLE)fail('BUNDLE');
 p.verifyVersion(v,V,p.bindings(DB,{T01_GATE:'not-read',T01_AUTH:'not-read',T01_AUDIT:'not-read'},Number(ex)),src);
 return true;
}
function verifyStoppedLog(log){
 const m=log.split(/\r?\n/).map(x=>x.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z /,'')).filter(x=>x.startsWith('T01_POST403 ')).map(x=>JSON.parse(x.slice(12)));
 const one=(phase,test)=>{const a=m.filter(x=>x.phase===phase);if(a.length!==1||!test(a[0]))fail('OLD_LOG');};
 one('POST403_STOP_PROVEN',x=>x.run===prev.RUN&&x.previousRequestResend===false);
 one('POST403_NO_TARGET_INVOCATION',x=>x.count===0&&x.expired===true);
 one('EXISTING_PRISTINE',x=>x.workerId===W&&x.databaseId===DB&&x.rowsRead===482&&x.rowsWritten===0);
 one('VERSION_UPLOAD',x=>x.attempt===1&&x.workerId===W&&x.databaseId===DB&&x.bundleDigest===BUNDLE);
 one('VERSION_ACK',x=>x.version===V);
 one('READY_PRIVATE',x=>x.workerId===W&&x.databaseId===DB&&x.version===V&&x.deployment===DEP);
 one('SINGLE_RUN',x=>x.attempt===1&&x.fixtureId===p.fixtureId);
 const stages=m.filter(x=>x.phase==='RUNNER_STAGE');
 if(!same(stages.map(x=>x.name),['TARGET_BEGIN','TARGET_ACK','PROXY_BEGIN','PROXY_ACK','TARGET_BEGIN','TARGET_ACK','SNAPSHOT_BEGIN','SNAPSHOT_ACK','APP_DISPATCH_INTENT','APP_RESPONSE'])||!same(stages.at(-2),{phase:'RUNNER_STAGE',name:'APP_DISPATCH_INTENT',number:1})||!same(stages.at(-1),{phase:'RUNNER_STAGE',name:'APP_RESPONSE',number:1,status:403,tracePresent:false}))fail('STAGE_ORDER');
 one('RUNNER_CLEANUP_ACK',()=>true);one('RUNNER_STOP',x=>x.stage==='APP_RESPONSE'&&x.code==='T01_ISOLATED_RESPONSE'&&x.dispatches===1&&x.snapshots===1&&x.cleanupFailure===false&&x.retryAllowed===false);
 one('STOP_NO_RETRY',x=>x.stage==='RUNNER_STOP'&&x.code==='T01_ISOLATED_RESPONSE'&&x.retryAllowed===false);
 if(m.at(-1)?.phase!=='STOP_NO_RETRY'||m.some(x=>['CREATE_WORKER','CREATE_D1','ROLLBACK_PROBE','INITIALIZE','TRACE','PASS','APP_RESPONSE_UNKNOWN'].includes(x.phase)))fail('OLD_LOG');
}
function rejectedInvocation(t,expectedVersion=V){
 if(t?.run?.accountId!==p.ACCOUNT||t.run.dry!==true||t.run.status!=='COMPLETED'||t.statistics?.abr_level!==undefined&&t.statistics.abr_level!==1||!Array.isArray(t.events?.events)||t.events.count!==1||t.events.events.length!==1)fail('INVOCATION_UNKNOWN');
 const x=t.events.events[0],w=x.$workers,q=w?.event?.request,h=q?.headers;
 if(w?.scriptVersion?.id!==expectedVersion)fail('INVOCATION_VERSION_NOT_PROVEN');
 if(x.dataset!=='cloudflare-workers'||x.$metadata?.service!==p.NAME||x.$metadata?.type!=='cf-worker-event'||w?.scriptName!==p.NAME||w.eventType!=='fetch'||w.truncated===true||w.preview||w.outcome!=='ok'||q?.url!==p.ORIGIN+'/d1-app/v1/auth/liff/challenge'||q?.method!=='POST'||w.event.response?.status!==403||h?.origin!==p.ORIGIN||!Object.hasOwn(h??{},'authorization')||!/^[a-f0-9]{16}$/.test(h?.['x-zs-t01-trace']??'')||h?.['content-type']!=='application/json'||h?.['x-zs-request']!=='1'||h?.['sec-fetch-site']!=='same-origin')fail('INVOCATION_NOT_PROVEN');
 return true;
}
const rejectedStaleInvocation=t=>rejectedInvocation(t,prev.V);
module.exports={W,DB,BUNDLE,V,DEP,RUN,JOB,MAIN,PERMIT,history,window,version,verifyStoppedLog,rejectedInvocation,rejectedStaleInvocation,plan:prev.plan};
