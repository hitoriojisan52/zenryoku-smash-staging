/**
 * Phase47 FICTIONAL / OFFLINE ONLY. Not an HTTP handler, BFF, D1 adapter or
 * authorization implementation. Only trusted injected server adapters may
 * resolve sessions, check CSRF and current authority, or execute Phase41 reads.
 *
 * Browser restart: the new, verified session discovers the ORIGINAL operation
 * via a durable SERVER registry. Nothing is kept in browser storage.
 * Never auto-send Phase39 writes or mint a new operationId on reconciliation.
 */
import {createPhase46RecoveryTicket,observePhase46Lookup} from '../phase46/unknown-result-recovery-offline.mjs';
const enc=new TextEncoder();
const OP=/^[A-Za-z0-9_-]{12,80}$/;
const fail=(status=409)=>Object.assign(new Error('phase47_recovery_unavailable'),{status});
const civilDate=s=>{
  if(typeof s!=='string'|| !/^\\d{4}-\\d{2}-\\d{2}$/.test(s))return false;
  const n=Date.parse(s+'T00:00:00Z');
  return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s;
};
const hex=b=>[...b].map(n=>n.toString(16).padStart(2,'0')).join('');
const validOperation=x=>x==='setup.admin'||x==='setup.opening';
function validateIntent(x){
  if(!x||!validOperation(x.operation)||!OP.test(x.operationId||''))throw fail(400);
  if(x.operation==='setup.admin'){
    if(x.expectedGeneration!==0||x.openingDate!==undefined||x.amountYen!==undefined)throw fail(400);
  }else if(x.expectedGeneration!==1||!civilDate(x.openingDate)||
            !Number.isSafeInteger(x.amountYen)||x.amountYen<0)throw fail(400);
}
const view=r=>Object.freeze({operation:r.operation,operationId:r.operationId,
  state:r.state,observations:r.observations,writeAllowed:false,
  action:r.state==='committed'?'refresh_setup_state_read_only':
    r.state==='pending'?'phase41_read_only':'manual_audit_only'});
/**
 * store: a trusted atomic, durable adapter with insertIfAbsent/load/reserve/
 * finalize. Tests use single-process synthetic storage; SQL candidate documents
 * a separate D1 table and atomic CAS. Do not use JS Map in real Workers.
 */
export function createPhase47OfflineRecoveryBroker(config){
  if(!config||config.offlineOnly!==true||
     config.origin!=='https://recovery.fixture.invalid'||
     typeof config.hmacKey!=='string'||config.hmacKey.length<32||
     !['authenticate','csrfValid','authorize','lookupResult'].every(k=>typeof config[k]==='function')||
     !config.store||!['insertIfAbsent','load','reserve','finalize'].every(k=>typeof config.store[k]==='function')||
     typeof config.now!=='function')throw fail(503);
  const keyPromise=crypto.subtle.importKey('raw',enc.encode(config.hmacKey),
    {name:'HMAC',hash:'SHA-256'},false,['sign']);
  const hmac=async s=>hex(new Uint8Array(await crypto.subtle.sign('HMAC',await keyPromise,enc.encode(s))));
  const verified=async(request,operation)=>{
    // This is a synthetic request envelope; real origin/cookie/CSRF checks
    // must be implemented by an approved same-origin BFF.
    if(!request||request.method!=='POST'||request.origin!==config.origin||
       request.fetchSite!=='same-origin')throw fail(403);
    if(!(await config.csrfValid(request)))throw fail(403);
    const session=await config.authenticate(request); // verified ONLY by server
    const now=config.now();
    if(!session||typeof session.subject!=='string'||!/^U[0-9a-f]{32}$/i.test(session.subject)||
       typeof session.sessionId!=='string'||!OP.test(session.sessionId)||
       !Number.isSafeInteger(session.expiresAt)||session.expiresAt<=now)throw fail(401);
    const grant=await config.authorize({subject:session.subject,operation});
    if(!grant||grant.allowed!==true||!OP.test(grant.actorKey||'')||
       !OP.test(grant.epoch||''))throw fail(403);
    const scope=await hmac('scope\\n'+session.subject+'\\n'+operation);
    const binding=await hmac('binding\\n'+session.subject+'\\n'+grant.actorKey+'\\n'+grant.epoch);
    return {scope,binding,sessionId:session.sessionId,now};
  };
  const sameSession=async(request,operation,original)=>{
    const after=await verified(request,operation);
    if(after.scope!==original.scope||after.binding!==original.binding||
       after.sessionId!==original.sessionId)throw fail(403);
  };
  return Object.freeze({
    /**
     * Must succeed BEFORE any user-initiated Phase39 POST is allowed.
     * This function never sends that POST and its response is NOT a write grant.
     * A second ID for the same scoped setup is never registered.
     */
    async registerBeforeUserWrite(request,intent){
      validateIntent(intent);
      const owner=await verified(request,intent.operation);
      const canonical=JSON.stringify([intent.operation,intent.operationId,intent.expectedGeneration,
        intent.openingDate??null,intent.amountYen??null]);
      const intentHash=await hmac('intent\\n'+canonical);
      const record=Object.freeze({scope:owner.scope,binding:owner.binding,
        intentHash,operation:intent.operation,operationId:intent.operationId,
        expectedGeneration:intent.expectedGeneration,
        ...(intent.operation==='setup.opening'?{openingDate:intent.openingDate,amountYen:intent.amountYen}:{}),
        observations:0,state:'pending',recoveryUntil:owner.now+900});
      const inserted=await config.store.insertIfAbsent(record);
      // Duplicates are not a signal to POST again, even with identical payload.
      if(!inserted)throw fail(409);
      await sameSession(request,intent.operation,owner);
      return Object.freeze({status:'registered_server_side',writeAllowed:false,
        action:'only_explicit_user_initiated_write_outside_broker'});
    },
    async reconcileAfterReauth(request,{operation}={}){
      if(!validOperation(operation))throw fail(400);
      const owner=await verified(request,operation);
      const record=await config.store.load(owner.scope,operation);
      if(!record)throw fail(404);
      if(record.binding!==owner.binding)throw fail(403);
      if(record.recoveryUntil<=owner.now ||record.state==='manual_review')
        return view({...record,state:'manual_review'});
      if(record.state==='committed')return view(record);
      // Atomic reservation before any lookup; limit survives Worker/browser restart.
      const reserved=await config.store.reserve(owner.scope,operation,owner.now);
      if(!reserved)throw fail(409);
      let response;
      try{
        response=await config.lookupResult({operation:reserved.operation,
          operationId:reserved.operationId,request});
      }catch{response={transportFailure:true};}
      await sameSession(request,operation,owner);
      const ticket=createPhase46RecoveryTicket({
        operation:reserved.operation,operationId:reserved.operationId,
        expectedGeneration:reserved.expectedGeneration,
        ...(operation==='setup.opening'?{
          openingDate:reserved.openingDate,amountYen:reserved.amountYen}: {})
      });
      const outcome=observePhase46Lookup(ticket,response);
      const terminal=outcome.phase==='committed'?'committed':
        outcome.phase==='lookup_only'&&reserved.observations<4?'pending':'manual_review';
      const finished=await config.store.finalize(owner.scope,operation,
        reserved.observations,terminal);
      // A stale concurrent completion or conflicting state is never success.
      if(!finished)throw fail(409);
      return view(finished);
    }
  });
}

/** Single-process, strictly fictional adapter. NOT D1 or multi-Worker safe. */
export function createPhase47FictionalStore(){
  const map=new Map();
  const k=(scope,operation)=>scope+':'+operation;
  return Object.freeze({
    async insertIfAbsent(r){
      const key=k(r.scope,r.operation);
      if(map.has(key)||[...map.values()].some(x=>x.operationId===r.operationId))return false;
      map.set(key,{...r});return true;
    },
    async load(scope,operation){const v=map.get(k(scope,operation));return v?{...v}:null;},
    async reserve(scope,operation,now){
      const key=k(scope,operation),r=map.get(key);
      if(!r||r.state!=='pending'||r.recoveryUntil<=now||r.observations>=4)return null;
      const v={...r,observations:r.observations+1};map.set(key,v);return {...v};
    },
    async finalize(scope,operation,observation,state){
      const key=k(scope,operation),r=map.get(key);
      if(!r||r.state!=='pending'||r.observations!==observation)return null;
      const v={...r,state};map.set(key,v);return {...v};
    }
  });
}
