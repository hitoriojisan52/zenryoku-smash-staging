/* Dedicated same-origin registration transport. No LINE tokens in this UI. */
(function(w){'use strict';
 if(location.protocol!=='https:'||!location.hostname.startsWith('zenryoku-smash-app-native-business-stage.')||!location.hostname.endsWith('.workers.dev')||location.pathname!=='/d1-app/liff/registration.html')return;
 let csrf='';
 const err=(message,code,status)=>Object.assign(new Error(message),{code,status});
 async function request(path,body,write=false){
  const access=path==='auth/session'?w.SMD1AccessSignal?.claim():null;let success=false;
  try{
   const res=await fetch('/d1-app/v1/'+path,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000),headers:{'x-zs-request':'1',...(access?{'x-zs-foreground':'1'}:{}),...(body===undefined?{}:{'content-type':'application/json','x-csrf-token':csrf})},...(body===undefined?{}:{body:JSON.stringify(body)})});
   const j=await res.json();if(!res.ok||j?.ok!==true)throw Object.assign(err(res.status===401?'LINEから開き直してください。':'申請状況を確認してください。',res.status>=500&&write?'OPERATION_UNCONFIRMED':j?.error,res.status),{apiPath:'/api/'+path,detail:j?.detail});
   success=true;return j.data;
  }catch(e){if(write&&(!e.status||e.status>=500))throw err('申請結果が不明です。更新で確認してください。','OPERATION_UNCONFIRMED',503);throw e;}finally{access?.(success);}
 }
 async function init(){const v=await request('auth/session');if(v?.authenticated!==true||!v.csrfToken)throw err('LINE本人認証を確認できません。','unauthorized',401);csrf=v.csrfToken;}
 async function call(path,body,write){try{if(!csrf)await init();if(path==='/api/member/status')return await request('member/status',{});if(path==='/api/member/apply')return await request('member/apply',body,true);throw err('未接続の操作です。','forbidden',403);}catch(e){if(e&&!e.apiPath)e.apiPath=path;throw e;}}
 w.SMD1Registration=Object.freeze({init,call});
})(window);
