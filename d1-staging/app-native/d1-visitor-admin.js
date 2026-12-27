/* Independent administrator visitor review; same shared cards and mutation journal. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 let loading=false,closed=false,ready=false,noticeSelected=false;
 const status=(kind,message)=>{const n=$('visitorAdminPageStatus');n.className='stage-system-message stage-system-message--'+kind;n.textContent=message;};
 function invalidate(){ready=false;$('visitorAdminCards').replaceChildren();$('visitorAdminPractice').disabled=true;}
 async function call(path,body){
  if(closed)throw Error('画面を閉じました');
  const writing=['/api/visitor/decide','/api/visitor/modify','/api/visitor/admin-add'].includes(path);
  if(writing&&(!ready||loading))throw Object.assign(Error('審査情報を更新してください'),{code:'D1_OPERATION_UNKNOWN'});
  try{return await window.SMD1Transport.call(path,body);}
  catch(e){if(!closed&&(path==='/api/visitor/admin-list'||e?.code==='D1_OPERATION_UNKNOWN'))invalidate();throw e;}
 }
 async function load(){
  if(closed||loading||window.SMStageUX.isBusy())return;
  loading=true;invalidate();$('visitorAdminRefresh').disabled=true;$('visitorAdminContent').inert=true;
  status('processing','ビジターの審査情報を読み込んでいます…');
  try{
   const actor=await call('/api/session');
   if(closed)return;
   if(actor?.role!=='admin'||actor.participationAvailable!==true||!actor.memberId)throw Object.assign(Error('管理者権限を確認できません'),{code:'forbidden',status:403});
   window.SMVisitor.setup({api:call,actor});
   await window.SMVisitor.loadAdmin(()=>!closed);
   if(closed)return;
   if(!noticeSelected){noticeSelected=true;const target=document.body.dataset.noticePractice,select=$('visitorAdminPractice');if(target&&Array.from(select.options).some(o=>o.value===target)){select.value=target;select.dispatchEvent(new Event('change'));}}
   ready=true;status('neutral','');
  }catch(e){if(!closed){invalidate();status('error',window.SMD1Errors.details(e).message);}}
  finally{loading=false;if(!closed){$('visitorAdminRefresh').disabled=false;$('visitorAdminContent').inert=false;}}
 }
 window.SMStageRead={open:()=>load()};
 $('visitorAdminPageClose').addEventListener('click',()=>{
  if(closed||window.SMStageUX.isBusy())return;
  closed=true;ready=false;$('visitorAdminContent').hidden=true;$('visitorAdminPageStatus').hidden=true;$('stageInlineError').hidden=true;$('visitorAdminPageClose').disabled=true;$('visitorAdminClosed').hidden=false;
  try{if(window.liff?.isInClient?.()){window.liff.closeWindow();return;}}catch{}
  try{window.close();}catch{}
 });
 load();
})();
