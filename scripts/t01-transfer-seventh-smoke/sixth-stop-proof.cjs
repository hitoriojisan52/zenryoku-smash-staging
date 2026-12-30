'use strict';
// Preserve acknowledged sixth auth and isolated fixture; no actual API call.
const crypto=require('node:crypto'),p=require('../t01-transfer-sixth-smoke/t01-transfer-cold-provider.cjs'),sixthBase=require('../t01-transfer-sixth-smoke/fifth-stop-proof.cjs'),fourth=require('../t01-transfer-begin-smoke/fourth-stop-proof.cjs'),first=require('../t01-transfer-retained/old-stop-proof.cjs'),second=require('../t01-transfer-history/second-stop-proof.cjs'),h=require('../t01-provider-execution.cjs');
const SIX=Object.freeze({main:'bcd36d3ee1881c18464156c2184a13ff50b2e2a7',run:52849018638,offline:163601664517,job:163602076003,permit:8236022594,workflow:474940194,version:'088e41d2-74a2-4115-84a6-ec581cc5e06d',deployment:'3ccc3b80-021c-43e4-8af1-d3de8855d3dd',candidate:p.CANDIDATE,bundle:p.PINNED_BUNDLE,start:Date.parse('2026-12-30T22:04:17Z'),end:Date.parse('2026-12-30T22:19:17Z')});
const entries=[['/d1-app/v1/__t01_version_canary','GET','e6cb91cbabbee4f0',403,2,2,'22:04:59.396','22:05:26.254'],['/d1-app/v1/auth/liff/challenge','POST','b2657f246cff0935',200,4,93,'22:05:42.587','22:05:42.881'],['/d1-app/v1/auth/liff/exchange','POST','1231aa064121ad20',200,20,496,'22:06:08.695','22:06:09.269']].map(([path,method,trace,status,cpu,wall,intent,response])=>Object.freeze({path,method,trace,status,cpu,wall,intent:Date.parse('2026-12-30T'+intent+'Z'),response:Date.parse('2026-12-30T'+response+'Z')}));
const prior=Object.freeze([...sixthBase.prior,{version:SIX.version,deployment:SIX.deployment}]),window=p.telemetryQuery(SIX.start,SIX.end);
const fail=x=>{throw Error('T01_SIX_PROOF_'+x)},sha=x=>crypto.createHash('sha256').update(x).digest('hex'),hex=x=>/^[a-f0-9]{64}$/.test(x??''),within=(n,a,b,offset=0)=>Number.isSafeInteger(n)&&n>=Math.floor(a/1000)-2+offset&&n<=Math.ceil(b/1000)+2+offset;
function verifyLog(log){
 const events=log.split(/\r?\n/).map(x=>/^(\S+) T01_SMOKE_PROVIDER (.*)$/.exec(x)).filter(Boolean).map(x=>({at:Date.parse(x[1]),v:JSON.parse(x[2])}));
 const allowed=['PROVIDER_STEP','QUOTA','RETAINED_FIVE_VERSIONS_PROVEN','RETAINED_PRIOR_AUTH_PROVEN','RETAINED_SECOND_NO_INVOCATIONS_PROVEN','RETAINED_THIRD_AUTH_PROVEN','RETAINED_FOURTH_BEGIN_PROVEN','RETAINED_FIFTH_STALE_PROVEN','RETAINED_BASELINE_PROVEN','VERSION_UPLOAD','VERSION_ACK','READY_PRIVATE','READINESS_CANARY_INTENT','READINESS_CANARY_PROVEN','READINESS_EXACT_VERSION','APP_DISPATCH_INTENT','APP_RESPONSE','TRACE','TRACE_LIMIT_REFUSED','SMOKE_STOP'];
 if(events.some((x,i)=>!allowed.includes(x.v.phase)||!Number.isFinite(x.at)||i&&x.at<events[i-1].at))fail('LOG_SCOPE');
 const get=n=>events.filter(x=>x.v.phase===n),one=n=>{const a=get(n);if(a.length!==1)fail('LOG_PHASE');return a[0].v;};
 const ready=one('READY_PRIVATE'),up=one('VERSION_UPLOAD'),ack=one('VERSION_ACK'),stop=one('SMOKE_STOP'),ci=one('READINESS_CANARY_INTENT'),cp=one('READINESS_CANARY_PROVEN'),cr=one('READINESS_EXACT_VERSION'),trace=one('TRACE'),limit=one('TRACE_LIMIT_REFUSED');
 if(ready.version!==SIX.version||ready.deployment!==SIX.deployment||ready.workerId!==first.OLD.worker||ready.databaseId!==first.OLD.database||up.attempt!==1||up.bundleDigest!==SIX.bundle||ack.version!==SIX.version||get('READINESS_CANARY_INTENT')[0].at!==entries[0].intent||get('READINESS_CANARY_PROVEN')[0].at!==entries[0].response||ci.number!==1||ci.correlation!==entries[0].trace||ci.applicationRequests!==0||cp.version!==SIX.version||cp.expected!==true||cp.cpuMs!==2||cp.wallMs!==2||cp.coldFirstAppProof!==false||cr.version!==SIX.version||cr.canaryCount!==1||cr.canaryQueries!==3||cr.coldFirstAppProof!==false||stop.code!=='T01_SMOKE_TRACE_LIMIT_NO_RETRY'||stop.dispatches!==2||stop.snapshots!==1||stop.groups!==2||stop.observed!==1||stop.telemetryQueries!==4||stop.retryAllowed!==false||events.at(-1).v.phase!=='SMOKE_STOP')fail('LOG_PIN');
 const a=get('APP_DISPATCH_INTENT'),b=get('APP_RESPONSE');
 if(a.length!==2||b.length!==2)fail('APP_COUNT');
 for(let i=0;i<2;i++){const c=entries[i+1],x=a[i],y=b[i],z=i?limit:trace;if(x.at!==c.intent||y.at!==c.response||x.v.number!==i+1||x.v.path!==c.path||x.v.method!==c.method||x.v.correlation!==c.trace||y.v.number!==i+1||y.v.method!==c.method||y.v.status!==200||y.v.tracePresent!==true||y.v.path!==c.path||z.correlation!==c.trace||z.version!==SIX.version||z.path!==c.path||z.status!==200||z.cpuMs!==c.cpu||z.wallMs!==c.wall)fail('APP_LOG');}
 return true;
}
function verifyTelemetry(t){
 if(t?.run?.accountId!==p.ACCOUNT||t.run.dry!==true||t.run.status!=='COMPLETED'||t.statistics?.abr_level!==undefined&&t.statistics.abr_level!==1||t.events?.count!==entries.length||t.events?.events?.length!==entries.length)fail('TELEMETRY');
 for(const c of entries){const rows=t.events.events.filter(x=>x.$workers?.event?.request?.headers?.['x-zs-t01-trace']===c.trace);if(rows.length!==1)fail('TRACE_COUNT');const x=rows[0],w=x.$workers,q=w.event.request;
 if(x.dataset!=='cloudflare-workers'||x.$metadata?.service!==p.NAME||x.$metadata?.type!=='cf-worker-event'||w.scriptName!==p.NAME||w.scriptVersion?.id!==SIX.version||w.eventType!=='fetch'||w.outcome!=='ok'||w.truncated===true||w.preview||q.url!==p.ORIGIN+c.path||q.method!==c.method||w.event.response?.status!==c.status||w.cpuTimeMs!==c.cpu||w.wallTimeMs!==c.wall)fail('TRACE');}return true;
}
function verifyVersion(v,now){const ex=v?.bindings?.find(b=>b.name==='T01_EXPIRES')?.text;const src=Buffer.from(v?.modules?.[0]?.content_base64??'','base64');if(!/^\d{13}$/.test(ex??'')||Number(ex)<SIX.start||Number(ex)>SIX.end||now<SIX.end||Number(ex)>=now||sha(src)!==SIX.bundle)fail('VERSION');p.verifyVersion(v,SIX.version,p.bindings(first.OLD.database,{T01_GATE:'not-read',T01_AUTH:'not-read',T01_AUDIT:'not-read'},Number(ex)),src);return true;}
function verifyHistory(x,newVersion){const hist=prior.slice().reverse();if(newVersion){if(prior.some(v=>v.version===newVersion))fail('NEW_VERSION');const id=h.verifyDeployment({deployments:[x?.deployments?.[0]]},newVersion);hist.unshift({version:newVersion,deployment:id});}return h.verifyFixedDeploymentHistory(x,hist);}
function verifyInventory(x,newVersion){return second.verifyVersionInventory(x,[...prior.map(v=>v.version),...(newVersion?[newVersion]:[])]);}
const bounds=[String(Math.floor(entries[1].intent/1000)-2+300),String(Math.ceil(entries[1].response/1000)+2+300)];
const rowsPlan=[...fourth.rowsPlan,{sql:first.rowsPlan[0].sql,params:bounds},{sql:"SELECT session_hash,challenge_hash,browser_hash,access_hash,subject_ciphertext,csrf_hash,expires_at,revoked_at,member_binding FROM app_liff_sessions WHERE challenge_hash IN (SELECT challenge_hash FROM app_liff_challenges WHERE expires_at BETWEEN CAST(? AS INTEGER) AND CAST(? AS INTEGER)) LIMIT 2",params:bounds},{sql:"SELECT browser_hash,session_hash,source,subject_fingerprint,started_at,last_used_at FROM app_session_windows WHERE session_hash IN (SELECT session_hash FROM app_liff_sessions WHERE challenge_hash IN (SELECT challenge_hash FROM app_liff_challenges WHERE expires_at BETWEEN CAST(? AS INTEGER) AND CAST(? AS INTEGER))) LIMIT 2",params:bounds}];
const counts=Object.freeze({...fourth.counts,app_auth_browsers:4,app_liff_challenges:4,app_liff_sessions:2,app_session_windows:2});
function verifyBaseline(result,actual=true){
 const [c,...rows]=result;if(result.length!==11||c?.length!==1||Object.keys(c[0]).length!==first.businessTables.length||first.businessTables.some((t,i)=>c[0]['n'+i]!==counts[t]))fail('BASELINE');
 const former=fourth.verifyBaseline([[Object.fromEntries(first.businessTables.map((t,i)=>['n'+i,fourth.counts[t]]))],...rows.slice(0,7)]);
 if(actual&&sha(JSON.stringify(former))!==sixthBase.DIAG.oldWitness)fail('OLD_WITNESS');
 return {...former,sixthAuthSha256:verifySixthRows(rows)};
}
function verifySixthRows(rows){
 const [one,two,three]=rows.slice(7,10);if([one,two,three].some(x=>!Array.isArray(x)||x.length!==1))fail('SIX_AUTH_ROWS');const [x,s,w]=[one[0],two[0],three[0]];
 if(!hex(x.browser_hash)||!hex(x.challenge_hash)||x.challenge_browser_hash!==x.browser_hash||rows.slice(0,3).some(r=>r[0].browser_hash===x.browser_hash||r[0].challenge_hash===x.challenge_hash)||x.revoked_at!==null||!within(x.challenge_expires,entries[1].intent,entries[1].response,300)||!within(x.claimed_at,entries[2].intent,entries[2].response)||!within(x.completed_at,entries[2].intent,entries[2].response)||x.completed_at<x.claimed_at||!Number.isSafeInteger(x.browser_expires)||x.browser_expires!==x.completed_at+3196800)fail('AUTH');
 if(!hex(s.session_hash)||!hex(s.access_hash)||!hex(s.csrf_hash)||typeof s.subject_ciphertext!=='string'||s.subject_ciphertext.length<16||s.subject_ciphertext.length>1024||s.challenge_hash!==x.challenge_hash||s.browser_hash!==x.browser_hash||s.revoked_at!==null||s.member_binding!=='T01-ADMIN'||!within(s.expires_at,entries[2].intent,entries[2].response,500))fail('SESSION');
 if(w.browser_hash!==s.browser_hash||w.session_hash!==s.session_hash||w.source!=='liff'||!hex(w.subject_fingerprint)||w.started_at!==x.completed_at||w.last_used_at!==w.started_at)fail('WINDOW');
 return sha(JSON.stringify([x,s,w]));
}
function verifyPreserved(rows,baseline,expectedState){
 if(!baseline||rows.length!==13)fail('PRESERVED_ROWS');
 const {sixthAuthSha256,...former}=baseline;
 fourth.verifyPreserved([...rows.slice(0,7),...rows.slice(10)],former,expectedState);
 if(verifySixthRows(rows)!==sixthAuthSha256)fail('SIX_AUTH_CHANGED');return true;
}
module.exports={verifyPreserved,SIX,entries,prior,window,verifyLog,verifyTelemetry,verifyVersion,verifyHistory,verifyInventory,verifyBaseline,counts,rowsPlan,countsPlan:first.countsPlan,emptyPlan:fourth.emptyPlan};
