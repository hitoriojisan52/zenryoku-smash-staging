'use strict';
const assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite'),w=require('../scripts/app-native-production-entry-menu-inspect.cjs');
const db=new DatabaseSync(':memory:');
db.exec("CREATE TABLE members(member_id TEXT PRIMARY KEY,line_user_id TEXT,active INTEGER);CREATE TABLE app_entry_menu_sync(singleton_key TEXT,generation INTEGER,desired INTEGER,lease_until_ms INTEGER,blocked_until_ms INTEGER);CREATE TABLE app_entry_menu_progress(member_id TEXT,generation INTEGER,attempts INTEGER,status TEXT);CREATE TABLE app_entry_tournaments(tournament_id TEXT,published INTEGER);CREATE TABLE app_entry_schedule_options(tournament_id TEXT,event_date TEXT);INSERT INTO app_entry_menu_sync VALUES('entry',2,0,2000,3000);INSERT INTO app_entry_tournaments VALUES('fictional',1);INSERT INTO app_entry_schedule_options VALUES('fictional','2026-12-20');");
const put=db.prepare('INSERT INTO members VALUES(?,?,1)');for(let i=0;i<10;i++)put.run('f'+i,i<3?'invalid':('U'+'a'.repeat(31)+i));db.exec("INSERT INTO app_entry_menu_progress VALUES('f6',2,1,'linked'),('f7',2,1,'unlinked'),('f8',2,2,'unknown'),('f9',2,1,'preserved_unknown')");
const before=db.prepare('SELECT total_changes() n').get().n,row={...db.prepare(w.sql).get('2026-12-15',1000)};
assert.equal(row.active,10);assert.equal(row.old_attention,9);assert.equal(row.invalid_in_old_batch,3);assert.equal(row.valid_pending,3);assert.equal(row.expected,1);assert.equal(row.leased,1);assert.equal(row.blocked,1);assert.equal(db.prepare('SELECT total_changes() n').get().n,before);
const envelope=v=>({success:true,errors:[],result:[{success:true,results:[v],meta:{rows_read:100,rows_written:0}}]});const observed=w.verifyRow(envelope(row));assert.equal(observed.counts.invalid_subject,3);assert.equal(observed.counts.recorded_sync,1);assert.equal(observed.counts.retry_exhausted,1);
for(const x of [{...row,counts:'{"private":10}'},{...row,invalid_in_old_batch:4},{...row,member_id:'fictional'}])assert.throws(()=>w.verifyRow(envelope(x)),/SQL_/);
const bad=envelope(row);bad.result[0].meta.rows_written=1;assert.throws(()=>w.verifyRow(bad),/SQL_RESULT/);
assert.equal(w.selected({inputs:{entry_menu_inspect:'true'}}),true);assert.equal(w.selected({inputs:{ordinary_readback:'true'}}),false);assert.throws(()=>w.selected({inputs:{entry_menu_inspect:'true',ordinary_readback:'true'}}),/MODE/);
const start='2026-12-15T14:00:00.000Z',end='2026-12-15T14:30:00.000Z',event={scriptName:'zenryoku-smash-app-prd',cron:'*/5 * * * *',datetime:'2026-12-15T14:10:01.000Z',scheduledDatetime:'2026-12-15T14:10:00.000Z',status:'ok',cpuTimeUs:1};
const cron=records=>({data:{viewer:{accounts:[{workersInvocationsScheduled:records}]}}});assert.equal(w.verifyCron(cron([event]),start,end).events.length,1);assert.equal(w.verifyCron(cron([]),start,end).state,'no_events_returned');assert.throws(()=>w.verifyCron(cron([{...event,scriptName:'stage'}]),start,end),/CRON_RESULT/);assert.throws(()=>w.verifyCron(cron(Array(30).fill(event)),start,end),/CRON_RESULT/);
// The latest actual production #59 witness supersedes the V14 observation.
assert.deepEqual(w.pins,{revision:'b6ea18d1559bbc2f4342a0fa9e686947072fbb7c',version:15,versionCount:14,deploymentCount:13,versionHash:'25e4635b053f15a5b3f9eccf5c67c7b05ac066037530080007fbfbdc8186afc6',deploymentHash:'7e0353d1641e57c563295e426563aa7b3c0ebfb8e56dec64f2a4384c099bb4f5',sourceRun:49239302010});
const permit=w.permitExpected('a'.repeat(40),14,'2026-12-16T00:00:00.000Z');
assert.equal(permit.sourceRun,49239302010);assert.equal(permit.activeVersionHash,w.pins.versionHash);assert.equal(permit.activeDeploymentHash,w.pins.deploymentHash);assert.notEqual(permit.sourceRun,49155464246);
// The production #13 shared INVENTORY error was ambiguous. Preserve the
// exact original validators and expose only safe anonymous envelope fields.
const {complete}=require('../scripts/app-native-production-upload-diagnostic.cjs'),reports=[];
const inv={success:true,result:[{id:'private-id',name:'private-name'}],result_info:{page:1,count:1,total_count:1,total_pages:1}};
assert.equal(w.inventoryCheck('WORKER',inv,1,b=>complete(b,1),(n,d)=>reports.push([n,d]))[0],inv.result[0]);
assert.throws(()=>w.inventoryCheck('DATABASE',inv,2,b=>complete(b,2),(n,d)=>reports.push([n,d])),/INVENTORY_DATABASE$/);
assert.throws(()=>w.inventoryCheck('VERSION',{...inv,result_info:{...inv.result_info,total_count:2}},1,b=>complete(b,1),(n,d)=>reports.push([n,d])),/INVENTORY_VERSION$/);
assert.equal(reports.length,3);assert.equal(reports[1][1].length,1);assert.equal(reports[2][1].totalCount,2);assert.equal(reports[0][1].verified,true);assert.equal(reports[1][1].verified,false);
assert.ok(!JSON.stringify(reports).includes('private-'));
db.close();(async()=>{await assert.rejects(w.authorization({env:{},event:{},proveMain:()=>true}),/AUTH/);await assert.rejects(w.run({env:{},authorize:async()=>true}),/AUTH/);console.log('PASS fixed V15 menu inspect: anonymous SQL, no DB writes, old candidate starvation, count/metric/target validation, exclusive mode, bounded Cron, unauthorized runner refusal (offline)')})().catch(e=>{console.error(e);process.exitCode=1});
