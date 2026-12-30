'use strict';
// Use official remote session + a *local-only* Worker relay instead of Node's
// /cdn-cgi/local/platform-proxy Fetcher. Do not modify the local origin security
// allowlist. The remote application receives the original URL and headers.
const fs=require('node:fs'),crypto=require('node:crypto'),p=require('./t01-provider-execution.cjs');
const fail=x=>{throw Error('T01_RELAY_'+x)};
const ROUTES=Object.freeze({'auth/liff/challenge':'POST','auth/liff/exchange':'POST','auth/session':'GET',...Object.fromEntries(['tournament','document-save','document-read','list','application','export'].map(x=>['tournament-entry/'+x,'POST']))});
const LOCAL_HEADER='x-zs-t01-local-relay';
const SCRIPT=`const origin=${JSON.stringify(p.ORIGIN)},routes=${JSON.stringify(ROUTES)},local=${JSON.stringify(LOCAL_HEADER)};
export default {async fetch(req,env){
 const u=new URL(req.url),route=u.pathname.slice('/d1-app/v1/'.length),h=new Headers(req.headers);
 if(u.origin!==origin||u.search||u.hash||u.pathname!=='/d1-app/v1/'+route||!Object.hasOwn(routes,route)||routes[route]!==req.method||h.get('origin')!==origin||h.get('sec-fetch-site')!=='same-origin'||h.get('x-zs-request')!=='1'||!/^Bearer [a-f0-9]{64}$/.test(h.get('authorization')??'')||!/^[a-f0-9]{16}$/.test(h.get('x-zs-t01-trace')??'')||h.get(local)!==env.LOCAL_GATE)return new Response('relay_refused',{status:403});
 h.delete(local);
 return env.T01_TARGET.fetch(new Request(req,{headers:h,redirect:'manual'}));
}};`;
const expectedConfig={name:'zs-t01-local-proxy',account_id:p.ACCOUNT,compatibility_date:'2026-11-24',workers_dev:false,preview_urls:false,services:[{binding:'T01_TARGET',service:p.NAME,remote:true}]};
const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
function localOptions(secret,service){
 if(!/^[a-f0-9]{64}$/.test(secret))fail('LOCAL_GATE');
 return {host:'127.0.0.1',port:0,name:'zs-t01-local-relay',modules:true,script:SCRIPT,compatibilityDate:'2026-11-24',bindings:{LOCAL_GATE:secret},serviceBindings:{T01_TARGET:service}};
}
function relayFetcher(mf,secret){
 return async(url,opts)=>{
  const u=new URL(url),route=u.pathname.slice('/d1-app/v1/'.length),h=new Headers(opts?.headers);
  if(u.origin!==p.ORIGIN||u.search||u.hash||u.pathname!=='/d1-app/v1/'+route||!Object.hasOwn(ROUTES,route)||ROUTES[route]!==opts?.method||opts?.redirect!=='manual'||h.has(LOCAL_HEADER)||h.get('origin')!==p.ORIGIN||h.get('sec-fetch-site')!=='same-origin'||h.get('x-zs-request')!=='1'||!/^Bearer [a-f0-9]{64}$/.test(h.get('authorization')??'')||!/^[a-f0-9]{16}$/.test(h.get('x-zs-t01-trace')??''))fail('REQUEST_SCOPE');
  h.set(LOCAL_HEADER,secret);return mf.dispatchFetch(url,{...opts,headers:h});
 };
}
async function makeProxy(opts,{wrangler,miniflare,token}){
 if(!/^\S{20,500}$/.test(token??'')||opts?.persist!==false||opts?.remoteBindings!==true||typeof opts.configPath!=='string'||stable(JSON.parse(fs.readFileSync(opts.configPath,'utf8')))!==stable(expectedConfig)||typeof wrangler?.maybeStartOrUpdateRemoteProxySession!=='function'||typeof miniflare?.Miniflare!=='function'||typeof miniflare?.convertV4MiniflareOptions!=='function')fail('CONFIG');
 let session,mf;
 try{
  const info=await wrangler.maybeStartOrUpdateRemoteProxySession({path:opts.configPath},null,{accountId:p.ACCOUNT,apiToken:{apiToken:token}});
  session=info?.session;
  if(!(session?.remoteProxyConnectionString instanceof URL)||!['http:','https:'].includes(session.remoteProxyConnectionString.protocol)||typeof session.dispose!=='function'||Object.keys(info?.remoteBindings??{}).join()!=='T01_TARGET'||info.remoteBindings.T01_TARGET?.type!=='service'||info.remoteBindings.T01_TARGET.service!==p.NAME||info.remoteBindings.T01_TARGET.remote!==true)fail('SESSION');
  const secret=crypto.randomBytes(32).toString('hex');
  mf=new miniflare.Miniflare(miniflare.convertV4MiniflareOptions(localOptions(secret,{name:p.NAME,remoteProxyConnectionString:session.remoteProxyConnectionString})));
  await mf.ready;
  return {env:{T01_TARGET:{fetch:relayFetcher(mf,secret)}},dispose:async()=>{try{await mf.dispose();}finally{await session.dispose();}}};
 }catch(e){try{if(mf)await mf.dispose();}finally{if(session)await session.dispose();}throw e;}
}
module.exports={SCRIPT,ROUTES,localOptions,relayFetcher,makeProxy,expectedConfig};
