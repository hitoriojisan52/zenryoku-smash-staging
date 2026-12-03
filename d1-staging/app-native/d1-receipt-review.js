/* Native receipt review and separately enabled admin-only management. */
(function(w){
 'use strict';
 const $=id=>document.getElementById(id),open=$('d1ReceiptReviewOpen'),dlg=$('d1ReceiptReviewDialog'),list=$('d1ReceiptReviewRecords'),refresh=$('d1ReceiptReviewRefresh'),next=$('d1ReceiptReviewNext');
 let authorized=false,cursor=null,managementEnabled=false,closureEnabled=false,financeRecoveryEnabled=false,closeWorking=false,reviewEpoch=0;
 const currentReview=epoch=>authorized&&dlg.open&&epoch===reviewEpoch;
 const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
 async function inspect(item,note,button,closeButton){
  if(!authorized||!dlg.open||closeWorking||w.SMStageUX.isBusy())return;
  const epoch=reviewEpoch;
  button.disabled=true;closeButton.hidden=true;
  try{await w.SMStageUX.run('領収書の保存状況を照合しています…',async()=>{
   const v=await w.SMD1Transport.call('/api/receipt/review-inspect',{operationId:item.operationId});
   if(!currentReview(epoch))return;
   const messages={verified_unattached:'保存されたファイルを照合できました。収支への添付は未確定です。再登録しないでください。',unknown:'ファイルを確認できません。保存されていないとは断定できません。再登録しないでください。',unverifiable:'ファイルの整合性を確認できません。再登録・削除しないでください。'};
   if(v?.readOnly!==true||v.operationId!==item.operationId||!Object.hasOwn(messages,v.status))throw Error('照合結果を確認できません。');
   const d=v.diagnostic,observations={none:'保存先に該当ファイルなし',active:'保存先に該当ファイルあり',trashed:'ゴミ箱に該当ファイルあり',ambiguous:'該当ファイルが複数または検索未完了'},fences={none:'保存処理の記録なし（期限切れの場合を含む）',unknown:'保存処理の結果不明記録あり',done:'保存完了記録あり',closed:'元の保存操作は再送禁止',unrecognized:'保存処理の記録を判定できません'};
   const evidence=d&&Object.keys(d).length===2&&Object.hasOwn(observations,d.observation)&&Object.hasOwn(fences,d.fence)?'／ '+observations[d.observation]+'／ '+fences[d.fence]+'。':'';
   const eligible=closureEnabled&&v.closeEligible===true&&v.status==='unknown'&&d?.observation==='none'&&['none','unknown','closed'].includes(d.fence);
   note.textContent=eligible?'保存先に該当ファイルが見つかりませんでした。⚠️ 管理者による確認が必要です。':messages[v.status]+evidence;
   closeButton.hidden=!eligible;
  });}catch(e){if(currentReview(epoch))await w.SMStageUX.showError(e);}finally{button.disabled=false;}
 }
 async function closeLegacy(item,note,inspectButton,closeButton){
  const epoch=reviewEpoch;
  if(!closureEnabled||!currentReview(epoch)||closeWorking||manageWorking||w.SMStageUX.isBusy()||closeButton.hidden||!closeButton.isConnected)return;
  closeWorking=true;inspectButton.disabled=true;closeButton.disabled=true;
  let sent=false,confirmed=false;
  try{
   if(!await w.SMD1UIConfirm?.ask({owner:dlg,title:'復旧処理の終了確認',message:'保存されていないと確定する操作ではありません。元のアップロードを永久に再送禁止とし、保存結果不明の記録を終了します。収支・既存の領収書は変更しません。終了しますか？',action:'復旧処理を終了',danger:true}))return;
   if(!closureEnabled||!currentReview(epoch)||manageWorking||w.SMStageUX.isBusy()||!closeButton.isConnected)return;
   closeButton.hidden=true;
   await w.SMStageUX.run('領収書の復旧処理を終了しています…',async()=>{
    sent=true;
    const v=await w.SMD1Transport.call('/api/receipt/review-close',{operationId:item.operationId,confirm:'close_legacy_unknown'});
    if(v?.status!=='closed_unknown'||Object.keys(v).length!==4||v.operationId!==item.operationId||typeof v.rowId!=='string'||!v.rowId||!Number.isSafeInteger(v.expectedVersion)||v.expectedVersion<0)throw Error('終了結果不明');
    confirmed=true;
   });
  }catch(e){if(currentReview(epoch)&&sent){note.textContent='終了結果を確認できません。元のアップロードは再送せず、更新して照合してください。';notice(note.textContent,'warning');}}
  finally{closeWorking=false;inspectButton.disabled=false;closeButton.disabled=false;}
  if(confirmed&&currentReview(epoch)){
   closeButton.closest('section')?.remove();
   await load();
   if(currentReview(epoch))await manageLoad();
   if(currentReview(epoch)){notice('保存結果不明のまま復旧処理を終了しました。元の操作は再送できません。','success');refresh.focus();}
  }
 }
 function appendFinanceControls(card,kind){
  if(!financeRecoveryEnabled)return;
  const note=el('p',typeof kind==='string'?'操作：'+kind:'会計操作'),inspectButton=el('button','保存結果を照合'),closeButton=el('button','会計操作の復旧を終了');
  inspectButton.type=closeButton.type='button';inspectButton.className='btn-blue';closeButton.className='btn-danger';closeButton.hidden=true;
  const controls=el('div','');controls.className='modal-actions';controls.append(inspectButton,closeButton);card.append(note,controls);
  async function act(close){
   const epoch=reviewEpoch;if(!financeRecoveryEnabled||!currentReview(epoch)||closeWorking||manageWorking||w.SMStageUX.isBusy()||!card.isConnected||close&&closeButton.hidden)return;
   closeWorking=true;inspectButton.disabled=closeButton.disabled=true;let sent=false;
   try{
    if(close&&!await w.SMD1UIConfirm?.ask({owner:dlg,title:'会計操作の復旧終了確認',message:'元の操作を永久に再実行できなくします。収支・集金・現金記録は変更しません。保存済みの場合はその結果を優先します。終了しますか？',action:'復旧処理を終了',danger:true}))return;
    if(!currentReview(epoch)||!financeRecoveryEnabled||!card.isConnected)return;
    closeButton.hidden=true;
    await w.SMStageUX.run('会計操作を照合しています…',async()=>{
     sent=true;const v=await w.SMD1Transport.call(close?'/api/finance/local-close':'/api/finance/local-inspect',{});
     if(!currentReview(epoch))return;
     const messages={committed:'保存済みです。集金管理に戻り、更新してください。',closed_unknown:'復旧処理を終了しました。元の操作は再送できません。集金管理に戻り、更新してください。',no_matching_record:'一致する保存記録がありません。管理者が確認して復旧を終了できます。',unverifiable:'保存記録を確認できません。再登録せず管理者に連絡してください。'};
     if(!Object.hasOwn(messages,v?.status))throw Error('照合結果不明');
     note.textContent=messages[v.status];closeButton.hidden=close||v.status!=='no_matching_record';if(['committed','closed_unknown'].includes(v.status))notice(messages[v.status],'success');
    });
   }catch(e){if(currentReview(epoch)&&sent){closeButton.hidden=true;note.textContent='結果を確認できません。再送せず、保存結果を照合してください。';}}
   finally{closeWorking=false;inspectButton.disabled=closeButton.disabled=false;}
  }
  inspectButton.addEventListener('click',()=>void act(false));closeButton.addEventListener('click',()=>void act(true));
 }
 async function load(after=null,append=false){
  if(!authorized||!dlg.open||closeWorking||w.SMStageUX.isBusy())return;
  const epoch=reviewEpoch;
  refresh.disabled=true;next.disabled=true;
  try{await w.SMStageUX.run('領収書の保存状況を読み込んでいます…',async()=>{
   const v=await w.SMD1Transport.call('/api/receipt/review-list',{after});
   if(!currentReview(epoch))return;
   if(v?.readOnly!==true||!Array.isArray(v.records)||v.records.length>5||v.records.some(x=>x?.status!=='pending'||!['practice','reimbursement'].includes(x.kind)||typeof x.operationId!=='string')||!(v.next===null||typeof v.next==='string'))throw Error('保存状況を確認できません。');
   if(!append)list.replaceChildren();
   if(!v.records.length&&!append)list.append(el('p','保存結果が不明な領収書はありません。'));
   for(const x of v.records){
    const card=el('section','');card.className='native-audit-card native-receipt-record';
    const note=el('p','未照合'),button=el('button','保存先を照合');button.type='button';button.className='btn-blue';
    const closeButton=el('button','復旧処理を終了');closeButton.type='button';closeButton.className='btn-danger';closeButton.hidden=true;
    button.addEventListener('click',()=>void inspect(x,note,button,closeButton));
    closeButton.addEventListener('click',()=>void closeLegacy(x,note,button,closeButton));
    const actions=el('div','');actions.className='modal-actions';actions.append(button,closeButton);
    card.append(el('strong',w.SMDate.date(x.date)+' '+(x.kind==='practice'?'練習日':'立替精算')),el('p','操作日時：'+w.SMDate.dateTimeJst(x.startedAt)),el('p',x.replacement?'差し替え':'新規添付'),note,actions);list.append(card);
   }
   cursor=v.next;
   if(closureEnabled&&!append){
    try{
     const d=await w.SMD1Transport.call('/api/receipt/local-status',{});
     if(!currentReview(epoch))return;
     if(!d||!['checked','cleared','pending','noClaim','unknown','other','invalid'].every(k=>Number.isSafeInteger(d[k])&&d[k]>=0)||typeof d.incomplete!=='boolean'||!['none','pending','invalid'].includes(d.finance))throw Error();
     const card=el('section','');card.className='native-audit-card native-receipt-record';
     card.append(el('strong','この端末の保存状況'));
     if(d.cleared)card.append(el('p','照合済み・端末記録解除：'+d.cleared+'件'));
     if(d.pending)card.append(el('p','サーバーに開始記録あり・未確定：'+d.pending+'件'));
     if(d.noClaim)card.append(el('p','一致する開始記録なし・未確定：'+d.noClaim+'件（未保存の証明ではありません）'));
     if(d.unknown)card.append(el('p','照合結果不明：'+d.unknown+'件'));
     if(d.other||d.invalid||d.incomplete)card.append(el('p','別の利用者・判定不能・未照合の記録があります。'));
     if(d.finance!=='none')card.append(el('p',d.finance==='pending'?'領収書とは別の会計操作記録が残っています。':'会計操作記録を判定できません。'));
     if(d.pending||d.noClaim||d.unknown||d.other||d.invalid||d.incomplete||d.finance!=='none')card.append(el('p','再登録・端末データ消去をせず、管理者に連絡してください。'));
     else card.append(el('p','未確認の端末記録はありません。'));
     if(d.finance==='pending')appendFinanceControls(card,d.financeKind);
     list.append(card);
    }catch{if(currentReview(epoch))list.append(el('p','端末の保存状況を確認できませんでした。更新してください。'));}
   }
  });}catch(e){
   if(currentReview(epoch)){cursor=null;await w.SMStageUX.showError(e);}
  }finally{
   if(currentReview(epoch)){refresh.disabled=false;next.disabled=!cursor;}
  }
 }
 open.addEventListener('click',()=>{
  if(!authorized||dlg.open||manageWorking||closeWorking||w.SMStageUX.isBusy())return;
  const epoch=++reviewEpoch;
  list.replaceChildren();cursor=null;refresh.disabled=false;next.disabled=true;dlg.showModal();
  if(managementEnabled)void manageLoad().then(()=>{if(currentReview(epoch))void load();});
  else void load();
 });
 refresh.addEventListener('click',()=>void load());next.addEventListener('click',()=>{if(cursor)void load(cursor,true);});
 $('d1ReceiptReviewClose').addEventListener('click',()=>{if(!dlg.inert)dlg.close();});
 dlg.addEventListener('close',()=>{if(!dlg.open)resetReview();});
 function resetReview(){
  reviewEpoch++;cursor=null;list.replaceChildren();next.disabled=true;
  manageEpoch++;manageRecords=[];manageCursor=null;manageComplete=false;manageLoaded=false;
  summary.replaceChildren();manageList.replaceChildren();notice('');
  if(ownsPreview){
   ownsPreview=false;
   clearPreview();
   if(previewDialog.open)previewDialog.close();
  }
 }
 // Management is separately disabled until the new schema and adapter are approved.
 const section=el('section',''),summary=el('div',''),manageList=el('div',''),manageStatus=el('p',''),messageRegion=el('div','');
 const button=(label,cls='btn-outline')=>{const b=el('button',label);b.type='button';b.className=cls;return b;};
 const reload=button('🔄 更新','btn-blue'),more=button('次の10件'),bulk=button('削除可能な領収書を一括削除','btn-danger');
 reload.setAttribute('aria-label','🔄 更新（領収書の分類）');
 refresh.setAttribute('aria-label','🔄 更新（保存結果不明の照合）');
 const heading=el('div','');heading.className='d1-section-heading';heading.append(el('h3','領収書の分類・整理'),reload);
 const controls=el('div','');controls.className='modal-actions';controls.append(more,bulk);
 summary.className='native-receipt-summary';summary.setAttribute('aria-live','polite');
 // One screen-wide region, also used by the existing shared inline error handler.
 messageRegion.className='stage-message-region';manageStatus.id='d1ReceiptManagementStatus';
 manageStatus.setAttribute('role','status');manageStatus.setAttribute('aria-live','polite');
 manageStatus.className='stage-system-message stage-system-message--neutral';messageRegion.append(manageStatus);
 const reviewSection=$('d1ReceiptReviewSection');
 manageList.className='native-receipt-records';list.classList.add('native-receipt-records');
 section.hidden=true;section.append(heading,summary,manageList,controls);
 dlg.insertBefore(messageRegion,reviewSection);dlg.insertBefore(section,reviewSection);
 let manageEpoch=0,manageRecords=[],manageCursor=null,manageComplete=false,manageWorking=false,manageLoaded=false;
 const states={used:'使用中',eligible:'削除候補',protected:'復旧用・判定不能（保護）',unknown:'保存・削除結果不明',trashed:'整理済み'};
 const target=x=>({rowId:x.rowId,attachmentId:x.recordId});
 const validRecord=x=>x&&Object.hasOwn(states,x.state)&&typeof x.recordId==='string'&&typeof x.rowId==='string'&&typeof x.recordedAt==='string'&&(x.size===null||Number.isSafeInteger(x.size))&&(x.state!=='eligible'&&x.mode!=='trash'||/^RA-[a-f0-9]{64}$/.test(x.recordId));
 function restoreFocusAfterAction(origin,destination){
  if(origin&&origin!==document.body&&(document.activeElement===origin||document.activeElement===document.body)){
   destination?.focus();
  }
 }
 const notice=(message,kind='neutral',transient=false)=>{manageStatus.textContent=message;manageStatus.className='stage-system-message stage-system-message--'+kind;if(transient&&kind==='success')manageStatus.dataset.skyTransient='true';else delete manageStatus.dataset.skyTransient;};
 function controlsState(){reload.disabled=manageWorking;more.disabled=manageWorking||!manageCursor;bulk.disabled=manageWorking||!manageComplete||!manageRecords.some(x=>x.state==='eligible');for(const b of manageList.querySelectorAll('button'))b.disabled=manageWorking;}
 function render(){
  const counts=Object.fromEntries(Object.keys(states).map(k=>[k,manageRecords.filter(x=>x.state===k).length]));
  const heading=el('p',manageComplete?'全取得済み':manageLoaded?'読み込み済みの記録（未完了）':'集計未取得');heading.className='native-receipt-summary-status';heading.tabIndex=-1;
  const overview=el('div','');overview.className='native-system-overview native-receipt-overview';overview.setAttribute('role','group');overview.setAttribute('aria-label','領収書の分類別集計');
  const labels={used:'使用中',eligible:'削除候補',protected:'保護中',unknown:'結果不明',trashed:'整理済み'};
  const tones={used:'configured',eligible:counts.eligible?'warning':'neutral',protected:'neutral',unknown:counts.unknown?'error':'neutral',trashed:'healthy'};
  for(const [key,label] of Object.entries(labels)){
   const tile=el('div','');tile.className='native-system-metric is-'+(manageLoaded?tones[key]:'neutral');tile.dataset.receiptState=key;
   const value=manageLoaded?String(counts[key]):'—';tile.setAttribute('aria-label',states[key]+' '+(manageLoaded?value+'件':'未取得'));tile.title=states[key];
   const name=el('span',label),number=el('strong',value);name.className='native-system-metric-label';number.className='native-system-metric-value';tile.append(name,number);overview.append(tile);
  }
  const detail=el('p','保護中：復旧用・判定不能 ／ 結果不明：保存・削除結果不明');detail.className='native-receipt-summary-detail';
  summary.replaceChildren(heading,overview,detail);
  manageList.replaceChildren();
  for(const x of manageRecords){
   if(!['eligible','unknown'].includes(x.state)||x.mode==='upload')continue;
   const card=el('section','');card.className='native-audit-card native-receipt-record';
   card.append(el('strong',(x.date?w.SMDate.date(x.date):'日付不明')+' '+(x.kind==='practice'?'練習日':x.kind==='reimbursement'?'立替精算':'')+'　'+states[x.state]));
   if(x.fileName)card.append(el('p',x.fileName+'（'+Math.ceil(x.size/1024)+' KB）'));
   card.append(el('p','記録日時：'+w.SMDate.dateTimeJst(x.recordedAt)));
   const actions=el('div','');actions.className='modal-actions';
   if(x.state==='eligible'){
    const view=button('領収書表示','btn-blue'),del=button('削除','btn-danger');view.addEventListener('click',()=>void preview(x));del.addEventListener('click',()=>void dispose([x],del));actions.append(view,del);
   }else if(x.mode==='trash'){
    const check=button('削除結果を照合','btn-blue');check.addEventListener('click',()=>void reconcileTrash(x,check));actions.append(check);
   }
   card.append(actions);manageList.append(card);
  }
  controlsState();
 }
 async function manageLoad(append=false){
  if(!managementEnabled||!dlg.open||manageWorking||closeWorking||w.SMStageUX.isBusy())return;
  const epoch=++manageEpoch,origin=append&&document.activeElement===more?more:null;
  manageWorking=true;controlsState();notice('領収書の分類を読み込んでいます…','processing');
  if(!append){manageRecords=[];manageCursor=null;manageComplete=false;manageLoaded=false;render();}
  try{
   const v=await w.SMD1Transport.call('/api/receipt/manage-list',{after:append?manageCursor:null});
   if(epoch!==manageEpoch||!dlg.open)return;
   if(!Array.isArray(v?.records)||v.records.length>10||v.records.some(x=>!validRecord(x))||!(v.next===null||typeof v.next==='string')||v.next!==null&&(v.next!==v.records.at(-1)?.recordId||v.next===manageCursor)||v.records.some(x=>manageRecords.some(y=>y.recordId===x.recordId)))throw Error('領収書の分類を確認できません。');
   manageRecords.push(...v.records);manageLoaded=true;manageCursor=v.next;manageComplete=v.next===null;notice('添付履歴から分類しています。実ファイルの存在・削除権限は削除時に再確認します。');
  }catch(e){if(epoch===manageEpoch){manageComplete=false;manageCursor=null;notice('分類を確認できませんでした。更新してください。','error');}}
  finally{
   manageWorking=false;
   if(epoch===manageEpoch&&dlg.open){
    render();
    restoreFocusAfterAction(origin,more.disabled?summary.firstElementChild:more);
   }
  }
 }
 function mark(x){x.state='trashed';x.mode=null;render();}
 async function dispose(items,trigger){
  if(!managementEnabled||!dlg.open||manageWorking||closeWorking||w.SMStageUX.isBusy()||!items.length||items.some(x=>x.state!=='eligible'))return;
  const startEpoch=manageEpoch,origin=document.activeElement===trigger?trigger:null;
  if(!await w.SMD1UIConfirm?.ask({owner:dlg,title:'領収書の整理確認',message:items.length+'件の差し替え前の領収書をゴミ箱に移動します。よろしいですか？',action:'ゴミ箱に移動',danger:true}))return;
  if(!managementEnabled||!dlg.open||manageWorking||closeWorking||w.SMStageUX.isBusy()||manageEpoch!==startEpoch||items.some(x=>x.state!=='eligible'||!manageRecords.includes(x)))return;
  const epoch=manageEpoch;manageWorking=true;controlsState();let completed=0;
  try{
   for(const x of items){
    if(!managementEnabled||!dlg.open||epoch!==manageEpoch)break;
    notice('領収書を整理しています… '+completed+' / '+items.length,'processing');
    const v=await w.SMD1Transport.call('/api/receipt/manage-trash',target(x));
    if(v?.status!=='trashed'||v.attachmentId!==x.recordId)throw Error('削除結果不明');
    completed++;if(epoch===manageEpoch&&dlg.open)mark(x);
   }
   if(epoch===manageEpoch)notice(completed+'件のゴミ箱移動を確認しました。'+(completed<items.length?' 残りは未実行です。':''),'success',completed===items.length);
  }catch(e){if(epoch===manageEpoch){manageRecords=[];manageCursor=null;manageComplete=false;manageLoaded=false;notice(completed+'件の完了を確認しました。次の削除は停止しました。結果不明の場合は再削除せず、更新して照合してください。','warning');}}
  finally{
   manageWorking=false;
   if(epoch===manageEpoch&&dlg.open){
    render();
    restoreFocusAfterAction(origin,reload);
   }
  }
 }
 async function reconcileTrash(x,trigger){
  if(!managementEnabled||!dlg.open||manageWorking||closeWorking||w.SMStageUX.isBusy()||x.mode!=='trash')return;
  const epoch=manageEpoch,origin=document.activeElement===trigger?trigger:null;
  manageWorking=true;controlsState();
  try{const v=await w.SMD1Transport.call('/api/receipt/manage-reconcile',target(x));if(v?.status!=='trashed'||v.attachmentId!==x.recordId)throw Error('削除結果不明');if(epoch===manageEpoch){mark(x);notice('ゴミ箱移動済みと確認しました。','success',true);}}
  catch(e){if(epoch===manageEpoch)notice('削除結果を確定できません。再削除しないでください。','warning');}
  finally{
   manageWorking=false;
   if(epoch===manageEpoch&&dlg.open){
    controlsState();
    restoreFocusAfterAction(origin,trigger.isConnected?trigger:reload);
   }
  }
 }
 const previewDialog=$('receiptPreviewDialog'),image=$('receiptPreviewImage');let previewUrl='',previewEpoch=0,ownsPreview=false;
 function clearPreview(){previewEpoch++;if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl='';}image.removeAttribute('src');image.hidden=true;$('receiptPreviewInfo').textContent='';w.SMReceiptPdf.clear();}
 previewDialog.addEventListener('close',()=>{if(ownsPreview){ownsPreview=false;clearPreview();}});
 async function preview(x){
  if(!managementEnabled||!dlg.open||manageWorking||closeWorking||w.SMStageUX.isBusy()||x.state!=='eligible'||previewDialog.open)return;
  clearPreview();ownsPreview=true;const epoch=previewEpoch;manageWorking=true;controlsState();previewDialog.showModal();w.SMReceiptPdf.status('領収書を取得しています…','processing');
  try{const v=await w.SMD1Transport.call('/api/receipt/manage-preview',target(x));if(epoch!==previewEpoch||!previewDialog.open)return;
   if(v?.rowId!==x.rowId||!['application/pdf','image/png','image/jpeg','image/webp'].includes(v.mimeType)||typeof v.base64!=='string'||v.base64.length>2000000)throw Error('領収書');
   const bytes=Uint8Array.from(atob(v.base64),c=>c.charCodeAt(0));if(bytes.length<5||bytes.length>1500000)throw Error('領収書');
   $('receiptPreviewInfo').textContent=v.fileName||'';
   if(v.mimeType==='application/pdf')await w.SMReceiptPdf.open(bytes);else{previewUrl=URL.createObjectURL(new Blob([bytes],{type:v.mimeType}));image.src=previewUrl;image.hidden=false;w.SMReceiptPdf.status('','neutral');}
  }catch(e){if(epoch===previewEpoch&&previewDialog.open)w.SMReceiptPdf.status(['RECEIPT_SHARING','RECEIPT_TARGET','RECEIPT_PERMISSION','RECEIPT_CHECK'].includes(e?.detail)&&e?.apiPath==='/api/receipt/manage-preview'?w.SMStageUX.errorDetails(e).message:'領収書を表示できませんでした。','error');}
  finally{manageWorking=false;if(dlg.open)controlsState();}
 }
 reload.addEventListener('click',()=>void manageLoad());more.addEventListener('click',()=>void manageLoad(true));bulk.addEventListener('click',()=>void dispose(manageRecords.filter(x=>x.state==='eligible'),bulk));
 w.SMD1ReceiptReview=Object.freeze({setup(actor){
  const wasAuthorized=authorized,wasManagementEnabled=managementEnabled,wasClosureEnabled=closureEnabled,wasFinanceRecoveryEnabled=financeRecoveryEnabled;
  authorized=actor?.role==='admin'&&(actor?.developerFeaturesEnabled!==true||actor?.developerAvailable===true)&&actor?.receiptAvailable===true;
  managementEnabled=authorized&&actor?.receiptManagementAvailable===true;
  closureEnabled=managementEnabled&&actor?.receiptLegacyCloseAvailable===true;
  financeRecoveryEnabled=closureEnabled&&actor?.financeRecoveryAvailable===true;
  section.hidden=!managementEnabled;open.hidden=!authorized;open.disabled=!authorized;
  if((wasAuthorized&&!authorized)||(wasManagementEnabled&&!managementEnabled)||(wasClosureEnabled&&!closureEnabled)||(wasFinanceRecoveryEnabled&&!financeRecoveryEnabled)){
   resetReview();
   if(dlg.open)dlg.close(); // The shared confirmation dismisses when its owner closes.
  }
 }});
})(window);
