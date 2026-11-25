/* Native-only display behavior. Never modify a business state, form,
 * lock, operation journal or API request. No observers or polling. */
(function(){
 'use strict';
 const controls='button,a[href],input,select,textarea,summary,label,[role="button"],[role="checkbox"],[contenteditable="true"]';
 const blocked='[inert],:disabled,[aria-disabled="true"]';
 const errorOrBusy='[data-popup-kind="error"],[data-popup-kind="busy"],[role="alertdialog"],#matchBusyOverlay';
 const inline='.stage-system-message.stage-system-message--error';
 // Kana fields use the same browser-native validation bubble as required
 // names. Keep normalization and rules in the existing form validators.
 const kanaIds=new Set(['registrationKana','stageRegistrationKana','visitorKana','visitorMineEditKana','participantKana','memberAccessEditKanaV1657']);
 const kanaErrors=new WeakSet();
 function clearKana(field){
  if(field&&kanaErrors.has(field)){field.setCustomValidity('');kanaErrors.delete(field);}
 }
 window.SMD1FormValidation=Object.freeze({show(id,message){
  const field=typeof id==='string'&&document.getElementById(id);
  if(!field||!field.closest('form,dialog[open]')||field.disabled||field.closest('[hidden],[inert]')||typeof message!=='string')return false;
  if(kanaIds.has(id)&&typeof field.setCustomValidity==='function'&&typeof field.reportValidity==='function'){
   field.setCustomValidity(message);kanaErrors.add(field);field.reportValidity();return true;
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
  if(event.type==='input'||event.type==='change')clearKana(event.target);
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
  // Only text of the red inline banners is cleared. :empty hides it and
  // leaves its original hidden flag/classes intact for later errors.
  // Capture phase ensures a new error emitted by this operation survives.
  for(const node of document.querySelectorAll(inline)){
   if(!node.closest(errorOrBusy)&&node.textContent&&node.children.length===0)node.textContent='';
  }
 }
 // Cancel/close and form reset must not retain a custom error when a
 // different visitor/member record is opened using programmatic values.
 for(const type of ['close','reset'])document.addEventListener(type,event=>{
  const target=event.target;
  for(const id of kanaIds){const field=document.getElementById(id);if(field&&target?.contains(field))clearKana(field);}
 },true);
 for(const type of ['pointerdown','click','input','change','keydown','cancel'])
  document.addEventListener(type,clearOnAction,true);
})();
