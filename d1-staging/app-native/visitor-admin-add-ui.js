 // Embedded in the shared visitor review closure by the native asset builder.
 let directAddData=null,directDraft=null,directBusy=false;
 function loadDirectAdd(result){
  const form=$('visitorAdminAddForm');if(!form)return;
  const select=$('visitorAdminAddPractice'),previous=select.value;
  directAddData=result.directAdd;
  const allowed=new Set(directAddData?.practiceIds||[]);
  const choices=adminDates.filter(p=>p.date>=w.SMDate.todayJst()&&allowed.has(p.practiceId));
  const placeholder=node('option','','参加希望日を選択');placeholder.value='';
  select.replaceChildren(placeholder,...choices.map(p=>{const opt=node('option','',practiceOption(p));opt.value=p.practiceId;return opt;}));
  select.value=choices.some(p=>p.practiceId===previous)?previous:'';
  $('visitorAdminAddInviter').textContent='招致者：'+(directAddData?.inviterName||'確認できません');
  $('visitorAdminAddSubmit').disabled=!choices.length||!directAddData?.inviterName;
 }
 function bindDirectAdd(){
  const form=$('visitorAdminAddForm');if(!form)return;
  const dialog=$('visitorAdminAddConfirm'),reset=()=>{form.reset();directDraft=null;$('visitorAdminAddSection').open=false;};
  $('visitorAdminAddCancel').addEventListener('click',reset);
  $('visitorAdminAddBack').addEventListener('click',()=>{directDraft=null;dialog.close();});
  dialog.addEventListener('cancel',()=>{directDraft=null;});
  form.addEventListener('submit',async e=>{
   e.preventDefault();if(directBusy||actor?.role!=='admin')return;
   const normalize=s=>s.normalize('NFKC').replace(/[\s\u3000]+/g,'');
   const practiceId=$('visitorAdminAddPractice').value,practice=adminDates.find(p=>p.practiceId===practiceId);
   const name=normalize($('visitorAdminAddName').value),nameKana=normalize($('visitorAdminAddKana').value),memo=$('visitorAdminAddMemo').value.trim();
   if(!practice||!directAddData?.practiceIds.includes(practiceId)||practice.date<w.SMDate.todayJst()||!name||name.length>60||/^[=+@]/.test(name)||nameKana.length>100||nameKana&&!/^[ァ-ヶー・]+$/.test(nameKana)||memo.length>200||!directAddData.inviterName){await w.SMStageUX.showError(Error('参加希望日・お名前・カナ・備考を確認してください。'));return;}
   directDraft={practiceId,name,nameKana,memo};
   $('visitorAdminAddText').textContent=practiceOption(practice)+' / '+name+(nameKana?'（'+nameKana+'）':'')+' / 備考：'+(memo||'なし')+' / 招致者：'+directAddData.inviterName+'。承認済み・参加として追加します。LINE通知は送信しません。';
   dialog.showModal();
  });
  $('visitorAdminAddSave').addEventListener('click',async()=>{
   if(directBusy||!directDraft||actor?.role!=='admin')return;
   const draft=directDraft;directDraft=null;dialog.close();directBusy=true;
   try{await busy('ビジターを追加しています…',async()=>{
    const requestId='VR-'+crypto.randomUUID(),participantId='PV-'+crypto.randomUUID();
    const result=await api('/api/visitor/admin-add',{...draft,requestId,participantId,operationId:crypto.randomUUID()});
    if(result?.requestId!==requestId||result?.participantId!==participantId||result?.status!=='approved'||result?.version!==1)throw Error('追加結果を確認できません。更新で確認してください。');
    reset();$('visitorAdminPractice').value=draft.practiceId;if($('visitorAdminTabs'))$('visitorAdminTabs').dataset.filter='approved';await loadAdmin();if(refreshAfterDecision)await refreshAfterDecision();
    const msg=$('visitorAdminStatus');msg.className='stage-system-message stage-system-message--success';msg.textContent='承認済みのビジターを追加しました。';
   });}finally{directBusy=false;}
  });
 }
