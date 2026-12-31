'use strict';
// Complete mock transport; no network. Reads exact locally rebuilt historical bundle bytes.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto'),p=require('./migration-provider.cjs'),old=require('../t01-transfer-retained/old-stop-proof.cjs'),second=require('../t01-transfer-history/second-stop-proof.cjs'),third=require('../t01-transfer-cold-smoke/third-stop-proof.cjs'),fourth=require('../t01-transfer-begin-smoke/fourth-stop-proof.cjs'),fifth=require('../t01-transfer-sixth-smoke/fifth-stop-proof.cjs'),sixth=require('../t01-transfer-seventh-smoke/sixth-stop-proof.cjs'),seventh=require('../t01-transfer-business-diagnostic/seventh-stop-proof.cjs'),eighth=require('../t01-transfer-business-linear/eighth-stop-proof.cjs'),ninth=require('../t01-transfer-business-tenth/ninth-stop-proof.cjs'),ten=require('./tenth-stop-proof.cjs'),migration=require('./migration-plan.cjs'),{makeTransport}=require('./migration-transport.cjs'),{fixture}=require('./mock-fixture.cjs');
const root=path.resolve(process.argv[2]??path.join(__dirname,'../../candidate')),hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const oldSource=fs.readFileSync(process.argv[3],'utf8');
assert.equal(hash(oldSource),old.OLD.bundle);
const retainedSource=fs.readFileSync(process.argv[4],'utf8');assert.equal(hash(retainedSource),second.SECOND.bundle);
const fourthSource=fs.readFileSync(process.argv[5],'utf8');assert.equal(hash(fourthSource),fourth.FOURTH.bundle);
const fifthSource=fs.readFileSync(process.argv[6],'utf8');assert.equal(hash(fifthSource),require('../t01-transfer-begin-smoke/t01-transfer-cold-provider.cjs').PINNED_BUNDLE);
const sixthSource=fs.readFileSync(process.argv[7],'utf8');assert.equal(hash(sixthSource),sixth.SIX.bundle);
const seventhSource=fs.readFileSync(process.argv[8],'utf8');assert.equal(hash(seventhSource),seventh.SEVEN.bundle);
const eighthSource=fs.readFileSync(process.argv[9],'utf8');assert.equal(hash(eighthSource),eighth.EIGHT.bundle);
const ninthSource=fs.readFileSync(process.argv[10],'utf8');assert.equal(hash(ninthSource),ninth.NINE.bundle);
const tenthSource=fs.readFileSync(process.argv[11],'utf8');assert.equal(hash(tenthSource),ten.TEN.bundle);
const worker=old.OLD.worker,dbId=old.OLD.database,main='d'.repeat(40),secondDep=third.prior[1].deployment,start=Date.parse('2026-12-31T01:00:00Z'),iso=new Date(start).toISOString(),c={mode:'mock',main,permit:'8249999999',runId:'52889999999',cf:'x'.repeat(40),gh:'y'.repeat(40),ro:'z'.repeat(40)};
const empty=rows=>({page:1,per_page:100,count:rows.length,total_count:rows.length});
const reply=(result,info)=>Response.json({success:true,result,...(info?{result_info:info}:{})});const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function trial(bad){let now=start,dep=false,d1Checks=0,checks=0,mutations=[],wireBody;const clock=()=>now,sql=fixture();
 const workerData=()=>({...p.workerBody,id:worker,created_on:'2026-12-30T19:37:34Z',deployed_on:dep?iso:'2026-12-30T19:37:40Z',references:{dispatch_namespace_outbounds:[],domains:[],durable_objects:[],queues:[],workers:[]}});
 const dbData=()=>({uuid:dbId,name:p.DBNAME,created_at:'2026-12-30T19:37:35Z',file_size:4096});
 const oldVersion=()=>({id:old.OLD.version,main_module:'worker.mjs',compatibility_date:'2026-11-24',urls:[],modules:[{name:'worker.mjs',content_type:'application/javascript+module',content_base64:Buffer.from(oldSource).toString('base64')}],bindings:p.bindings(dbId,{T01_GATE:'masked',T01_AUTH:'masked',T01_AUDIT:'masked'},bad==='expiry'?start+100000:old.OLD.end-2000)});
 const secondVersion=()=>({id:second.SECOND.version,main_module:'worker.mjs',compatibility_date:'2026-11-24',urls:[],modules:[{name:'worker.mjs',content_type:'application/javascript+module',content_base64:Buffer.from(retainedSource).toString('base64')}],bindings:p.bindings(dbId,{T01_GATE:'masked',T01_AUTH:'masked',T01_AUDIT:'masked'},bad==='expiry'?start+100000:second.SECOND.end-2000)});
 const thirdVersion=()=>({...secondVersion(),id:third.THIRD.version,bindings:p.bindings(dbId,{T01_GATE:'masked',T01_AUTH:'masked',T01_AUDIT:'masked'},bad==='third-expiry'?start+100000:third.THIRD.end-2000)});
 const fourthVersion=()=>({...thirdVersion(),id:fourth.FOURTH.version,modules:[{name:'worker.mjs',content_type:'application/javascript+module',content_base64:Buffer.from(fourthSource).toString('base64')}],bindings:p.bindings(dbId,{T01_GATE:'masked',T01_AUTH:'masked',T01_AUDIT:'masked'},bad==='fourth-expiry'?start+100000:fourth.FOURTH.end-5000)});
 const fifthVersion=()=>({...fourthVersion(),id:fifth.F.version,modules:[{name:'worker.mjs',content_type:'application/javascript+module',content_base64:Buffer.from(fifthSource).toString('base64')}],bindings:p.bindings(dbId,{T01_GATE:'masked',T01_AUTH:'masked',T01_AUDIT:'masked'},fifth.F.end-5000)});
 const sixthVersion=()=>({...fifthVersion(),id:sixth.SIX.version,modules:[{name:'worker.mjs',content_type:'application/javascript+module',content_base64:Buffer.from(sixthSource).toString('base64')}],bindings:p.bindings(dbId,{T01_GATE:'masked',T01_AUTH:'masked',T01_AUDIT:'masked'},sixth.SIX.end-5000)});
 const seventhVersion=()=>({...sixthVersion(),id:seventh.SEVEN.version,modules:[{name:'worker.mjs',content_type:'application/javascript+module',content_base64:Buffer.from(seventhSource).toString('base64')}],bindings:p.bindings(dbId,{T01_GATE:'masked',T01_AUTH:'masked',T01_AUDIT:'masked'},seventh.SEVEN.end-5000)});
 const eighthVersion=()=>({...seventhVersion(),id:eighth.EIGHT.version,modules:[{name:'worker.mjs',content_type:'application/javascript+module',content_base64:Buffer.from(eighthSource).toString('base64')}],bindings:p.bindings(dbId,{T01_GATE:'masked',T01_AUTH:'masked',T01_AUDIT:'masked'},eighth.EIGHT.end-5000)});
 const ninthVersion=()=>({...eighthVersion(),id:ninth.NINE.version,modules:[{name:'worker.mjs',content_type:'application/javascript+module',content_base64:Buffer.from(ninthSource).toString('base64')}],bindings:p.bindings(dbId,{T01_GATE:'masked',T01_AUTH:'masked',T01_AUDIT:'masked'},ninth.NINE.end-5000)});
 const tenthVersion=()=>({...ninthVersion(),id:ten.TEN.version,modules:[{name:'worker.mjs',content_type:'application/javascript+module',content_base64:Buffer.from(tenthSource).toString('base64')}],bindings:p.bindings(dbId,{T01_GATE:'masked',T01_AUTH:'masked',T01_AUDIT:'masked'},bad==='expiry'?start+100000:ten.TEN.end-5000)});
 const providerTrace={dataset:'cloudflare-workers',$metadata:{service:p.NAME,type:'cf-worker-event'},$workers:{scriptName:p.NAME,scriptVersion:{id:old.OLD.version},eventType:'fetch',outcome:'ok',cpuTimeMs:bad==='old-trace'?7:8,wallTimeMs:101,event:{request:{url:p.ORIGIN+'/d1-app/v1/auth/liff/challenge',method:'POST',headers:{origin:p.ORIGIN,authorization:'redacted','x-zs-t01-trace':old.OLD.trace}},response:{status:200}}}};
 const trace3={...providerTrace,$workers:{...providerTrace.$workers,scriptVersion:{id:third.THIRD.version},cpuTimeMs:bad==='third-trace'?7:15,wallTimeMs:231,event:{...providerTrace.$workers.event,request:{...providerTrace.$workers.event.request,headers:{...providerTrace.$workers.event.request.headers,'x-zs-t01-trace':third.THIRD.trace}}}}};
 const traces4=fourth.calls.map(c=>({...providerTrace,$workers:{...providerTrace.$workers,scriptVersion:{id:fourth.FOURTH.version},cpuTimeMs:c.cpu,wallTimeMs:c.wall,event:{request:{url:p.ORIGIN+c.path,method:c.method,headers:{origin:p.ORIGIN,authorization:'redacted','x-zs-t01-trace':c.trace}},response:{status:200}}}}));
 const trace5={...providerTrace,$workers:{...providerTrace.$workers,scriptVersion:{id:fourth.FOURTH.version},cpuTimeMs:1,wallTimeMs:2,event:{request:{url:p.ORIGIN+'/d1-app/v1/auth/liff/challenge',method:'POST',headers:{origin:p.ORIGIN,authorization:'redacted','x-zs-t01-trace':fifth.F.trace}},response:{status:403}}}};
 const traces6=sixth.entries.map(c=>({...providerTrace,$workers:{...providerTrace.$workers,scriptVersion:{id:sixth.SIX.version},cpuTimeMs:c.cpu,wallTimeMs:c.wall,event:{request:{url:p.ORIGIN+c.path,method:c.method,headers:{origin:p.ORIGIN,authorization:'redacted','x-zs-t01-trace':c.trace}},response:{status:c.status}}}}));
 const traces7=seventh.entries.map(c=>({...providerTrace,$workers:{...providerTrace.$workers,scriptVersion:{id:seventh.SEVEN.version},cpuTimeMs:c.cpu,wallTimeMs:c.wall,event:{request:{url:p.ORIGIN+c.path,method:c.method,headers:{origin:p.ORIGIN,authorization:'redacted','x-zs-t01-trace':c.trace}},response:{status:c.status}}}}));
 const trace8={...providerTrace,$workers:{...providerTrace.$workers,scriptVersion:{id:eighth.EIGHT.version},cpuTimeMs:0,wallTimeMs:1,event:{request:{url:p.ORIGIN+'/d1-app/v1/__t01_version_canary',method:'GET',headers:{'x-zs-t01-trace':eighth.EIGHT.trace}},response:{status:403}}}};
 const traces9=[{path:'/d1-app/v1/__t01_version_canary',method:'GET',trace:ninth.NINE.canaryTrace,status:403,cpu:0,wall:1},{path:'/d1-app/v1/tournament-entry/upload-begin',method:'POST',trace:ninth.NINE.trace,status:200,cpu:19,wall:1269}].map(c=>({...providerTrace,$workers:{...providerTrace.$workers,scriptVersion:{id:ninth.NINE.version},cpuTimeMs:c.cpu,wallTimeMs:c.wall,event:{request:{url:p.ORIGIN+c.path,method:c.method,headers:{'x-zs-t01-trace':c.trace}},response:{status:c.status}}}}));
 const traces10=[{path:'/d1-app/v1/__t01_version_canary',method:'GET',trace:ten.TEN.canary,status:403,cpu:1,wall:1},{path:'/d1-app/v1/tournament-entry/upload-begin',method:'POST',trace:ten.TEN.trace,status:200,cpu:21,wall:631}].map(c=>({...providerTrace,$workers:{...providerTrace.$workers,scriptVersion:{id:ten.TEN.version},cpuTimeMs:c.cpu,wallTimeMs:c.wall,event:{request:{url:p.ORIGIN+c.path,method:c.method,headers:{'x-zs-t01-trace':c.trace}},response:{status:c.status}}}}));
 if(bad==='tenth-trace')traces10[1].$workers.cpuTimeMs=7;
 if(bad==='baseline')sql.prepare("UPDATE app_session_windows SET last_used_at=last_used_at+100 WHERE session_hash=?").run('83'.repeat(32));
 const cf=async(url,opt)=>{
  const u=new URL(url),m=opt.method,b=opt.body?JSON.parse(opt.body):null;
  if(u.hostname==='api.github.com'){
   const k=u.pathname.split('/repos/'+p.REPO+'/')[1];
   if(k==='git/ref/heads/main')return Response.json({object:{sha:main}});
   if(k==='pulls/1311')return Response.json({number:1311,state:'open',draft:true,merged:false,head:{sha:p.CANDIDATE,repo:{id:p.REPO_ID}},base:{ref:'main',repo:{id:p.REPO_ID}}});
   throw Error('unexpected gh path');
  }
  if(u.pathname==='/client/v4/graphql'){
   assert.equal(opt.headers.authorization,'Bearer '+c.ro);
   if(b.query.includes('EntryQuota')){d1Checks++;return Response.json({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:[{dimensions:{date:'2026-12-31'},sum:{rowsRead:d1Checks>1&&bad==='quota-late'?3500000:100,rowsWritten:100}}]}]}}});}
   return Response.json({data:{viewer:{accounts:[{workersInvocationsAdaptive:[{sum:{requests:100}}]}]}}});
  }
  if(u.pathname==='/client/v4/zones'){assert.equal(opt.headers.authorization,'Bearer '+c.cf);const rows=bad==='route'?[{id:'e'.repeat(32),account:{id:p.ACCOUNT}}]:[];return reply(rows,{page:1,per_page:50,count:rows.length,total_count:rows.length});}
  if(u.pathname==='/client/v4/zones/'+'e'.repeat(32)+'/workers/routes')return reply([{id:'f'.repeat(32),pattern:'example.invalid/*',script:p.NAME}]);
  const a=u.pathname.split('/accounts/'+p.ACCOUNT)[1];assert.ok(a);
  if(a==='/observability/usage/limit'){assert.equal(opt.headers.authorization,'Bearer '+c.ro);return reply({plan:bad==='paid'?'paid':'free',status:'normal',sample_rate:1,limit:{daily:500000000,unit:'bytes'}});}
  if(a==='/workers/observability/usage'){assert.equal(opt.headers.authorization,'Bearer '+c.ro);return reply({events:0,breakdown:[]});}
  if(a==='/workers/observability/telemetry/query'){
   assert.equal(opt.headers.authorization,'Bearer '+c.ro);const events=[];
   if(!dep){if(same(b,old.window))events.push(providerTrace);else if(same(b,second.window)){if(bad==='second-traffic')events.push(providerTrace);}else if(same(b,third.window)){events.push(trace3);if(bad==='third-extra')events.push(trace3);}else if(same(b,fourth.window)){events.push(...traces4);}else if(same(b,fifth.window)){events.push(trace5);}else if(same(b,sixth.window)){events.push(...traces6);}else if(same(b,seventh.window))events.push(...traces7);else if(same(b,eighth.window))events.push(trace8);else if(same(b,ninth.window)){events.push(...traces9);}else{assert.deepEqual(b,ten.window);events.push(...traces10);}}
   else throw Error('UNEXPECTED_POST');
   return reply({run:{accountId:p.ACCOUNT,dry:true,status:'COMPLETED'},statistics:{abr_level:1},events:{count:events.length,events}});
  }
  assert.equal(opt.headers.authorization,'Bearer '+c.cf);
  if(a==='/workers/workers'&&m==='GET')return reply([workerData()],empty([workerData()]));
  if(a==='/d1/database'&&m==='GET')return reply([dbData()],empty([dbData()]));
  if(a==='/workers/workers/'+worker)return reply(workerData());
  if(a==='/d1/database/'+dbId)return reply(dbData());
  if(a==='/d1/database/'+dbId+'/query'&&m==='POST'){
   const ddl=b.batch.filter(x=>!/^SELECT /.test(x.sql));if(ddl.length){assert.equal(ddl.length,1);assert.equal(ddl[0].sql,migration.trigger);mutations.push('ddl');wireBody=JSON.stringify(b);
    if(bad==='catalog-race')sql.exec('CREATE TABLE unexpected_guard(x)');
    if(bad==='row-race')sql.prepare("UPDATE app_session_windows SET last_used_at=last_used_at+1 WHERE session_hash=?").run('83'.repeat(32));
    sql.exec('BEGIN IMMEDIATE');try{const rr=b.batch.map((x,i)=>{if(bad==='rollback'&&i===b.batch.length-1)throw Error('late rollback');const st=sql.prepare(x.sql);if(st.columns().length)return {success:true,results:st.all(...x.params),meta:{rows_read:1,rows_written:0,changes:0}};st.run(...x.params);return {success:true,results:[],meta:{rows_read:0,rows_written:1,changes:0}};});sql.exec('COMMIT');if(bad==='unknown')throw Error('ack unknown');return reply(rr);}catch(e){try{sql.exec('ROLLBACK')}catch{}throw e;}
   }
   return reply(b.batch.map(q=>({success:true,results:sql.prepare(q.sql).all(...q.params),meta:{rows_read:1,rows_written:0,changes:0}})));
  }
  if(a==='/workers/workers/'+worker+'/versions'&&m==='GET'){const versions=bad==='history'?[{id:old.OLD.version}]:ten.prior.slice().reverse().map(x=>({id:x.version}));return reply(versions,empty(versions));}
  if(a==='/workers/workers/'+worker+'/versions/'+old.OLD.version)return reply(oldVersion());if(a==='/workers/workers/'+worker+'/versions/'+second.SECOND.version)return reply(secondVersion());if(a==='/workers/workers/'+worker+'/versions/'+third.THIRD.version)return reply(thirdVersion());if(a==='/workers/workers/'+worker+'/versions/'+fourth.FOURTH.version)return reply(fourthVersion());if(a==='/workers/workers/'+worker+'/versions/'+fifth.F.version)return reply(fifthVersion());if(a==='/workers/workers/'+worker+'/versions/'+sixth.SIX.version)return reply(sixthVersion());if(a==='/workers/workers/'+worker+'/versions/'+seventh.SEVEN.version)return reply(seventhVersion());if(a==='/workers/workers/'+worker+'/versions/'+eighth.EIGHT.version)return reply(eighthVersion());if(a==='/workers/workers/'+worker+'/versions/'+ninth.NINE.version)return reply(ninthVersion());
  if(a==='/workers/workers/'+worker+'/versions/'+ten.TEN.version)return reply(tenthVersion());
  if(a==='/workers/scripts/'+p.NAME+'/deployments')return reply({deployments:ten.prior.slice().reverse().map(x=>({id:x.deployment,versions:[{version_id:x.version,percentage:100}]}))});
  if(a==='/workers/scripts/'+p.NAME+'/schedules')return reply({schedules:[]});
  if(a==='/workers/domains')return reply([]);
  if(a==='/workers/scripts/'+p.NAME+'/subdomain')return reply({enabled:false,previews_enabled:false});
  throw Error('unexpected provider endpoint '+a);
 };
 const api=makeTransport(c,cf,clock,async()=>{checks++;return bad!=='gate';});
 const args={c,root,fetcher:api,clock,proveCurrent:async()=>true,quota:require(path.join(root,'scripts/d1-quota-preflight.cjs')).checkQuota,workerQuota:require(path.join(root,'scripts/shared-worker-analytics.cjs')).checkWorkerAnalytics,verifyGate:api.verifyGate};
 const trigger=()=>sql.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name='app_entry_upload_expire_payload'").get().n;
 try{const r=await p.runMigration(args);assert.equal(bad,null);assert.equal(r.definitionsAdded,1);assert.equal(r.logicalBusinessWrites,0);assert.equal(r.appRequests,0);assert.deepEqual(mutations,['ddl']);assert.equal(trigger(),1);}
 catch(e){if(!bad)throw e;if(['catalog-race','row-race','rollback','unknown'].includes(bad)){assert.deepEqual(mutations,['ddl']);assert.equal(trigger(),bad==='unknown'?1:0);}else{assert.deepEqual(mutations,[]);assert.equal(trigger(),0);}}
 finally{if(wireBody)await assert.rejects(()=>api('https://api.cloudflare.com/client/v4/accounts/'+p.ACCOUNT+'/d1/database/'+dbId+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+c.cf},body:wireBody}),/STOP/);sql.close()}
}
(async()=>{for(const bad of [null,'gate','baseline','route','paid','quota-late','history','expiry','tenth-trace','catalog-race','row-race','rollback','unknown'])await trial(bad);console.log('PASS ten-version proof, single-DDL transport, stale/rollback/duplicate/unknown, no app or Worker mutation');})().catch(e=>{console.error(e.stack);process.exitCode=1});
