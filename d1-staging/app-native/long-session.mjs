/** Candidate long application-session window. No LINE token storage, no
 * provider expiry override, no deployment activation. All issuance requires
 * the existing verified provider proof and a still valid claimed challenge. */
export const IDLE=7*86400,MAX=30*86400;
const TE=new TextEncoder();
const reject=(status=401,code='unauthorized')=>{throw Object.assign(Error(code),{status,code});};
const bind=(c,q,...v)=>c.db.prepare(q).bind(...v);
const changeOne=r=>r?.success===true&&r.meta?.changes===1;
const guardOk=r=>r?.success===true&&r.results?.[0]?.authorized===1;
const guardSql=condition=>"SELECT CASE WHEN "+condition+" THEN 1 ELSE json_extract('APP_SESSION_WINDOW_CHANGED','$.ok') END AS authorized";
const tableOf=source=>source==='liff'?'app_liff_sessions':source==='oidc'?'app_auth_sessions':reject(503,'unavailable');
const hex=Array.from({length:256},(_,i)=>i.toString(16).padStart(2,'0'));
async function fingerprint(c,sub,accessKey){
 const memo=c.requestCrypto;
 if(memo?.windowFingerprint?.sub===sub&&memo.windowFingerprint.auditKey===c.auditKey)return memo.windowFingerprint.value;
 const key=accessKey??await crypto.subtle.importKey('raw',TE.encode(c.auditKey),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const value=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,TE.encode('zs-app-session-window-v1:'+sub))),v=>hex[v]).join('');
 if(memo)memo.windowFingerprint={sub,auditKey:c.auditKey,value};
 return value;
}
export async function planLongIssue(c,{bh,sh,sub,source,at,previousWindow,accessKey}){
 // LIFF may supply the row joined with the still-valid browser. The CAS
 // below is identical, including the absent-row guard and all prior values.
 const f=await fingerprint(c,sub,accessKey);
 const old=previousWindow===undefined?await bind(c,'SELECT session_hash,source,subject_fingerprint,started_at,last_used_at FROM app_session_windows WHERE browser_hash=?',bh).first():previousWindow;
 if(old&&(!/^[a-f0-9]{64}$/.test(old.session_hash)||!['oidc','liff'].includes(old.source)||!/^[a-f0-9]{64}$/.test(old.subject_fingerprint)||!Number.isSafeInteger(old.started_at)||!Number.isSafeInteger(old.last_used_at)||old.started_at<=0||old.last_used_at<old.started_at||old.last_used_at>=old.started_at+MAX||old.last_used_at>at))reject(503,'unavailable');
 // A new verified identity or a verified login after expiry starts a new
 // window. Re-exchanging the same identity before expiry never resets MAX.
 const same=old&&old.subject_fingerprint===f&&at<old.started_at+MAX&&at<old.last_used_at+IDLE;
 const started=same?old.started_at:at,expiry=started+MAX;
 // The browser-binding cookie has a seven-day non-authorizing grace after
 // the absolute deadline, so a still-valid LINE token may be re-verified
 // on the same browser. Session cookie and server window never gain grace.
 const browserExpiry=expiry+IDLE;
 const check=old?bind(c,guardSql("EXISTS(SELECT 1 FROM app_session_windows WHERE browser_hash=? AND session_hash=? AND source=? AND subject_fingerprint=? AND started_at=? AND last_used_at=?)"),bh,old.session_hash,old.source,old.subject_fingerprint,old.started_at,old.last_used_at):
  bind(c,guardSql("NOT EXISTS(SELECT 1 FROM app_session_windows WHERE browser_hash=?)"),bh);
 return {expiry,browserExpiry,check,
  finish:[
   bind(c,'UPDATE app_auth_browsers SET expires_at=? WHERE browser_hash=? AND expires_at>? AND revoked_at IS NULL',browserExpiry,bh,at),
   bind(c,'INSERT INTO app_session_windows(browser_hash,session_hash,source,subject_fingerprint,started_at,last_used_at) VALUES(?,?,?,?,?,?) ON CONFLICT(browser_hash) DO UPDATE SET session_hash=excluded.session_hash,source=excluded.source,subject_fingerprint=excluded.subject_fingerprint,started_at=excluded.started_at,last_used_at=excluded.last_used_at',bh,sh,source,f,started,at),
   // Retire all former cookies/proofs on this browser. Same access hash is
   // updated in place by the current LIFF exchange before these statements.
   bind(c,'UPDATE app_auth_sessions SET revoked_at=? WHERE browser_hash=? AND session_hash<>? AND revoked_at IS NULL',at,bh,sh),
   bind(c,'UPDATE app_liff_sessions SET revoked_at=? WHERE browser_hash=? AND session_hash<>? AND revoked_at IS NULL',at,bh,sh)
  ]};
}
// The existing LIFF proof gate and the OIDC claim gate both execute inside
// the same batch as window issuance and cookie rotation.
export async function commitLongIssue(c,plan,core){
 let out;try{out=await c.db.batch([plan.check,...core,...plan.finish]);}catch{reject();}
 if(!Array.isArray(out)||out.length!==1+core.length+plan.finish.length||!guardOk(out[0])||!guardOk(out[1])||!out.slice(2,1+core.length).every(changeOne)||!out.slice(1+core.length,3+core.length).every(changeOne)||!out.slice(3+core.length).every(x=>x?.success===true))reject();
}
const liveWindow="w.browser_hash=? AND w.session_hash=? AND w.source=? AND w.started_at<=? AND w.last_used_at<=? AND w.started_at+2592000>? AND w.last_used_at+604800>?";
export function longSessionFence(c,s,now){
 return bind(c,guardSql("EXISTS(SELECT 1 FROM app_session_windows w WHERE "+liveWindow+")"),s.bh,s.sh,s.source,now,now,now,now);
}
// Exact idle refresh, authenticated only, in one conditional SQL update.
// A concurrent rotation, revocation or member binding change cannot extend
// an obsolete session. No provider token or cookie value is persisted.
export async function touchLongSession(c,s,now,allowApprovedStatus,roleProbe){
 const table=tableOf(s.source);
 const f=await fingerprint(c,s.sub);
 const condition=liveWindow.replaceAll('w.','');
 const sql='UPDATE app_session_windows SET last_used_at=? WHERE '+condition+
  ' AND subject_fingerprint=? AND started_at+2592000=? AND EXISTS(SELECT 1 FROM '+table+' s JOIN app_auth_browsers b ON b.browser_hash=s.browser_hash WHERE s.session_hash=? AND s.browser_hash=? AND s.revoked_at IS NULL AND b.expires_at>? AND b.revoked_at IS NULL AND s.member_binding=? AND s.member_binding<>\'!legacy\') AND (COALESCE((SELECT member_id FROM members WHERE line_user_id=?),\'\')=? OR (?=1 AND ?=\'\'))';
 const update=bind(c,sql,now,s.bh,s.sh,s.source,now,now,now,now,f,s.expiresAt,s.sh,s.bh,now,s.memberBinding,s.sub,s.memberBinding,allowApprovedStatus?1:0,s.memberBinding);
 if(roleProbe!==undefined){
  // This is the existing independent role SELECT, sequenced after the
  // same conditional touch within a single D1 transaction.
  const out=await c.db.batch([update,roleProbe]);if(!Array.isArray(out)||out.length!==2||!changeOne(out[0])||out[1]?.success!==true||!Array.isArray(out[1].results)||out[1].results.length>1)reject();
  return {expiry:Math.min(s.expiresAt,now+IDLE),roleRow:out[1].results[0]??null,fingerprint:f};
 }
 const r=await update.run();if(!changeOne(r))reject();
 return Math.min(s.expiresAt,now+IDLE);
}

// Read back an already-refreshed window at the same exact clock second.
// This is a fresh proof of every current authorization fact, not a cached
// authorization result. A miss falls back to the full session+touch path.
export async function readTouchedLongSession(c,s,now,allowApprovedStatus,ciphertext,csrfHash,absoluteExpiry){
 const table=tableOf(s.source),f=await fingerprint(c,s.sub);
 const sql="SELECT 1 AS authorized WHERE EXISTS(SELECT 1 FROM app_session_windows w JOIN "+table+" s ON s.session_hash=w.session_hash AND s.browser_hash=w.browser_hash JOIN app_auth_browsers b ON b.browser_hash=w.browser_hash WHERE "+liveWindow+" AND w.last_used_at=? AND w.subject_fingerprint=? AND w.started_at+2592000=? AND s.subject_ciphertext=? AND s.csrf_hash=? AND s.revoked_at IS NULL AND b.expires_at>? AND b.revoked_at IS NULL AND s.member_binding=? AND s.member_binding<>'!legacy' AND (COALESCE((SELECT member_id FROM members WHERE line_user_id=?),'')=? OR (?=1 AND ?='')))";
 const row=await bind(c,sql,s.bh,s.sh,s.source,now,now,now,now,now,f,absoluteExpiry,ciphertext,csrfHash,now,s.memberBinding,s.sub,s.memberBinding,allowApprovedStatus?1:0,s.memberBinding).first();
 return row?.authorized===1;
}

// Entry fast path: the declared request proof is generated only from immutable
// cookies in the current BFF. Exact current member role and binding are tested
// in the same primary transaction as the mutation, and again at response.
export const entrySessionFingerprint=(c,sub)=>fingerprint(c,sub);
export function prepareEntrySessionTouch(c,s,proof,role,now){
 const snapshot=s.entryPostProof,table=tableOf(s.source),cond=liveWindow.replaceAll('w.','');
 const sql='UPDATE app_session_windows SET last_used_at=? WHERE '+cond+
  " AND subject_fingerprint=? AND started_at+2592000=? AND EXISTS(SELECT 1 FROM "+table+" a JOIN app_auth_browsers b ON b.browser_hash=a.browser_hash WHERE a.session_hash=? AND a.browser_hash=? AND a.revoked_at IS NULL AND b.expires_at>? AND b.revoked_at IS NULL AND a.subject_ciphertext=? AND a.csrf_hash=? AND a.member_binding=? AND a.member_binding<>'!legacy') AND EXISTS(SELECT 1 FROM members WHERE line_user_id=? AND member_id=? AND active=1 AND is_admin=?)";
 return bind(c,sql,now,s.bh,s.sh,s.source,now,now,now,now,snapshot.fingerprint,snapshot.absoluteExpiry,s.sh,s.bh,now,snapshot.ciphertext,proof.csrfHash,s.memberBinding,s.sub,s.memberBinding,role);
}
export async function verifyEntrySessionPost(c,s,requestProof,role,now){
 if(!c.longSessionEnabled||!c.membersEnabled||!requestProof||!s.entryPostProof||![0,1].includes(role))return false;
 const proof=s.entryPostProof,table=tableOf(s.source);
 if(proof.checkedAt===now){
  const sql="SELECT 1 authorized WHERE EXISTS(SELECT 1 FROM app_session_windows w JOIN "+table+" a ON a.session_hash=w.session_hash AND a.browser_hash=w.browser_hash JOIN app_auth_browsers b ON b.browser_hash=w.browser_hash JOIN members m ON m.member_id=a.member_binding WHERE "+liveWindow+" AND w.last_used_at=? AND w.subject_fingerprint=? AND w.started_at+2592000=? AND a.subject_ciphertext=? AND a.csrf_hash=? AND a.revoked_at IS NULL AND b.expires_at>? AND b.revoked_at IS NULL AND a.member_binding=? AND a.member_binding<>'!legacy' AND m.line_user_id=? AND m.active=1 AND m.is_admin=?)";
  const row=await bind(c,sql,s.bh,s.sh,s.source,now,now,now,now,now,proof.fingerprint,proof.absoluteExpiry,proof.ciphertext,requestProof.csrfHash,now,s.memberBinding,s.sub,role).first();
  if(row?.authorized===1)return true;
 }
 const row=await prepareEntrySessionTouch(c,s,requestProof,role,now).run();
 if(row?.success!==true||![0,1].includes(row.meta?.changes))reject(503,'result_unknown');
 return row.meta.changes===1;
}
