'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
module.exports=async function(){
 const {changeTournament,lookupTournament,readTournaments}=await import('../d1-staging/app-native/tournament-native.mjs');
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
 try{
 for(const p of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/app-native/my-smash-candidate.sql'])sql.exec(fs.readFileSync(path.resolve(__dirname,'..',p),'utf8'));
 const admin='U'+'a'.repeat(32),a='U'+'b'.repeat(32),b='U'+'c'.repeat(32);
 for(const [id,sub,isAdmin] of [['M-ADMIN',admin,1],['M-A',a,0],['M-B',b,0]])sql.prepare('INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,?,?,1,?)').run(id,id,sub,isAdmin);
 sql.exec("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES('OPENING-SYN','2026-11-24','架空初期残高',0,0,1000,'opening','confirmed',1,'M-ADMIN'); INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,opening_row_id,generation,operation_id,updated_at) VALUES('app','ready','M-ADMIN','OPENING-SYN',2,'OP-SYN-opening','2026-11-24T00:00:00Z')");
 let revoke=false,failAfter=false;
 const db={prepare(q){const bound=(...v)=>({read:/^SELECT /i.test(q),async first(){return sql.prepare(q).get(...v)||null;},async all(){return {success:true,results:sql.prepare(q).all(...v)};},async run(){return {success:true,meta:{changes:Number(sql.prepare(q).run(...v).changes)}};}});return {...bound(),bind:bound};},async batch(s){if(revoke&&s.some(x=>!x.read)){revoke=false;sql.exec("UPDATE members SET is_admin=0 WHERE member_id='M-ADMIN'");}sql.exec('BEGIN IMMEDIATE');try{const out=[];for(const x of s)out.push(x.read?await x.all():await x.run());sql.exec('COMMIT');if(failAfter&&s.some(x=>!x.read)){failAfter=false;throw new Error('response lost');}return out;}catch(e){if(sql.isTransaction)sql.exec('ROLLBACK');throw e;}}};
 const key='a'.repeat(64),ctx=(body,sub=admin,now='2026-11-26T08:00:00.000Z')=>({db,verifiedLineSubject:sub,body,now:new Date(now),auditHmacKey:key});
 const op=(n)=>'TOUR-OP-'+String(n).padStart(8,'0'),id='TE-SYN-12345678';
 const save=(n,ver,ids,extra={})=>({action:'save',operationId:op(n),eventId:id,expectedVersion:ver,date:'2026-11-25',name:'架空市民大会',memo:'',memberIds:ids,...extra});
 const bal=m=>sql.prepare('SELECT COALESCE(SUM(delta),0) AS n FROM app_smash_ticket_journal WHERE member_id=?').get(m).n;
 const count=()=>sql.prepare('SELECT count(*) AS n FROM app_tournament_operations').get().n;
 await assert.rejects(changeTournament(ctx(save(1,0,['M-A']),a)),/forbidden/);
 await assert.rejects(readTournaments(ctx({year:null},a)),/forbidden/);
 await assert.rejects(changeTournament(ctx(save(1,0,['M-A','M-A']))),/invalid_input/);
 await assert.rejects(changeTournament(ctx(save(1,0,['M-A'],{date:'2026-11-27'}))),/invalid_input/);
 // Before the ticket program is launched, the independent business function works.
 const earlier=save(2,0,['M-A'],{eventId:'TE-SYN-00000000',name:'架空別大会'});
 await changeTournament(ctx(earlier));assert.equal(bal('M-A'),0);
 sql.exec("UPDATE app_smash_ticket_program SET state='active'; INSERT INTO app_smash_eligibility_events VALUES('M-A',1,'2026-11-25T00:00:00.000Z',1),('M-B',1,'2026-11-25T00:00:00.000Z',0)");
 const first=save(3,0,['M-A','M-B']);
 const result=await changeTournament(ctx(first));assert.equal(result.version,1);
 assert.equal(bal('M-A'),2);assert.equal(bal('M-B'),0);
 assert.deepEqual(await changeTournament(ctx(first)),result);assert.equal(bal('M-A'),2);
 assert.deepEqual((await lookupTournament(ctx({operationId:op(3)}))).result,result);
 await assert.rejects(changeTournament(ctx({...first,memo:'違う'})),/conflict/);
 await assert.rejects(changeTournament(ctx(save(4,0,['M-A']))),/conflict/);
 await assert.rejects(changeTournament(ctx(save(4,0,['M-A'],{eventId:'TE-SYN-DUPLICATE'}))),e=>e.code==='conflict'&&e.detail==='TOURNAMENT_DUPLICATE');
 assert.equal(count(),2);
 // Spending then removing a credited assignment yields a signed negative balance.
 sql.prepare("INSERT INTO app_smash_ticket_journal VALUES(?,?,'draw','fake',-1,?)").run('SYN-DRAW-0001','M-A','2026-11-26T08:01:00.000Z');
 const correction=save(5,1,['M-B']);
 await changeTournament(ctx(correction,admin,'2026-11-26T09:00:00.000Z'));
 assert.equal(bal('M-A'),-1);assert.equal(bal('M-B'),0);
 await changeTournament(ctx(correction));assert.equal(bal('M-A'),-1);
 // OFF at original registration, ON later: no retroactive credit.
 sql.exec("INSERT INTO app_smash_eligibility_events VALUES('M-B',2,'2026-11-26T09:30:00.000Z',1)");
 await changeTournament(ctx(save(6,2,['M-A']),admin,'2026-11-26T10:00:00.000Z'));
 assert.equal(bal('M-A'),1);
 await changeTournament(ctx(save(7,3,['M-A','M-B']),admin,'2026-11-26T10:01:00.000Z'));
 assert.equal(bal('M-B'),0);
 const noDelta=save(8,4,['M-A','M-B'],{memo:'修正のみ'});
 failAfter=true;assert.equal((await changeTournament(ctx(noDelta,admin,'2026-11-26T10:02:00.000Z'))).version,5);
 assert.equal((await lookupTournament(ctx({operationId:op(8)}))).result.version,5);
 await changeTournament(ctx(noDelta));assert.equal(bal('M-A'),1);
 // Withdrawal deletes the current member, but historical assignments survive.
 sql.exec("DELETE FROM members WHERE member_id='M-B'");
 let data=await readTournaments(ctx({year:2026}));
 assert.equal(data.events.length,2);assert.equal(data.events.find(e=>e.eventId===id).members.find(m=>m.memberId==='M-B').active,false);
 assert.equal(data.members.find(m=>m.memberId==='M-A').count,2);
 // Mid-operation demotion must abort both business write and ticket changes.
 revoke=true;await assert.rejects(changeTournament(ctx(save(9,5,['M-A']))),/result_unknown/);
 assert.equal(sql.prepare('SELECT version FROM app_tournament_events WHERE event_id=?').get(id).version,5);
 sql.exec("UPDATE members SET is_admin=1 WHERE member_id='M-ADMIN'");
 const del={action:'delete',operationId:op(10),eventId:id,expectedVersion:5};
 await changeTournament(ctx(del));assert.equal(bal('M-A'),-1);
 await changeTournament(ctx(del));assert.equal(bal('M-A'),-1);
 data=await readTournaments(ctx({year:null}));assert.equal(data.events.length,1);
 assert.equal(data.members.find(m=>m.memberId==='M-A').count,1);
 assert.equal(sql.prepare("SELECT balance_yen FROM ledger_rows WHERE row_id='OPENING-SYN'").get().balance_yen,1000);
 // A missing operation can be terminally cancelled, including after reload.
 const late=save(11,0,['M-A'],{eventId:'TE-SYN-LATE0001',name:'架空取消大会'});
 const cancel={operationId:late.operationId,eventId:late.eventId,version:1,deleted:false,cancel:true};
 assert.equal((await lookupTournament(ctx({operationId:late.operationId}))).found,false);
 const cancelled=await lookupTournament(ctx(cancel));assert.equal(cancelled.result.cancelled,true);
 assert.deepEqual(await lookupTournament(ctx(cancel)),cancelled);
 await assert.rejects(changeTournament(ctx(late)),e=>e.code==='conflict'&&e.detail==='TOURNAMENT_CANCELLED');
 assert.equal(sql.prepare('SELECT count(*) AS n FROM app_tournament_events WHERE event_id=?').get(late.eventId).n,0);
 const committed=await lookupTournament(ctx({operationId:op(10),eventId:id,version:6,deleted:true,cancel:true}));assert.equal(committed.result.cancelled,undefined);assert.equal(committed.result.deleted,true);
 assert.equal(bal('M-A'),-1);
 const witness=require('../scripts/app-native-business-stage.cjs').tournamentWitnessSql();assert.equal(sql.prepare(witness).get().bad,0);sql.exec("UPDATE app_tournament_events SET version=version+1 WHERE event_id='TE-SYN-00000000'");assert.equal(sql.prepare(witness).get().bad,1);
 console.log('My Smash tournament: independent management, eligibility history, signed correction, duplicate/replay/role fences and withdrawal PASS (SQLite only)');
 }finally{sql.close();}
};
