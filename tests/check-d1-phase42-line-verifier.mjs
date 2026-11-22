#!/usr/bin/env node
'use strict';
// Entirely fictional. No real LINE, Cloudflare, users, IDs, Secrets, D1 or HTTP.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {handleP42LineProbe} from '../d1-staging/phase42/line-verify-probe.mjs';
const origin='https://hitoriojisan52.github.io';
const base='https://zenryoku-smash-d1-phase41-setup-worker-stage.fake-only.workers.dev';
const now=Math.floor(Date.now()/1000);
const env={P42_ENABLED:'true',P42_CHANNEL_ID:'1234567890',P42_EXPIRES_AT:String(now+900),
  P42_CHALLENGE_KEY:'synthetic_pilot_hmac_key_only_no_real_secret_32_chars'};
const token='a'.repeat(50)+'.'+'b'.repeat(50)+'.'+'c'.repeat(50);
const subject='U'+'a'.repeat(32);
const claims={iss:'https://access.line.me',aud:env.P42_CHANNEL_ID,sub:subject,exp:now+700,
  name:'Never expose fictional name',email:'not-real@example.invalid'};
const responseData=r=>r.json();
const request=(path,body,method='POST',headers={})=>new Request(base+path,{
  method,headers:{origin,'content-type':'application/json',...headers},
  ...(body===undefined||method==='GET'||method==='HEAD'?{}:{body:JSON.stringify(body)})
});
const run=(req,options={})=>handleP42LineProbe(req,options.env||env,{
  now:options.now||now,fetcher:options.fetcher
});
let r=await run(request('/p42/challenge',undefined));
assert.equal(r.status,200);
assert.equal(r.headers.get('cache-control'),'no-store');
assert.equal(r.headers.get('access-control-allow-origin'),origin);
let challenge=(await responseData(r)).challenge;
assert.match(challenge,/^p42\.\d{10}\.[a-f0-9]{32}\.[a-f0-9]{64}$/);
// Unlike Node's empty-body POST, incoming Cloudflare workerd may provide
// a non-null ReadableStream for Content-Length: 0.
const streamRequest=(bytes)=>new Request(base+'/p42/challenge',{
  method:'POST',headers:{origin,'content-type':'application/json'},
  body:new ReadableStream({start(controller){
    if(bytes.length)controller.enqueue(new Uint8Array(bytes));
    controller.close();
  }}),duplex:'half'
});
r=await run(streamRequest([]));
assert.equal(r.status,200,'non-null ZERO-BYTE POST stream must be accepted');
r=await run(streamRequest([123]));
assert.equal(r.status,400,'NONEMPTY POST stream must be rejected');
assert.notEqual((await responseData(await run(request('/p42/challenge',undefined)))).challenge,
  challenge,'fresh challenge per call');
const validBody={challenge,idToken:token};
let upstreamCount=0;
const syntheticVerify=async (url,options)=>{
  upstreamCount++;
  assert.equal(url,'https://api.line.me/oauth2/v2.1/verify');
  assert.equal(options.method,'POST');
  assert.equal(options.redirect,'manual');
  assert.equal(options.body.get('client_id'),env.P42_CHANNEL_ID);
  assert.equal(options.body.get('id_token'),token);
  return new Response(JSON.stringify(claims),{status:200});
};
r=await run(request('/p42/verify',validBody),{fetcher:syntheticVerify});
assert.equal(r.status,200);
assert.deepEqual(await responseData(r),{ok:true,verified:true,nonceVerified:false});
assert.equal(upstreamCount,1);
assert.ok(!JSON.stringify(await responseData(await run(request('/p42/verify',validBody),
  {fetcher:syntheticVerify}))).includes(subject));
const faults=[
  ['wrong issuer',{...claims,iss:'https://bad.invalid'}],
  ['wrong audience',{...claims,aud:'9876543210'}],
  ['wrong subject',{...claims,sub:'invalid'}],
  ['expired token',{...claims,exp:now}],
  ['wrong expiry type',{...claims,exp:String(now+400)}],
  ['missing claims',null]
];
for(const [name,payload] of faults){
  r=await run(request('/p42/verify',validBody),{
    fetcher:async()=>new Response(JSON.stringify(payload),{status:200})
  });
  assert.equal(r.status,401,name);
  const obj=await responseData(r);
  assert.ok(!JSON.stringify(obj).includes(subject));
  assert.ok(!JSON.stringify(obj).includes(token));
}
r=await run(request('/p42/verify',validBody),{
  fetcher:async()=>new Response(null,{status:302,headers:{location:'https://untrusted.invalid/'}})
});
assert.equal(r.status,401,'manual LINE redirect must be rejected without follow');
for(const code of [401,500]){
  r=await run(request('/p42/verify',validBody),{
    fetcher:async()=>new Response('{}',{status:code})
  });
  assert.equal(r.status,401,'upstream failure must not disclose');
}
r=await run(request('/p42/verify',validBody),{fetcher:async()=>{throw Error('offline')}});assert.equal(r.status,503);
r=await run(request('/p42/verify',validBody),{fetcher:async()=>new Response('{',{status:200})});assert.equal(r.status,503);
const counter={n:0},never=async()=>{counter.n++;throw Error('should not fetch')};
const bad=[
  request('/p42/verify',{...validBody,challenge:challenge.slice(0,-1)+(challenge.endsWith('0')?'1':'0')}),
  request('/p42/verify',{...validBody,challenge:''}),
  request('/p42/verify',{...validBody,idToken:'bad'}),
  request('/p42/verify',{...validBody,extra:'untrusted'}),
  request('/p42/verify',{...validBody,challenge:null})
];
for(const req of bad){
  r=await run(req,{fetcher:never});
  assert.ok([400,401,403].includes(r.status));
}
assert.equal(counter.n,0,'invalid requests may never call official API');
r=await run(request('/p42/verify',validBody),{now:now+91,fetcher:never});
assert.equal(r.status,403,'challenge expiry');
r=await run(request('/p42/verify',validBody),{env:{...env,P42_ENABLED:'false'},fetcher:never});
assert.equal(r.status,503,'disabled by default');
r=await run(request('/p42/verify',validBody),{env:{...env,P42_EXPIRES_AT:String(now)},fetcher:never});
assert.equal(r.status,503,'hard expiry');
r=await run(request('/p42/verify',validBody),{env:{...env,P42_CHANNEL_ID:'other'},fetcher:never});
assert.equal(r.status,503,'invalid channel');
r=await run(request('/p42/verify',validBody),{env:{...env,P42_CHALLENGE_KEY:''},fetcher:never});
assert.equal(r.status,503,'secret required');
r=await run(request('/p42/verify',validBody,'POST',{origin:'https://attacker.invalid'}),{fetcher:never});
assert.equal(r.status,503);
assert.equal(r.headers.get('access-control-allow-origin'),null);
r=await run(new Request('https://zenryoku-smash-staging-api.fake-only.workers.dev/p42/verify',{
  method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(validBody)
}),{fetcher:never});
assert.equal(r.status,503,'business Worker hostname always denied');
r=await run(request('/api/payment',validBody),{fetcher:never});
assert.equal(r.status,404,'no business routes');
r=await run(request('/p42/verify',validBody,'GET'),{fetcher:never});
assert.equal(r.status,405,'no GET');
r=await run(request('/p42/verify',validBody,'OPTIONS'),{fetcher:never});
assert.equal(r.status,204,'strict preflight');
assert.equal(r.headers.get('access-control-allow-methods'),'POST, OPTIONS');
const source=readFileSync('d1-staging/phase42/line-verify-probe.mjs','utf8');
const page=readFileSync('p42-line-auth-probe.html','utf8');
const client=readFileSync('p42-line-auth-probe.js','utf8');
const config=readFileSync('p42-line-auth-config.js','utf8');
const deploySource=readFileSync('scripts/d1-phase42-line-probe-deploy.cjs','utf8');
assert.match(deploySource,/P42_ACTIVATION_FAILED_AT_STAGE/);
assert.match(deploySource,/P42_WRANGLER_NUMERIC_EXIT/);
assert.match(deploySource,/P42_REAL_LINE_CLEANUP_COMPLETE/);
assert.match(deploySource,/await verifyPublicDisabled\(state\.apiBaseUrl\)/);
assert.match(deploySource,/P42_WORKER_INERT_ZERO_SECRETS/);
assert.doesNotMatch(deploySource,/console\.log\(\s*(?:err|error|token|response|secrets)\b/);
assert.doesNotMatch(source,/\b(?:\.batch\(|\.prepare\(|D1_DATABASE|GAS_WEB_APP_URL|console\.log|\.setItem\()\b/);
assert.doesNotMatch(page,/runtime-config\.js|registration\.js|live\.js|<form/i);
assert.doesNotMatch(client,/\b(?:localStorage|sessionStorage|console\.|getDecodedIDToken|\/api\/session|\/api\/member)\b/);
assert.match(client,/liff\.getIDToken\(\)/);
assert.match(client,/referrerPolicy:'no-referrer'/);
if(config.includes("mode:'disabled'")){
  assert.match(config,/liffId:''/);
  assert.match(config,/apiBaseUrl:''/);
}else{
  assert.ok(config.includes("mode:'active'")||config.includes("mode:'cleanup'")||
    config.includes("mode:'preflight'"));
  assert.match(config,/liffId:'[0-9]{9,15}-[A-Za-z0-9]{6,30}'/);
  assert.match(config,/apiBaseUrl:'https:[/][/]zenryoku-smash-d1-phase41-setup-worker-stage[.][a-z0-9-]+[.]workers[.]dev'/);
}
console.log('PASS Phase42 fictional LINE verify probe: 200/no PII, 401/503 fail-closed, 90s challenge, one-hour hard expiry, CORS, no D1, no real network, dedicated LIFF disabled by default');
