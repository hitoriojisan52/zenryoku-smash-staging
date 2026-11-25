(function(w){
 'use strict';
 const $=id=>document.getElementById('d1OperationLog'+id),open=$('Open'),dlg=$('Dialog');if(!open||!dlg)return;
 const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 let allowed=false,users=[],chosen=null,cursor=null,epoch=0,busy=false;
 const status=(kind,text)=>{$('Status').className='stage-system-message stage-system-message--'+kind;$('Status').textContent=text;};
 const time=t=>t?w.SMDate.dateTimeJst(t,true):'未記録';
 function clear(){epoch++;users=[];chosen=null;cursor=null;busy=false;$('People').replaceChildren();$('Records').replaceChildren();$('Search').value='';$('Users').hidden=false;$('Detail').hidden=true;$('Next').hidden=true;status('neutral','');}
 function renderUsers(){const list=$('People'),key=$('Search').value.normalize('NFKC').replace(/\s/g,'');list.replaceChildren();const found=users.filter(u=>u.name.normalize('NFKC').includes(key));
  for(const u of found){const b=node('button','btn-outline native-log-user');b.type='button';b.append(node('strong','',u.name),node('span','', '　'+u.role+'　最終操作：'+time(u.lastAt)));b.onclick=()=>showPerson(u);list.append(b);}
  if(!found.length)list.append(node('p','','対象の利用者はいません。'));
 }
 async function loadUsers(){const seq=++epoch;busy=true;status('processing','利用者一覧を読み込んでいます…');
  try{const v=await w.SMD1Transport.call('/api/developer/log-users',{});if(seq!==epoch||!dlg.open)return;if(!Array.isArray(v?.users))throw Error('invalid');users=v.users;renderUsers();status('neutral','');}
  catch{if(seq===epoch){users=[];$('People').replaceChildren();status('error','❌ 利用者一覧を取得できませんでした。閉じて開き直してください。');}}
  finally{if(seq===epoch)busy=false;}
 }
 async function loadHistory(first){if(!chosen||busy)return;const seq=++epoch;busy=true;$('Next').disabled=true;status('processing','操作履歴を読み込んでいます…');
  try{const v=await w.SMD1Transport.call('/api/developer/log-history',{memberId:chosen.memberId,before:first?null:cursor});if(seq!==epoch||!dlg.open)return;if(!Array.isArray(v?.records))throw Error('invalid');$('Person').textContent=v.name+'（'+v.role+'）';if(first)$('Records').replaceChildren();for(const r of v.records){const card=node('article','native-log-row');card.append(node('p','',time(r.at)),node('strong','',r.label));for(const line of r.detail||[])card.append(node('p','',line));$('Records').append(card);}if(first&&!v.records.length)$('Records').append(node('p','','記録された操作はありません。'));cursor=v.next||null;$('Next').hidden=!cursor;status('neutral','');}
  catch{if(seq===epoch){$('Records').replaceChildren();$('Next').hidden=true;status('error','❌ 操作履歴を取得できませんでした。利用者一覧に戻って確認してください。');}}
  finally{if(seq===epoch){busy=false;$('Next').disabled=false;}}
 }
 function showPerson(u){if(busy)return;chosen=u;cursor=null;$('Users').hidden=true;$('Detail').hidden=false;$('Records').replaceChildren();$('Person').textContent=u.name;$('Next').hidden=true;loadHistory(true);}
 $('Search').addEventListener('input',renderUsers);$('Back').onclick=()=>{epoch++;busy=false;chosen=null;cursor=null;$('Detail').hidden=true;$('Users').hidden=false;$('Records').replaceChildren();status('neutral','');};
 $('Next').onclick=()=>{if(cursor)loadHistory(false);};open.onclick=()=>{if(!allowed)return;clear();dlg.showModal();loadUsers();};$('Close').onclick=()=>dlg.close();dlg.addEventListener('close',clear);
 w.SMD1OperationLog=Object.freeze({setup(actor){allowed=actor?.developerAvailable===true;open.hidden=!allowed;open.disabled=!allowed;if(!allowed&&dlg.open)dlg.close();}});
})(window);