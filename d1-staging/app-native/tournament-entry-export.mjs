// Admin-only, read-only submission snapshot. No LINE identifiers or unrelated
// member profiles leave the DB. The browser selects cells in its local template.
import {ageOn,entryNotDeletedSql} from './tournament-entry-native.mjs';
const fail=code=>{throw Object.assign(Error(code),{code});};
const q=(db,sql,...v)=>db.prepare(sql).bind(...v);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
export async function readEntryExport({db,verifiedLineSubject:sub,body:b,now=new Date(),archiveProof=null}){
 if(!b||Object.keys(b).length!==2||!id(b.tournamentId)||!Number.isSafeInteger(b.associationYear)||b.associationYear<1900||b.associationYear>9999)fail('invalid_input');
 if(!/^U[a-f0-9]{32}$/i.test(sub??''))fail('forbidden');
 const actor=await q(db,'SELECT member_id FROM members WHERE line_user_id=? AND active=1 AND is_admin=1',sub).first();if(!actor)fail('forbidden');
 const tid=b.tournamentId;
 const queries=[
  [`SELECT tournament_id,name,event_date,venue,version,EXISTS(SELECT 1 FROM app_entry_tournament_operations o WHERE o.tournament_id=app_entry_tournaments.tournament_id AND json_extract(o.response_json,'$.registrationMode')='simple-v1') AS simple_registration FROM app_entry_tournaments WHERE tournament_id=? AND `+entryNotDeletedSql,tid,tid],
  [`SELECT a.application_id,a.version,a.rowid AS submission_order,c.name AS category,a.category_id,c.player_count,c.fields_json,COALESCE(a.final_rank,a.approved_rank) AS rank,a.answers_json,a.fee_yen,sched.event_date,sched.venue FROM app_entry_applications a JOIN app_entry_categories c ON c.tournament_id=a.tournament_id AND c.category_id=a.category_id JOIN app_entry_application_schedule sched ON sched.application_id=a.application_id WHERE a.tournament_id=? AND a.status='approved' ORDER BY a.category_id,a.application_id LIMIT 1001`,tid],
  [`SELECT p.application_id,p.slot,p.member_id,p.external_name,p.external_affiliation,p.external_gender,p.external_consent,p.external_registration_year,p.external_registration_status,m.member_id AS live_member,m.display_name,m.name_kana,mp.gender,mp.birth_date,mp.version AS profile_version FROM app_entry_players p JOIN app_entry_applications a ON a.application_id=p.application_id LEFT JOIN members m ON m.member_id=p.member_id AND m.active=1 LEFT JOIN app_entry_member_profiles mp ON mp.member_id=m.member_id WHERE a.tournament_id=? AND a.status='approved' ORDER BY p.application_id,p.slot LIMIT 10001`,tid]
 ];
 const result=await db.batch([
  q(db,"SELECT CASE WHEN EXISTS(SELECT 1 FROM members WHERE member_id=? AND line_user_id=? AND active=1 AND is_admin=1) AND EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2) THEN 1 ELSE json_extract('ENTRY_EXPORT_GUARD','$.ok') END AS authorized",actor.member_id,sub),
  ...queries.map(([sql,...args])=>q(db,sql,...args))
 ]);
 if(!Array.isArray(result)||result.length!==4||result.some(x=>x?.success!==true||!Array.isArray(x.results))||result[0].results[0]?.authorized!==1)fail('unavailable');
 const [,ts,apps,players]=result.map(x=>x.results);if(ts.length!==1)fail('not_found');if(apps.length>1000||players.length>10000)fail('unavailable');
 if(archiveProof){
  // Exact ordered raw projection, rechecked in the eventual write batch.
  archiveProof.guards=queries.map(([sql,...args],i)=>{const rows=result[i+1].results,columns=Object.keys(rows[0]??{});if(columns.some(k=>!/^\w+$/.test(k)))fail('unavailable');const raw=JSON.stringify(rows.map(r=>columns.map(k=>r[k])));if(raw.length>500000)fail('unavailable');return columns.length?q(db,`SELECT CASE WHEN (SELECT json_group_array(json_array(${columns.join(',')})) FROM (${sql}))=json(?) THEN 1 ELSE json_extract('ENTRY_EXPORT_CHANGED','$.ok') END AS authorized`,...args,raw):q(db,`SELECT CASE WHEN NOT EXISTS(${sql}) THEN 1 ELSE json_extract('ENTRY_EXPORT_CHANGED','$.ok') END AS authorized`,...args);});
 }
 const t=ts[0],byApp=new Map();for(const p of players){if(!byApp.has(p.application_id))byApp.set(p.application_id,[]);byApp.get(p.application_id).push(p)}
 const warnings=[];const applications=apps.map(a=>{
  const rows=byApp.get(a.application_id)??[];if(rows.length!==a.player_count||rows.some((p,i)=>p.slot!==i+1))fail('unavailable');
  const defs=JSON.parse(a.fields_json),answers=JSON.parse(a.answers_json);if(!answers?.team||!Array.isArray(answers.players)||answers.players.length!==rows.length)fail('unavailable');
  return {applicationId:a.application_id,version:a.version,categoryId:a.category_id,category:a.category,rank:a.rank,eventDate:a.event_date,venue:a.venue,feeYen:a.fee_yen,teamFields:answers.team,teamLabels:Object.fromEntries(defs.filter(f=>f.scope==='team').map(f=>[f.id,f.label])),playerLabels:Object.fromEntries(defs.filter(f=>f.scope==='player').map(f=>[f.id,f.label])),players:rows.map((p,i)=>{
   const internal=p.member_id!==null;
   if(internal&&!p.live_member)warnings.push({applicationId:a.application_id,slot:p.slot,code:'MEMBER_INACTIVE'});
   if(!internal&&p.external_consent!==1)fail('unavailable');
   return {slot:p.slot,name:internal?p.display_name??null:p.external_name,kana:internal?p.name_kana??null:answers.externalKanas?.[i]??null,affiliation:internal?null:p.external_affiliation,gender:internal?p.gender:p.external_gender,birthDate:t.simple_registration?null:internal?p.birth_date:null,age:t.simple_registration&&!defs.some(f=>f.id==='entry-age')?null:internal?ageOn(p.birth_date,a.event_date):answers.players[i]?.['entry-age']??null,associationStatus:internal?(p.live_member?'registered':'unset'):p.external_registration_year===b.associationYear?p.external_registration_status??'unset':'unset',profileVersion:internal?p.profile_version??0:null,fields:answers.players[i]};
  })};
 });
 return {tournamentId:tid,name:t.name,eventDate:t.event_date,venue:t.venue,version:t.version,associationYear:b.associationYear,generatedAt:now.toISOString(),applications,warnings,applicationOrder:Object.fromEntries(apps.map(a=>[a.application_id,a.submission_order]))};
}
