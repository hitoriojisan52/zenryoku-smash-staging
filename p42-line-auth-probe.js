/* Phase42: read-only token verification. No business API, storage or logging. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const cfg=window.P42_LINE_PROBE_CONFIG||{};
const status=$('status'),verifyButton=$('verify');
let busy=false,ready=false;
function show(message,tone='neutral'){
  status.className=tone;
  status.replaceChildren();
  if(tone==='processing'){
    const spin=document.createElement('span');
    spin.className='spinner';spin.setAttribute('aria-hidden','true');
    status.append(spin);
  }
  status.append(document.createTextNode(message));
}
const validCfg=()=>cfg.mode==='active'&&/^\d{9,15}-[A-Za-z0-9]{6,30}$/.test(cfg.liffId||'')&&
  /^https:\/\/zenryoku-smash-d1-phase41-setup-worker-stage\.[a-z0-9-]+\.workers\.dev$/.test(cfg.apiBaseUrl||'');
async function post(path,payload){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),12000);
  try{
    const response=await fetch(cfg.apiBaseUrl+path,{
      method:'POST',headers:{'content-type':'application/json'},
      credentials:'omit',cache:'no-store',redirect:'error',
      referrerPolicy:'no-referrer',body:JSON.stringify(payload),
      signal:controller.signal
    });
    const data=await response.json();
    if(!data||typeof data!=='object'||!response.ok)
      throw new Error('probe_failed');
    return data;
  }finally{clearTimeout(timer)}
}
async function init(){
  if(!validCfg()){show('検証用LIFFと検証Workerの設定が未完了です。','warning');return}
  if(!window.liff){show('LINE SDKの読み込みに失敗しました。','error');return}
  show('LINE認証を確認しています…','processing');
  try{
    await liff.init({liffId:cfg.liffId,withLoginOnExternalBrowser:true});
    if(!liff.isLoggedIn()){
      // A LIFF browser usually signs in automatically. External browsers can redirect.
      liff.login({redirectUri:location.origin+location.pathname});
      return;
    }
    if(!liff.getIDToken()){show('openid権限のIDトークンを取得できません。','warning');return}
    ready=true;verifyButton.disabled=false;
    show('認証準備ができました。ボタンを押すとLINE公式で確認します。');
  }catch{show('LINEの初期化に失敗しました。専用LIFF設定を確認してください。','error')}
}
verifyButton.addEventListener('click',async()=>{
  if(busy||!ready)return;
  busy=true;verifyButton.disabled=true;
  show('LINE本人認証を検証しています…','processing');
  try{
    const idToken=liff.getIDToken(); // In memory ONLY, never log/URL/store.
    if(!idToken)throw Error('missing_token');
    const one=await post('/p42/challenge',undefined);
    if(!/^p42\.\d{10}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(one.challenge||''))
      throw Error('invalid_challenge');
    const result=await post('/p42/verify',{challenge:one.challenge,idToken});
    if(result.ok===true&&result.verified===true&&result.nonceVerified===false){
      show('成功：LINE公式のIDトークン検証に合格しました。','success');
    }else throw Error('not_verified');
  }catch{
    show('検証できませんでした。試験設定と通信状態を確認してください。','error');
  }finally{busy=false;verifyButton.disabled=!ready}
});
$('close').addEventListener('click',()=>{
  if(window.liff?.isInClient())liff.closeWindow();
  else window.close();
});
init();
})();