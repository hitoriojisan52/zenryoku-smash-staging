'use strict';
const assert=require('node:assert/strict');
const {run,WORKER,DB}=require('../scripts/app-native-production-empty-resources.cjs');
async function exercise(assert,run,WORKER,DB){
 const env={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:'a'.repeat(40),ZS_APP_PROD_EXPECTED_SHA:'a'.repeat(40),ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ACCOUNT_ID:'b'.repeat(32),ZS_APP_PROD_BOOTSTRAP_TOKEN:'fixture-only-not-a-secret',ZS_APP_PROD_EMPTY_APPROVAL:'20261202-prd-empty-only'};
 const w={name:WORKER,id:'c'.repeat(32),deployed_on:null,subdomain:{enabled:false,previews_enabled:false}},d={name:DB,uuid:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'};
 function fixture({initialWorkers=[],initialDbs=[],incomplete=false,unknown=false,publicWorker=false,stale=false,initialSubdomain='fixture',brandReadError=false,brandUnknown=false,brandMismatch=false,missingPage=false,dbTables=0,dbMismatch=false,unregisteredStatus=404,unregisteredCode=10007,extraError=false,postPutMissing=false}={}){
  let workers=[...initialWorkers],databases=[...initialDbs],calls=[],proofs=0,subdomain=initialSubdomain;
  const fetcher=async(url,o)=>{
   const path=url.split('/accounts/'+env.ZS_APP_PROD_ACCOUNT_ID)[1];calls.push([o.method,path,o.body?JSON.parse(o.body):null]);
   let result;
   if(o.method==='GET'&&path==='/workers/subdomain'){if(brandReadError)throw Error('fixture unavailable');if(subdomain===null||postPutMissing&&calls.some(x=>x[0]==='PUT'))return {ok:false,status:unregisteredStatus,redirected:false,json:async()=>({success:false,errors:[{code:unregisteredCode,message:'fixture private text'},...(extraError?[{code:10000}]:[])]})};result={subdomain};}
   else if(o.method==='PUT'&&path==='/workers/subdomain'){subdomain=brandMismatch?'other':'zensuma';if(brandUnknown)throw Error('fixture lost brand response');result={subdomain};}
   else if(o.method==='GET'&&path.startsWith('/workers/workers?'))result=workers;
   else if(o.method==='GET'&&path.startsWith('/d1/database?'))result=databases;
   else if(o.method==='GET'&&path==='/workers/workers/'+w.id)result=workers[0];
   else if(o.method==='GET'&&path==='/d1/database/'+d.uuid)result={...databases[0],...(dbMismatch?{uuid:'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'}:{}),num_tables:dbTables};
   else if(o.method==='POST'&&path==='/workers/workers'){workers.push(publicWorker?{...w,subdomain:{enabled:true,previews_enabled:false}}:w);if(unknown)throw Error('fixture lost response');result=workers[0];}
   else if(o.method==='POST'&&path==='/d1/database'){databases.push(d);result=d;}
   else throw Error('unexpected request');
   return {ok:true,redirected:false,json:async()=>({success:true,result,...(Array.isArray(result)?{result_info:{page:1,count:result.length,total_count:missingPage?undefined:incomplete?101:result.length}}:{})})};
  };
  return {calls,options:{fetcher,proveMain:async()=>!stale||++proofs<2,signalFactory:()=>null}};
 }
 const rejects=async(f,code)=>assert.rejects(f,new RegExp(code));
 const a=fixture();assert.deepEqual(await run(env,'create',a.options),{workers:1,databases:1,targetWorker:1,targetDatabase:1,closedWorker:true});
 assert.equal(a.calls.filter(x=>x[0]==='POST').length,2);
 assert.deepEqual(a.calls.filter(x=>x[0]==='PUT'),[['PUT','/workers/subdomain',{subdomain:'zensuma'}]]);
 assert(a.calls.findIndex(x=>x[0]==='PUT')<a.calls.findIndex(x=>x[0]==='POST'));
 const ready=fixture({initialSubdomain:'zensuma'});await run(env,'create',ready.options);assert.equal(ready.calls.filter(x=>x[0]==='PUT').length,0);
 const lost=fixture({brandUnknown:true});await rejects(()=>run(env,'create',lost.options),'RESULT_UNKNOWN');assert.equal(lost.calls.filter(x=>x[0]==='PUT').length,1);assert.equal(lost.calls.filter(x=>x[0]==='POST').length,0);assert.equal((await run(env,'inspect',lost.options)).brandReady,true);
 const wrong=fixture({brandMismatch:true});await rejects(()=>run(env,'create',wrong.options),'SUBDOMAIN_RESULT_UNKNOWN');assert.equal(wrong.calls.filter(x=>x[0]==='POST').length,0);
 const unavailable=fixture({brandReadError:true});await rejects(()=>run(env,'create',unavailable.options),'METADATA_UNAVAILABLE');assert(unavailable.calls.every(x=>x[0]==='GET'));
 for(const status of [400,404]){
  const fresh=fixture({initialSubdomain:null,unregisteredStatus:status});assert.equal((await run(env,'create',fresh.options)).closedWorker,true);assert.equal(fresh.calls.filter(x=>x[0]==='PUT').length,1);
 }
 const readonly=fixture({initialSubdomain:null});assert.equal((await run(env,'inspect',readonly.options)).brandReady,false);assert(readonly.calls.every(x=>x[0]==='GET'));
 for(const cfg of [{unregisteredStatus:403},{unregisteredStatus:500},{unregisteredCode:10000},{extraError:true}]){
  const denied=fixture({initialSubdomain:null,...cfg});await rejects(()=>run(env,'create',denied.options),'METADATA_UNAVAILABLE');assert(denied.calls.every(x=>x[0]==='GET'));
 }
 const stillMissing=fixture({initialSubdomain:null,postPutMissing:true});await rejects(()=>run(env,'create',stillMissing.options),'METADATA_UNAVAILABLE');assert.equal(stillMissing.calls.filter(x=>x[0]==='PUT').length,1);assert.equal(stillMissing.calls.filter(x=>x[0]==='POST').length,0);
 const old=fixture();await rejects(()=>run({...env,ZS_APP_PROD_EMPTY_APPROVAL:'20261201-empty-only'},'create',old.options),'APPROVAL');assert.equal(old.calls.length,0);
 const obsolete=fixture();await rejects(()=>run({...env,ZS_APP_PROD_EMPTY_APPROVAL:'20261202-brand-empty-only'},'create',obsolete.options),'APPROVAL');assert.equal(obsolete.calls.length,0);
 assert.equal(WORKER,'zenryoku-smash-app-prd');
 assert.equal(a.calls.find(x=>x[0]==='POST')[2].name,'zenryoku-smash-app-prd');
 assert.deepEqual(a.calls.find(x=>x[0]==='POST')[2].subdomain,{enabled:false,previews_enabled:false});
 assert(a.calls.every(x=>!x[1].includes('/query')&&!x[1].includes('/deployments')&&!x[1].includes('/scripts')));
 const b=fixture({initialWorkers:[w]});await rejects(()=>run(env,'create',b.options),'EXISTING_RESOURCES');assert.equal(b.calls.filter(x=>x[0]==='POST').length,0);
 const c=fixture({initialDbs:[d]});await rejects(()=>run(env,'create',c.options),'EXISTING_RESOURCES');assert.equal(c.calls.filter(x=>x[0]==='POST').length,0);
 const i=fixture({initialWorkers:[w],initialDbs:[d]});assert.equal((await run(env,'inspect',i.options)).closedWorker,true);assert(i.calls.every(x=>x[0]==='GET'));
 const u=fixture({unknown:true});await rejects(()=>run(env,'create',u.options),'RESULT_UNKNOWN');assert.equal(u.calls.filter(x=>x[0]==='POST').length,1);assert.equal((await run(env,'inspect',u.options)).targetWorker,1);
 const z=fixture({publicWorker:true});await rejects(()=>run(env,'create',z.options),'WORKER_RESULT_UNKNOWN');assert.equal(z.calls.filter(x=>x[0]==='POST').length,1);
 const recovery=fixture({initialWorkers:[w],initialDbs:[d],initialSubdomain:'zensuma',missingPage:true});
 const recovered=await run(env,'inspect',recovery.options);
 assert.equal(recovered.inventoryComplete,false);assert.equal(recovered.workerVerified,true);assert.equal(recovered.databaseVerified,true);assert.equal(recovered.numTables,0);assert.equal(recovered.brandReady,true);assert(recovery.calls.every(x=>x[0]==='GET'));
 const mismatch=fixture({initialWorkers:[w],initialDbs:[d],initialSubdomain:'zensuma',dbMismatch:true});
 assert.equal((await run(env,'inspect',mismatch.options)).databaseVerified,false);assert(mismatch.calls.every(x=>x[0]==='GET'));
 const missing=fixture({initialWorkers:[w],initialDbs:[d],initialSubdomain:'zensuma',dbTables:undefined});
 assert.equal((await run(env,'inspect',missing.options)).databaseVerified,true);
 const p=fixture({incomplete:true});await rejects(()=>run(env,'create',p.options),'INVENTORY_INCOMPLETE');assert(p.calls.every(x=>x[0]==='GET'));
 const s=fixture({stale:true});await rejects(()=>run(env,'create',s.options),'MAIN_CHANGED');assert(s.calls.every(x=>x[0]==='GET'));
 for(const [key,value] of Object.entries({GITHUB_RUN_ATTEMPT:'2',GITHUB_REF:'refs/heads/stale',GITHUB_EVENT_NAME:'push',ZS_APP_PROD_EXPECTED_SHA:'f'.repeat(40),ZS_APP_PROD_FREE_CONFIRMED:'false',ZS_APP_PROD_SCOPE_CONFIRMED:'false',ZS_APP_PROD_EMPTY_APPROVAL:'',ZS_APP_PROD_ACCOUNT_ID:'wrong'})){
  const t=fixture();await assert.rejects(()=>run({...env,[key]:value},'create',t.options),/PRODUCTION_EMPTY_NO_GO/);assert.equal(t.calls.length,0,key);
 }
}
if(require.main===module)exercise(assert,run,WORKER,DB).then(()=>console.log('Production empty resources: mock create/inspect, no overwrite, unknown result, closed routes, stale main and approval gates PASS')).catch(e=>{console.error(e);process.exitCode=1});
module.exports=exercise;
