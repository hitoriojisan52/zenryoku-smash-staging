'use strict';
// The fourth generation completed exactly one fictional, unauthenticated
// challenge, then stopped on CPU. Preserve those rows; never reuse their
// cookies/challenge or dispatch the old request. Fixed, read-only evidence.
const crypto=require('node:crypto');
const old=require('./t01-third-guard-proof.cjs'),p=require('./t01-provider-execution.cjs');
const V='e49eb63c-ffd9-4407-aecf-a55c4666dace',DEP='b4e31d63-429f-4799-93b2-07436cdb386f';
const NEW_CANDIDATE='7d8728de06fd94120f110b03296577b863d5a4da';
const RUN=52802953738,JOB=163445278645,MAIN='de679f80b859e42e2b53691573057f318e7fffd0',PERMIT=8229067149;
const start=Date.parse('2026-12-30T17:32:00.000Z'),end=start+900000,window=p.telemetryQuery(start,end);
const history=Object.freeze([{version:V,deployment:DEP},...old.history]);
const startSecond=Math.floor(Date.parse('2026-12-30T17:33:15Z')/1000),endSecond=startSecond+3;
const fail=x=>{throw Error('T01_RETAINED_'+x)},hash=x=>crypto.createHash('sha256').update(x).digest('hex'),hex=x=>/^[a-f0-9]{64}$/.test(x??'');
function version(v,now){
 const ex=v?.bindings?.find(b=>b.name==='T01_EXPIRES')?.text;
 if(!/^\d{13}$/.test(ex??'')||Number(ex)>=now||Number(ex)<start||Number(ex)>end||now<end)fail('GATE_NOT_EXPIRED');
 const src=Buffer.from(v?.modules?.[0]?.content_base64??'','base64');if(hash(src)!==old.BUNDLE)fail('BUNDLE');
 p.verifyVersion(v,V,p.bindings(old.DB,{T01_GATE:'not-read',T01_AUTH:'not-read',T01_AUDIT:'not-read'},Number(ex)),src);return true;
}
function verifyStoppedLog(log){
 const m=log.split(/\r?\n/).map(x=>x.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z /,'')).filter(x=>x.startsWith('T01_SKEW ')).map(x=>JSON.parse(x.slice(9)));
 function one(phase,test){const a=m.filter(x=>x.phase===phase);if(a.length!==1||!test(a[0]))fail('OLD_LOG');}
 one('EXISTING_PRISTINE',x=>x.workerId===old.W&&x.databaseId===old.DB&&x.rowsRead===482&&x.rowsWritten===0);
 one('VERSION_UPLOAD',x=>x.attempt===1&&x.workerId===old.W&&x.databaseId===old.DB&&x.bundleDigest===old.BUNDLE);
 one('VERSION_ACK',x=>x.version===V);one('READY_PRIVATE',x=>x.workerId===old.W&&x.databaseId===old.DB&&x.version===V&&x.deployment===DEP);
 one('VERSION_CANARY_PROVEN',x=>x.version===V&&x.appDispatches===0&&x.canaryTelemetryQueries===2);
 one('SINGLE_RUN',x=>x.attempt===1&&x.fixtureId===p.fixtureId);
 const stages=m.filter(x=>x.phase==='RUNNER_STAGE');
 if(stages.map(x=>x.name).join(',')!=='TARGET_BEGIN,TARGET_ACK,PROXY_BEGIN,PROXY_ACK,TARGET_BEGIN,TARGET_ACK,SNAPSHOT_BEGIN,SNAPSHOT_ACK,APP_DISPATCH_INTENT,APP_RESPONSE,TRACE_BEGIN,TRACE_ACK'||stages[8].number!==1||stages[9].number!==1||stages[9].status!==200||stages[9].tracePresent!==true)fail('STAGE_ORDER');
 one('TRACE',x=>x.correlation==='ce1b12196012d14a'&&x.version===V&&x.path==='/d1-app/v1/auth/liff/challenge'&&x.status===200&&x.cpuMs===14&&x.wallMs===233);
 one('RUNNER_CLEANUP_ACK',()=>true);one('RUNNER_STOP',x=>x.stage==='TRACE_ACK'&&x.code==='T01_ISOLATED_TELEMETRY_CANARY'&&x.dispatches===1&&x.snapshots===1&&x.cleanupFailure===false&&x.retryAllowed===false);
 one('STOP_NO_RETRY',x=>x.stage==='RUNNER_STOP'&&x.code==='T01_ISOLATED_TELEMETRY_CANARY'&&x.retryAllowed===false);
 if(m.at(-1)?.phase!=='STOP_NO_RETRY'||m.some(x=>['CREATE_WORKER','CREATE_D1','ROLLBACK_PROBE','INITIALIZE','PASS','APP_RESPONSE_UNKNOWN','RUNNER_CLEANUP_FAILED'].includes(x.phase)))fail('STOP_LOG');
 return true;
}
function verifiedTelemetry(t){
 if(t?.run?.accountId!==p.ACCOUNT||t.run.dry!==true||t.run.status!=='COMPLETED'||t.statistics?.abr_level!==undefined&&t.statistics.abr_level!==1||!Array.isArray(t.events?.events)||t.events.count!==2||t.events.events.length!==2)fail('OLD_TELEMETRY_SCOPE');
 const events=t.events.events.map(x=>{const w=x.$workers,q=w?.event?.request;if(x.dataset!=='cloudflare-workers'||x.$metadata?.service!==p.NAME||x.$metadata?.type!=='cf-worker-event'||w?.scriptName!==p.NAME||w.scriptVersion?.id!==V||w.eventType!=='fetch'||w.outcome!=='ok'||w.truncated===true||w.preview||q?.headers?.origin!==p.ORIGIN||!Object.hasOwn(q?.headers??{},'authorization')||!/^[a-f0-9]{16}$/.test(q?.headers?.['x-zs-t01-trace']??''))fail('OLD_EVENT');return {url:q.url,method:q.method,status:w.event.response?.status,cpu:w.cpuTimeMs,wall:w.wallTimeMs,trace:q.headers['x-zs-t01-trace']};});
 if(events.filter(e=>e.url===p.ORIGIN+'/d1-app/v1/__t01_version_canary'&&e.method==='GET'&&e.status===403).length!==1||events.filter(e=>e.url===p.ORIGIN+'/d1-app/v1/auth/liff/challenge'&&e.method==='POST'&&e.status===200&&e.cpu===14&&e.wall===233&&e.trace==='ce1b12196012d14a').length!==1||new Set(events.map(e=>e.trace)).size!==2)fail('OLD_EVENT_MATCH');
 return true;
}
// No values are emitted; the row digest only lives in the single execution.
// Preflight verifies exactly one of each row and every other original table empty.
const rowSelect='SELECT b.browser_hash,b.expires_at AS browser_expires,b.revoked_at,c.challenge_hash,c.browser_hash AS challenge_browser_hash,c.expires_at AS challenge_expires,c.claimed_at,c.completed_at FROM app_auth_browsers b JOIN app_liff_challenges c ON c.browser_hash=b.browser_hash';
const bounds=[String(startSecond+300),String(endSecond+300)];
const rowsPlan=[{sql:rowSelect+' WHERE c.expires_at BETWEEN CAST(? AS INTEGER) AND CAST(? AS INTEGER) ORDER BY c.challenge_hash LIMIT 2',params:bounds}];
const countsPlan=[{sql:'SELECT (SELECT COUNT(*) FROM app_auth_browsers) AS browsers,(SELECT COUNT(*) FROM app_liff_challenges) AS challenges',params:[]}];
const plan=[...old.plan,...countsPlan,...rowsPlan];
function digestRows(rows){
 if(!Array.isArray(rows)||rows.length!==1)fail('OLD_AUTH_ROWS');const r=rows[0];
 if(!hex(r.browser_hash)||!hex(r.challenge_hash)||r.challenge_browser_hash!==r.browser_hash||!Number.isSafeInteger(r.browser_expires)||!Number.isSafeInteger(r.challenge_expires)||r.challenge_expires<startSecond+300||r.challenge_expires>endSecond+300||r.browser_expires-r.challenge_expires!==3300||r.revoked_at!==null||r.claimed_at!==null||r.completed_at!==null)fail('OLD_AUTH_SHAPE');
 return hash(JSON.stringify([r.browser_hash,r.browser_expires,r.revoked_at,r.challenge_hash,r.challenge_browser_hash,r.challenge_expires,r.claimed_at,r.completed_at]));
}
function verifyBaseline(result){
 if(!Array.isArray(result)||result.length!==3)fail('BASELINE_SHAPE');const [rows,counts,auth]=result;
 if(!Array.isArray(rows)||rows.length!==1||Object.keys(rows[0]).length!==20||rows[0].marker_match!==1||Array.from({length:19},(_,i)=>rows[0]['n'+i]).some((v,i)=>v!==([0,2].includes(i)?1:0))||!Array.isArray(counts)||counts.length!==1||counts[0].browsers!==1||counts[0].challenges!==1)fail('BASELINE_COUNTS');
 return digestRows(auth);
}
function verifyPreserved(result,before){if(!hex(before)||!Array.isArray(result)||result.length!==1||digestRows(result[0])!==before)fail('OLD_AUTH_MUTATED');return true;}
module.exports={NEW_CANDIDATE,W:old.W,DB:old.DB,BUNDLE:old.BUNDLE,V,DEP,RUN,JOB,MAIN,PERMIT,window,history,version,verifyStoppedLog,verifiedTelemetry,plan,rowsPlan,verifyBaseline,verifyPreserved,startSecond,endSecond};
