/**
 * Phase41 read-only operation result inquiry candidate. NOT routed, bundled,
 * bound, deployed or used by the existing GAS_ONLY staging Worker.
 * Intended only for an explicitly isolated, disposable, synthetic D1 pilot.
 *
 * A missing audit row is not proof that a timed-out write failed: it may still
 * commit later. The client must keep the SAME operationId and reconcile.
 */
const json = (status, data) => new Response(JSON.stringify(data), {
  status, headers: {'content-type':'application/json; charset=utf-8',
    'cache-control':'no-store','x-content-type-options':'nosniff'}
});
const encoder = new TextEncoder();
const sha = async value => new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(value)));
const hex = bytes => [...bytes].map(n => n.toString(16).padStart(2,'0')).join('');
const equal = (a,b) => a.length === b.length && a.reduce((x,n,i) => x | (n ^ b[i]),0) === 0;
const error = (status) => Object.assign(new Error('restricted'),{status});
const validSub = s => typeof s === 'string' && /^U[a-fA-F0-9]{32}$/.test(s);
const validOperationId = s => typeof s === 'string' && /^[a-zA-Z0-9_-]{12,80}$/.test(s);
// Audit results are untrusted until their operation-specific shape and domain
// values match the one-time setup contract. Never turn corrupt audit into 200.
const validCivilDate = d => {
  if (typeof d !== 'string' || !/^\\d{4}-\\d{2}-\\d{2}$/.test(d)) return false;
  const t=Date.parse(d+'T00:00:00Z');
  return Number.isFinite(t) && new Date(t).toISOString().slice(0,10) === d;
};
const validOpeningRow = s => typeof s === 'string' &&
  /^OPENING-[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(s);

async function verifiedSubject(request,env,verify) {
  const auth = request.headers.get('authorization') || '';
  const match = /^Bearer ([A-Za-z0-9._-]{20,12000})$/.exec(auth);
  if (!match || !env.LINE_LOGIN_CHANNEL_ID) throw error(401);
  let claims;
  try { claims = await verify(match[1],env.LINE_LOGIN_CHANNEL_ID); }
  catch { throw error(401); }
  if (!claims || claims.aud !== env.LINE_LOGIN_CHANNEL_ID ||
      claims.iss !== 'https://access.line.me' || !validSub(claims.sub) ||
      !Number.isInteger(claims.exp) || claims.exp <= Math.floor(Date.now()/1000))
    throw error(401);
  return claims.sub;
}
async function liveLineVerify(token,channel) {
  const response = await fetch('https://api.line.me/oauth2/v2.1/verify',{
    method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({id_token:token,client_id:channel}),redirect:'manual'
  });
  if (!response.ok) throw error(401);
  return response.json();
}
async function requireBootstrap(request,env,sub) {
  const key = env.PHASE39_BOOTSTRAP_KEY, supplied = request.headers.get('x-setup-authorization') || '';
  const expected = env.PHASE39_BOOTSTRAP_SUB_SHA256;
  if (typeof key !== 'string' || key.length < 32 || typeof expected !== 'string' ||
      !/^[0-9a-f]{64}$/.test(expected) || supplied.length < 32 || supplied.length > 256)
    throw error(403);
  if (!equal(await sha(supplied),await sha(key)) ||
      !equal(await sha(sub),new Uint8Array(expected.match(/../g).map(h=>parseInt(h,16)))))
    throw error(403);
}
function requireBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).length !== 2 ||
      !Object.prototype.hasOwnProperty.call(body,'operation') ||
      !Object.prototype.hasOwnProperty.call(body,'operationId') ||
      !['setup.admin','setup.opening'].includes(body.operation) ||
      !validOperationId(body.operationId)) throw error(400);
  return body;
}
/**
 * Injected verifier exists for fully offline tests only. Any future Worker
 * adapter MUST bind the approved real verifier and independent synthetic DB;
 * never route this candidate from existing production/staging 47 APIs.
 */
export async function handlePhase41SetupResult(request,env,options={}) {
  if (request.method !== 'POST' ||
      new URL(request.url).pathname !== '/d1-pilot/setup/result')
    return json(404,{error:'not_found'});
  // Deliberately not enabled by default, even when a D1 binding exists.
  if (env.PHASE41_ISOLATED_FIXTURE !== 'true')
    return json(503,{error:'isolated_pilot_disabled'});
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') || ''))
    return json(415,{error:'json_required'});
  const db=options.db;
  if (!db || typeof db.prepare !== 'function')
    return json(503,{error:'setup_unavailable'});
  try {
    const sub = await verifiedSubject(request,env,options.verifyIdToken || liveLineVerify);
    const raw=await request.text();
    if (raw.length > 4096) throw error(400);
    let parsed;
    try { parsed=JSON.parse(raw); } catch { throw error(400); }
    const {operation,operationId}=requireBody(parsed);
    const bootstrap=operation==='setup.admin';
    if (bootstrap) await requireBootstrap(request,env,sub);
    // Opening inquiries always need current admin authority. For initial
    // admin inquiries, the member may not exist YET while its write is in
    // flight, so permit a pending result with the original subject+key.
    let member;
    if (!bootstrap) {
      member=await db.prepare(
        'SELECT member_id FROM members WHERE line_user_id=? AND active=1 AND is_admin=1'
      ).bind(sub).first();
      if (!member) throw error(403);
    }
    const audit=await db.prepare(
      'SELECT operation,actor_member_id,result_json FROM operation_audit WHERE operation_id=?'
    ).bind(operationId).first();
    if (!audit) return json(202,{status:'pending_or_not_found',operationId,
      retryWithSameOperationId:true});
    // A committed admin result requires the active member to be this very
    // subject as well as the original setup authorization.
    if (bootstrap) {
      member=await db.prepare(
        'SELECT member_id FROM members WHERE line_user_id=? AND active=1 AND is_admin=1'
      ).bind(sub).first();
      if (!member) throw error(403);
    }
    // No cross-person, cross-operation or detached/member-replaced disclosure.
    if (audit.operation!==operation || audit.actor_member_id!==member.member_id)
      return json(404,{error:'not_found'});
    let record;
    try { record=JSON.parse(audit.result_json); } catch { throw error(503); }
    const result=record?.response;
    if (!/^[0-9a-f]{64}$/.test(record?.requestHash || '') ||
        !result || result.operationId!==operationId ||
        result.state!==(operation==='setup.admin'?'admin_ready':'ready') ||
        !Number.isSafeInteger(result.generation) ||
        (operation==='setup.admin' &&
          (result.generation!==1 || result.memberId!==member.member_id)) ||
        (operation==='setup.opening' &&
          (result.generation!==2 || !validOpeningRow(result.openingRowId) ||
           !validCivilDate(result.openingDate) ||
           !Number.isSafeInteger(result.amountYen) || result.amountYen<0)))
      throw error(503);
    // Request hash, raw LINE identity, setup key and audit metadata stay private.
    return json(200,{status:'committed',operationId,response:result});
  } catch(e) {
    if (e?.status===400) return json(400,{error:'invalid_input'});
    if (e?.status===401) return json(401,{error:'unauthorized'});
    if (e?.status===403) return json(403,{error:'forbidden'});
    if (e?.status===503) return json(503,{error:'audit_unavailable'});
    return json(503,{error:'result_unavailable'});
  }
}
