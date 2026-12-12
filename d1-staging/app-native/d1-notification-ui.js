(function(w){
 'use strict';
 const $=id=>document.getElementById(id),open=$('d1NoticeOpen'),dlg=$('d1NoticeHistory');if(!open||!dlg)return;
 let allowed=false,historyAllowed=false,epoch=0,loading=false,entries=[],kind='all';
 const el=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;};
 const status=(k,m)=>{const n=$('d1NoticeStatus');n.className='stage-system-message stage-system-message--'+k;n.textContent=m;};
 const month=() => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date());
 function toggle(label,on,disabled,fn){
  const row=el('div','','native-notice-toggle'),name=el('span',label),b=el('button',on?'ON':'OFF',on?'btn-blue':'btn-outline');
  b.type='button';b.disabled=disabled;b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',label+' '+(on?'ON':'OFF'));
  b.addEventListener('click',async()=>{if(b.disabled)return;b.disabled=true;try{await fn(!on);}finally{if(b.isConnected)b.disabled=disabled;}});
  row.append(name,b);return row;
 }
 function member(container,m,snapshot,mutate){
  if(!allowed||!snapshot.notification||typeof m.followEnabled!=='boolean')return;
  container.append(toggle('個別フォロー通知',m.followEnabled,snapshot.readOnly||!m.active,next=>mutate('/api/notification/settings',{kind:'follow',memberId:m.memberId,enabled:next,expectedVersion:m.followVersion,operationId:crypto.randomUUID()},'個別フォロー通知設定',s=>s.members.some(x=>x.memberId===m.memberId&&x.followEnabled===next))));
  if(m.active&&m.role==='admin')for(const [kind,label] of [['adminApplication','利用申請通知'],['adminVisitor','ビジター申請通知']]){
   const enabled=kind+'Enabled',version=kind+'Version';
   if(typeof m[enabled]!=='boolean'||!Number.isSafeInteger(m[version]))continue;
   container.append(toggle(label,m[enabled],snapshot.readOnly,next=>mutate('/api/notification/settings',{kind,memberId:m.memberId,enabled:next,expectedVersion:m[version],operationId:crypto.randomUUID()},label+'受信設定',s=>s.members.some(x=>x.memberId===m.memberId&&x[enabled]===next))));
  }
 }
 function group(snapshot,mutate){
  const section=$('d1GroupNoticeSettings'),control=$('d1GroupNoticeControl'),state=$('d1GroupNoticeState');if(!section)return;
  const admin=$('d1AdminNoticeSettings'),adminControl=$('d1AdminNoticeControl');
  section.hidden=!allowed||!snapshot.notification;control.replaceChildren();
  if(admin){admin.hidden=section.hidden;adminControl.replaceChildren();}
  if(section.hidden)return;
  const n=snapshot.notification;
  if(admin)for(const [key,label] of [['application','利用申請通知'],['visitor','ビジター申請通知']]){
   const enabled=key+'Enabled',version=key+'Version';
   if(typeof n[enabled]!=='boolean'||!Number.isSafeInteger(n[version]))continue;
   adminControl.append(toggle(label,n[enabled],snapshot.readOnly,next=>mutate('/api/notification/settings',{kind:key,memberId:null,enabled:next,expectedVersion:n[version],operationId:crypto.randomUUID()},label+'設定',s=>s.notification?.[enabled]===next)));
  }
  if(admin&&typeof n.applicationSendEnabled==='boolean')adminControl.append(el('p',n.applicationSendEnabled?'利用申請：自動配信有効':'利用申請：自動配信停止中','native-entry-description'));
  control.append(toggle('受付開始通知（全体メンション）',n.groupEnabled,snapshot.readOnly||!n.groupConfigured&&!n.groupEnabled,next=>mutate('/api/notification/settings',{kind:'group',memberId:null,enabled:next,expectedVersion:n.groupVersion,operationId:crypto.randomUUID()},'グループ通知設定',s=>s.notification?.groupEnabled===next)));
  state.textContent='毎月25日 12:00　'+(n.groupConfigured?'配信先登録済み':'配信先未登録')+(n.sendEnabled?'':'　自動配信停止中');
 }
 const kinds={group:'受付開始通知',follow:'個別フォロー通知',application:'利用申請通知',visitor:'ビジター申請通知',decision:'ビジター審査結果通知',run:'自動通知処理'},states={accepted:'✅ API受付成功',failed:'API受付失敗',unknown:'結果不明',skipped:'見送り',queued:'配信待機中'};
 // Presentation only: keep saved delivery records and summary totals intact.
 // A minute, exact dates, result and reason must all match. Do not deduplicate names.
 function groupedFollowEntries(source){
  const grouped=[],byKey=new Map();
  for(const x of source){
   if(x.kind!=='follow'||x.count<1||x.names.length!==x.count){grouped.push(x);continue;}
   const key=JSON.stringify([Math.floor(Date.parse(x.at)/60000),x.dates,x.status,x.reason]);
   const previous=byKey.get(key);
   if(previous){previous.count+=x.count;previous.estimated+=x.estimated;previous.names.push(...x.names);}
   else{const card={...x,names:[...x.names]};grouped.push(card);byKey.set(key,card);}
  }
  return grouped;
 }
 function render(){
  const list=$('d1NoticeRecords'),summary=$('d1NoticeSummary');list.replaceChildren();summary.replaceChildren();
  for(const [label,n] of [['受付開始',entries.filter(x=>x.kind==='group'&&x.status==='accepted').length+'件'],['個別通知',entries.filter(x=>x.kind==='follow'&&x.status==='accepted').reduce((a,x)=>a+x.count,0)+'通'],['消費目安',entries.reduce((a,x)=>a+x.estimated,0)+'通']]){const b=el('div',label);b.append(el('strong',n));summary.append(b);}
  for(const x of groupedFollowEntries(entries.filter(x=>kind==='all'||x.kind===kind))){
   const card=el('article','','native-notice-card');card.append(el('p',w.SMDate.dateTimeJst(x.at)),el('strong',kinds[x.kind]||'通知'),el('p',states[x.status]||'結果不明',x.status==='failed'?'stage-system-message--error':x.status==='unknown'?'stage-system-message--warning':''),el('p',x.reason||''));
   if(x.subjectName)card.append(el('p',(x.kind==='application'?'申請者：':'ビジター：')+x.subjectName));
   for(const d of x.dates)card.append(el('p',d));card.append(el('p','配信対象：'+x.count+'人　消費目安：'+x.estimated+'通'));
   if(x.names.length){const detail=el('details');detail.append(el('summary',x.kind==='group'?'配信先グループ':'配信対象者を確認'));for(const n of x.names)detail.append(el('p',n));card.append(detail);}list.append(card);
  }
  if(!list.childNodes.length)list.append(el('p','該当する通知履歴はありません。'));
 }
 async function load(){
  if(!historyAllowed||!dlg.open||loading)return;loading=true;const n=++epoch,selected=$('d1NoticeMonth').value;entries=[];render();$('d1NoticeRefresh').disabled=$('d1NoticeMonth').disabled=true;status('processing','LINE通知履歴を読み込んでいます…');
  try{const v=await w.SMD1Transport.call('/api/notification/history',{month:selected});if(n!==epoch||!dlg.open||!historyAllowed)return;if(!Array.isArray(v?.entries))throw Error();entries=v.entries;render();status('neutral','');}
  catch{if(n===epoch&&dlg.open)status('error','LINE通知履歴を取得できませんでした。');}
  finally{if(n===epoch){loading=false;$('d1NoticeRefresh').disabled=$('d1NoticeMonth').disabled=false;}}
 }
 open.addEventListener('click',()=>{if(!historyAllowed||dlg.open)return;$('d1NoticeMonth').value=month();kind='all';for(const b of $('d1NoticeFilters').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.kind===kind));dlg.showModal();void load();});
 $('d1NoticeClose').addEventListener('click',()=>dlg.close());$('d1NoticeRefresh').addEventListener('click',()=>void load());$('d1NoticeMonth').addEventListener('change',()=>void load());
 for(const b of $('d1NoticeFilters').querySelectorAll('button'))b.addEventListener('click',()=>{kind=b.dataset.kind;for(const x of $('d1NoticeFilters').querySelectorAll('button'))x.setAttribute('aria-pressed',String(x===b));render();});
 dlg.addEventListener('close',()=>{epoch++;loading=false;entries=[];$('d1NoticeRefresh').disabled=$('d1NoticeMonth').disabled=false;render();status('neutral','');});
 // Separate read-only administrator screen; no settings or send action.
 const planOpen=$('d1FollowPlanOpen'),planDlg=$('d1FollowPlanDialog'),planRefresh=$('d1FollowPlanRefresh'),planStatus=$('d1FollowPlanStatus'),planList=$('d1FollowPlanList'),planChecked=$('d1FollowPlanChecked');
 let planEpoch=0,planLoading=false;
 function planMessage(k,m){planStatus.className='stage-system-message stage-system-message--'+k;planStatus.textContent=m;}
 function clearPlan(){planList.replaceChildren();planChecked.textContent='';}
 function validDate(v){return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'));}
 async function loadPlan(){
  if(!allowed||!planDlg.open||planLoading)return;
  planLoading=true;const n=++planEpoch;clearPlan();planRefresh.disabled=true;planMessage('processing','フォロー通知予定を読み込んでいます…');
  try{
   const v=await w.SMD1Transport.call('/api/notification/follow-plan',{});
   if(n!==planEpoch||!allowed||!planDlg.open)return;
   if(!Number.isFinite(Date.parse(v?.checkedAt))||typeof v.sendEnabled!=='boolean'||typeof v.limited!=='boolean'||!Array.isArray(v.days)||v.days.length>840||v.days.some(d=>!validDate(d.sendDate)||!validDate(d.practiceDate)||!Array.isArray(d.practices)||!d.practices.length||d.practices.some(p=>typeof p!=='string')||!Array.isArray(d.recipients)||d.recipients.length>500||d.recipients.some(m=>typeof m.name!=='string'||!Array.isArray(m.missing)||!m.missing.length||m.missing.some(i=>!Number.isInteger(i)||i<0||i>=d.practices.length))))throw Error();
   planChecked.textContent='確認日時：'+w.SMDate.dateTimeJst(v.checkedAt);
   planMessage(v.sendEnabled?'neutral':'warning',v.limited?'限定検証中のため通常の配信予定は表示できません。':v.sendEnabled?'':'自動配信停止中（対象見込み）');
   if(!v.days.length&&!v.limited)planList.append(el('p','今後の通知対象となる受付中日程はありません。'));
   for(const d of v.days){
    const card=el('article','','native-notice-card'),header=el('div','','native-follow-plan-heading');
    header.append(el('strong',w.SMDate.date(d.sendDate)+' 12:00'),el('strong',d.recipients.length+'名','native-follow-plan-count'));card.append(header);
    for(const p of d.practices)card.append(el('p','開催：'+p));
    if(!d.recipients.length)card.append(el('p','通知対象者はいません。'));
    else{
     const detail=el('details','','native-follow-plan-detail'),summary=el('summary','通知対象者を確認');
     detail.append(summary);card.append(detail);
     // Render names only when opened. Keep the validated snapshot; no extra request.
     detail.addEventListener('toggle',()=>{
      if(!allowed||n!==planEpoch||!planDlg.open||!detail.isConnected||!detail.open||detail.querySelector('ol'))return;
      const list=el('ol','','native-follow-plan-names');
      for(const m of d.recipients){const item=el('li',m.name);if(d.practices.length>1&&m.missing.length!==d.practices.length)item.append(el('small','未回答：'+m.missing.map(i=>d.practices[i]).join('、')));list.append(item);}
      detail.append(list);
     });
    }
    planList.append(card);
   }
  }catch{if(n===planEpoch&&planDlg.open){clearPlan();planMessage('error','フォロー通知予定を取得できませんでした。');}}
  finally{if(n===planEpoch){planLoading=false;planRefresh.disabled=false;}}
 }
 if(planOpen&&planDlg){
  planOpen.addEventListener('click',()=>{if(!allowed||planDlg.open)return;planDlg.showModal();void loadPlan();});
  planRefresh.addEventListener('click',()=>void loadPlan());$('d1FollowPlanClose').addEventListener('click',()=>planDlg.close());
  planDlg.addEventListener('close',()=>{planEpoch++;planLoading=false;planRefresh.disabled=false;clearPlan();planMessage('neutral','');});
 }
 // Developer-only group name. Saving a changed name stops the old destination.
 const configOpen=$('d1GroupConfigOpen'),configDialog=$('d1GroupConfigDialog'),configName=$('d1GroupConfigName'),configSave=$('d1GroupConfigSave'),configRefresh=$('d1GroupConfigRefresh'),configState=$('d1GroupConfigState'),configStatus=$('d1GroupConfigStatus');
 let configAllowed=false,configEpoch=0,configBusy=false,configSnapshot=null,configPending=null;
 const configMsg=(k,m)=>{configStatus.className='stage-system-message stage-system-message--'+k;configStatus.textContent=m;};
 function configControls(){configSave.disabled=configBusy||!configSnapshot||!!configPending||!configName.value.trim()||configName.value.trim()===configSnapshot.name;configName.disabled=configBusy||!configSnapshot||!!configPending;configRefresh.disabled=configBusy;}
 async function loadConfig(){
  if(!configAllowed||!configDialog.open||configBusy)return;const epoch=++configEpoch;configBusy=true;configSnapshot=null;configControls();configMsg('processing','配信先を確認しています…');
  try{const v=await w.SMD1Transport.call('/api/developer/group-config',{});if(epoch!==configEpoch||!configDialog.open)return;if(typeof v.name!=='string'||!Number.isSafeInteger(v.version)||typeof v.registered!=='boolean'||typeof v.enabled!=='boolean')throw Error();
   configSnapshot=v;configName.value=v.name;configState.textContent=v.registered?(v.enabled?'登録済み・配信ON':'登録済み・配信OFF'):v.name?'登録待ち・配信OFF':'未設定・配信OFF';configPending=null;configMsg('neutral','');
  }catch{if(epoch===configEpoch)configMsg('error','配信先設定を取得できませんでした。');}finally{if(epoch===configEpoch){configBusy=false;configControls();}}
 }
 async function saveConfig(){
  if(!configAllowed||configBusy||!configSnapshot||configSave.disabled||!configDialog.open)return;const name=configName.value.trim(),snapshot=configSnapshot,startEpoch=configEpoch;
  if(!await w.SMD1UIConfirm?.ask({owner:configDialog,title:'配信グループ名の変更',message:'配信グループ名を変更すると、以前の配信先への通知は停止します。保存しますか？',action:'保存する'}))return;
  if(!configAllowed||configBusy||configSnapshot!==snapshot||configEpoch!==startEpoch||configName.value.trim()!==name||configSave.disabled||!configDialog.open)return;
  const epoch=++configEpoch;configBusy=true;configPending={name,expectedVersion:configSnapshot.version,operationId:crypto.randomUUID()};configControls();configMsg('processing','配信先設定を保存しています…');
  try{const v=await w.SMD1Transport.call('/api/developer/group-config-save',configPending);if(epoch!==configEpoch||!configDialog.open)return;if(v.name!==name||v.enabled!==false||v.registered!==false||v.version!==configPending.expectedVersion+1)throw Error();configPending=null;configSnapshot=v;configState.textContent='登録待ち・配信OFF';configMsg('success','保存しました。指定グループで登録してください。');}
  catch(e){if(epoch===configEpoch){configSnapshot=null;const reason=w.SMD1Errors?.rejectedMessage(e);configMsg('error',reason?reason+' 再登録せず更新してください。':'保存結果を確認できません。再登録せず更新してください。');}}finally{if(epoch===configEpoch){configBusy=false;configControls();}}
 }
 if(configOpen&&configDialog){
 configOpen.addEventListener('click',()=>{if(configAllowed&&!configDialog.open){configDialog.showModal();void loadConfig();}});
 configName.addEventListener('input',configControls);configSave.addEventListener('click',()=>void saveConfig());configRefresh.addEventListener('click',()=>void loadConfig());$('d1GroupConfigClose').addEventListener('click',()=>configDialog.close());configDialog.addEventListener('close',()=>{configEpoch++;configBusy=false;configSnapshot=null;configName.value='';configState.textContent='';configMsg('neutral','');});
 }
 w.SMD1NotificationUI=Object.freeze({setup(actor){configAllowed=actor?.developerAvailable===true&&actor?.notificationAvailable===true;if(configOpen){configOpen.hidden=configOpen.disabled=!configAllowed;if(!configAllowed&&configDialog.open)configDialog.close();}allowed=actor?.role==='admin'&&actor?.notificationAvailable===true;historyAllowed=allowed&&actor?.developerAvailable===true;open.hidden=open.disabled=!historyAllowed;if(!historyAllowed&&dlg.open)dlg.close();if(planOpen){planOpen.hidden=planOpen.disabled=!allowed;if(!allowed&&planDlg.open)planDlg.close();}if(!allowed){if(dlg.open)dlg.close();$('d1GroupNoticeSettings').hidden=true;if($('d1AdminNoticeSettings'))$('d1AdminNoticeSettings').hidden=true;}},member,group});
})(window);
