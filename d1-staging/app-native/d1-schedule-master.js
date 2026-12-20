/* Standalone schedule shell. Shared generated functions preserve API receipts. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id),D1_STANDARD_PATH=true,D1_TRANSPORT=window.SMD1Transport,S={actor:null};
 const today=()=>{const a=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return a.year+'-'+a.month+'-'+a.day;};
 const uuid=()=>crypto.randomUUID(),dialog=id=>$(id).showModal(),close=id=>{if($(id).open)$(id).close();};
 let loading=false,ready=false,closed=false;
 const status=(kind,message)=>{const n=$('schedulePageStatus');n.className='stage-system-message stage-system-message--'+kind;n.textContent=message;};
 const toast=message=>status('success',message);
 function syncPayoutWeekday_(id,hint){const value=$(id).value,formatted=value?window.SMDate.date(value):'';const weekday=/\(([^)]+)\)$/.exec(formatted);$(hint).textContent=weekday?'（'+weekday[1]+'）':'';}
 function invalidate(){ready=false;SC.rows=[];$('scheduleList').replaceChildren();$('scheduleAdd').disabled=true;if($('scheduleCopy'))$('scheduleCopy').disabled=true;window.SMD1LocalUI?.scheduleShareReady(false);lockNativeMonths_('scheduleMonth','schedulePrevMonth','scheduleNextMonth');}
 function gateEdit(){if(closed||!ready||S.actor?.role!=='admin')throw Object.assign(Error('管理者権限と最新の日程を確認してください'),{code:'forbidden',status:403});}
 async function call(path,body){
  if(closed)throw Error('画面を閉じました');
  if(path==='/api/schedule/change'||path==='/api/schedule/delete-preview'||path==='/api/parking/list'||path==='/api/parking/change')gateEdit();
  try{return await D1_TRANSPORT.call(path,body);}
  catch(e){if(!closed&&(path==='/api/schedule/list'||e?.code==='D1_OPERATION_UNKNOWN'||[401,403,409].includes(e?.status)))invalidate();throw e;}
 }
 async function guard(action,label){
  if(closed||loading||!ready||window.SMStageUX.isBusy())return;
  try{await window.SMStageUX.run(label,action);}
  catch(e){if(!closed){if(D1_TRANSPORT.pending()||[401,403,409].includes(e?.status)){invalidate();close('scheduleEditDialog');close('scheduleActionDialog');}await window.SMStageUX.showError(e);}}
 }
 /* SHARED_SCHEDULE_FUNCTIONS */
 async function load(){
  if(closed||loading||window.SMStageUX.isBusy())return;
  loading=true;invalidate();$('scheduleReload').disabled=true;$('scheduleContent').inert=true;
  status('processing','練習日程を読み込んでいます…');
  try{
   S.actor=await call('/api/session');
   if(closed)return;
   if(S.actor?.role!=='admin'||!S.actor.memberId)throw Object.assign(Error('管理者権限を確認できません'),{code:'forbidden',status:403});
   await loadScheduleMaster_(()=>!closed);
   if(closed)return;
   ready=true;status('neutral','');
  }catch(e){if(!closed){invalidate();status('error',window.SMD1Errors.details(e).message);}}
  finally{loading=false;if(!closed){$('scheduleReload').disabled=false;$('scheduleContent').inert=false;}}
 }
 $('scheduleAdd').addEventListener('click',()=>{
  if(closed||!ready||loading||window.SMStageUX.isBusy()||D1_TRANSPORT.pending())return;
  try{gateEdit();openScheduleEditor_();}catch(e){void window.SMStageUX.showError(e);}
 });
 $('scheduleReload').addEventListener('click',load);
 window.SMD1LocalUI.bindScheduleShare(()=>!closed&&!loading&&ready&&S.actor?.role==='admin');
 $('scheduleMonth').addEventListener('change',load);
 for(const [id,step] of [['schedulePrevMonth',-1],['scheduleNextMonth',1]])$(id).addEventListener('click',()=>{if(ready&&!loading&&moveNativeMonth_('scheduleMonth',step))load();});
 $('scheduleDate').addEventListener('change',updateScheduleWeekday_);
 $('scheduleDate').addEventListener('input',updateScheduleWeekday_);
 $('scheduleEditCancel').addEventListener('click',()=>close('scheduleEditDialog'));
 $('scheduleEditForm').addEventListener('submit',saveScheduleMaster_);
 $('scheduleActionCancel').addEventListener('click',()=>{SC.action=null;close('scheduleActionDialog');});
 $('scheduleActionDialog').addEventListener('cancel',()=>{SC.action=null;});
 $('scheduleActionSubmit').addEventListener('click',executeScheduleAction_);
 $('schedulePageClose').addEventListener('click',()=>{
  if(closed||window.SMStageUX.isBusy())return;
  closed=true;ready=false;window.SMD1LocalUI.scheduleShareReady(false);$('scheduleContent').hidden=true;$('schedulePageStatus').hidden=true;$('stageInlineError').hidden=true;$('schedulePageClose').disabled=true;$('scheduleClosed').hidden=false;
  try{if(window.liff?.isInClient?.()){window.liff.closeWindow();return;}}catch{}
  try{window.close();}catch{}
 });
 setNativeMonth_('scheduleMonth',today().slice(0,7));load();
})();
