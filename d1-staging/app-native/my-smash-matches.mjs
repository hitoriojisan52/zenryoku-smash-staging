/** Read-only candidate: own completed singles/doubles/trio rounds, bounded per-practice pages.
 * The API/UI will combine pages; no incomplete total is presented as cumulative.
 * Reuse the exact active revision verifier, never parse unverified archive data.
 */
import {revision} from './match-native.mjs';
import {ScheduleWriteError,appNativeNowJst} from './schedule-add.mjs';
const fail=c=>{throw new ScheduleWriteError(c);};
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const safeId=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{3,100}$/.test(s);
const activeQuery='SELECT member_id,display_name FROM members WHERE active=1 ORDER BY member_id LIMIT 1001';
const digest=async rows=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(rows.map(x=>[x.member_id,x.display_name]))))),x=>x.toString(16).padStart(2,'0')).join('');
const page="SELECT p.practice_id,p.practice_date,s.active_revision_id,s.session_version,s.settings_version FROM practices p JOIN match_sessions s ON s.practice_id=p.practice_id WHERE p.enabled=1 AND p.practice_date BETWEEN ? AND ? AND (? IS NULL OR p.practice_date<?) AND datetime(p.practice_date||' '||p.end_time,'-9 hours')<=datetime(?) AND EXISTS(SELECT 1 FROM attendances a WHERE a.practice_id=p.practice_id AND a.participant_id=? AND a.category<>'visitor' AND a.attending=1) ORDER BY p.practice_date DESC,p.practice_id LIMIT 5";
export async function readMyMatches({db,verifiedLineSubject:sub,body:b,now=new Date()}={}){
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==2||!Object.hasOwn(b,'year')||!Object.hasOwn(b,'before')||b.year!==null&&(!Number.isSafeInteger(b.year)||b.year<2000||b.year>9999)||b.before!==null&&!validDate(b.before))fail('invalid_input');
 if(typeof sub!=='string'||!/^U[0-9a-f]{32}$/i.test(sub))fail('forbidden');
 const m=await q(db,'SELECT member_id FROM members WHERE line_user_id=? AND active=1',sub).first();if(!m)fail('forbidden');
 const id=m.member_id,lo=b.year===null?'2000-01-01':b.year+'-01-01',hi=b.year===null?appNativeNowJst(now):b.year+'-12-31',args=[lo,hi,b.before,b.before,now.toISOString(),id];
 const gate=q(db,"SELECT CASE WHEN EXISTS(SELECT 1 FROM members WHERE member_id=? AND line_user_id=? AND active=1) AND EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2) THEN 1 ELSE json_extract('MY_MATCH_GUARD','$.ok') END AS authorized",id,sub);
 let res;try{res=await db.batch([gate,q(db,page,...args),q(db,"SELECT c.* FROM (SELECT * FROM ("+page+") LIMIT 4) p JOIN match_revision_chunks c ON c.practice_id=p.practice_id AND c.revision_id=p.active_revision_id ORDER BY c.practice_id,c.chunk_index LIMIT 193",...args),q(db,"SELECT COUNT(*) AS n FROM ("+page+") p JOIN match_delete_archive_chunks a ON a.practice_id=p.practice_id WHERE a.status<>'completed'",...args),q(db,activeQuery)]);}catch{fail('unavailable');}
 if(!Array.isArray(res)||res.length!==5||res.some(x=>x?.success!==true||!Array.isArray(x.results))||res[0].results[0]?.authorized!==1)fail('unavailable');
 const [,refs,chunks,pending,active]=res.map(x=>x.results);
 if(refs.length>5||chunks.length>192||active.length>1000||pending[0]?.n!==0||new Set(refs.map(x=>x.practice_date)).size!==refs.length)fail('unavailable');
 const names=new Map(active.map(x=>[x.member_id,x.display_name])),peers=new Map(),sessions=[];
 let matches=0,anonymousPairs=0,anonymousOpponents=0;
 const add=(p,kind)=>{const name=names.get(p.participationId);if(p.category==='visitor'||typeof name!=='string'||!name){if(kind==='pairs')anonymousPairs++;else anonymousOpponents++;return;}const v=peers.get(p.participationId)??{memberId:p.participationId,name,pairs:0,opponents:0};v[kind]++;peers.set(p.participationId,v);};
 for(const ref of refs.slice(0,4)){
  const state=await revision(chunks.filter(x=>x.practice_id===ref.practice_id),ref,ref.practice_id);
  const roster=new Map(state.people.map(x=>[x.participationId,x]));let ownMatches=0;
  if(!roster.has(id)||roster.get(id).category==='visitor')continue;
  const seenRounds=new Set();
  for(const round of state.rounds){
   if(!Number.isSafeInteger(round?.roundNumber)||round.roundNumber<1||seenRounds.has(round.roundNumber)||!['completed','running','planned','not_played'].includes(round.state))fail('unavailable');
   seenRounds.add(round.roundNumber);if(round.state!=='completed')continue;
   if(!Array.isArray(round.courts)||round.courts.length<1||round.courts.length>25)fail('unavailable');
   const used=new Set(),courts=new Set();
   for(const c of round.courts){
    if(!Number.isSafeInteger(c?.courtNumber)||c.courtNumber<1||courts.has(c.courtNumber)||!Array.isArray(c.teamA)||!Array.isArray(c.teamB)||!((c.teamA.length===1&&c.teamB.length===1)||([2,3].includes(c.teamA.length)&&[2,3].includes(c.teamB.length))))fail('unavailable');
    courts.add(c.courtNumber);
    for(const x of [...c.teamA,...c.teamB]){if(!safeId(x)||!roster.has(x)||used.has(x))fail('unavailable');used.add(x);}
    const ownTeam=c.teamA.includes(id)?c.teamA:c.teamB.includes(id)?c.teamB:null;if(!ownTeam)continue;
    ownMatches++;for(const x of ownTeam)if(x!==id)add(roster.get(x),'pairs');for(const x of ownTeam===c.teamA?c.teamB:c.teamA)add(roster.get(x),'opponents');
   }
  }
  matches+=ownMatches;if(ownMatches)sessions.push({date:ref.practice_date,matches:ownMatches});
 }
 const activeDigest=await digest(active);let latest;try{latest=await db.batch([gate,q(db,activeQuery)]);}catch{fail('unavailable');}
 if(!Array.isArray(latest)||latest.length!==2||latest.some(x=>x?.success!==true||!Array.isArray(x.results))||latest[0].results[0]?.authorized!==1||latest[1].results.length>1000||await digest(latest[1].results)!==activeDigest)fail('conflict');
 return {activeDigest,year:b.year,matches,anonymousPairs,anonymousOpponents,peers:[...peers.values()].sort((a,b)=>b.pairs-a.pairs||b.opponents-a.opponents||a.memberId.localeCompare(b.memberId)),sessions,nextBefore:refs.length>4?refs[3].practice_date:null};
}
