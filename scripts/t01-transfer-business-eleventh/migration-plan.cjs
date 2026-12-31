'use strict';
// Pure bounded one-DDL plan. This module never executes SQL against any service.
// Consumer must pin the protected private-only environment, old ten-version
// stop log, exclusive first-use permit, primary data and free-tier proofs.
const crypto=require('node:crypto'),path=require('node:path'),ten=require('./tenth-stop-proof.cjs');
const first=require(path.resolve(__dirname,'../t01-transfer-retained/old-stop-proof.cjs'));
const sha=x=>crypto.createHash('sha256').update(x).digest('hex'),fail=x=>{throw Error('T01_R11_MIGRATION_'+x+'_NO_RETRY')},stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const OLD='6e85c21b9ed09efc38505f1a5eb5634fc125b95ebb0693fadd2a64dace7cff2e',NEW='37128732279901e7d88c4511ba39b4c8209a2659ed9065d90ca0318a92cc6b3c';
const trigger="CREATE TRIGGER app_entry_upload_expire_payload AFTER UPDATE OF state ON app_entry_upload_sets\nWHEN OLD.state='open' AND NEW.state='expired'\nBEGIN\n DELETE FROM app_entry_upload_proofs WHERE upload_id=NEW.upload_id;\n DELETE FROM app_entry_upload_chunks WHERE upload_id=NEW.upload_id;\nEND";
const scope="substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV' AND sql IS NOT NULL",inventorySql="SELECT type,name,tbl_name,sql FROM sqlite_master WHERE "+scope+" ORDER BY type COLLATE BINARY,name COLLATE BINARY";
const q=(sql,...params)=>({sql,params:params.map(x=>{if(typeof x==='string'||Number.isSafeInteger(x))return String(x);fail('PARAM');})});
const guard=(condition,...params)=>q("SELECT CASE WHEN ("+condition+") THEN 1 ELSE json_extract('T01_R11_MIGRATION_REFUSED','$.abort') END AS authorized",...params);
const marker=guard("EXISTS(SELECT 1 FROM t01_isolated_fixture WHERE singleton=1 AND fixture_id=? COLLATE BINARY AND revision=? COLLATE BINARY) AND NOT EXISTS(SELECT 1 FROM pragma_table_list('zs_app_native_integration_guard') WHERE schema='main' AND name='zs_app_native_integration_guard' COLLATE BINARY AND type IN ('table','virtual','shadow'))",first.OLD.fixtureId,first.OLD.candidate);
function catalog(rows,digest,count){
 if(!Array.isArray(rows)||rows.length!==count||sha(stable(rows))!==digest||new Set(rows.map(r=>r.type+'|'+r.name)).size!==rows.length||rows.some(r=>Object.keys(r).sort().join()!=='name,sql,tbl_name,type'||!['table','index','trigger','view'].includes(r.type)||typeof r.name!=='string'||typeof r.tbl_name!=='string'||typeof r.sql!=='string'))fail('SCHEMA');
 const out=[guard("(SELECT COUNT(*) FROM sqlite_master WHERE "+scope+")=CAST(? AS INTEGER) AND NOT EXISTS(SELECT 1 FROM sqlite_master WHERE name='_cf_KV' COLLATE BINARY AND type<>'table')",count)];let chunk=[],offset=0;
 function append(){if(!chunk.length)return;out.push(guard("COALESCE((SELECT json_group_array(json_array(type,name,tbl_name,sql)) FROM (SELECT type,name,tbl_name,sql FROM sqlite_master WHERE "+scope+" ORDER BY type COLLATE BINARY,name COLLATE BINARY LIMIT CAST(? AS INTEGER) OFFSET CAST(? AS INTEGER))), '[]')=json(?) COLLATE BINARY",chunk.length,offset,JSON.stringify(chunk)));offset+=chunk.length;chunk=[];}
 for(const x of rows){const v=[x.type,x.name,x.tbl_name,x.sql];if(Buffer.byteLength(JSON.stringify([...chunk,v]))>50000)append();chunk.push(v);if(Buffer.byteLength(JSON.stringify(chunk))>50000)fail('SCHEMA_CHUNK');}append();return out;
}
const countGuard=guard(Object.keys(ten.counts).map(t=>'(SELECT COUNT(*) FROM '+t+')=CAST(? AS INTEGER)').join(' AND '),...Object.values(ten.counts));
const fk=guard("(SELECT COUNT(*) FROM pragma_foreign_key_check)=0");
function rowGuard(stmt,rows){
 if(!/^SELECT /.test(stmt.sql)||stmt.sql.includes(';')||!Array.isArray(stmt.params)||stmt.params.some(x=>typeof x!=='string')||!Array.isArray(rows)||rows.length!==1)fail('ROW_SCOPE');
 const row=rows[0],cols=Object.keys(row);if(!cols.length||cols.some(x=>!(/^[a-z_]+$/.test(x))))fail('COLUMN');
 const expr='json_array('+cols.map(x=>'"'+x+'"').join(',')+')';
 return guard('(SELECT COUNT(*) FROM ('+stmt.sql+'))=1 AND (SELECT '+expr+' FROM ('+stmt.sql+'))=json(?) COLLATE BINARY',...stmt.params,...stmt.params,JSON.stringify(cols.map(c=>row[c])));
}
function prepare({inventoryRows,baselineRows,emptyRows,actual=true,now=Date.now()}){
 if(!Array.isArray(emptyRows)||emptyRows.length!==ten.emptyPlan.length||emptyRows.some(x=>x?.length!==1||x[0].n!==0))fail('EMPTY');
 const base=ten.verifyBaseline(baselineRows,actual);if(!Number.isSafeInteger(now)||now<Math.max(base.expiresAt,base.ninthExpiresAt,base.tenthExpiresAt)*1000+15000)fail('EXPIRED_WINDOW');
 const pre=catalog(inventoryRows,OLD,209),newRows=[...inventoryRows,{type:'trigger',name:'app_entry_upload_expire_payload',tbl_name:'app_entry_upload_sets',sql:trigger}].sort((a,b)=>a.type<b.type?-1:a.type>b.type?1:a.name<b.name?-1:a.name>b.name?1:0),post=catalog(newRows,NEW,210);
 const proof=[...ten.rowsPlan,...ten.emptyPlan].map((x,i)=>rowGuard(x,[...baselineRows.slice(1),...emptyRows][i]));
 const batch=[marker,...pre,countGuard,...proof,fk,q(trigger),marker,...post,countGuard,...proof,fk],mutation=1+pre.length+1+proof.length+1;
 if(batch.length>100||Buffer.byteLength(JSON.stringify({batch}))>256*1024||batch.some(x=>x.params.some(v=>Buffer.byteLength(v)>100000))||batch.filter(x=>!/^SELECT /.test(x.sql)).length!==1||batch[mutation].sql!==trigger||batch[mutation].params.length)fail('BATCH_SCOPE');
 return {batch,mutation,newInventoryRows:newRows,oldWitnessSha256:sha(JSON.stringify(base)),planSha256:sha(JSON.stringify(batch)),oldSchema:OLD,newSchema:NEW};
}
function verifyAck(plan,result){
 if(!Array.isArray(result)||result.length!==plan.batch.length)fail('ACK_UNKNOWN');
 let read=0,written=0;for(const [i,x] of result.entries()){
  if(x?.success!==true||!Array.isArray(x.results)||!Number.isSafeInteger(x.meta?.rows_read)||x.meta.rows_read<0||!Number.isSafeInteger(x.meta?.rows_written)||x.meta.rows_written<0)fail('ACK_UNKNOWN');
  if(i===plan.mutation){if(x.results.length!==0||x.meta.changes!==0)fail('ACK_UNKNOWN');}
  else if(x.results.length!==1||x.results[0].authorized!==1||x.meta.rows_written!==0)fail('ACK_UNKNOWN');
  read+=x.meta.rows_read;written+=x.meta.rows_written;
 }
 if(read>15000||written>64)fail('ACK_BUDGET');
 return {definitionsAdded:1,logicalBusinessWrites:0,rowsRead:read,physicalRowsWritten:written,oldWitnessSha256:plan.oldWitnessSha256,planSha256:plan.planSha256,retryAllowed:false};
}
module.exports={OLD,NEW,trigger,inventorySql,prepare,verifyAck};
