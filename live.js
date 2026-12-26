/**
 * Connected smoke-test UI based on v0.7. No demo fallback: do not confuse
 * fake data with live club finances. LINE ID token is kept only in memory.
 * Business permission and concurrency decisions are always server-side.
 */
'use strict';
const M=window.SmashModel,$=id=>document.getElementById(id),yen=n=>Number(n).toLocaleString('ja-JP')+'円';
const CONFIG=window.SMASH_CONFIG||{};
const D1_TRANSPORT=window.SMD1Transport||null;
const D1_STANDARD_PATH=['/d1-app/live.html','/d1-app/liff/live.html'].includes(location.pathname);
const S={token:'',actor:null,overview:null,practiceId:'',homeReadFailed:false,loading:false,reloadPromise:null,pending:new Set(),ledger:null,ledgerRow:null,mode:'add',modalTarget:null,timer:null,updateEpoch:0,paymentActive:0,paymentQueue:[],paymentNeedsRefresh:false,confirmedPracticeKey:'',selectableDayKey:'',receiptPartialWarning:''};
const VISITOR_MODE=(()=>{
 const q=new URLSearchParams(location.search||'');
 let state=q.get('liff.state')||'';
 if(state.includes('?'))state=state.slice(state.indexOf('?')+1);
 return q.get('visitor')==='1'||new URLSearchParams(state).get('visitor')==='1';
})();
// Diagnostics are opt-in and only for read endpoints with server-side
// profile allowlists. No role, identity or financial value is cached.
const READ_PROFILE_ENDPOINTS=new Set(['/api/participant/list','/api/cash/get',
 '/api/visitor/admin-list','/api/visitor/mine','/api/visitor/practices',
 '/api/ledger','/api/schedule/list']);
const PERF_MODE=(()=>{
 const q=new URLSearchParams(location.search||'');let state=q.get('liff.state')||'';
 if(state.includes('?'))state=state.slice(state.indexOf('?')+1);
 return q.get('perf')==='1'||new URLSearchParams(state).get('perf')==='1';
})();
const today=()=>{const a=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return `${a.year}-${a.month}-${a.day}`;};
const uuid=()=>crypto.randomUUID();
const safeText=s=>String(s??'');
function toast(message,success=false){
 const e=$('toast');if(!e)return;
 let label=message;
 if(PERF_MODE&&/更新しました|保存しました/.test(message)&&S.lastPerf){
   const phase=name=>Number(new RegExp(name+';dur=([0-9]+)').exec(S.lastPerf.serverTiming)?.[1]||0);
   const seconds=ms=>(ms/1000).toFixed(1)+'秒';
   const post=phase('gas_post'),content=phase('gas_content');
    label+='（通信 '+seconds(S.lastPerf.totalMs)+' / LINE '+seconds(phase('line'))+
      ' / GAS '+seconds(phase('gas'))+
      (post||content?' / GAS POST '+seconds(post)+' / 応答GET '+seconds(content):'')+'）';
 }
 e.classList.toggle('stage-system-message--success',success);
 e.textContent=label;e.classList.add('show');
 clearTimeout(S.timer);S.timer=setTimeout(()=>e.classList.remove('show'),PERF_MODE?4200:2500);
}
function renderGasProfile_(timings){
 if(!PERF_MODE||!timings||typeof timings!=='object')return;
 const panel=$('perfBreakdown'),out=$('perfBreakdownText');if(!panel||!out)return;
 const ms=key=>Number.isSafeInteger(timings[key])&&timings[key]>=0?timings[key]+'ms':'—';
 const phases=[
  ['スプレッドシート取得','spreadsheetOpenMs'],['会員確認','memberAuthMs'],
  ['ロック待ち','lockWaitMs'],['操作履歴照合','auditReadMs'],
  ['日程読込','practiceReadMs'],['収支表読込','ledgerReadMs'],
  ['参加者読込','attendeeReadMs'],['集金記録読込','paymentReadMs'],
  ['整合性・計算','validationMs'],['集金記録保存','paymentWriteMs'],
  ['収支表保存','ledgerWriteMs'],['操作履歴保存','auditWriteMs'],
  ['GAS処理計','handlerMs']
 ];
 out.textContent=phases.map(([name,key])=>name+'：'+ms(key)).join('\n');
 panel.hidden=false;panel.open=true;
}
function dialog(id){const e=$(id);if(e&&!e.open)e.showModal();}
function close(id){if($(id)?.open)$(id).close();}
function gateEdit(){if(!S.actor||!['duty','admin'].includes(S.actor.role))throw new Error('当番チームの権限がありません');}
// Opt-in diagnostics (?perf=1). Durations and fixed API paths only:
 // never store LINE IDs, names, tokens, request bodies or response data.
 function profileApiRequest_(path,elapsed,timing,outcome,internalProfile){
  if(!PERF_MODE)return;
  const phases={line:'LINE',gas:'GAS',gas_post:'GAS POST',gas_content:'GAS応答'};
  const segments=String(timing||'').split(',').map(x=>x.trim());
  const metrics=[];
  for(const segment of segments){
   const match=/^(line|gas|gas_post|gas_content);dur=(\d+(?:\.\d+)?)$/.exec(segment);
   if(match)metrics.push(phases[match[1]]+' '+Math.round(Number(match[2]))+'ms');
  }
  S.apiPerfHistory=S.apiPerfHistory||[];
  const gas=internalProfile||(path==='/api/overview'&&S.lastOverviewProfile);
  const handler=gas&&(Number.isSafeInteger(gas.readHandlerMs)?gas.readHandlerMs:gas.overviewHandlerMs);
  const gasText=gas&&Number.isSafeInteger(handler)?
   '／GAS内訳 開始'+gas.spreadsheetOpenMs+'ms・会員'+gas.memberAuthMs+
   'ms・ロック待ち'+gas.lockWaitMs+'ms・処理'+handler+
   'ms・合計'+gas.gasTotalMs+'ms':'';
  S.apiPerfHistory.push((outcome==='ok'?'✓':'!')+' '+path+' '+Math.round(elapsed)+'ms'+
   (metrics.length?'（'+metrics.join(' / ')+'）':'')+gasText+
   (outcome!=='ok'?' ['+outcome+']':''));
  if(S.apiPerfHistory.length>16)S.apiPerfHistory.shift();
  const panel=$('perfBreakdown'),out=$('stageApiPerfText');
  if(panel&&out){panel.hidden=false;out.textContent=S.apiPerfHistory.slice().reverse().join('\n');}
 }
 
const REQUEST_TIMEOUT_MS=15000;
const MUTATING_ENDPOINTS=new Set(['/api/payment','/api/category','/api/adjustment','/api/expense','/api/ledger/change','/api/schedule/change','/api/visitor/register','/api/visitor/request','/api/visitor/decide','/api/visitor/modify','/api/participant/change','/api/attendance/submit','/api/stage/self-role','/api/receipt/upload','/api/reimbursement/change','/api/cash/save','/api/member/apply','/api/member/manage/decide','/api/member/manage/role','/api/member/manage/edit','/api/member/manage/withdraw','/api/match/share','/api/match/share/revoke']);
function requestTimeoutError_(isWrite){
 const e=new Error(isWrite?'通信がタイムアウトしました（15秒）。保存結果を更新で確認してください。':'通信がタイムアウトしました（15秒）。再度お試しください。');
 e.code=isWrite?'OPERATION_UNCONFIRMED':'REQUEST_TIMEOUT';return e;
}
async function call(path,payload={}){
 if(D1_STANDARD_PATH){if(!D1_TRANSPORT)throw new Error('D1接続機能を読み込めません。');return D1_TRANSPORT.call(path,payload);}
 if(!S.token||!CONFIG.apiBaseUrl)throw new Error('LINE認証またはAPI設定がありません');
 const url=CONFIG.apiBaseUrl.replace(/\/$/,'')+path,isWrite=MUTATING_ENDPOINTS.has(path);
 if(isWrite)S.updateEpoch++;
 const startedAt=performance.now();
 if(PERF_MODE&&path==='/api/overview')S.lastOverviewProfile=null;
 let diagnosticTiming='',diagnosticOutcome='ok',diagnosticGasProfile=null;
 // Reads can abort. Writes must never abort/retry: GAS may commit.
 const controller=!isWrite&&typeof AbortController!=='undefined'?new AbortController():null;
 let timer,expired=false;
 const timeout=new Promise((_,reject)=>{
  timer=setTimeout(()=>{expired=true;if(controller)controller.abort();reject(requestTimeoutError_(isWrite));},REQUEST_TIMEOUT_MS);
 });
 const work=(async()=>{
  const response=await fetch(url,{method:'POST',
   headers:{'Content-Type':'application/json','Authorization':'Bearer '+S.token},
   body:JSON.stringify(PERF_MODE&&(path==='/api/overview'||READ_PROFILE_ENDPOINTS.has(path))?
    {...payload,profileTimings:true}:payload),cache:'no-store',
   ...(controller?{signal:controller.signal}:{})});
  if(PERF_MODE){
   diagnosticTiming=response.headers.get('Server-Timing')||'';
   S.lastPerf={path,totalMs:Math.round(performance.now()-startedAt),serverTiming:response.headers.get('Server-Timing')||''};
   console.info('[STAGE PERF]',S.lastPerf.path,S.lastPerf.totalMs+'ms',S.lastPerf.serverTiming);
  }
  let value;try{value=await response.json();}catch{throw new Error('サーバーの応答を確認できませんでした。');}
  if(PERF_MODE){
   diagnosticGasProfile=value?.data?.profileTimings||null;
   if(path==='/api/overview')S.lastOverviewProfile=diagnosticGasProfile;
  }
  if(!response.ok||!value.ok){const err=new Error(value.error||'処理に失敗しました。');err.status=response.status;err.code=String(value.code||'');throw err;}
  return value.data;
 })();
 try{return await Promise.race([work,timeout]);}
 catch(e){
  diagnosticOutcome=expired||e?.name==='AbortError'?'timeout':'error';
  if(expired||e?.name==='AbortError')throw requestTimeoutError_(isWrite);
  throw e;
 }
 finally{
  clearTimeout(timer);
  if(PERF_MODE)profileApiRequest_(path,performance.now()-startedAt,diagnosticTiming,diagnosticOutcome,diagnosticGasProfile);
 }
}
// Collection checkboxes are independent. Only up to two requests leave this page
// concurrently. Apps Script's lock remains the source of truth for the ledger.
const MAX_PAYMENT_IN_FLIGHT=2;
function syncPaymentControls(){
 const pending=S.pending.size>0,ledger=S.overview?.ledger,access=S.overview?.collectionAccess;
 const locked=!ledger||ledger.status==='confirmed'||access?.canCollect===false;
 const savingAmount=S.pending.has('amount');
 for(const id of ['date','refresh','reimbursementBtn','manageBtn','receiptBtn']){
   const el=$(id);if(el)el.disabled=pending||(S.homeReadFailed&&id!=='refresh')||(id==='date'&&!Array.from(el.options||[]).some(o=>!!o.value))||(S.actor?.collectionAvailable===true&&(id==='receiptBtn'||id==='reimbursementBtn'&&!S.actor.ledgerAvailable));
 }
 if($('confirm'))$('confirm').disabled=pending||locked||
    S.overview?.practice?.date>today()||ledger?.canConfirm!==true;
 for(const id of ['adjustment','expense']){
   const el=$(id);if(el)el.disabled=pending||locked||S.paymentNeedsRefresh;
 }
 // A failed payment requires a manual reconciliation. Disable every unchecked
 // row as well as the in-flight rows until the latest overview is fetched.
 const list=$('list');
 if(list&&typeof list.querySelectorAll==='function'){
   for(const checkbox of list.querySelectorAll('.participant-card input[type="checkbox"]')){
     const id=checkbox.closest('.participant-card')?.dataset?.id;
     checkbox.disabled=locked||savingAmount||S.paymentNeedsRefresh||S.pending.has(id);
   }
 }
}
function drainPaymentQueue_(){
 if(S.paymentNeedsRefresh){
   while(S.paymentQueue.length){
     const item=S.paymentQueue.shift(),error=new Error('未送信の集金変更は中断しました。更新で状態を確認してください。');
     error.notSent=true;item.reject(error);
   }
   return;
 }
 while(S.paymentActive<(S.actor?.collectionAvailable===true?1:MAX_PAYMENT_IN_FLIGHT)&&S.paymentQueue.length){
   const job=S.paymentQueue.shift();
   S.paymentActive++;
   Promise.resolve().then(()=>{job.onStart();return job.action();})
     .then(job.resolve,error=>{
       // Set the fault BEFORE freeing the slot; otherwise a queued third write
       // could start between an HTTP error and the caller's catch handler.
       S.paymentNeedsRefresh=true;
       drainPaymentQueue_(); // cancel unsent requests before another slot is freed
       job.reject(error);
     }).finally(()=>{S.paymentActive--;drainPaymentQueue_();});
 }
}
function paymentCall_(action,onStart){
 return new Promise((resolve,reject)=>{
   S.paymentQueue.push({action,onStart,resolve,reject});
   drainPaymentQueue_();
 });
}
async function showPaymentError_(error){
 if(error?.notSent)return;
 await window.SMStageUX.showError(error);
}
async function guard(action,label='処理中です…'){
 if(S.pending.size){toast('集金処理中です。完了後に操作してください。');return;}
 let error=null,result;
 try{result=await window.SMStageUX.run(label,action);}
 catch(e){error=e;}
 // The ledger may have been saved even when the subsequent receipt upload fails.
 // A persistent dialog appears only AFTER the busy overlay is closed.
 const warning=S.receiptPartialWarning;S.receiptPartialWarning='';
 if(warning){
  await window.SMStageUX.showError(new Error(warning+
    (error?' 更新も失敗しました。収支表で登録状態を確認してください。':'')));
  if(error?.status===409)await reload(false).catch(()=>{});
  return;
 }
 if(error){
  if(D1_STANDARD_PATH&&D1_TRANSPORT?.pending()){ $('scheduleAdd').disabled=true;renderScheduleMaster_(); }
  await window.SMStageUX.showError(error);
  if(!D1_STANDARD_PATH&&error.status===409)await reload(false).catch(()=>{});
 }
 return result;
}
// v0.16.76: allow read-only management screens to open immediately.
// Never hide/disable their Close buttons; stale results from closed screens
// cannot overwrite a newly opened screen. Mutations still use guard().
const screenReadEpoch_=new Map(),screenReadActive_=new Map();
let screenReadsInFlight_=0,homePollPauseUntil_=0;
const screenReadRefreshIds_={
 scheduleDialog:'scheduleReload',visitorDialog:'visitorMineRefresh',
 visitorAdminDialog:'visitorAdminRefresh',attendanceDialog:'attendanceReload',
 participantDialog:'participantReload'
};
// Update the existing blue loading message in-place, without another banner.
function updateReadScreenStatus_(id,label,isCurrent=()=>true){
 if(!isCurrent())return;
 const screen=$(id);
 if(!screen?.open)return;
 const status=screenReadStatus_(id);
 if(status.classList.contains('stage-inline-read-loading'))status.textContent=label;
}
function screenReadStatus_(id){
 const screen=$(id);
 let status=screen.querySelector('.stage-inline-read-status');
 if(!status){
  status=document.createElement('p');
  status.className='stage-inline-read-status stage-system-message stage-system-message--info';
  status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const toolbar=screen.querySelector('.stage-dialog-toolbar')||screen.querySelector('.participant-heading');
  if(toolbar)toolbar.insertAdjacentElement('afterend',status);
  else screen.querySelector('h2')?.insertAdjacentElement('afterend',status);
 }
 return status;
}
function readScreen_(id,label,loader,onComplete,force=false){
 const screen=$(id),prev=screenReadActive_.get(id);
 if(prev&&screen.open&&!force)return prev.promise; // intentional refresh supersedes stale read
 const version=(screenReadEpoch_.get(id)||0)+1;
 screenReadEpoch_.set(id,version);
 if(!screen.dataset.readCloseBound){
  screen.dataset.readCloseBound='1';
  screen.addEventListener('close',()=>{
   screenReadEpoch_.set(id,(screenReadEpoch_.get(id)||0)+1);
   screenReadActive_.delete(id);
   homePollPauseUntil_=performance.now()+15000;
  });
 }
 if(!screen.open)screen.showModal();
 const refreshId=screenReadRefreshIds_[id],refreshButton=refreshId?$(refreshId):null;
 if(refreshButton)refreshButton.disabled=true;
 const state=screenReadStatus_(id);
 state.hidden=false;
 state.classList.remove('stage-system-message--warning');
 state.classList.remove('stage-system-message--error');
 state.classList.add('stage-system-message--info');
 state.classList.add('stage-inline-read-loading');
 state.textContent=label;
 const current=()=>screen.open&&screenReadEpoch_.get(id)===version;
 screenReadsInFlight_++;
 const promise=Promise.resolve().then(()=>loader(current))
  .then(()=>{
   if(!current())return;
   state.classList.remove('stage-inline-read-loading');
   state.textContent='';state.hidden=true;
   if(onComplete)onComplete();
  }).catch(error=>{
   if(!current())return; // closed while reading; no modal/no stale UI write
   state.hidden=false;state.classList.remove('stage-inline-read-loading');
   state.classList.remove('stage-system-message--info');
   state.classList.add('stage-system-message--error');
   state.textContent=window.SMStageUX?.errorDetails?.(error)?.message||'読み込みに失敗しました。再度お試しください。';
   void window.SMStageUX?.showError?.(error);
  }).finally(()=>{
   screenReadsInFlight_=Math.max(0,screenReadsInFlight_-1);
   if(current()&&refreshButton)refreshButton.disabled=false;
   if(screenReadActive_.get(id)?.version===version)
    screenReadActive_.delete(id);
  });
 screenReadActive_.set(id,{version,promise});
 return promise;
}
window.SMStageRead={open:readScreen_};
// This route is also available to a not-yet-approved LINE tester. Do not
// require /api/session before member.status/member.apply: that would block
// the people the registration form is intended for.
const REGISTRATION_MODE=(()=>{
 const search=typeof location==='undefined'?'':location.search||'';
 const q=new URLSearchParams(search);
 let state=q.get('liff.state')||'';
 if(state.includes('?'))state=state.slice(state.indexOf('?')+1);
 return q.get('register')==='1'||new URLSearchParams(state).get('register')==='1';
})();
let registrationPending=false;
async function refreshRegistration_(){
 if(registrationPending)return;
 registrationPending=true;
 const status=$('stageRegistrationStatus'),form=$('stageRegistrationForm'),refresh=$('stageRegistrationRefresh');
 refresh.disabled=true;form.hidden=true;status.className='stage-system-message stage-system-message--info stage-inline-read-loading';status.textContent='利用申請状況を確認しています…';
 try{
  const data=await call('/api/member/status');
  const state=String(data?.status||'not_requested');
  if(state==='not_requested'||state==='rejected'){
   status.className='stage-system-message stage-system-message--'+(state==='rejected'?'warning':'success');
   status.textContent=state==='rejected'?'前回の申請は却下されました。再申請できます。':'利用申請はまだありません。';
   form.hidden=false;
  }else{
   status.className='stage-system-message stage-system-message--'+(state==='approved'?'success':'warning');
   status.textContent=({
    pending:'利用申請は承認待ちです。',
    approved:'利用登録済みです。',
    inactive:'利用停止中です。管理者に確認してください。',
    withdrawal_processing:'退会処理中です。'
   })[state]||'申請状況を確認してください。';
  }
 }catch(e){
  status.className='stage-system-message stage-system-message--error';status.textContent='申請状況を取得できませんでした。更新してください。';
  await window.SMStageUX?.showError?.(e);
 }finally{registrationPending=false;refresh.disabled=false;}
}
async function openRegistration_(){
 if($('manageDialog')?.open)close('manageDialog');
 dialog('stageRegistrationDialog');
 await refreshRegistration_();
}
function setupRegistration_(){
 $('stageRegistrationOpen').addEventListener('click',()=>{location.href='registration.html';});
 $('stageRegistrationRefresh').addEventListener('click',refreshRegistration_);
 $('stageRegistrationClose').addEventListener('click',()=>close('stageRegistrationDialog'));
 $('stageRegistrationForm').addEventListener('submit',async e=>{
  e.preventDefault();if(registrationPending)return;
  const displayName=$('stageRegistrationName').value.normalize('NFKC').replace(/[\\s\\u00a0\\u3000]+/g,'');
  const nameKana=$('stageRegistrationKana').value.normalize('NFKC').replace(/[\\s\\u00a0\\u3000]+/g,'');
  if(!displayName||displayName.length>30||!/^[ァ-ヶー・]{1,60}$/.test(nameKana)){
   await window.SMStageUX.showError(new Error('氏名と全角カタカナの氏名カナを確認してください。'));return;
  }
  if(!confirm('利用申請を送信しますか？'))return;
  registrationPending=true;$('stageRegistrationSubmit').disabled=true;
  try{
   const result=await call('/api/member/apply',{displayName,nameKana});
   $('stageRegistrationStatus').className='stage-system-message stage-system-message--success';
   $('stageRegistrationStatus').textContent=result?.status==='approved'?'利用登録済みです。':'利用申請を受け付けました。管理者の承認をお待ちください。';
   $('stageRegistrationForm').hidden=true;
  }catch(error){
   $('stageRegistrationStatus').className='stage-system-message stage-system-message--error';
   $('stageRegistrationStatus').textContent='申請結果を確認できませんでした。更新して状況を確認してください。';
   await window.SMStageUX.showError(error);
  }finally{registrationPending=false;$('stageRegistrationSubmit').disabled=false;}
 });
}
async function boot(){
 if(D1_STANDARD_PATH)return bootD1Standard_();
 for(const id of ['confirm','reimbursementBtn','manageBtn','refresh','adjustment','expense','newLedgerRow'])$(id).disabled=true;
 try{
  if(!CONFIG.liveLiffId||CONFIG.liveLiffId.includes('REPLACE_')||!CONFIG.apiBaseUrl||CONFIG.apiBaseUrl.includes('REPLACE_'))throw new Error('runtime-config.js の設定が必要です');
  if(!window.liff)throw new Error('LINE SDKを読み込めませんでした');
  const startupStart=performance.now(),authStart=performance.now();
  $('stageBusyLabel').textContent='LINE認証を確認しています…';
  let liffTimer;
  try{
   await Promise.race([
    liff.init({liffId:CONFIG.liveLiffId,withLoginOnExternalBrowser:true}),
    new Promise((_,reject)=>{liffTimer=setTimeout(()=>reject(
     Object.assign(new Error('LINE認証がタイムアウトしました（15秒）。開き直してください。'),{code:'REQUEST_TIMEOUT'})
    ),REQUEST_TIMEOUT_MS);})
   ]);
  }finally{if(liffTimer!==undefined)clearTimeout(liffTimer);}
  const authMs=Math.round(performance.now()-authStart);
  if(!liff.isLoggedIn()){liff.login({redirectUri:location.href});return;}
  S.token=liff.getIDToken();if(!S.token)throw new Error('LINE IDトークンを取得できません');
  $('stageBusyLabel').textContent='利用者の権限を確認しています…';
  const sessionStart=performance.now();
  if(typeof setupRegistration_==='function')setupRegistration_();
  if(typeof REGISTRATION_MODE!=='undefined'&&REGISTRATION_MODE){
   // The tester has no member record yet. Keep the management controls inert.
   document.body.classList.add('stage-member-locked');
   for(const el of document.querySelectorAll('main button,main select,main input'))el.disabled=true;
   await openRegistration_();
   return;
  }
  S.actor=await call('/api/session');
  // Staging self-role changes are tied to authenticated LINE identity.
  if(!VISITOR_MODE)window.SMRolePreview?.setup({role:S.actor.role,api:call});
  const sessionMs=Math.round(performance.now()-sessionStart);
  if($('manageAdminSection'))$('manageAdminSection').hidden=S.actor.role!=='admin';
  if($('manageParking'))$('manageParking').hidden=$('manageParking').disabled=!D1_STANDARD_PATH||S.actor.role!=='admin';
  if($('manageSchedules')){
   $('manageSchedules').hidden=S.actor.role!=='admin';
   $('manageSchedules').disabled=S.actor.role!=='admin';
  }
  window.SMVisitor?.setup({api:call,actor:S.actor,
   onDecision:async()=>{if(S.actor?.role!=='member'&&S.overview)await reload(true);}});
  // The LINE attendance/visitor entry remains available at ?visitor=1.
  // The management home, in contrast, never grants member operations.
  if(VISITOR_MODE){
   document.body.classList.add('visitor-member');
   $('visitorMemberHome').hidden=false;
   const list=await call('/api/visitor/practices');
   VIS.practices=validateVisitorPractices_(list);
   await window.SMVisitor.loadMine();
   toast('接続しました');
   return;
  }
  if(S.actor.role==='member'){
   // Management-only guard. Keep visible controls inert, except the
   // verification-only self-role recovery button in the header.
   document.body.classList.add('stage-member-locked');
   const notice=document.createElement('p');
   notice.className='stage-system-message stage-system-message--warning';
   notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');
   notice.textContent='メンバー権限では運用管理を利用できません。';
   $('list').replaceChildren(notice);
   for(const control of document.querySelectorAll('main button,main select,main input,main textarea')){
    if(control.id!=='stageRolePreviewOpen')control.disabled=true;
   }
   window.SMLiveAccess?.setup({api:call,actor:S.actor});
   return;
  }
  gateEdit();
  window.SMLiveAccess?.setup({api:call,actor:S.actor});
  // All management actions disabled at startup are restored only after
  // verified duty/admin login. Keep the ledger Add button in this same list.
  for(const id of ['reimbursementBtn','manageBtn','adjustment','expense','newLedgerRow'])$(id).disabled=false;
  $('stageBusyLabel').textContent='集金データを取得しています…';
  const overviewStart=performance.now();
  await reload(true);
  $('refresh').disabled=false;
  const overviewMs=Math.round(performance.now()-overviewStart);
  if(PERF_MODE){
   const totalMs=Math.round(performance.now()-startupStart);
   console.info('[STAGE STARTUP]',{authMs,sessionMs,overviewMs,totalMs});
   toast('接続しました（LINE '+(authMs/1000).toFixed(1)+'秒 / 会員確認 '+
    (sessionMs/1000).toFixed(1)+'秒 / 集金読込 '+
    (overviewMs/1000).toFixed(1)+'秒 / 合計 '+
    (totalMs/1000).toFixed(1)+'秒）');
  }
  setInterval(()=>{if(!document.hidden&&!document.querySelector('dialog[open]')&&screenReadsInFlight_===0&&performance.now()>=homePollPauseUntil_&&!S.paymentNeedsRefresh&&!S.homeReadFailed&&S.pending.size===0&&!S.loading&&!window.SMStageUX.isBusy())reload(false).catch(()=>{});},8000);
  if(!PERF_MODE)toast('接続しました');
 }catch(e){
  if(S.actor&&['duty','admin'].includes(S.actor.role)&&S.homeReadFailed){
   // The first overview request failed. Keep manual refresh available rather
   // than trapping the user in a disabled shell or a blocking error modal.
   $('refresh').disabled=false;
   throw e;
  }
  if(S.homeReadFailed&&typeof showHomeReadError_==='function')showHomeReadError_(e);
  throw e;
 }
}
// Reuse the standard UI without pretending unconnected finance is zero.
async function bootD1Standard_(){
 for(const e of document.querySelectorAll('main button,main input,main select,#manageDialog button'))e.disabled=true;
 for(const [id,value] of Object.entries({place:'場所：--',hours:'時間区分：--',count:'参加者：--',completedCount:'集金完了：--',income:'集金額：--',adjustmentDisplay:'当日補正：--',expenseDisplay:'支出：--',balance:'残金：--',adjustment:'',expense:''})){
  const e=$(id);if(!e)continue;if(e.tagName==='INPUT')e.value=value;else e.textContent=value;
 }
 const notice=document.createElement('p');notice.className='stage-system-message stage-system-message--neutral';notice.textContent='D1移行中：利用可能な機能のみ操作できます。集金・会計などは未接続です。';$('stageHomeMessageRegion').append(notice);
 S.actor=await call('/api/session');
 if(S.actor.collectionAvailable)notice.textContent=S.actor.ledgerAvailable?'D1移行中：集金・現金確認・全体収支・立替精算が利用できます。領収書・試合進行等は未接続です。':'D1移行中：集金・現金確認が利用できます。収支確定・全体収支・立替精算・領収書等は未接続です。';
 const admin=S.actor.role==='admin',participation=S.actor.participationAvailable===true,manager=['admin','duty'].includes(S.actor.role);
 if(!participation&&!admin)throw Error('利用権限を確認できません');
 if(participation)window.SMVisitor?.setup({api:call,actor:S.actor,onDecision:async()=>{if(S.actor.collectionAvailable&&S.overview)await reload(true);}});
 if(!manager){document.body.classList.add('visitor-member');$('visitorMemberHome').hidden=false;$('memberAttendanceStart').disabled=false;$('visitorMemberStart').disabled=false;if(S.actor.matchAvailable&&$('memberMatchStart')){$('memberMatchStart').disabled=false;$('memberMatchStart').onclick=()=>{location.href='/d1-app/liff/match.html';};}return;}
 $('manageBtn').disabled=false;$('closeManage').disabled=false;
 for(const id of ['manageAdminSection','manageSchedules','visitorAdminMenu','manageAccess'])$(id).hidden=!admin;
 if(admin){$('manageSchedules').disabled=false;window.SMLiveAccess?.setup({api:call,actor:S.actor});$('manageAccess').disabled=false;}
 if(participation){for(const id of ['managePeople','visitorRegisterMenu','manageAttendance'])$(id).disabled=false;if(admin)$('visitorAdminMenu').disabled=false;}
 if(S.actor.matchAvailable){$('matchManage').disabled=false;notice.textContent='D1移行中：集金・会計・対戦表が利用できます。領収書・閲覧QR等は未接続です。';}
 if(S.actor.ledgerAvailable){$('openLedger').disabled=false;$('reimbursementBtn').disabled=false;}
 if(S.actor.collectionAvailable){await reload(true);$('refresh').disabled=false;S.timer=setInterval(()=>{if(!document.hidden&&!document.querySelector('dialog[open]')&&screenReadsInFlight_===0&&performance.now()>=homePollPauseUntil_&&!S.paymentNeedsRefresh&&!S.homeReadFailed&&S.pending.size===0&&!S.loading&&!window.SMStageUX.isBusy())reload(false).catch(()=>{});},8000);}
}
function showHomeReadError_(e){
 const list=$('list');if(!list)return;
 // All red/yellow/blue/green system banners share the top-of-screen
 // region. Do not put a second error box among participant cards.
 const error=$('stageInlineError');
 if(error){
  error.textContent=e?.code==='REQUEST_TIMEOUT'?
   '通信がタイムアウトしました（15秒）。更新してください。':
   '集金データを読み込めませんでした。更新してください。';
  error.hidden=false;
 }
 list.replaceChildren();
 for(const id of ['reimbursementBtn','receiptBtn','manageBtn','confirm','adjustment','expense','cashCounter','date']){
  const control=$(id);if(control)control.disabled=true;
 }
 if($('refresh')&&S.pending.size===0)$('refresh').disabled=false;
}
async function reload(refreshDates){
 if(S.pending.size)return;
 if(S.loading){
   // A manual refresh is never dropped just because the 8-second silent
   // automatic poll already owns the request slot. Wait for that read and
   // then force a fresh date/roster fetch, leaving the busy dialog visible.
   if(!refreshDates)return;
   const inFlight=S.reloadPromise;
   if(inFlight){try{await inFlight;}catch(_){/* manual retry fetches latest */}}
   if(S.pending.size)return;
   return reload(true);
 }
 S.loading=true;
 const task=(async()=>{
   const epoch=S.updateEpoch,selected=S.practiceId;
   let d,notFound=false;
   try{d=await call('/api/overview',{practiceId:S.practiceId,selectEligible:true});}
   catch(e){
     // A second device may have deleted the previously selected schedule.
     if(e.status!==404||!selected)throw e;
     d=await call('/api/overview',{selectEligible:true});notFound=true;
   }
   if(epoch!==S.updateEpoch||S.pending.size||(!notFound&&selected!==S.practiceId))return;
   // All unconfirmed (including formerly confirmed/unlocked and past)
   // practice dates are selectable. Initial choice still uses the
   // earliest available practice dated today or later.
   const confirmedIds=new Set(d.confirmedPracticeIds||[]);
   const confirmedKey=[...confirmedIds].sort().join('|');
   const statusChanged=confirmedKey!==S.confirmedPracticeKey;
   const selectableDayKey=today();
   const dayChanged=selectableDayKey!==S.selectableDayKey;
   const eligible=(d.practices||[])
    .filter(p=>p?.practiceId&&(!confirmedIds.has(p.practiceId)||p.date===selectableDayKey))
    .sort((a,b)=>a.date.localeCompare(b.date)||
     String(a.startTime||'').localeCompare(String(b.startTime||''))||
     String(a.practiceId).localeCompare(String(b.practiceId)));
   const upcoming=eligible.filter(p=>p.date>=selectableDayKey);
   const target=eligible.some(p=>p.practiceId===selected)?selected:
    (upcoming[0]?.practiceId||'');
   // Legacy overview defaults to the latest date, which can be past.
   if(target&&d.practice?.practiceId!==target){
    d=await call('/api/overview',{practiceId:target});
    if(epoch!==S.updateEpoch||S.pending.size||selected!==S.practiceId)return;
   }
   if(refreshDates||statusChanged||dayChanged||!S.practiceId||notFound||target!==selected){
    const options=eligible.map(p=>new Option(window.SMDate.practiceLabel(p),p.practiceId));
    if(!options.length)options.unshift(new Option('未確定の練習日がありません',''));
    else if(!upcoming.length)options.unshift(new Option('日程を選択してください',''));
    $('date').replaceChildren(...options);
   }
   if(!target)d={...d,practice:null,participants:[],ledger:null,
    collectionAccess:{canCollect:false,reason:'本日以降の未確定練習日がありません'}};
   S.practiceId=target;$('date').value=target;S.overview=d;
   S.confirmedPracticeKey=confirmedKey;
   S.selectableDayKey=selectableDayKey;
   S.paymentNeedsRefresh=false;S.homeReadFailed=false;
   window.SMStageUX?.clearInlineError?.();
   renderHome();syncPaymentControls();
 })();
 S.reloadPromise=task;
 try{return await task;}
 catch(e){
  S.homeReadFailed=true;
  if(typeof showHomeReadError_==='function')showHomeReadError_(e);
  syncPaymentControls();
  if($('refresh')&&S.pending.size===0)$('refresh').disabled=false;
  if(window.SMStageUX?.isBusy?.()===false)void window.SMStageUX.showError(e);
  throw e;
 }
 finally{
   if(S.reloadPromise===task)S.reloadPromise=null;
   S.loading=false;
 }
}
function renderHome(){const v=S.overview;if(!v)return;const {practice,ledger,participants}=v;
 const receiptView=$('homeReceiptView');if(receiptView)receiptView.hidden=!ledger?.receiptFileId;
 const receiptUpload=$('receiptBtn');if(receiptUpload)receiptUpload.disabled=S.homeReadFailed||!ledger||ledger.status==='confirmed'||S.actor?.collectionAvailable===true;
 if(!practice){
  $('place').textContent='開催日なし';$('hours').textContent='時間区分：—';
  $('count').textContent='参加者：0名';$('completedCount').textContent='集金完了：0名';
  $('adjustment').value=0;$('expense').value=0;
  $('confirm').disabled=true;$('adjustment').disabled=true;$('expense').disabled=true;
  $('cashCounter').disabled=true;$('list').replaceChildren();
  if($('confirmLockReason')){$('confirmLockReason').textContent='';$('confirmLockReason').hidden=true;}
  $('collectionLockReason').textContent='本日以降の開催日がありません';
  $('collectionLockReason').hidden=false;updateFooter();return;
 }
 $('cashCounter').disabled=false;
 $('place').textContent='場所：'+practice.place;$('hours').textContent='時間区分：'+practice.hours+'h';
 $('count').textContent='参加者：'+v.attendingCount+'名';$('completedCount').textContent='集金完了：'+v.completedCount+'名';
 if(document.activeElement!==$('adjustment'))$('adjustment').value=ledger?.adjustment??0;
 if(document.activeElement!==$('expense'))$('expense').value=ledger?.expense??0;
 const access=v.collectionAccess;
 const homeLocked=!ledger||ledger.status==='confirmed'||access?.canCollect===false;
 const reason=$('collectionLockReason');
 if(reason){
   const result=access?.reason||(!ledger?'集金・収支データ未作成のため集金できません':'');
   const confirmedOnly='この日程の収支確定済み';
   const suffix='のため集金できません';
   const reasons=result.endsWith(suffix)?result.slice(0,-suffix.length).split('／'):null;
   // A successful confirmation intentionally locks collection. Keep any
   // simultaneous warning about an earlier date or unavailable data.
   reason.textContent=ledger?.status==='confirmed'&&reasons?.includes(confirmedOnly)?
    (reasons.length===1?'':reasons.filter(message=>message!==confirmedOnly).join('／')+suffix):result;
   reason.hidden=!reason.textContent;
 }
 $('confirm').disabled=homeLocked||practice.date>today()||ledger?.canConfirm!==true;
 $('confirm').textContent=ledger?.status==='confirmed'?'確定済':'収支を確定';
 // Confirmation is separate from collection: a prior unconfirmed ledger
 // (including reimbursement and other income) blocks finalization even when
 // both participants have already paid. Retain the server-side chronology.
 const confirmReason=$('confirmLockReason');
 if(confirmReason){
  const priorPending=!homeLocked&&practice.date<=today()&&
   ledger?.status==='open'&&ledger.canConfirm===false;
  confirmReason.textContent=ledger?.confirmationAvailable===false?'収支確定機能はD1移行中です。':priorPending?
   '先行する未確定の収支があります。全体収支管理表で古い日付から順に確定してください。':'';
  confirmReason.hidden=!confirmReason.textContent;
 }
 $('adjustment').disabled=homeLocked;$('expense').disabled=homeLocked;
 const list=$('list'),pos=list.scrollTop;list.replaceChildren();
 for(const p of M.sortParticipants(participants)){
   const card=document.createElement('div');card.className='participant-card'+(p.collectionCompleted?' checked':'');card.dataset.id=p.participantId;
   const info=document.createElement('div');info.className='info';const nameRow=document.createElement('div');nameRow.className='name-row';
   const name=document.createElement('span');name.className='name';name.textContent=(p.number ? (p.number+'. ') : '')+M.normalizeName(p.name);
   const cat=document.createElement('span');cat.className='type long-press-type';cat.textContent=M.CATEGORY_LABEL[p.category]||p.category;cat.title='長押しで変更';
   const amt=document.createElement('span');amt.className='amount';amt.textContent='('+yen(p.fee)+')';
   const nameGroup=document.createElement('span');nameGroup.className='collection-name-group';
   const kana=document.createElement('small');kana.className='participant-card-kana';
   kana.textContent=p.nameKana||'カナ未登録';nameGroup.append(name,kana);
   nameRow.append(nameGroup,cat,amt);info.append(nameRow);
   if(p.memo){const memo=document.createElement('div');memo.className='meta participant-memo';memo.textContent='📝 '+p.memo;info.append(memo);}
   const wrapper=document.createElement('div');wrapper.className='checkbox-container';
   const cb=document.createElement('input');cb.type='checkbox';cb.checked=!!p.collectionCompleted;
   cb.disabled=homeLocked||S.paymentNeedsRefresh||S.pending.has(p.participantId);
   cb.setAttribute('aria-label',M.normalizeName(p.name)+' 集金');
   const state=document.createElement('span');state.className='payment-checkbox-state';state.hidden=true;
   state.setAttribute('role','status');state.setAttribute('aria-live','polite');
   cb.addEventListener('change',()=>setPayment(p,cb,card).catch(showPaymentError_));
   wrapper.append(state,cb);card.append(info,wrapper);list.append(card);setupLongPress(cat,p);
 }list.scrollTop=pos;updateFooter();
}
function updateFooter(){const v=S.overview;if(!v)return;const rows=v.participants.filter(p=>p.attending);const complete=rows.filter(p=>p.collectionCompleted);
 const collected=complete.reduce((a,p)=>a+p.fee,0),expected=rows.reduce((a,p)=>a+p.fee,0),adj=Number($('adjustment').value)||0,expense=Number($('expense').value)||0;
 $('income').textContent='集金額：'+yen(collected)+' / '+yen(expected);$('adjustmentDisplay').textContent='当日補正：('+(adj>=0?'+':'')+yen(adj)+')';
 $('expenseDisplay').textContent='支出：'+yen(expense);
 // Optimistic wallet estimate uses server-posted balance plus local amount deltas, without treating today's delta as the whole wallet.
 const posting=v.ledger;const localIncome=collected+adj;
 const provisional=(posting?.balance??0)+(localIncome-(posting?.income??0))-(expense-(posting?.expense??0));
 $('balance').textContent=posting?'残金：'+yen(provisional):'残金：—';
 $('completedCount').textContent='集金完了：'+complete.length+'名';
}
async function setPayment(p,cb,card){
 gateEdit();const id=p.participantId;
 if(S.pending.has(id))return;
 if(S.paymentNeedsRefresh){
   cb.checked=!!p.collectionCompleted;toast('保存状態を確認するため「更新」を押してください。');return;
 }
 const before=p.collectionCompleted,checked=cb.checked,version=p.paymentVersion;
 const practiceId=S.practiceId,request={operationId:uuid(),practiceId,participantId:id,
   completed:checked,expectedVersion:version,profileTimings:PERF_MODE};
 S.pending.add(id);cb.disabled=true;card.classList.add('payment-saving');
 const state=card.querySelector('.payment-checkbox-state');
 if(state){state.hidden=false;state.textContent='順番待ち…';}
 syncPaymentControls();
 p.collectionCompleted=checked;card.classList.toggle('checked',checked);updateFooter();
 try{
   // Only two requests in flight. GAS still serializes financial mutations.
   // Validate inside the queued job. A malformed 200 response must block
   // unsubmitted payments BEFORE a request slot becomes free.
   const saved=await paymentCall_(
     async()=>{
       const result=await call('/api/payment',request);
       if(result?.practiceId!==practiceId||result?.participantId!==id||result.completed!==checked||
          result.version!==version+1||!Number.isSafeInteger(result.ledgerVersion)||
          !Number.isSafeInteger(result.balance)||!Number.isSafeInteger(result.income)){
         const e=new Error('保存結果を確認できませんでした。「更新」で最新状態をご確認ください。');
         e.appliedButRefreshFailed=true;throw e;
       }
       return result;
     },
     ()=>{if(state)state.textContent='保存中…';}
   );
   p.paymentVersion=saved.version;
   const ledger=S.overview?.ledger;
   // Responses may arrive in a different order than committed financial writes.
   if(ledger&&saved.ledgerVersion>ledger.version){
     ledger.version=saved.ledgerVersion;ledger.income=saved.income;ledger.balance=saved.balance;
   }
   updateFooter();renderGasProfile_(saved.gasTimings);toast('集金処理を更新しました');
 }catch(e){
   S.paymentNeedsRefresh=true;
   // A failed POST may already have committed. Revert only known rejection or
   // unsent queued actions, never an ambiguous network failure.
   const definitelyNotSaved=e.notSent||(Number.isInteger(e.status)&&e.status>=400&&e.status<500);
   if(definitelyNotSaved){
     p.collectionCompleted=before;cb.checked=before;card.classList.toggle('checked',before);
   }
   updateFooter();
   drainPaymentQueue_(); // Stop the queued, unsubmitted financial writes.
   throw e;
 }finally{
   S.pending.delete(id);card.classList.remove('payment-saving');
   if(state){state.textContent='';state.hidden=true;}
   cb.disabled=S.paymentNeedsRefresh||S.overview?.ledger?.status==='confirmed';
   syncPaymentControls();
 }
}
function setupLongPress(element,p){let timer=null,started=false;
 const stop=()=>{if(timer)clearTimeout(timer);timer=null;};
 element.addEventListener('pointerdown',event=>{if(event.button!==0)return;started=true;stop();timer=setTimeout(()=>{if(started&&!S.pending.size&&!S.paymentNeedsRefresh&&S.overview?.ledger?.status==='open'){$('categoryPerson').textContent=M.normalizeName(p.name);
const visitorOption=$('categorySelectVisitor');
visitorOption.hidden=p.category!=='visitor';visitorOption.disabled=p.category!=='visitor';
$('categorySelect').value=p.category;S.modalTarget=p;dialog('categoryDialog');}},650);});
 for(const ev of ['pointerup','pointercancel','pointerleave'])element.addEventListener(ev,()=>{started=false;stop();});
 element.addEventListener('contextmenu',event=>event.preventDefault());
}
async function saveCategory(){
 await guard(async()=>{
   gateEdit();const p=S.modalTarget;if(!p)return;
   const category=$('categorySelect').value;
   if((category==='visitor')!==(p.category==='visitor'))
    throw new Error('ビジターへの変更はできません。ビジター申請を使用してください');
   close('categoryDialog');
   const key='category:'+p.participantId;
   S.pending.add(key);
   try{
     const oldFee=p.fee;
     const saved=await call('/api/category',{operationId:uuid(),practiceId:S.practiceId,participantId:p.participantId,category,expectedVersion:p.categoryVersion});
     if(saved?.participantId!==p.participantId||saved.category!==category||
       !Number.isSafeInteger(saved.categoryVersion)||!Number.isSafeInteger(saved.fee)||
       !Number.isSafeInteger(saved.ledgerVersion)||!Number.isSafeInteger(saved.balance)){
       const e=new Error('保存結果を確認できませんでした。「更新」で最新状態をご確認ください。');e.appliedButRefreshFailed=true;throw e;
     }
     p.category=category;p.fee=saved.fee;p.categoryVersion=saved.categoryVersion;
     const ledger=S.overview?.ledger;
     if(ledger){
       if(p.collectionCompleted)ledger.income+=saved.fee-oldFee;
       ledger.balance=saved.balance;ledger.version=saved.ledgerVersion;
     }
     renderHome();toast('参加区分を更新しました');
   }finally{S.pending.delete(key);}
 });
}
// A field-level status, never a global spinner. The ledger version is still
// protected: while one money change is in flight, payment checkboxes and
// other finance actions are disabled (not auto-queued or retried).
function setAmountStatus_(status,message,state){
 if(!status)return;
 status.className='stage-field-save-status'+(state?' stage-field-save-status--'+state:'');
 status.textContent=message;
}
async function saveAmount(kind){
 const el=$(kind==='adjustment'?'adjustment':'expense');
 const status=$(kind==='adjustment'?'adjustmentStatus':'expenseStatus');
 const v=S.overview,ledger=v?.ledger,old=ledger?.[kind];
 if(!ledger||!S.actor||!['duty','admin'].includes(S.actor.role))return;
 if(S.pending.size||S.paymentNeedsRefresh||ledger.status==='confirmed'){
  el.value=old;toast('ほかの集金処理が完了してから操作してください');return;
 }
 const value=Number(el.value);
 if(!Number.isSafeInteger(value)||kind==='expense'&&value<0){
  el.value=old;
  setAmountStatus_(status,'金額を確認してください','warning');
  return;
 }
 if(value===old)return;
 const practiceId=S.practiceId,expectedVersion=ledger.version;
 S.pending.add('amount');setAmountStatus_(status,(kind==='adjustment'?'当日補正':'当日支出')+'を保存中…','processing');
 el.disabled=true;syncPaymentControls();updateFooter();
 let error=null;
 try{
  const saved=await call(kind==='adjustment'?'/api/adjustment':'/api/expense',
   {operationId:uuid(),practiceId,value,expectedVersion});
  if(saved?.practiceId!==practiceId||!Number.isSafeInteger(saved.ledgerVersion)||
   saved.ledgerVersion<=expectedVersion||!Number.isSafeInteger(saved.income)||
   !Number.isSafeInteger(saved.expense)||!Number.isSafeInteger(saved.adjustment)||
   !Number.isSafeInteger(saved.balance)){
   const e=new Error('保存結果を確認できませんでした。「更新」で最新状態をご確認ください。');
   e.code='OPERATION_UNCONFIRMED';throw e;
  }
  Object.assign(ledger,{version:saved.ledgerVersion,income:saved.income,
   expense:saved.expense,adjustment:saved.adjustment,balance:saved.balance});
  el.value=ledger[kind];setAmountStatus_(status,'保存しました','success');
  updateFooter();toast((kind==='adjustment'?'当日補正':'当日支出')+'を更新しました');
 }catch(e){
  error=e;
  // The server may have committed despite an unreachable response. Block
  // new finance writes until a verified manual refresh; never auto-retry.
  S.paymentNeedsRefresh=true;
  el.value=old;updateFooter();
  setAmountStatus_(status,'結果を確認できません。更新してください','error');
 }finally{
  S.pending.delete('amount');
  el.disabled=S.paymentNeedsRefresh||ledger.status==='confirmed';
  syncPaymentControls();
 }
 if(error)await window.SMStageUX.showError(error);
}
function ledgerLoadingRow_(month){
 const body=$('ledgerBody');body.replaceChildren();
 const tr=document.createElement('tr');tr.className='carry-row';
 for(const value of [window.SMDate.date(month+'-01'),'前月繰越','—','—','読み込み中…','', '—']){
  const td=document.createElement('td');td.textContent=value;tr.append(td);
 }
 body.append(tr);
 $('ledgerTotal').textContent='残金：読み込み中…';
 $('prevMonth').disabled=true;$('nextMonth').disabled=true;
 $('newLedgerRow').disabled=true;
}
function readLedgerScreen_(force=false){
 const month=$('ledgerMonth').value;
 ledgerLoadingRow_(month);
 return readScreen_('ledgerDialog','先月繰り越しと収支明細を読み込んでいます…',
  isCurrent=>loadLedger(isCurrent),()=>{
   $('prevMonth').disabled=false;
   $('newLedgerRow').disabled=false;
  },force);
}
function openLedger(){
 gateEdit();close('manageDialog');
 $('ledgerMonth').value=today().slice(0,7);
 S.ledger=null;return readLedgerScreen_();
}
async function loadLedger(isCurrent=()=>true){const month=$('ledgerMonth').value,ledger=await call('/api/ledger',{month});if(!isCurrent())return;S.ledger=ledger;const b=$('ledgerBody');b.replaceChildren();
 const rows=[{rowId:'CARRY-'+month,date:month+'-01',label:'前月繰越',income:0,expense:0,balance:ledger.carried,confirmedBy:'',kind:'carry',status:'confirmed'},...ledger.rows.filter(r=>r.kind!=='opening')];
 for(const r of rows){const tr=document.createElement('tr');
  // Preserve the semantic seven-column table for desktop, CSS reflows it
  // into cards on narrow screens without touching row IDs or actions.
  const values=[window.SMDate.date(r.date),r.label,yen(r.income),yen(r.expense),
    yen(r.balance),r.confirmedBy||''];
  const columns=['date','label','income','expense','balance','confirmed'];
  for(let i=0;i<values.length;i++){
   const td=document.createElement('td');td.className='ledger-col-'+columns[i];
   td.textContent=values[i];
   if(i===1&&r.receiptFileId){
    const link=document.createElement('a');link.href='#';link.className='receipt-ledger-link';
    link.textContent=' 🧾 領収書';link.setAttribute('aria-label',r.label+' の領収書を表示');
    link.addEventListener('click',event=>{
     event.preventDefault();viewReceipt_(r.rowId);
    });
    td.append(link);
   }
   tr.append(td);
  }
  const actions=document.createElement('td');actions.className='ledger-row-actions';
  const future=r.date>today(),carry=r.kind==='carry',confirmed=r.status==='confirmed';
  if(carry)tr.classList.add('carry-row');
  if(confirmed&&!carry)tr.classList.add('confirmed');
  // v15: left-aligned fixed slots before confirmation. After confirmation,
  // duty sees a single disabled state; only admin sees Unlock.
  if(!carry){
   const group=document.createElement('div');group.className='ledger-action-group';
   if(confirmed){
    const button=document.createElement('button');button.type='button';
    if(S.actor.role==='admin'){
     button.className='btn-green';button.textContent='確定解除';
     button.disabled=future||r.canUnlock!==true;
     if(!button.disabled)button.addEventListener('click',()=>ledgerAction('unlock',r));
    }else{
     button.className='btn-green';button.textContent='確定済み';
     button.disabled=true;
    }
    group.append(button);
   }else{
    const canEdit=!future&&r.kind!=='practice';
    const canDelete=!future&&r.kind!=='practice';
    // GAS calculates canConfirm across all prior months and same-day lines.
    const canConfirm=!future&&r.canConfirm===true;
    const slots=[['修正','edit',canEdit],['削除','delete',canDelete],
      ['確定','confirm',canConfirm]];
    for(const [label,act,enabled] of slots){
     const btn=document.createElement('button');btn.type='button';
     btn.className=act==='delete'?'btn-danger':act==='confirm'?'btn-green':'btn-blue';
     btn.textContent=label;btn.disabled=!enabled;
     if(enabled)btn.addEventListener('click',()=>ledgerAction(act,r));
     group.append(btn);
    }
   }
   actions.append(group);
   const status=document.createElement('span');
   status.className='ledger-card-status '+(confirmed?'is-confirmed':'is-open');
   status.textContent=confirmed?'✔ 確定済み':'⏳ 未確定';
   actions.append(status);
  }else{
   const label=document.createElement('small');label.className='muted';
   label.textContent='－';actions.append(label);
  }
  tr.append(actions);b.append(tr);
 }
 $('ledgerTotal').textContent='残金：'+yen(ledger.closingBalance);
 $('nextMonth').disabled=month>=(ledger.maxMonth||today().slice(0,7));
}
async function ledgerAction(act,row){
 if(act==='confirm'&&row.canConfirm!==true)return;
 if(act==='unlock'&&row.canUnlock!==true)return;
 if(act==='delete'&&row.kind==='practice')return;
 if(act==='edit'){openEditor(row);return;}
 const requestKey={};S.confirmReadKey=requestKey;
 // Monthly ledger confirmation uses exactly the selected practice's existing
 // overview, not a scan of every roster or an automatic date selection.
 if(D1_STANDARD_PATH&&act==='confirm'&&row.kind==='practice'&&$('ledgerDialog').open){
  const original=row,month=S.ledger?.month;
  const decision=await guard(async()=>{
   try{
    const v=await call('/api/overview',{practiceId:original.practiceId,todoDeferEvidence:true});
    const current=v?.ledger;
    if(v?.practice?.practiceId!==original.practiceId||current?.canConfirm!==true||!['rowId','practiceId','date','version','income','expense','adjustment','balance','status'].every(k=>current[k]===original[k]))throw Object.assign(new Error('収支内容が変更されています。更新して再確認してください。'),{status:409});
    return {unpaid:current.unpaid};
   }catch(e){
    // Only supplemental data being unavailable may display 未確認. An
    // explicit denial, conflict, invalid/unknown result or target failure stops.
    if(e?.code==='unavailable'||e?.code==='REQUEST_TIMEOUT')return {unpaid:null};
    throw e;
   }
  },'収支を確認しています…');
  if(!decision||S.confirmReadKey!==requestKey||!$('ledgerDialog').open||$('ledgerMonth').value!==month||S.ledger?.month!==month||S.ledger?.rows?.find(r=>r.rowId===original.rowId)!==original)return;
  row={...original,unpaid:decision.unpaid};
 }
 S.modalTarget={act,row};
 const titles={confirm:'【収支の確定】',delete:'【収支の削除】',unlock:'【確定の解除】'};
 const verbs={confirm:'確定',delete:'削除',unlock:'確定解除'};
 $('confirmActionTitle').textContent=titles[act]||'【収支の確認】';
 $('confirmActionText').textContent=window.SMDate.date(row.date)+'　'+row.label+
  '\n'+verbs[act]+'しますか？';
 const warning=$('confirmActionUnpaid');
 if(warning){warning.hidden=true;warning.textContent='';}
 if(D1_STANDARD_PATH&&act==='confirm'&&row.kind==='practice'){
  if(![row.income,row.expense,row.adjustment,row.balance,row.version].every(Number.isSafeInteger)||!row.practiceId||!row.rowId){toast('収支の情報を確認できません。更新して再確認してください。');return;}
  const collected=row.income-row.adjustment;
  if(!Number.isSafeInteger(collected)||collected<0){toast('収支の情報を確認できません。更新して再確認してください。');return;}
  $('confirmActionText').textContent=window.SMDate.date(row.date)+'　'+row.label+
   '\n集金済み：'+yen(collected)+'\n当日補正：'+yen(row.adjustment)+'\n収入：'+yen(row.income)+'\n支出：'+yen(row.expense)+'\n残金：'+yen(row.balance)+'\n収支を確定しますか？';
  const u=row.unpaid;
  const known=u&&[u.count,u.amount].every(x=>Number.isSafeInteger(x)&&x>=0);
  if(known)S.modalTarget.unpaid={count:u.count,amount:u.amount};
  if(warning){warning.hidden=false;warning.classList.toggle('stage-system-message',!known||u.count>0||u.amount>0);warning.classList.toggle('stage-system-message--warning',!known||u.count>0||u.amount>0);warning.textContent=known?'未集金：'+u.count+'名 / '+yen(u.amount)+(u.count?'（未集金があります）':''):'未集金：未確認（確定前に確認してください）';}
 }

 $('doConfirmAction').textContent=act==='confirm'?'確定する':
   act==='delete'?'削除する':'解除する';
 $('doConfirmAction').className=act==='delete'?'btn-danger':'btn-green';
 dialog('confirmActionDialog');
}
async function executeLedgerAction(){if(!$('confirmActionDialog').open||!S.modalTarget?.row)return;const {act,row,unpaid}=S.modalTarget;close('confirmActionDialog');await guard(async()=>{
 await call('/api/ledger/change',{operationId:uuid(),action:act,rowId:row.rowId,expectedVersion:row.version,...(unpaid?{unpaid}:{})});
 if(act==='confirm')toast('収支を確定しました。',true);
 else toast((act==='unlock'?'確定解除':'削除')+'しました');
 if($('ledgerDialog').open)await loadLedger();await reload(true);
});}

const RECEIPT_MAX_BYTES=1500000;
const RECEIPT_SOURCE_MAX_BYTES=25000000; // iPhone source limit; uploaded bytes still <= 1.5MB.
const RECEIPT_MIMES=new Set(['application/pdf','image/jpeg','image/png','image/webp']);
const RECEIPT_HEIC_MIMES=new Set(['image/heic','image/heif','image/heic-sequence','image/heif-sequence']);
function receiptFile_(file){
 if(!file)return null;
 const type=String(file.type||'').toLowerCase();
 const name=String(file.name||'');
 const ext=(/\.([a-z0-9]+)$/i.exec(name)||[])[1]?.toLowerCase()||'';
 const knownType=RECEIPT_MIMES.has(type)||RECEIPT_HEIC_MIMES.has(type);
 const knownExtension=['pdf','jpg','jpeg','png','webp','heic','heif'].includes(ext);
 if(!knownExtension||(!knownType&&type!==''))
  throw new Error('領収書はPDF・JPG/JPEG・PNG・WebP・iPhoneのHEIC/HEIF画像に対応しています');
 const isPdf=type==='application/pdf'||(ext==='pdf'&&!type);
 if(isPdf&&(ext!=='pdf'||file.size>RECEIPT_MAX_BYTES)||
    file.size<5||file.size>(isPdf?RECEIPT_MAX_BYTES:RECEIPT_SOURCE_MAX_BYTES))
  throw new Error(isPdf?'PDFの上限は1.5MBです':'画像は25MB以下を選択してください（保存時は1.5MB以下に調整します）');
 return file;
}
async function receiptBitmap_(file){
 if(typeof createImageBitmap==='function'){
  try{return await createImageBitmap(file,{imageOrientation:'from-image'});}
  catch(_){/* Safari/WebView versions may need HTMLImageElement instead. */}
 }
 const url=URL.createObjectURL(file);
 try{
  const image=await new Promise((resolve,reject)=>{
   const img=new Image();img.onload=()=>resolve(img);
   img.onerror=()=>reject(new Error('この端末ではHEIC/HEIF画像を読み取れません。iPhoneの写真アプリからJPEG形式で共有して再選択してください。'));
   img.src=url;
  });
  return image;
 }finally{URL.revokeObjectURL(url);}
}
async function prepareReceiptFile_(selected){
 const file=receiptFile_(selected);
 if(!file)return null;
 const type=String(file.type||'').toLowerCase();
 const ext=(/\.([a-z0-9]+)$/i.exec(file.name)||[])[1]?.toLowerCase()||'';
 const isPdf=type==='application/pdf'||(ext==='pdf'&&!type);
 if(isPdf)return file;
 const isHeic=RECEIPT_HEIC_MIMES.has(type)||ext==='heic'||ext==='heif';
 const compatible={
  jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'
 };
 const expected=compatible[ext];
 if(!isHeic&&expected&&(!type||type===expected)&&file.size<=RECEIPT_MAX_BYTES){
  // Safari may supply a JPG with an empty MIME. Explicitly label its known
  // extension so Worker/GAS can validate the true magic bytes.
  if(type)return file;
  return new File([file],file.name,{type:expected,lastModified:file.lastModified});
 }
 // iOS photo-library picks can already contain JPEG bytes under a .HEIC name.
 // Treat the source as JPEG only when Safari provides the JPEG MIME; otherwise
 // decode HEIC or a large camera image in the browser and upload JPEG bytes.
 if(type==='image/jpeg'&&isHeic&&file.size<=RECEIPT_MAX_BYTES){
  const base=file.name.replace(/\.(heic|heif)$/i,'')||'receipt';
  return new File([file],base+'.jpg',{type:'image/jpeg',lastModified:file.lastModified});
 }
 if(!isHeic&&!['image/jpeg','image/png','image/webp',''].includes(type))
  throw new Error('この画像形式には対応していません');
 let source;
 try{source=await receiptBitmap_(file);}
 catch(e){throw new Error(e.message||'iPhone画像を読み取れません。JPEGに変換してから登録してください');}
 try{
  if(!source.width||!source.height)throw new Error('画像のサイズを確認できません');
  const longEdge=Math.max(source.width,source.height);
  const base=file.name.replace(/\.(heic|heif|jpe?g|png|webp)$/i,'')||'receipt';
  // Start near original dimensions, then reduce only as needed. Never upscale.
  const settings=[[2600,.92],[2400,.88],[2100,.85],[1800,.80],[1600,.75],[1300,.70]];
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw new Error('この端末で画像を変換できません');
  for(const [maxEdge,quality] of settings){
   const scale=Math.min(1,maxEdge/longEdge);
   canvas.width=Math.max(1,Math.round(source.width*scale));
   canvas.height=Math.max(1,Math.round(source.height*scale));
   ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);
   ctx.drawImage(source,0,0,canvas.width,canvas.height);
   const jpeg=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
   if(jpeg?.type==='image/jpeg'&&jpeg.size>=5&&jpeg.size<=RECEIPT_MAX_BYTES)
    return new File([jpeg],base+'.jpg',{type:'image/jpeg'});
  }
  throw new Error('写真を1.5MB以下に調整できません。画像のサイズを小さくして再選択してください');
 }finally{if(typeof source.close==='function')source.close();}
}
async function receiptBase64_(file){
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onerror=()=>reject(new Error('領収書を読み取れません'));
  reader.onload=()=>{
   const text=String(reader.result||''),index=text.indexOf(',');
   if(index<0)return reject(new Error('領収書を読み取れません'));
   resolve(text.slice(index+1));
  };
  reader.readAsDataURL(file);
 });
}
async function uploadReceipt_(file,row){
 const prepared=await prepareReceiptFile_(file);
 if(!prepared)throw new Error('領収書を選択してください');
 if(!row?.rowId||!Number.isSafeInteger(row.version))throw new Error('収支行を確認できません。更新してください');
 return call('/api/receipt/upload',{operationId:uuid(),rowId:row.rowId,
  expectedVersion:row.version,fileName:prepared.name,mimeType:prepared.type,
  base64:await receiptBase64_(prepared)});
}
/* Do not auto-click a download anchor after an awaited HTTP request:
 * LINE WebViews often ignore that synthetic gesture without displaying an
 * error. Show an in-app image/PDF preview and user-activated open/save links.
 */
let receiptPreviewUrl_='';
async function downloadReceipt_(rowId){
 const result=await call('/api/receipt/get',{rowId});
 if(!result?.base64||!RECEIPT_MIMES.has(result.mimeType))throw new Error('領収書を取得できません');
 const raw=atob(result.base64),bytes=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
 const fileName=String(result.fileName||'receipt').replace(/[/\\]/g,'_');
 return {url:URL.createObjectURL(new Blob([bytes],{type:result.mimeType})),
  mimeType:result.mimeType,fileName};
}
function clearReceiptPreview_(){
 $('receiptPreviewImage').removeAttribute('src');
 $('receiptPreviewPdf').removeAttribute('src');
 if(receiptPreviewUrl_){URL.revokeObjectURL(receiptPreviewUrl_);receiptPreviewUrl_='';}
}
function openReceiptPreview_(receipt){
 clearReceiptPreview_();
 receiptPreviewUrl_=receipt.url;
 const pdf=receipt.mimeType==='application/pdf';
 $('receiptPreviewInfo').textContent=receipt.fileName;
 $('receiptPreviewImage').hidden=pdf;
 $('receiptPreviewPdf').hidden=!pdf;
 if(pdf)$('receiptPreviewPdf').src=receipt.url;
 else $('receiptPreviewImage').src=receipt.url;
 dialog('receiptPreviewDialog');
}
async function viewReceipt_(rowId){
 // Release the full-screen spinner BEFORE calling showModal, so the
 // retrieved receipt stays visible until the user closes it.
 const receipt=await guard(()=>downloadReceipt_(rowId),'領収書を取得しています…');
 if(receipt)openReceiptPreview_(receipt);
}
async function attachAfterLedgerSave_(file,ledgerResult,rowId){
 if(!file)return true;
 const row=(ledgerResult?.ledger||[]).find(r=>r.rowId===rowId);
 if(!row){
  S.receiptPartialWarning='収支は保存済みですが領収書の登録先を確認できません。収支を再登録せず、収支表を更新して対象行を確認してください。';
  return false;
 }
 try{await uploadReceipt_(file,row);return true;}
 catch(e){
  S.receiptPartialWarning='収支は保存済みですが領収書の添付だけ失敗しました。収支を再登録せず、収支表の「修正」から再添付してください。'+e.message;
  return false;
 }
}

function syncPayoutWeekday_(id,hint){const value=$(id).value,formatted=value?window.SMDate.date(value):'';
 const weekday=/\(([^)]+)\)$/.exec(formatted);
 $(hint).textContent=weekday?'（'+weekday[1]+'）':'';}
function openEditor(row=null,kind='reimbursement'){
 S.ledgerRow=row;S.mode=row?'edit':'add';$('ledgerEditTitle').textContent=row?'収支を修正':'収支を追加';
 const targetKind=row?.kind||kind;$('ledgerKind').value=targetKind;$('ledgerKind').disabled=!!row;
 $('ledgerPayoutDate').value=row?.date||today();$('ledgerReimbursementItem').value=row?.item||'';$('ledgerReimbursementPayee').value=row?.payee||'';
 syncPayoutWeekday_('ledgerPayoutDate','ledgerPayoutWeekday');
 $('ledgerReimbursementAmount').value=row?.expense??'';$('ledgerEditDate').value=row?.date||today();$('ledgerEditLabel').value=row?.label||'';
 $('ledgerEditIncome').value=row?.income??0;$('ledgerEditExpense').value=row?.expense??0;
 syncPayoutWeekday_('ledgerEditDate','ledgerEditWeekday');
 $('ledgerReimbursementReceipt').disabled=targetKind!=='reimbursement';$('ledgerReimbursementReceipt').value='';
 $('ledgerCurrentReceipt').textContent=row?.receiptFileId?'登録済みの領収書があります':'';
 $('ledgerViewReceipt').hidden=!row?.receiptFileId;
 updateEditorKind();dialog('ledgerEditDialog');
}
function updateLedgerAmountValidity_(){
 const income=$('ledgerEditIncome'),expense=$('ledgerEditExpense');
 if($('ledgerKind').value!=='other'){expense.setCustomValidity('');return true;}
 const bothZero=(Number(income.value)||0)===0&&(Number(expense.value)||0)===0;
 expense.setCustomValidity(bothZero?'集金額または支出額を1円以上入力してください':'');
 return !bothZero;
}
function updateEditorKind(){
 const kind=$('ledgerKind').value,reimb=kind==='reimbursement';
 $('ledgerReimbursementFields').hidden=!reimb;
 $('ledgerGeneralFields').hidden=reimb;
 $('ledgerReimbursementReceipt').disabled=!reimb||S.actor?.ledgerAvailable===true;
 for(const id of ['ledgerPayoutDate','ledgerReimbursementItem','ledgerReimbursementPayee','ledgerReimbursementAmount'])
  $(id).required=reimb;
 for(const id of ['ledgerEditDate','ledgerEditLabel','ledgerEditIncome','ledgerEditExpense'])
  $(id).disabled=reimb;
 $('ledgerEditDate').required=!reimb;
 $('ledgerEditLabel').required=!reimb;
 updateLedgerAmountValidity_();
 $('submitLedgerEdit').disabled=false;
 $('submitLedgerEdit').textContent=reimb?'精算を登録':S.mode==='edit'?'変更する':'登録する';
}
function getReimbursementPayload(prefix){return {date:$(prefix==='ledger'?'ledgerPayoutDate':'payoutDate').value,
 item:$(prefix==='ledger'?'ledgerReimbursementItem':'reimbursementItem').value.trim(),
 payee:M.normalizeName($(prefix==='ledger'?'ledgerReimbursementPayee':'reimbursementPayee').value),
 amount:Number($(prefix==='ledger'?'ledgerReimbursementAmount':'reimbursementAmount').value)};}
async function submitEditor(event){
 event.preventDefault();
 const kind=$('ledgerKind').value;
 // Validate synchronously, BEFORE the full-screen spinner can appear.
 if(kind==='other'){
  updateLedgerAmountValidity_();
  if(!$('ledgerEditForm').reportValidity())return;
 }
 await guard(async()=>{
  gateEdit();
  let payload={operationId:uuid(),action:S.mode==='edit'?'edit':'add',kind};
  if(S.mode==='edit'){payload.rowId=S.ledgerRow.rowId;payload.expectedVersion=S.ledgerRow.version;}
  else payload.rowId=(kind==='reimbursement'?'R-':'O-')+uuid();
  if(kind==='reimbursement')Object.assign(payload,getReimbursementPayload('ledger'));
  else Object.assign(payload,{date:$('ledgerEditDate').value,label:$('ledgerEditLabel').value.trim(),
   income:Number($('ledgerEditIncome').value)||0,expense:Number($('ledgerEditExpense').value)||0});
  const file=kind==='reimbursement'&&!S.actor?.ledgerAvailable?await prepareReceiptFile_($('ledgerReimbursementReceipt').files?.[0]):null;
  const saved=await call('/api/ledger/change',payload);close('ledgerEditDialog');
  const attached=await attachAfterLedgerSave_(file,saved,payload.rowId);
  if(attached)toast(S.mode==='edit'?'修正しました':'登録しました');
  await loadLedger();await reload(true);
 });
}
async function submitReimbursement(event){event.preventDefault();await guard(async()=>{
 gateEdit();const file=S.actor?.ledgerAvailable?null:await prepareReceiptFile_($('reimbursementReceipt').files?.[0]);
 const rowId='R-'+uuid();const saved=await call('/api/ledger/change',{operationId:uuid(),action:'add',kind:'reimbursement',rowId,...getReimbursementPayload('header')});
 close('reimbursementDialog');$('reimbursementForm').reset();
 const attached=await attachAfterLedgerSave_(file,saved,rowId);
 if(attached)toast('立替精算を登録しました');await reload(false);
});}

// v0.16.37b: legacy v7 surface, new ID-based cash audit backend.
// This optional check stores denomination snapshots, NEVER mutates ledger money.
const CASH=window.SMCashReconcile;
const CASH_LABELS={10000:'1万円札',5000:'5千円札',1000:'千円札',500:'500円玉',100:'100円玉',
  50:'50円玉',10:'10円玉',5:'5円玉',1:'1円玉'};
let cashSnapshot=null,cashCountsState=null;
const cashDraftInput=new Map(),CASH_ENTRY_LIMIT=99;
function blankCashCounts(){
 return Object.fromEntries(CASH.DENOMINATIONS.map(n=>[n,0]));
}
function prepareCashDenominations(){
 const box=$('cashDenominations');if(!CASH){$('cashCounter').disabled=true;return;}
 cashCountsState=blankCashCounts();box.replaceChildren();
 for(const denom of CASH.DENOMINATIONS){
  const item=document.createElement('div');item.className='cash-denom';
  const label=document.createElement('span');label.className='cash-denom-label';label.textContent=CASH_LABELS[denom];
  const controls=document.createElement('div');controls.className='cash-controls';
  const minus=document.createElement('button');minus.type='button';minus.className='cash-count-btn cash-count-minus';minus.textContent='−';
  minus.setAttribute('aria-label',CASH_LABELS[denom]+'を1枚減らす');
  const count=document.createElement('input');count.type='text';count.inputMode='numeric';
  count.id='cashCount'+denom;count.className='cash-count-display';count.value='0';
  count.setAttribute('aria-label',CASH_LABELS[denom]+'の枚数');
  count.addEventListener('input',()=>{
   const raw=count.value;cashDraftInput.set(denom,raw);
   if(raw===''||/^[0-9]{1,2}$/.test(raw))cashCountsState[denom]=Number(raw);
   renderCash();
  });
  count.addEventListener('blur',()=>{
   const raw=cashDraftInput.get(denom);
   if(raw===''||/^[0-9]{1,2}$/.test(raw??''))cashDraftInput.delete(denom);
   renderCash();
  });
  const plus=document.createElement('button');plus.type='button';plus.className='cash-count-btn cash-count-plus';plus.textContent='+';
  plus.setAttribute('aria-label',CASH_LABELS[denom]+'を1枚増やす');
  const subtotal=document.createElement('span');subtotal.id='cashSubtotal'+denom;subtotal.className='cash-subtotal';subtotal.textContent='0円';
  minus.addEventListener('click',()=>changeCashCount(denom,-1));
  plus.addEventListener('click',()=>changeCashCount(denom,1));
  controls.append(minus,count,plus,subtotal);item.append(label,controls);box.append(item);
 }
}
function changeCashCount(denom,delta){
 if(!cashCountsState||!CASH||window.SMStageUX.isBusy())return;
 const raw=cashDraftInput.get(denom);
 if((raw!==undefined&&raw!==''&&!/^[0-9]{1,2}$/.test(raw))||cashCountsState[denom]>CASH_ENTRY_LIMIT)return;
 const current=cashCountsState[denom]||0;
 cashDraftInput.delete(denom);
 cashCountsState[denom]=Math.max(0,Math.min(CASH_ENTRY_LIMIT,current+delta));
 renderCash();
}
function renderCash(){
 if(!CASH||!cashCountsState)return;
 const snap=cashSnapshot,status=$('cashStatus'),book=$('cashBook'),difference=$('cashDifference');
 const valid=!!(snap&&snap.found&&Number.isSafeInteger(snap.bookBalance));
 const invalidInput=n=>{
  const raw=cashDraftInput.get(n);
  return raw!==undefined&&raw!==''&&!/^[0-9]{1,2}$/.test(raw);
 };
 const invalid=CASH.DENOMINATIONS.some(invalidInput);
 const legacy=CASH.DENOMINATIONS.some(n=>cashCountsState[n]>CASH_ENTRY_LIMIT);
 const actual=invalid?null:CASH.cashTotal(cashCountsState);
 for(const denom of CASH.DENOMINATIONS){
  const box=$('cashCount'+denom),display=cashDraftInput.get(denom)??String(cashCountsState[denom]);
  if(box.value!==display)box.value=display;
  box.setAttribute('aria-invalid',String(invalidInput(denom)||cashCountsState[denom]>CASH_ENTRY_LIMIT));
  $('cashSubtotal'+denom).textContent=invalidInput(denom)?'—':yen(cashCountsState[denom]*denom);
 }
 $('cashActual').textContent=actual===null?'—':yen(actual);
 $('cashDateDisplay').textContent=snap?window.SMDate.date(snap.auditDate):'—';
 book.textContent=valid?yen(snap.bookBalance):'—';
 $('cashSave').disabled=invalid||legacy||!valid||snap.auditDate>today()||S.pending.size>0;
 difference.textContent=valid&&actual!==null?
  (actual===snap.bookBalance?'0円 (一致！)':
   actual>snap.bookBalance?'+'+yen(actual-snap.bookBalance)+' (超過)':
    yen(actual-snap.bookBalance)+' (不足)'):'—';
 difference.className=!valid||actual===null?'':actual===snap.bookBalance?'cash-same':
    actual>snap.bookBalance?'cash-surplus':'cash-shortage';
 // Read progress is displayed ONLY in the single animated blue banner.
 // Keep this row for actionable warnings after a successful data fetch.
 status.classList.remove('stage-system-message--info');
 status.classList.add('stage-system-message--warning');
 status.textContent=invalid?'枚数を0～99の整数で入力してください。':legacy?'旧記録はそのまま表示しています。保存するには各金種を0～99枚で入力してください。':!snap?'':!snap.found?
  '指定された日付の行が「全体収支管理表」に見つかりません。':
  snap.updatedBy&&snap.savedBookBalance!==null&&snap.savedBookBalance!==snap.bookBalance?
  '前回確認後に帳簿残金が変わりました':'';
 status.hidden=!status.textContent;
}
function validateCashSnapshot_(result,practiceId){
 if(!result||result.practiceId!==practiceId||result.auditDate!==S.overview?.practice?.date||
    typeof result.found!=='boolean'||!Number.isSafeInteger(result.version)||result.version<0||
    (result.found&&!Number.isSafeInteger(result.bookBalance))||!result.counts||
    typeof result.counts!=='object')
  throw new Error('現金確認データが一致しません。「更新」して再確認してください');
 const counts={};
 for(const denom of CASH.DENOMINATIONS){
  if(!Number.isSafeInteger(result.counts[denom])||result.counts[denom]<0||result.counts[denom]>9999)
   throw new Error('保存された枚数が不正です。管理者へご連絡ください');
  counts[denom]=result.counts[denom];
 }
 if(Object.keys(result.counts).length!==CASH.DENOMINATIONS.length)
  throw new Error('金種の種類が一致しません');
 return {result,counts};
}
async function refreshCashSnapshot_(isCurrent=()=>true){
 const practiceId=S.practiceId;
 cashSnapshot=null;renderCash();
 updateReadScreenStatus_('cashDialog','帳簿残高と金種記録を取得しています…',isCurrent);
 const response=await call('/api/cash/get',{practiceId});
 if(!isCurrent())return;
 if(practiceId!==S.practiceId)throw new Error('開催日が変更されました。もう一度現金確認を開いてください');
 updateReadScreenStatus_('cashDialog','帳簿残高と金種枚数を確認しています…',isCurrent);
 const validated=validateCashSnapshot_(response,practiceId);
 cashDraftInput.clear();cashSnapshot=response;cashCountsState=validated.counts;renderCash();
}
function openCash(){
 gateEdit();if(!CASH)throw new Error('現金確認機能の読み込みに失敗しました');
 cashDraftInput.clear();
 cashSnapshot=null;cashCountsState=blankCashCounts();renderCash();
 close('manageDialog');
 return readScreen_('cashDialog','現金確認の帳簿残高を読み込んでいます…',
  isCurrent=>refreshCashSnapshot_(isCurrent));
}
function resetCashCounts(){
 cashDraftInput.clear();cashCountsState=blankCashCounts();renderCash();toast('枚数をリセットしました');
}
function showCashSaveConfirm(){
 if($('cashSave').disabled||!cashSnapshot?.found||cashSnapshot.auditDate>today())return;
 $('cashSaveMessage').textContent=window.SMDate.date(cashSnapshot.auditDate)+
  ' の金種枚数データを保存しますか？';
 dialog('cashSaveDialog');
}
async function saveCashAudit(){
 close('cashSaveDialog');
 const original=cashSnapshot;
 if(!original?.found)return;
 await guard(async()=>{
  gateEdit();
  if(CASH.DENOMINATIONS.some(n=>cashCountsState[n]>CASH_ENTRY_LIMIT||
   (cashDraftInput.has(n)&&!/^[0-9]{0,2}$/.test(cashDraftInput.get(n)))))
   throw new Error('枚数を0～99の整数で入力してください。');
  const counts={...cashCountsState},actual=CASH.cashTotal(counts);
  let saved;
  try{
   saved=await call('/api/cash/save',{operationId:uuid(),practiceId:original.practiceId,
    counts,expectedVersion:original.version});
   if(saved?.practiceId!==original.practiceId||saved?.auditDate!==original.auditDate||
      saved.version!==original.version+1||saved.actual!==actual||
      !Number.isSafeInteger(saved.bookBalance)||saved.difference!==actual-saved.bookBalance||
      CASH.DENOMINATIONS.some(n=>saved?.counts?.[n]!==counts[n]))
    throw new Error('保存結果を確認できません。現金確認を閉じて開き直し、記録をご確認ください。');
  }catch(error){
   // The request may have committed even if the reply was lost. Block a
   // second save until a fresh snapshot has been read from GAS.
   cashSnapshot=null;renderCash();throw error;
  }
  cashSnapshot={...original,version:saved.version,bookBalance:saved.bookBalance,
    counts:saved.counts,savedBookBalance:saved.bookBalance,updatedBy:saved.updatedBy,
    updatedAt:saved.updatedAt};
  renderCash();toast('現金確認を保存しました');
 });
}


// v0.16.38a: old v7 surface, new fixed-ID practice schedule records.
const SC={rows:[],editing:null,action:null};
function scheduleDateLabel_(d){return window.SMDate.date(d);}
function scheduleDateValid_(d){return /^\d{4}-\d{2}-\d{2}$/.test(d)&&window.SMCashReconcile.validDate(d);}
function scheduleFormPayload_(){
 const date=$('scheduleDate').value.trim();
 const match=/^(\d{1,2}):([0-5]\d)\s*-\s*(\d{1,2}):([0-5]\d)$/.exec($('scheduleTimeSlot').value.trim());
 const hours=Number($('scheduleHours').value),custom=$('scheduleOtherPlace'),place=custom&&!custom.hidden?custom.value.trim():$('schedulePlace').value,remark=$('scheduleRemark').value.trim();
 if(!scheduleDateValid_(date)||date<today())throw new Error('本日以降の開催日を入力してください');
 if(!match||Number(match[1])>23||Number(match[3])>23)throw new Error('時間帯を確認してください');
 const startTime=String(Number(match[1])).padStart(2,'0')+':'+match[2],
   endTime=String(Number(match[3])).padStart(2,'0')+':'+match[4];
 const start=Number(startTime.slice(0,2))*60+Number(startTime.slice(3)),
   end=Number(endTime.slice(0,2))*60+Number(endTime.slice(3));
 if(end<=start)throw new Error('終了時刻は開始時刻より後にしてください'); // 時間区分は料金用
 if(!place||place.length>100||remark.length>200)throw new Error('開催場所・備考を確認してください');
 return {date,place,startTime,endTime,hours,remark};
}
function scheduleMoment_(row,field){
 const time=/^(\d{1,2}):([0-5]\d)$/.exec(row[field]||'');
 return scheduleDateValid_(row.date)&&time&&Number(time[1])<24?Date.parse(row.date+'T'+time[1].padStart(2,'0')+':'+time[2]+':00+09:00'):NaN;
}
function scheduleBeforeStart_(row){return Date.now()<scheduleMoment_(row,'startTime');}
function paintScheduleToggle_(button,on){button.setAttribute('aria-pressed',String(on));button.textContent=on?'ON':'OFF';}
let scheduleParkingManager_;
function openScheduleParking_(row=null){
 if(!D1_STANDARD_PATH||S.actor?.role!=='admin'||D1_TRANSPORT.pending()||row&&(!row.enabled||row.date<today()||row.parkingEnabled!==true))return;
 if(!scheduleParkingManager_)scheduleParkingManager_=createScheduleParkingManager_();
 scheduleParkingManager_.open(row?.practiceId||'');
}
// #1221: refresh the visible card from the parking manager's existing
// authenticated month/list readback (no extra D1 query). Never retain green
// while a save/read is uncertain, or project a different date/venue/revision.
function reconcileScheduleParkingCard_(practiceId,visible,parking,pending){
 const i=SC.rows.findIndex(row=>row.practiceId===practiceId);
 if(i<0)return; // Manager opened from another screen or a different month.
 const old=SC.rows[i];
 const fresh=visible?.practiceId===practiceId&&visible.date===old.date&&Number.isSafeInteger(visible.version)&&visible.version>=old.version;
 const row=fresh?{...old,...visible}:{...old};
 const same=parking?.practiceId===practiceId&&parking.date===row.date&&parking.startTime===row.startTime&&parking.endTime===row.endTime&&parking.place===row.place;
 const known=pending===false&&!D1_TRANSPORT.pending()&&row.enabled===true&&row.parkingEnabled===true&&same&&[0,1].includes(parking.open)&&[0,1].includes(parking.confirmed);
 row.parkingOpen=known?parking.open===1:undefined;
 row.parkingConfirmed=known?parking.confirmed===1:undefined;
 SC.rows=SC.rows.map((p,index)=>index===i?row:p);
 renderScheduleMaster_();
}
function createScheduleParkingManager_(){
  const select=$('parkingPractice'),refresh=$('parkingRefresh'),closeBtn=$('parkingClose'),status=$('parkingStatus'),body=$('parkingRequests');
  let generation=0,busy=false,unknown=false,currentId='';
  const b=(label,css,fn)=>{const e=document.createElement('button');e.type='button';e.className=css;e.textContent=label;e.addEventListener('click',fn);return e;};
  const t=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e;};
  const load=async(practiceId)=>{
   currentId=practiceId;const g=++generation;select.disabled=refresh.disabled=true;body.replaceChildren();status.className='stage-system-message stage-system-message--processing';status.textContent='駐車場希望を読み込んでいます…';
   let selectFixed=false;
   reconcileScheduleParkingCard_(practiceId,null,null,true);
   try{
    // The card/previous month snapshot is only a month hint, never proof of OFF.
    // Refresh just this month before deciding not to query the parking list.
    const hint=SC.rows.find(row=>row.practiceId===practiceId);
    let visible=null;
    if(hint){
     const fresh=await call('/api/schedule/list',{month:hint.date.slice(0,7)});
     if(g!==generation)return;
     if(!Array.isArray(fresh?.schedules))throw Error('invalid_schedule');
     visible=fresh.schedules.find(row=>row.practiceId===practiceId);
     if(!visible?.enabled||visible.date<today()||!scheduleDateValid_(visible.date)||typeof visible.parkingEnabled!=='boolean'||!Number.isSafeInteger(visible.version))throw Error('stale_schedule');
     SC.parkingUncertain=fresh.parkingPending!==false;
    }
    if(visible?.parkingEnabled===false){
     selectFixed=true;
     unknown=SC.parkingUncertain===true||D1_TRANSPORT.pending();
     reconcileScheduleParkingCard_(practiceId,visible,null,unknown);
     select.replaceChildren(new Option(scheduleDateLabel_(visible.date)+' '+visible.place,visible.practiceId));select.value=practiceId;
     status.className='stage-system-message stage-system-message--'+(unknown?'warning':'neutral');
     status.textContent=unknown?'保存状態を確認してください。':'この日程では駐車場希望を受け付けていません。';
     return;
    }
    const data=await call('/api/parking/list',{practiceId});
    if(g!==generation)return;
    const list=data?.practices;if(!Array.isArray(list)||!Array.isArray(data.requests)||data.practiceId!==practiceId)throw Error('invalid_result');
    unknown=data.parkingPending!==false;SC.parkingUncertain=unknown;
    select.replaceChildren(new Option('対象日程を選択',''),...list.map(p=>new Option(scheduleDateLabel_(p.date)+' '+p.startTime+'～'+p.endTime+' '+p.place,p.practiceId)));select.value=practiceId;
    status.className='stage-system-message stage-system-message--'+(unknown?'warning':'neutral');status.textContent=unknown?'保存結果が不明です。再送せず現在の表示と操作履歴を確認してください。':'';
    const p=list.find(x=>x.practiceId===practiceId);if(!p){if(!unknown)status.textContent=list.length?'対象日程を選択してください。':'駐車場希望を受け付けている日程はありません。';return;}
    if(typeof data.eligibleToken!=='string'||!/^[a-f0-9]{64}$/.test(data.eligibleToken))throw Error('invalid_snapshot');
    reconcileScheduleParkingCard_(practiceId,visible,p,unknown);
    const reportTime=new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
    const rows=data.requests.map(x=>{
     const label=t('label',''),check=document.createElement('input'),name=t('span',x.name);
     const at=new Date(x.firstReportedAt??NaN),stamp=t(Number.isFinite(at.getTime())?'time':'span',Number.isFinite(at.getTime())?reportTime.format(at):'未記録');
     if(Number.isFinite(at.getTime()))stamp.dateTime=at.toISOString();
     check.type='checkbox';check.checked=x.decision==='allowed';label.className='parking-request';label.append(check,name,stamp);return {x,label,check};
    });
    async function save(action,fields){
     if(busy||unknown||g!==generation||D1_TRANSPORT.pending()||S.actor?.role!=='admin')return;busy=true;control();
     reconcileScheduleParkingCard_(practiceId,null,null,true);
     const operationId=uuid();
     try{
      const saved=await call('/api/parking/change',{operationId,practiceId,action,expectedRevision:p.revision,...fields});
      if(saved?.operationId!==operationId||saved.practiceId!==practiceId||saved.action!==action)throw Error('結果不明');
     }catch(e){if(![400,401,403,404,409].includes(e?.status))unknown=true;await window.SMStageUX.showError(e);}
     finally{busy=false;if(g===generation)await load(practiceId);}
    }
    const toolbar=document.createElement('div');toolbar.className='parking-fields';
    const setting=document.createElement('div');setting.className='native-notice-toggle schedule-inline-toggle';
    const reception=b('','btn-outline',()=>save('set-open',{open:!p.open}));reception.setAttribute('aria-label','受付中フラグ');paintScheduleToggle_(reception,Boolean(p.open));
    setting.append(t('span','受付中フラグ'),reception);
    const allowed=rows.filter(r=>r.x.decision==='allowed');
    const copy=b('許可者コピー','btn-outline',async()=>{
     if(copy.disabled||g!==generation)return;
     try{
      if(!navigator.clipboard?.writeText)throw Error('clipboard_unavailable');
      await navigator.clipboard.writeText(['■駐車場利用',...allowed.map(r=>r.x.name+'さん')].join('\n'));
      if(g===generation){status.className='stage-system-message stage-system-message--success';status.textContent='許可者をコピーしました。';}
     }catch{
      if(g===generation){status.className='stage-system-message stage-system-message--warning';status.textContent='この端末ではコピーできませんでした。';}
     }
    });
    toolbar.append(setting,copy);
    const all=b('全選択','btn-outline',()=>rows.forEach(x=>x.check.checked=true));
    const commit=b('確定','btn-green',()=>save('confirm',{eligibleToken:data.eligibleToken,selectedIds:rows.filter(x=>x.check.checked).map(x=>x.x.participantId)}));
    const revise=b('修正','btn-outline',()=>{editing=true;control();});
    const bar=document.createElement('div');bar.className='schedule-actions';bar.append(all,commit,revise);
    let editing=p.confirmed!==1;
    function control(){
     for(const x of rows)x.check.disabled=busy||unknown||!editing;
     all.hidden=commit.hidden=!editing;revise.hidden=editing;
     for(const e of [reception,all,commit,revise])e.disabled=busy||unknown;
     copy.disabled=busy||unknown||editing||p.confirmed!==1||!allowed.length;
    }
    control();body.append(toolbar,...rows.map(x=>x.label),bar);
    if(!rows.length&&!unknown)status.textContent='現在参加の駐車場希望者はいません。';
   }catch(e){if(g===generation){status.className='stage-system-message stage-system-message--error';status.textContent='駐車場希望を読み込めません。更新してください。';}}
   finally{if(g===generation){select.disabled=selectFixed;refresh.disabled=false;}}
  };

  const panel=$('parkingDialog');
  select.addEventListener('change',()=>{if(!busy)void load(select.value);});
  refresh.addEventListener('click',()=>{if(!busy)void load(currentId);});
  panel.addEventListener('cancel',e=>{if(busy)e.preventDefault();else generation++;});
  closeBtn.addEventListener('click',()=>{if(!busy){generation++;close('parkingDialog');}});
  return {open(id){if(busy)return;if(!panel.open)dialog('parkingDialog');void load(id);}};
}
function renderScheduleMaster_(){
 const list=$('scheduleList');list.replaceChildren();
 if(!SC.rows.length){
  const e=document.createElement('p');e.className='schedule-note stage-system-message stage-system-message--neutral';
  e.setAttribute('role','status');e.setAttribute('aria-live','polite');
  e.textContent='本日以降の開催予定はありません。';list.append(e);return;
 }
 for(const row of SC.rows){
  const card=document.createElement('div');card.className='schedule-card';
  const head=document.createElement('div');head.className='schedule-card-head';
  const title=document.createElement('span');title.textContent='📅 '+scheduleDateLabel_(row.date);
  const status=document.createElement('span');status.textContent=row.enabled?'✔ 確定済':'⏳ 未確定';
  status.style.color=row.enabled?'#2e7d32':'#666';head.append(title,status);
  const details=document.createElement('div');details.className='schedule-card-detail';
  const hours=document.createElement('span');hours.textContent='🕒 '+row.startTime+'-'+row.endTime+
   ' ('+row.hours+'h) '+row.place;
  details.append(hours);
  if(row.remark){const memo=document.createElement('span');memo.textContent='📝 '+row.remark;details.append(memo);}
  const actions=document.createElement('div');actions.className='schedule-card-actions';
  const operations=D1_STANDARD_PATH?document.createElement('div'):actions;if(D1_STANDARD_PATH)operations.className='schedule-card-operation-buttons';
  for(const [action,label,css] of [['edit','修正','btn-outline'],['delete','削除','btn-danger'],['confirm',row.enabled?'確定済':'確定','btn-green']]){
   const btn=document.createElement('button');btn.type='button';btn.textContent=label;btn.className=css;
   const done=D1_STANDARD_PATH&&Date.now()>=scheduleMoment_(row,'endTime');
   btn.disabled=done||row.enabled&&action!=='delete'&&!(D1_STANDARD_PATH&&action==='edit'&&scheduleBeforeStart_(row));
   if(D1_STANDARD_PATH&&((action==='delete'&&S.actor?.scheduleDeleteAvailable!==true)||D1_TRANSPORT?.pending()))btn.disabled=true;
   if(!btn.disabled)btn.addEventListener('click',()=>action==='edit'?openScheduleEditor_(row):confirmScheduleAction_(action,row));
   operations.append(btn);
  }
  card.append(head,details);
  const done=D1_STANDARD_PATH&&Date.now()>=scheduleMoment_(row,'endTime');
  if(D1_STANDARD_PATH&&row.enabled&&row.parkingEnabled===true&&S.actor?.role==='admin'){
   const parking=document.createElement('button');parking.type='button';parking.className='btn-outline schedule-card-parking';parking.textContent='駐車場管理';
   parking.disabled=done||D1_TRANSPORT.pending();parking.addEventListener('click',()=>openScheduleParking_(row));
   const statusRow=document.createElement('div');statusRow.className='schedule-parking-status-row';statusRow.append(parking);
   for(const [actual,on,off,unknown] of [[row.parkingOpen,'受付中','受付終了','受付状況不明'],[row.parkingConfirmed,'確定済','未確定','確定状況不明']]){
    const value=SC.parkingUncertain||D1_TRANSPORT.pending()?undefined:actual;
    const badge=document.createElement('span');const good=on==='確定済'?value===true:value===false;
    badge.className='schedule-parking-status '+(good?'confirmed':'pending');badge.textContent=value===true?on:value===false?off:unknown;statusRow.append(badge);
   }
   details.append(statusRow);
  }
  if(D1_STANDARD_PATH&&!done&&typeof row.participationLocked==='boolean'&&S.actor?.role==='admin'){
   const label=document.createElement('div');label.className='schedule-card-lock native-notice-toggle schedule-inline-toggle';
   const name=document.createElement('span');name.textContent='参加者ロック';
   const input=document.createElement('button');input.type='button';input.className='btn-outline';input.setAttribute('aria-label','参加者ロック');paintScheduleToggle_(input,row.participationLocked);
   input.disabled=D1_TRANSPORT.pending();
   input.addEventListener('click',()=>{
    const participationLocked=!row.participationLocked;
    void guard(async()=>{
     gateEdit();input.disabled=true;
     try{
      const result=await call('/api/schedule/change',{action:'participation-lock',operationId:uuid(),
       practiceId:row.practiceId,expectedVersion:row.version,participationLocked});
      if(result?.participationLocked!==participationLocked)throw Error('参加者ロックの保存結果を確認できません。');
      await loadScheduleMaster_();
      toast(participationLocked?'参加者ロックを設定しました。':'参加者ロックを解除しました。');
     }finally{input.disabled=D1_TRANSPORT.pending();}
    },'参加者ロックを保存しています…');
   });
   label.append(name,input);actions.append(label);
  }
  if(D1_STANDARD_PATH)actions.append(operations);
  card.append(actions);list.append(card);
 }
}
async function loadScheduleMaster_(isCurrent=()=>true){
 if(D1_STANDARD_PATH){$('scheduleAdd').disabled=true;SC.rows=[];renderScheduleMaster_();}
 const d=await call('/api/schedule/list');
 if(!isCurrent())return;
 if(!Array.isArray(d?.schedules)||d.schedules.some(r=>!r?.practiceId||
   !scheduleDateValid_(r.date)||!Number.isSafeInteger(r.version)||typeof r.enabled!=='boolean')){
  throw new Error('練習日程マスタの取得結果を確認できません');
 }
 SC.parkingAvailable=d.parkingAvailable===true||d.schedules.some(p=>typeof p.parkingEnabled==='boolean');
 SC.parkingUncertain=d.parkingPending===true;
 SC.rows=d.schedules.slice().sort((a,b)=>a.date.localeCompare(b.date)||a.startTime.localeCompare(b.startTime));
 renderScheduleMaster_();
 if(D1_STANDARD_PATH)$('scheduleAdd').disabled=D1_TRANSPORT.pending();
}
function openScheduleMaster_(){
 gateEdit();close('manageDialog');
 SC.rows=[];$('scheduleList').textContent='練習日程を読み込んでいます…';
 $('scheduleAdd').disabled=true;
 return readScreen_('scheduleDialog','練習日程マスタを読み込んでいます…',
  isCurrent=>loadScheduleMaster_(isCurrent),
  ()=>$('scheduleAdd').disabled=D1_STANDARD_PATH&&D1_TRANSPORT.pending());
}
function updateScheduleWeekday_(){
 const date=$('scheduleDate').value;
 if(!scheduleDateValid_(date)){$('scheduleWeekday').textContent='';return;}
 syncPayoutWeekday_('scheduleDate','scheduleWeekday');
}
function buildScheduleGui_(row){
 const host=$('scheduleGui');if(!host)return;
 host.replaceChildren();
 const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
 const btn=(text,fn)=>{const e=el('button',text,'btn-outline');e.type='button';e.addEventListener('click',fn);return e;};
 const field=title=>{const f=el('fieldset');f.append(el('legend',title));host.append(f);return f;};
 const pad=n=>String(n).padStart(2,'0');
 const times=field('時間帯'),duration=el('small');duration.setAttribute('aria-live','polite');
 const initial=$('scheduleTimeSlot').value.split(/[～-]/u).map(t=>t.trim().split(':').map(Number));
 if(initial.length!==2||initial.some(t=>t.length!==2||!Number.isInteger(t[0])||!Number.isInteger(t[1])||t[0]<0||t[0]>23||t[1]<0||t[1]>59))throw Error('時間帯を確認してください');
 const allHours=Array.from({length:24},(_,n)=>n),timeSelects=[];
 for(const [index,title] of ['開始時刻','終了時刻'].entries()){
  const line=el('div',undefined,'schedule-card-times');
  line.append(el('span',title));
  for(const [part,label] of ['時','分'].entries()){
   const e=el('select',undefined,'dialog-select');e.id='scheduleGui'+(index?'End':'Start')+(part?'Minute':'Hour');e.setAttribute('aria-label',title+'・'+label);
   const value=initial[index][part],values=part===0?allHours:[...new Set([0,30,value])].sort((a,b)=>a-b);
   for(const n of values)e.append(new Option(pad(n),pad(n)));
   e.value=pad(value);e.addEventListener('change',()=>updateTime(true));line.append(e);timeSelects.push(e);
   if(part===0)line.append(el('span',':'));
  }
  times.append(line);
 }
 times.append(duration);
 const hours=field('時間区分'),hoursGrid=el('div',undefined,'schedule-card-options');hours.append(hoursGrid);
 const hourButtons=[2,3,4].map(n=>{const b=btn(n+'時間',()=>{ $('scheduleHours').value=String(n);paintHours(); });hoursGrid.append(b);return [n,b];});
 function paintHours(){for(const [n,b] of hourButtons)b.setAttribute('aria-pressed',String($('scheduleHours').value===String(n)));}
 function updateTime(changed){
  const [ah,am,bh,bm]=timeSelects.map(x=>x.value),mins=60*(Number(bh)-Number(ah))+Number(bm)-Number(am);
  const legacyOk=([h,m],old)=>['00','30'].includes(m)||Number(h)===old[0]&&Number(m)===old[1];
  const valid=mins>0&&legacyOk([ah,am],initial[0])&&legacyOk([bh,bm],initial[1]);
  $('scheduleTimeSlot').value=ah+':'+am+'-'+bh+':'+bm;
  $('scheduleEditSubmit').disabled=!valid;
  duration.hidden=valid;duration.textContent=valid?'':'開始・終了時刻を確認してください。';
  if(changed&&valid)$('scheduleHours').value=String(Math.max(2,Math.min(4,Math.ceil(mins/60))));
  paintHours();
 }
 updateTime(false);
 const venues=field('開催場所'),venueGrid=el('div',undefined,'schedule-card-options schedule-card-venues'),other=el('input',undefined,'dialog-input');
 other.id='scheduleOtherPlace';other.type='text';other.maxLength=100;other.setAttribute('aria-label','その他の開催場所');other.placeholder='会場名を入力';
 const select=$('schedulePlace'),fixed=Array.from(select.options).filter(o=>o.dataset.custom!=='1').map(o=>o.value);
 other.value=fixed.includes(select.value)?'':select.value;
 let otherSelected=!fixed.includes(select.value);
 const venueButtons=[...fixed,'その他'].map(value=>{
  const isOther=value==='その他',button=btn(value,()=>{otherSelected=isOther;if(!isOther)select.value=value;paintVenue();});
  venueGrid.append(button);return {value,isOther,button};
 });
 function paintVenue(){
  other.hidden=!otherSelected;other.required=otherSelected;other.disabled=!otherSelected;
  for(const {value,isOther,button} of venueButtons)button.setAttribute('aria-pressed',String(isOther?otherSelected:!otherSelected&&select.value===value));
 }
 venues.append(venueGrid,other);paintVenue();
}
function openScheduleEditor_(row=null){
 if(D1_STANDARD_PATH&&(!D1_TRANSPORT||D1_TRANSPORT.pending()||row?.enabled&&(!scheduleBeforeStart_(row)||S.actor?.role!=='admin')))return;
 SC.editing=row;
 $('scheduleEditTitle').textContent=row?'日程の修正':'日程の追加';
 $('scheduleDate').min=today();
 $('scheduleDate').value=row?.date||today();
 $('scheduleDate').disabled=Boolean(D1_STANDARD_PATH&&row?.enabled);
 updateScheduleWeekday_();
 $('scheduleTimeSlot').value=row?row.startTime+'-'+row.endTime:'9:00-13:00';
 $('scheduleHours').value=String(row?.hours||4);
 const place=$('schedulePlace');
 for(const option of Array.from(place.options))if(option.dataset.custom==='1')option.remove();
 if(row?.place&&!Array.from(place.options).some(option=>option.value===row.place)){
  const custom=new Option(row.place,row.place);custom.dataset.custom='1';place.add(custom);
 }
 place.value=row?.place||'曽谷公民館';$('scheduleRemark').value=row?.remark||'';
 buildScheduleGui_(row);
 const parking=$('scheduleParkingEnabled');
 if(parking){
  paintScheduleToggle_(parking,row?.parkingEnabled===true);
  parking.onclick=()=>paintScheduleToggle_(parking,parking.getAttribute('aria-pressed')!=='true');
  $('scheduleParkingLabel').hidden=!D1_STANDARD_PATH||S.actor?.role!=='admin'||!(typeof row?.parkingEnabled==='boolean'||!row&&SC.parkingAvailable===true);
 }
 dialog('scheduleEditDialog');
}
async function saveScheduleMaster_(event){
 event.preventDefault();
 const original=SC.editing;
 await guard(async()=>{
  gateEdit();
  const data=scheduleFormPayload_(),id=original?.practiceId||('PR-'+uuid());
  const parking=$('scheduleParkingEnabled');
  const parkingEnabled=parking?.getAttribute('aria-pressed')==='true';
  if(D1_STANDARD_PATH&&original?.enabled&&original.place!==data.place&&!window.confirm('開催場所を変更します。駐車場の希望・許可は維持されるため、変更後に駐車場管理を見直してください。'))return;
  if(D1_STANDARD_PATH&&parking&&!$('scheduleParkingLabel').hidden&&(parkingEnabled!==Boolean(original?.parkingEnabled))){
   if(original?.parkingEnabled===true&&!parkingEnabled&&!window.confirm('駐車場の希望・許可を無効にします。よろしいですか？'))return;
   data.parkingEnabled=parkingEnabled;
  }
  const result=await call('/api/schedule/change',{operationId:uuid(),action:original?'edit':'add',
   practiceId:id,expectedVersion:original?.version??0,...data});
  if(result?.practiceId!==id||result.action!==(original?'edit':'add')||
     result.version!==(original?original.version+1:1))
    throw new Error('保存結果を確認できません。最新の日程を読み直してください');
  close('scheduleEditDialog');SC.editing=null;
  await loadScheduleMaster_();
  toast(original?'日程を修正しました':'日程を追加しました');
 },'日程を保存しています…');
}
async function confirmScheduleAction_(action,row){
 let deletePreviewToken=null;
 let description=scheduleDateLabel_(row.date)+'　'+row.place+'\n日程を確定しますか？';
 if(action==='delete'){
  let preview=null;
  await guard(async()=>{
   preview=await call('/api/schedule/delete-preview',{practiceId:row.practiceId,
     expectedVersion:row.version});
   if(preview?.practiceId!==row.practiceId||preview?.version!==row.version||
     preview.canDelete!==true||!preview.counts)
    throw new Error('削除内容が変わりました。日程を更新してください');
  },'関連データを確認しています…');
  if(!preview)return;
  if(D1_STANDARD_PATH){if(!/^[a-f0-9]{64}$/.test(preview.previewToken||'')){await window.SMStageUX.showError(new Error('削除内容を確認できません。'));return;}deletePreviewToken=preview.previewToken;}
  const counts=preview.counts,group=n=>Number(counts[n]||0);
  const match=group('試合セッション')+group('試合版管理')+group('試合操作履歴');
  description=scheduleDateLabel_(row.date)+'　'+row.place+
    '\n参加'+group('出欠回答')+'件／集金'+group('集金記録')+
    '件／収支'+group('全体収支管理表')+'件／現金'+group('現金確認記録')+
    '件／試合'+match+'件／QR'+group('閲覧リンク')+
    '件も削除します。\n復旧用の記録は残します。削除しますか？';
 }
 SC.action={action,row,...(D1_STANDARD_PATH&&action==='delete'?{previewToken:deletePreviewToken}:{})};
 $('scheduleActionTitle').textContent=action==='delete'?'【日程の削除】':'【日程の確定】';
 $('scheduleActionText').textContent=description;
 $('scheduleActionSubmit').textContent=action==='delete'?'削除する':'確定する';
 $('scheduleActionSubmit').className=action==='delete'?'btn-danger':'btn-green';
 dialog('scheduleActionDialog');
}
async function executeScheduleAction_(){
 const target=SC.action;close('scheduleActionDialog');if(!target)return;
 await guard(async()=>{
  gateEdit();const {action,row}=target;
  const result=await call('/api/schedule/change',{operationId:uuid(),action,
    practiceId:row.practiceId,expectedVersion:row.version,...(D1_STANDARD_PATH&&action==='delete'?{previewToken:target.previewToken}:{})});
  if(result?.practiceId!==row.practiceId||result.action!==action||
     result.version!==row.version+1)
    throw new Error('操作結果を確認できません。最新の日程を読み直してください');
  SC.action=null;await loadScheduleMaster_();
  if(action==='delete'&&S.practiceId===row.practiceId)S.practiceId='';
  if((!D1_STANDARD_PATH||S.actor?.collectionAvailable)&&(action==='confirm'||action==='delete'))await reload(true);
  toast(action==='delete'?'日程と関連データを削除しました':'日程を確定しました');
 },'日程を更新しています…');
}


// v0.16.38b: proxy visitor registration uses the same authenticated LIFF.
// Only the registrar's member ID from GAS is saved; visitors never log in.
const VIS={practices:[],draft:null,unknownResult:false};
function validateVisitorPractices_(value){
 if(!Array.isArray(value?.practices)||value.practices.some(p=>!p?.practiceId||
  !scheduleDateValid_(p.date)||p.date<today()||!p.enabled||
  typeof p.place!=='string'||typeof p.startTime!=='string'||typeof p.endTime!=='string'))
  throw new Error('参加登録できる日程を確認できません');
 return value.practices.slice().sort((a,b)=>a.date.localeCompare(b.date)||a.startTime.localeCompare(b.startTime));
}
function renderVisitorPracticeOptions_(){
 const select=$('visitorPractice'),rows=VIS.practices,chosen=select.value;
 select.replaceChildren(...rows.map(p=>new Option(
  window.SMDate.practiceLabel(p),p.practiceId)));
 const preferred=rows.find(p=>p.practiceId===chosen)||rows[0];
 if(preferred)select.value=preferred.practiceId;
 $('visitorSubmit').disabled=!preferred;
 $('visitorStatus').textContent=preferred?'':'受付中の練習日程がありません';
}
function openVisitorForm_(){
 if(!D1_STANDARD_PATH)gateEdit();else if(!S.actor?.participationAvailable)throw Error('利用権限を確認できません');close('manageDialog');
 VIS.practices=[];VIS.draft=null;VIS.unknownResult=false;
 $('visitorMinePractice').replaceChildren(new Option('',''));
 $('visitorMinePractice').value='';$('visitorMinePractice').disabled=true;
 $('visitorPractice').value='';
 $('visitorNewFormSection').open=false;
 $('visitorName').value='';$('visitorKana').value='';$('visitorMemo').value='';
 $('visitorSubmit').disabled=true;
 $('visitorPractice').replaceChildren(new Option('',''));
 $('visitorMineCards').textContent='申請状況を読み込んでいます…';
 return readScreen_('visitorDialog','開催日とビジター申請状況を読み込んでいます…',
  async isCurrent=>{
   const [response]=await Promise.all([
    call('/api/visitor/practices'),window.SMVisitor.loadMine(isCurrent)]);
   if(!isCurrent())return;
   VIS.practices=validateVisitorPractices_(response);
   renderVisitorPracticeOptions_();
  });
}
function visitorFormDraft_(){
 const practiceId=$('visitorPractice').value,practice=VIS.practices.find(p=>p.practiceId===practiceId);
 const name=$('visitorName').value.normalize('NFKC').replace(/[\s\u3000]+/g,'');
 const nameKana=$('visitorKana').value.normalize('NFKC').replace(/[\s\u3000]+/g,'');
 const memo=$('visitorMemo').value.trim();
 if(!practice||practice.date<today())throw new Error('参加希望日を選択してください');
 if(!name||name.length>60||/^[=+@]/.test(name)||nameKana.length>100||memo.length>200)
  throw new Error('お名前・カナ・備考を確認してください');
 return {practiceId,name,nameKana,memo,practice};
}
async function confirmVisitorForm_(e){
 e.preventDefault();
 try{
  if(VIS.unknownResult)throw new Error('前回の登録結果が不明です。画面を開き直して確認してください');
  const d=visitorFormDraft_();VIS.draft=d;
  $('visitorConfirmText').textContent=window.SMDate.date(d.practice.date)+' '+d.name+
   'さんをビジター登録申請しますか？ 管理者が承認するまで参加者一覧には表示されません。';
  dialog('visitorConfirmDialog');
 }catch(e){await window.SMStageUX.showError(e);}
}
async function registerVisitor_(){
 const d=VIS.draft;close('visitorConfirmDialog');if(!d)return;
 await guard(async()=>{
  if(VIS.unknownResult)throw new Error('登録結果が不明です。申請状況を更新して確認してください。');
  const requestId='VR-'+uuid(),participantId='PV-'+uuid();
  let result;
  try{
   result=await call('/api/visitor/request',{
    operationId:uuid(),requestId,participantId,
    practiceId:d.practiceId,name:d.name,nameKana:d.nameKana,memo:d.memo
   });
  }catch(error){
   if(!Number.isInteger(error?.status)||error.status>=500){
    VIS.unknownResult=true;$('visitorSubmit').disabled=true;
   }
   throw error;
  }
  if(result?.requestId!==requestId||result.participantId!==participantId||
     result.practiceId!==d.practiceId||result.status!=='pending'||result.version!==0){
   VIS.unknownResult=true;$('visitorSubmit').disabled=true;
   throw new Error('申請結果が不明です。申請状況を更新して確認してください。');
  }
  VIS.draft=null;
  $('visitorName').value='';$('visitorKana').value='';$('visitorMemo').value='';
  // Keep the integrated screen open: the newly submitted request must be
  // visible ABOVE the next empty registration form.
  try{
   // Keep a newly sent request visible even when its date is not nearest.
   $('visitorMinePractice').value=d.practiceId;
   await window.SMVisitor.loadMine();$('visitorNewFormSection').open=false;
  }
  catch(_){
   $('visitorStatus').textContent='申請は受け付けられました。申請状況を「更新」で確認してください。';
  }
  toast(d.name+'さんのビジター申請を受け付けました');
 },'ビジターの登録申請を送信しています…');
}


// v0.16.45: authenticated personal LINE attendance, never visitor proxy.
// Every successful send is dated on the GAS server via 操作履歴.
const AT={practices:[],answers:[],selected:'',uncertain:false};
function memberAttendanceSelected_(){
 return AT.answers.find(a=>a.practiceId===AT.selected)||null;
}
function renderMemberAttendance_(){
 const select=$('attendancePractice'),previous=AT.selected;
 select.replaceChildren(...AT.practices.map(p=>new Option(
  window.SMDate.date(p.date)+'　'+(p.place||'開催場所未登録')+
  '　'+p.startTime+'～'+p.endTime,p.practiceId)));
 AT.selected=AT.practices.some(p=>p.practiceId===previous)?previous:
   (AT.practices[0]?.practiceId||'');
 select.value=AT.selected;
 const response=memberAttendanceSelected_();
 $('attendanceAttending').value=response?.attending===false?'absent':'attend';
 $('attendanceMemo').value=response?.memo||'';
 const first=response?.reportedAt?window.SMDate.dateTimeJst(response.reportedAt,false):'未記録';
 const latest=response?.lastReportedAt?window.SMDate.dateTimeJst(response.lastReportedAt,false):'未記録';
 $('attendanceLastDate').textContent='初回参加連絡：'+first+
   (first!==latest?'　最終連絡：'+latest:'');
 const message=$('attendanceNotice');
 message.textContent=AT.uncertain?'送信結果が不明です。「更新」で最新の連絡を確認してください':
  !AT.practices.length?'受付中の練習日程がありません':
  response?.locked?'この日程は対戦表作成済み、または収支確定済みです':'';
 message.hidden=!message.textContent;
 $('attendanceSave').disabled=AT.uncertain||!response||response.locked;
}
async function loadMemberAttendance_(isCurrent=()=>true){
 const result=await call('/api/attendance/mine');
 if(!isCurrent())return;
 if(!result||!Array.isArray(result.practices)||!Array.isArray(result.answers))
  throw new Error('参加連絡の取得結果を確認できません');
 const unique=new Set();
 for(const row of result.answers){
  if(!row.practiceId||unique.has(row.practiceId)||typeof row.attending!=='boolean'||
   typeof row.locked!=='boolean')
   throw new Error('参加連絡の版番号または日程を確認できません');
  unique.add(row.practiceId);
 }
 AT.practices=result.practices;AT.answers=result.answers;AT.uncertain=false;
 renderMemberAttendance_();
}
function openMemberAttendance_(){
 close('manageDialog');
 AT.practices=[];AT.answers=[];AT.uncertain=true;
 $('attendancePractice').replaceChildren(new Option('',''));
 $('attendanceSave').disabled=true;
 return readScreen_('attendanceDialog','本人の参加連絡を読み込んでいます…',
  isCurrent=>loadMemberAttendance_(isCurrent));
}
async function saveMemberAttendance_(event){
 event.preventDefault();
 const selected=memberAttendanceSelected_();
 if(!selected||selected.locked||AT.uncertain)return;
 await guard(async()=>{
  const request={operationId:uuid(),practiceId:AT.selected,
   attending:$('attendanceAttending').value==='attend',
   memo:$('attendanceMemo').value.trim(),expectedVersion:selected.version};
  if(request.memo.length>200||/[\u0000-\u001f]/.test(request.memo))
   throw new Error('備考を確認してください');
  let result;
  try{result=await call('/api/attendance/submit',request);}
  catch(error){AT.uncertain=true;renderMemberAttendance_();throw error;}
  if(result?.practiceId!==request.practiceId||
   result?.participantId!==S.actor?.memberId||
   typeof result.reportedAt!=='string'||!Number.isSafeInteger(result.version)){
   AT.uncertain=true;renderMemberAttendance_();
   throw new Error('保存結果が不明です。「更新」で確認してください');
  }
  try{await loadMemberAttendance_();}
  catch(error){AT.uncertain=true;renderMemberAttendance_();throw error;}
  if(S.overview&&S.practiceId===request.practiceId)await reload(true);
  toast('参加連絡を送信しました');
 },'参加連絡を保存しています…');
}

// v0.16.38d: legacy participant roster/edit/delete, keyed only by fixed IDs.
// v0.16.43: stable member identity is read-only in participant edits.
// Unlinked LINE subject is shown explicitly; visitor identities remain separately editable.
const PM={practices:[],practiceId:'',people:[],editing:null,deleting:null,
  matchLocked:false,financeLocked:false,uncertain:false};
const PM_CATEGORIES={member:'メンバー',visitor:'ビジター',student:'学生',
 duty:'当番担当',shuttle:'シャトル担当'};
function participantDates_(){
 const sel=$('participantPractice'),previous=PM.practiceId;
 const upcoming=PM.practices.filter(p=>p.date>=today());
 const options=PM.practices.map(p=>new Option(
   window.SMDate.practiceLabel(p),p.practiceId));
 if(!options.length)options.unshift(new Option('未確定の練習日がありません',''));
 else if(!upcoming.length)options.unshift(new Option('日程を選択してください',''));
 sel.replaceChildren(...options);
 const selected=PM.practices.find(p=>p.practiceId===previous)||upcoming[0];
 sel.value=selected?.practiceId||'';
}
function isVisitorParticipant_(p){
 return p?.category==='visitor'||/^PV-/.test(String(p?.participantId||''));
}
function renderParticipantManager_(){
 const list=$('participantCards');list.replaceChildren();
 const blocked=PM.matchLocked||PM.financeLocked||PM.uncertain;
 const notice=$('participantNotice');
 notice.textContent=PM.matchLocked?'対戦表がある日程は修正・削除できません':
  PM.financeLocked?'収支確定済みのため修正・削除できません':
  PM.uncertain?'保存結果が不明です。更新してから操作してください':'';
 notice.hidden=!notice.textContent;
 if(!PM.people.length){
  const empty=document.createElement('p');empty.className='schedule-note stage-system-message stage-system-message--neutral';
  empty.setAttribute('role','status');empty.setAttribute('aria-live','polite');
  empty.textContent='この開催日の回答データはありません。';
  list.append(empty);return;
 }
 for(const p of PM.people){
  // Shared v7 card: name/status header, details and memo on the left,
  // edit/delete actions bottom-aligned on the right (all participant types).
  // Use textContent, never innerHTML with user-supplied names/notes.
  const card=document.createElement('div');card.className='participant-card-item';
  const head=document.createElement('div');head.className='participant-card-title';
  const person=document.createElement('span');person.className='participant-card-person';
  const name=document.createElement('span');name.className='participant-card-name';
  name.textContent='👤 '+p.name;
  const category=document.createElement('span');category.className='participant-card-category';
  category.textContent=PM_CATEGORIES[p.category]||p.category;
  person.append(name,category);
  const attending=document.createElement('span');
  attending.className='participant-card-attendance '+(p.attending?'is-attending':'is-absent');
  attending.textContent=p.attending?'参加':'欠席';
  head.append(person,attending);
  const content=document.createElement('div');content.className='participant-card-content';
  const info=document.createElement('div');info.className='participant-card-info';
  const details=document.createElement('div');details.className='participant-card-details';
  // Only participation dates and optional remarks are visible in this list.
  // Identity tokens must not appear in member or visitor cards.
  const displayDate=raw=>{
   if(!raw)return '未記録';
   const value=window.SMDate.dateTimeJst(raw,false);
   return /^\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}$/.test(value)?value:'未記録';
  };
  const registered=document.createElement('span');
  registered.textContent='📅 登録日：'+displayDate(p.registeredAt);
  details.append(registered);
  const updated=document.createElement('span');
  updated.textContent='🕒 更新日：'+
   (!p.updatedAt?'未記録':p.updatedAt===p.registeredAt?'未更新':displayDate(p.updatedAt));
  details.append(updated);
  info.append(details);
  if(p.memo){
   const note=document.createElement('div');note.className='participant-card-memo';
   note.textContent='📝 '+p.memo;info.append(note);
  }
  const actions=document.createElement('div');actions.className='participant-card-buttons';
  for(const [action,label,style] of [
    ['edit','修正','participant-btn-edit'],
    ['delete','削除','participant-btn-delete']
  ]){
   const btn=document.createElement('button');btn.type='button';btn.className=style;
   btn.textContent=label;
   btn.disabled=blocked||(action==='delete'&&isVisitorParticipant_(p));
   if(action==='delete'&&isVisitorParticipant_(p))
    btn.title='ビジターの削除は管理者のビジター管理から却下してください';
   if(!btn.disabled)btn.addEventListener('click',()=>action==='edit'?
     openParticipantEditor_(p):confirmParticipantDelete_(p));
   actions.append(btn);
  }
  content.append(info,actions);card.append(head,content);list.append(card);
 }
}
async function loadParticipants_(isCurrent=()=>true){
 const selected=PM.practiceId;
 let answer=await call('/api/participant/list',{practiceId:selected});
 if(!isCurrent())return;
 // Keep the participant picker identical to collection: all unconfirmed
 // dates (including past), plus a confirmed practice only on today's date.
 // Confirmed-day read access never removes financeLocked server protection.
 const confirmedIds=new Set(answer?.confirmedPracticeIds||[]);
 const selectable=(answer?.practices||[])
  .filter(p=>p?.practiceId&&(!confirmedIds.has(p.practiceId)||p.date===today()))
  .sort((a,b)=>a.date.localeCompare(b.date)||
   String(a.startTime||'').localeCompare(String(b.startTime||''))||
   String(a.practiceId).localeCompare(String(b.practiceId)));
 const upcoming=selectable.filter(p=>p.date>=today());
 const target=selectable.some(p=>p.practiceId===selected)?selected:
  (upcoming[0]?.practiceId||'');
 if(target&&answer.practiceId!==target)
  answer=await call('/api/participant/list',{practiceId:target});
 if(!isCurrent())return;
 if(!Array.isArray(answer?.practices)||!Array.isArray(answer?.participants)||
  typeof answer.practiceId!=='string'||typeof answer.financeLocked!=='boolean'||
  typeof answer.matchLocked!=='boolean')throw new Error('参加者一覧の取得結果を確認できません');
 const unique=new Set();
 for(const p of answer.participants){
  if(!p.participantId||unique.has(p.participantId)||typeof p.name!=='string'||
     typeof p.attending!=='boolean'||!Number.isSafeInteger(p.version)||p.version<0)
   throw new Error('参加者一覧のIDまたは版番号が不正です');
  unique.add(p.participantId);
 }
 PM.practices=selectable;PM.practiceId=target;PM.people=target?answer.participants:[];
 PM.financeLocked=!target||answer.financeLocked||answer.readOnly===true;
 PM.matchLocked=!target||answer.matchLocked;PM.uncertain=false;
 participantDates_();$('participantPractice').value=PM.practiceId;
 renderParticipantManager_();
}
function openParticipantManager_(){
 // Opening the screen always defaults to the nearest selectable date today
 // or later. A manually selected past open date remains selectable afterward.
 const confirmedIds=new Set(S.overview?.confirmedPracticeIds||[]);
 const candidates=(S.overview?.practices||[])
  .filter(p=>p?.practiceId&&p.date>=today()&&
   (!confirmedIds.has(p.practiceId)||p.date===today()))
  .sort((a,b)=>a.date.localeCompare(b.date)||
   String(a.startTime||'').localeCompare(String(b.startTime||''))||
   String(a.practiceId).localeCompare(String(b.practiceId)));
 PM.practiceId=candidates[0]?.practiceId||'';
 gateEdit();close('manageDialog');
 PM.people=[];PM.practices=[];PM.financeLocked=true;PM.matchLocked=true;PM.uncertain=true;
 $('participantCards').textContent='参加者を読み込んでいます…';
 $('participantPractice').replaceChildren(new Option('',''));
 $('participantPractice').disabled=true;
 return readScreen_('participantDialog','参加者一覧を読み込んでいます…',
  isCurrent=>loadParticipants_(isCurrent),
  ()=>$('participantPractice').disabled=false);
}
function switchParticipantDate_(){
 PM.practiceId=$('participantPractice').value;
 $('participantCards').textContent='参加者を読み込んでいます…';
 return readScreen_('participantDialog','選択した日の参加者を読み込んでいます…',
  isCurrent=>loadParticipants_(isCurrent));
}
function openParticipantEditor_(p){
 if(PM.uncertain||PM.financeLocked||PM.matchLocked)return;
 PM.editing=p;
 const isVisitor=p.category==='visitor';
 $('participantVisitorIdentity').hidden=!isVisitor;
 $('participantMemberIdentity').hidden=isVisitor;
 $('participantMemberName').textContent=p.name;
 $('participantMemberKana').textContent=p.nameKana||'未登録';
 $('participantName').value=isVisitor?p.name:'';
 $('participantKana').value=isVisitor?(p.nameKana||''):'';
 $('participantAttendance').value=p.attending?'attend':'absent';
 const visitorOption=$('participantCategoryVisitor');
 visitorOption.hidden=!isVisitor;visitorOption.disabled=!isVisitor;
 $('participantCategory').value=p.category;
 $('participantCategory').disabled=isVisitor;
 $('participantMemo').value=p.memo||'';
 dialog('participantEditDialog');
}
function participantEditData_(){
 const p=PM.editing;
 if(!p)throw new Error('修正対象が見つかりません');
 const isVisitor=p.category==='visitor';
 const name=isVisitor?$('participantName').value.normalize('NFKC').replace(/[\s\u3000]+/g,''):p.name;
 const nameKana=isVisitor?$('participantKana').value.normalize('NFKC').replace(/[\s\u3000]+/g,''):(p.nameKana||'');
 const category=$('participantCategory').value;
 const memo=$('participantMemo').value.trim();
 if((category==='visitor')!==isVisitor)
  throw new Error('ビジターへの変更はできません。ビジター申請を使用してください');
 if(!name||name.length>60||nameKana.length>100||!PM_CATEGORIES[category]||
    memo.length>200||/^[=+@]/.test(name)||/^[=+@]/.test(nameKana))
  throw new Error('お名前・区分・備考を確認してください');
 return {practiceId:p.practiceId,participantId:p.participantId,
  action:'edit',expectedVersion:p.version,name,nameKana,
  category,attending:$('participantAttendance').value==='attend',memo};
}
async function saveParticipantEdit_(event){
 event.preventDefault();
 if(PM.uncertain)return;
 await guard(async()=>{
  gateEdit();const data=participantEditData_();
  let updated;
  try{updated=await call('/api/participant/change',{operationId:uuid(),...data});}
  catch(error){PM.uncertain=true;renderParticipantManager_();throw error;}
  if(updated?.participantId!==data.participantId||updated?.practiceId!==data.practiceId||
     updated?.action!=='edit'||updated?.version!==data.expectedVersion+1){
   PM.uncertain=true;renderParticipantManager_();
   throw new Error('修正結果が不明です。更新してから確認してください');
  }
  close('participantEditDialog');PM.editing=null;
  await loadParticipants_();
  if((!D1_STANDARD_PATH||S.actor?.collectionAvailable)&&S.practiceId===data.practiceId)await reload(true);
  toast('参加者を修正しました');
 },'参加者情報を保存しています…');
}
function confirmParticipantDelete_(p){
 if(PM.uncertain||PM.financeLocked||PM.matchLocked||isVisitorParticipant_(p))return;
 PM.deleting=p;
 $('participantDeleteText').textContent=p.name+'さんの回答行を本当に削除しますか？'+
  (p.collectionCompleted?'集金・帳簿残金も更新されます。':'');
 dialog('participantDeleteDialog');
}
async function deleteParticipant_(){
 const p=PM.deleting;close('participantDeleteDialog');
 if(!p||PM.uncertain||isVisitorParticipant_(p))return;
 await guard(async()=>{
  gateEdit();
  let updated;
  try{
   updated=await call('/api/participant/change',{operationId:uuid(),
    action:'delete',practiceId:p.practiceId,participantId:p.participantId,
    expectedVersion:p.version});
  }catch(error){PM.uncertain=true;renderParticipantManager_();throw error;}
  if(updated?.participantId!==p.participantId||updated?.practiceId!==p.practiceId||
     updated?.action!=='delete'||updated?.version!==p.version+1){
   PM.uncertain=true;renderParticipantManager_();
   throw new Error('削除結果が不明です。更新してから確認してください');
  }
  PM.deleting=null;await loadParticipants_();
  if((!D1_STANDARD_PATH||S.actor?.collectionAvailable)&&S.practiceId===p.practiceId)await reload(true);
  toast('参加者の回答を削除しました');
 },'参加者の回答を削除しています…');
}

function bind(){
 $('date').addEventListener('change',async()=>{
  S.practiceId=$('date').value;
  $('refresh').disabled=true; // a foreground date change also owns a read
  try{await guard(()=>reload(false),'開催日を読み込んでいます…');}
  finally{syncPaymentControls();}
 });
 $('refresh').addEventListener('click',async()=>{
  if($('refresh').disabled)return;
  $('refresh').disabled=true;
  try{
   await guard(async()=>{
    // An explicit/manual refresh retains the existing full-screen safety lock.
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    await reload(true);
   },'データを更新しています…');
  }finally{
   syncPaymentControls();
  }
 });
 $('categoryDialog').addEventListener('close',()=>{S.modalTarget=null;});$('cancelCategory').addEventListener('click',()=>close('categoryDialog'));$('saveCategory').addEventListener('click',saveCategory);
 $('adjustment').addEventListener('change',()=>saveAmount('adjustment'));$('expense').addEventListener('change',()=>saveAmount('expense'));
 $('receiptBtn').addEventListener('click',()=>{if(!S.overview?.ledger||S.overview.ledger.status==='confirmed')return toast('領収書を登録できる未確定の収支行がありません');$('homeReceipt').click();});
 $('homeReceipt').addEventListener('change',()=>guard(async()=>{const file=$('homeReceipt').files?.[0];if(!file)return;gateEdit();
  try{const row=S.overview?.ledger;await uploadReceipt_(file,row);toast('領収書を登録しました');await reload(true);}
  finally{$('homeReceipt').value='';}
 },'領収書をアップロードしています…'));
 $('homeReceiptView').addEventListener('click',()=>viewReceipt_(S.overview.ledger.rowId));
 $('ledgerViewReceipt').addEventListener('click',()=>viewReceipt_(S.ledgerRow.rowId));
 $('receiptPreviewClose').addEventListener('click',()=>close('receiptPreviewDialog'));
 $('receiptPreviewDialog').addEventListener('close',clearReceiptPreview_);
 $('confirm').addEventListener('click',()=>{if(!S.overview?.ledger)return;ledgerAction('confirm',S.overview.ledger);});
 $('reimbursementBtn').addEventListener('click',()=>{$('payoutDate').value=today();syncPayoutWeekday_('payoutDate','payoutWeekday');$('reimbursementReceipt').value='';$('reimbursementReceipt').disabled=S.actor?.ledgerAvailable===true;dialog('reimbursementDialog');});
 $('payoutDate').addEventListener('change',()=>syncPayoutWeekday_('payoutDate','payoutWeekday'));
 $('ledgerPayoutDate').addEventListener('change',()=>syncPayoutWeekday_('ledgerPayoutDate','ledgerPayoutWeekday'));
 $('cancelReimbursement').addEventListener('click',()=>close('reimbursementDialog'));$('reimbursementForm').addEventListener('submit',submitReimbursement);
 $('manageBtn').addEventListener('click',()=>dialog('manageDialog'));$('closeManage').addEventListener('click',()=>close('manageDialog'));$('openLedger').addEventListener('click',openLedger);
 prepareCashDenominations();
 $('cashCounter').addEventListener('click',openCash);
 $('cashReset').addEventListener('click',()=>dialog('cashResetDialog'));
 $('cashResetCancel').addEventListener('click',()=>close('cashResetDialog'));
 $('cashResetConfirm').addEventListener('click',()=>{close('cashResetDialog');resetCashCounts();});
 $('cashSave').addEventListener('click',showCashSaveConfirm);
 $('cashSaveCancel').addEventListener('click',()=>close('cashSaveDialog'));
 $('cashSaveConfirm').addEventListener('click',saveCashAudit);
 $('cashClose').addEventListener('click',()=>{cashSnapshot=null;close('cashDialog');});

 $('manageSchedules').addEventListener('click',openScheduleMaster_);
 if($('manageParking'))$('manageParking').addEventListener('click',()=>{
  if(!D1_STANDARD_PATH||S.actor?.role!=='admin')return;
  close('manageDialog');openScheduleParking_();
 });

 $('scheduleDate').addEventListener('change',updateScheduleWeekday_);
 $('scheduleDate').addEventListener('input',updateScheduleWeekday_);
 $('scheduleAdd').addEventListener('click',()=>openScheduleEditor_());
 $('scheduleClose').addEventListener('click',()=>close('scheduleDialog'));
 $('scheduleReload').addEventListener('click',()=>readScreen_('scheduleDialog','練習日程を更新しています…',
 isCurrent=>loadScheduleMaster_(isCurrent)));
 $('scheduleEditCancel').addEventListener('click',()=>close('scheduleEditDialog'));
 $('scheduleEditForm').addEventListener('submit',saveScheduleMaster_);
 $('scheduleActionCancel').addEventListener('click',()=>close('scheduleActionDialog'));
 $('scheduleActionSubmit').addEventListener('click',executeScheduleAction_);
 $('managePeople').addEventListener('click',openParticipantManager_);
 $('memberAttendanceStart').addEventListener('click',openMemberAttendance_);
 $('manageAttendance').addEventListener('click',openMemberAttendance_);
 $('attendancePractice').addEventListener('change',()=>{
  AT.selected=$('attendancePractice').value;renderMemberAttendance_();
 });
 $('attendanceReload').addEventListener('click',()=>readScreen_('attendanceDialog',
 '本人の参加連絡を更新しています…',isCurrent=>loadMemberAttendance_(isCurrent)));
 $('attendanceForm').addEventListener('submit',saveMemberAttendance_);
 $('attendanceCancel').addEventListener('click',()=>close('attendanceDialog'));
 $('participantPractice').addEventListener('change',switchParticipantDate_);

 $('participantReload').addEventListener('click',()=>readScreen_('participantDialog','参加者を更新しています…',
 isCurrent=>loadParticipants_(isCurrent)));
 $('participantClose').addEventListener('click',()=>close('participantDialog'));
 $('participantEditCancel').addEventListener('click',()=>close('participantEditDialog'));
 $('participantEditForm').addEventListener('submit',saveParticipantEdit_);
 $('participantDeleteCancel').addEventListener('click',()=>close('participantDeleteDialog'));
 $('participantDeleteConfirm').addEventListener('click',deleteParticipant_);
 $('visitorRegisterMenu').addEventListener('click',openVisitorForm_);
 $('visitorMemberStart').addEventListener('click',openVisitorForm_);
 $('visitorCancel').addEventListener('click',()=>close('visitorDialog'));
 $('visitorForm').addEventListener('submit',confirmVisitorForm_);
 $('visitorConfirmCancel').addEventListener('click',()=>close('visitorConfirmDialog'));
 $('visitorConfirmSave').addEventListener('click',registerVisitor_);
 $('ledgerMonth').addEventListener('change',()=>readLedgerScreen_(true));$('prevMonth').addEventListener('click',()=>shiftMonth(-1));$('nextMonth').addEventListener('click',()=>shiftMonth(1));
 $('closeLedger').addEventListener('click',()=>close('ledgerDialog'));$('newLedgerRow').addEventListener('click',()=>openEditor());
 $('ledgerKind').addEventListener('change',updateEditorKind);
 $('ledgerEditDate').addEventListener('change',()=>syncPayoutWeekday_('ledgerEditDate','ledgerEditWeekday'));
 $('ledgerEditDate').addEventListener('input',()=>syncPayoutWeekday_('ledgerEditDate','ledgerEditWeekday'));
 $('ledgerEditIncome').addEventListener('input',updateLedgerAmountValidity_);
 $('ledgerEditExpense').addEventListener('input',updateLedgerAmountValidity_);
 $('cancelLedgerEdit').addEventListener('click',()=>close('ledgerEditDialog'));$('ledgerEditForm').addEventListener('submit',submitEditor);
 $('cancelConfirmAction').addEventListener('click',()=>close('confirmActionDialog'));$('doConfirmAction').addEventListener('click',executeLedgerAction);
 $('closeModal').addEventListener('click',()=>close('modal'));
}
function shiftMonth(amount){
 const [year,month]=$('ledgerMonth').value.split('-').map(Number);
 const dt=new Date(Date.UTC(year,month-1+amount,1)),next=dt.toISOString().slice(0,7);
 if(next>(S.ledger?.maxMonth||today().slice(0,7)))return;
 $('ledgerMonth').value=next;readLedgerScreen_(true);
}
bind();
window.SMStageUX.run('読み込み中です…',boot)
 .then(()=>{if(!D1_STANDARD_PATH)return window.SMLiveAccess?.openFromCheckLink?.();})
 .catch(e=>window.SMStageUX.showError(e));

// Match screen launch: current selected practice, same LINE login context.
if(document.getElementById("matchManage")){document.getElementById("matchManage").addEventListener("click",()=>{if(D1_STANDARD_PATH){if(S.actor?.matchAvailable)location.href='/d1-app/liff/match.html';return;}if(!CONFIG.liffId||CONFIG.liffId.includes("REPLACE_")){toast("対戦表LIFFが設定されていません");return;}const next=window.SMDate.nearestPractice(S.overview?.practices)?.practiceId||"";
 window.location.href="https://liff.line.me/"+encodeURIComponent(CONFIG.liffId)+"?practiceId="+encodeURIComponent(next);});}
