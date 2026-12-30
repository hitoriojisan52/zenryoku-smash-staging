'use strict';
const a=require('node:assert/strict'),{instrumentRunner}=require('../scripts/t01-runner-observation.cjs');
(async()=>{
 const markers=[];let dispatch=0,disposed=0;
 const r={async runIsolated(opts){await opts.proveTarget({});const proxy=await opts.getPlatformProxy({});try{await opts.readFixed([{}],{});const response=await proxy.env.T01_TARGET.fetch('secret-url',{body:'secret-payload'});if(response.status!==200)throw Error('T01_ISOLATED_RESPONSE');return {passed:true};}finally{await proxy.dispose();}}};
 const args={proveTarget:async()=>({}),readFixed:async()=>({}),getPlatformProxy:async()=>({env:{T01_TARGET:{fetch:async()=>{dispatch++;return new Response('secret-response',{status:403,headers:{'x-zs-t01-trace':'secret-trace'}})}}},dispose:async()=>{disposed++;throw Error('secret-cleanup')}})};
 await a.rejects(()=>instrumentRunner(r,x=>markers.push(x)).runIsolated(args),/T01_ISOLATED_RESPONSE/);
 a.equal(dispatch,1);a.equal(disposed,1);a.equal(markers.at(-1).code,'T01_ISOLATED_RESPONSE');a.equal(markers.at(-1).cleanupFailure,true);a.equal(markers.at(-1).retryAllowed,false);a.equal(JSON.stringify(markers).includes('secret'),false);
 a.equal(markers.filter(x=>x.name==='APP_DISPATCH_INTENT').length,1);
 markers.length=0;
 await a.rejects(()=>instrumentRunner(r,x=>markers.push(x)).runIsolated({...args,readFixed:async()=>{throw Error('T01_ISOLATED_FIXTURE_SNAPSHOT')}}),/T01_ISOLATED_FIXTURE_SNAPSHOT/);
 a.equal(dispatch,1);a.equal(markers.at(-1).stage,'SNAPSHOT_BEGIN');a.equal(markers.at(-1).dispatches,0);
 markers.length=0;
 await a.rejects(()=>instrumentRunner(r,x=>markers.push(x)).runIsolated({...args,getPlatformProxy:async()=>({env:{T01_TARGET:{fetch:async()=>{throw Error('secret-unknown')}}},dispose:async()=>{}})}),/secret-unknown/);
 a.equal(markers.find(x=>x.phase==='APP_RESPONSE_UNKNOWN').retryAllowed,false);a.equal(JSON.stringify(markers).includes('secret'),false);
 console.log('T01 runner observation mock PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
