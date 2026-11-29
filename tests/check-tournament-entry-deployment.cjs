'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const w=require('../scripts/tournament-entry-deployment-witness.cjs');
const schema=fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/tournament-entry-schema-candidate.sql'),'utf8');
const base=`PRAGMA foreign_keys=ON; CREATE TABLE members(member_id TEXT PRIMARY KEY,line_user_id TEXT,active INTEGER,is_admin INTEGER); INSERT INTO members VALUES('fictional','U00000000000000000000000000000000',1,1); CREATE TABLE app_smash_ticket_journal(operation_id TEXT,member_id TEXT,kind TEXT,source_id TEXT,delta INTEGER,at_raw TEXT,PRIMARY KEY(operation_id,member_id,kind)); INSERT INTO app_smash_ticket_journal VALUES('old','fictional','tournament','old-event',2,'2026-11-01T00:00:00.000Z');`;
const db=new DatabaseSync(':memory:');db.exec(base);
const read=s=>{assert.match(s,/^SELECT /);assert(!s.includes(';'));return db.prepare(s).all();};
const before=JSON.stringify(read("SELECT * FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name"));
assert.equal(w.inspectEntryDeployment(read),'absent');
db.exec("CREATE TABLE app_entry_partial(id TEXT)");assert.throws(()=>w.inspectEntryDeployment(read),/SCHEMA_MISMATCH/);db.exec('DROP TABLE app_entry_partial');
db.exec("INSERT INTO app_smash_ticket_journal VALUES('forged','fictional','tournament_entry','cup',5,'2026-11-01T00:00:00.000Z')");assert.throws(()=>w.inspectEntryDeployment(read),/ORPHAN_REWARD/);db.exec("DELETE FROM app_smash_ticket_journal WHERE operation_id='forged'");
db.exec(schema);assert.equal(w.inspectEntryDeployment(read,{expect:'fresh'}),'fresh');assert.throws(()=>w.inspectEntryDeployment(read),/ALREADY_PRESENT/);
assert.equal(JSON.stringify(read("SELECT * FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name NOT GLOB 'app_entry_*' ORDER BY name")),before);assert.equal(read('SELECT SUM(delta) AS n FROM app_smash_ticket_journal')[0].n,2);
assert.throws(()=>db.exec(schema));assert.equal(w.inspectEntryDeployment(read,{expect:'fresh'}),'fresh');
db.exec("INSERT INTO app_entry_tournaments(tournament_id,name,event_date,venue) VALUES('cup','架空大会','2026-11-01','架空体育館'); INSERT INTO app_entry_categories(tournament_id,category_id,name,player_count) VALUES('cup','cat','架空種目',1); INSERT INTO app_entry_applications(application_id,tournament_id,category_id,owner_member_id,status) VALUES('app','cup','cat','fictional','approved'); INSERT INTO app_entry_players(application_id,tournament_id,slot,member_id) VALUES('app','cup',1,'fictional')");
assert.throws(()=>w.inspectEntryDeployment(read,{expect:'fresh'}),/NOT_FRESH/);assert.equal(w.inspectEntryDeployment(read,{expect:'ready'}),'ready');
db.exec("DELETE FROM app_entry_player_claims WHERE application_id='app'");assert.throws(()=>w.inspectEntryDeployment(read,{expect:'ready'}),/CLAIM_MISMATCH/);db.exec("INSERT INTO app_entry_player_claims VALUES('cup','fictional','app')");
db.exec("INSERT INTO app_entry_reward_receipts VALUES('cup','fictional','app',1,'2026-11-01T15:00:00.000Z','2026-11-01T15:00:00.000Z','run')");assert.throws(()=>w.inspectEntryDeployment(read,{expect:'ready'}),/REWARD_MISMATCH/);
db.exec("INSERT INTO app_smash_ticket_journal VALUES('SMASH-ENTRY:cup','fictional','tournament_entry','cup',5,'2026-11-01T15:00:00.000Z')");assert.equal(w.inspectEntryDeployment(read,{expect:'ready'}),'ready');
db.exec("UPDATE app_entry_applications SET status='rejected' WHERE application_id='app'");assert.equal(w.inspectEntryDeployment(read,{expect:'ready'}),'ready');
db.exec("UPDATE app_smash_ticket_journal SET delta=6 WHERE kind='tournament_entry'");assert.throws(()=>w.inspectEntryDeployment(read,{expect:'ready'}),/REWARD_MISMATCH/);db.exec("UPDATE app_smash_ticket_journal SET delta=5 WHERE kind='tournament_entry'");
db.exec('DROP TRIGGER app_entry_reward_no_update');assert.throws(()=>w.inspectEntryDeployment(read,{expect:'ready'}),/SCHEMA_MISMATCH/);
console.log('PASS tournament entry deployment preflight: absent/fresh/ready, partial schema, exact definitions, existing rows/objects, no reapply, claims, reward receipts and retained credits');
// Also use the existing project's actual schema assembly and duty-ticket SQL,
// rather than only minimal fixtures. No existing rows are changed by entry DDL.
const full=new DatabaseSync(':memory:');
try{
 full.exec('PRAGMA foreign_keys=ON');
 full.exec(require('../scripts/app-native-business-stage.cjs').schemaText());
 full.exec(fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/my-smash-candidate.sql'),'utf8'));
 const readFull=s=>full.prepare(s).all();
 const prior=JSON.stringify(readFull("SELECT * FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name"));
 const tables=readFull("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").map(r=>r.name);
 const snapshot=()=>JSON.stringify(tables.map(t=>[t,readFull('SELECT * FROM '+t)]));
 const data=snapshot();
 assert.equal(w.inspectEntryDeployment(readFull),'absent');full.exec(schema);
 assert.equal(w.inspectEntryDeployment(readFull,{expect:'fresh'}),'fresh');
 assert.equal(snapshot(),data);assert.equal(JSON.stringify(readFull("SELECT * FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name NOT GLOB 'app_entry_*' ORDER BY name")),prior);
 console.log('PASS actual existing schema assembly + existing tournament duty journal: additive only, existing definitions and data unchanged');
}finally{full.close();}
