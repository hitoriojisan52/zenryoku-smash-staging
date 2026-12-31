'use strict';
// Fixed atomic four INSERTs. Source records are produced by actual local BFF,
// never copied from a real account, and passed only in-memory.
const crypto=require('node:crypto'),old=require('./ninth-stop-proof.cjs'),seed=require('./seed-session.cjs'),first=require('../t01-transfer-retained/old-stop-proof.cjs');
const fail=x=>{throw Error('T01_DIAGNOSTIC_PLAN_'+x)},sha=x=>crypto.createHash('sha256').update(x).digest('hex'),q=(sql,...params)=>({sql,params:params.map(x=>{if(typeof x==='string'||Number.isSafeInteger(x))return String(x);fail('PARAM');})});
const guard=(condition,...params)=>q("SELECT CASE WHEN ("+condition+") THEN 1 ELSE json_extract('T01_DIAGNOSTIC_SEED_REFUSED','$.abort') END AS authorized",...params);
const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const schemaScope="substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV' AND sql IS NOT NULL";
function schemaGuards(rows,expectedDigest){
 if(!Array.isArray(rows)||rows.length<1||rows.length>300||sha(stable(rows))!==expectedDigest||new Set(rows.map(r=>r.type+'|'+r.name)).size!==rows.length||rows.some(r=>Object.keys(r).sort().join()!=='name,sql,tbl_name,type'||!['table','index','trigger','view'].includes(r.type)||typeof r.name!=='string'||typeof r.tbl_name!=='string'||typeof r.sql!=='string'))fail('SCHEMA');
 const out=[guard("(SELECT COUNT(*) FROM sqlite_master WHERE "+schemaScope+")=CAST(? AS INTEGER) AND NOT EXISTS(SELECT 1 FROM sqlite_master WHERE name='_cf_KV' COLLATE BINARY AND type<>'table')",rows.length)];let chunk=[],offset=0;
 const append=()=>{if(!chunk.length)return;out.push(guard("COALESCE((SELECT json_group_array(json_array(type,name,tbl_name,sql)) FROM (SELECT type,name,tbl_name,sql FROM sqlite_master WHERE "+schemaScope+" ORDER BY type COLLATE BINARY,name COLLATE BINARY LIMIT CAST(? AS INTEGER) OFFSET CAST(? AS INTEGER))), '[]')=json(?) COLLATE BINARY",chunk.length,offset,JSON.stringify(chunk)));offset+=chunk.length;chunk=[];};
 for(const x of rows){const v=[x.type,x.name,x.tbl_name,x.sql];if(Buffer.byteLength(JSON.stringify([...chunk,v]))>50000)append();chunk.push(v);if(Buffer.byteLength(JSON.stringify(chunk))>50000)fail('SCHEMA_CHUNK');}append();return out;
}
const ns=x=>/^[a-z_]+$/.test(x??'');
const countsSql=counts=>guard(Object.keys(old.counts).map(t=>'(SELECT COUNT(*) FROM '+t+')=CAST(? AS INTEGER)').join(' AND '),...Object.keys(old.counts).map(t=>counts[t]));
const marker=guard("EXISTS(SELECT 1 FROM t01_isolated_fixture WHERE singleton=1 AND fixture_id=? COLLATE BINARY AND revision=? COLLATE BINARY) AND NOT EXISTS(SELECT 1 FROM pragma_table_list('zs_app_native_integration_guard') WHERE schema='main' AND name='zs_app_native_integration_guard' COLLATE BINARY AND type IN ('table','virtual','shadow'))",first.OLD.fixtureId,first.OLD.candidate);
function rowGuard(stmt,rows){
 if(!/^SELECT /.test(stmt.sql)||stmt.sql.includes(';')||!Array.isArray(stmt.params)||stmt.params.some(x=>typeof x!=='string')||!Array.isArray(rows)||rows.length!==1)fail('ROW_SCOPE');
 const row=rows[0],cols=Object.keys(row);if(!cols.length||cols.some(x=>!ns(x)))fail('COLUMN');
 // Every prior proof has exactly one row (including count=0). Exact
 // JSON array equality and row count, not a sampled or historical guess.
 const sub=stmt.sql,expr='json_array('+cols.map(x=>'"'+x+'"').join(',')+')';
 return guard('(SELECT COUNT(*) FROM ('+sub+'))=1 AND (SELECT '+expr+' FROM ('+sub+'))=json(?)',...stmt.params,...stmt.params,JSON.stringify(cols.map(c=>row[c])));
}
// Canonical ordered result array proves exactly one row, including all values,
// without repeating the same SELECT or its bound parameters.
function compactRowGuard(stmt,rows){
 if(!/^SELECT /.test(stmt.sql)||stmt.sql.includes(';')||!Array.isArray(stmt.params)||stmt.params.some(x=>typeof x!=='string')||!Array.isArray(rows)||rows.length!==1)fail('ROW_SCOPE');
 const row=rows[0],cols=Object.keys(row);if(!cols.length||cols.some(x=>!ns(x)))fail('COLUMN');
 const expr='json_array('+cols.map(x=>'"'+x+'"').join(',')+')';
 return guard("(SELECT json_group_array("+expr+") FROM ("+stmt.sql+"))=json(?) COLLATE BINARY",...stmt.params,JSON.stringify([cols.map(c=>row[c])]));
}
const idCol={app_auth_browsers:'browser_hash',app_liff_challenges:'challenge_hash',app_liff_sessions:'session_hash',app_session_windows:'browser_hash'};
const integer=new Set(['expires_at','revoked_at','claimed_at','completed_at','started_at','last_used_at']);
function insert(t,r){
 if(!seed.keys.includes(t)||Object.keys(r).sort().join()!==seed.cols[t].slice().sort().join())fail('INSERT_SCOPE');
 const fields=seed.cols[t],bound=[],slots=fields.map(k=>{
 const v=r[k];if(v===null){if(!['revoked_at'].includes(k))fail('NULL');return 'NULL';}
 if(integer.has(k)){if(!Number.isSafeInteger(v))fail('INTEGER');bound.push(v);return 'CAST(? AS INTEGER)';}
 if(typeof v!=='string')fail('TEXT');bound.push(v);return '?';
 });
 return q('INSERT INTO '+t+'('+fields.join(',')+') VALUES('+slots.join(',')+')',...bound);
}
function rowsFromSeed(seedData){return Object.fromEntries(seed.keys.map(t=>[t,seedData.rows[t][0]]));}
function prepare({baselineRows,emptyRows,inventoryRows,expectedInventoryDigest,seedData,actual=true,history=old}){
 if(history!==old&&history!==require('../t01-transfer-business-eleventh/tenth-stop-proof.cjs'))fail('HISTORY_SCOPE');
 if(!Array.isArray(baselineRows)||!Array.isArray(emptyRows)||emptyRows.length!==history.emptyPlan.length||emptyRows.some(x=>x?.length!==1||x[0].n!==0))fail('BASELINE');
 const base=history.verifyBaseline(baselineRows,actual);
 seed.verifySeed(seedData,{started:seedData.started,finished:seedData.finished});
 const r=rowsFromSeed(seedData),authTables=seed.keys,afterCounts={...history.counts};for(const t of authTables)afterCounts[t]++;
 const oldRows=baselineRows.slice(1),rawProof=[...history.rowsPlan,...history.emptyPlan].map((x,i)=>(history===old?rowGuard:compactRowGuard)(x,[...oldRows,...emptyRows][i]));
 const proof=history===old?rawProof:rawProof.reduce((out,x,i)=>{if(i%2===0){const pair=rawProof.slice(i,i+2);out.push(guard(pair.map(y=>'(SELECT authorized FROM ('+y.sql+'))=1').join(' AND '),...pair.flatMap(y=>y.params)));}return out;},[]);
 const noCollision=guard(authTables.map(t=>'(SELECT COUNT(*) FROM '+t+' WHERE '+idCol[t]+'=?)=0').join(' AND ')+" AND (SELECT COUNT(*) FROM app_liff_sessions WHERE access_hash=?)=0",...authTables.map(t=>r[t][idCol[t]]),r.app_liff_sessions.access_hash);
 const newRows=authTables.map(t=>q('SELECT '+seed.cols[t].join(',')+' FROM '+t+' WHERE '+idCol[t]+'=?',r[t][idCol[t]]));
 const newProof=newRows.map((x,i)=>(history===old?rowGuard:compactRowGuard)(x,[r[authTables[i]]]));
 const foreign=authTables.map(t=>guard("(SELECT COUNT(*) FROM pragma_foreign_key_check('"+t+"'))=0"));
 const catalog=schemaGuards(inventoryRows,expectedInventoryDigest);
 const batch=[marker,...catalog,countsSql(history.counts),...proof,noCollision,...authTables.map(t=>insert(t,r[t])),marker,...catalog,countsSql(afterCounts),...proof,...newProof,...foreign];
 if(batch.length>80||Buffer.byteLength(JSON.stringify({batch}))>256*1024||batch.some(x=>x.params.some(v=>Buffer.byteLength(v)>100000))||batch.filter(x=>/^INSERT /.test(x.sql)).length!==4||batch.some(x=>!/^SELECT |^INSERT INTO app_(?:auth_browsers|liff_challenges|liff_sessions|session_windows)\(/.test(x.sql)))fail('BATCH_SCOPE');
 const mutations=batch.map((x,i)=>/^INSERT /.test(x.sql)?i:null).filter(x=>x!==null);
 return {batch,mutations,oldWitnessSha256:sha(JSON.stringify(base)),newWitnessSha256:sha(JSON.stringify(r)),planSha256:sha(JSON.stringify(batch)),newRows,base};
}
function verifyAck(plan,result){
 if(!Array.isArray(result)||result.length!==plan.batch.length)fail('ACK_UNKNOWN_NO_RETRY');
 let read=0,written=0;
 result.forEach((x,i)=>{if(x?.success!==true||!Array.isArray(x.results)||!Number.isSafeInteger(x.meta?.rows_read)||x.meta.rows_read<0||!Number.isSafeInteger(x.meta?.rows_written)||x.meta.rows_written<0)fail('ACK_UNKNOWN_NO_RETRY');
 if(plan.mutations.includes(i)){if(x.meta.changes!==1)fail('ACK_UNKNOWN_NO_RETRY');}else if(x.results.length!==1||x.results[0].authorized!==1||x.meta.rows_written!==0)fail('ACK_UNKNOWN_NO_RETRY');
 read+=x.meta.rows_read;written+=x.meta.rows_written;});
 if(read>10000||written>64)fail('ACK_BUDGET_RECONCILE_NO_RETRY');
 return {logicalInserted:4,physicalRowsWritten:written,rowsRead:read,oldWitnessSha256:plan.oldWitnessSha256,newWitnessSha256:plan.newWitnessSha256,retryAllowed:false};
}
module.exports={prepare,verifyAck};
