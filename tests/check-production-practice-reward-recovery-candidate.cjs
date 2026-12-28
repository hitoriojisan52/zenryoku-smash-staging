'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const {MAX_READ}=require('../scripts/stage-bonus-migration-diagnostic-once.cjs');
const p=require('../scripts/production-practice-reward-recovery-candidate.cjs');
(async()=>{
 const d=new DatabaseSync(':memory:');d.exec('PRAGMA foreign_keys=ON');
 for(const file of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/app-native/schedule-confirm-guards-candidate.sql','d1-staging/app-native/my-smash-candidate.sql','d1-staging/app-native/developer-candidate.sql','d1-staging/app-native/my-smash-publication-candidate.sql','d1-staging/app-native/my-smash-store-candidate.sql','d1-staging/app-native/my-smash-image-candidate.sql','d1-staging/app-native/my-smash-managed-card-candidate.sql'])d.exec(fs.readFileSync(path.resolve(__dirname,'..',file),'utf8'));
 const now=new Date('2026-12-27T12:00:00.000Z'),at=now.toISOString(),sub='U'+'a'.repeat(32);
 d.exec("CREATE TABLE zs_app_business_production_guard(marker,auth_only); INSERT INTO zs_app_business_production_guard VALUES('ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1',1); UPDATE app_smash_ticket_program SET state='active'; UPDATE app_smash_program_epoch SET activated_at='2026-12-01T00:00:00.000Z'; UPDATE app_smash_publication SET scope='all'; INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,status,version) VALUES('OPEN','2025-01-01','opening',0,'opening','confirmed',1); INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,opening_row_id,generation,operation_id,updated_at) VALUES('app','ready','M-A','OPEN',2,'OP-SYN-opening','2025-01-01T00:00:00Z')");
 const add=(id,ch,admin=0)=>{d.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,?,?,1,?)").run(id,'secret-name-'+id,'U'+(ch.length===1?ch.repeat(32):ch.padStart(32,'0')),admin);d.prepare("INSERT INTO app_smash_profiles VALUES(?,'accepted',1,0,'secret-card','S01',1)").run(id);d.prepare("INSERT INTO app_smash_eligibility_events VALUES(?,1,'2026-12-01T00:00:00.000Z',1)").run(id);};
 add('M-A','a',1);add('M-B','b');add('M-C','c');add('M-D','d');add('M-E','e');
 d.prepare("INSERT INTO app_developer_accounts VALUES('M-A',?,1,1)").run('a'.repeat(64));
 const db={prepare(s){const bind=(...v)=>({s,v,first:async()=>d.prepare(s).get(...v)||null});return {...bind(),bind};},async batch(ss){d.exec('SAVEPOINT memberbatch');try{const rows=ss.map(({s,v})=>{const st=d.prepare(s);return {success:true,results:st.columns().length?st.all(...v):(st.run(...v),[])};});d.exec('RELEASE memberbatch');return rows;}catch(e){d.exec('ROLLBACK TO memberbatch; RELEASE memberbatch');throw e;}}};
 const {settleMySmashRewards,previewPracticeBonusMigration}=await import('../d1-staging/app-native/my-smash-rewards.mjs');
 const make=(day,id)=>{
  const date='2026-12-'+String(day).padStart(2,'0'),pid='PR-SYN-'+day,op='OP-'+pid;
  if(!d.prepare('SELECT 1 FROM practices WHERE practice_id=?').get(pid)){
   d.prepare("INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,enabled,version) VALUES(?,?,'架空','09:00','11:00',2,0,0)").run(pid,date);
   d.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,practice_id,status,version,publish_operation_id) VALUES(?,?,?,0,'practice',?,'open',1,?)").run('P-'+pid,date,'fixture',pid,op);
   d.prepare("UPDATE practices SET enabled=1,version=1,confirm_operation_id=? WHERE practice_id=?").run(op,pid);
   d.prepare("UPDATE ledger_rows SET status='confirmed' WHERE practice_id=?").run(pid);
   d.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'ledger.change','M-A',?,?,?)").run('CONF-'+pid,at,'P-'+pid,JSON.stringify({response:{action:'confirm',version:1}}));
  }
  d.prepare("INSERT INTO attendances(practice_id,participant_id,display_name,category,attending,registered_by_member_id) VALUES(?,?,'架空','member',1,?)").run(pid,id,id);
  d.prepare("INSERT INTO payments(practice_id,participant_id,completed) VALUES(?,?,1)").run(pid,id);
 };
 for(const [id,ch,n] of [['M-A','a',8],['M-B','b',5],['M-C','c',3],['M-D','d',0],['M-E','e',3]]){
  for(let i=1;i<=n;i++)make(i,id);
  await settleMySmashRewards({db,session:{source:'liff',memberBinding:id,sub:'U'+ch.repeat(32)},body:{},now});
 }
 d.exec("UPDATE app_smash_profiles SET owner_enabled=0 WHERE member_id='M-C'; INSERT INTO app_smash_eligibility_events VALUES('M-C',2,'2026-12-27T12:00:00.000Z',0)");

 const sql=p.previewSql(),read=()=>p.classifyPreview({...d.prepare(sql).get(at)});
 const base=read();assert.equal(base.correctionEntries,0);assert.equal(base.futureTickets,6);
 const snapshot=()=>d.prepare("SELECT * FROM app_smash_ticket_journal ORDER BY operation_id,member_id,kind").all();
 // Old bonus net remains correct before correction. Source differences are
 // both signs: remove a practice (crosses 5 threshold for B), add practice
 // for D, and swap A's category to duty (adds 2). Excluded C not touched.
 d.exec("UPDATE payments SET completed=0 WHERE participant_id='M-B' AND practice_id='PR-SYN-1'; UPDATE attendances SET category='duty' WHERE participant_id='M-A' AND practice_id='PR-SYN-2'");
 make(2,'M-D');make(3,'M-D');make(4,'M-D');make(5,'M-D');make(6,'M-D');
 // D: 5 additions, raises old-five bonus; B: one return and old bonus removal.
 const x=read();console.log('fictional mixed preview',JSON.stringify(x));
 assert.equal(x.rewardDiff,3);assert.equal(x.normalEntries,7);assert.equal(x.bonusEntries,2);
 assert.equal(x.normalAdd,17);assert.equal(x.normalRemove,3);assert.equal(x.bonusAdd,3);assert.equal(x.bonusRemove,3);
 assert.equal(x.correctionEntries,9);assert.equal(x.futureMembers,3);assert.equal(x.futureTickets,9);
 assert(!JSON.stringify(x).includes('M-')&&!JSON.stringify(x).includes('secret')&&!JSON.stringify(x).includes('SYN-'));
 const prior=snapshot(),batch=p.correctionPlan({at,operationHash:'a'.repeat(64),expected:x});
 const apply=(batch)=>{d.exec('SAVEPOINT recovery');try{for(const {sql,params} of batch){const stmt=d.prepare(sql);if(stmt.columns().length){const rr=stmt.all(...params);assert.equal(rr.length,1);assert.equal(rr[0].authorized,1);}else stmt.run(...params);}d.exec('RELEASE recovery');}catch(e){d.exec('ROLLBACK TO recovery; RELEASE recovery');throw e}};
 const unchanged=()=>assert.deepEqual(snapshot(),prior);
 d.exec('SAVEPOINT changed');d.exec("UPDATE payments SET completed=1 WHERE participant_id='M-B' AND practice_id='PR-SYN-1'");assert.throws(()=>apply(batch));unchanged();d.exec('ROLLBACK TO changed; RELEASE changed');
 d.exec('SAVEPOINT missing');d.exec("DELETE FROM operation_audit WHERE operation_id='CONF-PR-SYN-1'");assert.throws(read);assert.throws(()=>apply(batch));unchanged();d.exec('ROLLBACK TO missing; RELEASE missing');
 d.exec('SAVEPOINT duplicate');d.exec("INSERT INTO operation_audit SELECT 'DUP',operation,actor_member_id,timestamp_raw,target_id,result_json FROM operation_audit WHERE operation_id='CONF-PR-SYN-1'");assert.throws(read);assert.throws(()=>apply(batch));unchanged();d.exec('ROLLBACK TO duplicate; RELEASE duplicate');
 d.exec('SAVEPOINT scope');d.exec("CREATE TABLE zs_app_business_stage_guard(marker)");assert.throws(read);assert.throws(()=>apply(batch));unchanged();d.exec('ROLLBACK TO scope; RELEASE scope');
 // P2: the canonical CTE extracts only visitor source[0]. Each malformed
 // representation below must now be rejected by preview + atomic guard;
 // no journal adjustment is allowed even with a real confirmed practice.
 for(const source of ['["PR-SYN-1","NOT-A-VISITOR","EXTRA"]','["PR-SYN-1"]','["PR-SYN-1",null]','["PR-SYN-1",17]','["PR-SYN-1",""]','[ "PR-SYN-1", "VISITOR" ]','{"0":"PR-SYN-1","1":"VISITOR"}','["PR-SYN-1","VISITOR"']){
  d.exec('SAVEPOINT noncanonical');d.prepare("INSERT INTO app_smash_ticket_journal VALUES('VISITOR-BAD','M-D','visitor',?,3,?)").run(source,at);
  const before=snapshot();assert.throws(read);assert.throws(()=>apply(batch));assert.deepEqual(snapshot(),before);d.exec('ROLLBACK TO noncanonical; RELEASE noncanonical');
 }
 // A genuinely canonical two-element historic visitor source may be
 // corrected if the underlying confirmed practice is still proved.
 d.exec('SAVEPOINT canonical_visitor');d.prepare("INSERT INTO app_smash_ticket_journal VALUES('VISITOR-OLD','M-D','visitor',json_array('PR-SYN-1','VISITOR'),3,?)").run(at);
 const visitor=read();assert.equal(visitor.normalRemove,x.normalRemove+3);assert.equal(visitor.correctionEntries,x.correctionEntries+1);
 const vb=p.correctionPlan({at,operationHash:'b'.repeat(64),expected:visitor});
 // Same signed totals and count, but invalid shape: the actual transaction
 // guard (not merely an aggregate change) must stop this candidate.
 d.exec('ROLLBACK TO canonical_visitor; RELEASE canonical_visitor');
 d.exec('SAVEPOINT same_totals_bad');d.prepare("INSERT INTO app_smash_ticket_journal VALUES('VISITOR-OLD','M-D','visitor',json_array('PR-SYN-1','VISITOR','EXTRA'),3,?)").run(at);
 const wrong=snapshot();assert.throws(read);assert.throws(()=>apply(vb));assert.deepEqual(snapshot(),wrong);d.exec('ROLLBACK TO same_totals_bad; RELEASE same_totals_bad');
 d.exec('SAVEPOINT canonical_visitor');d.prepare("INSERT INTO app_smash_ticket_journal VALUES('VISITOR-OLD','M-D','visitor',json_array('PR-SYN-1','VISITOR'),3,?)").run(at);
 apply(vb);assert.equal(read().correctionEntries,0);
 d.exec('ROLLBACK TO canonical_visitor; RELEASE canonical_visitor');unchanged();
 assert.throws(()=>p.classifyPreview({...x,extra:'pii'}));assert.throws(()=>p.classifyPreview({...x,correctionEntries:999}));assert.throws(()=>p.correctionPlan({at,operationHash:'b'.repeat(64),expected:base}));
 // Canonical member settle parity: compare net by member, kind, source and
 // balance after individual settlement on a savepoint, then candidate batch.
 const nets=()=>d.prepare("SELECT member_id,CASE WHEN kind LIKE '%_adjust' THEN substr(kind,1,length(kind)-7) ELSE kind END AS k,source_id,SUM(delta) AS net FROM app_smash_ticket_journal GROUP BY member_id,k,source_id ORDER BY member_id,k,source_id").all();
 d.exec('SAVEPOINT canonical');for(const [id,ch] of [['M-A','a'],['M-B','b'],['M-D','d']])await settleMySmashRewards({db,session:{source:'liff',memberBinding:id,sub:'U'+ch.repeat(32)},body:{},now});
 const canonical=nets();d.exec('ROLLBACK TO canonical; RELEASE canonical');unchanged();
 apply(batch);assert.deepEqual(nets(),canonical);const after=read();assert.equal(after.correctionEntries,0);assert.equal(after.blocked,0);assert.equal(after.tickets,x.futureTickets);assert.equal(after.pending,x.futureMembers);
 assert.equal(snapshot().length,prior.length+x.correctionEntries);
 assert.deepEqual(snapshot().filter(r=>!r.operation_id.startsWith('SMASH-RECON-RECOVERY-')),prior);
 const settled=snapshot();assert.throws(()=>apply(batch));assert.deepEqual(snapshot(),settled);
 // 40 source deltas is exactly canonical member batch size; 41 stops
 // rather than silently truncating. Unknown and noncanonical source deltas
 // also stop, even when the aggregate historical nets happen to still match.
 d.exec('SAVEPOINT cap');for(let i=7;i<=26;i++){make(i,'M-D');d.prepare("UPDATE attendances SET category='duty' WHERE participant_id='M-D' AND practice_id=?").run('PR-SYN-'+i);}
 const cap=read();assert.equal(cap.normalEntries,40);
 d.exec("UPDATE attendances SET category='duty' WHERE participant_id='M-D' AND practice_id='PR-SYN-2'");assert.throws(read);d.exec('ROLLBACK TO cap; RELEASE cap');
 d.exec('SAVEPOINT corrupt');d.prepare("INSERT INTO app_smash_ticket_journal VALUES('BAD1','M-A','practice_adjust','PR-SYN-1',1,?),('BAD2','M-A','practice_adjust','PR-SYN-2',-1,?)").run(at,at);assert.throws(read);d.exec('ROLLBACK TO corrupt; RELEASE corrupt');
 d.exec('SAVEPOINT unknown');d.prepare("INSERT INTO app_smash_ticket_journal VALUES('UNKNOWN','M-D','duty','SYN-NO-PRACTICE',2,?)").run(at);assert.throws(read);d.exec('ROLLBACK TO unknown; RELEASE unknown');
 d.exec('SAVEPOINT many');for(let i=0;i<96;i++)add('SYN-'+i.toString().padStart(3,'0'),(i+100).toString(16).padStart(4,'0'));
 const started=performance.now(),many=read();assert.equal(many.eligible,100);console.log('Fictional 100-member preview SQLite ms='+Math.round(performance.now()-started));add('SYN-OVER','0fff');assert.throws(read);d.exec('ROLLBACK TO many; RELEASE many');
 assert.deepEqual(snapshot(),settled);
 console.log('PASS bounded aggregate-only preview, atomic correction parity with canonical member settlement, old five-rule, both signs, rollback, no replay, no IDs in results');
 d.close();
})().catch(e=>{console.error(e);process.exitCode=1});
