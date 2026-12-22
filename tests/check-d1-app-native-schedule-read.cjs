const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const {readAppNativeScheduleList, AppNativeScheduleReadError} =
    await import('../d1-staging/app-native/schedule-read.mjs');
  const USER = 'U' + 'a'.repeat(32);
  const row = (id, date, enabled = 1) => ({
    practice_id: id, practice_date: date, place: '架空体育館',
    start_time: '09:00', end_time: '12:00', hours: 3,
    enabled, remark: '', version: 0
  });
  const mock = ({member = {member_id:'M-SYN'}, rows = [], success = true, fail} = {}) => {
    const calls = [];
    const db = {prepare(sql) {
      return {bind(...params) {
        calls.push({sql, params});
        return {
          async first() {if (fail === 'member') throw new Error('private SQL failure'); return member;},
          async all() {if (fail === 'rows') throw new Error('private SQL failure');
            return {success, results: rows};}
        };
      }};
    }};
    return {db, calls};
  };
  const fixed = new Date('2026-11-23T15:30:00.000Z'); // JST 2026-11-24
  const a = mock({rows:[row('later','2026-12-01',0),row('today','2026-11-24',1)]});
  const result = await readAppNativeScheduleList({db:a.db,verifiedLineSubject:USER,now:fixed});
  assert.deepEqual(result.data.schedules.map(x=>x.practiceId),['today','later']);
  assert.deepEqual(result.data.schedules.map(x=>x.enabled),[true,false]);
  assert.deepEqual(Object.keys(result.data.schedules[0]),
    ['practiceId','date','place','startTime','endTime','hours','enabled','remark','version']);
  assert.equal(a.calls.length,2);
  assert.match(a.calls[0].sql,/FROM members WHERE line_user_id = \? AND active = 1/);
  assert.deepEqual(a.calls[0].params,[USER]);
  assert.match(a.calls[1].sql,/FROM practices/);
  assert.match(a.calls[1].sql,/practice_date >= \?/);
  assert.doesNotMatch(a.calls[1].sql,/enabled\s*=\s*1/);
  assert.deepEqual(a.calls[1].params,['2026-11-24',USER]);
  // V4 status is disclosed only by the existing admin monthly read and
  // the same query snapshot. Missing/malformed fields never become true.
  const parkingRows=[{...row('a','2026-11-24'),parking_enabled:1,parking_open:0,parking_confirmed:1},
    {...row('b','2026-11-25'),parking_enabled:1,parking_open:null,parking_confirmed:2}];
  const month=mock({rows:parkingRows});month.db.batch=async()=>[{success:true,results:parkingRows},{success:true,results:[{month:'2026-11'}]}];
  const monthly=(await readAppNativeScheduleList({db:month.db,verifiedLineSubject:USER,now:fixed,body:{month:'2026-11'}})).data;
  assert.equal(monthly.schedules[0].parkingOpen,false);assert.equal(monthly.schedules[0].parkingConfirmed,true);
  assert.equal(monthly.schedules[1].parkingOpen,undefined);assert.equal(monthly.schedules[1].parkingConfirmed,undefined);
  assert.match(month.calls[0].sql,/is_admin = 1/);assert.equal(month.calls.length,3);
  const ordinary=mock({rows:parkingRows});const publicRows=(await readAppNativeScheduleList({db:ordinary.db,verifiedLineSubject:USER,now:fixed})).data.schedules;
  assert.ok(publicRows.every(x=>!Object.hasOwn(x,'parkingOpen')&&!Object.hasOwn(x,'parkingConfirmed')));
  const expectCode = async (args, code) =>
    assert.rejects(readAppNativeScheduleList(args),e=>
      e instanceof AppNativeScheduleReadError && e.code===code &&
      !/private SQL failure/.test(e.message));
  await expectCode({db:a.db,verifiedLineSubject:'fake',now:fixed},'schedule_read_unauthenticated');
  await expectCode({db:a.db,verifiedLineSubject:USER,now:new Date(NaN)},'schedule_read_clock_invalid');
  await expectCode({db:null,verifiedLineSubject:USER,now:fixed},'schedule_read_unavailable');
  for(const member of [null, {member_id:''}, {}]) {
    const b=mock({member});
    await expectCode({db:b.db,verifiedLineSubject:USER,now:fixed},'schedule_read_forbidden');
    assert.equal(b.calls.length,1,'no schedule query for inactive/unknown member');
  }
  for(const fail of ['member','rows']) {
    const b=mock({fail});
    await expectCode({db:b.db,verifiedLineSubject:USER,now:fixed},'schedule_read_unavailable');
  }
  await expectCode({db:mock({success:false}).db,verifiedLineSubject:USER,now:fixed},'schedule_read_unavailable');
  const invalid = [
    [row('A','2026-11-24'),row('A','2026-11-25')],
    [row('A','2026-11-24'),row('B','2026-11-24')],
    [row('A','2026-11-23')],
    [{...row('A','2026-11-24'),enabled:2}],
    [{...row('A','2026-11-24'),hours:6}],
    [{...row('A','2026-11-24'),version:-1}],
    [{...row('A','2026-11-24'),start_time:'18:00',end_time:'09:00'}],
    [{...row('A','2026-11-24'),practice_date:'2026-02-30'}],
    [{...row('A','2026-11-24'),remark:null}]
  ];
  for(const rows of invalid) {
    await expectCode({db:mock({rows}).db,verifiedLineSubject:USER,now:fixed},
      'schedule_read_data_invalid');
  }
  // Guard: new adapter must not be mounted on the existing 47 GAS_ONLY routes.
  const live = fs.readFileSync(path.join(__dirname,'../cloudflare-worker/worker.js'),'utf8');
  assert.doesNotMatch(live,/app-native\/schedule-read|readAppNativeScheduleList/);
  console.log('app-native schedule.list adapter: synthetic read/identity/schema tests PASS; NOT live');
})().catch(e=>{console.error(e);process.exitCode=1;});
