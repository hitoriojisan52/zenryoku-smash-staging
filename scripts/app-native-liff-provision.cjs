'use strict';
// Deployment side only, fixed dedicated channel and app. No token logging.
const fail=code=>{throw Error('ZS_APP_STAGE_NO_GO_'+code);};
const API='https://api.line.me/liff/v1/apps';
const idOk=(c,id)=>typeof id==='string'&&/^\d{5,20}-[A-Za-z0-9]{6,40}$/.test(id)&&id.startsWith(c.channel+'-');
function spec(c){return {view:{type:'full',url:c.origin+'/d1-app/liff/',moduleMode:false},description:'全力☆スマッシュ 運用管理 D1検証',features:{qrCode:false},permanentLinkPattern:'concat',scope:['openid','profile'],botPrompt:'none'};}
function matches(c,x){
 const s=spec(c);
 return idOk(c,x?.liffId)&&x?.view?.type===s.view.type&&x.view.url===s.view.url&&x.view.moduleMode!==true&&x.description===s.description&&x.features?.qrCode!==true&&x.permanentLinkPattern==='concat'&&Array.isArray(x.scope)&&x.scope.length===2&&x.scope.includes('openid')&&x.scope.includes('profile')&&x.botPrompt==='none';
}
async function ensureLiff(c,fetcher=fetch){
 if(!/^\d{5,20}$/.test(c.channel)||c.channel==='2012602642'||!/^https:\/\/zenryoku-smash-app-native-business-stage\.[a-z0-9.-]+\.workers\.dev$/.test(c.origin)||!/^[a-f0-9]{32}$/i.test(c.lineSecret))fail('LIFF_TARGET_INVALID');
 const request=(url,o)=>fetcher(url,{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(15000),...o});
 let token;
 try{
  const r=await request('https://api.line.me/oauth2/v3/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'client_credentials',client_id:c.channel,client_secret:c.lineSecret})});
  if(r.status!==200||r.redirected)fail('LIFF_CHANNEL_TOKEN_REJECTED');
  const v=await r.json();if(v.token_type!=='Bearer'||typeof v.access_token!=='string'||v.access_token.length<20||!Number.isSafeInteger(v.expires_in)||v.expires_in<=0||v.expires_in>900)fail('LIFF_CHANNEL_TOKEN_INVALID');
  token=v.access_token;
 }catch{fail('LIFF_CHANNEL_TOKEN_UNAVAILABLE');}
 const headers={authorization:'Bearer '+token};
 const list=async()=>{
  try{const r=await request(API,{method:'GET',headers});
   if(r.redirected)fail('LIFF_LIST_FAILED');if(r.status===404)return [];
   if(r.status!==200)fail('LIFF_LIST_FAILED');const x=await r.json();if(!Array.isArray(x.apps))fail('LIFF_LIST_FAILED');return x.apps;
  }catch{fail('LIFF_LIST_FAILED');}
 };
 const current=await list();
 if(current.length===1&&matches(c,current[0]))return current[0].liffId;
 if(current.length!==0)fail('LIFF_CHANNEL_NOT_EMPTY_OR_CONFIG_MISMATCH');
 let acknowledged=null;
 try{const r=await request(API,{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify(spec(c))});
  if(r.status===200&&!r.redirected){const v=await r.json();if(idOk(c,v.liffId))acknowledged=v.liffId;}
 }catch{}
 const after=await list();
 if(after.length!==1||!matches(c,after[0])||(acknowledged!==null&&acknowledged!==after[0].liffId))fail('LIFF_CREATE_RESULT_UNKNOWN');
 return after[0].liffId;
}
// Dedicated second application only. The already-proven Full app is never edited.
const FULL='2012771887-50YzlwL5';
function tallSpec(c){return {...spec(c),view:{type:'tall',url:c.origin+'/d1-app/liff/participants-tall.html',moduleMode:false},description:'全力☆スマッシュ 参加者一覧 D1検証'};}
function matchesTall(c,x){const s=tallSpec(c);return idOk(c,x?.liffId)&&x.liffId!==FULL&&x.view?.type===s.view.type&&x.view.url===s.view.url&&x.view.moduleMode!==true&&x.description===s.description&&x.features?.qrCode!==true&&x.permanentLinkPattern==='concat'&&Array.isArray(x.scope)&&x.scope.length===2&&x.scope.includes('openid')&&x.scope.includes('profile')&&x.botPrompt==='none';}
async function ensureTallLiff(c,full,fetcher=fetch){
 if(c.channel!=='2012771887'||full!==FULL||!/^https:\/\/zenryoku-smash-app-native-business-stage\.[a-z0-9.-]+\.workers\.dev$/.test(c.origin)||!/^[a-f0-9]{32}$/i.test(c.lineSecret))fail('TALL_TARGET_INVALID');
 const request=(url,o)=>fetcher(url,{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(15000),...o});
 const r=await request('https://api.line.me/oauth2/v3/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'client_credentials',client_id:c.channel,client_secret:c.lineSecret})});
 if(r.status!==200||r.redirected)fail('TALL_CHANNEL_TOKEN_REJECTED');
 const v=await r.json();if(v.token_type!=='Bearer'||typeof v.access_token!=='string'||v.access_token.length<20||!Number.isSafeInteger(v.expires_in)||v.expires_in<=0||v.expires_in>900)fail('TALL_CHANNEL_TOKEN_INVALID');
 const headers={authorization:'Bearer '+v.access_token};
 async function list(){const res=await request(API,{method:'GET',headers});if(res.status!==200||res.redirected)fail('TALL_LIST_FAILED');const j=await res.json();if(!Array.isArray(j.apps)||j.apps.length<1||j.apps.length>2||j.apps.filter(x=>x.liffId===full&&matches(c,x)).length!==1)fail('TALL_FULL_INVENTORY_CHANGED');return j.apps;}
 const before=await list();if(before.length===2){const x=before.find(a=>a.liffId!==full);if(!matchesTall(c,x))fail('TALL_FOREIGN_APP');return x.liffId;}
 let ack=null;try{const res=await request(API,{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify(tallSpec(c))});if(res.status===200&&!res.redirected){const j=await res.json();if(idOk(c,j.liffId))ack=j.liffId;}}catch{}
 const after=await list(),x=after.find(a=>a.liffId!==full);if(after.length!==2||!matchesTall(c,x)||(ack!==null&&ack!==x.liffId))fail('TALL_CREATE_RESULT_UNKNOWN');
 return x.liffId;
}
module.exports={ensureLiff,idOk,spec,matches,ensureTallLiff,tallSpec,matchesTall};
