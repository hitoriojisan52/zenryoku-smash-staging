'use strict';
const assert=require('node:assert/strict');
const {inspectCron}=require('../scripts/cron-invocation-inspect.cjs');
const account='a'.repeat(32),token='t'.repeat(32);
const row={scriptName:'zenryoku-smash-app-native-business-stage',cron:'0-9 3 * * *',datetime:'2026-11-30T03:00:02Z',scheduledDatetime:'2026-11-30T03:00:00Z',status:'success',cpuTimeUs:1000};
const body=records=>({data:{viewer:{accounts:[{workersInvocationsScheduled:records}]}}});
const response=(b,status=200,redirected=false)=>({ok:status===200,status,redirected,json:async()=>b});
let tests=0;
async function run(b,opts={}){let calls=0;const out=await inspectCron({account,token,fetcher:async(url,o)=>{calls++;assert.equal(url,'https://api.cloudflare.com/client/v4/graphql');assert.equal(o.method,'POST');assert.equal(o.redirect,'manual');assert.equal(o.headers.authorization,'Bearer '+token);const payload=JSON.parse(o.body);assert.match(payload.query,/workersInvocationsScheduled\(limit:100/);assert.match(payload.query,/zenryoku-smash-app-native-business-stage/);assert.deepEqual(payload.variables,{accountTag:account});return response(b,opts.status,opts.redirected);},...opts});assert.equal(calls,1);return out;}
async function main(){
 const a=await run(body([row,{...row,datetime:'2026-11-30T06:01:00Z',scheduledDatetime:'2026-11-30T03:01:00Z'}]));assert.equal(a.events.length,2);assert.equal(a.events[0].differenceMs,2000);assert.equal(a.events[1].differenceMs,10800000);assert.deepEqual(a.unobservedMinutes,[2,3,4,5,6,7,8,9]);tests++;
 const empty=await run(body([]));assert.equal(empty.state,'no_events_returned');assert.equal(empty.unobservedMinutes.length,10);tests++;
 const duplicates=await run(body([row,row]));assert.equal(duplicates.events.length,2);assert.equal(duplicates.unobservedMinutes.length,9);tests++;
 const outside=await run(body([{...row,scheduledDatetime:'2026-11-30T02:58:00Z'}]));assert.equal(outside.events.length,0);tests++;
 for(const [b,opts,reason] of [[body([]),{status:401},'ACCESS_DENIED'],[body([]),{status:403},'ACCESS_DENIED'],[body([]),{status:429},'RATE_LIMIT'],[body([]),{status:503},'UNAVAILABLE'],[body([]),{redirected:true},'UNAVAILABLE'],[{...body([]),errors:[{message:'synthetic'}]}, {},'UNKNOWN'],[body(Array(100).fill(row)),{},'UNKNOWN'],[body([{...row,scriptName:'wrong-worker'}]),{},'UNKNOWN'],[body([{...row,datetime:'2026-11-30T07:30:00Z'}]),{},'UNKNOWN'],[body([{...row,cpuTimeUs:-1}]),{},'UNKNOWN'],[body([{...row,status:'bad\nlog'}]),{},'UNKNOWN'],[body([{...row,scheduledDatetime:'bad'}]),{},'UNKNOWN']]){await assert.rejects(()=>run(b,opts),new RegExp('ZS_CRON_INSPECT_'+reason));tests++;}
 await assert.rejects(()=>inspectCron({account:'bad',token,fetcher:()=>{throw Error('unexpected');}}),/CONFIG/);tests++;
 await assert.rejects(()=>inspectCron({account,token,fetcher:()=>{throw Error('private transport error');}}),/UNAVAILABLE/);tests++;
 console.log(tests+' mock cases passed');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
