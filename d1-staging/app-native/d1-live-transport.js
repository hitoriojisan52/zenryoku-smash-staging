/* Dedicated same-origin D1 adapter for the original live.js. Never loaded by GAS/Pages. */
(function(w){
 'use strict';
 if(location.protocol!=='https:'||!location.hostname.startsWith('zenryoku-smash-app-native-business-stage.')||!location.hostname.endsWith('.workers.dev')||!['/d1-app/live.html','/d1-app/liff/live.html','/d1-app/liff/access.html','/d1-app/liff/match.html','/d1-app/liff/match-view.html','/d1-app/liff/attendance.html','/d1-app/liff/participants.html','/d1-app/liff/visitor.html','/d1-app/liff/visitor-admin.html','/d1-app/liff/schedule-master.html','/d1-app/liff/my-smash.html','/d1-app/liff/my-smash-gacha.html'].includes(location.pathname))return;
 const key='zs-schedule-pending-v1';let csrf='',performanceObserver=null,sessionInFlight=null;
 // Optional local diagnostic; never inspect bodies, identity, headers or journal.
 function observePerformance(fn){performanceObserver=typeof fn==='function'?fn:null;}
 const error=(message,code,status)=>Object.assign(new Error(message),{code,status});
 const receiptStorageMessages=Object.freeze({RECEIPT_SHARING:'領収書保存先の共有設定を確認してください。',RECEIPT_TARGET:'領収書保存先を確認できません。',RECEIPT_PERMISSION:'領収書保存先への必要なアクセス権限がありません。',RECEIPT_CHECK:'領収書保存先の確認に失敗しました。'});
 const receiptStorageMessage=detail=>typeof detail==='string'&&Object.hasOwn(receiptStorageMessages,detail)?receiptStorageMessages[detail]:'';
 const unknown=()=>error('保存結果が不明です。再登録せず「更新」で同じ操作を照合してください。','D1_OPERATION_UNKNOWN');
 const validId=x=>typeof x==='string'&&/^PR-[A-Za-z0-9_-]{8,96}$/.test(x);
 const validOp=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{12,80}$/.test(x);
 function journal(){
  const raw=localStorage.getItem(key);if(raw===null)return null;const p=JSON.parse(raw);
  if(!p||!validId(p.practiceId)||!validOp(p.operationId)||!['add','confirm','edit','delete','participation-lock'].includes(p.action)||(p.action==='add'?Object.keys(p).length!==3:Object.keys(p).length!==4||!Number.isSafeInteger(p.expectedVersion)||p.expectedVersion<1))throw unknown();
  return p;
 }
 const pending=()=>{try{return !!journal();}catch{return true;}};
 const same=(a,b)=>a&&b&&a.action===b.action&&a.practiceId===b.practiceId&&a.operationId===b.operationId&&a.expectedVersion===b.expectedVersion;
 function clear(p){if(!same(journal(),p))throw unknown();localStorage.removeItem(key);}
 function receipt(v,p){return v&&v.practiceId===p.practiceId&&v.action===p.action&&v.version===(p.action==='add'?1:p.expectedVersion+1)&&(p.action!=='confirm'||v.ledgerCreated===true)&&(p.action!=='delete'||v.archived===true)&&(p.action!=='participation-lock'||typeof v.participationLocked==='boolean');}
 async function request(path,body){
  const observer=path.startsWith('developer/')?null:performanceObserver,started=observer?performance.now():0;let success=false;
  const access=path==='auth/session'?w.SMD1AccessSignal?.claim():null;
  try{
  const headers={'x-zs-request':'1',...(access?{'x-zs-foreground':'1'}:{})};if(body!==undefined){headers['content-type']='application/json';headers['x-csrf-token']=csrf;}
  const res=await fetch('/d1-app/v1/'+path,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers,signal:AbortSignal.timeout(['receipt/upload','receipt/optional-stage'].includes(path)?50000:['receipt/get','receipt/preflight','receipt/optional-attach'].includes(path)?30000:['receipt/review-inspect','receipt/review-close','receipt/manage-preview','receipt/manage-trash','receipt/manage-reconcile'].includes(path)?50000:['visitor/request','visitor/decide'].includes(path)?22000:15000),...(body===undefined?{}:{body:JSON.stringify(body)})});
  let v;try{v=await res.json();}catch{throw unknown();}
  if(!res.ok||v?.ok!==true)throw Object.assign(error(path.startsWith('receipt/')&&receiptStorageMessage(v?.detail)?receiptStorageMessage(v.detail):res.status===401?'LINE本人認証の有効期限を確認してください。認証画面に戻ってください。':'操作を完了できませんでした。最新の状態を確認してください。',v?.error,res.status),{detail:v?.detail,apiPath:'/api/'+path});
  success=true;if(path==='auth/session')w.SMD1AccessSignal?.configure(v.data?.authenticated===true&&v.data?.active===true&&v.data?.lastAccessAvailable===true?freshSession:null);return v.data;
  }finally{if(path==='auth/session'&&!success)w.SMD1AccessSignal?.configure(null);access?.(success);if(observer&&observer===performanceObserver){try{observer({path,ms:Math.max(0,Math.round(performance.now()-started)),ok:success});}catch{}}}
 }
 // Coalesce only simultaneous session GETs, never cache a completed response.
 // Every caller still checks its own role/capability and every API checks live
 // authorization and CSRF. Rejected requests are not retained or retried.
 async function freshSession(){
  if(sessionInFlight)return sessionInFlight;
  const pending=request('auth/session');sessionInFlight=pending;
  try{return await pending;}finally{if(sessionInFlight===pending)sessionInFlight=null;}
 }
 async function actor(adminOnly=true){const v=await freshSession();if(v?.authenticated!==true||v.active!==true||(adminOnly&&v.admin!==true)||typeof v.csrfToken!=='string'||!v.csrfToken)throw error('現在有効なLINE本人認証・権限が必要です。','forbidden',403);csrf=v.csrfToken;const enabled=v.participationAvailable===true;if(!enabled&&v.admin!==true)throw error('利用権限を確認できません。','forbidden',403);if(enabled&&(!['admin','duty','member'].includes(v.role)||typeof v.memberId!=='string'||!v.memberId))throw error('会員権限を確認できません。','D1_READ_INVALID',503);return {role:enabled?v.role:'admin',...(v.developerFeaturesEnabled===true?{developerFeaturesEnabled:true,developerAvailable:v.developerAvailable===true,developerEnrollmentAvailable:v.developerEnrollmentAvailable===true,developerPinAvailable:v.developerPinAvailable===true,developerMasterAvailable:v.developerMasterAvailable===true}:{}),...(enabled?{memberId:v.memberId}:{}),participationAvailable:enabled,collectionAvailable:v.collectionAvailable===true,ledgerAvailable:v.ledgerAvailable===true,receiptAvailable:v.receiptAvailable===true,receiptPreflightAvailable:v.receiptPreflightAvailable===true,...(v.receiptOptionalAvailable===true?{receiptOptionalAvailable:true}:{}),...(v.receiptManagementAvailable===true?{receiptManagementAvailable:true}:{}),...(v.receiptLegacyCloseAvailable===true?{receiptLegacyCloseAvailable:true}:{}),...(v.financeRecoveryAvailable===true?{financeRecoveryAvailable:true}:{}),matchAvailable:v.matchAvailable===true,guestShareAvailable:v.guestShareAvailable===true,scheduleDeleteAvailable:v.scheduleDeleteAvailable===true,memberManagementAvailable:v.memberManagementAvailable===true,notificationAvailable:v.notificationAvailable===true,tournamentAvailable:v.tournamentAvailable===true,...(v.tournamentEntryAvailable===true?{tournamentEntryAvailable:true}:{})};}
 async function list(body={}){
  await actor();const p=journal();
  if(p){const {action,...body}=p;const q=await request('schedule/lookup-'+action,body);if(q?.status!=='committed'||!receipt(q.result,p))throw unknown();}
  const v=await request('schedule/list',body);if(!Array.isArray(v?.schedules)||v.schedules.some(x=>!validId(x.practiceId)||typeof x.date!=='string'||typeof x.enabled!=='boolean'||!Number.isSafeInteger(x.version)))throw error('日程の取得結果を確認できません。','D1_READ_INVALID');
  if(p)clear(p);return v;
 }
 async function change(body){
  if(pending())throw unknown();
  const {action,operationId,practiceId,expectedVersion,...fields}=body;
  if(!['add','confirm','edit','delete','participation-lock'].includes(action)||!validId(practiceId)||!validOp(operationId)||(action!=='add'&&(!Number.isSafeInteger(expectedVersion)||expectedVersion<1))||(action==='confirm'&&Object.keys(fields).length)||(action==='participation-lock'&&(Object.keys(fields).length!==1||typeof fields.participationLocked!=='boolean'))||(action==='delete'&&(Object.keys(fields).length!==1||typeof fields.previewToken!=='string'||!/^[a-f0-9]{64}$/.test(fields.previewToken))))throw error('未接続の操作です。','D1_UNSUPPORTED');
  const a=await actor();if(action==='delete'&&!a.scheduleDeleteAvailable)throw error('この機能はD1移行中です。','D1_UNSUPPORTED');const p={action,operationId,practiceId,...(action!=='add'?{expectedVersion}:{})};
  if(journal())throw unknown();localStorage.setItem(key,JSON.stringify(p));
  try{
   const v=await request('schedule/'+action,{operationId,practiceId,...(action!=='add'?{expectedVersion}:{}),...(action!=='confirm'?fields:{})});
   if(!receipt(v,p))throw unknown();return v;
  }catch(e){
   if([400,401,403,404,409].includes(e?.status)&&['invalid_input','unauthorized','forbidden','forbidden_csrf','forbidden_origin','not_found','conflict','setup_incomplete'].includes(e?.code)){clear(p);throw e;}
   throw unknown();
  }
 }
 const memberKey='zs-member-pending-v1';
 function memberJournal(){const raw=localStorage.getItem(memberKey);if(raw===null)return null;try{const p=JSON.parse(raw);if(!['decide','edit','role','withdraw'].includes(p.action)||!validOp(p.operationId)||typeof p.targetId!=='string'||!/^[A-Za-z0-9_-]{3,100}$/.test(p.targetId)||Object.keys(p).length!==3)throw Error();return p;}catch{throw error('保存結果が不明です。更新で確認してください。','D1_OPERATION_UNKNOWN',503);}}
 function memberReceipt(v,p){return v?.operationId===p.operationId&&v?.action==='member.manage.'+p.action&&v?.targetId===p.targetId;}
 async function memberList(){await actor();const p=memberJournal();if(p){const q=await request('member/manage/lookup',p);if(q?.status!=='committed'||!memberReceipt(q.result,p))throw error('変更結果が不明です。再操作せず管理者に確認してください。','D1_OPERATION_UNKNOWN',503);}
 const v=await request('member/manage/list',{});if(!Array.isArray(v?.members)||!Array.isArray(v?.pending))throw error('利用者情報の取得結果を確認できません。','D1_READ_INVALID',503);if(p){const current=memberJournal();if(!current||!memberReceipt({operationId:current.operationId,action:'member.manage.'+current.action,targetId:current.targetId},p))throw error('変更結果を確認できません。','D1_OPERATION_UNKNOWN',503);localStorage.removeItem(memberKey);}return v;}
 async function memberChange(action,body){const a=await actor();if(!a.memberManagementAvailable)throw error('この機能はD1移行中です。','D1_UNSUPPORTED',403);if(memberJournal())throw error('変更結果が不明です。更新で確認してください。','D1_OPERATION_UNKNOWN',503);
 const p={action,targetId:action==='decide'?body.requestId:body.memberId,operationId:body.operationId};if(!validOp(p.operationId)||typeof p.targetId!=='string'||!/^[A-Za-z0-9_-]{3,100}$/.test(p.targetId))throw error('入力を確認してください。','invalid_input',400);
 localStorage.setItem(memberKey,JSON.stringify(p));
 try{const v=await request('member/manage/'+action,body);if(!memberReceipt(v,p))throw error('結果不明','D1_OPERATION_UNKNOWN',503);return v;}
 catch(e){if([400,401,403,404,409].includes(e?.status)&&['invalid_input','unauthorized','forbidden','forbidden_csrf','forbidden_origin','not_found','conflict'].includes(e?.code)){localStorage.removeItem(memberKey);throw e;}throw error('変更結果が不明です。再操作せず更新で確認してください。','D1_OPERATION_UNKNOWN',503);}}
 const participationKey='zs-participation-pending-v1';
 const readPaths=new Set(['attendance/mine','participant/list','visitor/practices','visitor/mine','visitor/admin-list']);
 const writePaths=new Set(['attendance/submit','participant/change','visitor/request','visitor/admin-add','visitor/decide','visitor/modify']);
 function participationJournal(){
  const raw=localStorage.getItem(participationKey);if(raw===null)return null;
  try{const p=JSON.parse(raw);if(!writePaths.has(p.path)||!validOp(p.operationId)||typeof p.target!=='string'||!/^[A-Za-z0-9_-]{3,100}$/.test(p.target)||p.path==='participant/change'&&!validId(p.practiceId)||Object.keys(p).length!==(p.path==='participant/change'?4:3))throw Error();return p;}catch{throw unknown();}
 }
 function participationReceipt(v,p){return v?.operationId===p.operationId&&(p.path==='attendance/submit'?v.practiceId===p.target:p.path==='participant/change'?v.practiceId===p.practiceId&&v.participantId===p.target:v.requestId===p.target);}
 function clearParticipation(p){const current=participationJournal();if(current===null)return;if(JSON.stringify(current)!==JSON.stringify(p))throw unknown();localStorage.removeItem(participationKey);}
 async function participationRead(path,body){
  const a=await actor(false);if(!a.participationAvailable)throw error('この機能はD1移行中です。','D1_UNSUPPORTED',403);
  const p=participationJournal();
  if(p){let x;if(p.path==='attendance/submit')x=await request('attendance/lookup',{practiceId:p.target,operationId:p.operationId});else if(p.path==='participant/change')x=await request('participant/lookup',{practiceId:p.practiceId,participantId:p.target,operationId:p.operationId});else x=await request('visitor/lookup',{requestId:p.target,operationId:p.operationId,mode:p.path.split('/')[1]});
   if(x?.status!=='committed'||!participationReceipt(x.result,p))throw unknown();}
  const v=await request(path,body);if(!v||!Array.isArray(v.practices)||(path==='participant/list'&&v.readOnly!==false))throw error('取得結果を確認できません。','D1_READ_INVALID',503);if(p)clearParticipation(p);return v;
 }
 async function participationWrite(path,body){
  const a=await actor(false);if(!a.participationAvailable||path==='visitor/modify'&&body.action==='adminDelete'&&!a.developerAvailable)throw error('利用権限がありません。','forbidden',403);
  if(participationJournal())throw unknown();
  const p={path,operationId:body.operationId,target:path==='attendance/submit'?body.practiceId:path==='participant/change'?body.participantId:body.requestId,...(path==='participant/change'?{practiceId:body.practiceId}:{})};
  if(!validOp(p.operationId)||typeof p.target!=='string'||!/^[A-Za-z0-9_-]{3,100}$/.test(p.target))throw error('入力を確認してください。','invalid_input',400);
  localStorage.setItem(participationKey,JSON.stringify(p));
  try{const v=await request(path,body);if(!participationReceipt(v,p))throw unknown();return v;}
  catch(e){if([400,401,403,404,409].includes(e?.status)&&['invalid_input','unauthorized','forbidden','forbidden_csrf','forbidden_origin','not_found','conflict'].includes(e?.code)){clearParticipation(p);throw e;}throw unknown();}
 }
 const receiptKey='zs-receipt-pending-v1';
 const validRow=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{3,110}$/.test(x);
 const receiptUnknown=detail=>Object.assign(error((receiptStorageMessage(detail)||'')+'領収書の保存結果が不明です。再送せず更新で確認してください。','D1_OPERATION_UNKNOWN'),{apiPath:'/api/receipt/upload',detail:receiptStorageMessage(detail)?detail:undefined});
 const scopedReceiptKey=rowId=>receiptKey+':row:'+rowId;
 function receiptJournal(k=receiptKey){
  const raw=localStorage.getItem(k);if(raw===null)return null;
  try{const p=JSON.parse(raw);if(Object.keys(p).length!==4||!validRow(p.rowId)||!validRow(p.memberId)||!validOp(p.operationId)||!Number.isSafeInteger(p.expectedVersion)||p.expectedVersion<0||(k!==receiptKey&&k!==scopedReceiptKey(p.rowId)))throw Error();return p;}catch{throw receiptUnknown();}
 }
 // Preserve legacy evidence. New staging operations are row-local; server
 // guards still serialize against every pending claim and current row version.
 function receiptForRow(a,rowId){
  const legacy=receiptJournal();
  const k=scopedReceiptKey(rowId),p=receiptJournal(k);
  if(!a.receiptPreflightAvailable){if(legacy&&p)throw receiptUnknown();return legacy?{key:receiptKey,p:legacy}:p?{key:k,p}:null;}
  if(legacy?.rowId===rowId&&p)throw receiptUnknown();
  return legacy?.rowId===rowId?{key:receiptKey,p:legacy}:p?{key:k,p}:null;
 }
 function validReceipt(v,p){return v?.rowId===p.rowId&&v.version===p.expectedVersion+1&&v.receiptAttached===true&&typeof v.replaced==='boolean';}
 function validNoSave(v,p){return v?.status==='not_saved'&&Object.keys(v).length===5&&v.operationId===p.operationId&&v.rowId===p.rowId&&v.expectedVersion===p.expectedVersion&&['RECEIPT_SHARING','RECEIPT_TARGET','RECEIPT_PERMISSION'].includes(v.reason);}
 function validClosed(v,p){return v?.status==='closed_unknown'&&Object.keys(v).length===4&&v.operationId===p.operationId&&v.rowId===p.rowId&&v.expectedVersion===p.expectedVersion;}
 function receiptClosed(){return Object.assign(error('保存結果不明のまま復旧処理を終了しました。元の操作は再送せず、更新して確認してください。','RECEIPT_CLOSED_UNKNOWN'),{apiPath:'/api/receipt/upload'});}
 function receiptNotSaved(reason){return Object.assign(error('領収書は保存されていません。保存先を確認して再登録できます。','RECEIPT_NOT_SAVED'),{apiPath:'/api/receipt/upload',detail:reason});}
 function clearReceipt(p,k=receiptKey){if(JSON.stringify(receiptJournal(k))!==JSON.stringify(p))throw receiptUnknown();localStorage.removeItem(k);}
 async function reconcileReceipt(a,entry){
  if(entry===undefined){const p=receiptJournal();entry=p?{key:receiptKey,p}:null;}
  const p=entry?.p;if(!p||p.memberId!==a.memberId||!a.receiptAvailable)return null;
  const x=await request('receipt/lookup',{rowId:p.rowId,operationId:p.operationId,expectedVersion:p.expectedVersion});
  if(x?.status==='committed'&&validReceipt(x.result,p)){clearReceipt(p,entry.key);return x.result;}
  if(validNoSave(x,p)||a.receiptPreflightAvailable&&validClosed(x,p)){clearReceipt(p,entry.key);return x;}return null;
 }
 // Only the receipt journal namespace; never expose IDs or payloads.
 // At most five read-only lookups per review refresh.
 async function localReceiptStatus(){
  const a=await actor();
  if(!a.receiptLegacyCloseAvailable||!a.receiptPreflightAvailable||!a.memberId||a.developerFeaturesEnabled===true&&!a.developerAvailable)throw error('利用権限がありません。','forbidden',403);
  const result={checked:0,cleared:0,pending:0,noClaim:0,unknown:0,other:0,invalid:0,incomplete:false,finance:'none'};
  try{const p=financeJournal();result.finance=p?'pending':'none';if(p)result.financeKind=financeKind(p);}catch{result.finance='invalid';}
  const keys=new Set([receiptKey]);
  try{
   const count=localStorage.length;
   if(!Number.isSafeInteger(count)||count<0)throw Error();
   result.incomplete=count>200;
   for(let i=0;i<Math.min(count,200);i++){const k=localStorage.key(i);if(typeof k==='string'&&k.startsWith(receiptKey+':row:'))keys.add(k);}
  }catch{result.incomplete=true;}
  for(const k of keys){
   let p;try{p=receiptJournal(k);}catch{result.invalid++;continue;}
   if(!p)continue;
   if(p.memberId!==a.memberId){result.other++;continue;}
   if(result.checked>=5){result.incomplete=true;continue;}
   result.checked++;
   try{
    const v=await request('receipt/lookup',{rowId:p.rowId,operationId:p.operationId,expectedVersion:p.expectedVersion,readOnly:true});
    if(v?.status==='committed'&&validReceipt(v.result,p)||validNoSave(v,p)||validClosed(v,p)){clearReceipt(p,k);result.cleared++;}
    else if(v?.status==='pending'&&Object.keys(v).length===1)result.pending++;
    else if(v?.status==='no_matching_claim'&&Object.keys(v).length===1)result.noClaim++;
    else result.unknown++;
   }catch(e){if([401,403].includes(e?.status))throw e;result.unknown++;}
  }
  return result;
 }
 const optionalReasons=new Set(['RECEIPT_SHARING','RECEIPT_TARGET','RECEIPT_PERMISSION','RECEIPT_CHECK','RECEIPT_OPTIONAL_RESERVATION','RECEIPT_OPTIONAL_EXPIRED','RECEIPT_OPTIONAL_STORE','RECEIPT_OPTIONAL_VERIFY','RECEIPT_OPTIONAL_ACK','RECEIPT_OPTIONAL_RESPONSE','RECEIPT_OPTIONAL_FINANCE','REQUEST_TIMEOUT','NETWORK_ERROR','invalid_input','unauthorized','forbidden','conflict','not_found','unavailable']);
 const optionalSafe=(v,fallback)=>optionalReasons.has(v)?v:fallback;
 const optionalError=(e,fallback)=>optionalSafe(e?.detail,optionalSafe(e?.code,e?.name==='TimeoutError'||e?.name==='AbortError'?'REQUEST_TIMEOUT':e?.name==='TypeError'?'NETWORK_ERROR':fallback));
 async function receiptCall(path,body,onReceiptProgress){
  await financeTail;const a=await actor(false);
  if(!a.receiptAvailable||!['admin','duty'].includes(a.role)||!a.memberId)throw error('領収書の利用権限を確認できません。','forbidden',403);
  if(path==='receipt/get')return request(path,body);
  if(financeJournal())throw unknown();
  const p={memberId:a.memberId,rowId:body.rowId,operationId:body.operationId,expectedVersion:body.expectedVersion};
  if(!validRow(p.rowId)||!validOp(p.operationId)||!Number.isSafeInteger(p.expectedVersion)||p.expectedVersion<0)throw error('収支行を確認してください。','invalid_input',400);
  if(a.receiptOptionalAvailable){
   // No receipt journal, lookup or automatic retry for new optional attempts.
   let staged;try{staged=await request('receipt/optional-stage',body);}catch(e){return {status:'skipped',reason:optionalError(e,'RECEIPT_OPTIONAL_RESPONSE')};}
   if(staged?.status==='skipped')return {status:'skipped',reason:optionalSafe(staged.reason,'RECEIPT_OPTIONAL_RESPONSE')};
   if(staged?.status!=='ready'||staged.operationId!==p.operationId||staged.rowId!==p.rowId||typeof staged.ticket!=='string'||!/^[a-f0-9]{64}$/.test(staged.ticket))return {status:'skipped',reason:'RECEIPT_OPTIONAL_RESPONSE'};
   await financeTail;
   if(financeJournal())return {status:'skipped',reason:'RECEIPT_OPTIONAL_FINANCE'};
   // Only a validated ready ticket reaches this real phase boundary. UI callbacks cannot alter writes.
   try{if(typeof onReceiptProgress==='function')onReceiptProgress(2);}catch{}
   let result;try{result=await request('receipt/optional-attach',{operationId:p.operationId,rowId:p.rowId,ticket:staged.ticket});}catch(e){return {status:'not_confirmed',reason:optionalError(e,'RECEIPT_OPTIONAL_ACK')};}
   if(result?.status==='attached'&&validReceipt(result,p))return result;
   return result?.status==='skipped'?{status:'skipped',reason:optionalSafe(result.reason,'RECEIPT_OPTIONAL_RESPONSE')}:{status:'not_confirmed',reason:optionalSafe(result?.reason,'RECEIPT_OPTIONAL_ACK')};
  }
  const existing=receiptForRow(a,p.rowId);
  if(existing){
   const v=await reconcileReceipt(a,existing).catch(()=>null);
   if(v?.status==='not_saved')throw receiptNotSaved(v.reason);
   if(v?.status==='closed_unknown')throw receiptClosed();
   if(v)throw error('前回の領収書登録は完了しています。収支表を更新してください。','conflict',409);
   throw receiptUnknown();
  }
  const k=a.receiptPreflightAvailable?scopedReceiptKey(p.rowId):receiptKey;
  if(a.receiptPreflightAvailable){
   try{
    const v=await request('receipt/preflight',{rowId:p.rowId,expectedVersion:p.expectedVersion});
    if(v?.readOnly!==true||v.ready!==true||v.rowId!==p.rowId||v.version!==p.expectedVersion)throw Error('preflight');
    const current=await actor(false);
    if(current.memberId!==a.memberId||!current.receiptAvailable||!current.receiptPreflightAvailable||!['admin','duty'].includes(current.role))throw Error('authorization');
   }catch(e){throw Object.assign(error('今回の領収書保存は開始していません。保存先と前回の保存状況を確認してください。','RECEIPT_PREFLIGHT_STOP'),{apiPath:'/api/receipt/preflight',detail:(receiptStorageMessage(e?.detail)||e?.detail==='RECEIPT_PENDING')?e.detail:undefined});}
   await financeTail;
   if(financeJournal())throw unknown();
   if(receiptForRow(a,p.rowId))throw receiptUnknown();
  }
  localStorage.setItem(k,JSON.stringify(p));
  let v;
  try{v=await request(path,body);if(!validReceipt(v,p)&&!validNoSave(v,p)&&!(a.receiptPreflightAvailable&&validClosed(v,p)))throw receiptUnknown();}
  catch(e){if([400,401,403,404,409].includes(e?.status)&&['invalid_input','unauthorized','forbidden','forbidden_csrf','forbidden_origin','not_found','conflict'].includes(e?.code)){clearReceipt(p,k);throw e;}throw receiptUnknown(e?.detail);}
  clearReceipt(p,k);if(validNoSave(v,p))throw receiptNotSaved(v.reason);if(validClosed(v,p))throw receiptClosed();return v;
 }
 const financeKey='zs-collection-pending-v1',financeWrites=new Set(['payment','category','adjustment','expense','cash/save','ledger/change']);
 let financeTail=Promise.resolve(),financeReview=null;
 const financeKind=p=>p.path==='ledger/change'?({add:'収支追加',edit:'収支修正',delete:'収支削除',confirm:'収支確定',unlock:'収支確定解除'})[p.action]:({payment:'集金チェック',category:'参加区分変更',adjustment:'当日補正',expense:'当日支出','cash/save':'現金確認'})[p.path];
 function financeJournal(){
  const raw=localStorage.getItem(financeKey);if(raw===null)return null;
  try{const p=JSON.parse(raw);if(!financeWrites.has(p.path)||!validOp(p.operationId)||(p.path==='ledger/change'?typeof p.rowId!=='string'||!/^[A-Za-z0-9_-]{3,110}$/.test(p.rowId)||!['add','edit','delete','confirm','unlock'].includes(p.action)||Object.keys(p).length!==4:!validId(p.practiceId)||(['payment','category'].includes(p.path)?typeof p.participantId!=='string'||!/^[A-Za-z0-9_-]{3,100}$/.test(p.participantId)||Object.keys(p).length!==4:Object.keys(p).length!==3)))throw Error();return p;}catch{throw unknown();}
 }
 function financeRecoveryMatches(v,p){const ledger=p.path==='ledger/change',target=ledger?p.rowId:p.practiceId+(p.participantId?'|'+p.participantId:'');return v?.operationId===p.operationId&&v.mode===(ledger?'ledger.change':p.path==='cash/save'?'cash.save':p.path)&&v.target===target&&v.action===(ledger?p.action:null);}
 function financeRecoveryLocal(close){
  const run=financeTail.then(async()=>{
   const a=await actor(),p=financeJournal();if(!a.financeRecoveryAvailable||!p||a.role!=='admin'||a.developerFeaturesEnabled===true&&!a.developerAvailable)throw error('利用権限または対象記録を確認できません。','forbidden',403);
   const saved=financeReview;financeReview=null;const journal=JSON.stringify(p);
   if(close&&(!saved||saved.memberId!==a.memberId||saved.journal!==journal))throw error('対象を再照合してください。','conflict',409);
   const v=await request(close?'finance/recovery-close':'finance/recovery-inspect',close?{journal:p,observedAt:saved.observedAt,proof:saved.proof,confirm:'close_finance_unknown'}:{journal:p});
   if(JSON.stringify(financeJournal())!==journal||!financeRecoveryMatches(v,p)||!['committed','closed_unknown','no_matching_record','unverifiable'].includes(v?.status)||close&&!['committed','closed_unknown'].includes(v.status))throw unknown();
   if(!close&&v.status==='no_matching_record'){if(typeof v.observedAt!=='string'||!/^[a-f0-9]{64}$/.test(v.proof||''))throw unknown();financeReview={journal,memberId:a.memberId,observedAt:v.observedAt,proof:v.proof};}
   // Keep the journal until financeRead has a matching terminal and fresh snapshot.
   return {status:v.status,kind:financeKind(p)};
  });financeTail=run.catch(()=>{});return run;
 }
 function financeReceipt(v,p){return v?.operationId===p.operationId&&(p.path==='ledger/change'?v.rowId===p.rowId&&v.action===p.action&&Number.isSafeInteger(v.version)&&v.version>=1:v.practiceId===p.practiceId&&(!p.participantId||v.participantId===p.participantId));}
 function clearFinance(p){const current=financeJournal();if(current===null)return;if(JSON.stringify(current)!==JSON.stringify(p))throw unknown();localStorage.removeItem(financeKey);}
 async function financeRead(path,body){
  await financeTail;const a=await actor(false);if(!a.collectionAvailable)throw error('集金管理はD1移行中、または利用権限がありません。','D1_UNSUPPORTED',403);
  let p;try{p=financeJournal();}catch(e){if(!a.receiptPreflightAvailable)throw e;throw error('端末の会計操作記録を判定できません。','FINANCE_PENDING_INVALID');}
  if(p){const x=p.path==='ledger/change'?await request('ledger/lookup',{operationId:p.operationId,rowId:p.rowId}):await request('collection/lookup',{operationId:p.operationId,mode:p.path==='cash/save'?'cash.save':p.path,targetId:p.practiceId+(p.participantId?'|'+p.participantId:'')});if(x?.status!=='committed'||!financeReceipt(x.result,p)){let recovered=false;if(a.financeRecoveryAvailable&&a.role==='admin'){const v=await request('finance/recovery-inspect',{journal:p});recovered=v?.status==='closed_unknown'&&financeRecoveryMatches(v,p);}if(!recovered)throw a.receiptPreflightAvailable?error('前回の会計操作の保存結果を確認できません。','FINANCE_PENDING_UNKNOWN'):unknown();}}
  if(path==='ledger'&&!a.ledgerAvailable)throw error('全体収支はD1移行中です。','D1_UNSUPPORTED',403);
  if(a.receiptAvailable&&!a.receiptOptionalAvailable&&!a.receiptPreflightAvailable)await reconcileReceipt(a).catch(()=>null);
  let v;try{v=await request(path,body);}catch(e){if(a.receiptPreflightAvailable&&e?.code==='D1_OPERATION_UNKNOWN')throw error('会計データの取得結果を確認できません。','D1_READ_INVALID');throw e;}
  if(!v||path==='ledger'&&(v.month!==body.month||!Array.isArray(v.rows)||!Number.isSafeInteger(v.carried)||!Number.isSafeInteger(v.closingBalance))||path==='overview'&&!Array.isArray(v.practices)||path==='cash/get'&&v.practiceId!==body.practiceId)throw a.receiptPreflightAvailable?error('会計データの取得結果を確認できません。','D1_READ_INVALID'):unknown();if(p)clearFinance(p);
  if(a.receiptAvailable&&!a.receiptOptionalAvailable&&a.receiptPreflightAvailable&&path==='ledger'){
   let pending=[];try{pending=v.rows.map(row=>receiptForRow(a,row.rowId)).filter(x=>x?.p.memberId===a.memberId);}catch{/* preserve invalid evidence; allow read */}
   const entry=pending.find(x=>x.key!==receiptKey)??pending[0];
   if(entry){
    const result=await reconcileReceipt(a,entry).catch(()=>null);
    if(result&&result.status!=='not_saved'&&result.status!=='closed_unknown'){
     const fresh=await request(path,body);
     if(!fresh||fresh.month!==body.month||!Array.isArray(fresh.rows)||!Number.isSafeInteger(fresh.carried)||!Number.isSafeInteger(fresh.closingBalance))throw unknown();
     return fresh;
    }
   }
  }
  return v;
 }
 function financeWrite(path,body){
  const run=financeTail.then(async()=>{
   const a=await actor(false);if(!a.collectionAvailable)throw error('集金管理はD1移行中、または利用権限がありません。','D1_UNSUPPORTED',403);
   if(financeJournal())throw unknown();
   if(path==='ledger/change'&&!a.ledgerAvailable)throw error('全体収支はD1移行中です。','D1_UNSUPPORTED',403);
   const p=path==='ledger/change'?{path,operationId:body.operationId,rowId:body.rowId,action:body.action}:{path,operationId:body.operationId,practiceId:body.practiceId,...(['payment','category'].includes(path)?{participantId:body.participantId}:{})};
   if(!validOp(p.operationId)||(p.path==='ledger/change'?typeof p.rowId!=='string'||!/^[A-Za-z0-9_-]{3,110}$/.test(p.rowId)||!['add','edit','delete','confirm','unlock'].includes(p.action):!validId(p.practiceId)||p.participantId!==undefined&&(typeof p.participantId!=='string'||!/^[A-Za-z0-9_-]{3,100}$/.test(p.participantId))))throw error('入力を確認してください。','invalid_input',400);
   const payload={...body};if(path==='payment')delete payload.profileTimings;
   localStorage.setItem(financeKey,JSON.stringify(p));
   try{const v=await request(path,payload);if(!financeReceipt(v,p))throw unknown();clearFinance(p);return v;}
   catch(e){if([400,401,403,404,409].includes(e?.status)&&['invalid_input','unauthorized','forbidden','forbidden_csrf','forbidden_origin','not_found','conflict'].includes(e?.code)){clearFinance(p);throw e;}throw unknown();}
  });
  financeTail=run.catch(()=>{});return run;
 }
 const matchKey='zs-match-pending-v1',matchWrites=new Set(['match/create','match/change','match/delete','match/restore']);
 function matchJournal(){
  const raw=localStorage.getItem(matchKey);if(raw===null)return null;
  try{const p=JSON.parse(raw);if(Object.keys(p).length!==3||!matchWrites.has(p.path)||!validId(p.practiceId)||!validOp(p.operationId))throw Error();return p;}catch{throw unknown();}
 }
 function clearMatch(p){if(JSON.stringify(matchJournal())!==JSON.stringify(p))throw unknown();localStorage.removeItem(matchKey);}
 async function matchCall(path,body){
  const a=await actor(false);if(!a.matchAvailable)throw error('対戦表はD1移行中です。','D1_UNSUPPORTED',403);
  if(matchWrites.has(path)){
   if(!['admin','duty'].includes(a.role)||path==='match/restore'&&(a.role!=='admin'||a.developerFeaturesEnabled===true&&!a.developerAvailable))throw error('対戦表の操作権限がありません。','forbidden',403);
   if(matchJournal())throw unknown();
   const p={path,practiceId:body.practiceId,operationId:body.operationId};
   if(!validId(p.practiceId)||!validOp(p.operationId))throw error('入力を確認してください。','invalid_input',400);
   localStorage.setItem(matchKey,JSON.stringify(p));
   try{const v=await request(path,body);if(v?.practiceId!==p.practiceId||(path==='match/restore'?(v.restored!==true||v.operationId!==p.operationId):(!Array.isArray(v.visibleRounds)||path==='match/delete'&&v.session!==null)))throw unknown();clearMatch(p);return v;}
   catch(e){if([400,401,403,404,409].includes(e?.status)&&['invalid_input','unauthorized','forbidden','forbidden_csrf','forbidden_origin','not_found','conflict'].includes(e?.code)){clearMatch(p);throw e;}throw unknown();}
  }
  const p=location.pathname==='/d1-app/liff/match-view.html'?null:matchJournal();
  if(path==='match/get'&&p){const x=await request('match/operation',{practiceId:p.practiceId,operationId:p.operationId});if(x?.applied!==true||x.practiceId!==p.practiceId||x.operationId!==p.operationId)throw unknown();}
  const v=await request(path,body);
  if(path==='match/get'){if(v?.practiceId!==body.practiceId||!Array.isArray(v.visibleRounds))throw unknown();if(p)clearMatch(p);}
  return v;
 }
 // A lost issue response is resolved by the same operation ID, never a fresh
 // link. The bearer is not persisted; only the actor-bound pending request is.
 const guestKey='zs-guest-share-pending-v1';
 async function shareCall(body){
  const a=await actor(false);
  if(!a.guestShareAvailable||!a.memberId)throw error('閲覧QRはD1移行中です。','D1_UNSUPPORTED',403);
  if(!validId(body.practiceId)||!validOp(body.operationId))throw error('開催日を確認してください。','invalid_input',400);
  const raw=localStorage.getItem(guestKey);let p;
  if(raw!==null){
   try{p=JSON.parse(raw);if(Object.keys(p).length!==3||!validOp(p.operationId)||p.practiceId!==body.practiceId||p.memberId!==a.memberId)throw Error();}
   catch{throw error('未確認のQR発行があります。同じ利用者・開催日で確認してください。','D1_OPERATION_UNKNOWN');}
  }else{
   p={practiceId:body.practiceId,operationId:body.operationId,memberId:a.memberId};localStorage.setItem(guestKey,JSON.stringify(p));
  }
  const clear=()=>{if(localStorage.getItem(guestKey)!==JSON.stringify(p))throw unknown();localStorage.removeItem(guestKey);};
  try{
   const v=await request('match/share',{practiceId:p.practiceId,operationId:p.operationId});
   const u=new URL(v?.url);
   if(v.practiceId!==p.practiceId||u.origin!==location.origin||u.pathname!=='/d1-app/guest.html'||u.search||!/^#t=[0-9a-f]{64}$/.test(u.hash)||!Number.isFinite(Date.parse(v.expiresAt)))throw unknown();
   clear();return v;
  }catch(e){
   if([400,401,403,404,409].includes(e?.status)&&['invalid_input','unauthorized','forbidden','forbidden_csrf','forbidden_origin','not_found','conflict'].includes(e?.code)){clear();throw e;}
   throw error('QR発行結果が不明です。同じ開催日で閲覧QRを押して確認してください。','D1_OPERATION_UNKNOWN');
  }
 }
 const manualKey='zs-developer-manual-member-pending-v1';
 function manualPending(){
  const raw=localStorage.getItem(manualKey);if(raw===null)return null;
  if(!validOp(raw))throw unknown();return raw;
 }
 function manualReceipt(v,op){return v?.operationId===op&&v.action==='member.manage.manual_register'&&v.status==='approved'&&v.role==='member'&&typeof v.memberId==='string'&&/^M-[A-Za-z0-9_-]+$/.test(v.memberId);}
 function clearManual(op){if(manualPending()!==op)throw unknown();localStorage.removeItem(manualKey);}
 async function manualRegister(path,body){
  const a=await actor();if(!a.developerAvailable||!a.memberManagementAvailable)throw error('利用権限がありません。','forbidden',403);
  const pending=manualPending();
  if(path.endsWith('-lookup')){
   if(!pending)return {status:'none'};
   const v=await request('developer/manual-member-lookup',{operationId:pending});
   if(v?.status!=='committed'||!manualReceipt(v.result,pending))throw unknown();
   clearManual(pending);return {status:'committed'};
  }
  if(pending)throw unknown();
  if(!validOp(body.operationId))throw error('入力を確認してください。','invalid_input',400);
  localStorage.setItem(manualKey,body.operationId);
  try{const v=await request('developer/manual-member-register',body);if(!manualReceipt(v,body.operationId))throw unknown();clearManual(body.operationId);return v;}
  catch(e){if([400,401,403,404,409].includes(e?.status)&&['invalid_input','unauthorized','forbidden','forbidden_csrf','forbidden_origin','not_found','conflict'].includes(e?.code)){clearManual(body.operationId);throw e;}throw unknown();}
 }

 const proxyKey='zs-developer-attendance-pending-v1';
 function proxyPending(){const op=localStorage.getItem(proxyKey);if(op!==null&&!validOp(op))throw unknown();return op;}
 function proxyReceipt(v,op){return v?.operationId===op&&v.action==='create'&&v.version===0&&validId(v.practiceId)&&typeof v.participantId==='string'&&['attend','undecided','absent'].includes(v.attendanceStatus);}
 function clearProxy(op){if(proxyPending()!==op)throw unknown();localStorage.removeItem(proxyKey);}
 async function proxyAttendance(path,body){
  const a=await actor(false);if(!['admin','duty'].includes(a.role)||!a.participationAvailable)throw error('利用権限がありません。','forbidden',403);
  const pending=proxyPending();
  if(path.endsWith('-candidates')){
   if(pending){const v=await request('participant/add-lookup',{operationId:pending});if(v?.status!=='committed'||!proxyReceipt(v.result,pending)||v.result.actorMemberId!==a.memberId)throw unknown();clearProxy(pending);}
   const value=await request('participant/add-candidates',body);return {...value,recovered:!!pending};
  }
  if(pending)throw unknown();
  if(!validOp(body.operationId))throw error('入力を確認してください。','invalid_input',400);
  localStorage.setItem(proxyKey,body.operationId);
  try{const v=await request('participant/add',body);if(!proxyReceipt(v,body.operationId)||v.actorMemberId!==a.memberId||v.practiceId!==body.practiceId||v.participantId!==body.participantId||v.attendanceStatus!==body.attendanceStatus||v.category!==body.category)throw unknown();clearProxy(body.operationId);return v;}
  catch(e){if([400,401,403,404,409].includes(e?.status)&&['invalid_input','unauthorized','forbidden','forbidden_csrf','forbidden_origin','not_found','conflict'].includes(e?.code)){clearProxy(body.operationId);throw e;}throw unknown();}
 }

 /* ENTRY_MEMBER_TRANSPORT */
 async function dispatch(path,body={},onReceiptProgress){
  const smashRead=['/api/my-smash/activity','/api/my-smash/matches','/api/my-smash/titles'],smashStore=['wallet','profile','draw','exchange','lookup','cancel','settle','admin/read','admin/inventory','admin/change','admin/lookup',...(typeof document!=='undefined'&&document.body?.dataset?.smashManaged==='true'?['managed/read','managed/save','managed/image','managed/lookup']:[]),...(typeof document!=='undefined'&&document.body?.dataset?.smashImage==='true'?['image/read']:[]),...(typeof document!=='undefined'&&document.body?.dataset?.smashMarks==='true'?['mark']:[])].map(x=>'/api/my-smash/'+x),smashPage=location.pathname==='/d1-app/liff/my-smash.html',gachaPage=location.pathname==='/d1-app/liff/my-smash-gacha.html';
  if((smashPage&&!smashRead.includes(path))||(gachaPage&&!(document.body.dataset.smashStore==='true'&&smashStore.includes(path))))throw error('この画面では利用できない操作です。','D1_UNSUPPORTED',403);
  if(smashRead.includes(path)||smashStore.includes(path)){if(!(smashPage&&smashRead.includes(path)||gachaPage&&smashStore.includes(path)))throw error('この画面では利用できない操作です。','D1_UNSUPPORTED',403);const a=await actor(false);if(!a.participationAvailable)throw error('利用権限がありません。','forbidden',403);return request(path.slice(5),body);}
  if(location.pathname==='/d1-app/liff/participants.html'&&!['/api/session','/api/participant/view'].includes(path))throw error('閲覧専用画面では利用できない操作です。','D1_UNSUPPORTED',403);
  if(location.pathname==='/d1-app/liff/attendance.html'&&!['/api/session','/api/attendance/mine','/api/attendance/schedule','/api/attendance/submit','/api/participant/view'].includes(path))throw error('この画面では利用できない操作です。','D1_UNSUPPORTED',403);
  if(path==='/api/attendance/schedule'){const a=await actor(false);if(!a.participationAvailable)throw error('利用権限がありません。','forbidden',403);const v=await request('attendance/schedule',body);if(v?.readOnly!==true||!Array.isArray(v.schedules))throw error('日程の取得結果を確認できません。','D1_READ_INVALID',503);return v;}
  if(path==='/api/participant/view'){const a=await actor(false);if(!a.participationAvailable)throw error('利用権限がありません。','forbidden',403);const v=await request('participant/view',body);if(v?.readOnly!==true||!Array.isArray(v.practices)||!Array.isArray(v.participants))throw error('取得結果を確認できません。','D1_READ_INVALID',503);return v;}
  if(location.pathname==='/d1-app/liff/visitor.html'&&(!['/api/session','/api/visitor/practices','/api/visitor/mine','/api/visitor/request','/api/visitor/modify'].includes(path)||(path==='/api/visitor/modify'&&['adminEdit','adminDelete'].includes(body?.action))))throw error('この画面では利用できない操作です。','D1_UNSUPPORTED',403);
  if(location.pathname==='/d1-app/liff/visitor-admin.html'&&(!['/api/session','/api/visitor/admin-list','/api/visitor/admin-add','/api/visitor/decide','/api/visitor/modify'].includes(path)||(path==='/api/visitor/modify'&&body?.action!=='adminEdit')))throw error('この画面では利用できない操作です。','D1_UNSUPPORTED',403);
  if(location.pathname==='/d1-app/liff/schedule-master.html'&&!['/api/session','/api/schedule/list','/api/schedule/change','/api/schedule/delete-preview','/api/parking/list','/api/parking/change'].includes(path))throw error('この画面では利用できない操作です。','D1_UNSUPPORTED',403);
  if(location.pathname==='/d1-app/liff/match-view.html'&&!['/api/session','/api/match/practices','/api/match/get','/api/match/share'].includes(path))throw error('閲覧専用画面では利用できない操作です。','D1_UNSUPPORTED',403);
  if(['/api/participant/add-candidates','/api/participant/add'].includes(path))return proxyAttendance(path,body);
  if(['/api/developer/manual-member-register','/api/developer/manual-member-lookup'].includes(path))return manualRegister(path,body);
  if(path==='/api/match/share')return shareCall(body);
  if(path==='/api/match/archive-list'||path==='/api/match/restore-preview'){const a=await actor();if(!a.matchAvailable||a.role!=='admin'||a.developerFeaturesEnabled===true&&!a.developerAvailable)throw error('利用権限がありません。','forbidden',403);const p=matchJournal();if(p&&p.path==='match/restore'){const v=await request('match/operation',{practiceId:p.practiceId,operationId:p.operationId});if(v?.applied!==true||v.practiceId!==p.practiceId||v.operationId!==p.operationId)throw unknown();clearMatch(p);}else if(p&&path==='/api/match/restore-preview')throw unknown();return request(path.slice(5),body);}
  if(path==='/api/receipt/local-status')return localReceiptStatus();
  if(path==='/api/finance/local-inspect'||path==='/api/finance/local-close')return financeRecoveryLocal(path.endsWith('close'));
  if(path==='/api/receipt/upload'||path==='/api/receipt/get')return receiptCall(path.slice(5),body,onReceiptProgress);
  if(['/api/receipt/manage-list','/api/receipt/manage-preview','/api/receipt/manage-trash','/api/receipt/manage-reconcile'].includes(path)){const a=await actor();if(!a.receiptManagementAvailable||a.role!=='admin'||a.developerFeaturesEnabled===true&&!a.developerAvailable)throw error('利用権限がありません。','forbidden',403);return request(path.slice(5),body);}
  if(path==='/api/receipt/review-close'){const a=await actor();if(!a.receiptLegacyCloseAvailable||!a.receiptManagementAvailable||a.role!=='admin'||a.developerFeaturesEnabled===true&&!a.developerAvailable)throw error('利用権限がありません。','forbidden',403);if(typeof body?.operationId!=='string'||body.confirm!=='close_legacy_unknown'||Object.keys(body).length!==2)throw error('終了対象を確認してください。','bad_request',400);return request(path.slice(5),body);}
  if(path==='/api/receipt/review-list'||path==='/api/receipt/review-inspect'){const a=await actor();if(!a.receiptAvailable||a.role!=='admin'||a.developerFeaturesEnabled===true&&!a.developerAvailable)throw error('利用権限がありません。','forbidden',403);return request(path.slice(5),body);}
  if(path==='/api/developer/passphrase-status'||path==='/api/developer/passphrase-change'){const a=await actor();if(a.developerMasterAvailable!==true)throw error('利用権限がありません。','forbidden',403);return request(path.slice(5),body);}
  if(path==='/api/developer/pin-change'){const a=await actor();if(a.developerPinAvailable!==true)throw error('利用権限がありません。','forbidden',403);return request('developer/pin-change',body);}
  if(path==='/api/developer/audit-members'||path==='/api/developer/audit-history'||path==='/api/developer/line-quota'||path==='/api/developer/system-status'||path==='/api/developer/group-config'||path==='/api/developer/group-config-save'){const a=await actor();if(!a.developerAvailable)throw error('利用権限がありません。','forbidden',403);return request(path.slice(5),body);}
  if(path==='/api/developer/enroll'){const a=await actor();if(a.developerEnrollmentAvailable!==true)throw error('登録できません。','forbidden',403);return request('developer/enroll',body);}
  if(path==='/api/session')return actor(false);
  const nativePath=path.slice(5);if(path.startsWith('/api/match/')&&[...matchWrites,'match/practices','match/get','match/operation'].includes(nativePath))return matchCall(nativePath,body);if(path==='/api/overview'||path==='/api/cash/get'||path==='/api/ledger')return financeRead(nativePath,body);if(path.startsWith('/api/')&&financeWrites.has(nativePath))return financeWrite(nativePath,body);if(path.startsWith('/api/')&&readPaths.has(nativePath))return participationRead(nativePath,body);if(path.startsWith('/api/')&&writePaths.has(nativePath))return participationWrite(nativePath,body);
  const parkingPath=path==='/api/parking/list'||path==='/api/parking/change';
  if(path==='/api/schedule/list'||parkingPath){
   const a=await actor();if(parkingPath&&a.role!=='admin')throw error('利用権限がありません。','forbidden',403);
   const key=a.role==='admin'&&typeof a.memberId==='string'&&a.memberId?'zs-parking-operation-v1:'+a.memberId:null;
   const known=new Set(['invalid_input','unauthorized','forbidden','forbidden_csrf','forbidden_origin','not_found','conflict','setup_incomplete']);
   const uncertain=()=>error('駐車場の保存結果が不明です。再送せず更新して確認してください。','D1_OPERATION_UNKNOWN',503);
   const matches=(v,p)=>v?.operationId===p.operationId&&v.practiceId===p.practiceId&&v.action===p.action;
   const read=()=>key?localStorage.getItem(key):null;
   if(path.endsWith('/list')){
    const value=path==='/api/schedule/list'?await list(body):await request('parking/list',body);
    let pending=false;
    try{
     const old=read();
     if(old){
      const prior=JSON.parse(old),found=await request('parking/lookup',prior);
      if(found?.status==='committed'&&matches(found.result,prior)&&read()===old)localStorage.removeItem(key);
      pending=!!read();
     }
    }catch{pending=true;}
    return {...value,parkingPending:pending};
   }
   if(!key||read())throw uncertain();
   const {operationId,practiceId,action}=body;
   const p={operationId,practiceId,action},serialized=JSON.stringify(p);
   if(!validId(practiceId)||!validOp(operationId)||!['configure','confirm','set-open'].includes(action))throw error('入力を確認してください。','invalid_input',400);
   localStorage.setItem(key,serialized);
   try{const value=await request('parking/change',body);if(!matches(value,p)||read()!==serialized)throw uncertain();localStorage.removeItem(key);return value;}
   catch(e){if([400,401,403,404,409].includes(e?.status)&&known.has(e?.code)&&read()===serialized){localStorage.removeItem(key);throw e;}throw uncertain();}
  }
  if(path==='/api/schedule/archive-list'){const a=await actor();if(!a.scheduleDeleteAvailable||a.developerFeaturesEnabled===true&&!a.developerAvailable)throw error('利用権限を確認できません。','forbidden',403);return request('schedule/archive-list',body);}
  if(['/api/tournament/list','/api/tournament/change','/api/tournament/lookup'].includes(path)){const a=await actor();if(!a.tournamentAvailable)throw error('利用権限がありません。','forbidden',403);return request(path.slice(5),body);}
  if(path==='/api/notification/settings'||path==='/api/notification/history'||path==='/api/notification/follow-plan'){const a=await actor();if(!a.notificationAvailable)throw error('利用権限がありません。','forbidden',403);return request(path.slice(5),body);}
  if(/^\/api\/tournament-entry\/(profiles|profile|rank|notice|lookup)$/.test(path))return entryMemberCall(path,body);
  if(path==='/api/member/manage/list')return memberList();
  if(/^\/api\/member\/manage\/(decide|edit|role|withdraw)$/.test(path))return memberChange(path.split('/').pop(),body);
  if(path==='/api/schedule/change')return change(body);
  if(path==='/api/schedule/delete-preview'){if(pending())throw unknown();const a=await actor();if(!a.scheduleDeleteAvailable)throw error('この機能はD1移行中です。','D1_UNSUPPORTED');return request('schedule/delete-preview',body);}
  throw error('この機能はD1移行中です。','D1_UNSUPPORTED');
 }
 async function call(path,body={},onReceiptProgress){
  try{return await dispatch(path,body,onReceiptProgress);}
  catch(e){
   // Preserve known-rejected vs unknown write classifications and journal.
   // A safe fixed operation path/action enables help-desk diagnosis.
   const x=e instanceof Error?e:new Error('操作を完了できませんでした。');
   if(!x.apiPath)x.apiPath=path;
   if(path==='/api/ledger/change'&&['add','edit','delete','confirm','unlock'].includes(body.action))x.apiAction=body.action;
   throw x;
  }
 }
 w.SMD1Transport=Object.freeze({call,pending,observePerformance});
})(window);
