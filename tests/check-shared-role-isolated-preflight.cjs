'use strict';
const assert=require('node:assert/strict');
const {observe}=require('../scripts/shared-role-isolated-preflight.cjs');
const account='a'.repeat(32),revision='b'.repeat(40),token='c'.repeat(40),now=Date.parse('2026-12-06T09:00:00Z');
const response=(body,status=200)=>new Response(JSON.stringify(body),{status});
const make=(mode,calls)=>async(url,opts)=>{
 calls.push([url,opts.method]);
 assert.equal(opts.redirect,'manual');
 assert.equal(opts.headers.authorization,'Bearer '+token);
 if(url.endsWith('/graphql')){
  assert.equal(opts.method,'POST');assert.match(JSON.parse(opts.body).query,/d1AnalyticsAdaptiveGroups/);
  return response({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:mode==='noData'?[]:[{dimensions:{date:'2026-12-06'},sum:{rowsRead:100,rowsWritten:20}}]}]}}});
 }
 assert.equal(opts.method,'GET');
 assert.ok(url.startsWith('https://api.cloudflare.com/client/v4/accounts/'+account+'/'));
 if(mode==='denied')return response({},403);
 const isWorker=url.includes('/workers/workers?');
 const live=mode==='observedLive';
 const rows=live?(isWorker?Array.from({length:9},(_,i)=>({id:(i+1).toString(16).padStart(32,'0'),name:'mock-worker-'+i})):Array.from({length:4},(_,i)=>({uuid:'aaaaaaaa-aaaa-aaaa-aaaa-'+(i+1).toString(16).padStart(12,'0'),name:'mock-db-'+i}))):isWorker?[{id:'d'.repeat(32),name:mode==='collision'?'zenryoku-smash-shared-role-isolated':'old'}]:[{uuid:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',name:'other'}];
 if(mode==='shape'&&isWorker)return response({success:true,errors:[],result:{unexpected:'DO_NOT_LOG_FIXTURE'},result_info:{}});
 if(mode==='error'&&isWorker)return response({success:true,errors:[{code:1001,message:'DO_NOT_LOG_FIXTURE'}],result:rows,result_info:{page:1,per_page:100,count:1,total_count:1}});
 return response({success:!(mode==='failedSuccess'&&isWorker),...(mode==='omittedErrors'?{}:{errors:(live&&isWorker||mode==='nullD1'&&!isWorker||mode==='failedSuccess'&&isWorker)?null:[]}),result:rows,result_info:{page:1,per_page:100,count:rows.length,total_count:mode==='badPage'?2:rows.length}});
};
(async()=>{
 for(const [mode,pattern] of [['denied',/ACCESS_DENIED/],['badPage',/PAGINATION/],['noData',/NO_DATA/],['collision',/ALREADY_EXISTS/]]){
  const calls=[];await assert.rejects(()=>observe({account,revision,token,clock:()=>now,fetcher:make(mode,calls)}),pattern);
  assert.ok(calls.every(x=>x[1]==='GET'||x[0].endsWith('/graphql')));
 }
 const calls=[],x=await observe({account,revision,token,clock:()=>now,fetcher:make('ok',calls)});
 assert.equal(calls.length,3);assert.equal(x.readOnly,true);assert.equal(x.freePlanProven,false);assert.equal(x.creationPermissionProven,false);assert.equal(x.deploymentAllowed,false);
 assert.ok(!JSON.stringify(x).includes(token));assert.ok(!JSON.stringify(x).includes(account));assert.equal(x.workerCount,1);
 for(const [mode,pattern] of [['shape',/WORKERS_RESULT/],['error',/WORKERS_ERRORS/],['nullD1',/D1_ERRORS/],['failedSuccess',/WORKERS_SUCCESS/]]){
  const calls=[],diagnostics=[];
  await assert.rejects(()=>observe({account,revision,token,clock:()=>now,fetcher:make(mode,calls),diagnostic:x=>diagnostics.push(x)}),pattern);
  assert.equal(calls.length,3);assert.ok(diagnostics.some(x=>x.kind==='D1'&&x.resultType==='array'));assert.ok(diagnostics.some(x=>x.kind==='QUOTA'&&x.withinReserve===true));
  const safe=JSON.stringify(diagnostics);for(const secret of [token,account,'DO_NOT_LOG_FIXTURE','other'])assert.ok(!safe.includes(secret));
 }
 const ok=await observe({account,revision,token,clock:()=>now,fetcher:make('omittedErrors',[])});assert.equal(ok.deploymentAllowed,false);
 const observed=await observe({account,revision,token,clock:()=>now,fetcher:make('observedLive',[])});
 assert.equal(observed.workerCount,9);assert.equal(observed.databaseCount,4);assert.equal(observed.deploymentAllowed,false);
 console.log('GEN183 live Worker null-error envelope 9/9 and D1 4/4, all prior fail-closed cases PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
