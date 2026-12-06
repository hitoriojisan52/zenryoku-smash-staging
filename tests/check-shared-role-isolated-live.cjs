'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),{DatabaseSync}=require('node:sqlite');
const {run,validateArtifact,assertExecution,CANDIDATE,account,workerId,databaseId}=require('../scripts/shared-role-isolated-live.cjs');
const raw=fs.readFileSync(process.argv[2]),artifact=JSON.parse(raw),digest=crypto.createHash('sha256').update(raw).digest('hex');
const token='a'.repeat(40),mainRevision='b'.repeat(40),now=Date.parse('2026-12-06T10:00:00Z'),base='https://api.cloudflare.com/client/v4/accounts/'+account;
const worker={id:workerId,name:'zenryoku-smash-shared-role-isolated',deployed_on:null,logpush:false,observability:{enabled:false,logs:{enabled:false},traces:{enabled:false}},subdomain:{enabled:false,previews_enabled:false},tail_consumers:[],tags:['zs-shared-role-isolated-20261206'],references:{dispatch_namespace_outbounds:[],domains:[],durable_objects:[],queues:[],workers:[]}};
const database={uuid:databaseId,name:'zenryoku-smash-shared-role-isolated-d1'};
assert.equal(artifact.revision,CANDIDATE);
assert.doesNotThrow(()=>validateArtifact(artifact,digest,raw));
assert.throws(()=>validateArtifact(artifact,'0'.repeat(64),raw),/ARTIFACT/);
assert.throws(()=>assertExecution({}),/EXECUTION/);
async function simulate(mode){
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');if(mode==='nonempty')db.exec('CREATE TABLE unrelated(x)');
 const calls=[];
 const fetcher=async(url,o)=>{
  calls.push([url,o.method]);assert.equal(o.headers.authorization,'Bearer '+token);
  const res=(result,errors=[])=>Response.json({success:true,errors,result});
  if(url===base+'/workers/workers/'+workerId)return res(mode==='public'?{...worker,subdomain:{enabled:true,previews_enabled:false}}:worker,null);
  if(url===base+'/d1/database/'+databaseId)return res(database);
  if(url.endsWith('/graphql'))return Response.json({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:mode==='noData'?[]:[{dimensions:{date:'2026-12-06'},sum:{rowsRead:62,rowsWritten:5}}]}]}}});
  assert.equal(url,base+'/d1/database/'+databaseId+'/query');assert.equal(o.method,'POST');const body=JSON.parse(o.body),batch=body.batch||[body],result=[];
  db.exec('BEGIN');try{for(const x of batch)result.push({success:true,results:db.prepare(x.sql).all(...x.params),meta:{rows_read:1,rows_written:0}});db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
  if(batch.length===artifact.fixture.statements&&mode==='lost')throw Error('lost ACK');
  if(batch.length===2&&mode==='badPost')result[1].results[0].opening=0;
  return res(result);
 };
 try{return {result:await run({artifact,raw,artifactDigest:digest,mainRevision,token,accountId:account,freeConfirmed:true,proveCurrent:async()=>true,fetcher,clock:()=>now}),calls}}catch(error){return {error,calls}}finally{db.close()}
}
(async()=>{
 const ok=await simulate('ok');assert.ifError(ok.error);assert.equal(ok.result.initialized,true);assert.equal(ok.result.deploymentAllowed,false);
 for(const [mode,pattern,n] of [['public',/WORKER_TARGET/,0],['noData',/NO_DATA/,0],['nonempty',/NOT_EMPTY/,1],['lost',/RECONCILE/,2],['badPost',/POSTIMAGE/,3]]){
  const x=await simulate(mode);assert.match(x.error?.message||'',pattern);assert.equal(x.calls.filter(c=>c[0].endsWith('/query')).length,n);
 }
 console.log('GEN185 pinned candidate artifact + trusted main-only initializer + no retry PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
