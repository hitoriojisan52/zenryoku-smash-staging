'use strict';
const a=require('node:assert/strict'),path=require('node:path'),p=require('../scripts/t01-provider-execution.cjs'),relay=require('../scripts/t01-private-local-relay.cjs'),canary=require('../scripts/t01-version-canary.cjs');
const runtime=path.resolve(process.argv[2]),{Miniflare,convertV4MiniflareOptions}=require(require.resolve('miniflare',{paths:[runtime]}));
const version='12345678-1111-4111-8111-111111111111',secret='a'.repeat(64),headers={origin:p.ORIGIN,'sec-fetch-site':'same-origin','x-zs-request':'1','content-type':'application/json',authorization:'Bearer '+'b'.repeat(64),'x-zs-t01-trace':'c'.repeat(16)},opts={method:'GET',headers,redirect:'manual'};
const local=relay.localOptions(secret,'fixture-target',false,version),target=`export default {fetch(req){const u=new URL(req.url),v=req.headers.get('cloudflare-workers-version-overrides');return new Response(null,{status:u.pathname==='${canary.ROUTE}'?403:200,headers:{'x-fixed-version':v==='${p.NAME}="${version}"'?'1':'0','x-fixed-origin':req.headers.get('origin')==='${p.ORIGIN}'?'1':'0'}})}}`;
(async()=>{
 const {host,port,...worker}=local,mf=new Miniflare(convertV4MiniflareOptions({host,port,workers:[worker,{name:'fixture-target',modules:true,script:target}]}));
 try{
  const f=relay.relayFetcher(mf,secret,false,version),response=await f(p.ORIGIN+canary.ROUTE,opts);
  a.equal(response.status,403);a.equal(response.headers.get('x-fixed-version'),'1');a.equal(response.headers.get('x-fixed-origin'),'1');
  const app=await f(p.ORIGIN+'/d1-app/v1/auth/liff/challenge',{...opts,method:'POST',body:'{}'});a.equal(app.status,200);a.equal(app.headers.get('x-fixed-version'),'1');
  await a.rejects(()=>f(p.ORIGIN+canary.ROUTE,{...opts,headers:{...headers,'Cloudflare-Workers-Version-Overrides':p.NAME+'="other"'}}),/REQUEST_SCOPE/);
  await a.rejects(()=>f('https://wrong.invalid'+canary.ROUTE,opts),/REQUEST_SCOPE/);
  console.log('Local workerd fixed service override preserved for canary and app route; caller override and foreign origin refused.');
 }finally{await mf.dispose();}
})().catch(e=>{console.error(e);process.exitCode=1});
