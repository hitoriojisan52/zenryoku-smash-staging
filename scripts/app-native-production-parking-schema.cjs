'use strict';
// #1172 fixed additive parking catalog candidate. Offline only: no credentials,
// HTTP, dispatch, or environment access. Never invokes the staging runner.
const {DatabaseSync}=require('node:sqlite');
const {createHash}=require('node:crypto');
const {participationLockPlan}=require('./app-native-production-participation-lock-schema.cjs');
const {verifyExactCatalog}=require('./app-native-production-last-access-schema.cjs');
const {schemaSql}=require('./app-native-production-schema.cjs');
const verification=require('./stage-parking-schema-shape.cjs');
const source=`ALTER TABLE practices ADD COLUMN parking_enabled INTEGER NOT NULL DEFAULT 0 CHECK(parking_enabled IN (0,1));
ALTER TABLE practices ADD COLUMN parking_open INTEGER NOT NULL DEFAULT 0 CHECK(parking_open IN (0,1));
ALTER TABLE practices ADD COLUMN parking_confirmed INTEGER NOT NULL DEFAULT 0 CHECK(parking_confirmed IN (0,1));
ALTER TABLE practices ADD COLUMN parking_revision INTEGER NOT NULL DEFAULT 0 CHECK(parking_revision>=0);
CREATE TABLE practice_parking_requests(
 practice_id TEXT NOT NULL REFERENCES practices(practice_id) ON DELETE CASCADE,
 participant_id TEXT NOT NULL REFERENCES members(member_id) ON DELETE CASCADE,
 decision TEXT NOT NULL CHECK(decision IN ('pending','allowed','denied')),
 PRIMARY KEY(practice_id,participant_id)
);
CREATE TRIGGER practice_parking_remove_deleted_attendance AFTER DELETE ON attendances BEGIN
 DELETE FROM practice_parking_requests WHERE practice_id=OLD.practice_id AND participant_id=OLD.participant_id;
END;
CREATE TRIGGER practice_parking_remove_deleted_practice AFTER DELETE ON practices BEGIN
 DELETE FROM practice_parking_requests WHERE practice_id=OLD.practice_id;
END;
CREATE TRIGGER practice_parking_reset_disabled AFTER UPDATE OF parking_enabled ON practices
 WHEN OLD.parking_enabled=1 AND NEW.parking_enabled=0 BEGIN
 DELETE FROM practice_parking_requests WHERE practice_id=OLD.practice_id;
END;
CREATE TRIGGER practice_parking_remove_inactive_member AFTER UPDATE OF active ON members
 WHEN NEW.active<>1 BEGIN
 DELETE FROM practice_parking_requests WHERE participant_id=OLD.member_id;
END;
CREATE TRIGGER practice_parking_request_insert AFTER INSERT ON practice_parking_requests BEGIN
 UPDATE practices SET parking_revision=parking_revision+1 WHERE practice_id=NEW.practice_id;
END;
CREATE TRIGGER practice_parking_request_update AFTER UPDATE OF decision ON practice_parking_requests
 WHEN NEW.decision<>OLD.decision BEGIN
 UPDATE practices SET parking_revision=parking_revision+1 WHERE practice_id=NEW.practice_id;
END;
CREATE TRIGGER practice_parking_request_delete AFTER DELETE ON practice_parking_requests BEGIN
 UPDATE practices SET parking_revision=parking_revision+1 WHERE practice_id=OLD.practice_id;
END;


CREATE TRIGGER practice_parking_remove_absent AFTER INSERT ON operation_audit
 WHEN NEW.operation IN ('attendance.submit','participant.change')
 AND CASE WHEN json_valid(NEW.result_json) THEN json_extract(NEW.result_json,'$.response.attendanceStatus')='absent' ELSE 0 END BEGIN
 DELETE FROM practice_parking_requests
 WHERE practice_id=json_extract(NEW.result_json,'$.response.practiceId')
 AND participant_id=json_extract(NEW.result_json,'$.response.participantId');
END;`;
const statements=Object.freeze(source.match(/^(?:ALTER TABLE[^\n]+;|CREATE TABLE [\s\S]*?^\);|CREATE TRIGGER [\s\S]*?^END;)/gm));
const abort=c=>{throw Error('PRODUCTION_PARKING_SCHEMA_NO_GO_'+c)};
const need=(ok,c)=>{if(!ok)abort(c)};
const serial=rows=>rows.map(({type,name,tbl_name,sql})=>[type,name,tbl_name,sql]);
const json=x=>JSON.stringify(x);
const digest=x=>createHash('sha256').update(json(x)).digest('hex');
const q=(sql,...params)=>Object.freeze({sql,params:Object.freeze(params)});
const initialOff="NOT EXISTS(SELECT 1 FROM practices WHERE parking_enabled IS NOT 0 OR parking_open IS NOT 0 OR parking_confirmed IS NOT 0 OR parking_revision IS NOT 0) AND NOT EXISTS(SELECT 1 FROM practice_parking_requests)";
const allowedChanges=/^practice_parking_/;
const order=['table','index','view','trigger'];
let memo;
function parkingSchemaPlan(){
 if(memo)return memo;
 need(statements.length===13&&json(statements)===json(verification.ddl),'SPEC_DRIFT');
 const base=participationLockPlan(),before=base.objects,query=base.query;
 const db=new DatabaseSync(':memory:');let objects;
 try{
  db.exec('PRAGMA foreign_keys=ON');
  for(const type of order)for(const o of before.filter(x=>x.type===type))db.exec(o.sql);
  need(json(serial(db.prepare(schemaSql).all()))===json(serial(before)),'BASELINE');
  need(!verification.inspectParkingSchema(db.prepare(verification.namespaceSql).all()).present,'BASELINE');
  for(const sql of statements)db.exec(sql);
  objects=Object.freeze(db.prepare(schemaSql).all().map(o=>Object.freeze({...o})));
  need(verification.inspectParkingSchema(db.prepare(verification.namespaceSql).all()).present,'PARKING_SHAPE');
  const prior=new Map(before.map(o=>[o.type+':'+o.name,json(serial([o]))]));
  const added=objects.filter(o=>!prior.has(o.type+':'+o.name));
  need(objects.length===before.length+9&&added.length===9&&added.every(o=>allowedChanges.test(o.name))&&
    added.filter(o=>o.type==='table').length===1&&added.filter(o=>o.type==='trigger').length===8&&
    objects.filter(o=>prior.has(o.type+':'+o.name)).every(o=>(o.type==='table'&&o.name==='practices')||prior.get(o.type+':'+o.name)===json(serial([o])))&&
    db.prepare('PRAGMA foreign_key_check').all().length===0,'CATALOG_DELTA');
 }finally{db.close()}
 const visible="SELECT type,name,tbl_name,sql FROM ("+query.sql+") WHERE substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV' AND sql IS NOT NULL ORDER BY type,name";
 const guard=(rows,post)=>q("SELECT CASE WHEN (SELECT COUNT(*) FROM ("+query.sql+"))<512 AND (SELECT json_group_array(json_array(type,name,tbl_name,sql)) FROM ("+visible+"))=?"+(post?" AND "+initialOff:"")+" THEN 1 ELSE json_extract('PRODUCTION_PARKING_SCHEMA_GUARD','$.x') END AS authorized",json(serial(rows)));
 const batch=Object.freeze([guard(before,false),...statements.map(sql=>q(sql)),guard(objects,true)]);
 need(batch.every(x=>Buffer.byteLength(x.sql)<32000&&x.params.length<=1)&&Buffer.byteLength(json({batch}))<500000,'BATCH_LIMIT');
 return memo=Object.freeze({before,objects,query,batch,digest:digest(batch),beforeDigest:digest(serial(before)),afterDigest:digest(serial(objects)),remoteAuthorized:false,retryAllowed:false});
}
function verifyParkingCatalog(body,after=false){const p=parkingSchemaPlan();return verifyExactCatalog(body,after?p.objects:p.before)}
const {participationLockReadPlan}=require('./app-native-production-participation-lock-schema.cjs');
const {normalize}=require('./app-native-production-apac-migration.cjs');
function parkingReadPlan(after=false){
 const {tables,batch}=participationLockReadPlan(false);
 return {tables,batch:[...batch,...(after?[q('SELECT CASE WHEN '+initialOff+' THEN 1 ELSE 0 END AS default_off')]:[])]};
}
const nat=n=>Number.isSafeInteger(n)&&n>=0;
function verifyParkingRead(body,after=false){
 const {tables,batch}=parkingReadPlan(after),rs=body?.result;
 need(body?.success===true&&(body.errors==null||Array.isArray(body.errors)&&body.errors.length===0)&&Array.isArray(rs)&&rs.length===batch.length,'READ_RESULT');
 let rowsRead=0;
 for(const r of rs){
  need(r?.success===true&&Array.isArray(r.results)&&nat(r.meta?.rows_read)&&r.meta?.rows_written===0,'READ_METRICS');
  rowsRead+=r.meta.rows_read;
 }
 need(rowsRead<24000,'READ_BUDGET');
 const {catalogDigest}=verifyParkingCatalog({success:true,result:[rs[0]]},after);
 const data=tables.map((t,i)=>{
  const rows=normalize(rs[i+1].results);
  need(rows.length<=2000&&rows.every(x=>x.length===t.columns.length),'READ_ROWS');
  return rows;
 });
 if(after)need(json(rs.at(-1).results)===json([{default_off:1}]),'NOT_ALL_OFF');
 return Object.freeze({catalogDigest,dataDigest:digest(data),counts:data.map(x=>x.length),rowsRead});
}
function verifyParkingAck(body,{rowsReadLimit,rowsWrittenLimit}={}){
 const rs=body?.result,len=parkingSchemaPlan().batch.length;
 need(nat(rowsReadLimit)&&rowsReadLimit<50000&&nat(rowsWrittenLimit)&&rowsWrittenLimit<2000,'DDL_BUDGET');
 need(body?.success===true&&(body.errors==null||Array.isArray(body.errors)&&body.errors.length===0)&&Array.isArray(rs)&&rs.length===len,'DDL_RESULT');
 let rowsRead=0,rowsWritten=0;
 for(const [i,r] of rs.entries()){
  const guard=i===0||i===len-1;
  need(r?.success===true&&json(r.results)===json(guard?[{authorized:1}]:[])&&nat(r.meta?.rows_read)&&nat(r.meta?.rows_written)&&(!guard||r.meta.rows_written===0),'DDL_ACK');
  rowsRead+=r.meta.rows_read;rowsWritten+=r.meta.rows_written;
 }
 need(rowsRead<=rowsReadLimit&&rowsWritten<=rowsWrittenLimit,'DDL_BUDGET');
 return Object.freeze({rowsRead,rowsWritten,ddlAcknowledged:true,final:false,retryAllowed:false});
}
module.exports={parkingSchemaPlan,verifyParkingCatalog,initialOff,parkingReadPlan,verifyParkingRead,verifyParkingAck};
