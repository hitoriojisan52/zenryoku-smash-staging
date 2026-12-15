import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {settleEntryRewards,entryRewardActivationAt,readEntryTitleMetrics,readEntryTitleSummary,entryTitleGroups} from '../d1-staging/app-native/tournament-entry-rewards.mjs';
const sql=new DatabaseSync(':memory:');
sql.exec(`PRAGMA foreign_keys=ON; CREATE TABLE members(member_id TEXT PRIMARY KEY,line_user_id TEXT,active INTEGER,is_admin INTEGER,display_name TEXT,name_kana TEXT);CREATE TABLE app_setup_state(singleton_key TEXT,state TEXT,generation INTEGER);INSERT INTO app_setup_state VALUES('app','ready',2);CREATE TABLE withdrawal_history(member_id TEXT,state TEXT);CREATE TABLE app_smash_ticket_program(singleton_key TEXT PRIMARY KEY,state TEXT);INSERT INTO app_smash_ticket_program VALUES('smash','active');CREATE TABLE app_smash_program_epoch(singleton_key TEXT PRIMARY KEY,activated_at TEXT);INSERT INTO app_smash_program_epoch VALUES('smash','2026-01-01T00:00:00.000Z');CREATE TABLE app_smash_eligibility_events(member_id TEXT,revision INTEGER,at_raw TEXT,eligible INTEGER,PRIMARY KEY(member_id,revision));CREATE TABLE app_smash_ticket_journal(operation_id TEXT,member_id TEXT,kind TEXT,source_id TEXT,delta INTEGER,at_raw TEXT,PRIMARY KEY(operation_id,member_id,kind));`);
sql.exec(fs.readFileSync(new URL('../d1-staging/app-native/tournament-entry-schema-candidate.sql',import.meta.url),'utf8'));
sql.exec('BEGIN');for(const file of ['tournament-entry-category-claims-migration-candidate.sql','tournament-entry-schedules-migration-candidate.sql'])sql.exec(fs.readFileSync(new URL('../d1-staging/app-native/'+file,import.meta.url),'utf8'));sql.exec('COMMIT');
for(const id of ['alice','bob','cara','dave','owner','inactive','noqual','late']){sql.prepare('INSERT INTO members VALUES(?,?,?,0,?,?)').run(id,'U'+id,+(id!=='inactive'),id,id);if(id!=='noqual')sql.prepare('INSERT INTO app_smash_eligibility_events VALUES(?,1,?,1)').run(id,id==='late'?'2026-11-29T15:00:01.000Z':'2026-01-01T00:00:00.000Z');}
let failJournal=false,lose=false;const db={prepare(s){return {bind(...v){return {s,run(){if(failJournal&&s.startsWith('INSERT INTO app_smash_ticket_journal'))throw Error('failure');return sql.prepare(s).all(...v);}}}}},async batch(ss){sql.exec('BEGIN IMMEDIATE');let r;try{r=ss.map(x=>({success:true,results:x.run()}));sql.exec('COMMIT');}catch(e){sql.exec('ROLLBACK');throw e;}if(lose){lose=false;throw Error('reply lost');}return r;}};
const activation='2026-11-29T15:00:00.000Z';
const settle=now=>settleEntryRewards(db,now,activation);
function cup(id,date,kind,gender,players,status='approved',published=1,owner='owner'){
 sql.prepare('INSERT INTO app_entry_tournaments(tournament_id,name,event_date,venue,published) VALUES(?,?,?,?,?)').run(id,id,date,'架空会場',published);
 sql.prepare('INSERT INTO app_entry_categories(tournament_id,category_id,name,player_count,gender_rule,rank_kind) VALUES(?,?,?,?,?,?)').run(id,'cat',kind,players.length,gender,kind==='singles'||kind==='doubles'?kind:'none');
 sql.prepare('INSERT INTO app_entry_applications(application_id,tournament_id,category_id,owner_member_id,status) VALUES(?,?,?,?,?)').run('a-'+id,id,'cat',owner,status);
 players.forEach((p,i)=>sql.prepare('INSERT INTO app_entry_players(application_id,tournament_id,slot,member_id,external_name,external_affiliation,external_consent) VALUES(?,?,?,?,?,?,?)').run('a-'+id,id,i+1,p,p===null?'外部選手':null,p===null?'架空所属':null,+(p===null)));
}
const before=new Date('2026-11-29T14:59:59.999Z'),after=new Date('2026-11-29T15:00:00.000Z');
cup('single','2026-11-29','singles','any',['alice']);cup('doubles','2026-11-29','doubles','female',['alice','bob']);cup('mixed','2026-11-29','mixed','mixed_pair',['alice','cara']);cup('trio','2026-11-29','trio','trio_1m2f',['alice','dave',null]);cup('future','2026-11-30','singles','any',['alice']);cup('pending','2026-11-29','singles','any',['alice'],'pending');cup('rejected','2026-11-29','singles','any',['bob'],'rejected');cup('draft','2026-11-29','singles','any',['bob'],'approved',0);cup('inactive','2026-11-29','singles','any',['inactive']);cup('noqual','2026-11-29','singles','any',['noqual']);cup('late','2026-11-29','singles','any',['late']);
cup('past-only','2026-11-28','singles','any',['cara']);
sql.exec("INSERT INTO app_smash_ticket_journal VALUES('old','alice','tournament','single',2,'2026-11-29T00:00:00.000Z')");
for(const invalid of [undefined,null,'','2026-11-29','2026-11-29T15:00:00Z','2026-02-30T00:00:00.000Z','2026-11-29T15:00:00.000+00:00']){
 assert.equal(entryRewardActivationAt(invalid),null);await assert.rejects(settleEntryRewards(db,after,invalid),e=>e.code==='invalid_input');
}
assert.equal(entryRewardActivationAt(activation),activation);
assert.deepEqual(await settleEntryRewards(db,after,'2026-12-01T00:00:00.000Z'),{granted:0,mayHaveMore:false});
assert.equal(sql.prepare('SELECT COUNT(*) n FROM app_entry_reward_receipts').get().n,0);
assert.equal((await settle(before)).granted,0);assert.ok(Object.values(await readEntryTitleMetrics(db,'alice',before)).every(v=>v===0));
failJournal=true;await assert.rejects(settle(after),e=>e.code==='result_unknown');failJournal=false;assert.equal(sql.prepare('SELECT COUNT(*) n FROM app_entry_reward_receipts').get().n,0);
lose=true;await assert.rejects(settle(after),e=>e.code==='result_unknown');assert.equal(sql.prepare("SELECT COUNT(*) n FROM app_smash_ticket_journal WHERE kind='tournament_entry'").get().n,7);assert.equal((await settle(after)).granted,0);
assert.equal(sql.prepare("SELECT SUM(delta) n FROM app_smash_ticket_journal WHERE member_id='alice'").get().n,22);assert.equal(sql.prepare("SELECT COUNT(*) n FROM app_entry_reward_receipts WHERE member_id IN ('owner','inactive','noqual','late') OR tournament_id='past-only'").get().n,0);
const m=await readEntryTitleMetrics(db,'alice',after);assert.deepEqual([m.entryEvents,m.entryPartners,m.entryDisciplines,m.entryBoth,m.entrySingles,m.entryDoubles,m.entryTypeWD,m.entryTypeMIX,m.entryTypeTD,m.entryTypeMS],[4,3,4,2,1,1,1,1,1,0]);const n=await readEntryTitleMetrics(db,'noqual',after);assert.deepEqual([n.entryEvents,n.entryPartners,n.entryDisciplines],[1,0,1]);const stats=await readEntryTitleSummary(db,'alice',after);assert.equal(stats.earnedMembers['entryEvents-1'],6);assert.equal(stats.earnedMembers['entryBoth-2'],1);assert.equal(stats.earnedMembers['entryTypeWD-1'],2);assert.deepEqual(Object.keys(stats).sort(),['earnedMembers','metrics']);
assert.throws(()=>sql.exec("DELETE FROM app_entry_reward_receipts WHERE tournament_id='single'"));sql.exec("UPDATE app_entry_applications SET status='rejected' WHERE application_id='a-single'");assert.equal((await settle(after)).granted,0);assert.equal(sql.prepare("SELECT SUM(delta) n FROM app_smash_ticket_journal WHERE member_id='alice'").get().n,22);
sql.exec("UPDATE members SET active=0 WHERE member_id='bob'");assert.equal((await readEntryTitleMetrics(db,'alice',after)).entryPartners,2);assert.equal(entryTitleGroups.flatMap(x=>x[3]).length,31);
// Activation epoch and program stop are authoritative.
sql.exec("UPDATE app_smash_ticket_program SET state='retired'");assert.equal((await settle(new Date('2026-12-01T00:00:00.000Z'))).granted,0);
sql.exec("UPDATE app_smash_ticket_program SET state='active';UPDATE app_smash_program_epoch SET activated_at='2026-12-01T00:00:00.000Z'");assert.equal((await settle(new Date('2026-12-01T00:00:00.000Z'))).granted,0);
console.log('PASS tournament entry reward boundary, atomic rollback, lost response, dedup, eligibility, retained credit, titles and privacy');
// Multi-category same-day and staggered events: one receipt per person/event,
// no receipt for future slots, no regrant after the later discipline completes.
sql.exec("UPDATE app_smash_program_epoch SET activated_at='2026-01-01T00:00:00.000Z'");
cup('multi-same','2027-01-01','singles','any',['alice']);
cup('multi-staggered','2027-01-01','singles','any',['alice']);
for(const tid of ['multi-same','multi-staggered']){
 sql.prepare('UPDATE app_entry_tournaments SET multiple_categories_allowed=1 WHERE tournament_id=?').run(tid);
 sql.prepare("INSERT INTO app_entry_categories(tournament_id,category_id,name,player_count,gender_rule,rank_kind,ranks_json) VALUES(?,'d','doubles',2,'female','doubles','[\"2部\",\"3部\"]')").run(tid);
 sql.prepare("INSERT INTO app_entry_applications(application_id,tournament_id,category_id,owner_member_id,status,approved_rank,final_rank) VALUES(?,?,'d','alice','approved','2部','3部')").run(tid+'-d',tid);
 sql.prepare('INSERT INTO app_entry_players(application_id,tournament_id,slot,member_id) VALUES(?,?,1,\'alice\'),(?,?,2,\'cara\')').run(tid+'-d',tid,tid+'-d',tid);
}
sql.exec("INSERT INTO app_entry_schedule_overrides(tournament_id,category_id,rank_key,event_date,venue) VALUES('multi-staggered','d','','2027-01-02','第2会場'),('multi-staggered','d','3部','2027-01-03','第3会場')");
const first=new Date('2027-01-01T15:00:00.000Z'),last=new Date('2027-01-03T15:00:00.000Z');
// A legacy writer uses the common date, not the actual rank-specific date.
// A receipt with that stale date must fail in the DB itself, even if a writer
// bypasses the current application-layer calculation.
assert.throws(()=>sql.exec("INSERT INTO app_entry_reward_receipts VALUES('multi-staggered','cara','multi-staggered-d',1,'2027-01-01T15:00:00.000Z','2027-01-01T15:00:00.000Z','stale-worker')"),/ENTRY_REWARD_EFFECTIVE_DATE/);
assert.equal(sql.prepare("SELECT COUNT(*) n FROM app_entry_reward_receipts WHERE run_id='stale-worker'").get().n,0);

// Existing future event is also eligible at this later point. Check exact scoped rows.
await settle(first);
assert.equal(sql.prepare("SELECT COUNT(*) n FROM app_entry_reward_receipts WHERE tournament_id='multi-same'").get().n,2);
assert.equal(sql.prepare("SELECT COUNT(*) n FROM app_entry_reward_receipts WHERE tournament_id='multi-staggered'").get().n,1);
assert.equal(sql.prepare("SELECT application_id FROM app_entry_reward_receipts WHERE tournament_id='multi-staggered' AND member_id='alice'").get().application_id,'a-multi-staggered');
assert.equal((await settle(new Date('2027-01-03T14:59:59.999Z'))).granted,0);
assert.equal((await settle(last)).granted,1);
assert.equal((await settle(last)).granted,0);
const ranked=await readEntryTitleMetrics(db,'alice',last);assert.equal(ranked.entryRank3D,2);assert.equal(ranked.entryRank2D,0);assert.equal(ranked.entryRank4D,0);assert.equal(ranked.entryRank3S,0);
for(const tid of ['multi-same','multi-staggered'])assert.equal(sql.prepare("SELECT SUM(delta) n FROM app_smash_ticket_journal WHERE source_id=? AND member_id='alice' AND kind='tournament_entry'").get(tid).n,5);
assert.equal(sql.prepare("SELECT ended_at FROM app_entry_reward_receipts WHERE tournament_id='multi-staggered' AND member_id='cara'").get().ended_at,'2027-01-03T15:00:00.000Z');
// Existing receipt remains immutable even after later date changes.
sql.exec("UPDATE app_entry_schedule_overrides SET event_date='2027-02-01' WHERE tournament_id='multi-staggered' AND rank_key='3部'");
assert.equal((await settle(new Date('2027-02-02T00:00:00.000Z'))).granted,0);
assert.equal(sql.prepare("SELECT ended_at FROM app_entry_reward_receipts WHERE tournament_id='multi-staggered' AND member_id='cara'").get().ended_at,'2027-01-03T15:00:00.000Z');
assert.equal(sql.prepare("SELECT COUNT(*) n FROM app_entry_reward_receipts WHERE tournament_id='past-only'").get().n,0);
console.log('PASS same-day and staggered multi-category reward, one grant per event, final-rank date, immutable prior evidence, fixed nonretroactive boundary');
