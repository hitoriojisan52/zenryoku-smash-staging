/**
 * Phase45 OFFLINE / .invalid only. Contract helpers for a future same-origin
 * auth BFF; NOT a Worker fetch handler and NOT a deployable LINE login.
 * No LINE token exchange, D1 binding, real subject, GAS route or business API.
 */
const bad = status => Object.assign(new Error('phase45_offline_auth_rejected'),{status});
const TOKEN=/^[A-Za-z0-9_-]{43}$/;
const CODE=/^[A-Za-z0-9._~-]{16,1024}$/;
const NAMES=Object.freeze({
  browser:'__Host-zs_p45_browser',
  session:'__Host-zs_p45_session'
});
export function createPhase45SameOriginContract({origin,offlineOnly}={}) {
  let base;
  try {base=new URL(origin)} catch {throw bad(503)}
  if(offlineOnly!==true || base.protocol!=='https:' || base.pathname!=='/' ||
     base.search || base.hash || base.port || base.username || base.password ||
     !base.hostname.endsWith('.invalid')) throw bad(503);
  const same=request=>{
    let u;
    try {u=new URL(request.url)}catch{throw bad(400)}
    if(u.origin!==base.origin || u.protocol!=='https:' || u.hash)throw bad(403);
    return u;
  };
  const parseCookie=(request,name)=>{
    const raw=request.headers.get('cookie')||'';
    if(raw.length>4096)throw bad(400);
    const tokens=raw.split(';').map(s=>s.trim());
    const candidates=tokens.filter(s=>s.startsWith(name+'='));
    if(candidates.length!==1)throw bad(401);
    const value=candidates[0].slice(name.length+1);
    if(!TOKEN.test(value))throw bad(401);
    return value;
  };
  const cookie=(name,value,age)=>{
    if(!TOKEN.test(value) || !Number.isInteger(age) || age<1 || age>1800)throw bad(400);
    return name+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;
  };
  return Object.freeze({
    origin:base.origin,
    begin(request) {
      const u=same(request);
      if(request.method!=='GET' || u.pathname!=='/auth/start' || u.search)throw bad(404);
      // Login is top-level navigation, not a cross-origin CORS request.
      const site=request.headers.get('sec-fetch-site');
      if(site && !['none','same-origin'].includes(site))throw bad(403);
      return {allowed:true};
    },
    callback(request) {
      const u=same(request);
      if(request.method!=='GET' || u.pathname!=='/oidc/callback')throw bad(404);
      if([...u.searchParams.keys()].sort().join(',')!=='code,state')throw bad(400);
      const state=u.searchParams.get('state'),code=u.searchParams.get('code');
      if(!TOKEN.test(state) || !CODE.test(code))throw bad(400);
      return {state,code,browserToken:parseCookie(request,NAMES.browser)};
    },
    browserToken(request){same(request);return parseCookie(request,NAMES.browser)},
    sessionToken(request){same(request);return parseCookie(request,NAMES.session)},
    browserCookie(token){return cookie(NAMES.browser,token,1800)},
    sessionCookie(token,maxAge){return cookie(NAMES.session,token,maxAge)},
    clearCookies(){return [
      NAMES.session+'=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0',
      NAMES.browser+'=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0'
    ]},
    requireWrite(request,csrfToken){
      same(request);
      if(!['POST','PUT','PATCH','DELETE'].includes(request.method))throw bad(405);
      if(request.headers.get('origin')!==base.origin ||
         request.headers.get('sec-fetch-site')==='cross-site' ||
         request.headers.get('sec-fetch-site')==='same-site' ||
         !TOKEN.test(csrfToken) ||
         request.headers.get('x-csrf-token')!==csrfToken)throw bad(403);
      // The hash of csrfToken MUST additionally match a valid, unrevoked
      // server session and current server-side member/role lookup (not here).
      return {allowed:true,sessionToken:parseCookie(request,NAMES.session),
        browserToken:parseCookie(request,NAMES.browser)};
    },
    safeHeaders(){return {
      'cache-control':'no-store','referrer-policy':'no-referrer',
      'x-content-type-options':'nosniff','content-security-policy':"default-src 'none'",
      'cross-origin-resource-policy':'same-origin'
    }}
  });
}
