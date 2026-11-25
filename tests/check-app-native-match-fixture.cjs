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
 sql.close();console.log('Dedicated match fixture: atomic pending seed, exact marker, normal Cron and four actual admin approvals PASS (offline only)');
})().catch(e=>{console.error(e);process.exitCode=1;});
