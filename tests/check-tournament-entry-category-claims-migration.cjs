// Offline regression against the original tournament entry schema, not a live DB.
const assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite'),fs=require('node:fs'),path=require('node:path');
const base=path.join(__dirname,'../d1-staging/app-native');
const schema=fs.readFileSync(path.join(base,'tournament-entry-schema-candidate.sql'),'utf8');
const migration=fs.readFileSync(path.join(base,'tournament-entry-category-claims-migration-candidate.sql'),'utf8');
const transaction=(db,fn)=>{db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}};
function setup(){const db=new DatabaseSync(':memory:');db.exec(`PRAGMA foreign_keys=ON; CREATE TABLE members(member_id TEXT PRIMARY KEY,line_user_id TEXT UNIQUE,active INTEGER,is_admin INTEGER,display_name TEXT,name_kana TEXT); CREATE TABLE app_setup_state(singleton_key TEXT,state TEXT,generation INTEGER); INSERT INTO app_setup_state VALUES('app','ready',2);`);db.exec(schema);db.exec(`INSERT INTO app_entry_tournaments(tournament_id,name,event_date,venue) VALUES('cup','架空大会','2027-02-01','架空体育館'); INSERT INTO app_entry_categories(tournament_id,category_id,name,player_count) VALUES('cup','s','男子シングルス',1),('cup','d','男子ダブルス',2);`);return db;}
function application(db,id,category,member,status='pending'){
 db.prepare('INSERT INTO app_entry_applications(application_id,tournament_id,category_id,owner_member_id,status) VALUES(?,\'cup\',?,?,?)').run(id,category,member,status);
 db.prepare('INSERT INTO app_entry_players(application_id,tournament_id,slot,member_id) VALUES(?,\'cup\',1,?)').run(id,member);
}
const claims=db=>db.prepare('SELECT * FROM app_entry_player_claims ORDER BY tournament_id,member_id,application_id').all();
const preserved=db=>['app_entry_categories','app_entry_applications','app_entry_players','app_entry_operations','app_entry_rank_operations','app_entry_submission_copies','app_entry_reward_receipts'].map(table=>[table,db.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all()]);
const db=setup();transaction(db,()=>{application(db,'first','s','player','approved');application(db,'historical','d','player','withdrawn');application(db,'second','d','partner');});
const before=preserved(db),old=claims(db);transaction(db,()=>db.exec(migration));assert.deepEqual(preserved(db),before);assert.deepEqual(claims(db).map(({category_id,...r})=>r),old.map(r=>({...r})));assert.equal(db.prepare('SELECT multiple_categories_allowed FROM app_entry_tournaments').get().multiple_categories_allowed,0);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
assert.throws(()=>transaction(db,()=>application(db,'forbidden','d','player')),/ENTRY_MULTIPLE_CATEGORIES_FORBIDDEN/);assert.equal(db.prepare("SELECT COUNT(*) AS n FROM app_entry_applications WHERE application_id='forbidden'").get().n,0);
assert.throws(()=>transaction(db,()=>application(db,'duplicate','s','player')),/ENTRY_MULTIPLE_CATEGORIES_FORBIDDEN/);
db.exec("UPDATE app_entry_tournaments SET multiple_categories_allowed=1 WHERE tournament_id='cup'");transaction(db,()=>application(db,'third','d','player'));assert.equal(claims(db).filter(r=>r.member_id==='player').length,2);
assert.throws(()=>transaction(db,()=>application(db,'duplicate2','s','player')),/UNIQUE constraint failed/);assert.throws(()=>db.exec("UPDATE app_entry_tournaments SET multiple_categories_allowed=0 WHERE tournament_id='cup'"),/ENTRY_MULTIPLE_CATEGORIES_EXIST/);
assert.throws(()=>transaction(db,()=>{db.exec("DELETE FROM app_entry_players WHERE application_id='third'; UPDATE app_entry_applications SET category_id='s' WHERE application_id='third'; INSERT INTO app_entry_players(application_id,tournament_id,slot,member_id) VALUES('third','cup',1,'player');");}),/UNIQUE constraint failed/);assert.equal(db.prepare("SELECT category_id FROM app_entry_applications WHERE application_id='third'").get().category_id,'d');
db.exec("UPDATE app_entry_applications SET status='withdrawn' WHERE application_id='third'");assert.equal(claims(db).filter(r=>r.member_id==='player').length,1);db.exec("UPDATE app_entry_tournaments SET multiple_categories_allowed=0 WHERE tournament_id='cup'");
assert.throws(()=>db.exec("UPDATE app_entry_applications SET category_id='d' WHERE application_id='first'"),/ENTRY_CLAIM_REPLACE_REQUIRED/);
transaction(db,()=>{db.exec("DELETE FROM app_entry_players WHERE application_id='first'; UPDATE app_entry_applications SET category_id='d' WHERE application_id='first'; INSERT INTO app_entry_players(application_id,tournament_id,slot,member_id) VALUES('first','cup',1,'player');")});assert.equal(claims(db).find(r=>r.member_id==='player').category_id,'d');assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
const invalid=setup();application(invalid,'bad','s','player');invalid.exec('DELETE FROM app_entry_player_claims');assert.throws(()=>transaction(invalid,()=>invalid.exec(migration)),/malformed JSON/);assert(!invalid.prepare('PRAGMA table_info(app_entry_tournaments)').all().some(r=>r.name==='multiple_categories_allowed'));assert.equal(invalid.prepare("SELECT COUNT(*) AS n FROM app_entry_players WHERE application_id='bad'").get().n,1);
assert.throws(()=>transaction(db,()=>db.exec(migration)),/duplicate column|malformed JSON/);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
console.log('PASS category claims candidate: original data preserved, exact copy, stale index refusal, per-event rules, same category uniqueness, atomic move/rollback, withdrawal release and safe restriction');
// Schedule migration is additive after v2 claims, including old evidence.
db.exec("INSERT INTO app_entry_reward_receipts VALUES('cup','player','first',1,'2027-02-01T15:00:00.000Z','2027-02-02T00:00:00.000Z','old-run')");
db.prepare('INSERT INTO app_entry_document_operations VALUES(?,?,?,?,?)').run('old-document','admin','a'.repeat(64),'{}','2027-01-01T00:00:00.000Z');
db.prepare('INSERT INTO app_entry_submission_copies VALUES(?,?,?,?,?,?,?,?,?)').run('cup',1,'old-document',2027,'b'.repeat(64),'c'.repeat(64),'YQ==',1,1);
const oldEvidence=preserved(db),oldClaims=claims(db),oldTournament=db.prepare('SELECT * FROM app_entry_tournaments').get();
const scheduleMigration=fs.readFileSync(path.join(base,'tournament-entry-schedules-migration-candidate.sql'),'utf8');transaction(db,()=>db.exec(scheduleMigration));
assert.deepEqual(preserved(db),oldEvidence);assert.deepEqual(claims(db),oldClaims);const {association_deadline_at,...unchanged}=db.prepare('SELECT * FROM app_entry_tournaments').get();assert.equal(association_deadline_at,null);assert.deepEqual(unchanged,{...oldTournament});
assert.equal(db.prepare('SELECT COUNT(*) n FROM app_entry_application_schedule WHERE event_date=? AND venue=?').get('2027-02-01','架空体育館').n,4);
assert.equal(db.prepare('SELECT COUNT(*) n FROM app_entry_schedule_overrides').get().n,0);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
assert.throws(()=>transaction(db,()=>db.exec(scheduleMigration)),/duplicate column/);assert.deepEqual(preserved(db),oldEvidence);
console.log('PASS schedule migration: original applications, claims, reward receipt and submission copy preserved; legacy date/venue projection; duplicate migration refused');

// Add document provenance/marks only after schedule migration. Old stored bytes
// are intentionally not guessed or marked as submitted.
const documentMigration=fs.readFileSync(path.join(base,'tournament-entry-document-migration-candidate.sql'),'utf8');const priorDocs=db.prepare('SELECT * FROM app_entry_document_operations ORDER BY operation_id').all();transaction(db,()=>db.exec(documentMigration));
assert.deepEqual(preserved(db),oldEvidence);assert.deepEqual(db.prepare('SELECT * FROM app_entry_document_operations ORDER BY operation_id').all(),priorDocs);
for(const table of ['app_entry_originals','app_entry_copy_originals','app_entry_submission_marks'])assert.equal(db.prepare('SELECT COUNT(*) n FROM '+table).get().n,0);
assert.throws(()=>transaction(db,()=>db.exec(documentMigration)),/already exists/);assert.deepEqual(preserved(db),oldEvidence);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
console.log('PASS document migration: existing copies, receipts and all prior evidence preserved; no inferred submission state; duplicate migration refused');

const gn=fs.readFileSync(path.join(base,'tournament-entry-guidance-notice-migration-candidate.sql'),'utf8'),oldGn=db.prepare('SELECT * FROM app_entry_tournaments').get();transaction(db,()=>db.exec(gn));const {eligibility_notice,guidance_url,...oldGnAfter}=db.prepare('SELECT * FROM app_entry_tournaments').get();assert.equal(eligibility_notice,'');assert.equal(guidance_url,null);assert.deepEqual(oldGnAfter,{...oldGn});assert.deepEqual(preserved(db),oldEvidence);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);assert.throws(()=>transaction(db,()=>db.exec(gn)),/duplicate column/);assert.deepEqual(preserved(db),oldEvidence);console.log('PASS guidance and notice migration: empty defaults, old evidence, duplicate refusal');
