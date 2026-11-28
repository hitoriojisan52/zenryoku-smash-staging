/* Developer-only manual registration UI. No PII in persistent browser storage. */
(function(w){
 'use strict';
 const $=id=>document.getElementById(id),open=$('d1ManualMemberOpen'),dlg=$('d1ManualMemberDialog');
 if(!open||!dlg)return;
 const form=$('d1ManualMemberForm'),line=$('d1ManualMemberLine'),name=$('d1ManualMemberName'),kana=$('d1ManualMemberKana'),confirmed=$('d1ManualMemberConfirm'),save=$('d1ManualMemberSave'),lookup=$('d1ManualMemberLookup'),close=$('d1ManualMemberClose'),status=$('d1ManualMemberStatus');
 let allowed=false,busy=false,blocked=true;
 const message=(kind,text)=>{status.className='stage-system-message stage-system-message--'+kind;status.textContent=text;};
 const fields=[line,name,kana,confirmed];
 function controls(){for(const x of fields)x.disabled=busy||blocked||!allowed;save.disabled=busy||blocked||!allowed||!form.checkValidity();lookup.disabled=busy||!allowed;close.disabled=busy;}
 function clear(){form.reset();}
 function normalize(x){return x.normalize('NFKC').replace(/\s+/g,'');}
 async function check(){
  if(busy||!allowed)return;busy=true;blocked=true;controls();message('processing','登録結果を確認しています…');
  try{const v=await w.SMD1Transport.call('/api/developer/manual-member-lookup',{});if(!['none','committed'].includes(v?.status))throw Error();blocked=false;if(v.status==='committed'){clear();message('success','利用者登録が完了しました。');}else message('neutral','');}
  catch{message('error','登録結果を確認できません。再登録せず、登録結果確認を行ってください。');}
  finally{busy=false;controls();}
 }
 open.addEventListener('click',()=>{if(!allowed)return;clear();dlg.showModal();void check();});
 close.addEventListener('click',()=>{if(!busy)dlg.close();});
 dlg.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
 dlg.addEventListener('close',()=>{clear();message('neutral','');});
 form.addEventListener('input',controls);form.addEventListener('change',controls);
 lookup.addEventListener('click',check);
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(!allowed||busy||blocked||!form.reportValidity())return;
  const body={lineUserId:line.value,displayName:normalize(name.value),nameKana:normalize(kana.value),identityConfirmed:confirmed.checked,operationId:crypto.randomUUID()};
  if(!body.displayName||(body.nameKana&&!/^[ァ-ヶー・]+$/.test(body.nameKana))){message('error','氏名・氏名カナを確認してください。');return;}
  busy=true;controls();message('processing','利用者を登録しています…');
  try{const v=await w.SMD1Transport.call('/api/developer/manual-member-register',body);if(v?.status!=='approved'||v.role!=='member'||v.operationId!==body.operationId)throw Error();clear();message('success','利用者登録が完了しました。');}
  catch(e){if(e?.code==='conflict')message('error','このLINEユーザーIDは登録済み、または利用申請履歴があります。利用者一覧・申請一覧を確認してください。');else if(e?.code==='invalid_input')message('error','入力内容を確認してください。');else{blocked=true;message('error','登録結果を確認できません。再登録せず、登録結果確認を行ってください。');}}
  finally{busy=false;controls();}
 });
 w.SMD1ManualMember=Object.freeze({setup(a){allowed=a?.developerAvailable===true&&a?.memberManagementAvailable===true;open.hidden=!allowed;open.disabled=!allowed;controls();}});
})(window);
