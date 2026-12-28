'use strict';
// Only this fixed positive-only plan from the successful one-time preview is
// executable. Never replace these counts using workflow inputs or live rows.
const {createHmac}=require('node:crypto');
const candidate=require('./production-practice-reward-recovery-candidate.cjs');
const MAX_READ=1500000,MAX_WRITE=1000; // three bounded 500k projections; reserve checked before sending
const EXPECTED=Object.freeze({ready:1,eligible:48,excluded:0,inactiveHistory:0,blocked:18,pending:1,zero:29,eligibleBlocked:18,excludedResidual:0,tickets:3,maxDelta:3,practiceNetInvalid:0,bonusNetInvalid:0,oldBonusMismatch:0,rewardDiff:18,rewardUnknown:0,receiptMissing:0,receiptDuplicate:0,proofOther:0,reasonUnion:18,reasonOverlap:0,reasonMismatch:0,planValid:1,normalEntries:22,bonusEntries:0,correctionEntries:22,normalAdd:64,normalRemove:0,bonusAdd:0,bonusRemove:0,negativeBalanceMembers:0,futureMembers:5,futureTickets:15,futureMax:3});
const fail=()=>{throw Error('PROD_REWARD_RECOVERY_RESULT_UNKNOWN_NO_RETRY');};
function executionPlan(at,seed){
 if(!/^[A-Za-z0-9_-]{43,128}$/.test(seed||''))throw Error('PROD_REWARD_RECOVERY_SEED');
 // Stable across fresh permits for the same preview: no replay of the same
 // approved historical operation even if a second permit is ever issued.
 const key=createHmac('sha256',seed).update('zs-app-production-practice-recovery-v1').digest();
 const operationHash=createHmac('sha256',key).update(JSON.stringify(['#1267',52231800354,8140317648,'25e9114693a4652ef5848f2860b9710c25ecf751',EXPECTED])).digest('hex');
 return candidate.correctionPlan({at,operationHash,expected:EXPECTED});
}
function resultSummary(b){
 if(b?.success!==true||!(b.errors==null||Array.isArray(b.errors)&&b.errors.length===0)||!Array.isArray(b.result)||b.result.length!==4)fail();
 const r=b.result;
 if(r.some(x=>x?.success!==true||!Array.isArray(x.results)||!Number.isSafeInteger(x.meta?.rows_read)||x.meta.rows_read<0||!Number.isSafeInteger(x.meta?.rows_written)||x.meta.rows_written<0))fail();
 for(const i of [0,2,3])if(r[i].meta.rows_written!==0||r[i].results.length!==1||r[i].results[0]?.authorized!==1||Object.keys(r[i].results[0]).length!==1)fail();
 if(r[1].results.length!==0||r[1].meta.rows_written<EXPECTED.correctionEntries)fail();
 const rowsRead=r.reduce((n,x)=>n+x.meta.rows_read,0),rowsWritten=r.reduce((n,x)=>n+x.meta.rows_written,0);
 if(!Number.isSafeInteger(rowsRead)||rowsRead<=0||rowsRead>MAX_READ||!Number.isSafeInteger(rowsWritten)||rowsWritten>MAX_WRITE)fail();
 return {journalEntries:EXPECTED.correctionEntries,normalAdd:EXPECTED.normalAdd,normalRemove:0,bonusAdd:0,bonusRemove:0,negativeBalanceMembers:0,postBlocked:0,futureMembers:EXPECTED.futureMembers,futureTickets:EXPECTED.futureTickets,futureMax:EXPECTED.futureMax,rowsRead,rowsWritten};
}
module.exports={executionPlan,resultSummary,EXPECTED,MAX_READ,MAX_WRITE};
