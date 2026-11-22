#!/usr/bin/env node
// Phase45 OFFLINE ONLY: same-origin BFF HTTP semantics; no web requests.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPhase45SameOriginContract} from '../d1-staging/phase45/same-origin-bff-contract.mjs';
const origin='https://auth-fixture.example.invalid';
const token='a'.repeat(43),session='b'.repeat(43),csrf='c'.repeat(43);
const code='fictional-code-'+('z'.repeat(24));
const gate=createPhase45SameOriginContract({origin,offlineOnly:true});
const request=(url,method='GET',headers={})=>new Request(url,{method,headers});
const reject=(fn,status)=>assert.throws(fn,e=>e.status===status);
const cookies=gate.browserCookie(token)+'; '+gate.sessionCookie(session,900);
assert.equal(gate.origin,origin);
for(const cfg of [{origin,offlineOnly:false},{origin:'https://real.example.com',offlineOnly:true},
 {origin:'http://auth-fixture.example.invalid',offlineOnly:true},
 {origin:'https://auth-fixture.example.invalid:8443',offlineOnly:true},
 {origin:origin+'/subpath',offlineOnly:true}])
  reject(()=>createPhase45SameOriginContract(cfg),503);
assert.deepEqual(gate.begin(request(origin+'/auth/start','GET',{'sec-fetch-site':'same-origin'})),{allowed:true});
reject(()=>gate.begin(request(origin+'/auth/start','GET',{'sec-fetch-site':'cross-site'})),403);
reject(()=>gate.begin(request(origin+'/auth/start?next=//evil.invalid')),404);
reject(()=>gate.begin(request(origin+'/auth/start','POST')),404);
const full=origin+'/oidc/callback?state='+token+'&code='+encodeURIComponent(code);
const callback=gate.callback(request(full,'GET',{'cookie':cookies,'sec-fetch-site':'cross-site'}));
assert.deepEqual(callback,{state:token,code,browserToken:token});
for(const u of [
 full+'&state='+token,
 origin+'/oidc/callback?state='+token,
 origin+'/oidc/callback?state='+token+'&code='+code+'&redirect=https://evil.invalid',
 origin+'/oidc/callback?state=BAD&code='+code,
 origin+'/oidc/callback?state='+token+'&code=x'
])reject(()=>gate.callback(request(u,'GET',{'cookie':cookies})),400);
reject(()=>gate.callback(request(full,'GET')),401);
reject(()=>gate.callback(request(full,'GET',{'cookie':gate.browserCookie(token)+'; '+gate.browserCookie(token)})),401);
reject(()=>gate.callback(request('https://evil.invalid/oidc/callback?state='+token+'&code='+code,'GET',{'cookie':cookies})),403);
reject(()=>gate.callback(request(full,'POST',{'cookie':cookies})),404);
assert.deepEqual(gate.requireWrite(request(origin+'/session/logout','POST',{
  'cookie':cookies,'origin':origin,'sec-fetch-site':'same-origin','x-csrf-token':csrf
}),csrf),{allowed:true,sessionToken:session,browserToken:token});
for(const h of [
 {'cookie':cookies,'origin':'https://evil.invalid','x-csrf-token':csrf},
 {'cookie':cookies,'origin':origin,'sec-fetch-site':'cross-site','x-csrf-token':csrf},
 {'cookie':cookies,'origin':origin,'sec-fetch-site':'same-site','x-csrf-token':csrf},
 {'cookie':cookies,'origin':origin,'x-csrf-token':'d'.repeat(43)},
 {'cookie':cookies,'x-csrf-token':csrf},
 {'cookie':gate.browserCookie(token),'origin':origin,'x-csrf-token':csrf}
])reject(()=>gate.requireWrite(request(origin+'/session/logout','POST',h),csrf),h.cookie===gate.browserCookie(token)?401:403);
reject(()=>gate.requireWrite(request(origin+'/session/logout','GET',{'cookie':cookies,'origin':origin,'x-csrf-token':csrf}),csrf),405);
reject(()=>gate.requireWrite(request('https://evil.invalid/session/logout','POST',{'cookie':cookies,'origin':origin,'x-csrf-token':csrf}),csrf),403);
assert.match(gate.browserCookie(token),/^__Host-zs_p45_browser=.*; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=1800$/);
assert.match(gate.sessionCookie(session,900),/^__Host-zs_p45_session=.*; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=900$/);
assert.ok(!gate.sessionCookie(session,900).includes('Domain='));
assert.equal(gate.clearCookies().length,2);
reject(()=>gate.sessionCookie(session,1900),400);
const headers=gate.safeHeaders();
assert.equal(headers['cache-control'],'no-store');
assert.equal(headers['referrer-policy'],'no-referrer');
assert.ok(!Object.keys(headers).some(x=>x.toLowerCase()==='access-control-allow-origin'));
const live=readFileSync('cloudflare-worker/worker.js','utf8');
const phase42=readFileSync('d1-staging/phase42/line-verify-probe.mjs','utf8');
const route=readFileSync('tests/check-d1-phase38-route-contract.cjs','utf8');
assert.doesNotMatch(live,/phase45|p45_auth_/);
assert.match(phase42,/nonceVerified:false/);
assert.match(route,/GAS_ONLY/);
const contract=readFileSync('d1-staging/phase45/same-origin-bff-contract.mjs','utf8');
assert.doesNotMatch(contract,/export\s+default|GAS_WEB_APP_URL|localStorage|sessionStorage|window\.location|fetch\(/);
console.log('PASS Phase45 OFFLINE same-origin HTTPS, __Host cookies, Lax top-level GET callback, CSRF/write Origin, no business Worker import');
