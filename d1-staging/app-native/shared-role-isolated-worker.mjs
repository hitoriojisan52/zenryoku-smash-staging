// Private isolated validation handler. Never mount in a normal app, stage,
// or production worker. No real LINE configuration or outbound fetch.
import {handleAppNativeBff} from './auth-bff.mjs';
export const origin='https://shared-role-isolated.invalid',scope='zs-shared-isolated-v1',marker='ZS_SHARED_ROLE_ISOLATED_20261206';
const channel='0000000000',prefix='/d1-app/v1/';
const routes=new Set(['auth/liff/challenge','auth/liff/exchange','auth/session','auth/logout','shared-role/status','shared-role/setup','shared-role/begin','shared-role/confirm','shared-role/pin-status','shared-role/pin-change'].map(x=>prefix+x));
const keys=['ISOLATED_DB','ISOLATED_REVISION','ISOLATED_GATE_KEY','ISOLATED_AUTH_KEY','ISOLATED_AUDIT_KEY','SHARED_ROLE_SERVICE_KEY','SHARED_CREDENTIAL_SCOPE','SHARED_CREDENTIAL_PEPPER','SHARED_CREDENTIAL_OBJECT'];
const secretKeys=['ISOLATED_GATE_KEY','ISOLATED_AUTH_KEY','ISOLATED_AUDIT_KEY','SHARED_ROLE_SERVICE_KEY','SHARED_CREDENTIAL_PEPPER'];
const ids={owner:'U'+'a'.repeat(32),member:'U'+'b'.repeat(32)};
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const closed=status=>new Response(null,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
function equal(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0}
function config(env,revision){
 if(!env||Object.keys(env).sort().join(',')!==keys.slice().sort().join(',')||env.ISOLATED_REVISION!==revision||env.SHARED_CREDENTIAL_SCOPE!==scope||secretKeys.some(k=>!hex(env[k]))||new Set(secretKeys.map(k=>env[k])).size!==secretKeys.length||typeof env.ISOLATED_DB?.prepare!=='function'||typeof env.ISOLATED_DB?.batch!=='function'||typeof env.SHARED_CREDENTIAL_OBJECT?.idFromName!=='function'||typeof env.SHARED_CREDENTIAL_OBJECT?.get!=='function')return null;
 // Build a fresh allowlisted BFF environment. Never forward the original env,
 // messaging tokens, production bindings, receipt providers, cron or secrets.
 return {APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BFF_DB:env.ISOLATED_DB,APP_NATIVE_BFF_ORIGIN:origin,LINE_LOGIN_CHANNEL_ID:channel,APP_NATIVE_LINE_CHANNEL_SECRET:'isolated-no-provider-secret',APP_NATIVE_AUTH_KEY_HEX:env.ISOLATED_AUTH_KEY,APP_NATIVE_AUDIT_HMAC_KEY:env.ISOLATED_AUDIT_KEY,APP_NATIVE_MEMBER_ENABLED:'true',APP_NATIVE_LIFF_ENABLED:'true',APP_NATIVE_LIFF_ID:channel+'-Isolated',APP_NATIVE_BUSINESS_ENABLED:'true',ZS_APP_STAGE_SCHEDULE_UI:'true',APP_NATIVE_SHARED_ROLE_ENABLED:'true',SHARED_CREDENTIAL_SCOPE:scope,SHARED_ROLE_SERVICE_KEY:env.SHARED_ROLE_SERVICE_KEY,SHARED_CREDENTIAL_OBJECT:env.SHARED_CREDENTIAL_OBJECT};
}
// Fixed in-memory responses for exactly the three LIFF proof endpoints.
// No network fallback. These tokens are meaningless outside this harness;
// callers must separately authenticate to the private outer gate.
export async function isolatedProvider(url,opts={}){
 const u=new URL(url),reject=()=>new Response(null,{status:401});
 if(u.origin!=='https://api.line.me'||u.username||u.password||u.hash||opts.redirect!=='manual')return reject();
 const access=x=>/^iso-(owner|member)-[a-f0-9]{32}$/.exec(x||'')?.[1];
 const id=x=>/^iso\.(owner|member)\.[a-f0-9]{32}$/.exec(x||'')?.[1];
 const now=Math.floor(Date.now()/1000);
 if(u.pathname==='/oauth2/v2.1/verify'&&opts.method==='POST'&&!u.search){
  const b=opts.body;if(!(b instanceof URLSearchParams)||[...b.keys()].sort().join(',')!=='client_id,id_token'||b.get('client_id')!==channel)return reject();
  const role=id(b.get('id_token'));return role?Response.json({iss:'https://access.line.me',aud:channel,sub:ids[role],iat:now,exp:now+300}):reject();
 }
 if(u.pathname==='/oauth2/v2.1/verify'&&opts.method==='GET'&&[...u.searchParams.keys()].join(',')==='access_token'){
  return access(u.searchParams.get('access_token'))?Response.json({client_id:channel,expires_in:300,scope:'profile'}):reject();
 }
 if(u.pathname==='/v2/profile'&&opts.method==='GET'&&!u.search){
  const role=access(new Headers(opts.headers).get('authorization')?.replace(/^Bearer /,''));return role?Response.json({userId:ids[role]}):reject();
 }
 return reject();
}
const noOutbound=async()=>{throw Error('ISOLATED_OUTBOUND_FORBIDDEN')};
export function createIsolatedHandler(revision){
 if(typeof revision!=='string'||!/^[a-f0-9]{40}$/.test(revision))throw Error('ISOLATED_REVISION');
 return Object.freeze({async fetch(req,env){
  try{
   const u=new URL(req.url);
   if(u.origin!==origin||u.search||u.hash||!routes.has(u.pathname)||!['GET','POST'].includes(req.method))return closed(404);
   const c=config(env,revision);
   if(!c||!equal(req.headers.get('authorization'),'Bearer '+env.ISOLATED_GATE_KEY))return closed(404);
   const db=env.ISOLATED_DB;
   const proof=await db.prepare("SELECT marker,revision FROM zs_shared_role_isolated_guard WHERE marker=? AND revision=? AND NOT EXISTS(SELECT 1 FROM sqlite_master WHERE name IN ('zs_app_business_stage_guard','zs_app_production_guard','zs_app_native_integration_guard')) AND (SELECT COUNT(*) FROM members)=2 AND EXISTS(SELECT 1 FROM members WHERE member_id='M-iso-owner' AND line_user_id=?) AND EXISTS(SELECT 1 FROM members WHERE member_id='M-iso-member' AND line_user_id=?)").bind(marker,revision,ids.owner,ids.member).first();
   if(proof?.marker!==marker||proof?.revision!==revision)return closed(503);
   const headers=new Headers(req.headers);headers.delete('authorization');
   // Foreground access tracking and all external feature switches are off.
   headers.delete('x-zs-foreground');
   return await handleAppNativeBff(new Request(req,{headers}),c,{fetchImpl:isolatedProvider,receiptFetchImpl:noOutbound});
  }catch{return closed(503)}
 },scheduled(){}}); 
}
