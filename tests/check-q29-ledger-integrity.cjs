'use strict';
// Entirely fictional SQLite. Exercise the actual candidate production modules.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const root=path.join(__dirname,'..');
const run=async()=>{
 const lib=await import('../d1-staging/app-native/ledger-integrity.mjs');
 assert.equal(fs.readFileSync(path.join(root,'d1-staging/app-native/ledger-integrity-candidate.sql'),'utf8').split('\n').filter(line=>!line.startsWith('--')).join('\n').trim(),lib.ledgerIntegrityCandidateSql.trim());
 const {readLedger,changeLedger,lookupLedger}=await import('../d1-staging/app-native/ledger.mjs');
 const {planLedgerDelta,ledgerSnapshotSql}=await import('../d1-staging/app-native/participation-ledger.mjs');
 const {confirmAppNativeSchedule}=await import('../d1-staging/app-native/schedule-confirm.mjs');
 const {runAppNativeScheduleAuto}=await import('../d1-staging/app-native/schedule-auto.mjs');
 const {previewAppNativeScheduleDelete,deleteAppNativeSchedule,lookupAppNativeScheduleDelete}=await import('../d1-staging/app-native/schedule-delete.mjs');
 const {editAppNativeSchedule}=await import('../d1-staging/app-native/schedule-edit.mjs');
 const {setPayment,setCategory,setAdjustment,setExpense,saveCash,readCollection}=await import('../d1-staging/app-native/collection.mjs');
 const {uploadReceipt,readReceipt}=await import('../d1-staging/app-native/receipt.mjs');
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
 for(const p of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/app-native/schedule-confirm-guards-candidate.sql','d1-staging/app-native/schedule-delete-guards-candidate.sql','d1-staging/app-native/schedule-parking-migration-candidate.sql','d1-staging/app-native/receipt-guards-candidate.sql'])sql.exec(fs.readFileSync(path.join(root,p),'utf8'));
 const sub='U'+'a'.repeat(32),actor='M-A',key='x'.repeat(64);
 sql.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,?,?,1,1)").run(actor,'架空管理者',sub);
 sql.exec("INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,status,version) VALUES('OPEN','2010-01-01','開始',0,'opening','confirmed',1); INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,opening_row_id,generation,operation_id,updated_at) VALUES('app','ready','M-A','OPEN',2,'OP-SYN-opening','2010-01-01T00:00:00Z')");
 const insert=sql.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,balance_yen,kind,status,version) VALUES(?,?,?,1,?,'other','confirmed',1)");
 sql.exec('BEGIN');for(let i=1;i<=5000;i++){const d=new Date(Date.UTC(2010,0,i+1)).toISOString().slice(0,10);insert.run('O-'+String(i).padStart(10,'0'),d,'架空収支'+'備'.repeat(100),i);}sql.exec('COMMIT');
 let failMatch=null,lose=false,race=null;const indexedUpdates=new Set();
 const db={ledgerIntegrityV1:false,prepare(s){const bind=(...v)=>({s,v,first:async()=>sql.prepare(s).get(...v)||null,all:async()=>({success:true,results:sql.prepare(s).all(...v)})});return {...bind(),bind};},async batch(ss){
  if(race&&ss.some(x=>x.s.startsWith('INSERT INTO ledger_rows'))){const f=race;race=null;f();}
  sql.exec('BEGIN IMMEDIATE');try{const out=ss.map(({s,v})=>{if(failMatch&&s.includes(failMatch))throw Error('fictional injected failure');if(db.ledgerIntegrityV1&&s.includes('UPDATE ledger_rows SET')&&s.includes('json_each(')){
    assert.match(s,/FROM changeset c WHERE/);
    const plan=sql.prepare('EXPLAIN QUERY PLAN '+s).all(...v).map(x=>x.detail).join('\n');
    assert.match(plan,/SEARCH ledger_rows USING INDEX .*row_id=\?/);
    assert.doesNotMatch(plan,/(^|\n)SCAN ledger_rows(?:\s|$)/);
    indexedUpdates.add(s.includes('SET ledger_date=')?'ledger':s.includes('SET income_yen=')?'delta':'delete');
   }
   const st=sql.prepare(s);const r=st.columns().length?st.all(...v):(st.run(...v),[]);return {success:true,results:r,meta:{changes:sql.prepare('SELECT changes() n').get().n}};});sql.exec('COMMIT');if(lose&&ss.some(x=>x.s.startsWith('INSERT INTO operation_audit'))){lose=false;throw Error('fictional lost ack');}return out;}catch(e){if(sql.isTransaction)sql.exec('ROLLBACK');throw e;}
 }};
 const ctx={db,verifiedLineSubject:sub,now:new Date('2026-12-30T09:00:00Z'),auditHmacKey:key};
 const state=()=>({...sql.prepare('SELECT revision,certified_revision FROM app_native_ledger_integrity').get()});
 const all=()=>sql.prepare('SELECT * FROM ledger_rows ORDER BY '+lib.ledgerOrder).all();
 const content=()=>JSON.stringify(all());
 const auditCount=()=>sql.prepare('SELECT COUNT(*) n FROM operation_audit').get().n;
 assert.equal(all().length,5001);
 assert.ok(Buffer.byteLength(sql.prepare(ledgerSnapshotSql).get().payload)>512000);
 await assert.rejects(readLedger({...ctx,body:{month:'2026-12'}}),/conflict/);
 sql.exec(lib.ledgerIntegrityCandidateSql);db.ledgerIntegrityV1=true;
 await assert.rejects(readLedger({...ctx,body:{month:'2026-12'}}),/conflict/);
 const original=content(),initial=await lib.prepareInitialLedgerCertification(db);
 assert.equal(initial.rows,5001);assert.equal(state().certified_revision,-1);
 await db.batch(initial.statements);assert.deepEqual(state(),{revision:0,certified_revision:0});assert.equal(content(),original);
 const empty=(await readLedger({...ctx,body:{month:'2026-12'}})).data;
 assert.equal(empty.carried,5000);assert.equal(empty.closingBalance,5000);assert.equal(empty.rows.length,0);
 // 5000 rows of history; opening and prior year remain readable and unchanged.
 const historical=(await readLedger({...ctx,body:{month:'2010-01'}})).data;
 assert.equal(historical.rows[0].kind,'opening');assert.equal(historical.closingBalance,30);assert.equal(historical.carried,0);
 const input={operationId:'OP-Q29-ADD-000001',action:'add',rowId:'O-Q29-NEW-0001',date:'2026-12-25',kind:'other',label:'架空追加',income:100,expense:0};
 const add=await changeLedger({...ctx,body:input});assert.equal(add.ok,true);assert.deepEqual(state(),{revision:1,certified_revision:1});
 assert.deepEqual(await changeLedger({...ctx,body:input}),add);
 assert.equal((await lookupLedger({...ctx,body:{operationId:input.operationId,rowId:input.rowId}})).data.status,'committed');
 await assert.rejects(changeLedger({...ctx,body:{...input,income:101}}),/conflict/);
 const s0=content(),a0=auditCount();
 failMatch="INSERT INTO operation_audit";await assert.rejects(changeLedger({...ctx,body:{...input,operationId:'OP-Q29-ADD-000002',rowId:'O-Q29-NEW-0002'}}),/result_unknown/);failMatch=null;
 assert.equal(content(),s0);assert.equal(auditCount(),a0);assert.deepEqual(state(),{revision:1,certified_revision:1});
 const edit={...input,action:'edit',operationId:'OP-Q29-EDIT-00001',expectedVersion:1,date:'2026-12-24',income:120};
 await changeLedger({...ctx,body:edit});assert.equal(state().revision,2);
 await assert.rejects(changeLedger({...ctx,body:{...edit,operationId:'OP-Q29-EDIT-00002'}}),/conflict/);
 await assert.rejects(changeLedger({...ctx,body:{...input,date:'2010-01-02',operationId:'OP-Q29-HIST-00001',rowId:'O-Q29-HIST-0001'}}),/conflict/);
 const confirm={operationId:'OP-Q29-CONF-00001',action:'confirm',rowId:input.rowId,expectedVersion:2};
 await changeLedger({...ctx,body:confirm});assert.equal(state().revision,3);
 const unlock={...confirm,action:'unlock',operationId:'OP-Q29-UNLOCK-0001',expectedVersion:3};await changeLedger({...ctx,body:unlock});assert.equal(state().revision,4);
 const deleteInput={...confirm,action:'delete',operationId:'OP-Q29-DELETE-0001',expectedVersion:4};await changeLedger({...ctx,body:deleteInput});assert.equal(state().revision,5);
 assert.equal(content(),original);
 // Same net income moved across month/year: predecessor, suffix and carry remain exact.
 const cross={...input,operationId:'OP-Q29-YEAR-ADD01',rowId:'O-Q29-YEAR-0001',date:'2026-12-31'};
 const newYear={...ctx,now:new Date('2027-01-02T10:00:00Z')};
 await changeLedger({...newYear,body:cross});
 await changeLedger({...newYear,body:{...cross,action:'edit',operationId:'OP-Q29-YEAR-EDIT1',expectedVersion:1,date:'2027-01-01'}});
 const dec=(await readLedger({...newYear,body:{month:'2026-12'}})).data,jan=(await readLedger({...newYear,body:{month:'2027-01'}})).data;
 assert.equal(dec.closingBalance,5000);assert.equal(jan.carried,5000);assert.equal(jan.closingBalance,5100);
 await changeLedger({...newYear,body:{action:'delete',operationId:'OP-Q29-YEAR-DEL01',rowId:cross.rowId,expectedVersion:2}});assert.equal(content(),original);
 const afterCross=state().revision;
 // Lost ACK: new row committed exactly once, lookup acknowledges it, no extra cert/audit.
 lose=true;const lost={...input,operationId:'OP-Q29-LOST-00001',rowId:'O-Q29-LOST-0001'};
 await assert.rejects(changeLedger({...ctx,body:lost}),/result_unknown/);assert.equal(state().revision,afterCross+1);
 assert.equal((await lookupLedger({...ctx,body:{operationId:lost.operationId,rowId:lost.rowId}})).data.status,'committed');await changeLedger({...ctx,body:lost});assert.equal(state().revision,afterCross+1);
 await changeLedger({...ctx,body:{action:'delete',operationId:'OP-Q29-DEL-LOST-1',rowId:lost.rowId,expectedVersion:1}});assert.equal(content(),original);
 // Legitimate future schedule publication despite >5000 historical rows.
 const pid='PR-Q29-SCHED001',pub='OP-Q29-PUBLISH001';
 sql.prepare("INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,enabled,version) VALUES(?,'2026-12-31','架空体育館','18:00','20:00',2,0,1)").run(pid);
 const sc=await confirmAppNativeSchedule({...ctx,body:{practiceId:pid,operationId:pub,expectedVersion:1}});assert.equal(sc.ok,true);
 assert.equal(sql.prepare('SELECT balance_yen FROM ledger_rows WHERE row_id=?').get('P-'+pid).balance_yen,5000);
 const changedSchedule=await editAppNativeSchedule({...ctx,body:{practiceId:pid,operationId:'OP-Q29-EDIT-SCHED01',expectedVersion:2,date:'2026-12-31',place:'架空新会場',startTime:'18:00',endTime:'20:00',hours:2,remark:''}});
 assert.equal(changedSchedule.data.version,3);assert.equal(sql.prepare('SELECT label FROM ledger_rows WHERE row_id=?').get('P-'+pid).label,'架空新会場');
 // Delta writer actually runs its D1 statements, preserving old history.
 const p=sql.prepare('SELECT * FROM practices WHERE practice_id=?').get(pid);
 const stale=await planLedgerDelta(db,p,600,{force:true,expectedVersion:2});
 const raceInput={...input,operationId:'OP-Q29-RACE-ADD1',rowId:'O-Q29-RACE-0001',date:'2026-12-31',income:1,expense:0};
 await changeLedger({...ctx,now:new Date('2026-12-31T10:00:00Z'),body:raceInput});
 const beforeRace=content();await assert.rejects(db.batch(stale.statements));assert.equal(content(),beforeRace);
 await changeLedger({...ctx,now:new Date('2026-12-31T10:00:00Z'),body:{action:'delete',operationId:'OP-Q29-RACE-DEL1',rowId:raceInput.rowId,expectedVersion:1}});
 const plan=await planLedgerDelta(db,p,600,{force:true,expectedVersion:2});assert.equal(plan.changes.length,1);
 const g=state().revision;await db.batch(plan.statements);assert.deepEqual(state(),{revision:g+1,certified_revision:g+1});
 assert.equal(sql.prepare('SELECT balance_yen FROM ledger_rows WHERE row_id=?').get('P-'+pid).balance_yen,5600);
 const next=await planLedgerDelta(db,p,-600,{force:true,expectedVersion:3});await db.batch(next.statements);
 assert.equal(sql.prepare('SELECT balance_yen FROM ledger_rows WHERE row_id=?').get('P-'+pid).balance_yen,5000);
 // Actual collection path, category, adjustment, expense, cash and unpaid guard.
 sql.prepare("INSERT INTO attendances(practice_id,participant_id,display_name,category,attending,version,registered_by_member_id) VALUES(?,?,'架空','member',1,1,?)").run(pid,actor,actor);
 const collect={...ctx,now:new Date('2026-12-31T10:00:00Z')};
 const beforePay=(await readCollection({...collect,body:{practiceId:pid,todoDeferEvidence:true},ledgerEnabled:true})).data;
 assert.deepEqual(beforePay.ledger.unpaid,{count:1,amount:600});
 await setPayment({...collect,body:{operationId:'OP-Q29-PAY-00001',practiceId:pid,participantId:actor,completed:true,expectedVersion:0}});
 await setCategory({...collect,body:{operationId:'OP-Q29-CAT-00001',practiceId:pid,participantId:actor,category:'student',expectedVersion:1}});
 const rowVersion=()=>sql.prepare('SELECT version FROM ledger_rows WHERE row_id=?').get('P-'+pid).version;
 await setAdjustment({...collect,body:{operationId:'OP-Q29-ADJ-00001',practiceId:pid,value:100,expectedVersion:rowVersion()}});
 await setExpense({...collect,body:{operationId:'OP-Q29-EXP-00001',practiceId:pid,value:200,expectedVersion:rowVersion()}});
 const collected=(await readCollection({...collect,body:{practiceId:pid,todoDeferEvidence:true},ledgerEnabled:true})).data;
 assert.equal(collected.ledger.income,400);assert.equal(collected.ledger.expense,200);assert.equal(collected.ledger.balance,5200);assert.deepEqual(collected.ledger.unpaid,{count:0,amount:0});
 await saveCash({...collect,body:{operationId:'OP-Q29-CASH-00001',practiceId:pid,expectedVersion:0,counts:Object.fromEntries([10000,5000,1000,500,100,50,10,5,1].map(n=>[n,0]))}});
 const pconfirm={operationId:'OP-Q29-PRACT-CONF01',rowId:'P-'+pid,action:'confirm',expectedVersion:rowVersion(),unpaid:{count:1,amount:600}};
 await assert.rejects(changeLedger({...collect,body:pconfirm}),/conflict/);
 await changeLedger({...collect,body:{...pconfirm,operationId:'OP-Q29-PRACT-CONF02',unpaid:{count:0,amount:0}}});
 await changeLedger({...collect,body:{operationId:'OP-Q29-PRACT-UNLOCK1',rowId:'P-'+pid,action:'unlock',expectedVersion:rowVersion()}});
 // Schedule deletion archives target/changed rows and certifies exact suffix.
 const tail={...input,operationId:'OP-Q29-SUFFIX-ADD01',rowId:'O-Q29-SUFFIX-001',date:'2026-12-31',income:100,expense:0};
 await changeLedger({...collect,body:tail});
 const dp={practiceId:pid,expectedVersion:3};const preview=(await previewAppNativeScheduleDelete({...ctx,body:dp})).data;
 const del={...dp,operationId:'OP-Q29-SCHEDDELETE01',previewToken:preview.previewToken};
 await deleteAppNativeSchedule({...ctx,body:del});assert.equal(sql.prepare('SELECT balance_yen FROM ledger_rows WHERE row_id=?').get(tail.rowId).balance_yen,5100);
 const dReceipt=await lookupAppNativeScheduleDelete({...ctx,body:{practiceId:pid,expectedVersion:3,operationId:del.operationId}});
 assert.equal(dReceipt.data.status,'committed');await deleteAppNativeSchedule({...ctx,body:del});
 await changeLedger({...collect,body:{action:'delete',rowId:tail.rowId,operationId:'OP-Q29-SUFFIX-DEL01',expectedVersion:2}});assert.equal(content(),original);
 assert.deepEqual([...indexedUpdates].sort(),['delete','delta','ledger']);
 // Linear, exact UTF-8 chunk limits including escaped JSON and multibyte strings.
 const chunks=lib.ledgerChunks(Array.from({length:211},(_,i)=>({i,label:'備"\\'.repeat(200)})));
 assert.equal(chunks.flat().length,211);assert.ok(chunks.every(x=>x.length<=100&&Buffer.byteLength(JSON.stringify(x))<=120000));
 assert.equal(lib.ledgerChunks(['a'.repeat(119996)]).length,1);
 assert.throws(()=>lib.ledgerChunks(['a'.repeat(119997)]),/conflict/);
 // Automatic publication through actual scheduler, also beyond 5000 rows.
 const aid='PR-Q29-AUTO-001';sql.prepare("INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,enabled,version) VALUES(?,'2026-12-27','架空自動','18:00','20:00',2,0,1)").run(aid);
 const automatic=await runAppNativeScheduleAuto({db,auditHmacKey:key,now:new Date('2026-12-24T15:00:00Z')});assert.equal(automatic.committed,1);
 assert.equal((await runAppNativeScheduleAuto({db,auditHmacKey:key,now:new Date('2026-12-24T15:00:00Z')})).committed,0);
 // Metadata-only receipt write is certified and does not change balance.
 const reimb={operationId:'OP-Q29-REIMB-00001',action:'add',rowId:'R-Q29-REIMB-0001',date:'2026-12-30',kind:'reimbursement',item:'架空項目',payee:'架空担当',amount:100};
 await changeLedger({...ctx,body:reimb});
 const f=new Map();let creates=0;const store={async create(a){const fileId='FAKE-FILE-0000000001';creates++;f.set(fileId,{...a,fileId,folderVerified:true});return {fileId,verifiedFile:f.get(fileId)};},async read({fileId}){return f.get(fileId);}};
 const receiptArgs={...ctx,store,body:{operationId:'OP-Q29-RECEIPT-001',rowId:reimb.rowId,expectedVersion:1,fileName:'receipt.pdf',mimeType:'application/pdf',base64:Buffer.from('%PDF-1.4\nfictional').toString('base64')}};
 const rev=state().revision;const attach=await uploadReceipt(receiptArgs);assert.equal(attach.data.receiptAttached,true);assert.deepEqual(state(),{revision:rev+1,certified_revision:rev+1});assert.equal(creates,1);
 assert.equal((await uploadReceipt(receiptArgs)).data.receiptAttached,true);assert.equal(creates,1);
 assert.equal(sql.prepare('SELECT balance_yen FROM ledger_rows WHERE row_id=?').get(reimb.rowId).balance_yen,4900);
 // Old or out-of-band writer invalidates the certificate, even nonmonetary.
 const pre=state(),priorContent=content();assert.throws(()=>sql.exec("UPDATE ledger_rows SET label='raw change' WHERE row_id='OPEN'"));assert.equal(content(),priorContent);assert.deepEqual(state(),pre);sql.exec("UPDATE app_native_ledger_integrity SET revision=revision+1");
 assert.deepEqual(state(),{revision:pre.revision+1,certified_revision:pre.revision});
 await assert.rejects(readLedger({...ctx,body:{month:'2026-12'}}),/conflict/);
 await assert.rejects(lib.prepareInitialLedgerCertification(db),/conflict/);
 console.log('Q29 S01 actual ledger/epoch initial proof, 5001 rows, month parity, add/edit/confirm/unlock/delete, error rollback, exact receipts/lost ACK, schedule confirm/delta/delete/auto, unpaid/collection, receipt attach, stale epoch, dirty refusal PASS');
 sql.close();
};
module.exports=run;
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
