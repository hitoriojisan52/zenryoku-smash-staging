/**
 * Standalone read-only HTTP boundary for the future APP-NATIVE D1 service.
 * NOT imported by cloudflare-worker/worker.js; NOT a deployed route.
 * Unlike the earlier fixture identity flag, this boundary makes a real
 * per-request call to LINE's official id_token verification endpoint.
 *
 * Authenticated writes (including schedule.add) are deliberately NOT mounted
 * here until server-held nonce/session/CSRF/current-role BFF is integrated.
 */
import {readAppNativeScheduleList,AppNativeScheduleReadError}
  from './schedule-read.mjs';

const PATH='/d1-app/v1/schedule/list';
const json = (status, value, origin='') => {
  const h={'content-type':'application/json; charset=utf-8',
    'cache-control':'no-store','x-content-type-options':'nosniff',
    'referrer-policy':'no-referrer','vary':'Origin'};
  if(origin) {
    h['access-control-allow-origin']=origin;
    h['access-control-allow-headers']='authorization,content-type';
    h['access-control-allow-methods']='POST,OPTIONS';
  }
  return new Response(JSON.stringify(value),{status,headers:h});
};
const error=(status,code,origin='')=>json(status,{ok:false,error:code},origin);
function allowedOrigin(request,env) {
  const requested=request.headers.get('origin');
  const configured=env?.APP_NATIVE_ALLOWED_ORIGIN;
  if(typeof configured!=='string'||!/^https:\/\//.test(configured)||
     configured.includes('*')||configured.includes('@'))return '';
  try {
    const uri=new URL(configured);
    if(uri.origin!==configured||uri.username||uri.password)return '';
  } catch {return '';}
  return requested===configured ? configured : '';
}
async function verifiedLineSubject(request,env,fetchImpl,now) {
  const match=/^Bearer ([A-Za-z0-9._-]{20,12000})$/.exec(
    request.headers.get('authorization')||'');
  if(!match || !/^[0-9]{5,20}$/.test(env?.LINE_LOGIN_CHANNEL_ID||''))return '';
  let response,claims;
  try {
    response=await fetchImpl('https://api.line.me/oauth2/v2.1/verify',{
      method:'POST',redirect:'manual',cache:'no-store',
      headers:{'content-type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({
        id_token:match[1],client_id:env.LINE_LOGIN_CHANNEL_ID
      }).toString(),
      signal:AbortSignal.timeout(8000)
    });
    if(!response?.ok || response.redirected || response.status!==200)return '';
    claims=await response.json();
  } catch {return '';}
  if(claims?.iss!=='https://access.line.me' ||
     claims.aud!==env.LINE_LOGIN_CHANNEL_ID ||
     typeof claims.sub!=='string'||!/^U[a-f0-9]{32}$/i.test(claims.sub)||
     !Number.isSafeInteger(claims.exp) ||
     claims.exp<=Math.floor(now.getTime()/1000))return '';
  return claims.sub;
}

/** Strict inactive-by-default handler. No GET, no public mount, no write. */
export async function handleAppNativeScheduleReadHttp(request,env,
  {fetchImpl=fetch, now=new Date()}={}) {
  const path=new URL(request.url).pathname;
  if(path!==PATH)return error(404,'not_found');
  if(env?.APP_NATIVE_READ_ENABLED!=='true')return error(503,'unavailable');
  const origin=allowedOrigin(request,env);
  if(!origin)return error(403,'forbidden_origin');
  if(request.method==='OPTIONS'){
    const res=json(200,{ok:true},origin);
    return new Response(null,{status:204,headers:res.headers});
  }
  if(request.method!=='POST')return error(405,'method_not_allowed',origin);
  if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(
      request.headers.get('content-type')||''))
    return error(415,'json_required',origin);
  if(!(now instanceof Date)||!Number.isFinite(now.getTime())||
     !env?.APP_NATIVE_DB||typeof env.APP_NATIVE_DB.prepare!=='function')
    return error(503,'unavailable',origin);
  let body;
  try {
    const raw=await request.text();
    if(raw.length>256)return error(400,'invalid_input',origin);
    body=JSON.parse(raw);
    if(!body || typeof body!=='object'||Array.isArray(body)||
       Object.keys(body).length!==0)
      return error(400,'invalid_input',origin);
  } catch {return error(400,'invalid_input',origin);}
  const subject=await verifiedLineSubject(request,env,fetchImpl,now);
  if(!subject)return error(401,'unauthorized',origin);
  try {
    const result=await readAppNativeScheduleList({
      db:env.APP_NATIVE_DB,verifiedLineSubject:subject,now
    });
    return json(200,result,origin);
  } catch(e) {
    if(e instanceof AppNativeScheduleReadError) {
      if(e.code==='schedule_read_forbidden')return error(403,'forbidden',origin);
      if(e.code==='schedule_read_unauthenticated')return error(401,'unauthorized',origin);
    }
    return error(503,'unavailable',origin);
  }
}
