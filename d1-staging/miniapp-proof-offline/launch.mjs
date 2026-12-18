// Offline UI controller. The deployed page must supply a fixed development LIFF ID
// and a same-origin, staging-only inspection handler; never read them from URL data.
export async function observeLaunch(liff, liffId, inspect){
 if(!liff||!/^\d{5,20}-[A-Za-z0-9]+$/.test(liffId??'')||typeof inspect!=='function')return {state:'unavailable'};
 try{
   // Do not launch a login flow: it would conceal the outcome being measured.
   await liff.init({liffId,withLoginOnExternalBrowser:false});
   const environment=liff.isInClient()?'LINE内':'外部ブラウザ';
   const idToken=liff.isLoggedIn()?liff.getIDToken():null;
   if(!idToken)return {state:'login_required',environment};
   const result=await inspect(idToken);
   return {...result,environment};
 }catch{return {state:'unavailable'};}
}
