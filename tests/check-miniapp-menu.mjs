import assert from 'node:assert/strict';
import {menuEntries,menuTarget,nextPractice,menuEnabled,MENU_ORIGIN} from '../d1-staging/app-native/miniapp-menu.mjs';
const yes={participation:true,collection:true,ledger:true,match:true,smash:true,gacha:false,tournament:true,tournamentVisible:false,schedule:true,members:true};
const m=menuEntries('member',yes),d=menuEntries('duty',yes),a=menuEntries('admin',yes);
assert.deepEqual(m,['attendance','visitor','participants','match','mySmash']);
assert.ok(d.includes('participantManage')&&!d.includes('access'));
assert.ok(a.includes('tournamentManage')&&!a.includes('tournamentEntry'));
assert.equal(menuTarget(m,'access'),null);
assert.equal(menuTarget(a,'https://elsewhere.invalid/'),null);
assert.equal(menuTarget(a,'tournamentManage'),'/d1-app/liff/tournament-entry.html?view=manage');
const env={APP_NATIVE_BUSINESS_ENABLED:'true',ZS_APP_STAGE_SCHEDULE_UI:'true',ZS_APP_STAGE_MEMBER_ENABLED:'true'};
assert.equal(menuEnabled(env,MENU_ORIGIN),true);assert.equal(menuEnabled(env,'https://production.example'),false);
const p={practiceId:'demo',date:'2026-12-20',place:'架空会場',startTime:'13:00',endTime:'16:00',enabled:true};
const now=new Date('2026-12-20T14:00:00+09:00');
for(const status of ['attend','undecided','absent','unanswered']){
 const r=nextPractice({practices:[p],answers:[{practiceId:'demo',attendanceStatus:status}]},now);
 assert.equal(r.practiceState,'ready');assert.equal(r.practice.answer,status==='attend'?'attending':status);
 assert.ok(r.practice.calendarUrl.startsWith('https://calendar.google.com/calendar/render?'));
}
assert.equal(nextPractice({practices:[p],answers:[]},now).practice.answer,null);
assert.deepEqual(nextPractice({practices:[p],answers:[]},new Date('2026-12-20T16:00:00+09:00')),{practiceState:'none'});
assert.deepEqual(nextPractice({practices:[{...p,endTime:'x'}],answers:[]},now),{practiceState:'error'});
console.log('Mini App menu: staging fence, route and role boundaries, next-practice states passed');
