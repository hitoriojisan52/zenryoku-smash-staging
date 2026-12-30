'use strict';
const a=require('node:assert/strict'),p=require('../scripts/t01-provider-execution.cjs'),r=require('../scripts/t01-version-canary.cjs'),i=require('../scripts/t01-third-guard-proof.cjs'),relay=require('../scripts/t01-private-local-relay.cjs');
const version='12345678-1111-4111-8111-111111111111',pins={version},oldVersions=i.history.map(h=>h.version);
const event=(v,t)=>({dataset:'cloudflare-workers',$metadata:{service:p.NAME,type:'cf-worker-event'},$workers:{scriptName:p.NAME,scriptVersion:{id:v},eventType:'fetch',outcome:'ok',event:{request:{url:p.ORIGIN+r.ROUTE,method:'GET',headers:{'x-zs-t01-trace':t}},response:{status:403}}}});
const result=events=>({run:{accountId:p.ACCOUNT,dry:true,status:'COMPLETED'},events:{count:events.length,events}});
a.equal(r.observe(result([event(oldVersions[0],'a'.repeat(16))]),{pins,trace:'a'.repeat(16),oldVersions}),oldVersions[0]);
a.throws(()=>r.observe(result([event('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','a'.repeat(16))]),{pins,trace:'a'.repeat(16),oldVersions}),/MISMATCH/);
(async()=>{
 for(const scenario of ['stale-then-fresh','unknown','missing-log','wrong-status']){
  let now=Date.parse('2026-12-30T17:28:00Z'),expires=now+890000,opened=0,disposed=0,calls=0,trace,retainedId,waited=0;
  const marks=[],proxyFactory=async options=>{const id=++opened;a.equal(options.versionPin,version);return {id,env:{T01_TARGET:{fetch:async (u,o)=>{calls++;a.equal(u,p.ORIGIN+r.ROUTE);a.equal(o.method,'GET');a.equal(o.body,undefined);trace=o.headers['x-zs-t01-trace'];if(scenario==='unknown')throw Error('unknown result');return new Response(null,{status:scenario==='wrong-status'?200:403});}}},dispose:async()=>{disposed++;}};};
  const args={pins,oldVersions,proxyFactory,proveTarget:async()=>{},canaryLogs:async()=>scenario==='missing-log'?result([]):result([event(calls===1?oldVersions[1]:version,trace)]),clock:()=>now,expires,wait:async ms=>{now+=ms;waited+=ms;},emit:x=>marks.push(x)};
  if(scenario==='stale-then-fresh'){const pxy=await r.open(args);a.equal(opened,2);a.equal(disposed,1);a.equal(calls,2);a.equal(marks.filter(x=>x.phase==='VERSION_CANARY_OBSERVED').at(-1).actualVersion,version);await pxy.dispose();a.equal(disposed,2);a.ok(waited>=75000);}
  else{await a.rejects(()=>r.open(args));a.equal(opened,1);a.equal(calls,1);a.equal(disposed,1);}
 }
 const src=relay.localOptions('a'.repeat(64),'mock',false,version).script;a.ok(src.includes(p.NAME+'=\\"'+version+'\\"'));a.ok(src.includes('__t01_version_canary'));
 console.log('Version canary known stale→fresh only; distinct probes, retained proxy, unknown refusal/no retry PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
