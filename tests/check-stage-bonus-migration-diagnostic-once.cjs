'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const {guardedSql,classify,run,readScope,REPO,PARENT,TITLE,MAX_READ}=require('../scripts/stage-bonus-migration-diagnostic-once.cjs');
(async()=>{
 const d=new DatabaseSync(':memory:');d.exec('PRAGMA foreign_keys=ON');
 for(const file of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/app-native/schedule-confirm-guards-candidate.sql','d1-staging/app-native/my-smash-candidate.sql','d1-staging/app-native/developer-candidate.sql','d1-staging/app-native/my-smash-publication-candidate.sql','d1-staging/app-native/my-smash-store-candidate.sql','d1-staging/app-native/my-smash-image-candidate.sql','d1-staging/app-native/my-smash-managed-card-candidate.sql'])d.exec(fs.readFileSync(path.resolve(__dirname,'..',file),'utf8'));
 const now=new Date('2026-12-27T12:00:00.000Z'),at=now.toISOString(),sub='U'+'a'.repeat(32);
 d.exec("CREATE TABLE zs_app_business_stage_guard(marker,auth_only); INSERT INTO zs_app_business_stage_guard VALUES('ZS_APP_NATIVE_BUSINESS_STAGE_20261124',1); UPDATE app_smash_ticket_program SET state='active'; UPDATE app_smash_program_epoch SET activated_at='2026-12-01T00:00:00.000Z'; UPDATE app_smash_publication SET scope='all'; INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,status,version) VALUES('OPEN','2025-01-01','opening',0,'opening','confirmed',1); INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,opening_row_id,generation,operation_id,updated_at) VALUES('app','ready','M-A','OPEN',2,'OP-SYN-opening','2025-01-01T00:00:00Z')");
 const add=(id,ch,admin=0)=>{d.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,?,?,1,?)").run(id,'secret-name-'+id,'U'+(ch.length===1?ch.repeat(32):ch.padStart(32,'0')),admin);d.prepare("INSERT INTO app_smash_profiles VALUES(?,'accepted',1,0,'secret-card','S01',1)").run(id);d.prepare("INSERT INTO app_smash_eligibility_events VALUES(?,1,'2026-12-01T00:00:00.000Z',1)").run(id);};
 add('M-A','a',1);add('M-B','b');add('M-C','c');add('M-D','d');add('M-E','e');
 d.prepare("INSERT INTO app_developer_accounts VALUES('M-A',?,1,1)").run('a'.repeat(64));
 const db={prepare(s){const bind=(...v)=>({s,v,first:async()=>d.prepare(s).get(...v)||null});return {...bind(),bind};},async batch(ss){d.exec('BEGIN IMMEDIATE');try{const rows=ss.map(({s,v})=>{const st=d.prepare(s);return {success:true,results:st.columns().length?st.all(...v):(st.run(...v),[])};});d.exec('COMMIT');return rows;}catch(e){d.exec('ROLLBACK');throw e;}}};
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
 const sql=guardedSql(),snapshot=()=>d.prepare(sql).get(at),row=snapshot(),count=classify(row);
 assert.deepEqual(count,{ready:1,eligible:4,excluded:1,inactiveHistory:0,blocked:0,pending:2,zero:2,eligibleBlocked:0,excludedResidual:1,tickets:6,maxDelta:3});
 const preview=await previewPracticeBonusMigration({db,session:{source:'liff',memberBinding:'M-A',sub},now});
 assert.equal(preview.members.length,count.eligible);assert.equal(preview.members.filter(x=>x.state==='pending').length,count.pending);assert.equal(preview.members.filter(x=>x.state==='pending').reduce((a,x)=>a+x.delta,0),count.tickets);
 assert(!JSON.stringify(count).includes('M-')&&!JSON.stringify(count).includes('secret'));
 const tamper=(fn,check)=>{d.exec('SAVEPOINT t');try{fn();check();}finally{d.exec('ROLLBACK TO t; RELEASE t');}};
 // Missing/duplicate canonical source proof, unsettled source, invalid old
 // net and excluded corruption cannot be read as an executable candidate.
 tamper(()=>d.exec("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) SELECT 'DUP-1',operation,actor_member_id,timestamp_raw,target_id,result_json FROM operation_audit WHERE operation_id='CONF-PR-SYN-1'"),()=>{assert.ok(classify(snapshot()).eligibleBlocked>0);});
 tamper(()=>d.exec("UPDATE payments SET completed=0 WHERE participant_id='M-A' AND practice_id='PR-SYN-1'"),()=>{assert.equal(classify(snapshot()).eligibleBlocked,1);});
 tamper(()=>d.prepare("INSERT INTO app_smash_ticket_journal VALUES('CORRUPT','M-C','practice_adjust','PR-SYN-1',1,?)").run(at),()=>{assert.equal(classify(snapshot()).blocked,1);assert.equal(classify(snapshot()).excludedResidual,0);});
 tamper(()=>d.exec("CREATE TABLE zs_app_native_integration_guard(marker)"),()=>assert.throws(()=>classify(snapshot()),/SCOPE_OR_BOUNDS/));
 tamper(()=>d.exec("UPDATE app_smash_ticket_program SET state='retired'"),()=>assert.throws(()=>classify(snapshot()),/SCOPE_OR_BOUNDS/));
 tamper(()=>{for(let i=0;i<96;i++)add('SYN-'+i.toString().padStart(3,'0'),(i+100).toString(16).padStart(4,'0'));},()=>{const t=performance.now();assert.equal(classify(snapshot()).eligible,100);console.log('Fictional 100-member read-only diagnostic SQLite ms='+Math.round(performance.now()-t));add('SYN-OVER','0fff');assert.throws(()=>classify(snapshot()),/SCOPE_OR_BOUNDS/);});
 assert.throws(()=>classify({...row,private:'secret'}),/SCOPE_OR_BOUNDS/);assert.throws(()=>classify({...row,pending:99}),/COUNTS/);
 d.close();
 const sha='a'.repeat(40),id='00000000-0000-0000-0000-000000000001',env={GITHUB_REPOSITORY:REPO,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:sha,ZS_APP_STAGE_ACCOUNT_ID:'b'.repeat(32),ZS_APP_STAGE_DB_ID:id,ZS_APP_STAGE_D1_TOKEN:'d'.repeat(32),ZS_APP_STAGE_WORKER_TOKEN:'w'.repeat(32),ZS_APP_STAGE_ANALYTICS_TOKEN:'q'.repeat(32),ZS_APP_STAGE_READY:'true',ZS_APP_STAGE_ORIGIN:'https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev'};
 const event={repository:{full_name:REPO},ref:env.GITHUB_REF,before:PARENT,after:sha,head_commit:{message:TITLE}};
 for(const e of [{...env,GITHUB_RUN_ATTEMPT:'2'},{...env,GITHUB_EVENT_NAME:'workflow_dispatch'},{...env,ZS_APP_STAGE_ORIGIN:'https://wrong.example'},{...env,ZS_APP_STAGE_WORKER_TOKEN:env.ZS_APP_STAGE_D1_TOKEN}])assert.throws(()=>readScope(e,event));
 assert.throws(()=>readScope(env,{...event,before:'f'.repeat(40)}),/ONE_TIME_SCOPE/);assert.throws(()=>readScope(env,{...event,head_commit:{message:TITLE+' other'}}),/ONE_TIME_SCOPE/);
 const calls=[],logs=[],json=result=>({ok:true,redirected:false,json:async()=>({success:true,result})});
 let failQuery=false,failWrite=false,failRows=false,wrongBinding=false,gotQuota=false;
 const fetcher=async(url,opts)=>{
  calls.push(opts.method+':'+url.split('/').at(-1));
  if(url.endsWith('/settings'))return json({bindings:[{name:'APP_NATIVE_BFF_DB',type:'d1',id:wrongBinding?'wrong':id}]});
  if(url.endsWith('/query')){assert(gotQuota);assert.deepEqual(JSON.parse(opts.body),{sql,params:[at]});if(failQuery)throw Error('secret error');return json([{success:true,meta:{rows_read:failRows?MAX_READ+1:150,rows_written:failWrite?1:0},results:[row]}]);}
  return json({name:'zenryoku-smash-app-native-business-stage-d1',uuid:id});
 };
 const quota=async()=>{gotQuota=true;return {day:at.slice(0,10),withinReserve:true,rowsRead:10000,rowsWritten:0};},common={env,event,fetcher,checkMain:()=>{},quota,report:x=>logs.push(x),clock:()=>now};
 const result=await run(common);assert.equal(result.tickets,6);assert.equal(result.rowsWritten,0);assert.equal(calls.filter(x=>x.startsWith('POST')).length,1);assert.equal(logs.length,1);assert(!logs[0].includes('secret')&&!logs[0].includes('M-A'));
 for(const key of ['quota','binding','error','write','rows']){
  calls.length=0;logs.length=0;gotQuota=false;wrongBinding=key==='binding';failQuery=key==='error';failWrite=key==='write';failRows=key==='rows';
  await assert.rejects(run({...common,...(key==='quota'?{quota:async()=>({day:at.slice(0,10),withinReserve:true,rowsRead:3200000,rowsWritten:0})}:{})}),/ZS_STAGE_BONUS_DIAG_/);
  assert.equal(calls.filter(x=>x.startsWith('POST')).length,['quota','binding'].includes(key)?0:1);assert.equal(logs.length,0);
 }
 assert(guardedSql().length<32768&&!guardedSql().includes(';'));
 console.log('PASS #1267 fixed one aggregate SELECT, real source proof/preview parity, eligibility/exclusions, missing proof, invalid ledger, target/attempt/quota/response fail closed; no identities/writes/retry');
})().catch(e=>{console.error(e);process.exitCode=1;});
