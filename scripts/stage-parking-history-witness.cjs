'use strict';
const crypto=require('node:crypto');
const maxRows=20,maxOperations=20;
const active='p.parking_enabled IS NOT 0 OR p.parking_open IS NOT 0 OR p.parking_confirmed IS NOT 0 OR p.parking_revision IS NOT 0';
// One bounded snapshot. Never emit IDs, schedule fields, or audit rows.
const rehearsalSql=`SELECT (SELECT COUNT(*) FROM practice_parking_requests) AS requests,
 (SELECT COUNT(*) FROM operation_audit WHERE operation LIKE 'parking.%') AS parking_operations,
 (SELECT COALESCE(MAX(rowid),0) FROM operation_audit) AS audit_cursor,
 (SELECT COUNT(*) FROM practices p WHERE ${active}) AS modified,
 COALESCE((SELECT json_group_array(json_object(
 'id',id,'enabled',e,'open',o,'confirmed',c,'revision',v,'version',pv,'date',d,'place',loc,'start',st,'end',en,'hours',h,'remark',r,'ops',json(audits)))
 FROM (SELECT p.practice_id id,p.parking_enabled e,p.parking_open o,p.parking_confirmed c,p.parking_revision v,p.version pv,p.practice_date d,p.place loc,p.start_time st,p.end_time en,p.hours h,p.remark r,
  COALESCE((SELECT json_group_array(json_object('id',id,'op',op,'actor',actor,'subject',subject,'at',at,'receipt',receipt))
   FROM (SELECT a.operation_id id,a.operation op,a.actor_member_id actor,
    CASE WHEN a.operation='schedule.add' THEN m.line_user_id ELSE NULL END subject,a.timestamp_raw at,a.result_json receipt
    FROM operation_audit a LEFT JOIN members m ON m.member_id=a.actor_member_id
    WHERE a.target_id=p.practice_id AND (a.operation='schedule.add' OR a.operation LIKE 'parking.%') ORDER BY a.rowid LIMIT ${maxOperations+1})), '[]') audits
 FROM practices p WHERE ${active} ORDER BY p.practice_id LIMIT ${maxRows+1})), '[]') AS states`;
const opId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{12,80}$/.test(x);
const actorId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{3,100}$/.test(x);
function verifyRehearsalSnapshot(rows,key){
 // Only fixed categories; never attach row values, counts, receipts or key material.
 const fail=reason=>{throw Error('ZS_APP_STAGE_NO_GO_PARKING_HISTORY_UNVERIFIED_'+reason);};
 if(!Array.isArray(rows)||rows.length!==1||typeof key!=='string'||!/^[0-9a-f]{64}$/.test(key))fail('SNAPSHOT');
 const row=rows[0];
 // Request/decision receipts currently omit data required by this limited witness.
 // Keep the gate closed instead of treating a plausible-looking row as authorized.
 if(row.requests!==0)fail('REQUESTS_OR_SNAPSHOT');
 if(!Number.isSafeInteger(row.parking_operations)||row.parking_operations<0||!Number.isSafeInteger(row.audit_cursor)||row.audit_cursor<1||!Number.isSafeInteger(row.modified)||row.modified<1||row.modified>maxRows||typeof row.states!=='string'||row.states.length>300000)fail('SNAPSHOT');
 const verify=(parts,hash)=>{
  if(typeof hash!=='string'||!/^[0-9a-f]{64}$/.test(hash))return false;
  return crypto.timingSafeEqual(crypto.createHmac('sha256',key).update(JSON.stringify(parts)).digest(),Buffer.from(hash,'hex'));
 };
 let states;try{states=JSON.parse(row.states);}catch{fail('SNAPSHOT');}
 if(!Array.isArray(states)||states.length!==row.modified||new Set(states.map(p=>p?.id)).size!==states.length)fail('SNAPSHOT');
 let totalConfigs=0;
 for(const p of states){
  if(!p||!/^PR-[A-Za-z0-9_-]{8,96}$/.test(p.id))fail('PRACTICE_ID_FORMAT');
  if(![0,1].includes(p.enabled)||p.open!==p.enabled||p.confirmed!==0)fail('PARKING_STATUS');
  if(!Number.isSafeInteger(p.version)||!Number.isSafeInteger(p.revision)||p.revision<0)fail('PRACTICE_REVISION_FORMAT');
  if(!Array.isArray(p.ops))fail('HISTORY_FORMAT');
  if(p.ops[0]?.op!=='schedule.add')fail('CREATION_RECORD');
  if(p.ops.length>maxOperations||new Set(p.ops.map(a=>a?.id)).size!==p.ops.length)fail('HISTORY_BOUND_OR_DUPLICATE');
  let initial=0,configs=0,changes=0;
  const configCount=p.ops.filter(a=>a?.op==='parking.configure').length;
  if(p.version-configCount<1)fail('PRACTICE_REVISION_RANGE');
  for(let i=0;i<p.ops.length;i++){
   const a=p.ops[i];
   if(!a||!opId(a.id)||!actorId(a.actor)||typeof a.at!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(a.at)||
      typeof a.receipt!=='string'||a.receipt.length>4096)fail('RECEIPT');
   let receipt;try{receipt=JSON.parse(a.receipt);}catch{fail('RECEIPT');}
   const response=receipt?.response;
   if(response?.practiceId!==p.id)fail('RECEIPT');
   if(a.op==='schedule.add'){
    if(i!==0||response.action!=='add'||response.version!==1||!/^U[0-9a-f]{32}$/i.test(a.subject))fail('RECEIPT');
    const parts=['schedule.add',a.subject,p.id,p.date,p.place,p.start,p.end,p.hours,p.remark];
    // Validate the existing signed receipt against the current schedule snapshot.
    const unsigned=verify(parts,receipt.requestHash),off=verify([...parts,{parkingEnabled:false}],receipt.requestHash),on=verify([...parts,{parkingEnabled:true}],receipt.requestHash);
    if(!unsigned&&!off&&!on)fail('RECEIPT');
    initial=+on;
   }else if(a.op==='parking.configure'){
    if(response.action!=='configure'||response.operationId!==a.id||typeof response.enabled!=='boolean'||
       !verify([a.op,a.actor,p.id,p.version-configCount+configs,response.enabled],receipt.requestHash))fail('RECEIPT');
    configs++;
    if(initial!==+response.enabled)changes++;
    initial=+response.enabled;
   }else fail('RECEIPT');
  }
  if(configs!==configCount||changes!==p.revision||initial!==p.enabled)fail('STATE_MISMATCH');
  totalConfigs+=configs;
 }
 if(totalConfigs!==row.parking_operations)fail('AUDIT_COVERAGE');
 return {verified:states.length,configureThrough:totalConfigs?row.audit_cursor:0};
}
module.exports={rehearsalSql,verifyRehearsalSnapshot};
