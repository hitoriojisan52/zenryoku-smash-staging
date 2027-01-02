import {parkingParticipantWitness} from './parking-audit-witness.mjs';
import {effectiveDutySql} from './effective-role.mjs';
import {developerAuthorized,developerFence} from './developer-authority.mjs';
/** Native participation candidate, deliberately NOT mounted until full
 * accounting coupling and standard UI are ready. No schema or live writes.
 * db must be the BFF session-fenced binding, not a public caller's identity. */
import {ScheduleWriteError,appNativeNowJst,appNativeHashRequest,appNativeLookupOperation} from './schedule-add.mjs';
import {nativeFee,planLedgerDelta,compareNativeParticipant,numberNativeParticipants,compareNativeRoster} from './participation-ledger.mjs';
const fail=(code,detail)=>{throw new ScheduleWriteError(code,detail);};
const exact=(b,k)=>{if(!b||Array.isArray(b)||Object.keys(b).length!==k.length||k.some(x=>!Object.hasOwn(b,x)))fail('invalid_input');};
const idOk=x=>typeof x==='string'&&/^PR-[A-Za-z0-9_-]{8,96}$/.test(x);
const subjectOk=x=>typeof x==='string'&&/^U[0-9a-f]{32}$/i.test(x);
const opOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{12,80}$/.test(x);
const categories=['member','student','visitor','duty','shuttle'];
const norm=x=>typeof x==='string'?x.normalize('NFKC').replace(/[\s\u00a0\u3000]+/g,''):'';
const kanaOk=x=>x.length<=100&&(!x||/^[ァ-ヶー・]+$/.test(x));
const personOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{3,100}$/.test(x);
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const duty=db=>"(m.is_admin=1 OR "+effectiveDutySql(db.pinAuthorityEnabled===true)+")";
const guard=(db,s,...v)=>q(db,"SELECT CASE WHEN ("+s+") THEN 1 ELSE json_extract('PARTICIPATION_GUARD_FAILED','$.ok') END AS authorized",...v);
const identity=(db,sub,id,privileged=false)=>guard(db,"EXISTS(SELECT 1 FROM members m WHERE m.line_user_id=? AND m.member_id=? AND m.active=1"+(privileged?" AND "+duty(db):"")+")",sub,id);
async function actor(db,sub,privileged=false){
 if(!subjectOk(sub))fail('forbidden');
 const m=await q(db,"SELECT m.member_id,m.display_name,m.name_kana,m.is_admin,"+duty(db)+" AS can_manage FROM members m WHERE m.line_user_id=? AND m.active=1",sub).first();
 if(!m?.member_id||privileged&&m.can_manage!==1)fail('forbidden');
 return m;
}
async function batch(db,stmts,write=false){
 let out;try{out=await db.batch(stmts);}catch{fail(write?'result_unknown':'unavailable');}
 if(!Array.isArray(out)||out.length!==stmts.length||out.some(x=>x?.success!==true||x.results?.some(y=>Object.hasOwn(y,'authorized')&&y.authorized!==1)))fail(write?'result_unknown':'unavailable');
 return out;
}
const rows=x=>{if(!Array.isArray(x?.results))fail('unavailable');return x.results;};
// A created match has its own frozen roster. Incomplete archival work still blocks changes.
const match="EXISTS(SELECT 1 FROM match_delete_archive_chunks x WHERE x.practice_id=p.practice_id AND x.status<>'completed')";
const openLedger="EXISTS(SELECT 1 FROM ledger_rows l WHERE l.practice_id=p.practice_id AND l.row_id='P-'||p.practice_id AND l.kind='practice' AND l.status='open' AND l.publish_operation_id=p.confirm_operation_id)";
const ledgerValid="(SELECT COUNT(*) FROM ledger_rows l WHERE l.practice_id=p.practice_id AND l.kind='practice')=1 AND EXISTS(SELECT 1 FROM ledger_rows l WHERE l.practice_id=p.practice_id AND l.row_id='P-'||p.practice_id AND l.kind='practice' AND l.ledger_date=p.practice_date AND l.publish_operation_id=p.confirm_operation_id)";
const dates="SELECT p.*,CASE WHEN "+match+" THEN 1 ELSE 0 END AS match_locked,CASE WHEN "+openLedger+" AND "+ledgerValid+" THEN 0 ELSE 1 END AS finance_locked,CASE WHEN "+ledgerValid+" THEN 1 ELSE 0 END AS finance_valid,(SELECT l.status FROM ledger_rows l WHERE l.row_id='P-'||p.practice_id) AS finance_status FROM practices p WHERE p.enabled=1";

// The read-only viewer never returns confirmed dates other than today. Keep missing ledger rows and past open rows exactly as before.
const viewDates=dates+" AND (p.practice_date=? OR NOT EXISTS(SELECT 1 FROM ledger_rows l WHERE l.row_id='P-'||p.practice_id AND l.status='confirmed'))";

// A confirmed ledger is only an exception for rejection of a pending request.
// No attendance/payment is permitted even on another date; the write batch
// checks that absence again. Invalid accounting links remain fail-closed.
function checkFinance(p,pendingReject=false){
 if(p.finance_locked&&!(pendingReject&&p.finance_valid===1&&p.finance_status==='confirmed'))fail('conflict',p.finance_valid===1&&p.finance_status==='confirmed'?'FINANCE_CONFIRMED':'FINANCE_STATE');
}
const ledgerForPendingReject="("+openLedger+" OR EXISTS(SELECT 1 FROM ledger_rows l WHERE l.row_id='P-'||p.practice_id AND l.status='confirmed'))";
// Display-only consumers do not expose or act on the computed lock flags.
// Retain the original inner query and its predicates/dependency resolution;
// SQLite prunes the two unused computed projections, not the proxy filter.
const dateDisplayProjection=(inner,order)=>"SELECT p.practice_id,p.practice_date,p.place,p.start_time,p.end_time,p.hours,p.remark,p.version FROM ("+inner+") p"+order;
function dateDisplayRow(p){
 if(!idOk(p.practice_id)||!/^\d{4}-\d\d-\d\d$/.test(p.practice_date)||!Number.isSafeInteger(p.version)||![2,3,4].includes(p.hours))fail('unavailable');
 return {practiceId:p.practice_id,date:p.practice_date,place:p.place,startTime:p.start_time,endTime:p.end_time,hours:p.hours,enabled:true,remark:p.remark,version:p.version};
}
function dateRow(p){
 if(![0,1].includes(p.match_locked)||![0,1].includes(p.finance_locked))fail('unavailable');
 return dateDisplayRow(p);
}
function checkAttendance(a){
 if(!a||!categories.includes(a.category)||![0,1].includes(a.attending)||!Number.isSafeInteger(a.version)||a.version<0||typeof a.remark!=='string')fail('unavailable');
}
// Read-only audit projection: restrict the aggregation to the current request's
// attendance keys. The latest receipt still uses rowid, not the report clock.
// CROSS JOIN keeps the audit scan outside the scoped key lookup; no new index,
// persistent cache, schema change or relaxed authorization is required.
// Membership prefilter avoids joining every historical audit to every scoped key; the audit scan itself remains.
const historyJoin=(scope,management=false)=>" LEFT JOIN (WITH scoped AS MATERIALIZED (SELECT a.practice_id||'|'||a.participant_id AS target_id,a.participant_id FROM attendances a JOIN practices p ON p.practice_id=a.practice_id WHERE "+scope+"), grouped AS MATERIALIZED (SELECT s.target_id,s.participant_id,MIN(o.timestamp_raw) FILTER (WHERE (o.operation='attendance.submit' AND o.actor_member_id=s.participant_id OR o.operation='attendance.proxy')) AS first_report,MAX(o.timestamp_raw) FILTER (WHERE (o.operation='attendance.submit' AND o.actor_member_id=s.participant_id OR o.operation='attendance.proxy')) AS last_report,MAX(o.rowid) AS latest_id FROM operation_audit o CROSS JOIN scoped s ON s.target_id=o.target_id WHERE o.operation IN ('attendance.submit','attendance.proxy','participant.change') AND o.target_id IN (SELECT target_id FROM scoped) GROUP BY s.target_id,s.participant_id) SELECT g.*,o.result_json"+(management?",o.rowid AS event_id,o.timestamp_raw AS event_at,o.actor_member_id AS event_actor,o.operation AS event_operation":"")+" FROM grouped g JOIN operation_audit o ON o.rowid=g.latest_id) hist ON hist.target_id=a.practice_id||'|'||a.participant_id AND hist.participant_id=a.participant_id";
// A version-bound receipt distinguishes an explicit future absence from undecided
// without guessing from the attendance boolean or looking across registrations.
const latestAttendanceDecision=target=>"SELECT o.rowid FROM operation_audit o WHERE o.target_id="+target+" AND o.operation IN ('attendance.submit','attendance.proxy','participant.change') ORDER BY o.rowid DESC LIMIT 1";
function priorSelfReportStatus(old,decision,practiceDate,today){
 if(old.attending===1)return 'attend';
 if(practiceDate<=today)return 'absent';
 let a;try{a=JSON.parse(decision?.result_json).response;}catch{return null;}
 if(a?.version!==old.version||a.attending!==false)return null;
 if(a.attendanceStatus==='undecided')return a.autoAbsentOn===practiceDate?'undecided':null;
 return a.attendanceStatus==='absent'?'absent':null;
}
const historyStamps="hist.first_report,hist.last_report";
const historyUndecided="(CASE WHEN json_extract(hist.result_json,'$.response.attendanceStatus')='undecided' AND json_extract(hist.result_json,'$.response.version')=a.version AND json_extract(hist.result_json,'$.response.autoAbsentOn')=p.practice_date THEN 1 ELSE 0 END)=1 AND a.attending=0 AND a.category<>'visitor'";
// Undecided is an explicit, version-bound decision in the atomic attendance receipt.
 // Its financial value is always attending=0; the server JST date makes the
 // effective state absent from midnight even if a scheduled event is delayed.
 // Latest self-submission + exact row version prevents an older decision from
 // resurfacing after an edit or a deletion and re-registration.
const undecided="COALESCE((SELECT CASE WHEN json_extract(o.result_json,'$.response.attendanceStatus')='undecided' AND json_extract(o.result_json,'$.response.version')=a.version AND json_extract(o.result_json,'$.response.autoAbsentOn')=p.practice_date THEN 1 ELSE 0 END FROM operation_audit o WHERE o.operation IN ('attendance.submit','attendance.proxy','participant.change') AND o.target_id=a.practice_id||'|'||a.participant_id ORDER BY o.rowid DESC LIMIT 1),0)=1 AND a.attending=0 AND a.category<>'visitor'";
const paid="EXISTS(SELECT 1 FROM payments y WHERE y.practice_id=a.practice_id AND y.participant_id=a.participant_id AND y.completed=1)";
const pending="EXISTS(SELECT 1 FROM participant_action_archive x WHERE x.participant_id=a.participant_id AND x.status<>'completed')";
const done=data=>({ok:true,data});

// Shared create-only transaction; management access uses the same live role as participant edits.
const proxyOp='attendance.proxy';
const proxyAuthority='participant-management-v1';
async function proxyActor(db,sub,developerEnabled,managed){
 if(managed)return actor(db,sub,true);
 if(developerEnabled!==true)fail('forbidden');
 const m=await actor(db,sub,true);
 if(!await developerAuthorized(db,sub,m.member_id))fail('forbidden');
 return m;
}
const proxyFence=(db,sub,id,managed)=>managed?identity(db,sub,id,true):developerFence(db,sub,id);
const proxyDates=dates+" AND p.practice_date>=? AND NOT "+match+" AND "+openLedger+" AND "+ledgerValid;
const proxyMemberSql=db=>"SELECT m.member_id,m.display_name,m.name_kana,"+duty(db)+" AS can_manage FROM members m WHERE m.active=1 AND NOT EXISTS(SELECT 1 FROM attendances a WHERE a.practice_id=? AND a.participant_id=m.member_id) AND NOT EXISTS(SELECT 1 FROM payments y WHERE y.practice_id=? AND y.participant_id=m.member_id) AND NOT EXISTS(SELECT 1 FROM participant_action_archive x WHERE x.participant_id=m.member_id AND x.status<>'completed')";
function proxyReceipt(a,actorId,opId){
 if(a?.operation!==proxyOp||a.actor_member_id!==actorId)return null;
 let v;try{v=JSON.parse(a.result_json);}catch{return null;}
 const s=v?.response;
 return /^[a-f0-9]{64}$/.test(v?.requestHash||'')&&s?.operationId===opId&&s.actorMemberId===actorId&&idOk(s.practiceId)&&personOk(s.participantId)&&s.version===0&&s.action==='create'&&a.target_id===s.practiceId+'|'+s.participantId?v:null;
}
export async function readProxyAttendanceCandidates({db,verifiedLineSubject:sub,body:b,developerEnabled,now}={},managed=false){
 exact(b,['practiceId']);if(b.practiceId!==''&&!idOk(b.practiceId))fail('invalid_input');
 const a=await proxyActor(db,sub,developerEnabled,managed),today=appNativeNowJst(now);
 const stmts=[proxyFence(db,sub,a.member_id,managed),q(db,dateDisplayProjection(proxyDates,' ORDER BY p.practice_date,p.start_time,p.practice_id'),today)];
 if(b.practiceId)stmts.push(q(db,proxyMemberSql(db)+' ORDER BY m.name_kana,m.display_name,m.member_id LIMIT 1001',b.practiceId,b.practiceId));
 const out=await batch(db,stmts),practices=rows(out[1]),selected=practices.find(x=>x.practice_id===b.practiceId);
 if(b.practiceId&&!selected)fail('not_found');
 const candidates=b.practiceId?rows(out[2]):[];
 if(candidates.length>1000||candidates.some(m=>!personOk(m.member_id)||typeof m.display_name!=='string'||![0,1].includes(m.can_manage)))fail('unavailable');
 return done({today,practiceId:b.practiceId,practices:practices.map(dateDisplayRow),members:candidates.map(m=>({memberId:m.member_id,name:m.display_name,nameKana:m.name_kana||'',canChooseDuty:m.can_manage===1})),canChooseUndecided:!!selected&&selected.practice_date>today});
}
export async function addProxyAttendance({db,verifiedLineSubject:sub,body:b,developerEnabled,auditHmacKey,now}={},managed=false){
 exact(b,['operationId','practiceId','practiceVersion','participantId','attendanceStatus','category','memo']);
 if(!opOk(b.operationId)||!idOk(b.practiceId)||!personOk(b.participantId)||!Number.isSafeInteger(b.practiceVersion)||b.practiceVersion<0||!['attend','undecided','absent'].includes(b.attendanceStatus)||!['member','student','duty','shuttle'].includes(b.category)||b.attendanceStatus!=='attend'&&b.category!=='member'||typeof b.memo!=='string'||b.memo.length>200||/[\u0000-\u001f]/.test(b.memo))fail('invalid_input');
 const a=await proxyActor(db,sub,developerEnabled,managed),today=appNativeNowJst(now),target=b.practiceId+'|'+b.participantId,at=now.toISOString(),status=b.attendanceStatus;
 const hash=await appNativeHashRequest(auditHmacKey,[proxyOp,a.member_id,target,b.practiceVersion,status,b.category,b.memo]);
 const prior=await appNativeLookupOperation(db,b.operationId);
 if(prior){const v=proxyReceipt(prior,a.member_id,b.operationId);if(!v||v.requestHash!==hash)fail('conflict','OPERATION_MISMATCH');return done(v.response);}
 const p=await q(db,dates+' AND p.practice_id=? AND p.practice_date>=?',b.practiceId,today).first();
 if(!p)fail('not_found');checkFinance(p);if(p.match_locked)fail('conflict','ARCHIVE_IN_PROGRESS');if(p.version!==b.practiceVersion)fail('conflict','VERSION_CHANGED');
 if(status==='undecided'&&p.practice_date<=today)fail('invalid_input','UNDECIDED_TODAY');
 const m=await q(db,proxyMemberSql(db)+' AND m.member_id=?',b.practiceId,b.practiceId,b.participantId).first();
 if(!m)fail('conflict','VERSION_CHANGED');
 if(b.category==='duty'&&m.can_manage!==1)fail('conflict','DUTY_CATEGORY');
 const response={operationId:b.operationId,practiceId:b.practiceId,participantId:b.participantId,actorMemberId:a.member_id,version:0,action:'create',attending:status==='attend',attendanceStatus:status,category:b.category,reportedAt:at,...(status==='undecided'?{autoAbsentOn:p.practice_date}:{})};
 // The same transaction fences the current manager role and writes the signed
 // authority witness. Existing developer receipts keep their original shape.
 const authority=managed?{authority:proxyAuthority,authorityMac:await appNativeHashRequest(auditHmacKey,[proxyAuthority,b.operationId,a.member_id,target,at,status,b.category,response.autoAbsentOn??null,hash])}:{};
 const stmts=[proxyFence(db,sub,a.member_id,managed),
 guard(db,"EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2) AND EXISTS(SELECT 1 FROM practices p WHERE p.practice_id=? AND p.enabled=1 AND p.practice_date>=? AND (?<>'undecided' OR p.practice_date>?) AND p.version=? AND NOT "+match+" AND "+openLedger+" AND "+ledgerValid+") AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?)",b.practiceId,today,status,today,b.practiceVersion,b.operationId),
 guard(db,"EXISTS(SELECT 1 FROM ("+proxyMemberSql(db)+") candidate WHERE candidate.member_id=? AND candidate.display_name=? AND candidate.name_kana IS ? AND (?<>'duty' OR candidate.can_manage=1))",b.practiceId,b.practiceId,b.participantId,m.display_name,m.name_kana,b.category),
 q(db,"INSERT INTO attendances(practice_id,participant_id,display_name,name_kana,category,attending,remark,version,registered_by_member_id) VALUES(?,?,?,?,?,?,?,0,?)",b.practiceId,b.participantId,m.display_name,m.name_kana||'',b.category,status==='attend'?1:0,b.memo,a.member_id),
 guard(db,'changes()=1'),
 q(db,"INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'attendance.proxy',?,?,?,?)",b.operationId,a.member_id,at,target,JSON.stringify({requestHash:hash,response,...authority})),
 guard(db,'changes()=1')];
 await batch(db,stmts,true);return done(response);
}
export async function lookupProxyAttendance({db,verifiedLineSubject:sub,body:b,developerEnabled}={},managed=false){
 exact(b,['operationId']);if(!opOk(b.operationId))fail('invalid_input');
 const a=await proxyActor(db,sub,developerEnabled,managed),v=proxyReceipt(await appNativeLookupOperation(db,b.operationId),a.member_id,b.operationId);
 return done(v?{status:'committed',result:v.response}:{status:'unknown'});
}

// A denied decision is retained for administrator correction/audit, but
// no longer represents a member's current parking request. No denial is exposed.
const isParkingWanted=decision=>decision==='pending'||decision==='allowed';
// Only saved attending + active requests get a parking status. Stale/reopened/unknown confirmation is not green.
export function ownParkingDisplayStatus(p,a,wanted,decision){
 if(p?.parking_enabled!==1||!wanted||!isParkingWanted(decision)||a?.attending!==1||a.undecided===1)return null;
 return p.parking_open===0&&p.parking_confirmed===1&&decision==='allowed'?'allowed':'pending';
}
export async function readAttendanceMine({db,verifiedLineSubject:sub,body,now}={}){
 exact(body,[]);const m=await actor(db,sub),today=appNativeNowJst(now);
 const scope="a.participant_id=? AND p.enabled=1 AND p.practice_date>=?",args=[m.member_id,today];
 const b=await batch(db,[identity(db,sub,m.member_id),q(db,dates+' AND p.practice_date>=? ORDER BY p.practice_date,p.practice_id',today),
 q(db,"SELECT a.*,"+historyStamps+",CASE WHEN ("+historyUndecided+") AND p.practice_date>? THEN 1 ELSE 0 END AS undecided,CASE WHEN "+paid+" THEN 1 ELSE 0 END AS paid,CASE WHEN ("+paid+" AND a.attending=0) OR "+pending+" THEN 1 ELSE 0 END AS blocked FROM attendances a JOIN practices p ON p.practice_id=a.practice_id "+historyJoin(scope)+" WHERE "+scope,today,...args,...args),
 q(db,"SELECT COUNT(*) AS n FROM participant_action_archive WHERE participant_id=? AND status<>'completed'",m.member_id)]);
 const practices=rows(b[1]), answers=rows(b[2]),blocked=rows(b[3])[0]?.n;
 if(!Number.isSafeInteger(blocked))fail('unavailable');
 const parkingPracticeIds=practices.filter(p=>p.parking_enabled===1).map(p=>p.practice_id);
 const ownParking=new Map();
 if(parkingPracticeIds.length){
  const [,out]=await batch(db,[identity(db,sub,m.member_id),q(db,"SELECT r.practice_id,r.decision FROM practice_parking_requests r JOIN practices p USING(practice_id) WHERE p.parking_enabled=1 AND p.enabled=1 AND r.participant_id=? AND r.practice_id IN (SELECT value FROM json_each(?))",m.member_id,JSON.stringify(parkingPracticeIds))]);
  for(const r of rows(out))ownParking.set(r.practice_id,r.decision);
 }
 const byPractice=new Map();for(const a of answers){checkAttendance(a);if(a.category==='visitor')fail('unavailable');if(!byPractice.has(a.practice_id))byPractice.set(a.practice_id,a);}
 return done({memberName:m.display_name,today,practices:practices.map(dateRow),answers:practices.map(p=>{
 const a=byPractice.get(p.practice_id);
 const parkingDecision=ownParking.get(p.practice_id);
 const wantParking=!!a&&(a.attending===1||a.undecided===1)&&isParkingWanted(parkingDecision);
 const parking=p.parking_enabled===1?{parking:{open:p.parking_open===1,wanted:wantParking,state:wantParking?parkingDecision:null,
  displayStatus:ownParkingDisplayStatus(p,a,wantParking,parkingDecision)}}:{};
 const feeCategories=['member','student','shuttle',...(m.can_manage===1||a?.category==='duty'?['duty']:[])];
 const feeByCategory=Object.fromEntries(feeCategories.map(category=>[category,nativeFee(category,p.hours)]));
 return {practiceId:p.practice_id,feeByCategory,...parking,registered:!!a,attending:a?a.attending===1:true,attendanceStatus:a?(a.undecided===1?'undecided':a.attending===1?'attend':'absent'):'unanswered',canChooseUndecided:p.practice_date>today,category:a?.category||'member',categoryLocked:!!(a&&(a.paid===1||a.category==='duty'&&m.can_manage!==1)),memo:a?.remark||'',version:a?.version??null,reportedAt:a?.first_report??null,lastReportedAt:a?.last_report??null,participationLocked:p.participation_locked===1,locked:!!(p.participation_locked||p.match_locked||p.finance_locked||blocked||a?.blocked)};
 })});
}
// Management-only current registration event. A version-0 create starts the
// current cycle; if a later delete exists, do not present the old cycle.
const registrationDelete=target=>"SELECT MAX(rowid) FROM operation_audit WHERE target_id="+target+" AND operation='participant.change' AND json_extract(result_json,'$.response.action')='delete'";
const registrationCreation=target=>"SELECT MAX(x.rowid) FROM operation_audit x WHERE x.target_id="+target+" AND x.operation IN ('attendance.submit','attendance.proxy') AND json_extract(x.result_json,'$.response.action')='create' AND json_extract(x.result_json,'$.response.version')=0 AND x.rowid>COALESCE(("+registrationDelete("x.target_id")+"),0)";
const managedCreateJoin=" LEFT JOIN operation_audit c ON a.category<>'visitor' AND c.rowid=("+registrationCreation("hist.target_id")+")";
const managedVisitorJoin=" LEFT JOIN visitor_requests vr ON a.category='visitor' AND vr.request_id=(SELECT CASE WHEN COUNT(*)=1 THEN MAX(v.request_id) END FROM visitor_requests v WHERE v.practice_id=a.practice_id AND v.participant_id=a.participant_id AND v.status='approved') LEFT JOIN participant_action_archive vx ON a.category='visitor' AND vx.rowid=(SELECT MAX(x.rowid) FROM participant_action_archive x WHERE x.practice_id=a.practice_id AND x.participant_id=a.participant_id AND x.action='edit' AND x.status='completed')";
const managedHistorySelect=",CASE WHEN a.category='visitor' THEN vr.reviewed_at_raw ELSE c.timestamp_raw END AS managed_registered_at,c.operation_id AS managed_registration_id,reg.display_name AS managed_registered_name,CASE WHEN a.category='visitor' THEN vx.created_at_raw WHEN hist.event_id>COALESCE(c.rowid,0) AND json_extract(hist.result_json,'$.response.action')='edit' AND json_extract(hist.result_json,'$.response.version')=a.version THEN hist.event_at END AS managed_updated_at,upd.display_name AS managed_updated_name";
const managedNameJoins=" LEFT JOIN members reg ON reg.member_id=CASE WHEN a.category='visitor' THEN vr.reviewed_by_member_id ELSE c.actor_member_id END LEFT JOIN members upd ON upd.member_id=CASE WHEN a.category='visitor' THEN vx.actor_member_id ELSE hist.event_actor END";
export async function readParticipantList({db,verifiedLineSubject:sub,body,participationEnabled=false,now=new Date()}={},viewOnly=false){
 exact(body,['practiceId']);if(body.practiceId!==''&&!idOk(body.practiceId))fail('invalid_input');
 const m=await actor(db,sub,!viewOnly),today=appNativeNowJst(now);
 const selected=viewOnly?"COALESCE(NULLIF(?,''),(SELECT p.practice_id FROM practices p JOIN ledger_rows l ON l.row_id='P-'||p.practice_id WHERE p.enabled=1 AND p.practice_date>=? AND (l.status<>'confirmed' OR p.practice_date=?) ORDER BY p.practice_date,p.start_time,p.practice_id LIMIT 1),'')":"COALESCE(NULLIF(?,''),(SELECT practice_id FROM practices WHERE enabled=1 ORDER BY practice_date DESC,practice_id DESC LIMIT 1))";
 const scope="p.enabled=1 AND a.practice_id="+selected,args=[body.practiceId,...(viewOnly?[today,today]:[])];
 const b=await batch(db,[identity(db,sub,m.member_id,!viewOnly),q(db,(viewOnly?viewDates:dates)+' ORDER BY p.practice_date,p.practice_id',...(viewOnly?[today]:[])),
 q(db,"SELECT a.*,"+historyStamps+",CASE WHEN ("+historyUndecided+") AND p.practice_date>? THEN 1 ELSE 0 END AS undecided,CASE WHEN "+paid+" THEN 1 ELSE 0 END AS paid,CASE WHEN a.category<>'visitor' THEN m.display_name ELSE NULL END AS current_name,CASE WHEN a.category<>'visitor' THEN m.name_kana ELSE NULL END AS current_kana,CASE WHEN a.category<>'visitor' THEN m.line_user_id ELSE NULL END AS line_id,(SELECT CASE WHEN COUNT(*)=1 THEN MAX(reviewed_at_raw) ELSE NULL END FROM visitor_requests v WHERE v.practice_id=a.practice_id AND v.participant_id=a.participant_id AND v.status='approved') AS visitor_registered,(SELECT MAX(created_at_raw) FROM participant_action_archive x WHERE x.practice_id=a.practice_id AND x.participant_id=a.participant_id AND x.action='edit' AND x.status='completed') AS last_edit"+(viewOnly?"":managedHistorySelect)+" FROM attendances a JOIN practices p ON p.practice_id=a.practice_id LEFT JOIN members m ON m.member_id=a.participant_id AND m.active=1"+historyJoin(scope,!viewOnly)+(viewOnly?"":managedCreateJoin+managedVisitorJoin+managedNameJoins)+" WHERE "+scope,today,...args,...args)]);
 const practices=rows(b[1]),eligible=practices.filter(p=>p.finance_status!=='confirmed'||p.practice_date===today),id=body.practiceId||(viewOnly?eligible.filter(p=>p.practice_date>=today).sort((a,b)=>a.practice_date.localeCompare(b.practice_date)||a.start_time.localeCompare(b.start_time)||a.practice_id.localeCompare(b.practice_id))[0]?.practice_id:practices.at(-1)?.practice_id)||'',p=practices.find(x=>x.practice_id===id);
 if(viewOnly&&id&&!eligible.some(x=>x.practice_id===id))fail('not_found');
 if(id&&!p)fail('not_found');
 const parkingMap=new Map();
 if(p?.parking_enabled===1){
  const [,pks]=await batch(db,[identity(db,sub,m.member_id,!viewOnly),q(db,"SELECT r.participant_id,r.decision FROM practice_parking_requests r JOIN practices p USING(practice_id) WHERE r.practice_id=? AND p.parking_enabled=1 AND p.enabled=1 AND r.decision IN ('pending','allowed')",id)]);
  for(const request of rows(pks))parkingMap.set(request.participant_id,request.decision);
 }
 const participants=rows(b[2]).map(a=>{checkAttendance(a);const visitor=a.category==='visitor',latest=[a.last_report,a.last_edit].filter(Boolean).sort().at(-1)||null;const decision=parkingMap.get(a.participant_id),parkingStatus=visitor?null:ownParkingDisplayStatus(p,a,isParkingWanted(decision),decision);
 return {practiceId:a.practice_id,participantId:a.participant_id,name:a.current_name||a.display_name,nameKana:a.current_kana||a.name_kana,category:a.category,attending:a.attending===1,attendanceStatus:a.undecided===1?'undecided':a.attending===1?'attend':'absent',memo:a.remark,...(parkingStatus?{parkingState:parkingStatus}:{}),version:a.version,registeredBy:a.registered_by_member_id,registeredAt:visitor?a.visitor_registered:a.first_report,lastReportedAt:visitor?null:a.last_report,updatedAt:visitor?a.last_edit:latest,collectionCompleted:a.paid===1,lineUserId:visitor?null:subjectOk(a.line_id)?a.line_id:null,...(viewOnly?{}:{registeredAt:a.managed_registered_at||null,registrationId:opOk(a.managed_registration_id)?a.managed_registration_id:null,registeredByName:a.managed_registered_name||null,updatedAt:a.managed_updated_at||null,updatedByName:a.managed_updated_at?a.managed_updated_name||null:null})};});
 participants.sort(compareNativeParticipant);
 const numbers=new Map(numberNativeParticipants(participants).map(a=>[a.participantId,a.number]));
 for(const p of participants)if(numbers.has(p.participantId))p.number=numbers.get(p.participantId);
 // Display attendance first, then absence, then undecided. Keep existing collection numbers.
 participants.sort(compareNativeRoster);
 if(viewOnly)return done({practices:eligible.map(dateRow),practiceId:id,participants:participants.map(a=>({name:a.name,nameKana:a.nameKana||'',category:a.category,attending:a.attending,attendanceStatus:a.attendanceStatus,memo:a.memo,...(a.parkingState?{parkingState:a.parkingState}:{}),...(a.attendanceStatus==='attend'&&p?{fee:nativeFee(a.category,p.hours)}:{}),...(a.number?{number:a.number}:{})})),readOnly:true});
 return done({practices:practices.map(dateRow),practiceId:id,...(p?{practice:dateRow(p)}:{}),participants,confirmedPracticeIds:practices.filter(p=>p.finance_status==='confirmed').map(p=>p.practice_id),matchLocked:!!p?.match_locked,financeLocked:!!p?.finance_locked,financeStatus:p?.finance_status||'',readOnly:!participationEnabled});
}
export const readParticipantView=x=>readParticipantList(x,true);
function receipt(a,m,target,op){
 if(!a||a.operation!=='attendance.submit'||a.actor_member_id!==m.member_id||a.target_id!==target)return null;
 let v;try{v=JSON.parse(a.result_json);}catch{return null;}
 if(!/^[a-f0-9]{64}$/.test(v?.requestHash||'')||v.response?.operationId!==op||v.response?.participantId!==m.member_id||v.response?.practiceId+'|'+m.member_id!==target)return null;
 return v;
}
export async function lookupAttendance({db,verifiedLineSubject:sub,body}={}){
 exact(body,['practiceId','operationId']);if(!idOk(body.practiceId)||!opOk(body.operationId))fail('invalid_input');
 const m=await actor(db,sub),a=receipt(await appNativeLookupOperation(db,body.operationId),m,body.practiceId+'|'+m.member_id,body.operationId);
 return done(a?{status:'committed',result:a.response}:{status:'unknown'});
}
export async function submitAttendance({db,verifiedLineSubject:sub,body:b,auditHmacKey,now}={}){
 const explicit=!!b&&Object.hasOwn(b,'attendanceStatus'),hasCategory=!!b&&Object.hasOwn(b,'category'),hasParking=!!b&&Object.hasOwn(b,'parkingWanted');
 exact(b,['operationId','practiceId','attending','memo','expectedVersion',...(explicit?['attendanceStatus']:[]),...(hasCategory?['category']:[]),...(hasParking?['parkingWanted']:[])]);
 if(hasParking&&typeof b.parkingWanted!=='boolean')fail('invalid_input');
 if(hasCategory&&!['member','student','duty','shuttle'].includes(b.category))fail('invalid_input');
 const status=explicit?b.attendanceStatus:b.attending?'attend':'absent';
 if(!['attend','undecided','absent'].includes(status)||b.attending!==(status==='attend')||hasParking&&status!=='attend')fail('invalid_input');
 if(!opOk(b.operationId)||!idOk(b.practiceId)||typeof b.attending!=='boolean'||typeof b.memo!=='string'||b.memo.length>200||/[\u0000-\u001f]/.test(b.memo)||!(b.expectedVersion===null||Number.isSafeInteger(b.expectedVersion)&&b.expectedVersion>=0))fail('invalid_input');
 const m=await actor(db,sub),today=appNativeNowJst(now),target=b.practiceId+'|'+m.member_id,at=now.toISOString();
 const hash=await appNativeHashRequest(auditHmacKey,['attendance.submit',m.member_id,b.practiceId,b.attending,b.memo,b.expectedVersion,...(explicit?[status]:[]),...(hasCategory?[b.category]:[]),...(hasParking?[{parkingWanted:b.parkingWanted}]:[])]);
 const prior=await appNativeLookupOperation(db,b.operationId);
 if(prior){const a=receipt(prior,m,target,b.operationId);if(!a||a.requestHash!==hash)fail('conflict','OPERATION_MISMATCH');return done(a.response);}
 const p=await q(db,dates+' AND p.practice_id=? AND p.practice_date>=?',b.practiceId,today).first();
 if(!p)fail('not_found');checkFinance(p);if(p.match_locked)fail('conflict','ARCHIVE_IN_PROGRESS');
 if(p.participation_locked===1)fail('conflict','PARTICIPATION_LOCKED');
 if(status==='undecided'&&p.practice_date<=today)fail('invalid_input','UNDECIDED_TODAY');
 const old=await q(db,'SELECT * FROM attendances WHERE practice_id=? AND participant_id=?',b.practiceId,m.member_id).first();
 if(old){checkAttendance(old);if(old.category==='visitor')fail('conflict','PARTICIPANT_STATE');if(old.version!==b.expectedVersion||old.version===Number.MAX_SAFE_INTEGER)fail('conflict','VERSION_CHANGED');}
 else if(b.expectedVersion!==null)fail('conflict','VERSION_CHANGED');
 const payment=await q(db,'SELECT * FROM payments WHERE practice_id=? AND participant_id=?',b.practiceId,m.member_id).first();
 if(!old&&payment||payment&&(![0,1].includes(payment.completed)||!Number.isSafeInteger(payment.version))||payment?.completed===1&&old.attending!==1)fail('conflict','PARTICIPANT_STATE');
 const category=hasCategory?b.category:old?.category||'member';
 // Ordinary members may choose member/student/shuttle; duty and admin may also choose duty.
 // Preserve a previously assigned duty category after role loss and every paid category.
 const categoryChanged=category!==(old?.category||'member'),needsDuty=categoryChanged&&(category==='duty'||old?.category==='duty');
 if(categoryChanged&&payment?.completed===1)fail('conflict','PAID_CATEGORY');
 if(categoryChanged&&needsDuty&&m.can_manage!==1)fail('conflict','DUTY_CATEGORY');
 const decision=old?await q(db,"SELECT rowid,result_json FROM operation_audit WHERE rowid=("+latestAttendanceDecision('?')+")",target).first():null;
 const transition=old?{from:priorSelfReportStatus(old,decision,p.practice_date,today),memoChanged:old.remark!==b.memo,categoryChanged,...(categoryChanged?{categoryFrom:old.category,categoryTo:category}:{})}:null;
 const delta=payment?.completed===1&&!b.attending?-nativeFee(old.category,p.hours):0;
 const plan=await planLedgerDelta(db,p,delta);
 const version=old?old.version+1:0,action=old?'edit':'create',response={operationId:b.operationId,practiceId:b.practiceId,participantId:m.member_id,version,attending:b.attending,memo:b.memo,action,reportedAt:at,attendanceStatus:status,...(hasCategory?{category}:{}),...(status==='undecided'?{autoAbsentOn:p.practice_date}:{})};
 const statements=[identity(db,sub,m.member_id,needsDuty),guard(db,"EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2) AND EXISTS(SELECT 1 FROM practices p WHERE p.practice_id=? AND p.enabled=1 AND p.practice_date>=? AND (?='absent' OR ?='attend' OR p.practice_date>?) AND p.version=?"+(Object.hasOwn(p,'participation_locked')?" AND p.participation_locked=0":"")+" AND NOT "+match+" AND "+openLedger+" AND "+ledgerValid+") AND EXISTS(SELECT 1 FROM members WHERE member_id=? AND active=1 AND display_name=? AND name_kana=?) AND NOT EXISTS(SELECT 1 FROM participant_action_archive WHERE participant_id=? AND status<>'completed') AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?)",b.practiceId,today,status,status,today,p.version,m.member_id,m.display_name,m.name_kana,m.member_id,b.operationId)];
 const add=(s,...v)=>statements.push(q(db,s,...v));const one=()=>statements.push(guard(db,'changes()=1'));
 if(old){
  statements.push(guard(db,"EXISTS(SELECT 1 FROM attendances WHERE practice_id=? AND participant_id=? AND version=? AND category=? AND display_name=? AND name_kana=? AND attending=? AND remark=? AND registered_by_member_id IS ?) AND (SELECT COUNT(*) FROM payments WHERE practice_id=? AND participant_id=?)=?",
   b.practiceId,m.member_id,old.version,old.category,old.display_name,old.name_kana,old.attending,old.remark,old.registered_by_member_id,b.practiceId,m.member_id,payment?1:0));
  statements.push(guard(db,"("+latestAttendanceDecision('?')+") IS ?",target,decision?.rowid??null));
  if(payment)statements.push(guard(db,"EXISTS(SELECT 1 FROM payments WHERE practice_id=? AND participant_id=? AND completed=? AND version=? AND updated_by_member_id IS ? AND updated_at_raw IS ?)",b.practiceId,m.member_id,payment.completed,payment.version,payment.updated_by_member_id,payment.updated_at_raw));
  add("INSERT INTO participant_action_archive(operation_id,practice_id,participant_id,action,before_json,created_at_raw,actor_member_id,status) VALUES(?,?,?,'edit',?,?,?,'completed')",b.operationId,b.practiceId,m.member_id,JSON.stringify({schema:1,attendance:old,payment:payment||null,ledgerBefore:plan.before,delta,ledgerChanges:plan.changes}),at,m.member_id);one();
  add("UPDATE attendances SET display_name=?,name_kana=?,category=?,attending=?,remark=?,version=? WHERE practice_id=? AND participant_id=? AND version=?",m.display_name,m.name_kana||old.name_kana,category,b.attending?1:0,b.memo,version,b.practiceId,m.member_id,old.version);one();
  if(payment&&!b.attending){add("DELETE FROM payments WHERE practice_id=? AND participant_id=? AND completed=? AND version=?",b.practiceId,m.member_id,payment.completed,payment.version);one();}
  statements.push(...plan.statements);
 }else{
  statements.push(guard(db,"NOT EXISTS(SELECT 1 FROM attendances WHERE practice_id=? AND participant_id=?) AND NOT EXISTS(SELECT 1 FROM payments WHERE practice_id=? AND participant_id=?)",b.practiceId,m.member_id,b.practiceId,m.member_id));
  add("INSERT INTO attendances(practice_id,participant_id,display_name,name_kana,category,attending,remark,version,registered_by_member_id) VALUES(?,?,?,?,?,?,?,0,?)",b.practiceId,m.member_id,m.display_name,m.name_kana,category,b.attending?1:0,b.memo,m.member_id);one();
 }
 let parkingWitness=null,parkingBefore=null,parkingAfter=null;
 if(p.parking_enabled===1){
  parkingBefore=(await q(db,'SELECT decision FROM practice_parking_requests WHERE practice_id=? AND participant_id=?',b.practiceId,m.member_id).first())?.decision??null;
  parkingAfter=hasParking?b.parkingWanted?(parkingBefore===null||parkingBefore==='denied'?'pending':parkingBefore):null:status==='absent'?null:parkingBefore;
  if(parkingBefore!==null||hasParking){
   parkingWitness=await parkingParticipantWitness(auditHmacKey,{practiceId:b.practiceId,operationId:b.operationId,actor:m.member_id,at,requestHash:hash,operation: 'attendance.submit',participantId:m.member_id,revision:p.parking_revision,before:parkingBefore,after:parkingAfter,qualifiedBefore:old?.attending===1,qualifiedAfter:status==='attend'});
   if(!parkingWitness)fail('conflict','PARTICIPANT_STATE');
  }
  // The actual row is checked before any write, including an absence.
  // The attendance version and practice version are already fenced.
  statements.splice(1,0,guard(db,"EXISTS(SELECT 1 FROM practices WHERE practice_id=? AND parking_revision=?) AND (SELECT decision FROM practice_parking_requests WHERE practice_id=? AND participant_id=?) IS ?",b.practiceId,p.parking_revision,b.practiceId,m.member_id,parkingBefore));
 }
 if(hasParking){
  if(p.parking_enabled!==1||p.parking_open!==1)fail('conflict','VERSION_CHANGED');
  const oldParking=parkingBefore===null?null:{decision:parkingBefore};
  statements.push(guard(db,"EXISTS(SELECT 1 FROM practices WHERE practice_id=? AND parking_enabled=1 AND parking_open=1 AND parking_revision=?)",b.practiceId,p.parking_revision));
  if(b.parkingWanted&&!oldParking){
   add("INSERT INTO practice_parking_requests(practice_id,participant_id,decision) VALUES(?,?,'pending')",b.practiceId,m.member_id);one();
  }else if(b.parkingWanted&&oldParking?.decision==='denied'){
   // Explicit re-request after reopening, rather than silently restoring a rejected request.
   add("UPDATE practice_parking_requests SET decision='pending' WHERE practice_id=? AND participant_id=? AND decision='denied'",b.practiceId,m.member_id);one();
  }else if(!b.parkingWanted&&oldParking){
   add("DELETE FROM practice_parking_requests WHERE practice_id=? AND participant_id=?",b.practiceId,m.member_id);one();
  }
 }
 add("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'attendance.submit',?,?,?,?)",b.operationId,m.member_id,at,target,JSON.stringify({requestHash:hash,response,...(transition?{attendanceTransition:transition}:{}),...(parkingWitness?{parkingWitness}:{})}));one();
 if(parkingWitness)statements.push(guard(db,'EXISTS(SELECT 1 FROM practices WHERE practice_id=? AND parking_revision=?) AND (SELECT decision FROM practice_parking_requests WHERE practice_id=? AND participant_id=?) IS ?',b.practiceId,parkingWitness.to[0],b.practiceId,m.member_id,parkingAfter));
 await batch(db,statements,true);
 return done(response);
}

/** Participant change transaction builder also used by approved visitor
 * owner modifications and administrator rejection. Never trust caller role. */
async function participantPlan(db,p,old,payment,next,action,opId,actorId,now){
 checkAttendance(old);
 if(old.version===Number.MAX_SAFE_INTEGER||payment&&(![0,1].includes(payment.completed)||!Number.isSafeInteger(payment.version))||payment?.completed===1&&old.attending!==1)fail('conflict');
 const delta=payment?.completed===1?((action==='edit'&&next.attending?nativeFee(next.category,p.hours):0)-nativeFee(old.category,p.hours)):0;
 const ledger=await planLedgerDelta(db,p,delta),id=p.practice_id,person=old.participant_id,at=now.toISOString();
 const stmts=[guard(db,"EXISTS(SELECT 1 FROM practices p WHERE p.practice_id=? AND p.enabled=1 AND p.version=? AND NOT "+match+" AND "+openLedger+" AND "+ledgerValid+") AND NOT EXISTS(SELECT 1 FROM participant_action_archive WHERE participant_id=? AND status<>'completed')",id,p.version,person),
  guard(db,"EXISTS(SELECT 1 FROM attendances WHERE practice_id=? AND participant_id=? AND version=? AND category=? AND display_name=? AND name_kana=? AND attending=? AND remark=? AND registered_by_member_id IS ?) AND (SELECT COUNT(*) FROM payments WHERE practice_id=? AND participant_id=?)=?",id,person,old.version,old.category,old.display_name,old.name_kana,old.attending,old.remark,old.registered_by_member_id,id,person,payment?1:0)];
 const add=(sql,...v)=>stmts.push(q(db,sql,...v)),one=()=>stmts.push(guard(db,'changes()=1'));
 if(payment)stmts.push(guard(db,"EXISTS(SELECT 1 FROM payments WHERE practice_id=? AND participant_id=? AND completed=? AND version=? AND updated_by_member_id IS ? AND updated_at_raw IS ?)",id,person,payment.completed,payment.version,payment.updated_by_member_id,payment.updated_at_raw));
 const snapshot=JSON.stringify({schema:1,practiceId:id,participantId:person,attendance:old,payment:payment||null,ledgerBefore:ledger.before,delta,ledgerChanges:ledger.changes});
 if(new TextEncoder().encode(snapshot).length>512000)fail('conflict');
 add("INSERT INTO participant_action_archive(operation_id,practice_id,participant_id,action,before_json,created_at_raw,actor_member_id,status) VALUES(?,?,?,?,?,?,?,'completed')",opId,id,person,action,snapshot,at,actorId);one();
 if(payment&&(action==='delete'||!next.attending)){add("DELETE FROM payments WHERE practice_id=? AND participant_id=? AND version=?",id,person,payment.version);one();}
 if(action==='delete'){add("DELETE FROM attendances WHERE practice_id=? AND participant_id=? AND version=?",id,person,old.version);one();}
 else{add("UPDATE attendances SET display_name=?,name_kana=?,category=?,attending=?,remark=?,version=version+1 WHERE practice_id=? AND participant_id=? AND version=?",next.name,next.kana,next.category,next.attending?1:0,next.memo,id,person,old.version);one();}
 stmts.push(...ledger.statements);
 return {stmts,delta};
}
const parseChangeReceipt=(a,operation,actor,target,op)=>{if(!a||a.operation!==operation||a.actor_member_id!==actor||a.target_id!==target)return null;let v;try{v=JSON.parse(a.result_json);}catch{return null;}return /^[a-f0-9]{64}$/.test(v?.requestHash||'')&&v.response?.operationId===op?v:null;};
export async function changeParticipant({db,verifiedLineSubject:sub,body:b,auditHmacKey,now}={}){
 if(!b||!['edit','delete'].includes(b.action))fail('invalid_input');
 const registrationVersioned=Object.hasOwn(b,'registrationId');
 const explicit=b.action==='edit'&&Object.hasOwn(b,'attendanceStatus');
 const status=b.action==='edit'?(explicit?b.attendanceStatus:b.attending?'attend':'absent'):'absent';
 exact(b,b.action==='edit'?['operationId','practiceId','participantId','action','expectedVersion','name','nameKana','category','attending','memo',...(explicit?['attendanceStatus']:[]),...(registrationVersioned?['registrationId']:[])]:['operationId','practiceId','participantId','action','expectedVersion',...(registrationVersioned?['registrationId']:[])]);
 if(!opOk(b.operationId)||!idOk(b.practiceId)||!personOk(b.participantId)||!Number.isSafeInteger(b.expectedVersion)||b.expectedVersion<0||(registrationVersioned&&!opOk(b.registrationId)))fail('invalid_input');
 const m=await actor(db,sub,true),target=b.practiceId+'|'+b.participantId,op='participant.change',at=now.toISOString();
 const hash=await appNativeHashRequest(auditHmacKey,[op,m.member_id,target,b.action,b.expectedVersion,b.name,b.nameKana,b.category,b.attending,b.memo,...(explicit?[status]:[]),...(registrationVersioned?[b.registrationId]:[])]);
 const prior=await appNativeLookupOperation(db,b.operationId);
 if(prior){const a=parseChangeReceipt(prior,op,m.member_id,target,b.operationId);if(!a||a.requestHash!==hash)fail('conflict','OPERATION_MISMATCH');return done(a.response);}
 const p=await q(db,dates+' AND p.practice_id=?',b.practiceId).first(),old=await q(db,'SELECT a.*,CASE WHEN ('+undecided+') THEN 1 ELSE 0 END AS undecided FROM attendances a JOIN practices p ON p.practice_id=a.practice_id WHERE a.practice_id=? AND a.participant_id=?',b.practiceId,b.participantId).first();
 if(!p||!old)fail('not_found');checkFinance(p);if(p.match_locked)fail('conflict','ARCHIVE_IN_PROGRESS');if(old.version!==b.expectedVersion)fail('conflict','VERSION_CHANGED');
 delete old.undecided;
 checkAttendance(old);
 const visitor=old.category==='visitor';
 if(b.action==='edit'&&(!['attend','undecided','absent'].includes(status)||b.attending!==(status==='attend')||status==='undecided'&&(visitor||p.practice_date<=appNativeNowJst(now))))fail('invalid_input');
 if(b.action==='delete'&&(visitor||b.participantId.startsWith('PV-')))fail('forbidden','VISITOR_DELETE_ROUTE');
 if(visitor!==b.participantId.startsWith('PV-'))fail('conflict','PARTICIPANT_STATE');
 let next={name:old.display_name,kana:old.name_kana,category:old.category,attending:false,memo:old.remark},master=null;
 if(b.action==='edit'){
  if(typeof b.name!=='string'||typeof b.nameKana!=='string'||typeof b.attending!=='boolean'||typeof b.memo!=='string'||!categories.includes(b.category)||(b.category==='visitor')!==visitor||b.memo.length>200||/[\u0000-\u001f]/.test(b.memo))fail('invalid_input');
  master=visitor?null:await q(db,'SELECT display_name,name_kana FROM members WHERE member_id=?',b.participantId).first();
  const name=norm(b.name),kana=norm(b.nameKana);
  if(!name||name.length>60||kana.length>100||/^[=+@]/.test(name)||/^[=+@]/.test(kana)||visitor&&!kanaOk(kana))fail('invalid_input');
  if(!visitor&&(name!==(master?.display_name||old.display_name)||kana!==(master?.name_kana||old.name_kana)))fail('forbidden');
  next={name,kana:visitor?kana:old.name_kana,category:b.category,attending:b.attending,memo:b.memo};
 }
 // A re-registration starts at version 0. An old tab must not act on it
 // even if that old row also happened to be version 0 and had identical data.
 const cycle=registrationVersioned?"EXISTS(SELECT 1 FROM operation_audit c WHERE c.rowid=("+registrationCreation("?")+") AND c.operation_id=?)":"("+registrationDelete("?")+") IS NULL";
 const cycleArgs=registrationVersioned?[target,b.registrationId]:[target];
 if((await q(db,"SELECT CASE WHEN ("+cycle+") THEN 1 ELSE 0 END AS ok",...cycleArgs).first())?.ok!==1)fail('conflict','VERSION_CHANGED');
 const payment=await q(db,'SELECT * FROM payments WHERE practice_id=? AND participant_id=?',b.practiceId,b.participantId).first();
 // The transaction also verifies the exact payment snapshot before deleting.
 if(b.action==='delete'&&payment?.completed===1)fail('conflict','PARTICIPANT_PAID_DELETE');
 const plan=await participantPlan(db,p,old,payment,next,b.action,b.operationId,m.member_id,now);
 const stmts=[identity(db,sub,m.member_id,true),guard(db,cycle,...cycleArgs),guard(db,"EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2) AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?)",b.operationId)];
 if(master)stmts.push(guard(db,'EXISTS(SELECT 1 FROM members WHERE member_id=? AND display_name=? AND name_kana=?)',b.participantId,master.display_name,master.name_kana));
 if(visitor){
  const v=await q(db,"SELECT * FROM visitor_requests WHERE practice_id=? AND participant_id=? AND status='approved'",b.practiceId,b.participantId).first();
  if(!v||v.requested_by_member_id!==old.registered_by_member_id||!Number.isSafeInteger(v.version)||v.version===Number.MAX_SAFE_INTEGER)fail('conflict','PARTICIPANT_STATE');
  stmts.push(guard(db,"(SELECT COUNT(*) FROM visitor_requests WHERE participant_id=? AND status='approved')=1 AND EXISTS(SELECT 1 FROM visitor_requests WHERE request_id=? AND version=? AND status='approved' AND requested_by_member_id IS ? AND name=? AND name_kana=? AND memo=?) AND NOT EXISTS(SELECT 1 FROM visitor_decision_archive WHERE request_id=? AND status<>'completed')",b.participantId,v.request_id,v.version,v.requested_by_member_id,v.name,v.name_kana,v.memo,v.request_id),
   q(db,"INSERT INTO visitor_decision_archive(operation_id,request_id,practice_id,actor_member_id,action,before_json,created_at_raw,status) VALUES(?,?,?,?,'participant.edit',?,?,'completed')",b.operationId,v.request_id,b.practiceId,m.member_id,JSON.stringify(v),at),guard(db,'changes()=1'),
   q(db,"UPDATE visitor_requests SET name=?,name_kana=?,memo=?,version=version+1,last_operation_id=? WHERE request_id=? AND version=?",next.name,next.kana,next.memo,b.operationId,v.request_id,v.version),guard(db,'changes()=1'));
 }
 let parkingWitness=null,parkingAfter=null;
 if(p.parking_enabled===1&&!visitor){
  const before=(await q(db,'SELECT decision FROM practice_parking_requests WHERE practice_id=? AND participant_id=?',b.practiceId,b.participantId).first())?.decision??null;
  parkingAfter=b.action==='delete'||status==='absent'?null:before;
  if(before!==null){
   parkingWitness=await parkingParticipantWitness(auditHmacKey,{practiceId:b.practiceId,operationId:b.operationId,actor:m.member_id,at,requestHash:hash,operation:op,participantId:b.participantId,revision:p.parking_revision,before,after:parkingAfter,qualifiedBefore:old.attending===1,qualifiedAfter:b.action!=='delete'&&next.attending===true});
   if(!parkingWitness)fail('conflict','PARTICIPANT_STATE');
  }
  stmts.push(guard(db,'EXISTS(SELECT 1 FROM practices WHERE practice_id=? AND parking_revision=?) AND (SELECT decision FROM practice_parking_requests WHERE practice_id=? AND participant_id=?) IS ?',b.practiceId,p.parking_revision,b.practiceId,b.participantId,before));
 }
 stmts.push(...plan.stmts);
 const response={operationId:b.operationId,practiceId:b.practiceId,participantId:b.participantId,action:b.action,version:old.version+1,attending:b.action==='edit'&&next.attending,category:next.category,ledgerChanged:plan.delta!==0,archived:true,...(b.action==='edit'?{attendanceStatus:status,reportedAt:at,...(status==='undecided'?{autoAbsentOn:p.practice_date}:{})}:{})};
 stmts.push(q(db,"INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)",b.operationId,op,m.member_id,at,target,JSON.stringify({requestHash:hash,response,...(parkingWitness?{parkingWitness}:{})})),guard(db,'changes()=1'));
 if(parkingWitness)stmts.push(guard(db,'EXISTS(SELECT 1 FROM practices WHERE practice_id=? AND parking_revision=?) AND (SELECT decision FROM practice_parking_requests WHERE practice_id=? AND participant_id=?) IS ?',b.practiceId,parkingWitness.to[0],b.practiceId,b.participantId,parkingAfter));
 await batch(db,stmts,true);return done(response);
}
export async function lookupParticipantChange({db,verifiedLineSubject:sub,body}={}){
 exact(body,['practiceId','participantId','operationId']);if(!idOk(body.practiceId)||!personOk(body.participantId)||!opOk(body.operationId))fail('invalid_input');
 const m=await actor(db,sub,true),v=parseChangeReceipt(await appNativeLookupOperation(db,body.operationId),'participant.change',m.member_id,body.practiceId+'|'+body.participantId,body.operationId);
 return done(v?{status:'committed',result:v.response}:{status:'unknown'});
}

const vrOk=x=>typeof x==='string'&&/^VR-[A-Za-z0-9_-]{8,96}$/.test(x);
const pvOk=x=>typeof x==='string'&&/^PV-[A-Za-z0-9_-]{8,96}$/.test(x);
function visitorFields(b){
 if(typeof b.name!=='string')fail('invalid_input','VISITOR_NAME');
 if(typeof b.nameKana!=='string')fail('invalid_input','VISITOR_KANA');
 if(typeof b.memo!=='string'||b.memo.length>200||/[\u0000-\u001f]/.test(b.memo))fail('invalid_input','PARTICIPATION_MEMO');
 const name=norm(b.name),kana=norm(b.nameKana);
 if(!name||name.length>60||/^[=+@]/.test(name))fail('invalid_input','VISITOR_NAME');
 if(!kanaOk(kana))fail('invalid_input','VISITOR_KANA');
 return {name,kana,memo:b.memo};
}
const adminIdentity=(db,sub,id)=>guard(db,"EXISTS(SELECT 1 FROM members WHERE member_id=? AND line_user_id=? AND active=1 AND is_admin=1)",id,sub);
async function visitorActor(db,sub,admin){const m=await actor(db,sub);if(admin&&m.is_admin!==1)fail('forbidden');return m;}
export async function readVisitorPractices({db,verifiedLineSubject:sub,body,now}={}){
 exact(body,[]);const m=await actor(db,sub),r=await batch(db,[identity(db,sub,m.member_id),q(db,dateDisplayProjection(dates+' AND p.practice_date>=?',' ORDER BY p.practice_date,p.practice_id'),appNativeNowJst(now))]);
 return done({practices:rows(r[1]).map(dateDisplayRow)});
}
export async function readVisitors({db,verifiedLineSubject:sub,body}={},admin=false){
 exact(body,[]);const m=await visitorActor(db,sub,admin);
 const r=await batch(db,[admin?adminIdentity(db,sub,m.member_id):identity(db,sub,m.member_id),q(db,dates+' ORDER BY p.practice_date,p.practice_id'),
 q(db,"SELECT v.*,a.attending,a.category AS actual_category,a.registered_by_member_id AS actual_owner,p.practice_date,p.place,p.start_time,p.end_time,owner.display_name AS owner_name,CASE WHEN owner.active=1 THEN owner.name_kana ELSE '' END AS owner_kana,(SELECT json_extract(o.result_json,'$.response.requestContactNote') FROM operation_audit o WHERE o.operation='visitor.request' AND o.target_id=v.request_id AND o.actor_member_id=v.requested_by_member_id AND o.timestamp_raw=v.requested_at_raw AND json_extract(o.result_json,'$.response.participantId')=v.participant_id AND json_extract(o.result_json,'$.response.practiceId')=v.practice_id AND json_extract(o.result_json,'$.response.status')='pending' AND json_extract(o.result_json,'$.response.version')=0 LIMIT 1) AS request_contact_note,(SELECT json_extract(o.result_json,'$.response.contactNote') FROM operation_audit o WHERE o.operation='visitor.decide' AND o.target_id=v.request_id AND o.timestamp_raw=v.reviewed_at_raw AND o.actor_member_id=v.reviewed_by_member_id AND json_extract(o.result_json,'$.response.status')=v.status ORDER BY json_extract(o.result_json,'$.response.version') DESC LIMIT 1) AS contact_note FROM visitor_requests v JOIN practices p ON p.practice_id=v.practice_id LEFT JOIN attendances a ON a.practice_id=v.practice_id AND a.participant_id=v.participant_id LEFT JOIN members owner ON owner.member_id=v.requested_by_member_id WHERE p.enabled=1 AND v.status<>'withdrawn'"+(admin?'':' AND v.requested_by_member_id=?')+" ORDER BY v.requested_at_raw DESC,v.request_id DESC",...(admin?[]:[m.member_id]))]);
 const ps=rows(r[1]),requests=rows(r[2]).map(v=>{
  if(!vrOk(v.request_id)||!pvOk(v.participant_id)||!['pending','approved','rejected'].includes(v.status)||!Number.isSafeInteger(v.version)||v.version<0||v.status==='approved'&&(v.actual_category!=='visitor'||v.actual_owner!==v.requested_by_member_id||![0,1].includes(v.attending))||v.status!=='approved'&&v.actual_category!==null)fail('unavailable');
  return {requestId:v.request_id,practiceId:v.practice_id,participantId:v.participant_id,date:v.practice_date,place:v.place,startTime:v.start_time,endTime:v.end_time,name:v.name,nameKana:v.name_kana,memo:v.memo,status:v.status,attending:v.status==='approved'?v.attending===1:null,version:v.version,requestedAt:v.requested_at_raw,reviewedAt:v.reviewed_at_raw,requestedByName:v.owner_name||'',requestContactNote:typeof v.request_contact_note==='string'?v.request_contact_note:'',contactNote:typeof v.contact_note==='string'?v.contact_note:'',...(admin?{requestedByMemberId:v.requested_by_member_id,reviewedBy:v.reviewed_by_member_id,requestedByNameKana:v.owner_kana||''}:{})};
 });
 return done({requests,...(admin?{directAdd:{inviterName:m.display_name,practiceIds:ps.filter(p=>!p.finance_locked&&!p.match_locked).map(p=>p.practice_id)}}:{}),practices:ps.map(dateRow),confirmedPracticeIds:ps.filter(p=>p.finance_status==='confirmed').map(p=>p.practice_id)});
}
export const readVisitorMine=x=>readVisitors(x,false);
export const readVisitorAdmin=x=>readVisitors(x,true);
export async function changeVisitor({db,verifiedLineSubject:sub,body:b,auditHmacKey,now,onVisitorCommitted,developerEnabled=false}={},mode){
 const request=mode==='request',direct=mode==='admin-add',create=request||direct,decide=mode==='decide',modify=mode==='modify',adminEdit=modify&&b?.action==='adminEdit',adminDelete=modify&&b?.action==='adminDelete';
 if(!b||(!create&&!decide&&!modify))fail('invalid_input');
 exact(b,create?['operationId','requestId','participantId','practiceId','name','nameKana','memo',...(request&&Object.hasOwn(b,'contactNote')?['contactNote']:[])]:decide?['operationId','requestId','practiceId','action','expectedVersion',...(Object.hasOwn(b,'contactNote')?['contactNote']:[])]:['edit','adminEdit'].includes(b.action)?['operationId','requestId','action','expectedVersion','name','nameKana','memo','category','attending']:['operationId','requestId','action','expectedVersion']);
 if(!opOk(b.operationId)||!vrOk(b.requestId)||create&&(!pvOk(b.participantId)||!idOk(b.practiceId))||decide&&(!idOk(b.practiceId)||!['approve','reject'].includes(b.action))||modify&&!['edit','adminEdit','delete','adminDelete'].includes(b.action)||!create&&(!Number.isSafeInteger(b.expectedVersion)||b.expectedVersion<0))fail('invalid_input');
 const hasNote=(request||decide)&&Object.hasOwn(b,'contactNote');
 if(hasNote&&(typeof b.contactNote!=='string'||b.contactNote.length>500||/[\u0000-\u0008\u000b-\u001f\u007f]/.test(b.contactNote)))fail('invalid_input','VISITOR_CONTACT');
 const contactNote=hasNote?b.contactNote.trim():'';
 const m=await visitorActor(db,sub,direct||decide||adminEdit||adminDelete),op='visitor.'+mode,target=b.requestId,at=now.toISOString(),today=appNativeNowJst(now);
 if(adminDelete&&(!developerEnabled||!await developerAuthorized(db,sub,m.member_id)))fail('forbidden');
 const hash=await appNativeHashRequest(auditHmacKey,[op,m.member_id,target,b.participantId,b.practiceId,b.action,b.expectedVersion,b.name,b.nameKana,b.memo,b.attending,b.category,...(hasNote?[b.contactNote]:[])]);
 const prior=await appNativeLookupOperation(db,b.operationId);
 if(prior){const a=parseChangeReceipt(prior,op,m.member_id,target,b.operationId);if(!a||a.requestHash!==hash)fail('conflict','OPERATION_MISMATCH');return done(a.response);}
 // #1121: allow only the exact authorized receipt of an existing admin
 // deletion. Never start a new admin deletion, including from stale clients.
 if(adminDelete)fail('forbidden');
 const v=await q(db,'SELECT * FROM visitor_requests WHERE request_id=?',target).first();
 if(create&&v)fail('conflict','VISITOR_STATE');if(!create&&!v)fail('not_found');
 if(v&&(modify&&!adminEdit&&!adminDelete&&v.requested_by_member_id!==m.member_id||decide&&v.practice_id!==b.practiceId))fail('forbidden');
 if(v&&(v.version!==b.expectedVersion||v.version===Number.MAX_SAFE_INTEGER))fail('conflict','VERSION_CHANGED');
 const id=create?b.practiceId:v.practice_id,person=create?b.participantId:v.participant_id;
 if(!pvOk(person)||!idOk(id))fail('conflict');
 const p=await q(db,dates+' AND p.practice_id=?',id).first();
 if(!p)fail('not_found');
 const pendingReject=decide&&b.action==='reject'&&v?.status==='pending';
 checkFinance(p,pendingReject);
 if((create||modify)&&p.practice_date<today)fail('conflict','PAST_PRACTICE');
 const old=await q(db,'SELECT * FROM attendances WHERE practice_id=? AND participant_id=?',id,person).first(),payment=await q(db,'SELECT * FROM payments WHERE practice_id=? AND participant_id=?',id,person).first();
 if(!old&&payment)fail('conflict','PARTICIPANT_STATE');
 const stmts=[(direct||decide||adminEdit||adminDelete)?adminIdentity(db,sub,m.member_id):identity(db,sub,m.member_id),guard(db,"EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2) AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?) AND EXISTS(SELECT 1 FROM practices p WHERE p.practice_id=? AND p.enabled=1 AND p.version=? AND "+(pendingReject?ledgerForPendingReject:openLedger)+" AND "+ledgerValid+((create||modify)?" AND p.practice_date>=?":"")+")",b.operationId,id,p.version,...((create||modify)?[today]:[]))];
 const add=(sql,...v)=>stmts.push(q(db,sql,...v)),check=(sql,...v)=>stmts.push(guard(db,sql,...v)),one=()=>check('changes()=1');
 let status,version;
 if(create){
  const n=visitorFields(b);
  check("NOT EXISTS(SELECT 1 FROM visitor_requests WHERE request_id=? OR participant_id=?) AND NOT EXISTS(SELECT 1 FROM attendances WHERE participant_id=?) AND NOT EXISTS(SELECT 1 FROM payments WHERE participant_id=?) AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation IN ('visitor.request','visitor.admin-add') AND (target_id=? OR json_extract(result_json,'$.response.participantId')=?))",target,person,person,person,target,person);
  if(direct){
   if(p.match_locked)fail('conflict','ARCHIVE_IN_PROGRESS');
   check("EXISTS(SELECT 1 FROM practices p WHERE p.practice_id=? AND NOT "+match+")",id);
   add("INSERT INTO visitor_requests(request_id,practice_id,participant_id,name,name_kana,memo,requested_by_member_id,status,version,requested_at_raw,reviewed_at_raw,reviewed_by_member_id,last_operation_id) VALUES(?,?,?,?,?,?,?,'approved',1,?,?,?,?)",target,id,person,n.name,n.kana,n.memo,m.member_id,at,at,m.member_id,b.operationId);one();
   add("INSERT INTO attendances(practice_id,participant_id,display_name,name_kana,category,attending,remark,version,registered_by_member_id) VALUES(?,?,?,?,'visitor',1,?,0,?)",id,person,n.name,n.kana,n.memo,m.member_id);one();
   status='approved';version=1;
  }else{
   add("INSERT INTO visitor_requests(request_id,practice_id,participant_id,name,name_kana,memo,requested_by_member_id,status,version,requested_at_raw,last_operation_id) VALUES(?,?,?,?,?,?,?,'pending',0,?,?)",target,id,person,n.name,n.kana,n.memo,m.member_id,at,b.operationId);one();
   status='pending';version=0;
  }
 }else{
  if(!['pending','approved'].includes(v.status)||decide&&b.action==='approve'&&v.status!=='pending'||modify&&['delete','adminDelete'].includes(b.action)&&v.status!=='pending')fail('conflict','VISITOR_STATE');
  if(v.status==='pending'&&(old||payment)||v.status==='approved'&&(!old||old.category!=='visitor'||old.registered_by_member_id!==v.requested_by_member_id))fail('conflict','PARTICIPANT_STATE');
  const touchesParticipant=decide&&b.action==='approve'||v.status==='approved';
  if(touchesParticipant&&p.match_locked)fail('conflict','ARCHIVE_IN_PROGRESS');
  check("EXISTS(SELECT 1 FROM visitor_requests WHERE request_id=? AND practice_id=? AND participant_id=? AND version=? AND status=? AND requested_by_member_id IS ? AND name=? AND name_kana=? AND memo=?) AND NOT EXISTS(SELECT 1 FROM visitor_decision_archive WHERE request_id=? AND status<>'completed')",target,id,person,v.version,v.status,v.requested_by_member_id,v.name,v.name_kana,v.memo,target);
  if(touchesParticipant)check("EXISTS(SELECT 1 FROM practices p WHERE p.practice_id=? AND NOT "+match+")",id);
  if(v.status==='pending')check("NOT EXISTS(SELECT 1 FROM attendances WHERE participant_id=?) AND NOT EXISTS(SELECT 1 FROM payments WHERE participant_id=?)",person,person);
  const snap=JSON.stringify({schema:1,request:v,attendance:old||null,payment:payment||null});
  add("INSERT INTO visitor_decision_archive(operation_id,request_id,practice_id,actor_member_id,action,before_json,created_at_raw,status) VALUES(?,?,?,?,?,?,?,'completed')",b.operationId,target,id,m.member_id,modify?(adminEdit?'admin.edit':adminDelete?'admin.delete':'member.'+b.action):b.action,snap,at);one();
  if(decide){
   status=b.action==='approve'?'approved':'rejected';
   if(status==='approved'){
    add("INSERT INTO attendances(practice_id,participant_id,display_name,name_kana,category,attending,remark,version,registered_by_member_id) VALUES(?,?,?,?,'visitor',1,?,0,?)",id,person,v.name,v.name_kana,v.memo,v.requested_by_member_id);one();
   }else if(old){
    const plan=await participantPlan(db,p,old,payment,{category:'visitor',attending:false},'delete',b.operationId,m.member_id,now);
    stmts.push(...plan.stmts);
   }
   add("UPDATE visitor_requests SET status=?,version=version+1,reviewed_at_raw=?,reviewed_by_member_id=?,last_operation_id=? WHERE request_id=? AND version=?",status,at,m.member_id,b.operationId,target,v.version);one();
  }else if(['edit','adminEdit'].includes(b.action)){
   if(b.category!=='visitor'||typeof b.attending!=='boolean')fail('invalid_input');
   const n=visitorFields(b);
   if(v.status==='pending'){
    // Pending has no attendance/payment; date, status and identities stay fixed.
    if(b.attending!==true)fail('invalid_input');
   }else{
    const plan=await participantPlan(db,p,old,payment,{...n,category:'visitor',attending:b.attending},'edit',b.operationId,m.member_id,now);
    stmts.push(...plan.stmts);
   }
   add("UPDATE visitor_requests SET name=?,name_kana=?,memo=?,version=version+1,last_operation_id=? WHERE request_id=? AND version=?",n.name,n.kana,n.memo,b.operationId,target,v.version);one();
   status=v.status;
  }else{
   add("UPDATE visitor_requests SET status='withdrawn',version=version+1,last_operation_id=? WHERE request_id=? AND version=?",b.operationId,target,v.version);one();status='withdrawn';
  }
  version=v.version+1;
 }
 const response={requestId:target,practiceId:id,participantId:person,status,version,operationId:b.operationId,...(hasNote?(request?{requestContactNote:contactNote}:{contactNote}):{})};
 add("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)",b.operationId,op,m.member_id,at,target,JSON.stringify({requestHash:hash,response}));one();
 await batch(db,stmts,true);
 // External notification is separate from a committed business operation. Replays above never send.
 if((request||decide)&&typeof onVisitorCommitted==='function'){
  let notificationStatus='unconfirmed';
  try{const n=request?visitorFields(b):{name:v.name,kana:v.name_kana,memo:v.memo};notificationStatus=await onVisitorCommitted({kind:request?'request':'decision',ownerMemberId:request?m.member_id:v.requested_by_member_id,practiceId:id,requestId:target,operationId:b.operationId,date:p.practice_date,place:p.place,name:n.name,kana:n.kana,memo:n.memo,status,contactNote});}catch{}
  return done({...response,notificationStatus});
 }
 return done(response);
}
export const requestVisitor=x=>changeVisitor(x,'request');
export const adminAddVisitor=x=>changeVisitor(x,'admin-add');
export const decideVisitor=x=>changeVisitor(x,'decide');
export const modifyVisitor=x=>changeVisitor(x,'modify');
export async function lookupVisitorChange({db,verifiedLineSubject:sub,body:b}={}){
 exact(b,['requestId','operationId','mode']);if(!vrOk(b.requestId)||!opOk(b.operationId)||!['request','decide','modify','admin-add'].includes(b.mode))fail('invalid_input');
 const m=await visitorActor(db,sub,b.mode==='decide'||b.mode==='admin-add'),v=parseChangeReceipt(await appNativeLookupOperation(db,b.operationId),'visitor.'+b.mode,m.member_id,b.requestId,b.operationId);
 return done(v?{status:'committed',result:v.response}:{status:'unknown'});
}
