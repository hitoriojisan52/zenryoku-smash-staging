/* Read-only personal activity and completed-match pages; no persistent cache. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id),year=$('smashYear'),reload=$('smashReload'),content=$('smashContent'),notice=$('smashStatus'),moreMatch=$('smashMoreMatches'),moreHistory=$('smashMoreHistory');
 const call=(name,body)=>window.SMD1Transport.call('/api/my-smash/'+name,body);
 const num=n=>Number.isSafeInteger(n)&&n>=0,date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x),validCursor=(x,old)=>x===null||date(x)&&(old===null||x<old);
 let busy=false,closed=false,selected=null,historyCursor=null,matchCursor=null,peerRevision=null,matches=0,peers=new Map(),tournamentCursor=null,next=null,calendarButton=null,asOf=0,receivedAt=0,preparedSdk=null,readySdk=null;
 const el=(tag,cls,value)=>{const n=document.createElement(tag);n.className=cls;if(value!==undefined)n.textContent=String(value);return n;};
 function row(parent,left,right){const n=el('div','smash-line');n.append(el('span','',left),el('span','',right));parent.append(n);}
 function metric(parent,label,value){const n=el('div','smash-metric');n.append(el('span','',label),el('strong','',value));parent.append(n);}
 function status(kind,message){notice.className='stage-system-message stage-system-message--'+kind;notice.textContent=message;notice.hidden=!message;}
 function controls(){year.disabled=busy||closed;reload.disabled=busy||closed;moreHistory.disabled=busy||closed;moreMatch.disabled=busy||closed;$('smashMoreTournaments').disabled=busy||closed;if(calendarButton)calendarButton.disabled=busy||closed;}
 function clear(){window.SMD1MySmashTitles?.clear();content.hidden=true;for(const id of ['smashTotals','smashContribution','smashMonths','smashHistory','smashMatchTotal','smashNextPractice','smashTournamentHistory'])$(id).replaceChildren();historyCursor=null;matchCursor=null;peerRevision=null;matches=0;peers=new Map();$('smashMatchPending').hidden=true;$('smashMatchPending').textContent='';tournamentCursor=null;next=null;calendarButton=null;asOf=0;receivedAt=0;$('smashMoreTournaments').hidden=true;$('smashTournamentDetails').hidden=true;$('smashTournamentSection').hidden=true;$('smashTicketBalance').textContent='';$('smashMenu').hidden=true;closeCalendar();}
 const clockOk=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
 const fullDate=d=>date(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
 function inCalendarClient(){try{if(window.liff?.isInClient?.())return true;}catch{}return /\bLine\//i.test(window.navigator?.userAgent||'');}
 function prepareCalendarSdk(){
  const sdk=window.liff,id=document.body?.dataset?.liffId;
  if(!sdk||preparedSdk===sdk||!inCalendarClient()||typeof sdk.init!=='function'||!/^\d{5,20}-[A-Za-z0-9]{6,40}$/.test(id||''))return;
  preparedSdk=sdk;try{Promise.resolve(sdk.init({liffId:id,withLoginOnExternalBrowser:false})).then(()=>{if(window.liff===sdk)readySdk=sdk;},()=>{});}catch{}
 }
 function closeCalendar(){const d=$('smashCalendarDialog'),link=$('smashCalendarFallback');link.href='';link.hidden=true;$('smashCalendarEvent').textContent='';if(d.open)d.close();}
 const shortDate=d=>window.SMDate.date(d).slice(5).replace('(','（').replace(')','）');
 function calendarUrl(p){const time=t=>new Date(p.date+'T'+t+':00+09:00').toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
  const params={action:'TEMPLATE',text:'全力☆スマッシュ 練習',dates:time(p.startTime)+'/'+time(p.endTime),stz:'Asia/Tokyo',etz:'Asia/Tokyo',location:p.place,details:p.remark};
  return 'https://calendar.google.com/calendar/r/eventedit?'+Object.entries(params).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&');
 }
 function calendarReady(p){return !busy&&!closed&&next===p&&!!p&&!!calendarButton&&!calendarButton.disabled&&Date.parse(p.date+'T'+p.endTime+':00+09:00')>asOf+Math.max(0,Date.now()-receivedAt);}
 function calendarExpired(){closeCalendar();if(calendarButton)calendarButton.disabled=true;status('warning','練習日程を再確認してください。更新ボタンから読み込み直してください。');}
 function openCalendar(p){
  if(!calendarReady(p)){if(!busy&&!closed)calendarExpired();return;}
  const url=calendarUrl(p);
  try{if(inCalendarClient()){if(readySdk===window.liff&&typeof readySdk?.openWindow==='function'){readySdk.openWindow({url,external:true});return;}}else{const link=el('a','');link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.referrerPolicy='no-referrer';link.click();return;}}catch{}
  const link=$('smashCalendarFallback');link.href=url;link.hidden=false;$('smashCalendarEvent').textContent=shortDate(p.date)+' '+p.startTime+'～'+p.endTime+'\n'+p.place+(p.remark?'\n'+p.remark:'');$('smashCalendarDialog').showModal();
 }
 function renderNext(v){
  const p=v.nextPractice,at=Date.parse(v.asOf);
  if(!Number.isFinite(at)||typeof v.asOf!=='string'||new Date(at).toISOString()!==v.asOf||p!==null&&(!p||!fullDate(p.date)||!clockOk(p.startTime)||!clockOk(p.endTime)||p.startTime>=p.endTime||typeof p.place!=='string'||typeof p.remark!=='string'||Date.parse(p.date+'T'+p.endTime+':00+09:00')<=at))throw Error();
  next=p;asOf=at;receivedAt=Date.now();const box=$('smashNextPractice');box.replaceChildren();
  if(p===null){box.append(el('p','smash-note','参加予定なし'));return;}
  const top=el('div','smash-next-date');top.append(el('strong','',shortDate(p.date)),el('span','',p.startTime+'～'+p.endTime));const meta=el('div','attendance-calendar-final-row');
  const button=el('button','attendance-calendar-link','📅 Googleカレンダー連携');button.type='button';button.setAttribute('aria-label',shortDate(p.date)+' Googleカレンダー連携');button.addEventListener('click',()=>openCalendar(p));calendarButton=button;meta.append(el('span','attendance-detail',p.place),button);box.append(top,meta);prepareCalendarSdk();
 }
 function validTournamentCursor(v,old){return v===null||Array.isArray(v)&&v.length===2&&fullDate(v[0])&&typeof v[1]==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(v[1])&&(!old||v[0]<old[0]||v[0]===old[0]&&v[1]<old[1]);}
 function showTournaments(v,old){
  if(v.year!==selected||!Array.isArray(v.tournamentHistory)||v.tournamentHistory.length>50||!validTournamentCursor(v.tournamentNext,old)||v.tournamentHistory.some(x=>!fullDate(x.date)||typeof x.name!=='string'||typeof x.category!=='string'||x.rank!==null&&typeof x.rank!=='string'))throw Error();
  const list=$('smashTournamentHistory');for(const x of v.tournamentHistory)row(list,window.SMDate.date(x.date)+' '+x.name,x.category+(x.rank?'・'+x.rank:''));
  if(!old&&!v.tournamentHistory.length)row(list,'記録なし','');
  tournamentCursor=v.tournamentNext;$('smashMoreTournaments').hidden=tournamentCursor===null;$('smashTournamentDetails').hidden=false;$('smashTournamentSection').hidden=false;
 }
 function showExtras(v){
  renderNext(v);
  if(Object.hasOwn(v,'ticketBalance')){if(!Number.isSafeInteger(v.ticketBalance)||document.body?.dataset?.smashStore!=='true')throw Error();$('smashTicketBalance').textContent=v.ticketBalance+'枚';$('smashMenu').hidden=false;}
  if(Object.hasOwn(v,'tournamentHistory'))showTournaments(v,null);
  else if(document.body?.dataset?.smashEntryPaused==='true')$('smashTournamentSection').hidden=false;
 }
 function showActivity(v,old){
  const t=v?.totals,fields=['practices','hours','venues','duty','shuttle','visitors','tournaments'];
  if(v?.year!==selected||!t||fields.some(k=>!num(t[k]))||!Array.isArray(v.history)||!Array.isArray(v.months)||!validCursor(v.nextBefore,old)||v.history.some(x=>!date(x.date)||typeof x.place!=='string'||!num(x.hours)))throw Error();
  if(old===null){
   showExtras(v);
   for(const [k,label,unit] of [['practices','参加回数','回'],['hours','練習時間','時間']])metric($('smashTotals'),label,t[k]+unit);
   for(const [k,label,unit] of [['duty','当番','回'],['shuttle','シャトル担当','回'],['tournaments','大会当番','回'],['visitors','ビジター招致（延べ）','人']])metric($('smashContribution'),label,t[k]+unit);
   for(const m of v.months){if(!/^\d{4}-\d{2}$/.test(m.month)||!num(m.practices)||!num(m.hours))throw Error();row($('smashMonths'),m.month.replace('-','/'),m.hours+'時間 / '+m.practices+'回');}
   if(!v.months.length)row($('smashMonths'),'記録なし','');
  }
  for(const x of v.history)row($('smashHistory'),window.SMDate.date(x.date)+' '+x.place,x.hours+'時間');
  if(old===null&&!v.history.length)row($('smashHistory'),'記録なし','');
  historyCursor=v.nextBefore;moreHistory.hidden=historyCursor===null;
 }
 function showMatches(v,old){
  if(v?.year!==selected||!num(v.matches)||!num(v.anonymousPairs)||!num(v.anonymousOpponents)||!Array.isArray(v.peers)||!validCursor(v.nextBefore,old)||! /^[a-f0-9]{64}$/.test(v.peerRevision||'')||old!==null&&v.peerRevision!==peerRevision)throw Error();
  peerRevision=v.peerRevision;
  for(const p of v.peers){
   if(!/^[a-f0-9]{64}$/.test(p.peerKey)||typeof p.name!=='string'||!p.name||!num(p.pairs)||!num(p.opponents))throw Error();
   const n=peers.get(p.peerKey)||{pairs:0,opponents:0};n.pairs+=p.pairs;n.opponents+=p.opponents;if(!num(n.pairs)||!num(n.opponents))throw Error();peers.set(p.peerKey,n);
  }
  matches+=v.matches;if(!num(matches))throw Error();matchCursor=v.nextBefore;
  const list=$('smashMatchTotal');list.replaceChildren();
  metric(list,'試合数',matches+'試合');
  metric(list,'ペア',[...peers.values()].filter(p=>p.pairs>0).length+'人');
  metric(list,'対戦相手',[...peers.values()].filter(p=>p.opponents>0).length+'人');
  $('smashMatchPending').hidden=matchCursor===null;$('smashMatchPending').textContent=matchCursor===null?'':'集計途中（続きがあります）';
  moreMatch.hidden=matchCursor===null;
 }
 function failed(e){clear();status('error',e?.status===409?'会員情報が更新されました。更新ボタンで再読み込みしてください。':e?.status===403||e?.status===404?'この機能は現在利用できません。':'記録を取得できませんでした。更新してください。');}
 async function load(){
  if(busy||closed)return;busy=true;controls();clear();status('processing','個人活動記録を読み込んでいます…');
  const current=new Date(Date.now()+9*3600000).getUTCFullYear();selected=year.value==='all'?null:year.value==='previous'?current-1:current;
  try{const [a,m]=await Promise.all([call('activity',{year:selected,before:null}),call('matches',{year:selected,before:null})]);if(closed)return;showActivity(a,null);showMatches(m,null);content.hidden=false;window.SMD1MySmashTitles?.ready();status('neutral','');}catch(e){if(!closed)failed(e);}finally{busy=false;controls();}
 }
 async function more(kind){
  const cursor=kind==='activity'?historyCursor:kind==='tournaments'?tournamentCursor:matchCursor;if(busy||closed||cursor===null)return;
  busy=true;controls();status('processing','続きを読み込んでいます…');
  try{const v=await call(kind==='tournaments'?'activity':kind,kind==='tournaments'?{year:selected,before:null,tournamentBefore:cursor}:{year:selected,before:cursor,...(kind==='matches'?{peerRevision}:{})});if(closed)return;if(kind==='activity')showActivity(v,cursor);else if(kind==='tournaments')showTournaments(v,cursor);else showMatches(v,cursor);status('neutral','');}catch(e){if(!closed)failed(e);}finally{busy=false;controls();}
 }
 $('smashClose').addEventListener('click',()=>{closed=true;clear();notice.hidden=true;year.parentElement.hidden=true;$('smashClosed').hidden=false;controls();try{if(window.liff?.isInClient?.()){window.liff.closeWindow();return;}}catch{}try{window.close();}catch{}});
 $('smashCalendarClose').addEventListener('click',closeCalendar);$('smashCalendarFallback').addEventListener('click',e=>{if(!calendarReady(next)){e.preventDefault();calendarExpired();}});$('smashCalendarDialog').addEventListener('close',()=>{const l=$('smashCalendarFallback');l.hidden=true;l.href='';});window.addEventListener?.('load',prepareCalendarSdk);window.addEventListener?.('pagehide',()=>{closeCalendar();window.SMD1MySmashTitles?.clear();});window.addEventListener?.('pageshow',e=>{if(e.persisted)window.location.reload();});
 year.addEventListener('change',load);reload.addEventListener('click',load);moreMatch.addEventListener('click',()=>more('matches'));moreHistory.addEventListener('click',()=>more('activity'));$('smashMoreTournaments').addEventListener('click',()=>more('tournaments'));load();
})();
