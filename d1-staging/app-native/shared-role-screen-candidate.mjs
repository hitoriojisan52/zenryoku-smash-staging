// Candidate only. Existing same-origin BFF; no browser storage or URL secrets.
function client(){
 const by=id=>document.getElementById(id),names={member:'メンバー',duty:'当番担当',admin:'管理者',developer:'開発者'};
 const ids=['secret','pin','pinConfirm','master','masterConfirm','newPin','newConfirm','rotateMaster','currentPin'];
 const updateGuide='画面右上の「更新」で最新状態を確認してください。';
 let csrf='',state=null,ticket=null,busy=false,unknown=false,reauth=false,expiresAt=0,expiryTimer,visibilityEpoch=0,restorePending=false;
 // Only in-memory, non-secret receipt identity. Never keep input or tokens in storage/URL.
 let pinPending=null,pinNotice=null,outcome=null,focusOrigin='',recoveryId=null,pinSeen=false;
 const message=(kind,text,persistent=false)=>{
  for(const note of [outcome,pinNotice])if(note){if(!text.includes(note.text))text=note.text+(text?' '+text:'');persistent=true;if(note.kind==='unknown'&&kind!=='busy')kind='error'}
  if(reauth&&kind!=='busy'&&!text.includes('本人認証を更新')){text+=(text?' ':'')+'「本人認証を更新」から再認証してください。';kind='error';persistent=true}
  const node=by('message');node.className='message '+kind+(kind==='success'||kind==='warning'?' stage-system-message stage-system-message--'+kind:'');node.dataset.skyTransient=String(!persistent&&(kind==='success'||kind==='warning'));node.textContent=text
 };
 const clear=()=>{ids.forEach(id=>by(id).value='');by('currentPin').hidden=true};
 const invalidate=(auth=true)=>{
  const focused=document.activeElement?.id||focusOrigin;
  visibilityEpoch++;clearTimeout(expiryTimer);expiryTimer=undefined;expiresAt=0;csrf='';state=null;ticket=null;unknown=true;reauth=auth;by('target').value='';by('role').textContent=auth?'本人認証が必要':'利用資格を確認できません';clear();
  if(auth&&!document.hidden&&[...ids,'target','begin','confirm','cancel','setupSave','showPin','pinSave','pinRecover'].includes(focused))by('reauth').focus?.();
 };
 const authMessage=()=>message('error','本人認証の有効期限が切れたか、認証状態が変わりました。「本人認証を更新」から再認証してください。再送は行いません。',true);
 const expired=()=>expiresAt>0&&Date.now()>=expiresAt;
 const scheduleExpiry=()=>{clearTimeout(expiryTimer);expiryTimer=setTimeout(()=>{if(expired()){invalidate();paint();authMessage()}else if(expiresAt>0)scheduleExpiry()},Math.min(2147483647,Math.max(0,expiresAt-Date.now())))};
 const paint=()=>{
  by('setup').hidden=!state?.setupAvailable||unknown;by('switcher').hidden=!state?.configured||unknown;
  by('pinManager').hidden=!state?.configured||state.role!=='developer'||unknown;by('challenge').hidden=!ticket||unknown;
  by('reauth').className='button'+(reauth?' primary':'');
  by('refresh').textContent=busy?'更新中…':'🔄 更新';
  for(const id of ['refresh','begin','confirm','cancel','setupSave','showPin','pinSave','pinRecover'])by(id).disabled=busy||id!=='refresh'&&(unknown||reauth);
  by('pinSave').disabled=busy||unknown||reauth||!!pinPending;
  by('pinRecover').hidden=!pinPending||!recoveryId;by('pinRecover').disabled=busy||unknown||reauth||!recoveryId;
  by('begin').disabled=busy||unknown||reauth||!state?.configured||!!ticket||!Object.hasOwn(names,by('target').value)||by('target').value===state?.role;
  by('target').disabled=busy||unknown||reauth||!!ticket;
 };
 const api=async(path,body)=>{
  let r,j;try{r=await fetch('/d1-app/v1/'+path,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'x-zs-request':'1',...(body===undefined?{}:{'content-type':'application/json','x-csrf-token':csrf})},signal:AbortSignal.timeout(15000),...(body===undefined?{}:{body:JSON.stringify(body)})});j=await r.json()}catch{throw Error('result_unknown')}
  if(!r.ok||j?.ok!==true){
   const expected={invalid_input:400,unauthorized:401,forbidden:403,forbidden_origin:403,forbidden_csrf:403,shared_role_reauth_required:403,credential_mismatch:403,last_admin:403,not_found:404,method_not_allowed:405,conflict:409,json_required:415,pin_locked:429,result_unknown:503,unavailable:503};
   const code=j?.ok===false&&typeof j.error==='string'&&Object.hasOwn(expected,j.error)&&expected[j.error]===r.status?j.error:'result_unknown';
   if(['unauthorized','forbidden_csrf','shared_role_reauth_required'].includes(code))throw Error('reauth_required');
   throw Error(code);
  }return j.data;
 };
 const rpc=(name,body={})=>{if(reauth||expired()||!csrf)throw Error('reauth_required');return api('shared-role/'+name,body)};
 const deadline=v=>Number.isSafeInteger(v)&&v>0&&v<=Math.floor(Number.MAX_SAFE_INTEGER/1000);
 const currentEpoch=epoch=>{if(epoch!==visibilityEpoch||document.hidden)throw Error('stale_view');if(reauth||expired())throw Error('reauth_required')};
 const readSession=async()=>{
  const a=await api('auth/session');
  if(a?.authenticated===false)throw Error('reauth_required');
  if(a?.authenticated===true&&a.active===false)throw Error('ineligible');
  if(a?.sharedRoleAvailable===false)throw Error('reauth_required');
  if(a?.authenticated!==true||a.active!==true||a.sharedRoleAvailable!==true||typeof a.csrfToken!=='string'||!a.csrfToken||!deadline(a.expiresAt))throw Error('unavailable');
  if(a.expiresAt*1000<=Date.now())throw Error('reauth_required');
  return a;
 };
 const pinOk=v=>/^[0-9]{8}$/.test(v),masterOk=v=>/^[A-Za-z0-9_-]{12,128}$/.test(v);
 const refresh=async()=>{
  const epoch=visibilityEpoch;
  clearTimeout(expiryTimer);expiryTimer=undefined;expiresAt=0;csrf='';state=null;ticket=null;clear();unknown=false;reauth=false;by('target').value='';by('role').textContent='確認中';paint();
  const a=await readSession();currentEpoch(epoch);csrf=a.csrfToken;expiresAt=a.expiresAt*1000;scheduleExpiry();
  const v=await rpc('status');currentEpoch(epoch);
  if(typeof v?.configured!=='boolean'||typeof v.setupAvailable!=='boolean'||!Object.hasOwn(names,v.role)||!deadline(v.proofExpiresAt))throw Error('unavailable');
  expiresAt=Math.min(expiresAt,v.proofExpiresAt*1000);if(expired())throw Error('reauth_required');scheduleExpiry();
  if(!['idle','pending','committed','cancelled'].includes(v.pinChangeState))throw Error('unavailable');
  const wasPending=!!pinPending;
  if(v.pinChangeState==='pending'){
   const canRecover=v.role==='developer';
   if(canRecover?(typeof v.pinRecoveryId!=='string'||!/^SR-REC-[a-f0-9]{64}$/.test(v.pinRecoveryId)):v.pinRecoveryId!==undefined)throw Error('unavailable');
   pinPending=true;recoveryId=canRecover?v.pinRecoveryId:null;pinNotice={kind:'unknown',text:canRecover?'通常パスフレーズ変更の結果を確認できません。再送せず、結果の確認または未適用の確定を行ってください。':'通常パスフレーズ変更の結果を確認できません。再送せず、右上の「更新」で状態を確認してください。未適用の確定には現在の開発者権限が必要です。'};
  }else{
   if(v.pinChangeState==='committed'&&(!Number.isSafeInteger(v.pinChangeVersion)||v.pinChangeVersion<2))throw Error('unavailable');
   if(wasPending&&v.pinChangeState==='idle'&&recoveryId)throw Error('unavailable');
   pinPending=null;recoveryId=null;pinNotice=null;
   if(wasPending||!pinSeen){
    if(v.pinChangeState==='committed')pinNotice={kind:'confirmed',text:'直近の通常パスフレーズの変更完了を確認しました。'};
    if(v.pinChangeState==='cancelled')pinNotice={kind:'confirmed',text:'直近の通常パスフレーズ変更は未適用と確定しました。'};
   }
  }
  pinSeen=true;state=v;by('role').textContent=names[v.role];
  const success=outcome?.kind==='confirmed'?outcome.success||outcome.text:pinNotice?.kind==='confirmed'?pinNotice.text:null;
  if(outcome?.kind==='confirmed')outcome=null;if(pinNotice?.kind==='confirmed')pinNotice=null;
  message(success?'success':v.configured?'neutral':'warning',success|| (v.configured?'変更する権限を選択してください。':v.setupAvailable?'初回設定を行ってください。':'初期管理者の設定完了後に利用できます。'),!success);
 };
 const restore=()=>{restorePending=true;if(!busy&&!document.hidden){restorePending=false;return run(refresh)}};
 const postRefreshFailure=(error,prefix)=>{
  outcome={kind:'confirmed',text:prefix,success:outcome?.success||outcome?.text};
  if(error?.message==='stale_view'){return}
  if(error?.message==='reauth_required'){invalidate();message('error','本人認証を更新して最新状態を確認してください。再送は行わないでください。',true)}
  else if(error?.message==='ineligible'){invalidate(false);message('error','現在の利用資格を確認できません。再送は行わないでください。',true)}
  else{unknown=true;message('error','再送せず、'+updateGuide,true)}
 };
 const afterWrite=async(epoch,success,prefix)=>{
  outcome={kind:'confirmed',text:success,success};
  if(epoch!==visibilityEpoch||document.hidden){if(reauth)authMessage();else message('success','',true);return}
  try{await refresh()}catch(e){postRefreshFailure(e,prefix);return}
 };
 const run=async(fn,writing=false)=>{
  if(busy)return;const epoch=visibilityEpoch;focusOrigin=document.activeElement?.id||'';busy=true;paint();message('busy','処理中…',true);
  try{await fn()}catch(e){
   ticket=null;clear();const code=e?.message;
   if(writing&&['result_unknown','unavailable'].includes(code)){
    if(pinPending&&!pinNotice)pinNotice={kind:'unknown',text:'通常パスフレーズ変更の結果を確認できません。再送せず、変更完了が確認できるまで変更操作を停止します。'};
    else outcome={kind:'unknown',text:'結果を確認できません。再送せず、現在の設定・権限を確認してください。'};
   }
   if(code==='stale_view'){}
   else if(reauth){authMessage()}
   else if(code==='reauth_required'){invalidate();authMessage()}
   else if(code==='ineligible'){invalidate(false);message('error','現在の利用資格を確認できません。管理者にご確認ください。',true)}
   else if(code==='result_unknown'||code==='unavailable'){unknown=true;message('error',updateGuide,true)}
   else if(code==='last_admin')message('warning','最後の管理者の自己降格にはマスターパスフレーズが必要です。');
   else if(code==='pin_locked')message('warning','認証試行が制限されています。時間をおいてからご確認ください。');
   else if(code==='conflict'){unknown=true;message('warning','有効期限または権限が変わりました。'+updateGuide,true)}
   else if(code==='credential_mismatch'||code==='forbidden'){
    if(epoch!==visibilityEpoch||document.hidden){return}
    if(!state){unknown=true;message('error','利用資格または現在の状態を確認できません。'+updateGuide,true);return}
    const previous=state?.role,previousSetup=state?.setupAvailable;
    try{await refresh();
     if(state?.role!==previous||state?.setupAvailable!==previousSetup)message('warning','現在の権限または利用資格が変わりました。最新状態を表示しています。',true);
     else message('warning',code==='credential_mismatch'?'パスフレーズが一致しません。入力内容を確認してください。':'利用権限を確認してください。',true)
    }catch(e){if(e?.message==='stale_view'){}else if(e?.message==='reauth_required'){invalidate();authMessage()}else if(e?.message==='ineligible'){invalidate(false);message('error','現在の利用資格を確認できません。管理者にご確認ください。',true)}else{unknown=true;message('error','本人認証の状態を確認できません。再送せず、'+updateGuide,true)}}
   }
   else message('error','入力内容または利用権限を確認してください。');
  }finally{busy=false;focusOrigin='';paint();if(restorePending&&!document.hidden){restorePending=false;void run(refresh)}}
 };
 by('refresh').addEventListener('click',()=>run(refresh));by('target').addEventListener('change',paint);
 by('begin').addEventListener('click',()=>run(async()=>{
  const to=by('target').value;if(!state?.configured||!Object.hasOwn(names,to)||to===state.role)return;
  const epoch=visibilityEpoch,v=await rpc('begin',{to});currentEpoch(epoch);if(v?.unchanged===true){await refresh();return}
  if(v?.request?.from!==state.role||v.request.to!==to||typeof v.tag!=='string'||!Number.isSafeInteger(v.request.expiresAt))throw Error('unavailable');
  ticket=v;by('summary').textContent=names[state.role]+' → '+names[to];message('neutral','3分以内かつ本人証明の有効期限内にパスフレーズを入力してください。',true);
 }));
 by('cancel').addEventListener('click',()=>{if(!busy){ticket=null;clear();paint();message('neutral','権限切替を取り消しました。')}});
 by('confirm').addEventListener('click',()=>run(async()=>{
  const secret=by('secret').value;if(!ticket)return;if(!pinOk(secret)&&!masterOk(secret)){message('warning','入力形式を確認してください。');return}
  const t=ticket,epoch=visibilityEpoch;ticket=null;clear();if(Date.now()>=t.request.expiresAt)throw Error('conflict');
  if(!pinPending)outcome=null;
  const v=await rpc('confirm',{...t,secret});if(v?.changed!==true||v.role!==t.request.to)throw Error('result_unknown');
  await afterWrite(epoch,names[v.role]+'に権限を変更しました。閉じて画面を開き直してください。','権限切替は完了しましたが、最新状態を取得できません。');
 },true));
 by('setupSave').addEventListener('click',()=>run(async()=>{
  if(!state?.setupAvailable)return;const pin=by('pin').value,confirm=by('pinConfirm').value,master=by('master').value;
  if(!pinOk(pin)||pin!==confirm||!masterOk(master)||master!==by('masterConfirm').value){message('warning','パスフレーズと確認入力を確認してください。');return}
  const epoch=visibilityEpoch;clear();if(!pinPending)outcome=null;
  if((await rpc('setup',{pin,confirm,master}))?.configured!==true)throw Error('result_unknown');
  await afterWrite(epoch,'共通パスフレーズを設定しました。','初回設定は完了しましたが、最新状態を取得できません。');
 },true));
 by('showPin').addEventListener('click',()=>run(async()=>{
  if(state?.role!=='developer')return;
  if(!by('currentPin').hidden){by('currentPin').value='';by('currentPin').hidden=true;message('neutral','');return}
  const epoch=visibilityEpoch,v=await rpc('pin-status');currentEpoch(epoch);if(!pinOk(v?.current))throw Error('unavailable');by('currentPin').value=v.current;by('currentPin').hidden=false;message('neutral','');
 }));
 by('pinSave').addEventListener('click',()=>run(async()=>{
  if(state?.role!=='developer'||pinPending)return;const next=by('newPin').value,confirm=by('newConfirm').value,master=by('rotateMaster').value;
  if(!pinOk(next)||next!==confirm||!masterOk(master)){message('warning','新しい通常パスフレーズとマスターを確認してください。');return}
  const epoch=visibilityEpoch;clear();outcome=null;pinNotice=null;pinPending=true;
  // The secret is sent only after a durable reservation has been acknowledged.
  let prepared;try{prepared=await rpc('pin-change',{prepare:true});currentEpoch(epoch)}catch(e){if(e?.message==='stale_view')throw Error('result_unknown');throw e}
  if(prepared?.prepared!==true||typeof prepared.operationId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(prepared.operationId))throw Error('result_unknown');
  let v;try{v=await rpc('pin-change',{next,confirm,master,operationId:prepared.operationId})}catch(e){
   // Even an explicit rejection can leave a reserved operation. Read
   // the authoritative server state rather than locally unlocking.
   if(['credential_mismatch','pin_locked','forbidden','conflict'].includes(e?.message)){try{await refresh()}catch{}}
   throw e;
  }
  if(v?.changed!==true||!Number.isSafeInteger(v.version)||v.version<2)throw Error('result_unknown');
  pinPending=null;pinNotice=null;recoveryId=null;
  await afterWrite(epoch,'通常パスフレーズを変更しました。','パスフレーズ変更は完了しましたが、最新状態を取得できません。');
 },true));
 by('pinRecover').addEventListener('click',()=>run(async()=>{
  if(state?.role!=='developer'||!recoveryId||!pinPending)return;
  const epoch=visibilityEpoch,id=recoveryId;
  const v=await rpc('pin-change',{reconcile:id});
  if(!['committed','cancelled'].includes(v?.pinChangeState))throw Error('result_unknown');
  await afterWrite(epoch,v.pinChangeState==='committed'?'通常パスフレーズの変更完了を確認しました。':'通常パスフレーズ変更は未適用と確定しました。','処理結果は確定しましたが、最新状態を取得できません。');
 },true));
 by('close').addEventListener('click',()=>{invalidate();paint()});
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){visibilityEpoch++;ticket=null;clear();unknown=true;restorePending=true;if(reauth||expired()){invalidate();authMessage()}else if(!busy)message('neutral','復帰時に最新状態を確認します。',true);paint()}
  else if(reauth||expired()){if(expired())invalidate();restorePending=false;paint();authMessage()}
  else if(restorePending)restore();
 });
 window.addEventListener('pagehide',()=>{invalidate();paint()});
 window.addEventListener('pageshow',e=>{if(e.persisted)restore()});
 run(refresh);
}
export function renderSharedRolePage(nonce){
 if(typeof nonce!=='string'||!/^[A-Za-z0-9_-]{16,128}$/.test(nonce))throw Error('invalid_nonce');
 const input=(id,label,number=false)=>'<label for="'+id+'">'+label+'</label><input id="'+id+'" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" '+(number?'inputmode="numeric" maxlength="8"':'maxlength="128"')+'>';
 const button=(id,label,primary=false)=>'<button id="'+id+'" type="button"'+(primary?' class="btn-blue primary"':' class="btn-outline"')+'>'+label+'</button>';
 const row=body=>'<div class="row">'+body+'</div>';
 const css='*{box-sizing:border-box}body{margin:0;background:#f3f8ff;color:#182e45;font:16px system-ui,sans-serif}main{width:100%;max-width:920px;margin:auto;padding:8px}.header-btns{margin-inline-start:auto}header{display:flex;align-items:center;gap:8px;justify-content:space-between;padding:10px 12px;border:1px solid #c3d9ee;background:linear-gradient(120deg,#e4f2ff,#f7fbff);border-radius:12px}h1{font-size:var(--sky-screen-title-size,20px);margin:0;display:flex;align-items:center;min-width:0}.header-actions{display:flex;align-items:center;gap:5px;flex:none}.header-actions button,.header-actions a{padding-inline:8px;white-space:nowrap}.close{background:#f2f4f6!important;color:#364657!important}.message:empty{display:none}.message.neutral{background:#f0f3f6;border-color:#d5dfe8;color:#44576b}.message.busy::before{content:"";display:inline-block;width:13px;height:13px;border:2px solid #b7d4f2;border-top-color:#1565a8;border-radius:50%;margin-right:6px;animation:role-spin .8s linear infinite}@keyframes role-spin{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){.message.busy::before{animation:none}}h2{font-size:17px;margin:0 0 8px}section{margin:10px 0;padding:12px;border:1px solid #d1deeb;border-radius:10px;background:white}p{margin:8px 0;line-height:1.5}label{display:block;margin:8px 0 3px;font-weight:600}input,select{display:block;width:100%;border:1px solid #a9bdd2;border-radius:6px;padding:10px;font:inherit;background:white;color:inherit;min-height:44px}button,a.button{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:9px 13px;border:1px solid #b5c9dd;border-radius:7px;background:#eef6ff;color:#164b80;font:inherit;text-decoration:none;cursor:pointer}button.primary,a.button.primary{background:#1767c4;border-color:#1767c4;color:white}button:disabled{background:#e5e7eb;color:#637081;border-color:#c8ced5;opacity:1;cursor:default}.row{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-top:10px}.message{margin:10px 0;padding:10px;border-radius:7px;background:#e9f3ff;border:1px solid #b7d4f2;color:#154d83}.message.success{background:#e9f8ed;border-color:#b0ddba;color:#166534}.message.warning{background:#fff5d7;border-color:#ecd18b;color:#775300}.message.error{background:#feecec;border-color:#edb2b2;color:#a12121}[hidden]{display:none!important}small{font-size:13px;color:#536b84}';
 const html='<header class="app-header"><h1 data-sky-icon="access"><span class="sky-legacy-symbol">🔐 </span>権限切替</h1><div class="header-actions header-btns"><button id="refresh" type="button" class="btn-blue">🔄 更新</button><a id="close" class="button close" href="/d1-app/liff/?entry=sharedRoleClose">✕ 閉じる</a></div></header><div class="stage-message-region"><div id="message" class="message busy" role="status" aria-live="polite">本人認証を確認しています…</div></div><section><h2>現在の権限：<span id="role">確認中</span></h2><small>パスフレーズはLINEトークに送らず、この画面で入力してください。</small>'+row('<a id="reauth" class="button" href="/d1-app/liff/?entry=sharedRole">本人認証を更新</a>')+'</section><section id="switcher" hidden><h2>切替先</h2><label for="target">変更する権限</label><select id="target"><option value="">選択してください</option><option value="member">メンバー</option><option value="duty">当番担当</option><option value="admin">管理者</option><option value="developer">開発者</option></select>'+row(button('begin','権限切替',true))+'<div id="challenge" hidden><p id="summary"></p>'+input('secret','通常またはマスターパスフレーズ')+row(button('cancel','キャンセル')+button('confirm','確定',true))+'</div></section><section id="setup" hidden><h2>共通パスフレーズ 初回設定</h2><small>初期管理者本人のみ設定できます。マスターは後から表示・変更できません。安全に保管してください。</small>'+input('pin','通常（数字8桁）',true)+input('pinConfirm','通常（確認）',true)+input('master','マスター（英数字・_・-、12〜128文字）')+input('masterConfirm','マスター（確認）')+row(button('setupSave','確定',true))+'</section><section id="pinManager" hidden><h2>通常パスフレーズ設定</h2>'+row(button('showPin','現在の通常パスフレーズ 表示／非表示'))+'<input id="currentPin" aria-label="現在の通常パスフレーズ" type="text" readonly autocomplete="off" hidden>'+input('newPin','新しい通常（数字8桁）',true)+input('newConfirm','新しい通常（確認）',true)+input('rotateMaster','マスターパスフレーズ')+row(button('pinRecover','結果を確定（未適用なら取り消し）')+button('pinSave','更新',true))+'</section>';
 return '<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>全力☆スマッシュ 権限切替</title><link rel="stylesheet" href="d1-sky-premium.css"><style nonce="'+nonce+'">'+css+'</style></head><body class="stage-ui" data-sky-theme="premium-sport" data-d1-notice-policy="transient-only"><main class="container">'+html+'</main><script src="d1-ui-interaction.js" nonce="'+nonce+'"></script><script nonce="'+nonce+'">('+client.toString()+')();</script></body></html>';
}

// Isolated close shell: the SDK never runs in a document containing credentials.
export function renderSharedRoleClosePage(nonce,liffId,configured){
 if(typeof nonce!=='string'||!/^[A-Za-z0-9_-]{16,128}$/.test(nonce)||!/^\d{5,20}-[A-Za-z0-9]{6,40}$/.test(liffId||''))throw Error('invalid_close');
 return '<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>全力☆スマッシュ</title><link rel="stylesheet" href="d1-sky-premium.css"><body data-sky-theme="premium-sport"><main class="container"><header class="app-header"><h1 data-sky-icon="access">権限切替</h1></header><p role="status">画面を閉じてLINEトークに戻ってください。</p>'+(configured?'<p><a href="/d1-app/liff/?entry=management">運用管理ツールを開く</a></p>':'')+'</main><script src="https://static.line-scdn.net/liff/edge/2/sdk.js"></script><script nonce="'+nonce+'">(async()=>{try{await Promise.race([liff.init({liffId:'+JSON.stringify(liffId)+'}),new Promise((_,reject)=>setTimeout(()=>reject(Error()),15000))]);if(liff.isInClient()){liff.closeWindow();return;}}catch{}try{window.close()}catch{}})();</script></body></html>';
}
