'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto'),{DatabaseSync}=require('node:sqlite');
module.exports=async function(){
 const {readMyMatches}=await import('../d1-staging/app-native/my-smash-matches.mjs');
 const sql=new DatabaseSync(':memory:');
 try{
 for(const f of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql'])sql.exec(fs.readFileSync(path.resolve(__dirname,'..',f),'utf8'));
 const sub='U'+'a'.repeat(32),other='U'+'b'.repeat(32);
 for(const [id,s] of [['M-A',sub],['M-B',other],['M-C','U'+'c'.repeat(32)]])sql.prepare('INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,?,?,1,1)').run(id,'現'+id,s);
 sql.exec("INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,status,version) VALUES('OPEN','2025-01-01','opening',0,'opening','confirmed',1); INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,opening_row_id,generation,operation_id,updated_at) VALUES('app','ready','M-A','OPEN',2,'OP-SYN-opening','2025-01-01T00:00:00Z')");
 const db={prepare(s){const bind=(...v)=>({first:async()=>sql.prepare(s).get(...v)||null,all:async()=>({success:true,results:sql.prepare(s).all(...v)})});return {...bind(),bind};},async batch(stmts){return Promise.all(stmts.map(s=>s.all()));}};
 const person=(id,category='member')=>({participationId:id,name:'古い名前'+id,nameKana:'テスト',category,attending:true,memo:'非公開'});
 const people=[person('M-A'),person('M-B'),person('M-C'),person('V-1','visitor')];
 const court={courtNumber:1,teamA:['M-A','M-B'],teamB:['M-C','V-1'],fixedPairIds:[]};
 const make=(i,date)=>{
 const id='PR-MATCH-'+i,rev='REV-'+i;
 sql.prepare("INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,enabled,version) VALUES(?,?,'架空会場','09:00','11:00',2,1,1)").run(id,date);
 sql.prepare("INSERT INTO attendances(practice_id,participant_id,display_name,category,attending,registered_by_member_id) VALUES(?,'M-A','架空','member',1,'M-A')").run(id);
 const state={practiceId:id,sessionVersion:2,settingsVersion:1,people,settings:{},appliedOperations:{},rounds:['completed','running','planned','not_played'].map((state,j)=>({roundNumber:j+1,state,courts:[court]}))};
 const raw=JSON.stringify(state),sha=createHash('sha256').update(raw).digest('hex');
 sql.prepare("INSERT INTO match_sessions(practice_id,active_revision_id,session_version,settings_version) VALUES(?,?,2,1)").run(id,rev);
 const put=sql.prepare("INSERT INTO match_revision_chunks(revision_id,practice_id,stage,state_json_chunk,sha256,operation_id,chunk_index,chunk_total) VALUES(?,?,'ready',?,?,?,1,1)");
 put.run(rev,id,raw,sha,'OP-'+i);put.run('OLD-'+i,id,raw,sha,'OLD-OP-'+i);
 };
 for(let i=1;i<=5;i++)make(i,'2026-11-0'+i);make(6,'2026-11-27');
 const ctx=(before=null,who=sub)=>({db,verifiedLineSubject:who,body:{year:2026,before},now:new Date('2026-11-26T05:00:00Z')});
 let v=await readMyMatches(ctx());
 assert.equal(v.matches,4);assert.equal(v.nextBefore,'2026-11-02');assert.equal(v.anonymousOpponents,4);assert.equal(v.anonymousPairs,0);
 assert.deepEqual(v.peers,[{memberId:'M-B',name:'現M-B',pairs:4,opponents:0},{memberId:'M-C',name:'現M-C',pairs:0,opponents:4}]);assert.equal(v.sessions.length,4);assert.doesNotMatch(JSON.stringify(v),/古い名前|非公開|V-1/);
 assert.equal((await readMyMatches(ctx(v.nextBefore))).matches,1);
 assert.equal((await readMyMatches(ctx(null,other))).matches,0);
 sql.exec("UPDATE members SET active=0 WHERE member_id='M-B'");
 v=await readMyMatches(ctx());assert.equal(v.anonymousPairs,4);assert.equal(v.peers.length,1);assert.doesNotMatch(JSON.stringify(v),/M-B/);
 sql.exec("UPDATE match_revision_chunks SET sha256='bad' WHERE revision_id='REV-5'");
 await assert.rejects(readMyMatches(ctx()),/conflict/);
 sql.exec("UPDATE members SET active=0 WHERE member_id='M-A'");await assert.rejects(readMyMatches(ctx()),/forbidden/);
 console.log('My Smash completed matches: active revision checksum, completed only, bounded pages, own scope, anonymous visitors/withdrawn PASS (SQLite only)');
 }finally{sql.close();}
};
