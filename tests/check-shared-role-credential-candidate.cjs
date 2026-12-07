'use strict';
const assert=require('node:assert/strict'),{performance}=require('node:perf_hooks'),{pathToFileURL}=require('node:url'),path=require('node:path');
(async()=>{
 const {createCredential,verifyCredential,sharedCredentialScheme,sharedCredentialIterations}=await import(pathToFileURL(path.resolve(__dirname,'../d1-staging/app-native/shared-role-credential-candidate.mjs')).href);
 const pepper='ab'.repeat(32),scope='fictional-stage',pin={kind:'pin',secret:'01020304',scope,version:1,pepper},master={kind:'master',secret:'fictional-master-only',scope,version:1,pepper};
 const originalFetch=global.fetch;global.fetch=async()=>{throw Error('OFFLINE_NETWORK_FORBIDDEN')};
 try{
  assert.equal(sharedCredentialIterations,600000);
  const times=[],timed=async fn=>{const t=performance.now(),cpu=process.cpuUsage(),r=await fn();const elapsed=process.cpuUsage(cpu);times.push({wall:Math.round((performance.now()-t)*100)/100,cpu:Math.round((elapsed.user+elapsed.system)/10)/100});return r};
  const p=await timed(()=>createCredential(pin)),m=await timed(()=>createCredential(master));
  const p2=await createCredential(pin);
  assert.equal(p.scheme,sharedCredentialScheme);assert.notEqual(p.salt,p2.salt);assert.notEqual(p.verifier,p2.verifier);assert.notEqual(p.verifier,m.verifier);
  for(const record of [p,m,p2])assert.deepEqual(Object.keys(record).sort(),['scheme','kind','scope','version','salt','verifier'].sort());
  assert.equal(await timed(()=>verifyCredential({...pin,record:p})),true);
  assert.equal(await timed(()=>verifyCredential({...master,record:m})),true);
  assert.equal(await verifyCredential({...pin,record:p,secret:'01020305'}),false);
  assert.equal(await verifyCredential({...pin,record:p,pepper:'cd'.repeat(32)}),false);
  assert.equal(await verifyCredential({...master,record:m,secret:'incorrect-master-only'}),false);
  assert.equal(await verifyCredential({...pin,record:p,secret:'1234'}),false);
  for(const patch of [{kind:'master'},{scope:'other-stage'},{version:2},{pepper:undefined},{record:{...p,scheme:'weak'}},{record:{...p,secret:pin.secret}},{record:{...p,salt:'bad'}}])await assert.rejects(()=>verifyCredential({...pin,record:p,...patch}),/SHARED_CREDENTIAL_STATE/);
  await assert.rejects(()=>createCredential({...pin,secret:'1234'}),/SHARED_CREDENTIAL_FORMAT/);
  await assert.rejects(()=>createCredential({...master,secret:'12345678'}),/SHARED_CREDENTIAL_FORMAT/);
  assert.ok(!JSON.stringify([p,m]).includes(pin.secret)&&!JSON.stringify([p,m]).includes(master.secret)&&!JSON.stringify([p,m]).includes(pepper));
  console.log('GEN142 credential verifier Node fictional data PASS measured wall/cpu ms='+JSON.stringify(times));
 }finally{global.fetch=originalFetch}
})().catch(e=>{console.error(e);process.exitCode=1});
