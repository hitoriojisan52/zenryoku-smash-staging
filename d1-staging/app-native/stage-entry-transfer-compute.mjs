// Verification app's internal free SQLite-backed compute only. No business data
// lives in DO storage. The existing stageLedger/business/auth BFF remains the
// sole identity, authorization, quota, operation and D1 transaction authority.
export const TRANSFER_COMPUTE_BINDING='APP_NATIVE_ENTRY_TRANSFER_COMPUTE';
// New stateless instance; the existing namespace, DB and prior instance remain.
// A location hint applies only at first creation and is best effort.
export const TRANSFER_COMPUTE_NAME='entry-transfer-apac-ne-v1';
const STAGE='https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev';
const P='/d1-app/v1/',health=P+'health';
const routes=new Set(['tournament','document-save','document-read','document-manifest','document-chunk','upload-begin','upload-chunk','upload-verify','upload-seal','upload-status','upload-cancel','export','list'].map(x=>P+'tournament-entry/'+x));
const failure=(status,error)=>Response.json({ok:false,error},{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'}});
const binding=e=>e?.[TRANSFER_COMPUTE_BINDING];
const valid=e=>e?.APP_NATIVE_BFF_ORIGIN===STAGE&&e.APP_NATIVE_BFF_ENABLED==='true'&&e.APP_NATIVE_BUSINESS_ENABLED==='false'&&e.ZS_APP_STAGE_AUTH_ONLY==='true'&&e.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED==='true'&&e.APP_NATIVE_BFF_DB&&!e.APP_NATIVE_DB;
export function isStageTransferRequest(req,env){
 const u=new URL(req.url);return !!valid(env)&&u.origin===STAGE&&!u.search&&!u.hash&&req.headers.get('upgrade')===null&&(req.method==='POST'&&routes.has(u.pathname)||req.method==='GET'&&u.pathname===health&&!!binding(env)&&!req.body);
}
// The existing BFF requires these same non-secret API origin headers for all
// tournament POSTs. Reject malformed traffic before it consumes DO quota.
const apiOrigin=req=>req.headers.get('x-zs-request')==='1'&&req.headers.get('origin')===STAGE&&(!req.headers.get('sec-fetch-site')||req.headers.get('sec-fetch-site')==='same-origin');
function objectId(env){const ns=binding(env);if(typeof ns?.idFromName!=='function'||typeof ns?.get!=='function')throw Error('ENTRY_COMPUTE_BINDING');return ns.idFromName(TRANSFER_COMPUTE_NAME);}
export async function dispatchStageTransfer(req,env,ctx,normal){
 if(!isStageTransferRequest(req,env))return normal(req,env,ctx);
 if(req.method==='POST'&&!apiOrigin(req))return failure(403,'forbidden_origin');
 let stub;try{stub=binding(env).get(objectId(env),{locationHint:'apac-ne',retry:{maxRetries:0,timeoutMs:14000}});}catch{return failure(503,'unavailable');}
 // Never retry, reissue, fall back to the old Worker, or replace the original
 // request stream, cookies, CSRF, origin or role checks after dispatch.
 try{
  // Verification-only timing for an already successful private PDF. No
  // identities, document properties, persistent logging or extra DB reads.
  const measure=req.method==='POST'&&req.headers.get('accept')==='application/vnd.zs.entry-pdf'&&[P+'tournament-entry/list',P+'tournament-entry/document-read'].includes(new URL(req.url).pathname),start=measure?performance.now():0;
  const result=await stub.fetch(req);
  if(measure&&result.status===200&&result.headers.get('content-type')==='application/vnd.zs.entry-pdf'){
   const elapsed=performance.now()-start;
   if(Number.isFinite(elapsed)&&elapsed>=0&&elapsed<=15000){const h=new Headers(result.headers);h.set('server-timing','zsapp;dur='+elapsed.toFixed(1));return new Response(result.body,{status:result.status,statusText:result.statusText,headers:h});}
  }
  return result;
 }catch{return failure(503,'result_unknown');}
}
export async function handleStageTransferCompute(req,env,ctx,normal){
 try{if(!isStageTransferRequest(req,env)||ctx.id.toString()!==objectId(env).toString())return failure(403,'forbidden');
 if(req.method==='POST'&&!apiOrigin(req))return failure(403,'forbidden_origin');
 const r=await normal(req,env,ctx);
 if(req.method==='GET'&&new URL(req.url).pathname===health&&r.status===200){const h=new Headers(r.headers);h.set('x-zs-entry-transfer-do','active');return new Response(r.body,{status:r.status,statusText:r.statusText,headers:h});}
 return r;
 }catch{return failure(503,'result_unknown');}
}
