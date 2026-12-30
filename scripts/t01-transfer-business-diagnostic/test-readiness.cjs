'use strict';
const a=require('node:assert/strict'),f=require('./seventh-stop-proof.cjs'),fifth=require('../t01-transfer-sixth-smoke/fifth-stop-proof.cjs'),p=require('../t01-transfer-begin-smoke/t01-transfer-cold-provider.cjs'),r=require('./readiness.cjs'),fs=require('node:fs');
a(fifth.diagLog(fs.readFileSync(__dirname+'/fifth-diag-fixture.log','utf8')));a.throws(()=>fifth.diagLog(fs.readFileSync(__dirname+'/fifth-diag-fixture.log','utf8').replace('"newAuthRows":0','"newAuthRows":1')));
const version='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',oldVersions=f.prior.map(x=>x.version),trace='a'.repeat(16);
const e=(v=version,t=trace,cpu=1)=>({dataset:'cloudflare-workers',$metadata:{service:p.NAME,type:'cf-worker-event'},$workers:{scriptName:p.NAME,scriptVersion:{id:v},eventType:'fetch',outcome:'ok',cpuTimeMs:cpu,wallTimeMs:2,event:{request:{url:p.ORIGIN+r.ROUTE,method:'GET',headers:{'x-zs-t01-trace':t}},response:{status:403}}}});
const result=events=>({run:{accountId:p.ACCOUNT,dry:true,status:'COMPLETED'},statistics:{abr_level:1},events:{count:events.length,events}});
const opts={version,trace,oldVersions};a.equal(r.observe(result([]),opts),null);a.equal(r.observe(result([e()]),opts).version,version);a.throws(()=>r.observe(result([e('unknown')]),opts));a.throws(()=>r.observe(result([e(version,'b'.repeat(16))]),opts));a.throws(()=>r.observe(result([e(version,trace,8)]),opts));a.throws(()=>r.observe(result([e(),e()]),opts));
async function trial(mode){
 let now=0,opened=0,disposed=0,sent=0,t,last;
 const args={factory:async()=>{opened++;return {dispose:async()=>{disposed++;},env:{T01_TARGET:{fetch:async(url,o)=>{a.equal(url,p.ORIGIN+r.ROUTE);a.equal(o.method,'GET');a.equal(o.body,undefined);t=o.headers['x-zs-t01-trace'];a.notEqual(t,last);last=t;sent++;return new Response(null,{status:mode==='bad-response'?500:403});}}}};},configPath:'fake',version,oldVersions,prove:async()=>true,log:async()=>({bytes:100,result:result(mode==='missing'?[]:[e(mode==='stale'&&sent===1?oldVersions[4]:version,t,mode==='cpu'?8:1)])}),clock:()=>now,expires:890000,wait:async ms=>{now+=ms;}};
 try{const v=await r.open(args);a.ok(mode==='pass'||mode==='stale');a.equal(v.count,mode==='stale'?2:1);a.equal(v.coldFirstAppProof,false);a.equal(opened-disposed,1);await v.proxy.dispose();}
 catch(x){if(mode==='pass'||mode==='stale')throw x;a.equal(sent,1);a.equal(opened,disposed);}
}
(async()=>{for(const m of ['pass','stale','missing','cpu','bad-response'])await trial(m);console.log('PASS exact diagnostic log, canary version/trace/CPU, known stale distinct canary, missing/failed response stop without reuse.');})().catch(e=>{console.error(e);process.exitCode=1});
