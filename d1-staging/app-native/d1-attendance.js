/* Standalone attendance card UI: one authenticated load, local selection, explicit per-date save. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id),form=$('attendanceForm'),cards=$('attendanceCards'),editor=$('attendanceEditor'),memo=$('attendanceMemo'),category=$('attendanceCategory'),save=$('attendanceSave'),reload=$('attendanceReload'),close=$('attendanceClose'),auth=$('attendanceAuth'),notice=$('attendanceStatus'),cancel=$('attendanceCancel');
 const choices={attend:$('attendanceAttend'),undecided:$('attendanceMaybe'),absent:$('attendanceAbsent')};
 const categoryLabels={member:'メンバー',student:'学生',duty:'当番担当',shuttle:'シャトル担当'};
 const labels={attend:'参加',undecided:'未定',absent:'欠席',unanswered:'未回答'};
 const call=(path,body)=>window.SMD1Transport.call('/api/'+path,body);
 let actor=null,practices=[],answers=[],today='',selected='',choice='',busy=false,uncertain=true,closed=false;
 const drafts=new Map(),headers=[];let openCard=null;
 let calendarMode=false,calendar=null,calendarMonth='',calendarMonths=[],calendarReceivedAt=0;
 const calendarToggle=$('attendanceCalendarToggle'),calendarSelect=$('attendanceCalendarMonth'),calendarPrev=$('attendanceCalendarPrev'),calendarNext=$('attendanceCalendarNext');
 const calendarSettings=$('attendanceCalendarSettings'),calendarDialog=$('attendanceCalendarDialog'),calendarRemember=$('attendanceCalendarRemember'),calendarApply=$('attendanceCalendarApply'),calendarDialogStatus=$('attendanceCalendarDialogStatus');
 const providers={google:'Googleカレンダー',apple:'Appleカレンダー',galaxy:'Galaxyカレンダー',other:'その他のカレンダー'};
 const providerButtons=Object.fromEntries(Object.keys(providers).map(k=>[k,$('attendanceCalendarProvider-'+k)]));
 const calendarPreferenceKey='zs-attendance-calendar-provider-v1',calendarLinks=[];
 let calendarRevision=0,dialogIntent=null,dialogProvider='',memoryPreference='',storageUnavailable=false,transferEpoch=0;
 // The authenticated BFF session is independent of this optional SDK preparation.
 // Do not await initialization in a user click or request LINE login.
 let preparedSdk=null,readySdk=null;
 function inCalendarClient(){
  try{if(window.liff?.isInClient?.())return true;}catch{}
  return /\bLine\//i.test(window.navigator?.userAgent||'');
 }
 function prepareCalendarSdk(){
  const sdk=window.liff,id=document.body?.dataset?.liffId;
  if(!sdk||preparedSdk===sdk||!inCalendarClient()||typeof sdk.init!=='function'||!/^\d{5,20}-[A-Za-z0-9]{6,40}$/.test(id||''))return;
  preparedSdk=sdk;
  try{Promise.resolve(sdk.init({liffId:id,withLoginOnExternalBrowser:false})).then(()=>{if(window.liff===sdk)readySdk=sdk;},()=>{});}catch{}
 }
 function calendarSdkReady(){return !!readySdk&&readySdk===window.liff&&typeof readySdk.openWindow==='function';}
 function hideCalendarFallback(){
  const a=$('attendanceCalendarFallback');a.hidden=true;a.href='';
 }
 function preference(){if(storageUnavailable)return memoryPreference;try{const v=window.localStorage.getItem(calendarPreferenceKey);return Object.hasOwn(providers,v)?v:'';}catch{return memoryPreference;}}
 function savePreference(v){memoryPreference=v;try{if(v)window.localStorage.setItem(calendarPreferenceKey,v);else window.localStorage.removeItem(calendarPreferenceKey);storageUnavailable=false;return true;}catch{storageUnavailable=true;return false;}}
 const setStatus=(kind,text)=>{notice.className='stage-system-message stage-system-message--'+kind;notice.textContent=text;notice.hidden=!text;};
 const answer=()=>answers.find(x=>x.practiceId===selected);
 const dateOk=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
 function urgentWarning(){
  const warning=$('attendanceUrgent'),last=new Date(today+'T00:00:00Z');last.setUTCDate(last.getUTCDate()+3);
  const end=last.toISOString().slice(0,10),pending=practices.filter(p=>p.date>=today&&p.date<=end&&answers.some(a=>a.practiceId===p.practiceId&&!a.registered));
  warning.textContent=pending.length?'開催日まで3日以内の未回答が'+pending.length+'件あります。':'';
  warning.hidden=pending.length===0;
 }
 const allowedCategories=()=>actor?.role==='duty'||actor?.role==='admin'?['member','student','duty','shuttle']:['member','student','shuttle'];
 function setCategory(value=''){const a=answer(),allowed=allowedCategories();category.replaceChildren();const append=(v,label,disabled=false)=>{const o=node('option','',label);o.value=v;o.disabled=disabled;o.hidden=v==='';category.append(o);};append('','',true);for(const v of allowed)append(v,categoryLabels[v]);if(a?.categoryLocked&&a.category==='duty'&&!allowed.includes('duty'))append('duty',categoryLabels.duty,true);category.value=value&&(allowed.includes(value)||a?.categoryLocked&&a.category===value)?value:'';}
 const categoryValid=a=>a?.categoryLocked?category.value===a.category:allowedCategories().includes(category.value);
 const node=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 function controls(){
  const a=answer(),blocked=busy||closed||uncertain||calendarMode||!a||a.locked;
  form.hidden=closed||!actor;$('attendanceNameRow').hidden=closed||!actor;
  for(const h of headers)h.disabled=busy||closed||uncertain;
  for(const [v,b] of Object.entries(choices)){b.disabled=blocked||(v==='undecided'&&!a?.canChooseUndecided);b.setAttribute('aria-pressed',String(v===choice));}
  if(openCard)openCard.className='attendance-card is-open'+(Object.hasOwn(choices,choice)?' choice-'+choice:'');
  memo.disabled=blocked;category.disabled=blocked||choice!=='attend'||a?.categoryLocked===true;$('attendanceCategoryHint').hidden=choice!=='attend'||!a?.categoryLocked;save.disabled=blocked||!Object.hasOwn(choices,choice)||(choice==='undecided'&&!a?.canChooseUndecided)||(choice==='attend'&&!categoryValid(a));cancel.disabled=busy||closed;
  reload.disabled=busy||closed;close.disabled=closed;auth.disabled=busy||closed;$('attendanceParticipants').disabled=busy||closed||uncertain||!actor;
  calendarToggle.disabled=busy||closed||!actor||(!calendarMode&&uncertain);calendarSelect.disabled=busy||closed||!calendarMode||!calendar;
  calendarPrev.disabled=calendarSelect.disabled||calendarMonths.indexOf(calendarMonth)<=0;calendarNext.disabled=calendarSelect.disabled||calendarMonths.indexOf(calendarMonth)>=calendarMonths.length-1;
  calendarSettings.hidden=!calendarMode;calendarSettings.disabled=calendarSelect.disabled||uncertain;
  for(const link of calendarLinks)link.disabled=busy||closed||uncertain||!calendarMode||!calendar;
 }
 function remember(){if(selected&&!uncertain&&!busy)drafts.set(selected,{choice,memo:memo.value,category:choice==='attend'?category.value:undefined});}
 function select(id){
  if(busy||closed||uncertain||calendarMode)return;
  remember();selected=selected===id?'':id;const a=answer(),d=drafts.get(selected);
  choice=d?.choice??(a?.registered?a.attendanceStatus:'');if(!Object.hasOwn(choices,choice))choice='';
  memo.value=d?.memo??a?.memo??'';setCategory(choice==='attend'?(d?.category??a?.category??'member'):'');memo.setCustomValidity('');render();readyStatus();
 }
 function render(){
  if(calendarMode){renderCalendar();return;}
  resetCalendarInteraction();
  calendarToggle.textContent='📅 日程確認';$('attendanceCalendarMonths').hidden=true;$('attendanceProgress').hidden=false;
  // Move the single editor out before rebuilding card headers; do not clone IDs or handlers.
  form.append(editor);editor.hidden=true;cards.replaceChildren();headers.length=0;openCard=null;
  if(!practices.some(p=>p.practiceId===selected))selected='';
  const count=answers.filter(a=>a.registered).length,maybe=answers.filter(a=>a.attendanceStatus==='undecided').length;
  $('attendanceSummary').textContent='📊 回答状況　'+count+'/'+practices.length+'件回答済み';
  $('attendanceProgress').max=Math.max(1,practices.length);$('attendanceProgress').value=count;
  $('attendanceUndecided').textContent=maybe?'未定が'+maybe+'件あります。開催日当日に欠席に変更されます。':'';
  $('attendanceUndecided').hidden=!maybe;
  $('attendanceName').textContent=actor?.name?actor.name+' さん':'';
  urgentWarning();
  for(const p of practices){
   const a=answers.find(x=>x.practiceId===p.practiceId),open=p.practiceId===selected;
   const card=node('section','attendance-card'+(open?' is-open':''));
   const head=node('button','attendance-card-header');head.type='button';head.setAttribute('aria-expanded',String(open));if(open)head.setAttribute('aria-controls','attendanceEditor');
   const top=node('div','attendance-card-top'),badge=node('span','attendance-badge '+a.attendanceStatus,labels[a.attendanceStatus]);
   top.append(node('strong','attendance-date','📅 '+window.SMDate.date(p.date)),badge,node('span','attendance-chevron',open?'⌃':'⌄'),node('span','attendance-detail attendance-time','🕒 '+p.startTime.replace(/^0/,'')+'～'+p.endTime.replace(/^0/,'')+'('+p.hours+'h)'));
   if(a.registered&&a.attendanceStatus==='attend'&&!open)top.append(node('span','participant-card-category attendance-category-token',categoryLabels[a.category]));
   head.append(top,node('span','attendance-detail','📍 '+p.place));
   if(p.remark)head.append(node('span','attendance-detail','📝 '+p.remark));
   if(a.memo&&!open)head.append(node('span','attendance-saved-memo','備考：'+a.memo));
   if(a.locked)head.append(node('span','attendance-hint','変更できない日程です'));
   head.addEventListener('click',()=>select(p.practiceId));headers.push(head);card.append(head);
   if(open){
    openCard=card;editor.hidden=false;
    $('attendanceTodayHint').hidden=a.canChooseUndecided;$('attendanceLocked').hidden=!a.locked;
    save.textContent=a.registered?'回答を変更する':'回答する';
    const first=a.reportedAt?window.SMDate.dateTimeJst(a.reportedAt,false):'未記録',latest=a.lastReportedAt?window.SMDate.dateTimeJst(a.lastReportedAt,false):first;
    $('attendanceLastDate').textContent=a.registered?'初回参加連絡：'+first+(first!==latest?'　最終連絡：'+latest:''):'';
    card.append(editor);
   }
   cards.append(card);
  }
  controls();
 }
 const calendarTitle='全力☆スマッシュ 練習';
 const icalTime=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
 const calendarTime=(p,t)=>icalTime(new Date(p.date+'T'+t+':00+09:00'));
 function googleCalendarUrl(p){
  const params={action:'TEMPLATE',text:calendarTitle,dates:calendarTime(p,p.startTime)+'/'+calendarTime(p,p.endTime),stz:'Asia/Tokyo',etz:'Asia/Tokyo',location:p.place,details:p.remark};
  return 'https://calendar.google.com/calendar/r/eventedit?'+Object.entries(params).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&');
 }
 const icalText=s=>s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
 function foldIcal(line){
  let out='',size=0;for(const c of line){const cp=c.codePointAt(0),n=cp<128?1:cp<2048?2:cp<65536?3:4;if(size+n>75){out+='\r\n ';size=1;}out+=c;size+=n;}return out;
 }
 function calendarFile(p){
  const uidHost=location.hostname;
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Zenryoku Smash//Attendance Calendar//JA','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:zenryoku-smash-'+p.date+'@'+uidHost,'DTSTAMP:'+icalTime(new Date()),'DTSTART:'+calendarTime(p,p.startTime),'DTEND:'+calendarTime(p,p.endTime),'SUMMARY:'+icalText(calendarTitle),'LOCATION:'+icalText(p.place),'DESCRIPTION:'+icalText(p.remark),'END:VEVENT','END:VCALENDAR'].map(foldIcal).join('\r\n')+'\r\n';
 }
 function dismissCalendarDialog(){dialogIntent=null;hideCalendarFallback();if(calendarDialog.open)calendarDialog.close();}
 function resetCalendarInteraction(){dismissCalendarDialog();calendarRevision++;transferEpoch++;calendarLinks.length=0;}
 function calendarReady(intent){
  if(!intent||closed||busy||uncertain||!actor||!calendarMode||!calendar||intent.revision!==calendarRevision)return false;
  if(!intent.p)return true;
  const now=Date.parse(calendar.asOf)+Math.max(0,Date.now()-calendarReceivedAt);
  if(Date.parse(intent.p.date+'T'+intent.p.endTime+':00+09:00')<=now){renderCalendar();return false;}
  return true;
 }
 function chooseProvider(v){
  dialogProvider=Object.hasOwn(providers,v)?v:'';
  for(const [k,b] of Object.entries(providerButtons))b.setAttribute('aria-pressed',String(k===dialogProvider));
  calendarApply.disabled=!dialogProvider&&(!!dialogIntent?.p||calendarRemember.checked);
 }
 function openCalendarDialog(intent,rememberOverride){
  if(!calendarReady(intent))return;
  transferEpoch++;dialogIntent=intent;const saved=preference();
  $('attendanceCalendarDialogTitle').textContent=intent.p?'📅 マイカレンダー連携':'⚙ 連携設定';
  $('attendanceCalendarEvent').hidden=!intent.p;
  $('attendanceCalendarEvent').textContent=intent.p?window.SMDate.date(intent.p.date)+' '+intent.p.startTime+'～'+intent.p.endTime+'\n'+intent.p.place+(intent.p.remark?'\n'+intent.p.remark:''):'';
  calendarRemember.checked=typeof rememberOverride==='boolean'?rememberOverride:(intent.p?true:!!saved);
  calendarApply.textContent=intent.p?'カレンダーに追加':'設定を保存';
  calendarDialogStatus.textContent='';calendarDialogStatus.hidden=true;$('attendanceCalendarExternal').hidden=true;hideCalendarFallback();
  chooseProvider(saved);if(!calendarDialog.open)calendarDialog.showModal();
 }
 function calendarDialogWarning(text){calendarDialogStatus.className='stage-system-message stage-system-message--warning';calendarDialogStatus.textContent=text;calendarDialogStatus.hidden=false;}
 function openCalendarExternal(){
  const sdk=window.liff;
  if(!inCalendarClient()||!calendarSdkReady())return false;
  // No event data, credentials or personal data in the external URL. Use the existing login entry.
  sdk.openWindow({url:location.origin+'/d1-app/liff/?entry=attendance',external:true});return true;
 }
 function showCalendarFallback(intent,provider,remember){
  if(!calendarReady(intent))return;
  openCalendarDialog(intent,remember);chooseProvider(provider);
  const a=$('attendanceCalendarFallback');
  a.href=provider==='google'?googleCalendarUrl(intent.p):location.origin+'/d1-app/liff/?entry=attendance';
  a.textContent=provider==='google'?'Googleカレンダーをブラウザで開く':'日程確認をブラウザで開く';
  a.hidden=false;
  calendarDialogWarning(provider==='google'?'LINEから直接カレンダーを開けませんでした。下のリンクから開いてください。開けない場合はLINEのメニューから外部ブラウザで開き直してください。':'LINEから外部ブラウザを直接開けませんでした。LINEのメニューから外部ブラウザで開き直すか、下のリンクから日程確認を開いてください。必要に応じて本人認証後、日程を選択してください。');
 }
 function transferCalendar(intent,provider,remember=preference()===provider){
  if(!calendarReady(intent)||!intent.p||!Object.hasOwn(providers,provider))return;
  const p=intent.p,sdk=window.liff,epoch=++transferEpoch;
  try{
   if(provider==='google'){
    const url=googleCalendarUrl(p);
    if(inCalendarClient()){if(calendarSdkReady())sdk.openWindow({url,external:true});else showCalendarFallback(intent,provider,remember);}
    else {const a=node('a','');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';a.click();}
    return;
   }
   const filename='zenryoku-smash-'+p.date+'.ics',data=calendarFile(p),nav=window.navigator;
   if(inCalendarClient()){
    if(typeof window.File==='function'&&typeof nav?.share==='function'&&typeof nav.canShare==='function'){
     const file=new window.File([data],filename,{type:'text/calendar'}),payload={files:[file]};
     if(nav.canShare(payload)){
      Promise.resolve(nav.share(payload)).catch(e=>{if(e?.name!=='AbortError'&&epoch===transferEpoch&&calendarReady(intent))showCalendarExternalOption(intent,provider,remember);});return;
     }
    }
    showCalendarExternalOption(intent,provider,remember);return;
   }
   const blob=new window.Blob([data],{type:'text/calendar;charset=utf-8'}),url=window.URL.createObjectURL(blob),a=node('a','');
   a.href=url;a.download=filename;document.body.append(a);
   try{a.click();}finally{a.remove();setTimeout(()=>window.URL.revokeObjectURL(url),60000);}
   setStatus('neutral','カレンダーファイルを開き、'+providers[provider]+'で予定を保存してください。');
  }catch{if(calendarReady(intent)){
   if(inCalendarClient()){if(provider==='google')showCalendarFallback(intent,provider,remember);else showCalendarExternalOption(intent,provider,remember);}
   else setStatus('warning',provider==='google'?'Googleカレンダーを開けませんでした。ブラウザで新しいタブを開けるか確認してください。':'カレンダーファイルを作成または開けませんでした。ブラウザのダウンロード設定を確認してください。');
  }}
 }
 function showCalendarExternalOption(intent,provider,remember){
  if(!calendarReady(intent))return;
  openCalendarDialog(intent,remember);chooseProvider(provider);
  calendarDialogWarning('LINE内ではカレンダーファイルを開けない場合があります。「外部ブラウザで開く」から日程確認を開き直し、必要に応じてLINE認証後、日程と連携先を選択してください。');
  $('attendanceCalendarExternal').hidden=false;
 }
 function calendarFinalRow(card,detail,p,ended){
  if(ended){card.append(detail);return;}
  const row=node('div','attendance-calendar-final-row'),link=node('button','attendance-calendar-link','📅 マイカレンダー連携'),intent={p,revision:calendarRevision};
  link.type='button';link.setAttribute('aria-label',window.SMDate.date(p.date)+' マイカレンダー連携');
  link.addEventListener('click',()=>{
   if(link.disabled||!calendarReady(intent))return;
   const saved=preference();if(saved)transferCalendar(intent,saved);else openCalendarDialog(intent);
  });
  calendarLinks.push(link);row.append(detail,link);card.append(row);
 }
 function renderCalendar(){
  resetCalendarInteraction();form.append(editor);editor.hidden=true;cards.replaceChildren();headers.length=0;openCard=null;
  $('attendanceSummary').textContent='📅 日程確認';calendarToggle.textContent='↩ 戻る';$('attendanceCalendarMonths').hidden=false;
  $('attendanceProgress').hidden=$('attendanceUrgent').hidden=$('attendanceUndecided').hidden=true;
  if(!calendar){calendarMonths=[];calendarSelect.replaceChildren();controls();return;}
  const now=Date.parse(calendar.asOf)+Math.max(0,Date.now()-calendarReceivedAt),currentMonth=new Date(now+9*3600000).toISOString().slice(0,7);
  const last=[calendar.schedules.at(-1)?.date.slice(0,7)||calendar.currentMonth,currentMonth].sort().at(-1);
  const monthNumber=v=>Number(v.slice(0,4))*12+Number(v.slice(5))-1;
  calendarMonths=[];for(let n=monthNumber(currentMonth);n<=monthNumber(last);n++)calendarMonths.push(String(Math.floor(n/12)).padStart(4,'0')+'-'+String(n%12+1).padStart(2,'0'));
  if(!calendarMonths.includes(calendarMonth))calendarMonth=calendarMonths[0];
  calendarSelect.replaceChildren(...calendarMonths.map(v=>{const o=node('option','',v.slice(0,4)+'年'+Number(v.slice(5))+'月');o.value=v;return o;}));calendarSelect.value=calendarMonth;
  const rows=calendar.schedules.filter(p=>p.date.slice(0,7)===calendarMonth);
  for(const p of rows){
   const ended=Date.parse(p.date+'T'+p.endTime+':00+09:00')<=now;
   const card=node('section','attendance-card attendance-calendar-card'+(ended?' is-ended':''));
   const top=node('div','attendance-card-top');top.append(node('strong','attendance-date','📅 '+window.SMDate.date(p.date)));
   if(ended)top.append(node('span','attendance-badge ended','終了'));
   top.append(node('span','attendance-detail attendance-time','🕒 '+p.startTime.replace(/^0/,'')+'～'+p.endTime.replace(/^0/,'')+'('+p.hours+'h)'));
   card.append(top);
   const place=node('span','attendance-detail','📍 '+p.place);
   if(p.remark){card.append(place);calendarFinalRow(card,node('span','attendance-detail','📝 '+p.remark),p,ended);}
   else calendarFinalRow(card,place,p,ended);
   cards.append(card);
  }
  if(!rows.length)cards.append(node('p','attendance-hint','対象月の練習日程はありません。'));
  controls();
 }
 async function loadCalendar(){
  if(busy||closed||!calendarMode)return;busy=true;calendar=null;renderCalendar();setStatus('processing','練習日程を読み込んでいます…');
  try{
   const r=await call('attendance/schedule');if(closed)return;
   const time=v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
   if(r?.readOnly!==true||!dateOk(r.currentMonth+'-01')||!Number.isFinite(Date.parse(r.asOf))||!Array.isArray(r.schedules))throw Error('invalid schedule');
   const seen=new Set();for(const p of r.schedules){if(!dateOk(p.date)||p.date.slice(0,7)<r.currentMonth||seen.has(p.date)||!time(p.startTime)||!time(p.endTime)||p.startTime>=p.endTime||![2,3,4].includes(p.hours)||typeof p.place!=='string'||typeof p.remark!=='string')throw Error('invalid schedule');seen.add(p.date);}
   calendar={...r,schedules:r.schedules.slice().sort((a,b)=>a.date.localeCompare(b.date)||a.startTime.localeCompare(b.startTime))};calendarReceivedAt=Date.now();renderCalendar();setStatus('neutral','');
  }catch(e){if(!closed){if([401,403].includes(e?.status)){uncertain=true;auth.hidden=e.status!==401;}setStatus('error','練習日程を取得できませんでした。「更新」で確認してください。');}}
  finally{busy=false;controls();}
 }
 function toggleCalendar(){
  if(busy||closed||!actor||(!calendarMode&&uncertain))return;
  if(calendarMode){calendarMode=false;render();if(!uncertain)readyStatus();else setStatus('warning','参加連絡の状態を確認するため「更新」を押してください。');return;}
  remember();calendarMode=true;calendarMonth='';if(calendar){renderCalendar();setStatus('neutral','');}else return loadCalendar();
 }
 function moveCalendar(step){
  if(calendarSelect.disabled)return;const next=calendarMonths[calendarMonths.indexOf(calendarMonth)+step];if(next){calendarMonth=next;renderCalendar();}
 }
 function readyStatus(success=false){
  if(!practices.length)setStatus('neutral','受付中の練習日程がありません');
  else if(success)setStatus('success','参加連絡を保存しました');
  else setStatus('neutral','');
 }
 async function read(){
  const user=await call('session');if(closed)return;
  if(user?.participationAvailable!==true||!['member','duty','admin'].includes(user.role)||!user.memberId)throw Error('利用権限を確認できません');
  const result=await call('attendance/mine');if(closed)return;
  if(!Array.isArray(result?.practices)||!Array.isArray(result.answers)||typeof result.memberName!=='string'||!dateOk(result.today))throw Error('参加連絡の取得結果を確認できません');
  const ids=new Set(),seen=new Set();
  for(const p of result.practices){if(typeof p.practiceId!=='string'||!p.practiceId||ids.has(p.practiceId)||!dateOk(p.date)||![2,3,4].includes(p.hours)||typeof p.startTime!=='string'||typeof p.endTime!=='string'||typeof p.place!=='string')throw Error('日程を確認できません');ids.add(p.practiceId);}
  for(const a of result.answers){if(!ids.has(a.practiceId)||seen.has(a.practiceId)||typeof a.attending!=='boolean'||typeof a.registered!=='boolean'||typeof a.locked!=='boolean'||typeof a.memo!=='string'||!Object.hasOwn(categoryLabels,a.category)||typeof a.categoryLocked!=='boolean'||typeof a.canChooseUndecided!=='boolean'||!Object.hasOwn(labels,a.attendanceStatus)||a.registered!==(a.attendanceStatus!=='unanswered')||a.registered!==(a.version!==null)||!(a.version===null||Number.isSafeInteger(a.version)&&a.version>=0)||a.registered&&a.attending!==(a.attendanceStatus==='attend'))throw Error('参加連絡の版番号または日程を確認できません');seen.add(a.practiceId);}
  if(ids.size!==seen.size)throw Error('参加連絡の取得結果を確認できません');
  actor={...user,name:result.memberName};practices=result.practices.slice().sort((a,b)=>a.date.localeCompare(b.date)||a.startTime.localeCompare(b.startTime)||a.practiceId.localeCompare(b.practiceId));answers=result.answers;if(today&&today!==result.today)calendar=null;today=result.today;uncertain=false;auth.hidden=true;selected='';drafts.clear();render();
 }
 function failed(e,saving,committed=false){
  if(closed)return;uncertain=true;auth.hidden=e?.status!==401;
  const item=window.SMD1Errors?.details(e,'ATTENDANCE');
  const rejected=saving&&!committed?window.SMD1Errors?.rejectedMessage(e):'';
  setStatus('error',committed?'参加連絡は保存済みですが一覧の更新に失敗しました。再送せず「更新」で確認してください。':saving?(rejected?rejected+' 「更新」で最新の状態を確認してください。':'送信結果を確認できません。「更新」で最新の連絡を確認してください。再送は行わないでください。'):item?.message||'参加連絡を取得できませんでした。「更新」またはLINEから開き直してください。');
 }
 async function load(){
  if(busy||closed)return;busy=true;uncertain=true;controls();setStatus('processing','本人の参加連絡を読み込んでいます…');
  try{await read();if(!closed)readyStatus();}catch(e){failed(e,false);}finally{busy=false;controls();}
 }
 async function submit(e){
  e.preventDefault();const a=answer();if(busy||closed||uncertain||calendarMode||!a||a.locked||!Object.hasOwn(choices,choice)||choice==='undecided'&&!a.canChooseUndecided)return;
  if(choice==='attend'&&!categoryValid(a))return;
  const value=memo.value.trim();if(value.length>200||/[\u0000-\u001f]/.test(value)){memo.setCustomValidity('備考を確認してください');memo.reportValidity();return;}
  const request={operationId:crypto.randomUUID(),practiceId:selected,attending:choice==='attend',attendanceStatus:choice,...(choice==='attend'?{category:category.value}:{}),memo:value,expectedVersion:a.version};
  let committed=false;busy=true;controls();setStatus('processing','参加連絡を保存しています…');
  try{
   const r=await call('attendance/submit',request);
   if(r?.operationId!==request.operationId||r.practiceId!==request.practiceId||r.participantId!==actor.memberId||r.version!==(request.expectedVersion===null?0:request.expectedVersion+1)||r.attendanceStatus!==request.attendanceStatus||(choice==='attend'&&r.category!==request.category)||typeof r.reportedAt!=='string')throw Error('結果不明');
   committed=true;if(closed)return;await read();if(!closed)readyStatus(true);
  }catch(e){failed(e,true,committed);}finally{busy=false;controls();}
 }
 async function closeScreen(){
  if(closed)return;closed=true;resetCalendarInteraction();drafts.clear();calendar=null;controls();notice.hidden=true;reload.hidden=true;$('attendanceNameRow').hidden=true;auth.hidden=true;$('attendanceClosed').hidden=false;
  try{const sdk=window.liff;if(sdk?.isInClient?.()){sdk.closeWindow();return;}}catch{}
  try{window.close();}catch{}
 }
 for(const [v,b] of Object.entries(choices))b.addEventListener('click',()=>{if(!b.disabled){const a=answer();if(v==='attend'&&choice!=='attend')setCategory(a?.category||'member');else if(v!=='attend')setCategory('');choice=v;controls();}});
 category.addEventListener('change',controls);
 memo.addEventListener('input',()=>memo.setCustomValidity(''));
 cancel.addEventListener('click',()=>{if(!busy&&!closed){drafts.delete(selected);selected='';render();readyStatus();}});
 $('attendanceParticipants').addEventListener('click',()=>{if(!busy&&!closed&&!uncertain&&actor)window.SMD1ParticipantView?.open();});
 calendarSettings.addEventListener('click',()=>{if(!calendarSettings.disabled)openCalendarDialog({p:null,revision:calendarRevision});});
 for(const [v,b] of Object.entries(providerButtons))b.addEventListener('click',()=>{if(calendarDialog.open&&calendarReady(dialogIntent)){chooseProvider(v);$('attendanceCalendarExternal').hidden=true;calendarDialogStatus.hidden=true;hideCalendarFallback();}});
 calendarRemember.addEventListener('change',()=>chooseProvider(dialogProvider));
 $('attendanceCalendarDialogClose').addEventListener('click',dismissCalendarDialog);
 calendarDialog.addEventListener('cancel',e=>{e.preventDefault();dismissCalendarDialog();});
 calendarApply.addEventListener('click',()=>{
  const intent=dialogIntent;if(!calendarDialog.open||calendarApply.disabled||!calendarReady(intent))return;
  const v=dialogProvider,remember=calendarRemember.checked,stored=savePreference(remember?v:'');
  dismissCalendarDialog();
  if(intent.p)transferCalendar(intent,v,remember);
  else setStatus(stored?'success':'warning',stored?'カレンダー連携設定を保存しました。':'このブラウザでは連携先を永続保存できません。画面を閉じるまで有効です。');
  if(intent.p&&!stored)setStatus('warning','このブラウザでは連携先を永続保存できません。画面を閉じるまで有効です。');
 });
 $('attendanceCalendarExternal').addEventListener('click',()=>{
  if(!calendarDialog.open||!calendarReady(dialogIntent)||$('attendanceCalendarExternal').hidden)return;
  const intent=dialogIntent,provider=dialogProvider,remember=calendarRemember.checked;
  try{if(openCalendarExternal())dismissCalendarDialog();else showCalendarFallback(intent,provider,remember);}catch{showCalendarFallback(intent,provider,remember);}
 });
 $('attendanceCalendarFallback').addEventListener('click',e=>{
  if(!calendarDialog.open||$('attendanceCalendarFallback').hidden||!calendarReady(dialogIntent)||!dialogIntent.p||!Object.hasOwn(providers,dialogProvider))e.preventDefault();
 });
 // The SDK is async: initialize immediately if loaded, otherwise on its load event.
 document.querySelector?.('script[src="https://static.line-scdn.net/liff/edge/2/sdk.js"]')?.addEventListener('load',prepareCalendarSdk,{once:true});
 prepareCalendarSdk();
 calendarToggle.addEventListener('click',toggleCalendar);calendarSelect.addEventListener('change',()=>{if(!calendarSelect.disabled&&calendarMonths.includes(calendarSelect.value)){calendarMonth=calendarSelect.value;renderCalendar();}});calendarPrev.addEventListener('click',()=>moveCalendar(-1));calendarNext.addEventListener('click',()=>moveCalendar(1));
 form.addEventListener('submit',submit);reload.addEventListener('click',()=>calendarMode?loadCalendar():load());close.addEventListener('click',closeScreen);
 auth.addEventListener('click',()=>{if(!busy&&!closed)location.replace('/d1-app/liff/?entry=attendance');});
 load();
})();