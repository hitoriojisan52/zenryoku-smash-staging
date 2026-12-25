import {entryMenuVisible,entryRecruitmentOpen} from './tournament-entry-notice.mjs';
import {PRODUCTION_NORMAL_RUNTIME} from './runtime-identity.mjs';
export const MENU_CHANNEL='2013279510';
export const MENU_ORIGIN='https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev';
export const MENU_ROOT='/d1-app/miniapp-menu';
export const menuEnabled=(env,origin)=>!PRODUCTION_NORMAL_RUNTIME&&origin===MENU_ORIGIN&&
 env.APP_NATIVE_BUSINESS_ENABLED==='true'&&env.ZS_APP_STAGE_SCHEDULE_UI==='true'&&env.ZS_APP_STAGE_MEMBER_ENABLED==='true';
const live='/d1-app/liff/live.html';
const screens={
 roleSwitch:'/d1-app/liff/role-switch.html',registration:'/d1-app/liff/registration.html',attendance:'/d1-app/liff/attendance.html',
 visitor:'/d1-app/liff/visitor.html',participants:'/d1-app/liff/participants.html',match:'/d1-app/liff/match-view.html',
 management:live,ledger:live+'?screen=ledger',reimbursement:live+'?screen=reimbursement',
 participantManage:live+'?screen=participantManage',matchManage:'/d1-app/liff/match.html',
 dutyManagement:live+'?screen=dutyManagement',adminManagement:live+'?screen=adminManagement',
 scheduleMaster:'/d1-app/liff/schedule-master.html',visitorAdmin:'/d1-app/liff/visitor-admin.html',access:'/d1-app/liff/access.html',
 tournamentEntry:'/d1-app/liff/tournament-entry.html',tournamentManage:'/d1-app/liff/tournament-entry.html?view=manage',
 mySmash:'/d1-app/liff/my-smash.html',mySmashGacha:'/d1-app/liff/my-smash-gacha.html'
};
// LINE may append this history marker to the first navigation. Only exact
// registered UI destinations may ignore it; all other query data stays strict.
const targets=new Set(Object.values(screens));
export function menuHistorySearch(url){
 const params=url.search.slice(1).split('&');
 const marker=params.filter(p=>/^liff\.hback=[0-9]{1,3}$/.test(p));
 if(marker.length!==1||params.includes(''))return null;
 const rest=params.filter(p=>p!==marker[0]).join('&'),search=rest?'?'+rest:'';
 // Attendance's presentation-only focus is a registered destination too.
 // Preserve the exact single practiceId; strip only LINE's bounded history
 // marker, and keep every other path/query combination fail-closed.
 const focusedAttendance=url.pathname===screens.attendance&&/^\?practiceId=PR-[A-Za-z0-9_-]{8,96}$/.test(search);
 return targets.has(url.pathname+search)||focusedAttendance?search:null;
}
export function menuTarget(entries,entry){return entries.includes(entry)&&Object.hasOwn(screens,entry)?screens[entry]:null}
export function menuEntries(role,features){
 const e=[];if(!['member','duty','admin'].includes(role))return e;
 if(features.roleSwitch)e.push('roleSwitch');
 if(features.participation)e.push('attendance','visitor','participants');
 if(features.match)e.push('match');
 if(features.smash)e.push('mySmash');
 if(features.gacha)e.push('mySmashGacha');
 if(features.tournamentVisible)e.push('tournamentEntry');
 if(role!=='member'){
  if(features.collection)e.push('management','reimbursement');
  if(features.ledger)e.push('ledger');
  if(features.participation)e.push('participantManage','dutyManagement');
  if(features.match)e.push('matchManage');
 }
 if(role==='admin'){
  if(features.schedule)e.push('scheduleMaster');
  if(features.participation)e.push('visitorAdmin','adminManagement');
  if(features.members)e.push('access');
  if(features.tournament)e.push('tournamentManage');
 }
 return e;
}
const fmt=new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',weekday:'short'});
export function nextPractice(mine,now){
 if(!Array.isArray(mine?.practices)||!Array.isArray(mine?.answers)||!(now instanceof Date)||!Number.isFinite(+now))return {practiceState:'error'};
 const iso=(d,h)=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(h)?d+'T'+h+':00+09:00':null;
 const candidates=[];
 for(const p of mine.practices){
  const start=iso(p.date,p.startTime),end=iso(p.date,p.endTime);
  if(!start||!end||!Number.isFinite(Date.parse(start))||!Number.isFinite(Date.parse(end))||new Date(p.date+'T00:00:00Z').toISOString().slice(0,10)!==p.date||+new Date(end)<=+new Date(start)||typeof p.place!=='string')return {practiceState:'error'};
  if(p.enabled===true&&new Date(end)>now)candidates.push({...p,start,end});
 }
 candidates.sort((a,b)=>a.start.localeCompare(b.start)||a.practiceId.localeCompare(b.practiceId));
 const p=candidates[0];if(!p)return {practiceState:'none'};
 const compact=s=>new Date(s).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
 const url=new URL('https://calendar.google.com/calendar/render');
 for(const [k,v] of Object.entries({action:'TEMPLATE',text:'全力☆スマッシュ 練習',dates:compact(p.start)+'/'+compact(p.end),stz:'Asia/Tokyo',etz:'Asia/Tokyo',location:p.place,...(typeof p.remark==='string'&&p.remark?{details:p.remark}:{})}))url.searchParams.set(k,v);
 const a=mine.answers.find(x=>x.practiceId===p.practiceId);
 const answer=Object.hasOwn({attend:1,undecided:1,absent:1,unanswered:1},a?.attendanceStatus)?
  a.attendanceStatus==='attend'?'attending':a.attendanceStatus:null;
 const yen=answer==='attending'&&typeof a?.category==='string'&&Object.hasOwn(a.feeByCategory??{},a.category)?a.feeByCategory[a.category]:null;
 return {practiceState:'ready',practice:{practiceId:p.practiceId,
  dateLabel:p.date.replaceAll('-','/')+'('+fmt.format(new Date(p.start))+')',timeLabel:p.startTime+'～'+p.endTime,place:p.place,
  remark:typeof p.remark==='string'?p.remark:'',answer,fee:Number.isSafeInteger(yen)&&yen>0?yen:null,
  ...(answer==='attending'&&a?.parking?.wanted===true?{parkingStatus:a.parking.displayStatus==='allowed'?'allowed':'pending'}:{}),calendarUrl:url.href}};
}

export async function menuTournament(db,now){
 if(!await entryMenuVisible(db,now))return null;
 return await entryRecruitmentOpen(db,now)?'open':'after';
}
