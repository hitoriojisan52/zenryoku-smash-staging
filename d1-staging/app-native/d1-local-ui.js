/* Native-only local controls; no data mutation or fetch on filtering/copy. */
(function(w){
 'use strict';
 const $=id=>document.getElementById(id);
 function filter(el,rows,key,options,rerender){
  if(!el)return rows;
  const selected=options.some(([id])=>id===el.dataset.filter)?el.dataset.filter:'all';
  el.replaceChildren();
  for(const [id,label] of options){const b=document.createElement('button');b.type='button';b.className='btn-outline';b.setAttribute('aria-pressed',String(id===selected));b.textContent=label;const n=document.createElement('span');n.textContent=String(id==='all'?rows.length:rows.filter(x=>x[key]===id).length);b.append(n);b.addEventListener('click',()=>{el.dataset.filter=id;rerender();});el.append(b);}
  return selected==='all'?rows:rows.filter(x=>x[key]===selected);
 }
 function scheduleText(rows,month){
  if(!/^\d{4}-\d{2}$/.test(month)||!Array.isArray(rows)||!rows.length)return '';
  const [y,m]=month.split('-').map(Number);
  const fmt=t=>String(Number(t.slice(0,2)))+t.slice(2);
  const days='日月火水木金土';
  if(rows.some(r=>!r.date?.startsWith(month+'-')||!/^\d{2}:\d{2}$/.test(r.startTime)||!/^\d{2}:\d{2}$/.test(r.endTime)||typeof r.place!=='string'))return '';
  return y+'年'+m+'月\n'+rows.slice().sort((a,b)=>a.date.localeCompare(b.date)||a.startTime.localeCompare(b.startTime)).map(r=>m+'/'+Number(r.date.slice(-2))+'('+days[new Date(r.date+'T00:00:00Z').getUTCDay()]+')'+fmt(r.startTime)+'～'+fmt(r.endTime)+'@'+r.place).join('\n');
 }
 let snapshot='',snapshotMonth='';
 function schedule(rows,month){snapshot=scheduleText(rows,month);snapshotMonth=month;const b=$('scheduleCopy');if(b)b.disabled=!snapshot;}
 function setup(actor){const open=$('d1ArchiveHubOpen');if(open){open.hidden=actor?.developerAvailable!==true;open.disabled=open.hidden;}}
 function bind(){
  const b=$('scheduleCopy'),month=$('scheduleMonth');if(b&&month){
   b.addEventListener('click',async()=>{if(b.disabled||month.disabled||month.value!==snapshotMonth||!snapshot)return;
    try{await navigator.clipboard.writeText(snapshot);const n=$('schedulePageStatus')||$('scheduleCopyStatus');if(n){n.className='stage-system-message stage-system-message--success';n.textContent='✅ 日程をコピーしました。';}}
    catch{const n=$('schedulePageStatus')||$('scheduleCopyStatus');if(n){n.className='stage-system-message stage-system-message--error';n.textContent='❌ コピーできませんでした。';}}
   });
   if(!$('schedulePageStatus')&&!$('scheduleCopyStatus')){const n=document.createElement('p');n.id='scheduleCopyStatus';n.className='stage-system-message stage-system-message--neutral';n.setAttribute('role','status');month.closest('.ledger-controls').before(n);}
  }
  $('d1ArchiveHubOpen')?.addEventListener('click',()=>$('d1ArchiveHub').showModal());
  $('d1ArchiveHubClose')?.addEventListener('click',()=>$('d1ArchiveHub').close());
 }
 w.SMD1LocalUI=Object.freeze({filter,schedule,scheduleText,setup});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();
})(window);
