'use strict';
// Local-only regression using the current participation.mjs SQL expressions.
// No credentials, network, D1, real names or persistent database.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
module.exports=function(){
 const source=fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/participation.mjs'),'utf8');
 const declaration=name=>{const line=source.split('\n').find(x=>x.startsWith('const '+name+'='));assert.ok(line,name);return line;};
 const {dates,viewDates,historyJoin}=new Function(['match','openLedger','ledgerValid','dates','viewDates','historyJoin'].map(declaration).join('\n')+';return {dates,viewDates,historyJoin};')();
 const db=new DatabaseSync(':memory:');
 try{
 db.exec("CREATE TABLE practices(practice_id TEXT PRIMARY KEY,practice_date TEXT,enabled INTEGER,start_time TEXT,confirm_operation_id TEXT); CREATE INDEX ix_practices_date ON practices(practice_date,practice_id); CREATE TABLE ledger_rows(row_id TEXT PRIMARY KEY,practice_id TEXT,kind TEXT,status TEXT,ledger_date TEXT,publish_operation_id TEXT); CREATE INDEX ix_ledger_practice ON ledger_rows(practice_id); CREATE TABLE match_delete_archive_chunks(practice_id TEXT,status TEXT); CREATE TABLE attendances(practice_id TEXT,participant_id TEXT,version INTEGER,PRIMARY KEY(practice_id,participant_id)); CREATE TABLE operation_audit(operation_id TEXT PRIMARY KEY,operation TEXT,actor_member_id TEXT,timestamp_raw TEXT,target_id TEXT,result_json TEXT);");
 const today='2026-12-02',date=offset=>new Date(Date.parse(today+'T00:00:00Z')+offset*86400000).toISOString().slice(0,10);
 const practice=db.prepare('INSERT INTO practices VALUES(?,?,?,?,?)'),ledger=db.prepare('INSERT INTO ledger_rows VALUES(?,?,?,?,?,?)'),attendance=db.prepare('INSERT INTO attendances VALUES(?,?,?)'),audit=db.prepare('INSERT INTO operation_audit VALUES(?,?,?,?,?,?)');
 const ids=[];
 db.exec('BEGIN');
 for(let i=0;i<338;i++){
  const p='PR-fixture'+String(i).padStart(6,'0'),d=date(i<312?-1092+Math.floor(i/2)*7+(i%2)*3:Math.floor((i-312)/2)*7+((i-312)%2)*3);
  ids.push(p);practice.run(p,d,i===15?0:1,'12:00','C-'+p);
  if(i!==310)ledger.run('P-'+p,p,'practice',i===5||i===309||i>312&&i!==325?'open':'confirmed',d,'C-'+p);
  for(let j=0;j<50;j++){
   const m='M-'+String(j).padStart(2,'0'),target=p+'|'+m;attendance.run(p,m,2);
   // Latest receipt by rowid, not by report clock; one missing-history user.
   if(i===337&&j===49)continue;
   audit.run('O-'+i+'-'+j+'-0','attendance.submit',m,d+'T12:00:00Z',target,'{"response":{"version":1}}');
   audit.run('O-'+i+'-'+j+'-1','participant.change','OTHER',d+'T11:00:00Z',target,'{"response":{"version":2}}');
  }
 }
 audit.run('noise','other.operation','M-00',today+'T15:00:00Z',ids[337]+'|M-00','{"response":{"version":999}}');
 db.exec('COMMIT');
 const sort=' ORDER BY p.practice_date,p.practice_id',all=db.prepare(dates+sort).all(),visible=db.prepare(viewDates+sort).all(today);
 assert.deepEqual(visible,all.filter(p=>p.finance_status!=='confirmed'||p.practice_date===today));
 assert.ok(visible.some(x=>x.practice_id===ids[5]));assert.ok(visible.some(x=>x.practice_id===ids[310]));assert.ok(visible.some(x=>x.practice_id===ids[312]));assert.ok(!visible.some(x=>x.practice_id===ids[325]));
 assert.ok(all.length>300&&visible.length<40);
 for(const [scope,args,n] of [['p.enabled=1 AND a.practice_id=?',[ids[337]],50],['a.participant_id=? AND p.enabled=1 AND p.practice_date>=?',['M-00',today],26]]){
  const join=historyJoin(scope),old=join.replace(' AND o.target_id IN (SELECT target_id FROM scoped)','');assert.notEqual(join,old);
  const sql=j=>'SELECT a.*,hist.first_report,hist.last_report,hist.result_json FROM attendances a JOIN practices p ON p.practice_id=a.practice_id '+j+' WHERE '+scope+' ORDER BY a.practice_id,a.participant_id';
  const before=db.prepare(sql(old)).all(...args,...args),after=db.prepare(sql(join)).all(...args,...args);assert.deepEqual(after,before);assert.equal(after.length,n);
  for(const x of after){if(x.practice_id===ids[337]&&x.participant_id==='M-49'){assert.equal(x.result_json,null);continue;}assert.equal(JSON.parse(x.result_json).response.version,2);assert.equal(x.first_report,x.last_report);assert.match(x.first_report,/T12:00:00Z$/);}
 }
 console.log('Release QA historical SQLite: 50 fictional users, 312 past/26 upcoming practices, 33k audit rows, exact old/new scoped history/rowid and eligible dates parity PASS');
 }finally{db.close();}
};
if(require.main===module)module.exports();
