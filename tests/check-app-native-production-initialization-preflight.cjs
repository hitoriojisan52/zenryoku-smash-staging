'use strict';
const assert=require('node:assert/strict');
const {checkWorkerQuota,verifyCombinedQuota,collectQuota}=require('../scripts/app-native-production-initialization-preflight.cjs');
const now=Date.parse('2026-12-03T01:02:03Z'),account='b'.repeat(32),token='t'.repeat(48),day='2026-12-03',observedAt=new Date(now).toISOString(),d1={day,observedAt,rowsRead:10,rowsWritten:2,withinReserve:true},worker={day,observedAt,requests:10,withinReserve:true};
const answer=groups=>({data:{viewer:{accounts:[{workersInvocationsAdaptive:groups}]}}});
const fetcher=(body,status=200)=>async(url,init)=>{
 assert.equal(url,'https://api.cloudflare.com/client/v4/graphql');assert.equal(init.redirect,'manual');assert.equal(init.headers.authorization,'Bearer '+token);
 const q=JSON.parse(init.body);assert.equal(q.variables.start,day+'T00:00:00.000Z');assert.equal(q.variables.end,observedAt);assert.equal(q.variables.accountTag,account);assert.ok(!q.query.includes('scriptName'));return new Response(JSON.stringify(body),{status});
};
(async()=>{
 let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++},reject=async(f,re)=>{await assert.rejects(f,re);n++},throws=f=>{assert.throws(f);n++};
 const query=(body,status)=>checkWorkerQuota({account,token,now,fetcher:fetcher(body,status)});
 eq(await query(answer([{sum:{requests:10}}])),worker);
 eq((await query(answer([{sum:{requests:69000}}]))).withinReserve,false);
 eq((await query(answer([{sum:{requests:0}}]))).requests,0);
 await reject(()=>query(answer([])),/WORKER_NO_DATA/);
 await reject(()=>query(answer([{sum:{requests:1}},{sum:{requests:2}}])),/UNKNOWN/);
 for(const x of [-1,1.5,null,'1'])await reject(()=>query(answer([{sum:{requests:x}}])),/UNKNOWN/);
 await reject(()=>query({errors:[{message:'private upstream error'}]}),/ANALYTICS_ERROR/);
 await reject(()=>query(answer([]),403),/ANALYTICS_HTTP/);
 eq(verifyCombinedQuota({d1,worker},now),true);
 for(const x of [{requests:69000},{requests:undefined},{day:'2026-12-02'},{observedAt:new Date(now-300001).toISOString()},{withinReserve:false}])throws(()=>verifyCombinedQuota({d1,worker:{...worker,...x}},now));
 let calls=[];const args={account,token,clock:()=>now,readD1:async()=>{calls.push('d1');return d1},readWorker:async()=>{calls.push('worker');return worker}};
 eq(await collectQuota(args),{d1,worker});eq(calls,['d1','worker']);
 calls=[];await reject(()=>collectQuota({...args,readD1:async()=>{calls.push('d1');throw Error('NO_DATA')}}),/NO_DATA/);eq(calls,['d1']);
 calls=[];await reject(()=>collectQuota({...args,readWorker:async()=>{calls.push('worker');throw Error('NO_DATA')}}),/NO_DATA/);eq(calls,['d1','worker']);
 console.log('Production initialization quota preflight: '+n+' checks PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
