'use strict';
// Fictional 21->22 additive transition and exact combined namespace proof.
// Existing D1 or production is never accessible from this test.
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),{DatabaseSync}=require('node:sqlite'),{pathToFileURL}=require('url'),{createHash}=require('crypto');
const root=path.resolve(__dirname,'..'),fixture=require(path.join(root,'scripts/t01-transfer-isolated-fixture.cjs')),migration=fs.readFileSync(path.join(root,'d1-staging/app-native/tournament-entry-upload-migration-candidate.sql'),'utf8');
const marker='CREATE TRIGGER app_entry_upload_expire_payload AFTER UPDATE OF state ON app_entry_upload_sets';const ddl=migration.slice(migration.indexOf(marker)).trim();assert.ok(ddl.startsWith(marker));
const full=fixture.fixtureSql('t01-fiction-abcdefghijkl','a'.repeat(40));assert.equal(full.split(ddl).length,2);const old=full.replace(ddl,'');
const canonical=sql=>JSON.stringify(sql.prepare("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name GLOB 'app_entry_upload_*' ORDER BY name COLLATE BINARY").all().map(x=>[x.type,x.name,x.tbl_name,x.sql]));
const sha=s=>createHash('sha256').update(s).digest('hex');
const adapter=sql=>({prepare(q){return {bind:(...v)=>({all:()=>sql.prepare(q).all(...v)})}}});
const snapshot=sql=>{
 const tables=sql.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all();
 return JSON.stringify(tables.map(({name})=>[name,sql.prepare('SELECT * FROM "'+name.replaceAll('"','""')+'" ORDER BY rowid').all()]));
};
const schema=sql=>JSON.stringify(sql.prepare("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name<>'app_entry_upload_expire_payload' ORDER BY name").all());
(async()=>{
 const {prepareBothEntryNamespaceProof,entryNamespaceExists}=await import(pathToFileURL(path.join(root,'d1-staging/app-native/tournament-entry-namespace-proof.mjs')).href);
 const fail=code=>{throw Error(code)};
 for(const fault of ['healthy','extra','equal-count','capacity-missing','upload-missing']){
  const sql=new DatabaseSync(':memory:');try{
   sql.exec('PRAGMA foreign_keys=ON');sql.exec(old);assert.equal(sha(canonical(sql)),'e8aec28275cb1228c3308cbe2012b984bd03084dde310ba6c64806c076875f5d');
   const db=adapter(sql),proof=()=>prepareBothEntryNamespaceProof(db).all();
   assert.throws(proof,'old 21 schema must not be mistaken for 22');
   const rowsBefore=snapshot(sql),schemaBefore=schema(sql);
   sql.exec('BEGIN IMMEDIATE');try{sql.exec(ddl);const got=proof(),map=new Map(got.slice().reverse().map(row=>[row.kind,row]));assert.equal(map.size,2);
    assert.equal(entryNamespaceExists([map.get('capacity')],'capacity',fail),true);
    assert.equal(entryNamespaceExists([map.get('upload')],'upload',fail),true);
    assert.equal(map.get('capacity').n,28);assert.equal(map.get('upload').n,22);assert.equal(sha(canonical(sql)),'0c9deb62c48b7906472cce9359f6d400330a41dd020185bebdf06078cc409064');
    assert.equal(snapshot(sql),rowsBefore);assert.equal(schema(sql),schemaBefore);sql.exec('COMMIT');}catch(e){sql.exec('ROLLBACK');throw e}
   assert.deepEqual(sql.prepare('PRAGMA foreign_key_check').all(),[]);
   assert.equal(sql.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
   if(fault==='extra')sql.exec('CREATE TABLE app_entry_upload_unexpected(x INTEGER)');
   if(fault==='equal-count')sql.exec("DROP INDEX app_entry_upload_open_expiry; CREATE INDEX app_entry_upload_open_expiry ON app_entry_upload_sets(created_at) WHERE state='open'");
   if(fault==='capacity-missing')sql.exec('DROP TRIGGER app_entry_capacity_mark_check');
   if(fault==='upload-missing')sql.exec('DROP TRIGGER app_entry_upload_expire_payload');
   if(fault!=='healthy')assert.throws(proof,fault);
  }finally{sql.close()}
 }
 console.log('PASS exact 21 rejected; additive 22 proof & unchanged all existing rows/schema; four tamper cases');
})().catch(e=>{console.error(e);process.exitCode=1});
