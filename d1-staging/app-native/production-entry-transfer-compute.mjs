// Offline production candidate. Shared behavior with stage-entry-transfer-compute.
// No new authority: the existing release readiness and ledger/BFF gates apply
// on both sides of the internal DO dispatch. The namespace holds no business data.
export const TRANSFER_COMPUTE_BINDING='APP_NATIVE_ENTRY_TRANSFER_COMPUTE';
export const TRANSFER_COMPUTE_NAME='entry-transfer-apac-ne-v1';
const PROD='https://zenryoku-smash-app-prd.zensuma.workers.dev';
const P='/d1-app/v1/',health=P+'health';
const routes=new Set(['tournament','document-save','document-read','document-manifest','document-chunk','upload-begin','upload-chunk','upload-verify','upload-seal','upload-status','upload-cancel','export','list'].map(x=>P+'tournament-entry/'+x));
const failure=(status,error)=>Response.json({ok:false,error},{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'}});
const binding=e=>e?.[TRANSFER_COMPUTE_BINDING];
const apiOrigin=req=>req.headers.get('x-zs-request')==='1'&&req.headers.get('origin')===PROD&&(!req.headers.get('sec-fetch-site')||req.headers.get('sec-fetch-site')==='same-origin');
export function createProductionTransfer({target,initialReleaseReady,normal}){
 if(target?.origin!==PROD||!/^[a-f0-9]{40}$/.test(target.revision)||typeof initialReleaseReady!=='function'||typeof normal!=='function')throw Error('ENTRY_COMPUTE_TARGET');
 const valid=e=>initialReleaseReady(e)&&e.APP_NATIVE_BFF_ORIGIN===target.origin&&e.ZS_APP_PRODUCTION_REVISION===target.revision&&e.LINE_LOGIN_CHANNEL_ID===target.login&&e.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED==='true'&&e.APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED==='false';
 function isTransfer(req){const u=new URL(req.url);return u.origin===PROD&&!u.search&&!u.hash&&req.headers.get('upgrade')===null&&(req.method==='POST'&&routes.has(u.pathname)||req.method==='GET'&&u.pathname===health&&!req.body);}
 function objectId(env){const ns=binding(env);if(typeof ns?.idFromName!=='function'||typeof ns?.get!=='function')throw Error('ENTRY_COMPUTE_BINDING');return ns.idFromName(TRANSFER_COMPUTE_NAME);}
 return Object.freeze({
 async dispatch(req,env,ctx){
  // Leave all non-transfer traffic (including LINE webhook and Cron) to the
  // unchanged production handler. Eligible traffic fails closed without DO.
  if(!isTransfer(req))return normal(req,env,ctx);
  if(!valid(env))return failure(503,'production_not_approved');
  if(req.method==='POST'&&!apiOrigin(req))return failure(403,'forbidden_origin');
  let stub;try{stub=binding(env).get(objectId(env),{locationHint:'apac-ne',retry:{maxRetries:0,timeoutMs:14000}});}catch{return failure(503,'unavailable');}
  try{return await stub.fetch(req);}catch{return failure(503,'result_unknown');}
 },
 async compute(req,env,ctx){
  try{
   if(!valid(env)||!isTransfer(req)||ctx.id.toString()!==objectId(env).toString())return failure(403,'forbidden');
   if(req.method==='POST'&&!apiOrigin(req))return failure(403,'forbidden_origin');
   const r=await normal(req,env,ctx);
   if(req.method==='GET'&&new URL(req.url).pathname===health&&r.status===200){const h=new Headers(r.headers);h.set('x-zs-entry-transfer-do','active');return new Response(r.body,{status:r.status,statusText:r.statusText,headers:h});}
   return r;
  }catch{return failure(503,'result_unknown');}
 }
 });
}
