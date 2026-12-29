import {ledgerReadFence} from './ledger-integrity.mjs';
/** My Smash own activity source. Read-only, never mounts on the legacy API.
 * The BFF must supply the verified LINE subject and session-fenced D1 adapter.
 * Access scope/LIFF are separate integration gates; this is not a public route. */
import {ScheduleWriteError,appNativeNowJst} from './schedule-add.mjs';
const fail=code=>{throw new ScheduleWriteError(code);};
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const dateOk=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const practiceLedger="l.row_id='P-'||p.practice_id AND l.practice_id=p.practice_id AND l.kind='practice' AND l.ledger_date=p.practice_date AND l.publish_operation_id=p.confirm_operation_id AND l.status='confirmed'";
// Reuse the existing collection anchor and verify the actual scheduled end in JST.
// No fee, visitor identity, LINE identity or administrative memo is projected.
const activityFrom=" FROM attendances a JOIN practices p ON p.practice_id=a.practice_id JOIN payments y ON y.practice_id=a.practice_id AND y.participant_id=a.participant_id JOIN ledger_rows l ON "+practiceLedger+" WHERE a.participant_id=? AND a.category IN ('member','student','duty','shuttle') AND a.attending=1 AND y.completed=1 AND p.enabled=1 AND p.practice_date BETWEEN ? AND ? AND datetime(p.practice_date||' '||p.end_time,'-9 hours')<=datetime(?)";
const visitorFrom=" FROM visitor_requests v JOIN practices p ON p.practice_id=v.practice_id JOIN attendances a ON a.practice_id=v.practice_id AND a.participant_id=v.participant_id JOIN payments y ON y.practice_id=a.practice_id AND y.participant_id=a.participant_id JOIN ledger_rows l ON "+practiceLedger+" WHERE v.requested_by_member_id=? AND v.status='approved' AND a.category='visitor' AND a.registered_by_member_id=v.requested_by_member_id AND a.attending=1 AND y.completed=1 AND p.enabled=1 AND p.practice_date BETWEEN ? AND ? AND datetime(p.practice_date||' '||p.end_time,'-9 hours')<=datetime(?)";
async function own(db,sub){
 if(typeof sub!=='string'||!/^U[0-9a-f]{32}$/i.test(sub))fail('forbidden');
 const m=await q(db,'SELECT member_id FROM members WHERE line_user_id=? AND active=1',sub).first();
 if(!m?.member_id)fail('forbidden');return m.member_id;
}
async function readBatch(db,ss){
 let a;try{a=await db.batch(ss);}catch{fail('unavailable');}
 if(!Array.isArray(a)||a.length!==ss.length||a.some(x=>x?.success!==true||!Array.isArray(x.results))||a[0].results[0]?.authorized!==1)fail('unavailable');
 return a.slice(1).map(x=>x.results);
}
const authority=(db,sub,id)=>q(db,"SELECT CASE WHEN EXISTS(SELECT 1 FROM members WHERE member_id=? AND line_user_id=? AND active=1) AND EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2) THEN 1 ELSE json_extract('MY_ACTIVITY_GUARD','$.ok') END AS authorized",id,sub);
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const clockOk=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const entryId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const entryCursor=x=>Array.isArray(x)&&x.length===2&&dateOk(x[0])&&entryId(x[1]);
const nextSql="SELECT p.practice_date AS date,p.place,p.start_time AS startTime,p.end_time AS endTime,p.remark FROM attendances a JOIN practices p ON p.practice_id=a.practice_id WHERE a.participant_id=? AND a.category IN ('member','student','duty','shuttle') AND a.attending=1 AND p.enabled=1 AND p.practice_date>=? AND datetime(p.practice_date||' '||p.end_time,'-9 hours')>datetime(?) ORDER BY p.practice_date,p.start_time,p.practice_id LIMIT 1";
const tournamentSql="SELECT a.application_id AS cursorId,s.event_date AS date,t.name,c.name AS category,COALESCE(a.final_rank,a.approved_rank) AS rank FROM app_entry_applications a JOIN app_entry_tournaments t ON t.tournament_id=a.tournament_id JOIN app_entry_categories c ON c.tournament_id=a.tournament_id AND c.category_id=a.category_id JOIN app_entry_application_schedule s ON s.application_id=a.application_id WHERE a.status='approved' AND NOT EXISTS(SELECT 1 FROM app_entry_tournament_operations deleted WHERE deleted.tournament_id=a.tournament_id AND json_extract(deleted.after_json,'$.deleted')=1) AND EXISTS(SELECT 1 FROM app_entry_players own WHERE own.application_id=a.application_id AND own.tournament_id=a.tournament_id AND own.member_id=?) AND s.event_date BETWEEN ? AND ? AND s.event_date<? AND (s.event_date<? OR (s.event_date=? AND a.application_id<?)) ORDER BY s.event_date DESC,a.application_id DESC LIMIT 51";
function tournamentStatement(db,id,lower,upper,today,cursor){const [d,key]=cursor??[today,''];return q(db,tournamentSql,id,lower,upper,today,d,d,key);}
function tournamentPage(rows){
 if(rows.length>51||rows.some(x=>!entryId(x.cursorId)||!dateOk(x.date)||typeof x.name!=='string'||typeof x.category!=='string'||x.rank!==null&&typeof x.rank!=='string'))fail('unavailable');
 return {tournamentHistory:rows.slice(0,50).map(({cursorId,...x})=>x),tournamentNext:rows.length>50?[rows[49].date,rows[49].cursorId]:null};
}
export async function readMyActivity({db,verifiedLineSubject:sub,body:b,now=new Date(),includeExtras=false,storeEnabled=false,entryEnabled=false}={}){
 if(!b||typeof b!=='object'||Array.isArray(b)||(Object.keys(b).length!==2&&!(includeExtras&&entryEnabled&&Object.keys(b).length===3&&b.before===null&&Object.hasOwn(b,'tournamentBefore')&&entryCursor(b.tournamentBefore)))||!Object.hasOwn(b,'year')||!Object.hasOwn(b,'before')||b.year!==null&&(!Number.isSafeInteger(b.year)||b.year<2000||b.year>9999)||b.before!==null&&!dateOk(b.before))fail('invalid_input');
 const today=appNativeNowJst(now),at=now.toISOString(),id=await own(db,sub);
 const lower=b.year===null?'2000-01-01':String(b.year)+'-01-01',upper=b.year===null?today:String(b.year)+'-12-31',args=[id,lower,upper,at];
 if(Object.hasOwn(b,'tournamentBefore')){
  const [rows]=await readBatch(db,[authority(db,sub,id),tournamentStatement(db,id,lower,upper,today,b.tournamentBefore)]);
  return {year:b.year,...tournamentPage(rows)};
 }
 const extras=includeExtras&&b.before===null;
 const statements=[authority(db,sub,id),
 q(db,"SELECT COUNT(*) AS practices,COALESCE(SUM(p.hours),0) AS hours,COUNT(DISTINCT p.place) AS venues,COALESCE(SUM(a.category='duty'),0) AS duty,COALESCE(SUM(a.category='shuttle'),0) AS shuttle"+activityFrom,...args),
 q(db,"SELECT substr(p.practice_date,1,7) AS month,COUNT(*) AS practices,COALESCE(SUM(p.hours),0) AS hours"+activityFrom+" GROUP BY substr(p.practice_date,1,7) ORDER BY month",...args),
 q(db,"SELECT COUNT(*) AS visitors FROM (SELECT DISTINCT p.practice_id,a.participant_id"+visitorFrom+")",...args),
 q(db,"SELECT COUNT(*) AS tournaments FROM app_tournament_assignments a JOIN app_tournament_events e ON e.event_id=a.event_id WHERE a.member_id=? AND e.deleted=0 AND e.event_date BETWEEN ? AND ? AND e.event_date<=?",id,lower,upper,today),
 q(db,"SELECT p.practice_date AS date,p.place,p.start_time AS startTime,p.end_time AS endTime,p.hours,a.category"+activityFrom+" AND (? IS NULL OR p.practice_date<?) ORDER BY p.practice_date DESC LIMIT 31",...args,b.before,b.before)];
 if(extras){statements.push(q(db,nextSql,id,today,at));if(storeEnabled)statements.push(q(db,'SELECT COALESCE(SUM(delta),0) AS balance FROM app_smash_ticket_journal WHERE member_id=?',id));if(entryEnabled)statements.push(tournamentStatement(db,id,lower,upper,today,null));}
 const [summary,months,visitors,tournaments,history,...extraRows]=await readBatch(db,[...statements,...await ledgerReadFence(db)]);
 const totals={...summary[0],...visitors[0],...tournaments[0]};
 if(Object.keys(totals).length!==7||Object.values(totals).some(n=>!integer(n))||months.some(x=>!/^\d{4}-\d{2}$/.test(x.month)||!integer(x.practices)||!integer(x.hours))||history.some(x=>!dateOk(x.date)||!integer(x.hours)))fail('unavailable');
 const data={year:b.year,totals,months,history:history.slice(0,30),nextBefore:history.length>30?history[29].date:null};
 if(extras){
  const [nextRows,...rest]=extraRows,p=nextRows[0]??null;
  if(nextRows.length>1||p&&(!dateOk(p.date)||!clockOk(p.startTime)||!clockOk(p.endTime)||p.startTime>=p.endTime||typeof p.place!=='string'||typeof p.remark!=='string'||Date.parse(p.date+'T'+p.endTime+':00+09:00')<=now.getTime()))fail('unavailable');
  data.asOf=at;data.nextPractice=p;
  if(storeEnabled){const rows=rest.shift();if(rows?.length!==1||!Number.isSafeInteger(rows[0].balance))fail('unavailable');data.ticketBalance=rows[0].balance;}
  if(entryEnabled)Object.assign(data,tournamentPage(rest.shift()));
 }
 return data;
}

 // #1121: one grouped read of the existing eligibility rules, rather than
 // fetching every member's personal history or monthly rows. Internal only.
export async function readActivityTitleRows({db,verifiedLineSubject:sub,now=new Date()}){
 const today=appNativeNowJst(now),at=now.toISOString(),id=await own(db,sub);
 const active=" IN (SELECT member_id FROM members WHERE active=1)";
 const summary=activityFrom.replace('a.participant_id=?','a.participant_id'+active);
 const visits=visitorFrom.replace('v.requested_by_member_id=?','v.requested_by_member_id'+active);
 const fields=['practices','hours','venues','duty','shuttle','visitors','tournaments'];
 const sql="WITH s AS (SELECT a.participant_id AS member_id,COUNT(*) AS practices,COALESCE(SUM(p.hours),0) AS hours,COUNT(DISTINCT p.place) AS venues,COALESCE(SUM(a.category='duty'),0) AS duty,COALESCE(SUM(a.category='shuttle'),0) AS shuttle"+summary+" GROUP BY a.participant_id), v AS (SELECT member_id,COUNT(*) AS visitors FROM (SELECT DISTINCT v.requested_by_member_id AS member_id,p.practice_id,a.participant_id"+visits+") GROUP BY member_id), t AS (SELECT a.member_id,COUNT(*) AS tournaments FROM app_tournament_assignments a JOIN app_tournament_events e ON e.event_id=a.event_id WHERE a.member_id"+active+" AND e.deleted=0 AND e.event_date BETWEEN ? AND ? AND e.event_date<=? GROUP BY a.member_id) SELECT m.member_id,"+fields.map(k=>"COALESCE("+(k==='visitors'?'v':k==='tournaments'?'t':'s')+"."+k+",0) AS "+k).join(',')+" FROM members m LEFT JOIN s USING(member_id) LEFT JOIN v USING(member_id) LEFT JOIN t USING(member_id) WHERE m.active=1 ORDER BY m.member_id LIMIT 1001";
 const [rows]=await readBatch(db,[authority(db,sub,id),q(db,sql,'2000-01-01',today,at,'2000-01-01',today,at,'2000-01-01',today,today),...await ledgerReadFence(db)]);
 if(rows.length>1000||new Set(rows.map(x=>x.member_id)).size!==rows.length||rows.some(x=>typeof x.member_id!=='string'||fields.some(k=>!integer(x[k])))||!rows.some(x=>x.member_id===id))fail('unavailable');
 return rows;
}
