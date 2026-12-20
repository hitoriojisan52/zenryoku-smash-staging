import {effectiveDutySql} from './effective-role.mjs';
/** App-native match domain using the existing MatchEngine. No legacy data import.
 * All state versions, pointer, roster fence and audits commit in one D1 batch. */
import Core from './match-engine.mjs';
import {runtimeOriginMatches} from './runtime-identity.mjs';
import {ScheduleWriteError,appNativeNowJst,appNativeHashRequest,appNativeLookupOperation} from './schedule-add.mjs';
export const matchErrorDetails=Object.freeze(['MATCH_INVALID_ROSTER','MATCH_INVALID_COURTS','MATCH_INVALID_GROUP','MATCH_INVALID_LOOKAHEAD','MATCH_GROUP_INFEASIBLE','MATCH_NO_FEASIBLE_MATCH','MATCH_NO_NEXT_ROUND','MATCH_LINEUP_PARTICIPANT','MATCH_LINEUP_COURT','MATCH_LINEUP_GROUP','MATCH_LINEUP_DUPLICATE','MATCH_INVALID_LINEUP','MATCH_INVALID_STATE','MATCH_VERSION_CONFLICT','MATCH_UNDO_NOT_ALLOWED','MATCH_OP_ID_REUSE','MATCH_BAD_REQUEST','MATCH_NOT_FOUND','MATCH_NOT_CREATED','MATCH_ALREADY_CREATED','MATCH_DATA_UNVERIFIED','MATCH_CAPACITY','MATCH_SHARE_LIMIT','MATCH_SHARE_EXPIRED','MATCH_RESTORE_ROSTER','MATCH_RESTORE_EXISTING','MATCH_RESTORE_UNAVAILABLE']);
const fail=(c,detail)=>{const e=new ScheduleWriteError(c);if(matchErrorDetails.includes(detail))e.detail=detail;throw e;};
const coreDetails=Object.freeze({INVALID_ROSTER:'MATCH_INVALID_ROSTER',INVALID_COURTS:'MATCH_INVALID_COURTS',INVALID_GROUP:'MATCH_INVALID_GROUP',INVALID_LOOKAHEAD:'MATCH_INVALID_LOOKAHEAD',NO_FEASIBLE_MATCH:'MATCH_NO_FEASIBLE_MATCH',NO_NEXT_ROUND:'MATCH_NO_NEXT_ROUND',INVALID_STATE:'MATCH_INVALID_STATE',VERSION_CONFLICT:'MATCH_VERSION_CONFLICT',UNDO_NOT_ALLOWED:'MATCH_UNDO_NOT_ALLOWED',OP_ID_REUSE:'MATCH_OP_ID_REUSE',BAD_REQUEST:'MATCH_BAD_REQUEST',NOT_FOUND:'MATCH_NOT_FOUND'});
function coreFailure(e){
 if(e?.code==='INVALID_LINEUP'){
  const reason=String(e.message||''),kinds=[['除外・欠席中の参加者','MATCH_LINEUP_PARTICIPANT'],['使用停止中のコート','MATCH_LINEUP_COURT'],['固定グループの組み合わせが変わりました','MATCH_LINEUP_GROUP'],['参加者の重複','MATCH_LINEUP_DUPLICATE']].filter(([text])=>reason.includes(text));
  fail('conflict',kinds.length===1?kinds[0][1]:'MATCH_INVALID_LINEUP');
 }
 if(Object.hasOwn(coreDetails,e?.code)){
  fail(['INVALID_COURTS','INVALID_GROUP','INVALID_LOOKAHEAD','BAD_REQUEST'].includes(e.code)?'invalid_input':'conflict',coreDetails[e.code]);
 }
 throw e;
}
// The existing generator constructs teams deterministically before scoring.
// A single candidate is sufficient to prove whether at least one match exists.
function requireFeasible(state,detail,code='conflict'){
 let possible;try{possible=Core.generateOne(state.people,state.settings,[],1,17,1);}catch(e){coreFailure(e);}
 if(!possible)fail(code,detail);
}
function newlyGrouped(before,after){
 const key=g=>JSON.stringify(g.participationIds.slice().sort());
 const old=new Set(before.filter(g=>g.enabled!==false).map(key));
 return after.some(g=>g.enabled!==false&&!old.has(key(g)));
}
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const guard=(db,s,...v)=>q(db,"SELECT CASE WHEN ("+s+") THEN 1 ELSE json_extract('MATCH_GUARD_FAILED','$.ok') END AS authorized",...v);
const idOk=x=>typeof x==='string'&&/^PR-[A-Za-z0-9_-]{8,96}$/.test(x);
const opOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{12,80}$/.test(x);
const personOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{3,100}$/.test(x);
const ver=x=>Number.isSafeInteger(x)&&x>=1&&x<Number.MAX_SAFE_INTEGER;
const exact=(b,keys)=>{if(!b||Array.isArray(b)||Object.keys(b).length!==keys.length||keys.some(k=>!Object.hasOwn(b,k)))fail('invalid_input');};
const duty=db=>"(m.is_admin=1 OR "+effectiveDutySql(db.pinAuthorityEnabled===true)+")";
async function actor(db,sub,write=false){
 if(typeof sub!=='string'||!/^U[0-9a-f]{32}$/i.test(sub))fail('forbidden');
 const m=await q(db,"SELECT m.member_id,m.display_name,m.is_admin,CASE WHEN "+duty(db)+" THEN 1 ELSE 0 END AS can_manage FROM members m WHERE m.line_user_id=? AND m.active=1",sub).first();
 if(!m?.member_id||write&&m.can_manage!==1)fail('forbidden');return m;
}
const role=m=>m.is_admin===1?'admin':m.can_manage===1?'duty':'member';
const auth=(db,sub,m,write=false)=>guard(db,"EXISTS(SELECT 1 FROM members m WHERE m.member_id=? AND m.line_user_id=? AND m.active=1"+(write?" AND "+duty(db):"")+") AND EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2)",m.member_id,sub);
async function batch(db,stmts,write=false){
 let a;try{a=await db.batch(stmts);}catch{fail(write?'result_unknown':'unavailable');}
 if(!Array.isArray(a)||a.length!==stmts.length||a.some(x=>x?.success!==true||x.results?.some(y=>Object.hasOwn(y,'authorized')&&y.authorized!==1)))fail(write?'result_unknown':'unavailable');return a.map(x=>x.results);
}
const done=data=>({ok:true,data}),bytes=s=>new TextEncoder().encode(s).length;
const sha=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
const MAX=512000;
const split=s=>{if(bytes(s)>MAX)fail('conflict','MATCH_CAPACITY');const chars=Array.from(s),out=[];for(let i=0;i<chars.length;i+=12000)out.push(chars.slice(i,i+12000).join(''));if(!out.length||out.length>48)fail('conflict','MATCH_CAPACITY');return out;};
const specs=[
 ['practices','practice_id practice_date place start_time end_time hours enabled remark version confirm_operation_id','practice_id'],
 ['match_sessions','practice_id active_revision_id session_version settings_version updated_at_raw','practice_id'],
 ['match_revision_chunks','revision_id practice_id stage state_json_chunk sha256 operation_id created_at_raw chunk_index chunk_total','revision_id,chunk_index'],
 ['match_operation_audit','operation_id practice_id actor_member_id action session_version created_at_raw details','operation_id'],
 ['guest_links','token_hash practice_id expires_at_raw revoked_at_raw issued_by_member_id created_at_raw','token_hash']
];
const snapshotSql=([table,fields,order])=>{const cols=fields.split(' ');return "SELECT json_group_array(json_object("+cols.map(c=>"'"+c+"',"+c).join(',')+")) AS payload FROM (SELECT "+cols.join(',')+" FROM "+table+" WHERE practice_id=? ORDER BY "+order+")";};
const rosterSql="SELECT a.participant_id AS participationId,COALESCE(NULLIF(m.display_name,''),a.display_name) AS name,COALESCE(NULLIF(m.name_kana,''),a.name_kana) AS nameKana,a.category,a.attending,a.remark AS memo,a.version FROM attendances a LEFT JOIN members m ON m.member_id=a.participant_id AND a.category<>'visitor' AND m.active=1 WHERE a.practice_id=? ORDER BY a.participant_id";
const rosterSnap="SELECT json_group_array(json_array(participationId,name,nameKana,category,attending,memo,version)) AS payload FROM ("+rosterSql+")";
function decodeRoster(raw){let a;try{a=JSON.parse(raw);}catch{fail('unavailable');}if(!Array.isArray(a)||a.length>100||a.some(x=>!personOk(x[0])||typeof x[1]!=='string'||typeof x[2]!=='string'||!['member','student','visitor','duty','shuttle'].includes(x[3])||![0,1].includes(x[4])||typeof x[5]!=='string'||!Number.isSafeInteger(x[6])))fail('conflict');return a.map(x=>({participationId:x[0],name:x[1],nameKana:x[2],category:x[3],attending:x[4]===1,memo:x[5]}));}
// The persisted revision already contains the creation roster. Keep it separate
// from live attendance, and reject malformed/duplicate snapshots before use.
function fixedPeople(state){
 const a=state?.people;
 if(!Array.isArray(a)||a.length>100||new Set(a.map(x=>x?.participationId)).size!==a.length||a.some(x=>!x||!personOk(x.participationId)||typeof x.name!=='string'||typeof x.nameKana!=='string'||!['member','student','visitor','duty','shuttle'].includes(x.category)||typeof x.attending!=='boolean'||typeof x.memo!=='string'))fail('conflict');
 return a;
}
export async function revision(rows,ref,id){
 if(!ref)return null;
 if(!rows.length||rows.length>48||rows.some((x,i)=>x.practice_id!==id||x.revision_id!==ref.active_revision_id||x.stage!=='ready'||x.chunk_index!==i+1||x.chunk_total!==rows.length||x.sha256!==rows[0].sha256||x.operation_id!==rows[0].operation_id))fail('conflict');
 const raw=rows.map(x=>x.state_json_chunk).join('');if(bytes(raw)>MAX||await sha(raw)!==rows[0].sha256)fail('conflict');
 let s;try{s=JSON.parse(raw);}catch{fail('conflict');}
 if(s?.practiceId!==id||s.sessionVersion!==ref.session_version||s.settingsVersion!==ref.settings_version||!ver(s.sessionVersion)||!ver(s.settingsVersion)||!Array.isArray(s.rounds)||!s.settings||!s.appliedOperations)fail('conflict');
 fixedPeople(s);return s;
}
async function readState(db,sub,m,id,write=false,all=false){
 const use=all?specs:specs.slice(0,2),res=await batch(db,[auth(db,sub,m,write||m.can_manage===1),...use.map(x=>q(db,snapshotSql(x),id)),q(db,rosterSnap,id),q(db,"SELECT COUNT(*) AS n FROM match_delete_archive_chunks WHERE practice_id=? AND status<>'completed'",id),...(all?[]:[q(db,"SELECT c.* FROM match_revision_chunks c JOIN match_sessions s ON s.practice_id=c.practice_id AND s.active_revision_id=c.revision_id WHERE s.practice_id=? ORDER BY c.chunk_index",id)])]);
 const raw={},rows={};let size=0;
 for(let i=0;i<use.length;i++){const v=res[i+1]?.[0]?.payload;if(typeof v!=='string'||(size+=bytes(v))>MAX)fail('conflict');raw[use[i][0]]=v;try{rows[use[i][0]]=JSON.parse(v);}catch{fail('conflict');}}
 const r=res[use.length+1]?.[0]?.payload;if(typeof r!=='string'||res[use.length+2]?.[0]?.n!==0)fail('conflict');
 const p=rows.practices?.[0];if(rows.practices?.length!==1||p.enabled!==1)fail('not_found');
 if(rows.match_sessions.length>1)fail('conflict');const ref=rows.match_sessions[0]||null;
 const chunks=all?rows.match_revision_chunks.filter(x=>x.revision_id===ref?.active_revision_id):res[use.length+3];
 if(!ref&&all&&(rows.match_revision_chunks.length||rows.match_operation_audit.length))fail('conflict');
 const state=await revision(chunks,ref,id);return {p,ref,state,rows,raw,chunks,rosterRaw:r,people:state?fixedPeople(state):decodeRoster(r)};
}
function view(id,m,old){
 const numbered=Core.numbered(old.people),map=Object.fromEntries(numbered.map(p=>[p.participationId,{number:p.number,name:p.displayName}]));
 let state=old.state?{...old.state,people:old.people}:null;
 if(state&&m.can_manage!==1){delete state.undoHistory;delete state.lastAction;delete state.lastProgress;delete state.appliedOperations;delete state.people;}
 return {practiceId:id,role:role(m),session:state,participants:numbered,numberMap:map,visibleRounds:state?Core.visible(state):[]};
}
export async function readMatchPractices({db,verifiedLineSubject:sub,body:b}={}){
 exact(b,[]);const m=await actor(db,sub),[_,rows]=await batch(db,[auth(db,sub,m),q(db,"SELECT practice_id AS practiceId,practice_date AS date,place,start_time AS startTime,end_time AS endTime,hours FROM practices WHERE enabled=1 ORDER BY practice_date,practice_id")]);return done({practices:rows});
}
export async function readMatch({db,verifiedLineSubject:sub,body:b}={}){
 exact(b,['practiceId']);if(!idOk(b.practiceId))fail('invalid_input');const m=await actor(db,sub);return done(view(b.practiceId,m,await readState(db,sub,m,b.practiceId)));
}
export async function lookupMatch({db,verifiedLineSubject:sub,body:b}={}){
 exact(b,['practiceId','operationId']);if(!idOk(b.practiceId)||!opOk(b.operationId))fail('invalid_input');
 const m=await actor(db,sub,true),a=await appNativeLookupOperation(db,b.operationId),v=receipt(a,m,b);
 return done({practiceId:b.practiceId,operationId:b.operationId,applied:!!v,sessionVersion:v?.response.sessionVersion??0,settingsVersion:v?.response.settingsVersion??0});
}
function receipt(a,m,b){
 if(!a||a.operation!=='match.change'||a.actor_member_id!==m.member_id||a.target_id!==b.practiceId)return null;
 let v;try{v=JSON.parse(a.result_json);}catch{return null;}
 return /^[a-f0-9]{64}$/.test(v?.requestHash||'')&&v.response?.operationId===b.operationId&&v.response?.practiceId===b.practiceId?v:null;
}
// Version numbers must not be reused after physical deletion and recreation.
const generationSql="SELECT COALESCE(MAX(json_extract(result_json,'$.response.sessionVersion')),0) AS sv,COALESCE(MAX(json_extract(result_json,'$.response.settingsVersion')),0) AS tv,COALESCE(MAX(rowid),0) AS last FROM operation_audit WHERE operation='match.change' AND target_id=?";
async function generation(db,id){const g=await q(db,generationSql,id).first();if(!g||![g.sv,g.tv,g.last].every(x=>Number.isSafeInteger(x)&&x>=0&&x<Number.MAX_SAFE_INTEGER-1))fail('conflict');return g;}
function generationFence(db,id,g){return guard(db,"(SELECT COALESCE(MAX(rowid),0) FROM operation_audit WHERE operation='match.change' AND target_id=?)=? AND (SELECT COALESCE(MAX(json_extract(result_json,'$.response.sessionVersion')),0) FROM operation_audit WHERE operation='match.change' AND target_id=?)=? AND (SELECT COALESCE(MAX(json_extract(result_json,'$.response.settingsVersion')),0) FROM operation_audit WHERE operation='match.change' AND target_id=?)=?",id,g.last,id,g.sv,id,g.tv);}
const extras={start:[],advance:[],finish:[],undo:['targetOperationId'],regenerate:[],lookahead:['count'],status:['participationId','status'],courts:['enabledCourts','weightedFairness'],numberDisplay:['showParticipantNumbers'],groups:['fixedGroups'],singles:['singlesIds','removeConflictingGroups']};
function checkGroups(v){if(!Array.isArray(v)||v.length>50||v.some(g=>!g||Object.keys(g).some(k=>!['groupId','participationIds','kind','enabled'].includes(k))||!Array.isArray(g.participationIds)||g.participationIds.some(x=>!personOk(x))||g.groupId!==undefined&&!personOk(g.groupId)))fail('invalid_input');}
function checkSettings(b){if(b.singlesIds!==undefined&&(!Array.isArray(b.singlesIds)||b.singlesIds.length>100||new Set(b.singlesIds).size!==b.singlesIds.length||b.singlesIds.some(x=>!personOk(x))))fail('invalid_input');if(b.removeConflictingGroups!==undefined&&typeof b.removeConflictingGroups!=='boolean')fail('invalid_input');if(b.excludedIds!==undefined&&(!Array.isArray(b.excludedIds)||b.excludedIds.length>100||b.excludedIds.some(x=>!personOk(x))))fail('invalid_input');if(b.fixedGroups!==undefined)checkGroups(b.fixedGroups);if(b.enabledCourts!==undefined&&!Array.isArray(b.enabledCourts))fail('invalid_input');}
export async function changeMatch({db,verifiedLineSubject:sub,body:b,auditHmacKey,now}={},mode){
 if(!b||!['create','change','delete'].includes(mode)||mode==='change'&&!Object.hasOwn(extras,b.action))fail('invalid_input');
 exact(b,mode==='create'?['practiceId','operationId','enabledCourts','lookaheadCount','excludedIds','fixedGroups',...(Object.hasOwn(b,'singlesIds')?['singlesIds']:[]),...(Object.hasOwn(b,'weightedFairness')?['weightedFairness']:[]),...(Object.hasOwn(b,'showParticipantNumbers')?['showParticipantNumbers']:[])]:['practiceId','operationId','expectedSessionVersion','expectedSettingsVersion',...(mode==='change'?['action',...extras[b.action].filter(k=>!['removeConflictingGroups','weightedFairness'].includes(k)||Object.hasOwn(b,k))]:[])]);
 if(!idOk(b.practiceId)||!opOk(b.operationId)||mode!=='create'&&(!ver(b.expectedSessionVersion)||!ver(b.expectedSettingsVersion)))fail('invalid_input');
 if(Object.hasOwn(b,'weightedFairness')&&typeof b.weightedFairness!=='boolean')fail('invalid_input');
 if((Object.hasOwn(b,'showParticipantNumbers')||b.action==='numberDisplay')&&typeof b.showParticipantNumbers!=='boolean')fail('invalid_input');
 checkSettings(b);if(mode==='change'&&b.action==='singles'&&b.singlesIds===undefined)fail('invalid_input');
 const m=await actor(db,sub,true),id=b.practiceId,action=mode==='change'?b.action:mode,at=now.toISOString();
 const hash=await appNativeHashRequest(auditHmacKey,['match.change',m.member_id,mode,...Object.keys(b).filter(k=>k!=='operationId').sort().map(k=>[k,b[k]])]);
 const prior=await appNativeLookupOperation(db,b.operationId);
 if(prior){const v=receipt(prior,m,b);if(!v||v.requestHash!==hash)fail('conflict','MATCH_OP_ID_REUSE');return done(view(id,m,await readState(db,sub,m,id)));}
 const old=await readState(db,sub,m,id,true,mode==='delete'||mode==='create');
 if(mode==='create'?!!old.state:!old.state)fail('conflict',mode==='create'?'MATCH_ALREADY_CREATED':'MATCH_NOT_CREATED');
 if(mode!=='create'&&(old.ref.session_version!==b.expectedSessionVersion||old.ref.settings_version!==b.expectedSettingsVersion))fail('conflict','MATCH_VERSION_CONFLICT');
 const stmts=[auth(db,sub,m,true),guard(db,"NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?) AND NOT EXISTS(SELECT 1 FROM match_operation_audit WHERE operation_id=?) AND NOT EXISTS(SELECT 1 FROM match_delete_archive_chunks WHERE operation_id=? OR (practice_id=? AND status<>'completed'))",b.operationId,b.operationId,b.operationId,id),...(mode==='create'?[guard(db,"("+rosterSnap.replace(" AS payload","")+")=?",id,old.rosterRaw)]:[])];
 for(const [name,raw] of Object.entries(old.raw))stmts.push(guard(db,"("+snapshotSql(specs.find(x=>x[0]===name)).replace(" AS payload","")+")=?",id,raw));
 if(mode==='change'){const spec=specs[2],raw=JSON.stringify(old.chunks.map(x=>Object.fromEntries(spec[1].split(' ').map(k=>[k,x[k]]))));stmts.push(guard(db,'('+snapshotSql(spec).replace(' AS payload','').replace('WHERE practice_id=?','WHERE practice_id=? AND revision_id=?')+')=?',id,old.ref.active_revision_id,raw));}
 const add=(s,...v)=>stmts.push(q(db,s,...v)),one=()=>stmts.push(guard(db,'changes()=1'));
 let state,archiveSha=null,revisionId=null;
 if(mode==='delete'){
  const revisions=new Map();for(const c of old.rows.match_revision_chunks){const a=revisions.get(c.revision_id)||[];a.push(c);revisions.set(c.revision_id,a);}
  for(const [rev,rows] of revisions){const raw=rows.map(x=>x.state_json_chunk).join('');let x;try{x=JSON.parse(raw);}catch{fail('conflict');}await revision(rows,{active_revision_id:rev,session_version:x.sessionVersion,settings_version:x.settingsVersion},id);if(old.rows.match_operation_audit.filter(a=>a.operation_id===rows[0].operation_id).length!==1)fail('conflict');}
  const snapshot=JSON.stringify({schema:1,practiceId:id,sessionVersion:old.ref.session_version,settingsVersion:old.ref.settings_version,targets:{match_sessions:old.rows.match_sessions,match_revision_chunks:old.rows.match_revision_chunks,match_operation_audit:old.rows.match_operation_audit},links:old.rows.guest_links});
  archiveSha=await sha(snapshot);const chunks=split(snapshot);
  chunks.forEach((v,i)=>{add("INSERT INTO match_delete_archive_chunks(operation_id,practice_id,archived_at_raw,archived_by_member_id,chunk_index,chunk_count,snapshot_chunk,status) VALUES(?,?,?,?,?,?,?,'completed')",b.operationId,id,at,m.member_id,i+1,chunks.length,v);one();});
  for(const table of ['match_revision_chunks','match_operation_audit','match_sessions']){add("DELETE FROM "+table+" WHERE practice_id=?",id);stmts.push(guard(db,'changes()=?',old.rows[table].length));}
  add("UPDATE guest_links SET revoked_at_raw=? WHERE practice_id=? AND (revoked_at_raw IS NULL OR revoked_at_raw='')",at,id);stmts.push(guard(db,'changes()=?',old.rows.guest_links.filter(x=>!x.revoked_at_raw).length));
  state=null;
 }else{
  try{state=mode==='create'?Core.create({practiceId:id,people:old.people,enabledCourts:b.enabledCourts,lookaheadCount:b.lookaheadCount,excludedIds:b.excludedIds,fixedGroups:b.fixedGroups,singlesIds:b.singlesIds,weightedFairness:b.weightedFairness,showParticipantNumbers:b.showParticipantNumbers??false,seed:17,candidateCount:120}):Core.action(old.state,action,Object.fromEntries(Object.entries(b).filter(([k])=>!['practiceId','action'].includes(k))));}
  catch(e){coreFailure(e);}
  // Reject only newly added/changed fixed groups that make all matches impossible.
  // Removal, undo, exclusion and finishing remain available for recovery.
  if(action==='groups'&&newlyGrouped(old.state.settings.fixedGroups,state.settings.fixedGroups))requireFeasible(state,'MATCH_GROUP_INFEASIBLE','invalid_input');
  // Regeneration must not discard the current planned rounds when no replacement
  // can be generated. A running round may fill lookahead=1 legitimately.
  if(action==='regenerate'&&state.rounds.filter(r=>r.state==='planned'||r.state==='running').length<state.settings.lookaheadCount)requireFeasible(state,'MATCH_NO_FEASIBLE_MATCH');
  if(mode==='create'){
   const g=await generation(db,id);stmts.push(generationFence(db,id,g));state.sessionVersion=g.sv+1;state.settingsVersion=g.tv+1;state.appliedOperations[b.operationId]=hash;
  }
  if(!ver(state.sessionVersion)||!ver(state.settingsVersion)||mode==='change'&&state.sessionVersion===old.ref.session_version&&state.settingsVersion===old.ref.settings_version)fail('conflict');
  const raw=JSON.stringify(state),digest=await sha(raw),chunks=split(raw);revisionId='RV-'+crypto.randomUUID();
  chunks.forEach((v,i)=>{add("INSERT INTO match_revision_chunks(revision_id,practice_id,stage,state_json_chunk,sha256,operation_id,created_at_raw,chunk_index,chunk_total) VALUES(?,?,'ready',?,?,?,?,?,?)",revisionId,id,v,digest,b.operationId,at,i+1,chunks.length);one();});
  if(mode==='create')add("INSERT INTO match_sessions(practice_id,active_revision_id,session_version,settings_version,updated_at_raw) VALUES(?,?,?,?,?)",id,revisionId,state.sessionVersion,state.settingsVersion,at);
  else add("UPDATE match_sessions SET active_revision_id=?,session_version=?,settings_version=?,updated_at_raw=? WHERE practice_id=? AND active_revision_id=? AND session_version=? AND settings_version=?",revisionId,state.sessionVersion,state.settingsVersion,at,id,old.ref.active_revision_id,old.ref.session_version,old.ref.settings_version);
  one();add("INSERT INTO match_operation_audit(operation_id,practice_id,actor_member_id,action,session_version,created_at_raw,details) VALUES(?,?,?,?,?,?,?)",b.operationId,id,m.member_id,action,state.sessionVersion,at,JSON.stringify({revisionId,sha256:digest,settingsVersion:state.settingsVersion}));one();
 }
 const response={operationId:b.operationId,practiceId:id,action,sessionVersion:state?.sessionVersion??0,settingsVersion:state?.settingsVersion??0,revisionId,archiveSha};
 add("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'match.change',?,?,?,?)",b.operationId,m.member_id,at,id,JSON.stringify({requestHash:hash,response}));one();
 await batch(db,stmts,true);return done(view(id,m,{...old,state}));
}
export const createMatch=x=>changeMatch(x,'create');
export const updateMatch=x=>changeMatch(x,'change');
export const deleteMatch=x=>changeMatch(x,'delete');

/** Guest share candidate. Not mounted on a public route until separately approved.
 * Preserve old all-member issuance, eight-hour lifetime, per-member/day 10/hour,
 * admin revocation, and guest-only projection. Never persist a bearer token.
 */
const guestReceipt=(a,m,b,operation,hash)=>{
 if(!a||a.operation!==operation||a.actor_member_id!==m.member_id||a.target_id!==b.practiceId)fail('conflict');
 let v;try{v=JSON.parse(a.result_json);}catch{fail('conflict');}
 if(v?.requestHash!==hash||v.response?.operationId!==b.operationId||v.response?.practiceId!==b.practiceId)fail('conflict');
 return v.response;
};
const validGuestTime=(s,now)=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s&&Date.parse(s)>now.getTime();
const guestPracticeGuard=(db,id)=>guard(db,"EXISTS(SELECT 1 FROM practices WHERE practice_id=? AND enabled=1) AND NOT EXISTS(SELECT 1 FROM match_delete_archive_chunks WHERE practice_id=? AND status<>'completed')",id,id);
export async function issueMatchGuest({db,verifiedLineSubject:sub,body:b,auditHmacKey,now,origin}={}){
 exact(b,['practiceId','operationId']);if(!idOk(b.practiceId)||!opOk(b.operationId))fail('invalid_input');
 let dest;try{dest=new URL(origin);}catch{fail('unavailable');}
 if(dest.protocol!=='https:'||dest.origin!==origin||!runtimeOriginMatches(origin))fail('unavailable');
 const m=await actor(db,sub),id=b.practiceId,operation='match.share.issue',at=now.toISOString();
 // Domain-separated HMAC derives a repeatable, unguessable token without storing it.
 const token=await appNativeHashRequest(auditHmacKey,['match.guest.bearer.v1',origin,m.member_id,id,b.operationId]);
 const tokenHash=await sha(token),hash=await appNativeHashRequest(auditHmacKey,[operation,m.member_id,id,b.operationId]);
 const prior=await appNativeLookupOperation(db,b.operationId);
 const linkSql="SELECT expires_at_raw,revoked_at_raw FROM guest_links WHERE token_hash=? AND practice_id=? AND issued_by_member_id=?";
 const result=expiresAt=>done({practiceId:id,url:origin+'/d1-app/guest.html#t='+token,expiresAt});
 if(prior){
  const v=guestReceipt(prior,m,b,operation,hash);
  const [,,rows]=await batch(db,[auth(db,sub,m),guestPracticeGuard(db,id),q(db,linkSql,tokenHash,id,m.member_id)]);
  const l=rows?.[0];if(rows.length!==1||v.tokenHash!==tokenHash||l.expires_at_raw!==v.expiresAt)fail('conflict','MATCH_DATA_UNVERIFIED');
  if(l.revoked_at_raw||!validGuestTime(l.expires_at_raw,now))fail('conflict','MATCH_SHARE_EXPIRED');
  return result(v.expiresAt);
 }
 const expiresAt=new Date(now.getTime()+8*3600000).toISOString(),since=new Date(now.getTime()-3600000).toISOString();
 const quota="SELECT COUNT(*) AS n FROM guest_links WHERE practice_id=? AND issued_by_member_id=? AND created_at_raw>?";
 if((await q(db,quota,id,m.member_id,since).first())?.n>=10)fail('conflict','MATCH_SHARE_LIMIT');
 const response={operationId:b.operationId,practiceId:id,tokenHash,expiresAt};
 await batch(db,[auth(db,sub,m),guestPracticeGuard(db,id),
  guard(db,'NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?)',b.operationId),
  guard(db,'('+quota.replace(' AS n','')+')<10',id,m.member_id,since),
  q(db,'INSERT INTO guest_links(token_hash,practice_id,expires_at_raw,revoked_at_raw,issued_by_member_id,created_at_raw) VALUES(?,?,?,NULL,?,?)',tokenHash,id,expiresAt,m.member_id,at),
  guard(db,'changes()=1'),
  q(db,'INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)',b.operationId,operation,m.member_id,at,id,JSON.stringify({requestHash:hash,response})),
  guard(db,'changes()=1')],true);
 return result(expiresAt);
}
export async function revokeMatchGuest({db,verifiedLineSubject:sub,body:b,auditHmacKey,now}={}){
 exact(b,['practiceId','operationId']);if(!idOk(b.practiceId)||!opOk(b.operationId))fail('invalid_input');
 const m=await actor(db,sub),id=b.practiceId,operation='match.share.revoke',at=now.toISOString();if(m.is_admin!==1)fail('forbidden');
 const admin=()=>guard(db,'EXISTS(SELECT 1 FROM members WHERE member_id=? AND line_user_id=? AND active=1 AND is_admin=1)',m.member_id,sub);
 const hash=await appNativeHashRequest(auditHmacKey,[operation,m.member_id,id,b.operationId]);
 const prior=await appNativeLookupOperation(db,b.operationId);
 if(prior){await batch(db,[auth(db,sub,m),admin()]);return done({revoked:guestReceipt(prior,m,b,operation,hash).revoked});}
 const countSql="SELECT COUNT(*) AS n FROM guest_links WHERE practice_id=? AND (revoked_at_raw IS NULL OR revoked_at_raw='')";
 const count=(await q(db,countSql,id).first())?.n;if(!Number.isSafeInteger(count)||count<0)fail('unavailable');
 const response={operationId:b.operationId,practiceId:id,revoked:count};
 await batch(db,[auth(db,sub,m),admin(),guard(db,'NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?)',b.operationId),
  guard(db,'('+countSql.replace(' AS n','')+')=?',id,count),
  q(db,"UPDATE guest_links SET revoked_at_raw=? WHERE practice_id=? AND (revoked_at_raw IS NULL OR revoked_at_raw='')",at,id),
  guard(db,'changes()=?',count),
  q(db,'INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)',b.operationId,operation,m.member_id,at,id,JSON.stringify({requestHash:hash,response})),
  guard(db,'changes()=1')],true);
 return done({revoked:count});
}
export async function readMatchGuest({db,body:b,now}={}){
 exact(b,['token']);if(typeof b.token!=='string'||!/^[0-9a-f]{64}$/.test(b.token))fail('forbidden');
 const tokenHash=await sha(b.token),at=now.toISOString();
 const link=await q(db,"SELECT practice_id,expires_at_raw FROM guest_links WHERE token_hash=? AND (revoked_at_raw IS NULL OR revoked_at_raw='')",tokenHash).first();
 if(!link||!idOk(link.practice_id)||!validGuestTime(link.expires_at_raw,now))fail('forbidden');
 const id=link.practice_id;
 // Recheck link, expiry, current practice and revision together with the roster.
 // The initial lookup is not authority for the subsequent snapshot.
 const [,,pr,refs,roster,chunks]=await batch(db,[
  guard(db,"EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2) AND EXISTS(SELECT 1 FROM guest_links WHERE token_hash=? AND practice_id=? AND expires_at_raw=? AND expires_at_raw>? AND (revoked_at_raw IS NULL OR revoked_at_raw=''))",tokenHash,id,link.expires_at_raw,at),
  guestPracticeGuard(db,id),
  q(db,'SELECT practice_date,place FROM practices WHERE practice_id=? AND enabled=1',id),
  q(db,'SELECT active_revision_id,session_version,settings_version FROM match_sessions WHERE practice_id=?',id),
  q(db,rosterSnap,id),
  q(db,'SELECT c.* FROM match_revision_chunks c JOIN match_sessions s ON s.practice_id=c.practice_id AND s.active_revision_id=c.revision_id WHERE s.practice_id=? ORDER BY c.chunk_index',id)]);
 if(pr.length!==1||refs.length>1||!roster[0]||(!refs.length&&chunks.length))fail('conflict');
 const state=await revision(chunks,refs[0]||null,id);
 const showNumbers=state?.settings?.showParticipantNumbers!==false;
 const names=new Map(Core.numbered(state?fixedPeople(state):[]).map(p=>[p.participationId,showNumbers?p.number+' '+p.displayName:p.displayName]));
 const team=ids=>ids.map(x=>names.get(x)||'参加者');
 return done({practice:{date:pr[0].practice_date,place:pr[0].place},expiresAt:link.expires_at_raw,
  state:state?state.sessionState:'not_created',currentRound:state?state.currentRound:0,
  rounds:state?Core.visible(state).map(r=>({roundNumber:r.roundNumber,state:r.state,courts:r.courts.map(c=>({courtNumber:c.courtNumber,teamA:team(c.teamA),teamB:team(c.teamB)}))})):[]});
}

/** Read-only administrator preview for native match deletion archives.
 * Historical archives stay immutable by application contract. No restore or
 * guest-token reactivation is performed by this endpoint. */
const archiveAuth=(db,sub,m)=>guard(db,"EXISTS(SELECT 1 FROM members WHERE member_id=? AND line_user_id=? AND active=1 AND is_admin=1) AND EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2)",m.member_id,sub);
const archiveListSql="SELECT o.operation_id,o.actor_member_id,o.target_id,o.timestamp_raw,o.result_json,o.rowid AS audit_order,p.practice_date,p.place,p.enabled,CASE WHEN EXISTS(SELECT 1 FROM match_sessions s WHERE s.practice_id=o.target_id) THEN 1 ELSE 0 END AS has_session FROM operation_audit o LEFT JOIN practices p ON p.practice_id=o.target_id WHERE o.operation='match.change' AND json_extract(o.result_json,'$.response.action')='delete' AND o.operation_id>? ORDER BY o.operation_id LIMIT 6";
const archiveChunksSql="SELECT * FROM match_delete_archive_chunks WHERE operation_id=? ORDER BY chunk_index";
async function checkDeletedMatch(db,r,archiveRows){
 if(!opOk(r.operation_id)||!idOk(r.target_id)||!personOk(r.actor_member_id)||!Number.isFinite(Date.parse(r.timestamp_raw)))fail('conflict');
 let v;try{v=JSON.parse(r.result_json);}catch{fail('conflict');}
 const x=v?.response,id=r.target_id;
 if(!/^[a-f0-9]{64}$/.test(v?.requestHash||'')||x?.operationId!==r.operation_id||x.practiceId!==id||x.action!=='delete'||x.sessionVersion!==0||x.settingsVersion!==0||x.revisionId!==null||!/^[a-f0-9]{64}$/.test(x.archiveSha||''))fail('conflict');
 if(!Array.isArray(archiveRows)||!archiveRows.length||archiveRows.length>48||archiveRows.some((c,i)=>c.operation_id!==r.operation_id||c.practice_id!==id||c.archived_by_member_id!==r.actor_member_id||c.archived_at_raw!==r.timestamp_raw||c.status!=='completed'||c.chunk_index!==i+1||c.chunk_count!==archiveRows.length||typeof c.snapshot_chunk!=='string'))fail('conflict');
 const raw=archiveRows.map(c=>c.snapshot_chunk).join('');if(bytes(raw)>MAX||await sha(raw)!==x.archiveSha)fail('conflict');
 let p;try{p=JSON.parse(raw);}catch{fail('conflict');}
 if(p?.schema!==1||p.practiceId!==id||!ver(p.sessionVersion)||!ver(p.settingsVersion)||!p.targets||!Array.isArray(p.links))fail('conflict');
 const {match_sessions:s,match_revision_chunks:chunks,match_operation_audit:history}=p.targets;
 if(!Array.isArray(s)||s.length!==1||!Array.isArray(chunks)||!Array.isArray(history)||s[0].practice_id!==id||s[0].session_version!==p.sessionVersion||s[0].settings_version!==p.settingsVersion||!chunks.length||!history.length||history.length>500||p.links.length>500)fail('conflict');
 const groups=new Map(),auditIds=new Set(),linkIds=new Set();
 for(const a of history){if(a.practice_id!==id||!opOk(a.operation_id)||auditIds.has(a.operation_id)||!personOk(a.actor_member_id)||!Number.isFinite(Date.parse(a.created_at_raw)))fail('conflict');auditIds.add(a.operation_id);}
 for(const c of chunks){if(c.practice_id!==id||!personOk(c.revision_id)||!auditIds.has(c.operation_id))fail('conflict');const g=groups.get(c.revision_id)||[];g.push(c);groups.set(c.revision_id,g);}
 if(!groups.has(s[0].active_revision_id)||groups.size!==history.length)fail('conflict');
 // A match may contain many revisions. Read their witnesses in one query
 // to remain within the Worker free-tier D1 query allowance.
 const [witnessRows]=await batch(db,[q(db,"SELECT o.operation_id,o.operation,o.actor_member_id,o.target_id,o.timestamp_raw,o.result_json FROM operation_audit o JOIN json_each(?) h ON o.operation_id=h.value ORDER BY o.operation_id",JSON.stringify([...auditIds]))]);
 if(witnessRows.length!==history.length)fail('conflict');
 const witnesses=new Map(witnessRows.map(x=>[x.operation_id,x]));
 for(const [rid,g] of groups){
  let state;try{state=JSON.parse(g.map(c=>c.state_json_chunk).join(''));}catch{fail('conflict');}
  await revision(g,{active_revision_id:rid,session_version:state.sessionVersion,settings_version:state.settingsVersion},id);
  const a=history.find(a=>a.operation_id===g[0].operation_id);let details;try{details=JSON.parse(a.details);}catch{fail('conflict');}
  if(a.session_version!==state.sessionVersion||details?.revisionId!==rid||details.sha256!==g[0].sha256||details.settingsVersion!==state.settingsVersion)fail('conflict');
  const witness=witnesses.get(a.operation_id);let wr;try{wr=JSON.parse(witness.result_json);}catch{fail('conflict');}
  if(witness.operation!=='match.change'||witness.actor_member_id!==a.actor_member_id||witness.target_id!==id||witness.timestamp_raw!==a.created_at_raw||!/^[a-f0-9]{64}$/.test(wr?.requestHash||'')||wr.response?.operationId!==a.operation_id||wr.response.practiceId!==id||wr.response.action!==a.action||wr.response.revisionId!==rid||wr.response.sessionVersion!==state.sessionVersion||wr.response.settingsVersion!==state.settingsVersion)fail('conflict');
 }
 await revision(groups.get(s[0].active_revision_id),s[0],id);
 for(const l of p.links){if(l.practice_id!==id||!/^[a-f0-9]{64}$/.test(l.token_hash)||linkIds.has(l.token_hash)||!Number.isFinite(Date.parse(l.expires_at_raw)))fail('conflict');linkIds.add(l.token_hash);}
 return {snapshot:p,raw,witnessRows,state:await revision(groups.get(s[0].active_revision_id),s[0],id),record:{deleteOperationId:r.operation_id,practiceId:id,deletedAt:r.timestamp_raw,date:r.practice_date??null,place:r.place??null,sessionVersion:p.sessionVersion,settingsVersion:p.settingsVersion,revisionCount:groups.size,operationCount:history.length,linkCount:p.links.length,verified:true,availability:r.enabled!==1?'practice_unavailable':r.has_session?'active_match_exists':'review_only'}};
}
export async function listDeletedMatchArchives({db,verifiedLineSubject:sub,body:b}={}){
 exact(b,['after']);if(b.after!==null&&!opOk(b.after))fail('invalid_input');
 const member=await actor(db,sub);if(member.is_admin!==1)fail('forbidden');
 const [_,rows]=await batch(db,[archiveAuth(db,sub,member),q(db,archiveListSql,b.after??'')]);
 const records=[],witnesses=[];
 for(const r of rows.slice(0,5)){
  const v=await batch(db,[archiveAuth(db,sub,member),q(db,archiveChunksSql,r.operation_id)]);
  const checked=await checkDeletedMatch(db,r,v[1]);
  const g=await generation(db,r.target_id);
  if(checked.record.availability==='review_only'&&g.last!==r.audit_order)checked.record.availability='superseded';
  records.push(checked.record);witnesses.push({r,raw:JSON.stringify(v[1])});
 }
 // Ensure the projection is still current after validating every revision.
 const result=await batch(db,[archiveAuth(db,sub,member),q(db,archiveListSql,b.after??''),...witnesses.map(x=>q(db,archiveChunksSql,x.r.operation_id))]);
 if(JSON.stringify(result[1])!==JSON.stringify(rows)||witnesses.some((x,i)=>JSON.stringify(result[i+2])!==x.raw))fail('conflict');
 return done({readOnly:true,records,next:rows.length>5?rows[4].operation_id:null});
}

const singleArchiveSql=archiveListSql.replace(" AND o.operation_id>? ORDER BY o.operation_id LIMIT 6"," AND o.operation_id=? AND o.target_id=?");
const canonicalRows=rows=>JSON.stringify(rows);
const archiveRowsFenceSql="SELECT json_group_array(json_object('operation_id',operation_id,'practice_id',practice_id,'archived_at_raw',archived_at_raw,'archived_by_member_id',archived_by_member_id,'chunk_index',chunk_index,'chunk_count',chunk_count,'snapshot_chunk',snapshot_chunk,'status',status)) FROM (SELECT * FROM match_delete_archive_chunks WHERE operation_id=? ORDER BY chunk_index)";
async function restorePlan(db,sub,member,b,key){
 const id=b.practiceId;
 const [_,rows,archiveRows,archiveRaw]=await batch(db,[archiveAuth(db,sub,member),q(db,singleArchiveSql,b.deleteOperationId,id),q(db,archiveChunksSql,b.deleteOperationId),q(db,'SELECT ('+archiveRowsFenceSql+') AS payload',b.deleteOperationId)]);
 if(rows.length!==1||typeof archiveRaw[0]?.payload!=='string')fail('conflict');
 const r=rows[0],checked=await checkDeletedMatch(db,r,archiveRows),p=checked.snapshot;
 if(checked.record.availability!=='review_only')fail('conflict','MATCH_RESTORE_UNAVAILABLE');
 const deleteBody={practiceId:id,expectedSessionVersion:p.sessionVersion,expectedSettingsVersion:p.settingsVersion};
 const deleteHash=await appNativeHashRequest(key,['match.change',r.actor_member_id,'delete',...Object.keys(deleteBody).sort().map(k=>[k,deleteBody[k]])]);
 if(JSON.parse(r.result_json).requestHash!==deleteHash)fail('conflict');
 const g=await generation(db,id);
 if(g.last!==r.audit_order||g.sv<p.sessionVersion||g.tv<p.settingsVersion)fail('conflict');
 const old=await readState(db,sub,member,id,true,true);
 if(old.state||old.rows.match_sessions.length||old.rows.match_revision_chunks.length||old.rows.match_operation_audit.length)fail('conflict','MATCH_RESTORE_EXISTING');
 // Fail closed when attendance, category, names or remarks changed since
 // the archived active revision. No attendance or accounting rewrite.
 if(canonicalRows(old.people)!==canonicalRows(checked.state.people))fail('conflict','MATCH_RESTORE_ROSTER');
 // All links present at deletion must still exist and be revoked.
 for(const l of p.links){const v=old.rows.guest_links.find(x=>x.token_hash===l.token_hash);if(!v||!v.revoked_at_raw||v.practice_id!==id||v.expires_at_raw!==l.expires_at_raw||v.issued_by_member_id!==l.issued_by_member_id||v.created_at_raw!==l.created_at_raw||v.revoked_at_raw!==(l.revoked_at_raw||r.timestamp_raw))fail('conflict');}
 if(old.rows.guest_links.some(x=>!x.revoked_at_raw&&p.links.some(l=>l.token_hash===x.token_hash)))fail('conflict');
 const token=await appNativeHashRequest(key,['match.restore.preview.v1',member.member_id,id,b.deleteOperationId,await sha(checked.raw),r.result_json,checked.witnessRows,g,old.raw,old.rosterRaw]);
 return {r,checked,old,g,token,archiveRaw:archiveRaw[0].payload};
}
function restoreInput(b,execute=false){exact(b,execute?['practiceId','deleteOperationId','operationId','previewToken']:['practiceId','deleteOperationId']);if(!idOk(b.practiceId)||!opOk(b.deleteOperationId)||execute&&(!opOk(b.operationId)||b.operationId===b.deleteOperationId||!/^[a-f0-9]{64}$/.test(b.previewToken)))fail('invalid_input');}
export async function previewMatchRestore({db,verifiedLineSubject:sub,body:b,auditHmacKey}={}){
 restoreInput(b);const member=await actor(db,sub);if(member.is_admin!==1)fail('forbidden');
 const p=await restorePlan(db,sub,member,b,auditHmacKey);
 await batch(db,[archiveAuth(db,sub,member)]);
 return done({practiceId:b.practiceId,deleteOperationId:b.deleteOperationId,previewToken:p.token,record:p.checked.record});
}
export async function restoreMatch({db,verifiedLineSubject:sub,body:b,auditHmacKey,now}={}){
 restoreInput(b,true);const member=await actor(db,sub);if(member.is_admin!==1)fail('forbidden');
 const id=b.practiceId,at=now.toISOString(),hash=await appNativeHashRequest(auditHmacKey,['match.restore.v1',member.member_id,b.practiceId,b.deleteOperationId,b.previewToken]);
 const prior=await appNativeLookupOperation(db,b.operationId);
 const result=()=>done({practiceId:id,operationId:b.operationId,restored:true});
 if(prior){const v=receipt(prior,member,b);if(!v||v.requestHash!==hash||v.response.action!=='restore'||v.response.sourceDeleteOperationId!==b.deleteOperationId)fail('conflict');await batch(db,[archiveAuth(db,sub,member)]);return result();}
 const plan=await restorePlan(db,sub,member,b,auditHmacKey);
 if(plan.token!==b.previewToken)fail('conflict','MATCH_VERSION_CONFLICT');
 const {r,checked,old,g}=plan,src=checked.snapshot;
 const state={...checked.state,sessionVersion:g.sv+1,settingsVersion:g.tv+1,appliedOperations:{...checked.state.appliedOperations,[b.operationId]:hash}};
 const raw=JSON.stringify(state),digest=await sha(raw),parts=split(raw),rid='RV-'+crypto.randomUUID();
 // Bind the exact previously verified archive, receipt, current practice,
 // roster, all live match/link tables and the operation generation.
 const stmts=[archiveAuth(db,sub,member),generationFence(db,id,g),
  guard(db,"NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?) AND NOT EXISTS(SELECT 1 FROM match_operation_audit WHERE operation_id=?) AND NOT EXISTS(SELECT 1 FROM match_delete_archive_chunks WHERE operation_id=? OR (practice_id=? AND status<>'completed'))",b.operationId,b.operationId,b.operationId,id),
  guard(db,"EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=? AND operation='match.change' AND target_id=? AND actor_member_id=? AND timestamp_raw=? AND result_json=?)",r.operation_id,id,r.actor_member_id,r.timestamp_raw,r.result_json),
  guard(db,"("+archiveRowsFenceSql+")=?",r.operation_id,plan.archiveRaw),
  guard(db,"("+rosterSnap.replace(" AS payload","")+")=?",id,old.rosterRaw)];
 for(const [name,value] of Object.entries(old.raw))stmts.push(guard(db,"("+snapshotSql(specs.find(x=>x[0]===name)).replace(" AS payload","")+")=?",id,value));
 const add=(sql,...args)=>stmts.push(q(db,sql,...args)),count=n=>stmts.push(guard(db,'changes()=?',n));
 // Revalidate every historical audit receipt inside the write transaction.
 // A read-only preview is not authority to bypass current database evidence.
 stmts.push(guard(db,"NOT EXISTS(SELECT 1 FROM json_each(?) h LEFT JOIN operation_audit o ON o.operation_id=json_extract(h.value,'$.operation_id') WHERE o.operation_id IS NULL OR o.operation IS NOT json_extract(h.value,'$.operation') OR o.target_id IS NOT json_extract(h.value,'$.target_id') OR o.actor_member_id IS NOT json_extract(h.value,'$.actor_member_id') OR o.timestamp_raw IS NOT json_extract(h.value,'$.timestamp_raw') OR o.result_json IS NOT json_extract(h.value,'$.result_json'))",JSON.stringify(checked.witnessRows)));
 // Restore all historical rows exactly; primary key collisions abort the
 // complete transaction. Keep the original archive and old audit receipts.
 for(const name of ['match_revision_chunks','match_operation_audit']){
  const fields=specs.find(x=>x[0]===name)[1].split(' '),rows=src.targets[name];
  add("INSERT INTO "+name+"("+fields.join(',')+") SELECT "+fields.map(f=>"json_extract(value,'$."+f+"')").join(',')+" FROM json_each(?)",JSON.stringify(rows));count(rows.length);
 }
 // The active pointer is a newly issued version. Never reuse an old version
 // or mutate historical JSON. Guest links are not reinserted or reactivated.
 add("INSERT INTO match_revision_chunks(revision_id,practice_id,stage,state_json_chunk,sha256,operation_id,created_at_raw,chunk_index,chunk_total) SELECT ?,?,'ready',value,?,?,?,CAST(key AS INTEGER)+1,? FROM json_each(?)",rid,id,digest,b.operationId,at,parts.length,JSON.stringify(parts));count(parts.length);
 add("INSERT INTO match_sessions(practice_id,active_revision_id,session_version,settings_version,updated_at_raw) VALUES(?,?,?,?,?)",id,rid,state.sessionVersion,state.settingsVersion,at);count(1);
 add("INSERT INTO match_operation_audit(operation_id,practice_id,actor_member_id,action,session_version,created_at_raw,details) VALUES(?,?,?,'restore',?,?,?)",b.operationId,id,member.member_id,state.sessionVersion,at,JSON.stringify({revisionId:rid,sha256:digest,settingsVersion:state.settingsVersion,sourceDeleteOperationId:b.deleteOperationId}));count(1);
 const response={operationId:b.operationId,practiceId:id,action:'restore',sessionVersion:state.sessionVersion,settingsVersion:state.settingsVersion,revisionId:rid,archiveSha:null,sourceDeleteOperationId:b.deleteOperationId,sourceArchiveSha:await sha(checked.raw)};
 add("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'match.change',?,?,?,?)",b.operationId,member.member_id,at,id,JSON.stringify({requestHash:hash,response}));count(1);
 await batch(db,stmts,true);return result();
}
