import {appNativeHashRequest} from './schedule-add.mjs';

// Versioned audit-only proof. Raw participant IDs, names, LINE identifiers,
// notes and the UI selection token are not copied into the receipt.
// Existing operation requestHash and response are kept byte-compatible.
const eligibleLimit=20;
const decisions=new Set(['pending','allowed','denied']);
export async function parkingConfirmWitness(key,{practiceId,operationId,actor,at,requestHash,revision,open,confirmed,requests,selected}){
 if(!Array.isArray(requests)||requests.length>eligibleLimit)return null; // deployment proof cannot cover out-of-bound practice
 const selectedSet=new Set(selected),seen=new Set(),entries=[];
 let changed=0;
 for(const r of requests){
  if(!r||typeof r.participantId!=='string'||seen.has(r.participantId)||!decisions.has(r.decision))return null;
  seen.add(r.participantId);
  const next=selectedSet.has(r.participantId)?'allowed':'denied';
  if(next!==r.decision)changed++;
  const subject=await appNativeHashRequest(key,['parking.subject.v1',practiceId,r.participantId]);
  entries.push([subject,r.decision,next]);
 }
 if(selected.some(id=>!seen.has(id))||!Number.isSafeInteger(revision)||!Number.isSafeInteger(revision+changed+1)||
   ![0,1].includes(open)||![0,1].includes(confirmed))return null;
 entries.sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
 const before=[revision,open,confirmed],after=[revision+changed+1,0,1];
 const kind='confirm.v1';
 const mac=await appNativeHashRequest(key,['parking.audit.v1',kind,practiceId,operationId,actor,at,requestHash,before,after,entries]);
 return {kind,before,after,entries,mac};
}

// Operation-local before/after proof of the actual trigger effect and
// qualifying attendance. The caller must fence the starting revision/row
// and confirm the predicted result after the original audit insertion (the
// absence trigger runs on that INSERT).
export async function parkingParticipantWitness(key,{practiceId,operationId,actor,at,requestHash,operation,participantId,revision,before,after,qualifiedBefore,qualifiedAfter}){
 if(!['attendance.submit','participant.change'].includes(operation)||!Number.isSafeInteger(revision)||revision<0||![null,...decisions].includes(before)||![null,...decisions].includes(after)||
    typeof qualifiedBefore!=='boolean'||typeof qualifiedAfter!=='boolean')return null;
 const next=revision+(before===after?0:1);
 if(!Number.isSafeInteger(next))return null;
 const subject=await appNativeHashRequest(key,['parking.subject.v1',practiceId,participantId]);
 const kind='participant.v1',from=[revision,before,qualifiedBefore],to=[next,after,qualifiedAfter];
 const mac=await appNativeHashRequest(key,['parking.audit.v1',kind,practiceId,operationId,actor,at,requestHash,operation,subject,from,to]);
 return {kind,subject,from,to,mac};
}

// Deletion retains only practice-scoped pseudonyms and the exact terminal
// qualification/decision snapshot; the existing archive digest is bound to
// this receipt. The actual row inventory must be fenced in the delete batch.
export async function parkingArchiveWitness(key,{practiceId,operationId,actor,at,requestHash,archiveSha256,state,rows}){
 if(!Array.isArray(state)||state.length!==5||!state.every(Number.isSafeInteger)||
    !Array.isArray(rows)||rows.length>eligibleLimit)return null;
 const entries=[];
 for(const r of rows){
  if(!Array.isArray(r)||r.length!==3||typeof r[0]!=='string'||!decisions.has(r[1])||![0,1].includes(r[2]))return null;
  entries.push([await appNativeHashRequest(key,['parking.subject.v1',practiceId,r[0]]),r[1],r[2]]);
 }
 entries.sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
 if(new Set(entries.map(x=>x[0])).size!==entries.length)return null;
 const kind='archive.v1';
 const mac=await appNativeHashRequest(key,['parking.audit.v1',kind,practiceId,operationId,actor,at,requestHash,archiveSha256,state,entries]);
 return {kind,state,entries,mac};
}
