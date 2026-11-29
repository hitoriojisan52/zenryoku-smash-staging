'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const c=require('../scripts/native-receipt-deployment-capsule.cjs'),{verifyReceiptWitness}=require('../scripts/app-native-receipt-witness.cjs');
(async()=>{
 const seed='a'.repeat(43),auditKey='b'.repeat(64),url='https://script.google.com/macros/s/'+'c'.repeat(60)+'/exec';
 const sealed=c.seal(c.keypair(seed).getPublicKey('hex'),url);assert.equal(c.open(seed,sealed),url);assert.ok(!sealed.includes(url));assert.throws(()=>c.open('d'.repeat(43),sealed));assert.throws(()=>c.open(seed,sealed.slice(0,-1)+(sealed.endsWith('0')?'1':'0')));assert.throws(()=>c.seal(c.keypair(seed).getPublicKey('hex'),'https://wrong.invalid'));
 const {appNativeHashRequest:hmac}=await import('../d1-staging/app-native/schedule-add.mjs');
 const row={row_id:'R-SYN-123456789',kind:'reimbursement',status:'open',version:2,receipt_file_id:'FAKE-FILE-123456789'};
 const m={fileName:'fictional.pdf',mimeType:'application/pdf',size:42,sha256:'a'.repeat(64)},actor='M-SYN',at='2026-11-24T00:00:00Z';
 async function claim(op,row,version,oldFileId){
  const requestHash=await hmac(auditKey,['receipt.claim',actor,row.row_id,version,m]),marker=await hmac(auditKey,['receipt.drive',op,requestHash]);
  return {operation_id:op,operation:'receipt.claim',actor_member_id:actor,target_id:row.row_id,timestamp_raw:at,result_json:JSON.stringify({requestHash,marker,terminalId:'RA-'+marker,meta:m,version,oldFileId})};
 }
 const a=await claim('OP-SYN-CLAIM-01',row,1,''),x=JSON.parse(a.result_json);
 const b={operation_id:x.terminalId,operation:'receipt.attach',actor_member_id:actor,target_id:row.row_id,timestamp_raw:at,result_json:JSON.stringify({claimId:a.operation_id,requestHash:x.requestHash,meta:m,fileId:row.receipt_file_id,oldFileId:'',response:{rowId:row.row_id,version:2,receiptAttached:true,replaced:false}})};
 const manifest=[{claimId:a.operation_id,terminalId:b.operation_id,fileId:row.receipt_file_id,oldFileId:'',sha256:m.sha256,mimeType:m.mimeType,size:m.size,version:2}];
 const input={ledgers:[row],audits:[a,b],archives:[],known:[actor],auditKey};
 assert.deepEqual(await verifyReceiptWitness(input),{live:1,archived:0,files:1,pending:0,trashed:0,trashPending:0});
 const next=await claim('OP-SYN-CLAIM-02',row,2,row.receipt_file_id);
 assert.deepEqual(await verifyReceiptWitness({...input,audits:[a,b,next]}),{live:1,archived:0,files:1,pending:1,trashed:0,trashPending:0});
 await assert.rejects(()=>verifyReceiptWitness({...input,audits:[b]}));
 await assert.rejects(()=>verifyReceiptWitness({...input,ledgers:[{...row,receipt_file_id:'FAKE-FILE-OTHER123'}]}));
 const del={operation_id:'OP-SYN-DELETE-01',operation:'ledger.change',actor_member_id:actor,target_id:row.row_id,timestamp_raw:at,result_json:JSON.stringify({before:row,after:null,response:{action:'delete'},receiptManifest:manifest})};
 assert.deepEqual(await verifyReceiptWitness({...input,ledgers:[],audits:[a,b,del]}),{live:0,archived:1,files:1,pending:0,trashed:0,trashPending:0});
 await assert.rejects(()=>verifyReceiptWitness({...input,ledgers:[],audits:[a,b,next,del]}));
 const raw=JSON.stringify({practiceId:'PR-SYN-12345678',ledgerRemoved:[row],receiptManifest:[{rowId:row.row_id,files:manifest}]});
 const archive={operation_id:'OP-SYN-ARCHIVE-01',practice_id:'PR-SYN-12345678',chunk_index:1,chunk_count:1,status:'completed',snapshot_chunk:raw,result_json:JSON.stringify({archiveSha256:crypto.createHash('sha256').update(raw).digest('hex')})};
 assert.deepEqual(await verifyReceiptWitness({...input,ledgers:[],archives:[archive]}),{live:0,archived:1,files:1,pending:0,trashed:0,trashPending:0});
 await assert.rejects(()=>verifyReceiptWitness({...input,ledgers:[],archives:[{...archive,snapshot_chunk:raw+' '}]}));
 const d=require('../scripts/app-native-business-stage.cjs');
 assert.equal(d.expectedSchema(true,true,true,true).triggers.length,d.expectedSchema(true,true,true).triggers.length+6);
 assert.throws(()=>d.expectedSchema(true,true,false,true));
 console.log('Receipt deployment capsule and complete/pending/deleted custody witness: PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
