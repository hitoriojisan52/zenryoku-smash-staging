/**
 * Phase44: OFFLINE-ONLY, non-deployable candidate for a future LINE Login
 * authorization-code + PKCE + OIDC nonce + server session flow.
 *
 * No Worker fetch handler, HTTP routes, D1 binding, GAS, LIFF or production import.
 * This is a *security-state-machine prototype*, not a working login service:
 * exchangeCode and verifyIdToken are trusted injected fictional test adapters.
 * In production a dedicated BFF must exchange the code with LINE over TLS,
 * verify ID tokens through LINE's official verifier (signature + claims),
 * store the state transitions atomically in durable storage, and issue host-only
 * HttpOnly/Secure cookies. This in-memory Map MUST NOT be deployed.
 *
 * A Phase42 signed challenge is NOT an OIDC nonce and cannot be used here.
 */
const te = new TextEncoder();
const epoch = () => Math.floor(Date.now() / 1000);
const AUTH_URL = 'https://access.line.me/oauth2/v2.1/authorize';
const ISSUER = 'https://access.line.me';
const AUTH_TTL = 300; // short, one-time authorization attempt
const SESSION_TTL = 900; // no implicit renewal
const BROWSER_TTL = 1800;
const upperBound = 12000;
const subjectOK = x => typeof x === 'string' && /^U[0-9a-f]{32}$/i.test(x);
const tokenOK = x => typeof x === 'string' && /^[A-Za-z0-9_-]{43}$/.test(x);
const codeOK = x => typeof x === 'string' && x.length >= 16 &&
  x.length <= 1024 && /^[A-Za-z0-9._~-]+$/.test(x);
const issue = status => Object.assign(new Error('authentication_not_available'), {status});
const bytesToUrl = x => {
  // 32 bytes -> 43 base64url characters, including in Workers without Buffer.
  let binary = '';
  for (const b of x) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/,'');
};
const randomSecret = () => bytesToUrl(crypto.getRandomValues(new Uint8Array(32)));
const hash = async x => new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(x)));
const hex = b => [...b].map(x=>x.toString(16).padStart(2,'0')).join('');
const digest = async x => hex(await hash(x));
const secureEqual = (a,b) => {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let n = 0;
  for (let i=0;i<a.length;i++) n |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return n === 0;
};
const validTime = n => Number.isSafeInteger(n) && n > 0;
const strictUrl = value => {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password ||
      url.hash || url.search || url.port || !url.hostname) throw issue(503);
  return url;
};
function ensureConfig(config) {
  if (!config || config.offlineOnly !== true ||
      !/^\d{9,15}$/.test(config.clientId || '') ||
      typeof config.redirectUri !== 'string' ||
      typeof config.origin !== 'string' ||
      typeof config.exchangeCode !== 'function' ||
      typeof config.verifyIdToken !== 'function' ||
      typeof config.lookupMember !== 'function') throw issue(503);
  const redirect = strictUrl(config.redirectUri), origin = strictUrl(config.origin);
  if (redirect.origin !== origin.origin || origin.pathname !== '/' ||
      redirect.pathname === '/' || config.redirectUri.includes('workers.dev') ||
      !origin.hostname.endsWith('.invalid')) throw issue(503);
  // This prototype is *intentionally* restricted to RFC 6761 .invalid hosts.
}
function checkProviderClaims(claims, clientId, expectedNonceDigest, now) {
  if (!claims || typeof claims !== 'object' ||
      claims.iss !== ISSUER || claims.aud !== clientId ||
      !subjectOK(claims.sub) ||
      !validTime(claims.iat) || !validTime(claims.exp) ||
      claims.iat > now + 60 || claims.exp <= now || claims.exp <= claims.iat ||
      typeof claims.nonce !== 'string' || !tokenOK(claims.nonce))
    throw issue(401);
  return digest(claims.nonce).then(d => {
    if (!secureEqual(d,expectedNonceDigest)) throw issue(401);
    return claims.sub;
  });
}
/**
 * All maps are SINGLE-PROCESS fake storage. Live D1 must use atomic CAS
 * (UPDATE ... WHERE consumed_at IS NULL AND browser_hash=? AND expires_at>now)
 * and enforce single-winner session issuance inside the transaction boundary.
 */
export function createPhase44OfflineOidcCandidate(config) {
  ensureConfig(config);
  const browsers = new Map(), pending = new Map(), sessions = new Map();
  const clientId = config.clientId, origin = config.origin, redirectUri = config.redirectUri;
  const nowSec = n => n === undefined ? epoch() : n;
  const checkNow = n => { if (!validTime(n)) throw issue(400); return n; };
  const browserFor = async (browserToken,now) => {
    if (!tokenOK(browserToken)) throw issue(401);
    const key = await digest(browserToken), browser = browsers.get(key);
    if (!browser || browser.expiresAt <= now || browser.revoked) throw issue(401);
    return {key,browser};
  };
  const sessionFor = async (sessionToken,browserToken,now) => {
    if (!tokenOK(sessionToken)) throw issue(401);
    const {key:browserHash} = await browserFor(browserToken,now);
    const key = await digest(sessionToken), session = sessions.get(key);
    if (!session || session.expiresAt <= now || !secureEqual(session.browserHash,browserHash))
      throw issue(401);
    return {key,session};
  };
  const memberFor = async sub => {
    // Always revalidate currently active membership/permissions on the server.
    let m;
    try { m = await config.lookupMember(sub); } catch { throw issue(503); }
    if (!m || m.active !== true || typeof m.memberId !== 'string' ||
        !/^[A-Za-z0-9_-]{2,80}$/.test(m.memberId) ||
        !['member','duty','admin'].includes(m.role)) throw issue(403);
    return m;
  };
  return Object.freeze({
    /** Called by a future same-origin server adapter; token is a cookie value, NOT JSON. */
    async issueBrowser({now:time} = {}) {
      const now = checkNow(nowSec(time));
      const browserToken = randomSecret(), key = await digest(browserToken);
      browsers.set(key,{expiresAt:now+BROWSER_TTL,revoked:false});
      return {browserToken,expiresAt:now+BROWSER_TTL};
    },
    async begin({browserToken,now:time}={}) {
      const now=checkNow(nowSec(time));
      const {key:browserHash}=await browserFor(browserToken,now);
      const state=randomSecret(), nonce=randomSecret(), verifier=randomSecret();
      const stateHash=await digest(state), nonceHash=await digest(nonce);
      const challenge=bytesToUrl(await hash(verifier));
      // Short-lived server-only state, never a browser localStorage value.
      pending.set(stateHash,{
        browserHash,nonceHash,codeVerifier:verifier,expiresAt:now+AUTH_TTL,
        status:'pending'
      });
      const authorizeUrl=new URL(AUTH_URL);
      authorizeUrl.searchParams.set('response_type','code');
      authorizeUrl.searchParams.set('client_id',clientId);
      authorizeUrl.searchParams.set('redirect_uri',redirectUri);
      authorizeUrl.searchParams.set('state',state);
      authorizeUrl.searchParams.set('nonce',nonce);
      authorizeUrl.searchParams.set('scope','openid');
      authorizeUrl.searchParams.set('code_challenge',challenge);
      authorizeUrl.searchParams.set('code_challenge_method','S256');
      return {authorizeUrl:authorizeUrl.toString(),expiresAt:now+AUTH_TTL};
    },
    async finish({browserToken,state,code,now:time}={}) {
      const now=checkNow(nowSec(time));
      if (!tokenOK(state) || !codeOK(code)) throw issue(400);
      const {key:browserHash}=await browserFor(browserToken,now);
      const stateHash=await digest(state), attempt=pending.get(stateHash);
      if (!attempt || attempt.expiresAt <= now ||
          !secureEqual(attempt.browserHash,browserHash)) throw issue(401);
      if (attempt.status !== 'pending') throw issue(409);
      // Claim before ANY await/network; single winner. Failed exchange does not
      // release this attempt: next login must generate a new state/nonce/PKCE.
      attempt.status='consumed';
      let tokenReply, proof;
      try {
        tokenReply=await config.exchangeCode({code,
          codeVerifier:attempt.codeVerifier,redirectUri});
        if (!tokenReply || typeof tokenReply.idToken !== 'string' ||
            tokenReply.idToken.length > upperBound ||
            tokenReply.idToken.length < 20) throw issue(401);
        proof=await config.verifyIdToken({idToken:tokenReply.idToken,clientId});
      } catch { throw issue(401); }
      // A signed/officially verified ID token is mandatory. Never accept
      // a client-supplied decoded token or unsigned claims.
      if (proof?.verified !== true || !proof.claims) throw issue(401);
      const sub=await checkProviderClaims(proof.claims,clientId,attempt.nonceHash,now);
      const sessionToken=randomSecret(), csrfToken=randomSecret();
      const sessionHash=await digest(sessionToken);
      sessions.set(sessionHash,{
        sub,browserHash,csrfHash:await digest(csrfToken),
        expiresAt:Math.min(now+SESSION_TTL,proof.claims.exp)
      });
      // Session/CSRF tokens must only be transmitted by a secure cookie/CSRF
      // BFF adapter; exposing them as JSON would be UNSAFE in production.
      return {sessionToken,csrfToken,expiresAt:Math.min(now+SESSION_TTL,proof.claims.exp),
        nonceVerified:true}; // an OFFLINE claim ONLY
    },
    async authorize({sessionToken,browserToken,requiredRole='member',
      method='GET',origin:requestOrigin,csrfToken,now:time}={}) {
      const now=checkNow(nowSec(time));
      if (!['member','duty','admin'].includes(requiredRole) ||
          typeof method !== 'string') throw issue(400);
      const {session}=await sessionFor(sessionToken,browserToken,now);
      if (method !== 'GET' && method !== 'HEAD') {
        if (requestOrigin!==origin || !tokenOK(csrfToken) ||
            !secureEqual(await digest(csrfToken),session.csrfHash))
          throw issue(403);
      }
      const member=await memberFor(session.sub);
      if ((requiredRole==='admin' && member.role!=='admin') ||
          (requiredRole==='duty' && member.role!=='duty' && member.role!=='admin'))
        throw issue(403);
      return {allowed:true,memberId:member.memberId,role:member.role};
    },
    async logout({sessionToken,browserToken,now:time}={}) {
      const now=checkNow(nowSec(time));
      const {key}=await sessionFor(sessionToken,browserToken,now);
      sessions.delete(key); // requires durable revocation in a live implementation
      return {loggedOut:true};
    },
    // OFFLINE diagnostics intentionally contain counts only, never identifiers.
    diagnosticCounts() {
      return {pending:pending.size,browsers:browsers.size,sessions:sessions.size};
    }
  });
}
