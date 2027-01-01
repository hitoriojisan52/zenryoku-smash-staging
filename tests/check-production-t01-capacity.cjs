'use strict';
const a=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite'),{createHash}=require('node:crypto'),m=require('../scripts/q29-production-entry-capacity.cjs'),shared=require('../scripts/q29-stage-entry-capacity.cjs');
const fixture=()=>{
 const d=new DatabaseSync(':memory:'),c=m.planCatalog().before;
 for(const o of c.filter(o=>o.type==='table'))d.exec(o.sql);
 d.exec("INSERT INTO members VALUES('fictional','架空','U0',1,1,'カクウ');INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,status,version) VALUES('opening','2025-01-01','架空',1200,'opening','confirmed',0);INSERT INTO app_setup_state VALUES('app','ready','fictional','opening',2,'fixture-setup','2025-01-01');INSERT INTO zs_app_business_production_guard VALUES('ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1',1);INSERT INTO app_native_ledger_integrity VALUES(1,0,0,0);INSERT INTO app_entry_menu_sync(singleton_key,generation,desired) VALUES('entry',1,0);INSERT INTO app_entry_tournaments(tournament_id,name,event_date,venue) VALUES('cup','架空大会','2027-06-01','架空会場')");
 const file=Buffer.from('fictional PDF payload'),h=createHash('sha256').update(file).digest('hex');
 d.prepare('INSERT INTO app_entry_document_operations VALUES(?,?,?,?,?)').run('fixture','fictional','a'.repeat(64),JSON.stringify({_entryWriteVersion:2}),'2026-12-30T01:00:00Z');d.prepare('INSERT INTO app_entry_guidance_originals VALUES(?,?,?,?,?,?)').run('cup',1,'fixture',h,file.toString('base64'),file.length);
 for(const type of ['index','view','trigger'])for(const o of c.filter(o=>o.type===type))d.exec(o.sql);
 d.exec('PRAGMA foreign_keys=ON');
 let failAt;
 function execute(plan){d.exec('SAVEPOINT f');try{const result=plan.map(p=>{if(failAt&&p.sql.includes(failAt))throw Error('fixture reject');const stmt=d.prepare(p.sql);return stmt.columns().length?stmt.all(...p.params):(stmt.run(...p.params),[]);});d.exec('RELEASE f');return result;}catch(e){d.exec('ROLLBACK TO f; RELEASE f');throw e;}}
 return {d,execute,read:async plan=>execute(plan),fail:s=>failAt=s};
};
(async()=>{
 const c=m.planCatalog();a.equal(c.before.length,269);a.equal(c.after.length,319);a.equal(c.beforeDigest,'c2abd2b5bb0d08a6c9e5a549859103ebbc24d63c5b853ff6da375d825bd05d67');a.equal(c.afterDigest,'31552e984cfc2b88c69dfae6390af29114eea87dc6c18b6cece0ac230e039184');
 const f=fixture();
 // Keep every digest/manifest/row guard byte identical to the existing
 // unbatched snapshot; only the request grouping may differ.
 let directCalls=0,batchedCalls=0,oldWitness=null,newWitness=null;
 const old=await shared.snapshot(async p=>{directCalls++;if(oldWitness===null&&p.some(x=>x.sql.includes('zs_t01_archive_fence_')))oldWitness=directCalls-1;return f.execute(p)},'current','current');
 const batched=await shared.snapshot(async p=>{batchedCalls++;if(newWitness===null&&p.some(x=>x.sql.includes('zs_t01_archive_fence_')))newWitness=batchedCalls-1;return f.execute(p)},'current','current',{batchedReads:true});
 a.deepEqual(batched,old);a.equal(oldWitness,5);a.equal(newWitness,5);a.equal(directCalls-batchedCalls,28);
 const plan=await m.prepare(f.read);
 a.equal(plan.before.count,1);a.ok(plan.plan.every(q=>q.params.every(p=>Buffer.byteLength(p)<=100000)));a.equal(plan.remoteAuthorized,false);
 f.fail('CREATE VIEW app_entry_capacity_copies');a.throws(()=>f.execute(plan.plan));f.fail(null);
 a.equal((await m.inspect(f.read,plan.before)).state,'not-installed');
 f.execute(plan.plan);
 let postWitness=null,postCalls=0;const oldPost=await shared.snapshot(async p=>{postCalls++;if(postWitness===null&&p.some(x=>x.sql.includes('zs_t01_archive_fence_')))postWitness=postCalls-1;return f.execute(p)},'capacity-upload','current',{digestOnly:true});
 const newPost=await shared.snapshot(f.read,'capacity-upload','current',{digestOnly:true,batchedReads:true});a.deepEqual(newPost,oldPost);a.equal(postWitness,11);
 const installed=await m.inspect(f.read,plan.before);a.equal(installed.state,'installed');a.equal(installed.retryAllowed,false);a.equal(f.d.prepare('SELECT balance_yen FROM ledger_rows').get().balance_yen,1200);
 a.throws(()=>f.execute(plan.plan));await a.rejects(()=>m.prepare(f.read));f.d.close();
 const z=fixture(),freeze=m.makeFence();z.execute(freeze.plan);
 const fp=await m.prepare(z.read,{frozen:true});a.equal((await m.inspect(z.read,fp.before)).state,'fenced-not-installed');
 a.throws(()=>z.d.exec("UPDATE app_entry_tournaments SET name='wrong' WHERE tournament_id='cup'"));
 z.fail('CREATE VIEW app_entry_capacity_copies');a.throws(()=>z.execute(fp.plan));z.fail(null);
 z.execute(fp.plan);a.equal((await m.inspect(z.read,fp.before)).state,'installed');a.equal(z.d.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name GLOB 'zs_t01_archive_fence_*'").get().n,0);z.d.close();
 const g=fixture();const gp=await m.prepare(g.read);g.d.exec('CREATE TABLE unrelated(x)');a.throws(()=>g.execute(gp.plan));await a.rejects(()=>m.prepare(g.read));g.d.close();
 const x=fixture();const xp=await m.prepare(x.read);x.d.exec("UPDATE app_native_ledger_integrity SET certified_revision=-1");a.throws(()=>x.execute(xp.plan));x.d.close();
 const y=fixture();y.execute(m.makeFence().plan);const yp=await m.prepare(y.read,{frozen:true});y.execute(m.clearFence().plan);a.equal((await m.inspect(y.read,yp.before)).state,'not-installed');y.d.close();
 const malicious=fixture();
 for(let i=0;i<16;i++)malicious.d.prepare('INSERT INTO app_entry_document_operations VALUES(?,?,?,?,?)').run('bad'+i,'fictional','a'.repeat(64),JSON.stringify({_entryWriteVersion:2}),'2026-12-30T01:00:00Z');
 const bad=async plan=>{const rows=malicious.execute(plan);if(plan.length===1&&plan[0].sql.includes('rowid rid')&&plan[0].sql.includes('app_entry_document_operations'))rows[0].pop();return rows;};
 await a.rejects(()=>m.prepare(bad),/T01_STAGE_PAGE/);
 await a.rejects(()=>m.prepare(async p=>{const r=malicious.execute(p);if(p.length===3&&p.every(x=>x.sql.includes('ORDER BY ')&&x.sql.endsWith('.operation_id')))r[0].pop();return r;}),/T01_STAGE_MANIFEST_BATCH/);
 await a.rejects(()=>m.prepare(async p=>{const r=malicious.execute(p);if(p.length===27&&p.every(x=>x.sql.includes('LIMIT 5001')))r.pop();return r;}),/T01_STAGE_COUNT_BATCH/);
 const second='manifest-second',secondFile=Buffer.from('second fictional PDF');malicious.d.prepare('INSERT INTO app_entry_document_operations VALUES(?,?,?,?,?)').run(second,'fictional','a'.repeat(64),JSON.stringify({_entryWriteVersion:2}),'2026-12-30T01:00:00Z');
 malicious.d.prepare('INSERT INTO app_entry_guidance_originals VALUES(?,?,?,?,?,?)').run('cup',2,second,createHash('sha256').update(secondFile).digest('hex'),secondFile.toString('base64'),secondFile.length);
 for(const transform of [r=>r[1]={...r[0]},r=>r.reverse(),r=>r[1]={...r[1],operation_id:'other'},r=>r[1]={...r[1],content_hash:'f'.repeat(64)},r=>r[1]={...r[1],part_count:1},r=>r[1]={...r[1],extra:'unexpected'}]){
  await a.rejects(()=>m.prepare(async p=>{const r=malicious.execute(p);if(p.length===3&&p.every(x=>x.sql.includes('ORDER BY ')&&x.sql.endsWith('.operation_id')))transform(r[0]);return r;}),/T01_STAGE_MANIFEST_BATCH/);
 }
 const evil='x'.repeat(101),file=Buffer.from('malicious oversized operation id');malicious.d.prepare('INSERT INTO app_entry_document_operations VALUES(?,?,?,?,?)').run(evil,'fictional','a'.repeat(64),JSON.stringify({_entryWriteVersion:2}),'2026-12-30T01:00:00Z');
 malicious.d.prepare('INSERT INTO app_entry_guidance_originals VALUES(?,?,?,?,?,?)').run('cup',3,evil,createHash('sha256').update(file).digest('hex'),file.toString('base64'),file.length);
 await a.rejects(()=>m.prepare(malicious.read),/T01_STAGE_MANIFEST_BATCH/);
 malicious.d.close();
 console.log('T01 batched/unbatched exact snapshot/guard equality, current/post witnesses and malformed page/manifest/count rejection PASS');
 console.log('T01 canonical production 269→319, direct/fenced installed readback, DDL atomic rollback, archive/ledger unchanged, unexpected catalog and uncertified ledger refusal PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
