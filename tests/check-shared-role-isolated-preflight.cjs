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
 const rows=isWorker?[{id:'d'.repeat(32),name:mode==='collision'?'zenryoku-smash-shared-role-isolated':'old'}]:[{uuid:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',name:'other'}];
 return response({success:true,errors:[],result:rows,result_info:{page:1,per_page:100,count:1,total_count:mode==='badPage'?2:1}});
};
(async()=>{
 for(const [mode,pattern] of [['denied',/ACCESS_DENIED/],['badPage',/PAGINATION/],['noData',/NO_DATA/],['collision',/ALREADY_EXISTS/]]){
  const calls=[];await assert.rejects(()=>observe({account,revision,token,clock:()=>now,fetcher:make(mode,calls)}),pattern);
  assert.ok(calls.every(x=>x[1]==='GET'||x[0].endsWith('/graphql')));
 }
 const calls=[],x=await observe({account,revision,token,clock:()=>now,fetcher:make('ok',calls)});
 assert.equal(calls.length,3);assert.equal(x.readOnly,true);assert.equal(x.freePlanProven,false);assert.equal(x.creationPermissionProven,false);assert.equal(x.deploymentAllowed,false);
 assert.ok(!JSON.stringify(x).includes(token));assert.ok(!JSON.stringify(x).includes(account));assert.equal(x.workerCount,1);
 console.log('GEN180 main-only read-only transport, strict pagination, quota NO_DATA, collision, no write or secret output PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
