#!/usr/bin/env node
'use strict';
// Phase44 ALL FICTIONAL / OFFLINE; no LINE API, Cloudflare, secrets or live DB.
import assert from 'node:assert/strict';
import {createHash,webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createPhase44OfflineOidcCandidate} from '../d1-staging/phase44/oidc-nonce-session-offline.mjs';
globalThis.crypto ??= webcrypto;
const origin='https://auth-fixture.example.invalid';
const redirectUri=origin+'/oidc/callback';
const now=1795300000;
const subject='U'+'a'.repeat(32), other='U'+'b'.repeat(32);
let role='admin',active=true,memberId='M-FICTIONAL-1',lookupFails=false;
let exchangeCount=0,verifyCount=0,claimOverride=null,verified=true,failExchange=false;
const callbacks={};
const config={
  offlineOnly:true,clientId:'1234567890',origin,redirectUri,
  exchangeCode: async ({code,codeVerifier,redirectUri:callbackUri})=>{
    exchangeCount++;
    assert.equal(callbackUri,redirectUri);
    assert.match(codeVerifier,/^[A-Za-z0-9_-]{43}$/);
    if(failExchange)throw Error('fictional upstream unavailable');
    assert.match(code,/^[A-Za-z0-9._~-]{16,1024}$/);
    callbacks[code]={codeVerifier,redirectUri:callbackUri};
    return {idToken:'FICTIONAL-ID-TOKEN-'+code};
  },
  verifyIdToken:async ({idToken,clientId})=>{
    verifyCount++;
    assert.equal(clientId,config.clientId);
    assert.match(idToken,/^FICTIONAL-ID-TOKEN-/);
    return {verified,claims:claimOverride};
  },
  lookupMember:async sub=>{
    assert.ok([subject,other].includes(sub));
    if(lookupFails)throw Error('fake database down');
    return sub===other ? {active:true,role:'member',memberId:'M-FICTIONAL-OTHER'} : {active,role,memberId};
  }
};
const gate=createPhase44OfflineOidcCandidate(config);
async function reject(p,status,reason){
  await assert.rejects(p,e=>e.status===status,reason);
}
const shaUrl=s=>createHash('sha256').update(s).digest('base64url');
const unpack=url=>new URL(url);
const makeClaims=(nonce,who=subject,t=now)=>({
  iss:'https://access.line.me',aud:config.clientId,sub:who,nonce,iat:t-1,exp:t+600
});
const prepare=async (g=gate,browserToken, t=now)=>{
  const browser=browserToken|| (await g.issueBrowser({now:t})).browserToken;
  const r=await g.begin({browserToken:browser,now:t}), u=unpack(r.authorizeUrl);
  const state=u.searchParams.get('state'),nonce=u.searchParams.get('nonce');
  return {browserToken:browser,state,nonce,url:u,code:'code-'+crypto.randomUUID(),r};
};
const complete=(p,t=now)=>gate.finish({
  browserToken:p.browserToken,state:p.state,code:p.code,now:t
});
const grant=(s,p,extra={})=>gate.authorize({
  browserToken:p.browserToken,sessionToken:s.sessionToken,now,requiredRole:'admin',...extra
});

// Unsafe route/origin/config cannot instantiate a gate.
for(const unsafe of [
  {...config,offlineOnly:false}, {...config,offlineOnly:undefined},
  {...config,origin:'https://my-real-app.example.com'},
  {...config,redirectUri:'https://elsewhere.invalid/return'},
  {...config,redirectUri:'http://auth-fixture.example.invalid/return'},
  {...config,redirectUri:'https://auth-fixture.example.invalid/return?open=redirect'},
  {...config,exchangeCode:undefined}
])assert.throws(()=>createPhase44OfflineOidcCandidate(unsafe),e=>e.status===503);
await reject(gate.begin({browserToken:'FAKE'}),401);
const first=await prepare();
assert.equal(first.url.origin,'https://access.line.me');
assert.equal(first.url.pathname,'/oauth2/v2.1/authorize');
const q=first.url.searchParams;
assert.equal(q.get('response_type'),'code');
assert.equal(q.get('scope'),'openid');
assert.equal(q.get('client_id'),config.clientId);
assert.equal(q.get('redirect_uri'),redirectUri);
assert.equal(q.get('code_challenge_method'),'S256');
assert.match(first.state,/^[A-Za-z0-9_-]{43}$/);
assert.match(first.nonce,/^[A-Za-z0-9_-]{43}$/);
assert.match(q.get('code_challenge'),/^[A-Za-z0-9_-]{43}$/);
assert.notEqual(first.state,first.nonce);
assert.ok(!JSON.stringify(first.r).includes('codeVerifier'));
const second=await prepare(gate,first.browserToken);
assert.notEqual(first.state,second.state);
assert.notEqual(first.nonce,second.nonce);
assert.notEqual(first.url.searchParams.get('code_challenge'),
  second.url.searchParams.get('code_challenge'));
const otherBrowser=(await gate.issueBrowser({now})).browserToken;
claimOverride=makeClaims(first.nonce);
await reject(gate.finish({...first,browserToken:otherBrowser}),401,
  'browser binding mismatch must fail without consuming the state');
assert.equal(exchangeCount,0);
let session=await complete(first);
assert.equal(session.nonceVerified,true);
assert.match(session.sessionToken,/^[A-Za-z0-9_-]{43}$/);
assert.match(session.csrfToken,/^[A-Za-z0-9_-]{43}$/);
assert.ok(!JSON.stringify(session).includes(subject));
assert.ok(!JSON.stringify(session).includes(first.nonce));
assert.equal(shaUrl(callbacks[first.code].codeVerifier),first.url.searchParams.get('code_challenge'));
assert.equal(exchangeCount,1);
await reject(complete(first),409,'consumed state one-time use');
assert.equal(exchangeCount,1);
assert.deepEqual(await grant(session,first),{allowed:true,memberId,role:'admin'});
await reject(grant(session,first,{browserToken:otherBrowser}),401,'session bound to original browser');
await reject(grant(session,first,{requiredRole:'member',method:'POST'}),403,'CSRF required');
await reject(grant(session,first,{requiredRole:'member',method:'POST',origin:'https://evil.invalid',
  csrfToken:session.csrfToken}),403,'Origin required');
await reject(grant(session,first,{requiredRole:'member',method:'POST',origin,
  csrfToken:'x'.repeat(43)}),403,'valid CSRF required');
assert.equal((await grant(session,first,{requiredRole:'member',method:'POST',origin,
  csrfToken:session.csrfToken})).allowed,true);
role='member';
await reject(grant(session,first),403,'role downgrade must reject subsequent privileged request');
assert.equal((await grant(session,first,{requiredRole:'member'})).role,'member');
role='duty';
assert.equal((await grant(session,first,{requiredRole:'duty'})).role,'duty');
await reject(grant(session,first),403);
active=false;
await reject(grant(session,first,{requiredRole:'member'}),403,'withdrawn/disabled member');
active=true;role='admin';
lookupFails=true;
await reject(grant(session,first),503,'DB failure must be fail-closed');
lookupFails=false;
await reject(grant(session,first,{now:now+901}),401,'session expiry');
await reject(gate.logout({sessionToken:session.sessionToken,browserToken:otherBrowser,now}),401);
assert.deepEqual(await gate.logout({...session,browserToken:first.browserToken,now}),
  {loggedOut:true});
await reject(grant(session,first),401,'logout revocation');

// Replay another valid user/nonce after exchange must NOT bind to this attempt.
for(const [label,overrides] of [
  ['wrong subject syntax',{sub:'spoofed'}],
  ['wrong issuer',{iss:'https://fake.invalid'}],
  ['wrong audience',{aud:'111111111'}],
  ['absent nonce',{nonce:undefined}],
  ['reused previous nonce',{nonce:first.nonce}],
  ['future issued',{iat:now+1000}],
  ['expired',{exp:now}],
  ['fractional expiry',{exp:now+0.5}],
  ['missing expiry',{exp:undefined}]
]){
  const p=await prepare();
  claimOverride={...makeClaims(p.nonce),...overrides};
  const prev=gate.diagnosticCounts().sessions;
  await reject(complete(p),401,label);
  assert.equal(gate.diagnosticCounts().sessions,prev,label+' created no session');
  await reject(complete(p),409,label+' consumed once');
}
{
  const p=await prepare();
  claimOverride=makeClaims(p.nonce);
  verified=false;
  await reject(complete(p),401,'unverified decoder result cannot authenticate');
  verified=true;
}
{
  const p=await prepare();
  claimOverride=makeClaims(p.nonce);
  failExchange=true;
  await reject(complete(p),401);
  failExchange=false;
  await reject(complete(p),409,'unavailable upstream cannot release state');
}
{
  const p=await prepare();
  claimOverride=makeClaims(p.nonce);
  await reject(complete(p,now+301),401,'attempt expired');
  await reject(gate.begin({browserToken:p.browserToken,now:now+1801}),401,
    'browser binding expired');
}
{
  const p=await prepare();
  claimOverride=makeClaims(p.nonce);
  const results=await Promise.allSettled([complete(p),complete(p),complete(p)]);
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1,'concurrent single winner');
  assert.equal(results.filter(x=>x.status==='rejected'&&x.reason.status===409).length,2);
}
{
  const p=await prepare();
  claimOverride=makeClaims(p.nonce,other);
  const s=await complete(p);
  // A subject switch is a fresh session, not a privilege authorization.
  await reject(grant(s,p),403,'other subject must not inherit first admin role');
  assert.deepEqual(await grant(s,p,{requiredRole:'member'}),
    {allowed:true,role:'member',memberId:'M-FICTIONAL-OTHER'});
  assert.ok(!JSON.stringify(s).includes(other));
}
const source=readFileSync('d1-staging/phase44/oidc-nonce-session-offline.mjs','utf8');
const phase42=readFileSync('d1-staging/phase42/line-verify-probe.mjs','utf8');
const stageWorker=readFileSync('cloudflare-worker/worker.js','utf8');
const page=readFileSync('p42-line-auth-probe.js','utf8');
const route=readFileSync('tests/check-d1-phase38-route-contract.cjs','utf8');
assert.match(phase42,/nonceVerified:false/,'Phase42 stays explicitly NON-OIDC');
assert.doesNotMatch(stageWorker,/phase44|oidc-nonce-session-offline/,'no live Worker import');
assert.doesNotMatch(page,/phase44|\/oidc\/callback/,'existing LIFF unchanged');
assert.doesNotMatch(source,/export\s+default|(?:fetch\s*\(\s*request\s*,\s*env\s*\))/,
  'offline module is not a live fetch handler');
assert.doesNotMatch(source,/D1_DATABASE|GAS_WEB_APP_URL|localStorage|console\.log/);
assert.match(route,/GAS_ONLY/);
console.log('PASS Phase44 fictional only: code+PKCE S256, OIDC nonce/state browser binding, '
  +'single-use/collision, verified-provider gate, session/CSRF/role/revoke, 47 GAS_ONLY no route');
