'use strict';
// Use official remote session + a *local-only* Worker relay instead of Node's
// /cdn-cgi/local/platform-proxy Fetcher. Do not modify the local origin security
// allowlist. The remote application receives the original URL and headers.
const fs=require('node:fs'),crypto=require('node:crypto'),p=Object.freeze({ORIGIN:'https://t01-capacity-isolated.invalid',ACCOUNT:'5817f07a73dbb56011012074ce1b11c5',NAME:'zenryoku-smash-t01-transfer-isolated'});
const fail=x=>{throw Error('T01_RELAY_'+x)};
const ROUTES=Object.freeze({'auth/liff/challenge':'POST','auth/liff/exchange':'POST','auth/session':'GET',...Object.fromEntries(['tournament','upload-begin','upload-chunk','upload-verify','upload-seal','document-manifest','document-chunk'].map(x=>['tournament-entry/'+x,'POST']))});
const LOCAL_HEADER='x-zs-t01-local-relay';
const CANARY_ROUTES=Object.freeze({...ROUTES,'__t01_version_canary':'GET'});
// Explicit isolated DO profile only. Prior relay defaults cannot gain routes.
const DO_ROUTES=Object.freeze({...ROUTES,'t01-compute/readiness':'GET',...Object.fromEntries(['document-save','upload-status','list','application','export'].map(x=>['tournament-entry/'+x,'POST']))});
const validVersion=x=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x??'');
const PROBE_ROUTES=Object.freeze({'__t01_guard_diagnostic_v1':'POST'});
const scriptFor=(routes,probeOnly,versionPin)=>`const origin=${JSON.stringify(p.ORIGIN)},routes=${JSON.stringify(routes)},local=${JSON.stringify(LOCAL_HEADER)},override=${JSON.stringify(versionPin?p.NAME+'="'+versionPin+'"':null)};
export default {async fetch(req,env){
 const u=new URL(req.url),prefix=${JSON.stringify(probeOnly?'/':'/d1-app/v1/')},route=u.pathname.slice(prefix.length),h=new Headers(req.headers);
 if(u.origin!==origin||u.search||u.hash||u.pathname!==prefix+route||!Object.hasOwn(routes,route)||routes[route]!==req.method||h.get('origin')!==origin||h.get('sec-fetch-site')!=='same-origin'||h.get('x-zs-request')!=='1'||!/^Bearer [a-f0-9]{64}$/.test(h.get('authorization')??'')||!/^[a-f0-9]{16}$/.test(h.get('x-zs-t01-trace')??'')||h.get(local)!==env.LOCAL_GATE||h.has('cloudflare-workers-version-overrides'))return new Response('relay_refused',{status:403});
 h.delete(local);if(override)h.set('cloudflare-workers-version-overrides',override);
 return env.T01_TARGET.fetch(new Request(req,{headers:h,redirect:'manual'}));
}};`;
const SCRIPT=scriptFor(ROUTES,false);
const expectedConfig={name:'zs-t01-local-proxy',account_id:p.ACCOUNT,compatibility_date:'2026-11-24',workers_dev:false,preview_urls:false,services:[{binding:'T01_TARGET',service:p.NAME,remote:true}]};
const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
function localOptions(secret,service,probeOnly=false,versionPin,doProfile=false){
 if(doProfile&&(!validVersion(versionPin)||probeOnly))fail('DO_PROFILE');
 if(versionPin!==undefined&&(!validVersion(versionPin)||probeOnly))fail('VERSION_PIN');
 if(!/^[a-f0-9]{64}$/.test(secret))fail('LOCAL_GATE');
 return {host:'127.0.0.1',port:0,name:'zs-t01-local-relay',modules:true,script:probeOnly?scriptFor(PROBE_ROUTES,true):versionPin?scriptFor(doProfile?DO_ROUTES:CANARY_ROUTES,false,versionPin):SCRIPT,compatibilityDate:'2026-11-24',bindings:{LOCAL_GATE:secret},serviceBindings:{T01_TARGET:service}};
}
function relayFetcher(mf,secret,probeOnly=false,versionPin,doProfile=false){
 if(doProfile&&(!validVersion(versionPin)||probeOnly))fail('DO_PROFILE');
 const routes=probeOnly?PROBE_ROUTES:versionPin?(doProfile?DO_ROUTES:CANARY_ROUTES):ROUTES,prefix=probeOnly?'/':'/d1-app/v1/';
 return async(url,opts)=>{
  const u=new URL(url),route=u.pathname.slice(prefix.length),h=new Headers(opts?.headers);
  if(u.origin!==p.ORIGIN||u.search||u.hash||u.pathname!==prefix+route||!Object.hasOwn(routes,route)||routes[route]!==opts?.method||opts?.redirect!=='manual'||h.has(LOCAL_HEADER)||h.has('cloudflare-workers-version-overrides')||h.get('origin')!==p.ORIGIN||h.get('sec-fetch-site')!=='same-origin'||h.get('x-zs-request')!=='1'||!/^Bearer [a-f0-9]{64}$/.test(h.get('authorization')??'')||!/^[a-f0-9]{16}$/.test(h.get('x-zs-t01-trace')??''))fail('REQUEST_SCOPE');
  h.set(LOCAL_HEADER,secret);return mf.dispatchFetch(url,{...opts,headers:h});
 };
}
async function makeProxy(opts,{wrangler,miniflare,token,probeOnly=false,versionPin,doProfile=false}){
 if(!validVersion(versionPin)||probeOnly||typeof doProfile!=='boolean')fail('VERSION_PIN');
 if(!/^\S{20,500}$/.test(token??'')||opts?.persist!==false||opts?.remoteBindings!==true||typeof opts.configPath!=='string'||stable(JSON.parse(fs.readFileSync(opts.configPath,'utf8')))!==stable(expectedConfig)||typeof wrangler?.maybeStartOrUpdateRemoteProxySession!=='function'||typeof miniflare?.Miniflare!=='function'||typeof miniflare?.convertV4MiniflareOptions!=='function')fail('CONFIG');
 let session,mf;
 try{
  const info=await wrangler.maybeStartOrUpdateRemoteProxySession({path:opts.configPath},null,{accountId:p.ACCOUNT,apiToken:{apiToken:token}});
  session=info?.session;
  if(!(session?.remoteProxyConnectionString instanceof URL)||!['http:','https:'].includes(session.remoteProxyConnectionString.protocol)||typeof session.dispose!=='function'||Object.keys(info?.remoteBindings??{}).join()!=='T01_TARGET'||info.remoteBindings.T01_TARGET?.type!=='service'||info.remoteBindings.T01_TARGET.service!==p.NAME||info.remoteBindings.T01_TARGET.remote!==true)fail('SESSION');
  const secret=crypto.randomBytes(32).toString('hex');
  mf=new miniflare.Miniflare(miniflare.convertV4MiniflareOptions(localOptions(secret,{name:p.NAME,remoteProxyConnectionString:session.remoteProxyConnectionString},probeOnly,versionPin,doProfile)));
  await mf.ready;
  return {env:{T01_TARGET:{fetch:relayFetcher(mf,secret,probeOnly,versionPin,doProfile)}},dispose:async()=>{try{await mf.dispose();}finally{await session.dispose();}}};
 }catch(e){try{if(mf)await mf.dispose();}finally{if(session)await session.dispose();}throw e;}
}
module.exports={SCRIPT,ROUTES,DO_ROUTES,localOptions,relayFetcher,makeProxy,expectedConfig};
