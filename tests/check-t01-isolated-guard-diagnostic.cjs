'use strict';
const a=require('node:assert/strict');
(async()=>{
 const fs=require('node:fs'),path=require('node:path'),src=fs.readFileSync(path.join(__dirname,'../scripts/t01-isolated-guard-diagnostic.mjs'),'utf8')+'\nexport {ORIGIN,ROUTE,codes,classify};';
 const m=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64')),now=Date.parse('2026-12-30T17:20:00Z'),clock=()=>new Date(now),gate='b'.repeat(64),id='t01-fiction-abcdefghijkl',rev='a'.repeat(40);let reads=0;
 const env={T01_GATE:gate,T01_AUTH:'c'.repeat(64),T01_AUDIT:'d'.repeat(64),T01_FIXTURE:id,T01_REVISION:rev,T01_EXPIRES:String(now+60000),T01_DB:{prepare(q){a.equal(q,'SELECT fixture_id,revision FROM t01_isolated_fixture WHERE singleton=1');reads++;return {first:async()=>({fixture_id:id,revision:rev})};}}};
 const req=(o={})=>new Request(o.url??m.ORIGIN+m.ROUTE,{method:o.method??'POST',headers:o.headers??{authorization:'Bearer '+gate,'x-zs-t01-trace':'e'.repeat(16)},body:(o.method??'POST')==='POST'?(o.body??'{}'):undefined});
 const cases=[
  ['ENV_COUNT',{...env,EXTRA:1}],['ENV_KEYSET',Object.fromEntries(Object.entries(env).map(([k,v])=>[k==='T01_GATE'?'WRONG':k,v]))],
  ['SECRET_FORMAT',{...env,T01_GATE:'bad'}],['SECRET_DISTINCT',{...env,T01_AUTH:gate}],['FIXTURE_ID',{...env,T01_FIXTURE:'bad'}],['EXPIRY_FORMAT',{...env,T01_EXPIRES:'bad'}],['EXPIRED',{...env,T01_EXPIRES:String(now-1)}],['EXPIRY_FUTURE',{...env,T01_EXPIRES:String(now+900001)}],['REVISION_FORMAT',{...env,T01_REVISION:'bad'}]];
 for(const [code,fixture] of cases)a.equal(await m.classify(req(),fixture,clock),code);
 for(const [code,input] of [['URL_ORIGIN',{url:'https://wrong.invalid'+m.ROUTE}],['URL_QUERY',{url:m.ORIGIN+m.ROUTE+'?q=1'}],['ROUTE_METHOD',{url:m.ORIGIN+'/d1-app/v1/auth/liff/challenge'}],['AUTH_MISSING',{headers:{}}],['AUTH_FORMAT',{headers:{authorization:'bad'}}],['AUTH_MISMATCH',{headers:{authorization:'Bearer '+'f'.repeat(64)}}],['TRACE_MISSING',{headers:{authorization:'Bearer '+gate}}],['TRACE_FORMAT',{headers:{authorization:'Bearer '+gate,'x-zs-t01-trace':'bad'}}]])a.equal(await m.classify(req(input),env,clock),code);
 a.equal(reads,0);a.equal(await m.classify(req(),{...env,T01_DB:{prepare:()=>({first:async()=>null})}},clock),'MARKER_MISSING');a.equal(await m.classify(req(),{...env,T01_DB:{prepare:()=>({first:async()=>({fixture_id:'wrong'})})}},clock),'MARKER_MISMATCH');
 for(const body of ['[]','{"x":1}','null','bad','x'.repeat(65)])a.equal(await m.classify(req({body}),env,clock),'BODY_SCOPE');
 a.equal(await m.classify(req(),env,clock),'PASS');a.equal(reads,6);
 a.equal(m.codes.length,22);console.log('Guard diagnostic 22 fixed outcomes, no BFF or DB writes PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
