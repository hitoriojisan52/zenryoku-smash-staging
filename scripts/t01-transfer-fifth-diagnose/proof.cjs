'use strict';
// One read-only reconciliation of the stopped fifth isolated invocation.
// No caller-supplied target, SQL, credential, time window or application request.
const crypto=require('node:crypto'),p=require('../t01-transfer-begin-smoke/t01-transfer-cold-provider.cjs'),fourth=require('../t01-transfer-begin-smoke/fourth-stop-proof.cjs'),first=require('../t01-transfer-retained/old-stop-proof.cjs'),h=require('../t01-provider-execution.cjs');
const F=Object.freeze({main:'43ecdeb65932e29e147be2e70cb0e05aa56c1466',run:52844913571,job:163588090868,offline:163587619482,permit:8235401731,workflowId:474910271,worker:first.OLD.worker,db:first.OLD.database,version:'777e7adb-30c7-4c89-860b-324e88d4682d',deployment:'b3daf90b-1332-4fad-a023-d3a23b430b8e',trace:'5cc045f4b6088a4c',intent:Date.parse('2026-12-30T21:38:13.743Z'),response:Date.parse('2026-12-30T21:38:13.985Z'),start:Date.parse('2026-12-30T21:37:59Z'),end:Date.parse('2026-12-30T21:52:59Z')});
const fail=x=>{throw Error('T01_FIFTH_DIAG_'+x)},hash=x=>crypto.createHash('sha256').update(x).digest('hex'),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const window=p.telemetryQuery(F.start,F.end);
function stopped(log){
 const events=log.split(/\r?\n/).map(x=>/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z) T01_SMOKE_PROVIDER (.*)$/.exec(x)).filter(Boolean).map(x=>({t:Date.parse(x[1]),v:JSON.parse(x[2])}));
 const allowed=['PROVIDER_STEP','QUOTA','RETAINED_FOUR_VERSIONS_PROVEN','RETAINED_PRIOR_AUTH_PROVEN','RETAINED_SECOND_NO_INVOCATIONS_PROVEN','RETAINED_THIRD_AUTH_PROVEN','RETAINED_FOURTH_BEGIN_PROVEN','RETAINED_BASELINE_PROVEN','VERSION_UPLOAD','VERSION_ACK','READY_PRIVATE','APP_DISPATCH_INTENT','APP_RESPONSE_REFUSED','SMOKE_STOP'];
 if(events.some((e,i)=>!Number.isFinite(e.t)||i&&e.t<events[i-1].t||!allowed.includes(e.v.phase)))fail('LOG_SCOPE');
 const one=n=>{const a=events.filter(e=>e.v.phase===n);if(a.length!==1)fail('LOG_PHASE');return a[0];};
 const a=one('APP_DISPATCH_INTENT'),r=one('APP_RESPONSE_REFUSED'),s=one('SMOKE_STOP').v,u=one('VERSION_UPLOAD').v,v=one('VERSION_ACK').v,b=one('READY_PRIVATE').v;
 if(a.t!==F.intent||r.t!==F.response||a.v.number!==1||a.v.path!=='/d1-app/v1/auth/liff/challenge'||a.v.method!=='POST'||a.v.correlation!==F.trace||r.v.number!==1||r.v.path!==a.v.path||r.v.status!==403||r.v.traceMatched!==false||r.v.retryAllowed!==false||s.code!=='T01_TRANSFER_RESULT_UNKNOWN_NO_RETRY'||s.dispatches!==1||s.snapshots!==1||s.groups!==0||s.observed!==0||s.telemetryQueries!==0||s.retryAllowed!==false||u.attempt!==1||u.bundleDigest!==p.PINNED_BUNDLE||u.workerId!==F.worker||u.databaseId!==F.db||v.version!==F.version||b.version!==F.version||b.deployment!==F.deployment||b.workerId!==F.worker||b.databaseId!==F.db||events.at(-1).v.phase!=='SMOKE_STOP')fail('LOG_PIN');
 const old=one('RETAINED_BASELINE_PROVEN').v;
 if(old.oldAuthRows!==3||old.oldUploadRows!==2||old.fixtureRevision!==p.fixtureRevision||old.sourceRevision!==p.CANDIDATE||old.rowsRead!==553||old.rowsWritten!==0)fail('LOG_BASELINE');
 return true;
}
function version(v,now){
 const ex=v?.bindings?.find(b=>b.name==='T01_EXPIRES')?.text;
 if(!/^\d{13}$/.test(ex??'')||Number(ex)<F.start||Number(ex)>F.end||Number(ex)>=now||now<F.end)fail('EXPIRY');
 const source=Buffer.from(v?.modules?.[0]?.content_base64??'','base64');
 if(hash(source)!==p.PINNED_BUNDLE)fail('BUNDLE');p.verifyVersion(v,F.version,p.bindings(F.db,{T01_GATE:'not-read',T01_AUTH:'not-read',T01_AUDIT:'not-read'},Number(ex)),source);return true;
}
function telemetry(t){
 if(t?.run?.accountId!==p.ACCOUNT||t.run.dry!==true||t.run.status!=='COMPLETED'||t.statistics?.abr_level!==undefined&&t.statistics.abr_level!==1||!Array.isArray(t.events?.events)||t.events.count!==t.events.events.length||t.events.count>1)fail('TELEMETRY_SCOPE');
 if(!t.events.count)return {kind:'NO_TARGET_EVENT',count:0};
 const x=t.events.events[0],w=x.$workers,q=w?.event?.request;
 if(x.dataset!=='cloudflare-workers'||x.$metadata?.service!==p.NAME||x.$metadata?.type!=='cf-worker-event'||w.scriptName!==p.NAME||!fourth.prior.concat([{version:F.version}]).some(v=>v.version===w.scriptVersion?.id)||w.eventType!=='fetch'||w.truncated===true||w.preview||q?.headers?.['x-zs-t01-trace']!==F.trace||q.url!==p.ORIGIN+'/d1-app/v1/auth/liff/challenge'||q.method!=='POST'||w.event.response?.status!==403||w.outcome!=='ok'||!Number.isFinite(w.cpuTimeMs)||w.cpuTimeMs<0||!Number.isFinite(w.wallTimeMs)||w.wallTimeMs<0)fail('TELEMETRY_EVENT');
 return {kind:w.scriptVersion.id===F.version?'EXACT_TARGET_REFUSED':'PRIOR_VERSION_REFUSED',count:1,version:w.scriptVersion.id,cpuMs:w.cpuTimeMs,wallMs:w.wallTimeMs};
}
const marker={sql:'SELECT fixture_id,revision FROM t01_isolated_fixture WHERE singleton=1',params:[]};
const newRow={sql:first.rowsPlan[0].sql,params:[String(Math.floor(F.intent/1000)-2+300),String(Math.ceil(F.response/1000)+2+300)]};
const sql=Object.freeze([marker,...fourth.countsPlan,...fourth.rowsPlan,...fourth.emptyPlan,newRow].map(x=>Object.freeze({sql:x.sql,params:Object.freeze([...x.params])})));
function database(rows){
 if(!Array.isArray(rows)||rows.length!==13||!same(rows[0],[{fixture_id:p.fixtureId,revision:p.fixtureRevision}]))fail('FIXTURE');
 const c=rows[1],old=rows.slice(2,9),empty=rows.slice(9,12),fresh=rows[12];
 if(!Array.isArray(c)||c.length!==1||Object.keys(c[0]).length!==first.businessTables.length||empty.some(x=>x?.length!==1||x[0].n!==0)||!Array.isArray(fresh)||fresh.length>1)fail('ROWS');
 // New challenge rows are not accepted as preserved baseline: any change
 // is classified explicitly, never erased/replayed or promoted to PASS.
 const delta=fresh.length;
 if(first.businessTables.some((t,i)=>c[0]['n'+i]!==fourth.counts[t]+(['app_auth_browsers','app_liff_challenges'].includes(t)?delta:0)))fail('COUNT_MISMATCH');
 const prior=fourth.verifyBaseline([[Object.fromEntries(first.businessTables.map((t,i)=>['n'+i,fourth.counts[t]]))],...old]);
 fourth.verifyPreserved([...old,...empty],prior,'open');
 if(delta){const x=fresh[0];if(!/^[a-f0-9]{64}$/.test(x.browser_hash??'')||!/^[a-f0-9]{64}$/.test(x.challenge_hash??'')||x.challenge_browser_hash!==x.browser_hash||x.claimed_at!==null||x.completed_at!==null||x.revoked_at!==null||x.challenge_expires<Number(newRow.params[0])||x.challenge_expires>Number(newRow.params[1])||x.browser_expires-x.challenge_expires!==3300||old.slice(0,3).some(r=>r[0].browser_hash===x.browser_hash||r[0].challenge_hash===x.challenge_hash))fail('FRESH_AUTH');}
 return {newAuthRows:delta,oldAuthRows:3,oldUploadRows:2,currentOldShapeWitnessSha256:hash(JSON.stringify(prior)),fixedFixtureBusinessCountsMatch:true,historicalByteEqualityProven:false};
}
module.exports={F,window,stopped,version,telemetry,sql,database,fail};
