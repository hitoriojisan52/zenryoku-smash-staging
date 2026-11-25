/* Native admin-only receipt result review, strictly read-only. */
(function(w){
 'use strict';
 const $=id=>document.getElementById(id),open=$('d1ReceiptReviewOpen'),dlg=$('d1ReceiptReviewDialog'),list=$('d1ReceiptReviewRecords'),refresh=$('d1ReceiptReviewRefresh'),next=$('d1ReceiptReviewNext');
 let authorized=false,cursor=null;
 const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
 async function inspect(item,note,button){
  if(!authorized||!dlg.open||w.SMStageUX.isBusy())return;
  button.disabled=true;
  try{await w.SMStageUX.run('領収書の保存状況を照合しています…',async()=>{
   const v=await w.SMD1Transport.call('/api/receipt/review-inspect',{operationId:item.operationId});
   const messages={verified_unattached:'保存されたファイルを照合できました。収支への添付は未確定です。再登録しないでください。',unknown:'ファイルを確認できません。保存されていないとは断定できません。再登録しないでください。',unverifiable:'ファイルの整合性を確認できません。再登録・削除しないでください。'};
   if(v?.readOnly!==true||v.operationId!==item.operationId||!Object.hasOwn(messages,v.status))throw Error('照合結果を確認できません。');
   note.textContent=messages[v.status];
  });}catch(e){await w.SMStageUX.showError(e);}finally{button.disabled=false;}
 }
 async function load(after=null,append=false){
  if(!authorized||!dlg.open||w.SMStageUX.isBusy())return;
  refresh.disabled=true;next.disabled=true;
  try{await w.SMStageUX.run('領収書の保存状況を読み込んでいます…',async()=>{
   const v=await w.SMD1Transport.call('/api/receipt/review-list',{after});
   if(v?.readOnly!==true||!Array.isArray(v.records)||v.records.length>5||v.records.some(x=>x?.status!=='pending'||!['practice','reimbursement'].includes(x.kind)||typeof x.operationId!=='string')||!(v.next===null||typeof v.next==='string'))throw Error('保存状況を確認できません。');
   if(!append)list.replaceChildren();
   if(!v.records.length&&!append)list.append(el('p','保存結果が不明な領収書はありません。'));
   for(const x of v.records){
    const card=el('section','');card.className='visitor-card';
    const note=el('p','未照合'),button=el('button','保存先を照合');button.type='button';button.className='btn-outline';
    button.addEventListener('click',()=>void inspect(x,note,button));
    card.append(el('strong',w.SMDate.date(x.date)+' '+(x.kind==='practice'?'練習日':'立替精算')),el('p','操作日時：'+w.SMDate.dateTimeJst(x.startedAt)),el('p',x.replacement?'差し替え':'新規添付'),note,button);list.append(card);
   }
   cursor=v.next;
  });}catch(e){cursor=null;await w.SMStageUX.showError(e);}finally{refresh.disabled=false;next.disabled=!cursor;}
 }
 open.addEventListener('click',()=>{if(!authorized||w.SMStageUX.isBusy())return;list.replaceChildren();cursor=null;dlg.showModal();void load();});
 refresh.addEventListener('click',()=>void load());next.addEventListener('click',()=>{if(cursor)void load(cursor,true);});
 $('d1ReceiptReviewClose').addEventListener('click',()=>{if(!dlg.inert)dlg.close();});
 dlg.addEventListener('close',()=>{cursor=null;list.replaceChildren();next.disabled=true;});
 w.SMD1ReceiptReview=Object.freeze({setup(actor){authorized=actor?.role==='admin'&&(actor?.developerFeaturesEnabled!==true||actor?.developerAvailable===true)&&actor?.receiptAvailable===true;open.hidden=!authorized;open.disabled=!authorized;}});
})(window);
