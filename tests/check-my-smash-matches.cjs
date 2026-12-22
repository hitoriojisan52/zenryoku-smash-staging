'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto'),{DatabaseSync}=require('node:sqlite');
module.exports=async function(){
 const {readMyMatches,readMatchTitlePage}=await import('../d1-staging/app-native/my-smash-matches.mjs');
 const sql=new DatabaseSync(':memory:');
 try{
 for(const f of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql'])sql.exec(fs.readFileSync(path.resolve(__dirname,'..',f),'utf8'));
 const sub='U'+'a'.repeat(32),other='U'+'b'.repeat(32);
 for(const [id,s] of [['M-A',sub],['M-B',other],['M-C','U'+'c'.repeat(32)],['M-D','U'+'d'.repeat(32)]])sql.prepare('INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,?,?,1,1)').run(id,'現'+id,s);
 sql.exec("INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,status,version) VALUES('OPEN','2025-01-01','opening',0,'opening','confirmed',1); INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,opening_row_id,generation,operation_id,updated_at) VALUES('app','ready','M-A','OPEN',2,'OP-SYN-opening','2025-01-01T00:00:00Z')");
 const manifestReads=[];
 const db={prepare(s){const bind=(...v)=>({first:async()=>sql.prepare(s).get(...v)||null,all:async()=>{if(s.includes(' AS revision_sha'))manifestReads.push(v.at(-1));return {success:true,results:sql.prepare(s).all(...v)};}});return {...bind(),bind};},async batch(stmts){return Promise.all(stmts.map(s=>s.all()));}};
 const person=(id,category='member')=>({participationId:id,name:'古い名前'+id,nameKana:'テスト',category,attending:true,memo:'非公開'});
 const people=[person('M-A'),person('M-B'),person('M-C'),person('M-D'),person('V-1','visitor'),person('V-2','visitor')];
 const court={courtNumber:1,teamA:['M-A','M-B'],teamB:['M-C','V-1'],fixedPairIds:[]};
 const make=(i,date,matchCourt=court)=>{
 const id='PR-MATCH-'+i,rev='REV-'+i;
 sql.prepare("INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,enabled,version) VALUES(?,?,'架空会場','09:00','11:00',2,1,1)").run(id,date);
 sql.prepare("INSERT INTO attendances(practice_id,participant_id,display_name,category,attending,registered_by_member_id) VALUES(?,'M-A','架空','member',1,'M-A')").run(id);
 const state={practiceId:id,sessionVersion:2,settingsVersion:1,people,settings:{},appliedOperations:{},rounds:['completed','running','planned','not_played'].map((state,j)=>({roundNumber:j+1,state,courts:[matchCourt]}))};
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
 // #1121: actual match engine supports 1v1, 2v2, 2v3/3v2 and 3v3.
 const format=(teamA,teamB)=>({courtNumber:1,teamA,teamB,fixedPairIds:[]});
 make(7,'2025-12-01',format(['M-A'],['M-B']));
 make(8,'2025-12-02',format(['M-A','M-B','M-C'],['M-D','V-1']));
 make(9,'2025-12-03',format(['M-A','M-D'],['M-B','M-C','V-1']));
 make(10,'2025-12-04',format(['M-A','M-B','V-1'],['M-C','M-D','V-2']));
 const mixed=await readMyMatches({...ctx(),body:{year:2025,before:null}});
 assert.equal(mixed.matches,4);assert.equal(mixed.anonymousPairs,1);assert.equal(mixed.anonymousOpponents,3);
 assert.deepEqual(mixed.peers,[{memberId:'M-B',name:'現M-B',pairs:2,opponents:2},{memberId:'M-C',name:'現M-C',pairs:1,opponents:2},{memberId:'M-D',name:'現M-D',pairs:1,opponents:2}]);
 assert.doesNotMatch(JSON.stringify(mixed),/古い名前|非公開|V-1|V-2/);
 // The group aggregate agrees with individual lifetime pages and attendance
 // gates; a peer without current attendance still counts as a known peer.
 const titleCtx={db,memberId:'M-A',verifiedLineSubject:sub,now:ctx().now,auditHmacKey:'fixture-secret-'.repeat(4),sessionTag:'fixture-session'};
 const first=await readMatchTitlePage(titleCtx);assert.equal(first.rows,null);assert.match(first.cursor,/^[\w-]+\.[\w-]+$/);
 // Ciphertext and nonce are random base64url, so may coincidentally spell
 // M-A/M-B. Verify actual authenticated encryption, not random substrings.
 const {createHmac,createDecipheriv}=require('node:crypto');
 const [encodedIv,encodedBody]=first.cursor.split('.');
 const iv=Buffer.from(encodedIv,'base64url'),body=Buffer.from(encodedBody,'base64url');
 assert.equal(iv.length,12);assert.equal(iv.toString('base64url'),encodedIv);
 assert.equal(body.toString('base64url'),encodedBody);assert.ok(body.length>16);
 const aad=Buffer.from(JSON.stringify(['my-smash-match-title-cursor-v1',titleCtx.memberId,titleCtx.verifiedLineSubject,titleCtx.sessionTag]));
 const decrypt=secret=>{
  const key=createHmac('sha256',secret).update('my-smash-match-title-cursor-v1').digest();
  const cipher=createDecipheriv('aes-256-gcm',key,iv);cipher.setAAD(aad);cipher.setAuthTag(body.subarray(-16));
  return JSON.parse(Buffer.concat([cipher.update(body.subarray(0,-16)),cipher.final()]).toString('utf8'));
 };
 const payload=decrypt(titleCtx.auditHmacKey);
 assert.equal(payload.offset,4);assert.equal(payload.total,9);assert.equal(payload.before,'2026-11-02');
 assert.doesNotMatch(JSON.stringify(payload),/M-A|M-B|古い名前|非公開/);
 assert.throws(()=>decrypt('incorrect-fixture-secret-'.repeat(4)));

 await assert.rejects(readMatchTitlePage({...titleCtx,cursor:first.cursor,sessionTag:'different'}),/invalid_input/);
 await assert.rejects(readMatchTitlePage({...titleCtx,cursor:first.cursor,memberId:'M-B',verifiedLineSubject:other}),/invalid_input/);
 await assert.rejects(readMatchTitlePage({...titleCtx,cursor:first.cursor.slice(0,-10)+'AAAAAAAAAA'}),/invalid_input/);
 await assert.rejects(readMatchTitlePage({...titleCtx,cursor:first.cursor,now:new Date(titleCtx.now.getTime()+16*60000)}),/conflict/);
 async function allPages(){let x=await readMatchTitlePage(titleCtx),i=0;while(x.cursor){assert.equal(x.rows,null);assert.ok(++i<20);x=await readMatchTitlePage({...titleCtx,cursor:x.cursor});}return x.rows;}
 manifestReads.length=0;const all=await allPages();assert.equal(manifestReads.filter(n=>n===1001).length,2);assert.equal(manifestReads.filter(n=>n===4).length,4);
 assert.deepEqual(all.find(x=>x.member_id==='M-A'),{member_id:'M-A',matches:9,pairs:3,opponents:3});
 assert.deepEqual(all.find(x=>x.member_id==='M-B'),{member_id:'M-B',matches:0,pairs:0,opponents:0});
 // A change on an already processed page cannot silently affect the final count.
 sql.exec("INSERT INTO attendances(practice_id,participant_id,display_name,category,attending,registered_by_member_id) VALUES('PR-MATCH-5','M-B','架空','member',1,'M-B')");
 const mid=await readMatchTitlePage({...titleCtx,cursor:first.cursor});assert.equal(mid.rows,null);await assert.rejects(readMatchTitlePage({...titleCtx,cursor:mid.cursor}),/conflict/);
 sql.exec("DELETE FROM attendances WHERE practice_id='PR-MATCH-5' AND participant_id='M-B'");
 sql.exec("INSERT INTO attendances(practice_id,participant_id,display_name,category,attending,registered_by_member_id) VALUES('PR-MATCH-1','M-B','架空','member',1,'M-B')");
 await assert.rejects(readMatchTitlePage({...titleCtx,cursor:first.cursor}),/conflict/);
 const more=await allPages();
 assert.deepEqual(more.find(x=>x.member_id==='M-B'),{member_id:'M-B',matches:1,pairs:1,opponents:1});
 sql.exec("UPDATE members SET active=0 WHERE member_id='M-B'");
 const retired=await allPages();assert.equal(retired.some(x=>x.member_id==='M-B'),false);assert.deepEqual(retired.find(x=>x.member_id==='M-A'),{member_id:'M-A',matches:9,pairs:2,opponents:2});
 sql.exec("UPDATE members SET active=1 WHERE member_id='M-B'");
 make(11,'2024-12-01',format(['M-A'],['M-B','M-C']));
 await assert.rejects(allPages(),/unavailable/);
 await assert.rejects(readMyMatches({...ctx(),body:{year:2024,before:null}}),/unavailable/);
 sql.exec("UPDATE members SET active=0 WHERE member_id='M-B'");
 v=await readMyMatches(ctx());assert.equal(v.anonymousPairs,4);assert.equal(v.peers.length,1);assert.doesNotMatch(JSON.stringify(v),/M-B/);
 sql.exec("UPDATE match_revision_chunks SET sha256='bad' WHERE revision_id='REV-5'");
 await assert.rejects(readMyMatches(ctx()),/conflict/);
 sql.exec("UPDATE members SET active=0 WHERE member_id='M-A'");await assert.rejects(readMyMatches(ctx()),/forbidden/);
 console.log('My Smash completed matches: active revision checksum, completed only, bounded pages, own scope, anonymous visitors/withdrawn PASS (SQLite only)');
 }finally{sql.close();}
};
