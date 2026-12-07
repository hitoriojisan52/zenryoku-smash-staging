'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const {prepare,initialize,restStatement,verifyTarget,account,workerId,databaseId}=require('../scripts/shared-role-isolated-initialize.cjs');
const {localBatch,NAME,DBNAME}=require('../scripts/shared-role-isolated-fixture.cjs');
const root=path.resolve(__dirname,'..'),revision='a'.repeat(40),token='b'.repeat(40),now=Date.parse('2026-12-06T09:57:00Z');
const worker={id:workerId,name:NAME,deployed_on:null,logpush:false,observability:{enabled:false,logs:{enabled:false},traces:{enabled:false}},subdomain:{enabled:false,previews_enabled:false},tail_consumers:[],tags:['zs-shared-role-isolated-20261206'],references:{dispatch_namespace_outbounds:[],domains:[],durable_objects:[],queues:[],workers:[]}};
const database={uuid:databaseId,name:DBNAME},base='https://api.cloudflare.com/client/v4/accounts/'+account;
assert.deepEqual(restStatement({sql:'INSERT INTO "a" ("x","y") VALUES (?,?)',params:[null,2]}),{sql:'INSERT INTO "a" ("x","y") VALUES (NULL,?)',params:['2']});
assert.throws(()=>restStatement({sql:'SELECT ?',params:[null]}),/NULL_PARAM/);
assert.throws(()=>verifyTarget({...worker,id:'a'.repeat(32)},database),/WORKER_TARGET/);
(async()=>{
 const plan=await prepare(root,revision);assert.ok(plan.statements>1);assert.ok(plan.body.batch.every(x=>x.params.every(v=>typeof v==='string')));
 async function run(mode,extra={}){
  const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
  if(mode==='nonempty')db.exec('CREATE TABLE unrelated(x)');
  const calls=[],events=[];
  const fetcher=async(url,o)=>{
   assert.equal(o.headers.authorization,'Bearer '+token);assert.equal(o.redirect,'manual');calls.push([o.method,url]);
   const response=(result,errors=[])=>Response.json({success:true,errors,result});
   if(url===base+'/workers/workers/'+workerId)return response(mode==='public'?{...worker,subdomain:{enabled:true,previews_enabled:false}}:worker,null);
   if(url===base+'/d1/database/'+databaseId)return response(database);
   if(url.endsWith('/graphql'))return Response.json({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:mode==='noData'?[]:[{dimensions:{date:'2026-12-06'},sum:{rowsRead:62,rowsWritten:5}}]}]}}});
   assert.equal(url,base+'/d1/database/'+databaseId+'/query');assert.equal(o.method,'POST');
   const body=JSON.parse(o.body),statements=body.batch||[body];
   if(statements.length===plan.statements&&mode==='lostAck'){localBatch(db,statements);throw Error('lost');}
   const r=[];db.exec('BEGIN');
   try{for(const x of statements){const result=db.prepare(x.sql).all(...x.params).map(v=>({...v}));r.push({success:true,results:result,meta:{rows_read:1,rows_written:0}})}db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
   if(statements.length===plan.statements){r[0].meta.rows_written=40;if(mode==='badMeta')delete r[0].meta.rows_written}
   if(statements.length===2&&mode==='postMismatch')r[1].results[0].opening=0;
   return response(r);
  };
  try{const result=await initialize({root,revision,token,accountId:account,freeConfirmed:true,proveCurrent:async()=>true,fetcher,clock:()=>now,emit:x=>events.push(x),...extra});return {result,calls,events}}catch(error){return {error,calls,events}}finally{db.close()}
 }
 const ok=await run('ok');assert.ifError(ok.error);assert.equal(ok.result.initialized,true);assert.equal(ok.result.readbackVerified,true);assert.equal(ok.result.deploymentAllowed,false);assert.equal(ok.events.length,1);assert.equal(ok.events[0].bodyDigest,plan.bodyDigest);
 for(const [mode,pattern,n] of [['public',/WORKER_TARGET/,0],['noData',/NO_DATA/,0],['nonempty',/NOT_EMPTY/,1],['lostAck',/RECONCILE/,2],['badMeta',/METADATA/,2],['postMismatch',/POSTIMAGE/,3]]){
  const x=await run(mode);assert.match(x.error?.message||'',pattern);assert.equal(x.calls.filter(c=>c[1].endsWith('/query')).length,n);
 }
 const scope=await run('ok',{accountId:'0'.repeat(32)});assert.match(scope.error?.message||'',/SCOPE/);assert.equal(scope.calls.length,0);
 console.log('GEN184 fixed new IDs only, REST-param full fixture replay, empty guard, single mutation, no retry, postimage proof PASS (mock transport)');
})().catch(e=>{console.error(e);process.exitCode=1});
