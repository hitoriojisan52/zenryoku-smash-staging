/* Native-only admin match archive read-only preview. */
(function(w){
 'use strict';
 const $=id=>document.getElementById(id),open=$('d1MatchArchiveOpen'),dlg=$('d1MatchArchiveDialog'),list=$('d1MatchArchiveRecords'),refresh=$('d1MatchArchiveRefresh'),next=$('d1MatchArchiveNext');
 let authorized=false,cursor=null;
 const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
 async function load(after=null,append=false){
  if(!authorized||!dlg.open||w.SMStageUX.isBusy())return;
  refresh.disabled=true;next.disabled=true;
  try{await w.SMStageUX.run('試合の削除履歴を読み込んでいます…',async()=>{
   const v=await w.SMD1Transport.call('/api/match/archive-list',{after});
   const labels={review_only:'保全記録照合済み（復旧操作は未提供）',practice_unavailable:'日程が削除済み、または受付対象外',active_match_exists:'現在の対戦表が存在するため上書き不可'};
   if(v?.readOnly!==true||!Array.isArray(v.records)||v.records.length>5||v.records.some(x=>x.verified!==true||!Object.hasOwn(labels,x.availability)))throw Error('試合の保全記録を確認できません。');
   if(!append)list.replaceChildren();
   if(!v.records.length&&!append)list.append(el('p','削除済みの試合はありません。'));
   for(const x of v.records){
    const card=el('section','');card.className='visitor-card';
    card.append(el('strong',x.date?w.SMDate.date(x.date)+' '+x.place:'日程削除済み'),el('p','削除日時：'+w.SMDate.dateTimeJst(x.deletedAt)),el('p','試合版：'+x.revisionCount+'件 ／ 操作履歴：'+x.operationCount+'件 ／ 閲覧リンク記録：'+x.linkCount+'件'),el('p',labels[x.availability]));list.append(card);
   }
   cursor=v.next;
  });}catch(e){cursor=null;await w.SMStageUX.showError(e);}finally{refresh.disabled=false;next.disabled=!cursor;}
 }
 open.addEventListener('click',()=>{if(!authorized||w.SMStageUX.isBusy())return;$('manageDialog').close();list.replaceChildren();cursor=null;dlg.showModal();void load();});
 refresh.addEventListener('click',()=>void load());next.addEventListener('click',()=>{if(cursor)void load(cursor,true);});
 $('d1MatchArchiveClose').addEventListener('click',()=>{if(!dlg.inert)dlg.close();});
 dlg.addEventListener('close',()=>{cursor=null;list.replaceChildren();next.disabled=true;});
 w.SMD1MatchArchive=Object.freeze({setup(actor){authorized=actor?.role==='admin'&&actor?.matchAvailable===true;open.hidden=!authorized;open.disabled=!authorized;}});
})(window);
