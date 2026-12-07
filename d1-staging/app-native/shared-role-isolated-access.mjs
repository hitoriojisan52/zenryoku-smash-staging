// Access-only adapter for the isolated fictional fixture. No public business routes,
// no real LINE, no provider credentials, no separate authentication implementation.
import {createIsolatedHandler,origin as internalOrigin} from './shared-role-isolated-worker.mjs';
const host=/^https:\/\/zenryoku-smash-shared-role-isolated\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.workers\.dev$/;
const hex64=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const allowed=['authorization','cookie','x-csrf-token','content-type','x-zs-request','sec-fetch-site'];
const closed=()=>new Response(null,{status:404,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
export function createAccessHandler(revision,{origin,audience}={}){
 if(!host.test(origin||'')||!hex64(audience))throw Error('ISOLATED_ACCESS_CONFIG');
 const inner=createIsolatedHandler(revision);
 return Object.freeze({async fetch(req,env,ctx){
  try{
   const u=new URL(req.url);
   // The runtime-provided Access context is not a client header. Pin audience
   // and exact isolated HTTPS origin; do not accept a service binding bypass.
   if(ctx?.access?.aud!==audience||u.origin!==origin||u.search||u.hash||!['POST','GET'].includes(req.method)||req.headers.get('origin')!==origin)return closed();
   const headers=new Headers();
   for(const name of allowed){const v=req.headers.get(name);if(v!==null)headers.set(name,v);}
   headers.set('origin',internalOrigin);
   const r=await inner.fetch(new Request(internalOrigin+u.pathname,{method:req.method,headers,...(req.method==='POST'?{body:req.body,duplex:'half'}:{})}),env);
   // Distinguish the actual fixture response (including intentional 403/404)
   // from an Access-edge denial or redirect. Never forward Access credentials.
   const responseHeaders=new Headers(r.headers);
   responseHeaders.set('x-zs-isolated-access',revision);
   return new Response(r.body,{status:r.status,headers:responseHeaders});
  }catch{return closed();}
 },scheduled(){}});
}

// GEN9: independent short-lived HTTPS adapter; never falls back to Access or
// a normal application. The absolute window is version-bound at first upload;
// absent, malformed, early or expired configuration is closed before D1/DO.
export function createLimitedHttpsHandler(revision,{origin}={}){
 if(!host.test(origin||''))throw Error('ISOLATED_HTTPS_CONFIG');
 const inner=createIsolatedHandler(revision);
 return Object.freeze({async fetch(req,env){
  try{
   const u=new URL(req.url),window=env?.ISOLATED_HTTPS_WINDOW;
   if(typeof window!=='string'||!/^\d{13}:\d{13}$/.test(window))return closed();
   const [start,end]=window.split(':').map(Number),now=Date.now();
   if(end-start!==120000||now<start||now>=end||u.origin!==origin||u.search||u.hash||!['POST','GET'].includes(req.method)||req.headers.get('origin')!==origin)return closed();
   // Inner handler checks exact environment, route and constant-time gate
   // before its first D1 read. Only the one additional binding is stripped.
   const {ISOLATED_HTTPS_WINDOW,...fixtureEnv}=env;
   const headers=new Headers();
   for(const name of allowed){const v=req.headers.get(name);if(v!==null)headers.set(name,v);}
   headers.set('origin',internalOrigin);
   const r=await inner.fetch(new Request(internalOrigin+u.pathname,{method:req.method,headers,...(req.method==='POST'?{body:req.body,duplex:'half'}:{})}),fixtureEnv);
   const responseHeaders=new Headers(r.headers);
   responseHeaders.set('x-zs-isolated-https',revision);
   return new Response(r.body,{status:r.status,headers:responseHeaders});
  }catch{return closed();}
 },scheduled(){}});
}
