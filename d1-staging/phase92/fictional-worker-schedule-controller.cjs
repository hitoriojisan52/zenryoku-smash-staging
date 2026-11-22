'use strict';
/**
 * Phase92 candidate-only orchestrator, NO real Worker export.
 * The caller must later supply a properly authenticated internal scheduler,
 * the active server-side member identity, and an atomic D1 transaction adapter.
 * This file imports NO business Worker, D1, LINE SDK, GAS, fetch or network.
 */
const {tokyoDate,autoCandidates,lineUnheld,selectable}=require(
  '../phase91/schedule-window-and-visibility.cjs'
);
const PUBLIC_ERRORS=new Set([
 'LATER_CONFIRMED_LEDGER_LOCKED','EXISTING_LEDGER_MISMATCH',
 'VERSION_CONFLICT','ATOMIC_ABORT','OUTSIDE_ACCEPTANCE_WINDOW',
 'OP_ID_REUSE','AUTH_REVOKED','INSUFFICIENT_ROLE'
]);

function verifiedContext(ctx,kind) {
 if(!ctx||ctx.serverVerified!==true||ctx.active!==true)
   throw Error('SERVER_IDENTITY_REQUIRED');
 if(kind==='scheduler' && ctx.internalScheduledEvent!==true)
   throw Error('TRUSTED_SCHEDULER_ONLY');
 if(kind==='admin' && ctx.role!=='admin')
   throw Error('ADMIN_PERMISSION_REQUIRED');
 if(kind==='line' && ctx.officialLineRequest!==true)
   throw Error('OFFICIAL_LINE_SOURCE_REQUIRED');
}
function validAdapter(adapter) {
 if(!adapter||typeof adapter.listSchedules!=='function'||
    typeof adapter.publishAtomic!=='function')
    throw Error('UNVERIFIED_STORAGE_ADAPTER');
}
function safeCode(code) {
 return PUBLIC_ERRORS.has(code)?code:'UNCLASSIFIED_REJECTED';
}
function validResult(value) {
 if(!value||typeof value!=='object'||typeof value.ok!=='boolean')
   return {ok:false,code:'UNCLASSIFIED_REJECTED'};
 return value.ok?{ok:true}:{ok:false,code:safeCode(value.code)};
}
async function reconcile({instantMs,context,adapter}) {
 verifiedContext(context,'scheduler');
 validAdapter(adapter);
 const day=tokyoDate(instantMs);
 // We can NOT manufacture live permissions or a current GAS/D1 identity.
 // These are test-only server adapter calls; every decision is rechecked by
 // its atomic persistence boundary before enabled becomes true.
 const rows=await adapter.listSchedules({asOf:day});
 const ids=autoCandidates(rows,day);
 const lookup=new Map(rows.map(r=>[r.practiceId,r]));
 const summary={syntheticOnly:true,asOf:day,considered:ids.length,
   confirmed:0,replayed:0,blocked:0,failures:{}};
 for(const pid of ids){
   let out;
   try{
     out=await adapter.publishAtomic({
       practiceId:pid,expectedVersion:lookup.get(pid).version,asOf:day,
       operationId:'SYN-AUTO-RELEASE-'+pid, mode:'auto',
       trustedActorType:'internal-scheduler'
     });
   }catch(_e){
     out={ok:false,code:'ATOMIC_ABORT'};
   }
   const normalized=validResult(out);
   if(normalized.ok) {
     if(out.replayed||out.alreadyPublished)summary.replayed++;
     else summary.confirmed++;
   }else{
     summary.blocked++;
     summary.failures[normalized.code]=(summary.failures[normalized.code]||0)+1;
   }
 }
 return summary;
}
async function afterAdminAddedSchedule({instantMs,context,adapter}) {
 verifiedContext(context,'admin');
 // A post-25th addition in the open window is reconciled immediately in
 // addition to the daily retry. The recheck is done by the DB transaction,
 // never through a read-time enabled=true shortcut.
 // The service orchestrates the internal catch-up after a successful
 // admin add. Do not accept any client-provided scheduler token or role.
 return reconcile({instantMs,context:{
    serverVerified:true,active:true,internalScheduledEvent:true
 },adapter});
}
async function manuallyConfirm({instantMs,context,adapter,
                                 practiceId,expectedVersion,operationId}) {
 verifiedContext(context,'admin');
 validAdapter(adapter);
 if(typeof practiceId!=='string'||!practiceId.startsWith('SYN-')||
    typeof operationId!=='string'||!operationId.startsWith('SYN-')||
    !Number.isSafeInteger(expectedVersion))
   throw Error('FICTIONAL_OPERATION_ONLY');
 const day=tokyoDate(instantMs);
 let result;
 try{
   result=await adapter.publishAtomic({practiceId,expectedVersion,asOf:day,
     operationId,mode:'manual',trustedActorType:'verified-admin'});
 }catch(_e){
   result={ok:false,code:'ATOMIC_ABORT'};
 }
 const normalized=validResult(result);
 return {syntheticOnly:true,confirmed:normalized.ok,
   ...(normalized.ok?{}:{code:normalized.code})};
}
async function lineInquiry({instantMs,context,adapter}) {
 verifiedContext(context,'line');
 if(!adapter||typeof adapter.listSchedules!=='function')
   throw Error('UNVERIFIED_STORAGE_ADAPTER');
 const rows=await adapter.listSchedules({asOf:tokyoDate(instantMs)});
 // No participant, memberId, token, operationId, audit or ledger values.
 return {syntheticOnly:true,dates:lineUnheld(rows,tokyoDate(instantMs))};
}
async function businessCalendar({instantMs,context,adapter,domain}) {
 verifiedContext(context,'member');
 if(!adapter||typeof adapter.listSchedules!=='function')
   throw Error('UNVERIFIED_STORAGE_ADAPTER');
 if(context.role!=='admin'&&context.role!=='duty'&&context.role!=='member')
   throw Error('MEMBER_PERMISSION_REQUIRED');
 const today=tokyoDate(instantMs);
 const rows=await adapter.listSchedules({asOf:today});
 return {syntheticOnly:true,practiceIds:selectable(rows,{todayISO:today,domain})};
}
module.exports={reconcile,afterAdminAddedSchedule,manuallyConfirm,
  lineInquiry,businessCalendar};
