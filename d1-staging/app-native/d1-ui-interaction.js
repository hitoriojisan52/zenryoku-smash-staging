/* Native-only display behavior. Never modify a business state, form,
 * lock, operation journal or API request. No observers or polling. */
(function(){
 'use strict';
 // Shared native confirmation: no writes until explicit acceptance; dismiss/Escape
 // and lost owner/permission always return false. Callers recheck business state.
 let confirming=false;
 window.SMD1UIConfirm=Object.freeze({ask({owner,title,message,action='実行する',danger=false,inlineOwner=false,inputField=null,inputLabel='',extraField=null,extraLabel=''}){
  const active=()=>!!owner?.isConnected&&!owner.inert&&!window.SMStageUX?.isBusy()&&(inlineOwner?(owner.matches('.form')||(owner.matches('[data-entry-confirm-owner="true"]')&&owner.closest('body.entry-page')))&&!owner.closest('[hidden],[inert]'):owner.open===true);
  if(confirming||!active())return Promise.resolve(false);
  confirming=true;
  return new Promise(resolve=>{
   const d=document.createElement('dialog'),h=document.createElement('h2'),p=document.createElement('p'),row=document.createElement('div'),cancel=document.createElement('button'),ok=document.createElement('button');
   d.id='d1SharedConfirm';d.dataset.popupKind=danger?'danger':'confirm';d.setAttribute('aria-labelledby','d1SharedConfirmTitle');h.id='d1SharedConfirmTitle';h.textContent=title;p.textContent=message;row.className='modal-actions';
   const fields=[[inputField,inputLabel],[extraField,extraLabel]].filter(([field])=>field instanceof HTMLInputElement||field instanceof HTMLTextAreaElement);
   cancel.type=ok.type='button';cancel.className='btn-outline';cancel.textContent='キャンセル';ok.className=danger?'btn-danger':'btn-green';ok.textContent=action;row.append(cancel,ok);d.append(h,p);for(const [field,caption] of fields){const label=document.createElement('label');label.textContent=caption;label.append(field);d.append(label);}d.append(row);
   let accepted=false,done=false;const dismiss=()=>{accepted=false;if(d.open)d.close();};
   const finish=()=>{if(done)return;done=true;owner.removeEventListener('close',dismiss);d.remove();confirming=false;resolve(accepted&&active());};
   cancel.addEventListener('click',dismiss);ok.addEventListener('click',()=>{if(!d.open||d.inert)return;if(fields.some(([field])=>!field.reportValidity()))return;accepted=true;d.close();});d.addEventListener('cancel',e=>{e.preventDefault();dismiss();});d.addEventListener('close',finish,{once:true});owner.addEventListener('close',dismiss,{once:true});
   try{document.body.append(d);d.showModal();cancel.focus({preventScroll:true});}catch{accepted=false;finish();}
  });
 }});
 const controls='button,a[href],input,select,textarea,summary,label,[role="button"],[role="checkbox"],[contenteditable="true"]';
 const blocked='[inert],:disabled,[aria-disabled="true"]';
 const errorOrBusy='[data-popup-kind="error"],[data-popup-kind="busy"],[role="alertdialog"],#matchBusyOverlay';
 const inline='.stage-system-message.stage-system-message--error';
 // Only reviewed one-shot emitters, never infer transience from color alone.
 const transient=':is(#attendanceStatus,#visitorPageStatus,#schedulePageStatus,#scheduleCopyStatus,#d1TournamentStatus,#d1ManualMemberStatus,#d1ProxyAttendanceStatus,#smashGachaStatus,#smashAdminStatus,#smashManagedUrStatus,#smashManagedFixedStatus).stage-system-message--success,#matchCourtWarning.stage-system-message--warning,[data-sky-transient="true"]:is(.stage-system-message--info,.stage-system-message--success,.stage-system-message--warning)';
 // Kana errors use the same browser-native constraint bubble as required names.
 const kanaFields=new Set(['visitorKana','visitorMineEditKana','participantKana','stageRegistrationKana','registrationKana','memberAccessEditKanaV1657']);
 function clearKanaValidity(event){
  const field=event.currentTarget;
  field.setCustomValidity('');
  field.removeEventListener('input',clearKanaValidity);
  field.removeEventListener('blur',clearKanaValidity);
 }
 window.SMD1FormValidation=Object.freeze({show(id,message){
  const field=typeof id==='string'&&document.getElementById(id);
  if(!field||!field.closest('form,dialog[open]')||field.disabled||field.closest('[hidden],[inert]')||typeof message!=='string')return false;
  if(kanaFields.has(id)){
   field.setCustomValidity(message);
   field.addEventListener('input',clearKanaValidity);
   field.addEventListener('blur',clearKanaValidity);
   field.reportValidity();
   return true;
  }
  const noteId=field.id+'-input-error';
  let note=document.getElementById(noteId);
  if(!note){
   note=document.createElement('p');note.id=noteId;note.className='stage-system-message stage-system-message--error stage-form-input-error';
   note.setAttribute('role','alert');
   const anchor=field.closest('.payout-date-field')||field;anchor.insertAdjacentElement('afterend',note);
   const described=(field.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean);
   if(!described.includes(noteId))field.setAttribute('aria-describedby',[...described,noteId].join(' '));
  }
  note.textContent=message;field.focus({preventScroll:true});note.scrollIntoView({block:'nearest'});return true;
 }});
 function clearOnAction(event){
  if(!event.isTrusted)return;
  const target=event.target;
  if(!target?.closest||target.closest(errorOrBusy))return;
  // Acknowledge an error dialog first. Its original screen banner remains
  // until the next real operation, including keyboard/cancel navigation.
  const control=target.closest(controls);
  const cancel=(event.type==='cancel'||event.type==='keydown'&&event.key==='Escape')&&target.closest('dialog[open]');
  if(!control&&!cancel)return;
  if(target.closest(blocked)||control?.closest(blocked))return;
  if(event.type==='keydown'&&(event.ctrlKey||event.metaKey||event.altKey||['Tab','Shift','Control','Alt','Meta','CapsLock'].includes(event.key)))return;
  // Keep existing red banner behavior. Reviewed transient notices use the same
  // presentation-only dismissal; processing, persistent constraints and popup bodies are excluded.
  // Capture phase ensures a new error emitted by this operation survives.
  // New gacha integration is success-only: its persistent errors and result
  // warnings must not disappear just because the member operates another control.
  // On the standalone entry page, clearing a banner on pointerdown can move
  // the target button before click is delivered. Clear on committed actions.
  if(document.body?.dataset?.d1NoticePolicy!=='transient-only'&&!(event.type==='pointerdown'&&document.body?.classList.contains('entry-page')))for(const node of document.querySelectorAll(inline)){
   if(!node.closest(errorOrBusy)&&node.textContent&&node.children.length===0)node.textContent='';
  }
  // A pointerdown may precede a click that emits a new message. For new one-shot
  // notices only dismiss on committed input/click/change/keyboard operations.
  if(event.type!=='pointerdown'){
   for(const node of document.querySelectorAll(transient)){
    if(!node.closest(errorOrBusy)&&node.textContent&&node.children.length===0)node.textContent='';
   }
  }
 }
 for(const type of ['pointerdown','click','input','change','keydown','cancel'])
  document.addEventListener(type,clearOnAction,true);
})();
