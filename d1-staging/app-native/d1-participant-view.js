(function(){
 'use strict';
 const $=id=>document.getElementById('participantView'+id),categories={member:'メンバー',student:'学生',visitor:'ビジター',duty:'当番担当',shuttle:'シャトル担当'},labels={attend:'参加',undecided:'未定',absent:'欠席'};
 const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
 let people=[],filter='all',epoch=0,closed=false;
 const status=(kind,text)=>{$('Status').className='stage-system-message stage-system-message--'+kind;$('Status').textContent=text;};
 function render(){const tabs=$('Tabs'),cards=$('Cards');tabs.replaceChildren();cards.replaceChildren();
  for(const [v,label] of [['all','全件'],...Object.entries(labels)]){const b=node('button','native-filter-tab',label+' '+(v==='all'?people.length:people.filter(p=>p.attendanceStatus===v).length));b.type='button';b.setAttribute('aria-pressed',String(v===filter));b.onclick=()=>{filter=v;render();};tabs.append(b);}
  const visible=people.filter(p=>filter==='all'||p.attendanceStatus===filter);
  if(!visible.length){cards.append(node('p','stage-system-message stage-system-message--neutral','該当する回答はありません。'));return;}
  for(const p of visible){const card=node('article','participant-card-item visitor-review-card'),head=node('div','participant-card-title'),who=node('span','participant-card-person');who.append(node('span','participant-card-name',(p.number?p.number+'. ':'')+p.name),node('span','participant-card-category',categories[p.category]));head.append(who,node('span','participant-card-attendance '+(p.attendanceStatus==='attend'?'is-attending':p.attendanceStatus==='undecided'?'is-undecided':'is-absent'),labels[p.attendanceStatus]));card.append(head);if(p.memo)card.append(node('p','participant-card-memo','📝 '+p.memo));cards.append(card);}
 }
 async function load(){if(closed)return;const id=++epoch,selected=$('Date').value;$('Date').disabled=true;$('Refresh').disabled=true;$('Tabs').replaceChildren();$('Cards').replaceChildren();people=[];status('processing','参加者一覧を読み込んでいます…');
  try{const v=await window.SMD1Transport.call('/api/participant/view',{practiceId:selected});if(closed||id!==epoch)return;
   if(v?.readOnly!==true||!Array.isArray(v.practices)||!Array.isArray(v.participants)||v.participants.some(p=>typeof p.name!=='string'||!Object.hasOwn(labels,p.attendanceStatus)||!Object.hasOwn(categories,p.category)))throw Error('invalid');
   const options=v.practices.map(p=>new Option(window.SMDate.practiceLabel(p),p.practiceId));if(!v.practiceId)options.unshift(new Option(options.length?'日程を選択してください':'開催日程がありません',''));$('Date').replaceChildren(...options);$('Date').value=v.practiceId;people=v.participants;status('neutral','');render();$('Date').disabled=!v.practices.length;
  }catch{if(!closed&&id===epoch){status('error','❌ 参加者一覧を取得できませんでした。更新してください。');$('Date').disabled=true;}}
  finally{if(!closed&&id===epoch)$('Refresh').disabled=false;}
 }
 $('Date').addEventListener('change',load);$('Refresh').addEventListener('click',load);$('Close').addEventListener('click',()=>{closed=true;epoch++;people=[];$('Content').hidden=true;$('Status').hidden=true;$('Closed').hidden=false;try{if(window.liff?.isInClient?.()){window.liff.closeWindow();return;}}catch{}try{window.close();}catch{}});load();
})();