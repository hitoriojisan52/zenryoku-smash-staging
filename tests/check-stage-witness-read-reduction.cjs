'use strict';
const assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
const edits=[
  [
    "NOT EXISTS(SELECT 1 FROM operation_audit o WHERE o.operation='attendance.submit' AND o.actor_member_id=a.participant_id AND o.target_id=a.practice_id||'|'||a.participant_id)",
    "NOT COALESCE((a.participant_id,a.practice_id||'|'||a.participant_id) IN(SELECT actor_member_id,target_id FROM operation_audit WHERE operation='attendance.submit' AND actor_member_id IS NOT NULL AND target_id IS NOT NULL),0)"
  ],
  [
    "(SELECT COUNT(*) FROM visitor_requests z WHERE z.participant_id=v.participant_id)<>1",
    "v.participant_id IN(SELECT participant_id FROM visitor_requests GROUP BY participant_id HAVING COUNT(*)<>1)"
  ],
  [
    "NOT EXISTS(SELECT 1 FROM operation_audit a WHERE a.operation='member.apply' AND a.target_id=r.request_id AND a.actor_member_id IS NULL)",
    "r.request_id NOT IN(SELECT target_id FROM operation_audit WHERE operation='member.apply' AND actor_member_id IS NULL AND target_id IS NOT NULL)"
  ]
];

function previous(sql){
 let out=sql;
 for(const [a,b] of edits){
  if(out.includes(b)){assert.equal(out.split(b).length,2,'exact witness predicate');out=out.replace(b,a);}
 }
 // Reverse the combined two-count audit scan to the previous independent counts.
 return out.replace(/\(SELECT COUNT\(\*\) FILTER\(WHERE (operation NOT IN .*?)\)\+COUNT\(\*\) FILTER\(WHERE (\(operation='member\.apply'.*?)\) FROM operation_audit\)/s,(_m,u,v)=>'(SELECT COUNT(*) FROM operation_audit WHERE '+u+')+(SELECT COUNT(*) FROM operation_audit WHERE '+v+')');
}
function compareWitness(db,sql){
 const current=db.prepare(sql).all();
 assert.deepEqual(current,db.prepare(previous(sql)).all(),'complete witness result unchanged');
 return current;
}
function run(d){
 const tables=d.expectedSchema(true,true,true).tables.filter(n=>n!=='zs_app_business_stage_guard'&&!n.startsWith('app_auth_')&&!n.startsWith('app_liff_'));
 const full=d.setupWitnessSql(tables,true,true,true,true,true,true,true,true,true,true,true,true);
 for(const [a,b] of edits){assert.ok(full.includes(b));assert.ok(!full.includes(a));}
 assert.ok(Buffer.byteLength(full)<32768,'D1 32 KiB cap retained');
 console.log('ZS_STAGE_WITNESS_SQL_BYTES old='+Buffer.byteLength(previous(full))+' new='+Buffer.byteLength(full));
 const db=new DatabaseSync(':memory:');
 // Exact relevant affinities and nullability from 0002_business_skeleton.sql.
 db.exec("CREATE TABLE operation_audit(operation_id TEXT PRIMARY KEY NOT NULL, operation TEXT NOT NULL,actor_member_id TEXT,timestamp_raw TEXT NOT NULL,target_id TEXT,result_json TEXT NOT NULL);CREATE TABLE attendances(practice_id TEXT NOT NULL,participant_id TEXT NOT NULL,PRIMARY KEY(practice_id,participant_id));CREATE TABLE visitor_requests(request_id TEXT PRIMARY KEY NOT NULL,participant_id TEXT NOT NULL);CREATE TABLE registration_requests(request_id TEXT PRIMARY KEY NOT NULL);");
 const a=db.prepare('INSERT INTO attendances VALUES(?,?)'),v=db.prepare('INSERT INTO visitor_requests VALUES(?,?)'),r=db.prepare('INSERT INTO registration_requests VALUES(?)'),o=db.prepare('INSERT INTO operation_audit VALUES(?,?,?,?,?,?)');
 db.exec('BEGIN');
 for(let i=0;i<400;i++){
  const p='P-'+Math.floor(i/40),m='M-'+i%40;
  a.run(p,m);v.run('V-'+i,'VP-'+i%380);r.run('R-'+i);
  if(i%7)o.run('A-'+i,'attendance.submit',m,'t',p+'|'+m,'{}');
  if(i%9)o.run('R-'+i,'member.apply',null,'t','R-'+i,'{}');
 }
 for(let i=0;i<1000;i++)o.run('X-'+i,'payment',null,'t',null,'{}');
 for(const [i,actor,target] of [[0,null,null],[1,'M-0',null],[2,null,'P-0|M-0'],[3,'M-0','P-1|M-0'],[4,'M-1','P-0|M-1']])o.run('N-'+i,'attendance.submit',actor,'t',target,'{}');
 o.run('RN','member.apply',null,'t',null,'{}');
 o.run('RW','member.apply','WRONG','t','R-0','{}');
 o.run('RD','member.apply',null,'t','R-1','{}');
 a.run('練習','M-日');o.run('AJ','attendance.submit','M-日','t','練習|M-日','{}');
 a.run('P-null','M-null');o.run('AX','attendance.submit','WRONG','t','P-null|M-null','{}');
 v.run('V-unique','VP-unique');r.run('R-null');
 db.exec('COMMIT');
 const specs=[['attendances a','a.practice_id,a.participant_id'],['visitor_requests v','v.request_id'],['registration_requests r','r.request_id']];
 for(let i=0;i<specs.length;i++){
  const [table,cols]=specs[i],[before,after]=edits[i],query=p=>'SELECT '+cols+' FROM '+table+' WHERE '+p+' ORDER BY '+cols;
  assert.deepEqual(db.prepare(query(after)).all(),db.prepare(query(before)).all(),'row identity equivalence '+i);
  const plan=p=>db.prepare('EXPLAIN QUERY PLAN '+query(p)).all().map(x=>x.detail).join('\n');
  assert.match(plan(before),/CORRELATED SCALAR SUBQUERY/);
  assert.doesNotMatch(plan(after),/CORRELATED/);
  assert.match(plan(after),/LIST SUBQUERY/);
 }
 // An empty audit/request set and explicit NULL-only audit rows must not hide missing receipts.
 db.exec('DELETE FROM operation_audit;DELETE FROM visitor_requests;');
 o.run('NULL-A','attendance.submit',null,'t',null,'{}');o.run('NULL-R','member.apply',null,'t',null,'{}');
 for(let i=0;i<specs.length;i++){
  const [table,cols]=specs[i],[before,after]=edits[i],query=p=>'SELECT '+cols+' FROM '+table+' WHERE '+p+' ORDER BY '+cols;
  assert.deepEqual(db.prepare(query(after)).all(),db.prepare(query(before)).all());
 }
 // The two independent counts still count two violations on the same row.
 const combined=full.match(/\(SELECT COUNT\(\*\) FILTER\(WHERE operation NOT IN .*?\+COUNT\(\*\) FILTER\(WHERE \(operation='member\.apply'.*? FROM operation_audit\)/s)?.[0];
 assert.ok(combined,'combined audit scan exists');
 const oldCombined=previous(combined);assert.notEqual(oldCombined,combined);
 const auditTotal=()=>compareWitness(db,'SELECT '+combined+' AS violations')[0].violations;
 db.exec('DELETE FROM operation_audit');
 assert.equal(auditTotal(),0);
 o.run('X-unknown','member.manage.evil',null,'t',null,'{}');
 assert.equal(auditTotal(),2);
 o.run('X-good','member.manage.edit','M-0','t','X-target',JSON.stringify({response:{operationId:'X-good',action:'member.manage.edit',targetId:'X-target'}}));
 assert.equal(auditTotal(),2);
 o.run('X-apply','member.apply','M-1','t','R-1','{}');
 assert.equal(auditTotal(),3);
 o.run('X-unrecognized','unrecognized',null,'t',null,'{}');
 assert.equal(auditTotal(),4);
 o.run('X-manual','member.manage.manual_register',null,'t',null,'{}');
 assert.equal(auditTotal(),4); // developerState permits the existing distinct manual-registration check
 db.close();
 console.log('PASS stage witness exact three predicates, NULL/duplicate/wrong identity/empty/Unicode, list plan (offline)');
}
module.exports={run,compareWitness};
