// Free-plan candidate; no follower enumeration, no paid API, no plan change.
import {deliverEntryNotice} from './tournament-entry-notice.mjs';
import {entryFollowerConfirmed,entryFollowersConfirmed} from './line-friendship.mjs';
import {sharedRuntimeReady,sharedRuntimeDb} from './effective-role.mjs';
export {observeEntryWebhook,observeEntryLiff,entryFollowerConfirmed,ENTRY_FRIENDSHIP_MAX_AGE} from './line-friendship.mjs';
const liffOk=x=>typeof x==='string'&&/^\d{10}-[A-Za-z0-9]{8}$/.test(x);
const enabled=env=>env?.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED==='true';
// Japan free communication plan currently permits 200 messages per month, not
// an extra allocation for this feature. Refuse unknown or larger reported quota.
export function entryFreeQuota(quota){
 if(!Number.isSafeInteger(quota?.limit)||!Number.isSafeInteger(quota?.used)||quota.limit<0||quota.limit>200||quota.used<0)return {limit:0,used:0};
 return quota;
}
export function entryReplyText(env,text){
 if(!enabled(env)||!liffOk(env.APP_NATIVE_LIFF_ID)||typeof text!=='string'||text.trim()!=='大会エントリー')return null;
 return '🏸 大会エントリーはこちら\nhttps://liff.line.me/'+env.APP_NATIVE_LIFF_ID+'?entry=tournamentEntry';
}
// Called only after a newly committed operation, not on receipt replay. The
// existing LINE token and quota helpers are injected to avoid a second client.
export async function sendFreeEntryNotice(env,event,{messagingReady,readQuota,issueToken,fetchImpl=fetch,clock=()=>new Date()}={}){
 const allowed=enabled(env)&&env.APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED==='true'&&typeof messagingReady==='function'&&messagingReady(env);
 if(!allowed)return 'skipped';
 if(env.APP_NATIVE_SHARED_ROLE_ENABLED==='true'){try{if(!await sharedRuntimeReady(env))return 'skipped';}catch{return 'skipped';}}
 const deadline=AbortSignal.timeout(6500),bounded=(u,o)=>fetchImpl(u,{...o,signal:deadline});let token;
 return deliverEntryNotice({db:sharedRuntimeDb(env),event,enabled:true,liffId:env.APP_NATIVE_LIFF_ID,clock,verifyFollower:s=>entryFollowerConfirmed(env,s,clock()),verifyFollowers:ss=>entryFollowersConfirmed(env,ss,clock()),readQuota:async()=>{const quota=entryFreeQuota(await readQuota(env,{fetchImpl:bounded,clock}));if(quota.limit>quota.used)token=await issueToken(env.APP_NATIVE_MESSAGING_CHANNEL_ID,env.APP_NATIVE_MESSAGING_SECRET,bounded);return quota;},send:async({to,messages,retryKey})=>{
  if(!token)return 'failed';
  // Recheck immediately before send, without a provider friend-list request.
  if(event.kind==='schedule'){const confirmed=await entryFollowersConfirmed(env,to,clock());if(!to.every(s=>confirmed.includes(s)))return 'failed';}
  else for(const s of to)if(!await entryFollowerConfirmed(env,s,clock()))return 'failed';
  const endpoint=to.length===1?'push':'multicast';
  const r=await bounded('https://api.line.me/v2/bot/message/'+endpoint,{method:'POST',redirect:'manual',cache:'no-store',headers:{authorization:'Bearer '+token,'content-type':'application/json','X-Line-Retry-Key':retryKey},body:JSON.stringify({to:to.length===1?to[0]:to,messages})});
  if(r.redirected)return 'unknown';return r.status===200||r.status===409&&r.headers.get('x-line-accepted-request-id')?'accepted':r.status>=400&&r.status<500?'failed':'unknown';
 }});
}
