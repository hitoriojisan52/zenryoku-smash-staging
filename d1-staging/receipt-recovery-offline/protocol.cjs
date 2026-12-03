'use strict';
// Offline-only v2 reference state machine. Caller authenticates signed
// transport and validates payload. No real runtime imports this module.
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const marker=x=>typeof x==='string'&&/^RV2-[a-f0-9]{64}$/.test(x);
const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const reason=x=>['RECEIPT_SHARING','RECEIPT_TARGET','RECEIPT_PERMISSION','RECEIPT_CHECK'].includes(x);
const fail=()=>{throw Error('RECEIPT_RECOVERY_UNKNOWN');};
const same=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0;};
const request=x=>exact(x,['marker','requestHash'])&&marker(x.marker)&&hex(x.requestHash);
const proofDomain='zs-receipt-no-save-v2',proofBody=(q,r)=>JSON.stringify([2,q.marker,q.requestHash,r]);
function proofFor(q,r,sign){
 const mac=sign(proofDomain,proofBody(q,r));if(!hex(mac))fail();
 return {protocol:2,status:'not_saved',...q,reason:r,proofMac:mac};
}
async function verifyProof(q,p,sign){
 if(!request(q)||!exact(p,['protocol','status','marker','requestHash','reason','proofMac'])||p.protocol!==2||p.status!=='not_saved'||p.marker!==q.marker||p.requestHash!==q.requestHash||!reason(p.reason)||!hex(p.proofMac))return false;
 try{return same(p.proofMac,await sign(proofDomain,proofBody(q,p.reason)));}catch{return false;}
}
function createFence({props,lock,sign}){
 const key=q=>'receipt-claim-v2:'+q.marker;
 const locked=fn=>{if(!lock.tryLock(5000))fail();try{return fn();}finally{lock.releaseLock();}};
 function get(q){const raw=props.getProperty(key(q));if(raw===null)return null;let v;try{v=JSON.parse(raw);}catch{fail();}
  if(!exact(v,['protocol','requestHash','state','reason'])||v.protocol!==2||v.requestHash!==q.requestHash||!['reserved','started','done','rejected'].includes(v.state)||!(v.state==='rejected'?reason(v.reason):v.reason===null))fail();return v;}
 function set(q,state,r=null){const value=JSON.stringify({protocol:2,requestHash:q.requestHash,state,reason:r});props.setProperty(key(q),value);if(props.getProperty(key(q))!==value)fail();}
 function observe(q){if(!request(q))fail();return locked(()=>{const v=get(q);return v?.state==='rejected'?proofFor(q,v.reason,sign):{status:'unknown'};});}
 function create(q,{preflight,write}){
  if(!request(q)||typeof preflight!=='function'||typeof write!=='function')fail();
  return locked(()=>{
   const prior=get(q);if(prior){if(prior.state==='rejected')return proofFor(q,prior.reason,sign);fail();}
   set(q,'reserved'); // durable readback before preflight
   // This callback is strictly read-only. Only definite pre-POST rejection
   // is eligible. Generic exceptions and malformed responses stay unknown.
   const p=preflight();
   if(exact(p,['ready','reason'])&&p.ready===false&&reason(p.reason)){
    set(q,'rejected',p.reason);return proofFor(q,p.reason,sign);
   }
   if(!exact(p,['ready'])||p.ready!==true)fail();
   set(q,'started'); // before exactly one external write; never replay
   const out=write();
   if(!out||typeof out.fileId!=='string'||!/^[A-Za-z0-9_-]{15,150}$/.test(out.fileId))fail();
   set(q,'done');return out;
  });
 }
 return {create,observe};
}
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{3,110}$/.test(x),op=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{12,80}$/.test(x);
const time=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
function fields(a){let c;try{c=JSON.parse(a.result_json);}catch{fail();}
 if(a.operation!=='receipt.claim'||!op(a.operation_id)||!id(a.actor_member_id)||!id(a.target_id)||!time(a.timestamp_raw)||!exact(c,['protocol','requestHash','marker','terminalId','meta','version','oldFileId'])||c.protocol!==2||!marker(c.marker)||!hex(c.requestHash)||c.terminalId!=='RA-'+c.marker.slice(4)||!Number.isSafeInteger(c.version)||c.version<0||!(c.oldFileId===''||/^[A-Za-z0-9_-]{15,150}$/.test(c.oldFileId||''))||!exact(c.meta,['fileName','mimeType','size','sha256'])||typeof c.meta.fileName!=='string'||!['application/pdf','image/png','image/jpeg','image/webp'].includes(c.meta.mimeType)||!Number.isSafeInteger(c.meta.size)||c.meta.size<5||c.meta.size>1500000||!hex(c.meta.sha256))fail();return c;}
const auditDomain='zs-receipt-abort-audit-v2',auditBody=(a,c,p)=>JSON.stringify([2,a.operation_id,a.actor_member_id,a.target_id,c.terminalId,c.version,c.oldFileId,c.requestHash,c.marker,p.reason,p.proofMac]);
async function buildAbort({claim,row,proof,now,signProof,signAudit,deriveClaim}){
 const c=fields(claim);
 if(!row||row.row_id!==claim.target_id||!['practice','reimbursement'].includes(row.kind)||row.status!=='open'||row.version!==c.version||row.receipt_file_id!==c.oldFileId||!time(now)||Date.parse(now)<Date.parse(claim.timestamp_raw))fail();
 const derived=await deriveClaim(claim,c);
 if(derived?.marker!==c.marker||derived.requestHash!==c.requestHash||!await verifyProof({marker:c.marker,requestHash:c.requestHash},proof,signProof))fail();
 const resultHash=await signAudit(auditDomain,auditBody(claim,c,proof));if(!hex(resultHash))fail();
 return {operation_id:c.terminalId,operation:'receipt.abort',actor_member_id:claim.actor_member_id,target_id:claim.target_id,timestamp_raw:now,result_json:JSON.stringify({protocol:2,status:'not_saved',claimId:claim.operation_id,requestHash:c.requestHash,marker:c.marker,version:c.version,oldFileId:c.oldFileId,reason:proof.reason,proofMac:proof.proofMac,resultHash})};
}
async function verifyAbort({claim,terminal,signProof,signAudit,deriveClaim}){
 try{
  const c=fields(claim),v=JSON.parse(terminal.result_json);
  if(terminal.operation!=='receipt.abort'||terminal.operation_id!==c.terminalId||terminal.actor_member_id!==claim.actor_member_id||terminal.target_id!==claim.target_id||!time(terminal.timestamp_raw)||Date.parse(terminal.timestamp_raw)<Date.parse(claim.timestamp_raw)||!exact(v,['protocol','status','claimId','requestHash','marker','version','oldFileId','reason','proofMac','resultHash'])||v.protocol!==2||v.status!=='not_saved'||v.claimId!==claim.operation_id||v.requestHash!==c.requestHash||v.marker!==c.marker||v.version!==c.version||v.oldFileId!==c.oldFileId||!hex(v.resultHash))return false;
  const q={marker:c.marker,requestHash:c.requestHash},p={protocol:2,status:'not_saved',...q,reason:v.reason,proofMac:v.proofMac},d=await deriveClaim(claim,c);
  return d?.marker===q.marker&&d.requestHash===q.requestHash&&await verifyProof(q,p,signProof)&&same(v.resultHash,await signAudit(auditDomain,auditBody(claim,c,p)));
 }catch{return false;}
}
module.exports={createFence,verifyProof,buildAbort,verifyAbort};
