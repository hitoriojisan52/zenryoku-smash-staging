'use strict';
// Offline synthetic D1-compatible SQLite, actual app functions.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite'),{performance}=require('node:perf_hooks');
const root=path.join(__dirname,'..');
async function run(){
 const {readLedger,changeLedger}=await import('../d1-staging/app-native/ledger.mjs');
 const {ledgerSnapshotSql}=await import('../d1-staging/app-native/participation-ledger.mjs');
 const lib=await import('../d1-staging/app-native/ledger-integrity.mjs');
 const sub='U'+'0'.repeat(32);
 function fixture(){
  const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
  for(const f of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/app-native/schedule-confirm-guards-candidate.sql'])sql.exec(fs.readFileSync(path.join(root,f),'utf8'));
  sql.prepare('INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,?,?,1,1)').run('MEM-0','架空',sub);
  const db={ledgerIntegrityV1:false,prepare(s){const bind=(...v)=>({s,v,first:async()=>sql.prepare(s).get(...v)||null,all:async()=>({success:true,results:sql.prepare(s).all(...v)})});return {...bind(),bind};},async batch(ss){sql.exec('SAVEPOINT bat');try{const out=ss.map(({s,v})=>{const st=sql.prepare(s);return {success:true,results:st.columns().length?st.all(...v):(st.run(...v),[])};});sql.exec('RELEASE bat');return out;}catch(e){sql.exec('ROLLBACK TO bat; RELEASE bat');throw e;}}};
  return {sql,db,ctx:{db,verifiedLineSubject:sub,now:new Date('2026-12-28T12:00:00Z'),auditHmacKey:'c'.repeat(64)}};
 }
 async function activate(sql,db){sql.exec(lib.ledgerIntegrityCandidateSql);db.ledgerIntegrityV1=true;const plan=await lib.prepareInitialLedgerCertification(db);await db.batch(plan.statements);}
 const {sql,db,ctx}=fixture();
 sql.exec("INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,status,version) VALUES('OPEN','2025-01-01','opening',0,'opening','confirmed',1); INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,opening_row_id,generation,operation_id,updated_at) VALUES('app','ready','MEM-0','OPEN',2,'OP-SYN-opening','2025-01-01T00:00:00Z')");
 const size=()=>Buffer.byteLength(sql.prepare(ledgerSnapshotSql).get().payload);
 const read=async()=>{try{return (await readLedger({...ctx,body:{month:'2026-12'}})).ok}catch(e){return e.detail??e.code}};
 const stmt=sql.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,item,payee,created_by_member_id) VALUES(?,'2025-12-01',?,1,0,?,'other','open',1,'','','MEM-0')");
 let n=0;while(true){const delta=Math.min(300,512000-size()-320);if(delta<0)break;stmt.run('O-'+String(n).padStart(10,'0'),'支'.repeat(Math.max(1,Math.floor(delta/3))),++n);if(size()>=511450)break;}
 const a={...ctx,body:{action:'add',rowId:'O-AZ1234567890',operationId:'OP-TEST-LEDGER-001',date:'2026-12-27',kind:'other',label:'備'.repeat(100),income:1,expense:0}};
 for(const target of [511999,512000,512001]){
  sql.exec('SAVEPOINT edge');
  let shrink=size()+615-target;
  for(let i=0;i<4;i++){const length=i===3?shrink:154;shrink-=length;const bytes=300-length;sql.prepare('UPDATE ledger_rows SET label=? WHERE row_id=?').run('収'.repeat(Math.floor(bytes/3))+'a'.repeat(bytes%3),'O-'+String(i).padStart(10,'0'));}
  assert.equal(await read(),true);await changeLedger(a);assert.equal(size(),target);
  assert.equal(await read(),target>512000?'LEDGER_STATE':true);
  const before=sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all();
  await activate(sql,db);assert.equal(await read(),true);
  assert.deepEqual(sql.prepare('SELECT * FROM ledger_rows ORDER BY row_id').all(),before);
  const result=(await readLedger({...ctx,body:{month:'2026-12'}})).data;assert.equal(result.closingBalance,n+1);assert.equal(result.rows.length,1);
  const added={...a.body,rowId:'O-POST-MIGRATION',operationId:'OP-Q29-POST-MIGR01',income:2};
  await changeLedger({...ctx,body:added});assert.equal((await readLedger({...ctx,body:{month:'2026-12'}})).data.closingBalance,n+3);
  sql.exec('ROLLBACK TO edge; RELEASE edge');db.ledgerIntegrityV1=false;
 }
 sql.close();
 const observations=[];
 for(const members of [50,100,150])for(const years of [1,3,5,10]){
  const {sql,db,ctx}=fixture();const start=2027-years;
  sql.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,status,version) VALUES('OPEN',?,'開始',10000,'opening','confirmed',1)").run(start+'-01-01');sql.exec("INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,opening_row_id,generation,operation_id,updated_at) VALUES('app','ready','MEM-0','OPEN',2,'OP-SYN-opening','2010-01-01T00:00:00Z')");
  const ins=sql.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version) VALUES(?,?,?,?,?,?,'other','confirmed',1)");let balance=10000,i=0;
  sql.exec('BEGIN');for(let year=start;year<=2026;year++)for(let w=0;w<104;w++){const day=new Date(Date.UTC(year,0,1+Math.floor(w*365/104))).toISOString().slice(0,10);for(const [inc,exp] of [[members*600,0],[0,3000],[0,1000]]){balance+=inc-exp;ins.run('O-'+String(++i).padStart(10,'0'),day,'架空収支'+'備'.repeat(100),inc,exp,balance);}}sql.exec('COMMIT');
  const target={...ctx,body:{month:'2026-12'}},full=Buffer.byteLength(sql.prepare(ledgerSnapshotSql).get().payload);
  const t0=performance.now();let old=null;try{old=(await readLedger(target)).data}catch(e){assert.equal(e.detail,'LEDGER_STATE');}const oldMs=performance.now()-t0;
  await activate(sql,db);
  const t1=performance.now();const next=(await readLedger(target)).data;const newMs=performance.now()-t1;
  if(old)assert.deepEqual(next,old);
  const expected=sql.prepare("SELECT row_id,balance_yen FROM ledger_rows WHERE ledger_date LIKE '2026-12-%' ORDER BY ledger_date,row_id").all();
  assert.deepEqual(next.rows.map(x=>[x.rowId,x.balance]),expected.map(x=>[x.row_id,x.balance_yen]));assert.equal(next.closingBalance,balance);
  assert.equal(next.availableMonths.length,years*12);
  observations.push({members,years,rows:i+1,fullBytes:full,monthBytes:Buffer.byteLength(JSON.stringify(next)),oldReadOk:!!old,oldMs:+oldMs.toFixed(3),newMs:+newMs.toFixed(3)});sql.close();
 }
 // Worst-case long unconfirmed suffix: the same real API must update every
 // affected balance in one atomic batch, with no history deletion.
 const extreme=fixture(),e=extreme.sql;
 e.exec("INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,status,version) VALUES('OPEN','2010-01-01','opening',0,'opening','confirmed',1); INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,opening_row_id,generation,operation_id,updated_at) VALUES('app','ready','MEM-0','OPEN',2,'OP-SYN-opening','2010-01-01T00:00:00Z')");
 const ins=e.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,balance_yen,kind,status,version) VALUES(?,?,?,1,?,'other','open',1)");
 e.exec('BEGIN');for(let i=1;i<=5000;i++)ins.run('O-'+String(i).padStart(10,'0'),new Date(Date.UTC(2010,0,i+1)).toISOString().slice(0,10),'架空'+'備'.repeat(100),i);e.exec('COMMIT');
 await activate(e,extreme.db);const t=performance.now();
 const early={operationId:'OP-Q29-EARLY-000001',action:'add',rowId:'O-Q29-EARLY-0001',date:'2010-01-02',kind:'other',label:'架空追加',income:100,expense:0};
 await changeLedger({...extreme.ctx,body:early});
 const elapsed=performance.now()-t;
 assert.equal(e.prepare('SELECT COUNT(*) AS n FROM ledger_rows').get().n,5002);
 assert.equal(e.prepare('SELECT balance_yen FROM ledger_rows ORDER BY '+lib.ledgerReverse+' LIMIT 1').get().balance_yen,5100);
 assert.deepEqual({...e.prepare('SELECT revision,certified_revision FROM app_native_ledger_integrity').get()},{revision:5000,certified_revision:5000});
 await changeLedger({...extreme.ctx,body:{operationId:'OP-Q29-EARLY-DEL01',action:'delete',rowId:early.rowId,expectedVersion:1}});
 assert.equal(e.prepare('SELECT COUNT(*) AS n FROM ledger_rows').get().n,5001);
 assert.equal(e.prepare('SELECT balance_yen FROM ledger_rows ORDER BY '+lib.ledgerReverse+' LIMIT 1').get().balance_yen,5000);
 e.close();console.log('Q29 5,001 rows, old open suffix single-batch add/delete PASS; add local ms='+elapsed.toFixed(3));
 console.log('Q29 actual boundary recovery 511999/512000/512001, 12 matrix scenarios PASS',JSON.stringify(observations));
}
module.exports=run;if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
