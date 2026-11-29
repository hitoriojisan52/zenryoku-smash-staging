(function(w){
 'use strict';
 const $=id=>document.getElementById(id),open=$('d1AuditOpen'),dlg=$('d1AuditDialog'),detail=$('d1AuditHistoryDialog');if(!open||!dlg||!detail)return;
 let allowed=false,members=[],member=null,cursor=null,epoch=0,loading=false;
 const el=(tag,v,cls)=>{const n=document.createElement(tag);n.textContent=v;if(cls)n.className=cls;return n;};
 const roles={admin:'管理者',developer:'開発者',duty:'当番担当',member:'メンバー',withdrawn:'退会済み'};
 const status=(id,kind,value)=>{const n=$(id);n.className='stage-system-message stage-system-message--'+kind;n.textContent=value;};
 const fmt=v=>v?w.SMDate.dateTimeJst(v):'操作記録なし';
 function renderMembers(){const list=$('d1AuditMembers'),term=$('d1AuditSearch').value.normalize('NFKC').replace(/\s/g,'');list.replaceChildren();for(const m of members.filter(m=>m.name.normalize('NFKC').includes(term))){const b=el('button','','native-audit-card');b.type='button';b.append(el('strong',m.name),el('p',(roles[m.role]||'利用者')+'　最終操作：'+fmt(m.lastAt)));b.addEventListener('click',()=>{member=m;cursor=null;$('d1AuditName').textContent=m.name;$('d1AuditPeriod').value='30';$('d1AuditGroup').value='all';detail.showModal();void history(false);});list.append(b);}if(!list.childNodes.length)list.append(el('p','該当する利用者はいません。'));}
 async function load(){const n=++epoch;members=[];renderMembers();status('d1AuditStatus','processing','利用者一覧を読み込んでいます…');try{const v=await w.SMD1Transport.call('/api/developer/audit-members',{});if(n!==epoch||!dlg.open)return;if(!Array.isArray(v?.members))throw Error();members=v.members;renderMembers();status('d1AuditStatus','neutral','');}catch{if(n===epoch&&dlg.open)status('d1AuditStatus','error','操作ログを取得できませんでした。');}}
 async function history(append){if(!member||!detail.open||loading)return;loading=true;const n=++epoch,selected=member.memberId,list=$('d1AuditRecords');if(!append){list.replaceChildren();cursor=null;}$('d1AuditNext').disabled=true;$('d1AuditPeriod').disabled=$('d1AuditGroup').disabled=true;status('d1AuditHistoryStatus','processing','操作履歴を読み込んでいます…');try{const v=await w.SMD1Transport.call('/api/developer/audit-history',{memberId:selected,period:$('d1AuditPeriod').value,group:$('d1AuditGroup').value,before:cursor});if(n!==epoch||!detail.open)return;if(!Array.isArray(v?.entries))throw Error();for(const x of v.entries){const card=el('article','','native-audit-card');card.append(el('p',fmt(x.at)),el('strong',x.label));for(const d of x.details||[])card.append(el('p',d));list.append(card);}if(!list.childNodes.length)list.append(el('p','該当する操作履歴はありません。'));cursor=v.next;status('d1AuditHistoryStatus','neutral','');}catch{if(n===epoch&&detail.open){cursor=null;status('d1AuditHistoryStatus','error','操作履歴を取得できませんでした。');}}finally{if(n===epoch){loading=false;if(detail.open){$('d1AuditPeriod').disabled=$('d1AuditGroup').disabled=false;$('d1AuditNext').disabled=!cursor;}}}}
 open.addEventListener('click',()=>{if(!allowed)return;$('d1AuditSearch').value='';dlg.showModal();void load();});$('d1AuditClose').addEventListener('click',()=>dlg.close());$('d1AuditSearch').addEventListener('input',renderMembers);
 $('d1AuditHistoryClose').addEventListener('click',()=>detail.close());$('d1AuditPeriod').addEventListener('change',()=>history(false));$('d1AuditGroup').addEventListener('change',()=>history(false));$('d1AuditNext').addEventListener('click',()=>history(true));
 detail.addEventListener('close',()=>{epoch++;loading=false;member=null;cursor=null;$('d1AuditRecords').replaceChildren();});dlg.addEventListener('close',()=>{epoch++;members=[];$('d1AuditMembers').replaceChildren();});
 w.SMD1AuditUI=Object.freeze({setup(actor){allowed=actor?.developerAvailable===true;open.hidden=!allowed;open.disabled=!allowed;}});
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
   const needs=visible.filter(attention).length,stopped=visible.filter(x=>x.state==='stopped').length,healthy=visible.filter(x=>x.state==='healthy').length,configured=visible.filter(x=>x.state==='configured').length;
   const overview=el('div','','native-system-overview');overview.setAttribute('role','group');overview.setAttribute('aria-label','稼働状況の集計');
   for(const [label,value,state] of [['正常',healthy,'healthy'],['設定有効',configured,'configured'],['停止',stopped,'stopped'],['要確認',needs,visible.some(x=>x.state==='error')?'error':'warning']]){
    const tile=el('div','','native-system-metric is-'+state);tile.append(el('span',label,'native-system-metric-label'),el('strong',String(value),'native-system-metric-value'));overview.append(tile);
   }
   list.append(overview);
   const known=new Set(groups.flatMap(g=>g[1]));
   for(const [name,keys] of [...groups,['その他',visible.filter(x=>!known.has(x.key)).map(x=>x.key)]]){
    const entries=visible.filter(x=>keys.includes(x.key));if(!entries.length)continue;
    const group=el('details','','native-audit-card native-system-group'),summary=el('summary','');
    const level=entries.some(x=>x.state==='error')?'error':entries.some(attention)?'warning':entries.some(x=>x.state==='stopped')?'stopped':'configured';
    summary.append(el('strong',name),el('span',level==='stopped'?'停止あり':level==='configured'?'正常・設定有効':labels[level],'native-system-state is-'+level));group.append(summary);
    group.open=level==='error'||level==='warning'||name==='システム基盤';
    for(const x of entries){const card=el('article','','native-system-item'),row=el('div','','native-system-status-row');row.append(el('strong',x.label),el('span',labels[x.state],'native-system-state is-'+x.state));card.append(row,el('p',x.reason));group.append(card);}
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
