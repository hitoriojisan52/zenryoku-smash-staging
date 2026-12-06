import {queueLastAccess} from './member-last-access.mjs';
/** LINE Messaging API read-only B/C replies. Disabled until the dedicated bot
 * is attested to be in the same provider as the existing validation LIFF.
 * Separate Messaging API credentials; no browser token or caller role accepted.
 * B/C replies and committed visitor notices only; no broadcast or business writes.
 * No logs of events, identities or text.
 */
import {readAppNativeScheduleInquiry} from './schedule-inquiry.mjs';
import {appNativeNowJst} from './schedule-add.mjs';
import {menuReady,syncMenu,participantTallId} from './rich-menu.mjs';
import {entryRecruitmentOpen} from './tournament-entry-notice.mjs';
import {reconcileEntryMenus,entryMenuSyncEnabled} from './tournament-entry-menu-sync.mjs';
import {numberNativeParticipants} from './participation-ledger.mjs';
import {developerEnabled,developerPinEnabled,handleDeveloperCommand} from './developer-authority.mjs';
import {sharedLegacyReadySql,sharedNoWitnessSql,sharedRuntimeBindingValid,sharedRuntimeReady,sharedRuntimeDb} from './effective-role.mjs';
import {mayDiscoverMySmash,mySmashMemberPublicEnabled} from './my-smash-read.mjs';
import {registerApprovedGroupEvent,GROUP_REGISTER_COMMAND} from './notification-group-binding.mjs';
const SUBJECT=/^U[0-9a-f]{32}$/i;
const ERROR='現在、情報を取得できません。時間をおいて再度お試しください。';
const DENIED='利用登録済みの会員のみご利用いただけます。';
const categories={member:'',student:'学',visitor:'ビ',duty:'当',shuttle:'シ'};
const weekdays=['日','月','火','水','木','金','土'];
const clean=(s,max)=>typeof s==='string'&&s.length<=max?s.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g,' ').trim():null;
const dateOk=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const validText=x=>typeof x==='string'&&x.length>0&&x.length<=4900;
import {observeEntryWebhook,entryReplyText} from './tournament-entry-line.mjs';
import {friendshipObservationEnabled} from './line-friendship.mjs';
export const LINE_WEBHOOK_PATH='/d1-app/v1/line/webhook';
const response=status=>new Response(null,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
export function messagingReady(env){
 return env?.ZS_APP_STAGE_MESSAGING_ENABLED==='true'&&SUBJECT.test(env.APP_NATIVE_MESSAGING_BOT_ID||'')&&
 /^[a-f0-9]{32}$/i.test(env.APP_NATIVE_MESSAGING_SECRET||'')&&env.APP_NATIVE_MESSAGING_SECRET!==env.APP_NATIVE_LINE_CHANNEL_SECRET&&
 /^\d{5,20}$/.test(env.APP_NATIVE_MESSAGING_CHANNEL_ID||'')&&env.APP_NATIVE_MESSAGING_CHANNEL_ID!==env.LINE_LOGIN_CHANNEL_ID&&env.APP_NATIVE_MESSAGING_CHANNEL_ID!=='2012602642';
}
// A single read snapshot rechecks active membership; only attenders in enabled
// current/future practices. Empty dates are retained, absent/pending excluded.
const C_SQL="SELECT p.practice_date, p.place,p.start_time,p.end_time, a.participant_id, COALESCE(NULLIF(m.display_name,''),a.display_name) AS name, COALESCE(NULLIF(m.name_kana,''),a.name_kana) AS kana, a.category,a.remark FROM members actor LEFT JOIN practices p ON p.enabled=1 AND p.practice_date>=? LEFT JOIN attendances a ON a.practice_id=p.practice_id AND a.attending=1 LEFT JOIN members m ON m.member_id=a.participant_id AND a.category<>'visitor' AND m.active=1 WHERE actor.line_user_id=? AND actor.active=1 ORDER BY p.practice_date,p.practice_id,a.participant_id LIMIT 2001";
export async function readLineParticipants(db,sub,now=new Date()){
 if(!SUBJECT.test(sub))throw Error('forbidden');
 const today=appNativeNowJst(now);
 const r=await db.prepare(C_SQL).bind(today,sub).all();
 if(r?.success!==true||!Array.isArray(r.results)||r.results.length>2000)throw Error('unavailable');
 if(!r.results.length)throw Error('forbidden');
 const groups=new Map();
 for(const x of r.results){
  if(x.practice_date===null&&x.participant_id===null&&r.results.length===1)continue;
  if(!dateOk(x.practice_date)||x.practice_date<today)throw Error('unavailable');
  const place=clean(x.place,100);if(place===null)throw Error('unavailable');
  const timeOk=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  if(!timeOk(x.start_time)||!timeOk(x.end_time)||x.start_time>=x.end_time)throw Error('unavailable');
  const time=x.start_time.replace(/^0/,'')+'～'+x.end_time.replace(/^0/,'');
  const group=groups.get(x.practice_date)||{place,time,people:[]};if(group.place!==place||group.time!==time)throw Error('unavailable');groups.set(x.practice_date,group);const people=group.people;
  if(x.participant_id===null)continue;
  const name=clean(x.name,100),kana=clean(x.kana,100),memo=clean(x.remark,1000);
  if(!name||kana===null||memo===null||!Object.hasOwn(categories,x.category)||typeof x.participant_id!=='string'||people.some(y=>y.participantId===x.participant_id))throw Error('unavailable');
  people.push({participantId:x.participant_id,name:x.name,nameKana:x.kana,displayName:name,memo,category:x.category,attending:true});
 }
 if(!groups.size)return '現在表示できる練習日程はありません。';
 const lines=['【現在の参加予定一覧】'];
 for(const [date,{place,time,people}] of groups){
  lines.push('');
  lines.push('■ '+date.replace(/-/g,'/')+'('+weekdays[new Date(date+'T00:00:00Z').getUTCDay()]+')'+time+(place?'@'+place:'')+'(計'+people.length+'名)');
  if(!people.length)lines.push('  まだ参加登録はありません');
  else for(const p of numberNativeParticipants(people))lines.push(p.number+'. '+p.displayName+(categories[p.category]?' ['+categories[p.category]+']':'')+(p.memo?' ※'+p.memo:''));
 }
 const text=lines.join('\n');if(!validText(text))throw Error('unavailable');return text;
}
export async function issueMessagingToken(channel,secret,fetchImpl=fetch){
 if(!/^\d{5,20}$/.test(channel||'')||!/^[a-f0-9]{32}$/i.test(secret||''))throw Error('token_unavailable');
 const r=await fetchImpl('https://api.line.me/oauth2/v3/token',{method:'POST',redirect:'manual',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'client_credentials',client_id:channel,client_secret:secret}).toString(),signal:AbortSignal.timeout(8000)});
 if(!r.ok||r.redirected)throw Error('token_unavailable');
 const d=await r.json();
 if(!/^[^\s]{40,2048}$/.test(d?.access_token||'')||d.token_type!=='Bearer'||!Number.isFinite(d.expires_in)||d.expires_in<=0||d.expires_in>900)throw Error('token_unavailable');
 return d.access_token;
}
// Read-only monthly Messaging API quota. The provider's consumption is approximate.
export async function readMessageQuota(env,{fetchImpl=fetch,clock=()=>new Date()}={}){
 if(!messagingReady(env))throw Error('unavailable');
 const period=appNativeNowJst(clock()).slice(0,7),deadline=AbortSignal.timeout(8000);
 const bounded=(u,o)=>fetchImpl(u,{...o,signal:deadline,cache:'no-store'});
 const token=await issueMessagingToken(env.APP_NATIVE_MESSAGING_CHANNEL_ID,env.APP_NATIVE_MESSAGING_SECRET,bounded);
 const read=async suffix=>{const r=await bounded('https://api.line.me/v2/bot/message/quota'+suffix,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token}});if(r.status!==200||r.redirected)throw Error('unavailable');return r.json();};
 const [q,c]=await Promise.all([read(''),read('/consumption')]);
 const count=v=>Number.isSafeInteger(v)&&v>=0;
 if(!['limited','none'].includes(q?.type)||q.type==='limited'&&!count(q.value)||q.type==='none'&&Object.hasOwn(q,'value')||!count(c?.totalUsage))throw Error('unavailable');
 const checked=clock();if(appNativeNowJst(checked).slice(0,7)!==period)throw Error('unavailable');
 return {month:period,limit:q.type==='limited'?q.value:null,used:c.totalUsage,checkedAt:checked.toISOString(),approximate:true};
}
// Menu failure never changes B/C or a committed membership operation.
export function queueRichMenu(env,sub,{fetchImpl=fetch,waitUntil,preserveTab=false}={}){
 if(!menuReady(env)||!SUBJECT.test(sub||'')||typeof waitUntil!=='function')return;
 const task=(async()=>{try{
  if(env.APP_NATIVE_SHARED_ROLE_ENABLED==='true'&&!await sharedRuntimeReady(env))return;
  const db=sharedRuntimeDb(env);
  const token=await issueMessagingToken(env.APP_NATIVE_MESSAGING_CHANNEL_ID,env.APP_NATIVE_MESSAGING_SECRET,fetchImpl);
  await syncMenu(token,db,sub,fetchImpl,null,developerPinEnabled(env),participantTallId(env),{smashEnabled:env.APP_NATIVE_MY_SMASH_ENABLED==='true',smashMemberPublic:mySmashMemberPublicEnabled(env),preserveTab,entryMenuState:env.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED==='true'&&env.APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED==='true'?()=>entryRecruitmentOpen(env.APP_NATIVE_BFF_DB,new Date()):null});
 }catch{console.warn('ZS_APP_STAGE_RICH_MENU_SYNC_NOT_CONFIRMED');}})();
 try{waitUntil(task);}catch{}
}

// Bounded reconciliation uses the same validated bot, role and menu definitions.
export async function runEntryMenuSync(env,{fetchImpl=fetch,clock=()=>new Date()}={}){
 if(env.APP_NATIVE_SHARED_ROLE_ENABLED==='true'){if(!await sharedRuntimeReady(env))return {ok:true,skipped:true};env={...env,APP_NATIVE_BFF_DB:sharedRuntimeDb(env)};}
 return reconcileEntryMenus({env,fetchImpl,clock,menuReady,issueToken:issueMessagingToken,syncUser:(token,db,sub,fetcher,state)=>syncMenu(token,db,sub,fetcher,null,developerPinEnabled(env),participantTallId(env),{smashEnabled:env.APP_NATIVE_MY_SMASH_ENABLED==='true',smashMemberPublic:mySmashMemberPublicEnabled(env),preserveTab:true,entryMenuState:state,linkedOnly:true,requireEntryReady:true})});
}
export function queueEntryMenuSync(env,{fetchImpl=fetch,clock=()=>new Date(),waitUntil}={}){
 if(!entryMenuSyncEnabled(env)||typeof waitUntil!=='function')return;
 try{waitUntil(runEntryMenuSync(env,{fetchImpl,clock}).catch(()=>console.warn('ZS_APP_STAGE_ENTRY_MENU_SYNC_NOT_CONFIRMED')));}catch{}
}

// Called only after the fenced visitor transaction commits. Recipients are
// resolved from current D1 membership, never supplied by the browser. The
// synchronous, bounded attempt is independent of the committed business result.
export async function sendVisitorNotification(env,notice,{fetchImpl=fetch,deliver}={}){
 if(!messagingReady(env))return 'unconfirmed';
 try{
  if(env.APP_NATIVE_SHARED_ROLE_ENABLED==='true'&&!await sharedRuntimeReady(env))return 'unconfirmed';
  if(!notice||!['request','decision'].includes(notice.kind)||typeof notice.ownerMemberId!=='string'||!dateOk(notice.date))return 'unconfirmed';
  const db=sharedRuntimeDb(env);
  const owner=await db.prepare('SELECT line_user_id,display_name FROM members WHERE member_id=? AND active=1').bind(notice.ownerMemberId).first();
  if(!owner||!SUBJECT.test(owner.line_user_id||''))return 'unconfirmed';
  const name=clean(notice.name,60),kana=clean(notice.kana,100),memo=clean(notice.memo,200),place=clean(notice.place,100),applicant=clean(owner.display_name,80);
  if(!name||!applicant||kana===null||memo===null||place===null)return 'unconfirmed';
  const lines=[notice.kind==='request'?'【ビジター申請のお知らせ】':'【ビジター申請の審査結果】',
   '参加希望日：'+notice.date.replace(/-/g,'/')+'('+weekdays[new Date(notice.date+'T00:00:00Z').getUTCDay()]+') '+place,'ビジター：'+name];
  if(kana)lines.push('氏名カナ：'+kana);
  if(memo)lines.push('備考：'+memo);
  let endpoint,recipient;
  if(notice.kind==='request'){
   if(notice.status!=='pending'||typeof notice.contactNote!=='string'||notice.contactNote.length>500||/[\u0000-\u0008\u000b-\u001f\u007f]/.test(notice.contactNote))return 'unconfirmed';
   lines.push('申請者：'+applicant);
   if(notice.contactNote.trim())lines.push('連絡事項：'+notice.contactNote.trim());
   lines.push('運用管理ツールのビジター管理でご確認ください。');
   if(!deliver){const r=await db.prepare('SELECT line_user_id FROM members WHERE active=1 AND is_admin=1 ORDER BY member_id LIMIT 101').bind().all();
   if(r?.success!==true||!Array.isArray(r.results)||r.results.length>100||r.results.some(x=>!SUBJECT.test(x.line_user_id||'')))return 'unconfirmed';
   if(!r.results.length)return 'no_admin';
   const ids=[...new Set(r.results.map(x=>x.line_user_id))];
   endpoint=ids.length===1?'push':'multicast';recipient=ids.length===1?ids[0]:ids;}
  }else{
   if(!['approved','rejected'].includes(notice.status)||typeof notice.contactNote!=='string'||notice.contactNote.length>500)return 'unconfirmed';
   lines.push('結果：'+(notice.status==='approved'?'承認':'却下'));
   if(notice.contactNote.trim())lines.push('連絡事項：'+notice.contactNote.trim());
   endpoint='push';recipient=owner.line_user_id;
  }
  const text=lines.join('\n');if(!validText(text))return 'unconfirmed';
  const messages=[{type:'text',text}];
  if(notice.kind==='request'&&/^\d{10}-[A-Za-z0-9]{8,20}$/.test(env.APP_NATIVE_LIFF_ID||'')&&/^[A-Za-z0-9_-]{3,100}$/.test(notice.practiceId||''))messages.push({type:'template',altText:'ビジター管理',template:{type:'buttons',text:'ビジター申請の確認はこちらから',actions:[{type:'uri',label:'ビジター管理',uri:'https://liff.line.me/'+env.APP_NATIVE_LIFF_ID+'?entry=visitorAdmin&practiceId='+encodeURIComponent(notice.practiceId)}]}});
  if(deliver)return await deliver({messages});
  const deadline=AbortSignal.timeout(5000),bounded=(u,o)=>fetchImpl(u,{...o,signal:deadline});
  const token=await issueMessagingToken(env.APP_NATIVE_MESSAGING_CHANNEL_ID,env.APP_NATIVE_MESSAGING_SECRET,bounded);
  const res=await bounded('https://api.line.me/v2/bot/message/'+endpoint,{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json','X-Line-Retry-Key':crypto.randomUUID()},body:JSON.stringify({to:recipient,messages})});
  // API acceptance is NOT evidence of delivery to the recipient. No automatic resend.
  return res.status===200&&!res.redirected?'accepted':'unconfirmed';
 }catch{return 'unconfirmed';}
}
async function verify(bytes,signature,secret){
 if(!/^[A-Za-z0-9+/]{43}=$/.test(signature))return false;
 let sig;try{sig=Uint8Array.from(atob(signature),x=>x.charCodeAt(0));}catch{return false;}
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 return crypto.subtle.verify('HMAC',key,sig,bytes);
}
async function readBody(req){
 const reader=req.body?.getReader();if(!reader)throw Error('bad_body');
 const chunks=[];let size=0;
 try{for(;;){const v=await reader.read();if(v.done)break;size+=v.value.byteLength;if(size>262144){await reader.cancel();throw Error('body_limit');}chunks.push(v.value);}}
 finally{reader.releaseLock();}
 const out=new Uint8Array(size);let offset=0;for(const c of chunks){out.set(c,offset);offset+=c.byteLength;}return out;
}
// Called only after the existing signature/destination and individual event guards.
export async function sharedRoleCommandReply(env,e,now){
 if(env?.APP_NATIVE_SHARED_ROLE_ENABLED!=='true'||!messagingReady(env)||env.APP_NATIVE_LIFF_ENABLED!=='true'||!/^\d{5,20}-[A-Za-z0-9]{6,40}$/.test(env.APP_NATIVE_LIFF_ID||'')||!env.APP_NATIVE_LIFF_ID.startsWith(env.LINE_LOGIN_CHANNEL_ID+'-')||['APP_NATIVE_DEVELOPER_ENABLED','APP_NATIVE_DEVELOPER_PIN_ENABLED','APP_NATIVE_DEVELOPER_MASTER_ENABLED'].some(k=>env[k]==='true'))return null;
 if(e?.type!=='message'||e.mode!=='active'||e.source?.type!=='user'||!SUBJECT.test(e.source.userId||'')||e.message?.type!=='text'||e.deliveryContext?.isRedelivery!==false||!Number.isSafeInteger(e.timestamp)||Math.abs(now.getTime()-e.timestamp)>120000||!(/^[0-9A-HJKMNP-TV-Z]{26}$/.test(e.webhookEventId||''))||!(/^(?:権限切替|権限切替 (?:メンバー|当番担当|管理者|開発者))$/.test(e.message.text||'')))return null;
 const db=env.APP_NATIVE_BFF_DB;
 const prepared=await db.prepare('SELECT '+sharedLegacyReadySql+' AND '+sharedNoWitnessSql+' AS ok').first();if(prepared?.ok!==1)return {text:ERROR,changed:false};
 const m=await db.prepare('SELECT active FROM members WHERE line_user_id=? AND active=1').bind(e.source.userId).first();if(m?.active!==1)return {text:DENIED,changed:false};
 return {text:'🔐 権限切替\n以下のリンクから権限切替画面を開いてください。\nhttps://liff.line.me/'+env.APP_NATIVE_LIFF_ID+'?entry=sharedRole',changed:false};
}
export async function handleLineWebhook(req,env,{fetchImpl=fetch,clock=()=>new Date(),waitUntil}={}){
 const shared=env?.APP_NATIVE_SHARED_ROLE_ENABLED==='true';
 if(shared&&!sharedRuntimeBindingValid(env))return response(503);
 if(!messagingReady(env))return response(404);
 const u=new URL(req.url);
 if(u.pathname!==LINE_WEBHOOK_PATH||u.search||req.method!=='POST'||req.headers.has('cookie')||req.headers.has('origin'))return response(404);
 let data;
 try{
  const bytes=await readBody(req);
  if(!await verify(bytes,req.headers.get('x-line-signature')||'',env.APP_NATIVE_MESSAGING_SECRET))return response(401);
  data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 }catch{return response(400);}
 if(data?.destination!==env.APP_NATIVE_MESSAGING_BOT_ID||!Array.isArray(data.events)||data.events.length>100)return response(403);
 const now=clock();if(!(now instanceof Date)||!Number.isFinite(now.getTime()))return response(503);
 let sharedReady=true;
 if(shared){try{sharedReady=await sharedRuntimeReady(env);env={...env,APP_NATIVE_BFF_DB:sharedRuntimeDb(env)};}catch{return response(503);}}
 const used=new Set(),menuUsers=new Set(),tabUsers=new Set();let token;
 for(const e of data.events){
  // Already authenticated by the existing signature and destination checks.
  if(sharedReady&&friendshipObservationEnabled(env))try{await observeEntryWebhook(env,e,now);}catch{/* preserve existing webhook behavior */}
  if(e?.source?.type==='group'&&e?.type==='message'&&e.message?.type==='text'&&e.message.text===GROUP_REGISTER_COMMAND){
   if(!sharedReady)continue;
   try{await registerApprovedGroupEvent(env,e,now,{getToken:async()=>token||(token=await issueMessagingToken(env.APP_NATIVE_MESSAGING_CHANNEL_ID,env.APP_NATIVE_MESSAGING_SECRET,fetchImpl)),fetchImpl});}catch{}
   continue;
  }
  if(sharedReady&&menuReady(env)&&tabUsers.size<5&&e?.type==='postback'&&e.mode==='active'&&e.source?.type==='user'&&SUBJECT.test(e.source.userId||'')&&e.deliveryContext?.isRedelivery!==true&&Number.isSafeInteger(e.timestamp)&&Math.abs(now.getTime()-e.timestamp)<=120000&&/^zs-v(?:[789]|10|11|12):(?:idle|(?:member|manager|admin)-[hn]-(?:member-[0-4]|manager|admin))$/.test(e.postback?.data||''))tabUsers.add(e.source.userId);
  if(sharedReady&&menuReady(env)&&menuUsers.size<5&&e?.mode==='active'&&e.source?.type==='user'&&SUBJECT.test(e.source.userId||'')&&Number.isSafeInteger(e.timestamp)&&Math.abs(now.getTime()-e.timestamp)<=120000&&(e.type==='follow'||e.type==='message'&&e.message?.type==='text'))menuUsers.add(e.source.userId);
  if(e?.type!=='message'||e.mode!=='active'||e.source?.type!=='user'||!SUBJECT.test(e.source.userId||'')||e.message?.type!=='text'||e.deliveryContext?.isRedelivery===true||!Number.isSafeInteger(e.timestamp)||Math.abs(now.getTime()-e.timestamp)>120000||!(/^[A-Za-z0-9_-]{20,128}$/.test(e.replyToken||''))||used.has(e.replyToken))continue;
  let dev=null;
  if(shared){try{dev=await sharedRoleCommandReply(env,e,now);}catch{return response(503);}}
  if(!sharedReady&&!dev)continue;
  const entry=sharedReady?entryReplyText(env,e.message.text):null;
  const normal=['日程確認','参加者一覧','参加予定'].includes(e.message.text);
  const smash=env.APP_NATIVE_MY_SMASH_ENABLED==='true'&&env.APP_NATIVE_LIFF_ID==='2012771887-50YzlwL5'&&typeof e.message.text==='string'&&['マイ☆スマッシュ','マイ★スマッシュ','マイスマッシュ','まいすまっしゅ','ガチャ'].includes(e.message.text.trim());
  if(smash&&!await mayDiscoverMySmash(env.APP_NATIVE_BFF_DB,e.source.userId,mySmashMemberPublicEnabled(env)))continue;
  if(!shared&&!normal&&!smash&&!entry&&developerEnabled(env)){try{dev=await handleDeveloperCommand(env,e,now);}catch{}}
  if(!normal&&!dev&&!smash&&!entry)continue;
  if(dev?.changed)menuUsers.add(e.source.userId);
  used.add(e.replyToken);
  if(!token){try{token=await issueMessagingToken(env.APP_NATIVE_MESSAGING_CHANNEL_ID,env.APP_NATIVE_MESSAGING_SECRET,fetchImpl);}catch{for(const sub of menuUsers)queueRichMenu(env,sub,{fetchImpl,waitUntil});return response(503);}}
  let text;
  try{
   const sub=e.source.userId;
   if(dev)text=dev.text;
   else if(entry)text=entry;
   else if(smash)text='🏸 マイ☆スマッシュはこちら\nhttps://liff.line.me/2012771887-50YzlwL5?entry=mySmash';
   else if(e.message.text==='日程確認'){
    const r=await readAppNativeScheduleInquiry({db:env.APP_NATIVE_BFF_DB,verifiedLineSubject:sub,body:{},now,legacyLineReply:true});text=r.data.text;
   }else if(e.message.text==='参加者一覧'&&env.APP_NATIVE_LIFF_ID==='2012771887-50YzlwL5'){
    const m=await env.APP_NATIVE_BFF_DB.prepare('SELECT active FROM members WHERE line_user_id=? AND active=1').bind(sub).first();if(!m)throw Error('forbidden');text='👥 参加者一覧はこちら\nhttps://liff.line.me/'+(participantTallId(env)||'2012771887-50YzlwL5?entry=participants');
   }else text=await readLineParticipants(env.APP_NATIVE_BFF_DB,sub,now);
   if(!validText(text))text=ERROR;
   else if(sharedReady&&(normal||smash||entry||dev)&&text!==ERROR&&text!==DENIED)queueLastAccess(env,{db:env.APP_NATIVE_BFF_DB,subject:sub,memberBinding:null,now,waitUntil,line:true});
  }catch(err){text=['forbidden','schedule_read_forbidden','schedule_read_unauthenticated'].includes(err?.code||err?.message)?DENIED:ERROR;}
  // A provider reply token is single-use. Never retry an ambiguous send or
  // fall back to push. Unknown/expired deliveries can be requested again by user.
  try{await fetchImpl('https://api.line.me/v2/bot/message/reply',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({replyToken:e.replyToken,messages:[{type:'text',text}]}),signal:AbortSignal.timeout(8000)});}catch{}
 }
 for(const sub of menuUsers)queueRichMenu(env,sub,{fetchImpl,waitUntil});
 for(const sub of tabUsers)if(!menuUsers.has(sub))queueRichMenu(env,sub,{fetchImpl,waitUntil,preserveTab:true});
 return response(200);
}
