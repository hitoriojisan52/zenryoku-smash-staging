/* Dedicated, read-only LIFF roster. No registration/updated timestamps or IDs. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id),select=$('participantViewPractice'),refresh=$('participantViewRefresh'),tabs=$('participantViewTabs'),cards=$('participantViewCards'),status=$('participantViewStatus');
 let generation=0,closed=false,busy=false,people=[];
 const text=(tag,value,cls)=>{const n=document.createElement(tag);n.textContent=value;if(cls)n.className=cls;return n;};
 const message=(kind,value)=>{status.className='stage-system-message stage-system-message--'+kind;status.textContent=value;};
 const states={attend:'参加',undecided:'未定',absent:'欠席'},categories={member:'メンバー',student:'学生',visitor:'ビジター',duty:'当番担当',shuttle:'シャトル担当'};
 function render(){
  if(closed)return;cards.replaceChildren();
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
  if(busy||closed)return;busy=true;const epoch=++generation;refresh.disabled=select.disabled=true;cards.replaceChildren();tabs.replaceChildren();message('processing','参加者一覧を読み込んでいます…');
  try{const v=await window.SMD1Transport.call('/api/participant/view',{practiceId:select.value||''});
   if(closed||generation!==epoch)return;
   if(v?.readOnly!==true||!Array.isArray(v.practices)||!Array.isArray(v.participants)||v.participants.some(p=>!states[p.attendanceStatus]||!categories[p.category]||typeof p.name!=='string'))throw Error('invalid');
   const choices=v.practices.map(p=>new Option(window.SMDate.practiceLabel(p),p.practiceId));if(!v.practiceId)choices.unshift(new Option(choices.length?'日程を選択してください':'選択可能な開催日がありません',''));
   select.replaceChildren(...choices);select.value=v.practiceId;people=v.participants;render();message('neutral','');
  }catch(e){if(!closed&&epoch===generation){people=[];cards.replaceChildren();tabs.replaceChildren();message('error','❌ 参加者一覧を取得できませんでした。更新してください。');}}
  finally{if(!closed&&epoch===generation){busy=false;refresh.disabled=false;select.disabled=select.options.length===0;}}
 }
 refresh.addEventListener('click',load);select.addEventListener('change',load);
 $('participantViewClose').addEventListener('click',()=>{closed=true;generation++;people=[];cards.replaceChildren();tabs.replaceChildren();select.disabled=refresh.disabled=true;message('neutral','画面を閉じました。LINEから開き直してください。');try{if(window.liff?.isInClient?.())window.liff.closeWindow();else window.close();}catch{}});
 load();
})();
