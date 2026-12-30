'use strict';
const assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite'),{createHash}=require('node:crypto');
const load=require('../scripts/t01-stage-load-evidence.cjs'),cfg=require('../scripts/t01-isolated-fixture.cjs');
(async()=>{
 const {isolatedFetch,credentials,ORIGIN,NAME}=await import('../scripts/t01-isolated-worker.mjs');
 const id='t01-fiction-abcdefghijkl',revision='a'.repeat(40);let sql=new DatabaseSync(':memory:');
 sql.exec('PRAGMA foreign_keys=ON');sql.exec(cfg.fixtureSql(id,revision));
 const db={prepare(q){const bound=(...v)=>({async first(){return sql.prepare(q).get(...v)??null;},async all(){return {success:true,results:sql.prepare(q).all(...v)};},async run(){return {success:true,results:[],meta:{changes:Number(sql.prepare(q).run(...v).changes)}};},read:sql.prepare(q).columns().length>0});return {...bound(),bind:bound};},async batch(ss){sql.exec('BEGIN IMMEDIATE');try{const out=[];for(const s of ss)out.push(s.read?await s.all():await s.run());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}};
 const now=new Date('2026-12-30T12:30:00Z'),env={T01_DB:db,T01_GATE:'b'.repeat(64),T01_AUTH:'c'.repeat(64),T01_AUDIT:'d'.repeat(64),T01_FIXTURE:id,T01_EXPIRES:String(+now+600000),T01_REVISION:revision};
 assert.equal(ORIGIN,load.ORIGIN);assert.equal(NAME,load.NAME);assert.equal(cfg.workerConfig('a'.repeat(8)+'-aaaa-aaaa-aaaa-'+'a'.repeat(12)).workers_dev,false);assert.equal(cfg.privateProxyConfig().services[0].service,NAME);
 assert.throws(()=>cfg.fixtureSql('bad',revision));
 let seq=0;
 const call=(route,body,headers={},e=env)=>isolatedFetch(new Request(ORIGIN+'/d1-app/v1/'+route,{method:body===undefined?'GET':'POST',headers:{origin:ORIGIN,'sec-fetch-site':'same-origin','x-zs-request':'1','content-type':'application/json',authorization:'Bearer '+env.T01_GATE,'x-zs-t01-trace':(++seq).toString(16).padStart(16,'0'),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})}),e,{clock:()=>now});
 const data=async(r,status)=>{const j=await r.json();assert.equal(r.status,status,JSON.stringify(j).slice(0,500));return j.data;};
 const cookie=(r,name)=>r.headers.getSetCookie().find(x=>x.startsWith(name+'='))?.split(';')[0];
 let looked=0;const sentinel={prepare(){looked++;throw Error('wrong binding');}};
 for(const e of [{...env,T01_DB:sentinel,T01_EXPIRES:String(+now-1)},{...env,T01_DB:sentinel,LINE_SECRET:'not-allowed'},{...env,T01_DB:sentinel,T01_GATE:'x'}])assert.equal((await call('auth/liff/challenge',{}, {},e)).status,403);
 assert.equal(looked,0);
 assert.equal((await call('auth/liff/challenge',{}, {authorization:'Bearer '+'0'.repeat(64)})).status,403);
 assert.equal((await call('tournament-entry/notice',{},{})).status,403);
 assert.equal((await call('tournament-entry/tournament',{tournamentId:'real-tournament'})).status,403);
 const login=async(role)=>{
  const ch=await call('auth/liff/challenge',{}),browser=cookie(ch,'__Host-zs_app_browser'),challenge=(await data(ch,200)).challenge;
  const exchange=await call('auth/liff/exchange',{challenge,...credentials(role)},{cookie:browser});const session=cookie(exchange,'__Host-zs_app_session');await data(exchange,200);
  const h={cookie:browser+'; '+session};const s=await data(await call('auth/session',undefined,h),200);
  assert.equal(s.active,true);assert.equal(s.admin,role==='admin');assert.equal(s.tournamentEntryAvailable,true);return {...h,'x-csrf-token':s.csrfToken};
 };
 const admin=await login('admin'),member=await login('member');
 const fixtures=load.fixture(),plan=load.peakPlan({fixtureId:id,year:2027,pins:{origin:ORIGIN},isolated:true,noOutboundLine:true},fixtures);
 const run=(a,h=a.role==='member'?member:admin)=>call('tournament-entry/'+a.route,a.body,h);
 assert.equal((await run(plan.actions[0],member)).status,403);
 assert.equal((await run(plan.actions[0],{...admin,'x-csrf-token':'bad'})).status,403);
 // Run the complete private-service orchestration through the actual BFF and
 // local SQLite. Provider telemetry is intentionally fictional; not live proof.
 sql.close();sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');sql.exec(cfg.fixtureSql(id,revision));
 const runner=require('../scripts/t01-isolated-runner.cjs'),uuid='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',pins={origin:ORIGIN,worker:NAME,revision,database:uuid,deployment:uuid,version:uuid};
 let disposed=0,dispatch=0,proofReads=0;const traces=new Map();
 await assert.rejects(runner.runIsolated({scope:{fixtureId:id,year:2027,isolated:true,noOutboundLine:true},pins,gate:env.T01_GATE,fixtures,proveTarget:async()=>({account:cfg.ACCOUNT,worker:NAME,workersDev:true}),getPlatformProxy:async()=>{throw Error('must not open proxy');},readFixed:async()=>{throw Error('must not read DB');},traceOf:async()=>{throw Error('must not read trace');}}),/T01_ISOLATED_TARGET/);
 assert.equal(load.invocationEvidence({event:{request:{headers:{'cf-ray':'0123456789abcdef'}}}},{ray:'0123456789abcdef',version:uuid,route:'tournament'}),null);

 let raceReads=0;const execute=async tamper=>runner.runIsolated({traceSource:'cloudflare-workers-invocation-log',scope:{fixtureId:id,year:2027,isolated:true,noOutboundLine:true},pins,gate:env.T01_GATE,fixtures,
  proveTarget:async()=>({account:cfg.ACCOUNT,worker:NAME,database:NAME+'-d1',databaseId:uuid,revision,version:uuid,deployment:uuid,workersDev:false,previewUrls:false,routes:0,crons:0,outboundBindings:0,exclusive:true,quota:true,sampled:false,firstUse:true}),
  getPlatformProxy:async opts=>{assert.equal(opts.remoteBindings,true);assert.equal(opts.persist,false);return {env:{T01_TARGET:{fetch:async(url,opt)=>{dispatch++;const req=new Request(url,opt),r=await isolatedFetch(req,env,{clock:()=>now});traces.set(req.headers.get('x-zs-t01-trace'),{scriptName:NAME,scriptVersion:{id:uuid},outcome:'ok',cpuTimeMs:3,wallTimeMs:10,event:{request:{url,method:opt.method,headers:{'x-zs-t01-trace':req.headers.get('x-zs-t01-trace')}},response:{status:r.status}}});return r;}}},dispose:async()=>{disposed++;}};},
  readFixed:async plan=>{proofReads++;if(plan.some(x=>x.name==='racePart')){
   raceReads++;assert.equal(plan.filter(x=>x.name==='racePart').length,1);assert.deepEqual(plan.find(x=>x.name==='racePart').params,[id+'-race']);
   if(tamper==='bytes'){
    const name='app_entry_capacity_parts_no_update',saved=sql.prepare('SELECT sql FROM sqlite_master WHERE name=?').get(name).sql;
    sql.exec('DROP TRIGGER '+name);
    const part=sql.prepare("SELECT p.operation_id,p.data FROM app_entry_capacity_parts p JOIN app_entry_capacity_versions v USING(operation_id) WHERE v.tournament_id=?").get(id+'-race');
    const changed=(part.data[0]==='A'?'B':'A')+part.data.slice(1);assert.equal(changed.length,part.data.length);
    sql.prepare('UPDATE app_entry_capacity_parts SET data=? WHERE operation_id=?').run(changed,part.operation_id);sql.exec(saved);
   }
   if(tamper==='receipt')sql.prepare("UPDATE app_entry_tournament_operations SET response_json=json_set(response_json,'$.version',999) WHERE tournament_id=?").run(id+'-race');
  }return Object.fromEntries(plan.map(({name,sql:q,params})=>[name,sql.prepare(q).all(...params)]));},
  traceOf:async id=>tamper==='canary'?null:traces.get(id)});
 const result=await execute(null);assert.equal(raceReads,1);assert.equal(result.cases,21);assert.equal(disposed,1);assert.equal(dispatch,33);assert.ok(proofReads>2);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM app_entry_tournament_operations WHERE tournament_id=?').get(id+'-race').n,1);
 for(const tamper of ['bytes','receipt']){
  sql.close();sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');sql.exec(cfg.fixtureSql(id,revision));
  const start=dispatch,beforeProof=raceReads,beforeDispose=disposed;
  await assert.rejects(execute(tamper),/T01_PEAK_CONCURRENT_WITNESS/);assert.equal(dispatch-start,33);assert.equal(raceReads-beforeProof,1);assert.equal(disposed-beforeDispose,1);
 }
 sql.close();sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');sql.exec(cfg.fixtureSql(id,revision));
 const start=dispatch,prior=raceReads;
 await assert.rejects(execute('canary'),/T01_ISOLATED_TELEMETRY_CANARY/);assert.equal(dispatch-start,1);assert.equal(raceReads,prior);assert.equal(sql.prepare('SELECT COUNT(*) n FROM app_entry_tournaments').get().n,0);
 console.log('PASS same-length actual file alteration and committed response alteration rejected; one bounded race read only');
 console.log('PASS isolated real BFF, fictional LIFF+roles+CSRF, 21 boundary/race actions; fake telemetry only, no network or real D1');
 sql.close();
})().catch(e=>{console.error(e);process.exitCode=1;});
