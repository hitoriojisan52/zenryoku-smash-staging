#!/usr/bin/env node
'use strict';
/**
 * Phase79: compare the actual current GAS function against a fully fictional
 * D1-row mapper. Reads source only; no Google/Cloudflare/LINE/test identities.
 */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {pathToFileURL}=require('node:url');

async function main(){
  const ROOT=path.resolve(__dirname,'..');
  const {scheduleListFixtureOnly:read}=await import(pathToFileURL(
    path.join(ROOT,'d1-staging/phase79/schedule-list-fixture-only.mjs')
  ).href);
  const gas=fs.readFileSync(path.join(ROOT,'gas-staging/コード.gs'),'utf8');
  const start=gas.indexOf('function scheduleList_(ss,member,payload){');
  const end=gas.indexOf('\n}\n\n/** A confirmed schedule',start);
  assert.ok(start>=0 && end>start,'current GAS scheduleList_ changed: re-review source');
  const source=gas.slice(start,end+2);
  assert.ok(source.includes('r.date>=today_()'),'current GAS date rule changed');
  assert.ok(source.includes('a.date.localeCompare(b.date)'),'current GAS sorting changed');
  assert.ok(source.includes('a.startTime.localeCompare(b.startTime)'),'time order changed');
  assert.ok(source.includes('delete o.rowNumber'),'current GAS field exclusion changed');
  assert.ok(!source.includes('r.enabled'),'current GAS currently includes unpublished schedules');
  assert.ok(!source.includes('DriveApp'),'no external services in extracted legacy pure function');

  const todayISO='2026-11-22';
  const fixtures=[
    {practice_id:'SYN-OLDER',practice_date:'2026-11-21',place:'架空体育館',
      start_time:'18:00',end_time:'20:00',hours:2,enabled:1,remark:'old',version:1},
    {practice_id:'SYN-FUTURE',practice_date:'2026-12-04',place:'架空第二体育館',
      start_time:'19:00',end_time:'22:00',hours:3,enabled:0,remark:'未公開・架空',version:3},
    {practice_id:'SYN-TODAY',practice_date:'2026-11-22',place:'架空体育館',
      start_time:'09:00',end_time:'13:00',hours:4,enabled:1,remark:'',version:0},
    {practice_id:'SYN-MIDDLE',practice_date:'2026-11-29',place:'架空体育館',
      start_time:'18:00',end_time:'20:00',hours:2,enabled:1,remark:'',version:5}
  ];
  const legacyRows=fixtures.map((row,i)=>({
    practiceId:row.practice_id,date:row.practice_date,
    place:row.place,startTime:row.start_time,endTime:row.end_time,
    hours:row.hours,enabled:row.enabled===1,remark:row.remark,version:row.version,
    rowNumber:i+2
  }));
  const legacy=vm.runInNewContext('('+source+')',{
    scheduleRows_:()=>legacyRows,
    today_:()=>todayISO,
    Object,
  });
  const actual=JSON.parse(JSON.stringify(legacy(null,{memberId:'SYN-MEMBER'},{ })));
  const verified=()=>({memberId:'SYN-MEMBER',active:true,serverVerified:true});
  const projected=read({rows:fixtures,todayISO,requireCurrentMember:verified});
  assert.deepEqual(projected,actual,'candidate does not match GAS schedule.list');
  assert.equal(projected.data.schedules.length,3);
  assert.deepEqual(projected.data.schedules.map(x=>x.practiceId),
    ['SYN-TODAY','SYN-MIDDLE','SYN-FUTURE']);
  assert.ok(projected.data.schedules.every(x=>!('rowNumber' in x)));
  assert.equal(projected.data.schedules.at(-1).enabled,false,
    'legacy GAS currently returns unpublished upcoming records');
  assert.deepEqual(Object.keys(projected.data.schedules[0]),[
    'practiceId','date','place','startTime','endTime','hours',
    'enabled','remark','version'
  ]);
  assert.equal(fixtures[1].enabled,0,'no source mutation');
  function denies(fn,reason){assert.throws(fn,e=>e?.name==='ScheduleReadDenied',reason)}
  for(const auth of [
    ()=>null,()=>({memberId:'x',active:false,serverVerified:true}),
    ()=>({memberId:'x',active:true,serverVerified:false}),
    ()=>({memberId:'',active:true,serverVerified:true})
  ])denies(()=>read({rows:fixtures,todayISO,requireCurrentMember:auth}),'invalid auth');
  denies(()=>read({rows:fixtures,todayISO}),'missing server identity adapter');
  denies(()=>read({rows:fixtures,todayISO:'invalid',requireCurrentMember:verified}),'date');
  denies(()=>read({rows:[...fixtures,{...fixtures[0],practice_id:'NEW'}],
    todayISO,requireCurrentMember:verified}),'duplicate practice date');
  denies(()=>read({rows:[...fixtures,{...fixtures[0],practice_date:'2027-01-01'}],
    todayISO,requireCurrentMember:verified}),'duplicate practice id');
  for(const [name,override] of [
    ['invalid enabled',{enabled:'true'}],['invalid hours',{hours:5}],
    ['invalid time',{start_time:'22:00',end_time:'19:00'}],
    ['invalid date',{practice_date:'2026-02-30'}],['invalid version',{version:-1}]
  ]){
    denies(()=>read({rows:[{...fixtures[0],...override}],todayISO,
      requireCurrentMember:verified}),name);
  }
  const routes=JSON.parse(fs.readFileSync(
    path.join(ROOT,'d1-staging/phase38/api-domain-map.json'),'utf8'));
  assert.equal(routes.routes.length,47);
  assert.ok(routes.routes.every(x=>x.routing==='GAS_ONLY'&&x.cutoverApproved===false));
  const schedule=routes.routes.find(x=>x.path==='/api/schedule/list');
  assert.equal(schedule.operation,'schedule.list');
  assert.equal(schedule.access,'authenticated read');
  assert.equal(schedule.routing,'GAS_ONLY');
  const candidateSource=fs.readFileSync(
    path.join(ROOT,'d1-staging/phase79/schedule-list-fixture-only.mjs'),'utf8');
  for(const forbidden of [
    'fetch(', 'D1Database', 'DriveApp', 'wrangler', 'GoogleApp',
    'LINE_LOGIN_CHANNEL_ID', 'PHASE39_BOOTSTRAP_KEY', 'new Response('
  ])assert.ok(!candidateSource.includes(forbidden),'no remote/live handler: '+forbidden);
  const doc=fs.readFileSync(
    path.join(ROOT,'docs/D1_PHASE79_SCHEDULE_READ_PARITY_OFFLINE.md'),'utf8');
  for(const boundary of [
    'GAS_ONLY','未公開','本人','第78工程','47 API','旧Sheets',
    '実D1','本番','No-Go','Issue #381'
  ]) assert.ok(doc.includes(boundary),'missing contract note: '+boundary);
  console.log('PHASE79_SCHEDULE_LIST_ACTUAL_GAS_SHAPE_SORT_DATE_PARITY_PASS');
  console.log('PHASE79_UNPUBLISHED_ROW_EXPOSURE_REVIEW_AND_AUTH_FAIL_CLOSED_PASS');
  console.log('PHASE79_NO_REAL_D1_GAS_WORKER_LINE_OR_PRODUCTION_47_GAS_ONLY');
}
main().catch(e=>{console.error(e);process.exitCode=1});
