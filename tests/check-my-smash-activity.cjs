'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
module.exports=async function(){
 const {readMyActivity,readActivityTitleRows}=await import('../d1-staging/app-native/my-smash-activity.mjs');
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
 try{
 for(const p of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/app-native/schedule-confirm-guards-candidate.sql','d1-staging/app-native/my-smash-candidate.sql'])sql.exec(fs.readFileSync(path.resolve(__dirname,'..',p),'utf8'));
 const sub='U'+'a'.repeat(32),other='U'+'b'.repeat(32);
 for(const [id,s] of [['M-A',sub],['M-B',other]])sql.prepare('INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,?,?,1,1)').run(id,id,s);
 sql.exec("INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,status,version) VALUES('OPEN','2025-01-01','opening',0,'opening','confirmed',1); INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,opening_row_id,generation,operation_id,updated_at) VALUES('app','ready','M-A','OPEN',2,'OP-SYN-opening','2025-01-01T00:00:00Z')");
 const db={prepare(s){const bound=(...v)=>({first:async()=>sql.prepare(s).get(...v)||null,all:async()=>({success:true,results:sql.prepare(s).all(...v)})});return {...bound(),bind:bound};},async batch(stmts){return Promise.all(stmts.map(s=>s.all()));}};
 const insertPractice=(id,date,category,paid=1,attending=1,confirmed=true,person='M-A',place='架空会場')=>{
  const op='OP-'+id;
  sql.prepare("INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,enabled,version) VALUES(?,?,?,'09:00','11:00',2,0,0)").run(id,date,place);
  sql.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,practice_id,status,version,publish_operation_id) VALUES(?,?,?,0,'practice',?,'open',1,?)").run('P-'+id,date,'fixture',id,op);
  sql.prepare("UPDATE practices SET enabled=1,version=1,confirm_operation_id=? WHERE practice_id=?").run(op,id);
  if(confirmed)sql.prepare("UPDATE ledger_rows SET status='confirmed' WHERE practice_id=?").run(id);
  sql.prepare("INSERT INTO attendances(practice_id,participant_id,display_name,category,attending,registered_by_member_id) VALUES(?,?,?,?,?,?)").run(id,person,'fixture',category,attending,person);
  sql.prepare("INSERT INTO payments(practice_id,participant_id,completed) VALUES(?,?,?)").run(id,person,paid);
 };
 insertPractice('PR-2025','2025-12-31','member');
 insertPractice('PR-duty','2026-11-01','duty');
 insertPractice('PR-shuttle','2026-11-02','shuttle',1,1,true,'M-A','別会場');
 insertPractice('PR-notpaid','2026-11-03','member',0);
 insertPractice('PR-absent','2026-11-04','member',1,0);
 insertPractice('PR-open','2026-11-05','member',1,1,false);
 insertPractice('PR-other','2026-11-06','member',1,1,true,'M-B');
 insertPractice('PR-today','2026-11-26','member');
 insertPractice('PR-future','2026-11-27','member');
 const visitor=(pid,person,status,paid,owner='M-A')=>{
 sql.prepare("INSERT INTO attendances(practice_id,participant_id,display_name,category,attending,registered_by_member_id) VALUES(?,?,'visitor','visitor',1,?)").run(pid,person,owner);
 sql.prepare("INSERT INTO payments(practice_id,participant_id,completed) VALUES(?,?,?)").run(pid,person,paid);
 sql.prepare("INSERT INTO visitor_requests(request_id,practice_id,participant_id,name,status,requested_by_member_id) VALUES(?,?,?,'visitor',?,?)").run('REQ-'+pid+person,pid,person,status,owner);
 };
 visitor('PR-duty','V-1','approved',1);visitor('PR-shuttle','V-1','approved',1);visitor('PR-shuttle','V-2','approved',0);visitor('PR-duty','V-3','pending',1);visitor('PR-duty','V-4','approved',1,'M-B');
 sql.exec("INSERT INTO app_tournament_events VALUES('TE-A','2026-11-02','fixture','','2026-11-02T00:00:00.000Z','M-A',1,0,0),('TE-B','2026-11-03','fixture','','2026-11-03T00:00:00.000Z','M-A',1,1,0); INSERT INTO app_tournament_assignments VALUES('TE-A','M-A',0),('TE-B','M-A',0)");
 const ctx=(body,who=sub,at='2026-11-26T01:00:00.000Z')=>({db,body,verifiedLineSubject:who,now:new Date(at)});
 const year={year:2026,before:null};
 let v=await readMyActivity(ctx(year));
 assert.deepEqual(v.totals,{practices:2,hours:4,venues:2,duty:1,shuttle:1,visitors:2,tournaments:1});
 assert.equal(v.history.length,2);assert.equal(v.history[0].date,'2026-11-02');assert.equal(v.months[0].practices,2);assert.equal(v.nextBefore,null);
 assert.equal((await readMyActivity(ctx({year:null,before:null}))).totals.practices,3);
 const all=await readActivityTitleRows(ctx({}));assert.deepEqual({...all.find(x=>x.member_id==='M-A')},{member_id:'M-A',practices:3,hours:6,venues:2,duty:1,shuttle:1,visitors:2,tournaments:1});assert.equal(all.find(x=>x.member_id==='M-B').practices,1);
 assert.equal((await readMyActivity(ctx(year,other))).totals.practices,1);
 assert.equal((await readMyActivity(ctx(year,sub,'2026-11-26T02:00:00.000Z'))).totals.practices,3);
 const ex=await readMyActivity({...ctx({year:2025,before:null}),includeExtras:true,storeEnabled:true});assert.equal(ex.nextPractice.date,'2026-11-26');assert.equal(ex.nextPractice.startTime,'09:00');assert.equal(ex.ticketBalance,0);
 const after=await readMyActivity({...ctx(year,sub,'2026-11-26T02:00:00.000Z'),includeExtras:true});assert.equal(after.nextPractice.date,'2026-11-27');assert.equal(Object.hasOwn(after,'ticketBalance'),false);
 const otherEx=await readMyActivity({...ctx(year,other),includeExtras:true});assert.equal(otherEx.nextPractice,null);
 const page=await readMyActivity({...ctx({year:2026,before:'2026-11-02'}),includeExtras:true});assert.equal(Object.hasOwn(page,'nextPractice'),false);
 await assert.rejects(readMyActivity({...ctx({...year,tournamentBefore:['2026-11-01','APP-1']}),includeExtras:true}),/invalid_input/);
 assert.equal((await readMyActivity(ctx({year:2026,before:'2026-11-02'}))).history.length,1);
 await assert.rejects(readMyActivity(ctx({...year,memberId:'M-B'})),/invalid_input/);
 await assert.rejects(readMyActivity(ctx(year,'U'+'c'.repeat(32))),/forbidden/);
 sql.exec("UPDATE members SET active=0 WHERE member_id='M-A'");
 await assert.rejects(readMyActivity(ctx(year)),/forbidden/);
 console.log('My Smash own activity: actual ended/paid/confirmed, year/all, contribution and visitor counts, no cross-member read PASS (SQLite only)');
 }finally{sql.close();}
};
