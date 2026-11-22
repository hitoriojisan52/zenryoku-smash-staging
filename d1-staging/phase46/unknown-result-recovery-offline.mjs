/**
 * Phase46 OFFLINE contract only: recovering a result-unknown setup write.
 * No fetch, persistence, credentials, timers, Worker routes or D1 binding.
 * A new browser instance MUST NOT reconstruct a lost ticket to auto-retry:
 * it requires an authenticated server-side audit/manual reconciliation.
 *
 * A ticket is created ONLY after a Phase39 write's HTTP outcome is unknown.
 * Never resend either setup POST or issue a different operationId here.
 */
const issued=new WeakSet();
const OP=/^[A-Za-z0-9_-]{12,80}$/;
const UUID=/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const fail=()=>Object.assign(new Error('phase46_offline_recovery_denied'),{status:409});
const civilDate=value=>{
  if(typeof value!=='string'|| !/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const n=Date.parse(value+'T00:00:00Z');
  return Number.isFinite(n) && new Date(n).toISOString().slice(0,10)===value;
};
function freezeTicket(state){
  const ticket=Object.freeze({...state,writeAllowed:false});
  issued.add(ticket);
  return ticket;
}
export function createPhase46RecoveryTicket({operation,operationId,expectedGeneration,openingDate,amountYen}={}){
  if(typeof operationId!=='string' || !OP.test(operationId) ||
     !['setup.admin','setup.opening'].includes(operation))throw fail();
  if(operation==='setup.admin'){
    if(expectedGeneration!==0 || openingDate!==undefined || amountYen!==undefined)throw fail();
  }else if(expectedGeneration!==1 || !civilDate(openingDate) ||
           !Number.isSafeInteger(amountYen) || amountYen<0)throw fail();
  // No name, idToken, setup key, cookie, subject, request payload or HMAC kept.
  // Explicit date and amount are only in this short-lived in-memory ticket.
  return freezeTicket({operation,operationId,expectedGeneration,
    ...(operation==='setup.opening'?{openingDate,amountYen}:{}),
    phase:'lookup_only',lookups:0,action:'lookup_same_operation_id'});
}
function validCommitted(ticket,body){
  if(!body || body.status!=='committed' || body.operationId!==ticket.operationId ||
     !body.response || typeof body.response!=='object' || Array.isArray(body.response))
    return false;
  const result=body.response;
  if(result.operationId!==ticket.operationId)return false;
  if(ticket.operation==='setup.admin')return result.state==='admin_ready' &&
    result.generation===1 && typeof result.memberId==='string' &&
    result.memberId.startsWith('M-') && UUID.test(result.memberId.slice(2));
  return result.state==='ready' && result.generation===ticket.expectedGeneration+1 &&
    typeof result.openingRowId==='string' &&
    result.openingRowId.startsWith('OPENING-') &&
    UUID.test(result.openingRowId.slice(8)) &&
    result.openingDate===ticket.openingDate && result.amountYen===ticket.amountYen;
}
export function observePhase46Lookup(ticket,{httpStatus,body,transportFailure=false}={}){
  if(!issued.has(ticket) || ticket.phase!=='lookup_only')throw fail();
  const lookups=ticket.lookups+1;
  const next=(phase,action)=>freezeTicket({...ticket,lookups,phase,action});
  // A malformed response is never authoritative, even if it says HTTP 200.
  if(transportFailure===true){
    if(httpStatus!==undefined || body!==undefined)return next('manual_review','manual_audit_only');
  }else if(httpStatus===200){
    return validCommitted(ticket,body)
      ?next('committed','refresh_setup_state_read_only')
      :next('manual_review','manual_audit_only');
  }else if(httpStatus===202){
    if(!body || body.status!=='pending_or_not_found' ||
       body.operationId!==ticket.operationId || body.retryWithSameOperationId!==true)
      return next('manual_review','manual_audit_only');
    // A 202 is NEVER proof that the write did not commit or can be retried.
  }else if(httpStatus===503){
    if(body?.error==='audit_unavailable')return next('manual_review','manual_audit_only');
    if(!['result_unavailable','setup_unavailable','isolated_pilot_disabled'].includes(body?.error))
      return next('manual_review','manual_audit_only');
  }else if(httpStatus===401 || httpStatus===403 || httpStatus===404 ||
           httpStatus===400 || httpStatus===409){
    return next('authorization_or_result_denied','reauth_then_manual_audit');
  }else{
    // Unexpected 2xx, 3xx, redirects, 5xx or untrusted JSON are not success.
    return next('manual_review','manual_audit_only');
  }
  return lookups>=4?next('manual_review','manual_audit_only')
    :next('lookup_only','lookup_same_operation_id');
}
