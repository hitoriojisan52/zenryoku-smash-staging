/**
 * Phase104: OFFLINE-only fictional same-origin BFF ingress for setup STATUS.
 *
 * This is NOT an HTTP Worker route. It does NOT issue cookies, verify LINE,
 * touch D1, perform business writes or connect to any deployed service.
 * Phase45 parses host-only cookie shapes; Phase103 supplies the role/state
 * read-only checks. Real credential/session storage remains a separate No-Go.
 */
import {createPhase45SameOriginContract}
  from '../phase45/same-origin-bff-contract.mjs';
import {createPhase103OfflineSetupStatus}
  from '../phase103/setup-status-readonly-offline.mjs';

const ORIGIN='https://bff.fixture.invalid';
const ENDPOINT='/api/setup/status';
const TOKEN=/^[A-Za-z0-9_-]{43}$/;
const DIGEST=/^[0-9a-f]{64}$/;
const SUBJECT=/^U[0-9a-f]{32}$/i;
const SID=/^[A-Za-z0-9_-]{12,80}$/;
const fail=status=>Object.assign(new Error('phase104_offline_rejected'),{status});
const encoder=new TextEncoder();
const hex=buf=>[...buf].map(x=>x.toString(16).padStart(2,'0')).join('');
const digest=async value=>hex(new Uint8Array(
  await crypto.subtle.digest('SHA-256',encoder.encode(value))));
const eq=(a,b)=>{
  if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;
  let diff=0;
  for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
};
function response(httpStatus,body){
  return Object.freeze({httpStatus,
    headers:Object.freeze({
      'content-type':'application/json; charset=utf-8',
      'cache-control':'no-store',
      'referrer-policy':'no-referrer',
      'x-content-type-options':'nosniff',
      'cross-origin-resource-policy':'same-origin'
    }),body:Object.freeze({...body})});
}
export function createPhase104OfflineSetupStatusBff(config={}){
  if(config.offlineOnly!==true||config.origin!==ORIGIN||
    !['now','loadSession','authorize','readStatus']
      .every(name=>typeof config[name]==='function'))
    throw fail(503);
  const phase45=createPhase45SameOriginContract({origin:ORIGIN,offlineOnly:true});
  const verifySession=async({sessionToken,browserHash,csrfHash})=>{
    let s;
    try{s=await config.loadSession({sessionToken});}catch{throw fail(503);}
    let t;
    try{t=config.now();}catch{throw fail(503);}
    if(!Number.isSafeInteger(t)||!s||s.revoked===true||
       !SUBJECT.test(s.subject||'')||!SID.test(s.sessionId||'')||
       !Number.isSafeInteger(s.expiresAt)||s.expiresAt<=t||
       !DIGEST.test(s.browserDigest||'')||!DIGEST.test(s.csrfDigest||'')||
       !eq(s.browserDigest,browserHash)||!eq(s.csrfDigest,csrfHash))
      throw fail(401);
    return Object.freeze({subject:s.subject,sessionId:s.sessionId,expiresAt:s.expiresAt,
      csrfDigest:s.csrfDigest});
  };
  return Object.freeze({
    async readOnlySetupStatus(request){
      try{
        let u;
        try{u=new URL(request?.url);}catch{throw fail(400);}
        if(u.origin!==ORIGIN||u.protocol!=='https:'||u.hash)throw fail(403);
        if(u.pathname!==ENDPOINT||u.search||request.method!=='GET')
          throw fail(404);
        const h=request.headers;
        if(!h||typeof h.get!=='function')throw fail(400);
        // This endpoint is JS fetch only. Do not accept nav/cross-site
        // requests even if the browser automatically attaches Lax cookies.
        if(h.get('sec-fetch-site')!=='same-origin'||
           !['cors','same-origin'].includes(h.get('sec-fetch-mode')))
          throw fail(403);
        if(h.get('origin')&&h.get('origin')!==ORIGIN)throw fail(403);
        if(h.get('host')&&h.get('host')!==u.host)throw fail(403);
        const csrf=h.get('x-csrf-token');
        if(!TOKEN.test(csrf||''))throw fail(403);
        const sessionToken=phase45.sessionToken(request);
        const browserToken=phase45.browserToken(request);
        const [browserHash,csrfHash]=await Promise.all([
          digest(browserToken),digest(csrf)
        ]);
        const original=await verifySession({sessionToken,browserHash,csrfHash});
        // Create a private Phase103 handler PER request. The synthetic
        // internal request cannot be constructed by the browser.
        const status=createPhase103OfflineSetupStatus({
          offlineOnly:true,fixtureOrigin:'https://status.fixture.invalid',
          now:config.now,readStatus:config.readStatus,
          csrfValid:async()=>true,
          authenticate:async()=>{
            const current=await verifySession({sessionToken,browserHash,csrfHash});
            if(!eq(current.csrfDigest,original.csrfDigest))throw fail(401);
            return current;
          },
          authorize:config.authorize
        });
        const state=await status.readOnlyStatus({
          method:'GET',origin:'https://status.fixture.invalid',
          fetchSite:'same-origin',csrf:'trusted_phase104_bound'
        });
        return response(200,state);
      }catch(error){
        const code=[400,401,403,404,409,503].includes(error?.status)?
          error.status:503;
        // Do not include cookie, raw CSRF, subject, role or DB error text.
        return response(code,{error:code===401?'unauthorized':
          code===403?'forbidden':code===404?'not_found':
          code===409?'state_conflict':code===400?'invalid_request':
          'status_unavailable'});
      }
    }
  });
}
