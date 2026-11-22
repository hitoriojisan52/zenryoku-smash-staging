/**
 * Phase50 FICTIONAL / OFFLINE ONLY. No Worker fetch export, D1 binding,
 * production route, live LINE exchange or actual session validation.
 *
 * This BFF-facing guard is intentionally restricted to HTTPS *.invalid.
 * A real implementation must prove the authorization source and audit CAS
 * are in the SAME atomic D1 and bind verified OIDC sessions to that source.
 * Fail closed when that proof or current authority is unavailable.
 */
import {createPhase45SameOriginContract} from '../phase45/same-origin-bff-contract.mjs';

const te=new TextEncoder();
const H=/^[a-f0-9]{64}$/;
const TOKEN=/^[A-Za-z0-9_-]{43}$/;
const SHORT=/^[A-Za-z0-9_-]{12,80}$/;
const CASE=/^CASE_[A-Z0-9_-]{12,80}$/;
const INSPECT=/^INSPECT_[A-Z0-9_-]{12,80}$/;
const ROLES={'setup.admin':'bootstrap','setup.opening':'admin'};
const error=(status)=>Object.assign(new Error('phase50_offline_denied'),{status});
const hex=b=>[...b].map(x=>x.toString(16).padStart(2,'0')).join('');
const ctEqual=(a,b)=>{
  if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;
  let x=0;for(let i=0;i<a.length;i++)x|=a.charCodeAt(i)^b.charCodeAt(i);
  return x===0;
};
const sha256=async s=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',te.encode(s))));
const reply=(status,payload)=>new Response(JSON.stringify(payload),{
  status,headers:{
    'content-type':'application/json; charset=utf-8','cache-control':'no-store',
    'referrer-policy':'no-referrer','x-content-type-options':'nosniff',
    'cross-origin-resource-policy':'same-origin',
    'content-security-policy':"default-src 'none'"
  }
});
const parse=async(request)=>{
  const rawLength=request.headers.get('content-length');
  if(rawLength && (!/^\d{1,4}$/.test(rawLength)||Number(rawLength)>512))throw error(400);
  if(request.headers.get('content-type')?.toLowerCase()!=='application/json')throw error(415);
  const raw=await request.text();
  if(te.encode(raw).length>512)throw error(400);
  let payload;
  try{payload=JSON.parse(raw);}catch{throw error(400);}
  if(!payload||Array.isArray(payload)||typeof payload!=='object')throw error(400);
  if(Object.keys(payload).sort().join(',')!=='caseRef,confirm,inspectionRef,operation')
    throw error(400);
  if(!Object.hasOwn(ROLES,payload.operation)||!CASE.test(payload.caseRef)||
     !INSPECT.test(payload.inspectionRef)||payload.confirm!==true)throw error(400);
  return payload;
};
export function createPhase50OfflineAuditBff(config){
  if(!config||config.offlineOnly!==true||config.authorityBoundary!=='same-atomic-fixture'||
    config.origin!=='https://audit.fixture.invalid'||
    typeof config.hmacKey!=='string'||config.hmacKey.length<32||
    typeof config.now!=='function'||typeof config.verifySession!=='function'||
    typeof config.authorize!=='function'||!config.store||
    typeof config.store.acknowledgeAtomic!=='function'||
    config.store.atomicAuthorityFence!==true)throw error(503);
  const same=createPhase45SameOriginContract({origin:config.origin,offlineOnly:true});
  const keyPromise=crypto.subtle.importKey('raw',te.encode(config.hmacKey),
    {name:'HMAC',hash:'SHA-256'},false,['sign']);
  const hmac=async s=>hex(new Uint8Array(await crypto.subtle.sign(
    'HMAC',await keyPromise,te.encode(s))));
  const verify=async(request,csrf,sessionToken,browserToken,operation)=>{
    let session,grant;
    try{
      session=await config.verifySession({sessionToken,browserToken});
    }catch{throw error(503);}
    const now=config.now();
    if(!session||!/^U[0-9a-f]{32}$/i.test(session.subject||'')||
      !SHORT.test(session.sessionId||'')||!Number.isSafeInteger(session.expiresAt)||
      session.expiresAt<=now||session.revoked===true)throw error(401);
    if(!H.test(session.csrfHash||'')||
      !ctEqual(await sha256(csrf),session.csrfHash))throw error(403);
    try{grant=await config.authorize({subject:session.subject,operation});}
    catch{throw error(503);}
    if(!grant||grant.allowed!==true||grant.role!==ROLES[operation]||
      !SHORT.test(grant.actorKey||'')||!SHORT.test(grant.epoch||'')||
      !Number.isSafeInteger(grant.revision)||grant.revision<1||
      grant.authoritySource!=='same-atomic-fixture')throw error(403);
    return {scope:await hmac('scope\n'+session.subject+'\n'+operation),
      binding:await hmac('binding\n'+session.subject+'\n'+grant.actorKey+'\n'+grant.epoch),
      sessionHash:await hmac('session\n'+session.sessionId),
      cookieHash:await sha256(sessionToken),browserHash:await sha256(browserToken),
      csrfHash:await sha256(csrf),revision:grant.revision,now};
  };
  return Object.freeze({
    async acknowledge(request){
      try{
        // Both Cookies and CSRF must be validated by the same-origin contract.
        if(request?.method!=='POST'||request.headers.get('sec-fetch-site')!=='same-origin')
          throw error(403);
        const url=new URL(request.url);
        if(url.pathname!=='/api/audit/manual/acknowledge'||url.search||url.hash)
          throw error(404);
        const csrf=request.headers.get('x-csrf-token');
        if(!TOKEN.test(csrf||''))throw error(403);
        const envelope=same.requireWrite(request,csrf);
        const payload=await parse(request);
        const owner=await verify(request,csrf,envelope.sessionToken,
          envelope.browserToken,payload.operation);
        // Recheck before entering the atomic DB operation; any asynchronous gap
        // requires the SAME-DB CAS to decide revocation/role outcome.
        const still=await verify(request,csrf,envelope.sessionToken,
          envelope.browserToken,payload.operation);
        if(still.scope!==owner.scope||still.binding!==owner.binding||
          still.sessionHash!==owner.sessionHash||still.cookieHash!==owner.cookieHash||
          still.browserHash!==owner.browserHash||still.csrfHash!==owner.csrfHash||
          still.revision!==owner.revision)
          throw error(403);
        const cas=await config.store.acknowledgeAtomic({
          scope:owner.scope,binding:owner.binding,revision:owner.revision,
          sessionHash:owner.sessionHash,cookieHash:owner.cookieHash,
          browserHash:owner.browserHash,csrfHash:owner.csrfHash,
          operation:payload.operation,
          caseRef:payload.caseRef,inspectionRef:payload.inspectionRef,now:still.now
        });
        // An unknown result (including remote timeout) is never acknowledged as
        // success. The user must not automatically repeat the write.
        if(cas?.changed!==1||cas?.auditInserted!==1)throw error(409);
        const final=await verify(request,csrf,envelope.sessionToken,
          envelope.browserToken,payload.operation);
        if(final.scope!==owner.scope||final.binding!==owner.binding||
          final.sessionHash!==owner.sessionHash||final.cookieHash!==owner.cookieHash||
          final.browserHash!==owner.browserHash||final.csrfHash!==owner.csrfHash||
          final.revision!==owner.revision)
          throw error(403);
        return reply(200,{status:'review_recorded',writeAllowed:false,
          canRetryWrite:false,canCreateOperationId:false,
          action:'external_manual_resolution_required'});
      }catch(e){
        const status=[400,401,403,404,405,409,415,503].includes(e?.status)?
          e.status:503;
        return reply(status,{status:'manual_review_required',writeAllowed:false,
          canRetryWrite:false,canCreateOperationId:false});
      }
    }
  });
}
