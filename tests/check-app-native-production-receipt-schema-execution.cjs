'use strict';
const assert=require('node:assert/strict');
const {productionReceiptSchemaPlan}=require('../scripts/app-native-production-receipt-schema.cjs');
const {scopeFor,snapshotPlan,createSequence,verifySnapshot,execute,authorize,dispatchSql,readBudget}=require('../scripts/app-native-production-receipt-schema-execution.cjs');
const p=productionReceiptSchemaPlan(),snapshot=snapshotPlan(),now=Date.parse('2026-12-12T09:00:00Z');
const good={day:'2026-12-12',observedAt:new Date(now).toISOString(),rowsRead:100,rowsWritten:10,withinReserve:true};
const data=after=>({success:true,result:[{success:true,results:after?p.objects:p.before,meta:{rows_read:480,rows_written:0}},...snapshot.tables.map(t=>({success:true,results:t.name==='app_setup_state'?[{v:JSON.stringify(t.columns.map(()=>['text','AA']))}]:[],meta:{rows_read:2,rows_written:0}}))]});
const ack=()=>({success:true,result:p.batch.map((_,i)=>({success:true,results:i===0||i===17?[{authorized:1}]:[],meta:{rows_read:1,rows_written:0}}))});
const point1='a'.repeat(32),point2='b'.repeat(32);
function fixture(change={}){
 let calls=[],reads=0,writes=0,bookmarks=0;
 const f={
  observe:async()=>{calls.push('observe');return {verified:true,version:13}},
  probe:async()=>{calls.push('probe');return true},
  measure:async()=>{calls.push('measure');return good},
  read:async()=>{calls.push('read');return data(++reads===2)},
  bookmark:async()=>{calls.push('bookmark');return ++bookmarks<=3?point1:point2},
  authorize:async()=>{calls.push('auth');return true},
  fresh:async()=>{calls.push('fresh');return {name:'global',at:now,remaining:1000,seconds:20}},
  write:async (batch,pre,mark)=>{calls.push('write');assert.equal(batch,p.batch);mark();writes++;return ack()},
  bracket:async()=>{calls.push('bracket');return true},
  clock:()=>now,report:()=>{}
 };
 const seq=createSequence({...f,...change});return {seq,calls,writes:()=>writes};
}
(async()=>{
 assert.equal(scopeFor('a'.repeat(40),99).planDigest,p.digest);
 assert.equal(snapshot.tables.length,3);assert.equal(verifySnapshot(data(false)).catalogDigest,p.beforeDigest);
 const ok=fixture(),v=await ok.seq();assert.equal(v.state,'receipt-schema-verified');assert.equal(v.accountingAuditPreserved,true);assert.equal(v.ddlBatches,1);assert.equal(ok.writes(),1);
 assert.deepEqual(ok.calls,['observe','probe','measure','bookmark','read','observe','bookmark','bookmark','auth','fresh','write','bracket','bookmark','read','bookmark','observe','auth']);
 await assert.rejects(ok.seq(),/REPEAT/);assert.equal(ok.writes(),1);
 for(const change of [
  {observe:async()=>({verified:false})},{probe:async()=>false},{measure:async()=>({...good,rowsRead:3499999})},
  {read:async()=>data(true)},{bookmark:async()=>null},{authorize:async()=>false},
  {fresh:async()=>({at:now-1000,seconds:20})},
  {bookmark:(()=>{let i=0;return async()=>++i===1?point1:point2})()}
 ]){const x=fixture(change);await assert.rejects(x.seq());assert.equal(x.writes(),0);await assert.rejects(x.seq(),/REPEAT/)}
 for(const change of [
  {write:async(b,p,mark)=>{mark();throw Error('timeout')}},
  {write:async(b,p,mark)=>{mark();return {success:true,result:[]}}},
  {bracket:async()=>false},
  {read:(()=>{let i=0;return async()=>{const x=data(++i===2);if(i===2)x.result[1].results.push({v:'[]'});return x}})()},
  {observe:(()=>{let i=0;return async()=>({verified:true,version:++i===3?14:13})})()}
 ]){const x=fixture(change);await assert.rejects(x.seq(),/RESULT_UNKNOWN_NO_RETRY/);await assert.rejects(x.seq(),/REPEAT/)}
 // M1: preserve the complete post-read allowance before DDL.
 const budget=readBudget(verifySnapshot(data(false)));
 assert.ok(budget.post>=7000&&budget.ddl+budget.post+verifySnapshot(data(false)).rowsRead===49000);
 const excessive=fixture({write:async(b,p,mark)=>{mark();const a=ack();a.result[0].meta.rows_read=48500;return a}});
 await assert.rejects(excessive.seq(),/RESULT_UNKNOWN_NO_RETRY/);assert.equal(excessive.calls.filter(c=>c==='read').length,1);
 const beforeTooLarge=fixture({read:async()=>{const a=data(false);a.result[0].meta.rows_read=48000;return a}});
 await assert.rejects(beforeTooLarge.seq(),/READ_BUDGET/);assert.equal(beforeTooLarge.writes(),0);
 // M2: a pre-dispatch rejection must NOT be misclassified as unknown.
 const notSent=fixture({write:async()=>{throw Error('PRECHECK')}});
 await assert.rejects(notSent.seq(),/PRECHECK/);await assert.rejects(notSent.seq(),/REPEAT/);
 const reserve70=fixture({fresh:async()=>({name:'global',at:now,remaining:70,seconds:20})});
 await assert.rejects(reserve70.seq(),/REST_RESERVE/);assert.equal(reserve70.writes(),0);
 // M3: durable aggregate evidence precedes intent; timestamp lookup must
 // resolve the exact original recovery point, not merely any bookmark.
 let evidence=[],timestamp;
 const saved=fixture({report:(n,d)=>evidence.push([n,d]),bookmark:(()=>{let i=0;return async at=>{if(at!==undefined)timestamp=at;return ++i<=3?point1:point2}})()});
 await saved.seq();assert.equal(timestamp,new Date(now).toISOString());
 const proof=evidence.find(x=>x[0]==='RECOVERY_POINT_VERIFIED');
 assert.equal(proof[1].dataDigest,verifySnapshot(data(false)).dataDigest);assert.equal(proof[1].catalogDigest,p.beforeDigest);
 assert.deepEqual(proof[1].counts,verifySnapshot(data(false)).counts);assert.ok(evidence.indexOf(proof)<evidence.findIndex(x=>x[0]==='DDL_INTENT'));assert.ok(!JSON.stringify(proof).includes(point1));
 // H1/H2: same final gate used by both read and DDL transport. Count actual
 // fetch invocations, including expiry between reserve and dispatch.
 for(const phase of ['before','after','ddl']){
  let physical=0,marked=0,stamp=now,valid=true;
  const gate={sample:{name:'global',at:now,remaining:1000,seconds:20},clock:()=>stamp,assertLocal:()=>{if(!valid)throw Error('EXPIRED')},reserve:()=>{},room:()=>{},dispatch:()=>{marked++},fetcher:()=>{physical++;return phase}};
  for(const patch of [{sample:null},{sample:{...gate.sample,at:now-501}},{sample:{...gate.sample,remaining:70}},{assertLocal:()=>{throw Error('EXPIRED')}},{reserve:()=>{valid=false}},{reserve:()=>{stamp=now+501}},{room:()=>{throw Error('QUOTA')}}]){
   valid=true;stamp=now;assert.throws(()=>dispatchSql({...gate,...patch}));assert.equal(physical,0);assert.equal(marked,0);
  }
  valid=true;stamp=now;assert.equal(dispatchSql(gate),phase);assert.equal(physical,1);assert.equal(marked,1);
 }
 await assert.rejects(execute({env:{},auth:{}}),/AUTH/);
 await assert.rejects(authorize({env:{},event:{}}),/AUTH/);
 console.log('Production receipt schema #1094 fixed sequence: one batch, exact pre/post, data drift, target/permission/quota/bookmark failures, unknown result non-replay PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
