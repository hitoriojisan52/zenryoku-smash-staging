#!/usr/bin/env node
'use strict';
// Phase40: synthetic-only export -> NEW temporary D1 -> restore, CAS, rollback.
// No Sheets/Forms, production, ordinary Worker, real members or balances.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {checkIdentity,compare,sourceSQL,fixtureSQL}=require('./d1-phase14-readonly-postcheck.cjs');
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5';
const BASE='zenryoku-smash-staging-d1';
const SOURCE='zenryoku-smash-d1-atomic-fixture-stage';
const TARGET='zenryoku-smash-d1-phase40-restore-stage';
const TABLE='z_phase40_backup_probe';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const DATA=[{probe_id:'P40-FAKE-A',payload:'fictional-A',version:0},
            {probe_id:'P40-FAKE-B',payload:'fictional-B',version:0}];
const DDL='CREATE TABLE IF NOT EXISTS '+TABLE+' (probe_id TEXT PRIMARY KEY NOT NULL, payload TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 0 CHECK(version >= 0))';
const INSERT='INSERT OR IGNORE INTO '+TABLE+'(probe_id,payload,version) VALUES(?,?,?)';
const STRICT_INSERT='INSERT INTO '+TABLE+'(probe_id,payload,version) VALUES(?,?,?)';
const READ='SELECT probe_id,payload,version FROM '+TABLE+' ORDER BY probe_id';
const CAS='UPDATE '+TABLE+' SET version=version+1 WHERE probe_id=? AND version=0';
let remoteCalls=0;
function envGuard(e){
  assert.equal(e.GITHUB_REPOSITORY,'hitoriojisan52/zenryoku-smash-staging');
  assert.equal(e.GITHUB_REF,'refs/heads/main');
  assert.equal(e.GITHUB_EVENT_NAME,'push');
  assert.equal(e.D1_STAGE_ACCOUNT_ID,ACCOUNT);
  assert.equal(e.CLOUDFLARE_ACCOUNT_ID,ACCOUNT);
  assert.match(e.D1_STAGE_DATABASE_ID||'',UUID);
  assert.ok(typeof e.D1_STAGE_API_TOKEN==='string'&&e.D1_STAGE_API_TOKEN.length>20);
  return e.D1_STAGE_DATABASE_ID.toLowerCase();
}
function identity(list,baseId,withTarget=false){
  assert.equal(list.length,withTarget?3:2,'WRONG_DATABASE_COUNT');
  const source=checkIdentity(list.filter(x=>x.name!==TARGET),baseId);
  if(withTarget){
    const matches=list.filter(x=>x.name===TARGET);
    assert.equal(matches.length,1);
    assert.match(matches[0].uuid,UUID);
    assert.notEqual(matches[0].uuid.toLowerCase(),baseId);
    assert.notEqual(matches[0].uuid.toLowerCase(),source);
  } else assert.ok(!list.some(x=>x.name===TARGET));
  return source;
}
function syntheticRows(rows){assert.deepEqual(rows,DATA,'NON_SYNTHETIC_PROBE');}
function filterExport(sql){
  assert.ok(typeof sql==='string'&&sql.length>30&&sql.length<100000,'DUMP_SIZE');
  assert.ok(sql.includes(TABLE),'TABLE_NOT_DUMPED');
  assert.doesNotMatch(sql,/\b(DROP|DELETE|UPDATE|REPLACE|ATTACH|DETACH|ALTER|VACUUM|members|practices|payments|ledger_rows|operation_audit|d1_migrations)\b/i);
  const tables=[...sql.matchAll(/\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?["']?([a-z0-9_]+)/gi)].map(x=>x[1].toLowerCase());
  assert.deepEqual(tables,[TABLE],'OTHER_TABLE_IN_DUMP');
  const cleaned=sql.replace(/^\s*(?:BEGIN(?:\s+TRANSACTION)?|COMMIT|END)\s*;\s*$/gmi,'');
  assert.doesNotMatch(cleaned,/\b(BEGIN|COMMIT|ROLLBACK)\s*;/i);
  return cleaned;
}
async function api(method,suffix,token,body){
  const isList=suffix==='/d1/database?per_page=100&page=1';
  const isCreate=suffix==='/d1/database'&&body?.name===TARGET;
  const isDb=/^\/d1\/database\/[0-9a-f-]{36}$/.test(suffix);
  const isQuery=/^\/d1\/database\/[0-9a-f-]{36}\/query$/.test(suffix);
  assert.ok((method==='GET'&&(isList||isDb))||(method==='POST'&&(isCreate||isQuery))||
    (method==='DELETE'&&isDb),'DISALLOWED_ENDPOINT');
  assert.ok(++remoteCalls<=50,'CALL_BUDGET');
  const res=await fetch('https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+suffix,{
    method,redirect:'error',signal:AbortSignal.timeout(25000),
    headers:{Authorization:'Bearer '+token,Accept:'application/json',...(body?{'content-type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{})
  });
  let json;try{json=await res.json()}catch(_){}
  assert.ok(res.ok&&json?.success===true,'CLOUDFLARE_REQUEST_FAILED');
  return json;
}
async function list(token){
  const x=await api('GET','/d1/database?per_page=100&page=1',token);
  assert.ok(Array.isArray(x.result)&&!(x.result_info?.total_pages>1));
  return x.result;
}
async function query(token,id,sql,params=[],batch=null){
  assert.match(id,UUID);
  assert.ok([sourceSQL(),fixtureSQL(),READ,DDL,INSERT,STRICT_INSERT,CAS,
    "SELECT COUNT(*) AS n FROM members WHERE member_id LIKE 'fake-member-%' AND line_user_id LIKE 'fake-line-%'"].includes(sql)||batch!==null,'SQL_NOT_ALLOWLISTED');
  if(batch!==null)assert.deepEqual(batch.map(x=>x.sql),[INSERT,STRICT_INSERT]);
  const body=batch===null?{sql,params}:{batch};
  const result=await api('POST','/d1/database/'+id+'/query',token,body);
  if(!Array.isArray(result.result)||result.result.some(x=>x?.success!==true))
    throw new Error('SQL_STATEMENT_NOT_COMMITTED');
  return result;
}
function rows(reply){assert.equal(reply.result?.length,1);assert.equal(reply.result[0].success,true);return reply.result[0].results;}
function cfg(dir,db,id) {
  assert.ok(db===SOURCE||db===TARGET);
  assert.match(id,UUID);
  const p=path.join(dir,db+'.json');
  fs.writeFileSync(p,JSON.stringify({name:'zenryoku-smash-d1-phase40-cli',
    compatibility_date:'2026-11-16',
    d1_databases:[{binding:'P40_D1',database_name:db,database_id:id}]}),{mode:0o600});
  return p;
}
function wrangler(args){
  try {execFileSync('npx',['--yes','wrangler@4',...args],
    {encoding:'utf8',timeout:140000,stdio:['ignore','pipe','pipe']});}
  catch(_){throw Error('WRANGLER_EXPORT_OR_IMPORT_FAILED');}
}
function summary(line){
  if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
    '- '+line+'\n');
}
async function run(e=process.env){
  const base=envGuard(e),token=e.D1_STAGE_API_TOKEN;
  let made=null,dir=null,verified=false,cleaned=false,phase='BEFORE_PREFLIGHT';
  try{
    phase='READ_ONLY_PREFLIGHT';
    const before=await list(token),source=identity(before,base);
    phase='FINAL_SOURCE_PROTECTION';
    compare(rows(await query(token,base,sourceSQL()))[0],
      rows(await query(token,source,fixtureSQL()))[0]);
    const fake=rows(await query(token,source,
      "SELECT COUNT(*) AS n FROM members WHERE member_id LIKE 'fake-member-%' AND line_user_id LIKE 'fake-line-%'"));
    assert.equal(Number(fake[0].n),1,'MEMBERS_ARE_NOT_SYNTHETIC');
    // Only write two deterministic synthetic rows to a separately named source probe table.
    phase='PROBE_SQL';
    await query(token,source,DDL);
    for(const x of DATA)await query(token,source,INSERT,[x.probe_id,x.payload,x.version]);
    const snapshot=rows(await query(token,source,READ));
    syntheticRows(snapshot);
    dir=fs.mkdtempSync(path.join(e.RUNNER_TEMP||os.tmpdir(),'d1-p40-'));
    const srcCfg=cfg(dir,SOURCE,source),backup=path.join(dir,'backup.sql');
    phase='REMOTE_EXPORT';
    wrangler(['d1','export',SOURCE,'--remote','--table',TABLE,'--output',backup,
      '--config',srcCfg,'--skip-confirmation']);
    const dump=fs.readFileSync(backup,'utf8');
    phase='EXPORT_CONTENT_GUARD';
    const importSQL=filterExport(dump);
    const digest=createHash('sha256').update(dump).digest('hex');
    const importFile=path.join(dir,'restore.sql');
    fs.writeFileSync(importFile,importSQL,{mode:0o600});
    identity(await list(token),base);
    phase='TEMP_DB_CREATE';
    const created=await api('POST','/d1/database',token,{name:TARGET});
    assert.equal(created.result?.name,TARGET);
    assert.match(created.result?.uuid||'',UUID);
    made=created.result.uuid.toLowerCase();
    assert.notEqual(made,base);assert.notEqual(made,source);
    const detail=await api('GET','/d1/database/'+made,token);
    assert.equal(detail.result?.name,TARGET);
    identity(await list(token),base,true);
    phase='REMOTE_RESTORE';
    wrangler(['d1','execute',TARGET,'--remote','--file',importFile,
      '--config',cfg(dir,TARGET,made)]);
    phase='RESTORED_ROW_PARITY';
    assert.deepEqual(rows(await query(token,made,READ)),snapshot,'RESTORED_ROWS_DIFFER');
    phase='CONCURRENT_CAS';
    const r=await Promise.all([
      query(token,made,CAS,[DATA[0].probe_id]),
      query(token,made,CAS,[DATA[0].probe_id])
    ]);
    assert.deepEqual(r.map(x=>Number(x.result?.[0]?.meta?.changes)).sort(),[0,1],'CAS_FAILED');
    phase='CAS_POSTCHECK';
    const afterCAS=rows(await query(token,made,READ));
    assert.deepEqual(afterCAS,[{...DATA[0],version:1},DATA[1]]);
    phase='INVALID_BATCH_ROLLBACK';
    let failed=false;
    try{await query(token,made,INSERT,[],[
      {sql:INSERT,params:['P40-FAKE-FAIL','fictional',0]},
      {sql:STRICT_INSERT,params:['P40-FAKE-BAD','fictional',-1]}
    ])}catch(_){failed=true}
    assert.equal(failed,true,'INVALID_BATCH_NOT_REJECTED');
    assert.deepEqual(rows(await query(token,made,READ)),afterCAS,'BATCH_NOT_ROLLED_BACK');
    compare(rows(await query(token,base,sourceSQL()))[0],
      rows(await query(token,source,fixtureSQL()))[0]);
    syntheticRows(rows(await query(token,source,READ)));
    phase='COMPLETE';
    verified=true;
    console.log('PHASE40_REMOTE_PASS: backup, fresh D1 restore, exact snapshot, CAS 1 winner, failed batch rollback');
    summary('PASS: two synthetic-only records exported from isolated fixture and restored into NEW isolated D1');
    summary('PASS: same rows; real REST CAS single winner; REST failed batch fully rolled back');
    summary('Synthetic-only SQL SHA256 '+digest+' (ephemeral runner storage only; not an archival backup)');
  }catch(_){
    console.log('PHASE40_SAFE_STAGE_FAILURE: '+phase);
    throw new Error('REMOTE_STAGE_FAILED_'+phase);
  }finally{
    // Delete ONLY database created in this process, identity-checked again.
    if(made){
      try {
        assert.match(made,UUID);assert.notEqual(made,base);
        const actual=await api('GET','/d1/database/'+made,token);
        assert.equal(actual.result?.name,TARGET,'CLEANUP_OWNERSHIP_MISMATCH');
        await api('DELETE','/d1/database/'+made,token);
        identity(await list(token),base);
        cleaned=true;
        console.log('PHASE40_TEMP_RESTORE_DATABASE_CLEANED: source fixture and original retained');
        summary('PASS: disposable restore DB removed after exact UUID/name verification');
      }catch(_){console.log('PHASE40_CLEANUP_FAILED: do not rerun; inspect isolated temporary DB');process.exitCode=1;}
    }
    if(dir)fs.rmSync(dir,{recursive:true,force:true});
  }
  assert.equal(verified&&cleaned,true,'PHASE40_VERIFICATION_INCOMPLETE');
}
function selfTest(){
  const x='11111111-2222-4333-8444-555555555555';
  const y='22222222-2222-4333-8444-555555555555';
  const z='33333333-2222-4333-8444-555555555555';
  assert.equal(identity([{name:BASE,uuid:x},{name:SOURCE,uuid:y}],x),y);
  assert.equal(identity([{name:BASE,uuid:x},{name:SOURCE,uuid:y},{name:TARGET,uuid:z}],x,true),y);
  assert.throws(()=>identity([{name:BASE,uuid:x},{name:SOURCE,uuid:y},{name:TARGET,uuid:z}],x));
  syntheticRows(DATA);
  assert.throws(()=>syntheticRows([{probe_id:'REAL',payload:'oops',version:0}]));
  const sql='BEGIN TRANSACTION;\nCREATE TABLE '+TABLE+'(probe_id TEXT);\nINSERT INTO '+TABLE+" VALUES('fictional');\nCOMMIT;";
  assert.ok(!filterExport(sql).includes('COMMIT;'));
  assert.throws(()=>filterExport(sql+'DELETE FROM members;'));
  assert.throws(()=>filterExport(sql+'CREATE TABLE members(id TEXT);'));
  assert.throws(()=>envGuard({}));
  assert.ok(STRICT_INSERT.startsWith('INSERT INTO '));
  assert.ok(!STRICT_INSERT.includes('OR IGNORE'));
  assert.deepEqual([INSERT,STRICT_INSERT].map(s=>s.includes('OR IGNORE')),[true,false]);
  console.log('PASS Phase40 offline: target identity, synthetic-only dump, no legacy, cleanup guard');
}
if(require.main===module) {
  if(process.argv[2]==='self-test')selfTest();
  else if(process.argv[2]==='run')run().catch(_=>{
    console.log('PHASE40_REMOTE_BLOCKED_OR_FAILED: no production or Sheets changes');
    process.exitCode=1;
  });else process.exitCode=1;
}
module.exports={identity,filterExport,syntheticRows,envGuard};
