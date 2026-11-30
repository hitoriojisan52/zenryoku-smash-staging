'use strict';
// Candidate only. Produces a fixed D1 query batch, never opens a connection.
// The caller must establish a separately approved, exclusive cutover first.
const fs=require('node:fs'),{createHash}=require('node:crypto'),{DatabaseSync}=require('node:sqlite');
const w=require('./tournament-entry-deployment-witness.cjs');
const schemaFile=require('node:path').resolve(__dirname,'../d1-staging/app-native/tournament-entry-schema-candidate.sql');
const fail=reason=>{throw Error('ENTRY_UPGRADE_'+reason);};
const hash=s=>createHash('sha256').update(s).digest('hex');
// Let SQLite itself identify a complete statement (including trigger bodies,
// comments and quoted semicolons). Parse/execute against an isolated empty
// schema because later statements depend on earlier DDL. Never a live DB.
function migrationStatements(){
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('PRAGMA foreign_keys=ON; CREATE TABLE members(member_id TEXT PRIMARY KEY,line_user_id TEXT,active INTEGER,is_admin INTEGER)');
  db.exec(fs.readFileSync(schemaFile,'utf8'));
  let rest=w.migrationSql();const out=[];
  db.exec('BEGIN');
  while(rest.trim()){
   const stmt=db.prepare(rest),sql=stmt.sourceSQL;
   if(typeof sql!=='string'||!sql.length||!rest.startsWith(sql)||!sql.trimEnd().endsWith(';'))fail('SQL_BOUNDARY');
   // The fixed migrations must consist solely of DDL, copy INSERTs and
   // invariant SELECTs. No transaction controls, PRAGMA or attached DBs.
   const leading=sql.replace(/^(?:\s|--[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/)+/,'');
   if(!/^(?:SELECT\b|ALTER TABLE\b|CREATE (?:TABLE|INDEX|TRIGGER|VIEW)\b|INSERT INTO\b|DROP (?:TABLE|TRIGGER)\b)/i.test(leading))fail('SQL_SCOPE');
   stmt.all();out.push(sql.trim());rest=rest.slice(sql.length);
  }
  db.exec('COMMIT');
  const read=s=>db.prepare(s).all();
  if(w.entrySchemaState(read)!=='current')fail('LOCAL_SCHEMA');
  return out;
 }finally{db.close();}
}
// Exact definitions are compared inside the same transaction, not in an
// earlier request. Only the entry namespace is inspected; no business dump.
function schemaGuard(version){
 const expected=w.expectedEntrySchema(version);
 return {sql:`WITH expected AS MATERIALIZED (SELECT json_extract(value,'$[0]') AS type,json_extract(value,'$[1]') AS name,json_extract(value,'$[2]') AS tbl_name,json_extract(value,'$[3]') AS sql FROM json_each(?)), actual AS MATERIALIZED (SELECT type,name,tbl_name,CASE WHEN substr(trim(sql),-1)=';' THEN substr(trim(sql),1,length(trim(sql))-1) ELSE trim(sql) END AS sql FROM sqlite_master WHERE name GLOB 'app_entry_*' AND type IN ('table','index','trigger','view')) SELECT CASE WHEN NOT EXISTS(SELECT * FROM expected EXCEPT SELECT * FROM actual) AND NOT EXISTS(SELECT * FROM actual EXCEPT SELECT * FROM expected) THEN 1 ELSE json_extract('ENTRY_SCHEMA_${version.toUpperCase()}_DRIFT','$.abort') END AS authorized`,params:[JSON.stringify(expected)]};
}
const zeroGuard=(sql,tag)=>({sql:`SELECT CASE WHEN (SELECT bad FROM (${sql}))=0 THEN 1 ELSE json_extract('ENTRY_${tag}_MISMATCH','$.abort') END AS authorized`,params:[]});
function entryUpgradeBatchPlan(){
 const legacy=schemaGuard('legacy'),current=schemaGuard('current');
 const body=migrationStatements().map(sql=>({sql,params:[]}));
 const batch=[legacy,...body,current,zeroGuard(w.currentClaimsMismatchSql,'CLAIMS'),zeroGuard(w.scheduleMismatchSql,'SCHEDULE'),zeroGuard(w.rewardMismatchSql,'REWARD')];
 // D1 statement size limit. Bound schema JSON remains a single parameter per
 // guard; this is one batch, not individual requests.
 if(batch.some(s=>Buffer.byteLength(s.sql)>100000||s.params.length>100||s.params.some(p=>Buffer.byteLength(p)>100000)))fail('SQL_LIMIT');
 const proof=[];batch.forEach((s,i)=>{if(i===0||i>body.length)proof.push([i,'authorized']);else if(/\bAS migration_guard\s*;\s*$/i.test(s.sql))proof.push([i,'migration_guard']);else if(/\bAS copy_guard\s*;\s*$/i.test(s.sql))proof.push([i,'copy_guard']);});
 if(proof.length!==7)fail('PROOF_SHAPE');
 return Object.freeze({batch:Object.freeze(batch.map(s=>Object.freeze({sql:s.sql,params:Object.freeze(s.params)}))),proof:Object.freeze(proof.map(p=>Object.freeze(p))),migrationCount:body.length,sha256:hash(JSON.stringify(batch))});
}
// Only a complete ordered D1 query response with all proofs is success.
// A timeout, malformed response, or missing result is UNKNOWN, not permission
// to resubmit. Read-only reconciliation and separate recovery approval required.
function verifyEntryUpgradeBatchResponse(plan,response){
 if(!plan||hash(JSON.stringify(plan.batch))!==plan.sha256||response?.success!==true||!Array.isArray(response.result)||response.result.length!==plan.batch.length||response.result.some(r=>r?.success!==true||!Array.isArray(r.results)))fail('RESULT_UNKNOWN');
 for(const [i,key] of plan.proof){const rows=response.result[i].results;if(rows.length!==1||rows[0]?.[key]!==1)fail('RESULT_UNKNOWN');}
 return {status:'batch_confirmed',statements:plan.batch.length,sha256:plan.sha256};
}
// Transport only, deliberately not a standalone command. The existing stage
// deployment orchestrator must first establish the approved target, exact
// revision, quota, exclusive cutover and durable recovery point. This module
// cannot establish any of those facts. No default network implementation.
function createEntryUpgradeTransport(c,fetcher){
 if(!/^[a-f0-9]{32}$/i.test(c?.account||'')||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(c?.id||'')||typeof c.d1Token!=='string'||!/^[^\s]{20,500}$/.test(c.d1Token)||typeof fetcher!=='function')fail('TRANSPORT_SCOPE');
 const endpoint='https://api.cloudflare.com/client/v4/accounts/'+c.account+'/d1/database/'+c.id+'/query',token=c.d1Token;
 const canonical=entryUpgradeBatchPlan();let attempted=false;
 return async function send(plan){
  if(attempted)fail('ALREADY_ATTEMPTED_NO_RETRY');
  if(!plan||plan.sha256!==canonical.sha256||JSON.stringify(plan.batch)!==JSON.stringify(canonical.batch)||JSON.stringify(plan.proof)!==JSON.stringify(canonical.proof)||plan.migrationCount!==canonical.migrationCount)fail('PLAN_MISMATCH');
  // Once a request can have reached the server, even a local timeout must
  // not be treated as permission to retry. Across processes the caller must
  // also maintain the existing approval/attempt fence and reconcile state.
  attempted=true;
  let response,body;
  try{
   response=await fetcher(endpoint,{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({batch:canonical.batch}),signal:AbortSignal.timeout(30000)});
   if(response?.ok!==true||response.redirected!==false)fail('RESULT_UNKNOWN');
   body=await response.json();
  }catch{fail('RESULT_UNKNOWN');}
  if(body?.errors!==undefined&&(!Array.isArray(body.errors)||body.errors.length))fail('RESULT_UNKNOWN');
  const proof=verifyEntryUpgradeBatchResponse(canonical,body);
  // Metadata from this exact response, no extra query, no SQL, values or
  // credentials in diagnostics. Missing values never count as zero.
  const sum=key=>{let n=0;for(const r of body.result){const v=r.meta?.[key];if(!Number.isSafeInteger(v)||v<0||!Number.isSafeInteger(n+v))return null;n+=v;}return n;};
  return {...proof,rowsRead:sum('rows_read'),rowsWritten:sum('rows_written')};
 };
}
module.exports={entryUpgradeBatchPlan,verifyEntryUpgradeBatchResponse,createEntryUpgradeTransport};
