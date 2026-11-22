#!/usr/bin/env node
'use strict';
/** Phase80: run current GAS functions from source on synthetic in-memory rows.
 *  Zero Sheets/LINE/Cloudflare, no secrets, no API/deploy or mutations.
 */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {pathToFileURL}=require('node:url');

async function main(){
 const root=path.resolve(__dirname,'..');
 const gas=fs.readFileSync(path.join(root,'gas-staging/コード.gs'),'utf8');
 const mod=await import(pathToFileURL(
   path.join(root,'d1-staging/phase80/practice-eligibility-fixture-only.mjs')).href);
 const routes=JSON.parse(fs.readFileSync(
   path.join(root,'d1-staging/phase38/api-domain-map.json'),'utf8'));
 const required={
   'schedule.list':'/api/schedule/list',
   'attendance.mine':'/api/attendance/mine',
   'attendance.submit':'/api/attendance/submit',
   'visitor.practices':'/api/visitor/practices',
   'visitor.mine':'/api/visitor/mine',
   'visitor.admin.list':'/api/visitor/admin-list',
   'participant.list':'/api/participant/list'
 };
 assert.equal(routes.coverage,47);
 assert.equal(routes.routes.length,47);
 assert.ok(routes.routes.every(r=>r.routing==='GAS_ONLY'&&r.cutoverApproved===false));
 for(const [operation,route] of Object.entries(required)){
   assert.equal(routes.routes.find(r=>r.path===route)?.operation,operation);
 }
 const extract=(name,next)=>{
   const prefix='function '+name+'(';
   const start=gas.indexOf(prefix);
   const end=gas.indexOf(next,start+prefix.length);
   assert.ok(start>=0&&end>start,'GAS source changed: '+name);
   return gas.slice(start,end);
 };
 const included=[
  extract('member_','function requireDuty_('),
  extract('practices_','function practice_('),
  extract('practice_','/**\n * v0.16.57'),
  extract('scheduleList_','/** A confirmed schedule'),
  extract('visitorAvailablePractices_','/* v0.16.40'),
  extract('visitorPublic_','function visitorPracticeOptions_('),
  extract('visitorPracticeOptions_','function visitorConfirmedPracticeIds_('),
  extract('visitorMine_','function visitorAdminList_('),
  extract('visitorAdminList_','function visitorRequest_('),
  extract('attendanceMine_','function attendanceSubmit_('),
  extract('participantList_','function participantArchivePending_(')
 ];
 // Do not execute the entire GAS app; just the exact current functions above.
 const now='2026-11-22',sub='U'+'a'.repeat(32),adminSub='U'+'b'.repeat(32);
 const records=[
  {practice_id:'SYN-PAST',practice_date:'2026-11-21',place:'架空第一体育館',
   start_time:'19:00',end_time:'21:00',hours:2,enabled:1,remark:'',version:1},
  {practice_id:'SYN-HIDDEN',practice_date:'2026-11-23',place:'架空第二体育館',
   start_time:'16:00',end_time:'18:00',hours:2,enabled:0,remark:'非公開',version:1},
  {practice_id:'SYN-TODAY',practice_date:now,place:'架空第三体育館',
   start_time:'09:00',end_time:'13:00',hours:4,enabled:1,remark:'',version:1},
  {practice_id:'SYN-FUTURE',practice_date:'2026-12-01',place:'架空第四体育館',
   start_time:'18:00',end_time:'21:00',hours:3,enabled:1,remark:'',version:2},
  {practice_id:'SYN-OLDHIDDEN',practice_date:'2026-10-01',place:'架空第五体育館',
   start_time:'18:00',end_time:'21:00',hours:3,enabled:0,remark:'',version:2}
 ];
 const sheetRows=records.map(r=>[
   r.practice_id,r.practice_date,r.place,r.start_time,r.end_time,
   r.hours,r.enabled===1,r.remark,r.version
 ]);
 const memberRow=['SYN-MEMBER','架空会員',sub,true,false,'かくう'];
 const adminRow=['SYN-ADMIN','架空管理者',adminSub,true,true,'かくう'];
 const storage={
   '練習日程':sheetRows,'メンバー':[memberRow,adminRow],
   'チーム所属':[],'当番チーム':[],'出欠回答':[
    ['SYN-TODAY','SYN-MEMBER','架空会員','かくう','member',true,'',2]
   ],
   '参加者操作アーカイブ':[],'登録申請':[],'ビジター申請':[]
 };
 let ledgerRows=[],locked=new Set(),requests=[
   {requestId:'SYN-VR-1',practiceId:'SYN-PAST',participantId:'SYN-PV-1',
    requestedByMemberId:'SYN-MEMBER',status:'pending',name:'架空ゲスト',
    nameKana:'かくう',memo:'',version:1,requestedAt:'2026-11-20 12:00:00',
    reviewedAt:'',reviewedBy:''},
   {requestId:'SYN-VR-2',practiceId:'SYN-FUTURE',participantId:'SYN-PV-2',
    requestedByMemberId:'SYN-ADMIN',status:'pending',name:'別の架空',
    nameKana:'べつ',memo:'',version:1,requestedAt:'2026-11-20 11:00:00',
    reviewedAt:'',reviewedBy:''}
 ];
 function guard(code,message){const error=new Error(message);error.code=code;throw error;}
 const ctx={
   sheetRows_:(ss,name)=>storage[name]||[],
   str_:v=>v===null||v===undefined?'':String(v),
   norm_:v=>v===null||v===undefined?'':String(v),
   bool_:v=>v===true||v===1||v==='true',
   ledgerDate_:v=>v,scheduleTime_:v=>v,today_:()=>now,
   fail_:guard,entries_:()=>ledgerRows,
   attendanceAuditDates_:()=>({}),
   participantMatchLocked_:(ss,id)=>locked.has(id),
   visitorRequests_:()=>requests,
   visitorConfirmedPracticeIds_:()=>[],
   participantRows_:()=>[],
   paymentRows_:()=>[],
   attendanceAuditTime_:v=>String(v),
   Object,Array,Date
 };
 ctx.scheduleRows_=()=>sheetRows.map((r,i)=>({
   practiceId:r[0],date:r[1],place:r[2],startTime:r[3],endTime:r[4],
   hours:r[5],enabled:r[6],remark:r[7],version:r[8],rowNumber:i+2
 }));
 vm.createContext(ctx);
 vm.runInContext(included.join('\n'),ctx,{timeout:1000});
 const json=x=>JSON.parse(JSON.stringify(x));
 const member=json(ctx.member_(null,sub)),admin=json(ctx.member_(null,adminSub));
 assert.equal(member.role,'member');
 assert.equal(admin.role,'admin');
 assert.equal(member.memberId,'SYN-MEMBER');
 const fakeMember={memberId:member.memberId,role:member.role,synthetic:true,active:true};
 function compare(surface,actual){
   const projected=mod.projectEligiblePracticesFixtureOnly({
     rows:records,todayISO:now,surface,fictionalMember:fakeMember});
   assert.deepEqual(json(actual),projected,'current GAS projection mismatch: '+surface);
   return projected;
 }
 // schedule.list intentionally includes unpublished future dates.
 const schedules=json(ctx.scheduleList_(null,member,{}).data.schedules);
 assert.ok(schedules.some(p=>p.practiceId==='SYN-HIDDEN'&&p.enabled===false));
 assert.ok(!schedules.some(p=>p.practiceId==='SYN-PAST'));
 const attendance=json(ctx.attendanceMine_(null,member));
 const attendanceDates=compare('attendance.mine',attendance.data.practices);
 assert.deepEqual(attendanceDates.map(p=>p.practiceId),['SYN-TODAY','SYN-FUTURE']);
 assert.equal(attendance.data.memberName,member.name);
 assert.equal(attendance.data.answers[0].registered,true);
 assert.equal(attendance.data.answers[1].registered,false);
 assert.equal(attendance.data.answers[1].attending,true);
 const visitorAvailable=compare('visitor.practices',
   ctx.visitorAvailablePractices_(null,member,{}).data.practices);
 assert.deepEqual(visitorAvailable.map(p=>p.practiceId),['SYN-TODAY','SYN-FUTURE']);
 assert.equal(visitorAvailable.some(p=>p.practiceId==='SYN-HIDDEN'),false);
 const visitorMine=json(ctx.visitorMine_(null,member));
 const mineDates=compare('visitor.mine',visitorMine.data.practices);
 assert.deepEqual(mineDates.map(p=>p.practiceId),
   ['SYN-PAST','SYN-TODAY','SYN-FUTURE']);
 assert.equal(visitorMine.data.requests.length,1,'member own visitor requests only');
 assert.equal(visitorMine.data.requests[0].practiceId,'SYN-PAST');
 assert.equal(visitorMine.data.requests[0].requestedByMemberId,undefined);
 const participants=json(ctx.participantList_(null,member,{}));
 const participantDates=compare('participant.list',participants.data.practices);
 assert.deepEqual(participantDates.map(p=>p.practiceId),
   ['SYN-PAST','SYN-TODAY','SYN-FUTURE']);
 assert.equal(participants.data.practiceId,'SYN-FUTURE','current latest option default');
 assert.equal(participants.data.participants.length,0);
 function denies(fn,code){assert.throws(fn,e=>e&&e.code===code,code);}
 denies(()=>ctx.member_(null,'U'+'z'.repeat(32)),'UNAUTHORIZED');
 storage['メンバー'][0][3]=false;
 denies(()=>ctx.member_(null,sub),'UNAUTHORIZED');
 storage['メンバー'][0][3]=true;
 storage['メンバー'].push([...memberRow]);
 denies(()=>ctx.member_(null,sub),'UNAUTHORIZED');
 storage['メンバー'].pop();
 denies(()=>ctx.visitorAdminList_(null,member),'FORBIDDEN');
 assert.equal(ctx.visitorAdminList_(null,admin).data.requests.length,2);
 // An unpublished schedule cannot be selected by write helpers, regardless
 // of being visible in schedule.list. Actual attendance/visitor write paths
 // use practice_() and require a unique enabled practice ID.
 denies(()=>ctx.practice_(null,'SYN-HIDDEN'),'NOT_FOUND');
 assert.equal(ctx.practice_(null,'SYN-TODAY').practiceId,'SYN-TODAY');
 assert.ok(gas.includes('var id=str_(payload.practiceId),p=practice_(ss,id)'));
 assert.ok(gas.includes('var practice=practice_(ss,id);'));
 locked.add('SYN-FUTURE');
 ledgerRows=[{rowId:'P-SYN-TODAY',status:'confirmed',kind:'practice'}];
 const lockedAttendance=json(ctx.attendanceMine_(null,member).data.answers);
 assert.equal(lockedAttendance[0].locked,true,'confirmed ledger is locked');
 assert.equal(lockedAttendance[1].locked,true,'match created is locked');
 assert.equal(ctx.visitorAvailablePractices_(null,member,{}).data.practices.length,2,
   'current visitor options still display locked dates; write gate is separate');
 // On corrupt duplicate ID, the source read helper does not reject by itself,
 // while practice_() fails unique lookup. Do not silently introduce a new
 // app rule in the candidate; record the discrepancy for D1 constraints.
 storage['練習日程'].push([...sheetRows[2]]);
 denies(()=>ctx.practice_(null,'SYN-TODAY'),'NOT_FOUND');
 assert.equal(ctx.visitorAvailablePractices_(null,member,{}).data.practices.length,3);
 storage['練習日程'].pop();
 storage['出欠回答'].push([...storage['出欠回答'][0]]);
 denies(()=>ctx.attendanceMine_(null,member),'SETUP');
 storage['出欠回答'].pop();
 const rejected=[
  [{...fakeMember,active:false},'attendance.mine'],
  [{...fakeMember,synthetic:false},'attendance.mine'],
  [{...fakeMember,role:'admin-from-client'},'visitor.practices'],
  [{...fakeMember,memberId:''},'participant.list']
 ];
 for(const [fictionalMember,surface] of rejected){
   assert.throws(()=>mod.projectEligiblePracticesFixtureOnly({
     rows:records,todayISO:now,surface,fictionalMember}),
     e=>e.name==='SyntheticReadDenied');
 }
 assert.throws(()=>mod.projectEligiblePracticesFixtureOnly({
   rows:records,todayISO:now,surface:'schedule.change',fictionalMember:fakeMember}),
   e=>e.name==='SyntheticReadDenied');
 const source=fs.readFileSync(path.join(root,'d1-staging/phase80/practice-eligibility-fixture-only.mjs'),'utf8');
 for(const banned of ['fetch(', 'D1Database', 'new Response(', 'wrangler deploy',
                       'DriveApp.', 'LINE_LOGIN_CHANNEL_ID','PHASE39_BOOTSTRAP_KEY']){
   assert.ok(!source.includes(banned),'side effect risk '+banned);
 }
 console.log('PHASE80_GAS_DIRECT_VISIBILITY_AND_ATTENDANCE_VISITOR_PARITY_PASS');
 console.log('PHASE80_PAST_AND_HIDDEN_DATE_SCOPE_CURRENT_BEHAVIOR_PASS');
 console.log('PHASE80_AUTH_ROLE_LOCK_DUPLICATE_AND_47_GAS_ONLY_PROTECTION_PASS');
 console.log('PHASE80_NO_REAL_GAS_D1_WORKER_LINE_DRIVE_OR_PRODUCTION');
}
main().catch(e=>{console.error(e);process.exitCode=1});
