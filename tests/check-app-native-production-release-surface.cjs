'use strict';
const assert=require('node:assert/strict');
const {pins,cron,assertSurface,observeV9Surface,createPublicationSequence}=require('../scripts/app-native-production-release-surface.cjs');
const closed=()=>({worker:pins.worker,appRevision:pins.appRevision,database:pins.database,version:9,versionCount:8,deploymentCount:7,
 versionHash:pins.versionHash,deploymentHash:pins.deploymentHash,percentage:100,publicEnabled:false,previewEnabled:false,isolated:true,bindingsVerified:true,cron:[]});
function harness({before={},badCron=false,badOpen=false,cronAck=true,openAck=true,deny=null,throwCron=false,throwOpen=false}={}){
 let state={...closed(),...before};const calls=[],reports=[];
 const run=createPublicationSequence({
  observe:async()=>{calls.push('read');return {...state,cron:[...state.cron]};},
  authorizeMutation:async phase=>{calls.push('authorize-'+phase);if(phase===deny)throw Error('denied');},
  putSchedules:async body=>{calls.push('cron');assert.deepEqual(body,cron.map(x=>({cron:x})));if(throwCron)throw Error('connection');state.cron=badCron?[cron[0]]:[...cron].reverse();return cronAck;},
  postSubdomain:async body=>{calls.push('open');assert.deepEqual(body,{enabled:true,previews_enabled:false});if(throwOpen)throw Error('connection');state.publicEnabled=true;state.previewEnabled=badOpen;return openAck;},
  report:(name,value)=>reports.push({name,value})
 });
 return {run,calls,reports};
}
async function main(){
 let h=harness(),result=await h.run();
 assert.deepEqual(h.calls,['read','authorize-cron','cron','read','authorize-open','open','read']);
 assert.equal(result.state,'surface-configured');assert.equal(result.configurationWrites,2);
 assert.equal(result.healthVerified,false);assert.equal(result.lineCutoverVerified,false);assert.equal(result.scheduledExecutionVerified,false);
 await assert.rejects(h.run,/REPLAY/);
 for(const before of [
  {worker:'stage'},{appRevision:'wrong'},{database:pins.sourceDb},{version:8},{versionCount:9},{deploymentCount:8},
  {versionHash:'wrong'},{deploymentHash:'wrong'},{percentage:50},{publicEnabled:true},{previewEnabled:true},
  {isolated:false},{bindingsVerified:false},{cron:[cron[0]]},{cron:[...cron]},{cron:['* * * * *']}
 ]){
  h=harness({before});await assert.rejects(h.run,/WITNESS/);assert.deepEqual(h.calls,['read']);
 }
 h=harness({deny:'cron'});await assert.rejects(h.run,/denied/);assert.deepEqual(h.calls,['read','authorize-cron']);
 for(const options of [{badCron:true},{cronAck:false},{throwCron:true}]){
  h=harness(options);await assert.rejects(h.run,/RESULT_UNKNOWN_NO_RETRY/);
  assert.equal(h.calls.filter(x=>x==='cron').length,1);assert(!h.calls.includes('open'));
  await assert.rejects(h.run,/REPLAY/);
 }
 h=harness({deny:'open'});await assert.rejects(h.run,/PARTIAL_CRON_VERIFIED_NO_RETRY/);assert(!h.calls.includes('open'));
 for(const options of [{badOpen:true},{openAck:false},{throwOpen:true}]){
  h=harness(options);await assert.rejects(h.run,/RESULT_UNKNOWN_NO_RETRY/);
  assert.equal(h.calls.filter(x=>x==='cron').length,1);assert.equal(h.calls.filter(x=>x==='open').length,1);
  await assert.rejects(h.run,/REPLAY/);
 }
 assert.throws(()=>assertSurface({...closed(),cron:[cron[0],cron[0]]},{publicEnabled:false,cronEnabled:true}),/WITNESS/);
 await assert.rejects(observeV9Surface({account:'5817f07a73dbb56011012074ce1b11c5',get:async()=>{throw Error('must not read');}}),/CONFIG/);
 console.log('PRODUCTION_RELEASE_SURFACE_OFFLINE_OK: fixed V9 order, exact payloads, precondition rejection, partial/unknown stop, replay rejection; no real API');
}
main().catch(e=>{console.error(e);process.exitCode=1});
