// Candidate tournament operations. Not mounted until BFF session/CSRF fence,
// UI, schema application and deploy gate are connected. All identities verified
// by server; no role or LINE subject accepted in request body.
import {appNativeHashRequest,appNativeNowJst} from './schedule-add.mjs';
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const guard=(db,s,...v)=>q(db,"SELECT CASE WHEN ("+s+") THEN 1 ELSE json_extract('TOURNAMENT_GUARD','$.ok') END AS authorized",...v);
export const tournamentErrorDetails=Object.freeze(['TOURNAMENT_DUPLICATE','TOURNAMENT_STALE','TOURNAMENT_CANCELLED','TOURNAMENT_MEMBER_CHANGED']);
const fail=(code,detail)=>{throw Object.assign(new Error(code),{code,...(tournamentErrorDetails.includes(detail)?{detail}:{})});};
const subjectOk=s=>typeof s==='string'&&/^U[0-9a-f]{32}$/i.test(s);
const idOk=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{3,100}$/.test(s);
const opOk=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{12,100}$/.test(s);
const eventOk=s=>typeof s==='string'&&/^TE-[A-Za-z0-9_-]{8,80}$/.test(s);
const exact=(b,keys)=>{if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==keys.length||keys.some(k=>!Object.hasOwn(b,k)))fail('invalid_input');};
const dateOk=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const ready="EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2)";
const authority=(db,sub,id)=>guard(db,ready+" AND EXISTS(SELECT 1 FROM members WHERE member_id=? AND line_user_id=? AND active=1 AND is_admin=1)",id,sub);
async function admin(db,sub){
 if(!subjectOk(sub))fail('forbidden');
 const m=await q(db,'SELECT member_id FROM members WHERE line_user_id=? AND active=1 AND is_admin=1',sub).first();
 if(!m)fail('forbidden');return m.member_id;
}
async function batch(db,ss){
 const rs=await db.batch(ss);
 if(!Array.isArray(rs)||rs.length!==ss.length||rs.some(x=>x?.success!==true))fail('unavailable');
 return rs.map(x=>x.results??[]);
}
const opQuery=(db,id)=>q(db,'SELECT * FROM app_tournament_operations WHERE operation_id=?',id);
const eventQuery=(db,id)=>q(db,'SELECT * FROM app_tournament_events WHERE event_id=?',id);
const membersQuery=(db,id)=>q(db,'SELECT member_id,credited FROM app_tournament_assignments WHERE event_id=? ORDER BY member_id',id);
const program="(SELECT state FROM app_smash_ticket_program WHERE singleton_key='smash')";
function replay(op,actor,hash,eventId){
 if(op.actor_member_id!==actor||op.event_id!==eventId)fail('conflict');
 let v;try{v=JSON.parse(op.response_json);}catch{fail('unavailable');}
 if(v.cancelled===true)fail('conflict','TOURNAMENT_CANCELLED');
 if(op.request_hash!==hash)fail('conflict');return v;
}
export async function changeTournament({db,verifiedLineSubject:sub,body:b,now=new Date(),auditHmacKey}={}){
 const deleting=b?.action==='delete';
 exact(b,deleting?['action','operationId','eventId','expectedVersion']:['action','operationId','eventId','expectedVersion','date','name','memo','memberIds']);
 if(!['save','delete'].includes(b.action)||!opOk(b.operationId)||!eventOk(b.eventId)||!Number.isSafeInteger(b.expectedVersion)||b.expectedVersion<0||b.expectedVersion>=Number.MAX_SAFE_INTEGER)fail('invalid_input');
 const today=appNativeNowJst(now),at=now.toISOString();
 let name='',memo='',ids=[];
 if(!deleting){
  name=typeof b.name==='string'?b.name.trim():'';
  memo=typeof b.memo==='string'?b.memo.trim():null;
  if(!dateOk(b.date)||b.date>today||!name||name.length>100||memo===null||memo.length>200||!Array.isArray(b.memberIds)||!b.memberIds.length||b.memberIds.length>100||b.memberIds.some(x=>!idOk(x))||new Set(b.memberIds).size!==b.memberIds.length)fail('invalid_input');
  ids=[...b.memberIds].sort();
 }
 const actor=await admin(db,sub),id=b.eventId,opId=b.operationId;
 const hash=await appNativeHashRequest(auditHmacKey,['tournament.v1',actor,b.action,id,b.expectedVersion,deleting?null:[b.date,name,memo,ids]]);
 const duplicateQuery=q(db,'SELECT event_id FROM app_tournament_events WHERE deleted=0 AND event_date=? AND name=? AND event_id<>? LIMIT 1',deleting?'':b.date,name,id);
 const [,ops,events,assignments,duplicates]=await batch(db,[authority(db,sub,actor),opQuery(db,opId),eventQuery(db,id),membersQuery(db,id),duplicateQuery]);
 if(ops.length)return replay(ops[0],actor,hash,id);
 const old=events[0];
 if(old?(old.deleted!==0||old.version!==b.expectedVersion):(deleting||b.expectedVersion!==0))fail('conflict','TOURNAMENT_STALE');
 if(!deleting&&duplicates.length)fail('conflict','TOURNAMENT_DUPLICATE');
 const oldIds=assignments.map(x=>x.member_id);
 const added=ids.filter(x=>!oldIds.includes(x)),removed=oldIds.filter(x=>!ids.includes(x));
 const jsAdded=JSON.stringify(added),jsRemoved=JSON.stringify(removed);
 const ss=[authority(db,sub,actor),
  guard(db,program+" IN ('inactive','active','retired') AND NOT EXISTS(SELECT 1 FROM app_tournament_operations WHERE operation_id=?)",opId),
  guard(db,old?"EXISTS(SELECT 1 FROM app_tournament_events WHERE event_id=? AND deleted=0 AND version=?)":"NOT EXISTS(SELECT 1 FROM app_tournament_events WHERE event_id=?)",...(old?[id,b.expectedVersion]:[id])),
  guard(db,"NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM members m WHERE m.member_id=j.value AND m.active=1))",jsAdded),
  guard(db,"(SELECT json_group_array(json_array(member_id,credited)) FROM (SELECT member_id,credited FROM app_tournament_assignments WHERE event_id=? ORDER BY member_id))=?",id,JSON.stringify(assignments.map(x=>[x.member_id,x.credited])))];
 if(old){
  ss.push(deleting?q(db,'UPDATE app_tournament_events SET deleted=1,version=version+1 WHERE event_id=? AND version=?',id,b.expectedVersion):q(db,'UPDATE app_tournament_events SET event_date=?,name=?,memo=?,version=version+1 WHERE event_id=? AND version=?',b.date,name,memo,id,b.expectedVersion));
 }else{
  ss.push(q(db,"INSERT INTO app_tournament_events(event_id,event_date,name,memo,registered_at,registered_by,version,initial_ticket_active) VALUES(?,?,?,?,?,?,1,CASE WHEN "+program+"='active' THEN 1 ELSE 0 END)",id,b.date,name,memo,at,actor));
 }
 ss.push(guard(db,'changes()=1'));
 // Remove only credits that were actually issued. Signed journal is the
 // balance authority; cancellation may create a negative balance.
 ss.push(q(db,"INSERT INTO app_smash_ticket_journal(operation_id,member_id,kind,source_id,delta,at_raw) SELECT ?,member_id,'tournament',event_id,-credited,? FROM app_tournament_assignments WHERE event_id=? AND credited>0 AND member_id IN (SELECT value FROM json_each(?))",opId,at,id,jsRemoved));
 ss.push(q(db,'DELETE FROM app_tournament_assignments WHERE event_id=? AND member_id IN (SELECT value FROM json_each(?))',id,jsRemoved),guard(db,'changes()=?',removed.length));
 // Corrections use eligibility at the original tournament registration.
 // Re-enabling a card later cannot turn a formerly ineligible event into credit.
 ss.push(q(db,"INSERT INTO app_tournament_assignments(event_id,member_id,credited) SELECT e.event_id,j.value,CASE WHEN e.initial_ticket_active=1 AND "+program+"='active' AND COALESCE((SELECT h.eligible FROM app_smash_eligibility_events h WHERE h.member_id=j.value AND h.at_raw<=e.registered_at ORDER BY h.at_raw DESC,h.revision DESC LIMIT 1),0)=1 THEN 2 ELSE 0 END FROM app_tournament_events e CROSS JOIN json_each(?) j WHERE e.event_id=?",jsAdded,id),guard(db,'changes()=?',added.length));
 ss.push(q(db,"INSERT INTO app_smash_ticket_journal(operation_id,member_id,kind,source_id,delta,at_raw) SELECT ?,member_id,'tournament',event_id,credited,? FROM app_tournament_assignments WHERE event_id=? AND credited>0 AND member_id IN (SELECT value FROM json_each(?))",opId,at,id,jsAdded));
 const response={operationId:opId,eventId:id,version:b.expectedVersion+1,deleted:deleting};
 ss.push(q(db,"INSERT INTO app_tournament_operations(operation_id,actor_member_id,event_id,request_hash,at_raw,before_json,after_json,response_json) SELECT ?,?,?,?,?,?,json_object('event',json_object('date',event_date,'name',name,'memo',memo,'version',version,'deleted',deleted),'assignments',json((SELECT json_group_array(json_object('member_id',member_id,'credited',credited)) FROM (SELECT member_id,credited FROM app_tournament_assignments WHERE event_id=? ORDER BY member_id)))),? FROM app_tournament_events WHERE event_id=?",opId,actor,id,hash,at,JSON.stringify({event:old??null,assignments}),id,JSON.stringify(response),id),guard(db,'changes()=1'));
 try{await batch(db,ss);}catch{
  // A lost reply may follow a committed transaction. First inspect the exact
  // operation receipt, then classify only independently verifiable conflicts.
  let snapshot;try{snapshot=await batch(db,[authority(db,sub,actor),opQuery(db,opId),eventQuery(db,id),duplicateQuery,q(db,"SELECT COUNT(*) AS n FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM members m WHERE m.member_id=j.value AND m.active=1)",jsAdded)]);}catch{fail('result_unknown');}
  const [,committed,current,duplicate,missing]=snapshot;
  if(committed.length)return replay(committed[0],actor,hash,id);
  if(!deleting&&duplicate.length)fail('conflict','TOURNAMENT_DUPLICATE');
  if(old?(current[0]?.version!==b.expectedVersion||current[0]?.deleted!==0):current.length)fail('conflict','TOURNAMENT_STALE');
  if(missing[0]?.n>0)fail('conflict','TOURNAMENT_MEMBER_CHANGED');
  fail('result_unknown');
 }
 return response;
}
export async function lookupTournament({db,verifiedLineSubject:sub,body:b,now=new Date(),auditHmacKey}={}){
 const cancel=b?.cancel===true;
 exact(b,cancel?['operationId','eventId','version','deleted','cancel']:['operationId']);
 if(!opOk(b.operationId)||cancel&&(!eventOk(b.eventId)||!Number.isSafeInteger(b.version)||b.version<1||typeof b.deleted!=='boolean'))fail('invalid_input');
 const actor=await admin(db,sub),id=b.operationId;
 let rows;
 if(cancel){
  // A durable terminal receipt prevents a delayed original write from
  // committing after the user has abandoned it. Existing committed receipts
  // always win. No event, assignment or reward is deleted/modified.
  const response={operationId:id,eventId:b.eventId,version:b.version,deleted:b.deleted,cancelled:true};
  const hash=await appNativeHashRequest(auditHmacKey,['tournament.cancel.v1',actor,id,b.eventId,b.version,b.deleted]);
  [, ,rows]=await batch(db,[authority(db,sub,actor),q(db,"INSERT INTO app_tournament_operations(operation_id,actor_member_id,event_id,request_hash,at_raw,before_json,after_json,response_json) VALUES(?,?,?,?,?,'null','null',?) ON CONFLICT(operation_id) DO NOTHING",id,actor,b.eventId,hash,now.toISOString(),JSON.stringify(response)),opQuery(db,id)]);
 }else{[,rows]=await batch(db,[authority(db,sub,actor),opQuery(db,id)]);}
 if(!rows.length){if(cancel)fail('result_unknown');return {found:false};}
 if(rows[0].actor_member_id!==actor)fail('forbidden');
 let result;try{result=JSON.parse(rows[0].response_json);}catch{fail('unavailable');}
 if(cancel&&(result.eventId!==b.eventId||result.version!==b.version||result.deleted!==b.deleted))fail('conflict');
 return {found:true,result};
}
export async function readTournaments({db,verifiedLineSubject:sub,body:b}={}){
 exact(b,['year']);
 if(b.year!==null&&(!Number.isSafeInteger(b.year)||b.year<2000||b.year>9999))fail('invalid_input');
 const actor=await admin(db,sub),year=b.year===null?null:String(b.year);
 const [,events,assignments,available,yearRows]=await batch(db,[authority(db,sub,actor),
  q(db,"SELECT event_id,event_date,name,memo,version FROM app_tournament_events WHERE deleted=0 AND (? IS NULL OR substr(event_date,1,4)=?) ORDER BY event_date DESC,event_id LIMIT 1001",year,year),
  q(db,"SELECT a.event_id,a.member_id,COALESCE(m.display_name,(SELECT h.display_name FROM withdrawal_history h WHERE h.member_id=a.member_id AND h.state='completed' ORDER BY h.withdrawn_at_raw DESC,h.operation_id DESC LIMIT 1),'退会済み') AS name,CASE WHEN m.active=1 THEN 1 ELSE 0 END AS active FROM app_tournament_assignments a JOIN app_tournament_events e ON e.event_id=a.event_id LEFT JOIN members m ON m.member_id=a.member_id WHERE e.deleted=0 AND (? IS NULL OR substr(e.event_date,1,4)=?) ORDER BY a.event_id,a.member_id LIMIT 10001",year,year),
  q(db,"SELECT member_id,display_name FROM members WHERE active=1 ORDER BY name_kana,member_id LIMIT 1001"),q(db,"SELECT DISTINCT substr(event_date,1,4) AS year FROM app_tournament_events WHERE deleted=0 ORDER BY year DESC LIMIT 201")]);
 if(events.length>1000||assignments.length>10000||available.length>1000||yearRows.length>200)fail('unavailable');
 const byEvent=new Map(),counts=new Map();
 for(const a of assignments){if(!byEvent.has(a.event_id))byEvent.set(a.event_id,[]);byEvent.get(a.event_id).push({memberId:a.member_id,name:a.name,active:a.active===1});const c=counts.get(a.member_id)??{memberId:a.member_id,name:a.name,active:a.active===1,count:0};c.count++;counts.set(a.member_id,c);}
 return {years:yearRows.map(x=>Number(x.year)),events:events.map(e=>({eventId:e.event_id,date:e.event_date,name:e.name,memo:e.memo,version:e.version,members:byEvent.get(e.event_id)??[]})),members:[...counts.values()].sort((a,b)=>b.count-a.count||a.memberId.localeCompare(b.memberId)),available:available.map(m=>({memberId:m.member_id,name:m.display_name}))};
}
