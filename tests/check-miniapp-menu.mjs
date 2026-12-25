import assert from 'node:assert/strict';
import * as miniMenu from '../d1-staging/app-native/miniapp-menu.mjs';
import {handleAppNativeWorker} from '../d1-staging/app-native/auth-bff.mjs';
const {menuEntries,menuTarget,nextPractice,menuEnabled,MENU_ORIGIN,menuHistorySearch}=miniMenu;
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
 assert.ok(r.practice.calendarUrl.startsWith('https://calendar.google.com/calendar/render?'));assert.equal(new URL(r.practice.calendarUrl).searchParams.get('details'),null);
}
assert.equal(nextPractice({practices:[p],answers:[]},now).practice.answer,null);
assert.deepEqual(nextPractice({practices:[p],answers:[]},new Date('2026-12-20T16:00:00+09:00')),{practiceState:'none'});
assert.deepEqual(nextPractice({practices:[{...p,endTime:'x'}],answers:[]},now),{practiceState:'error'});
assert.equal(nextPractice({practices:[{...p,date:'2026-02-30'}],answers:[]},now).practiceState,'error');
console.log('Mini App menu: staging fence, route and role boundaries, next-practice states passed');

const attendance='/d1-app/liff/attendance.html',smash='/d1-app/liff/my-smash.html',live='/d1-app/liff/live.html';
const at=(path,origin=MENU_ORIGIN)=>new URL(path,origin);
assert.equal(menuHistorySearch(at(attendance+'?liff.hback=2')),'');
assert.equal(menuHistorySearch(at(live+'?liff.hback=2&screen=ledger')),'?screen=ledger');
for(const bad of [
 attendance+'?liff.hback=2&',attendance+'?liff.hback=2&liff.hback=3',attendance+'?liff.hback=2&next=any',
 attendance+'?liff.hback=x',live+'?screen=unknown&liff.hback=2','/d1-app/v1/attendance/mine?liff.hback=2'
])assert.equal(menuHistorySearch(at(bad)),null,bad);
const routeEnv={...env,APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BFF_ORIGIN:MENU_ORIGIN,
 APP_NATIVE_MEMBER_ENABLED:'true',APP_NATIVE_PARTICIPATION_ENABLED:'true',APP_NATIVE_LIFF_ENABLED:'true',
 APP_NATIVE_MY_SMASH_ENABLED:'true',APP_NATIVE_MATCH_ENABLED:'true',APP_NATIVE_DEVELOPER_ENABLED:'true',ZS_APP_STAGE_MESSAGING_ENABLED:'true',LINE_LOGIN_CHANNEL_ID:'1234567890',APP_NATIVE_LIFF_ID:'1234567890-fictional',
 APP_NATIVE_LINE_CHANNEL_SECRET:'synthetic-secret-not-live',APP_NATIVE_AUTH_KEY_HEX:'ab'.repeat(32),APP_NATIVE_AUDIT_HMAC_KEY:'fictional-key-only-for-route-test',
 APP_NATIVE_BFF_DB:{prepare(){throw Error('Anonymous route unexpectedly used DB')},batch(){throw Error('Read-only test')}}};
const opts={miniMenu,legacyAssets:{'attendance.html':'fixture', 'my-smash.html':'fixture'}};
const get=(path,e=routeEnv,o=opts,extra)=>handleAppNativeWorker(new Request(at(path),extra),e,o);
for(const [path,entry] of [[attendance,'attendance'],[smash,'mySmash']]){
 const normal=await get(path); assert.equal(normal.status,303,entry);
 const first=await get(path+'?liff.hback=2'); assert.equal(first.status,normal.status);
 assert.equal(first.headers.get('location'),'/d1-app/liff/?entry='+entry);
 for(const q of ['?liff.hback=2&junk=1','?liff.hback=1&liff.hback=2','?liff.hback=no'])assert.equal((await get(path+q)).status,404);
 assert.equal((await get(path+'?liff.hback=2',routeEnv,{...opts,miniMenu:null})).status,404);
 assert.equal((await get(path+'?liff.hback=2',{...routeEnv,ZS_APP_STAGE_SCHEDULE_UI:'false'})).status,404);
 assert.equal((await get(path+'?liff.hback=2',routeEnv,opts,{method:'POST'})).status,404);
}
// #1249: LINE's first-navigation marker and next-practice focus coexist.
const focus='PR-SYN-FOCUS0001',focusQuery='practiceId='+focus,focused=attendance+'?'+focusQuery;
for(const suffix of ['?'+focusQuery+'&liff.hback=2','?liff.hback=2&'+focusQuery]){
 assert.equal(menuHistorySearch(at(attendance+suffix)),'?'+focusQuery);
 const first=await get(attendance+suffix);
 assert.equal(first.status,303);assert.equal(first.headers.get('location'),'/d1-app/liff/?entry=attendance&'+focusQuery);
 assert.equal((await get(attendance+suffix,routeEnv,{...opts,miniMenu:null})).status,404);
 assert.equal((await get(attendance+suffix,routeEnv,opts,{method:'POST'})).status,404);
}
const regularFocus=await get(focused);assert.equal(regularFocus.status,303);assert.equal(regularFocus.headers.get('location'),'/d1-app/liff/?entry=attendance&'+focusQuery);
for(const [path,q] of [[attendance,'?'+focusQuery+'&liff.hback=2&extra=1'],[attendance,'?'+focusQuery+'&'+focusQuery+'&liff.hback=2'],[attendance,'?'+focusQuery+'&liff.hback=2&liff.hback=3'],[attendance,'?practiceId=bad&liff.hback=2'],[attendance,'?'+focusQuery+'&liff.hback=x'],[smash,'?'+focusQuery+'&liff.hback=2']]){
 assert.equal(menuHistorySearch(at(path+q)),null);assert.equal((await get(path+q)).status,404);
}
assert.equal(menuHistorySearch(at('/d1-app/v1/attendance/mine?'+focusQuery+'&liff.hback=2')),null);
console.log('Mini App first link: normal authentication still required; other queries stay rejected');

const assetFiles=(await import('../scripts/app-native-miniapp-menu-stage.cjs')).default.stageMenuAssets(new URL('..',import.meta.url).pathname);
for(const key of ['profile','gacha']){
 const path='/d1-app/miniapp-menu/reward-'+key+'.svg',data=assetFiles['miniapp-reward-'+key+'.svg'];
 assert.match(data,/<svg .*viewBox="0 0 80 80"/);
 assert.doesNotMatch(data,/<(?:script|foreignObject)\b|\bhref\s*=|\son\w+=/i);
 const assetOpts={miniMenu:{...miniMenu,assets:assetFiles}};
 const delivered=await get(path,routeEnv,assetOpts);
 assert.equal(delivered.status,200);
 assert.match(delivered.headers.get('content-type'),/^image\/svg\+xml/);
 assert.equal(await delivered.text(),data);
 assert.equal((await get(path+'?extra=1',routeEnv,assetOpts)).status,404);
 assert.equal((await handleAppNativeWorker(new Request(at(path,'https://production.example')),{...routeEnv,APP_NATIVE_BFF_ORIGIN:'https://production.example'},assetOpts)).status,404);
}
