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
function* completedCourts(state,roster){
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
    yield c;
   }
  }
}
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
  for(const c of completedCourts(state,roster)){
   const ownTeam=c.teamA.includes(id)?c.teamA:c.teamB.includes(id)?c.teamB:null;if(!ownTeam)continue;
   ownMatches++;for(const x of ownTeam)if(x!==id)add(roster.get(x),'pairs');for(const x of ownTeam===c.teamA?c.teamB:c.teamA)add(roster.get(x),'opponents');
  }
  matches+=ownMatches;if(ownMatches)sessions.push({date:ref.practice_date,matches:ownMatches});
 }
 const activeDigest=await digest(active);let latest;try{latest=await db.batch([gate,q(db,activeQuery)]);}catch{fail('unavailable');}
 if(!Array.isArray(latest)||latest.length!==2||latest.some(x=>x?.success!==true||!Array.isArray(x.results))||latest[0].results[0]?.authorized!==1||latest[1].results.length>1000||await digest(latest[1].results)!==activeDigest)fail('conflict');
 return {activeDigest,year:b.year,matches,anonymousPairs,anonymousOpponents,peers:[...peers.values()].sort((a,b)=>b.pairs-a.pairs||b.opponents-a.opponents||a.memberId.localeCompare(b.memberId)),sessions,nextBefore:refs.length>4?refs[3].practice_date:null};
}

/** All active-member achievements, read-only. Each practice is verified once
 * across the bounded pages. Only an encrypted, actor-bound cursor leaves the
 * server until a complete, consistent snapshot is available. No DB writes. */
const titlePracticeLimit=1000,titleMemberLimit=120,titlePageSize=4,titleCursorLimit=16000,titleCursorMs=15*60*1000;
const titleManifest="SELECT p.practice_id,p.practice_date,s.active_revision_id,s.session_version,s.settings_version,(SELECT c.sha256 FROM match_revision_chunks c WHERE c.practice_id=p.practice_id AND c.revision_id=s.active_revision_id AND c.chunk_index=1) AS revision_sha,(SELECT json_group_array(participant_id) FROM (SELECT a.participant_id FROM attendances a JOIN members m ON m.member_id=a.participant_id AND m.active=1 WHERE a.practice_id=p.practice_id AND a.category<>'visitor' AND a.attending=1 ORDER BY a.participant_id)) AS eligible,(SELECT COUNT(*) FROM match_delete_archive_chunks a WHERE a.practice_id=p.practice_id AND a.status<>'completed') AS pending FROM practices p JOIN match_sessions s ON s.practice_id=p.practice_id WHERE p.enabled=1 AND p.practice_date BETWEEN '2000-01-01' AND ? AND datetime(p.practice_date||' '||p.end_time,'-9 hours')<=datetime(?) AND EXISTS(SELECT 1 FROM attendances a JOIN members m ON m.member_id=a.participant_id AND m.active=1 WHERE a.practice_id=p.practice_id AND a.category<>'visitor' AND a.attending=1) ";
const titleManifestOrder=" ORDER BY p.practice_date DESC,p.practice_id LIMIT ?";
const TE=new TextEncoder(),TD=new TextDecoder();
const cursorPattern=/^[A-Za-z0-9_-]+$/;
const b64=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
function unb64(s){
 if(typeof s!=='string'||!cursorPattern.test(s)||s.length%4===1)throw Error('cursor');
 return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
}
const hex=bytes=>Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
const manifestRows=refs=>refs.map(x=>[x.practice_id,x.practice_date,x.active_revision_id,x.session_version,x.settings_version,x.revision_sha,x.eligible,x.pending]);
const titleHash=(refs,active)=>crypto.subtle.digest('SHA-256',TE.encode(JSON.stringify([manifestRows(refs),active.map(x=>[x.member_id,x.display_name])]))).then(hex);
// Each page is bound to the original full snapshot by a 128-bit SHA-256
// prefix; the complete snapshot is checked with full SHA-256 at the end.
const pageDigest=async refs=>new Uint8Array(await crypto.subtle.digest('SHA-256',TE.encode(JSON.stringify(manifestRows(refs))))).slice(0,16);
const boundedCount=x=>Number.isSafeInteger(x)&&x>=0&&x<=10000000;
async function cursorKey(secret){
 if(typeof secret!=='string'||secret.length<32)fail('unavailable');
 const h=await crypto.subtle.importKey('raw',TE.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return crypto.subtle.importKey('raw',await crypto.subtle.sign('HMAC',h,TE.encode('my-smash-match-title-cursor-v1')),'AES-GCM',false,['encrypt','decrypt']);
}
const cursorAad=(id,sub,tag)=>TE.encode(JSON.stringify(['my-smash-match-title-cursor-v1',id,sub,tag]));
async function sealTitleCursor(state,secret,aad){
 const iv=crypto.getRandomValues(new Uint8Array(12)),key=await cursorKey(secret);
 const body=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},key,TE.encode(JSON.stringify(state))));
 const token=b64(iv)+'.'+b64(body);if(token.length>titleCursorLimit)fail('unavailable');return token;
}
async function openTitleCursor(token,secret,aad){
 if(typeof token!=='string'||token.length>titleCursorLimit||!/^[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+$/.test(token))fail('invalid_input');
 const key=await cursorKey(secret);
 try{
  const [a,b]=token.split('.'),iv=unb64(a),cipher=unb64(b);
  if(iv.length!==12||b64(iv)!==a||b64(cipher)!==b)throw Error('cursor');
  return JSON.parse(TD.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad},key,cipher)));
 }catch{fail('invalid_input');}
}
const mark=(bits,n,x,y)=>{const k=x*n+y;bits[k>>3]|=1<<(k&7);};
const count=(bits,n,x)=>{let s=0;for(let y=0;y<n;y++){const k=x*n+y;if(bits[k>>3]&(1<<(k&7)))s++;}return s;};
export async function readMatchTitlePage({db,memberId:id,verifiedLineSubject:sub,now=new Date(),cursor=null,auditHmacKey,sessionTag=''}={}){
 if(!safeId(id)||typeof sub!=='string'||!/^U[0-9a-f]{32}$/i.test(sub)||typeof sessionTag!=='string')fail('forbidden');
 const at=now.getTime(),args=[appNativeNowJst(now),now.toISOString()],aad=cursorAad(id,sub,sessionTag);
 // Decode and authenticate before making any additional history reads.
 const prior=cursor===null?null:await openTitleCursor(cursor,auditHmacKey,aad);
 if(prior&&(!Number.isSafeInteger(prior.expires)||prior.expires<=at||prior.expires>at+titleCursorMs||! /^[a-f0-9]{64}$/.test(prior.hash||'')||! /^[a-f0-9]{64}$/.test(prior.activeHash||'')||!Number.isSafeInteger(prior.total)||prior.total>titlePracticeLimit||!Number.isSafeInteger(prior.offset)||prior.offset<1||prior.offset>=prior.total||prior.offset%titlePageSize!==0||!validDate(prior.before)))fail('conflict');
 const gate=q(db,"SELECT CASE WHEN EXISTS(SELECT 1 FROM members WHERE member_id=? AND line_user_id=? AND active=1) AND EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2) THEN 1 ELSE json_extract('MY_MATCH_TITLE_GUARD','$.ok') END AS authorized",id,sub);
 async function batch(ss){
  let r;try{r=await db.batch(ss);}catch{fail('unavailable');}
  if(!Array.isArray(r)||r.length!==ss.length||r.some(x=>x?.success!==true||!Array.isArray(x.results))||r[0].results[0]?.authorized!==1)fail('unavailable');
  return r.slice(1).map(x=>x.results);
 }
 // Full manifest at start/end only. A continuation reads just its exact
 // keyset page and the active-member roster, avoiding O(history^2) reads.
 const snapshot=(before=null,limit=titlePracticeLimit+1)=>batch([gate,q(db,titleManifest+(before===null?'':' AND p.practice_date<?')+titleManifestOrder,...args,...(before===null?[]:[before]),limit),q(db,activeQuery)]);
 const before=prior?.before??null,[refs,active]=await snapshot(before,prior?titlePageSize:titlePracticeLimit+1),n=active.length;
 if(new Set(active.map(x=>x.member_id)).size!==n||!active.some(x=>x.member_id===id)||active.some(x=>!safeId(x.member_id)||typeof x.display_name!=='string'))fail('unavailable');
 if(refs.length>titlePracticeLimit||n>titleMemberLimit){if(prior)fail('conflict');return {rows:null,cursor:null,limited:true};}
 if(new Set(refs.map(x=>x.practice_date)).size!==refs.length||refs.some(x=>!safeId(x.practice_id)||!validDate(x.practice_date)||x.pending!==0||! /^[a-f0-9]{64}$/.test(x.revision_sha||'')))fail('conflict');
 const activeHash=await digest(active),bytes=Math.ceil(n*n/8),index=new Map(active.map((x,i)=>[x.member_id,i])),names=new Map(active.map(x=>[x.member_id,x.display_name]));
 const total=prior?.total??refs.length,hash=prior?.hash??await titleHash(refs,active);
 let offset=0,matches=Array(n).fill(0),pairs=new Uint8Array(bytes),opponents=new Uint8Array(bytes),remainingHashes;
 if(prior){
  if(prior.activeHash!==activeHash||refs.length!==Math.min(titlePageSize,total-prior.offset)||!Array.isArray(prior.matches)||prior.matches.length!==n||prior.matches.some(x=>!boundedCount(x)))fail('conflict');
  try{pairs=unb64(prior.pairs);opponents=unb64(prior.opponents);remainingHashes=unb64(prior.pageHashes);}catch{fail('conflict');}
  if(pairs.length!==bytes||opponents.length!==bytes||remainingHashes.length!==16*Math.ceil((total-prior.offset)/titlePageSize)||hex(remainingHashes.slice(0,16))!==hex(await pageDigest(refs)))fail('conflict');
  remainingHashes=remainingHashes.slice(16);offset=prior.offset;matches=prior.matches;
 }else{
  const groups=[];for(let i=titlePageSize;i<refs.length;i+=titlePageSize)groups.push(refs.slice(i,i+titlePageSize));
  remainingHashes=new Uint8Array(groups.length*16);
  for(let i=0;i<groups.length;i++)remainingHashes.set(await pageDigest(groups[i]),i*16);
 }
 const group=prior?refs:refs.slice(0,titlePageSize);
 if(group.length){
  const ids=group.map(x=>x.practice_id),ph=ids.map(()=>'?').join(',');
  const [chunks]=await batch([gate,q(db,"SELECT c.* FROM match_revision_chunks c JOIN match_sessions s ON s.practice_id=c.practice_id AND s.active_revision_id=c.revision_id WHERE c.practice_id IN ("+ph+") ORDER BY c.practice_id,c.chunk_index LIMIT 193",...ids)]);
  if(chunks.length>192||chunks.some(x=>typeof x.state_json_chunk!=='string'))fail('conflict');
  for(const ref of group){
   let eligible;try{eligible=JSON.parse(ref.eligible);}catch{fail('conflict');}
   if(!Array.isArray(eligible)||eligible.length>n||new Set(eligible).size!==eligible.length||eligible.some(x=>!index.has(x)))fail('conflict');
   const cs=chunks.filter(x=>x.practice_id===ref.practice_id);if(cs[0]?.sha256!==ref.revision_sha)fail('conflict');
   const state=await revision(cs,ref,ref.practice_id),roster=new Map(state.people.map(x=>[x.participationId,x])),allowed=new Set(eligible);
   const peerOk=x=>roster.get(x).category!=='visitor'&&index.has(x)&&!!names.get(x);
   for(const c of completedCourts(state,roster))for(const [team,other] of [[c.teamA,c.teamB],[c.teamB,c.teamA]])for(const x of team){
    if(!allowed.has(x)||roster.get(x).category==='visitor')continue;
    const xi=index.get(x);matches[xi]++;if(!boundedCount(matches[xi]))fail('unavailable');
    for(const y of team)if(y!==x&&peerOk(y))mark(pairs,n,xi,index.get(y));
    for(const y of other)if(peerOk(y))mark(opponents,n,xi,index.get(y));
   }
  }
 }
 const next=offset+group.length;
 if(next<total){
  // Recheck only this page; the global fingerprint is checked once on completion.
  const [latest,current]=await snapshot(before,titlePageSize);if(await titleHash(latest,current)!==await titleHash(group,active)||remainingHashes.length!==16*Math.ceil((total-next)/titlePageSize))fail('conflict');
  const state={hash,activeHash,total,offset:next,before:group.at(-1).practice_date,pageHashes:b64(remainingHashes),expires:prior?.expires??at+titleCursorMs,matches,pairs:b64(pairs),opponents:b64(opponents)};
  return {rows:null,cursor:await sealTitleCursor(state,auditHmacKey,aad),limited:false};
 }
 const [latest,current]=await snapshot();if(await titleHash(latest,current)!==hash)fail('conflict');
 return {rows:active.map((x,i)=>({member_id:x.member_id,matches:matches[i],pairs:count(pairs,n,i),opponents:count(opponents,n,i)})),cursor:null,limited:false};
}
