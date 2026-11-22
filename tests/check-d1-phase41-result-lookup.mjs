#!/usr/bin/env node
'use strict';
// All subjects, keys, audit rows and dates are synthetic. No network I/O.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {handlePhase41SetupResult} from '../d1-staging/phase41/operation-result-api.mjs';
import {handlePhase39Setup} from '../d1-staging/phase39/initialization-api.mjs';

const subject='U'+'a'.repeat(32), other='U'+'b'.repeat(32);
const member='M-FICTIONAL-1', second='M-FICTIONAL-2';
const token='T'.repeat(40), secret='s'.repeat(48);
const env={
  PHASE41_ISOLATED_FIXTURE:'true',
  LINE_LOGIN_CHANNEL_ID:'fictional-channel',
  PHASE39_BOOTSTRAP_KEY:secret,
  PHASE39_BOOTSTRAP_SUB_SHA256:createHash('sha256').update(subject).digest('hex')
};
let actor=subject, valid=true, active=true, auditError=false, memberError=false;
const rows=new Map();
const hash='a'.repeat(64);
const claims=() => ({sub:actor,iss:'https://access.line.me',aud:env.LINE_LOGIN_CHANNEL_ID,
  exp:Math.floor(Date.now()/1000)+(valid?3600:-10)});
const db={
  prepare(sql) {
    return {
      args:[],bind(...args){this.args=args;return this;},
      async first(){
        if(sql.includes('FROM members WHERE line_user_id')){
          if(memberError) throw Error('fake D1 failure');
          if(!active) return null;
          if(this.args[0]===subject) return {member_id:member};
          if(this.args[0]===other) return {member_id:second};
          return null;
        }
        if(sql.includes('FROM operation_audit WHERE operation_id')){
          if(auditError) throw Error('fake D1 failure');
          return rows.get(this.args[0])||null;
        }
        throw Error('unexpected query');
      }
    };
  }
};
const verifyIdToken=async t => {
  if(t!==token) throw Error('fake token rejected');
  return claims();
};
async function call(operationId,operation='setup.admin',override={}) {
  const request=new Request('https://fictional.invalid/d1-pilot/setup/result',{
    method:'POST',
    headers:{'content-type':'application/json','authorization':'Bearer '+(override.token||token),
      'x-setup-authorization':override.secret||secret},
    body:JSON.stringify(override.body||{operationId,operation})
  });
  const response=await handlePhase41SetupResult(request,override.env||env,{
    db:override.db||db,verifyIdToken
  });
  return {status:response.status,data:await response.json(),
    headers:response.headers};
}
const adminId='OP-FICTIONAL-ADMIN',openingId='OP-FICTIONAL-OPENING';
const adminResponse={state:'admin_ready',generation:1,memberId:member,operationId:adminId};
const openingResponse={state:'ready',generation:2,
  openingRowId:'OPENING-12345678-1234-1234-1234-123456789012',
  openingDate:'2027-04-01',amountYen:700,operationId:openingId};
const setRow=(id,op,who,response)=>rows.set(id,{operation:op,actor_member_id:who,
  result_json:JSON.stringify({requestHash:hash,response})});

let r=await call(adminId,'setup.admin',{env:{...env,PHASE41_ISOLATED_FIXTURE:'false'}});
assert.equal(r.status,503);
assert.equal(rows.size,0);
// The initial admin member is not yet present during an in-flight write.
active=false;
r=await call(adminId);
assert.equal(r.status,202);
active=true;
r=await call(adminId);
assert.equal(r.status,202);
assert.equal(r.data.status,'pending_or_not_found');
assert.equal(r.data.retryWithSameOperationId,true);
assert.ok(!r.headers.get('cache-control')?.includes('public'));
assert.equal(r.headers.get('cache-control'),'no-store');
setRow(adminId,'setup.admin',member,adminResponse);
r=await call(adminId);
assert.equal(r.status,200);
assert.deepEqual(r.data.response,adminResponse);
assert.equal(r.data.status,'committed');
assert.ok(!JSON.stringify(r.data).includes(secret));
assert.ok(!JSON.stringify(r.data).includes(subject));
assert.ok(!JSON.stringify(r.data).includes(hash));

setRow(openingId,'setup.opening',member,openingResponse);
r=await call(openingId,'setup.opening');
assert.equal(r.status,200);
assert.equal(r.data.response.amountYen,700);
r=await call(adminId,'setup.opening');
assert.equal(r.status,404); // cross-operation
r=await call(adminId,'setup.admin',{secret:'WRONG'+secret});
assert.equal(r.status,403);
r=await call(adminId,'setup.admin',{token:'X'.repeat(40)});
assert.equal(r.status,401);
valid=false;
r=await call(adminId);
assert.equal(r.status,401);
valid=true;
actor=other;
r=await call(adminId);
assert.equal(r.status,403); // bootstrap subject hash
r=await call(openingId,'setup.opening');
assert.equal(r.status,404); // another currently valid admin cannot view
actor=subject;
active=false;
r=await call(openingId,'setup.opening');
assert.equal(r.status,403);
active=true;
r=await call(adminId,'setup.admin',{body:{operation:'setup.admin',operationId:adminId,role:'admin'}});
assert.equal(r.status,400);
r=await call('short');
assert.equal(r.status,400);
rows.set(openingId,{operation:'setup.opening',actor_member_id:member,result_json:'{corrupt'});
r=await call(openingId,'setup.opening');
assert.equal(r.status,503);
setRow(openingId,'setup.opening',member,openingResponse);
auditError=true;
r=await call(openingId,'setup.opening');
assert.equal(r.status,503);
auditError=false;
memberError=true;
r=await call(openingId,'setup.opening');
assert.equal(r.status,503);
memberError=false;
r=await call(openingId,'setup.opening',{db:{prepare:null}});
assert.equal(r.status,503);
assert.equal(rows.size,2); // read-only inquiry has not modified audit
console.log('PASS phase41 read-only inquiry: isolated-off switch, pending-or-unknown, '
  +'LINE/role/owner, admin bootstrap, audit response, no secrets, fail-closed');


/**
 * Separate OFFLINE boundary: exercise the DEFAULT LINE ID-token verification
 * transport in BOTH candidate handlers, without injecting verifyIdToken.
 * Replace global fetch with a strict endpoint-only fake: no real LINE call,
 * no real user, no Cloudflare credential, no business Worker/D1 mutation.
 */
const realFetch=globalThis.fetch;
const verifyUrl='https://api.line.me/oauth2/v2.1/verify';
const validLineClaims={
  iss:'https://access.line.me',aud:env.LINE_LOGIN_CHANNEL_ID,sub:subject,
  exp:Math.floor(Date.now()/1000)+600
};
let responseClaims=validLineClaims,providerMode='ok',providerCalls=0;
globalThis.fetch=async (url,options) => {
  providerCalls++;
  assert.equal(url,verifyUrl);
  assert.equal(options?.method,'POST');
  assert.equal(options?.redirect,'manual'); // Cloudflare Workers: never follow redirect
  assert.equal(options?.headers?.['content-type'],'application/x-www-form-urlencoded');
  assert.equal(options?.body?.get('id_token'),token);
  assert.equal(options?.body?.get('client_id'),env.LINE_LOGIN_CHANNEL_ID);
  assert.equal([...options.body.keys()].sort().join(','),'client_id,id_token');
  if(providerMode==='network-error')throw Error('synthetic unreachable LINE');
  if(providerMode==='invalid-json')return new Response('{INVALID',{status:200});
  if(providerMode==='provider-401')return new Response('denied',{status:401});
  if(providerMode==='provider-500')return new Response('unavailable',{status:500});
  return new Response(JSON.stringify(responseClaims),{status:200});
};
const adminWriteRequest=()=>new Request('https://fictional.invalid/d1-pilot/setup/admin',{
  method:'POST',headers:{'authorization':'Bearer '+token,'content-type':'application/json',
    'x-setup-authorization':secret},
  body:JSON.stringify({operationId:'P41LINEVERIFYADMIN0001',expectedGeneration:0,
    displayName:'架空管理者',nameKana:'カクウ'})
});
const adminReadRequest=()=>new Request('https://fictional.invalid/d1-pilot/setup/result',{
  method:'POST',headers:{'authorization':'Bearer '+token,'content-type':'application/json',
    'x-setup-authorization':secret},
  body:JSON.stringify({operation:'setup.admin',operationId:adminId})
});
const counts={read:0,write:0};
const denyDb={
  prepare(){counts.read++;throw Error('must never read D1 before rejecting LINE token');},
  batch(){counts.write++;throw Error('must never write D1 before rejecting LINE token');}
};
const fullOfflineCases=[
  ['wrong issuer',{...validLineClaims,iss:'https://spoofed.invalid'},'ok'],
  ['wrong audience',{...validLineClaims,aud:'different-fictional-channel'},'ok'],
  ['missing subject',{...validLineClaims,sub:null},'ok'],
  ['invalid subject shape',{...validLineClaims,sub:'Uinvalid'},'ok'],
  ['expired token',{...validLineClaims,exp:Math.floor(Date.now()/1000)-1},'ok'],
  ['expiry boundary',{...validLineClaims,exp:Math.floor(Date.now()/1000)},'ok'],
  ['string expiry',{...validLineClaims,exp:String(validLineClaims.exp)},'ok'],
  ['fractional expiry',{...validLineClaims,exp:validLineClaims.exp+0.5},'ok'],
  ['missing claims',null,'ok'],
  ['LINE provider 401',validLineClaims,'provider-401'],
  ['LINE provider 500',validLineClaims,'provider-500'],
  ['malformed LINE response',validLineClaims,'invalid-json'],
  ['LINE network failure',validLineClaims,'network-error']
];
try{
  for(const [name,claimsFromProvider,mode] of fullOfflineCases){
    responseClaims=claimsFromProvider;providerMode=mode;providerCalls=0;
    counts.read=0;counts.write=0;
    const write=await handlePhase39Setup(adminWriteRequest(),env,{db:denyDb});
    const lookup=await handlePhase41SetupResult(adminReadRequest(),env,{db:denyDb});
    assert.equal(write.status,401,'Phase39 '+name);
    assert.equal(lookup.status,401,'Phase41 '+name);
    assert.equal(providerCalls,2,'both official verify calls: '+name);
    assert.equal(counts.read,0,'no D1 reads for '+name);
    assert.equal(counts.write,0,'no D1 writes for '+name);
    for(const response of [write,lookup]){
      const payload=JSON.stringify(await response.json());
      assert.ok(!payload.includes(subject));
      assert.ok(!payload.includes(secret));
      assert.ok(!payload.includes(token));
      assert.equal(response.headers.get('cache-control'),'no-store');
    }
  }
  responseClaims=validLineClaims;providerMode='ok';providerCalls=0;
  const newDb={
    batchCalls:0,
    prepare(sql){
      return {
        bind(){return this;},
        async first(){
          if(sql.startsWith('SELECT operation, result_json FROM operation_audit'))return null;
          if(sql.startsWith('SELECT state FROM app_setup_state'))return null;
          if(sql.startsWith('SELECT COUNT(*) AS c FROM members'))return {c:0};
          throw Error('unexpected synthetic SQL read');
        }
      };
    },
    async batch(prepared){
      this.batchCalls++;
      assert.equal(prepared.length,3,'member+setup+audit batch only');
    }
  };
  const writeOk=await handlePhase39Setup(adminWriteRequest(),
    {...env,PHASE39_AUDIT_HMAC_KEY:secret},{db:newDb});
  assert.equal(writeOk.status,201,'Phase39 verified official response permits synthetic setup');
  assert.equal(newDb.batchCalls,1);
  const lookupOk=await handlePhase41SetupResult(adminReadRequest(),env,{db});
  assert.equal(lookupOk.status,200,'Phase41 verified official response permits same-owner lookup');
  assert.deepEqual((await lookupOk.json()).response,adminResponse);
  assert.equal(providerCalls,2);
  // Even a previously committed audit entry cannot be disclosed after expiry.
  responseClaims={...validLineClaims,exp:Math.floor(Date.now()/1000)-10};
  const expiredAfterCommit=await handlePhase41SetupResult(adminReadRequest(),env,{db:denyDb});
  assert.equal(expiredAfterCommit.status,401);
  assert.equal(counts.read,0);
  console.log('PASS phase41 real LINE verify contract MOCK: '+fullOfflineCases.length
    +' negative cases × 2 endpoints, no D1 access; successful signed-claim path,'
    +' committed audit denial after expiry; ZERO external network calls');
}finally{
  globalThis.fetch=realFetch;
}
