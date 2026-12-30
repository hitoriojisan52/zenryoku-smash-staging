'use strict';
// Fixed prior new-transfer smoke: no old request retry, no mutation.
const p=require('../t01-transfer-provider/t01-transfer-provider-first-use.cjs'),crypto=require('node:crypto');
const OLD=Object.freeze({run:52824955939,offline:163519852397,job:163520132635,permit:8232385562,main:'131be163ed49c94441108f3d404cacc62c79da1b',candidate:p.CANDIDATE,fixtureId:p.fixtureId,worker:'b9e37ba2d118409ea2b4eb5b04523c0a',database:'87b18678-758a-4d34-a7a6-1a9e48305cd6',version:'303df034-42ef-489a-9dda-3c589549aa0e',deployment:'71dab2af-f727-4223-86b1-6d7f0e35aefc',bundle:'3ce2ff9a30c4790827164151bca45a9c9e517b587ab941a5189edea650fa54cb',batch:'088da100f4347ea3ed73be81b543e9edfbd9f4c7dee53adf306dbc7b326ba34d',trace:'14dbb9394976d106',start:Date.parse('2026-12-30T19:37:38.650Z'),end:Date.parse('2026-12-30T19:52:30.000Z'),authAt:Date.parse('2026-12-30T19:37:50.706Z')});
const fail=x=>{throw Error('T01_RETAINED_SMOKE_'+x)},hash=x=>crypto.createHash('sha256').update(x).digest('hex'),hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const window=p.telemetryQuery(OLD.start,OLD.end);
function verifyStopLog(log){
 if(typeof log!=='string'||Buffer.byteLength(log)>2*1024*1024)fail('LOG_SIZE');
 const lines=log.split(/\r?\n/).map(x=>x.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z /,''));
 const m=lines.filter(x=>x.startsWith('T01_SMOKE_PROVIDER ')).map(x=>JSON.parse(x.slice(19)));
 const one=(phase,test)=>{const a=m.filter(x=>x.phase===phase);if(a.length!==1||!test(a[0]))fail('LOG_PHASE');};
 one('CREATE_WORKER',x=>x.attempt===1);one('WORKER_ACK',x=>x.workerId===OLD.worker);
 one('CREATE_D1',x=>x.attempt===1);one('D1_ACK',x=>x.databaseId===OLD.database);
 one('ROLLBACK_PROBE',x=>x.attempt===1);one('INITIALIZE',x=>x.attempt===1&&x.statements===251&&x.batchDigest===OLD.batch);
 one('INIT_VERIFIED',x=>x.databaseId===OLD.database&&x.rowsRead===5337&&x.rowsWritten===510);
 one('VERSION_UPLOAD',x=>x.attempt===1&&x.bundleDigest===OLD.bundle&&x.workerId===OLD.worker&&x.databaseId===OLD.database);
 one('VERSION_ACK',x=>x.version===OLD.version);one('READY_PRIVATE',x=>x.workerId===OLD.worker&&x.databaseId===OLD.database&&x.version===OLD.version&&x.deployment===OLD.deployment);
 if(lines.filter(x=>x==='T01_TRANSFER_ADAPTER_OR_WITNESS_NO_RETRY').length!==1||m.some(x=>['TRACE','PDF_SMOKE_CPU_INTEGRITY_PASS_QUOTA_PENDING','PDF_SMOKE_RESULT_NOT_FULL_21_CASE'].includes(x.phase)))fail('STOP_LOG');
 return true;
}
function oldVersion(v,now){
 const ex=v?.bindings?.find(x=>x.name==='T01_EXPIRES')?.text;
 if(!/^\d{13}$/.test(ex??'')||Number(ex)>=now||Number(ex)<OLD.start||Number(ex)>OLD.end||now<OLD.end)fail('NOT_EXPIRED');
 const src=Buffer.from(v?.modules?.[0]?.content_base64??'','base64');if(hash(src)!==OLD.bundle)fail('BUNDLE');
 p.verifyVersion(v,OLD.version,p.bindings(OLD.database,{T01_GATE:'not-read',T01_AUTH:'not-read',T01_AUDIT:'not-read'},Number(ex)),src);return true;
}
function verifyTelemetry(t){
 if(t?.run?.accountId!==p.ACCOUNT||t.run.dry!==true||t.run.status!=='COMPLETED'||t.statistics?.abr_level!==undefined&&t.statistics.abr_level!==1||!Array.isArray(t.events?.events)||t.events.count!==1||t.events.events.length!==1)fail('TELEMETRY_SCOPE');
 const x=t.events.events[0],w=x.$workers,q=w?.event?.request;
 if(x.dataset!=='cloudflare-workers'||x.$metadata?.service!==p.NAME||x.$metadata?.type!=='cf-worker-event'||w?.scriptName!==p.NAME||w.scriptVersion?.id!==OLD.version||w.eventType!=='fetch'||w.outcome!=='ok'||w.truncated===true||w.preview||q?.headers?.origin!==p.ORIGIN||!Object.hasOwn(q?.headers??{},'authorization')||q.headers['x-zs-t01-trace']!==OLD.trace||q.url!==p.ORIGIN+'/d1-app/v1/auth/liff/challenge'||q.method!=='POST'||w.event.response?.status!==200||w.cpuTimeMs!==8||w.wallTimeMs!==101)fail('EVENT_MATCH');
 return true;
}
const bounds=[String(Math.floor(OLD.authAt/1000)-2+300),String(Math.ceil(OLD.authAt/1000)+2+300)];
const rowsPlan=[{sql:'SELECT b.browser_hash,b.expires_at AS browser_expires,b.revoked_at,c.challenge_hash,c.browser_hash AS challenge_browser_hash,c.expires_at AS challenge_expires,c.claimed_at,c.completed_at FROM app_auth_browsers b JOIN app_liff_challenges c ON c.browser_hash=b.browser_hash WHERE c.expires_at BETWEEN CAST(? AS INTEGER) AND CAST(? AS INTEGER) ORDER BY c.challenge_hash LIMIT 2',params:bounds}];
function digestRows(rows){
 if(!Array.isArray(rows)||rows.length!==1)fail('AUTH_ROWS');const x=rows[0];
 if(!hex(x.browser_hash)||!hex(x.challenge_hash)||x.challenge_browser_hash!==x.browser_hash||!Number.isSafeInteger(x.browser_expires)||!Number.isSafeInteger(x.challenge_expires)||x.challenge_expires<Number(bounds[0])||x.challenge_expires>Number(bounds[1])||x.browser_expires-x.challenge_expires!==3300||x.revoked_at!==null||x.claimed_at!==null||x.completed_at!==null)fail('AUTH_SHAPE');
 return hash(JSON.stringify([x.browser_hash,x.browser_expires,x.revoked_at,x.challenge_hash,x.challenge_browser_hash,x.challenge_expires,x.claimed_at,x.completed_at]));
}
const seedTables=Object.freeze({app_auth_attempts:0,app_auth_audit:0,app_auth_browsers:1,app_auth_sessions:0,app_entry_applications:0,app_entry_association_years:0,app_entry_capacity_copy_links:0,app_entry_capacity_mark_rows:0,app_entry_capacity_parts:0,app_entry_capacity_versions:0,app_entry_categories:0,app_entry_copy_originals:0,app_entry_document_operations:0,app_entry_friendship:0,app_entry_guidance_originals:0,app_entry_member_profiles:0,app_entry_menu_progress:0,app_entry_menu_sync:1,app_entry_notice_delivery:0,app_entry_notice_operations:0,app_entry_notice_settings:0,app_entry_operations:0,app_entry_originals:0,app_entry_player_claims:0,app_entry_players:0,app_entry_profile_operations:0,app_entry_rank_operations:0,app_entry_reward_receipts:0,app_entry_schedule_notice_delivery:0,app_entry_schedule_overrides:0,app_entry_shared_layouts:0,app_entry_submission_copies:0,app_entry_submission_marks:0,app_entry_tournament_operations:0,app_entry_tournaments:0,app_entry_upload_chunks:0,app_entry_upload_files:0,app_entry_upload_proofs:0,app_entry_upload_seals:0,app_entry_upload_sets:0,app_liff_challenges:1,app_liff_sessions:0,app_session_windows:0,app_setup_state:1,attendances:0,cash_audits:0,duty_teams:0,guest_links:0,ledger_rows:1,match_delete_archive_chunks:0,match_operation_audit:0,match_revision_chunks:0,match_sessions:0,members:2,operation_audit:2,participant_action_archive:0,payments:0,practice_delete_archive_chunks:0,practices:0,registration_requests:0,t01_isolated_fixture:1,team_memberships:0,visitor_decision_archive:0,visitor_requests:0,withdrawal_history:0});
const businessTables=Object.keys(seedTables);
const countsPlan=[{sql:'SELECT '+businessTables.map((t,i)=>'(SELECT COUNT(*) FROM '+t+') AS n'+i).join(','),params:[]}];
function verifyBaseline(result){const [c,r]=result??[];if(!Array.isArray(c)||c.length!==1||Object.keys(c[0]).length!==businessTables.length||businessTables.some((t,i)=>c[0]['n'+i]!==seedTables[t]))fail('BASELINE');return digestRows(r);}
function verifyPreserved(result,before){if(!hex(before)||!Array.isArray(result)||result.length!==1||digestRows(result[0])!==before)fail('OLD_AUTH_MUTATED');return true;}
module.exports={OLD,window,verifyStopLog,oldVersion,verifyTelemetry,rowsPlan,countsPlan,businessTables,seedTables,verifyBaseline,verifyPreserved};
