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
// Extended snapshot is used only after the existing, narrower witness
// refuses. All subject IDs remain internal and never appear in diagnostics.
const extendedRehearsalSql=rehearsalSql
 .replace("'ops',json(audits)","'ops',json(audits),'requests',json(requests)")
 .replace("p.participation_locked locked,",`p.participation_locked locked,
  COALESCE((SELECT json_group_array(json_array(person,decision,qualified)) FROM
   (SELECT r.participant_id person,r.decision decision,CASE WHEN m.active=1 AND a.attending=1 AND a.category<>'visitor' THEN 1 ELSE 0 END qualified
    FROM practice_parking_requests r LEFT JOIN members m ON m.member_id=r.participant_id LEFT JOIN attendances a ON a.practice_id=r.practice_id AND a.participant_id=r.participant_id
    WHERE r.practice_id=p.practice_id ORDER BY r.participant_id LIMIT 21)), '[]') requests,`)
 .replace("a.target_id=p.practice_id AND (a.operation LIKE 'parking.%'","(a.target_id=p.practice_id OR (a.operation IN ('attendance.submit','attendance.proxy','participant.change') AND substr(a.target_id,1,length(p.practice_id)+1)=p.practice_id||'|') OR (a.operation='member.manage.withdraw' AND a.timestamp_raw >= COALESCE((SELECT MIN(created.timestamp_raw) FROM operation_audit created WHERE created.target_id=p.practice_id AND created.operation='schedule.add'),'9999'))) AND (a.operation IN ('attendance.submit','attendance.proxy','participant.change','member.manage.withdraw') OR a.operation LIKE 'parking.%'")
 .replace("'subject',subject,'at',at","'subject',subject,'target',target,'at',at")
 .replace("a.actor_member_id actor,","a.actor_member_id actor,a.target_id target,");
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
function verifyExactScheduleHistory(p,fixtureCreated,verify,stageSeed,fail,sign=null){
 const reject=()=>fail('EXACT_SCHEDULE_HISTORY');
 const admin=a=>actorId(a?.actor)&&/^U[0-9a-f]{32}$/i.test(a.subject);
 const [origin,...ops]=p.ops,created=parseReceipt(origin);
 const firstEdit=ops.find(a=>a?.op==='schedule.edit');
 const draftOrigin=firstEdit?parseReceipt(firstEdit)?.editWitness?.before:currentAttrs(p);
 if(!draftOrigin||!validTime(origin?.at)||typeof origin.receipt!=='string'||origin.receipt.length>4096)reject();
 let state=draftOrigin,enabled=false,open=false,confirmed=false,published=null,locked=false,version=1,revision=0,parkingOps=0;
 const parkingRows=new Map(),known=new Map();
 const subjectFor=id=>sign(['parking.subject.v1',p.id,id]);
 const applyRow=(subject,decision,qualified)=>{const prior=parkingRows.get(subject);if((prior?.decision??null)!==decision)revision++;if(decision===null)parkingRows.delete(subject);else parkingRows.set(subject,{decision,qualified});};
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
 const applyParking=value=>{if(value!==enabled){revision++;open=value;confirmed=false;if(!value&&sign)for(const subject of [...parkingRows.keys()])applyRow(subject,null,false);}enabled=value;};
 for(const a of ops){
  const r=parseReceipt(a), out=r?.response;
  // Only draft.v1 contains both full before and after values at the larger bound.
  const isDraft=a?.op==='schedule.edit'&&r?.editWitness?.kind==='draft.v1';
  if(!a||!opId(a.id)||!validTime(a.at)||a.at<previousAt||typeof a.receipt!=='string'||a.receipt.length>(isDraft?draftReceiptLimit:4096)||
     (a.op==='member.manage.withdraw'&&sign?false:out?.practiceId!==p.id))reject();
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
  }else if(sign&&['attendance.submit','attendance.proxy','participant.change'].includes(a.op)){
   const participant=out?.participantId;
   if(!actorId(participant)||a.target!==p.id+'|'+participant||!actorId(a.actor))reject();
   const subject=subjectFor(participant);known.set(subject,participant);
   const w=r.parkingWitness,old=parkingRows.get(subject);
   if(!w){if(old)reject();continue;}
   if(!['attendance.submit','participant.change'].includes(a.op)||!exactKeys(w,['kind','subject','from','to','mac'])||w.kind!=='participant.v1'||w.subject!==subject||
    !Array.isArray(w.from)||w.from.length!==3||!Array.isArray(w.to)||w.to.length!==3||
    w.from[0]!==revision||w.from[1]!== (old?.decision??null)||old&&w.from[2]!==old.qualified||
    ![null,'pending','allowed','denied'].includes(w.to[1])||typeof w.from[2]!=='boolean'||typeof w.to[2]!=='boolean'||
    w.to[2]!== (out.attending===true&&out.action!=='delete')||!enabled||
    !verify(['parking.audit.v1',w.kind,p.id,a.id,a.actor,a.at,r.requestHash,a.op,subject,w.from,w.to],w.mac))reject();
   const before=w.from[1],after=w.to[1];
   if(out.action==='delete'||out.attendanceStatus==='absent'){if(after!==null)reject();}
   else if(before!==after&&(!open||a.op!=='attendance.submit'||!w.to[2]||
       !(after===null||after==='pending'&&(before===null||before==='denied'))))reject();
   applyRow(subject,after,w.to[2]);if(w.to[0]!==revision)reject();
   continue;
  }else if(sign&&a.op==='member.manage.withdraw'){
   if(!actorId(a.actor)||!actorId(a.target)||out?.targetId!==a.target||out.memberId!==a.target||out.state!=='completed'||out.action!==a.op||out.operationId!==a.id||
      !verify([a.op,a.actor,a.target,a.target,a.target],r.requestHash))reject();
   const subject=subjectFor(a.target);if(parkingRows.has(subject))applyRow(subject,null,false);
   continue;
  }else if(sign&&a.op==='parking.confirm'){
   if(!actorId(a.actor)||published===null||!enabled||out.action!=='confirm'||out.operationId!==a.id)reject();
   const eligible=[...parkingRows].filter(([_,r])=>r.qualified&&(r.decision!=='denied'||!open&&confirmed)).map(([subject])=>subject).sort();
   const w=r.parkingWitness;
   if(!w||!sameAttrsArray(w.before,[revision,+open,+confirmed])||!sameAttrsArray(w.entries?.map(x=>x[0]),eligible))reject();
   verifyScopedConfirmWitness({...a,target:p.id},r,eligible.map(x=>known.get(x)),sign,reject);
   for(const [subject,before,after] of w.entries){const current=parkingRows.get(subject);if(current?.decision!==before)reject();applyRow(subject,after,current.qualified);}
   open=false;confirmed=true;revision++;parkingOps++;
   if(!sameAttrsArray(w.after,[revision,0,1]))reject();
   continue;
  }else if(a.op==='parking.set-open'){
   if(!actorId(a.actor)||published===null||!enabled||out.action!=='set-open'||out.operationId!==a.id)reject();
   const closed=verify([a.op,a.actor,p.id,revision,false],r.requestHash);
   const opened=verify([a.op,a.actor,p.id,revision,true],r.requestHash);
   if(closed===opened)reject();
   if(opened&&!open)confirmed=false;open=opened;revision++;parkingOps++;continue;
  }else reject();
  version++;
 }
 if(sign){
  if(!Array.isArray(p.requests)||p.requests.length>maxRows||p.confirmed!==+confirmed||p.requests.length!==parkingRows.size)reject();
  const seenRows=new Set();
  for(const row of p.requests){
   if(!Array.isArray(row)||row.length!==3||!(p.hashedRequests===true?/^[a-f0-9]{64}$/.test(row[0]):actorId(row[0]))||![0,1].includes(row[2]))reject();
   const subject=p.hashedRequests===true?row[0]:subjectFor(row[0]),actual=parkingRows.get(subject);
   if(seenRows.has(subject)||actual?.decision!==row[1]||+actual?.qualified!==row[2])reject();
   seenRows.add(subject);
  }
 }
 if(fixtureCreated&&published===null)reject();
 if(!sameAttrs(state,currentAttrs(p))||p.version!==version||p.revision!==revision||p.enabled!==+enabled||
    p.open!==+open||p.published!==+(published!==null)||p.publishId!==published||p.locked!==+locked)reject();
 return parkingOps;
}
function verifyRehearsalSnapshot(rows,key,stageSeed,archivedCount=0){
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
 if(!Number.isSafeInteger(archivedCount)||archivedCount<0||totalVerifiedParkingOps+archivedCount!==row.parking_operations)fail('AUDIT_COVERAGE');
 return {verified:states.length,configureThrough:totalVerifiedParkingOps?row.audit_cursor:0};
}
function verifyExtendedRehearsalSnapshot(rows,key,stageSeed,archivedCount=0){
 const fail=()=>{throw Error('ZS_APP_STAGE_NO_GO_PARKING_HISTORY_UNVERIFIED_EXTENDED');};
 if(!Array.isArray(rows)||rows.length!==1||typeof key!=='string'||!/^[0-9a-f]{64}$/.test(key))fail();
 const r=rows[0];
 if(!Number.isSafeInteger(r.requests)||r.requests<0||!Number.isSafeInteger(r.parking_operations)||r.parking_operations<0||
    !Number.isSafeInteger(r.audit_cursor)||r.audit_cursor<1||!Number.isSafeInteger(r.modified)||r.modified<1||r.modified>maxRows||
    typeof r.states!=='string'||r.states.length>300000||!Number.isSafeInteger(archivedCount)||archivedCount<0)fail();
 const sign=parts=>crypto.createHmac('sha256',key).update(JSON.stringify(parts)).digest('hex');
 const verify=(parts,mac)=>typeof mac==='string'&&/^[0-9a-f]{64}$/.test(mac)&&crypto.timingSafeEqual(Buffer.from(sign(parts),'hex'),Buffer.from(mac,'hex'));
 let states;try{states=JSON.parse(r.states);}catch{fail();}
 if(!Array.isArray(states)||states.length!==r.modified||new Set(states.map(p=>p?.id)).size!==states.length)fail();
 let ops=0,requests=0;
 for(const p of states){
  if(!p||!/^PR-[A-Za-z0-9_-]{8,96}$/.test(p.id)||![p.enabled,p.open,p.confirmed].every(x=>[0,1].includes(x))||
     p.open>p.enabled||p.confirmed>p.enabled||p.open+p.confirmed>1||!Number.isSafeInteger(p.version)||!Number.isSafeInteger(p.revision)||p.revision<0||
     !Array.isArray(p.ops)||!p.ops.length||p.ops.length>maxOperations||new Set(p.ops.map(a=>a?.id)).size!==p.ops.length||
     !Array.isArray(p.requests)||p.requests.length>maxRows)fail();
  const fixtureCreated=p.id===fixture.ID&&p.ops[0]?.op===fixture.TYPE;
  if(!fixtureCreated&&p.ops[0]?.op!=='schedule.add')fail();
  // Legacy practices in a mixed snapshot still use the original witness.
  // Only new signed evidence can justify a history with requests/decisions.
  if(!p.ops.some(a=>parseReceipt(a)?.parkingWitness)){
   if(p.requests.length||p.confirmed)fail();
   const legacy={...p,ops:p.ops.filter(a=>!['attendance.submit','attendance.proxy','participant.change','member.manage.withdraw'].includes(a.op))};
   const count=legacy.ops.filter(a=>a.op.startsWith('parking.')).length;
   verifyRehearsalSnapshot([{requests:0,parking_operations:count,audit_cursor:r.audit_cursor,modified:1,states:JSON.stringify([legacy])}],key,stageSeed);
   ops+=count;
  }else ops+=verifyExactScheduleHistory(p,fixtureCreated,verify,stageSeed,fail,sign);
  requests+=p.requests.length;
 }
 if(requests!==r.requests||ops+archivedCount!==r.parking_operations)fail();
 return {verified:states.length,configureThrough:ops?r.audit_cursor:0};
}
// Deleted rehearsals have no active parking state. Prove the immutable
// deletion archive and each original parking receipt; never infer a receipt
// from its presence or allow an unverified active request.
const archivedParkingSql=`SELECT (SELECT COUNT(*) FROM operation_audit o WHERE o.operation='schedule.delete' AND json_type(o.result_json,'$.parkingArchiveWitness')='object') AS new_count,
 (SELECT COUNT(*) FROM operation_audit a WHERE json_type(a.result_json,'$.parkingWitness')='object' AND
 NOT EXISTS(SELECT 1 FROM practices p WHERE p.practice_id=json_extract(a.result_json,'$.response.practiceId')) AND
 NOT EXISTS(SELECT 1 FROM operation_audit d WHERE d.operation='schedule.delete' AND d.target_id=json_extract(a.result_json,'$.response.practiceId') AND json_type(d.result_json,'$.parkingArchiveWitness')='object')) AS missing_new_archive,
 (SELECT COUNT(*) FROM operation_audit o WHERE o.operation LIKE 'parking.%' AND NOT EXISTS(SELECT 1 FROM practices p WHERE p.practice_id=o.target_id)) AS n,
 COALESCE((SELECT json_group_array(json_object('rowid',rowid,'id',operation_id,'op',operation,'actor',actor_member_id,'target',target_id,'at',timestamp_raw,'receipt',result_json))
 FROM (SELECT o.rowid,o.* FROM operation_audit o WHERE o.operation LIKE 'parking.%' AND NOT EXISTS(SELECT 1 FROM practices p WHERE p.practice_id=o.target_id) ORDER BY o.rowid LIMIT 21)),'[]') AS ops,
 COALESCE((SELECT json_group_array(json_object('operation_id',operation_id,'practice_id',practice_id,'archived_by_member_id',archived_by_member_id,'archived_at_raw',archived_at_raw,'chunk_index',chunk_index,'chunk_count',chunk_count,'snapshot_chunk',snapshot_chunk,'status',status,'actor_member_id',actor_member_id,'target_id',target_id,'result_json',result_json,'deleted_rowid',deleted_rowid,'deleted_at',deleted_at,'remains',remains))
 FROM (SELECT a.*,d.actor_member_id,d.target_id,d.result_json,d.rowid AS deleted_rowid,d.timestamp_raw AS deleted_at,
 (SELECT COUNT(*) FROM practices p WHERE p.practice_id=a.practice_id)+(SELECT COUNT(*) FROM ledger_rows l WHERE l.practice_id=a.practice_id OR l.row_id='P-'||a.practice_id)+(SELECT COUNT(*) FROM practice_parking_requests r WHERE r.practice_id=a.practice_id) AS remains
 FROM practice_delete_archive_chunks a JOIN operation_audit d ON d.operation_id=a.operation_id AND d.operation='schedule.delete'
 WHERE EXISTS(SELECT 1 FROM operation_audit o WHERE o.operation LIKE 'parking.%' AND o.target_id=a.practice_id AND NOT EXISTS(SELECT 1 FROM practices p WHERE p.practice_id=o.target_id))
 ORDER BY a.operation_id,a.chunk_index LIMIT 44)),'[]') AS archives`;
// A new exact confirmation proof never substitutes for the existing
// original-request signature or the fixed dated archive exceptions.
function verifyScopedConfirmWitness(a,r,eligibleIds,sign,fail){
 const w=r.parkingWitness;
 if(!exactKeys(w,['kind','before','after','entries','mac'])||w.kind!=='confirm.v1'||
    !Array.isArray(w.before)||w.before.length!==3||!Number.isSafeInteger(w.before[0])||w.before[0]<0||
    ![0,1].includes(w.before[1])||![0,1].includes(w.before[2])||w.before[1]+w.before[2]>1||
    !Array.isArray(w.entries)||w.entries.length>maxRows||
    !Array.isArray(w.after)||w.after.length!==3)fail();
 const known=new Map(eligibleIds.map(id=>[sign(['parking.subject.v1',a.target,id]),id]));
 const requested=[],selected=[];let changed=0,prev='';
 for(const e of w.entries){
  if(!Array.isArray(e)||e.length!==3||!known.has(e[0])||e[0]<=prev||
     !['pending','allowed','denied'].includes(e[1])||!['allowed','denied'].includes(e[2])||
     e[1]==='denied'&&(w.before[1]!==0||w.before[2]!==1))fail();
  prev=e[0];requested.push(known.get(e[0]));
  if(e[2]==='allowed')selected.push(known.get(e[0]));
  if(e[1]!==e[2])changed++;
 }
 requested.sort();selected.sort();
 const version=w.before[0],after=version+changed+1;
 const token=sign(['parking.eligible-set.v1',a.actor,a.target,version,requested]);
 if(!Number.isSafeInteger(after)||!sameAttrsArray(w.after,[after,0,1])||
    sign([a.op,a.actor,a.target,version,selected,token])!==r.requestHash||
    sign(['parking.audit.v1',w.kind,a.target,a.id,a.actor,a.at,r.requestHash,w.before,w.after,w.entries])!==w.mac)fail();
 return version;
}
const sameAttrsArray=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function verifyArchivedParkingOne(rows,key,verifyArchive,approvedDate){
 const fail=()=>{throw Error('ZS_APP_STAGE_NO_GO_PARKING_HISTORY_UNVERIFIED_DELETED_ARCHIVE');};
 if(!Array.isArray(rows)||rows.length!==1||!Number.isSafeInteger(rows[0]?.n)||rows[0].n<0||rows[0].n>maxOperations)fail();
 const {n,ops,archives}=rows[0];
 if(typeof ops!=='string'||ops.length>100000||typeof archives!=='string'||archives.length>650000)fail();
 let records,chunks;try{records=JSON.parse(ops);chunks=JSON.parse(archives);}catch{fail();}
 if(!Array.isArray(records)||records.length!==n||!Array.isArray(chunks)||(!n&&chunks.length))fail();
 if(!n)return [];
 // Each independently proved archive must belong to a specifically approved rehearsal.
 if(typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key)||typeof verifyArchive!=='function'||!chunks.length||chunks.length>43)fail();
 const first=chunks[0],target=first.practice_id;
 if(!/^PR-[A-Za-z0-9_-]{8,96}$/.test(target)||!opId(first.operation_id)||!actorId(first.actor_member_id)||!validTime(first.deleted_at)||
    !Number.isSafeInteger(first.deleted_rowid)||first.deleted_rowid<=0||
    chunks.some((c,i)=>c.operation_id!==first.operation_id||c.practice_id!==target||c.archived_at_raw!==first.deleted_at||c.deleted_at!==first.deleted_at||
      c.deleted_rowid!==first.deleted_rowid||c.chunk_index!==i+1||c.chunk_count!==chunks.length||c.remains!==0))fail();
 verifyArchive(chunks);
 let archive;try{archive=JSON.parse(chunks.map(c=>c.snapshot_chunk).join(''));}catch{fail();}
 if(archive.practice?.practice_date!==approvedDate||!Number.isSafeInteger(archive.version)||archive.version<1||archive.version>64||
    !Array.isArray(archive.related?.attendances)||!Array.isArray(archive.related?.payments)||archive.related.payments.some(p=>p.completed!==0)||
    !Array.isArray(archive.ledgerRemoved)||archive.ledgerRemoved.some(l=>l.status!=='open'||l.income_yen!==0||l.expense_yen!==0))fail();
 const ids=archive.related.attendances.filter(a=>a.attending===1&&a.category!=='visitor').map(a=>a.participant_id);
 if(ids.length>70||new Set(ids).size!==ids.length||ids.some(x=>!actorId(x)))fail();
 const sign=parts=>crypto.createHmac('sha256',key).update(JSON.stringify(parts)).digest('hex');
 const seen=new Set(),proofs=[];let lastRow=0,lastAt='',lastRevision=-1,lastVersion=-1,confirms=0,firstConfirmedId=null;
 const expectedConfirms=approvedDate==='2027-01-10'?2:1;
 for(const a of records){
  if(!Number.isSafeInteger(a.rowid)||a.rowid<=lastRow||a.rowid>=first.deleted_rowid||a.target!==target||!opId(a.id)||seen.has(a.id)||
     !actorId(a.actor)||!validTime(a.at)||a.at<lastAt||a.at>first.deleted_at||typeof a.receipt!=='string'||a.receipt.length>4096)fail();
  const r=parseReceipt({receipt:a.receipt}),out=r?.response;
  const newProof=a.op==='parking.confirm'&&Object.hasOwn(r||{},'parkingWitness');
  if(!exactKeys(r,newProof?['requestHash','response','parkingWitness']:['requestHash','response'])||typeof r.requestHash!=='string'||!/^[0-9a-f]{64}$/.test(r.requestHash)||
     out?.operationId!==a.id||out.practiceId!==target)fail();
  const matches=[];
  if(a.op==='parking.configure'&&out.action==='configure'&&exactKeys(out,['operationId','practiceId','action','enabled'])&&typeof out.enabled==='boolean'){
   for(let v=1;v<archive.version;v++)if(sign([a.op,a.actor,target,v,out.enabled])===r.requestHash)matches.push(v);
   if(matches.length!==1||matches[0]<=lastVersion)fail();lastVersion=matches[0];
  }else if(a.op==='parking.set-open'&&out.action==='set-open'&&exactKeys(out,['operationId','practiceId','action'])){
   for(let v=0;v<=64;v++)for(const b of [false,true])if(sign([a.op,a.actor,target,v,b])===r.requestHash)matches.push(v);
   if(matches.length!==1||matches[0]<=lastRevision)fail();lastRevision=matches[0];
  }else if(a.op==='parking.confirm'&&out.action==='confirm'&&exactKeys(out,['operationId','practiceId','action'])){
   if(++confirms>expectedConfirms)fail();
   const provedVersion=newProof?verifyScopedConfirmWitness(a,r,ids,sign,fail):null;
   // Jan10 was independently diagnosed as two original confirm receipts,
   // no configure/open history, one final denied request before deletion.
   // Prove every original signature uniquely; first may be empty or one
   // authenticated archived attendee (selected or denied), final must be
   // the same singleton (if first had one) denied. No inferred writes.
   if(approvedDate==='2027-01-10'){
    const first=confirms===1;
    for(let v=0;v<=64;v++){
     if(first){
      const empty=sign(['parking.eligible-set.v1',a.actor,target,v,[]]);
      if(sign([a.op,a.actor,target,v,[],empty])===r.requestHash)matches.push({v,id:null});
     }
     for(const id of ids){
      if(!first&&firstConfirmedId!==null&&id!==firstConfirmedId)continue;
      const token=sign(['parking.eligible-set.v1',a.actor,target,v,[id]]);
      if(sign([a.op,a.actor,target,v,[],token])===r.requestHash)matches.push({v,id});
      if(first&&sign([a.op,a.actor,target,v,[id],token])===r.requestHash)matches.push({v,id});
     }
    }
    if(matches.length!==1||matches[0].v<=lastRevision||newProof&&matches[0].v!==provedVersion)fail();
    lastRevision=matches[0].v;
    if(first)firstConfirmedId=matches[0].id;
   }else{
    for(let v=0;v<=64;v++)for(const id of ids){
     const token=sign(['parking.eligible-set.v1',a.actor,target,v,[id]]);
     if(sign([a.op,a.actor,target,v,[],token])===r.requestHash)matches.push(v);
    }
    if(matches.length!==1||matches[0]<=lastRevision||newProof&&matches[0]!==provedVersion)fail();lastRevision=matches[0];
   }
  }else fail();
  lastRow=a.rowid;lastAt=a.at;seen.add(a.id);
  proofs.push({rowid:a.rowid,id:a.id,op:a.op,target:a.target,actor:a.actor,at:a.at,receipt:a.receipt});
 }
 if(confirms!==expectedConfirms)fail();
 return proofs;
}


// Only new deletion receipts advertise the expanded witness. The dated
// exceptions continue to be checked independently by the legacy verifier.
const archiveMarker="o.operation='schedule.delete' AND json_type(o.result_json,'$.parkingArchiveWitness')='object'";
const extendedArchivedSql=`SELECT (SELECT COUNT(*) FROM operation_audit o WHERE ${archiveMarker}) AS n,
 COALESCE((SELECT json_group_array(json_object('target',target,'ops',json(ops))) FROM
 (SELECT d.target_id target, COALESCE((SELECT json_group_array(json_object('rowid',rowid,'id',id,'op',op,'actor',actor,'subject',subject,'target',dest,'at',at,'receipt',receipt))
  FROM (SELECT a.rowid,a.operation_id id,a.operation op,a.actor_member_id actor,m.line_user_id subject,a.target_id dest,a.timestamp_raw at,a.result_json receipt
   FROM operation_audit a LEFT JOIN members m ON m.member_id=a.actor_member_id
   WHERE a.rowid<d.rowid AND (a.target_id=d.target_id OR (a.operation IN ('attendance.submit','attendance.proxy','participant.change') AND substr(a.target_id,1,length(d.target_id)+1)=d.target_id||'|') OR (a.operation='member.manage.withdraw' AND a.rowid>COALESCE((SELECT MIN(c.rowid) FROM operation_audit c WHERE c.target_id=d.target_id AND c.operation='schedule.add'),9223372036854775807)))
   AND (a.operation LIKE 'parking.%' OR a.operation IN ('schedule.add','schedule.edit','schedule.confirm','schedule.auto','schedule.participation-lock','attendance.submit','attendance.proxy','participant.change','member.manage.withdraw'))
   ORDER BY a.rowid LIMIT 21)),'[]') ops
 FROM operation_audit d WHERE d.operation='schedule.delete' AND json_type(d.result_json,'$.parkingArchiveWitness')='object' ORDER BY d.rowid LIMIT 21)),'[]') AS histories,
 COALESCE((SELECT json_group_array(json_object('operation_id',operation_id,'practice_id',practice_id,'archived_by_member_id',archived_by_member_id,'archived_at_raw',archived_at_raw,'chunk_index',chunk_index,'chunk_count',chunk_count,'snapshot_chunk',snapshot_chunk,'status',status,'actor_member_id',actor_member_id,'target_id',target_id,'result_json',result_json,'deleted_rowid',deleted_rowid,'deleted_at',deleted_at,'remains',remains))
 FROM (SELECT a.*,o.actor_member_id,o.target_id,o.result_json,o.rowid AS deleted_rowid,o.timestamp_raw AS deleted_at,
 (SELECT COUNT(*) FROM practices p WHERE p.practice_id=a.practice_id)+(SELECT COUNT(*) FROM ledger_rows l WHERE l.practice_id=a.practice_id OR l.row_id='P-'||a.practice_id)+(SELECT COUNT(*) FROM practice_parking_requests r WHERE r.practice_id=a.practice_id) AS remains
 FROM practice_delete_archive_chunks a JOIN operation_audit o ON o.operation_id=a.operation_id WHERE ${archiveMarker}
 ORDER BY a.operation_id,a.chunk_index LIMIT 44)),'[]') AS archives`;
function verifyExtendedArchivedParking(rows,key,verifyArchive){
 const fail=()=>{throw Error('ZS_APP_STAGE_NO_GO_PARKING_HISTORY_UNVERIFIED_EXTENDED_ARCHIVE');};
 if(!Array.isArray(rows)||rows.length!==1||typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key)||typeof verifyArchive!=='function')fail();
 const {n,histories,archives}=rows[0];
 if(!Number.isSafeInteger(n)||n<0||n>20||typeof histories!=='string'||histories.length>300000||typeof archives!=='string'||archives.length>650000)fail();
 let groups,chunks;try{groups=JSON.parse(histories);chunks=JSON.parse(archives);}catch{fail();}
 if(!Array.isArray(groups)||groups.length!==n||!Array.isArray(chunks)||chunks.length>43||new Set(groups.map(x=>x?.target)).size!==n||chunks.some(x=>!groups.some(g=>g.target===x?.practice_id)))fail();
 const sign=parts=>crypto.createHmac('sha256',key).update(JSON.stringify(parts)).digest('hex');
 const verify=(parts,mac)=>typeof mac==='string'&&/^[a-f0-9]{64}$/.test(mac)&&crypto.timingSafeEqual(Buffer.from(sign(parts),'hex'),Buffer.from(mac,'hex'));
 const proofs=[],targets=[];
 for(const g of groups){
  const local=chunks.filter(c=>c.practice_id===g.target),first=local[0];
  if(!/^PR-[A-Za-z0-9_-]{8,96}$/.test(g.target)||!first||!opId(first.operation_id)||!actorId(first.actor_member_id)||!validTime(first.deleted_at)||
     !Number.isSafeInteger(first.deleted_rowid)||first.deleted_rowid<1||!Array.isArray(g.ops)||!g.ops.length||g.ops.length>maxOperations||
     new Set(g.ops.map(x=>x?.id)).size!==g.ops.length||g.ops.some((x,i)=>!Number.isSafeInteger(x.rowid)||x.rowid<1||x.rowid>=first.deleted_rowid||i>0&&x.rowid<=g.ops[i-1].rowid||!validTime(x.at)||x.at>first.deleted_at))fail();
  if(local.some((c,i)=>c.operation_id!==first.operation_id||c.archived_by_member_id!==first.actor_member_id||c.target_id!==g.target||c.deleted_at!==first.deleted_at||c.archived_at_raw!==first.deleted_at||c.deleted_rowid!==first.deleted_rowid||c.chunk_index!==i+1||c.chunk_count!==local.length||c.remains!==0))fail();
  verifyArchive(local);
  let archive,r;try{archive=JSON.parse(local.map(c=>c.snapshot_chunk).join(''));r=JSON.parse(first.result_json);}catch{fail();}
  const w=r?.parkingArchiveWitness,p=archive?.practice;
  if(!p||!exactKeys(w,['kind','state','entries','mac'])||w.kind!=='archive.v1'||
     !Array.isArray(w.state)||w.state.length!==5||!Array.isArray(w.entries)||w.entries.length>maxRows||
     ![w.state[0],w.state[1],w.state[2],w.state[4]].every(x=>[0,1].includes(x))||!Number.isSafeInteger(w.state[3])||w.state[3]<0||
     w.state[1]>w.state[0]||w.state[2]>w.state[0]||w.state[1]+w.state[2]>1||
     !verify(['parking.audit.v1',w.kind,g.target,first.operation_id,first.actor_member_id,first.deleted_at,r.requestHash,r.archiveSha256,w.state,w.entries],w.mac))fail();
  const input={id:g.target,enabled:w.state[0],open:w.state[1],confirmed:w.state[2],revision:w.state[3],locked:w.state[4],version:archive.version,
   date:p.practice_date,place:p.place,start:p.start_time,end:p.end_time,hours:p.hours,remark:p.remark,published:p.enabled,publishId:p.confirm_operation_id,requests:w.entries,hashedRequests:true,ops:g.ops};
  if(g.ops[0]?.op!=='schedule.add'||!Array.isArray(archive.ledgerRemoved))fail();
  const ledger=archive.ledgerRemoved.filter(l=>l.row_id==='P-'+g.target);
  if(p.enabled===1){
   const publication=g.ops.filter(a=>a.id===p.confirm_operation_id);
   if(publication.length!==1||ledger.length!==1||ledger[0].practice_id!==g.target||ledger[0].ledger_date!==p.practice_date||
      ledger[0].publish_operation_id!==p.confirm_operation_id||ledger[0].label!==p.place||ledger[0].kind!=='practice'||ledger[0].status!=='open'||
      (publication[0].op==='schedule.auto'?ledger[0].created_by_member_id!==null:ledger[0].created_by_member_id!==publication[0].actor))fail();
  }else if(ledger.length||p.confirm_operation_id!==null)fail();
  const count=verifyExactScheduleHistory(input,false,verify,null,fail,sign);
  const localProofs=g.ops.filter(a=>a.op.startsWith('parking.')).map(a=>({rowid:a.rowid,id:a.id,op:a.op,target:a.target,actor:a.actor,at:a.at,receipt:a.receipt}));
  if(count!==localProofs.length)fail();
  targets.push(g.target);proofs.push(...localProofs);
 }
 if(proofs.length>maxOperations||new Set(proofs.map(x=>x.rowid)).size!==proofs.length||new Set(proofs.map(x=>x.id)).size!==proofs.length)fail();
 return {targets,proofs,archiveChunkCount:chunks.length};
}
function verifyArchivedParking(rows,key,verifyArchive){
 const fail=()=>{throw Error('ZS_APP_STAGE_NO_GO_PARKING_HISTORY_UNVERIFIED_DELETED_ARCHIVE');};
 if(!Array.isArray(rows)||rows.length!==1||!Number.isSafeInteger(rows[0]?.n)||rows[0].n<0||rows[0].n>maxOperations)fail();
 const {n,ops,archives}=rows[0];
 if(typeof ops!=='string'||ops.length>100000||typeof archives!=='string'||archives.length>650000)fail();
 let records,chunks;try{records=JSON.parse(ops);chunks=JSON.parse(archives);}catch{fail();}
 if(!Array.isArray(records)||records.length!==n||!Array.isArray(chunks)||chunks.length>43||(!n&&chunks.length))fail();
 if(!n)return [];
 if(records.some(r=>!r||typeof r!=='object'||Array.isArray(r)||typeof r.target!=='string')||chunks.some(c=>!c||typeof c!=='object'||Array.isArray(c)||typeof c.practice_id!=='string'))fail();
 if(new Set(records.map(x=>x?.rowid)).size!==n||new Set(records.map(x=>x?.id)).size!==n)fail();
 const targets=[...new Set(records.map(r=>r?.target))];
 if(targets.length>2||chunks.some(c=>!targets.includes(c?.practice_id)))fail();
 const usedDates=new Set(),proofs=[];
 for(const target of targets){
  const group=chunks.filter(c=>c.practice_id===target);
  const local=records.filter(r=>r.target===target);
  let date;try{date=JSON.parse(group.map(c=>c.snapshot_chunk).join('')).practice.practice_date;}catch{fail();}
  if(!['2026-12-26','2027-01-10'].includes(date)||usedDates.has(date))fail();
  // #1235 verified exactly two confirm receipts and no configure/open history.
  if(date==='2027-01-10'&&(local.length!==2||local.some(a=>a?.op!=='parking.confirm')))fail();
  const verified=verifyArchivedParkingOne([{n:local.length,ops:JSON.stringify(local),archives:JSON.stringify(group)}],key,verifyArchive,date);
  usedDates.add(date);proofs.push(...verified);
 }
 if(proofs.length!==n)fail();
 return proofs.sort((a,b)=>a.rowid-b.rowid);
}

function verifyAllArchivedParking(rows,key,verifyArchive,readExtended){
 const fail=()=>{throw Error('ZS_APP_STAGE_NO_GO_PARKING_HISTORY_UNVERIFIED_EXTENDED_ARCHIVE');};
 if(!Array.isArray(rows)||rows.length!==1)fail();
 const r=rows[0];
 if(r.missing_new_archive!==0||!Number.isSafeInteger(r.new_count))fail();
 if(r.new_count===0)return verifyArchivedParking(rows,key,verifyArchive);
 if(!Number.isSafeInteger(r.new_count)||r.new_count<1||r.new_count>maxRows||typeof readExtended!=='function')fail();
 if(!Number.isSafeInteger(r.n)||r.n<0||r.n>maxOperations||typeof r.ops!=='string'||r.ops.length>100000||typeof r.archives!=='string'||r.archives.length>650000)fail();
 let records,chunks;try{records=JSON.parse(r.ops);chunks=JSON.parse(r.archives);}catch{fail();}
 if(!Array.isArray(records)||records.length!==r.n||!Array.isArray(chunks)||chunks.length>43||new Set(records.map(x=>x?.rowid)).size!==r.n||new Set(records.map(x=>x?.id)).size!==r.n)fail();
 const first=readExtended();
 if(first[0]?.n!==r.new_count)fail();
 const extended=verifyExtendedArchivedParking(first,key,verifyArchive);
 const newer=records.filter(a=>extended.targets.includes(a.target));
 if(newer.length!==extended.proofs.length||newer.some(a=>!extended.proofs.some(p=>['rowid','id','op','target','actor','at','receipt'].every(k=>p[k]===a[k]))))fail();
 const old=records.filter(a=>!extended.targets.includes(a.target)),oldChunks=chunks.filter(c=>!extended.targets.includes(c.practice_id));
 if(oldChunks.length+extended.archiveChunkCount>43)fail();
 const oldProofs=verifyArchivedParking([{n:old.length,ops:JSON.stringify(old),archives:JSON.stringify(oldChunks)}],key,verifyArchive);
 if(JSON.stringify(first)!==JSON.stringify(readExtended()))fail();
 return [...oldProofs,...extended.proofs].sort((a,b)=>a.rowid-b.rowid);
}
module.exports={rehearsalSql,verifyAllArchivedParking,extendedArchivedSql,verifyExtendedArchivedParking,extendedRehearsalSql,verifyExtendedRehearsalSnapshot,verifyRehearsalSnapshot,archivedParkingSql,verifyArchivedParking,verifyScopedConfirmWitness};
