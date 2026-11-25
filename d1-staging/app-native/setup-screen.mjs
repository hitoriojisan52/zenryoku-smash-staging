/** Candidate same-origin initial setup UI. The deployed auth-only stage
 * denies /d1-app/setup/ and all setup APIs until separately approved.
 */
const style='body{font-family:system-ui,sans-serif;margin:0;background:#f5f7fb;color:#182334}main{max-width:520px;margin:16px auto;padding:16px;background:#fff;border-radius:12px}h1{font-size:21px}h2{font-size:18px}label{display:block;margin:10px 0}input,button{box-sizing:border-box;width:100%;padding:10px;font-size:16px;border:1px solid #a6b6c9;border-radius:6px}button{background:#1767c4;color:#fff;margin:4px 0}button:disabled{opacity:.45}button.secondary{background:#fff;color:#1767c4}fieldset{border:0;padding:0}#msg{padding:10px;border:1px solid #9dbdf0;border-radius:6px}#msg.info{background:#eef4ff}#msg.success{background:#e8f7eb;border-color:#8ac698}#msg.warning{background:#fff4d7;border-color:#e4bf67}#msg.error{background:#feecec;border-color:#dc8686}.spinner{display:inline-block;width:12px;height:12px;border:2px solid #a8c4ec;border-top-color:#1767c4;border-radius:50%;animation:spin 1s linear infinite;margin-right:6px}@keyframes spin{to{transform:rotate(360deg)}}[hidden]{display:none!important}';
// Literal browser source: never serialize a server-bundled function.
const clientSource=String.raw`(function client(){
 const by=id=>document.getElementById(id),msg=by('msg'),key=by('key'),fields=by('fields'),preview=by('preview'),refresh=by('refresh'),prepare=by('prepare'),commit=by('commit'),cancel=by('cancel'),lookup=by('lookup'),admin=by('admin'),opening=by('opening');
 const journal='zs-app-initial-setup-pending-v1';
 let state=null,csrf='',intent=null,ticket=null,busy=false,review=false,acknowledged=null;
 const validJournal=v=>v&&Object.keys(v).length===2&&['setup.admin','setup.opening'].includes(v.operation)&&typeof v.operationId==='string'&&/^[A-Za-z0-9_-]{12,80}$/.test(v.operationId);
 function readJournal(){const raw=localStorage.getItem(journal);if(raw===null)return null;const v=JSON.parse(raw);if(!validJournal(v))throw Error('journal');return v;}
 const sameJournal=(v,t)=>v&&v.operation===t.operation&&v.operationId===t.operationId;
 function message(t,text){msg.className=t;msg.textContent=text;if(t==='info'){const sp=document.createElement('span');sp.className='spinner';sp.setAttribute('aria-hidden','true');msg.prepend(sp);}}
 function paint(){
  const editing=!!state&&!intent&&!ticket&&!review&&!busy&&!acknowledged&&state.state!=='ready';
  admin.hidden=state?.state!=='uninitialized';opening.hidden=state?.state!=='admin_ready';
  fields.disabled=!editing;key.disabled=busy||!!intent||review||!!acknowledged||ticket?.operation==='setup.opening';
  prepare.disabled=!editing;commit.disabled=busy||!intent||!!ticket||review||acknowledged;
  cancel.disabled=commit.disabled;lookup.disabled=busy||!ticket||review;
  refresh.disabled=busy||!!intent||!!ticket||review;
  preview.hidden=!intent;preview.textContent=intent?intent.operation==='setup.admin'?
   '氏名：'+intent.displayName+' ／ 氏名カナ：'+intent.nameKana:
   '開始日：'+intent.openingDate+' ／ 初期残高：'+intent.amountYen+'円':'';
 }
 async function api(path,body,secret=''){
  const headers={'x-zs-request':'1','x-csrf-token':csrf};
  if(secret)headers['x-setup-authorization']=secret;
  if(body!==undefined)headers['content-type']='application/json';
  const r=await fetch('/d1-app/v1/'+path,{method:body===undefined?'GET':'POST',headers,credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000),...(body===undefined?{}:{body:JSON.stringify(body)})});
  return {status:r.status,json:await r.json()};
 }
 async function load(){
  if(busy||intent||ticket||review)return;busy=true;state=null;paint();message('info','初期設定の状態を確認しています…');
  try{
   const login=await api('auth/session');if(login.status===401){message('warning','認証画面に戻り、VivaldiでLINE本人認証を行ってください。');return;}
   if(login.status!==200||!login.json.data?.authenticated)throw Error('login');
   csrf=login.json.data.csrfToken;
   const x=await api('setup/status',undefined,key.value);
   if(x.status===403){message('warning','初期設定の許可を確認できません。登録済みの初期設定許可コードを貼り付けて「状態確認」を押してください。');return;}
   if(x.status!==200)throw Error();
   const v=x.json.data;if(!((v?.state==='uninitialized'&&v.generation===0)||(v?.state==='admin_ready'&&v.generation===1)||(v?.state==='ready'&&v.generation===2)))throw Error();
   if(acknowledged){
    if(v.generation<acknowledged.generation)throw Error();
    // Never remove another tab's pending operation or unlock on local evidence alone.
    if(!sameJournal(readJournal(),acknowledged)){review=true;throw Error('journal changed');}
    localStorage.removeItem(journal);acknowledged=null;
   }
   state=v;key.hidden=v.state!=='uninitialized';by('keyLabel').hidden=key.hidden;
   if(key.hidden)key.value='';
   message(v.state==='ready'?'success':'warning',v.state==='ready'?'初期設定は完了しています。':'必要項目を入力し、内容を確認してください。');
  }catch(e){message('error','状態を確認できません。保存せず、認証画面または状態確認へ戻ってください。');}
  finally{busy=false;paint();}
 }
 function createIntent(){
  if(prepare.disabled)return;
  if(state.state==='uninitialized'){
   const n=by('displayName').value,k=by('nameKana').value.normalize('NFKC').replace(/[\s\u3000]+/g,'');
   const nameField=by('displayName'),kanaField=by('nameKana');
   nameField.setCustomValidity(!n.trim()||n.length>80?'氏名を入力してください。':'');
   kanaField.setCustomValidity(!/^[ァ-ヶー・]{1,80}$/.test(k)?'氏名カナは全角カタカナで入力してください。':'');
   if(!nameField.reportValidity()||!kanaField.reportValidity())return;
   intent={operation:'setup.admin',expectedGeneration:0,displayName:n,nameKana:k};
  }else{
   const d=by('openingDate').value,a=by('amountYen').value,n=Number(a);
   if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!/^(0|[1-9][0-9]*)$/.test(a)||!Number.isSafeInteger(n)){message('error','開始日と0以上の整数円を明示入力してください。');return;}
   intent={operation:'setup.opening',expectedGeneration:1,openingDate:d,amountYen:n};
  }
  message('warning','入力内容を確認し、確定してください。');paint();
 }
 function validReceipt(v,t){
  return v?.operationId===t.operationId&&(t.operation==='setup.admin'?
   v.state==='admin_ready'&&v.generation===1&&/^M-[a-f0-9-]{36}$/i.test(v.memberId||''):
   v.state==='ready'&&v.generation===2&&/^OPENING-[a-f0-9-]{36}$/i.test(v.openingRowId||'')&&/^\d{4}-\d{2}-\d{2}$/.test(v.openingDate||'')&&Number.isSafeInteger(v.amountYen)&&v.amountYen>=0&&
   (t.recovered===true||(v.openingDate===t.openingDate&&v.amountYen===t.amountYen)));
 }
 function finish(v,t){
  // Journal contains only operation identity, even after commit; a reload
  // must still obtain the authenticated server receipt before unlocking.
  acknowledged={operation:t.operation,operationId:t.operationId,generation:v.generation};ticket=null;intent=null;key.value='';
  try{if(!sameJournal(readJournal(),t))throw Error('journal changed');}catch{review=true;message('error','保存結果は取得しましたが操作記録が一致しません。再登録せず管理者確認が必要です。');return;}
  const detail=t.operation==='setup.opening'?' 開始日：'+v.openingDate+' ／ 初期残高：'+v.amountYen+'円。':' 初期管理者の登録済み結果を確認しました。';
  message('success','保存結果を確認しました。'+detail+' 内容を確認し、状態確認で次の画面へ進んでください。');
 }
 async function save(){
  if(commit.disabled)return;
  const t={...intent,operationId:crypto.randomUUID()};
  // Cross-reload safeguard; no name, money, LINE ID or key in storage.
  try{if(localStorage.getItem(journal)){review=true;message('error','前回操作の確認が必要です。画面を再読込して照合してください。新しい保存はできません。');paint();return;}
   localStorage.setItem(journal,JSON.stringify({operation:t.operation,operationId:t.operationId}));
  }catch{review=true;message('error','安全な操作記録を保持できません。保存は行っていません。');paint();return;}
  const {operation,...body}=t;ticket=t;intent=null;busy=true;paint();message('info','初期設定の保存結果を確認しています…');
  try{
   const x=await api(operation==='setup.admin'?'setup/admin':'setup/opening',body,key.value);
   if([200,201].includes(x.status)&&validReceipt(x.json.data,t))finish(x.json.data,t);
   else message('warning','保存結果を確認できません。再送せず同じ操作を照合してください。');
  }catch{message('warning','保存結果は不明です。再送せず同じ操作を照合してください。');}
  finally{busy=false;paint();}
 }
 async function reconcile(){
  if(lookup.disabled)return;busy=true;paint();message('info','同じ操作の結果を照合しています…');
  try{
   // Re-read CSRF from the current session after a reload or re-login.
   const login=await api('auth/session');if(login.status!==200||!login.json.data?.authenticated){message('error','認証画面で再ログインしてから、同じ操作を照合してください。');return;}
   csrf=login.json.data.csrfToken;
   const x=await api('setup/lookup',{operation:ticket.operation,operationId:ticket.operationId},key.value);
   if(x.status===200&&x.json.data?.status==='committed'&&validReceipt(x.json.data.response,ticket))finish(x.json.data.response,ticket);
   else message('warning','結果を確定できません。新しい保存は行わず、同じ操作を照合してください。');
  }catch{message('error','照合できません。再登録せず、同じ操作を照合するか管理者に確認してください。');}
  finally{busy=false;paint();}
 }
 refresh.addEventListener('click',load);
 for(const id of ['displayName','nameKana'])by(id).addEventListener('input',event=>event.target.setCustomValidity(''));
 prepare.addEventListener('click',createIntent);
 cancel.addEventListener('click',()=>{intent=null;message('warning','内容を修正できます。');paint();});
 commit.addEventListener('click',save);lookup.addEventListener('click',reconcile);
 try{const pending=readJournal();if(pending){ticket={...pending,recovered:true};message('warning','前回の操作が残っています。再登録せず、同じ操作を照合してください。');}}catch{review=true;message('error','操作記録を確認できません。保存はできません。');}
 paint();if(!review&&!ticket)load();
})();`;

export function renderSetupPage(nonce){
 return '<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>全力☆スマッシュ 初期設定</title><style nonce="'+nonce+'">'+style+'</style></head><body><main><h1>全力☆スマッシュ 初期設定</h1><p>検証専用です。実際のサークル残高は入力しないでください。</p><p>初期管理者 → 初期残高の順に登録します。保存結果を確認した後は「状態確認」を押してください。</p><div id="msg" role="status" aria-live="polite" class="warning">状態を確認してください。</div><label id="keyLabel">初期設定許可コード（一時セットアップ鍵）<input id="key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="256"></label><fieldset id="fields" disabled><section id="admin" hidden><h2>初期管理者登録</h2><label>氏名<input id="displayName" maxlength="80" autocomplete="off"></label><label>氏名カナ（全角カタカナ）<input id="nameKana" maxlength="80" autocomplete="off"></label></section><section id="opening" hidden><h2>初期残高登録</h2><p>開始日・金額は自動設定しません。0円も明示入力してください。</p><label>開始日<input id="openingDate" type="date"></label><label>初期残高（円）<input id="amountYen" inputmode="numeric" autocomplete="off"></label></section></fieldset><p id="preview" hidden></p><button id="refresh">状態確認</button><button id="prepare" disabled>内容を確認</button><button id="commit" disabled>確定</button><button id="cancel" class="secondary" disabled>戻る</button><button id="lookup" disabled>同じ操作を照合</button><p>結果不明時の再登録は禁止です。</p><a href="/d1-app/">認証画面へ戻る</a></main><script nonce="'+nonce+'">'+clientSource+'</script></body></html>';
}
