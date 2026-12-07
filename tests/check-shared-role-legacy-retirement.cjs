'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const {buildPlan}=require('../scripts/app-native-production-schema.cjs');
const tables=['app_developer_accounts','app_developer_switches','app_developer_pin_state','app_developer_pin_events','app_developer_master_credentials','app_smash_formal_developer_admin'];
const ddl=n=>fs.readFileSync(path.join(__dirname,'../d1-staging/app-native',n),'utf8');
function fixture(){
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
 for(const x of buildPlan().batch)db.prepare(x.sql).all(...x.params);
 const member=(c,admin)=>db.prepare('INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES(?,?,?,?,?,?)').run('M-'+c,'架空','U'+c.repeat(32),1,admin,'カクウ');
 member('a',1);
 const at='2026-12-06T00:00:00.000Z';
 db.prepare("INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready','M-a',1,'ADMIN-TEST',?)").run(at);
 db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('ADMIN-TEST','setup.admin','M-a',?,'app','{}')").run(at);
 db.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES('OPEN-TEST','2026-12-05','初期残高',0,0,0,'opening','confirmed',1,'M-a')").run();
 db.prepare("UPDATE app_setup_state SET state='ready',opening_row_id='OPEN-TEST',generation=2,operation_id='OPEN-OP',updated_at=? WHERE singleton_key='app'").run(at);
 db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('OPEN-OP','setup.opening','M-a',?,'OPEN-TEST','{}')").run(at);
 member('b',0);member('c',1);member('d',0);member('e',0);
 const account=db.prepare('INSERT INTO app_developer_accounts(member_id,phrase_hash,elevated,role_version) VALUES(?,?,?,?)');
 account.run('M-a','a'.repeat(64),1,3);account.run('M-b','b'.repeat(64),0,2);account.run('M-c',null,0,0);
 db.prepare('INSERT INTO app_developer_pin_state(member_id,pin_version,revision,duty_override) VALUES(?,1,1,?)').run('M-a',0);
 db.prepare('INSERT INTO app_developer_pin_state(member_id,pin_version,revision,duty_override) VALUES(?,1,1,?)').run('M-b',1);
 db.prepare('INSERT INTO app_developer_master_credentials VALUES(?,?,?,?,?)').run('M-a','c'.repeat(64),1,'A'.repeat(16),'B'.repeat(32));
 db.prepare('INSERT INTO app_smash_formal_developer_admin VALUES(?)').run('M-a');
 const now=db.prepare('SELECT unixepoch() AS t').get().t;
 db.prepare("INSERT INTO app_developer_switches(request_event,member_id,token_hash,from_role,to_role,expected_version,created_at,expires_at) VALUES(?,'M-b',?,'duty','member',2,?,?)").run('d'.repeat(64),'e'.repeat(64),now-200,now-20);
 db.prepare('UPDATE app_developer_pin_state SET pending_event=? WHERE member_id=?').run('d'.repeat(64),'M-b');
 db.prepare("INSERT INTO app_developer_pin_events VALUES(?,'M-b','start',?)").run('f'.repeat(64),now-200);
 for(const f of ['shared-role-state-candidate.sql','shared-role-config-candidate.sql','shared-role-last-admin-candidate.sql','shared-role-legacy-retirement-candidate.sql'])db.exec(ddl(f));
 return db;
}
const snapshot=db=>JSON.stringify([...tables,'members','operation_audit','ledger_rows'].map(n=>db.prepare('SELECT * FROM '+n+' ORDER BY rowid').all()));
const prepare=db=>db.exec("INSERT INTO app_shared_role_legacy_retirement SELECT 'legacy-retirement',unixepoch(),COUNT(*) FROM app_developer_accounts");
const n=(db,t)=>db.prepare('SELECT COUNT(*) AS n FROM '+t).get().n;
function blocked(change){
 const db=fixture();try{change(db);const before=snapshot(db);assert.throws(()=>prepare(db),/SHARED_LEGACY_PREPARATION_BLOCKED/);assert.equal(n(db,'app_shared_role_legacy_retirement'),0);assert.equal(n(db,'app_shared_role_state'),0);assert.equal(snapshot(db),before);}finally{db.close()}
}
blocked(db=>db.prepare("UPDATE app_developer_pin_state SET failures=2 WHERE member_id='M-b'").run());
blocked(db=>db.prepare("UPDATE app_developer_pin_state SET failures=5,locked_until=unixepoch()+60,pending_event=NULL WHERE member_id='M-b'").run());
blocked(db=>db.prepare("INSERT INTO app_developer_switches(request_event,member_id,token_hash,from_role,to_role,expected_version,created_at,expires_at) VALUES(?,'M-b',?,'duty','member',2,unixepoch(),unixepoch()+180)").run('1'.repeat(64),'2'.repeat(64)));
blocked(db=>db.prepare("INSERT INTO app_smash_formal_developer_admin VALUES('M-d')").run());
blocked(db=>db.prepare("UPDATE app_developer_pin_state SET pin_version=2 WHERE member_id='M-a'").run());
const db=fixture();try{
 const before=snapshot(db);
 db.exec('BEGIN');prepare(db);assert.equal(n(db,'app_shared_role_state'),3);db.exec('ROLLBACK');assert.equal(n(db,'app_shared_role_legacy_retirement'),0);assert.equal(n(db,'app_shared_role_state'),0);assert.equal(snapshot(db),before);
 prepare(db);assert.equal(snapshot(db),before);assert.equal(n(db,'app_shared_role_legacy_retirement'),1);
 const state=db.prepare('SELECT member_id,role_version,elevated,duty_override,formal_admin FROM app_shared_role_state ORDER BY member_id').all().map(r=>({...r}));
 assert.deepEqual(state,[{member_id:'M-a',role_version:4,elevated:1,duty_override:null,formal_admin:1},{member_id:'M-b',role_version:3,elevated:0,duty_override:1,formal_admin:0},{member_id:'M-c',role_version:1,elevated:0,duty_override:null,formal_admin:0}]);
 // Real legacy table data must remain byte-for-byte equal, including the
 // old expired request, immutable master and formal designation.
 for(const table of tables){
  assert.throws(()=>db.exec('UPDATE '+table+' SET member_id=member_id'),/SHARED_LEGACY_RETIRED|DEVELOPER_MASTER_IMMUTABLE/);
  assert.throws(()=>db.exec('DELETE FROM '+table),/SHARED_LEGACY_RETIRED|DEVELOPER_MASTER_IMMUTABLE/);
 }
 assert.throws(()=>db.prepare("INSERT INTO app_developer_accounts(member_id,phrase_hash,elevated,role_version) VALUES('M-d',NULL,0,0)").run(),/SHARED_LEGACY_RETIRED/);
 assert.throws(()=>db.prepare("INSERT INTO app_developer_pin_events VALUES(?,'M-a','start',unixepoch())").run('3'.repeat(64)),/SHARED_LEGACY_RETIRED/);
 assert.throws(()=>db.prepare("UPDATE app_developer_switches SET state='processing',confirmation_event=? WHERE member_id='M-b'").run('4'.repeat(64)),/SHARED_LEGACY_RETIRED|DEVELOPER_PIN_SWITCH_PROTECTED/);
 assert.throws(()=>db.exec("UPDATE members SET is_admin=0 WHERE member_id='M-a'"),/DEVELOPER_ROLE_PROTECTED|SHARED_ROLE_STATE_INCONSISTENT/);
 assert.throws(()=>db.exec("DELETE FROM members WHERE member_id='M-b'"),/DEVELOPER_IDENTITY_PROTECTED|MEMBER_DELETE_GUARD/);
 assert.throws(()=>db.exec('DELETE FROM app_shared_role_legacy_retirement'),/IMMUTABLE/);
 assert.throws(()=>prepare(db),/SHARED_LEGACY_PREPARATION_BLOCKED|UNIQUE/);
 assert.equal(snapshot(db),before);
 assert.equal(n(db,'app_shared_role_config'),0);
 assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
 console.log('GEN152 offline legacy preparation: atomic projection/rollback, legacy rows unchanged, stale writes blocked, lock/pending/conflict refusal, no activation PASS');
}finally{db.close()}

(async()=>{
 const db=fixture(),now=Math.floor(Date.now()/1000),scope='fictional-stage',key='c'.repeat(64),pepper='b'.repeat(64),pin='01020304',master='fictional-new-master';
 const old=global.fetch;global.fetch=async()=>{throw Error('OFFLINE_NETWORK_FORBIDDEN')};
 try{
  const {createSharedRoleServiceCandidate}=await import('../d1-staging/app-native/shared-role-service-candidate.mjs'),{createCredential,verifyCredential}=await import('../d1-staging/app-native/shared-role-credential-candidate.mjs'),role=await import('../d1-staging/app-native/effective-role.mjs'),authority=await import('../d1-staging/app-native/developer-authority.mjs');
  const legacyBefore=JSON.stringify(tables.map(n=>db.prepare('SELECT * FROM '+n+' ORDER BY rowid').all()));
  const adapter={prepare(sql){const make=args=>({sql,args,bind:(...a)=>make(a),first:async()=>db.prepare(sql).get(...args)??null,all:async()=>({success:true,results:db.prepare(sql).all(...args)})});return make([])},async batch(ss){db.exec('BEGIN');try{const out=ss.map(({sql,args})=>{const st=db.prepare(sql);return {success:true,results:st.columns().length?st.all(...args):(st.run(...args),[])}});db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');console.error('fictional batch failure:',e.message);throw e}}};
  const sharedDb={...adapter,sharedAuthorityEnabled:true},seen=new Set();
  const verifier={async derive(v){const {actor,nonce,expiresAt,...args}=v;if(seen.has(nonce))return {state:'duplicate'};seen.add(nonce);return {state:'derived',record:await createCredential({...args,scope,pepper})}},async verify(v){const {actor,nonce,expiresAt,...args}=v;if(seen.has(nonce))return {state:'duplicate'};seen.add(nonce);return await verifyCredential({...args,scope,pepper})?{state:'verified',version:v.version}:{state:'rejected'}}};
  const aes=await crypto.subtle.importKey('raw',Buffer.from('de'.repeat(32),'hex'),'AES-GCM',false,['encrypt','decrypt']),enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
  const seal=async(v,aad)=>{const iv=crypto.getRandomValues(new Uint8Array(12));return {iv:Buffer.from(iv).toString('base64url'),ciphertext:Buffer.from(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(aad)},aes,enc.encode(v))).toString('base64url')}};
  const unseal=async(iv,c,aad)=>dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:Buffer.from(iv,'base64url'),additionalData:enc.encode(aad)},aes,Buffer.from(c,'base64url')));
  const session=c=>{const s={source:'liff',memberBinding:'M-'+c,sub:'U'+c.repeat(32),sh:c.repeat(64),bh:('1'+c).repeat(32)},ch='2'+s.sh.slice(1),access='3'+s.sh.slice(1);db.prepare('INSERT INTO app_auth_browsers(browser_hash,expires_at) VALUES(?,?)').run(s.bh,now+3600);db.prepare('INSERT INTO app_liff_challenges(challenge_hash,browser_hash,expires_at,claimed_at,completed_at) VALUES(?,?,?,?,?)').run(ch,s.bh,now+300,now-2,now-1);db.prepare('INSERT INTO app_liff_sessions(session_hash,challenge_hash,browser_hash,access_hash,subject_ciphertext,csrf_hash,expires_at,member_binding) VALUES(?,?,?,?,?,?,?,?)').run(s.sh,ch,s.bh,access,'fictional-cipher','f'.repeat(64),now+3600,s.memberBinding);return s};
  const owner=session('a'),duty=session('b'),reserve=session('c'),ordinary=session('d');
  // Force a fractional-second request clock; the database uses unixepoch().
  const svc=s=>createSharedRoleServiceCandidate({db:adapter,session:s,clock:()=>Math.floor(Date.now()/1000)*1000+999,key,scope,verifier,seal,unseal,notificationEnabled:false});
  const setup={pin,confirm:pin,master},deny=(p,code)=>assert.rejects(p,e=>e.code===code);
  await deny(svc(owner).status(),'forbidden');prepare(db);
  assert.deepEqual(await svc(owner).status(),{configured:false,role:'developer',setupAvailable:true,proofExpiresAt:now+300,pinChangeState:'idle'});
  await deny(svc(reserve).setup(setup),'forbidden');
  assert.equal(await authority.developerAuthorized(sharedDb,owner.sub,owner.memberBinding),false);
  assert.deepEqual(await svc(owner).setup(setup),{configured:true});
  await deny(svc(owner).setup(setup),'forbidden');
  const sqlBool=(predicate,s)=>db.prepare('SELECT '+predicate+' AS ok FROM members m WHERE m.member_id=?').get(s.memberBinding).ok===1;
  const sw=async(s,to,secret=pin)=>svc(s).confirm({...await svc(s).begin({to}),secret});
  assert.equal(await authority.developerAuthorized(sharedDb,owner.sub,owner.memberBinding),true);
  assert.equal((await svc(duty).status()).role,'duty');
  assert.equal(sqlBool(role.formalAdminSqlForDb(sharedDb),owner),true);
  assert.equal(sqlBool(role.formalAdminSqlForDb(sharedDb),reserve),false);
  assert.equal(sqlBool(role.managedUrOwnerSqlForDb(sharedDb),reserve),true);
  assert.equal(sqlBool(role.protectedRoleSqlForDb(sharedDb),duty),true);
  assert.deepEqual(await sw(owner,'member'),{changed:true,role:'member'});
  assert.equal(await authority.developerAuthorized(sharedDb,owner.sub,owner.memberBinding),false);
  assert.equal(sqlBool(role.formalAdminSqlForDb(sharedDb),owner),true);
  await deny(sw(reserve,'member'),'last_admin');
  assert.deepEqual(await sw(reserve,'member',master),{changed:true,role:'member'});
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM members WHERE active=1 AND is_admin=1').get().n,0);
  assert.deepEqual(await sw(reserve,'admin',master),{changed:true,role:'admin'});
  assert.deepEqual(await sw(owner,'developer'),{changed:true,role:'developer'});
  assert.deepEqual(await sw(duty,'member'),{changed:true,role:'member'});
  assert.deepEqual(await sw(ordinary,'developer'),{changed:true,role:'developer'});
  assert.equal(sqlBool(role.formalAdminSqlForDb(sharedDb),ordinary),false);
  assert.equal(sqlBool(role.managedUrOwnerSqlForDb(sharedDb),ordinary),false);
  assert.equal(sqlBool(role.protectedRoleSqlForDb(sharedDb),duty),true);
  assert.throws(()=>db.prepare("UPDATE members SET is_admin=1 WHERE member_id='M-b'").run(),/DEVELOPER_ROLE_PROTECTED/);
  assert.equal(n(db,'app_shared_role_legacy_witness'),0);assert.equal(n(db,'app_shared_role_demotion_witness'),0);
  assert.equal(JSON.stringify(tables.map(n=>db.prepare('SELECT * FROM '+n+' ORDER BY rowid').all())),legacyBefore);
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
  console.log('GEN153 offline migrated shared service: retained legacy credentials, bootstrap-only setup, protected self-switch, final-admin master recovery, formal/managed separation, witness consumption PASS');
 }finally{global.fetch=old;db.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
