'use strict';
// Dedicated test bot only. No mutation until bot identity, current endpoint
// and the newly deployed worker's signed empty-event probe are verified.
const BOT_NAME='全力☆スマッシュ D1検証',PATH='/d1-app/v1/line/webhook';
const stop=code=>{throw Error('ZS_APP_STAGE_NO_GO_MESSAGING_'+code);};
function config(env,loginChannel,loginSecret){
 const channel=env.ZS_APP_STAGE_MESSAGING_CHANNEL_ID||'',secret=env.ZS_APP_STAGE_MESSAGING_SECRET||'';
 if(!channel&&!secret)return null;
 if(!channel)stop('CONFIG_CHANNEL_MISSING');
 if(!secret)stop('CONFIG_SECRET_MISSING');
 if(!/^\d{5,20}$/.test(channel))stop('CONFIG_CHANNEL_INVALID');
 if(channel===loginChannel||channel==='2012602642')stop('CONFIG_CHANNEL_FORBIDDEN');
 if(!/^[a-f0-9]{32}$/i.test(secret))stop('CONFIG_SECRET_INVALID');
 if(secret===loginSecret)stop('CONFIG_SECRET_FORBIDDEN');
 return {channel,secret};
}
const NAMES=['ZS_APP_STAGE_MESSAGING_ENABLED','APP_NATIVE_MESSAGING_CHANNEL_ID','APP_NATIVE_MESSAGING_BOT_ID','APP_NATIVE_MESSAGING_SECRET'];
const subject=x=>typeof x==='string'&&/^U[0-9a-f]{32}$/i.test(x);
function bindings(c,bot){
 if(!c.messaging||!subject(bot))stop('BINDINGS_SCOPE');
 return [
  {name:NAMES[0],type:'plain_text',text:'true'},
  {name:NAMES[1],type:'plain_text',text:c.messaging.channel},
  {name:NAMES[2],type:'plain_text',text:bot},
  {name:NAMES[3],type:'secret_text',text:c.messaging.secret}
 ];
}
function fromSurface(c,surface){
 const b=surface?.settings?.bindings;if(!Array.isArray(b))stop('SURFACE');
 const found=b.filter(x=>NAMES.includes(x.name));
 if(!found.length)return null;
 const bot=found.find(x=>x.name===NAMES[2])?.text;
 const expected=bindings(c,bot);
 if(found.length!==expected.length||expected.some(y=>!found.some(x=>x.name===y.name&&x.type===y.type&&(y.type!=='plain_text'||x.text===y.text))))stop('SURFACE');
 return bot;
}
async function api(token,endpoint,method='GET',body,fetcher=fetch){
 let res;try{res=await fetcher('https://api.line.me'+endpoint,{method,redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/json','content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(15000)});}catch{stop('API_UNKNOWN');}
 if(res.redirected)stop('REDIRECT');
 if(method==='GET'&&endpoint==='/v2/bot/channel/webhook/endpoint'&&res.status===404)return null;
 if(!res.ok)stop('API_REJECTED');
 try{return await res.json();}catch{stop('API_RESPONSE');}
}
async function preflight(c,existingBot=null,fetcher=fetch){
 if(!c.messaging)stop('CONFIG');
 const {issueMessagingToken}=await import('../d1-staging/app-native/line-messaging.mjs');
 let token;try{token=await issueMessagingToken(c.messaging.channel,c.messaging.secret,fetcher);}catch{stop('TOKEN');}
 const bot=await api(token,'/v2/bot/info','GET',undefined,fetcher);
 if(bot?.displayName!==BOT_NAME||!subject(bot.userId)||existingBot&&existingBot!==bot.userId)stop('BOT_IDENTITY');
 const endpoint=c.origin+PATH;
 const prior=await api(token,'/v2/bot/channel/webhook/endpoint','GET',undefined,fetcher);
 if(prior!==null&&(prior?.endpoint!==endpoint||typeof prior.active!=='boolean'))stop('OTHER_ENDPOINT');
 const basicId=typeof bot.basicId==='string'&&/^@[A-Za-z0-9_-]{1,30}$/.test(bot.basicId)?bot.basicId:null;
 return {token,bot:bot.userId,endpoint,prior,basicId,chatMode:['chat','bot'].includes(bot.chatMode)?bot.chatMode:'unknown'};
}
async function inspectGate(c,enabled,fetcher=fetch){
 try{const r=await fetcher(c.origin+PATH,{method:'POST',redirect:'manual',headers:{'content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(10000)});return !r.redirected&&r.status===(enabled?401:404);}catch{return false;}
}
async function configure(c,proof,fetcher=fetch,{wait=ms=>new Promise(r=>setTimeout(r,ms))}={}){
 const test=await api(proof.token,'/v2/bot/channel/webhook/test','POST',{endpoint:proof.endpoint},fetcher);
 if(test?.success!==true||test.statusCode!==200)stop('SIGNED_TEST_FAILED');
 // Recheck immediately; never replace any existing unrelated webhook.
 const current=await api(proof.token,'/v2/bot/channel/webhook/endpoint','GET',undefined,fetcher);
 if(current!==null&&(current.endpoint!==proof.endpoint||typeof current.active!=='boolean'))stop('OTHER_ENDPOINT');
 if(current===null){
  await api(proof.token,'/v2/bot/channel/webhook/endpoint','PUT',{endpoint:proof.endpoint},fetcher);
 }
 // Provider may cache this setting up to one minute; read-only verification.
 for(let i=0;i<8;i++){
  if(i)await wait(10000);
  const x=await api(proof.token,'/v2/bot/channel/webhook/endpoint','GET',undefined,fetcher);
  if(x===null)continue;
  if(x.endpoint!==proof.endpoint||typeof x.active!=='boolean')stop('OTHER_ENDPOINT');
  return {active:x.active};
 }
 stop('ENDPOINT_RESULT_UNKNOWN');
}
module.exports={BOT_NAME,PATH,config,bindings,fromSurface,preflight,configure,inspectGate};
