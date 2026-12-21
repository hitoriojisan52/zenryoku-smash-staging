'use strict';
// #1172: owner-approved, staging-only archival discard of exactly the two
// previously backed-up inconsistent schedules. No user impersonation.
const fs=require('node:fs'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const REPO='hitoriojisan52/zenryoku-smash-staging',OWNER=357278270,PARENT='f21e2b52ad2faf5ae3bee5c5388968476728267b';
const NAME='zenryoku-smash-app-native-business-stage',DBNAME=NAME+'-d1',ORIGIN='https://'+NAME+'.hitori-ojisan-52.workers.dev';
const MARK="(SELECT COUNT(*) FROM zs_app_business_stage_guard WHERE marker='ZS_APP_NATIVE_BUSINESS_STAGE_20261124' AND auth_only=1)=1 AND (SELECT COUNT(*) FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2)=1 AND NOT EXISTS(SELECT 1 FROM pragma_table_list('zs_app_native_integration_guard') WHERE schema='main')";
const TARGET_HASH='dbbb1d91d1150fff18b002d41598fd34a8c423689e0d0cda90a5d59d6dfb0572',SCHEMA_HASH='acd683c66ea3a689e97b8dde4bd2340e060645b9d905bcd4db3786252673a4f1';
const APPROVAL='discard-two-backed-up-schedules-1172',BACKUP_RUN=50754504722;
const PC='practice_id practice_date place start_time end_time hours enabled remark version confirm_operation_id participation_locked parking_enabled parking_open parking_confirmed parking_revision'.split(' ');
const LC='row_id ledger_date label expense_yen balance_yen confirmed_by kind practice_id status version adjustment_yen item payee receipt_file_id created_by_member_id publish_operation_id income_yen'.split(' ');
const AC='rid operation_id operation actor_member_id timestamp_raw target_id result_json'.split(' ');
const DEP=['attendances','cash_audits','guest_links','match_delete_archive_chunks','match_operation_audit','match_revision_chunks','match_sessions','participant_action_archive','payments','practice_delete_archive_chunks','practice_parking_requests','visitor_decision_archive','visitor_requests'];
const fail=c=>{throw Error('ZS_STAGE_DISCARD_'+c);},hash=v=>crypto.createHash('sha256').update(v).digest('hex'),json=JSON.stringify;
const obj=cols=>'json_object('+cols.map(c=>"'"+c+"',"+c).join(',')+')';
const arr=(table,cols,order)=>"(SELECT COALESCE(json_group_array(json(j)),'[]') FROM (SELECT "+obj(cols)+" AS j FROM "+table+" ORDER BY "+order+"))";
const schemaSql="SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV' ORDER BY type,name";
const snapshotSql="SELECT "+arr('practices',PC,'practice_id')+" AS practices,"+arr('ledger_rows',LC,'row_id')+" AS ledger,"+arr('(SELECT CAST(rowid AS TEXT) AS rid,* FROM operation_audit ORDER BY rowid)',AC,'CAST(rid AS INTEGER)')+" AS audit WHERE "+MARK;
const safeName=s=>typeof s==='string'&&/^[A-Za-z_][A-Za-z0-9_]*$/.test(s);
function snapshot(row){
 if(!row||!['practices','ledger','audit'].every(k=>typeof row[k]==='string'&&row[k].length<=600000))fail('SNAPSHOT_BOUND');
 const v={};for(const k of ['practices','ledger','audit']){try{v[k]=JSON.parse(row[k]);}catch{fail('SNAPSHOT_FORMAT');}if(!Array.isArray(v[k])||v[k].length>2000)fail('SNAPSHOT_BOUND');}
 return v;
}
function targets(s,expected=TARGET_HASH){
 const a=s.practices.filter(p=>(p.parking_enabled!==0||p.parking_open!==0||p.parking_confirmed!==0||p.parking_revision!==0)&&s.audit.some(x=>x.target_id===p.practice_id&&x.operation==='schedule.edit'&&!Object.hasOwn(JSON.parse(x.result_json),'editWitness')));
 if(a.length!==2)fail('TARGET_COUNT');
 const v=a.map(p=>{const id=p.practice_id,ledger=s.ledger.filter(l=>l.practice_id===id||l.row_id==='P-'+id),audit=s.audit.filter(x=>x.target_id===id);
 if(!/^PR-[A-Za-z0-9_-]{8,96}$/.test(id)||p.parking_confirmed!==0||p.participation_locked!==0||!Number.isSafeInteger(p.version)||p.version<2||audit.some(x=>!['schedule.add','schedule.edit','schedule.confirm'].includes(x.operation))||
 audit.map(x=>x.operation).join(',')!==(p.enabled?'schedule.add,schedule.edit,schedule.confirm':'schedule.add,schedule.edit')||
 ledger.length!==p.enabled||ledger.some(l=>l.row_id!=='P-'+id||l.practice_id!==id||l.kind!=='practice'||l.status!=='open'||l.income_yen!==0||l.expense_yen!==0||l.adjustment_yen!==0||l.receipt_file_id!==''||l.confirmed_by!==''||l.publish_operation_id!==p.confirm_operation_id||l.ledger_date!==p.practice_date)||
 s.audit.some(x=>x.target_id!==id&&(x.target_id==='P-'+id||x.result_json.includes(id))))fail('TARGET_SHAPE');
 return {p,ledger,audit};});
 if(v.filter(x=>x.p.practice_date==='2026-12-21'&&x.p.enabled===0).length!==1||v.filter(x=>x.p.enabled===1).length!==1)fail('TARGET_SHAPE');
 if(expected&&hash(json(v))!==expected)fail('TARGET_CHANGED');
 return v;
}
const guard=(condition,params=[])=>({sql:"SELECT CASE WHEN ("+condition+") THEN 1 ELSE json_extract('ZS_STAGE_DISCARD_GUARD_FAILED','$.ok') END AS authorized",params});
const write=(sql,params)=>({sql,params});
const checkDeps=(id)=>guard(DEP.map(t=>'NOT EXISTS(SELECT 1 FROM "'+t+'" WHERE practice_id=?)').concat(["NOT EXISTS(SELECT 1 FROM app_smash_ticket_journal WHERE instr(source_id,?)>0)"]).join(' AND '),Array(DEP.length+1).fill(id));
function plan(row,s,items,at,key){
 if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(at)||!(/^[a-f0-9]{64}$/.test(key)))fail('PLAN_SCOPE');
 const exact=guard("EXISTS(SELECT 1 FROM ("+snapshotSql+") s WHERE s.practices=? AND s.ledger=? AND s.audit=?)",[row.practices,row.ledger,row.audit]);
 const batch=[exact,...items.map(x=>checkDeps(x.p.practice_id))],events=[];
 for(const x of items){
 const id=x.p.practice_id,op='STAGE-1172-DISCARD-'+hash(id).slice(0,32);
 const archive=json({kind:'stage.recovery.schedule.discard.v1',backupRun:BACKUP_RUN,practice:x.p,ledger:x.ledger,originalAudit:x.audit});
 const archiveSha256=hash(archive);
 const receipt=json({kind:'stage.recovery.schedule.discard.v1',backupRun:BACKUP_RUN,archiveSha256,expectedVersion:x.p.version,
 requestHash:crypto.createHmac('sha256',key).update(json(['stage.recovery.schedule.discard.v1',id,x.p.version,archiveSha256,BACKUP_RUN])).digest('hex'),
 response:{practiceId:id,action:'stage-discard',archived:true,removedLedgerRows:x.ledger.length}});
 batch.push(guard("NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?)",[op]));
 batch.push(write("INSERT INTO practice_delete_archive_chunks(operation_id,practice_id,archived_at_raw,archived_by_member_id,chunk_index,chunk_count,snapshot_chunk,status) VALUES(?,?,?,NULL,1,1,?,'completed')",[op,id,at,archive]));
 if(x.ledger.length)batch.push(write("DELETE FROM ledger_rows WHERE row_id=? AND practice_id=? AND status='open' AND income_yen=0 AND expense_yen=0 AND adjustment_yen=0 AND receipt_file_id='' AND kind='practice'",[x.ledger[0].row_id,id]));
 batch.push(write("DELETE FROM practices WHERE practice_id=? AND version=?",[id,x.p.version]));
 batch.push(write("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'stage.recovery.schedule.discard.v1',NULL,?,?,?)",[op,at,id,receipt]));
 batch.push(guard("NOT EXISTS(SELECT 1 FROM practices WHERE practice_id=?) AND NOT EXISTS(SELECT 1 FROM ledger_rows WHERE practice_id=? OR row_id=?) AND EXISTS(SELECT 1 FROM practice_delete_archive_chunks WHERE operation_id=? AND practice_id=? AND snapshot_chunk=?)",[id,id,'P-'+id,op,id,archive]));
 events.push({op,id,receipt,archive,at});
 }
 // The final guard is inside the same D1 atomic batch, before COMMIT.
 const ids=new Set(items.map(x=>x.p.practice_id)),last=BigInt(s.audit.at(-1).rid);
 const expectedAudit=s.audit.concat(events.map((e,i)=>({rid:String(last+BigInt(i+1)),operation_id:e.op,operation:'stage.recovery.schedule.discard.v1',actor_member_id:null,timestamp_raw:e.at,target_id:e.id,result_json:e.receipt})));
 batch.push(guard("EXISTS(SELECT 1 FROM ("+snapshotSql+") s WHERE s.practices=? AND s.ledger=? AND s.audit=?)",[json(s.practices.filter(x=>!ids.has(x.practice_id))),json(s.ledger.filter(x=>!ids.has(x.practice_id))),json(expectedAudit)]));
 return {batch,events};
}
function post(before,after,items,events){
 const ids=new Set(items.map(x=>x.p.practice_id));
 if(json(after.practices)!==json(before.practices.filter(x=>!ids.has(x.practice_id)))||json(after.ledger)!==json(before.ledger.filter(x=>!ids.has(x.practice_id))))fail('POST_BUSINESS_NO_RETRY');
 if(after.audit.length!==before.audit.length+events.length||json(after.audit.slice(0,before.audit.length))!==json(before.audit))fail('POST_AUDIT_NO_RETRY');
 for(let i=0;i<events.length;i++){const a=after.audit[before.audit.length+i],e=events[i];if(a.operation_id!==e.op||a.operation!=='stage.recovery.schedule.discard.v1'||a.actor_member_id!==null||a.target_id!==e.id||a.timestamp_raw!==e.at||a.result_json!==e.receipt)fail('POST_AUDIT_NO_RETRY');}
}
function authorize(env,event){
 if(env.GITHUB_REPOSITORY!==REPO||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_ACTOR_ID!==String(OWNER)||event?.sender?.id!==OWNER||event?.repository?.full_name!==REPO||!['main','refs/heads/main'].includes(event?.ref)||!(/^[a-f0-9]{40}$/.test(env.GITHUB_SHA||''))||event?.inputs?.expected_main_sha!==env.GITHUB_SHA||event?.inputs?.approval!==APPROVAL)fail('OWNER_SCOPE');
 const {ZS_APP_STAGE_ORIGIN:origin,ZS_APP_STAGE_ACCOUNT_ID:account,ZS_APP_STAGE_DB_ID:id,ZS_APP_STAGE_D1_TOKEN:d1Token,ZS_APP_STAGE_WORKER_TOKEN:workerToken,ZS_APP_STAGE_ANALYTICS_TOKEN:analytics,ZS_APP_STAGE_KEY_SEED:seed}=env;
 if(env.ZS_APP_STAGE_READY!=='true'||origin!==ORIGIN||!(/^[a-f0-9]{32}$/i.test(account||''))||!(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id||''))||[d1Token,workerToken,analytics].some(t=>typeof t!=='string'||!/^\S{20,500}$/.test(t))||typeof seed!=='string'||seed.length<43||new Set([d1Token,workerToken,analytics,seed]).size!==4)fail('TARGET');
 return {origin,account,id,d1Token,workerToken,analytics,seed};
}
function assertMain(expected){
 const git=(...args)=>execFileSync('git',args,{encoding:'utf8',timeout:15000,maxBuffer:65536}).trim();
 if(git('rev-parse','HEAD')!==expected||git('ls-remote','origin','refs/heads/main')!==expected+'\trefs/heads/main'||git('rev-parse','HEAD^')!==PARENT)fail('MAIN_MOVED');
}
async function run(env,event,fetcher=fetch,checkMain=assertMain,log=console.log){
 const c=authorize(env,event),root='https://api.cloudflare.com/client/v4/accounts/'+c.account,path='/d1/database/'+c.id;
 const req=async(route,token,sql,params=[])=>{let res,d;try{res=await fetcher(root+route,{method:sql?'POST':'GET',headers:{authorization:'Bearer '+token,accept:'application/json',...(sql?{'content-type':'application/json'}:{})},redirect:'manual',signal:AbortSignal.timeout(20000),...(sql?{body:json({sql,params})}:{})});d=await res.json();}catch{fail('READ_UNKNOWN');}if(!res.ok||res.redirected||d?.success!==true)fail('READ_UNKNOWN');return d.result;};
 const read=async(sql,params=[])=>{const a=await req(path+'/query',c.d1Token,sql,params);if(a?.length!==1||a[0]?.success!==true||!Array.isArray(a[0].results))fail('READ_INVALID');return a[0].results;};
 checkMain(env.GITHUB_SHA);
 const db=await req(path,c.d1Token);if(db?.name!==DBNAME||db.uuid!==c.id)fail('DB_IDENTITY');
 const settings=async()=>{const s=await req('/workers/scripts/'+NAME+'/settings',c.workerToken);const b=s?.bindings?.filter(x=>x.name==='APP_NATIVE_BFF_DB');if(b?.length!==1||b[0].type!=='d1'||b[0].id!==c.id||s.bindings.some(x=>x.name==='APP_NATIVE_DB'))fail('BINDING');};await settings();
 const {requireOrdinaryQuota}=require('./d1-quota-preflight.cjs');
 const quota=async()=>{const q=await requireOrdinaryQuota({account:c.account,token:c.analytics,fetcher},log);if(q.rowsRead+600000>=3500000||q.rowsWritten+1100>=70000)fail('RESERVE');};await quota();
 const schema=await read(schemaSql);if(hash(json(schema.map(x=>[x.type,x.name,x.tbl_name,x.sql])))!==SCHEMA_HASH)fail('SCHEMA_CHANGED');
 const tables=schema.filter(x=>x.type==='table').map(x=>x.name);if(tables.length>100||tables.some(x=>!safeName(x)))fail('TABLE_SCOPE');
 const countSql='SELECT '+tables.map((t,i)=>'(SELECT COUNT(*) FROM "'+t+'") AS c'+i).join(',');
 const counts=(await read(countSql))[0];if(!counts||Object.values(counts).some(x=>!Number.isSafeInteger(x)||x>5000)||Object.values(counts).reduce((a,b)=>a+b,0)>50000)fail('COUNT_BOUND');
 const row=(await read(snapshotSql))[0],s=snapshot(row),items=targets(s);
 for(const x of items){const g=checkDeps(x.p.practice_id);const n=await read(g.sql,g.params);if(n?.[0]?.authorized!==1)fail('DEPENDENCY');}
 const key=crypto.createHmac('sha256',c.seed).update('zs-app-stage-audit-v1').digest('hex');
 // Prove all remaining parking histories BEFORE the destructive dispatch, using the actual existing gate and seed.
 const witness=require('./stage-parking-history-witness.cjs'),wRows=await read(witness.rehearsalSql);
 if(wRows.length!==1)fail('WITNESS_SCOPE');
 const w=wRows[0],states=JSON.parse(w.states),ids=new Set(items.map(x=>x.p.practice_id)),remain=states.filter(x=>!ids.has(x.id));
 if(states.length!==w.modified||states.length-remain.length!==2)fail('WITNESS_SCOPE');
 witness.verifyRehearsalSnapshot([{...w,modified:remain.length,states:json(remain)}],key,c.seed);
 const point=await req(path+'/time_travel/bookmark',c.d1Token);if(typeof point?.bookmark!=='string'||!/^[-A-Za-z0-9_]{10,200}$/.test(point.bookmark))fail('RECOVERY_POINT');
 log('ZS_STAGE_DISCARD_BOOKMARK_DIGEST '+hash(point.bookmark));
 const at=new Date().toISOString(),p=plan(row,s,items,at,key);await quota();checkMain(env.GITHUB_SHA);
 log('ZS_STAGE_DISCARD_DISPATCH_ONCE');
 try{await require('./receipt-management-deployment.cjs').executeActivation(c,p.batch,fetcher);}catch{fail('RESULT_UNKNOWN_NO_RETRY');}
 const r=(await read(snapshotSql))[0];post(s,snapshot(r),items,p.events);
 const after=(await read(countSql))[0],delta={practices:-2,ledger_rows:-1,operation_audit:2,practice_delete_archive_chunks:2};
 if(tables.some((t,i)=>after['c'+i]!==counts['c'+i]+(delta[t]||0)))fail('POST_COUNTS_NO_RETRY');
 witness.verifyRehearsalSnapshot(await read(witness.rehearsalSql),key,c.seed);
 await settings();log('ZS_STAGE_DISCARD_SUCCESS: two archived schedules, one zero open ledger row, all previous audit rows and other business rows preserved; parking witness PASS');
}
if(require.main===module)run(process.env,JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'))).catch(e=>{console.error(/^ZS_STAGE_DISCARD_[A-Z_]+$/.test(e?.message||'')?e.message:'ZS_STAGE_DISCARD_STOP_NO_RETRY');process.exitCode=1;});
module.exports={snapshotSql,schemaSql,snapshot,targets,plan,post,authorize,checkDeps,hash,TARGET_HASH,SCHEMA_HASH,APPROVAL};
