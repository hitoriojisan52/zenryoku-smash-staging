/**
 * Dedicated *synthetic-only* native D1 integration Worker.
 * Never import this module from the current 47-route GAS_ONLY Worker.
 * No actual LINE tokens, member IDs, amounts or migration from Sheets.
 * The approved Cloudflare resources have fixed, unique names.
 *
 * Public fetch is deny-by-default. Protected /__zs-native/* probe endpoints
 * exist solely to verify a new, isolated Worker-to-D1 native integration.
 * There is NO scheduled() handler: no Cron Trigger may be registered.
 */
import {readAppNativeScheduleList} from '../app-native/schedule-read.mjs';
import {addAppNativeSchedule,lookupAppNativeScheduleAdd} from '../app-native/schedule-add.mjs';
import {confirmAppNativeSchedule,lookupAppNativeScheduleConfirm} from '../app-native/schedule-confirm.mjs';

export const SYNTHETIC_SUBJECT='U'+'f'.repeat(32);
const MEMBER='M-SYN-APPNATIVE-001';
const GUARD='ZS-APPNATIVE-SYNTHETIC-ONLY-20261124';
const PREFIX='/__zs-native/';
const noStore={'cache-control':'no-store','x-content-type-options':'nosniff',
 'referrer-policy':'no-referrer','content-security-policy':"default-src 'none'"};
const reply=(status,body)=>new Response(JSON.stringify(body),{
 status,headers:{...noStore,'content-type':'application/json; charset=utf-8'}});
const err=(status,code)=>reply(status,{ok:false,error:code});
const formatDay=(now)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',
 year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
const inputId=id=>typeof id==='string'&&/^PR-SYN-[A-Za-z0-9_-]{5,80}$/.test(id);
const secretSyntax=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{43,128}$/.test(s);
async function auth(req,secret){
 const header=req.headers.get('authorization')||'';
 const match=/^Bearer ([A-Za-z0-9_-]{43,128})$/.exec(header);
 if(!match||!secretSyntax(secret))return false;
 const te=new TextEncoder();
 const [a,b]=await Promise.all([crypto.subtle.digest('SHA-256',te.encode(match[1])),
  crypto.subtle.digest('SHA-256',te.encode(secret))]);
 const x=new Uint8Array(a),y=new Uint8Array(b);
 let mismatch=0;for(let i=0;i<x.length;i++)mismatch|=x[i]^y[i];
 return mismatch===0;
}
async function guardedDb(env){
 if(env?.ZS_APP_NATIVE_SYNTHETIC_ONLY!=='true'||
    !env.APP_NATIVE_DB||typeof env.APP_NATIVE_DB.prepare!=='function'||
    typeof env.APP_NATIVE_DB.batch!=='function')throw Error('disabled');
 const row=await env.APP_NATIVE_DB.prepare(
  'SELECT marker FROM zs_app_native_integration_guard WHERE marker=?'
 ).bind(GUARD).first();
 if(row?.marker!==GUARD)throw Error('no_synthetic_guard');
 return env.APP_NATIVE_DB;
}
async function parse(req,limit=1024){
 if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(
   req.headers.get('content-type')||''))throw Error('json_required');
 const raw=await req.text();
 if(raw.length>limit)throw Error('oversized');
 const body=JSON.parse(raw);
 if(!body||typeof body!=='object'||Array.isArray(body))throw Error('invalid_body');
 return body;
}
function exact(body,names){
 return Object.keys(body).length===names.length &&
   names.every(k=>Object.hasOwn(body,k));
}
const SETUP_STATE_SQL="SELECT state FROM app_setup_state WHERE singleton_key='app'";
async function setupSynthetic(db,now){
 const state=await db.prepare(SETUP_STATE_SQL).first();
 if(state?.state==='ready')return {ok:true,already:true};
 if(state)throw Error('partial_setup_unknown');
 const today=formatDay(now),stamp=now.toISOString();
 // The Phase39 guards enforce an empty new database and atomic audit on each
 // step. A lost response stops here; it never auto-replays the setup.
 const a=await db.batch([
  db.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES(?, '架空テスト管理者', ?,1,1,'')")
    .bind(MEMBER,SYNTHETIC_SUBJECT),
  db.prepare("INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready',?,1,?,?)")
    .bind(MEMBER,'OP-SYN-setup-admin-0001',stamp),
  db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'setup.admin',?,?, 'app',?)")
    .bind('OP-SYN-setup-admin-0001',MEMBER,stamp,'{"syntheticOnly":true}')
 ]);
 if(!Array.isArray(a)||a.length!==3||a.some(x=>!x?.success||x.meta?.changes!==1))
  throw Error('setup_admin_unknown');
 const b=await db.batch([
  db.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES('SYN-OPENING-APPNATIVE',?,'架空初期残高',0,0,1000,'opening','confirmed',1,?)")
    .bind(today,MEMBER),
  db.prepare("UPDATE app_setup_state SET state='ready',opening_row_id='SYN-OPENING-APPNATIVE',generation=generation+1,operation_id=?,updated_at=? WHERE singleton_key='app' AND state='admin_ready' AND generation=1 AND bootstrap_admin_member_id=?")
    .bind('OP-SYN-setup-opening-0001',stamp,MEMBER),
  db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'setup.opening',?,?, 'SYN-OPENING-APPNATIVE',?)")
    .bind('OP-SYN-setup-opening-0001',MEMBER,stamp,'{"syntheticOnly":true}')
 ]);
 if(!Array.isArray(b)||b.length!==3||b.some(x=>!x?.success||x.meta?.changes!==1))
  throw Error('setup_opening_unknown');
 return {ok:true,synthetic:true,openingYen:1000};
}
/** Exported for isolated tests; never exposed via another Worker. */
export async function handleSyntheticNativeRequest(request,env,{now=new Date()}={}){
 let url;try{url=new URL(request.url);}catch{return err(400,'invalid_request');}
 if(url.protocol!=='https:'||!url.hostname.endsWith('.workers.dev')||
    !url.pathname.startsWith(PREFIX)||url.search||url.hash||
    !Number.isFinite(now.getTime()))return err(404,'not_found');
 if(url.pathname===PREFIX+'health'&&request.method==='GET')
  return reply(200,{ok:true,service:'synthetic-only',realLine:false,
   dataSource:'isolated-app-native-d1',deployed:true});
 if(!['GET','POST'].includes(request.method))return err(405,'method_not_allowed');
 // No browser-origin writes; no CORS headers. Only a server-held probe token.
 if(request.headers.has('origin')||
    ['cross-site','same-site'].includes(request.headers.get('sec-fetch-site')))
  return err(403,'not_allowed');
 if(!await auth(request,env?.ZS_APP_NATIVE_PROBE_TOKEN))
  return err(401,'unauthorized');
 let db;try{db=await guardedDb(env);}catch{return err(503,'unavailable');}
 try{
  if(url.pathname===PREFIX+'setup'&&request.method==='POST'){
   const body=await parse(request);
   if(!exact(body,[]))return err(400,'invalid_input');
   return reply(200,await setupSynthetic(db,now));
  }
  if(url.pathname===PREFIX+'list'&&request.method==='GET')
   return reply(200,await readAppNativeScheduleList({
     db,verifiedLineSubject:SYNTHETIC_SUBJECT,now}));
  if(url.pathname===PREFIX+'add'&&request.method==='POST'){
   const body=await parse(request);
   if(!inputId(body.practiceId)||body.place!=='架空体育館')
    return err(400,'synthetic_only');
   return reply(200,await addAppNativeSchedule({db,
    verifiedLineSubject:SYNTHETIC_SUBJECT,body,
    auditHmacKey:env.ZS_APP_NATIVE_AUDIT_HMAC_KEY,now}));
  }
  if(url.pathname===PREFIX+'confirm'&&request.method==='POST'){
   const body=await parse(request);
   if(!inputId(body.practiceId))return err(400,'synthetic_only');
   return reply(200,await confirmAppNativeSchedule({db,
    verifiedLineSubject:SYNTHETIC_SUBJECT,body,
    auditHmacKey:env.ZS_APP_NATIVE_AUDIT_HMAC_KEY,now}));
  }
  if((url.pathname===PREFIX+'lookup-add'||
     url.pathname===PREFIX+'lookup-confirm')&&request.method==='POST'){
   const body=await parse(request);
   if(!inputId(body.practiceId))return err(400,'synthetic_only');
   const result=url.pathname.endsWith('lookup-add')
    ? await lookupAppNativeScheduleAdd({db,verifiedLineSubject:SYNTHETIC_SUBJECT,body})
    : await lookupAppNativeScheduleConfirm({db,verifiedLineSubject:SYNTHETIC_SUBJECT,body});
   return reply(200,result);
  }
  return err(404,'not_found');
 }catch(e){
  // Do not leak D1 errors, keys or actor identities. Unknown writes are never
  // replayed automatically. Recovery uses dedicated read-only lookup routes.
  const code=e?.code;
  if(code==='invalid_input')return err(400,'invalid_input');
  if(code==='forbidden'||code==='schedule_read_forbidden')return err(403,'forbidden');
  if(code==='conflict')return err(409,'conflict');
  if(code==='result_unknown'||/unknown/.test(e?.message||''))
   return err(503,'result_unknown');
  return err(503,'unavailable');
 }
}
export default {fetch:handleSyntheticNativeRequest};
