/* Developer-only UI, never invokes management routes unless the authenticated
 * HTML shell provides the flag. All writes have explicit confirmation and
 * durable terminal lookup. No member names, amounts or reasons stored locally. */
(function(){
 'use strict';
 if(document.body?.dataset?.smashAdmin!=='true'||document.body?.dataset?.smashStore!=='true')return;
 const writes=document.body.dataset.smashWrite==='true';
 const $=id=>document.getElementById(id),section=$('smashAdmin'),status=(k,m)=>{const e=$('smashAdminStatus');e.className='stage-system-message stage-system-message--'+k;e.textContent=m;e.hidden=!m;};
 const call=(p,b)=>window.SMD1Transport.call('/api/my-smash/admin/'+p,b),el=(tag,s)=>{const e=document.createElement(tag);if(s!==undefined)e.textContent=String(s);return e;};
 const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(x);
 const actions=['publication','start','retire','pause','resume','grant','formal','stop','lr'];
 let viewer=null,state=null,pending=null,storageOK=false,busy=false,serial=0,choices=[],confirmAction=null;
 const key=()=>viewer&&'zs-smash-admin-v1:'+viewer;
 function journal(){if(!key())throw Error();const raw=localStorage.getItem(key());if(raw===null)return null;const p=JSON.parse(raw);if(!p||Object.keys(p).length!==2||!uuid(p.operationId)||!actions.includes(p.action))throw Error();return p;}
 function clear(p){const j=journal();if(j?.operationId!==p.operationId||j.action!==p.action)throw Error();localStorage.removeItem(key());pending=null;}
 const member=()=>state?.members.find(x=>x.memberId===$('smashAdminMember').value);
 function controls(){
  const m=member(),s=state?.state,disabled=!writes||busy||!state||!storageOK||!!pending||!viewer;
  $('smashAdminStart').disabled=disabled||s?.program!=='inactive';$('smashAdminRetire').disabled=disabled||s?.program!=='active';
  $('smashAdminPause').disabled=disabled||s?.program!=='active'||s?.drawState!=='running';$('smashAdminResume').disabled=disabled||s?.program!=='active'||s?.drawState!=='paused'||s?.poolReady!==1;
  $('smashAdminScopeSave').disabled=disabled||$('smashAdminScope').value==='limited'&&!choices.some(x=>x.checked);
  $('smashAdminFormal').disabled=disabled||!m?.developer;$('smashAdminFormal').textContent=m?.formal?'正式管理者指定を解除':'正式管理者に指定';
  $('smashAdminStop').disabled=disabled||!m?.profileVersion;$('smashAdminStop').textContent=m?.developerStopped?'個別停止を解除':'個別停止';
  const n=Number($('smashAdminAmount').value);
  $('smashAdminGrant').disabled=disabled||s?.program!=='active'||!m||m.consent!=='accepted'||!m.ownerEnabled||m.developerStopped||!Number.isSafeInteger(n)||n<1||n>1000||!$('smashAdminReason').value.trim();
  $('smashAdminLRSave').disabled=disabled||!$('smashAdminLRName').value.trim();
  $('smashAdminResolve').hidden=!pending;$('smashAdminResolve').disabled=busy||!storageOK;$('smashAdminRefresh').disabled=busy||!viewer;
  for(const id of ['smashAdminScope','smashAdminMember','smashAdminAmount','smashAdminReason','smashAdminLRName','smashAdminLRArt'])$(id).disabled=disabled;
  for(const c of choices)c.disabled=disabled||$('smashAdminScope').value!=='limited';
  $('smashAdminMemberInfo').textContent=m?m.name+'：'+m.balance+'枚 / '+(m.consent==='accepted'?(m.ownerEnabled?'排出ON':'排出OFF'):'未了承・撤回')+(m.developerStopped?' / 管理停止中':''):'';
 }
 function dismiss(){confirmAction=null;if($('smashAdminConfirm').open)$('smashAdminConfirm').close();}
 function confirm(message,f){if(busy||!viewer||confirmAction)return;$('smashAdminConfirmText').textContent=message;confirmAction=f;$('smashAdminConfirm').showModal();}
 $('smashAdminCancel').addEventListener('click',dismiss);$('smashAdminConfirm').addEventListener('cancel',()=>{confirmAction=null;});$('smashAdminOk').addEventListener('click',()=>{const f=confirmAction;dismiss();if(f)return f();});
 function clean(){window.SMD1MySmashAudit?.close();state=null;pending=null;storageOK=false;choices=[];for(const id of ['smashAdminMember','smashAdminAllowlist','smashAdminCardPreview'])$(id).replaceChildren();for(const id of ['smashAdminState','smashAdminPools','smashAdminMemberInfo','smashAdminLR'])$(id).textContent='';for(const id of ['smashAdminAmount','smashAdminReason','smashAdminLRName'])$(id).value='';}
 function close(){serial++;viewer=null;dismiss();clean();section.hidden=true;busy=false;controls();}
 function render(v){
  if(!v?.state||!Number.isSafeInteger(v.state.version)||!['developer','limited','all'].includes(v.state.scope)||!['active','inactive','retired'].includes(v.state.program)||!['running','paused'].includes(v.state.drawState)||!Array.isArray(v.members)||v.members.some(x=>typeof x.memberId!=='string'||typeof x.name!=='string'||!Number.isSafeInteger(x.balance))||!v.pools)throw Error();
  const prev=$('smashAdminMember').value;state=v;window.SMD1MySmashAudit?.setup(viewer);section.hidden=false;try{pending=journal();storageOK=true;}catch{storageOK=false;pending=null;}
  $('smashPreviewNote').hidden=writes;
  const cards=$('smashAdminCardPreview');cards.replaceChildren();for(const c of v.cards||[]){const e=el('div');e.className='smash-collectible '+c.rarity;const pic=window.SMD1MySmashArt?.image?.(c.artKey)||el('span','🏸');pic.className='smash-card-art';e.append(el('strong',c.rarity),pic,el('span',c.name));cards.append(e);}
  const s=v.state,program={inactive:'未開始',active:'稼働中',retired:'完全廃止'};
  $('smashAdminState').textContent='プログラム：'+program[s.program]+' ／ ガチャ：'+(s.drawState==='running'?'稼働中':'停止中')+' ／ '+(s.poolReady===1?'抽選条件成立':'抽選条件未成立');
  $('smashAdminPools').textContent=['N','R','SR','UR','LR'].map(r=>r+' '+(v.pools[r]||0)+'種').join(' / ')+' ／ 正式管理者 '+s.formalAdmins+'人';
  $('smashAdminScope').value=s.scope;const list=$('smashAdminAllowlist');list.replaceChildren();list.className='smash-admin-choices';choices=[];
  $('smashAdminMember').replaceChildren();
  for(const m of v.members){const option=el('option',m.name);option.value=m.memberId;$('smashAdminMember').append(option);const label=el('label'),check=el('input');check.type='checkbox';check.value=m.memberId;check.checked=m.limited;check.addEventListener('change',controls);choices.push(check);label.append(check,el('span',m.name));list.append(label);}
  $('smashAdminMember').value=v.members.some(m=>m.memberId===prev)?prev:v.members[0]?.memberId||'';
  $('smashAdminLR').textContent=v.lr?'現在：'+v.lr.display_name:'未設定';$('smashAdminLRName').value=v.lr?.display_name||'全力代表ハラ';
  if(pending)status('warning','前回の管理操作結果を確認してください。');else if(!storageOK)status('error','保存領域を利用できないため管理操作を停止しました。');controls();
 }
 async function fetchState(token){const v=await call('read',{viewerKey:viewer});if(token===serial&&viewer)render(v);}
 async function load(){if(busy||!viewer)return;busy=true;const token=serial;controls();status('processing','管理設定を読み込んでいます…');try{await fetchState(token);if(token===serial&&storageOK&&!pending)status('neutral','');}catch{if(token===serial){clean();section.hidden=false;status('error','管理設定を取得できませんでした。更新してください。');}}finally{if(token===serial){busy=false;controls();}}}
 async function completed(p,r,token){if(!r||r.operationId!==p.operationId||r.cancelled!==true&&(r.action!==p.action||!Number.isSafeInteger(r.version)))throw Error();if(token!==serial)return;clear(p);await fetchState(token);if(token===serial)status('success',r.cancelled?'未完了操作を取り消しました。':'管理設定を保存しました。');}
 async function mutate(action,body={}){if(!writes||busy||!viewer||!state||!storageOK||pending)return;busy=true;const token=serial;controls();status('processing','保存しています…');try{if(journal())throw Error();const p={operationId:crypto.randomUUID(),action};localStorage.setItem(key(),JSON.stringify(p));pending=journal();if(pending?.operationId!==p.operationId)throw Error();const r=await call('change',{...body,action,operationId:p.operationId,expectedVersion:state.state.version,viewerKey:viewer});await completed(p,r,token);}catch{if(token===serial){try{pending=journal();}catch{storageOK=false;}status('error','操作結果を確認してください。再実行は行わないでください。');}}finally{if(token===serial){busy=false;controls();}}}
 async function resolve(cancel=false){if(busy||!viewer||!pending)return;busy=true;const token=serial,p=pending;controls();try{const v=await call('lookup',{viewerKey:viewer,operationId:p.operationId,...(cancel?{cancel:true}:{})});if(token!==serial)return;if(v?.found===true)await completed(p,v.result,token);else if(v?.found===false&&!cancel){busy=false;confirm('確定結果が見つかりません。未完了操作を取り消しますか？',()=>resolve(true));}else throw Error();}catch{if(token===serial)status('error','結果を確認できませんでした。');}finally{if(token===serial){busy=false;controls();}}}
 function bind(id,action,msg,body=()=>({})){const e=$(id);e.addEventListener('click',()=>{if(!e.disabled){const b=body();confirm(typeof msg==='function'?msg(b):msg,()=>mutate(action,b));}});}
 bind('smashAdminStart','start','チケットプログラムを開始しますか？ 初回登録と活動実績の付与対象になります。ガチャは停止状態のままです。');
 bind('smashAdminRetire','retire','完全廃止しますか？ 再開できず、新規チケットの獲得も停止します。所持カード・履歴は保持します。',()=>({confirm:'retire'}));
 bind('smashAdminPause','pause','ガチャを一時停止しますか？ 資格のある会員のチケット獲得は継続します。');
 bind('smashAdminResume','resume','排出条件を確認してガチャを再開しますか？');
 bind('smashAdminScopeSave','publication',b=>'公開範囲を「'+({developer:'開発者のみ',limited:'限定公開',all:'全体公開'}[b.scope])+'」へ変更しますか？',()=>({scope:$('smashAdminScope').value,memberIds:$('smashAdminScope').value==='limited'?choices.filter(x=>x.checked).map(x=>x.value):[]}));
 bind('smashAdminFormal','formal',()=>member().name+'の正式管理者指定を変更しますか？ アプリの業務権限は変更しません。',()=>({memberId:member().memberId,enabled:!member().formal}));
 bind('smashAdminStop','stop',()=>member().name+'の個別停止設定を変更しますか？ 本人の了承や排出ON設定は変更しません。',()=>({memberId:member().memberId,enabled:!member().developerStopped,profileVersion:member().profileVersion}));
 bind('smashAdminGrant','grant',b=>member().name+'へ '+b.amount+'枚を付与しますか？ 理由：'+b.reason,()=>({memberId:member().memberId,amount:Number($('smashAdminAmount').value),reason:$('smashAdminReason').value.trim()}));
 bind('smashAdminLRSave','lr',b=>'LR新版「'+b.name+'」を登録しますか？ 旧LRの排出を停止し、既存所持品は保持します。',()=>({name:$('smashAdminLRName').value.trim(),artKey:$('smashAdminLRArt').value}));
 for(const id of ['smashAdminScope','smashAdminMember','smashAdminAmount','smashAdminReason','smashAdminLRName'])for(const ev of ['change','input'])$(id).addEventListener(ev,controls);
 $('smashAdminRefresh').addEventListener('click',load);$('smashAdminResolve').addEventListener('click',()=>resolve());$('smashClose').addEventListener('click',close);
 window.addEventListener?.('pagehide',()=>window.SMD1MySmashAudit?.close());
 window.SMD1MySmashAdmin={setup(k){if(!/^[a-f0-9]{64}$/.test(k))return;if(viewer===k&&state)return;if(viewer!==k){close();viewer=k;}section.hidden=false;load();},close};
})();
