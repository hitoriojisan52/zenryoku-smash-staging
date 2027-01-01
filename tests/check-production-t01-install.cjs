'use strict';
const a=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite'),{createHash}=require('node:crypto'),m=require('../scripts/q29-production-entry-capacity.cjs'),shared=require('../scripts/q29-stage-entry-capacity.cjs');
const fixture=(large=false)=>{
 const d=new DatabaseSync(':memory:'),c=m.planCatalog().before;
 for(const o of c.filter(o=>o.type==='table'))d.exec(o.sql);
 d.exec("INSERT INTO members VALUES('fictional','架空','U0',1,1,'カクウ');INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,status,version) VALUES('opening','2025-01-01','架空',1200,'opening','confirmed',0);INSERT INTO app_setup_state VALUES('app','ready','fictional','opening',2,'fixture-setup','2025-01-01');INSERT INTO zs_app_business_production_guard VALUES('ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1',1);INSERT INTO app_native_ledger_integrity VALUES(1,0,0,0);INSERT INTO app_entry_menu_sync(singleton_key,generation,desired) VALUES('entry',1,0);INSERT INTO app_entry_tournaments(tournament_id,name,event_date,venue) VALUES('cup','架空大会','2027-06-01','架空会場')");
 const file=Buffer.from('fictional PDF payload'),h=createHash('sha256').update(file).digest('hex');
 d.prepare('INSERT INTO app_entry_document_operations VALUES(?,?,?,?,?)').run('fixture','fictional','a'.repeat(64),JSON.stringify({_entryWriteVersion:2}),'2026-12-30T01:00:00Z');d.prepare('INSERT INTO app_entry_guidance_originals VALUES(?,?,?,?,?,?)').run('cup',1,'fixture',h,file.toString('base64'),file.length);
 if(large)for(let i=0;i<4;i++){
  const tid='large'+i, op='large-op'+i, b=Buffer.alloc(800000,i+1),digest=createHash('sha256').update(b).digest('hex');
  d.prepare('INSERT INTO app_entry_tournaments(tournament_id,name,event_date,venue) VALUES(?,?,?,?)').run(tid,'架空','2027-06-01','架空');
  d.prepare('INSERT INTO app_entry_document_operations VALUES(?,?,?,?,?)').run(op,'fictional','a'.repeat(64),JSON.stringify({_entryWriteVersion:2}),'2026-12-30T01:00:00Z');
  d.prepare('INSERT INTO app_entry_guidance_originals VALUES(?,?,?,?,?,?)').run(tid,1,op,digest,b.toString('base64'),b.length);
 }
 for(const type of ['index','view','trigger'])for(const o of c.filter(o=>o.type===type))d.exec(o.sql);
 d.exec('PRAGMA foreign_keys=ON');
 let failAt;
 function execute(plan){d.exec('SAVEPOINT f');try{const result=plan.map(p=>{if(failAt&&p.sql.includes(failAt))throw Error('fixture reject');const stmt=d.prepare(p.sql);return stmt.columns().length?stmt.all(...p.params):(stmt.run(...p.params),[]);});d.exec('RELEASE f');return result;}catch(e){d.exec('ROLLBACK TO f; RELEASE f');throw e;}}
 return {d,execute,read:async plan=>execute(plan),fail:s=>failAt=s};
};

const {makeInstall,archiveBudgetQuery,estimateArchiveRest}=require('../scripts/production-t01-install.cjs');
(async()=>{
 const now=Date.parse('2027-01-01T01:00:00Z');
 const q={observedAt:new Date(now).toISOString(),day:'2027-01-01',withinReserve:true,rowsRead:10,rowsWritten:0};
 const surface={mode:'certified',doActive:true,activeVersion:34,versionHash:'a'.repeat(64),deploymentHash:'b'.repeat(64)};
 const scenario=(fault,large=false)=>{
  let batches=0,estimated=null,reservations=0;const f=fixture(large),sent=[],auth=async()=>true;auth.assertLocal=()=>true;
  const run=makeInstall({authorize:auth,clock:()=>now,measure:async()=>({d1:fault==='quota'?{...q,rowsRead:3000001}:q,worker:{...q,requests:100}}),
   reserveArchive:(n,purpose)=>{reservations++;if(fault==='budgetFence'){if(n<=250&&estimated===null)estimated=n;return n<=250;}if(estimated===null)estimated=n;return fault==='budgetDrift'?purpose!=='install':fault==='budgetReadDrift'?purpose!=='fenced-read':fault!=='budget'},readSurface:async()=>surface,readDatabase:async()=>({targetVerified:true,file_size:10000}),readBookmark:async()=>fault==='backup'?'invalid':'fictional-bookmark-value',
   sendBatch:async(plan,write)=>{batches++;if(write)sent.push(write);if(fault==='unrelated'&&!write&&plan.some(p=>p.sql.includes('rowid rid')))throw Error('unrelated fictional read stop');if(fault==='cleanup'&&sent.includes('fence')&&!write&&plan.some(p=>p.sql.includes('rowid rid'))&&!sent.includes('cleanup'))throw Error('fixture preinstall read stop');const result=f.execute(plan);if(write&&fault==='unknown')throw Error('unknown');return {success:true,result:result.map((r,i)=>({success:true,results:r,meta:{rows_read:1,rows_written:write&&plan[i].sql.startsWith('CREATE')?1:0}}))};}});
  return {f,sent,run,batches:()=>batches,estimate:()=>estimated};
 };
 const good=scenario(null),r=await good.run();a.equal(r.state,'installed');a.deepEqual(good.sent,['install']);a.equal(r.files,1);a.equal(good.f.d.prepare('SELECT balance_yen FROM ledger_rows').get().balance_yen,1200);
 await a.rejects(good.run,/CONSUMED_NO_RETRY/);
 for(const fault of ['quota','backup','budget','unrelated']){const z=scenario(fault);await a.rejects(z.run);a.deepEqual(z.sent,[]);z.f.d.close();}
 const chosen=scenario('budgetFence'),chosenPrior=await m.observe(chosen.f.read,{archive:true}),chosenResult=await chosen.run();a.deepEqual(chosen.sent,['fence','install']);a.equal(chosenResult.digest,chosenPrior.digest);a.ok(chosen.estimate()<=250);a.ok(chosen.batches()*3<=chosen.estimate());chosen.f.d.close();
 const large=scenario(null,true);const big=await large.run();a.equal(big.fenceUsed,true);a.equal(big.files,5);a.deepEqual(large.sent,['fence','install']);large.f.d.close();
 // Direct lower bound predicts a possible fit, but 50KB metadata rows
 // split exact guards, forcing the existing explicit size fallback.
 const fallback=scenario(null);for(let i=0;i<100;i++)fallback.f.d.prepare('INSERT INTO app_entry_document_operations VALUES(?,?,?,?,?)').run('fallback'+i,'fictional','a'.repeat(64),JSON.stringify({_entryWriteVersion:2,x:'x'.repeat(50000)}),'2026-12-30T01:00:00Z');
 const ef=estimateArchiveRest(fallback.f.execute([archiveBudgetQuery()])[0]);a.equal(ef.preferFence,false);
 const fr=await fallback.run();a.equal(fr.fenceUsed,true);a.deepEqual(fallback.sent,['fence','install']);a.ok(fallback.batches()*3<=fallback.estimate());fallback.f.d.close();
 // Aggregate bounds independent of table contents. Near the remaining 869
 // request allowance, verify deterministic PASS/STOP boundary.
 const base=fixture(),rows=base.execute([archiveBudgetQuery()])[0][0];base.d.close();
 const near=Array.from({length:5001},(_,i)=>estimateArchiveRest([{...rows,t0:i,t6:5,bytes:4*1024*1024}]));
 const boundary=near.findIndex(x=>x.archiveCalls>869);a.ok(boundary>0);a.ok(near[boundary-1].archiveCalls<=869);a.ok(near[boundary].archiveCalls>869);
 const budgetChoice=Array.from({length:5001},(_,i)=>estimateArchiveRest([{...rows,t0:i}],{budget:869})).find(x=>x.preferFence&&x.directCalls>869&&x.fencedCalls<=869);a.ok(budgetChoice);
 for(const x of [{...rows,t0:5001},{...rows,t0:'1'},{...rows,bytes:-1},{...rows,t6:401}])a.throws(()=>estimateArchiveRest([x]),/ARCHIVE_BUDGET/);
 console.log('T01 estimates direct/fenced/fallback',good.estimate(),large.estimate(),fallback.estimate(),'actual SQL batches',good.batches(),large.batches(),fallback.batches(),'near-limit',near[boundary-1].archiveCalls,near[boundary].archiveCalls);
 a.ok(good.batches()*3<=good.estimate());a.ok(large.batches()*3<=large.estimate());
 // Simulate remaining physical CF requests precisely at fenced install
 // preflight. ReadSurface=3, quota=2, bracketed SQL=3. Before full
 // preflight reserve, no reads may consume the cleanup route's 8.
 for(const limit of [11,12,13,16,20,21]){
  const f=fixture(),sent=[],calls=[],auth=async()=>true;auth.assertLocal=()=>true;let remaining=null;
  const spend=(n,kind)=>{if(remaining!==null){remaining-=n;calls.push(kind);a.ok(remaining>=0);}};
  const run=makeInstall({authorize:auth,clock:()=>now,measure:async()=>{spend(2,'quota');return {d1:q,worker:{...q,requests:100}};},readSurface:async()=>{spend(3,'surface');return surface;},readDatabase:async()=>({targetVerified:true,file_size:10000}),readBookmark:async()=>'fictional-bookmark-value',
   reserveArchive:(n,purpose)=>{if(purpose==='initial')return n<=250;if(purpose==='fenced-install-preflight'&&remaining===null)remaining=limit;return remaining===null||n<=remaining;},
   sendBatch:async(plan,write)=>{spend(3,write||'read');if(write)sent.push(write);return {success:true,result:f.execute(plan).map((r,i)=>({success:true,results:r,meta:{rows_read:1,rows_written:write&&plan[i].sql.startsWith('CREATE')?1:0}}))};}});
  await a.rejects(run,/RESULT_UNKNOWN_NO_RETRY/);a.deepEqual(sent,['fence','cleanup']);a.equal(f.d.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name GLOB 'zs_t01_archive_fence_*'").get().n,0);
  a.deepEqual(calls,limit<21?['surface','quota','cleanup']:['surface','quota','read','surface','quota','cleanup']);a.equal(remaining,limit-(limit<21?8:16));
  f.d.close();
 }
 const budgetReadDrift=scenario('budgetReadDrift',true);await a.rejects(budgetReadDrift.run,/RESULT_UNKNOWN_NO_RETRY/);a.deepEqual(budgetReadDrift.sent,['fence','cleanup']);a.equal(budgetReadDrift.f.d.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name GLOB 'zs_t01_archive_fence_*'").get().n,0);budgetReadDrift.f.d.close();
 const budgetDrift=scenario('budgetDrift',true);await a.rejects(budgetDrift.run,/RESULT_UNKNOWN_NO_RETRY/);a.deepEqual(budgetDrift.sent,['fence','cleanup']);a.equal(budgetDrift.f.d.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name GLOB 'zs_t01_archive_fence_*'").get().n,0);budgetDrift.f.d.close();
 const cleanup=scenario('cleanup',true);await a.rejects(cleanup.run,/RESULT_UNKNOWN_NO_RETRY/);a.deepEqual(cleanup.sent,['fence','cleanup']);a.equal(cleanup.f.d.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name GLOB 'zs_t01_archive_fence_*'").get().n,0);cleanup.f.d.close();
 const u=scenario('unknown');await a.rejects(u.run,/RESULT_UNKNOWN_NO_RETRY/);await a.rejects(u.run,/CONSUMED_NO_RETRY/);a.deepEqual(u.sent,['install']);u.f.d.close();good.f.d.close();
 console.log('T01 direct/fenced batch counts',good.batches(),large.batches());
 console.log('T01 protected migration orchestration fixture direct/fenced/cleanup/backup/quota/unknown/no-retry PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
