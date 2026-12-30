'use strict';
const assert=require('node:assert/strict'),{executeSmoke,extract,telemetryQuery,LIMITS}=require('./t01-transfer-provider-adapter.cjs'),{fake,scope,pins,fx}=require('./test-transfer-runner.cjs');
const account='5817f07a73dbb56011012074ce1b11c5';
function adapter(kind='pass'){
 const base=fake(['cpu','unknown','hash','badAck'].includes(kind)?kind:'pass'),now=base.opts.clock,expires=now()+890000,seen=new Set();let polls=0,queries=0,verify=0,reads=0;
 const proxy={env:{T01_TARGET:{fetch:async(url,o)=>{
  const traceId=o.headers.get('x-zs-t01-trace');assert.ok(!seen.has(traceId));seen.add(traceId);
  assert.equal(o.redirect,'manual');assert.equal(o.headers.get('authorization'),'Bearer '+'a'.repeat(64));
  const x=await base.opts.request({path:new URL(url).pathname,method:o.method,traceId,role:'admin',body:o.body===undefined?undefined:JSON.parse(o.body)});
  const h=new Headers({'x-zs-t01-trace':traceId});
  const exchange=new URL(url).pathname.endsWith('/auth/liff/exchange');
  const cookies=exchange&&kind==='exchangeMissingCookie'?[]:exchange&&kind==='exchangeDuplicateCookie'?[...x.cookies,...x.cookies]:x.cookies;
  for(const c of cookies)h.append('set-cookie',c);
  const body=exchange?(kind==='exchangeExtra'?{ok:true,data:{}}:kind==='exchangeFalse'?{ok:false}:{ok:true}):(kind==='missingData'&&seen.size===3?{ok:true}:{ok:true,data:x.data});
  return new Response(JSON.stringify(body),{status:200,headers:h});
 }}}};
 const observe=async q=>{
  queries++;assert.deepEqual(q,telemetryQuery(q.timeframe.from,q.timeframe.to));const events=[];
  for(const [t,v] of base.traces)if(!reported.has(t)){
   if(kind==='missing'&&v.event.request.url.endsWith('upload-verify'))continue;
   if(kind==='logBytes')return {bytes:LIMITS.logBytes+1,result:{}};
   events.push({dataset:'cloudflare-workers',$metadata:{service:pins.worker,type:'cf-worker-event'},$workers:{...v,eventType:'fetch',...(kind==='wrong'&&queries===1?{scriptVersion:{id:'bad'}}:{})}});
  }
  if(kind==='late'&&queries===1){polls++;return result([]);}
  if(kind==='dup'&&events.length)events.push(events[0]);
  for(const e of events)reported.add(e.$workers.event.request.headers['x-zs-t01-trace']);
  return result(events);
 };
 const result=events=>{const r={run:{accountId:account,dry:true,status:'COMPLETED'},statistics:{abr_level:1},events:{count:events.length,events}};return {result:r,bytes:Buffer.byteLength(JSON.stringify(r))};};
 const reported=new Set();
 return {options:{scope,pins,gate:'a'.repeat(64),expires,proxy,fixtures:fx,clock:now,wait:async ms=>{base.advance(ms);},observe,readSnapshot:async()=>{reads++;return base.opts.readFixed();},proveBoundary:async()=>{verify++;const b=await base.opts.checkBoundary();if(kind==='quota'&&verify===2)b.quota=false;if(kind==='stale'&&verify===1)b.validUntil=now();return b;}},stats:()=>({seen:seen.size,queries,polls,verify,reads,...base.stats()})};
}
(async()=>{
 for(const kind of ['pass','late']){
  const t=adapter(kind),r=await executeSmoke(t.options);assert.equal(r.requests,82);assert.equal(r.pdfSmokePassed,true);assert.equal(r.full21CasePassed,false);assert.equal(t.stats().commits,1);assert.ok(r.telemetryQueries<=88);assert.ok(r.telemetryBytes<=LIMITS.logBytes);
 }
 for(const kind of ['quota','stale','wrong','dup','logBytes','cpu','unknown','missing','badAck','hash','exchangeExtra','exchangeFalse','missingData','exchangeMissingCookie','exchangeDuplicateCookie']){
  const t=adapter(kind);await assert.rejects(()=>executeSmoke(t.options),/NO_RETRY/);assert.equal(t.stats().commits,kind==='hash'?1:0,kind);
 }
 console.log('PASS: 82-call PDF smoke provider-adapter mock, bounded late logs, quota/identity/duplicate/CPU/ACK/hash failures, no resend.');
})().catch(e=>{console.error(e);process.exitCode=1;});
