'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const d=require('../scripts/app-native-business-stage.cjs'),f=require('../scripts/app-native-match-fixture.cjs');
(async()=>{
 const now=new Date('2026-11-25T00:00:00Z'),date='2026-12-31',seed='s'.repeat(43),key='k'.repeat(64);
 const root=path.resolve(__dirname,'..');
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');sql.exec(d.schemaText());
 for(const p of ['liff-auth-schema-candidate.sql','schedule-delete-guards-candidate.sql','member-guards-candidate.sql','receipt-guards-candidate.sql'])sql.exec(fs.readFileSync(path.join(root,'d1-staging/app-native',p),'utf8'));
 const db={prepare(q){const bound=(...v)=>({isRead:/^SELECT /i.test(q),async first(){return sql.prepare(q).get(...v)||null;},async all(){return {success:true,results:sql.prepare(q).all(...v)};},async run(){return {success:true,meta:{changes:Number(sql.prepare(q).run(...v).changes)}};}});return {...bound(),bind:bound};},async batch(items){sql.exec('BEGIN IMMEDIATE');try{const out=[];for(const x of items)out.push(x.isRead?await x.all():await x.run());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}};
 const subject='U'+'a'.repeat(32),secret='q'.repeat(64);
 const keys={PHASE39_BOOTSTRAP_KEY:secret,PHASE39_BOOTSTRAP_SUB_SHA256:require('node:crypto').createHash('sha256').update(subject).digest('hex'),PHASE39_AUDIT_HMAC_KEY:key};
 const {setupAdmin,setupOpening}=await import('../d1-staging/phase39/initialization-api.mjs');
 await setupAdmin(db,keys,new Request('https://example.invalid',{headers:{'x-setup-authorization':secret}}),{operationId:'TEST-ADMIN-12345',expectedGeneration:0,displayName:'架空管理者',nameKana:'カクウ'},subject);
 await setupOpening(db,keys,{operationId:'TEST-OPENING-12345',expectedGeneration:1,openingDate:'2026-11-24',amountYen:1000},subject);
 const read=q=>sql.prepare(q).all();
 const tables=d.expectedSchema(true,true,true,true).tables.filter(n=>n!=='zs_app_business_stage_guard'&&!n.startsWith('app_auth_')&&!n.startsWith('app_liff_'));
 const witnessQuery=d.setupWitnessSql(tables,true,true,true,true,true);
 assert.ok(Buffer.byteLength(witnessQuery)<=32000,'D1 witness exceeds safe remote SQL budget: '+Buffer.byteLength(witnessQuery));
 console.log('Dedicated D1 business witness SQL bytes='+Buffer.byteLength(witnessQuery));
 const witness=()=>{assert.equal(read(d.attendanceAutoWitnessSql())[0].n,0);return d.classifySetupWitness(read(witnessQuery),true);};
 const scopeEquivalence=()=>{
  for(const [table,alias,checks] of [['visitor_requests','v',['visitorScope','initialVisitor']],['attendances','a',['attendanceScope']]]){
   for(const check of checks){
    const legacy=read("SELECT "+f[check](alias)+" AS ok FROM "+table+" "+alias+" ORDER BY "+alias+".participant_id");
    const compact=read("SELECT * FROM (WITH "+f.witnessCte()+" SELECT "+f.compactWitness[check](alias)+" AS ok FROM "+table+" "+alias+" ORDER BY "+alias+".participant_id)");
    assert.deepEqual(compact,legacy);
   }
  }
 };
 const beforeMembers=JSON.stringify(read('SELECT * FROM members')),beforeLedger=JSON.stringify(read('SELECT * FROM ledger_rows'));
 assert.equal(witness(),'ready');assert.equal(f.inspect(read,seed),'absent');
 const runBatch=async batch=>db.batch(batch.map(x=>db.prepare(x.sql).bind(...x.params)));
 const plan=f.plan(seed,date,now);
 assert.ok(plan.every(x=>/^(SELECT |INSERT INTO (practices|visitor_requests|operation_audit)\()/i.test(x.sql)));
 // Forced interruption rolls back every insert including the marker.
 await assert.rejects(()=>runBatch([...plan.slice(0,5),{sql:"SELECT json_extract('rollback','$.x')",params:[]}]));
 assert.equal(f.inspect(read,seed),'absent');
 // Reject a date collision, wrong marker, and activation outside first main push.
 sql.prepare("INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,enabled,remark,version) VALUES(?,?,'existing','13:00','16:00',3,0,'',1)").run('PR-SYN-existing',date);
 await assert.rejects(()=>runBatch(plan));assert.equal(f.inspect(read,seed),'absent');sql.prepare('DELETE FROM practices WHERE practice_id=?').run('PR-SYN-existing');
 const env={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_EVENT_NAME:'push',ZS_APP_STAGE_MATCH_FIXTURE_ACTIVATION:'20261125-match-fixture-approved'};
 d.manual(env,'provision-match-fixture');for(const bad of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_REF:'refs/heads/feat'},{ZS_APP_STAGE_MATCH_FIXTURE_ACTIVATION:''}])assert.throws(()=>d.manual({...env,...bad},'provision-match-fixture'));
 const inspectEnv={...env,ZS_APP_STAGE_MATCH_FIXTURE_ACTIVATION:'',ZS_APP_STAGE_MATCH_FIXTURE_INSPECTION:'20261125-match-fixture-inspect'};
 d.manual(inspectEnv,'inspect-match-fixture');assert.throws(()=>d.manual(inspectEnv,'provision-match-fixture'));assert.throws(()=>d.manual(env,'inspect-match-fixture'));assert.throws(()=>d.manual({...inspectEnv,GITHUB_RUN_ATTEMPT:'2'},'inspect-match-fixture'));
 const c={seed,origin:'https://zenryoku-smash-app-native-business-stage.example.workers.dev',account:'a'.repeat(32),id:'11111111-2222-3333-4444-555555555555',d1Token:'fictional-only'};
 let calls=0;
 const mock=async(url,o)=>{calls++;assert.equal(url,'https://api.cloudflare.com/client/v4/accounts/'+c.account+'/d1/database/'+c.id+'/query');assert.equal(o.method,'POST');assert.equal(o.redirect,'manual');const result=await runBatch(JSON.parse(o.body).batch);return Response.json({success:true,result});};
 assert.deepEqual(await f.provision(c,read,{fetcher:mock,now}),{date,visitors:4});
 assert.equal(calls,1);assert.equal(f.inspect(read,seed),'present');assert.equal(witness(),'ready');scopeEquivalence();
 assert.equal(JSON.stringify(read('SELECT * FROM members')),beforeMembers);assert.equal(JSON.stringify(read('SELECT * FROM ledger_rows')),beforeLedger);
 await assert.rejects(()=>f.provision(c,read,{fetcher:mock,now}),/ALREADY_PROVISIONED_NO_RETRY/);assert.equal(calls,1);
 assert.throws(()=>f.inspect(read,'t'.repeat(43)),/MARKER_HMAC/);
 // Real fixture IDs cannot be accepted on another practice, and arbitrary
 // ownerless requests cannot pass the normal stage witness.
 sql.prepare("UPDATE visitor_requests SET name='tampered' WHERE request_id=?").run(f.PEOPLE[0].requestId);
 assert.throws(witness,/MEMBER_STATE_INCONSISTENT/);scopeEquivalence();
 sql.prepare('UPDATE visitor_requests SET name=? WHERE request_id=?').run(f.PEOPLE[0].name,f.PEOPLE[0].requestId);
 assert.equal(witness(),'ready');
 // Normal Cron publishes; native admin approval records the genuine (here
 // deliberately fictional test) administrator, not an invented visitor owner.
 const {runAppNativeScheduleAuto}=await import('../d1-staging/app-native/schedule-auto.mjs');
 const a=await runAppNativeScheduleAuto({db,auditHmacKey:key,now});assert.equal(a.committed,1);assert.equal(a.unknown,0);
 assert.equal(witness(),'ready');
 const {readVisitorAdmin,decideVisitor}=await import('../d1-staging/app-native/participation.mjs');
 let v=await readVisitorAdmin({db,verifiedLineSubject:subject,body:{},now});assert.equal(v.data.requests.length,4);assert.ok(v.data.requests.every(x=>x.status==='pending'&&x.requestedByMemberId===null));
 for(let i=0;i<4;i++){const p=f.PEOPLE[i];const z=await decideVisitor({db,verifiedLineSubject:subject,body:{operationId:'TEST-FIXTURE-DECIDE-'+i,requestId:p.requestId,practiceId:f.ID,action:'approve',expectedVersion:0},auditHmacKey:key,now});assert.equal(z.data.status,'approved');}
 assert.equal(witness(),'ready');assert.equal(f.inspect(read,seed),'present');scopeEquivalence();
 assert.equal(read("SELECT COUNT(*) AS n FROM attendances WHERE attending=1")[0].n,4);
 assert.equal(JSON.stringify(read('SELECT * FROM members')),beforeMembers);
 const m=await import('../d1-staging/app-native/match-native.mjs');
 const state=await m.readMatch({db,verifiedLineSubject:subject,body:{practiceId:f.ID}});assert.equal(state.data.participants.length,4);
 // Original ledger remains unchanged, new P row carries zero cash movement.
 const ledger=read('SELECT * FROM ledger_rows ORDER BY ledger_date');assert.equal(JSON.stringify([ledger[0]]),beforeLedger);assert.equal(ledger[1].income_yen,0);assert.equal(ledger[1].expense_yen,0);assert.equal(ledger[1].balance_yen,1000);
 // Isolated 30-person synthetic operation timings. Real native engine, authorization,
 // revision digest, SQLite batch, audit and response projection; no network/D1.
 const adminId=read("SELECT member_id FROM members WHERE is_admin=1")[0].member_id;
 for(let i=0;i<26;i++)sql.prepare("INSERT INTO attendances(practice_id,participant_id,display_name,name_kana,category,attending,remark,version,registered_by_member_id) VALUES(?,?,?,?,'member',1,'',0,?)").run(f.ID,'M-PERF-FICTIONAL-'+String(i).padStart(2,'0'),'架空性能'+i,'カクウ',adminId);
 let metrics=null;
 const measuredDb={prepare(query){const s=db.prepare(query),decorate=x=>({...x,async first(){const t=performance.now();try{return await x.first();}finally{if(metrics){metrics.firstCalls++;metrics.firstMs+=performance.now()-t;}}}});return {...decorate(s),bind:(...args)=>decorate(s.bind(...args))};},async batch(items){const t=performance.now();try{return await db.batch(items);}finally{if(metrics){metrics.batchCalls++;metrics.statements+=items.length;metrics.batchMs+=performance.now()-t;}}}};
 const perfCtx={db:measuredDb,verifiedLineSubject:subject,auditHmacKey:key,now};
 let perfState=(await m.createMatch({...perfCtx,body:{practiceId:f.ID,operationId:'TEST-PERF-CREATE-001',enabledCourts:[1,2,3,4],lookaheadCount:5,excludedIds:[],fixedGroups:[]}})).data;
 assert.equal(perfState.participants.length,30);
 assert.equal(perfState.session.settings.showParticipantNumbers,false,'new schedule defaults to names only');
 let seq=0,lastOp='';
 const perform=async(action,payload={},measure=false)=>{const operationId='TEST-PERF-OP-'+String(++seq).padStart(8,'0');metrics=measure?{firstCalls:0,firstMs:0,batchCalls:0,batchMs:0,statements:0}:null;const t=performance.now();const v=(await m.updateMatch({...perfCtx,body:{practiceId:f.ID,action,operationId,expectedSessionVersion:perfState.session.sessionVersion,expectedSettingsVersion:perfState.session.settingsVersion,...payload}})).data;const ms=performance.now()-t;assert.equal(v.practiceId,f.ID);assert.equal((await m.lookupMatch({...perfCtx,db,body:{practiceId:f.ID,operationId}})).data.applied,true);if(measure)console.log('MATCH_PERF_OFFLINE '+JSON.stringify({action,people:30,rounds:v.session.rounds.length,totalMs:Math.round(ms*10)/10,firstCalls:metrics.firstCalls,firstMs:Math.round(metrics.firstMs*10)/10,batchCalls:metrics.batchCalls,batchMs:Math.round(metrics.batchMs*10)/10,statements:metrics.statements}));metrics=null;perfState=v;lastOp=operationId;};
 const beforeLabels=structuredClone(perfState.session.rounds),beforeRevision=perfState.session.sessionVersion,beforeSettings=perfState.session.settingsVersion;
 const body={practiceId:f.ID,operationId:'TEST-DISPLAY-DENIED',action:'numberDisplay',expectedSessionVersion:beforeRevision,expectedSettingsVersion:beforeSettings};
 await assert.rejects(()=>m.updateMatch({...perfCtx,body:{...body,showParticipantNumbers:'false'}}));
 await assert.rejects(()=>m.updateMatch({...perfCtx,verifiedLineSubject:'U'+'b'.repeat(32),body:{...body,showParticipantNumbers:true}}));
 const link=await m.issueMatchGuest({...perfCtx,origin:c.origin,body:{practiceId:f.ID,operationId:'TEST-NUMBERS-GUEST'}});
 const token=new URL(link.data.url).hash.slice(3);
 const guestLabels=async()=>{
  const g=await m.readMatchGuest({db,now,body:{token}});
  return g.data.rounds.flatMap(r=>r.courts.flatMap(c=>[...c.teamA,...c.teamB]));
 };
 assert.ok((await guestLabels()).every(name=>!/^[0-9]+ /.test(name)));
 await perform('numberDisplay',{showParticipantNumbers:true});
 assert.equal(perfState.session.sessionVersion,beforeRevision);
 assert.equal(perfState.session.settingsVersion,beforeSettings+1);
 assert.deepEqual(perfState.session.rounds,beforeLabels);
 assert.equal((await m.readMatch({db,verifiedLineSubject:subject,body:{practiceId:f.ID}})).data.session.settings.showParticipantNumbers,true);
 assert.ok((await guestLabels()).every(name=>/^[0-9]+ /.test(name)));
 await assert.rejects(()=>m.updateMatch({...perfCtx,body:{...body,showParticipantNumbers:false}}));
 await perform('numberDisplay',{showParticipantNumbers:false});
 assert.ok((await guestLabels()).every(name=>!/^[0-9]+ /.test(name)));
 await perform('undo',{targetOperationId:lastOp});assert.equal(perfState.session.settings.showParticipantNumbers,true);
 await perform('start');for(let i=0;i<15;i++)await perform('advance');
 const beforeRound=perfState.session.currentRound;await perform('advance',{},true);assert.equal(perfState.session.currentRound,beforeRound+1);await perform('undo',{targetOperationId:lastOp},true);assert.equal(perfState.session.currentRound,beforeRound);await perform('regenerate',{},true);await perform('finish',{},true);assert.equal(perfState.session.sessionState,'finished');
 assert.equal(JSON.stringify(read('SELECT * FROM ledger_rows ORDER BY ledger_date')),JSON.stringify(ledger),'match operations do not change accounts');
 sql.close();console.log('Dedicated match fixture: atomic pending seed, exact marker, normal Cron and four actual admin approvals PASS (offline only)');
})().catch(e=>{console.error(e);process.exitCode=1;});
