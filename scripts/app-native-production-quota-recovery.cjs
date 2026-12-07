'use strict';
// GEN27: diagnostic candidate only. No credential loader, live transport, CLI deployment, or authority. External adapters must prove scope and durable one-shot reservation; tests use fixtures only.
function makeRecoveryDiagnostic(o){
 const fail=code=>{throw Error(code)};
 const valid=v=>Number.isSafeInteger(v)&&v>=0;
 const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
 const scope=o?.scope,clock=o?.clock;
 if(!scope||scope.kind!=='production-closed-d1-recovery'||!hash(scope.accountFingerprint)||!hash(scope.targetHash)||!/^[a-f0-9]{40}$/.test(scope.revision||'')||!(/^[1-9]\d{0,19}$/).test(scope.runId||'')||!valid(scope.validUntil)||typeof clock!=='function'||['assertScope','readD1','readWorker','claimProbe','sendFixedProbe'].some(k=>typeof o[k]!=='function'))fail('CONFIG');
 const pin=Object.freeze({...scope});
 const start=clock();
 if(!valid(start)||start>8640000000000000||pin.validUntil<=start||pin.validUntil-start>3600000)fail('WINDOW');
 const day=new Date(start).toISOString().slice(0,10);
 let invoked=false,claimAttempted=false,claimed=false,probeSent=false,d1Calls=0,workerCalls=0;
 const result=(state,extra={})=>Object.freeze({state,day,d1Calls,workerCalls,claimAttempted,claimed,probeSent,deploymentAllowed:false,remoteAuthorized:false,retryAllowed:false,...extra});
 const now=()=>{const t=clock();if(!valid(t)||t<start||t>=pin.validUntil||t-start>300000||new Date(t).toISOString().slice(0,10)!==day)fail('WINDOW');return t};
 const scopeCheck=async()=>{now();let ok;try{ok=await o.assertScope(pin)}catch{fail('SCOPE')}if(ok!==true)fail('SCOPE');return now()};
 const fresh=(v,t)=>{const at=Date.parse(v?.observedAt);return v?.day===day&&Number.isFinite(at)&&at>=start&&at<=t&&t-at<=300000};
 const d1Ok=(v,t)=>fresh(v,t)&&v.withinReserve===true&&valid(v.rowsRead)&&valid(v.rowsWritten)&&v.rowsRead+50000<3500000&&v.rowsWritten+2000<70000;
 const workerOk=(v,t)=>fresh(v,t)&&v.withinReserve===true&&valid(v.requests)&&v.requests+1000<70000;
 const exactPin=(v)=>v&&['kind','accountFingerprint','targetHash','revision','runId','validUntil'].every(k=>v[k]===pin[k]);
 const measuredD1=async(allowMissing=false)=>{const t=await scopeCheck();d1Calls++;let v;try{v=await o.readD1({now:t,day})}catch(e){if(!allowMissing||e?.message!=='ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA')throw e;await scopeCheck();return null}await scopeCheck();if(!d1Ok(v,now()))fail('D1_RESERVE_OR_INVALID');return Object.freeze({day,observedAt:new Date(Date.parse(v.observedAt)).toISOString(),rowsRead:v.rowsRead,rowsWritten:v.rowsWritten,withinReserve:true})};
 const measuredWorker=async()=>{const t=await scopeCheck();workerCalls++;let v=await o.readWorker({now:t,day});await scopeCheck();if(!workerOk(v,now()))fail('WORKER_RESERVE_OR_INVALID');return Object.freeze({day,observedAt:new Date(Date.parse(v.observedAt)).toISOString(),requests:v.requests,withinReserve:true})};
 const checkClaim=(p,w,t)=>exactPin(p)&&p.day===day&&p.claimed===true&&p.coverageComplete===true&&p.exclusive===true&&typeof p.proofId==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(p.proofId)&&valid(p.observedAt)&&p.observedAt>=start&&p.observedAt>=Date.parse(w.observedAt)&&p.observedAt<=t&&t-p.observedAt<=300000&&[p.readsUpper,p.writesUpper,p.workerUpper,p.probeReadsUpper].every(valid)&&p.probeReadsUpper>=3&&p.probeWritesUpper===0&&p.workerUpper>=w.requests&&Number.isSafeInteger(p.readsUpper+p.probeReadsUpper+50000)&&p.readsUpper+p.probeReadsUpper+50000<3500000&&p.writesUpper+2000<70000&&p.workerUpper+1000<70000;
 const sql=Object.freeze({sql:'SELECT 1 AS quota_probe',params:Object.freeze([])});
 function verifyProbe(response){
  if(response?.success!==true||!(response.errors==null||Array.isArray(response.errors)&&response.errors.length===0)||!Array.isArray(response.result)||response.result.length!==1)fail('PROBE_RESULT_UNKNOWN');
  const r=response.result[0],row=r?.results?.[0];
  if(r?.success!==true||!Array.isArray(r.results)||r.results.length!==1||!row||Object.keys(row).length!==1||row.quota_probe!==1||!valid(r.meta?.rows_read)||r.meta.rows_read>1||r.meta.rows_written!==0||Object.hasOwn(r.meta,'total_attempts')&&(!Number.isSafeInteger(r.meta.total_attempts)||r.meta.total_attempts<1||r.meta.total_attempts>3))fail('PROBE_RESULT_UNKNOWN');
  return {rowsRead:r.meta.rows_read,rowsWritten:0};
 }
 return Object.freeze({run:async()=>{
  if(invoked)return result('ALREADY_CONSUMED');
  invoked=true;
  try{
   const initial=await measuredD1(true);
   const worker=await measuredWorker();
   if(initial){if(Date.parse(worker.observedAt)<Date.parse(initial.observedAt))fail('WORKER_RESERVE_OR_INVALID');return result('MEASURED_NO_PROBE',{d1:initial,worker})}
   const t=await scopeCheck();
   // The callback must be bound to a separately authenticated durable one-shot
   // claim and complete account coverage. This module is not that authority.
   claimAttempted=true;let proof;try{proof=await o.claimProbe(pin,{day,now:t,workerRequests:worker.requests})}catch{fail('PROBE_CLAIM_UNKNOWN')}
   await scopeCheck();
   if(!checkClaim(proof,worker,now()))fail('PROBE_BUDGET_UNPROVEN');
   claimed=true;
   await scopeCheck();
   if(!checkClaim(proof,worker,now()))fail('PROBE_BUDGET_UNPROVEN');
   probeSent=true; // intent before I/O; any exception or loss is never retried.
   let response;
   try{response=await o.sendFixedProbe(sql)}catch{fail('PROBE_RESULT_UNKNOWN')}
   const probe=verifyProbe(response);
   await scopeCheck();
   const d1=await measuredD1();
   if(!workerOk(worker,now()))fail('WORKER_RESERVE_OR_INVALID');
   return result('MEASURED_AFTER_PROBE',{d1,worker,probe});
  }catch(e){
   const code=e?.message;
   const known=['WINDOW','SCOPE','D1_RESERVE_OR_INVALID','WORKER_RESERVE_OR_INVALID','PROBE_BUDGET_UNPROVEN','PROBE_CLAIM_UNKNOWN','PROBE_RESULT_UNKNOWN','ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA','ZS_APP_STAGE_QUOTA_PREFLIGHT_ACCESS_DENIED','ZS_APP_STAGE_QUOTA_PREFLIGHT_RATE_LIMIT','ZS_APP_STAGE_QUOTA_PREFLIGHT_GRAPHQL_ERROR','ZS_APP_STAGE_QUOTA_PREFLIGHT_UNAVAILABLE','ZS_APP_STAGE_QUOTA_PREFLIGHT_INVALID_RESPONSE','ZS_APP_STAGE_QUOTA_PREFLIGHT_HTTP_ERROR','ZS_APP_STAGE_QUOTA_PREFLIGHT_UNKNOWN','ZS_APP_STAGE_QUOTA_PREFLIGHT_CONFIG'];
   return result(known.includes(code)?code:'DIAGNOSTIC_STOP');
  }
 }});
}
async function selfTest(){
 const start=Date.parse('2026-12-07T01:00:00Z'),day='2026-12-07',scope={kind:'production-closed-d1-recovery',accountFingerprint:'a'.repeat(64),targetHash:'b'.repeat(64),revision:'c'.repeat(40),runId:'123',validUntil:start+600000};
 const missing='ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA';
 let n=0;
 async function test(name,change,expected,counts){
  let now=start,rd=0,rw=0,claim=0,sql=0,auth=0;
  const baseD1=()=>({day,observedAt:new Date(now).toISOString(),rowsRead:100,rowsWritten:10,withinReserve:true});
  const baseWorker=()=>({day,observedAt:new Date(now).toISOString(),requests:100,withinReserve:true});
  const baseClaim=()=>({...scope,day,observedAt:now,claimed:true,coverageComplete:true,exclusive:true,proofId:'proof-fixture',readsUpper:1000,writesUpper:20,workerUpper:200,probeReadsUpper:10,probeWritesUpper:0});
  const baseProbe=()=>({success:true,errors:[],result:[{success:true,results:[{quota_probe:1}],meta:{rows_read:1,rows_written:0}}]});
  const h={scope,clock:()=>now,assertScope:async()=>{auth++;return change.auth?change.auth(auth):true},readD1:async()=>{rd++;if(change.d1)return change.d1(rd,baseD1);if(rd===1)throw Error(missing);return baseD1()},readWorker:async()=>{rw++;return change.worker?change.worker(baseWorker):baseWorker()},claimProbe:async()=>{claim++;return change.claim?change.claim(baseClaim):baseClaim()},sendFixedProbe:async q=>{sql++;if(q.sql!=='SELECT 1 AS quota_probe'||q.params.length!==0||!Object.isFrozen(q)||!Object.isFrozen(q.params))throw Error('unexpected SQL');if(change.probe)return change.probe(baseProbe,()=>{now+=301000});return baseProbe()}};
  const d=makeRecoveryDiagnostic(h),r=await d.run();
  if(r.state!==expected||r.deploymentAllowed!==false||r.remoteAuthorized!==false||r.retryAllowed!==false||[rd,rw,claim,sql].join()!==counts.join()||r.d1Calls!==rd||r.workerCalls!==rw||r.probeSent!==(sql>0)||r.claimAttempted!==(claim>0))throw Error(name+': '+JSON.stringify({r,rd,rw,claim,sql}));
  const again=await d.run();if(again.state!=='ALREADY_CONSUMED'||[rd,rw,claim,sql].join()!==counts.join())throw Error(name+' repeat');
  n++;
 }
 await test('measured', {d1:(i,b)=>b()},'MEASURED_NO_PROBE',[1,1,0,0]);
 await test('recover',{},'MEASURED_AFTER_PROBE',[2,1,1,1]);
 for(const e of ['ACCESS_DENIED','RATE_LIMIT','GRAPHQL_ERROR','UNAVAILABLE','INVALID_RESPONSE','HTTP_ERROR','UNKNOWN','CONFIG'])await test(e,{d1:()=>{throw Error('ZS_APP_STAGE_QUOTA_PREFLIGHT_'+e)}},'ZS_APP_STAGE_QUOTA_PREFLIGHT_'+e,[1,0,0,0]);
 await test('d1 threshold',{d1:(i,b)=>({...b(),rowsRead:3450000})},'D1_RESERVE_OR_INVALID',[1,0,0,0]);
 await test('worker threshold',{worker:b=>({...b(),requests:69000})},'WORKER_RESERVE_OR_INVALID',[1,1,0,0]);
 await test('worker missing',{worker:()=>{throw Error('PRODUCTION_INIT_PREFLIGHT_NO_GO_WORKER_NO_DATA')}},'DIAGNOSTIC_STOP',[1,1,0,0]);
 for(const p of [{claimed:false},{coverageComplete:false},{exclusive:false},{targetHash:'d'.repeat(64)},{accountFingerprint:'d'.repeat(64)},{runId:'124'},{revision:'d'.repeat(40)},{day:'2026-12-06'},{observedAt:start-1},{readsUpper:3449990},{writesUpper:68000},{workerUpper:69000},{workerUpper:99},{probeReadsUpper:null},{probeReadsUpper:1},{probeReadsUpper:2},{probeWritesUpper:1}])await test('claim '+JSON.stringify(p),{claim:b=>({...b(),...p})},'PROBE_BUDGET_UNPROVEN',[1,1,1,0]);
 await test('lost response',{probe:()=>{throw Error('network')}},'PROBE_RESULT_UNKNOWN',[1,1,1,1]);
 await test('extra row',{probe:b=>{const v=b();v.result[0].results.push({quota_probe:1});return v}},'PROBE_RESULT_UNKNOWN',[1,1,1,1]);
 await test('unexpected write',{probe:b=>{const v=b();v.result[0].meta.rows_written=1;return v}},'PROBE_RESULT_UNKNOWN',[1,1,1,1]);
 await test('excess read',{probe:b=>{const v=b();v.result[0].meta.rows_read=2;return v}},'PROBE_RESULT_UNKNOWN',[1,1,1,1]);
 await test('unknown metrics',{probe:b=>{const v=b();delete v.result[0].meta;return v}},'PROBE_RESULT_UNKNOWN',[1,1,1,1]);
 await test('window after SQL',{probe:(b,advance)=>{advance();return b()}},'WINDOW',[1,1,1,1]);
 await test('still missing',{d1:()=>{throw Error(missing)}},missing,[2,1,1,1]);
 await test('scope loss',{auth:i=>i<4},'SCOPE',[1,1,0,0]);
 await test('scope error cannot simulate analytics missing',{auth:()=>{throw Error(missing)}},'SCOPE',[0,0,0,0]);
 await test('scope error after genuine missing',{auth:i=>{if(i===2)throw Error(missing);return true}},'SCOPE',[1,0,0,0]);
 await test('claim acknowledgement lost',{claim:()=>{throw Error('network')}},'PROBE_CLAIM_UNKNOWN',[1,1,1,0]);
 await test('scope loss after claim',{auth:i=>i<6},'SCOPE',[1,1,1,0]);
 return n;
}
function makeRecoveryProviderTransport({target,token,analytics,fetcher,makeFence,collectD1,collectWorker}={}){
 const fail=c=>{throw Error(c)};
 if(!/^[a-f0-9]{32}$/.test(target?.accountId||'')||!(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/).test(target?.databaseId||'')||![token,analytics].every(x=>typeof x==='string'&&/^\S{20,500}$/.test(x))||[fetcher,makeFence,collectD1,collectWorker].some(x=>typeof x!=='function'))fail('PROVIDER_CONFIG');
 const root='https://api.cloudflare.com/client/v4/',dbUrl=root+'accounts/'+target.accountId+'/d1/database/'+target.databaseId+'/query';
 let phase=0,busy=false,failed=false,missing=false,active=false,used=false,analyticsCalls=0,sqlCalls=0;
 const noRetry=async(url,o)=>{
  const r=await fetcher(url,o);
  if(r?.status!==429&&r?.headers?.get('retry-after')!=null)fail('PROVIDER_RETRY_AFTER');
  return r;
 };
 const analyticsFetch=async(url,o)=>{
  if(!active||used||analyticsCalls>=3||url!==root+'graphql'||o?.method!=='POST'||o.redirect!=='manual'||o.headers?.authorization!=='Bearer '+analytics)fail('ANALYTICS_SCOPE');
  used=true;analyticsCalls++;
  return noRetry(url,o);
 };
 const firstFence=makeFence(analyticsFetch);
 if(typeof firstFence!=='function')fail('PROVIDER_FENCE');
 const observed=async(collector,fence,at)=>{
  active=true;used=false;
  try{
   const r=await collector({account:target.accountId,token:analytics,fetcher:fence,now:at});
   if(!used)fail('ANALYTICS_NOT_SENT');
   return r;
  }finally{active=false}
 };
 const once=async(expected,next,fn)=>{
  if(busy||failed||phase!==expected)fail('PROVIDER_PHASE');
  busy=true;phase=next;
  try{return await fn()}catch(e){failed=true;throw e}finally{busy=false}
 };
 return Object.freeze({
  readD1:({now})=>{
   if(phase===0)return once(0,1,async()=>{
    try{return {value:await observed(collectD1,firstFence,now)}}catch(e){
     if(e?.message!=='ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA'||!used)throw e;
     missing=true;return {missing:true};
    }
   }).then(x=>{if(x.missing)fail('ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA');return x.value});
   return once(3,4,async()=>{
    if(!missing||sqlCalls!==1)fail('PROVIDER_PHASE');
    const fence=makeFence(analyticsFetch);
    if(typeof fence!=='function')fail('PROVIDER_FENCE');
    return observed(collectD1,fence,now);
   });
  },
  readWorker:({now})=>once(1,2,()=>observed(collectWorker,firstFence,now)),
  sendFixedProbe:q=>once(2,3,async()=>{
   if(!missing||sqlCalls!==0||q?.sql!=='SELECT 1 AS quota_probe'||!Array.isArray(q.params)||q.params.length!==0||Object.keys(q).length!==2)fail('PROBE_SCOPE');
   sqlCalls++;const r=await noRetry(dbUrl,{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({batch:[{sql:'SELECT 1 AS quota_probe',params:[]}]}),signal:AbortSignal.timeout(15000)});
   if(r?.ok!==true||r.redirected!==false)fail('PROBE_RESULT_UNKNOWN');
   try{return await r.json()}catch{fail('PROBE_RESULT_UNKNOWN')}
  }),
  stats:()=>Object.freeze({analyticsCalls,sqlCalls,phase,failed,remoteAuthorized:false})
 });
}
function createFixedRecoveryCandidate(options={}){
 // No defaults to a real HTTP client or credentials. A future owner-only
 // runtime must supply a trusted scope verifier and atomic budget claim.
 const {scope,target,token,analytics,fetcher,clock,assertScope,claimProbe}=options;
 const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
 const {targetHash}=require('./app-native-production-version-reset.cjs');
 const {createHash}=require('node:crypto');
 if(scope?.targetHash!==targetHash||targetCommitment(target)!==targetHash||scope.accountFingerprint!==createHash('sha256').update('zs-prod-d1-recovery-account-v1\n'+target.accountId).digest('hex'))throw Error('PROVIDER_TARGET');
 const {checkQuota}=require('./d1-quota-preflight.cjs');
 const {checkWorkerQuota}=require('./app-native-production-initialization-preflight.cjs');
 const {createReadOnlyFetch}=require('./app-native-production-initialization-inspect.cjs');
 const {buildPlan}=require('./app-native-production-schema.cjs');
 const plan=buildPlan(),fixedTarget=Object.freeze({...target});
 if(targetCommitment(fixedTarget)!==targetHash||scope.accountFingerprint!==createHash('sha256').update('zs-prod-d1-recovery-account-v1\n'+fixedTarget.accountId).digest('hex'))throw Error('PROVIDER_TARGET');
 const provider=makeRecoveryProviderTransport({target:fixedTarget,token,analytics,fetcher,makeFence:f=>createReadOnlyFetch(fixedTarget.accountId,f,plan).read,collectD1:checkQuota,collectWorker:checkWorkerQuota});
 return makeRecoveryDiagnostic({scope,clock,assertScope,claimProbe,readD1:provider.readD1,readWorker:provider.readWorker,sendFixedProbe:provider.sendFixedProbe});
}
async function providerSelfTest(deps){
 const {checkQuota,checkWorkerQuota,createReadOnlyFetch,buildPlan}=deps??{...require('./d1-quota-preflight.cjs'),...require('./app-native-production-initialization-preflight.cjs'),...require('./app-native-production-initialization-inspect.cjs'),...require('./app-native-production-schema.cjs')};
 const target={accountId:'a'.repeat(32),databaseId:'00000000-0000-0000-0000-000000000001'};
 const token='T'.repeat(30),analytics='A'.repeat(30),now=Date.parse('2026-12-07T01:00:00Z'),day='2026-12-07',scope={kind:'production-closed-d1-recovery',accountFingerprint:'a'.repeat(64),targetHash:'b'.repeat(64),revision:'c'.repeat(40),runId:'123',validUntil:now+600000};
 const success=b=>({status:200,ok:true,redirected:false,headers:{get:()=>null},json:async()=>b});
 const d1=groups=>success({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:groups}]}}});
 const w=()=>success({data:{viewer:{accounts:[{workersInvocationsAdaptive:[{sum:{requests:99}}]}]}}});
 let n=0;
 async function test(change,expected,calls){
  let received=[],dc=0,claim=0;
  const fetcher=async(url,o)=>{
   if(url.endsWith('/graphql')){
    const q=JSON.parse(o.body);
    if(o.headers.authorization!=='Bearer '+analytics||q.variables.accountTag!==target.accountId)throw Error('bad query auth');
    if(q.query.includes('d1AnalyticsAdaptiveGroups')){
     received.push('D1');dc++;
     if(change.d1)return change.d1(dc,d1);
     return d1(dc===1?[]:[{dimensions:{date:day},sum:{rowsRead:2,rowsWritten:0}}]);
    }
    if(q.query.includes('workersInvocationsAdaptive')){received.push('Worker');return change.worker?change.worker():w()}
    throw Error('unexpected query');
   }
   if(url!=='https://api.cloudflare.com/client/v4/accounts/'+target.accountId+'/d1/database/'+target.databaseId+'/query'||o.headers.authorization!=='Bearer '+token||o.method!=='POST'||o.body!==JSON.stringify({batch:[{sql:'SELECT 1 AS quota_probe',params:[]}]}))throw Error('unexpected probe');
   received.push('Probe');if(change.probe)return change.probe();
   return success({success:true,result:[{success:true,results:[{quota_probe:1}],meta:{rows_read:1,rows_written:0,total_attempts:1}}]});
  };
  const plan=buildPlan(),p=makeRecoveryProviderTransport({target,token,analytics,fetcher,makeFence:f=>createReadOnlyFetch(target.accountId,f,plan).read,collectD1:checkQuota,collectWorker:checkWorkerQuota});
  const d=makeRecoveryDiagnostic({scope,clock:()=>now,assertScope:async()=>true,claimProbe:async()=>{claim++;return change.claim?null:{...scope,day,observedAt:now,claimed:true,coverageComplete:true,exclusive:true,proofId:'fixture',readsUpper:100,writesUpper:10,workerUpper:100,probeReadsUpper:3,probeWritesUpper:0}},readD1:p.readD1,readWorker:p.readWorker,sendFixedProbe:p.sendFixedProbe});
  const r=await d.run();
  if(r.state!==expected||received.join()!==calls.join()||r.remoteAuthorized!==false||p.stats().sqlCalls!==calls.filter(x=>x==='Probe').length)throw Error('provider '+JSON.stringify({r,received,calls,claim}));
  if((await d.run()).state!=='ALREADY_CONSUMED'||received.join()!==calls.join())throw Error('provider repeat');
  n++;
 }
 await test({},'MEASURED_AFTER_PROBE',['D1','Worker','Probe','D1']);
 await test({d1:(_i,r)=>r([{dimensions:{date:day},sum:{rowsRead:10,rowsWritten:1}}])},'MEASURED_NO_PROBE',['D1','Worker']);
 await test({claim:true},'PROBE_BUDGET_UNPROVEN',['D1','Worker']);
 await test({d1:()=>({status:403,ok:false,redirected:false,headers:{get:()=>null}})},'ZS_APP_STAGE_QUOTA_PREFLIGHT_ACCESS_DENIED',['D1']);
 await test({d1:()=>({status:429,ok:false,redirected:false,headers:{get:n=>n==='retry-after'?'60':null}})},'ZS_APP_STAGE_QUOTA_PREFLIGHT_RATE_LIMIT',['D1']);
 await test({d1:()=>({...d1([]),headers:{get:n=>n==='retry-after'?'60':null}})},'ZS_APP_STAGE_QUOTA_PREFLIGHT_UNAVAILABLE',['D1']);
 await test({d1:()=>success({errors:[{message:'failure'}]})},'ZS_APP_STAGE_QUOTA_PREFLIGHT_GRAPHQL_ERROR',['D1']);
 await test({worker:()=>success({data:{viewer:{accounts:[{workersInvocationsAdaptive:[]}]}}})},'DIAGNOSTIC_STOP',['D1','Worker']);
 await test({probe:()=>{throw Error('unknown')}},'PROBE_RESULT_UNKNOWN',['D1','Worker','Probe']);
 await test({probe:()=>({status:429,ok:false,redirected:false,headers:{get:()=> '60'}})},'PROBE_RESULT_UNKNOWN',['D1','Worker','Probe']);
 await test({d1:(_i,r)=>r([])},'ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA',['D1','Worker','Probe','D1']);
 await test({probe:()=>success({success:true,result:[{success:true,results:[{quota_probe:1}],meta:{rows_read:1,rows_written:0,total_attempts:4}}]})},'PROBE_RESULT_UNKNOWN',['D1','Worker','Probe']);
 return n;
}
module.exports={makeRecoveryDiagnostic,createFixedRecoveryCandidate,selfTest,providerSelfTest};
if(require.main===module){if(process.argv.length===3&&process.argv[2]==='--self-test')Promise.all([selfTest(),providerSelfTest()]).then(([n,p])=>console.log('PASS '+n+' recovery diagnostic cases + '+p+' provider mock cases')).catch(e=>{console.error(e.message);process.exitCode=1});else{console.error('Offline self-test only; no live execution entrypoint');process.exitCode=1}}
