/**
 * Phase103: READ ONLY initial-setup status contract. Fully SYNTHETIC/OFFLINE.
 * This is NOT a Cloudflare Worker route, a BFF, LINE verification, a cookie
 * handler or D1 binding. No network, real subject, secret or business writer.
 *
 * Server-injected authenticate/authorize/csrfValid must be replaced by a
 * separately approved real same-origin/OIDC BFF before any deployment.
 * Ignore caller-supplied subject/role. Always reauthenticate and reauthorize.
 */
const F=(status)=>Object.assign(new Error('phase103_offline_status_denied'),{status});
const subjectOk=s=>typeof s==='string'&&/^U[0-9a-f]{32}$/i.test(s);
const idOk=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{12,80}$/.test(s);
const validState=x=>{
  if(!x||Array.isArray(x)||typeof x!=='object')return null;
  if(x.state==='uninitialized'&&x.generation===0)
    return Object.freeze({state:x.state,generation:0});
  if(x.state==='admin_ready'&&x.generation===1)
    return Object.freeze({state:x.state,generation:1});
  if(x.state==='ready'&&x.generation===2)
    return Object.freeze({state:x.state,generation:2});
  return null;
};
const sameState=(a,b)=>a.state===b.state&&a.generation===b.generation;
export function createPhase103OfflineSetupStatus({
  offlineOnly,fixtureOrigin,now,authenticate,authorize,csrfValid,readStatus
}={}){
  if(offlineOnly!==true||fixtureOrigin!=='https://status.fixture.invalid'||
     ![now,authenticate,authorize,csrfValid,readStatus].every(f=>typeof f==='function'))
    throw F(503);
  const sessionOk=(s,time)=>s&&subjectOk(s.subject)&&idOk(s.sessionId)&&
    Number.isSafeInteger(s.expiresAt)&&s.expiresAt>time;
  const permissionOk=(grant,state)=>grant&&grant.allowed===true&&
    grant.role===(state.state==='uninitialized'?'bootstrap':'admin')&&
    idOk(grant.epoch);
  async function readVerifiedState(){
    let value;
    try{value=await readStatus();}catch{throw F(503);}
    const state=validState(value);
    if(!state)throw F(503);
    return state;
  }
  async function requireGrant(session,state){
    let grant;
    try{grant=await authorize({subject:session.subject,setupState:state.state,
      generation:state.generation});}catch{throw F(403);}
    if(!permissionOk(grant,state))throw F(403);
    return grant;
  }
  return Object.freeze({
    async readOnlyStatus(request){
      if(!request||request.method!=='GET'||request.origin!==fixtureOrigin||
         request.fetchSite!=='same-origin')throw F(403);
      let allowed;
      try{allowed=await csrfValid(request);}catch{throw F(403);}
      if(allowed!==true)throw F(403);
      const time=now();
      if(!Number.isSafeInteger(time))throw F(503);
      let session;
      try{session=await authenticate(request);}catch{throw F(401);}
      if(!sessionOk(session,time))throw F(401);
      const first=await readVerifiedState();
      const initialGrant=await requireGrant(session,first);
      // Protect against rights/identity or state changing during an await.
      let again;
      try{again=await authenticate(request);}catch{throw F(401);}
      const latestNow=now();
      if(!Number.isSafeInteger(latestNow))throw F(503);
      if(!sessionOk(again,latestNow)||again.subject!==session.subject||
         again.sessionId!==session.sessionId)throw F(401);
      const second=await readVerifiedState();
      if(!sameState(first,second))throw F(409);
      const finalGrant=await requireGrant(again,second);
      if(finalGrant.epoch!==initialGrant.epoch)throw F(403);
      // Minimal PUBLIC-SHAPE response only: no LINE ID, roles, keys, names,
      // opening amount/date, session details, operationId or audit payload.
      return Object.freeze({state:second.state,generation:second.generation});
    }
  });
}
