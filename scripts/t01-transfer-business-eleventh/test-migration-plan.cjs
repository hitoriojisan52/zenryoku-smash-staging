'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite'),d=path.resolve(__dirname,'..'),cfg=require(d+'/../candidate/scripts/t01-transfer-isolated-fixture.cjs'),old=require(d+'/t01-transfer-retained/old-stop-proof.cjs'),third=require(d+'/t01-transfer-cold-smoke/third-stop-proof.cjs'),fourth=require(d+'/t01-transfer-begin-smoke/fourth-stop-proof.cjs'),sixth=require(d+'/t01-transfer-seventh-smoke/sixth-stop-proof.cjs'),seventh=require(d+'/t01-transfer-business-diagnostic/seventh-stop-proof.cjs'),eighth=require(d+'/t01-transfer-business-linear/eighth-stop-proof.cjs'),ninth=require(d+'/t01-transfer-business-tenth/ninth-stop-proof.cjs'),ten=require('./tenth-stop-proof.cjs'),m=require('./migration-plan.cjs');
const log=fs.readFileSync(path.join(__dirname,'tenth-stop-sanitized.log'),'utf8');assert.equal(ten.verifyLog(log),true);assert.throws(()=>ten.verifyLog(log.replace('"cpuMs":21','"cpuMs":7')));assert.throws(()=>ten.verifyLog(log.replace('"retryAllowed":false','"retryAllowed":true')));
const {fixture}=require('./mock-fixture.cjs');
function prepare(db,actual=false){
 const read=x=>db.prepare(x.sql).all(...x.params);
 return m.prepare({inventoryRows:db.prepare(m.inventorySql).all(),baselineRows:[...ten.countsPlan,...ten.rowsPlan].map(read),emptyRows:ten.emptyPlan.map(read),actual,now:Date.parse('2026-12-31T01:00:00Z')});
}
const snapshot=db=>JSON.stringify(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(x=>[x.name,db.prepare('SELECT * FROM "'+x.name+'" ORDER BY rowid').all()]));
const triggerExists=db=>db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name='app_entry_upload_expire_payload'").get().n;
function execute(db,p,fault){
 db.exec('BEGIN IMMEDIATE');try{
 const result=p.batch.map((x,i)=>{
  if(fault==='late'&&i===p.batch.length-1)throw Error('late');
  const st=db.prepare(x.sql);if(st.columns().length)return {success:true,results:st.all(...x.params),meta:{rows_read:1,rows_written:0,changes:0}};
  st.run(...x.params);return {success:true,results:[],meta:{rows_read:0,rows_written:1,changes:0}};
 });db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}
}
for(const fault of ['healthy','wrong-marker','catalog','r10-touch','late','unknown','already']){
 const db=fixture();try{
  const p=prepare(db),before=snapshot(db);assert.equal(p.batch.filter(x=>!/^SELECT /.test(x.sql)).length,1);
  assert.throws(()=>prepare(db,true),'synthetic seed must not pass real witness');
  if(fault==='wrong-marker')db.prepare('UPDATE t01_isolated_fixture SET revision=?').run('f'.repeat(40));
  if(fault==='catalog')db.exec('CREATE TABLE fake_unexpected(a)');
  if(fault==='r10-touch')db.prepare('UPDATE app_session_windows SET last_used_at=last_used_at+1 WHERE session_hash=?').run('83'.repeat(32));
  if(['wrong-marker','catalog','r10-touch','late'].includes(fault)){assert.throws(()=>execute(db,p,fault));assert.equal(triggerExists(db),0);continue}
  const result=execute(db,p);assert.equal(triggerExists(db),1);assert.equal(snapshot(db),before);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
  if(fault==='unknown'){assert.throws(()=>m.verifyAck(p,result.slice(0,-1)));assert.throws(()=>execute(db,p));}
  else {const ack=m.verifyAck(p,result);assert.equal(ack.definitionsAdded,1);assert.equal(ack.logicalBusinessWrites,0);assert.equal(ack.retryAllowed,false);assert.throws(()=>prepare(db));}
  if(fault==='healthy')console.log('PASS old/new catalog and all rows unchanged, fixed statements',p.batch.length,Buffer.byteLength(JSON.stringify({batch:p.batch})));
 }finally{db.close()}
}
console.log('PASS fixed stop log tamper, exact witness, atomic pre/post guards, late rollback, unknown ACK and already-applied refusal');
if(require.main===module&&process.argv.includes('--workerd'))(async()=>{
 const {Miniflare,convertV4MiniflareOptions}=require(require.resolve('miniflare',{paths:[process.argv[2]??path.resolve(__dirname,'../../../../local-runtime')]})),p=require(d+'/t01-transfer-business-tenth/t01-transfer-cold-provider.cjs'),sql=fixture();
 const mf=new Miniflare(convertV4MiniflareOptions({host:"127.0.0.1",port:0,workers:[{name:"r11-migration-local",modules:true,script:'export default {fetch(){return new Response("offline")}}',compatibilityDate:"2026-11-24",d1Databases:{T01_DB:"11111111-1111-1111-1111-111111111111"},d1Persist:false}]}));
 try{
  const db=await mf.getD1Database('T01_DB','r11-migration-local'),fixture=p.compileFixture(cfg).batch;
  for(let i=0;i<fixture.length;i+=25)await db.batch(fixture.slice(i,i+25).map(q=>db.prepare(q.sql).bind(...q.params)));
  const tables=['app_auth_browsers','app_liff_challenges','app_liff_sessions','app_session_windows','app_entry_upload_sets','app_entry_upload_files'];
  const rows=[];for(const t of tables){for(const r of sql.prepare('SELECT * FROM '+t).all()){
   const keys=Object.keys(r),v=Object.values(r);if(t==='app_entry_upload_sets')v[v.length-1]='open';
   rows.push(db.prepare('INSERT INTO '+t+'('+keys.join(',')+') VALUES('+keys.map(()=>'?').join(',')+')').bind(...v));
  }}
  await db.batch(rows);await db.batch(sql.prepare("SELECT upload_id FROM app_entry_upload_sets WHERE state='expired'").all().map(x=>db.prepare("UPDATE app_entry_upload_sets SET state='expired' WHERE upload_id=?").bind(x.upload_id)));
  const plan=prepare(sql);const out=await db.batch(plan.batch.map(x=>db.prepare(x.sql).bind(...x.params)));const ack=m.verifyAck(plan,out);
  console.log('PASS actual local workerd D1 binding',JSON.stringify(ack));
  assert.equal((await db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name='app_entry_upload_expire_payload'").first()).n,1);
  assert.equal((await db.prepare("SELECT COUNT(*) n FROM app_entry_upload_sets").first()).n,3);
  if(process.argv[4]){
   const artifact=JSON.parse(fs.readFileSync(process.argv[4],'utf8')),seedSession=require('../t01-transfer-business-tenth/seed-session.cjs'),seedPlan=require('../t01-transfer-business-tenth/seed-plan.cjs'),now=Date.parse('2026-12-31T01:00:00Z'),secrets={T01_GATE:'ab'.repeat(32),T01_AUTH:'af'.repeat(32),T01_AUDIT:'ac'.repeat(32)};
   const crypto=require('node:crypto');assert.equal(crypto.createHash('sha256').update(artifact.setupSource).digest('hex'),artifact.setupDigest);
   const tmp=path.join(require('node:os').tmpdir(),'r11-local-setup-'+crypto.randomBytes(8).toString('hex')+'.mjs');fs.writeFileSync(tmp,artifact.setupSource,{flag:'wx'});
   let setup;try{setup=await import(require('node:url').pathToFileURL(tmp).href)}finally{fs.unlinkSync(tmp)}
   const seed=await seedSession.createSeed({worker:setup,cfg,fixtureId:old.OLD.fixtureId,fixtureRevision:old.OLD.candidate,secrets,expires:now+890000,clock:()=>now});
   const read=q=>sql.prepare(q.sql).all(...q.params),baselineRows=[...ten.countsPlan,...ten.rowsPlan].map(read),emptyRows=ten.emptyPlan.map(read);
   const sp=seedPlan.prepare({baselineRows,emptyRows,inventoryRows:plan.newInventoryRows,expectedInventoryDigest:m.NEW,seedData:seed,actual:false,history:ten});
   const sr=await db.batch(sp.batch.map(x=>db.prepare(x.sql).bind(...x.params))),sa=seedPlan.verifyAck(sp,sr);assert.equal(sa.logicalInserted,4);assert.equal(sa.retryAllowed,false);
   assert.equal((await db.prepare("SELECT COUNT(*) n FROM app_entry_upload_sets").first()).n,3);
   console.log('PASS actual local workerd compact seed '+JSON.stringify({statements:sp.batch.length,bytes:Buffer.byteLength(JSON.stringify({batch:sp.batch})),logicalRows:sa.logicalInserted,rowsRead:sa.rowsRead,physicalRowsWritten:sa.physicalRowsWritten,retryAllowed:false}));
  }

 }finally{await mf.dispose();sql.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
