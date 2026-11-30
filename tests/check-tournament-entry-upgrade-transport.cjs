'use strict';
// Injected HTTP simulation only. No actual D1, network, credential or deploy access.
const assert=require('node:assert/strict');
const {entryUpgradeBatchPlan,createEntryUpgradeTransport}=require('../scripts/tournament-entry-upgrade-batch.cjs');
(async()=>{
 const c={account:'a'.repeat(32),id:'00000000-0000-0000-0000-000000000000',d1Token:'synthetic-test-token-not-real'};
 const plan=entryUpgradeBatchPlan();
 const proof=new Map(plan.proof);
 const body={success:true,errors:[],result:plan.batch.map((_,i)=>({success:true,results:proof.has(i)?[{[proof.get(i)]:1}]:[],meta:{rows_read:i,rows_written:1}}))};
 const resp=b=>({ok:true,redirected:false,json:async()=>b});
 let calls=0;
 const send=createEntryUpgradeTransport(c,async(url,opt)=>{
  calls++;assert.equal(url,'https://api.cloudflare.com/client/v4/accounts/'+c.account+'/d1/database/'+c.id+'/query');
  assert.equal(opt.method,'POST');assert.equal(opt.redirect,'manual');assert.equal(opt.headers.authorization,'Bearer '+c.d1Token);assert.deepEqual(JSON.parse(opt.body),{batch:plan.batch});assert(opt.signal instanceof AbortSignal);return resp(body);
 });
 assert.throws(()=>createEntryUpgradeTransport(c),/TRANSPORT_SCOPE/);
 for(const bad of [{...c,account:'wrong'},{...c,id:'wrong'},{...c,d1Token:''}])assert.throws(()=>createEntryUpgradeTransport(bad,()=>{}),/TRANSPORT_SCOPE/);
 for(const bad of [null,{...plan,sha256:'0'.repeat(64)},{...plan,proof:[]},{...plan,batch:plan.batch.slice(1)},{...plan,migrationCount:0}])await assert.rejects(()=>send(bad),/PLAN_MISMATCH/);
 assert.equal(calls,0);
 assert.deepEqual(await send(plan),{status:'batch_confirmed',statements:59,sha256:plan.sha256,rowsRead:1711,rowsWritten:59});
 await assert.rejects(()=>send(plan),/ALREADY_ATTEMPTED_NO_RETRY/);assert.equal(calls,1);
 const bads=[()=>{throw Error('connection lost')},()=>({ok:false,redirected:false,json:async()=>body}),()=>({ok:true,redirected:true,json:async()=>body}),()=>({ok:true,redirected:false,json:async()=>{throw Error('malformed')}}),()=>resp(null),()=>resp({...body,errors:[{code:1000}]}),()=>resp({...body,result:body.result.slice(1)}),()=>resp({...body,result:body.result.map((r,i)=>i===0?{...r,results:[{authorized:0}]}:r)})];
 for(const mock of bads){let n=0;const attempt=createEntryUpgradeTransport(c,async()=>{n++;return mock()});await assert.rejects(()=>attempt(plan),/RESULT_UNKNOWN/);await assert.rejects(()=>attempt(plan),/ALREADY_ATTEMPTED_NO_RETRY/);assert.equal(n,1);}
 const missing=createEntryUpgradeTransport(c,async()=>resp({...body,result:body.result.map((r,i)=>i===0?{...r,meta:{rows_written:1}}:r)}));assert.equal((await missing(plan)).rowsRead,null);
 const invalid=createEntryUpgradeTransport(c,async()=>resp({...body,result:body.result.map((r,i)=>i===0?{...r,meta:{rows_written:-1,rows_read:0}}:r)}));assert.equal((await invalid(plan)).rowsWritten,null);
 console.log('PASS migration REST transport: fixed batch, exact target, single request, no retry after unknown, ordered proof, usage metadata, no network');
})().catch(e=>{console.error(e);process.exitCode=1;});
