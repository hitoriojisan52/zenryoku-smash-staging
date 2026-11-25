/* One-time enrollment. Secret only in DOM/memory and HTTPS POST. */
(function(w){
 'use strict';
 const $=id=>document.getElementById(id),open=$('d1DeveloperEnrollOpen'),dlg=$('d1DeveloperEnrollDialog'),phrase=$('d1DeveloperPhrase'),saved=$('d1DeveloperSaved'),save=$('d1DeveloperEnrollSave'),cancel=$('d1DeveloperEnrollCancel'),status=$('d1DeveloperEnrollStatus');
 let allowed=false,busy=false,attempted=false;
 function controls(){open.hidden=!allowed;open.disabled=!allowed||busy||attempted;save.disabled=busy||attempted||!allowed||!saved.checked;cancel.disabled=busy;}
 function clear(){phrase.value='';saved.checked=false;status.textContent='';controls();}
 open.addEventListener('click',()=>{if(!allowed||busy||attempted)return;clear();phrase.value=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');dlg.showModal();});
 saved.addEventListener('change',controls);
 cancel.addEventListener('click',()=>{if(!busy)dlg.close();});
 dlg.addEventListener('cancel',e=>{if(busy)e.preventDefault();});dlg.addEventListener('close',clear);
 save.addEventListener('click',async()=>{if(save.disabled)return;busy=true;attempted=true;controls();
 try{const v=await w.SMD1Transport.call('/api/developer/enroll',{phrase:phrase.value});if(v?.enrolled!==true)throw Error('unknown');allowed=false;phrase.value='';status.textContent='登録しました。画面を閉じてLINEから開き直してください。';}
 catch{phrase.value='';status.textContent='結果を確認できません。再送せずLINEから開き直し、登録状態を確認してください。';}
 finally{busy=false;controls();}
 });
 w.SMD1DeveloperEnroll=Object.freeze({setup(actor){allowed=actor?.developerEnrollmentAvailable===true;controls();}});
})(window);

/* Developer-only change form. Plain text inputs by explicit UI specification;
 * existing value is never retrieved from the server. */
(function(w){
 'use strict';
 const $=id=>document.getElementById(id),open=$('d1DeveloperPinOpen'),dlg=$('d1DeveloperPinDialog');
 if(!open||!dlg)return;
 const current=$('d1DeveloperPinCurrent'),next=$('d1DeveloperPinNext'),confirm=$('d1DeveloperPinConfirm'),save=$('d1DeveloperPinSave'),cancel=$('d1DeveloperPinCancel'),status=$('d1DeveloperPinStatus'),recovery=$('d1DeveloperRecoveryCode'),saved=$('d1DeveloperRecoverySaved');
 let allowed=false,busy=false,attempted=false,unknown=false;
 function clear(){current.value='';next.value='';confirm.value='';recovery.value='';saved.checked=false;status.textContent='';}
 function controls(){open.hidden=!allowed;open.disabled=!allowed||busy||unknown;save.disabled=!allowed||busy||attempted||!saved.checked;cancel.disabled=busy;for(const x of [current,next,confirm,saved])x.disabled=busy||attempted;}
 open.addEventListener('click',()=>{if(!allowed||busy||unknown)return;clear();attempted=false;recovery.value=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');controls();dlg.showModal();});
 saved.addEventListener('change',controls);
 cancel.addEventListener('click',()=>{if(!busy)dlg.close();});dlg.addEventListener('cancel',e=>{if(busy)e.preventDefault();});dlg.addEventListener('close',clear);
 save.addEventListener('click',async()=>{
  if(save.disabled)return;
  for(const x of [current,next,confirm])if(!x.reportValidity())return;
  if(!/^[0-9]{8}$/.test(next.value)||next.value!==confirm.value||!saved.checked||!/^[a-f0-9]{32}$/.test(recovery.value)){status.textContent='新しい8桁の数字と確認用入力を確認してください。';return;}
  busy=true;attempted=true;controls();
  try{const v=await w.SMD1Transport.call('/api/developer/pin-change',{current:current.value,next:next.value,confirm:confirm.value,recovery:recovery.value});if(v?.changed!==true)throw Error('unknown');clear();status.textContent='✅ パスフレーズと復旧コードを設定しました。';}
  catch(e){current.value='';next.value='';confirm.value='';if(e?.status===429){status.textContent='⚠️ 15分間のロック中です。';}else if([400,403].includes(e?.status)){attempted=false;status.textContent='❌ 現在のパスフレーズまたは本人認証を確認してください。認証から5分を超えた場合はLINEから開き直してください。';}else{unknown=true;status.textContent='変更結果を確認できません。再送せず、新旧の復旧コードを保管してLINEから開き直してください。';}}
  finally{busy=false;controls();}
 });
 w.SMD1DeveloperPin=Object.freeze({setup(actor){allowed=actor?.developerPinAvailable===true&&actor?.developerAvailable===true;controls();}});
})(window);
