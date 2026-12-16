import {revokeAdminNotices} from './admin-notice-role.mjs';
import {effectiveDutySql} from './effective-role.mjs';
import {PRODUCTION_NORMAL_RUNTIME,runtimeIdentityMatches,runtimeMySmashIdentityMatches,runtimeProductionLineIdentityMatches} from './runtime-identity.mjs';
/** Existing signed LINE role switching; LIFF candidate reuses the same PIN state machine. */
import {appNativeHashRequest} from './schedule-add.mjs';
const enc=new TextEncoder(),subOk=s=>typeof s==='string'&&/^U[0-9a-f]{32}$/i.test(s);
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const guard=(db,s,...v)=>q(db,"SELECT CASE WHEN ("+s+") THEN 1 ELSE json_extract('DEVELOPER_GUARD','$.ok') END AS authorized",...v);
const changed=db=>guard(db,'changes()=1');
const roleSql="CASE WHEN d.elevated=1 AND m.is_admin=1 THEN 'developer' WHEN m.is_admin=1 THEN 'admin' WHEN EXISTS(SELECT 1 FROM team_memberships tm JOIN duty_teams t ON t.team_id=tm.team_id WHERE tm.member_id=m.member_id AND tm.active=1 AND t.active=1) THEN 'duty' ELSE 'member' END";
const names={member:'一般',duty:'当番担当',admin:'管理者',developer:'開発者'};
const ready="EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2)";
const fail=()=>{throw Error('developer_unavailable');};
export function developerEnabled(env){return env?.APP_NATIVE_DEVELOPER_ENABLED==='true';}
async function hash(key,domain,v){
 if(typeof key!=='string'||key.length<32)fail();
 const k=await crypto.subtle.importKey('raw',enc.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',k,enc.encode('zs-developer-v1:'+domain+':'+v))),x=>x.toString(16).padStart(2,'0')).join('');
}
export async function developerPhraseHash(key,phrase){
 if(typeof phrase!=='string'||!/^[A-Za-z0-9_-]{24,128}$/.test(phrase))fail();
 return hash(key,'phrase',phrase);
}
function equal(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0;}
const pinRoleSql=roleSql.replace("EXISTS(SELECT 1 FROM team_memberships tm JOIN duty_teams t ON t.team_id=tm.team_id WHERE tm.member_id=m.member_id AND tm.active=1 AND t.active=1)",effectiveDutySql(true));
async function account(db,sub,pin=false){
 if(!subOk(sub))return null;
 const a=await q(db,"SELECT d.member_id,d.elevated,d.role_version,d.phrase_hash,m.is_admin,"+(pin?pinRoleSql:roleSql)+" AS role FROM app_developer_accounts d JOIN members m ON m.member_id=d.member_id WHERE m.line_user_id=? AND m.active=1",sub).first();
 if(!a)return null;
 if(!Object.hasOwn(names,a.role)||!Number.isSafeInteger(a.role_version)||a.role_version<0||![0,1].includes(a.elevated)||a.elevated===1&&a.is_admin!==1||(a.phrase_hash===null?(a.elevated!==0||a.role_version!==0):!/^[a-f0-9]{64}$/.test(a.phrase_hash)))fail();
 return a;
}
// Session display only: derive both capabilities from the same freshly
// validated account row; mutation authorization and fences remain independent.
export async function developerCapabilities(db,sub,memberId){
 const a=await account(db,sub),bound=!!a&&a.member_id===memberId;
 return {authorized:bound&&a.role==='developer',enrollmentPending:bound&&a.is_admin===1&&a.phrase_hash===null};
}
export async function developerAuthorized(db,sub,memberId){
 const a=await account(db,sub);return !!a&&a.member_id===memberId&&a.role==='developer';
}
// Enrollment is allowed only for the preselected identity, after a fresh
// verified LIFF exchange and the existing CSRF/session/member fence.
const pendingCondition="EXISTS(SELECT 1 FROM app_developer_accounts d JOIN members m ON m.member_id=d.member_id WHERE d.member_id=? AND m.line_user_id=? AND d.phrase_hash IS NULL AND d.elevated=0 AND d.role_version=0 AND m.active=1 AND m.is_admin=1) AND (SELECT COUNT(*) FROM app_developer_accounts)=1";
const recentProof="EXISTS(SELECT 1 FROM app_liff_sessions s JOIN app_liff_challenges h ON h.challenge_hash=s.challenge_hash AND h.browser_hash=s.browser_hash WHERE s.session_hash=? AND s.browser_hash=? AND s.member_binding=? AND s.revoked_at IS NULL AND s.expires_at>? AND h.completed_at BETWEEN ? AND ?)";
export async function developerEnrollmentPending(db,sub,memberId){
 const a=await account(db,sub);return !!a&&a.member_id===memberId&&a.is_admin===1&&a.phrase_hash===null;
}
export async function enrollDeveloper({db,session:s,body,now,key}){
 const deny=(status,code)=>{throw Object.assign(Error(code),{status,code});};
 if(s.source!=='liff'||!s.memberBinding||!await developerEnrollmentPending(db,s.sub,s.memberBinding))deny(403,'forbidden');
 if(!body||Object.keys(body).length!==1||typeof body.phrase!=='string'||!/^[a-f0-9]{32}$/.test(body.phrase))deny(400,'invalid_input');
 const at=Math.floor(now.getTime()/1000);
 if(!(await q(db,'SELECT '+recentProof+' AS ok',s.sh,s.bh,s.memberBinding,at,at-300,at).first())?.ok)deny(403,'forbidden');
 const ph=await developerPhraseHash(key,body.phrase),op='DEV-ENROLL-'+crypto.randomUUID(),requestHash=await appNativeHashRequest(key,['developer.enroll',s.memberBinding]);
 try{await batch(db,[guard(db,ready+' AND '+pendingCondition+' AND '+recentProof,s.memberBinding,s.sub,s.sh,s.bh,s.memberBinding,at,at-300,at),
  q(db,"UPDATE app_developer_accounts SET phrase_hash=?,elevated=1,role_version=1 WHERE member_id=? AND phrase_hash IS NULL AND role_version=0",ph,s.memberBinding),changed(db),
  q(db,"INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'developer.enroll',?,?,?,?)",op,s.memberBinding,now.toISOString(),s.memberBinding,JSON.stringify({requestHash,response:{enrolled:true,version:1}})),changed(db)]);
 }catch{deny(503,'result_unknown');}
 return {enrolled:true};
}
export function developerFence(db,sub,memberId){
 return guard(db,"EXISTS(SELECT 1 FROM app_developer_accounts d JOIN members m ON m.member_id=d.member_id WHERE d.member_id=? AND m.line_user_id=? AND m.active=1 AND m.is_admin=1 AND d.elevated=1)",memberId,sub);
}
async function batch(db,statements){
 const out=await db.batch(statements);
 if(!Array.isArray(out)||out.length!==statements.length||out.some(x=>x?.success!==true||x.results?.some(y=>Object.hasOwn(y,'authorized')&&y.authorized!==1)))fail();
}
const activePreimage="EXISTS(SELECT 1 FROM app_developer_accounts d JOIN members m ON m.member_id=d.member_id WHERE d.member_id=? AND m.line_user_id=? AND m.active=1 AND d.role_version=? AND "+roleSql+"=?)";
const pinActivePreimage=activePreimage.replace(roleSql,pinRoleSql);
const lastAdmin="EXISTS(SELECT 1 FROM members WHERE active=1 AND is_admin=1 AND member_id<>?)";
const hasRealDuty="EXISTS(SELECT 1 FROM team_memberships tm JOIN duty_teams t ON t.team_id=tm.team_id WHERE tm.member_id=? AND tm.active=1 AND t.active=1 AND tm.team_id<>'T-ROLE-DUTY')";
const noChange='権限切替の結果を確認できませんでした。再送せず、LINEから画面を開き直して現在の権限を確認してください。';

export function developerPinEnabled(env){return developerEnabled(env)&&env?.APP_NATIVE_DEVELOPER_PIN_ENABLED==='true';}
export function developerMasterEnabled(env){return developerPinEnabled(env)&&env?.APP_NATIVE_DEVELOPER_MASTER_ENABLED==='true';}
// Reuse the existing fixed build identity. A LINE message or URL never chooses the environment.
export function roleScreenLiffId(env){
 if(!developerPinEnabled(env)||env?.APP_NATIVE_LIFF_ENABLED!=='true'||env.ZS_APP_STAGE_MEMBER_ENABLED!=='true')return null;
 const matched=PRODUCTION_NORMAL_RUNTIME?runtimeProductionLineIdentityMatches(env):runtimeIdentityMatches(env.LINE_LOGIN_CHANNEL_ID,env.APP_NATIVE_BFF_ORIGIN)&&runtimeMySmashIdentityMatches(env);
 return matched?env.APP_NATIVE_LIFF_ID:null;
}
const pinNames={...names,member:'メンバー'};
const pinFormat=v=>typeof v==='string'&&/^[0-9]{8}$/.test(v);
const pinDigest=(key,id,pin)=>hash(key,'pin:'+id,pin);
const recoveryFormat=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
const recoveryDigest=(key,id,code)=>hash(key,'recovery:'+id,code);
const pinState=(db,id)=>q(db,'SELECT * FROM app_developer_pin_state WHERE member_id=?',id).first();
const lockText='⚠️ 試行回数の上限に達しました。15分間、権限切替を制限します。';
const lockedText='⚠️ 権限切替はロック中です。解除時刻までお待ちください。';
const pinReply=(text,changed=false)=>({text,changed});
const pinPreimage= (db,a,sub,p)=>guard(db,ready+' AND '+pinActivePreimage+" AND EXISTS(SELECT 1 FROM app_developer_accounts WHERE member_id=? AND phrase_hash=?) AND EXISTS(SELECT 1 FROM app_developer_pin_state WHERE member_id=? AND revision=? AND pin_version=?)",a.member_id,sub,a.role_version,a.role,a.member_id,a.phrase_hash,a.member_id,p.revision,p.pin_version);
const pinEvent=(db,a,event,kind,at)=>[guard(db,'NOT EXISTS(SELECT 1 FROM app_developer_pin_events WHERE event_hash=?) AND NOT EXISTS(SELECT 1 FROM app_developer_switches WHERE request_event=? OR confirmation_event=?)',event,event,event),q(db,'INSERT INTO app_developer_pin_events(event_hash,member_id,kind,created_at) VALUES(?,?,?,?)',event,a.member_id,kind,at),changed(db)];
function pinFailure(db,a,sub,p,at,event=null){
 const failures=(p.locked_until&&p.locked_until<=at?0:p.failures)+1,locked=failures>=5;
 return {failures,locked,statements:[pinPreimage(db,a,sub,p),...(event?pinEvent(db,a,event,'incorrect',at):[]),q(db,'UPDATE app_developer_pin_state SET revision=revision+1,failures=?,locked_until=?,pending_event=CASE WHEN ?=1 THEN NULL ELSE pending_event END WHERE member_id=? AND revision=?',failures,locked?at+900:0,locked?1:0,a.member_id,p.revision),changed(db)]};
}
export async function rotateDeveloperPin({db,session:s,body,now,key}){
 const deny=(status,code)=>{throw Object.assign(Error(code),{status,code});};
 if(s.source!=='liff'||!s.memberBinding||!await developerAuthorized(db,s.sub,s.memberBinding))deny(403,'forbidden');
 if(!body||Object.keys(body).length!==4||typeof body.current!=='string'||!pinFormat(body.next)||body.next!==body.confirm||!recoveryFormat(body.recovery))deny(400,'invalid_input');
 const a=await account(db,s.sub,true),p=await pinState(db,s.memberBinding),at=Math.floor(now.getTime()/1000);
 if(!a||a.member_id!==s.memberBinding||a.role!=='developer'||a.phrase_hash===null)deny(403,'forbidden');
 if(!(await q(db,'SELECT '+recentProof+' AS ok',s.sh,s.bh,s.memberBinding,at,at-300,at).first())?.ok)deny(403,'forbidden');
 if(p?.locked_until>at)deny(429,'pin_locked');
 if(p?.recovery_hash&&equal(await recoveryDigest(key,a.member_id,body.recovery),p.recovery_hash))deny(400,'invalid_input');
 if(p?!pinFormat(body.current):!/^[A-Za-z0-9_-]{24,128}$/.test(body.current))deny(400,'invalid_input');
 const current=p?await pinDigest(key,a.member_id,body.current):await developerPhraseHash(key,body.current);
 if(!equal(current,a.phrase_hash)){
  if(p){const f=pinFailure(db,a,s.sub,p,at);try{await batch(db,f.statements);}catch{deny(503,'result_unknown');}if(f.locked)deny(429,'pin_locked');}
  deny(403,'forbidden');
 }
 const next=await pinDigest(key,a.member_id,body.next),recovery=await recoveryDigest(key,a.member_id,body.recovery),version=(p?.pin_version||0)+1,op='DEV-PIN-'+crypto.randomUUID(),requestHash=await appNativeHashRequest(key,['developer.pin_change',a.member_id,version,op]);
 const st=[guard(db,ready+' AND '+pinActivePreimage+" AND EXISTS(SELECT 1 FROM app_developer_accounts WHERE member_id=? AND phrase_hash=?) AND "+recentProof,a.member_id,s.sub,a.role_version,a.role,a.member_id,a.phrase_hash,s.sh,s.bh,s.memberBinding,at,at-300,at),
  ...(p?[pinPreimage(db,a,s.sub,p),q(db,'UPDATE app_developer_pin_state SET pin_version=?,revision=revision+1,failures=0,locked_until=0,pending_event=NULL,recovery_hash=? WHERE member_id=? AND revision=?',version,recovery,a.member_id,p.revision),changed(db)]:[guard(db,'NOT EXISTS(SELECT 1 FROM app_developer_pin_state WHERE member_id=?)',a.member_id),q(db,'INSERT INTO app_developer_pin_state(member_id,pin_version,revision,recovery_hash,duty_override) SELECT ?,1,0,?,CASE WHEN '+effectiveDutySql(false)+' THEN 1 ELSE 0 END FROM members m WHERE m.member_id=?',a.member_id,recovery,a.member_id),changed(db)]),
  q(db,'UPDATE app_developer_accounts SET phrase_hash=? WHERE member_id=? AND phrase_hash=?',next,a.member_id,a.phrase_hash),changed(db),
  q(db,"INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'developer.pin_change',?,?,?,?)",op,a.member_id,now.toISOString(),a.member_id,JSON.stringify({requestHash,response:{changed:true,pinVersion:version}})),changed(db)];
 try{await batch(db,st);}catch{deny(503,'result_unknown');}
 return {changed:true};
}

const masterFormat=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{12,128}$/.test(v)&&!pinFormat(v);
const masterDigest=(key,id,value)=>hash(key,'master:'+id,value);
const masterState=(db,id)=>q(db,'SELECT * FROM app_developer_master_credentials WHERE member_id=?',id).first();
const passDeny=(status,code)=>{throw Object.assign(Error(code),{status,code});};
async function passphraseContext(db,s,now){
 if(s.source!=='liff'||!s.memberBinding||!await developerAuthorized(db,s.sub,s.memberBinding))passDeny(403,'forbidden');
 const a=await account(db,s.sub,true),at=Math.floor(now.getTime()/1000);
 if(!a||a.member_id!==s.memberBinding||a.role!=='developer'||a.phrase_hash===null)passDeny(403,'forbidden');
 if(!(await q(db,'SELECT '+recentProof+' AS ok',s.sh,s.bh,s.memberBinding,at,at-300,at).first())?.ok)passDeny(403,'forbidden');
 const p=await pinState(db,a.member_id),k=await masterState(db,a.member_id);
 if(k&&(!p||k.pin_version!==p.pin_version||p.recovery_hash!==null))passDeny(503,'result_unknown');
 return {a,p,k,at};
}
export async function readDeveloperPassphrase({db,session:s,now,key,unseal}){
 const {a,p,k}=await passphraseContext(db,s,now);
 if(!k)return {configured:false,current:null};
 const current=await unseal(k.pin_iv,k.pin_ciphertext,'developer-pin:'+a.member_id+':'+p.pin_version);
 if(!pinFormat(current)||!equal(await pinDigest(key,a.member_id,current),a.phrase_hash))passDeny(503,'result_unknown');
 // Recheck secret/version and live developer before returning sensitive data.
 const after=await passphraseContext(db,s,now);
 if(!after.k||after.k.pin_version!==k.pin_version||after.a.phrase_hash!==a.phrase_hash||after.k.pin_ciphertext!==k.pin_ciphertext)passDeny(409,'conflict');
 return {configured:true,current};
}
export async function changeDeveloperPassphrase({db,session:s,body,now,key,seal}){
 const {a,p,k,at}=await passphraseContext(db,s,now);
 const setup=!k;
 if(!body||Object.keys(body).length!==(setup?4:2)||!pinFormat(body.next)||body.next!==body.confirm||
    (setup&&(!masterFormat(body.master)||typeof body.legacyProof!=='string'))||
    (!setup&&(Object.hasOwn(body,'master')||Object.hasOwn(body,'legacyProof'))))passDeny(400,'invalid_input');
 if(p?.locked_until>at)passDeny(429,'pin_locked');
 if(setup){
  if(p?!pinFormat(body.legacyProof):!/^[A-Za-z0-9_-]{24,128}$/.test(body.legacyProof))passDeny(400,'invalid_input');
  const proof=p?await pinDigest(key,a.member_id,body.legacyProof):await developerPhraseHash(key,body.legacyProof);
  if(!equal(proof,a.phrase_hash)){
   if(p){const f=pinFailure(db,a,s.sub,p,at);try{await batch(db,f.statements);}catch{passDeny(503,'result_unknown');}if(f.locked)passDeny(429,'pin_locked');}
   passDeny(403,'forbidden');
  }
 }
 const version=(p?.pin_version||0)+1,next=await pinDigest(key,a.member_id,body.next);
 if(!setup&&equal(next,a.phrase_hash))return {changed:false,current:body.next};
 const master=setup?await masterDigest(key,a.member_id,body.master):k.master_hash;
 const sealed=await seal(body.next,'developer-pin:'+a.member_id+':'+version);
 const op='DEV-PIN-'+crypto.randomUUID(),requestHash=await appNativeHashRequest(key,['developer.pin_change',a.member_id,version,op]);
 const st=[guard(db,ready+' AND '+pinActivePreimage+" AND EXISTS(SELECT 1 FROM app_developer_accounts WHERE member_id=? AND phrase_hash=?) AND "+recentProof,a.member_id,s.sub,a.role_version,a.role,a.member_id,a.phrase_hash,s.sh,s.bh,s.memberBinding,at,at-300,at),
  ...(setup?[guard(db,'NOT EXISTS(SELECT 1 FROM app_developer_master_credentials WHERE member_id=?)',a.member_id)]:[guard(db,'EXISTS(SELECT 1 FROM app_developer_master_credentials WHERE member_id=? AND pin_version=? AND master_hash=?)',a.member_id,k.pin_version,k.master_hash)]),
  ...(p?[pinPreimage(db,a,s.sub,p),q(db,'UPDATE app_developer_pin_state SET pin_version=?,revision=revision+1,failures=0,locked_until=0,pending_event=NULL,recovery_hash=NULL WHERE member_id=? AND revision=?',version,a.member_id,p.revision),changed(db)]:[guard(db,'NOT EXISTS(SELECT 1 FROM app_developer_pin_state WHERE member_id=?)',a.member_id),q(db,'INSERT INTO app_developer_pin_state(member_id,pin_version,revision,recovery_hash,duty_override) SELECT ?,1,0,NULL,CASE WHEN '+effectiveDutySql(false)+' THEN 1 ELSE 0 END FROM members m WHERE m.member_id=?',a.member_id,a.member_id),changed(db)]),
  ...(setup?[q(db,'INSERT INTO app_developer_master_credentials(member_id,master_hash,pin_version,pin_iv,pin_ciphertext) VALUES(?,?,?,?,?)',a.member_id,master,version,sealed.iv,sealed.ciphertext),changed(db)]:[q(db,'UPDATE app_developer_master_credentials SET pin_version=?,pin_iv=?,pin_ciphertext=? WHERE member_id=? AND pin_version=?',version,sealed.iv,sealed.ciphertext,a.member_id,k.pin_version),changed(db)]),
  q(db,'UPDATE app_developer_accounts SET phrase_hash=? WHERE member_id=? AND phrase_hash=?',next,a.member_id,a.phrase_hash),changed(db),
  q(db,"INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'developer.pin_change',?,?,?,?)",op,a.member_id,now.toISOString(),a.member_id,JSON.stringify({requestHash,response:{changed:true,pinVersion:version,masterConfigured:true}})),changed(db)];
 try{await batch(db,st);}catch{passDeny(503,'result_unknown');}
 return {changed:true,current:body.next};
}

async function pinCommand(db,key,a,sub,p,e,now,start,digits,masterMode=false,k=null,noticeEnabled=false,screen=null){
 const at=Math.floor(now.getTime()/1000),event=screen?await hash(key,'screen-event',screen.session.sh+':'+screen.requestId):await hash(key,'event',e.webhookEventId);
 const proof=screen?[guard(db,recentProof,screen.session.sh,screen.session.bh,a.member_id,at,at-300,at)]:[];
 const reply=(code,text,changed=false,extra={})=>screen?{code,text,changed,...extra}:pinReply(text,changed);
 const tokenFor=request=>screen?hash(key,'screen-request',screen.session.sh+':'+request):hash(key,'pin-request',request);
 if(await q(db,'SELECT event_hash FROM app_developer_pin_events WHERE event_hash=?',event).first())return screen?reply('result_unknown',noChange):null;
 if(p.locked_until>at)return reply('locked',lockedText,false,{lockedUntil:p.locked_until});
 const failures=p.locked_until?0:p.failures;
 if(start){
  const to=Object.keys(pinNames).find(k=>pinNames[k]===start[1]);
  const st=[...proof,pinPreimage(db,a,sub,p),...pinEvent(db,a,event,'start',at)];
  if(to!==a.role&&['member','duty'].includes(to)&&!(masterMode?k:p.recovery_hash))return reply('setup_required',masterMode?'開発者メニューでマスターパスフレーズの初回設定が必要です。':'開発者に戻り、パスフレーズ設定で新しい復旧コードを保存してください。');
  if(to!==a.role){
   const token=await tokenFor(event);
   st.push(q(db,'INSERT INTO app_developer_switches(request_event,member_id,token_hash,from_role,to_role,expected_version,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?)',event,a.member_id,token,a.role,to,a.role_version,at,at+180),changed(db));
  }
  st.push(q(db,'UPDATE app_developer_pin_state SET revision=revision+1,failures=?,locked_until=0,pending_event=? WHERE member_id=? AND revision=?',failures,to===a.role?null:event,a.member_id,p.revision),changed(db));
  try{await batch(db,st);}catch{return reply('result_unknown',noChange);}
  return reply(to===a.role?'unchanged':'pending',to===a.role?'現在の権限は'+pinNames[a.role]+'です。':'現在：'+pinNames[a.role]+' → '+pinNames[to]+(screen?'\n3分以内にパスフレーズを入力してください。':masterMode?'\n3分以内にパスフレーズを送信してください。':'\n3分以内に8桁のパスフレーズを送信してください。'),false,to===a.role?{role:a.role}:{ticket:event,expiresAt:at+180,role:a.role,target:to});
 }
 if(!digits||!p.pending_event)return screen?reply('expired','権限切替の有効期限が切れました。最初からやり直してください。'):null;
 const x=await q(db,"SELECT * FROM app_developer_switches WHERE request_event=? AND member_id=? AND state='pending' AND expires_at>? AND created_at<=?",p.pending_event,a.member_id,at,at).first();
 if(!x||x.expected_version!==a.role_version||x.from_role!==a.role||!Object.hasOwn(pinNames,x.to_role))return reply('expired','権限切替の有効期限が切れました。最初からやり直してください。');
 // A new start on either channel supersedes the old pending request, but
 // confirmation never crosses channels or authenticated LIFF sessions.
 if((screen&&screen.ticket!==x.request_event)||!equal(x.token_hash,await tokenFor(x.request_event)))return reply('expired','切替先を指定し直してください。');
 const regularOk=pinFormat(digits)&&equal(await pinDigest(key,a.member_id,digits),a.phrase_hash);
 const masterOk=masterMode&&k&&masterFormat(digits)&&equal(await masterDigest(key,a.member_id,digits),k.master_hash);
 if(!regularOk&&!masterOk){
  const f=pinFailure(db,a,sub,p,at,event);try{await batch(db,[...proof,...f.statements]);}catch{return reply('result_unknown',noChange);}
  return reply(f.locked?'locked':'credential_mismatch',f.locked?lockText:'❌ パスフレーズが一致しません。\n残り試行回数：'+(5-f.failures)+'回',false,f.locked?{lockedUntil:at+900}:{remaining:5-f.failures});
 }
 const to=x.to_role,admin=['admin','developer'].includes(to)?1:0,op='DEV-'+x.request_event;
 if(['member','duty'].includes(to)&&!(masterMode?k:p.recovery_hash))return reply('setup_required',masterMode?'マスターパスフレーズの初回設定が必要です。':'復旧コードの再発行が必要です。開発者に戻ってください。');
 const st=[...proof,pinPreimage(db,a,sub,p),...(masterMode&&k?[guard(db,'EXISTS(SELECT 1 FROM app_developer_master_credentials WHERE member_id=? AND pin_version=? AND master_hash=?)',a.member_id,k.pin_version,k.master_hash)]:[]),...pinEvent(db,a,event,'verified',at),
  guard(db,"EXISTS(SELECT 1 FROM app_developer_pin_state p JOIN app_developer_switches x ON x.request_event=p.pending_event WHERE p.member_id=? AND x.request_event=? AND x.state='pending' AND x.expires_at>? AND x.expected_version=? AND x.token_hash=?) AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?)",a.member_id,x.request_event,at,a.role_version,x.token_hash,op)];
 st.push(q(db,"UPDATE app_developer_switches SET state='processing',confirmation_event=? WHERE request_event=? AND state='pending'",event,x.request_event),changed(db));
 // Membership is never mutated. Keep the separate permission override in the same atomic batch.
 if(['member','duty'].includes(to))st.push(q(db,'UPDATE app_developer_pin_state SET duty_override=? WHERE member_id=? AND revision=?',to==='duty'?1:0,a.member_id,p.revision),changed(db));
 const requestHash=await appNativeHashRequest(key,['developer.self_role',a.member_id,x.from_role,to,a.role_version,x.request_event]);
 st.push(q(db,"UPDATE members SET is_admin=? WHERE member_id=? AND active=1",admin,a.member_id),changed(db),
  q(db,"UPDATE app_developer_accounts SET elevated=?,role_version=role_version+1 WHERE member_id=? AND role_version=?",to==='developer'?1:0,a.member_id,a.role_version),changed(db),
  guard(db,pinActivePreimage,a.member_id,sub,a.role_version+1,to),
  q(db,"UPDATE app_developer_switches SET state='completed' WHERE request_event=? AND state='processing' AND confirmation_event=?",x.request_event,event),changed(db),
  q(db,"UPDATE app_developer_pin_state SET revision=revision+1,failures=0,locked_until=0,pending_event=NULL WHERE member_id=? AND revision=?",a.member_id,p.revision),changed(db),
  q(db,"INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'developer.self_role',?,?,?,?)",op,a.member_id,now.toISOString(),a.member_id,JSON.stringify({requestHash,response:{from:x.from_role,to,version:a.role_version+1}})),changed(db));
 if(noticeEnabled&&a.is_admin===1&&admin===0)st.push(...revokeAdminNotices(db,{actor:a.member_id,memberId:a.member_id,at:now.toISOString(),roleOperationId:op,requestHash}));
 try{await batch(db,st);}catch{return reply('result_unknown',noChange);}
 return reply('changed','✅ '+pinNames[to]+'に権限を変更しました。LINEから画面を開き直してください。',true,{role:to,version:a.role_version+1});
}

/** Candidate LIFF adapter. The BFF supplies a verified session, CSRF and
 * session-fenced binding; it never constructs a fictional LINE webhook. */
export async function developerScreenRole({db,session:s,body,now,key,env}){
 const deny=(status,code)=>{throw Object.assign(Error(code),{status,code});};
 if(!developerPinEnabled(env)||s.source!=='liff'||!s.memberBinding)deny(403,'forbidden');
 const at=Math.floor(now.getTime()/1000);
 if(!(await q(db,'SELECT '+recentProof+' AS ok',s.sh,s.bh,s.memberBinding,at,at-300,at).first())?.ok)deny(403,'forbidden');
 const a=await account(db,s.sub,true);
 if(!a||a.member_id!==s.memberBinding||a.phrase_hash===null)deny(403,'forbidden');
 const p=await pinState(db,a.member_id),masterMode=developerMasterEnabled(env),k=masterMode&&p?await masterState(db,a.member_id):null;
 if(!p||masterMode&&!k||k&&(k.pin_version!==p.pin_version||p.recovery_hash!==null))deny(403,'forbidden');
 if(!body||typeof body!=='object'||Array.isArray(body))deny(400,'invalid_input');
 if(body.action==='status'&&Object.keys(body).length===1)return {code:'ready',role:a.role,lockedUntil:p.locked_until>at?p.locked_until:0};
 if(typeof body.requestId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(body.requestId))deny(400,'invalid_input');
 const screen={session:s,requestId:body.requestId};
 let start=null,digits=null;
 if(body.action==='begin'&&Object.keys(body).length===3&&typeof body.target==='string'&&Object.hasOwn(pinNames,body.target))start=[null,pinNames[body.target]];
 else if(body.action==='confirm'&&Object.keys(body).length===4&&typeof body.ticket==='string'&&/^[a-f0-9]{64}$/.test(body.ticket)&&(pinFormat(body.secret)||masterMode&&masterFormat(body.secret))){screen.ticket=body.ticket;digits=body.secret;}
 else deny(400,'invalid_input');
 return pinCommand(db,key,a,s.sub,p,null,now,start,digits,masterMode,k,env.APP_NATIVE_NOTIFICATION_ENABLED==='true',screen);
}


async function recoverPin(db,key,a,sub,p,e,now,code,nextPin){
 const at=Math.floor(now.getTime()/1000),event=await hash(key,'event',e.webhookEventId);
 if(await q(db,'SELECT event_hash FROM app_developer_pin_events WHERE event_hash=?',event).first())return null;
 if(!p.recovery_hash||!equal(await recoveryDigest(key,a.member_id,code),p.recovery_hash))return pinReply('復旧コードを確認できません。');
 const next=await pinDigest(key,a.member_id,nextPin),version=p.pin_version+1,op='DEV-RECOVERY-'+event,requestHash=await appNativeHashRequest(key,['developer.pin_change',a.member_id,version,op]);
 if(equal(next,a.phrase_hash))return pinReply('現在とは異なる8桁のパスフレーズを指定してください。');
 const st=[pinPreimage(db,a,sub,p),...pinEvent(db,a,event,'recovery',at),
  q(db,'UPDATE app_developer_pin_state SET pin_version=?,revision=revision+1,recovery_hash=NULL,failures=0,locked_until=0,pending_event=NULL WHERE member_id=? AND revision=? AND recovery_hash=?',version,a.member_id,p.revision,p.recovery_hash),changed(db),
  q(db,'UPDATE app_developer_accounts SET phrase_hash=? WHERE member_id=? AND phrase_hash=?',next,a.member_id,a.phrase_hash),changed(db),
  q(db,"INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'developer.pin_change',?,?,?,?)",op,a.member_id,now.toISOString(),a.member_id,JSON.stringify({requestHash,response:{changed:true,recovered:true,pinVersion:version}})),changed(db)];
 try{await batch(db,st);}catch{return pinReply('復旧結果を確認できません。再送せず、新しいパスフレーズで現在の権限を確認してください。');}
 return pinReply('✅ パスフレーズを再設定しました。復旧コードは使用済みです。開発者に戻り、パスフレーズ設定で新しい復旧コードを発行してください。');
}

export async function handleDeveloperCommand(env,e,now){
 if(!developerEnabled(env))return null;
 if(e?.type!=='message'||e.mode!=='active'||e.source?.type!=='user'||!subOk(e.source.userId)||e.message?.type!=='text'||e.deliveryContext?.isRedelivery!==false||!Number.isSafeInteger(e.timestamp)||Math.abs(now.getTime()-e.timestamp)>120000||!(/^[0-9A-HJKMNP-TV-Z]{26}$/.test(e.webhookEventId||'')))return null;
 if(e.message.text==='権限切替'){const id=roleScreenLiffId(env);return id?pinReply('権限切替はこちらから行ってください。\nhttps://liff.line.me/'+id+'?entry=roleSwitch'):null;}
 const text=e.message.text,confirm=/^権限切替確認 ([a-f0-9-]{36})$/.exec(text||''),start=/^([A-Za-z0-9_-]{24,128}) (一般|当番担当|管理者|開発者)$/.exec(text||'');
 const pinStart=/^権限切替 (メンバー|当番担当|管理者|開発者)$/.exec(text||''),masterMode=developerMasterEnabled(env),digits=(pinFormat(text)||(masterMode&&masterFormat(text)))?text:null,pinEnabled=developerPinEnabled(env),recovery=/^パスフレーズ復旧 ([a-f0-9]{32}) ([0-9]{8})$/.exec(text||'');
 if(!confirm&&!start&&!(pinEnabled&&(pinStart||digits||recovery)))return null;
 const db=env.APP_NATIVE_BFF_DB,key=env.APP_NATIVE_AUDIT_HMAC_KEY,sub=e.source.userId,at=Math.floor(now.getTime()/1000);
 const a=await account(db,sub,pinEnabled);if(!a||a.phrase_hash===null)return pinEnabled&&pinStart?pinReply('権限切替を利用できません。'):null;
 if(pinEnabled){const p=await pinState(db,a.member_id);if(masterMode&&recovery)return null;if(p){const k=masterMode?await masterState(db,a.member_id):null;if(k&&(k.pin_version!==p.pin_version||p.recovery_hash!==null))return pinReply(noChange);if(recovery)return recoverPin(db,key,a,sub,p,e,now,recovery[1],recovery[2]);if(pinStart||digits)return pinCommand(db,key,a,sub,p,e,now,pinStart,digits,masterMode,k,env.APP_NATIVE_NOTIFICATION_ENABLED==='true');return null;}if(pinStart)return pinReply('開発者メニューでパスフレーズを設定してください。');if(digits||recovery||masterMode)return null;}
 const event=await hash(key,'event',e.webhookEventId);
 if(start){
  if(!equal(await developerPhraseHash(key,start[1]),a.phrase_hash))return null;
  const to=Object.keys(names).find(k=>names[k]===start[2]);
  if(to===a.role)return {text:'現在の権限は'+names[a.role]+'です。',changed:false};
  if(['member','duty'].includes(to)&&a.is_admin===1&&!(await q(db,'SELECT '+lastAdmin+' AS ok',a.member_id).first())?.ok)return {text:'最後の管理者は権限を下げられません。',changed:false};
  if(to==='member'&&(await q(db,'SELECT '+hasRealDuty+' AS ok',a.member_id).first())?.ok)return {text:'実際の当番チーム所属を保持するため、一般への切替はできません。',changed:false};
  const code=crypto.randomUUID(),token=await hash(key,'confirm',code);
  try{await batch(db,[guard(db,ready+' AND '+activePreimage+' AND NOT EXISTS(SELECT 1 FROM app_developer_switches WHERE request_event=? OR confirmation_event=?)',a.member_id,sub,a.role_version,a.role,event,event),
    q(db,"INSERT INTO app_developer_switches(request_event,member_id,token_hash,from_role,to_role,expected_version,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?)",event,a.member_id,token,a.role,to,a.role_version,at,at+180),changed(db)]);}catch{return {text:noChange,changed:false};}
  return {text:'現在：'+names[a.role]+' → '+names[to]+'\n3分以内に次のメッセージを送信してください。\n権限切替確認 '+code,changed:false};
 }
 const token=await hash(key,'confirm',confirm[1]);
 const x=await q(db,"SELECT * FROM app_developer_switches WHERE member_id=? AND token_hash=? AND state='pending' AND expires_at>? AND created_at<=?",a.member_id,token,at,at).first();
 if(!x||x.expected_version!==a.role_version||x.from_role!==a.role||!Object.hasOwn(names,x.to_role))return {text:'確認の有効期限または権限が変わっています。最初からやり直してください。',changed:false};
 const to=x.to_role,admin=['admin','developer'].includes(to)?1:0,op='DEV-'+x.request_event;
 const st=[guard(db,ready+' AND '+activePreimage+" AND EXISTS(SELECT 1 FROM app_developer_switches WHERE request_event=? AND member_id=? AND token_hash=? AND state='pending' AND expires_at>? AND expected_version=?) AND NOT EXISTS(SELECT 1 FROM app_developer_switches WHERE request_event=? OR confirmation_event=?) AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?)",a.member_id,sub,a.role_version,a.role,x.request_event,a.member_id,token,at,a.role_version,event,event,op)];
 if(a.is_admin===1&&admin===0)st.push(guard(db,lastAdmin,a.member_id));
 if(to==='member')st.push(guard(db,'NOT '+hasRealDuty,a.member_id));
 st.push(q(db,"UPDATE app_developer_switches SET state='processing',confirmation_event=? WHERE request_event=? AND state='pending'",event,x.request_event),changed(db));
 if(to==='member')st.push(q(db,"UPDATE team_memberships SET active=0 WHERE member_id=? AND team_id='T-ROLE-DUTY' AND active=1",a.member_id));
 if(to==='duty'){
  st.push(q(db,"INSERT INTO duty_teams(team_id,team_name,active) SELECT 'T-ROLE-DUTY','権限管理用・当番担当',1 WHERE NOT EXISTS(SELECT 1 FROM duty_teams WHERE team_id='T-ROLE-DUTY') AND NOT EXISTS(SELECT 1 FROM team_memberships tm JOIN duty_teams t ON t.team_id=tm.team_id WHERE tm.member_id=? AND tm.active=1 AND t.active=1)",a.member_id));
  st.push(q(db,"INSERT INTO team_memberships(team_id,member_id,active) SELECT 'T-ROLE-DUTY',?,1 WHERE EXISTS(SELECT 1 FROM duty_teams WHERE team_id='T-ROLE-DUTY' AND active=1) AND NOT EXISTS(SELECT 1 FROM team_memberships tm JOIN duty_teams t ON t.team_id=tm.team_id WHERE tm.member_id=? AND tm.active=1 AND t.active=1) ON CONFLICT(team_id,member_id) DO UPDATE SET active=1",a.member_id,a.member_id));
 }
 const requestHash=await appNativeHashRequest(key,['developer.self_role',a.member_id,x.from_role,to,a.role_version,x.request_event]);
 st.push(q(db,"UPDATE members SET is_admin=? WHERE member_id=? AND active=1",admin,a.member_id),changed(db),
  q(db,"UPDATE app_developer_accounts SET elevated=?,role_version=role_version+1 WHERE member_id=? AND role_version=?",to==='developer'?1:0,a.member_id,a.role_version),changed(db),
  guard(db,activePreimage,a.member_id,sub,a.role_version+1,to),
  q(db,"UPDATE app_developer_switches SET state='completed' WHERE request_event=? AND state='processing' AND confirmation_event=?",x.request_event,event),changed(db),
  q(db,"INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'developer.self_role',?,?,?,?)",op,a.member_id,now.toISOString(),a.member_id,JSON.stringify({requestHash,response:{from:x.from_role,to,version:a.role_version+1}})),changed(db));
 if(env.APP_NATIVE_NOTIFICATION_ENABLED==='true'&&a.is_admin===1&&admin===0)st.push(...revokeAdminNotices(db,{actor:a.member_id,memberId:a.member_id,at:now.toISOString(),roleOperationId:op,requestHash}));
 try{await batch(db,st);}catch{return {text:noChange,changed:false};}
 return {text:'権限を'+names[to]+'に変更しました。LINEから画面を開き直してください。',changed:true};
}
