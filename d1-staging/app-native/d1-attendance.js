/* Independent attendance; reuse the native participation transport/journal. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id),form=$('attendanceForm'),practice=$('attendancePractice'),attending=$('attendanceAttending'),memo=$('attendanceMemo'),save=$('attendanceSave'),reload=$('attendanceReload'),close=$('attendanceClose'),auth=$('attendanceAuth'),notice=$('attendanceStatus');
 const call=(path,body)=>window.SMD1Transport.call('/api/'+path,body);
 let actor=null,practices=[],answers=[],selected='',busy=false,uncertain=true,closed=false;
 const setStatus=(kind,text)=>{notice.className='stage-system-message stage-system-message--'+kind;notice.textContent=text;notice.hidden=!text;};
 const answer=()=>answers.find(x=>x.practiceId===selected);
 function controls(){
  const a=answer(),blocked=busy||closed||uncertain||!a||a.locked;
  form.hidden=closed||!actor||!practices.length;
  practice.disabled=busy||closed||uncertain;attending.disabled=blocked;memo.disabled=blocked;save.disabled=blocked;
  reload.disabled=busy||closed;close.disabled=busy||closed;auth.disabled=busy||closed;
 }
 function render(){
  practice.replaceChildren(...practices.map(p=>new Option(window.SMDate.date(p.date)+'　'+(p.place||'開催場所未登録')+'　'+p.startTime+'～'+p.endTime,p.practiceId)));
  selected=practices.some(p=>p.practiceId===selected)?selected:practices[0]?.practiceId||'';
  practice.value=selected;const a=answer();
  attending.value=a?.attending===false?'absent':'attend';memo.value=a?.memo||'';
  const first=a?.reportedAt?window.SMDate.dateTimeJst(a.reportedAt,false):'未記録',latest=a?.lastReportedAt?window.SMDate.dateTimeJst(a.lastReportedAt,false):'未記録';
  $('attendanceLastDate').textContent='初回参加連絡：'+first+(first!==latest?'　最終連絡：'+latest:'');
  $('attendanceName').textContent=actor?.name?'氏名：'+actor.name:'';controls();
 }
 function readyStatus(success=false){
  if(!practices.length)setStatus('neutral','受付中の練習日程がありません');
  else if(answer()?.locked)setStatus('warning','この日程は対戦表作成済み、または収支確定済み等のため変更できません');
  else if(success)setStatus('success','参加連絡を送信しました');
  else setStatus('neutral','');
 }
 async function read(){
  const user=await call('session');
  if(user?.participationAvailable!==true||!['member','duty','admin'].includes(user.role)||!user.memberId)throw Error('利用権限を確認できません');
  const result=await call('attendance/mine');
  if(!Array.isArray(result?.practices)||!Array.isArray(result.answers)||typeof result.memberName!=='string')throw Error('参加連絡の取得結果を確認できません');
  const ids=new Set(),seen=new Set();
  for(const p of result.practices){if(typeof p.practiceId!=='string'||!p.practiceId||ids.has(p.practiceId)||typeof p.date!=='string'||typeof p.startTime!=='string'||typeof p.endTime!=='string')throw Error('日程を確認できません');ids.add(p.practiceId);}
  for(const a of result.answers){if(!ids.has(a.practiceId)||seen.has(a.practiceId)||typeof a.attending!=='boolean'||typeof a.locked!=='boolean'||typeof a.memo!=='string'||!(a.version===null||Number.isSafeInteger(a.version)&&a.version>=0))throw Error('参加連絡の版番号または日程を確認できません');seen.add(a.practiceId);}
  if(ids.size!==seen.size)throw Error('参加連絡の取得結果を確認できません');
  actor={...user,name:result.memberName};practices=result.practices;answers=result.answers;uncertain=false;auth.hidden=true;render();
 }
 function failed(e,saving){
  uncertain=true;auth.hidden=e?.status!==401;
  setStatus('error',saving?'送信結果を確認できません。「更新」で最新の連絡を確認してください。再送は行わないでください。':e?.code==='D1_OPERATION_UNKNOWN'?'前回の送信結果を確認できません。再送せず「更新」で確認してください。':'参加連絡を取得できませんでした。「更新」またはLINEから開き直してください。');
 }
 async function load(){
  if(busy||closed)return;busy=true;uncertain=true;controls();setStatus('processing','本人の参加連絡を読み込んでいます…');
  try{await read();readyStatus();}catch(e){failed(e,false);}finally{busy=false;controls();}
 }
 async function submit(e){
  e.preventDefault();const a=answer();if(busy||closed||uncertain||!a||a.locked)return;
  const value=memo.value.trim();if(value.length>200||/[\u0000-\u001f]/.test(value)){setStatus('error','備考を確認してください');return;}
  const request={operationId:crypto.randomUUID(),practiceId:selected,attending:attending.value==='attend',memo:value,expectedVersion:a.version};
  busy=true;controls();setStatus('processing','参加連絡を保存しています…');
  try{
   const r=await call('attendance/submit',request);
   if(r?.operationId!==request.operationId||r.practiceId!==request.practiceId||r.participantId!==actor.memberId||r.version!==(a.version===null?0:a.version+1)||typeof r.reportedAt!=='string')throw Error('結果不明');
   await read();readyStatus(true);
  }catch(e){failed(e,true);}finally{busy=false;controls();}
 }
 async function closeScreen(){
  if(busy||closed)return;
  closed=true;controls();form.hidden=true;notice.hidden=true;reload.hidden=true;auth.hidden=true;$('attendanceClosed').hidden=false;
  // Never return to the management home, even if external browser cannot close.
  try{
   const sdk=window.liff;
   if(sdk?.isInClient?.()){
    let timer;try{await Promise.race([sdk.init({liffId:document.body.dataset.liffId,withLoginOnExternalBrowser:false}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error()),5000);})]);}finally{clearTimeout(timer);}
    if(sdk.isInClient()){sdk.closeWindow();return;}
   }
  }catch{}
  try{window.close();}catch{}
 }
 practice.addEventListener('change',()=>{if(busy||closed||uncertain)return;selected=practice.value;render();readyStatus();});
 form.addEventListener('submit',submit);reload.addEventListener('click',load);close.addEventListener('click',closeScreen);
 auth.addEventListener('click',()=>{if(!busy&&!closed)location.replace('/d1-app/liff/?entry=attendance');});
 load();
})();
