'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
(async()=>{
 const {preflightReceipt,uploadReceipt,readReceipt,normalizeReceipt,verifyReceiptCustody,lookupReceipt,listReceiptReview,inspectReceiptReview,trashSupersededReceipt,reconcileReceiptTrash,previewSupersededReceipt,listReceiptManagement}=await import('../d1-staging/app-native/receipt.mjs');
 const s=new DatabaseSync(':memory:');
 s.exec('PRAGMA foreign_keys=ON');
 for(const p of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/phase39/initialization-guards-candidate.sql','d1-staging/app-native/schedule-confirm-guards-candidate.sql','d1-staging/app-native/schedule-delete-guards-candidate.sql'])s.exec(fs.readFileSync(path.join(__dirname,'..',p),'utf8'));
 const sub='U'+'a'.repeat(32),ordinary='U'+'b'.repeat(32);
 s.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES('M-SYN','架空',?,1,1)").run(sub);
 s.exec("INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready','M-SYN',1,'OP-SYN-admin','2026-11-24T00:00:00Z'); INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('OP-SYN-admin','setup.admin','M-SYN','2026-11-24T00:00:00Z','app','{}'); INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES('OPENING-SYN','2026-11-24','架空初期残高',0,0,1000,'opening','confirmed',1,'M-SYN'); UPDATE app_setup_state SET state='ready',opening_row_id='OPENING-SYN',generation=2,operation_id='OP-SYN-opening' WHERE singleton_key='app'; INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('OP-SYN-opening','setup.opening','M-SYN','2026-11-24T00:00:00Z','OPENING-SYN','{}'); INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES('R-SYN-00000001','2026-11-24','架空支出',0,100,900,'reimbursement','open',1,'M-SYN'),('R-SYN-00000002','2026-11-24','架空支出',0,100,800,'reimbursement','open',1,'M-SYN');");
 s.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES('M-ORD','一般',?,1,0)").run(ordinary);
 const db={prepare(q){const bind=(...v)=>({first:async()=>s.prepare(q).get(...v)||null,all:async()=>({success:true,results:s.prepare(q).all(...v)}),exec:()=>/^SELECT /i.test(q)?{success:true,results:s.prepare(q).all(...v)}:{success:true,meta:{changes:Number(s.prepare(q).run(...v).changes)}}});return {...bind(),bind};},async batch(stmts){s.exec('BEGIN IMMEDIATE');try{const out=stmts.map(x=>x.exec());s.exec('COMMIT');return out;}catch(e){s.exec('ROLLBACK');throw e;}}};
 s.exec(fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/receipt-guards-candidate.sql'),'utf8'));
 // Isolated candidate finance fence test: actual ledger/collection adapters,
 // current schema and exact triggers, no shared fixture modification.
 {
  const {financeRecoveryDefinitions,financeRecoverySchemaMatches,inspectFinanceRecovery,closeFinanceRecovery}=await import('../d1-staging/app-native/finance-recovery.mjs');
  const {changeLedger}=await import('../d1-staging/app-native/ledger.mjs');
  const {setPayment,setCategory,setAdjustment,setExpense,saveCash}=await import('../d1-staging/app-native/collection.mjs');
  const snap=()=>JSON.stringify(s.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all()),before=snap();
  const now=new Date('2026-12-03T00:00:00Z'),args={db,verifiedLineSubject:sub,now,auditHmacKey:'b'.repeat(64),financeRecoveryEnabled:true};
  const journal={path:'ledger/change',operationId:'OP-SYN-FIN-CLOSE-01',rowId:'O-SYN-FIN-NEW',action:'add'};
  const inspect=j=>inspectFinanceRecovery({...args,body:{journal:j}});
  await assert.rejects(()=>inspect(journal)); // no immutable guards
  const deploy=require('../scripts/finance-recovery-deployment.cjs'),inv=()=>s.prepare(deploy.namespaceSql).all();
  assert.equal(deploy.financeSchemaState(inv()).installed,false);
  const plan=deploy.financeActivationPlan(inv());
  const activate=items=>{s.exec('BEGIN');try{for(const x of items){const st=s.prepare(x.sql);if(x.sql.startsWith('SELECT '))assert.equal(st.get(...x.params).authorized,1);else st.run(...x.params);}s.exec('COMMIT');}catch(e){s.exec('ROLLBACK');throw e;}};
  const bad=plan.slice();bad.splice(2,0,{sql:"SELECT json_extract('broken','$.x')",params:[]});assert.throws(()=>activate(bad));assert.equal(inv().length,0);
  activate(plan);assert.equal(inv().length,3);assert.throws(()=>deploy.financeActivationPlan(inv()));
  assert.equal(financeRecoverySchemaMatches(s.prepare("SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_finance_close_%'").all()),true);
  const p=(await inspect(journal)).data;assert.equal(p.status,'no_matching_record');
  const b={journal,observedAt:p.observedAt,proof:p.proof,confirm:'close_finance_unknown'};
  await assert.rejects(()=>closeFinanceRecovery({...args,verifiedLineSubject:ordinary,body:b}));
  await assert.rejects(()=>closeFinanceRecovery({...args,financeRecoveryEnabled:false,body:b}));
  await assert.rejects(()=>closeFinanceRecovery({...args,body:{...b,journal:{...journal,rowId:'R-WRONG'}}}));
  await assert.rejects(()=>closeFinanceRecovery({...args,now:new Date(now.getTime()+300001),body:b}));
  assert.equal((await closeFinanceRecovery({...args,body:b})).data.status,'closed_unknown');
  assert.equal((await closeFinanceRecovery({...args,body:b})).data.status,'closed_unknown');
  assert.equal((await inspect(journal)).data.status,'closed_unknown');
  const {verifyFinanceClosureEvidence}=await import('../d1-staging/app-native/finance-recovery.mjs'),evidence=s.prepare('SELECT * FROM operation_audit WHERE operation_id=?').get(journal.operationId);
  assert.equal(await verifyFinanceClosureEvidence(evidence,args.auditHmacKey),true);assert.equal(await verifyFinanceClosureEvidence({...evidence,result_json:JSON.stringify({...JSON.parse(evidence.result_json),resultHash:'0'.repeat(64)})},args.auditHmacKey),false);
  assert.equal(snap(),before);
  assert.throws(()=>s.prepare("DELETE FROM operation_audit WHERE operation_id=?").run(journal.operationId));
  assert.throws(()=>s.prepare("UPDATE operation_audit SET operation='ledger.change' WHERE operation_id=?").run(journal.operationId));
  assert.throws(()=>s.prepare("INSERT OR REPLACE INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'ledger.change','M-SYN',?,'O-SYN-FIN-NEW','{}')").run(journal.operationId,now.toISOString()));
  assert.throws(()=>s.prepare("UPDATE OR REPLACE operation_audit SET operation_id=? WHERE operation_id='OP-SYN-admin'").run(journal.operationId));
  await assert.rejects(()=>changeLedger({...args,body:{operationId:journal.operationId,rowId:journal.rowId,action:'add',kind:'other',date:'2026-12-03',label:'架空',income:1,expense:0}}));
  assert.equal(snap(),before);
  const j2={...journal,operationId:'OP-SYN-FIN-CLOSE-02',rowId:'O-SYN-FIN-NEW2'},p2=(await inspect(j2)).data;
  const v=await changeLedger({...args,body:{operationId:j2.operationId,rowId:j2.rowId,action:'add',kind:'other',date:'2026-12-03',label:'架空',income:1,expense:0}});
  assert.equal(v.ok,true);const committed=snap();
  assert.equal((await closeFinanceRecovery({...args,body:{journal:j2,observedAt:p2.observedAt,proof:p2.proof,confirm:'close_finance_unknown'}})).data.status,'committed');
  assert.equal(snap(),committed);
  const practiceId='PR-SYN-FIN-0001',participantId='M-SYN',cases=[
   ['payment',setPayment,{practiceId,participantId,completed:true,expectedVersion:0}],
   ['category',setCategory,{practiceId,participantId,category:'member',expectedVersion:0}],
   ['adjustment',setAdjustment,{practiceId,value:1,expectedVersion:0}],
   ['expense',setExpense,{practiceId,value:1,expectedVersion:0}],
   ['cash/save',saveCash,{practiceId,counts:Object.fromEntries([10000,5000,1000,500,100,50,10,5,1].map(n=>[n,0])),expectedVersion:0}]
  ];
  const fenced=[];
  for(const [path,writer,body] of cases){
   const j={path,operationId:'OP-SYN-FIN-'+path.replace('/','-'),practiceId,...(['payment','category'].includes(path)?{participantId}:{})};
   const p=(await inspect(j)).data;assert.equal(p.status,'no_matching_record');
   assert.equal((await closeFinanceRecovery({...args,body:{journal:j,observedAt:p.observedAt,proof:p.proof,confirm:'close_finance_unknown'}})).data.status,'closed_unknown');
   await assert.rejects(()=>writer({...args,body:{...body,operationId:j.operationId}}),e=>e.code==='conflict');fenced.push(j.operationId);
  }
  assert.equal(snap(),committed);
  // Test cleanup ONLY in this isolated fictional fixture.
  for(const d of financeRecoveryDefinitions)s.exec('DROP TRIGGER '+d.name);
  s.prepare("DELETE FROM operation_audit WHERE operation_id IN (?,?)").run(journal.operationId,j2.operationId);
  for(const id of fenced)s.prepare('DELETE FROM operation_audit WHERE operation_id=?').run(id);
  s.prepare("DELETE FROM ledger_rows WHERE row_id=?").run(j2.rowId);
  assert.equal(snap(),before);
  console.log('Finance recovery candidate: exact immutable fence, admin/proof/expiry, same-ID replay refusal, commit wins, unchanged ledger PASS');
 }
 const files=new Map();let count=0,reads=0,wrong=false,lose=false,advance=false;
 const store={async find({marker}){const matches=[...files.values()].filter(f=>f.marker===marker);return matches.length===1?{status:'found',fileId:matches[0].fileId}:{status:'unknown'};},async create(f){const fileId='FAKE-FILE-'+String(++count).padStart(10,'0');files.set(fileId,{...f,fileId,folderVerified:true});if(advance)s.exec("UPDATE ledger_rows SET version=version+1 WHERE row_id='R-SYN-00000002'");if(lose)throw Error('unknown');return {fileId,verifiedFile:{...files.get(fileId),folderVerified:!wrong}};},async read({marker,fileId}){reads++;const f=files.get(fileId);assert.equal(f.marker,marker);if(f.trashed)throw Error("trashed");return {...f,folderVerified:!wrong};}};
 const args={db,verifiedLineSubject:sub,now:new Date('2026-11-24T00:00:00Z'),auditHmacKey:'b'.repeat(64),store};
 const b={operationId:'OP-RECEIPT-SYN-01',rowId:'R-SYN-00000001',expectedVersion:1,fileName:'receipt.pdf',mimeType:'application/pdf',base64:Buffer.from('%PDF-1.4\nsynthetic').toString('base64')};
 const upl=(body,extra={})=>uploadReceipt({...args,body,...extra});
 const get=(body,extra={})=>readReceipt({...args,body,...extra});
 const row=id=>s.prepare('SELECT * FROM ledger_rows WHERE row_id=?').get(id);
 await assert.rejects(()=>upl(b,{verifiedLineSubject:ordinary}));
 await assert.rejects(()=>upl({...b,mimeType:'image/png'}));
 assert.equal(count,0);
 const before=row(b.rowId);const auditBefore=s.prepare('SELECT COUNT(*) n FROM operation_audit').get().n;
 let probes=0;const probe=async()=>{probes++;return {ready:true,storage:'approved-receipt-folder',revision:'receipt-management-v3',trashSupported:true}};
 const preflight=(body,extra={})=>preflightReceipt({...args,body,store:{...store,probe},...extra});
 const preflightBody={rowId:b.rowId,expectedVersion:1};
 assert.deepEqual((await preflight(preflightBody)).data,{readOnly:true,ready:true,rowId:b.rowId,version:1});
 await assert.rejects(()=>preflight(preflightBody,{verifiedLineSubject:ordinary}));await assert.rejects(()=>preflight({...preflightBody,expectedVersion:2}));assert.equal(probes,1);
 await assert.rejects(()=>preflight(preflightBody,{store:{probe:async()=>{throw Object.assign(Error('fictional'),{receiptReason:'RECEIPT_SHARING'})}}}),e=>e.code==='unavailable'&&e.detail==='RECEIPT_SHARING');
 await assert.rejects(()=>preflight(preflightBody,{store:{probe:async()=>({ready:true})}}));assert.deepEqual(row(b.rowId),before);assert.equal(s.prepare('SELECT COUNT(*) n FROM operation_audit').get().n,auditBefore);assert.equal(count,0);
 const first=await upl(b);assert.deepEqual(first.data,{rowId:b.rowId,version:2,receiptAttached:true,replaced:false});
 const after=row(b.rowId);assert.equal(after.version,2);assert.equal(after.balance_yen,before.balance_yen);assert.equal(after.expense_yen,before.expense_yen);
 assert.deepEqual(await upl(b),first);assert.equal(count,1);assert.equal(reads,0);
 assert.equal((await get({rowId:b.rowId})).data.base64,b.base64);
 await assert.rejects(()=>get({rowId:b.rowId},{verifiedLineSubject:ordinary}));
 wrong=true;await assert.rejects(()=>get({rowId:b.rowId}));wrong=false;
 const second={...b,operationId:'OP-RECEIPT-SYN-02',expectedVersion:2};
 assert.equal((await upl(second)).data.replaced,true);assert.equal(files.size,2);
 assert.equal(s.prepare("SELECT COUNT(*) n FROM operation_audit WHERE operation='receipt.attach'").get().n,2);
 assert.ok([...files.keys()].includes(after.receipt_file_id));
 const custody=await verifyReceiptCustody(db,row(b.rowId),{...args,external:true});assert.equal(custody.files.length,2);assert.equal(custody.files[1].oldFileId,after.receipt_file_id);
 assert.equal((await lookupReceipt({...args,body:{operationId:second.operationId,rowId:b.rowId,expectedVersion:2}})).data.status,'committed');
 wrong=true;await assert.rejects(()=>verifyReceiptCustody(db,row(b.rowId),{...args,external:true}));wrong=false;
 // Successful external write + lost response must neither re-upload nor attach.
 const other={...b,rowId:'R-SYN-00000002',operationId:'OP-RECEIPT-SYN-03'};
 lose=true;await assert.rejects(()=>upl(other));lose=false;
 assert.equal(count,3);assert.equal(row(other.rowId).receipt_file_id,'');
 await assert.rejects(()=>upl(other));await assert.rejects(()=>upl({...other,operationId:'OP-RECEIPT-SYN-04'}));assert.equal(count,3);
 // Unknown external results block every direct and indirect ledger mutation.
 for(const statement of ["UPDATE ledger_rows SET status='confirmed' WHERE row_id='R-SYN-00000002'","UPDATE ledger_rows SET version=version+1 WHERE row_id='R-SYN-00000002'","DELETE FROM ledger_rows WHERE row_id='R-SYN-00000002'","DELETE FROM operation_audit WHERE operation_id='OP-RECEIPT-SYN-03'","UPDATE operation_audit SET result_json='{}' WHERE operation='receipt.attach'"])assert.throws(()=>s.exec(statement),/RECEIPT_/);
 assert.equal(s.prepare("SELECT COUNT(*) n FROM operation_audit WHERE operation='receipt.claim'").get().n,3);
 await assert.rejects(()=>verifyReceiptCustody(db,row(other.rowId),{...args,external:true}));
 assert.equal((await lookupReceipt({...args,body:{operationId:other.operationId,rowId:other.rowId,expectedVersion:1}})).data.status,'unknown');
 // Admin review uses the existing actual pending claim; no writes or replay.
 const snapshot=()=>JSON.stringify({ledger:s.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all(),audits:s.prepare('SELECT * FROM operation_audit ORDER BY operation_id').all(),files:[...files.keys()]});
 const pre=snapshot(),review=await listReceiptReview({...args,body:{after:null}});
 assert.deepEqual(review.data,{readOnly:true,records:[{operationId:other.operationId,date:'2026-11-24',kind:'reimbursement',startedAt:args.now.toISOString(),replacement:false,status:'pending'}],next:null});
 assert.equal((await inspectReceiptReview({...args,body:{operationId:other.operationId}})).data.status,'verified_unattached');
 assert.equal((await inspectReceiptReview({...args,store:{...store,find:async()=>({status:'unknown'})},body:{operationId:other.operationId}})).data.status,'unknown');
 wrong=true;assert.equal((await inspectReceiptReview({...args,body:{operationId:other.operationId}})).data.status,'unverifiable');wrong=false;
 await assert.rejects(()=>listReceiptReview({...args,verifiedLineSubject:ordinary,body:{after:null}}));
 await assert.rejects(()=>inspectReceiptReview({...args,verifiedLineSubject:ordinary,body:{operationId:other.operationId}}));
 await assert.rejects(()=>inspectReceiptReview({...args,body:{operationId:second.operationId}}));
 const detailed=await inspectReceiptReview({...args,receiptRecoveryDiagnostics:true,store:{...store,find:async p=>{assert.equal(p.diagnose,true);return {status:'unknown',diagnostic:{fence:'none',observation:'none'}}}},body:{operationId:other.operationId}});
 assert.deepEqual(detailed.data,{readOnly:true,operationId:other.operationId,status:'unknown',diagnostic:{fence:'none',observation:'none'}});
 const invalid=await inspectReceiptReview({...args,receiptRecoveryDiagnostics:true,store:{...store,find:async()=>({status:'unknown',diagnostic:{fence:'none',observation:'none',secret:'private'}})},body:{operationId:other.operationId}});assert.equal(invalid.data.status,'unverifiable');assert.equal(invalid.data.diagnostic,undefined);
 await assert.rejects(()=>preflight({rowId:other.rowId,expectedVersion:1}));assert.equal(probes,1);
 assert.equal(snapshot(),pre);assert.equal(count,3);
 const {changeLedger}=await import('../d1-staging/app-native/ledger.mjs');
 const del={operationId:'OP-RECEIPT-DEL001',action:'delete',rowId:b.rowId,expectedVersion:3};
 wrong=true;await assert.rejects(()=>changeLedger({...args,body:del}));wrong=false;
 // Pending later balance blocks a preceding deletion: resolve neither by force nor retry.
 await assert.rejects(()=>changeLedger({...args,body:del}));assert.equal(row(b.rowId).receipt_file_id,custody.files[1].fileId);
 const edit={operationId:'OP-RECEIPT-EDIT01',action:'edit',rowId:b.rowId,expectedVersion:3,kind:'reimbursement',date:'2026-11-24',item:'架空修正',payee:'架空',amount:100};
 await changeLedger({...args,body:edit});assert.equal(row(b.rowId).receipt_file_id,custody.files[1].fileId);assert.equal(row(b.rowId).version,4);
 const confirm={operationId:'OP-RECEIPT-CFM001',action:'confirm',rowId:b.rowId,expectedVersion:4};await changeLedger({...args,body:confirm});assert.equal(row(b.rowId).status,'confirmed');
 await changeLedger({...args,body:{operationId:'OP-RECEIPT-UNL001',action:'unlock',rowId:b.rowId,expectedVersion:5}});assert.equal(row(b.rowId).status,'open');
 const third={...b,rowId:'R-SYN-00000003',operationId:'OP-RECEIPT-SYN-05'};
 await changeLedger({...args,body:{action:'add',kind:'reimbursement',rowId:third.rowId,operationId:'OP-RECEIPT-ADD003',date:'2026-11-24',item:'架空支出',payee:'架空',amount:50}});
 await upl(third);const thirdFile=row(third.rowId).receipt_file_id;
 await changeLedger({...args,body:{action:'delete',rowId:third.rowId,operationId:'OP-RECEIPT-DEL003',expectedVersion:2}});
 assert.equal(row(third.rowId),undefined);assert.ok(files.has(thirdFile));
 const archived=JSON.parse(s.prepare("SELECT result_json FROM operation_audit WHERE operation_id='OP-RECEIPT-DEL003'").get().result_json);assert.equal(archived.receiptManifest[0].fileId,thirdFile);
 assert.throws(()=>s.exec("DELETE FROM operation_audit WHERE operation_id='OP-RECEIPT-DEL003'"),/RECEIPT_ARCHIVE_IMMUTABLE/);
 const {addAppNativeSchedule}=await import('../d1-staging/app-native/schedule-add.mjs');
 const {confirmAppNativeSchedule}=await import('../d1-staging/app-native/schedule-confirm.mjs');
 const {previewAppNativeScheduleDelete,deleteAppNativeSchedule}=await import('../d1-staging/app-native/schedule-delete.mjs');
 const practiceId='PR-SYN-RECEIPT01';
 await addAppNativeSchedule({...args,body:{practiceId,operationId:'OP-REC-SCHED-ADD01',date:'2026-12-01',place:'架空会場',startTime:'09:00',endTime:'12:00',hours:3,remark:''}});
 await confirmAppNativeSchedule({...args,body:{practiceId,operationId:'OP-REC-SCHED-CFM01',expectedVersion:1}});
 const practiceRow='P-'+practiceId;
 await upl({...b,rowId:practiceRow,operationId:'OP-REC-SCHED-ATT01',expectedVersion:row(practiceRow).version});
 const practiceFile=row(practiceRow).receipt_file_id;
 const pd={practiceId,expectedVersion:2};
 wrong=true;await assert.rejects(()=>previewAppNativeScheduleDelete({...args,body:pd}));wrong=false;
 const preview=(await previewAppNativeScheduleDelete({...args,body:pd})).data;
 await deleteAppNativeSchedule({...args,body:{...pd,operationId:'OP-REC-SCHED-DEL01',previewToken:preview.previewToken}});
 assert.equal(row(practiceRow),undefined);assert.ok(files.has(practiceFile));
 const archive=JSON.parse(s.prepare("SELECT snapshot_chunk FROM practice_delete_archive_chunks WHERE operation_id='OP-REC-SCHED-DEL01'").get().snapshot_chunk);
 assert.equal(archive.receiptManifest[0].files[0].fileId,practiceFile);
 const stored=s.prepare("SELECT result_json FROM operation_audit WHERE operation LIKE 'receipt.%'").all();
 assert.ok(stored.every(x=>!x.result_json.includes(b.base64)));
 assert.equal((await normalizeReceipt(b)).size,18);
 // Actual Worker disposal functions against the existing D1 schema fixture.
 const oldTarget={rowId:b.rowId,attachmentId:custody.files[0].terminalId},currentTarget={rowId:b.rowId,attachmentId:custody.files[1].terminalId};
 let trashCalls=0,trashLost=false,precheckFails=false;
 function observed(p,status){const f=files.get(p.fileId);assert.ok(f);assert.equal(f.marker,p.marker);assert.equal(f.sha256,p.sha256);assert.equal(Boolean(f.trashed),status==='trashed');return {status,fileId:p.fileId,marker:p.marker,folderVerified:true,fileName:p.fileName,mimeType:p.mimeType,size:p.size,sha256:p.sha256};}
 const cleanupStore={...store,trashCheck:async p=>{if(precheckFails)throw Error('permission');return observed(p,'active');},trash:async p=>{trashCalls++;const f=files.get(p.fileId);assert.ok(!f.trashed);const claim=s.prepare("SELECT target_id FROM operation_audit WHERE operation='receipt.trash.claim' AND json_extract(result_json,'$.fileId')=?").get(p.fileId);assert.ok(claim);assert.throws(()=>s.prepare("DELETE FROM ledger_rows WHERE row_id=?").run(claim.target_id),/RECEIPT_TRASH_PENDING/);f.trashed=true;if(trashLost)throw Error('lost');return observed(p,'trashed');},trashState:async p=>observed(p,'trashed')};
 const cleanup=(body,extra={})=>trashSupersededReceipt({...args,store:cleanupStore,body,...extra});
 const reconcile=(body,extra={})=>reconcileReceiptTrash({...args,store:cleanupStore,body,...extra});
 const previewOld=(body,extra={})=>previewSupersededReceipt({...args,store:cleanupStore,body,...extra});
 await assert.rejects(()=>cleanup(oldTarget));assert.equal(trashCalls,0); // overlay not present
 s.exec(fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/receipt-trash-guards-candidate.sql'),'utf8'));
 const management=(after=null,extra={})=>listReceiptManagement({...args,body:{after},...extra});
 await assert.rejects(()=>management(null,{verifiedLineSubject:ordinary}));
 const allManagement=async()=>{let next=null,records=[];do{const p=(await management(next)).data;assert.equal(Object.values(p.counts).reduce((a,b)=>a+b,0),p.records.length);assert.ok(p.records.length<=10);records.push(...p.records);next=p.next;}while(next);assert.equal(new Set(records.map(x=>x.recordId)).size,records.length);return records;};
 let managementRecords=await allManagement();
 assert.equal(managementRecords.find(x=>x.recordId===oldTarget.attachmentId).state,'eligible');
 assert.equal(managementRecords.find(x=>x.recordId===currentTarget.attachmentId).state,'used');
 assert.ok(managementRecords.some(x=>x.state==='protected'&&x.rowId===practiceRow));
 assert.ok(managementRecords.some(x=>x.state==='unknown'&&x.mode==='upload'));
 assert.ok(!JSON.stringify(managementRecords).includes(custody.files[0].fileId));
 await assert.rejects(()=>cleanup(oldTarget,{verifiedLineSubject:ordinary}));
 await assert.rejects(()=>cleanup(currentTarget));
 await assert.rejects(()=>cleanup({rowId:third.rowId,attachmentId:archived.receiptManifest[0].terminalId}));
 assert.equal(trashCalls,0);
 assert.equal((await previewOld(oldTarget)).data.base64,b.base64);
 await assert.rejects(()=>previewOld(currentTarget));
 precheckFails=true;await assert.rejects(()=>cleanup(oldTarget));precheckFails=false;
 assert.equal(s.prepare("SELECT COUNT(*) n FROM operation_audit WHERE operation='receipt.trash.claim'").get().n,0);
 // Cross-references from a different ledger row must be blocked without claiming.
 s.exec("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id,receipt_file_id) VALUES('R-SYN-CROSSREF','2026-11-24','架空',0,0,0,'reimbursement','open',1,'M-SYN','"+custody.files[0].fileId+"')");
 await assert.rejects(()=>cleanup(oldTarget));assert.equal(trashCalls,0);
 assert.equal((await allManagement()).find(x=>x.recordId===oldTarget.attachmentId).state,'protected');
 s.exec("DELETE FROM ledger_rows WHERE row_id='R-SYN-CROSSREF'");
 const unchanged=JSON.stringify(row(b.rowId));
 assert.equal((await cleanup(oldTarget)).data.status,'trashed');assert.equal(trashCalls,1);
 assert.equal(JSON.stringify(row(b.rowId)),unchanged);assert.equal((await get({rowId:b.rowId})).data.base64,b.base64);
 assert.equal((await cleanup(oldTarget)).data.status,'trashed');assert.equal(trashCalls,1);
 assert.equal((await allManagement()).find(x=>x.recordId===oldTarget.attachmentId).state,'trashed');
 await assert.rejects(()=>previewOld(oldTarget));
 const afterCleanup=await verifyReceiptCustody(db,row(b.rowId),{...args,external:true});
 assert.equal(afterCleanup.files.length,2);assert.equal(afterCleanup.disposals[0].status,'trashed');
 assert.throws(()=>s.exec("DELETE FROM operation_audit WHERE operation='receipt.trash.done'"),/RECEIPT_TRASH_AUDIT_IMMUTABLE/);
 // Replacing again keeps the history; a lost trash response is never re-sent.
 await upl({...b,operationId:'OP-RECEIPT-SYN-06',expectedVersion:row(b.rowId).version});
 trashLost=true;await assert.rejects(()=>cleanup(currentTarget));trashLost=false;assert.equal(trashCalls,2);
 await assert.rejects(()=>cleanup(currentTarget));assert.equal(trashCalls,2);
 assert.equal((await allManagement()).find(x=>x.recordId===currentTarget.attachmentId).mode,'trash');
 await assert.rejects(()=>upl({...b,operationId:'OP-RECEIPT-SYN-07',expectedVersion:row(b.rowId).version}));
 assert.throws(()=>s.exec("UPDATE ledger_rows SET receipt_file_id='' WHERE row_id='R-SYN-00000001'"),/RECEIPT_TRASH_PENDING/);
 await assert.rejects(()=>verifyReceiptCustody(db,row(b.rowId),{...args,external:true}));
 assert.equal((await get({rowId:b.rowId})).data.base64,b.base64);
 assert.equal((await reconcile(currentTarget)).data.status,'trashed');assert.equal(trashCalls,2);
 const finalCustody=await verifyReceiptCustody(db,row(b.rowId),{...args,external:true});assert.equal(finalCustody.disposals.filter(x=>x.status==='trashed').length,2);
 // Subsequent ordinary finance edits are not blocked by already-disposed historical files.
 await changeLedger({...args,body:{...edit,operationId:'OP-RECEIPT-EDIT02',expectedVersion:row(b.rowId).version}});
 assert.equal((await verifyReceiptCustody(db,row(b.rowId),{...args,external:true})).files.length,3);
 // A subsequent real schedule deletion preserves the current file and its
 // historical chain even when an older replacement was intentionally trashed.
 const cleanupPracticeId='PR-SYN-TRASH001',cleanupRow='P-'+cleanupPracticeId;
 await addAppNativeSchedule({...args,body:{practiceId:cleanupPracticeId,operationId:'OP-TRASH-SCHED-ADD01',date:'2026-12-02',place:'架空会場',startTime:'09:00',endTime:'12:00',hours:3,remark:''}});
 await confirmAppNativeSchedule({...args,body:{practiceId:cleanupPracticeId,operationId:'OP-TRASH-SCHED-CFM01',expectedVersion:1}});
 await upl({...b,rowId:cleanupRow,operationId:'OP-TRASH-SCHED-ATT01',expectedVersion:row(cleanupRow).version});
 await upl({...b,rowId:cleanupRow,operationId:'OP-TRASH-SCHED-ATT02',expectedVersion:row(cleanupRow).version});
 const practiceCustody=await verifyReceiptCustody(db,row(cleanupRow),{...args,external:true});
 await cleanup({rowId:cleanupRow,attachmentId:practiceCustody.files[0].terminalId});
 const cleanupPd={practiceId:cleanupPracticeId,expectedVersion:2},cleanupPreview=(await previewAppNativeScheduleDelete({...args,body:cleanupPd})).data;
 await deleteAppNativeSchedule({...args,body:{...cleanupPd,operationId:'OP-TRASH-SCHED-DEL01',previewToken:cleanupPreview.previewToken}});
 assert.equal(row(cleanupRow),undefined);assert.ok(files.get(practiceCustody.files[0].fileId).trashed);assert.ok(!files.get(practiceCustody.files[1].fileId).trashed);
 await assert.rejects(()=>cleanup({rowId:cleanupRow,attachmentId:practiceCustody.files[1].terminalId}));
 // The existing deployment witness now validates disposal records, including
 // retained historical archive references, without treating them as lost files.
 const {verifyReceiptWitness}=require('../scripts/app-native-receipt-witness.cjs');
 const witnessInput={ledgers:s.prepare('SELECT row_id,kind,status,version,receipt_file_id FROM ledger_rows').all(),audits:s.prepare("SELECT * FROM operation_audit WHERE operation IN ('receipt.claim','receipt.attach','receipt.trash.claim','receipt.trash.done','ledger.change')").all(),archives:s.prepare('SELECT * FROM practice_delete_archive_chunks ORDER BY operation_id,chunk_index').all(),known:['M-SYN','M-ORD'],auditKey:args.auditHmacKey};
 // Existing fixture's practice archive stores result metadata in operation_audit.
 for(const a of witnessInput.archives)a.result_json=s.prepare('SELECT result_json FROM operation_audit WHERE operation_id=?').get(a.operation_id).result_json;
 const witness=await verifyReceiptWitness({...witnessInput,trashGuardsInstalled:true});assert.equal(witness.trashed,3);assert.equal(witness.trashPending,0);assert.equal(witness.pending,1);
 await assert.rejects(()=>verifyReceiptWitness(witnessInput));
 const bad=witnessInput.audits.map(a=>a.operation==='receipt.trash.done'?{...a,result_json:a.result_json.replace('trashed','unknown')}:a);
 await assert.rejects(()=>verifyReceiptWitness({...witnessInput,audits:bad,trashGuardsInstalled:true}));
 // V2 runtime gate and exact migration in this fictional DB only.
 const {plan}=require('../d1-staging/receipt-recovery-offline/migration.cjs'),{receiptRecoverySchemaMatches}=await import('../d1-staging/app-native/receipt-recovery-policy.mjs');
 const inventory=()=>s.prepare("SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_receipt_%'").all();
 const recoveryRow='R-SYN-RECOVERY-01',recoveryNow=new Date('2026-12-03T01:00:00Z');
 await changeLedger({...args,now:recoveryNow,body:{action:'add',kind:'reimbursement',rowId:recoveryRow,operationId:'OP-RECOVERY-ADD-01',date:'2026-12-03',item:'架空復旧',payee:'架空',amount:50}});
 const rejectedBody={...b,rowId:recoveryRow,expectedVersion:row(recoveryRow).version,operationId:'OP-RECOVERY-V2-01'};
 const {createReceiptGasStore}=await import('../d1-staging/app-native/receipt-gas-store.mjs'),crypto=require('node:crypto'),testKey='f'.repeat(64);
 const verifier=createReceiptGasStore({url:'https://script.google.com/macros/s/'+'x'.repeat(40)+'/exec',key:testKey,fetcher:()=>{throw Error('network forbidden');}}),verify=verifier.verifyNoSaveProof;
 const makeProof=p=>{const reason='RECEIPT_SHARING';return {protocol:2,status:'not_saved',marker:p.marker,requestHash:p.requestHash,reason,proofMac:crypto.createHmac('sha256',testKey).update('zs-receipt-no-save-v2\n'+JSON.stringify([2,p.marker,p.requestHash,reason])).digest('hex')};};
 const storedProof=(p,f)=>{const meta={fileName:p.fileName,mimeType:p.mimeType,size:p.size,sha256:p.sha256};return {protocol:2,status:'stored',marker:p.marker,requestHash:p.requestHash,meta,verifiedFile:f,proofMac:crypto.createHmac('sha256',testKey).update('zs-receipt-stored-v2\n'+JSON.stringify([2,p.marker,p.requestHash,f.fileId,meta])).digest('hex')};};
 let mode='reject',lastProof=null,lastStored=null,v2Calls=0;
 const v2store={...store,probeV2:async()=>({ready:true,protocol:2}),verifyNoSaveProof:verify,verifyStoredProof:verifier.verifyStoredProof,createV2:async p=>{v2Calls++;lastProof=makeProof(p);if(mode==='lost')throw Error('response lost');if(mode==='success')return store.create(p);if(mode==='lost-after-write'){const a=await store.create(p);lastStored=storedProof(p,a.verifiedFile);throw Error('response lost after save');}return lastProof;},observeV2:async()=>mode==='unknown'?{status:'unknown'}:mode==='stored'?lastStored:mode==='tampered-stored'?{...lastStored,proofMac:'0'.repeat(64)}:lastProof};
 const v2args={...args,now:recoveryNow,receiptRecoveryV2:true,store:v2store},beforeV2=row(recoveryRow);
 await assert.rejects(()=>uploadReceipt({...v2args,body:rejectedBody}));assert.equal(v2Calls,0);
 const beforeDDL=inventory();assert.equal(beforeDDL.length,10);s.exec('BEGIN');try{for(const sql of plan(beforeDDL))s.exec(sql);s.exec('COMMIT');}catch(e){s.exec('ROLLBACK');throw e;}
 assert.ok(receiptRecoverySchemaMatches(inventory()));assert.ok(!receiptRecoverySchemaMatches(inventory().slice(1)));
 const stopped=await uploadReceipt({...v2args,body:rejectedBody});assert.equal(stopped.data.status,'not_saved');assert.deepEqual(row(recoveryRow),beforeV2);assert.equal(v2Calls,1);
 const end=s.prepare("SELECT * FROM operation_audit WHERE target_id=? AND operation='receipt.abort'").get(recoveryRow);assert.ok(end);
 assert.deepEqual(await uploadReceipt({...v2args,body:rejectedBody}),stopped);assert.equal(v2Calls,1);
 const lookup=body=>lookupReceipt({...v2args,body:{operationId:body.operationId,rowId:body.rowId,expectedVersion:body.expectedVersion}});
 assert.deepEqual(await lookup(rejectedBody),stopped);
 const lostBody={...rejectedBody,operationId:'OP-RECOVERY-V2-02'};mode='lost';await assert.rejects(()=>uploadReceipt({...v2args,body:lostBody}));assert.equal(v2Calls,2);
 mode='unknown';assert.equal((await lookup(lostBody)).data.status,'unknown');assert.deepEqual(row(recoveryRow),beforeV2);
 mode='reject';assert.equal((await lookup(lostBody)).data.status,'not_saved');assert.equal(v2Calls,2);
 assert.deepEqual(row(recoveryRow),beforeV2);assert.equal((await verifyReceiptCustody(db,row(recoveryRow),{...args})).files.length,0);
 mode='success';const savedBody={...rejectedBody,operationId:'OP-RECOVERY-V2-03'};assert.equal((await uploadReceipt({...v2args,body:savedBody})).data.receiptAttached,true);assert.equal(v2Calls,3);
 assert.equal((await readReceipt({...args,body:{rowId:recoveryRow}})).data.base64,b.base64);
 assert.equal((await verifyReceiptCustody(db,row(recoveryRow),{...args,external:true})).files.length,1);
 assert.equal((await lookup(savedBody)).data.status,'committed');
 // A new V2 replacement's external save succeeds, but response is lost.
 const pendingStored={...savedBody,expectedVersion:row(recoveryRow).version,operationId:'OP-RECOVERY-V2-04'},previous=row(recoveryRow),oldCount=count;
 mode='lost-after-write';await assert.rejects(()=>uploadReceipt({...v2args,body:pendingStored}));assert.equal(count,oldCount+1);assert.equal(v2Calls,4);assert.deepEqual(row(recoveryRow),previous);
 mode='tampered-stored';await assert.rejects(()=>lookup(pendingStored));assert.deepEqual(row(recoveryRow),previous);
 mode='stored';await assert.rejects(()=>lookupReceipt({...v2args,verifiedLineSubject:ordinary,body:{operationId:pendingStored.operationId,rowId:recoveryRow,expectedVersion:pendingStored.expectedVersion}}));assert.deepEqual(row(recoveryRow),previous);
 assert.equal((await lookup({...pendingStored,expectedVersion:pendingStored.expectedVersion+1})).data.status,'unknown');
 const realProof=lastStored;lastStored=storedProof({...realProof.meta,marker:realProof.marker,requestHash:realProof.requestHash},{...realProof.verifiedFile,fileId:previous.receipt_file_id});await assert.rejects(()=>lookup(pendingStored));lastStored=realProof;
 // A validly signed proof with wrong bytes or another row's attached ID
 // must not release the pending claim even if the filename matches.
 lastStored={...realProof,verifiedFile:{...realProof.verifiedFile,base64:Buffer.from('%PDF-1.4\\nwrong bytes').toString('base64')}};await assert.rejects(()=>lookup(pendingStored));lastStored=realProof;
 lastStored=storedProof({...realProof.meta,marker:realProof.marker,requestHash:realProof.requestHash},{...realProof.verifiedFile,fileId:custody.files[1].fileId});await assert.rejects(()=>lookup(pendingStored));lastStored=realProof;
 assert.deepEqual(row(recoveryRow),previous);
 let lostCommit=false;
 const lostCommitDb={...db,async batch(stmts){const v=await db.batch(stmts);if(!lostCommit&&row(recoveryRow).version===previous.version+1){lostCommit=true;throw Error('fictional D1 commit response lost');}return v;}};
 await assert.rejects(()=>lookupReceipt({...v2args,db:lostCommitDb,body:{operationId:pendingStored.operationId,rowId:recoveryRow,expectedVersion:pendingStored.expectedVersion}}));assert.ok(lostCommit);
 assert.equal(row(recoveryRow).version,previous.version+1);assert.equal(count,oldCount+1);
 const recovered=await lookup(pendingStored);assert.equal(recovered.data.status,'committed');assert.equal(recovered.data.result.replaced,true);assert.equal(row(recoveryRow).version,previous.version+1);assert.equal(row(recoveryRow).balance_yen,previous.balance_yen);assert.equal(row(recoveryRow).expense_yen,previous.expense_yen);assert.equal(count,oldCount+1);
 assert.deepEqual(await lookup(pendingStored),recovered);assert.deepEqual((await uploadReceipt({...v2args,body:pendingStored})).data,recovered.data.result);assert.equal(v2Calls,4);assert.equal(count,oldCount+1);
 assert.equal((await verifyReceiptCustody(db,row(recoveryRow),{...args,external:true})).files.length,2);
 assert.equal((await lookupReceipt({...v2args,body:{operationId:other.operationId,rowId:other.rowId,expectedVersion:other.expectedVersion}})).data.status,'unknown');
 console.log('Receipt V2 positive recovery: original actor, signed file, atomic attach CAS, no resend, unchanged finance, legacy pending retained PASS');
 assert.throws(()=>s.exec("UPDATE ledger_rows SET version=version+1 WHERE row_id='R-SYN-00000002'"),/RECEIPT_PENDING/);
 const lockedRow=row(other.rowId),ledgerCount=s.prepare('SELECT COUNT(*) n FROM operation_audit').get().n;
 await assert.rejects(()=>changeLedger({...v2args,body:{action:'edit',kind:'reimbursement',rowId:other.rowId,expectedVersion:lockedRow.version,operationId:'OP-PENDING-EDIT-01',date:'2026-11-24',item:'架空支出',payee:'架空',amount:200}}),e=>e.code==='conflict'&&e.detail==='LEDGER_RECEIPT_PENDING');
 assert.deepEqual(row(other.rowId),lockedRow);assert.equal(s.prepare('SELECT COUNT(*) n FROM operation_audit').get().n,ledgerCount);
 await assert.rejects(()=>preflightReceipt({...v2args,store:{...v2store,probe},body:{rowId:other.rowId,expectedVersion:lockedRow.version}}),e=>e.code==='conflict'&&e.detail==='RECEIPT_PENDING');
 console.log('Receipt pending pre-write classification: ledger and upload reject without audit or finance mutation PASS');
 const afterAudit=s.prepare("SELECT * FROM operation_audit WHERE operation IN ('receipt.claim','receipt.attach','receipt.abort','receipt.trash.claim','receipt.trash.done','ledger.change')").all(),afterRows=s.prepare('SELECT row_id,kind,status,version,receipt_file_id FROM ledger_rows').all();
 assert.equal((await verifyReceiptWitness({...witnessInput,ledgers:afterRows,audits:afterAudit,trashGuardsInstalled:true})).pending,1);
 console.log('Receipt V2 runtime: exact schema gate, signed abort, lost response lookup, no replay, same-version retry, custody and legacy pending PASS');
 // Legacy closure candidate on a separate fictional migration. It cannot
 // operate on the 13-trigger live-compatible schema or a V2 claim.
 const {closeLegacyReceipt}=await import('../d1-staging/app-native/receipt.mjs'),{closeActivationPlan}=require('../scripts/receipt-management-deployment.cjs'),{receiptCloseSchemaMatches}=await import('../d1-staging/app-native/receipt-recovery-policy.mjs');
 const closeReason='ADMIN_CLOSE_NO_FILE_OBSERVED';
 const closureProof=p=>({protocol:1,status:'closed_unknown',...p,reason:closeReason,proofMac:crypto.createHmac('sha256',testKey).update('zs-receipt-legacy-close-v1\n'+JSON.stringify([1,p.marker,p.requestHash,closeReason])).digest('hex')});
 let closeCalls=0,closeMode='valid';
 const closureStore={...v2store,verifyLegacyCloseProof:verifier.verifyLegacyCloseProof,closeLegacy:async p=>{closeCalls++;return closeMode==='bad'?{...closureProof(p),proofMac:'0'.repeat(64)}:closureProof(p);}};
 const closureArgs={...v2args,store:closureStore,receiptLegacyCloseEnabled:true,body:{operationId:other.operationId,confirm:'close_legacy_unknown'}};
 await assert.rejects(()=>closeLegacyReceipt(closureArgs));assert.equal(closeCalls,0);
 const cplan=closeActivationPlan(inventory(),{ready:true,protocol:1,permanentFence:true});
 const beforeSchema=inventory(),beforeCloseRow=row(other.rowId),beforeCloseAudit=s.prepare("SELECT COUNT(*) n FROM operation_audit").get().n;
 s.exec('BEGIN');try{for(const sql of cplan){const q=s.prepare(sql.sql);if(sql.sql.startsWith('SELECT '))assert.equal(q.get(...sql.params).authorized,1);else q.run(...sql.params);}s.exec('COMMIT');}catch(e){s.exec('ROLLBACK');throw e;}
 assert.equal(inventory().length,16);assert.ok(receiptCloseSchemaMatches(inventory()));assert.ok(receiptRecoverySchemaMatches(inventory()));assert.equal(beforeSchema.length,13);
 assert.throws(()=>s.exec("UPDATE ledger_rows SET version=version+1 WHERE row_id='R-SYN-00000002'"),/RECEIPT_PENDING/);
 await assert.rejects(()=>closeLegacyReceipt({...closureArgs,receiptLegacyCloseEnabled:false}));await assert.rejects(()=>closeLegacyReceipt({...closureArgs,verifiedLineSubject:ordinary}));assert.equal(closeCalls,0);
 closeMode='bad';await assert.rejects(()=>closeLegacyReceipt(closureArgs));assert.deepEqual(row(other.rowId),beforeCloseRow);assert.equal(s.prepare("SELECT COUNT(*) n FROM operation_audit").get().n,beforeCloseAudit);
 closeMode='valid';const closed=await closeLegacyReceipt(closureArgs);assert.equal(closed.data.status,'closed_unknown');assert.deepEqual(row(other.rowId),beforeCloseRow);assert.equal(closeCalls,2);
 assert.deepEqual(await closeLegacyReceipt(closureArgs),closed);assert.equal(closeCalls,2);
 assert.deepEqual((await lookupReceipt({...v2args,body:{operationId:other.operationId,rowId:other.rowId,expectedVersion:other.expectedVersion}})).data,closed.data);
 const beforeLocalCheck=s.prepare("SELECT COUNT(*) n FROM operation_audit").get().n;
 let diagnosticRemoteCalls=0;
 const diagnostic=body=>lookupReceipt({...v2args,store:{observeV2:async()=>{diagnosticRemoteCalls++;throw Error('read-only diagnosis must not call GAS');}},body:{...body,readOnly:true}});
 assert.deepEqual((await diagnostic({operationId:other.operationId,rowId:other.rowId,expectedVersion:other.expectedVersion})).data,closed.data);
 assert.deepEqual((await diagnostic({operationId:'OP-SYN-NO-CLAIM-02',rowId:other.rowId,expectedVersion:other.expectedVersion})).data,{status:'no_matching_claim'});
 assert.equal((await diagnostic({operationId:other.operationId,rowId:other.rowId,expectedVersion:other.expectedVersion+1})).data.status,'unknown');
 assert.equal(diagnosticRemoteCalls,0);assert.equal(s.prepare("SELECT COUNT(*) n FROM operation_audit").get().n,beforeLocalCheck);
 assert.throws(()=>s.exec("DELETE FROM operation_audit WHERE operation='receipt.close'"),/RECEIPT_CLOSE_IMMUTABLE/);
 assert.equal((await verifyReceiptCustody(db,row(other.rowId),{...args})).files.length,0);
 const countBeforeRetry=count,redo={...other,operationId:'OP-LEGACY-CLOSE-RETRY',expectedVersion:row(other.rowId).version};mode='success';assert.equal((await uploadReceipt({...v2args,body:redo})).data.receiptAttached,true);assert.equal(count,countBeforeRetry+1);
 assert.equal((await verifyReceiptCustody(db,row(other.rowId),{...args,external:true})).files.length,1);
 const finalAudits=s.prepare("SELECT * FROM operation_audit WHERE operation IN ('receipt.claim','receipt.attach','receipt.abort','receipt.close','receipt.trash.claim','receipt.trash.done','ledger.change')").all(),finalRows=s.prepare("SELECT row_id,kind,status,version,receipt_file_id FROM ledger_rows").all();
 assert.equal((await verifyReceiptWitness({...witnessInput,ledgers:finalRows,audits:finalAudits,trashGuardsInstalled:true,closeGuardsInstalled:true})).pending,0);
 await assert.rejects(()=>verifyReceiptWitness({...witnessInput,ledgers:finalRows,audits:finalAudits,trashGuardsInstalled:true}));
 const forgedClose=finalAudits.map(a=>a.operation==='receipt.close'?{...a,result_json:JSON.stringify({...JSON.parse(a.result_json),resultHash:'0'.repeat(64)})}:a);
 await assert.rejects(()=>verifyReceiptWitness({...witnessInput,ledgers:finalRows,audits:forgedClose,trashGuardsInstalled:true,closeGuardsInstalled:true}));
 console.log('Receipt legacy close: exact 13->16, admin permission, signed freeze, immutable terminal, no finance mutation, retry with new marker PASS');
 console.log('Native receipt superseded trash / protected current and archived / cross-reference / unknown-result reconciliation: PASS (SQLite + fictional storage)');

 // Optional receipt candidate uses the real adapter + existing 16 guards.
 // All fixtures here are fictional. No route or deployment is activated.
 {
  const {stageOptionalReceipt,attachOptionalReceipt,optionalReceiptDefinitions}=await import('../d1-staging/app-native/receipt.mjs');
  const fixed=Date.now();let tick=fixed;
  const opt={...v2args,receiptOptionalEnabled:true,clock:()=>tick};
  const body=op=>({...b,rowId:recoveryRow,expectedVersion:row(recoveryRow).version,operationId:op});
  const stage=(b,extra={})=>stageOptionalReceipt({...opt,body:b,...extra});
  const attach=(r,extra={})=>attachOptionalReceipt({...opt,body:{operationId:r.operationId,rowId:r.rowId,ticket:r.ticket},...extra});
  await assert.rejects(()=>stage(body('OP-OPTIONAL-NO-GUARD')));
  const {optionalInventorySql,optionalSchemaState,optionalActivationPlan}=require('../scripts/optional-receipt-deployment.cjs'),optInventory=()=>s.prepare(optionalInventorySql).all();
  const {financeRecoveryDefinitions}=await import('../d1-staging/app-native/finance-recovery.mjs');
  for(const d of financeRecoveryDefinitions)s.exec(d.sql);
  const finInventory=()=>s.prepare("SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_finance_close_%'").all();
  const beforeOptional=inventory(),activationArgs={receipt:beforeOptional,finance:finInventory(),optional:optInventory(),flagOn:true,probeV2:{ready:true,protocol:2},probeClose:{ready:true,protocol:1,permanentFence:true}};
  assert.deepEqual(await optionalSchemaState(beforeOptional,optInventory()),{installed:false});
  await assert.rejects(()=>optionalActivationPlan({...activationArgs,receipt:beforeOptional.slice(1)}));
  await assert.rejects(()=>optionalActivationPlan({...activationArgs,flagOn:false}));
  await assert.rejects(()=>optionalActivationPlan({...activationArgs,finance:[]}));
  await assert.rejects(()=>optionalActivationPlan({...activationArgs,probeV2:{ready:false,protocol:2}}));
  const activation=await optionalActivationPlan(activationArgs);
  const execute=items=>{s.exec('BEGIN');try{for(const x of items){const st=s.prepare(x.sql);if(x.sql.startsWith('SELECT '))assert.equal(st.get(...x.params).authorized,1);else st.run(...x.params);}s.exec('COMMIT');}catch(e){s.exec('ROLLBACK');throw e;}};
  const broken=activation.slice();broken.splice(broken.findIndex(x=>x.sql.startsWith('CREATE TRIGGER'))+1,0,{sql:"SELECT json_extract('broken','$.x')",params:[]});
  assert.throws(()=>execute(broken));assert.equal(optInventory().length,0);
  // A prior Worker may insert a legacy claim between observation and DDL.
  s.exec('SAVEPOINT optional_race');
  try{
   s.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'receipt.claim',?,?,?,?)").run('OP-OPTIONAL-RACED-LEGACY','M-SYN',new Date(fixed).toISOString(),recoveryRow,JSON.stringify({terminalId:'OP-OPTIONAL-RACED-TERM'}));
   const first=activation[0];assert.throws(()=>s.prepare(first.sql).get(...first.params));
  }finally{s.exec('ROLLBACK TO optional_race; RELEASE optional_race');}
  assert.equal(optInventory().length,0);
  // Real SQLite plus mocked external actions exercises the one-attempt sequencer.
  const deployment0=require('../scripts/optional-receipt-deployment.cjs');
  const env={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_WORKFLOW_REF:'hitoriojisan52/zenryoku-smash-staging/.github/workflows/app-native-business-stage.yml@refs/heads/main',GITHUB_RUN_ID:'123',GITHUB_SHA:'a'.repeat(40),ZS_APP_STAGE_MODE:'update-schedule',ZS_APP_STAGE_SETUP_ACTIVATION:'20261124-schedule-test-approved',ZS_APP_STAGE_OPTIONAL_RECEIPT:'20261203-optional-receipt-approved'};
  const ctx={account:'a'.repeat(32),id:'12345678-1234-1234-1234-123456789abc',d1Token:'fictional',channel:'2012771887',messaging:{channel:'2012782629'},origin:'https://zenryoku-smash-app-native-business-stage.fictional.workers.dev'};
  const version0='12345678-1234-1234-1234-123456789abc',version1='12345678-1234-1234-1234-123456789abd';
  const bflag=name=>({name,type:'plain_text',text:'true'}),priorBindings=['APP_NATIVE_RECEIPT_MANAGEMENT_ENABLED','APP_NATIVE_RECEIPT_RECOVERY_V2','APP_NATIVE_RECEIPT_LEGACY_CLOSE_ENABLED','APP_NATIVE_FINANCE_RECOVERY_ENABLED'].map(bflag);
  let enabled=false,ddlCalls=0,flagCalls=0,events=[],fault='',quotaChecks=0;
  const adapters={c:ctx,env,verifyRollout:async()=>env.GITHUB_SHA+':'+env.GITHUB_RUN_ID,assertMain:async()=>{},verifyQuota:async()=>{quotaChecks++;return fault!=='quota'&&!(fault==='late-quota'&&enabled)},observe:async()=>({schema:'ready',targetVerified:true,bindingsVerified:true,surface:{settings:{bindings:enabled?[...priorBindings,bflag(deployment0.flag)]:priorBindings}},receipt:inventory(),finance:finInventory(),optional:optInventory(),custody:{pending:fault==='old-pending'?1:0,trashPending:0},snapshot:fault==='changed'&&enabled?'b'.repeat(64):'a'.repeat(64),version:enabled?version1:version0}),bookmark:async()=>({bookmark:'fictional-bookmark'}),enableFlag:async()=>{flagCalls++;enabled=true;if(fault==='flag-lost')throw Error('flag result lost')},verifyGate:async()=>fault!=='gate',probe:async()=>({v2:activationArgs.probeV2,close:activationArgs.probeClose}),record:x=>events.push(x),fetcher:async(url,options)=>{ddlCalls++;assert.ok(url.endsWith('/d1/database/'+ctx.id+'/query'));const {batch}=JSON.parse(options.body);execute(batch);if(fault==='ddl-lost')throw Error('response lost');return {ok:true,redirected:false,json:async()=>({success:true,result:batch.map(x=>({success:true,results:x.sql.startsWith('SELECT ')?[{authorized:1}]:[]}))})}}};
  for(const [f,flags] of [['quota',0],['old-pending',0],['flag-lost',1],['changed',1],['gate',1],['late-quota',1]]){
   enabled=false;flagCalls=ddlCalls=quotaChecks=0;events=[];fault=f;
   await assert.rejects(()=>deployment0.runOptionalActivation(adapters));assert.equal(flagCalls,flags,f);assert.equal(ddlCalls,0,f);assert.equal(optInventory().length,0,f);
  }
  enabled=false;flagCalls=ddlCalls=0;events=[];fault='';
  await assert.rejects(()=>deployment0.runOptionalActivation({...adapters,env:{...env,GITHUB_RUN_ATTEMPT:'2'}}));
  await assert.rejects(()=>deployment0.runOptionalActivation({...adapters,verifyRollout:async()=>''}));
  assert.equal(flagCalls,0);assert.equal(ddlCalls,0);
  // Commit then lose DDL response: no second dispatch, no blind rollback.
  fault='ddl-lost';await assert.rejects(()=>deployment0.runOptionalActivation(adapters));
  assert.equal(flagCalls,1);assert.equal(ddlCalls,1);assert.equal(optInventory().length,3);assert.deepEqual(events,['FLAG_DISPATCH','DDL_DISPATCH']);
  await assert.rejects(()=>deployment0.runOptionalActivation(adapters));assert.equal(flagCalls,1);assert.equal(ddlCalls,1);
  // Fixture-only reset to prove a complete normal attempt. Production never drops guards.
  for(const d of optionalReceiptDefinitions)s.exec('DROP TRIGGER '+d.name);
  enabled=false;flagCalls=ddlCalls=quotaChecks=0;events=[];fault='';
  assert.deepEqual(await deployment0.runOptionalActivation(adapters),{ready:true,version:version1});
  assert.equal(flagCalls,1);assert.equal(ddlCalls,1);assert.deepEqual(events,['FLAG_DISPATCH','DDL_DISPATCH','READY']);
  assert.deepEqual(inventory(),beforeOptional);assert.deepEqual(finInventory(),activationArgs.finance);assert.equal(optInventory().length,3);
  console.log('Optional activation sequencer: verified prior rollout, quota, pending, flag-first, atomic DDL, lost response no resend, exact readback PASS');
  assert.deepEqual(await optionalSchemaState(inventory(),optInventory()),{installed:true});
  await assert.rejects(()=>optionalActivationPlan({...activationArgs,optional:optInventory()}));
  await assert.rejects(()=>optionalSchemaState(inventory(),optInventory().slice(1)));
  assert.throws(()=>execute(activation));assert.equal(optInventory().length,3);
  assert.equal(inventory().length,16);
  await assert.rejects(()=>stage(body('OP-OPTIONAL-DISABLED'),{receiptOptionalEnabled:false}));
  await assert.rejects(()=>stage(body('OP-OPTIONAL-UNAUTH'),{verifiedLineSubject:ordinary}));
  const pending=()=>s.prepare("SELECT COUNT(*) n FROM operation_audit c WHERE c.operation='receipt.claim' AND NOT EXISTS(SELECT 1 FROM operation_audit a WHERE a.operation_id=json_extract(c.result_json,'$.terminalId'))").get().n;
  assert.equal(pending(),0);
  const old=row(recoveryRow),lost=body('OP-OPTIONAL-LOST-01'),startCalls=v2Calls;
  mode='lost-after-write';
  assert.deepEqual((await stage(lost)).data,{status:'skipped',reason:'RECEIPT_OPTIONAL_STORE'});
  assert.equal(v2Calls,startCalls+1);assert.equal(pending(),0);
  assert.deepEqual(row(recoveryRow),old);
  // Same request never invokes Drive twice, even if its first response vanished.
  assert.deepEqual((await stage(lost)).data,{status:'skipped',reason:'RECEIPT_OPTIONAL_RESERVATION'});assert.equal(v2Calls,startCalls+1);
  // Simulate an old worker whose upload request crossed the flag transition.
  await assert.rejects(()=>upl(lost,{...opt,now:new Date(tick)}),e=>e.code==='result_unknown');
  assert.equal(v2Calls,startCalls+1);assert.equal(pending(),0);assert.deepEqual(row(recoveryRow),old);
  await assert.rejects(()=>upl({...lost,operationId:'OP-OLD-WORKER-NEW-ID'},{...opt,now:new Date(tick)}),e=>e.code==='result_unknown');
  assert.equal(v2Calls,startCalls+1);assert.equal(pending(),0);assert.deepEqual(row(recoveryRow),old);
  await changeLedger({...args,now:new Date(tick),body:{action:'edit',kind:'reimbursement',rowId:recoveryRow,expectedVersion:old.version,operationId:'OP-OPTIONAL-FIN-EDIT',date:'2026-12-03',item:'架空復旧',payee:'架空',amount:51}});
  assert.equal(row(recoveryRow).expense_yen,51);assert.equal(row(recoveryRow).receipt_file_id,old.receipt_file_id);assert.equal(pending(),0);
  const unrelated=s.prepare("SELECT * FROM operation_audit WHERE operation_id='OP-OPTIONAL-FIN-EDIT'").get();
  assert.throws(()=>s.prepare("INSERT OR REPLACE INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'receipt.optional.stage','M-SYN',?,?,'{}')").run(unrelated.operation_id,unrelated.timestamp_raw,recoveryRow),/OPTIONAL_RECEIPT_IMMUTABLE/);
  assert.deepEqual(s.prepare("SELECT * FROM operation_audit WHERE operation_id=?").get(unrelated.operation_id),unrelated);
  assert.throws(()=>s.prepare("UPDATE operation_audit SET operation_id=?,operation='receipt.claim',result_json='{}' WHERE operation_id=?").run(lost.operationId,unrelated.operation_id),/OPTIONAL_RECEIPT_IMMUTABLE/);
  mode='reject';assert.deepEqual((await stage(body('OP-OPTIONAL-ACL-01'))).data,{status:'skipped',reason:'RECEIPT_SHARING'});assert.equal(pending(),0);
  mode='success';const stale=(await stage(body('OP-OPTIONAL-STALE-01'))).data;
  assert.equal(stale.status,'ready');assert.equal(Object.hasOwn(stale,'fileId'),false);assert.equal(pending(),0);
  assert.throws(()=>s.exec("UPDATE operation_audit SET result_json='{}' WHERE operation='receipt.optional.stage'"),/OPTIONAL_RECEIPT_IMMUTABLE/);
  assert.throws(()=>s.exec("DELETE FROM operation_audit WHERE operation='receipt.optional.ready'"),/OPTIONAL_RECEIPT_IMMUTABLE/);
  const stageRecord=s.prepare("SELECT * FROM operation_audit WHERE operation='receipt.optional.stage' LIMIT 1").get();
  assert.throws(()=>s.prepare("INSERT OR REPLACE INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'ledger.change','M-SYN',?,?,'{}')").run(stageRecord.operation_id,stageRecord.timestamp_raw,recoveryRow),/OPTIONAL_RECEIPT_IMMUTABLE/);
  // Finance can change during a staged upload. Old ticket cannot attach.
  s.prepare("UPDATE ledger_rows SET version=version+1 WHERE row_id=?").run(recoveryRow);
  await assert.rejects(()=>attach(stale));assert.equal(pending(),0);
  const expired=(await stage(body('OP-OPTIONAL-EXPIRY-01'))).data;tick+=60000;
  await assert.rejects(()=>attach(expired));assert.equal(pending(),0);tick=fixed;
  const delayed=(await stage(body('OP-OPTIONAL-LATE-DB-01'))).data,beforeDelayed=row(recoveryRow);
  const lateDb={...db,prepare:q=>db.prepare(q.replaceAll("julianday('now')","julianday('2099-01-01')"))};
  assert.deepEqual((await attach(delayed,{db:lateDb})).data,{status:'not_confirmed',reason:'RECEIPT_OPTIONAL_ACK'});
  assert.deepEqual(row(recoveryRow),beforeDelayed);assert.equal(pending(),0);
  const fresh=(await stage(body('OP-OPTIONAL-SUCCESS-01'))).data,preAttach=row(recoveryRow);
  assert.equal(fresh.status,'ready');await assert.rejects(()=>attach(fresh,{verifiedLineSubject:ordinary}));
  await assert.rejects(()=>attach({...fresh,ticket:'0'.repeat(64)}));
  const result=(await attach(fresh)).data;assert.equal(result.status,'attached');assert.equal(result.replaced,true);
  assert.equal(row(recoveryRow).version,preAttach.version+1);assert.equal(row(recoveryRow).expense_yen,preAttach.expense_yen);assert.equal(row(recoveryRow).balance_yen,preAttach.balance_yen);
  assert.equal(pending(),0);await assert.rejects(()=>attach(fresh));
  const committedClaim=s.prepare("SELECT * FROM operation_audit WHERE operation_id=?").get(fresh.operationId);
  for(const key of [fresh.operationId,JSON.parse(committedClaim.result_json).terminalId]){
   assert.throws(()=>s.prepare("INSERT OR REPLACE INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'ledger.change','M-SYN',?,?,'{}')").run(key,new Date(tick).toISOString(),recoveryRow),/OPTIONAL_RECEIPT_IMMUTABLE/);
  }
  await verifyReceiptCustody(db,row(recoveryRow),{...args,external:true});
  // Simulate a response lost after the actual atomic DB transaction.
  const last=(await stage(body('OP-OPTIONAL-DB-LOSS-01'))).data;
  const losingDb={...db,batch:async stmts=>{const out=await db.batch(stmts);if(stmts.length>=8)throw Error('response lost after commit');return out;}};
  const beforeLoss=row(recoveryRow);
  assert.deepEqual((await attach(last,{db:losingDb})).data,{status:'not_confirmed',reason:'RECEIPT_OPTIONAL_ACK'});
  assert.equal(row(recoveryRow).version,beforeLoss.version+1);assert.equal(pending(),0);
  await verifyReceiptCustody(db,row(recoveryRow),{...args,external:true});
  const optionalAudits=s.prepare("SELECT * FROM operation_audit WHERE operation IN ('receipt.claim','receipt.attach','receipt.abort','receipt.close','receipt.trash.claim','receipt.trash.done','ledger.change','receipt.optional.stage','receipt.optional.ready')").all();
  const allRows=s.prepare("SELECT row_id,kind,status,version,receipt_file_id FROM ledger_rows").all();
  const input={...witnessInput,ledgers:allRows,audits:optionalAudits,trashGuardsInstalled:true,closeGuardsInstalled:true,optionalGuardsInstalled:true};
  const witness=await verifyReceiptWitness(input);
  assert.equal(witness.pending,0);assert.equal(witness.optionalStages,7);assert.equal(witness.optionalStorageUnverified,2);assert.equal(witness.optionalUnattached,3);assert.equal(witness.optionalAttached,2);
  await assert.rejects(()=>verifyReceiptWitness({...input,optionalGuardsInstalled:false}));
  for(const kind of ['receipt.optional.stage','receipt.optional.ready']){
   const target=optionalAudits.find(a=>a.operation===kind);
   const forged=optionalAudits.map(a=>a.operation_id===target.operation_id?{...a,result_json:JSON.stringify({...JSON.parse(a.result_json),[kind.endsWith('stage')?'seal':'ticket']:'0'.repeat(64)})}:a);
   await assert.rejects(()=>verifyReceiptWitness({...input,audits:forged}));
  }
  const deployment=require('../scripts/optional-receipt-deployment.cjs'),stageDeploy=require('../scripts/app-native-business-stage.cjs');
  const f=name=>({name,type:'plain_text',text:'true'}),bindings=[f('APP_NATIVE_RECEIPT_MANAGEMENT_ENABLED'),f('APP_NATIVE_RECEIPT_RECOVERY_V2'),f('APP_NATIVE_RECEIPT_LEGACY_CLOSE_ENABLED'),f(deployment.flag)];
  assert.equal(deployment.optionalFromSurface({settings:{bindings:[]}}),false);
  assert.equal(deployment.optionalFromSurface({settings:{bindings}}),true);
  assert.throws(()=>deployment.optionalFromSurface({settings:{bindings:[f(deployment.flag)]}}));
  assert.throws(()=>deployment.optionalFromSurface({settings:{bindings:[...bindings,f(deployment.flag)]}}));
  assert.throws(()=>deployment.optionalOverlayState(false,optInventory()));
  assert.throws(()=>deployment.optionalOverlayState(true,optInventory().slice(1)));
  deployment.requireOptionalReady(false,false);deployment.requireOptionalReady(true,true);
  assert.throws(()=>deployment.requireOptionalReady(true,false));assert.throws(()=>deployment.requireOptionalReady(false,true));
  const tables=stageDeploy.expectedSchema(true,true,true).tables.filter(n=>n!=='zs_app_business_stage_guard'&&!n.startsWith('app_auth_')&&!n.startsWith('app_liff_'));
  const wargs=[tables,true,true,true,true,true,true,true,true,true,true,true,true,true];
  assert.ok(!stageDeploy.setupWitnessSql(...wargs).includes("'receipt.optional.stage'"));
  assert.ok(stageDeploy.setupWitnessSql(...wargs,true).includes("'receipt.optional.stage','receipt.optional.ready'"));
  assert.throws(()=>stageDeploy.setupWitnessSql(...wargs.slice(0,-1),false,true),/OPTIONAL_RECEIPT_WITNESS_SCOPE/);
  const fixture={origin:'https://fictional.workers.dev'},requests=[];
  const fetcher=async(url,opts)=>{const route=url.split('/').at(-1);requests.push(route);return {redirected:false,status:route==='upload'?404:opts.headers.origin!==fixture.origin?403:401};};
  assert.equal(await stageDeploy.inspectReceipt(fixture,fetcher,true,true,true,true),true);
  assert.ok(requests.includes('optional-stage')&&requests.includes('optional-attach')&&requests.includes('upload'));
  assert.equal(await stageDeploy.inspectReceipt(fixture,async(url,opts)=>url.endsWith('/upload')?{redirected:false,status:401}:fetcher(url,opts),true,true,true,true),false);
  console.log('Optional receipt deployment inventory, transitional stop, audit allowlist and anonymous gate PASS');
  console.log('Optional receipt activation exact guards, rollback, no replay, DB deadline, retained stage custody and signed witness PASS');
  console.log('Optional receipt candidate: nonblocking stage, no replay, finance edit, expiry, CAS, immutable stage and atomic attach PASS');
 }


 // Predecessor proof is read-only. Fixtures cannot replace the actual pin.
 {
  const {verifyOptionalRollout,verifyOptionalRolloutAgainstPin}=require('../scripts/optional-receipt-rollout.cjs');
  const repo='hitoriojisan52/zenryoku-smash-staging',wf='.github/workflows/app-native-business-stage.yml',pin={id:100,sha:'a'.repeat(40)},rev='b'.repeat(40),repoObj={full_name:repo};
  const env={GITHUB_REPOSITORY:repo,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_WORKFLOW_REF:repo+'/'+wf+'@refs/heads/main',GITHUB_RUN_ID:'200',GITHUB_SHA:rev,ZS_APP_STAGE_MODE:'update-schedule',ZS_APP_STAGE_SETUP_ACTIVATION:'20261124-schedule-test-approved',ZS_APP_STAGE_OPTIONAL_RECEIPT:'20261203-optional-receipt-approved',GH_TOKEN:'t'.repeat(40)};
  const pr=(number,branch,sha,at)=>({number,state:'closed',merged_at:at,merge_commit_sha:sha,base:{ref:'main',repo:repoObj},head:{ref:branch,repo:repoObj}});
  const prior={id:100,head_sha:pin.sha,workflow_id:428600337,path:wf,repository:repoObj,head_branch:'main',event:'push',run_attempt:1,status:'completed',conclusion:'success',created_at:'2026-12-03T08:00:01Z',head_commit:{message:'Merge PR #874: fixture'}};
  const current={...prior,id:200,head_sha:rev,status:'in_progress',conclusion:null,created_at:'2026-12-03T09:00:01Z',head_commit:{message:'approved-optional-receipt-20261203: fixture'}};
  const steps=['Verify current main before any remote action','Verify current D1 daily reserve before ordinary stage update','Dedicated approved stage action'].map((name,i)=>({name,number:i+1,status:'completed',conclusion:'success'}));
  const jobs=Object.entries({'offline-safety':'success','quota-preflight':'skipped','receipt-discovery-key':'skipped','receipt-discovery':'skipped','manual-new-business-stage-only':'success'}).map(([name,conclusion])=>({name,conclusion,run_id:100,status:'completed',...(name==='manual-new-business-stage-only'?{steps}:{})}));
  const endpoints={'pulls/874':pr(874,'feat/optional-receipt-20261203',pin.sha,'2026-12-03T08:00:00Z'),'pulls?state=closed&head=hitoriojisan52:fix/optional-receipt-activation-20261203&base=main&per_page=10':[pr(999,'fix/optional-receipt-activation-20261203',rev,'2026-12-03T09:00:00Z')],'actions/runs/100':prior,'actions/runs/100/jobs?filter=latest&per_page=100':{total_count:5,jobs},['compare/'+pin.sha+'...'+rev]:{status:'ahead',base_commit:{sha:pin.sha},merge_base_commit:{sha:pin.sha},behind_by:0,ahead_by:1,total_commits:1,commits:[{sha:rev}]},['actions/workflows/428600337/runs?branch=main&created='+encodeURIComponent('>='+prior.created_at)+'&per_page=100']:{total_count:2,workflow_runs:[current,prior]}};
  const copy=()=>JSON.parse(JSON.stringify(endpoints));let calls=0;
  const mock=(data=copy(),link=false)=>async(url,opts)=>{calls++;assert.equal(opts.method,'GET');assert.equal(opts.redirect,'manual');const key=url.slice(('https://api.github.com/repos/'+repo+'/').length);assert.ok(Object.hasOwn(data,key));return {ok:true,redirected:false,headers:{get:()=>link?'next':null},json:async()=>data[key]};};
  await assert.rejects(()=>verifyOptionalRolloutAgainstPin(env,null,{fetcher:mock()}),/ROLLOUT_NOT_PROVEN/);assert.equal(calls,0);
  await assert.rejects(()=>verifyOptionalRollout({...env,GITHUB_RUN_ATTEMPT:'2'},{fetcher:mock()}),/ROLLOUT_NOT_PROVEN/);assert.equal(calls,0);
  const deploy=require('../scripts/optional-receipt-deployment.cjs');
  assert.equal(deploy.optionalActivationRequest(env,'update-schedule'),true);
  assert.equal(deploy.optionalActivationRequest({...env,ZS_APP_STAGE_OPTIONAL_RECEIPT:''},'update-schedule'),false);
  for(const e of [{...env,GITHUB_RUN_ATTEMPT:'2'},{...env,ZS_APP_STAGE_FINANCE_RECOVERY:'other'},{...env,GITHUB_EVENT_NAME:'workflow_dispatch'},{...env,ZS_APP_STAGE_OPTIONAL_RECEIPT:'wrong'}])assert.throws(()=>deploy.optionalActivationRequest(e,'update-schedule'));
  const now=Date.parse('2026-12-03T09:00:00Z'),q=(r,w)=>({account:'a'.repeat(32),token:'t'.repeat(40),now,fetcher:async()=>({ok:true,redirected:false,json:async()=>({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:r===null?[]:[{dimensions:{date:'2026-12-03'},sum:{rowsRead:r,rowsWritten:w}}]}]}}})})});
  assert.equal(await deploy.requireOptionalQuota(q(3499999,69999),()=>{}),true);
  for(const [r,w] of [[3500000,1],[1,70000],[null,null]])await assert.rejects(()=>deploy.requireOptionalQuota(q(r,w),()=>{}));
  assert.equal(await verifyOptionalRolloutAgainstPin(env,pin,{fetcher:mock()}),rev+':200');assert.equal(calls,6);
  const k=Object.keys(endpoints);
  for(const mutate of [d=>{d[k[0]].merge_commit_sha=rev;},d=>{d[k[1]][0].head.ref='other';},d=>{d[k[2]].head_commit.message='approved-other: wrong';},d=>{d[k[2]].run_attempt=2;},d=>{d[k[3]].jobs[4].steps[1].conclusion='skipped';},d=>{d[k[3]].jobs[4].steps[2].number=1;},d=>{d[k[4]].behind_by=1;},d=>{d[k[5]].total_count=3;},d=>{d[k[5]].workflow_runs[0].head_commit.message='Merge PR #999';},d=>{d[k[5]].workflow_runs[1].created_at='2026-12-03T08:01:01Z';}]){
   const d=copy();mutate(d);await assert.rejects(()=>verifyOptionalRolloutAgainstPin(env,pin,{fetcher:mock(d)}),/ROLLOUT_NOT_PROVEN/);
  }
  const count=calls;
  for(const e of [{...env,GITHUB_RUN_ATTEMPT:'2'},{...env,ZS_APP_STAGE_FINANCE_RECOVERY:'other'},{...env,GITHUB_REF:'refs/heads/test'},{...env,GH_TOKEN:''}])await assert.rejects(()=>verifyOptionalRolloutAgainstPin(e,pin,{fetcher:mock()}),/ROLLOUT_NOT_PROVEN/);
  assert.equal(calls,count);await assert.rejects(()=>verifyOptionalRolloutAgainstPin(env,pin,{fetcher:mock(copy(),true)}),/ROLLOUT_NOT_PROVEN/);
  console.log('Optional receipt rollout: unpinned refusal, exact prior ordinary run, merge, ancestry, no intervening run, mixed scope and pagination refusal PASS');
 }

 console.log('Native receipt claim / attach / replacement / authenticated read / unknown result: PASS (SQLite + fictional storage)');
})().catch(e=>{console.error(e);process.exitCode=1;});
