/**
 * Phase48 FICTIONAL / OFFLINE ONLY. No browser entrypoint, network, real auth,
 * Cloudflare binding, production handler or business operation writer.
 * Only server-injected authenticators, authority checks and READ ONLY lookups.
 * Manual acknowledgement records metadata only; NEVER unlocks setup writes.
 */
import {createPhase46RecoveryTicket, observePhase46Lookup} from '../phase46/unknown-result-recovery-offline.mjs';

const encoder=new TextEncoder();
const OP=/^[A-Za-z0-9_-]{12,80}$/;
const OPERATIONS=new Set(['setup.admin','setup.opening']);
const failure=(status)=>Object.assign(new Error('manual_audit_unavailable'),{status});
const hex=(buffer)=>[...buffer].map(x=>x.toString(16).padStart(2,'0')).join('');
const safeRef=x=>typeof x==='string' && /^CASE_[A-Z0-9_-]{12,80}$/.test(x);
const safeInspection=x=>typeof x==='string' && /^INSPECT_[A-Z0-9_-]{12,80}$/.test(x);
const labelFor=operation=>operation==='setup.admin'?'初期管理者':'初期残高';
const activeManual=(record,now)=>record.state==='manual_review' ||
  (record.state==='pending' && record.recoveryUntil<=now);
const disclosed=(r)=>Object.freeze({caseRef:r.caseRef,operation:r.operation,
  label:labelFor(r.operation),state:'manual_review',observations:r.observations,
  writeAllowed:false,canInspect:true,canRetryWrite:false,canCreateOperationId:false});

export function createPhase48OfflineManualAudit(config){
  if(!config||config.offlineOnly!==true||
    config.origin!=='https://recovery.fixture.invalid'||
    typeof config.hmacKey!=='string'||config.hmacKey.length<32||
    typeof config.now!=='function'||typeof config.newInspectionRef!=='function'||
    !['authenticate','csrfValid','authorize','lookupResult'].every(k=>typeof config[k]==='function')||
    !config.store||
    !['load','saveInspection','loadInspection','acknowledge'].every(k=>typeof config.store[k]==='function'))
    throw failure(503);
  const key=crypto.subtle.importKey('raw',encoder.encode(config.hmacKey),
    {name:'HMAC',hash:'SHA-256'},false,['sign']);
  const hmac=async text=>hex(new Uint8Array(await crypto.subtle.sign(
    'HMAC',await key,encoder.encode(text))));
  const check=async(request,operation)=>{
    // Synthetic request envelope; real Cookie/Origin/CSRF belong to a separately approved BFF.
    if(!OPERATIONS.has(operation))throw failure(400);
    if(!request||request.method!=='POST'||request.origin!==config.origin||
      request.fetchSite!=='same-origin'||!(await config.csrfValid(request)))throw failure(403);
    const session=await config.authenticate(request);
    const now=config.now();
    if(!session||typeof session.subject!=='string'||!/^U[0-9a-f]{32}$/i.test(session.subject)||
      !OP.test(session.sessionId||'')||
      !Number.isSafeInteger(session.expiresAt)||session.expiresAt<=now)throw failure(401);
    const grant=await config.authorize({subject:session.subject,operation});
    const expectedRole=operation==='setup.admin'?'bootstrap':'admin';
    if(!grant||grant.allowed!==true||grant.role!==expectedRole||
      !OP.test(grant.actorKey||'')||!OP.test(grant.epoch||''))throw failure(403);
    const scope=await hmac('scope\n'+session.subject+'\n'+operation);
    const binding=await hmac('binding\n'+session.subject+'\n'+grant.actorKey+'\n'+grant.epoch);
    const sessionHash=await hmac('session\n'+session.sessionId);
    return {scope,binding,sessionHash,now};
  };
  const recheck=async(request,operation,original)=>{
    const current=await check(request,operation);
    if(current.scope!==original.scope||current.binding!==original.binding||
      current.sessionHash!==original.sessionHash)throw failure(403);
  };
  const load=async(owner,operation,caseRef)=>{
    const record=await config.store.load(owner.scope,operation);
    // No arbitrary case/actor lookup: scope comes exclusively from server-verified auth.
    if(!record)throw failure(404);
    if(record.scope!==owner.scope||record.binding!==owner.binding)throw failure(403);
    if(record.operation!==operation||!OP.test(record.operationId||'')||
      !safeRef(record.caseRef)||!Number.isSafeInteger(record.recoveryUntil)||
      !Number.isSafeInteger(record.observations)||record.observations<0||
      record.observations>4||!activeManual(record,owner.now))throw failure(409);
    if(caseRef!==undefined && record.caseRef!==caseRef)throw failure(404);
    return record;
  };
  return Object.freeze({
    async openCase(request,{operation}={}){
      const owner=await check(request,operation);
      const record=await load(owner,operation);
      await recheck(request,operation,owner);
      return disclosed(record);
    },
    async inspectOnce(request,{operation,caseRef}={}){
      const owner=await check(request,operation);
      const record=await load(owner,operation,caseRef);
      // No retry loop, no new operation ID, no Phase39 write. One explicit manual READ ONLY.
      let finding='unresolved';
      try{
        const response=await config.lookupResult({
          operation:record.operation,operationId:record.operationId,request});
        await recheck(request,operation,owner);
        const ticket=createPhase46RecoveryTicket({
          operation:record.operation,operationId:record.operationId,
          expectedGeneration:record.expectedGeneration,
          ...(operation==='setup.opening'?{
            openingDate:record.openingDate,amountYen:record.amountYen}:{})
        });
        finding=observePhase46Lookup(ticket,response).phase==='committed'?
          'audit_confirmed':'unresolved';
      }catch(error){
        // Authorization loss is a hard refusal; transport errors or invalid audit => unknown.
        await recheck(request,operation,owner);
        finding='unresolved';
      }
      await recheck(request,operation,owner);
      const inspectionRef=config.newInspectionRef();
      if(!safeInspection(inspectionRef))throw failure(503);
      const saved=await config.store.saveInspection({
        scope:owner.scope,binding:owner.binding,sessionHash:owner.sessionHash,
        caseRef:record.caseRef,inspectionRef,finding,createdAt:owner.now,
        acknowledgedAt:null});
      if(!saved)throw failure(409);
      await recheck(request,operation,owner);
      return Object.freeze({caseRef:record.caseRef,operation,inspectionRef,finding,
        writeAllowed:false,canRetryWrite:false,canCreateOperationId:false,
        action:'record_manual_review_only'});
    },
    async acknowledgeReview(request,{operation,caseRef,inspectionRef,confirm}={}){
      if(confirm!==true||!safeInspection(inspectionRef))throw failure(400);
      const owner=await check(request,operation);
      const record=await load(owner,operation,caseRef);
      const evidence=await config.store.loadInspection(owner.scope,record.caseRef,inspectionRef);
      if(!evidence||evidence.binding!==owner.binding||
        evidence.sessionHash!==owner.sessionHash||
        !['audit_confirmed','unresolved'].includes(evidence.finding)||
        evidence.acknowledgedAt!==null||evidence.createdAt>owner.now||
        owner.now-evidence.createdAt>300)throw failure(409);
      await recheck(request,operation,owner);
      // Only metadata CAS. This is NOT a business-state transition or a retry grant.
      const won=await config.store.acknowledge(owner.scope,record.caseRef,
        inspectionRef,owner.now);
      if(!won)throw failure(409);
      await recheck(request,operation,owner);
      return Object.freeze({status:'review_recorded',finding:evidence.finding,
        caseRef:record.caseRef,writeAllowed:false,action:'external_manual_resolution_required'});
    }
  });
}

/** Fixture-only store: no D1 adapter and no distributed transaction guarantee. */
export function createPhase48FictionalStore(records=[]){
  const rows=new Map(),inspections=new Map();
  for(const r of records)rows.set(r.scope+':'+r.operation,{...r});
  const ik=(scope,caseRef,ref)=>scope+':'+caseRef+':'+ref;
  return Object.freeze({
    async load(scope,operation){
      const r=rows.get(scope+':'+operation);return r?{...r}:null;
    },
    async saveInspection(entry){
      if([...inspections.values()].some(v=>v.inspectionRef===entry.inspectionRef))
        return false;
      inspections.set(ik(entry.scope,entry.caseRef,entry.inspectionRef),{...entry});
      return true;
    },
    async loadInspection(scope,caseRef,ref){
      const r=inspections.get(ik(scope,caseRef,ref));return r?{...r}:null;
    },
    async acknowledge(scope,caseRef,ref,at){
      const key=ik(scope,caseRef,ref),r=inspections.get(key);
      if(!r||r.acknowledgedAt!==null)return false;
      inspections.set(key,{...r,acknowledgedAt:at});return true;
    },
    inspectionSummaries(){
      return [...inspections.values()].map(({caseRef,finding,acknowledgedAt})=>
        ({caseRef,finding,acknowledgedAt}));
    }
  });
}
