/* Native-only review. No writes, restore, raw archive or storage. */
(function(w){
 'use strict';
 const $=id=>document.getElementById(id);
 const dlg=$('d1ArchiveDialog'),open=$('d1ArchiveOpen'),older=$('d1ArchiveOlder'),refresh=$('d1ArchiveRefresh'),close=$('d1ArchiveClose'),list=$('d1ArchiveRecords');
 let cursor=null,authorized=false;
 function element(tag,text){const n=document.createElement(tag);n.textContent=text;return n;}
 async function load(before=null,append=false){
  if(!authorized||!dlg.open)return;
  older.disabled=true;refresh.disabled=true;
  try{
   await w.SMStageUX.run('削除履歴を読み込んでいます…',async()=>{
    const v=await w.SMD1Transport.call('/api/schedule/archive-list',{before});
    if(v?.readOnly!==true||!Array.isArray(v.records)||v.records.some(x=>x?.verified!==true))throw Error('削除履歴の整合性を確認できませんでした。');
    if(!append)list.replaceChildren();
    if(!v.records.length&&!append)list.append(element('p','削除履歴はありません。'));
    for(const item of v.records){
     const card=document.createElement('section');card.className='visitor-card';
     card.append(element('strong',w.SMDate.date(item.date)+' '+item.place),element('p','削除日時：'+w.SMDate.dateTimeJst(item.deletedAt)),element('p','保全状況：照合済み'),element('p',Object.entries(item.counts).map(([k,n])=>k+' '+n+'件').join(' ／ ')),element('p','領収書参照：'+item.receiptCount+'件'));
     list.append(card);
    }
    cursor=v.next;
   });
  }catch(e){cursor=null;await w.SMStageUX.showError(e);}
  finally{refresh.disabled=false;older.disabled=!cursor;}
 }
 open.addEventListener('click',()=>{if(!authorized||w.SMStageUX.isBusy())return;list.replaceChildren();cursor=null;dlg.showModal();void load();});
 older.addEventListener('click',()=>{if(cursor)void load(cursor,true);});
 refresh.addEventListener('click',()=>void load());
 close.addEventListener('click',()=>{if(!dlg.inert)dlg.close();});
 dlg.addEventListener('close',()=>{list.replaceChildren();cursor=null;older.disabled=true;});
 w.SMD1ArchiveReview=Object.freeze({setup(actor){authorized=actor?.role==='admin'&&(actor?.developerFeaturesEnabled!==true||actor?.developerAvailable===true)&&actor?.scheduleDeleteAvailable===true;open.hidden=!authorized;open.disabled=!authorized;}});
})(window);
