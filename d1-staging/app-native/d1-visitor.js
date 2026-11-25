/* Independent visitor application. Only own visitor APIs; no management boot. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id),today=()=>window.SMDate.todayJst(),uuid=()=>crypto.randomUUID();
 const S={actor:null};
 let loading=false,closed=false,ready=false;
 const status=(kind,message)=>{const n=$('visitorPageStatus');n.className='stage-system-message stage-system-message--'+kind;n.textContent=message;};
 const scheduleDateValid_=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&window.SMCashReconcile.validDate(d);
 const dialog=id=>{if(!closed&&!$(id).open)$(id).showModal();};
 const close=id=>{if($(id).open)$(id).close();};
 const toast=message=>status('success',message);
 async function call(path,body){
  if(closed)throw Error('画面を閉じました');
  if(['/api/visitor/request','/api/visitor/modify'].includes(path)&&(!ready||VIS.unknownResult))throw Object.assign(Error('申請状況を更新してください'),{code:'D1_OPERATION_UNKNOWN'});
  if(typeof window.SMD1Transport?.call!=='function')throw Object.assign(Error('ビジター申請の接続を初期化できません'),{code:'D1_READ_INVALID',apiPath:path});
  try{return await window.SMD1Transport.call(path,body);}
  catch(e){if(e?.code==='D1_OPERATION_UNKNOWN'){ready=false;VIS.unknownResult=true;$('visitorSubmit').disabled=true;}throw e;}
 }
 async function guard(fn,label){
  if(closed||loading||!ready||window.SMStageUX.isBusy())return;
  try{await window.SMStageUX.run(label,fn);}
  catch(e){if(!closed)await window.SMStageUX.showError(e);}
 }
 /* SHARED_VISITOR_FUNCTIONS */
 async function load(){
  if(closed||loading||window.SMStageUX.isBusy())return;
  loading=true;ready=false;$('visitorMineRefresh').disabled=true;$('visitorContent').inert=true;
  status('processing','開催日とビジター申請状況を読み込んでいます…');
  try{
   const a=await call('/api/session');
   if(a?.participationAvailable!==true||!['member','duty','admin'].includes(a.role)||!a.memberId)throw Object.assign(Error('利用権限を確認できません'),{code:'forbidden',status:403});
   if(closed)return;S.actor=a;window.SMVisitor.setup({api:call,actor:a});
   const response=await call('/api/visitor/practices');
   if(closed)return;
   // Sequential reads avoid racing recovery of the shared participation journal.
   VIS.practices=validateVisitorPractices_(response);
   await window.SMVisitor.loadMine(()=>!closed);
   if(closed)return;VIS.unknownResult=false;ready=true;
   renderVisitorPracticeOptions_();$('visitorContent').hidden=false;
   $('visitorMineCards').hidden=false;$('visitorNewFormSection').hidden=false;status('neutral','');
  }catch(e){
   if(!closed){$('visitorContent').hidden=false;$('visitorMinePractice').disabled=true;$('visitorMineCards').hidden=true;$('visitorNewFormSection').hidden=true;const item=window.SMD1Errors.details(e);status('error',item.message);}
  }finally{loading=false;if(!closed){$('visitorMineRefresh').disabled=false;$('visitorContent').inert=false;}}
 }
 window.SMStageRead={open:()=>load()};
 $('visitorForm').addEventListener('submit',e=>{if(!ready||loading||closed||window.SMStageUX.isBusy()){e.preventDefault();return;}return confirmVisitorForm_(e);});
 $('visitorCancel').addEventListener('click',()=>{$('visitorNewFormSection').open=false;});
 $('visitorConfirmCancel').addEventListener('click',()=>{VIS.draft=null;close('visitorConfirmDialog');});
 $('visitorConfirmDialog').addEventListener('cancel',()=>{VIS.draft=null;});
 $('visitorConfirmSave').addEventListener('click',registerVisitor_);
 $('visitorClose').addEventListener('click',()=>{
  if(closed||window.SMStageUX.isBusy())return;
  closed=true;ready=false;$('visitorContent').hidden=true;$('visitorPageStatus').hidden=true;$('visitorClose').disabled=true;$('visitorClosed').hidden=false;
  try{if(window.liff?.isInClient?.()){window.liff.closeWindow();return;}}catch{}
  try{window.close();}catch{}
 });
 load();
})();
