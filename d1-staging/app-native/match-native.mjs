/** App-native match domain using the existing MatchEngine. No legacy data import.
 * All state versions, pointer, roster fence and audits commit in one D1 batch. */
import Core from './match-engine.mjs';
import {ScheduleWriteError,appNativeNowJst,appNativeHashRequest,appNativeLookupOperation} from './schedule-add.mjs';
const fail=c=>{throw new ScheduleWriteError(c);};
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const guard=(db,s,...v)=>q(db,"SELECT CASE WHEN ("+s+") THEN 1 ELSE json_extract('MATCH_GUARD_FAILED','$.ok') END AS authorized",...v);
const idOk=x=>typeof x==='string'&&/^PR-[A-Za-z0-9_-]{8,96}$/.test(x);
const opOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{12,80}$/.test(x);
const personOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{3,100}$/.test(x);
const ver=x=>Number.isSafeInteger(x)&&x>=1&&x<Number.MAX_SAFE_INTEGER;
const exact=(b,keys)=>{if(!b||Array.isArray(b)||Object.keys(b).length!==keys.length||keys.some(k=>!Object.hasOwn(b,k)))fail('invalid_input');};
const duty="(m.is_admin=1 OR EXISTS(SELECT 1 FROM team_memberships tm JOIN duty_teams t ON t.team_id=tm.team_id WHERE tm.member_id=m.member_id AND tm.active=1 AND t.active=1))";
async function actor(db,sub,write=false){
 if(typeof sub!=='string'||!/^U[0-9a-f]{32}$/i.test(sub))fail('forbidden');
 const m=await q(db,"SELECT m.member_id,m.display_name,m.is_admin,CASE WHEN "+duty+" THEN 1 ELSE 0 END AS can_manage FROM members m WHERE m.line_user_id=? AND m.active=1",sub).first();
 if(!m?.member_id||write&&m.can_manage!==1)fail('forbidden');return m;
}
const role=m=>m.is_admin===1?'admin':m.can_manage===1?'duty':'member';
const auth=(db,sub,m,write=false)=>guard(db,"EXISTS(SELECT 1 FROM members m WHERE m.member_id=? AND m.line_user_id=? AND m.active=1"+(write?" AND "+duty:"")+") AND EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2)",m.member_id,sub);
async function batch(db,stmts,write=false){
 let a;try{a=await db.batch(stmts);}catch{fail(write?'result_unknown':'unavailable');}
 if(!Array.isArray(a)||a.length!==stmts.length||a.some(x=>x?.success!==true||x.results?.some(y=>Object.hasOwn(y,'authorized')&&y.authorized!==1)))fail(write?'result_unknown':'unavailable');return a.map(x=>x.results);
}
const done=data=>({ok:true,data}),bytes=s=>new TextEncoder().encode(s).length;
const sha=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
const MAX=512000;
const split=s=>{if(bytes(s)>MAX)fail('conflict');const chars=Array.from(s),out=[];for(let i=0;i<chars.length;i+=12000)out.push(chars.slice(i,i+12000).join(''));if(!out.length||out.length>48)fail('conflict');return out;};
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
async function revision(rows,ref,id){
 if(!ref)return null;
 if(!rows.length||rows.length>48||rows.some((x,i)=>x.practice_id!==id||x.revision_id!==ref.active_revision_id||x.stage!=='ready'||x.chunk_index!==i+1||x.chunk_total!==rows.length||x.sha256!==rows[0].sha256||x.operation_id!==rows[0].operation_id))fail('conflict');
 const raw=rows.map(x=>x.state_json_chunk).join('');if(bytes(raw)>MAX||await sha(raw)!==rows[0].sha256)fail('conflict');
 let s;try{s=JSON.parse(raw);}catch{fail('conflict');}
 if(s?.practiceId!==id||s.sessionVersion!==ref.session_version||s.settingsVersion!==ref.settings_version||!ver(s.sessionVersion)||!ver(s.settingsVersion)||!Array.isArray(s.rounds)||!s.settings||!s.appliedOperations)fail('conflict');
 return s;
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
 const state=await revision(chunks,ref,id);return {p,ref,state,rows,raw,chunks,rosterRaw:r,people:decodeRoster(r)};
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
const extras={start:[],advance:[],finish:[],undo:['targetOperationId'],regenerate:[],lookahead:['count'],status:['participationId','status'],courts:['enabledCourts'],groups:['fixedGroups']};
function checkGroups(v){if(!Array.isArray(v)||v.length>50||v.some(g=>!g||Object.keys(g).some(k=>!['groupId','participationIds','kind','enabled'].includes(k))||!Array.isArray(g.participationIds)||g.participationIds.some(x=>!personOk(x))||g.groupId!==undefined&&!personOk(g.groupId)))fail('invalid_input');}
function checkSettings(b){if(b.excludedIds!==undefined&&(!Array.isArray(b.excludedIds)||b.excludedIds.length>100||b.excludedIds.some(x=>!personOk(x))))fail('invalid_input');if(b.fixedGroups!==undefined)checkGroups(b.fixedGroups);if(b.enabledCourts!==undefined&&!Array.isArray(b.enabledCourts))fail('invalid_input');}
export async function changeMatch({db,verifiedLineSubject:sub,body:b,auditHmacKey,now}={},mode){
 if(!b||!['create','change','delete'].includes(mode)||mode==='change'&&!Object.hasOwn(extras,b.action))fail('invalid_input');
 exact(b,mode==='create'?['practiceId','operationId','enabledCourts','lookaheadCount','excludedIds','fixedGroups']:['practiceId','operationId','expectedSessionVersion','expectedSettingsVersion',...(mode==='change'?['action',...extras[b.action]]:[])]);
 if(!idOk(b.practiceId)||!opOk(b.operationId)||mode!=='create'&&(!ver(b.expectedSessionVersion)||!ver(b.expectedSettingsVersion)))fail('invalid_input');
 checkSettings(b);
 const m=await actor(db,sub,true),id=b.practiceId,action=mode==='change'?b.action:mode,at=now.toISOString();
 const hash=await appNativeHashRequest(auditHmacKey,['match.change',m.member_id,mode,...Object.keys(b).filter(k=>k!=='operationId').sort().map(k=>[k,b[k]])]);
 const prior=await appNativeLookupOperation(db,b.operationId);
 if(prior){const v=receipt(prior,m,b);if(!v||v.requestHash!==hash)fail('conflict');return done(view(id,m,await readState(db,sub,m,id)));}
 const old=await readState(db,sub,m,id,true,mode==='delete'||mode==='create');
 if(mode==='create'?!!old.state:!old.state)fail('conflict');
 if(mode!=='create'&&(old.ref.session_version!==b.expectedSessionVersion||old.ref.settings_version!==b.expectedSettingsVersion))fail('conflict');
 const stmts=[auth(db,sub,m,true),guard(db,"NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?) AND NOT EXISTS(SELECT 1 FROM match_operation_audit WHERE operation_id=?) AND NOT EXISTS(SELECT 1 FROM match_delete_archive_chunks WHERE operation_id=? OR (practice_id=? AND status<>'completed'))",b.operationId,b.operationId,b.operationId,id),guard(db,"("+rosterSnap.replace(" AS payload","")+")=?",id,old.rosterRaw)];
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
  try{state=mode==='create'?Core.create({practiceId:id,people:old.people,enabledCourts:b.enabledCourts,lookaheadCount:b.lookaheadCount,excludedIds:b.excludedIds,fixedGroups:b.fixedGroups,seed:17,candidateCount:120}):Core.action({...old.state,people:old.people},action,Object.fromEntries(Object.entries(b).filter(([k])=>!['practiceId','action'].includes(k))));}
  catch(e){if(e?.code)fail('conflict');throw e;}
  if(mode==='create')state.appliedOperations[b.operationId]=hash;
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
