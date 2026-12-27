'use strict';
// All-data fictional, no network; exercise actual D1 statement batches.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite'),{randomUUID}=require('node:crypto');
module.exports=async function(){
 const {readMySmashAdmin,changeMySmashAdmin,lookupMySmashAdmin,readMySmashAdminInventory}=await import('../d1-staging/app-native/my-smash-admin.mjs');
 const {readMySmashWallet}=await import('../d1-staging/app-native/my-smash-wallet.mjs');
 const {settleMySmashRewards,practiceRewardEventStatements,previewPracticeBonusMigration,applyPracticeBonusMigration,finishPracticeBonusMigration}=await import('../d1-staging/app-native/my-smash-rewards.mjs');
 const {practiceBonusDifference,practiceBonusEverySql}=await import('../d1-staging/app-native/my-smash-bonus-rule.mjs');
 const {smashLiveWitnessSql}=require('../scripts/app-native-business-stage.cjs');
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
 const now=new Date('2026-12-27T10:00:00.000Z'),at=now.toISOString(),key='x'.repeat(64),sub='U'+'a'.repeat(32);
 try{
  for(const p of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/app-native/schedule-confirm-guards-candidate.sql','d1-staging/app-native/my-smash-candidate.sql','d1-staging/app-native/developer-candidate.sql','d1-staging/app-native/my-smash-publication-candidate.sql','d1-staging/app-native/my-smash-store-candidate.sql','d1-staging/app-native/my-smash-image-candidate.sql','d1-staging/app-native/my-smash-managed-card-candidate.sql','d1-staging/app-native/my-smash-marks-candidate.sql','d1-staging/app-native/my-smash-catalog-candidate.sql'])sql.exec(fs.readFileSync(path.resolve(__dirname,'..',p),'utf8'));
  const member=(id,line,admin=0,enabled=1)=>{sql.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,?,?,1,?)").run(id,'架空'+id,line,admin);sql.prepare("INSERT INTO app_smash_profiles VALUES(?,'accepted',?,0,'架空','S01',1)").run(id,enabled);sql.prepare("INSERT INTO app_smash_eligibility_events VALUES(?,1,'2026-12-01T00:00:00.000Z',?)").run(id,enabled);};
  member('M-A',sub,1);member('M-B','U'+'b'.repeat(32));member('M-C','U'+'c'.repeat(32),0,0);
  sql.prepare("INSERT INTO app_developer_accounts VALUES('M-A',?,1,1)").run('a'.repeat(64));
  sql.exec("UPDATE app_smash_ticket_program SET state='active'; UPDATE app_smash_program_epoch SET activated_at='2026-12-01T00:00:00.000Z'; UPDATE app_smash_publication SET scope='all'; INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,status,version) VALUES('OPEN','2025-01-01','opening',0,'opening','confirmed',1); INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,opening_row_id,generation,operation_id,updated_at) VALUES('app','ready','M-A','OPEN',2,'OP-SYN-opening','2025-01-01T00:00:00Z')");
  let lost=false,failSql=false,statements=0;
  const db={prepare(s){const bind=(...v)=>({s,v,first:async()=>sql.prepare(s).get(...v)||null,all:async()=>({success:true,results:sql.prepare(s).all(...v)})});return {...bind(),bind};},async batch(ss){statements+=ss.length;sql.exec('BEGIN IMMEDIATE');let results;try{results=ss.map(({s,v})=>{if(failSql&&s.startsWith('INSERT INTO app_smash_ticket_journal'))throw Error('fictional transaction fault');const st=sql.prepare(s);return {success:true,results:st.columns().length?st.all(...v):(st.run(...v),[])};});sql.exec('COMMIT');}catch(e){sql.exec('ROLLBACK');throw e;}if(lost&&ss.some(x=>x.s.startsWith('INSERT INTO app_smash_admin_operations SELECT'))){lost=false;throw Error('fictional lost reply');}return results;}};
  const session={source:'liff',memberBinding:'M-A',sub};
  const ctx=body=>({db,session,body,auditHmacKey:key,now});
  const bad=()=>sql.prepare(smashLiveWitnessSql(true)).get().bad;
  const balance=id=>sql.prepare('SELECT COALESCE(SUM(delta),0) n FROM app_smash_ticket_journal WHERE member_id=?').get(id).n;
  const count=()=>sql.prepare("SELECT COUNT(*) n FROM app_smash_ticket_journal WHERE kind='manual'").get().n;
  const prep=async(amount=5)=>{const {state,grantAll}=await readMySmashAdmin(ctx({}));return {operationId:randomUUID(),expectedVersion:state.version,action:'grantAll',amount,reason:'架空一括',token:grantAll.token};};
  let v=await readMySmashAdmin(ctx({}));assert.deepEqual([v.grantAll.count,v.grantAll.excluded],[2,1]);assert.ok(v.grantAll.token);
  let b=await prep();
  for(const patch of [{amount:0},{amount:1001},{amount:1.5},{reason:' '},{token:'invalid'}])await assert.rejects(changeMySmashAdmin(ctx({...b,...patch})),/invalid_input/);
  await assert.rejects(changeMySmashAdmin({...ctx(b),session:{source:'liff',memberBinding:'M-B',sub:'U'+'b'.repeat(32)}}),/forbidden/);
  await assert.rejects(changeMySmashAdmin({...ctx(b),now:new Date(now.getTime()+301000)}),/conflict/);
  sql.exec("UPDATE app_smash_profiles SET owner_enabled=0 WHERE member_id='M-B'");await assert.rejects(changeMySmashAdmin(ctx(b)),/conflict/);assert.equal(count(),0);sql.exec("UPDATE app_smash_profiles SET owner_enabled=1 WHERE member_id='M-B'");
  failSql=true;await assert.rejects(changeMySmashAdmin(ctx(b)),/result_unknown/);failSql=false;assert.equal(count(),0);
  lost=true;const granted=await changeMySmashAdmin(ctx(b));assert.equal(granted.count,2);assert.equal(granted.total,10);assert.deepEqual([balance('M-A'),balance('M-B'),balance('M-C')],[5,5,0]);
  assert.deepEqual(await changeMySmashAdmin(ctx(b)),granted);assert.deepEqual((await lookupMySmashAdmin(ctx({operationId:b.operationId}))).result,granted);assert.equal(count(),2);
  await assert.rejects(changeMySmashAdmin(ctx({...b,amount:6})),/conflict/);
  assert.equal((await readMySmashAdminInventory(ctx({mode:'history',target:'M-B',offset:0}))).rows[0].reason,'架空一括');
  const wallet=await readMySmashWallet(ctx({offset:0}));assert.equal(wallet.history[0].reason,'架空一括');assert.equal(wallet.balance,5);assert.equal(wallet.bonusEvery,5);
  assert.equal(sql.prepare('SELECT version FROM app_smash_admin_control').get().version,1+sql.prepare("SELECT COUNT(*) n FROM app_smash_admin_operations").get().n);
  for(let i=0;i<98;i++)member('M-F'+String(i).padStart(3,'0'),'U'+(i+100).toString(16).padStart(32,'0'));
  v=await readMySmashAdmin(ctx({}));assert.equal(v.grantAll.count,100);b=await prep(1);
  const start=performance.now();const hundred=await changeMySmashAdmin(ctx(b));assert.equal(hundred.count,100);assert.equal(hundred.total,100);assert.equal(count(),102);
  console.log('#1267 grant 100 fictional recipients atomic SQLite ms='+Math.round(performance.now()-start));
  assert.equal(bad(),0); // all child receipt versions must be JSON integers
  member('M-OVER','U'+'f'.repeat(32));v=await readMySmashAdmin(ctx({}));assert.equal(v.grantAll.count,101);assert.equal(v.grantAll.token,null);
  sql.exec("UPDATE app_smash_profiles SET owner_enabled=0");v=await readMySmashAdmin(ctx({}));assert.equal(v.grantAll.count,0);assert.equal(v.grantAll.token,null);
  sql.exec("UPDATE app_smash_profiles SET owner_enabled=1 WHERE member_id IN ('M-A','M-B')");
  console.log('#1267 G02-G06: grants, exact set/expiry/role, invalid/zero/cap, atomic rollback, lost response/replay, legacy wallet receipt PASS');
  const make=(day,id='M-A')=>{
   const date='2026-12-'+String(day).padStart(2,'0'),practice='PR-SYN-'+day,op='OP-'+practice;
   if(!sql.prepare('SELECT 1 FROM practices WHERE practice_id=?').get(practice)){
    sql.prepare("INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,enabled,version) VALUES(?,?,'架空','09:00','11:00',2,0,0)").run(practice,date);
    sql.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,practice_id,status,version,publish_operation_id) VALUES(?,?,?,0,'practice',?,'open',1,?)").run('P-'+practice,date,'fixture',practice,op);
    sql.prepare("UPDATE practices SET enabled=1,version=1,confirm_operation_id=? WHERE practice_id=?").run(op,practice);
    sql.prepare("UPDATE ledger_rows SET status='confirmed' WHERE practice_id=?").run(practice);
    sql.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'ledger.change','M-A',?,?,?)").run('CONF-'+practice,at,'P-'+practice,JSON.stringify({response:{action:'confirm',version:1}}));
   }
   sql.prepare("INSERT INTO attendances(practice_id,participant_id,display_name,category,attending,registered_by_member_id) VALUES(?,?,'架空','member',1,?)").run(practice,id,id);
   sql.prepare("INSERT INTO payments(practice_id,participant_id,completed) VALUES(?,?,1)").run(practice,id);
  };
  for(const [n,diff] of [[0,0],[2,0],[3,3],[5,0],[6,3],[8,3],[10,3],[15,6],[20,6]])assert.equal(practiceBonusDifference(n*3,Math.floor(n/5)*3),diff);
  assert.throws(()=>practiceBonusDifference(9,6));assert.throws(()=>practiceBonusDifference(8,0));
  for(let d=1;d<=8;d++)make(d);
  for(let d=1;d<=3;d++)make(d,'M-B');
  const bSession={source:'liff',memberBinding:'M-B',sub:'U'+'b'.repeat(32)};
  await settleMySmashRewards(ctx({}));await settleMySmashRewards({...ctx({}),session:bSession});
  const bonus=id=>sql.prepare("SELECT COALESCE(SUM(delta),0) n FROM app_smash_ticket_journal WHERE member_id=? AND kind IN ('practice_bonus','practice_bonus_adjust')").get(id).n;
  assert.deepEqual([bonus('M-A'),bonus('M-B')],[3,0]);
  const mig={db,session,permitRecord:'123456',auditHmacKey:key,now};
  // Prior to a separate approval the following functions are not reachable
  // from runtime. Only this fictional harness exercises the candidate.
  const preview=await previewPracticeBonusMigration(mig);assert.deepEqual(preview.members.map(x=>[x.memberId,x.delta,x.state]),[['M-A',3,'pending'],['M-B',3,'pending']]);
  await assert.rejects(finishPracticeBonusMigration(mig),/result_unknown/);
  failSql=true;await assert.rejects(applyPracticeBonusMigration({...mig,memberIds:['M-A','M-B']}),/result_unknown/);failSql=false;assert.deepEqual([bonus('M-A'),bonus('M-B')],[3,0]);
  const first=await applyPracticeBonusMigration({...mig,memberIds:['M-A']});assert.equal(first.credited,1);assert.equal(bonus('M-A'),6);assert.equal(bonus('M-B'),0);
  assert.equal((await applyPracticeBonusMigration({...mig,memberIds:['M-A']})).credited,0);
  // Reconciliation uses the durable 3x receipt; never claw back with old 5x.
  const afterFirst=await settleMySmashRewards(ctx({}));assert.equal(afterFirst.journalEntries,0);assert.equal(bonus('M-A'),6);assert.equal((await readMySmashWallet(ctx({offset:0}))).nextBonus,1);
  assert.equal((await applyPracticeBonusMigration({...mig,memberIds:['M-B']})).credited,1);assert.equal(bonus('M-B'),3);
  // 50 then 100 eligible fictional members: the historical pass is always
  // five members per mutation, never a production-sized unbounded Cron scan.
  for(const [from,to] of [[0,48],[48,98]]){
   const ids=[];
   for(let i=from;i<to;i++){
    const id='M-F'+String(i).padStart(3,'0'),memberSub='U'+(i+100).toString(16).padStart(32,'0');
    sql.prepare("UPDATE app_smash_profiles SET owner_enabled=1 WHERE member_id=?").run(id);
    for(let d=1;d<=3;d++)make(d,id);
    await settleMySmashRewards({...ctx({}),session:{source:'liff',memberBinding:id,sub:memberSub}});
    assert.equal(bonus(id),0);ids.push(id);
   }
   const t=performance.now(),beforeStatements=statements;let total=0;
   for(let i=0;i<ids.length;i+=5)total+=(await applyPracticeBonusMigration({...mig,memberIds:ids.slice(i,i+5)})).credited;
   assert.equal(total,ids.length);assert.ok(ids.every(id=>bonus(id)===3));
   console.log('#1267 historical migration fictional cumulative members='+(to+2)+' batch size<=5, new awards='+total+', statements='+(statements-beforeStatements)+', SQLite ms='+Math.round(performance.now()-t));
  }
  // P2: reproduce all three present-day exclusions with genuine past 5x
  // awards. The migration must preserve their balances and the complete
  // deployment witness, while still rejecting unexplained missing awards.
  member('M-D','U'+'d'.repeat(32));member('M-E','U'+'e'.repeat(32));
  const cSession={source:'liff',memberBinding:'M-C',sub:'U'+'c'.repeat(32)};
  sql.exec("UPDATE app_smash_profiles SET owner_enabled=1 WHERE member_id='M-C'; INSERT INTO app_smash_eligibility_events VALUES('M-C',2,'2026-12-01T00:00:00.001Z',1); INSERT INTO app_smash_eligibility_events VALUES('M-OVER',2,'2026-12-27T10:00:00.000Z',0)");
  for(const [id,peer,n] of [['M-C','c',3],['M-D','d',8],['M-E','e',3]]){
   for(let d=1;d<=n;d++)make(d,id);
   await settleMySmashRewards({...ctx({}),session:{source:'liff',memberBinding:id,sub:'U'+peer.repeat(32)}});
   assert.equal(bonus(id),Math.floor(n/5)*3);
  }
  sql.exec("UPDATE app_smash_profiles SET owner_enabled=0 WHERE member_id IN ('M-C','M-D'); UPDATE app_smash_profiles SET consent='withdrawn' WHERE member_id='M-D'; UPDATE app_smash_profiles SET developer_stopped=1 WHERE member_id='M-E'; INSERT INTO app_smash_eligibility_events VALUES('M-C',3,'2026-12-27T10:00:00.000Z',0),('M-D',2,'2026-12-27T10:00:00.000Z',0),('M-E',2,'2026-12-27T10:00:00.000Z',0)");
  const excludedIds=['M-C','M-D','M-E'],excludedBalances=excludedIds.map(balance);
  assert.equal((await applyPracticeBonusMigration({...mig,memberIds:excludedIds})).credited,0);
  assert.equal(bad(),0);
  // An excluded but underpaid old-rule account cannot be masked by cutover.
  sql.exec('SAVEPOINT old_gap');
  try{sql.prepare("INSERT INTO app_smash_ticket_journal VALUES('SYN-OLD-GAP','M-D','practice_bonus_adjust','SMASH-PRACTICE-BONUS',-3,?)").run(at);await assert.rejects(finishPracticeBonusMigration(mig),/result_unknown/);}finally{sql.exec('ROLLBACK TO old_gap; RELEASE old_gap');}
  assert.equal((await finishPracticeBonusMigration(mig)).enabled,true);assert.equal((await finishPracticeBonusMigration(mig)).enabled,true);
  assert.deepEqual(excludedIds.map(balance),excludedBalances);assert.equal(bad(),0);
  const marker=sql.prepare("SELECT after_json FROM app_smash_admin_operations WHERE operation_id='SMASH-PRACTICE-BONUS-V3'").get();
  assert.deepEqual(JSON.parse(marker.after_json).detail.excludedResiduals,[['M-C',9,0,3],['M-D',24,3,9],['M-E',9,0,3]]);
  // A malformed, missing or duplicated proof is not an acceptable global
  // marker, even for an excluded member with the old correct balance.
  for(const snapshot of [null,[['M-C',9,0,3],['M-C',9,0,3],['M-D',24,3,9],['M-E',9,0,3]],[['M-C',9,0,2],['M-D',24,3,9],['M-E',9,0,3]]]){
   sql.exec('SAVEPOINT marker_tamper');
   try{sql.exec('DROP TRIGGER tr_smash_admin_operations_update');const malformed=JSON.parse(marker.after_json);malformed.detail.excludedResiduals=snapshot;sql.prepare("UPDATE app_smash_admin_operations SET after_json=? WHERE operation_id='SMASH-PRACTICE-BONUS-V3'").run(JSON.stringify(malformed));let result;try{result=bad();}catch{result=1;}assert.ok(result>0);}
   finally{sql.exec('ROLLBACK TO marker_tamper; RELEASE marker_tamper');}
   assert.equal(bad(),0);
  }
  // Mutation (including fake zero-net entries) must not match the immutable
  // snapshot. An eligible shortfall and any overcredit still fail closed.
  const corrupt=(member,kind,delta,source)=>sql.prepare("INSERT INTO app_smash_ticket_journal VALUES(?,?,?,?,?,?)").run('SYN-CORRUPT-'+kind,member,kind,source,delta,at);
  for(const tamper of [
   ()=>{corrupt('M-C','practice_adjust',3,'PR-SYN-1');sql.prepare("INSERT INTO app_smash_ticket_journal VALUES(?,?,?,?,?,?)").run('SYN-CORRUPT-SECOND','M-C','practice_adjust','PR-SYN-1',-3,at);},
   ()=>corrupt('M-A','practice_bonus_adjust',-3,'SMASH-PRACTICE-BONUS'),
   ()=>corrupt('M-E','practice_bonus_adjust',6,'SMASH-PRACTICE-BONUS')
  ]){sql.exec('SAVEPOINT tamper');try{tamper();assert.ok(bad()>0);}finally{sql.exec('ROLLBACK TO tamper; RELEASE tamper');}assert.equal(bad(),0);}
  // Re-enabling after cutover is legitimate: unchanged snapshot remains
  // verifiable until normal member settlement catches up with no duplicate.
  sql.exec("UPDATE app_smash_profiles SET owner_enabled=1 WHERE member_id='M-C'; INSERT INTO app_smash_eligibility_events VALUES('M-C',4,'2026-12-27T10:00:00.001Z',1)");
  assert.equal(bad(),0);assert.equal((await finishPracticeBonusMigration(mig)).enabled,true);
  assert.equal((await settleMySmashRewards({...ctx({}),session:cSession})).journalEntries,1);
  assert.equal(bonus('M-C'),3);assert.equal(bad(),0);assert.equal((await settleMySmashRewards({...ctx({}),session:cSession})).journalEntries,0);
  console.log('#1267 P2: genuine excluded residual snapshots, no grant on migration, live witness, re-enable settlement and tamper rejection PASS');
  assert.equal((await settleMySmashRewards({...ctx({}),session:bSession})).journalEntries,0);
  // Legitimate correction across a three-practice boundary must decrease
  // the bonus; subsequent genuine re-confirmation awards it once.
  sql.exec("UPDATE payments SET completed=0 WHERE practice_id='PR-SYN-3' AND participant_id='M-B'");
  assert.ok((await settleMySmashRewards({...ctx({}),session:bSession})).journalEntries>0);assert.equal(bonus('M-B'),0);
  sql.exec("UPDATE payments SET completed=1 WHERE practice_id='PR-SYN-3' AND participant_id='M-B'; UPDATE ledger_rows SET version=2 WHERE practice_id='PR-SYN-3'");
  sql.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('RECONF-3','ledger.change','M-A',?,'P-PR-SYN-3',?)").run(at,JSON.stringify({response:{action:'confirm',version:2}}));
  await db.batch(practiceRewardEventStatements(db,{practiceId:'PR-SYN-3',at,operationId:'RECONF-3',mode:'confirm'}));assert.equal(bonus('M-B'),3);
  assert.equal((await settleMySmashRewards({...ctx({}),session:bSession})).journalEntries,0);
  assert.equal(sql.prepare("SELECT "+practiceBonusEverySql("'M-C'")+" AS n").get().n,3);
  assert.equal(sql.prepare('SELECT version FROM app_smash_admin_control').get().version,1+sql.prepare("SELECT COUNT(*) n FROM app_smash_admin_operations").get().n);
  if(process.env.ZS_1267_RECOVERY_ROOT){
   const root=path.resolve(process.env.ZS_1267_RECOVERY_ROOT,'d1-staging/app-native');
   const recoveryWallet=await import(require('node:url').pathToFileURL(path.join(root,'my-smash-wallet.mjs')));
   const recoveryRewards=await import(require('node:url').pathToFileURL(path.join(root,'my-smash-rewards.mjs')));
   const recoveryAdmin=await import(require('node:url').pathToFileURL(path.join(root,'my-smash-admin.mjs')));
   const before=balance('M-A'),beforeRows=sql.prepare('SELECT COUNT(*) n FROM app_smash_ticket_journal').get().n;
   assert.equal((await recoveryRewards.settleMySmashRewards(ctx({}))).journalEntries,0);
   assert.equal((await recoveryWallet.readMySmashWallet(ctx({offset:0}))).balance,before);
   assert.equal((await recoveryWallet.readMySmashWallet(ctx({offset:0}))).bonusEvery,3);
   assert.equal((await recoveryAdmin.readMySmashAdminInventory(ctx({mode:'history',target:'M-B',offset:0}))).rows.find(x=>x.kind==='manual').reason,'架空一括');
   assert.equal(sql.prepare('SELECT COUNT(*) n FROM app_smash_ticket_journal').get().n,beforeRows);
   assert.equal(recoveryRewards.applyPracticeBonusMigration,undefined);
   const recoveryWitness=require(path.resolve(process.env.ZS_1267_RECOVERY_ROOT,'scripts/app-native-business-stage.cjs')).smashLiveWitnessSql;assert.equal(sql.prepare(recoveryWitness(true)).get().bad,0);
   console.log('#1267 V30 compatibility recovery isolated source: 3x rule persists, no negative clawback, legacy grant history readable, migration writer absent PASS');
  }
  console.log('#1267 B01-B05: exact old-vs-new boundaries, current gate, source proof, interrupted batches, no duplicate, durable 3x receipts and no clawback, final zero PASS; SQL statements='+statements);
 }finally{sql.close();}
};
if(require.main===module)module.exports().catch(e=>{console.error(e);process.exitCode=1;});
