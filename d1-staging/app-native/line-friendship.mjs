// Shared LINE friendship evidence. Gated with the candidate schema until approved activation.
import {PRODUCTION_NORMAL_RUNTIME,runtimeProductionLineIdentityMatches} from './runtime-identity.mjs';
const subjectOk=x=>typeof x==='string'&&/^U[a-f0-9]{32}$/i.test(x);
const validMs=x=>Number.isSafeInteger(x)&&x>=0;
const q=(db,sql,...v)=>db.prepare(sql).bind(...v);
// Fail closed if a follow observation is old; no indefinite claim of friendship.
export const ENTRY_FRIENDSHIP_MAX_AGE=30*86400000;
export const MEMBER_FRIENDSHIP_REFRESH_AGE=7*86400000;
export const MEMBER_FRIENDSHIP_UNKNOWN_BACKOFF=15*60000;
const pendingRefresh=new Set();
const ready="EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2)";
async function fingerprint(key,bot,subject){
 if(typeof key!=='string'||key.length<32||!subjectOk(bot)||!subjectOk(subject))throw Error('ENTRY_FRIENDSHIP_SCOPE');
 const e=new TextEncoder(),k=await crypto.subtle.importKey('raw',e.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',k,e.encode(JSON.stringify(['entry-friendship-v1',bot,subject])))),x=>x.toString(16).padStart(2,'0')).join('');
}
// Callers are trusted server code only, AFTER provider signature/identity verification.
async function record(db,env,subject,following,observed,now,source){
 if(!subjectOk(subject)||!(following===null||typeof following==='boolean')||!validMs(observed)||!validMs(now)||observed>now)return false;
 const hash=await fingerprint(env.APP_NATIVE_AUDIT_HMAC_KEY,env.APP_NATIVE_MESSAGING_BOT_ID,subject);
 const r=await db.batch([q(db,`INSERT INTO app_entry_friendship(member_id,subject_hash,observed_ms,following,source) SELECT member_id,?,?,?,? FROM members WHERE line_user_id=? AND active=1 AND ${ready} ON CONFLICT(member_id) DO UPDATE SET subject_hash=excluded.subject_hash,observed_ms=excluded.observed_ms,following=excluded.following,source=excluded.source WHERE excluded.observed_ms>app_entry_friendship.observed_ms OR (excluded.observed_ms=app_entry_friendship.observed_ms AND COALESCE(excluded.following,0)=0 AND app_entry_friendship.following=1)`,hash,observed,following===null?null:Number(following),source,subject)]);
 if(r?.length!==1||r[0]?.success!==true)throw Error('ENTRY_FRIENDSHIP_DB');return true;
}
const enabled=env=>env?.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED==='true';
// Keep the entry notification eligibility gate separate from the observation gate.
export const friendshipObservationEnabled=env=>PRODUCTION_NORMAL_RUNTIME?
 runtimeProductionLineIdentityMatches(env)&&!enabled(env)&&env.APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED==='true'&&env.APP_NATIVE_LINE_FRIENDSHIP_OBSERVATION_ENABLED==='true'&&env.APP_NATIVE_LINE_FRIENDSHIP_BOT_ID!==undefined&&env.APP_NATIVE_TOURNAMENT_ENTRY_FRIENDSHIP_BOT_ID===undefined&&friendshipLinkState(env)==='linked':
 enabled(env)||env?.APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED==='true'&&env?.APP_NATIVE_LINE_FRIENDSHIP_OBSERVATION_ENABLED==='true';
export async function observeEntryWebhook(env,event,now=new Date()){
 if(!friendshipObservationEnabled(env)||event?.mode!=='active'||event.source?.type!=='user'||!['follow','unfollow'].includes(event.type))return false;
 // Do not create new positive evidence from a long-delayed/redelivered event.
 if(event.type==='follow'&&now.getTime()-event.timestamp>120000)return false;
 return record(env.APP_NATIVE_BFF_DB,env,event.source.userId,event.type==='follow',event.timestamp,now.getTime(),event.type);
}
// The binding asserts that the linked LINE Login bot was separately verified
// to be the SAME bot as APP_NATIVE_MESSAGING_BOT_ID. Never trust a browser flag.
export function friendshipLinkState(env){
 const bot=env?.APP_NATIVE_MESSAGING_BOT_ID,independent=env?.APP_NATIVE_LINE_FRIENDSHIP_BOT_ID,legacy=env?.APP_NATIVE_TOURNAMENT_ENTRY_FRIENDSHIP_BOT_ID;
 if(independent===undefined&&legacy===undefined)return 'unverified';
 if(!subjectOk(bot)||(independent!==undefined&&independent!==bot)||(legacy!==undefined&&legacy!==bot))return 'mismatch';
 return 'linked';
}
export async function observeEntryLiff(env,subject,verifiedAccessToken,{fetchImpl=fetch,clock=()=>new Date(),refresh=false}={}){
 if(!friendshipObservationEnabled(env)||friendshipLinkState(env)!=='linked'||!subjectOk(subject)||typeof verifiedAccessToken!=='string'||!verifiedAccessToken)return false;
 const db=env.APP_NATIVE_BFF_DB,scope={key:env.APP_NATIVE_AUDIT_HMAC_KEY,bot:env.APP_NATIVE_MESSAGING_BOT_ID};
 // No provider query for an unregistered/inactive person. Only read the current
 // observation for this one verified subject, never enumerate the roster.
 const row=await q(db,`SELECT m.member_id,m.active,m.line_user_id${friendshipColumns} FROM members m${friendshipJoin} WHERE m.line_user_id=? AND m.active=1 AND ${ready}`,subject).first();
 if(!row)return false;
 const observed=clock().getTime();
 const key=refresh?await fingerprint(scope.key,scope.bot,subject):null;
 if(refresh){
  if(pendingRefresh.has(key))return false;
  const state=await lineFriendshipView(row,scope,new Date(observed));
  if(state.checkedAt){
   const age=observed-Date.parse(state.checkedAt);
   if(age>=0&&age<(state.status==='unknown'?MEMBER_FRIENDSHIP_UNKNOWN_BACKOFF:MEMBER_FRIENDSHIP_REFRESH_AGE))return false;
  }
  // Recheck after the asynchronous projection. This is isolate-local dedupe;
  // the existing monotonic database write protects cross-isolate event order.
  if(pendingRefresh.has(key))return false;
  pendingRefresh.add(key);
 }
 try{
  let following=null;
  try{
   const r=await fetchImpl('https://api.line.me/friendship/v1/status',{method:'GET',redirect:'manual',cache:'no-store',headers:{authorization:'Bearer '+verifiedAccessToken},signal:AbortSignal.timeout(4000)});
   if(r.status===200&&!r.redirected){const j=await r.json();if(typeof j?.friendFlag==='boolean')following=j.friendFlag;}
  }catch{/* unavailable is not positive evidence; next eligible launch only */}
  return await record(db,env,subject,following,observed,clock().getTime(),following===null?'unknown':'liff');
 }finally{if(refresh)pendingRefresh.delete(key);}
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
// Shared read projection; only authenticated admin roster callers receive this.
// A provider error is unknown, not a negative friendship result. No profile API
// is used to infer friendship, and no token/raw subject is returned in this view.
export const friendshipColumns=',f.subject_hash AS friendship_hash,f.observed_ms AS friendship_observed_ms,f.following AS friendship_following,f.source AS friendship_source';
export const friendshipJoin=' LEFT JOIN app_entry_friendship f ON f.member_id=m.member_id';
export async function lineFriendshipView(row,scope,now=new Date()){
 const explain=reason=>scope?.linkState===undefined?{}:{reason};
 const unknown=(reason,checkedAt=null)=>({status:'unknown',checkedAt,...explain(reason)});
 const linkReason=scope?.linkState==='unverified'?'link_unverified':scope?.linkState==='mismatch'?'link_mismatch':null;
 const ms=now.getTime(),at=row?.friendship_observed_ms,source=row?.friendship_source;
 if(row?.active!==1||!subjectOk(row.line_user_id)||!validMs(ms))return unknown('identity_unverified');
 if(!validMs(at))return unknown(linkReason||'not_observed');
 if(at>ms)return unknown('invalid_time');
 if(ms-at>ENTRY_FRIENDSHIP_MAX_AGE)return unknown(linkReason||'expired');
 try{if(await fingerprint(scope?.key,scope?.bot,row.line_user_id)!==row.friendship_hash)return unknown('identity_unverified');}catch{return unknown('identity_unverified');}
 const checkedAt=new Date(at).toISOString();
 if(row.friendship_following===1&&['follow','liff'].includes(source))return {status:'following',checkedAt};
 if(row.friendship_following===0&&source==='unfollow')return {status:'blocked',checkedAt};
 if(row.friendship_following===0&&source==='liff')return {status:'not_following_or_blocked',checkedAt};
 return unknown(linkReason||'provider_unavailable',checkedAt);
}
// Bounded server-side batch for schedule-change notices. Same evidence and
// identity checks as the existing individual projection; no provider calls.
export async function entryFollowersConfirmed(env,subjects,now=new Date()){
 if(!enabled(env)||!Array.isArray(subjects)||subjects.length>100||subjects.some(s=>!subjectOk(s))||new Set(subjects).size!==subjects.length||!validMs(now.getTime())||!subjects.length)return [];
 try{
  const db=env.APP_NATIVE_BFF_DB,scope={key:env.APP_NATIVE_AUDIT_HMAC_KEY,bot:env.APP_NATIVE_MESSAGING_BOT_ID};
  const rows=await db.batch([q(db,`SELECT m.active,m.line_user_id${friendshipColumns} FROM members m${friendshipJoin} WHERE m.active=1 AND m.line_user_id IN (SELECT value FROM json_each(?)) AND ${ready} LIMIT 101`,JSON.stringify(subjects))]);
  if(rows?.length!==1||rows[0]?.success!==true||!Array.isArray(rows[0].results)||rows[0].results.length>subjects.length)return [];
  const confirmed=[];for(const r of rows[0].results)if(subjects.includes(r.line_user_id)&&(await lineFriendshipView(r,scope,now)).status==='following')confirmed.push(r.line_user_id);
  return [...new Set(confirmed)];
 }catch{return [];}
}
