import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readVisitorPractices,readProxyAttendanceCandidates} from '../d1-staging/app-native/participation.mjs';

// Exercise the actual business entry points under the same synthetic snapshot.
// The unprojected reference is the exact old inner SELECT + the same ordering.
// Keep compile-time dependency and proxy filter failures, including missing
// ledger and match tables and malformed accounting associations.
const sql=new DatabaseSync(':memory:');
sql.exec(`
CREATE TABLE members(member_id TEXT PRIMARY KEY,line_user_id TEXT,active INTEGER,is_admin INTEGER,display_name TEXT,name_kana TEXT);
CREATE TABLE duty_teams(team_id TEXT PRIMARY KEY,active INTEGER);
CREATE TABLE team_memberships(member_id TEXT,team_id TEXT,active INTEGER);
CREATE TABLE app_developer_pin_state(member_id TEXT PRIMARY KEY,duty_override INTEGER);
CREATE TABLE practices(practice_id TEXT PRIMARY KEY,practice_date TEXT,place TEXT,start_time TEXT,end_time TEXT,hours INTEGER,remark TEXT,version INTEGER,enabled INTEGER,confirm_operation_id TEXT);
CREATE TABLE ledger_rows(row_id TEXT PRIMARY KEY,practice_id TEXT,kind TEXT,status TEXT,publish_operation_id TEXT,ledger_date TEXT);
CREATE TABLE match_delete_archive_chunks(practice_id TEXT,status TEXT);
CREATE TABLE attendances(practice_id TEXT,participant_id TEXT);
CREATE TABLE payments(practice_id TEXT,participant_id TEXT);
CREATE TABLE participant_action_archive(participant_id TEXT,status TEXT);
CREATE INDEX ix_practices_date ON practices(practice_date,practice_id);
CREATE INDEX ix_ledger_practice ON ledger_rows(practice_id);
`);
const admin='U'+'1'.repeat(32),member='U'+'2'.repeat(32),inactive='U'+'3'.repeat(32);
const m=sql.prepare('INSERT INTO members VALUES(?,?,?,?,?,?)');
m.run('M-ADMIN',admin,1,1,'管理者','カンリ');m.run('M-MEMBER',member,1,0,'会員','カイイン');m.run('M-INACTIVE',inactive,0,0,'無効','ムコウ');
const p=sql.prepare('INSERT INTO practices VALUES(?,?,?,?,?,?,?,?,?,?)'),l=sql.prepare('INSERT INTO ledger_rows VALUES(?,?,?,?,?,?)');
const pid=i=>'PR-TEST'+String(i).padStart(4,'0'),day=i=>i===0?'2026-12-31':i===1||i===2?'2027-01-02':'2027-01-03';
for(let i=0;i<12;i++){
 p.run(pid(i),day(i),'架空会場','09:00','12:00',3,'試験',i,i===3?0:1,'OP-'+i);
 if(i!==4)l.run('P-'+pid(i),i===11?pid(10):pid(i),i===5?'other':'practice',i===2?'confirmed':'open',i===6?'bad':'OP-'+i,i===7?'bad':day(i));
}
sql.prepare('INSERT INTO ledger_rows VALUES(?,?,?,?,?,?)').run('DUP',pid(8),'practice','open','OP-8',day(8));
sql.prepare('INSERT INTO match_delete_archive_chunks VALUES(?,?)').run(pid(9),'incomplete');
sql.prepare('INSERT INTO match_delete_archive_chunks VALUES(?,?)').run(pid(10),'completed');

const prefix='SELECT p.practice_id,p.practice_date,p.place,p.start_time,p.end_time,p.hours,p.remark,p.version FROM (';
const traces=[];
function binding(reference=false,pin=false){
 const prepare=text=>{
  const actual=reference&&text.startsWith(prefix)?text.slice(prefix.length).replace(/\) p( ORDER BY p\.practice_date,p(?:\.start_time,p)?\.practice_id)$/,'$1'):text;
  if(text.startsWith(prefix))traces.push({reference,text,actual});
  const withArgs=(...args)=>({first:async()=>sql.prepare(actual).get(...args)??null,all:async()=>({success:true,results:sql.prepare(actual).all(...args)})});
  return {bind:withArgs, ...withArgs()};
 };
 return {pinAuthorityEnabled:pin,prepare,batch:async stmts=>Promise.all(stmts.map(x=>x.all()))};
}
const now=new Date('2027-01-02T00:00:00.000Z');
const err=async f=>{try{return {value:await f()};}catch(e){return {error:e.code??e.message};}};
async function compare(f,body,sub=admin,managed=false,pin=false){
 const arg={verifiedLineSubject:sub,body,now,developerEnabled:false};
 const a=await err(()=>f({...arg,db:binding(true,pin)},managed));
 const b=await err(()=>f({...arg,db:binding(false,pin)},managed));
 assert.deepEqual(a,b);
 return b;
}
const visitor=await compare(readVisitorPractices,{},member);
assert.deepEqual(visitor.value.data.practices.map(p=>p.practiceId),[1,2,4,5,6,7,8,9,10,11].map(pid));
const proxy=await compare(readProxyAttendanceCandidates,{practiceId:''},admin,true);
assert.deepEqual(proxy.value.data.practices.map(p=>p.practiceId),[pid(1)]);
const selected=await compare(readProxyAttendanceCandidates,{practiceId:pid(1)},admin,true);
assert.equal(selected.value.data.members.length,2);
assert.equal(selected.value.data.canChooseUndecided,false);
for(const id of [pid(2),pid(3),pid(4),pid(5),pid(6),pid(7),pid(8),pid(9),pid(10),pid(11)])assert.equal((await compare(readProxyAttendanceCandidates,{practiceId:id},admin,true)).error,'not_found');
assert.equal((await compare(readProxyAttendanceCandidates,{practiceId:''},member,true)).error,'forbidden');
assert.equal((await compare(readVisitorPractices,{},inactive)).error,'forbidden');
assert.equal((await compare(readVisitorPractices,{extra:true},member)).error,'invalid_input');
assert.equal((await compare(readProxyAttendanceCandidates,{practiceId:''},admin,false)).error,'forbidden');
// Pin/duty path preserves same active member read and management grant.
sql.prepare('INSERT INTO app_developer_pin_state VALUES(?,?)').run('M-MEMBER',1);
assert.ok((await compare(readProxyAttendanceCandidates,{practiceId:''},member,true,true)).value);
sql.prepare('UPDATE practices SET hours=99 WHERE practice_id=?').run(pid(1));
assert.equal((await compare(readVisitorPractices,{},member)).error,'unavailable');
assert.equal((await compare(readProxyAttendanceCandidates,{practiceId:''},admin,true)).error,'unavailable');
sql.prepare('UPDATE practices SET hours=3 WHERE practice_id=?').run(pid(1));
// Underlying table/column resolution must still fail with the projected query.
sql.exec('DROP TABLE match_delete_archive_chunks');
assert.equal((await compare(readVisitorPractices,{},member)).error,'unavailable');
assert.equal((await compare(readProxyAttendanceCandidates,{practiceId:''},admin,true)).error,'unavailable');
sql.exec('CREATE TABLE match_delete_archive_chunks(practice_id TEXT,status TEXT); DROP TABLE ledger_rows');
assert.equal((await compare(readVisitorPractices,{},member)).error,'unavailable');
assert.equal((await compare(readProxyAttendanceCandidates,{practiceId:''},admin,true)).error,'unavailable');
assert.ok(traces.some(x=>x.reference&&x.actual.startsWith('SELECT p.*,CASE WHEN EXISTS(')));
assert.ok(traces.some(x=>!x.reference&&x.actual.startsWith(prefix)));
sql.close();
console.log('PASS Q29 display-only visitor/proxy exact output, sorted and corrupt/closed/archive exclusions, roles, missing data dependencies; no write or lock relaxation');
