(function(w){
 'use strict';
 const $=id=>document.getElementById(id),open=$('d1AuditOpen'),dlg=$('d1AuditDialog'),detail=$('d1AuditHistoryDialog');if(!open||!dlg||!detail)return;
 const refresh=$('d1AuditRefresh'),historyRefresh=$('d1AuditHistoryRefresh');let membersLoading=false;
 let allowed=false,members=[],member=null,cursor=null,membersEpoch=0,historyEpoch=0,loading=false;
 const el=(tag,v,cls)=>{const n=document.createElement(tag);n.textContent=v;if(cls)n.className=cls;return n;};
 const roles={admin:'管理者',developer:'開発者',duty:'当番担当',member:'メンバー',withdrawn:'退会済み'};
 const status=(id,kind,value)=>{const n=$(id);n.className='stage-system-message stage-system-message--'+kind;n.textContent=value;};
 const fmt=v=>v?w.SMDate.dateTimeJst(v):'操作記録なし';
 let records=[],expandedGroups=new Set(),entryHistoryAvailable=null,entryHistoryPartial=false;
 function pick(m){
  if(!allowed||!dlg.open||detail.open||membersLoading)return;clearHistory();member=m;cursor=null;records=[];expandedGroups.clear();$('d1AuditName').textContent=m.name;$('d1AuditPeriod').value='30';$('d1AuditRecordSearch').value='';
  const group=$('d1AuditGroup');group.replaceChildren();
  for(const [value,label] of [['all','すべての操作'],['attendance','参加連絡・参加者'],['visitor','ビジター'],['finance','集金・会計・領収書'],['schedule','練習日程'],['match','対戦表'],['tournament','大会関連'],['smash','マイ☆スマッシュ'],['member','利用者・権限'],['notification','LINE通知'],['developer','開発者'],['other','その他']]){
   const option=el('option',label);option.value=value;group.append(option);
  }
  group.value='all';detail.showModal();void history(false);
 }
 const normalize=x=>String(x??'').normalize('NFKC').replace(/\s/g,'').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
 const kanaGroups=[['あ','あいうえおぁぃぅぇぉゔ'],['か','かきくけこがぎぐげごゕゖ'],['さ','さしすせそざじずぜぞ'],['た','たちつてとだぢづでどっ'],['な','なにぬねの'],['は','はひふへほばびぶべぼぱぴぷぺぽ'],['ま','まみむめも'],['や','やゆよゃゅょ'],['ら','らりるれろ'],['わ','わをんゎ']];
 const kanaGroup=k=>kanaGroups.find(([,chars])=>normalize(k)&&chars.includes(normalize(k)[0]))?.[0]??'他';
 let kana='全';const kanaButtons=new Map();
 for(const key of ['全',...kanaGroups.map(([k])=>k),'他']){
  const b=el('button',key,'btn-outline');b.type='button';b.setAttribute('aria-label',key==='全'?'全件':key==='他'?'カナ未登録・その他':key+'行');
  b.addEventListener('click',()=>{if(!allowed||membersLoading||!dlg.open)return;kana=key;renderMembers();});$('d1AuditKana').append(b);kanaButtons.set(key,b);
 }
 $('d1AuditSearchClear').addEventListener('click',()=>{if(!allowed||membersLoading||!dlg.open)return;$('d1AuditSearch').value='';kana='全';renderMembers();});
 function renderMembers(){
  const list=$('d1AuditMembers'),term=normalize($('d1AuditSearch').value);list.replaceChildren();
  for(const [k,b] of kanaButtons){b.setAttribute('aria-pressed',String(kana===k));b.disabled=membersLoading;}
  $('d1AuditSearch').disabled=$('d1AuditSearchClear').disabled=membersLoading;
  const visible=members.filter(m=>(kana==='全'||kanaGroup(m.nameKana)===kana)&&[m.name,m.nameKana].some(v=>normalize(v).includes(term)));
  $('d1AuditSearchCount').textContent=membersLoading?'':visible.length+' / '+members.length+'名';
  $('d1AuditRosterTools').style.setProperty('--member-roster-top',(dlg.querySelector('.stage-dialog-toolbar')?.getBoundingClientRect().height??0)+'px');
  const add=(m,description)=>{const b=el('button','','native-audit-card');b.type='button';b.append(el('strong',m.name),el('p',description));b.addEventListener('click',()=>pick(m));list.append(b);};
  if(!term&&kana==='全'&&!membersLoading){add({scope:'all',name:'全利用者'},'利用者・登録前の申請者の操作');add({scope:'system',name:'自動処理'},'定時処理・通知・自動付与');}
  for(const m of visible)add({...m,scope:'member'},(roles[m.role]||'利用者')+(Object.hasOwn(m,'lastAccessAt')?'　最終アクセス：'+(m.lastAccessAt?fmt(m.lastAccessAt):'記録なし'):'　最終操作：'+fmt(m.lastAt)));
  if(!list.childNodes.length&&!membersLoading)list.append(el('p','該当する利用者はいません。'));
 }
 function jstDay(at){return new Date(Date.parse(at)+9*3600000).toISOString().slice(0,10);}
 // Only consecutive records are collapsed. Match actions can span five minutes
 // only when the exact version transition proves adjacency in the same session.
 function continuousMatch(previous,x){
  const increments={start:[1,0],advance:[1,0],next:[1,0],finish:[1,0],regenerate:[1,0],lookahead:[1,1],status:[0,1],courts:[0,1],groups:[0,1],singles:[0,1]};
  const p=previous.match,m=x.match;
  if(!p||!m||!Object.hasOwn(increments,p.action)||!(m.action==='create'||Object.hasOwn(increments,m.action))||![p.s,p.t,m.s,m.t].every(v=>Number.isSafeInteger(v)&&v>0))return false;
  const [s,t]=increments[p.action];return p.s-m.s===s&&p.t-m.t===t;
 }
 function groupRecords(items){
  const groups=[];
  for(const x of items){
   const last=groups.at(-1),previous=last?.at(-1);
   if(previous&&x.groupKey&&previous.groupKey===x.groupKey&&previous.label===x.label&&jstDay(previous.at)===jstDay(x.at)&&Date.parse(previous.at)-Date.parse(x.at)>=0&&(previous.match||x.match?continuousMatch(previous,x):Date.parse(previous.at)-Date.parse(x.at)<=300000))last.push(x);
   else groups.push([x]);
  }
  return groups;
 }
 function renderHistory(){
  const list=$('d1AuditRecords');list.replaceChildren();
  const norm=v=>String(v??'').normalize('NFKC').toLocaleLowerCase('ja').replace(/\s/gu,'');const term=norm($('d1AuditRecordSearch').value);
  const addRecord=(parent,x,showActor)=>{const card=el('article','','native-audit-card');card.append(el('p',fmt(x.at)+(showActor?'　'+x.actor:'')),el('strong',x.label));for(const d of x.details||[])card.append(el('p',d));parent.append(card);};
  let shownDay='';for(const wholeGroup of groupRecords(records)){
   const group=term?wholeGroup.filter(x=>norm([x.actor,x.label,...x.details].join(' ')).includes(term)):wholeGroup;
   if(!group.length)continue;
   const first=group[0],last=group.at(-1),showActor=member.scope!=='member';const day=jstDay(first.at);
   if(day!==shownDay){list.append(el('h4',day.replaceAll('-','/'),'native-audit-day'));shownDay=day;}
   if(group.length===1){addRecord(list,first,showActor);continue;}
   const card=el('details','','native-audit-card native-audit-group'),summary=el('summary',''),key=wholeGroup[0].at+'|'+first.groupKey;
   summary.append(el('strong',first.label+'　'+group.length+'件'),el('p',fmt(last.at)+' ～ '+fmt(first.at)+(showActor?'　'+first.actor:'')));
   const dates=[...new Set(group.flatMap(x=>x.details.filter(d=>d.startsWith('開催日・日付：'))))];
   if(dates.length===1)summary.append(el('p',dates[0]));else if(dates.length>1)summary.append(el('p','対象日程：'+dates.length+'日'));
   const counts=new Map();for(const x of group)if(x.counts)counts.set(x.counts,(counts.get(x.counts)||0)+1);
   if(counts.size)summary.append(el('p',[...counts].map(([k,n])=>k+' '+n+'件').join(' ／ ')));
   card.append(summary);card.open=expandedGroups.has(key);
   const body=el('div','');
   const populate=()=>{if(card.open&&!body.childNodes.length)for(const x of group)addRecord(body,x,false);};
   card.append(body);populate();
   card.addEventListener('toggle',()=>{if(!card.isConnected)return;if(card.open){expandedGroups.add(key);populate();}else expandedGroups.delete(key);});
   list.append(card);
  }
  if(!list.childNodes.length)list.append(el('p',term?'読み込み済みの履歴に該当する操作はありません。':'該当する操作履歴はありません。'));
  if(cursor)list.append(el('p','続きがあります。集約件数・検索対象は読み込み済みの操作分です。'));
  if(entryHistoryAvailable===false)list.append(el('p','大会エントリー用の記録領域は未導入です。'));else if(entryHistoryPartial)list.append(el('p','大会エントリーの一部の記録領域は未導入です。'));
 }
 async function load(){
  if(!allowed||!dlg.open||membersLoading)return;membersLoading=true;refresh.disabled=true;const n=++membersEpoch;members=[];renderMembers();status('d1AuditStatus','processing','利用者一覧を読み込んでいます…');
  try{const v=await w.SMD1Transport.call('/api/developer/audit-members',{});if(n!==membersEpoch||!dlg.open||!allowed)return;if(!Array.isArray(v?.members))throw Error();members=v.members;membersLoading=false;renderMembers();status('d1AuditStatus','neutral','');}
  catch{if(n===membersEpoch&&dlg.open){status('d1AuditStatus','error','操作履歴の利用者一覧を取得できませんでした。');$('d1AuditSearchCount').textContent='';}}
  finally{if(n===membersEpoch){membersLoading=false;refresh.disabled=false;}}
 }
 async function history(append){
  if(!allowed||!member||!detail.open||loading)return;
  loading=true;const n=++historyEpoch,selected=member;
  if(!append){records=[];expandedGroups.clear();cursor=null;entryHistoryAvailable=null;entryHistoryPartial=false;$('d1AuditRecords').replaceChildren();}
  $('d1AuditNext').disabled=true;historyRefresh.disabled=true;$('d1AuditPeriod').disabled=$('d1AuditGroup').disabled=true;
  status('d1AuditHistoryStatus','processing','操作履歴を読み込んでいます…');
  try{
   const v=await w.SMD1Transport.call('/api/developer/audit-history',{version:2,scope:selected.scope,memberId:selected.scope==='member'?selected.memberId:null,period:$('d1AuditPeriod').value,group:$('d1AuditGroup').value,before:cursor});
   if(n!==historyEpoch||!detail.open||!allowed||member!==selected)return;
   if(v?.version!==2||!Array.isArray(v.entries)||v.entries.length>50||v.entries.some(x=>!x||!Number.isFinite(Date.parse(x.at))||typeof x.label!=='string'||typeof x.actor!=='string'||!Array.isArray(x.details)||x.details.some(d=>typeof d!=='string'))||!(v.next===null||v.next&&Number.isSafeInteger(v.next.cursor)&&v.next.cursor>0&&typeof v.next.source==='string'&&Number.isFinite(Date.parse(v.next.at)))||v.next&&JSON.stringify(v.next)===JSON.stringify(cursor))throw Error();
   records.push(...v.entries);cursor=v.next;entryHistoryAvailable=v.entryHistoryAvailable===false?false:v.entryHistoryAvailable===true?true:null;entryHistoryPartial=v.entryHistoryPartial===true;renderHistory();status('d1AuditHistoryStatus','neutral','');
  }catch(e){if(n===historyEpoch&&detail.open){const reasons={AUDIT_SCHEMA_READ:'記録領域の確認に失敗しました。',AUDIT_SCHEMA_STATE:'記録領域の構成を確認できませんでした。',AUDIT_HISTORY_READ:'履歴の読み込みに失敗しました。',AUDIT_ROW_SHAPE:'履歴の件数・形式を確認できませんでした。',AUDIT_ROW_PROJECTION:'履歴の表示形式を確認できませんでした。'};const msg=e?.status===401||e?.status===403||e?.code==='forbidden'?'認証・閲覧権限を確認してください。':Object.hasOwn(reasons,e?.detail)?reasons[e.detail]:'操作履歴を取得できませんでした。';status('d1AuditHistoryStatus','error',msg+' 更新後に再度お試しください。');}}
  finally{if(n===historyEpoch){loading=false;if(detail.open){historyRefresh.disabled=false;$('d1AuditPeriod').disabled=$('d1AuditGroup').disabled=false;$('d1AuditNext').disabled=!cursor;}}}
 }
 function clearHistory(){historyEpoch++;loading=false;historyRefresh.disabled=false;member=null;cursor=null;records=[];expandedGroups.clear();entryHistoryAvailable=null;entryHistoryPartial=false;$('d1AuditRecords').replaceChildren();}
 function closeHistory(){clearHistory();if(detail.open)detail.close();}
 function clearMembers(){membersEpoch++;membersLoading=false;refresh.disabled=false;members=[];kana='全';$('d1AuditSearch').value='';$('d1AuditSearchCount').textContent='';$('d1AuditMembers').replaceChildren();}
 function closeMembers(){closeHistory();clearMembers();if(dlg.open)dlg.close();}
 open.addEventListener('click',()=>{if(!allowed)return;$('d1AuditSearch').value='';kana='全';dlg.showModal();void load();});$('d1AuditClose').addEventListener('click',closeMembers);$('d1AuditSearch').addEventListener('input',renderMembers);refresh.addEventListener('click',()=>void load());
 $('d1AuditHistoryClose').addEventListener('click',closeHistory);$('d1AuditPeriod').addEventListener('change',()=>history(false));$('d1AuditGroup').addEventListener('change',()=>history(false));$('d1AuditNext').addEventListener('click',()=>history(true));historyRefresh.addEventListener('click',()=>history(false));$('d1AuditRecordSearch').addEventListener('input',()=>{if(member&&detail.open&&allowed)renderHistory();});
 detail.addEventListener('close',()=>{if(!detail.open)clearHistory();});dlg.addEventListener('close',()=>{if(!dlg.open){closeHistory();clearMembers();}});
 w.SMD1AuditUI=Object.freeze({setup(actor){allowed=actor?.developerAvailable===true;open.hidden=!allowed;open.disabled=!allowed;if(!allowed)closeMembers();}});
})(window);

(function(w){
 'use strict';
 const $=id=>document.getElementById(id),open=$('d1LineQuotaOpen'),dlg=$('d1LineQuotaDialog');if(!open||!dlg)return;
 const refresh=$('d1LineQuotaRefresh'),data=$('d1LineQuotaData'),progress=$('d1LineQuotaProgress'),month=$('d1LineQuotaMonth'),status=$('d1LineQuotaStatus');
 let allowed=false,epoch=0,loading=false;
 const show=(kind,text)=>{status.className='stage-system-message stage-system-message--'+kind;status.textContent=text;};
 const count=v=>Number.isSafeInteger(v)&&v>=0;
 const fmt=v=>v.toLocaleString('ja-JP')+'通';
 function clear(){data.hidden=true;month.textContent='当月';for(const id of ['d1LineQuotaLimit','d1LineQuotaUsed','d1LineQuotaRemaining','d1LineQuotaPercent','d1LineQuotaChecked'])$(id).textContent='';progress.hidden=true;progress.value=0;progress.className='';}
 async function load(){if(!allowed||!dlg.open||loading)return;loading=true;const n=++epoch;clear();refresh.disabled=true;show('processing','LINE利用状況を読み込んでいます…');
  try{const v=await w.SMD1Transport.call('/api/developer/line-quota',{});if(n!==epoch||!dlg.open||!allowed)return;
   if(!v||!/^\d{4}-(0[1-9]|1[0-2])$/.test(v.month)||!count(v.used)||!(v.limit===null||count(v.limit))||v.approximate!==true||!Number.isFinite(Date.parse(v.checkedAt)))throw Error();
   month.textContent=v.month.replace('-','年')+'月';$('d1LineQuotaLimit').textContent=v.limit===null?'未設定':fmt(v.limit);$('d1LineQuotaUsed').textContent=fmt(v.used);$('d1LineQuotaRemaining').textContent=v.limit===null?'―':fmt(Math.max(0,v.limit-v.used));
   const ratio=v.limit===null?null:v.limit===0?100:100*v.used/v.limit;progress.hidden=ratio===null;progress.value=ratio===null?0:Math.min(100,ratio);progress.className=ratio!==null&&ratio>=80?'is-warning':'';
   $('d1LineQuotaPercent').textContent=ratio===null?'上限目安が設定されていません。':v.limit===0?'送信上限は0通です。':'使用率：'+ratio.toFixed(1)+'%';
   $('d1LineQuotaChecked').textContent='取得日時：'+w.SMDate.dateTimeJst(v.checkedAt);data.hidden=false;
   show(ratio!==null&&ratio>=80?'warning':'success',ratio!==null&&ratio>=100?'月間上限に達している可能性があります。':ratio!==null&&ratio>=80?'月間上限の80%以上を使用しています。':'LINE利用状況を取得しました。');
  }catch{if(n===epoch&&dlg.open){clear();show('error','LINE利用状況を取得できませんでした。');}}
  finally{if(n===epoch){loading=false;refresh.disabled=false;}}
 }
 open.addEventListener('click',()=>{if(!allowed||dlg.open)return;dlg.showModal();void load();});
 refresh.addEventListener('click',()=>void load());$('d1LineQuotaClose').addEventListener('click',()=>dlg.close());
 dlg.addEventListener('close',()=>{epoch++;loading=false;refresh.disabled=false;clear();show('neutral','');});
 w.SMD1LineQuotaUI=Object.freeze({setup(actor){allowed=actor?.developerAvailable===true;open.hidden=!allowed;open.disabled=!allowed;if(!allowed){if(dlg.open)dlg.close();clear();}}});
})(window);

(function(w){
 'use strict';
 const $=id=>document.getElementById(id),open=$('d1SystemStatusOpen'),dlg=$('d1SystemStatusDialog');if(!open||!dlg)return;
 const refresh=$('d1SystemStatusRefresh'),status=$('d1SystemStatusMessage'),list=$('d1SystemStatusList'),checked=$('d1SystemStatusChecked');
 const labels={configured:'設定有効',healthy:'正常',stopped:'停止中',limited:'限定検証',unknown:'未確認',warning:'要確認',error:'異常',excluded:'対象外'};
 const groups=[['システム基盤',['environment','worker','database','version','line']],['基本業務機能',['membership','attendance','collection','ledger','receipt','match','guest','tournament']],['LINE通知',['application','visitor','visitorDecision','follow','group','entryApplication','entryDecision']],['定時自動処理',['scheduleAuto','absenceAuto','noticeRun']],['大会エントリー',['entry','entryTitles','entryRanks','entryMenu','entryRewards']],['マイ☆スマッシュ',['smash','gacha','tickets','pool','cardInit','images','cards','samples']]];
 const attention=x=>['unknown','warning','error','limited'].includes(x.state);
 let allowed=false,epoch=0,loading=false;
 const el=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;};
 const message=(kind,text)=>{status.className='stage-system-message stage-system-message--'+kind;status.textContent=text;};
 function clear(){list.replaceChildren();checked.textContent='';}
 async function load(){
  if(!allowed||!dlg.open||loading)return;
  loading=true;const n=++epoch;clear();refresh.disabled=true;message('processing','システム稼働状況を読み込んでいます…');
  try{
   const v=await w.SMD1Transport.call('/api/developer/system-status',{});
   if(n!==epoch||!dlg.open||!allowed)return;
   if(!Array.isArray(v?.items)||!Number.isFinite(Date.parse(v.checkedAt))||v.items.some(x=>!Object.hasOwn(labels,x.state)||typeof x.label!=='string'||typeof x.reason!=='string'))throw Error();
   const visible=v.items.filter(x=>x.state!=='excluded');
   const needs=visible.filter(attention).length,stopped=visible.filter(x=>x.state==='stopped').length,enabled=visible.filter(x=>x.state==='healthy'||x.state==='configured').length;
   const overview=el('div','','native-system-overview');overview.setAttribute('role','group');overview.setAttribute('aria-label','稼働状況の集計');
   for(const [label,value,state] of [['有効',enabled,'healthy'],['停止',stopped,'stopped'],['要確認',needs,visible.some(x=>x.state==='error')?'error':'warning']]){
    const tile=el('div','','native-system-metric is-'+state);tile.append(el('span',label,'native-system-metric-label'),el('strong',String(value),'native-system-metric-value'));overview.append(tile);
   }
   list.append(overview);
   const known=new Set(groups.flatMap(g=>g[1]));
   for(const [name,keys] of [...groups,['その他',visible.filter(x=>!known.has(x.key)).map(x=>x.key)]]){
    const entries=visible.filter(x=>keys.includes(x.key));if(!entries.length)continue;
    const group=el('details','','native-audit-card native-system-group'),summary=el('summary','');
    const level=entries.some(x=>x.state==='error')?'error':entries.some(attention)?'warning':entries.some(x=>x.state==='stopped')?'stopped':'configured';
    summary.append(el('strong',name),el('span',level==='stopped'?'停止あり':level==='configured'?'有効':labels[level],'native-system-state is-'+level));group.append(summary);
    for(const x of entries){const card=el('article','','native-system-item'),row=el('div','','native-system-status-row');row.append(el('strong',x.label),el('span',labels[x.state],'native-system-state is-'+x.state));card.append(row,el('p',x.reason));if(x.key==='entryMenu')card.dataset.entryMenu='';group.append(card);}
    list.append(group);
   }
   checked.textContent='確認日時：'+w.SMDate.dateTimeJst(v.checkedAt);
   message(visible.some(x=>x.state==='error')?'error':needs?'warning':'neutral',needs?'要確認の項目があります。各分類を開いて確認してください。':'');
  }catch{if(n===epoch&&dlg.open){clear();message('error','システム稼働状況を取得できませんでした。');}}
  finally{if(n===epoch){loading=false;refresh.disabled=false;}}
 }
 open.addEventListener('click',()=>{if(!allowed||dlg.open)return;dlg.showModal();void load();});
 refresh.addEventListener('click',()=>void load());$('d1SystemStatusClose').addEventListener('click',()=>dlg.close());
 dlg.addEventListener('close',()=>{epoch++;loading=false;refresh.disabled=false;clear();message('neutral','');});
 w.SMD1SystemStatusUI=Object.freeze({setup(actor){allowed=actor?.developerAvailable===true;open.hidden=!allowed;open.disabled=!allowed;if(!allowed){if(dlg.open)dlg.close();clear();}}});
})(window);
