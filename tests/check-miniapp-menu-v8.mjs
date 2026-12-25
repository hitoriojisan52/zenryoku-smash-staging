import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {nextPractice,menuEntries,menuTarget,MENU_ORIGIN,menuEnabled} from '../d1-staging/app-native/miniapp-menu.mjs';
import {renderDeveloperRoleScreen} from '../d1-staging/app-native/developer-role-screen.mjs';
const today=new Date('2026-12-21T12:00:00+09:00');
const p={practiceId:'P-test',enabled:true,startTime:'13:00',endTime:'16:00',date:'2026-12-21',remark:'架空備考',place:'架空体育館'};
const fees={member:800,student:600,duty:0};
for(const [attendanceStatus,category,fee] of [['attend','member',800],['attend','student',600],['attend','duty',null],['undecided','member',null],['absent','member',null],['unanswered','member',null]]){
 const view=nextPractice({practices:[p],answers:[{practiceId:p.practiceId,attendanceStatus,category,feeByCategory:fees}]},today).practice;
 assert.equal(view.fee,fee);assert.equal(view.dateLabel,'2026/12/21(月)');assert.equal(view.remark,p.remark);
 const u=new URL(view.calendarUrl);assert.equal(u.origin,'https://calendar.google.com');assert.equal(u.pathname,'/calendar/render');assert.deepEqual(Object.fromEntries(u.searchParams),{action:'TEMPLATE',text:'全力☆スマッシュ 練習',dates:'20261221T040000Z/20261221T070000Z',stz:'Asia/Tokyo',etz:'Asia/Tokyo',location:p.place,details:p.remark});
}
for(const [attendanceStatus,wanted,displayStatus,expected] of [
 ['attend',true,'allowed','allowed'], ['attend',true,'pending','pending'], ['attend',true,null,'pending'],
 ['attend',false,'allowed',undefined], ['absent',true,'allowed',undefined], ['undecided',true,'allowed',undefined],
 ['unanswered',true,'allowed',undefined]]){
 const a={practiceId:p.practiceId,attendanceStatus,parking:{wanted,displayStatus}};
 const view=nextPractice({practices:[p],answers:[a]},today).practice;
 assert.equal(view.parkingStatus,expected);assert.ok(!Object.hasOwn(view,'parking'));
}
for(const role of ['member','duty','admin'])assert.equal(menuTarget(menuEntries(role,{roleSwitch:true}),'roleSwitch'),'/d1-app/liff/role-switch.html');
assert.equal(menuTarget(menuEntries('unregistered',{roleSwitch:true}),'roleSwitch'),null);
assert.equal(menuTarget([], 'roleSwitch'),null);
const conf={APP_NATIVE_BUSINESS_ENABLED:'true',ZS_APP_STAGE_SCHEDULE_UI:'true',ZS_APP_STAGE_MEMBER_ENABLED:'true'};
assert.equal(menuEnabled(conf,MENU_ORIGIN),true);assert.equal(menuEnabled(conf,'https://other.example'),false);
const stage=renderDeveloperRoleScreen('x'.repeat(43),true),normal=renderDeveloperRoleScreen('x'.repeat(43));
assert.ok(!normal.includes('zs-miniapp-nav-v1'));assert.match(stage,/zs-miniapp-nav-v1/);
for(const html of [stage,normal])for(const m of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);
const src=fs.readFileSync(new URL('../d1-staging/app-native/miniapp-menu.js',import.meta.url),'utf8');
const holdSource=src.slice(src.indexOf(' function roleHold'),src.indexOf(' async function shareMenu'));
function makeHold(){
 let now=0,seq=0;
 const timers=new Map(),launched=[];
 const w=new EventTarget(),document=new EventTarget(),pill=new EventTarget();document.hidden=false;pill.isConnected=true;pill.classList={add(){}};
 const scope={window:w,document,pill,AbortController,performance:{now:()=>now},setTimeout(fn,ms){timers.set(++seq,{at:now+ms,fn});return seq},clearTimeout(id){timers.delete(id)},
 enter:id=>launched.push(id)};
 vm.runInNewContext('let launching=false,stopRoleHold=()=>{};'+holdSource+'roleHold(pill)',scope);
 const event=(where,name,data={})=>where.dispatchEvent(Object.assign(new Event(name),data));
 const press=()=>event(pill,'pointerdown',{button:0,isPrimary:true,pointerId:1,clientX:0,clientY:0});
 function tick(t){now=t;for(const [id,row] of timers)if(row.at<=now){timers.delete(id);row.fn()}}
 return {press,tick,event,w,pill,document,launched};
}
let h=makeHold();h.press();h.tick(2999);assert.equal(h.launched.length,0);h.tick(3000);assert.deepEqual(h.launched,['roleSwitch']);
for(const cause of ['pointerup','pointercancel','scroll','pagehide','blur','pointermove','visibilitychange']){
 h=makeHold();h.press();h.tick(2900);
 if(cause==='pointermove')h.event(h.w,cause,{pointerId:1,clientX:10,clientY:0});
 else if(cause==='visibilitychange'){h.document.hidden=true;h.event(h.document,cause)}
 else h.event(h.w,cause);
 h.tick(3000);assert.equal(h.launched.length,0,cause);
}
const shareSource=src.slice(src.indexOf(' async function shareMenu'),src.indexOf(' function practiceCard'));
let picked;
await vm.runInNewContext("let shareBusy=false;const menuUrl='https://miniapp.line.me/2013279510-9W7sLmMY',officialLineUrl='https://lin.ee/sakOg0H';"+shareSource+'shareMenu()',{
 window:{liff:{isApiAvailable:()=>true,shareTargetPicker:m=>{picked=m;}}},notice:()=>{}});
assert.equal(picked[0].contents.body.contents[0].text,'総合メニュー');
assert.equal(picked[0].contents.footer.contents[0].action.uri,'https://miniapp.line.me/2013279510-9W7sLmMY');
assert.equal(picked[0].contents.footer.contents[1].action.label,'公式LINEはこちら');
assert.equal(picked[0].contents.footer.contents[1].action.uri,'https://lin.ee/sakOg0H');
console.log('V8 menu day/remarks/fee, share payload, role gates, and 3-second hold cancellations passed');
