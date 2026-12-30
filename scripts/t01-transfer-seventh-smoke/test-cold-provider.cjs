'use strict';
// Local test: actual old artifact bytes, SQLite fixture + prior synthetic auth row,
// all provider HTTP/observability and 82 app request results mocked; no live calls.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto'),{DatabaseSync}=require('node:sqlite'),p=require('./t01-transfer-cold-provider.cjs'),old=require('../t01-transfer-retained/old-stop-proof.cjs'),second=require('../t01-transfer-history/second-stop-proof.cjs'),third=require('../t01-transfer-cold-smoke/third-stop-proof.cjs'),fourth=require('../t01-transfer-begin-smoke/fourth-stop-proof.cjs'),fifth=require('../t01-transfer-sixth-smoke/fifth-stop-proof.cjs'),sixth=require('./sixth-stop-proof.cjs'),{makeTransport}=require('./t01-transfer-cold-transport.cjs'),runner={...require('./t01-transfer-runner.cjs'),...require('./t01-transfer-provider-adapter.cjs')},{fake}=require('./test-transfer-runner.cjs');
const root=path.resolve(process.argv[2]??path.join(__dirname,'../root-src')),oldSource=fs.readFileSync(process.argv[3]??path.join(__dirname,'../t01-provider-fixed-bundle.mjs'),'utf8'),hash=s=>crypto.createHash('sha256').update(s).digest('hex'),cfg=require(path.join(root,'scripts/t01-transfer-isolated-fixture.cjs'));
assert.equal(hash(oldSource),old.OLD.bundle);
const retainedSource=fs.readFileSync(process.argv[4],'utf8');assert.equal(hash(retainedSource),second.SECOND.bundle);
const fourthSource=fs.readFileSync(process.argv[5],'utf8');assert.equal(hash(fourthSource),fourth.FOURTH.bundle);
const fifthSource=fs.readFileSync(process.argv[6],'utf8');assert.equal(hash(fifthSource),require('../t01-transfer-begin-smoke/t01-transfer-cold-provider.cjs').PINNED_BUNDLE);
const sixthSource=fs.readFileSync(process.argv[7],'utf8');assert.equal(hash(sixthSource),sixth.SIX.bundle);
const candidatePath=process.argv[8],source=candidatePath.endsWith('.json')?JSON.parse(fs.readFileSync(candidatePath,'utf8')).source:fs.readFileSync(candidatePath,'utf8');if(p.PINNED_BUNDLE!==null)assert.equal(hash(source),p.PINNED_BUNDLE);const artifact={revision:p.CANDIDATE,fixtureRevision:p.fixtureRevision,source,bundleDigest:hash(source),fixture:p.compileFixture(cfg)};
const worker=old.OLD.worker,dbId=old.OLD.database,version='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',deployment='cccccccc-cccc-cccc-cccc-cccccccccccc',main='d'.repeat(40),secondDep=third.prior[1].deployment,start=Date.parse('2026-12-30T22:25:00Z'),iso=new Date(start).toISOString(),c={main,permit:'8239999999',runId:'52849999999',cf:'x'.repeat(40),gh:'y'.repeat(40),ro:'z'.repeat(40),bundle:artifact.bundleDigest};

const pins={origin:p.ORIGIN,worker:p.NAME,database:dbId,version,deployment,revision:p.CANDIDATE},scope={fixtureId:p.fixtureId,fixtureRevision:p.fixtureRevision,year:2027,isolated:true,noOutboundLine:true};
const empty=rows=>({page:1,per_page:100,count:rows.length,total_count:rows.length});
const reply=(result,info)=>Response.json({success:true,result,...(info?{result_info:info}:{})});const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function trial(bad){
 const synth=fake(bad==='cpu'?'cpu':'pass',{pins,scope,now:start}),clock=synth.opts.clock,mutations=[],closed=[],observations=new Set();let dep=false,vbody,checks=0,d1Checks=0,canaries=0;const canaryEvents=[];const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');sql.exec(cfg.fixtureSql(old.OLD.fixtureId,old.OLD.candidate));
 const browser='e'.repeat(64),challenge='f'.repeat(64),at=Math.floor(old.OLD.authAt/1000);
 sql.prepare('INSERT INTO app_auth_browsers(browser_hash,expires_at) VALUES(?,?)').run(browser,at+3600);sql.prepare('INSERT INTO app_liff_challenges(challenge_hash,browser_hash,expires_at) VALUES(?,?,?)').run(challenge,browser,at+300);
 const browser3='a'.repeat(64),challenge3='b'.repeat(64),at3=Math.floor(third.THIRD.authIntent/1000);sql.prepare('INSERT INTO app_auth_browsers(browser_hash,expires_at) VALUES(?,?)').run(browser3,at3+3600);sql.prepare('INSERT INTO app_liff_challenges(challenge_hash,browser_hash,expires_at) VALUES(?,?,?)').run(challenge3,browser3,at3+300);
 const at4=Math.floor(fourth.calls[0].intent/1000),ex4=Math.floor(fourth.calls[1].intent/1000),begin4=Math.floor(fourth.calls[3].intent/1000),browser4='1'.repeat(64),challenge4='2'.repeat(64),session4='3'.repeat(64);
 sql.prepare('INSERT INTO app_auth_browsers(browser_hash,expires_at) VALUES(?,?)').run(browser4,ex4+3196800);
 sql.prepare('INSERT INTO app_liff_challenges(challenge_hash,browser_hash,expires_at,claimed_at,completed_at) VALUES(?,?,?,?,?)').run(challenge4,browser4,at4+300,ex4,ex4);
 sql.prepare('INSERT INTO app_liff_sessions(session_hash,challenge_hash,browser_hash,access_hash,subject_ciphertext,csrf_hash,expires_at,member_binding) VALUES(?,?,?,?,?,?,?,?)').run(session4,challenge4,browser4,'4'.repeat(64),'fictional-ciphertext-0000000000000000','5'.repeat(64),ex4+500,'T01-ADMIN');
 sql.prepare('INSERT INTO app_session_windows(browser_hash,session_hash,source,subject_fingerprint,started_at,last_used_at) VALUES(?,?,?,?,?,?)').run(browser4,session4,'liff','6'.repeat(64),ex4,begin4);
 const t6=Math.floor(sixth.entries[1].intent/1000),claim6=Math.floor(sixth.entries[2].intent/1000),ex6=Math.floor(sixth.entries[2].response/1000),browser6='8'.repeat(64),challenge6='9'.repeat(64),session6='0'.repeat(64);
 sql.prepare('INSERT INTO app_auth_browsers(browser_hash,expires_at) VALUES(?,?)').run(browser6,ex6+3196800);
 sql.prepare('INSERT INTO app_liff_challenges(challenge_hash,browser_hash,expires_at,claimed_at,completed_at) VALUES(?,?,?,?,?)').run(challenge6,browser6,t6+300,claim6,ex6);
 sql.prepare('INSERT INTO app_liff_sessions(session_hash,challenge_hash,browser_hash,access_hash,subject_ciphertext,csrf_hash,expires_at,member_binding) VALUES(?,?,?,?,?,?,?,?)').run(session6,challenge6,browser6,'b'.repeat(64),'fictional-ciphertext-0000000000000000','c'.repeat(64),ex6+500,'T01-ADMIN');
 sql.prepare('INSERT INTO app_session_windows(browser_hash,session_hash,source,subject_fingerprint,started_at,last_used_at) VALUES(?,?,?,?,?,?)').run(browser6,session6,'liff','d'.repeat(64),ex6,ex6);
 const oldPdf=fourth.oldPdf,oldFile=oldPdf.files[0];
 sql.prepare('INSERT INTO app_entry_upload_sets VALUES(?,?,?,?,?,?,?,?,?)').run(oldPdf.uploadId,'T01-ADMIN',oldPdf.tournamentId,oldPdf.purpose,oldPdf.expectedVersion,'7'.repeat(64),begin4,begin4+900,'open');
 sql.prepare('INSERT INTO app_entry_upload_files VALUES(?,?,?,?,?,?,?,?,?)').run(oldPdf.uploadId,oldFile.fileNo,oldFile.kind,oldFile.name,oldFile.replaceVersion,oldFile.splitCount,oldFile.sizeBytes,oldFile.contentHash,Math.ceil(oldFile.sizeBytes/87381));
 if(bad==='baseline')sql.prepare('UPDATE app_liff_challenges SET claimed_at=? WHERE challenge_hash=?').run(at+1,challenge);
 const workerData=()=>({...p.workerBody,id:worker,created_on:'2026-12-30T19:37:34Z',deployed_on:dep?iso:'2026-12-30T19:37:40Z',references:{dispatch_namespace_outbounds:[],domains:[],durable_objects:[],queues:[],workers:[]}});
 const dbData=()=>({uuid:dbId,name:p.DBNAME,created_at:'2026-12-30T19:37:35Z',file_size:4096});
 const oldVersion=()=>({id:old.OLD.version,main_module:'worker.mjs',compatibility_date:'2026-11-24',urls:[],modules:[{name:'worker.mjs',content_type:'application/javascript+module',content_base64:Buffer.from(oldSource).toString('base64')}],bindings:p.bindings(dbId,{T01_GATE:'masked',T01_AUTH:'masked',T01_AUDIT:'masked'},bad==='expiry'?start+100000:old.OLD.end-2000)});
 const secondVersion=()=>({id:second.SECOND.version,main_module:'worker.mjs',compatibility_date:'2026-11-24',urls:[],modules:[{name:'worker.mjs',content_type:'application/javascript+module',content_base64:Buffer.from(retainedSource).toString('base64')}],bindings:p.bindings(dbId,{T01_GATE:'masked',T01_AUTH:'masked',T01_AUDIT:'masked'},bad==='expiry'?start+100000:second.SECOND.end-2000)});
 const thirdVersion=()=>({...secondVersion(),id:third.THIRD.version,bindings:p.bindings(dbId,{T01_GATE:'masked',T01_AUTH:'masked',T01_AUDIT:'masked'},bad==='third-expiry'?start+100000:third.THIRD.end-2000)});
 const fourthVersion=()=>({...thirdVersion(),id:fourth.FOURTH.version,modules:[{name:'worker.mjs',content_type:'application/javascript+module',content_base64:Buffer.from(fourthSource).toString('base64')}],bindings:p.bindings(dbId,{T01_GATE:'masked',T01_AUTH:'masked',T01_AUDIT:'masked'},bad==='fourth-expiry'?start+100000:fourth.FOURTH.end-5000)});
 const fifthVersion=()=>({...fourthVersion(),id:fifth.F.version,modules:[{name:'worker.mjs',content_type:'application/javascript+module',content_base64:Buffer.from(fifthSource).toString('base64')}],bindings:p.bindings(dbId,{T01_GATE:'masked',T01_AUTH:'masked',T01_AUDIT:'masked'},fifth.F.end-5000)});
 const sixthVersion=()=>({...fifthVersion(),id:sixth.SIX.version,modules:[{name:'worker.mjs',content_type:'application/javascript+module',content_base64:Buffer.from(sixthSource).toString('base64')}],bindings:p.bindings(dbId,{T01_GATE:'masked',T01_AUTH:'masked',T01_AUDIT:'masked'},sixth.SIX.end-5000)});
 const providerTrace={dataset:'cloudflare-workers',$metadata:{service:p.NAME,type:'cf-worker-event'},$workers:{scriptName:p.NAME,scriptVersion:{id:old.OLD.version},eventType:'fetch',outcome:'ok',cpuTimeMs:bad==='old-trace'?7:8,wallTimeMs:101,event:{request:{url:p.ORIGIN+'/d1-app/v1/auth/liff/challenge',method:'POST',headers:{origin:p.ORIGIN,authorization:'redacted','x-zs-t01-trace':old.OLD.trace}},response:{status:200}}}};
 const trace3={...providerTrace,$workers:{...providerTrace.$workers,scriptVersion:{id:third.THIRD.version},cpuTimeMs:bad==='third-trace'?7:15,wallTimeMs:231,event:{...providerTrace.$workers.event,request:{...providerTrace.$workers.event.request,headers:{...providerTrace.$workers.event.request.headers,'x-zs-t01-trace':third.THIRD.trace}}}}};
 const traces4=fourth.calls.map(c=>({...providerTrace,$workers:{...providerTrace.$workers,scriptVersion:{id:fourth.FOURTH.version},cpuTimeMs:c.cpu,wallTimeMs:c.wall,event:{request:{url:p.ORIGIN+c.path,method:c.method,headers:{origin:p.ORIGIN,authorization:'redacted','x-zs-t01-trace':c.trace}},response:{status:200}}}}));
 const trace5={...providerTrace,$workers:{...providerTrace.$workers,scriptVersion:{id:fourth.FOURTH.version},cpuTimeMs:1,wallTimeMs:2,event:{request:{url:p.ORIGIN+'/d1-app/v1/auth/liff/challenge',method:'POST',headers:{origin:p.ORIGIN,authorization:'redacted','x-zs-t01-trace':fifth.F.trace}},response:{status:403}}}};
 const traces6=sixth.entries.map(c=>({...providerTrace,$workers:{...providerTrace.$workers,scriptVersion:{id:sixth.SIX.version},cpuTimeMs:c.cpu,wallTimeMs:c.wall,event:{request:{url:p.ORIGIN+c.path,method:c.method,headers:{origin:p.ORIGIN,authorization:'redacted','x-zs-t01-trace':c.trace}},response:{status:c.status}}}}));
 if(bad==='fourth-trace')traces4[3].$workers.cpuTimeMs=7;
 const cf=async(url,opt)=>{
  const u=new URL(url),m=opt.method,b=opt.body?JSON.parse(opt.body):null;
  if(u.hostname==='api.github.com'){
   const k=u.pathname.split('/repos/'+p.REPO+'/')[1];
   if(k==='git/ref/heads/main')return Response.json({object:{sha:main}});
   if(k==='pulls/1282')return Response.json({number:1282,state:'open',draft:true,merged:false,head:{sha:p.CANDIDATE,repo:{id:p.REPO_ID}},base:{ref:'main',repo:{id:p.REPO_ID}}});
   throw Error('unexpected gh path');
  }
  if(u.pathname==='/client/v4/graphql'){
   assert.equal(opt.headers.authorization,'Bearer '+c.ro);
   if(b.query.includes('EntryQuota')){d1Checks++;return Response.json({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:[{dimensions:{date:'2026-12-30'},sum:{rowsRead:d1Checks>1&&bad==='quota-late'?3500000:100,rowsWritten:100}}]}]}}});}
   return Response.json({data:{viewer:{accounts:[{workersInvocationsAdaptive:[{sum:{requests:100}}]}]}}});
  }
  if(u.pathname==='/client/v4/zones'){assert.equal(opt.headers.authorization,'Bearer '+c.cf);const rows=bad==='route'?[{id:'e'.repeat(32),account:{id:p.ACCOUNT}}]:[];return reply(rows,{page:1,per_page:50,count:rows.length,total_count:rows.length});}
  if(u.pathname==='/client/v4/zones/'+'e'.repeat(32)+'/workers/routes')return reply([{id:'f'.repeat(32),pattern:'example.invalid/*',script:p.NAME}]);
  const a=u.pathname.split('/accounts/'+p.ACCOUNT)[1];assert.ok(a);
  if(a==='/observability/usage/limit'){assert.equal(opt.headers.authorization,'Bearer '+c.ro);return reply({plan:bad==='paid'?'paid':'free',status:'normal',sample_rate:1,limit:{daily:500000000,unit:'bytes'}});}
  if(a==='/workers/observability/usage'){assert.equal(opt.headers.authorization,'Bearer '+c.ro);return reply({events:0,breakdown:[]});}
  if(a==='/workers/observability/telemetry/query'){
   assert.equal(opt.headers.authorization,'Bearer '+c.ro);const events=[];
   if(!dep){if(same(b,old.window))events.push(providerTrace);else if(same(b,second.window)){if(bad==='second-traffic')events.push(providerTrace);}else if(same(b,third.window)){events.push(trace3);if(bad==='third-extra')events.push(trace3);}else if(same(b,fourth.window)){events.push(...traces4);}else if(same(b,fifth.window)){events.push(trace5);}else{assert.deepEqual(b,sixth.window);events.push(...traces6);}}
   else if(canaryEvents.length){events.push(canaryEvents.shift());}else for(const [t,v] of synth.traces)if(!observations.has(t)){events.push({dataset:'cloudflare-workers',$metadata:{service:p.NAME,type:'cf-worker-event'},$workers:{...v,eventType:'fetch'}});observations.add(t);}
   return reply({run:{accountId:p.ACCOUNT,dry:true,status:'COMPLETED'},statistics:{abr_level:1},events:{count:events.length,events}});
  }
  assert.equal(opt.headers.authorization,'Bearer '+c.cf);
  if(a==='/workers/workers'&&m==='GET')return reply([workerData()],empty([workerData()]));
  if(a==='/d1/database'&&m==='GET')return reply([dbData()],empty([dbData()]));
  if(a==='/workers/workers/'+worker)return reply(workerData());
  if(a==='/d1/database/'+dbId)return reply(dbData());
  if(a==='/d1/database/'+dbId+'/query'&&m==='POST'){
   assert.ok(b.batch.every(x=>/^SELECT /.test(x.sql)));
   if(dep&&same(b.batch,runner.snapshotPlan(p.fixtureId).map(x=>({sql:x.sql,params:x.params.map(String)})))){
    const s=await synth.opts.readFixed();
    s.uploads.push(...sql.prepare(runner.snapshotPlan(p.fixtureId).find(x=>x.name==='uploads').sql).all());
    s.uploadFiles.push(...sql.prepare(runner.snapshotPlan(p.fixtureId).find(x=>x.name==='uploadFiles').sql).all());
    if(bad==='old-snapshot')s.uploads.find(x=>x.upload_id===oldPdf.uploadId).manifest_hash='a'.repeat(64);
    return reply(runner.snapshotPlan(p.fixtureId).map(x=>({success:true,results:s[x.name],meta:{rows_read:1,rows_written:0}})));
   }
   if(dep&&bad==='tamper'&&same(b.batch,[...sixth.rowsPlan,...sixth.emptyPlan]))sql.prepare('UPDATE app_liff_challenges SET claimed_at=? WHERE challenge_hash=?').run(at+1,challenge);
   if(dep&&bad==='sixth-tamper'&&same(b.batch,[...sixth.rowsPlan,...sixth.emptyPlan]))sql.prepare('UPDATE app_session_windows SET last_used_at=? WHERE session_hash=?').run(ex6+1,session6);
   return reply(b.batch.map(q=>({success:true,results:sql.prepare(q.sql).all(...q.params),meta:{rows_read:1,rows_written:0}})));
  }
  if(a==='/workers/workers/'+worker+'/versions'&&m==='GET'){const versions=dep?[{id:version},{id:sixth.SIX.version},{id:fifth.F.version},{id:fourth.FOURTH.version},{id:third.THIRD.version},{id:second.SECOND.version},{id:old.OLD.version}]:bad==='history'?[{id:old.OLD.version}]:[{id:sixth.SIX.version},{id:fifth.F.version},{id:fourth.FOURTH.version},{id:third.THIRD.version},{id:second.SECOND.version},{id:old.OLD.version}];return reply(versions,empty(versions));}
  if(a==='/workers/workers/'+worker+'/versions/'+old.OLD.version)return reply(oldVersion());if(a==='/workers/workers/'+worker+'/versions/'+second.SECOND.version)return reply(secondVersion());if(a==='/workers/workers/'+worker+'/versions/'+third.THIRD.version)return reply(thirdVersion());if(a==='/workers/workers/'+worker+'/versions/'+fourth.FOURTH.version)return reply(fourthVersion());if(a==='/workers/workers/'+worker+'/versions/'+fifth.F.version)return reply(fifthVersion());if(a==='/workers/workers/'+worker+'/versions/'+sixth.SIX.version)return reply(sixthVersion());
  if(a==='/workers/workers/'+worker+'/versions'&&m==='POST'){mutations.push('new-version');vbody=b;dep=true;if(bad==='lost')throw Error('ack unknown');return reply({id:version});}
  if(a==='/workers/workers/'+worker+'/versions/'+version)return reply({...vbody,id:version,urls:[]});
  if(a==='/workers/scripts/'+p.NAME+'/deployments'){const history=[{id:sixth.SIX.deployment,versions:[{version_id:sixth.SIX.version,percentage:100}]},{id:fifth.F.deployment,versions:[{version_id:fifth.F.version,percentage:100}]},{id:fourth.FOURTH.deployment,versions:[{version_id:fourth.FOURTH.version,percentage:100}]},{id:third.THIRD.deployment,versions:[{version_id:third.THIRD.version,percentage:100}]},{id:secondDep,versions:[{version_id:second.SECOND.version,percentage:100}]},{id:old.OLD.deployment,versions:[{version_id:old.OLD.version,percentage:100}]}];if(dep){const next={id:deployment,versions:[{version_id:version,percentage:100}]};if(bad==='lost-history')return reply({deployments:[next]});return reply({deployments:[next,...history]});}return reply({deployments:history});}
  if(a==='/workers/scripts/'+p.NAME+'/schedules')return reply({schedules:[]});
  if(a==='/workers/domains')return reply([]);
  if(a==='/workers/scripts/'+p.NAME+'/subdomain')return reply({enabled:false,previews_enabled:false});
  throw Error('unexpected provider endpoint '+a);
 };
 const api=makeTransport(c,artifact,runner,cf,clock,async()=>{checks++;return bad!=='gate';});
 const proxyFactory=async(o,opts)=>{assert.equal(opts.versionPin,version);return {dispose:async()=>closed.push(true),env:{T01_TARGET:{fetch:async(url,o)=>{const traceId=new Headers(o.headers).get('x-zs-t01-trace');if(new URL(url).pathname.endsWith('__t01_version_canary')){canaries++;if(bad!=='canary-missing')canaryEvents.push({...providerTrace,$workers:{...providerTrace.$workers,scriptVersion:{id:bad==='canary-stale'&&canaries===1?fifth.F.version:version},cpuTimeMs:1,wallTimeMs:2,event:{request:{url,method:'GET',headers:{'x-zs-t01-trace':traceId}},response:{status:403}}}});return new Response('isolated_refused',{status:403});}if(new URL(url).pathname.endsWith('/upload-begin')){assert.equal(JSON.parse(o.body).uploadId,oldPdf.uploadId+'-r7');sql.prepare("UPDATE app_entry_upload_sets SET state='expired' WHERE upload_id=? AND state='open'").run(oldPdf.uploadId);}const r=await synth.opts.request({path:new URL(url).pathname,method:o.method,traceId,role:'admin',body:o.body===undefined?undefined:JSON.parse(o.body)});const h=new Headers({'x-zs-t01-trace':traceId});for(const cookie of r.cookies)h.append('set-cookie',cookie);return new Response(JSON.stringify(new URL(url).pathname.endsWith('/auth/liff/exchange')?{ok:true}:{ok:true,data:r.data}),{status:200,headers:h});}}}};};
 const args={c,artifact,root,runtime:'/tmp/not-used',fetcher:api,clock,wait:async ms=>synth.advance(ms),proveCurrent:async()=>true,quota:require(path.join(root,'scripts/d1-quota-preflight.cjs')).checkQuota,workerQuota:require(path.join(root,'scripts/shared-worker-analytics.cjs')).checkWorkerAnalytics,proxyFactory,runner,verifyGate:api.verifyGate};
 try{
  const r=await p.runProvider(args);assert.ok(bad===null||bad==='canary-stale');assert.equal(r.requests,82);assert.equal(r.pdfSmokePassed,true);assert.equal(r.full21CasePassed,false);assert.equal(r.quotaFinalized,false);assert.match(r.businessWitnessSha256,/^[a-f0-9]{64}$/);assert.match(r.retainedEvidenceSha256,/^[a-f0-9]{64}$/);assert.deepEqual(mutations,['new-version']);assert.equal(checks,2);assert.equal(closed.length,bad==='canary-stale'?2:1);assert.equal(r.canaryCount,bad==='canary-stale'?2:1);assert.equal(r.coldFirstAppProof,false);assert.equal(synth.stats().commits,1);
 }catch(err){if(!bad)throw err;assert.deepEqual(mutations,['lost','lost-history','cpu','tamper','sixth-tamper','quota-late','old-snapshot','canary-missing'].includes(bad)?['new-version']:[],bad+': '+err.message);if(bad==='lost-history'||bad==='canary-missing')assert.equal(synth.stats().n,0);if(bad==='cpu')assert.equal(synth.stats().commits,0);if(bad==='lost')await assert.rejects(()=>api('https://api.cloudflare.com/client/v4/accounts/'+p.ACCOUNT+'/workers/workers/'+worker+'/versions?deploy=true',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+c.cf},body:'{}'}),/STOP/);}
 finally{sql.close();}
}
(async()=>{for(const bad of [null,'gate','paid','old-trace','second-traffic','third-extra','third-trace','third-expiry','fourth-trace','fourth-expiry','expiry','history','baseline','route','lost','lost-history','quota-late','cpu','tamper','sixth-tamper','old-snapshot','canary-stale','canary-missing'])await trial(bad);console.log('PASS history 6-to-7 exact version-only provider mock, 82 synthetic calls, six old versions/four old auth rows and old transient file, old auth preservation, no resource/SQL writes, missing history and traffic refusal.');})().catch(e=>{console.error(e.stack);process.exitCode=1;});
