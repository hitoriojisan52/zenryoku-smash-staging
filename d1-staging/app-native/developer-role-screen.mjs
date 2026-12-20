/* #1144: the previous #980/#1005 screen shell is reused, but its shared
 * account/setup/PIN-management protocol is not. Existing LINE PIN authority
 * remains the single server state machine. Only the switch UI is mounted.
 */
const nonceOK=n=>typeof n==='string'&&/^[A-Za-z0-9_-]{16,128}$/.test(n);
const styles='<link rel="stylesheet" href="style.css"><link rel="stylesheet" href="stage-ui.css"><link rel="stylesheet" href="d1-sky-premium.css">';
const shell=(body,script,n)=>'<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>全力☆スマッシュ 権限切替</title>'+styles+'</head><body class="stage-ui" data-sky-theme="premium-sport" data-d1-notice-policy="transient-only"><main class="container">'+body+'</main>'+script+'</body></html>';
const button=(id,label,primary=false,disabled=false)=>'<button type="button" id="'+id+'" class="'+(primary?'btn-blue':'btn-outline')+'"'+(disabled?' disabled':'')+'>'+label+'</button>';
const row=body=>'<div class="modal-actions">'+body+'</div>';
export function renderDeveloperRoleScreen(nonce,stageMiniReturn=false){
 if(!nonceOK(nonce))throw Error('invalid_nonce');
 const html='<header class="app-header"><h1 data-sky-icon="access"><span class="sky-legacy-symbol">🔐 </span>権限切替</h1><div class="header-btns">'+button('refresh','🔄 更新',true)+button('close','✕ 閉じる')+'</div></header><div class="stage-message-region"><p id="message" class="stage-system-message stage-system-message--processing" role="status" aria-live="polite">本人認証を確認しています…</p></div><section class="sky-role-card"><h2>現在の権限：<span id="role">確認中</span></h2><small>画面から切り替える場合は、この画面でパスフレーズを入力してください。</small><div id="reauthRow" class="modal-actions" hidden><button type="button" id="reauth" class="btn-blue">本人認証を更新</button></div></section><section id="switcher" class="sky-role-card" hidden><h2>切替先</h2><label class="dialog-label" for="target">変更する権限</label><select class="dialog-select" id="target"><option value="">選択してください</option><option value="member">メンバー</option><option value="duty">当番担当</option><option value="admin">管理者</option><option value="developer">開発者</option></select>'+row(button('begin','権限切替',true,true))+'<div id="challenge" hidden><p id="summary"></p><label class="dialog-label" for="secret">通常またはマスターパスフレーズ</label><input id="secret" class="dialog-input" type="password" maxlength="128" autocomplete="off" autocapitalize="off" spellcheck="false">'+row(button('cancel','キャンセル')+button('confirm','確定',true,true))+'</div></section>';
 return shell(html,'<script src="d1-ui-interaction.js" nonce="'+nonce+'"></script><script nonce="'+nonce+'">'+(stageMiniReturn?miniReturnScript:'')+clientScript+'</script>',nonce);
}
// SDK only in a separate close shell; never in the credential document.
export function renderDeveloperRoleClose(nonce,id){
 if(!nonceOK(nonce)||!/^\d{5,20}-[A-Za-z0-9]{6,40}$/.test(id||''))throw Error('invalid_close');
 return shell('<header class="app-header"><h1 data-sky-icon="access">権限切替</h1></header><p role="status">画面を閉じてLINEトークに戻ってください。</p><p><a href="/d1-app/liff/?entry=management">運用管理ツールを開く</a></p>','<script src="https://static.line-scdn.net/liff/edge/2/sdk.js"></script><script nonce="'+nonce+'">(async()=>{try{await Promise.race([liff.init({liffId:'+JSON.stringify(id)+'}),new Promise((_,reject)=>setTimeout(()=>reject(Error()),15000))]);if(liff.isInClient()){liff.closeWindow();return;}}catch{}try{window.close()}catch{}})();</script>',nonce);
}
// A bounded same-tab marker only affects post-authorization navigation.
const miniReturnScript=String.raw`;(function(){
 const key='zs-miniapp-nav-v1',home='/d1-app/miniapp-menu',target='/d1-app/liff/role-switch.html';
 function active(){
  try{
   const m=JSON.parse(sessionStorage.getItem(key)||'null'),now=Date.now(),ref=new URL(document.referrer||'about:blank');
   const fresh=Number.isFinite(m?.openedAt)&&m.openedAt<=now&&now-m.openedAt<=30000;
   const reauth=Number.isFinite(m?.roleReauthAt)&&m.roleReauthAt<=now&&now-m.roleReauthAt<=180000;
   return location.pathname===target&&m?.source===home&&m.target===target&&m.until>now&&
    (history.state?.zsMiniRole===target||ref.origin===location.origin&&ref.pathname===home||fresh||reauth);
  }catch{return false}
 }
 if(active())try{history.replaceState({...history.state,zsMiniRole:target},'')}catch{}
 window.SMMiniRoleReturn=()=>{if(!active())return false;try{sessionStorage.removeItem(key);location.replace(home);return true}catch{return false}};
 window.SMMiniRoleReauth=()=>{if(!active())return;try{const m=JSON.parse(sessionStorage.getItem(key));m.roleReauthAt=Date.now();sessionStorage.setItem(key,JSON.stringify(m))}catch{}};
})();`;
// Keep browser code as source text: Worker bundling may inject name helpers
// into function bodies, which are not available in the isolated LIFF document.
const clientScript=String.raw`(function client(){
 'use strict';
 const by=id=>document.getElementById(id),names={member:'メンバー',duty:'当番担当',admin:'管理者',developer:'開発者'},roleOK=r=>typeof r==='string'&&Object.hasOwn(names,r);
 let csrf='',state=null,ticket=null,busy=false,blocked=true,reauth=false,unknown=false,epoch=0,restore=false,timer;
 const message=(text,kind='neutral')=>{const n=by('message');n.textContent=text.replace(/^(?:⚠️|❌|✅)\s*/u,'');n.className='stage-system-message stage-system-message--'+kind;n.hidden=!text};
 const clear=()=>{clearTimeout(timer);ticket=null;by('secret').value='';by('summary').textContent='';};
 const validSecret=()=>/^[0-9]{8}$/.test(by('secret').value)||/^[A-Za-z0-9_-]{12,128}$/.test(by('secret').value);
 function paint(){
  const locked=state?.lockedUntil>Date.now()/1000,usable=!!state&&!blocked&&!reauth&&!locked;
  by('role').textContent=state?names[state.role]:'確認中';
  by('switcher').hidden=!state||reauth;
  by('reauthRow').hidden=!reauth;
  by('challenge').hidden=!ticket||blocked;
  by('refresh').disabled=busy;by('close').disabled=busy;by('reauth').disabled=busy;
  by('target').disabled=busy||!usable||!!ticket;
  by('begin').disabled=busy||!usable||!!ticket||!roleOK(by('target').value)||by('target').value===state.role;
  by('secret').disabled=busy||!usable||!ticket;
  by('confirm').disabled=busy||!usable||!ticket||!validSecret();
  by('cancel').disabled=busy||!ticket;
 }
 async function rpc(path,body){
  let r,j;
  try{r=await fetch('/d1-app/v1/'+path,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'x-zs-request':'1',...(body===undefined?{}:{'content-type':'application/json','x-csrf-token':csrf})},signal:AbortSignal.timeout(15000),...(body===undefined?{}:{body:JSON.stringify(body)})});j=await r.json()}catch{throw Error('result_unknown')}
  if(!r.ok||j?.ok!==true)throw Error(r.status===401||r.status===403?'auth':r.status===400?'invalid_input':'result_unknown');
  return j.data;
 }
 const call=body=>rpc('developer/role-switch',body);
 function invalid(err,writing){
  clear();blocked=true;csrf='';state=null;
  if(err?.message==='auth'){reauth=true;message((writing?'処理結果は再送せず、':'')+'権限切替の利用資格または本人認証を確認してください。','error')}
  else{unknown=unknown||writing;message(writing?'権限切替の結果を確認できません。再送せず、右上の「更新」で現在の権限を確認してください。':'現在の権限を確認できません。右上の「更新」で確認してください。',writing?'warning':'error')}
 }
 async function run(fn,writing=false){
  if(busy||document.hidden)return;
  busy=true;const token=epoch;paint();
  try{await fn(()=>token===epoch&&!document.hidden)}
  catch(e){if(token===epoch&&!document.hidden)invalid(e,writing);else if(writing)unknown=true}
  finally{busy=false;paint();if(restore&&!document.hidden){restore=false;void refresh()}}
 }
 function refresh(){
  // LIFF can start the document while its WebView is still hidden.
  // Queue one read-only refresh for the next visible lifecycle event.
  if(document.hidden){restore=true;return;}
  return run(async current=>{
   clear();state=null;blocked=true;reauth=false;csrf='';by('target').value='';paint();message('現在の権限を確認しています…','processing');
   const s=await rpc('auth/session');if(!current())return;if(s?.active!==true||typeof s.csrfToken!=='string')throw Error('auth');csrf=s.csrfToken;
   const v=await call({action:'status'});if(!current())return;
   if(v?.code!=='ready'||!roleOK(v.role)||!Number.isSafeInteger(v.lockedUntil)||v.lockedUntil<0)throw Error('result_unknown');
   state=v;blocked=false;
   if(unknown){message('現在の権限を確認しました。前の処理は再送せず、表示された権限を確認してください。','warning');unknown=false}
   else if(v.lockedUntil>Date.now()/1000)message('権限切替はロック中です。解除後に更新してください。','warning');
   else message('');
  });
 }
 function expiry(){
  clearTimeout(timer);if(!ticket)return;
  timer=setTimeout(()=>{if(!ticket)return;clear();paint();message('権限切替の有効期限が切れました。最初からやり直してください。','warning')},Math.max(0,Math.min(180000,ticket.expiresAt*1000-Date.now())));
 }
 function outcome(v){
  if(v?.code==='locked'&&Number.isSafeInteger(v.lockedUntil)){clear();state.lockedUntil=v.lockedUntil;blocked=false;message(v.text,'warning');return true}
  if(v?.code==='expired'||v?.code==='setup_required'){clear();blocked=true;message(v.text+' 右上の「更新」で確認してください。','warning');return true}
  return false;
 }
 by('refresh').addEventListener('click',()=>{void refresh()});
 by('target').addEventListener('change',paint);by('secret').addEventListener('input',paint);
 by('begin').addEventListener('click',()=>{if(by('begin').disabled)return;const target=by('target').value;void run(async current=>{
  message('権限切替の準備をしています…','processing');const v=await call({action:'begin',target,requestId:crypto.randomUUID()});if(!current()){unknown=true;return}
  if(outcome(v))return;
  if(v?.code==='unchanged'&&roleOK(v.role)){state.role=v.role;by('target').value='';message(v.text);return}
  if(v?.code!=='pending'||!roleOK(v.role)||v.target!==target||!/^[a-f0-9]{64}$/.test(v.ticket||'')||!Number.isSafeInteger(v.expiresAt))throw Error('result_unknown');
  state.role=v.role;ticket=v;by('summary').textContent=names[v.role]+' → '+names[target];message('3分以内にパスフレーズを入力してください。');expiry();
 },true)});
 by('cancel').addEventListener('click',()=>{if(busy)return;clear();by('target').value='';message('権限切替を取り消しました。');paint()});
 by('confirm').addEventListener('click',()=>{if(by('confirm').disabled)return;const selected=ticket,secret=by('secret').value;by('secret').value='';void run(async current=>{
  message('権限切替を確認しています…','processing');const v=await call({action:'confirm',ticket:selected.ticket,secret,requestId:crypto.randomUUID()});if(!current()){unknown=true;return}
  if(outcome(v))return;
  if(v?.code==='credential_mismatch'&&Number.isSafeInteger(v.remaining)){message(v.text,'warning');return}
  if(v?.code!=='changed'||v.changed!==true||v.role!==selected.target||!Number.isSafeInteger(v.version))throw Error('result_unknown');
  clear();state.role=v.role;blocked=true;by('target').value='';message(v.text,'success');
  window.SMMiniRoleReturn?.();
 },true)});
 const leave=path=>{if(busy)return;epoch++;clear();csrf='';state=null;blocked=true;paint();location.replace(path)};
 by('close').addEventListener('click',()=>{if(busy)return;epoch++;clear();csrf='';state=null;blocked=true;paint();if(!window.SMMiniRoleReturn?.())location.replace('/d1-app/liff/role-switch-close.html')});
 by('reauth').addEventListener('click',()=>{if(!busy)window.SMMiniRoleReauth?.();leave('/d1-app/liff/?entry=roleSwitch')});
 function invalidate(){epoch++;if(busy)unknown=true;clear();csrf='';state=null;blocked=true;restore=true;paint()}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)invalidate();else if(!busy&&restore){restore=false;void refresh()}});
 window.addEventListener('pagehide',invalidate);window.addEventListener('pageshow',e=>{if(!document.hidden&&!busy&&(e.persisted||restore)){restore=false;void refresh()}});
 void refresh();
})();`;
