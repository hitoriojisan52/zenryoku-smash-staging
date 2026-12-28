'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const {MAX_READ}=require('../scripts/stage-bonus-migration-diagnostic-once.cjs');
const p=require('../scripts/production-practice-reward-recovery-candidate.cjs');
const w=require('../scripts/production-practice-reward-recovery-execute-once.cjs');
(async()=>{
 const d=new DatabaseSync(':memory:');d.exec('PRAGMA foreign_keys=ON');
 for(const file of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/app-native/schedule-confirm-guards-candidate.sql','d1-staging/app-native/my-smash-candidate.sql','d1-staging/app-native/developer-candidate.sql','d1-staging/app-native/my-smash-publication-candidate.sql','d1-staging/app-native/my-smash-store-candidate.sql','d1-staging/app-native/my-smash-image-candidate.sql','d1-staging/app-native/my-smash-managed-card-candidate.sql','d1-staging/app-native/my-smash-marks-candidate.sql','d1-staging/app-native/my-smash-catalog-candidate.sql'])d.exec(fs.readFileSync(path.resolve(__dirname,'..',file),'utf8'));
 const now=new Date('2026-12-27T12:00:00.000Z'),at=now.toISOString(),sub='U'+'a'.repeat(32);
 d.exec("CREATE TABLE zs_app_business_production_guard(marker,auth_only); INSERT INTO zs_app_business_production_guard VALUES('ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1',1); UPDATE app_smash_ticket_program SET state='active'; UPDATE app_smash_program_epoch SET activated_at='2026-12-01T00:00:00.000Z'; UPDATE app_smash_publication SET scope='all'; INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,status,version) VALUES('OPEN','2025-01-01','opening',0,'opening','confirmed',1); INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,opening_row_id,generation,operation_id,updated_at) VALUES('app','ready','M-A','OPEN',2,'OP-SYN-opening','2025-01-01T00:00:00Z')");
 const add=(id,ch,admin=0)=>{d.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,?,?,1,?)").run(id,'secret-name-'+id,'U'+(ch.length===1?ch.repeat(32):ch.padStart(32,'0')),admin);d.prepare("INSERT INTO app_smash_profiles VALUES(?,'accepted',1,0,'secret-card','S01',1)").run(id);d.prepare("INSERT INTO app_smash_eligibility_events VALUES(?,1,'2026-12-01T00:00:00.000Z',1)").run(id);};
 add('M-A','a',1);for(let i=1;i<48;i++)add('F-'+i,i.toString(16).padStart(4,'0'));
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

 const settle=async i=>settleMySmashRewards({db,session:{source:'liff',memberBinding:'F-'+i,sub:'U'+i.toString(16).padStart(32,'0')},body:{},now});
 // 4 previously settled members cross three, one already has three,
 // two get only duty/shuttle additions, 12 other members gain 16 practices.
 for(let i=1;i<=4;i++){make(1,'F-'+i);make(2,'F-'+i);await settle(i);make(3,'F-'+i);}
 for(let i=5;i<=16;i++){make(3,'F-'+i);if(i<=8)make(4,'F-'+i);}
 for(let i=17;i<=18;i++){make(1,'F-'+i);await settle(i);d.prepare('UPDATE attendances SET category=? WHERE participant_id=?').run(i===17?'duty':'shuttle','F-'+i);}
 for(let j=1;j<=3;j++)make(j,'F-19');await settle(19);
 const read=()=>p.classifyPreview({...d.prepare(p.previewSql()).get(at)});
 const before=read();assert.deepEqual(before,w.EXPECTED);
 const seed='S'.repeat(43),plan=w.executionPlan(at,seed);
 assert.equal(plan.length,4);assert(!JSON.stringify(plan).includes(seed));assert.deepEqual(plan,w.executionPlan(at,seed));assert.notDeepEqual(plan,w.executionPlan(at,'T'.repeat(43)));
 const snapshot=()=>d.prepare('SELECT * FROM app_smash_ticket_journal ORDER BY operation_id,member_id,kind').all();
 const original=snapshot();
 const apply=batch=>{d.exec('SAVEPOINT writer');try{const result=batch.map(({sql,params})=>{const q=d.prepare(sql);if(q.columns().length)return {success:true,results:q.all(...params),meta:{rows_read:36000,rows_written:0}};const m=q.run(...params);return {success:true,results:[],meta:{rows_read:20000,rows_written:m.changes}}});d.exec('RELEASE writer');return w.resultSummary({success:true,result});}catch(e){d.exec('ROLLBACK TO writer; RELEASE writer');throw e}};
 // Changed attendance, existing ordinary settlement and old five rule drift
 // must refuse BEFORE writing. Successful batch preserves all old rows.
 d.exec('SAVEPOINT drift');d.exec("UPDATE payments SET completed=0 WHERE participant_id='F-1' AND practice_id='PR-SYN-3'");assert.throws(()=>apply(plan));assert.deepEqual(snapshot(),original);d.exec('ROLLBACK TO drift; RELEASE drift');
 d.exec('SAVEPOINT concurrent');await settle(1);const changed=snapshot();assert.throws(()=>apply(plan));assert.deepEqual(snapshot(),changed);d.exec('ROLLBACK TO concurrent; RELEASE concurrent');
 const nets=()=>d.prepare("SELECT member_id,CASE WHEN kind LIKE '%_adjust' THEN substr(kind,1,length(kind)-7) ELSE kind END AS k,source_id,SUM(delta) AS net FROM app_smash_ticket_journal GROUP BY member_id,k,source_id ORDER BY member_id,k,source_id").all();
 d.exec('SAVEPOINT parity');for(let i=1;i<=18;i++)await settle(i);const canonical=nets();d.exec('ROLLBACK TO parity; RELEASE parity');
 const postFailure=plan.map((q,i)=>i===3?{sql:"SELECT json_extract('forced-post-failure','$.ok') AS authorized",params:[]}:q);assert.throws(()=>apply(postFailure));assert.deepEqual(snapshot(),original);
 const result=apply(plan);assert.equal(result.normalAdd,64);assert.equal(result.journalEntries,22);assert.equal(result.futureTickets,15);assert.equal(result.postBlocked,0);assert.deepEqual(nets(),canonical);
 const after=read();assert.equal(after.correctionEntries,0);assert.equal(after.blocked,0);assert.equal(after.pending,5);assert.equal(after.tickets,15);
 assert.deepEqual(snapshot().filter(r=>!r.operation_id.startsWith('SMASH-RECON-RECOVERY-')),original);assert(snapshot().filter(r=>r.operation_id.startsWith('SMASH-RECON-RECOVERY-')).every(r=>r.delta>0));
 const final=snapshot();assert.throws(()=>apply(plan));assert.deepEqual(snapshot(),final);
 console.log('PASS exact 48-member fictional writer, 18 people/22 journal entries/+64, future +15; existing rows preserved, member parity, atomic drift/duplicate refusal');
 const activation=require('../scripts/production-bonus-activate-once.cjs');
 assert.deepEqual(after,activation.EXPECTED);
 const migration=activation.executionPlan(at,seed,{permitRecord:123,runId:456});
 const allState=()=>JSON.stringify([snapshot(),d.prepare('SELECT * FROM app_smash_admin_operations ORDER BY operation_id').all(),d.prepare('SELECT * FROM app_smash_admin_control').all()]);
 const preserved=allState();
 const activate=batch=>{d.exec('SAVEPOINT activate');try{const result=batch.map(({sql,params})=>{const q=d.prepare(sql);if(q.columns().length)return {success:true,results:q.all(...params),meta:{rows_read:3000,rows_written:0}};const m=q.run(...params);return {success:true,results:[],meta:{rows_read:1000,rows_written:m.changes}}});const summary=activation.resultSummary({success:true,result});d.exec('RELEASE activate');return summary;}catch(e){d.exec('ROLLBACK TO activate; RELEASE activate');throw e}};
 d.exec('SAVEPOINT drift2');d.exec("UPDATE payments SET completed=0 WHERE participant_id='F-1' AND practice_id='PR-SYN-3'");assert.throws(()=>activate(migration));assert.equal(allState(),preserved);d.exec('ROLLBACK TO drift2; RELEASE drift2');
 for(const idx of [7,12]){const bad=migration.map((q,i)=>i===idx?{sql:"SELECT json_extract('forced-post-failure','$.ok') AS authorized",params:[]}:q);assert.throws(()=>activate(bad));assert.equal(allState(),preserved);}
 const migrationResult=activate(migration);assert.equal(migrationResult.bonusAdd,15);assert.equal(migrationResult.creditedMembers,5);assert.equal(migrationResult.bonusEvery,3);
 const receipts=d.prepare("SELECT * FROM app_smash_admin_operations WHERE kind IN ('practiceBonusV3Member','practiceBonusV3')").all();assert.equal(receipts.length,6);
 assert.equal(d.prepare("SELECT COUNT(*) AS n FROM app_smash_ticket_journal WHERE operation_id LIKE 'SMASH-PRACTICE-BONUS-V3:%' AND delta=3").get().n,5);
 assert.deepEqual(snapshot().filter(r=>!r.operation_id.startsWith('SMASH-PRACTICE-BONUS-V3:')),final);
 const actualWitness=require('../scripts/app-native-business-stage.cjs').smashLiveWitnessSql;
 assert.equal(d.prepare(actualWitness()).get().bad,0);
 const activated=allState();assert.throws(()=>activate(migration));assert.equal(allState(),activated);
 for(let i=1;i<=19;i++)await settle(i);assert.equal(allState(),activated);
 // Optional pinned V30-compatible checkout: run real reward settlement on
 // the same migrated database, then prove no history or balance changed.
 if(process.env.ZS_RECOVERY_OFFLINE_ROOT){
  const root=process.env.ZS_RECOVERY_OFFLINE_ROOT;
  const {settleMySmashRewards:recover}=await import(require('node:url').pathToFileURL(path.join(root,'d1-staging/app-native/my-smash-rewards.mjs')).href);
  for(let i=1;i<=19;i++)await recover({db,session:{source:'liff',memberBinding:'F-'+i,sub:'U'+i.toString(16).padStart(32,'0')},body:{},now});
  assert.equal(allState(),activated);
  const recoverWitness=require(path.join(root,'scripts/app-native-business-stage.cjs')).smashLiveWitnessSql;
  assert.equal(d.prepare(recoverWitness()).get().bad,0);
 }
 console.log('PASS production activation exact +15, 5 members, atomic global switch, drift/rollback/replay refusal, current and compatible reward parity');
 d.close();
})().catch(e=>{console.error(e);process.exitCode=1});
