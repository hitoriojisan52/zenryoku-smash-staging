import assert from 'node:assert/strict';
import {entryMenuVisible} from '../d1-staging/app-native/tournament-entry-notice.mjs';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {reconcileEntryMenus,entryMenuSyncEnabled,entryMenuProviderStopUntil,entryMenuProviderAllowed,recordEntryMenuProviderStop} from '../d1-staging/app-native/tournament-entry-menu-sync.mjs';
const raw=new DatabaseSync(':memory:');raw.exec("CREATE TABLE members(member_id TEXT PRIMARY KEY,line_user_id TEXT UNIQUE,active INTEGER,is_admin INTEGER);CREATE TABLE app_setup_state(singleton_key TEXT,state TEXT,generation INTEGER);INSERT INTO app_setup_state VALUES('app','ready',2)");raw.exec(readFileSync(new URL('../d1-staging/app-native/tournament-entry-schema-candidate.sql',import.meta.url),'utf8'));
raw.exec('BEGIN');for(const step of ['category-claims','schedules','document','guidance-notice'])raw.exec(readFileSync(new URL('../d1-staging/app-native/tournament-entry-'+step+'-migration-candidate.sql',import.meta.url),'utf8'));raw.exec('COMMIT');
const db={prepare(s){return{bind(...v){return{first:async()=>raw.prepare(s).get(...v),run:()=>raw.prepare(s).all(...v)}}}},async batch(ss){raw.exec('BEGIN IMMEDIATE');try{const r=ss.map(s=>({success:true,results:s.run()}));raw.exec('COMMIT');return r}catch(e){raw.exec('ROLLBACK');throw e}}};
const users=Array.from({length:5},(_,i)=>'U'+String(i+1).repeat(32));for(let i=0;i<5;i++)raw.prepare('INSERT INTO members VALUES(?,?,1,0)').run('m'+i,users[i]);
raw.exec("INSERT INTO app_entry_tournaments(tournament_id,name,event_date,venue,published,recruitment_open,recruitment_deadline) VALUES('cup','架空','2027-01-01','架空',1,1,'2026-11-30T00:00:00.000Z'); INSERT INTO app_entry_categories(tournament_id,category_id,name,player_count) VALUES('cup','s','架空シングルス',1)");
let ms=Date.parse('2026-11-29T00:00:00Z'),clock=()=>new Date(ms),calls=[],tokens=0;
const env={APP_NATIVE_BFF_DB:db,APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED:'true'};
const args={env,clock,menuReady:()=>true,issueToken:async()=>{tokens++;return 'test'},syncUser:async(t,d,sub,f,state)=>{calls.push([sub,await state()]);return sub===users[1]?'unlinked':'linked'}};
// Invalid subjects sort before the valid roster; they must not consume the
// three-member limit or be retried/written as successful links.
const malformed=[null,'invalid','U'+'a'.repeat(31)+'!','U'+'a'.repeat(31)+'\0','U'+'Ａ'.repeat(32),'U'+'b'.repeat(32)+'\n'];
for(const [i,id] of malformed.entries())raw.prepare('INSERT INTO members VALUES(?,?,1,0)').run('a-invalid-'+i,id);
assert(!entryMenuSyncEnabled({...env,APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED:'false'}));assert.deepEqual(await reconcileEntryMenus({...args,env:{}}),{ok:true,skipped:true});assert.equal(tokens,0);
assert.equal((await reconcileEntryMenus(args)).processed,3);assert.equal((await reconcileEntryMenus(args)).processed,2);assert.equal((await reconcileEntryMenus(args)).processed,0);assert.equal(tokens,2);assert.equal(calls.length,5);assert(calls.every(x=>x[1]===true));
assert.equal(raw.prepare("SELECT COUNT(*) n FROM app_entry_menu_progress WHERE member_id LIKE 'a-invalid-%'").get().n,0);
const changesBeforeIdle=raw.prepare('SELECT total_changes() n').get().n;
assert.equal((await reconcileEntryMenus(args)).processed,0);assert.equal(tokens,2);assert.equal(raw.prepare('SELECT total_changes() n').get().n,changesBeforeIdle);
const corrected='u'+'A'.repeat(32),correctedCalls=[];
raw.prepare("UPDATE members SET line_user_id=? WHERE member_id='a-invalid-0'").run(corrected);
assert.equal((await reconcileEntryMenus({...args,issueToken:async()=>'test',syncUser:async(t,d,sub,f,state)=>{correctedCalls.push([sub,await state()]);return 'linked'}})).processed,1);
assert.deepEqual(correctedCalls,[[corrected,true]]);
raw.exec("DELETE FROM members WHERE member_id LIKE 'a-invalid-%'");
// Neither deadline nor manual closure changes the visible generation.
ms=Date.parse('2026-11-30T00:00:00.000Z');calls=[];assert.equal((await reconcileEntryMenus(args)).processed,0);
raw.exec("UPDATE app_entry_tournaments SET recruitment_open=0");assert.equal((await reconcileEntryMenus(args)).processed,0);assert.equal(calls.length,0);assert.equal(tokens,2);
// The event day (JST) closes the generation, not UTC midnight.
ms=Date.parse('2026-12-31T14:59:59.999Z');assert.equal((await reconcileEntryMenus(args)).processed,0);
ms+=1;await reconcileEntryMenus(args);await reconcileEntryMenus(args);assert.equal(calls.length,5);assert(calls.every(x=>x[1]===false));
// Actual schedule view: an individual option on a later date keeps the band.
raw.exec("INSERT INTO app_entry_schedule_overrides(tournament_id,category_id,rank_key,event_date) VALUES('cup','s','','2027-01-03')");
calls=[];await reconcileEntryMenus(args);await reconcileEntryMenus(args);assert.equal(calls.length,5);assert(calls.every(x=>x[1]===true));
raw.exec("DELETE FROM app_entry_schedule_overrides WHERE tournament_id='cup'");calls=[];await reconcileEntryMenus(args);await reconcileEntryMenus(args);assert.equal(calls.length,5);assert(calls.every(x=>x[1]===false));
// Second overlapping invocation is skipped; generation changes abort stale work.
raw.exec("UPDATE app_entry_tournaments SET event_date='2027-01-02',recruitment_deadline=NULL");let overlap;
await reconcileEntryMenus({...args,syncUser:async(t,d,sub,f,state)=>{overlap=await reconcileEntryMenus(args);raw.exec("UPDATE app_entry_tournaments SET event_date='2027-01-01'");await state();return 'linked'}});assert.equal(overlap.skipped,true);assert.equal(raw.prepare("SELECT lease_id FROM app_entry_menu_sync").get().lease_id,null);
// New generation processes unknown results at most twice; successful/unlinked
// users are not re-read. A retry must pass through syncUser's real link read.
raw.exec("UPDATE app_entry_tournaments SET event_date='2027-01-02',recruitment_open=1");let attempts=0;
const errArgs={...args,syncUser:async(t,d,sub,f,state)=>{await state();if(sub===users[0]){attempts++;throw Error('result unknown')}return sub===users[1]?'preserved_unknown':'unchanged'}};
for(let i=0;i<4;i++)await reconcileEntryMenus(errArgs);assert.equal(attempts,2);assert.equal(raw.prepare("SELECT status FROM app_entry_menu_progress WHERE member_id='m1'").get().status,'preserved_unknown');
// A rate limit stops the entire run and honors Retry-After before new traffic.
raw.exec("UPDATE app_entry_tournaments SET event_date='2027-01-01',recruitment_open=0");let http=0;const rate={...args,fetchImpl:async()=>{http++;return new Response('',{status:429,headers:{'retry-after':'60'}})},issueToken:async(a,b,f)=>{await f('https://example.invalid');throw Error('quota')}};
await assert.rejects(reconcileEntryMenus(rate));assert.equal(http,1);assert.equal((await reconcileEntryMenus(rate)).skipped,true);assert.equal(http,1);ms+=60000;await reconcileEntryMenus(args);
// Both direct event sync and scheduled reconciliation use the same stop record.
assert.equal(entryMenuProviderStopUntil(new Response(null,{status:403}),ms),Number.MAX_SAFE_INTEGER);
assert.equal(entryMenuProviderStopUntil(new Response(null,{status:401}),ms),Number.MAX_SAFE_INTEGER);
assert.equal(entryMenuProviderStopUntil(new Response(null,{status:503,headers:{'retry-after':'60'}}),ms),ms+60000);
assert.equal(entryMenuProviderStopUntil(new Response(null,{status:200}),ms),0);
assert.equal(await entryMenuProviderAllowed(db,ms),true);
await recordEntryMenuProviderStop(db,ms+60000);assert.equal(await entryMenuProviderAllowed(db,ms),false);
ms+=60000;assert.equal(await entryMenuProviderAllowed(db,ms),true);
raw.exec("UPDATE app_entry_tournaments SET event_date='2027-01-02',recruitment_open=1");let deniedCalls=0;
const denied={...args,fetchImpl:async()=>{deniedCalls++;return new Response(null,{status:403});},issueToken:async(a,b,f)=>{await f('https://example.invalid');throw Error('denied')}};
await assert.rejects(reconcileEntryMenus(denied));assert.equal(deniedCalls,1);
assert.equal(await entryMenuProviderAllowed(db,ms),false);
assert.equal((await reconcileEntryMenus(denied)).skipped,true);assert.equal(deniedCalls,1);
console.log('PASS provider refusal and Retry-After: shared stop record, direct/scheduled no continued requests');
// Current profile and personal audit values are removed in the same withdrawal.
raw.exec("INSERT INTO app_entry_member_profiles VALUES('m0','female','1995-04-10',1);INSERT INTO app_entry_association_years VALUES('m0',2026,'registered');INSERT INTO app_entry_profile_operations VALUES('o','m0','m4','h','t','{\"profile\":{\"birth_date\":\"1995-04-10\",\"version\":0}}','{\"birthDate\":\"1995-04-10\"}','{\"version\":1,\"_entryWriteVersion\":2}');DELETE FROM members WHERE member_id='m0';");
for(const t of ['app_entry_member_profiles','app_entry_association_years','app_entry_menu_progress'])assert.equal(raw.prepare(`SELECT COUNT(*) n FROM ${t} WHERE member_id='m0'`).get().n,0);
assert.equal(JSON.stringify(raw.prepare('SELECT * FROM app_entry_profile_operations').get()).includes('1995-04-10'),false);
console.log('PASS menu generation, closed intake still visible, exclusive JST date, bounded roster, lease, stale state, unknown retry, rate limit and withdrawal');
// Stage-only catalog epoch triggers a bounded pass even when the tournament
// mode is unchanged. Reverting to the old catalog makes another monotonic pass.
raw.exec("UPDATE app_entry_menu_sync SET blocked_until_ms=0");
for(let i=0;i<3;i++)await reconcileEntryMenus(args);
const priorGeneration=raw.prepare('SELECT generation FROM app_entry_menu_sync').get().generation;
calls=[];const v4args={...args,stageCatalogEpoch:1};assert.equal((await reconcileEntryMenus(v4args)).processed,3);assert.equal((await reconcileEntryMenus(v4args)).processed,1);assert.equal((await reconcileEntryMenus(v4args)).processed,0);assert.equal(calls.length,4);
const newGeneration=raw.prepare('SELECT generation FROM app_entry_menu_sync').get().generation;assert(newGeneration>priorGeneration);assert.equal(Math.floor(newGeneration/1000000)%2,1);
calls=[];const revertArgs={...args,stageCatalogEpoch:0};assert.equal((await reconcileEntryMenus(revertArgs)).processed,3);assert.equal((await reconcileEntryMenus(revertArgs)).processed,1);assert.equal((await reconcileEntryMenus(revertArgs)).processed,0);assert.equal(calls.length,4);assert(raw.prepare('SELECT generation FROM app_entry_menu_sync').get().generation>newGeneration);assert.equal(Math.floor(raw.prepare('SELECT generation FROM app_entry_menu_sync').get().generation/1000000)%2,0);
await assert.rejects(reconcileEntryMenus({...args,stageCatalogEpoch:3}));console.log('PASS stage epoch migration and reversion are monotonic, bounded, and idle is read-only');
const epochs=[2,1,0,2,1];let prev=raw.prepare('SELECT generation FROM app_entry_menu_sync').get().generation;
for(const epoch of epochs){
 const a={...args,stageCatalogEpoch:epoch};calls=[];
 assert.equal((await reconcileEntryMenus(a)).processed,3);assert.equal((await reconcileEntryMenus(a)).processed,1);assert.equal((await reconcileEntryMenus(a)).processed,0);
 const g=raw.prepare('SELECT generation FROM app_entry_menu_sync').get().generation;assert(g>prev);assert.equal(Math.floor((g-1000000000000)/1000000)%3,epoch);assert.equal(calls.length,4);prev=g;
}
console.log('PASS A48 stage epoch family monotonic transitions, V4/legacy fallback, 3-user limit and idle');
// The production build must keep its ORIGINAL two-parity epoch even when a
// fictional generation is large enough to fall in the stage A48 range.
const prodSource=readFileSync(new URL('../d1-staging/app-native/tournament-entry-menu-sync.mjs',import.meta.url),'utf8')
 .replace("'./tournament-entry-notice.mjs'",JSON.stringify(new URL('../d1-staging/app-native/tournament-entry-notice.mjs',import.meta.url).href))
 .replace("'./runtime-identity.mjs'","'data:text/javascript,export const PRODUCTION_NORMAL_RUNTIME=true;'");
const {reconcileEntryMenus:prod}=await import('data:text/javascript;base64,'+Buffer.from(prodSource).toString('base64'));
await assert.rejects(prod({...args,stageCatalogEpoch:2}));
for(const epoch of [0,1,0]){
 const before=raw.prepare('SELECT generation FROM app_entry_menu_sync').get().generation;
 const expected=Math.floor(before/1000000)%2!==epoch?(Math.floor(before/1000000)+1)*1000000:before;
 const a={...args,stageCatalogEpoch:epoch};await prod(a);await prod(a);assert.equal((await prod(a)).processed,0);
 assert.equal(raw.prepare('SELECT generation FROM app_entry_menu_sync').get().generation,expected);
}
console.log('PASS production V26 epoch keeps legacy parity even for fictional high generation; A48 epoch rejected');

const {default:a48Generator}=await import('../scripts/app-native-production-menu-a48-sync-candidate.cjs');
const a48Source=a48Generator.prepareA48EpochSource(readFileSync(new URL('../d1-staging/app-native/tournament-entry-menu-sync.mjs',import.meta.url),'utf8'))
 .replace("'./tournament-entry-notice.mjs'",JSON.stringify(new URL('../d1-staging/app-native/tournament-entry-notice.mjs',import.meta.url).href));
const {reconcileEntryMenus:a48Prod}=await import('data:text/javascript;base64,'+Buffer.from(a48Source).toString('base64'));
raw.exec("UPDATE app_entry_menu_sync SET generation=3000000");
let priorA48=3000000;
for(const epoch of [2,1,2,0,2]){
 calls=[];const a={...args,stageCatalogEpoch:epoch};
 assert.equal((await a48Prod(a)).processed,3);assert.equal((await a48Prod(a)).processed,1);assert.equal((await a48Prod(a)).processed,0);
 const g=raw.prepare('SELECT generation FROM app_entry_menu_sync').get().generation;assert(g>priorA48);assert.equal(Math.floor((g-1000000000000)/1000000)%3,epoch);assert.equal(calls.length,4);priorA48=g;
}
console.log('PASS generated production A48 epoch from real V26 parity to V4 rollback and reactivation on fictional SQLite; three users per tick; idle read-only');


 // Existing exact effective-date view is still authoritative. Compare equal
 // results against the former query under history growth and override edges.
 {
 const at=new Date('2027-01-01T15:00:00.000Z'),today='2027-01-02';
 const previous=raw.prepare("SELECT EXISTS(SELECT 1 FROM app_entry_tournaments t JOIN app_entry_schedule_options o USING(tournament_id) WHERE t.published=1 AND o.event_date>?) AS visible");
 const equivalent=async(expected)=>{const a=previous.get(today).visible===1,b=await entryMenuVisible(db,at);assert.equal(a,b);if(expected!==undefined)assert.equal(b,expected);};
 raw.exec("UPDATE app_entry_tournaments SET published=0");
 const insertT=raw.prepare("INSERT INTO app_entry_tournaments(tournament_id,name,event_date,venue,published) VALUES(?,?,?,?,?)");
 const insertC=raw.prepare("INSERT INTO app_entry_categories(tournament_id,category_id,name,player_count,ranks_json) VALUES(?,?,?,?,?)");
 const insertV=raw.prepare("INSERT INTO app_entry_schedule_overrides(tournament_id,category_id,rank_key,event_date,venue) VALUES(?,?,?,?,?)");
 const addT=(tid,date,published=1)=>insertT.run(tid,tid,date,'架空',published);
 const addC=(tid,cid,ranks)=>insertC.run(tid,cid,cid,1,JSON.stringify(ranks));
 const override=(tid,cid,rank,date)=>insertV.run(tid,cid,rank,date,date===null?'架空':null);
 let created=0;
 for(const years of [1,3,5]){
  for(;created<years*52;created++){
   const tid='history-'+created,past='2027-01-01';addT(tid,past,created%7===0?0:1);
   for(let j=0;j<5;j++){const cid='c'+j;addC(tid,cid,j===0?[]:['A','B','C','D']);if(j===1)override(tid,cid,'',past);if(j===2)override(tid,cid,'B',past);}
  }
  await equivalent(false);
 }
 addT('future','2027-01-03');await equivalent(false); // no categories
 addC('future','empty',[]);await equivalent(true);
 override('future','empty','','2027-01-02');await equivalent(false); // JST same day
 raw.exec("DELETE FROM app_entry_schedule_overrides WHERE tournament_id='future';DELETE FROM app_entry_categories WHERE tournament_id='future';");
 addC('future','ranked',['A','B']);override('future','ranked','','2027-01-01');
 await equivalent(false);override('future','ranked','A','2027-01-03');await equivalent(true);
 raw.exec("UPDATE app_entry_tournaments SET published=0 WHERE tournament_id='future'");await equivalent(false);
 addT('rankOnly','2027-01-01');addC('rankOnly','ranked',['A','B']);override('rankOnly','ranked','B','2027-01-03');await equivalent(true);
 raw.exec("UPDATE app_entry_categories SET ranks_json='[\"A\"]' WHERE tournament_id='rankOnly'");await equivalent(false); // stale rank no longer effective
 override('rankOnly','ranked','',null);await equivalent(false); // null date inherits base
 raw.exec("UPDATE app_entry_tournaments SET event_date='2027-01-03' WHERE tournament_id='rankOnly'");await equivalent(true);
 override('rankOnly','ranked','A','2027-01-02');await equivalent(false); // exact rank priority
 raw.exec("PRAGMA foreign_keys=OFF");addC('orphan','empty',[]);override('orphan','empty','','2027-01-03');await equivalent(false);
 raw.exec("PRAGMA foreign_keys=ON");
 // The prior SQL's comparison behavior is unchanged even for a length-10
 // BLOB, which the SQL schema can represent but the application never emits.
 addT('typed',Buffer.from('0000-00-00'));addC('typed','empty',[]);await equivalent(true);
 raw.exec("UPDATE app_entry_tournaments SET published=0 WHERE tournament_id='typed'");await equivalent(false);
 // Missing optional performance indexes must not become an availability gate.
 raw.exec("DROP INDEX app_entry_published_date;DROP INDEX app_entry_override_date");await equivalent(false);
 raw.exec("UPDATE app_entry_tournaments SET event_date='2027-01-03' WHERE tournament_id='rankOnly';DELETE FROM app_entry_schedule_overrides WHERE tournament_id='rankOnly';");await equivalent(true);
 // The same view still has to exist; don't replace its semantics with an unchecked approximation.
 raw.exec("DROP VIEW app_entry_schedule_options");await assert.rejects(()=>entryMenuVisible(db,at));
 }
 console.log('PASS visibility exact former SQL equality: 1/3/5-year history, future main/override, effective rank, empty/orphan/missing index/view, null and unusual types');

