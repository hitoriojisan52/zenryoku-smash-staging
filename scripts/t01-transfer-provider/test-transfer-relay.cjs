'use strict';
// Pinned real local workerd; no remote connection or provider credentials.
const a=require('node:assert/strict'),path=require('node:path'),p=require('./t01-transfer-provider-first-use.cjs'),r=require('./t01-transfer-local-relay.cjs');
const runtime=path.resolve(process.argv[2]);a.equal(require(require.resolve('wrangler/package.json',{paths:[runtime]})).version,'4.166.0');a.equal(require(require.resolve('miniflare/package.json',{paths:[runtime]})).version,'5.20261119.0-beta');
const {Miniflare,convertV4MiniflareOptions}=require(require.resolve('miniflare',{paths:[runtime]}));
const ver='12345678-1111-4111-8111-111111111111',secret='a'.repeat(64),trace='c'.repeat(16),h={origin:p.ORIGIN,'sec-fetch-site':'same-origin','x-zs-request':'1',authorization:'Bearer '+'b'.repeat(64),'content-type':'application/json','x-zs-t01-trace':trace};
const opts={method:'POST',headers:h,body:'{}',redirect:'manual'},local=r.localOptions(secret,'fixture-target',false,ver);
const target=`export default {async fetch(req) {return Response.json({origin:req.headers.get('origin'),trace:req.headers.get('x-zs-t01-trace'),local:req.headers.get('x-zs-t01-local-relay'),override:req.headers.get('cloudflare-workers-version-overrides'),body:await req.text()},{headers:{'x-zs-t01-trace':req.headers.get('x-zs-t01-trace'),'set-cookie':'fictional=1; Secure; HttpOnly'}})}}`;
(async()=>{
 a.equal(local.host,'127.0.0.1');a.equal(local.port,0);a.equal(local.unsafeCdnCgiAllowedHosts,undefined);
 const {host,port,...worker}=local,mf=new Miniflare(convertV4MiniflareOptions({host,port,workers:[worker,{name:'fixture-target',modules:true,script:target}]}));
 try{
  const f=r.relayFetcher(mf,secret,false,ver),url=p.ORIGIN+'/d1-app/v1/tournament-entry/upload-verify';
  for(const name of Object.keys(r.ROUTES)){
   const method=r.ROUTES[name],rr=await f(p.ORIGIN+'/d1-app/v1/'+name,{...opts,method,...(method==='GET'?{body:undefined}:{})});
   a.equal(rr.status,200);a.equal(rr.headers.get('x-zs-t01-trace'),trace);a.equal(rr.headers.getSetCookie().length,1);const x=await rr.json();a.equal(x.origin,p.ORIGIN);a.equal(x.local,null);a.equal(x.override,p.NAME+'="'+ver+'"');
  }
  for(const [u,o] of [[url.replace(p.ORIGIN,'https://other.invalid'),opts],[url+'?x=1',opts],[url,{...opts,headers:{...h,origin:'https://other.invalid'}}],[url,{...opts,headers:{...h,'x-zs-t01-local-relay':secret}}],[url,{...opts,method:'GET'}],[url,{...opts,headers:{...h,'cloudflare-workers-version-overrides':'other'}}],[p.ORIGIN+'/d1-app/v1/tournament-entry/document-delete',opts]])await a.rejects(()=>f(u,o),/REQUEST_SCOPE/);
  const direct=await mf.dispatchFetch(url,opts);a.equal(direct.status,403);
  console.log('PASS: pinned local workerd private transfer relay, fixed version and 10 authorized routes, direct/override/foreign route denied.');
 }finally{await mf.dispose();}
})().catch(e=>{console.error(e);process.exitCode=1;});
