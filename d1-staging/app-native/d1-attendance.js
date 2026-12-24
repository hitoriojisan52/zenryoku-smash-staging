/* Standalone attendance card UI: one authenticated load, local selection, explicit per-date save. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id),form=$('attendanceForm'),cards=$('attendanceCards'),editor=$('attendanceEditor'),memo=$('attendanceMemo'),category=$('attendanceCategory'),save=$('attendanceSave'),reload=$('attendanceReload'),close=$('attendanceClose'),auth=$('attendanceAuth'),notice=$('attendanceStatus'),cancel=$('attendanceCancel');
 const choices={attend:$('attendanceAttend'),undecided:$('attendanceMaybe'),absent:$('attendanceAbsent')};
 const categoryLabels={member:'メンバー',student:'学生',duty:'当番担当',shuttle:'シャトル担当'};
 const labels={attend:'参加',undecided:'未定',absent:'欠席',unanswered:'未回答'};
 const call=(path,body)=>window.SMD1Transport.call('/api/'+path,body);
 let actor=null,practices=[],answers=[],today='',selected='',choice='',busy=false,uncertain=true,closed=false;
 const drafts=new Map(),headers=[];let openCard=null,initialRead=true;
 const focus=(()=>{try{const q=new URLSearchParams(window.location?.search||'');const id=q.get('practiceId');return q.getAll('practiceId').length===1&&/^PR-[A-Za-z0-9_-]{8,96}$/.test(id||'')?id:'';}catch{return '';}})();
 let calendarMode=false,calendar=null,calendarMonth='',calendarMonths=[],calendarReceivedAt=0;
 const calendarToggle=$('attendanceCalendarToggle'),calendarSelect=$('attendanceCalendarMonth'),calendarPrev=$('attendanceCalendarPrev'),calendarNext=$('attendanceCalendarNext');
 const calendarDialog=$('attendanceCalendarDialog'),calendarDialogStatus=$('attendanceCalendarDialogStatus'),calendarLinks=[];
 let calendarRevision=0,dialogIntent=null;
 // The authenticated BFF session is sufficient for the attendance screen.
 // Calendar-only SDK setup can perform LIFF redirects; never start it while
 // opening or updating attendance. Prepare only after the user selects the
 // calendar view, before the separate Google Calendar link click.
 let preparedSdk=null,readySdk=null;
 function inCalendarClient(){
  try{if(window.liff?.isInClient?.())return true;}catch{}
  return /\bLine\//i.test(window.navigator?.userAgent||'');
 }
 function prepareCalendarSdk(){
  if(!calendarMode||closed)return;
  const sdk=window.liff,id=document.body?.dataset?.liffId;
  if(!sdk||preparedSdk===sdk||!inCalendarClient()||typeof sdk.init!=='function'||!/^\d{5,20}-[A-Za-z0-9]{6,40}$/.test(id||''))return;
  preparedSdk=sdk;
  try{Promise.resolve(sdk.init({liffId:id,withLoginOnExternalBrowser:false})).then(()=>{if(window.liff===sdk)readySdk=sdk;},()=>{});}catch{}
 }
 function calendarSdkReady(){return !!readySdk&&readySdk===window.liff&&typeof readySdk.openWindow==='function';}
 function hideCalendarFallback(){
  const a=$('attendanceCalendarFallback');a.hidden=true;a.href='';
 }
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
 const feeText=(a,v)=>{const fee=a?.feeByCategory?.[v];return Number.isSafeInteger(fee)&&fee>0?'('+fee.toLocaleString('ja-JP')+'円)':'';};
 const categoryValid=a=>a?.categoryLocked?category.value===a.category:allowedCategories().includes(category.value);
 const node=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 function controls(){
  const a=answer(),blocked=busy||closed||uncertain||calendarMode||!a||a.locked;
  form.hidden=closed||!actor;$('attendanceNameRow').hidden=closed||!actor;
  for(const h of headers)h.disabled=busy||closed||uncertain;
  for(const [v,b] of Object.entries(choices)){b.disabled=blocked||(v==='undecided'&&!a?.canChooseUndecided);b.setAttribute('aria-pressed',String(v===choice));}
  if(openCard)openCard.className='attendance-card is-open'+(Object.hasOwn(choices,choice)?' choice-'+choice:'');
  memo.disabled=blocked;category.disabled=blocked||choice!=='attend'||a?.categoryLocked===true;$('attendanceCategoryHint').hidden=choice!=='attend'||!a?.categoryLocked;save.disabled=blocked||!Object.hasOwn(choices,choice)||(choice==='undecided'&&!a?.canChooseUndecided)||(choice==='attend'&&!categoryValid(a));cancel.disabled=busy||closed;
  const parking=$('attendanceParking'),parkingWanted=$('attendanceParkingWanted');
  if(parking&&parkingWanted){
   const visible=Boolean(a?.parking)&&choice==='attend',open=a?.parking?.open===true;
   parking.hidden=!visible;
   parkingWanted.disabled=blocked||!visible||!open;
   // Closed still disables the editor; the saved status badge is the only parking message.
  }
  const fee=$('attendanceFee');if(fee){fee.textContent=choice==='attend'&&categoryValid(a)?feeText(a,category.value):'';fee.hidden=!fee.textContent;}
  reload.disabled=busy||closed;close.disabled=closed;auth.disabled=busy||closed;$('attendanceParticipants').disabled=busy||closed||uncertain||!actor;
  calendarToggle.disabled=busy||closed||!actor||(!calendarMode&&uncertain);calendarSelect.disabled=busy||closed||!calendarMode||!calendar;
  calendarPrev.disabled=calendarSelect.disabled||calendarMonths.indexOf(calendarMonth)<=0;calendarNext.disabled=calendarSelect.disabled||calendarMonths.indexOf(calendarMonth)>=calendarMonths.length-1;
  for(const link of calendarLinks)link.disabled=busy||closed||uncertain||!calendarMode||!calendar;
 }
 function remember(){if(selected&&!uncertain&&!busy)drafts.set(selected,{choice,memo:memo.value,category:choice==='attend'?category.value:undefined,parkingWanted:$('attendanceParkingWanted')?.checked});}
 function select(id){
  if(busy||closed||uncertain||calendarMode)return;
  remember();selected=selected===id?'':id;const a=answer(),d=drafts.get(selected);
  choice=d?.choice??(a?.registered?a.attendanceStatus:'');if(!Object.hasOwn(choices,choice))choice='';
  memo.value=d?.memo??a?.memo??'';if($('attendanceParkingWanted'))$('attendanceParkingWanted').checked=d?.parkingWanted??a?.parking?.wanted??false;setCategory(choice==='attend'?(d?.category??a?.category??'member'):'');memo.setCustomValidity('');render();readyStatus();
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
   const details=node('span','attendance-card-info'),response=node('span','attendance-card-response');
   details.append(node('strong','attendance-date','📅 '+window.SMDate.date(p.date)),
    node('span','attendance-detail attendance-time','🕒 '+p.startTime.replace(/^0/,'')+'～'+p.endTime.replace(/^0/,'')+'('+p.hours+'h)'),
    node('span','attendance-detail','📍 '+p.place));
   if(a.attendanceStatus==='attend'&&a.parking?.wanted===true){
    const status=a.parking.displayStatus==='allowed'?'allowed':'pending';
    details.append(node('span','attendance-parking-badge '+status,status==='allowed'?'駐車場利用可':'駐車場調整中'));
   }
   if(p.remark)details.append(node('span','attendance-detail','📝 '+p.remark));
   if(a.memo&&!open)details.append(node('span','attendance-saved-memo','備考：'+a.memo));
   if(a.locked)details.append(node('span',a.participationLocked?'stage-system-message stage-system-message--warning attendance-lock-badge':'attendance-hint',a.participationLocked?'受付終了':'変更できない日程です'));
   response.append(node('span','attendance-badge '+a.attendanceStatus,labels[a.attendanceStatus]));
   if(a.registered&&a.attendanceStatus==='attend'){
    response.append(node('span','participant-card-category',categoryLabels[a.category]));
    const price=feeText(a,a.category);if(price)response.append(node('small','participation-fee',price));
   }
   head.append(details,response,node('span','attendance-chevron',open?'⌃':'⌄'));
   head.addEventListener('click',()=>select(p.practiceId));headers.push(head);card.append(head);
   if(open){
    openCard=card;editor.hidden=false;
    $('attendanceTodayHint').hidden=a.canChooseUndecided;$('attendanceLocked').hidden=!a.locked;
    $('attendanceLocked').textContent=a.participationLocked?'受付終了のため、参加連絡は変更できません。':'収支確定済み、または保存状況の確認が必要なため変更できません。';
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
 const googleTime=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
 const calendarTime=(p,t)=>googleTime(new Date(p.date+'T'+t+':00+09:00'));
 function googleCalendarUrl(p){
  const params={action:'TEMPLATE',text:calendarTitle,dates:calendarTime(p,p.startTime)+'/'+calendarTime(p,p.endTime),stz:'Asia/Tokyo',etz:'Asia/Tokyo',location:p.place,details:p.remark};
  return 'https://calendar.google.com/calendar/r/eventedit?'+Object.entries(params).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&');
 }
 function dismissCalendarDialog(){dialogIntent=null;hideCalendarFallback();if(calendarDialog.open)calendarDialog.close();}
 function resetCalendarInteraction(){dismissCalendarDialog();calendarRevision++;calendarLinks.length=0;}
 function calendarReady(intent){
  if(!intent?.p||closed||busy||uncertain||!actor||!calendarMode||!calendar||intent.revision!==calendarRevision)return false;
  const now=Date.parse(calendar.asOf)+Math.max(0,Date.now()-calendarReceivedAt);
  if(Date.parse(intent.p.date+'T'+intent.p.endTime+':00+09:00')<=now){renderCalendar();return false;}
  return true;
 }
 function showCalendarFallback(intent){
  if(!calendarReady(intent))return;
  dialogIntent=intent;
  const p=intent.p;
  $('attendanceCalendarEvent').textContent=window.SMDate.date(p.date)+' '+p.startTime+'～'+p.endTime+'\n'+p.place+(p.remark?'\n'+p.remark:'');
  const a=$('attendanceCalendarFallback');a.href=googleCalendarUrl(p);a.hidden=false;
  calendarDialogStatus.textContent='LINEから直接Googleカレンダーを開けませんでした。下のリンクから開いてください。開けない場合はLINEのメニューから外部ブラウザで開き直してください。';
  calendarDialogStatus.hidden=false;
  if(!calendarDialog.open)calendarDialog.showModal();
 }
 function transferCalendar(intent){
  if(!calendarReady(intent))return;
  const sdk=window.liff;
  try{
   const url=googleCalendarUrl(intent.p);
   if(inCalendarClient()){if(calendarSdkReady())sdk.openWindow({url,external:true});else showCalendarFallback(intent);}
   else {const a=node('a','');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';a.click();}
  }catch{if(calendarReady(intent)){
   if(inCalendarClient())showCalendarFallback(intent);
   else setStatus('warning','Googleカレンダーを開けませんでした。ブラウザで新しいタブを開けるか確認してください。');
  }}
 }
 function calendarFinalRow(card,detail,p,ended){
  if(ended){card.append(detail);return;}
  const row=node('div','attendance-calendar-final-row'),link=node('button','attendance-calendar-link','📅 Googleカレンダー連携'),intent={p,revision:calendarRevision};
  link.type='button';link.setAttribute('aria-label',window.SMDate.date(p.date)+' Googleカレンダー連携');
  link.addEventListener('click',()=>{
   if(link.disabled||!calendarReady(intent))return;
   transferCalendar(intent);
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
  remember();calendarMode=true;calendarMonth='';prepareCalendarSdk();if(calendar){renderCalendar();setStatus('neutral','');}else return loadCalendar();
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
  actor={...user,name:result.memberName};practices=result.practices.slice().sort((a,b)=>a.date.localeCompare(b.date)||a.startTime.localeCompare(b.startTime)||a.practiceId.localeCompare(b.practiceId));answers=result.answers;if(today&&today!==result.today)calendar=null;today=result.today;uncertain=false;auth.hidden=true;selected='';drafts.clear();
  if(initialRead&&ids.has(focus)){selected=focus;const a=answer();choice=a?.registered?a.attendanceStatus:'';if(!Object.hasOwn(choices,choice))choice='';memo.value=a?.memo??'';if($('attendanceParkingWanted'))$('attendanceParkingWanted').checked=a?.parking?.wanted??false;setCategory(choice==='attend'?(a?.category??'member'):'');memo.setCustomValidity('');}
  initialRead=false;render();if(selected)openCard?.scrollIntoView?.({block:'nearest'});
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
  const parkingWanted=$('attendanceParkingWanted'),parkingChange=a.parking&&parkingWanted&&!parkingWanted.disabled&&parkingWanted.checked!==a.parking.wanted?{parkingWanted:parkingWanted.checked}:{};
  const request={operationId:crypto.randomUUID(),practiceId:selected,...parkingChange,attending:choice==='attend',attendanceStatus:choice,...(choice==='attend'?{category:category.value}:{}),memo:value,expectedVersion:a.version};
  let committed=false;busy=true;controls();setStatus('processing','参加連絡を保存しています…');
  try{
   const r=await call('attendance/submit',request);
   if(r?.operationId!==request.operationId||r.practiceId!==request.practiceId||r.participantId!==actor.memberId||r.version!==(request.expectedVersion===null?0:request.expectedVersion+1)||r.attendanceStatus!==request.attendanceStatus||(choice==='attend'&&r.category!==request.category)||typeof r.reportedAt!=='string')throw Error('結果不明');
   committed=true;if(closed)return;await read();if(!closed)readyStatus(true);
  }catch(e){
   if(e?.detail==='PARTICIPATION_LOCKED'){uncertain=true;drafts.delete(selected);try{await read();if(!closed)setStatus('warning','受付終了のため、参加連絡は変更されませんでした。');}catch(error){failed(error,false);}}
   else failed(e,true,committed);
  }finally{busy=false;controls();}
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
 $('attendanceCalendarDialogClose').addEventListener('click',dismissCalendarDialog);
 calendarDialog.addEventListener('cancel',e=>{e.preventDefault();dismissCalendarDialog();});
 $('attendanceCalendarFallback').addEventListener('click',e=>{
  if(!calendarDialog.open||$('attendanceCalendarFallback').hidden||!calendarReady(dialogIntent))e.preventDefault();
 });
 // SDK may arrive before or after the calendar-view click. The guard above
 // keeps its load event inert on attendance itself; no extra login is needed.
 document.querySelector?.('script[src="https://static.line-scdn.net/liff/edge/2/sdk.js"]')?.addEventListener('load',prepareCalendarSdk,{once:true});
 calendarToggle.addEventListener('click',toggleCalendar);calendarSelect.addEventListener('change',()=>{if(!calendarSelect.disabled&&calendarMonths.includes(calendarSelect.value)){calendarMonth=calendarSelect.value;renderCalendar();}});calendarPrev.addEventListener('click',()=>moveCalendar(-1));calendarNext.addEventListener('click',()=>moveCalendar(1));
 form.addEventListener('submit',submit);reload.addEventListener('click',()=>calendarMode?loadCalendar():load());close.addEventListener('click',closeScreen);
 auth.addEventListener('click',()=>{if(!busy&&!closed)location.replace('/d1-app/liff/?entry=attendance'+(focus?'&practiceId='+encodeURIComponent(focus):''));});
 load();
})();