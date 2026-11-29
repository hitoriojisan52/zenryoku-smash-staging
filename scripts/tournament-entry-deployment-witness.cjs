'use strict';
// Read-only deployment preflight. No credentials, network, or migration runner.
const fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const schemaFile=path.resolve(__dirname,'../d1-staging/app-native/tournament-entry-schema-candidate.sql');
const namespaceSql="SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name GLOB 'app_entry_*' AND type IN ('table','index','trigger','view') ORDER BY type,name";
const fail=reason=>{throw Error('ENTRY_DEPLOYMENT_'+reason);};
function definitions(rows){
 if(!Array.isArray(rows)||rows.some(x=>typeof x.name!=='string'||typeof x.type!=='string'||typeof x.tbl_name!=='string'||typeof x.sql!=='string'))fail('SCHEMA_SHAPE');
 // Keep SQL literal content intact. Do not normalize away CHECK constraints,
 // trigger actions, quoted identifiers, whitespace within string values, etc.
 return rows.map(x=>[x.type,x.name,x.tbl_name,x.sql.trim().replace(/;$/,'')]).sort((a,b)=>a[0].localeCompare(b[0])||a[1].localeCompare(b[1]));
}
function expectedEntrySchema(){
 const db=new DatabaseSync(':memory:');
 try{db.exec('CREATE TABLE members(member_id TEXT PRIMARY KEY,line_user_id TEXT,active INTEGER,is_admin INTEGER)');db.exec(fs.readFileSync(schemaFile,'utf8'));return definitions(db.prepare(namespaceSql).all());}finally{db.close();}
}
const rewardMismatchSql="SELECT (SELECT COUNT(*) FROM app_entry_reward_receipts r WHERE NOT EXISTS(SELECT 1 FROM app_smash_ticket_journal j WHERE j.kind='tournament_entry' AND j.member_id=r.member_id AND j.source_id=r.tournament_id AND j.operation_id='SMASH-ENTRY:'||r.tournament_id AND j.delta=5 AND j.at_raw=r.awarded_at))+(SELECT COUNT(*) FROM app_smash_ticket_journal j WHERE j.kind='tournament_entry' AND NOT EXISTS(SELECT 1 FROM app_entry_reward_receipts r WHERE r.member_id=j.member_id AND r.tournament_id=j.source_id AND j.operation_id='SMASH-ENTRY:'||r.tournament_id AND j.delta=5 AND j.at_raw=r.awarded_at)) AS bad";
const absentRewardSql="SELECT COUNT(*) AS bad FROM app_smash_ticket_journal WHERE kind='tournament_entry'";
const claimsMismatchSql="SELECT (SELECT COUNT(*) FROM app_entry_player_claims c WHERE NOT EXISTS(SELECT 1 FROM app_entry_players p JOIN app_entry_applications a ON a.application_id=p.application_id AND a.tournament_id=p.tournament_id WHERE p.application_id=c.application_id AND p.member_id=c.member_id AND p.tournament_id=c.tournament_id AND a.status IN ('pending','approved')))+(SELECT COUNT(*) FROM app_entry_players p JOIN app_entry_applications a ON a.application_id=p.application_id AND a.tournament_id=p.tournament_id WHERE p.member_id IS NOT NULL AND a.status IN ('pending','approved') AND NOT EXISTS(SELECT 1 FROM app_entry_player_claims c WHERE c.application_id=p.application_id AND c.member_id=p.member_id AND c.tournament_id=p.tournament_id)) AS bad";
const seedSql="SELECT COUNT(*) AS n,COALESCE(SUM(singleton_key='entry' AND generation=1 AND desired=0 AND lease_id IS NULL AND lease_until_ms=0 AND blocked_until_ms=0),0) AS initial FROM app_entry_menu_sync";
const one=(read,sql)=>{const rows=read(sql);if(!Array.isArray(rows)||rows.length!==1||!rows[0]||typeof rows[0]!=='object')fail('READ_SHAPE');return rows[0];};
const zero=(read,sql,reason)=>{if(one(read,sql).bad!==0)fail(reason);};
function inspectEntryDeployment(read,{expect='absent'}={}){
 if(typeof read!=='function'||!['absent','fresh','ready'].includes(expect))fail('MODE');
 const expected=expectedEntrySchema(),actual=definitions(read(namespaceSql));
 if(!actual.length){if(expect!=='absent')fail('MISSING_SCHEMA');zero(read,absentRewardSql,'ORPHAN_REWARD');return 'absent';}
 if(JSON.stringify(actual)!==JSON.stringify(expected))fail('SCHEMA_MISMATCH');
 if(expect==='absent')fail('ALREADY_PRESENT');
 const seed=one(read,seedSql);if(seed.n!==1)fail('MENU_SINGLETON');
 zero(read,rewardMismatchSql,'REWARD_MISMATCH');zero(read,claimsMismatchSql,'CLAIM_MISMATCH');
 if(expect==='fresh'){
  if(seed.initial!==1)fail('NOT_FRESH');
  const tables=expected.filter(x=>x[0]==='table'&&x[1]!=='app_entry_menu_sync').map(x=>x[1]);
  const sql='SELECT '+tables.map(t=>'(SELECT COUNT(*) FROM '+t+')').join('+')+' AS bad';
  zero(read,sql,'NOT_FRESH');
 }
 return expect;
}
// The first user-check activation only mounts entry business screens. No send,
// scheduled reward or menu switch flags may be introduced through this path.
const entryBinding='APP_NATIVE_TOURNAMENT_ENTRY_ENABLED';
const entryCoreBindings=()=>[{name:entryBinding,type:'plain_text',text:'true'}];
function entryCoreFromSurface(surface){
 const b=surface?.settings?.bindings;if(!Array.isArray(b))fail('SURFACE');
 const f=b.filter(x=>typeof x.name==='string'&&x.name.startsWith('APP_NATIVE_TOURNAMENT_ENTRY_'));
 if(!f.length)return false;
 if(f.length!==1||f[0].name!==entryBinding||f[0].type!=='plain_text'||f[0].text!=='true')fail('CORE_SURFACE');
 return true;
}
function entryCoreRequest(marker,event,attempt,ref,mode){
 if(marker===undefined||marker==='')return false;
 if(marker!=='20261129-entry-core-approved'||event!=='push'||attempt!=='1'||ref!=='refs/heads/main'||mode!=='update-schedule')fail('APPROVAL_REQUIRED');
 return true;
}
module.exports={namespaceSql,expectedEntrySchema,inspectEntryDeployment,rewardMismatchSql,claimsMismatchSql,entryCoreBindings,entryCoreFromSurface,entryCoreRequest};
