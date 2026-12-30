'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),p=require('../scripts/t01-provider-execution.cjs'),relay=require('../scripts/t01-private-local-relay.cjs');
const runtime=path.resolve(process.argv[2]),{Miniflare,convertV4MiniflareOptions}=require(require.resolve('miniflare',{paths:[runtime]}));
const source=fs.readFileSync(path.join(__dirname,'../scripts/t01-isolated-guard-diagnostic.mjs'),'utf8'),local='a'.repeat(64),gate='b'.repeat(64),trace='c'.repeat(16),url=p.ORIGIN+'/__t01_guard_diagnostic_v1',opts={method:'POST',redirect:'manual',headers:{origin:p.ORIGIN,'sec-fetch-site':'same-origin','x-zs-request':'1','content-type':'application/json',authorization:'Bearer '+gate,'x-zs-t01-trace':trace},body:'{}'};
(async()=>{
 const config=relay.localOptions(local,'guard-fixture',true),{host,port,...worker}=config;
 const diag={name:'guard-fixture',modules:true,script:source,compatibilityDate:'2026-11-24',bindings:{T01_GATE:gate,T01_AUTH:'d'.repeat(64),T01_AUDIT:'e'.repeat(64),T01_FIXTURE:p.fixtureId,T01_REVISION:p.CANDIDATE,T01_EXPIRES:String(Date.now()+300000)},d1Databases:{T01_DB:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'}};
 const mf=new Miniflare(convertV4MiniflareOptions({host,port,workers:[worker,diag]}));
 try{
  const db=await mf.getD1Database('T01_DB','guard-fixture');await db.exec("CREATE TABLE t01_isolated_fixture(singleton INTEGER PRIMARY KEY, fixture_id TEXT, revision TEXT)");
  await db.prepare('INSERT INTO t01_isolated_fixture VALUES(1,?,?)').bind(p.fixtureId,p.CANDIDATE).run();
  const f=relay.relayFetcher(mf,local,true),r=await f(url,opts);a.equal(r.status,204);
  await a.rejects(()=>f(p.ORIGIN+'/d1-app/v1/auth/liff/challenge',opts),/REQUEST_SCOPE/);
  const denied=await f(url,{...opts,headers:{...opts.headers,authorization:'Bearer '+'f'.repeat(64)}});a.equal(denied.status,403);
  a.equal((await db.prepare('SELECT COUNT(*) AS n FROM t01_isolated_fixture').first()).n,1);
  console.log('Real local workerd guard probe: seven actual binding keys, empty body, marker and auth PASS; wrong auth rejected; original app route blocked.');
 }finally{await mf.dispose();}
})().catch(e=>{console.error(e);process.exitCode=1});
