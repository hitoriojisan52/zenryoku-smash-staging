'use strict';
// Real native service functions + actual candidate schema, entirely fictional SQLite.
// No Cloudflare, LINE, Drive, real names or credentials.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
module.exports=async function(){
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
 try{
  for(const p of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/phase39/initialization-guards-candidate.sql','d1-staging/app-native/schedule-confirm-guards-candidate.sql','d1-staging/app-native/schedule-parking-migration-candidate.sql'])sql.exec(fs.readFileSync(path.resolve(__dirname,'..',p),'utf8'));
  const {nativeFee}=await import('../d1-staging/app-native/participation-ledger.mjs');
  const {readAttendanceMine,readParticipantView,submitAttendance}=await import('../d1-staging/app-native/participation.mjs');
  const {readScheduleParking,changeScheduleParking}=await import('../d1-staging/app-native/schedule-parking.mjs');
  const {readCollection,setPayment,lookupCollection}=await import('../d1-staging/app-native/collection.mjs');
  const {readLedger,changeLedger}=await import('../d1-staging/app-native/ledger.mjs');
  const people=Array.from({length:50},(_,i)=>({id:'M-QA-'+String(i).padStart(2,'0'),sub:'U'+(i+1).toString(16).padStart(32,'0'),name:'架空利用者'+i,role:i===1||i===2?'duty':'member'}));
  const insertMember=sql.prepare('INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,?,?,1,?)');
  insertMember.run(people[0].id,people[0].name,people[0].sub,1);
  const stamp='2027-01-01T00:00:00Z',audit=sql.prepare('INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)');
  sql.prepare("INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready',?,1,'QA-setup-admin',?)").run(people[0].id,stamp);
  audit.run('QA-setup-admin','setup.admin',people[0].id,stamp,'app','{}');
  sql.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES('OPENING-QA','2027-01-01','架空初期残高',0,0,1000,'opening','confirmed',1,?)").run(people[0].id);
  sql.prepare("UPDATE app_setup_state SET state='ready',opening_row_id='OPENING-QA',generation=2,operation_id='QA-setup-opening' WHERE singleton_key='app'").run();
  audit.run('QA-setup-opening','setup.opening',people[0].id,stamp,'OPENING-QA','{}');
  for(const p of people.slice(1))insertMember.run(p.id,p.name,p.sub,0);
  sql.exec("INSERT INTO duty_teams(team_id,team_name,active) VALUES('T-QA','架空当番',1)");
  for(const p of people.slice(1,3))sql.prepare("INSERT INTO team_memberships(team_id,member_id,active) VALUES('T-QA',?,1)").run(p.id);
  const practice=sql.prepare("INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,enabled,version) VALUES(?,?,'架空体育館','09:00','13:00',4,0,0)");
  const ledger=sql.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,kind,practice_id,status,version,income_yen,expense_yen,balance_yen,publish_operation_id) VALUES(?,?,'架空練習','practice',?,'open',1,0,0,?,?)");
  const enable=sql.prepare("UPDATE practices SET enabled=1,version=1,confirm_operation_id=? WHERE practice_id=?");
  const attend=sql.prepare("INSERT INTO attendances(practice_id,participant_id,display_name,category,attending,version,registered_by_member_id) VALUES(?,?,?,?,?,0,?)");
  const payment=sql.prepare("INSERT INTO payments(practice_id,participant_id,completed,version,updated_by_member_id,updated_at_raw) VALUES(?,?,1,1,?,?)");
  const date=i=>new Date(Date.parse('2027-01-01T00:00:00Z')+(Math.floor(i/2)*7+i%2*3)*86400000).toISOString().slice(0,10);
  const id=i=>'PR-QAHISTORY-'+String(i).padStart(4,'0');let balance=1000;
  sql.exec('BEGIN');
  for(let i=0;i<=312;i++){
   const p=id(i),d=date(i),op='QA-confirm-'+i,at=d+'T00:00:00Z';
   practice.run(p,d);ledger.run('P-'+p,d,p,balance,op);enable.run(op,p);
   audit.run(op,'schedule.confirm',people[0].id,at,p,JSON.stringify({expectedVersion:0,response:{version:1,practiceId:p,action:'confirm'}}));
   let income=0;
   for(let j=0;j<people.length;j++){const m=people[j],yes=i===312||((i+j)%5!==0);attend.run(p,m.id,m.name,m.role,yes?1:0,m.id);audit.run('QA-report-'+i+'-'+j,'attendance.submit',m.id,at,p+'|'+m.id,JSON.stringify({response:{version:0}}));if(i<312&&yes){payment.run(p,m.id,people[1].id,at);income+=nativeFee(m.role,4);}}
   if(i<312){balance+=income;sql.prepare("UPDATE ledger_rows SET income_yen=?,balance_yen=?,status='confirmed',confirmed_by=?,version=2 WHERE row_id=?").run(income,balance,people[0].name,'P-'+p);}
  }
  sql.exec('COMMIT');
  let tail=Promise.resolve(),loseReply=false;
  const db={prepare(q){const bind=(...v)=>({q,v,async first(){return sql.prepare(q).get(...v)||null;},async all(){return {success:true,results:sql.prepare(q).all(...v)};},async run(){return {success:true,meta:{changes:Number(sql.prepare(q).run(...v).changes)}};}});return {...bind(),bind};},batch(stmts){const run=tail.then(()=>{sql.exec('BEGIN IMMEDIATE');let result;try{result=stmts.map(({q,v})=>/^SELECT /i.test(q)?{success:true,results:sql.prepare(q).all(...v)}:{success:true,meta:{changes:Number(sql.prepare(q).run(...v).changes)}});sql.exec('COMMIT');}catch(e){sql.exec('ROLLBACK');throw e;}if(loseReply){loseReply=false;throw Error('fixture committed reply lost');}return result;});tail=run.catch(()=>{});return run;}};
  const today=date(312),target=id(312),rowId='P-'+target;
  const ctx=i=>({db,verifiedLineSubject:people[i].sub,now:new Date(today+'T03:00:00Z'),auditHmacKey:'b'.repeat(64)});
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM attendances').get().n,15650);
  const view=(await readParticipantView({...ctx(3),body:{practiceId:target}})).data;assert.equal(view.participants.length,50);assert.equal(view.practices.length,1);
  const mine=(await readAttendanceMine({...ctx(3),body:{}})).data;assert.equal(mine.answers.length,1);assert.equal(mine.answers[0].attendanceStatus,'attend');
  // #1221 real service integration: confirmation automatically removes the
  // member's displayed request, without destroying the administrator decision.
  const parkList=()=>readScheduleParking({...ctx(0),body:{practiceId:target}}).then(r=>r.data);
  const adminPark=body=>changeScheduleParking({...ctx(0),body:{practiceId:target,...body}}).then(r=>r.data);
  const ownPark=i=>readAttendanceMine({...ctx(i),body:{}}).then(r=>r.data.answers.find(a=>a.practiceId===target).parking);
  const viewPark=()=>readParticipantView({...ctx(3),body:{practiceId:target}}).then(r=>new Map(r.data.participants.map(p=>[p.name,p.parkingState])));
  const requestPark=(i,version,op)=>submitAttendance({...ctx(i),body:{operationId:op,practiceId:target,attending:true,attendanceStatus:'attend',category:'member',memo:'',expectedVersion:version,parkingWanted:true}});
  await adminPark({action:'configure',operationId:'QA-parking-configure',expectedRevision:1,enabled:true});
  await requestPark(6,0,'QA-parking-request-6');await requestPark(7,0,'QA-parking-request-7');
  assert.equal((await ownPark(6)).wanted,true);assert.equal((await ownPark(7)).displayStatus,'pending');
  assert.equal((await viewPark()).get(people[6].name),'pending');
  let snap=await parkList();
  const confirm={action:'confirm',operationId:'QA-parking-confirm',expectedRevision:snap.practices[0].revision,eligibleToken:snap.eligibleToken,selectedIds:[people[6].id]};
  await adminPark(confirm);await adminPark(confirm);
  assert.deepEqual(await ownPark(7),{open:false,wanted:false,state:null,displayStatus:null});
  assert.deepEqual(await ownPark(6),{open:false,wanted:true,state:'allowed',displayStatus:'allowed'});
  assert.equal((await viewPark()).get(people[7].name),undefined);assert.equal((await viewPark()).get(people[6].name),'allowed');
  snap=await parkList();assert.deepEqual(snap.requests.map(r=>[r.participantId,r.decision]).sort(),[[people[6].id,'allowed'],[people[7].id,'denied']]);
  await adminPark({action:'set-open',operationId:'QA-parking-reopen',expectedRevision:snap.practices[0].revision,open:true});
  assert.equal((await ownPark(7)).wanted,false);assert.equal((await viewPark()).get(people[6].name),'pending');
  assert.deepEqual((await parkList()).requests.map(r=>r.participantId),[people[6].id]);
  await requestPark(7,1,'QA-parking-rerequest-7');
  assert.deepEqual(await ownPark(7),{open:true,wanted:true,state:'pending',displayStatus:'pending'});
  assert.equal((await viewPark()).get(people[7].name),'pending');
  assert.equal((await parkList()).requests.length,2);
  const parkProof=id=>JSON.parse(sql.prepare('SELECT result_json FROM operation_audit WHERE operation_id=?').get(id).result_json).parkingWitness;
  const rerequest=parkProof('QA-parking-rerequest-7');
  assert.equal(rerequest.kind,'participant.v1');
  assert.deepEqual(rerequest.from.slice(1),['denied',true]);assert.deepEqual(rerequest.to.slice(1),['pending',true]);
  assert.equal(rerequest.to[0],rerequest.from[0]+1);assert.ok(!JSON.stringify(rerequest).includes(people[7].id));
  const decision=async(operationId,expectedVersion,attendanceStatus,parkingWanted)=>submitAttendance({...ctx(7),body:{operationId,practiceId:target,attending:attendanceStatus==='attend',attendanceStatus,category:'member',memo:'',expectedVersion,...(parkingWanted===undefined?{}:{parkingWanted})}});
  await decision('QA-parking-cancel-7',2,'attend',false);
  assert.deepEqual(parkProof('QA-parking-cancel-7').from.slice(1),['pending',true]);
  assert.deepEqual(parkProof('QA-parking-cancel-7').to.slice(1),[null,true]);
  await decision('QA-parking-request-again-7',3,'attend',true);
  await decision('QA-parking-absent-7',4,'absent');
  assert.deepEqual(parkProof('QA-parking-absent-7').from.slice(1),['pending',true]);
  assert.deepEqual(parkProof('QA-parking-absent-7').to.slice(1),[null,false]);
  await decision('QA-parking-return-7',5,'attend',true);
  console.log('#1221 parking confirmation, member checkbox, public roster, reopening, explicit re-request, signed cancellation/absence PASS');
  const overview=async i=>(await readCollection({...ctx(i),ledgerEnabled:true,body:{practiceId:target}})).data;
  const before=await overview(1);assert.equal(before.participants.length,50);assert.equal(before.ledger.balance,balance);assert.equal(before.collectionAccess.canCollect,true);
  await assert.rejects(()=>overview(3),e=>e.code==='forbidden');
  const pay=(operationId,participantId)=>({operationId,practiceId:target,participantId,completed:true,expectedVersion:0});
  const a=pay('QA-payment-race-a',people[3].id),b=pay('QA-payment-race-b',people[3].id);
  const race=await Promise.allSettled([setPayment({...ctx(1),body:a}),setPayment({...ctx(2),body:b})]);
  assert.equal(race.filter(x=>x.status==='fulfilled').length,1);const winner=race[0].status==='fulfilled'?0:1,win=winner===0?a:b,winCtx=ctx(winner+1);
  assert.ok(['conflict','result_unknown'].includes(race[1-winner].reason.code));assert.equal((await overview(2)).completedCount,1);
  assert.deepEqual((await setPayment({...winCtx,body:win})).data,race[winner].value.data);
  const lost=pay('QA-payment-lost-reply',people[4].id);loseReply=true;await assert.rejects(()=>setPayment({...ctx(2),body:lost}),e=>e.code==='result_unknown');
  const receipt=(await lookupCollection({...ctx(2),body:{operationId:lost.operationId,mode:'payment',targetId:target+'|'+people[4].id}})).data;assert.equal(receipt.status,'committed');
  assert.equal((await lookupCollection({...ctx(1),body:{operationId:lost.operationId,mode:'payment',targetId:target+'|'+people[4].id}})).data.status,'unknown');
  const after=await overview(1),fee=nativeFee('member',4);assert.equal(after.completedCount,2);assert.equal(after.ledger.income,fee*2);assert.equal(after.ledger.balance,balance+fee*2);
  await assert.rejects(()=>submitAttendance({...ctx(3),body:{operationId:'QA-paid-category-change',practiceId:target,attending:true,category:'student',memo:'架空',expectedVersion:0}}),e=>e.code==='conflict');
  const confirmed=(await changeLedger({...ctx(1),body:{operationId:'QA-ledger-confirm',action:'confirm',rowId,expectedVersion:after.ledger.version}})).data;
  assert.equal((await overview(2)).collectionAccess.canCollect,false);
  await assert.rejects(()=>setPayment({...ctx(2),body:pay('QA-payment-after-confirm',people[5].id)}),e=>e.code==='conflict');
  await assert.rejects(()=>changeLedger({...ctx(1),body:{operationId:'QA-duty-unlock-denied',action:'unlock',rowId,expectedVersion:confirmed.version}}),e=>e.code==='forbidden');
  const final=(await readLedger({...ctx(0),body:{month:today.slice(0,7)}})).data;assert.equal(final.closingBalance,balance+fee*2);assert.equal(final.rows.find(x=>x.rowId===rowId).status,'confirmed');
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM ledger_rows WHERE kind='practice' AND status='confirmed'").get().n,313);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM operation_audit WHERE operation='payment'").get().n,2);
  console.log('Release QA integrated SQLite: 50 members, 312 historical + current practice, 15650 attendance rows, two duty concurrency/one commit, lost reply/owner lookup/replay, paid category protection, confirm/role and closing balance PASS');
 }finally{sql.close();}
};
if(require.main===module)module.exports().catch(e=>{console.error(e);process.exitCode=1;});
