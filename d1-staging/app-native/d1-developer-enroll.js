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
