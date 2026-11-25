/** Candidate. Only signed one-to-one LINE webhook calls may switch roles. */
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
async function account(db,sub){
 if(!subOk(sub))return null;
 const a=await q(db,"SELECT d.member_id,d.elevated,d.role_version,d.phrase_hash,m.is_admin,"+roleSql+" AS role FROM app_developer_accounts d JOIN members m ON m.member_id=d.member_id WHERE m.line_user_id=? AND m.active=1",sub).first();
 if(!a)return null;
 if(!Object.hasOwn(names,a.role)||!Number.isSafeInteger(a.role_version)||a.role_version<0||![0,1].includes(a.elevated)||a.elevated===1&&a.is_admin!==1||(a.phrase_hash===null?(a.elevated!==0||a.role_version!==0):!/^[a-f0-9]{64}$/.test(a.phrase_hash)))fail();
 return a;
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
const lastAdmin="EXISTS(SELECT 1 FROM members WHERE active=1 AND is_admin=1 AND member_id<>?)";
const hasRealDuty="EXISTS(SELECT 1 FROM team_memberships tm JOIN duty_teams t ON t.team_id=tm.team_id WHERE tm.member_id=? AND tm.active=1 AND t.active=1 AND tm.team_id<>'T-ROLE-DUTY')";
const noChange='権限切替の結果を確認できませんでした。再送せず、LINEから画面を開き直して現在の権限を確認してください。';
export async function handleDeveloperCommand(env,e,now){
 if(!developerEnabled(env))return null;
 if(e?.type!=='message'||e.mode!=='active'||e.source?.type!=='user'||!subOk(e.source.userId)||e.message?.type!=='text'||e.deliveryContext?.isRedelivery!==false||!Number.isSafeInteger(e.timestamp)||Math.abs(now.getTime()-e.timestamp)>120000||!(/^[0-9A-HJKMNP-TV-Z]{26}$/.test(e.webhookEventId||'')))return null;
 const text=e.message.text,confirm=/^権限切替確認 ([a-f0-9-]{36})$/.exec(text||''),start=/^([A-Za-z0-9_-]{24,128}) (一般|当番担当|管理者|開発者)$/.exec(text||'');
 if(!confirm&&!start)return null;
 const db=env.APP_NATIVE_BFF_DB,key=env.APP_NATIVE_AUDIT_HMAC_KEY,sub=e.source.userId,at=Math.floor(now.getTime()/1000);
 const a=await account(db,sub);if(!a||a.phrase_hash===null)return null;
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
 try{await batch(db,st);}catch{return {text:noChange,changed:false};}
 return {text:'権限を'+names[to]+'に変更しました。LINEから画面を開き直してください。',changed:true};
}
