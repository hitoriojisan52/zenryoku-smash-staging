'use strict';
// End-to-end in-process provider protocol and 82-call smoke mock.
// SQLite fixture/rollback are real locally; all provider/telemetry/Worker IO fictional.
const assert=require('node:assert/strict'),path=require('node:path'),crypto=require('node:crypto'),{DatabaseSync}=require('node:sqlite'),p=require('./t01-transfer-provider-first-use.cjs'),g=require('./t01-transfer-smoke-gate.cjs'),{makeTransport}=require('./t01-transfer-provider-transport.cjs'),runner={...require('./t01-transfer-runner.cjs'),...require('./t01-transfer-provider-adapter.cjs')},{fake}=require('./test-transfer-runner.cjs');
const root=path.resolve(process.argv[2]??path.join(__dirname,'../root-src')),cfg=require(path.join(root,'scripts/t01-transfer-isolated-fixture.cjs'));
const source='// fictional mock bundle only: '+p.NAME,artifact={revision:p.CANDIDATE,source,bundleDigest:crypto.createHash('sha256').update(source).digest('hex'),fixture:p.compileFixture(cfg)};
const worker='a'.repeat(32),dbId='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',version='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',deployment='cccccccc-cccc-cccc-cccc-cccccccccccc',main='d'.repeat(40),start=Date.parse('2026-12-30T19:30:00Z'),iso=new Date(start).toISOString(),c={main,permit:'8239999999',runId:'52839999999',cf:'x'.repeat(40),gh:'y'.repeat(40),ro:'z'.repeat(40)};
const pins={origin:p.ORIGIN,worker:p.NAME,database:dbId,version,deployment,revision:p.CANDIDATE},scope={fixtureId:p.fixtureId,year:2027,isolated:true,noOutboundLine:true};
const empty=rows=>({page:1,per_page:100,count:rows.length,total_count:rows.length});
const reply=(result,info)=>Response.json({success:true,result,...(info?{result_info:info}:{})});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function trial(bad){
 const synth=fake(bad==='cpu'?'cpu':'pass',{pins,scope,now:start}),clock=synth.opts.clock,mutations=[],closed=[],ghReads=[],observations=new Set();let wc=false,dc=false,dep=false,vbody,checks=0,d1Checks=0;const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
 const workerData=()=>({...p.workerBody,id:worker,created_on:iso,deployed_on:dep?iso:null,references:{dispatch_namespace_outbounds:[],domains:[],durable_objects:[],queues:[],workers:[]}});
 const dbData=()=>({uuid:dbId,name:p.DBNAME,created_at:iso,file_size:4096});
 const cf=async(url,opt)=>{
  const u=new URL(url),m=opt.method,b=opt.body?JSON.parse(opt.body):null;
  if(u.hostname==='api.github.com'){
   const k=u.pathname.split('/repos/'+p.REPO+'/')[1];ghReads.push(k);
   if(k==='git/ref/heads/main')return Response.json({object:{sha:main}});
   if(k==='pulls/1282')return Response.json({number:1282,state:'open',draft:true,merged:false,head:{sha:p.CANDIDATE,repo:{id:p.REPO_ID}},base:{ref:'main',repo:{id:p.REPO_ID}}});
   throw Error('unexpected gh path');
  }
  assert.equal(u.hostname,'api.cloudflare.com');
  if(u.pathname==='/client/v4/graphql'){
   assert.equal(opt.headers.authorization,'Bearer '+c.ro);
   if(b.query.includes('EntryQuota')){d1Checks++;return Response.json({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:[{dimensions:{date:'2026-12-30'},sum:{rowsRead:d1Checks>1&&bad==='quota-late'?3500000:100,rowsWritten:100}}]}]}}});}
   return Response.json({data:{viewer:{accounts:[{workersInvocationsAdaptive:[{sum:{requests:100}}]}]}}});
  }
  if(u.pathname==='/client/v4/zones'){assert.equal(opt.headers.authorization,'Bearer '+c.cf);const rows=bad==='route'||bad==='route-late'&&dc?[{id:'e'.repeat(32),account:{id:p.ACCOUNT}}]:[];return reply(rows,{page:1,per_page:50,count:rows.length,total_count:rows.length});}
  if(u.pathname==='/client/v4/zones/'+'e'.repeat(32)+'/workers/routes')return reply([{id:'f'.repeat(32),pattern:'example.invalid/*',script:p.NAME}]);
  const a=u.pathname.split('/accounts/'+p.ACCOUNT)[1];assert.ok(a);
  if(a==='/observability/usage/limit'){assert.equal(opt.headers.authorization,'Bearer '+c.ro);return reply({plan:bad==='paid'?'paid':'free',status:'normal',sample_rate:1,limit:{daily:500000000,unit:'bytes'}});}
  if(a==='/workers/observability/usage'){assert.equal(opt.headers.authorization,'Bearer '+c.ro);return reply({events:0,breakdown:[]});}
  if(a==='/workers/observability/telemetry/query'){
   assert.equal(opt.headers.authorization,'Bearer '+c.ro);const events=[];
   for(const [t,v] of synth.traces)if(!observations.has(t)){events.push({dataset:'cloudflare-workers',$metadata:{service:p.NAME,type:'cf-worker-event'},$workers:{...v,eventType:'fetch'}});observations.add(t);}
   return reply({run:{accountId:p.ACCOUNT,dry:true,status:'COMPLETED'},statistics:{abr_level:1},events:{count:events.length,events}});
  }
  assert.equal(opt.headers.authorization,'Bearer '+c.cf);
  if(a==='/workers/workers'&&m==='GET'){const rows=bad==='exists'?[{id:worker,name:p.NAME}]:wc?[workerData()]:[];return reply(rows,empty(rows));}
  if(a==='/d1/database'&&m==='GET'){const rows=dc?[dbData()]:[];return reply(rows,empty(rows));}
  if(a==='/workers/workers'&&m==='POST'){mutations.push('worker');wc=true;if(bad==='lost')throw Error('unknown result');if(bad==='worker-huge')return reply({...workerData(),padding:'x'.repeat(300000)});return reply(workerData());}
  if(a==='/workers/workers/'+worker)return reply(workerData());
  if(a==='/d1/database'&&m==='POST'){mutations.push('db');dc=true;return reply(dbData());}
  if(a==='/d1/database/'+dbId)return reply(dbData());
  if(a==='/d1/database/'+dbId+'/query'&&m==='POST'){
   if(dep&&same(b.batch,runner.snapshotPlan(p.fixtureId).map(x=>({sql:x.sql,params:x.params.map(String)})))){
    const s=await synth.opts.readFixed();return reply(runner.snapshotPlan(p.fixtureId).map(x=>({success:true,results:s[x.name],meta:{rows_read:1,rows_written:0}})));
   }
   const plan=b.batch,write=plan.some(x=>!/^SELECT /.test(x.sql));
   if(write)mutations.push(plan[0].sql.includes('rollback_probe')?'probe':'init');
   sql.exec('BEGIN');let out=[];
   try{for(const x of plan){const st=sql.prepare(x.sql),rows=st.columns().length?st.all(...x.params):(st.run(...x.params),[]);out.push({success:true,results:rows,meta:{rows_read:1,rows_written:write?1:0}});}sql.exec('COMMIT');}
   catch(err){sql.exec('ROLLBACK');if(plan[0].sql.includes('rollback_probe'))return Response.json({success:false,...(bad==='probe-huge'?{padding:'x'.repeat(300000)}:{}),errors:[{code:7500,message:'CHECK constraint failed: t01_rollback_guard'}]},{status:400});throw err;}
   return reply(out);
  }
  if(a==='/workers/workers/'+worker+'/versions'&&m==='GET')return reply([],empty([]));
  if(a==='/workers/workers/'+worker+'/versions'&&m==='POST'){mutations.push('deploy');vbody=b;dep=true;return reply({id:version});}
  if(a==='/workers/workers/'+worker+'/versions/'+version)return reply({...vbody,id:version,urls:[]});
  if(a==='/workers/scripts/'+p.NAME+'/deployments')return reply({deployments:[{id:deployment,versions:[{version_id:version,percentage:100}]}]});
  if(a==='/workers/scripts/'+p.NAME+'/schedules')return reply({schedules:[]});
  if(a==='/workers/domains')return reply([]);
  if(a==='/workers/scripts/'+p.NAME+'/subdomain')return reply({enabled:false,previews_enabled:false});
  throw Error('unexpected provider endpoint '+a);
 };
 const api=makeTransport(c,artifact,runner,cf,clock,async()=>{checks++;return bad!=='gate';});
 const proxyFactory=async(o,opts)=>{
  assert.equal(opts.versionPin,version);
  return {dispose:async()=>closed.push(true),env:{T01_TARGET:{fetch:async(url,o)=>{
   const traceId=o.headers.get('x-zs-t01-trace'),r=await synth.opts.request({path:new URL(url).pathname,method:o.method,traceId,role:'admin',body:o.body===undefined?undefined:JSON.parse(o.body)});
   const h=new Headers({'x-zs-t01-trace':traceId});for(const cookie of r.cookies)h.append('set-cookie',cookie);return new Response(JSON.stringify({ok:true,data:r.data}),{status:200,headers:h});
  }}}};
 };
 const args={c,artifact,root,runtime:'/tmp/not-used',fetcher:api,clock,wait:async ms=>synth.advance(ms),proveCurrent:async()=>true,quota:require(path.join(root,'scripts/d1-quota-preflight.cjs')).checkQuota,workerQuota:require(path.join(root,'scripts/shared-worker-analytics.cjs')).checkWorkerAnalytics,proxyFactory,runner,verifyGate:api.verifyGate};
 try{
  const r=await p.runProvider(args);assert.equal(bad,null);assert.equal(r.requests,82);assert.equal(r.pdfSmokePassed,true);assert.equal(r.full21CasePassed,false);assert.equal(r.quotaFinalized,false);assert.equal(r.quotaCheckpoint,'LAGGING_OR_UNPROVEN');assert.deepEqual(mutations,['worker','db','probe','init','deploy']);assert.equal(checks,2);assert.equal(closed.length,1);assert.equal(synth.stats().commits,1);
 }catch(err){
  if(!bad)throw err;
  assert.deepEqual(mutations,['lost','worker-huge'].includes(bad)?['worker']:bad==='probe-huge'?['worker','db','probe']:bad==='route-late'?['worker','db','probe','init']:['cpu','quota-late'].includes(bad)?['worker','db','probe','init','deploy']:[],bad+': '+err.message);
  if(bad==='cpu')assert.equal(synth.stats().commits,0);
  if(bad==='quota-late')assert.equal(synth.stats().n,0);
  if(['lost','worker-huge'].includes(bad))await assert.rejects(()=>api('https://api.cloudflare.com/client/v4/accounts/'+p.ACCOUNT+'/workers/workers',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+c.cf},body:JSON.stringify(p.workerBody)}),/STOP/);
 }finally{sql.close();}
}
(async()=>{for(const bad of [null,'gate','paid','exists','route','route-late','lost','worker-huge','probe-huge','quota-late','cpu'])await trial(bad);console.log('PASS: integrated first-use and 82-call synthetic provider protocol, real local fixture/rollback, gated exact new target, old target not modified, no resend.');})().catch(e=>{console.error(e);process.exitCode=1;});
