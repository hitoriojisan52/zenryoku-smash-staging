'use strict';
const assert=require('node:assert/strict');
const {createHmac,createCipheriv}=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const {buildPlan}=require('../scripts/app-native-production-schema.cjs');
const {proofRead,reservationBatch,verifyDelta}=require('../scripts/app-native-production-developer-reservation.cjs');
const {initialDeveloperPlan}=require('../scripts/app-native-production-target.cjs');
const {createHash}=require('node:crypto');
const subject='U'+'a'.repeat(32),id='M-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',seed='s'.repeat(43);
const sh='a'.repeat(64),bh='b'.repeat(64),ch='c'.repeat(64);
const at=Math.floor(Date.now()/1000);
function seal(value){
 const key=createHmac('sha256',seed).update('zs-app-production-auth-encryption-v1').digest();
 const iv=Buffer.alloc(12,7),cipher=createCipheriv('aes-256-gcm',key,iv);
 cipher.setAAD(Buffer.from('session:'+sh+':'+bh));
 return iv.toString('base64url')+'.'+Buffer.concat([cipher.update(value,'utf8'),cipher.final(),cipher.getAuthTag()]).toString('base64url');
}
function fixture(){
 const db=new DatabaseSync(':memory:');
 for(const x of buildPlan().batch)db.prepare(x.sql).all(...x.params);
 db.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES(?,?,?,1,1,?)").run(id,'架空',subject,'カクウ');
 db.prepare("INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready',?,1,?,?)").run(id,'ADMIN-TEST','2026-12-05T10:00:00Z');
 db.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES('OPEN-TEST','2026-12-05','初期残高',0,0,0,'opening','confirmed',1,?)").run(id);
 db.prepare("UPDATE app_setup_state SET state='ready',opening_row_id='OPEN-TEST',generation=2,operation_id='OPEN-OP',updated_at='2026-12-05T10:01:00Z' WHERE singleton_key='app'").run();
 db.prepare('INSERT INTO app_auth_browsers(browser_hash,expires_at) VALUES(?,?)').run(bh,at+900);
 db.prepare('INSERT INTO app_liff_challenges(challenge_hash,browser_hash,expires_at,claimed_at,completed_at) VALUES(?,?,?,?,?)').run(ch,bh,at+900,at-2,at-1);
 db.prepare('INSERT INTO app_liff_sessions(session_hash,challenge_hash,browser_hash,access_hash,subject_ciphertext,csrf_hash,expires_at,member_binding) VALUES(?,?,?,?,?,?,?,?)').run(sh,ch,bh,'d'.repeat(64),seal(subject),'e'.repeat(64),at+900,id);
 return db;
}
function getProof(db){const s=proofRead(subject);return db.prepare(s.sql).all(...s.params)}
function tx(db,batch){db.exec('BEGIN IMMEDIATE');try{for(const x of batch)db.prepare(x.sql).all(...x.params);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}
function empty(db){assert.equal(db.prepare('SELECT COUNT(*) AS n FROM app_developer_accounts').get().n,0);assert.equal(db.prepare("SELECT COUNT(*) AS n FROM operation_audit WHERE operation_id='DEV-INITIAL-RESERVE-V1'").get().n,0)}
function run(fn){const db=fixture();try{fn(db)}finally{db.close()}}
function make(db){const proof=getProof(db);assert.equal(proof.length,1);return reservationBatch({subject,seed,proof:proof[0],now:at})}
run(db=>{
 const before=db.prepare('SELECT * FROM members').all(),p=make(db);
 const orig=initialDeveloperPlan({subject,ownerHash:createHash('sha256').update(subject).digest('hex'),memberId:id,sessionHash:sh,browserHash:bh,now:at});
 assert.deepEqual(p.batch.slice(1,3),orig);
 tx(db,p.batch);
 assert.deepEqual(db.prepare('SELECT * FROM members').all(),before);
 const d=db.prepare('SELECT phrase_hash,elevated,role_version FROM app_developer_accounts').get();
 assert.equal(d.phrase_hash,null);assert.equal(d.elevated,0);assert.equal(d.role_version,0);
 assert.equal(db.prepare(p.readback.sql).get(...p.readback.params).authorized,1);
 const audit=JSON.parse(db.prepare("SELECT result_json FROM operation_audit WHERE operation_id='DEV-INITIAL-RESERVE-V1'").get().result_json);
 assert.equal(audit.requestHash,createHmac('sha256',createHmac('sha256',seed).update('zs-app-production-audit-v1').digest('hex')).update(JSON.stringify(['developer.enroll','initial-reserve',id])).digest('hex'));
 assert.throws(()=>tx(db,p.batch));assert.equal(db.prepare('SELECT COUNT(*) AS n FROM app_developer_accounts').get().n,1);
});
for(const sql of [
 "UPDATE app_liff_sessions SET revoked_at=unixepoch('now')",
 "UPDATE app_auth_browsers SET revoked_at=unixepoch('now')",
 "UPDATE app_liff_sessions SET expires_at=unixepoch('now')-1",
 "UPDATE app_liff_challenges SET claimed_at=unixepoch('now')-400,completed_at=unixepoch('now')-399",
 "UPDATE app_liff_sessions SET subject_ciphertext='changed'",
 "CREATE TRIGGER fictional_audit_failure BEFORE INSERT ON operation_audit WHEN NEW.operation_id='DEV-INITIAL-RESERVE-V1' BEGIN SELECT RAISE(ABORT,'fictional'); END"
])run(db=>{const p=make(db);db.exec(sql);assert.throws(()=>tx(db,p.batch));empty(db)});
run(db=>{const proof=getProof(db)[0];assert.throws(()=>reservationBatch({subject:'U'+'b'.repeat(32),seed,proof,now:at}));assert.throws(()=>reservationBatch({subject,seed:'t'.repeat(43),proof,now:at}));assert.throws(()=>reservationBatch({subject,seed,proof,now:at+301}));empty(db)});
const before=new Map(Array.from({length:59},(_,i)=>['fixture'+i,[[i]]]).concat([['app_developer_accounts',[]],['operation_audit',[[1]]]]));
const after=new Map(before);after.set('app_developer_accounts',[[2]]);after.set('operation_audit',[[1],[3]]);
assert.equal(verifyDelta(before,after),true);
const changed=new Map(after);changed.set('fixture0',[[999]]);assert.throws(()=>verifyDelta(before,changed));
console.log('Initial developer reservation only: actual schema SQLite, encrypted fresh identity, existing SQL, audit and rollback, no unrelated writes: PASS');
