#!/usr/bin/env node
'use strict';
// Phase43: fully synthetic LINE upstream redirect/HTTP denial regression.
// No external network, live LINE subject, Cloudflare binding, or business write.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {handlePhase39Setup} from '../d1-staging/phase39/initialization-api.mjs';
import {handlePhase41SetupResult} from '../d1-staging/phase41/operation-result-api.mjs';

const channel='p43-fictional-channel';
const subject='U'+'a'.repeat(32);
const token='F'.repeat(48);
const lineUrl='https://api.line.me/oauth2/v2.1/verify';
const env={LINE_LOGIN_CHANNEL_ID:channel,PHASE41_ISOLATED_FIXTURE:'true'};
const resultBody={operation:'setup.opening',operationId:'P43Fictional0001'};
const claims={iss:'https://access.line.me',aud:channel,sub:subject,
  exp:Math.floor(Date.now()/1000)+600};
const noWrites={
  batch(){throw Error('unexpected D1 batch');},
  prepare(){throw Error('unexpected D1 database read');}
};
const originalFetch=globalThis.fetch;
let upstream=302,calls=0;

globalThis.fetch=async (url,options)=>{
  calls++;
  assert.equal(url,lineUrl);
  assert.equal(options.method,'POST');
  assert.equal(options.redirect,'manual',
    'Workers cannot use redirect:error; manual must never follow a 3xx');
  assert.equal(options.body.get('client_id'),channel);
  assert.equal(options.body.get('id_token'),token);
  if(upstream==='network_failure')throw Error('synthetic transport failure');
  if(upstream===200)return new Response(JSON.stringify(claims),{
    status:200,headers:{'content-type':'application/json'}
  });
  return new Response('synthetic upstream error',{
    status:upstream,headers:upstream>=300&&upstream<400 ?
      {location:'https://never-follow.invalid/recipient'}:{}
  });
};

async function request(phase){
  const isSetup=phase===39;
  const url='https://fictional.invalid/d1-pilot/setup/'+(isSetup?'admin':'result');
  const input=isSetup?{
    operationId:'P43FictionalAdmin1',expectedGeneration:0,
    displayName:'架空管理者',nameKana:'カクウ'
  }:resultBody;
  const http=new Request(url,{
    method:'POST',headers:{
      'content-type':'application/json','authorization':'Bearer '+token
    },body:JSON.stringify(input)
  });
  const response=isSetup
    ?await handlePhase39Setup(http,env,{db:noWrites})
    :await handlePhase41SetupResult(http,env,{db:noWrites});
  return {status:response.status,body:await response.json()};
}
try{
  for(const code of [301,302,303,307,308,400,401,500,'network_failure']){
    upstream=code;
    for(const phase of [39,41]){
      calls=0;
      const r=await request(phase);
      assert.equal(r.status,401,'must fail closed for phase '+phase+' status '+code);
      assert.equal(calls,1,'must not follow redirect or retry rejected upstream');
      assert.equal(r.body.error,'unauthorized');
      assert.ok(!JSON.stringify(r.body).includes(token));
      assert.ok(!JSON.stringify(r.body).includes(subject));
    }
  }
  // A verified synthetic response may reach the next local guard, but
  // MUST NOT authorize bootstrap or access real D1 without explicit controls.
  upstream=200;
  calls=0;
  const setup=await request(39);
  assert.equal(setup.status,403);
  assert.equal(calls,1);
  calls=0;
  const lookup=await request(41);
  assert.equal(lookup.status,503);
  assert.equal(calls,1);
  for(const file of ['d1-staging/phase39/initialization-api.mjs',
    'd1-staging/phase41/operation-result-api.mjs']){
    const source=readFileSync(file,'utf8');
    assert.match(source,/redirect:'manual'/);
    assert.doesNotMatch(source,/redirect\\s*:\\s*['"]error['"]/);
    assert.doesNotMatch(source,/GAS_WEB_APP_URL|SPREADSHEET_ID/);
  }
  console.log('PASS Phase43 synthetic LINE verify upstream redirect denial: '
    +'P39/P41 reject 3xx/HTTP failures, no redirect following or D1 writes');
}finally{
  globalThis.fetch=originalFetch;
}
