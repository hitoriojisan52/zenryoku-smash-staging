'use strict';
const crypto=require('node:crypto');
const fixture=require('./app-native-match-fixture.cjs');
const maxRows=20,maxOperations=20,draftReceiptLimit=4608;
const active='p.parking_enabled IS NOT 0 OR p.parking_open IS NOT 0 OR p.parking_confirmed IS NOT 0 OR p.parking_revision IS NOT 0';
// One bounded snapshot. Never emit IDs, schedule fields, or audit rows.
const rehearsalSql=`SELECT (SELECT COUNT(*) FROM practice_parking_requests) AS requests,
 (SELECT COUNT(*) FROM operation_audit WHERE operation LIKE 'parking.%') AS parking_operations,
 (SELECT COALESCE(MAX(rowid),0) FROM operation_audit) AS audit_cursor,
 (SELECT COUNT(*) FROM practices p WHERE ${active}) AS modified,
 COALESCE((SELECT json_group_array(json_object(
 'id',id,'enabled',e,'open',o,'confirmed',c,'revision',v,'version',pv,'date',d,'place',loc,'start',st,'end',en,'hours',h,'remark',r,'published',published,'publishId',publishId,'locked',locked,'ops',json(audits)))
 FROM (SELECT p.practice_id id,p.parking_enabled e,p.parking_open o,p.parking_confirmed c,p.parking_revision v,p.version pv,p.practice_date d,p.place loc,p.start_time st,p.end_time en,p.hours h,p.remark r,p.enabled published,p.confirm_operation_id publishId,p.participation_locked locked,
  COALESCE((SELECT json_group_array(json_object('id',id,'op',op,'actor',actor,'subject',subject,'at',at,'receipt',receipt))
   FROM (SELECT a.operation_id id,a.operation op,a.actor_member_id actor,
    CASE WHEN a.operation IN ('schedule.add','schedule.edit','schedule.confirm','schedule.participation-lock') THEN m.line_user_id ELSE NULL END subject,a.timestamp_raw at,a.result_json receipt
    FROM operation_audit a LEFT JOIN members m ON m.member_id=a.actor_member_id
    WHERE a.target_id=p.practice_id AND (a.operation LIKE 'parking.%' OR a.operation IN ('schedule.add','schedule.auto','schedule.confirm','schedule.edit','schedule.participation-lock') OR (p.practice_id='${fixture.ID}' AND a.operation='${fixture.TYPE}')) ORDER BY a.rowid LIMIT ${maxOperations+1})), '[]') audits
 FROM practices p WHERE ${active} ORDER BY p.practice_id LIMIT ${maxRows+1})), '[]') AS states`;
const opId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{12,80}$/.test(x);
const validTime=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const actorId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{3,100}$/.test(x);
const parseReceipt=a=>{try{return JSON.parse(a?.receipt);}catch{return null;}};
const attrs=x=>[x.date,x.place,x.startTime,x.endTime,x.hours,x.remark];
const validState=x=>x&&typeof x.parkingEnabled==='boolean'&&typeof x.date==='string'&&
 /^\d{4}-\d\d-\d\d$/.test(x.date)&&typeof x.place==='string'&&typeof x.remark==='string'&&
 /^\d\d:\d\d$/.test(x.startTime)&&/^\d\d:\d\d$/.test(x.endTime)&&x.startTime<x.endTime&&[2,3,4].includes(x.hours);
const exactKeys=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const editStateKeys=['date','place','startTime','endTime','hours','remark','parkingEnabled'];
const currentAttrs=p=>({date:p.date,place:p.place,startTime:p.start,endTime:p.end,hours:p.hours,remark:p.remark});
const sameAttrs=(a,b)=>JSON.stringify(attrs(a))===JSON.stringify(attrs(b));
// Exact forward replay for signed draft-edit evidence; absence or gaps are never backfilled.
function verifyExactScheduleHistory(p,fixtureCreated,verify,stageSeed,fail){
 const reject=()=>fail('EXACT_SCHEDULE_HISTORY');
 const admin=a=>actorId(a?.actor)&&/^U[0-9a-f]{32}$/i.test(a.subject);
 const [origin,...ops]=p.ops,created=parseReceipt(origin);
 const firstEdit=ops.find(a=>a?.op==='schedule.edit');
 const draftOrigin=firstEdit?parseReceipt(firstEdit)?.editWitness?.before:currentAttrs(p);
 if(!draftOrigin||!validTime(origin?.at)||typeof origin.receipt!=='string'||origin.receipt.length>4096)reject();
 let state=draftOrigin,enabled=false,open=false,published=null,locked=false,version=1,revision=0,parkingOps=0;
 if(fixtureCreated){
  let expected;
  try{expected=JSON.stringify(fixture.record(stageSeed,created?.response?.date));}catch{reject();}
  const baseline={date:created?.response?.date,place:fixture.PLACE,startTime:'13:00',endTime:'16:00',hours:3,remark:fixture.MEMO};
  if(typeof stageSeed!=='string'||stageSeed.length<43||origin.id!==fixture.OP||origin.actor!==null||
     origin.receipt!==expected||!sameAttrs(baseline,state))reject();
 }else{
  if(!admin(origin)||!opId(origin.id)||created?.response?.practiceId!==p.id||
     created.response.action!=='add'||created.response.version!==1)reject();
  const tuple=['schedule.add',origin.subject,p.id,...attrs(state)];
  const candidates=[verify(tuple,created.requestHash),verify([...tuple,{parkingEnabled:false}],created.requestHash),
   verify([...tuple,{parkingEnabled:true}],created.requestHash)];
  if(candidates.filter(Boolean).length!==1)reject();
  enabled=open=candidates[2];
 }
 let previousAt=origin.at;
 const applyParking=value=>{if(value!==enabled){revision++;open=value;}enabled=value;};
 for(const a of ops){
  const r=parseReceipt(a), out=r?.response;
  // Only draft.v1 contains both full before and after values at the larger bound.
  const isDraft=a?.op==='schedule.edit'&&r?.editWitness?.kind==='draft.v1';
  if(!a||!opId(a.id)||!validTime(a.at)||a.at<previousAt||typeof a.receipt!=='string'||a.receipt.length>(isDraft?draftReceiptLimit:4096)||
     out?.practiceId!==p.id)reject();
  previousAt=a.at;
  const next=out.version===version+1&&r.expectedVersion===version;
  if(a.op==='schedule.edit'){
   const w=r.editWitness;
   if(!admin(a)||!next||out.action!=='edit'||!validState(w?.before)||!validState(w?.after)||
      !sameAttrs(w.before,state)||w.before.parkingEnabled!==enabled)reject();
   const draft=w.kind==='draft.v1';
   if(draft&&(!exactKeys(r,['requestHash','expectedVersion','response','editWitness'])||
      !exactKeys(out,['practiceId','action','version'])||!exactKeys(w,['kind','before','after','hash'])||
      !exactKeys(w.before,editStateKeys)||!exactKeys(w.after,editStateKeys)))reject();
   if(draft?published!==null||Object.hasOwn(w,'confirmedOperationId'):
     Object.hasOwn(w,'kind')||published===null||w.confirmedOperationId!==published||w.before.date!==w.after.date)reject();
   const tuples=[w.before,w.after].flatMap(x=>[...attrs(x),x.parkingEnabled]);
   const witness=draft?['schedule.edit.draft.v1',a.subject,p.id,a.id,version,...tuples]:
    ['schedule.edit.confirmed.v1',a.subject,p.id,version,published,...tuples];
   const request=['schedule.edit',a.subject,p.id,version,...attrs(w.after)];
   const explicit=verify([...request,{parkingEnabled:w.after.parkingEnabled}],r.requestHash);
   if(!verify(witness,w.hash)||(!explicit&&(w.before.parkingEnabled!==w.after.parkingEnabled||
      !verify(request,r.requestHash))))reject();
   state=w.after;applyParking(w.after.parkingEnabled);
  }else if(a.op==='schedule.confirm'||a.op==='schedule.auto'){
   if(!next||published!==null||out.ledgerCreated!==true)reject();
   if(a.op==='schedule.auto'){
    const id='AUTO-'+crypto.createHash('sha256').update('schedule.auto|'+p.id+'|'+version).digest('hex');
    if(a.actor!==null||a.id!==id||out.action!=='auto_confirm'||!verify([a.op,p.id,version],r.requestHash))reject();
   }else if(!admin(a)||out.action!=='confirm'||!verify([a.op,a.subject,p.id,version],r.requestHash))reject();
   published=a.id;
  }else if(a.op==='schedule.participation-lock'){
   if(!admin(a)||!next||out.action!=='participation-lock'||typeof out.participationLocked!=='boolean'||
      !verify([a.op,a.subject,p.id,version,out.participationLocked],r.requestHash))reject();
   locked=out.participationLocked;
  }else if(a.op==='parking.configure'){
   if(!actorId(a.actor)||out.action!=='configure'||out.operationId!==a.id||typeof out.enabled!=='boolean'||
      !verify([a.op,a.actor,p.id,version,out.enabled],r.requestHash))reject();
   applyParking(out.enabled);parkingOps++;
  }else if(a.op==='parking.set-open'){
   if(!actorId(a.actor)||published===null||!enabled||out.action!=='set-open'||out.operationId!==a.id)reject();
   const closed=verify([a.op,a.actor,p.id,revision,false],r.requestHash);
   const opened=verify([a.op,a.actor,p.id,revision,true],r.requestHash);
   if(closed===opened)reject();
   open=opened;revision++;parkingOps++;continue;
  }else reject();
  version++;
 }
 if(fixtureCreated&&published===null)reject();
 if(!sameAttrs(state,currentAttrs(p))||p.version!==version||p.revision!==revision||p.enabled!==+enabled||
    p.open!==+open||p.published!==+(published!==null)||p.publishId!==published||p.locked!==+locked)reject();
 return parkingOps;
}
function verifyRehearsalSnapshot(rows,key,stageSeed){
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
 let totalVerifiedParkingOps=0;
 for(let p of states){
  if(!p||!/^PR-[A-Za-z0-9_-]{8,96}$/.test(p.id))fail('PRACTICE_ID_FORMAT');
  if(![0,1].includes(p.enabled)||![0,1].includes(p.open)||p.open>p.enabled||p.confirmed!==0)fail('PARKING_STATUS');
  if(!Number.isSafeInteger(p.version)||!Number.isSafeInteger(p.revision)||p.revision<0)fail('PRACTICE_REVISION_FORMAT');
  if(!Array.isArray(p.ops))fail('HISTORY_FORMAT');
  const fixtureCreated=p.id===fixture.ID&&p.ops[0]?.op===fixture.TYPE;
  if(!fixtureCreated&&p.ops[0]?.op!=='schedule.add')fail('CREATION_RECORD');
  if(p.ops.length>maxOperations||new Set(p.ops.map(a=>a?.id)).size!==p.ops.length)fail('HISTORY_BOUND_OR_DUPLICATE');
  const full=p;
  if(full.ops.some(a=>a?.op==='schedule.edit'&&parseReceipt(a)?.editWitness?.kind==='draft.v1')){
   totalVerifiedParkingOps+=verifyExactScheduleHistory(full,fixtureCreated,verify,stageSeed,fail);
   continue;
  }
  // Preserve legacy fixture rules and failure categories; normal histories also need exact version coverage.
  if(!fixtureCreated)p={...full,ops:full.ops.filter(a=>a?.op==='schedule.add'||a?.op?.startsWith('parking.')||
   (a?.op==='schedule.edit'&&parseReceipt(a)?.editWitness!==undefined))};
  let initial=0,configs=0,changes=0;
  const publishedEdits=new Map();
  const current=currentAttrs(p);
  let originAttrs=current;
  for(const a of [...p.ops].reverse()){
   const r=a?.op==='schedule.edit'&&parseReceipt(a),w=r?.editWitness;
   if(w===undefined)continue;
   if(p.published!==1||!opId(w?.confirmedOperationId)||w.confirmedOperationId!==p.publishId||
      !opId(a.id)||!actorId(a.actor)||!/^U[0-9a-f]{32}$/i.test(a.subject)||!validState(w.before)||!validState(w.after)||
      w.before.date!==w.after.date||JSON.stringify(attrs(w.after))!==JSON.stringify(attrs(originAttrs))||
      !Number.isSafeInteger(r.expectedVersion)||r.expectedVersion<1||r?.response?.action!=='edit'||
      r.response.practiceId!==p.id||r.response.version!==r.expectedVersion+1)fail('PUBLISHED_EDIT');
   const tuple=['schedule.edit.confirmed.v1',a.subject,p.id,r.expectedVersion,w.confirmedOperationId,...[w.before,w.after].flatMap(x=>[...attrs(x),x.parkingEnabled])];
   if(!verify(tuple,w.hash))fail('PUBLISHED_EDIT');
   const request=['schedule.edit',a.subject,p.id,r.expectedVersion,...attrs(w.after)];
   if(!verify(request,r.requestHash)&&!verify([...request,{parkingEnabled:w.after.parkingEnabled}],r.requestHash))fail('PUBLISHED_EDIT');
   if(w.before.parkingEnabled!==w.after.parkingEnabled&&!verify([...request,{parkingEnabled:w.after.parkingEnabled}],r.requestHash))fail('PUBLISHED_EDIT');
   publishedEdits.set(a,{...w,expectedVersion:r.expectedVersion});
   originAttrs=w.before;
  }
  const configCount=p.ops.filter(a=>a?.op==='parking.configure').length;
  const receptionCount=p.ops.filter(a=>a?.op==='parking.set-open').length;
  // Do not admit any other parking operations. Only proved reception changes may explain closed status.
  if(!receptionCount&&p.open!==p.enabled)fail('PARKING_STATUS');
  if(receptionCount&&(p.published!==1||!opId(p.publishId)||p.ops.some((op,i)=>!validTime(op?.at)||(i>0&&op.at<p.ops[i-1].at))))fail('RECEPTION_SCOPE');
  let open=0,receptions=0;
  if(p.version-configCount-publishedEdits.size<1)fail('PRACTICE_REVISION_RANGE');
  let start=0,fixtureVersions=null,ops=p.ops;
  if(fixtureCreated){
   const [origin]=p.ops;
   if(typeof stageSeed!=='string'||stageSeed.length<43||origin.id!==fixture.OP||origin.actor!==null)fail('FIXTURE_ORIGIN');
   const parse=a=>{try{return typeof a?.receipt==='string'&&a.receipt.length<=4096?JSON.parse(a.receipt):null;}catch{return null;}};
   const admin=a=>actorId(a?.actor)&&/^U[0-9a-f]{32}$/i.test(a.subject);
   const created=parse(origin);
   let expected;
   try{expected=JSON.stringify(fixture.record(stageSeed,created?.response?.date));}catch{fail('FIXTURE_ORIGIN');}
   if(origin.receipt!==expected||!validTime(origin.at))fail('FIXTURE_ORIGIN');
   // The fixture starts at version 1. Every admitted operation changes it once.
   const locks=p.ops.filter(a=>a?.op==='schedule.participation-lock');
   ops=p.ops.filter(a=>a?.op!=='schedule.participation-lock');
   let version=0;
   fixtureVersions=new Map(p.ops.map(op=>{const entry=[op,version];if(op?.op!=='parking.set-open')version++;return entry;}));
   const hasEdit=ops[1]?.op==='schedule.edit',publishIndex=hasEdit?2:1;
   const published=ops[publishIndex],v=fixtureVersions.get(published),record=parse(published);
   if(p.published!==1||p.version!==p.ops.length-receptionCount||ops.length!==publishIndex+1+configCount+publishedEdits.size+receptionCount||!published)fail('FIXTURE_CHAIN');
   if(locks.length){
    if(![0,1].includes(p.locked)||p.ops.some((a,i)=>!validTime(a?.at)||(i&&a.at<p.ops[i-1].at)))fail('FIXTURE_LOCK');
    let locked=0;
    for(const lock of locks){
     const n=fixtureVersions.get(lock), r=parse(lock), response=r?.response;
     if(!admin(lock)||!opId(lock.id)||!n||r?.expectedVersion!==n||response?.version!==n+1||
        response?.action!=='participation-lock'||response?.practiceId!==p.id||typeof response?.participationLocked!=='boolean'||
        !verify(['schedule.participation-lock',lock.subject,p.id,n,response.participationLocked],r.requestHash))fail('FIXTURE_LOCK');
     locked=+response.participationLocked;
    }
    if(locked!==p.locked)fail('FIXTURE_LOCK');
   }else if(p.locked!==0)fail('FIXTURE_LOCK');
   if(hasEdit){
    const edit=ops[1],r=parse(edit),n=fixtureVersions.get(edit);
    const parts=['schedule.edit',edit.subject,p.id,n,...attrs(originAttrs)];
    if(!admin(edit)||!opId(edit.id)||!validTime(edit.at)||edit.at<origin.at||r?.expectedVersion!==n||
       r.response?.practiceId!==p.id||r.response?.action!=='edit'||r.response?.version!==n+1)fail('FIXTURE_EDIT');
    const unchanged=verify(parts,r.requestHash),off=verify([...parts,{parkingEnabled:false}],r.requestHash),on=verify([...parts,{parkingEnabled:true}],r.requestHash);
    if(!unchanged&&!off&&!on)fail('FIXTURE_EDIT');
    initial=open=changes=+on;
   }else if(originAttrs.date!==created.response.date||originAttrs.place!==fixture.PLACE||originAttrs.remark!==fixture.MEMO||
            originAttrs.startTime!=='13:00'||originAttrs.endTime!=='16:00'||originAttrs.hours!==3)fail('FIXTURE_ATTRIBUTES');
   const autoId='AUTO-'+crypto.createHash('sha256').update('schedule.auto|'+p.id+'|'+v).digest('hex');
   const isAuto=published.op==='schedule.auto'&&published.id===autoId&&published.actor===null&&
     record?.response?.action==='auto_confirm'&&verify(['schedule.auto',p.id,v],record.requestHash);
   const isManual=published.op==='schedule.confirm'&&opId(published.id)&&admin(published)&&
     record?.response?.action==='confirm'&&verify(['schedule.confirm',published.subject,p.id,v],record.requestHash);
   if((!isAuto&&!isManual)||p.publishId!==published.id||!validTime(published.at)||published.at<ops[publishIndex-1].at||
      record?.expectedVersion!==v||record.response?.practiceId!==p.id||record.response?.version!==v+1||
      record.response?.ledgerCreated!==true)fail('FIXTURE_PUBLICATION');
   start=publishIndex+1;
  }
  let edits=0;
  for(let i=start;i<ops.length;i++){
   const a=ops[i];
   if(!a||!opId(a.id)||!actorId(a.actor)||typeof a.at!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(a.at)||
      typeof a.receipt!=='string'||a.receipt.length>4096)fail('RECEIPT');
   if(fixtureCreated && a.at<p.ops[i-1].at)fail('RECEIPT');
   let receipt;try{receipt=JSON.parse(a.receipt);}catch{fail('RECEIPT');}
   const response=receipt?.response;
   if(response?.practiceId!==p.id)fail('RECEIPT');
   if(a.op==='schedule.add'){
    if(i!==0||response.action!=='add'||response.version!==1||!/^U[0-9a-f]{32}$/i.test(a.subject))fail('RECEIPT');
    const parts=['schedule.add',a.subject,p.id,...attrs(originAttrs)];
    // Validate the existing signed receipt against the current schedule snapshot.
    const unsigned=verify(parts,receipt.requestHash),off=verify([...parts,{parkingEnabled:false}],receipt.requestHash),on=verify([...parts,{parkingEnabled:true}],receipt.requestHash);
    if(!unsigned&&!off&&!on)fail('RECEIPT');
    initial=open=+on;
   }else if(a.op==='parking.configure'){
    if(response.action!=='configure'||response.operationId!==a.id||typeof response.enabled!=='boolean'||
       !verify([a.op,a.actor,p.id,(fixtureCreated?fixtureVersions.get(a):p.version-configCount-publishedEdits.size+configs+edits),response.enabled],receipt.requestHash))fail('RECEIPT');
    configs++;
    if(initial!==+response.enabled){changes++;open=+response.enabled;}
    initial=+response.enabled;
   }else if(a.op==='parking.set-open'){
    // The existing request signature binds actor, day, prior parking revision and the boolean.
    // Verify both allowed booleans using the supported scheme; the receipt omits this field.
    if(initial!==1||response.action!=='set-open'||response.operationId!==a.id)fail('RECEPTION_RECEIPT');
    const before=[a.op,a.actor,p.id,changes];
    const closing=verify([...before,false],receipt.requestHash),opening=verify([...before,true],receipt.requestHash);
    if(closing===opening)fail('RECEPTION_PROOF');
    open=+opening;receptions++;changes++;
   }else if(publishedEdits.has(a)){
    const w=publishedEdits.get(a);
    const expected=fixtureCreated?fixtureVersions.get(a):p.version-configCount-publishedEdits.size+configs+edits;
    if(w.expectedVersion!==expected||+w.before.parkingEnabled!==initial)fail('PUBLISHED_EDIT');
    if(w.before.parkingEnabled!==w.after.parkingEnabled){changes++;open=+w.after.parkingEnabled;}
    initial=+w.after.parkingEnabled;edits++;
   }else fail('RECEIPT');
  }
  if(configs!==configCount||receptions!==receptionCount||edits!==publishedEdits.size||changes!==p.revision||initial!==p.enabled||open!==p.open)fail('STATE_MISMATCH');
  totalVerifiedParkingOps+=fixtureCreated?configs+receptions:verifyExactScheduleHistory(full,false,verify,stageSeed,fail);
 }
 if(totalVerifiedParkingOps!==row.parking_operations)fail('AUDIT_COVERAGE');
 return {verified:states.length,configureThrough:totalVerifiedParkingOps?row.audit_cursor:0};
}
module.exports={rehearsalSql,verifyRehearsalSnapshot};
