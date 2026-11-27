'use strict';
// Candidate only. The old migration remains immutable. Atomic D1 batch required;
// no table rebuild, no foreign-key disabling and no business value changes.
const fs=require('node:fs'),path=require('node:path');
const schemaSql="SELECT sql FROM sqlite_master WHERE type='table' AND name='ledger_rows'";
const triggerSql="SELECT name,sql FROM sqlite_master WHERE type='trigger' AND instr(lower(sql),'income_yen')>0 ORDER BY name";
const normalize=s=>String(s).replace(/\s+/g,' ').replace(/ IF NOT EXISTS /ig,' ').trim().replace(/;$/,'');
const oldCheck='CHECK(income_yen >= 0)',newCheck="CHECK(income_yen>=0 OR kind='practice')";
const oldColumn="income_yen INTEGER NOT NULL DEFAULT 0 "+oldCheck;
const newColumn="income_yen INTEGER NOT NULL DEFAULT 0 "+newCheck;
function schemaState(rows){
 if(!Array.isArray(rows)||rows.length!==1||typeof rows[0].sql!=='string')throw Error('SIGNED_COLLECTION_SCHEMA_UNKNOWN');
 const sql=normalize(rows[0].sql);
 if(sql.includes('legacy_income_yen'))throw Error('SIGNED_COLLECTION_SCHEMA_PARTIAL');
 if(sql.includes(oldColumn)&&!sql.includes(newColumn))return 'legacy';
 if(sql.includes(newColumn)&&!sql.includes(oldColumn))return 'signed';
 throw Error('SIGNED_COLLECTION_SCHEMA_UNKNOWN');
}
const root=path.resolve(__dirname,'..');
const sources=['d1-staging/phase38/app-native-candidate.sql','d1-staging/app-native/schedule-confirm-guards-candidate.sql','d1-staging/app-native/schedule-auto-guards-candidate.sql'];
const expectedNames=['tr_p38_opening_amount_insert','tr_p38_opening_amount_update','tr_app_native_schedule_confirm_guard','tr_app_native_auto_audit_guard'];
function expectedTriggers(){
 const defs=new Map();
 for(const file of sources){const raw=fs.readFileSync(path.join(root,file),'utf8');for(const m of raw.matchAll(/CREATE TRIGGER (?:IF NOT EXISTS )?(\w+)[\s\S]*?END;/g)){if(expectedNames.includes(m[1]))defs.set(m[1],normalize(m[0]));}}
 if(defs.size!==expectedNames.length)throw Error('SIGNED_COLLECTION_SOURCE_TRIGGERS');
 return defs;
}
const snapshotSql="SELECT json_group_array(json_array(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,confirmed_by,kind,practice_id,status,version,adjustment_yen,item,payee,receipt_file_id,created_by_member_id,publish_operation_id)) AS payload FROM (SELECT * FROM ledger_rows ORDER BY row_id)";
function plan(rows,triggers,snapshot){
 if(schemaState(rows)!=='legacy')throw Error('SIGNED_COLLECTION_ALREADY_OR_UNKNOWN');
 if(typeof snapshot!=='string'||Buffer.byteLength(snapshot)>64000||!Array.isArray(JSON.parse(snapshot)))throw Error('SIGNED_COLLECTION_SNAPSHOT_SCOPE');
 const defs=expectedTriggers();
 if(!Array.isArray(triggers)||triggers.length<3||triggers.length>4||new Set(triggers.map(t=>t.name)).size!==triggers.length||expectedNames.slice(0,3).some(n=>!triggers.some(t=>t.name===n))||triggers.some(t=>!defs.has(t.name)||normalize(t.sql)!==defs.get(t.name)))throw Error('SIGNED_COLLECTION_TRIGGER_SCOPE');
 const q=(sql,...params)=>({sql,params});
 const guard=(condition,...params)=>q("SELECT CASE WHEN ("+condition+") THEN 1 ELSE json_extract('SIGNED_COLLECTION_MIGRATION_GUARD','$.ok') END AS authorized",...params);
 const names=triggers.map(t=>t.name);
 return [
 guard("EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='ledger_rows' AND sql=?) AND (SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND instr(lower(sql),'income_yen')>0)=? AND NOT EXISTS(SELECT 1 FROM ledger_rows WHERE typeof(income_yen)<>'integer' OR income_yen<0)",rows[0].sql,triggers.length),
 ...triggers.map(t=>guard("EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND name=? AND sql=?)",t.name,t.sql)),
 guard('('+snapshotSql+')=?',snapshot),
 ...names.map(n=>q('DROP TRIGGER '+n)),
 q('ALTER TABLE ledger_rows RENAME COLUMN income_yen TO legacy_income_yen'),
 q('ALTER TABLE ledger_rows ADD COLUMN '+newColumn),
 // Opening is immutable and zero; do not update it. Pending receipt guards
 // intentionally remain active and cause the complete transaction to roll back.
 q('UPDATE ledger_rows SET income_yen=legacy_income_yen WHERE legacy_income_yen<>0'),
 guard('NOT EXISTS(SELECT 1 FROM ledger_rows WHERE income_yen IS NOT legacy_income_yen)'),
 q('ALTER TABLE ledger_rows DROP COLUMN legacy_income_yen'),
 ...triggers.map(t=>q(t.sql)),
 guard('('+snapshotSql+')=?',snapshot),
 guard("(SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND instr(lower(sql),'income_yen')>0)=? AND EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='ledger_rows' AND instr(sql,?)>0 AND instr(sql,'legacy_income_yen')=0)",triggers.length,newCheck),
 ...triggers.map(t=>guard("EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND name=? AND sql=?)",t.name,t.sql))
 ];
}
function request(env){
 const value=env.ZS_APP_STAGE_SIGNED_COLLECTION||'';
 if(!value)return false;
 if(value!=='20261128-signed-collection-approved'||env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_REPOSITORY!=='hitoriojisan52/zenryoku-smash-staging')throw Error('SIGNED_COLLECTION_ACTIVATION_SCOPE');
 return true;
}
async function execute(c,batch,fetcher=fetch){
 let response,body;
 try{response=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+c.account+'/d1/database/'+c.id+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+c.d1Token,'content-type':'application/json'},body:JSON.stringify({batch}),signal:AbortSignal.timeout(30000)});body=await response.json();}catch{throw Error('SIGNED_COLLECTION_RESULT_UNKNOWN');}
 if(!response.ok||response.redirected||body?.success!==true||!Array.isArray(body.result)||body.result.length!==batch.length||body.result.some(x=>x?.success!==true))throw Error('SIGNED_COLLECTION_RESULT_UNKNOWN');
}
module.exports={schemaSql,triggerSql,snapshotSql,schemaState,plan,request,execute};
