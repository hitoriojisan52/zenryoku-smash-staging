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
assert.equal(p.before.length,319);assert.equal(p.after.length,321);
assert.equal(candidate.inspectOverlay([]),'absent');
assert.equal(candidate.inspectOverlay(candidate.definitions),'installed');
for(const wrong of [[candidate.definitions[0]],[{...candidate.definitions[0],sql:'CREATE INDEX bad'},candidate.definitions[1]],[candidate.definitions[1],candidate.definitions[0]]])assert.throws(()=>candidate.inspectOverlay(wrong));
const d=fixture(),counts=d.prepare(candidate.countSql).get(),before=rows(d);
assert.deepEqual({...counts},{liffRows:6,adminRows:4,liveRows:3,managedRows:2});
const plan=candidate.productionPlan(counts);
assert.equal(plan.remoteAuthorized,false);assert.equal(plan.retryAllowed,false);
assert.equal(candidate.classifyProductionCatalog(d.prepare(c.query).all()),'absent');
const envelope=rows=>({success:true,result:[{success:true,results:rows,meta:{rows_read:420,rows_written:0}}]});
assert.equal(candidate.verifyProductionCatalog(envelope(p.before)).readIndexMode,'absent');
assert.equal(candidate.verifyProductionCatalog(envelope(p.after)).readIndexMode,'installed');
for(const bad of [{success:false,result:[]},{...envelope(p.after),errors:[{message:'fictional'}]}, {success:true,result:[{...envelope(p.after).result[0],meta:{rows_read:100,rows_written:1}}]},envelope(p.after.slice(1)),envelope([...p.after,{type:'table',name:'rogue',tbl_name:'rogue',sql:'CREATE TABLE rogue(a)'}])])assert.throws(()=>candidate.verifyProductionCatalog(bad));

tx(d,plan.plan);assert.equal(candidate.classifyProductionCatalog(d.prepare(c.query).all()),'installed');
const raw=d.prepare(candidate.productionRawQuery().sql).all();
assert.ok(raw.length>321&&raw.length<512);
assert.equal(candidate.verifyProductionCatalog(envelope(raw)).readIndexMode,'installed');
const excess=[...raw];for(let i=raw.length;i<512;i++)excess.push({type:'index',name:'sqlite_autoindex_fixture_'+i,tbl_name:'fixture',sql:null});
assert.throws(()=>candidate.verifyProductionCatalog(envelope(excess)));
assert.throws(()=>candidate.verifyProductionCatalog(envelope([...raw,{type:'table',name:'sqlite_bad',tbl_name:'fixture',sql:null}])));

assert.deepEqual(rows(d),before);
assert.throws(()=>tx(d,plan.plan));assert.deepEqual(rows(d),before);
for(const [table,sql] of [
 ['wrong name','CREATE TABLE rogue_table(n INTEGER)'],['wrong definition','CREATE INDEX app_liff_sessions_live_browser ON app_liff_sessions(session_hash)'],['equivalent extra','CREATE INDEX other_idx ON app_liff_sessions(browser_hash) WHERE revoked_at IS NULL'],['changed count',"UPDATE app_liff_sessions SET revoked_at=1 WHERE revoked_at IS NULL"],['changed anchor','DELETE FROM zs_app_business_production_guard'],['uncertified','UPDATE app_native_ledger_integrity SET certified_revision=-1']]){
 const f=fixture();f.exec(sql);const original=f.prepare(c.query).all(),originalRows=rows(f);
 assert.throws(()=>tx(f,plan.plan),null,table);assert.deepEqual(f.prepare(c.query).all(),original);assert.deepEqual(rows(f),originalRows);f.close();
}
for(const bad of [{...counts,liffRows:-1},{...counts,liffRows:50001},{...counts,liveRows:10001},{...counts,managedRows:5}])assert.throws(()=>candidate.productionPlan(bad));
// Reuse the actual browser-bound revocation predicate, including the current
// session exclusion. Compare all rows before/after, not only row counts.
const revoke="UPDATE app_liff_sessions SET revoked_at=? WHERE browser_hash=? AND session_hash<>? AND revoked_at IS NULL";
assert.ok(require('node:fs').readFileSync(require('node:path').join(__dirname,'../d1-staging/app-native/long-session.mjs'),'utf8').includes(revoke));
const noIndex=fixture(),withIndex=fixture();
tx(withIndex,candidate.productionPlan(withIndex.prepare(candidate.countSql).get()).plan);
const args=[2,'b'.repeat(64),'1'.repeat(64)];
assert.ok(noIndex.prepare('EXPLAIN QUERY PLAN '+revoke).all(...args).some(r=>/SCAN app_liff_sessions/.test(r.detail)));
assert.ok(withIndex.prepare('EXPLAIN QUERY PLAN '+revoke).all(...args).some(r=>/SEARCH app_liff_sessions USING INDEX app_liff_sessions_live_browser/.test(r.detail)));
assert.equal(noIndex.prepare(revoke).run(...args).changes,2);
assert.equal(withIndex.prepare(revoke).run(...args).changes,2);
assert.deepEqual(rows(withIndex),rows(noIndex));
assert.equal(withIndex.prepare('SELECT revoked_at FROM app_liff_sessions WHERE session_hash=?').get(args[2]).revoked_at,null);
noIndex.close();withIndex.close();
d.close();
console.log('Exact two-index additive catalog, count/anchor/ledger fences, preserved fictional rows, wrong or partial schema and unknown-result replay refusal PASS');
