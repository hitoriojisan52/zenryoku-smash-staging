/**
 * Phase107 — FICTIONAL/OFFLINE ONLY. This is not a Worker handler, LINE
 * verifier, D1/SQL adapter, cookie issuer or write authorization.
 *
 * It binds EACH of Phase106's status/registry reads to ONE currently active
 * subject + session + actor + role epoch, and checks after async suspensions.
 * The injected server callbacks are trusted TEST ADAPTERS, not real security.
 */
import {createPhase106OfflineRestartInterlock}
  from '../phase106/restart-audit-interlock-offline.mjs';

const ORIGIN='https://bff.fixture.invalid';
const STATUS_PATH='/api/setup/status';
const SUBJECT=/^U[0-9a-f]{32}$/i;
const ID=/^[A-Za-z0-9_-]{12,80}$/;
const CSRF=/^[A-Za-z0-9_-]{43}$/;
const fail=status=>Object.assign(new Error('phase107_offline_no_go'),{status});
const errorResponse=(status)=>{
  const mode=status===401?'reauth_required':status===403?'access_denied':'manual_review';
  return Object.freeze({
    httpStatus:status,
    headers:Object.freeze({'cache-control':'no-store','referrer-policy':'no-referrer',
      'x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin'}),
    body:Object.freeze({mode,writeAllowed:false,requiresServerWriteAuthorization:true})
  });
};
const validState=x=>{
  if(!x||Array.isArray(x)||typeof x!=='object')return null;
  if(x.state==='uninitialized'&&x.generation===0)return {state:x.state,generation:0};
  if(x.state==='admin_ready'&&x.generation===1)return {state:x.state,generation:1};
  if(x.state==='ready'&&x.generation===2)return {state:x.state,generation:2};
  return null;
};
function validateEnvelope(request){
  let u;
  try{u=new URL(request?.url);}catch{throw fail(400);}
  if(u.origin!==ORIGIN||u.protocol!=='https:'||u.hash)throw fail(403);
  if(u.pathname!==STATUS_PATH||u.search||request.method!=='GET')throw fail(404);
  const headers=request.headers;
  if(!headers||typeof headers.get!=='function')throw fail(400);
  if(headers.get('sec-fetch-site')!=='same-origin'||
     !['cors','same-origin'].includes(headers.get('sec-fetch-mode'))||
     (headers.get('origin')&&headers.get('origin')!==ORIGIN)||
     (headers.get('host')&&headers.get('host')!==u.host)||
     !CSRF.test(headers.get('x-csrf-token')||''))throw fail(403);
}
const sameIdentity=(a,b)=>a.subject===b.subject&&a.sessionId===b.sessionId;
const sameGrant=(a,b)=>a.actorKey===b.actorKey&&a.epoch===b.epoch&&
  a.role===b.role;

/**
 * Creation is allowed only in the explicit .invalid fictional fixture.
 * authenticate and csrfValid MUST be genuine server checks in any future
 * deployment; an external caller's role, subject, or actorKey is NEVER read.
 */
export function createPhase107OfflineBoundRestartReview(config={}){
  if(config.offlineOnly!==true||config.fixtureOrigin!==ORIGIN||
    !['now','authenticate','csrfValid','authorize','readVerifiedStatus','readServerRegistry']
      .every(k=>typeof config[k]==='function'))throw fail(503);
  return Object.freeze({
    async reviewAfterRestart(request){
      try{
        validateEnvelope(request);
        let initialIdentity=null,initialGrant=null,latestState=null;
        const identity=async()=>{
          let s,t,csrf;
          try{
            t=config.now();
            s=await config.authenticate(request);
            csrf=await config.csrfValid(request,s);
          }catch{throw fail(401);}
          if(!Number.isSafeInteger(t)||!s||s.revoked===true||
            !SUBJECT.test(s.subject||'')||!ID.test(s.sessionId||'')||
            !Number.isSafeInteger(s.expiresAt)||s.expiresAt<=t||
            csrf!==true)throw fail(401);
          const normalized=Object.freeze({subject:s.subject,
            sessionId:s.sessionId,expiresAt:s.expiresAt});
          if(initialIdentity&&!sameIdentity(initialIdentity,normalized))
            throw fail(401);
          if(!initialIdentity)initialIdentity=normalized;
          return normalized;
        };
        const permission=async(state)=>{
          const actor=await identity();
          let g;
          try{
            g=await config.authorize({subject:actor.subject,
              setupState:state.state,generation:state.generation});
          }catch{throw fail(403);}
          const required=state.generation===0?'bootstrap':'admin';
          if(!g||g.allowed!==true||g.role!==required||
             !ID.test(g.actorKey||'')||!ID.test(g.epoch||''))
            throw fail(403);
          const normalized=Object.freeze({actorKey:g.actorKey,epoch:g.epoch,
            role:g.role});
          if(initialGrant&&!sameGrant(initialGrant,normalized))throw fail(403);
          if(!initialGrant)initialGrant=normalized;
          return {actor,grant:normalized};
        };
        // First read establishes session identity before any registry data.
        await identity();
        const machine=createPhase106OfflineRestartInterlock({
          offlineOnly:true,fixtureOrigin:'https://restart.fixture.invalid',
          readVerifiedStatus:async()=>{
            await identity();
            let response;
            try{response=await config.readVerifiedStatus(request);}catch{
              throw fail(503);
            }
            if(response?.httpStatus!==200)return response;
            const state=validState(response.body);
            if(!state)throw fail(503);
            await permission(state);
            // Verify again after injected authorization had an await.
            await identity();
            latestState=Object.freeze(state);
            return {httpStatus:200,body:state};
          },
          readServerRegistry:async()=>{
            if(!latestState||!initialGrant)throw fail(409);
            const {actor,grant}=await permission(latestState);
            let registry;
            try{
              registry=await config.readServerRegistry(Object.freeze({
                subject:actor.subject,sessionId:actor.sessionId,
                actorKey:grant.actorKey,authorityEpoch:grant.epoch,
                setupState:latestState.state,generation:latestState.generation
              }));
            }catch{throw fail(503);}
            // The payload must be owned by this session AND this actor.
            if(!registry||registry.boundSessionId!==actor.sessionId||
              registry.ownerActorKey!==grant.actorKey||
              registry.authorityEpoch!==grant.epoch)throw fail(403);
            await permission(latestState);
            return registry;
          }
        });
        const outcome=await machine.reviewAfterRestart();
        if(outcome.httpStatus!==200)return outcome;
        await permission(latestState);
        return outcome; // Phase106 always has writeAllowed:false
      }catch(e){
        const status=[400,401,403,404,409].includes(e?.status)?e.status:503;
        return errorResponse(status);
      }
    }
  });
}
