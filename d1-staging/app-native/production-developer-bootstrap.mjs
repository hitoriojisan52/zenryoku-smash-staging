// GEN137 offline candidate: owner-only admission and pending reservation.
// Never mount through the normal business router. No live transport here.
import {verifyLiffIdentity} from './liff-identity.mjs';
import {appNativeHashRequest} from './schedule-add.mjs';
export const enrollmentPrefix='/d1-app/v1/developer/bootstrap/';
export const enrollmentPaths=Object.freeze(['challenge','exchange','status','reserve','enroll']);
const closed=()=>Object.assign(Error('production_not_approved'),{status:503,code:'production_not_approved'});
const denied=()=>Object.assign(Error('forbidden'),{status:403,code:'forbidden'});
const unknown=()=>Object.assign(Error('result_unknown'),{status:503,code:'result_unknown'});
const enc=new TextEncoder();
const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
const equal=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;};
const canonicalDate=s=>{if(typeof s!=='string'||!Number.isFinite(Date.parse(s))||new Date(s).toISOString()!==s)return NaN;return Date.parse(s);};
const ownerFormat=s=>typeof s==='string'&&/^U[0-9a-f]{32}$/i.test(s);
const sha=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
export function scopeEnrollment(req,env,target,clock=()=>new Date()){
 const now=clock()?.getTime(),from=canonicalDate(env?.ZS_APP_PROD_DEV_FROM),until=canonicalDate(env?.ZS_APP_PROD_DEV_UNTIL);
 let u;try{u=new URL(req.url)}catch{throw closed()}
 if(!Number.isFinite(now)||!Number.isFinite(from)||!Number.isFinite(until)||until<=from||until-from>1800000||now<from||now>=until||
    !target||u.origin!==target.origin||u.username||u.password||u.hash||env?.APP_NATIVE_BFF_ORIGIN!==target.origin||env.ZS_APP_PRODUCTION_REVISION!==target.revision||env.LINE_LOGIN_CHANNEL_ID!==target.loginChannelId||env.APP_NATIVE_LIFF_ID!==target.fullLiffId||
    !/^[a-f0-9]{40}$/.test(target.revision||'')||!/^\d{5,20}-[A-Za-z0-9]{6,40}$/.test(target.fullLiffId||'')||!target.fullLiffId.startsWith(target.loginChannelId+'-')||
    env.ZS_APP_PRODUCTION_RELEASE_ENABLED!=='false'||env.ZS_APP_PROD_DEV_ENROLLMENT_ENABLED!=='true'||env.APP_NATIVE_SETUP_ENABLED!=='false'||env.APP_NATIVE_BFF_ENABLED!=='true'||env.APP_NATIVE_BUSINESS_ENABLED!=='true'||env.APP_NATIVE_LIFF_ENABLED!=='true'||env.APP_NATIVE_DEVELOPER_ENABLED!=='true'||
    !sha(env.PHASE39_BOOTSTRAP_SUB_SHA256)||!env.APP_NATIVE_BFF_DB||env.APP_NATIVE_DB!==undefined||env.ZS_APP_NATIVE_SYNTHETIC_ONLY!==undefined||typeof env.ZS_APP_PROD_DEV_RATE?.limit!=='function')throw closed();
 if(Object.keys(env).some(k=>/^(?:ZS_APP_STAGE_SETUP_ONLY|ZS_APP_STAGE_AUTOMATED_PROVISION|ZS_APP_PRODUCTION_INITIALIZATION_ENABLED|ZS_APP_PRODUCTION_SETUP_MODE|ZS_APP_PROD_INIT_(?:FROM|UNTIL)|ZS_APP_STAGE_CRON_ENABLED|ZS_APP_PRODUCTION_(?:MESSAGING|MENU)_ENABLED|ZS_APP_STAGE_MESSAGING_ENABLED|APP_NATIVE_NOTIFICATION_.*SEND_ENABLED|APP_NATIVE_TOURNAMENT_ENTRY.*ENABLED)$/.test(k)&&env[k]!==undefined&&env[k]!=='false'))throw closed();
 if(u.pathname==='/d1-app/liff/'&&req.method==='GET'&&u.search.length<=4096)return Object.freeze({route:'page',from,until});
 const route=u.pathname.startsWith(enrollmentPrefix)?u.pathname.slice(enrollmentPrefix.length):'';
 if(!enrollmentPaths.includes(route)||req.method!=='POST'||u.search||req.headers.get('origin')!==target.origin||req.headers.get('x-zs-request')!=='1'||(req.headers.get('sec-fetch-site')&&req.headers.get('sec-fetch-site')!=='same-origin')||!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers.get('content-type')||''))throw denied();
 return Object.freeze({route,from,until});
}

// Target/expiry are checked again in the very transaction performing each
// mutation. No trust in the caller's URL, JS clock, or binding name alone.
const markerTable='zs_app_business_production_guard';
const markerValue='ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1';
function targetContract(target){
 if(target?.markerTable!==markerTable||target?.marker!==markerValue)throw closed();
}
export async function assertEnrollmentTarget(db,target){
 targetContract(target);
 const r=await db.prepare('SELECT marker FROM '+markerTable+' WHERE marker=? AND auth_only=1').bind(markerValue).first();
 const s=await db.prepare("SELECT name FROM sqlite_master WHERE name IN ('zs_app_native_integration_guard','zs_app_business_stage_guard') LIMIT 1").first();
 if(r?.marker!==markerValue||s)throw closed();
}
export function enrollmentDb(db,target,window,assertWindow){
 targetContract(target);
 if(!Number.isFinite(window?.from)||!Number.isFinite(window?.until)||typeof assertWindow!=='function')throw closed();
 const start=Math.ceil(window.from/1000),end=Math.floor(window.until/1000);
 if(end<=start)throw closed();
 const sql="SELECT CASE WHEN unixepoch('now')>=? AND unixepoch('now')<? AND EXISTS(SELECT 1 FROM "+markerTable+" WHERE marker=? AND auth_only=1) AND NOT EXISTS(SELECT 1 FROM sqlite_master WHERE name IN ('zs_app_native_integration_guard','zs_app_business_stage_guard')) THEN 1 ELSE json_extract('DEVELOPER_WINDOW_TARGET_DENIED','$.ok') END AS authorized";
 return Object.freeze({
  prepare:q=>db.prepare(q),
  async batch(statements){
   if(assertWindow()!==true||!Array.isArray(statements)||!statements.length)throw closed();
   const r=await db.batch([db.prepare(sql).bind(start,end,markerValue),...statements]);
   if(!Array.isArray(r)||r.length!==statements.length+1||r[0]?.success!==true||r[0]?.results?.[0]?.authorized!==1)throw unknown();
   return r.slice(1);
  }
 });
}

export async function rateEnrollment(env){
 let result;try{result=await env.ZS_APP_PROD_DEV_RATE.limit({key:'production-initial-developer'})}catch{throw closed()}
 if(result?.success!==true)throw Object.assign(Error('rate_limited'),{status:429,code:'rate_limited'});
}
export async function verifyEnrollmentOwner({tokens,channelId,ownerHash,fetchImpl,clock}){
 if(!sha(ownerHash)||!tokens||Object.keys(tokens).length!==2||!Object.hasOwn(tokens,'idToken')||!Object.hasOwn(tokens,'accessToken'))throw denied();
 const proof=await verifyLiffIdentity({idToken:tokens.idToken,accessToken:tokens.accessToken,channelId,fetchImpl,clock});
 if(!ownerFormat(proof.subject)||!equal(await hash(proof.subject),ownerHash))throw denied();
 return proof;
}
export async function assertEnrollmentOwner(subject,ownerHash){
 if(!ownerFormat(subject)||!sha(ownerHash)||!equal(await hash(subject),ownerHash))throw denied();
}
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const reserveOp='DEV-INITIAL-RESERVE-V1';
const ownerSql="SELECT m.member_id FROM members m JOIN app_setup_state z ON z.bootstrap_admin_member_id=m.member_id WHERE z.singleton_key='app' AND z.state='ready' AND z.generation=2 AND m.line_user_id=? AND m.active=1 AND m.is_admin=1 AND (SELECT COUNT(*) FROM members WHERE active=1 AND is_admin=1)=1 AND NOT EXISTS(SELECT 1 FROM withdrawal_history w WHERE w.member_id=m.member_id)";
const freshSql="SELECT 1 AS ok FROM app_liff_sessions s JOIN app_liff_challenges h ON h.challenge_hash=s.challenge_hash AND h.browser_hash=s.browser_hash JOIN app_auth_browsers b ON b.browser_hash=s.browser_hash WHERE s.member_binding=? AND s.session_hash=? AND s.browser_hash=? AND s.revoked_at IS NULL AND b.revoked_at IS NULL AND s.expires_at>? AND b.expires_at>? AND h.completed_at BETWEEN ? AND ?";
export async function enrollmentState({db,subject,ownerHash,session=null,now}){
 await assertEnrollmentOwner(subject,ownerHash);
 if(!Number.isSafeInteger(now)||now<=300)throw denied();
 const m=await q(db,ownerSql,subject).first();
 if(!m||typeof m.member_id!=='string'||!/^M-[a-f0-9-]{36}$/i.test(m.member_id))throw denied();
 if(session){
  if(session.source!=='liff'||session.sub!==subject||session.memberBinding!==m.member_id||!sha(session.sh)||!sha(session.bh))throw denied();
  if(!(await q(db,freshSql,m.member_id,session.sh,session.bh,now,now,now-300,now).first())?.ok)throw denied();
 }
 const d=await q(db,"SELECT COUNT(*) AS n,COALESCE(SUM(CASE WHEN member_id=? AND phrase_hash IS NULL AND elevated=0 AND role_version=0 THEN 1 ELSE 0 END),0) AS pending,COALESCE(SUM(CASE WHEN member_id=? AND phrase_hash IS NOT NULL AND length(phrase_hash)=64 AND elevated=1 AND role_version=1 THEN 1 ELSE 0 END),0) AS enrolled FROM app_developer_accounts",m.member_id,m.member_id).first();
 const a=await q(db,"SELECT COUNT(*) AS n FROM operation_audit WHERE operation_id=? AND operation='developer.enroll' AND actor_member_id=? AND target_id=? AND json_extract(result_json,'$.response.reserved')=1 AND json_extract(result_json,'$.response.enrolled')=0 AND json_extract(result_json,'$.response.version')=0",reserveOp,m.member_id,m.member_id).first();
 if(d?.n===0&&a?.n===0)return 'ready';
 if(d?.n===1&&d.pending===1&&a?.n===1)return 'pending';
 if(d?.n===1&&d.enrolled===1&&a?.n===1){
  const e=await q(db,"SELECT COUNT(*) AS n FROM operation_audit WHERE operation='developer.enroll' AND actor_member_id=? AND target_id=? AND json_extract(result_json,'$.response.enrolled')=1 AND json_extract(result_json,'$.response.version')=1",m.member_id,m.member_id).first();
  if(e?.n===1)return 'enrolled';
 }
 throw unknown();
}
// Literal SQL below is byte-for-byte checked against the existing approved
// initialDeveloperPlan. The additional atomic audit uses the existing
// immutable developer.enroll audit type, with reserved:true/enrolled:false.
export const reservationSql="INSERT INTO app_developer_accounts(member_id,phrase_hash,elevated,role_version) SELECT m.member_id,NULL,0,0 FROM members m JOIN app_setup_state z ON z.bootstrap_admin_member_id=m.member_id WHERE z.singleton_key='app' AND z.state='ready' AND z.generation=2 AND m.member_id=? AND m.line_user_id=? AND m.active=1 AND m.is_admin=1 AND (SELECT COUNT(*) FROM members WHERE active=1 AND is_admin=1)=1 AND NOT EXISTS(SELECT 1 FROM app_developer_accounts) AND NOT EXISTS(SELECT 1 FROM withdrawal_history w WHERE w.member_id=m.member_id) AND EXISTS(SELECT 1 FROM app_liff_sessions s JOIN app_liff_challenges h ON h.challenge_hash=s.challenge_hash AND h.browser_hash=s.browser_hash JOIN app_auth_browsers b ON b.browser_hash=s.browser_hash WHERE s.member_binding=m.member_id AND s.session_hash=? AND s.browser_hash=? AND s.revoked_at IS NULL AND b.revoked_at IS NULL AND s.expires_at>? AND b.expires_at>? AND h.completed_at BETWEEN ? AND ?)";
export async function reserveEnrollment({db,session,ownerHash,now,at,key,assertWindow}){
 if(typeof assertWindow!=='function'||assertWindow()!==true)throw closed();
 const state=await enrollmentState({db,subject:session?.sub,ownerHash,session,now});
 if(state!=='ready')throw Object.assign(Error('conflict'),{status:409,code:'conflict'});
 if(typeof at!=='string'||Date.parse(at)!==now*1000)throw denied();
 const id=session.memberBinding,requestHash=await appNativeHashRequest(key,['developer.enroll','initial-reserve',id]);
 if(assertWindow()!==true)throw closed();
 const guard="SELECT CASE WHEN changes()=1 THEN 1 ELSE json_extract('DEVELOPER_RESERVATION_DENIED','$.ok') END AS authorized";
 const absent="SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?) THEN 1 ELSE json_extract('DEVELOPER_RESERVATION_DUPLICATE','$.ok') END AS authorized";
 let r;try{r=await db.batch([
  q(db,absent,reserveOp),
  q(db,reservationSql,id,session.sub,session.sh,session.bh,now,now,now-300,now),
  q(db,guard),
  q(db,"INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'developer.enroll',?,?,?,?)",reserveOp,id,at,id,JSON.stringify({requestHash,response:{reserved:true,enrolled:false,version:0}})),
  q(db,guard)
 ])}catch{throw unknown()}
 if(!Array.isArray(r)||r.length!==5||r.some(x=>x?.success!==true)||![0,2,4].every(i=>r[i]?.results?.[0]?.authorized===1)||![1,3].every(i=>r[i]?.meta?.changes===1))throw unknown();
 if(await enrollmentState({db,subject:session.sub,ownerHash,session,now})!=='pending')throw unknown();
 return {state:'pending'};
}
