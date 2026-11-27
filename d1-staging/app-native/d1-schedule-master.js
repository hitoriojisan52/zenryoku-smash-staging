/* Standalone schedule shell. Shared generated functions preserve API receipts. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id),D1_STANDARD_PATH=true,D1_TRANSPORT=window.SMD1Transport,S={actor:null};
 const today=()=>{const a=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return a.year+'-'+a.month+'-'+a.day;};
 const uuid=()=>crypto.randomUUID(),dialog=id=>$(id).showModal(),close=id=>{if($(id).open)$(id).close();};
 let loading=false,ready=false,closed=false,sharing=false;
 const status=(kind,message)=>{const n=$('schedulePageStatus');n.className='stage-system-message stage-system-message--'+kind;n.textContent=message;};
 const toast=message=>status('success',message);
 function syncPayoutWeekday_(id,hint){const value=$(id).value,formatted=value?window.SMDate.date(value):'';const weekday=/\(([^)]+)\)$/.exec(formatted);$(hint).textContent=weekday?'（'+weekday[1]+'）':'';}
 function invalidate(){ready=false;SC.rows=[];$('scheduleList').replaceChildren();$('scheduleAdd').disabled=true;if($('scheduleCopy'))$('scheduleCopy').disabled=true;$('scheduleLineShare').disabled=true;lockNativeMonths_('scheduleMonth','schedulePrevMonth','scheduleNextMonth');}
 function gateEdit(){if(closed||!ready||S.actor?.role!=='admin')throw Object.assign(Error('管理者権限と最新の日程を確認してください'),{code:'forbidden',status:403});}
 async function call(path,body){
  if(closed)throw Error('画面を閉じました');
  if(path==='/api/schedule/change'||path==='/api/schedule/delete-preview')gateEdit();
  try{return await D1_TRANSPORT.call(path,body);}
  catch(e){if(!closed&&(path==='/api/schedule/list'||e?.code==='D1_OPERATION_UNKNOWN'||[401,403,409].includes(e?.status)))invalidate();throw e;}
 }
 async function guard(action,label){
  if(closed||loading||!ready||window.SMStageUX.isBusy())return;
  try{await window.SMStageUX.run(label,action);}
  catch(e){if(!closed){if(D1_TRANSPORT.pending()||[401,403,409].includes(e?.status)){invalidate();close('scheduleEditDialog');close('scheduleActionDialog');}await window.SMStageUX.showError(e);}}
 }
 // Share only the public LIFF entry. The recipient authenticates as themselves.
 function attendanceShareMessage(liffId){
  if(!/^\d{5,20}-[A-Za-z0-9]{6,40}$/.test(liffId||''))throw Error('invalid LIFF');
  const uri='https://liff.line.me/'+liffId+'?entry=attendance';
  const label='参加予定を回答する';
  return {type:'flex',altText:'全力☆スマッシュ 参加連絡・予定修正',contents:{type:'bubble',size:'mega',
   header:{type:'box',layout:'vertical',backgroundColor:'#102B49',paddingAll:'16px',contents:[{type:'text',text:'ZENRYOKU SMASH',size:'xs',weight:'bold',color:'#BCE7FF'},{type:'text',text:'🏸 全力☆スマッシュ',size:'xl',weight:'bold',color:'#FFFFFF',wrap:true}]},
   body:{type:'box',layout:'vertical',spacing:'md',contents:[{type:'text',text:'参加連絡・予定修正',size:'lg',weight:'bold',color:'#20374B',wrap:true},{type:'text',text:'練習への参加予定をご回答ください。',size:'sm',color:'#526475',wrap:true}]},
   footer:{type:'box',layout:'vertical',spacing:'sm',contents:[{type:'button',style:'primary',color:'#087AB8',action:{type:'uri',label,uri}},{type:'text',text:'公式アカウントの友だち追加は不要です',size:'xs',color:'#667583',wrap:true,align:'center'}]}}};
 }
 async function shareAttendance(){
  const button=$('scheduleLineShare');
  if(button.disabled||closed||loading||!ready||sharing||S.actor?.role!=='admin'||window.SMStageUX.isBusy())return;
  sharing=true;button.disabled=true;
  let pickerOpened=false;
  try{
   const sdk=window.liff,id=document.body.dataset.liffId,message=attendanceShareMessage(id);
   if(!sdk||typeof sdk.init!=='function')throw Error('sdk unavailable');
   let timer;try{await Promise.race([sdk.init({liffId:id}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('sdk timeout')),15000);})]);}finally{clearTimeout(timer);}
   if(closed||loading||!ready||S.actor?.role!=='admin')return;
   if(!sdk.isInClient?.()||!sdk.isLoggedIn?.()||!sdk.isApiAvailable?.('shareTargetPicker')){
    status('warning','LINE共有を利用できません。LINEから開き直すか、共有機能の設定を確認してください。');return;
   }
   pickerOpened=true;
   const result=await sdk.shareTargetPicker([message],{isMultiple:true});
   if(!closed){if(result?.status==='success')status('success','LINEで共有しました。');else status('neutral','共有の送信結果は確認されていません。');}
  }catch{if(!closed)status('warning',pickerOpened?'共有結果を確認できません。LINEのトークを確認してください。':'LINE共有を開始できません。LINEから開き直してください。');}
  finally{sharing=false;if(!closed)button.disabled=loading||!ready;}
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
   ready=true;$('scheduleLineShare').disabled=sharing;status('neutral','');
  }catch(e){if(!closed){invalidate();status('error',window.SMD1Errors.details(e).message);}}
  finally{loading=false;if(!closed){$('scheduleReload').disabled=false;$('scheduleContent').inert=false;}}
 }
 $('scheduleAdd').addEventListener('click',()=>{if(ready&&!loading)openScheduleEditor_();});
 $('scheduleReload').addEventListener('click',load);
 $('scheduleLineShare').addEventListener('click',shareAttendance);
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
  closed=true;ready=false;$('scheduleContent').hidden=true;$('schedulePageStatus').hidden=true;$('stageInlineError').hidden=true;$('schedulePageClose').disabled=true;$('scheduleClosed').hidden=false;
  try{if(window.liff?.isInClient?.()){window.liff.closeWindow();return;}}catch{}
  try{window.close();}catch{}
 });
 setNativeMonth_('scheduleMonth',today().slice(0,7));load();
})();
