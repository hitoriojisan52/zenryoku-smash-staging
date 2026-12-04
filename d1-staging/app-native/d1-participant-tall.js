/* Read-only Tall LIFF transport. Tokens live only in this invocation, never in
 * URL, storage, DOM, or logs. Existing challenge/exchange is the cold fallback. */
(function(w){
 'use strict';
 let ready=null;
 const init=()=>ready||(ready=(async()=>{
  if(!w.liff)throw Error('liff');
  let timer;try{await Promise.race([w.liff.init({liffId:document.body.dataset.liffId,withLoginOnExternalBrowser:true}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),15000);})]);}finally{clearTimeout(timer);}
  if(!w.liff.isLoggedIn())throw Error('login');
 })().catch(e=>{ready=null;throw e;}));
 async function post(path,body){
  const access=path==='participant/view-fast'?w.SMD1AccessSignal?.claim():null;let success=false;
  try{const r=await fetch('/d1-app/v1/'+path,{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'x-zs-request':'1','content-type':'application/json',...(access?{'x-zs-foreground':'1'}:{})},signal:AbortSignal.timeout(15000),body:JSON.stringify(body)});
  const v=await r.json();if(!r.ok||v?.ok!==true)throw Object.assign(Error('request'),{status:r.status});
  success=true;return v.data;
  }finally{access?.(success);}
 }
 async function call(path,body){
  if(path!=='/api/participant/view'||!body||Object.keys(body).length!==1||typeof body.practiceId!=='string')throw Error('unsupported');
  await init();
  if(!w.liff.isLoggedIn())throw Error('login');
  const accessToken=w.liff.getAccessToken(),idToken=w.liff.getIDToken();
  if(!accessToken||!idToken)throw Error('proof');
  const input={practiceId:body.practiceId,accessToken};
  let data;
  try{data=await post('participant/view-fast',input);}
  catch(e){
   if(e.status!==401)throw e;
   // Only a definite authentication refusal permits a new challenge. Never
   // retry a network/unknown failure or broaden the allowed API paths.
   const c=await post('auth/liff/challenge',{});
   await post('auth/liff/exchange',{challenge:c.challenge,idToken,accessToken});
   data=await post('participant/view-fast',input);
  }
  if(data?.readOnly!==true||!Array.isArray(data.practices)||!Array.isArray(data.participants))throw Error('invalid');
  return data;
 }
 w.SMD1Transport=Object.freeze({call});
})(window);
