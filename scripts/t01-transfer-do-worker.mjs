// Isolated fictional transfer verification only. Not imported by ordinary app generation.
// The compute object holds no storage, identity or queue; the existing D1 BFF
// is the only authorization and transactional authority. Never retry or fall back
// after an unknown result.
import {DurableObject} from 'cloudflare:workers';
import {isolatedFetch,ORIGIN} from './t01-transfer-isolated-worker.mjs';

const BINDING='T01_COMPUTE', KEY='fictional-t01-compute-v1';
const keys=Object.freeze(['T01_DB','T01_GATE','T01_AUTH','T01_AUDIT','T01_FIXTURE','T01_EXPIRES','T01_REVISION']);
const posts=new Set(['auth/liff/challenge','auth/liff/exchange',...['tournament','document-save','document-manifest','document-chunk','upload-begin','upload-chunk','upload-verify','upload-seal','upload-status','list','application','export'].map(x=>'tournament-entry/'+x)]);
const prefix='/d1-app/v1/', readiness='t01-compute/readiness';
const safeError=(status,code)=>Response.json({ok:false,error:code},{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'}});
const eq=(a,b)=>{if(typeof a!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;};
const isHex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function permitted(req,env){
 const u=new URL(req.url),route=u.pathname.slice(prefix.length),now=Date.now();
 return Object.keys(env).length===keys.length+1&&keys.every(k=>Object.hasOwn(env,k))&&Object.hasOwn(env,BINDING)&&isHex(env.T01_GATE)&&
  /^\d{13}$/.test(env.T01_EXPIRES)&&Number(env.T01_EXPIRES)>now&&Number(env.T01_EXPIRES)<=now+900000&&
  u.origin===ORIGIN&&!u.search&&!u.hash&&u.pathname===prefix+route&&req.headers.get('upgrade')===null&&
  (req.method==='POST'&&posts.has(route)||req.method==='GET'&&['auth/session',readiness].includes(route)&&!req.body)&&
  eq(req.headers.get('authorization'),'Bearer '+env.T01_GATE)&&/^[a-f0-9]{16}$/.test(req.headers.get('x-zs-t01-trace')??'');
}
async function dispatchT01Compute(req,env){
 try{
  if(!permitted(req,env))return safeError(403,'isolated_refused');
  const ns=env[BINDING];if(typeof ns?.idFromName!=='function'||typeof ns?.get!=='function')return safeError(503,'unavailable');
  const objectId=ns.idFromName(KEY),stub=ns.get(objectId,{retry:{maxRetries:0,timeoutMs:14000}});
  // One call and no fallback; the original stream/cookies/CSRF reach the existing BFF.
  const res=await stub.fetch(req);
  if(new URL(req.url).pathname===prefix+readiness){
   if(res.status!==200||res.headers.get('x-zs-t01-compute-id')!==objectId.toString()||res.headers.get('x-zs-t01-trace')!==req.headers.get('x-zs-t01-trace'))return safeError(503,'unavailable');
  }
  return res;
 }catch{return safeError(503,'result_unknown');}
}
export class T01TransferCompute extends DurableObject {
 async fetch(req){
  try{
   if(!permitted(req,this.env)||this.ctx.id.toString()!==this.env[BINDING].idFromName(KEY).toString())return safeError(403,'isolated_refused');
   if(new URL(req.url).pathname===prefix+readiness){
    // Prove the exact internal object before any application mutation. No D1 or DO storage access.
    const objectId=this.ctx.id.toString();
    if(!/^[a-f0-9]{64}$/.test(objectId))return safeError(503,'unavailable');
    return new Response(null,{status:200,headers:{'cache-control':'no-store','x-zs-t01-compute-id':objectId,'x-zs-t01-trace':req.headers.get('x-zs-t01-trace')}});
   }
   // Exact binding set validated at both boundaries; no arbitrary env propagation.
   const fixed=Object.fromEntries(keys.map(k=>[k,this.env[k]]));
   return await isolatedFetch(req,fixed);
  }catch{return safeError(503,'result_unknown');}
 }
}
export default {fetch:dispatchT01Compute};
