'use strict';
const assert=require('node:assert/strict');
const {productionReceiptSchemaPlan}=require('../scripts/app-native-production-receipt-schema.cjs');
const {scopeFor,snapshotPlan,createSequence,verifySnapshot,execute,authorize}=require('../scripts/app-native-production-receipt-schema-execution.cjs');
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
  bookmark:async()=>{calls.push('bookmark');return ++bookmarks<=2?point1:point2},
  authorize:async()=>{calls.push('auth');return true},
  fresh:async()=>{calls.push('fresh');return {name:'global',at:now,remaining:1000,seconds:20}},
  write:async batch=>{calls.push('write');writes++;assert.equal(batch,p.batch);return ack()},
  bracket:async()=>{calls.push('bracket');return true},
  clock:()=>now,report:()=>{}
 };
 const seq=createSequence({...f,...change});return {seq,calls,writes:()=>writes};
}
(async()=>{
 assert.equal(scopeFor('a'.repeat(40),99).planDigest,p.digest);
 assert.equal(snapshot.tables.length,3);assert.equal(verifySnapshot(data(false)).catalogDigest,p.beforeDigest);
 const ok=fixture(),v=await ok.seq();assert.equal(v.state,'receipt-schema-verified');assert.equal(v.accountingAuditPreserved,true);assert.equal(v.ddlBatches,1);assert.equal(ok.writes(),1);
 assert.deepEqual(ok.calls,['observe','probe','measure','bookmark','read','observe','bookmark','auth','fresh','write','bracket','bookmark','read','bookmark','observe','auth']);
 await assert.rejects(ok.seq(),/REPEAT/);assert.equal(ok.writes(),1);
 for(const change of [
  {observe:async()=>({verified:false})},{probe:async()=>false},{measure:async()=>({...good,rowsRead:3499999})},
  {read:async()=>data(true)},{bookmark:async()=>null},{authorize:async()=>false},
  {fresh:async()=>({at:now-1000,seconds:20})},
  {bookmark:(()=>{let i=0;return async()=>++i===1?point1:point2})()}
 ]){const x=fixture(change);await assert.rejects(x.seq());assert.equal(x.writes(),0);await assert.rejects(x.seq(),/REPEAT/)}
 for(const change of [
  {write:async()=>{throw Error('timeout')}},
  {write:async()=>({success:true,result:[]})},
  {bracket:async()=>false},
  {read:(()=>{let i=0;return async()=>{const x=data(++i===2);if(i===2)x.result[1].results.push({v:'[]'});return x}})()},
  {observe:(()=>{let i=0;return async()=>({verified:true,version:++i===3?14:13})})()}
 ]){const x=fixture(change);await assert.rejects(x.seq(),/RESULT_UNKNOWN_NO_RETRY/);await assert.rejects(x.seq(),/REPEAT/)}
 await assert.rejects(execute({env:{},auth:{}}),/AUTH/);
 await assert.rejects(authorize({env:{},event:{}}),/AUTH/);
 console.log('Production receipt schema #1094 fixed sequence: one batch, exact pre/post, data drift, target/permission/quota/bookmark failures, unknown result non-replay PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
