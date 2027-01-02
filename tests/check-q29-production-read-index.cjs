'use strict';
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const candidate=require('../scripts/q29-read-index-catalog.cjs'),c=require('../scripts/production-t01-catalog.cjs');
const p=candidate.productionCatalogPlan();
function fixture(){
 const d=new DatabaseSync(':memory:');
 const overlay=require('../d1-staging/app-native/ledger-integrity.mjs').ledgerIntegrityDefinitions;
 const names=new Set(overlay.map(x=>x[0]));
 d.exec('PRAGMA foreign_keys=ON');
 for(const t of ['table','index','view','trigger'])for(const r of p.before.filter(x=>x.type===t&&!names.has(x.name)))d.exec(r.sql);
 // Fictional compact state; no real user values. Schema reconstruction itself
 // is tested against every exact T01 catalog object. No remote I/O.
 d.exec("INSERT INTO zs_app_business_production_guard VALUES('ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1',1);INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES('MEM-0','fixture','U"+'a'.repeat(32)+"',1,1);INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready','MEM-0',1,'ADMIN-OP','2025-01-01T00:00:00Z');INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,status,version,created_by_member_id) VALUES('OPEN','2025-01-01','fixture',0,'opening','confirmed',1,'MEM-0');UPDATE app_setup_state SET state='ready',opening_row_id='OPEN',generation=2,operation_id='OP-SYN-opening',updated_at='2025-01-01T00:00:01Z' WHERE singleton_key='app'");
 for(const [_,ddl] of overlay)d.exec(ddl);
 d.exec('INSERT INTO app_native_ledger_integrity VALUES(1,0,0,0)');
 const browser='b'.repeat(64);
 d.prepare('INSERT INTO app_auth_browsers(browser_hash,expires_at) VALUES(?,?)').run(browser,9999999999);
 const insert=d.prepare("INSERT INTO app_liff_sessions(session_hash,challenge_hash,browser_hash,access_hash,subject_ciphertext,csrf_hash,expires_at,revoked_at) VALUES(?,?,?,?,?,?,?,?)");
 for(let i=1;i<=6;i++){const challenge=String(i+6).padStart(64,'0');d.prepare('INSERT INTO app_liff_challenges(challenge_hash,browser_hash,expires_at) VALUES(?,?,?)').run(challenge,browser,9999999999);insert.run(String(i).repeat(64),challenge,browser,String(i+12).padStart(64,'0'),'fixture-only','c'.repeat(64),9999999999,i%2?null:1);}
 const op=d.prepare("INSERT INTO app_smash_admin_operations VALUES(?,?,?,?,?,?,?,?)");
 for(let i=1;i<=4;i++)op.run('F'+i,'F','f'.repeat(64),i===4?'other':'managedUr','2027-01-01','{}','{}',JSON.stringify({cardId:'UR-'+i,cancelled:i===2}));
 return d;
}
const tx=(d,statements)=>{d.exec('BEGIN');try{for(const s of statements)d.prepare(s.sql).all(...s.params);d.exec('COMMIT');}catch(e){d.exec('ROLLBACK');throw e;}};
function rows(d){return ['app_liff_sessions','app_smash_admin_operations','app_native_ledger_integrity','app_setup_state'].map(t=>d.prepare('SELECT * FROM '+t+' ORDER BY 1').all());}

const i=require('../scripts/production-t01-install.cjs'),ledger=require('../scripts/q29-production-ledger-catalog.cjs');
const source={applicationRevision:i.INDEX_SOURCE_REVISION,activeVersion:35,versionHash:'1'.repeat(64),deploymentHash:'2'.repeat(64),packageDigest:'3'.repeat(64),runtimeTargetHash:'4'.repeat(64),assetDigest:'4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99',namespaceHash:'4ae326bfe0e8146b2535cb70dc3832515bef3d21b4a4f20b36dcaee40305c8b3',versionCount:34,deploymentCount:33};
const meta={rows_read:1,rows_written:0},env=rows=>({success:true,result:[{success:true,results:rows,meta}]}),state=env([{revision:0,certified_revision:0,write_open:0}]);
const raw=d=>d.prepare(candidate.productionRawQuery().sql).all();
const d=fixture(),before=rows(d),plan=i.readIndexPlan(d.prepare(candidate.countSql).get());
assert.equal(plan.plan.filter(s=>s.sql.startsWith('CREATE INDEX ')).length,2);
assert.equal(plan.plan.filter(s=>s.sql.includes(candidate.countSql)).length,2);
assert.doesNotThrow(()=>c.verifyRetainCatalog(env(raw(d))));
assert.throws(()=>c.verifyIndexedRetainCatalog(env(raw(d))));
tx(d,plan.plan);assert.deepEqual(rows(d),before);
assert.throws(()=>c.verifyRetainCatalog(env(raw(d))));
assert.doesNotThrow(()=>c.verifyIndexedRetainCatalog(env(raw(d))));
assert.doesNotThrow(()=>c.projectIndexedRetainCatalog({...env(raw(d)),ledgerState:state}));
for(const v of [p.before.slice(0,315),p.before,p.after.slice(0,-1),[...p.after,{type:'table',name:'rogue',tbl_name:'rogue',sql:'CREATE TABLE rogue(n)'}]])assert.throws(()=>c.verifyIndexedRetainCatalog(env(v)));
assert.throws(()=>i.validateReadIndexSource({...source,activeVersion:34}));
const at='2027-01-02T12:00:00.000Z',clock=()=>Date.parse(at),q={day:at.slice(0,10),observedAt:at,withinReserve:true};
async function run(kind,operation='install'){
 const db=fixture(),initial=rows(db);let writes=0,bookmarks=0,surfaces=0;
 if(kind==='installed')tx(db,plan.plan);
 if(kind==='partial')db.exec(candidate.definitions[0].sql);
 const authorize=async()=>true;authorize.assertLocal=()=>true;
 const f=i.makeReadIndexOperation({operation,source,authorize,measure:async()=>({d1:{...q,rowsRead:kind==='low'?3499000:0,rowsWritten:0},worker:{...q,requests:0}}),clock,
 readSurface:async()=>({...source,mode:'certified',doActive:true,targetVerified:true,configurationDigest:(kind==='surface'&&++surfaces>1?'b':'a').repeat(64)}),
 readDatabase:async()=>({targetVerified:true,file_size:200000}),
 ...(operation==='install'?{authorizeWrite:async()=>{if(kind==='drift')db.exec('UPDATE app_liff_sessions SET revoked_at=1 WHERE revoked_at IS NULL');return kind!=='denied';},readBookmark:async()=>{bookmarks++;return 'fixture-bookmark';}}:{}),
 reserve:async(mode)=>!(kind==='reserve'&&mode==='write'),
 sendBatch:async(ss,write)=>{if(write)writes++;db.exec('BEGIN');try{const rs=ss.map(s=>{if(kind==='second'&&s.sql===candidate.definitions[1].sql)throw Error('fictional fault');return {success:true,meta,results:db.prepare(s.sql).all(...s.params)};});db.exec('COMMIT');if(kind==='unknown'&&write)throw Error('lost reply');return {success:true,result:rs};}catch(e){try{db.exec('ROLLBACK')}catch{}throw e;}}
 });
 let result,error;try{result=await f()}catch(e){error=e}
 await assert.rejects(f,/CONSUMED_NO_RETRY/);
 const mode=()=>candidate.classifyProductionCatalog(db.prepare(c.query).all());
 if(operation==='inspect'){assert.equal(writes,0);assert.equal(bookmarks,0);if(kind==='partial')assert.ok(error);else assert.equal(result.state,kind==='installed'?'installed-retain-v35':'absent-no-retry');}
 else if(kind==='ok'){assert.equal(result.state,'installed-retain-v35');assert.equal(writes,1);assert.equal(mode(),'installed');assert.deepEqual(rows(db),initial);}
 else if(kind==='second'||kind==='unknown'||kind==='drift'){assert.match(error.message,/RESULT_UNKNOWN_NO_RETRY/);assert.equal(writes,1);assert.equal(mode(),kind==='unknown'?'installed':'absent');if(kind!=='drift')assert.deepEqual(rows(db),initial);}
 else {assert.ok(error);assert.equal(writes,0);if(kind!=='partial')assert.equal(mode(),kind==='installed'?'installed':'absent');}
 db.close();
}
(async()=>{for(const k of ['ok','second','unknown','drift','low','denied','reserve','surface','partial','installed'])await run(k);for(const k of ['ok','installed','partial'])await run(k,'inspect');console.log('production read-index tests PASS: 10 install cases, 3 inspect cases; exact profiles, atomic rollback, unknown no-retry');})().catch(e=>{console.error(e);process.exitCode=1});
