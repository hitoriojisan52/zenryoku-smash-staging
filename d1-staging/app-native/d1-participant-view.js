/* Dedicated, read-only LIFF roster. No registration/updated timestamps or IDs. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id),select=$('participantViewPractice'),refresh=$('participantViewRefresh'),tabs=$('participantViewTabs'),cards=$('participantViewCards'),status=$('participantViewStatus');
 const attendance=$('attendancePageShell'),shell=$('participantViewShell'),embedded=!!attendance;
 let generation=0,closed=false,busy=false,people=[],opened=!embedded,scrollTop=0;
 const active=()=>opened&&!closed;
 const text=(tag,value,cls)=>{const n=document.createElement(tag);n.textContent=value;if(cls)n.className=cls;return n;};
 const message=(kind,value)=>{status.className='stage-system-message stage-system-message--'+kind;status.textContent=value;};
 const states={attend:'参加',undecided:'未定',absent:'欠席'},categories={member:'メンバー',student:'学生',visitor:'ビジター',duty:'当番担当',shuttle:'シャトル担当'};
 function render(){
  if(!active())return;cards.replaceChildren();
  const rows=window.SMD1LocalUI.filter(tabs,people,'attendanceStatus',[['all','全件'],['attend','参加'],['absent','欠席'],['undecided','未定']],render);
  if(!rows.length){cards.append(text('p','該当する回答はありません。'));return;}
  for(const p of rows){
   const card=text('article','','participant-card-item'),head=text('div','','participant-card-title');
   const who=text('span','','participant-card-person');
   const number=text('span',p.number?p.number+'.':'','participant-card-number'),nameGroup=text('span','','participant-card-name-group');
   nameGroup.append(text('span',p.name,'participant-card-name'),text('span',categories[p.category],'participant-card-category'));who.append(number,nameGroup);
   head.append(who,text('span',states[p.attendanceStatus],'participant-card-attendance is-'+({attend:'attending',undecided:'undecided',absent:'absent'}[p.attendanceStatus])));
   card.append(head);if(p.memo)card.append(text('div','📝 '+p.memo,'participant-card-memo'));cards.append(card);
  }
 }
 async function load(){
  if(busy||!active())return;busy=true;const epoch=++generation;refresh.disabled=select.disabled=true;cards.replaceChildren();tabs.replaceChildren();message('processing','参加者一覧を読み込んでいます…');
  try{const v=await window.SMD1Transport.call('/api/participant/view',{practiceId:select.value||''});
   if(!active()||generation!==epoch)return;
   if(v?.readOnly!==true||!Array.isArray(v.practices)||!Array.isArray(v.participants)||v.participants.some(p=>!states[p.attendanceStatus]||!categories[p.category]||typeof p.name!=='string'))throw Error('invalid');
   const choices=v.practices.map(p=>new Option(window.SMDate.practiceLabel(p),p.practiceId));if(!v.practiceId)choices.unshift(new Option(choices.length?'日程を選択してください':'選択可能な開催日がありません',''));
   select.replaceChildren(...choices);select.value=v.practiceId;people=v.participants;render();message('neutral','');
  }catch(e){if(active()&&epoch===generation){people=[];cards.replaceChildren();tabs.replaceChildren();message('error','参加者一覧を取得できませんでした。更新してください。');}}
  finally{if(active()&&epoch===generation){busy=false;refresh.disabled=false;select.disabled=select.options.length===0;}}
 }
 refresh.addEventListener('click',load);select.addEventListener('change',load);
 function openEmbedded(){
  if(!embedded||opened||$('attendanceParticipants').disabled)return;
  opened=true;scrollTop=window.scrollY;attendance.hidden=true;shell.hidden=false;
  select.replaceChildren();tabs.dataset.filter='all';window.scrollTo(0,0);$('participantViewClose').focus({preventScroll:true});load();
 }
 $('participantViewClose').addEventListener('click',()=>{
  if(!active())return;
  generation++;people=[];cards.replaceChildren();tabs.replaceChildren();select.disabled=refresh.disabled=true;busy=false;
  if(embedded){opened=false;select.replaceChildren();message('neutral','');shell.hidden=true;attendance.hidden=false;$('attendanceParticipants').focus({preventScroll:true});window.scrollTo(0,scrollTop);return;}
  closed=true;message('neutral','画面を閉じました。LINEから開き直してください。');try{if(window.liff?.isInClient?.())window.liff.closeWindow();else window.close();}catch{}
 });
 if(embedded)window.SMD1ParticipantView=Object.freeze({open:openEmbedded});else load();
})();
