'use strict';
// Local exact proof design only; no provider credentials, mutation or transport.
const crypto=require('node:crypto'),base='../',first=require(base+'t01-transfer-retained/old-stop-proof.cjs'),third=require(base+'t01-transfer-cold-smoke/third-stop-proof.cjs'),p=require(base+'t01-transfer-retained/t01-transfer-retained-provider.cjs'),history=require(base+'t01-provider-execution.cjs'),second=require(base+'t01-transfer-history/second-stop-proof.cjs');
const plan=require('../../candidate/scripts/t01-transfer-plan.cjs'),load=require('../../candidate/scripts/t01-stage-load-evidence.cjs');
const FOURTH=Object.freeze({run:52837604470,offline:163562787281,job:163563357235,permit:8234306722,main:'9ede8d27d6d78b0071749e25f3bb259eef055637',candidate:'6e16a9e5f57f45ca46ddd08e29dac4e92d8aaf65',version:'e205d5ac-7fbd-4b37-bd20-cf1466f0f62d',deployment:'4f3f42b2-79eb-423d-bed6-e3de09b7e161',bundle:'abc783b31aa72c5a62d5aed9dceef4e7f806e0dfc64e845fb514be7fc7005858',start:Date.parse('2026-12-30T20:53:45.000Z'),end:Date.parse('2026-12-30T21:08:45.000Z'),uploadExpired:Date.parse('2026-12-30T21:10:47.000Z')});
const calls=[
 ['auth/liff/challenge','POST','0f9e427b6392612a',5,104,'20:54:08.142','20:54:08.366','20:54:24.631'],
 ['auth/liff/exchange','POST','6204c83cb8135361',7,245,'20:54:32.346','20:54:32.618','20:54:48.404'],
 ['auth/session','GET','523ad39aa9cc5e16',4,222,'20:54:59.155','20:54:59.412','20:55:36.104'],
 ['tournament-entry/upload-begin','POST','be2fb57dafa434ba',26,578,'20:55:43.974','20:55:44.719','20:56:21.382']
].map(([path,method,trace,cpu,wall,intent,response,seen])=>Object.freeze({path:'/d1-app/v1/'+path,method,trace,cpu,wall,intent:Date.parse('2026-12-30T'+intent+'Z'),response:Date.parse('2026-12-30T'+response+'Z'),seen:Date.parse('2026-12-30T'+seen+'Z')}));
const fail=x=>{throw Error('T01_FOURTH_'+x)},sha=x=>crypto.createHash('sha256').update(x).digest('hex'),hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),within=(n,a,b,offset=0)=>Number.isSafeInteger(n)&&n>=Math.floor(a/1000)-2+offset&&n<=Math.ceil(b/1000)+2+offset;
const prior=Object.freeze([...third.prior,{version:FOURTH.version,deployment:FOURTH.deployment}]);
function verifyLog(log){
 if(typeof log!=='string'||Buffer.byteLength(log)>2*1024*1024)fail('LOG_SIZE');
 const events=log.split(/\r?\n/).map(x=>/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z) T01_SMOKE_PROVIDER (.*)$/.exec(x)).filter(Boolean).map(x=>({at:Date.parse(x[1]),v:JSON.parse(x[2])}));
 if(events.some((x,i)=>!Number.isFinite(x.at)||i&&events[i-1].at>x.at))fail('LOG_ORDER');
 const allowed=['PROVIDER_STEP','QUOTA','RETAINED_THREE_VERSIONS_PROVEN','RETAINED_PRIOR_AUTH_PROVEN','RETAINED_SECOND_NO_INVOCATIONS_PROVEN','RETAINED_THIRD_AUTH_PROVEN','RETAINED_BASELINE_PROVEN','VERSION_UPLOAD','VERSION_ACK','READY_PRIVATE','APP_DISPATCH_INTENT','APP_RESPONSE','TRACE','TRACE_LIMIT_REFUSED','SMOKE_STOP'];if(events.some(x=>!allowed.includes(x.v.phase))||log.split(/\r?\n/).filter(x=>/^\S+ T01_SMOKE_TRACE_LIMIT_NO_RETRY$/.test(x)).length!==1)fail('LOG_SCOPE');
 const take=ph=>events.filter(x=>x.v.phase===ph),one=ph=>{const a=take(ph);if(a.length!==1)fail('LOG_PHASE');return a[0].v;};
 const retained=one('RETAINED_THREE_VERSIONS_PROVEN'),old=one('RETAINED_PRIOR_AUTH_PROVEN'),none=one('RETAINED_SECOND_NO_INVOCATIONS_PROVEN'),previous=one('RETAINED_THIRD_AUTH_PROVEN'),baseline=one('RETAINED_BASELINE_PROVEN');
 if(retained.workerId!==first.OLD.worker||retained.databaseId!==first.OLD.database||!same(retained.history,third.prior)||old.count!==1||old.cpuMs!==8||old.wallMs!==101||old.previousRequestResend!==false||none.count!==0||none.previousRequestResend!==false||previous.count!==1||previous.cpuMs!==15||previous.wallMs!==231||previous.previousRequestResend!==false||baseline.oldAuthRows!==2||baseline.fixtureRevision!==first.OLD.candidate||baseline.sourceRevision!==FOURTH.candidate||baseline.rowsRead!==527||baseline.rowsWritten!==0)fail('OLD_LOG');
 const ready=one('READY_PRIVATE'),upload=one('VERSION_UPLOAD'),ack=one('VERSION_ACK'),stop=one('SMOKE_STOP');
 if(ready.workerId!==first.OLD.worker||ready.databaseId!==first.OLD.database||ready.version!==FOURTH.version||ready.deployment!==FOURTH.deployment||upload.attempt!==1||upload.bundleDigest!==FOURTH.bundle||upload.workerId!==ready.workerId||upload.databaseId!==ready.databaseId||ack.version!==FOURTH.version||stop.dispatches!==4||stop.observed!==3||stop.groups!==4||stop.snapshots!==1||stop.telemetryQueries!==10||stop.retryAllowed!==false||stop.code!=='T01_SMOKE_TRACE_LIMIT_NO_RETRY'||events.at(-1)?.v.phase!=='SMOKE_STOP')fail('LOG_PIN');
 const a=take('APP_DISPATCH_INTENT'),r=take('APP_RESPONSE'),tr=[...take('TRACE'),...take('TRACE_LIMIT_REFUSED')];
 if(a.length!==4||r.length!==4||tr.length!==4||take('TRACE').length!==3||take('TRACE_LIMIT_REFUSED').length!==1)fail('LOG_COUNT');
 calls.forEach((c,i)=>{if(a[i].at!==c.intent||a[i].v.number!==i+1||a[i].v.path!==c.path||a[i].v.method!==c.method||a[i].v.correlation!==c.trace||r[i].at!==c.response||r[i].v.number!==i+1||r[i].v.status!==200||r[i].v.path!==c.path||r[i].v.method!==c.method||r[i].v.tracePresent!==true||tr[i].at!==c.seen||tr[i].v.correlation!==c.trace||tr[i].v.version!==FOURTH.version||tr[i].v.path!==c.path||tr[i].v.cpuMs!==c.cpu||tr[i].v.wallMs!==c.wall||tr[i].v.status!==200)fail('LOG_CALL');});
 return true;
}
function verifyTelemetry(t){
 if(t?.run?.accountId!==p.ACCOUNT||t.run.dry!==true||t.run.status!=='COMPLETED'||t.statistics?.abr_level!==undefined&&t.statistics.abr_level!==1||t.events?.count!==4||t.events?.events?.length!==4)fail('TELEMETRY');
 for(const c of calls){const a=t.events.events.filter(e=>e.$workers?.event?.request?.headers?.['x-zs-t01-trace']===c.trace);if(a.length!==1)fail('TELEMETRY_COUNT');const x=a[0],w=x.$workers,q=w.event.request;if(x.dataset!=='cloudflare-workers'||x.$metadata?.service!==p.NAME||x.$metadata?.type!=='cf-worker-event'||w.scriptName!==p.NAME||w.scriptVersion?.id!==FOURTH.version||w.eventType!=='fetch'||w.outcome!=='ok'||w.truncated===true||w.preview||q.headers?.origin!==p.ORIGIN||!Object.hasOwn(q.headers??{},'authorization')||q.url!==p.ORIGIN+c.path||q.method!==c.method||w.event.response?.status!==200||w.cpuTimeMs!==c.cpu||w.wallTimeMs!==c.wall)fail('TELEMETRY_CALL');}
 return true;
}
const uuid=x=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x??''),window=p.telemetryQuery(FOURTH.start,FOURTH.end),oldHistory=prior.slice().reverse();
function verifyVersion(v,now){const ex=v?.bindings?.find(x=>x.name==='T01_EXPIRES')?.text;if(!/^\d{13}$/.test(ex??'')||Number(ex)>=now||Number(ex)<FOURTH.start||Number(ex)>FOURTH.end||now<FOURTH.uploadExpired)fail('NOT_EXPIRED');const src=Buffer.from(v?.modules?.[0]?.content_base64??'','base64');if(sha(src)!==FOURTH.bundle)fail('BUNDLE');p.verifyVersion(v,FOURTH.version,p.bindings(first.OLD.database,{T01_GATE:'not-read',T01_AUTH:'not-read',T01_AUDIT:'not-read'},Number(ex)),src);return true;}
function verifyInventory(x,newVersion){const ids=prior.map(y=>y.version);if(newVersion!==undefined){if(!uuid(newVersion)||ids.includes(newVersion))fail('NEW_VERSION');ids.push(newVersion);}return second.verifyVersionInventory(x,ids);}
function verifyOldHistory(x){return history.verifyFixedDeploymentHistory(x,oldHistory);}
function verifyNewHistory(x,version){if(!uuid(version)||prior.some(y=>y.version===version))fail('NEW_VERSION');const id=history.verifyDeployment({deployments:[x?.deployments?.[0]]},version);return history.verifyFixedDeploymentHistory(x,[{version,deployment:id},...oldHistory]);}
const {snapshotDigest}=require('./fresh-pdf-plan.cjs');
const fixtureId='t01-fiction-'+sha(first.OLD.candidate).slice(0,12),oldPdf=plan.fixedPlan({fixtureId,year:2027},load.fixture()).actions[0].prepare[0].body;
const counts=Object.freeze({...first.seedTables,app_auth_browsers:3,app_liff_challenges:3,app_liff_sessions:1,app_session_windows:1,app_entry_upload_sets:1,app_entry_upload_files:1});
const bounds=[String(Math.floor(calls[0].intent/1000)-2+300),String(Math.ceil(calls[0].response/1000)+2+300)];
const rowsPlan=[...third.rowsPlan,{sql:first.rowsPlan[0].sql,params:bounds},
 {sql:"SELECT session_hash,challenge_hash,browser_hash,access_hash,subject_ciphertext,csrf_hash,expires_at,revoked_at,member_binding FROM app_liff_sessions WHERE challenge_hash IN (SELECT challenge_hash FROM app_liff_challenges WHERE expires_at BETWEEN CAST(? AS INTEGER) AND CAST(? AS INTEGER)) LIMIT 2",params:bounds},
 {sql:"SELECT browser_hash,session_hash,source,subject_fingerprint,started_at,last_used_at FROM app_session_windows WHERE session_hash IN (SELECT session_hash FROM app_liff_sessions WHERE challenge_hash IN (SELECT challenge_hash FROM app_liff_challenges WHERE expires_at BETWEEN CAST(? AS INTEGER) AND CAST(? AS INTEGER))) LIMIT 2",params:bounds},
 {sql:"SELECT upload_id,actor_member_id,target_id,purpose,expected_version,manifest_hash,created_at,expires_at,state FROM app_entry_upload_sets WHERE upload_id=? LIMIT 2",params:[oldPdf.uploadId]},
 {sql:"SELECT upload_id,file_no,kind,name,replace_version,split_count,size_bytes,expected_hash,chunk_count FROM app_entry_upload_files WHERE upload_id=? LIMIT 2",params:[oldPdf.uploadId]}];
function verifyBaseline(result){
 const [c,...r]=result;if(result.length!==8||c?.length!==1||Object.keys(c[0]).length!==first.businessTables.length||first.businessTables.some((t,i)=>c[0]['n'+i]!==counts[t]))fail('BASELINE');return verifyRows(r,'open');
}
function verifyRows(result,expectedState){
 const [one,two,three,sessions,windows,sets,files]=result;if(result.length!==7||[one,two,three,sessions,windows,sets,files].some(x=>!Array.isArray(x)||x.length!==1)||!['open','expired'].includes(expectedState))fail('ROWS');
 const old=[one,two].map((rows,i)=>{const r=rows[0],bounds=third.rowsPlan[i].params;
  if(!hex(r.browser_hash)||!hex(r.challenge_hash)||r.challenge_browser_hash!==r.browser_hash||!Number.isSafeInteger(r.browser_expires)||!Number.isSafeInteger(r.challenge_expires)||r.challenge_expires<Number(bounds[0])||r.challenge_expires>Number(bounds[1])||r.browser_expires-r.challenge_expires!==3300||r.revoked_at!==null||r.claimed_at!==null||r.completed_at!==null)fail('OLD_AUTH');
  return sha(JSON.stringify([r.browser_hash,r.browser_expires,r.revoked_at,r.challenge_hash,r.challenge_browser_hash,r.challenge_expires,r.claimed_at,r.completed_at]));});
 if(one[0].browser_hash===two[0].browser_hash||one[0].challenge_hash===two[0].challenge_hash||old[0]===old[1])fail('OLD_DUP');
 const x=three[0],s=sessions[0],w=windows[0],u=sets[0],f=files[0],meta=oldPdf.files[0];
 if(!hex(x.browser_hash)||!hex(x.challenge_hash)||x.challenge_browser_hash!==x.browser_hash||![one[0].browser_hash,two[0].browser_hash].every(v=>v!==x.browser_hash)||![one[0].challenge_hash,two[0].challenge_hash].every(v=>v!==x.challenge_hash)||x.revoked_at!==null||!within(x.challenge_expires,calls[0].intent,calls[0].response,300)||!within(x.claimed_at,calls[1].intent,calls[1].response)||x.completed_at!==x.claimed_at||!Number.isSafeInteger(x.browser_expires)||x.browser_expires<=x.challenge_expires)fail('CLAIMED_AUTH');
 if(!hex(s.session_hash)||!hex(s.access_hash)||!hex(s.csrf_hash)||typeof s.subject_ciphertext!=='string'||s.subject_ciphertext.length<16||s.subject_ciphertext.length>1024||s.challenge_hash!==x.challenge_hash||s.browser_hash!==x.browser_hash||s.revoked_at!==null||s.member_binding!=='T01-ADMIN'||!within(s.expires_at,calls[1].intent,calls[1].response,500))fail('SESSION');
 if(w.browser_hash!==s.browser_hash||w.session_hash!==s.session_hash||w.source!=='liff'||!hex(w.subject_fingerprint)||w.started_at!==x.claimed_at||!within(w.last_used_at,calls[3].intent,calls[3].response))fail('WINDOW');
 if(u.upload_id!==oldPdf.uploadId||u.actor_member_id!=='T01-ADMIN'||u.target_id!==oldPdf.tournamentId||u.purpose!==oldPdf.purpose||u.expected_version!==oldPdf.expectedVersion||!hex(u.manifest_hash)||!within(u.created_at,calls[3].intent,calls[3].response)||u.expires_at!==u.created_at+900||u.state!==expectedState)fail('UPLOAD');
 if(f.upload_id!==u.upload_id||f.file_no!==meta.fileNo||f.kind!==meta.kind||f.name!==meta.name||f.replace_version!==meta.replaceVersion||f.split_count!==meta.splitCount||f.size_bytes!==meta.sizeBytes||f.expected_hash!==meta.contentHash||f.chunk_count!==Math.ceil(meta.sizeBytes/plan.CHUNK))fail('FILE');
 return {oldAuth:old,claimedAuth:sha(JSON.stringify([x,s,w])),upload:sha(JSON.stringify([{...u,state:'open'},f])),snapshotDigest:snapshotDigest(u,f),uploadId:u.upload_id,expiresAt:u.expires_at};
}
const emptyPlan=['app_entry_upload_chunks','app_entry_upload_proofs','app_entry_upload_seals'].map(t=>({sql:'SELECT COUNT(*) n FROM '+t+' WHERE upload_id=?',params:[oldPdf.uploadId]}));
function verifyPreserved(result,baseline,expectedState){
 if(!baseline||!same(verifyRows(result.slice(0,7),expectedState),baseline)||result.length!==10||result.slice(7).some(x=>x?.length!==1||x[0].n!==0))fail('PRESERVATION');return true;
}
module.exports={FOURTH,calls,prior,window,counts,fixtureId,oldPdf,rowsPlan,countsPlan:first.countsPlan,emptyPlan,verifyLog,verifyTelemetry,verifyVersion,verifyInventory,verifyOldHistory,verifyNewHistory,verifyBaseline,verifyPreserved};
