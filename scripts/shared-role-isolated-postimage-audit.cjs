'use strict';
// #517 GEN10 failed execution: read-only reconciliation, never a retry.
// No runtime calls, DO requests, new versions, route changes, or D1 writes.
const {checkQuota}=require('./d1-quota-preflight.cjs');
const {assertExecution}=require('./shared-role-isolated-runtime-audit.cjs');
const {summarize}=require('./shared-role-isolated-reference-audit.cjs');
const {activeMatches}=require('./shared-role-isolated-recovery-plan.cjs');
const {stateSql,expectedState}=require('./shared-role-isolated-live.cjs');
const {runtimePostimageSql,expectedRuntimePostimage}=require('./shared-role-isolated-scenario-core.cjs');
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5',WORKER='5d5a776ed15e45bdbff8d7c4ad6d5ca7',DB='d8155e91-46bc-4399-9a40-4a4b01065df8';
const NAME='zenryoku-smash-shared-role-isolated',VERSION='77793c95-7f72-4b58-97f9-e40519147b0f',REV='3403486d08899f038a6e99536c022ff48a0a8f06',MARK='ZS_SHARED_ROLE_ISOLATED_20261206';
const ROOT='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT,W=ROOT+'/workers/workers/'+WORKER,D=ROOT+'/d1/database/'+DB,A=ROOT+'/workers/scripts/'+NAME+'/deployments',G='https://api.cloudflare.com/client/v4/graphql';
const stop=x=>{throw Error('GEN10_POSTIMAGE_'+x)};
const uint=x=>Number.isSafeInteger(x)&&x>=0;
const exact=(x,y)=>x&&Object.keys(x).length===Object.keys(y).length&&Object.entries(y).every(([k,v])=>x[k]===v);
const shape=(x,y)=>x&&Object.keys(x).length===Object.keys(y).length&&Object.keys(y).every(k=>uint(x[k]));
const batch={batch:[{sql:stateSql,params:[MARK,REV]},{sql:runtimePostimageSql,params:[]},{sql:'SELECT COUNT(*) AS sessions FROM app_liff_sessions',params:[]}]};
async function audit({account,token,fetcher=fetch,clock=Date.now}={}){
 if(account!==ACCOUNT||typeof token!=='string'||!/^\S{20,500}$/.test(token))stop('CONFIG');
 const guarded=async(url,o)=>{
  if(!(o.method==='GET'&&[W,D,A].includes(url)||o.method==='POST'&&(url===G||url===D+'/query'&&o.body===JSON.stringify(batch))))stop('SCOPE');
  let r;try{r=await fetcher(url,o)}catch{stop('UNAVAILABLE')}
  if(r?.status===429||r?.headers?.get('retry-after')!=null)stop('RATE_LIMIT');
  if([401,403].includes(r?.status))stop('ACCESS_DENIED');
  if(r?.ok!==true||r.redirected!==false)stop('HTTP');return r;
 };
 const q=await checkQuota({account,token,fetcher:guarded,now:clock()});
 const fresh=()=>{
  const t=clock(),at=Date.parse(q?.observedAt);
  if(!uint(t)||!Number.isFinite(at)||t<at||t-at>300000||new Date(t).toISOString().slice(0,10)!==q.day||q.withinReserve!==true||!uint(q.rowsRead)||!uint(q.rowsWritten)||q.rowsRead+50000>=3500000||q.rowsWritten>=70000)stop('QUOTA');
 };
 const req=async(method,url,body)=>{
  fresh();const r=await guarded(url,{method,redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/json',...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
  let b;try{b=await r.json()}catch{stop('JSON')}
  if(b?.success!==true||b.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))stop('ENVELOPE');
  return b.result;
 };
 const w=summarize(await req('GET',W));
 if(!w.routeClosed||!w.otherTargetChecks||!w.onlySelfReferenceCandidate)stop('TARGET');
 const d=await req('GET',D);
 if(d?.uuid!==DB||d.name!==NAME+'-d1')stop('DATABASE');
 if(!activeMatches(await req('GET',A),VERSION))stop('ACTIVE_VERSION');
 const rows=await req('POST',D+'/query',batch);
 if(!Array.isArray(rows)||rows.length!==3||rows.some(r=>r?.success!==true||!Array.isArray(r.results)||r.results.length!==1||!uint(r.meta?.rows_read)||r.meta?.rows_written!==0))stop('READBACK');
 const used=rows.reduce((a,r)=>a+r.meta.rows_read,0);
 if(!uint(used)||used>=50000)stop('READ_BUDGET');fresh();
 const [initial,post,sessions]=rows.map(r=>r.results[0]);
 if(!shape(initial,expectedState)||!shape(post,expectedRuntimePostimage)||!shape(sessions,{sessions:0})||['members','owner','member','ready','opening','marker'].some(k=>initial[k]!==expectedState[k]))stop('FIXTURE');
 return {readOnly:true,routeClosedVerified:true,activeVersionVerified:true,initialStateMatches:exact(initial,expectedState),expectedPostimageMatches:exact(post,expectedRuntimePostimage),counts:{sessions:sessions.sessions,configs:post.configs,roles:post.roles,roleRestored:post.roleRestored,setupAudit:post.setupAudit,roleAudit:post.roleAudit,deniedAudit:post.deniedAudit,credentialAudit:post.credentialAudit,lastAdminAudit:post.lastAdminAudit,ledgerUnchanged:post.ledgerUnchanged},rowsRead:used,rowsWritten:0,runtimeInvocationVerified:false,retryAllowed:false,deploymentAllowed:false};
}
async function test(){
 const assert=require('node:assert/strict'),now=Date.parse('2026-12-07T11:30:00Z'),day='2026-12-07';
 const worker={id:WORKER,name:NAME,deployed_on:new Date(now).toISOString(),subdomain:{enabled:false,previews_enabled:false},logpush:false,observability:{enabled:false,logs:{enabled:false},traces:{enabled:false}},tail_consumers:[],tags:['zs-shared-role-isolated-20261206'],references:{dispatch_namespace_outbounds:[],domains:[],durable_objects:[{worker_id:WORKER,worker_name:NAME,namespace_id:'a'.repeat(32)}],queues:[],workers:[]}};
 const envelope=result=>Response.json({success:true,errors:[],result});
 for(const mode of ['partial','initial','post','open','foreign','old','quota','rate','write','malformed']){
  let n=0,queries=0;
  const fetcher=async(url,o)=>{
   n++;
   if(url===G)return Response.json({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:[{dimensions:{date:day},sum:{rowsRead:mode==='quota'?3499999:100,rowsWritten:10}}]}]}}});
   if(url===W){if(mode==='rate')return new Response(null,{status:429});return envelope({...worker,subdomain:{enabled:mode==='open',previews_enabled:false}})}
   if(url===D)return envelope({uuid:mode==='foreign'?'other':DB,name:NAME+'-d1'});
   if(url===A)return envelope({deployments:[{versions:[{version_id:mode==='old'?'83037b52-4343-467e-9e9c-8dd2960aa656':VERSION,percentage:100}]}]});
   assert.equal(url,D+'/query');assert.equal(o.method,'POST');assert.deepEqual(JSON.parse(o.body),batch);queries++;
   const initial={...expectedState,credentials:mode==='initial'?0:2};
   const post=mode==='post'?expectedRuntimePostimage:Object.fromEntries(Object.entries(expectedRuntimePostimage).map(([k,v])=>[k,['members','owner','member','ledgerRows','ledgerUnchanged','initialAudit'].includes(k)?v:0]));
   return envelope([initial,post,{sessions:mode==='malformed'?'x':mode==='initial'?0:2}].map(x=>({success:true,results:[x],meta:{rows_read:10,rows_written:mode==='write'?1:0}})));
  };
  const run=()=>audit({account:ACCOUNT,token:'t'.repeat(32),clock:()=>now,fetcher});
  if(['partial','initial','post'].includes(mode)){const x=await run();assert.equal(x.initialStateMatches,mode==='initial');assert.equal(x.expectedPostimageMatches,mode==='post');assert.equal(x.runtimeInvocationVerified,false);assert.equal(x.rowsWritten,0);assert.equal(n,5);assert.equal(queries,1);}
  else{await assert.rejects(run,/GEN10_POSTIMAGE_|ZS_APP_STAGE_QUOTA_PREFLIGHT_/);assert.equal(queries,['write','malformed'].includes(mode)?1:0);}
 }
 console.log('GEN10 postimage read-only offline PASS (initial/partial/final, quota, closed target, no retry)');
}
if(require.main===module)(async()=>{
 if(process.argv[2]==='--offline-test')return test();
 if(process.argv.length!==2)stop('ARGS');
 const e=process.env;assertExecution(e);
 console.log('GEN10_POSTIMAGE_RESULT '+JSON.stringify(await audit({account:e.ZS_ISOLATED_ACCOUNT_ID,token:e.ZS_ISOLATED_PROVISION_TOKEN})));
})().catch(e=>{const s=String(e?.message||'');console.error(/^(GEN10_POSTIMAGE_|ISOLATED_REFERENCE_AUDIT_|ISOLATED_RUNTIME_AUDIT_|ZS_APP_STAGE_QUOTA_PREFLIGHT_)[A-Z0-9_]+$/.test(s)?s:'GEN10_POSTIMAGE_UNKNOWN');process.exitCode=1});
