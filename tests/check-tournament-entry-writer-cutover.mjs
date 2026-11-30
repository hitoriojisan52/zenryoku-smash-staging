// Offline fixture: no network, no credentials, no actual D1. Optional exact
// legacy main sources reproduce the old Worker rather than only its wire shape.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import * as api from '../d1-staging/app-native/tournament-entry-native.mjs';
import {saveEntryDocument} from '../d1-staging/app-native/tournament-entry-archive.mjs';
import witness from '../scripts/tournament-entry-deployment-witness.cjs';
const base=fs.readFileSync(new URL('../d1-staging/app-native/tournament-entry-schema-candidate.sql',import.meta.url),'utf8');
const subject='U'+'a'.repeat(32),now=new Date('2026-11-30T00:00:00.000Z'),key='offline-test-key-'.repeat(4);
const calls=[
 ['profile','saveEntryProfile',{operationId:'cutover-profile-1',memberId:'a',expectedVersion:0,gender:'female',birthDate:'1995-04-10',associationYears:[{year:2026,status:'registered'}]}],
 ['tournament','saveEntryTournament',{operationId:'cutover-tournament-1',tournamentId:'newcup',expectedVersion:0,name:'架空大会',eventDate:'2027-03-01',venue:'架空会場',recruitmentOpen:true,recruitmentDeadline:null,associationDeadline:null,categories:[{id:'s',name:'シングルス',playerCount:1,genderRule:'any',ranks:[]}]}],
 ['application','changeEntryApplication',{operationId:'cutover-application-1',applicationId:'newapp',tournamentId:'cup',expectedVersion:0,ownerMemberId:'a',categoryId:'s',action:'approve',rank:null,players:[{memberId:'a'}],reason:'',memo:'',ackExternalDuplicate:false}],
 ['rank','saveEntryRank',{operationId:'cutover-rank-1',memberId:'a',rankKind:'singles',rank:'3部',reason:'架空補正',basis:{manualVersion:0,event:null}}],
 ['notice','saveEntryNotice',{operationId:'cutover-notice-1',memberId:null,expectedVersion:0,enabled:false}],
 ['document','saveEntryDocument',{operationId:'cutover-document-1',mode:'layout',expectedVersion:0,settings:{version:1,identity:JSON.stringify([['xl/workbook.xml',1,2]]),mappings:[{sheet:'Sheet1',cell:'A1',source:'manual'}]}}]
];
const tables={profile:'app_entry_profile_operations',tournament:'app_entry_tournament_operations',application:'app_entry_operations',rank:'app_entry_rank_operations',notice:'app_entry_notice_operations',document:'app_entry_document_operations'};
const newer={...api,saveEntryDocument};
function fixture(migrated){const raw=new DatabaseSync(':memory:');raw.exec(`PRAGMA foreign_keys=ON;CREATE TABLE members(member_id TEXT PRIMARY KEY,line_user_id TEXT UNIQUE,active INTEGER,is_admin INTEGER,display_name TEXT,name_kana TEXT);CREATE TABLE app_setup_state(singleton_key TEXT,state TEXT,generation INTEGER);INSERT INTO app_setup_state VALUES('app','ready',2);INSERT INTO members VALUES('a','${subject}',1,1,'架空','カクウ');CREATE TABLE unrelated_finance(id TEXT PRIMARY KEY,amount INTEGER);INSERT INTO unrelated_finance VALUES('old',100);`);raw.exec(base);raw.exec("INSERT INTO app_entry_tournaments(tournament_id,name,event_date,venue,published,recruitment_open) VALUES('cup','架空','2027-02-01','架空',1,1);INSERT INTO app_entry_categories(tournament_id,category_id,name,player_count,rank_kind) VALUES('cup','s','シングルス',1,'singles')");if(migrated){raw.exec('BEGIN');raw.exec(witness.migrationSql());raw.exec('COMMIT');}return raw;}
function adapter(raw,legacyWire=false){return {prepare(sql){return {bind(...values){const v=legacyWire&&/^INSERT INTO app_entry_(?:operations|\w+_operations)\b/i.test(sql)?values.map(x=>{if(typeof x!=='string'||!x.includes('"_entryWriteVersion"'))return x;const o=JSON.parse(x);delete o._entryWriteVersion;return JSON.stringify(o)}):values;return {first:async()=>raw.prepare(sql).get(...v)??null,run:()=>raw.prepare(sql).all(...v)}}}},async batch(ss){raw.exec('BEGIN IMMEDIATE');try{const rows=ss.map(s=>({success:true,results:s.run()}));raw.exec('COMMIT');return rows;}catch(e){raw.exec('ROLLBACK');throw e}}};}
function snapshot(raw){return JSON.stringify(raw.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(({name})=>[name,raw.prepare(`SELECT * FROM ${name} ORDER BY rowid`).all()]));}
const args=(db,body)=>({db,body,verifiedLineSubject:subject,auditHmacKey:key,now});
// Required regression, independent of a historical source checkout.
for(const [kind,method,body] of calls){const raw=fixture(true);try{const before=snapshot(raw);await assert.rejects(newer[method](args(adapter(raw,true),body)),e=>e.code==='result_unknown');assert.equal(snapshot(raw),before,kind+' rolled back');const db=adapter(raw);const response=await newer[method](args(db,body));assert(!Object.hasOwn(response,'_entryWriteVersion'));const stored=raw.prepare(`SELECT response_json FROM ${tables[kind]} WHERE operation_id=?`).get(body.operationId);assert.equal(JSON.parse(stored.response_json)._entryWriteVersion,2);assert.deepEqual(await newer[method](args(db,body)),response);assert.deepEqual(await api.lookupEntryOperation(args(db,{kind,operationId:body.operationId})),{found:true,result:response});assert.equal(raw.prepare('SELECT amount FROM unrelated_finance').get().amount,100);}finally{raw.close();}}
console.log('PASS six writer protocols: old receipt shape rolls back, current commit/replay/lookup unchanged');
// Exact historical code test, opt-in for local replays using preserved sources.
if(process.argv[2]){
 const root=path.resolve(process.argv[2]);const expected={'tournament-entry-native.mjs':'4d4172a65da07d2d964f3b169530c9575594d823','tournament-entry-archive.mjs':'1a9f290b250a238dd6f583618098530cfbd9be1d','tournament-entry-fields.mjs':'165874ec372c7765a743d03c47a3e220eb7f141d','tournament-entry-export.mjs':'ee019fbd0f31e3cf37abcf14002107195b27101d'};for(const [name,want] of Object.entries(expected)){const b=fs.readFileSync(path.join(root,name));assert.equal(createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex'),want,name);}
 const old={...await import(pathToFileURL(path.join(root,'tournament-entry-native.mjs')).href),...await import(pathToFileURL(path.join(root,'tournament-entry-archive.mjs')).href)};
 for(const [kind,method,body] of calls){const raw=fixture(false);try{const db=adapter(raw),response=await old[method](args(db,body));const original=raw.prepare(`SELECT response_json FROM ${tables[kind]} WHERE operation_id=?`).get(body.operationId).response_json;assert(!Object.hasOwn(JSON.parse(original),'_entryWriteVersion'));raw.exec('BEGIN');raw.exec(witness.migrationSql());raw.exec('COMMIT');assert.equal(raw.prepare(`SELECT response_json FROM ${tables[kind]} WHERE operation_id=?`).get(body.operationId).response_json,original);assert.deepEqual(await api.lookupEntryOperation(args(db,{kind,operationId:body.operationId})),{found:true,result:response});}finally{raw.close();}
  const migrated=fixture(true);try{const before=snapshot(migrated);await assert.rejects(old[method](args(adapter(migrated),body)),e=>e.code==='result_unknown');assert.equal(snapshot(migrated),before,kind+' historical writer rollback');}finally{migrated.close();}}
 console.log('PASS exact legacy main code: 6/6 legacy commits before upgrade, 6/6 denied after upgrade; old receipts unchanged and readable');
}
