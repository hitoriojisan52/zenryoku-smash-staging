'use strict';
// Real *local* workerd reproduction; no credentials, no remote session/network.
const a=require('node:assert/strict'),path=require('node:path'),p=require('../scripts/t01-provider-execution.cjs'),r=require('../scripts/t01-private-local-relay.cjs');
const runtime=path.resolve(process.argv[2]);a.equal(require(require.resolve('wrangler/package.json',{paths:[runtime]})).version,'4.166.0');a.equal(require(require.resolve('miniflare/package.json',{paths:[runtime]})).version,'5.20261119.0-beta');
const {Miniflare,convertV4MiniflareOptions}=require(require.resolve('miniflare',{paths:[runtime]}));
const secret='a'.repeat(64),remote='b'.repeat(64),trace='c'.repeat(16),url=p.ORIGIN+'/d1-app/v1/auth/liff/challenge',headers={origin:p.ORIGIN,'sec-fetch-site':'same-origin','x-zs-request':'1',authorization:'Bearer '+remote,'x-zs-t01-trace':trace,'content-type':'application/json'},opts={method:'POST',headers,body:'{}',redirect:'manual'};
const local=r.localOptions(secret,'fixture-target');
const target=`export default {async fetch(req) { return Response.json({url:req.url,origin:req.headers.get('origin'),auth:req.headers.get('authorization'),trace:req.headers.get('x-zs-t01-trace'),local:req.headers.get('x-zs-t01-local-relay'),body:await req.text()},{headers:{'x-zs-t01-trace':req.headers.get('x-zs-t01-trace'),'set-cookie':'fictional=1; Secure; HttpOnly'}}); }}`;
(async()=>{
 a.equal(local.host,'127.0.0.1');a.equal(local.port,0);a.equal(local.unsafeCdnCgiAllowedHosts,undefined);
 const {host,port,...worker}=local,mf=new Miniflare(convertV4MiniflareOptions({host,port,workers:[worker,{name:'fixture-target',modules:true,script:target}]}));
 try{
  const old=(await mf.getBindings(worker.name)).T01_TARGET,denied=await old.fetch(url,opts);
  a.equal(denied.status,403);a.equal((await denied.text()).trim(),'Invalid Origin header');
  const fetch=r.relayFetcher(mf,secret),response=await fetch(url,opts);
  a.equal(response.status,200);a.equal(response.headers.get('x-zs-t01-trace'),trace);a.equal(response.headers.getSetCookie().length,1);a.deepEqual(await response.json(),{url,origin:p.ORIGIN,auth:'Bearer '+remote,trace,local:null,body:'{}'});
  for(const [u,o] of [[url.replace(p.ORIGIN,'https://other.invalid'),opts],[url+'?x=1',opts],[url,{...opts,headers:{...headers,origin:'https://other.invalid'}}],[url,{...opts,headers:{...headers,'x-zs-t01-local-relay':secret}}],[url,{...opts,method:'GET'}]])await a.rejects(()=>fetch(u,o),/REQUEST_SCOPE/);
  const direct=await mf.dispatchFetch(url,opts);a.equal(direct.status,403);
  const external=await mf.dispatchFetch(url,{...opts,headers:{...headers,origin:'https://other.invalid','x-zs-t01-local-relay':secret}});a.equal(external.status,403);
  // The local API defense remains unchanged even after using the relay.
  const still=await old.fetch(url,opts);a.equal(still.status,403);
  const fs=require('node:fs'),os=require('node:os'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'t01-relay-test-')),configPath=path.join(dir,'wrangler.json'),token='f'.repeat(40);
  fs.writeFileSync(configPath,JSON.stringify(r.expectedConfig));
  let starts=0,sessionDisposed=0,localDisposed=0;
  const session={remoteProxyConnectionString:new URL('http://127.0.0.1:9876/fictional'),dispose:async()=>{sessionDisposed++;}};
  const good={session,remoteBindings:{T01_TARGET:{type:'service',service:p.NAME,remote:true}}};
  class MockMF{constructor(o){a.equal(o.serviceBindings.T01_TARGET.name,p.NAME);a.equal(o.host,'127.0.0.1');a.equal(o.port,0);this.ready=Promise.resolve();}async dispose(){localDisposed++;}async dispatchFetch(){return new Response('mock');}}
  const deps={token,wrangler:{maybeStartOrUpdateRemoteProxySession:async(opts,prior,auth)=>{starts++;a.deepEqual(opts,{path:configPath});a.equal(prior,null);a.deepEqual(auth,{accountId:p.ACCOUNT,apiToken:{apiToken:token}});return good;}},miniflare:{Miniflare:MockMF,convertV4MiniflareOptions:x=>x}};
  try{
   const proxy=await r.makeProxy({configPath,persist:false,remoteBindings:true},deps);a.equal((await proxy.env.T01_TARGET.fetch(url,opts)).status,200);await proxy.dispose();a.equal(starts,1);a.equal(sessionDisposed,1);a.equal(localDisposed,1);
   await a.rejects(()=>r.makeProxy({configPath,persist:true,remoteBindings:true},deps),/CONFIG/);a.equal(starts,1);
   await a.rejects(()=>r.makeProxy({configPath,persist:false,remoteBindings:true},{...deps,wrangler:{maybeStartOrUpdateRemoteProxySession:async()=>({...good,remoteBindings:{...good.remoteBindings,EXTRA:{}}})}}),/SESSION/);a.equal(sessionDisposed,2);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
  console.log('Pinned real local workerd: original proxy 403 Invalid Origin header; local relay 200 with original URL/origin/auth/trace/body; invalid scope rejected; no remote connection.');
 }finally{await mf.dispose();}
})().catch(e=>{console.error(e);process.exitCode=1});
