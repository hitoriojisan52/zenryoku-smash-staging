'use strict';
// #1154 offline-only contract. This module has no production authority or transport.
const {DatabaseSync}=require('node:sqlite');
const {createHash}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path');
const {productionEntrySchemaPlan}=require('./app-native-production-entry-schema.cjs');
const {verifyExactCatalog}=require('./app-native-production-last-access-schema.cjs');
const {schemaSql}=require('./app-native-production-schema.cjs');
const {plan:tablePlan,normalize}=require('./app-native-production-apac-migration.cjs');
const DDL="ALTER TABLE practices ADD COLUMN participation_locked INTEGER NOT NULL DEFAULT 0 CHECK (participation_locked IN (0, 1))";
const fail=c=>{throw Error('PRODUCTION_PARTICIPATION_LOCK_SCHEMA_NO_GO_'+c)};
const need=(x,c)=>{if(!x)fail(c)};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const q=(sql,...params)=>Object.freeze({sql,params:Object.freeze(params)});
const snapshot=db=>db.prepare(schemaSql).all().map(x=>({...x}));
const serialize=xs=>xs.map(o=>[o.type,o.name,o.tbl_name,o.sql]);
const order=['table','index','view','trigger'];
const column="SELECT name,type,\"notnull\" AS required,dflt_value,pk FROM pragma_table_info('practices') WHERE name='participation_locked'";
const defaultOff="(SELECT COUNT(*) FROM ("+column+") WHERE type='INTEGER' AND required=1 AND dflt_value='0' AND pk=0)=1 AND NOT EXISTS(SELECT 1 FROM practices WHERE participation_locked IS NOT 0)";
let cache;
function participationLockPlan(){
 if(cache)return cache;
 const approvedSource=fs.readFileSync(path.resolve(__dirname,'../d1-staging/app-native/schedule-participation-lock-migration-candidate.sql'),'utf8')
  .split(/\r?\n/).filter(l=>!/^\s*--/.test(l)).join(' ').trim().replace(/\s+/g,' ');
 need(approvedSource===DDL+';','SOURCE');
 const existing=productionEntrySchemaPlan(),before=existing.objects,raw=existing.query.sql;
 need(before.length===253&&before.filter(o=>o.type==='table').length===87&&
  before.filter(o=>o.type==='table'&&o.name==='practices').length===1&&
  raw==='SELECT type,name,tbl_name,sql FROM sqlite_master ORDER BY rowid LIMIT 512','BASELINE');
 const db=new DatabaseSync(':memory:');
 let after;
 try {
  db.exec('PRAGMA foreign_keys=ON');
  for(const type of order)for(const o of before.filter(x=>x.type===type))db.exec(o.sql);
  need(same(snapshot(db),before)&&db.prepare(column).all().length===0,'BASELINE');
  db.exec(DDL);
  after=snapshot(db);
  const columns=db.prepare(column).all().map(x=>({...x}));
  need(same(columns,[{name:'participation_locked',type:'INTEGER',required:1,dflt_value:'0',pk:0}]),'COLUMN');
  need(after.length===before.length&&after.every((o,i)=>same(o,before[i])||
   o.name==='practices'&&o.type==='table'&&o.tbl_name==='practices'&&before[i]?.name==='practices')&&
   !same(after,before)&&db.prepare('PRAGMA foreign_key_check').all().length===0,'CATALOG_DELTA');
 }finally{db.close()}
 const visible="SELECT type,name,tbl_name,sql FROM ("+raw+") WHERE substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV' AND sql IS NOT NULL ORDER BY type,name";
 const guard=(rows,post)=>q("SELECT CASE WHEN (SELECT COUNT(*) FROM ("+raw+"))<512 AND (SELECT json_group_array(json_array(type,name,tbl_name,sql)) FROM ("+visible+"))=? AND "+(post?defaultOff:"NOT EXISTS("+column+")")+" THEN 1 ELSE json_extract('PRODUCTION_PARTICIPATION_LOCK_SCHEMA_GUARD','$.x') END AS authorized",JSON.stringify(serialize(rows)));
 const objects=Object.freeze(after.map(o=>Object.freeze(o)));
 const batch=Object.freeze([guard(before,false),q(DDL),guard(objects,true)]);
 const bytes=Buffer.byteLength(JSON.stringify({batch}));
 need(batch.every(x=>Buffer.byteLength(x.sql)<32000&&x.params.length<=1)&&bytes<500000,'BATCH_LIMIT');
 cache=Object.freeze({before,objects,batch,query:q(raw),column:q(column),digest:hash(batch),
  beforeDigest:hash(serialize(before)),afterDigest:hash(serialize(objects)),remoteAuthorized:false,retryAllowed:false});
 return cache;
}
function verifyParticipationLockCatalog(body){
 return verifyExactCatalog(body,participationLockPlan().objects);
}
// Same bounded, typed, ordered projection before and after: only the
// existing fields are hashed. No practice or attendance rows enter logs.
function participationLockReadPlan(after=false){
 const p=participationLockPlan();
 const tables=tablePlan().filter(x=>['practices','attendances'].includes(x.name));
 need(tables.length===2&&tables.every(t=>!t.columns.includes('participation_locked')),'ROW_SCOPE');
 return {tables,batch:[p.query,...tables.map(t=>q(t.sql)),...(after?[q("SELECT CASE WHEN "+defaultOff+" THEN 1 ELSE 0 END AS default_off")]:[])]};
}
function verifyParticipationLockRead(body,after=false){
 const p=participationLockPlan(),{tables,batch}=participationLockReadPlan(after),rs=body?.result;
 need(body?.success===true&&(body.errors==null||Array.isArray(body.errors)&&body.errors.length===0)&&
  Array.isArray(rs)&&rs.length===batch.length,'READ_SHAPE');
 let rowsRead=0;
 for(const r of rs){
  need(r?.success===true&&Array.isArray(r.results)&&Number.isSafeInteger(r.meta?.rows_read)&&r.meta.rows_read>=0&&r.meta.rows_written===0,'READ_METRICS');
  rowsRead+=r.meta.rows_read;
 }
 need(rowsRead<24000,'READ_BUDGET');
 const {catalogDigest}=verifyExactCatalog({success:true,result:[rs[0]]},after?p.objects:p.before);
 const old=rs.slice(1,3).map((r,i)=>{
  const data=normalize(r.results);
  need(data.every(x=>x.length===tables[i].columns.length),'ROW_SCOPE');
  return data;
 });
 if(after)need(same(rs[3].results,[{default_off:1}]),'NOT_ALL_OFF');
 return Object.freeze({catalogDigest,dataDigest:hash(old),counts:old.map(x=>x.length),rowsRead});
}
function verifyParticipationLockAck(body,{rowsReadLimit,rowsWrittenLimit}={}){
 const limit=(v,n)=>Number.isSafeInteger(v)&&v>=0&&v<n;
 need(limit(rowsReadLimit,50000)&&limit(rowsWrittenLimit,2000),'DDL_BUDGET');
 const rs=body?.result;
 need(body?.success===true&&(body.errors==null||Array.isArray(body.errors)&&body.errors.length===0)&&Array.isArray(rs)&&rs.length===3,'DDL_RESULT');
 let rowsRead=0,rowsWritten=0;
 for(const [i,r] of rs.entries()){
  const guard=i!==1;
  need(r?.success===true&&same(r.results,guard?[{authorized:1}]:[])&&Number.isSafeInteger(r.meta?.rows_read)&&r.meta.rows_read>=0&&
   Number.isSafeInteger(r.meta?.rows_written)&&r.meta.rows_written>=0&&(!guard||r.meta.rows_written===0),'DDL_ACK');
  rowsRead+=r.meta.rows_read;rowsWritten+=r.meta.rows_written;
 }
 need(rowsRead<=rowsReadLimit&&rowsWritten<=rowsWrittenLimit,'DDL_BUDGET');
 return Object.freeze({rowsRead,rowsWritten,ddlAcknowledged:true,final:false,retryAllowed:false});
}
module.exports={DDL,participationLockPlan,verifyParticipationLockCatalog,participationLockReadPlan,verifyParticipationLockRead,verifyParticipationLockAck};
