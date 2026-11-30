'use strict';
// Isolated SQLite only; never invokes a remote migration or reads production data.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const w=require('../scripts/tournament-entry-deployment-witness.cjs');
const {entryUpgradeBatchPlan,verifyEntryUpgradeBatchResponse}=require('../scripts/tournament-entry-upgrade-batch.cjs');
const plan=entryUpgradeBatchPlan();
assert.equal(plan.migrationCount,54);assert.equal(plan.batch.length,59);assert.equal(plan.proof.length,7);
assert.deepEqual(entryUpgradeBatchPlan(),plan);
const runPlan=(db,mutate=()=>{})=>({success:true,result:plan.batch.map(({sql,params},i)=>{mutate(i,db);return {success:true,results:db.prepare(sql).all(...params)}})});
const base=fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/tournament-entry-schema-candidate.sql'),'utf8');
const db=new DatabaseSync(':memory:');db.exec(`PRAGMA foreign_keys=ON; CREATE TABLE members(member_id TEXT PRIMARY KEY,line_user_id TEXT,active INTEGER,is_admin INTEGER); CREATE TABLE app_smash_ticket_journal(operation_id TEXT,member_id TEXT,kind TEXT,source_id TEXT,delta INTEGER,at_raw TEXT,PRIMARY KEY(operation_id,member_id,kind)); INSERT INTO app_smash_ticket_journal VALUES('old','a','tournament','duty',2,'2026-11-01T00:00:00.000Z');`);
const read=s=>{assert.match(s,/^SELECT /);assert(!s.includes(';'));return db.prepare(s).all();};
const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}};
const snap=()=>JSON.stringify(read(w.namespaceSql));
assert.equal(w.entrySchemaState(read),'absent');assert.equal(w.inspectEntryDeployment(read,{version:'current'}),'absent');db.exec(base);assert.equal(w.entrySchemaState(read),'legacy');assert.equal(w.inspectEntryDeployment(read,{expect:'fresh'}),'fresh');assert.throws(()=>w.inspectEntryDeployment(read,{expect:'ready',version:'current'}),/SCHEMA_MISMATCH/);
db.exec(`INSERT INTO app_entry_tournaments(tournament_id,name,event_date,venue) VALUES('cup','架空大会','2027-02-01','架空体育館'); INSERT INTO app_entry_categories(tournament_id,category_id,name,player_count,ranks_json) VALUES('cup','s','シングルス',1,'["1部","2部"]'),('cup','d','ダブルス',2,'[]'); INSERT INTO app_entry_applications(application_id,tournament_id,category_id,owner_member_id,status) VALUES('a1','cup','s','a','approved'); INSERT INTO app_entry_players(application_id,tournament_id,slot,member_id) VALUES('a1','cup',1,'a'); INSERT INTO app_entry_reward_receipts VALUES('cup','a','a1',1,'2027-02-01T15:00:00.000Z','2027-02-02T00:00:00.000Z','r1'); INSERT INTO app_smash_ticket_journal VALUES('SMASH-ENTRY:cup','a','tournament_entry','cup',5,'2027-02-02T00:00:00.000Z');`);
db.prepare('INSERT INTO app_entry_document_operations VALUES(?,?,?,?,?)').run('doc','admin','a'.repeat(64),'{}','2027-01-01T00:00:00.000Z');db.prepare('INSERT INTO app_entry_submission_copies VALUES(?,?,?,?,?,?,?,?,?)').run('cup',1,'doc',2027,'b'.repeat(64),'c'.repeat(64),'YQ==',1,1);
const previous=snap();const protectedTables=read("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").map(x=>x.name).filter(x=>!['app_entry_tournaments','app_entry_player_claims'].includes(x));const data=()=>JSON.stringify(protectedTables.map(t=>[t,read('SELECT * FROM '+t+' ORDER BY rowid')]));const before=data();const oldTournament=read('SELECT * FROM app_entry_tournaments');const oldClaims=read('SELECT * FROM app_entry_player_claims');
// Failure even in the final statement must roll back all four DDL steps.
assert.throws(()=>tx(()=>{db.exec(w.migrationSql());db.exec("SELECT json_extract('FORCED_ABORT','$.abort')")}),/malformed JSON/);assert.equal(snap(),previous);assert.equal(data(),before);assert.equal(w.entrySchemaState(read),'legacy');
// A partial schema is not accepted as either version.
assert.throws(()=>tx(()=>{db.exec(fs.readFileSync(w.migrationFiles[0],'utf8'));assert.throws(()=>w.entrySchemaState(read),/SCHEMA_MISMATCH/);throw Error('test rollback')}),/test rollback/);assert.equal(snap(),previous);
// Preflight must be inside the transaction; a drift introduced after an earlier
// read-only preflight cannot pass the actual first guard.
db.exec('CREATE INDEX app_entry_unexpected ON app_entry_tournaments(event_date)');
const drifted=snap();assert.throws(()=>tx(()=>runPlan(db)),/malformed JSON/);assert.equal(snap(),drifted);
db.exec('DROP INDEX app_entry_unexpected');assert.equal(snap(),previous);
// Even a last-minute changed definition or a bad reward is rolled back with
// the upgrade itself, before a single transaction may commit.
assert.throws(()=>tx(()=>runPlan(db,(i,d)=>{if(i===55)d.exec('DROP TRIGGER app_entry_reward_no_update')})),/malformed JSON/);
assert.equal(snap(),previous);assert.equal(data(),before);
assert.throws(()=>tx(()=>runPlan(db,(i,d)=>{if(i===47)d.exec("UPDATE app_smash_ticket_journal SET delta=6 WHERE kind='tournament_entry'")})),/malformed JSON/);
assert.equal(snap(),previous);assert.equal(data(),before);
let reply;tx(()=>{reply=runPlan(db);assert.deepEqual(verifyEntryUpgradeBatchResponse(plan,reply),{status:'batch_confirmed',statements:59,sha256:plan.sha256});});
// No response, a partial result, or missing guard evidence never authorizes
// activation or an automatic repeat. This verifies shape, not the actual D1.
for(const bad of [null,{success:false,result:reply.result},{...reply,result:reply.result.slice(0,-1)},{...reply,result:reply.result.map((r,i)=>i===55?{success:true,results:[{authorized:0}]}:r)},{...reply,result:reply.result.map((r,i)=>i===5?{success:true,results:[]}:r)}])assert.throws(()=>verifyEntryUpgradeBatchResponse(plan,bad),/RESULT_UNKNOWN/);
assert.equal(w.entrySchemaState(read),'current');assert.equal(w.inspectEntryDeployment(read,{expect:'ready',version:'current'}),'ready');assert.throws(()=>w.inspectEntryDeployment(read,{expect:'ready'}),/SCHEMA_MISMATCH/);assert.equal(data(),before);assert.deepEqual(read('SELECT * FROM app_entry_tournaments').map(({multiple_categories_allowed,association_deadline_at,eligibility_notice,guidance_url,...row})=>row),oldTournament.map(x=>({...x})));assert.deepEqual(read('SELECT * FROM app_entry_player_claims').map(({category_id,...row})=>row),oldClaims.map(x=>({...x})));assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
const current=snap();assert.throws(()=>tx(()=>runPlan(db)),/malformed JSON/);assert.equal(snap(),current);assert.equal(data(),before);
// New witness observes a lost claim without modifying business data.
assert.throws(()=>tx(()=>{db.exec("DELETE FROM app_entry_player_claims WHERE application_id='a1'");assert.throws(()=>w.inspectEntryDeployment(read,{expect:'ready',version:'current'}),/CLAIM_MISMATCH/);throw Error('test rollback')}),/test rollback/);
assert.throws(()=>tx(()=>{db.exec("UPDATE app_smash_ticket_journal SET delta=6 WHERE kind='tournament_entry'");assert.throws(()=>w.inspectEntryDeployment(read,{expect:'ready',version:'current'}),/REWARD_MISMATCH/);throw Error('test rollback')}),/test rollback/);
assert.throws(()=>tx(()=>{db.exec("INSERT INTO app_entry_schedule_overrides(tournament_id,category_id,rank_key,event_date) VALUES('cup','s','2部','2027-02-02'); UPDATE app_entry_categories SET ranks_json='[\"1部\"]' WHERE category_id='s'");assert.throws(()=>w.inspectEntryDeployment(read,{expect:'ready',version:'current'}),/SCHEDULE_MISMATCH/);throw Error('test rollback')}),/test rollback/);
assert.throws(()=>tx(()=>{db.exec('DROP TRIGGER app_entry_reward_no_update');assert.throws(()=>w.entrySchemaState(read),/SCHEMA_MISMATCH/);throw Error('test rollback')}),/test rollback/);
assert.equal(w.inspectEntryDeployment(read,{expect:'ready',version:'current'}),'ready');assert.equal(data(),before);db.close();
console.log('PASS complete upgrade: exact legacy/current/partial definitions, actual 59-statement batch, transactional schema and integrity guards, late rollback, no reapply, legacy data and journals/copies preserved, malformed/partial response refusal');
