'use strict';
const fs=require('node:fs'),path=require('node:path');
const {dutyTodoSnapshot,renderDutyTodo,markup:dutyTodoMarkup}=require('./duty-todo-ui.cjs');
const files=['style.css','live-access.css','live-access-v2.css','stage-ui.css','date-format.js','model.js','access-v2-mode.js','live-access.js','stage-ui.js','dialog-close.js','live-access-v2.js','cash-reconcile.js','visitor-approval.js','stage-role-preview.js','live.js','registration.css','registration.js','match.css','access.css','match-confirm.js','match.js','match-scoreboard.js','qrcode.min.js','access-ui.js'];
const multiuserUiEdits=[
 ['function renderHome(){','function collectionFilter_(mode,resetScroll=false){const group=$("d1CollectionFilter"),list=$("list");if(!group||!list)return;if(!["all","uncollected","complete"].includes(mode))mode="all";group.dataset.filter=mode;for(const b of group.querySelectorAll("button"))b.setAttribute("aria-pressed",String(b.dataset.filter===mode));for(const row of list.querySelectorAll(".participant-card"))row.hidden=mode==="all"?false:mode==="complete"?!row.classList.contains("checked"):row.classList.contains("checked");if(resetScroll)list.scrollTop=0;}\nfunction renderHome(){'],
 [" }list.scrollTop=pos;updateFooter();\n}"," }const group=$('d1CollectionFilter');if(group){if(group.dataset.practiceId!==S.practiceId){group.dataset.practiceId=S.practiceId;group.dataset.filter='all';}collectionFilter_(group.dataset.filter||'all');}list.scrollTop=pos;updateFooter();\n}"],
 [" $('date').addEventListener('change',async()=>{"," $('d1CollectionFilter')?.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{if(!S.pending.size)collectionFilter_(b.dataset.filter,true);}));\n $('date').addEventListener('change',async()=>{"],
 [' const pending=S.pending.size>0,ledger=S.overview?.ledger,access=S.overview?.collectionAccess;',' const pending=S.pending.size>0,ledger=S.overview?.ledger,access=S.overview?.collectionAccess;\n $("d1CollectionFilter")?.querySelectorAll("button").forEach(b=>{b.disabled=pending||S.homeReadFailed;});']
];
const collectionUiEdits=[
 [
  " for(const id of ['adjustment','expense']){",
  " for(const id of ['adjustment','expense','adjustmentDirection']){"
 ],
 [
  " for(const id of ['reimbursementBtn','receiptBtn','manageBtn','confirm','adjustment','expense','cashCounter','date']){",
  " for(const id of ['reimbursementBtn','receiptBtn','manageBtn','confirm','adjustment','expense','adjustmentDirection','cashCounter','date']){"
 ],
 [
  "  $('adjustment').value=0;$('expense').value=0;",
  "  renderAdjustment_(0);$('expense').value=0;"
 ],
 [
  "  $('confirm').disabled=true;$('adjustment').disabled=true;$('expense').disabled=true;",
  "  $('confirm').disabled=true;$('adjustment').disabled=true;$('expense').disabled=true;$('adjustmentDirection').disabled=true;"
 ],
 [
  " if(document.activeElement!==$('adjustment'))$('adjustment').value=ledger?.adjustment??0;",
  " if(document.activeElement!==$('adjustment')&&document.activeElement!==$('adjustmentDirection'))renderAdjustment_(ledger?.adjustment??0,true);"
 ],
 [
  " $('adjustment').disabled=homeLocked;$('expense').disabled=homeLocked;",
  " $('adjustment').disabled=homeLocked;$('expense').disabled=homeLocked;$('adjustmentDirection').disabled=homeLocked;"
 ],
 [
  "   cb.addEventListener('change',()=>setPayment(p,cb,card).catch(showPaymentError_));",
  "   cb.addEventListener('change',()=>{clearAmountNotice_();setPayment(p,cb,card).catch(showPaymentError_);});\n   card.addEventListener('click',event=>{if(cb.disabled||event.defaultPrevented||event.target.closest('input,button,select,a,.long-press-type'))return;cb.click();});"
 ],
 [
  "     checkbox.disabled=locked||savingAmount||S.paymentNeedsRefresh||S.pending.has(id);",
  "     checkbox.disabled=locked||savingAmount||S.paymentNeedsRefresh||S.pending.has(id);checkbox.closest('.participant-card')?.classList.toggle('collection-tappable',!checkbox.disabled);"
 ],
 [
  "adj=Number($('adjustment').value)||0",
  "adj=adjustmentValue_()||0"
 ],
 [
  "function setAmountStatus_(status,message,state){",
  "function adjustmentValue_(){const el=$('adjustment'),n=Number(el.value);return $('adjustmentDirection').value==='expense'?-n:n;}\nfunction renderAdjustment_(value,keepZero=false){const d=$('adjustmentDirection');if(value!==0||!keepZero||d.dataset.practiceId!==S.practiceId)d.value=value<0?'expense':'income';d.dataset.practiceId=S.practiceId;$('adjustment').value=Math.abs(value);}\nfunction clearAmountNotice_(){const n=$('d1AmountNotice');n.textContent='';n.hidden=true;}\nfunction amountNotice_(message,state='warning'){const n=$('d1AmountNotice');n.className='stage-system-message stage-system-message--'+state;n.textContent=message;n.hidden=false;}\nfunction restoreAmount_(kind,value){if(kind==='adjustment')renderAdjustment_(value);else $('expense').value=value;}\nfunction setAmountStatus_(status,message,state){"
 ],
 [
  " const status=$(kind==='adjustment'?'adjustmentStatus':'expenseStatus');",
  " clearAmountNotice_();"
 ],
 [
  " if(S.pending.size||S.paymentNeedsRefresh||ledger.status==='confirmed'){\n  el.value=old;toast('ほかの集金処理が完了してから操作してください');return;\n }",
  " if(S.pending.size||S.paymentNeedsRefresh||ledger.status==='confirmed'||v.collectionAccess?.canCollect===false){\n  restoreAmount_(kind,old);amountNotice_('ほかの集金処理の状態を確認してください。');return;\n }"
 ],
 [
  " const value=Number(el.value);\n if(!Number.isSafeInteger(value)||kind==='expense'&&value<0){\n  el.value=old;\n  setAmountStatus_(status,'金額を確認してください','warning');",
  " const value=kind==='adjustment'?adjustmentValue_():Number(el.value);\n if(el.value.trim()===''||!Number.isSafeInteger(value)||Number(el.value)<0||el.validity?.badInput||kind==='adjustment'&&!Number.isSafeInteger(ledger.income-old+value)){\n  restoreAmount_(kind,old);amountNotice_('金額を確認してください');"
 ],
 [
  " S.pending.add('amount');setAmountStatus_(status,(kind==='adjustment'?'当日補正':'当日支出')+'を保存中…','processing');",
  " S.pending.add('amount');"
 ],
 [
  "  el.value=ledger[kind];setAmountStatus_(status,'保存しました','success');\n  updateFooter();toast((kind==='adjustment'?'当日補正':'当日支出')+'を更新しました');",
  "  restoreAmount_(kind,ledger[kind]);updateFooter();"
 ],
 [
  "  el.value=old;updateFooter();\n  setAmountStatus_(status,'結果を確認できません。更新してください','error');",
  "  restoreAmount_(kind,old);updateFooter();\n  amountNotice_('保存結果を確認できません。更新してください。','error');"
 ],
 [
  " if(error)await window.SMStageUX.showError(error);",
  " // Amount errors remain in the shared top message region; manual refresh is required."
 ],
 [
  " $('adjustment').addEventListener('change',()=>saveAmount('adjustment'));$('expense').addEventListener('change',()=>saveAmount('expense'));",
  " $('adjustment').addEventListener('change',()=>saveAmount('adjustment'));$('adjustmentDirection').addEventListener('change',()=>saveAmount('adjustment'));$('expense').addEventListener('change',()=>saveAmount('expense'));$('refresh').addEventListener('click',clearAmountNotice_);$('date').addEventListener('change',clearAmountNotice_);"
 ]
];
const receiptUiEdits=[
  ["S.receiptPartialWarning='収支は保存済みですが領収書の登録先を確認できません。収支を再登録せず、収支表を更新して対象行を確認してください。';","S.receiptPartialWarning='RECEIPT_AFTER_LEDGER_TARGET';"],
  ["await window.SMStageUX.showError(new Error(warning+\n    (error?' 更新も失敗しました。収支表で登録状態を確認してください。':'')));","await window.SMStageUX.showError(Object.assign(new Error('partial receipt'),{code:warning,apiPath:'/api/receipt/upload'}));"],
 [" if($('confirm'))$('confirm').disabled=pending||locked||"," const homeReceiptEnabled=S.actor?.receiptAvailable===true&&['admin','duty'].includes(S.actor.role)&&!pending&&!S.homeReadFailed&&!!ledger&&ledger.status==='open';\n $('receiptBtn').disabled=!homeReceiptEnabled;\n $('homeReceipt').disabled=!homeReceiptEnabled;\n $('homeReceiptView').disabled=S.actor?.receiptAvailable!==true||!['admin','duty'].includes(S.actor?.role)||pending||S.homeReadFailed||!ledger?.receiptFileId;\n if($('confirm'))$('confirm').disabled=pending||locked||"],
 [" $('receiptBtn').addEventListener('click',()=>{if(!S.overview?.ledger||S.overview.ledger.status==='confirmed')return toast('領収書を登録できる未確定の収支行がありません');$('homeReceipt').click();});\n $('homeReceipt').addEventListener('change',()=>guard(async()=>{const file=$('homeReceipt').files?.[0];if(!file)return;gateEdit();\n  try{const row=S.overview?.ledger;await uploadReceipt_(file,row);toast('領収書を登録しました');await reload(true);}\n  finally{$('homeReceipt').value='';}\n },'領収書をアップロードしています…'));\n $('homeReceiptView').addEventListener('click',()=>viewReceipt_(S.overview.ledger.rowId));\n"," let homeReceiptTarget=null;\n $('receiptBtn').addEventListener('click',()=>{\n  const row=S.overview?.ledger,input=$('homeReceipt');\n  if(input.disabled||$('receiptBtn').disabled||window.SMStageUX.isBusy()||!row||row.status!=='open')return;\n  homeReceiptTarget={rowId:row.rowId,version:row.version};input.value='';input.click();\n });\n $('homeReceipt').addEventListener('change',async()=>{\n  const input=$('homeReceipt'),file=input.files?.[0],target=homeReceiptTarget;homeReceiptTarget=null;\n  try{\n   if(!file)return;\n   const row=S.overview?.ledger;\n   if(!target||input.disabled||$('receiptBtn').disabled||window.SMStageUX.isBusy()||!row||row.status!=='open'||row.rowId!==target.rowId||row.version!==target.version){\n    toast('対象の収支行が変わりました。更新してから領収書を選択してください。');return;\n   }\n   await guard(async()=>{\n    gateEdit();\n    await uploadReceipt_(file,target);toast('領収書を登録しました');await reload(true);\n   },'領収書をアップロードしています…');\n  }finally{input.value='';}\n });\n $('homeReceiptView').addEventListener('click',()=>{\n  const row=S.overview?.ledger;\n  if(!$('homeReceiptView').disabled&&row?.receiptFileId)return viewReceipt_(row.rowId);\n });\n"],
  ["let receiptPreviewUrl_='';\nasync function downloadReceipt_(rowId){\n const result=await call('/api/receipt/get',{rowId});\n if(!result?.base64||!RECEIPT_MIMES.has(result.mimeType))throw new Error('領収書を取得できません');\n const raw=atob(result.base64),bytes=new Uint8Array(raw.length);\n for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);\n const fileName=String(result.fileName||'receipt').replace(/[/\\\\]/g,'_');\n return {url:URL.createObjectURL(new Blob([bytes],{type:result.mimeType})),\n  mimeType:result.mimeType,fileName};\n}\nfunction clearReceiptPreview_(){\n $('receiptPreviewImage').removeAttribute('src');\n $('receiptPreviewPdf').removeAttribute('src');\n if(receiptPreviewUrl_){URL.revokeObjectURL(receiptPreviewUrl_);receiptPreviewUrl_='';}\n}\nfunction openReceiptPreview_(receipt){\n clearReceiptPreview_();\n receiptPreviewUrl_=receipt.url;\n const pdf=receipt.mimeType==='application/pdf';\n $('receiptPreviewInfo').textContent=receipt.fileName;\n $('receiptPreviewImage').hidden=pdf;\n $('receiptPreviewPdf').hidden=!pdf;\n if(pdf)$('receiptPreviewPdf').src=receipt.url;\n else $('receiptPreviewImage').src=receipt.url;\n dialog('receiptPreviewDialog');\n}\nasync function viewReceipt_(rowId){\n // Release the full-screen spinner BEFORE calling showModal, so the\n // retrieved receipt stays visible until the user closes it.\n const receipt=await guard(()=>downloadReceipt_(rowId),'領収書を取得しています…');\n if(receipt)openReceiptPreview_(receipt);\n}\n","let receiptPreviewUrl_='',receiptPreviewEpoch_=0;\nasync function downloadReceipt_(rowId){\n const result=await call('/api/receipt/get',{rowId});\n if(!result?.base64||!RECEIPT_MIMES.has(result.mimeType))throw new Error('領収書を取得できません');\n const raw=atob(result.base64),bytes=new Uint8Array(raw.length);\n for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);\n const fileName=String(result.fileName||'receipt').replace(/[/\\\\]/g,'_');\n return {url:result.mimeType==='application/pdf'?'':URL.createObjectURL(new Blob([bytes],{type:result.mimeType})),\n  pdfBytes:result.mimeType==='application/pdf'?bytes:null,mimeType:result.mimeType,fileName};\n}\nfunction clearReceiptPreview_(){\n receiptPreviewEpoch_++;\n window.SMReceiptPdf.clear();\n $('receiptPreviewImage').removeAttribute('src');$('receiptPreviewImage').hidden=true;\n if(receiptPreviewUrl_){URL.revokeObjectURL(receiptPreviewUrl_);receiptPreviewUrl_='';}\n $('receiptPreviewInfo').textContent='';\n}\nasync function viewReceipt_(rowId){\n if(S.pending.size||window.SMStageUX.isBusy()){toast('処理中です。完了後に操作してください。');return;}\n clearReceiptPreview_();const epoch=receiptPreviewEpoch_;\n dialog('receiptPreviewDialog');\n window.SMReceiptPdf.status('領収書を取得しています…','processing');\n try{\n  const receipt=await downloadReceipt_(rowId);\n  if(epoch!==receiptPreviewEpoch_||!$('receiptPreviewDialog').open){if(receipt.url)URL.revokeObjectURL(receipt.url);return;}\n  $('receiptPreviewInfo').textContent=receipt.fileName;\n  receiptPreviewUrl_=receipt.url;\n  if(receipt.mimeType==='application/pdf')await window.SMReceiptPdf.open(receipt.pdfBytes);\n  else{ $('receiptPreviewImage').src=receipt.url;$('receiptPreviewImage').hidden=false;window.SMReceiptPdf.status('','neutral');}\n }catch(e){if(epoch===receiptPreviewEpoch_&&$('receiptPreviewDialog').open)window.SMReceiptPdf.status('領収書を表示できませんでした。閉じてから再度表示してください。','error');}\n}\n"],
  [
    "(S.actor?.collectionAvailable===true&&(id==='receiptBtn'||id==='reimbursementBtn'&&!S.actor.ledgerAvailable))",
    "(S.actor?.collectionAvailable===true&&(id==='receiptBtn'&&(!S.actor.receiptAvailable||!ledger||ledger.status==='confirmed')||id==='reimbursementBtn'&&!S.actor.ledgerAvailable))"
  ],
  [
    "ledger.status==='confirmed'||S.actor?.collectionAvailable===true",
    "ledger.status==='confirmed'||S.actor?.receiptAvailable!==true"
  ],
  [
    "$('ledgerReimbursementReceipt').disabled=!reimb||S.actor?.ledgerAvailable===true;",
    "$('ledgerReimbursementReceipt').disabled=!reimb||S.actor?.receiptAvailable!==true;"
  ],
  [
    " for(const id of ['ledgerPayoutDate','ledgerReimbursementItem','ledgerReimbursementPayee','ledgerReimbursementAmount'])\n  $(id).required=reimb;",
    " // Hidden inputs still participate in native constraint validation unless disabled.\n for(const id of ['ledgerPayoutDate','ledgerReimbursementItem','ledgerReimbursementPayee','ledgerReimbursementAmount']){\n  $(id).required=reimb;$(id).disabled=!reimb;\n }"
  ],
  [
    "kind==='reimbursement'&&!S.actor?.ledgerAvailable?await prepareReceiptFile_",
    "kind==='reimbursement'&&S.actor?.receiptAvailable===true?await prepareReceiptFile_"
  ],
  ["  const saved=await call('/api/ledger/change',payload);close('ledgerEditDialog');","  const prior=S.ledgerRow,receiptOnly=S.actor?.receiptPreflightAvailable===true&&S.mode==='edit'&&kind==='reimbursement'&&!!file&&prior&&payload.date===prior.date&&payload.item===prior.item&&payload.payee===prior.payee&&payload.amount===prior.expense;\n  if(receiptOnly){await uploadReceipt_(file,prior);close('ledgerEditDialog');toast('領収書を登録しました');await loadLedger();await reload(true);return;}\n  const saved=await call('/api/ledger/change',payload);close('ledgerEditDialog');"],
  [
    "const file=S.actor?.ledgerAvailable?null:await prepareReceiptFile_",
    "const file=S.actor?.receiptAvailable!==true?null:await prepareReceiptFile_"
  ],
  [
    "$('reimbursementReceipt').disabled=S.actor?.ledgerAvailable===true;",
    "$('reimbursementReceipt').disabled=S.actor?.receiptAvailable!==true;"
  ],
  [
    "const row=(ledgerResult?.ledger||[]).find(r=>r.rowId===rowId);",
    "const row=ledgerResult?.rowId===rowId&&Number.isSafeInteger(ledgerResult.version)?{rowId,version:ledgerResult.version}:null;"
  ],
  [
    "S.receiptPartialWarning='収支は保存済みですが領収書の添付だけ失敗しました。収支を再登録せず、収支表の「修正」から再添付してください。'+e.message;",
    "S.receiptPartialWarning=['RECEIPT_PREFLIGHT_STOP','RECEIPT_NOT_SAVED'].includes(e?.code)||window.SMD1Errors?.rejectedMessage(e)?'RECEIPT_AFTER_LEDGER_FAILED':'RECEIPT_AFTER_LEDGER_UNKNOWN';"
  ],
  [
    "notice.textContent=S.actor.guestShareAvailable?'D1移行中：集金・会計・対戦表・閲覧QRが利用できます。領収書は未接続です。':'D1移行中：集金・会計・対戦表が利用できます。領収書・閲覧QRは未接続です。';",
    "notice.textContent=S.actor.receiptAvailable?'D1移行中：集金・会計・対戦表・領収書'+(S.actor.guestShareAvailable?'・閲覧QR':'')+'が利用できます。':S.actor.guestShareAvailable?'D1移行中：集金・会計・対戦表・閲覧QRが利用できます。領収書は未接続です。':'D1移行中：集金・会計・対戦表が利用できます。領収書・閲覧QRは未接続です。';"
  ],
  ["if(warning){\n  await window.SMStageUX.showError(Object.assign(new Error('partial receipt'),{code:warning,apiPath:'/api/receipt/upload'}));","if(warning&&warning.startsWith('RECEIPT_OPTIONAL_')){\n  const reason=S.receiptPartialReason||'RECEIPT_OPTIONAL_RESPONSE';S.receiptPartialReason='';\n  await window.SMStageUX.showWarning(Object.assign(new Error('optional receipt'),{code:reason,apiPath:'/api/receipt/upload'}));\n  const notice=(warning==='RECEIPT_OPTIONAL_NOT_CONFIRMED'?'⚠️ 収支は登録済みです。領収書は収支表で確認できます。':warning==='RECEIPT_OPTIONAL_STANDALONE_NOT_CONFIRMED'?'⚠️ 領収書は収支表で確認できます。':warning==='RECEIPT_OPTIONAL_STANDALONE_SKIPPED'?'⚠️ 領収書を添付できませんでした。':'⚠️ 今回の領収書を添付せずに登録しました。');\n  if(!window.SMStageUX.showWarningNotice(notice.replace(/^⚠️ /,'')))toast(notice);\n  if(error){await window.SMStageUX.showError(error);}\n  return result;\n }\n if(warning){\n  await window.SMStageUX.showError(Object.assign(new Error('partial receipt'),{code:warning,apiPath:'/api/receipt/upload'}));"],
  ["S.receiptPartialWarning='RECEIPT_AFTER_LEDGER_TARGET';","S.receiptPartialWarning=S.actor?.receiptOptionalAvailable===true?'RECEIPT_OPTIONAL_SKIPPED':'RECEIPT_AFTER_LEDGER_TARGET';if(S.actor?.receiptOptionalAvailable===true)S.receiptPartialReason='RECEIPT_OPTIONAL_ROW';"],
  ["try{await uploadReceipt_(file,row);return true;}","try{const result=await uploadReceipt_(file,row);if(['skipped','not_confirmed'].includes(result?.status)){S.receiptPartialReason=result.reason||(result.status==='not_confirmed'?'RECEIPT_OPTIONAL_ACK':'RECEIPT_OPTIONAL_RESPONSE');S.receiptPartialWarning=result.status==='skipped'?'RECEIPT_OPTIONAL_SKIPPED':'RECEIPT_OPTIONAL_NOT_CONFIRMED';return false;}return true;}"],
  ["S.receiptPartialWarning=['RECEIPT_PREFLIGHT_STOP','RECEIPT_NOT_SAVED'].includes(e?.code)||window.SMD1Errors?.rejectedMessage(e)?'RECEIPT_AFTER_LEDGER_FAILED':'RECEIPT_AFTER_LEDGER_UNKNOWN';","S.receiptPartialWarning=S.actor?.receiptOptionalAvailable===true?'RECEIPT_OPTIONAL_SKIPPED':['RECEIPT_PREFLIGHT_STOP','RECEIPT_NOT_SAVED'].includes(e?.code)||window.SMD1Errors?.rejectedMessage(e)?'RECEIPT_AFTER_LEDGER_FAILED':'RECEIPT_AFTER_LEDGER_UNKNOWN';if(S.actor?.receiptOptionalAvailable===true)S.receiptPartialReason=e?.code||'RECEIPT_OPTIONAL_FILE';"],
  ["kind==='reimbursement'&&S.actor?.receiptAvailable===true?await prepareReceiptFile_($('ledgerReimbursementReceipt').files?.[0]):null;","kind==='reimbursement'&&S.actor?.receiptAvailable===true?(S.actor.receiptOptionalAvailable?$('ledgerReimbursementReceipt').files?.[0]:await prepareReceiptFile_($('ledgerReimbursementReceipt').files?.[0])):null;"],
  ["const file=S.actor?.receiptAvailable!==true?null:await prepareReceiptFile_($('reimbursementReceipt').files?.[0]);","const file=S.actor?.receiptAvailable!==true?null:S.actor.receiptOptionalAvailable?$('reimbursementReceipt').files?.[0]:await prepareReceiptFile_($('reimbursementReceipt').files?.[0]);"],
  ["if(receiptOnly){await uploadReceipt_(file,prior);close('ledgerEditDialog');toast('領収書を登録しました');await loadLedger();await reload(true);return;}","if(receiptOnly){let result;try{result=await uploadReceipt_(file,prior);}catch(e){if(!S.actor?.receiptOptionalAvailable)throw e;result={status:'skipped',reason:e?.code||'RECEIPT_OPTIONAL_FILE'};}close('ledgerEditDialog');if(['skipped','not_confirmed'].includes(result?.status)){S.receiptPartialReason=result.reason||(result.status==='not_confirmed'?'RECEIPT_OPTIONAL_ACK':'RECEIPT_OPTIONAL_RESPONSE');S.receiptPartialWarning=result.status==='skipped'?'RECEIPT_OPTIONAL_STANDALONE_SKIPPED':'RECEIPT_OPTIONAL_STANDALONE_NOT_CONFIRMED';}else toast('領収書を登録しました');await loadLedger();await reload(true);return;}"],
  ["await uploadReceipt_(file,target);toast('領収書を登録しました');await reload(true);","let result;try{result=await uploadReceipt_(file,target);}catch(e){if(!S.actor?.receiptOptionalAvailable)throw e;result={status:'skipped',reason:e?.code||'RECEIPT_OPTIONAL_FILE'};}if(['skipped','not_confirmed'].includes(result?.status)){S.receiptPartialReason=result.reason||(result.status==='not_confirmed'?'RECEIPT_OPTIONAL_ACK':'RECEIPT_OPTIONAL_RESPONSE');S.receiptPartialWarning=result.status==='skipped'?'RECEIPT_OPTIONAL_STANDALONE_SKIPPED':'RECEIPT_OPTIONAL_STANDALONE_NOT_CONFIRMED';}else toast('領収書を登録しました');await reload(true);"],
  ["e.textContent=label;e.classList.add('show');","e.textContent=label;e.classList.toggle('receipt-optional-warning',String(message).startsWith('⚠️'));e.classList.add('show');"]
];
const ledgerInputUiEdits=[
  [
    " $('ledgerReimbursementAmount').value=row?.expense??'';$('ledgerEditDate').value=row?.date||today();$('ledgerEditLabel').value=row?.label||'';\n $('ledgerEditIncome').value=row?.income??0;$('ledgerEditExpense').value=row?.expense??0;",
    " $('ledgerReimbursementAmount').value=targetKind==='reimbursement'?(row?.expense??''):'';$('ledgerEditDate').value=row?.date||today();$('ledgerEditLabel').value=row?.label||'';\n $('ledgerEditIncome').value=targetKind==='other'?(row?.income??''):'';$('ledgerEditExpense').value=targetKind==='other'?(row?.expense??''):'';"
  ],
  [
    " // Validate synchronously, BEFORE the full-screen spinner can appear.\n if(kind==='other'){\n  updateLedgerAmountValidity_();\n  if(!$('ledgerEditForm').reportValidity())return;\n }",
    " // Validate before entering the busy overlay. Native reportValidity presents\n // the reason at the first invalid field, not in a system-error dialog.\n updateLedgerAmountValidity_();\n if(!$('ledgerEditForm').reportValidity())return;"
  ],
  [
    " $('reimbursementBtn').addEventListener('click',()=>{$('payoutDate').value=today();syncPayoutWeekday_('payoutDate','payoutWeekday');",
    " $('reimbursementBtn').addEventListener('click',()=>{$('payoutDate').value=today();$('reimbursementAmount').value='';syncPayoutWeekday_('payoutDate','payoutWeekday');"
  ]
];
const formValidationUiEdits=[
  ["  toast(d.name+'さんのビジター申請を受け付けました');","  toast(d.name+'さんのビジター申請を受け付けました');\n  if(!['accepted','disabled'].includes(result.notificationStatus)){const n=$('visitorPageStatus')||$('visitorStatus');n.className='stage-system-message stage-system-message--warning';n.textContent=result.notificationStatus==='no_admin'?'申請は受け付けられました。現在、管理者がいないためLINE通知は送信されていません。管理者の復帰後に審査されます。':'申請は受け付けられましたが、管理者へのLINE通知を確認できません。必要に応じて管理者へご連絡ください。';}"],
  ["  const nameKana=$('stageRegistrationKana').value.normalize('NFKC').replace(/[\\\\s\\\\u00a0\\\\u3000]+/g,'');","  const nameKana=$('stageRegistrationKana').value.normalize('NFKC').replace(/[\\s\\u00a0\\u3000]+/g,'');"],
  [
    "   await window.SMStageUX.showError(new Error('氏名と全角カタカナの氏名カナを確認してください。'));return;",
    "   await window.SMStageUX.showError(Object.assign(new Error(!displayName||displayName.length>30?'氏名を1～30文字で入力してください。':'氏名カナは全角カタカナで入力してください。'),{formField:!displayName||displayName.length>30?'stageRegistrationName':'stageRegistrationKana'}));return;"
  ],
  [
    "if(!scheduleDateValid_(date)||date<today())throw new Error('本日以降の開催日を入力してください');",
    "if(!scheduleDateValid_(date)||date<today())throw Object.assign(new Error('本日以降の開催日を入力してください'),{formField:'scheduleDate'});"
  ],
  [
    "if(!match||Number(match[1])>23||Number(match[3])>23)throw new Error('時間帯を確認してください');",
    "if(!match||Number(match[1])>23||Number(match[3])>23)throw Object.assign(new Error('時間帯を確認してください'),{formField:'scheduleGuiStartHour'});"
  ],
  [
    "if(end<=start)throw new Error('終了時刻は開始時刻より後にしてください');",
    "if(end<=start)throw Object.assign(new Error('終了時刻は開始時刻より後にしてください'),{formField:'scheduleGuiStartHour'});"
  ],
  [
    "if(!place||place.length>100||remark.length>200)throw new Error('開催場所・備考を確認してください');",
    "if(!place||place.length>100)throw Object.assign(new Error('開催場所を確認してください'),{formField:'scheduleOtherPlace'});\n if(remark.length>200)throw Object.assign(new Error('備考は200文字以内で入力してください'),{formField:'scheduleRemark'});"
  ],
  [
    "if(!practice||practice.date<today())throw new Error('参加希望日を選択してください');",
    "if(!practice||practice.date<today())throw Object.assign(new Error('参加希望日を選択してください'),{formField:'visitorPractice'});"
  ],
  [
    "if(!name||name.length>60||/^[=+@]/.test(name)||nameKana.length>100||memo.length>200)\n  throw new Error('お名前・カナ・備考を確認してください');",
    "if(!name||name.length>60||/^[=+@]/.test(name))throw Object.assign(new Error('お名前を確認してください'),{formField:'visitorName'});\n if(nameKana&&!/^[ァ-ヶー・]{1,100}$/.test(nameKana))throw Object.assign(new Error('氏名カナはカタカナで100文字以内で入力してください'),{formField:'visitorKana'});\n if(memo.length>200)throw Object.assign(new Error('備考は200文字以内で入力してください'),{formField:'visitorMemo'});"
  ],
  [
    "if(request.memo.length>200||/[\\u0000-\\u001f]/.test(request.memo))\n   throw new Error('備考を確認してください');",
    "if(request.memo.length>200||/[\\u0000-\\u001f]/.test(request.memo))\n   throw Object.assign(new Error('備考を確認してください'),{formField:'attendanceMemo'});"
  ],
  [
    "if((category==='visitor')!==isVisitor)\n  throw new Error('ビジターへの変更はできません。ビジター申請を使用してください');",
    "if((category==='visitor')!==isVisitor)\n  throw Object.assign(new Error('ビジターへの変更はできません。ビジター申請を使用してください'),{formField:'participantCategory'});"
  ],
  [
    "if((category==='visitor')!==(p.category==='visitor'))\n    throw new Error('ビジターへの変更はできません。ビジター申請を使用してください');",
    "if((category==='visitor')!==(p.category==='visitor'))\n    throw Object.assign(new Error('ビジターへの変更はできません。ビジター申請を使用してください'),{formField:'categorySelect'});"
  ],
  [
    "if(!name||name.length>60||nameKana.length>100||!PM_CATEGORIES[category]||\n    memo.length>200||/^[=+@]/.test(name)||/^[=+@]/.test(nameKana))\n  throw new Error('お名前・区分・備考を確認してください');",
    "if(!name||name.length>60||/^[=+@]/.test(name)||nameKana.length>100||/^[=+@]/.test(nameKana)){\n  if(!isVisitor)throw new Error('登録済み会員情報を確認してください');\n  throw Object.assign(new Error('お名前・氏名カナを確認してください'),{formField:!name||name.length>60||/^[=+@]/.test(name)?'participantName':'participantKana'});\n }\n if(isVisitor&&nameKana&&!/^[ァ-ヶー・]{1,100}$/.test(nameKana))throw Object.assign(new Error('氏名カナはカタカナで入力してください'),{formField:'participantKana'});\n if(!PM_CATEGORIES[category])throw Object.assign(new Error('区分を確認してください'),{formField:'participantCategory'});\n if(memo.length>200)throw Object.assign(new Error('備考は200文字以内で入力してください'),{formField:'participantMemo'});"
  ]
];
const navigationUiEdits=[
 [" S.actor=await call('/api/session');\n if(S.actor.collectionAvailable)notice.textContent=", " S.actor=await call('/api/session');\n setupRegistration_();\n if(S.actor.collectionAvailable)notice.textContent="],
  [
    " $('stageRegistrationOpen').addEventListener('click',()=>{location.href='registration.html';});",
    " $('stageRegistrationOpen').addEventListener('click',()=>{if(S.actor?.participationAvailable===true&&['admin','duty'].includes(S.actor.role)&&!window.SMStageUX.isBusy()){close('manageDialog');location.href='/d1-app/liff/registration.html';}});"
  ],
  [
    " if(participation){for(const id of ['managePeople','visitorRegisterMenu','manageAttendance'])",
    " if(participation){for(const id of ['managePeople','visitorRegisterMenu','manageAttendance','stageRegistrationOpen'])"
  ]
];
const releaseUiEdits=[
 [" if(!participation&&!admin)throw Error('利用権限を確認できません');"," if(S.actor.developerFeaturesEnabled===true){$('d1DeveloperHeading').hidden=S.actor.developerAvailable!==true&&S.actor.developerEnrollmentAvailable!==true;window.SMD1DeveloperEnroll?.setup(S.actor);window.SMD1DeveloperPin?.setup(S.actor);window.SMD1DeveloperMaster?.setup(S.actor);if(S.actor.developerAvailable===true&&window.SMD1Transport?.observePerformance){const open=$('d1PerfOpen'),panel=$('perfBreakdown'),out=$('stageApiPerfText'),stop=$('d1PerfStop'),rows=[];open.hidden=false;open.disabled=false;open.addEventListener('click',()=>{rows.length=0;out.textContent='計測中：更新や画面の表示を行ってください。';panel.hidden=false;panel.open=true;stop.disabled=false;window.SMD1Transport.observePerformance(v=>{rows.push((v.ok?'✓ ':'! ')+(v.path==='auth/session'?'本人認証':v.path)+' '+v.ms+'ms');if(rows.length>40)rows.shift();out.textContent=rows.slice().reverse().join('\\n');});close('manageDialog');});stop.addEventListener('click',()=>{window.SMD1Transport.observePerformance(null);stop.disabled=true;});}$('d1LegacyTestHeading').hidden=true;for(const id of ['manageAttendance','stageRegistrationOpen','stageRolePreviewOpen']){$(id).hidden=true;$(id).disabled=true;}}\n if(!participation&&!admin)throw Error('利用権限を確認できません');"],
 [" if(!participation&&!admin)throw Error('利用権限を確認できません');"," {const open=$('d1EntryManageOpen'),allowed=S.actor?.role==='admin'&&S.actor?.tournamentEntryAvailable===true;open.hidden=!allowed;open.disabled=!allowed;open.onclick=()=>{if(open.hidden||open.disabled||S.actor?.role!=='admin'||S.actor?.tournamentEntryAvailable!==true||window.SMStageUX?.isBusy())return;location.href='/d1-app/liff/tournament-entry.html?view=manage&returnTo=management';};}\n if(!participation&&!admin)throw Error('利用権限を確認できません');"],
 ["async function loadLedger(isCurrent=()=>true){","function nativeLedgerItemLabel_(r){\n if(r.kind==='practice'){const p=r.practice;if(!p||p.date!==r.date||![2,3,4].includes(p.hours)||!p.place||!p.startTime||!p.endTime)throw Error('練習日程の取得結果を確認できません');return '練習開催：'+p.place+'('+p.hours+'h)';}\n if(r.kind==='reimbursement')return '立替精算：'+r.item;\n if(r.kind==='other')return '項目：'+r.label;\n return r.label;\n}\nasync function loadLedger(isCurrent=()=>true){"],
 ["window.SMDate.date(r.date),r.label,yen(r.income)","window.SMDate.date(r.date),nativeLedgerItemLabel_(r),yen(r.income)"],
 ["   td.textContent=values[i];\n   if(i===1&&r.receiptFileId){","   if(i===1){const item=document.createElement('span');item.className='native-ledger-item';item.textContent=values[i];td.append(item);}else td.textContent=values[i];\n   if(i===5&&r.receiptFileId){"],
 ["    td.append(link);\n   }\n   tr.append(td);","    const receipt=document.createElement('div');receipt.className='native-ledger-receipt';receipt.append(link);td.append(receipt);\n   }\n   tr.append(td);"],
  ["$('ledgerEditTitle').textContent=row?'収支を修正':'収支を追加';","$('ledgerEditTitle').textContent=row?'📊 収支を修正':'📊 収支を追加';$('ledgerEditDescription').textContent=row?'収支の内容を修正してください。':'登録区分を選択して、収支の内容を入力してください。';"],
  [
    "name.textContent='👤 '+p.name;",
    "name.textContent=(p.number?p.number+'. ':'👤 ')+p.name;"
  ],
  [
    "$('cashSave').disabled=invalid||legacy||!valid||snap.auditDate>today()||S.pending.size>0;",
    "$('cashSave').disabled=invalid||legacy||!valid||S.pending.size>0;\n const why=$('cashDisabledReason');why.textContent=!valid?'帳簿残高の確認が完了していないため、現金確認できません。':S.pending.size>0?'集金の保存処理中のため、現金確認できません。':'';why.hidden=!why.textContent;"
  ],
  ["if($('cashSave').disabled||!cashSnapshot?.found||cashSnapshot.auditDate>today())return;","if($('cashSave').disabled||!cashSnapshot?.found||S.pending.size>0)return;"],
  [
    "notice.textContent=S.actor.receiptAvailable?'D1移行中：集金・会計・対戦表・領収書'+(S.actor.guestShareAvailable?'・閲覧QR':'')+'が利用できます。':S.actor.guestShareAvailable?'D1移行中：集金・会計・対戦表・閲覧QRが利用できます。領収書は未接続です。':'D1移行中：集金・会計・対戦表が利用できます。領収書・閲覧QRは未接続です。';",
    "notice.textContent=S.actor.receiptAvailable&&S.actor.guestShareAvailable?'':S.actor.receiptAvailable?'閲覧QRは利用できません。':S.actor.guestShareAvailable?'領収書は利用できません。':'領収書・閲覧QRは利用できません。';notice.hidden=!notice.textContent;"
  ],
  [
    "PM.matchLocked?'対戦表がある日程は修正・削除できません':",
    "PM.matchLocked?'対戦表の履歴保存が完了するまで修正・削除できません':"
  ],
  [
    "function openLedger(){\n gateEdit();close('manageDialog');",
    "function openLedger(){\n gateEdit();"
  ],
  [
    "cashSnapshot=null;cashCountsState=blankCashCounts();renderCash();\n close('manageDialog');",
    "cashSnapshot=null;cashCountsState=blankCashCounts();renderCash();"
  ],
  [
    "function openScheduleMaster_(){\n gateEdit();close('manageDialog');",
    "function openScheduleMaster_(){\n gateEdit();setNativeMonth_('scheduleMonth',today().slice(0,7));"
  ],
  [
    "function openVisitorForm_(){\n if(!D1_STANDARD_PATH)gateEdit();else if(!S.actor?.participationAvailable)throw Error('利用権限を確認できません');close('manageDialog');",
    "function openVisitorForm_(){\n if(!D1_STANDARD_PATH)gateEdit();else if(!S.actor?.participationAvailable)throw Error('利用権限を確認できません');"
  ],
  [
    "function openMemberAttendance_(){\n close('manageDialog');",
    "function openMemberAttendance_(){"
  ],
  [
    "PM.practiceId=candidates[0]?.practiceId||'';\n gateEdit();close('manageDialog');",
    "PM.practiceId=candidates[0]?.practiceId||'';\n gateEdit();"
  ],
  [
    "const d=await call('/api/schedule/list');",
    "const month=$('scheduleMonth').value;lockNativeMonths_('scheduleMonth','schedulePrevMonth','scheduleNextMonth');const d=await call('/api/schedule/list',{month});"
  ],
  [
    "!scheduleDateValid_(r.date)||!Number.isSafeInteger(r.version)||typeof r.enabled!=='boolean'",
    "!scheduleDateValid_(r.date)||r.date.slice(0,7)!==month||!Number.isSafeInteger(r.version)||typeof r.enabled!=='boolean'"
  ],
  [
    "e.textContent='本日以降の開催予定はありません。';",
    "e.textContent='この月の開催予定はありません。';"
  ],
  [
    "btn.disabled=done||row.enabled&&action!=='delete'&&!(D1_STANDARD_PATH&&action==='edit'&&scheduleBeforeStart_(row));",
    "btn.disabled=row.date<today()||done||(row.enabled&&action!=='delete'&&!(D1_STANDARD_PATH&&action==='edit'&&scheduleBeforeStart_(row)));"
  ],
  [
    "close('scheduleEditDialog');SC.editing=null;\n  await loadScheduleMaster_();",
    "close('scheduleEditDialog');SC.editing=null;setNativeMonth_('scheduleMonth',data.date.slice(0,7));\n  await loadScheduleMaster_();"
  ],
  [
    "$('manageSchedules').addEventListener('click',openScheduleMaster_);",
    "$('manageSchedules').addEventListener('click',openScheduleMaster_);\n function refreshScheduleMonth_(){return readScreen_('scheduleDialog','練習日程を読み込んでいます…',isCurrent=>loadScheduleMaster_(isCurrent),undefined,true);}\n function stepScheduleMonth_(step){if(moveNativeMonth_('scheduleMonth',step))refreshScheduleMonth_();}\n $('scheduleMonth').addEventListener('change',refreshScheduleMonth_);\n $('schedulePrevMonth').addEventListener('click',()=>stepScheduleMonth_(-1));\n $('scheduleNextMonth').addEventListener('click',()=>stepScheduleMonth_(1));"
  ],
  [
    "$('attendanceAttending').value=response?.attending===false?'absent':'attend';",
    "$('attendanceAttending').value=response?.attendanceStatus==='undecided'?'undecided':response?.attending===false?'absent':'attend';$('attendanceAttending').querySelector('option[value=\"undecided\"]').disabled=response?.canChooseUndecided!==true;"
  ],
  [
    "attending:$('attendanceAttending').value==='attend',",
    "attending:$('attendanceAttending').value==='attend',attendanceStatus:$('attendanceAttending').value,"
  ],
  [
    "この日程は対戦表作成済み、または収支確定済みです",
    "この日程は収支確定済み、または保存状況の確認が必要です"
  ],
  [
    "$('memberMatchStart').onclick=()=>{location.href='/d1-app/liff/match.html';};",
    "$('memberMatchStart').onclick=()=>{location.href='/d1-app/liff/match-view.html';};"
  ],
  [
    "$('manageBtn').disabled=false;$('closeManage').disabled=false;",
    "$('manageBtn').disabled=false;$('closeManage').disabled=false;\n if(location.hash==='#manage'){history.replaceState(null,'',location.pathname);dialog('manageDialog');}"
  ],
  [
    "function ledgerLoadingRow_(month){",
    "// Month controls use the authenticated snapshot's actual populated months.\nfunction setNativeMonth_(id,month){const s=$(id);if(!Array.from(s.options).some(o=>o.value===month))s.add(new Option(month,month));s.value=month;}\nfunction lockNativeMonths_(id,prev,next){$(id).disabled=$(prev).disabled=$(next).disabled=true;}\nfunction renderNativeMonths_(id,prev,next,months,selected){\n if(!Array.isArray(months)||months.some(m=>typeof m!=='string'||!/^\\d{4}-(0[1-9]|1[0-2])$/.test(m))||new Set(months).size!==months.length)throw Error('対象月の取得結果を確認できません');\n const ordered=months.slice().sort(),s=$(id);\n s.replaceChildren(...[...new Set([...ordered,selected])].sort().map(m=>{const o=new Option(m.replace('-','年')+'月'+(ordered.includes(m)?'':'（明細なし）'),m);o.dataset.populated=ordered.includes(m)?'1':'0';return o;}));\n s.value=selected;s.disabled=false;$(prev).disabled=!ordered.some(m=>m<selected);$(next).disabled=!ordered.some(m=>m>selected);\n}\nfunction moveNativeMonth_(id,step){\n const s=$(id);if(s.disabled)return false;const populated=Array.from(s.options).filter(o=>o.dataset.populated==='1').map(o=>o.value);\n const target=step<0?populated.filter(m=>m<s.value).at(-1):populated.find(m=>m>s.value);\n if(!target)return false;s.value=target;return true;\n}\nfunction ledgerLoadingRow_(month){"
  ],
  [
    "$('prevMonth').disabled=true;$('nextMonth').disabled=true;",
    "lockNativeMonths_('ledgerMonth','prevMonth','nextMonth');"
  ],
  [
    "   $('prevMonth').disabled=false;\n   $('newLedgerRow').disabled=false;",
    "   $('newLedgerRow').disabled=false;"
  ],
  [
    "$('ledgerMonth').value=today().slice(0,7);",
    "setNativeMonth_('ledgerMonth',today().slice(0,7));"
  ],
  [
    "$('nextMonth').disabled=month>=(ledger.maxMonth||today().slice(0,7));",
    "renderNativeMonths_('ledgerMonth','prevMonth','nextMonth',ledger.availableMonths,month);"
  ],
  [
    " const [year,month]=$('ledgerMonth').value.split('-').map(Number);\n const dt=new Date(Date.UTC(year,month-1+amount,1)),next=dt.toISOString().slice(0,7);\n if(next>(S.ledger?.maxMonth||today().slice(0,7)))return;\n $('ledgerMonth').value=next;readLedgerScreen_(true);",
    " if(moveNativeMonth_('ledgerMonth',amount))readLedgerScreen_(true);"
  ],
  [
    " SC.rows=d.schedules.slice().sort((a,b)=>a.date.localeCompare(b.date)||a.startTime.localeCompare(b.startTime));",
    " SC.rows=d.schedules.slice().sort((a,b)=>a.date.localeCompare(b.date)||a.startTime.localeCompare(b.startTime));\n renderNativeMonths_('scheduleMonth','schedulePrevMonth','scheduleNextMonth',d.availableMonths,month);"
  ],
  [
    "const match=/^(\\d{1,2}):([0-5]\\d)\\s*-\\s*(\\d{1,2}):([0-5]\\d)$/.exec($('scheduleTimeSlot').value.trim());",
    "const match=/^(\\d{1,2}):([0-5]\\d)\\s*[～-]\\s*(\\d{1,2}):([0-5]\\d)$/.exec($('scheduleTimeSlot').value.trim());"
  ],
  [
    "row.startTime+'-'+row.endTime+",
    "row.startTime+'～'+row.endTime+"
  ],
  [
    "row?row.startTime+'-'+row.endTime:'9:00-13:00'",
    "row?row.startTime+'～'+row.endTime:'9:00～13:00'"
  ],
  [
    "select.replaceChildren(...AT.practices.map(p=>new Option(\n  window.SMDate.date(p.date)+'　'+(p.place||'開催場所未登録')+\n  '　'+p.startTime+'～'+p.endTime,p.practiceId)));",
    "select.replaceChildren(...AT.practices.map(p=>new Option(\n  window.SMDate.practiceLabel(p),p.practiceId)));"
  ],
  [
    "const d=visitorFormDraft_();VIS.draft=d;",
    "const d=visitorFormDraft_();VIS.draft=d;$('visitorRequestNote').value='';$('visitorRequestNote').setCustomValidity('');"
  ],
  [
    "const d=VIS.draft;close('visitorConfirmDialog');if(!d)return;",
    "const d=VIS.draft;if(!d)return;\n const field=$('visitorRequestNote'),contactNote=field.value.trim();\n field.setCustomValidity('');\n if(field.value.length>500||/[\\u0000-\\u0008\\u000b-\\u001f\\u007f]/.test(field.value)){field.setCustomValidity('連絡事項は500文字以内で入力してください。');field.reportValidity();return;}\n close('visitorConfirmDialog');"
  ],
  [
    "practiceId:d.practiceId,name:d.name,nameKana:d.nameKana,memo:d.memo",
    "practiceId:d.practiceId,name:d.name,nameKana:d.nameKana,memo:d.memo,contactNote"
  ],
  [
    "  VIS.draft=null;\n  $('visitorName').value='';",
    "  VIS.draft=null;$('visitorRequestNote').value='';\n  $('visitorName').value='';"
  ]
];
const scheduleShareUiEdits=[
 ['async function loadScheduleMaster_(isCurrent=()=>true){','async function loadScheduleMaster_(isCurrent=()=>true){\n window.SMD1LocalUI?.scheduleShareReady(false);'],
 ["if(D1_STANDARD_PATH)$('scheduleAdd').disabled=D1_TRANSPORT.pending();","if(D1_STANDARD_PATH)$('scheduleAdd').disabled=D1_TRANSPORT.pending();\n window.SMD1LocalUI?.scheduleShareReady(S.actor?.role==='admin');"],
 ["$('manageSchedules').addEventListener('click',openScheduleMaster_);","$('manageSchedules').addEventListener('click',openScheduleMaster_);\n window.SMD1LocalUI.bindScheduleShare(()=>S.actor?.role==='admin'&&$('scheduleDialog').open&&!$('scheduleReload').disabled);\n $('scheduleDialog').addEventListener('close',()=>window.SMD1LocalUI.scheduleShareReady(false));"]
];
const usabilityUiEdits=[
 ["const D1_STANDARD_PATH=['/d1-app/live.html','/d1-app/liff/live.html'].includes(location.pathname);","const D1_STANDARD_PATH=['/d1-app/live.html','/d1-app/liff/live.html','/d1-app/liff/access.html'].includes(location.pathname);"],
 ['function renderScheduleMaster_(){','function renderScheduleMaster_(){\n window.SMD1LocalUI?.schedule(SC.rows,$("scheduleMonth").value);'],
 [' if(!PM.people.length){',' window.SMD1LocalUI.sizeParticipantNumbers(list,PM.people);\n const visible=window.SMD1LocalUI.participantFilter($("participantTabs"),PM.people,renderParticipantManager_);\n if(!visible.length){'],
 [" if(!visible.length){"," if(window.SMD1ProxyAttendance?.sync({practiceId:PM.practiceId,available:!blocked&&PM.practices.some(p=>p.practiceId===PM.practiceId&&p.date>=today()),refresh:renderParticipantManager_,reload:isCurrent=>loadParticipants_(isCurrent,true)}))return;\n if(!visible.length){"],
 [' for(const p of PM.people){',' for(const p of visible){'],
 ["empty.textContent='この開催日の回答データはありません。';","empty.textContent='該当する回答はありません。';"],
 ["$('participantDeleteText').textContent=p.name+'さんの回答行を本当に削除しますか？'+\n  (p.collectionCompleted?'集金・帳簿残金も更新されます。':'');","$('participantDeleteText').textContent=p.name+'さんの回答と備考を削除しますか？ 作成済みの対戦表には反映されません。';"],
 ["btn.disabled=blocked||(action==='delete'&&isVisitorParticipant_(p));","btn.disabled=blocked||(action==='delete'&&(isVisitorParticipant_(p)||p.collectionCompleted));"],
 ["if(action==='delete'&&isVisitorParticipant_(p))","if(action==='delete'&&p.collectionCompleted)btn.title='集金済みの回答は削除できません';\n   if(action==='delete'&&isVisitorParticipant_(p))"],
 ["if(PM.uncertain||PM.financeLocked||PM.matchLocked||isVisitorParticipant_(p))return;","if(PM.uncertain||PM.financeLocked||PM.matchLocked||isVisitorParticipant_(p)||p.collectionCompleted)return;"],
 ["if(!p||PM.uncertain||isVisitorParticipant_(p))return;","if(!p||PM.uncertain||PM.financeLocked||PM.matchLocked||isVisitorParticipant_(p)||p.collectionCompleted)return;"],
 ["function renderParticipantManager_(){","function restoreParticipantEditor_(){const form=$('participantEditForm');if(!form)return;const owner=form.closest('details');if(owner){owner.querySelector('.participant-card-info').append(form.querySelector('.participant-card-details'));owner.querySelector('.participant-card-buttons').append(form.querySelector('.participant-btn-delete'));$('participantEditDialog').append(form);owner.open=false;}PM.editing=null;}\nfunction renderParticipantManager_(){\n restoreParticipantEditor_();"],
 ["    ['edit','修正','participant-btn-edit'],\n    ['delete','削除','participant-btn-delete']","    ['delete','削除','participant-btn-delete']"],
 // Reuse the LIFF roster header and keep management-only details/actions.
 ["  const card=document.createElement('div');card.className='participant-card-item';\n  const head=document.createElement('div');head.className='participant-card-title';\n  const person=document.createElement('span');person.className='participant-card-person';\n  const name=document.createElement('span');name.className='participant-card-name';\n  name.textContent=(p.number?p.number+'. ':'👤 ')+p.name;\n  const category=document.createElement('span');category.className='participant-card-category';\n  category.textContent=PM_CATEGORIES[p.category]||p.category;\n  person.append(name,category);\n  const attending=document.createElement('span');\n  attending.className='participant-card-attendance '+(p.attending?'is-attending':'is-absent');\n  attending.textContent=p.attending?'参加':'欠席';\n  head.append(person,attending);","  const card=window.SMD1LocalUI.participantCard(p,PM_CATEGORIES[p.category]||p.category);"],
 [`  if(p.memo){
   const note=document.createElement('div');note.className='participant-card-memo';
   note.textContent='📝 '+p.memo;info.append(note);
  }
  const actions=document.createElement('div');actions.className='participant-card-buttons';`,"  const actions=document.createElement('div');actions.className='participant-card-buttons';"],
 ["content.append(info,actions);card.append(head,content);list.append(card);","content.append(info,actions);window.SMD1LocalUI.participantManagementDetails(card,content);const detail=card.querySelector('details');detail.addEventListener('toggle',()=>{if(!detail.isConnected)return;if(!detail.open){if(detail.contains($('participantEditForm')))restoreParticipantEditor_();return;}if(!blocked){restoreParticipantEditor_();openParticipantEditor_(p,content,actions);}});list.append(card);"],
 ["if(!raw)return '未記録';","if(!raw)return '－';"],
 ["test(value)?value:'未記録';","test(value)?value:'－';"],
 ["registered.textContent='📅 登録日：'+displayDate(p.registeredAt);","registered.textContent='登録日時：'+displayDate(p.registeredAt)+' ／ 登録者：'+(p.registeredByName||'－');"],
 ["updated.textContent='🕒 更新日：'+\n   (!p.updatedAt?'未記録':p.updatedAt===p.registeredAt?'未更新':displayDate(p.updatedAt));","updated.textContent='更新日時：'+displayDate(p.updatedAt)+' ／ 更新者：'+(p.updatedByName||'－');"],
 ["action:'edit',expectedVersion:p.version,name,nameKana,","action:'edit',expectedVersion:p.version,...(p.registrationId?{registrationId:p.registrationId}:{}),name,nameKana,"],
 ["action:'delete',practiceId:p.practiceId,participantId:p.participantId,\n    expectedVersion:p.version});","action:'delete',practiceId:p.practiceId,participantId:p.participantId,\n    expectedVersion:p.version,...(p.registrationId?{registrationId:p.registrationId}:{})});"],
 ["function openParticipantEditor_(p){","function openParticipantEditor_(p,content,actions){"],
 [" dialog('participantEditDialog');"," const form=$('participantEditForm'),footer=form.querySelector('.modal-actions');footer.before(content.querySelector('.participant-card-details'));footer.prepend(actions.firstElementChild);content.insertBefore(form,actions);"],
 [" close('participantEditDialog');PM.editing=null;"," restoreParticipantEditor_(); // Saved inline editor."],
 [" $('participantEditCancel').addEventListener('click',()=>close('participantEditDialog'));"," $('participantEditCancel').addEventListener('click',restoreParticipantEditor_);"],
 ["function switchParticipantDate_(){","function switchParticipantDate_(){\n window.SMD1LocalUI.resetParticipantFilter($(\"participantTabs\"));"],
 ["async function loadParticipants_(isCurrent=()=>true){","async function loadParticipants_(isCurrent=()=>true,keepFilters=false){\n if(!keepFilters){window.SMD1ProxyAttendance?.invalidate();window.SMD1LocalUI.suspendParticipantFilter($(\"participantTabs\"));$(\"participantTabs\")?.replaceChildren();}"],
 ['PM.people=target?answer.participants:[];','PM.people=target?answer.participants.map(p=>({...p,attendanceStatus:p.attendanceStatus||(p.attending?"attend":"absent")})):[];'],
 ['function openParticipantManager_(){','function openParticipantManager_(){\n window.SMD1LocalUI.resetParticipantFilter($("participantTabs"));'],
 ['window.SMD1DeveloperMaster?.setup(S.actor);','window.SMD1DeveloperMaster?.setup(S.actor);window.SMD1LocalUI?.setup(S.actor);'],
 ["visitorAdminDialog:'visitorAdminRefresh',attendanceDialog:","visitorAdminDialog:'visitorAdminRefresh',attendanceDialog:"],
 ["$('participantAttendance').value=p.attending?'attend':'absent';","const undecidedOption=$('participantAttendance').querySelector('[value=undecided]');const allowUndecided=!isVisitor&&PM.practices.find(r=>r.practiceId===p.practiceId)?.date>today();undecidedOption.disabled=!allowUndecided;undecidedOption.hidden=isVisitor;$('participantAttendance').value=p.attendanceStatus||(p.attending?'attend':'absent');"],
 ["category,attending:$('participantAttendance').value==='attend',memo};","category,attending:$('participantAttendance').value==='attend',attendanceStatus:$('participantAttendance').value,memo};"],
 ['window.SMD1LocalUI?.setup(S.actor);','window.SMD1LocalUI?.setup(S.actor);window.SMD1AuditUI?.setup(S.actor);window.SMD1LineQuotaUI?.setup(S.actor);window.SMD1SystemStatusUI?.setup(S.actor);window.SMD1NotificationUI?.setup(S.actor);window.SMD1TournamentUI?.setup(S.actor);window.SMD1ManualMember?.setup(S.actor);window.SMD1ProxyAttendance?.setup(S.actor);'],
 ['.then(()=>{if(!D1_STANDARD_PATH)return window.SMLiveAccess?.openFromCheckLink?.();})','.then(()=>{if(D1_STANDARD_PATH&&document.body.dataset.nativeMenuScreen){const targets={cash:"cashCounter",ledger:"openLedger",participantManage:"managePeople",reimbursement:"reimbursementBtn",tournament:"d1TournamentOpen",adminManagement:"manageBtn",dutyManagement:"manageBtn"};const key=document.body.dataset.nativeMenuScreen,button=Object.hasOwn(targets,key)?$(targets[key]):null;if(!["admin","duty"].includes(S.actor?.role)||["tournament","adminManagement"].includes(key)&&S.actor?.role!=="admin"||!button||button.disabled||button.hidden)throw Error("利用権限を確認できません");button.click();return;}if(D1_STANDARD_PATH&&document.body.dataset.noticeAccess==="true")return window.SMLiveAccess?.openFromNoticeLink?.();if(!D1_STANDARD_PATH)return window.SMLiveAccess?.openFromCheckLink?.();})']
];
const faultIsolationUiEdits=[
  [
    "function showHomeReadError_(e){",
    "function nativeHomeMenuAllowed_(){\n return ['admin','duty'].includes(S.actor?.role)&&S.homeAccessDenied!==true;\n}\nfunction nativeHomeAuthorityError_(e){\n return [401,403].includes(e?.status)||['unauthorized','LINE_TOKEN_INVALID','forbidden','forbidden_csrf','forbidden_origin','authentication_state_changed','D1_UNSUPPORTED'].includes(e?.code);\n}\nasync function nativeInitialHomeRead_(){\n try{await reload(true);}catch(e){\n  // A failed finance snapshot is not a failed authenticated application boot.\n  // Do not absorb errors before the read has been invalidated, or auth denials.\n  if(!S.homeReadFailed||!nativeHomeMenuAllowed_())throw e;\n }\n}\nfunction showHomeReadError_(e){"
  ],
  [
    " const list=$('list');if(!list)return;\n // All red/yellow/blue/green system banners",
    " if(nativeHomeAuthorityError_(e))S.homeAccessDenied=true;\n const allowed=nativeHomeMenuAllowed_();\n const notice=$('d1HomeUnavailableNotice');\n if(notice)notice.hidden=!allowed;\n if(!allowed&&$('manageDialog')?.open)close('manageDialog');\n const list=$('list');if(!list)return;\n // All red/yellow/blue/green system banners"
  ],
  [
    "  error.textContent=e?.code==='REQUEST_TIMEOUT'?\n   '通信がタイムアウトしました（15秒）。更新してください。':\n   '集金データを読み込めませんでした。更新してください。';",
    "  const auth=S.homeAccessDenied===true;\n  const unknown=['D1_OPERATION_UNKNOWN','result_unknown','OPERATION_UNKNOWN','OPERATION_UNCONFIRMED'].includes(e?.code);\n  error.textContent=auth?'本人認証または権限を確認できません。LINEから開き直してください。':\n   unknown?'集金データを確認できません。結果不明の操作は再送せず、更新または運用管理で確認してください。':\n   e?.code==='REQUEST_TIMEOUT'||e?.name==='TimeoutError'?'集金データの読込がタイムアウトしました。更新してください。':\n   '集金データを読み込めませんでした。更新してください。';\n  if(!auth&&!unknown&&nativeHomeMenuAllowed_())error.textContent+=' 運用管理は利用できます。';"
  ],
  [
    " if($('refresh')&&S.pending.size===0)$('refresh').disabled=false;\n}\nasync function reload",
    " // Do not present stale totals as a current snapshot.\n for(const [id,label] of Object.entries({place:'場所',hours:'時間区分',count:'参加者',completedCount:'集金完了',income:'集金額',adjustmentDisplay:'当日補正',expenseDisplay:'支出',balance:'残金'})){\n  if($(id))$(id).textContent=label+'：--';\n }\n for(const id of ['adjustment','expense'])if($(id))$(id).value='';\n if($('manageBtn'))$('manageBtn').disabled=!allowed||S.pending.size>0;\n if($('refresh')&&S.pending.size===0)$('refresh').disabled=false;\n}\nasync function reload"
  ],
  [
    "el.disabled=pending||(S.homeReadFailed&&id!=='refresh')||",
    "el.disabled=id==='manageBtn'?(pending||!nativeHomeMenuAllowed_()):pending||(S.homeReadFailed&&id!=='refresh')||"
  ],
  [
    " const locked=!ledger||ledger.status==='confirmed'||access?.canCollect===false;",
    " const locked=S.homeReadFailed||!ledger||ledger.status==='confirmed'||access?.canCollect===false;"
  ],
  [
    "if(S.actor.collectionAvailable){await reload(true);$('refresh').disabled=false;S.timer=",
    "if(S.actor.collectionAvailable){await nativeInitialHomeRead_();$('refresh').disabled=false;S.timer="
  ],
  [
    "   S.paymentNeedsRefresh=false;S.homeReadFailed=false;",
    "   S.paymentNeedsRefresh=false;S.homeReadFailed=false;S.homeAccessDenied=false;\n   if($('d1HomeUnavailableNotice'))$('d1HomeUnavailableNotice').hidden=true;"
  ],
  [
    " $('manageBtn').addEventListener('click',()=>dialog('manageDialog'));",
    " $('manageBtn').addEventListener('click',()=>{if(nativeHomeMenuAllowed_()&&!$('manageBtn').disabled)dialog('manageDialog');});"
  ],
  [
    "||!button||button.disabled||button.hidden)throw Error(\"利用権限を確認できません\");button.click();return;",
    "||S.homeAccessDenied===true||!button||button.hidden)throw Error(\"利用権限を確認できません\");if(button.disabled){if(S.homeReadFailed&&[\"cash\",\"reimbursement\"].includes(key)){const menu=$(\"manageBtn\");if(menu&&!menu.disabled&&!menu.hidden){menu.click();return;}}throw Error(\"利用権限を確認できません\");}button.click();return;"
  ]
];
const finalScreenUiEdits=[
 [
  "  if(toolbar)toolbar.insertAdjacentElement('afterend',status);\n  else screen.querySelector('h2')?.insertAdjacentElement('afterend',status);",
  "  const region=window.SMStageUX?.messageRegion?.(screen);\n  if(region)region.append(status);\n  else if(toolbar)toolbar.insertAdjacentElement('afterend',status);\n  else screen.querySelector('h2')?.insertAdjacentElement('afterend',status);"
 ]
];
const receiptProgressUiEdits=[
  [
    "async function call(path,payload={}){\n if(D1_STANDARD_PATH){if(!D1_TRANSPORT)throw new Error('D1接続機能を読み込めません。');return D1_TRANSPORT.call(path,payload);}",
    "async function call(path,payload={},onReceiptProgress){\n if(D1_STANDARD_PATH){if(!D1_TRANSPORT)throw new Error('D1接続機能を読み込めません。');return D1_TRANSPORT.call(path,payload,onReceiptProgress);}"
  ],
  [
    "async function uploadReceipt_(file,row){\n const prepared=await prepareReceiptFile_(file);\n if(!prepared)throw new Error('領収書を選択してください');\n if(!row?.rowId||!Number.isSafeInteger(row.version))throw new Error('収支行を確認できません。更新してください');\n return call('/api/receipt/upload',{operationId:uuid(),rowId:row.rowId,\n  expectedVersion:row.version,fileName:prepared.name,mimeType:prepared.type,\n  base64:await receiptBase64_(prepared)});\n}",
    "async function uploadReceipt_(file,row){\n // UI-only callback. A display failure must never change the write outcome.\n const phase=n=>{try{window.SMStageUX?.receiptProgress?.(n);}catch{}};\n phase(0);\n try{\n  const prepared=await prepareReceiptFile_(file);\n  if(!prepared)throw new Error('領収書を選択してください');\n  if(!row?.rowId||!Number.isSafeInteger(row.version))throw new Error('収支行を確認できません。更新してください');\n  const base64=await receiptBase64_(prepared);\n  phase(1);\n  const result=await call('/api/receipt/upload',{operationId:uuid(),rowId:row.rowId,\n   expectedVersion:row.version,fileName:prepared.name,mimeType:prepared.type,base64},phase);\n  if(['skipped','not_confirmed'].includes(result?.status))phase(null);\n  else phase(3);\n  return result;\n }catch(e){phase(null);throw e;}\n}"
  ]
];
const homeCashUiEdits=[
 [" const pending=S.pending.size>0,ledger=S.overview?.ledger,access=S.overview?.collectionAccess;"," const pending=S.pending.size>0,ledger=S.overview?.ledger,access=S.overview?.collectionAccess;\n const footerCash=$('homeCashCounter');if(footerCash)footerCash.disabled=!homeCashAvailable_();"],
 ["function openCash(){","function homeCashAvailable_(){return !!(CASH&&S.actor?.collectionAvailable&&['admin','duty'].includes(S.actor.role)&&!S.homeReadFailed&&S.homeAccessDenied!==true&&!S.paymentNeedsRefresh&&!S.pending.size&&S.practiceId&&S.overview?.practice?.practiceId===S.practiceId&&$('cashCounter')?.disabled===false);}\nfunction openCash(){"],
 [" $('cashCounter').addEventListener('click',openCash);"," $('cashCounter').addEventListener('click',openCash);\n $('homeCashCounter')?.addEventListener('click',()=>{if(homeCashAvailable_())openCash();});"],
];
const dutyTodoUiEdits=[["function syncPaymentControls(){","function syncPaymentControls(){\n try{("+renderDutyTodo.toString()+")($(\'d1DutyTodo\'),S,"+dutyTodoSnapshot.toString()+");}catch{const todo=$(\'d1DutyTodo\');if(todo)todo.hidden=true;}"],...[
 [
  "try{d=await call('/api/overview',{practiceId:S.practiceId,selectEligible:true});}",
  "try{const ev=S.todoEvidence;const same=!refreshDates&&S.todoReceiptUncertain!==selected&&ev?.practiceId===selected;const hint=same&&typeof ev.receiptCursor==='string'&&typeof ev.receiptCheckPending==='boolean'?{todoReceiptCursor:ev.receiptCursor}:{};d=await call('/api/overview',{practiceId:S.practiceId,selectEligible:true,...hint,...(!refreshDates&&S.todoEvidenceDeferred===selected&&selected?{todoDeferEvidence:true}:{})});}"
 ],
 [
  "S.practiceId=target;$('date').value=target;S.overview=d;",
  "if(d.ledger&&d.practice){const l=d.ledger,ev=S.todoEvidence;if(l.todoEvidenceUnavailable===true){S.todoEvidence=null;S.todoEvidenceDeferred=d.practice.practiceId;}else{if(l.receiptCheckPending===null&&ev?.practiceId===d.practice.practiceId&&typeof ev.receiptCursor==='string'&&typeof ev.receiptCheckPending==='boolean')l.receiptCheckPending=ev.receiptCheckPending;S.todoEvidence={practiceId:d.practice.practiceId,receiptCheckPending:l.receiptCheckPending,receiptCursor:l.receiptCursor};S.todoEvidenceDeferred=l.todoEvidenceDiagnostic&&l.todoEvidenceDiagnostic!=='ok'&&!l.receiptCursor?d.practice.practiceId:null;}}else{S.todoEvidence=null;S.todoEvidenceDeferred=null;}\n   S.todoReceiptUncertain=null;\n   S.practiceId=target;$('date').value=target;S.overview=d;"
 ],
 [
  "let result;try{result=await uploadReceipt_(file,target);}catch(e){if(!S.actor?.receiptOptionalAvailable)throw e;",
  "let result;try{result=await uploadReceipt_(file,target);}catch(e){if(!S.actor?.receiptOptionalAvailable){if(['D1_OPERATION_UNKNOWN','OPERATION_UNKNOWN','OPERATION_UNCONFIRMED','result_unknown','REQUEST_TIMEOUT'].includes(e?.code)||e?.name==='TimeoutError'){S.todoReceiptUncertain=S.practiceId;syncPaymentControls();}throw e;}"
 ]
]];
// #1249 native-only collection layout. Keep the ordered edits reversible.
const collection1249UiEdits=[
 ["$('list').replaceChildren(notice);","$('collectionRows').replaceChildren(notice);"],
 ["$('list').replaceChildren();","$('collectionRows').replaceChildren();"],
 [" const list=$('list');if(!list)return;\n // All red"," const list=$('list'),rows=$('collectionRows');if(!list||!rows)return;\n // All red"],
 [" list.replaceChildren();\n for(const id of ['reimbursementBtn'"," rows.replaceChildren();\n for(const id of ['reimbursementBtn'"],
 ["const list=$('list'),pos=list.scrollTop;list.replaceChildren();","const list=$('list'),rows=$('collectionRows'),pos=list.scrollTop;rows.replaceChildren();\n const digits=participants.reduce((n,p)=>Math.max(n,p.number?String(p.number).length:0),0);list.style.setProperty('--roster-number-width',digits?'calc('+digits+'ch + 0.7ch)':'0px');list.style.setProperty('--roster-number-gap',digits?'4px':'0px');"],
 ["card.append(info,wrapper);list.append(card);setupLongPress(cat,p);","card.append(info,wrapper);rows.append(card);setupLongPress(cat,p);"],
 ["nameRow.className='name-row';\n   const name=document.createElement('span');name.className='name';name.textContent=(p.number ? (p.number+'. ') : '')+M.normalizeName(p.name);","nameRow.className='name-row participant-card-person';\n   const number=document.createElement('span');number.className='participant-card-number';number.textContent=p.number?p.number+'.':'';const name=document.createElement('span');name.className='name participant-card-name';name.textContent=M.normalizeName(p.name);"],
 ["cat.className='type long-press-type';","cat.className='type long-press-type participant-card-category';"],
 ["amt.className='amount';","amt.className='amount participation-fee';"],
 ["nameGroup.className='collection-name-group';","nameGroup.className='participant-card-name-group';"],
 ["nameGroup.append(name,kana);\n   nameRow.append(nameGroup,cat,amt);info.append(nameRow);","const categoryItem=document.createElement('span');categoryItem.className='participation-category-stack';categoryItem.append(cat,amt);nameGroup.append(name,categoryItem,kana);\n   nameRow.append(number,nameGroup);info.append(nameRow);"],
 ["memo.textContent='📝 '+p.memo;info.append(memo);","memo.textContent='📝 '+p.memo;nameGroup.append(memo);"]
];
const parking1259UiEdits=[
 ['currentId=practiceId;const g=++generation;select.disabled=refresh.disabled=true;','currentId=practiceId;const g=++generation;status.setAttribute("data-sky-transient","false");select.disabled=refresh.disabled=true;'],
 ["if(g===generation){status.className='stage-system-message stage-system-message--success';status.textContent='許可者をコピーしました。';}","if(g===generation&&!copy.disabled){status.setAttribute('data-sky-transient','true');status.className='stage-system-message stage-system-message--success';status.textContent='許可者をコピーしました。';}"],
 ["if(g===generation){status.className='stage-system-message stage-system-message--warning';status.textContent='この端末ではコピーできませんでした。';}","if(g===generation&&!copy.disabled){status.setAttribute('data-sky-transient','true');status.className='stage-system-message stage-system-message--warning';status.textContent='この端末ではコピーできませんでした。';}"]
];
function legacyAssets(root){
 const assets=Object.fromEntries(files.map(name=>[name,fs.readFileSync(path.join(root,name),'utf8')]));
 const errorCatalog=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-errors.js'),'utf8');
 const replaceAsset=(name,from,to)=>{if(assets[name].split(from).length!==2)throw Error('native error UI contract changed: '+name+' '+from.slice(0,160));assets[name]=assets[name].replace(from,to);};
 // Native-only shared taxonomy. Keep legacy GAS/Pages files unchanged.
 for(const name of ['stage-ui.js','match-confirm.js','registration.js'])assets[name]=errorCatalog+'\n'+assets[name];
 // Replace the entire superseded implementation in native output; never
 // retain unreachable legacy error functions or modify the legacy sources.
 const replaceErrorFunction=(name,pattern,replacement)=>{
  const matches=[...assets[name].matchAll(pattern)];
  if(matches.length!==1)throw Error('native error function contract changed: '+name);
  replaceAsset(name,matches[0][0],replacement);
 };
 replaceErrorFunction('stage-ui.js',/^ function errorDetails\(e\)\{[\s\S]*?^ \}\n(?= function inlineError\()/gm,' function errorDetails(e){return w.SMD1Errors.details(e); }\n');
 replaceErrorFunction('match-confirm.js',/^  function errorDetails\(error, labelForId\) \{[\s\S]*?^  \}\n(?=\n  global\.SMMatchConfirm =)/gm,"  function errorDetails(error, labelForId) {return global.SMD1Errors.details(error,'MATCH');}\n");
 // Match inline error intentionally retains message alone.
 replaceAsset('registration.js'," const message=safeError(e);setStatus('error',message);"," const detail=window.SMD1Errors.details(e,'REGISTRATION'),message=detail.message;setStatus('error',message);\n $('registrationErrorTitle').textContent=detail.title;");
 replaceErrorFunction('registration.js',/^function safeError\(e\)\{[\s\S]*?^\}\n(?=function error\(e\)\{)/gm,'');
 if(/\bsafeError\b/.test(assets['registration.js']))throw Error('native registration obsolete error reference');
 // All native popups share explicit semantic types. No color inferred from text.
 assets['stage-ui.css']+=`
.stage-ui [data-popup-kind]{box-sizing:border-box}
.stage-ui dialog[data-popup-kind="screen"],.stage-ui dialog[data-popup-kind="edit"],.stage-ui dialog[data-popup-kind="info"]{border:1px solid #bfc5cc}
.stage-ui dialog[data-popup-kind="confirm"],.stage-ui #matchConfirmOverlay[data-popup-kind="confirm"] .match-modal-box{border:2px solid #1976d2!important}
.stage-ui dialog[data-popup-kind="danger"],.stage-ui dialog[data-popup-kind="warning"],.stage-ui #matchConfirmOverlay[data-popup-kind="danger"] .match-modal-box{border:2px solid #d69e00!important}
.stage-ui dialog[data-popup-kind="error"],.stage-ui #matchConfirmOverlay[data-popup-kind="error"] .match-modal-box{border:2px solid #c62828!important}
.stage-ui #stageErrorTitle,.stage-ui #registrationErrorTitle,.stage-ui #guestErrorTitle,.stage-ui .match-modal-is-error #matchConfirmTitle{color:#a32020;overflow-wrap:anywhere;white-space:normal}
.stage-ui #stageErrorMessage,.stage-ui #registrationErrorMessage,.stage-ui #guestErrorText,.stage-ui #accessConfirmV2[data-popup-kind="error"] #accessConfirmMessageV2,.stage-ui .match-modal-is-error #matchConfirmMessage{background:transparent;border:0;padding:0;color:var(--ui-text,#263746);font-weight:400;white-space:pre-line;overflow-wrap:anywhere}
.stage-ui #matchConfirmOverlay[data-popup-kind="confirm"] #matchConfirmOk{background:#2e7d32;color:#fff}
.stage-ui #matchConfirmOverlay[data-popup-kind="danger"] #matchConfirmOk{background:#c62828;color:#fff}
.stage-ui #matchConfirmOverlay[data-popup-kind="error"] #matchConfirmOk{background:#eef2f7;color:#334e65;border:1px solid #cfd8df}
.stage-ui.registration-page #registrationSubmit,.stage-ui.registration-page #registrationConfirmSubmit{background:#2e7d32;color:#fff;border-color:#2e7d32}
.stage-ui.registration-page #registrationRefresh,.stage-ui.registration-page #attendanceReload,.stage-ui.registration-page #attendanceAuth{background:#1976d2;color:#fff;border-color:#1976d2}
.stage-ui #accessConfirmV2[data-popup-kind="error"] #accessConfirmTitleV2{color:#a32020}
`;
 replaceAsset('match-confirm.js',"    root().classList.toggle('match-modal-is-error', isError);","    root().classList.toggle('match-modal-is-error', isError);\n    root().setAttribute('data-popup-kind',isError?'error':danger?'danger':'confirm');");
 replaceAsset('match-confirm.js',"confirmLabel: '確認した', isError: true","confirmLabel: '閉じる', isError: true");
 replaceAsset('live-access-v2.js',"   okay.className=error?'btn-blue':d.danger?'access-danger-v2':'btn-green';","   okay.className=error?'btn-outline':d.danger?'access-danger-v2':'btn-green';\n   confirmDialog.setAttribute('data-popup-kind',error?'error':d.danger?'danger':'confirm');");
 replaceAsset('visitor-approval.js',"  $('visitorDecisionConfirm').className=action==='reject'?'btn-danger':'btn-green';","  $('visitorDecisionConfirm').className=action==='reject'?'btn-danger':'btn-green';\n  $('visitorDecisionDialog').setAttribute('data-popup-kind',action==='reject'?'danger':'confirm');");
 // Restore an existing confirmed action is a secondary operation (gray button);
 // danger confirmations are yellow while execution of deletion stays red.
 replaceAsset('live.js',"     button.className='btn-green';button.textContent='確定解除';","     button.className='btn-outline';button.textContent='確定解除';");
 replaceAsset('live.js'," $('doConfirmAction').className=act==='delete'?'btn-danger':'btn-green';"," $('doConfirmAction').className=act==='delete'?'btn-danger':act==='unlock'?'btn-outline':'btn-green';\n $('confirmActionDialog').setAttribute('data-popup-kind',act==='delete'?'danger':'confirm');");
 replaceAsset('live.js'," $('scheduleActionSubmit').className=action==='delete'?'btn-danger':'btn-green';"," $('scheduleActionSubmit').className=action==='delete'?'btn-danger':'btn-green';\n $('scheduleActionDialog').setAttribute('data-popup-kind',action==='delete'?'danger':'confirm');");

 let html=fs.readFileSync(path.join(root,'live.html'),'utf8');
 const replace=(from,to)=>{if(!html.includes(from))throw Error('legacy UI asset contract changed');html=html.replace(from,to);};
 replace('<script src="runtime-config.js?v=164a"></script>','<script src="d1-live-transport.js"></script>');
 replace('<script src="https://static.line-scdn.net/liff/edge/2/sdk.js"></script>','');
 replace('href="https://liff.line.me/2012602642-XBSkXduO"','href="/d1-app/"');
 replace('検証用LIFFを開く','認証画面へ戻る');
 // Native production-facing home does not link back to the diagnostic auth page.
 replace('>接続試験</small>','>D1移行中</small>');
 let registration=fs.readFileSync(path.join(root,'registration.html'),'utf8');
 // Same-origin BFF remains the only registration auth/transport. The LIFF SDK
 // is restored solely for closeWindow (supported before init in SDK v2.4+).
 registration=registration.replace('<script src="runtime-config.js?v=1686-registration-liff"></script>','<script src="d1-registration-transport.js"></script>').replace('<script src="https://static.line-scdn.net/liff/edge/2/sdk.js"></script>','<script src="https://static.line-scdn.net/liff/edge/2/sdk.js" defer></script>');
 if(registration.includes('runtime-config.js')||!registration.includes('https://static.line-scdn.net/liff/edge/2/sdk.js" defer')||!registration.includes('d1-registration-transport.js'))throw Error('registration asset contract changed');
 replaceAsset('registration.js',"$('registrationClose').addEventListener('click',()=>{if(window.liff?.isInClient?.())window.liff.closeWindow();else if(history.length>1)history.back();else window.close();});","$('registrationClose').addEventListener('click',()=>{try{if(window.liff?.isInClient?.()){window.liff.closeWindow();return;}}catch{} if(history.length>1){history.back();return;}try{window.close();}catch{} setStatus('warning','画面を閉じられない場合は、LINEまたはブラウザの閉じる操作をご利用ください。');});");
 assets['registration.html']=registration;assets['d1-registration-transport.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-access-signal.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'d1-staging/app-native/d1-registration-transport.js'),'utf8');
 for(const name of ['attendance.html','d1-attendance.js','d1-attendance.css'])
  assets[name]=fs.readFileSync(path.join(root,'d1-staging/app-native',name),'utf8');
 assets['d1-attendance.js']=errorCatalog+'\n'+assets['d1-attendance.js'];
 for(const name of ['my-smash.html','my-smash-gacha.html','d1-my-smash.js','d1-my-smash.css','d1-my-smash-gacha.js','d1-my-smash-admin.js','d1-my-smash-managed-ui.js','d1-my-smash-art.js','d1-my-smash-image.js','d1-my-smash-image-ui.js','d1-my-smash-admin-inventory.js','d1-my-smash-titles.js','d1-my-smash-reveal.js','d1-my-smash-court.js','d1-my-smash-movie.js','d1-my-smash-movie-data.js','d1-my-smash-uniform-logo.js'])assets[name]=fs.readFileSync(path.join(root,'d1-staging/app-native',name),'utf8');
 assets['d1-my-smash-admin.js']=errorCatalog+'\n'+assets['d1-my-smash-admin.js'];
 // Versioned, non-personal generated artwork. Never embed member-uploaded images.
 const sampleData=JSON.parse(fs.readFileSync(path.join(root,'d1-staging/app-native/d1-my-smash-sample-v1.json'),'utf8'));
 const sampleIds=Array.from({length:24},(_,i)=>'S'+String(i+1).padStart(2,'0'));
 if(Object.keys(sampleData).length!==sampleIds.length)throw Error('Sample art count mismatch');
 for(const id of sampleIds){const v=sampleData[id],b=Buffer.from(v?.base64||'','base64');if(!v||b.length!==v.bytes||b.length>40000||b.toString('base64')!==v.base64||b.toString('ascii',0,4)!=='RIFF'||b.toString('ascii',8,12)!=='WEBP'||require('node:crypto').createHash('sha256').update(b).digest('hex')!==v.sha256)throw Error('Sample art digest mismatch: '+id);assets['smash-sample-v1-'+id+'.webp']=v.base64;}
 Object.assign(assets,require('./my-smash-nr-art.cjs').loadNrArtworkUpdates(root).assets);
 for(const m of assets['attendance.html'].matchAll(/(?:src|href)="([^"]+)"/g)){
  const v=m[1].split('?')[0];
  if(v==='https://static.line-scdn.net/liff/edge/2/sdk.js'||v==='d1-live-transport.js')continue;
  if(!Object.hasOwn(assets,v))throw Error('unexpected attendance asset: '+v);
 }
 let match=fs.readFileSync(path.join(root,'match.html'),'utf8');
 match=match.replace('<script src="runtime-config.js?v=163c"></script>','<script src="d1-live-transport.js"></script>').replace('<script src="https://static.line-scdn.net/liff/edge/2/sdk.js"></script>','<script src="https://static.line-scdn.net/liff/edge/2/sdk.js" async></script>').replace('<body class="stage-ui">','<body class="stage-ui" data-match-mode="management">').replace('</h1><div id="accessQrHeader"','</h1><div class="native-match-header-actions"><div id="accessQrHeader"').replace('</button></div></header>','</button></div><button type="button" id="matchClose" class="btn-outline">✕ 閉じる</button></div></header>');
 if(match.includes('runtime-config.js')||!match.includes('id="matchClose"')||!match.includes('d1-live-transport.js'))throw Error('match asset contract changed');
 for(const m of match.matchAll(/(?:src|href)="([^"]+)"/g)){const v=m[1].split('?')[0];if(v.startsWith('/d1-app/')||v==='https://static.line-scdn.net/liff/edge/2/sdk.js')continue;if(v!=='d1-live-transport.js'&&!Object.hasOwn(assets,v))throw Error('unexpected match asset: '+v);}
 assets['match.html']=match;
 // Reuse the original guest page and rendering; only swap the API transport.
 let guest=fs.readFileSync(path.join(root,'guest.html'),'utf8');
 guest=guest.replace('connect-src https://zenryoku-smash-staging-api.hitori-ojisan-52.workers.dev','connect-src \'self\'');
 let guestJs=fs.readFileSync(path.join(root,'guest.js'),'utf8');
 guestJs=guestJs.replace("const API='https://zenryoku-smash-staging-api.hitori-ojisan-52.workers.dev/api/match/guest';","const API='/d1-app/v1/match/guest';")
  .replace("headers:{'Content-Type':'application/json'},body:JSON.stringify({token}),cache:'no-store'","headers:{'Content-Type':'application/json','x-zs-request':'1'},credentials:'omit',body:JSON.stringify({token}),cache:'no-store'");
 if(guest.includes('workers.dev')||guestJs.includes('workers.dev')||!guestJs.includes("'x-zs-request':'1'"))throw Error('guest asset contract changed');
 assets['guest.html']=guest;assets['guest.js']=errorCatalog+'\n'+guestJs;
 replaceAsset('guest.js'," const message=guestErrorText_(e);"," const detail=window.SMD1Errors.details(e,'MATCH'),message=detail.message;\n $('guestErrorTitle').textContent=detail.title;");
 replaceErrorFunction('guest.js',/^function guestErrorText_\(e\)\{[\s\S]*?^\}\n(?=function showGuestError_\(e\)\{)/gm,'');
 if(/\bguestErrorText_\b/.test(assets['guest.js']))throw Error('native guest obsolete error reference');
 replaceAsset('guest.js',"if(!resp.ok||!result.ok)throw Error(result.error||'対戦表を取得できません');","if(!resp.ok||!result.ok)throw Object.assign(Error('対戦表を取得できません'),{code:result.error,status:resp.status,apiPath:'/api/match/guest'});");
 replaceAsset('guest.js',"throw Error('閲覧リンクが無効です。担当者から新しいQRをご案内ください。');","throw Object.assign(Error('閲覧リンクが無効です'),{code:'GUEST_LINK_INVALID',apiPath:'/api/match/guest'});");
 replaceAsset('guest.js',"$('guestErrorClose').addEventListener('click',()=>$('guestErrorDialog').close());","$('guestErrorClose').addEventListener('click',()=>$('guestErrorDialog').close());\n$('guestErrorDialog').addEventListener('cancel',e=>e.preventDefault());");
 replaceAsset('registration.js',"$('registrationErrorClose').addEventListener('click',()=>$('registrationError').close());","$('registrationErrorClose').addEventListener('click',()=>$('registrationError').close());\n$('registrationError').addEventListener('cancel',e=>e.preventDefault());");
 html=html.replace('<button id="visitorMemberStart"','<button id="memberMatchStart" type="button" class="btn-outline" disabled>🏸 対戦表</button><button id="visitorMemberStart"');
 // Native-only admin archive review, reusing the standard toolbar and busy/error handling.
 replace('<span class="manage-section-heading" role="heading" aria-level="3">検証用メニュー</span>','<span id="d1DeveloperHeading" class="manage-section-heading" role="heading" aria-level="3" hidden>開発者メニュー</span><button id="d1DeveloperEnrollOpen" type="button" class="btn-blue" hidden disabled>🔐 開発者の初回登録</button><button id="d1DeveloperPinOpen" type="button" class="btn-outline" hidden disabled>パスフレーズ設定</button><button id="d1DeveloperMasterOpen" type="button" class="btn-outline" hidden disabled>パスフレーズ設定</button><button id="d1PerfOpen" type="button" class="btn-outline" hidden disabled>通信時間の計測</button><button id="d1ArchiveOpen" type="button" class="btn-outline" hidden disabled>削除履歴の確認</button><span id="d1LegacyTestHeading" class="manage-section-heading" role="heading" aria-level="3">検証用メニュー</span>');
 replace('<script src="date-format.js?v=1664"></script>','<dialog id="d1ArchiveDialog" class="stage-has-toolbar" aria-labelledby="d1ArchiveTitle"><div class="stage-dialog-toolbar"><h2 id="d1ArchiveTitle">削除履歴の確認</h2><div class="stage-dialog-toolbar-actions"><button id="d1ArchiveClose" type="button" class="btn-outline stage-dialog-top-close">✕ 閉じる</button></div></div><p id="d1ArchiveNotice" class="stage-system-message stage-system-message--neutral">削除済み日程の保全状況を確認できます。復元・再実行・削除は行いません。</p><div id="d1ArchiveRecords"></div><div class="modal-actions"><button id="d1ArchiveRefresh" type="button" class="btn-outline">更新</button><button id="d1ArchiveOlder" type="button" class="btn-outline" disabled>次の5件</button></div></dialog><script src="date-format.js?v=1664"></script>');
 replace('<script src="d1-live-transport.js"></script>','<script src="d1-live-transport.js"></script><script src="d1-archive-review.js"></script>');
 assets['d1-archive-review.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-archive-review.js'),'utf8');
 const live=assets['live.js'];
 const marker=" const admin=S.actor.role==='admin',participation=S.actor.participationAvailable===true,manager=['admin','duty'].includes(S.actor.role);";
 if(!live.includes(marker)||!live.includes('領収書・閲覧QR等は未接続です。'))throw Error('native archive UI contract changed');
 assets['live.js']=live.replace(marker,marker+"\n window.SMD1ArchiveReview?.setup(S.actor);\n window.SMD1ReceiptReview?.setup(S.actor);\n window.SMD1MatchArchive?.setup(S.actor);").replace("notice.textContent='D1移行中：集金・会計・対戦表が利用できます。領収書・閲覧QR等は未接続です。';","notice.textContent=S.actor.guestShareAvailable?'D1移行中：集金・会計・対戦表・閲覧QRが利用できます。領収書は未接続です。':'D1移行中：集金・会計・対戦表が利用できます。領収書・閲覧QRは未接続です。';");
 for(const [from,to] of [...receiptUiEdits,...navigationUiEdits,...ledgerInputUiEdits,...formValidationUiEdits,...releaseUiEdits]){if(assets['live.js'].split(from).length!==2)throw Error('native receipt UI contract changed');assets['live.js']=assets['live.js'].replace(from,to);}
 assets['style.css']+='\n.stage-ui .toast.receipt-optional-warning{background:#fff3cd;color:#663c00;border:1px solid #d8ae57}\n';
 replace('<iframe id="receiptPreviewPdf" class="receipt-preview-pdf" title="領収書PDF" hidden></iframe>','<div id="receiptPdfStatus" class="stage-system-message" role="status" hidden></div><div id="receiptPreviewPdf" class="receipt-pdf-canvas" hidden><div class="modal-actions"><button id="receiptPdfPrev" type="button" class="btn-outline" disabled>前のページ</button><span id="receiptPdfPage"></span><button id="receiptPdfNext" type="button" class="btn-outline" disabled>次のページ</button></div><div id="receiptPdfCanvas"></div></div>');
 replace('<button id="d1ArchiveOpen"','<button id="d1ReceiptReviewOpen" type="button" class="btn-outline" hidden disabled>領収書の保存状況確認</button><button id="d1ArchiveOpen"');
 replace('<script src="date-format.js?v=1664"></script>','<dialog id="d1ReceiptReviewDialog" class="stage-has-toolbar" aria-labelledby="d1ReceiptReviewTitle"><div class="stage-dialog-toolbar"><h2 id="d1ReceiptReviewTitle">領収書管理</h2><div class="stage-dialog-toolbar-actions"><button id="d1ReceiptReviewClose" type="button" class="btn-outline stage-dialog-top-close">✕ 閉じる</button></div></div><section id="d1ReceiptReviewSection"><div class="d1-section-heading"><h3>保存結果不明のアップロード照合</h3><button id="d1ReceiptReviewRefresh" type="button" class="btn-blue">🔄 更新</button></div><p class="stage-system-message stage-system-message--neutral">この照合では、アップロード結果が不明な領収書の保存状況だけを確認します。</p><div id="d1ReceiptReviewRecords"></div><div class="modal-actions"><button id="d1ReceiptReviewNext" type="button" class="btn-outline" disabled>次の5件</button></div></section></dialog><script src="date-format.js?v=1664"></script>');
 replace('<script src="d1-archive-review.js"></script>','<script src="d1-archive-review.js"></script><script src="native-receipt-preview.js"></script><script src="d1-receipt-review.js"></script>');
 replace('<button id="d1ArchiveOpen"','<button id="d1MatchArchiveOpen" type="button" class="btn-outline" hidden disabled>試合の削除履歴</button><button id="d1ArchiveOpen"');
 replace('<script src="date-format.js?v=1664"></script>','<dialog id="d1MatchArchiveDialog" class="stage-has-toolbar" aria-labelledby="d1MatchArchiveTitle"><div class="stage-dialog-toolbar"><h2 id="d1MatchArchiveTitle">試合の削除履歴</h2><div class="stage-dialog-toolbar-actions"><button id="d1MatchArchiveClose" type="button" class="btn-outline stage-dialog-top-close">✕ 閉じる</button></div></div><p class="stage-system-message stage-system-message--neutral">試合削除の保全記録を確認します。管理者が明示的に復旧できます。以前の閲覧リンクは再有効化しません。</p><div id="d1MatchArchiveRecords"></div><div class="modal-actions"><button id="d1MatchArchiveRefresh" type="button" class="btn-outline">更新</button><button id="d1MatchArchiveNext" type="button" class="btn-outline" disabled>次の5件</button></div></dialog><dialog id="d1MatchRestoreConfirm"><h2>試合の復旧確認</h2><p id="d1MatchRestoreSummary"></p><div class="modal-actions"><button id="d1MatchRestoreCancel" type="button" class="btn-outline">キャンセル</button><button id="d1MatchRestoreExecute" type="button">復旧する</button></div></dialog><script src="date-format.js?v=1664"></script>');
 replace('<script src="d1-receipt-review.js"></script>','<script src="d1-receipt-review.js"></script><script src="d1-match-archive.js"></script>');
 assets['d1-match-archive.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-match-archive.js'),'utf8');
 assets['d1-receipt-review.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-receipt-review.js'),'utf8');
 assets['native-receipt-preview.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/native-receipt-preview.js'),'utf8');
 assets['stage-ui.css']+='\n.stage-ui #receiptPreviewDialog .receipt-pdf-canvas{width:100%;overflow:auto;max-height:70vh}.stage-ui #receiptPdfCanvas canvas{display:block;max-width:100%;height:auto;margin:8px auto;background:#fff}.stage-ui #receiptPdfPage{align-self:center;white-space:nowrap;font-size:12px}';
 replace('<script src="date-format.js?v=1664"></script>','<dialog id="d1DeveloperEnrollDialog"><h2>🔐 開発者の初回登録</h2><p>生成されたキーフレーズを安全な場所に保存してください。再表示はできません。</p><label class="dialog-label" for="d1DeveloperPhrase">キーフレーズ</label><input id="d1DeveloperPhrase" class="dialog-input" readonly autocomplete="off" spellcheck="false"><label><input id="d1DeveloperSaved" type="checkbox"> 安全な場所に保存しました</label><p id="d1DeveloperEnrollStatus" role="status" aria-live="polite"></p><div class="modal-actions"><button id="d1DeveloperEnrollCancel" type="button" class="btn-outline">キャンセル</button><button id="d1DeveloperEnrollSave" type="button" class="btn-blue" disabled>登録する</button></div></dialog><script src="date-format.js?v=1664"></script>');
 replace('<script src="d1-match-archive.js"></script>','<script src="d1-match-archive.js"></script><script src="d1-developer-enroll.js"></script>');
 replace('<script src="date-format.js?v=1664"></script>','<dialog id="d1DeveloperPinDialog" class="stage-has-toolbar"><div class="stage-dialog-toolbar"><h2>パスフレーズ設定</h2></div><label class="dialog-label" for="d1DeveloperPinCurrent">現在のパスフレーズ</label><input id="d1DeveloperPinCurrent" type="text" required maxlength="128" autocomplete="off" spellcheck="false" class="dialog-input"><label class="dialog-label" for="d1DeveloperPinNext">新しいパスフレーズ（8桁）</label><input id="d1DeveloperPinNext" type="text" inputmode="numeric" pattern="[0-9]{8}" required maxlength="8" autocomplete="off" spellcheck="false" class="dialog-input"><label class="dialog-label" for="d1DeveloperPinConfirm">新しいパスフレーズ（確認用）</label><input id="d1DeveloperPinConfirm" type="text" inputmode="numeric" pattern="[0-9]{8}" required maxlength="8" autocomplete="off" spellcheck="false" class="dialog-input"><label class="dialog-label" for="d1DeveloperRecoveryCode">新しい復旧コード</label><p>安全な場所に保存してください。再表示できません。変更成功後、以前の復旧コードは無効になります。再発行のみの場合は現在と同じ8桁を入力してください。</p><input id="d1DeveloperRecoveryCode" type="text" readonly autocomplete="off" spellcheck="false" class="dialog-input"><label><input id="d1DeveloperRecoverySaved" type="checkbox"> 新しい復旧コードを安全な場所に保存しました</label><p id="d1DeveloperPinStatus" role="status" aria-live="polite"></p><div class="modal-actions"><button id="d1DeveloperPinCancel" type="button" class="btn-outline">キャンセル</button><button id="d1DeveloperPinSave" type="button" class="btn-blue" disabled>変更する</button></div></dialog><dialog id="d1DeveloperMasterDialog" class="stage-has-toolbar"><div class="stage-dialog-toolbar"><h2>パスフレーズ設定</h2></div><div id="d1DeveloperMasterCurrentRow" hidden><label class="dialog-label" for="d1DeveloperMasterCurrent">現在のパスフレーズ</label><input id="d1DeveloperMasterCurrent" type="text" readonly autocomplete="off" spellcheck="false" class="dialog-input"></div><div id="d1DeveloperMasterInitial" hidden><p>初回のみ、旧パスフレーズによる本人確認とマスターパスフレーズの登録が必要です。マスターは登録後、この画面では変更・再表示できません。</p><label class="dialog-label" for="d1DeveloperMasterProof">旧パスフレーズ（初回確認）</label><input id="d1DeveloperMasterProof" type="text" maxlength="128" autocomplete="off" spellcheck="false" class="dialog-input"><label class="dialog-label" for="d1DeveloperMasterSecret">マスターパスフレーズ（初回登録のみ）</label><input id="d1DeveloperMasterSecret" type="password" minlength="12" maxlength="128" autocomplete="new-password" spellcheck="false" class="dialog-input"><label class="dialog-label" for="d1DeveloperMasterSecretConfirm">マスターパスフレーズ（確認用）</label><input id="d1DeveloperMasterSecretConfirm" type="password" minlength="12" maxlength="128" autocomplete="new-password" spellcheck="false" class="dialog-input"></div><label class="dialog-label" for="d1DeveloperMasterNext">新しいパスフレーズ（8桁）</label><input id="d1DeveloperMasterNext" type="text" inputmode="numeric" pattern="[0-9]{8}" required maxlength="8" autocomplete="off" spellcheck="false" class="dialog-input"><label class="dialog-label" for="d1DeveloperMasterConfirm">新しいパスフレーズ（確認用）</label><input id="d1DeveloperMasterConfirm" type="text" inputmode="numeric" pattern="[0-9]{8}" required maxlength="8" autocomplete="off" spellcheck="false" class="dialog-input"><p id="d1DeveloperMasterStatus" role="status" aria-live="polite"></p><div class="modal-actions"><button id="d1DeveloperMasterCancel" type="button" class="btn-outline">閉じる</button><button id="d1DeveloperMasterSave" type="button" class="btn-blue" disabled>変更する</button></div></dialog><script src="date-format.js?v=1664"></script>');
 assets['d1-developer-enroll.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-developer-enroll.js'),'utf8');
 replace('<summary>通信とGASの処理時間（検証用）</summary>','<summary>D1通信時間（計測用）</summary><p>本人認証と業務APIの往復時間を計測します。画面を閉じると消去されます。</p><button id="d1PerfStop" type="button" class="btn-outline" disabled>計測終了</button>');
 assets['live.html']=html;assets['d1-live-transport.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-access-signal.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'d1-staging/app-native/d1-live-transport.js'),'utf8');
 // Every generated dialog is explicitly categorized. Unclassified additions
 // fail the existing build, rather than silently picking a presentation.
 const types={
  modal:'info',categoryDialog:'edit',reimbursementDialog:'edit',manageDialog:'screen',stageRegistrationDialog:'screen',stageRolePreviewDialog:'screen',stageRolePreviewConfirmDialog:'confirm',memberAccessDialog:'screen',cashDialog:'screen',cashResetDialog:'danger',cashSaveDialog:'confirm',visitorDialog:'screen',visitorConfirmDialog:'confirm',visitorAdminDialog:'screen',visitorDecisionDialog:'confirm',visitorMineEditDialog:'edit',visitorMineDeleteDialog:'danger',attendanceDialog:'edit',attendanceCalendarDialog:'edit',participantDialog:'screen',participantEditDialog:'edit',participantDeleteDialog:'danger',scheduleDialog:'screen',parkingDialog:'screen',scheduleEditDialog:'edit',scheduleActionDialog:'confirm',ledgerDialog:'screen',ledgerEditDialog:'edit',confirmActionDialog:'confirm',accessConfirmV2:'confirm',memberAccessEditV1656:'edit',receiptPreviewDialog:'screen',stageBusyDialog:'busy',stageErrorDialog:'error',d1ArchiveDialog:'screen',d1ReceiptReviewDialog:'screen',d1MatchArchiveDialog:'screen',d1MatchRestoreConfirm:'confirm',d1DeveloperEnrollDialog:'edit',d1DeveloperPinDialog:'edit',d1DeveloperMasterDialog:'edit',registrationConfirm:'confirm',registrationError:'error',guestErrorDialog:'error'
 };
 for(const name of ['live.html','registration.html','match.html','guest.html','attendance.html']){
  assets[name]=assets[name].replace(/<dialog\b[^>]*>/g,tag=>{
   const id=/\bid="([^"]+)"/.exec(tag)?.[1];if(!Object.hasOwn(types,id))throw Error('unclassified native dialog: '+id);
   return tag.slice(0,-1)+' data-popup-kind="'+types[id]+'">';
  });
  // Popup body is ordinary prose, while original screen banners keep their error styling.
  assets[name]=assets[name].replace(/(<p id="(?:stageErrorMessage|registrationErrorMessage|guestErrorText)") class="stage-system-message stage-system-message--error"/g,'$1');
 }
 const paint=(name,id,kind)=>{
  const rx=new RegExp('<button\\b[^>]*\\bid="'+id+'"[^>]*>','g');
  const hits=[...assets[name].matchAll(rx)];if(hits.length!==1)throw Error('native button contract changed: '+id);
  const tag=hits[0][0],cls=/\bclass="([^"]*)"/.exec(tag);
  const keep=(cls?.[1]||'').split(/\s+/).filter(x=>x&&!['btn-blue','btn-green','btn-outline','btn-gray','btn-danger'].includes(x));
  const v='class="'+[...keep,kind].join(' ')+'"';
  assets[name]=assets[name].replace(tag,cls?tag.replace(cls[0],v):tag.slice(0,-1)+' '+v+'>');
 };
 // #1121: retain the original confirm control and existing cash menu route.
 replaceAsset('live.html',"<button id=\"confirm\" class=\"btn-green\" type=\"button\">収支を確定</button>","<div class=\"home-footer-buttons\"><button id=\"homeCashCounter\" class=\"btn-blue\" type=\"button\" disabled>現金確認</button><button id=\"confirm\" class=\"btn-green\" type=\"button\">収支を確定</button></div>");
 for(const id of ['receiptBtn','visitorDecisionConfirm','d1MatchRestoreExecute'])paint('live.html',id,'btn-green');
 for(const id of ['cashReset'])paint('live.html',id,'btn-danger');
 for(const id of ['reimbursementBtn','manageBtn','cashCounter','openLedger','managePeople','visitorRegisterMenu','matchManage','manageSchedules','visitorAdminMenu','manageAccess','manageAttendance','stageRegistrationOpen','memberMatchStart','homeReceiptView','ledgerViewReceipt','d1ArchiveOpen','d1ReceiptReviewOpen','d1MatchArchiveOpen','d1ArchiveRefresh','d1ReceiptReviewRefresh','d1MatchArchiveRefresh','refresh'])paint('live.html',id,'btn-blue');
 for(const id of ['registrationSubmit','registrationConfirmSubmit'])paint('registration.html',id,'btn-green');
 paint('registration.html','registrationRefresh','btn-blue');
 for(const id of ['attendanceReload','attendanceAuth'])paint('attendance.html',id,'btn-blue');
 paint('attendance.html','attendanceSave','btn-green');
 paint('match.html','regenerateMatch','btn-blue');
 // Initial state is normal confirmation; dynamic match opens set the type.
 assets['match.html']=assets['match.html'].replace('id="matchConfirmOverlay"','id="matchConfirmOverlay" data-popup-kind="confirm"');
 // Fixed, semantic label policy for native surfaces. Preserve IDs, classes,
 // handlers, accessibility attributes, disabled conditions and text meaning.
 const menuIcons={
  stageRolePreviewOpen:'🧪',reimbursementBtn:'💴',manageBtn:'⚙',cashCounter:'💰',openLedger:'📊',
  managePeople:'👥',visitorRegisterMenu:'📝',matchManage:'🏸',manageSchedules:'📅',visitorAdminMenu:'👤',
  manageAccess:'🔐',manageAttendance:'📨',stageRegistrationOpen:'📝',memberMatchStart:'🏸',
  memberAttendanceStart:'📨',visitorMemberStart:'📝',receiptBtn:'🧾',homeReceiptView:'📄',
  ledgerViewReceipt:'📄',accessQrButton:'📱',undoMatch:'↩️',finishMatch:'🛑',regenerateMatch:'🔄',d1ArchiveOpen:'📋',d1ReceiptReviewOpen:'📋',d1MatchArchiveOpen:'📋'
 };
 const closeIds=new Set(['closeManage','stageRegistrationClose','stageRolePreviewClose','memberAccessClose','cashClose','visitorAdminClose','participantClose','scheduleClose','closeLedger','receiptPreviewClose','d1ArchiveClose','d1ReceiptReviewClose','d1MatchArchiveClose','accessShareClose','registrationClose','attendanceClose','matchClose']);
 const cleanLabel=s=>s.trim().replace(/^(?:[\p{Extended_Pictographic}\uFE0F\u200D]+|[✕×])\s*/u,'').replace(/^＋\s+(?=\S)/u,'');
 // A fixed plus is reserved for new-item entry (or compact icon-only +),
 // not form submission. All other action labels are text only.
 const addIds=new Set(['scheduleAdd']);
 for(const name of ['live.html','registration.html','match.html','guest.html','attendance.html']){
  assets[name]=assets[name].replace(/(<button\b[^>]*>)([^<]*)(<\/button>)/gu,(whole,tag,label,end)=>{
   const id=/\bid="([^"]+)"/.exec(tag)?.[1],plain=cleanLabel(label);
   if(!plain)return whole;
   const prefix=Object.hasOwn(menuIcons,id)?menuIcons[id]+' ':plain==='更新'?'🔄 ':closeIds.has(id)&&plain==='閉じる'?'✕ ':addIds.has(id)?'＋ ':'';
   return tag+prefix+plain+end;
  });
  if(!assets[name].includes('</body>'))throw Error('native interaction script insertion: '+name);
  assets[name]=assets[name].replace('</body>','<script src="d1-ui-interaction.js"></script></body>');
 }
 // Native-only split: LINE entry is view, the management entry retains operations.
 replaceAsset('match.js',"const isDuty=()=>['duty','admin'].includes(S.actor?.role);","const nativeReadOnly=()=>document.body.dataset.matchMode==='view';\nconst isDuty=()=>!nativeReadOnly()&&['duty','admin'].includes(S.actor?.role);");
 replaceAsset('match.js',"await SMMatchConfirm.showError(e,label);","await SMMatchConfirm.showError(e,'対戦表の操作を完了できませんでした');");
 replaceAsset('match.js',"const safeState=()=>Boolean(S.view?.session);\ninit();","const safeState=()=>Boolean(S.view?.session);\n$('matchClose').addEventListener('click',()=>{if(S.busy||SMMatchConfirm.isOpen())return;if(!nativeReadOnly()&&new URLSearchParams(location.search).get('from')!=='line'){location.href='/d1-app/liff/live.html#manage';return;}try{if(window.liff?.isInClient?.()){window.liff.closeWindow();return;}}catch{}try{window.close();}catch{} $('matchBody').replaceChildren();$('matchControls').hidden=true;$('matchPractice').disabled=true;$('refreshMatch').disabled=true;$('accessQrHeader').hidden=true;$('accessShare').hidden=true;S.practiceId='';$('matchHeader').textContent='画面を閉じました。LINEのリッチメニューから開き直してください。';});\ninit();");
 assets['match.css']+='\n.native-match-header-actions{display:flex;align-items:center;gap:5px;flex:none}.native-match-header-actions button{white-space:nowrap}.match-app-titlebar{flex-wrap:wrap}.match-app-titlebar h1{flex:1 1 auto}.stage-ui[data-match-mode="view"] #matchControls{display:none!important}';
 // Ignore pre-operation polling replies and avoid overlapping native reads. Existing server version/receipt checks remain.
 replaceAsset("match.js","async function load(){if(!S.practiceId)return;S.view=await request('/api/match/get',{practiceId:S.practiceId});","let nativeMatchReadEpoch=0,nativeMatchPoll=null;\n async function load(){if(!S.practiceId)return;const id=S.practiceId,epoch=++nativeMatchReadEpoch;let v;try{v=await request('/api/match/get',{practiceId:id});}catch(e){if(epoch===nativeMatchReadEpoch&&S.practiceId===id&&(e.status===401||e.status===403)){if(S.actor)S.actor={...S.actor,memberId:null};render();}throw e;}if(epoch!==nativeMatchReadEpoch||S.practiceId!==id)return;S.view=v;");
 replaceAsset("match.js","S.view=await mutation('/api/match/change',","nativeMatchReadEpoch++;S.view=await mutation('/api/match/change',");
 replaceAsset("match.js","S.busy=true;matchProcessingUi_(true);","S.busy=true;nativeMatchReadEpoch++;matchProcessingUi_(true);");
 {const from="if(!S.busy&&!SMMatchConfirm.isOpen()&&!document.hidden&&!$('courtSettings').open&&!$('participantSettings').open)load().catch(()=>{});",to="if(!S.busy&&!nativeMatchPoll&&!SMMatchConfirm.isOpen()&&!document.hidden&&!$('courtSettings').open&&!$('participantSettings').open){nativeMatchPoll=load().catch(()=>{}).finally(()=>{nativeMatchPoll=null;});}";if(assets['match.js'].split(from).length!==3)throw Error('match polling contract');assets['match.js']=assets['match.js'].replaceAll(from,to);}
 // Match main-action labels retain their explicit approved icons.
 replaceAsset('match.js',"if(!d.enabledCourts.length||d.enabledCourts.length>4", "if(!d.enabledCourts.length)throw Object.assign(Error('使用するコートを1つ以上選択してください。'),{code:'MATCH_COURTS_REQUIRED'});\n if(d.enabledCourts.length>4");
 replaceAsset('match.js',"if(safeState()){await change('courts',{enabledCourts});","if(!enabledCourts.length)throw Object.assign(Error('使用するコートを1つ以上選択してください。'),{code:'MATCH_COURTS_REQUIRED'});if(safeState()){await change('courts',{enabledCourts});");
 replaceAsset('match.js',"const finished=s?.sessionState==='finished',cfg=settings(),main=$('mainMatchAction');","const finished=s?.sessionState==='finished',cfg=settings(),main=$('mainMatchAction');\n const maxCourts=maxNativeCourts_(cfg);");
 replaceAsset('match.js',"function validateDraft(d){","function maxNativeCourts_(cfg){return Math.min(4,Math.floor((S.view?.participants||[]).filter(p=>!cfg.excludedIds.includes(p.participationId)).length/4));}\nfunction adjustedNativeCourts_(cfg,max){const selected=cfg.enabledCourts.filter(n=>n<=max);return selected.length||!cfg.enabledCourts.length||!max?selected:[1];}\nfunction clearNativeCourtWarning_(){clearTimeout(S.courtWarningTimer);const warning=$('matchCourtWarning');warning.textContent='';warning.hidden=true;}\nfunction showNativeCourtAdjustment_(){const warning=$('matchCourtWarning');warning.textContent='参加可能人数に合わせて使用コート数を変更しました。';warning.hidden=false;clearTimeout(S.courtWarningTimer);S.courtWarningTimer=setTimeout(clearNativeCourtWarning_,5000);}\nfunction validateDraft(d){");
 replaceAsset('match.js',"const cfg=clone(draft());validateDraft(cfg);","clearNativeCourtWarning_();const cfg=initialDraft();const max=maxNativeCourts_(cfg),adjusted=adjustedNativeCourts_(cfg,max),changed=adjusted.length!==cfg.enabledCourts.length||adjusted.some(n=>!cfg.enabledCourts.includes(n));cfg.enabledCourts=adjusted;validateDraft(cfg);");
 replaceAsset('match.js',"render();notice('対戦表を作成しました');","render();if(changed)showNativeCourtAdjustment_();notice('対戦表を作成しました');");
 replaceAsset('match.js',"const count=(v.participants||[]).length;","const count=editable?(v.participants||[]).filter(p=>!draft().excludedIds.includes(p.participationId)).length:(v.participants||[]).length;");
 replaceAsset('match.js',"main.disabled=(v.participants||[]).length<4;","main.disabled=maxCourts<1||!cfg.enabledCourts.length;");
 replaceAsset('match.js',"box.checked=cfg.enabledCourts.includes(n);box.disabled=finished;","box.checked=cfg.enabledCourts.includes(n);box.disabled=!s||finished||n>maxCourts;");
 replaceAsset('match.html','<p id="matchInlineError"','<p id="matchCourtWarning" class="stage-system-message stage-system-message--warning" role="status" aria-live="polite" hidden></p><p id="matchAvailabilityMessage" class="stage-system-message stage-system-message--neutral" role="status" aria-live="polite" hidden></p><p id="matchInlineError"');
 // Settings become interactive only after the first confirmed creation.
 replaceAsset('match.js',"$('saveLookahead').disabled=$('saveCourts').disabled=$('addFixedGroup').disabled=finished;","$('lookahead').disabled=$('saveLookahead').disabled=$('saveCourts').disabled=$('addFixedGroup').disabled=!s||finished;\n $('matchSettingsHint').hidden=!!s;");
 replaceAsset('match.js',"const roster=v.participants||[],people=$('matchPeople');","const roster=s?(v.participants||[]):[],people=$('matchPeople');");
 replaceAsset('match.js',"groupBox.replaceChildren();cfg.fixedGroups.forEach","groupBox.replaceChildren();(s?cfg.fixedGroups:[]).forEach");
 replaceAsset('match.js',"${i===2?'（任意）':''}`,finished));","${i===2?'（任意）':''}`,!s||finished));");
 replaceAsset('match.html','<h2>参加者</h2><div id="matchPeople"','<p id="matchSettingsHint" class="muted">対戦表を作成してから設定してください。</p><h2>参加者</h2><div id="matchPeople"');
 replaceAsset('match.js',"if(safeState()){await change('lookahead',{count});notice('先行生成数を変更しました');}else draftEdit(d=>{d.lookaheadCount=count;});","if(!safeState())throw Object.assign(Error(),{code:'MATCH_NOT_CREATED'});if(!Number.isInteger(count)||count<1||count>10)throw Object.assign(Error(),{code:'MATCH_INVALID_LOOKAHEAD'});await change('lookahead',{count});notice('先行生成数を変更しました');");
 replaceAsset('match.js',"if(safeState()){await change('courts',{enabledCourts});notice('コート設定を変更しました');}else draftEdit(d=>{d.enabledCourts=enabledCourts;});","if(!safeState())throw Object.assign(Error(),{code:'MATCH_NOT_CREATED'});await change('courts',{enabledCourts});notice('コート設定を変更しました');");
 replaceAsset('match.js',"const ids=['groupMember1','groupMember2','groupMember3']","if(!safeState())throw Object.assign(Error(),{code:'MATCH_NOT_CREATED'});\n const ids=['groupMember1','groupMember2','groupMember3']");
 replaceAsset('match.js',"throw Error('異なる2～3名を選択してください');","throw Object.assign(Error(),{code:'MATCH_INVALID_GROUP'});");
 replaceAsset('match.js',"if(safeState()){await change('groups',{fixedGroups});notice('固定グループを追加しました');}else draftEdit(d=>{d.fixedGroups=fixedGroups;});","await change('groups',{fixedGroups});notice('固定グループを追加しました');");
 replaceAsset('match.js',"if(!s)throw Error('対戦表がありません');","if(!s)throw Object.assign(Error(),{code:'MATCH_NOT_CREATED'});");
 replaceAsset('match.js',"function render(){const inline=","function render(){const availability=$('matchAvailabilityMessage');availability.textContent='';availability.hidden=true;const inline=");
 replaceAsset('match.js',"   const message=el('p','stage-system-message '+kind,text);\n   message.setAttribute('role','status');message.setAttribute('aria-live','polite');\n   body.append(message);","   availability.className='stage-system-message '+kind;availability.textContent=text;availability.hidden=false;");
 replaceAsset('match.js',"async function load(){if(!S.practiceId)return;","async function load(){clearNativeCourtWarning_();if(!S.practiceId)return;");
 replaceAsset('match.js',"function matchNoUpcoming_(){","function matchNoUpcoming_(){clearNativeCourtWarning_();const availability=$('matchAvailabilityMessage');availability.textContent='';availability.hidden=true;");
 // Keep the calling management modal below child screens so native close and Escape return there.
 replaceAsset('visitor-approval.js',"   $('manageDialog').close();","   // Keep management menu open behind visitor administration.");
 replaceAsset('live-access-v2.js',"const roleLocked=snapshot.readOnly===true||isSelf||!m.active||soleAdmin;","const roleLocked=snapshot.readOnly===true||isSelf||!m.active||soleAdmin||m.roleProtected===true;");
 replaceAsset('live-access-v2.js',"withdraw.disabled=snapshot.readOnly===true||isSelf||!m.active||m.role==='admin'||snapshot.withdrawEnabled!==true;","withdraw.disabled=snapshot.readOnly===true||isSelf||!m.active||m.role==='admin'||m.roleProtected===true||snapshot.withdrawEnabled!==true;");
 replaceAsset('live-access-v2.js',"   const parent=$('manageDialog');if(parent?.open)parent.close();","   // Keep management menu open behind member administration.");
 replaceAsset('live.html','<div class="schedule-list-toolbar">','<div class="ledger-controls"><label for="scheduleMonth">対象月</label><select id="scheduleMonth" disabled></select><button id="schedulePrevMonth" class="btn-outline" type="button">前月</button><button id="scheduleNextMonth" class="btn-outline" type="button">翌月</button></div><div class="schedule-list-toolbar">');
 replaceAsset('live.html','<select id="attendanceAttending" class="dialog-select"><option value="attend">参加</option><option value="absent">欠席</option></select>','<select id="attendanceAttending" class="dialog-select"><option value="attend">参加</option><option value="undecided">未定</option><option value="absent">欠席</option></select>');
 // Dynamic screen-level close buttons in dialog-close.js already use ✕.
 // Dynamic refresh labels (member/guest) already use 🔄 outside loading.
 assets['d1-ui-interaction.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-ui-interaction.js'),'utf8');
 replaceAsset("stage-ui.js","  if(showingError||processing)return;\n  const item=errorDetails(e);","  if(showingError||processing)return;\n  // Only explicitly tagged, locally generated input errors may use this path.\n  if(e?.formField&&w.SMD1FormValidation?.show(e.formField,e.message))return;\n  const item=errorDetails(e);");
 replaceAsset('stage-ui.js','if(processing||showingError)throw','if(processing||errorDialog.open)throw');
 replaceAsset('stage-ui.js','if(showingError||processing)return;','if(errorDialog.open||processing)return;');
 replaceAsset('stage-ui.js'," w.SMStageUX=Object.freeze({run,showError,errorDetails,clearInlineError,isBusy:()=>processing});"," async function showWarning(e){\n  if(errorDialog.open||processing)return;\n  const item=errorDetails(e),body=$('stageErrorMessage'),kind=errorDialog.getAttribute('data-popup-kind'),className=body.className;\n  $('stageErrorTitle').textContent=item.title;body.textContent=item.message;\n  const authHelp=$('stageLineAuthHelp');if(authHelp)authHelp.hidden=true;\n  errorDialog.dataset.popupKind='warning';body.classList.remove('stage-system-message--error');body.classList.add('stage-system-message--warning');\n  showingError=true;\n  try{errorDialog.showModal();errorOkay.focus({preventScroll:true});await new Promise(resolve=>errorDialog.addEventListener('close',resolve,{once:true}));}\n  finally{showingError=false;body.className=className;if(kind===null)errorDialog.removeAttribute('data-popup-kind');else errorDialog.setAttribute('data-popup-kind',kind);}\n }\n function showWarningNotice(message){\n  const active=Array.from(document.querySelectorAll('dialog[open]')).filter(d=>d!==busyDialog&&d!==errorDialog),surface=active.slice().reverse().find(d=>d.contains(document.activeElement))||active[active.length-1];\n  if(!surface)return false;\n  let note=surface.querySelector('.stage-inline-warning');\n  if(!note){note=document.createElement('p');note.className='stage-inline-warning stage-system-message stage-system-message--warning';note.setAttribute('role','status');note.setAttribute('aria-live','polite');note.dataset.skyTransient='true';const region=surface.querySelector('.stage-message-region'),title=surface.querySelector('.stage-dialog-toolbar')||surface.querySelector('h2');if(region)region.insertAdjacentElement('afterbegin',note);else if(title)title.insertAdjacentElement('afterend',note);else surface.prepend(note);}\n  note.hidden=false;note.textContent=message;return true;\n }\n w.SMStageUX=Object.freeze({run,showError,showWarning,showWarningNotice,errorDetails,clearInlineError,isBusy:()=>processing});");
 assets['stage-ui.css']+='\n.stage-ui #stageErrorDialog[data-popup-kind="warning"] #stageErrorTitle{color:#805b00}';
 replaceAsset("registration.js","if(!displayName||displayName.length>30||!/^[ァ-ヶー・]{1,60}$/.test(nameKana))throw new Error('氏名と全角カタカナの氏名カナを確認してください。');","if(!displayName||displayName.length>30)throw Object.assign(new Error('氏名を1～30文字で入力してください。'),{formField:'registrationName'});\n if(!/^[ァ-ヶー・]{1,60}$/.test(nameKana))throw Object.assign(new Error('氏名カナは全角カタカナで入力してください。'),{formField:'registrationKana'});");
 replaceAsset("registration.js","catch(errorValue){error(errorValue);}","catch(errorValue){if(!errorValue?.formField||!window.SMD1FormValidation?.show(errorValue.formField,errorValue.message))error(errorValue);}");
 replaceAsset("visitor-approval.js","   await w.SMStageUX.showError(Error('お名前・カナ・備考を確認してください。'));return;","   await w.SMStageUX.showError(Object.assign(Error('お名前・カナ・備考を確認してください。'),{formField:!name||name.length>60?'visitorMineEditName':nameKana.length>100?'visitorMineEditKana':'visitorMineEditMemo'}));return;");
 assets['stage-ui.css']+='\n.stage-ui .stage-form-input-error:not(:empty){display:block;background:transparent;border:0;padding:3px 0;margin:2px 0 8px;font-size:13px;color:#a32020}.stage-ui .stage-form-input-error:empty{display:none}.stage-ui .stage-form-input-error::before{content:none}';
 // Amount examples are placeholders, never submitted values. New forms
 // start blank; editing retains the actual saved amount.
 replaceAsset('live.html','<form id="ledgerEditForm">','<form id="ledgerEditForm" novalidate>');
 for(const id of ['ledgerEditIncome','ledgerEditExpense','ledgerReimbursementAmount','reimbursementAmount']){
  const rx=new RegExp('<input\\b[^>]*\\bid="'+id+'"[^>]*>','g'),hits=[...assets['live.html'].matchAll(rx)];
  if(hits.length!==1||/\bplaceholder=/.test(hits[0][0]))throw Error('native money placeholder contract: '+id);
  assets['live.html']=assets['live.html'].replace(hits[0][0],hits[0][0].slice(0,-1)+' placeholder="0">');
 }
 // Native-only display policy. Keep legacy GAS/Pages inputs and storage intact.
 replaceAsset('date-format.js',"return [ymd,time,place].filter(Boolean).join(' ');","return ymd+time+'@'+place;");
 replaceAsset('live.html','<p id="visitorConfirmText"></p>','<p id="visitorConfirmText"></p><label for="visitorRequestNote" class="dialog-label">連絡事項（任意）</label><textarea id="visitorRequestNote" class="dialog-input" maxlength="500" rows="4" placeholder="管理者への連絡事項"></textarea><p class="stage-system-message stage-system-message--neutral">申請内容と連絡事項を管理者のLINEに通知します。</p>');
 // Latest native visitor requirements: both surfaces use the same transformed assets.
 for(const [id,hint] of [['visitorName','全力太郎'],['visitorKana','ゼンリョクタロウ'],['visitorMemo','経験有無、連絡経路など']]){
  const rx=new RegExp('<input\\b[^>]*\\bid="'+id+'"[^>]*>','g'),hits=[...assets['live.html'].matchAll(rx)];
  if(hits.length!==1||/\bplaceholder=/.test(hits[0][0]))throw Error('native visitor placeholder contract: '+id);
  assets['live.html']=assets['live.html'].replace(hits[0][0],hits[0][0].slice(0,-1)+' placeholder="'+hint+'">');
 }
 replaceAsset('live.html','承認済みビジターの修正','ビジター申請の修正');
 replaceAsset('live.html','<label for="visitorMineEditAttendance" class="dialog-label">出欠</label>','<div id="visitorMineEditAttendanceGroup"><label for="visitorMineEditAttendance" class="dialog-label">出欠</label>');
 replaceAsset('live.html','<select id="visitorMineEditAttendance" class="dialog-select"><option value="attend">参加</option><option value="absent">欠席</option></select>','<select id="visitorMineEditAttendance" class="dialog-select"><option value="attend">参加</option><option value="absent">欠席</option></select></div>');
 replaceAsset('live.html','<p class="stage-system-message stage-system-message--neutral">出欠は参加者一覧と同様に変更できます。区分はビジター固定です。欠席に変更すると集金チェックも解除されます。収支確定後や対戦表作成後は修正できません。</p>','');
 replaceAsset('visitor-approval.js',"edit.disabled=isHistory||data.status!=='approved';","edit.disabled=isHistory||!['pending','approved'].includes(data.status)||mineConfirmed.has(data.practiceId);");
 replaceAsset('visitor-approval.js',"if(data.status!=='approved'||(data.date&&data.date<w.SMDate.todayJst()))return;","if(!['pending','approved'].includes(data.status)||(data.date&&data.date<w.SMDate.todayJst())||mineConfirmed.has(data.practiceId))return;");
 replaceAsset('visitor-approval.js','editTarget={requestId:data.requestId,expectedVersion:data.version};','editTarget={requestId:data.requestId,expectedVersion:data.version,status:data.status};\n  $(\'visitorMineEditAttendanceGroup\').hidden=data.status===\'pending\';$(\'visitorMineEditAttendance\').disabled=data.status===\'pending\';');
 replaceAsset('visitor-approval.js',"if(data.memo)info.append(node('div','participant-card-memo','📝 '+data.memo));","if(typeof data.memo==='string'&&data.memo.trim())info.append(node('div','participant-card-memo','📝 '+data.memo));");
 replaceAsset('visitor-approval.js',"  if(!name||name.length>60||nameKana.length>100||memo.length>200){","  if(nameKana&&!/^[ァ-ヶー・]{1,100}$/.test(nameKana)){await w.SMStageUX.showError(Object.assign(Error('氏名カナはカタカナで入力してください。'),{formField:'visitorMineEditKana'}));return;}\n  if(!name||name.length>60||nameKana.length>100||memo.length>200){");
 replaceAsset('visitor-approval.js',"...current,action:'edit',operationId:crypto.randomUUID(),","requestId:current.requestId,expectedVersion:current.expectedVersion,action:'edit',operationId:crypto.randomUUID(),");
 replaceAsset('visitor-approval.js',"attending:$('visitorMineEditAttendance').value==='attend'","attending:current.status==='pending'||$('visitorMineEditAttendance').value==='attend'");
 replaceAsset('visitor-approval.js',"result.status!=='approved'||","result.status!==current.status||");
 replaceAsset('live-access-v2.js',"$('memberAccessEditStatusV1656').textContent='氏名カナは全角カタカナで入力してください。';","if(!window.SMD1FormValidation?.show('memberAccessEditKanaV1657','氏名カナは全角カタカナで入力してください。'))$('memberAccessEditStatusV1656').textContent='氏名カナは全角カタカナで入力してください。';");
 // One card presentation for all three visitor surfaces. Only actions differ.
 replaceAsset('visitor-approval.js',"if(!admin)who.append(node('span','visitor-status visitor-status--'+data.status,","who.append(node('span','visitor-status visitor-status--'+data.status,");
 replaceAsset('visitor-approval.js',"head.append(who,node('span','participant-card-attendance '+(","head.append(who);if(data.status==='approved')head.append(node('span','participant-card-attendance '+(");
 replaceAsset('visitor-approval.js',"admin?'👤 申請者：'+(data.requestedByName||'不明'):''","'👤 申請者：'+(data.requestedByName||'不明'),\n   typeof data.nameKana==='string'&&data.nameKana.trim()?'🔤 氏名カナ：'+data.nameKana:''");
 replaceAsset('visitor-approval.js',"if(typeof data.memo==='string'&&data.memo.trim())info.append(node('div','participant-card-memo','📝 '+data.memo));","if(typeof data.memo==='string'&&data.memo.trim())info.append(node('div','participant-card-memo','📝 '+data.memo));\n  if(typeof data.requestContactNote==='string'&&data.requestContactNote.trim())info.append(node('div','participant-card-memo visitor-contact-note','申請時の連絡事項：'+data.requestContactNote));\n  if(typeof data.contactNote==='string'&&data.contactNote.trim())info.append(node('div','participant-card-memo visitor-contact-note','審査時の連絡事項：'+data.contactNote));");
 replaceAsset('visitor-approval.js',"  if(admin){\n   for(const [action,label]","  const edit=node('button','participant-btn-edit btn-blue','修正');edit.type='button';\n  edit.disabled=isHistory||!['pending','approved'].includes(data.status)||(admin?adminConfirmed:mineConfirmed).has(data.practiceId);\n  if(!edit.disabled)edit.addEventListener('click',()=>openEdit(data,admin));\n  actions.append(edit);\n  if(admin){\n   for(const [action,label]");
 replaceAsset('visitor-approval.js',"   const edit=node('button','participant-btn-edit','修正');\n   const remove=node('button','participant-btn-delete','削除');\n   edit.type='button';remove.type='button';\n   edit.disabled=isHistory||!['pending','approved'].includes(data.status)||mineConfirmed.has(data.practiceId);\n   remove.disabled=isHistory||data.status!=='pending';\n   if(!edit.disabled)edit.addEventListener('click',()=>openEdit(data));\n   if(!remove.disabled)remove.addEventListener('click',()=>openDelete(data));\n   actions.append(edit,remove);","   const remove=node('button','participant-btn-delete btn-danger','削除');remove.type='button';\n   remove.disabled=isHistory||data.status!=='pending';\n   if(!remove.disabled)remove.addEventListener('click',()=>openDelete(data));\n   actions.append(remove);");
 replaceAsset('visitor-approval.js',"function openEdit(data){\n  if(!['pending','approved'].includes(data.status)||(data.date&&data.date<w.SMDate.todayJst())||mineConfirmed.has(data.practiceId))return;","function openEdit(data,admin=false){\n  if(admin&&actor?.role!=='admin'||!['pending','approved'].includes(data.status)||(data.date&&data.date<w.SMDate.todayJst())||(admin?adminConfirmed:mineConfirmed).has(data.practiceId))return;");
 replaceAsset('visitor-approval.js',"editTarget={requestId:data.requestId,expectedVersion:data.version,status:data.status};","editTarget={requestId:data.requestId,expectedVersion:data.version,status:data.status,admin};");
 replaceAsset('visitor-approval.js',"requestId:current.requestId,expectedVersion:current.expectedVersion,action:'edit',operationId:crypto.randomUUID(),","requestId:current.requestId,expectedVersion:current.expectedVersion,action:current.admin?'adminEdit':'edit',operationId:crypto.randomUUID(),");
 replaceAsset('visitor-approval.js',"   await loadMine();\n   if(refreshAfterDecision)await refreshAfterDecision();","   if(current.admin)await loadAdmin();else await loadMine();\n   if(refreshAfterDecision)await refreshAfterDecision();");
 replaceAsset('live.html','<h2 id="visitorAdminTitle">👤 ビジター管理</h2>','<h2 id="visitorAdminTitle">👤 ビジター管理</h2><p id="visitorAdminStatus" class="stage-system-message stage-system-message--neutral" role="status" aria-live="polite"></p>');
 replaceAsset('live.html','<p id="visitorDecisionText"></p>','<p id="visitorDecisionText"></p><label for="visitorDecisionNote" class="dialog-label">連絡事項（任意）</label><textarea id="visitorDecisionNote" class="dialog-input" maxlength="500" rows="4" placeholder="申請者への連絡事項"></textarea><p class="stage-system-message stage-system-message--neutral">審査結果と連絡事項を申請者のLINEに通知します。</p>');
 replaceAsset('visitor-approval.js',"  $('visitorDecisionDialog').showModal();","  $('visitorDecisionNote').value='';$('visitorDecisionDialog').showModal();");
 replaceAsset('visitor-approval.js',"  const choice=selected;selected=null;$('visitorDecisionDialog').close();\n  if(!choice)return;","  const choice=selected;if(!choice)return;\n  const contactNote=$('visitorDecisionNote').value.trim();\n  if(contactNote.length>500||/[\\u0000-\\u0008\\u000b-\\u001f\\u007f]/.test(contactNote)){await w.SMStageUX.showError(Object.assign(Error('連絡事項は500文字以内で入力してください。'),{formField:'visitorDecisionNote'}));return;}\n  selected=null;$('visitorDecisionDialog').close();");
 replaceAsset('visitor-approval.js',"{...choice,operationId:crypto.randomUUID()}","{...choice,contactNote,operationId:crypto.randomUUID()}");
 replaceAsset('visitor-approval.js',"   await loadAdmin();\n   if(refreshAfterDecision)await refreshAfterDecision();","   await loadAdmin();\n   if(refreshAfterDecision)await refreshAfterDecision();\n   const msg=$('visitorAdminStatus');msg.className='stage-system-message stage-system-message--'+(result.notificationStatus==='accepted'?'success':'warning');\n   msg.textContent=result.notificationStatus==='accepted'?'審査結果を保存し、LINE通知を受け付けました。':'審査結果は保存されましたが、LINE通知を確認できません。申請者へ必要に応じてご連絡ください。';");
 replaceAsset('visitor-approval.js',"  if(actor?.role!=='admin')throw Error('管理者のみ閲覧できます');","  if(actor?.role!=='admin')throw Error('管理者のみ閲覧できます');\n  $('visitorAdminStatus').textContent='';");
 // The standalone page does not include the inline live.html card styles.
 // Scope the shared styles to visitor cards, including the actual disabled color.
 assets['stage-ui.css']+=`
.stage-ui .visitor-review-card .participant-card-title{display:flex;justify-content:space-between;align-items:flex-start;gap:8px;font-size:13px;font-weight:700;color:#333}
.stage-ui .visitor-review-card .participant-card-person{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px;min-width:0}
.stage-ui .visitor-review-card .participant-card-name{overflow-wrap:anywhere}
.stage-ui .visitor-review-card .participant-card-category{font-size:10.5px;font-weight:400;color:#333;background:#e0e0e0;padding:1px 3px;border-radius:3px;white-space:nowrap}
.stage-ui .visitor-review-card .participant-card-attendance{flex:none;white-space:nowrap;font-weight:700}
.stage-ui .visitor-review-card .participant-card-attendance.is-attending{color:#2e7d32}
.stage-ui .visitor-review-card .participant-card-attendance.is-absent{color:#c62828}
.stage-ui .visitor-review-card .visitor-status{font-size:12px;white-space:nowrap;padding:3px 6px;border-radius:5px}
.stage-ui .visitor-review-card .visitor-status--pending{background:#fff8df;color:#745217}
.stage-ui .visitor-review-card .visitor-status--approved{background:#e2f2e5;color:#256f38}
.stage-ui .visitor-review-card .visitor-status--rejected{background:#f9e9e7;color:#a23429}
.stage-ui .visitor-review-card .participant-card-buttons .participant-btn-edit:not(:disabled){background:#1976d2;color:#fff}
.stage-ui .visitor-review-card .participant-card-buttons .participant-btn-delete:not(:disabled){background:#c62828;color:#fff}
.stage-ui .visitor-review-card .visitor-review-actions{flex-wrap:wrap;max-width:55%}
.stage-ui .visitor-review-card .visitor-contact-note{white-space:pre-wrap}
.stage-ui #visitorDecisionNote,.stage-ui #visitorRequestNote{width:100%;box-sizing:border-box;resize:vertical}
`;
 // Share finalized-practice pending rejection rules with both standalone copies.
 replaceAsset('visitor-approval.js',"  const selectable=p=>p?.practiceId&&p.date&&!(p.date<today&&confirmed.has(p.practiceId));","  const pendingConfirmed=new Set(id==='visitorAdminPractice'?rows.filter(x=>x.status==='pending'&&confirmed.has(x.practiceId)).map(x=>x.practiceId):[]);\n  const selectable=p=>p?.practiceId&&p.date&&(!(p.date<today&&confirmed.has(p.practiceId))||pendingConfirmed.has(p.practiceId));");
 replaceAsset('visitor-approval.js',"button.type='button';button.disabled=isHistory||(data.status==='rejected')||","button.type='button';button.disabled=(isHistory&&!(action==='reject'&&data.status==='pending'&&adminConfirmed.has(data.practiceId)))||(data.status==='rejected')||");
 replaceAsset('visitor-approval.js',"if(actor?.role!=='admin'||(data.date&&data.date<w.SMDate.todayJst())||!STATUS[data.status]||data.status==='rejected'||","if(actor?.role!=='admin'||(data.date&&data.date<w.SMDate.todayJst()&&!(action==='reject'&&data.status==='pending'&&adminConfirmed.has(data.practiceId)))||!STATUS[data.status]||data.status==='rejected'||");
 replaceAsset('visitor-approval.js',"(action==='reject'?'承認済みの場合は参加者一覧から除外します。却下後は再承認できません。':'承認後、参加者一覧に反映されます。');","(action==='reject'?(data.status==='pending'?'未承認の申請を却下します。収支・参加者一覧は変更されません。':'参加者一覧から除外します。')+'却下後は再承認できません。':'承認後、参加者一覧に反映されます。');");
 // Build the standalone visitor surface from the already normalized,
 // tested integrated form and same request/approval-card functions.
 const dialogAsset=id=>{
  const s=assets['live.html'],start=s.indexOf('<dialog id="'+id+'"');
  const end=s.indexOf('</dialog>',start);
  if(start<0||end<start)throw Error('visitor shared dialog: '+id);
  return s.slice(start,end+9);
 };
 // #1267 Direct visitor registration: same generated form classes and
 // shared review transport for both integrated and standalone admin screens.
 const directMarkup='<details id="visitorAdminAddSection" class="visitor-new-form-section"><summary>新しいビジターを追加</summary><form id="visitorAdminAddForm"><label for="visitorAdminAddPractice" class="dialog-label">参加希望日</label><select id="visitorAdminAddPractice" class="dialog-select" required></select><label for="visitorAdminAddName" class="dialog-label">お名前</label><input id="visitorAdminAddName" class="dialog-input" maxlength="60" required autocomplete="off"><label for="visitorAdminAddKana" class="dialog-label">氏名カナ（任意）</label><input id="visitorAdminAddKana" class="dialog-input" maxlength="100" autocomplete="off"><label for="visitorAdminAddMemo" class="dialog-label">備考（任意）</label><input id="visitorAdminAddMemo" class="dialog-input" maxlength="200"><p id="visitorAdminAddInviter"></p><div class="modal-actions"><button id="visitorAdminAddCancel" type="button" class="btn-outline">キャンセル</button><button id="visitorAdminAddSubmit" type="submit" class="btn-green">確認する</button></div></form></details>';
 replaceAsset('live.html','<div id="visitorAdminCards" class="visitor-review-list" role="status" aria-live="polite"></div>','<div id="visitorAdminCards" class="visitor-review-list" role="status" aria-live="polite"></div>'+directMarkup);
 const directDialog='<dialog id="visitorAdminAddConfirm" aria-labelledby="visitorAdminAddTitle" data-popup-kind="confirm"><h2 id="visitorAdminAddTitle">ビジター追加の確認</h2><p id="visitorAdminAddText"></p><div class="modal-actions"><button id="visitorAdminAddBack" type="button" class="btn-outline">キャンセル</button><button id="visitorAdminAddSave" type="button" class="btn-green">追加する</button></div></dialog>';
 replaceAsset('live.html','<dialog id="visitorDecisionDialog"',directDialog+'<dialog id="visitorDecisionDialog"');
 const directFunctions=fs.readFileSync(path.join(root,'d1-staging/app-native/visitor-admin-add-ui.js'),'utf8');
 replaceAsset('visitor-approval.js',' function bind(){',directFunctions+'\n function bind(){\n  bindDirectAdd();');
 replaceAsset('visitor-approval.js','adminRows=result.requests;renderAdmin();return adminRows;','adminRows=result.requests;renderAdmin();loadDirectAdd(result);return adminRows;');
 let visitorContent=dialogAsset('visitorDialog').replace(/^<dialog\b[^>]*>/,'').replace(/<\/dialog>$/,'').replace(/<h2 id="visitorDialogTitle">[\s\S]*?<\/h2>/,'');
 const visitorDialogs=['visitorConfirmDialog','visitorMineEditDialog','visitorMineDeleteDialog','stageBusyDialog','stageErrorDialog'].map(dialogAsset).join('');
 // No admin DOM or bind handlers on the standalone page. Use exactly
 // the same owner card renderer, modify/delete, API and journal.
 let review=assets['visitor-approval.js'];
 const adminStart=review.indexOf("  $('visitorAdminMenu').addEventListener('click',()=>{"),adminEnd=review.indexOf("  $('visitorMineEditCancel').addEventListener",adminStart);
 if(adminStart<0||adminEnd<adminStart)throw Error('visitor shared bind contract');
 review=review.slice(0,adminStart)+review.slice(adminEnd);
 review=review.replace("  $('visitorAdminPractice').addEventListener('change',renderAdmin);\n",'').replace("   $('visitorAdminMenu').hidden=actor?.role!=='admin';",'');
 review=review.replace(directFunctions,'').replace('  bindDirectAdd();\n','').replace('loadDirectAdd(result);','');
 assets['d1-visitor-review.js']=review;
 // #1259 parking presentation: shared source for both management routes; legacy untouched.
 replaceAsset('live.html','id="parkingRefresh" class="btn-outline"','id="parkingRefresh" class="btn-blue"');
 const parkingFields='<div class="parking-fields"><select id="parkingPractice" class="dialog-select" aria-label="対象日程"></select><button id="parkingRefresh" class="btn-blue" type="button">🔄 更新</button></div>';
 replaceAsset('live.html',parkingFields+'\n <p id="parkingStatus" role="status" aria-live="polite"></p>','<p id="parkingStatus" class="stage-system-message stage-system-message--neutral" role="status" aria-live="polite"></p>\n '+parkingFields);
 for(const [from,to] of parking1259UiEdits)replaceAsset('live.js',from,to);
 const sharedSource=assets['live.js'],visStart=sharedSource.indexOf('const VIS={'),visOpen=sharedSource.indexOf('function openVisitorForm_()',visStart),visDraft=sharedSource.indexOf('function visitorFormDraft_()',visOpen),visEnd=sharedSource.indexOf('// v0.16.45:',visDraft);
 if(visStart<0||visOpen<visStart||visDraft<visOpen||visEnd<visDraft)throw Error('visitor shared source contract');
 assets['d1-visitor.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-visitor.js'),'utf8').replace('/* SHARED_VISITOR_FUNCTIONS */',sharedSource.slice(visStart,visOpen)+sharedSource.slice(visDraft,visEnd));
 // Script order is fixed here; revision tags are applied after all transformations.
 const scriptTagsFor=names=>names.map(name=>'<script src="'+name+'"></script>').join('');
 const visitorScripts=['date-format.js','cash-reconcile.js','d1-live-transport.js','stage-ui.js','d1-ui-interaction.js','d1-visitor-review.js','d1-visitor.js'];
 const scriptTags=scriptTagsFor(visitorScripts);
 assets['visitor.html']='<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>全力☆スマッシュ ビジター申請</title><link rel="stylesheet" href="style.css"><link rel="stylesheet" href="stage-ui.css"><link rel="stylesheet" href="registration.css"><link rel="stylesheet" href="d1-visitor.css"></head><body class="stage-ui visitor-page" data-liff-id=""><main id="visitorDialog" class="visitor-shell"><header class="visitor-page-header"><h1>👤 ビジター申請</h1><button id="visitorClose" type="button" class="btn-outline">✕ 閉じる</button></header><p id="visitorPageStatus" class="stage-system-message stage-system-message--processing" role="status" aria-live="polite">申請状況を読み込んでいます…</p><p id="stageInlineError" class="stage-system-message stage-system-message--error" role="alert" hidden></p><section id="visitorContent" hidden>'+visitorContent+'</section><p id="visitorClosed" hidden>画面を閉じました。LINEから開き直してください。</p></main>'+visitorDialogs+'<script src="https://static.line-scdn.net/liff/edge/2/sdk.js" async></script>'+scriptTags+'</body></html>';
 assets['d1-visitor.css']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-visitor.css'),'utf8');
 // Administrator-only independent surface. Keep the existing admin card,
 // version/receipt and decision implementation; omit owner/menu handlers.
 let adminReview=assets['visitor-approval.js'];
 const cut=(from,to)=>{const a=adminReview.indexOf(from),b=adminReview.indexOf(to,a);
  if(a<0||b<a)throw Error('visitor admin shared bind contract');
  adminReview=adminReview.slice(0,a)+adminReview.slice(b);};
 cut("  $('visitorAdminMenu').addEventListener('click',()=>{","  $('visitorAdminRefresh').addEventListener");
 cut("  $('visitorMineRefresh').addEventListener('click',","  $('visitorAdminRefresh').addEventListener");
 for(const line of [
  "  $('visitorMinePractice').addEventListener('change',renderMine);",
  "  $('visitorAdminClose').addEventListener('click',()=>$('visitorAdminDialog').close());",
  "   $('visitorAdminMenu').hidden=actor?.role!=='admin';"
 ]){if(adminReview.split(line).length!==2)throw Error('visitor admin shared listener contract');adminReview=adminReview.replace(line,'');}
 assets['d1-visitor-admin-review.js']=adminReview;
 assets['d1-visitor-admin.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-visitor-admin.js'),'utf8');
 let adminContent=dialogAsset('visitorAdminDialog').replace(/^<dialog\b[^>]*>/,'').replace(/<\/dialog>$/,'').replace(/<h2 id="visitorAdminTitle">[\s\S]*?<\/h2>/,'');
 const adminClose=/<div class="modal-actions">\s*<button\b[^>]*\bid="visitorAdminClose"[^>]*>[^<]*<\/button>\s*<\/div>/;
 if(!adminClose.test(adminContent))throw Error('visitor admin close contract');
 adminContent=adminContent.replace(adminClose,'');
 const adminDialogs=['visitorAdminAddConfirm','visitorDecisionDialog','visitorMineEditDialog','visitorMineDeleteDialog','stageBusyDialog','stageErrorDialog'].map(dialogAsset).join('');
 const adminScripts=['date-format.js','d1-live-transport.js','stage-ui.js','d1-ui-interaction.js','d1-visitor-admin-review.js','d1-visitor-admin.js'];
 const adminTags=scriptTagsFor(adminScripts);
 assets['visitor-admin.html']='<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>全力☆スマッシュ ビジター管理</title><link rel="stylesheet" href="style.css"><link rel="stylesheet" href="stage-ui.css"><link rel="stylesheet" href="registration.css"><link rel="stylesheet" href="d1-visitor.css"></head><body class="stage-ui visitor-page" data-liff-id=""><main id="visitorAdminDialog" class="visitor-shell"><header class="visitor-page-header"><h1>👤 ビジター管理</h1><button id="visitorAdminPageClose" type="button" class="btn-outline">✕ 閉じる</button></header><p id="visitorAdminPageStatus" class="stage-system-message stage-system-message--processing" role="status" aria-live="polite">審査情報を読み込んでいます…</p><p id="stageInlineError" class="stage-system-message stage-system-message--error" role="alert" hidden></p><section id="visitorAdminContent">'+adminContent+'</section><p id="visitorAdminClosed" hidden>画面を閉じました。LINEから開き直してください。</p></main>'+adminDialogs+'<script src="https://static.line-scdn.net/liff/edge/2/sdk.js" async></script>'+adminTags+'</body></html>';
 // Standalone schedule: reuse the fully normalized month controls, cards,
 // editor, confirmation and delete preview; do not boot management/home.
 const scStart=sharedSource.indexOf('const SC={'),scOpen=sharedSource.indexOf('function openScheduleMaster_()',scStart),scEditor=sharedSource.indexOf('function updateScheduleWeekday_()',scOpen),scEnd=sharedSource.indexOf('// v0.16.38b',scEditor);
 const monthStart=sharedSource.indexOf('function setNativeMonth_('),monthEnd=sharedSource.indexOf('function ledgerLoadingRow_(',monthStart);
 if(scStart<0||scOpen<scStart||scEditor<scOpen||scEnd<scEditor||monthStart<0||monthEnd<monthStart)throw Error('schedule shared source contract');
 let scheduleShared=sharedSource.slice(monthStart,monthEnd)+sharedSource.slice(scStart,scOpen)+sharedSource.slice(scEditor,scEnd);
 const homeReload="  if(action==='delete'&&S.practiceId===row.practiceId)S.practiceId='';\n  if((!D1_STANDARD_PATH||S.actor?.collectionAvailable)&&(action==='confirm'||action==='delete'))await reload(true);";
 if(scheduleShared.split(homeReload).length!==2)throw Error('schedule home refresh contract');
 scheduleShared=scheduleShared.replace(homeReload,'');
 assets['d1-schedule-master.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-schedule-master.js'),'utf8').replace('/* SHARED_SCHEDULE_FUNCTIONS */',scheduleShared);
 let scheduleContent=dialogAsset('scheduleDialog').replace(/^<dialog\b[^>]*>/,'').replace(/<\/dialog>$/,'').replace(/<div class="schedule-heading">[\s\S]*?<\/div>/,'');
 const scheduleClose=/<div class="modal-actions">\s*<button\b[^>]*\bid="scheduleClose"[^>]*>[^<]*<\/button>\s*<\/div>/;
 if(!scheduleClose.test(scheduleContent))throw Error('schedule close contract');
 scheduleContent=scheduleContent.replace(scheduleClose,'');
 const scheduleDialogs=['scheduleEditDialog','scheduleActionDialog','parkingDialog','stageBusyDialog','stageErrorDialog'].map(dialogAsset).join('');
 const scheduleScripts=['date-format.js','cash-reconcile.js','d1-live-transport.js','stage-ui.js','d1-ui-interaction.js','d1-schedule-master.js'];
 const scheduleTags=scriptTagsFor(scheduleScripts);
 // Reuse existing schedule card rules without allowing inline style blocks.
 const scheduleCss=html.split('\n').filter(line=>/^\s*\.stage-ui \.schedule-(?:list|card|note|editor)|^\s*\.stage-ui :is\(#scheduleEditDialog,#parkingDialog\)|^\s*\.stage-ui #(?:scheduleEditDialog|parkingDialog)/.test(line)).join('\n');
 if(!scheduleCss.includes('.schedule-card-actions'))throw Error('schedule style contract');
 assets['d1-schedule-master.css']=scheduleCss+'\n.stage-ui .visitor-shell .schedule-list{max-height:none;overflow:visible}.stage-ui .schedule-list-toolbar{display:flex;gap:6px;justify-content:space-between;margin:8px 0}.stage-ui .ledger-controls{display:flex;gap:5px;align-items:center;flex-wrap:wrap}.stage-ui .ledger-controls select{flex:1;min-width:100px}.stage-ui .payout-date-field{display:flex;align-items:center;gap:5px}';
 assets['schedule-master.html']='<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>全力☆スマッシュ 練習日程マスタ</title><link rel="stylesheet" href="style.css"><link rel="stylesheet" href="stage-ui.css"><link rel="stylesheet" href="registration.css"><link rel="stylesheet" href="d1-visitor.css"><link rel="stylesheet" href="d1-schedule-master.css"></head><body class="stage-ui visitor-page" data-liff-id=""><main id="scheduleDialog" class="visitor-shell"><header class="visitor-page-header"><h1>📅 練習日程マスタ</h1><button id="schedulePageClose" type="button" class="btn-outline">✕ 閉じる</button></header><p id="schedulePageStatus" class="stage-system-message stage-system-message--processing" role="status" aria-live="polite">練習日程を読み込んでいます…</p><p id="stageInlineError" class="stage-system-message stage-system-message--error" role="alert" hidden></p><section id="scheduleContent">'+scheduleContent+'</section><p id="scheduleClosed" hidden>画面を閉じました。LINEから開き直してください。</p></main>'+scheduleDialogs+'<script src="https://static.line-scdn.net/liff/edge/2/sdk.js" async></script>'+scheduleTags+'</body></html>';
 // Native ledger item prefixes are rendered explicitly on all screen sizes.
 replaceAsset('stage-ui.css','.stage-ui #ledgerDialog .ledger-col-label::before{content:"項目："}','.stage-ui #ledgerDialog .ledger-col-label::before{content:none}');
 assets['stage-ui.css']+='\n.stage-ui #ledgerDialog .native-ledger-item{overflow-wrap:anywhere}.stage-ui #ledgerDialog .native-ledger-receipt{margin:2px 0 0;text-align:right}.stage-ui #ledgerDialog .native-ledger-receipt .receipt-ledger-link{margin-left:0}';
 // Finance forms follow the confirmed visitor form spacing, labels and
 // button policy. Keep all input IDs, native constraints and save handlers.
 replaceAsset('live.html','<h2>💴 立替精算</h2><form id="reimbursementForm">','<h2>💴 立替精算</h2><p class="native-entry-description">立替精算の内容を入力してください。</p><form id="reimbursementForm">');
 replaceAsset('live.html','<h2 id="ledgerEditTitle">収支を追加</h2>','<h2 id="ledgerEditTitle">📊 収支を追加</h2><p id="ledgerEditDescription" class="native-entry-description">登録区分を選択して、収支の内容を入力してください。</p>');
 replaceAsset('stage-ui.css','.stage-ui .visitor-new-form-section form{padding:6px 9px 8px}', '.stage-ui .visitor-new-form-section form,.stage-ui #reimbursementForm,.stage-ui #ledgerEditForm{padding:6px 9px 8px}');
 assets['stage-ui.css']+='\n.stage-ui :is(#reimbursementForm,#ledgerEditForm){box-sizing:border-box;background:#fff;border:1px solid #cfd8df;border-radius:7px;min-width:0}.stage-ui .native-entry-description{font-size:13px;line-height:1.4;color:#405466;margin:0 0 6px;overflow-wrap:anywhere}.stage-ui :is(#reimbursementForm,#ledgerEditForm) :is(.dialog-input,.dialog-select){box-sizing:border-box;max-width:100%;min-width:0}.stage-ui :is(#reimbursementForm,#ledgerEditForm) .dialog-input[type="file"]{height:auto!important;overflow:hidden}.stage-ui :is(#reimbursementForm,#ledgerEditForm) .modal-actions{flex-wrap:wrap}';
 // Approved native-only management presentation refinements.
 assets['live.html']=assets['live.html'].replace(/(<button\b[^>]*\bid="matchManage"[^>]*>)🏸 対戦表<\/button>/,'$1🏸 対戦表操作</button>');
 replaceAsset('live.html','<input id="ledgerMonth" type="month">','<select id="ledgerMonth" disabled></select>');
 replaceAsset('live.html','📊 収支表</button>','📊 全体収支管理表</button>');
 replaceAsset('live.html','<h2>📊 全体収支管理表</h2>','<h2>📊 全体収支管理表</h2><p class="registration-description">収支の確定は、古い日付から順に行ってください。</p>');
 replaceAsset('live.html','<div class="cash-summary">','<p id="cashDisabledReason" class="stage-system-message stage-system-message--warning" role="status" aria-live="polite" hidden></p><div class="cash-summary">');
 const takeButton=id=>{const rx=new RegExp('<button\\b[^>]*\\bid="'+id+'"[^>]*>[^<]*<\\/button>','g'),hits=assets['live.html'].match(rx);if(hits?.length!==1)throw Error('native menu tile '+id);assets['live.html']=assets['live.html'].replace(hits[0],'');return hits[0];};
 replaceAsset('live.html','>👥 参加者一覧</button>','>👥 参加者管理</button>');
 replaceAsset('live.html','id="participantTitle">👥 参加者一覧</h2>','id="participantTitle">👥 参加者管理</h2>');
 const dutyTiles=['cashCounter','openLedger','managePeople','matchManage'].map(takeButton).join('');
 const legacyVisitor=takeButton('visitorRegisterMenu');
 replaceAsset('live.html','<span class="manage-section-heading" role="heading" aria-level="3">当番担当メニュー</span>','<span class="manage-section-heading" role="heading" aria-level="3">当番担当メニュー</span>'+dutyTiles+'<div hidden style="display:none">'+legacyVisitor+'</div>');
 const pinTiles=['d1DeveloperPinOpen','d1DeveloperMasterOpen'].map(takeButton).join('').replaceAll('>パスフレーズ設定<','>🔑 パスフレーズ設定<');
 const perfTile=takeButton('d1PerfOpen').replace('>通信時間の計測<','>⏱️ 通信時間の計測<'),receiptTile=takeButton('d1ReceiptReviewOpen').replace(/>[^<]*<\/button>/,'>📁 領収書管理</button>'),archiveTiles=['d1ArchiveOpen','d1MatchArchiveOpen'].map(takeButton).join('');
 const devButtons='<button id="d1AuditOpen" class="btn-blue" type="button" hidden disabled>📋 操作ログの確認</button><button id="d1NoticeOpen" class="btn-blue" type="button" hidden disabled>📨 LINE通知履歴</button>'+pinTiles+perfTile+receiptTile+'<button id="d1PersonalInfoOpen" class="btn-blue" type="button" hidden disabled>個人情報設定</button><button id="d1LineQuotaOpen" class="btn-blue" type="button" hidden disabled>📊 LINE利用状況</button><button id="d1SystemStatusOpen" class="btn-blue" type="button" hidden disabled>🖥️ システム稼働状況</button><button id="d1GroupConfigOpen" class="btn-blue" type="button" hidden disabled>📨 配信グループ名</button><button id="d1ManualMemberOpen" class="btn-blue" type="button" hidden disabled>📝 手動利用者登録</button>';
 replaceAsset('live.html','>開発者メニュー</span>','>🛠️ 開発者メニュー</span>'+devButtons);
 const toolbar=(title,id)=>'<div class="stage-dialog-toolbar"><h2>'+title+'</h2><div class="stage-dialog-toolbar-actions"><button id="'+id+'" class="btn-outline stage-dialog-top-close" type="button">✕ 閉じる</button></div></div>';
 const hub='<dialog id="d1ArchiveHub" class="stage-has-toolbar" data-popup-kind="screen">'+toolbar('🗑️ 削除履歴','d1ArchiveHubClose')+'<div class="manage-grid">'+archiveTiles+'</div></dialog>';
 replaceAsset('live.html','<dialog id="d1ArchiveDialog"',hub+'<dialog id="d1ArchiveDialog"');
 const personalDialog='<dialog id="d1PersonalInfoDialog" class="stage-has-toolbar" data-popup-kind="screen">'+toolbar('👤 個人情報設定','d1PersonalInfoClose').replace('<button id="d1PersonalInfoClose"','<button id="d1PersonalInfoRefresh" type="button" class="btn-blue">🔄 更新</button><button id="d1PersonalInfoClose"')+'<p id="d1PersonalInfoStatus" class="stage-system-message stage-system-message--neutral" role="status" hidden></p><div class="modal-actions d1-optional-actions"><button id="d1PersonalInfoLookup" type="button" class="btn-outline" hidden>結果照会</button></div><div id="d1PersonalInfoMembers"></div></dialog>';
 replaceAsset('live.html','<dialog id="d1ArchiveHub"',personalDialog+'<dialog id="d1ArchiveHub"');
 for(const [from,to] of [['>削除履歴の確認</h2>','>📋 日程削除履歴</h2>'],['>試合の削除履歴</h2>','>🏸 試合削除履歴</h2>'],['>領収書の保存状況確認</h2>','>📁 領収書の保存状況確認</h2>'],['>パスフレーズ設定</h2>','>🔑 パスフレーズ設定</h2>']])assets['live.html']=assets['live.html'].replaceAll(from,to);
 // Settings are screen-level, not confirmation popups. Preserve the original close handler.
 assets['live.html']=assets['live.html'].replace('<div class="stage-dialog-toolbar"><h2>🔑 パスフレーズ設定</h2></div><div id="d1DeveloperMasterCurrentRow"','<div class="stage-dialog-toolbar"><h2>🔑 パスフレーズ設定</h2><div class="stage-dialog-toolbar-actions"><button id="d1DeveloperMasterCancel" type="button" class="btn-outline stage-dialog-top-close">✕ 閉じる</button></div></div><div id="d1DeveloperMasterCurrentRow"').replace('<button id="d1DeveloperMasterCancel" type="button" class="btn-outline">閉じる</button>','');
 assets['stage-ui.css']+='\n.stage-ui #manageDialog #openLedger{grid-column:auto}.stage-ui #manageDialog #d1DeveloperEnrollOpen{grid-column:1 / -1}.stage-ui #manageDialog #visitorRegisterMenu{display:none!important}.stage-ui .native-filter-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;margin:4px 0}.stage-ui .native-filter-tabs button{min-width:0;min-height:44px;padding:3px;font-size:12px;line-height:1.2}.stage-ui .native-filter-tabs button[aria-pressed=true]{background:#1976d2;color:#fff}.stage-ui .native-filter-tabs button span{display:block;font-weight:bold}.stage-ui .participant-card-attendance.is-undecided{color:#1976d2}.stage-ui #ledgerDialog .native-ledger-receipt{float:right;margin:0 0 0 6px}.stage-ui #ledgerDialog .native-ledger-receipt .receipt-ledger-link{white-space:nowrap}';
 // Filters use the already-loaded selected-day data, not a new HTTP request.
 const statusTabs='<div id="visitorAdminTabs" class="native-filter-tabs" aria-label="審査状態"></div>';
 for(const name of ['live.html','visitor-admin.html'])replaceAsset(name,'<div id="visitorAdminCards"',statusTabs+'<div id="visitorAdminCards"');
 for(const name of ['visitor-approval.js','d1-visitor-admin-review.js'])if(Object.hasOwn(assets,name)){
  const needle="  const target=$(container);target.replaceChildren();";
  replaceAsset(name,needle,needle+"\n  if(admin&&$('visitorAdminTabs')&&window.SMD1LocalUI)rows=window.SMD1LocalUI.filter($('visitorAdminTabs'),rows,'status',[['all','全件'],['pending','承認待ち'],['approved','承認済み'],['rejected','却下済み']],()=>renderAdmin());");
 }
 // Add the shared script to all actual consumer pages, after their other
 // scripts are loaded; DOMContentLoaded startup below binds the controls.
 assets['d1-local-ui.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-local-ui.js'),'utf8');
 for(const name of ['live.html','visitor-admin.html','schedule-master.html']){
  const at=assets[name].indexOf('<script src="date-format.js');if(at<0)throw Error('native local UI script contract '+name);assets[name]=assets[name].slice(0,at)+'<script src="d1-local-ui.js"></script>'+assets[name].slice(at);
 }
 for(const name of ['live.html','schedule-master.html'])replaceAsset(name,'<button id="scheduleReload"','<button id="scheduleCopy" class="btn-blue" type="button" disabled>📋 テキストコピー</button><button id="scheduleReload"');
 for(const name of ['live.html','schedule-master.html'])replaceAsset(name,'<button id="scheduleReload"','<button id="scheduleLineShare" class="btn-green" type="button" disabled>LINE共有</button><button id="scheduleReload"');
 assets['stage-ui.css']+='\nbody.stage-ui[data-sky-theme] #scheduleDialog .schedule-list-toolbar{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:5px}body.stage-ui[data-sky-theme] #scheduleDialog .schedule-list-toolbar > button{flex:0 0 auto;width:auto;margin:0;white-space:nowrap;min-width:0}body.stage-ui[data-sky-theme] #scheduleDialog.stage-has-toolbar > .stage-dialog-toolbar,body.stage-ui[data-sky-theme] main#scheduleDialog > .visitor-page-header{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap}body.stage-ui[data-sky-theme] #scheduleDialog :is(.stage-dialog-toolbar-actions,.header-btns){display:flex;flex:0 0 auto;flex-wrap:nowrap;gap:4px;margin-left:auto}body.stage-ui[data-sky-theme] #scheduleDialog :is(.stage-dialog-toolbar-actions,.header-btns) > button{flex:0 0 auto;width:auto;min-width:0;margin:0;white-space:nowrap}';
 for(const [from,to] of scheduleShareUiEdits.slice(0,2))replaceAsset('d1-schedule-master.js',from,to);
 // The actual selected-month rows are in the common SC snapshot. Never
 // copy an old month while the new month is loading.
 for(const name of ['d1-schedule-master.js']){
  const x=assets[name];
  if(!x.includes('function renderScheduleMaster_(){'))throw Error('schedule rendering contract');
  assets[name]=x.replace('function renderScheduleMaster_(){','function renderScheduleMaster_(){\n window.SMD1LocalUI?.schedule(SC.rows,$("scheduleMonth").value);');
 }
 // Read-only collection progress, calculated by the existing footer from the same attending rows.
 // Keep the two legacy text nodes for existing home render/error paths, without a second visible summary.
 replaceAsset('live.html','<div class="summary-info"><span id="count">参加者：0名</span><span id="completedCount">集金完了：0名</span></div>','<div hidden style="display:none"><span id="count"></span><span id="completedCount"></span></div>'+dutyTodoMarkup);
 // Collection filtering only changes visibility; a successful check never removes its row immediately.
 replaceAsset('live.html','<div class="list" id="list"','<div id="d1CollectionFilter" class="native-filter-tabs native-collection-filter" role="group" aria-label="集金処理状況"><button type="button" class="btn-outline" data-filter="all" aria-pressed="true">全件</button><button type="button" class="btn-outline" data-filter="uncollected" aria-pressed="false">未集金</button><button type="button" class="btn-outline" data-filter="complete" aria-pressed="false">集金済</button></div><div class="list" id="list"');
 assets['stage-ui.css']+='\n.stage-ui .native-collection-filter{grid-template-columns:repeat(3,minmax(0,1fr))}.stage-ui #list .participant-card[hidden]{display:none!important}';
 for(const [from,to] of multiuserUiEdits)replaceAsset('live.js',from,to);
 // Match settings: status-only filtering; excluded names are struck through.
 replaceAsset("match.html","<div id=\"matchPeople\" class=\"match-people\">","<div class=\"native-match-person-tools\"><select id=\"matchPeopleState\" aria-label=\"参加状態\" disabled><option value=\"all\">全件</option><option value=\"include\">参加</option><option value=\"exclude\">除外</option></select></div><div id=\"matchPeople\" class=\"match-people\">");
 replaceAsset("match.js","function selectOptions(id,people,placeholder,finished){","function filterMatchPeople_(){const state=$(\"matchPeopleState\"),people=$(\"matchPeople\");if(!state||!people)return;for(const row of people.querySelectorAll(\".match-person\"))row.hidden=state.value!==\"all\"&&row.dataset.status!==state.value;}\nfunction selectOptions(id,people,placeholder,finished){");
 replaceAsset("match.js","row.append(el('span','',`${p.number} ${p.displayName}`));","row.append(el('span','match-person-name',`${p.number} ${p.displayName}`));");
 replaceAsset("match.js","select.value=cfg.excludedIds.includes(p.participationId)?'exclude':'include';select.disabled=finished;","select.value=cfg.excludedIds.includes(p.participationId)?'exclude':'include';row.dataset.status=select.value;select.disabled=finished;");
 replaceAsset("match.js","row.append(select);people.append(row);});","row.append(select);people.append(row);});\n const state=$('matchPeopleState');if(state){if(state.dataset.practiceId!==S.practiceId){state.dataset.practiceId=S.practiceId;state.value='all';}state.disabled=!s;state.onchange=filterMatchPeople_;filterMatchPeople_();}");
 assets['match.css']+="\n.native-match-person-tools{display:flex;justify-content:flex-end;align-items:center;gap:5px}.match-person[hidden]{display:none!important}.match-person[data-status=\"exclude\"] .match-person-name{text-decoration:line-through;color:#64748b}";
 // #1150: Extend the native court settings without changing the legacy API.
 replaceAsset('match.html','<div class="settings-row"><label for="lookahead">先行生成数</label><input id="lookahead" type="number" min="1" max="10" value="5"><button type="button" id="saveLookahead" class="btn-green">変更</button></div>', '<div class="settings-row"><label for="lookahead">先行生成数</label><input id="lookahead" type="number" min="1" max="10" value="5"><button type="button" id="saveLookahead" class="btn-green">変更</button></div>\n       <div class="settings-row"><label class="court-chips" for="matchWeightedFairness">忖度モード<input type="checkbox" id="matchWeightedFairness"></label></div>');
 replaceAsset('match.js', "$('lookahead').value=cfg.lookaheadCount;", "$('lookahead').value=cfg.lookaheadCount;const weighted=$('matchWeightedFairness');if(weighted){weighted.checked=cfg.weightedFairness===true;weighted.disabled=!!finished;}");
 replaceAsset('match.js', "$('saveCourts').addEventListener", "$('matchWeightedFairness')?.addEventListener('change',()=>{const weightedFairness=$('matchWeightedFairness')?.checked??(settings().weightedFairness===true);guard(async()=>{if(safeState())await change('courts',{enabledCourts:settings().enabledCourts,weightedFairness});else draftEdit(d=>{d.weightedFairness=weightedFairness;});});});\n$('saveCourts').addEventListener");
 // #1172 display-only setting. Leave numbering in operator selection and audit labels.
 replaceAsset('match.js',"fixedGroups:[]});","fixedGroups:[],showParticipantNumbers:false});");
 replaceAsset('match.js',"rounds:v.visibleRounds||[],label,emptyText:","rounds:v.visibleRounds||[],label:id=>s.settings.showParticipantNumbers===false?(v.numberMap?.[id]?.name||label(id)):label(id),player:id=>{const own=window.SMMatchScoreboard.ownParticipant(S.actor,v.participants),person=v.numberMap?.[id];return own===id&&person&&typeof person.name==='string'?{own:true,name:person.name,number:s.settings.showParticipantNumbers===false?'':String(person.number)}:null;},emptyText:");
 replaceAsset('match.js',"$('lookahead').value=cfg.lookaheadCount;","$('lookahead').value=cfg.lookaheadCount;const numbers=$('matchParticipantNumbers');if(numbers){numbers.checked=cfg.showParticipantNumbers!==false;numbers.disabled=!!finished;}");
 replaceAsset('match.js',"$('matchWeightedFairness')?.addEventListener","$('matchParticipantNumbers')?.addEventListener('change',()=>{const enabled=$('matchParticipantNumbers').checked;if(S.busy||SMMatchConfirm.isOpen()){ $('matchParticipantNumbers').checked=settings().showParticipantNumbers!==false;return; }guard(async()=>{if(safeState())await change('numberDisplay',{showParticipantNumbers:enabled});else draftEdit(d=>{d.showParticipantNumbers=enabled;});});});\n$('matchWeightedFairness')?.addEventListener");
 // #1091: count started rounds from the full session, once per participant per round.
 replaceAsset('match.js',"function filterMatchPeople_(){",`function matchAppearances_(rounds){
 const counts=new Map(),points=new Map();
 let total=0;
 for(const round of rounds||[]){
  if(round.state!=='completed'&&round.state!=='running')continue;
  total++;
  const players=new Set();
  for(const court of round.courts)for(const team of [court.teamA,court.teamB]){
   const units=team.length===1?5:team.length===3?3:4;
   for(const id of team)if(!players.has(id)){
    players.add(id);
    points.set(id,(points.get(id)||0)+units);
   }
  }
  for(const id of players)counts.set(id,(counts.get(id)||0)+1);
 }
 return {counts,points,total};
}
function filterMatchPeople_(){`);
 replaceAsset('match.js',"people.replaceChildren();roster.forEach(p=>{const row=el('div','match-person');row.append(el('span','match-person-name',`${p.number} ${p.displayName}`));",`const {counts,points,total}=matchAppearances_(s?.rounds);
 people.style.setProperty('--match-count-number-width', (2*String(total).length+1)+'ch');
 people.replaceChildren();roster.forEach(p=>{const row=el('div','match-person');
 const count=counts.get(p.participationId)||0;
 const appearance=el('span','match-person-appearances',cfg.weightedFairness===true?((points.get(p.participationId)||0)/4)+'pt':\`\${count}/\${total}試合\`);
 row.append(el('span','match-person-name',\`\${p.number} \${p.displayName}\`),appearance);`);
 // Reuse the Sky palette and flat treatment of the passive labels in court cards.
 assets['match.css']+='\n.match-person-appearances{box-sizing:content-box;min-inline-size:calc(2em + var(--match-count-number-width,3ch));padding:2px 3px;border-radius:5px;background:var(--sky-air,#eaf8ff);color:var(--sky-ink,#173452);text-align:center;white-space:nowrap;font-size:12px;font-variant-numeric:tabular-nums}';

 // Local read-only filter requires no API or storage; later status changes
 // reuse the same helper.
 replaceAsset('live.html','<div id="participantCards"','<div class="native-participant-search-row"><input id="participantTabsSearch" class="native-roster-search" type="search" placeholder="氏名・フリガナで検索" aria-label="氏名・フリガナで検索" autocomplete="off" disabled><button id="d1ProxyAttendanceOpen" class="btn-outline" type="button" aria-pressed="false" disabled>追加(—)</button></div><div id="participantTabsKana" class="member-roster-kana" aria-label="五十音"></div><div id="participantTabs" class="native-filter-tabs" aria-label="出欠状態"></div><div id="participantCards"');
 replaceAsset('live.html','<div id="participantCards" class="participant-cards" aria-live="polite"></div>',`<div id="participantCards" class="participant-cards" aria-live="polite"></div><section id="d1ProxyAttendancePanel" hidden><p id="d1ProxyAttendanceStatus" class="stage-system-message stage-system-message--neutral" role="status" aria-live="polite" hidden></p><div id="d1ProxyAttendanceCards" class="participant-cards native-proxy-cards"></div>
 <form id="d1ProxyAttendanceForm" class="native-proxy-editor" autocomplete="off" hidden>
  <div class="native-proxy-choices" role="group" aria-label="出欠回答"><button type="button" data-proxy-choice="attend" aria-pressed="false">✓ 参加</button><button type="button" data-proxy-choice="undecided" aria-pressed="false">？ 未定</button><button type="button" data-proxy-choice="absent" aria-pressed="false">✕ 欠席</button></div>
  <div id="d1ProxyAttendanceCategoryRow" hidden><label class="dialog-label" for="d1ProxyAttendanceCategory">参加区分</label><select id="d1ProxyAttendanceCategory" class="dialog-select"></select></div>
  <label class="dialog-label" for="d1ProxyAttendanceMemo">備考（任意）</label><textarea id="d1ProxyAttendanceMemo" class="dialog-input" maxlength="200"></textarea>
  <div class="modal-actions"><button id="d1ProxyAttendanceCancel" type="button" class="btn-outline">キャンセル</button><button id="d1ProxyAttendanceSave" type="submit" class="btn-green" disabled>登録</button></div>
 </form>
</section>`);
 assets['stage-ui.css']+='\n.native-participant-search-row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:6px}.native-participant-search-row>button{white-space:nowrap}.stage-ui #d1ProxyAttendancePanel{min-height:0;overflow:auto}.stage-ui #d1ProxyAttendancePanel[hidden],.stage-ui #participantDialog #participantCards[hidden]{display:none!important}';
 assets['stage-ui.css']+='\n.stage-ui .native-roster-search{width:100%;min-width:0;box-sizing:border-box;min-height:40px;margin:4px 0;padding:6px 10px}.stage-ui .native-participant-management-details>summary{display:flex;align-items:center;cursor:pointer;gap:5px;min-height:40px}.stage-ui .native-participant-management-details>summary::after{content:"▾";flex:none;color:#1768a6}.stage-ui .native-participant-management-details[open]>summary::after{transform:rotate(180deg)}.stage-ui .native-participant-management-details>summary:focus-visible{outline:2px solid currentColor;outline-offset:2px}';
 // Initialize only the dedicated controls, keeping former handlers and
 // state for the existing archive screens.
 // Manage undecided with the same three-state contract used by self attendance.
 replaceAsset('live.html','<select id="participantAttendance" class="dialog-select"><option value="attend">参加</option><option value="absent">欠席</option></select>','<select id="participantAttendance" class="dialog-select"><option value="attend">参加</option><option value="undecided">未定</option><option value="absent">欠席</option></select>');
 // #1121: no developer-only visitor deletion controls on either admin surface.
 // The shared requester cancellation remains unchanged.
 // Search already rendered, authorized selected-day visitor cards on all admin routes.
 const visitorSearchMarkup=id=>'<input id="'+id+'Search" type="search" class="native-roster-search" placeholder="ビジター・申請者の氏名・フリガナで検索" aria-label="ビジター・申請者の氏名・フリガナで検索" autocomplete="off" disabled><p id="'+id+'SearchCount" role="status" class="schedule-note"></p>';
 for(const page of ['live.html','visitor-admin.html'])replaceAsset(page,'<div id="visitorAdminTabs"',visitorSearchMarkup('visitorAdmin')+'<div id="visitorAdminTabs"');
 for(const name of ['visitor-approval.js','d1-visitor-admin-review.js']){
  replaceAsset(name,"  if(!rows.length){\n   target.append(empty","  if(!rows.length){\n   if(admin)w.SMD1LocalUI?.visitorSearch(target,rows);\n   target.append(empty");
  const append='rows.forEach(r=>target.append(card(r,admin)));';
  replaceAsset(name,append,append+'\n  if(admin)w.SMD1LocalUI?.visitorSearch(target,rows);');
  const start='async function loadAdmin(isCurrent=()=>true){';
  replaceAsset(name,start,start+'\n  w.SMD1LocalUI?.suspendVisitorSearch('+"'visitorAdmin'"+');');
 }
 replaceAsset('visitor-approval.js',' function bind(){',' function bind(){\n  for(const prefix of ["visitorAdmin"])$(prefix+"Dialog")?.addEventListener("close",()=>w.SMD1LocalUI?.suspendVisitorSearch(prefix,true));');
 assets['stage-ui.css']+='\n.stage-ui .visitor-review-card[hidden]{display:none!important}.stage-ui #visitorAdminSearchCount:empty{display:none}';

 // Dedicated read-only LINE participant view and audit UI.
 assets['d1-participant-view.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-participant-view.js'),'utf8');
 assets['participants.html']=fs.readFileSync(path.join(root,'d1-staging/app-native/participants.html'),'utf8');
 assets['d1-participant-tall.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-access-signal.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'d1-staging/app-native/d1-participant-tall.js'),'utf8');
 // Reuse exactly the same read-only roster markup/controller inside attendance.
 const attendanceRoster=assets['participants.html'].match(/<main id="participantViewShell"[\s\S]*?<\/main>/)?.[0];
 if(!attendanceRoster)throw Error('participant view markup missing');
 assets['attendance.html']=assets['attendance.html'].replace('</main>','</main>'+attendanceRoster.replace('id="participantViewShell"','id="participantViewShell" hidden')).replace('</head>','<link rel="stylesheet" href="d1-visitor.css"></head>').replace('<script src="d1-attendance.js" defer>','<script src="d1-local-ui.js" defer></script><script src="d1-participant-view.js" defer></script><script src="d1-attendance.js" defer>');
 assets['participants-tall.html']=assets['participants.html'].replace('sdk.js" async','sdk.js"').replace('src="d1-live-transport.js"','src="d1-participant-tall.js"');
 assets['d1-manual-member.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-manual-member.js'),'utf8');
 assets['d1-proxy-attendance.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-proxy-attendance.js'),'utf8');
 replaceAsset('live.html','<button id="manageAccess"','<button id="d1FollowPlanOpen" class="btn-blue" type="button" hidden disabled>📨 フォロー通知予定</button><button id="manageAccess"');
 replaceAsset('live.html','<div id="memberAccessMembers"></div>','<div id="memberAccessMembers"></div><section id="d1AdminNoticeSettings" hidden><h3>管理者通知設定</h3><div id="d1AdminNoticeControl"></div><p class="native-entry-description">通知種類と利用者一覧の個別設定が両方ONの場合に通知します。</p></section><section id="d1GroupNoticeSettings" hidden><h3>グループ通知設定</h3><div id="d1GroupNoticeControl"></div><p id="d1GroupNoticeState" class="native-entry-description"></p></section>');
 replaceAsset('live-access-v2.js','   frame.actions.append(edit,change,withdraw);','   if(snapshot.notification)window.SMD1NotificationUI?.member(frame.details,m,snapshot,mutate);\n   frame.actions.append(edit,change,withdraw);');
 replaceAsset('live-access-v2.js','  renderHistory(snapshot.withdrawn);','  window.SMD1NotificationUI?.group(snapshot,mutate);\n  renderHistory(snapshot.withdrawn);');
 replaceAsset('live-access-v2.js',"   $('memberAccessMembers').textContent='利用者情報を読み込んでいます…';","   $('memberAccessMembers').textContent='利用者情報を読み込んでいます…';if($('d1GroupNoticeSettings'))$('d1GroupNoticeSettings').hidden=true;if($('d1AdminNoticeSettings'))$('d1AdminNoticeSettings').hidden=true;");
 replaceAsset('live.html','<button id="manageAccess"','<button id="d1TournamentOpen" class="btn-blue" type="button" hidden disabled>🏆 大会当番実績</button><button id="d1EntryManageOpen" class="btn-blue" type="button" hidden disabled>大会管理</button><button id="manageAccess"');
 assets['d1-tournament-ui.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-tournament-ui.js'),'utf8');
 assets['tournament-entry.html']=fs.readFileSync(path.join(root,'d1-staging/app-native/tournament-entry-candidate.html'),'utf8');
 assets['d1-tournament-entry-export.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-tournament-entry-export.js'),'utf8');
 assets['d1-tournament-entry-documents.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-tournament-entry-documents.js'),'utf8');
 assets['d1-tournament-entry-transfer.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-tournament-entry-transfer.js'),'utf8');
 const {lineFriendshipLabel}=require('./line-friendship-ui.cjs');
 replaceAsset('live-access-v2.js',"   frame.details.append(cardLine('🔤 氏名カナ：'+(m.nameKana||'未登録')));","   frame.details.append(cardLine('🔤 氏名カナ：'+(m.nameKana||'未登録')));\n   frame.details.append(cardLine(("+lineFriendshipLabel.toString()+")(m.lineFriendship,window.SMDate?.dateTimeJst)));");
 // Native-only static dialog markup; insert at the same anchor before theme decoration.
 replaceAsset('live.html','<dialog id="d1ArchiveHub"',fs.readFileSync(path.join(root,'d1-staging/app-native/d1-management-dialogs.html'),'utf8')+'<dialog id="d1ArchiveHub"');
 assets['d1-notification-ui.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-notification-ui.js'),'utf8');
 assets['d1-audit-ui.js']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-audit-ui.js'),'utf8');
 replaceAsset('live.html','<script src="d1-local-ui.js"></script>','<script src="d1-local-ui.js"></script><script src="d1-audit-ui.js"></script><script src="d1-notification-ui.js"></script><script src="d1-tournament-ui.js"></script><script src="d1-manual-member.js"></script><script src="d1-proxy-attendance.js"></script>');
 // Preserve the original D1-only CSS bytes and cascade order; this is a build input, not a new public route.
 assets['stage-ui.css']+=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-management-extension.css'),'utf8');
 for(const [from,to] of usabilityUiEdits)replaceAsset('live.js',from,to);
 for(const [from,to] of scheduleShareUiEdits)replaceAsset('live.js',from,to);
 // View uses the same generated rendering, with server-selected read-only mode.

 // #1078 native mixed singles/doubles, scoped to the shared native match assets.
 replaceAsset("match.js","function maxNativeCourts_(cfg){return Math.min(4,Math.floor((S.view?.participants||[]).filter(p=>!cfg.excludedIds.includes(p.participationId)).length/4));}","function nativeSinglesPools_(cfg){\n const active=(S.view?.participants||[]).map(p=>p.participationId).filter(id=>!cfg.excludedIds.includes(id));\n const activeSet=new Set(active),selected=new Set(cfg.singlesIds||[]),single=active.filter(id=>selected.has(id));\n const effective=single.length>=2?new Set(single):new Set();\n const groups=(cfg.fixedGroups||[]).filter(g=>g.enabled!==false),groupMembers=new Set(groups.flatMap(g=>g.participationIds));\n const validGroups=groups.filter(g=>g.participationIds.every(id=>activeSet.has(id)));\n const loose=active.filter(id=>!effective.has(id)&&!groupMembers.has(id));\n const doubles=loose.length+validGroups.reduce((n,g)=>n+g.participationIds.length,0);\n const doublesCourts=Math.floor((validGroups.length+Math.floor(loose.length/2))/2);\n return {active,single,effective,doubles,doublesCourts,looseCount:loose.length,fixedTeamCount:validGroups.length};\n}\nfunction maxNativeCourts_(cfg){const p=nativeSinglesPools_(cfg);return Math.min(4,p.effective.size?Math.floor(p.effective.size/2)+p.doublesCourts:Math.floor(p.active.length/4));}\nfunction canDraftSingles_(){const n=(S.view?.participants||[]).length;return !S.view?.session&&((n>=2&&n<4)||!!draft().singlesIds?.length);}\nfunction nativeSinglesWarning_(cfg){\n const p=nativeSinglesPools_(cfg),messages=[];\n if(p.single.length===1)messages.push('シングルス対象者が1名のため、新しく生成する試合では一時的にダブルスとして組み合わせます。2名以上で自動的に有効になります。');\n if(p.effective.size&&p.doubles&&!p.doublesCourts)messages.push('現在のダブルス対象者・固定ペア設定ではダブルスが成立しません。');\n if(S.view?.session&&maxNativeCourts_(cfg)<1)messages.push('新しい対戦を生成できません。参加者・固定ペア設定を確認してください。');\n const warning=$('matchSinglesWarning');warning.textContent=messages.join(' ');warning.hidden=!messages.length;\n}\nfunction nativeFixedMember_(cfg,who){return (cfg.fixedGroups||[]).some(g=>g.participationIds.includes(who));}\nfunction changeSinglesControl_(p,cfg,single,session){\n const who=p.participationId,previous=(cfg.singlesIds||[]).includes(who),practiceId=S.practiceId,version=session?.settingsVersion;\n single.addEventListener('change',async()=>{\n  const checked=single.checked;single.checked=previous;\n  if(S.busy||SMMatchConfirm.isOpen()||checked===previous||single.disabled||!single.isConnected||!isDuty())return;\n  if(S.practiceId!==practiceId||S.view?.session?.settingsVersion!==version||S.view?.session?.sessionState==='finished')return;\n  const current=settings();\n  if(nativeFixedMember_(current,who)||current.excludedIds.includes(who))return;\n  const ids=checked?[...new Set([...(current.singlesIds||[]),who])]:(current.singlesIds||[]).filter(id=>id!==who);\n  await guard(async()=>{\n   if(session){await change('singles',{singlesIds:ids});notice('新規生成・再生成からシングルス設定を反映します。');}\n   else draftEdit(d=>{d.singlesIds=ids;});\n  });\n });\n}");
 replaceAsset("match.js","const cfg=initialDraft();const max=maxNativeCourts_(cfg)","const cfg=clone(draft());if(!cfg.singlesIds?.length)delete cfg.singlesIds;const max=maxNativeCourts_(cfg)");
 replaceAsset("match.js","?'この開催日の参加者はまだ登録されていません。4名以上の参加登録後に対戦表を作成できます。'","?'この開催日の参加者はまだ登録されていません。シングルスは2名以上、ダブルスは4名以上で対戦表を作成できます。'");
 replaceAsset("match.js",":count<4\n     ?'参加者は現在'+count+'名です。対戦表の作成には4名以上必要です。'",":count<4&&maxNativeCourts_(draft())<1\n     ?'参加者は現在'+count+'名です。2名以上をシングルスに設定すると対戦表を作成できます。'");
 replaceAsset("match.js","const maxCourts=maxNativeCourts_(cfg);","const maxCourts=maxNativeCourts_(cfg);nativeSinglesWarning_(cfg);");
 replaceAsset("match.js","$('matchSettingsHint').hidden=!!s;","$('matchSettingsHint').hidden=!!s;$('matchSettingsHint').textContent=canDraftSingles_()?'2名以上をシングルスに設定してください。':'対戦表を作成してから設定してください。';");
 replaceAsset("match.js","const roster=s?(v.participants||[]):[],people=$('matchPeople');","const roster=s||canDraftSingles_()?(v.participants||[]):[],people=$('matchPeople');");
 replaceAsset("match.js","row.dataset.status=select.value;select.disabled=finished;","row.dataset.status=select.value;select.disabled=!s||finished;");
 replaceAsset("match.js","row.append(select);people.append(row);});","const single=document.createElement('input');single.type='checkbox';single.className='match-singles-check';single.checked=(cfg.singlesIds||[]).includes(p.participationId);single.disabled=!!finished||select.value==='exclude'||nativeFixedMember_(cfg,p.participationId);single.setAttribute('aria-label',p.displayName+' シングルス');const singleLabel=el('label','match-singles-label');singleLabel.append(single,document.createTextNode('シングルス'));changeSinglesControl_(p,cfg,single,s);row.append(select,singleLabel);people.append(row);});");
 replaceAsset("match.js","selectOptions(id,roster,`${i+1}人目","selectOptions(id,roster.filter(p=>!(cfg.singlesIds||[]).includes(p.participationId)),`${i+1}人目");
 replaceAsset("match.js","const allowed=new Set((S.view?.participants||[]).map(p=>p.participationId)),used=new Set();","const allowed=new Set((S.view?.participants||[]).map(p=>p.participationId)),used=new Set();if(d.singlesIds!==undefined&&(!Array.isArray(d.singlesIds)||new Set(d.singlesIds).size!==d.singlesIds.length||d.singlesIds.some(id=>!allowed.has(id))))throw Object.assign(Error(),{code:'MATCH_INVALID_ROSTER'});");
 replaceAsset("match.js","if(!allowed.has(id)||used.has(id))throw Error('固定グループに重複があります');","if(!allowed.has(id)||used.has(id)||(d.singlesIds||[]).includes(id))throw Object.assign(Error('固定グループに重複があります'),{code:'MATCH_INVALID_GROUP'});");
 replaceAsset("match.html","<p id=\"matchAvailabilityMessage\"","<p id=\"matchSinglesWarning\" class=\"stage-system-message stage-system-message--warning\" role=\"status\" aria-live=\"polite\" hidden></p><p id=\"matchAvailabilityMessage\"");
 replaceAsset("match.js","function render(){const availability=$('matchAvailabilityMessage');","function render(){const singlesWarning=$('matchSinglesWarning');singlesWarning.textContent='';singlesWarning.hidden=true;const availability=$('matchAvailabilityMessage');");
 replaceAsset("match.js","function matchNoUpcoming_(){clearNativeCourtWarning_();","function matchNoUpcoming_(){const singlesWarning=$('matchSinglesWarning');singlesWarning.textContent='';singlesWarning.hidden=true;clearNativeCourtWarning_();");
 assets['match.css']+='\n.match-person .match-singles-label{display:inline-flex;align-items:center;gap:3px;white-space:nowrap;font-size:12px;flex:none}.match-singles-check{width:18px;height:18px;flex:none}.match-person{display:grid;grid-template-columns:minmax(0,1fr) max-content 83px max-content;column-gap:4px;justify-content:normal}.match-person-name{min-width:0;overflow-wrap:anywhere}.match-person select{width:83px;min-width:83px;box-sizing:border-box;flex:none}';
 // #1078: preserve action/settings DOM order, constrain only native management viewport.
 assets['match.css']+="\nbody[data-match-mode=\"management\"] > main.match-container{height:100dvh;max-height:100dvh;min-height:0;margin-block:0;padding-bottom:max(8px,env(safe-area-inset-bottom,0px));overflow-y:auto;overscroll-behavior-y:contain}body[data-match-mode=\"management\"] > main.match-container > :not(.match-body):not(.match-controls){flex-shrink:0}body[data-match-mode=\"management\"] .match-body{flex:1 1 0;min-height:64px;overscroll-behavior-y:contain}body[data-match-mode=\"management\"] .match-controls:not([hidden]){display:flex;flex-direction:column;flex:0 1 auto;min-height:0}body[data-match-mode=\"management\"] .match-controls > :not(.match-settings-panels){flex-shrink:0}body[data-match-mode=\"management\"] .match-settings-panels{flex:0 1 auto;min-height:0;max-height:47dvh;overflow-y:auto;overscroll-behavior-y:contain}body[data-match-mode=\"management\"] .match-settings-panels:not(:has(details[open])){flex-shrink:0} @media(max-height:400px){body[data-match-mode=\"management\"] > main.match-container{height:auto;min-height:100dvh;max-height:none;overflow:visible}body[data-match-mode=\"management\"] .match-body{flex:0 0 auto;max-height:40dvh;min-height:80px}body[data-match-mode=\"management\"] .match-controls:not([hidden]){flex:none}}";


 // #1078: narrow fixed-group choices without changing layout or server validation.
 replaceAsset('match.js',"function selectOptions(id,people,placeholder,finished){","const nativeFixedGroupFields_=['groupMember1','groupMember2','groupMember3'];\nfunction refreshNativeFixedGroupOptions_(roster,cfg,disabled,reset=false){\n const blocked=new Set([...(cfg.singlesIds||[]),...(cfg.fixedGroups||[]).flatMap(g=>g.participationIds)]);\n const eligible=roster.filter(p=>!blocked.has(p.participationId)),allowed=new Set(eligible.map(p=>String(p.participationId)));\n const used=new Set(),chosen=nativeFixedGroupFields_.map(id=>{\n  const value=reset?'':$(id).value;\n  if(!allowed.has(value)||used.has(value))return '';\n  used.add(value);return value;\n });\n nativeFixedGroupFields_.forEach((id,i)=>{\n  const own=chosen[i],others=new Set(chosen.filter((v,j)=>j!==i&&v));\n  selectOptions(id,eligible.filter(p=>!others.has(String(p.participationId))),(i+1)+'人目'+(i===2?'（任意）':''),disabled);\n  $(id).value=own;\n });\n}\nfunction selectOptions(id,people,placeholder,finished){");
 replaceAsset('match.js'," ['groupMember1','groupMember2','groupMember3'].forEach((id,i)=>selectOptions(id,roster.filter(p=>!(cfg.singlesIds||[]).includes(p.participationId)),`${i+1}人目${i===2?'（任意）':''}`,!s||finished));"," refreshNativeFixedGroupOptions_(roster,cfg,!s||finished,true);");
 replaceAsset('match.js',"\ninit();","\nfor(const id of nativeFixedGroupFields_)$(id).addEventListener('change',()=>{\n if(S.busy||!isDuty()||!S.view?.session||S.view.session.sessionState==='finished'||$(id).disabled)return;\n refreshNativeFixedGroupOptions_(S.view.participants||[],settings(),false);\n});\ninit();");
 // #1078: native-only three independent settings; preserve progression DOM order.
 {const html=assets['match.html'];
  const deleteRow=/<div class="match-delete-row">(<button[^>]*id="deleteMatch"[^>]*>[\s\S]*?<\/button>)<\/div>/;
  const deletion=html.match(deleteRow);
  if(!deletion||html.match(new RegExp(deleteRow.source,'g')).length!==1)throw Error('native match delete row contract');
  const lookahead=/<div class="settings-row">(<label for="lookahead">[\s\S]*?<button[^>]*id="saveLookahead"[^>]*>[\s\S]*?<\/button>)<\/div>/;
  if(!lookahead.test(html))throw Error('native match lookahead row contract');
  const weightedRow='<div class="settings-row"><label class="court-chips" for="matchWeightedFairness">忖度モード<input type="checkbox" id="matchWeightedFairness"></label></div>';
  if(html.split(weightedRow).length!==2)throw Error('native match weighted settings row contract');
  assets['match.html']=html.replace(deleteRow,'').replace(lookahead,(_,row)=>'<div class="settings-row native-match-lookahead-row">'+row+'</div>')
   .replace(weightedRow,()=>'<div class="settings-row native-match-number-row"><label class="court-chips" for="matchParticipantNumbers">項番表示<input type="checkbox" id="matchParticipantNumbers"></label></div><div class="settings-row native-match-weighted-row">'+weightedRow.slice('<div class="settings-row">'.length,-6)+deletion[1]+'</div>')
   .replace('<summary>参加者・固定ペア設定</summary>','<summary>参加者・シングルス設定</summary>')
   .replace('<h2>固定ペア・トリオ</h2><div id="currentGroups">','</section></details><details class="match-settings" id="fixedGroupSettings"><summary>固定ペア設定</summary><section class="match-settings-body"><h2>固定ペア・トリオ</h2><div id="currentGroups">');
  if(!assets['match.html'].includes('id="fixedGroupSettings"')||!assets['match.html'].includes('native-match-lookahead-row'))throw Error('native match settings split contract');
 }
 {const from="!$('courtSettings').open&&!$('participantSettings').open";
  if(assets['match.js'].split(from).length!==3)throw Error('native match third-panel polling contract');
  assets['match.js']=assets['match.js'].replaceAll(from,from+"&&!$('fixedGroupSettings').open");
 }
 replaceAsset('match.js'," const warning=$('matchSinglesWarning');warning.textContent=messages.join(' ');"," const singleCount=p.effective.size,doublesCount=p.doubles;\n if(singleCount&&doublesCount&&p.doublesCourts){\n  const capacity=Math.floor(singleCount/2),m=Math.min(cfg.enabledCourts.length,capacity+p.doublesCourts),lo=Math.max(0,m-p.doublesCourts),hi=Math.min(m,capacity);\n  // A fixed pair or trio occupies one team slot, and all its members share one play count.\n  // If every individual plays with frequency q, singles use q*S/2 courts; doubles use\n  // q*(loose/2 + fixedTeams)/2 courts. A trio is one team, NOT three loose players.\n  // Across maximum-fill allocations s is in [lo,hi]. Warn only if equal individual\n  // frequency is provably impossible (a necessary condition, not a fairness guarantee).\n  const equivalentDoubles=p.looseCount+2*p.fixedTeamCount,den=equivalentDoubles+2*singleCount,num=2*m*singleCount;\n  const impossible=m>0&&(num<lo*den||num>hi*den||4*m>den||(p.looseCount>0&&4*m*p.looseCount>2*Math.floor(p.looseCount/2)*den));\n  if(impossible)messages.push('現在の参加人数とシングルス設定では、全コートを使用した場合にプレイ回数に差が生じます。');\n }\n const warning=$('matchSinglesWarning');warning.textContent=messages.join(' ');");
 // Keep list scroll independent; no sticky/fixed progression controls or settings-panel scroller.
 assets['stage-ui.css']+='\nbody[data-match-mode="management"] #fixedGroupSettings.match-settings{margin-top:2px}body[data-match-mode="management"] #fixedGroupSettings>summary{display:flex;align-items:center;gap:7px;min-height:36px!important;padding-block:1px!important;line-height:1.2;list-style:none}body[data-match-mode="management"] #fixedGroupSettings>summary::-webkit-details-marker{display:none}body[data-match-mode="management"] #fixedGroupSettings>summary::before{content:"▸";flex:0 0 auto;color:#546e7a;font-size:15px}body[data-match-mode="management"] #fixedGroupSettings[open]>summary::before{content:"▾"}body[data-match-mode="management"] #fixedGroupSettings .match-settings-body{padding:4px}';
 assets['match.css']+='\n'+`
body[data-match-mode="management"] > main.match-container{height:var(--match-visible-height,100dvh);max-height:var(--match-visible-height,100dvh);overflow-y:auto}
body[data-match-mode="management"] .match-controls:not([hidden]){flex:0 0 auto}
body[data-match-mode="management"] .match-settings-panels{flex:none;max-height:none;overflow:visible}
body[data-match-mode="management"] .match-settings-body{max-height:none;overflow:visible}
body[data-match-mode="management"] #matchPeople{max-height:var(--match-people-height,200px);overflow-y:auto;overscroll-behavior-y:contain}
body[data-match-mode="management"] #currentGroups{max-height:var(--match-groups-height,120px);overflow-y:auto;overscroll-behavior-y:contain}
body[data-match-mode="management"] .native-match-lookahead-row{flex-wrap:nowrap;gap:4px;min-width:0;margin-bottom:0}
body[data-match-mode="management"] .native-match-lookahead-row input[type=number]{width:48px;min-width:36px;flex:0 1 48px}
body[data-match-mode="management"] .native-match-lookahead-row #saveLookahead{flex:none;white-space:nowrap}
body[data-match-mode="management"] .native-match-number-row{margin-block:8px 0}
body[data-match-mode="management"] .native-match-weighted-row{margin-top:8px;gap:8px}
body[data-match-mode="management"] .native-match-weighted-row #deleteMatch{margin-inline-start:auto;flex:none;white-space:nowrap;min-width:0;font-size:12px;padding-inline:6px}
@media(max-width:350px){body[data-match-mode="management"] .native-match-lookahead-row{gap:3px;font-size:11px}body[data-match-mode="management"] .native-match-lookahead-row input[type=number]{width:38px;flex-basis:38px}body[data-match-mode="management"] .native-match-lookahead-row button{font-size:11px;padding-inline:4px}}
`;
 // Measure only visible layout, never touch business settings, focus or scroll position.
 // A short viewport falls back to accessible outer scrolling if even one panel cannot fit.
 replaceAsset('match.js',"\ninit();","\n"+`
(function nativeMatchSettingsLayout_(){
 if(document.body.dataset.matchMode!=='management')return;
 const main=document.querySelector('main.match-container'),controls=$('matchControls'),body=$('matchBody');
 const panels=[$('courtSettings'),$('participantSettings'),$('fixedGroupSettings')],people=$('matchPeople'),groups=$('currentGroups');
 let scheduled=false,latest=null,opened=[];
 const measure=()=>{
  scheduled=false;
  if(!main||controls.hidden)return;
  const viewport=window.visualViewport;
  const height=Math.max(1,Math.floor(Math.min(window.innerHeight,viewport?.height||window.innerHeight)));
  main.style.setProperty('--match-visible-height',height+'px');
  const lists=[{el:people,open:panels[1].open,cap:200,key:'--match-people-height'},{el:groups,open:panels[2].open,cap:120,key:'--match-groups-height'}];
  const active=lists.filter(x=>x.open&&x.el.scrollHeight>0);
  // Fixed layout overhead includes the minimum 64px match list and all non-list controls.
  const overhead=controls.getBoundingClientRect().height-active.reduce((n,x)=>n+x.el.getBoundingClientRect().height,0)+Math.max(0,body.getBoundingClientRect().top-main.getBoundingClientRect().top+main.scrollTop)+64+12;
  let available=Math.max(0,height-overhead);
  const floor=36;
  const desired=active.map(x=>Math.min(x.cap,x.el.scrollHeight));
  // Reserve at least a row of each visible list. Collapse the oldest other open panel only
  // when the fixed elements themselves cannot fit; never hide the most recently opened one.
  if(available<active.reduce((n,x,i)=>n+Math.min(floor,desired[i]),0)||height<overhead){
   const victim=opened.find(p=>p.open&&p!==latest&&!p.contains(document.activeElement));
   if(panels.filter(p=>p.open).length>1&&victim){victim.open=false;return;}
  }
  for(let i=0;i<active.length;i++){
   const x=active[i],remaining=active.length-i,share=Math.max(Math.min(floor,desired[i]),Math.floor(available/remaining)),size=Math.min(desired[i],share);
   main.style.setProperty(x.key,size+'px');available-=size;
  }
 };
 const schedule=()=>{if(!scheduled){scheduled=true;requestAnimationFrame(measure);}};
 panels.forEach(p=>p.addEventListener('toggle',()=>{opened=opened.filter(x=>x!==p);if(p.open){latest=p;opened.push(p);}schedule();}));
 window.addEventListener('resize',schedule);window.visualViewport?.addEventListener('resize',schedule);
 if(typeof ResizeObserver==='function'){const observer=new ResizeObserver(schedule);observer.observe(controls);observer.observe(main);}
 schedule();
})();
`+"\ninit();");

 assets['match-view.html']=assets['match.html'].replace('data-match-mode="management"','data-match-mode="view"');
 // Native-only notification navigation; legacy Pages/GAS contract stays unchanged.
 assets['live.html']=assets['live.html'].replaceAll('メンバー権限管理','利用者情報');
 replaceAsset('live-access-v2.js',"$('memberAccessTitle').textContent='🔐 メンバー権限管理';","$('memberAccessTitle').textContent='🔐 利用者情報';if($('memberAccessTitle').dataset.skyIcon){const title=$('memberAccessTitle'),symbol=document.createElement('span');symbol.className='sky-legacy-symbol';symbol.textContent='🔐 ';title.replaceChildren(symbol,document.createTextNode('利用者情報'));}");
 replaceAsset('live-access-v2.js','   async openFromCheckLink(){','   async openFromNoticeLink(){if(document.body.dataset.noticeAccess!=="true"||actorRole!=="admin")return false;await open();if(dialog.open)$("memberAccessPending").scrollIntoView?.({block:"start"});return true;},\n   async openFromCheckLink(){');
 // Latest D1-only collection feedback; the legacy source and GAS contract remain unchanged.
 replaceAsset("live.html","<p id=\"stageInlineError\" class=\"stage-system-message stage-system-message--error\" role=\"alert\" hidden></p>","<p id=\"stageInlineError\" class=\"stage-system-message stage-system-message--error\" role=\"alert\" hidden></p><p id=\"d1AmountNotice\" class=\"stage-system-message stage-system-message--warning\" role=\"alert\" hidden></p>");
 replaceAsset("live.html","<small id=\"adjustmentStatus\" class=\"stage-field-save-status\" role=\"status\" aria-live=\"polite\"></small><span><input id=\"adjustment\" type=\"number\" value=\"0\" step=\"1\" inputmode=\"numeric\"> 円</span>","<select id=\"adjustmentDirection\" aria-label=\"当日補正の収支区分\" disabled><option value=\"income\">収入</option><option value=\"expense\">支出</option></select><span><input id=\"adjustment\" type=\"number\" value=\"0\" min=\"0\" step=\"1\" inputmode=\"numeric\"> 円</span>");
 replaceAsset("live.html","<small id=\"expenseStatus\" class=\"stage-field-save-status\" role=\"status\" aria-live=\"polite\"></small>","");
 for(const [from,to] of collectionUiEdits)replaceAsset('live.js',from,to);
 // Latest Sky device feedback: preserve source controls and their handlers.
 assets['live.html']=assets['live.html'].replace(/<h1>全力☆スマッシュ 運用管理[\s\S]*?<\/h1>/,'<h1>集金管理</h1>');
 assets['live.html']=assets['live.html'].replace(/(<button id="receiptBtn"[^>]*>[^<]*<\/button>)(<input id="homeReceipt"[^>]*>)(<button id="homeReceiptView"[^>]*>[^<]*<\/button>)/,'$3$1$2');
 assets['live.html']=assets['live.html'].replace(/(<button\b[^>]*\bid="(?:d1DeveloperPinOpen|d1DeveloperMasterOpen|d1PerfOpen)"[^>]*>)/g,t=>t.replace('btn-outline','btn-blue'));
 assets['live.html']=assets['live.html'].replace('<div id="memberAccessPending"></div>','<details class="sky-access-section" open><summary id="skyPendingSummary">登録申請</summary><div id="memberAccessPending"></div></details>').replace('<h3>利用者一覧</h3><div id="memberAccessMembers"></div>','<details class="sky-access-section" open><summary>利用者一覧</summary><div id="memberAccessMembers"></div></details>').replace('<div class="member-pending-heading"><h3>登録申請</h3>','<div class="member-pending-heading">');
 // The existing card/table rule is presentation-only. Preserve the underlying table,
 // finance ordering and buttons, and use the more compact 680px threshold in D1.
 assets['stage-ui.css']=assets['stage-ui.css'].replaceAll(/max-width:\s*900px/g,'max-width:679px');
 // Latest device feedback; operate on the generated D1 assets only.
 replaceAsset('live-access-v2.js','  pending.replaceChildren();members.replaceChildren();','  pending.replaceChildren();members.replaceChildren();\n  const pendingSummary=$("skyPendingSummary");if(pendingSummary)pendingSummary.textContent=snapshot.pending.length?"登録申請（承認待ち "+snapshot.pending.length+"件）":"登録申請";');
 replaceAsset('live-access-v2.js','   frame.head.append(select); // upper-right of the participant-style card','   frame.actions.append(select);');
 replaceAsset('live-access-v2.js','frame.actions.append(edit,change,withdraw);','frame.actions.append(change,edit,withdraw);');
 // Uncreated match is passive guidance, neutral gray per ui-system-message-policy-v1693.
 // Apply the approved theme only to generated D1 screens using the existing static CSS asset route.
 const {createEntryMemberUI}=require('./tournament-entry-member-ui.cjs');
 const {setupEntryPersonalInfo}=require('./tournament-entry-personal-info-ui.cjs');
 replaceAsset('live.js','if(S.actor.developerFeaturesEnabled===true){','if(S.actor.developerFeaturesEnabled===true){('+setupEntryPersonalInfo.toString()+')(S.actor,(path,body)=>window.SMD1Transport.call(path,body));');
 const {entryMemberTransportSource}=require('./tournament-entry-member-transport.cjs');
 replaceAsset('d1-live-transport.js','/* ENTRY_MEMBER_TRANSPORT */',entryMemberTransportSource());
 // Preserve the existing pending count/approval buttons and filter the already-rendered cards only.
 replaceAsset('live.html','<summary id="skyPendingSummary">登録申請</summary><div id="memberAccessPending"></div>','<summary id="skyPendingSummary">登録申請</summary><input type="search" class="native-roster-search" id="memberAccessPendingSearch" aria-label="申請者氏名・カナで検索" placeholder="申請者氏名・カナで検索" autocomplete="off" disabled><p id="memberAccessPendingCount" class="access-help" role="status"></p><div id="memberAccessPending"></div>');
 replaceAsset('live-access-v2.js',' function render(snapshot){',' function filterPendingApplications_(){const search=$("memberAccessPendingSearch"),pending=$("memberAccessPending"),count=$("memberAccessPendingCount");if(!search||!pending||!count)return;const norm=s=>String(s??"").normalize("NFKC").replace(/[ぁ-ゖ]/g,c=>String.fromCharCode(c.charCodeAt(0)+96)).replace(/\\s/gu,"").toLocaleLowerCase("ja");const term=norm(search.value),cards=[...pending.querySelectorAll("[data-pending-name]")];let shown=0;for(const card of cards){card.hidden=!norm(card.dataset.pendingName).includes(term)&&!norm(card.dataset.pendingKana).includes(term);if(!card.hidden)shown++;}search.disabled=!cards.length;count.textContent=cards.length?shown+" / "+cards.length+"件"+(shown?"":"（該当なし）"):"";}\n function render(snapshot){');
 replaceAsset('live-access-v2.js','   pending.append(frame.card);','   frame.card.dataset.pendingName=String(p.name||"");frame.card.dataset.pendingKana=String(p.nameKana||"");pending.append(frame.card);');
 replaceAsset('live-access-v2.js','  const adminCount=snapshot.members.filter(m=>m.active&&m.role===\'admin\').length;','  const pendingSearch=$("memberAccessPendingSearch");if(pendingSearch){pendingSearch.oninput=filterPendingApplications_;filterPendingApplications_();}\n  const adminCount=snapshot.members.filter(m=>m.active&&m.role===\'admin\').length;');
 replaceAsset('live-access-v2.js'," dialog.addEventListener('close',()=>{readVersion++;});"," dialog.addEventListener('close',()=>{readVersion++;const input=$('memberAccessPendingSearch'),count=$('memberAccessPendingCount');if(input){input.value='';input.disabled=true;input.oninput=null;}if(count)count.textContent='';});");
 assets['stage-ui.css']+='\n.stage-ui #memberAccessPending [data-pending-name][hidden]{display:none!important}';
 replaceAsset('live-access-v2.js',' function render(snapshot){',' const entryMemberUI=('+createEntryMemberUI.toString()+')(('+lineFriendshipLabel.toString()+'));\n function render(snapshot){');
 replaceAsset('live-access-v2.js',"  const pending=$('memberAccessPending'),members=$('memberAccessMembers');","  const pending=$('memberAccessPending'),members=$('memberAccessMembers');\n  entryMemberUI.start(snapshot,members,mutate,refresh,api);");
 replaceAsset('live-access-v2.js','   members.append(frame.card);','   members.append(entryMemberUI.card(m,frame));');
 replaceAsset('live-access-v2.js','  renderHistory(snapshot.withdrawn);','  entryMemberUI.finish();\n  renderHistory(snapshot.withdrawn);');
 assets['stage-ui.css']+='\n.entry-member-fields{display:grid;gap:6px;width:100%;min-width:0}.entry-member-fields fieldset{min-width:0}.entry-member-fields input,.entry-member-fields select{max-width:100%;box-sizing:border-box}';
 // Finance snapshot failures must not strand authenticated users in the home shell.
 // Native-only: preserve old GAS assets, write journals and server fences.
 for(const [from,to] of faultIsolationUiEdits)replaceAsset('live.js',from,to);
 const manageGrid=/<dialog\b[^>]*\bid="manageDialog"[^>]*>[\s\S]*?<div class="manage-grid">/g;
 const manageMatches=assets['live.html'].match(manageGrid);
 if(manageMatches?.length!==1)throw Error('native management fallback notice contract changed');
 assets['live.html']=assets['live.html'].replace(manageGrid,m=>m.replace('<div class="manage-grid">',"<p id=\"d1HomeUnavailableNotice\" class=\"stage-system-message stage-system-message--warning\" role=\"status\" hidden>集金データを確認できません。現金確認など一部の会計操作は停止しています。未確認の保存は再送しないでください。</p>"+'<div class="manage-grid">'));
 const sky=require('./sky-premium-art.cjs');
 assets['sky-premium-icons.webp']=sky.art(root).toString('base64');
 assets['d1-sky-premium.css']=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-sky-premium.css'),'utf8')+'\n'+sky.spriteCss;
 // Reuse the actual attendance badge rules, not copied color values.
 const friendshipBadgeRules=assets['d1-attendance.css'].match(/^\.attendance-badge(?:\.(?:attend|undecided|absent))?\{[^}]+\}$/gm)||[];
 if(friendshipBadgeRules.length!==4)throw Error('FRIENDSHIP_BADGE_STYLE_DRIFT');
 assets['d1-sky-premium.css']+='\n'+friendshipBadgeRules.map(rule=>'body[data-sky-theme] #memberAccessDialog '+rule).join('\n')+'\nbody[data-sky-theme] #memberAccessDialog .entry-member-meta{display:grid;justify-items:end;gap:3px;flex:none;}';
 for(const name of ['live.html','registration.html','attendance.html','visitor.html','visitor-admin.html','schedule-master.html','participants.html','participants-tall.html','match.html','match-view.html','guest.html','my-smash.html','my-smash-gacha.html']){
  if(!assets[name]||!/<body\b/.test(assets[name])||!assets[name].includes('</head>'))throw Error('Sky UI asset contract: '+name);
  assets[name]=sky.decorate(name,assets[name].replace(/<body\b/,'<body data-sky-theme="premium-sport"').replace('</head>','<link rel="stylesheet" href="d1-sky-premium.css"></head>'));
 }
 require('./d1-ui-toolbar.cjs').normalizeToolbars(assets);
 for(const [from,to] of receiptProgressUiEdits)replaceAsset('live.js',from,to);
 replaceAsset('stage-ui.js',"   } else {\n     if(busyDialog.open)busyDialog.close();","   } else {\n     receiptProgress(null);\n     if(busyDialog.open)busyDialog.close();");
 replaceAsset('stage-ui.js'," w.SMStageUX=Object.freeze({run,showError,showWarning,showWarningNotice,errorDetails,clearInlineError,isBusy:()=>processing});"," let receiptProgressNode=null;\n const receiptProgressLabels=['領収書ファイルを準備しています…','領収書の保存先を確認・保存しています…','収支行への添付を確認しています…','画面に反映しています…'];\n function receiptProgress(phase){\n  const label=$('stageBusyLabel');\n  if(phase===null){\n   if(receiptProgressNode){receiptProgressNode.remove();receiptProgressNode=null;label?.removeAttribute('aria-live');if(processing&&label)label.textContent='画面を更新しています…';}\n   return;\n  }\n  if(!processing||!busyDialog.open||!label||!Number.isInteger(phase)||phase<0||phase>3)return;\n  if(!receiptProgressNode){\n   receiptProgressNode=document.createElement('div');\n   receiptProgressNode.className='stage-receipt-progress stage-system-message stage-system-message--info';\n   receiptProgressNode.setAttribute('aria-hidden','true');\n   for(const title of ['準備','保存','添付確認','画面反映']){\n    const step=document.createElement('div'),bar=document.createElement('span'),text=document.createElement('small');\n    step.className='stage-receipt-step';bar.className='stage-receipt-step-bar';text.textContent=title;step.append(bar,text);receiptProgressNode.append(step);\n   }\n   label.insertAdjacentElement('afterend',receiptProgressNode);label.setAttribute('aria-live','polite');\n  }\n  label.textContent=receiptProgressLabels[phase];\n  [...receiptProgressNode.children].forEach((step,i)=>{step.dataset.state=i<phase?'done':i===phase?'active':'waiting';});\n }\n w.SMStageUX=Object.freeze({run,showError,showWarning,showWarningNotice,errorDetails,clearInlineError,isBusy:()=>processing,receiptProgress});");
 assets['stage-ui.css']+="\n.stage-ui #stageBusyDialog .stage-receipt-progress{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;box-sizing:border-box;width:100%;padding:8px 6px;margin:0;text-align:center}\n.stage-ui #stageBusyDialog .stage-receipt-step{min-width:0;display:grid;gap:4px}\n.stage-ui #stageBusyDialog .stage-receipt-step-bar{display:block;height:8px;border-radius:4px;background:#dbe6ef}\n.stage-ui #stageBusyDialog .stage-receipt-step small{font-size:11px;line-height:1.35;white-space:nowrap;color:#637382}\n.stage-ui #stageBusyDialog .stage-receipt-step[data-state=done] .stage-receipt-step-bar{background:#1976d2}\n.stage-ui #stageBusyDialog .stage-receipt-step[data-state=active] .stage-receipt-step-bar{background:repeating-linear-gradient(120deg,#1976d2 0 8px,#8ec5ee 8px 16px);background-size:32px 100%;animation:stage-receipt-wave .9s linear infinite}\n.stage-ui #stageBusyDialog .stage-receipt-step[data-state=active] small{color:#0d47a1;font-weight:700}\n@keyframes stage-receipt-wave{to{background-position:32px 0}}\n@media(prefers-reduced-motion:reduce){.stage-ui #stageBusyDialog .stage-receipt-step[data-state=active] .stage-receipt-step-bar{animation:none}}\n";

 // Final screen UI (#886): native generated assets only.
 for(const [from,to] of finalScreenUiEdits)replaceAsset('live.js',from,to);
 for(const [from,to] of dutyTodoUiEdits)replaceAsset('live.js',from,to);
 // Apply the exact reversible native-only shortcut edits.
 for(const [from,to] of homeCashUiEdits)replaceAsset('live.js',from,to);
 replaceAsset('stage-ui.js'," function inlineError(message){\n  const active=Array.from(document.querySelectorAll('dialog[open]'))\n   .filter(d=>d!==busyDialog&&d!==errorDialog);\n  const surface=active[active.length-1];"," function activeNoticeSurface(){\n  const active=Array.from(document.querySelectorAll('dialog[open]')).filter(d=>d!==busyDialog&&d!==errorDialog);\n  return active.slice().reverse().find(d=>d.contains(document.activeElement))||active[active.length-1]||null;\n }\n // Use the same screen-owned region for read/error/warning notices.\n // Only direct screen-level notices move; never move form validation,\n // amount-field status, a confirmation body or any control.\n function messageRegion(surface){\n  if(!surface||surface.dataset.popupKind!=='screen')return null;\n  const direct=[...surface.children];\n  let region=direct.find(n=>n.classList.contains('stage-message-region'));\n  const notices=direct.filter(n=>n.matches('p.stage-system-message:not(.stage-form-input-error)'));\n  if(!region){\n   region=document.createElement('div');region.className='stage-message-region';\n   region.setAttribute('aria-label','システムメッセージ');\n   const title=direct.find(n=>n.matches('.stage-dialog-toolbar,.participant-heading,.schedule-heading,h2'));\n   if(notices.length)surface.insertBefore(region,notices[0]);\n   else if(title)title.insertAdjacentElement('afterend',region);\n   else surface.prepend(region);\n  }\n  for(const n of notices)region.append(n);\n  return region;\n }\n function placeNotice(surface,note){\n  const region=messageRegion(surface);\n  if(region){region.prepend(note);return;}\n  const title=surface.querySelector('.stage-dialog-toolbar')||surface.querySelector('h2');\n  if(title)title.insertAdjacentElement('afterend',note);else surface.prepend(note);\n }\n function inlineError(message){\n  const surface=activeNoticeSurface();\n  if(surface)messageRegion(surface);");
 replaceAsset('stage-ui.js',"    const region=surface.querySelector('.stage-message-region');\n    if(region)region.insertAdjacentElement('afterbegin',note);\n    else surface.querySelector('h2')?.insertAdjacentElement('afterend',note);","    placeNotice(surface,note);");
 replaceAsset('stage-ui.js',"  const active=Array.from(document.querySelectorAll('dialog[open]')).filter(d=>d!==busyDialog&&d!==errorDialog),surface=active.slice().reverse().find(d=>d.contains(document.activeElement))||active[active.length-1];\n  if(!surface)return false;","  const surface=activeNoticeSurface();\n  if(!surface){\n   const region=$('stageHomeMessageRegion');if(!region)return false;\n   let note=region.querySelector('.stage-inline-warning');\n   if(!note){note=document.createElement('p');note.className='stage-inline-warning stage-system-message stage-system-message--warning';note.setAttribute('role','status');note.setAttribute('aria-live','polite');note.dataset.skyTransient='true';region.prepend(note);}\n   note.hidden=false;note.textContent=message;return true;\n  }\n  messageRegion(surface);");
 replaceAsset('stage-ui.js',"const region=surface.querySelector('.stage-message-region'),title=surface.querySelector('.stage-dialog-toolbar')||surface.querySelector('h2');if(region)region.insertAdjacentElement('afterbegin',note);else if(title)title.insertAdjacentElement('afterend',note);else surface.prepend(note);","placeNotice(surface,note);");
 replaceAsset('stage-ui.js','isBusy:()=>processing,receiptProgress});','isBusy:()=>processing,receiptProgress,messageRegion});');
 assets['d1-sky-premium.css']+="\n/* Native screen headings: override older per-dialog colors without touching popups/gacha. */\nbody[data-sky-theme]:not(:has(#smashGacha)) :is(h1[data-sky-icon],dialog[data-popup-kind=\"screen\"] h2[data-sky-icon]){color:#125484!important}\n.stage-ui[data-sky-theme] dialog[data-popup-kind=\"screen\"]>.stage-message-region:not(:has(>.stage-system-message:not([hidden]):not(:empty))){display:none}\n";


 // #1249: preserve the native scroll region and all amount controls across list refreshes.
 const collectionVisible=assets['live.html'].match(/(<div class="list" id="list"[^>]*>)<\/div>\s*(<div class="adjustment-box">[\s\S]*?<\/div>)\s*(?=<div class="expense-box">)/);
 if(!collectionVisible)throw Error('native collection adjustment layout drift');
 replaceAsset('live.html',collectionVisible[0],collectionVisible[1]+'<div id="collectionRows"></div>'+collectionVisible[2]+'</div>\n  ');
 for(const [from,to] of collection1249UiEdits)replaceAsset('live.js',from,to);
 // Stamp only the existing content-versioned references, using final asset bytes.
 // No change to script order, unversioned references, or immutable movie URLs.
 const versionedPages={
  'live.html':['visitor-approval.js','d1-local-ui.js','d1-proxy-attendance.js','live.js','date-format.js'],
  'match.html':['match.js','match-scoreboard.js','date-format.js'],
  'match-view.html':['match.js','match-scoreboard.js','date-format.js'],
  'guest.html':['match-scoreboard.js','date-format.js'],
  'visitor.html':visitorScripts,
  'visitor-admin.html':adminScripts,
  'schedule-master.html':[...scheduleScripts,'d1-local-ui.js']
 };
 for(const page of ['live.html','visitor.html','visitor-admin.html','schedule-master.html','participants.html','participants-tall.html','match.html','match-view.html'])versionedPages[page]=[...(versionedPages[page]||[]),'d1-sky-header-fit.js'];
 const revisions=new Map(),{createHash}=require('node:crypto');
 for(const [page,names] of Object.entries(versionedPages)){
  const required=new Set(names);
  assets[page]=assets[page].replace(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g,(tag,src)=>{
   const name=src.split('?')[0];
   if(!names.includes(name))return tag;
   if(!required.delete(name)||typeof assets[name]!=='string')throw Error('native script revision contract: '+page+' '+name);
   if(!revisions.has(name))revisions.set(name,createHash('sha256').update(assets[name]).digest('hex'));
   return tag.replace('src="'+src+'"','src="'+name+'?v='+revisions.get(name)+'"');
  });
  if(required.size)throw Error('native script revision missing: '+page+' '+[...required].join(','));
 }
 // GEN67: LIFF browser chrome uses HTML title, not the visible screen heading.
 // Preserve the accepted short match title (all three match routes), legacy Pages/GAS, paused/error pages.
 for(const page of ['live.html','registration.html','attendance.html','participants.html','participants-tall.html','visitor.html','visitor-admin.html','schedule-master.html','my-smash.html','my-smash-gacha.html']){
  const titles=assets[page]?.match(/<title>[^<]*<\/title>/g);
  if(titles?.length!==1)throw Error('native LIFF title contract: '+page);
  replaceAsset(page,titles[0],'<title>全力☆スマッシュ アプリケーション</title>');
 }
 html=assets['live.html'];
 for(const m of html.matchAll(/(?:src|href)="([^"]+)"/g)){const v=m[1].split('?')[0];if(v.startsWith('/d1-app/'))continue;if(!Object.hasOwn(assets,v))throw Error('unexpected UI asset: '+v);}
 return assets;
}
module.exports={legacyAssets,receiptUiEdits,navigationUiEdits,ledgerInputUiEdits,formValidationUiEdits,releaseUiEdits,usabilityUiEdits,scheduleShareUiEdits,multiuserUiEdits,collectionUiEdits,faultIsolationUiEdits,receiptProgressUiEdits,finalScreenUiEdits,dutyTodoUiEdits,homeCashUiEdits,collection1249UiEdits,parking1259UiEdits};

