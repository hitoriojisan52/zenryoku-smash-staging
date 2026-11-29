// Free-plan candidate; no follower enumeration, no paid API, no plan change.
import {deliverEntryNotice} from './tournament-entry-notice.mjs';
const subjectOk=x=>typeof x==='string'&&/^U[a-f0-9]{32}$/i.test(x);
const liffOk=x=>typeof x==='string'&&/^\d{10}-[A-Za-z0-9]{8}$/.test(x);
const validMs=x=>Number.isSafeInteger(x)&&x>=0;
const q=(db,sql,...v)=>db.prepare(sql).bind(...v);
// Fail closed if a follow observation is old; no indefinite claim of friendship.
export const ENTRY_FRIENDSHIP_MAX_AGE=30*86400000;
const ready="EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2)";
async function fingerprint(key,bot,subject){
 if(typeof key!=='string'||key.length<32||!subjectOk(bot)||!subjectOk(subject))throw Error('ENTRY_FRIENDSHIP_SCOPE');
 const e=new TextEncoder(),k=await crypto.subtle.importKey('raw',e.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',k,e.encode(JSON.stringify(['entry-friendship-v1',bot,subject])))),x=>x.toString(16).padStart(2,'0')).join('');
}
// Callers are trusted server code only, AFTER provider signature/identity verification.
async function record(db,env,subject,following,observed,now){
 if(!subjectOk(subject)||typeof following!=='boolean'||!validMs(observed)||!validMs(now)||observed>now)return false;
 const hash=await fingerprint(env.APP_NATIVE_AUDIT_HMAC_KEY,env.APP_NATIVE_MESSAGING_BOT_ID,subject);
 const r=await db.batch([q(db,`INSERT INTO app_entry_friendship(member_id,subject_hash,observed_ms,following) SELECT member_id,?,?,? FROM members WHERE line_user_id=? AND active=1 AND ${ready} ON CONFLICT(member_id) DO UPDATE SET subject_hash=excluded.subject_hash,observed_ms=excluded.observed_ms,following=excluded.following WHERE excluded.observed_ms>app_entry_friendship.observed_ms OR (excluded.observed_ms=app_entry_friendship.observed_ms AND excluded.following=0 AND app_entry_friendship.following=1)`,hash,observed,Number(following),subject)]);
 if(r?.length!==1||r[0]?.success!==true)throw Error('ENTRY_FRIENDSHIP_DB');return true;
}
const enabled=env=>env?.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED==='true';
export async function observeEntryWebhook(env,event,now=new Date()){
 if(!enabled(env)||event?.mode!=='active'||event.source?.type!=='user'||!['follow','unfollow'].includes(event.type))return false;
 // Do not create new positive evidence from a long-delayed/redelivered event.
 if(event.type==='follow'&&now.getTime()-event.timestamp>120000)return false;
 return record(env.APP_NATIVE_BFF_DB,env,event.source.userId,event.type==='follow',event.timestamp,now.getTime());
}
// The binding asserts that the linked LINE Login bot was separately verified
// to be the SAME bot as APP_NATIVE_MESSAGING_BOT_ID. Never trust a browser flag.
export async function observeEntryLiff(env,subject,verifiedAccessToken,{fetchImpl=fetch,clock=()=>new Date()}={}){
 if(!enabled(env)||env.APP_NATIVE_TOURNAMENT_ENTRY_FRIENDSHIP_BOT_ID!==env.APP_NATIVE_MESSAGING_BOT_ID||!subjectOk(env.APP_NATIVE_MESSAGING_BOT_ID)||!subjectOk(subject)||typeof verifiedAccessToken!=='string'||!verifiedAccessToken)return false;
 // Do not request a provider status for an unregistered/inactive person.
 if(!await q(env.APP_NATIVE_BFF_DB,`SELECT member_id FROM members WHERE line_user_id=? AND active=1 AND ${ready}`,subject).first())return false;
 const observed=clock().getTime();let following=false;
 try{
  const r=await fetchImpl('https://api.line.me/friendship/v1/status',{method:'GET',redirect:'manual',cache:'no-store',headers:{authorization:'Bearer '+verifiedAccessToken},signal:AbortSignal.timeout(4000)});
  if(r.status===200&&!r.redirected){const j=await r.json();following=j?.friendFlag===true;}
 }catch{/* unavailable is not positive evidence */}
 return record(env.APP_NATIVE_BFF_DB,env,subject,following,observed,clock().getTime());
}
export async function entryFollowerConfirmed(env,subject,now=new Date()){
 if(!enabled(env)||!subjectOk(subject))return false;
 const ms=now.getTime();if(!validMs(ms))return false;
 try{
  const hash=await fingerprint(env.APP_NATIVE_AUDIT_HMAC_KEY,env.APP_NATIVE_MESSAGING_BOT_ID,subject);
  const row=await q(env.APP_NATIVE_BFF_DB,`SELECT f.following,f.observed_ms FROM app_entry_friendship f JOIN members m USING(member_id) WHERE m.line_user_id=? AND m.active=1 AND f.subject_hash=? AND ${ready}`,subject,hash).first();
  return row?.following===1&&validMs(row.observed_ms)&&row.observed_ms<=ms&&ms-row.observed_ms<=ENTRY_FRIENDSHIP_MAX_AGE;
 }catch{return false;}
}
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
 const deadline=AbortSignal.timeout(6500),bounded=(u,o)=>fetchImpl(u,{...o,signal:deadline});let token;
 return deliverEntryNotice({db:env.APP_NATIVE_BFF_DB,event,enabled:true,liffId:env.APP_NATIVE_LIFF_ID,clock,verifyFollower:s=>entryFollowerConfirmed(env,s,clock()),readQuota:async()=>{const quota=entryFreeQuota(await readQuota(env,{fetchImpl:bounded,clock}));if(quota.limit>quota.used)token=await issueToken(env.APP_NATIVE_MESSAGING_CHANNEL_ID,env.APP_NATIVE_MESSAGING_SECRET,bounded);return quota;},send:async({to,messages,retryKey})=>{
  if(!token)return 'failed';
  // Recheck immediately before send, without a provider friend-list request.
  for(const s of to)if(!await entryFollowerConfirmed(env,s,clock()))return 'failed';
  const endpoint=to.length===1?'push':'multicast';
  const r=await bounded('https://api.line.me/v2/bot/message/'+endpoint,{method:'POST',redirect:'manual',cache:'no-store',headers:{authorization:'Bearer '+token,'content-type':'application/json','X-Line-Retry-Key':retryKey},body:JSON.stringify({to:to.length===1?to[0]:to,messages})});
  if(r.redirected)return 'unknown';return r.status===200||r.status===409&&r.headers.get('x-line-accepted-request-id')?'accepted':r.status>=400&&r.status<500?'failed':'unknown';
 }});
}
