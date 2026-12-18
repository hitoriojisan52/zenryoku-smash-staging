/* Participant management add mode. Reuses the guarded attendance proxy form. */
(function(w){
 'use strict';
 const $=id=>document.getElementById(id),open=$('d1ProxyAttendanceOpen'),dlg=$('participantDialog'),panel=$('d1ProxyAttendancePanel');
 if(!open||!dlg||!panel)return;
 const prefix='d1ProxyAttendance',search=$('participantTabsSearch'),kana=$('participantTabsKana'),tabs=$('participantTabs'),cards=$('participantCards'),list=$(prefix+'Cards'),status=$(prefix+'Status'),form=$(prefix+'Form'),category=$(prefix+'Category'),memo=$(prefix+'Memo'),save=$(prefix+'Save'),close=$('participantClose'),pick=$('participantPractice'),refresh=$('participantReload'),confirm=$(prefix+'Confirm');
 const choices=[...form.querySelectorAll('[data-proxy-choice]')],labels={attend:'参加',undecided:'未定',absent:'欠席'},cats={member:'メンバー',student:'学生',duty:'当番担当',shuttle:'シャトル担当'};
 let allowed=false,active=false,busy=false,data=null,selected='',choice='',pending=null,current='',priorRefresh=null,reloadAnswered=null,refreshNeeded=false,candidateRead=null;
 const call=(path,body)=>w.SMD1Transport.call(path==='add'?'/api/participant/add':'/api/participant/add-candidates',body);
 const node=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
 function message(kind,text){status.className='stage-system-message stage-system-message--'+kind;status.textContent=text;status.hidden=!text;}
 const target=()=>data?.members.find(m=>m.memberId===selected);
 const practice=()=>data?.practices.find(p=>p.practiceId===current);
 function controls(){
  if(active){refresh.disabled=busy;close.disabled=busy;pick.disabled=busy||pick.options.length<=1;search.disabled=busy||!data?.practiceId;open.disabled=busy;for(const b of tabs.children)b.disabled=busy;}
  const member=target(),blocked=busy||!allowed||!member||!practice();
  for(const b of choices){const v=b.dataset.proxyChoice;b.disabled=blocked||v==='undecided'&&!data?.canChooseUndecided;b.setAttribute('aria-pressed',String(v===choice));}
  category.disabled=blocked||choice!=='attend';$(prefix+'CategoryRow').hidden=choice!=='attend';memo.disabled=blocked;$(prefix+'Cancel').disabled=blocked;
  save.disabled=blocked||!Object.hasOwn(labels,choice)||choice==='undecided'&&!data?.canChooseUndecided||choice==='attend'&&!Object.hasOwn(cats,category.value);
  for(const b of list.querySelectorAll('.native-proxy-card-toggle'))b.disabled=busy||!allowed;
 }
 function clearSelection(){selected='';choice='';memo.value='';category.replaceChildren();form.hidden=true;panel.append(form);}
 const normalized=v=>String(v||'').normalize('NFKC').replace(/\s/gu,'').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)).toLocaleLowerCase('ja');
 function render(){
  if(!active)return;
  panel.append(form);list.replaceChildren();
  const members=data?.members||[],term=normalized(search.value),filter=w.SMD1LocalUI.memberKana,key=kana.dataset.kana||'全',visible=members.filter(m=>(key==='全'||filter.group(m.nameKana)===key)&&(!term||[m.name,m.nameKana].some(x=>normalized(x).includes(term))));
  kana.replaceChildren();for(const k of filter.keys){const b=node('button','btn-outline',k);b.type='button';b.disabled=busy;b.setAttribute('aria-label',k==='全'?'全件':k==='他'?'カナ未登録・その他':k+'行');b.setAttribute('aria-pressed',String(k===key));b.addEventListener('click',()=>{kana.dataset.kana=k;render();});kana.append(b);}
  if(selected&&!visible.some(m=>m.memberId===selected))clearSelection();
  if(data?.practiceId&&!visible.length)list.append(node('p','native-entry-description',term?'該当するメンバーはいません。':'未回答メンバーはいません。'));
  for(const m of visible){
   const card=node('article','participant-card-item'),toggle=node('button','native-proxy-card-toggle'),names=node('span','participant-card-name-group');
   toggle.type='button';toggle.setAttribute('aria-expanded',String(selected===m.memberId));
   names.append(node('strong','participant-card-name',m.name),node('small','participant-card-kana',m.nameKana||'カナ未登録'));
   toggle.append(names,node('span','attendance-chevron',selected===m.memberId?'▴':'▾'));card.append(toggle);list.append(card);
   toggle.addEventListener('click',()=>{if(busy||!allowed)return;if(selected===m.memberId){clearSelection();render();return;}clearSelection();selected=m.memberId;for(const id of ['member','student',...(m.canChooseDuty?['duty']:[]),'shuttle'])category.append(new Option(cats[id],id));category.value='member';message('neutral','');render();});
   if(selected===m.memberId){card.append(form);form.hidden=false;}
  }
  controls();
 }
 function valid(v,id){
  return v&&v.practiceId===id&&Array.isArray(v.practices)&&Array.isArray(v.members)&&typeof v.canChooseUndecided==='boolean'&&v.practices.every(p=>typeof p.practiceId==='string'&&typeof p.date==='string'&&Number.isSafeInteger(p.version)&&p.version>=0)&&new Set(v.practices.map(p=>p.practiceId)).size===v.practices.length&&(!id||v.practices.some(p=>p.practiceId===id))&&v.members.every(m=>typeof m.memberId==='string'&&typeof m.name==='string'&&typeof m.nameKana==='string'&&typeof m.canChooseDuty==='boolean')&&new Set(v.members.map(m=>m.memberId)).size===v.members.length;
 }
 function clearCandidates(){
  candidateRead=null;open.textContent='追加(—)';
 }
 function readCandidates(id){
  if(candidateRead?.id===id)return candidateRead.promise;
  const entry={id};candidateRead=entry;open.textContent='追加(…)';
  entry.promise=call('candidates',{practiceId:id}).then(v=>{
   if(!valid(v,id))throw Error('取得結果を確認できません');
   if(candidateRead===entry&&allowed&&current===id&&dlg.open)open.textContent='追加('+v.members.length+')';
   return v;
  }).catch(e=>{
   entry.failed=true;
   if(candidateRead===entry)open.textContent='追加(—)';
   throw e;
  });
  return entry.promise;
 }
 async function load(id='',afterSave=false,reuse=false){
  if(busy||!allowed||!active||!id)return;
  busy=true;data=null;if(!reuse||candidateRead?.failed)clearCandidates();clearSelection();render();message('processing','未回答メンバーを確認しています…');
  try{
   const v=await readCandidates(id);
   if(!allowed||!active||current!==id)return;
   data=v;
   message(afterSave||v.recovered?'success':'neutral',afterSave||v.recovered?'参加者を登録しました。':!v.practices.length?'受付中の日程はありません。':'');
  }catch(e){message(afterSave?'warning':'error',afterSave?'参加者は登録済みですが一覧の更新に失敗しました。更新してください。':w.SMD1Errors?.rejectedMessage(e)||'取得結果または登録結果を確認できません。再登録せず更新してください。');}
  finally{busy=false;close.disabled=false;render();}
 }
 function leave(repaint){
  active=false;data=null;clearSelection();message('neutral','');panel.hidden=true;cards.hidden=false;
  open.setAttribute('aria-pressed','false');if(repaint)priorRefresh?.();
 }
 open.addEventListener('click',()=>{
  if(!allowed||busy||open.disabled||!dlg.open)return;
  if(active){leave(true);return;}
  active=true;open.setAttribute('aria-pressed','true');panel.hidden=false;cards.hidden=true;
  for(const b of tabs.children)b.setAttribute('aria-pressed','false');
  search.oninput=render;void load(current,false,true);
 });
 dlg.addEventListener('cancel',e=>{if(active&&busy)e.preventDefault();});
 dlg.addEventListener('close',()=>{leave(false);clearCandidates();current='';pending=null;refreshNeeded=false;});
 refresh.addEventListener('click',()=>{if(active&&!busy)refreshNeeded=true;},true);
 tabs.addEventListener('click',e=>{if(active&&!busy&&e.target.closest('button')?.parentElement===tabs)leave(false);},true);
 for(const b of choices)b.addEventListener('click',()=>{if(!b.disabled){choice=b.dataset.proxyChoice;controls();}});
 category.addEventListener('change',controls);
 $(prefix+'Cancel').addEventListener('click',()=>{clearSelection();render();});
 form.addEventListener('submit',e=>{
  e.preventDefault();if(save.disabled||busy||!form.reportValidity())return;
  const p=practice(),m=target(),text=memo.value.trim();if(!p||!m||text.length>200||/[\u0000-\u001f]/.test(text)){message('error','備考・回答を確認してください。');return;}
  pending={practiceId:p.practiceId,practiceVersion:p.version,participantId:m.memberId,attendanceStatus:choice,category:choice==='attend'?category.value:'member',memo:text};
  $(prefix+'ConfirmText').textContent=w.SMDate.practiceLabel(p)+'\n'+m.name+'さんの回答を「'+labels[choice]+'」'+(choice==='attend'?'（'+cats[pending.category]+'）':'')+'として登録しますか？';
  confirm.showModal();
 });
 $(prefix+'ConfirmCancel').addEventListener('click',()=>confirm.close());
 confirm.addEventListener('close',()=>{pending=null;});
 $(prefix+'ConfirmOk').addEventListener('click',async()=>{
  if(!pending||busy||!allowed)return;const body={...pending,operationId:crypto.randomUUID()};pending=null;confirm.close();busy=true;controls();message('processing','参加者を登録しています…');
  try{const v=await call('add',body);if(v?.operationId!==body.operationId||v.participantId!==body.participantId||v.practiceId!==body.practiceId||v.version!==0||v.attendanceStatus!==body.attendanceStatus||v.category!==body.category)throw Error('結果不明');}
  catch(e){busy=false;data=null;clearCandidates();clearSelection();render();message('error',w.SMD1Errors?.rejectedMessage(e)||'登録結果が不明です。再登録せず更新してください。');return;}
  busy=false;await load(body.practiceId,true);
  try{await reloadAnswered?.(()=>active&&current===body.practiceId&&dlg.open);}catch{message('warning','登録済みです。回答一覧を更新できなかったため、更新してください。');}
 });
 w.SMD1ProxyAttendance=Object.freeze({
  setup(a){allowed=['admin','duty'].includes(a?.role)&&a?.participationAvailable===true;if(!allowed){if(confirm.open)confirm.close();leave(false);clearCandidates();open.disabled=true;}},
  invalidate:clearCandidates,
  sync(ctx){
   priorRefresh=ctx.refresh;reloadAnswered=ctx.reload;
   const id=ctx.practiceId,changed=id!==current;current=id;
   const selectable=allowed&&ctx.available&&!!id&&pick.selectedOptions.length>0;
   open.disabled=!selectable||busy;
   if(!selectable||changed)clearCandidates();
   if(!selectable&&active){leave(false);return false;}
   if(!active){if(selectable&&dlg.open)void readCandidates(id).catch(()=>{});return false;}
   cards.hidden=true;panel.hidden=false;search.oninput=render;
   // Keep the state tabs usable as an explicit exit from add mode.
   for(const b of tabs.children){b.setAttribute('aria-pressed','false');b.disabled=busy;}
   if(changed||refreshNeeded){refreshNeeded=false;void load(id);}else render();
   return true;
  }
 });
})(window);
