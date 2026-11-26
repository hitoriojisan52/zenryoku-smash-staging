(function(w){
 'use strict';
 const $=id=>document.getElementById(id),open=$('d1TournamentOpen'),dialog=$('d1TournamentDialog');if(!open||!dialog)return;
 const key='zs-tournament-pending-v1',form=$('d1TournamentForm'),confirmBox=$('d1TournamentConfirm'),list=$('d1TournamentList'),year=$('d1TournamentYear'),section=$('d1TournamentFormSection'),summary=$('d1TournamentAdd');
 let actor=null,allowed=false,busy=false,epoch=0,data=null,mode='event',editing=null,command=null,retryBody=null;
 const el=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;};
 const btn=(text,cls,fn)=>{const n=el('button',text,cls);n.type='button';n.addEventListener('click',fn);return n;};
 const call=(route,body)=>w.SMD1Transport.call('/api/tournament/'+route,body);
 const status=(kind,text)=>{const p=$('d1TournamentStatus');p.className='stage-system-message stage-system-message--'+kind;p.textContent=text; p.hidden=!text;};
 const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const pending=()=>{const raw=localStorage.getItem(key);if(!raw)return null;const p=JSON.parse(raw);if(!p||typeof p.memberId!=='string'||!/^[-_a-zA-Z0-9]{12,100}$/.test(p.operationId)||!/^TE-[-_a-zA-Z0-9]{8,80}$/.test(p.eventId)||!Number.isSafeInteger(p.version)||typeof p.deleted!=='boolean')throw Error('journal');return p;};
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const matches=(p,v)=>v?.operationId===p.operationId&&v.eventId===p.eventId&&v.version===p.version&&v.deleted===p.deleted;
 const clear=p=>{if(!same(p,pending()))throw Error('journal');localStorage.removeItem(key);retryBody=null;};
 const busyState=value=>{busy=value;year.disabled=$('d1TournamentRefresh').disabled=value;summary.setAttribute('aria-disabled',String(value||!data||mode!=='event'||!allowed));$('d1TournamentSave').disabled=$('d1TournamentConfirmOk').disabled=value;for(const b of list.querySelectorAll('button'))b.disabled=value;};
 function resetForm(){editing=null;command=null;section.open=false;summary.textContent='新しい大会実績を登録';form.hidden=confirmBox.hidden=true;list.hidden=false;}
 function clearMessage(){status('neutral','');}
 function years(selected){const ys=[...new Set(data?.years||[])].sort((a,b)=>b-a);year.replaceChildren(...ys.map(v=>{const n=el('option',v+'年');n.value=String(v);return n;}),Object.assign(el('option','通算'),{value:'all'}));year.value=ys.includes(Number(selected))?selected:'all';}
 function render(){
  list.replaceChildren();if(!data)return;
  $('d1TournamentEvents').setAttribute('aria-pressed',String(mode==='event'));$('d1TournamentMembers').setAttribute('aria-pressed',String(mode==='member'));
  section.hidden=mode!=='event';summary.setAttribute('aria-disabled',String(busy||mode!=='event'));
  if(mode==='member'){for(const m of data.members){const row=el('article','','native-tournament-card');row.append(el('strong',m.name+(m.active?'':'（退会済み）')),el('p',m.count+'回'));list.append(row);}}
  else for(const e of data.events){const row=el('article','','native-tournament-card');row.append(el('p',w.SMDate?.date?.(e.date)||e.date),el('strong',e.name),el('p','大会当番担当：'+e.members.length+'名'),el('p',e.members.map(x=>x.name+(x.active?'':'（退会済み）')).join('・')));if(e.memo)row.append(el('p',e.memo));
   const actions=el('div','','modal-actions');actions.append(btn('削除','btn-danger',()=>ask({action:'delete',eventId:e.eventId,expectedVersion:e.version},'大会「'+e.name+'」を削除しますか？')),btn('修正','btn-blue',()=>edit(e)));row.append(actions);list.append(row);}
  if(!list.childNodes.length)list.append(el('p','対象の実績はありません。'));
 }
 async function reconcile(){
  const p=pending();if(!p)return true;
  if(p.memberId!==actor.memberId)throw Error('journal owner');
  const v=await call('lookup',{operationId:p.operationId});
  if(v?.found===true&&matches(p,v.result)){clear(p);return true;}
  // Never create a new operation after an unknown result. A retained exact
  // request may be replayed with the SAME operationId; no sensitive body is
  // persisted in the browser.
  if(v?.found===false&&retryBody&&retryBody.operationId===p.operationId){
   status('warning','保存結果を確認できません。同じ操作を再送できます。');
   list.replaceChildren(btn('同じ操作を再送','btn-blue',()=>void commit(retryBody,p)));return false;
  }
  status('warning','保存結果が不明です。再登録せず、更新で確認してください。');return false;
 }
 async function load(){
  if(!allowed||!dialog.open||busy)return;const n=++epoch,selected=year.value||'all';data=null;resetForm();section.hidden=true;list.replaceChildren();busyState(true);status('processing','大会当番担当実績を読み込んでいます…');
  try{if(!await reconcile())return;let v=await call('list',{year:selected==='all'?null:Number(selected)});if(n!==epoch||!allowed||!dialog.open)return;
   const valid=x=>Array.isArray(x?.events)&&Array.isArray(x.members)&&Array.isArray(x.available)&&Array.isArray(x.years)&&x.years.every(y=>Number.isSafeInteger(y)&&y>=2000&&y<=9999);
   if(!valid(v))throw Error('read');
   // A deletion of the final record in a selected year removes that year.
   // Reload the cumulative dataset rather than displaying old filtered data under 通算.
   if(selected!=='all'&&!v.years.includes(Number(selected))){v=await call('list',{year:null});if(n!==epoch||!allowed||!dialog.open)return;if(!valid(v))throw Error('read');}
   data=v;years(selected);render();clearMessage();
  }catch(e){if(n===epoch&&dialog.open)status('error','実績を取得できませんでした。');}
  finally{if(n===epoch)busyState(false);}
 }
 function edit(e=null){
  if(!allowed||busy||!data)return;
  try{if(pending())return;}catch{return;}
  clearMessage();editing=e;command=null;confirmBox.hidden=true;list.hidden=false;section.hidden=false;section.open=true;form.hidden=false;summary.textContent=e?'大会実績の修正':'新しい大会実績を登録';
  $('d1TournamentDate').value=e?.date||today();$('d1TournamentDate').max=today();
  $('d1TournamentName').value=e?.name||'';$('d1TournamentMemo').value=e?.memo||'';$('d1TournamentSave').textContent=e?'修正':'登録';
  const selected=new Set(e?.members.map(m=>m.memberId)||[]),all=new Map(data.available.map(m=>[m.memberId,m]));
  for(const m of e?.members||[])if(!all.has(m.memberId))all.set(m.memberId,m);
  const choices=$('d1TournamentChoices');choices.replaceChildren();
  for(const m of all.values()){const label=el('label'),check=document.createElement('input');check.type='checkbox';check.value=m.memberId;check.checked=selected.has(m.memberId);label.append(check,document.createTextNode(m.name+(m.active===false?'（退会済み）':'')));choices.append(label);}
  form.scrollIntoView?.({block:'start'});
 }
 function ask(b,message){
  if(!allowed||busy)return;
  try{if(pending())return;}catch{return;}
  clearMessage();command=b;confirmBox.hidden=false;list.hidden=false;section.open=false;section.hidden=true;form.hidden=true;$('d1TournamentConfirmText').textContent=message;
  $('d1TournamentConfirmOk').className=b.action==='delete'?'btn-danger':'btn-blue';$('d1TournamentConfirmOk').textContent=b.action==='delete'?'削除':'保存';
 }
 async function commit(body,p=null){
  if(!allowed||busy)return;
  const n=epoch;let j=p;busyState(true);status('processing','大会当番担当実績を保存しています…');
  try{
   if(!j){if(pending())throw Error('pending');body={...body,operationId:crypto.randomUUID()};j={memberId:actor.memberId,operationId:body.operationId,eventId:body.eventId,version:body.expectedVersion+1,deleted:body.action==='delete'};localStorage.setItem(key,JSON.stringify(j));retryBody=body;}
   const v=await call('change',body);if(!matches(j,v))throw Error('receipt');clear(j);
   if(n===epoch&&dialog.open){resetForm();busyState(false);await load();if(data&&dialog.open)status('success',body.action==='delete'?'大会当番担当実績を削除しました。':body.expectedVersion===0?'大会当番担当実績を登録しました。':'大会当番担当実績を修正しました。');dialog.scrollTop=0;}
  }catch(e){
   if(j&&[400,401,403,404,409].includes(e?.status)&&['invalid_input','unauthorized','forbidden','forbidden_csrf','forbidden_origin','not_found','conflict'].includes(e?.code)&&!p){try{clear(j);}catch{}}
   if(n===epoch&&dialog.open){resetForm();section.hidden=true;data=null;list.replaceChildren();status('warning','保存できませんでした。更新して結果を確認してください。');}
  }finally{if(n===epoch)busyState(false);}
 }
 form.addEventListener('submit',e=>{e.preventDefault();if(busy||!allowed)return;const memberIds=[...$('d1TournamentChoices').querySelectorAll('input:checked')].map(x=>x.value);if(!memberIds.length){status('warning','大会当番担当者を選択してください。');return;}ask({action:'save',eventId:editing?.eventId||'TE-'+crypto.randomUUID(),expectedVersion:editing?.version||0,date:$('d1TournamentDate').value,name:$('d1TournamentName').value,memo:$('d1TournamentMemo').value,memberIds},editing?'大会当番担当実績を修正しますか？':'大会当番担当実績を登録しますか？');});
 const cancel=()=>{if(busy)return;clearMessage();resetForm();if(data)render();};
 $('d1TournamentCancel').addEventListener('click',cancel);$('d1TournamentConfirmCancel').addEventListener('click',cancel);
 $('d1TournamentConfirmOk').addEventListener('click',()=>{if(command)void commit(command);});
 $('d1TournamentRefresh').addEventListener('click',()=>void load());year.addEventListener('change',()=>void load());
 const switchMode=next=>{if(!busy&&data){clearMessage();mode=next;resetForm();render();}};
 $('d1TournamentEvents').addEventListener('click',()=>switchMode('event'));$('d1TournamentMembers').addEventListener('click',()=>switchMode('member'));
 summary.addEventListener('click',e=>{e.preventDefault();if(busy||!data||mode!=='event'||!allowed)return;if(section.open)cancel();else edit();});
 form.addEventListener('input',()=>{if(!busy)clearMessage();});
 open.addEventListener('click',()=>{if(!allowed||dialog.open)return;mode='event';data=null;years('all');dialog.showModal();void load();});
 $('d1TournamentClose').addEventListener('click',()=>{if(!busy||form.hidden&&confirmBox.hidden)dialog.close();});
 dialog.addEventListener('cancel',e=>{if(busy&&!confirmBox.hidden)e.preventDefault();});
 dialog.addEventListener('close',()=>{epoch++;busy=false;data=null;resetForm();list.replaceChildren();status('neutral','');});
 w.SMD1TournamentUI=Object.freeze({setup(a){actor=a;allowed=a?.role==='admin'&&a?.tournamentAvailable===true;open.hidden=open.disabled=!allowed;if(!allowed&&dialog.open)dialog.close();}});
})(window);
