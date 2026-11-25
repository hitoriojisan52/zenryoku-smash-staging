/**
 * Phase39 isolated Worker-compatible setup API. NOT imported by the live Worker.
 * Run only against an explicitly provisioned, empty, app-native D1 database
 * after both phase38/39 candidate schemas have been reviewed and applied.
 * No Sheets access, no existing 47-route cutover, no default admin or opening.
 */
const json = (status, data) => new Response(JSON.stringify(data), {
  status, headers: {'content-type':'application/json; charset=utf-8',
                    'cache-control':'no-store','x-content-type-options':'nosniff'}
});
const encoder = new TextEncoder();
const invalid = message => Object.assign(new Error(message), {status:400});
const conflict = () => Object.assign(new Error('conflict'), {status:409});
const authError = () => Object.assign(new Error('unauthorized'), {status:401});
const forbidden = () => Object.assign(new Error('forbidden'), {status:403});
const shaBytes = async value => new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
const sameDigest = (left, right) => left.length === right.length &&
  left.reduce((acc, byte, i) => acc | (byte ^ right[i]), 0) === 0;
const hex = bytes => [...bytes].map(n => n.toString(16).padStart(2,'0')).join('');
const safeLineSubject = sub => typeof sub === 'string' && /^U[a-fA-F0-9]{32}$/.test(sub);

async function lineVerified(token, channel, fetchImpl) {
  const body = new URLSearchParams({id_token:token,client_id:channel});
  const reply = await fetchImpl('https://api.line.me/oauth2/v2.1/verify', {
    method:'POST', headers:{'content-type':'application/x-www-form-urlencoded'},
    body, redirect:'manual'
  });
  if (!reply.ok) throw authError();
  return reply.json();
}
async function identity(request, env, verify) {
  const authorization = request.headers.get('authorization') || '';
  const match = /^Bearer ([A-Za-z0-9._-]{20,12000})$/.exec(authorization);
  if (!match || !env.LINE_LOGIN_CHANNEL_ID) throw authError();
  let claims;
  try { claims = await verify(match[1],env.LINE_LOGIN_CHANNEL_ID); }
  catch { throw authError(); }
  if (!claims || claims.aud !== env.LINE_LOGIN_CHANNEL_ID ||
      claims.iss !== 'https://access.line.me' ||
      !safeLineSubject(claims.sub) ||
      !Number.isInteger(claims.exp) || claims.exp <= Math.floor(Date.now()/1000))
    throw authError();
  return claims.sub;
}
async function allowBootstrap(request, env, sub) {
  // Both keys are Worker-only secrets. No client role, userId, or URL can override them.
  if (typeof env.PHASE39_BOOTSTRAP_KEY !== 'string' ||
      env.PHASE39_BOOTSTRAP_KEY.length < 32 ||
      !/^[0-9a-f]{64}$/.test(env.PHASE39_BOOTSTRAP_SUB_SHA256 || ''))
    throw forbidden();
  const supplied = request.headers.get('x-setup-authorization') || '';
  if (supplied.length < 32 || supplied.length > 256) throw forbidden();
  if (!sameDigest(await shaBytes(supplied),await shaBytes(env.PHASE39_BOOTSTRAP_KEY)) ||
      hex(await shaBytes(sub)) !== env.PHASE39_BOOTSTRAP_SUB_SHA256)
    throw forbidden();
}
async function auditHash(env, value) {
  if (typeof env.PHASE39_AUDIT_HMAC_KEY !== 'string' ||
      env.PHASE39_AUDIT_HMAC_KEY.length < 32) throw forbidden();
  const key=await crypto.subtle.importKey('raw',encoder.encode(env.PHASE39_AUDIT_HMAC_KEY),
    {name:'HMAC',hash:'SHA-256'},false,['sign']);
  return hex(new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode(JSON.stringify(value)))));
}
function requireShape(body, keys) {
  if (!body || Array.isArray(body) || typeof body !== 'object' ||
      Object.keys(body).some(k => !keys.includes(k)) ||
      keys.some(k => !Object.prototype.hasOwnProperty.call(body,k)))
    throw invalid('invalid request fields');
}
function requiredOperationId(value) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{12,80}$/.test(value))
    throw invalid('invalid operationId');
  return value;
}
function validCivilDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const time=Date.parse(date+'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0,10) === date;
}
async function auditReplay(db, operationId, operation, hash) {
  const old=await db.prepare('SELECT operation, result_json FROM operation_audit WHERE operation_id=?')
    .bind(operationId).first();
  if (!old) return null;
  let data;
  try { data=JSON.parse(old.result_json); } catch { throw conflict(); }
  if (old.operation !== operation || data.requestHash !== hash || !data.response)
    throw conflict();
  return data.response;
}
function auditRow(operation, memberId, operationId, target, result, at) {
  return [operationId,operation,memberId,at,target,
    JSON.stringify(result)];
}
function createPrepared(db, sql, values) { return db.prepare(sql).bind(...values); }
function ledgerAmount(value) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)
    throw invalid('amountYen must be an explicit nonnegative integer');
  return value;
}
const initialAdminSql =
  'INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES(?,?,?,1,1,?)';
const setupAdminSql =
  "INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready',?,1,?,?)";
const initialOpeningSql =
  "INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES(?,?,'初期残高',0,0,?,'opening','confirmed',1,?)";
const setupReadySql =
  "UPDATE app_setup_state SET state='ready',opening_row_id=?,generation=generation+1,operation_id=?,updated_at=? WHERE singleton_key='app' AND state='admin_ready' AND generation=? AND EXISTS (SELECT 1 FROM members WHERE member_id=? AND active=1 AND is_admin=1)";
const insertAuditSql =
  'INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)';

async function setupAdmin(db, env, request, body, sub) {
  requireShape(body,['operationId','expectedGeneration','displayName','nameKana']);
  const operationId=requiredOperationId(body.operationId);
  if (body.expectedGeneration !== 0) throw conflict();
  const displayName=body.displayName, nameKana=body.nameKana;
  if (typeof displayName !== 'string' || !displayName.trim() ||
      displayName.length > 80 || typeof nameKana !== 'string' || nameKana.length > 80)
    throw invalid('invalid display name');
  await allowBootstrap(request,env,sub);
  const hash=await auditHash(env,['setup.admin',sub,0,displayName,nameKana]);
  const prior=await auditReplay(db,operationId,'setup.admin',hash);
  if (prior) return json(200,{...prior,replayed:true});
  const normalizedKana=nameKana.normalize('NFKC').replace(/[\s\u3000]+/g,'');
  if(!/^[ァ-ヶー・]{1,80}$/.test(normalizedKana))throw invalid('invalid name kana');
  const [setup,count]=await Promise.all([
    db.prepare("SELECT state FROM app_setup_state WHERE singleton_key='app'").first(),
    db.prepare('SELECT COUNT(*) AS c FROM members').first()
  ]);
  if (setup || Number(count?.c)!==0) throw conflict();
  const memberId='M-'+crypto.randomUUID();
  const at=new Date().toISOString();
  const response={state:'admin_ready',generation:1,memberId,operationId};
  const audit={requestHash:hash,response};
  await db.batch([
    createPrepared(db,initialAdminSql,[memberId,displayName,sub,normalizedKana]),
    createPrepared(db,setupAdminSql,[memberId,operationId,at]),
    createPrepared(db,insertAuditSql,
      auditRow('setup.admin',memberId,operationId,'app',audit,at))
  ]);
  return json(201,response);
}
async function setupOpening(db, env, body, sub) {
  requireShape(body,['operationId','expectedGeneration','openingDate','amountYen']);
  const operationId=requiredOperationId(body.operationId);
  if (!Number.isSafeInteger(body.expectedGeneration) || body.expectedGeneration < 1)
    throw invalid('invalid expectedGeneration');
  if (!validCivilDate(body.openingDate)) throw invalid('invalid openingDate');
  const amountYen=ledgerAmount(body.amountYen);
  const member=await db.prepare(
    'SELECT member_id FROM members WHERE line_user_id=? AND active=1 AND is_admin=1')
    .bind(sub).first();
  if (!member) throw forbidden();
  const hash=await auditHash(env,['setup.opening',sub,body.expectedGeneration,body.openingDate,amountYen]);
  const prior=await auditReplay(db,operationId,'setup.opening',hash);
  if (prior) return json(200,{...prior,replayed:true});
  const state=await db.prepare("SELECT state,generation FROM app_setup_state WHERE singleton_key='app'").first();
  if (!state || state.state !== 'admin_ready' ||
      Number(state.generation)!==body.expectedGeneration) throw conflict();
  const rowId='OPENING-'+crypto.randomUUID();
  const at=new Date().toISOString();
  const response={state:'ready',generation:body.expectedGeneration+1,
    openingRowId:rowId,openingDate:body.openingDate,amountYen,operationId};
  await db.batch([
    createPrepared(db,initialOpeningSql,[rowId,body.openingDate,amountYen,member.member_id]),
    createPrepared(db,setupReadySql,
      [rowId,operationId,at,body.expectedGeneration,member.member_id]),
    createPrepared(db,insertAuditSql,
      auditRow('setup.opening',member.member_id,operationId,rowId,{requestHash:hash,response},at))
  ]);
  return json(201,response);
}

/** Inject db and verified LINE provider in offline tests; do not mount on live routes. */
export async function handlePhase39Setup(request, env, options={}) {
  if (request.method !== 'POST' ||
      !['/d1-pilot/setup/admin','/d1-pilot/setup/opening'].includes(new URL(request.url).pathname))
    return json(404,{error:'not_found'});
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') || ''))
    return json(415,{error:'json_required'});
  const db=options.db;
  if (!db || typeof db.batch !== 'function') return json(503,{error:'setup_unavailable'});
  try {
    const sub=await identity(request,env,
      options.verifyIdToken || ((token,channel) => lineVerified(token,channel,fetch)));
    const raw=await request.text();
    if (raw.length > 4096) throw invalid('request too large');
    let body;
    try { body=JSON.parse(raw); } catch { throw invalid('invalid JSON'); }
    if (new URL(request.url).pathname.endsWith('/admin'))
      return await setupAdmin(db,env,request,body,sub);
    return await setupOpening(db,env,body,sub);
  } catch(error) {
    if (error?.status) return json(error.status,{error:
      error.status===400?'invalid_input':error.status===401?'unauthorized':
      error.status===403?'forbidden':'conflict'});
    // A concurrent identical operation may commit between the pre-read and batch.
    // D1 returns an error; the client must explicitly re-fetch via operationId.
    // No raw SQL errors, LINE tokens, IDs, names, or Secrets in responses/logs.
    return json(409,{error:'write_conflict_or_unavailable',resultUnknown:true});
  }
}

// Server-only reuse: caller must derive subject from an authenticated session,
// enforce same-origin/CSRF and bind live-session guard to the native transaction.
export {allowBootstrap,setupAdmin,setupOpening};
